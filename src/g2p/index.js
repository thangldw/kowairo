// From free text to what should be heard, with nothing leaving the device:
//   ja: kana as pronounced (kuromoji with the IPA dictionary: particle は comes out as ワ, long vowels as ー)
//   zh: pinyin with tone numbers, one syllable per character (pinyin-pro)
//   en: the phoneme model's own symbols, from a 124k-word lexicon made with espeak-ng (data/en-lexicon.txt)
// Libraries and data load on first use: from vendor/ on the web, from the app's own copy on the desktop (?g2p=).

const params = new URLSearchParams(globalThis.location?.search || '');
const LOCAL = params.get('g2p');
const VENDOR = new URL('../../vendor/', import.meta.url).href;
const KURO = LOCAL ? `${LOCAL}kuromoji/` : `${VENDOR}kuromoji@0.1.2/`;
const PINYIN = LOCAL ? `${LOCAL}pinyin-pro/` : `${VENDOR}pinyin-pro@3.29.5/`;

const once = (fn) => { let p = null; return () => (p ||= fn().catch((e) => { p = null; throw e; })); };

const loadKuromoji = once(async () => {
  if (!globalThis.kuromoji) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `${KURO}build/kuromoji.js`; s.onload = resolve; s.onerror = () => reject(new Error('Không tải được bộ đọc tiếng Nhật.'));
      document.head.append(s);
    });
  }
  // kuromoji joins the dictionary path like a file path, which turns "https://" into "https:/".
  // Its requests are put right while the dictionary loads.
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) { return open.call(this, method, String(url).replace(/^(https?:)\/(?!\/)/, '$1//'), ...rest); };
  try {
    return await new Promise((resolve, reject) => globalThis.kuromoji.builder({ dicPath: `${KURO}dict/` }).build((err, t) => (err ? reject(err) : resolve(t))));
  } finally { XMLHttpRequest.prototype.open = open; }
});
const loadPinyin = once(async () => (await import(/* @vite-ignore */ `${PINYIN}dist/index.mjs`)).pinyin);
const loadLexicon = once(async () => {
  const r = await fetch('data/en-lexicon.txt');
  if (!r.ok) throw new Error('Không tải được từ điển phiên âm tiếng Anh.');
  return parseLexicon(await r.text());
});

export function parseLexicon(text) {
  const map = new Map();
  for (const line of text.split('\n')) { const t = line.indexOf('\t'); if (t > 0) map.set(line.slice(0, t), line.slice(t + 1)); }
  return map;
}

const KANA = /^[ぁ-ゖァ-ヺー]+$/;
// tokens: kuromoji tokens. Returns { kana, skipped } (skipped: surface forms with no reading, e.g. Latin words).
export function kanaFromTokens(tokens) {
  let kana = ''; const skipped = [];
  for (const t of tokens) {
    if (t.pos === '記号' || !t.surface_form.trim()) continue;
    const p = t.pronunciation && t.pronunciation !== '*' ? t.pronunciation : KANA.test(t.surface_form) ? t.surface_form : null;
    if (p && KANA.test(p)) kana += p.replace(/ヲ/g, 'オ'); else skipped.push(t.surface_form);
  }
  return { kana, skipped };
}

// words: text; lexicon: Map. Returns { phones, skipped }. Tries the word, then without 's / s / ed / ing.
export function phonesFromText(text, lexicon) {
  const phones = [], skipped = [];
  for (const raw of text.toLowerCase().replace(/[’`]/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) || []) {
    const hit = lexicon.get(raw) || lexicon.get(raw.replace(/'s$/, ''));
    if (hit) phones.push(...hit.split(' ')); else skipped.push(raw);
  }
  return { phones, skipped };
}

// pinyin-pro output ("ni3", "de0", "lv4") -> the app's numbered syllables (neutral tone is 5).
export const numberedFromPinyin = (arr) => arr.filter((s) => /^[a-z]+[0-4]$/.test(s)).map((s) => s.replace(/0$/, '5'));

// 地 after an adverb (慢慢地走, 更好地欣赏) is the particle "de"; pinyin-pro always reads it "dì". It is the
// particle when the word splitter leaves it alone behind a word of two or more characters with more
// to follow, or keeps it at the end of a doubled or 不 adverb. Left as "dì": 土地, 当地, 一块地, 扫地.
// Returns the positions among the Chinese characters of the text. None without Intl.Segmenter.
const HAN = /\p{Script=Han}/u;
export function particleDi(text) {
  const out = [];
  if (!text.includes('地') || !globalThis.Intl?.Segmenter) return out;
  const words = [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)].map((w) => w.segment);
  let at = 0;
  words.forEach((w, i) => {
    const han = [...w].filter((c) => HAN.test(c)).length, before = words[i - 1] || '', follows = HAN.test((words[i + 1] || '')[0] || '');
    const alone = w === '地' && [...before].length >= 2 && HAN.test(before) && !/[块片个处亩寸]$/u.test(before);
    if (follows && (alone || /^(?:(.)\1|不.)地$/u.test(w))) out.push(at + han - 1);
    at += han;
  });
  return out;
}

// Returns { target, shown, skipped } or null when nothing readable was found.
//   target: kana string (ja) | numbered pinyin syllables (zh) | phoneme symbols (en)
//   yi (zh): positions of 一 with a changed tone, where its own first tone is accepted too
//   shown: the reading to display; skipped: words left out of scoring.
export async function readingOf(lang, text) {
  if (lang === 'ja') {
    const { kana, skipped } = kanaFromTokens((await loadKuromoji()).tokenize(text));
    return kana ? { target: kana, shown: kana, skipped } : null;
  }
  if (lang === 'zh') {
    const pinyin = await loadPinyin();
    // Tones as spoken: 一 and 不 change with the syllable after them (yì bān, bú duàn). Two third
    // tones in a row stay as written; the scoring accepts both (acceptedTones).
    const read = (opts) => pinyin(text, { type: 'array', nonZh: 'removed', toneSandhi: true, ...opts });
    const numbered = read({ toneType: 'num', v: true }), marked = read({});
    for (const i of particleDi(text)) if (numbered[i] === 'di4') { numbered[i] = 'de0'; marked[i] = 'de'; }
    const target = numberedFromPinyin(numbered);
    // Native speakers reading with care often keep 一 on its first tone, so that is right as well.
    const chars = [...text].filter((c) => HAN.test(c));
    const yi = chars.length === target.length ? chars.flatMap((c, i) => (c === '一' && /^yi[24]$/.test(target[i]) ? [i] : [])) : [];
    return target.length ? { target, shown: marked.join(' '), skipped: [], yi } : null;
  }
  const { phones, skipped } = phonesFromText(text, await loadLexicon());
  return phones.length ? { target: phones, shown: '', skipped } : null;
}
