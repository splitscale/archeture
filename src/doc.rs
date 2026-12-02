//! Document model and block store in `.archeture/`.

use anyhow::{Context, Result, anyhow, bail};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::hash::{BuildHasher, Hasher, RandomState};
use std::path::{Path, PathBuf};

pub const RENDER_TYPES: &[&str] = &[
    "prose", "table", "diagram", "sequence", "code", "adr", "rows", "cards", "matrix", "keyvalue",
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
    pub sections: Vec<Section>,
    /// IDs of deleted blocks. New blocks never reuse them.
    #[serde(default)]
    pub deleted: Vec<String>,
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
    #[serde(skip)]
    pub content: String,
}

pub struct Doc {
    pub dir: PathBuf,
    pub file: DocFile,
}

/// (num, title, render types of its blocks). An empty list means a heading with no block.
const OUTLINE: &[(&str, &str, &[&str])] = &[
    ("", "Metadata", &["keyvalue"]),
    ("1", "Introduction", &[]),
    ("1.1", "Purpose", &["prose"]),
    ("1.2", "Scope", &["prose"]),
    (
        "1.3",
        "Definitions, acronyms and abbreviations",
        &["table"],
    ),
    ("1.4", "References", &["prose"]),
    ("2", "Stakeholders and concerns", &["table"]),
    ("3", "Architecture viewpoints", &["table"]),
    ("4", "Architecture views", &[]),
    ("4.1", "Context view", &["diagram", "prose"]),
    ("4.2", "Composition view", &["diagram", "prose"]),
    ("4.3", "Logical view", &["diagram", "prose"]),
    ("4.4", "Dependency view", &["diagram", "prose"]),
    ("4.5", "Information view", &["diagram", "prose"]),
    ("4.6", "Interface view", &["table", "code"]),
    ("4.7", "Interaction view", &["sequence", "prose"]),
    ("4.8", "State dynamics view", &["diagram", "prose"]),
    ("4.9", "Resource view", &["diagram", "prose"]),
    ("5", "Correspondences between views", &["matrix"]),
    ("6", "Architecture decisions and rationale", &["adr"]),
    ("7", "Threat model", &[]),
    ("7.1", "Assets and trust boundaries", &["diagram", "prose", "table"]),
    ("7.2", "STRIDE analysis", &["matrix"]),
    ("7.3", "Threats and mitigations", &["table"]),
    ("8", "Known issues and risks", &["rows"]),
    ("A", "Appendix: traceability to requirements", &["table"]),
];

/// IEEE 1016 viewpoints, one row for each §4 view.
const VIEWPOINTS: &str = "\
| Viewpoint | Concerns framed | Model kinds | View |
| --- | --- | --- | --- |
| Context | System boundary, actors, external services | Context diagram | 4.1 Context view |
| Composition | Parts of the system and what each part does | Component diagram | 4.2 Composition view |
| Logical | Classes, interfaces and their relations | UML class diagram | 4.3 Logical view |
| Dependency | Module and package dependencies | Dependency graph | 4.4 Dependency view |
| Information | Data entities, stores and data flow | Entity-relationship diagram | 4.5 Information view |
| Interface | Public APIs and their contracts | Interface table, code | 4.6 Interface view |
| Interaction | Runtime calls and messages between parts | Sequence diagram | 4.7 Interaction view |
| State dynamics | States and transitions of key entities | State machine diagram | 4.8 State dynamics view |
| Resource | Runtime resources, deployment and limits | Deployment diagram | 4.9 Resource view |
";

impl Doc {
    /// Finds `.archeture/` in `start` or a parent folder.
    pub fn open(start: &Path) -> Result<Doc> {
        let mut p = Some(start);
        while let Some(d) = p {
            let dir = d.join(".archeture");
            if dir.join("doc.json").exists() {
                let file = serde_json::from_str(&fs::read_to_string(dir.join("doc.json"))?)
                    .context("doc.json is not valid")?;
                return Ok(Doc { dir, file });
            }
            p = d.parent();
        }
        bail!("No .archeture/ found. Run `archeture init` in the project folder.")
    }

    pub fn project_root(&self) -> &Path {
        self.dir.parent().unwrap()
    }

    pub fn graph_path(&self) -> PathBuf {
        self.dir.join("graph/graph.json")
    }

