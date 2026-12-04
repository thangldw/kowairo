# Inserts a pause inside a phrase of each JSUT sentence and runs the phoneme model on the result.
import json, subprocess, sys, wave, numpy as np, onnxruntime as ort
ins = json.load(open(sys.argv[1])); dur = float(sys.argv[2])
s = ort.InferenceSession('root/hf/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX/resolve/main/onnx/model_q4.onnx', providers=['CPUExecutionProvider'])
rng = np.random.default_rng(1)
for f, w in ins.items():
    raw = subprocess.run(['ffmpeg','-v','error','-i',f"jsutsent/wav/{f}.raw",'-ac','1','-ar','16000','-f','f32le','-'],capture_output=True,check=True).stdout
    x = np.frombuffer(raw, np.float32); at = int(w['at'] * 16000)
    floor = np.sqrt(np.mean(np.sort(x ** 2)[: len(x) // 10]) + 1e-12)  # room noise level of the recording
    gap = (rng.standard_normal(int(dur * 16000)) * floor).astype(np.float32)
    y = np.concatenate([x[:at], gap, x[at:]])
    with wave.open(f"jsutpause/wav/{f}.raw", 'wb') as o:
        o.setnchannels(1); o.setsampwidth(2); o.setframerate(16000); o.writeframes((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes())
    pad = np.zeros(3200, np.float32); z = np.concatenate([pad, y, pad])
    lg = s.run(None, {s.get_inputs()[0].name: z[None]})[0][0]
    lg = lg - lg.max(-1, keepdims=True); lg = lg - np.log(np.exp(lg).sum(-1, keepdims=True))
    lg.astype(np.float32).tofile(f"jsutpause/wav/{f}.logp")
    json.dump({'frames': lg.shape[0], 'vocab': lg.shape[1]}, open(f"jsutpause/wav/{f}.shape.json",'w'))
print('done', len(ins))
