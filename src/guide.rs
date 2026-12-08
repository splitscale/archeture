//! The agent's guide to language and diagrams, the glossary of standard terms, and checks of what it writes.

use crate::doc::Block;

const WRITING: &str = include_str!("guide/writing.md");
const DIAGRAMS: &str = include_str!("guide/diagrams.md");
/// SEVOCAB (pascal.computer.org/sev_display): term, definition, source. Its terms of use allow copies that
/// keep the source and this notice.
const TERMS: &str = include_str!("guide/terms.tsv");
const NOTICE: &str = "From SEVOCAB, the IEEE Computer Society and ISO/IEC JTC 1/SC 7 vocabulary. Copyright © 2026, IEEE. Used by permission. Copyright © 2026, ISO/IEC. Cite the source of a definition that you copy.";

pub fn topic(name: &str) -> Option<&'static str> {
    match name {
        "writing" => Some(WRITING),
        "diagrams" => Some(DIAGRAMS),
        _ => None,
    }
}

/// Standard definitions of a term, the exact one first. An empty term lists all the terms.
pub fn define(term: &str) -> String {
    let rows = || TERMS.lines().filter_map(|l| l.split_once('\t'));
    let q = term.trim().to_lowercase();
    if q.is_empty() {
        let all: Vec<&str> = rows().map(|(t, _)| t).collect();
        return format!("Terms: {}.", all.join(", "));
    }
    let mut hits: Vec<(&str, &str)> = rows()
        .filter(|(t, _)| {
            let t = t.to_lowercase();
            t == q || t.contains(&q) || q.contains(&t)
        })
        .collect();
    hits.sort_by_key(|(t, _)| t.to_lowercase() != q);
    if hits.is_empty() {
        return format!("There is no standard definition of {term} here. Define it in §1.3 as a project term.");
    }
    let list: Vec<String> = hits
        .iter()
        .take(6)
        .map(|(t, d)| {
            let (text, source) = d.split_once('\t').unwrap_or((d, ""));
            format!("{t}: {text} [{source}]")
        })
        .collect();
    format!("{}\n\n{NOTICE}", list.join("\n"))
}

const AVOID: &[(&str, &str)] = &[
    ("utilize", "use"), ("utilizes", "uses"), ("leverage", "use"), ("leverages", "uses"), ("facilitate", "help"),
    ("facilitates", "helps"), ("in order to", "to"), ("robust", ""), ("seamless", ""), ("seamlessly", ""),
    ("powerful", ""), ("cutting-edge", ""), ("effortless", ""), ("simply", ""), ("easily", ""), ("and/or", "or"),
    ("etc.", "the full list"), ("must", "shall (requirement), or the present tense"), ("prior to", "before"),
    ("subsequent to", "after"), ("a number of", "some, or the number"), ("due to the fact that", "because"),
];

fn has_word(text: &str, word: &str) -> bool {
    text.match_indices(word).any(|(i, _)| {
        let edge = |c: Option<char>| c.is_none_or(|c| !c.is_alphanumeric() && c != '-' && c != '_');
        edge(text[..i].chars().next_back()) && edge(text[i + word.len()..].chars().next())
    })
}

/// Prose of a block: without code, links' targets and table rules.
fn prose(md: &str) -> String {
    let mut out = String::new();
    let mut fence = false;
    for l in md.lines() {
        if l.trim_start().starts_with("```") {
            out.push('\n');
            fence = !fence;
            continue;
        }
        let t = l.trim();
        // A heading, list item, definition or table cell ends the sentence before it.
        if t.is_empty() {
            out.push('\n');
        }
        let breaks = t.starts_with(['#', '-', '*', ':', '|', '>']) || t.starts_with(|c: char| c.is_ascii_digit());
        if !fence && !t.trim_matches(['|', '-', ':', ' ']).is_empty() {
            let mut code = false;
            out.push_str(if breaks { "\n" } else { " " });
            for c in t.trim_start_matches(['#', '-', '*', ':', '>', ' ']).chars() {
                match c {
                    '`' => {
                        // A code span counts as one word.
                        if !code {
                            out.push('X');
                        }
                        code = !code;
                    }
                    '|' if !code => out.push('\n'),
                    _ if code => {}
                    _ => out.push(c),
                }
            }
        }
    }
    out
}

const CODE_EXT: &[&str] = &[
    "rs", "ts", "tsx", "js", "jsx", "mjs", "py", "go", "java", "kt", "cs", "cpp", "cc", "c", "h", "hpp", "rb", "php", "swift",
    "toml", "json", "yaml", "yml", "md", "html", "css", "sql", "sh",
];

