// Model-assisted prosody on the same benchmark clips as tools/prosody-bench.mjs.
// usage: node tools/prosody-bench2.mjs <manifest from dump_logp.py> <vocab ja> <vocab en> <vocab zh>
import { readFileSync } from 'node:fs';
import { trackPitch } from '../src/dsp/pitch.js';
import { scoreJapanese } from '../src/phoneme/japanese.js';
import { scoreMandarin, spokenPinyin } from '../src/phoneme/mandarin.js';
import { detectAccent, unitStats } from '../src/phoneme/prosody.js';
import { scoreStress } from '../src/phoneme/english.js';
import { EN_PHONES } from '../src/phoneme/en-phones.js';
const [manifest, vja, ven, vzh] = process.argv.slice(2);
const vocab = Object.fromEntries([['ja', vja], ['en', ven], ['zh', vzh]].map(([l, p]) => [l, Object.entries(JSON.parse(readFileSync(p, 'utf8'))).sort((a, b) => a[1] - b[1]).map(([t]) => t)]));
const f32 = (p) => { const b = readFileSync(p); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const OPTS = JSON.parse(process.env.OPTS || '{}');
const stat = {};
for (const o of JSON.parse(readFileSync(manifest, 'utf8'))) {
  const c = (stat[o.lang] ||= { n: 0, skipped: 0, right: 0, miss: [] });
  const logp = f32(o.logp), track = trackPitch(f32(o.pcm), 16000, OPTS.track || {});
  let got = null;
  if (o.lang === 'ja') {
    const r = scoreJapanese(logp, o.frames, o.vocabSize, vocab.ja, o.item.kana + (o.item.particle || ''));
    const d = r && detectAccent(unitStats(track, r.morae.map((m) => m.onset)), { fall: OPTS.fall ?? 2 });
    got = d && String(d.accent);
  } else if (o.lang === 'zh') {
    const target = spokenPinyin(o.item), r = target && scoreMandarin(logp, o.frames, o.vocabSize, vocab.zh, target);
    got = r && r.syllables.map((s) => (s.toneHeard === 5 ? 0 : s.toneHeard)).join('');
  } else {
    const phones = o.item.phones || EN_PHONES[o.item.id]?.split(' ');
    const r = phones && scoreStress(logp, o.frames, o.vocabSize, vocab.en, phones, track, o.item);
    got = r && String(r.detected);
    if (r) { c.verdicts ||= { match: 0, mismatch: 0, uncertain: 0 }; c.verdicts[r.verdict]++; }
  }
  c.n++;
  if (got === null || got === undefined) { c.skipped++; continue; }
  if (got === o.expected) c.right++; else c.miss.push(`${o.item.id}:${o.expected}>${got}`);
}
for (const [lang, c] of Object.entries(stat)) {
  console.log(`${lang} n=${c.n} not scored ${c.skipped} | right ${((100 * c.right) / Math.max(1, c.n - c.skipped)).toFixed(0)}% of ${c.n - c.skipped}`);
  if (c.verdicts) console.log('   verdicts', JSON.stringify(c.verdicts));
  if (process.env.SHOW) console.log('   wrong:', c.miss.join(' '));
}
