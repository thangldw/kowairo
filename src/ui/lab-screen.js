// The practice labs: read a rule and hear its words, then answer ten short questions by tapping.
// Practice explains each answer at once; a test keeps the explanations for the end. A missed word is
// offered for speaking practice, where it is recorded and scored like any other item.
//
// Addresses: #/lab/<sound|beat>, then /g~<group>, /play, /play~<group> or /test.

import { buildRound, isSteady, ROUND, stressHow, wordKey, wordOf, wordsOf } from '../lab.js';
import { EN_PRON } from '../data/lab/en-pron.js';
import { DRIVERS } from '../scoring/langs.js';
import { buildTemplate } from '../scoring/template.js';
import { splitMorae } from '../lang/kana.js';
import { celebrate } from './celebrate.js';
import { ICON } from './common.js';
import { kowaSays } from './mascot.js';
import { mouthSvg } from './mouth.js';
import { compactHtml, esc, headText, ttsText } from './notation.js';
import { sparkline } from './spark.js';

let deps = null, $root = null;
let run = null;   // the round: { questions, at, picks: [index|null], test, groups, spoken: Set }
let paused = null; // a round left through "Nói thử": { at, run }, so that going back continues it
let token = 0;    // bumped whenever sound should stop, so a pending "beat, then word" does not carry on

const ASK = {
  oddSound: () => 'Phần gạch chân của từ nào đọc khác các từ còn lại?',
  read: () => 'Phần gạch chân đọc thế nào?',
  tap: (q) => ({ en: 'Âm tiết nào được nhấn?', ja: 'Giọng hạ xuống ngay sau mora nào?', zh: `Khi nói, 「${q.item.hanzi?.[q.at]}」 đọc thanh mấy?` }[deps.lang]),
  pattern: () => ({ en: 'Từ này có nhịp nào?', ja: 'Đường cao độ nào đúng?', zh: 'Khi nói, đường thanh điệu nào đúng?' }[deps.lang]),
  oddBeat: () => ({ en: 'Từ nào có trọng âm khác các từ còn lại?', ja: 'Từ nào có chỗ hạ giọng khác các từ còn lại?', zh: 'Từ nào có tổ hợp thanh khác các từ còn lại?' }[deps.lang]),
};

export function renderLab($app, d) {
  deps = d; $root = $app; run = null;
  const back = paused?.at === placeOf(d) ? paused.run : null;
  paused = null;
  if (back) { run = back; listen(); return paintQuestion(); }
  const [mode, gid] = (d.sub || '').split('~');
  const lab = d.lab[d.which], group = lab.groups.find((g) => g.id === decodeURIComponent(gid || ''));
  if (mode === 'g' && group) return paintGroup(group);
  if (mode === 'play' || mode === 'test') return startRound(group ? [group] : lab.groups, mode === 'test');
  paintHome();
}

const placeOf = (d) => `${d.lang}/${d.which}/${d.sub}`;
const listen = () => document.addEventListener('keydown', onKey); // adding it twice has no effect

export function leaveLab() { token++; run = null; document.removeEventListener('keydown', onKey); }

// ---------- sound ----------

const sayText = (w) => (w.show === undefined ? ttsText(deps.lang, w) : deps.lang === 'en' || !w.other || w.group?.hide ? w.show : w.other);
const canSay = () => !!deps.player.voiceFor(deps.ttsLang);
const say = (w) => { token++; deps.player.speak(sayText(w), deps.ttsLang); };

async function sayAll(words) {
  const mine = ++token;
  for (const w of words) {
    if (mine !== token) return;
    await deps.player.speakAsync(sayText(w), deps.ttsLang);
  }
}

