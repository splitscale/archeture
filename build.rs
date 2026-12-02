// The binary embeds ui/ (the built web/ app). Rebuild when it changes, and put a placeholder
// page there when it is missing, so `cargo build` and `cargo test` work before `make ui`.
fn main() {
    println!("cargo:rerun-if-changed=ui");
    if !std::path::Path::new("ui/index.html").exists() {
        std::fs::create_dir_all("ui").unwrap();
        std::fs::write(
            "ui/index.html",
            "<!DOCTYPE html><title>archeture</title><p>The window is not built. Run <code>make ui</code>, then build again.</p>\n",
        )
        .unwrap();
    }
}
