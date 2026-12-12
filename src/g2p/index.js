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

// Returns { target, shown, skipped } or null when nothing readable was found.
//   target: kana string (ja) | numbered pinyin syllables (zh) | phoneme symbols (en)
//   shown: the reading to display; skipped: words left out of scoring.
export async function readingOf(lang, text) {
  if (lang === 'ja') {
    const { kana, skipped } = kanaFromTokens((await loadKuromoji()).tokenize(text));
    return kana ? { target: kana, shown: kana, skipped } : null;
  }
  if (lang === 'zh') {
    const pinyin = await loadPinyin();
    const target = numberedFromPinyin(pinyin(text, { toneType: 'num', type: 'array', nonZh: 'removed', v: true, toneSandhi: false }));
    const marked = pinyin(text, { type: 'array', nonZh: 'removed', toneSandhi: false });
    return target.length ? { target, shown: marked.join(' '), skipped: [] } : null;
  }
  const { phones, skipped } = phonesFromText(text, await loadLexicon());
  return phones.length ? { target: phones, shown: '', skipped } : null;
}
