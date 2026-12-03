// Lists the course words that could get a native recording: { lang, id, text, reading } per item.
import { LESSONS, kindOf } from '../src/data/index.js';
const out = [];
for (const lang of ['ja', 'zh', 'en']) for (const lv of LESSONS[lang].levels) for (const u of lv.units) for (const it of u.items) {
  const k = kindOf(it);
  if (!['prosody', 'listen'].includes(k)) continue;
  const text = (lang === 'en' ? (it.word || it.text) : lang === 'ja' ? (it.k || it.text) : (it.hanzi || it.text)) || '';
  const clean = text.replace(/[。、？！?!.,]/g, '').trim();
  if (!clean || clean.length > (lang === 'en' ? 20 : 8) || /\s/.test(clean) && lang !== 'en') continue;
  if (lang === 'en' && /\s/.test(clean)) continue;
  out.push({ lang, id: it.id, text: clean, reading: lang === 'ja' ? (it.kana || it.reading || '') : lang === 'zh' ? (it.py || []).join(' ') : '', unit: u.id });
}
console.log(JSON.stringify(out));
