// Fit the accent step model on FLEURS Japanese (many speakers, Open JTalk labels; see
// tools/ja-accent-fleurs.py) and test it, against the shipped JSUT-fitted model, on hand-labelled
// data: the JSUT phrase set and accent phrases cut from JSUT sentences. JSUT is only measured on.
// usage: node tools/ja-accent-bench4.mjs <fleurs dir> <jsut phrase dir> <jsut sentence dir> <vocab.json> [model.json out]
import { readFileSync, writeFileSync } from 'node:fs';
import { DRIVERS, jaLevels } from '../src/scoring/langs.js';
import { splitMorae } from '../src/lang/kana.js';
import { resample } from '../src/dsp/resample.js';
import { trackPitch } from '../src/dsp/pitch.js';
import { scoreJapanese } from '../src/phoneme/japanese.js';
import { boundaryTypes, moraPitches, rankAccents, rankAccentsByModel, STEP_MODEL, MARGIN, trackSpread, SPREAD_GUARD } from '../src/scoring/ja-accent.js';

const [fitDir, phraseDir, sentDir, vocabPath, outPath] = process.argv.slice(2);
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
  return { n: s.morae.length, spread: trackSpread(track), p: moraPitches(track, onsets, Math.max(lastVoiced, onsets.at(-1) + 0.1)) };
}

// Accent phrases of a sentence set: [{ accent, morae, p, speaker, gender, cands }]
function phrasesOf(dir, strict) {
  const rows = [];
  for (const m of JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8'))) {
    const segs = m.kana.replace(/^\^|\$$/g, '').split(/[_#]/).map((x) => x.replace(/[[\]]/g, ''));
    const morae = segs.map((x) => splitMorae(x));
    if (morae.flat().length !== m.label.length) continue;
    const r = load(dir, m.file, segs.join(''));
    if (!r || r.n !== m.label.length || r.spread > SPREAD_GUARD) continue; // the app does not judge these either
    let at = 0;
    for (const mm of morae) {
      const lab = m.label.slice(at, at + mm.length), p = r.p.slice(at, at + mm.length); at += mm.length;
      if (mm.length < 2) continue;
      let accent = accentOf(lab); if (accent === mm.length) accent = 0;
      if (strict && jaLevels(mm, accent).join('') !== lab && !(accentOf(lab) === mm.length)) continue;
      const cands = DRIVERS.ja.candidateIds({ kana: mm.join(''), accent });
      rows.push({ accent: String(accent), morae: mm, p, speaker: m.speaker || '', gender: m.gender || '', cands });
    }
  }
  return rows;
}
function phraseSet(dir) {
  const rows = [];
  for (const m of JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8'))) {
    const kana = m.kana.replace(/[[\]]/g, ''), morae = splitMorae(kana);
    if (morae.length !== m.label.length) continue;
    let accent = accentOf(m.label); if (accent === morae.length) accent = 0;
    const cands = DRIVERS.ja.candidateIds({ kana, accent });
    if (!cands.includes(String(accent))) continue;
    const r = load(dir, m.file, kana);
    if (!r || r.n !== morae.length) continue;
    rows.push({ accent: String(accent), cands, p: r.p });
  }
  return rows;
}
// Median and MAD-based spread per boundary type; steps over the app's octave guard are tracker errors.
function fitModel(rows) {
  const by = {};
  for (const r of rows) boundaryTypes(r.p.length, Number(r.accent)).forEach((t, i) => {
    if (r.p[i] !== null && r.p[i + 1] !== null && Math.abs(r.p[i + 1] - r.p[i]) <= 10) (by[t] ||= []).push(r.p[i + 1] - r.p[i]);
  });
  const med = (v) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]; };
  const m = {};
  for (const [t, v] of Object.entries(by)) { const mu = med(v); m[t] = [+mu.toFixed(2), +Math.max(1, 1.4826 * med(v.map((x) => Math.abs(x - mu)))).toFixed(2)]; }
  return m;
}
function score(rows, mdl) {
  let n = 0, right = 0; const nat = { match: 0, uncertain: 0, mismatch: 0 }, err = { match: 0, uncertain: 0, mismatch: 0 };
  for (const r of rows) {
    if (!r.cands.includes(r.accent)) continue;
    const rk = rankAccentsByModel(r.p, r.cands, mdl); if (!rk) continue;
    n++; right += rk[0].id === r.accent;
    const v = (exp) => { const e = rk.find((q) => q.id === exp); return rk[0].id === exp ? 'match' : rk[0].ll - e.ll > MARGIN ? 'mismatch' : 'uncertain'; };
    nat[v(r.accent)]++; for (const c of r.cands) if (c !== r.accent) err[v(c)]++;
  }
  const pc = (o) => { const t = o.match + o.uncertain + o.mismatch || 1; return `${(100 * o.mismatch / t).toFixed(1)}%`; };
  const pass = (o) => { const t = o.match + o.uncertain + o.mismatch || 1; return `${(100 * o.match / t).toFixed(1)}%`; };
  return `${n} phrases: first ${(100 * right / Math.max(1, n)).toFixed(1)}%, natives flagged ${pc(nat)}, wrong patterns passed ${pass(err)}`;
}

const all = phrasesOf(fitDir, true);
// Open JTalk's labels are predictions. FILTER=1 keeps phrases whose label is also the best fit by
// plain correlation with the pitch (rankAccents: no fitted parameters, nothing from JSUT).
const fl = process.env.FILTER ? all.filter((r) => { const rk = rankAccents(r.p, r.morae, r.cands); return rk && rk[0].id === r.accent; }) : all;
if (process.env.FILTER) console.log(`agreement filter kept ${fl.length} of ${all.length} phrases`);
const speakers = [...new Set(fl.map((r) => r.speaker))].sort();
// Fit on 80% of speakers, report on the rest (Open JTalk labels), then refit on all for shipping.
const heldSp = new Set(speakers.filter((_, i) => i % 5 === 0));
const fitRows = fl.filter((r) => !heldSp.has(r.speaker)), held = fl.filter((r) => heldSp.has(r.speaker));
const m80 = fitModel(fitRows), mAll = fitModel(fl);
console.log(`FLEURS phrases ${fl.length} from ${speakers.length} speakers; fit on ${fitRows.length}`);
console.log('model (all FLEURS):', JSON.stringify(mAll));
const jp = phraseSet(phraseDir), js = phrasesOf(sentDir, true);
for (const [name, mdl] of [['shipped (JSUT-fitted)', STEP_MODEL], ['FLEURS-fitted', mAll]]) {
  console.log(`\n${name}`);
  console.log('  JSUT phrase set (hand labels):     ', score(jp, mdl));
  console.log('  JSUT sentence phrases (hand labels):', score(js, mdl));
  console.log('  FLEURS held-out speakers (Open JTalk labels):', score(held, name.startsWith('FLEURS') ? m80 : mdl));
  for (const g of ['male', 'female']) { const h = held.filter((r) => r.gender.toLowerCase() === g); if (h.length) console.log(`    ${g}:`, score(h, name.startsWith('FLEURS') ? m80 : mdl)); }
}
if (outPath) writeFileSync(outPath, JSON.stringify(mAll));
