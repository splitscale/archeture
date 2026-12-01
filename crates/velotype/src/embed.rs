//! Embedding hooks added for archeture (not part of upstream Velotype).
//!
//! A host app installs a [`SaveSink`] so that saving the document hands the
//! Markdown to the host in place of writing the file, then calls [`run`] to
//! open the editor with the same app setup as Velotype's own `main`.

use std::borrow::Cow;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, OnceLock, RwLock};

use futures::StreamExt as _;
use futures::channel::mpsc::{UnboundedReceiver, UnboundedSender, unbounded};
use gpui::{App, AppContext as _, AssetSource, Global, SharedString};

/// Window title set by the host. Replaces "Velotype - <file>".
pub static TITLE: OnceLock<String> = OnceLock::new();

/// New document text from the host, for example after an agent changed a block.
/// `on_applied` runs only if the editor took the text (it had no unsaved edits).
pub struct Reload {
    pub markdown: String,
    pub on_applied: Box<dyn FnOnce() + Send>,
}

/// An item the host adds to the right-click menu of one of its blocks.
#[derive(Clone)]
pub struct HostAction {
    pub id: String,
    pub label: String,
}

/// Right-click menu items for host blocks. A host block starts at a
/// `<!-- blk_xxxx -->` marker. `run` gets the block ID, the action ID, and
/// whether the document has unsaved edits; `Err` text is shown to the user.
#[derive(Clone)]
pub struct HostActions {
    pub for_block: Arc<dyn Fn(&str) -> Vec<HostAction> + Send + Sync>,
    pub run: Arc<dyn Fn(&str, &str, bool) -> Result<(), String> + Send + Sync>,
}

impl Global for HostActions {}

/// Status per Outline heading label ("1.1 Purpose" -> "empty", "draft" or "stale").
/// The host keeps a clone and updates it; the Outline tab reads it when it draws.
#[derive(Clone, Default)]
pub struct OutlineStatus(pub Arc<RwLock<HashMap<String, String>>>);

impl Global for OutlineStatus {}

/// Everything the host plugs into the window.
pub struct Host {
    pub title: String,
    pub sink: SaveSink,
    pub reloads: Option<UnboundedReceiver<Reload>>,
    pub actions: Option<HostActions>,
    pub outline_status: Option<OutlineStatus>,
    pub chat: Option<crate::host_ui::HostChat>,
    pub comments: Option<crate::host_ui::HostComments>,
    pub commands: Option<crate::host_ui::HostCommands>,
}

/// The host's end of the reload channel.
pub type ReloadSender = UnboundedSender<Reload>;

/// A channel the host uses to send [`Reload`]s to the window.
pub fn reload_channel() -> (UnboundedSender<Reload>, UnboundedReceiver<Reload>) {
    unbounded()
}

/// Receives the serialized document on save. `Err` text is shown to the user,
/// and the document stays marked as unsaved.
#[derive(Clone)]
pub struct SaveSink(pub Arc<dyn Fn(&str) -> Result<(), String> + Send + Sync>);

impl Global for SaveSink {}

/// Workspace and titlebar SVGs, the same set Velotype's binary embeds.
struct Assets;

impl AssetSource for Assets {
    fn load(&self, path: &str) -> gpui::Result<Option<Cow<'static, [u8]>>> {
        Ok(match path {
            "icon/workspace/folder.svg" => Some(Cow::Borrowed(include_bytes!("../assets/icon/workspace/folder.svg"))),
            "icon/workspace/markdown.svg" => Some(Cow::Borrowed(include_bytes!("../assets/icon/workspace/markdown.svg"))),
            "icon/titlebar/chrome-close.svg" => Some(Cow::Borrowed(include_bytes!("../assets/icon/titlebar/chrome-close.svg"))),
            "icon/titlebar/chrome-minimize.svg" => Some(Cow::Borrowed(include_bytes!("../assets/icon/titlebar/chrome-minimize.svg"))),
            "icon/titlebar/chrome-maximize.svg" => Some(Cow::Borrowed(include_bytes!("../assets/icon/titlebar/chrome-maximize.svg"))),
            "icon/titlebar/chrome-restore.svg" => Some(Cow::Borrowed(include_bytes!("../assets/icon/titlebar/chrome-restore.svg"))),
            _ => None,
        })
    }

    fn list(&self, _path: &str) -> gpui::Result<Vec<SharedString>> {
        Ok(Vec::new())
    }
}

