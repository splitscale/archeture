//! The app as a local web app: an HTTP server on 127.0.0.1 that serves the UI from ui/,
//! runs commands (POST /api/<command>), and pushes file and chat events (GET /api/events, server-sent events).
//!
//! Only this computer can connect. Every /api request must carry the token printed at start-up, and the
//! Host header must name 127.0.0.1 or localhost. That keeps web pages open in the same browser out: they
//! cannot read the token, a custom header needs a CORS preflight that the server never grants, and DNS
//! rebinding fails the Host check.

use crate::agent;
use crate::doc::{Block, Doc, highlight};
use crate::graph::Graph;
use crate::local::Local;
use crate::render::block_html;
use include_dir::{Dir, include_dir};
use serde_json::{Value, json};
use std::collections::{HashMap, HashSet};
use std::hash::{BuildHasher, Hasher, RandomState};
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime};

/// The built UI (web/ -> ui/). build.rs puts a placeholder there when it is missing.
static UI: Dir = include_dir!("$CARGO_MANIFEST_DIR/ui");

const MAX_BODY: usize = 64 << 20;
const CSP: &str = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'";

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
    /// Stops the worker that rebuilds the graph when the code changes. None when it does not run.
    code_worker: Mutex<Option<Sender<CodeMsg>>>,
    chats: Mutex<HashMap<String, Chat>>,
    graph: Mutex<(Option<SystemTime>, Arc<Graph>)>,
    /// One sender for each open event stream.
    subs: Mutex<Vec<Sender<String>>>,
    /// The plan's usage limits, from the agent's last run (Claude Code only).
    limits: Mutex<Value>,
    /// A login that waits for the user in the browser, and the address it printed.
    login: Mutex<Option<(agent::Handle, Option<String>)>>,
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

    /// Sends an event to every open browser tab. Closed streams drop out.
    fn emit(&self, event: &str, payload: Value) {
        let msg = format!("event: {event}\ndata: {payload}\n\n");
        self.subs
            .lock()
            .unwrap()
            .retain(|s| s.send(msg.clone()).is_ok());
    }
}

// ---------- commands ----------

fn arg_str(a: &Value, k: &str) -> R<String> {
    a[k].as_str()
        .map(String::from)
        .ok_or_else(|| format!("Argument {k} is missing."))
}
fn arg_u64(a: &Value, k: &str) -> R<u64> {
    a[k].as_u64().ok_or_else(|| format!("Argument {k} is missing."))
}
fn arg_opt_usize(a: &Value, k: &str) -> Option<usize> {
    a[k].as_u64().map(|n| n as usize)
}

