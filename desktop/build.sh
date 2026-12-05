#!/usr/bin/env bash
# Builds Kowairo.app for macOS (arm64 and x64) from ../kowairo.
# Usage: ./build.sh [--no-models | --public]
#   --no-models  models are installed separately (Cai-dat.command copies them)
#   --public     public release: Japanese, English and ASR models bundled, the Mandarin model left out
#                (its licence is unstated), and THIRD_PARTY_NOTICES.md included
# Signing and notarisation run only when these are set (Apple Developer ID, run on a Mac):
#   APPLE_SIGN_IDENTITY="Developer ID Application: Name (TEAMID)" APPLE_ID APPLE_TEAM_ID APPLE_APP_PASSWORD
set -euo pipefail
MODE=${1:-}
cd "$(dirname "$0")"; SRC=../kowairo; PHON=${PHON:-../phon/root}
rm -rf app/web out; mkdir -p app/web
cp -r $SRC/index.html $SRC/styles.css $SRC/manifest.webmanifest $SRC/sw.js $SRC/src $SRC/audio $SRC/data app/web/; mkdir -p app/web/icons; cp $SRC/icons/*.png app/web/icons/
cp -rL $PHON/g2p app/web/g2p
mkdir -p app/web/tjs; cp -L $PHON/tjs/* app/web/tjs/
mkdir -p app/web/ort; cp -L $PHON/ort/ort.all.min.mjs $PHON/ort/ort-wasm-simd-threaded.* app/web/ort/
cp $SRC/THIRD_PARTY_NOTICES.md $SRC/PRIVACY.md app/web/
if [ "$MODE" != "--no-models" ]; then
  cp -rL $PHON/hf app/web/hf
  if [ "$MODE" != "--public" ]; then mkdir -p app/web/models/zh; cp -L $PHON/zhm/model_q4.onnx $PHON/zhm/vocab.json app/web/models/zh/; fi
  rm -f app/web/hf/onnx-community/*/resolve/main/onnx/model_int8.onnx
fi
node pack.js
