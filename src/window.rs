//! The native window: the whole SAD in Velotype's WYSIWYG block editor (GPUI, no web view).
//! Saving splits the document back into blocks and writes the changed ones with their rev check.
//! Agent writes reload the window when it has no unsaved edits. The Outline tab shows
//! section status, and the right-click menu has archeture's block actions.

use crate::compose::{self, Loaded};
use crate::doc::Doc;
use crate::graph::Graph;
use crate::local::Local;
use anyhow::{Context, Result};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, mpsc};
use std::time::Duration;
use velotype::embed::{Host, HostAction, HostActions, OutlineStatus, Reload, ReloadSender, reload_channel};

/// What the window shows, and the block revs its next save checks against.
struct Shown {
    markdown: String,
    loaded: HashMap<String, Loaded>,
}

/// Opens the window on the project at or above `start`. Outside a project, a folder
/// dialog asks for one; a folder without a document is indexed and gets one first.
pub fn open(start: PathBuf) -> Result<()> {
    if Doc::open(&start).is_ok() {
        let (markdown, path, host) = prepare(&start)?;
        velotype::run(markdown, path, host);
        return Ok(());
    }
    velotype::embed::run_picking(
        "Open a project folder".into(),
        Box::new(|dir| {
            let ready = if Doc::open(&dir).is_ok() { Ok(()) } else { crate::init_project(&dir).map(|_| ()) };
            ready.and_then(|_| prepare(&dir)).map_err(|e| format!("archeture: {e:#}"))
        }),
    );
    Ok(())
}

/// The window's document, its sidebar path, and archeture's hooks.
fn prepare(start: &Path) -> Result<(String, PathBuf, Host)> {
    let doc = Doc::open(start)?;
    let root = doc.project_root().to_path_buf();
    let archeture_dir = doc.dir.clone();
    let (markdown, loaded) = compose::compose(&doc)?;

    // The editor needs a document path for its sidebar. It gets one in an otherwise
    // empty app-data folder, so the sidebar's file list cannot reach the block files,
    // and nothing is written there: the save hook below takes the text.
    let name = root.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "project".into());
    let dir = Local::for_project(&root)?.dir.join("window");
    std::fs::create_dir_all(&dir).context("could not create the window folder")?;
    let path = dir.join(format!("{name} SAD.md"));

    let shown = Arc::new(Mutex::new(Shown { markdown: markdown.clone(), loaded }));
    let status = OutlineStatus::default();
    refresh_status(&doc, &status);

    let sink_shown = shown.clone();
    let sink_root = root.clone();
    let sink_status = status.clone();
    let sink = velotype::SaveSink(Arc::new(move |markdown: &str| {
        let doc = Doc::open(&sink_root).map_err(|e| e.to_string())?;
        let mut s = sink_shown.lock().unwrap();
        let saved = compose::save(&doc, markdown, &mut s.loaded).map_err(|e| e.to_string())?;
        refresh_status(&doc, &sink_status);
        if saved.conflicts.is_empty() {
            s.markdown = markdown.to_string();
            Ok(())
        } else {
            Err(format!(
                "The agent changed {} after you started editing, so those blocks were not saved. Your other changes were saved. Copy your text from those blocks, then close and open the window again to see the agent's version.",
                saved.conflicts.join(", ")
            ))
        }
    }));

    let (reloads_tx, reloads_rx) = reload_channel();
    let actions = block_actions(&root);
    let watch_root = root.clone();
    let watch_status = status.clone();
    std::thread::spawn(move || {
        if let Err(e) = watch(&archeture_dir, &watch_root, &shown, &watch_status, &reloads_tx) {
            eprintln!("archeture: live updates stopped: {e:#}");
        }
    });

    let host = Host {
        title: format!("{name} · archeture"),
        sink,
        reloads: Some(reloads_rx),
        actions: Some(actions),
        outline_status: Some(status),
        chat: Some(crate::host::chat(root.clone())),
        comments: Some(crate::host::comments(root.clone())),
        commands: Some(crate::host::commands(root.clone())),
    };
    Ok((markdown, path, host))
}

