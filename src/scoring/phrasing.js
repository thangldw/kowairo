// Phrasing: where the speaker stops. A pause between words is normal; a pause inside a word (or
// inside a word with its particle) breaks the phrase and is the learner error this module flags.
// Japanese only so far: the threshold was measured on Japanese read speech (see README).

import { percentile } from '../dsp/util.js';

// Silent stretches of at least minSec, from energy alone: [{ start, end }] in seconds.
export function silences(x, sr, minSec = 0.1, frameSec = 0.01) {
  const hop = Math.round(frameSec * sr), n = Math.floor(x.length / hop), db = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let e = 0;
    for (let j = 0; j < hop; j++) e += x[f * hop + j] ** 2;
    db[f] = 10 * Math.log10(e / hop + 1e-10);
  }
  const thr = Math.max(percentile(db, 0.1) + 8, percentile(db, 0.98) - 35);
  const out = [];
  let start = -1;
  for (let f = 0; f <= n; f++) {
    const quiet = f < n && db[f] <= thr;
    if (quiet && start < 0) start = f;
    if (!quiet && start >= 0) { if ((f - start) * frameSec >= minSec) out.push({ start: start * frameSec, end: f * frameSec }); start = -1; }
  }
  return out;
}

// A pause of at least this long inside a unit counts as a break. On 200 JSUT sentences a native
// speaker made none in 3421 within-phrase junctions; 0.25 s and 0.35 s pauses inserted inside a
// phrase were found in 98% of sentences (tools/ja-phrasing-bench.mjs).
export const BREAK_SEC = 0.2;

// Which mora junction each pause falls in, and whether a unit starts there.
// onsets: mora onsets in seconds; unitStarts: Set of mora indices that begin a unit (word with its
// particle); kinds: per-mora kind ('cl' for っ, whose closure is silence by nature).
// Returns [{ after, sec, boundary }]: the pause comes after mora `after`.
export function locatePauses(sil, onsets, unitStarts, kinds, minSec = BREAK_SEC) {
  const out = [];
  for (const s of sil) {
    const sec = s.end - s.start, mid = (s.start + s.end) / 2;
    if (sec < minSec || mid <= onsets[0] || mid >= onsets.at(-1)) continue;
    let k = 0;
    while (k + 1 < onsets.length && onsets[k + 1] <= mid) k++;
    // The pause sits before the next mora's onset; when the aligner puts the onset early, the
    // silence can straddle it, so the junction is the one nearest to the end of the silence.
    if (k + 1 < onsets.length - 1 && Math.abs(onsets[k + 1] - s.end) > Math.abs(onsets[k + 2] - s.end) && s.end > onsets[k + 1]) k++;
    if (kinds[k] === 'cl' || kinds[k + 1] === 'cl') continue;
    out.push({ after: k, sec, boundary: unitStarts.has(k + 1) });
  }
  return out;
}

// Mora indices that start a unit, from a reading spaced by word ("きょうは いい てんきです").
export function unitStartsOf(words, moraCount) {
  const starts = new Set([0]);
  let at = 0;
  for (const w of words) { starts.add(at); at += moraCount(w); }
  return starts;
}
