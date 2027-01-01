// Shadowing screen: load a reference recording, split it into phrases, speak along with each
// one and see pace, pitch range, pauses and intonation shape against the model.

import { trackPitch } from '../dsp/pitch.js';
import { checkQuality } from '../dsp/quality.js';
import { resample } from '../dsp/resample.js';
import { compareSentence, moveScore } from '../scoring/intonation.js';
import { ANALYSIS_RATE as SR } from '../scoring/analyze.js';
import { compareShadow, referenceContour, segmentPhrases, slice } from '../scoring/shadow.js';
import { drawChart } from './chart.js';
import { ICON, QUALITY_TEXT, micErrorText } from './common.js';
import { esc } from './notation.js';
import { ASR_MB, transcribe } from '../asr/tinyasr.js';
import { getShadow, saveShadow, shadowStars } from '../store.js';
import { announceBadges } from './badges-ui.js';
import { celebrate, toast } from './celebrate.js';

const MAX_REF_SEC = 180;

// The reference survives navigation within a session; it is never stored or uploaded.
const RATES = [0.6, 0.75, 0.9, 1];
const LOOP_REPS = 6;
let playToken = 0; // bumping it cancels a running playback loop

const s = { ref: null, sel: 0, step: 0, rate: 1, loop: false, phase: 'idle', cmp: null, take: null, blocked: null, error: null, saved: null, today: 0 };
const starsText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
// Progress is kept for library clips only (imported audio is not stored): one entry per phrase.
const keyOf = () => (s.ref?.file ? `${s.ref.file}#${s.sel}` : null);

// A graded routine per phrase: understand, rehearse silently, speak along, then reproduce.
// Only the last step is recorded and compared; the earlier ones build up to it.
const STEPS = [
  { name: 'Nghe hiểu', hint: 'Bấm Nghe mẫu vài lần, giảm tốc độ nếu chưa nghe kịp. Chỉ nghe: nắm nghĩa của câu, chỗ nhanh, chỗ chậm, chỗ lên giọng và chỗ ngắt.' },
  { name: 'Nhẩm thầm', hint: 'Bấm Nghe mẫu và nhắc lại trong đầu, không phát ra tiếng, bám sát ngay sau giọng mẫu.' },
  { name: 'Nói cùng mẫu', hint: 'Bật Lặp, bấm Nghe mẫu và nói thành tiếng cùng lúc, chậm hơn mẫu nửa nhịp; khoảng lặng sau mỗi lượt là để bạn tự nói lại. Khi theo kịp thì tăng tốc độ. Bắt chước tốc độ, chỗ nhấn và chỗ ngắt; chưa cần để ý nghĩa.' },
  { name: 'Tự nói và so', hint: 'Bấm Thu âm và tự nói lại câu đó như chính bạn đang nói với người nghe. App so giọng bạn với mẫu.' },
];
let deps = null, $root = null;

function stopPlayback() {
  playToken++;
  deps?.player.stop();
  const label = document.querySelector('#ref-play span');
  if (label) label.textContent = 'Nghe mẫu';
}

// Plays the selected phrase at the chosen speed. In loop mode it repeats, leaving a silence as
// long as the phrase after each pass so the learner can say it back.
async function playReference(p) {
  const label = document.querySelector('#ref-play span');
  if (label?.textContent === 'Dừng') return stopPlayback();
  const token = ++playToken;
  const clip = slice(s.ref.x, SR, p);
  if (label) label.textContent = 'Dừng';
  for (let i = 0; i < (s.loop ? LOOP_REPS : 1); i++) {
    await deps.player.playClip(clip, SR, s.rate);
    if (token !== playToken) return;
    if (s.loop && i < LOOP_REPS - 1) {
      await new Promise((r) => setTimeout(r, ((p.end - p.start) / s.rate) * 1000 + 300));
      if (token !== playToken) return;
    }
  }
  stopPlayback();
}

export function leaveShadow() {
  if (!deps) return;
  stopPlayback();
  deps.recorder.release();
  s.phase = 'idle';
}

export function renderShadow($app, d) {
  deps = d;
  $root = $app;
  paint();
}

export function repaintShadow() {
  if ($root && document.getElementById('shadow')) paint();
}

function loadReference(x, name) {
  const phrases = segmentPhrases(x, SR);
  if (!phrases.length) { s.error = 'Không tìm thấy đoạn nói nào trong audio này. Thử file khác hoặc thu lại ở chỗ yên tĩnh hơn.'; return; }
  Object.assign(s, { ref: { x, name, phrases }, sel: 0, step: 0, cmp: null, take: null, blocked: null, error: null, saved: null });
}

