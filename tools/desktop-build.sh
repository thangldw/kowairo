#!/usr/bin/env bash
# Reproducible public Mac build: fetches every dependency from npm and Hugging Face (all under open
# licences), lays out a build folder next to this repository and
# runs desktop/build.sh twice. Output: ../kowairo-mac/dist/Kowairo-<version>-mac-{arm64,x64}-{full,light}.zip
# Signing: set the APPLE_* variables described in desktop/build.sh (macOS only). LIGHT_ONLY=1 skips the -full builds.
set -euo pipefail
REPO=$(cd "$(dirname "$0")/.." && pwd)
BUILD=$REPO/../kowairo-mac
DEPS=${DEPS:-$REPO/../kowairo-deps}
HF=https://huggingface.co

mkdir -p "$DEPS"/{g2p,tjs,ort,hf}
cd "$DEPS"
unpack() { # npm package spec, destination: the package's files land in destination
  local tgz; tgz=$(npm pack --silent "$1" | tail -1)
  rm -rf "$2" && mkdir -p "$2" && tar -xzf "$tgz" -C "$2" --strip-components=1 && rm "$tgz"
}
[ -f g2p/kuromoji/build/kuromoji.js ] || unpack kuromoji@0.1.2 g2p/kuromoji
[ -f g2p/pinyin-pro/dist/index.mjs ] || unpack pinyin-pro@3.29.5 g2p/pinyin-pro
if [ ! -f ort/ort.all.min.mjs ]; then unpack onnxruntime-web@1.31.1 _ort && cp _ort/dist/* ort/ && rm -rf _ort; fi
if [ ! -f tjs/transformers.min.js ]; then
  unpack @huggingface/transformers@4.3.2 _tjs && cp _tjs/dist/transformers.min.js tjs/ && rm -rf _tjs
  # the onnxruntime-web build transformers.js 4.3.2 was made with
  unpack onnxruntime-web@1.31.0-dev.20260914-8d85527a0 _tort && cp _tort/dist/ort-wasm-simd-threaded.* tjs/ && rm -rf _tort
fi
get() { # repo, file, revision (default main)
  local out="hf/$1/resolve/main/$2"
  [ -s "$out" ] && return
  # Named only when complete: a broken download must not be taken for the model on the next run.
  mkdir -p "$(dirname "$out")" && curl -fsSL --retry 3 -C - -o "$out.part" "$HF/$1/resolve/${3:-main}/$2" && mv "$out.part" "$out"
}
for f in onnx/model_q4.onnx vocab.json; do get air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX $f; done
for f in onnx/model_q4f16.onnx vocab.json; do get onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX $f; done
for f in model_q4.onnx vocab.json; do get thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc $f 5b57f982955aa960f1b91c5aac1068d8bb3abd49; done
for f in config.json generation_config.json preprocessor_config.json tokenizer.json tokenizer_config.json added_tokens.json \
  special_tokens_map.json normalizer.json vocab.json merges.txt onnx/encoder_model_quantized.onnx onnx/decoder_model_merged_quantized.onnx; do
  get onnx-community/whisper-small $f
done

# build folder: packaging files at the top, the Electron app in app/
mkdir -p "$BUILD/app"
cp "$REPO"/desktop/{build.sh,pack.js,entitlements.plist,Info.extra.plist,Kowairo.icns} "$BUILD"/
cp "$REPO"/desktop/{main.js,preload.js,package.json} "$BUILD/app/"
cat > "$BUILD/package.json" <<'EOF'
{ "name": "kowairo-mac", "private": true, "devDependencies": { "@electron/packager": "^20.3.1", "electron": "^45.5.0" } }
EOF
cd "$BUILD" && npm install --silent --no-audit --no-fund
[ -n "${LIGHT_ONLY:-}" ] || SRC_OVERRIDE=$REPO PHON=$DEPS ./build.sh --public
SRC_OVERRIDE=$REPO PHON=$DEPS ./build.sh --no-models