/// Runs one command. `a` holds its arguments by name.
fn call(app: &Arc<App>, cmd: &str, a: &Value) -> R<Value> {
    let s = |k| arg_str(a, k);
    let ok = |_: ()| Value::Null;
    match cmd {
        "load" => load(app),
        "get_block" => {
            let doc = app.doc()?;
            app.block_json(&doc, &doc.block(&s("id")?).map_err(e)?)
        }
        "save_block" => {
            let content = s("content")?;
            write_block(app, &s("id")?, arg_u64(a, "rev")?, |b| b.content = content)
        }
        "turn_into" => {
            let render_as = s("render_as")?;
            crate::doc::check_render_type(&render_as).map_err(e)?;
            write_block(app, &s("id")?, arg_u64(a, "rev")?, |b| b.render_as = render_as)
        }
        "highlight_range" => {
            let (start, end) = (arg_u64(a, "start")? as usize, arg_u64(a, "end")? as usize);
            write_block(app, &s("id")?, arg_u64(a, "rev")?, |b| {
                b.content = highlight(&b.content, start, end)
            })
        }
        "regenerate" => regenerate(app, &s("id")?),
        "insert_block" => Ok(json!(
            app.doc()?
                .insert_after(&s("after")?, &s("render_as")?)
                .map_err(e)?
                .id
        )),
        "duplicate_block" => Ok(json!(app.doc()?.duplicate(&s("id")?).map_err(e)?.id)),
        "delete_block" => app.doc()?.delete(&s("id")?).map_err(e).map(ok),
        "restore_block" => {
            let mut b: Block = serde_json::from_value(a["block"].clone()).map_err(e)?;
            b.content = a["block"]["content"].as_str().unwrap_or("").to_string();
            let mut doc = app.doc()?;
            let b = doc.restore(b, a["before"].as_str()).map_err(e)?;
            app.block_json(&doc, &b)
        }
        "move_block" => app
            .doc()?
            .move_block(&s("id")?, &s("section")?, a["before"].as_str())
            .map_err(e)
            .map(ok),
        "set_context" => app.local()?.set_context(&a["ctx"]).map_err(e).map(ok),
        "add_comment" => Ok(json!(
            app.local()?
                .add_thread(
                    &s("block")?,
                    a["quote"].as_str().unwrap_or(""),
                    arg_opt_usize(a, "start"),
                    arg_opt_usize(a, "end"),
                    &s("text")?,
                )
                .map_err(e)?
        )),
        "reply_comment" => Ok(json!(
            app.local()?
                .reply(&s("thread")?, "you", &s("text")?)
                .map_err(e)?
        )),
        "list_threads" => Ok(json!(app.local()?.threads().map_err(e)?)),
        "resolve_comment" => {
            let l = app.local()?;
            let mut t = l.thread(&s("thread")?).map_err(e)?;
            t.resolved = true;
            l.save_thread(&t).map_err(e).map(ok)
        }
        "chat_start" => chat_start(
            app,
            a["title"].as_str().unwrap_or(""),
            &s("message")?,
            &a["ctx"],
            a,
        )
        .map(Value::from),
        "chat_send" => send(app, &s("chat")?, &s("message")?, &a["ctx"], &agent::Opts::from(a), false).map(ok),
        "chat_compact" => {
            if agent::configured(&app.doc()?.dir) != "claude" {
                return Err("Only Claude Code can compact a chat. Clear the context instead.".into());
            }
            send(app, &s("chat")?, "/compact", &Value::Null, &agent::Opts::from(a), true).map(ok)
        }
        // The next message starts a new agent session. The transcript stays.
        "chat_clear" => {
            let chat = s("chat")?;
            {
                let mut chats = app.chats.lock().unwrap();
                let c = chats.get_mut(&chat).ok_or("This chat is closed.")?;
                if c.running {
                    return Err("The agent is still working. Stop it or wait.".into());
                }
                c.agent_session = None;
            }
            let ev = json!({"kind": "cleared", "at": crate::local::now()});
            app.local()?.append_event(&chat, &ev).map_err(e)?;
            app.emit("chat", json!({"chat": chat, "ev": ev}));
            Ok(Value::Null)
        }
        "agent_status" => Ok(agent_status(app)),
        "agent_login" => {
            let name = agent::configured(&app.doc()?.dir);
            if let Some((h, _)) = app.login.lock().unwrap().take() {
                agent::stop(&h);
            }
            let a2 = app.clone();
            let (h, url) = agent::login(&name, move || {
                a2.login.lock().unwrap().take();
                a2.emit("agent", agent_status(&a2));
            })
            .map_err(e)?;
            *app.login.lock().unwrap() = Some((h, url.clone()));
            Ok(json!({"url": url}))
        }
        "agent_login_cancel" => {
            if let Some((h, _)) = app.login.lock().unwrap().take() {
                agent::stop(&h);
            }
            Ok(Value::Null)
        }
        "agent_logout" => {
            agent::logout(&agent::configured(&app.doc()?.dir)).map_err(e)?;
            let st = agent_status(app);
            app.emit("agent", st.clone());
            Ok(st)
        }
        "chat_stop" => {
            let h = app
                .chats
                .lock()
                .unwrap()
                .get(&s("chat")?)
                .and_then(|c| c.handle.clone());
            if let Some(h) = h {
                agent::stop(&h);
            }
            Ok(Value::Null)
        }
        // Stops the process and removes the tab. The transcript stays in the session file.
        "chat_close" => {
            if let Some(c) = app.chats.lock().unwrap().remove(&s("chat")?)
                && let Some(h) = c.handle
            {
                agent::stop(&h);
            }
            Ok(Value::Null)
        }
        "chat_history" => Ok(json!(
            app.local()?
                .sessions()
                .into_iter()
                .take(30)
                .map(|(id, title, at)| json!({"id": id, "title": title, "at": at}))
                .collect::<Vec<_>>()
        )),
        // Reopens a saved chat. The next message continues the agent's own session.
        "chat_open" => {
            let id = s("chat")?;
            let evs = app.local()?.events(&id);
            let Some(title) = evs.first().and_then(|m| m["title"].as_str()) else {
                return Err("This chat does not exist.".into());
            };
            // The last agent session, unless the context was cleared after it.
            let session = evs
                .iter()
                .rev()
                .take_while(|x| x["kind"] != "cleared")
                .find(|x| x["kind"] == "session")
                .and_then(|x| x["id"].as_str());
            app.chats.lock().unwrap().entry(id).or_insert_with(|| Chat {
                title: title.into(),
                handle: None,
                agent_session: session.map(String::from),
                running: false,
            });
            Ok(json!(title))
        }
        "chat_events" => Ok(json!(app.local()?.events(&s("chat")?))),
        "ask_agent_comment" => ask_agent_comment(app, &s("thread")?, a).map(Value::from),
        "export" => {
            let doc = app.doc()?;
            crate::export_to(&doc, &s("kind")?, None)
                .map(|p| json!(p.display().to_string()))
                .map_err(e)
        }
        // The HTML export, for the browser to print.
        "print_html" => crate::render::export_html(&app.doc()?).map(Value::from).map_err(e),
        "open_project" => open_project(app, &s("path")?).map(Value::from),
        // Turns the worker that rebuilds the graph on code changes on or off, for this project.
        "set_watch_code" => {
            let doc = app.doc()?;
            let on = a["on"].as_bool().ok_or("Argument on is missing.")?;
            set_watch_code(&doc.dir, on).map_err(e)?;
            if on {
                start_code_worker(app, &doc);
            } else {
                stop_code_worker(app);
            }
            Ok(json!(on))
        }
        "list_files" => {
            let doc = app.doc()?;
            let files = crate::files::list(doc.project_root());
            Ok(json!(crate::files::complete(&files, a["query"].as_str().unwrap_or(""), 50)))
        }
        "recent_projects" => Ok(json!(
            crate::local::recent()
                .iter()
                .map(|p| json!({
                    "path": p.display().to_string(),
                    "name": p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
                }))
                .collect::<Vec<_>>()
        )),
        // The server runs on the user's computer, so it can show the desktop's folder dialog.
        // A page cannot: browser pickers never give it the folder's path.
        "pick_folder" => Ok(json!(
            rfd::FileDialog::new()
                .set_title("Choose the project folder")
                .set_directory(home())
                .pick_folder()
                .map(|p| p.display().to_string())
        )),
        _ => Err(format!("Command {cmd} does not exist.")),
    }
}

