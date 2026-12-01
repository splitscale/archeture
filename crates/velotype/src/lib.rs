//! Velotype as a library, for embedding in archeture.
//!
//! Upstream Velotype is a binary. This file declares the same modules as
//! `main.rs` and exposes [`embed`]: a save hook and an entry point that runs
//! the editor with Velotype's normal app setup.

#![allow(dead_code, unused_imports)]

mod app_identity;
mod app_menu;
mod components;
mod config;
mod editor;
pub mod embed;
pub mod host_ui;
mod export;
mod file_associations;
#[cfg(any(target_os = "macos", test))]
mod file_url;
mod fonts;
mod i18n;
mod ime;
mod net;
mod text_offsets;
mod theme;
mod updater;
mod window_chrome;

pub use embed::{SaveSink, run};
