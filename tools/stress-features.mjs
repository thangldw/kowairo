import { readFileSync, writeFileSync } from 'node:fs';
import { trackPitch } from '/home/claude/kowairo/src/dsp/pitch.js';
import { scorePhonemes } from '/home/claude/kowairo/src/phoneme/align.js';
import { unitStats } from '/home/claude/kowairo/src/phoneme/prosody.js';
const [manifest, out] = process.argv.slice(2);
const vocab = Object.entries(JSON.parse(readFileSync('dl/vocab.json', 'utf8'))).sort((a, b) => a[1] - b[1]).map(([t]) => t);
const idOf = new Map(vocab.map((t, i) => [t, i]));
const f32 = (p) => { const b = readFileSync(p); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const VOWEL = /[aeiouæɑɒɔəɚɛɜɪʊʌᵻɐ]/, REDUCED = ['ə', 'ɐ', 'ᵻ', 'ɚ', 'əl', 'n̩', 'ɪ', 'i'].filter((s) => idOf.has(s)).map((s) => idOf.get(s));
const rows = [];
for (const o of JSON.parse(readFileSync(manifest, 'utf8'))) {
  const phones = o.item.phones, nuclei = phones.map((p, k) => (VOWEL.test(p) ? k : -1)).filter((k) => k >= 0);
  const logp = f32(o.logp), V = o.vocabSize;
  const r = scorePhonemes(logp, o.frames, V, phones.map((p) => [idOf.get(p)]));
  if (!r) continue;
  const track = trackPitch(f32(o.pcm), 16000, { voicedThreshold: 0.45 });
  const stats = unitStats(track, nuclei.map((k) => r[k].start * 0.02));
  // probability mass on reduced-vowel symbols from this nucleus to the next phoneme's spike
  const red = nuclei.map((k) => { const a = r[k].start, b = k + 1 < r.length ? Math.max(r[k + 1].start, a + 1) : Math.min(o.frames, a + 6); let s = 0, tot = 0; for (let t = a; t < b; t++) { for (const id of REDUCED) s += Math.exp(logp[t * V + id]); tot += 1 - Math.exp(logp[t * V]); } return tot > 0.05 ? s / tot : 0; });
  rows.push({ id: o.item.id, stress: o.item.stress, syl: stats.map((s, i) => ({ top: s.top, st: s.st, end: s.end, db: s.db, dur: s.dur, voiced: s.voiced, red: red[i], dictReduced: /^(ə|ɐ|ᵻ|ɚ|əl)$/.test(phones[nuclei[i]]) ? 1 : 0 })) });
}
writeFileSync(out, JSON.stringify(rows)); console.log(rows.length);