fn load(app: &Arc<App>) -> R<Value> {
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
        "path": doc.project_root().display().to_string(),
        "path_display": tilde(doc.project_root()),
        "agent": agent, "agent_name": agent::display_name(&agent), "watch_code": watch_code(&doc.dir), "limits": app.limits.lock().unwrap().clone(),
        "sections": sections, "threads": app.local()?.threads().map_err(e)?, "chats": chats,
        "render_types": crate::doc::RENDER_TYPES,
    }))
}

/// A user edit with a rev check: fails when someone else wrote the block since `rev`.
fn write_block(app: &Arc<App>, id: &str, rev: u64, f: impl FnOnce(&mut Block)) -> R<Value> {
    let doc = app.doc()?;
    let b = doc
        .write(id, Some(rev), "user", |b| {
            f(b);
            Ok(())
        })
        .map_err(e)?;
    app.block_json(&doc, &b)
}

fn regenerate(app: &Arc<App>, id: &str) -> R<Value> {
    let doc = app.doc()?;
    let b = doc.block(id).map_err(e)?;
    let g = b
        .generator
        .ok_or("This block was not generated from the graph.")?;
    let mut p = g.splitn(3, ':');
    let (tool, kind, scope) = (
        p.next().unwrap_or(""),
        p.next().unwrap_or(""),
        p.next().unwrap_or(""),
    );
    let b = crate::mcp::generate(&doc, &*app.graph(&doc)?, id, tool, kind, scope, true).map_err(e)?;
    app.block_json(&doc, &b)
}

