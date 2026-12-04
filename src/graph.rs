//! Code graph: indexes the repo with graphify-rs, answers queries and generates views.

use anyhow::{Result, anyhow, bail};
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Deserialize, Clone)]
pub struct Node {
    pub id: String,
    pub label: String,
    #[serde(default)]
    pub source_file: String,
    #[serde(default)]
    pub source_location: Option<String>,
    #[serde(default, alias = "file_type")]
    pub node_type: String,
}

#[derive(Deserialize)]
pub struct Edge {
    pub source: String,
    pub target: String,
    pub relation: String,
}

#[derive(Deserialize, Default)]
struct RawGraph {
    nodes: Vec<Node>,
    #[serde(alias = "edges")]
    links: Vec<Edge>,
}

#[derive(Default)]
pub struct Graph {
    pub nodes: Vec<Node>,
    pub edges: Vec<Edge>,
    idx: HashMap<String, usize>,
    out: HashMap<String, Vec<usize>>,
    inc: HashMap<String, Vec<usize>>,
    root: PathBuf,
}

/// ((from group, to group), number of edges).
type GroupEdge = ((String, String), usize);

const TYPES: &[&str] = &["class", "interface", "trait", "struct", "enum"];

/// What one graph build did.
pub struct Summary {
    pub files: usize,
    pub symbols: usize,
    pub edges: usize,
    pub ms: u128,
}

impl std::fmt::Display for Summary {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        write!(
            f,
            "Rebuilt the code graph: {} code files, {} symbols, {} edges in {} ms.",
            self.files, self.symbols, self.edges, self.ms
        )
    }
}

/// One build at a time: a build changes the process's working folder.
static BUILD: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Runs graphify-rs on `root` and writes `out/graph.json`. AST only, so no LLM cost.
/// Returns the number of code files.
pub fn index(root: &Path, out: &Path) -> Result<usize> {
    Ok(rebuild(root, out)?.files)
}

/// The code files that the graph indexes, relative to `root`: graphify's code files that git does
/// not ignore. graphify itself skips hidden folders and build folders such as target/ and node_modules/.
/// Changes the working folder to `root`: graphify checks each folder above a path for names such as
/// "secrets", so it must see paths from the root only.
fn code_files(root: &Path) -> Result<Vec<String>> {
    std::env::set_current_dir(root)?;
    let det = graphify_detect::detect(Path::new("."));
    let kept: HashSet<String> = crate::files::list(root).into_iter().collect();
    Ok(det
        .files
        .get(&graphify_detect::FileType::Code)
        .map(|v| {
            v.iter()
                .map(|f| f.replace('\\', "/"))
                .filter(|f| kept.contains(f))
                .collect()
        })
        .unwrap_or_default())
}

/// True for a path that the graph can index: a code file outside hidden and build folders.
/// `rel` is relative to the project root, with / as the separator.
pub fn is_code_path(rel: &str) -> bool {
    let mut parts: Vec<&str> = rel.split('/').collect();
    parts.pop();
    if parts
        .iter()
        .any(|d| d.starts_with('.') || graphify_detect::constants::SKIP_DIRS.contains(d))
    {
        return false;
    }
    graphify_detect::classify_file(Path::new(rel)) == Some(graphify_detect::FileType::Code)
}

/// Builds the graph like `index` and says how big it is and how long it took.
/// The new graph.json replaces the old one in one rename, so a reader never sees half a file.
pub fn rebuild(root: &Path, out: &Path) -> Result<Summary> {
    let _one = BUILD.lock().unwrap_or_else(|e| e.into_inner());
    let start = std::time::Instant::now();
    // graphify-extract records the paths that it gets, so they stay relative to the root.
    let files: Vec<PathBuf> = code_files(root)?.into_iter().map(PathBuf::from).collect();
    let g = graphify_build::build(&[graphify_extract::extract(&files)])?;
    let tmp = out.join(".tmp");
    let written = graphify_export::export_json(&g, &tmp)?;
    fs::rename(&written, out.join("graph.json"))?;
    let _ = fs::remove_dir(&tmp);
    Ok(Summary {
        files: files.len(),
        symbols: g.node_count(),
        edges: g.edge_count(),
        ms: start.elapsed().as_millis(),
    })
}

/// Renders Mermaid with merman. An error means the source is not valid.
pub fn check_mermaid(src: &str) -> Result<String> {
    mermaid_svg(src, false)
}

/// `text_labels` draws labels as SVG text in place of HTML, for renderers without a browser (Typst).
pub fn mermaid_svg(src: &str, text_labels: bool) -> Result<String> {
    use merman::{OperationControl, RenderOutput, RenderRequest, Renderer, SvgRequest};
    let req = SvgRequest {
        pipeline: text_labels.then(merman::svg::SvgPipeline::resvg_safe),
        ..Default::default()
    };
    let out = Renderer::new()
        .render(RenderRequest::svg(src, OperationControl::new(), req))
        .map_err(|e| anyhow!("Mermaid is not valid: {e}"))?;
    match out {
        RenderOutput::Svg(Some(svg)) => Ok(svg.svg().to_string()),
        _ => bail!("Mermaid is not valid: no diagram type found."),
    }
}

fn mid(s: &str) -> String {
    s.chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect()
}

fn q(s: &str) -> String {
    s.replace('"', "'")
}

/// The code of the symbol declared on line `ln`: up to the brace that closes its body, or for Python
/// the lines indented under it. A declaration without a body ends at its semicolon.
fn body(src: &str, ln: usize, ext: &str) -> String {
    let lines: Vec<&str> = src.lines().skip(ln.saturating_sub(1)).take(5000).collect();
    let Some(first) = lines.first() else { return String::new() };
    let indent = |l: &str| l.len() - l.trim_start().len();
    let mut out = vec![*first];
    if ext == "py" {
        let base = indent(first);
        out.extend(lines[1..].iter().take_while(|l| l.trim().is_empty() || indent(l) > base));
        return out.join("\n");
    }
    out.clear();
    let (mut depth, mut opened, mut quote) = (0i32, false, None::<char>);
    for l in &lines {
        out.push(*l);
        let mut chars = l.chars().peekable();
        while let Some(c) = chars.next() {
            match (quote, c) {
                (Some(_), '\\') => {
                    chars.next();
                }
                (Some(q), c) if c == q => quote = None,
                (Some(_), _) => {}
                (None, '"' | '`') => quote = Some(c),
                (None, '/') if chars.peek() == Some(&'/') => break,
                (None, '{') => {
                    depth += 1;
                    opened = true;
                }
                (None, '}') => depth -= 1,
                _ => {}
            }
        }
        if quote == Some('"') {
            quote = None; // a string does not run past its line, except a template literal
        }
        if opened && depth <= 0 || !opened && l.trim_end().ends_with(';') {
            break;
        }
    }
    out.join("\n")
}

/// The line that declares `label`: `ln` when it does, else the nearest declaration of that name. A graph
/// that is older than the code has old line numbers; a print of the wrong lines would raise a false
/// alarm, and a print of nothing is no alarm at all. None when no line declares it.
fn declaration_line(src: &str, ln: usize, label: &str) -> Option<usize> {
    let name = label.trim_start_matches('.').trim_end_matches("()");
    let words = |l: &str| l.split(|c: char| !(c.is_alphanumeric() || c == '_')).filter(|w| !w.is_empty()).map(str::to_string).collect::<Vec<_>>();
    const KEYWORDS: &[&str] = &["fn", "struct", "enum", "trait", "impl", "class", "def", "function", "interface", "type", "const", "let", "var", "func", "record", "mod"];
    let declares = |l: &str| {
        let w = words(l);
        w.iter().any(|x| x == name) && w.iter().any(|x| KEYWORDS.contains(&x.as_str()))
    };
    let lines: Vec<&str> = src.lines().collect();
    if lines.get(ln.checked_sub(1)?).is_some_and(|l| declares(l)) {
        return Some(ln);
    }
    (0..lines.len()).filter(|&i| declares(lines[i])).min_by_key(|&i| i.abs_diff(ln - 1)).map(|i| i + 1)
}

