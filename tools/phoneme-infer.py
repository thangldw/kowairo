# Runs a CTC phoneme model over FLEURS utterances and caches log-probabilities.
# usage: phoneme-infer.py <fleurs_lang_dir> <n> <out_dir> <model.onnx> <normalize: 0|1>
import csv, json, os, subprocess, sys, time
import numpy as np, onnxruntime as ort
lang, n, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.makedirs(out, exist_ok=True)
MODEL, NORM = sys.argv[4], sys.argv[5] == '1'
s = ort.InferenceSession(MODEL, providers=['CPUExecutionProvider'])
rows = list(csv.reader(open(f'{lang}/dev.tsv', encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE))
seen, done = set(), 0
for r in rows:
    if done >= n: break
    if r[0] in seen: continue           # one speaker per sentence, for variety of content
    wav = f'{lang}/dev/{r[1]}'
    if not os.path.exists(wav) or int(r[5]) > 16000 * 12: continue
    seen.add(r[0])
    key = r[1][:-4]
    if not os.path.exists(f'{out}/{key}.npy'):
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', wav, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32)
        if NORM: x = ((x - x.mean()) / (x.std() + 1e-7)).astype(np.float32)
        lg = s.run(None, {'input_values': x[None]})[0][0]
        lg = lg - np.log(np.exp(lg - lg.max(-1, keepdims=True)).sum(-1, keepdims=True)) - lg.max(-1, keepdims=True)
        np.save(f'{out}/{key}.npy', lg.astype(np.float16))
        json.dump({'text': r[2], 'gender': r[-1]}, open(f'{out}/{key}.json', 'w'), ensure_ascii=False)
    done += 1
print(lang, done)
