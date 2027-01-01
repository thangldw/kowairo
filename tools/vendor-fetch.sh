#!/usr/bin/env bash
# Rebuilds vendor/ from npm and GitHub: the libraries the web app loads on first use, at the exact versions it
# was tested with, so it needs no CDN. npm pack checks each tarball against the registry's integrity
# hash; vendor/SHA256SUMS then pins every file that is kept.
#   tools/vendor-fetch.sh           fetch, copy and verify against vendor/SHA256SUMS
#   tools/vendor-fetch.sh --update  fetch, copy and rewrite vendor/SHA256SUMS (after a version bump)
set -euo pipefail
REPO=$(cd "$(dirname "$0")/.." && pwd)
V=$REPO/vendor
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT

unpack() { # npm package spec -> $TMP/<n>/
  local dir=$TMP/$2 tgz
  mkdir -p "$dir" && tgz=$(cd "$dir" && npm pack --silent "$1" | tail -1)
  tar -xzf "$dir/$tgz" -C "$dir" --strip-components=1
}
unpack kuromoji@0.1.2 kuro
unpack pinyin-pro@3.29.5 pinyin
unpack onnxruntime-web@1.31.1 ort

# TinyASR publishes its browser build in its repository, not on npm.
TINY=388ffb2eb7d3ba39d9c6b39272f2d6a47b1dc454
mkdir -p "$TMP/tiny"
for f in web/tinyasr.wasm web/tinyasr-relaxed.wasm LICENSE; do
  curl -fsSL --retry 3 -o "$TMP/tiny/$(basename $f)" "https://raw.githubusercontent.com/dkaraush/tinyasr/$TINY/$f"
done

rm -rf "$V"/kuromoji@* "$V"/pinyin-pro@* "$V"/onnxruntime-web@* "$V"/tinyasr@*

d=$V/kuromoji@0.1.2; mkdir -p "$d/build"
cp "$TMP"/kuro/build/kuromoji.js "$d/build/"; cp -r "$TMP"/kuro/dict "$d/"; cp "$TMP"/kuro/{LICENSE-2.0.txt,NOTICE.md} "$d/"

d=$V/pinyin-pro@3.29.5; mkdir -p "$d/dist"
cp -r "$TMP"/pinyin/dist/index.mjs "$TMP"/pinyin/dist/esm "$d/dist/"; cp "$TMP"/pinyin/LICENSE "$d/"

# wasm backend only (src/phoneme/engine.js uses executionProviders: ['wasm'])
d=$V/onnxruntime-web@1.31.1; mkdir -p "$d"
cp "$TMP"/ort/dist/{ort.wasm.min.mjs,ort-wasm-simd-threaded.mjs,ort-wasm-simd-threaded.wasm} "$d/"

d=$V/tinyasr@${TINY:0:7}; mkdir -p "$d"; cp "$TMP"/tiny/* "$d/"

cd "$V"
list() { find kuromoji@* pinyin-pro@* onnxruntime-web@* tinyasr@* -type f | LC_ALL=C sort; }
if [ "${1:-}" = --update ]; then list | xargs sha256sum > SHA256SUMS; echo "vendor/SHA256SUMS rewritten"
else
  sha256sum --quiet -c SHA256SUMS
  [ "$(list)" = "$(cut -c67- SHA256SUMS)" ] || { echo "vendor/ has files not in SHA256SUMS" >&2; exit 1; }
  echo "vendor/ matches SHA256SUMS"
fi
