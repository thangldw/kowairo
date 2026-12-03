// Native ranges for the delivery measures, from FLEURS read speech.
// usage: node tools/voice-norms.mjs <wav_dir> <n>
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { voiceReport } from '../src/scoring/voice.js';
const [dir, n] = process.argv.slice(2);
const rows = [];
for (const f of readdirSync(dir).filter((f) => f.endsWith('.wav')).slice(0, Number(n))) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', `${dir}/${f}`, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  const r = voiceReport(new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4));
  if (r) rows.push(r);
}
const pct = (k, p) => { const v = rows.map((r) => r[k]).sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(p * v.length))].toFixed(2); };
console.log(dir, rows.length, 'clips');
for (const k of ['rate', 'pausesPerMin', 'longestPause', 'speaking', 'rangeSt', 'loudSd', 'fade']) console.log(`  ${k.padEnd(13)} p20 ${pct(k, 0.2)}  p50 ${pct(k, 0.5)}  p80 ${pct(k, 0.8)}`);
