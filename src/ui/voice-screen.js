// The 30-second voice check: read one passage, see how much of it is heard as intended, which
// sounds give the accent away, how to make them, and where to practise each one. It does not guess
// where the speaker is from. Address: #/voice.

import { soundHow } from '../data/sound-how.js';
import { resample } from '../dsp/resample.js';
import { checkQuality } from '../dsp/quality.js';
import { trackPitch } from '../dsp/pitch.js';
import { soundLabel } from '../scoring/sound-profile.js';
import { typicalError } from '../voice-check.js';
import { dayLabel, ICON, micErrorText, QUALITY_TEXT } from './common.js';
import { judgeRhythm } from './free-screen.js';
import { kowaSays } from './mascot.js';
import { mouthSvg } from './mouth.js';
import { esc } from './notation.js';

const SR = 16000, MIN_SEC = 8;
const PROBLEM = {
  short: 'Bản thu quá ngắn so với đoạn đọc. Hãy đọc hết cả đoạn rồi mới dừng.',
  mismatch: 'App không khớp được bản thu với đoạn này nên chưa chấm. Hãy đọc đúng nguyên văn, ở chỗ yên tĩnh.',
  skipped: 'Có vẻ một đoạn đã bị bỏ qua hoặc đọc vấp, nên điểm sẽ không đúng. Hãy đọc lại cả đoạn một lượt.',
};

const TIMING = { short: 'Bị đọc thiếu nhịp.', long: 'Bị kéo dài quá một nhịp.' };

let deps = null, $root = null;
const s = { phase: 'idle', error: null, out: null, x: null, note: '' };

export function renderVoice($app, d) {
  deps = d; $root = $app;
  Object.assign(s, { phase: 'idle', error: null, out: null, x: null, note: '' });
  paint();
}

export function leaveVoice() {
  if (!deps) return;
  if (s.phase === 'recording') deps.recorder.release();
  s.phase = 'idle';
  deps = null;
}

async function toggle() {
  if (s.phase === 'recording') return finish();
  if (s.phase !== 'idle') return;
  const mine = deps;
  deps.player.stop();
  Object.assign(s, { error: null, out: null, x: null });
  try {
    await deps.recorder.start({
      onLevel: (rms) => document.getElementById('rec')?.style.setProperty('--level', Math.min(1, rms * 8).toFixed(3)),
      onAutoStop: finish,
      endpoint: { silenceMs: 4000, maxMs: 90000 },
    });
  } catch (err) { if (deps === mine) { s.error = micErrorText(err); paint(); } return; }
  // The screen may have been left while the browser asked for the microphone.
  if (deps !== mine) return mine.recorder.release();
  s.phase = 'recording';
  paint();
}

async function finish() {
  if (s.phase !== 'recording') return;
  const mine = deps, still = () => deps === mine && !!document.getElementById('voice');
  s.phase = 'analyzing'; s.note = 'Đang nghe lại bản thu…';
  paint();
  const take = await mine.recorder.stop();
  await new Promise((r) => setTimeout(r, 30));
  try {
    const x = take ? resample(take.samples, take.sampleRate, SR) : new Float32Array(0);
    const blocked = x.length < MIN_SEC * SR ? 'short' : checkQuality(x, trackPitch(x, SR)).blocking[0];
    if (blocked) { if (still()) s.error = PROBLEM[blocked] || QUALITY_TEXT[blocked]; } else {
      const out = await mine.score(x, (i, n) => {
        if (!still()) return;
        s.note = `Đang chấm từng âm, phần ${i + 1} trên ${n}…`;
        const el = document.getElementById('voice-note');
        if (el) el.textContent = s.note;
      });
      if (!still()) return;
      if (out.problem) s.error = PROBLEM[out.problem]; else s.out = out;
      s.x = x;
    }
  } catch (e) { if (still()) s.error = `Chưa chấm được (${e.message}). Thử lại nhé.`; }
  if (!still()) return;
  s.phase = 'idle';
  paint();
  window.scrollTo(0, 0);
}

// ---------- the passage ----------

const sentenceText = (sen) => sen.words.map(([t, , after = '']) => t + after).join(deps.lang === 'en' ? ' ' : '');

