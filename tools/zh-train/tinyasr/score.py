# The best head of probe.py, on the frozen TinyASR encoder, with the app's own scorer: how often it
# flags natives (FLEURS test), and OMPAL learners. Same steps as l2/small.py, for this model alone.
# usage: python3 score.py <work dir> <out dir>   (PROBE_DIR: probe.py's output)
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); L2 = os.path.abspath(f'{HERE}/../l2')
work, out = map(os.path.abspath, sys.argv[1:3]); os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
probe = os.environ.get('PROBE_DIR', '/kaggle/working/probe'); vocab = f'{probe}/model/vocab.json'
env = {**os.environ, 'MODEL': 'tinyasr', 'CALIB_TAG': 'tinyasr'}
def sh(*a): print('$', ' '.join(a), flush=True); subprocess.run(a, check=True, env=env)
def py(*a): sh(sys.executable, *a)
def node(*a): sh(os.environ.get('NODE', 'node'), *a)

py(f'{L2}/caps.py', vocab, f'{probe}/fleurs-dev', f'{out}/calib', '0.5', '0.65', '0.8')
specs = [f'cap{c}={out}/calib/calib-tinyasr-cap{c}.json' for c in ('0.5', '0.65', '0.8')]
py(f'{L2}/fleurs.py', 'labels', f'{probe}/fleurs-test', f'{work}/fleurs-labels.json')
node(f'{L2}/score.mjs', f'{work}/fleurs-labels.json', f'{probe}/fleurs-test', vocab, f'{out}/fleurs-test-tinyasr.json', *specs)
py(f'{L2}/fleurs.py', 'summary', f'{work}/fleurs-labels.json', f'{out}/fleurs-test-tinyasr.json')
ompal = f'{work}/OMPAL-corpus'
if not os.path.exists(ompal): sh('git', 'clone', '--depth', '1', 'https://github.com/phantomhsieh/OMPAL-corpus', ompal)
py(f'{L2}/ompal.py', ompal, f'{work}/ompal')
py(f'{L2}/infer.py', f'{probe}/model/model_q4.onnx', f'{work}/ompal/list.tsv', f'{work}/lp-ompal')
node(f'{L2}/score.mjs', f'{work}/ompal/labels.json', f'{work}/lp-ompal', vocab, f'{out}/ompal-tinyasr.json', *specs)
py(f'{L2}/report.py', f'{work}/ompal/labels.json', f'{out}/ompal-report.md', f'{out}/ompal-tinyasr.json')
print(open(f'{out}/ompal-report.md').read()); print('SCORE DONE')
