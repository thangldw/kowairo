#!/usr/bin/env node
// Adds other native readers of the library sentences (same text in FLEURS) as `more` in
// audio/shadow/library.json, at most two per sentence. Afterwards run tools/melody-align.py and
// tools/melody-build.mjs, which writes the word times, then `node tools/library-voices.mjs --prune`
// to drop the readers whose words could not be lined up or who hardly move their voice.
//   node tools/library-voices.mjs DIR     (DIR: FLEURS <config>.tsv and <config>/dev/*.wav; needs ffmpeg)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { lively, usable } from '../src/data/probe.js';
import { extractContour } from '../src/dsp/contour.js';
import { trackSentencePitch } from '../src/dsp/pitch.js';
import { checkQuality } from '../src/dsp/quality.js';

const CONFIG = { en: 'en_us', ja: 'ja_jp', zh: 'cmn_hans_cn' }, SR = 16000, MAX = 2, MIN_SNR = 26, PACE = [0.7, 1.4];
const root = fileURLToPath(new URL('../audio/shadow/', import.meta.url)), lib = JSON.parse(readFileSync(`${root}library.json`, 'utf8'));
const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const samples = (path) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1e8 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const peak = (x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), 1e-4);
const loudness = (x) => { let e = 0, n = 0; const top = peak(x) / 30; for (const v of x) if (Math.abs(v) > top) { e += v * v; n++; } return Math.sqrt(e / n); };
const save = () => writeFileSync(`${root}library.json`, `${JSON.stringify(lib, null, 1)}\n`);

if (process.argv[2] === '--prune') {
  const { MELODY } = await import('../src/data/melody.js'), keep = new Set();
  for (const c of Object.values(lib.clips).flat()) {
    keep.add(c.file);
    if (!c.more) continue;
    c.more = c.more.filter((v) => MELODY[v.file] && lively(MELODY[v.file]));
    c.more.forEach((v) => keep.add(v.file));
    if (!c.more.length) delete c.more;
  }
  for (const lang of Object.keys(CONFIG)) for (const f of readdirSync(root + lang)) if (!keep.has(`${lang}/${f}`)) rmSync(`${root}${lang}/${f}`);
  save();
  console.log(Object.entries(lib.clips).map(([l, cs]) => `${l}: ${cs.reduce((n, c) => n + (c.more?.length || 0), 0)} more voices`).join(', '));
} else {
  const dir = process.argv[2];
  for (const [lang, config] of Object.entries(CONFIG)) {
    const by = {};
    for (const row of readFileSync(`${dir}/${config}.tsv`, 'utf8').split('\n')) { const f = row.split('\t'); if (f.length > 6) (by[norm(f[2])] ||= []).push({ path: `${dir}/${config}/dev/${f[1]}`, sec: +f[5] / SR, voice: f[6].trim().toLowerCase() }); }
    for (const c of lib.clips[lang]) {
      if (!usable(lang, c.file)) { delete c.more; continue; }
      const takes = by[norm(c.text)] || [], own = takes.reduce((a, b) => (Math.abs(b.sec - c.sec) < Math.abs((a?.sec ?? 1e9) - c.sec) ? b : a), null), base = samples(root + c.file), pace = extractContour(trackSentencePitch(base, SR))?.durSec;
      const more = [], clean = Math.min(MIN_SNR, checkQuality(base, trackSentencePitch(base, SR)).metrics.snrDb - 3); // no noisier than the clip already here
      // Many clean takes were only recorded quietly, so quality is judged after raising them.
      // The other gender first: a voice nearer to the learner's own is easier to copy.
      for (const t of takes.filter((v) => v !== own).sort((a, b) => (a.voice === c.voice) - (b.voice === c.voice))) {
        const raw = samples(t.path), up = 0.9 / peak(raw), x = raw.map((v) => v * up), track = trackSentencePitch(x, SR), len = extractContour(track)?.durSec;
        if (more.length >= MAX || !len || len / pace < PACE[0] || len / pace > PACE[1] || checkQuality(raw, track).metrics.clipRatio > 0 || checkQuality(x, track).metrics.snrDb < clean) continue;
        const file = c.file.replace('.mp3', `-${'bc'[more.length]}.mp3`);
        const gain = Math.min(loudness(base) / loudness(raw), up); // one gain for the clip, so stress stays as spoken
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', t.path, '-af', `volume=${gain.toFixed(3)}`, '-ar', '24000', '-ac', '1', '-b:a', '48k', root + file]);
        more.push({ file, sec: Math.round(t.sec * 10) / 10, voice: t.voice });
      }
      if (more.length) c.more = more; else delete c.more;
    }
  }
  save();
}