/// The first file or folder path in the text outside code blocks, such as `src/app.rs`, web/src/ or main.rs.
fn find_path(md: &str) -> Option<String> {
    let mut fence = false;
    for l in md.lines() {
        if l.trim_start().starts_with("```") {
            fence = !fence;
            continue;
        }
        if fence {
            continue;
        }
        for w in l.split(|c: char| c.is_whitespace() || "`()[]<>\"'|,;".contains(c)) {
            let w = w.trim_end_matches(['.', ':', '!', '?']);
            if w.contains("://") || w.starts_with('#') || w == "and/or" {
                continue;
            }
            // A code link's target is not text: an export drops it and keeps the link's text.
            if w.starts_with("code:") {
                continue;
            }
            let w = w.split(':').next().unwrap_or(w);
            let ext = w.rsplit_once('.').map(|(b, e)| (b, e.to_ascii_lowercase()));
            let file = ext.is_some_and(|(b, e)| !b.is_empty() && b.chars().all(|c| c.is_alphanumeric() || "_-/.".contains(c)) && CODE_EXT.contains(&e.as_str()));
            let dir = w.contains('/') && w.split('/').filter(|p| !p.is_empty()).count() >= 2
                && w.chars().all(|c| c.is_alphanumeric() || "_-/.".contains(c));
            let folder = w.ends_with('/') && w.len() > 1 && w.chars().all(|c| c.is_alphanumeric() || "_-/.".contains(c));
            if file || dir || folder {
                return Some(w.to_string());
            }
        }
    }
    None
}

fn check_text(md: &str) -> Vec<String> {
    let text = prose(md);
    let lower = text.to_lowercase();
    let mut notes = vec![];
    for s in text.split(['\n', '!', '?']).flat_map(|p| p.split(". ")) {
        let n = s.split_whitespace().filter(|w| w.contains(char::is_alphanumeric)).count();
        if n > 25 {
            let start: Vec<&str> = s.split_whitespace().take(6).collect();
            notes.push(format!("Split the sentence \"{}…\": it has {n} words, the limit is 25.", start.join(" ")));
        }
    }
    if text.contains(';') {
        notes.push("Do not use semicolons. Write two sentences.".into());
    }
    if let Some(w) = lower
        .split_whitespace()
        .find(|w| ["n't", "'re", "'ll", "'ve", "n’t", "’re", "’ll", "’ve"].iter().any(|x| w.trim_end_matches(['.', ',', ')']).ends_with(x)))
    {
        notes.push(format!("Do not use contractions ({w})."));
    }
    for (w, better) in AVOID.iter().filter(|(w, _)| has_word(&lower, w)) {
        notes.push(if better.is_empty() { format!("Remove \"{w}\".") } else { format!("Replace \"{w}\" with {better}.") });
    }
    if let Some(p) = find_path(md) {
        notes.push(format!("Do not write file paths ({p}). Name the module or the feature."));
    }
    notes
}

#[cfg(test)]
pub fn diagram_notes(src: &str) -> Vec<String> {
    check_diagram(src)
}

fn check_diagram(src: &str) -> Vec<String> {
    let mut notes = vec![];
    let body: Vec<&str> = src.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with("%%")).collect();
    let kind = body.first().copied().unwrap_or("");
    let is_edge = |l: &str| ["--", "-.", "==", "->", "<|", "..", "||", "}o", "}|"].iter().any(|x| l.contains(x));
    let edges = body.iter().skip(1).filter(|l| is_edge(l)).count();
    let mut names = std::collections::HashSet::new();
    let mut members = 0; // inside { } of a class or an entity
    for l in body.iter().skip(1) {
        if members > 0 {
            members -= usize::from(l.starts_with('}'));
            continue;
        }
        if l.ends_with('{') && !is_edge(l) {
            members += 1;
        }
        if ["subgraph", "end", "direction", "style", "classDef", "linkStyle", "note", "title", "[*]"].iter().any(|k| l.starts_with(k)) && !is_edge(l) {
            continue;
        }
        // The words outside labels: names of elements.
        let mut depth = 0;
        let mut plain = String::new();
        let mut quoted = false;
        for c in l.split(" : ").next().unwrap_or(l).chars() {
            match c {
                '"' => quoted = !quoted,
                '[' | '(' | '{' if !quoted => depth += 1,
                ']' | ')' | '}' if !quoted => depth = (depth as i32 - 1).max(0),
                '|' if !quoted => plain.push(' '),
                _ if depth == 0 && !quoted => plain.push(c),
                _ => {}
            }
        }
        for w in plain.split(|c: char| !c.is_alphanumeric() && c != '_') {
            let skip = ["class", "entity", "participant", "actor", "as", "state", "o", "x", "to"];
            if w.len() > 0 && !skip.contains(&w) && !w.chars().all(|c| c.is_ascii_digit()) {
                names.insert(w.to_string());
            }
        }
    }
    if kind.starts_with("sequenceDiagram") {
        let n = body.iter().filter(|l| l.starts_with("participant ") || l.starts_with("actor ")).count();
        if n > 7 {
            notes.push(format!("The diagram has {n} participants, the limit is 7. Show one scenario, or split it."));
        }
    } else if !kind.starts_with("stateDiagram") || names.len() > 15 {
        if names.len() > 15 && edges > 0 {
            notes.push(format!("The diagram has about {} elements, the limit is 15. Split it by aspect.", names.len()));
        }
    }
    if edges > 20 {
        notes.push(format!("The diagram has {edges} lines, the limit is 20. Split it by aspect."));
    }
    if kind.starts_with("classDiagram") && body.iter().any(|l| l.contains("--|>") || l.contains("..|>")) {
        notes.push("Parents up: write the parent first, for example Parent <|-- Child or Interface <|.. Class.".into());
    }
    if src.contains("%%{init") || body.iter().any(|l| ["style ", "classDef ", "linkStyle "].iter().any(|k| l.starts_with(k))) {
        notes.push("Do not style the diagram: remove style, classDef, linkStyle and init.".into());
    }
    notes
}