// With `ok` (one flag per word) the words that were not heard as intended are marked.
function passageHtml(ok = null) {
  let w = -1;
  const word = ([t, said, after = '']) => {
    w++;
    const inner = deps.lang === 'en' ? esc(t) : /[㐀-鿿]/.test(t) ? `<ruby>${esc(t)}<rt>${esc(deps.lang === 'zh' ? said.replace(/ /g, '') : said)}</rt></ruby>` : esc(t);
    return (ok && !ok[w] ? `<span class="is-off">${inner}</span>` : inner) + esc(after);
  };
  return `<div class="voice-text">${deps.passage.map((sen, i) => `<div class="voice-line">
      <p class="voice-said" lang="${deps.htmlLang}">${sen.words.map(word).join(deps.lang === 'en' ? ' ' : '')}</p>
      <p class="hint">${esc(sen.vi)}</p>
      <button type="button" class="lab-say-btn" data-say="${i}" aria-label="Nghe câu ${i + 1}" ${deps.player.voiceFor(deps.ttsLang) ? '' : 'disabled'}>${ICON.speaker}</button></div>`).join('')}</div>`;
}

// ---------- the result ----------

// The learner's first language inside a Vietnamese sentence.
const speakers = () => ({ vi: 'tiếng Việt', ja: 'tiếng Nhật', en: 'tiếng Anh' })[deps.l1];

function soundHtml(snd) {
  const { lang, l1 } = deps, { how, mouth } = soundHow(lang, snd.key), href = deps.drillHref(snd.key);
  // The reason is written in the learner's first language.
  const why = typicalError(l1, lang, snd.key)?.why;
  return `<li data-key="${esc(snd.key)}">
    <h3><span lang="${lang === 'zh' ? 'vi' : deps.htmlLang}">${esc(soundLabel(lang, snd.key))}</span> <small>chưa đúng ${snd.wrong} trên ${snd.n} lần</small>
      ${snd.typical ? `<span class="voice-tag">Hay gặp ở người nói ${speakers()}</span>` : ''}</h3>
    <p>Ở: <span lang="${deps.htmlLang}">${snd.words.slice(0, 5).map(esc).join(', ')}</span>.${snd.timing ? ` ${TIMING[snd.timing]}` : ''}${snd.heard.length ? ` App nghe ra ${lang === 'en' ? snd.heard.map((h) => `/${esc(h)}/`).join(', ') : snd.heard.map(esc).join(', ')}.` : snd.timing ? '' : ' App nghe chưa rõ âm này.'}</p>
    ${how ? `<p><b>Cách nói:</b> ${esc(how)}</p>` : ''}
    ${why ? `<p class="hint" lang="${l1}">${esc(why)}</p>` : ''}
    ${mouth ? `<details class="lab-mouth"><summary>Xem khẩu hình</summary>${mouthSvg(mouth)}</details>` : ''}
    ${href ? `<a class="start alt small" href="${href}">Luyện âm này</a>` : ''}</li>`;
}

function resultHtml() {
  const o = s.out, { lang } = deps, typical = Math.round(100 * o.typical), diff = o.previous ? o.score - o.previous.score : 0;
  const rhythm = judgeRhythm(o.npvi);
  return `<section id="voice-result" data-score="${o.score}">
    ${kowaSays(!o.sounds.length ? 'App nghe đúng mọi âm trong đoạn này!' : diff > 0 ? `Tăng ${diff} điểm so với lần trước rồi đó!` : 'Mỗi lần chọn một âm để sửa thôi, mình đi từ âm đầu danh sách nhé.', !o.sounds.length || diff > 0 ? 'happy' : 'cheer')}
    <h1>Kết quả kiểm tra giọng</h1>
    <p class="voice-score"><b>${o.score}%</b><span>số âm app nghe đúng ý (${o.right} trên ${o.total})</span></p>
    ${o.previous ? `<p>Lần trước (${esc(dayLabel(o.previous.day))}): ${o.previous.score}%.</p>` : ''}
    <p class="hint">Đây là thước đo riêng của app để so bạn với chính bạn, không phải thang điểm chuẩn; người bản ngữ đọc cũng không đạt đủ 100%. App chưa chấm ${lang === 'ja' ? 'cao độ và ngữ điệu' : lang === 'en' ? 'trọng âm và ngữ điệu' : 'ngữ điệu cả câu'} trong bài này.</p>
    ${o.sounds.length ? `<h2>Âm làm lộ giọng nhất</h2>
      ${typical ? `<p>${typical}% số âm chưa đúng thuộc nhóm người nói ${speakers()} hay sai.</p>` : ''}
      <ol class="voice-sounds">${o.sounds.map(soundHtml).join('')}</ol>
      ${o.more ? `<p class="hint">Còn ${o.more} âm khác bị sai ít hơn. App đã ghi lại và sẽ đưa vào buổi luyện hằng ngày.</p>` : ''}` : ''}
    ${rhythm ? `<h2>Nhịp</h2><ul class="free-rows"><li class="${rhythm.state}"><span class="free-value">${esc(rhythm.value)}</span><span class="free-advice">${esc(rhythm.advice)}</span></li></ul>` : ''}
    <h2>Đoạn bạn vừa đọc</h2>
    <p class="hint">Từ được tô là từ có âm chưa đúng. Bấm loa để nghe giọng mẫu của máy.</p>
    ${passageHtml(o.words)}
    <p class="lab-start"><button type="button" class="start alt" id="voice-replay">Nghe lại giọng bạn</button></p>
  </section>`;
}