// The word's prosody without its sounds: drum beats for English stress, a hummed melody otherwise.
async function playBeat(item, thenWord = false) {
  const mine = ++token, d = DRIVERS[deps.lang];
  if (deps.lang === 'en') await deps.player.beats(item.syllables.length, item.stress);
  else {
    const tpl = buildTemplate(d.units(item, d.expectedId(item)), 64, d.smoothing), sec = tpl.totalDur * d.unitSec;
    deps.player.hum(tpl.raw, sec, deps.hz());
    await new Promise((r) => setTimeout(r, 1000 * sec + 250));
  }
  if (thenWord && mine === token && canSay()) deps.player.speak(sayText(item), deps.ttsLang);
}

// ---------- words ----------

const marked = (w) => `${esc(w.show.slice(0, w.from))}<u>${esc(w.show.slice(w.from, w.to))}</u>${esc(w.show.slice(w.to))}`;
// Browsers may break a line after a slash, so transcriptions are kept whole.
const text = (s) => esc(s).replace(/\/[^\s/]+\//g, '<span class="ipa">$&</span>');
// Readings are named in the language itself, or in Vietnamese where that is clearer.
const labelLang = (g) => g.labels || deps.htmlLang;
const slash = (label) => (label.startsWith('/') ? text(label) : `「${esc(label)}」`);
const otherForm = (w) => (deps.lang === 'en' ? EN_PRON[w.show]?.[0] || '' : w.other || '');

// Large and small dots: the stressed syllable is the big one.
const dots = (n, strong) => `<span class="dots" role="img" aria-label="${n} âm tiết, mạnh ở âm tiết ${strong + 1}">${Array.from({ length: n }, (_, i) => `<i class="${i === strong ? 'big' : ''}"></i>`).join('')}</span>`;
const patternHtml = (item, id = DRIVERS[deps.lang].expectedId(item)) => (deps.lang === 'en' ? dots(item.syllables.length, Number(id)) : sparkline(deps.lang, item, id));
const patternName = (item, id) => (deps.lang === 'en' ? `Nhấn âm tiết ${Number(id) + 1}` : DRIVERS[deps.lang].patternName(item, id));

const speakButton = (i, label = 'Nghe') => `<button type="button" class="lab-say-btn" data-say="${i}" aria-label="${esc(label)}" ${canSay() ? '' : 'disabled'}>${ICON.speaker}</button>`;
const head = (title, back, right = '') => `<header class="bar"><a class="bar-back" href="${back}" aria-label="Quay lại">${ICON.prev}</a><span class="bar-title">${esc(title)}</span><span class="lab-count">${right}</span></header>`;
const home = () => `#/lab/${deps.which}`;
const noVoice = () => (canSay() ? '' : '<p class="caution">Thiết bị này chưa có giọng đọc cho ngôn ngữ đang học, nên nút nghe từ bị tắt. Có thể tải thêm giọng trong cài đặt của máy.</p>');

// ---------- lab home: groups and search ----------

function paintHome() {
  const lab = deps.lab[deps.which], stats = deps.stats(), stat = (g) => stats[`${deps.which}/${g.id}`];
  const secs = [...new Set(lab.groups.map((g) => g.sec))];
  const row = (g) => {
    const st = stat(g), pct = st ? Math.round((100 * st[0]) / st[1]) : 0;
    const sample = g.readings ? g.readings.map((r) => text(r.label)).join(' · ') : `${g.items.length} từ`;
    return `<a class="lab-group" href="${home()}/g~${encodeURIComponent(g.id)}">
      <span class="lab-group-title" lang="${deps.htmlLang}">${esc(g.title)}</span><span class="lab-group-sub">${sample}</span>
      <span class="lab-group-state ${isSteady(st) ? 'steady' : ''}">${st ? (isSteady(st) ? '✓ Vững' : `Đúng ${pct}%`) : 'Chưa luyện'}</span></a>`;
  };
  $root.innerHTML = `<div class="practice" id="lab" data-which="${deps.which}">${head(lab.title, deps.backHref)}
    <main class="lesson lab">
      <h1>${esc(lab.title)}</h1><p class="lead">${esc(lab.lead)}</p>
      <p class="lab-start"><a class="start" href="${home()}/play">Luyện ${ROUND} câu</a><a class="start alt" href="${home()}/test">Kiểm tra ${ROUND} câu</a></p>
      <p class="hint">Luyện: giải thích ngay sau mỗi câu, nhóm bạn hay sai ra nhiều hơn. Kiểm tra: xem điểm và giải thích ở cuối.</p>
      ${noVoice()}
      <label class="lab-search">Tra từ <input type="search" id="lab-q" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Gõ từ, nghĩa hoặc tên nhóm"></label>
      <div id="lab-found" aria-live="polite"></div>
      <div id="lab-groups">${secs.map((s) => `<section><h2>${esc(s)}</h2><div class="lab-list">${lab.groups.filter((g) => g.sec === s).map(row).join('')}</div></section>`).join('')}</div>
    </main></div>`;
  const input = document.getElementById('lab-q');
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase(), found = document.getElementById('lab-found');
    document.getElementById('lab-groups').hidden = !!q;
    if (!q) { found.innerHTML = ''; return; }
    const hay = (w) => [w.show, w.word, w.k, w.kana, w.hanzi, w.other, w.py?.join(''), w.vi].filter(Boolean).join(' ').toLowerCase();
    const hits = lab.groups.flatMap((g) => wordsOf(g).filter((w) => hay(w).includes(q) || g.title.toLowerCase() === q).map((w) => ({ w, g }))).slice(0, 40);
    found.innerHTML = hits.length ? `<ul class="lab-hits">${hits.map(({ w, g }, i) => `<li>${speakButton(i, `Nghe ${headOf(w)}`)}
      <span class="lab-hit-word" lang="${deps.htmlLang}">${wordLine(w)}</span><span class="lab-hit-vi">${esc(w.vi)}</span>
      <a href="${home()}/g~${encodeURIComponent(g.id)}">${esc(g.title)}</a></li>`).join('')}</ul>` : '<p class="hint">Không có từ nào khớp trong phòng này.</p>';
    wireSay(found, hits.map((h) => h.w));
  });
}

