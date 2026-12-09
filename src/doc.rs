//! Document model and block store: `.archeture/docs.db`, one SQLite file that git tracks.
//! One project holds any number of documents. They share the code graph and the configuration.
//!
//! Each row keeps the text that the files of v0.6 and before held: a document's doc.json, and a
//! block's front matter and Markdown. `find_root` moves those files into the file in one
//! transaction, and moves the code graph out of the repo into the local data folder.

use anyhow::{Context, Result, anyhow, bail};
use serde::{Deserialize, Serialize};
use rusqlite::OptionalExtension;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::hash::{BuildHasher, Hasher, RandomState};
use std::path::{Path, PathBuf};

pub const RENDER_TYPES: &[&str] = &[
    "prose", "table", "diagram", "sequence", "code", "adr", "rows", "cards", "matrix", "deflist",
    "keyvalue",
];

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Section {
    pub id: String,
    pub num: String,
    pub title: String,
    #[serde(default)]
    pub required: bool,
    pub blocks: Vec<String>,
}

#[derive(Serialize, Deserialize, Default)]
pub struct DocFile {
    #[serde(default = "default_kind")]
    pub kind: String,
    /// The user's title. Empty means the name of the kind.
    #[serde(default)]
    pub title: String,
    /// IDs of documents that this one can cite.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub links: Vec<String>,
    /// Issues that the user ignores, by their key.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub ignored: Vec<String>,
    pub sections: Vec<Section>,
    /// IDs of deleted blocks. New blocks never reuse them.
    #[serde(default)]
    pub deleted: Vec<String>,
    /// This document's own icon and color, over its kind's. Empty: the kind's.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub icon: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub color: String,
}

fn default_kind() -> String {
    "sad".into()
}

/// Something that `validate` found.
#[derive(Serialize, Clone, Debug)]
pub struct Issue {
    /// Stays the same while the issue exists: "<block or section>:<rule>".
    pub key: String,
    pub level: &'static str, // "error", "warning" or "hint"
    /// Section ID, and the block when the issue is about one block.
    pub section: String,
    pub block: Option<String>,
    /// The field of the block, for a test case.
    pub field: Option<&'static str>,
    pub text: String,
    /// For a hint: the edited sentences, as lower case words.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub quotes: Vec<String>,
    /// For a hint: the edited sentences, as written.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub sentences: Vec<String>,
    pub ignored: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Block {
    pub id: String,
    pub section: String,
    pub render_as: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lang: Option<String>,
    #[serde(default)]
    pub cites: Vec<String>,
    /// "user", "agent" or "generated:<tool>". A "user" block is pinned: generate tools skip it.
    pub origin: String,
    pub rev: u64,
    /// How "Regenerate from graph" rebuilds the block: "<tool>:<kind>:<scope>".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub generator: Option<String>,
    /// For each cite, the code it pointed at when the text was last checked: "<hash> <name> <file>"
    /// from `Graph::print`. A cite without one is checked only for being in the graph.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub prints: BTreeMap<String, String>,
    /// The text when it was last checked against its cites (`text_mark`). A text that
    /// differs gets a hint, never a warning: the writer may still be working on it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checked: Option<String>,
    /// 1 when the block sits one step in, under the block before it (dragged right). One level only.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub indent: u8,
    #[serde(skip)]
    pub content: String,
}

fn is_zero(n: &u8) -> bool {
    *n == 0
}

/// What a code check reports about one cite of a block.
#[derive(Debug, PartialEq)]
pub enum Drift {
    /// The cited code is not in the graph any more: renamed, moved to another file, or deleted.
    Gone,
    /// The cited code is still there, and its code is different from the kept print.
    Changed(String),
}

/// The words of a text in lower case, without punctuation.
fn plain_words(s: &str) -> String {
    s.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).map(str::to_lowercase).collect::<Vec<_>>().join(" ")
}

/// The words of a text, hashed: a change of case, spacing or punctuation does not count.
pub fn text_hash(s: &str) -> String {
    format!("{:016x}", crate::graph::fnv(&plain_words(s)))
}

/// The sentences of a Markdown text, as their words. Link targets and list numbers are not words of a sentence.
fn sentences(md: &str) -> Vec<String> {
    sentence_parts(md).into_iter().map(|(_, w)| w).collect()
}

/// The sentences of a Markdown text: each as written, and as its words.
fn sentence_parts(md: &str) -> Vec<(String, String)> {
    let mut out = vec![];
    for line in md.lines() {
        let mut text = String::new();
        let mut rest = line.trim_start().trim_start_matches(|c: char| c.is_ascii_digit());
        while let Some(i) = rest.find("](") {
            text.push_str(&rest[..i + 1]);
            rest = rest[i..].find(')').map_or("", |e| &rest[i + e + 1..]);
        }
        text.push_str(rest);
        let mut push = |raw: &str| {
            let mut raw = raw.trim();
            while let Some(r) = [": ", "- ", "* ", "> "].iter().find_map(|p| raw.strip_prefix(p)) {
                raw = r.trim_start();
            }
            out.push((raw.to_string(), plain_words(raw)));
        };
        let mut from = 0;
        for (i, c) in text.char_indices() {
            if matches!(c, '.' | '!' | '?') && text[i + 1..].starts_with(char::is_whitespace) {
                push(&text[from..=i]);
                from = i + 1;
            }
        }
        push(&text[from..]);
    }
    out.retain(|(_, w)| !w.is_empty());
    out
}

fn short_hash(words: &str) -> String {
    format!("{:08x}", crate::graph::fnv(words) as u32)
}

/// What a check keeps of a text: its `text_hash`, then a short hash of each sentence.
pub fn text_mark(s: &str) -> String {
    std::iter::once(text_hash(s)).chain(sentences(s).iter().map(|w| short_hash(w))).collect::<Vec<_>>().join(" ")
}

/// The sentences of `s` that the checked text did not have: each as written, and as its words. None
/// are known for a mark without sentences.
fn edited(mark: &str, s: &str) -> Vec<(String, String)> {
    let kept: HashSet<&str> = mark.split(' ').skip(1).collect();
    if kept.is_empty() {
        return vec![];
    }
    sentence_parts(s).into_iter().filter(|(_, w)| !kept.contains(short_hash(w).as_str())).collect()
}

/// Name and file of a cite, from its print, else the cite ID.
pub fn cite_name(b: &Block, cite: &str) -> String {
    match b.prints.get(cite).map(|p| p.splitn(3, ' ').collect::<Vec<_>>()) {
        Some(p) if p.len() == 3 => format!("`{}` in `{}`", p[1], p[2]),
        _ => format!("`{cite}`"),
    }
}

impl Block {
    /// The cites whose code is gone or changed. `print` gives the code's print now.
    pub fn drift(&self, graph_ids: &HashSet<String>, print: &dyn Fn(&str) -> Option<String>) -> Vec<(String, Drift)> {
        let hash = |p: &str| p.split(' ').next().unwrap_or("").to_string();
        self.cites
            .iter()
            .filter_map(|c| {
                if !graph_ids.contains(c) {
                    return Some((c.clone(), Drift::Gone));
                }
                let (kept, now) = (self.prints.get(c)?, print(c)?);
                (hash(kept) != hash(&now)).then(|| (c.clone(), Drift::Changed(hash(&now))))
            })
            .collect()
    }
}

pub struct Doc {
    /// `.archeture/`
    pub root: PathBuf,
    pub id: String,
    pub file: DocFile,
}

/// The documents' file in `.archeture/`.
pub const DB: &str = "docs.db";

