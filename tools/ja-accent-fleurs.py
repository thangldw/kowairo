# Training data for the Japanese accent step model from open sources: FLEURS Japanese read speech
# (CC BY 4.0, many speakers) with per-mora H/L labels predicted by Open JTalk (pyopenjtalk, BSD).
# Writes <out>/meta.json in the format of the JSUT sets ({file, label, kana} with accent phrases split
# by _ and pauses by #) and, per clip, the phoneme model's log-probabilities next to the audio, so
# tools/ja-accent-bench4.mjs can fit and test exactly as the app scores.
#
# usage: python3 tools/ja-accent-fleurs.py <out dir> <ja model dir (onnx/model_q4.onnx, vocab.json)> [splits]
import csv, io, json, os, re, subprocess, sys, tarfile, urllib.request
import numpy as np, onnxruntime as ort, pyopenjtalk, soundfile as sf

out, model_dir = sys.argv[1], sys.argv[2]
splits = sys.argv[3].split(',') if len(sys.argv) > 3 else ['dev', 'test', 'train']
ROOT = 'https://huggingface.co/datasets/google/fleurs/resolve/main/data/ja_jp'
os.makedirs(f'{out}/wav', exist_ok=True)

SMALL = set('ァィゥェォャュョヮ')
def morae(kata):
    m = []
    for c in kata:
        if c in SMALL and m: m[-1] += c
        elif 'ァ' <= c <= 'ヺ' or c == 'ー': m.append(c)
    return m
hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
levels = lambda n, a: ''.join(('H' if i == 0 else 'L') if a == 1 else ('L' if i == 0 else 'H') if a in (0, n) else ('L' if i == 0 or i >= a else 'H') for i in range(n))

def phrases(text):
    """[(kana morae, accent, pause_before)] for the text, as Open JTalk reads it, or None."""
    njd = pyopenjtalk.run_frontend(text)
    ms = [mm for w in njd if w['pos'] != '記号' for mm in morae(w['pron'].replace('’', ''))]
    pause = False
    # Walk the phonemes; a new accent phrase starts where the mora position A:a2 restarts at 1.
    out, last_pos = [], None
    for l in pyopenjtalk.extract_fullcontext(text):
        p = re.search(r'-(.*?)\+', l).group(1)
        if p in ('sil', 'pau'):
            if p == 'pau': pause = True
            last_pos = None; continue
        pos = int(re.search(r'/A:[-\d]+\+(\d+)\+', l).group(1)); f = re.search(r'/F:(\d+)_(\d+)', l)
        if pos == 1 and last_pos != 1:
            out.append([int(f.group(1)), int(f.group(2)), pause]); pause = False
        last_pos = pos
    if sum(n for n, _, _ in out) != len(ms): return None
    res, at = [], 0
    for n, acc, pz in out:
        res.append((ms[at:at + n], acc, pz)); at += n
    return res

def download(split):
    tsv = f'{out}/{split}.tsv'
    if not os.path.exists(tsv): urllib.request.urlretrieve(f'{ROOT}/{split}.tsv', tsv)
    rows = {r[1]: r for r in csv.reader(open(tsv, encoding='utf8'), delimiter='\t', quoting=csv.QUOTE_NONE)}
    tgz = f'{out}/{split}.tar.gz'  # downloaded first: long streams through a proxy get cut
    for _ in range(20):
        if subprocess.run(['curl', '-sSL', '-C', '-', '--retry', '5', '-o', tgz, f'{ROOT}/audio/{split}.tar.gz']).returncode == 0: break
    with tarfile.open(tgz, mode='r|gz') as tf:
        for m in tf:
            if m.isfile() and m.name.endswith('.wav') and os.path.basename(m.name) in rows:
                yield rows[os.path.basename(m.name)], tf.extractfile(m).read()

sess = ort.InferenceSession(f'{model_dir}/onnx/model_q4.onnx', providers=['CPUExecutionProvider'])
inp = sess.get_inputs()[0].name
meta_path = f'{out}/meta.json'
meta = json.load(open(meta_path)) if os.path.exists(meta_path) else []
done = {m['file'] for m in meta}
skipped = 0
for split in splits:
    for row, data in download(split):
        name = f'{split}_{row[1][:-4]}'
        if name in done: continue
        ph = phrases(row[2])  # raw transcription
        if not ph: skipped += 1; continue
        kana = ''.join(('#' if pz and i else '_' if i else '') + hira(''.join(m)) for i, (m, a, pz) in enumerate(ph))
        label = ''.join(levels(len(m), a) for m, a, _ in ph)
        x, sr = sf.read(io.BytesIO(data), dtype='float32')
        if x.ndim > 1: x = x.mean(1)
        if sr != 16000: continue  # FLEURS is 16 kHz
        pad = np.zeros(3200, np.float32)
        lg = sess.run(None, {inp: np.concatenate([pad, x, pad])[None]})[0][0]
        lg = lg - lg.max(-1, keepdims=True); lg = lg - np.log(np.exp(lg).sum(-1, keepdims=True))
        lg.astype(np.float32).tofile(f'{out}/wav/{name}.logp')
        json.dump({'frames': lg.shape[0], 'vocab': lg.shape[1]}, open(f'{out}/wav/{name}.shape.json', 'w'))
        sf.write(f'{out}/wav/{name}.raw', x, 16000, format='WAV', subtype='PCM_16')
        meta.append({'file': name, 'label': label, 'kana': f'^{kana}$', 'gender': row[6] if len(row) > 6 else '', 'speaker': row[0]})
        if len(meta) % 100 == 0: json.dump(meta, open(meta_path, 'w'), ensure_ascii=False); print(split, len(meta), 'clips', skipped, 'skipped', flush=True)
    json.dump(meta, open(meta_path, 'w'), ensure_ascii=False)
print('done', len(meta), 'clips,', skipped, 'skipped (Open JTalk and the mora count disagreed)')
