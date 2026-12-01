//! Desktop window: Tauri IPC commands, file watching and the agent chat supervisor.

use crate::agent;
use crate::doc::{Block, Doc, highlight};
use crate::graph::Graph;
use crate::local::Local;
use crate::render::block_html;
use serde_json::{Value, json};
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::SystemTime;
use tauri::{AppHandle, Emitter, Manager, State};

type R<T> = Result<T, String>;

fn e(x: impl std::fmt::Display) -> String {
    x.to_string()
}

struct Chat {
    title: String,
    handle: Option<agent::Handle>,
    agent_session: Option<String>,
    running: bool,
}

pub struct App {
    /// Project root. None until the user opens a folder from the start screen.
    start: Mutex<Option<PathBuf>>,
    watcher: Mutex<Option<notify::RecommendedWatcher>>,
    chats: Mutex<HashMap<String, Chat>>,
    graph: Mutex<(Option<SystemTime>, Arc<Graph>)>,
}

impl App {
    fn doc(&self) -> R<Doc> {
        let start = self
            .start
            .lock()
            .unwrap()
            .clone()
            .ok_or("No project is open.")?;
        Doc::open(&start).map_err(e)
    }

    fn local(&self) -> R<Local> {
        Local::for_project(self.doc()?.project_root()).map_err(e)
    }

    fn graph(&self, doc: &Doc) -> R<Arc<Graph>> {
        let m = std::fs::metadata(doc.graph_path())
            .and_then(|m| m.modified())
            .ok();
        let mut g = self.graph.lock().unwrap();
        if g.0 != m || m.is_none() {
            *g = (
                m,
                Arc::new(Graph::load(&doc.graph_path(), doc.project_root()).map_err(e)?),
            );
        }
        Ok(g.1.clone())
    }

    fn block_json(&self, doc: &Doc, b: &Block) -> R<Value> {
        let ids = self.graph(doc)?.ids();
        Ok(json!({
            "id": b.id, "section": b.section, "render_as": b.render_as, "lang": b.lang, "content": b.content,
            "html": block_html(b), "rev": b.rev, "origin": b.origin, "generator": b.generator, "cites": b.cites,
            "status": Doc::status(b, &ids),
        }))
    }
}

#[tauri::command]
fn load(app: State<App>) -> R<Value> {
    if app.start.lock().unwrap().is_none() {
        return Ok(json!({"no_project": true}));
    }
    let doc = app.doc()?;
    let mut sections = vec![];
    for s in &doc.file.sections {
        let blocks = s
            .blocks
            .iter()
            .map(|id| {
                doc.block(id)
                    .map_err(e)
                    .and_then(|b| app.block_json(&doc, &b))
            })
            .collect::<R<Vec<_>>>()?;
        sections.push(json!({"id": s.id, "num": s.num, "title": s.title, "blocks": blocks}));
    }
    let agent = agent::configured(&doc.dir);
    let chats: Vec<Value> = app
        .chats
        .lock()
        .unwrap()
        .iter()
        .map(|(id, c)| json!({"id": id, "title": c.title, "running": c.running}))
        .collect();
    Ok(json!({
        "project": doc.project_root().file_name().map(|n| n.to_string_lossy().into_owned()),
        "agent": agent, "agent_name": agent::display_name(&agent),
        "sections": sections, "threads": app.local()?.threads().map_err(e)?, "chats": chats,
        "render_types": crate::doc::RENDER_TYPES,
    }))
}

#[tauri::command]
fn get_block(app: State<App>, id: String) -> R<Value> {
    let doc = app.doc()?;
    app.block_json(&doc, &doc.block(&id).map_err(e)?)
}

#[tauri::command]
fn save_block(app: State<App>, id: String, rev: u64, content: String) -> R<Value> {
    let doc = app.doc()?;
    let b = doc
        .write(&id, Some(rev), "user", |b| {
            b.content = content;
            Ok(())
        })
        .map_err(e)?;
    app.block_json(&doc, &b)
}

#[tauri::command]
fn turn_into(app: State<App>, id: String, rev: u64, render_as: String) -> R<Value> {
    crate::doc::check_render_type(&render_as).map_err(e)?;
    let doc = app.doc()?;
    let b = doc
        .write(&id, Some(rev), "user", |b| {
            b.render_as = render_as;
            Ok(())
        })
        .map_err(e)?;
    app.block_json(&doc, &b)
}

