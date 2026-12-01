//! The native window: the whole SAD in Velotype's WYSIWYG block editor (GPUI, no web view).
//! Saving splits the document back into blocks and writes the changed ones with their rev check.

use crate::compose;
use crate::doc::Doc;
use crate::local::Local;
use anyhow::{Context, Result};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

pub fn open(start: PathBuf) -> Result<()> {
    let doc = Doc::open(&start)?;
    let root = doc.project_root().to_path_buf();
    let (markdown, loaded) = compose::compose(&doc)?;

    // The editor needs a document path for its title and sidebar. It gets one in an
    // otherwise empty app-data folder, so the sidebar's file list cannot reach the
    // block files, and nothing is written there: the save hook below takes the text.
    let name = root.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "project".into());
    let dir = Local::for_project(&root)?.dir.join("window");
    std::fs::create_dir_all(&dir).context("could not create the window folder")?;
    let path = dir.join(format!("{name} SAD.md"));

    let loaded = Mutex::new(loaded);
    let sink = velotype::SaveSink(Arc::new(move |markdown: &str| {
        let doc = Doc::open(&root).map_err(|e| e.to_string())?;
        let mut loaded = loaded.lock().unwrap();
        let saved = compose::save(&doc, markdown, &mut loaded).map_err(|e| e.to_string())?;
        if saved.conflicts.is_empty() {
            Ok(())
        } else {
            Err(format!(
                "The agent changed {} after this window opened, so those blocks were not saved. Your other changes were saved. Copy your text from those blocks, then close and open the window again to see the agent's version.",
                saved.conflicts.join(", ")
            ))
        }
    }));
    velotype::run(markdown, path, sink);
    Ok(())
}