/// A line without the comment at its end. Quotes are followed, so "http://x" stays.
fn uncomment<'a>(l: &'a str, ext: &str) -> &'a str {
    let mut quote = None;
    let b = l.as_bytes();
    for (i, &c) in b.iter().enumerate() {
        match (quote, c) {
            (Some(q), c) if c == q && (i == 0 || b[i - 1] != b'\\') => quote = None,
            (Some(_), _) => {}
            (None, b'"' | b'`') => quote = Some(c),
            (None, b'\'') if ext == "py" => quote = Some(c),
            (None, b'/') if b.get(i + 1) == Some(&b'/') && ext != "py" => return &l[..i],
            (None, b'#') if ext == "py" => return &l[..i],
            _ => {}
        }
    }
    l
}

/// Code lines without blank lines, comments and runs of spaces.
fn normalize(code: &str, ext: &str) -> String {
    code.lines()
        .map(|l| uncomment(l, ext).trim())
        // A block comment's lines; `*x` without a space is a dereference.
        .filter(|l| !l.is_empty() && *l != "*" && !["/*", "* ", "*/", "<!--"].iter().any(|p| l.starts_with(p)))
        .map(|l| l.split_whitespace().collect::<Vec<_>>().join(" "))
        .collect::<Vec<_>>()
        .join("\n")
}

/// FNV-1a: the same hash on every computer and Rust version, unlike std's hasher.
pub fn fnv(s: &str) -> u64 {
    s.bytes().fold(0xcbf29ce484222325, |h, b| (h ^ b as u64).wrapping_mul(0x100000001b3))
}

impl Graph {
    /// Loads graph.json. A missing file gives an empty graph.
    pub fn load(path: &Path, root: &Path) -> Result<Graph> {
        let raw: RawGraph = match fs::read_to_string(path) {
            Ok(s) => serde_json::from_str(&s)?,
            Err(_) => RawGraph::default(),
        };
        let mut g = Graph {
            root: root.into(),
            ..Default::default()
        };
        for mut n in raw.nodes {
            n.source_file = n.source_file.trim_start_matches("./").to_string();
            g.idx.insert(n.id.clone(), g.nodes.len());
            g.nodes.push(n);
        }
        for (i, e) in raw.links.into_iter().enumerate() {
            g.out.entry(e.source.clone()).or_default().push(i);
            g.inc.entry(e.target.clone()).or_default().push(i);
            g.edges.push(e);
        }
        Ok(g)
    }

    pub fn ids(&self) -> HashSet<String> {
        self.idx.keys().cloned().collect()
    }

    pub fn node(&self, id: &str) -> Option<&Node> {
        self.idx.get(id).map(|&i| &self.nodes[i])
    }

    /// What a symlink keeps of the code it points at: "<hash> <name> <file>". The hash covers the
    /// symbol's code (the whole file for a file node) without comments, blank lines and indentation,
    /// so a move or a reformat keeps it and a change of what the code does changes it. None for a
    /// node with no code of its own, such as an import.
    pub fn print(&self, id: &str) -> Option<String> {
        let n = self.node(id)?;
        let src = fs::read_to_string(self.root.join(&n.source_file)).ok()?;
        let ext = n.source_file.rsplit('.').next().unwrap_or("");
        let code = match n.source_location.as_deref() {
            _ if n.node_type == "file" => src,
            Some(l) => body(&src, declaration_line(&src, l.trim_start_matches('L').parse().ok()?, &n.label)?, ext),
            None => return None,
        };
        let name = if n.node_type == "file" { n.source_file.rsplit('/').next().unwrap_or(&n.label) } else { n.label.trim_start_matches('.') };
        Some(format!("{:016x} {} {}", fnv(&normalize(&code, ext)), name.replace(' ', ""), n.source_file))
    }

    fn degree(&self, id: &str) -> usize {
        self.out.get(id).map_or(0, Vec::len) + self.inc.get(id).map_or(0, Vec::len)
    }

