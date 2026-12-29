# Simulated learner errors by first language (l1sim.mjs) in one go, for the Kaggle notebook
# kowairo-zh-l1-sim (CPU, Internet on) or any machine with Python 3, Node 18+ and the FLEURS
# log-probabilities of the v2 model (eval-fleurs.zip and eval-fleurs-test.zip, output of the notebook
# kowairo-zh-train, or the folders ../l2/run.py makes).
# usage: python3 run.py <work dir> <out dir>
import glob, os, subprocess, sys, urllib.request, zipfile
HERE = os.path.dirname(os.path.abspath(__file__))
work, out = map(os.path.abspath, sys.argv[1:3]); os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
REV = '5b57f982955aa960f1b91c5aac1068d8bb3abd49'
def sh(*a, **k): print('$', ' '.join(a), flush=True); return subprocess.run(a, check=True, **k)
vocab = f'{work}/vocab.json'
if not os.path.exists(vocab):
    urllib.request.urlretrieve(f'https://huggingface.co/thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc/resolve/{REV}/vocab.json', vocab)
def lp(split):
    d = f'{work}/fleurs-{split}'
    if glob.glob(f'{d}/*.npy'): return d
    name = 'eval-fleurs.zip' if split == 'dev' else f'eval-fleurs-{split}.zip'
    found = glob.glob(f'/kaggle/input/**/{name}', recursive=True) or glob.glob(f'{work}/{name}')
    if not found: sys.exit(f'{name} not found: attach the kowairo-zh-train output, or run ../l2/run.py first')
    print('using', found[0], flush=True); zipfile.ZipFile(found[0]).extractall(d); return d
labels = {}
for split in ('dev', 'test'):
    d = lp(split); labels[split] = (f'{work}/fleurs-{split}-labels.json', d)
    sh(sys.executable, f'{HERE}/../l2/fleurs.py', 'labels', d, labels[split][0])
sh(os.environ.get('NODE', 'node'), f'{HERE}/l1sim.mjs', *labels['dev'], *labels['test'], vocab, f'{HERE}/confusions.json', out)
print('all done ->', out)
