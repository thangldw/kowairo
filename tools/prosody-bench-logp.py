# Runs the three phoneme models on benchmark clips exactly as the app's engine does (0.2 s of
# silence each side; mean/variance normalisation for the wav2vec2 models) and stores raw float32
# log-probabilities next to a manifest the Node benchmark reads.
# usage: dump_logp.py <manifest.json> <out_dir> <out_manifest.json>
import json, os, subprocess, sys
import numpy as np, onnxruntime as ort
man, out, outman = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
M = {'ja': ('dlja/model_q4.onnx', False), 'en': ('dl/model_q4f16.onnx', True), 'zh': ('onnx_py/model_q4.onnx', True)}
sess = {}
items = json.load(open(man)); res = []
for n, o in enumerate(items):
    path, norm = M[o['lang']]
    if o['lang'] not in sess: sess[o['lang']] = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
    args = ['ffmpeg', '-v', 'error']
    if 'a' in o: args += ['-ss', f"{max(0, o['a'] - 0.03):.3f}", '-t', f"{o['b'] - max(0, o['a'] - 0.03):.3f}"]
    raw = subprocess.run(args + ['-i', o['wav'], '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    clip = np.frombuffer(raw, np.float32)
    x = np.concatenate([np.zeros(3200, np.float32), clip, np.zeros(3200, np.float32)])
    if norm: x = ((x - x.mean()) / (x.std() + 1e-7)).astype(np.float32)
    lg = sess[o['lang']].run(None, {sess[o['lang']].get_inputs()[0].name: x[None]})[0][0].astype(np.float32)
    lg = lg - lg.max(-1, keepdims=True); lg = lg - np.log(np.exp(lg).sum(-1, keepdims=True))
    lg.astype(np.float32).tofile(f'{out}/{n}.f32'); clip.astype(np.float32).tofile(f'{out}/{n}.pcm')
    res.append({**{k: v for k, v in o.items() if k not in ('wav', 'a', 'b')}, 'logp': f'{out}/{n}.f32', 'pcm': f'{out}/{n}.pcm', 'frames': int(lg.shape[0]), 'vocabSize': int(lg.shape[1])})
json.dump(res, open(outman, 'w'), ensure_ascii=False); print(len(res))
