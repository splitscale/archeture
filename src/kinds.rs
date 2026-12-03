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
    /// First content of a section's blocks, by section number.
    #[serde(default, skip_serializing)]
    pub init: HashMap<String, String>,
}

const SOURCES: &[&str] = &[
    include_str!("kinds/sad.toml"),
    include_str!("kinds/test-spec.toml"),
    include_str!("kinds/charter.toml"),
    include_str!("kinds/interface-spec.toml"),
    include_str!("kinds/sdd.toml"),
    include_str!("kinds/srs.toml"),
    include_str!("kinds/brs.toml"),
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
            assert!(!k.prompt.is_empty() && !k.write.is_empty(), "{}", k.id);
            for s in &k.sections {
                assert!(["graph", "agent", "you"].contains(&s.source.as_str()));
                for b in &s.blocks {
                    crate::doc::check_render_type(b).unwrap();
                }
            }
        }
        assert!(creatable("srs").is_err());
        assert!(get("nope").is_err());
    }
}