// The bundled library: native clips with their text and a Vietnamese translation (audio/shadow/library.json).
let library = null;
async function loadLibrary() {
  if (library) return;
  try { const r = await fetch('audio/shadow/library.json'); library = r.ok ? await r.json() : { clips: {} }; } catch { library = { clips: {} }; }
  if (!s.ref && document.getElementById('shadow')) paint();
}

async function onLibrary(clip) {
  const r = await fetch(`audio/shadow/${clip.file}`);
  await onFile({ name: 'Thư viện', arrayBuffer: () => r.arrayBuffer() }, { text: clip.text, vi: clip.vi, file: clip.file });
}

async function onFile(file, extra = {}) {
  s.error = null;
  s.phase = 'loading';
  paint();
  try {
    const audio = await deps.player.context().decodeAudioData(await file.arrayBuffer());
    const len = Math.min(audio.length, Math.round(MAX_REF_SEC * audio.sampleRate));
    const mono = new Float32Array(len);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const ch = audio.getChannelData(c);
      for (let i = 0; i < len; i++) mono[i] += ch[i] / audio.numberOfChannels;
    }
    loadReference(resample(mono, audio.sampleRate, SR), file.name);
    if (s.ref) Object.assign(s.ref, extra);
  } catch {
    s.error = 'Không đọc được file này. Dùng file mp3, m4a hoặc wav.';
  }
  s.phase = 'idle';
  paint();
}

function phrase() {
  const p = s.ref.phrases[s.sel];
  if (p.contour === undefined) p.contour = referenceContour(slice(s.ref.x, SR, p), SR);
  return p;
}

async function record(asReference) {
  const { recorder, player } = deps;
  if (s.phase === 'recording' || s.phase === 'recording-ref') return finish();
  if (s.phase !== 'idle') return;
  stopPlayback();
  s.error = null;
  const p = asReference ? null : phrase();
  try {
    await recorder.start({
      onLevel: (rms) => document.getElementById('rec')?.style.setProperty('--level', Math.min(1, rms * 8).toFixed(3)),
      onAutoStop: finish,
      endpoint: asReference
        ? { silenceMs: 4000, maxMs: 60000 }
        : { silenceMs: 1200, maxMs: ((p.end - p.start) * 2 + 3) * 1000 },
    });
  } catch (err) {
    s.error = micErrorText(err);
    paint();
    return;
  }
  s.phase = asReference ? 'recording-ref' : 'recording';
  if (!asReference) Object.assign(s, { cmp: null, blocked: null });
  paint();
}

async function finish() {
  const asReference = s.phase === 'recording-ref';
  if (s.phase !== 'recording' && !asReference) return;
  s.phase = 'analyzing';
  paint();
  const take = await deps.recorder.stop();
  if (!take) return;
  await new Promise((r) => setTimeout(r, 30));
  const x = resample(take.samples, take.sampleRate, SR);
  if (asReference) loadReference(x, 'Bản thu bằng micro');
  else {
    const q = checkQuality(x, trackPitch(x, SR));
    s.take = take;
    s.blocked = q.blocking.length ? q.blocking : null;
    s.cmp = s.blocked ? null : compareShadow(phrase().contour, x, SR);
    // The curves are drawn from the fit; the score needs range, which that fit scales away.
    if (s.cmp) {
      const model = slice(s.ref.x, SR, phrase());
      s.cmp.shape = moveScore(compareSentence(model, [['', 0, model.length / SR, 0]], x) || { range: s.cmp.range, refRange: 1, follow: 0 });
    }
    if (!s.blocked && !s.cmp) s.blocked = ['no_voice'];
    if (s.cmp) {
      s.today++;
      s.saved = saveShadow(deps.lang, keyOf(), s.cmp.shape);
      if (s.saved.record) { celebrate(); toast(`<b>Kỷ lục mới cho câu này: ${s.cmp.shape}/100</b>`); }
      announceBadges();
    }
  }
  s.phase = 'idle';
  paint();
}

const pct = (v) => `${Math.round(Math.abs(v - 1) * 100)}%`;

