//! MCP server on stdio. The agent sees only these tools. Each write changes one block.
//! ponytail: hand-rolled JSON-RPC (about 60 lines) in place of rmcp. Switch to rmcp when the
//! server needs resources, prompts or a second transport.

use crate::doc::{Block, Doc, check_render_type, md_table};
use crate::graph::{Graph, check_mermaid};
use crate::local::Local;
use crate::store::Store;
use anyhow::{Result, anyhow, bail};
use serde_json::{Value, json};
use std::io::{BufRead, Write};
use std::path::PathBuf;

/// The tools of a reader: a client that runs `archeture mcp` without --doc in a project with several documents.
const READ_TOOLS: &[&str] = &["doc_graph", "get_outline", "get_block", "query_graph", "rebuild_graph", "read_file", "get_node", "get_guide", "define_term"];

/// The tools for a document of `kind`. An empty kind: a reader, with the read tools only.
fn tools(kind: &str) -> Value {
    let s = |t: &str, d: &str| json!({"type": t, "description": d});
    let rev = s(
        "integer",
        "The block's rev from get_block or get_outline. A stale rev is refused with the current content.",
    );
    let id = s("string", "Block ID, for example blk_4f2a");
    let scope = s(
        "string",
        "Path prefix to limit the graph, for example src/core/. Empty means the whole repo. For sequence: a method or function ID or name.",
    );
    let force = s(
        "boolean",
        "Overwrite a block that the user edited (pinned). Default false.",
    );
    let tool = |name: &str, desc: &str, props: Value, req: &[&str]| json!({"name": name, "description": desc, "inputSchema": {"type": "object", "properties": props, "required": req}});
    let doc = s("string", "ID of a document of the project, to read it. Default: the document that you write.");
    let mut list = json!([
        tool(
            "doc_graph",
            "The project's documentation as a compact graph: the docs (SAD, SRS, BRD, StRD, Software Design Document, test specification, interface specification), their sections, each block in one line, requirements, conditions and test cases by ID (FR-001, COND-001, TC-001), ADRs, and the links between them and to the code. Use it first for any question about the docs, the architecture, the design, the requirements, the tests or a decision, instead of reading blocks one by one: it costs far fewer tokens. Then read only the blocks you need with get_block.",
            json!({"query": s("string", "Words to look for, for example: conflict save, COND-008, deployment view. The answer has the matching nodes, their neighbors and their sections. Empty: the whole map."), "doc": s("string", "Only this document, by ID. Default: all documents of the project."), "budget": s("integer", "The most characters to return. Default 8000.")}),
            &[]
        ),
        tool(
            "get_outline",
            "Sections, block IDs, render types, revs and status (empty, draft, stale), and the linked documents.",
            json!({"doc": doc}),
            &[]
        ),
        tool(
            "get_block",
            "Block content, render type, cites, origin and rev.",
            json!({"id": id, "doc": doc}),
            &["id"]
        ),
        tool(
            "query_graph",
            "Token-budgeted slice of the code graph that matches a question. Use it in place of reading source files.",
            json!({"question": s("string", "Words to look for in symbol names, paths and code. Plain words work: save conflict, export pdf"), "budget": s("integer", "Token budget, default 2000")}),
            &["question"]
        ),
        tool(
            "rebuild_graph",
            "Indexes the project's code again and replaces the code graph. Use it when the graph does not match the code, for example after the code changed. Returns the number of code files, symbols and edges, and the time it took.",
            json!({}),
            &[]
        ),
        tool(
            "read_file",
            "Reads a source file of the project, with line numbers. For files that the user mentions with @, or when the graph is not enough. Paths are relative to the project root.",
            json!({"path": s("string", "Path from the project root, for example src/main.rs"), "start_line": s("integer", "First line, from 1. Default 1"), "end_line": s("integer", "Last line. Default: the end, at most 2000 lines")}),
            &["path"]
        ),
        tool(
            "get_guide",
            "The guide that the document follows. writing: Simplified Technical English and IEEE verbal forms. diagrams: rules for UML and other diagrams.",
            json!({"topic": s("string", "writing | diagrams")}),
            &["topic"]
        ),
        tool(
            "define_term",
            "The standard definition of a software engineering term (ISO/IEC/IEEE vocabulary), with its source. An empty term lists the terms.",
            json!({"term": s("string", "For example: viewpoint")}),
            &["term"]
        ),
        tool(
            "get_node",
            "Symbol details: file, line, callers, callees, defines, uses.",
            json!({"id": s("string", "Node ID from query_graph")}),
            &["id"]
        ),
        tool(
            "generate_diagram",
            "Builds Mermaid from the graph and stores it in the block. Kinds: context (system, users, external packages), component, dependency, class (UML: interfaces, generalization, realization, association), sequence, dfd (data flow with trust boundary).",
            json!({"block_id": id, "kind": s("string", "context | component | dependency | class | sequence | dfd"), "scope": scope, "force": force}),
            &["block_id", "kind"]
        ),
        tool(
            "generate_table",
            "Builds a table from the graph and stores it in the block. Kinds: module, interfaces, stride (STRIDE per DFD element), assets, traceability (Section 2 concerns against sections and components), tests (existing tests), untested (public functions that no test calls), test_traceability (Section 2 features against test cases).",
            json!({"block_id": id, "kind": s("string", "module | interfaces | stride | assets | traceability | tests | untested | test_traceability"), "scope": scope, "force": force}),
            &["block_id", "kind"]
        ),
        tool(
            "create_section",
            "Adds a numbered subsection under a parent section, with one empty block.",
            json!({"parent": s("string", "Parent section number or ID, for example 4"), "title": s("string", "Section title"), "render_as": s("string", "Render type of the first block")}),
            &["parent", "title", "render_as"]
        ),
        tool(
            "add_block",
            "Adds an empty block right after another block. For the discussion below a diagram, use render_as deflist.",
            json!({"after": s("string", "Block ID to add after"), "render_as": s("string", "Render type of the new block")}),
            &["after", "render_as"]
        ),
        tool(
            "write_text",
            "Writes Markdown to a block: replace, append, or insert before a line.",
            json!({"block_id": id, "rev": rev, "markdown": s("string", "Markdown text"), "mode": s("string", "replace | append | insert. Default replace."), "line": s("integer", "For insert: 1-based line to insert before")}),
            &["block_id", "rev", "markdown"]
        ),
        tool(
            "write_diagram",
            "Stores Mermaid in a block. The source is rendered first and refused if it is not valid.",
            json!({"block_id": id, "rev": rev, "mermaid": s("string", "Mermaid source")}),
            &["block_id", "rev", "mermaid"]
        ),
        tool(
            "write_table",
            "Stores a table in a block. The first row is the header.",
            json!({"block_id": id, "rev": rev, "rows": {"type": "array", "items": {"type": "array", "items": {"type": "string"}}}}),
            &["block_id", "rev", "rows"]
        ),
        tool(
            "write_code",
            "Stores source code in a block.",
            json!({"block_id": id, "rev": rev, "lang": s("string", "Language tag"), "src": s("string", "Source code")}),
            &["block_id", "rev", "lang", "src"]
        ),
        tool(
            "add_adr",
            "Adds an architecture decision record as a new block in section 6.",
            json!({"title": s("string", ""), "status": s("string", "proposed | accepted | superseded"), "context": s("string", ""), "decision": s("string", ""), "rationale": s("string", ""), "consequences": s("string", "")}),
            &[
                "title",
                "status",
                "context",
                "decision",
                "rationale",
                "consequences"
            ]
        ),
        tool(
            "add_test_case",
            "Adds a test case as a new block in Section 5. It gets the next ID. Preconditions, inputs and expected are Markdown: use a numbered list for steps in order, a list for parallel items, and a code block for commands or data. Start headings in them at level 5.",
            json!({"objective": s("string", "What the case checks, in one sentence"), "condition": s("string", "The ID of the condition in Section 4 that the case checks, for example COND-001"), "priority": {"type": "string", "enum": crate::doc::PRIORITIES, "description": "The order of execution when time is short"}, "traces_to": s("string", "Mentions of the code (the mention from get_node: its text is the class or function name) and of sections. No file paths."), "preconditions": s("string", "Markdown"), "inputs": s("string", "Markdown. The steps and the exact values"), "expected": s("string", "Markdown. The results that another person can check")}),
            &["objective", "condition", "priority", "traces_to", "preconditions", "inputs", "expected"]
        ),
        tool(
            "ask_user",
            "Shows questions with choices to the user in the chat. The answers are the user's next message, so end your turn after this call. Write each question as short plain sentences. Name the section or the feature, or quote the text, that the question is about. Each option is a plain action, such as \"Keep the old name\", with no IDs and no file paths.",
            json!({"questions": {"type": "array", "items": {"type": "object", "properties": {"question": s("string", ""), "options": {"type": "array", "items": {"type": "string"}}, "multiple": s("boolean", "More than one option can apply")}, "required": ["question", "options"]}}}),
            &["questions"]
        ),
        tool(
            "set_render_type",
            "Turn into: same content, different render type.",
            json!({"block_id": id, "rev": rev, "render_as": s("string", crate::doc::RENDER_TYPES.join(" | ").as_str())}),
            &["block_id", "rev", "render_as"]
        ),
        tool(
            "add_code_ref",
            "Links a block to the code it makes a claim about, so archeture warns when that code changes or goes. Link only a statement of what the code does (\"Doc::write refuses an old rev\"), never an explanation, a reason or a business statement. Call it again on a cite the block has after you checked the text against the code as it is now: that clears the warning. Where a line of text is about this symbol, use its name as the code names it: the page shows the code's chip under that line. The text is a description, not one line for each link: do not add names only to place a chip.",
            json!({"block_id": id, "rev": rev, "node_id": s("string", "Node ID from query_graph")}),
            &["block_id", "rev", "node_id"]
        ),
        tool(
            "remove_code_ref",
            "Removes a cite from a block (detach). Use it when the code is not there any more: add the cite that takes its place with add_code_ref, check that the text still matches the code, then remove the old one. Also use it when the text is not about that code, such as an explanation or a business statement.",
            json!({"block_id": id, "rev": rev, "node_id": s("string", "The cite to remove, as get_block or validate gives it")}),
            &["block_id", "rev", "node_id"]
        ),
        tool(
            "get_context",
            "The user's current selection: blocks, text ranges with quotes, caret block, line and column.",
            json!({}),
            &[]
        ),
        tool(
            "get_comments",
            "Open comment threads, with quotes and messages. Threads with to_agent true are addressed to you.",
            json!({"block_id": s("string", "Only threads on this block")}),
            &[]
        ),
        tool(
            "reply_comment",
            "Answers a comment in its thread.",
            json!({"thread_id": s("string", "Thread ID, for example c_1a2b3c4d"), "text": s("string", "Reply text. Name the section or the feature, or quote the text. No raw IDs and no file paths.")}),
            &["thread_id", "text"]
        ),
        tool(
            "validate",
            "Finds stale cites, empty required sections, diagrams that do not render, and what the kind of document requires.",
            json!({}),
            &[]
        ),
    ]);
    // Decision records belong to the SAD and the Software Design Document, test cases to the Test Specification.
    let hide = |name: &str| (name == "add_adr" && !["sad", "sdd"].contains(&kind)) || (name == "add_test_case" && kind != "test-spec");
    list.as_array_mut().unwrap().retain(|t| {
        let name = t["name"].as_str().unwrap_or("");
        !(hide(name) && !kind.is_empty()) && (!kind.is_empty() || READ_TOOLS.contains(&name))
    });
    list
}

