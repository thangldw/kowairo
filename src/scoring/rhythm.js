// English rhythm from where the phoneme model hears vowels. Stress-timed English varies the gap
// between syllables far more than syllable- or mora-timed speech (Vietnamese, Japanese, Mandarin).
// On native read speech (FLEURS, tools/rhythm-bench.py) the nPVI of vowel-onset gaps, from greedy
// decoding with no transcript, is 28.5-46.9 for English (10th-90th percentile) against a median of
// 27-28 for Japanese and Mandarin; AUC 0.84. Below EVEN, 9% of English natives and 51% of the
// syllable-timed speech fall.

export const EN_RHYTHM = { native: [28.5, 46.9], even: 28 };
const EN_VOWEL = /^[aeiouɪʊʌɛæɒɑɔəɜɐᵻɚɝ]/;
const FRAME_SEC = 0.02;

// Times (s) at which a new vowel symbol starts in the greedy decoding.
export function vowelOnsets(logp, frames, vocabSize, vocab, isVowel = (t) => EN_VOWEL.test(t)) {
  const out = [];
  let prev = -1;
  for (let t = 0; t < frames; t++) {
    let best = 0;
    for (let v = 1; v < vocabSize; v++) if (logp[t * vocabSize + v] > logp[t * vocabSize + best]) best = v;
    if (best !== prev && best !== 0 && isVowel(vocab[best] || '')) out.push(t * FRAME_SEC);
    prev = best;
  }
  return out;
}

// Normalised pairwise variability of successive gaps; gaps across a pause are skipped.
export function nPVI(times, maxGap = 0.45) {
  let sum = 0, n = 0;
  for (let i = 2; i < times.length; i++) {
    const a = times[i - 1] - times[i - 2], b = times[i] - times[i - 1];
    if (a > maxGap || b > maxGap) continue;
    sum += Math.abs(b - a) / ((a + b) / 2); n++;
  }
  return n >= 8 ? (100 * sum) / n : null;
}