    fn outs<'a>(&'a self, id: &str, rel: &'a str) -> impl Iterator<Item = &'a Node> + 'a {
        self.out
            .get(id)
            .into_iter()
            .flatten()
            .map(|&i| &self.edges[i])
            .filter(move |e| e.relation == rel)
            .filter_map(|e| self.node(&e.target))
    }

    fn ins<'a>(&'a self, id: &str, rel: &'a str) -> impl Iterator<Item = &'a Node> + 'a {
        self.inc
            .get(id)
            .into_iter()
            .flatten()
            .map(|&i| &self.edges[i])
            .filter(move |e| e.relation == rel)
            .filter_map(|e| self.node(&e.source))
    }

    fn in_scope(n: &Node, scope: &str) -> bool {
        scope.is_empty() || n.source_file.starts_with(scope)
    }

    fn short(n: &Node) -> String {
        format!(
            "{} [{}] {}{}",
            n.label,
            n.node_type,
            n.source_file,
            n.source_location
                .as_deref()
                .map(|l| format!(":{}", l.trim_start_matches('L')))
                .unwrap_or_default()
        )
    }

    /// Token-budgeted slice of the graph: nodes that match the question words, then their edges.
    pub fn query(&self, question: &str, budget: usize) -> String {
        let words: Vec<String> = question
            .to_lowercase()
            .split(|c: char| !c.is_alphanumeric())
            .filter(|w| {
                w.len() > 2
                    && ![
                        "the", "and", "for", "how", "what", "does", "with", "from", "which",
                        "where", "that", "this",
                    ]
                    .contains(w)
            })
            .map(String::from)
            .collect();
        let mut hits: Vec<(usize, usize, &Node)> = self
            .nodes
            .iter()
            .filter(|n| n.node_type != "module")
            .filter_map(|n| {
                let (l, f) = (n.label.to_lowercase(), n.source_file.to_lowercase());
                let s: usize = words
                    .iter()
                    .map(|w| {
                        3 * usize::from(l.contains(w.as_str()))
                            + usize::from(f.contains(w.as_str()))
                    })
                    .sum();
                (s > 0).then(|| (s, self.degree(&n.id), n))
            })
            .collect();
        hits.sort_by_key(|h| std::cmp::Reverse((h.0, h.1)));
        let limit = budget.max(200) * 4; // ponytail: 4 chars per token, swap in a tokenizer if budgets must be exact
        let mut out = format!("{} matching nodes for: {question}\n", hits.len());
        for (_, _, n) in hits {
            let mut s = format!("\n{} (id {})\n", Self::short(n), n.id);
            for e in self
                .out
                .get(&n.id)
                .into_iter()
                .flatten()
                .map(|&i| &self.edges[i])
                .filter(|e| e.relation != "imports")
                .take(8)
            {
                if let Some(t) = self.node(&e.target) {
                    s += &format!("  -{}-> {} [{}]\n", e.relation, t.label, t.node_type);
                }
            }
            if out.len() + s.len() > limit {
                out += "\n(budget reached)\n";
                break;
            }
            out += &s;
        }
        out
    }

    pub fn node_detail(&self, id: &str) -> Result<Value> {
        let n = self.node(id).ok_or_else(|| {
            anyhow!("Node {id} is not in the graph. Use query_graph to find IDs.")
        })?;
        let list = |it: Box<dyn Iterator<Item = &Node> + '_>| {
            it.take(30)
                .map(|n| json!({"id": n.id, "label": n.label, "type": n.node_type}))
                .collect::<Vec<_>>()
        };
        Ok(json!({
            "id": n.id, "label": n.label, "type": n.node_type, "file": n.source_file,
            "mention": self.mention(n),
            "line": n.source_location.as_deref().map(|l| l.trim_start_matches('L')),
            "callers": list(Box::new(self.ins(id, "calls"))),
            "callees": list(Box::new(self.outs(id, "calls"))),
            "defines": list(Box::new(self.outs(id, "defines"))),
            "defined_in": list(Box::new(self.ins(id, "defines"))),
            "uses": list(Box::new(self.outs(id, "uses"))),
            "used_by": list(Box::new(self.ins(id, "uses"))),
        }))
    }

    /// Where a symbol is, as documents name it: "src/doc.rs ln 131, col 5".
    pub fn location(&self, n: &Node) -> String {
        match self.declaration(n) {
            Some((ln, text)) => {
                format!("{} ln {ln}, col {}", n.source_file, text.len() - text.trim_start().len() + 1)
            }
            None => n.source_file.clone(),
        }
    }

    /// The location as a mention: a Markdown link that the app opens.
    pub fn mention(&self, n: &Node) -> String {
        let label = self.location(n);
        let at = label.replace(" ln ", ":").replace(", col ", ":");
        format!("[{label}](code:{})", at.replace(' ', "%20"))
    }

    /// Symbols that match a query, best first: (name, its location, the target of its mention).
    pub fn find(&self, query: &str, limit: usize) -> Vec<(String, String, String)> {
        let q = query.to_lowercase();
        let mut hits: Vec<(usize, &Node)> = self
            .nodes
            .iter()
            .filter(|n| !matches!(n.node_type.as_str(), "module" | "file") && !n.source_file.is_empty())
            .filter_map(|n| {
                let l = n.label.trim_start_matches('.').to_lowercase();
                let at = l.find(&q)?;
                Some((at.min(1) * 1000 + l.len(), n))
            })
            .collect();
        hits.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.source_file.cmp(&b.1.source_file)));
        hits.into_iter()
            .take(limit)
            .map(|(_, n)| {
                let label = self.location(n);
                let at = label.replace(" ln ", ":").replace(", col ", ":").replace(' ', "%20");
                (n.label.trim_start_matches('.').to_string(), label, format!("code:{at}"))
            })
            .collect()
    }

    /// Line number and text of a symbol's declaration.
    fn declaration(&self, n: &Node) -> Option<(usize, String)> {
        let ln: usize = n.source_location.as_deref()?.trim_start_matches('L').parse().ok()?;
        let src = fs::read_to_string(self.root.join(&n.source_file)).ok()?;
        Some((ln, src.lines().nth(ln.checked_sub(1)?)?.to_string()))
    }

    /// ponytail: by path, name and the attribute above it. Covers Rust, Java, Kotlin, C#, Python, JS, Go.
    fn is_test(&self, n: &Node, lines: &[&str]) -> bool {
        let f = n.source_file.to_lowercase();
        let file = f.rsplit('/').next().unwrap_or(&f);
        let stem = file.split('.').next().unwrap_or(file);
        if f.split('/').any(|d| matches!(d, "test" | "tests" | "__tests__" | "spec"))
            || file.contains(".test.")
            || file.contains(".spec.")
            || stem.starts_with("test_")
            || stem.ends_with("_test")
            || n.source_file.rsplit('/').next().is_some_and(|f| f.contains("Test."))
            || n.source_file.rsplit('/').next().is_some_and(|f| f.contains("Tests."))
        {
            return true;
        }
        let ln = n.source_location.as_deref().and_then(|l| l.trim_start_matches('L').parse::<usize>().ok()).unwrap_or(0);
        lines[..ln.saturating_sub(1).min(lines.len())].iter().rev().take(3).any(|l| {
            let l = l.trim();
            l.starts_with("#[") && l.contains("test]") || ["@Test", "[Test]", "[Fact]", "[Theory]"].iter().any(|a| l.starts_with(a))
        })
    }

    /// Functions and methods in scope: (node, is a test, its declaration line).
    fn functions(&self, scope: &str) -> Vec<(&Node, bool, String)> {
        let mut src: HashMap<&str, String> = HashMap::new();
        let mut out = vec![];
        for n in &self.nodes {
            if !matches!(n.node_type.as_str(), "function" | "method") || !Self::in_scope(n, scope) {
                continue;
            }
            let text = src
                .entry(&n.source_file)
                .or_insert_with(|| fs::read_to_string(self.root.join(&n.source_file)).unwrap_or_default());
            let lines: Vec<&str> = text.lines().collect();
            let decl = n
                .source_location
                .as_deref()
                .and_then(|l| l.trim_start_matches('L').parse::<usize>().ok())
                .and_then(|l| lines.get(l.checked_sub(1)?).copied())
                .unwrap_or("")
                .to_string();
            out.push((n, self.is_test(n, &lines), decl));
        }
        out
    }

    /// Other code can call it. Languages without a keyword for it: every name that does not start with _.
    fn is_public(n: &Node, decl: &str) -> bool {
        let has = |w: &str| decl.split(|c: char| !c.is_alphanumeric()).any(|x| x == w);
        match n.source_file.rsplit('.').next().unwrap_or("") {
            "rs" => has("pub"),
            "java" | "cs" => has("public"),
            "kt" => !has("private") && !has("internal"),
            "ts" | "tsx" | "js" | "jsx" | "mjs" => has("export"),
            "go" => n.label.trim_start_matches('.').starts_with(char::is_uppercase),
            "py" => !n.label.trim_start_matches('.').starts_with('_'),
            _ => false,
        }
    }

    /// Class or interface that defines a method, or the file stem.
    fn owner(&self, n: &Node) -> String {
        self.ins(&n.id, "defines")
            .find(|o| TYPES.contains(&o.node_type.as_str()))
            .map(|o| o.label.clone())
            .unwrap_or_else(|| {
                Path::new(&n.source_file)
                    .file_stem()
                    .map(|s| s.to_string_lossy().into_owned())
                    .unwrap_or_default()
            })
    }

    /// Folder key of a file at `depth` path parts, or its parent folder when the path is shorter.
    fn group(file: &str, depth: usize) -> String {
        let parts: Vec<&str> = file.split('/').collect();
        parts[..depth.min(parts.len().saturating_sub(1)).max(1)].join("/")
    }

    /// Picks the shallowest folder depth that gives at least 3 groups (at most 25).
    fn component_depth(&self, files: &[&Node], scope: &str) -> usize {
        let base = scope
            .trim_end_matches('/')
            .split('/')
            .filter(|s| !s.is_empty())
            .count();
        let mut best = base + 1;
        for d in base + 1..base + 12 {
            let n = files
                .iter()
                .map(|f| Self::group(&f.source_file, d))
                .collect::<HashSet<_>>()
                .len();
            if n > 25 {
                break;
            }
            best = d;
            if n >= 3 {
                break;
            }
        }
        best
    }

    /// Weighted edges between folder groups, from calls and uses.
    fn group_edges(
        &self,
        scope: &str,
        depth: usize,
    ) -> (BTreeMap<String, usize>, Vec<GroupEdge>) {
        let mut sizes = BTreeMap::new();
        for n in self
            .nodes
            .iter()
            .filter(|n| n.node_type == "file" && Self::in_scope(n, scope))
        {
            *sizes.entry(Self::group(&n.source_file, depth)).or_insert(0) += 1;
        }
        let mut w: HashMap<(String, String), usize> = HashMap::new();
        for e in self
            .edges
            .iter()
            .filter(|e| e.relation == "calls" || e.relation == "uses")
        {
            let (Some(a), Some(b)) = (self.node(&e.source), self.node(&e.target)) else {
                continue;
            };
            if !Self::in_scope(a, scope) || !Self::in_scope(b, scope) {
                continue;
            }
            let (ga, gb) = (
                Self::group(&a.source_file, depth),
                Self::group(&b.source_file, depth),
            );
            if ga != gb && sizes.contains_key(&ga) && sizes.contains_key(&gb) {
                *w.entry((ga, gb)).or_insert(0) += 1;
            }
        }
        let mut w: Vec<_> = w.into_iter().collect();
        w.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
        (sizes, w)
    }

    fn flowchart(
        sizes: &BTreeMap<String, usize>,
        edges: &[((String, String), usize)],
        strip: &str,
    ) -> String {
        let mut m = String::from("flowchart LR\n");
        for (g, n) in sizes {
            let name = g.strip_prefix(strip).unwrap_or(g).trim_start_matches('/');
            m += &format!(
                "  {}[\"{}<br/>{} files\"]\n",
                mid(g),
                q(if name.is_empty() { g } else { name }),
                n
            );
        }
        for ((a, b), n) in edges.iter().take(60) {
            m += &format!("  {} -->|{n}| {}\n", mid(a), mid(b));
        }
        m
    }

    /// Mermaid source and the node IDs it cites.
    pub fn diagram(&self, kind: &str, scope: &str) -> Result<(String, Vec<String>)> {
        let files: Vec<&Node> = self
            .nodes
            .iter()
            .filter(|n| n.node_type == "file" && Self::in_scope(n, scope))
            .collect();
        if files.is_empty() && matches!(kind, "component" | "dependency" | "context") {
            bail!(
                "No files in scope {scope:?}. Run `archeture index` or use a path prefix from query_graph."
            );
        }
        let common = common_prefix(&files);
        Ok(match kind {
            "component" => {
                let (s, e) = self.group_edges(scope, self.component_depth(&files, scope));
                (Self::flowchart(&s, &e, &common), vec![])
            }
            "dependency" => {
                let deepest = files
                    .iter()
                    .map(|f| f.source_file.matches('/').count())
                    .max()
                    .unwrap_or(1);
                let (mut s, e) = self.group_edges(scope, deepest);
                // ponytail: keeps the 30 busiest packages; pass a narrower scope for the rest
                let mut busy: Vec<_> = s
                    .keys()
                    .cloned()
                    .map(|k| {
                        (
                            e.iter()
                                .filter(|((a, b), _)| *a == k || *b == k)
                                .map(|x| x.1)
                                .sum::<usize>(),
                            k,
                        )
                    })
                    .collect();
                busy.sort_by(|a, b| b.cmp(a));
                let keep: HashSet<String> = busy.into_iter().take(30).map(|x| x.1).collect();
                s.retain(|k, _| keep.contains(k));
                let e: Vec<_> = e
                    .into_iter()
                    .filter(|((a, b), _)| keep.contains(a) && keep.contains(b))
                    .collect();
                (Self::flowchart(&s, &e, &common), vec![])
            }
            "context" => (self.context(scope), vec![]),
            "class" => self.class_diagram(scope)?,
            "sequence" => self.sequence(scope)?,
            "dfd" => (self.dfd(scope)?.mermaid(), vec![]),
            _ => bail!(
                "Diagram kind {kind} is not valid. Use context, component, dependency, class, sequence or dfd."
            ),
        })
    }

    /// Context diagram: the system, its users and the external packages it imports.
    fn context(&self, scope: &str) -> String {
        let internal: HashSet<&str> = self
            .nodes
            .iter()
            .filter(|n| n.node_type != "module")
            .map(|n| n.label.as_str())
            .collect();
        let mut ext: BTreeMap<String, usize> = BTreeMap::new();
        for n in self
            .nodes
            .iter()
            .filter(|n| n.node_type == "module" && Self::in_scope(n, scope))
        {
            let l = n.label.trim_matches(|c| c == '"' || c == '\'');
            let last = l.rsplit(['.', ':', '/']).next().unwrap_or(l);
            if l.starts_with('.')
                || l.starts_with("crate::")
                || l.starts_with("super::")
                || internal.contains(last)
            {
                continue;
            }
            let key = if l.starts_with('@') {
                l.splitn(3, '/').take(2).collect::<Vec<_>>().join("/")
            } else if l.contains("::") {
                l.split("::").next().unwrap_or(l).to_string()
            } else if l.contains('.') && !l.contains('/') {
                // Reverse-domain names (com.acme, java.util) group by two parts, the rest (lombok) by one.
                let first = l.split('.').next().unwrap_or(l);
                let two = [
                    "com",
                    "org",
                    "net",
                    "io",
                    "dev",
                    "me",
                    "edu",
                    "gov",
                    "co",
                    "tools",
                    "java",
                    "javax",
                    "jakarta",
                    "kotlin",
                    "kotlinx",
                    "android",
                    "androidx",
                    "System",
                    "Microsoft",
                ]
                .contains(&first);
                l.splitn(3, '.')
                    .take(if two { 2 } else { 1 })
                    .collect::<Vec<_>>()
                    .join(".")
            } else {
                l.split('/').next().unwrap_or(l).to_string()
            };
            *ext.entry(key).or_insert(0) += 1;
        }
        let mut ext: Vec<_> = ext.into_iter().collect();
        ext.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
        let name = Path::new(&self.root)
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or("System".into());
        let mut m = format!(
            "flowchart LR\n  user[\"User or client system\"]\n  sys([\"{}\"])\n  user -->|uses| sys\n",
            q(&name)
        );
        // ponytail: the 12 most imported external packages; the agent adds real external systems from the docs.
        for (k, n) in ext.iter().take(12) {
            m += &format!(
                "  ext_{}[\"{}<br/>{n} imports\"]\n  sys --> ext_{}\n",
                mid(k),
                q(k),
                mid(k)
            );
        }
        m
    }

    /// UML class diagram: classes and interfaces with methods, generalization, realization and association.
    fn class_diagram(&self, scope: &str) -> Result<(String, Vec<String>)> {
        let mut cls: Vec<&Node> = self
            .nodes
            .iter()
            .filter(|n| TYPES.contains(&n.node_type.as_str()) && Self::in_scope(n, scope))
            .collect();
        if cls.is_empty() {
            bail!("No classes or interfaces in scope {scope:?}.");
        }
        // Types in an inheritance pair come first, so the diagram shows hierarchies, then the busiest types.
        let labels: HashSet<&str> = cls.iter().map(|n| n.label.as_str()).collect();
        let mut inh: HashSet<String> = HashSet::new();
        for c in &cls {
            for (b, _) in self
                .bases(c)
                .into_iter()
                .filter(|(b, _)| labels.contains(b.as_str()))
            {
                inh.insert(b);
                inh.insert(c.label.clone());
            }
        }
        cls.sort_by(|a, b| {
            (inh.contains(&b.label), self.degree(&b.id))
                .cmp(&(inh.contains(&a.label), self.degree(&a.id)))
                .then(a.label.cmp(&b.label))
        });
        let mut seen = HashSet::new();
        cls.retain(|n| seen.insert(n.label.clone())); // same name in two packages: keep the busier one
        cls.truncate(25); // ponytail: 25 busiest types stay readable; narrow the scope for more
        let by_label: HashMap<&str, &Node> = cls.iter().map(|n| (n.label.as_str(), *n)).collect();
        let mut m = String::from("classDiagram\n");
        for c in &cls {
            m += &format!("  class {} {{\n", mid(&c.label));
            if c.node_type != "class" {
                m += &format!("    <<{}>>\n", c.node_type);
            }
            let mut methods: Vec<String> = self
                .outs(&c.id, "defines")
                .filter(|n| n.node_type == "method")
                .map(|n| n.label.trim_start_matches('.').to_string())
                .collect();
            methods.dedup();
            for meth in methods.iter().take(8) {
                m += &format!("    +{}\n", mid(meth.trim_end_matches("()")) + "()");
            }
            if methods.len() > 8 {
                m += &format!("    +{}_more_methods()\n", methods.len() - 8);
            }
            m += "  }\n";
        }
        let mut linked = HashSet::new();
        for c in &cls {
            for (base, implements) in self.bases(c) {
                let Some(b) = by_label.get(base.as_str()) else {
                    continue;
                };
                let real = implements
                    || (b.node_type == "interface" || b.node_type == "trait")
                        && c.node_type == "class";
                m += &format!(
                    "  {} {} {}\n",
                    mid(&b.label),
                    if real { "<|.." } else { "<|--" },
                    mid(&c.label)
                );
                linked.insert((c.label.clone(), b.label.clone()));
            }
        }
        let mut assoc = BTreeMap::new();
        for c in &cls {
            let members = std::iter::once(*c).chain(self.outs(&c.id, "defines"));
            for t in members.flat_map(|n| self.outs(&n.id, "uses")) {
                if t.label != c.label
                    && by_label.contains_key(t.label.as_str())
                    && !linked.contains(&(c.label.clone(), t.label.clone()))
                {
                    *assoc.entry((c.label.clone(), t.label.clone())).or_insert(0) += 1;
                }
            }
        }
        for ((a, b), _) in assoc.iter().take(40) {
            m += &format!("  {} --> {}\n", mid(a), mid(b));
        }
        Ok((m, cls.iter().map(|n| n.id.clone()).collect()))
    }

    /// Base types from the declaration line, as (name, is "implements").
    /// ponytail: graphify-rs emits no inheritance edges, so this reads the declaration. Covers Java, Kotlin,
    /// C#, TypeScript and Python. Rust `impl Trait for Type` blocks are not covered.
    fn bases(&self, n: &Node) -> Vec<(String, bool)> {
        let Some(line) = n
            .source_location
            .as_deref()
            .and_then(|l| l.trim_start_matches('L').parse::<usize>().ok())
        else {
            return vec![];
        };
        let Ok(text) = fs::read_to_string(self.root.join(&n.source_file)) else {
            return vec![];
        };
        let decl = text
            .lines()
            .skip(line.saturating_sub(1))
            .take(6)
            .collect::<Vec<_>>()
            .join(" ");
        let decl = decl.split('{').next().unwrap_or("");
        let word = |c: Option<char>| c.is_some_and(|c| c.is_alphanumeric() || c == '_');
        let Some(at) = decl
            .match_indices(n.label.as_str())
            .map(|(i, _)| i)
            .find(|&i| {
                !word(decl[..i].chars().last()) && !word(decl[i + n.label.len()..].chars().next())
            })
        else {
            return vec![];
        };
        let after = skip_generics(decl[at + n.label.len()..].trim_start());
        let names = |s: &str| -> Vec<String> {
            split_top(s)
                .into_iter()
                .map(|t| {
                    let t = t.trim().split(['<', '(', ' ']).next().unwrap_or("");
                    t.rsplit('.').next().unwrap_or("").to_string()
                })
                .filter(|t| t.chars().next().is_some_and(char::is_uppercase))
                .collect()
        };
        let mut out = vec![];
        if let Some((_, rest)) = after.split_once("extends ") {
            out.extend(
                names(rest.split(" implements ").next().unwrap_or(""))
                    .into_iter()
                    .map(|b| (b, false)),
            );
        }
        if let Some((_, rest)) = after.split_once("implements ") {
            out.extend(names(rest).into_iter().map(|b| (b, true)));
        }
        if out.is_empty() {
            if let Some(r) = after.strip_prefix('(') {
                out.extend(
                    names(r.split(')').next().unwrap_or(""))
                        .into_iter()
                        .map(|b| (b, false)),
                );
            } else if let Some(r) = after.strip_prefix(':') {
                out.extend(
                    names(r.trim_end_matches(':'))
                        .into_iter()
                        .map(|b| (b, false)),
                );
            }
        }
        out
    }

    /// Sequence diagram from a function or method: follows calls breadth first, 3 levels, 25 messages.
    fn sequence(&self, entry: &str) -> Result<(String, Vec<String>)> {
        let start = self
            .node(entry)
            .or_else(|| {
                self.nodes
                    .iter()
                    .filter(|n| {
                        n.label.trim_start_matches('.').trim_end_matches("()")
                            == entry.trim_end_matches("()")
                    })
                    .max_by_key(|n| self.degree(&n.id))
            })
            .ok_or_else(|| {
                anyhow!("Entry {entry} is not in the graph. Pass a method or function ID as scope.")
            })?;
        let mut m = String::from("sequenceDiagram\n");
        let mut seen = HashSet::from([start.id.clone()]);
        let mut cites = vec![start.id.clone()];
        let mut todo = VecDeque::from([(start, 0)]);
        let mut msgs = 0;
        while let Some((n, d)) = todo.pop_front() {
            if d >= 3 || msgs >= 25 {
                break;
            }
            for t in self
                .outs(&n.id, "calls")
                .filter(|t| t.node_type == "method" || t.node_type == "function")
            {
                if msgs >= 25 {
                    break;
                }
                m += &format!(
                    "  {}->>{}: {}\n",
                    mid(&self.owner(n)),
                    mid(&self.owner(t)),
                    q(t.label.trim_start_matches('.'))
                );
                msgs += 1;
                if seen.insert(t.id.clone()) {
                    cites.push(t.id.clone());
                    todo.push_back((t, d + 1));
                }
            }
        }
        if msgs == 0 {
            bail!("{} makes no calls in the graph.", start.label);
        }
        Ok((m, cites))
    }

    /// Table rows. The first row is the header.
    pub fn table(&self, kind: &str, scope: &str) -> Result<Vec<Vec<String>>> {
        Ok(match kind {
            "module" => {
                let mut rows: BTreeMap<String, [usize; 4]> = BTreeMap::new();
                for n in self.nodes.iter().filter(|n| Self::in_scope(n, scope)) {
                    let i = match n.node_type.as_str() {
                        "file" => 0,
                        "class" | "struct" | "enum" => 1,
                        "interface" | "trait" => 2,
                        "function" | "method" => 3,
                        _ => continue,
                    };
                    rows.entry(Self::group(&n.source_file, 99)).or_default()[i] += 1;
                }
                let mut t = vec![vec![
                    "Package".into(),
                    "Files".into(),
                    "Classes".into(),
                    "Interfaces".into(),
                    "Functions".into(),
                ]];
                t.extend(rows.into_iter().map(|(k, v)| {
                    std::iter::once(k)
                        .chain(v.iter().map(ToString::to_string))
                        .collect()
                }));
                t
            }
            "interfaces" => {
                let ifs: Vec<&Node> = self
                    .nodes
                    .iter()
                    .filter(|n| {
                        (n.node_type == "interface" || n.node_type == "trait")
                            && Self::in_scope(n, scope)
                    })
                    .collect();
                let mut impls: HashMap<&str, Vec<&str>> = HashMap::new();
                for c in self
                    .nodes
                    .iter()
                    .filter(|n| n.node_type == "class" && Self::in_scope(n, scope))
                {
                    for (b, _) in self.bases(c) {
                        if let Some(i) = ifs.iter().find(|i| i.label == b) {
                            impls
                                .entry(i.label.as_str())
                                .or_default()
                                .push(c.label.as_str());
                        }
                    }
                }
                let mut t = vec![vec![
                    "Interface".into(),
                    "File".into(),
                    "Operations".into(),
                    "Implemented by".into(),
                ]];
                for i in ifs {
                    let ops: Vec<String> = self
                        .outs(&i.id, "defines")
                        .map(|m| m.label.trim_start_matches('.').to_string())
                        .collect();
                    t.push(vec![
                        i.label.clone(),
                        i.source_file.clone(),
                        ops.join(", "),
                        impls
                            .get(i.label.as_str())
                            .map(|v| v.join(", "))
                            .unwrap_or_default(),
                    ]);
                }
                t
            }
            "stride" => self.dfd(scope)?.stride(),
            "assets" => {
                let d = self.dfd(scope)?;
                let mut t = vec![
                    ["Asset", "Sensitivity", "Location"]
                        .map(String::from)
                        .to_vec(),
                ];
                t.extend(d.stores.iter().map(|s| {
                    vec![
                        format!("Data held by {s}"),
                        "?".into(),
                        format!("{s} (data store)"),
                    ]
                }));
                t.extend(d.entry.iter().map(|s| {
                    vec![
                        format!("Requests handled by {s}"),
                        "?".into(),
                        format!("{s} (entry point)"),
                    ]
                }));
                t
            }
            "tests" => {
                let row = |a: &str, b: &str, c: &str| vec![a.to_string(), b.to_string(), c.to_string()];
                let mut t = vec![row("Test", "Location", "Calls")];
                for (n, test, _) in self.functions(scope) {
                    let calls: Vec<String> = self
                        .outs(&n.id, "calls")
                        .take(4)
                        .map(|c| c.label.trim_start_matches('.').to_string())
                        .collect();
                    if test {
                        t.push(row(n.label.trim_start_matches('.'), &self.mention(n), &calls.join(", ")));
                    }
                }
                t
            }
            "untested" => {
                let fns = self.functions(scope);
                let tests: HashSet<&str> = fns.iter().filter(|f| f.1).map(|f| f.0.id.as_str()).collect();
                let mut t = vec![["Function without a test", "Location", "Callers"].map(String::from).to_vec()];
                for (n, test, decl) in &fns {
                    let tested = self.ins(&n.id, "calls").any(|c| tests.contains(c.id.as_str()));
                    if !test && !tested && Self::is_public(n, decl) {
                        t.push(vec![
                            n.label.trim_start_matches('.').to_string(),
                            self.mention(n),
                            self.ins(&n.id, "calls").count().to_string(),
                        ]);
                    }
                }
                t
            }
            "traceability" | "test_traceability" => bail!(
                "The traceability table needs the document. Call generate_table on a block, not the graph alone."
            ),
            _ => bail!(
                "Table kind {kind} is not valid. Use module, interfaces, stride, assets, traceability, tests, untested or test_traceability."
            ),
        })
    }
}

