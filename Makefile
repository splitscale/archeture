# Common tasks. Run `make` to list them.

BIN := target/release/archeture
DIR ?= .
TAURI := npx --yes @tauri-apps/cli@2

.DEFAULT_GOAL := help
.PHONY: help editor build dev run test lint fmt bundle install uninstall release clean

help: ## List the tasks
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

editor: ## Build the rich editor bundle into ui/vendor/ (Preact + BlockNote)
	cd editor && npm ci && npm run build

build: editor ## Build the release binary
	cargo build --release

dev: ## Dev mode: UI edits reload the window, Rust edits rebuild and restart (DIR=project)
	$(TAURI) dev -- -- -C $(abspath $(DIR)) open

run: editor ## Run the window from a debug build, without reload (DIR=project)
	cargo run -- -C $(DIR) open

test: ## Run the tests
	cargo test

lint: ## Run clippy and check formatting
	cargo clippy --all-targets
	cargo fmt --check

fmt: ## Format the code
	cargo fmt

bundle: ## Build the installers (.rpm, .deb, .AppImage) in target/release/bundle/
	$(TAURI) build

install: build ## Link the release binary to ~/.local/bin/archeture
	mkdir -p $(HOME)/.local/bin
	ln -sf $(CURDIR)/$(BIN) $(HOME)/.local/bin/archeture
	@echo "Installed: $(HOME)/.local/bin/archeture"

uninstall: ## Remove the link from ~/.local/bin
	rm -f $(HOME)/.local/bin/archeture

release: ## Tag and push a version so CI publishes the installers (V=0.1.1)
	@test -n "$(V)" || { echo "Give the version: make release V=0.1.1"; exit 1; }
	@git diff --quiet && git diff --cached --quiet || { echo "Commit your changes first."; exit 1; }
	sed -i 's/^version = ".*"/version = "$(V)"/' Cargo.toml
	sed -i 's/"version": ".*"/"version": "$(V)"/' tauri.conf.json
	cargo update -p archeture --offline
	git commit -am "Release v$(V)"
	git tag -a v$(V) -m "archeture v$(V)"
	git push origin HEAD v$(V)

clean: ## Remove build output
	cargo clean
