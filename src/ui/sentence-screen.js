// One native sentence, practised as a loop: say it whole, drill the phrases that came out weakest,
// say it whole again and hear the difference. Finished sentences come back after some days.
import { loadTakes, saveTake } from '../audio/takes.js';
import { MELODY } from '../data/melody.js';
import { cutMelody, phrasesOf } from '../data/phrases.js';
import { practiceClips } from '../data/probe.js';
import { advisePhrase, adviseSentence, weakPhrases } from '../scoring/intonation.js';
import { finishSentence, getSentences, getVoiceHz, saveSentence, saveVoiceHz, today } from '../store.js';
import { adviceText, phraseText } from './advice.js';
import { clipSamples, clipsOf } from './clip-audio.js';
import { ICON, micErrorText, QUALITY_TEXT } from './common.js';
import { mountMelody } from './melody.js';
import { esc } from './notation.js';
import { endSentence, startSentence } from './sentence-take.js';

const LANG_TAG = { ja: 'ja', zh: 'zh-CN', en: 'en' };
const SR = 16000, SLOW_RATE = 0.7, ENOUGH = 3; // takes of one phrase before moving on becomes the main button
let d = null, s = null, view = null;

// What to practise now: sentences due for review, then new ones, then whatever comes back soonest.
export function orderSentences(list, done, day) {
  const e = (c) => done[c.file] || {}, by = (f) => (a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0);
  const due = list.filter((c) => e(c).due && e(c).due <= day).sort(by((c) => e(c).due));
  const fresh = list.filter((c) => !e(c).last && !e(c).good);
  return [...due, ...fresh, ...list.filter((c) => !due.includes(c) && !fresh.includes(c)).sort(by((c) => e(c).due || e(c).day || ''))];
}
export async function nextSentence(lang, except = null) {
  const list = orderSentences(practiceClips(lang, await clipsOf(lang), MELODY), getSentences(lang), today());
  return list.find((c) => c.file !== except) || list[0] || null;
}

export async function renderSentence($app, deps) {
  d = deps;
  // stage: first (whole) | drill | last (whole)
  const mine = (s = { voice: 0, stage: 'first', phase: 'idle', clip: null, parts: [], queue: [], k: 0, tries: 0, take: null, first: null, old: null, error: null, next: null, back: null });
  const list = practiceClips(d.lang, await clipsOf(d.lang), MELODY), clip = list.find((c) => c.file === `${d.lang}/${d.id}.mp3`) || await nextSentence(d.lang);
  const next = clip && await nextSentence(d.lang, clip.file), kept = clip && await loadTakes(d.owner, `S:${clip.file}`);
  if (s !== mine) return;
  Object.assign(s, { clip, next, parts: clip ? phrasesOf(clip.voices[0]) : [], old: kept?.first && kept.first.day !== today() ? kept.first : null });
  $app.innerHTML = '<div class="say-screen" id="sentence"></div>';
  paint();
}

export function leaveSentence() { s = null; view = null; }
export const sentenceKey = () => { if (s && s.phase !== 'busy') record(); };
export const repaintSentence = () => { if (s?.clip && s.phase !== 'recording') paint(); };

const drilling = () => s.stage === 'drill';
const model = () => s.clip.voices[s.voice]; // the clip file of the reader being copied
const melody = () => (drilling() ? cutMelody(MELODY[model()], s.queue[s.k]) : MELODY[model()]);

async function record() {
  if (s.phase === 'recording') return end();
  if (s.phase !== 'idle' || !s.clip) return;
  d.player.stop();
  const mine = s;
  Object.assign(s, { error: null, take: null, phase: 'starting' });
  try {
    await startSentence({ recorder: d.recorder, view: () => view, data: melody(), baseHz: getVoiceHz(), onEnd: end,
      onLevel: (rms) => document.getElementById('rec')?.style.setProperty('--level', Math.min(1, rms * 8).toFixed(3)) });
  } catch (e) { if (s === mine) { s.phase = 'idle'; s.error = micErrorText(e); paint(); } return; }
  if (s !== mine) return d.recorder.release();
  s.phase = 'recording';
  paint();
}