#[tauri::command]
fn highlight_range(app: State<App>, id: String, rev: u64, start: usize, end: usize) -> R<Value> {
    let doc = app.doc()?;
    let b = doc
        .write(&id, Some(rev), "user", |b| {
            b.content = highlight(&b.content, start, end);
            Ok(())
        })
        .map_err(e)?;
    app.block_json(&doc, &b)
}

#[tauri::command]
fn regenerate(app: State<App>, id: String) -> R<Value> {
    let doc = app.doc()?;
    let b = doc.block(&id).map_err(e)?;
    let g = b
        .generator
        .ok_or("This block was not generated from the graph.")?;
    let mut p = g.splitn(3, ':');
    let (tool, kind, scope) = (
        p.next().unwrap_or(""),
        p.next().unwrap_or(""),
        p.next().unwrap_or(""),
    );
    let b =
        crate::mcp::generate(&doc, &*app.graph(&doc)?, &id, tool, kind, scope, true).map_err(e)?;
    app.block_json(&doc, &b)
}

#[tauri::command]
fn insert_block(app: State<App>, after: String, render_as: String) -> R<String> {
    Ok(app.doc()?.insert_after(&after, &render_as).map_err(e)?.id)
}

#[tauri::command]
fn duplicate_block(app: State<App>, id: String) -> R<String> {
    Ok(app.doc()?.duplicate(&id).map_err(e)?.id)
}

#[tauri::command]
fn delete_block(app: State<App>, id: String) -> R<()> {
    app.doc()?.delete(&id).map_err(e)
}

#[tauri::command]
fn move_block(app: State<App>, id: String, section: String, before: Option<String>) -> R<()> {
    app.doc()?
        .move_block(&id, &section, before.as_deref())
        .map_err(e)
}

#[tauri::command]
fn set_context(app: State<App>, ctx: Value) -> R<()> {
    app.local()?.set_context(&ctx).map_err(e)
}

#[tauri::command]
fn add_comment(
    app: State<App>,
    block: String,
    quote: String,
    start: Option<usize>,
    end: Option<usize>,
    text: String,
) -> R<Value> {
    Ok(json!(
        app.local()?
            .add_thread(&block, &quote, start, end, &text)
            .map_err(e)?
    ))
}

#[tauri::command]
fn reply_comment(app: State<App>, thread: String, text: String) -> R<Value> {
    Ok(json!(app.local()?.reply(&thread, "you", &text).map_err(e)?))
}

#[tauri::command]
fn list_threads(app: State<App>) -> R<Value> {
    Ok(json!(app.local()?.threads().map_err(e)?))
}

#[tauri::command]
fn resolve_comment(app: State<App>, thread: String) -> R<()> {
    let l = app.local()?;
    let mut t = l.thread(&thread).map_err(e)?;
    t.resolved = true;
    l.save_thread(&t).map_err(e)
}

/// Starts a chat run, or continues one. Events go to the session file and the window.
fn send(handle: &AppHandle, app: &App, chat: &str, message: &str, ctx: &Value) -> R<()> {
    let doc = app.doc()?;
    let local = app.local()?;
    let agent_name = agent::configured(&doc.dir);
    let resume = {
        let mut chats = app.chats.lock().unwrap();
        let c = chats.get_mut(chat).ok_or("This chat is closed.")?;
        if c.running {
            return Err("The agent is still working. Stop it or wait.".into());
        }
        // Set before the run starts: its "done" event clears it, even when the run ends at once.
        c.running = true;
        c.agent_session.clone()
    };
    let user = json!({"kind": "user", "text": message, "context": ctx, "at": crate::local::now()});
    local.append_event(chat, &user).map_err(e)?;
    handle
        .emit("chat", json!({"chat": chat, "ev": user}))
        .map_err(e)?;
    let cmd = agent::command(
        &agent_name,
        doc.project_root(),
        &agent::prompt(message, ctx),
        resume.as_deref(),
    );
    let (h, id) = (handle.clone(), chat.to_string());
    let run = cmd.and_then(|cmd| {
        agent::run(&agent_name, cmd, move |mut ev| {
            if ev["kind"] == "text" {
                ev["html"] = json!(crate::render::md_html(ev["text"].as_str().unwrap_or("")));
            }
            let app = h.state::<App>();
            if let Ok(l) = app.local() {
                let _ = l.append_event(&id, &ev);
            }
            if let Some(c) = app.chats.lock().unwrap().get_mut(&id) {
                match ev["kind"].as_str() {
                    Some("session") => c.agent_session = ev["id"].as_str().map(String::from),
                    Some("done") => {
                        c.running = false;
                        c.handle = None;
                    }
                    _ => {}
                }
            }
            let _ = h.emit("chat", json!({"chat": id, "ev": ev}));
        })
    });
    let mut chats = app.chats.lock().unwrap();
    let c = chats.get_mut(chat).ok_or("This chat is closed.")?;
    match run {
        Ok(r) => {
            if c.running {
                c.handle = Some(r);
            }
            Ok(())
        }
        Err(err) => {
            c.running = false;
            let ev = json!({"kind": "done", "ok": false, "text": err.to_string()});
            let _ = local.append_event(chat, &ev);
            let _ = handle.emit("chat", json!({"chat": chat, "ev": ev}));
            Ok(())
        }
    }
}