/// Opens one editor window on `markdown` and runs the app until it quits.
/// `path` names the document (sidebar). With the host's sink installed, nothing
/// is written to `path`.
pub fn run(markdown: String, path: PathBuf, host: Host) {
    let app = gpui_platform::application().with_assets(Assets);
    app.run(move |cx: &mut App| {
        init_app(cx);
        open_host(cx, markdown, path, host);
    });
}

/// Prepares a picked folder: returns the document, its path, and the host.
pub type Prepare = Box<dyn FnOnce(PathBuf) -> Result<(String, PathBuf, Host), String>>;

/// Like [`run`], but first asks the user for a folder with the native dialog, then
/// lets the host prepare it. Quits if the user cancels or the host fails.
pub fn run_picking(prompt: String, prepare: Prepare) {
    let app = gpui_platform::application().with_assets(Assets);
    app.run(move |cx: &mut App| {
        init_app(cx);
        let picked = cx.prompt_for_paths(gpui::PathPromptOptions {
            files: false,
            directories: true,
            multiple: false,
            prompt: Some(prompt.into()),
        });
        cx.spawn(async move |cx| {
            let folder = match picked.await {
                Ok(Ok(Some(paths))) => paths.into_iter().next(),
                _ => None,
            };
            let _ = cx.update(move |cx| match folder.map(prepare) {
                Some(Ok((markdown, path, host))) => open_host(cx, markdown, path, host),
                Some(Err(err)) => {
                    eprintln!("{err}");
                    cx.quit();
                }
                None => cx.quit(),
            });
        })
        .detach();
    });
}

/// Velotype's app setup, as its own `main` does it.
fn init_app(cx: &mut App) {
    let preferences = crate::config::load_or_create_app_preferences().unwrap_or_else(|err| {
        eprintln!("failed to initialize app preferences: {err}");
        Default::default()
    });
    crate::i18n::I18nManager::init_with_language_id(cx, &preferences.default_language_id);
    crate::theme::ThemeManager::init_with_theme_id(cx, &preferences.default_theme_id);
    crate::fonts::FontSettings::init(cx, preferences.fonts.clone());
    crate::config::EditorSettings::init(cx, preferences.show_table_headers);
    crate::net::install_http_client(cx);
    crate::components::init_with_keybindings(cx, &preferences.keybindings);
    crate::app_menu::init(cx);
    crate::updater::init(cx, false, None);
}

/// Installs the host's hooks and opens the editor window on its document.
fn open_host(cx: &mut App, markdown: String, path: PathBuf, host: Host) {
    let Host { title, sink, reloads, actions, outline_status, chat, comments, commands } = host;
    let _ = TITLE.set(title);
    cx.set_global(sink);
    if let Some(actions) = actions {
        cx.set_global(actions);
    }
    if let Some(status) = outline_status {
        cx.set_global(status);
    }
    if let Some(chat) = chat {
        cx.set_global(chat);
    }
    if let Some(comments) = comments {
        cx.set_global(comments);
    }
    if let Some(commands) = commands {
        cx.set_global(commands);
    }
    crate::host_ui::init(cx);
    let handle = crate::app_menu::open_editor_window(cx, markdown, Some(path));
    if let Some(mut reloads) = reloads {
        cx.spawn(async move |cx| {
            while let Some(reload) = reloads.next().await {
                let applied = handle
                    .update(cx, |editor, _window, cx| editor.host_reload(reload.markdown, cx))
                    .unwrap_or(false);
                if applied {
                    (reload.on_applied)();
                }
            }
        })
        .detach();
    }
    crate::app_menu::install_menus(cx);
    cx.refresh_windows();
}

/// The installed sink, if any. Used by the editor's save path.
pub(crate) fn sink(cx: &App) -> Option<SaveSink> {
    cx.try_global::<SaveSink>().cloned()
}

