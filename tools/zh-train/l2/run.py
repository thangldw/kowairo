# The whole evaluation in one go, for the Kaggle notebook kowairo-zh-l2-eval (CPU, Internet on) or any
# Linux machine with Python 3, Node 18+ and about 8 GB of memory.
#   1. v2 model at its pinned commit from Hugging Face; the previous model built by
#      tools/zh-model/make_zh_model.py exactly as app users build it (kept out of the outputs: its licence
#      is not stated).
#   2. Thresholds recalibrated with several ceilings on FLEURS dev (eval-fleurs.zip from the
#      kowairo-zh-train notebook if attached as input, otherwise FLEURS is downloaded and scored here).
#   3. Both models on OMPAL (46 French learners, 3 native speakers) with the app's own scorer.
# usage: python3 run.py <work dir> <out dir>
import glob, json, os, shutil, subprocess, sys, tarfile, urllib.request, zipfile
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(f'{HERE}/../../..')
work, out = map(os.path.abspath, sys.argv[1:3]); os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
REV = '5b57f982955aa960f1b91c5aac1068d8bb3abd49'
HF_REPOS = ['thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc', 'thangldw/kowairo-zh-phoneme']  # renamed; the old name redirects
CAPS = ['0.5', '0.65', '0.8', '0.9', '0.95']
TONE_OK = ['0.2', '0.4', '0.5', '0.6']
def sh(*a, **k): print('$', ' '.join(a), flush=True); return subprocess.run(a, check=True, **k)
def py(*a): return sh(sys.executable, *a)
def node(*a, model):
    return sh(os.environ.get('NODE', 'node'), *a, env={**os.environ, 'MODEL': model})

# 1. models
v2 = f'{work}/v2'; os.makedirs(v2, exist_ok=True)
for f in ('model_q4.onnx', 'vocab.json'):
    if os.path.exists(f'{v2}/{f}'): continue
    for r in HF_REPOS:
        try: urllib.request.urlretrieve(f'https://huggingface.co/{r}/resolve/{REV}/{f}', f'{v2}/{f}'); print('got', f, 'from', r, flush=True); break
        except Exception as e: print(r, f, e, flush=True)
    else: sys.exit(f'could not download {f}')
old = f'{work}/old'
if not os.path.exists(f'{old}/model_q4.onnx'): py(f'{REPO}/tools/zh-model/make_zh_model.py', old)

# 2. FLEURS log-probabilities of v2, dev for calibrating and test for checking
def fleurs_lp(split):
    d = f'{work}/fleurs-{split}'
    if glob.glob(f'{d}/*.npy'): return d
    name = 'eval-fleurs.zip' if split == 'dev' else f'eval-fleurs-{split}.zip'
    found = glob.glob(f'/kaggle/input/**/{name}', recursive=True)
    if found:
        print('using', found[0], flush=True); zipfile.ZipFile(found[0]).extractall(d); return d
    src = f'{work}/fleurs-audio-{split}'; os.makedirs(src, exist_ok=True)
    root = 'https://huggingface.co/datasets/google/fleurs/resolve/main/data/cmn_hans_cn'
    if not os.path.exists(f'{src}/{split}.tsv'):
        urllib.request.urlretrieve(f'{root}/{split}.tsv', f'{src}/{split}.tsv')
        urllib.request.urlretrieve(f'{root}/audio/{split}.tar.gz', f'{src}/a.tar.gz')
        with tarfile.open(f'{src}/a.tar.gz') as tf: tf.extractall(src)
        os.remove(f'{src}/a.tar.gz')
    wavs = {os.path.basename(w): w for w in glob.glob(f'{src}/**/*.wav', recursive=True)}
    with open(f'{src}/list.tsv', 'w', encoding='utf-8') as f:
        for line in open(f'{src}/{split}.tsv', encoding='utf-8'):
            r = line.rstrip('\n').split('\t')
            if r[1] in wavs: f.write(f'{r[1][:-4]}\t{wavs[r[1]]}\t{r[2]}\n')
    py(f'{HERE}/infer.py', f'{v2}/model_q4.onnx', f'{src}/list.tsv', d); return d
dev, test = fleurs_lp('dev'), fleurs_lp('test')

# 3. thresholds with several ceilings (calibrated on dev; held-out half of dev reported by the tool)
py(f'{HERE}/caps.py', f'{v2}/vocab.json', dev, f'{out}/calib', *CAPS)
calibs = {f'cap{c}': f'{out}/calib/calib-v2-cap{c}.json' for c in CAPS}
v2_specs = [f'{k}={v}' for k, v in calibs.items()] + [f'cap0.8-tone{t}={calibs["cap0.8"]}@{t}' for t in TONE_OK]
old_specs = ['app=app'] + [f'app-tone{t}=app@{t}' for t in TONE_OK]

# 4. FLEURS test natives with the app's scorer
py(f'{HERE}/fleurs.py', 'labels', test, f'{work}/fleurs-test-labels.json')
node(f'{HERE}/score.mjs', f'{work}/fleurs-test-labels.json', test, f'{v2}/vocab.json', f'{out}/fleurs-test-v2.json', *v2_specs, model='v2')
py(f'{HERE}/fleurs.py', 'summary', f'{work}/fleurs-test-labels.json', f'{out}/fleurs-test-v2.json')

# 5. OMPAL
ompal = f'{work}/OMPAL-corpus'
if not os.path.exists(ompal): sh('git', 'clone', '--depth', '1', 'https://github.com/phantomhsieh/OMPAL-corpus', ompal)
sh('git', '-C', ompal, 'log', '-1', '--format=OMPAL commit %H')
py(f'{HERE}/ompal.py', ompal, f'{work}/ompal')
for tag, model, specs in (('v2', v2, v2_specs), ('old', old, old_specs)):
    py(f'{HERE}/infer.py', f'{model}/model_q4.onnx', f'{work}/ompal/list.tsv', f'{work}/lp-ompal-{tag}')
    node(f'{HERE}/score.mjs', f'{work}/ompal/labels.json', f'{work}/lp-ompal-{tag}', f'{model}/vocab.json', f'{out}/ompal-{tag}.json', *specs, model=tag)
py(f'{HERE}/report.py', f'{work}/ompal/labels.json', f'{out}/ompal-report.md', f'{out}/ompal-v2.json', f'{out}/ompal-old.json')
shutil.copy(f'{work}/ompal/labels.json', f'{out}/ompal-labels.json')
print('all done ->', out)
