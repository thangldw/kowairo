// Japanese per-sound and mora-timing scoring from the phoneme model's output. Pure functions.

import { scorePhonemes, verdict } from './align.js';
import { CALIB } from './calib.js';
import { kanaToPhonemes } from './kana.js';

const FRAME = 0.02; // seconds per model frame
// From native read speech (tools/mora-timing.py): a mora plus the special mora after it lasts a
// median 1.8 plain morae (5th percentile 1.37); a plain mora exceeds 1.8 in about 3% of cases.
export const TIMING = { heavyMin: 1.3, lightMax: 1.9 };

const KANA = /^[ぁ-ゖァ-ヺー]+$/;
export const isKana = (s) => !!s && KANA.test(s);

// The words of a sentence item as said. Sentence readings are spaced by word (a word comes with
// its particle); a word-final は or へ is the particle, said わ and え. Null for other items.
export function spokenWords(item) {
  if (!['terminal', 'focus', 'chunk'].includes(item?.kind) || !item.reading) return null;
  return item.reading.split(/[\s/]+/).filter(Boolean).map((w) => w.replace(/は$/, 'わ').replace(/へ$/, 'え'));
}

// What the learner is asked to say, in kana, or null when the item has no kana reading.
export function spokenKana(item) {
  if (item.custom?.kana) return item.custom.kana; // the learner's own sentence, read by src/g2p
  if (!item.kind) return item.kana + (item.particle || '');
  if (['terminal', 'focus', 'chunk'].includes(item.kind) && item.reading) {
    const said = spokenWords(item).join('');
    return isKana(said) ? said : null;
  }
  if (item.kind !== 'listen') return null;
  if (isKana(item.reading)) return item.reading;
  return isKana(item.text) ? item.text : null;
}

// `vocab` is the model's symbol list (index = id). Returns null when the take cannot be aligned.
// Per mora: verdict ok | wrong (another sound, `heard`) | unclear | short (a length-only mora is
// missing or too brief) | long (a plain mora held like a long one).
export function scoreJapanese(logp, frames, vocabSize, vocab, kana) {
  const idOf = new Map(vocab.map((t, i) => [t, i]));
  const calib = CALIB.ja;
  const ph = kanaToPhonemes(kana);
  if (!ph.length) return null;
  const sets = ph.map(({ p, alt }) => [...new Set([p, ...alt, ...(calib.phonemes[p]?.accept || [])])].filter((s) => idOf.has(s)).map((s) => idOf.get(s)));
  if (sets.some((s) => !s.length)) return null;
  const scored = scorePhonemes(logp, frames, vocabSize, sets);
  if (!scored) return null;
  const morae = [];
  ph.forEach((e, k) => {
    const v = verdict(scored[k], calib.phonemes[e.p]?.threshold ?? calib.defaultThreshold, calib.win);
    const mora = (morae[e.m] ||= { kana: e.kana, kind: e.kind, onset: scored[k].start * FRAME, verdict: 'ok', heard: null });
    if (v === 'wrong' && mora.verdict !== 'wrong') { mora.verdict = 'wrong'; mora.heard = vocab[scored[k].heard]; }
    else if (v === 'unclear' && mora.verdict === 'ok') mora.verdict = 'unclear';
  });
  for (const m of morae) if (m.kind !== 'normal' && m.verdict === 'unclear') m.verdict = 'short';

  // Timing: syllables are a plain mora plus the length-only morae that follow it. Compare each
  // syllable's onset-to-onset time with the median plain mora of this take.
  const syll = [];
  morae.forEach((m, i) => { if (m.kind === 'normal' || !syll.length) syll.push([i]); else syll.at(-1).push(i); });
  const span = syll.map((s, k) => (k + 1 < syll.length ? morae[syll[k + 1][0]].onset - morae[s[0]].onset : null));
  const light = span.filter((d, k) => d !== null && syll[k].length === 1).sort((a, b) => a - b);
  const ref = light.length ? light[(light.length - 1) >> 1] : null; // lower median: one held mora must not become the yardstick
  if (ref) {
    syll.forEach((s, k) => {
      if (span[k] === null) return;
      const ratio = span[k] / ref;
      for (const i of s) morae[i].ratio = ratio / s.length;
      if (s.length === 2 && ratio < TIMING.heavyMin && morae[s[1]].verdict === 'ok') morae[s[1]].verdict = 'short';
      if (s.length === 1 && light.length >= 2 && ratio > TIMING.lightMax && morae[s[0]].verdict === 'ok') morae[s[0]].verdict = 'long';
    });
  }
  return { morae, ok: morae.every((m) => m.verdict === 'ok') };
}
