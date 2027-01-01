// Conversation practice: a short role-play with Claude in the target language. The learner speaks,
// on-device recognition writes down what was heard, Claude answers in role and points out the one
// change that would make the learner's sentence most natural. Pronunciation of what was said is
// scored with the phoneme model when per-sound scoring is on (Japanese and Mandarin; Claude gives
// the reading of the learner's sentence, since the app has no dictionary of its own for that).

import { resample } from '../dsp/resample.js';
import { ask, getApiKey, parseJson, saveApiKey } from '../ai/claude.js';
import { transcribe, loadAsr, ASR_MB } from '../asr/tinyasr.js';
import { ICON, micErrorText } from './common.js';
import { SCRIPTS } from '../data/scripts.js';
import { esc } from './notation.js';

const SR = 16000;
const LANG_NAME = { ja: 'Japanese', zh: 'Mandarin Chinese (Simplified characters)', en: 'English' };

export const SCENES = [
  { id: 'meeting', vi: 'Tự giới thiệu trong buổi họp với khách hàng', en: 'a first meeting with a client: you are the client, the learner is the engineer joining the project' },
  { id: 'interview', vi: 'Phỏng vấn (面談) cho dự án mới', en: 'an interview for a new project assignment: you are the client-side manager interviewing the learner, an IT engineer' },
  { id: 'standup', vi: 'Báo cáo tiến độ công việc', en: 'a short progress report: you are the team lead asking about yesterday, today and blockers' },
  { id: 'help', vi: 'Nhờ đồng nghiệp giúp đỡ', en: 'the learner asks a colleague (you) for help with a problem at work' },
  { id: 'phone', vi: 'Gọi điện đặt lịch hẹn', en: 'a phone call: you are a receptionist and the learner books an appointment' },
  { id: 'restaurant', vi: 'Gọi món ở nhà hàng', en: 'at a restaurant: you are the waiter' },
  { id: 'smalltalk', vi: 'Nói chuyện phiếm sau giờ làm', en: 'small talk with a colleague after work: weekend plans, hobbies, food' },
];

// What the model must return each turn.
export function systemPrompt(lang, scene) {
  const reading = lang === 'ja'
    ? '"reading": the learner\'s last utterance in hiragana exactly as it would be pronounced (particle は as わ, へ as え), no spaces or punctuation; null if it was not Japanese,'
    : lang === 'zh'
      ? '"reading": the learner\'s last utterance as pinyin with tone numbers (1-4, 5 for neutral), one syllable per item in a JSON array, e.g. ["ni3","hao3"], with tone sandhi NOT applied; null if it was not Chinese,'
      : '"reading": null,';
  return `You are a conversation partner for a Vietnamese adult practising spoken ${LANG_NAME[lang]}.
Scene: ${scene.en}. Stay in role and speak only ${LANG_NAME[lang]} in "reply".
Keep each reply short (one or two sentences, natural spoken style, the register this scene needs) and end most turns with a question that moves the conversation on.
The learner's turns come from speech recognition, so ignore missing punctuation and treat odd words as likely mishearings.
Answer with JSON only, no other text:
{"reply": "...",
 ${reading}
 "fix": null or {"said": "the part of the learner's last utterance to change", "better": "a more natural way a native speaker would say it", "why": "one short reason in Vietnamese"},
 "translation": "Vietnamese translation of your reply"}
Only give "fix" for a real error or a clearly unnatural phrase, not for style. For the opening turn (no learner utterance yet) set "reading" and "fix" to null.`;
}

// Scenes the learner wrote themselves, most recent first (kept with the progress data).
const OWN_KEY = 'kowairo.talk-scenes';
export function ownScenes() { try { return JSON.parse(localStorage.getItem(OWN_KEY)) || []; } catch { return []; } }
function rememberScene(text) {
  try { localStorage.setItem(OWN_KEY, JSON.stringify([text, ...ownScenes().filter((t) => t !== text)].slice(0, 6))); } catch { /* private mode */ }
}
export const ownScene = (text) => ({ id: 'own', vi: text.length > 48 ? `${text.slice(0, 46)}…` : text,
  en: `a situation the learner described in their own words: "${text.replace(/"/g, "'")}". Play the other person in it; the learner plays themselves` });

