// Mini-story practice (listen and answer): 1 hear the story, 2 its words, 3 answer many easy
// questions aloud, 4 hear it again from another point of view. Answers are transcribed on the
// device and checked by sound against the key part of the expected answer.

import { resample } from '../dsp/resample.js';
import { transcribe, ASR_MB } from '../asr/tinyasr.js';
import { ask, getApiKey, parseJson } from '../ai/claude.js';
import { STORIES, validStory } from '../data/stories.js';
import { compare, tokensOf } from './dictation-screen.js';
import { ICON, micErrorText } from './common.js';
import { esc } from './notation.js';

const SR = 16000;
const LANG_NAME = { ja: 'Japanese', zh: 'Mandarin Chinese (Simplified characters)', en: 'English' };
const STEPS = [['listen', 'Nghe truyện'], ['words', 'Từ mới'], ['qa', 'Hỏi đáp'], ['retell', 'Kể lại']];
export const PASS = 0.8; // share of the key that must be heard

// Was the key part of the answer said? keyTokens / heardTokens as in dictation (compared by sound).
export function answerOk(keyTokens, heardTokens) {
  return keyTokens.length > 0 && compare(keyTokens, heardTokens).right / keyTokens.length >= PASS;
}

export function storyPrompt(lang, level, topic) {
  const reading = lang === 'ja' ? 'hiragana reading' : lang === 'zh' ? 'pinyin with tone marks' : 'empty string';
  return `Write a mini-story for a Vietnamese adult learning ${LANG_NAME[lang]} at ${level} level, for listen-and-answer practice (TPRS style).
${topic ? `Topic: ${topic}.` : 'Topic: something that could happen at work or in daily life in Japan.'} Make it concrete and a little funny. Use only common words and short sentences that fit the level.
Answer with JSON only:
{"title": "title in ${LANG_NAME[lang]}", "vi": "title in Vietnamese",
 "lines": [{"t": "one sentence of the story", "vi": "Vietnamese translation"}],
 "words": [{"w": "word or phrase from the story", "r": "${reading}", "vi": "Vietnamese meaning"}],
 "qa": [{"q": "an easy question about the story", "a": "the answer as a full short sentence", "key": "the one word or short phrase in that answer which must be said"}],
 "pov": {"label": "Vietnamese label saying how the retelling differs, e.g. Kể lại ở thì quá khứ", "lines": ["the same story, sentence by sentence, in another tense or from another person's point of view"]}}
Exactly 6 lines, 8 words, 9 questions (mix of who/what/where/how many and yes-no questions with the wrong guess in them) and 6 pov lines. Every "key" must appear literally inside its "a". No Latin letters or digits in ${lang === 'en' ? 'keys' : 'the story'}${lang === 'en' ? '' : ' (write numbers as words)'}.`;
}

let deps = null, $root = null, run = 0;
const s = { story: null, step: 'listen', line: -1, hide: false, showVi: false, q: 0, phase: 'idle', answer: null, score: [], error: null, making: false };

export function renderStory($app, d) {
  deps = d; $root = $app; run++;
  Object.assign(s, { story: null, step: 'listen', line: -1, hide: false, showVi: false, q: 0, phase: 'idle', answer: null, score: [], error: null, making: false });
  paint();
}

export function leaveStory() {
  if (!deps) return;
  run++; deps.recorder.release(); deps.player.stop(); s.phase = 'idle';
}

const all = () => [...(STORIES[deps.lang] || []), ...deps.getStories()];
const say = (text) => deps.player.speakAsync(text, deps.ttsLang);

async function playAll(lines) {
  const mine = ++run;
  for (let i = 0; i < lines.length && mine === run; i++) { s.line = i; paint(); await say(lines[i]); }
  if (mine === run) { s.line = -1; paint(); }
}

async function make() {
  if (s.making) return;
  s.making = true; s.error = null; paint();
  try {
    const topic = document.getElementById('story-topic')?.value.trim() || '';
    const story = parseJson(await ask(storyPrompt(deps.lang, deps.level, topic), [{ role: 'user', content: 'Write the story.' }], { maxTokens: 2500 }));
    if (!validStory(story)) throw new Error('Truyện Claude trả về không đúng định dạng, thử lại.');
    story.id = `ai${Date.now().toString(36)}`; story.made = true;
    deps.saveStory(story);
    s.story = story; s.step = 'listen';
  } catch (e) { s.error = e.message; }
  s.making = false; paint();
}