    /// Creates `.archeture/` with the default SAD outline. `meta` fills the metadata block.
    pub fn init(root: &Path, meta: &[(String, String)]) -> Result<Doc> {
        let dir = root.join(".archeture");
        if dir.join("doc.json").exists() {
            bail!("{} already exists.", dir.display());
        }
        fs::create_dir_all(dir.join("blocks"))?;
        atomic_write(
            &dir.join("config.toml"),
            "# Agent CLI that archeture starts for a chat: \"claude\" or \"codex\".\nagent = \"claude\"\n",
        )?;
        let mut doc = Doc {
            dir,
            file: DocFile::default(),
        };
        for (num, title, types) in OUTLINE {
            let id = if num.is_empty() {
                "meta".to_string()
            } else {
                format!("s{num}")
            };
            doc.file.sections.push(Section {
                id: id.clone(),
                num: num.to_string(),
                title: title.to_string(),
                required: !types.is_empty(),
                blocks: vec![],
            });
            for t in *types {
                let content = match (*num, *t) {
                    ("", _) => kv_table(meta),
                    ("3", _) => VIEWPOINTS.to_string(),
                    _ => String::new(),
                };
                let origin = if content.is_empty() {
                    "agent"
                } else {
                    "generated:init"
                };
                doc.new_block(&id, t, content, origin)?;
            }
        }
        doc.save()?;
        Ok(doc)
    }

    pub fn save(&self) -> Result<()> {
        atomic_write(
            &self.dir.join("doc.json"),
            &serde_json::to_string_pretty(&self.file)?,
        )
    }

    pub fn section(&self, id: &str) -> Result<&Section> {
        self.file
            .sections
            .iter()
            .find(|s| s.id == id || s.num == id)
            .ok_or_else(|| anyhow!("Section {id} does not exist."))
    }

    fn block_path(&self, id: &str) -> PathBuf {
        self.dir.join("blocks").join(format!("{id}.md"))
    }

    pub fn block(&self, id: &str) -> Result<Block> {
        if !id.starts_with("blk_") || !id[4..].chars().all(|c| c.is_ascii_alphanumeric()) {
            bail!("Block ID {id} is not valid.");
        }
        let raw = fs::read_to_string(self.block_path(id))
            .with_context(|| format!("Block {id} does not exist."))?;
        let rest = raw
            .strip_prefix("+++\n")
            .ok_or_else(|| anyhow!("Block {id} has no front matter."))?;
        let (front, body) = rest
            .split_once("+++\n")
            .ok_or_else(|| anyhow!("Block {id} has no front matter end."))?;
        let mut b: Block = toml::from_str(front)?;
        b.content = body.strip_prefix('\n').unwrap_or(body).to_string();
        // Older documents have definition lists. They read as a table; the file changes at its next write.
        if b.render_as == "deflist" {
            b.render_as = "table".into();
            b.content = definitions_to_table(&b.content);
        }
        Ok(b)
    }

