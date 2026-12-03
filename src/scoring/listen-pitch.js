// Sound drills (consonants, vowels, mora length) are self-rated, but most of their words also
// have a known pitch pattern. This turns such an item into the shape the prosody scorer
// understands, so the model melody can be drawn, hummed and compared.

import { splitMorae } from '../lang/kana.js';

export function pitchItem(lang, item) {
  if (item.kind !== 'listen') return null;
  if (lang === 'ja' && item.accent !== undefined) {
    // Said without a particle, a drop after the last mora cannot be heard: it sounds like no drop.
    const n = splitMorae(item.reading).length;
    return { k: item.text, kana: item.reading, accent: item.accent === n ? 0 : item.accent, shownAccent: item.accent };
  }
  if (lang === 'zh' && item.tones) return { hanzi: item.text.replace(/[^\p{Script=Han}]/gu, ''), py: item.py, tones: item.tones };
  if (lang === 'en' && item.syllables) return { word: item.text, syllables: item.syllables, stress: item.stress };
  return null;
}

// Classifying is only meaningful (and affordable) when there are a few patterns to tell apart.
export function canClassify(lang, model) {
  if (lang === 'zh') return model.tones.filter((t) => t).length <= 3;
  if (lang === 'en') return model.syllables.length >= 2;
  return true;
}
