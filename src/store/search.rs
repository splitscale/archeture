//! Full-text search over the code: an FTS5 table with one row for each symbol (its name, its path
//! and its code), ranked with BM25 and English stemming. Only files whose size, modification time
//! or symbols changed are indexed again.

use super::stamp;
use crate::graph::{Graph, Node};
use anyhow::Result;
use rusqlite::{Connection, params};
use std::collections::HashMap;

/// Words of a name or path: `saveDoc`, `save_doc` and `src/save-doc.rs` all give "save doc".
pub fn words_of(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 8);
    let mut prev = ' ';
    for c in s.chars() {
        if !c.is_alphanumeric() {
            out.push(' ');
        } else {
            if c.is_uppercase() && prev.is_lowercase() {
                out.push(' ');
            }
            out.push(c);
        }
        prev = c;
    }
    out
}

fn line(n: &Node) -> Option<usize> {
    n.source_location.as_deref()?.trim_start_matches('L').parse().ok()
}

/// Brings the index up to date with `graph` and the files on disk. Runs in the caller's transaction.
/// Returns the number of files whose entries changed.
pub(super) fn sync(c: &Connection, graph: &Graph) -> Result<usize> {
    let mut by_file: HashMap<&str, Vec<&Node>> = HashMap::new();
    for n in &graph.nodes {
        if !n.source_file.is_empty() && n.node_type != "module" {
            by_file.entry(&n.source_file).or_default().push(n);
        }
    }
    let old: HashMap<String, (i64, i64, i64)> = c
        .prepare("SELECT path, size, mtime, sig FROM files")?
        .query_map([], |r| Ok((r.get(0)?, (r.get(1)?, r.get(2)?, r.get(3)?))))?
        .collect::<rusqlite::Result<_>>()?;
    let mut done = 0;
    for path in old.keys().filter(|p| !by_file.contains_key(p.as_str())) {
        c.execute("DELETE FROM symbols WHERE file = ?1", [path])?;
        c.execute("DELETE FROM files WHERE path = ?1", [path])?;
        done += 1;
    }
    let mut ins = c.prepare("INSERT INTO symbols (node, file, name, path, code) VALUES (?1, ?2, ?3, ?4, ?5)")?;
    for (file, mut nodes) in by_file {
        let abs = graph.root().join(file);
        let Some(st) = stamp(&abs) else { continue };
        nodes.sort_by(|a, b| (line(a), &a.id).cmp(&(line(b), &b.id)));
        // The file's symbols as the graph has them. A rebuild can change their IDs or lines
        // without a change to this file, for example when a file that it uses changes.
        let sig = {
            use std::hash::{Hash, Hasher};
            let mut h = std::collections::hash_map::DefaultHasher::new();
            for n in &nodes {
                (&n.id, &n.label, &n.source_location).hash(&mut h);
            }
            h.finish() as i64
        };
        if old.get(file) == Some(&(st.0, st.1, sig)) {
            continue;
        }
        let src = std::fs::read_to_string(&abs).unwrap_or_default();
        let lines: Vec<&str> = src.lines().collect();
        let starts: Vec<usize> = nodes.iter().map(|n| line(n).unwrap_or(0)).collect();
        c.execute("DELETE FROM symbols WHERE file = ?1", [file])?;
        for (k, n) in nodes.iter().enumerate() {
            // The symbol's code: its lines up to the next symbol, at most 200.
            let code = match line(n) {
                Some(ln) => {
                    let start = ln.saturating_sub(1).min(lines.len());
                    let end = starts[k + 1..]
                        .iter()
                        .map(|s| s.saturating_sub(1))
                        .find(|&e| e > start)
                        .unwrap_or(lines.len())
                        .min(lines.len());
                    words_of(&lines[start..end.min(start + 200)].join("\n"))
                }
                None => String::new(),
            };
            let name = format!("{} {}", n.label, words_of(&n.label));
            ins.execute(params![n.id, file, name, words_of(file), code])?;
        }
        c.execute(
            "INSERT OR REPLACE INTO files (path, size, mtime, sig) VALUES (?1, ?2, ?3, ?4)",
            params![file, st.0, st.1, sig],
        )?;
        done += 1;
    }
    Ok(done)
}

/// The question as an FTS5 query: any of its words. Each word is quoted, so FTS5 query syntax in
/// the question (AND, *, ") is plain text.
pub(super) fn fts_query(question: &str) -> String {
    words_of(question)
        .split_whitespace()
        .map(|w| format!("\"{}\"", w.to_lowercase()))
        .collect::<Vec<_>>()
        .join(" OR ")
}