/// DELETE journal: between writes the file is whole, with no -wal file beside it, so git always
/// commits all of it. `seq` grows with each write, so the app can tell which rows changed.
const SCHEMA: &str = "
    PRAGMA journal_mode = DELETE;
    CREATE TABLE IF NOT EXISTS docs (
        id TEXT PRIMARY KEY, json TEXT NOT NULL, seq INTEGER NOT NULL, changed INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS blocks (
        doc TEXT NOT NULL, id TEXT NOT NULL, raw TEXT NOT NULL, seq INTEGER NOT NULL,
        changed INTEGER NOT NULL, PRIMARY KEY (doc, id)
    );
    CREATE TABLE IF NOT EXISTS kinds (
        id TEXT PRIMARY KEY, toml TEXT NOT NULL, seq INTEGER NOT NULL, changed INTEGER NOT NULL
    );
";

const NEXT_SEQ: &str =
    "(SELECT coalesce(max(s), 0) + 1 FROM (SELECT max(seq) s FROM docs UNION ALL SELECT max(seq) FROM blocks UNION ALL SELECT max(seq) FROM kinds))";

/// Opens docs.db in `root` (`.archeture/`), and creates it when it is not there.
pub fn db(root: &Path) -> Result<rusqlite::Connection> {
    let c = rusqlite::Connection::open(root.join(DB))?;
    c.busy_timeout(std::time::Duration::from_secs(10))?;
    c.execute_batch(SCHEMA)?;
    Ok(c)
}

fn now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

fn put_doc(c: &rusqlite::Connection, id: &str, json: &str, changed: u64) -> Result<()> {
    c.execute(
        &format!("INSERT OR REPLACE INTO docs (id, json, seq, changed) VALUES (?1, ?2, {NEXT_SEQ}, ?3)"),
        rusqlite::params![id, json, changed],
    )?;
    Ok(())
}

fn put_block(c: &rusqlite::Connection, doc: &str, id: &str, raw: &str, changed: u64) -> Result<()> {
    c.execute(
        &format!("INSERT OR REPLACE INTO blocks (doc, id, raw, seq, changed) VALUES (?1, ?2, ?3, {NEXT_SEQ}, ?4)"),
        rusqlite::params![doc, id, raw, changed],
    )?;
    Ok(())
}

/// Saves a kind of the project, as TOML (see `kinds`).
pub fn put_kind(root: &Path, id: &str, toml: &str) -> Result<()> {
    db(root)?.execute(
        &format!("INSERT OR REPLACE INTO kinds (id, toml, seq, changed) VALUES (?1, ?2, {NEXT_SEQ}, ?3)"),
        rusqlite::params![id, toml, now()],
    )?;
    Ok(())
}

pub fn delete_kind(root: &Path, id: &str) -> Result<()> {
    db(root)?.execute("DELETE FROM kinds WHERE id = ?1", [id])?;
    Ok(())
}

/// What changed in docs.db after `seq`: the documents (a changed kind counts as one, so the app
/// reloads the list), the blocks, and the last seq.
pub fn changes(root: &Path, seq: i64) -> Result<(Vec<String>, Vec<String>, i64)> {
    let c = db(root)?;
    let ids = |sql: &str| -> Result<Vec<String>> {
        Ok(c.prepare(sql)?.query_map([seq], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?)
    };
    let docs = ids("SELECT id FROM docs WHERE seq > ?1 UNION ALL SELECT id FROM kinds WHERE seq > ?1")?;
    let blocks = ids("SELECT id FROM blocks WHERE seq > ?1")?;
    let last = c.query_row(&format!("SELECT {NEXT_SEQ} - 1"), [], |r| r.get(0))?;
    Ok((docs, blocks, last))
}

fn mtime(p: &Path) -> u64 {
    fs::metadata(p)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs())
}

/// Moves the documents of v0.6 and before, `docs/<id>/doc.json` and `docs/<id>/blocks/*.md`, into
/// docs.db in one transaction. The files go only after the commit, so an interrupted move runs
/// again the next time. Only the files that it moved go: anything else in docs/ stays.
fn import_files(root: &Path) -> Result<()> {
    let mut c = db(root)?;
    let tx = c.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    let mut moved = Vec::new();
    for d in fs::read_dir(root.join("docs"))?.flatten() {
        let Some(id) = d.file_name().to_str().map(String::from) else { continue };
        let json_path = d.path().join("doc.json");
        let Ok(json) = fs::read_to_string(&json_path) else { continue };
        put_doc(&tx, &id, &json, mtime(&json_path))?;
        for b in fs::read_dir(d.path().join("blocks")).into_iter().flatten().flatten() {
            let name = b.file_name().to_string_lossy().into_owned();
            let Some(bid) = name.strip_suffix(".md") else { continue };
            put_block(&tx, &id, bid, &fs::read_to_string(b.path())?, mtime(&b.path()))?;
            moved.push(b.path());
        }
        moved.push(json_path);
    }
    tx.commit()?;
    for f in &moved {
        fs::remove_file(f)?;
    }
    // Empty folders only: remove_dir refuses a folder that still holds a file.
    for d in fs::read_dir(root.join("docs"))?.flatten() {
        let _ = fs::remove_dir(d.path().join("blocks"));
        let _ = fs::remove_dir(d.path());
    }
    let _ = fs::remove_dir(root.join("docs"));
    // SQLite's journal exists only during a write; git must never pick up half of one.
    let ignore = root.join(".gitignore");
    let have = fs::read_to_string(&ignore).unwrap_or_default();
    if !have.lines().any(|l| l.trim() == "docs.db-journal") {
        let sep = if have.is_empty() || have.ends_with('\n') { "" } else { "\n" };
        fs::write(&ignore, format!("{have}{sep}docs.db-journal\n"))?;
    }
    Ok(())
}

/// Moves graph.json of v0.6 and before from `.archeture/graph/` to the local data folder, where
/// the code store imports it. It changed with every rebuild, so it does not belong in the repo.
fn move_graph(root: &Path) -> Result<()> {
    let old = root.join("graph/graph.json");
    let new = crate::local::dir_of(root.parent().unwrap()).join("graph/graph.json");
    if !new.exists() {
        fs::create_dir_all(new.parent().unwrap())?;
        fs::copy(&old, &new)?;
    }
    fs::remove_file(&old)?;
    let _ = fs::remove_dir(root.join("graph"));
    Ok(())
}

/// `.archeture/` in `start` or a parent folder. Moves the single document of v0.2 to `docs/sad/`.
pub fn find_root(start: &Path) -> Result<PathBuf> {
    let mut p = Some(start);
    while let Some(d) = p {
        let root = d.join(".archeture");
        if root.join("doc.json").exists() {
            migrate(&root)?;
        }
        if root.join("docs").is_dir() {
            import_files(&root)?;
        }
        if root.join("graph/graph.json").exists() {
            move_graph(&root)?;
        }
        if root.join(DB).exists() {
            return Ok(root);
        }
        p = d.parent();
    }
    bail!("No .archeture/ found. Run `archeture init` in the project folder.")
}

/// doc.json moves last, so an interrupted move continues the next time.
fn migrate(root: &Path) -> Result<()> {
    let to = root.join("docs/sad");
    if to.join("doc.json").exists() {
        bail!("{} and {} both exist. Remove one of them.", root.join("doc.json").display(), to.join("doc.json").display());
    }
    fs::create_dir_all(&to)?;
    if root.join("blocks").exists() {
        fs::rename(root.join("blocks"), to.join("blocks"))?;
    }
    fs::rename(root.join("doc.json"), to.join("doc.json"))?;
    Ok(())
}

/// The documents, in the order of the life cycle (see kinds::SOURCES), then by title.
pub fn list(root: &Path) -> Vec<Doc> {
    if !root.join(DB).exists() {
        return Vec::new();
    }
    let ids: Vec<String> = db(root)
        .and_then(|c| Ok(c.prepare("SELECT id FROM docs")?.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?))
        .unwrap_or_default();
    let mut out: Vec<Doc> = ids.iter().filter_map(|id| Doc::load(root, id).ok()).collect();
    out.sort_by_key(|d| (crate::kinds::order(&d.kind().id), d.title().to_lowercase()));
    out
}

/// Where graphify writes graph.json for the project in `project`: the local data folder.
pub fn graph_dir(project: &Path) -> PathBuf {
    crate::local::dir_of(project).join("graph")
}

/// A document ID from a title.
pub fn slug(title: &str) -> String {
    let s: String = title
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    let s: Vec<&str> = s.split('-').filter(|p| !p.is_empty()).collect();
    if s.is_empty() { "untitled".into() } else { s.join("-") }
}

/// Refuses an empty title, and one that another document of the project has.
fn check_title(root: &Path, title: &str, own: Option<&str>) -> Result<String> {
    let t = title.split_whitespace().collect::<Vec<_>>().join(" ");
    if t.is_empty() {
        bail!("Give the document a title.");
    }
    if list(root)
        .iter()
        .any(|d| Some(d.id.as_str()) != own && d.title().to_lowercase() == t.to_lowercase())
    {
        bail!("This project already has a document with the title {t}.");
    }
    Ok(t)
}

/// A new document ID for this title.
fn new_id(root: &Path, title: &str) -> Result<String> {
    let c = db(root)?;
    let base = slug(title);
    let mut id = base.clone();
    let mut n = 2;
    while c.query_row("SELECT 1 FROM docs WHERE id = ?1", [&id], |_| Ok(())).is_ok() {
        id = format!("{base}-{n}");
        n += 1;
    }
    Ok(id)
}

impl Doc {
    /// The document `id` of the project at `start` or above it. With no ID, the only document.
    pub fn open(start: &Path, id: Option<&str>) -> Result<Doc> {
        let root = find_root(start)?;
        if let Some(id) = id {
            return Doc::load(&root, id);
        }
        let mut docs = list(&root);
        match docs.len() {
            1 => Ok(docs.remove(0)),
            0 => bail!("This project has no document. Run `archeture new <kind>`."),
            _ => bail!(
                "This project has {} documents. Give one with --doc: {}.",
                docs.len(),
                docs.iter().map(|d| d.id.as_str()).collect::<Vec<_>>().join(", ")
            ),
        }
    }

    fn load(root: &Path, id: &str) -> Result<Doc> {
        // The ID is a folder name.
        if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
            bail!("Document ID {id} is not valid.");
        }
        let raw: String = db(root)?
            .query_row("SELECT json FROM docs WHERE id = ?1", [id], |r| r.get(0))
            .with_context(|| format!("Document {id} does not exist."))?;
        let file: DocFile = serde_json::from_str(&raw).context("doc.json is not valid")?;
        Ok(Doc { root: root.to_path_buf(), id: id.into(), file })
    }

    /// The document's kind. A project's own kind that is gone, for example after a merge, reads as a
    /// plain document, so the document still opens.
    pub fn kind(&self) -> &'static crate::kinds::Kind {
        crate::kinds::get_in(&self.root, &self.file.kind).unwrap_or_else(|_| crate::kinds::unknown())
    }

    /// Gives the document its own icon and color. Empty: its kind's.
    pub fn set_look(&mut self, icon: &str, color: &str) -> Result<()> {
        crate::kinds::check_look(icon, color)?;
        self.file.icon = icon.into();
        self.file.color = color.into();
        self.save()
    }

    pub fn title(&self) -> &str {
        if self.file.title.is_empty() { &self.kind().name } else { &self.file.title }
    }

    /// When the document last changed, as Unix time.
    pub fn changed(&self) -> u64 {
        db(&self.root)
            .and_then(|c| {
                Ok(c.query_row(
                    "SELECT max(t) FROM (SELECT changed t FROM docs WHERE id = ?1 UNION ALL SELECT changed FROM blocks WHERE doc = ?1)",
                    [&self.id],
                    |r| r.get::<_, Option<u64>>(0),
                )?)
            })
            .ok()
            .flatten()
            .unwrap_or(0)
    }

    pub fn project_root(&self) -> &Path {
        self.root.parent().unwrap()
    }

    /// graphify's output, in the project's local data folder: the code store imports it, and git
    /// never sees it.
    pub fn graph_path(&self) -> PathBuf {
        graph_dir(self.project_root()).join("graph.json")
    }

    /// Adds a document of `kind` to the project in `project`, with the kind's outline.
    /// `meta` fills the metadata block.
    pub fn create(
        project: &Path,
        kind: &str,
        title: &str,
        links: &[String],
        meta: &[(String, String)],
    ) -> Result<Doc> {
        let root = project.join(".archeture");
        let kind = crate::kinds::creatable_in(&root, kind)?;
        let title = check_title(&root, if title.trim().is_empty() { &kind.name } else { title }, None)?;
        for l in links {
            Doc::load(&root, l)?;
        }
        fs::create_dir_all(&root)?;
        if !root.join("config.toml").exists() {
            atomic_write(
                &root.join("config.toml"),
                "# Agent CLI that archeture starts for a chat: \"claude\" or \"codex\".\nagent = \"claude\"\n",
            )?;
        }
        if !root.join(".gitignore").exists() {
            fs::write(root.join(".gitignore"), "export/\ndocs.db-journal\n")?;
        }
        let id = new_id(&root, &title)?;
        let mut doc = Doc {
            root,
            id,
            file: DocFile { kind: kind.id.clone(), title, links: links.to_vec(), ..DocFile::default() },
        };
        for ks in &kind.sections {
            let id = if ks.num.is_empty() { "meta".to_string() } else { format!("s{}", ks.num) };
            doc.file.sections.push(Section {
                id: id.clone(),
                num: ks.num.clone(),
                title: ks.title.clone(),
                required: !ks.blocks.is_empty(),
                blocks: vec![],
            });
            for t in &ks.blocks {
                let content = if ks.num.is_empty() {
                    kv_table(meta)
                } else {
                    kind.init.get(&ks.num).cloned().unwrap_or_default()
                };
                let origin = if content.is_empty() { "agent" } else { "generated:init" };
                doc.new_block(&id, t, content, origin)?;
            }
        }
        doc.save()?;
        Ok(doc)
    }

    /// Changes the title. The folder keeps its name, so links into the document stay valid.
    pub fn rename(&mut self, title: &str) -> Result<()> {
        self.file.title = check_title(&self.root, title, Some(&self.id))?;
        self.save()
    }

    /// A copy of the whole document with a title of its own.
    pub fn copy(&self) -> Result<Doc> {
        let titles: Vec<String> = list(&self.root).iter().map(|d| d.title().to_lowercase()).collect();
        let mut title = format!("{} copy", self.title());
        let mut n = 2;
        while titles.contains(&title.to_lowercase()) {
            title = format!("{} copy {n}", self.title());
            n += 1;
        }
        let id = new_id(&self.root, &title)?;
        let raw = serde_json::to_string(&self.file)?;
        let mut file: DocFile = serde_json::from_str(&raw)?;
        file.title = title;
        let doc = Doc { root: self.root.clone(), id, file };
        let mut c = db(&self.root)?;
        let tx = c.transaction()?;
        let rows: Vec<(String, String)> = tx
            .prepare("SELECT id, raw FROM blocks WHERE doc = ?1")?
            .query_map([&self.id], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<rusqlite::Result<_>>()?;
        for (bid, raw) in rows {
            put_block(&tx, &doc.id, &bid, &raw, now())?;
        }
        put_doc(&tx, &doc.id, &serde_json::to_string_pretty(&doc.file)?, now())?;
        tx.commit()?;
        Ok(doc)
    }

    /// Ignores an issue, or shows it again.
    /// Keeps the code's print for every cite that has none yet, so that a later change of that code
    /// shows. Blocks written before prints existed get one the first time a graph checks them. The
    /// rev stays: the text did not change. Returns how many blocks it changed.
    pub fn seed_prints(&self, print: &dyn Fn(&str) -> Option<String>) -> Result<usize> {
        let mut n = 0;
        for s in &self.file.sections {
            for mut b in self.blocks(s)? {
                let new: Vec<(String, String)> = b.cites.iter().filter(|c| !b.prints.contains_key(*c)).filter_map(|c| Some((c.clone(), print(c)?))).collect();
                // Also adds the sentences to a mark that has none, when the text is still the checked one.
                let text = (!b.cites.is_empty() && b.checked.as_deref().is_none_or(|m| m == text_hash(&b.content))).then(|| text_mark(&b.content));
                if !new.is_empty() || text.is_some() {
                    b.prints.extend(new);
                    b.checked = text.or(b.checked.take());
                    self.save_block(&b)?;
                    n += 1;
                }
            }
        }
        Ok(n)
    }

    /// After a person checked that the text still matches the code: keeps the code's print now.
    /// Without a print, detaches the cite: the text is not about that code, and is not checked again.
    pub fn keep_cite(&self, id: &str, cite: &str, print: Option<String>) -> Result<Block> {
        let b = self.block(id)?;
        if !b.cites.iter().any(|c| c == cite) {
            bail!("The block does not cite {cite}. It cites: {}.", b.cites.join(", "));
        }
        self.write(id, None, &b.origin, |b| {
            match print {
                Some(p) => {
                    b.prints.insert(cite.into(), p);
                    b.checked = Some(text_mark(&b.content));
                }
                None => b.cites.retain(|c| c != cite),
            }
            Ok(())
        })
    }

    /// After a person checked an edited text against all its cites: keeps the text and the code as
    /// they are now. `print` gives the code's print; a cite that has none keeps its old print.
    pub fn keep_text(&self, id: &str, print: &dyn Fn(&str) -> Option<String>) -> Result<Block> {
        let b = self.block(id)?;
        self.write(id, None, &b.origin, |b| {
            for c in b.cites.clone() {
                if let Some(p) = print(&c) {
                    b.prints.insert(c, p);
                }
            }
            b.checked = Some(text_mark(&b.content));
            Ok(())
        })
    }

    pub fn ignore(&mut self, key: &str, ignored: bool) -> Result<()> {
        self.file.ignored.retain(|k| k != key);
        if ignored {
            self.file.ignored.push(key.into());
        }
        self.save()
    }

    pub fn save(&self) -> Result<()> {
        put_doc(&db(&self.root)?, &self.id, &serde_json::to_string_pretty(&self.file)?, now())
    }

    pub fn section(&self, id: &str) -> Result<&Section> {
        self.file
            .sections
            .iter()
            .find(|s| s.id == id || s.num == id)
            .ok_or_else(|| anyhow!("Section {id} does not exist."))
    }

    /// The block as stored: TOML front matter, then the Markdown.
    fn block_raw(&self, id: &str) -> Result<Option<String>> {
        Ok(db(&self.root)?
            .query_row("SELECT raw FROM blocks WHERE doc = ?1 AND id = ?2", [&self.id, id], |r| r.get(0))
            .optional()?)
    }

    pub fn block(&self, id: &str) -> Result<Block> {
        if !id.starts_with("blk_") || !id[4..].chars().all(|c| c.is_ascii_alphanumeric()) {
            bail!("Block ID {id} is not valid.");
        }
        let raw = self.block_raw(id)?.ok_or_else(|| anyhow!("Block {id} does not exist."))?;
        let rest = raw
            .strip_prefix("+++\n")
            .ok_or_else(|| anyhow!("Block {id} has no front matter."))?;
        let (front, body) = rest
            .split_once("+++\n")
            .ok_or_else(|| anyhow!("Block {id} has no front matter end."))?;
        let mut b: Block = toml::from_str(front)?;
        b.content = body.strip_prefix('\n').unwrap_or(body).to_string();
        Ok(b)
    }

    fn save_block(&self, b: &Block) -> Result<()> {
        let s = format!("+++\n{}+++\n\n{}", toml::to_string(b)?, b.content);
        put_block(&db(&self.root)?, &self.id, &b.id, &s, now())
    }

    /// Adds a block at the end of a section and saves both.
    pub fn new_block(
        &mut self,
        section: &str,
        render_as: &str,
        content: String,
        origin: &str,
    ) -> Result<Block> {
        check_render_type(render_as)?;
        let sid = self.section(section)?.id.clone();
        let id = loop {
            // ponytail: 4 hex digits as in the plan, about 65k IDs. Widen if a project gets near that.
            let id = format!(
                "blk_{:04x}",
                RandomState::new().build_hasher().finish() & 0xffff
            );
            if self.block_raw(&id)?.is_none() && !self.file.deleted.contains(&id) {
                break id;
            }
        };
        let b = Block {
            id: id.clone(),
            section: sid.clone(),
            render_as: render_as.into(),
            lang: None,
            cites: vec![],
            origin: origin.into(),
            rev: 1,
            generator: None,
            prints: Default::default(),
            checked: None,
            indent: 0,
            content,
        };
        self.save_block(&b)?;
        self.file
            .sections
            .iter_mut()
            .find(|s| s.id == sid)
            .unwrap()
            .blocks
            .push(id);
        self.save()?;
        Ok(b)
    }

    /// Changes one block. `rev` must match the stored rev, or the call fails with the current content.
    pub fn write(
        &self,
        id: &str,
        rev: Option<u64>,
        origin: &str,
        f: impl FnOnce(&mut Block) -> Result<()>,
    ) -> Result<Block> {
        let mut b = self.block(id)?;
        if let Some(r) = rev
            && r != b.rev
        {
            bail!(
                "Rev mismatch on {id}: you sent {r}, the block is at {}. Someone else changed it. Current content:\n{}",
                b.rev,
                b.content
            );
        }
        f(&mut b)?;
        let cites = b.cites.clone();
        b.prints.retain(|c, _| cites.contains(c));
        if cites.is_empty() {
            b.checked = None;
        }
        b.rev += 1;
        b.origin = origin.into();
        self.save_block(&b)?;
        Ok(b)
    }

    /// Adds a section after the last section under `parent`, with one block.
    pub fn create_section(
        &mut self,
        parent: &str,
        title: &str,
        render_as: &str,
    ) -> Result<(Section, Block)> {
        check_render_type(render_as)?;
        let p = self.section(parent)?.clone();
        let prefix = format!("{}.", p.num);
        let kids: Vec<usize> = (0..self.file.sections.len())
            .filter(|&i| self.file.sections[i].num.starts_with(&prefix))
            .collect();
        let direct = kids
            .iter()
            .filter(|&&i| !self.file.sections[i].num[prefix.len()..].contains('.'))
            .count();
        let num = format!("{prefix}{}", direct + 1);
        let at = kids.last().map_or_else(
            || {
                self.file
                    .sections
                    .iter()
                    .position(|s| s.id == p.id)
                    .unwrap()
            },
            |&i| i,
        ) + 1;
        let s = Section {
            id: format!("s{num}"),
            num,
            title: title.into(),
            required: false,
            blocks: vec![],
        };
        self.file.sections.insert(at, s);
        let b = self.new_block(
            &format!("s{prefix}{}", direct + 1),
            render_as,
            String::new(),
            "agent",
        )?;
        Ok((self.section(&b.section)?.clone(), b))
    }

    fn locate(&self, id: &str) -> Result<(usize, usize)> {
        self.file
            .sections
            .iter()
            .enumerate()
            .find_map(|(si, s)| s.blocks.iter().position(|b| b == id).map(|bi| (si, bi)))
            .ok_or_else(|| anyhow!("Block {id} is not in the outline."))
    }

    /// Moves a block into `section`, before `before`, or to the end of the section.
    /// Moves a block before `before` (or to the end of the section). `indent`, when given, sets how far in it
    /// sits: 0 or 1. The first block of a section has nothing to sit under, so it is never in.
    pub fn move_block(&mut self, id: &str, section: &str, before: Option<&str>, indent: Option<u8>) -> Result<()> {
        let (si, bi) = self.locate(id)?;
        let sid = self.section(section)?.id.clone();
        self.file.sections[si].blocks.remove(bi);
        let s = self.file.sections.iter_mut().find(|s| s.id == sid).unwrap();
        let at = before
            .and_then(|b| s.blocks.iter().position(|x| x == b))
            .unwrap_or(s.blocks.len());
        s.blocks.insert(at, id.into());
        self.save()?;
        let mut b = self.block(id)?;
        let want = if at == 0 { 0 } else { indent.unwrap_or(b.indent).min(1) };
        if b.section != sid || b.indent != want {
            b.section = sid;
            b.indent = want;
            b.rev += 1;
            self.save_block(&b)?;
        }
        Ok(())
    }

    /// Adds an empty block after `after`.
    pub fn insert_after(&mut self, after: &str, render_as: &str) -> Result<Block> {
        let (si, bi) = self.locate(after)?;
        let sid = self.file.sections[si].id.clone();
        let b = self.new_block(&sid, render_as, String::new(), "user")?;
        let next = self.file.sections[si].blocks.get(bi + 1).cloned();
        self.move_block(&b.id, &sid, next.as_deref(), None)?;
        Ok(b)
    }

    pub fn duplicate(&mut self, id: &str) -> Result<Block> {
        let src = self.block(id)?;
        let b = self.insert_after(id, &src.render_as)?;
        self.write(&b.id, None, "user", |b| {
            b.content = src.content.clone();
            b.lang = src.lang.clone();
            b.cites = src.cites.clone();
            b.prints = src.prints.clone();
            Ok(())
        })
    }

    pub fn delete(&mut self, id: &str) -> Result<()> {
        let (si, bi) = self.locate(id)?;
        self.file.sections[si].blocks.remove(bi);
        self.file.deleted.push(id.into());
        self.save()?;
        db(&self.root)?.execute("DELETE FROM blocks WHERE doc = ?1 AND id = ?2", [&self.id, id])?;
        Ok(())
    }

    /// Puts a deleted block back (undo), before `before` or at the end of its section.
    /// Only for IDs that this document deleted, so `id` cannot name any other file.
    pub fn restore(&mut self, mut b: Block, before: Option<&str>) -> Result<Block> {
        check_render_type(&b.render_as)?;
        let Some(at) = self.file.deleted.iter().position(|d| *d == b.id) else {
            bail!("Block {} was not deleted.", b.id);
        };
        b.section = self.section(&b.section)?.id.clone();
        b.rev += 1;
        self.save_block(&b)?;
        self.file.deleted.remove(at);
        let s = self.file.sections.iter_mut().find(|s| s.id == b.section).unwrap();
        let i = before
            .and_then(|x| s.blocks.iter().position(|y| y == x))
            .unwrap_or(s.blocks.len());
        s.blocks.insert(i, b.id.clone());
        self.save()?;
        Ok(b)
    }

    /// The discussion of a diagram: the definition list (or prose) right after it.
    pub fn discussion(&self, diagram: &str) -> Option<Block> {
        let (si, bi) = self.locate(diagram).ok()?;
        let next = self.file.sections[si].blocks.get(bi + 1)?;
        self.block(next).ok().filter(|b| matches!(b.render_as.as_str(), "deflist" | "prose"))
    }

    /// Block status for the outline: empty, stale (cites a node the graph no longer has) or draft.
    pub fn status(b: &Block, graph_ids: &HashSet<String>) -> &'static str {
        if b.content.trim().is_empty() {
            "empty"
        } else if b.cites.iter().any(|c| !graph_ids.contains(c)) {
            "stale"
        } else {
            "draft"
        }
    }

    pub fn outline(&self, graph_ids: &HashSet<String>) -> Result<serde_json::Value> {
        let mut out = vec![];
        for s in &self.file.sections {
            let blocks: Vec<_> = s
                .blocks
                .iter()
                .map(|id| {
                    let b = self.block(id)?;
                    Ok(serde_json::json!({"id": b.id, "render_as": b.render_as, "status": Self::status(&b, graph_ids), "rev": b.rev}))
                })
                .collect::<Result<_>>()?;
            out.push(serde_json::json!({"section": s.id, "num": s.num, "title": s.title, "blocks": blocks}));
        }
        Ok(serde_json::Value::Array(out))
    }

    pub fn export_md(&self) -> Result<String> {
        let mut md = String::new();
        let name = self.block(&self.section("meta")?.blocks[0])?.content;
        let project = name
            .lines()
            .find_map(|l| key_value(l, "Project"))
            .map(|v| v.trim_end_matches(" |").to_string())
            .unwrap_or_default();
        md += &format!("# {}: {project}\n\n", self.title());
        for s in &self.file.sections {
            let level = if s.num.is_empty() {
                2
            } else {
                2 + s.num.matches('.').count()
            };
            let head = if s.num.is_empty() {
                s.title.clone()
            } else {
                format!("{} {}", s.num, s.title)
            };
            md += &format!("{} {head}\n\n", "#".repeat(level));
            for id in &s.blocks {
                let b = self.block(id)?;
                if b.content.trim().is_empty() {
                    continue;
                }
                md += &format!("<!-- {} -->\n", b.id);
                md += &match b.render_as.as_str() {
                    "diagram" | "sequence" => format!("```mermaid\n{}\n```", b.content.trim_end()),
                    "code" => format!(
                        "```{}\n{}\n```",
                        b.lang.as_deref().unwrap_or(""),
                        b.content.trim_end()
                    ),
                    _ => b.content.trim_end().to_string(),
                };
                md += "\n\n";
            }
        }
        Ok(md)
    }

    /// Finds stale cites, empty required sections, broken diagrams, and what the kind's own rules say.
    pub fn validate(&self, graph_ids: &HashSet<String>) -> Result<Vec<Issue>> {
        self.validate_with(graph_ids, &|_| None)
    }

    /// As validate, and with `print` (`Graph::print`) it also finds cited code that changed.
    pub fn validate_with(&self, graph_ids: &HashSet<String>, print: &dyn Fn(&str) -> Option<String>) -> Result<Vec<Issue>> {
        let mut out = vec![];
        let mut add = |level, s: &Section, b: Option<&Block>, rule: &str, field, text: String| {
            let key = format!("{}:{rule}", b.map_or(&s.id, |b| &b.id));
            let edits = match b {
                Some(b) if level == "hint" => edited(b.checked.as_deref().unwrap_or(""), &b.content),
                _ => vec![],
            };
            out.push(Issue {
                ignored: self.file.ignored.contains(&key),
                key,
                level,
                section: s.id.clone(),
                block: b.map(|b| b.id.clone()),
                field,
                text,
                quotes: edits.iter().map(|(_, w)| w.clone()).collect(),
                sentences: edits.into_iter().map(|(r, _)| r).collect(),
            });
        };
        // The SAD and the Software Design Document: each view in Section 4 has its viewpoint in Section 3.
        let sad = self.file.kind == "sad" || self.file.kind == "sdd";
        let viewpoints = if sad { self.section_text("3")? } else { String::new() };
        for s in &self.file.sections {
            if sad && s.num.starts_with("4.") && !viewpoints.contains(&format!("{} {}", s.num, s.title)) {
                add("warning", s, None, "viewpoint", None, "No viewpoint in Section 3 names this view.".into());
            }
            let blocks = self.blocks(s)?;
            if s.required && blocks.iter().all(|b| b.content.trim().is_empty()) {
                add("warning", s, None, "empty", None, "The required section is empty.".into());
            }
            for b in &blocks {
                let drift = b.drift(graph_ids, print);
                // The text changed since its last check, and its code did not: a hint, for after the writer is done.
                // The key holds the checked hash, so a dismissed hint stays away until the next check.
                if let Some(h) = b.checked.as_deref().filter(|h| drift.is_empty() && h.split(' ').next() != Some(text_hash(&b.content).as_str())) {
                    let names: Vec<(String, String)> = b.cites.iter().map(|c| (c.clone(), cite_name(b, c))).collect();
                    let word = |n: &str| {
                        let n = n.trim_matches('`').split('`').next().unwrap_or("").trim_end_matches("()").rsplit(['.', ':']).next().unwrap_or("").to_string();
                        n.len() > 2 && b.content.split(|ch: char| !(ch.is_alphanumeric() || ch == '_')).any(|w| w == n)
                    };
                    let lost: Vec<&str> = names.iter().filter(|(c, _)| b.prints.contains_key(c) && !word(&cite_name(b, c))).map(|(_, n)| n.as_str()).collect();
                    // Short enough for one line: the first names, then how many more.
                    let few = |v: &[&str]| match v.len() {
                        0..=2 => v.join(" and "),
                        n => format!("{}, {} and {} more", v[0], v[1], n - 2),
                    };
                    let all: Vec<&str> = names.iter().map(|(_, n)| n.as_str()).collect();
                    let text = if !lost.is_empty() && lost.len() == names.len() {
                        format!("This text no longer names {}, which it links to. Detach the link if it is not about that code.", few(&lost))
                    } else {
                        format!("Edited since it was checked against {}. Does it still say what the code does?", few(&all))
                    };
                    add("hint", s, Some(b), &format!("text-{}", &h[..8.min(h.len())]), None, text);
                }
                // A block made from the graph: one warning for the whole block, and regenerating it is the fix.
                if b.generator.is_some() && !drift.is_empty() {
                    let names: Vec<String> = drift.iter().map(|(c, d)| {
                        let n = cite_name(b, c);
                        let n = n.split(" in ").next().unwrap_or(&n).to_string();
                        if *d == Drift::Gone { format!("{n} (gone)") } else { n }
                    }).collect();
                    let key: String = drift.iter().map(|(c, d)| match d { Drift::Changed(h) => format!("{c}{h}"), Drift::Gone => c.clone() }).collect();
                    let what = if matches!(b.render_as.as_str(), "diagram" | "sequence") { "diagram" } else { "table" };
                    add("warning", s, Some(b), &format!("code@{:08x}", crate::graph::fnv(&key) as u32), None, format!(
                        "The code in this {what} changed: {}. Regenerate it from the graph.", names.join(", ")
                    ));
                    continue;
                }
                for (c, d) in drift {
                    let name = cite_name(b, &c);
                    match d {
                        Drift::Gone => add("warning", s, Some(b), &format!("cite-{c}"), None, format!(
                            "The code changed: {name} is not there any more. Update the text, link it to the code that took its place, or detach it if the text is not about that code."
                        )),
                        // The key holds the new hash: an ignored change shows again when the code changes again.
                        Drift::Changed(h) => add("warning", s, Some(b), &format!("cite-{c}@{}", &h[..8.min(h.len())]), None, format!(
                            "The code changed: {name} is different from when this text was checked. Check that the text still says what the code does."
                        )),
                    }
                }
                if !matches!(b.render_as.as_str(), "diagram" | "sequence") || b.content.trim().is_empty() {
                    continue;
                }
                if let Err(e) = crate::graph::check_mermaid(&b.content) {
                    add("error", s, Some(b), "diagram", None, e.to_string());
                }
                if self.discussion(&b.id).is_none_or(|d| d.content.trim().is_empty()) {
                    add("warning", s, Some(b), "discussion", None, "The diagram has no discussion below it.".into());
                }
            }
        }
        if self.file.kind == "test-spec" {
            let conditions: Vec<String> = id_rows(&self.section_text("4")?).into_iter().map(|r| r.0).filter(|id| id.starts_with("COND-")).collect();
            let s = self.section("5")?;
            let mut seen = HashSet::new();
            let mut traced = String::new();
            for b in self.blocks(s)?.iter().filter(|b| !b.content.trim().is_empty()) {
                let get = |k| field(&b.content, k);
                let id = get("ID");
                if id.is_empty() {
                    add("error", s, Some(b), "id", Some("ID"), "No ID".into());
                } else if !seen.insert(id.clone()) {
                    add("error", s, Some(b), "id", Some("ID"), format!("Another case has the ID {id}"));
                }
                if !PRIORITIES.contains(&get("Priority").as_str()) {
                    add("error", s, Some(b), "priority", Some("Priority"), "Choose a priority".into());
                }
                // One short line of text: a checkbox or a list is not a status.
                let status = get("Status");
                if status.is_empty() || status.contains('\n') || status.contains("[ ]") || status.contains("[x]") {
                    add("error", s, Some(b), "status", Some("Status"), "Choose a status".into());
                }
                if get("Expected result").is_empty() {
                    add("error", s, Some(b), "expected", Some("Expected result"), "No expected result".into());
                }
                let t = get("Traces to");
                if t.is_empty() {
                    add("error", s, Some(b), "trace", Some("Traces to"), "Traces to nothing".into());
                } else if !t.contains("](code:") && !t.contains(" ln ") {
                    add("warning", s, Some(b), "location", Some("Traces to"), "No code location".into());
                }
                // The condition of Section 4 that the case checks, as a mention.
                let c = get("Condition");
                if !conditions.iter().any(|id| c.contains(&format!("(#id:{id})"))) {
                    add("error", s, Some(b), "condition", Some("Condition"), "Mention a condition of Section 4".into());
                }
                traced += &format!("{} {c} {t} ", get("Objective"));
            }
            let s = self.section("4")?;
            for b in self.blocks(s)? {
                for id in first_column(&b.content).iter().filter(|c| c.starts_with("COND-")) {
                    if !words(&traced).contains(&id.as_str()) {
                        add("warning", s, Some(&b), &format!("case-{id}"), None, format!("No test case for {id}"));
                    }
                }
            }
            let s = self.section("6")?;
            for b in self.blocks(s)? {
                for id in words(&b.content).into_iter().filter(|w| is_case_id(w) && !seen.contains(*w)) {
                    add("error", s, Some(&b), &format!("procedure-{id}"), None, format!("{id} is not a test case"));
                }
            }
        }
        if self.file.kind == "charter" {
            self.charter_rules(&mut add)?;
        }
        if self.file.kind == "brd" {
            self.brd_rules(&mut add)?;
        }
        if self.file.kind == "strd" {
            self.strd_rules(&mut add)?;
        }
        if self.file.kind == "srs" {
            self.srs_rules(&mut add)?;
        }
        if self.file.kind == "interface-spec" {
            self.interface_rules(&mut add)?;
        }
        Ok(out)
    }

    /// The rules of a Project Charter: the client has a decision maker, out of scope is not empty, each
    /// deliverable has a criterion that someone can check, and IDs resolve.
    fn charter_rules(&self, add: &mut impl FnMut(&'static str, &Section, Option<&Block>, &str, Option<&'static str>, String)) -> Result<()> {
        let first = |num: &str| self.first_block(num);
        let ids_of = |num: &str| self.row_ids(num);
        let refs = id_refs;
        if let Some((s, b)) = first("2")? {
            let rows = table(&b.content);
            let client = rows.iter().any(|r| r.get("party").is_some_and(|p| p.to_lowercase().contains("client")) && r.get("decision maker").is_some_and(|d| d.to_lowercase().starts_with('y')));
            if !rows.is_empty() && !client {
                add("error", &s, Some(&b), "decider", None, "No decision maker of the client".into());
            }
        }
        if let Some((s, b)) = first("5.2")?
            && table(&b.content).is_empty()
        {
            add("error", &s, Some(&b), "out", None, "Out of scope is empty".into());
        }
        let (goals, scope) = (ids_of("3"), ids_of("5.1"));
        if let Some((s, b)) = first("6")? {
            for r in table(&b.content) {
                let id = r.get("id").cloned().unwrap_or_default();
                let crit = r.get("acceptance criterion").map(|c| c.trim().trim_end_matches('.').to_lowercase()).unwrap_or_default();
                if crit.is_empty() {
                    add("error", &s, Some(&b), &format!("criterion-{id}"), None, format!("{id} has no acceptance criterion"));
                } else if ["delivered", "done", "complete", "completed", "finished"].contains(&crit.as_str()) {
                    add("warning", &s, Some(&b), &format!("criterion-{id}"), None, format!("{id}: say how to check it, not only that it is {crit}"));
                }
                for (col, known) in [("goal", &goals), ("scope", &scope)] {
                    for x in refs(r.get(col).map_or("", String::as_str)).into_iter().filter(|x| !known.contains(x)) {
                        add("error", &s, Some(&b), &format!("ref-{id}-{x}"), None, format!("{id} names {x}, which does not exist"));
                    }
                }
            }
        }
        let deliverables = ids_of("6");
        if let Some((s, b)) = first("7")? {
            for r in table(&b.content) {
                let id = r.get("id").cloned().unwrap_or_default();
                for x in refs(r.get("deliverables").map_or("", String::as_str)).into_iter().filter(|x| !deliverables.contains(x)) {
                    add("error", &s, Some(&b), &format!("ref-{id}-{x}"), None, format!("{id} names {x}, which does not exist"));
                }
            }
        }
        if let Some((s, b)) = first("4.2")? {
            let rows = table(&b.content);
            if !rows.is_empty() && rows.iter().all(|r| r.get("kind").is_some_and(|k| k.to_lowercase().contains("code") && !k.to_lowercase().contains("no-code") && !k.to_lowercase().contains("low-code"))) {
                add("warning", &s, Some(&b), "minimal", None, "Every option is custom code. Consider one with less code.".into());
            }
        }
        // Rows that go into the agreement stand alone.
        for num in ["2", "5.1", "5.2", "6", "7", "9"] {
            if let Some((s, b)) = first(num)? {
                let low = b.content.to_lowercase();
                if let Some(w) = ["tbd", "maybe", "i think", "see section"].iter().find(|w| low.contains(*w)) {
                    add("warning", &s, Some(&b), "paste", None, format!("This goes into the agreement: remove \"{w}\""));
                }
            }
        }
        self.unique_ids(add)
    }

    /// Each ID of a row is used once in the document.
    fn unique_ids(&self, add: &mut impl FnMut(&'static str, &Section, Option<&Block>, &str, Option<&'static str>, String)) -> Result<()> {
        let mut seen = HashSet::new();
        for s in &self.file.sections {
            for b in self.blocks(s)? {
                for (id, _) in id_rows(&b.content) {
                    if !seen.insert(id.clone()) {
                        add("error", s, Some(&b), &format!("dup-{id}"), None, format!("Another row has the ID {id}"));
                    }
                }
            }
        }
        Ok(())
    }

    /// The first block of a section, with the section. None when the document has no such section.
    fn first_block(&self, num: &str) -> Result<Option<(Section, Block)>> {
        let Ok(s) = self.section(num) else { return Ok(None) };
        let s = s.clone();
        Ok(self.blocks(&s)?.into_iter().next().map(|b| (s, b)))
    }

    /// The IDs of the table rows in a section.
    fn row_ids(&self, num: &str) -> Vec<String> {
        self.section_text(num).map(|t| id_rows(&t).into_iter().map(|r| r.0).collect()).unwrap_or_default()
    }

    /// The rules of a Software Requirements Specification: each requirement in Section 3 says shall, has a
    /// priority and a verification method, and IDs are unique.
    fn srs_rules(&self, add: &mut impl FnMut(&'static str, &Section, Option<&Block>, &str, Option<&'static str>, String)) -> Result<()> {
        for s in self.file.sections.iter().filter(|s| s.num.starts_with("3.")) {
            for b in self.blocks(s)? {
                for r in table(&b.content) {
                    let id = r.get("id").cloned().unwrap_or_default();
                    let cell = |c: &str| r.get(c).map_or(String::new(), |v| v.trim().to_lowercase());
                    if id.is_empty() {
                        continue;
                    }
                    if !cell("requirement").split(|c: char| !c.is_alphabetic()).any(|w| w == "shall") {
                        add("warning", s, Some(&b), &format!("shall-{id}"), None, format!("{id}: write the requirement with shall"));
                    }
                    if !["essential", "conditional", "optional"].contains(&cell("priority").as_str()) {
                        add("warning", s, Some(&b), &format!("priority-{id}"), None, format!("{id}: give a priority: essential, conditional or optional"));
                    }
                    if !["inspection", "analysis", "demonstration", "test"].contains(&cell("verification").as_str()) {
                        add("warning", s, Some(&b), &format!("verify-{id}"), None, format!("{id}: say how it is verified: inspection, analysis, demonstration or test"));
                    }
                }
            }
        }
        self.unique_ids(add)
    }

    /// The rules of an Interface Specification: each interface in the inventory has its own subsection in
    /// Section 4, and IDs are unique.
    fn interface_rules(&self, add: &mut impl FnMut(&'static str, &Section, Option<&Block>, &str, Option<&'static str>, String)) -> Result<()> {
        let titles: Vec<String> = self.file.sections.iter().filter(|s| s.num.starts_with("4.")).map(|s| s.title.to_lowercase()).collect();
        if let Some((s, b)) = self.first_block("3")? {
            for r in table(&b.content) {
                let name = r.get("interface").map_or("", |v| v.trim());
                if !name.is_empty() && !titles.iter().any(|t| t.contains(&name.to_lowercase())) {
                    add("warning", &s, Some(&b), &format!("section-{name}"), None, format!("{name} has no subsection in Section 4"));
                }
            }
        }
        self.unique_ids(add)
    }

    /// The rules of a Stakeholder Requirements Document: each user requirement names a stakeholder that
    /// exists and has a priority, and IDs are unique. How many stakeholders there are is the user's choice:
    /// nothing checks the count.
    fn strd_rules(&self, add: &mut impl FnMut(&'static str, &Section, Option<&Block>, &str, Option<&'static str>, String)) -> Result<()> {
        let stakeholders = self.row_ids("2");
        if let Some((s, b)) = self.first_block("5")? {
            for r in table(&b.content) {
                let id = r.get("id").cloned().unwrap_or_default();
                let cell = |c: &str| r.get(c).map_or("", String::as_str);
                if cell("stakeholder").trim().is_empty() {
                    add("error", &s, Some(&b), &format!("owner-{id}"), None, format!("{id} has no stakeholder"));
                }
                if !["must", "should", "could", "won't", "wont"].contains(&cell("priority").trim().to_lowercase().as_str()) {
                    add("warning", &s, Some(&b), &format!("priority-{id}"), None, format!("{id}: give a priority: Must, Should, Could or Won't"));
                }
                for x in id_refs(cell("stakeholder")).into_iter().filter(|x| !stakeholders.contains(x)) {
                    add("error", &s, Some(&b), &format!("ref-{id}-{x}"), None, format!("{id} names {x}, which does not exist"));
                }
            }
        }
        self.unique_ids(add)
    }

    /// The rules of a Business Requirements Document: out of scope is not empty, each business requirement
    /// names a stakeholder and a goal that exist and has a priority, each goal has a requirement and a
    /// measure, and IDs are unique.
    fn brd_rules(&self, add: &mut impl FnMut(&'static str, &Section, Option<&Block>, &str, Option<&'static str>, String)) -> Result<()> {
        let first = |num: &str| self.first_block(num);
        let ids_of = |num: &str| self.row_ids(num);
        let refs = id_refs;
        if let Some((s, b)) = first("1.2")? {
            let rows = table(&b.content);
            if !rows.is_empty() && !rows.iter().any(|r| r.get("in or out").is_some_and(|v| v.trim().eq_ignore_ascii_case("out"))) {
                add("error", &s, Some(&b), "out", None, "The scope has no Out item".into());
            }
        }
        let (stakeholders, goals) = (ids_of("2"), ids_of("3.2"));
        if let Some((s, b)) = first("3.2")? {
            for r in table(&b.content) {
                let id = r.get("id").cloned().unwrap_or_default();
                if r.get("measure").is_none_or(|m| m.trim().is_empty()) {
                    add("warning", &s, Some(&b), &format!("measure-{id}"), None, format!("{id} has no measure: say how to check it"));
                }
            }
        }
        let mut met = HashSet::new();
        if let Some((s, b)) = first("4.2")? {
            for r in table(&b.content) {
                let id = r.get("id").cloned().unwrap_or_default();
                let cell = |c: &str| r.get(c).map_or("", String::as_str);
                if cell("stakeholder").trim().is_empty() {
                    add("error", &s, Some(&b), &format!("owner-{id}"), None, format!("{id} has no stakeholder"));
                }
                if cell("goal").trim().is_empty() {
                    add("warning", &s, Some(&b), &format!("goal-{id}"), None, format!("{id} serves no goal"));
                }
                if !["must", "should", "could", "won't", "wont"].contains(&cell("priority").trim().to_lowercase().as_str()) {
                    add("warning", &s, Some(&b), &format!("priority-{id}"), None, format!("{id}: give a priority: Must, Should, Could or Won't"));
                }
                for (col, known) in [("stakeholder", &stakeholders), ("goal", &goals)] {
                    for x in refs(cell(col)) {
                        if known.contains(&x) { met.insert(x); } else {
                            add("error", &s, Some(&b), &format!("ref-{id}-{x}"), None, format!("{id} names {x}, which does not exist"));
                        }
                    }
                }
            }
            if !table(&b.content).is_empty() {
                for g in goals.iter().filter(|g| !met.contains(*g)) {
                    add("warning", &s, Some(&b), &format!("unmet-{g}"), None, format!("No business requirement serves {g}"));
                }
            }
        }
        self.unique_ids(add)
    }

    /// The issue as one line of text.
    pub fn issue_line(&self, i: &Issue) -> String {
        let s = self.section(&i.section).map(|s| format!("Section {} {}", s.num, s.title)).unwrap_or_default();
        let b = i.block.as_deref().map(|b| format!(" ({b})")).unwrap_or_default();
        let f = i.field.map(|f| format!("{f}: ")).unwrap_or_default();
        format!("{}: {s}{b}: {f}{}", i.level, i.text)
    }

    pub fn blocks(&self, s: &Section) -> Result<Vec<Block>> {
        s.blocks.iter().map(|id| self.block(id)).collect()
    }

    pub fn section_text(&self, id: &str) -> Result<String> {
        Ok(self.blocks(self.section(id)?)?.into_iter().map(|b| b.content).collect())
    }
}