const headOf = (w) => w.show ?? headText(deps.lang, w);
// A word with its answer shown: marked letters and reading, or the word with its prosody.
const wordLine = (w) => (w.show !== undefined ? `${marked(w)} <small>${text(otherForm(w))}</small>`
  : deps.lang === 'en' ? `${compactHtml('en', w)} ${patternHtml(w)}` : `${esc(headText(deps.lang, w))} <small>${compactHtml(deps.lang, w)}</small>`);

function wireSay(el, words) {
  el.querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', () => say(words[Number(b.dataset.say)])));
}

// ---------- one group: its rules and words ----------

function paintGroup(g) {
  const lab = deps.lab[deps.which], words = wordsOf(g), next = lab.groups[lab.groups.indexOf(g) + 1];
  const chip = (w, i) => `<button type="button" class="lab-chip" data-word="${i}" lang="${deps.htmlLang}"><span>${w.show !== undefined ? marked(w) : deps.lang === 'en' ? compactHtml('en', w) : esc(headText(deps.lang, w))}</span>
    ${w.show === undefined && deps.lang !== 'en' ? `<small>${compactHtml(deps.lang, w)}</small>` : otherForm(w) ? `<small>${text(otherForm(w))}</small>` : ''}<small lang="vi">${esc(w.vi)}</small></button>`;
  let i = 0;
  const table = g.readings
    ? g.readings.map((r, k) => `<section class="lab-reading"><div class="lab-reading-head"><h2 lang="${labelLang(g)}">${text(r.label)}</h2>
        <button type="button" class="start alt small" data-row="${k}" ${canSay() ? '' : 'disabled'}>Nghe cả hàng</button></div>
        <p>${text(r.how)}</p>${r.mouth ? `<details class="lab-mouth"><summary>Xem khẩu hình</summary>${mouthSvg(r.mouth)}</details>` : ''}
        <div class="lab-chips">${r.words.map(() => chip(words[i], i++)).join('')}</div></section>`).join('')
    : `<div class="lab-chips beat">${words.map((w, k) => chip(w, k)).join('')}</div>`;
  $root.innerHTML = `<div class="practice" id="lab" data-which="${deps.which}" data-group="${esc(g.id)}">${head(lab.title, home())}
    <main class="lesson lab">
      <h1 lang="${deps.htmlLang}">${esc(g.title)}</h1>
      <ul class="lab-rules">${g.rules.map((r) => `<li>${text(r)}</li>`).join('')}</ul>
      <p class="hint">${g.readings ? 'Chạm vào từ để nghe. Phần gạch chân là phần cần chú ý.' : deps.lang === 'en' ? 'Chạm vào từ để nghe nhịp (tiếng trống to là âm tiết nhấn), rồi nghe cả từ.' : 'Chạm vào từ để nghe giai điệu, rồi nghe cả từ. Giai điệu luôn đúng; giọng đọc của máy đôi khi sai cao độ.'}</p>
      ${noVoice()}${table}
      <p class="lab-start"><a class="start" href="${home()}/play~${encodeURIComponent(g.id)}">Luyện nhóm này</a>
        ${next ? `<a class="start alt" href="${home()}/g~${encodeURIComponent(next.id)}">Nhóm tiếp: ${esc(next.title)}</a>` : ''}</p>
    </main></div>`;
  $root.querySelectorAll('[data-word]').forEach((b) => b.addEventListener('click', () => { const w = words[Number(b.dataset.word)]; if (g.readings) say(w); else playBeat(w, true); }));
  $root.querySelectorAll('[data-row]').forEach((b) => b.addEventListener('click', () => sayAll(words.filter((w) => w.label === g.readings[Number(b.dataset.row)].label))));
}