function measures(c) {
  const tempo = c.tempo > 1.1 ? `Chậm hơn mẫu ${pct(c.tempo)}` : c.tempo < 0.9 ? `Nhanh hơn mẫu ${pct(c.tempo)}` : 'Khớp với mẫu';
  const range = c.range < 0.7 ? `Giọng bạn đều hơn mẫu: chỉ lên xuống bằng ${Math.round(c.range * 100)}% của mẫu`
    : c.range > 1.4 ? `Lên xuống nhiều hơn mẫu ${pct(c.range)}` : 'Tương đương mẫu';
  const pauses = c.pauses.take === c.pauses.ref ? (c.pauses.ref ? `Ngắt ${c.pauses.ref} lần, giống mẫu` : 'Nói liền một hơi, giống mẫu')
    : `Bạn ngắt ${c.pauses.take} lần, mẫu ngắt ${c.pauses.ref} lần`;
  const stars = shadowStars(c.shape), saved = s.saved;
  return `
    <p class="take-stars" aria-label="${stars} trên 3 sao"><span class="stars">${starsText(stars)}</span>
      ${saved && keyOf() ? `<span class="hint">Cao nhất ${saved.best}/100${saved.record ? ', kỷ lục mới' : ''}</span>` : ''}
      ${stars < 3 ? `<span class="hint">${stars === 0 ? 'Đạt 60 để có sao đầu tiên: cho giọng lên xuống nhiều hơn.' : `Còn ${[60, 75, 88][stars] - c.shape} điểm nữa là thêm một sao.`}</span>` : `<span class="hint">Đủ ba sao. ${s.rate < 1 ? 'Thử lại ở tốc độ thật.' : 'Sang câu tiếp theo.'}</span>`}</p>
    <dl class="measures">
      <div><dt>Ngữ điệu</dt><dd><span class="fit-bar"><span style="--fit:${c.shape}%"></span></span> ${c.shape}/100</dd></div>
      <div><dt>Tốc độ</dt><dd>${tempo}</dd></div>
      <div><dt>Độ lên xuống</dt><dd>${range}</dd></div>
      <div><dt>Ngắt nghỉ</dt><dd>${pauses}</dd></div>
    </dl>`;
}

