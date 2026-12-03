// Runs the app's prosody scorer on recorded words: cut from native sentences (a, b given) or
// whole files (isolated words from a synthesizer that follows dictionary accent, tone and stress).
// usage: node tools/prosody-bench.mjs <bench.json> <fleurs_root> [maxPerLang]
// The manifest comes from tools/prosody-bench-manifest.py. VARIANTS (env, JSON) maps a name to
// pitch-tracker options, to compare settings.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/scoring/analyze.js';
const [manifest, root, max = '400'] = process.argv.slice(2);
const variants = JSON.parse(process.env.VARIANTS || '{"default":{}}');
const all = JSON.parse(readFileSync(manifest, 'utf8'));
const cache = new Map();
const load = (wav) => {
  if (!cache.has(wav)) {
    if (cache.size > 8) cache.clear();
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', `${root}/${wav}`, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
    cache.set(wav, new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)));
  }
  return cache.get(wav);
};
for (const lang of ['ja', 'zh', 'en']) {
  const items = all.filter((o) => o.lang === lang).slice(0, Number(max));
  for (const [name, opts] of Object.entries(variants)) {
    const c = { n: 0, blocked: 0, match: 0, mismatch: 0, uncertain: 0, top: 0 }, why = {}, miss = [];
    for (const o of items) {
      const x = load(o.wav), a = o.a === undefined ? 0 : Math.max(0, Math.round((o.a - 0.03) * 16000)), b = o.b === undefined ? x.length : Math.min(x.length, Math.round(o.b * 16000));
      const clip = new Float32Array(b - a + 6400); clip.set(x.subarray(a, b), 3200);
      const r = analyze(clip, 16000, o.item, lang, undefined, opts);
      c.n++;
      if (!r.result) { c.blocked++; why[r.quality.blocking[0]] = (why[r.quality.blocking[0]] || 0) + 1; continue; }
      c[r.result.verdict]++;
      if (r.result.detectedId === o.expected) c.top++;
      else if (process.env.SHOW) miss.push(`${o.item.id}:${o.expected}>${r.result.detectedId}`);
    }
    const pct = (v, d = c.n) => `${((100 * v) / Math.max(1, d)).toFixed(0)}%`;
    const used = c.n - c.blocked;
    console.log(`${lang} ${name.padEnd(8)} n=${c.n} unusable ${pct(c.blocked)} | of usable: best guess = dictionary ${pct(c.top, used)}, verdict match ${pct(c.match, used)} mismatch ${pct(c.mismatch, used)} uncertain ${pct(c.uncertain, used)}${c.blocked ? ` | unusable because ${JSON.stringify(why)}` : ''}`);
    if (miss.length) console.log('   wrong best guess:', miss.join(' '));
  }
}
