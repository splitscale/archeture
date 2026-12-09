mod agent;
mod app;
mod doc;
mod docgraph;
mod files;
mod graph;
mod guide;
mod kinds;
mod local;
mod mcp;
mod render;
mod semantic;
mod store;

use anyhow::{Result, bail};
use clap::{Parser, Subcommand};
use std::fs;
use std::path::{Path, PathBuf};

/// Writes software engineering documents with an AI agent.
#[derive(Parser)]
#[command(version)]
struct Cli {
    /// Project folder. Default: the current folder.
    #[arg(short = 'C', global = true, default_value = ".")]
    dir: PathBuf,
    /// Document ID: the name of its folder in .archeture/docs/. Default: the only document.
    #[arg(long, global = true)]
    doc: Option<String>,
    /// With no command, archeture opens the document in the browser.
    #[command(subcommand)]
    cmd: Option<Cmd>,
}

#[derive(Subcommand)]
enum Cmd {
    /// Index the repo and create .archeture/ with one document.
    Init {
        /// Kind of document: sad or test-spec.
        #[arg(long, default_value = "sad")]
        kind: String,
        /// Title. Default: the name of the kind.
        #[arg(long, default_value = "")]
        title: String,
    },
    /// Add a document to the project.
    New {
        /// Kind of document: sad or test-spec.
        kind: String,
        /// Title. Default: the name of the kind.
        #[arg(long, default_value = "")]
        title: String,
        /// Document that this one can cite. Repeat it for more.
        #[arg(long)]
        link: Vec<String>,
    },
    /// List the documents of the project.
    List,
    /// Move a project of v0.6 or before to the layout of v0.7: the documents into
    /// .archeture/docs.db, graph.json to the local data folder. Any command does this; this one
    /// says what it moved.
    Migrate,
    /// Rebuild the code graph in the local data folder.
    Index,
    /// Open the document in the browser. Runs a local server until Ctrl+C.
    Open {
        /// Port on 127.0.0.1. Default: a free port.
        #[arg(long, default_value_t = 0)]
        port: u16,
        /// Print the address only. Do not start the browser.
        #[arg(long)]
        no_browser: bool,
        /// Dev mode: the page comes from this server (Vite), which forwards /api to archeture.
        #[arg(long, hide = true)]
        ui_url: Option<String>,
    },
    /// MCP server on stdio for an agent CLI.
    Mcp,
    /// One headless agent run without the browser. Prints the chat to standard output.
    Ask {
        message: String,
        /// Scope the run to this block.
        #[arg(long)]
        block: Option<String>,
    },
    /// Check every document, or the one that --doc names.
    Validate,
    /// Write the document as Markdown, HTML or PDF.
    Export {
        #[arg(long)]
        md: bool,
        #[arg(long)]
        pdf: bool,
        #[arg(long)]
        html: bool,
        /// Output file. Default: standard output for --md, .archeture/export/<document>.<ext> for the others.
        #[arg(short, long)]
        out: Option<PathBuf>,
    },
}