#[tauri::command]
fn chat_start(
    handle: AppHandle,
    app: State<App>,
    title: String,
    message: String,
    ctx: Value,
) -> R<String> {
    let id = format!("chat_{}", crate::local::rand_hex());
    let title = if title.trim().is_empty() {
        message.chars().take(40).collect()
    } else {
        title
    };
    app.local()?
        .append_event(&id, &json!({"kind": "meta", "title": title}))
        .map_err(e)?;
    app.chats.lock().unwrap().insert(
        id.clone(),
        Chat {
            title,
            handle: None,
            agent_session: None,
            running: false,
        },
    );
    send(&handle, &app, &id, &message, &ctx)?;
    Ok(id)
}

#[tauri::command]
fn chat_send(
    handle: AppHandle,
    app: State<App>,
    chat: String,
    message: String,
    ctx: Value,
) -> R<()> {
    send(&handle, &app, &chat, &message, &ctx)
}

#[tauri::command]
fn chat_stop(app: State<App>, chat: String) -> R<()> {
    if let Some(h) = app
        .chats
        .lock()
        .unwrap()
        .get(&chat)
        .and_then(|c| c.handle.clone())
    {
        agent::stop(&h);
    }
    Ok(())
}

/// Stops the process and removes the tab. The transcript stays in the session file.
#[tauri::command]
fn chat_close(app: State<App>, chat: String) -> R<()> {
    if let Some(c) = app.chats.lock().unwrap().remove(&chat)
        && let Some(h) = c.handle
    {
        agent::stop(&h);
    }
    Ok(())
}

#[tauri::command]
fn chat_events(app: State<App>, chat: String) -> R<Vec<Value>> {
    Ok(app.local()?.events(&chat))
}

/// "Ask agent" on a comment: marks the thread for the agent and opens a chat scoped to its block.
#[tauri::command]
fn ask_agent_comment(handle: AppHandle, app: State<App>, thread: String) -> R<String> {
    let l = app.local()?;
    let mut t = l.thread(&thread).map_err(e)?;
    t.to_agent = true;
    l.save_thread(&t).map_err(e)?;
    let ctx = json!({"blocks": [t.block], "text": if t.quote.is_empty() { json!([]) } else { json!([{"block": t.block, "start": t.start, "end": t.end, "quote": t.quote}]) }, "caret": null});
    let msg = format!(
        "Answer comment thread {} on block {} with reply_comment. Change the block if the comment asks for it.",
        t.id, t.block
    );
    let title = format!("Comment on {}", t.block);
    chat_start(handle, app, title, msg, ctx)
}

#[tauri::command]
fn export(app: State<App>, kind: String) -> R<String> {
    let doc = app.doc()?;
    crate::export_to(&doc, &kind, None)
        .map(|p| p.display().to_string())
        .map_err(e)
}

#[tauri::command]
fn validate(app: State<App>) -> R<Vec<String>> {
    let doc = app.doc()?;
    doc.validate(&app.graph(&doc)?.ids()).map_err(e)
}

