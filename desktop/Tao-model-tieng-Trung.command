#!/bin/bash
# Tạo model chấm từng âm tiếng Trung ngay trên máy này, từ bản gốc của nhóm tác giả trên Hugging Face.
# Kowairo không phân phối model này vì giấy phép của nó chưa được công bố.
# Cần: python3 (có sẵn khi cài Xcode Command Line Tools), khoảng 6 GB RAM trống, 4 GB ổ đĩa tạm,
# tải khoảng 1,5 GB. Mất 10 đến 20 phút.
set -e
cd "$(dirname "$0")"
OUT="$HOME/Library/Application Support/Kowairo/models/zh"
VENV="$HOME/Library/Caches/kowairo-zh-venv"
command -v python3 >/dev/null || { echo "Chưa có python3. Chạy: xcode-select --install rồi thử lại."; exit 1; }
python3 -m venv "$VENV"
"$VENV/bin/pip" install -q --upgrade pip
"$VENV/bin/pip" install -q torch transformers onnx onnxscript onnxruntime
"$VENV/bin/python" make_zh_model.py "$OUT"
rm -rf "$VENV"
echo "Xong. Mở lại Kowairo, vào tiếng Trung và bật Chấm từng âm."