fn main() -> Result<()> {
    let cli = Cli::parse();
    let dir = fs::canonicalize(&cli.dir)?;
    match cli.cmd.unwrap_or(Cmd::Open {
        port: 0,
        no_browser: false,
        ui_url: None,
    }) {
        Cmd::Init { kind, title } => {
            if dir.join(".archeture").exists() {
                bail!("{} already exists. To add a document, run `archeture new <kind>`.", dir.join(".archeture").display());
            }
            let doc = new_document(&dir, &kind, &title, &[])?;
            println!("Created {} in {} and indexed the code.", doc.id, doc.root.join(doc::DB).display());
            println!("Open it: archeture -C {} open", dir.display());
        }
        Cmd::New { kind, title, link } => {
            let root = doc::find_root(&dir)?;
            let doc = new_document(root.parent().unwrap(), &kind, &title, &link)?;
            println!("Created {} in {}.", doc.id, doc.root.join(doc::DB).display());
        }
        Cmd::List => {
            for d in doc::list(&doc::find_root(&dir)?) {
                println!("{}\t{}\t{}", d.id, d.kind().tag, d.title());
            }
        }
        Cmd::Migrate => {
            let Some(root) = dir.ancestors().map(|d| d.join(".archeture")).find(|r| r.is_dir()) else {
                bail!("No .archeture/ found. Run `archeture init` in the project folder.");
            };
            let old = root.join("doc.json").exists()
                || std::fs::read_dir(root.join("docs")).into_iter().flatten().flatten().any(|d| d.path().join("doc.json").exists());
            let graph = root.join("graph/graph.json").exists();
            doc::find_root(&dir)?;
            if !old && !graph {
                println!("{} is already in the layout of v0.7.", root.display());
            } else {
                if old {
                    let docs = doc::list(&root);
                    let blocks: usize = docs.iter().flat_map(|d| &d.file.sections).map(|s| s.blocks.len()).sum();
                    println!("Moved {} documents and {blocks} blocks into {}.", docs.len(), root.join(doc::DB).display());
                }
                if graph {
                    println!("Moved graph.json to {}.", doc::graph_dir(root.parent().unwrap()).display());
                }
                println!("Commit the change once: git add -A {}", root.display());
            }
        }
        Cmd::Index => {
            let root = doc::find_root(&dir)?;
            // ponytail: full rebuild each time (about 1 s on 200 files). Add --update with graphify's manifest when repos get large.
            let out = doc::graph_dir(root.parent().unwrap());
            let n = graph::index(root.parent().unwrap(), &out)?;
            store::sync_project(root.parent().unwrap(), &out.join("graph.json"))?;
            println!("Indexed {n} code files.");
        }
        Cmd::Open {
            port,
            no_browser,
            ui_url,
        } => app::open(dir, cli.doc, port, !no_browser, ui_url)?,
        Cmd::Mcp => mcp::serve(dir, cli.doc)?,
        Cmd::Ask { message, block } => {
            let doc = doc::Doc::open(&dir, cli.doc.as_deref())?;
            let name = agent::configured(&doc.root);
            let ctx = serde_json::json!({"blocks": block.iter().collect::<Vec<_>>(), "text": [], "caret": null});
            let cmd = agent::command(
                &name,
                &doc,
                &agent::prompt(&message, &ctx),
                None,
                &agent::Opts::default(),
            )?;
            let (tx, rx) = std::sync::mpsc::channel();
            agent::run(&name, cmd, move |ev| {
                let _ = tx.send(ev);
            })?;
            for ev in rx {
                match ev["kind"].as_str().unwrap_or("") {
                    "text" => println!("{}", ev["text"].as_str().unwrap_or("")),
                    "tool" => {
                        eprintln!("  > {}({})", ev["name"].as_str().unwrap_or(""), ev["args"])
                    }
                    "tool_result" if ev["ok"] == false => {
                        eprintln!("  ! {}", ev["text"].as_str().unwrap_or(""))
                    }
                    "done" => {
                        if ev["ok"] == false {
                            bail!("{}", ev["text"].as_str().unwrap_or("The agent run failed."));
                        }
                        break;
                    }
                    _ => {}
                }
            }
        }
        Cmd::Validate => {
            let docs = match &cli.doc {
                Some(id) => vec![doc::Doc::open(&dir, Some(id))?],
                None => doc::list(&doc::find_root(&dir)?),
            };
            let mut n = 0;
            for d in &docs {
                let g = store::Store::open_current(d.project_root(), &d.graph_path())?;
                let print = |c: &str| g.print(c);
                d.seed_prints(&print)?;
                for i in d.validate_with(&g.ids()?, &print)?.iter().filter(|i| !i.ignored) {
                    let name = if docs.len() > 1 { format!("{}: ", d.id) } else { String::new() };
                    println!("{name}{}", d.issue_line(i));
                    // A hint is shown, and does not fail the check: the text may still be in progress.
                    n += usize::from(i.level != "hint");
                }
            }
            if n > 0 {
                bail!("{n} issues.");
            }
            println!("No issues.");
        }
        Cmd::Export { md, pdf, html, out } => {
            let kind = match (md, html, pdf) {
                (true, false, false) => "md",
                (false, true, false) => "html",
                (false, false, true) => "pdf",
                _ => bail!("Give one of --md, --html or --pdf."),
            };
            let doc = doc::Doc::open(&dir, cli.doc.as_deref())?;
            if kind == "md" && out.is_none() {
                print!("{}", doc.export_md()?);
            } else {
                println!("Wrote {}.", export_to(&doc, kind, out)?.display());
            }
        }
    }
    Ok(())
}

