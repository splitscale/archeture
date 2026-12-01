//! archeture: reloads from the embedding host (not part of upstream Velotype).

use gpui::Context;

use super::Editor;

impl Editor {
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
