#!/usr/bin/env node
// Step 2 of 2 for src/data/melody.js: aligns each written unit of a library clip with its audio
// and samples the speaker's pitch, using the app's own aligner and pitch tracker.
//   node tools/melody-build.mjs OUT_DIR      (OUT_DIR from tools/melody-align.py)
//   node tools/melody-build.mjs --pitch      only samples the pitch again, keeping the word times (needs ffmpeg)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { cleanSemitones, trackSentencePitch } from '../src/dsp/pitch.js';
import { median } from '../src/dsp/util.js';
import { logSoftmaxRows, scorePhonemes } from '../src/phoneme/align.js';
import { kanaToPhonemes } from '../src/phoneme/kana.js';

const dir = process.argv[2], FRAME = 0.02, PAD = 0.2, STEP = 0.03;
const MIN_FIT = { en: 0.45, zh: 0.3, ja: 0.45 }; // average probability of the expected sounds; below this the clip is left out
const f32 = (p) => { const b = readFileSync(p); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const vocabOf = dir === '--pitch' ? {} : Object.fromEntries(['en', 'ja'].map((m) => [m, Object.entries(JSON.parse(readFileSync(`${dir}/vocab-${m}.json`))).sort((a, b) => a[1] - b[1]).map(([t]) => t)]));
const out = {}, report = [];

// The speaker's height every STEP seconds between two times, around `mid`.
function samplePitch(track, st, t0, t1) {
  const mid = median([...st].filter((v) => !Number.isNaN(v))), pitch = [];
  for (let t = t0; t <= t1; t += STEP) {
    const vals = [];
    st.forEach((v, i) => { if (Math.abs(track.times[i] - t) <= STEP / 2 && !Number.isNaN(v)) vals.push(v - mid); });
    if (vals.length) pitch.push([+t.toFixed(2), +median(vals).toFixed(1)]);
  }
  return pitch;
}

if (dir === '--pitch') {
  const { MELODY } = await import('../src/data/melody.js');
  for (const [file, { units }] of Object.entries(MELODY)) {
    const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', fileURLToPath(new URL(`../audio/shadow/${file}`, import.meta.url)), '-ar', '16000', '-ac', '1', '-f', 'f32le', '-'], { maxBuffer: 1e8 });
    const track = trackSentencePitch(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), 16000);
    out[file] = { units, pitch: samplePitch(track, cleanSemitones(track.f0), units[0][1], units.at(-1)[2]) };
  }
} else for (const c of JSON.parse(readFileSync(`${dir}/index.json`))) {
  const skip = (why) => report.push(`skip ${c.file}: ${why}`);
  if (!existsSync(new URL(`../audio/shadow/${c.file}`, import.meta.url))) continue; // pruned by library-voices.mjs
  if (!c.units) { skip('no reading'); continue; }
  const vocab = vocabOf[c.lang === 'ja' ? 'ja' : 'en'], idOf = new Map(vocab.map((t, i) => [t, i]));
  const sets = [], owner = [];
  let missing = 0;
  c.units.forEach((u, k) => {
    const want = c.lang === 'ja' ? kanaToPhonemes(u.kana).map(({ p, alt }) => [p, ...alt]) : u.phones.map((p) => {
      if (c.lang === 'en') return [p];
      const plain = p.replace(/[0-9]+$/, ''); // any tone will do: only the position matters here
      return [p, ...vocab.filter((v) => v.replace(/[0-9]+$/, '') === plain)];
    });
    for (const w of want) {
      const ids = [...new Set(w.filter((s) => idOf.has(s)).map((s) => idOf.get(s)))];
      if (ids.length) { sets.push(ids); owner.push(k); } else missing++;
    }
  });
  if (c.units.some((_, k) => !owner.includes(k))) { skip(`unknown sounds (${missing})`); continue; }
  const r = scorePhonemes(logSoftmaxRows(f32(`${dir}/${c.base}.logits`), c.frames, c.vocab), c.frames, c.vocab, sets);
  if (!r) { skip('no alignment'); continue; }
  const fit = r.reduce((a, p) => a + p.score, 0) / r.length;
  if (fit < MIN_FIT[c.lang]) { skip(`fit ${fit.toFixed(2)}`); continue; }

  const x = f32(`${dir}/${c.base}.pcm`), track = trackSentencePitch(x, 16000), st = cleanSemitones(track.f0);
  const onset = c.units.map((_, k) => r[owner.indexOf(k)].start * FRAME - PAD);
  const lastEnd = r.at(-1).end * FRAME - PAD + 0.06;
  const frameAt = (t) => track.times.findIndex((v) => v >= t);
  const units = c.units.map((u, k) => {
    // A unit runs to the next one, but not across a pause.
    const own = r.filter((_, i) => owner[i] === k), stop = own.at(-1).end * FRAME - PAD + 0.12;
    const a = Math.max(0, onset[k]), b = k + 1 < onset.length ? Math.min(onset[k + 1], Math.max(stop, a + 0.08)) : lastEnd;
    let e = 1e-7;
    for (let i = frameAt(a); i >= 0 && i < track.rms.length && track.times[i] < b; i++) e = Math.max(e, track.rms[i]);
    return [u.text, +a.toFixed(2), +Math.max(b, a + 0.04).toFixed(2), 20 * Math.log10(e)];
  });
  const loud = Math.max(...units.map((u) => u[3]));
  for (const u of units) u[3] = Math.round(u[3] - loud);
  out[c.file] = { units, pitch: samplePitch(track, st, units[0][1], units.at(-1)[2]) };
  report.push(`${c.file} fit ${fit.toFixed(2)} ${units.map((u) => `${u[0]}@${u[1]}`).join(' ')}`);
}
const head = `// Written by tools/melody-build.mjs; do not edit. Where each written unit of a library clip is said and
// how the speaker's pitch moves. units: [text, start s, end s, loudness dB below the loudest unit];
// pitch: [time s, semitones around the speaker's median]. Clips: FLEURS (Google), CC BY 4.0.
`;
writeFileSync(fileURLToPath(new URL('../src/data/melody.js', import.meta.url)), `${head}export const MELODY = {\n${Object.entries(out).map(([k, v]) => `  '${k}': ${JSON.stringify(v)},`).join('\n')}\n};\n`);
console.log(report.join('\n'), `\n${Object.keys(out).length} clips written`);
