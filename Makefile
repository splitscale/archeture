# Common tasks. Run `make` to list them.

BIN := target/release/archeture
DIR ?= .
# Parallel compile jobs; full parallelism can fill 15 GB of RAM. Raise on bigger machines.
JOBS ?= 4
TAURI := npx --yes @tauri-apps/cli@2

.DEFAULT_GOAL := help
.PHONY: help ui build dev run test lint fmt bundle install uninstall release clean

help: ## List the tasks
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

ui: ## Build the window (React + BlockNote in web/) into ui/
	cd web && npm ci && npm run build

build: ui ## Build the release binary
	cargo build --release -j $(JOBS)

dev: ## Dev mode: UI edits reload the window, Rust edits rebuild and restart (DIR=project)
	$(TAURI) dev -- -- -C $(abspath $(DIR)) open

run: ui ## Run the window from a debug build, without reload (DIR=project)
	cargo run -j $(JOBS) -- -C $(DIR) open

test: ## Run the tests
	cargo test -j $(JOBS)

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
