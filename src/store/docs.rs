//! Full-text search over the documents: an FTS5 table with one row for each block (its section's
//! number and title, and its text). The index is rebuilt in one transaction when a document or a
//! block file changed: the documents are small, so a whole rebuild costs a few milliseconds.

use super::{Store, stamp};
use anyhow::Result;
use rusqlite::{OptionalExtension, params};
use serde_json::{Value, json};
use std::path::Path;

/// Start and end of a match in a snippet. The UI shows the text between them highlighted.
pub const MARK: (&str, &str) = ("\u{2}", "\u{3}");

/// Render types whose text is not prose: their section title is searched, their text is not.
const NOT_PROSE: &[&str] = &["diagram", "sequence", "code"];

/// The size and modification time of each document file and block file, as one value.
fn signature(archeture: &Path) -> String {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    let mut files: Vec<_> = walk(&archeture.join("docs"));
    files.sort();
    for f in files {
        (f.to_string_lossy(), stamp(&f)).hash(&mut h);
    }
    format!("{:016x}", h.finish())
}

/// doc.json and the block files of every document.
fn walk(docs: &Path) -> Vec<std::path::PathBuf> {
    let mut out = Vec::new();
    for d in std::fs::read_dir(docs).into_iter().flatten().flatten() {
        out.push(d.path().join("doc.json"));
        for b in std::fs::read_dir(d.path().join("blocks")).into_iter().flatten().flatten() {
            out.push(b.path());
        }
    }
    out
}

impl Store {
    /// Rebuilds the document index when a document changed since the last time. `archeture` is
    /// the project's .archeture folder. Returns true when it rebuilt.
    pub fn ensure_docs(&mut self, archeture: &Path) -> Result<bool> {
        let sig = signature(archeture);
        let have: Option<String> = self
            .c
            .query_row("SELECT value FROM meta WHERE key = 'docs'", [], |r| r.get(0))
            .optional()?;
        if have.as_deref() == Some(sig.as_str()) {
            return Ok(false);
        }
        let tx = self.c.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        tx.execute("DELETE FROM blocks", [])?;
        {
            let mut ins = tx.prepare(
                "INSERT INTO blocks (block, doc, doc_title, section, num, title, text) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            )?;
            for d in crate::doc::list(archeture) {
                for s in &d.file.sections {
                    for id in &s.blocks {
                        let Ok(b) = d.block(id) else { continue };
                        let text = if NOT_PROSE.contains(&b.render_as.as_str()) { String::new() } else { plain(&b.content) };
                        ins.execute(params![b.id, d.id, d.title(), s.id, s.num, s.title, text])?;
                    }
                }
            }
        }
        tx.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('docs', ?1)", [sig])?;
        tx.commit()?;
        Ok(true)
    }

    /// Blocks that match the question, best first, at most one for each section.
    pub(super) fn search_docs(&self, question: &str, limit: usize) -> Result<Vec<Value>> {
        let q = super::search::fts_query(question);
        if q.is_empty() {
            return Ok(Vec::new());
        }
        let mut st = self.c.prepare_cached(
            "SELECT block, doc, doc_title, section, num, title,
                    snippet(blocks, 6, char(2), char(3), '…', 16)
             FROM blocks WHERE blocks MATCH ?1
             ORDER BY bm25(blocks, 0, 0, 0, 0, 0, 3.0, 1.0) LIMIT 200",
        )?;
        let mut seen = std::collections::HashSet::new();
        let mut out = Vec::new();
        let rows = st.query_map([&q], |r| {
            Ok(json!({
                "block": r.get::<_, String>(0)?, "doc": r.get::<_, String>(1)?, "doc_title": r.get::<_, String>(2)?,
                "section": r.get::<_, String>(3)?, "num": r.get::<_, String>(4)?, "title": r.get::<_, String>(5)?,
                "snippet": r.get::<_, String>(6)?,
            }))
        })?;
        for r in rows {
            let r = r?;
            if seen.insert(format!("{}/{}", r["doc"], r["section"])) {
                out.push(r);
            }
            if out.len() == limit {
                break;
            }
        }
        Ok(out)
    }
}

/// Markdown as plain text for the index and the snippets: no markup characters, links as their text.
fn plain(md: &str) -> String {
    let mut out = String::with_capacity(md.len());
    let mut chars = md.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '*' | '_' | '`' | '#' | '>' | '|' => out.push(' '),
            // [text](target): keep the text, drop the target.
            ']' if chars.peek() == Some(&'(') => {
                for c in chars.by_ref() {
                    if c == ')' {
                        break;
                    }
                }
            }
            '[' => {}
            c => out.push(c),
        }
    }
    // Table rules (--- or :---:) are layout, not words.
    out.split_whitespace().filter(|w| !w.chars().all(|c| matches!(c, '-' | ':'))).collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    #[test]
    fn plain_text_drops_markup_and_link_targets() {
        assert_eq!(super::plain("**Save** the [block](#s4) `rev`\n| a | b |\n| --- | :-: |"), "Save the block rev a b");
    }
}
