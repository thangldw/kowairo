#!/bin/bash
# Installs Kowairo.app into /Applications (clears quarantine, signs locally) and copies model files if present.
cd "$(dirname "$0")"
SUP="$HOME/Library/Application Support/Kowairo"; mkdir -p "$SUP"
for d in ../Models* Models*; do [ -d "$d" ] && cp -R "$d"/. "$SUP"/; done
rm -rf /Applications/Kowairo.app && cp -R Kowairo.app /Applications/ \
 && xattr -cr /Applications/Kowairo.app && codesign --force --deep -s - /Applications/Kowairo.app \
 && open /Applications/Kowairo.app && echo "Đã cài Kowairo vào /Applications."
