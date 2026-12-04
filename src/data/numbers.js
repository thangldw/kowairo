// Numbers, prices, times and dates as drills: generated fresh each day, read out by rule, and
// scored sound by sound like any other item. The rules include the irregular readings
// (Japanese さんびゃく, ろっぴゃく, はっせん, よじ, くじ, じゅっぷん, ついたち … はつか; Mandarin 两 for two
// before 千/百/点, 零 for a skipped place, 半 for half past).
// Mandarin: 一 changes tone before 百, 千, 万, 块 and 点, which the scorer cannot accept as either,
// so values that would put 一 there are not generated.

// ---------- Japanese ----------
const JA_D = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
const JA_100 = ['', 'ひゃく', 'にひゃく', 'さんびゃく', 'よんひゃく', 'ごひゃく', 'ろっぴゃく', 'ななひゃく', 'はっぴゃく', 'きゅうひゃく'];
const JA_1000 = ['', 'せん', 'にせん', 'さんぜん', 'よんせん', 'ごせん', 'ろくせん', 'ななせん', 'はっせん', 'きゅうせん'];
function jaUnder10000(n) {
  const t = Math.floor(n / 10) % 10;
  return JA_1000[Math.floor(n / 1000)] + JA_100[Math.floor(n / 100) % 10] + (t ? (t > 1 ? JA_D[t] : '') + 'じゅう' : '') + JA_D[n % 10];
}
export function jaNumber(n) { // 1 .. 99,999
  const man = Math.floor(n / 10000);
  return (man ? JA_D[man] + 'まん' : '') + jaUnder10000(n % 10000);
}
const JA_HOUR = ['', 'いちじ', 'にじ', 'さんじ', 'よじ', 'ごじ', 'ろくじ', 'しちじ', 'はちじ', 'くじ', 'じゅうじ', 'じゅういちじ', 'じゅうにじ'];
const JA_MIN = { 5: 'ごふん', 10: 'じゅっぷん', 15: 'じゅうごふん', 20: 'にじゅっぷん', 25: 'にじゅうごふん', 30: 'さんじゅっぷん', 35: 'さんじゅうごふん', 40: 'よんじゅっぷん', 45: 'よんじゅうごふん', 50: 'ごじゅっぷん', 55: 'ごじゅうごふん' };
const JA_MONTH = ['', 'いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ', 'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ'];
const JA_DAY = ['', 'ついたち', 'ふつか', 'みっか', 'よっか', 'いつか', 'むいか', 'なのか', 'ようか', 'ここのか', 'とおか', 'じゅういちにち', 'じゅうににち', 'じゅうさんにち', 'じゅうよっか', 'じゅうごにち', 'じゅうろくにち', 'じゅうしちにち', 'じゅうはちにち', 'じゅうくにち', 'はつか', 'にじゅういちにち', 'にじゅうににち', 'にじゅうさんにち', 'にじゅうよっか', 'にじゅうごにち', 'にじゅうろくにち', 'にじゅうしちにち', 'にじゅうはちにち', 'にじゅうくにち', 'さんじゅうにち', 'さんじゅういちにち'];
export const jaTime = (h, m, pm) => (pm ? 'ごご' : 'ごぜん') + JA_HOUR[h] + (m ? JA_MIN[m] : '');
export const jaDate = (mo, d) => JA_MONTH[mo] + JA_DAY[d];

// ---------- Mandarin ----------
const ZH_D = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const ZH_PY = { 零: 'ling2', 一: 'yi1', 二: 'er4', 两: 'liang3', 三: 'san1', 四: 'si4', 五: 'wu3', 六: 'liu4', 七: 'qi1', 八: 'ba1', 九: 'jiu3', 十: 'shi2', 百: 'bai3', 千: 'qian1', 万: 'wan4', 块: 'kuai4', 点: 'dian3', 分: 'fen1', 半: 'ban4', 月: 'yue4', 号: 'hao4', 上: 'shang4', 下: 'xia4', 午: 'wu3' };
export function zhNumber(n) { // 1 .. 9,999
  const q = Math.floor(n / 1000), b = Math.floor(n / 100) % 10, s = Math.floor(n / 10) % 10, g = n % 10;
  let out = '';
  if (q) out += (q === 2 ? '两' : ZH_D[q]) + '千';
  if (b) out += (b === 2 && q === 0 ? '两' : ZH_D[b]) + '百'; else if (q && (s || g)) out += '零';
  if (s) out += (s === 1 && !q && !b ? '' : ZH_D[s]) + '十'; else if (b && g) out += '零';
  if (g) out += ZH_D[g];
  return out;
}
export const zhTime = (h, m, pm) => (pm ? '下午' : '上午') + (h === 2 ? '两' : zhNumber(h)) + '点' + (m === 30 ? '半' : m ? (m < 10 ? '零' : '') + zhNumber(m) + '分' : '');
export const zhDate = (mo, d) => zhNumber(mo) + '月' + zhNumber(d) + '号';
export const zhPinyin = (hanzi) => [...hanzi].map((c) => ZH_PY[c]);
const zhSafe = (hanzi) => !/一[百千万块点]/.test(hanzi); // see the note on 一 above

