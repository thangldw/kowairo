// Turns the voice check's raw results into the voice profile: a level per aspect and the one to
// work on first. Levels: 0 not measured, 1 needs work, 2 on the way, 3 good.

import { mean } from '../dsp/util.js';
import { FOLLOW, PAUSES, RANGE, SLOW } from './intonation.js';

export const AXES = ['intonation', 'rhythm', 'word', 'sounds', 'ear']; // also the order that breaks ties
const MIN_RESULTS = 2;

export function ratioLevel(right, n) {
  if (!(n >= MIN_RESULTS)) return 0;
  return right / n < 0.5 ? 1 : right / n < 0.8 ? 2 : 3;
}

export function intonationLevel(cs, lang) {
  if (cs.length < MIN_RESULTS) return 0;
  const range = mean(cs.map((c) => c.range));
  if (range < RANGE[lang].flat) return 1;
  return range >= RANGE[lang].open && mean(cs.map((c) => c.follow)) >= FOLLOW ? 3 : 2;
}

export function rhythmLevel(cs, lang) {
  if (cs.length < MIN_RESULTS) return 0;
  const tempo = mean(cs.map((c) => c.tempo)), extra = mean(cs.map((c) => c.extraPauses));
  if (tempo > SLOW.bad || extra >= PAUSES[lang].bad) return 1;
  return tempo <= SLOW.ok && extra <= PAUSES[lang].ok ? 3 : 2;
}

// results: { ears: boolean[], clips: compareSentence()[], words: ('match'|'mismatch'|'uncertain')[],
//            sounds: { ok, n } | null }
export function buildLevels(results, lang) {
  const clips = results.clips || [], words = (results.words || []).filter((v) => v !== 'uncertain'), ears = results.ears || [];
  return {
    intonation: intonationLevel(clips, lang),
    rhythm: rhythmLevel(clips, lang),
    word: ratioLevel(words.filter((v) => v === 'match').length, words.length),
    sounds: results.sounds ? ratioLevel(results.sounds.ok, results.sounds.n) : 0,
    ear: ratioLevel(ears.filter(Boolean).length, ears.length),
  };
}

// The lowest measured aspect, ties in AXES order. Null when nothing was measured or all is good.
export function firstFix(levels) {
  let first = null;
  for (const a of AXES) if (levels[a] && levels[a] < 3 && (first === null || levels[a] < levels[first])) first = a;
  return first;
}
