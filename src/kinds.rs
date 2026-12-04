//! Document kinds. A kind is data: the outline, the standard, and what the agent is told.
//! To add one, write a file in kinds/ and list it in SOURCES.

use anyhow::{Result, anyhow, bail};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::LazyLock;

#[derive(Deserialize, Serialize)]
pub struct KindSection {
    pub num: String,
    pub title: String,
    /// Render types of its first blocks. Empty means a heading with no block.
    pub blocks: Vec<String>,
    /// Who fills it: "graph" (a generate tool), "agent" or "you".
    pub source: String,
}

/// How to write a kind of document, in plain words, for people who do not write such documents often.
#[derive(Deserialize, Serialize, Default)]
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

#[derive(Deserialize, Serialize)]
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
    #[serde(default, skip_serializing)]
    pub prompt: String,
    #[serde(default)]
    pub sections: Vec<KindSection>,
    #[serde(default)]
    pub guide: Guide,
    /// First content of a section's blocks, by section number.
    #[serde(default, skip_serializing)]
    pub init: HashMap<String, String>,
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

pub fn all() -> &'static [Kind] {
    &KINDS
}

/// Where a kind comes in the life cycle: its place in the list. An unknown kind comes last.
pub fn order(id: &str) -> usize {
    KINDS.iter().position(|k| k.id == id).unwrap_or(usize::MAX)
}

pub fn get(id: &str) -> Result<&'static Kind> {
    KINDS
        .iter()
        .find(|k| k.id == id)
        .ok_or_else(|| anyhow!("Document kind {id} does not exist. Use one of: {}.", ready()))
}

/// A kind that can be created.
pub fn creatable(id: &str) -> Result<&'static Kind> {
    let k = get(id)?;
    if k.planned {
        bail!("The {} is planned. Use one of: {}.", k.name, ready());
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
}
