//! Answers for one symbol or one question, read with SQL: only the rows that the answer needs are
//! read, so an agent's MCP server never loads the whole graph for them.

use super::{Store, node_of, search};
use crate::graph::{self, Node};
use anyhow::{Result, anyhow};
use rusqlite::{OptionalExtension, params};
use serde_json::{Value, json};
use std::collections::HashSet;

impl Store {
    pub fn node(&self, id: &str) -> Result<Option<Node>> {
        Ok(self
            .c
            .prepare_cached("SELECT id, label, file, loc, type FROM nodes WHERE id = ?1")?
            .query_row([id], node_of)
            .optional()?)
    }

    pub fn ids(&self) -> Result<HashSet<String>> {
        Ok(self
            .c
            .prepare("SELECT id FROM nodes")?
            .query_map([], |r| r.get(0))?
            .collect::<rusqlite::Result<_>>()?)
    }

    /// The print of a symbol: see [`graph::print`]. None when it is not in the graph or has no code.
    pub fn print(&self, id: &str) -> Option<String> {
        graph::print(&self.root, &self.node(id).ok()??)
    }

    /// Up to `limit` nodes at the other end of `id`'s edges of `relation`.
    /// `out`: the edges that start at `id`, else the edges that end at it.
    fn neighbours(&self, id: &str, relation: &str, out: bool, limit: usize) -> Result<Vec<Node>> {
        let sql = if out {
            "SELECT n.id, n.label, n.file, n.loc, n.type FROM edges e JOIN nodes n ON n.id = e.target
             WHERE e.source = ?1 AND e.relation = ?2 LIMIT ?3"
        } else {
            "SELECT n.id, n.label, n.file, n.loc, n.type FROM edges e JOIN nodes n ON n.id = e.source
             WHERE e.target = ?1 AND e.relation = ?2 LIMIT ?3"
        };
        Ok(self
            .c
            .prepare_cached(sql)?
            .query_map(params![id, relation, limit as i64], node_of)?
            .collect::<rusqlite::Result<_>>()?)
    }

    /// Token-budgeted answer for a question: the symbols that the search ranks best (at most 25, and
    /// only those that score at least 40 % of the best one), each with up to 8 of its edges (imports
    /// left out). The budget is a ceiling: weaker matches cost tokens and rarely help.
    pub fn query(&self, question: &str, budget: usize) -> Result<String> {
        let ids = search::search(&self.c, question, 25, 0.4)?;
        let limit = budget.max(200) * 4; // ponytail: 4 chars per token, swap in a tokenizer if budgets must be exact
        let mut out = format!("{} best matching nodes for: {question}\n", ids.len());
        let mut edges = self.c.prepare_cached(
            "SELECT e.relation, n.label, n.type FROM edges e JOIN nodes n ON n.id = e.target
             WHERE e.source = ?1 AND e.relation != 'imports' LIMIT 8",
        )?;
        for id in &ids {
            let Some(n) = self.node(id)? else { continue };
            let mut s = format!("\n{} (id {})\n", graph::short(&n), n.id);
            for e in edges.query_map([id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?)))? {
                let (rel, label, ty) = e?;
                s += &format!("  -{rel}-> {label} [{ty}]\n");
            }
            if out.len() + s.len() > limit {
                out += "\n(budget reached)\n";
                break;
            }
            out += &s;
        }
        Ok(out)
    }

    /// The app's search: documents and code that match the question, best first, at most `limit`
    /// of each. Each hit has a snippet with the matched words between the marks of `docs::MARK`.
    pub fn search_all(&self, question: &str, limit: usize) -> Result<Value> {
        Ok(json!({"docs": self.search_docs(question, limit)?, "code": self.search_code(question, limit)?}))
    }

    /// Symbols that match the question. The snippet is the first line of the symbol's code that
    /// holds a word of the question, else its declaration.
    fn search_code(&self, question: &str, limit: usize) -> Result<Vec<Value>> {
        let stems = search::stems(question);
        let mut files: std::collections::HashMap<String, Vec<String>> = std::collections::HashMap::new();
        let mut out = Vec::new();
        for id in search::search(&self.c, question, limit, 0.0)? {
            let Some(n) = self.node(&id)? else { continue };
            let ln: usize = n.source_location.as_deref().and_then(|l| l.trim_start_matches('L').parse().ok()).unwrap_or(1);
            let lines = files.entry(n.source_file.clone()).or_insert_with(|| {
                std::fs::read_to_string(self.root.join(&n.source_file)).unwrap_or_default().lines().map(String::from).collect()
            });
            let start = ln.saturating_sub(1).min(lines.len());
            let clip = |l: &str| l.trim().chars().take(180).collect::<String>();
            let (line, snippet) = lines[start..(start + 60).min(lines.len())]
                .iter()
                .enumerate()
                .find_map(|(i, l)| {
                    let (m, hit) = search::mark(&clip(l), &stems);
                    hit.then_some((ln + i, m))
                })
                .unwrap_or_else(|| (ln, search::mark(&clip(lines.get(start).map_or("", |l| l.as_str())), &stems).0));
            out.push(json!({
                "id": n.id, "label": n.label.trim_start_matches('.'), "type": n.node_type,
                "file": n.source_file, "line": line, "snippet": snippet,
            }));
        }
        Ok(out)
    }

    /// One symbol: where it is and up to 30 of its callers, callees, definitions and uses.
    pub fn node_detail(&self, id: &str) -> Result<Value> {
        let n = self
            .node(id)?
            .ok_or_else(|| anyhow!("Node {id} is not in the graph. Use query_graph to find IDs."))?;
        let list = |rel: &str, out: bool| -> Result<Vec<Value>> {
            Ok(self
                .neighbours(id, rel, out, 30)?
                .into_iter()
                .map(|n| json!({"id": n.id, "label": n.label, "type": n.node_type}))
                .collect())
        };
        Ok(json!({
            "id": n.id, "label": n.label, "type": n.node_type, "file": n.source_file,
            "mention": graph::mention(&self.root, &n),
            "line": n.source_location.as_deref().map(|l| l.trim_start_matches('L')),
            "callers": list("calls", false)?,
            "callees": list("calls", true)?,
            "defines": list("defines", true)?,
            "defined_in": list("defines", false)?,
            "uses": list("uses", true)?,
            "used_by": list("uses", false)?,
        }))
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn query_and_detail_read_only_what_they_need() {
        let (root, s) = super::super::tests::store(
            &[("a", "saveDoc", "src/a.rs", 1), ("b", "writeFile", "src/a.rs", 4)],
            &[("a", "b", "calls")],
            &[("src/a.rs", "fn saveDoc() {\n    writeFile();\n}\nfn writeFile() {}\n")],
        );
        let q = s.query("save doc", 2000).unwrap();
        assert!(q.contains("saveDoc [function] src/a.rs:1 (id a)"), "{q}");
        assert!(q.contains("-calls-> writeFile [function]"), "{q}");
        let d = s.node_detail("b").unwrap();
        assert_eq!(d["callers"][0]["id"], "a");
        assert!(s.node_detail("x").is_err());
        assert!(s.print("a").is_some());
        let _ = std::fs::remove_dir_all(root);
    }
}
