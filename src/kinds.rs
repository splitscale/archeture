//! Document kinds. A kind is data: the outline, the standard, and what the agent is told.
//! To add a built-in one, write a file in kinds/ and list it in SOURCES.
//!
//! A project can make its own kinds, and give any kind its own icon and color. Both are rows of the
//! `kinds` table of docs.db, as TOML: a whole kind for a project's own, only `icon` and `color` for a
//! built-in one. So they are committed with the documents.

use anyhow::{Result, bail};
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;
use std::sync::{LazyLock, Mutex};

#[derive(Deserialize, Serialize, Clone)]
pub struct KindSection {
    pub num: String,
    pub title: String,
    /// Render types of its first blocks. Empty means a heading with no block.
    pub blocks: Vec<String>,
    /// Who fills it: "graph" (a generate tool), "agent" or "you".
    pub source: String,
}

/// How to write a kind of document, in plain words, for people who do not write such documents often.
/// A project's own kind may have only the gist.
#[derive(Deserialize, Serialize, Default)]
#[serde(default)]
pub struct Guide {
    /// What it is, as its standard defines it, and when to write it, for lists.
    pub gist: String,
    /// When the document pays off, for example how many stakeholder groups make an StRD worth it.
    #[serde(default)]
    pub best: String,
    /// When you can leave it out.
    #[serde(default)]
    pub skip: String,
    /// Its stage in the life cycle, numbered: "1. Start".
    pub phase: String,
    pub what: String,
    pub when: String,
    pub who: String,
    pub steps: Vec<String>,
    /// How you know it is finished.
    pub done: String,
}

#[derive(Deserialize, Serialize, Default)]
pub struct Kind {
    pub id: String,
    pub tag: String,
    pub name: String,
    pub standard: String,
    pub summary: String,
    /// Shown in the list, but cannot be created yet.
    #[serde(default)]
    pub planned: bool,
    /// The message of "Write with agent".
    #[serde(default)]
    pub write: String,
    /// The start of the agent's system prompt.
    #[serde(default)]
    pub prompt: String,
    #[serde(default)]
    pub sections: Vec<KindSection>,
    #[serde(default)]
    pub guide: Guide,
    /// First content of a section's blocks, by section number.
    #[serde(default)]
    pub init: HashMap<String, String>,
    /// A lucide icon name, such as "briefcase". Empty: the app's icon for the kind.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub icon: String,
    /// A color as #rrggbb. Empty: the text color.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub color: String,
    /// Made by the project, in docs.db. Set when it is read; never stored.
    #[serde(default, skip_deserializing, skip_serializing_if = "is_false")]
    pub custom: bool,
}

fn is_false(b: &bool) -> bool {
    !*b
}

/// The icon and color that a project gives a built-in kind.
#[derive(Deserialize, Serialize, Default)]
#[serde(default)]
struct Look {
    icon: String,
    color: String,
}

/// The kinds in the order of the software life cycle: the project is agreed, the business and its people
/// say what they need, the software is specified, designed and tested. Lists of documents follow this order.
const SOURCES: &[&str] = &[
    include_str!("kinds/charter.toml"),
    include_str!("kinds/brd.toml"),
    include_str!("kinds/strd.toml"),
    include_str!("kinds/srs.toml"),
    include_str!("kinds/sad.toml"),
    include_str!("kinds/sdd.toml"),
    include_str!("kinds/interface-spec.toml"),
    include_str!("kinds/test-spec.toml"),
];

static KINDS: LazyLock<Vec<Kind>> = LazyLock::new(|| {
    SOURCES
        .iter()
        .map(|s| toml::from_str(s).expect("a kind file is not valid"))
        .collect()
});

#[cfg(test)]
pub fn all() -> &'static [Kind] {
    &KINDS
}

/// Where a kind comes in the life cycle: its place in the list. An unknown kind comes last.
pub fn order(id: &str) -> usize {
    KINDS.iter().position(|k| k.id == id).unwrap_or(usize::MAX)
}

/// A built-in kind.
#[cfg(test)]
pub fn get(id: &str) -> Result<&'static Kind> {
    KINDS
        .iter()
        .find(|k| k.id == id)
        .ok_or_else(|| anyhow::anyhow!("Document kind {id} does not exist. Use one of: {}.", ready()))
}