// ---------- a round ----------

function startRound(groups, test) {
  const stats = deps.stats(), prefix = `${deps.which}/`;
  const byId = Object.fromEntries(Object.entries(stats).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));
  const questions = buildRound(deps.lang, deps.which, deps.lab[deps.which], groups, byId);
  run = { questions, at: 0, picks: questions.map(() => null), test, groups };
  listen();
  paintQuestion();
}

const optionWords = (q) => (q.kind === 'oddSound' || q.kind === 'oddBeat' ? q.options : null);

function optionHtml(q, i, shown) {
  const o = q.options[i];
  if (q.kind === 'oddSound') return `<span class="lab-word" lang="${deps.htmlLang}">${marked(o)}</span>${!o.group?.hide && deps.lang !== 'en' && o.other ? `<small lang="${deps.htmlLang}">${esc(o.other)}</small>` : ''}
    ${shown ? `<small class="lab-ans" lang="${deps.htmlLang}">${o.group?.hide || deps.lang === 'en' ? `${text(otherForm(o))} ` : ''}<b lang="${labelLang(o.group)}">${text(o.label)}</b></small>` : ''}`;
  if (q.kind === 'oddBeat') return `<span class="lab-word" lang="${deps.htmlLang}">${esc(headText(deps.lang, o))}${o.particle ? `<span class="particle">${esc(o.particle)}</span>` : ''}</span>
    ${shown ? `<small class="lab-ans">${compactHtml(deps.lang, o)}${patternHtml(o)}</small>` : ''}`;
  if (q.kind === 'read') return `<span class="lab-word sym" lang="${labelLang(q.group)}">${esc(o)}</span>`;
  if (q.kind === 'pattern') return `${patternHtml(q.item, o)}${shown || deps.lang === 'en' ? `<small>${esc(patternName(q.item, o))}</small>` : ''}`;
  // tap
  if (deps.lang === 'en') return `<span class="lab-word">${esc(q.item.syllables[Number(o)])}</span>`;
  if (deps.lang === 'zh') return `<span class="lab-word sym">${o === '0' ? 'nhẹ' : o}</span>`;
  return `<span class="lab-word" lang="ja">${o === '0' ? '<span lang="vi">Không hạ</span>' : esc(splitMorae(q.item.kana)[Number(o) - 1])}</span>`;
}

