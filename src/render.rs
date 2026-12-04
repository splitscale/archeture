//! Renders blocks to HTML (the app and HTML export) and the document to PDF through Typst.

use crate::doc::{Block, Doc};
use crate::graph::check_mermaid;
use anyhow::{Result, anyhow};
use comrak::nodes::{AstNode, NodeValue};
use comrak::{Arena, Options, markdown_to_html, parse_document};

fn opts() -> Options<'static> {
    let mut o = Options::default();
    o.extension.table = true;
    o.extension.strikethrough = true;
    o.extension.tasklist = true;
    o.extension.autolink = true;
    o.extension.highlight = true;
    o.extension.description_lists = true;
    // Raw HTML stays off: agent text must not run script in the app.
    o
}

pub fn esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

/// Markdown to HTML. Raw HTML in the source is dropped.
pub fn md_html(md: &str) -> String {
    markdown_to_html(md, &opts())
}

/// Markdown to HTML for an export. A mention of a section in this document stays a link. A mention of code,
/// or of another document, becomes its text, because an exported file has no such target.
fn export_html_of(md: &str, doc: &str) -> String {
    let arena = Arena::new();
    let root = parse_document(&arena, md, &opts());
    let links: Vec<_> = root.descendants().filter(|n| matches!(n.data.borrow().value, NodeValue::Link(_))).collect();
    for n in links {
        let mut own = None;
        if let NodeValue::Link(l) = &n.data.borrow().value {
            match l.url.strip_prefix('#') {
                Some(t) if t.starts_with("id:") => own = Some(None),
                Some(t) => match t.split_once('/') {
                    Some((d, s)) if d == doc => own = Some(Some(format!("#{s}"))),
                    Some(_) => own = Some(None),
                    None => {}
                },
                None if l.url.starts_with("code:") => own = Some(None),
                None => {}
            }
        }
        match own {
            Some(Some(url)) => {
                if let NodeValue::Link(l) = &mut n.data.borrow_mut().value {
                    l.url = url;
                }
            }
            Some(None) => {
                for c in n.children().collect::<Vec<_>>() {
                    n.insert_before(c);
                }
                n.detach();
            }
            None => {}
        }
    }
    let mut out = String::new();
    let _ = comrak::format_html(root, &opts(), &mut out);
    out
}

/// HTML for one block's body.
pub fn block_html(b: &Block) -> String {
    if b.content.trim().is_empty() {
        return String::new();
    }
    match b.render_as.as_str() {
        "diagram" | "sequence" => match check_mermaid(&b.content) {
            Ok(svg) => svg,
            Err(e) => format!(
                "<div class=\"render-error\">{}</div><pre><code>{}</code></pre>",
                esc(&e.to_string()),
                esc(&b.content)
            ),
        },
        "code" => format!(
            "<pre><code class=\"lang-{}\">{}</code></pre>",
            esc(b.lang.as_deref().unwrap_or("")),
            esc(&b.content)
        ),
        _ => markdown_to_html(&b.content, &opts()),
    }
}

fn project_name(doc: &Doc) -> Result<String> {
    let meta = doc.block(&doc.section("meta")?.blocks[0])?.content;
    Ok(meta
        .lines()
        .find_map(|l| crate::doc::key_value(l, "Project"))
        .map(|v| v.trim_end_matches(" |").to_string())
        .unwrap_or_default())
}

