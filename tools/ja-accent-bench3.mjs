// Fit the accent step model on accent phrases cut from JSUT sentences (connected speech), and test
// it on the separate JSUT phrase set. usage: node tools/ja-accent-bench3.mjs <sentence dir> <phrase dir> <vocab.json>
import { readFileSync } from 'node:fs';
import { DRIVERS, jaLevels } from '../src/scoring/langs.js';
import { splitMorae } from '../src/lang/kana.js';
import { resample } from '../src/dsp/resample.js';
import { trackPitch } from '../src/dsp/pitch.js';
import { scoreJapanese } from '../src/phoneme/japanese.js';
import { boundaryTypes, moraPitches, rankAccentsByModel, STEP_MODEL, MARGIN } from '../src/scoring/ja-accent.js';

const [sentDir, phraseDir, vocabPath] = process.argv.slice(2);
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
const accentOf = (label) => (label[0] === 'H' ? 1 : label.indexOf('L', 1) < 0 ? 0 : label.indexOf('L', 1));
const PAD = 0.2;
function load(dir, file, kana) {
  const { frames, vocab: V } = JSON.parse(readFileSync(`${dir}/wav/${file}.shape.json`));
  const lb = readFileSync(`${dir}/wav/${file}.logp`); const logp = new Float32Array(lb.buffer, lb.byteOffset, lb.byteLength / 4);
  const s = scoreJapanese(logp, frames, V, vocab, kana);
  if (!s) return null;
  const w = decodeWav(readFileSync(`${dir}/wav/${file}.raw`));
  const track = trackPitch(resample(w.samples, w.sampleRate, 16000), 16000);
  let lastVoiced = 0; track.f0.forEach((f, t) => { if (f > 0) lastVoiced = (t + 1) * track.hopSec; });
  const onsets = s.morae.map((q) => q.onset - PAD);
  return { n: s.morae.length, p: moraPitches(track, onsets, Math.max(lastVoiced, onsets.at(-1) + 0.1)) };
}
// Sentences -> accent phrases (split at _ and #), each with its own morae, label and pitches.
const train = [];
for (const m of JSON.parse(readFileSync(`${sentDir}/meta.json`, 'utf8'))) {
  const segs = m.kana.replace(/^\^|\$$/g, '').split(/[_#]/).map((x) => x.replace(/[[\]]/g, ''));
  const morae = segs.map((x) => splitMorae(x));
  if (morae.flat().length !== m.label.length) continue;
  const r = load(sentDir, m.file, segs.join(''));
  if (!r || r.n !== m.label.length) continue;
  let at = 0;
  for (const mm of morae) {
    const lab = m.label.slice(at, at + mm.length), p = r.p.slice(at, at + mm.length); at += mm.length;
    if (mm.length < 2) continue;
    let accent = accentOf(lab); if (accent === mm.length) accent = 0;
    // Keep only phrases whose labels follow the Tokyo pattern for that accent.
    if (jaLevels(mm, accent).join('') !== lab && !(accentOf(lab) === mm.length)) continue;
    train.push({ accent: String(accent), morae: mm, p });
  }
}
function fitModel(rows) {
  const by = {};
  for (const r of rows) boundaryTypes(r.p.length, Number(r.accent)).forEach((t, i) => {
    if (r.p[i] !== null && r.p[i + 1] !== null) (by[t] ||= []).push(r.p[i + 1] - r.p[i]);
  });
  const m = {};
  for (const [t, v] of Object.entries(by)) { const mu = v.reduce((a, b) => a + b) / v.length; m[t] = [+mu.toFixed(2), +Math.max(1, Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / v.length)).toFixed(2)]; }
  return m;
}
const model = fitModel(train);
console.log(`training phrases from sentences: ${train.length}; model`, JSON.stringify(model));
// Test on the phrase set.
const test = [];
for (const m of JSON.parse(readFileSync(`${phraseDir}/meta.json`, 'utf8'))) {
  const kana = m.kana.replace(/[[\]]/g, ''), morae = splitMorae(kana);
  if (morae.length !== m.label.length) continue;
  let accent = accentOf(m.label); if (accent === morae.length) accent = 0;
  const cands = DRIVERS.ja.candidateIds({ kana, accent });
  if (!cands.includes(String(accent))) continue;
  const r = load(phraseDir, m.file, kana);
  if (!r || r.n !== morae.length) continue;
  test.push({ accent: String(accent), cands, p: r.p });
}
const kind = (a) => (a === '0' ? 'heiban' : a === '1' ? 'atamadaka' : 'nakadaka');
for (const [name, mdl] of [['phrase-set model (current)', STEP_MODEL], ['sentence-trained model', model]]) {
  let n = 0, right = 0; const per = {}, nat = { match: 0, uncertain: 0, mismatch: 0 }, err = { match: 0, uncertain: 0, mismatch: 0 };
  for (const r of test) {
    const rk = rankAccentsByModel(r.p, r.cands, mdl); if (!rk) continue;
    n++; const ok = rk[0].id === r.accent; right += ok; (per[kind(r.accent)] ||= [0, 0])[0] += ok; per[kind(r.accent)][1]++;
    const v = (exp) => { const e = rk.find((q) => q.id === exp); return rk[0].id === exp ? 'match' : rk[0].ll - e.ll > MARGIN ? 'mismatch' : 'uncertain'; };
    nat[v(r.accent)]++; for (const c of r.cands) if (c !== r.accent) err[v(c)]++;
  }
  const pc = (o) => { const t = o.match + o.uncertain + o.mismatch; return `match ${(100 * o.match / t).toFixed(0)}% uncertain ${(100 * o.uncertain / t).toFixed(0)}% mismatch ${(100 * o.mismatch / t).toFixed(0)}%`; };
  console.log(`${name} on ${n} phrases: first ${(100 * right / n).toFixed(1)}%`, Object.entries(per).map(([k, [a, b]]) => `${k} ${(100 * a / b).toFixed(0)}%`).join(', '), `| natives ${pc(nat)} | wrong said ${pc(err)}`);
}
{ // The shipped model on the sentence phrases it never saw (connected speech, candidates without particle).
  let n = 0, right = 0; const per = {}, nat = { match: 0, uncertain: 0, mismatch: 0 };
  for (const r of train) {
    const cands = DRIVERS.ja.candidateIds({ kana: r.morae.join(''), accent: Number(r.accent) });
    if (!cands.includes(r.accent)) continue;
    const rk = rankAccentsByModel(r.p, cands, STEP_MODEL); if (!rk) continue;
    n++; const ok = rk[0].id === r.accent; right += ok; (per[kind(r.accent)] ||= [0, 0])[0] += ok; per[kind(r.accent)][1]++;
    const e = rk.find((q) => q.id === r.accent); nat[rk[0].id === r.accent ? 'match' : rk[0].ll - e.ll > MARGIN ? 'mismatch' : 'uncertain']++;
  }
  console.log(`shipped model on ${n} sentence phrases: first ${(100 * right / n).toFixed(1)}%`, Object.entries(per).map(([k, [a, b]]) => `${k} ${(100 * a / b).toFixed(0)}%`).join(', '), `| natives mismatch ${(100 * nat.mismatch / n).toFixed(1)}%, uncertain ${(100 * nat.uncertain / n).toFixed(1)}%`);
}