/// The text under the heading `key`, up to the next heading of its level, or the value of the row `key`
/// in a key-value table. A long field of a test case is a heading: a table cell cannot hold a list.
pub fn field(md: &str, key: &str) -> String {
    if let Some(text) = under_heading(md, key) {
        return text;
    }
    let v = md.lines().find_map(|l| key_value(l, key)).unwrap_or("").replace("\\|", "|");
    // A value that is code as a whole, for example an ID.
    match v.strip_prefix('`').and_then(|x| x.strip_suffix('`')) {
        Some(x) if !x.contains('`') => x.to_string(),
        _ => v,
    }
}

fn under_heading(md: &str, key: &str) -> Option<String> {
    let mut found: Option<(usize, Vec<&str>)> = None;
    let mut fence = false;
    for l in md.lines() {
        if l.trim_start().starts_with("```") {
            fence = !fence;
        }
        let level = l.chars().take_while(|c| *c == '#').count();
        let title = l[level..].trim();
        let heading = !fence && (1..=6).contains(&level) && l[level..].starts_with(' ');
        match &mut found {
            Some((own, _)) if heading && level <= *own => break,
            Some((_, text)) => text.push(l),
            None if heading && title == key => found = Some((level, vec![])),
            None => {}
        }
    }
    found.map(|(_, text)| text.join("\n").trim().to_string())
}

