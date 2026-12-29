# Runs a Mandarin CTC model over a list of clips exactly as the app does (0.2 s of silence on each
# side, input normalised, ONNX on CPU) and keeps the log-probabilities (float16) for scoring.
# usage: python3 infer.py <model.onnx> <list.tsv: key, wav, text> <out dir>
import json, os, sys
import numpy as np, onnxruntime as ort, soundfile as sf
model, lst, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
s = ort.InferenceSession(model, providers=['CPUExecutionProvider'])
rows = [l.rstrip('\n').split('\t') for l in open(lst, encoding='utf-8') if l.strip()]
for n, (key, wav, text) in enumerate(rows):
    if os.path.exists(f'{out}/{key}.npy'): continue
    x, sr = sf.read(wav, dtype='float32')
    if x.ndim > 1: x = x.mean(1)
    if sr != 16000:
        t = np.arange(0, len(x) / sr, 1 / 16000); x = np.interp(t, np.arange(len(x)) / sr, x).astype(np.float32)
    x = np.concatenate([np.zeros(3200, np.float32), x, np.zeros(3200, np.float32)])
    x = ((x - x.mean()) / (x.std() + 1e-7)).astype(np.float32)
    lg = s.run(None, {'input_values': x[None]})[0][0]
    lg = lg - lg.max(-1, keepdims=True); lg = lg - np.log(np.exp(lg).sum(-1, keepdims=True))
    np.save(f'{out}/{key}.npy', lg.astype(np.float16))
    json.dump({'text': text}, open(f'{out}/{key}.json', 'w'), ensure_ascii=False)
    if n % 200 == 0: print(f'{n}/{len(rows)}', flush=True)
print('done', len(rows), out)
