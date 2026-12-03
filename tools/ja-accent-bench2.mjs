// Mora-position accent detection on JSUT phrases with hand H/L labels.
// usage: node tools/ja-accent-bench2.mjs <dir with meta.json, wav/*.raw, wav/*.logp, wav/*.shape.json> <vocab.json>
import { readFileSync } from 'node:fs';
import { DRIVERS } from '../src/scoring/langs.js';
import { splitMorae } from '../src/lang/kana.js';
import { resample } from '../src/dsp/resample.js';
import { trackPitch } from '../src/dsp/pitch.js';
import { scoreJapanese } from '../src/phoneme/japanese.js';
import { trackSpread, boundaryTypes, moraPitches, rankAccents, rankAccentsByModel } from '../src/scoring/ja-accent.js';

const [dir, vocabPath] = process.argv.slice(2);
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
const rows = [];
for (const m of JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8'))) {
  const kana = m.kana.replace(/[[\]]/g, ''), morae = splitMorae(kana);
  if (morae.length !== m.label.length) continue;
  let accent = accentOf(m.label); if (accent === morae.length) accent = 0;
  const item = { kana, accent };
  const cands = DRIVERS.ja.candidateIds(item);
  if (!cands.includes(String(accent))) continue;
  const { frames, vocab: V } = JSON.parse(readFileSync(`${dir}/wav/${m.file}.shape.json`));
  const lb = readFileSync(`${dir}/wav/${m.file}.logp`); const logp = new Float32Array(lb.buffer, lb.byteOffset, lb.byteLength / 4);
  const s = scoreJapanese(logp, frames, V, vocab, kana);
  if (!s || s.morae.length !== morae.length) continue;
  const w = decodeWav(readFileSync(`${dir}/wav/${m.file}.raw`));
  const x = resample(w.samples, w.sampleRate, 16000);
  const track = trackPitch(x, 16000);
  let lastVoiced = 0; track.f0.forEach((f, t) => { if (f > 0) lastVoiced = (t + 1) * track.hopSec; });
  const onsets = s.morae.map((q) => q.onset - PAD);
  rows.push({ spread: trackSpread(track), accent: String(accent), morae, cands, p: moraPitches(track, onsets, Math.max(lastVoiced, onsets.at(-1) + 0.1), Number(process.env.FROM ?? 0.4)) });
}
const kind = (a) => (a === '0' ? 'heiban' : a === '1' ? 'atamadaka' : 'nakadaka');
for (const decline of [0, 0.3, 0.6]) {
  let right = 0, n = 0; const per = {};
  for (const r of rows) {
    const rk = rankAccents(r.p, r.morae, r.cands, decline); if (!rk) continue;
    n++; const ok = rk[0].id === r.accent; right += ok;
    (per[kind(r.accent)] ||= [0, 0])[0] += ok; per[kind(r.accent)][1]++;
  }
  console.log(`decline ${decline}: best pattern = label ${(100 * right / n).toFixed(1)}% of ${n}`, Object.entries(per).map(([k, [a, b]]) => `${k} ${(100 * a / b).toFixed(0)}% (${b})`).join(', '));
}
// Verdict rule: expected wins -> match; another beats it by > margin -> mismatch; else uncertain.
// Natives: rows as labelled. Errors: pretend the target was another candidate the speaker did not say.
for (const margin of [0.05, 0.1, 0.2, 0.3, 0.4]) {
  const nat = { match: 0, uncertain: 0, mismatch: 0 }, err = { match: 0, uncertain: 0, mismatch: 0 };
  const v = (rk, exp) => { const e = rk.find((q) => q.id === exp); return rk[0].id === exp ? 'match' : rk[0].r - e.r > margin ? 'mismatch' : 'uncertain'; };
  for (const r of rows) {
    const rk = rankAccents(r.p, r.morae, r.cands, 0.3); if (!rk) continue;
    nat[v(rk, r.accent)]++;
    for (const c of r.cands) if (c !== r.accent) err[v(rk, c)]++;
  }
  const pc = (o) => { const t = o.match + o.uncertain + o.mismatch; return `match ${(100 * o.match / t).toFixed(0)}% uncertain ${(100 * o.uncertain / t).toFixed(0)}% mismatch ${(100 * o.mismatch / t).toFixed(0)}%`; };
  console.log(`margin ${margin}: natives ${pc(nat)} | wrong pattern said: ${pc(err)}`);
}
if (process.env.DIAG) {
  const by = {};
  for (const r of rows) {
    const lab = (r.accent === '0' ? 'L' + 'H'.repeat(r.morae.length - 1) : null);
    const { jaLevels } = await import('../src/scoring/langs.js');
    const lv = jaLevels(r.morae, Number(r.accent));
    for (let i = 0; i + 1 < r.p.length; i++) {
      if (r.p[i] === null || r.p[i + 1] === null) continue;
      const key = lv[i] + lv[i + 1] + (i === 0 ? '@0' : '');
      (by[key] ||= []).push(r.p[i + 1] - r.p[i]);
    }
  }
  for (const [k, v] of Object.entries(by)) { v.sort((a, b) => a - b); console.log(k, v.length, 'p10', v[Math.floor(v.length * .1)].toFixed(1), 'p50', v[v.length >> 1].toFixed(1), 'p90', v[Math.floor(v.length * .9)].toFixed(1)); }
}