async function toggle() {
  if (s.phase === 'recording') return finish();
  if (s.phase !== 'idle' || s.answer) return;
  run++; deps.player.stop(); s.error = null;
  try {
    await deps.recorder.start({
      onLevel: (rms) => document.getElementById('rec')?.style.setProperty('--level', Math.min(1, rms * 8).toFixed(3)),
      onAutoStop: finish,
      endpoint: { silenceMs: 1500, maxMs: 15000 },
    });
  } catch (err) { s.error = micErrorText(err); return paint(); }
  s.phase = 'recording'; paint();
}

async function finish() {
  if (s.phase !== 'recording') return;
  s.phase = 'hearing'; paint();
  const take = await deps.recorder.stop(), lang = deps.lang, qa = s.story.qa[s.q];
  const x = take ? resample(take.samples, take.sampleRate, SR) : null;
  try {
    const heard = x && x.length > SR * 0.4 ? await transcribe(x, lang) : '';
    if (!heard) s.error = 'App chưa nghe ra câu trả lời. Nói to hơn một chút, hoặc bấm Xem đáp án.';
    else {
      const [keyR, gotR] = lang === 'en' ? [null, null] : await Promise.all([deps.readingOf(lang, qa.key), deps.readingOf(lang, heard)]);
      reveal(answerOk(tokensOf(lang, qa.key, keyR), tokensOf(lang, heard, gotR)), heard);
    }
  } catch (e) { s.error = `Chưa chép lời được (${e.message}).`; }
  s.phase = 'idle';
  if (document.getElementById('story')) paint();
}

function reveal(ok, heard) {
  s.answer = { ok, heard };
  s.score[s.q] = ok === true;
  say(s.story.qa[s.q].a);
}

function nextQuestion() {
  deps.player.stop();
  s.answer = null; s.error = null; s.q++;
  if (s.q >= s.story.qa.length) deps.markDone(s.story.id, s.score.filter(Boolean).length, s.story.qa.length);
  paint();
  if (s.q < s.story.qa.length) say(s.story.qa[s.q].q);
}

function pickerHtml() {
  const done = deps.getDone(), list = all();
  return `<main class="lesson">
    <h1>Truyện ngắn: nghe và trả lời</h1>
    <p class="lesson-kind">Mỗi truyện bốn bước: nghe truyện, xem từ mới, trả lời thành tiếng nhiều câu hỏi dễ về truyện, rồi nghe lại truyện ở một thì hoặc ngôi khác. Trả lời nhanh, ngắn, không cần dịch trong đầu: đó là cách luyện phản xạ nói. Câu trả lời được chép lời ngay trên máy (lần đầu tải ${ASR_MB[deps.lang]} MB).</p>
    <ul class="talk-scenes">${list.map((st, i) => `<li><button type="button" class="group" data-story="${i}">
      <span class="lib-text" lang="${deps.htmlLang}">${esc(st.title)}</span><span class="lib-vi">${esc(st.vi || '')}</span>
      <span class="lib-meta">${done[st.id] ? `Đã làm, đúng ${done[st.id].right}/${done[st.id].total} câu hỏi` : 'Chưa làm'}${st.made ? ', truyện do Claude viết' : ''}</span></button></li>`).join('')}</ul>
    ${getApiKey() ? `<form id="story-form" class="mine-form">
        <input type="text" id="story-topic" maxlength="120" placeholder="Chủ đề cho truyện mới (không bắt buộc), ví dụ: buổi họp đầu tiên với khách">
        <button type="submit" class="start alt" ${s.making ? 'disabled' : ''}>${s.making ? 'Claude đang viết truyện…' : 'Tạo truyện mới bằng Claude'}</button>
      </form>` : '<p class="hint">Có API key của Claude (đặt ở mục Hội thoại) thì tạo được truyện mới theo trình độ và chủ đề của bạn.</p>'}
    ${s.error ? `<p class="caution">${esc(s.error)}</p>` : ''}
  </main>`;
}

