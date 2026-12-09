//! The project's documents as a small graph, for an MCP client that wants to know what the docs say
//! without reading every block: documents, sections, blocks with a one-line summary, table rows by ID
//! (COND-001, TC-001, FR-001), and the links between them (mentions, section links, code cites).
//! One line per node or edge, so it costs far fewer tokens than the Markdown.

use crate::doc::{Doc, field, id_rows};
use std::collections::{BTreeSet, HashMap};

struct Node {
    key: String,
    line: String,
    /// Lowercase text that a query matches: the label and, for a block, its content.
    text: String,
    /// The node that holds this one, for example the section of a block.
    parent: Option<String>,
}

const LEGEND: &str = "Lines: DOC <id>, SEC <doc>/<section id>, BLK <doc>/<block id> (read it with get_block), \
ROW <doc>/<ID> (a table row or a test case, by its ID), then EDGE <from> -> <to> <relation>. \
code:<path>:<line> is a place in the code. A related edge joins blocks that a local model finds say related things.";

/// Similarity from which two blocks are related, and how many related blocks each one gets. Set on
/// real documents: at 0.65 and above the pairs are about the same thing, below it noise comes in.
const RELATED: (f32, usize) = (0.65, 2);
/// Blocks that a query means without sharing its words: the nearest few at or above this similarity.
const MEANS: (f32, usize) = (0.25, 3);

/// A short line about a block: the case ID and objective, the row IDs of a table, or its first words.
fn summary(content: &str, render_as: &str) -> String {
    if render_as == "keyvalue" {
        let (id, obj) = (field(content, "ID"), field(content, "Objective"));
        if !id.is_empty() {
            return format!("{id}: {obj}");
        }
    }
    let rows = id_rows(content);
    if rows.len() > 1 {
        return format!("table of {} rows, {} to {}", rows.len(), rows[0].0, rows[rows.len() - 1].0);
    }
    // Another table: its columns and how many rows it has.
    let table: Vec<&str> = content.lines().map(str::trim).filter(|l| l.starts_with('|')).collect();
    if table.len() > 2 {
        let cols: Vec<&str> = table[0].trim_matches('|').split('|').map(str::trim).collect();
        return format!("table of {} rows: {}", table.len() - 2, cut(&cols.join(", "), 80));
    }
    let line = content
        .lines()
        .map(|l| l.trim().trim_start_matches(['#', '|', '-', '*', '>', ' ']).trim())
        .find(|l| !l.is_empty() && !l.chars().all(|c| matches!(c, '-' | '|' | ':' | ' ')))
        .unwrap_or("")
        .replace('`', "");
    cut(&line, 90)
}

fn cut(s: &str, n: usize) -> String {
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    if s.chars().count() <= n { s } else { format!("{}…", s.chars().take(n).collect::<String>()) }
}

/// The targets of the Markdown links in `md`, with their relation: (target key, relation).
fn links(doc: &str, md: &str) -> Vec<(String, &'static str)> {
    let mut out = vec![];
    let mut rest = md;
    while let Some(i) = rest.find("](") {
        let after = &rest[i + 2..];
        let end = after.find([')', ' ']).unwrap_or(after.len());
        let href = &after[..end];
        rest = &after[end..];
        if let Some(id) = href.strip_prefix("#id:") {
            out.push((format!("{doc}/{id}"), "mentions"));
        } else if let Some(t) = href.strip_prefix('#') {
            let t = t.strip_prefix("sec-").unwrap_or(t);
            out.push((if t.contains('/') { t.to_string() } else { format!("{doc}/{t}") }, "links"));
        } else if href.starts_with("code:") {
            out.push((href.to_string(), "cites"));
        }
    }
    out
}

