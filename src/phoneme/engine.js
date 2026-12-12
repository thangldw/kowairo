// Optional per-sound scoring: downloads a phoneme recogniser once, keeps it in the browser's
// cache, and runs it on the device with onnxruntime-web. Nothing is loaded until the learner
// turns the feature on; the recording never leaves the device.

import { logSoftmaxRows } from './align.js';

const q = new URLSearchParams(globalThis.location?.search || '');
const ORT_BASE = q.get('ort') || new URL('../../vendor/onnxruntime-web@1.31.1/', import.meta.url).href;
const HF = q.get('hf') || 'https://huggingface.co/';
const CACHE = 'kowairo-phoneme-model';
// Desktop app: models ship inside it and Cache Storage does not exist for its custom scheme.
export const LOCAL = !/^https?:$/.test(globalThis.location?.protocol || 'https:');
// Desktop app built with the models inside (the light build downloads them on first use).
export const BUNDLED = LOCAL && q.get('bundled') === '1';
export const PAD_SEC = 0.2; // the Japanese model hears nothing on a clip cut tight to the sound

// Models come from Hugging Face at a pinned commit (`rev`): the scoring thresholds in calib.js were
// fitted to these exact weights, so a newer upload must not reach the app unannounced.
// Mandarin: a model in ./models/zh/ (built by the user, see README) is used first; `repo` is the
// openly licensed model Kowairo publishes, null until it is released.
export const MODELS = {
  ja: { repo: 'air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX', rev: 'a36617c5fbf7cfde02caa067716961c03cf4d87e', file: 'onnx/model_q4.onnx', megabytes: 63, normalize: false },
  en: { repo: 'onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX', rev: 'c69750f5043e5e1f8a71ab95dd3b98338c280c92', file: 'onnx/model_q4f16.onnx', megabytes: 197, normalize: true },
  zh: { local: q.get('zh') || './models/zh/', repo: null, rev: null, file: 'model_q4.onnx', megabytes: 241, normalize: true },
};
export const supports = (lang) => !!MODELS[lang] && typeof WebAssembly === 'object' && 'caches' in globalThis;
const hubUrl = (m, file) => `${HF}${m.repo}/resolve/${m.rev || 'main'}/${file}`;
const localUrl = (m, file) => new URL(m.local + file, globalThis.location?.href).href;
// Where each model is read from: chosen once per session (a user-built Mandarin model wins).
const source = new Map();
const urlOf = (lang, file) => {
  const m = MODELS[lang], s = source.get(lang) || (m.repo ? 'hub' : 'local');
  return s === 'local' ? localUrl(m, file) : hubUrl(m, file);
};
async function pickSource(lang) {
  const m = MODELS[lang];
  if (!m.local) return source.set(lang, 'hub');
  try { if ((await fetch(localUrl(m, 'vocab.json'), { method: 'HEAD' })).ok) return source.set(lang, 'local'); } catch { /* no local model */ }
  source.set(lang, m.repo ? 'hub' : 'local');
}

export async function isDownloaded(lang) {
  if (LOCAL) { // the desktop app answers HEAD from its own files only, never by downloading
    try { return (await fetch(urlOf(lang, MODELS[lang].file), { method: 'HEAD' })).ok; } catch { return false; }
  }
  try { return !!(await (await caches.open(CACHE)).match(urlOf(lang, MODELS[lang].file))); } catch { return false; }
}

export async function removeModel(lang) {
  engines.delete(lang);
  try { const c = await caches.open(CACHE); await c.delete(urlOf(lang, MODELS[lang].file)); await c.delete(urlOf(lang, 'vocab.json')); } catch { /* nothing cached */ }
}

// Downloads straight into the browser cache while reporting progress, then reads the cached copy,
// so the page never holds two copies of a large model while it loads.
async function fetchCached(url, onProgress) {
  if (LOCAL) { // the desktop app serves (and on a first use downloads and keeps) the file itself
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const total = Number(r.headers.get('content-length')) || 0;
    if (!onProgress || !total || BUNDLED) return r.arrayBuffer();
    const out = new Uint8Array(total), reader = r.body.getReader();
    let at = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; out.set(value, at); at += value.length; onProgress(at / total); }
    return out.buffer;
  }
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
      await pickSource(lang);
      const ort = await import(/* @vite-ignore */ `${ORT_BASE}ort.wasm.min.mjs`);
      ort.env.wasm.wasmPaths = ORT_BASE;
      // Cached like the model, so scoring keeps working offline.
      let vocabJson;
      try { vocabJson = JSON.parse(new TextDecoder().decode(await fetchCached(urlOf(lang, 'vocab.json')))); } catch (e) {
        throw new Error(lang === 'zh' && !m.repo && source.get(lang) === 'local' ? 'bản này không kèm model chấm từng âm tiếng Trung vì giấy phép của model chưa được công bố. Trên Mac, chạy Tao-model-tieng-Trung.command (trong thư mục cài đặt) để tự tạo model từ bản gốc. Thanh điệu vẫn được chấm theo cao độ' : e.message);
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