/// Data flow diagram elements from component groups.
/// ponytail: classifies groups by name (persistence, repository, api, controller ...). The agent corrects it with write_diagram.
pub struct Dfd {
    pub procs: Vec<String>,
    pub stores: Vec<String>,
    pub entry: Vec<String>,
    pub flows: Vec<(String, String, usize)>,
}

const STORE_WORDS: &[&str] = &[
    "persist",
    "repo",
    "db",
    "dao",
    "store",
    "storage",
    "cache",
    "migration",
    "database",
    "sql",
];
const ENTRY_WORDS: &[&str] = &[
    "api",
    "controller",
    "web",
    "http",
    "rest",
    "interfaces",
    "handler",
    "route",
    "cli",
    "ui",
    "server",
    "endpoint",
];

impl Graph {
    pub fn dfd(&self, scope: &str) -> Result<Dfd> {
        let files: Vec<&Node> = self
            .nodes
            .iter()
            .filter(|n| n.node_type == "file" && Self::in_scope(n, scope))
            .collect();
        if files.is_empty() {
            bail!("No files in scope {scope:?}.");
        }
        let common = common_prefix(&files);
        let (sizes, edges) = self.group_edges(scope, self.component_depth(&files, scope));
        let name = |g: &str| {
            let n = g.strip_prefix(&common).unwrap_or(g).trim_start_matches('/');
            if n.is_empty() {
                g.to_string()
            } else {
                n.to_string()
            }
        };
        let has = |g: &str, words: &[&str]| {
            let last = g.rsplit('/').next().unwrap_or(g).to_lowercase();
            words.iter().any(|w| last.contains(w))
        };
        let mut d = Dfd {
            procs: vec![],
            stores: vec![],
            entry: vec![],
            flows: vec![],
        };
        for g in sizes.keys() {
            if has(g, STORE_WORDS) {
                d.stores.push(name(g));
            } else {
                d.procs.push(name(g));
                if has(g, ENTRY_WORDS) {
                    d.entry.push(name(g));
                }
            }
        }
        if d.entry.is_empty() {
            d.entry = d.procs.iter().take(1).cloned().collect();
        }
        d.flows = edges
            .iter()
            .take(40)
            .map(|((a, b), n)| (name(a), name(b), *n))
            .collect();
        Ok(d)
    }
}