// The word a question is about, without giving the answer away.
function subjectHtml(q, shown) {
  if (q.kind === 'read') return `<p class="lab-subject" lang="${deps.htmlLang}">${marked(q.word)}</p>
    <p class="lab-gloss">${!q.group.hide && deps.lang !== 'en' && q.word.other ? `<span lang="${deps.htmlLang}">${esc(q.word.other)}</span> ` : ''}${esc(q.word.vi)}</p>`;
  if (!q.item) return '';
  const it = q.item, w = deps.lang === 'zh' && q.kind === 'tap'
    ? [...it.hanzi].map((c, i) => (i === q.at ? `<u>${esc(c)}</u>` : esc(c))).join('') : esc(headText(deps.lang, it));
  const reading = deps.lang === 'ja' ? it.kana : deps.lang === 'zh' && q.group.cite ? it.py.join(' ') : '';
  return `<p class="lab-subject" lang="${deps.htmlLang}">${shown && deps.lang === 'en' ? compactHtml('en', it) : w}${it.particle ? `<span class="particle">${esc(it.particle)}</span>` : ''}</p>
    <p class="lab-gloss">${reading ? `<span lang="${deps.htmlLang}">${esc(reading)}</span> ` : ''}${esc(it.vi)}</p>`;
}

// `named`: the word and its pattern already stand in a heading above.
function whyHtml(q, picked, named = false) {
  const g = q.group, right = q.options[q.answer], ok = picked === q.answer, d = DRIVERS[deps.lang];
  let line = '', how = '', mouth = '';
  if (q.kind === 'oddSound') {
    const rest = q.options.find((_, i) => i !== q.answer).label;
    line = `Phần gạch chân trong <b lang="${deps.htmlLang}">${esc(right.show)}</b> đọc ${slash(right.label)}, ba từ còn lại đọc ${slash(rest)}.`;
    const r = g.readings.find((x) => x.label === right.label);
    how = r.how; mouth = r.mouth;
  } else if (q.kind === 'read') {
    line = `Phần gạch chân trong <b lang="${deps.htmlLang}">${esc(q.word.show)}</b> đọc ${slash(right)}${deps.lang === 'en' || g.hide ? `, cả từ là <span lang="${deps.htmlLang}">${esc(otherForm(q.word))}</span>` : ''}.`;
    const r = g.readings.find((x) => x.label === right);
    how = r.how; mouth = r.mouth;
  } else if (q.kind === 'oddBeat') {
    const rest = q.options.find((_, i) => i !== q.answer);
    line = `<b lang="${deps.htmlLang}">${esc(headText(deps.lang, right))}</b>: ${esc(patternName(right, d.expectedId(right)).toLowerCase())}. Ba từ còn lại: ${esc(patternName(rest, d.expectedId(rest)).toLowerCase())}.`;
  } else {
    const it = q.item, id = d.expectedId(it);
    const word = named ? '' : `<span class="lab-solved" lang="${deps.htmlLang}">${compactHtml(deps.lang, it)} ${patternHtml(it)}</span>`;
    line = [word, deps.lang === 'en' ? text(EN_PRON[it.id.slice(2)]?.[0] || '') : '', it.note ? esc(it.note) : ''].filter(Boolean).join(' ');
    // The steps for saying it right, the same ones speaking practice gives.
    if (!ok) how = deps.lang === 'en' ? stressHow(it) : d.fix(it, id, deps.lang === 'zh' && q.kind === 'tap' ? [...id].map((c, i) => (i === q.at ? q.options[picked] ?? 'x' : c)).join('') : String(q.options[picked] ?? 'x')).slice(0, 2).join(' ');
  }
  const src = q.kind === 'oddBeat' ? deps.lab.beat.groups.find((x) => x.items.includes(right)) : g;
  return `${line ? `<p>${line}</p>` : ''}
    ${how ? `<p><b>Cách nói:</b> ${text(how)}</p>` : ''}
    ${!ok && mouth ? mouthSvg(mouth) : ''}
    <details class="lab-rule" ${ok ? '' : 'open'}><summary>Quy tắc: <span lang="${deps.htmlLang}">${esc(src.title)}</span></summary><ul>${src.rules.map((r) => `<li>${text(r)}</li>`).join('')}</ul></details>`;
}