/// A kind that can be created.
#[cfg(test)]
pub fn creatable(id: &str) -> Result<&'static Kind> {
    let k = get(id)?;
    if k.planned {
        bail!("The {} is planned. Use one of: {}.", k.name, ready());
    }
    Ok(k)
}

/// A kind of the project in `root` (`.archeture/`): a built-in one or one of its own.
pub fn get_in(root: &Path, id: &str) -> Result<&'static Kind> {
    if let Some(k) = builtin(id) {
        return Ok(k);
    }
    let text: Option<String> = if root.join(crate::doc::DB).exists() {
        crate::doc::db(root)?.query_row("SELECT toml FROM kinds WHERE id = ?1", [id], |r| r.get(0)).optional()?
    } else {
        None
    };
    match text {
        Some(t) => parse(&t),
        None => bail!("Document kind {id} does not exist. Use one of: {}.", ready()),
    }
}

/// A kind of the project that can be created.
pub fn creatable_in(root: &Path, id: &str) -> Result<&'static Kind> {
    let k = get_in(root, id)?;
    if k.planned {
        bail!("The {} is planned. Use one of: {}.", k.name, ready());
    }
    Ok(k)
}

/// The kind of a document whose kind is gone, for example after a merge dropped it: a plain document.
pub fn unknown() -> &'static Kind {
    static K: LazyLock<Kind> = LazyLock::new(|| Kind { id: "unknown".into(), tag: "DOC".into(), name: "Document".into(), ..Kind::default() });
    &K
}

fn builtin(id: &str) -> Option<&'static Kind> {
    KINDS.iter().find(|k| k.id == id)
}

/// A project's kind, once for each text: kept for the life of the process, as the built-in ones are,
/// so that `Doc::kind` can return it. A changed kind is a new text; the old one stays, which is small.
fn parse(text: &str) -> Result<&'static Kind> {
    static PARSED: LazyLock<Mutex<HashMap<String, &'static Kind>>> = LazyLock::new(Default::default);
    let mut m = PARSED.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(k) = m.get(text) {
        return Ok(k);
    }
    let mut k: Kind = toml::from_str(text)?;
    k.custom = true;
    let k: &'static Kind = Box::leak(Box::new(k));
    m.insert(text.to_string(), k);
    Ok(k)
}

/// The rows of the kinds table: (id, TOML).
fn rows(root: &Path) -> Vec<(String, String)> {
    if !root.join(crate::doc::DB).exists() {
        return Vec::new();
    }
    crate::doc::db(root)
        .and_then(|c| {
            Ok(c.prepare("SELECT id, toml FROM kinds ORDER BY id")?
                .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
                .collect::<rusqlite::Result<_>>()?)
        })
        .unwrap_or_default()
}

/// The kinds of a project for the app: the built-in ones with the project's icon and color, then its own.
pub fn for_project(root: Option<&Path>) -> Value {
    let rows = root.map(rows).unwrap_or_default();
    let mut out = Vec::new();
    for k in KINDS.iter() {
        let mut v = serde_json::to_value(k).unwrap_or_default();
        if let Some((_, t)) = rows.iter().find(|(id, _)| *id == k.id)
            && let Ok(l) = toml::from_str::<Look>(t)
        {
            v["icon"] = l.icon.into();
            v["color"] = l.color.into();
        }
        out.push(v);
    }
    for (id, t) in &rows {
        if builtin(id).is_none()
            && let Ok(k) = parse(t)
        {
            out.push(serde_json::to_value(k).unwrap_or_default());
        }
    }
    Value::Array(out)
}

/// Refuses an icon name or a color that the app cannot show.
pub fn check_look(icon: &str, color: &str) -> Result<()> {
    if icon.len() > 40 || !icon.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') {
        bail!("Icon {icon} is not valid.");
    }
    let hex = color.strip_prefix('#').unwrap_or("x");
    if !color.is_empty() && (hex.len() != 6 || !hex.chars().all(|c| c.is_ascii_hexdigit())) {
        bail!("Color {color} is not valid. Use #rrggbb.");
    }
    Ok(())
}

