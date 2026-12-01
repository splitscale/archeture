//! archeture's side of the window's chat, comment and command hooks.

use crate::agent;
use crate::doc::Doc;
use crate::graph::Graph;
use crate::local::Local;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use velotype::host_ui::{ChatEvent, ChatRequest, HostChat, HostCommands, HostComments};

#[derive(Default)]
struct Run {
    session: Option<String>,
    handle: Option<agent::Handle>,
}

/// "name(key: value, ...)" for a tool call, without the long text arguments.
fn tool_label(name: &str, args: &Value) -> String {
    let skip = ["markdown", "mermaid", "rows", "src", "context", "decision", "rationale", "consequences"];
    let parts: Vec<String> = args
        .as_object()
        .map(|o| {
            o.iter()
                .filter(|(k, _)| !skip.contains(&k.as_str()))
                .map(|(k, v)| {
                    let v = v.as_str().map(String::from).unwrap_or_else(|| v.to_string());
                    format!("{k}: {}", v.chars().take(40).collect::<String>())
                })
                .collect()
        })
        .unwrap_or_default();
    format!("{name}({})", parts.join(", "))
}

/// Runs the configured agent CLI for the chat window, one run per message.
/// Follow-up messages in the same window resume the agent's session.
pub fn chat(root: PathBuf) -> HostChat {
    let runs: Arc<Mutex<HashMap<u64, Run>>> = Arc::default();
    let stop_runs = runs.clone();
    HostChat {
        send: Arc::new(move |req: ChatRequest| {
            let fail = |text: String| {
                let _ = req.events.unbounded_send(ChatEvent::Done { ok: false, text });
            };
            let doc = match Doc::open(&root) {
                Ok(d) => d,
                Err(e) => return fail(e.to_string()),
            };
            let name = agent::configured(&doc.dir);
            let ctx = json!({"blocks": req.block.iter().collect::<Vec<_>>(), "text": [], "caret": null});
            let resume = runs.lock().unwrap().get(&req.chat).and_then(|r| r.session.clone());
            let cmd = match agent::command(&name, doc.project_root(), &agent::prompt(&req.message, &ctx), resume.as_deref()) {
                Ok(c) => c,
                Err(e) => return fail(e.to_string()),
            };
            let sid = format!("native-{}-{}", std::process::id(), req.chat);
            let local = Local::for_project(doc.project_root()).ok();
            if let Some(l) = &local {
                let _ = l.append_event(&sid, &json!({"kind": "user", "text": req.message, "context": ctx}));
            }
            let (events, chat, runs_cb) = (req.events.clone(), req.chat, runs.clone());
            let result = agent::run(&name, cmd, move |ev| {
                if let Some(l) = &local {
                    let _ = l.append_event(&sid, &ev);
                }
                let kind = ev["kind"].as_str().unwrap_or("");
                let text = |k: &str| ev[k].as_str().unwrap_or("").to_string();
                let out = match kind {
                    "session" => {
                        runs_cb.lock().unwrap().entry(chat).or_default().session = ev["id"].as_str().map(String::from);
                        None
                    }
                    "text" => Some(ChatEvent::Text(text("text"))),
                    "tool" => Some(ChatEvent::Tool { id: text("id"), label: tool_label(&text("name"), &ev["args"]) }),
                    "tool_result" => Some(ChatEvent::ToolDone { id: text("id"), ok: ev["ok"] != false }),
                    "done" => Some(ChatEvent::Done { ok: ev["ok"] != false, text: text("text") }),
                    _ => None,
                };
                if let Some(e) = out {
                    let _ = events.unbounded_send(e);
                }
            });
            match result {
                Ok(h) => runs.lock().unwrap().entry(req.chat).or_default().handle = Some(h),
                Err(e) => fail(e.to_string()),
            }
        }),
        stop: Arc::new(move |chat| {
            if let Some(h) = stop_runs.lock().unwrap().get(&chat).and_then(|r| r.handle.clone()) {
                agent::stop(&h);
            }
        }),
    }
}

/// Open comment threads of a block, and new threads.
pub fn comments(root: PathBuf) -> HostComments {
    let add_root = root.clone();
    HostComments {
        list: Arc::new(move |block| {
            let Ok(local) = Local::for_project(&root) else { return Vec::new() };
            local
                .threads()
                .unwrap_or_default()
                .into_iter()
                .filter(|t| t.block == block && !t.resolved)
                .map(|t| {
                    let mut lines: Vec<String> = Vec::new();
                    if !t.quote.is_empty() {
                        lines.push(format!("On \"{}\"", t.quote));
                    }
                    for m in &t.messages {
                        lines.push(format!("{}: {}", if m.author == "agent" { "Agent" } else { "You" }, m.text));
                    }
                    lines.join("\n")
                })
                .collect()
        }),
        add: Arc::new(move |block, text| {
            let local = Local::for_project(&add_root).map_err(|e| e.to_string())?;
            local.add_thread(block, "", None, None, text).map(|_| ()).map_err(|e| e.to_string())
        }),
    }
}

/// Validate and export, for the window's archeture menu. They use the saved blocks.
pub fn commands(root: PathBuf) -> HostCommands {
    HostCommands {
        run: Arc::new(move |id| {
            let doc = Doc::open(&root).map_err(|e| e.to_string())?;
            match id {
                "validate" => {
                    let ids = Graph::load(&doc.graph_path(), doc.project_root()).map(|g| g.ids()).unwrap_or_default();
                    let issues = doc.validate(&ids).map_err(|e| e.to_string())?;
                    Ok(if issues.is_empty() {
                        "No issues.".into()
                    } else {
                        format!("{} issues:\n\n{}", issues.len(), issues.join("\n"))
                    })
                }
                "export-pdf" | "export-html" | "export-md" => {
                    let kind = id.trim_start_matches("export-");
                    let path = crate::export_to(&doc, kind, None).map_err(|e| e.to_string())?;
                    Ok(format!("Wrote {}. The export uses the saved document.", path.display()))
                }
                _ => Err(format!("Unknown command {id}.")),
            }
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tool_label_drops_long_text_arguments() {
        let label = tool_label("write_text", &json!({"block_id": "blk_1", "rev": 3, "markdown": "long text"}));
        assert_eq!(label, "write_text(block_id: blk_1, rev: 3)");
    }
}
