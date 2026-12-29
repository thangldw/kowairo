# Entry point of the Kaggle notebook kowairo-zh-l1-sim: installs pypinyin and Node 18+ (as ../l2/kaggle.py
# does), then runs run.py. Notebook cell, after cloning the repository to /tmp/kowairo:
#   exec(open('/tmp/kowairo/tools/zh-train/l1/kaggle.py').read())
import os, shutil, subprocess, sys
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'pypinyin'], check=True)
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
print(subprocess.run(['git', '-C', '/tmp/kowairo', 'log', '-1', '--format=kowairo commit %H'], capture_output=True, text=True).stdout.strip(), flush=True)
p = subprocess.Popen([sys.executable, '-u', '/tmp/kowairo/tools/zh-train/l1/run.py', '/tmp/l1work', '/kaggle/working/l1'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
for line in p.stdout: print(line, end='', flush=True)
assert p.wait() == 0, f'run.py failed with exit code {p.returncode}'