/// The graph of `docs`, or with a query only the nodes that match it and their neighbors. The answer stays
/// under `budget` characters.
pub fn render(docs: &[Doc], query: &str, budget: usize) -> anyhow::Result<String> {
    let mut nodes: Vec<Node> = vec![];
    let mut edges: BTreeSet<(String, String, &'static str)> = BTreeSet::new();
    // Each block's node and its words for the local model.
    let mut prose: Vec<(usize, String)> = vec![];
    for d in docs {
        let dk = d.id.clone();
        let blocks: usize = d.file.sections.iter().map(|s| s.blocks.len()).sum();
        nodes.push(Node {
            key: dk.clone(),
            line: format!("DOC {dk} \"{}\" kind={} sections={} blocks={blocks}", d.title(), d.kind().tag, d.file.sections.len()),
            text: format!("{dk} {} {} {}", d.title(), d.kind().name, d.kind().tag).to_lowercase(),
            parent: None,
        });
        for s in &d.file.sections {
            let sk = format!("{dk}/{}", s.id);
            nodes.push(Node {
                key: sk.clone(),
                line: format!("SEC {sk} {}\"{}\"", if s.num.is_empty() { String::new() } else { format!("{} ", s.num) }, s.title),
                text: format!("{} {}", s.num, s.title).to_lowercase(),
                parent: Some(dk.clone()),
            });
            for id in &s.blocks {
                let Ok(b) = d.block(id) else { continue };
                if b.content.trim().is_empty() {
                    continue;
                }
                let bk = format!("{dk}/{}", b.id);
                if !matches!(b.render_as.as_str(), "diagram" | "sequence" | "code") {
                    prose.push((nodes.len(), crate::semantic::text(&b.content, &b.render_as)));
                }
                nodes.push(Node {
                    key: bk.clone(),
                    line: format!("BLK {bk} in {} {} ({} chars): {}", if s.num.is_empty() { &s.title } else { &s.num }, b.render_as, b.content.len(), summary(&b.content, &b.render_as)),
                    text: format!("{} {} {}", s.title, b.render_as, b.content).to_lowercase(),
                    parent: Some(sk.clone()),
                });
                // A test case is a row by its ID; its links start at the case.
                let case = (b.render_as == "keyvalue").then(|| field(&b.content, "ID")).filter(|x| !x.is_empty());
                let from = match &case {
                    Some(c) => {
                        let ck = format!("{dk}/{c}");
                        nodes.push(Node {
                            key: ck.clone(),
                            line: format!("ROW {ck} in {}: {}", b.id, cut(&field(&b.content, "Objective"), 90)),
                            text: format!("{c} {}", field(&b.content, "Objective")).to_lowercase(),
                            parent: Some(bk.clone()),
                        });
                        ck
                    }
                    None => bk.clone(),
                };
                if case.is_none() {
                    for (rid, text) in id_rows(&b.content) {
                        let rk = format!("{dk}/{rid}");
                        nodes.push(Node {
                            key: rk.clone(),
                            line: format!("ROW {rk} in {}: {}", b.id, cut(&text, 90)),
                            text: format!("{rid} {text}").to_lowercase(),
                            parent: Some(bk.clone()),
                        });
                        // A row that names other rows, for example a procedure that lists its cases.
                        let row = b.content.lines().find(|l| l.replace(['`', ' '], "").starts_with(&format!("|{rid}|"))).unwrap_or("");
                        for (t, rel) in links(&dk, row) {
                            edges.insert((rk.clone(), t, rel));
                        }
                    }
                }
                for (t, rel) in links(&dk, &b.content) {
                    edges.insert((from.clone(), t, rel));
                }
                for c in &b.cites {
                    edges.insert((from.clone(), format!("code:{c}"), "cites"));
                }
            }
        }
    }
    // Semantic links: blocks that say related things where no link joins them yet.
    let space = crate::semantic::Space::new(&prose.iter().map(|p| p.1.clone()).collect::<Vec<_>>());
    if let Some(sp) = &space {
        for (i, j) in sp.pairs(RELATED.1, RELATED.0) {
            let (a, b) = (&nodes[prose[i].0].key, &nodes[prose[j].0].key);
            if !edges.iter().any(|(x, y, _)| (x == a && y == b) || (x == b && y == a)) {
                edges.insert((a.clone(), b.clone(), "related"));
            }
        }
    }
    let keys: HashMap<&str, usize> = nodes.iter().enumerate().map(|(i, n)| (n.key.as_str(), i)).collect();
    // Links to a row of another block resolve to that row; a link to nothing known stays, so a dead link shows.
    let mut pick: Vec<bool> = vec![query.trim().is_empty(); nodes.len()];
    if !query.trim().is_empty() {
        let terms: Vec<String> = query.to_lowercase().split(|c: char| !c.is_alphanumeric() && c != '-' && c != '.').filter(|t| t.len() > 1).map(String::from).collect();
        let mut scored: Vec<(usize, usize)> = nodes
            .iter()
            .enumerate()
            .map(|(i, n)| (terms.iter().filter(|t| n.text.contains(t.as_str()) || n.key.to_lowercase().contains(t.as_str())).count(), i))
            .filter(|x| x.0 > 0)
            .collect();
        scored.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
        let best = scored.first().map_or(0, |x| x.0);
        for (s, i) in scored {
            if s == best || s * 2 > best {
                pick[i] = true;
            }
        }
        // Blocks that mean the query in other words.
        if let Some(sp) = &space {
            for i in sp.nearest(query, MEANS.1, MEANS.0) {
                pick[prose[i].0] = true;
            }
        }
        // Neighbors along edges, then the parents up to the document, so each line has its place.
        let seed = pick.clone();
        for (a, b, _) in &edges {
            let (ia, ib) = (keys.get(a.as_str()), keys.get(b.as_str()));
            if ia.is_some_and(|&i| seed[i]) && let Some(&j) = ib { pick[j] = true; }
            if ib.is_some_and(|&i| seed[i]) && let Some(&j) = ia { pick[j] = true; }
        }
        for i in 0..nodes.len() {
            let mut at = if pick[i] { nodes[i].parent.clone() } else { None };
            while let Some(p) = at {
                let Some(&j) = keys.get(p.as_str()) else { break };
                pick[j] = true;
                at = nodes[j].parent.clone();
            }
        }
        if !pick.iter().any(|&p| p) {
            return Ok(format!("Nothing in the documents matches \"{query}\". Call doc_graph without a query for the whole map."));
        }
    }
    let mut out = format!("{LEGEND}\n");
    let mut lines: Vec<String> = nodes.iter().zip(&pick).filter(|x| *x.1).map(|x| x.0.line.clone()).collect();
    lines.extend(
        edges
            .iter()
            // An edge from a picked node, or to one that is not a whole section or document: a link to a
            // section does not bring in everything that links to it.
            .filter(|(a, b, _)| {
                keys.get(a.as_str()).is_some_and(|&i| pick[i])
                    || keys.get(b.as_str()).is_some_and(|&i| pick[i] && !nodes[i].line.starts_with("SEC ") && !nodes[i].line.starts_with("DOC "))
            })
            .map(|(a, b, r)| format!("EDGE {a} -> {b} {r}")),
    );
    let total = lines.len();
    for (n, l) in lines.into_iter().enumerate() {
        if out.len() + l.len() + 1 > budget {
            out += &format!("… {} more lines. Narrow it with query, or raise budget.\n", total - n);
            break;
        }
        out += &l;
        out.push('\n');
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn links_and_summaries() {
        let l = links("ts", "See [COND-1](#id:COND-1), [4](#s4), [x](#sad/s4.2) and [a.rs](code:src/a.rs:3:1).");
        assert_eq!(l, [("ts/COND-1".to_string(), "mentions"), ("ts/s4".into(), "links"), ("sad/s4.2".into(), "links"), ("code:src/a.rs:3:1".into(), "cites")]);
        assert_eq!(summary("| Term | Meaning |\n| --- | --- |\n| A | b |\n", "table"), "table of 1 rows: Term, Meaning");
        assert_eq!(summary("| Key | Value |\n| --- | --- |\n| ID | `TC-001` |\n| Objective | It works. |\n", "keyvalue"), "TC-001: It works.");
        assert_eq!(summary("## Title\n\nText", "prose"), "Title");
    }
}
