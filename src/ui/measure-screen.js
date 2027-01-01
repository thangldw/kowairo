// The voice check: ear, two native sentences, words (only with the phoneme model), free speech.
// Results are kept after every step, so it can be left and picked up again the same day.
import { saveCheckTake } from '../audio/takes.js';
import { MELODY } from '../data/melody.js';
import { PROBE } from '../data/probe.js';
import { N_POINTS } from '../dsp/contour.js';
import { resample } from '../dsp/resample.js';
import { buildLevels } from '../scoring/profile.js';
import { buildTemplate } from '../scoring/template.js';
import { voiceReport } from '../scoring/voice.js';
import { getVoiceChecks, getVoiceDraft, getVoiceHz, markDayDone, patchVoiceCheck, saveVoiceCheck, saveVoiceDraft, saveVoiceHz, saveVoiceSkipped, today } from '../store.js';
import { clipsOf, clipUrl } from './clip-audio.js';
import { ICON, micErrorText, QUALITY_TEXT } from './common.js';
import { judge, PROMPTS } from './free-screen.js';
import { mountMelody, playAlong } from './melody.js';
import { esc, wordHtml } from './notation.js';
import { endSentence, startSentence } from './sentence-take.js';

const LANG_TAG = { ja: 'ja', zh: 'zh-CN', en: 'en' }, MIN_FREE_SEC = 6;
let d = null, s = null, view = null;

// deps: { lang, recorder, player, driver, item(id), owner, beginnerHref, doneHref, judgeWord|null, mode: 'full'|'words'|'ear', earItems }
export function renderMeasure($app, deps) {
  d = deps;
  const p = PROBE[d.lang], draft = d.mode === 'full' ? getVoiceDraft(d.lang, PROBE.version) : null;
  const words = d.judgeWord ? p.words.map((id) => ({ kind: 'word', id })) : [];
  const steps = d.mode === 'words' ? words
    : d.mode === 'ear' ? d.earItems.map((id) => ({ kind: 'ear', id }))
    : [...p.ears.map((id) => ({ kind: 'ear', id })), ...p.clips.map((file) => ({ kind: 'clip', file })), ...words, { kind: 'free' }];
  s = { steps, at: 0, phase: 'idle', note: null, q: null, r: { ears: [], clips: [], words: [], sounds: null, free: null, ...draft?.r }, begun: d.mode !== 'full' };
  if (draft && draft.steps === steps.length) { s.at = Math.min(draft.at, steps.length - 1); s.resumed = s.at > 0; }
  else if (draft) s.r = { ears: [], clips: [], words: [], sounds: null, free: null };
  $app.innerHTML = '<div class="say-screen" id="measure"></div>';
  s.vi = {};
  const mine = s;
  clipsOf(d.lang).then((list) => { for (const c of list) mine.vi[c.file] = c.vi; if (s === mine && step()?.kind === 'clip' && s.phase === 'idle') paint(); });
  paint();
}

export function leaveMeasure() { s = null; view = null; }
export const repaintMeasure = () => { if (s && s.phase !== 'recording') paint(); };
const step = () => (s.begun ? s.steps[s.at] : null);

function advance() {
  s.at++;
  Object.assign(s, { phase: 'idle', note: null, q: null, asked: false });
  if (s.at >= s.steps.length) return finish();
  if (d.mode === 'full') saveVoiceDraft(d.lang, { probe: PROBE.version, at: s.at, steps: s.steps.length, r: s.r });
  paint();
}

function finish(beginner = false) {
  d.player.stop();
  const { r } = s, any = r.ears.length || r.clips.length || r.words.length || r.free;
  if (d.mode === 'ear') { s.phase = 'done'; markDayDone(); return paint(); }
  if (d.mode === 'words') {
    const last = getVoiceChecks(d.lang).at(-1);
    patchVoiceCheck(d.lang, { words: r.words, sounds: r.sounds, levels: buildLevels({ ...last, words: r.words, sounds: r.sounds }, d.lang) });
  } else if (any) { saveVoiceCheck(d.lang, { probe: PROBE.version, day: today(), ...r, levels: buildLevels(r, d.lang) }); markDayDone(); }
  if (beginner) { saveVoiceSkipped(d.lang); saveVoiceDraft(d.lang, null); }
  location.hash = beginner ? d.beginnerHref : any ? d.doneHref : `#/${d.lang}`;
}

