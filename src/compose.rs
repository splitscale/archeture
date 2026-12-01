//! The SAD as one Markdown document for the editor window, and back to blocks.
//!
//! The window edits the whole document at once. Comment lines mark where each
//! section and block starts, so a save can split the text and write only the
//! blocks that changed, each with its rev check.

use crate::doc::Doc;
use anyhow::{Result, bail};
use std::collections::HashMap;

/// What each block looked like when the window loaded it.
#[derive(Clone, Debug)]
pub struct Loaded {
    pub rev: u64,
    pub render_as: String,
    pub content: String,
}

fn block_marker(id: &str) -> String {
    format!("<!-- {id} -->")
}

/// Block bodies as the editor shows them: diagrams and code in fences.
fn to_editor(render_as: &str, lang: Option<&str>, body: &str) -> String {
    match render_as {
        "diagram" | "sequence" if !body.trim().is_empty() => format!("```mermaid\n{}\n```", body.trim_end()),
        "code" if !body.trim().is_empty() => format!("```{}\n{}\n```", lang.unwrap_or(""), body.trim_end()),
        _ => body.trim_end().to_string(),
    }
}

/// Removes one fence around `text`, if the whole text is one fenced block.
fn unfence(text: &str) -> Option<&str> {
    let first = text.lines().next()?;
    let ch = first.chars().next().filter(|c| *c == '`' || *c == '~')?;
    let run = first.chars().take_while(|c| *c == ch).count();
    if run < 3 {
        return None;
    }
    let fence = ch.to_string().repeat(run);
    let inner = text.strip_prefix(first)?.strip_prefix('\n')?;
    let inner = inner.trim_end().strip_suffix(fence.as_str())?;
    // A fence inside the body would mean this is not one block.
    if inner.lines().any(|l| l.trim_start().starts_with(&fence)) {
        return None;
    }
    Some(inner.strip_suffix('\n').unwrap_or(inner))
}

/// Block bodies as archeture stores them.
fn from_editor(render_as: &str, text: &str) -> String {
    let text = text.trim();
    match render_as {
        "diagram" | "sequence" | "code" => unfence(text).unwrap_or(text).to_string(),
        _ => text.to_string(),
    }
}

/// The whole document, plus what each block was at load time.
pub fn compose(doc: &Doc) -> Result<(String, HashMap<String, Loaded>)> {
    let mut md = String::from("# Software Architecture Document\n\n");
    let mut loaded = HashMap::new();
    for s in &doc.file.sections {
        let level = if s.num.is_empty() { 2 } else { (2 + s.num.matches('.').count()).min(6) };
        let head = if s.num.is_empty() { s.title.clone() } else { format!("{} {}", s.num, s.title) };
        md += &format!("<!-- sec {} -->\n\n{} {head}\n\n", s.id, "#".repeat(level));
        for id in &s.blocks {
            let b = doc.block(id)?;
            md += &block_marker(id);
            md += "\n\n";
            let body = to_editor(&b.render_as, b.lang.as_deref(), &b.content);
            if !body.is_empty() {
                md += &body;
                md += "\n\n";
            }
            loaded.insert(id.clone(), Loaded { rev: b.rev, render_as: b.render_as.clone(), content: b.content.clone() });
        }
    }
    Ok((md, loaded))
}

/// Text after each block marker, up to the next marker of any kind.
pub fn split(md: &str) -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = vec![];
    let mut current: Option<(String, String)> = None;
    for line in md.lines() {
        let t = line.trim();
        let is_block = t.starts_with("<!-- blk_") && t.ends_with(" -->");
        let is_section = t.starts_with("<!-- sec ") && t.ends_with(" -->");
        if is_block || is_section {
            out.extend(current.take());
            if is_block {
                current = Some((t[5..t.len() - 4].to_string(), String::new()));
            }
            continue;
        }
        if let Some((_, text)) = current.as_mut() {
            text.push_str(line);
            text.push('\n');
        }
    }
    out.extend(current);
    out
}

/// Result of a save: blocks written, and blocks the agent changed in the meantime.
#[derive(Debug, Default)]
pub struct Saved {
    pub written: Vec<String>,
    pub conflicts: Vec<String>,
}

