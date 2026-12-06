# Old Mandarin model against a newly trained one, on the same FLEURS dev clips and with the same
# measures the app was calibrated with (tools/phoneme-calibrate-zh.py, tools/zh-pairs.py).
# usage: python3 compare.py <eval-fleurs.zip> <new vocab.json> <old lp dir> <old vocab.json> <work dir>
import glob, os, subprocess, sys, zipfile
zip_path, new_vocab, old_dir, old_vocab, work = sys.argv[1:6]
tools = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
new_all = f'{work}/new_all'; os.makedirs(new_all, exist_ok=True)
zipfile.ZipFile(zip_path).extractall(new_all)
names = sorted({os.path.basename(f)[:-4] for f in glob.glob(f'{new_all}/*.npy')} & {os.path.basename(f)[:-4] for f in glob.glob(f'{old_dir}/*.npy')})
print(f'{len(names)} clips scored by both models')
for tag, src in (('old', old_dir), ('new', new_all)):
    d = f'{work}/{tag}'; os.makedirs(d, exist_ok=True)
    for n in names:
        for ext in ('.npy', '.json'):
            if not os.path.exists(f'{d}/{n}{ext}'): os.symlink(os.path.abspath(f'{src}/{n}{ext}'), f'{d}/{n}{ext}')
for tag, vocab in (('old', old_vocab), ('new', new_vocab)):
    print(f'\n===== {tag} model =====', flush=True)
    subprocess.run([sys.executable, f'{tools}/phoneme-calibrate-zh.py', vocab, f'{work}/{tag}', f'{work}/calib-{tag}.json'], check=True)
    src = open(f'{tools}/zh-pairs.py').read()
    src = src.replace("sys.argv = ['x', 'root/zhm/vocab.json', 'lpq_zh', '/tmp/c.json']", f"sys.argv = ['x', {vocab!r}, {work + '/' + tag!r}, '/tmp/c.json']")
    src = src.replace("glob.glob('lpq_zh/*.npy') + glob.glob('lpp_zh/*.npy')", f"glob.glob({work + '/' + tag + '/*.npy'!r})")
    src = src.replace("open('/home/claude/kowairo/tools/phoneme-calibrate-zh.py')", f"open({tools + '/phoneme-calibrate-zh.py'!r})")
    print('--- minimal pairs ---', flush=True)
    subprocess.run([sys.executable, '-c', src], check=True)
