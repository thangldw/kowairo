# Writes the Kaggle notebooks (train.py and the token table inside each):
#   kowairo-zh-data-a.ipynb, kowairo-zh-data-b.ipynb  CPU: download and convert corpora, save as output
#   kowairo-zh-train.ipynb                           GPU: train run v2 on all corpora from the v1 model
#   kowairo-zh-distill.ipynb                         GPU: distil the trained model into a small student
#   kowairo-zh-small-eval.ipynb                      CPU: the small model against v2 (l2/small.py)
#   kowairo-zh-tinyasr-probe.ipynb                  CPU: small heads on the frozen TinyASR encoder (tinyasr/)
#   kowairo-zh-tinyasr-finetune.ipynb               GPU: trains that encoder from the probe's head (distill.py)
#   kowairo-zh-publish.ipynb                         CPU: upload the trained model to Hugging Face
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(f'{here}/train.py').read()
tok = open(f'{here}/syllable-tokens.json').read()
SETUP = ('import os\nos.makedirs("/kaggle/working/src", exist_ok=True)\n'
         f'open("/kaggle/working/src/syllable-tokens.json", "w").write({tok!r})\n'
         f'open("/kaggle/working/src/train.py", "w").write({src!r})\n'
         'print("ok")\n')

def notebook(name, md, cfg, gpu, script='train.py'):
    cells = [
        {'cell_type': 'markdown', 'metadata': {}, 'source': md},
        {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [],
         'source': '!pip install -q pypinyin soundfile onnx onnx-ir onnxscript onnxruntime\n'},
        {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': SETUP if script == 'train.py' else
         SETUP.replace('print("ok")', f'open("/kaggle/working/src/{script}", "w").write({open(f"{here}/{script}").read()!r})\nprint("ok")')},
        {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [],
         'source': f"!cd /kaggle/working/src && CFG='{json.dumps(cfg)}' python {script}\n"},
    ]
    kaggle = {'accelerator': 'nvidiaTeslaT4' if gpu else 'none', 'isInternetEnabled': True, 'isGpuEnabled': gpu}
    nb = {'cells': cells, 'metadata': {'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'},
          'language_info': {'name': 'python'}, 'kaggle': kaggle}, 'nbformat': 4, 'nbformat_minor': 5}
    json.dump(nb, open(f'{here}/{name}.ipynb', 'w'), ensure_ascii=False, indent=1)
    print('wrote', f'{name}.ipynb', os.path.getsize(f'{here}/{name}.ipynb') // 1024, 'KB')

DATA_MD = """# Kowairo: dữ liệu tiếng Trung ({what})

Tải và chuyển {what} sang FLAC 16 kHz kèm nhãn pinyin, lưu thành output của notebook để phiên train
dùng lại mà không phải tải lại. Chạy bằng **CPU** (không tốn quota GPU), Internet **On**.
Bấm **Save Version → Save & Run All (Commit)**; xong khi log có dòng `DATA SAVED`.
"""
notebook('kowairo-zh-data-a', DATA_MD.format(what='THCHS-30 và AISHELL-3'),
         {'prep_only': True, 'corpora': ['thchs30', 'aishell3']}, gpu=False)
notebook('kowairo-zh-data-b', DATA_MD.format(what='AISHELL-1'),
         {'prep_only': True, 'corpora': ['aishell1']}, gpu=False)
notebook('kowairo-zh-train', """# Kowairo: model chấm phát âm tiếng Trung (run v2)

Train tiếp model nhận dạng âm đầu, vần và thanh điệu pinyin trên THCHS-30, AISHELL-3 và AISHELL-1
(Apache-2.0, khoảng 300 giờ), bắt đầu từ model run v1. Model nền `TencentGameMate/chinese-wav2vec2-large` (MIT).

**Input cần gắn (Add Input → Your Work → Notebooks):** `kowairo-zh-data-a`, `kowairo-zh-data-b`
(dữ liệu đã chuyển) và chính notebook này (checkpoint của phiên trước).
**Session options:** Accelerator **GPU T4 x2**, Internet **On**.

**Kết quả** (tab Output, thư mục `kowairo-zh`): `model_q4.onnx`, `vocab.json`, `hf/` (trọng số PyTorch),
`metrics.json`, `eval-fleurs.zip` (FLEURS dev) và `eval-fleurs-test.zip` (FLEURS test).
""", {'run': 'v2', 'corpora': ['thchs30', 'aishell3', 'aishell1'], 'epochs': 2, 'lr': 3e-5, 'head_lr': 1e-4,
      'warmup': 300, 'budget_hours': 11.0, 'fleurs_splits': ['dev', 'test']}, gpu=True)

notebook('kowairo-zh-distill', """# Kowairo: model tiếng Trung nhỏ (distillation)

Train một model Conformer CTC nhỏ (khoảng 12M tham số, ONNX 4-bit khoảng 14 MB) học theo model lớn của
`kowairo-zh-train`: cùng token, cùng input/output ONNX, nên app chỉ cần đổi file model và ngưỡng.
Loss = 0.3 × CTC trên nhãn pinyin + 0.7 × KL với xác suất của model lớn (temperature 2).

**Input cần gắn (Add Input → Your Work → Notebooks):** `kowairo-zh-data-a`, `kowairo-zh-data-b` (dữ liệu),
`kowairo-zh-train` (model thầy, thư mục `kowairo-zh/hf/`; không gắn thì tải bản đã publish trên Hugging Face)
và chính notebook này (checkpoint của phiên trước, từ phiên thứ hai).
**Session options:** Accelerator **GPU T4 x2**, Internet **On**. Số epoch tự chọn cho vừa một phiên (`epochs` 0);
nếu log chưa có `TRAINING DONE` thì chạy thêm một phiên.

**Kết quả** (tab Output, thư mục `kowairo-zh-small`): `model_q4.onnx`, `vocab.json`, `student.pt`, `metrics.json`,
`eval-fleurs.zip` và `eval-fleurs-test.zip` (so với model lớn bằng `compare.py`).
""", {'run': 's1', 'corpora': ['thchs30', 'aishell3', 'aishell1'], 'epochs': 0, 'budget_hours': 11.0,
      'fleurs_splits': ['dev', 'test']}, gpu=True, script='distill.py')

PUBLISH = f"""import glob, os, subprocess, sys
os.makedirs('/kaggle/working/src', exist_ok=True)
open('/kaggle/working/src/publish.py', 'w').write({open(f'{here}/publish.py').read()!r})
open('/kaggle/working/src/metrics.json', 'w').write({open(f'{here}/metrics-v2.json').read()!r})
model, = glob.glob('/kaggle/input/**/model_q4.onnx', recursive=True)
os.makedirs('/kaggle/working/model', exist_ok=True)
out = os.path.dirname(model)
for f in ('model_q4.onnx', 'vocab.json', 'hf/config.json', 'hf/model.safetensors'):
    if os.path.exists(os.path.join(out, f)):  # hf/: PyTorch weights, for transformers users
        os.symlink(os.path.join(out, f), f'/kaggle/working/model/{{os.path.basename(f)}}')
subprocess.run([sys.executable, '/kaggle/working/src/publish.py', '/kaggle/working/model', '/kaggle/working/src/metrics.json'], check=True)
"""
nb = {'cells': [
    {'cell_type': 'markdown', 'metadata': {}, 'source': 'Uploads the output of `kowairo-zh-train` to Hugging Face. Attach the secret `HF_TOKEN` (Add-ons → Secrets), Internet **On**.'},
    {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': PUBLISH}],
    'metadata': {'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'}, 'language_info': {'name': 'python'}},
    'nbformat': 4, 'nbformat_minor': 5}
json.dump(nb, open(f'{here}/kowairo-zh-publish.ipynb', 'w'), ensure_ascii=False, indent=1)

SMALL_EVAL = """import os, subprocess
if not os.path.exists('/tmp/kowairo'):
    subprocess.run(['git', 'clone', '--depth', '1', 'https://github.com/thangldw/kowairo', '/tmp/kowairo'], check=True)
os.environ['L2_SCRIPT'] = 'small.py'
exec(open('/tmp/kowairo/tools/zh-train/l2/kaggle.py').read())
"""
nb = {'cells': [
    {'cell_type': 'markdown', 'metadata': {}, 'source': """# Kowairo: model tiếng Trung nhỏ so với v2

Chạy `tools/zh-train/l2/small.py` từ nhánh `main`: tính ngưỡng cho model nhỏ trên FLEURS dev, rồi chấm cả hai model
bằng chính bộ chấm của app trên người bản xứ (FLEURS test) và người học (OMPAL, CC BY 4.0).

**Input cần gắn:** output của `kowairo-zh-distill` (thư mục `kowairo-zh-small/`, bắt buộc) và của `kowairo-zh-train`
(log-probabilities FLEURS của v2; không gắn thì chấm lại ở đây). **Settings:** Internet **On**, accelerator **None**.

**Kết quả** (`/kaggle/working/l2/`): `small-summary.json`, `ompal-report.md`, `calib-small/` (ngưỡng cho model nhỏ).
"""},
    {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': SMALL_EVAL},
    {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [],
     'source': "print(open('/kaggle/working/l2/small-summary.json').read())\nprint(open('/kaggle/working/l2/ompal-report.md').read())"}],
    'metadata': {'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'}, 'language_info': {'name': 'python'},
                 'kaggle': {'accelerator': 'none', 'isInternetEnabled': True, 'isGpuEnabled': False}},
    'nbformat': 4, 'nbformat_minor': 5}
json.dump(nb, open(f'{here}/kowairo-zh-small-eval.ipynb', 'w'), ensure_ascii=False, indent=1)
print('wrote kowairo-zh-small-eval.ipynb')

PROBE = """import os, subprocess, sys
BRANCH = 'claude/zh-tinyasr-probe'  # main once it is merged
if not os.path.exists('/tmp/kowairo'):
    url = 'https://github.com/thangldw/kowairo'
    if subprocess.run(['git', 'clone', '-q', '--depth', '1', '--branch', BRANCH, url, '/tmp/kowairo']).returncode:
        subprocess.run(['git', 'clone', '-q', '--depth', '1', url, '/tmp/kowairo'], check=True)
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'pypinyin', 'soundfile', 'onnx', 'onnx-ir', 'onnxruntime'], check=True)
p = subprocess.Popen([sys.executable, '-u', '-W', 'ignore', '/tmp/kowairo/tools/zh-train/tinyasr/probe.py'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
for line in p.stdout:
    if 'onnxruntime.quantization' not in line: print(line, end='', flush=True)
assert p.wait() == 0, p.returncode
"""
nb = {'cells': [
    {'cell_type': 'markdown', 'metadata': {}, 'source': """# Kowairo: encoder tiếng Trung của TinyASR còn giữ thanh điệu không?

Train vài head CTC nhỏ trên encoder TinyASR **đóng băng** (Apache-2.0), đo tone trên FLEURS như `train.py`, rồi chấm head tốt nhất
bằng bộ chấm của app trên người bản xứ (FLEURS test) và người học (OMPAL, CC BY 4.0).

**Input cần gắn:** output của `kowairo-zh-data-a` và `kowairo-zh-data-b`. **Settings:** Internet **On**, accelerator **None**.

**Kết quả:** `probe/probe.json`, `l2/ompal-report.md`.
"""},
    {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': PROBE},
    {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [],
     'source': "os.environ['L2_SCRIPT'] = '../tinyasr/score.py'\nexec(open('/tmp/kowairo/tools/zh-train/l2/kaggle.py').read())"}],
    'metadata': {'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'}, 'language_info': {'name': 'python'},
                 'kaggle': {'accelerator': 'none', 'isInternetEnabled': True, 'isGpuEnabled': False}},
    'nbformat': 4, 'nbformat_minor': 5}
json.dump(nb, open(f'{here}/kowairo-zh-tinyasr-probe.ipynb', 'w'), ensure_ascii=False, indent=1)
print('wrote kowairo-zh-tinyasr-probe.ipynb')

FINETUNE = """import json, os, subprocess, sys
BRANCH = 'claude/zh-tinyasr-finetune'  # main once it is merged
if not os.path.exists('/tmp/kowairo'):
    url = 'https://github.com/thangldw/kowairo'
    if subprocess.run(['git', 'clone', '-q', '--depth', '1', '--branch', BRANCH, url, '/tmp/kowairo']).returncode:
        subprocess.run(['git', 'clone', '-q', '--depth', '1', url, '/tmp/kowairo'], check=True)
subprocess.run(['git', '-C', '/tmp/kowairo', 'log', '-1', '--format=kowairo commit %H'], check=True)
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'pypinyin', 'soundfile', 'onnx', 'onnx-ir', 'onnxruntime'], check=True)
def distill(**cfg):
    cfg = dict(student='tinyasr', one_speed=True, lr=5e-4, encoder_lr=1e-4, warmup=500, forward_sec=500, step_sec=300, **cfg)
    p = subprocess.Popen([sys.executable, '-u', '-W', 'ignore', '/tmp/kowairo/tools/zh-train/distill.py'], env={**os.environ, 'CFG': json.dumps(cfg)},
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for line in p.stdout:
        if 'onnxruntime.quantization' not in line: print(line, end='', flush=True)
    assert p.wait() == 0, p.returncode
# 100 steps and every later stage on one corpus, so that a fault costs minutes of GPU and not hours
distill(run='check', corpora=['thchs30'], limit=3000, steps=100, epochs=10, eval_limit=20, fleurs_splits=['dev'], out='/kaggle/tmp/check/kowairo-zh-small', tmp='/kaggle/tmp/check')
"""
RUN = """distill(run='tinyasr1', corpora=['thchs30', 'aishell3', 'aishell1'], epochs=0, budget_hours=5.0, gate_epoch=3, gate=94.0, fleurs_splits=['dev', 'test'])
"""
nb = {'cells': [
    {'cell_type': 'markdown', 'metadata': {}, 'source': """# Kowairo: train encoder tiếng Trung của TinyASR

Train cả encoder TinyASR (57M tham số, Apache-2.0) cùng head của `kowairo-zh-tinyasr-probe`, học theo v2 như `distill.py`,
với trọng số làm tròn 4-bit ngay khi train. Ô đầu chạy thử 100 bước, ô sau train thật, tối đa 5 giờ.
Dừng sau epoch 3 nếu tone đúng trên FLEURS dev dưới 94%.

**Input cần gắn:** output của `kowairo-zh-data-a`, `kowairo-zh-data-b`, `kowairo-zh-train` và `kowairo-zh-tinyasr-probe`.
**Settings:** accelerator **GPU T4 x2**, Internet **On**.

**Kết quả** (`kowairo-zh-small/`): cùng dạng với `kowairo-zh-distill`, nên `kowairo-zh-small-eval` chấm được khi gắn output này thay cho nó.
"""},
    {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': FINETUNE},
    {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': RUN}],
    'metadata': {'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'}, 'language_info': {'name': 'python'},
                 'kaggle': {'accelerator': 'nvidiaTeslaT4', 'isInternetEnabled': True, 'isGpuEnabled': True}},
    'nbformat': 4, 'nbformat_minor': 5}
json.dump(nb, open(f'{here}/kowairo-zh-tinyasr-finetune.ipynb', 'w'), ensure_ascii=False, indent=1)
print('wrote kowairo-zh-tinyasr-finetune.ipynb')
