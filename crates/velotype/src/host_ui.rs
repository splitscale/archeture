//! archeture host windows and menu (not part of upstream Velotype): an agent chat window,
//! a comment window, and an "archeture" menu whose commands the host runs.

use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use futures::StreamExt as _;
use futures::channel::mpsc::{UnboundedSender, unbounded};
use gpui::*;

use crate::components::single_line_input::SingleLineInput;
use crate::theme::ThemeManager;
use crate::window_chrome::velotype_window_options;

// ---------- host interfaces ----------

/// One event of an agent run, sent by the host to the chat window.
pub enum ChatEvent {
    /// Agent text, as Markdown source.
    Text(String),
    /// A tool call started.
    Tool { id: String, label: String },
    /// A tool call finished.
    ToolDone { id: String, ok: bool },
    /// The run ended. `text` explains a failure.
    Done { ok: bool, text: String },
}

/// A message to send. `chat` identifies the conversation, so the host can resume it.
pub struct ChatRequest {
    pub chat: u64,
    pub message: String,
    pub block: Option<String>,
    pub events: UnboundedSender<ChatEvent>,
}

/// Runs the agent for the chat window.
#[derive(Clone)]
pub struct HostChat {
    pub send: Arc<dyn Fn(ChatRequest) + Send + Sync>,
    pub stop: Arc<dyn Fn(u64) + Send + Sync>,
}
impl Global for HostChat {}

/// Comment threads of a block: `list` gives display lines, `add` starts a thread.
#[derive(Clone)]
pub struct HostComments {
    pub list: Arc<dyn Fn(&str) -> Vec<String> + Send + Sync>,
    pub add: Arc<dyn Fn(&str, &str) -> Result<(), String> + Send + Sync>,
}
impl Global for HostComments {}

/// Document commands for the "archeture" menu. `run` returns text for an info dialog.
#[derive(Clone)]
pub struct HostCommands {
    pub run: Arc<dyn Fn(&str) -> Result<String, String> + Send + Sync>,
}
impl Global for HostCommands {}

actions!(archeture, [Validate, ExportPdf, ExportHtml, ExportMarkdown, AskAgentDocument]);

/// The "archeture" menu.
pub(crate) fn menu() -> Menu {
    Menu {
        name: "archeture".into(),
        disabled: false,
        items: vec![
            MenuItem::action("Validate", Validate),
            MenuItem::separator(),
            MenuItem::action("Export PDF", ExportPdf),
            MenuItem::action("Export HTML", ExportHtml),
            MenuItem::action("Export Markdown", ExportMarkdown),
            MenuItem::separator(),
            MenuItem::action("Ask agent about the document", AskAgentDocument),
        ],
    }
}

/// Registers the menu's command handlers.
pub(crate) fn init(cx: &mut App) {
    cx.on_action(|_: &Validate, cx| run_command(cx, "validate", "Validation"));
    cx.on_action(|_: &ExportPdf, cx| run_command(cx, "export-pdf", "Export"));
    cx.on_action(|_: &ExportHtml, cx| run_command(cx, "export-html", "Export"));
    cx.on_action(|_: &ExportMarkdown, cx| run_command(cx, "export-md", "Export"));
    cx.on_action(|_: &AskAgentDocument, cx| open_chat(cx, None));
}

fn run_command(cx: &mut App, id: &str, title: &str) {
    let Some(host) = cx.try_global::<HostCommands>().cloned() else { return };
    let result = (host.run)(id);
    let (level, detail) = match result {
        Ok(text) => (PromptLevel::Info, text),
        Err(text) => (PromptLevel::Warning, text),
    };
    show_message(cx, level, title, &detail);
}

/// Shows a dialog on the active window.
pub(crate) fn show_message(cx: &mut App, level: PromptLevel, title: &str, detail: &str) {
    let Some(window) = cx.active_window() else { return };
    let (title, detail) = (title.to_string(), detail.to_string());
    let _ = window.update(cx, |_, window, cx| {
        let _ = window.prompt(level, &title, Some(&detail), &["OK"], cx);
    });
}

// ---------- chat window ----------

static NEXT_CHAT: AtomicU64 = AtomicU64::new(1);

enum Line {
    You(String),
    Agent(String),
    Tool { id: String, label: String, state: Option<bool> },
    Done { ok: bool, text: String },
}