/// Starts a chat run, or continues one. Events go to the session file and the browser.
fn send(app: &Arc<App>, chat: &str, message: &str, ctx: &Value, opts: &agent::Opts, compact: bool) -> R<()> {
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
    if compact && resume.is_none() {
        app.chats.lock().unwrap().get_mut(chat).map(|c| c.running = false);
        return Err("There is nothing to compact yet.".into());
    }
    let user = if compact {
        json!({"kind": "compact", "at": crate::local::now()})
    } else {
        json!({"kind": "user", "text": message, "context": ctx, "at": crate::local::now()})
    };
    local.append_event(chat, &user).map_err(e)?;
    app.emit("chat", json!({"chat": chat, "ev": user}));
    let cmd = agent::command(
        &agent_name,
        doc.project_root(),
        &if compact { message.to_string() } else { agent::prompt(message, ctx) },
        resume.as_deref(),
        opts,
    );
    let (a, id) = (app.clone(), chat.to_string());
    // The reply so far, sent as HTML about 15 times a second. Only whole replies go to the file.
    let live = Mutex::new((String::new(), Instant::now()));
    let run = cmd.and_then(|cmd| {
        agent::run(&agent_name, cmd, move |mut ev| {
            if ev["kind"] == "delta" {
                let mut l = live.lock().unwrap();
                l.0.push_str(ev["text"].as_str().unwrap_or(""));
                if l.1.elapsed() >= Duration::from_millis(66) {
                    l.1 = Instant::now();
                    let html = crate::render::md_html(&l.0);
                    a.emit("chat", json!({"chat": id, "ev": {"kind": "delta", "html": html}}));
                }
                return;
            }
            if ev["kind"] == "limits" {
                *a.limits.lock().unwrap() = ev.clone();
                a.emit("agent", json!({"limits": ev}));
                return;
            }
            ev["at"] = json!(crate::local::now());
            if ev["kind"] == "text" {
                live.lock().unwrap().0.clear();
                ev["html"] = json!(crate::render::md_html(ev["text"].as_str().unwrap_or("")));
            }
            if let Ok(l) = a.local() {
                let _ = l.append_event(&id, &ev);
            }
            if let Some(c) = a.chats.lock().unwrap().get_mut(&id) {
                match ev["kind"].as_str() {
                    Some("session") => c.agent_session = ev["id"].as_str().map(String::from),
                    Some("done") => {
                        c.running = false;
                        c.handle = None;
                    }
                    _ => {}
                }
            }
            a.emit("chat", json!({"chat": id, "ev": ev}));
        })
    });
    let mut chats = app.chats.lock().unwrap();
    let c = chats.get_mut(chat).ok_or("This chat is closed.")?;
    match run {
        Ok(r) => {
            if c.running {
                c.handle = Some(r);
            }
        }
        Err(err) => {
            c.running = false;
            let ev = json!({"kind": "done", "ok": false, "text": err.to_string()});
            let _ = local.append_event(chat, &ev);
            app.emit("chat", json!({"chat": chat, "ev": ev}));
        }
    }
    Ok(())
}

/// The agent's account, its plan limits, and a login that waits, if any.
fn agent_status(app: &Arc<App>) -> Value {
    let name = app.doc().map(|d| agent::configured(&d.dir)).unwrap_or_else(|_| "claude".into());
    let mut v = agent::account(&name);
    v["agent"] = json!(name);
    v["limits"] = app.limits.lock().unwrap().clone();
    if let Some((_, url)) = app.login.lock().unwrap().as_ref() {
        v["login"] = json!({"url": url});
    }
    v
}