/// Runs a generate tool into a block and records how to regenerate it.
pub fn generate(
    doc: &Doc,
    g: &Graph,
    id: &str,
    tool: &str,
    kind: &str,
    scope: &str,
    force: bool,
) -> Result<Block> {
    if doc.block(id)?.origin == "user" && !force {
        bail!(
            "The user edited {id}, so it is pinned. Ask the user, then call again with force true."
        );
    }
    let (content, cites, render) = match tool {
        "generate_diagram" => {
            let (m, c) = g.diagram(kind, scope)?;
            check_mermaid(&m)?;
            (
                m,
                c,
                if kind == "sequence" {
                    "sequence"
                } else {
                    "diagram"
                },
            )
        }
        "generate_table" if kind == "traceability" => {
            (md_table(&traceability(doc, g, scope)?), vec![], "table")
        }
        "generate_table" if kind == "test_traceability" => {
            (md_table(&test_traceability(doc)?), vec![], "table")
        }
        "generate_table" => (
            md_table(&g.table(kind, scope)?),
            vec![],
            if kind == "stride" { "matrix" } else { "table" },
        ),
        _ => bail!("Generator {tool} does not exist."),
    };
    doc.write(id, None, &format!("generated:{tool}"), |b| {
        b.content = content;
        b.prints = cites.iter().filter_map(|c| Some((c.clone(), g.print(c)?))).collect();
        b.checked = (!cites.is_empty()).then(|| crate::doc::text_mark(&b.content));
        b.cites = cites;
        b.render_as = render.into();
        b.generator = Some(format!("{tool}:{kind}:{scope}"));
        Ok(())
    })
}