pub struct ChatWindow {
    chat: u64,
    block: Option<String>,
    lines: Vec<Line>,
    input: Entity<SingleLineInput>,
    running: bool,
    scroll: ScrollHandle,
    _events: Option<Task<()>>,
}

/// Opens a chat window, scoped to a block when `block` is set.
pub(crate) fn open_chat(cx: &mut App, block: Option<String>) {
    let title = match &block {
        Some(b) => format!("Ask agent · {b}"),
        None => "Ask agent · document".to_string(),
    };
    let bounds = Bounds::centered(None, size(px(560.), px(620.)), cx);
    let _ = cx.open_window(velotype_window_options(title.into(), bounds), move |window, cx| {
        let view = cx.new(|cx| ChatWindow {
            chat: NEXT_CHAT.fetch_add(1, Ordering::SeqCst),
            block,
            lines: Vec::new(),
            input: cx.new(|cx| SingleLineInput::new("", "Message the agent…", cx)),
            running: false,
            scroll: ScrollHandle::new(),
            _events: None,
        });
        let focus = view.read(cx).input.focus_handle(cx);
        window.focus(&focus, cx);
        view
    });
}

impl ChatWindow {
    fn send(&mut self, _: &ClickEvent, _window: &mut Window, cx: &mut Context<Self>) {
        self.submit(cx);
    }

    /// Sends the input's text to the host and starts listening for the run's events.
    fn submit(&mut self, cx: &mut Context<Self>) {
        let message = self.input.read(cx).value().trim().to_string();
        if message.is_empty() || self.running {
            return;
        }
        let Some(host) = cx.try_global::<HostChat>().cloned() else { return };
        self.input.update(cx, |input, cx| input.clear(cx));
        self.lines.push(Line::You(message.clone()));
        self.running = true;
        let (tx, mut rx) = unbounded();
        self._events = Some(cx.spawn(async move |this, cx| {
            while let Some(event) = rx.next().await {
                let alive = this.update(cx, |w, cx| {
                    w.apply(event);
                    cx.notify();
                });
                if alive.is_err() {
                    break;
                }
            }
        }));
        (host.send)(ChatRequest { chat: self.chat, message, block: self.block.clone(), events: tx });
        cx.notify();
    }

    fn stop(&mut self, _: &ClickEvent, _window: &mut Window, cx: &mut Context<Self>) {
        if let Some(host) = cx.try_global::<HostChat>().cloned() {
            (host.stop)(self.chat);
        }
    }

    fn apply(&mut self, event: ChatEvent) {
        match event {
            ChatEvent::Text(text) if !text.trim().is_empty() => self.lines.push(Line::Agent(text)),
            ChatEvent::Text(_) => {}
            ChatEvent::Tool { id, label } => self.lines.push(Line::Tool { id, label, state: None }),
            ChatEvent::ToolDone { id, ok } => {
                for line in self.lines.iter_mut().rev() {
                    if let Line::Tool { id: i, state, .. } = line
                        && *i == id
                    {
                        *state = Some(ok);
                        break;
                    }
                }
            }
            ChatEvent::Done { ok, text } => {
                self.running = false;
                self.lines.push(Line::Done { ok, text });
            }
        }
        self.scroll.scroll_to_bottom();
    }
}

