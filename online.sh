#!/usr/bin/env bash
# Builds the online version into dist/online. GitHub runs this after every push; see .github/workflows/pages.yml.
set -euo pipefail
cd "$(dirname "$0")"
out=dist/online
cargo rustc --release --locked --lib --crate-type cdylib --target wasm32-unknown-unknown
rm -rf "$out"
mkdir -p "$out"
cp -r web/* online/* "$out/"
rm "$out/head.html"
cp target/wasm32-unknown-unknown/release/defilade_viewer.wasm "$out/viewer.wasm"
sed -i -e '/<!-- online head -->/{
r online/head.html
d
}' -e 's|<!-- online script -->|<script src="online.js"></script>|' "$out/index.html"
sed -i "s/VERSION/$(git rev-parse --short HEAD)-$(date +%s)/" "$out/sw.js"
shell=$(command -v pwsh || command -v powershell)
"$shell" -NoProfile -ExecutionPolicy Bypass -File licenses.ps1 -Platform wasm32-unknown-unknown -Out "$out/LICENSES.txt"
grep -q 'online.js' "$out/index.html" && grep -q 'Content-Security-Policy' "$out/index.html"
echo "Made $out"