/// Priorities of a test case.
pub const PRIORITIES: &[&str] = &["No priority", "Urgent", "High", "Medium", "Low"];

/// Statuses of a test case that every document has. A document can use others.
pub const STATUSES: &[&str] = &["Todo", "Passed", "Failed", "Blocked"];

/// Words of a Markdown text: letters, digits and hyphens.
pub fn words(md: &str) -> Vec<&str> {
    md.split(|c: char| !c.is_ascii_alphanumeric() && c != '-').filter(|w| !w.is_empty()).collect()
}

pub fn is_case_id(w: &str) -> bool {
    w.strip_prefix("TC-").is_some_and(|n| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit()))
}

/// First cell of each row of the Markdown tables in `md`, without the header rows.
/// An ID such as COND-001 or G-01: capitals and digits, a dash, then digits.
/// The IDs named in a table cell, such as "SH-01, SH-03".
fn id_refs(cell: &str) -> Vec<String> {
    cell.split(|c: char| !c.is_ascii_alphanumeric() && c != '-').filter(|w| is_id(w)).map(String::from).collect()
}

pub fn is_id(c: &str) -> bool {
    c.split_once('-').is_some_and(|(a, n)| {
        a.starts_with(|x: char| x.is_ascii_uppercase()) && a.chars().all(|x| x.is_ascii_uppercase() || x.is_ascii_digit()) && !n.is_empty() && n.chars().all(|x| x.is_ascii_digit())
    })
}

