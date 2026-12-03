// Kana helpers for mora-level pitch accent work.

const SMALL = 'ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ';
const SPECIAL = 'んっーンッ';
const VOWEL_ROWS = {
  a: 'あかさたなはまやらわがざだばぱゃぁ',
  i: 'いきしちにひみりぎじぢびぴぃ',
  u: 'うくすつぬふむゆるぐずづぶぷゅぅ',
  e: 'えけせてねへめれげぜでべぺぇ',
  o: 'おこそとのほもよろをごぞどぼぽょぉ',
};

export function toHiragana(s) {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

// Small kana attach to the preceding kana; ん, っ and ー count as morae of their own.
export function splitMorae(kana) {
  const out = [];
  for (const ch of kana) {
    if (SMALL.includes(ch) && out.length) out[out.length - 1] += ch;
    else out.push(ch);
  }
  return out;
}

export function isSpecialMora(m) {
  return m.length === 1 && SPECIAL.includes(m);
}

export function vowelOf(mora) {
  const last = toHiragana(mora).slice(-1);
  for (const [v, row] of Object.entries(VOWEL_ROWS)) if (row.includes(last)) return v;
  return null;
}

// True when mora i is ん/っ/ー or the second half of a long vowel. Such morae cannot carry
// the accent nucleus, and a heavy first syllable weakens the initial low.
export function isHeavyTail(morae, i) {
  if (i <= 0 || i >= morae.length) return false;
  const m = morae[i];
  if (isSpecialMora(m)) return true;
  if (!'あいうえお'.includes(toHiragana(m))) return false;
  const prev = vowelOf(morae[i - 1]), cur = vowelOf(m);
  return prev === cur || (prev === 'o' && cur === 'u') || (prev === 'e' && cur === 'i');
}
