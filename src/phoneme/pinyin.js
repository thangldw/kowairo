// Pinyin with tone numbers ("zhong1 guo2", ü typed as v or ü) to the symbols of the Mandarin
// model: an optional initial, and a final that carries the tone. Syllables starting with y and
// "er" are single symbols in that model.

const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'w'];

export function parsePinyin(text) {
  return text.toLowerCase().replace(/ü/g, 'v').split(/[^a-z1-5v]+/).filter(Boolean).map((raw) => {
    const m = raw.match(/^([a-z]+)([1-5])?$/);
    if (!m) return { raw, error: true };
    const s = m[1].replace(/v/g, 'u:'), tone = Number(m[2] || 5);
    if (s.startsWith('y') || s === 'er') return { raw, initial: null, final: s, tone };
    const initial = INITIALS.find((i) => s.startsWith(i) && s.length > i.length) || null;
    return { raw, initial, final: initial ? s.slice(initial.length) : s, tone };
  });
}

// Third tone before another third tone is said as a second tone; both are right there.
export function acceptedTones(syllables, k) {
  const t = syllables[k].tone;
  return t === 3 && syllables[k + 1]?.tone === 3 ? [3, 2] : [t];
}

const MARKED = { ā: 'a1', á: 'a2', ǎ: 'a3', à: 'a4', ē: 'e1', é: 'e2', ě: 'e3', è: 'e4', ī: 'i1', í: 'i2', ǐ: 'i3', ì: 'i4', ō: 'o1', ó: 'o2', ǒ: 'o3', ò: 'o4', ū: 'u1', ú: 'u2', ǔ: 'u3', ù: 'u4', ǖ: 'v1', ǘ: 'v2', ǚ: 'v3', ǜ: 'v4', ü: 'v' };

// One syllable written with a tone mark ("zhōng", "nǚ", "de") to the numbered form ("zhong1").
export function markedToNumbered(syllable) {
  let tone = 5, base = '';
  for (const ch of syllable.toLowerCase()) {
    const m = MARKED[ch];
    if (m) { base += m[0]; if (m[1]) tone = Number(m[1]); } else if (/[a-z]/.test(ch)) base += ch;
  }
  return base ? `${base}${tone}` : null;
}

// Splits running pinyin ("wǒmen jīntiān kāihuì") into syllables. Follows the spelling rule that a
// consonant before a vowel starts a new syllable, so "míngtiān" is ming-tian and "fānàn" fa-nan.
const VOWEL = 'aeiouvāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü';
const SYLLABLE = new RegExp(`(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?[${VOWEL}]+(?:ng(?![${VOWEL}])|n(?![${VOWEL}])|r(?![${VOWEL}]))?`, 'g');
export function splitPinyin(text) {
  return text.toLowerCase().split(new RegExp(`[^a-z${VOWEL}]+`)).flatMap((word) => word.match(SYLLABLE) || []);
}