/// Adds a document to the project, and indexes the code when the project has no graph.
pub fn new_document(project: &Path, kind: &str, title: &str, links: &[String]) -> Result<doc::Doc> {
    let doc = doc::Doc::create(project, kind, title, links, &metadata(project, kinds::creatable_in(&project.join(".archeture"), kind)?))?;
    if !doc.graph_path().exists() {
        graph::index(project, &doc.graph_path().with_file_name(""))?;
    }
    Ok(doc)
}

/// Writes the document in one format. The default path is .archeture/export/<document>.<ext>.
pub fn export_to(doc: &doc::Doc, kind: &str, out: Option<PathBuf>) -> Result<PathBuf> {
    let bytes = match kind {
        "md" => doc.export_md()?.into_bytes(),
        "html" => render::export_html(doc)?.into_bytes(),
        "pdf" => render::export_pdf(doc)?,
        _ => bail!("Export format {kind} is not valid. Use md, html or pdf."),
    };
    let path = out.unwrap_or_else(|| doc.root.join("export").join(format!("{}.{kind}", doc.id)));
    if let Some(d) = path.parent() {
        fs::create_dir_all(d)?;
    }
    fs::write(&path, bytes)?;
    Ok(path)
}

/// Today's date in UTC, as YYYY-MM-DD.
fn today() -> String {
    let days = (std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs()) / 86_400) as i64;
    // Days to a civil date (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}")
}

/// Metadata from Cargo.toml, package.json or the git remote, in that order.
fn metadata(root: &Path, kind: &kinds::Kind) -> Vec<(String, String)> {
    let read = |f: &str| fs::read_to_string(root.join(f)).ok();
    let mut name = None;
    let mut version = None;
    if let Some(t) = read("Cargo.toml").and_then(|s| s.parse::<toml::Table>().ok()) {
        name = t["package"]
            .get("name")
            .and_then(|v| v.as_str())
            .map(String::from);
        version = t["package"]
            .get("version")
            .and_then(|v| v.as_str())
            .map(String::from);
    } else if let Some(j) =
        read("package.json").and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
    {
        name = j["name"].as_str().map(String::from);
        version = j["version"].as_str().map(String::from);
    }
    let remote = read(".git/config").and_then(|s| {
        s.lines()
            .find_map(|l| l.trim().strip_prefix("url = ").map(String::from))
    });
    let name = name
        .or_else(|| {
            remote.as_ref().and_then(|r| {
                r.trim_end_matches(".git")
                    .rsplit(['/', ':'])
                    .next()
                    .map(String::from)
            })
        })
        .unwrap_or_else(|| {
            root.file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned()
        });
    if kind.id == "charter" {
        // A charter is about a client, not about this code.
        return vec![
            ("Client".into(), String::new()),
            ("Project".into(), String::new()),
            ("Meeting date".into(), today()),
            ("Attendees".into(), String::new()),
            ("Prepared by".into(), String::new()),
            ("Status".into(), "Draft".into()),
            ("Conforms to".into(), kind.standard.clone()),
        ];
    }
    if kind.id == "brd" || kind.id == "strd" {
        // A BRD or an StRD is about the client's business and people, as the charter before it.
        return vec![
            ("Organization".into(), String::new()),
            ("Project".into(), name),
            ("Version".into(), "0.1".into()),
            ("Date".into(), today()),
            ("Prepared by".into(), String::new()),
            ("Status".into(), "Draft".into()),
            (if kind.id == "brd" { "Charter" } else { "BRD" }.into(), String::new()),
            ("Conforms to".into(), kind.standard.clone()),
        ];
    }
    let style = if kind.id == "interface-spec" { vec![("Interface style".into(), String::new())] } else { vec![] };
    [vec![
        ("Project".into(), name.clone()),
        ("System".into(), name),
        ("Version".into(), version.unwrap_or_else(|| "0.1.0".into())),
        ("Status".into(), "Draft".into()),
        ("Conforms to".into(), kind.standard.clone()),
        ("Repository".into(), remote.unwrap_or_default()),
    ], style]
    .concat()
}