// Before the model is on this device: say what will be downloaded, and only start on a press.
function setupHtml() {
  if (!deps.supported) return '<p class="caution">Trình duyệt này chưa chạy được model chấm âm. Hãy thử trình duyệt mới hơn hoặc bản cài trên máy tính.</p>';
  return `<section class="profile" id="voice-setup">
    <h2>Bật chấm từng âm trước đã</h2>
    <p id="voice-status">${deps.ownModel ? `Tiếng Trung cần model ${deps.megabytes} MB tự tạo trên máy bằng Tao-model-tieng-Trung.command (bản Mac).`
      : deps.bundled ? 'Model đã có sẵn trong app, lần bật đầu mất vài giây để nạp.' : `App tải một model nhận dạng âm (${deps.megabytes} MB, một lần, nên dùng Wi-Fi).`} Model chạy ngay trên máy; bản thu không rời khỏi máy.</p>
    <progress id="voice-bar" value="0" max="1" hidden></progress>
    <p><button type="button" class="start" id="voice-enable">${deps.bundled || deps.ownModel ? 'Bật' : `Bật (tải ${deps.megabytes} MB)`}</button></p></section>`;
}

async function enable() {
  const mine = deps, btn = document.getElementById('voice-enable'), bar = document.getElementById('voice-bar'), status = document.getElementById('voice-status');
  btn.disabled = true; bar.hidden = false; status.textContent = 'Đang tải model…';
  try {
    await mine.enable((got, total) => { bar.value = total ? got / total : 0; status.textContent = `Đang tải model: ${Math.round(got / 1e6)}${total ? ` / ${Math.round(total / 1e6)}` : ''} MB`; });
    if (deps === mine) paint();
  } catch (e) { btn.disabled = false; bar.hidden = true; status.textContent = `Không bật được model (${e.message}). Kiểm tra mạng rồi thử lại.`; }
}

function paint() {
  const ready = deps.supported && deps.ready(), last = deps.history().at(-1), busy = s.phase === 'analyzing';
  $root.innerHTML = `<div class="practice voice" id="voice" data-phase="${s.phase}">
    <header class="bar"><a class="bar-back" href="${deps.backHref}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">Kiểm tra giọng</span><span></span></header>
    <main class="lesson">
      ${s.out ? resultHtml() : `<h1>Kiểm tra giọng 30 giây</h1>
        <p>Đọc to cả đoạn dưới đây một lượt, tốc độ tự nhiên. App nghe từng âm rồi chỉ ra những âm làm lộ giọng của bạn và cách sửa. App không đoán bạn là người nước nào.</p>
        ${last ? `<p class="hint">Lần gần nhất (${esc(dayLabel(last.day))}): ${last.score}%.</p>` : ''}
        ${s.error ? `<p class="caution" id="voice-error">${esc(s.error)}</p>` : ''}
        ${ready ? '' : setupHtml()}
        ${passageHtml()}`}
      <p class="hint" id="voice-note" aria-live="polite">${s.phase === 'recording' ? 'Đang thu. Đọc xong thì bấm Dừng; app cũng tự dừng sau 4 giây im lặng.' : busy ? esc(s.note) : ''}</p>
    </main>
    ${ready ? `<footer class="actions"><button type="button" class="rec" id="rec" aria-pressed="${s.phase === 'recording'}" data-phase="${s.phase}" ${busy ? 'disabled' : ''}><span class="rec-core"></span><span class="rec-label">${s.phase === 'recording' ? 'Dừng' : busy ? 'Đang chấm' : s.out ? 'Đọc lại' : 'Thu âm'}</span></button></footer>` : ''}</div>`;
  const on = (id, fn) => document.getElementById(id)?.addEventListener('click', fn);
  on('rec', toggle); on('voice-enable', enable); on('voice-replay', () => deps.player.playSamples(s.x, SR));
  // The model voice would end up in the recording, so it is off while the microphone is on.
  $root.querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', () => { if (s.phase === 'idle') deps.player.speak(sentenceText(deps.passage[Number(b.dataset.say)]).replace(/["“”]/g, ''), deps.ttsLang); }));
}
