// Constructors for the practice labs (src/ui/lab-screen.js). A lab is a set of small groups, each
// with a rule in plain words and example words; the exercises are drawn from them (src/lab.js).
//
// Two labs per language:
//   sound - one written form, several pronunciations. The part in question is marked in [brackets].
//   beat  - the word's prosody: English stress, Japanese pitch accent, Mandarin spoken tones.
//           Its words are ordinary prosody items (src/scoring/langs.js), so they can be spoken and scored.

const cut = (marked) => {
  const a = marked.indexOf('['), b = marked.indexOf(']');
  return { show: marked.replace(/[[\]]/g, ''), from: a, to: b - 1 };
};

// 'c[a]ke|cái bánh' (English) or 'さ[ん]ぽ|散歩|đi dạo' (other languages: marked form | other form | gloss).
const soundWord = (src) => {
  const f = src.split('|');
  return { ...cut(f[0]), other: f.length > 2 ? f[1] : null, vi: f[f.length - 1] };
};

// readings: [label, how to say it, [words], mouth diagram key?]
// `hide`: the other form gives the answer away (a kanji's kana), so it is shown after answering.
export const soundGroup = (id, sec, title, rules, readings, extra = {}) => ({
  id, sec, title, rules, ...extra,
  readings: readings.map(([label, how, words, mouth]) => ({ label, how, mouth, words: words.map(soundWord) })),
});

export const beatGroup = (id, sec, title, rules, items, extra = {}) => ({ id, sec, title, rules, items, ...extra });

// "pho.'tog.ra.phy|nhiếp ảnh": the syllable after ' carries the stress.
export function stressWord(src, extra = {}) {
  const [marked, vi] = src.split('|');
  const parts = marked.split('.'), stress = parts.findIndex((p) => p.startsWith("'"));
  const syllables = parts.map((p) => p.replace("'", ''));
  const word = syllables.join('');
  return { id: `W:${word}${stress}`, word, syllables, stress, vi, ...extra };
}