async function end() {
  if (s?.phase !== 'recording') return;
  const mine = s, file = s.clip.file, data = melody(), drill = drilling();
  s.phase = 'busy';
  paintControls();
  let r = null, ref = null;
  try {
    ref = await clipSamples(d.player, model());
    r = await endSentence({ recorder: d.recorder, player: d.player, file: model(), data, phrase: drill });
  } catch { d.recorder.release(); mine.error = 'Không tải được câu mẫu để so. Kiểm tra mạng rồi nói lại.'; }
  if (s !== mine) return;
  s.phase = 'idle';
  s.take = r;
  if (r?.cmp) {
    r.advice = (drill ? advisePhrase : adviseSentence)(r.cmp, d.lang);
    const good = r.advice.key === 'good';
    saveVoiceHz(r.cmp.medianHz);
    saveSentence(d.lang, file, good && !drill, drill || r.advice.key === 'unsure' ? null : r.cmp.range);
    if (drill) s.tries++;
    else {
      if (r.advice.key !== 'unsure') { saveTake(d.owner, `S:${file}`, r.x, today()); s.first ||= r; } // a take that may be other words is no mark to compare with
      if (s.stage === 'first') { s.queue = good ? [] : weakPhrases(ref, data.units, r.x, r.cmp, s.parts, d.lang); }
      if (s.stage === 'last' || good) s.back = finishSentence(d.lang, file, good);
    }
    if (good) d.player.chime();
  }
  paint();
}

// Moves the loop on. Playing the phrase straight away saves a tap; the tap that led here allows it.
function go(stage, k = 0) {
  d.player.stop();
  Object.assign(s, { stage, k, tries: 0, take: null, error: null });
  if (stage === 'drill' && !s.queue.length) s.queue = s.parts;
  paint();
  hear();
}
// Another native reading the same words: the loop starts again, as the melody and the phrases differ.
function otherVoice() {
  d.player.stop();
  Object.assign(s, { voice: (s.voice + 1) % s.clip.voices.length, stage: 'first', k: 0, tries: 0, queue: [], take: null, first: null, error: null });
  s.parts = phrasesOf(model());
  paint();
  hear();
}
const goOn = () => (drilling() && s.k + 1 < s.queue.length ? go('drill', s.k + 1) : go('last'));