function stepHtml() {
  const st = s.story, l = deps.htmlLang;
  if (s.step === 'listen' || s.step === 'retell') {
    const lines = s.step === 'listen' ? st.lines.map((x) => x.t) : st.pov.lines;
    return `${s.step === 'retell' ? `<p class="lesson-kind">${esc(st.pov.label)}. Nghe lại cùng câu chuyện và để ý chỗ thay đổi; đây là cách học ngữ pháp bằng tai.</p>` : '<p class="lesson-kind">Nghe vài lần cho tới khi hiểu hết, lần sau thử ẩn chữ.</p>'}
      <p class="backup-row"><button type="button" class="start" id="story-play">${ICON.speaker} Nghe cả truyện</button>
        <button type="button" class="start alt small" id="story-hide" aria-pressed="${s.hide}">${s.hide ? 'Hiện chữ' : 'Ẩn chữ'}</button>
        ${s.step === 'listen' ? `<button type="button" class="start alt small" id="story-vi" aria-pressed="${s.showVi}">${s.showVi ? 'Ẩn dịch' : 'Hiện dịch'}</button>` : ''}</p>
      <ol class="story-lines">${lines.map((t, i) => `<li class="${i === s.line ? 'now' : ''}"><button type="button" class="story-line" data-line="${i}" lang="${l}">${s.hide ? '● ● ●' : esc(t)}</button>
        ${s.step === 'listen' && s.showVi ? `<small>${esc(st.lines[i].vi)}</small>` : ''}</li>`).join('')}</ol>
      ${s.step === 'retell' && deps.keep ? '<p><button type="button" class="start alt" id="story-keep">Lưu các câu của truyện vào Câu của tôi</button> <span class="hint" id="story-kept"></span></p>' : ''}`;
  }
  if (s.step === 'words') {
    return `<p class="lesson-kind">Bấm vào từ để nghe. Từ nào chưa nhớ, quay lại bước nghe truyện để gặp nó trong câu.</p>
      <ul class="story-words">${st.words.map((w, i) => `<li><button type="button" class="story-line" data-word="${i}" lang="${l}">${esc(w.w)}</button>${w.r ? `<span class="lib-meta" lang="${l}">${esc(w.r)}</span>` : ''}<span>${esc(w.vi)}</span></li>`).join('')}</ul>`;
  }
  // questions
  if (s.q >= st.qa.length) {
    const right = s.score.filter(Boolean).length;
    return `<h2>Xong phần hỏi đáp: đúng ${right}/${st.qa.length}</h2>
      <p>${right === st.qa.length ? 'Trả lời được hết. Sang bước Kể lại, rồi thử một truyện khác.' : 'Nghe lại truyện rồi làm lại phần hỏi đáp: mục tiêu là trả lời ngay, không phải nghĩ.'}</p>
      <p><button type="button" class="start" data-step="retell">Sang bước Kể lại</button> <button type="button" class="start alt" id="qa-again">Hỏi đáp lại từ đầu</button></p>`;
  }
  const qa = st.qa[s.q], a = s.answer;
  return `<p class="lesson-kind">Câu ${s.q + 1}/${st.qa.length}. Nghe câu hỏi, bấm Nói và trả lời ngắn gọn.</p>
    <p class="story-q" lang="${l}">${esc(qa.q)} <button type="button" class="talk-say inline" id="qa-hear" aria-label="Nghe lại câu hỏi">${ICON.speaker}</button></p>
    ${s.phase === 'hearing' ? '<p class="hint">Đang chép lời…</p>' : ''}
    ${s.error ? `<p class="caution">${esc(s.error)}</p>` : ''}
    ${a ? `<div class="story-a" data-ok="${a.ok}">
        ${a.heard ? `<p class="hint">App nghe: <span lang="${l}">${esc(a.heard)}</span></p>` : ''}
        <p><b>${a.ok === true ? 'Đúng.' : a.ok === false ? 'Chưa đúng ý chính.' : 'Đáp án:'}</b> <span lang="${l}">${esc(qa.a)}</span></p>
        <p><button type="button" class="start" id="qa-next">${s.q + 1 < st.qa.length ? 'Câu tiếp' : 'Xem kết quả'}</button></p></div>`
      : `<p class="hint"><button type="button" class="linkish" id="qa-show">Xem đáp án</button> (khi không tiện nói)</p>`}`;
}

