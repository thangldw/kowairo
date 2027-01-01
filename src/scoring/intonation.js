// Compares a learner's sentence with the native clip it copies, word by word.
//
// What may be concluded was checked on FLEURS (tools/intonation-bench.mjs): two natives reading the
// same sentence often move their pitch differently, so not following the model is a hint to try
// again and never a reason to rank somebody low. A voice that moves much less than nearly all
// natives is. The older shadowing score (shadow.js `shape`) cannot be used for this: it gives a
// flattened voice more points than another native speaker.

import { alignAudio } from '../dsp/align-audio.js';
import { extractContour } from '../dsp/contour.js';
import { cleanSemitones, trackSentencePitch } from '../dsp/pitch.js';
import { mean, median } from '../dsp/util.js';

const SR = 16000, STEP = 0.03;
// Pitch range (5th to 95th percentile, semitones) of natives reading one sentence: below `flat` is
// about 1 in 20 natives, from `open` on are three quarters of them.
export const RANGE = { en: { flat: 4.2, open: 5.8 }, zh: { flat: 5.2, open: 6.1 }, ja: { flat: 5.2, open: 5.9 } };
export const FOLLOW = 0.4;       // correlation with the model: natives reach it in over half of takes
export const SLOW = { ok: 1.3, bad: 1.6 };
// Pauses the model does not have. Natives reading freely often add one or two, more in Japanese.
export const PAUSES = { en: { ok: 1, bad: 3 }, zh: { ok: 1, bad: 3 }, ja: { ok: 2, bad: 5 } };
const SURE_COST = 1.12;          // above this the two recordings may not be the same words
const SHORT = 0.55;              // said in this share of the model's time: words are missing (natives: 1 in 50)
const DEV_ST = 3;                // a word this far from the model's height is worth mentioning

const pitchOf = (x) => { const track = trackSentencePitch(x, SR); return { track, st: cleanSemitones(track.f0), contour: extractContour(track) }; };
function valueAt({ track, st }, t) {
  const i = Math.round((t - (track.times[0] || 0)) / track.hopSec), v = [];
  for (let d = -4; d <= 4; d++) if (st[i + d] !== undefined && !Number.isNaN(st[i + d])) v.push(st[i + d]);
  return v.length >= 3 ? mean(v) : NaN;
}

// units: [text, start, end, dB][] in the reference's time. Returns null when either side has no
// usable voice. `user` is the learner's pitch placed on the reference's time axis: [t, semitones].
export function compareSentence(ref, units, x) {
  const a = pitchOf(ref), b = pitchOf(x), al = a.contour && b.contour && alignAudio(ref, x);
  if (!al) return null;
  const t0 = units[0][1], t1 = units.at(-1)[2], pts = [];
  for (let t = t0; t <= t1; t += STEP) pts.push([t, valueAt(a, t), valueAt(b, al.at(t))]);
  const both = pts.filter((p) => !Number.isNaN(p[1]) && !Number.isNaN(p[2]));
  if (both.length < 15) return null;
  const ma = median(both.map((p) => p[1])), mb = median(both.map((p) => p[2]));
  const ua = mean(both.map((p) => p[1])), ub = mean(both.map((p) => p[2]));
  let c = 0, va = 0, vb = 0;
  for (const [, p, q] of both) { c += (p - ua) * (q - ub); va += (p - ua) ** 2; vb += (q - ub) ** 2; }
  const tempo = b.contour.durSec / a.contour.durSec;
  return {
    range: b.contour.rangeSt, refRange: a.contour.rangeSt,
    follow: va && vb ? c / Math.sqrt(va * vb) : 0,
    tempo,
    extraPauses: Math.max(0, b.contour.pauses - a.contour.pauses),
    medianHz: b.contour.medianHz,
    sure: al.cost <= SURE_COST && tempo >= SHORT, cost: al.cost, at: al.at,
    // Per unit: how far the learner sat above (+) or below (-) the model, null where unvoiced.
    devs: units.map(([, s, e]) => { const v = both.filter(([t]) => t >= s && t < e).map(([, p, q]) => (q - mb) - (p - ma)); return v.length >= 2 ? mean(v) : null; }),
    heights: units.map(([, s, e]) => { const v = both.filter(([t]) => t >= s && t < e).map(([, p]) => p - ma); return v.length >= 2 ? mean(v) : null; }),
    user: pts.filter((p) => !Number.isNaN(p[2])).map(([t, , q]) => [t, q - mb]),
  };
}

