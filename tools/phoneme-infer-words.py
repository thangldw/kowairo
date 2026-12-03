# Model output for isolated words, stored the way phoneme-calibrate.py expects (npy + json text).
import json, os, subprocess, sys
import numpy as np, onnxruntime as ort
s = ort.InferenceSession('dl/model_q4f16.onnx', providers=['CPUExecutionProvider'])
for o in json.load(open(sys.argv[1])):
    key = f"{sys.argv[2]}/{o['word']}"
    if os.path.exists(key + '.npy'): continue
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', o['wav'], '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True).stdout
    clip = np.frombuffer(raw, np.float32)
    if len(clip) < 3200 or len(clip) > 16000 * 4: continue
    x = np.concatenate([np.zeros(3200, np.float32), clip, np.zeros(3200, np.float32)]); x = ((x - x.mean()) / (x.std() + 1e-7)).astype(np.float32)
    lg = s.run(None, {'input_values': x[None]})[0][0]; lg = lg - lg.max(-1, keepdims=True); lg = lg - np.log(np.exp(lg).sum(-1, keepdims=True))
    np.save(key + '.npy', lg.astype(np.float16)); json.dump({'text': o['word']}, open(key + '.json', 'w'))
print('done')