// ---------- listening ----------

const template = (item, id) => buildTemplate(d.driver.units(item, id), N_POINTS, d.driver.smoothing);
function askEar(item) {
  const exp = d.driver.expectedId(item), far = (id) => [...id].filter((c, i) => c !== exp[i]).length;
  const others = d.driver.candidateIds(item).filter((id) => id !== exp).map((id) => ({ id, k: far(id) + Math.random() })).sort((a, b) => a.k - b.k).slice(0, 2).map((o) => o.id);
  const options = [exp, ...others].sort(() => Math.random() - 0.5);
  return { options, answer: options[Math.floor(Math.random() * options.length)], picked: null, heard: false };
}
function hum() {
  const tpl = template(d.item(step().id), s.q.answer);
  d.player.hum(tpl.raw, tpl.totalDur * d.driver.unitSec, Math.min(300, Math.max(90, getVoiceHz() || 150)));
  if (!s.q.heard) { s.q.heard = true; paint(); }
}
export function curve(tpl) {
  const n = tpl.st.length, y = (v) => 30 - Math.max(-5.5, Math.min(5.5, v)) * 4.2;
  return `<svg class="ear-curve" viewBox="0 0 120 60" aria-hidden="true">${tpl.edges.slice(1).map(([e]) => `<line x1="${6 + e * 108}" y1="4" x2="${6 + e * 108}" y2="56"/>`).join('')}<polyline points="${Array.from(tpl.st, (v, i) => `${(6 + (108 * i) / (n - 1)).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/></svg>`;
}
function pickEar(id) {
  if (s.q.picked) return;
  s.q.picked = id;
  s.r.ears.push(id === s.q.answer);
  if (id === s.q.answer) d.player.chime();
  paint();
}

// ---------- speaking ----------

async function record() {
  if (s.phase === 'recording') return end();
  if (s.phase !== 'idle') return;
  d.player.stop();
  const mine = s, st = step(), onLevel = (rms) => document.getElementById('rec')?.style.setProperty('--level', Math.min(1, rms * 8).toFixed(3));
  s.note = null; s.phase = 'starting';
  try {
    if (st.kind === 'clip') await startSentence({ recorder: d.recorder, view: () => view, data: MELODY[st.file], baseHz: getVoiceHz(), onLevel, onEnd: end });
    else await d.recorder.start({ onLevel, onAutoStop: end, endpoint: st.kind === 'free' ? { silenceMs: 3000, maxMs: 40000 } : undefined });
  } catch (e) { if (s === mine) { s.phase = 'idle'; s.note = micErrorText(e); s.noMic = true; paint(); } return; }
  if (s !== mine) return d.recorder.release();
  s.phase = 'recording'; s.noMic = false;
  paint();
}

async function end() {
  if (s?.phase !== 'recording') return;
  const mine = s, st = step();
  s.phase = 'busy';
  paint();
  let problem = null;
  try {
    if (st.kind === 'clip') {
      const r = await endSentence({ recorder: d.recorder, player: d.player, file: st.file, data: MELODY[st.file] });
      if (s !== mine) return;
      if (!r || r.blocked) problem = QUALITY_TEXT[r?.blocked[0] || 'no_voice'];
      // Too unlike the clip to be sure it was this sentence. One native in five trips this too, so
      // it only asks once more and takes the second reading as it is.
      else if (!r.cmp.sure && !s.asked) { s.asked = true; problem = 'App chưa chắc bạn vừa nói đúng câu này. Nghe lại rồi nói thêm một lần, lần sau app nhận luôn.'; }
      else {
        const { user, devs, heights, ...c } = r.cmp, round = (v) => (v === null ? null : Math.round(v * 10) / 10);
        s.r.clips.push({ file: st.file, ...c, devs: devs.map(round), heights: heights.map(round), user: user.map(([t, v]) => [+t.toFixed(2), round(v)]) });
        saveVoiceHz(c.medianHz);
        await saveCheckTake(d.owner, today(), st.file, r.x);
      }
    } else {
      const take = await d.recorder.stop();
      if (!take || s !== mine) return;
      await new Promise((r) => setTimeout(r, 30));
      const x = resample(take.samples, take.sampleRate, 16000);
      if (st.kind === 'word') {
        const r = await d.judgeWord(d.item(st.id), x);
        if (s !== mine) return;
        if (r.blocked) problem = QUALITY_TEXT[r.blocked];
        else {
          s.r.words.push(r.verdict);
          const n = s.r.sounds || { ok: 0, n: 0 };
          s.r.sounds = { ok: n.ok + r.sounds.filter((v) => v.ok).length, n: n.n + r.sounds.length };
        }
      } else {
        const r = voiceReport(x, 16000);
        if (!r || r.speakSec < MIN_FREE_SEC) problem = 'Bản thu hơi ngắn. Nói khoảng mười giây trở lên.';
        else { s.r.free = judge(r, d.lang).map(({ key, label, state, advice }) => ({ key, label, state, advice })); await saveCheckTake(d.owner, today(), 'free', x); }
      }
    }
  } catch (e) { problem = `Chưa xử lý được bản thu (${e.message}).`; }
  if (s !== mine) return;
  if (!problem) return advance();
  s.phase = 'idle';
  s.note = problem;
  paint();
}

// ---------- drawing ----------

const recButton = () => { const rec = s.phase === 'recording', busy = s.phase === 'busy'; return `<button type="button" class="say-rec" id="rec" data-phase="${s.phase}" ${busy ? 'disabled' : ''}>${rec ? 'Dừng' : busy ? 'Đang xem' : 'Nói'}</button>`; };

function paint() {
  const root = document.getElementById('measure');
  if (!root || !s) return;
  const st = step(), idle = s.phase === 'idle', full = d.mode === 'full';
  const bar = `<header class="bar"><a class="bar-back" href="#/${d.lang}${d.mode === 'words' ? '/voice' : ''}" aria-label="Để sau">${ICON.prev}</a>
    <span class="bar-title">${d.mode === 'ear' ? 'Luyện tai' : 'Đo giọng'}</span>${full && s.phase !== 'recording' ? '<button type="button" class="say-next" id="beginner">Tôi mới bắt đầu</button>' : '<span></span>'}</header>
    ${st ? `<div class="step-bar" role="progressbar" aria-label="Tiến độ" aria-valuemin="0" aria-valuemax="${s.steps.length}" aria-valuenow="${s.at}">${s.steps.map((_, i) => `<span class="${i < s.at ? 'done' : i === s.at ? 'cur' : ''}"></span>`).join('')}</div>` : ''}`;
  const note = s.note ? `<p class="caution" role="alert">${esc(s.note)}</p>` : '';
  const skip = idle ? `<button type="button" class="say-side" id="skip"><span>${s.noMic ? 'Xem kết quả' : 'Bỏ qua'}</span></button>` : '<span></span>';
  let body;
  if (s.phase === 'done') {
    const right = s.r.ears.filter(Boolean).length;
    body = `<div class="say-stage"></div><div class="say-msg"><h1>Nghe đúng ${right} trên ${s.r.ears.length}</h1><p>${right === s.r.ears.length ? 'Tai bạn phân biệt được cả rồi. Giờ tới lượt miệng.' : 'Tai nghe ra trước thì miệng mới nói đúng. Mai nghe lại nhé.'}</p></div><div class="say-ctl one"><a class="btn" href="#/${d.lang}/today/0">Sang buổi ôn hôm nay</a></div>`;
  } else if (!s.begun) {
    body = `<div class="say-intro"><h1>${s.resumed ? 'Đo tiếp từ chỗ đang dở' : 'Đo giọng của bạn hôm nay'}</h1>
      <p>Khoảng ba phút. App tìm ra điều đáng sửa nhất trong cách nói của bạn và chọn bài theo đó.</p>
      <ol class="say-plan"><li>Nghe bốn giai điệu ngắn</li><li>Nói theo hai câu của người bản xứ</li>${d.judgeWord ? '<li>Đọc tám từ</li>' : ''}<li>Nói tự do nửa phút, bỏ qua cũng được</li></ol>
      <p class="hint">Ngồi chỗ yên tĩnh, dùng micro của máy. Bản thu chỉ nằm trên máy này.</p></div>
      <div class="say-ctl one"><button type="button" class="btn" id="begin">${s.resumed ? 'Đo tiếp' : 'Bắt đầu'}</button></div>`;
  } else if (st.kind === 'ear') {
    const item = d.item(st.id); s.q ||= askEar(item);
    const { q } = s;
    body = `<div class="say-msg first"><h1>${q.picked ? (q.picked === q.answer ? 'Đúng rồi' : 'Chưa đúng') : 'Bạn nghe thấy đường nào?'}</h1><p>${q.picked ? (q.picked === q.answer ? 'Giai điệu vừa rồi đi đúng như vậy.' : 'Đường được tô xanh mới là giai điệu vừa phát.') : 'App ngân một giai điệu không lời. Chọn đường đi lên xuống giống nó.'}</p></div>
      <div class="ear-pick" role="group" aria-label="Ba đường cao độ">${q.options.map((id, i) => `<button type="button" data-ear="${esc(id)}" aria-label="Đường ${i + 1}: ${esc(d.driver.patternName(item, id))}" ${!q.heard || q.picked ? 'disabled' : ''} class="${q.picked ? (id === q.answer ? 'right' : id === q.picked ? 'wrong' : '') : ''}">${curve(template(item, id))}</button>`).join('')}</div>
      <div class="say-ctl one">${q.picked ? '<button type="button" class="btn" id="go">Tiếp</button>' : `<button type="button" class="btn${q.heard ? ' alt' : ''}" id="hum">${q.heard ? 'Nghe lại' : 'Nghe giai điệu'}</button>`}</div>`;
  } else if (st.kind === 'clip') {
    body = `<div class="say-stage" lang="${LANG_TAG[d.lang]}"></div>
      <div class="say-msg" aria-live="polite"><h1>${s.phase === 'recording' ? 'Đang nghe bạn nói' : s.phase === 'busy' ? 'Đã thu xong' : 'Nghe, rồi nói theo'}</h1>${note || `<p>${s.phase === 'recording' ? 'Nói cả câu. App tự dừng khi bạn im lặng.' : `Nghe bao nhiêu lần cũng được. Chữ đứng cao là lên giọng.${s.vi[st.file] ? ` Nghĩa: ${esc(s.vi[st.file])}` : ''}`}</p>`}</div>
      <div class="say-ctl"><button type="button" class="say-side" id="hear" ${idle ? '' : 'disabled'}>${ICON.speaker}<span>Nghe mẫu</span></button>${recButton()}${skip}</div>`;
  } else if (st.kind === 'word') {
    const item = d.item(st.id);
    body = `<div class="say-stage word">${wordHtml(d.lang, item)}<p class="word-gloss">${esc(item.vi)}</p></div>
      <div class="say-msg" aria-live="polite"><h1>Đọc từ này</h1>${note || '<p>Đọc tự nhiên, một lần. Bài này đo giọng bạn nên không có mẫu để nghe trước.</p>'}</div>
      <div class="say-ctl"><span></span>${recButton()}${skip}</div>`;
  } else {
    const [q, vi] = PROMPTS[d.lang][0];
    body = `<div class="say-stage word"><p class="free-q" lang="${LANG_TAG[d.lang]}">${esc(q)}</p><p class="word-gloss">${esc(vi)}</p></div>
      <div class="say-msg" aria-live="polite"><h1>Nói tự do nửa phút</h1>${note || '<p>App đo tốc độ, chỗ ngắt và độ lên xuống, không chấm ngữ pháp. Chưa nói được thì bỏ qua.</p>'}</div>
      <div class="say-ctl"><span></span>${recButton()}${skip}</div>`;
  }
  root.innerHTML = bar + body;
  view = null;
  if (st?.kind === 'clip') {
    const stage = root.querySelector('.say-stage');
    view = mountMelody(stage, MELODY[st.file], { lang: d.lang, height: stage.clientHeight - 24 });
    document.getElementById('hear').onclick = () => playAlong(d.player, clipUrl(st.file), view);
  }
  const on = (id, fn) => { const b = document.getElementById(id); if (b) b.onclick = fn; };
  on('begin', () => { s.begun = true; paint(); });
  on('beginner', () => finish(true));
  on('hum', hum); on('go', advance); on('rec', record);
  on('skip', () => (s.noMic ? finish() : advance()));
  root.querySelectorAll('[data-ear]').forEach((b) => { b.onclick = () => pickEar(b.dataset.ear); });
}
