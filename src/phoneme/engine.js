// Optional per-sound scoring: downloads a phoneme recogniser once, keeps it in the browser's
// cache, and runs it on the device with onnxruntime-web. Nothing is loaded until the learner
// turns the feature on; the recording never leaves the device.

import { logSoftmaxRows } from './align.js';

const q = new URLSearchParams(globalThis.location?.search || '');
const ORT_BASE = q.get('ort') || 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const HF = q.get('hf') || 'https://huggingface.co/';
const CACHE = 'kowairo-phoneme-model';
// Desktop app: models ship inside it and Cache Storage does not exist for its custom scheme.
export const LOCAL = !/^https?:$/.test(globalThis.location?.protocol || 'https:');
export const PAD_SEC = 0.2; // the Japanese model hears nothing on a clip cut tight to the sound

// `base` marks a model that is not published anywhere: it is read from a folder next to the app
// (see README, "Mandarin model"). The others come from Hugging Face.
export const MODELS = {
  ja: { repo: 'air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX', file: 'onnx/model_q4.onnx', megabytes: 63, normalize: false },
  en: { repo: 'onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX', file: 'onnx/model_q4f16.onnx', megabytes: 197, normalize: true },
  zh: { base: q.get('zh') || './models/zh/', file: 'model_q4.onnx', megabytes: 241, normalize: true },
};
export const supports = (lang) => !!MODELS[lang] && typeof WebAssembly === 'object' && 'caches' in globalThis;
const urlOf = (lang, file) => (MODELS[lang].base ? new URL(MODELS[lang].base + file, globalThis.location?.href).href : `${HF}${MODELS[lang].repo}/resolve/main/${file}`);

export async function isDownloaded(lang) {
  if (LOCAL) return true;
  try { return !!(await (await caches.open(CACHE)).match(urlOf(lang, MODELS[lang].file))); } catch { return false; }
}

export async function removeModel(lang) {
  engines.delete(lang);
  try { const c = await caches.open(CACHE); await c.delete(urlOf(lang, MODELS[lang].file)); await c.delete(urlOf(lang, 'vocab.json')); } catch { /* nothing cached */ }
}

// Downloads straight into the browser cache while reporting progress, then reads the cached copy,
// so the page never holds two copies of a large model while it loads.
async function fetchCached(url, onProgress) {
  if (LOCAL) { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); }
  const cache = await caches.open(CACHE);
  const hit = await cache.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const [toCache, toCount] = res.body.tee();
  const stored = cache.put(url, new Response(toCache, { headers: res.headers })).then(() => true, () => false);
  const reader = toCount.getReader();
  for (let got = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    onProgress?.(got, total);
  }
  // If the browser refuses to store it (quota), download once more into memory for this visit.
  if (await stored) return (await cache.match(url)).arrayBuffer();
  return (await fetch(url)).arrayBuffer();
}

const engines = new Map(); // lang -> Promise<engine>

// Resolves to { vocab, run(samples16k) -> { logp, frames, vocabSize } }. Safe to call repeatedly.
export function loadEngine(lang, onProgress) {
  if (!engines.has(lang)) {
    engines.set(lang, (async () => {
      const m = MODELS[lang];
      const ort = await import(/* @vite-ignore */ `${ORT_BASE}ort.all.min.mjs`);
      ort.env.wasm.wasmPaths = ORT_BASE;
      // Cached like the model, so scoring keeps working offline.
      let vocabJson;
      try { vocabJson = JSON.parse(new TextDecoder().decode(await fetchCached(urlOf(lang, 'vocab.json')))); } catch (e) {
        throw new Error(m.base ? 'bản này không kèm model chấm từng âm tiếng Trung vì giấy phép của model chưa được công bố. Trên Mac, chạy Tao-model-tieng-Trung.command (trong thư mục cài đặt) để tự tạo model từ bản gốc. Thanh điệu vẫn được chấm theo cao độ' : e.message);
      }
      const vocab = Object.entries(vocabJson).sort((a, b) => a[1] - b[1]).map(([t]) => t);
      const session = await ort.InferenceSession.create(await fetchCached(urlOf(lang, m.file), onProgress), { executionProviders: ['wasm'] });
      return {
        vocab,
        async run(samples) {
          const pad = Math.round(PAD_SEC * 16000);
          let x = new Float32Array(samples.length + 2 * pad);
          x.set(samples, pad);
          if (m.normalize) {
            let mean = 0, sq = 0;
            for (const v of x) mean += v / x.length;
            for (const v of x) sq += (v - mean) ** 2 / x.length;
            x = Float32Array.from(x, (v) => (v - mean) / (Math.sqrt(sq) + 1e-7));
          }
          const out = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', x, [1, x.length]) }))[session.outputNames[0]];
          const [, frames, vocabSize] = out.dims;
          return { logp: logSoftmaxRows(out.data, frames, vocabSize), frames, vocabSize };
        },
      };
    })().catch((e) => { engines.delete(lang); throw e; }));
  }
  return engines.get(lang);
}