// After the conversation: what to keep working on.
export function reportPrompt(lang, scene) {
  return `You are a speaking coach for a Vietnamese adult learning ${LANG_NAME[lang]}. Below is a role-play (${scene.en}); the learner's turns come from speech recognition.
Answer with JSON only:
{"overall": "two sentences in Vietnamese on how the learner did",
 "good": ["up to 2 short points in Vietnamese on what went well"],
 "work_on": ["up to 3 short, concrete points in Vietnamese on what to improve (grammar, word choice, register), each with an example from the conversation"],
 "phrases": [{"text": "a useful ${LANG_NAME[lang]} phrase for this scene the learner did not use", "vi": "its Vietnamese meaning"}]}
Give exactly 3 phrases. Do not comment on pronunciation: you only see text.`;
}

// Sounds the phoneme model flagged across the learner's turns, most frequent first.
export function flaggedSounds(turns, max = 6) {
  const count = new Map();
  for (const t of turns) if (Array.isArray(t.sounds)) for (const c of t.sounds) if (c.verdict !== 'ok') count.set(c.shown, (count.get(c.shown) || 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([shown, n]) => ({ shown, n }));
}

let deps = null, $root = null;
const s = { scene: null, turns: [], phase: 'idle', error: null, status: '', report: null, script: null, auto: false };

export function renderTalk($app, d) {
  deps = d; $root = $app;
  Object.assign(s, { scene: null, turns: [], phase: 'idle', error: null, status: '', report: null, script: null, auto: false });
  paint();
}

export function leaveTalk() {
  if (!deps) return;
  deps.recorder.release();
  s.phase = 'idle';
}

// Scripted mode (no API key): the partner's lines come in order; the learner's answer is
// transcribed and scored on the device, and nothing is sent anywhere.
async function scriptTurn() {
  const last = s.turns.at(-1);
  if (last?.who === 'me' && deps.scoreSounds) {
    last.sounds = 'loading'; s.phase = 'thinking'; s.status = ''; paint();
    try { last.sounds = await deps.scoreSounds(last.x, last.text, null); } catch { last.sounds = null; }
  }
  s.phase = 'idle'; s.status = '';
  const said = s.turns.filter((t) => t.who === 'ai').length, next = s.script[said];
  if (!next) return endTalk();
  s.turns.push({ who: 'ai', text: next.t, vi: next.vi, hint: next.hint, hintVi: next.hintVi });
  sayThenListen(next.t);
  paint();
}

async function aiTurn() {
  if (s.script) return scriptTurn();
  s.phase = 'thinking'; s.status = 'Claude đang trả lời…'; paint();
  const messages = s.turns.length
    ? s.turns.map((t) => ({ role: t.who === 'ai' ? 'assistant' : 'user', content: t.who === 'ai' ? JSON.stringify({ reply: t.text }) : t.text }))
    : [{ role: 'user', content: '(Start the conversation with your opening line.)' }];
  try {
    const out = parseJson(await ask(systemPrompt(deps.lang, s.scene), messages));
    const last = s.turns.at(-1);
    if (last?.who === 'me') { last.fix = out.fix || null; last.reading = out.reading || null; }
    s.turns.push({ who: 'ai', text: String(out.reply || ''), vi: out.translation || '' });
    sayThenListen(out.reply);
    if (last?.who === 'me' && deps.scoreSounds) {
      last.sounds = 'loading'; paint();
      try { last.sounds = await deps.scoreSounds(last.x, last.text, last.reading); } catch { last.sounds = null; }
    }
  } catch (e) { s.error = e.message; }
  s.phase = 'idle'; s.status = '';
  paint();
}

// Hands-free: when the partner has finished speaking, recording starts by itself and stops on
// silence, so a whole conversation runs without touching the screen. (No interrupting the partner.)
async function sayThenListen(text) {
  if (!s.auto) return deps.player.speak(text, deps.ttsLang);
  const turns = s.turns.length;
  await deps.player.speakAsync(text, deps.ttsLang);
  for (let i = 0; i < 100 && s.phase === 'thinking'; i++) await new Promise((r) => setTimeout(r, 200)); // scoring of the last take
  if (s.auto && s.phase === 'idle' && s.turns.length === turns && !s.report && s.scene && document.getElementById('talk')) toggle();
}

async function endTalk() {
  if (s.phase !== 'idle' || !s.turns.some((t) => t.who === 'me')) return;
  deps.player.stop();
  s.report = { fixes: s.turns.filter((t) => t.fix), sounds: flaggedSounds(s.turns), said: s.turns.filter((t) => t.who === 'me').length, coach: null, error: null };
  if (s.script) { paint(); return; } // scripted: what was heard and the sounds, no coach
  s.phase = 'thinking'; paint();
  try {
    const script = s.turns.map((t) => `${t.who === 'ai' ? 'Partner' : 'Learner'}: ${t.text}`).join('\n');
    s.report.coach = parseJson(await ask(reportPrompt(deps.lang, s.scene), [{ role: 'user', content: script }], { maxTokens: 900 }));
  } catch (e) { s.report.error = e.message; }
  s.phase = 'idle'; paint();
}

// Saves a sentence to "Câu của tôi" so it comes back in practice and review.
async function keep(btn, text, vi) {
  btn.disabled = true; btn.textContent = 'Đang lưu…';
  try { await deps.keep(text, vi); btn.textContent = 'Đã lưu'; } catch { btn.disabled = false; btn.textContent = 'Lưu để ôn'; }
}

function reportHtml() {
  const r = s.report, l = deps.lang === 'zh' ? 'zh-CN' : deps.lang, c = r.coach;
  const keepBtn = (text, vi) => (deps.keep ? `<button type="button" class="linkish" data-keep="${esc(text)}" data-vi="${esc(vi)}">Lưu để ôn</button>` : '');
  return `<main class="lesson" id="talk-report">
    <h1>Sau buổi nói</h1>
    <p>Bạn đã nói ${r.said} lượt.${c?.overall ? ` ${esc(c.overall)}` : ''}</p>
    ${s.script ? `<h2>App nghe được</h2><ul class="talk-list">${s.turns.filter((t) => t.who === 'me').map((t) => `<li lang="${l}">${esc(t.text)}</li>`).join('')}</ul>` : ''}
    ${s.phase === 'thinking' ? '<p class="hint">Claude đang viết nhận xét…</p>' : ''}
    ${r.error ? `<p class="caution">Chưa lấy được nhận xét của Claude (${esc(r.error)}).</p>` : ''}
    ${c?.good?.length ? `<h2>Làm tốt</h2><ul>${c.good.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${c?.work_on?.length ? `<h2>Cần luyện thêm</h2><ul>${c.work_on.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${r.fixes.length ? `<h2>Câu đã được sửa</h2><ul class="talk-list">${r.fixes.map((t) => `<li><s>${esc(t.fix.said)}</s> → <b lang="${l}">${esc(t.fix.better)}</b><br><small>${esc(t.fix.why)}</small> ${keepBtn(t.fix.better, t.fix.why)}</li>`).join('')}</ul>` : ''}
    ${r.sounds.length ? `<h2>Âm model nghe chưa rõ</h2><p lang="${l}" class="talk-sounds">${r.sounds.map((x) => `<span class="snd snd-unclear"><b>${esc(x.shown)}</b><small lang="vi">${x.n} lần</small></span>`).join('')}</p>` : ''}
    ${c?.phrases?.length ? `<h2>Câu nên biết cho tình huống này</h2><ul class="talk-list">${c.phrases.map((x) => `<li><b lang="${l}">${esc(x.text)}</b><br><small>${esc(x.vi)}</small> ${keepBtn(x.text, x.vi)}</li>`).join('')}</ul>` : ''}
    <p><button type="button" class="start" id="talk-again">Tình huống khác</button></p>
  </main>`;
}

async function toggle() {
  if (s.phase === 'recording') return finish();
  if (s.phase !== 'idle') return;
  deps.player.stop();
  s.error = null;
  try {
    await deps.recorder.start({
      onLevel: (rms) => document.getElementById('rec')?.style.setProperty('--level', Math.min(1, rms * 8).toFixed(3)),
      onAutoStop: finish,
      endpoint: { silenceMs: 2000, maxMs: 45000 },
    });
  } catch (err) { s.error = micErrorText(err); return paint(); }
  s.phase = 'recording'; paint();
}

async function finish() {
  if (s.phase !== 'recording') return;
  s.phase = 'hearing'; s.status = 'Đang chép lời…'; paint();
  const take = await deps.recorder.stop();
  const x = take ? resample(take.samples, take.sampleRate, SR) : null;
  let text = '';
  if (x && x.length > SR * 0.5) {
    try { text = await transcribe(x, deps.lang); } catch (e) { s.error = `Chưa chép lời được (${e.message}).`; }
  }
  if (!text) { s.phase = 'idle'; s.status = ''; s.error ||= 'App chưa nghe ra câu nào. Nói gần micro hơn và thử lại.'; return paint(); }
  s.turns.push({ who: 'me', text, x });
  await aiTurn();
}

function soundsHtml(t) {
  if (t.sounds === 'loading') return '<p class="hint">Đang chấm phát âm…</p>';
  if (!t.sounds?.length) return '';
  const bad = t.sounds.filter((c) => c.verdict !== 'ok');
  if (!bad.length) return '<p class="talk-ok">Phát âm: model nghe rõ mọi âm.</p>';
  return `<div class="snds" lang="${deps.lang === 'zh' ? 'zh-CN' : deps.lang}">${bad.slice(0, 12).map((c) => `<span class="snd snd-${c.verdict}"><b>${esc(c.shown)}</b><small lang="vi">${esc(c.note)}</small></span>`).join('')}</div>`;
}

function turnHtml(t, i) {
  if (t.who === 'ai') {
    return `<li class="talk-ai"><p lang="${deps.lang === 'zh' ? 'zh-CN' : deps.lang}">${esc(t.text)}</p>${t.vi ? `<details><summary>Dịch</summary><p>${esc(t.vi)}</p></details>` : ''}
      ${t.hint ? `<details><summary>Gợi ý trả lời</summary><p lang="${deps.lang === 'zh' ? 'zh-CN' : deps.lang}">${esc(t.hint)}</p><p>${esc(t.hintVi)}</p></details>` : ''}
      <button type="button" class="talk-say" data-say="${i}" aria-label="Nghe lại">${ICON.speaker}</button></li>`;
  }
  return `<li class="talk-me"><p lang="${deps.lang === 'zh' ? 'zh-CN' : deps.lang}">${esc(t.text)}</p>
    ${t.fix ? `<p class="talk-fix"><s>${esc(t.fix.said)}</s> → <b lang="${deps.lang === 'zh' ? 'zh-CN' : deps.lang}">${esc(t.fix.better)}</b><br><small>${esc(t.fix.why)}</small>${deps.keep ? ` <button type="button" class="linkish" data-keep="${esc(t.fix.better)}" data-vi="${esc(t.fix.why)}">Lưu để ôn</button>` : ''}</p>` : ''}
    ${soundsHtml(t)}</li>`;
}

function paint() {
  const lang = deps.lang;
  const head = `<header class="bar"><a class="bar-back" href="${deps.backHref}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">Hội thoại${s.scene ? `: ${esc(s.scene.vi)}` : ''}</span><span></span></header>`;
  if (!getApiKey() && !s.script) {
    $root.innerHTML = `<div class="practice" id="talk">${head}<main class="lesson">
      <p>Phần hội thoại dùng Claude làm người nói chuyện, qua API key của chính bạn (tạo ở console.anthropic.com). Mỗi lượt tốn một ít phí API. Key chỉ lưu trên máy này và không nằm trong file sao lưu.</p>
      <p>Lời bạn nói được chép thành chữ ngay trên máy (tải ${ASR_MB[deps.lang]} MB lần đầu); chỉ phần chữ được gửi tới Claude, bản ghi âm không rời khỏi máy.</p>
      <form id="key-form" class="key-form"><input type="password" id="key" autocomplete="off" placeholder="sk-ant-..." aria-label="API key"><button type="submit" class="start">Lưu key</button></form>
      <h2 class="lib-title">Hoặc luyện theo kịch bản, không cần key</h2>
      <p class="lesson-kind">App hỏi theo kịch bản soạn sẵn, bạn trả lời bằng giọng nói. Lời bạn nói được chép và chấm từng âm ngay trên máy; không có phần sửa câu.</p>
      <ul class="talk-scenes">${SCENES.filter((sc) => SCRIPTS[sc.id]?.[lang]).map((sc) => `<li><button type="button" class="group" data-script="${sc.id}">${esc(sc.vi)}</button></li>`).join('')}</ul>
    </main></div>`;
    document.getElementById('key-form').addEventListener('submit', (e) => { e.preventDefault(); saveApiKey(document.getElementById('key').value); paint(); });
    $root.querySelectorAll('[data-script]').forEach((b) => b.addEventListener('click', () => {
      s.scene = SCENES.find((x) => x.id === b.dataset.script); s.script = SCRIPTS[s.scene.id][lang];
      loadAsr(deps.lang).catch(() => {});
      aiTurn();
    }));
    return;
  }
  if (!s.scene) s.script = null;
  if (!s.scene) {
    $root.innerHTML = `<div class="practice" id="talk">${head}<main class="lesson">
      <p class="lesson-kind">Chọn một tình huống. Claude mở lời, bạn trả lời bằng giọng nói.</p>
      <ul class="talk-scenes">${SCENES.map((sc) => `<li><button type="button" class="group" data-scene="${sc.id}">${esc(sc.vi)}</button></li>`).join('')}
        ${ownScenes().map((t, i) => `<li><button type="button" class="group" data-own="${i}">${esc(ownScene(t).vi)}</button></li>`).join('')}</ul>
      <form id="scene-form" class="mine-form">
        <textarea id="scene-own" rows="2" maxlength="400" placeholder="Hoặc tả tình huống của riêng bạn: ai nói với ai, về việc gì. Ví dụ: Tôi họp với khách hàng Nhật để giải thích vì sao dự án trễ một tuần."></textarea>
        <button type="submit" class="start alt">Bắt đầu tình huống này</button>
      </form>
      <p class="hint"><button type="button" class="linkish" id="key-clear">Xoá API key khỏi máy</button></p>
    </main></div>`;
    const begin = (scene) => { s.scene = scene; loadAsr(deps.lang).catch(() => {}); aiTurn(); }; // the recogniser loads while Claude opens
    $root.querySelectorAll('[data-scene]').forEach((b) => b.addEventListener('click', () => begin(SCENES.find((x) => x.id === b.dataset.scene))));
    $root.querySelectorAll('[data-own]').forEach((b) => b.addEventListener('click', () => begin(ownScene(ownScenes()[+b.dataset.own]))));
    document.getElementById('scene-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = document.getElementById('scene-own').value.trim();
      if (text.length < 8) return;
      rememberScene(text); begin(ownScene(text));
    });
    document.getElementById('key-clear').addEventListener('click', () => { saveApiKey(null); paint(); });
    return;
  }
  const wireKeep = () => $root.querySelectorAll('[data-keep]').forEach((b) => b.addEventListener('click', () => keep(b, b.dataset.keep, b.dataset.vi)));
  if (s.report) {
    $root.innerHTML = `<div class="practice" id="talk" data-lang="${lang}">${head}${reportHtml()}</div>`;
    document.getElementById('talk-again').addEventListener('click', () => { if (s.phase === 'idle') { Object.assign(s, { scene: null, turns: [], error: null, report: null, script: null }); paint(); } });
    wireKeep();
    return;
  }
  const busy = s.phase !== 'idle' && s.phase !== 'recording';
  $root.innerHTML = `<div class="practice" id="talk" data-lang="${lang}">${head}
    <main class="lesson">
      <ol class="talk-turns">${s.turns.map(turnHtml).join('')}</ol>
      ${s.status ? `<p class="hint" id="talk-status">${esc(s.status)}</p>` : ''}
      ${s.error ? `<p class="caution">${esc(s.error)}</p>` : ''}
    </main>
    <footer class="actions">
      <button type="button" class="act" id="talk-new">${ICON.prev}<span>Tình huống khác</span></button>
      <button type="button" class="act" id="talk-auto" aria-pressed="${s.auto}">${ICON.replay}<span>Rảnh tay: ${s.auto ? 'bật' : 'tắt'}</span></button>
      <button type="button" class="rec" id="rec" ${busy ? 'disabled' : ''} aria-pressed="${s.phase === 'recording'}" data-phase="${s.phase}"><span class="rec-core"></span><span class="rec-label">${s.phase === 'recording' ? 'Dừng' : busy ? 'Chờ' : 'Nói'}</span></button>
      <span></span>
      <button type="button" class="act" id="talk-end" ${s.phase === 'idle' && s.turns.some((t) => t.who === 'me') ? '' : 'disabled'}>${ICON.next}<span>Kết thúc</span></button>
    </footer></div>`;
  document.getElementById('talk-end').addEventListener('click', endTalk);
  document.getElementById('talk-auto').addEventListener('click', () => { s.auto = !s.auto; paint(); if (s.auto && s.phase === 'idle') toggle(); });
  wireKeep();
  document.getElementById('rec').addEventListener('click', toggle);
  document.getElementById('talk-new').addEventListener('click', () => { if (s.phase === 'idle') { Object.assign(s, { scene: null, turns: [], error: null, script: null }); paint(); } });
  $root.querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', () => deps.player.speak(s.turns[+b.dataset.say].text, deps.ttsLang)));
  document.querySelector('.talk-turns li:last-child')?.scrollIntoView({ block: 'end' });
}