/// Native folder dialog. Async, so it does not block the main thread.
#[tauri::command]
async fn pick_folder(handle: AppHandle) -> R<Option<String>> {
    use tauri_plugin_dialog::DialogExt;
    Ok(handle
        .dialog()
        .file()
        .set_title("Open a project folder")
        .blocking_pick_folder()
        .and_then(|p| p.into_path().ok())
        .map(|p| p.display().to_string()))
}

/// Opens a project folder. Creates and indexes `.archeture/` first when the folder has none.
#[tauri::command]
async fn open_project(handle: AppHandle, app: State<'_, App>, path: String) -> R<String> {
    let dir = std::fs::canonicalize(&path).map_err(e)?;
    let doc = match Doc::open(&dir) {
        Ok(d) => d,
        Err(_) => crate::init_project(&dir).map_err(e)?.0,
    };
    let root = doc.project_root().to_path_buf();
    activate(&handle, &app, &root).map_err(e)?;
    Ok(root.display().to_string())
}

/// Makes `root` the open project: window title and file watcher.
fn activate(handle: &AppHandle, app: &App, root: &std::path::Path) -> anyhow::Result<()> {
    *app.start.lock().unwrap() = Some(root.to_path_buf());
    *app.graph.lock().unwrap() = (None, Arc::new(Graph::default()));
    let doc = Doc::open(root)?;
    let local = Local::for_project(root)?;
    *app.watcher.lock().unwrap() = Some(watch(handle.clone(), &doc, &local)?);
    if let Some(w) = handle.get_webview_window("main") {
        w.set_title(&format!(
            "{} · archeture",
            root.file_name().unwrap_or_default().to_string_lossy()
        ))?;
    }
    Ok(())
}

/// Pushes file changes to the window: "block" (id), "outline" and "comments".
fn watch(
    handle: AppHandle,
    doc: &Doc,
    local: &Local,
) -> notify::Result<notify::RecommendedWatcher> {
    use notify::{RecursiveMode, Watcher};
    let mut w = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        let Ok(ev) = res else { return };
        if ev.kind.is_access() {
            return;
        }
        let mut sent = HashSet::new();
        for p in &ev.paths {
            let name = p
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default();
            let parent = p
                .parent()
                .and_then(|d| d.file_name())
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default();
            let msg = match (parent.as_str(), name.as_str()) {
                ("blocks", n) if n.ends_with(".md") => {
                    ("block", n.trim_end_matches(".md").to_string())
                }
                (_, "doc.json") => ("outline", String::new()),
                ("comments", n) if n.ends_with(".json") => ("comments", String::new()),
                _ => continue,
            };
            if sent.insert(msg.clone()) {
                let _ = handle.emit(msg.0, msg.1);
            }
        }
    })?;
    w.watch(&doc.dir, RecursiveMode::Recursive)?;
    w.watch(&local.dir.join("comments"), RecursiveMode::NonRecursive)?;
    Ok(w)
}

pub fn open(start: PathBuf) -> anyhow::Result<()> {
    // A folder without a document opens the start screen.
    let root = Doc::open(&start)
        .ok()
        .map(|d| d.project_root().to_path_buf());
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(App {
            start: Mutex::new(None),
            watcher: Mutex::new(None),
            chats: Mutex::new(HashMap::new()),
            graph: Mutex::new((None, Arc::new(Graph::default()))),
        })
        .invoke_handler(tauri::generate_handler![
            load,
            get_block,
            save_block,
            turn_into,
            highlight_range,
            regenerate,
            insert_block,
            duplicate_block,
            delete_block,
            move_block,
            set_context,
            add_comment,
            list_threads,
            reply_comment,
            resolve_comment,
            chat_start,
            chat_send,
            chat_stop,
            chat_close,
            chat_events,
            ask_agent_comment,
            export,
            validate,
            pick_folder,
            open_project
        ])
        .setup(move |app| {
            tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title("archeture")
            .inner_size(1440.0, 920.0)
            .build()?;
            if let Some(r) = &root {
                activate(app.handle(), &app.state::<App>(), r)?;
            }
            Ok(())
        })
        .build(tauri::generate_context!())?
        .run(|h, ev| {
            // Closing the window stops every agent run.
            if let tauri::RunEvent::Exit = ev {
                for c in h.state::<App>().chats.lock().unwrap().values() {
                    if let Some(x) = &c.handle {
                        agent::stop(x);
                    }
                }
            }
        });
    Ok(())
}
