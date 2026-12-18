#!/usr/bin/env bash
# Builds Kowairo for macOS (arm64 and x64), Windows and Linux (x64) from ../kowairo.
# Usage: ./build.sh [--no-models | --public]
#   --no-models  models are installed separately (Cai-dat.command copies them)
#   --public     public release: Japanese, English and ASR models bundled, the Mandarin model left out
#                (its licence is unstated), and THIRD_PARTY_NOTICES.md included
# Signing and notarisation run only when these are set (Apple Developer ID, run on a Mac):
#   APPLE_SIGN_IDENTITY="Developer ID Application: Name (TEAMID)" APPLE_ID APPLE_TEAM_ID APPLE_APP_PASSWORD
set -euo pipefail
MODE=${1:-}
cd "$(dirname "$0")"; SRC=${SRC_OVERRIDE:-../kowairo}; PHON=${PHON:-../phon/root}
rm -rf app/web out; mkdir -p app/web
cp -r $SRC/index.html $SRC/styles.css $SRC/manifest.webmanifest $SRC/sw.js $SRC/src $SRC/audio $SRC/data app/web/; mkdir -p app/web/icons; cp $SRC/icons/*.png app/web/icons/
cp -rL $PHON/g2p app/web/g2p
mkdir -p app/web/tjs; cp -L $PHON/tjs/* app/web/tjs/
mkdir -p app/web/ort; cp -L $PHON/ort/ort.wasm.min.mjs $PHON/ort/ort-wasm-simd-threaded.* app/web/ort/
cp $SRC/THIRD_PARTY_NOTICES.md $SRC/PRIVACY.md app/web/
if [ "$MODE" != "--no-models" ]; then
  cp -rL $PHON/hf app/web/hf
  if [ "$MODE" != "--public" ]; then mkdir -p app/web/models/zh; cp -L $PHON/zhm/model_q4.onnx $PHON/zhm/vocab.json app/web/models/zh/; fi
  rm -f app/web/hf/onnx-community/*/resolve/main/onnx/model_int8.onnx
fi
node pack.js
# -light: models download on first use (pinned revisions); -full: models inside, works offline.
DIST=$(pwd)/dist; mkdir -p "$DIST"; rm -f "$DIST"/Kowairo-*-mac-*$( [ "$MODE" = "--no-models" ] && echo -light || echo -full).zip
VARIANT=$([ "$MODE" = "--no-models" ] && echo -light || echo -full)
# Installer folder per architecture: the app, the installer script and the Mandarin model maker, zipped.
VERSION=$(node -p "require('./app/package.json').version")
for A in arm64 x64; do
  D=out/Kowairo-darwin-$A
  cp $SRC/desktop/Cai-dat.command $SRC/desktop/Tao-model-tieng-Trung.command $SRC/tools/zh-model/make_zh_model.py $SRC/LICENSE $SRC/THIRD_PARTY_NOTICES.md "$D"/
  chmod +x "$D"/*.command
  (cd "$D" && rm -f LICENSES.chromium.html.zip && zip -qry "$DIST/Kowairo-$VERSION-mac-$A$VARIANT.zip" .)
done
# Windows and Linux (x64, unsigned): the same app folder zipped. Skip with MAC_ONLY=1.
if [ -z "${MAC_ONLY:-}" ]; then
  for P in win32 linux; do
    PLATFORM=$P node pack.js
    D=out/Kowairo-$P-x64; N=$([ $P = win32 ] && echo windows || echo linux)
    cp $SRC/LICENSE $SRC/THIRD_PARTY_NOTICES.md $SRC/tools/zh-model/make_zh_model.py "$D"/
    rm -f "$DIST/Kowairo-$VERSION-$N-x64$VARIANT.zip"
    (cd out && zip -qry "$DIST/Kowairo-$VERSION-$N-x64$VARIANT.zip" "Kowairo-$P-x64")
  done
fi
ls -la "$DIST"/*.zip