fn chat_start(app: &Arc<App>, title: &str, message: &str, ctx: &Value, opts: &Value) -> R<String> {
    let id = format!("chat_{}", crate::local::rand_hex());
    let title = if title.trim().is_empty() {
        message.chars().take(40).collect()
    } else {
        title.to_string()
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
    send(app, &id, message, ctx, &agent::Opts::from(opts), false)?;
    Ok(id)
}

/// "Ask agent" on a comment: marks the thread for the agent and opens a chat scoped to its block.
fn ask_agent_comment(app: &Arc<App>, thread: &str, opts: &Value) -> R<String> {
    let l = app.local()?;
    let mut t = l.thread(thread).map_err(e)?;
    t.to_agent = true;
    l.save_thread(&t).map_err(e)?;
    let ctx = json!({"blocks": [t.block], "text": if t.quote.is_empty() { json!([]) } else { json!([{"block": t.block, "start": t.start, "end": t.end, "quote": t.quote}]) }, "caret": null});
    let msg = format!(
        "Answer comment thread {} on block {} with reply_comment. Change the block if the comment asks for it.",
        t.id, t.block
    );
    chat_start(app, &format!("Comment on {}", t.block), &msg, &ctx, opts)
}

/// The path with the home folder written as ~, for display.
fn tilde(p: &Path) -> String {
    match p.strip_prefix(home()) {
        Ok(rest) if rest.as_os_str().is_empty() => "~".into(),
        Ok(rest) => format!("~{}{}", std::path::MAIN_SEPARATOR, rest.display()),
        Err(_) => p.display().to_string(),
    }
}

fn home() -> PathBuf {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" })
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("/"))
}

fn folder(path: &str) -> R<PathBuf> {
    let path = PathBuf::from(path);
    let dir = std::fs::canonicalize(&path).map_err(|_| format!("Folder {} does not exist.", path.display()))?;
    if !dir.is_dir() {
        return Err(format!("{} is not a folder.", dir.display()));
    }
    Ok(dir)
}

/// Opens a project folder. Creates and indexes `.archeture/` first when the folder has none.
fn open_project(app: &Arc<App>, path: &str) -> R<String> {
    let dir = folder(path)?;
    let doc = match Doc::open(&dir) {
        Ok(d) => d,
        Err(_) => crate::init_project(&dir).map_err(e)?.0,
    };
    let root = doc.project_root().to_path_buf();
    activate(app, &root).map_err(e)?;
    Ok(root.display().to_string())
}

/// Makes `root` the open project and watches its files.
fn activate(app: &Arc<App>, root: &Path) -> anyhow::Result<()> {
    *app.start.lock().unwrap() = Some(root.to_path_buf());
    *app.graph.lock().unwrap() = (None, Arc::new(Graph::default()));
    let doc = Doc::open(root)?;
    let local = Local::for_project(root)?;
    *app.watcher.lock().unwrap() = Some(watch(app.clone(), &doc, &local)?);
    stop_code_worker(app);
    if watch_code(&doc.dir) {
        start_code_worker(app, &doc);
    }
    // The recent list is a convenience: a write error must not stop the project from opening.
    let _ = crate::local::add_recent(root);
    Ok(())
}

/// Pushes file changes to the browser: "block" (id), "outline" and "comments".
fn watch(app: Arc<App>, doc: &Doc, local: &Local) -> notify::Result<notify::RecommendedWatcher> {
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
                // graph.json replaced by the code worker, rebuild_graph or `archeture index`.
                ("graph", "graph.json") => ("graph", String::new()),
                ("comments", n) if n.ends_with(".json") => ("comments", String::new()),
                _ => continue,
            };
            if sent.insert(msg.clone()) {
                app.emit(msg.0, json!(msg.1));
            }
        }
    })?;
    w.watch(&doc.dir, RecursiveMode::Recursive)?;
    w.watch(&local.dir.join("comments"), RecursiveMode::NonRecursive)?;
    Ok(w)
}

// ---------- code worker ----------

/// Wait this long after the last code change before the graph is rebuilt.
const DEBOUNCE: Duration = Duration::from_secs(3);

const WATCH_NOTE: &str = "# Rebuild the code graph when the code changes. Default true.";

