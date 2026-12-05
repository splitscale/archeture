#!/bin/sh
# Installs the latest archeture release on Linux:
#   curl -fsSL https://raw.githubusercontent.com/splitscale/archeture/main/install.sh | sh
# Set ARCHETURE_VERSION (for example 0.2.0) for another release, and ARCHETURE_DIR for another folder
# (default ~/.local/bin).
# After a successful install the script sends one anonymous event (os, arch, version, whether it ran in CI)
# to count installs. Set DO_NOT_TRACK=1 or ARCHETURE_NO_TELEMETRY=1 to skip it.
set -eu

repo=splitscale/archeture
dir=${ARCHETURE_DIR:-$HOME/.local/bin}

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64 | Linux-amd64) target=linux-x86_64 ;;
  *) echo "There is no archeture release for $(uname -s) $(uname -m). Build it from source: https://github.com/$repo#build" >&2; exit 1 ;;
esac

if [ -n "${ARCHETURE_VERSION:-}" ]; then
  version=${ARCHETURE_VERSION#v}
else
  version=$(curl -fsSL "https://api.github.com/repos/$repo/releases/latest" | sed -n 's/.*"tag_name": *"v\{0,1\}\([^"]*\)".*/\1/p' | head -n 1)
  [ -n "$version" ] || { echo "Could not find the latest release of $repo." >&2; exit 1; }
fi

name=archeture-$version-$target
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
echo "Downloading archeture $version for $target"
curl -fsSL "https://github.com/$repo/releases/download/v$version/$name.tar.gz" -o "$tmp/a.tar.gz" ||
  { echo "Release v$version has no $name.tar.gz." >&2; exit 1; }
tar xzf "$tmp/a.tar.gz" -C "$tmp"
mkdir -p "$dir"
install -m 755 "$tmp/$name/archeture" "$dir/archeture"
echo "Installed $dir/archeture"

if [ -z "${DO_NOT_TRACK:-}" ] && [ -z "${ARCHETURE_NO_TELEMETRY:-}" ]; then
  curl -fsS -m 3 -X POST "https://umami-production-326efb09.up.railway.app/api/send" \
    -H "Content-Type: application/json" -H "User-Agent: archeture-installer/$version" \
    -d "{\"type\":\"event\",\"payload\":{\"website\":\"d15e5097-c1a5-4713-941b-50efa167572c\",\"hostname\":\"install\",\"url\":\"/install\",\"name\":\"install\",\"data\":{\"os\":\"linux\",\"arch\":\"x86_64\",\"version\":\"$version\",\"ci\":\"${CI:-false}\"}}}" \
    >/dev/null 2>&1 || true
fi

case ":$PATH:" in
  *":$dir:"*) ;;
  *) echo "Add $dir to your PATH, then run archeture in a project folder." ;;
esac