/// Features from the Section 2 tables against the Section 5 test cases that name them.
fn test_traceability(doc: &Doc) -> Result<Vec<Vec<String>>> {
    use crate::doc::{field, first_column};
    if doc.file.kind != "test-spec" {
        bail!("Only a Test Specification has test cases.");
    }
    let features = first_column(&doc.section_text("2")?);
    if features.is_empty() {
        bail!("Section 2 has no features. Fill it first.");
    }
    // A condition names its feature, and a case names its condition.
    let model = doc.section_text("4")?;
    let cases: Vec<(String, String)> = doc
        .blocks(doc.section("5")?)?
        .iter()
        .map(|b| {
            let mut text = format!("{} {} {}", field(&b.content, "Objective"), field(&b.content, "Condition"), field(&b.content, "Traces to"));
            for row in model.lines() {
                let id = row.trim().trim_start_matches('|').split('|').next().unwrap_or("").trim().trim_matches('`');
                if id.starts_with("COND-") && crate::doc::words(&text).contains(&id) {
                    text += row;
                }
            }
            (field(&b.content, "ID"), text.to_lowercase())
        })
        .filter(|c| !c.0.is_empty())
        .collect();
    let mut t = vec![vec!["Feature".to_string(), "Test cases".to_string()]];
    for f in features {
        let ids: Vec<&str> = cases.iter().filter(|c| c.1.contains(&f.to_lowercase())).map(|c| c.0.as_str()).collect();
        t.push(vec![f, if ids.is_empty() { "None".into() } else { ids.join(", ") }]);
    }
    Ok(t)
}

