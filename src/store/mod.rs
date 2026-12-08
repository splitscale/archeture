//! The code store: the code graph and its search index in one SQLite file for each project.
//!
//! graphify writes the graph as graph.json. A sync imports it into the store in one transaction:
//! a reader sees the store before the sync or after it, never half of it, and a crash leaves the
//! last committed store. The store is in the project's local data folder, not in the repo.
//!
//! - this module: the file, its tables and the sync.
//! - `lookup`: answers for one symbol or one question with SQL, so an agent's MCP server does not
//!   load the whole graph.
//! - `search`: the full-text index (FTS5, BM25) of each symbol's name, path and code.
//! - `docs`: the full-text index of each document block, for the app's search.
//!
//! Who syncs: the app's code worker after each graph rebuild, Rebuild graph in Settings,
//! `archeture index`, and any process that opens the store with [`Store::open_current`] and finds
//! it older than graph.json.

mod docs;
mod lookup;
mod search;

use crate::graph::{Edge, Graph, Node};
use anyhow::Result;
use rusqlite::{Connection, OptionalExtension, params};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

pub struct Store {
    c: Connection,
    root: PathBuf,
}

const SCHEMA: &str = "
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA cache_size = -2000;
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS nodes (
        id TEXT PRIMARY KEY, label TEXT NOT NULL, file TEXT NOT NULL, loc TEXT, type TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS edges (source TEXT NOT NULL, target TEXT NOT NULL, relation TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS edges_out ON edges (source, relation);
    CREATE INDEX IF NOT EXISTS edges_in ON edges (target, relation);
    CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, size INTEGER, mtime INTEGER, sig INTEGER);
    CREATE VIRTUAL TABLE IF NOT EXISTS symbols USING fts5(
        node UNINDEXED, file UNINDEXED, name, path, code, tokenize = 'porter unicode61'
    );
    CREATE VIRTUAL TABLE IF NOT EXISTS blocks USING fts5(
        block UNINDEXED, doc UNINDEXED, doc_title UNINDEXED, section UNINDEXED, num UNINDEXED,
        title, text, tokenize = 'porter unicode61'
    );
";

/// A file's size and modification time.
fn stamp(p: &Path) -> Option<(i64, i64)> {
    let m = std::fs::metadata(p).ok()?;
    let t = m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_nanos() as i64;
    Some((m.len() as i64, t))
}

/// The identity of a graph.json: its size and modification time.
fn graph_stamp(graph_json: &Path) -> String {
    stamp(graph_json).map(|(s, t)| format!("{s}:{t}")).unwrap_or_default()
}

fn node_of(r: &rusqlite::Row) -> rusqlite::Result<Node> {
    Ok(Node {
        id: r.get("id")?,
        label: r.get("label")?,
        source_file: r.get("file")?,
        source_location: r.get("loc")?,
        node_type: r.get("type")?,
    })
}

impl Store {
    /// The store file of the project in `root`.
    pub fn path(root: &Path) -> Result<PathBuf> {
        Ok(crate::local::Local::for_project(root)?.dir.join("code.db"))
    }

    pub fn open(root: &Path) -> Result<Store> {
        let path = Self::path(root)?;
        if let Some(d) = path.parent() {
            std::fs::create_dir_all(d)?;
        }
        let c = Connection::open(path)?;
        // WAL: readers do not wait for the writer. A small page cache keeps the memory low.
        c.busy_timeout(std::time::Duration::from_secs(10))?;
        c.execute_batch(SCHEMA)?;
        Ok(Store { c, root: root.into() })
    }

    /// Opens the store and syncs it first when it is older than graph.json.
    pub fn open_current(root: &Path, graph_json: &Path) -> Result<Store> {
        let mut s = Self::open(root)?;
        s.ensure(graph_json)?;
        Ok(s)
    }

    /// True when the store holds this graph.json.
    pub fn is_current(&self, graph_json: &Path) -> bool {
        let have: Option<String> = self
            .c
            .query_row("SELECT value FROM meta WHERE key = 'graph'", [], |r| r.get(0))
            .optional()
            .ok()
            .flatten();
        have.as_deref() == Some(graph_stamp(graph_json).as_str())
    }

    /// Syncs when the store is older than graph.json. Returns true when it synced.
    pub fn ensure(&mut self, graph_json: &Path) -> Result<bool> {
        if self.is_current(graph_json) {
            return Ok(false);
        }
        self.sync(graph_json)?;
        Ok(true)
    }

    /// Imports graph.json: the nodes, the edges and the search index, in one transaction.
    /// Only the edge fields that archeture uses are kept. Returns the number of code files whose
    /// search entries changed.
    pub fn sync(&mut self, graph_json: &Path) -> Result<usize> {
        let stamp = graph_stamp(graph_json);
        let graph = Graph::load(graph_json, &self.root)?;
        // IMMEDIATE: take the write lock first, so two syncs never both read the old state.
        let tx = self.c.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        tx.execute_batch("DELETE FROM nodes; DELETE FROM edges;")?;
        {
            let mut n = tx.prepare("INSERT OR REPLACE INTO nodes (id, label, file, loc, type) VALUES (?1, ?2, ?3, ?4, ?5)")?;
            for x in &graph.nodes {
                n.execute(params![x.id, x.label, x.source_file, x.source_location, x.node_type])?;
            }
            let mut e = tx.prepare("INSERT INTO edges (source, target, relation) VALUES (?1, ?2, ?3)")?;
            for x in &graph.edges {
                e.execute(params![x.source, x.target, x.relation])?;
            }
        }
        let files = search::sync(&tx, &graph)?;
        tx.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('graph', ?1)", [stamp])?;
        tx.commit()?;
        Ok(files)
    }

    /// The whole graph, for the tools that need all of it: diagrams, tables and validation.
    pub fn graph(&self) -> Result<Graph> {
        let nodes = self
            .c
            .prepare("SELECT id, label, file, loc, type FROM nodes")?
            .query_map([], node_of)?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        let edges = self
            .c
            .prepare("SELECT source, target, relation FROM edges")?
            .query_map([], |r| Ok(Edge { source: r.get(0)?, target: r.get(1)?, relation: r.get(2)? }))?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        Ok(Graph::from_parts(nodes, edges, &self.root))
    }
}

/// Opens the store of the project and syncs it with graph.json. For the code worker and
/// `archeture index`. Returns the number of code files whose search entries changed.
pub fn sync_project(root: &Path, graph_json: &Path) -> Result<usize> {
    Store::open(root)?.sync(graph_json)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A store in a temporary folder, with no project data folder.
    pub(super) fn store(nodes: &[(&str, &str, &str, u32)], edges: &[(&str, &str, &str)], code: &[(&str, &str)]) -> (PathBuf, Store) {
        let root = std::env::temp_dir().join(format!("archeture-store-{}", crate::local::rand_hex()));
        for (f, src) in code {
            let p = root.join(f);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, src).unwrap();
        }
        let g = serde_json::json!({
            "nodes": nodes.iter().map(|(id, label, file, ln)| serde_json::json!({
                "id": id, "label": label, "source_file": file, "source_location": format!("L{ln}"), "node_type": "function"
            })).collect::<Vec<_>>(),
            "links": edges.iter().map(|(s, t, r)| serde_json::json!({"source": s, "target": t, "relation": r})).collect::<Vec<_>>(),
        });
        let json = root.join("graph.json");
        std::fs::write(&json, g.to_string()).unwrap();
        let c = Connection::open(root.join("code.db")).unwrap();
        c.execute_batch(SCHEMA).unwrap();
        let mut s = Store { c, root: root.clone() };
        s.sync(&json).unwrap();
        (root, s)
    }

    #[test]
    fn sync_is_whole_and_repeatable() {
        let (root, mut s) = store(
            &[("a", "saveDoc", "src/a.rs", 1), ("b", "load", "src/a.rs", 3)],
            &[("a", "b", "calls")],
            &[("src/a.rs", "fn save_doc() {\n}\nfn load() {}\n")],
        );
        let json = root.join("graph.json");
        assert!(s.is_current(&json));
        assert!(!s.ensure(&json).unwrap());
        let g = s.graph().unwrap();
        assert_eq!((g.nodes.len(), g.edges.len()), (2, 1));
        // Nothing changed: the search entries stay.
        assert_eq!(s.sync(&json).unwrap(), 0);
        let _ = std::fs::remove_dir_all(root);
    }
}
