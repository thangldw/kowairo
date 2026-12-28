// Scores OMPAL utterances with the app's own Mandarin scorer (src/phoneme/mandarin.js) from cached
// log-probabilities, once per calibration, and keeps the verdict of every syllable.
// usage: node score.mjs <labels.json> <lp dir> <vocab.json> <out.json> <name=calib.json|app> ...
//   app = the thresholds the app ships today (CALIB.zh in src/phoneme/calib.js).
//   A calibration file may also set toneOk / toneWin; "name=calib.json@0.4" overrides toneOk.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { CALIB } from '../../../src/phoneme/calib.js';
import { scoreMandarin } from '../../../src/phoneme/mandarin.js';

const [labelsPath, lpDir, vocabPath, outPath, ...specs] = process.argv.slice(2);
const labels = JSON.parse(readFileSync(labelsPath, 'utf8'));
const vj = JSON.parse(readFileSync(vocabPath, 'utf8'));
const vocab = []; for (const [t, i] of Object.entries(vj)) vocab[i] = t;
const shipped = structuredClone(CALIB.zh);

// .npy (float16, C order, 2-D) to a Float32Array.
function readNpy(path) {
  const b = readFileSync(path), hlen = b.readUInt16LE(8), header = b.toString('latin1', 10, 10 + hlen);
  if (!header.includes("'<f2'") || header.includes('True')) throw new Error(`${path}: expected little-endian float16, C order`);
  const [rows, cols] = header.match(/\((\d+),\s*(\d+)\)/).slice(1).map(Number);
  const u = new Uint16Array(b.buffer.slice(b.byteOffset + 10 + hlen, b.byteOffset + 10 + hlen + rows * cols * 2));
  const f = new Float32Array(u.length);
  for (let i = 0; i < u.length; i++) {
    const h = u[i], s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
    f[i] = e === 0 ? s * 2 ** -14 * (m / 1024) : e === 31 ? (m ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + m / 1024);
  }
  return [f, rows, cols];
}

const configs = specs.map((spec) => {
  const [name, rest] = spec.split('='), [file, ok] = rest.split('@');
  const c = file === 'app' ? structuredClone(shipped) : JSON.parse(readFileSync(file, 'utf8'));
  if (ok) c.toneOk = Number(ok);
  return { name, calib: c };
});
const out = { model: process.env.MODEL || 'model', configs: configs.map((c) => ({ name: c.name, toneOk: c.calib.toneOk, toneWin: c.calib.toneWin })), utts: {} };
let skipped = 0;
for (const [key, u] of Object.entries(labels)) {
  if (!existsSync(`${lpDir}/${key}.npy`)) { skipped++; continue; }
  const [logp, frames, V] = readNpy(`${lpDir}/${key}.npy`);
  const target = u.pinyin.map((n) => ({ shown: n, numbered: n }));
  const res = {};
  for (const { name, calib } of configs) {
    CALIB.zh = calib;
    const r = scoreMandarin(logp, frames, V, vocab, target);
    res[name] = r && r.syllables.map((s) => [s.initial, s.final, s.tone, s.parts.initial ? 1 : 0]);
  }
  out.utts[key] = res;
}
CALIB.zh = shipped;
writeFileSync(outPath, JSON.stringify(out));
console.log(`scored ${Object.keys(out.utts).length} utterances (${skipped} without log-probabilities) -> ${outPath}`);
