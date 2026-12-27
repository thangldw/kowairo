// YIN fundamental-frequency tracker (de Cheveigne & Kawahara, 2002) and contour clean-up.
// Pure functions over Float32Array; no DOM dependencies, so they run under Node for tests.

import { median, percentile } from './util.js';

export function trackPitch(x, sr, opts = {}) {
  const {
    fmin = 70, fmax = 500, hopSec = 0.01, winSec = 0.032,
    // voicedThreshold 0.45: against Praat on native recordings it finds 87-97% of voiced frames
    // (0.3 found 65-91%) for 3-4% extra frames, most of which the contour clean-up removes.
    yinThreshold = 0.15, voicedThreshold = 0.45, gateDb = -30,
    candidates = null, // an array to fill with every plausible [Hz, dip] per frame
  } = opts;
  const tauMin = Math.max(2, Math.floor(sr / fmax));
  const tauMax = Math.ceil(sr / fmin);
  const W = Math.round(winSec * sr);
  const hop = Math.round(hopSec * sr);
  const span = W + tauMax;
  const n = x.length >= span ? Math.floor((x.length - span) / hop) + 1 : 0;
  const f0 = new Float32Array(n); // Hz, 0 = unvoiced
  const rms = new Float32Array(n);
  const times = new Float32Array(n);
  const off = tauMax >> 1;
  let peak = 0;
  for (let f = 0; f < n; f++) {
    const s = f * hop + off;
    let e = 0;
    for (let j = 0; j < W; j++) e += x[s + j] * x[s + j];
    rms[f] = Math.sqrt(e / W);
    times[f] = (f * hop + span / 2) / sr;
    if (rms[f] > peak) peak = rms[f];
  }
  // Frames far below the loudest one are skipped: saves most of the work and avoids tracking room noise.
  const gate = Math.max(peak * Math.pow(10, gateDb / 20), 1e-4);
  const d = new Float32Array(tauMax + 1);
  const refine = (t) => {
    const a = d[t - 1], b = d[t], c = d[t + 1], denom = a - 2 * b + c;
    return t > 1 && t < tauMax && denom !== 0 ? t + (a - c) / (2 * denom) : t;
  };
  for (let f = 0; f < n; f++) {
    if (candidates) candidates[f] = [];
    if (rms[f] < gate) continue;
    const s = f * hop;
    for (let tau = 1; tau <= tauMax; tau++) {
      let sum = 0;
      for (let j = 0; j < W; j++) {
        const diff = x[s + j] - x[s + j + tau];
        sum += diff * diff;
      }
      d[tau] = sum;
    }
    let run = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      run += d[tau];
      d[tau] = run > 0 ? (d[tau] * tau) / run : 1;
    }
    if (candidates) for (let t = tauMin; t < tauMax; t++) if (d[t] < voicedThreshold && d[t] <= d[t - 1] && d[t] < d[t + 1]) candidates[f].push([sr / refine(t), d[t]]);
    let tau = -1;
    for (let t = tauMin; t <= tauMax; t++) {
      if (d[t] < yinThreshold) {
        while (t + 1 <= tauMax && d[t + 1] < d[t]) t++;
        tau = t;
        break;
      }
    }
    if (tau < 0) {
      let m = Infinity;
      for (let t = tauMin; t <= tauMax; t++) if (d[t] < m) { m = d[t]; tau = t; }
    }
    if (d[tau] >= voicedThreshold) continue;
    f0[f] = sr / refine(tau);
  }
  return { f0, rms, times, hopSec: hop / sr };
}

