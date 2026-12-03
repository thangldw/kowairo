// Japanese pitch accent from mora positions. The phoneme model places each mora in time; the
// pitch tracker gives the voice's height there. The accent is the H/L pattern whose shape best
// correlates with those heights. Validated on hand-labelled JSUT phrases (tools/ja-accent-bench2.mjs).

import { jaLevels } from './langs.js';
import { trackPitch } from '../dsp/pitch.js';

const st = (hz) => 12 * Math.log2(hz / 100);

// Median pitch (semitones) of the later 60% of each mora: the vowel, past the consonant.
// onsets: mora start times in seconds; end: end of the last mora. null where the mora is unvoiced.
export function moraPitches(track, onsets, end, fromFrac = 0.4) {
  const { f0, hopSec } = track;
  return onsets.map((a, i) => {
    const b = i + 1 < onsets.length ? onsets[i + 1] : end;
    const from = a + fromFrac * (b - a);
    const v = [];
    for (let t = Math.max(0, Math.floor(from / hopSec)); t < Math.min(f0.length, Math.ceil(b / hopSec)); t++) if (f0[t] > 0) v.push(st(f0[t]));
    if (v.length < 2) return null;
    v.sort((x, y) => x - y);
    return v[v.length >> 1];
  });
}

function corr(x, y) {
  const n = x.length, mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

// Ranks candidate accents by how well their H/L pattern fits the mora pitches.
// Returns [{ id, r }] best first, or null if fewer than two morae have pitch.
export function rankAccents(pitches, morae, candidateIds, decline = 0.3) {
  const keep = pitches.map((p, i) => (p === null ? -1 : i)).filter((i) => i >= 0);
  if (keep.length < 2) return null;
  // Speech declines over a phrase; adding it back lets later morae count as high.
  const x = keep.map((i) => pitches[i] + decline * i);
  return candidateIds
    .map((id) => {
      const lv = jaLevels(morae, Number(id));
      const y = keep.map((i) => (lv[i] === 'H' ? 1 : 0));
      return { id, r: y.every((v) => v === y[0]) ? 0 : corr(x, y) };
    })
    .sort((a, b) => b.r - a.r);
}

// Boundary types between mora i and i+1 for accent k. Real speech drops late: after an accented
// first mora the pitch often holds and falls into the third, so the first L->L after the drop is
// its own type.
export function boundaryTypes(n, accent) {
  const lv = jaLevels(Array(n).fill(0), accent), out = [];
  const dropAt = lv.findIndex((v, i) => i > 0 && lv[i - 1] === 'H' && v === 'L');
  for (let i = 0; i + 1 < n; i++) {
    const t = lv[i] + lv[i + 1];
    out.push(t === 'LL' && i === dropAt ? 'LL1' : i === 0 ? `${t}0` : t);
  }
  return out;
}

// Log-likelihood of the observed steps under each candidate; model: { type: [mean, sd] }.
export function rankAccentsByModel(pitches, candidateIds, model) {
  const n = pitches.length;
  const steps = [];
  for (let i = 0; i + 1 < n; i++) steps.push(pitches[i] === null || pitches[i + 1] === null ? null : pitches[i + 1] - pitches[i]);
  if (steps.filter((d) => d !== null).length < 1) return null;
  return candidateIds
    .map((id) => {
      const types = boundaryTypes(n, Number(id));
      let ll = 0;
      steps.forEach((d, i) => {
        if (d === null) return;
        const [m, sd] = model[types[i]] || model.HH;
        ll += -0.5 * ((d - m) / sd) ** 2 - Math.log(sd);
      });
      return { id, ll };
    })
    .sort((a, b) => b.ll - a.ll);
}

// Mora-to-mora pitch steps (semitones, mean and sd) by boundary type, fitted on 188 hand-labelled
// JSUT phrases (one female speaker). Cross-validated: the labelled pattern ranks first in 70%;
// with MARGIN, 8% of native phrases come out as a mismatch and 10% of wrong patterns pass as a match.
export const STEP_MODEL = { HH: [0.39, 2.04], LH0: [2.88, 2.44], HL: [-3.32, 2.44], LL1: [-4.46, 1.87], HL0: [-0.09, 2.1], LL: [-3.07, 1.59] };
export const MARGIN = 1;
const OCTAVE_GUARD = 10; // semitones

// Spread (semitones) between the 10th and 90th percentile of voiced frames. Above SPREAD_GUARD the
// tracker is jumping between octaves (very low or creaky voices), and nothing it says can be judged.
export function trackSpread(track) {
  const v = [];
  for (const f of track.f0) if (f > 0) v.push(st(f));
  if (v.length < 10) return Infinity;
  v.sort((a, b) => a - b);
  return v[Math.floor(v.length * 0.9)] - v[Math.floor(v.length * 0.1)];
}
export const SPREAD_GUARD = 16;

// samples: 16 kHz take; onsets: mora start times (s) on the same clock; returns { verdict, detectedId } or null.
export function assessAccent(samples, onsets, candidateIds, expectedId) {
  const track = trackPitch(samples, 16000);
  if (trackSpread(track) > SPREAD_GUARD) return { verdict: 'uncertain', detectedId: expectedId };
  let lastVoiced = 0;
  track.f0.forEach((f, t) => { if (f > 0) lastVoiced = (t + 1) * track.hopSec; });
  const p = moraPitches(track, onsets, Math.max(lastVoiced, onsets.at(-1) + 0.1));
  const rk = rankAccentsByModel(p, candidateIds, STEP_MODEL);
  if (!rk) return null;
  // An octave jump between neighbouring morae is the tracker, not the voice: do not judge.
  for (let i = 0; i + 1 < p.length; i++) if (p[i] !== null && p[i + 1] !== null && Math.abs(p[i + 1] - p[i]) > OCTAVE_GUARD) return { verdict: 'uncertain', detectedId: expectedId };
  const exp = rk.find((q) => q.id === expectedId);
  if (!exp) return null;
  if (rk[0].id === expectedId) return { verdict: 'match', detectedId: expectedId };
  return { verdict: rk[0].ll - exp.ll > MARGIN ? 'mismatch' : 'uncertain', detectedId: rk[0].id };
}
