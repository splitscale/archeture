# Common tasks. Run `make` to list them.

BIN := target/release/archeture
DIR ?= .
# Parallel compile jobs. GPUI, Typst and merman together can fill 15 GB of RAM at full
# parallelism; raise this on a machine with more memory, for example `make build JOBS=12`.
JOBS ?= 4

.DEFAULT_GOAL := help
.PHONY: help build dev test lint fmt install uninstall release clean

help: ## List the tasks
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

build: ## Build the release binary
	cargo build --release -j $(JOBS)

dev: ## Run the native window from a debug build (DIR=project)
	cargo run -j $(JOBS) -- -C $(abspath $(DIR)) open

test: ## Run the tests
	cargo test -j $(JOBS)

lint: ## Run clippy and check formatting
	cargo clippy --all-targets
	cargo fmt --check

fmt: ## Format the code
	cargo fmt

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
	cargo update -p archeture --offline
	git commit -am "Release v$(V)"
	git tag -a v$(V) -m "archeture v$(V)"
	git push origin HEAD v$(V)

clean: ## Remove build output
	cargo clean