enum CodeMsg {
    Changed(PathBuf),
    Stop,
}

/// `watch_code = false` in .archeture/config.toml turns the code worker off. It is on by default.
fn watch_code(archeture_dir: &Path) -> bool {
    std::fs::read_to_string(archeture_dir.join("config.toml"))
        .ok()
        .and_then(|s| s.parse::<toml::Table>().ok())
        .and_then(|t| t.get("watch_code").and_then(|v| v.as_bool()))
        .unwrap_or(true)
}

/// Writes the setting as one line, so the other lines and their comments stay.
fn set_watch_code(archeture_dir: &Path, on: bool) -> io::Result<()> {
    let path = archeture_dir.join("config.toml");
    let old = std::fs::read_to_string(&path).unwrap_or_default();
    let mut lines: Vec<&str> = old
        .lines()
        .filter(|l| !l.trim_start().starts_with("watch_code") && *l != WATCH_NOTE)
        .collect();
    if !on {
        lines.extend([WATCH_NOTE, "watch_code = false"]);
    }
    std::fs::write(&path, lines.join("\n") + "\n")
}

fn stop_code_worker(app: &App) {
    if let Some(tx) = app.code_worker.lock().unwrap().take() {
        let _ = tx.send(CodeMsg::Stop);
    }
}

/// Starts the worker that watches the project's code and rebuilds the graph after a change.
fn start_code_worker(app: &Arc<App>, doc: &Doc) {
    stop_code_worker(app);
    let (tx, rx) = mpsc::channel();
    *app.code_worker.lock().unwrap() = Some(tx.clone());
    let (a, root, out) = (
        app.clone(),
        doc.project_root().to_path_buf(),
        doc.graph_path().with_file_name(""),
    );
    std::thread::spawn(move || {
        if let Err(err) = code_worker(&a, &root, &out, tx, rx) {
            eprintln!("The code watcher stopped: {err}");
        }
    });
}

/// The git-visible code files, relative to the root.
fn code_set(root: &Path) -> HashSet<String> {
    crate::files::list(root)
        .into_iter()
        .filter(|f| crate::graph::is_code_path(f))
        .collect()
}

/// Watches each folder that holds a git-visible file, one level deep. Folders that git ignores,
/// hidden folders (.git, .archeture) and build folders (target, node_modules) are not watched,
/// so their changes cost nothing. `extra` adds new folders before git lists a file in them.
fn watch_dirs(
    w: &mut notify::RecommendedWatcher,
    root: &Path,
    watched: &mut HashSet<PathBuf>,
    extra: &[PathBuf],
) {
    use notify::{RecursiveMode, Watcher};
    let listed = crate::files::list(root);
    let dirs = std::iter::once(root.to_path_buf())
        .chain(
            listed
                .iter()
                .filter_map(|f| root.join(f).parent().map(Path::to_path_buf)),
        )
        .chain(extra.iter().filter(|p| p.is_dir()).cloned());
    for d in dirs {
        if !watched.contains(&d) && w.watch(&d, RecursiveMode::NonRecursive).is_ok() {
            watched.insert(d);
        }
    }
    watched.retain(|d| d.is_dir());
}

/// The path relative to the root, with /, if it is not in a hidden or build folder.
fn rel_path(root: &Path, p: &Path) -> Option<String> {
    let r = p.strip_prefix(root).ok()?.to_string_lossy().replace('\\', "/");
    let skip = r
        .split('/')
        .any(|c| c.starts_with('.') || crate::files::SKIP.contains(&c));
    (!r.is_empty() && !skip).then_some(r)
}

