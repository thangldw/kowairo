# The small Mandarin model (distill.py) against v2, on the same clips and with the app's own scorer,
# for the Kaggle notebook kowairo-zh-small-eval (CPU, Internet on) or any Linux machine with Python 3
# and Node 18+. Same steps as run.py, with v2 as the reference instead of the previous model:
#   1. small from the attached output of kowairo-zh-distill (folder kowairo-zh-small/), or SMALL_DIR;
#      v2 at its pinned commit from Hugging Face (as run.py), or V2_DIR
#   2. FLEURS dev and test log-probabilities of each model: its notebook's eval-fleurs*.zip when
#      attached, otherwise FLEURS is downloaded and scored here
#   3. thresholds for small, calibrated on FLEURS dev with several ceilings; v2 keeps calib-v2.json
#   4. FLEURS test natives and OMPAL learners scored with the app's scorer, both models
#   5. small-summary.json: how often each model flags natives (FLEURS test), beside the OMPAL report
# usage: python3 small.py <work dir> <out dir>
import glob, json, os, shutil, subprocess, sys, tarfile, urllib.request, zipfile
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(f'{HERE}/../../..')
work, out = map(os.path.abspath, sys.argv[1:3]); os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
INPUT = os.environ.get('INPUT_DIR', '/kaggle/input')
REV = '5b57f982955aa960f1b91c5aac1068d8bb3abd49'  # v2, as in run.py and the app's calib-v2.json
HF_REPOS = ['thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc', 'thangldw/kowairo-zh-phoneme']
CAPS = ['0.5', '0.65', '0.8']
def sh(*a, **k): print('$', ' '.join(a), flush=True); return subprocess.run(a, check=True, **k)
def py(*a, env=None): return sh(sys.executable, *a, env=env)
def node(*a, model): return sh(os.environ.get('NODE', 'node'), *a, env={**os.environ, 'MODEL': model})
def found(folder, name):
    hits = sorted(glob.glob(f'{INPUT}/**/{folder}/{name}', recursive=True))
    return hits[-1] if hits else None

# 1. models
small = os.environ.get('SMALL_DIR') or (os.path.dirname(found('kowairo-zh-small', 'model_q4.onnx') or '') or None)
if not small: sys.exit('no small model: attach the output of kowairo-zh-distill, or set SMALL_DIR')
v2 = os.environ.get('V2_DIR') or f'{work}/v2'
os.makedirs(v2, exist_ok=True)
for f in ('model_q4.onnx', 'vocab.json'):
    if os.path.exists(f'{v2}/{f}'): continue
    for r in HF_REPOS:
        try: urllib.request.urlretrieve(f'https://huggingface.co/{r}/resolve/{REV}/{f}', f'{v2}/{f}'); print('got', f, 'from', r, flush=True); break
        except Exception as e: print(r, f, e, flush=True)
    else: sys.exit(f'could not download {f}')
if json.load(open(f'{small}/vocab.json')) != json.load(open(f'{v2}/vocab.json')): sys.exit('small and v2 have different vocabularies')
print('small', small, f"{os.path.getsize(f'{small}/model_q4.onnx') / 1e6:.0f} MB | v2", v2, f"{os.path.getsize(f'{v2}/model_q4.onnx') / 1e6:.0f} MB", flush=True)

# 2. FLEURS log-probabilities
def fleurs_audio(split):
    src = f'{work}/fleurs-audio-{split}'; os.makedirs(src, exist_ok=True)
    if not os.path.exists(f'{src}/list.tsv'):
        root = 'https://huggingface.co/datasets/google/fleurs/resolve/main/data/cmn_hans_cn'
        urllib.request.urlretrieve(f'{root}/{split}.tsv', f'{src}/{split}.tsv')
        urllib.request.urlretrieve(f'{root}/audio/{split}.tar.gz', f'{src}/a.tar.gz')
        with tarfile.open(f'{src}/a.tar.gz') as tf: tf.extractall(src)
        os.remove(f'{src}/a.tar.gz')
        wavs = {os.path.basename(w): w for w in glob.glob(f'{src}/**/*.wav', recursive=True)}
        with open(f'{src}/list.tsv', 'w', encoding='utf-8') as f:
            for line in open(f'{src}/{split}.tsv', encoding='utf-8'):
                r = line.rstrip('\n').split('\t')
                if r[1] in wavs: f.write(f'{r[1][:-4]}\t{wavs[r[1]]}\t{r[2]}\n')
    return f'{src}/list.tsv'