function paint() {
  const busy = s.phase !== 'idle';
  const clips = library?.clips?.[deps.lang] || [];
  const done = getShadow(deps.lang);
  // Per clip: the best stars over its phrases and the number of takes.
  const clipProgress = (file) => {
    const es = Object.entries(done).filter(([k]) => k.startsWith(`${file}#`)).map(([, e]) => e);
    return es.length ? { stars: Math.max(...es.map((e) => shadowStars(e.best))), n: es.reduce((a, e) => a + e.n, 0) } : null;
  };
  const head = `
    <header class="bar">
      <a class="bar-back" href="${deps.backHref}" aria-label="Về trang chính">${ICON.prev}</a>
      <span class="bar-title">Shadowing</span><span></span>
    </header>`;
  const err = s.error ? `<p class="caution">${esc(s.error)}</p>` : '';

  if (!s.ref) {
    $root.innerHTML = `
      <div class="practice" id="shadow">${head}
        <main class="lesson">
          <h1>Nói theo một người bạn muốn học</h1>
          <p>Chọn một đoạn audio ngắn của người có giọng bạn muốn đạt tới: một MC, một diễn giả, một đồng nghiệp. App cắt nó thành từng câu, bạn nghe và nói theo, rồi xem giọng mình khác mẫu ở đâu.</p>
          <p>Mỗi câu đi qua bốn bước: nghe hiểu, nhẩm thầm, nói cùng lúc với mẫu, rồi tự nói lại và so sánh. Luyện khoảng 10 phút mỗi ngày và lặp lại cùng một đoạn trong hai đến ba tuần hiệu quả hơn một buổi dài.</p>
          <p class="lesson-kind">Audio chỉ được xử lý trên máy bạn, không lưu và không gửi đi. Dùng đoạn dài nhất 3 phút, ít nhạc nền và tiếng ồn.</p>
          ${err}
          <p class="pick">
            <label class="start">${s.phase === 'loading' ? 'Đang đọc file…' : 'Chọn file audio'}<input type="file" id="shadow-file" accept="audio/*,video/mp4" hidden ${busy ? 'disabled' : ''}></label>
            <button type="button" class="start alt" id="ref-mic" ${busy && s.phase !== 'recording-ref' ? 'disabled' : ''}>${s.phase === 'recording-ref' ? 'Dừng thu mẫu' : s.phase === 'analyzing' ? 'Đang xử lý…' : 'Thu mẫu bằng micro'}</button>
          </p>
          ${s.phase === 'recording-ref' ? '<p class="hint">Đang thu mẫu. Bấm Dừng thu mẫu khi xong.</p>' : ''}
          ${clips.length ? `<h2 class="lib-title">Hoặc chọn một câu trong thư viện</h2>
          ${((n) => (n ? `<p class="lib-stars">Bạn đã gom <span class="stars">★</span> ${n} sao ở thư viện này. Mỗi câu tối đa ba sao: 60, 75 và 88 điểm ngữ điệu.</p>` : '<p class="lib-stars">Mỗi câu có thể đạt tới ba sao theo điểm ngữ điệu (60, 75, 88). Câu nào đã luyện sẽ hiện số sao ở đây.</p>'))(clips.reduce((a, c) => a + (clipProgress(c.file)?.stars || 0), 0))}
          <p class="lesson-kind">Người bản ngữ đọc, có lời và bản dịch, xếp từ ngắn đến dài. Nguồn: ${esc(library.source)}.</p>
          <ul class="lib">${clips.map((c, i) => `<li><button type="button" class="group" data-lib="${i}" ${busy ? 'disabled' : ''}>
            <span class="lib-text" lang="${deps.lang === 'zh' ? 'zh-CN' : deps.lang}">${esc(c.text)}</span>
            <span class="lib-vi">${esc(c.vi)}</span><span class="lib-meta">${c.sec} giây, giọng ${c.voice === 'female' ? 'nữ' : 'nam'}${((pr) => (pr ? ` · <span class="stars" aria-label="${pr.stars} sao">${starsText(pr.stars)}</span> ${pr.n} lượt` : ''))(clipProgress(c.file))}</span></button></li>`).join('')}</ul>` : ''}
        </main>
      </div>`;
    document.getElementById('shadow-file').onchange = (e) => e.target.files[0] && onFile(e.target.files[0]);
    $root.querySelectorAll('[data-lib]').forEach((b) => { b.onclick = () => onLibrary(clips[+b.dataset.lib]); });
    loadLibrary();
    document.getElementById('ref-mic').onclick = () => record(true);
    return;
  }

  const p = phrase();
  const chips = s.ref.phrases.map((ph, i) => `<button type="button" data-sel="${i}" ${i === s.sel ? 'aria-pressed="true"' : ''}>Câu ${i + 1}<small>${(ph.end - ph.start).toFixed(1)} s</small></button>`).join('');
  let result;
  if (!p.contour) result = '<h2>Câu này không có giọng nói rõ</h2><p>Chọn câu khác.</p>';
  else if (s.phase === 'recording') result = '<p class="hint">Đang nghe. Nói lại câu vừa nghe, app tự dừng khi bạn im lặng.</p>';
  else if (s.phase === 'analyzing') result = '<p class="hint">Đang so sánh…</p>';
  else if (s.blocked) result = `<h2>Chưa dùng được bản thu này</h2>${s.blocked.map((k) => `<p>${QUALITY_TEXT[k]}</p>`).join('')}`;
  else if (s.cmp) result = `${measures(s.cmp)}<p class="ab-row"><button type="button" class="start alt small" id="ab">${ICON.speaker} Nghe mẫu rồi nghe bạn</button></p>`;
  else result = `<p class="hint">${STEPS[s.step].hint}</p>`;
  const last = s.sel === s.ref.phrases.length - 1;

  $root.innerHTML = `
    <div class="practice" id="shadow">${head}
      <main>
        <p class="ref-name">${esc(s.ref.name)}${s.today ? ` <span class="today-count">· ${s.today} lượt hôm nay</span>` : ''}</p>
        ${!s.ref.text ? (p.heard === undefined
          ? `<p class="hint"><button type="button" class="linkish" id="ref-asr">Chép lời câu này</button> (nhận dạng trên máy, lần đầu tải ${ASR_MB[deps.lang]} MB)</p>`
          : `<p class="ref-text" lang="${deps.lang === 'zh' ? 'zh-CN' : deps.lang}">${p.heard === null ? 'Đang chép lời…' : esc(p.heard || '(không nghe ra)')}</p>`) : ''}
        ${s.ref.text ? `<p class="ref-text" lang="${deps.lang === 'zh' ? 'zh-CN' : deps.lang}">${esc(s.ref.text)}</p><details class="ref-vi"><summary>Dịch</summary><p>${esc(s.ref.vi)}</p></details>` : ''}
        <div class="chips" role="group" aria-label="Chọn câu">${chips}</div>
        <div class="chips steps" role="group" aria-label="Bước luyện">${STEPS.map((st, i) => `<button type="button" data-step="${i}" ${i === s.step ? 'aria-pressed="true"' : ''}>${i + 1}. ${st.name}</button>`).join('')}</div>
        <div class="chips playback" role="group" aria-label="Cách phát mẫu">
          ${RATES.map((r) => `<button type="button" data-rate="${r}" ${r === s.rate ? 'aria-pressed="true"' : ''}>${r === 1 ? 'Tốc độ thật' : `${r}x`}</button>`).join('')}
          <button type="button" id="loop" aria-pressed="${s.loop}">Lặp ${LOOP_REPS} lần</button>
        </div>
        <section class="staff">
          <canvas id="chart" role="img" aria-label="Đường cao độ của mẫu và của bạn"></canvas>
          <p class="legend"><span class="key key-model">Mẫu</span><span class="key key-you">Giọng bạn</span></p>
        </section>
        <section class="result" id="result" aria-live="polite" ${s.cmp ? 'data-verdict="compared"' : s.blocked ? 'data-verdict="blocked"' : ''}>${err}${result}</section>
      </main>
      <footer class="actions">
        <button type="button" class="act" id="ref-play" ${busy ? 'disabled' : ''}>${ICON.speaker}<span>Nghe mẫu</span></button>
        <button type="button" class="act" id="ref-change" ${busy ? 'disabled' : ''}>${ICON.swap}<span>Đổi mẫu</span></button>
        <button type="button" class="rec" id="rec" data-phase="${s.phase}" aria-pressed="${s.phase === 'recording'}" ${s.phase === 'analyzing' || !p.contour || s.step < STEPS.length - 1 ? 'disabled' : ''}><span class="rec-core"></span><span class="rec-label">${s.phase === 'recording' ? 'Dừng' : s.phase === 'analyzing' ? 'Đang so' : 'Thu âm'}</span></button>
        <button type="button" class="act" id="replay" ${!s.take || busy ? 'disabled' : ''}>${ICON.replay}<span>Nghe lại</span></button>
        <button type="button" class="act" id="next" ${last || busy ? 'disabled' : ''}>${ICON.next}<span>Câu sau</span></button>
      </footer>
    </div>`;
  const select = (i) => { Object.assign(s, { sel: i, step: 0, cmp: null, take: null, blocked: null, error: null, saved: null }); stopPlayback(); paint(); };
  $root.querySelectorAll('[data-sel]').forEach((b) => { b.onclick = () => !busy && select(Number(b.dataset.sel)); });
  $root.querySelectorAll('[data-step]').forEach((b) => { b.onclick = () => { if (!busy) { s.step = Number(b.dataset.step); paint(); } }; });
  $root.querySelectorAll('[data-rate]').forEach((b) => { b.onclick = () => { if (!busy) { stopPlayback(); s.rate = Number(b.dataset.rate); paint(); } }; });
  document.getElementById('loop').onclick = () => { if (!busy) { stopPlayback(); s.loop = !s.loop; paint(); } };
  document.getElementById('ref-play').onclick = () => playReference(p);
  const asrBtn = document.getElementById('ref-asr');
  if (asrBtn) asrBtn.onclick = async () => {
    // Text for an imported clip, phrase by phrase, so there is something to read along with.
    p.heard = null; paint();
    try { p.heard = await transcribe(slice(s.ref.x, SR, p), deps.lang); } catch { p.heard = undefined; s.error = 'Chưa chép lời được câu này.'; }
    if (document.getElementById('shadow') && s.ref) paint();
  };
  document.getElementById('ref-change').onclick = () => { stopPlayback(); s.ref = null; s.cmp = s.take = s.blocked = null; paint(); };
  document.getElementById('rec').onclick = () => record(false);
  document.getElementById('replay').onclick = () => s.take && deps.player.playSamples(s.take.samples, s.take.sampleRate);
  // Back to back: the model phrase, a short gap, then the learner's take, to hear the difference.
  const ab = document.getElementById('ab');
  if (ab) ab.onclick = async () => {
    if (!s.take) return;
    stopPlayback();
    const token = playToken;
    await deps.player.playClip(slice(s.ref.x, SR, p), SR, 1);
    if (token !== playToken) return;
    await new Promise((r) => setTimeout(r, 400));
    if (token === playToken && s.take) deps.player.playSamples(s.take.samples, s.take.sampleRate);
  };
  document.getElementById('next').onclick = () => select(s.sel + 1);
  if (p.contour) {
    const canvas = document.getElementById('chart');
    if (s.cmp) drawChart(canvas, { target: s.cmp.target, edges: [], labels: [], user: s.cmp.take });
    else drawChart(canvas, { target: p.contour.st, edges: [], labels: [] });
  }
}