/// The worker loop: collects changes until 3 s pass without one, then rebuilds the graph if a code
/// file changed, appeared or went away. The graph build is AST only (graphify-rs), with no LLM.
fn code_worker(
    app: &App,
    root: &Path,
    out: &Path,
    tx: Sender<CodeMsg>,
    rx: mpsc::Receiver<CodeMsg>,
) -> notify::Result<()> {
    use notify::EventKind;
    use notify::event::ModifyKind;
    let r = root.to_path_buf();
    let mut w = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        let Ok(ev) = res else { return };
        if ev.kind.is_access() || matches!(ev.kind, EventKind::Modify(ModifyKind::Metadata(_))) {
            return;
        }
        for p in ev.paths {
            if rel_path(&r, &p).is_some() {
                let _ = tx.send(CodeMsg::Changed(p));
            }
        }
    })?;
    let mut watched = HashSet::new();
    watch_dirs(&mut w, root, &mut watched, &[]);
    let mut known = code_set(root);
    loop {
        let mut changed = match rx.recv() {
            Ok(CodeMsg::Changed(p)) => vec![p],
            _ => return Ok(()),
        };
        loop {
            match rx.recv_timeout(DEBOUNCE) {
                Ok(CodeMsg::Changed(p)) => changed.push(p),
                Ok(CodeMsg::Stop) | Err(RecvTimeoutError::Disconnected) => return Ok(()),
                Err(RecvTimeoutError::Timeout) => break,
            }
        }
        watch_dirs(&mut w, root, &mut watched, &changed);
        let now = code_set(root);
        let hit = now != known
            || changed
                .iter()
                .any(|p| rel_path(root, p).is_some_and(|r| now.contains(&r)));
        known = now;
        if !hit {
            continue;
        }
        match crate::graph::rebuild(root, out) {
            Ok(sum) => {
                // The browser hears of it from the .archeture watcher, which sees graph.json change.
                *app.graph.lock().unwrap() = (None, Arc::new(Graph::default()));
                println!("Code changed. {sum}");
            }
            Err(err) => eprintln!("The code graph could not be rebuilt: {err}"),
        }
    }
}

// ---------- HTTP ----------

/// 256 random bits, from the OS-seeded keys of std's hasher.
fn new_token() -> String {
    (0..4u64)
        .map(|i| {
            let mut h = RandomState::new().build_hasher();
            h.write_u64(i);
            format!("{:016x}", h.finish())
        })
        .collect()
}

fn reply(s: &mut TcpStream, status: &str, ctype: &str, extra: &str, body: &[u8]) -> io::Result<()> {
    write!(
        s,
        "HTTP/1.1 {status}\r\nContent-Type: {ctype}\r\nContent-Length: {}\r\nCache-Control: no-store\r\n\
         X-Content-Type-Options: nosniff\r\n{extra}Connection: close\r\n\r\n",
        body.len()
    )?;
    s.write_all(body)
}

fn mime(path: &str) -> &'static str {
    match path.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "json" => "application/json",
        _ => "application/octet-stream",
    }
}

/// One connection, one request. The event stream keeps its connection open.
fn handle(mut s: TcpStream, app: &Arc<App>, token: &str, port: u16) -> io::Result<()> {
    s.set_read_timeout(Some(Duration::from_secs(30)))?;
    let mut r = BufReader::new(s.try_clone()?);
    let mut line = String::new();
    r.read_line(&mut line)?;
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or("").to_string();
    let target = parts.next().unwrap_or("").to_string();
    let mut headers = HashMap::new();
    loop {
        let mut h = String::new();
        if r.read_line(&mut h)? == 0 || h.trim_end().is_empty() {
            break;
        }
        if let Some((k, v)) = h.split_once(':') {
            headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
        }
    }
    let host = headers.get("host").map(String::as_str).unwrap_or("");
    if host != format!("127.0.0.1:{port}") && host != format!("localhost:{port}") {
        return reply(&mut s, "403 Forbidden", "text/plain", "", b"Use the address that archeture printed.");
    }
    let (path, query) = target.split_once('?').unwrap_or((&target, ""));

    let Some(cmd) = path.strip_prefix("/api/") else {
        let file = path.trim_start_matches('/');
        let file = if file.is_empty() { "index.html" } else { file };
        return match UI.get_file(file) {
            Some(f) => reply(&mut s, "200 OK", mime(file), &format!("Content-Security-Policy: {CSP}\r\n"), f.contents()),
            None => reply(&mut s, "404 Not Found", "text/plain", "", b"Not found."),
        };
    };

    let given = headers.get("x-archeture-token").map(String::as_str).or_else(|| {
        query
            .split('&')
            .find_map(|kv| kv.strip_prefix("token="))
    });
    if given != Some(token) {
        return reply(&mut s, "403 Forbidden", "text/plain", "", b"The access token is missing or wrong. Open the address that archeture printed.");
    }
    if cmd == "events" && method == "GET" {
        return events(s, app);
    }
    if method != "POST" {
        return reply(&mut s, "405 Method Not Allowed", "text/plain", "", b"Use POST.");
    }
    let len: usize = headers
        .get("content-length")
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    if len > MAX_BODY {
        return reply(&mut s, "413 Content Too Large", "text/plain", "", b"The request is too large.");
    }
    let mut body = vec![0; len];
    r.read_exact(&mut body)?;
    let args = if body.is_empty() {
        Ok(json!({}))
    } else {
        serde_json::from_slice::<Value>(&body).map_err(|err| format!("The request is not valid JSON: {err}"))
    };
    match args.and_then(|a| call(app, cmd, &a)) {
        Ok(v) => reply(&mut s, "200 OK", "application/json", "", v.to_string().as_bytes()),
        Err(m) => reply(&mut s, "400 Bad Request", "text/plain; charset=utf-8", "", m.as_bytes()),
    }
}