impl Dfd {
    pub fn mermaid(&self) -> String {
        let mut m = String::from("flowchart LR\n  ext_user[\"User or client system\"]\n");
        if !self.stores.is_empty() {
            m += "  ext_db[(\"Database server\")]\n";
        }
        m += "  subgraph tb[\"Trust boundary: application process\"]\n";
        for p in &self.procs {
            m += &format!("    p_{}([\"{}\"])\n", mid(p), q(p));
        }
        for s in &self.stores {
            m += &format!("    p_{}[(\"{}\")]\n", mid(s), q(s));
        }
        m += "  end\n";
        for e in &self.entry {
            m += &format!(
                "  ext_user -->|request| p_{}\n  p_{} -->|response| ext_user\n",
                mid(e),
                mid(e)
            );
        }
        for s in &self.stores {
            m += &format!("  p_{} <-->|SQL| ext_db\n", mid(s));
        }
        for (a, b, _) in &self.flows {
            m += &format!("  p_{} --> p_{}\n", mid(a), mid(b));
        }
        m += "  style tb stroke-dasharray: 5 5\n";
        m
    }

    /// STRIDE per element: which threat categories apply to each DFD element.
    pub fn stride(&self) -> Vec<Vec<String>> {
        let mut t = vec![
            ["Element", "Type", "S", "T", "R", "I", "D", "E"]
                .map(String::from)
                .to_vec(),
        ];
        let mut row = |name: String, kind: &str, applies: &str| {
            let mut r = vec![name, kind.to_string()];
            r.extend("STRIDE".chars().map(|c| {
                if applies.contains(c) {
                    "●".to_string()
                } else {
                    String::new()
                }
            }));
            t.push(r);
        };
        row("User or client system".into(), "External entity", "SR");
        if !self.stores.is_empty() {
            row("Database server".into(), "Data store", "TRID");
        }
        for p in &self.procs {
            row(p.clone(), "Process", "STRIDE");
        }
        for s in &self.stores {
            row(s.clone(), "Process (data access)", "STRIDE");
        }
        for e in &self.entry {
            row(format!("User ↔ {e}"), "Data flow (crosses boundary)", "TID");
        }
        for s in &self.stores {
            row(
                format!("{s} ↔ Database server"),
                "Data flow (crosses boundary)",
                "TID",
            );
        }
        t
    }
}