impl Render for ChatWindow {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.global::<ThemeManager>().current_arc();
        let c = &theme.colors;
        let rows = self.lines.iter().enumerate().map(|(i, line)| {
            let row = div().id(("chat-line", i)).w_full().py(px(4.));
            match line {
                Line::You(t) => row
                    .child(div().text_size(px(11.)).text_color(c.dialog_muted).child("You"))
                    .child(div().p(px(8.)).rounded(px(6.)).bg(c.dialog_secondary_button_hover).child(t.clone())),
                Line::Agent(t) => row
                    .child(div().text_size(px(11.)).text_color(c.dialog_muted).child("Agent"))
                    .child(div().child(t.clone())),
                Line::Tool { label, state, .. } => {
                    let mark = match state {
                        None => "◉",
                        Some(true) => "✓",
                        Some(false) => "✕",
                    };
                    row.text_size(px(12.)).text_color(c.dialog_muted).child(format!("{mark} {label}"))
                }
                Line::Done { ok, text } => row
                    .text_size(px(12.))
                    .text_color(if *ok { c.dialog_muted } else { Hsla::from(rgba(0xdc2626ff)) })
                    .child(if *ok { "✓ Done".to_string() } else { format!("✕ {text}") }),
            }
        });
        let button = |id: &'static str, label: &'static str| {
            div()
                .id(id)
                .px(px(12.))
                .h(px(30.))
                .flex()
                .items_center()
                .rounded(px(6.))
                .border_1()
                .border_color(c.dialog_border)
                .hover(|this| this.bg(c.dialog_secondary_button_hover))
                .cursor_pointer()
                .child(label)
        };
        div()
            .size_full()
            .flex()
            .flex_col()
            .bg(c.dialog_surface)
            .text_color(c.text_default)
            .text_size(px(14.))
            .child(
                div()
                    .id("chat-log")
                    .flex_1()
                    .overflow_y_scroll()
                    .track_scroll(&self.scroll)
                    .p(px(12.))
                    .children(rows),
            )
            .child(
                div()
                    .flex()
                    .gap(px(8.))
                    .p(px(10.))
                    .border_t_1()
                    .border_color(c.dialog_border)
                    .child(div().flex_1().child(self.input.clone()))
                    .child(if self.running {
                        button("chat-stop", "Stop").on_click(cx.listener(Self::stop))
                    } else {
                        button("chat-send", "Send").on_click(cx.listener(Self::send))
                    }),
            )
    }
}

// ---------- comment window ----------

pub struct CommentWindow {
    block: String,
    lines: Vec<String>,
    input: Entity<SingleLineInput>,
    error: Option<String>,
}

/// Opens the comment window for a block.
pub(crate) fn open_comments(cx: &mut App, block: String) {
    let lines = cx.try_global::<HostComments>().map(|h| (h.list)(&block)).unwrap_or_default();
    let bounds = Bounds::centered(None, size(px(480.), px(420.)), cx);
    let title = format!("Comments · {block}");
    let _ = cx.open_window(velotype_window_options(title.into(), bounds), move |window, cx| {
        let view = cx.new(|cx| CommentWindow {
            block,
            lines,
            input: cx.new(|cx| SingleLineInput::new("", "Add a comment…", cx)),
            error: None,
        });
        let focus = view.read(cx).input.focus_handle(cx);
        window.focus(&focus, cx);
        view
    });
}

impl CommentWindow {
    fn add(&mut self, _: &ClickEvent, _window: &mut Window, cx: &mut Context<Self>) {
        self.submit(cx);
    }

    /// Adds the input's text as a new thread on the block.
    fn submit(&mut self, cx: &mut Context<Self>) {
        let text = self.input.read(cx).value().trim().to_string();
        if text.is_empty() {
            return;
        }
        let Some(host) = cx.try_global::<HostComments>().cloned() else { return };
        match (host.add)(&self.block, &text) {
            Ok(()) => {
                self.error = None;
                self.input.update(cx, |input, cx| input.clear(cx));
                self.lines = (host.list)(&self.block);
            }
            Err(e) => self.error = Some(e),
        }
        cx.notify();
    }
}

impl Render for CommentWindow {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.global::<ThemeManager>().current_arc();
        let c = &theme.colors;
        let empty = self.lines.is_empty().then(|| div().text_color(c.dialog_muted).child("No comments on this block yet."));
        div()
            .size_full()
            .flex()
            .flex_col()
            .bg(c.dialog_surface)
            .text_color(c.text_default)
            .text_size(px(14.))
            .child(
                div()
                    .id("comment-list")
                    .flex_1()
                    .overflow_y_scroll()
                    .p(px(12.))
                    .flex()
                    .flex_col()
                    .gap(px(8.))
                    .children(empty)
                    .children(self.lines.iter().map(|l| div().p(px(8.)).rounded(px(6.)).border_1().border_color(c.dialog_border).child(l.clone()))),
            )
            .children(self.error.clone().map(|e| div().px(px(12.)).text_color(Hsla::from(rgba(0xdc2626ff))).child(e)))
            .child(
                div()
                    .flex()
                    .gap(px(8.))
                    .p(px(10.))
                    .border_t_1()
                    .border_color(c.dialog_border)
                    .child(div().flex_1().child(self.input.clone()))
                    .child(
                        div()
                            .id("comment-add")
                            .px(px(12.))
                            .h(px(30.))
                            .flex()
                            .items_center()
                            .rounded(px(6.))
                            .border_1()
                            .border_color(c.dialog_border)
                            .hover(|this| this.bg(c.dialog_secondary_button_hover))
                            .cursor_pointer()
                            .child("Add comment")
                            .on_click(cx.listener(Self::add)),
                    ),
            )
    }
}


