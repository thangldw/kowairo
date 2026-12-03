// Turns a pitch track into the fixed-length, speaker-normalised contour the scorer compares.

import { cleanSemitones } from './pitch.js';
import { fillGaps, mean, median, percentile, resampleLinear, smooth } from './util.js';

export const N_POINTS = 64;
const ENERGY_FLOOR_DB = -20;
const PAUSE_SEC = 0.25; // an unvoiced stretch this long inside an utterance counts as a pause

export function extractContour(track, n = N_POINTS) {
  const st = cleanSemitones(track.f0);
  let i0 = -1, i1 = -1;
  for (let i = 0; i < st.length; i++) if (!Number.isNaN(st[i])) { if (i0 < 0) i0 = i; i1 = i; }
  if (i0 < 0 || i1 - i0 < 8) return null;
  const len = i1 - i0 + 1;
  const s = new Float32Array(len), e = new Float32Array(len), v = new Uint8Array(len);
  const voicedSt = [];
  let emax = -Infinity;
  for (let i = 0; i < len; i++) {
    const val = st[i0 + i];
    v[i] = Number.isNaN(val) ? 0 : 1;
    s[i] = val;
    // Energy is only meaningful on voiced frames; consonant closures are treated as missing data.
    e[i] = v[i] ? 20 * Math.log10(track.rms[i0 + i] + 1e-7) : NaN;
    if (v[i]) { voicedSt.push(val); if (e[i] > emax) emax = e[i]; }
  }
  let pauses = 0, run = 0;
  for (let i = 0; i < len; i++) {
    if (v[i]) { if (run * track.hopSec >= PAUSE_SEC) pauses++; run = 0; } else run++;
  }
  fillGaps(s);
  fillGaps(e);
  for (let i = 0; i < len; i++) e[i] = Math.max(ENERGY_FLOOR_DB, e[i] - emax);
  const sR = resampleLinear(smooth(s, 3), n);
  const eR = resampleLinear(smooth(e, 5), n);
  const voiced = new Uint8Array(n);
  for (let i = 0; i < n; i++) voiced[i] = v[Math.round((i * (len - 1)) / (n - 1))];
  const m = mean(sR), me = mean(eR);
  for (let i = 0; i < n; i++) { sR[i] -= m; eR[i] -= me; }
  return {
    st: sR, en: eR, voiced,
    meanSt: m, // absolute level (st re 100 Hz) that was subtracted from `st`
    t0: track.times[i0], t1: track.times[i1],
    durSec: track.times[i1] - track.times[i0],
    pauses,
    medianHz: 100 * Math.pow(2, median(voicedSt) / 12),
    rangeSt: percentile(voicedSt, 0.95) - percentile(voicedSt, 0.05),
  };
}