// The same track for whole sentences, choosing the smoothest path through each frame's candidates
// and staying within the speaker's own range. Frame by frame, YIN reads a tenth of the voiced
// frames in the English and Chinese library clips an octave too low (against Praat), which drew
// false valleys and inflated the range; this leaves 0.5% (2.5% in Japanese). The word scorers keep
// trackPitch: their limits were set with it.
export function trackSentencePitch(x, sr) {
  const candidates = [], track = trackPitch(x, sr, { candidates });
  // The speaker's range comes from clearly periodic frames only: some recordings carry a faint tone
  // near 500 Hz that shows up as a weak candidate wherever nobody speaks.
  const hz = [...smoothPath(candidates.map((c) => (Math.min(...c.map((v) => v[1])) < CLEAR ? c : [])), 0.2)].filter((v) => v > 0);
  if (hz.length < 10) return track;
  const lo = 0.7 * percentile(hz, 0.25), hi = 1.8 * percentile(hz, 0.75);
  return { ...track, f0: smoothPath(candidates.map((c) => c.filter(([v]) => v > lo && v < hi)), 0.1) };
}

const CLEAR = 0.2;
const JUMP = 0.5; // cost of moving one octave between frames, against dips of 0 to 0.45
function smoothPath(candidates, lowBias) {
  const n = candidates.length, f0 = new Float32Array(n), own = ([v, dip]) => dip + lowBias * Math.log2(500 / v);
  for (let i = 0; i < n;) {
    if (!candidates[i].length) { i++; continue; }
    let j = i, cost = [];
    const back = [];
    for (; j < n && candidates[j].length; j++) {
      const before = j > i ? candidates[j - 1] : null, from = [];
      cost = candidates[j].map((c) => {
        let best = 0, low = before ? Infinity : 0;
        before?.forEach((p, k) => { const v = cost[k] + JUMP * Math.abs(Math.log2(c[0] / p[0])); if (v < low) { low = v; best = k; } });
        from.push(best);
        return low + own(c);
      });
      back.push(from);
    }
    for (let f = j - 1, k = cost.indexOf(Math.min(...cost)); f >= i; f--) { f0[f] = candidates[f][k][0]; k = back[f - i][k]; }
    i = j;
  }
  return f0;
}

// Hz track -> semitones re 100 Hz with NaN for unvoiced, after removing tracker artefacts.
export function cleanSemitones(f0) {
  const n = f0.length;
  const st = new Float32Array(n).fill(NaN);
  const vals = [];
  for (let i = 0; i < n; i++) {
    if (f0[i] > 0) { st[i] = 12 * Math.log2(f0[i] / 100); vals.push(st[i]); }
  }
  if (!vals.length) return st;
  const med = median(vals);
  for (let i = 0; i < n; i++) if (Math.abs(st[i] - med) > 18) st[i] = NaN;
  // Octave errors: a jump of about 12 st between adjacent 10 ms frames is a tracker slip, not
  // speech. Only adjacent frames are compared, because a wide-range speaker can legitimately
  // sit an octave apart on either side of a consonant.
  forEachRun(st, (a, b) => {
    for (let i = a + 1; i <= b; i++) {
      const dlt = st[i] - st[i - 1];
      if (Math.abs(dlt) > 8 && Math.abs(Math.abs(dlt) - 12) < 3) st[i] -= 12 * Math.sign(dlt);
    }
  });
  forEachRun(st, (a, b) => {
    const len = b - a + 1;
    if (len < 3) { for (let i = a; i <= b; i++) st[i] = NaN; return; }
    // Voicing onsets/offsets carry pitch perturbations; drop one frame each side of longer runs.
    if (len >= 6) { st[a] = NaN; st[b] = NaN; a++; b--; }
    let prev = st[a];
    for (let i = a + 1; i < b; i++) {
      const cur = st[i];
      st[i] = median3(prev, cur, st[i + 1]);
      prev = cur;
    }
  });
  return st;
}

function median3(a, b, c) {
  return Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
}

function forEachRun(st, fn) {
  let a = -1;
  for (let i = 0; i <= st.length; i++) {
    const v = i < st.length && !Number.isNaN(st[i]);
    if (v && a < 0) a = i;
    if (!v && a >= 0) { fn(a, i - 1); a = -1; }
  }
}
