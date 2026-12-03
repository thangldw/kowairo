// Dumps the app tracker's f0 for several voicing thresholds. usage: node pt.mjs out.json wav...
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { trackPitch } from '/home/claude/kowairo/src/dsp/pitch.js';
const [out, ...wavs] = process.argv.slice(2);
const res = {};
const variants = JSON.parse(process.env.VARIANTS || '{"t30":{"voicedThreshold":0.3},"t50":{"voicedThreshold":0.5},"t70":{"voicedThreshold":0.7}}');
for (const f of wavs) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  res[f] = {};
  for (const [name, o] of Object.entries(variants)) { const t = trackPitch(x, 16000, o); res[f][name] = Array.from(t.f0, (v) => Math.round(v)); res[f].times = Array.from(t.times, (v) => +v.toFixed(3)); }
}
writeFileSync(out, JSON.stringify(res));
