// Kana to the phoneme symbols of the Japanese model (OpenJTalk's set). Returns one entry per
// phoneme: { p, alt } where `alt` lists other symbols that are equally right at that position.
// Without a dictionary two things cannot be known from kana alone, so both readings are accepted:
// おう / えい may be a long vowel (o o, e e) or two vowels (o u, e i); i and u may be devoiced (I, U).

const C = { か: 'k', さ: 's', た: 't', な: 'n', は: 'h', ま: 'm', ら: 'r', が: 'g', ざ: 'z', だ: 'd', ば: 'b', ぱ: 'p' };
const ROWS = { か: 'かきくけこ', さ: 'さしすせそ', た: 'たちつてと', な: 'なにぬねの', は: 'はひふへほ', ま: 'まみむめも', ら: 'らりるれろ', が: 'がぎぐげご', ざ: 'ざじずぜぞ', だ: 'だぢづでど', ば: 'ばびぶべぼ', ぱ: 'ぱぴぷぺぽ' };
const V = 'aiueo';
const MORA = { あ: ['a'], い: ['i'], う: ['u'], え: ['e'], お: ['o'], や: ['y', 'a'], ゆ: ['y', 'u'], よ: ['y', 'o'], わ: ['w', 'a'], を: ['o'], ん: ['N'], っ: ['cl'], ゔ: ['v', 'u'] };
for (const [head, row] of Object.entries(ROWS)) [...row].forEach((k, i) => { MORA[k] = [C[head], V[i]]; });
Object.assign(MORA, { し: ['sh', 'i'], ち: ['ch', 'i'], つ: ['ts', 'u'], ふ: ['f', 'u'], じ: ['j', 'i'], ぢ: ['j', 'i'], づ: ['z', 'u'] });
const PAL = { き: 'ky', ぎ: 'gy', し: 'sh', じ: 'j', ぢ: 'j', ち: 'ch', に: 'ny', ひ: 'hy', び: 'by', ぴ: 'py', み: 'my', り: 'ry' };
const SMALL_Y = { ゃ: 'a', ゅ: 'u', ょ: 'o' };
const SMALL_V = { ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };
// Loanword combinations: the consonant of the first kana with the small vowel.
const FOREIGN = { ふ: 'f', て: 't', で: 'd', う: 'w', し: 'sh', ち: 'ch', じ: 'j', つ: 'ts', と: 't', ど: 'd', ゔ: 'v' };

export const toHiragana = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

// Each phoneme also says which mora it belongs to (`m`), that mora's kana (`kana`) and its kind:
// 'long' (second half of a long vowel), 'cl' (っ), 'N' (ん) or 'normal'. The first three add
// length only, which is what learners most often drop.
export function kanaToPhonemes(text) {
  const kana = [...toHiragana(text)].filter((c) => MORA[c] || SMALL_Y[c] || SMALL_V[c] || c === 'ー');
  const out = [];
  let m = -1;
  const lastVowel = () => [...out].reverse().find((e) => V.includes(e.p.toLowerCase()))?.p.toLowerCase();
  const push = (p, alt, shown, kind = 'normal') => out.push({ p, alt, m, kana: shown, kind });
  for (let i = 0; i < kana.length; i++) {
    const c = kana[i], next = kana[i + 1];
    m++;
    if (c === 'ー') { const v = lastVowel(); if (v) push(v, [], c, 'long'); else m--; continue; }
    if (SMALL_Y[next] && PAL[c]) { push(PAL[c], [], c + next); push(SMALL_Y[next], [], c + next); i++; continue; }
    if (SMALL_V[next] && FOREIGN[c]) { push(FOREIGN[c], [], c + next); push(SMALL_V[next], [], c + next); i++; continue; }
    if (!MORA[c]) { m--; continue; }
    const prev = lastVowel(), lone = MORA[c].length === 1;
    for (const p of MORA[c]) {
      const alt = [];
      let kind = p === 'cl' ? 'cl' : p === 'N' ? 'N' : 'normal';
      if (lone && V.includes(p) && prev === p) kind = 'long';
      if (lone && p === 'u' && prev === 'o') { alt.push('o'); kind = 'long'; }
      if (lone && p === 'i' && prev === 'e') { alt.push('e'); kind = 'long'; }
      if (p === 'i') alt.push('I');
      if (p === 'u') alt.push('U');
      push(p, alt, c, kind);
    }
  }
  return out;
}
