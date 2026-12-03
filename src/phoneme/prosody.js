// Accent, tone and stress read off the phoneme model's alignment plus the pitch track. The
// alignment says where each mora or syllable is; the contour-only scorer has to guess that,
// which is where it goes wrong on real speech (see tools/prosody-bench2.mjs for the numbers).

import { cleanSemitones } from '../dsp/pitch.js';
import { median } from '../dsp/util.js';

export const PAD_SEC = 0.2; // silence the engine adds before the take; alignment times include it

// Median pitch (st), mean loudness (dB) and length of each unit. `onsets` are seconds in the
// padded audio; a unit runs to the next onset, the last one to the end of voicing (at most `tail`).
export function unitStats(track, onsets, tail = 0.35) {
  const st = cleanSemitones(track.f0), t = track.times;
  let lastVoiced = 0;
  for (let i = 0; i < st.length; i++) if (!Number.isNaN(st[i])) lastVoiced = t[i];
  return onsets.map((on, k) => {
    const a = on - PAD_SEC, b = k + 1 < onsets.length ? onsets[k + 1] - PAD_SEC : Math.min(a + tail, Math.max(lastVoiced + 0.01, a + 0.06));
    const p = [], db = [];
    for (let i = 0; i < t.length; i++) {
      if (t[i] < a || t[i] >= b) continue;
      db.push(20 * Math.log10(track.rms[i] + 1e-7));
      if (!Number.isNaN(st[i])) p.push(st[i]);
    }
    return { start: a, dur: b - a, st: p.length ? median(p) : NaN, top: p.length ? Math.max(...p) : NaN, end: p.length ? p[p.length - 1] : NaN, voiced: p.length, db: db.length ? db.reduce((x, y) => x + y, 0) / db.length : -100 };
  });
}

const fill = (v) => {
  const out = v.slice();
  for (let i = 0; i < out.length; i++) {
    if (!Number.isNaN(out[i])) continue;
    let l = i - 1, r = i + 1;
    while (l >= 0 && Number.isNaN(out[l])) l--;
    while (r < out.length && Number.isNaN(out[r])) r++;
    out[i] = l >= 0 && r < out.length ? (out[l] + out[r]) / 2 : l >= 0 ? out[l] : r < out.length ? out[r] : 0;
  }
  return out;
};

// Japanese pitch accent: the accent is on mora k (1-based) when the pitch falls clearly from
// mora k to mora k+1; no clear fall anywhere means the flat (heiban) type, 0.
export const ACCENT = { fall: 2.0 };
export function detectAccent(stats, opts = ACCENT) {
  const p = fill(stats.map((s) => s.st));
  if (stats.filter((s) => s.voiced >= 2).length < 2) return null;
  let best = 0, drop = -Infinity;
  for (let k = 1; k < p.length; k++) {
    const d = p[k - 1] - p[k];
    if (d > drop) { drop = d; best = k; }
  }
  return { accent: drop >= opts.fall ? best : 0, drop, pitches: p };
}

// English word stress. Weights fitted on 517 isolated words recorded by native speakers
// (Wiktionary audio, stress from the dictionary transcription; tools/stress-fit.py): 74% of
// stresses found in cross-validation, against about 50% for the contour-only scorer. The
// strongest cue is vowel reduction: an unstressed syllable is the one said with a weak vowel.
// `stats` come from unitStats over the syllable nuclei, `reduced[i]` is the share of the model's
// probability that syllable gives to weak-vowel symbols.
export const STRESS = { st: 0.709, db: 0.607, dur: 0.661, reduced: -2.766, first: -1.144, last: 1.035, lastDur: -0.434, voicedShare: 1.317, margin: 2.0 };
export const REDUCED_SYMBOLS = ['ə', 'ɐ', 'ᵻ', 'ɚ', 'əl', 'n̩', 'ɪ', 'i'];

export function stressScores(stats, reduced, w = STRESS) {
  const n = stats.length;
  const z = (v) => {
    const ok = v.filter((x) => !Number.isNaN(x)), m = ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : 0;
    const f = v.map((x) => (Number.isNaN(x) ? m : x)), sd = Math.sqrt(f.reduce((a, b) => a + (b - m) ** 2, 0) / n) || 1;
    return f.map((x) => (x - m) / sd);
  };
  const st = z(stats.map((s) => s.st)), db = z(stats.map((s) => s.db)), dur = z(stats.map((s) => s.dur));
  const most = Math.max(1, ...stats.map((s) => s.voiced));
  return stats.map((s, i) => w.st * st[i] + w.db * db[i] + w.dur * dur[i] + w.reduced * reduced[i] + (i === 0 ? w.first : 0)
    + (i === n - 1 ? w.last + w.lastDur * dur[i] : 0) + (w.voicedShare * s.voiced) / most);
}

// match: the expected syllable scores highest. mismatch: another one beats it by the margin
// (7% of native words, 63% of misplaced stresses). Otherwise uncertain.
export function stressVerdict(scores, expected, margin = STRESS.margin) {
  let other = -1;
  scores.forEach((v, i) => { if (i !== expected && (other < 0 || v > scores[other])) other = i; });
  if (scores[expected] >= scores[other]) return { verdict: 'match', detected: expected };
  return { verdict: scores[other] - scores[expected] >= margin ? 'mismatch' : 'uncertain', detected: other };
}
