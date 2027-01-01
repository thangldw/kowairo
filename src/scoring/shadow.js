// Shadowing: compare a learner's take with a reference recording of someone else saying the
// same thing. Reports separate, measurable dimensions instead of one "similarity" number.

import { extractContour } from '../dsp/contour.js';
import { trackSentencePitch } from '../dsp/pitch.js';
import { percentile } from '../dsp/util.js';
import { fit, PARAMS } from './score.js';

// Splits a recording into phrases at pauses, using energy only (cheap enough for minutes of audio).
export function segmentPhrases(x, sr, opts = {}) {
  const { frameSec = 0.02, minGapSec = 0.3, minLenSec = 0.4, padSec = 0.1, maxLenSec = 12 } = opts;
  const hop = Math.round(frameSec * sr);
  const n = Math.floor(x.length / hop);
  const db = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let e = 0;
    for (let j = 0; j < hop; j++) e += x[f * hop + j] ** 2;
    db[f] = 10 * Math.log10(e / hop + 1e-10);
  }
  const floor = percentile(db, 0.1), peak = percentile(db, 0.98);
  const thr = Math.max(floor + 8, peak - 35);
  const minGap = Math.round(minGapSec / frameSec);
  const out = [];
  let start = -1, quiet = 0;
  const close = (endFrame) => {
    const a = Math.max(0, start * frameSec - padSec), b = Math.min(x.length / sr, endFrame * frameSec + padSec);
    if (b - a >= minLenSec) out.push({ start: a, end: Math.min(b, a + maxLenSec) });
    start = -1;
  };
  for (let f = 0; f < n; f++) {
    if (db[f] > thr) { if (start < 0) start = f; quiet = 0; } else if (start >= 0 && ++quiet >= minGap) close(f - quiet + 1);
  }
  if (start >= 0) close(n - quiet);
  return out;
}

export function slice(x, sr, phrase) {
  return x.subarray(Math.round(phrase.start * sr), Math.round(phrase.end * sr));
}

// Longer phrases get more contour points so that detail is not averaged away.
export function referenceContour(x, sr) {
  const track = trackSentencePitch(x, sr);
  const probe = extractContour(track);
  if (!probe) return null;
  const n = Math.min(200, Math.max(64, Math.round(probe.durSec / 0.04)));
  return extractContour(track, n);
}

export function compareShadow(ref, x, sr) {
  const take = extractContour(trackSentencePitch(x, sr), ref.st.length);
  if (!take) return null;
  const f = fit(take, { st: ref.st, en: ref.en });
  const n = take.st.length;
  const sum = new Float64Array(n), cnt = new Uint16Array(n);
  for (const [i, j] of f.path) { sum[i] += f.a * ref.st[j] + f.b; cnt[i]++; }
  const rmse = Math.sqrt(f.mse);
  return {
    take,
    target: Float32Array.from(sum, (s, i) => (cnt[i] ? s / cnt[i] : 0)),
    shape: Math.round(100 * Math.exp(-((rmse / PARAMS.tau) ** 2))),
    rmse,
    tempo: take.durSec / ref.durSec,       // > 1 means the learner was slower
    range: take.rangeSt / Math.max(0.5, ref.rangeSt), // < 1 means a flatter voice than the model
    pauses: { ref: ref.pauses, take: take.pauses },
  };
}