async function hear(rate = 1) {
  const mine = s, at = view, { units } = melody(), whole = !drilling(), from = whole ? 0 : Math.max(0, units[0][1] - 0.06);
  let x;
  try { x = await clipSamples(d.player, model()); } catch { if (s === mine) { s.error = 'Không tải được câu mẫu. Kiểm tra mạng rồi bấm Nghe mẫu.'; paint(); } return; }
  if (s !== mine || view !== at || s.phase !== 'idle') return;
  const done = d.player.playClip(whole ? x : x.slice(Math.round(from * SR), Math.round((units.at(-1)[2] + 0.06) * SR)), SR, rate), clip = d.player.clip;
  let live = true;
  const tick = () => { if (!live) return; at.seek(from + (clip?.audio.currentTime ?? 0)); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  await done;
  live = false;
  at.seek(-1);
}

const dayText = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' });
const finished = () => !!s.take?.cmp && !drilling() && (s.stage === 'last' || s.take.advice.key === 'good');

function message() {
  const { units } = melody(), t = s.take, tag = LANG_TAG[d.lang];
  if (s.error) return ['Chưa thu được', esc(s.error)];
  if (s.phase === 'recording') return ['Đang nghe bạn nói', `Nói cả ${drilling() ? 'cụm' : 'câu'}. App tự dừng khi bạn im lặng.`];
  if (s.phase === 'busy') return ['Đang so với người mẫu', ''];
  if (t?.blocked) return ['Chưa dùng được bản thu này', t.blocked.map((k) => QUALITY_TEXT[k]).join(' ')];
  if (t?.cmp) return drilling() ? phraseText(t.advice, units, tag) : adviceText(t.advice, units, tag);
  if (drilling()) return ['Tập riêng cụm này', `Cụm ${s.k + 1} trên ${s.queue.length}. Nghe rồi nói theo, liền một hơi.`];
  if (s.stage === 'last') return ['Giờ nói lại cả câu', 'Ghép các cụm vừa tập vào câu, giữ những chỗ lên xuống.'];
  return ['Nghe, rồi nói cả câu', `Chữ đứng cao là lên giọng, chữ to là nói mạnh. Nghĩa: ${esc(s.clip.vi)}`];
}

// The next step of the loop, one main button at a time.
function actions() {
  if (s.phase !== 'idle') return '';
  const btn = (id, text, main) => `<button type="button" class="btn${main ? '' : ' alt'}" id="${id}">${text}</button>`;
  const slow = btn('slow', 'Nghe chậm', false), other = s.clip.voices.length > 1 ? btn('voice', 'Giọng khác', false) : '';
  if (finished()) return `${other}${s.parts.length > 1 ? btn('drill', 'Tập từng cụm', false) : ''}${s.next ? `<a class="btn" id="next" href="#/${d.lang}/sentence/${s.next.file.slice(3, -4)}">Câu tiếp theo</a>` : ''}`;
  if (drilling()) { const ok = s.take?.advice?.key === 'good' || s.tries >= ENOUGH; return `${slow}${btn('on', s.k + 1 < s.queue.length ? 'Cụm tiếp theo' : 'Nói lại cả câu', ok)}`; }
  if (s.stage === 'last' || s.parts.length < 2) return slow;
  return s.take?.cmp ? `${slow}${btn('drill', s.take.cmp.sure ? `Tập ${s.queue.length} cụm yếu nhất` : 'Tập từng cụm', true)}` : `${slow}${other}${btn('drill', 'Tập từng cụm trước', false)}`;
}

// Before and after, to be heard. The numbers are reported as they are, better or not.
function change() {
  const t = s.take, before = s.old || (s.first && s.first !== t), e = getSentences(d.lang)[s.clip.file] || {};
  const from = s.old ? e.range : s.first !== t ? s.first?.cmp.range : null, st = (v) => v.toFixed(1).replace('.', ',');
  const days = s.back?.due && Math.round((new Date(s.back.due) - new Date(today())) / 864e5);
  return `<div class="say-change">${before ? `<div class="voice-hear"><button type="button" id="hear-first">Nghe ${s.old ? `lần đầu, ${dayText(s.old.day)}` : 'lượt đầu'}</button><button type="button" id="hear-last"><i class="k-you"></i>Nghe lượt vừa rồi</button></div>` : ''}
    <p>${from ? `Giọng lên xuống: ${s.old ? 'lần đầu' : 'lượt đầu'} ${st(from)} nửa cung, vừa rồi ${st(t.cmp.range)}, người mẫu ${st(t.cmp.refRange)}. ` : ''}${days > 0 ? `Câu này quay lại sau ${days} ngày.` : ''}</p></div>`;
}

function details(c) {
  const share = Math.round((100 * c.range) / c.refRange);
  return `<details class="say-more"><summary>Xem thêm</summary>
    <p>Độ lên xuống của bạn ${c.range.toFixed(1).replace('.', ',')} nửa cung, bằng ${share}% người mẫu. ${c.tempo > 1.1 ? `Bạn nói chậm hơn ${Math.round((c.tempo - 1) * 100)}%.` : c.tempo < 0.9 ? `Bạn nói nhanh hơn ${Math.round((1 - c.tempo) * 100)}%.` : 'Tốc độ khớp với mẫu.'} ${c.extraPauses ? `Ngắt thừa ${c.extraPauses} chỗ.` : 'Không ngắt thừa.'}</p>
    <p>Hai người bản xứ đọc cùng một câu cũng lên xuống khác nhau. Góp ý này so với đúng người mẫu bạn đang nghe.</p>
    <p>${esc(s.clip.vi)}</p></details>`;
}

const controls = () => {
  const rec = s.phase === 'recording', busy = s.phase === 'busy';
  return `<button type="button" class="say-side" id="hear" ${rec || busy ? 'disabled' : ''}>${ICON.speaker}<span>Nghe mẫu</span></button>
    <button type="button" class="say-rec" id="rec" data-phase="${s.phase}" ${busy ? 'disabled' : ''}>${rec ? 'Dừng' : s.take ? 'Nói lại' : 'Nói'}</button>
    <button type="button" class="say-side" id="mine" ${!s.take || rec || busy ? 'disabled' : ''}>${ICON.replay}<span>Nghe bạn</span></button>`;
};
function paintControls() {
  document.querySelector('.say-ctl').innerHTML = controls();
  const [title, body] = message();
  document.querySelector('.say-msg').innerHTML = `<h1>${title}</h1><p>${body}</p>`;
  wire();
}

// First take, each phrase to drill, last take.
function steps() {
  if (s.parts.length < 2) return '';
  const n = (s.queue.length || Math.min(3, s.parts.length)) + 2, at = finished() ? n : s.stage === 'first' ? 0 : drilling() ? s.k + 1 : n - 1;
  return `<div class="step-bar" role="progressbar" aria-label="Tiến độ câu này" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${at}">${Array.from({ length: n }, (_, i) => `<span class="${i < at ? 'done' : i === at ? 'cur' : ''}"></span>`).join('')}</div>`;
}

function paint() {
  const root = document.getElementById('sentence');
  if (!root) return;
  const back = `<a class="bar-back" href="#/${d.lang}" aria-label="Về Hôm nay">${ICON.prev}</a>`;
  if (!s.clip) { root.innerHTML = `<header class="bar">${back}<span class="bar-title">Tập câu</span><span></span></header><div class="say-msg"><h1>Chưa tải được câu mẫu</h1><p>Kết nối mạng một lần để tải, sau đó dùng được khi không có mạng.</p></div>`; return; }
  const [title, body] = message(), c = s.take?.cmp, key = s.take?.advice?.key || (s.take?.blocked ? 'blocked' : '');
  root.innerHTML = `
    <header class="bar">${back}<span class="bar-title">Tập câu</span>
      ${s.next ? `<a class="say-next" href="#/${d.lang}/sentence/${s.next.file.slice(3, -4)}">Câu khác</a>` : '<span></span>'}</header>
    ${steps()}
    <div class="say-stage" lang="${LANG_TAG[d.lang]}"></div>
    <div class="say-msg" id="say-msg" data-stage="${s.stage}" data-key="${key}"><div aria-live="polite"><h1>${title}</h1><p>${body}</p></div>
      ${finished() ? change() : ''}<div class="say-acts">${actions()}</div>${c && !drilling() ? details(c) : ''}</div>
    <div class="say-ctl">${controls()}</div>`;
  const stage = root.querySelector('.say-stage');
  view = mountMelody(stage, melody(), { lang: d.lang, height: stage.clientHeight - 24, user: c?.user, bad: s.take?.advice?.unit ?? undefined });
  wire();
}

function wire() {
  const on = (id, f) => { const b = document.getElementById(id); if (b) b.onclick = f; };
  const play = (x) => x && d.player.playSamples(x, SR);
  on('hear', () => hear());
  on('slow', () => hear(SLOW_RATE));
  on('voice', otherVoice);
  on('rec', record);
  on('mine', () => play(s.take?.x));
  on('drill', () => { if (finished()) s.queue = s.parts; go('drill'); });
  on('on', goOn);
  on('hear-first', () => play(s.old?.samples || s.first?.x));
  on('hear-last', () => play(s.take?.x));
}