/// Saves a kind in the project in `root`. A built-in kind keeps its outline: only its icon and color
/// are saved. A new kind of the project has no ID yet: it gets one from its name. Returns the ID.
pub fn save(root: &Path, mut k: Kind) -> Result<String> {
    check_look(&k.icon, &k.color)?;
    if builtin(&k.id).is_some() {
        let text = toml::to_string(&Look { icon: k.icon, color: k.color })?;
        crate::doc::put_kind(root, &k.id, &text)?;
        return Ok(k.id);
    }
    k.name = k.name.split_whitespace().collect::<Vec<_>>().join(" ");
    k.tag = k.tag.trim().to_uppercase();
    if k.name.is_empty() {
        bail!("Give the kind a name.");
    }
    if k.tag.is_empty() || k.tag.len() > 8 {
        bail!("Give the kind a tag of 1 to 8 letters, such as VBRD.");
    }
    let mine = rows(root);
    if k.id.is_empty() {
        let base = crate::doc::slug(&k.name);
        let taken = |id: &str| builtin(id).is_some() || mine.iter().any(|(x, _)| x == id);
        k.id = base.clone();
        let mut n = 2;
        while taken(&k.id) {
            k.id = format!("{base}-{n}");
            n += 1;
        }
    } else if !mine.iter().any(|(x, _)| *x == k.id) {
        bail!("Document kind {} does not exist.", k.id);
    }
    if let Some((_, other)) = rows_named(&mine, &k) {
        bail!("This project already has a kind named {other}.");
    }
    if k.sections.is_empty() {
        bail!("Give the kind at least one section.");
    }
    let mut nums = std::collections::HashSet::new();
    for s in &mut k.sections {
        s.title = s.title.trim().to_string();
        if s.title.is_empty() {
            bail!("Give section {} a title.", s.num);
        }
        if !nums.insert(s.num.clone()) {
            bail!("Two sections have the number {}.", s.num);
        }
        if !["graph", "agent", "you"].contains(&s.source.as_str()) {
            bail!("Section {} is filled by {}. Use graph, agent or you.", s.num, s.source);
        }
        for b in &s.blocks {
            crate::doc::check_render_type(b)?;
        }
    }
    if k.guide.gist.is_empty() {
        k.guide.gist = k.summary.clone();
    }
    if k.write.is_empty() {
        k.write = format!("Write the {}. Ask me about what the code and the notes do not say.", k.name);
    }
    k.planned = false;
    crate::doc::put_kind(root, &k.id, &toml::to_string(&k)?)?;
    Ok(k.id)
}

/// Another kind of the project, built in or not, with the same name: (id, name).
fn rows_named(mine: &[(String, String)], k: &Kind) -> Option<(String, String)> {
    let same = |n: &str| n.to_lowercase() == k.name.to_lowercase();
    KINDS
        .iter()
        .filter(|x| same(&x.name))
        .map(|x| (x.id.clone(), x.name.clone()))
        .chain(mine.iter().filter(|(id, _)| *id != k.id).filter_map(|(_, t)| parse(t).ok()).filter(|x| same(&x.name)).map(|x| (x.id.clone(), x.name.clone())))
        .next()
}

/// Removes a kind of the project, or the icon and color of a built-in one. Refuses a kind that a
/// document still uses.
pub fn delete(root: &Path, id: &str) -> Result<()> {
    if builtin(id).is_none() {
        let n = crate::doc::list(root).iter().filter(|d| d.file.kind == id).count();
        if n > 0 {
            bail!("{n} document{} of this kind exist. Delete them first.", if n == 1 { "" } else { "s" });
        }
    }
    crate::doc::delete_kind(root, id)
}

/// A new kind from the outline of `doc`: its sections and the render types of their blocks. With
/// `text`, the text of each section's first block becomes the starter text of new documents.
pub fn from_doc(doc: &crate::doc::Doc, text: bool) -> Result<Kind> {
    let base = doc.kind();
    let mut k = Kind { prompt: base.prompt.clone(), ..Kind::default() };
    for s in &doc.file.sections {
        let blocks = doc.blocks(s)?;
        let source = base.sections.iter().find(|b| b.num == s.num).map_or("agent", |b| b.source.as_str());
        k.sections.push(KindSection {
            num: s.num.clone(),
            title: s.title.clone(),
            blocks: blocks.iter().map(|b| b.render_as.clone()).collect(),
            source: source.into(),
        });
        if text
            && !s.num.is_empty()
            && let Some(b) = blocks.first().filter(|b| !b.content.trim().is_empty())
        {
            k.init.insert(s.num.clone(), b.content.clone());
        }
    }
    Ok(k)
}

