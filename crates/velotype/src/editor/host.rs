//! archeture: reloads from the embedding host (not part of upstream Velotype).

use gpui::{App, Context, EntityId};

use super::Editor;
use crate::components::BlockKind;

/// What an archeture marker comment says.
pub(super) enum Marker {
    Block(String),
    Section,
}

/// Parses `<!-- blk_xxxx -->` and `<!-- sec x -->`.
pub(super) fn marker(text: &str) -> Option<Marker> {
    let inner = text.trim().strip_prefix("<!--")?.strip_suffix("-->")?.trim();
    if inner.starts_with("blk_") && !inner.contains(char::is_whitespace) {
        Some(Marker::Block(inner.to_string()))
    } else if inner.starts_with("sec ") {
        Some(Marker::Section)
    } else {
        None
    }
}

impl Editor {
    /// The host block a document block belongs to: the nearest block marker above it.
    /// `None` for headings and anything before the first block marker of a section.
    pub(super) fn host_block_id(&self, entity: EntityId, cx: &App) -> Option<String> {
        let visible = self.document.visible_blocks();
        let index = visible.iter().position(|v| v.entity.entity_id() == entity)?;
        for v in visible[..=index].iter().rev() {
            let block = v.entity.read(cx);
            if block.kind() != BlockKind::Comment {
                continue;
            }
            match marker(block.display_text()) {
                Some(Marker::Block(id)) => return Some(id),
                Some(Marker::Section) => return None,
                None => {}
            }
        }
        None
    }

    /// Replaces the document with host text, keeping the scroll position.
    /// Returns false, and changes nothing, while the user has unsaved edits.
    pub(crate) fn host_reload(&mut self, markdown: String, cx: &mut Context<Self>) -> bool {
        if self.document_dirty {
            return false;
        }
        let offset = self.scroll_handle.offset();
        let path = self.file_path.clone();
        self.replace_document_from_markdown(markdown, path, cx);
        self.pending_scroll_active_block_into_view = false;
        self.pending_scroll_recheck_after_layout = false;
        self.scroll_handle.set_offset(offset);
        cx.notify();
        true
    }
}

#[cfg(test)]
mod tests {
    use gpui::{AppContext as _, TestAppContext};

    use super::super::Editor;

    const DOC: &str = "# Software Architecture Document\n\n<!-- sec s1.1 -->\n\n### 1.1 Purpose\n\n<!-- blk_aaaa -->\n\nFirst paragraph.\n\n- item\n\n<!-- blk_bbbb -->\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n<!-- sec s4.3 -->\n\n### 4.3 Logical view\n";

    fn init(cx: &mut TestAppContext) {
        cx.update(|cx| {
            crate::i18n::I18nManager::init(cx);
            crate::theme::ThemeManager::init(cx);
            crate::components::init(cx);
        });
    }

    #[gpui::test]
    async fn blocks_resolve_to_their_marker_and_headings_to_none(cx: &mut TestAppContext) {
        init(cx);
        let (editor, cx) = cx.add_window_view(|_w, cx| Editor::from_markdown(cx, DOC.to_string(), None));
        editor.read_with(cx, |e, cx| {
            let found: Vec<(String, Option<String>)> = e
                .document
                .visible_blocks()
                .iter()
                .map(|v| (v.entity.read(cx).display_text().to_string(), e.host_block_id(v.entity.entity_id(), cx)))
                .collect();
            let id_of = |text: &str| found.iter().find(|(t, _)| t.contains(text)).map(|(_, id)| id.clone()).unwrap();
            assert_eq!(id_of("First paragraph"), Some("blk_aaaa".into()), "{found:?}");
            assert_eq!(id_of("item"), Some("blk_aaaa".into()), "{found:?}");
            assert_eq!(id_of("blk_bbbb"), Some("blk_bbbb".into()), "{found:?}");
            assert_eq!(id_of("1.1 Purpose"), None, "{found:?}");
            assert_eq!(id_of("4.3 Logical view"), None, "{found:?}");
        });
    }

    #[test]
    fn outline_labels_match_section_headings() {
        let tree = super::super::workspace::outline_labels_for_test(DOC);
        assert!(tree.contains(&"1.1 Purpose".to_string()), "{tree:?}");
        assert!(tree.contains(&"4.3 Logical view".to_string()), "{tree:?}");
    }
}