/// The body rows of the first table in `md`, each as its cells by lowercase column name.
pub fn table(md: &str) -> Vec<HashMap<String, String>> {
    let lines: Vec<&str> = md.lines().map(str::trim).skip_while(|l| !l.starts_with('|')).take_while(|l| l.starts_with('|')).collect();
    let cells = |l: &str| -> Vec<String> { l.trim_matches('|').split('|').map(|c| c.trim().trim_matches('`').to_string()).collect() };
    let Some(head) = lines.first().map(|l| cells(l)) else { return vec![] };
    lines.iter().skip(2).map(|l| head.iter().map(|h| h.to_lowercase()).zip(cells(l)).collect()).filter(|r: &HashMap<String, String>| r.values().any(|v| !v.is_empty())).collect()
}

/// Rows of the tables in `md` that start with an ID such as COND-001: (ID, the text of the last cell).
pub fn id_rows(md: &str) -> Vec<(String, String)> {
    md.lines()
        .filter_map(|l| {
            let cells: Vec<&str> = l.trim().strip_prefix('|')?.strip_suffix('|')?.split('|').map(|c| c.trim().trim_matches('`')).collect();
            (cells.len() > 1 && is_id(cells[0])).then(|| (cells[0].to_string(), cells[cells.len() - 1].to_string()))
        })
        .collect()
}