// ---------- English ----------
const EN_1 = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_10 = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const EN_ORD = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth', 11: 'eleventh', 12: 'twelfth', 13: 'thirteenth', 14: 'fourteenth', 15: 'fifteenth', 16: 'sixteenth', 17: 'seventeenth', 18: 'eighteenth', 19: 'nineteenth', 20: 'twentieth', 30: 'thirtieth' };
const EN_MONTH = ['', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const under100 = (n) => (n < 20 ? [EN_1[n]] : [EN_10[Math.floor(n / 10)], ...(n % 10 ? [EN_1[n % 10]] : [])]);
export function enNumber(n) { // 1 .. 9,999, as words
  const out = [], th = Math.floor(n / 1000), h = Math.floor(n / 100) % 10, r = n % 100;
  if (th) out.push(EN_1[th], 'thousand');
  if (h) out.push(EN_1[h], 'hundred');
  if (r) out.push(...under100(r)); // American style: no "and" after hundred
  return out;
}
export const enOrdinal = (d) => (EN_ORD[d] ? [EN_ORD[d]] : [EN_10[Math.floor(d / 10)], EN_ORD[d % 10]]);
export const enTime = (h, m, pm) => [EN_1[h], ...(m === 0 ? ["o'clock"] : m < 10 ? ['oh', EN_1[m]] : under100(m)), 'in', 'the', pm ? 'afternoon' : 'morning'];
export const enDate = (mo, d) => [EN_MONTH[mo], ...enOrdinal(d)];
export const enPrice = (dollars, cents) => [...enNumber(dollars), dollars === 1 ? 'dollar' : 'dollars', ...(cents ? ['and', ...under100(cents), 'cents'] : [])];
// Number words in the phoneme model's symbols (from data/en-lexicon.txt).
export const EN_WORD_PHONES = {
 "zero": "z iə ɹ oʊ",
 "oh": "oʊ",
 "one": "w ʌ n",
 "two": "t uː",
 "three": "θ ɹ iː",
 "four": "f ɔːɹ",
 "five": "f aɪ v",
 "six": "s ɪ k s",
 "seven": "s ɛ v ə n",
 "eight": "eɪ t",
 "nine": "n aɪ n",
 "ten": "t ɛ n",
 "eleven": "ᵻ l ɛ v ə n",
 "twelve": "t w ɛ l v",
 "thirteen": "θ ɜː t iː n",
 "fourteen": "f ɔːɹ t iː n",
 "fifteen": "f ɪ f t iː n",
 "sixteen": "s ɪ k s t iː n",
 "seventeen": "s ɛ v ə n t iː n",
 "eighteen": "eɪ t iː n",
 "nineteen": "n aɪ n t iː n",
 "twenty": "t w ɛ n t i",
 "thirty": "θ ɜː ɾ i",
 "forty": "f ɔːɹ ɾ i",
 "fifty": "f ɪ f t i",
 "sixty": "s ɪ k s t i",
 "seventy": "s ɛ v ə n t i",
 "eighty": "eɪ ɾ i",
 "ninety": "n aɪ n t i",
 "hundred": "h ʌ n d ɹ ɪ d",
 "thousand": "θ aʊ z ə n d",
 "and": "æ n d",
 "dollars": "d ɑː l ɚ z",
 "dollar": "d ɑː l ɚ",
 "cents": "s ɛ n t s",
 "o'clock": "ə k l ɑː k",
 "january": "dʒ æ n j uː ɛ ɹ i",
 "february": "f ɛ b ɹ uː ɛ ɹ i",
 "march": "m ɑːɹ tʃ",
 "april": "eɪ p ɹ əl",
 "may": "m eɪ",
 "june": "dʒ uː n",
 "july": "dʒ uː l aɪ",
 "august": "ɔː ɡ ə s t",
 "september": "s ɛ p t ɛ m b ɚ",
 "october": "ɑː k t oʊ b ɚ",
 "november": "n oʊ v ɛ m b ɚ",
 "december": "d ᵻ s ɛ m b ɚ",
 "first": "f ɜː s t",
 "second": "s ɛ k ə n d",
 "third": "θ ɜː d",
 "fourth": "f ɔːɹ θ",
 "fifth": "f ɪ f θ",
 "sixth": "s ɪ k s θ",
 "seventh": "s ɛ v ə n θ",
 "eighth": "eɪ t θ",
 "ninth": "n aɪ n θ",
 "tenth": "t ɛ n θ",
 "eleventh": "ᵻ l ɛ v ə n θ",
 "twelfth": "t w ɛ l f θ",
 "thirteenth": "θ ɜː t iː n θ",
 "fourteenth": "f ɔːɹ t iː n θ",
 "fifteenth": "f ɪ f t iː n θ",
 "sixteenth": "s ɪ k s t iː n θ",
 "seventeenth": "s ɛ v ə n t iː n θ",
 "eighteenth": "eɪ t iː n θ",
 "nineteenth": "n aɪ n t iː n θ",
 "twentieth": "t w ɛ n t iə θ",
 "thirtieth": "θ ɜː ɾ iə θ",
 "in": "ɪ n",
 "the": "ð ə",
 "morning": "m ɔːɹ n ɪ ŋ",
 "afternoon": "æ f t ɚ n uː n",
 "evening": "iː v n ɪ ŋ",
 "at": "æ t",
 "a": "eɪ",
 "quarter": "k w ɔːɹ ɾ ɚ",
 "past": "p æ s t",
 "half": "h æ f",
 "to": "t uː"
};
export const enPhones = (words) => words.flatMap((w) => EN_WORD_PHONES[w].split(' '));

// ---------- the day's drill ----------
function rng(seed) { // deterministic per day, so a reload shows the same set
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const pad2 = (n) => String(n).padStart(2, '0');
// tts: what the device voice should read, where the digits alone would be read differently from the target.
const item = (lang, show, say, vi, custom) => ({ id: `N:${show}`, kind: 'listen', text: show, reading: say, vi, custom, generated: true, ...(lang === 'ja' ? {} : { tts: say }) });

// Twelve items: three each of plain numbers, prices, times and dates.
export function numberItems(lang, seed) {
  const r = rng(`${lang}${seed}`), int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const out = [], seen = new Set();
  const add = (it) => { if (it && !seen.has(it.id)) { seen.add(it.id); out.push(it); return true; } return false; };
  const make = (kind) => {
    const mo = int(1, 12), d = int(1, 28), h = int(1, 12), m = int(0, 11) * 5, pm = r() < 0.5;
    if (lang === 'ja') {
      if (kind === 'n') { const n = int(11, 99999); return item(lang, n.toLocaleString('en'), jaNumber(n), 'số', { kana: jaNumber(n) }); }
      if (kind === 'p') { const n = int(10, 9999) * 10; return item(lang, `${n.toLocaleString('en')}円`, `${jaNumber(n)}えん`, 'giá tiền', { kana: `${jaNumber(n)}えん` }); }
      if (kind === 't') return item(lang, `${pm ? '午後' : '午前'}${h}時${m ? `${m}分` : ''}`, jaTime(h, m, pm), 'giờ', { kana: jaTime(h, m, pm) });
      return item(lang, `${mo}月${d}日`, jaDate(mo, d), 'ngày tháng', { kana: jaDate(mo, d) });
    }
    if (lang === 'zh') {
      let han, show, vi;
      if (kind === 'n') { const n = int(11, 9999); han = zhNumber(n); show = n.toLocaleString('en'); vi = 'số'; }
      else if (kind === 'p') { const n = int(2, 999) * 10; han = `${zhNumber(n)}块`; show = `${n.toLocaleString('en')}块`; vi = 'giá tiền'; }
      else if (kind === 't') { han = zhTime(h, m, pm); show = `${pm ? '下午' : '上午'}${h}:${pad2(m)}`; vi = 'giờ'; }
      else { han = zhDate(mo, d); show = `${mo}月${d}日`; vi = 'ngày tháng'; }
      return zhSafe(han) ? item(lang, show, han, vi, { pinyin: zhPinyin(han) }) : null;
    }
    let words, show, vi;
    if (kind === 'n') { const n = int(11, 9999); words = enNumber(n); show = n.toLocaleString('en'); vi = 'số'; }
    else if (kind === 'p') { const dol = int(1, 999), c = int(0, 19) * 5; words = enPrice(dol, c); show = `$${dol.toLocaleString('en')}${c ? `.${pad2(c)}` : ''}`; vi = 'giá tiền'; }
    else if (kind === 't') { words = enTime(h, m, pm); show = `${h}:${pad2(m)} ${pm ? 'PM' : 'AM'}`; vi = 'giờ'; }
    else { words = enDate(mo, d); show = `${EN_MONTH[mo][0].toUpperCase()}${EN_MONTH[mo].slice(1)} ${d}`; vi = 'ngày tháng'; }
    return item(lang, show, words.join(' '), vi, { phones: enPhones(words) });
  };
  for (const kind of ['n', 'p', 't', 'd']) { let tries = 0, got = 0; while (got < 3 && tries++ < 60) if (add(make(kind))) got++; }
  return out;
}