const EXPORT_CSS: &str = "body{font:15px/1.6 system-ui,sans-serif;color:#222;max-width:860px;margin:40px auto;padding:0 24px}
table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f2f2f2}
pre{background:#f6f6f6;padding:12px;overflow:auto}svg{max-width:100%;height:auto}mark{background:#ffe58a}.rt-matrix td{text-align:center}
.render-error{color:#a00}h1{border-bottom:1px solid #ccc;padding-bottom:8px}";

pub fn export_html(doc: &Doc) -> Result<String> {
    let name = project_name(doc)?;
    let mut h = format!(
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>{1}: {0}</title><style>{EXPORT_CSS}</style></head><body><h1>{1}: {0}</h1>\n",
        esc(&name),
        esc(doc.title())
    );
    for s in &doc.file.sections {
        let level = if s.num.is_empty() {
            2
        } else {
            (2 + s.num.matches('.').count()).min(6)
        };
        let head = if s.num.is_empty() {
            s.title.clone()
        } else {
            format!("{} {}", s.num, s.title)
        };
        h += &format!(
            "<h{level} id=\"{}\">{}</h{level}>\n",
            esc(&s.id),
            esc(&head)
        );
        for id in &s.blocks {
            let b = doc.block(id)?;
            h += &format!(
                "<div class=\"rt-{}\" id=\"{}\">{}</div>\n",
                b.render_as,
                b.id,
                match b.render_as.as_str() {
                    "diagram" | "sequence" | "code" => block_html(&b),
                    _ => export_html_of(&b.content, &doc.id),
                }
            );
        }
    }
    Ok(h + "</body></html>\n")
}

/// Typst string literal, shown as text.
fn ts(s: &str) -> String {
    format!(
        "#\"{}\"",
        s.replace('\\', "\\\\")
            .replace('"', "\\\"")
            .replace('\n', " ")
    )
}

fn lit(s: &str) -> String {
    format!(
        "\"{}\"",
        s.replace('\\', "\\\\")
            .replace('"', "\\\"")
            .replace('\n', "\\n")
    )
}

/// Markdown to Typst markup. Every text run goes through a string literal, so no character needs escaping.
pub fn md_typst(md: &str, heading_base: usize) -> String {
    let arena = Arena::new();
    let root = parse_document(&arena, md, &opts());
    let mut out = String::new();
    typ(root, &mut out, heading_base);
    out
}

fn kids<'a>(n: &'a AstNode<'a>, base: usize) -> String {
    let mut s = String::new();
    for c in n.children() {
        typ(c, &mut s, base);
    }
    s
}

fn typ<'a>(n: &'a AstNode<'a>, out: &mut String, base: usize) {
    let v = n.data().value.clone();
    match v {
        NodeValue::Paragraph => *out += &format!("{}\n\n", kids(n, base)),
        NodeValue::Heading(h) => {
            *out += &format!(
                "#heading(level: {}, outlined: false)[{}]\n\n",
                (h.level as usize + base).min(6),
                kids(n, base)
            )
        }
        NodeValue::Text(t) => *out += &ts(&t),
        NodeValue::SoftBreak => *out += " ",
        NodeValue::LineBreak => *out += " \\\n",
        NodeValue::Emph(_) => *out += &format!("#emph[{}]", kids(n, base)),
        NodeValue::Strong(_) => *out += &format!("#strong[{}]", kids(n, base)),
        NodeValue::Strikethrough(_) => *out += &format!("#strike[{}]", kids(n, base)),
        NodeValue::Highlight => *out += &format!("#highlight[{}]", kids(n, base)),
        NodeValue::Code(c) => *out += &format!("#raw({})", lit(&c.literal)),
        NodeValue::CodeBlock(c) => {
            *out += &format!(
                "#raw(block: true, lang: {}, {})\n\n",
                lit(c.info.split_whitespace().next().unwrap_or("")),
                lit(c.literal.trim_end())
            )
        }
        // A mention of a section or of code: its text says where it is.
        NodeValue::Link(l) if l.url.starts_with('#') || l.url.starts_with("code:") => *out += &kids(n, base),
        NodeValue::Link(l) => *out += &format!("#link({})[{}]", lit(&l.url), kids(n, base)),
        NodeValue::List(l) => {
            let items: Vec<String> = n
                .children()
                .map(|i| {
                    let mut item = String::new();
                    typ(i, &mut item, base); // a task item keeps its box
                    format!("[{}]", item.trim_end())
                })
                .collect();
            let f = if l.list_type == comrak::nodes::ListType::Ordered {
                format!("enum(start: {}, ", l.start)
            } else {
                "list(".into()
            };
            *out += &format!("#{f}{})\n\n", items.join(", "));
        }
        NodeValue::TaskItem(t) => {
            *out += &format!(
                "{} {}",
                if t.symbol.is_some() { "☑" } else { "☐" },
                kids(n, base)
            )
        }
        NodeValue::Table(t) => {
            let mut cells = vec![];
            for (ri, row) in n.children().enumerate() {
                for c in row.children() {
                    let k = kids(c, base);
                    cells.push(if ri == 0 {
                        format!("[#strong[{k}]]")
                    } else {
                        format!("[{k}]")
                    });
                }
            }
            *out += &format!(
                "#table(columns: {}, stroke: 0.5pt + gray, inset: 5pt, {})\n\n",
                t.num_columns,
                cells.join(", ")
            );
        }
        NodeValue::BlockQuote => *out += &format!("#quote(block: true)[{}]\n\n", kids(n, base)),
        NodeValue::ThematicBreak(_) => *out += "#line(length: 100%)\n\n",
        NodeValue::DescriptionItem(_) => {
            let parts: Vec<String> = n
                .children()
                .map(|c| kids(c, base).trim().to_string())
                .collect();
            *out += &format!(
                "#strong[{}]: {}\n\n",
                parts.first().cloned().unwrap_or_default(),
                parts[1..].join(" ")
            );
        }
        NodeValue::HtmlBlock(_) | NodeValue::HtmlInline(_) | NodeValue::Image(_) => {
            *out += &kids(n, base)
        }
        _ => *out += &kids(n, base),
    }
}

/// Width and height from an SVG's viewBox.
fn svg_size(svg: &str) -> Option<(f64, f64)> {
    let vb = svg.split("viewBox=\"").nth(1)?.split('"').next()?;
    let v: Vec<f64> = vb
        .split([' ', ','])
        .filter_map(|x| x.parse().ok())
        .collect();
    (v.len() == 4).then(|| (v[2], v[3]))
}

/// (file name, bytes) of a diagram the Typst source embeds.
type SvgFile = (String, Vec<u8>);