/// The mention of a row ID: a link that the app follows to its row.
pub fn id_mention(id: &str) -> String {
    format!("[{id}](#id:{id})")
}

pub fn first_column(md: &str) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    let mut body = false;
    for l in md.lines() {
        let Some(r) = l.trim().strip_prefix('|') else {
            body = false;
            continue;
        };
        let cell = r.split('|').next().unwrap_or("").trim();
        if cell.len() >= 3 && cell.chars().all(|c| c == '-' || c == ':') {
            body = true;
        } else if body {
            out.push(cell.trim_matches('`').to_string());
        }
    }
    out
}

pub fn check_render_type(t: &str) -> Result<()> {
    if RENDER_TYPES.contains(&t) {
        Ok(())
    } else {
        bail!(
            "Render type {t} is not valid. Use one of: {}.",
            RENDER_TYPES.join(", ")
        )
    }
}

/// Byte index of a UTF-16 offset, as the browser counts selection offsets.
pub fn utf16_to_byte(s: &str, n: usize) -> usize {
    let mut units = 0;
    for (i, c) in s.char_indices() {
        if units >= n {
            return i;
        }
        units += c.len_utf16();
    }
    s.len()
}

/// Wraps a range (UTF-16 offsets) in `==` highlight marks.
pub fn highlight(content: &str, start: usize, end: usize) -> String {
    let (a, b) = (
        utf16_to_byte(content, start.min(end)),
        utf16_to_byte(content, start.max(end)),
    );
    format!("{}=={}=={}", &content[..a], &content[a..b], &content[b..])
}

/// GFM table. The first row is the header.
pub fn md_table(rows: &[Vec<String>]) -> String {
    let esc = |c: &String| c.replace('|', "\\|").replace('\n', " ");
    let mut out = String::new();
    for (i, r) in rows.iter().enumerate() {
        out += &format!(
            "| {} |\n",
            r.iter().map(esc).collect::<Vec<_>>().join(" | ")
        );
        if i == 0 {
            out += &format!("|{}\n", " --- |".repeat(r.len()));
        }
    }
    out
}

pub fn kv_table(meta: &[(String, String)]) -> String {
    let mut rows = vec![vec!["Key".to_string(), "Value".to_string()]];
    rows.extend(meta.iter().map(|(k, v)| vec![k.clone(), v.clone()]));
    md_table(&rows)
}

/// The value of `key` in a row of a key-value table. Editors may pad the cells.
pub fn key_value<'a>(line: &'a str, key: &str) -> Option<&'a str> {
    let row = line.trim().strip_prefix('|')?.strip_suffix('|')?;
    let (k, v) = row.split_once('|')?;
    (k.trim() == key).then_some(v.trim())
}