/// What to improve in a block that the agent wrote, as text for its tool result. Empty when nothing is found.
pub fn notes(b: &Block) -> String {
    let mut n = match b.render_as.as_str() {
        "diagram" | "sequence" => check_diagram(&b.content),
        "code" => vec![],
        _ => check_text(&b.content),
    };
    if n.is_empty() {
        return String::new();
    }
    let more = n.len().saturating_sub(8);
    n.truncate(8);
    let more = if more > 0 { format!("\n- {more} more.") } else { String::new() };
    format!("\n\nFix these before you go on (guide: get_guide):\n- {}{more}", n.join("\n- "))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_notes() {
        assert!(check_text("The service posts the entry. If the period is closed, it rejects the entry.").is_empty());
        let long = "word ".repeat(26);
        assert!(check_text(&format!("{long}."))[0].contains("26 words"));
        let n = check_text("It utilizes `a; b`; we don't know. The caller must wait.");
        assert!(n.iter().any(|x| x.contains("semicolons")));
        assert!(n.iter().any(|x| x.contains("contractions")));
        assert!(n.iter().any(|x| x.contains("utilizes")));
        assert!(n.iter().any(|x| x.contains("shall")));
        assert!(check_text("```\na; b don't must\n```\n\n| A | mustard |\n| --- | --- |").is_empty());
        assert!(check_text("The parser lives in `src/app.rs`.")[0].contains("src/app.rs"));
        assert!(check_text("See web/src/ for the UI.")[0].contains("web/src/"));
        assert!(check_text("Edit main.rs first.")[0].contains("main.rs"));
        assert!(check_text("See [Doc::write](code:src/doc.rs:131:5).").is_empty());
        assert!(check_text("See [src/doc.rs](code:src/doc.rs).")[0].contains("src/doc.rs"));
        assert!(check_text("The export feature writes a PDF, or a file at https://a.b/c.json, e.g. 1.5 MB and/or more.").iter().all(|n| !n.contains("paths")));
        assert!(check_text("```\nsrc/app.rs\n```").is_empty());
        // List items are separate sentences.
        let items = "- one two three four five six seven eight nine ten\n".repeat(5);
        assert!(check_text(&items).is_empty());
    }

    #[test]
    fn diagram_notes() {
        assert!(check_diagram("classDiagram\n  class A {\n    +x(y: B) C\n  }\n  A <|-- B\n  A --> D : uses").is_empty());
        assert!(check_diagram("classDiagram\n  B --|> A")[0].contains("Parents up"));
        let big: String = (0..18).map(|i| format!("  n{i}[\"Label with words {i}\"] --> m{i}\n")).collect();
        assert!(check_diagram(&format!("flowchart LR\n{big}"))[0].contains("36 elements"));
        assert!(check_diagram("flowchart LR\n  a --> b\n  style a fill:#f00")[0].contains("style"));
        let seq: String = (0..9).map(|i| format!("  participant P{i}\n")).collect();
        assert!(check_diagram(&format!("sequenceDiagram\n{seq}"))[0].contains("9 participants"));
    }

    #[test]
    fn terms() {
        assert!(define("Concern").starts_with("concern: matter of relevance"));
        assert!(define("Concern").contains("42010:2022") && define("Concern").contains("Used by permission"));
        assert!(define("zzz").contains("§1.3"));
        assert!(TERMS.lines().all(|l| l.split('\t').count() == 3));
    }
}
