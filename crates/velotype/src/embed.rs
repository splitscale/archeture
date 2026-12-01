//! Embedding hooks added for archeture (not part of upstream Velotype).
//!
//! A host app installs a [`SaveSink`] so that saving the document hands the
//! Markdown to the host in place of writing the file, then calls [`run`] to
//! open the editor with the same app setup as Velotype's own `main`.

use std::borrow::Cow;
use std::path::PathBuf;
use std::sync::Arc;

use gpui::{App, AssetSource, Global, SharedString};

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
/// `path` names the document (window title, sidebar). With a sink installed,
/// nothing is written to `path`.
pub fn run(markdown: String, path: PathBuf, sink: SaveSink) {
    let app = gpui_platform::application().with_assets(Assets);
    app.run(move |cx: &mut App| {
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
        cx.set_global(sink);
        crate::app_menu::open_editor_window(cx, markdown, Some(path));
        crate::app_menu::install_menus(cx);
        cx.refresh_windows();
    });
}

/// The installed sink, if any. Used by the editor's save path.
pub(crate) fn sink(cx: &App) -> Option<SaveSink> {
    cx.try_global::<SaveSink>().cloned()
}