function paintQuestion(focusNext = false) {
  const q = run.questions[run.at], picked = run.picks[run.at], shown = picked !== null && !run.test, words = optionWords(q);
  const last = run.at === run.questions.length - 1, w = wordOf(q);
  $root.innerHTML = `<div class="practice" id="lab" data-which="${deps.which}" data-kind="${q.kind}" data-answer="${q.answer}">
    ${head(run.test ? 'Kiểm tra' : run.groups.length === 1 ? run.groups[0].title : deps.lab[deps.which].title, home(), `${run.at + 1}/${run.questions.length}`)}
    <div class="session-bar" aria-hidden="true">${run.questions.map((x, i) => `<span class="${i === run.at && !shown ? 'cur' : run.picks[i] === null ? '' : run.test ? 'done' : run.picks[i] === x.answer ? 'ok' : 'miss'}"></span>`).join('')}</div>
    <main class="lesson lab lab-round">
      <h1 class="lab-ask">${esc(ASK[q.kind](q))}</h1>
      ${subjectHtml(q, shown)}
      ${words ? '' : `<p class="lab-hear"><button type="button" class="start alt small" data-hear ${canSay() ? '' : 'disabled'}>${ICON.speaker} Nghe từ</button></p>`}
      <div class="lab-options n${q.options.length} k-${q.kind}">${q.options.map((_, i) => `<div class="lab-option${shown && i === q.answer ? ' is-answer' : shown && i === picked ? ' is-wrong' : ''}">
        <button type="button" class="lab-pick" data-pick="${i}" ${shown ? 'disabled' : ''}>${optionHtml(q, i, shown)}</button>${words ? speakButton(i, `Nghe từ ${i + 1}`) : ''}</div>`).join('')}</div>
      ${words && !shown ? `<p class="lab-hear"><button type="button" class="linkish" data-hear-all ${canSay() ? '' : 'disabled'}>Nghe cả bốn từ</button></p>` : ''}
      <section class="lab-why" aria-live="polite" ${shown ? `data-ok="${picked === q.answer}"` : 'hidden'}>${shown ? `<h2>${picked === q.answer ? 'Đúng rồi' : 'Chưa đúng'}</h2>${whyHtml(q, picked)}
        <p class="lab-after">${w.show === undefined ? `<button type="button" class="start alt small" data-beat>${deps.lang === 'en' ? 'Nghe nhịp' : 'Nghe giai điệu'}</button>` : ''}
          <button type="button" class="start alt small" data-hear-right ${canSay() ? '' : 'disabled'}>Nghe từ</button><button type="button" class="start alt small" data-speak>Nói thử, app chấm</button></p>` : ''}</section>
    </main>
    ${shown ? `<footer class="actions lab-next"><button type="button" class="start" id="lab-next">${last ? 'Xem kết quả' : 'Câu tiếp'}</button></footer>` : ''}</div>`;
  if (words) wireSay($root, words);
  $root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.pick))));
  const on = (sel, fn) => $root.querySelector(sel)?.addEventListener('click', fn);
  on('[data-hear]', () => say(w)); on('[data-hear-right]', () => say(w));
  on('[data-hear-all]', () => sayAll(words)); on('[data-beat]', () => playBeat(w));
  on('[data-speak]', () => speak([keyOf(q)])); on('#lab-next', next);
  if (focusNext) document.getElementById('lab-next')?.focus({ preventScroll: true });
}

