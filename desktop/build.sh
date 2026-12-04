#!/usr/bin/env bash
# Builds Kowairo.app for macOS (arm64 and x64) from ../kowairo. Usage: ./build.sh [--no-models]
set -euo pipefail
cd "$(dirname "$0")"; SRC=..; PHON=${PHON:-../phon/root}
rm -rf app/web out; mkdir -p app/web
cp -r $SRC/index.html $SRC/styles.css $SRC/manifest.webmanifest $SRC/sw.js $SRC/src $SRC/audio $SRC/data app/web/; mkdir -p app/web/icons; cp $SRC/icons/*.png app/web/icons/
cp -rL $PHON/g2p app/web/g2p
mkdir -p app/web/tjs; cp -L $PHON/tjs/* app/web/tjs/
mkdir -p app/web/ort; cp -L $PHON/ort/ort.all.min.mjs $PHON/ort/ort-wasm-simd-threaded.* app/web/ort/
if [ "${1:-}" != "--no-models" ]; then
  cp -rL $PHON/hf app/web/hf; mkdir -p app/web/models/zh; cp -L $PHON/zhm/model_q4.onnx $PHON/zhm/vocab.json app/web/models/zh/
  rm -f app/web/hf/onnx-community/*/resolve/main/onnx/model_int8.onnx
fi
npx @electron/packager app Kowairo --platform=darwin --arch=arm64,x64 --out=out --overwrite \
  --extend-info=Info.extra.plist --app-bundle-id=local.kowairo.app --app-category-type=public.app-category.education --no-prune --icon=$(pwd)/Kowairo