// The one thing to change next: { key, unit }. key: good | flat | up | down | pause | slow | unsure.
export function adviseSentence(c, lang) {
  const flat = c.range < RANGE[lang].flat || c.range < 0.6 * c.refRange && c.range < RANGE[lang].open;
  if (flat) {
    // Of the model's high words, the one the learner left lowest.
    let unit = null;
    if (c.sure) c.heights.forEach((h, i) => { if (h > 1.5 && c.devs[i] < -1 && (unit === null || c.devs[i] < c.devs[unit])) unit = i; });
    return { key: 'flat', unit };
  }
  if (c.extraPauses >= PAUSES[lang].bad) return { key: 'pause', unit: null };
  if (c.tempo > SLOW.bad) return { key: 'slow', unit: null };
  if (!c.sure) return { key: 'unsure', unit: null };
  if (c.follow >= FOLLOW) return { key: 'good', unit: null };
  let unit = null;
  c.devs.forEach((d, i) => { if (d !== null && Math.abs(d) >= DEV_ST && (unit === null || Math.abs(d) > Math.abs(c.devs[unit]))) unit = i; });
  return unit === null ? { key: 'good', unit: null } : { key: c.devs[unit] < 0 ? 'up' : 'down', unit };
}

// ---- one phrase at a time ----
// Checked on 43 en, 33 zh and 24 ja pairs of natives reading the practice sentences
// (tools/phrase-bench.mjs). A phrase is short, so its range says little by itself: it is judged
// against the model's. Of natives 14/5/0% would be told they are flat (en/zh/ja), of the same
// voices flattened to 35% 66/73/91%. A wrong phrase is noticed in 93/81/67%, a right one refused
// in 29/14/11%, so nothing may depend on passing: the learner can always move on.
export const PHRASE = { cost: 1.15, ratio: 0.5, cap: 1, follow: 0.2 };
const EDGE = 0.08;

const cutAudio = (x, a, b) => x.slice(Math.max(0, Math.round(a * SR)), Math.min(x.length, Math.round(b * SR)));

// A take of the phrase `units` (times in the whole clip) against that part of the clip.
export function comparePhrase(ref, units, x) {
  const from = Math.max(0, units[0][1] - EDGE), part = cutAudio(ref, from, units.at(-1)[2] + EDGE);
  const c = compareSentence(part, units.map(([w, s, e, db]) => [w, s - from, e - from, db]), x);
  return c && { ...c, sure: c.cost <= PHRASE.cost && c.tempo >= SHORT, user: c.user.map(([t, st]) => [t + from, st]) };
}

export function advisePhrase(c, lang) {
  if (!c.sure) return { key: 'unsure', unit: null };
  if (c.range < PHRASE.ratio * c.refRange && c.range < PHRASE.cap * RANGE[lang].open) {
    let unit = null;
    c.heights.forEach((h, i) => { if (h > 1 && c.devs[i] < -1 && (unit === null || c.devs[i] < c.devs[unit])) unit = i; });
    return { key: 'flat', unit };
  }
  if (c.tempo > SLOW.bad) return { key: 'slow', unit: null };
  if (c.follow >= PHRASE.follow) return { key: 'good', unit: null };
  let unit = null;
  c.devs.forEach((d, i) => { if (d !== null && Math.abs(d) >= DEV_ST && (unit === null || Math.abs(d) > Math.abs(c.devs[unit]))) unit = i; });
  return unit === null ? { key: 'good', unit: null } : { key: c.devs[unit] < 0 ? 'up' : 'down', unit };
}

// Which phrases to drill after a take of the whole sentence, at most `max`, in speaking order:
// the ones judged weakest. When the take could not be lined up with the model, the first ones.
// parts: [first, end) unit pairs. c: compareSentence() of the take, or null.
const SEVERITY = { good: 0, unsure: 1, down: 2, up: 2, slow: 3, flat: 4 };
export function weakPhrases(ref, units, x, c, parts, lang, max = 3) {
  if (parts.length < 2) return parts;
  if (!c?.sure) return parts.slice(0, max);
  const all = parts.map(([a, b]) => {
    const own = units.slice(a, b), p = comparePhrase(ref, own, cutAudio(x, c.at(own[0][1]) - EDGE, c.at(own.at(-1)[2]) + EDGE));
    return { part: [a, b], bad: p ? SEVERITY[advisePhrase(p, lang).key] : 1, share: p ? p.range / p.refRange : 1 };
  });
  const weak = all.filter((p) => p.bad).sort((p, q) => q.bad - p.bad || p.share - q.share).slice(0, max);
  const picked = weak.length ? weak : [...all].sort((p, q) => p.share - q.share).slice(0, 1);
  return picked.map((p) => p.part).sort((p, q) => p[0] - q[0]);
}

// Stars in shadowing, 0..100: how much of the model's pitch range is there, and whether it moves
// the same way. On natives reading the same text the middle score is 87 to 100; the same voices
// with half the range get 52 to 63, with a third 36 to 44.
export function moveScore(c) {
  return Math.round(100 * Math.min(1, c.range / c.refRange / 0.9) * (0.7 + 0.3 * Math.max(0, Math.min(1, c.follow / 0.5))));
}