/// Writes to a temp file, then renames it over the target.
pub fn atomic_write(path: &Path, s: &str) -> Result<()> {
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, s)?;
    fs::rename(&tmp, path)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp_doc(name: &str) -> Doc {
        let root =
            std::env::temp_dir().join(format!("archeture-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        Doc::create(&root, "sad", "", &[], &[("Project".into(), "demo".into())]).unwrap()
    }

    /// Phase 1 gate: the outline round-trips to Markdown.
    #[test]
    fn outline_round_trips_to_markdown() {
        let mut doc = tmp_doc("md");
        let id = doc.section("1.1").unwrap().blocks[0].clone();
        doc.write(&id, Some(1), "user", |b| {
            b.content = "Explains the system.".into();
            Ok(())
        })
        .unwrap();
        doc.create_section("4", "Deployment view", "diagram")
            .unwrap();
        let doc = Doc::open(doc.project_root(), None).unwrap();
        let md = doc.export_md().unwrap();
        let heads: Vec<String> = md
            .lines()
            .skip(1)
            .filter(|l| l.starts_with("##"))
            .map(|l| l.trim_start_matches('#').trim().to_string())
            .collect();
        let want: Vec<String> = doc
            .file
            .sections
            .iter()
            .map(|s| {
                if s.num.is_empty() {
                    s.title.clone()
                } else {
                    format!("{} {}", s.num, s.title)
                }
            })
            .collect();
        assert_eq!(heads, want);
        assert!(want.contains(&"4.10 Deployment view".to_string()));
        assert!(md.contains(&format!("<!-- {id} -->\nExplains the system.")));
        assert!(md.contains("| Project | demo |"));
        let mut d2 = Doc::open(doc.project_root(), None).unwrap();
        let gone = d2.block(&id).unwrap();
        let sec = d2.section(&gone.section).unwrap().blocks.clone();
        d2.delete(&id).unwrap();
        assert!(d2.block(&id).is_err());
        let next = sec.iter().skip_while(|x| **x != id).nth(1).cloned();
        let back = d2.restore(gone.clone(), next.as_deref()).unwrap();
        assert_eq!(back.content, gone.content);
        assert_eq!(d2.section(&gone.section).unwrap().blocks, sec);
        assert!(d2.restore(gone.clone(), None).is_err());
        assert!(d2.restore(Block { id: "../x".into(), ..gone }, None).is_err());
        assert_eq!(key_value("| Project     | demo   |", "Project"), Some("demo"));
        assert_eq!(key_value("| Key | Value |", "Project"), None);
    }

    #[test]
    fn highlight_counts_utf16() {
        assert_eq!(highlight("a😀bc", 3, 4), "a😀==b==c");
    }

    #[test]
    fn stale_rev_is_refused() {
        let doc = tmp_doc("rev");
        let id = doc.section("1.2").unwrap().blocks[0].clone();
        doc.write(&id, Some(1), "user", |b| {
            b.content = "a".into();
            Ok(())
        })
        .unwrap();
        let err = doc
            .write(&id, Some(1), "agent", |b| {
                b.content = "b".into();
                Ok(())
            })
            .unwrap_err();
        assert!(err.to_string().contains("Current content:\na"));
    }

    /// Writes the document as the files of v0.6 and before into `dir`, and removes docs.db.
    fn to_files(doc: &Doc, dir: &Path) {
        fs::create_dir_all(dir.join("blocks")).unwrap();
        fs::write(dir.join("doc.json"), serde_json::to_string_pretty(&doc.file).unwrap()).unwrap();
        for s in &doc.file.sections {
            for id in &s.blocks {
                fs::write(dir.join("blocks").join(format!("{id}.md")), doc.block_raw(id).unwrap().unwrap()).unwrap();
            }
        }
        fs::remove_file(doc.root.join(DB)).unwrap();
    }

    #[test]
    fn single_document_of_v02_moves_to_docs() {
        let doc = tmp_doc("migrate");
        let root = doc.root.clone();
        to_files(&doc, &root);
        let d = Doc::open(doc.project_root(), None).unwrap();
        assert_eq!((d.id.as_str(), d.title()), ("sad", "Software Architecture Document"));
        assert!(d.block(&d.section("1.1").unwrap().blocks[0]).is_ok());
        assert!(!root.join("doc.json").exists());
    }

    #[test]
    fn files_of_v06_move_into_the_db() {
        let mut doc = tmp_doc("import");
        let root = doc.root.clone();
        let id = doc.section("1.1").unwrap().blocks[0].clone();
        doc.write(&id, None, "user", |b| { b.content = "Kept text.".into(); Ok(()) }).unwrap();
        doc.rename("Kept title").unwrap();
        to_files(&doc, &root.join("docs").join(&doc.id));
        fs::write(root.join("docs/notes.txt"), "not a document").unwrap();
        fs::create_dir_all(root.join("graph")).unwrap();
        fs::write(root.join("graph/graph.json"), "{}").unwrap();
        let d = Doc::open(doc.project_root(), None).unwrap();
        assert_eq!(d.title(), "Kept title");
        assert_eq!(d.block(&id).unwrap().content, "Kept text.");
        assert!(!root.join(format!("docs/{}", d.id)).exists());
        assert!(root.join("docs/notes.txt").exists(), "files that are not documents stay");
        assert!(!root.join("graph").exists());
        assert!(d.graph_path().exists());
        let _ = fs::remove_dir_all(graph_dir(d.project_root()).parent().unwrap());
    }

    #[test]
    fn documents_have_their_own_titles() {
        let doc = tmp_doc("titles");
        let p = doc.project_root().to_path_buf();
        assert!(Doc::create(&p, "sad", "", &[], &[]).is_err());
        assert!(Doc::create(&p, "nope", "", &[], &[]).is_err());
        let mut web = Doc::create(&p, "sad", "Web app: architecture", &[], &[]).unwrap();
        assert_eq!(web.id, "web-app-architecture");
        assert!(web.rename(" software architecture DOCUMENT ").is_err());
        web.rename("Front end").unwrap();
        let web = Doc::open(&p, Some("web-app-architecture")).unwrap();
        assert_eq!(web.title(), "Front end");
        assert_eq!(web.copy().unwrap().title(), "Front end copy");
        assert_eq!(web.copy().unwrap().title(), "Front end copy 2");
        assert!(Doc::open(&p, None).is_err());
        assert!(Doc::open(&p, Some("../x")).is_err());
        assert!(Doc::create(&p, "test-spec", "", &["nope".into()], &[]).is_err());
    }

    #[test]
    fn table_reads_rows_by_column() {
        let t = table("Intro\n\n| ID | Decision maker |\n| --- | --- |\n| `SH-01` | Yes |\n|  |  |\n");
        assert_eq!(t.len(), 1);
        assert_eq!(t[0]["id"], "SH-01");
        assert_eq!(t[0]["decision maker"], "Yes");
        assert!(is_id("G-01") && !is_id("g-01") && !is_id("G-"));
    }

    #[test]
    fn test_spec_rules() {
        let doc = tmp_doc("cases");
        let mut t = Doc::create(doc.project_root(), "test-spec", "", &[doc.id.clone()], &[]).unwrap();
        let put = |t: &Doc, id: &str, md: &str| {
            t.write(id, None, "user", |b| {
                b.content = md.into();
                Ok(())
            })
            .unwrap();
        };
        let first = |t: &Doc, s: &str| t.section(s).unwrap().blocks[0].clone();
        put(&t, &first(&t, "4"), "| ID | Feature | Condition |\n| --- | --- | --- |\n| COND-001 | a | b |\n| COND-002 | a | c |\n");
        put(&t, &first(&t, "5"), "| Key | Value |\n| --- | --- |\n| ID | `TC-001` |\n| Objective | It works. |\n| Condition | [COND-001](#id:COND-001) |\n| Priority | High |\n| Traces to | [4.2](#sad/s4.2) |\n| Expected result |  |\n\n#### Status\n\nTodo\n");
        put(&t, &first(&t, "6"), "| ID | Cases |\n| --- | --- |\n| TP-001 | TC-001, TC-009 |\n");
        let keys = |t: &Doc| -> Vec<String> {
            let v = t.validate(&HashSet::new()).unwrap();
            v.iter().filter(|i| i.block.is_some() && !i.ignored).map(|i| i.key.split(':').nth(1).unwrap().to_string()).collect()
        };
        assert_eq!(keys(&t), ["expected", "location", "case-COND-002", "procedure-TC-009"]);
        let case = t.block(&first(&t, "5")).unwrap().content;
        let rich = format!("{}\n#### Inputs\n\n```sh\n# Expected result\nls\n```\n\n#### Expected result\n\n1. It lists.\n2. It ends.\n\n#### Notes\n\nx\n", case.replace("| Expected result |  |\n", ""));
        assert_eq!(field(&rich, "Expected result"), "1. It lists.\n2. It ends.");
        assert!(field(&rich, "Inputs").ends_with("ls\n```"));
        assert_eq!(field(&rich, "ID"), "TC-001");
        put(&t, &first(&t, "5"), &case.replace("Todo", "* [ ] Passed"));
        assert!(keys(&t).contains(&"status".to_string()));
        put(&t, &first(&t, "5"), &case.replace("Todo", "Waits for data").replace("| High |", "| P1 |"));
        assert!(!keys(&t).contains(&"status".to_string()) && keys(&t).contains(&"priority".to_string()));
        put(&t, &first(&t, "5"), &case.replace("(#id:COND-001)", "(#id:COND-404)"));
        assert!(keys(&t).contains(&"condition".to_string()));
        assert_eq!(id_rows("| ID | A |\n| --- | --- |\n| `COND-002` | x | It works |\n| TC-1a | y |\n"), [("COND-002".to_string(), "It works".to_string())]);
        put(&t, &first(&t, "5"), &case);
        t.ignore(&format!("{}:expected", first(&t, "5")), true).unwrap();
        assert_eq!(keys(&t), ["location", "case-COND-002", "procedure-TC-009"]);
        assert!(t.export_md().is_ok());
    }

    /// A block of 1.1 with text and cites, and prints that `now` gives.
    fn cited(name: &str, cites: &[&str]) -> (Doc, String) {
        let doc = tmp_doc(name);
        let id = doc.section("1.1").unwrap().blocks[0].clone();
        doc.write(&id, None, "agent", |b| {
            b.content = "`Doc::write` refuses a write with an old rev.".into();
            b.cites = cites.iter().map(|c| c.to_string()).collect();
            Ok(())
        })
        .unwrap();
        (doc, id)
    }
    fn ids(v: &[&str]) -> HashSet<String> {
        v.iter().map(|s| s.to_string()).collect()
    }
    fn warnings(doc: &Doc, graph: &HashSet<String>, now: &dyn Fn(&str) -> Option<String>) -> Vec<(String, String)> {
        doc.validate_with(graph, now).unwrap().into_iter().filter(|i| !i.ignored && i.key.contains(":cite-")).map(|i| (i.key.split(':').nth(1).unwrap().into(), i.text)).collect()
    }

    #[test]
    fn symlink_happy_path_check_change_still_true() {
        let (doc, id) = cited("sym-happy", &["write"]);
        let graph = ids(&["write"]);
        let v1 = |_: &str| Some("aaaaaaaaaaaaaaaa write() src/doc.rs".to_string());
        // The first check keeps the print and changes no text or rev.
        let rev = doc.block(&id).unwrap().rev;
        assert_eq!(doc.seed_prints(&v1).unwrap(), 1);
        assert_eq!(doc.seed_prints(&v1).unwrap(), 0, "only once");
        let b = doc.block(&id).unwrap();
        assert_eq!((b.rev, b.prints["write"].as_str()), (rev, "aaaaaaaaaaaaaaaa write() src/doc.rs"));
        assert!(warnings(&doc, &graph, &v1).is_empty());
        // Same name, other code: a warning that names the code.
        let v2 = |_: &str| Some("bbbbbbbbbbbbbbbb write() src/doc.rs".to_string());
        let w = warnings(&doc, &graph, &v2);
        assert_eq!(w.len(), 1);
        assert_eq!(w[0].0, "cite-write@bbbbbbbb");
        assert_eq!(w[0].1, "The code changed: `write()` in `src/doc.rs` is different from when this text was checked. Check that the text still says what the code does.");
        // Seeding does not take the new code as checked.
        assert_eq!(doc.seed_prints(&v2).unwrap(), 0);
        assert_eq!(warnings(&doc, &graph, &v2).len(), 1);
        // Still true: the warning goes, and the text is unchanged.
        doc.keep_cite(&id, "write", v2("write")).unwrap();
        assert!(warnings(&doc, &graph, &v2).is_empty());
        assert_eq!(doc.block(&id).unwrap().content, b.content);
    }

    #[test]
    fn symlink_detach_stops_checks_for_good() {
        let (doc, id) = cited("sym-detach", &["write", "keep"]);
        let graph = ids(&["write", "keep"]);
        doc.seed_prints(&|c| Some(format!("1111111111111111 {c}() src/a.rs"))).unwrap();
        let changed = |c: &str| Some(format!("2222222222222222 {c}() src/a.rs"));
        assert_eq!(warnings(&doc, &graph, &changed).len(), 2);
        doc.keep_cite(&id, "write", None).unwrap();
        let b = doc.block(&id).unwrap();
        assert_eq!(b.cites, ["keep"]);
        assert!(!b.prints.contains_key("write"), "the print goes with the cite");
        assert_eq!(warnings(&doc, &graph, &changed).iter().map(|w| w.0.as_str()).collect::<Vec<_>>(), ["cite-keep@22222222"]);
        // Even when the code is gone later, the detached text says nothing.
        assert_eq!(warnings(&doc, &ids(&["keep"]), &changed).len(), 1);
        assert!(doc.keep_cite(&id, "write", None).unwrap_err().to_string().contains("does not cite write"));
    }

    #[test]
    fn symlink_sad_paths() {
        let (mut doc, id) = cited("sym-sad", &["start_run"]);
        doc.seed_prints(&|_| Some("1111111111111111 start_run() src/app.rs".into())).unwrap();
        // Renamed or deleted: gone, with a name a person knows.
        let w = warnings(&doc, &ids(&[]), &|_| None);
        assert_eq!(w, [("cite-start_run".to_string(), "The code changed: `start_run()` in `src/app.rs` is not there any more. Update the text, link it to the code that took its place, or detach it if the text is not about that code.".to_string())]);
        // Ignoring one change does not hide the next one.
        let v2 = |_: &str| Some("2222222222222222 start_run() src/app.rs".to_string());
        let v3 = |_: &str| Some("3333333333333333 start_run() src/app.rs".to_string());
        let g = ids(&["start_run"]);
        doc.ignore(&format!("{id}:cite-start_run@22222222"), true).unwrap();
        assert!(warnings(&doc, &g, &v2).is_empty());
        assert_eq!(warnings(&doc, &g, &v3).len(), 1);
        // The code can no longer be read (no print now): only the graph check, no false alarm.
        assert!(warnings(&doc, &g, &|_| None).is_empty());
        // A block written before prints existed: no print, so no change can show until it has one.
        let (old, oid) = cited("sym-old", &["x"]);
        assert!(warnings(&old, &ids(&["x"]), &v2).is_empty());
        assert!(old.block(&oid).unwrap().prints.is_empty());
        // A print without name and file still gives a warning, with the cite ID.
        old.keep_cite(&oid, "x", Some("ffff".into())).unwrap();
        assert!(warnings(&old, &ids(&["x"]), &v2)[0].1.starts_with("The code changed: `x` is different"));
    }

    #[test]
    fn symlink_prints_follow_the_cites_and_round_trip() {
        let (doc, id) = cited("sym-store", &["a", "b"]);
        doc.seed_prints(&|c| Some(format!("1234567890abcdef {c}() src/x y.rs"))).unwrap();
        // Text without cites, such as a business statement, is never checked.
        let plain = doc.section("1.2").unwrap().blocks[0].clone();
        doc.write(&plain, None, "user", |b| { b.content = "The client wants invoices paid in 2 days.".into(); Ok(()) }).unwrap();
        assert_eq!(doc.seed_prints(&|_| Some("x".into())).unwrap(), 0);
        // Front matter keeps the prints, and a file name with a space.
        let raw = doc.block_raw(&id).unwrap().unwrap();
        assert!(raw.contains("[prints]"), "{raw}");
        let b = doc.block(&id).unwrap();
        assert_eq!(cite_name(&b, "a"), "`a()` in `src/x y.rs`");
        // A writer that drops a cite drops its print.
        doc.write(&id, None, "agent", |b| { b.cites.retain(|c| c == "b"); Ok(()) }).unwrap();
        assert_eq!(doc.block(&id).unwrap().prints.keys().collect::<Vec<_>>(), ["b"]);
        // A block without prints writes no [prints] table.
        assert!(!doc.block_raw(&plain).unwrap().unwrap().contains("prints"));
    }


    #[test]
    fn symlink_hints_after_text_edits() {
        let (mut doc, id) = cited("sym-hint", &["write"]);
        let graph = ids(&["write"]);
        let v1 = |_: &str| Some("aaaaaaaaaaaaaaaa write() src/doc.rs".to_string());
        doc.seed_prints(&v1).unwrap();
        let hints = |doc: &Doc| -> Vec<(String, String)> {
            doc.validate_with(&graph, &v1).unwrap().into_iter().filter(|i| i.level == "hint" && !i.ignored).map(|i| (i.key.split(':').nth(1).unwrap().into(), i.text)).collect()
        };
        let put = |doc: &Doc, t: &str| doc.write(&id, None, "user", |b| { b.content = t.into(); Ok(()) }).unwrap();
        assert!(hints(&doc).is_empty());
        // Case, spacing and punctuation are not a change.
        put(&doc, "`Doc::write`  refuses a write, with an old REV");
        assert!(hints(&doc).is_empty());
        // A changed claim: a hint, never a warning.
        put(&doc, "`Doc::write` accepts every write.");
        let h = hints(&doc);
        assert_eq!(h.len(), 1);
        assert_eq!(h[0].1, "Edited since it was checked against `write()` in `src/doc.rs`. Does it still say what the code does?");
        assert!(doc.validate_with(&graph, &v1).unwrap().iter().filter(|i| i.block.as_deref() == Some(&id)).all(|i| i.level == "hint"));
        // Dismissed: it stays away while the writer goes on editing.
        doc.ignore(&format!("{id}:{}", h[0].0), true).unwrap();
        put(&doc, "`Doc::write` accepts every write, always.");
        assert!(hints(&doc).is_empty());
        // Still true records the text; the next edit hints again.
        doc.keep_text(&id, &v1).unwrap();
        put(&doc, "Writes are accepted.");
        assert_eq!(hints(&doc)[0].1, "This text no longer names `write()` in `src/doc.rs`, which it links to. Detach the link if it is not about that code.");
        // The code changed too: the warning says it, and no hint repeats it.
        let v2 = |_: &str| Some("bbbbbbbbbbbbbbbb write() src/doc.rs".to_string());
        let all = doc.validate_with(&graph, &v2).unwrap();
        assert_eq!(all.iter().filter(|i| !i.ignored && i.block.as_deref() == Some(&id)).map(|i| i.level).collect::<Vec<_>>(), ["warning"]);
        // Detach the last link: no more checks, no hint.
        doc.keep_cite(&id, "write", None).unwrap();
        assert!(doc.block(&id).unwrap().checked.is_none());
        put(&doc, "Anything at all.");
        assert!(hints(&doc).is_empty());
    }


    #[test]
    fn symlink_generated_blocks_get_one_warning() {
        let (doc, id) = cited("sym-gen", &["doc", "block", "dfd"]);
        doc.write(&id, None, "generated:generate_diagram", |b| { b.render_as = "diagram".into(); b.generator = Some("generate_diagram:class:".into()); Ok(()) }).unwrap();
        doc.seed_prints(&|c| Some(format!("1111111111111111 {c} src/x.rs"))).unwrap();
        let now = |c: &str| Some(format!("{} {c} src/x.rs", if c == "dfd" { "1111111111111111" } else { "2222222222222222" }));
        let w: Vec<_> = doc.validate_with(&ids(&["doc", "block", "dfd"]), &now).unwrap().into_iter().filter(|i| i.block.as_deref() == Some(&id)).collect();
        assert_eq!(w.len(), 1);
        assert_eq!(w[0].text, "The code in this diagram changed: `doc`, `block`. Regenerate it from the graph.");
        assert!(w[0].key.contains(":code@"));
    }


    #[test]
    fn hints_name_the_edited_sentences() {
        let old = "**Decision:** Store it. `Doc::write` refuses an old rev, see [doc](code:src/doc.rs:3:1).\n\n1. One thing. Two things.\n";
        let mark = text_mark(old);
        assert!(edited(&mark, old).is_empty());
        assert!(edited(&mark, &old.replace("Store it.", "store  IT!")).is_empty());
        let words = |m: &str, s: &str| edited(m, s).into_iter().map(|(_, w)| w).collect::<Vec<_>>();
        assert_eq!(edited(&mark, &old.replace("refuses an old", "accepts any")), [("`Doc::write` accepts any rev, see [doc].".to_string(), "doc write accepts any rev see doc".to_string())]);
        assert_eq!(words(&mark, &old.replace("Two things.", "Two things. Three things.")), ["three things"]);
        // A definition list entry: the sentence as written, without the colon.
        let dl = "Graph\n: Graph is the graph. It reloads when `graph.json` changes.\n";
        assert_eq!(edited(&text_mark(dl), &dl.replace("graph.json", "graphy.json"))[0].0, "It reloads when `graphy.json` changes.");
        assert!(edited(&mark, &old.replace(" Two things.", "")).is_empty(), "a removed sentence leaves nothing to mark");
        // A mark from before sentences were kept, and a one-sentence text.
        assert!(edited(&text_hash(old), "Other.").is_empty());
        assert_eq!(words(&text_mark("One"), "Two"), ["two"]);
        // Seeding adds the sentences only while the text is the checked one.
        let (doc, id) = cited("sym-mark", &["w"]);
        let set = |m: String| { let mut b = doc.block(&id).unwrap(); b.checked = Some(m); doc.save_block(&b).unwrap() };
        set(text_hash(&doc.block(&id).unwrap().content));
        assert_eq!(doc.seed_prints(&|_| None).unwrap(), 1);
        assert!(doc.block(&id).unwrap().checked.unwrap().contains(' '));
        set(text_hash("Something else."));
        assert_eq!(doc.seed_prints(&|_| None).unwrap(), 0);
    }

}
