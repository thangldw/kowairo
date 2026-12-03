// Simulated speakers for scoring tests. These deliberately do NOT reuse the scorer's
// templates: shapes, ranges and timings are defined independently so the tests check that
// audio -> pitch tracking -> alignment recovers the pattern, not that a template matches itself.

import { stToHz, synth } from './synth.js';

function piecewise(points) {
  // points: [[t, value], ...] sorted by t
  return (t) => {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      if (t <= points[i][0]) {
        const [t0, v0] = points[i - 1], [t1, v1] = points[i];
        return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
      }
    }
    return points[points.length - 1][1];
  };
}

// Builds a signal from segments: { dur, st: [[frac, st], ...], amp, gap } where `gap` is an
// unvoiced stretch (seconds) at the start of the segment, standing in for a consonant.
function render(segs, { baseHz, ...opts }) {
  const pts = [];
  const spans = [];
  let t = 0;
  for (const s of segs) {
    for (const [f, st] of s.st) pts.push([t + f * s.dur, st]);
    spans.push({ t0: t, t1: t + s.dur, gap: s.gap || 0, amp: s.amp ?? 1 });
    t += s.dur;
  }
  const stAt = piecewise(pts);
  const find = (tt) => spans.find((sp) => tt >= sp.t0 && tt < sp.t1) || spans[spans.length - 1];
  const f0 = (tt) => (tt - find(tt).t0 < find(tt).gap ? 0 : stToHz(baseHz, stAt(tt)));
  const amp = (tt) => {
    const sp = find(tt);
    const edge = Math.min(tt - sp.t0, sp.t1 - tt);
    return sp.amp * (0.75 + 0.25 * Math.min(1, edge / 0.03));
  };
  return synth(f0, amp, t, opts);
}

// Japanese: one pitch target at each mora centre, connected by straight lines, so the fall
// after the accented mora is gradual rather than a step.
export function produceJa(nMorae, accent, opts = {}) {
  const { range = 6, moraSec = 0.16, gaps = [], decline = 0.3 } = opts;
  const segs = [];
  for (let i = 0; i < nMorae; i++) {
    let high;
    if (accent === 0) high = i > 0;
    else if (accent === 1) high = i === 0;
    else high = i > 0 && i < accent;
    const st = (high ? range / 2 : -range / 2) - decline * i + (i === 0 && !high ? 0.8 : 0);
    segs.push({ dur: moraSec, st: [[0.5, st]], gap: gaps[i] ? 0.04 : 0 });
  }
  return render(segs, { baseHz: 120, ...opts });
}

const ZH_SHAPES = {
  1: () => [[0, 4.8], [1, 4.7]],
  2: () => [[0, 2.7], [0.3, 2.6], [1, 4.7]],
  3: (final) => (final ? [[0, 2.2], [0.5, 1.1], [1, 2.9]] : [[0, 2.3], [0.6, 1.1], [1, 1.2]]),
  4: () => [[0, 4.9], [0.2, 4.6], [1, 1.3]],
};
const ZH_NEUTRAL = { 1: [[0, 2.8], [1, 2.2]], 2: [[0, 3.2], [1, 2.7]], 3: [[0, 3.3], [1, 3.6]], 4: [[0, 1.5], [1, 1.1]] };

export function produceZh(tones, opts = {}) {
  // finalRaise lifts the last two syllables without changing their shape: question register.
  const { stPerLevel = 2.2, sylSec = 0.28, gap = true, finalRaise = 0 } = opts;
  const segs = tones.map((t, i) => {
    const final = i === tones.length - 1;
    const shape = t === 0 ? ZH_NEUTRAL[tones[i - 1]] : ZH_SHAPES[t](final);
    return {
      dur: t === 0 ? sylSec * 0.6 : sylSec,
      st: shape.map(([f, l]) => [f, (l - 3) * stPerLevel + (i >= tones.length - 2 ? finalRaise : 0)]),
      gap: gap && i > 0 ? 0.04 : 0,
      amp: t === 0 ? 0.6 : 1,
    };
  });
  return render(segs, { baseHz: 200, ...opts });
}

export function produceEn(nSyl, stress, opts = {}) {
  const { peak = 3.5, gap = true } = opts;
  const segs = [];
  for (let i = 0; i < nSyl; i++) {
    let seg;
    if (i < stress) seg = { dur: 0.15, st: [[0, 0.2], [1, 0.4]], amp: 0.6 };
    else if (i === stress) {
      seg = i === nSyl - 1
        ? { dur: 0.3, st: [[0, peak - 1], [0.35, peak], [1, -3]], amp: 1 }
        : { dur: 0.25, st: [[0, peak - 1], [0.6, peak], [1, peak - 0.8]], amp: 1 };
    } else seg = { dur: 0.14, st: [[0, -1.5], [1, -3.2]], amp: 0.45 };
    segs.push({ ...seg, gap: gap && i > 0 ? 0.03 : 0 });
  }
  return render(segs, { baseHz: 130, ...opts });
}

// A sentence-like contour: gentle declination, then a final movement of `endSt` semitones.
export function sentence(endSt, opts = {}) {
  const { dur = 1.4, baseHz = 150, tailSec = 0.25 } = opts;
  const f0 = (t) => {
    const body = 1.5 * Math.sin(t * 9) - 1.5 * (t / dur);
    const tail = t > dur - tailSec ? (endSt * (t - (dur - tailSec))) / tailSec : 0;
    return stToHz(baseHz, body + tail);
  };
  return synth(f0, () => 1, dur, opts);
}

// Three phrases separated by pauses; phrase 2 contains an internal pause.
export function passage(opts = {}) {
  const { stretch = 1, range = 1, baseHz = 140, seed = 1 } = opts;
  const shape = (t) => range * (3 * Math.sin(t * 5 / stretch) + 2 * Math.sin(t * 13 / stretch));
  const f0 = (t) => {
    const u = t / stretch;
    if ((u > 1.2 && u < 1.9) || (u > 2.5 && u < 2.8) || (u > 3.6 && u < 4.3)) return -1;
    return stToHz(baseHz, shape(t));
  };
  const amp = (t) => (f0(t) < 0 ? 0 : 1);
  return synth((t) => Math.max(0, f0(t)), amp, (opts.onlyFirst ? 1.2 : 5.5) * stretch, { ...opts, seed });
}