    fn save_block(&self, b: &Block) -> Result<()> {
        let s = format!("+++\n{}+++\n\n{}", toml::to_string(b)?, b.content);
        atomic_write(&self.block_path(&b.id), &s)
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
            if !self.block_path(&id).exists() && !self.file.deleted.contains(&id) {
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
    pub fn move_block(&mut self, id: &str, section: &str, before: Option<&str>) -> Result<()> {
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
        if b.section != sid {
            b.section = sid;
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
        self.move_block(&b.id, &sid, next.as_deref())?;
        Ok(b)
    }

    pub fn duplicate(&mut self, id: &str) -> Result<Block> {
        let src = self.block(id)?;
        let b = self.insert_after(id, &src.render_as)?;
        self.write(&b.id, None, "user", |b| {
            b.content = src.content.clone();
            b.lang = src.lang.clone();
            b.cites = src.cites.clone();
            Ok(())
        })
    }

    pub fn delete(&mut self, id: &str) -> Result<()> {
        let (si, bi) = self.locate(id)?;
        self.file.sections[si].blocks.remove(bi);
        self.file.deleted.push(id.into());
        self.save()?;
        fs::remove_file(self.block_path(id))?;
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

    /// The discussion of a diagram: the prose block right after it.
    pub fn discussion(&self, diagram: &str) -> Option<Block> {
        let (si, bi) = self.locate(diagram).ok()?;
        let next = self.file.sections[si].blocks.get(bi + 1)?;
        self.block(next).ok().filter(|b| b.render_as == "prose")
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
        md += &format!("# Software Architecture Document: {project}\n\n");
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

    /// Finds views without a viewpoint, stale cites, empty required sections and broken diagrams.
    pub fn validate(&self, graph_ids: &HashSet<String>) -> Result<Vec<String>> {
        let mut issues = vec![];
        let viewpoints = self
            .section("3")?
            .blocks
            .iter()
            .map(|id| self.block(id).map(|b| b.content))
            .collect::<Result<String>>()?;
        for s in &self.file.sections {
            if s.num.starts_with("4.") && !viewpoints.contains(&format!("{} {}", s.num, s.title)) {
                issues.push(format!(
                    "§{} {}: no viewpoint in §3 names this view.",
                    s.num, s.title
                ));
            }
            let blocks: Vec<Block> = s
                .blocks
                .iter()
                .map(|id| self.block(id))
                .collect::<Result<_>>()?;
            if s.required && blocks.iter().all(|b| b.content.trim().is_empty()) {
                issues.push(format!(
                    "§{} {}: required section is empty.",
                    s.num, s.title
                ));
            }
            for b in &blocks {
                for c in b.cites.iter().filter(|c| !graph_ids.contains(*c)) {
                    issues.push(format!(
                        "{} (§{}): cite {c} is not in the graph.",
                        b.id, s.num
                    ));
                }
                if matches!(b.render_as.as_str(), "diagram" | "sequence")
                    && !b.content.trim().is_empty()
                    && let Err(e) = crate::graph::check_mermaid(&b.content)
                {
                    issues.push(format!("{} (§{}): {e}", b.id, s.num));
                }
                if matches!(b.render_as.as_str(), "diagram" | "sequence")
                    && !b.content.trim().is_empty()
                    && self
                        .discussion(&b.id)
                        .is_none_or(|d| d.content.trim().is_empty())
                {
                    issues.push(format!(
                        "{} (§{}): the diagram has no discussion below it.",
                        b.id, s.num
                    ));
                }
            }
        }
        Ok(issues)
    }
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

fn kv_table(meta: &[(String, String)]) -> String {
    let mut rows = vec![vec!["Key".to_string(), "Value".to_string()]];
    rows.extend(meta.iter().map(|(k, v)| vec![k.clone(), v.clone()]));
    md_table(&rows)
}

/// Writes to a temp file, then renames it over the target.
/// A definition list (`Term`, then `: definition`) as a table. Other text stays above the table.
/// Several definitions of one term share a cell, and so do the lines of a long one.
fn definitions_to_table(md: &str) -> String {
    let lines: Vec<&str> = md.lines().collect();
    let def = |l: &str| l.strip_prefix(':').filter(|d| d.starts_with([' ', '\t'])).map(|d| d.trim().to_string());
    let next = |i: usize| (i + 1..lines.len()).find(|&j| !lines[j].trim().is_empty());
    let (mut rest, mut rows): (Vec<&str>, Vec<(String, String)>) = (vec![], vec![]);
    let mut in_def = false;
    for (i, l) in lines.iter().enumerate() {
        if l.trim().is_empty() {
            continue;
        }
        let starts = next(i).is_some_and(|j| def(lines[j]).is_some());
        match (def(l), rows.last_mut()) {
            (Some(d), Some(row)) => {
                if !row.1.is_empty() {
                    row.1.push(' ');
                }
                row.1.push_str(&d);
                in_def = true;
            }
            (None, _) if starts && !l.starts_with(char::is_whitespace) => {
                rows.push((l.trim().to_string(), String::new()));
                in_def = false;
            }
            (None, Some(row)) if in_def && (l.starts_with("  ") || !lines[i - 1].trim().is_empty()) => {
                row.1.push(' ');
                row.1.push_str(l.trim());
            }
            _ => {
                in_def = false;
                rest.push(l);
            }
        }
    }
    if rows.is_empty() {
        return md.to_string();
    }
    let cell = |s: &str| s.replace('|', "\\|");
    let mut out = rest.join("\n\n");
    if !out.is_empty() {
        out.push_str("\n\n");
    }
    out.push_str("| Term | Definition |\n| --- | --- |\n");
    for (t, d) in &rows {
        out.push_str(&format!("| {} | {} |\n", cell(t), cell(d)));
    }
    out
}

/// The value of `key` in a row of a key-value table. Editors may pad the cells.
pub fn key_value<'a>(line: &'a str, key: &str) -> Option<&'a str> {
    let row = line.trim().strip_prefix('|')?.strip_suffix('|')?;
    let (k, v) = row.split_once('|')?;
    (k.trim() == key).then_some(v.trim())
}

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
        Doc::init(&root, &[("Project".into(), "demo".into())]).unwrap()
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
        let doc = Doc::open(doc.project_root()).unwrap();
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
        let mut d2 = Doc::open(doc.project_root()).unwrap();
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
        assert_eq!(
            definitions_to_table("Intro.\n\nA b\n: One `x|y`.\n  More.\n\nC\n\n: Two.\n: Three.\n"),
            "Intro.\n\n| Term | Definition |\n| --- | --- |\n| A b | One `x\\|y`. More. |\n| C | Two. Three. |\n"
        );
        assert_eq!(definitions_to_table("Just text."), "Just text.");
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
}
