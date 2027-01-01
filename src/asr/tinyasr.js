// On-device speech recognition with TinyASR (Telegram): one small model per language, run by a
// WebAssembly build served from vendor/. Only the pack of the language being learned is downloaded.

import { HF, fetchCached } from '../phoneme/engine.js';

const ENGINE = new URL('../../vendor/tinyasr@388ffb2/', import.meta.url).href;
const REPO = 'TelegramMessenger/TinyASR';
export const ASR_REV = '0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239'; // pinned: transcripts were measured on it
const PACKS = {
  en: { file: 'models/en-ru-uk.tzf.gz', code: 'en' },
  ja: { file: 'models/ja.tzf.gz', code: 'ja' },
  zh: { file: 'models/zh.tzf.gz', code: 'zh-Hans' },
};
export const ASR_MB = { en: 35, ja: 41, zh: 39 }; // the pack and the voice detector, as downloaded
const VAD = 'models/silero_vad.onnx.gz';
const BEAM = 4;
const PAD = 8000; // 0.5 s

async function unpacked(file) {
  const gz = await fetchCached(`${HF}${REPO}/resolve/${ASR_REV}/${file}`);
  return new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

async function engineBytes() {
  // The relaxed-SIMD build is about a third faster and as accurate; browsers without it take the plain one.
  const fast = await fetch(`${ENGINE}tinyasr-relaxed.wasm`).then((r) => r.arrayBuffer());
  if (WebAssembly.validate(fast)) return fast;
  return fetch(`${ENGINE}tinyasr.wasm`).then((r) => r.arrayBuffer());
}

async function open(lang) {
  const { file, code } = PACKS[lang];
  const [wasm, vad, pack] = await Promise.all([engineBytes(), unpacked(VAD), unpacked(file)]);
  const x = (await WebAssembly.instantiate(wasm, { env: { now: () => performance.now() / 1000 } })).instance.exports;
  // The memory can grow (and its buffer change) in any call, so views are made where they are used.
  const put = (bytes) => { const p = x.tinyasr_alloc(bytes.length); new Uint8Array(x.memory.buffer).set(bytes, p); return p; };
  const text = (p) => { const m = new Uint8Array(x.memory.buffer); return new TextDecoder().decode(m.slice(p, m.indexOf(0, p))); };
  const ERR = 512, err = put(new Uint8Array(ERR));

  const pv = put(vad), pa = put(pack);
  const model = x.tinyasr_load(pa, pack.length, pv, vad.length, err, ERR);
  x.tinyasr_dealloc(pa, pack.length); x.tinyasr_dealloc(pv, vad.length);
  if (!model) throw new Error(text(err));
  const name = put(new TextEncoder().encode(`${code}\0`));

  return (samples) => {
    const f = x.tinyasr_file_new(model, name, BEAM, err, ERR);
    if (!f) throw new Error(text(err));
    let out = '';
    const drain = () => { for (let p; (p = x.tinyasr_file_next(f));) for (const w of JSON.parse(text(p))) out += (w.join ? '' : ' ') + w.text; };
    for (let at = 0; at < samples.length; at += 80000) {
      const part = samples.subarray(at, at + 80000), p = x.tinyasr_alloc(part.length * 4);
      new Float32Array(x.memory.buffer, p, part.length).set(part);
      x.tinyasr_file_push(f, p, part.length);
      x.tinyasr_dealloc(p, part.length * 4);
      drain();
    }
    x.tinyasr_file_finish(f);
    drain();
    x.tinyasr_file_free(f);
    return tidy(out);
  };
}

// The Japanese pack sometimes adds a Latin full stop after 。
export const tidy = (text) => text.trim().replace(/([。？！])\.+/g, '$1');

// One language is held at a time: a loaded pack takes about 120 MB of memory.
let held = null; // { lang, run: Promise<(samples) => text> }
export function loadAsr(lang) {
  if (held?.lang !== lang) {
    const mine = held = { lang, run: open(lang) };
    mine.run.catch(() => { if (held === mine) held = null; });
  }
  return held.run;
}

// samples: 16 kHz mono Float32Array. Returns the text (empty if nothing was understood).
export async function transcribe(samples, lang) {
  const run = await loadAsr(lang);
  // A short answer cut tight to the voice can come back empty; with silence around it the model hears it.
  const padded = () => { const x = new Float32Array(samples.length + 2 * PAD); x.set(samples, PAD); return x; };
  return run(samples) || run(padded());
}
