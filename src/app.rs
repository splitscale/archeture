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
    /// The document that the agent writes.
    doc: String,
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
    fn project(&self) -> R<PathBuf> {
        self.start
            .lock()
            .unwrap()
            .clone()
            .ok_or("No project is open.".into())
    }

    /// The document that a request names.
    fn doc(&self, a: &Value) -> R<Doc> {
        self.doc_id(a["doc"].as_str().ok_or("No document is open.")?)
    }

    fn doc_id(&self, id: &str) -> R<Doc> {
        Doc::open(&self.project()?, Some(id)).map_err(e)
    }

    fn local(&self) -> R<Local> {
        Local::for_project(&self.project()?).map_err(e)
    }

    /// The agent CLI of the project.
    fn agent(&self) -> String {
        agent::configured(&self.project().unwrap_or_default().join(".archeture"))
    }

    fn graph(&self, doc: &Doc) -> R<Arc<Graph>> {
        let m = std::fs::metadata(doc.graph_path())
            .and_then(|m| m.modified())
            .ok();
        let mut g = self.graph.lock().unwrap();
        if g.0 != m || m.is_none() {
            *g = (
                m,
                Arc::new(
                    crate::store::Store::open_current(doc.project_root(), &doc.graph_path())
                        .and_then(|s| s.graph())
                        .map_err(e)?,
                ),
            );
        }
        Ok(g.1.clone())
    }

    fn block_json(&self, doc: &Doc, b: &Block) -> R<Value> {
        let ids = self.graph(doc)?.ids();
        Ok(json!({
            "id": b.id, "section": b.section, "render_as": b.render_as, "lang": b.lang, "content": b.content,
            "html": block_html(b), "rev": b.rev, "origin": b.origin, "generator": b.generator, "cites": b.cites,
            "status": Doc::status(b, &ids), "indent": b.indent,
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
/// The notes to append: `lines` (a list) or `line`, one per line, with blank ones left out.
fn note_lines(a: &Value) -> R<String> {
    let list: Vec<String> = match a["lines"].as_array() {
        Some(l) => l.iter().filter_map(|v| v.as_str()).map(String::from).collect(),
        None => vec![arg_str(a, "line")?],
    };
    let lines: Vec<&str> = list.iter().flat_map(|l| l.lines()).map(str::trim_end).filter(|l| !l.trim().is_empty()).collect();
    if lines.is_empty() {
        return Err("There is no note to add.".into());
    }
    Ok(lines.join("\n"))
}
fn arg_opt_usize(a: &Value, k: &str) -> Option<usize> {
    a[k].as_u64().map(|n| n as usize)
}

/// Runs one command. `a` holds its arguments by name.
fn call(app: &Arc<App>, cmd: &str, a: &Value) -> R<Value> {
    let s = |k| arg_str(a, k);
    let ok = |_: ()| Value::Null;
    match cmd {
        "load" => load(app, a),
        "get_block" => {
            let doc = app.doc(a)?;
            app.block_json(&doc, &doc.block(&s("id")?).map_err(e)?)
        }
        // Adds lines to the Meeting notes of the document (a Project Charter), in one write, with no rev
        // check: notes only add lines. `lines` is the notes the user committed together; `line` is one note.
        "append_note" => {
            let doc = app.doc(a)?;
            let line = note_lines(a)?;
            let sec = doc.file.sections.iter().find(|x| x.title == "Meeting notes").ok_or("This document has no Meeting notes section.")?;
            let id = sec.blocks.first().cloned().ok_or("The Meeting notes section has no block.")?;
            let b = doc
                .write(&id, None, "user", |b| {
                    let body = b.content.trim_end();
                    b.content = if body.is_empty() { format!("{line}\n") } else { format!("{body}\n{line}\n") };
                    Ok(())
                })
                .map_err(e)?;
            app.block_json(&doc, &b)
        }
        "save_block" => {
            let content = s("content")?;
            write_block(app, a, &s("id")?, arg_u64(a, "rev")?, |b| b.content = content)
        }
        "turn_into" => {
            let render_as = s("render_as")?;
            crate::doc::check_render_type(&render_as).map_err(e)?;
            write_block(app, a, &s("id")?, arg_u64(a, "rev")?, |b| b.render_as = render_as)
        }
        "highlight_range" => {
            let (start, end) = (arg_u64(a, "start")? as usize, arg_u64(a, "end")? as usize);
            write_block(app, a, &s("id")?, arg_u64(a, "rev")?, |b| {
                b.content = highlight(&b.content, start, end)
            })
        }
        "regenerate" => regenerate(app, a, &s("id")?),
        "insert_block" => Ok(json!(
            app.doc(a)?
                .insert_after(&s("after")?, &s("render_as")?)
                .map_err(e)?
                .id
        )),
        "duplicate_block" => Ok(json!(app.doc(a)?.duplicate(&s("id")?).map_err(e)?.id)),
        "delete_block" => app.doc(a)?.delete(&s("id")?).map_err(e).map(ok),
        "restore_block" => {
            let mut b: Block = serde_json::from_value(a["block"].clone()).map_err(e)?;
            b.content = a["block"]["content"].as_str().unwrap_or("").to_string();
            let mut doc = app.doc(a)?;
            let b = doc.restore(b, a["before"].as_str()).map_err(e)?;
            app.block_json(&doc, &b)
        }
        "move_block" => app
            .doc(a)?
            .move_block(&s("id")?, &s("section")?, a["before"].as_str(), a["indent"].as_u64().map(|n| n.min(1) as u8))
            .map_err(e)
            .map(ok),
        "set_context" => app.local()?.set_context(&a["ctx"]).map_err(e).map(ok),
        "add_comment" => Ok(json!(
            app.local()?
                .add_thread(
                    &app.doc(a)?.id,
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
        "list_threads" => Ok(json!(app.local()?.threads(&app.doc(a)?.id).map_err(e)?)),
        "resolve_comment" => {
            let l = app.local()?;
            let mut t = l.thread(&s("thread")?).map_err(e)?;
            t.resolved = true;
            l.save_thread(&t).map_err(e).map(ok)
        }
        "chat_start" => chat_start(
            app,
            &app.doc(a)?.id,
            a["title"].as_str().unwrap_or(""),
            &s("message")?,
            &a["ctx"],
            a,
        )
        .map(Value::from),
        "chat_send" => send(app, &s("chat")?, &s("message")?, &a["ctx"], &agent::Opts::from(a), false).map(ok),
        "chat_compact" => {
            if app.agent() != "claude" {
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
        // Every agent archeture can run, installed or not, with its account. The project's agent first.
        "agents_status" => {
            let cur = app.agent();
            let mut names = vec![cur.clone()];
            names.extend(agent::KNOWN.iter().map(|n| n.to_string()).filter(|n| *n != cur));
            let list: Vec<Value> = names
                .iter()
                .map(|n| if *n == cur { agent_status(app) } else { agent_entry(n) })
                .collect();
            Ok(json!(list))
        }
        // The agent of new chats in this project, kept in .archeture/config.toml.
        "set_agent" => {
            let name = arg_str(a, "agent")?;
            if !agent::KNOWN.contains(&name.as_str()) {
                return Err(format!("Agent {name} is not supported."));
            }
            let root = app.project()?;
            set_config_agent(&root.join(".archeture"), &name).map_err(e)?;
            *app.limits.lock().unwrap() = Value::Null;
            app.emit("docs", Value::Null);
            Ok(agent_status(app))
        }
        "agent_login" => {
            let name = a["agent"].as_str().map(String::from).unwrap_or_else(|| app.agent());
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
        "agent_logout" => {
            agent::logout(&a["agent"].as_str().map(String::from).unwrap_or_else(|| app.agent())).map_err(e)?;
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
                doc: evs[0]["doc"].as_str().unwrap_or("sad").into(),
                handle: None,
                agent_session: session.map(String::from),
                running: false,
            });
            Ok(json!(title))
        }
        "chat_events" => Ok(json!(app.local()?.events(&s("chat")?))),
        "ask_agent_comment" => ask_agent_comment(app, &s("thread")?, a).map(Value::from),
        "export" => {
            let doc = app.doc(a)?;
            crate::export_to(&doc, &s("kind")?, None)
                .map(|p| json!(p.display().to_string()))
                .map_err(e)
        }
        // Opens an exported file, or its folder, with the desktop's own app. Only files in the export folder.
        "open_export" => {
            let doc = app.doc(a)?;
            let dir = doc.root.join("export").canonicalize().map_err(e)?;
            let path = std::path::PathBuf::from(s("path")?).canonicalize().map_err(e)?;
            if !path.starts_with(&dir) {
                return Err("Only an exported file can be opened.".into());
            }
            open_with_desktop(&path, a["folder"].as_bool().unwrap_or(false)).map_err(e)?;
            Ok(Value::Null)
        }
        // The HTML export, for the browser to print.
        "print_html" => crate::render::export_html(&app.doc(a)?).map(Value::from).map_err(e),
        "issues" => {
            let doc = app.doc(a)?;
            let g = app.graph(&doc)?;
            let print = |c: &str| g.print(c);
            doc.seed_prints(&print).map_err(e)?;
            doc.validate_with(&g.ids(), &print).map(|v| json!(v)).map_err(e)
        }
        // After a text edit: the person checked the text against its cites.
        "keep_text" => {
            let doc = app.doc(a)?;
            let g = app.graph(&doc)?;
            doc.keep_text(&s("block")?, &|c| g.print(c)).map_err(e).map(|_| Value::Null)
        }
        // After a code change: "still true" keeps the code's print now, "detach" drops the cite.
        // Where each code link of a block points: the name, the file and the line, from the code graph. A
        // link whose code left the graph keeps the name and file of its print, with no line.
        "code_refs" => {
            let doc = app.doc(a)?;
            let b = doc.block(&s("block")?).map_err(e)?;
            let graph = app.graph(&doc)?;
            let refs: Vec<Value> = b
                .cites
                .iter()
                .map(|id| match graph.node(id) {
                    Some(n) => json!({
                        "id": id, "label": n.label.trim_start_matches('.'), "file": n.source_file,
                        "line": n.source_location.as_deref().and_then(|l| l.trim_start_matches('L').parse::<u64>().ok()),
                    }),
                    None => {
                        let mut it = b.prints.get(id).map(|p| p.splitn(3, ' ').skip(1).map(String::from).collect::<Vec<_>>()).unwrap_or_default().into_iter();
                        let (label, file) = (it.next().unwrap_or_else(|| id.clone()), it.next().unwrap_or_default());
                        json!({"id": id, "label": label, "file": file, "line": null, "gone": true})
                    }
                })
                .collect();
            // Paths written as inline code (`web/src/`, `src/app.rs`) that are in the project: a file or a folder.
            let files = project_files(&app.project()?);
            let mut seen = std::collections::HashSet::new();
            let mut refs = refs;
            for code in b.content.split('`').skip(1).step_by(2) {
                let path = code.trim().trim_end_matches(['.', ',', ':', ';']);
                if path.contains(char::is_whitespace) || !(path.contains('/') || path.contains('.')) || !seen.insert(path.to_string()) {
                    continue;
                }
                if let Some((kind, count)) = crate::files::path_kind(&files, path) {
                    refs.push(json!({"id": format!("path:{path}"), "label": path, "file": path.trim_end_matches('/'), "line": null, "kind": kind, "count": count}));
                }
            }
            Ok(json!(refs))
        }
        "keep_cite" => {
            let doc = app.doc(a)?;
            let cite = s("cite")?;
            let print = if a["detach"] == true {
                None
            } else {
                Some(app.graph(&doc)?.print(&cite).ok_or("The code is not in the graph any more. Link the text to the code that took its place, or detach it.")?)
            };
            doc.keep_cite(&s("block")?, &cite, print).map_err(e).map(|_| Value::Null)
        }
        "ignore_issue" => app
            .doc(a)?
            .ignore(&s("key")?, a["ignored"] == true)
            .map_err(e)
            .map(ok),
        "new_doc" => {
            let links: Vec<String> = serde_json::from_value(a["links"].clone()).unwrap_or_default();
            let project = app.project()?;
            let first = !project.join(".archeture").is_dir();
            let doc = crate::new_document(&project, &s("kind")?, a["title"].as_str().unwrap_or(""), &links).map_err(e)?;
            if first {
                activate(app, &project).map_err(e)?;
            }
            app.emit("docs", Value::Null);
            Ok(json!(doc.id))
        }
        "rename_doc" => {
            app.doc_id(&s("id")?)?.rename(&s("title")?).map_err(e)?;
            app.emit("docs", Value::Null);
            Ok(Value::Null)
        }
        // The icon and color of one document; empty values give it back its kind's.
        "set_doc_look" => {
            let mut d = app.doc_id(&s("id")?)?;
            d.set_look(a["icon"].as_str().unwrap_or(""), a["color"].as_str().unwrap_or("")).map_err(e)?;
            app.emit("docs", Value::Null);
            Ok(Value::Null)
        }
        // A project's own kind, new or changed, or the icon and color of a built-in one.
        "save_kind" => {
            let root = crate::doc::find_root(&app.project()?).map_err(e)?;
            let k: crate::kinds::Kind = serde_json::from_value(a["kind"].clone()).map_err(e)?;
            let id = crate::kinds::save(&root, k).map_err(e)?;
            app.emit("docs", Value::Null);
            Ok(json!(id))
        }
        "delete_kind" => {
            let root = crate::doc::find_root(&app.project()?).map_err(e)?;
            crate::kinds::delete(&root, &s("id")?).map_err(e)?;
            app.emit("docs", Value::Null);
            Ok(Value::Null)
        }
        // Save as template: a new kind from a document's outline, with the name and the rest from the dialog.
        "kind_from_doc" => {
            let d = app.doc_id(&s("doc")?)?;
            let mut k = crate::kinds::from_doc(&d, a["text"] == true).map_err(e)?;
            let f = |key: &str| a["kind"][key].as_str().unwrap_or("").to_string();
            (k.name, k.tag, k.summary, k.icon, k.color) = (f("name"), f("tag"), f("summary"), f("icon"), f("color"));
            if !f("prompt").trim().is_empty() {
                k.prompt = f("prompt");
            }
            let id = crate::kinds::save(&d.root, k).map_err(e)?;
            app.emit("docs", Value::Null);
            Ok(json!(id))
        }
        "copy_doc" => {
            let d = app.doc_id(&s("id")?)?.copy().map_err(e)?;
            app.emit("docs", Value::Null);
            Ok(json!(d.id))
        }
        "open_project" => open_project(app, &s("path")?).map(Value::from),
        // The search box (Ctrl K): documents and code that match the words, from the code store.
        "search" => {
            let doc = app.doc(a)?;
            let mut store = crate::store::Store::open_current(doc.project_root(), &doc.graph_path()).map_err(e)?;
            store.ensure_docs(&doc.root).map_err(e)?;
            store.search_all(a["query"].as_str().unwrap_or(""), 30).map_err(e)
        }
        // Rebuilds the code graph now, from the Settings menu.
        "rebuild_graph" => {
            let root = app.project()?;
            let sum = crate::graph::rebuild(&root, &crate::doc::graph_dir(&root)).map_err(e)?;
            *app.graph.lock().unwrap() = (None, Arc::new(Graph::default()));
            sync_store(&root, &crate::doc::graph_dir(&root));
            Ok(json!(sum.to_string()))
        }
        // Lets the agent search the web and read pages, or not, for this project.
        "set_web" => {
            let root = app.project()?;
            let on = a["on"].as_bool().ok_or("Argument on is missing.")?;
            set_web(&root.join(".archeture"), on).map_err(e)?;
            Ok(json!(on))
        }
        // Turns the worker that rebuilds the graph on code changes on or off, for this project.
        "set_watch_code" => {
            let root = app.project()?;
            let on = a["on"].as_bool().ok_or("Argument on is missing.")?;
            set_watch_code(&root.join(".archeture"), on).map_err(e)?;
            if on {
                start_code_worker(app, &root);
            } else {
                stop_code_worker(app);
            }
            Ok(json!(on))
        }
        "list_files" => {
            let files = crate::files::list(&app.project()?);
            Ok(json!(crate::files::complete(&files, a["query"].as_str().unwrap_or(""), 50)))
        }
        // Documents of the recent projects, last changed first.
        "mentions" => {
            let doc = app.doc(a)?;
            mentions(&doc, &*app.graph(&doc)?, a["query"].as_str().unwrap_or("")).map_err(e)
        }
        // Lines around a place in the code, for a mention.
        "read_code" => {
            let line = arg_opt_usize(a, "line");
            let from = line.map(|l| l.saturating_sub(8).max(1));
            let text = crate::files::read(&app.project()?, &s("path")?, from, Some(from.unwrap_or(1) + 40)).map_err(e)?;
            Ok(json!(text.split_once('\n').map_or("", |x| x.1)))
        }
        "recent_docs" => {
            let mut out: Vec<(u64, Value)> = crate::local::recent()
                .iter()
                .filter_map(|p| crate::doc::find_root(p).ok())
                .flat_map(|r| crate::doc::list(&r))
                .map(|d| {
                    let at = d.changed();
                    let root = d.project_root();
                    let folder = root.join(".archeture/docs").join(&d.id);
                    (at, json!({"path": root.display().to_string(), "id": d.id, "tag": d.kind().tag, "title": d.title(), "folder": tilde(&folder), "at": at}))
                })
                .collect();
            out.sort_by_key(|x| std::cmp::Reverse(x.0));
            Ok(json!(out.into_iter().take(8).map(|x| x.1).collect::<Vec<_>>()))
        }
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

/// The documents of the project, and the one that the request names. Without a name: the one that
/// changed last. `home` asks for the list only.
fn load(app: &Arc<App>, a: &Value) -> R<Value> {
    let root = app.project().ok().and_then(|p| crate::doc::find_root(&p).ok());
    let kinds = crate::kinds::for_project(root.as_deref());
    let Ok(project) = app.project() else {
        return Ok(json!({"no_project": true, "kinds": kinds, "docs": []}));
    };
    let list = crate::doc::find_root(&project).map(|r| crate::doc::list(&r)).unwrap_or_default();
    let docs: Vec<Value> = list
        .iter()
        .map(|d| {
            let has = |s: &&crate::doc::Section| d.blocks(s).is_ok_and(|b| b.iter().any(|b| !b.content.trim().is_empty()));
            let req = || d.file.sections.iter().filter(|s| s.required);
            json!({"id": d.id, "kind": d.file.kind, "tag": d.kind().tag, "title": d.title(), "icon": d.file.icon, "color": d.file.color, "done": req().filter(has).count(), "total": req().count()})
        })
        .collect();
    let base = json!({
        "project": project.file_name().map(|n| n.to_string_lossy().into_owned()),
        "path": project.display().to_string(), "path_display": tilde(&project), "docs": docs, "kinds": kinds,
    });
    let want = a["doc"].as_str();
    let found = list.iter().find(|d| Some(d.id.as_str()) == want);
    let Some(doc) = found.or_else(|| list.iter().max_by_key(|d| d.changed())).filter(|_| a["home"] != true) else {
        let mut v = base;
        v["no_doc"] = json!(true);
        return Ok(v);
    };
    let mut sections = vec![];
    for s in &doc.file.sections {
        let blocks = s
            .blocks
            .iter()
            .map(|id| {
                doc.block(id)
                    .map_err(e)
                    .and_then(|b| app.block_json(doc, &b))
            })
            .collect::<R<Vec<_>>>()?;
        sections.push(json!({"id": s.id, "num": s.num, "title": s.title, "blocks": blocks}));
    }
    let agent = app.agent();
    let chats: Vec<Value> = app
        .chats
        .lock()
        .unwrap()
        .iter()
        .map(|(id, c)| json!({"id": id, "title": c.title, "running": c.running}))
        .collect();
    let mut v = json!({
        "doc": {"id": doc.id, "kind": doc.file.kind, "title": doc.title(), "write": doc.kind().write},
        "agent": agent, "agent_name": agent::display_name(&agent), "watch_code": watch_code(&doc.root), "web": agent::web(&doc.root), "limits": app.limits.lock().unwrap().clone(),
        "sections": sections, "threads": app.local()?.threads(&doc.id).map_err(e)?, "chats": chats,
        "render_types": crate::doc::RENDER_TYPES,
    });
    v.as_object_mut().unwrap().extend(base.as_object().unwrap().clone());
    Ok(v)
}

/// What @ can mention in the text: sections of this document and the others, symbols and files.
fn mentions(doc: &Doc, g: &Graph, query: &str) -> anyhow::Result<Value> {
    let q = query.to_lowercase();
    let mut out = vec![];
    let mut docs = crate::doc::list(&doc.root);
    docs.sort_by_key(|d| d.id != doc.id);
    for d in &docs {
        let own = d.id == doc.id;
        let found = d
            .file
            .sections
            .iter()
            .filter(|s| !s.num.is_empty() && format!("{} {}", s.num, s.title).to_lowercase().contains(&q))
            .take(if own { 5 } else { 3 });
        for s in found {
            let label = if own { format!("Section {}, {}", s.num, s.title) } else { format!("{} {}", s.num, s.title) };
            let href = if own { format!("#{}", s.id) } else { format!("#{}/{}", d.id, s.id) };
            out.push(json!({"group": "Sections", "title": label, "detail": if own { "" } else { d.title() }, "label": label, "href": href}));
        }
    }
    if !q.is_empty() {
        // Rows of this document's tables that start with an ID, for example a condition of a Test Specification.
        let rows = doc.file.sections.iter().flat_map(|s| s.blocks.iter()).filter_map(|id| doc.block(id).ok());
        let rows = rows.flat_map(|b| crate::doc::id_rows(&b.content));
        for (id, text) in rows.filter(|(id, t)| format!("{id} {t}").to_lowercase().contains(&q)).take(8) {
            out.push(json!({"group": "Rows", "title": id, "detail": text, "label": id, "href": format!("#id:{id}")}));
        }
        for (name, at, href) in g.find(query, 8) {
            out.push(json!({"group": "Code", "title": name, "detail": at, "label": name, "href": href}));
        }
    }
    let files = crate::files::list(doc.project_root());
    for f in crate::files::complete(&files, query, 8).into_iter().filter(|f| !f.ends_with('/')) {
        // The text names the module: the document never shows a path. The link still opens the file.
        let name = f.rsplit('/').next().unwrap_or(&f).split('.').next().unwrap_or(&f).to_string();
        out.push(json!({"group": "Files", "title": f, "detail": "", "label": name, "href": format!("code:{}", f.replace(' ', "%20"))}));
    }
    Ok(json!(out))
}

/// A user edit with a rev check: fails when someone else wrote the block since `rev`.
fn write_block(app: &Arc<App>, a: &Value, id: &str, rev: u64, f: impl FnOnce(&mut Block)) -> R<Value> {
    let doc = app.doc(a)?;
    let b = doc
        .write(id, Some(rev), "user", |b| {
            f(b);
            Ok(())
        })
        .map_err(e)?;
    app.block_json(&doc, &b)
}

fn regenerate(app: &Arc<App>, a: &Value, id: &str) -> R<Value> {
    let doc = app.doc(a)?;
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
    let doc_id = app.chats.lock().unwrap().get(chat).map(|c| c.doc.clone()).ok_or("This chat is closed.")?;
    let doc = app.doc_id(&doc_id)?;
    let local = app.local()?;
    let agent_name = app.agent();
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
        &doc,
        &if compact { message.to_string() } else { agent::prompt(message, ctx) },
        resume.as_deref(),
        opts,
    );
    let (a, id) = (app.clone(), chat.to_string());
    // The reply so far, sent as HTML about 15 times a second. Only whole replies go to the file.
    let live = Mutex::new((String::new(), Instant::now()));
    // The tool call being written: its name, its input so far, and whether the page was told its block.
    let pending = Mutex::new((String::new(), String::new(), false));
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
            if ev["kind"] == "tool_input" {
                let mut p = pending.lock().unwrap();
                if let Some(n) = ev["name"].as_str() {
                    *p = (n.to_string(), String::new(), false);
                    return;
                }
                if p.2 || !agent::WRITES.contains(&p.0.as_str()) {
                    return;
                }
                p.1.push_str(ev["json"].as_str().unwrap_or(""));
                if let Some(b) = agent::write_target(&p.0, &p.1) {
                    p.2 = true;
                    a.emit("chat", json!({"chat": id, "ev": {"kind": "writing", "block": b, "add": p.0 == "add_block"}}));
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

/// One agent's account, with its id and its name.
fn agent_entry(name: &str) -> Value {
    let mut v = agent::account(name);
    v["agent"] = json!(name);
    v["name"] = json!(agent::display_name(name));
    v
}

/// The project's agent: its account, its plan limits, and a login that waits, if any.
fn agent_status(app: &Arc<App>) -> Value {
    let name = app.agent();
    let mut v = agent_entry(&name);
    v["limits"] = app.limits.lock().unwrap().clone();
    if let Some((_, url)) = app.login.lock().unwrap().as_ref() {
        v["login"] = json!({"url": url});
    }
    v
}

fn chat_start(app: &Arc<App>, doc: &str, title: &str, message: &str, ctx: &Value, opts: &Value) -> R<String> {
    let id = format!("chat_{}", crate::local::rand_hex());
    let title = if title.trim().is_empty() {
        message.chars().take(40).collect()
    } else {
        title.to_string()
    };
    app.local()?
        .append_event(&id, &json!({"kind": "meta", "title": title, "doc": doc}))
        .map_err(e)?;
    app.chats.lock().unwrap().insert(
        id.clone(),
        Chat {
            title,
            doc: doc.into(),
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
    chat_start(app, &t.doc, &format!("Comment on {}", t.block), &msg, &ctx, opts)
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

/// Opens a project folder. A folder without documents opens with an empty list, and nothing is written to it.
fn open_project(app: &Arc<App>, path: &str) -> R<String> {
    let dir = folder(path)?;
    let root = match crate::doc::find_root(&dir) {
        Ok(r) => r.parent().unwrap().to_path_buf(),
        Err(_) => dir,
    };
    activate(app, &root).map_err(e)?;
    Ok(root.display().to_string())
}

/// Makes `root` the open project and watches its files.
fn activate(app: &Arc<App>, root: &Path) -> anyhow::Result<()> {
    *app.start.lock().unwrap() = Some(root.to_path_buf());
    *app.graph.lock().unwrap() = (None, Arc::new(Graph::default()));
    let dir = root.join(".archeture");
    if !dir.is_dir() {
        *app.watcher.lock().unwrap() = None;
        return Ok(());
    }
    let local = Local::for_project(root)?;
    *app.watcher.lock().unwrap() = Some(watch(app.clone(), &dir, &local)?);
    stop_code_worker(app);
    if watch_code(&dir) {
        start_code_worker(app, root);
    }
    // The recent list is a convenience: a write error must not stop the project from opening.
    let _ = crate::local::add_recent(root);
    Ok(())
}

/// Pushes file changes to the browser: "block" (id), "outline", "graph" and "comments".
fn watch(app: Arc<App>, dir: &Path, local: &Local) -> notify::Result<notify::RecommendedWatcher> {
    use notify::{RecursiveMode, Watcher};
    let archeture = dir.to_path_buf();
    // docs.db rows written after this seq are news to the browser.
    let mut seq = crate::doc::changes(&archeture, i64::MAX).map_or(0, |c| c.2);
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
            if name == crate::doc::DB {
                let Ok((mut docs, mut blocks, last)) = crate::doc::changes(&archeture, seq) else { continue };
                if last < seq {
                    // Another docs.db, for example after a git checkout: all of it is new.
                    let Ok(all) = crate::doc::changes(&archeture, 0) else { continue };
                    (docs, blocks) = (all.0, all.1);
                }
                seq = last;
                let msgs = blocks.into_iter().map(|b| ("block", b));
                for msg in msgs.chain((!docs.is_empty()).then(|| ("outline", String::new()))) {
                    if sent.insert(msg.clone()) {
                        app.emit(msg.0, json!(msg.1));
                    }
                }
                continue;
            }
            let msg = match (parent.as_str(), name.as_str()) {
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
    w.watch(dir, RecursiveMode::Recursive)?;
    w.watch(&local.dir.join("comments"), RecursiveMode::NonRecursive)?;
    let graph = local.dir.join("graph");
    std::fs::create_dir_all(&graph)?;
    w.watch(&graph, RecursiveMode::NonRecursive)?;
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

const WEB_NOTE: &str = "# Let the agent search the web and read pages. Default true.";

/// Writes the setting as one line, so the other lines and their comments stay.
fn set_web(archeture_dir: &Path, on: bool) -> io::Result<()> {
    let path = archeture_dir.join("config.toml");
    let old = std::fs::read_to_string(&path).unwrap_or_default();
    let mut lines: Vec<&str> = old
        .lines()
        .filter(|l| !l.trim_start().starts_with("web ") && !l.trim_start().starts_with("web=") && *l != WEB_NOTE)
        .collect();
    if !on {
        lines.extend([WEB_NOTE, "web = false"]);
    }
    std::fs::write(&path, lines.join("\n") + "\n")
}

/// Writes `agent = "<name>"` as one line, so the other lines and their comments stay.
fn set_config_agent(archeture_dir: &Path, name: &str) -> io::Result<()> {
    let path = archeture_dir.join("config.toml");
    let old = std::fs::read_to_string(&path).unwrap_or_default();
    let mut done = false;
    let mut lines: Vec<String> = old
        .lines()
        .map(|l| {
            let t = l.trim_start();
            if !done && (t.starts_with("agent ") || t.starts_with("agent=")) {
                done = true;
                format!("agent = \"{name}\"")
            } else {
                l.to_string()
            }
        })
        .collect();
    if !done {
        // At the top: a key after a [table] header would belong to that table.
        lines.insert(0, format!("agent = \"{name}\""));
    }
    std::fs::write(&path, lines.join("\n") + "\n")
}

fn stop_code_worker(app: &App) {
    if let Some(tx) = app.code_worker.lock().unwrap().take() {
        let _ = tx.send(CodeMsg::Stop);
    }
}

/// Starts the worker that watches the project's code and rebuilds the graph after a change.
fn start_code_worker(app: &Arc<App>, project: &Path) {
    stop_code_worker(app);
    let (tx, rx) = mpsc::channel();
    *app.code_worker.lock().unwrap() = Some(tx.clone());
    let (a, root, out) = (
        app.clone(),
        project.to_path_buf(),
        crate::doc::graph_dir(project),
    );
    std::thread::spawn(move || {
        if let Err(err) = code_worker(&a, &root, &out, tx, rx) {
            eprintln!("The code watcher stopped: {err}");
        }
    });
}

/// Imports graph.json in `out` into the code store: the graph and its search index, in one transaction.
fn sync_store(root: &Path, out: &Path) {
    if let Err(err) = crate::store::sync_project(root, &out.join("graph.json")) {
        eprintln!("The code store could not be updated: {err}");
    }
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
    // The index can be older than the graph: the code changed while the app was closed.
    sync_store(root, out);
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
                // The browser hears of it from the project watcher, which sees graph.json change.
                *app.graph.lock().unwrap() = (None, Arc::new(Graph::default()));
                println!("Code changed. {sum}");
                sync_store(root, out);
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

/// The project's files, listed again at most every 10 seconds: each block asks for its code links, and the
/// list runs git.
fn project_files(root: &std::path::Path) -> Arc<Vec<String>> {
    static CACHE: Mutex<Option<(Instant, std::path::PathBuf, Arc<Vec<String>>)>> = Mutex::new(None);
    let mut c = CACHE.lock().unwrap();
    if let Some((at, r, files)) = c.as_ref()
        && r == root
        && at.elapsed() < Duration::from_secs(10)
    {
        return files.clone();
    }
    let files = Arc::new(crate::files::list(root));
    *c = Some((Instant::now(), root.to_path_buf(), files.clone()));
    files
}

/// Serves the app until Ctrl+C. `port` 0 picks a free port. `ui_url` points the browser at
/// another server for the page (Vite in dev mode), which forwards /api here.
pub fn open(start: PathBuf, doc: Option<String>, port: u16, browser: bool, ui_url: Option<String>) -> anyhow::Result<()> {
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
    if let Ok(root) = crate::doc::find_root(&start) {
        activate(&app, root.parent().unwrap())?;
        if let Some(id) = &doc {
            Doc::open(&start, Some(id))?;
        }
    } else if let Some(id) = doc {
        anyhow::bail!("Document {id} does not exist.");
    }
    let base = ui_url.unwrap_or_else(|| format!("http://127.0.0.1:{port}"));
    let doc = doc.map(|d| format!("&doc={d}")).unwrap_or_default();
    let url = format!("{}/?token={token}{doc}", base.trim_end_matches('/'));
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

/// Opens `path` with the desktop's default app, or shows it in the file manager when `folder` is set.
fn open_with_desktop(path: &Path, folder: bool) -> std::io::Result<()> {
    use std::process::{Command, Stdio};
    let mut cmd = if cfg!(target_os = "macos") {
        let mut c = Command::new("open");
        if folder {
            c.arg("-R");
        }
        c.arg(path);
        c
    } else if cfg!(windows) {
        let mut c = Command::new("explorer");
        if folder {
            c.arg(format!("/select,{}", path.display()));
        } else {
            c.arg(path);
        }
        c
    } else {
        // xdg-open cannot select a file: open its folder instead.
        let mut c = Command::new("xdg-open");
        c.arg(if folder { path.parent().unwrap_or(path) } else { path });
        c
    };
    cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::note_lines;
    use serde_json::json;

    #[test]
    fn notes_commit_as_one_block_of_lines() {
        let a = json!({ "lines": ["- 10:01 first", "", "- 10:02 second  "] });
        assert_eq!(note_lines(&a).unwrap(), "- 10:01 first\n- 10:02 second");
        assert_eq!(note_lines(&json!({ "line": "- 10:03 one" })).unwrap(), "- 10:03 one");
        assert!(note_lines(&json!({ "lines": ["  "] })).is_err());
        assert!(note_lines(&json!({})).is_err());
    }
}