def fleurs_lp(tag, model, folder, split):
    d = f'{work}/fleurs-{tag}-{split}'
    if glob.glob(f'{d}/*.npy'): return d
    z = found(folder, 'eval-fleurs.zip' if split == 'dev' else f'eval-fleurs-{split}.zip')
    if z: print('using', z, flush=True); zipfile.ZipFile(z).extractall(d); return d
    py(f'{HERE}/infer.py', f'{model}/model_q4.onnx', fleurs_audio(split), d); return d
lp = {(t, s): fleurs_lp(t, m, f, s) for t, m, f in (('small', small, 'kowairo-zh-small'), ('v2', v2, 'kowairo-zh')) for s in ('dev', 'test')}

# 3. thresholds for small
py(f'{HERE}/caps.py', f'{small}/vocab.json', lp['small', 'dev'], f'{out}/calib-small', *CAPS, env={**os.environ, 'CALIB_TAG': 'small'})
small_specs = [f'cap{c}={out}/calib-small/calib-small-cap{c}.json' for c in CAPS]
v2_specs = [f'calib-v2={REPO}/tools/zh-train/calib-v2.json']

# 4. FLEURS test natives (labels from the clips both models scored) and OMPAL
py(f'{HERE}/fleurs.py', 'labels', lp['small', 'test'], f'{work}/fleurs-test-labels.json')
for tag, model, specs in (('small', small, small_specs), ('v2', v2, v2_specs)):
    node(f'{HERE}/score.mjs', f'{work}/fleurs-test-labels.json', lp[tag, 'test'], f'{model}/vocab.json', f'{out}/fleurs-test-{tag}.json', *specs, model=tag)
    py(f'{HERE}/fleurs.py', 'summary', f'{work}/fleurs-test-labels.json', f'{out}/fleurs-test-{tag}.json')
ompal = os.environ.get('OMPAL_DIR') or f'{work}/OMPAL-corpus'
if not os.path.exists(ompal): sh('git', 'clone', '--depth', '1', 'https://github.com/phantomhsieh/OMPAL-corpus', ompal)
sh('git', '-C', ompal, 'log', '-1', '--format=OMPAL commit %H')
py(f'{HERE}/ompal.py', ompal, f'{work}/ompal')
for tag, model, specs in (('small', small, small_specs), ('v2', v2, v2_specs)):
    py(f'{HERE}/infer.py', f'{model}/model_q4.onnx', f'{work}/ompal/list.tsv', f'{work}/lp-ompal-{tag}')
    node(f'{HERE}/score.mjs', f'{work}/ompal/labels.json', f'{work}/lp-ompal-{tag}', f'{model}/vocab.json', f'{out}/ompal-{tag}.json', *specs, model=tag)
py(f'{HERE}/report.py', f'{work}/ompal/labels.json', f'{out}/ompal-report.md', f'{out}/ompal-small.json', f'{out}/ompal-v2.json')

# 5. summary
nat = {**json.load(open(f'{out}/fleurs-test-small-natives.json')), **json.load(open(f'{out}/fleurs-test-v2-natives.json'))}
summary = {'small_mb': round(os.path.getsize(f'{small}/model_q4.onnx') / 1e6, 1), 'v2_mb': round(os.path.getsize(f'{v2}/model_q4.onnx') / 1e6, 1),
           'fleurs_test_natives_flagged_pct': {k: {p: round(100 * v[p]['flagged'], 2) for p in ('initial', 'final', 'tone')} for k, v in nat.items()}}
json.dump(summary, open(f'{out}/small-summary.json', 'w'), indent=1)
print(json.dumps(summary, indent=1))
print('all done ->', out)