/// Traceability rows: each concern from §2 against the sections and components that mention it.
pub fn traceability(
    concerns: &[String],
    sections: &[(String, String)],
    components: &[String],
) -> Vec<Vec<String>> {
    let mut t = vec![
        ["Requirement", "Satisfied by", "View"]
            .map(String::from)
            .to_vec(),
    ];
    for c in concerns {
        let words: Vec<String> = c
            .to_lowercase()
            .split(|ch: char| !ch.is_alphanumeric())
            .filter(|w| w.len() > 3)
            .map(String::from)
            .collect();
        let need = words.len().div_ceil(2).max(1);
        let hits = |text: &str| words.iter().filter(|w| text.contains(w.as_str())).count() >= need;
        // A component matches when a concern word and the component's folder name contain one another ("journals", "journal").
        let comps: Vec<&str> = components
            .iter()
            .filter(|g| {
                let seg = g.rsplit('/').next().unwrap_or(g).to_lowercase();
                seg.len() > 3
                    && words
                        .iter()
                        .any(|w| w.contains(&seg) || seg.contains(w.as_str()))
            })
            .map(String::as_str)
            .collect();
        let views: Vec<&str> = sections
            .iter()
            .filter(|(head, body)| !head.starts_with("2 ") && !head.starts_with("A ") && hits(body))
            .map(|(h, _)| h.as_str())
            .collect();
        t.push(vec![
            c.clone(),
            if comps.is_empty() {
                "gap".into()
            } else {
                comps.join(", ")
            },
            if views.is_empty() {
                "gap".into()
            } else {
                views.join(", ")
            },
        ]);
    }
    t
}

