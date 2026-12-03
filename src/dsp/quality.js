// Recording quality gate. A take that fails a blocking check is not scored at all:
// a wrong verdict costs the learner more than a retake.

import { percentile } from './util.js';

export const QUALITY = {
  minPeak: 0.02,
  maxClipRatio: 0.002,
  minVoicedMs: 120,
  blockSnrDb: 8,
  warnSnrDb: 15,
};

export function checkQuality(x, track) {
  let peak = 0, clipped = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
    if (a >= 0.985) clipped++;
  }
  const db = Array.from(track.rms, (r) => 20 * Math.log10(r + 1e-7));
  let voiced = 0;
  for (let i = 0; i < track.f0.length; i++) if (track.f0[i] > 0) voiced++;
  const m = {
    peak,
    clipRatio: x.length ? clipped / x.length : 0,
    // Noise floor from the quietest frames; relies on some silence around the word.
    snrDb: db.length ? percentile(db, 0.95) - percentile(db, 0.1) : 0,
    voicedMs: voiced * track.hopSec * 1000,
  };
  const blocking = [], warnings = [];
  if (m.peak < QUALITY.minPeak) blocking.push('too_quiet');
  else if (m.voicedMs < QUALITY.minVoicedMs) blocking.push('no_voice');
  if (m.clipRatio > QUALITY.maxClipRatio) blocking.push('clipping');
  if (m.snrDb < QUALITY.blockSnrDb) blocking.push('noisy');
  else if (m.snrDb < QUALITY.warnSnrDb) warnings.push('noisy');
  return { metrics: m, blocking, warnings };
}
