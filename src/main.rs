mod agent;
mod app;
mod doc;
mod files;
mod graph;
mod guide;
mod local;
mod mcp;
mod render;

use anyhow::{Result, bail};
use clap::{Parser, Subcommand};
use std::fs;
use std::path::{Path, PathBuf};

/// Writes a Software Architecture Document with an AI agent.
#[derive(Parser)]
#[command(version)]
struct Cli {
    /// Project folder. Default: the current folder.
    #[arg(short = 'C', global = true, default_value = ".")]
    dir: PathBuf,
    /// With no command, archeture opens the document in the browser.
    #[command(subcommand)]
    cmd: Option<Cmd>,
}

#[derive(Subcommand)]
enum Cmd {
    /// Index the repo and create .archeture/ with the SAD outline.
    Init,
    /// Rebuild the code graph in .archeture/graph/.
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
    /// Check views and viewpoints, stale cites, empty required sections and diagrams.
    Validate,
    /// Write the document as Markdown, HTML or PDF.
    Export {
        #[arg(long)]
        md: bool,
        #[arg(long)]
        pdf: bool,
        #[arg(long)]
        html: bool,
        /// Output file. Default: standard output for --md, .archeture/export/sad.<ext> for the others.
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
        Cmd::Init => {
            let (doc, n) = init_project(&dir)?;
            println!("Created {} and indexed {n} code files.", doc.dir.display());
            println!("Open it: archeture -C {} open", dir.display());
        }
        Cmd::Index => {
            let doc = doc::Doc::open(&dir)?;
            // ponytail: full rebuild each time (about 1 s on 200 files). Add --update with graphify's manifest when repos get large.
            let n = graph::index(doc.project_root(), &doc.graph_path().with_file_name(""))?;
            println!("Indexed {n} code files.");
        }
        Cmd::Open {
            port,
            no_browser,
            ui_url,
        } => app::open(dir, port, !no_browser, ui_url)?,
        Cmd::Mcp => mcp::serve(dir)?,
        Cmd::Ask { message, block } => {
            let doc = doc::Doc::open(&dir)?;
            let name = agent::configured(&doc.dir);
            let ctx = serde_json::json!({"blocks": block.iter().collect::<Vec<_>>(), "text": [], "caret": null});
            let cmd = agent::command(
                &name,
                doc.project_root(),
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
            let doc = doc::Doc::open(&dir)?;
            let g = graph::Graph::load(&doc.graph_path(), doc.project_root())?;
            let issues = doc.validate(&g.ids())?;
            for i in &issues {
                println!("{i}");
            }
            if !issues.is_empty() {
                bail!("{} issues.", issues.len());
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
            let doc = doc::Doc::open(&dir)?;
            if kind == "md" && out.is_none() {
                print!("{}", doc.export_md()?);
            } else {
                println!("Wrote {}.", export_to(&doc, kind, out)?.display());
            }
        }
    }
    Ok(())
}

/// Creates `.archeture/` with the SAD outline and indexes the code. Returns the number of code files.
pub fn init_project(dir: &Path) -> Result<(doc::Doc, usize)> {
    let doc = doc::Doc::init(dir, &metadata(dir))?;
    fs::write(doc.dir.join(".gitignore"), "export/\n")?;
    let n = graph::index(dir, &doc.graph_path().with_file_name(""))?;
    Ok((doc, n))
}

/// Writes the document in one format. The default path is .archeture/export/sad.<ext>.
pub fn export_to(doc: &doc::Doc, kind: &str, out: Option<PathBuf>) -> Result<PathBuf> {
    let bytes = match kind {
        "md" => doc.export_md()?.into_bytes(),
        "html" => render::export_html(doc)?.into_bytes(),
        "pdf" => render::export_pdf(doc)?,
        _ => bail!("Export format {kind} is not valid. Use md, html or pdf."),
    };
    let path = out.unwrap_or_else(|| doc.dir.join("export").join(format!("sad.{kind}")));
    if let Some(d) = path.parent() {
        fs::create_dir_all(d)?;
    }
    fs::write(&path, bytes)?;
    Ok(path)
}

/// Metadata from Cargo.toml, package.json or the git remote, in that order.
fn metadata(root: &Path) -> Vec<(String, String)> {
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
    vec![
        ("Project".into(), name.clone()),
        ("System".into(), name),
        ("Version".into(), version.unwrap_or_else(|| "0.1.0".into())),
        ("Status".into(), "Draft".into()),
        (
            "Conforms to".into(),
            "ISO/IEC/IEEE 42010:2022, IEEE 1016-2009 viewpoints, STRIDE".into(),
        ),
        ("Repository".into(), remote.unwrap_or_default()),
    ]
}