fn ready() -> String {
    let ids: Vec<&str> = KINDS
        .iter()
        .filter(|k| !k.planned)
        .map(|k| k.id.as_str())
        .collect();
    ids.join(", ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kind_files_are_valid() {
        assert_eq!(all().len(), SOURCES.len());
        for k in all().iter().filter(|k| !k.planned) {
            assert_eq!(k.sections[0].title, "Metadata", "{}", k.id);
            assert!(!k.guide.steps.is_empty() && !k.guide.what.is_empty() && !k.guide.gist.is_empty() && !k.guide.best.is_empty() && !k.guide.skip.is_empty(), "{} has no guide", k.id);
            assert!(!k.prompt.is_empty() && !k.write.is_empty(), "{}", k.id);
            for s in &k.sections {
                assert!(["graph", "agent", "you"].contains(&s.source.as_str()));
                for b in &s.blocks {
                    crate::doc::check_render_type(b).unwrap();
                }
            }
        }
        assert!(all().iter().all(|k| creatable(&k.id).is_ok()));
        assert!(get("nope").is_err());
    }

    #[test]
    fn project_kinds_save_create_and_delete() {
        let project = std::env::temp_dir().join(format!("archeture-test-kinds-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&project);
        std::fs::create_dir_all(&project).unwrap();
        let brd = crate::doc::Doc::create(&project, "brd", "", &[], &[]).unwrap();
        let root = brd.root.clone();
        let purpose = brd.section("1.1").unwrap().blocks[0].clone();
        brd.write(&purpose, None, "user", |b| { b.content = "Pay vendors on time.".into(); Ok(()) }).unwrap();

        // Save as template, with the text.
        let mut k = from_doc(&brd, true).unwrap();
        (k.name, k.tag, k.icon, k.color) = ("Vendor BRD".into(), "vbrd".into(), "rocket".into(), "#b06000".into());
        let id = save(&root, k).unwrap();
        assert_eq!(id, "vendor-brd");
        let v = get_in(&root, &id).unwrap();
        assert!(v.custom && v.tag == "VBRD" && v.sections.len() == brd.file.sections.len());
        assert_eq!(v.prompt, brd.kind().prompt, "the template starts from the BRD's instructions");

        // A document of it starts with the outline and the text.
        let doc = crate::doc::Doc::create(&project, &id, "Acme", &[], &[]).unwrap();
        assert_eq!(doc.title(), "Acme");
        assert_eq!(doc.kind().name, "Vendor BRD");
        let first = &doc.section("1.1").unwrap().blocks[0];
        assert_eq!(doc.block(first).unwrap().content, "Pay vendors on time.");

        // The app's list: built-in kinds first, with the project's look, then the project's own.
        let mut brd_look = Kind { id: "brd".into(), icon: "scale".into(), color: "#0b62c4".into(), ..Kind::default() };
        assert_eq!(save(&root, brd_look).unwrap(), "brd");
        let list = for_project(Some(&root));
        let list = list.as_array().unwrap();
        assert_eq!(list.last().unwrap()["id"], "vendor-brd");
        let b = list.iter().find(|x| x["id"] == "brd").unwrap();
        assert_eq!((b["icon"].as_str(), b["color"].as_str()), (Some("scale"), Some("#0b62c4")));
        assert!(get("brd").unwrap().sections.len() > 1, "a built-in kind keeps its outline");

        // Names, tags, looks and sections are checked.
        brd_look = Kind { id: "brd".into(), color: "red".into(), ..Kind::default() };
        assert!(save(&root, brd_look).is_err());
        let dup = Kind { name: "vendor brd".into(), tag: "X".into(), sections: v.sections.clone(), ..Kind::default() };
        assert!(save(&root, dup).unwrap_err().to_string().contains("already has a kind named"));
        let empty = Kind { name: "Runbook".into(), tag: "RUN".into(), ..Kind::default() };
        assert!(save(&root, empty).is_err());

        // A kind in use stays; a document of a kind that is gone still opens.
        assert!(delete(&root, &id).unwrap_err().to_string().contains("1 document"));
        crate::doc::delete_kind(&root, &id).unwrap();
        let again = crate::doc::Doc::open(&project, Some(&doc.id)).unwrap();
        assert_eq!(again.kind().name, "Document");
        let _ = std::fs::remove_dir_all(&project);
    }
}