function paint() {
  const st = s.story;
  const head = `<header class="bar"><a class="bar-back" href="${deps.backHref}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">${st ? esc(st.title) : 'Truyện ngắn'}</span><span></span></header>`;
  if (!st) {
    $root.innerHTML = `<div class="practice" id="story">${head}${pickerHtml()}</div>`;
    $root.querySelectorAll('[data-story]').forEach((b) => b.addEventListener('click', () => { Object.assign(s, { story: all()[+b.dataset.story], step: 'listen', q: 0, score: [], answer: null, error: null, line: -1 }); paint(); }));
    document.getElementById('story-form')?.addEventListener('submit', (e) => { e.preventDefault(); make(); });
    return;
  }
  const asking = s.step === 'qa' && s.q < st.qa.length;
  $root.innerHTML = `<div class="practice" id="story">${head}
    <main class="lesson">
      <nav class="chips steps story-steps">${STEPS.map(([id, label], i) => `<button type="button" data-step="${id}" aria-pressed="${s.step === id}">${i + 1}. ${label}</button>`).join('')}</nav>
      ${stepHtml()}
    </main>
    <footer class="actions">
      <button type="button" class="act" id="story-back">${ICON.prev}<span>Truyện khác</span></button>
      <span></span>
      ${asking ? `<button type="button" class="rec" id="rec" ${s.phase === 'hearing' || s.answer ? 'disabled' : ''} aria-pressed="${s.phase === 'recording'}" data-phase="${s.phase}"><span class="rec-core"></span><span class="rec-label">${s.phase === 'recording' ? 'Dừng' : s.phase === 'hearing' ? 'Chờ' : 'Nói'}</span></button>` : '<span></span>'}
      <span></span><span></span>
    </footer></div>`;
  const lines = s.step === 'retell' ? st.pov.lines : st.lines.map((x) => x.t);
  $root.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
    if (s.phase !== 'idle') return;
    run++; deps.player.stop();
    Object.assign(s, { step: b.dataset.step, line: -1, answer: null, error: null });
    if (s.step === 'qa' && s.q >= st.qa.length) Object.assign(s, { q: 0, score: [] });
    paint();
    if (s.step === 'qa') say(st.qa[s.q].q);
  }));
  document.getElementById('story-back').addEventListener('click', () => { if (s.phase !== 'idle') return; run++; deps.player.stop(); s.story = null; s.error = null; paint(); });
  document.getElementById('story-play')?.addEventListener('click', () => playAll(lines));
  document.getElementById('story-hide')?.addEventListener('click', () => { s.hide = !s.hide; paint(); });
  document.getElementById('story-vi')?.addEventListener('click', () => { s.showVi = !s.showVi; paint(); });
  $root.querySelectorAll('[data-line]').forEach((b) => b.addEventListener('click', () => { run++; say(lines[+b.dataset.line]); }));
  $root.querySelectorAll('[data-word]').forEach((b) => b.addEventListener('click', () => say(st.words[+b.dataset.word].w)));
  document.getElementById('rec')?.addEventListener('click', toggle);
  document.getElementById('qa-hear')?.addEventListener('click', () => say(st.qa[s.q].q));
  document.getElementById('qa-show')?.addEventListener('click', () => { reveal(null, ''); paint(); });
  document.getElementById('qa-next')?.addEventListener('click', nextQuestion);
  document.getElementById('qa-again')?.addEventListener('click', () => { Object.assign(s, { q: 0, score: [], answer: null }); paint(); say(st.qa[0].q); });
  document.getElementById('story-keep')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    let n = 0;
    for (const x of st.lines) { try { await deps.keep(x.t, x.vi); n++; } catch { /* unreadable line: skipped */ } }
    document.getElementById('story-kept').textContent = `Đã lưu ${n} câu.`;
  });
}
