// Optional per-sound scoring: downloads a phoneme recogniser once, keeps it in the browser's
// cache, and runs it on the device with onnxruntime-web. Nothing is loaded until the learner
// turns the feature on; the recording never leaves the device.

import { openModel } from './run.js';

const q = new URLSearchParams(globalThis.location?.search || '');
const ORT_BASE = q.get('ort') || new URL('../../vendor/onnxruntime-web@1.31.1/', import.meta.url).href;
export const HF = q.get('hf') || 'https://huggingface.co/';
const CACHE = 'kowairo-phoneme-model';
// Desktop app: models ship inside it and Cache Storage does not exist for its custom scheme.
export const LOCAL = !/^https?:$/.test(globalThis.location?.protocol || 'https:');
// Desktop app built with the models inside (the light build downloads them on first use).
export const BUNDLED = LOCAL && q.get('bundled') === '1';
export const PAD_SEC = 0.2; // the Japanese model hears nothing on a clip cut tight to the sound

// Models come from Hugging Face at a pinned commit (`rev`): the scoring thresholds in calib.js were
// fitted to these exact weights, so a newer upload must not reach the app unannounced.
// Mandarin is Kowairo's own model (tools/zh-train/). A models/zh/ folder built for versions up to
// 1.0.0-rc.5 is ignored: it holds another model, which these thresholds do not fit.
export const MODELS = {
  ja: { repo: 'air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX', rev: 'a36617c5fbf7cfde02caa067716961c03cf4d87e', file: 'onnx/model_q4.onnx', megabytes: 63, normalize: false },
  en: { repo: 'onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX', rev: 'c69750f5043e5e1f8a71ab95dd3b98338c280c92', file: 'onnx/model_q4f16.onnx', megabytes: 197, normalize: true },
  zh: { repo: 'thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc', rev: '5b57f982955aa960f1b91c5aac1068d8bb3abd49', file: 'model_q4.onnx', megabytes: 241, normalize: true },
};
export const supports = (lang) => !!MODELS[lang] && typeof WebAssembly === 'object' && 'caches' in globalThis;
const urlOf = (lang, file) => `${HF}${MODELS[lang].repo}/resolve/${MODELS[lang].rev}/${file}`;

export async function isDownloaded(lang) {
  if (LOCAL) { // the desktop app answers HEAD from its own files only, never by downloading
    try { return (await fetch(urlOf(lang, MODELS[lang].file), { method: 'HEAD' })).ok; } catch { return false; }
  }
  try { return !!(await (await caches.open(CACHE)).match(urlOf(lang, MODELS[lang].file))); } catch { return false; }
}

export async function removeModel(lang) {
  engines.get(lang)?.then((e) => e.close(), () => {}); // frees its memory
  engines.delete(lang);
  try { const c = await caches.open(CACHE); await c.delete(urlOf(lang, MODELS[lang].file)); await c.delete(urlOf(lang, 'vocab.json')); } catch { /* nothing cached */ }
}

// Downloads straight into the browser cache while reporting progress, then reads the cached copy,
// so the page never holds two copies of a large model while it loads.
export async function fetchCached(url, onProgress) {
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

// Opens the model in a worker. The model's bytes move there, so the page never holds a second copy.
// Resolves to { run, close }, or null where module workers do not start. An error of the model
// itself (not enough memory, a broken file) is thrown: the page would meet it too.
async function startWorker(open, onDead) {
  let worker;
  try { worker = new Worker(new URL('./engine-worker.js', import.meta.url), { type: 'module' }); } catch { return null; }
  const waiting = new Map(); // id -> { resolve, reject }
  let n = 0, opened = false;
  const close = (message = 'đã đóng model') => {
    worker.terminate();
    for (const w of waiting.values()) w.reject(new Error(message));
    waiting.clear();
  };
  const ask = (msg, move) => new Promise((resolve, reject) => { waiting.set(++n, { resolve, reject }); worker.postMessage({ id: n, ...msg }, move); });
  worker.onmessage = ({ data }) => {
    const w = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) w?.reject(new Error(data.error)); else w?.resolve(data.result);
  };
  return new Promise((resolve, reject) => {
    worker.onerror = (e) => {
      e.preventDefault?.();
      if (!opened) { worker.terminate(); return resolve(null); } // the script did not load
      onDead(); // crashed: the next take starts a new one
      close('model dừng đột ngột, hãy thu lại');
    };
    ask({ open }, [open.model]).then(
      () => { opened = true; resolve({ run: (samples) => ask({ samples }, []), close }); },
      (e) => { close(); reject(e); },
    );
  });
}

const engines = new Map(); // lang -> Promise<engine>

// Resolves to { vocab, run(samples16k) -> { logp, frames, vocabSize } }. Safe to call repeatedly.
// Pass `onProgress` only after the learner pressed a button that names the size: without it a model
// that is not on the device is refused, never downloaded.
export function loadEngine(lang, onProgress) {
  if (!engines.has(lang)) {
    engines.set(lang, (async () => {
      if (!onProgress && !(await isDownloaded(lang))) throw new Error('máy này chưa có model');
      const m = MODELS[lang];
      // Cached like the model, so scoring keeps working offline.
      const vocabJson = JSON.parse(new TextDecoder().decode(await fetchCached(urlOf(lang, 'vocab.json'))));
      const vocab = Object.entries(vocabJson).sort((a, b) => a[1] - b[1]).map(([t]) => t);
      const model = await fetchCached(urlOf(lang, m.file), onProgress);
      const worker = await startWorker({ ortBase: ORT_BASE, model, normalize: m.normalize, padSec: PAD_SEC }, () => engines.delete(lang));
      if (worker) return { vocab, run: worker.run, close: worker.close };
      // No worker here (an old browser): the page itself does the work, and stands still meanwhile.
      return { vocab, run: await openModel({ ortBase: ORT_BASE, model: await fetchCached(urlOf(lang, m.file)), normalize: m.normalize, padSec: PAD_SEC }), close() {} };
    })().catch((e) => { engines.delete(lang); throw e; }));
  }
  return engines.get(lang);
}
