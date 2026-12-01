//! The native window: the whole SAD in Velotype's WYSIWYG block editor (GPUI, no web view).
//! Saving splits the document back into blocks and writes the changed ones with their rev check.
//! Agent writes reload the window when it has no unsaved edits.

use crate::compose::{self, Loaded};
use crate::doc::Doc;
use crate::local::Local;
use anyhow::{Context, Result};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, mpsc};
use std::time::Duration;
use velotype::embed::{Reload, ReloadSender, reload_channel};

/// What the window shows, and the block revs its next save checks against.
struct Shown {
    markdown: String,
    loaded: HashMap<String, Loaded>,
}

pub fn open(start: PathBuf) -> Result<()> {
    let doc = Doc::open(&start)?;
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

    let sink_shown = shown.clone();
    let sink_root = root.clone();
    let sink = velotype::SaveSink(Arc::new(move |markdown: &str| {
        let doc = Doc::open(&sink_root).map_err(|e| e.to_string())?;
        let mut s = sink_shown.lock().unwrap();
        let saved = compose::save(&doc, markdown, &mut s.loaded).map_err(|e| e.to_string())?;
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
    std::thread::spawn(move || {
        if let Err(e) = watch(&archeture_dir, &root, &shown, &reloads_tx) {
            eprintln!("archeture: live updates stopped: {e:#}");
        }
    });

    velotype::run(markdown, path, format!("{name} · archeture"), sink, Some(reloads_rx));
    Ok(())
}

/// Recomposes the document after block files change, and offers it to the window.
/// Text equal to what the window shows (for example after its own save) is not sent.
fn watch(
    archeture_dir: &Path,
    root: &Path,
    shown: &Arc<Mutex<Shown>>,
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
