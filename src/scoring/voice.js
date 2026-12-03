// Delivery measures for free speech, with no reference recording: pace, pausing, pitch movement
// and loudness control. Pure functions over 16 kHz samples.

import { cleanSemitones, trackPitch } from '../dsp/pitch.js';
import { percentile } from '../dsp/util.js';

const PAUSE_SEC = 0.25;
const ACTIVE_DB = 30;  // frames within this many dB of the loudest count as speech
const DIP_DB = 1;      // a syllable peak must stand this far above the dips around it

export function voiceReport(x, sr = 16000) {
  const tr = trackPitch(x, sr), n = tr.f0.length, hop = tr.hopSec;
  if (n < 50) return null;
  const db = Float32Array.from(tr.rms, (v) => 20 * Math.log10(v + 1e-7));
  const peak = percentile(db, 0.99);
  const active = Array.from(db, (v) => v > peak - ACTIVE_DB);
  const first = active.indexOf(true), last = active.lastIndexOf(true);
  if (first < 0 || last - first < 50) return null;

  let pauses = 0, longest = 0, silent = 0, run = 0;
  for (let i = first; i <= last; i++) {
    if (active[i]) { if (run * hop >= PAUSE_SEC) { pauses++; longest = Math.max(longest, run * hop); silent += run; } run = 0; } else run++;
  }
  const spanSec = (last - first + 1) * hop, speakSec = spanSec - silent * hop;

  // Syllable nuclei: voiced peaks of the smoothed loudness curve separated by real dips.
  const env = db; // 10 ms frames over a 32 ms window are already smooth enough
  let nuclei = 0, floor = Infinity, lastPeak = -Infinity;
  for (let i = first + 1; i < last; i++) {
    floor = Math.min(floor, env[i]);
    if (tr.f0[i] > 0 && env[i] >= env[i - 1] && env[i] > env[i + 1] && env[i] - floor >= DIP_DB && env[i] > peak - 25) {
      if (lastPeak === -Infinity || floor <= Math.min(lastPeak, env[i]) - DIP_DB) { nuclei++; lastPeak = env[i]; floor = env[i]; } else if (env[i] > lastPeak) lastPeak = env[i];
    }
  }

  // Octave slips of the tracker would inflate the range, so use the cleaned semitone track.
  const clean = cleanSemitones(tr.f0), st = [], loud = [];
  for (let i = first; i <= last; i++) if (!Number.isNaN(clean[i])) { st.push(clean[i]); loud.push(db[i]); }
  if (st.length < 30) return null;
  const third = Math.floor(loud.length / 3), avg = (a) => a.reduce((p, c) => p + c, 0) / a.length;
  const m = avg(loud);
  return {
    spanSec, speakSec,
    rate: nuclei / speakSec,                 // syllables per second of actual speech
    pausesPerMin: (pauses / spanSec) * 60,
    longestPause: longest,
    speaking: speakSec / spanSec,            // share of the time spent speaking
    rangeSt: percentile(st, 0.95) - percentile(st, 0.05),
    loudSd: Math.sqrt(avg(loud.map((v) => (v - m) ** 2))),
    fade: avg(loud.slice(-third)) - avg(loud.slice(0, third)), // dB, negative = the voice trails off
  };
}
