import { EN } from './en.js';
import { JA } from './ja.js';
import { LEVELS } from './make.js';
import { MOUTH_OF } from './mouth-map.js';
import { SENTENCE_UNITS } from './sentences.js';
import { ZH } from './zh.js';

export const LESSONS = { ja: JA, zh: ZH, en: EN };
export const LANGS = ['ja', 'zh', 'en'];
export { LEVELS };

for (const [lang, units] of Object.entries(SENTENCE_UNITS)) LESSONS[lang].levels.find((l) => l.id === 'advanced').units.push(...units);

// Flat list of units per language; unit ids are unique within a language.
for (const lesson of Object.values(LESSONS)) lesson.groups = lesson.levels.flatMap((l) => l.units);

// Attach the mouth diagram key to the sound drills that have one.
for (const [lang, map] of Object.entries(MOUTH_OF)) {
  for (const g of LESSONS[lang].groups) for (const it of g.items) if (map[it.id]) it.mouth = map[it.id];
}

export const kindOf = (item) => item.kind || 'prosody';
