# Writes kowairo-zh-train.ipynb: one self-contained Kaggle notebook (train.py and the token table inside).
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(f'{here}/train.py').read()
tok = open(f'{here}/syllable-tokens.json').read()
md = """# Kowairo: model chấm phát âm tiếng Trung

Train model nhận dạng âm đầu, vần và thanh điệu pinyin cho Kowairo, từ dữ liệu có giấy phép mở
(AISHELL-3, THCHS-30: Apache-2.0) và model nền `TencentGameMate/chinese-wav2vec2-large` (MIT).

**Cài đặt notebook (cột phải, Session options):** Accelerator **GPU T4 x2**, Internet **On**
(cần tài khoản Kaggle đã xác minh số điện thoại).

**Mỗi phiên:** bấm **Save Version → Save & Run All (Commit)**. Phiên chạy nền tối đa khoảng 11 giờ,
tự lưu checkpoint, xuất model và chấm thử trên FLEURS. Không cần mở trình duyệt trong lúc chạy.

**Phiên tiếp theo:** mở notebook, **Add Input → Your Work → Notebooks → chọn chính notebook này
(phiên bản mới nhất)**, rồi Save & Run All lần nữa. Notebook tự tìm checkpoint cũ và train tiếp.
Lặp lại tới khi log có dòng `TRAINING DONE`.

**Kết quả** (tab Output): `kowairo-zh/model_q4.onnx`, `vocab.json`, `eval-fleurs.zip`.
Gửi `eval-fleurs.zip` (khoảng 40 MB) cho Claude để so với model cũ bằng đúng các bài đo của app.
"""
cells = [
    {'cell_type': 'markdown', 'metadata': {}, 'source': md},
    {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [],
     'source': '!pip install -q pypinyin soundfile onnx onnx-ir onnxscript onnxruntime\n'},
    {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [],
     'source': 'import os\nos.makedirs("/kaggle/working/src", exist_ok=True)\n'
               f'open("/kaggle/working/src/syllable-tokens.json", "w").write({tok!r})\n'
               f'open("/kaggle/working/src/train.py", "w").write({src!r})\n'
               'print("ok")\n'},
    {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [],
     'source': '# Settings can be changed here, e.g. CFG=\'{"corpora": ["thchs30", "aishell3", "aishell1"]}\'\n'
               '!cd /kaggle/working/src && python train.py\n'},
]
nb = {'cells': cells, 'metadata': {'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'},
      'language_info': {'name': 'python'}, 'kaggle': {'accelerator': 'nvidiaTeslaT4', 'isInternetEnabled': True, 'isGpuEnabled': True}},
      'nbformat': 4, 'nbformat_minor': 5}
json.dump(nb, open(f'{here}/kowairo-zh-train.ipynb', 'w'), ensure_ascii=False, indent=1)
print('wrote kowairo-zh-train.ipynb', os.path.getsize(f'{here}/kowairo-zh-train.ipynb') // 1024, 'KB')