fn common_prefix(files: &[&Node]) -> String {
    let mut parts: Vec<&str> = files
        .first()
        .map(|f| f.source_file.split('/').collect())
        .unwrap_or_default();
    parts.pop();
    for f in files {
        let p: Vec<&str> = f.source_file.split('/').collect();
        let n = parts.iter().zip(&p).take_while(|(a, b)| a == b).count();
        parts.truncate(n.min(p.len().saturating_sub(1)));
    }
    parts.join("/")
}

fn skip_generics(s: &str) -> &str {
    if !s.starts_with('<') {
        return s;
    }
    let mut depth = 0;
    for (i, c) in s.char_indices() {
        match c {
            '<' => depth += 1,
            '>' => {
                depth -= 1;
                if depth == 0 {
                    return s[i + 1..].trim_start();
                }
            }
            _ => {}
        }
    }
    s
}

/// Splits on commas outside angle brackets and parentheses.
fn split_top(s: &str) -> Vec<&str> {
    let (mut out, mut depth, mut start) = (vec![], 0i32, 0);
    for (i, c) in s.char_indices() {
        match c {
            '<' | '(' => depth += 1,
            '>' | ')' => depth -= 1,
            ',' if depth == 0 => {
                out.push(&s[start..i]);
                start = i + 1;
            }
            _ => {}
        }
    }
    out.push(&s[start..]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture(name: &str) -> Graph {
        let root =
            std::env::temp_dir().join(format!("archeture-graph-{name}-{}", std::process::id()));
        fs::create_dir_all(root.join("src")).unwrap();
        fs::write(
            root.join("src/Part.java"),
            "public interface Part {\n double getCost();\n}\n",
        )
        .unwrap();
        fs::write(
            root.join("src/Bolt.java"),
            "public class Bolt implements Part {\n}\n",
        )
        .unwrap();
        fs::write(
            root.join("src/Assembly.java"),
            "public class Assembly\n    extends Base implements Part, Comparable<Assembly> {\n}\n",
        )
        .unwrap();
        let n = |id: &str, label: &str, t: &str, f: &str| json!({"id": id, "label": label, "node_type": t, "source_file": f, "source_location": "L1"});
        let e = |s: &str, t: &str, r: &str| json!({"source": s, "target": t, "relation": r});
        let g = json!({
            "nodes": [n("part", "Part", "interface", "src/Part.java"), n("bolt", "Bolt", "class", "src/Bolt.java"),
                      n("asm", "Assembly", "class", "src/Assembly.java"), n("cost", ".getCost()", "method", "src/Part.java"),
                      n("asm_add", ".addPart()", "method", "src/Assembly.java")],
            "links": [e("part", "cost", "defines"), e("asm", "asm_add", "defines"), e("asm_add", "part", "uses"), e("asm_add", "cost", "calls")]
        });
        fs::write(root.join("graph.json"), g.to_string()).unwrap();
        Graph::load(&root.join("graph.json"), &root).unwrap()
    }

    #[test]
    fn class_diagram_has_uml_relations_and_renders() {
        let g = fixture("class");
        let (m, cites) = g.diagram("class", "").unwrap();
        assert!(m.contains("<<interface>>"), "{m}");
        assert!(m.contains("Part <|.. Bolt"), "{m}");
        assert!(m.contains("Part <|.. Assembly"), "{m}");
        assert!(m.contains("+getCost()"), "{m}");
        assert_eq!(cites.len(), 3);
        check_mermaid(&m).unwrap();
    }

    #[test]
    fn dfd_and_stride() {
        let d = Dfd {
            procs: vec!["api".into(), "core".into()],
            stores: vec!["persistence".into()],
            entry: vec!["api".into()],
            flows: vec![("api".into(), "core".into(), 3)],
        };
        let m = d.mermaid();
        assert!(m.contains("stroke-dasharray"), "{m}");
        check_mermaid(&m).unwrap();
        let s = d.stride();
        assert_eq!(
            s[1],
            [
                "User or client system",
                "External entity",
                "●",
                "",
                "●",
                "",
                "",
                ""
            ]
        );
        let t = traceability(
            &["Audit trail for posted journals".into()],
            &[(
                "4.3 Logical view".into(),
                "the journal keeps an audit trail".into(),
            )],
            &["core/journal".into()],
        );
        assert_eq!(
            t[1],
            [
                "Audit trail for posted journals",
                "core/journal",
                "4.3 Logical view"
            ]
        );
    }

    #[test]
    fn sequence_and_bad_mermaid() {
        let g = fixture("seq");
        let (m, _) = g.diagram("sequence", "addPart").unwrap();
        assert!(m.contains("Assembly->>Part: getCost()"), "{m}");
        check_mermaid(&m).unwrap();
        assert!(
            check_mermaid("flowchart LR\n  A -->").is_err()
                || check_mermaid("not a diagram").is_err()
        );
    }

    #[test]
    fn tests_and_untested_functions() {
        let root = std::env::temp_dir().join(format!("archeture-graph-tests-{}", std::process::id()));
        fs::create_dir_all(root.join("src")).unwrap();
        fs::write(root.join("src/a.rs"), "pub fn one() {}\npub fn two() {}\nfn three() {}\n#[test]\n    fn checks_one() {}\n").unwrap();
        let n = |id: &str, l: u32| json!({"id": id, "label": format!("{id}()"), "node_type": "function", "source_file": "src/a.rs", "source_location": format!("L{l}")});
        let g = json!({"nodes": [n("one", 1), n("two", 2), n("three", 3), n("checks_one", 5)], "links": [{"source": "checks_one", "target": "one", "relation": "calls"}]});
        fs::write(root.join("graph.json"), g.to_string()).unwrap();
        let g = Graph::load(&root.join("graph.json"), &root).unwrap();
        let t = g.table("tests", "").unwrap();
        assert_eq!(t[1..], [["checks_one()", "[src/a.rs ln 5, col 5](code:src/a.rs:5:5)", "one()"].map(String::from).to_vec()]);
        let t = g.table("untested", "").unwrap();
        assert_eq!(t[1..], [["two()", "[src/a.rs ln 2, col 1](code:src/a.rs:2:1)", "0"].map(String::from).to_vec()]);
    }

    #[test]
    fn code_paths_skip_hidden_and_build_folders() {
        assert!(is_code_path("src/main.rs"));
        assert!(is_code_path("web/src/App.tsx"));
        assert!(!is_code_path("README.md"));
        assert!(!is_code_path(".archeture/blocks/blk_1.md"));
        assert!(!is_code_path("target/debug/build/x.rs"));
        assert!(!is_code_path("web/node_modules/a/index.js"));
        assert!(!is_code_path(".git/hooks/pre-commit.py"));
    }

    /// A graph of one file, with a symbol at each (id, line), for symlink prints.
    fn print_graph(name: &str, file: &str, src: &str, syms: &[(&str, u32)]) -> (PathBuf, Graph) {
        let root = std::env::temp_dir().join(format!("archeture-print-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("src")).unwrap();
        fs::write(root.join(file), src).unwrap();
        let mut nodes: Vec<Value> = syms.iter().map(|(id, l)| json!({"id": id, "label": format!("{id}()"), "node_type": "function", "source_file": file, "source_location": format!("L{l}")})).collect();
        nodes.push(json!({"id": "file", "label": "a", "node_type": "file", "source_file": file}));
        nodes.push(json!({"id": "import", "label": "std", "node_type": "module", "source_file": file}));
        fs::write(root.join("graph.json"), json!({"nodes": nodes, "links": []}).to_string()).unwrap();
        let g = Graph::load(&root.join("graph.json"), &root).unwrap();
        (root, g)
    }
    fn hash(g: &Graph, id: &str) -> String {
        g.print(id).unwrap().split(' ').next().unwrap().to_string()
    }

    const WRITE: &str = "pub fn write(rev: u64) -> bool {\n    if rev != 3 {\n        return false;\n    }\n    true\n}\n\nfn other() {\n    let x = 1;\n}\n";

    #[test]
    fn print_names_the_code_and_ignores_moves_comments_and_layout() {
        let (_, g) = print_graph("same", "src/a.rs", WRITE, &[("write", 1), ("other", 8)]);
        let p = g.print("write").unwrap();
        assert!(p.ends_with(" write() src/a.rs"), "{p}");
        let before = hash(&g, "write");
        // Moved down by a refactor above it: the line changes, the code does not.
        let moved = format!("use std::fs;\n\n/// Docs.\n{WRITE}");
        let (_, g2) = print_graph("moved", "src/a.rs", &moved, &[("write", 4)]);
        assert_eq!(hash(&g2, "write"), before);
        // Reindented, comments added and changed, blank lines: still the same code.
        let tidy = "pub fn write(rev: u64) -> bool {   // checks the rev\n\n        if rev != 3 {\n  /* old */\n            return false; // refuse\n        }\n        true\n}\n";
        let (_, g3) = print_graph("tidy", "src/a.rs", tidy, &[("write", 1)]);
        assert_eq!(hash(&g3, "write"), before);
    }

    #[test]
    fn print_changes_when_what_the_code_does_changes() {
        let (_, g) = print_graph("base", "src/a.rs", WRITE, &[("write", 1), ("other", 8)]);
        let (w, o) = (hash(&g, "write"), hash(&g, "other"));
        // The rev check is gone: same name, other behavior.
        let lax = WRITE.replace("    if rev != 3 {\n        return false;\n    }\n", "    let _ = rev;\n");
        let (_, g2) = print_graph("lax", "src/a.rs", &lax, &[("write", 1), ("other", 6)]);
        assert_ne!(hash(&g2, "write"), w);
        // The function next to it did not change, so its print stays.
        assert_eq!(hash(&g2, "other"), o);
        // A changed signature is a change too.
        let (_, g3) = print_graph("sig", "src/a.rs", &WRITE.replace("rev: u64", "rev: u32"), &[("write", 1)]);
        assert_ne!(hash(&g3, "write"), w);
    }

    #[test]
    fn print_follows_strings_python_and_bodyless_declarations() {
        // Braces and // in strings do not end the body early.
        let src = "fn url() -> String {\n    let u = \"http://x/{id}\";\n    format!(\"{u}}\")\n}\nfn next() {}\n";
        let (_, g) = print_graph("str", "src/a.rs", src, &[("url", 1)]);
        let (_, g2) = print_graph("str2", "src/a.rs", &src.replace("fn next() {}", "fn next() { 1 }"), &[("url", 1)]);
        assert_eq!(hash(&g, "url"), hash(&g2, "url"));
        // Python: the indented lines; # comments do not count.
        let py = "def a(x):\n    # doubles\n    return x * 2\n\ndef b():\n    pass\n";
        let (_, g) = print_graph("py", "src/a.py", py, &[("a", 1)]);
        let (_, g2) = print_graph("py2", "src/a.py", &py.replace("# doubles", "# twice"), &[("a", 1)]);
        let (_, g3) = print_graph("py3", "src/a.py", &py.replace("x * 2", "x * 3"), &[("a", 1)]);
        assert_eq!(hash(&g, "a"), hash(&g2, "a"));
        assert_ne!(hash(&g, "a"), hash(&g3, "a"));
        // A declaration without a body ends at its semicolon.
        let decl = "pub trait T {\n    fn go(&self) -> u8;\n    fn stop(&self);\n}\n";
        let (_, g) = print_graph("decl", "src/a.rs", decl, &[("go", 2)]);
        let (_, g2) = print_graph("decl2", "src/a.rs", &decl.replace("fn stop(&self);", "fn stop(&self, n: u8);"), &[("go", 2)]);
        assert_eq!(hash(&g, "go"), hash(&g2, "go"));
    }

    #[test]
    fn print_of_files_imports_and_missing_code() {
        let (root, g) = print_graph("kinds", "src/a.rs", WRITE, &[("write", 1)]);
        assert!(g.print("file").unwrap().ends_with(" a.rs src/a.rs"));
        assert_eq!(g.print("import"), None, "an import has no code of its own");
        assert_eq!(g.print("nope"), None);
        fs::remove_file(root.join("src/a.rs")).unwrap();
        assert_eq!(g.print("write"), None, "the file is gone");
    }


    #[test]
    fn print_survives_a_graph_older_than_the_code() {
        let (_, fresh) = print_graph("fresh", "src/a.rs", WRITE, &[("write", 1), ("other", 8)]);
        // 30 lines were added above; the graph still says line 1 and line 8.
        let moved = format!("{}{WRITE}", "// spacer\n".repeat(30));
        let (_, stale) = print_graph("stale", "src/a.rs", &moved, &[("write", 1), ("other", 8)]);
        assert_eq!(hash(&stale, "write"), hash(&fresh, "write"));
        assert_eq!(hash(&stale, "other"), hash(&fresh, "other"));
        // The symbol is not in the file any more: no print, so no alarm from the wrong lines.
        let (_, gone) = print_graph("gone", "src/a.rs", &moved.replace("fn other()", "fn renamed()"), &[("other", 8)]);
        assert_eq!(gone.print("other"), None);
    }

}