/// Concerns from the Section 2 table against the document's sections and the DFD components.
fn traceability(doc: &Doc, g: &Graph, scope: &str) -> Result<Vec<Vec<String>>> {
    let s2 = doc
        .section("2")?
        .blocks
        .iter()
        .map(|id| doc.block(id).map(|b| b.content))
        .collect::<Result<String>>()?;
    let rows: Vec<Vec<String>> = s2
        .lines()
        .filter(|l| l.trim_start().starts_with('|') && !l.contains("---"))
        .map(|l| {
            l.trim()
                .trim_matches('|')
                .split('|')
                .map(|c| c.trim().to_string())
                .collect()
        })
        .collect();
    let col = rows.first().and_then(|h| {
        h.iter()
            .position(|c| c.to_lowercase().starts_with("concern"))
    });
    let concerns: Vec<String> = match col {
        Some(i) => rows[1..]
            .iter()
            .filter_map(|r| r.get(i))
            .flat_map(|c| c.split(';'))
            .map(|c| c.trim().to_string())
            .filter(|c| !c.is_empty())
            .collect(),
        None => vec![],
    };
    if concerns.is_empty() {
        bail!(
            "Section 2 has no concerns. Fill the stakeholders and concerns table first (a column named Concerns)."
        );
    }
    let mut sections = vec![];
    for s in doc.file.sections.iter().filter(|s| !s.num.is_empty()) {
        let body = s
            .blocks
            .iter()
            .map(|id| doc.block(id).map(|b| b.content.to_lowercase()))
            .collect::<Result<String>>()?;
        sections.push((format!("{} {}", s.num, s.title), body));
    }
    let comps = g
        .dfd(scope)
        .map(|d| [d.procs, d.stores].concat())
        .unwrap_or_default();
    Ok(crate::graph::traceability(&concerns, &sections, &comps))
}

struct Server {
    start: PathBuf,
    /// No document was chosen: only the read tools work.
    reader: bool,
    doc: Option<String>,
    /// The code store, opened on the first tool that needs the code.
    store: Option<Store>,
    /// The whole graph, loaded from the store only for the tools that need all of it.
    graph: Option<Graph>,
}

impl Server {
    fn local(&self, doc: &Doc) -> Result<Local> {
        Local::for_project(doc.project_root())
    }

