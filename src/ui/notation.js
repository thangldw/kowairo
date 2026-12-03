// How each language writes its prosody next to the word: Japanese accent overlines,
// Mandarin tone numbers with pinyin, English syllables with the stressed one set heavy.

import { ja, jaLevels } from '../scoring/langs.js';

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function jaWord(item) {
  const word = ja.wordMorae(item);
  const all = ja.allMorae(item);
  const levels = jaLevels(all, item.accent);
  const morae = all.map((m, i) => {
    const cls = ['mora', levels[i] === 'H' ? 'hi' : 'lo'];
    if (i + 1 === item.accent) cls.push('drop');
    if (i >= word.length) cls.push('particle');
    return `<span class="${cls.join(' ')}">${esc(m)}</span>`;
  }).join('');
  const particle = item.particle ? `<span class="particle">${esc(item.particle)}</span>` : '';
  return `
    <div class="word-main" lang="ja">${esc(item.k)}${particle}</div>
    <div class="word-reading accent" lang="ja" aria-label="${esc(ja.patternName(item, String(item.accent)))}">${morae}</div>
    <div class="word-pattern" lang="ja">${esc(ja.patternName(item, String(item.accent)))}</div>`;
}

function zhWord(item) {
  const chars = [...item.hanzi];
  const cells = chars.map((c, i) => `
    <span class="syl">
      <span class="syl-py">${esc(item.py[i])}</span>
      <span class="syl-char">${esc(c)}</span>
      <span class="syl-tone">${item.tones[i] === 0 ? 'nhẹ' : item.tones[i]}</span>
    </span>`).join('');
  return `
    <div class="word-main zh" lang="zh-CN">${cells}</div>
    <div class="word-pattern">Thanh khi đọc: ${item.tones.map((t) => (t === 0 ? 'nhẹ' : t)).join(' - ')}</div>`;
}

function enWord(item) {
  const syl = item.syllables.map((s, i) => `<span class="${i === item.stress ? 'stressed' : 'weak'}">${esc(s)}</span>`).join('<span class="dot">·</span>');
  return `
    <div class="word-main en" lang="en">${syl}</div>
    <div class="word-pattern">Nhấn âm tiết thứ ${item.stress + 1} trong ${item.syllables.length}</div>`;
}

const HTML_LANG = { ja: 'ja', zh: 'zh-CN', en: 'en' };

// Drills that are a plain text to say: a sound contrast, or a sentence.
function plainWord(lang, item, model) {
  const long = [...item.text].length > (lang === 'en' ? 12 : 5);
  const reading = model ? `<div class="word-reading" lang="${HTML_LANG[lang]}">${compactHtml(lang, { ...model, accent: model.shownAccent ?? model.accent })}</div>`
    : item.reading && item.reading !== item.text ? `<div class="word-reading plain" lang="${HTML_LANG[lang]}">${esc(item.reading)}</div>` : '';
  const pattern = item.kind === 'terminal'
    ? `<div class="word-pattern">${{ rise: 'Cuối câu lên giọng', fall: 'Cuối câu xuống giọng', base: 'Câu kể: đọc bình thường, app lấy làm mốc', raised: 'Câu hỏi: giữ nguyên thanh, nâng giọng ở cuối' }[item.expect]}</div>` : '';
  if (item.kind === 'focus') {
    const parts = item.parts.map((p, k) => (k === item.focus ? `<em class="focus-part">${esc(p)}</em>` : esc(p))).join(lang === 'en' ? ' ' : '');
    return `<div class="word-main plain long" lang="${HTML_LANG[lang]}">${parts}</div>${reading}<div class="word-pattern">Nhấn vào phần được tô: nói cao và rõ hơn hẳn các phần khác</div>`;
  }
  if (item.kind === 'chunk') {
    const shown = esc(item.text).replace(/ \/ /g, '<span class="chunk-break" aria-label="ngắt"> / </span>');
    return `<div class="word-main plain long" lang="${HTML_LANG[lang]}">${shown}</div>${reading}<div class="word-pattern">${item.pauses ? `Ngắt ${item.pauses} chỗ, đúng tại dấu /` : 'Nói liền một hơi, không ngắt'}</div>`;
  }
  return `<div class="word-main plain${long ? ' long' : ''}" lang="${HTML_LANG[lang]}">${esc(item.text)}</div>${reading}${pattern}`;
}

// `model` is the item's pitch pattern when a sound drill has one (see scoring/listen-pitch.js).
export function wordHtml(lang, item, model = null) {
  if (item.kind) return plainWord(lang, item, model);
  return lang === 'ja' ? jaWord(item) : lang === 'zh' ? zhWord(item) : enWord(item);
}

export function shortLabel(lang, item) {
  if (item.kind) return item.text;
  if (lang === 'ja') return `${item.k} [${item.accent}]`;
  if (lang === 'zh') return `${item.hanzi} ${item.py.join('')}`;
  return item.syllables.map((s, i) => (i === item.stress ? s.toUpperCase() : s.toLowerCase())).join('·');
}

export function ttsText(lang, item) {
  if (item.kind) return item.tts || item.text;
  if (lang === 'ja') return item.k + (item.particle || '');
  if (lang === 'zh') return item.hanzi;
  return item.tts || item.word;
}

// One-line reading with the prosody marked, for lists and cards.
export function compactHtml(lang, item) {
  if (item.kind) return item.reading && item.reading !== item.text ? `<span class="c-read">${esc(item.reading)}</span>` : '';
  if (lang === 'ja') {
    const all = ja.allMorae(item), word = ja.wordMorae(item).length;
    const levels = jaLevels(all, item.accent);
    return `<span class="accent small">${all.map((m, i) => `<span class="mora ${levels[i] === 'H' ? 'hi' : 'lo'}${i + 1 === item.accent ? ' drop' : ''}${i >= word ? ' particle' : ''}">${esc(m)}</span>`).join('')}</span>`;
  }
  if (lang === 'zh') return `<span class="c-read">${esc(item.py.join(' '))}</span>`;
  return `<span class="c-read">${item.syllables.map((s, i) => (i === item.stress ? `<b>${esc(s)}</b>` : esc(s))).join('·')}</span>`;
}

export function headText(lang, item) {
  if (item.kind) return item.text;
  return lang === 'ja' ? item.k : lang === 'zh' ? item.hanzi : item.word;
}
