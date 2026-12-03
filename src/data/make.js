// Constructors for the drill kinds that are shared by every language.
//
// kind 'listen'   - a sound the app cannot score yet (consonants, vowels, length). The learner
//                   records, compares with the model by ear, and rates the take themselves.
// kind 'terminal' - a sentence whose final pitch movement (rise or fall) is scored.
// kind 'focus'    - a sentence said with the emphasis on one part; `parts` and `weights` (syllables
//                   or morae per part) locate it, `focus` is the index of the emphasised part.
// kind 'chunk'    - a sentence with ` / ` where the speaker should pause; the pauses are counted.

export const listen = (text, reading, vi, extra = {}) => ({ id: `L:${text}`, kind: 'listen', text, reading, vi, ...extra });
export const ending = (text, reading, vi, expect, extra = {}) => ({ id: `T:${text}`, kind: 'terminal', text, reading, vi, expect, ...extra });

export const focus = (text, reading, vi, parts, weights, at, extra = {}) => ({ id: `F:${text}:${at}`, kind: 'focus', text, reading, vi, parts, weights, focus: at, tts: text, ...extra });
export const chunk = (text, reading, vi, extra = {}) => ({ id: `C:${text}`, kind: 'chunk', text, reading, vi, pauses: text.split(' / ').length - 1, tts: text.replace(/ \/ /g, ', '), ...extra });

// Marks consecutive items as a contrast set so each one links to the others.
export function pairs(set, ...items) {
  return items.map((it) => ({ ...it, set }));
}

export const LEVELS = [
  { id: 'foundation', title: 'Nhập môn' },
  { id: 'beginner', title: 'Cơ bản' },
  { id: 'intermediate', title: 'Trung cấp' },
  { id: 'advanced', title: 'Nâng cao' },
];