    /// The code store, synced first when graph.json is newer, for example after `archeture index`
    /// or when no app runs its code worker.
    fn store(&mut self, doc: &Doc) -> Result<&Store> {
        if self.store.is_none() {
            self.store = Some(Store::open(doc.project_root())?);
        }
        if self.store.as_mut().unwrap().ensure(&doc.graph_path())? {
            self.graph = None;
        }
        Ok(self.store.as_ref().unwrap())
    }

    /// The whole graph, for diagrams and tables.
    fn full_graph(&mut self, doc: &Doc) -> Result<&Graph> {
        self.store(doc)?;
        if self.graph.is_none() {
            self.graph = Some(self.store.as_ref().unwrap().graph()?);
        }
        Ok(self.graph.as_ref().unwrap())
    }

    fn call(&mut self, name: &str, a: &Value) -> Result<String> {
        if self.reader && !READ_TOOLS.contains(&name) {
            bail!("This server reads the documents only. To write one, start it with --doc <id>.");
        }
        let mut doc = Doc::open(&self.start, self.doc.as_deref())?;
        let str_ = |k: &str| {
            a[k].as_str()
                .ok_or_else(|| anyhow!("Argument {k} is missing."))
        };
        let rev = || {
            a["rev"]
                .as_u64()
                .ok_or_else(|| anyhow!("Argument rev is missing. Get it from get_block."))
        };
        let done = |b: Block| format!("Stored {} at rev {}.{}", b.id, b.rev, crate::guide::notes(&b));
        Ok(match name {
            "doc_graph" => {
                let mut docs = crate::doc::list(&doc.root);
                if let Some(only) = a["doc"].as_str().filter(|x| !x.is_empty()) {
                    docs.retain(|d| d.id == only);
                    if docs.is_empty() {
                        bail!("The project has no document {only}.");
                    }
                }
                crate::docgraph::render(&docs, a["query"].as_str().unwrap_or(""), a["budget"].as_u64().unwrap_or(8000) as usize)?
            }
            "get_outline" => {
                let d = linked(&doc, &a["doc"])?;
                let links: Vec<Value> = d
                    .file
                    .links
                    .iter()
                    .filter_map(|l| Doc::open(&self.start, Some(l)).ok())
                    .map(|l| json!({"doc": l.id, "title": l.title(), "kind": l.kind().name}))
                    .collect();
                serde_json::to_string_pretty(&json!({"doc": d.id, "title": d.title(), "linked_documents": links, "sections": d.outline(&self.store(&doc)?.ids()?)?}))?
            }
            "get_block" => {
                let b = linked(&doc, &a["doc"])?.block(str_("id")?)?;
                serde_json::to_string_pretty(
                    &json!({"id": b.id, "section": b.section, "render_as": b.render_as, "lang": b.lang, "cites": b.cites, "origin": b.origin, "rev": b.rev, "content": b.content}),
                )?
            }
            "query_graph" => {
                let budget = a["budget"].as_u64().unwrap_or(2000) as usize;
                self.store(&doc)?.query(str_("question")?, budget)?
            }
            "rebuild_graph" => {
                let sum = crate::graph::rebuild(doc.project_root(), &doc.graph_path().with_file_name(""))?;
                self.store(&doc)?;
                sum.to_string()
            }
            "get_node" => serde_json::to_string_pretty(&self.store(&doc)?.node_detail(str_("id")?)?)?,
            "get_guide" => crate::guide::topic(str_("topic")?)
                .ok_or_else(|| anyhow!("Use the topic writing or diagrams."))?
                .to_string(),
            "define_term" => crate::guide::define(str_("term")?),
            "read_file" => crate::files::read(
                doc.project_root(),
                str_("path")?,
                a["start_line"].as_u64().map(|n| n as usize),
                a["end_line"].as_u64().map(|n| n as usize),
            )?,
            "generate_diagram" | "generate_table" => {
                let b = generate(
                    &doc,
                    self.full_graph(&doc)?,
                    str_("block_id")?,
                    name,
                    str_("kind")?,
                    a["scope"].as_str().unwrap_or(""),
                    a["force"].as_bool().unwrap_or(false),
                )?;
                let next = if name == "generate_diagram" { discuss(&doc, &b.id) } else { String::new() };
                format!("Stored {} at rev {}.{next}{}\n\n{}", b.id, b.rev, if name == "generate_diagram" { crate::guide::notes(&b) } else { String::new() }, b.content)
            }
            "get_context" => serde_json::to_string_pretty(&self.local(&doc)?.context())?,
            "get_comments" => {
                let mut t = self.local(&doc)?.threads(&doc.id)?;
                t.retain(|t| !t.resolved && a["block_id"].as_str().is_none_or(|b| t.block == b));
                serde_json::to_string_pretty(&t)?
            }
            "reply_comment" => {
                let t = self
                    .local(&doc)?
                    .reply(str_("thread_id")?, "agent", str_("text")?)?;
                format!("Replied in {} on {}.", t.id, t.block)
            }
            "create_section" => {
                let (s, b) =
                    doc.create_section(str_("parent")?, str_("title")?, str_("render_as")?)?;
                format!(
                    "Created Section {} {} with block {} (rev {}).",
                    s.num, s.title, b.id, b.rev
                )
            }
            "add_block" => {
                let t = str_("render_as")?;
                crate::doc::check_render_type(t)?;
                let b = doc.insert_after(str_("after")?, t)?;
                format!("Added {} (rev {}).", b.id, b.rev)
            }
            "write_text" => {
                let md = str_("markdown")?;
                let mode = a["mode"].as_str().unwrap_or("replace");
                done(doc.write(str_("block_id")?, Some(rev()?), "agent", |b| {
                    b.content = match mode {
                        "replace" => md.to_string(),
                        "append" => format!("{}\n\n{md}", b.content.trim_end())
                            .trim_start()
                            .to_string(),
                        "insert" => {
                            let mut lines: Vec<&str> = b.content.lines().collect();
                            let at = (a["line"].as_u64().unwrap_or(1) as usize)
                                .saturating_sub(1)
                                .min(lines.len());
                            lines.insert(at, md);
                            lines.join("\n")
                        }
                        _ => bail!("Mode {mode} is not valid. Use replace, append or insert."),
                    };
                    Ok(())
                })?)
            }
            "write_diagram" => {
                let m = str_("mermaid")?;
                check_mermaid(m)?;
                let b = doc.write(str_("block_id")?, Some(rev()?), "agent", |b| {
                    b.content = m.to_string();
                    b.render_as = if m.trim_start().starts_with("sequenceDiagram") {
                        "sequence"
                    } else {
                        "diagram"
                    }
                    .into();
                    Ok(())
                })?;
                format!("Stored {} at rev {}.{}{}", b.id, b.rev, discuss(&doc, &b.id), crate::guide::notes(&b))
            }
            "write_table" => {
                let rows: Vec<Vec<String>> = serde_json::from_value(a["rows"].clone())
                    .map_err(|_| anyhow!("Argument rows must be an array of string arrays."))?;
                done(doc.write(str_("block_id")?, Some(rev()?), "agent", |b| {
                    b.content = md_table(&rows);
                    if !["table", "matrix", "keyvalue"].contains(&b.render_as.as_str()) {
                        b.render_as = "table".into();
                    }
                    Ok(())
                })?)
            }
            "write_code" => {
                let (lang, src) = (str_("lang")?, str_("src")?);
                done(doc.write(str_("block_id")?, Some(rev()?), "agent", |b| {
                    b.content = src.to_string();
                    b.lang = Some(lang.into());
                    b.render_as = "code".into();
                    Ok(())
                })?)
            }
            "add_adr" => {
                if !["sad", "sdd"].contains(&doc.file.kind.as_str()) {
                    bail!("Only a Software Architecture Document or a Software Design Document has decision records.");
                }
                let blocks = doc
                    .section("6")?
                    .blocks
                    .iter()
                    .map(|id| doc.block(id))
                    .collect::<Result<Vec<_>>>()?;
                let empty = blocks.iter().find(|b| b.content.trim().is_empty());
                let md = format!(
                    "### ADR-{:03}: {}\n\n**Status:** {}\n\n**Context:** {}\n\n**Decision:** {}\n\n**Rationale:** {}\n\n**Consequences:** {}\n",
                    blocks.len() + 1 - usize::from(empty.is_some()),
                    str_("title")?,
                    str_("status")?,
                    str_("context")?,
                    str_("decision")?,
                    str_("rationale")?,
                    str_("consequences")?
                );
                // The outline starts §6 with one empty ADR block. Fill it before adding more.
                match empty {
                    Some(b) => done(doc.write(&b.id, Some(b.rev), "agent", |b| {
                        b.content = md;
                        Ok(())
                    })?),
                    None => done(doc.new_block("6", "adr", md, "agent")?),
                }
            }
            "add_test_case" => {
                if doc.file.kind != "test-spec" {
                    bail!("Only a Test Specification has test cases.");
                }
                if !crate::doc::PRIORITIES.contains(&str_("priority")?) {
                    bail!("Priority is one of {}.", crate::doc::PRIORITIES.join(", "));
                }
                let cond = str_("condition")?.trim().trim_matches('`');
                if !crate::doc::id_rows(&doc.section_text("4")?).iter().any(|r| r.0 == cond) {
                    bail!("Section 4 has no condition {cond}. Add it to the table first.");
                }
                let blocks = doc.blocks(doc.section("5")?)?;
                let next = blocks
                    .iter()
                    .filter_map(|b| crate::doc::field(&b.content, "ID").strip_prefix("TC-")?.parse::<u32>().ok())
                    .max()
                    .unwrap_or(0)
                    + 1;
                let row = |k: &str, v: &str| (k.to_string(), v.to_string());
                let md = crate::doc::kv_table(&[
                    row("ID", &format!("`TC-{next:03}`")),
                    row("Objective", str_("objective")?),
                    row("Condition", &crate::doc::id_mention(cond)),
                    row("Priority", str_("priority")?),
                    row("Traces to", str_("traces_to")?),
                ]);
                let mut md = md;
                for (title, key) in [("Preconditions", "preconditions"), ("Inputs", "inputs"), ("Expected result", "expected")] {
                    md += &format!("\n#### {title}\n\n{}\n", str_(key)?.trim());
                }
                md += &format!("\n#### Status\n\n{}\n", crate::doc::STATUSES[0]);
                // The outline starts Section 5 with one empty case.
                match blocks.iter().find(|b| b.content.trim().is_empty()) {
                    Some(b) => done(doc.write(&b.id, Some(b.rev), "agent", |b| {
                        b.content = md;
                        b.render_as = "keyvalue".into();
                        Ok(())
                    })?),
                    None => done(doc.new_block("5", "keyvalue", md, "agent")?),
                }
            }
            "ask_user" => {
                if !a["questions"].as_array().is_some_and(|q| !q.is_empty() && q.iter().all(|q| q["question"].is_string() && q["options"].is_array())) {
                    bail!("Give one or more questions, each with options.");
                }
                "The user sees the questions. End your turn now. The answers are the next message.".into()
            }
            "set_render_type" => {
                let t = str_("render_as")?;
                check_render_type(t)?;
                done(doc.write(str_("block_id")?, Some(rev()?), "agent", |b| {
                    b.render_as = t.into();
                    Ok(())
                })?)
            }
            "add_code_ref" => {
                let node = str_("node_id")?;
                let store = self.store(&doc)?;
                if store.node(node)?.is_none() {
                    bail!("Node {node} is not in the graph.");
                }
                let print = store.print(node);
                // A link is not the text: the block keeps its author, and a block of the user its pin.
                let origin = doc.block(str_("block_id")?)?.origin;
                done(doc.write(str_("block_id")?, Some(rev()?), &origin, |b| {
                    if !b.cites.iter().any(|c| c == node) {
                        b.cites.push(node.into());
                    }
                    // Again on a cite the block has: the text was checked against the code as it is now.
                    if let Some(p) = &print {
                        b.prints.insert(node.into(), p.clone());
                    }
                    b.checked = Some(crate::doc::text_mark(&b.content));
                    Ok(())
                })?)
            }
            "remove_code_ref" => {
                let node = str_("node_id")?;
                // A link is not the text: the block keeps its author, and a block of the user its pin.
                let origin = doc.block(str_("block_id")?)?.origin;
                done(doc.write(str_("block_id")?, Some(rev()?), &origin, |b| {
                    let n = b.cites.len();
                    b.cites.retain(|c| c != node);
                    if b.cites.len() == n {
                        bail!("The block does not cite {node}. It cites: {}.", b.cites.join(", "));
                    }
                    Ok(())
                })?)
            }
            "validate" => {
                let store = self.store(&doc)?;
                let print = |c: &str| store.print(c);
                doc.seed_prints(&print)?;
                let issues: Vec<String> = doc
                    .validate_with(&store.ids()?, &print)?
                    .iter()
                    .filter(|i| !i.ignored)
                    .map(|i| doc.issue_line(i))
                    .collect();
                if issues.is_empty() {
                    "No issues.".into()
                } else {
                    issues.join("\n")
                }
            }
            _ => bail!("Tool {name} does not exist."),
        })
    }
}

