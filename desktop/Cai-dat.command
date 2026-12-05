#!/bin/bash
# Installs Kowairo.app into /Applications and copies model files if present. An unsigned build gets its
# quarantine cleared and a local signature; a Developer ID build is left as Apple notarised it.
cd "$(dirname "$0")"
SUP="$HOME/Library/Application Support/Kowairo"; mkdir -p "$SUP"
for d in ../Models* Models*; do [ -d "$d" ] && cp -R "$d"/. "$SUP"/; done
rm -rf /Applications/Kowairo.app && cp -R Kowairo.app /Applications/ || exit 1
if ! spctl -a /Applications/Kowairo.app 2>/dev/null; then
  xattr -cr /Applications/Kowairo.app && codesign --force --deep -s - /Applications/Kowairo.app
fi
open /Applications/Kowairo.app && echo "Đã cài Kowairo vào /Applications."