/// Server-sent events. A comment line every 15 s finds closed tabs, so their threads end.
fn events(mut s: TcpStream, app: &App) -> io::Result<()> {
    s.set_read_timeout(None)?;
    s.write_all(
        b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n: open\n\n",
    )?;
    let (tx, rx) = mpsc::channel();
    app.subs.lock().unwrap().push(tx);
    loop {
        match rx.recv_timeout(Duration::from_secs(15)) {
            Ok(m) => s.write_all(m.as_bytes())?,
            Err(RecvTimeoutError::Timeout) => s.write_all(b": ping\n\n")?,
            Err(RecvTimeoutError::Disconnected) => return Ok(()),
        }
    }
}

fn open_browser(url: &str) {
    use std::process::{Command, Stdio};
    let (prog, args): (&str, Vec<&str>) = if cfg!(windows) {
        ("cmd", vec!["/C", "start", "", url])
    } else if cfg!(target_os = "macos") {
        ("open", vec![url])
    } else {
        ("xdg-open", vec![url])
    };
    let mut cmd = Command::new(prog);
    cmd.args(args).stdout(Stdio::null()).stderr(Stdio::null());
    // A browser started here must not share our process group, or Ctrl+C would close it too.
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(&mut cmd, 0);
    let _ = cmd.spawn();
}

/// Serves the app until Ctrl+C. `port` 0 picks a free port. `ui_url` points the browser at
/// another server for the page (Vite in dev mode), which forwards /api here.
pub fn open(start: PathBuf, port: u16, browser: bool, ui_url: Option<String>) -> anyhow::Result<()> {
    let listener = TcpListener::bind(("127.0.0.1", port))?;
    let port = listener.local_addr()?.port();
    let token = new_token();
    let app = Arc::new(App {
        start: Mutex::new(None),
        watcher: Mutex::new(None),
        code_worker: Mutex::new(None),
        chats: Mutex::new(HashMap::new()),
        graph: Mutex::new((None, Arc::new(Graph::default()))),
        subs: Mutex::new(vec![]),
        limits: Mutex::new(Value::Null),
        login: Mutex::new(None),
    });
    // A folder without a document opens the start screen.
    if let Ok(d) = Doc::open(&start) {
        activate(&app, &d.project_root().to_path_buf())?;
    }
    let base = ui_url.unwrap_or_else(|| format!("http://127.0.0.1:{port}"));
    let url = format!("{}/?token={token}", base.trim_end_matches('/'));
    println!("archeture is running at:\n\n  {url}\n\nPress Ctrl+C to stop.");
    if browser {
        open_browser(&url);
    }
    for stream in listener.incoming() {
        let Ok(stream) = stream else { continue };
        let (app, token) = (app.clone(), token.clone());
        std::thread::spawn(move || {
            let _ = handle(stream, &app, &token, port);
        });
    }
    Ok(())
}
