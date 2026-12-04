//! Project files for @ mentions in the chat, and the agent's read_file tool.
//! Paths are relative to the project root, with / as the separator.

use anyhow::{Result, bail};
use std::path::Path;
use std::process::Command;

/// Folders that a walk skips when the project is not a git repository.
pub const SKIP: &[&str] = &["node_modules", "target", "build", "dist", "out", "vendor", "__pycache__"];
const MAX_FILES: usize = 50_000;
const MAX_READ_BYTES: u64 = 512 << 10;
const MAX_READ_LINES: usize = 2000;

/// What a path written in a document is in `files` (from `list`): a file, a folder with how many files it
/// holds, or nothing. A folder may be written with or without its last slash.
pub fn path_kind(files: &[String], path: &str) -> Option<(&'static str, usize)> {
    let p = path.trim_start_matches("./").trim_end_matches('/');
    if p.is_empty() {
        return None;
    }
    if files.iter().any(|f| f == p) {
        return Some(("file", 1));
    }
    let prefix = format!("{p}/");
    let n = files.iter().filter(|f| f.starts_with(&prefix)).count();
    (n > 0).then_some(("folder", n))
}

/// All files in the project. Uses `git ls-files`, so .gitignore applies; walks the folder when git
/// is missing or the folder is not a repository.
pub fn list(root: &Path) -> Vec<String> {
    let git = Command::new("git")
        .arg("-C")
        .arg(root)
        .args(["ls-files", "--cached", "--others", "--exclude-standard", "-z"])
        .output();
    if let Ok(out) = git
        && out.status.success()
    {
        let mut files: Vec<String> = String::from_utf8_lossy(&out.stdout)
            .split('\0')
            .filter(|f| !f.is_empty() && root.join(f).is_file()) // ls-files also lists deleted files
            .map(String::from)
            .collect();
        files.truncate(MAX_FILES);
        return files;
    }
    let mut files = vec![];
    walk(root, "", &mut files);
    files
}

fn walk(dir: &Path, prefix: &str, out: &mut Vec<String>) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for ent in entries.flatten() {
        if out.len() >= MAX_FILES {
            return;
        }
        let name = ent.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') || SKIP.contains(&name.as_str()) {
            continue;
        }
        let rel = format!("{prefix}{name}");
        match ent.file_type() {
            Ok(t) if t.is_dir() => walk(&ent.path(), &format!("{rel}/"), out),
            Ok(t) if t.is_file() => out.push(rel),
            _ => {}
        }
    }
}

/// Completions for an @ mention. An empty query or one that ends in / lists that folder (folders
/// first, then files); other text matches anywhere in the path, best matches first.
/// Folders end in /.
pub fn complete(files: &[String], query: &str, limit: usize) -> Vec<String> {
    if query.is_empty() || query.ends_with('/') {
        let mut dirs = std::collections::BTreeSet::new();
        let mut here = vec![];
        for f in files {
            let Some(rest) = f.strip_prefix(query) else { continue };
            match rest.split_once('/') {
                Some((d, _)) => {
                    dirs.insert(format!("{query}{d}/"));
                }
                None => here.push(f.clone()),
            }
        }
        here.sort_by_key(|f| f.to_lowercase());
        return dirs.into_iter().chain(here).take(limit).collect();
    }
    let q = query.to_lowercase();
    let mut hits: Vec<(u8, &String)> = files
        .iter()
        .filter_map(|f| {
            let lower = f.to_lowercase();
            let name = lower.rsplit('/').next().unwrap_or(&lower);
            let rank = if name.starts_with(&q) {
                0
            } else if name.contains(&q) {
                1
            } else if lower.starts_with(&q) {
                2
            } else if lower.contains(&q) {
                3
            } else {
                return None;
            };
            Some((rank, f))
        })
        .collect();
    hits.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.len().cmp(&b.1.len())).then(a.1.cmp(b.1)));
    hits.into_iter().take(limit).map(|(_, f)| f.clone()).collect()
}

/// Reads a project file, with line numbers. Lines run from 1; the range is inclusive.
/// Refuses paths outside the project root, also through .. or a symbolic link.
pub fn read(root: &Path, rel: &str, start: Option<usize>, end: Option<usize>) -> Result<String> {
    let root = std::fs::canonicalize(root)?;
    let Ok(path) = std::fs::canonicalize(root.join(rel.trim_start_matches('/'))) else {
        bail!("File {rel} does not exist.");
    };
    if !path.starts_with(&root) {
        bail!("File {rel} is outside the project.");
    }
    if !path.is_file() {
        bail!("{rel} is not a file.");
    }
    if std::fs::metadata(&path)?.len() > MAX_READ_BYTES {
        bail!("File {rel} is larger than 512 KB. Use query_graph and get_node for it.");
    }
    let text = String::from_utf8_lossy(&std::fs::read(&path)?).into_owned();
    let lines: Vec<&str> = text.lines().collect();
    let first = start.unwrap_or(1).max(1);
    let last = end.unwrap_or(lines.len()).min(lines.len()).min(first + MAX_READ_LINES - 1);
    if first > lines.len().max(1) {
        bail!("File {rel} has {} lines.", lines.len());
    }
    let mut out = format!("{rel} (lines {first}-{last} of {})\n", lines.len());
    for (i, l) in lines.iter().enumerate().take(last).skip(first - 1) {
        out.push_str(&format!("{:>5}  {l}\n", i + 1));
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn complete_lists_folders_then_files_and_searches() {
        let files: Vec<String> = ["src/main.rs", "src/app/mod.rs", "README.md", "Cargo.toml"].map(String::from).to_vec();
        assert_eq!(complete(&files, "", 10), ["src/", "Cargo.toml", "README.md"]);
        assert_eq!(complete(&files, "src/", 10), ["src/app/", "src/main.rs"]);
        assert_eq!(complete(&files, "main", 10), ["src/main.rs"]);
        assert_eq!(complete(&files, "rs", 10)[0], "src/main.rs");
    }

    #[test]
    fn read_stays_inside_the_project() {
        let dir = std::env::temp_dir().join(format!("archeture-files-{}", crate::local::rand_hex()));
        std::fs::create_dir_all(dir.join("p")).unwrap();
        std::fs::write(dir.join("p/a.txt"), "one\ntwo\nthree\n").unwrap();
        std::fs::write(dir.join("secret.txt"), "no").unwrap();
        let root = dir.join("p");
        assert!(read(&root, "a.txt", Some(2), Some(3)).unwrap().contains("    2  two\n    3  three"));
        assert!(read(&root, "../secret.txt", None, None).is_err());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
