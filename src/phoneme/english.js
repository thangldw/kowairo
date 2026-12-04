// English per-sound scoring: one verdict per expected phoneme of the item.

import { scorePhonemes, verdict } from './align.js';
import { CALIB } from './calib.js';
import { EN_PHONES } from './en-phones.js';
import { REDUCED_SYMBOLS, stressScores, stressVerdict, unitStats } from './prosody.js';

const WEAK = new Set(['ə', 'ɐ', 'ᵻ']);

export const spokenPhones = (item) => item.custom?.phones || EN_PHONES[item.id]?.split(' ') || null;

export function scoreEnglish(logp, frames, vocabSize, vocab, phones) {
  const idOf = new Map(vocab.map((t, i) => [t, i])), calib = CALIB.en;
  const sets = phones.map((p) => [...new Set([p, ...(calib.phonemes[p]?.accept || [])])].filter((s) => idOf.has(s)).map((s) => idOf.get(s)));
  if (sets.some((s) => !s.length)) return null;
  const r = scorePhonemes(logp, frames, vocabSize, sets);
  if (!r) return null;
  const sounds = phones.map((p, k) => {
    let v = verdict(r[k], calib.phonemes[p]?.threshold ?? calib.defaultThreshold, calib.win);
    // Native speakers routinely drop a weak vowel ("fam'ly"), so a faint one is not an error.
    if (v === 'unclear' && WEAK.has(p)) v = 'ok';
    return { shown: p, verdict: v, heard: v === 'wrong' ? vocab[r[k].heard] : null };
  });
  return { sounds, ok: sounds.every((s) => s.verdict === 'ok') };
}

const VOWEL = /[aeiouæɑɒɔəɚɛɜɪʊʌᵻɐ]/;
const FRAME = 0.02;

// Word stress from the model's alignment and the pitch track of the same take. Returns null when
// the expected phonemes do not have one vowel per syllable of the item (then stress cannot be
// placed), or the take cannot be aligned.
export function scoreStress(logp, frames, vocabSize, vocab, phones, track, item) {
  const idOf = new Map(vocab.map((t, i) => [t, i]));
  const nuclei = phones.map((p, k) => (VOWEL.test(p) ? k : -1)).filter((k) => k >= 0);
  if (nuclei.length !== item.syllables.length || nuclei.length < 2 || !phones.every((p) => idOf.has(p))) return null;
  const r = scorePhonemes(logp, frames, vocabSize, phones.map((p) => [idOf.get(p)]));
  if (!r) return null;
  const weak = REDUCED_SYMBOLS.filter((s) => idOf.has(s)).map((s) => idOf.get(s));
  const reduced = nuclei.map((k) => {
    const a = r[k].start, b = k + 1 < r.length ? Math.max(r[k + 1].start, a + 1) : Math.min(frames, a + 6);
    let sum = 0, total = 0;
    for (let t = a; t < b; t++) {
      for (const id of weak) sum += Math.exp(logp[t * vocabSize + id]);
      total += 1 - Math.exp(logp[t * vocabSize]);
    }
    return total > 0.05 ? sum / total : 0;
  });
  const scores = stressScores(unitStats(track, nuclei.map((k) => r[k].start * FRAME)), reduced);
  return { ...stressVerdict(scores, item.stress), scores };
}