#[cfg(test)]
mod tests {
    use super::{ChatEvent, ChatRequest, ChatWindow, CommentWindow, HostChat, HostComments, Line, SingleLineInput};
    use gpui::{AppContext as _, ScrollHandle, TestAppContext};
    use std::sync::{Arc, Mutex};

    fn init(cx: &mut TestAppContext) {
        cx.update(|cx| {
            crate::i18n::I18nManager::init(cx);
            crate::theme::ThemeManager::init(cx);
            crate::components::init(cx);
        });
    }

    #[gpui::test]
    async fn chat_sends_message_and_shows_the_run(cx: &mut TestAppContext) {
        init(cx);
        let seen: Arc<Mutex<Vec<(u64, String, Option<String>)>>> = Arc::default();
        let seen_host = seen.clone();
        cx.update(|cx| {
            cx.set_global(HostChat {
                send: Arc::new(move |req: ChatRequest| {
                    seen_host.lock().unwrap().push((req.chat, req.message.clone(), req.block.clone()));
                    let send = |e| { let _ = req.events.unbounded_send(e); };
                    send(ChatEvent::Text("Reading the outline.".into()));
                    send(ChatEvent::Tool { id: "t1".into(), label: "get_outline()".into() });
                    send(ChatEvent::ToolDone { id: "t1".into(), ok: true });
                    send(ChatEvent::Done { ok: true, text: String::new() });
                }),
                stop: Arc::new(|_| {}),
            })
        });
        let (view, cx) = cx.add_window_view(|_w, cx| ChatWindow {
            chat: 7,
            block: Some("blk_aaaa".into()),
            lines: Vec::new(),
            input: cx.new(|cx| SingleLineInput::new("", "", cx)),
            running: false,
            scroll: ScrollHandle::new(),
            _events: None,
        });
        view.update(cx, |w, cx| {
            w.input.update(cx, |i, cx| i.set_value("Draft the scope", cx));
            w.submit(cx);
        });
        cx.run_until_parked();
        view.read_with(cx, |w, cx| {
            assert_eq!(*seen.lock().unwrap(), vec![(7, "Draft the scope".to_string(), Some("blk_aaaa".to_string()))]);
            assert!(w.input.read(cx).value().is_empty(), "input clears after sending");
            assert!(!w.running, "Done ends the run");
            assert!(matches!(&w.lines[0], Line::You(t) if t == "Draft the scope"));
            assert!(matches!(&w.lines[1], Line::Agent(t) if t == "Reading the outline."));
            assert!(matches!(&w.lines[2], Line::Tool { state: Some(true), .. }));
            assert!(matches!(&w.lines[3], Line::Done { ok: true, .. }));
        });
    }

    #[gpui::test]
    async fn comment_window_adds_a_thread_and_refreshes(cx: &mut TestAppContext) {
        init(cx);
        let store: Arc<Mutex<Vec<String>>> = Arc::default();
        let (list_store, add_store) = (store.clone(), store.clone());
        cx.update(|cx| {
            cx.set_global(HostComments {
                list: Arc::new(move |_| list_store.lock().unwrap().clone()),
                add: Arc::new(move |block, text| {
                    add_store.lock().unwrap().push(format!("{block}: {text}"));
                    Ok(())
                }),
            })
        });
        let (view, cx) = cx.add_window_view(|_w, cx| CommentWindow {
            block: "blk_bbbb".into(),
            lines: Vec::new(),
            input: cx.new(|cx| SingleLineInput::new("", "", cx)),
            error: None,
        });
        view.update(cx, |w, cx| {
            w.input.update(cx, |i, cx| i.set_value("Name the journal types", cx));
            w.submit(cx);
        });
        view.read_with(cx, |w, _| {
            assert_eq!(w.lines, vec!["blk_bbbb: Name the journal types".to_string()]);
            assert!(w.error.is_none());
        });
    }
}