/// The stem of each word of the question, roughly as the index's Porter stemmer makes it, to find
/// the words to highlight in a line: "saving" and "saves" both give "sav".
pub(super) fn stems(question: &str) -> Vec<String> {
    words_of(question)
        .split_whitespace()
        .map(|w| {
            let mut w = w.to_lowercase();
            for suf in ["ing", "ed", "es", "s", "e"] {
                if w.len() >= suf.len() + 3 && w.ends_with(suf) {
                    w.truncate(w.len() - suf.len());
                }
            }
            w
        })
        .filter(|w| w.len() >= 2)
        .collect()
}

/// The line with each word that starts with one of the stems between the marks of [`super::docs::MARK`].
pub(super) fn mark(line: &str, stems: &[String]) -> (String, bool) {
    let (open, close) = super::docs::MARK;
    let mut out = String::with_capacity(line.len() + 8);
    let mut found = false;
    let mut word = String::new();
    let flush = |word: &mut String, out: &mut String, found: &mut bool| {
        // camelCase and snake_case parts count as words: saveDoc matches "doc".
        let parts = words_of(word);
        let lower = word.to_lowercase();
        if !word.is_empty() && (stems.iter().any(|s| lower.starts_with(s.as_str())) || parts.split_whitespace().any(|p| stems.iter().any(|s| p.to_lowercase().starts_with(s.as_str())))) {
            *found = true;
            out.push_str(open);
            out.push_str(word);
            out.push_str(close);
        } else {
            out.push_str(word);
        }
        word.clear();
    };
    for c in line.chars() {
        if c.is_alphanumeric() || c == '_' {
            word.push(c);
        } else {
            flush(&mut word, &mut out, &mut found);
            out.push(c);
        }
    }
    flush(&mut word, &mut out, &mut found);
    (out, found)
}

/// Node IDs that match the question, best first. A word in the name counts ten times as much as a word
/// in the code, and a word in the path twice as much: a name says what a symbol is, its code only touches it.
/// `min`: keep only the matches that score at least this part of the best one (0 keeps all), so a
/// precise question gets a short answer and a broad one a longer answer.
pub(super) fn search(c: &Connection, question: &str, limit: usize, min: f64) -> Result<Vec<String>> {
    let q = fts_query(question);
    if q.is_empty() {
        return Ok(Vec::new());
    }
    // bm25() is negative: the lower, the better.
    let hits: Vec<(String, f64)> = c
        .prepare_cached(
            "SELECT node, bm25(symbols, 0, 0, 10.0, 2.0, 1.0) AS s FROM symbols WHERE symbols MATCH ?1 ORDER BY s LIMIT ?2",
        )?
        .query_map(params![q, limit as i64], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<rusqlite::Result<_>>()?;
    let best = hits.first().map_or(0.0, |h| h.1);
    Ok(hits.into_iter().take_while(|h| h.1 <= best * min).map(|h| h.0).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn words_split_names_and_paths() {
        assert_eq!(words_of("saveDoc").split_whitespace().collect::<Vec<_>>(), ["save", "Doc"]);
        assert_eq!(words_of("src/save_doc.rs").split_whitespace().collect::<Vec<_>>(), ["src", "save", "doc", "rs"]);
    }

    #[test]
    fn marks_words_by_stem_and_name_part() {
        let s = stems("saving conflicts");
        assert_eq!(mark("if saveDoc() { conflict }", &s), ("if \u{2}saveDoc\u{3}() { \u{2}conflict\u{3} }".to_string(), true));
        assert!(!mark("load()", &s).1);
    }

    #[test]
    fn finds_by_name_and_code_and_ignores_query_syntax() {
        let (root, s) = super::super::tests::store(
            &[("a", "saveDoc", "src/a.rs", 1), ("b", "load", "src/a.rs", 4)],
            &[],
            &[("src/a.rs", "fn save_doc() {\n    write_to_disk();\n}\nfn load() { parse_json() }\n")],
        );
        assert_eq!(search(&s.c, "saving the \"doc\" AND *", 5, 0.0).unwrap(), ["a"]);
        assert_eq!(search(&s.c, "parse json", 5, 0.0).unwrap(), ["b"]);
        let _ = std::fs::remove_dir_all(root);
    }
}