/// Typst source for the whole document, plus the diagram SVG files it embeds.
pub fn typst_source(doc: &Doc) -> Result<(String, Vec<SvgFile>)> {
    let name = project_name(doc)?;
    let mut files = vec![];
    let mut t = String::from(
        "#set page(paper: \"a4\", margin: 2cm, numbering: \"1\")\n#set text(size: 10pt)\n#set par(justify: false)\n#show heading: set block(above: 1.4em, below: 0.8em)\n",
    );
    t += &format!(
        "#align(center)[#v(4cm)#text(24pt, weight: \"bold\")[{}] \\\n#v(0.5em)#text(16pt)[{}]]\n#pagebreak()\n#outline(depth: 3)\n#pagebreak()\n",
        ts(doc.title()),
        ts(&name)
    );
    for s in &doc.file.sections {
        let level = if s.num.is_empty() {
            1
        } else {
            1 + s.num.matches('.').count()
        };
        let head = if s.num.is_empty() {
            s.title.clone()
        } else {
            format!("{} {}", s.num, s.title)
        };
        t += &format!("#heading(level: {level})[{}]\n\n", ts(&head));
        for id in &s.blocks {
            let b = doc.block(id)?;
            if b.content.trim().is_empty() {
                continue;
            }
            match b.render_as.as_str() {
                "diagram" | "sequence" => match crate::graph::mermaid_svg(&b.content, true) {
                    Ok(svg) => {
                        let f = format!("{}.svg", b.id);
                        // Tall diagrams fit the page height; the rest take the full width.
                        let fit = match svg_size(&svg) {
                            Some((w, h)) if h / w > 22.0 / 17.0 => "height: 22cm",
                            _ => "width: 100%",
                        };
                        t += &format!("#align(center)[#image({}, {fit})]\n\n", lit(&f));
                        files.push((f, svg.into_bytes()));
                    }
                    Err(e) => t += &format!("#text(fill: red)[{}]\n\n", ts(&e.to_string())),
                },
                "code" => {
                    t += &format!(
                        "#raw(block: true, lang: {}, {})\n\n",
                        lit(b.lang.as_deref().unwrap_or("")),
                        lit(b.content.trim_end())
                    )
                }
                _ => t += &md_typst(&b.content, level),
            }
        }
    }
    Ok((t, files))
}

pub fn export_pdf(doc: &Doc) -> Result<Vec<u8>> {
    use typst_as_lib::{TypstEngine, typst_kit_options::TypstKitFontOptions};
    let (src, files) = typst_source(doc)?;
    let engine = TypstEngine::builder()
        .main_file(("main.typ", src))
        .with_static_file_resolver(files.iter().map(|(n, b)| (n.as_str(), b.clone())))
        .search_fonts_with(
            TypstKitFontOptions::default()
                .include_system_fonts(false)
                .include_embedded_fonts(true),
        )
        .build();
    let doc = engine
        .compile()
        .output
        .map_err(|e| anyhow!("Typst could not compile the document: {e:?}"))?;
    typst_pdf::pdf(&doc, &Default::default()).map_err(|e| anyhow!("PDF export failed: {e:?}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn markdown_to_typst_keeps_text_safe() {
        let t = md_typst(
            "# Title\n\nUse `#x` and *em* with ==mark== and \"quotes\".\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n- one\n- two\n",
            1,
        );
        assert!(
            t.contains("#heading(level: 2, outlined: false)[#\"Title\"]"),
            "{t}"
        );
        assert!(t.contains("#raw(\"#x\")"), "{t}");
        assert!(t.contains("#highlight[#\"mark\"]"), "{t}");
        assert!(t.contains("\\\"quotes\\\".\""), "{t}");
        assert!(t.contains("#table(columns: 2"), "{t}");
        assert!(t.contains("#list([#\"one\"], [#\"two\"])"), "{t}");
    }

    #[test]
    fn exports_keep_boxes_and_drop_dead_mentions() {
        let md = "- [x] Passed\n\n[4](#s4) [a](#me/s5) [b](#sad/s4.2) [src/a.rs ln 1, col 1](code:src/a.rs:1:1)\n";
        let h = export_html_of(md, "me");
        assert!(h.contains("<a href=\"#s4\">4</a> <a href=\"#s5\">a</a> b src/a.rs ln 1, col 1"), "{h}");
        let t = md_typst(md, 1);
        assert!(t.contains('☑') && !t.contains("#link"), "{t}");
    }

    #[test]
    fn raw_html_is_not_rendered() {
        let b = Block {
            id: "blk_1".into(),
            section: "s1".into(),
            render_as: "prose".into(),
            lang: None,
            cites: vec![],
            origin: "agent".into(),
            rev: 1,
            generator: None,
            prints: Default::default(),
            checked: None,
            indent: 0,
            content: "<script>alert(1)</script>\n\nSay ==hi==".into(),
        };
        let h = block_html(&b);
        assert!(!h.contains("<script>"), "{h}");
        assert!(h.contains("<mark>hi</mark>"), "{h}");
    }
}
