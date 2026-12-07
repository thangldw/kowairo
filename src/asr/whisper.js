// On-device speech recognition (Whisper small, int8) through transformers.js. Nothing leaves the
// device. Library and model load on first use; the web app fetches them from the CDN and Hugging
// Face, the desktop app reads its own copies (?tjs= and ?hf= point at them).

const params = new URLSearchParams(globalThis.location?.search || '');
const TJS = params.get('tjs') || 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/';
const HF = params.get('hf') || null;
export const ASR_MODEL = 'onnx-community/whisper-small';
export const ASR_MB = 240;
export const ASR_REV = '36050c46d777d46dc4b5f43f6d90574fc38f8732'; // pinned: transcripts were measured on it
const LANG = { ja: 'japanese', zh: 'chinese', en: 'english' };
let toSimplified = null; // Whisper often writes Mandarin in traditional characters
async function simplify(text) {
  if (!toSimplified) { const { Converter } = await import('../vendor/opencc-t2cn.js'); toSimplified = Converter({ from: 't', to: 'cn' }); }
  return toSimplified(text);
}

let loading = null;
export function loadAsr(onProgress) {
  if (!loading) {
    loading = (async () => {
      const { pipeline, env } = await import(/* @vite-ignore */ `${TJS}transformers.min.js`);
      if (HF && /^https?:$/.test(location.protocol)) { env.allowLocalModels = false; env.remoteHost = new URL(HF, location.href).href; }
      // The desktop app serves the model as local files (its scheme is not http): {hf}{model}/{file}.
      else if (HF) { env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = HF; }
      if (params.get('tjs')) env.backends.onnx.wasm.wasmPaths = new URL(TJS, location.href).href;
      // The desktop app's own scheme has no Cache Storage; its files are on disk anyway.
      if (!/^https?:$/.test(location.protocol)) env.useBrowserCache = false;
      return pipeline('automatic-speech-recognition', ASR_MODEL, {
        revision: ASR_REV, dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm',
        progress_callback: onProgress && ((p) => { if (p.status === 'progress' && p.total) onProgress(p.loaded / p.total, p.file); }),
      });
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}

// Whisper can loop on noise or repeated audio and write one phrase many times. A phrase of four or
// more characters said three or more times in a row is kept once.
export function collapseRepeats(text) {
  let out = text, prev;
  do { prev = out; out = out.replace(/(.{4,80}?)(?:[\s、,，。.]*\1){2,}/gu, '$1'); } while (out !== prev);
  return out;
}

// samples: 16 kHz mono Float32Array. Returns the text (empty if nothing was understood).
export async function transcribe(samples, lang) {
  const asr = await loadAsr();
  const r = await asr(samples, { language: LANG[lang], task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 });
  const text = collapseRepeats((r.text || '').trim());
  return lang === 'zh' ? simplify(text) : text;
}