/// Section status for the Outline tab, keyed by the heading text the window shows:
/// empty (no block has text), stale (a block cites code the graph no longer has), or draft.
fn refresh_status(doc: &Doc, status: &OutlineStatus) {
    let ids = Graph::load(&doc.graph_path(), doc.project_root()).map(|g| g.ids()).unwrap_or_default();
    let mut map = HashMap::new();
    for s in &doc.file.sections {
        let blocks: Vec<_> = s.blocks.iter().filter_map(|id| doc.block(id).ok()).collect();
        if blocks.is_empty() {
            continue;
        }
        let each: Vec<&str> = blocks.iter().map(|b| Doc::status(b, &ids)).collect();
        let st = if each.contains(&"stale") {
            "stale"
        } else if each.iter().all(|x| *x == "empty") {
            "empty"
        } else {
            "draft"
        };
        let label = if s.num.is_empty() { s.title.clone() } else { format!("{} {}", s.num, s.title) };
        map.insert(label, st.to_string());
    }
    if let Ok(mut m) = status.0.write() {
        *m = map;
    }
}

/// Right-click menu items for archeture blocks.
fn block_actions(root: &Path) -> HostActions {
    let list_root = root.to_path_buf();
    let run_root = root.to_path_buf();
    HostActions {
        for_block: Arc::new(move |id| {
            let generated = Doc::open(&list_root).and_then(|d| d.block(id)).map(|b| b.generator.is_some()).unwrap_or(false);
            // "ask" and "comment" open the window's chat and comment windows.
            let mut items = vec![
                HostAction { id: "ask".into(), label: "Ask agent".into() },
                HostAction { id: "comment".into(), label: "Comment".into() },
            ];
            if generated {
                items.push(HostAction { id: "regenerate".into(), label: "Regenerate from graph".into() });
            }
            items
        }),
        run: Arc::new(move |id, action, dirty| {
            if action != "regenerate" {
                return Err(format!("Unknown action {action}."));
            }
            if dirty {
                return Err("Save your changes first. Regenerating replaces this block's text.".into());
            }
            regenerate(&run_root, id).map_err(|e| e.to_string())
        }),
    }
}

/// Runs the block's generator again. The watcher then shows the new text in the window.
fn regenerate(root: &Path, id: &str) -> Result<()> {
    let doc = Doc::open(root)?;
    let generator = doc.block(id)?.generator.context("This block was not generated from the graph.")?;
    let mut parts = generator.splitn(3, ':');
    let (tool, kind, scope) = (parts.next().unwrap_or(""), parts.next().unwrap_or(""), parts.next().unwrap_or(""));
    let graph = Graph::load(&doc.graph_path(), doc.project_root())?;
    crate::mcp::generate(&doc, &graph, id, tool, kind, scope, true)?;
    Ok(())
}

/// Recomposes the document after block files change, and offers it to the window.
/// Text equal to what the window shows (for example after its own save) is not sent.
fn watch(
    archeture_dir: &Path,
    root: &Path,
    shown: &Arc<Mutex<Shown>>,
    status: &OutlineStatus,
    reloads: &ReloadSender,
) -> Result<()> {
    use notify::{RecursiveMode, Watcher};
    let (tx, rx) = mpsc::channel();
    let mut watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        if let Ok(ev) = res
            && (ev.kind.is_create() || ev.kind.is_modify() || ev.kind.is_remove())
        {
            let _ = tx.send(());
        }
    })?;
    watcher.watch(&archeture_dir.join("blocks"), RecursiveMode::NonRecursive)?;
    watcher.watch(&archeture_dir.join("doc.json"), RecursiveMode::NonRecursive)?;
    while rx.recv().is_ok() {
        // An agent write is a temp file plus a rename; let the burst settle.
        while rx.recv_timeout(Duration::from_millis(250)).is_ok() {}
        let Ok(doc) = Doc::open(root) else { continue };
        refresh_status(&doc, status);
        let Ok((markdown, loaded)) = compose::compose(&doc) else { continue };
        if shown.lock().unwrap().markdown == markdown {
            continue;
        }
        let shown = shown.clone();
        let text = markdown.clone();
        let reload = Reload {
            markdown,
            on_applied: Box::new(move || {
                let mut s = shown.lock().unwrap();
                s.markdown = text;
                s.loaded = loaded;
            }),
        };
        if reloads.unbounded_send(reload).is_err() {
            break; // the window closed
        }
    }
    Ok(())
}
