# Entry point of the Kaggle notebook kowairo-zh-l2-eval: installs what the Kaggle image lacks
# (Node 18+ comes from the nodejs-wheel-binaries package when the image has none), then runs run.py.
# usage (notebook cell, after cloning the repository to /tmp/kowairo):
#   exec(open('/tmp/kowairo/tools/zh-train/l2/kaggle.py').read())
# L2_SCRIPT picks the script (default run.py; small.py compares the small model with v2).
import os, shutil, subprocess, sys
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'pypinyin', 'onnx', 'onnxruntime', 'onnxconverter-common', 'onnx-ir', 'soundfile'], check=True)
def node_ok(n):
    try: return bool(n) and int(subprocess.run([n, '--version'], capture_output=True, text=True).stdout.strip().lstrip('v').split('.')[0]) >= 18
    except Exception: return False
node = shutil.which('node')
if not node_ok(node):
    subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'nodejs-wheel-binaries'], check=True)
    node = shutil.which('node') or os.path.join(os.path.dirname(sys.executable), 'node')
    if not node_ok(node):
        import nodejs_wheel; node = os.path.join(os.path.dirname(nodejs_wheel.__file__), 'bin', 'node')
assert node_ok(node), 'Node 18+ is needed'
os.environ['NODE'] = node
print('node', subprocess.run([node, '--version'], capture_output=True, text=True).stdout.strip(), '|',
      subprocess.run(['git', '-C', '/tmp/kowairo', 'log', '-1', '--format=kowairo commit %H'], capture_output=True, text=True).stdout.strip(), flush=True)
p = subprocess.Popen([sys.executable, '-u', f"/tmp/kowairo/tools/zh-train/l2/{os.environ.get('L2_SCRIPT', 'run.py')}", '/tmp/l2work', '/kaggle/working/l2'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
for line in p.stdout:
    if 'Warning' not in line: print(line, end='', flush=True)
assert p.wait() == 0, f'run.py failed with exit code {p.returncode}'