/// Writes the blocks whose text changed. A block the agent changed since load
/// is left alone and reported. A deleted marker refuses the whole save, so no
/// text moves into the wrong block.
pub fn save(doc: &Doc, md: &str, loaded: &mut HashMap<String, Loaded>) -> Result<Saved> {
    let parts = split(md);
    let found: Vec<&str> = parts.iter().map(|(id, _)| id.as_str()).collect();
    let mut missing: Vec<&str> = loaded.keys().map(String::as_str).filter(|id| !found.contains(id)).collect();
    if !missing.is_empty() {
        missing.sort();
        bail!(
            "Block markers were deleted: {}. Undo the deletion, then save again. Nothing was saved.",
            missing.join(", ")
        );
    }
    let mut saved = Saved::default();
    for (id, text) in parts {
        let Some(l) = loaded.get_mut(&id) else { continue }; // a marker the window did not load: ignore
        let content = from_editor(&l.render_as, &text);
        if content == l.content.trim_end() {
            continue;
        }
        match doc.write(&id, Some(l.rev), "user", |b| {
            b.content = content.clone();
            Ok(())
        }) {
            Ok(b) => {
                l.rev = b.rev;
                l.content = b.content;
                saved.written.push(id);
            }
            Err(e) if e.to_string().starts_with("Rev mismatch") => saved.conflicts.push(id),
            Err(e) => return Err(e),
        }
    }
    Ok(saved)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn tmp_doc(name: &str) -> Doc {
        let root = std::env::temp_dir().join(format!("archeture-compose-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        Doc::init(&root, &[("Project".into(), "demo".into())]).unwrap()
    }

    fn set(doc: &Doc, num: &str, i: usize, render_as: &str, lang: Option<&str>, content: &str) -> String {
        let id = doc.section(num).unwrap().blocks[i].clone();
        doc.write(&id, None, "agent", |b| {
            b.content = content.into();
            b.render_as = render_as.into();
            b.lang = lang.map(String::from);
            Ok(())
        })
        .unwrap();
        id
    }

    #[test]
    fn unchanged_document_writes_nothing() {
        let doc = tmp_doc("same");
        set(&doc, "1.1", 0, "prose", None, "Text with **bold** and ==mark==.\n\n- a\n- b");
        set(&doc, "4.3", 0, "diagram", None, "classDiagram\n  class A");
        set(&doc, "4.6", 1, "code", Some("java"), "interface A {}");
        let (md, mut loaded) = compose(&doc).unwrap();
        assert!(md.contains("```mermaid\nclassDiagram\n  class A\n```"), "{md}");
        assert!(md.contains("```java\ninterface A {}\n```"), "{md}");
        let saved = save(&doc, &md, &mut loaded).unwrap();
        assert!(saved.written.is_empty() && saved.conflicts.is_empty(), "{saved:?}");
    }

    #[test]
    fn edit_writes_only_that_block_and_unfences() {
        let doc = tmp_doc("edit");
        let prose = set(&doc, "1.1", 0, "prose", None, "Old text.");
        let diag = set(&doc, "4.3", 0, "diagram", None, "classDiagram\n  class A");
        let (md, mut loaded) = compose(&doc).unwrap();
        let md = md.replace("Old text.", "New text.").replace("class A\n```", "class A\n  class B\n```");
        let saved = save(&doc, &md, &mut loaded).unwrap();
        assert_eq!(saved.written.len(), 2, "{saved:?}");
        assert_eq!(doc.block(&prose).unwrap().content, "New text.");
        assert_eq!(doc.block(&diag).unwrap().content, "classDiagram\n  class A\n  class B");
        assert_eq!(doc.block(&prose).unwrap().origin, "user");
        // A second save of the same text writes nothing more.
        assert!(save(&doc, &md, &mut loaded).unwrap().written.is_empty());
    }

    #[test]
    fn agent_change_is_not_overwritten() {
        let doc = tmp_doc("conflict");
        let id = set(&doc, "1.2", 0, "prose", None, "Mine to edit.");
        let (md, mut loaded) = compose(&doc).unwrap();
        doc.write(&id, None, "agent", |b| { b.content = "Agent text.".into(); Ok(()) }).unwrap();
        let saved = save(&doc, &md.replace("Mine to edit.", "My edit."), &mut loaded).unwrap();
        assert_eq!(saved.conflicts, vec![id.clone()]);
        assert_eq!(doc.block(&id).unwrap().content, "Agent text.");
    }

    #[test]
    fn deleted_marker_refuses_save() {
        let doc = tmp_doc("marker");
        let id = set(&doc, "1.2", 0, "prose", None, "Scope.");
        let (md, mut loaded) = compose(&doc).unwrap();
        let err = save(&doc, &md.replace(&block_marker(&id), ""), &mut loaded).unwrap_err();
        assert!(err.to_string().contains(&id), "{err}");
        assert_eq!(doc.block(&id).unwrap().content, "Scope.");
    }

    #[test]
    fn unfence_handles_long_fences() {
        assert_eq!(unfence("````md\na ``` b\n````"), Some("a ``` b"));
        assert_eq!(unfence("not fenced"), None);
    }
}
