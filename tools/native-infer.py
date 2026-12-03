# Phoneme-model log-probabilities for downloaded native recordings, for tools/native-audio.mjs.
# usage: native-infer.py <raw_dir> <out_dir> <models_root>
import json, os, subprocess, sys, glob
import numpy as np, onnxruntime as ort
raw, out, root = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
M = {'ja': (f'{root}/hf/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX/resolve/main/onnx/model_q4.onnx', False, f'{root}/hf/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX/resolve/main/vocab.json'),
     'en': (f'{root}/hf/onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX/resolve/main/onnx/model_q4f16.onnx', True, f'{root}/hf/onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX/resolve/main/vocab.json'),
     'zh': (f'{root}/zhm/model_q4.onnx', True, f'{root}/zhm/vocab.json')}
def lang_of(name):
    return 'ja' if '(jpn)' in name else 'zh' if '(cmn)' in name else 'en'
sess = {}
for f in sorted(glob.glob(f'{raw}/*')):
    name = os.path.basename(f); lang = lang_of(name); key = os.path.splitext(name)[0]
    if os.path.exists(f'{out}/{key}.json'): continue
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(pcm, np.float32).copy()
    x.tofile(f'{out}/{key}.f32')
    path, norm, vocab = M[lang]
    if lang not in sess: sess[lang] = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
    pad = np.zeros(3200, np.float32); y = np.concatenate([pad, x, pad])
    if norm: y = (y - y.mean()) / (y.std() + 1e-7)
    lg = sess[lang].run(None, {sess[lang].get_inputs()[0].name: y[None].astype(np.float32)})[0][0]
    lg = lg - lg.max(-1, keepdims=True); lg = lg - np.log(np.exp(lg).sum(-1, keepdims=True))
    lg.astype(np.float32).tofile(f'{out}/{key}.logp')
    json.dump({'lang': lang, 'file': name, 'frames': lg.shape[0], 'vocabSize': lg.shape[1], 'vocab': vocab}, open(f'{out}/{key}.json', 'w'), ensure_ascii=False)
    print(lang, name, lg.shape, flush=True)