// Learned step model, 2-fold cross-validation repeated over shuffles.
function fitModel(train) {
  const by = {};
  for (const r of train) boundaryTypes(r.p.length, Number(r.accent)).forEach((t, i) => {
    if (r.p[i] !== null && r.p[i + 1] !== null) (by[t] ||= []).push(r.p[i + 1] - r.p[i]);
  });
  const m = {};
  for (const [t, v] of Object.entries(by)) { const mu = v.reduce((a, b) => a + b) / v.length; m[t] = [mu, Math.max(1, Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / v.length))]; }
  return m;
}
export const fullModel = fitModel(rows);
let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const margins = [0, 1, 2, 3, 4];
const acc = { n: 0, right: 0, per: {} }, V = margins.map(() => ({ nat: { match: 0, uncertain: 0, mismatch: 0 }, err: { match: 0, uncertain: 0, mismatch: 0 } }));
for (let rep = 0; rep < 10; rep++) {
  const sh = rows.map((r) => [rand(), r]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const halves = [sh.slice(0, sh.length >> 1), sh.slice(sh.length >> 1)];
  for (let h = 0; h < 2; h++) {
    const model = fitModel(halves[h]);
    for (const r of halves[1 - h]) {
      const rk = rankAccentsByModel(r.p, r.cands, model); if (!rk) continue;
      acc.n++; const ok = rk[0].id === r.accent; acc.right += ok;
      (acc.per[kind(r.accent)] ||= [0, 0])[0] += ok; acc.per[kind(r.accent)][1]++;
      margins.forEach((mg, j) => {
        const v = (exp) => { const e = rk.find((q) => q.id === exp); return rk[0].id === exp ? 'match' : rk[0].ll - e.ll > mg ? 'mismatch' : 'uncertain'; };
        V[j].nat[v(r.accent)]++;
        for (const c of r.cands) if (c !== r.accent) V[j].err[v(c)]++;
      });
    }
  }
}
console.log(`learned step model (cross-validated): best pattern = label ${(100 * acc.right / acc.n).toFixed(1)}%`, Object.entries(acc.per).map(([k, [a, b]]) => `${k} ${(100 * a / b).toFixed(0)}%`).join(', '));
const pc2 = (o) => { const t = o.match + o.uncertain + o.mismatch; return `match ${(100 * o.match / t).toFixed(0)}% uncertain ${(100 * o.uncertain / t).toFixed(0)}% mismatch ${(100 * o.mismatch / t).toFixed(0)}%`; };
margins.forEach((mg, j) => console.log(`  log-lik margin ${mg}: natives ${pc2(V[j].nat)} | wrong pattern said: ${pc2(V[j].err)}`));
console.log('model on all phrases:', JSON.stringify(Object.fromEntries(Object.entries(fullModel).map(([k, [a, b]]) => [k, [+a.toFixed(2), +b.toFixed(2)]]))));

{ let big = 0; for (const r of rows) for (let i = 0; i + 1 < r.p.length; i++) if (r.p[i] !== null && r.p[i + 1] !== null && Math.abs(r.p[i + 1] - r.p[i]) > 10) { big++; break; }
  console.log(`phrases with a step over 10 semitones (would be left undecided): ${big} of ${rows.length}`); }
{ const rg = rows.map((r) => { const v = r.p.filter((x) => x !== null); return Math.max(...v) - Math.min(...v); }).sort((a, b) => a - b);
  console.log('mora pitch range in a phrase (st): p50', rg[rg.length >> 1].toFixed(1), 'p95', rg[Math.floor(rg.length * 0.95)].toFixed(1), 'p99', rg[Math.floor(rg.length * 0.99)].toFixed(1), 'max', rg.at(-1).toFixed(1)); }

{ const sp = rows.map((r) => r.spread).sort((a, b) => a - b);
  console.log('voiced-frame spread p10-p90 (st): p50', sp[sp.length >> 1].toFixed(1), 'p99', sp[Math.floor(sp.length * 0.99)].toFixed(1), 'max', sp.at(-1).toFixed(1), '| over 16:', sp.filter((x) => x > 16).length); }
