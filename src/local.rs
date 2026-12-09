//! Local app data, never in the repo: comments, chat sessions and the user's current selection.

use crate::doc::atomic_write;
use anyhow::{Result, anyhow};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::hash::{BuildHasher, Hasher, RandomState};
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone)]
pub struct Message {
    pub author: String, // "you" or "agent"
    pub text: String,
    pub at: u64,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Thread {
    pub id: String,
    pub block: String,
    /// The document of the block. Threads of v0.2 have none: they are on the migrated `sad`.
    #[serde(default = "sad")]
    pub doc: String,
    #[serde(default)]
    pub quote: String,
    #[serde(default)]
    pub start: Option<usize>,
    #[serde(default)]
    pub end: Option<usize>,
    /// Set by "Ask agent" on a comment.
    #[serde(default)]
    pub to_agent: bool,
    #[serde(default)]
    pub resolved: bool,
    pub messages: Vec<Message>,
}

fn sad() -> String {
    "sad".into()
}

impl Thread {
    /// Open, addressed to the agent, and the user spoke last.
    pub fn pending(&self) -> bool {
        !self.resolved && self.to_agent && self.messages.last().is_some_and(|m| m.author == "you")
    }
}

pub struct Local {
    pub dir: PathBuf,
}

pub fn now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

pub fn rand_hex() -> String {
    format!("{:08x}", RandomState::new().build_hasher().finish() as u32)
}

fn data_dir() -> PathBuf {
    let env = |k: &str| std::env::var_os(k).map(PathBuf::from);
    if cfg!(windows) {
        env("APPDATA").unwrap_or_default()
    } else if cfg!(target_os = "macos") {
        env("HOME")
            .unwrap_or_default()
            .join("Library/Application Support")
    } else {
        env("XDG_DATA_HOME").unwrap_or_else(|| env("HOME").unwrap_or_default().join(".local/share"))
    }
}

/// Recently opened projects, newest first: `<app data>/archeture/recent.json`.
fn recent_path() -> PathBuf {
    data_dir().join("archeture").join("recent.json")
}

const RECENT_MAX: usize = 10;

/// Recent project folders that still have a document, newest first.
pub fn recent() -> Vec<PathBuf> {
    let list: Vec<PathBuf> = fs::read_to_string(recent_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    list.into_iter()
        .filter(|p| {
            let a = p.join(".archeture");
            a.join(crate::doc::DB).exists() || a.join("docs").is_dir() || a.join("doc.json").exists()
        })
        .collect()
}

/// Puts `root` first in the recent list.
pub fn add_recent(root: &Path) -> Result<()> {
    let mut list = recent();
    list.retain(|p| p != root);
    list.insert(0, root.to_path_buf());
    list.truncate(RECENT_MAX);
    let path = recent_path();
    fs::create_dir_all(path.parent().unwrap())?;
    atomic_write(&path, &serde_json::to_string_pretty(&list)?)
}

/// `<app data>/archeture/<folder name>-<FNV-1a hash of the project path>/`, without creating it.
pub fn dir_of(root: &Path) -> PathBuf {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in root.to_string_lossy().bytes() {
        h = (h ^ u64::from(b)).wrapping_mul(0x100000001b3);
    }
    let name = root
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    data_dir().join("archeture").join(format!("{name}-{h:016x}"))
}

impl Local {
    /// `<app data>/archeture/<folder name>-<FNV-1a hash of the project path>/`
    pub fn for_project(root: &Path) -> Result<Local> {
        let dir = dir_of(root);
        fs::create_dir_all(dir.join("comments"))?;
        fs::create_dir_all(dir.join("sessions"))?;
        Ok(Local { dir })
    }

    pub fn context(&self) -> Value {
        fs::read_to_string(self.dir.join("context.json"))
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_else(|| serde_json::json!({"blocks": [], "text": [], "caret": null}))
    }

    pub fn set_context(&self, ctx: &Value) -> Result<()> {
        atomic_write(&self.dir.join("context.json"), &ctx.to_string())
    }

    fn thread_path(&self, id: &str) -> Result<PathBuf> {
        if !id.starts_with("c_") || !id[2..].chars().all(|c| c.is_ascii_hexdigit()) {
            return Err(anyhow!("Thread ID {id} is not valid."));
        }
        Ok(self.dir.join("comments").join(format!("{id}.json")))
    }

    /// The threads of one document.
    pub fn threads(&self, doc: &str) -> Result<Vec<Thread>> {
        let mut out: Vec<Thread> = fs::read_dir(self.dir.join("comments"))?
            .filter_map(|e| e.ok())
            .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
            .filter_map(|e| serde_json::from_str(&fs::read_to_string(e.path()).ok()?).ok())
            .filter(|t: &Thread| t.doc == doc)
            .collect();
        out.sort_by_key(|t| t.messages.first().map_or(0, |m| m.at));
        Ok(out)
    }

    pub fn thread(&self, id: &str) -> Result<Thread> {
        Ok(serde_json::from_str(
            &fs::read_to_string(self.thread_path(id)?)
                .map_err(|_| anyhow!("Thread {id} does not exist."))?,
        )?)
    }

    pub fn save_thread(&self, t: &Thread) -> Result<()> {
        atomic_write(&self.thread_path(&t.id)?, &serde_json::to_string_pretty(t)?)
    }

    pub fn add_thread(
        &self,
        doc: &str,
        block: &str,
        quote: &str,
        start: Option<usize>,
        end: Option<usize>,
        text: &str,
    ) -> Result<Thread> {
        let t = Thread {
            id: format!("c_{}", rand_hex()),
            block: block.into(),
            doc: doc.into(),
            quote: quote.into(),
            start,
            end,
            to_agent: false,
            resolved: false,
            messages: vec![Message {
                author: "you".into(),
                text: text.into(),
                at: now(),
            }],
        };
        self.save_thread(&t)?;
        Ok(t)
    }

    pub fn reply(&self, id: &str, author: &str, text: &str) -> Result<Thread> {
        let mut t = self.thread(id)?;
        t.messages.push(Message {
            author: author.into(),
            text: text.into(),
            at: now(),
        });
        self.save_thread(&t)?;
        Ok(t)
    }

    pub fn pending_line(&self, doc: &str) -> String {
        let n = self
            .threads(doc)
            .map(|t| t.iter().filter(|t| t.pending()).count())
            .unwrap_or(0);
        format!("[{n} user comment(s) wait for the agent. Read them with get_comments.]")
    }

    pub fn session_path(&self, sid: &str) -> PathBuf {
        self.dir.join("sessions").join(format!("{sid}.jsonl"))
    }

    pub fn append_event(&self, sid: &str, ev: &Value) -> Result<()> {
        use std::io::Write;
        let mut f = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(self.session_path(sid))?;
        writeln!(f, "{ev}")?;
        Ok(())
    }

    /// Saved chats, newest first: (ID, title, time of the last change).
    pub fn sessions(&self) -> Vec<(String, String, u64)> {
        use std::io::BufRead;
        let mut out: Vec<_> = fs::read_dir(self.dir.join("sessions"))
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|f| {
                let id = f.file_name().to_str()?.strip_suffix(".jsonl")?.to_string();
                let mut line = String::new();
                std::io::BufReader::new(fs::File::open(f.path()).ok()?)
                    .read_line(&mut line)
                    .ok()?;
                let meta: Value = serde_json::from_str(&line).ok()?;
                let at = f.metadata().ok()?.modified().ok()?;
                let at = at.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
                Some((id, meta["title"].as_str()?.to_string(), at))
            })
            .collect();
        out.sort_by(|a, b| b.2.cmp(&a.2));
        out
    }

    pub fn events(&self, sid: &str) -> Vec<Value> {
        // The ID is a file name: letters, digits and _ only.
        if !sid.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
            return vec![];
        }
        fs::read_to_string(self.session_path(sid))
            .unwrap_or_default()
            .lines()
            .filter_map(|l| serde_json::from_str(l).ok())
            .collect()
    }
}