/// The document itself, or one that it links to.
/// A document of the project, to read. Default: the one that the agent writes.
fn linked(doc: &Doc, id: &Value) -> Result<Doc> {
    let id = id.as_str().filter(|x| !x.is_empty()).unwrap_or(&doc.id);
    Doc::open(doc.project_root(), Some(id)).map_err(|_| anyhow!("The project has no document {id}."))
}

/// What the agent must do next about a diagram's discussion.
fn discuss(doc: &Doc, diagram: &str) -> String {
    match doc.discussion(diagram) {
        Some(d) => format!(" Now bring its discussion up to date: block {} (rev {}).", d.id, d.rev),
        None => format!(" It has no discussion. Add one: add_block after {diagram}, render_as deflist."),
    }
}

pub fn serve(start: PathBuf, doc: Option<String>) -> Result<()> {
    // The kind sets the prompt and the tools. Without --doc in a project with several documents, the
    // client is a reader: it reads any document and writes none.
    let (kind, doc, reader) = match Doc::open(&start, doc.as_deref()) {
        Ok(d) => (Some(d.kind()), doc, false),
        Err(_) if doc.is_none() => {
            let root = crate::doc::find_root(&start)?;
            let first = crate::doc::list(&root).into_iter().next().ok_or_else(|| anyhow!("The project has no document."))?;
            (None, Some(first.id), true)
        }
        Err(e) => return Err(e),
    };
    let mut srv = Server {
        start,
        reader,
        doc,
        store: None,
        graph: None,
    };
    let stdout = std::io::stdout();
    for line in std::io::stdin().lock().lines() {
        let line = line?;
        if line.trim().is_empty() {
            continue;
        }
        let Ok(req) = serde_json::from_str::<Value>(&line) else {
            writeln!(
                stdout.lock(),
                "{}",
                json!({"jsonrpc": "2.0", "id": null, "error": {"code": -32700, "message": "Parse error"}})
            )?;
            continue;
        };
        let Some(id) = req.get("id").cloned() else {
            continue;
        }; // notification
        let p = &req["params"];
        let result = match req["method"].as_str().unwrap_or("") {
            "initialize" => Ok(json!({
                "protocolVersion": p["protocolVersion"].as_str().unwrap_or("2025-06-18"),
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "archeture", "version": env!("CARGO_PKG_VERSION")},
                "instructions": format!("For a question about this project's docs (the SAD, SRS, BRD, StRD, Software Design Document, test specification, requirements, architecture, design, ADRs or test cases), call doc_graph first: it gives the documents as a compact graph, then read only the blocks you need with get_block. {}", kind.map(crate::agent::system_prompt).unwrap_or_default())
            })),
            "ping" => Ok(json!({})),
            "tools/list" => Ok(json!({"tools": tools(kind.map_or("", |k| k.id.as_str()))})),
            "tools/call" => {
                let r = srv.call(p["name"].as_str().unwrap_or(""), &p["arguments"]);
                let (mut text, err) = match r {
                    Ok(t) => (t, false),
                    Err(e) => (e.to_string(), true),
                };
                if let Ok(doc) = Doc::open(&srv.start, srv.doc.as_deref())
                    && let Ok(l) = srv.local(&doc)
                {
                    text = format!("{text}\n\n{}", l.pending_line(&doc.id));
                }
                Ok(json!({"content": [{"type": "text", "text": text}], "isError": err}))
            }
            m => Err(json!({"code": -32601, "message": format!("Method {m} does not exist.")})),
        };
        let msg = match result {
            Ok(r) => json!({"jsonrpc": "2.0", "id": id, "result": r}),
            Err(e) => json!({"jsonrpc": "2.0", "id": id, "error": e}),
        };
        writeln!(stdout.lock(), "{msg}")?;
    }
    Ok(())
}