const keyOf = (q) => wordKey(deps.which, q.group, wordOf(q));
function speak(keys) {
  const href = deps.toSpeak(keys);
  if (!href) return;
  if (run && !run.done) paused = { at: placeOf(deps), run };
  location.hash = href;
}

function choose(i) {
  if (!run || run.picks[run.at] !== null) return;
  const q = run.questions[run.at], ok = i === q.answer;
  run.picks[run.at] = i;
  deps.saveAnswer(`${deps.which}/${q.group.id}`, ok);
  if (run.test) return next();
  if (ok) deps.player.chime();
  paintQuestion(true);
  $root.querySelector('.lab-why')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
}

function next() {
  token++; deps.player.stop();
  if (run.at === run.questions.length - 1) return paintResult();
  run.at++;
  paintQuestion();
  window.scrollTo(0, 0);
}

function onKey(e) {
  if (!run || run.done || e.metaKey || e.ctrlKey || e.altKey || !document.getElementById('lab')) return;
  const n = Number(e.key);
  if (n >= 1 && n <= run.questions[run.at].options.length) { e.preventDefault(); choose(n - 1); }
}

function paintResult() {
  run.done = true;
  const { questions, picks, test, groups } = run, total = questions.length;
  const right = questions.filter((q, i) => picks[i] === q.answer).length, missed = questions.filter((q, i) => picks[i] !== q.answer);
  deps.finish(deps.which, right, total);
  const keys = [...new Set(missed.map(keyOf))], share = right / total;
  const again = groups.length === 1 ? `${home()}/play~${encodeURIComponent(groups[0].id)}` : `${home()}/${test ? 'test' : 'play'}`;
  const line = (q) => {
    const i = questions.indexOf(q), w = wordOf(q);
    return `<li data-ok="${picks[i] === q.answer}"><h3>${picks[i] === q.answer ? '✓' : '✗'} <span lang="${deps.htmlLang}">${wordLine(w)}</span> <small>${esc(w.vi)}</small></h3>${whyHtml(q, picks[i], true)}</li>`;
  };
  $root.innerHTML = `<div class="practice" id="lab" data-which="${deps.which}">${head(deps.lab[deps.which].title, home())}
    <main class="lesson lab" id="lab-result" data-right="${right}">
      ${kowaSays(share === 1 ? 'Đúng hết luôn! Thử nói các từ này thành tiếng nhé.' : share >= 0.8 ? 'Giỏi lắm! Chỉ còn vài từ cần xem lại.' : share >= 0.5 ? 'Khá ổn. Xem lại quy tắc bên dưới rồi làm thêm một lượt nhé.' : 'Phần này khó thật. Đọc quy tắc, nghe ví dụ, rồi mình làm lại.', share >= 0.8 ? 'happy' : 'cheer')}
      <h1>Đúng ${right} trên ${total} câu</h1>
      <div class="memory-bar big" role="img" aria-label="${right} đúng trên ${total}"><span class="m-solid" style="width:${100 * share}%"></span></div>
      <p class="lab-start">${keys.length ? `<button type="button" class="start" id="lab-speak">Nói lại ${keys.length} từ sai</button>` : ''}<a class="start ${keys.length ? 'alt' : ''}" href="${again}" id="lab-again">Làm ${ROUND} câu nữa</a></p>
      ${missed.length || test ? `<h2>${test ? 'Đáp án và giải thích' : 'Xem lại câu sai'}</h2><ol class="lab-review">${(test ? questions : missed).map(line).join('')}</ol>` : ''}
    </main></div>`;
  document.getElementById('lab-speak')?.addEventListener('click', () => speak(keys));
  // The address does not change when the same round type is repeated, so start it from here.
  document.getElementById('lab-again').addEventListener('click', (e) => { if (location.hash === again) { e.preventDefault(); startRound(groups, test); window.scrollTo(0, 0); } });
  if (share >= 0.9) celebrate();
  window.scrollTo(0, 0);
}
