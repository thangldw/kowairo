// Where do native speakers pause? JSUT sentences with accent-phrase (_) and intonation-phrase (#)
// boundaries: pauses found by energy, placed by the app's own mora alignment.
// usage: node tools/ja-phrasing-bench.mjs <sentence dir> <vocab.json> [inserts.json out | --check inserts.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { splitMorae } from '../src/lang/kana.js';
import { resample } from '../src/dsp/resample.js';
import { scoreJapanese } from '../src/phoneme/japanese.js';
import { silences, locatePauses, BREAK_SEC } from '../src/scoring/phrasing.js';

const [dir, vocabPath, a3, a4] = process.argv.slice(2);
const vj = JSON.parse(readFileSync(vocabPath, 'utf8')), vocab = [];
for (const [t, i] of Object.entries(vj)) vocab[i] = t;
function decodeWav(buf) {
  let off = 12, sampleRate = 16000;
  while (off < buf.length) {
    const id = buf.toString('ascii', off, off + 4), size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') sampleRate = buf.readUInt32LE(off + 12);
    if (id === 'data') { const s = new Float32Array(size / 2); for (let i = 0; i < s.length; i++) s[i] = buf.readInt16LE(off + 8 + 2 * i) / 32768; return { samples: s, sampleRate }; }
    off += 8 + size + (size & 1);
  }
}
const PAD = 0.2;
function load(file, kana) {
  const { frames, vocab: V } = JSON.parse(readFileSync(`${dir}/wav/${file}.shape.json`));
  const lb = readFileSync(`${dir}/wav/${file}.logp`); const logp = new Float32Array(lb.buffer, lb.byteOffset, lb.byteLength / 4);
  const s = scoreJapanese(logp, frames, V, vocab, kana);
  if (!s) return null;
  const w = decodeWav(readFileSync(`${dir}/wav/${file}.raw`));
  const x = resample(w.samples, w.sampleRate, 16000);
  return { onsets: s.morae.map((q) => q.onset - PAD), kinds: s.morae.map((q) => q.kind), sil: silences(x, 16000, 0.05) };
}
const rows = [];
for (const m of JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8'))) {
  const body = m.kana.replace(/^\^|\$$/g, '').replace(/[[\]]/g, '');
  const segs = body.split(/[_#]/), marks = [...body].filter((c) => c === '_' || c === '#');
  const counts = segs.map((x) => splitMorae(x).length);
  const kind = new Map(); let at = 0; // mora index that starts a unit -> '_' or '#'
  counts.forEach((c, i) => { if (i) kind.set(at, marks[i - 1]); at += c; });
  const r = load(m.file, segs.join(''));
  if (!r || r.onsets.length !== at) continue;
  rows.push({ file: m.file, ...r, kind, n: at });
}
console.log(`sentences aligned: ${rows.length}`);
const junctions = { in: 0, _: 0, '#': 0 };
for (const r of rows) for (let k = 0; k + 1 < r.n; k++) { if (r.kinds[k] === 'cl' || r.kinds[k + 1] === 'cl') continue; junctions[r.kind.get(k + 1) || 'in']++; }
console.log('junctions (without っ):', JSON.stringify(junctions));
if (a3 === '--check') {
  // Sentences with a pause inserted inside a unit: is it found at that junction?
  const ins = JSON.parse(readFileSync(a4, 'utf8')); let n = 0, hit = 0, any = 0;
  for (const r of rows) {
    const want = ins[r.file]; if (!want) continue;
    n++;
    const inside = locatePauses(r.sil, r.onsets, new Set(r.kind.keys()), r.kinds).filter((p) => !p.boundary);
    if (inside.length) any++;
    if (inside.some((p) => Math.abs(p.after - want.after) <= 1)) hit++;
  }
  console.log(`inserted pauses: ${n} sentences, flagged ${any} (${(100 * any / n).toFixed(0)}%), at the right junction ${hit} (${(100 * hit / n).toFixed(0)}%)`);
} else {
  for (const T of [0.1, 0.15, 0.2, 0.25, 0.3, 0.4]) {
    const c = { in: 0, _: 0, '#': 0 }; let flagged = 0;
    for (const r of rows) {
      const ps = locatePauses(r.sil, r.onsets, new Set(r.kind.keys()), r.kinds, T);
      const seen = new Set();
      for (const p of ps) { const key = `${p.after}`; if (seen.has(key)) continue; seen.add(key); c[r.kind.get(p.after + 1) || 'in']++; }
      if (ps.some((p) => !p.boundary)) flagged++;
    }
    console.log(`pause >= ${T}s${T === BREAK_SEC ? ' (shipped)' : ''}: inside a phrase ${c.in}/${junctions.in} (${(100 * c.in / junctions.in).toFixed(2)}%), at _ ${c._}/${junctions._} (${(100 * c._ / junctions._).toFixed(1)}%), at # ${c['#']}/${junctions['#']} (${(100 * c['#'] / junctions['#']).toFixed(1)}%); sentences flagged ${flagged}/${rows.length} (${(100 * flagged / rows.length).toFixed(1)}%)`);
  }
  if (a3) {
    // One inside junction per sentence for the insertion check: mid-phrase, away from っ, where no pause exists.
    const out = {}; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (const r of rows) {
      const ok = [];
      for (let k = 1; k + 2 < r.n; k++) if (!r.kind.has(k + 1) && !['cl'].includes(r.kinds[k]) && !['cl'].includes(r.kinds[k + 1]) && r.kinds[k + 2] !== 'cl') ok.push(k);
      if (!ok.length) continue;
      const k = ok[Math.floor(rnd() * ok.length)];
      out[r.file] = { after: k, at: +(r.onsets[k + 1]).toFixed(3) };
    }
    writeFileSync(a3, JSON.stringify(out));
    console.log(`wrote ${Object.keys(out).length} insertion points to ${a3}`);
  }
}
