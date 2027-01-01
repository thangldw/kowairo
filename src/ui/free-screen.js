// Free speaking: answer a prompt with no model to copy, then read a delivery report (pace,
// pausing, pitch movement, loudness) set against ranges measured on native read speech.

import { resample } from '../dsp/resample.js';
import { voiceReport } from '../scoring/voice.js';
import { EN_RHYTHM } from '../scoring/rhythm.js';
import { ASR_MB, transcribe } from '../asr/tinyasr.js';
import { ICON, micErrorText } from './common.js';
import { esc } from './notation.js';

const SR = 16000;
const MIN_SPEAK_SEC = 6;

// 20th..80th percentile of native speakers reading single sentences (FLEURS dev, 80 clips per
// language, tools/voice-norms.mjs). `rate` comes from a loudness-peak count that undercounts
// syllables; it is only meaningful next to these numbers, which use the same count.
export const NORMS = {
  ja: { rate: [2.0, 4.25], rangeSt: [5.3, 8.0], loudSd: [3.2, 4.4], fade: [-3.4, -1.2] },
  zh: { rate: [2.4, 3.9], rangeSt: [8.8, 15.7], loudSd: [3.8, 5.5], fade: [-6.4, -1.7] },
  en: { rate: [3.1, 4.4], rangeSt: [9.1, 15.7], loudSd: [3.7, 4.8], fade: [-4.4, -1.4] },
};
const LONG_PAUSE_SEC = 1.5;  // free speech allows thinking pauses; longer than this sounds stuck
const MIN_SPEAKING = 0.6;

export const PROMPTS = {
  ja: [
    ['自己紹介をしてください。', 'Hãy tự giới thiệu: tên, công việc, đang sống ở đâu.'],
    ['今の仕事について説明してください。', 'Giải thích công việc hiện tại của bạn.'],
    ['昨日したことを話してください。', 'Kể lại những việc bạn làm hôm qua.'],
    ['最近困ったことと、その解決方法を話してください。', 'Kể một rắc rối gần đây và cách bạn xử lý.'],
    ['チームに新しい提案をしてください。', 'Đưa ra một đề xuất mới cho nhóm của bạn.'],
  ],
  zh: [
    ['请做一下自我介绍。', 'Hãy tự giới thiệu: tên, công việc, đang sống ở đâu.'],
    ['请介绍一下你现在的工作。', 'Giới thiệu công việc hiện tại của bạn.'],
    ['说说你昨天做了什么。', 'Kể lại những việc bạn làm hôm qua.'],
    ['说一个最近遇到的问题和你的解决办法。', 'Kể một vấn đề gần đây và cách bạn giải quyết.'],
    ['向你的团队提一个新建议。', 'Đưa ra một đề xuất mới cho nhóm của bạn.'],
  ],
  en: [
    ['Tell me about yourself.', 'Hãy tự giới thiệu: tên, công việc, đang sống ở đâu.'],
    ['Describe what you do at work.', 'Mô tả công việc hiện tại của bạn.'],
    ['What did you do yesterday?', 'Kể lại những việc bạn làm hôm qua.'],
    ['Describe a recent problem and how you solved it.', 'Kể một vấn đề gần đây và cách bạn giải quyết.'],
    ['Propose one change to your team.', 'Đưa ra một đề xuất thay đổi cho nhóm của bạn.'],
  ],
};

// Turns the measures into rows: { key, label, value, state: 'ok' | 'fix', advice }.
export function judge(r, lang) {
  const n = NORMS[lang], rows = [];
  const band = ([lo, hi], v) => (v < lo ? -1 : v > hi ? 1 : 0);
  const pace = band(n.rate, r.rate);
  rows.push({ key: 'pace', label: 'Tốc độ (ước lượng)', value: `${r.rate.toFixed(1)} nhịp/giây, người bản ngữ đọc ${n.rate[0]} đến ${n.rate[1]}`, state: pace ? 'fix' : 'ok',
    advice: pace < 0 ? 'Chậm hơn người bản ngữ. Nối các từ trong một cụm thành một hơi, đừng dừng sau từng từ.' : pace > 0 ? 'Nhanh hơn người bản ngữ đọc. Chậm lại ở từ mang ý chính.' : 'Nằm trong khoảng của người bản ngữ.' });
  const stuck = r.longestPause > LONG_PAUSE_SEC, sparse = r.speaking < MIN_SPEAKING;
  rows.push({ key: 'pauses', label: 'Ngắt nghỉ', value: `nói ${Math.round(r.speaking * 100)}% thời gian, chỗ lặng dài nhất ${r.longestPause.toFixed(1)} giây`, state: stuck || sparse ? 'fix' : 'ok',
    advice: stuck ? 'Có chỗ lặng dài, nghe như bị bí. Chuẩn bị sẵn câu nối để giữ nhịp trong lúc nghĩ.' : sparse ? 'Khoảng lặng chiếm nhiều thời gian. Nghĩ trọn một cụm rồi mới mở lời.' : 'Ngắt nghỉ gọn.' });
  const range = band(n.rangeSt, r.rangeSt);
  rows.push({ key: 'range', label: 'Độ lên xuống của giọng', value: `${r.rangeSt.toFixed(1)} st, người bản ngữ ${n.rangeSt[0]} đến ${n.rangeSt[1]}`, state: range < 0 ? 'fix' : 'ok',
    advice: range < 0 ? 'Giọng đi ngang, nghe đều đều. Đẩy cao từ mang ý chính và hạ thấp ở cuối câu.' : range > 0 ? 'Lên xuống nhiều hơn người bản ngữ đọc; khi nói tự do điều này thường không sao.' : 'Lên xuống trong khoảng của người bản ngữ.' });
  const fades = r.fade < n.fade[0] - 2, uneven = r.loudSd > n.loudSd[1] + 1.5;
  rows.push({ key: 'loud', label: 'Âm lượng', value: `cuối so với đầu ${r.fade.toFixed(1)} dB, dao động ${r.loudSd.toFixed(1)} dB`, state: fades || uneven ? 'fix' : 'ok',
    advice: fades ? 'Giọng nhỏ dần về cuối, người nghe dễ mất phần kết. Lấy hơi trước cụm cuối và giữ hơi đến từ cuối cùng.' : uneven ? 'To nhỏ thất thường. Giữ khoảng cách tới micro cố định và đẩy hơi đều.' : 'Âm lượng ổn định.' });
  return rows;
}

// English only, and only when the phoneme model is on: { key: 'rhythm', ... } or null.
export function judgeRhythm(npvi) {
  if (npvi === null || npvi === undefined) return null;
  const [lo, hi] = EN_RHYTHM.native, even = npvi < EN_RHYTHM.even;
  return { key: 'rhythm', label: 'Nhịp', value: `độ chênh giữa các âm tiết ${npvi.toFixed(0)}, người bản ngữ ${lo.toFixed(0)} đến ${hi.toFixed(0)}`, state: even ? 'fix' : 'ok',
    advice: even ? 'Các âm tiết dài gần bằng nhau, nghe như đọc từng chữ. Kéo dài và nhấn âm tiết mang trọng âm, nói lướt và rút gọn âm tiết không nhấn (to, a, the, -tion).' : 'Có nhịp mạnh nhẹ như người bản ngữ.' };
}

function soundsHtml(sounds, lang) {
  if (sounds === 'loading') return '<p class="hint" id="free-sounds-pending">Đang chấm từng âm…</p>';
  if (!sounds?.length) return '';
  const bad = sounds.filter((c) => c.verdict !== 'ok');
  if (!bad.length) return '<p class="hint" id="free-sounds">Chấm từng âm: model nghe rõ mọi âm trong câu.</p>';
  return `<h3 id="free-sounds">Âm model nghe chưa rõ (${bad.length}/${sounds.length})</h3>
    <div class="snds" lang="${lang === 'zh' ? 'zh-CN' : lang}">${bad.slice(0, 16).map((c) => `<span class="snd snd-${c.verdict}"><b>${esc(c.shown)}</b><small lang="vi">${esc(c.note)}</small></span>`).join('')}</div>`;
}

let deps = null, $root = null;
const s = { idx: 0, phase: 'idle', report: null, take: null, error: null };

export function renderFree($app, d) {
  deps = d; $root = $app;
  Object.assign(s, { phase: 'idle', report: null, take: null, error: null });
  paint();
}

export function leaveFree() {
  if (!deps) return;
  deps.recorder.release();
  s.phase = 'idle';
}

async function toggle() {
  if (s.phase === 'recording') return finish();
  if (s.phase !== 'idle') return;
  deps.player.stop();
  Object.assign(s, { error: null, report: null });
  try {
    await deps.recorder.start({
      onLevel: (rms) => document.getElementById('rec')?.style.setProperty('--level', Math.min(1, rms * 8).toFixed(3)),
      onAutoStop: finish,
      endpoint: { silenceMs: 3000, maxMs: 60000 },
    });
  } catch (err) { s.error = micErrorText(err); return paint(); }
  s.phase = 'recording';
  paint();
}

async function finish() {
  if (s.phase !== 'recording') return;
  s.phase = 'analyzing';
  paint();
  const take = await deps.recorder.stop();
  await new Promise((r) => setTimeout(r, 30));
  s.phase = 'idle';
  await analyse(take ? resample(take.samples, take.sampleRate, SR) : null);
}

export const MAX_IMPORT_SEC = 120;
// Mono 16 kHz samples from decoded audio: channels averaged, cut to the first MAX_IMPORT_SEC.
export function monoFrom(channels, sampleRate) {
  const n = Math.min(channels[0].length, Math.round(MAX_IMPORT_SEC * sampleRate)), mix = new Float32Array(n);
  for (const ch of channels) for (let i = 0; i < n; i++) mix[i] += ch[i] / channels.length;
  return resample(mix, sampleRate, SR);
}

// A recording made elsewhere (a meeting, a voice memo) gets the same report as a take made here.
async function importFile(file) {
  if (!file || s.phase !== 'idle') return;
  deps.player.stop();
  Object.assign(s, { error: null, report: null, phase: 'analyzing' });
  paint();
  let x = null;
  try {
    const buf = await deps.player.context().decodeAudioData(await file.arrayBuffer());
    x = monoFrom(Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)), buf.sampleRate);
  } catch { s.error = 'Không đọc được file này. Dùng file âm thanh m4a, mp3 hoặc wav.'; }
  s.phase = 'idle';
  await analyse(x);
}

async function analyse(x) {
  if (x) {
    const r = voiceReport(x, SR);
    if (!r || r.speakSec < MIN_SPEAK_SEC) s.error = `Bản thu quá ngắn để đo. Hãy nói ít nhất ${MIN_SPEAK_SEC + 4} giây.`;
    else { s.report = { r, rows: judge(r, deps.lang) }; s.take = { x }; deps.onReport?.(r); }
  }
  if (document.getElementById('free')) paint();
  if (s.report && deps.rhythm) {
    const report = s.report;
    report.pending = true; paint();
    try { const row = judgeRhythm(await deps.rhythm(s.take.x)); if (row) report.rows.push(row); } catch { /* the other measures stand */ }
    report.pending = false;
    if (document.getElementById('free') && s.report === report) paint();
  }
}

function paint() {
  const lang = deps.lang, prompts = PROMPTS[lang], [q, vi] = prompts[s.idx % prompts.length];
  const first = s.report?.rows.find((row) => row.state === 'fix');
  const report = !s.report ? '' : `
    <section class="free-report" id="free-report" data-fix="${first ? first.key : ''}">
      <h2>${first ? `Sửa trước: ${esc(first.label.toLowerCase())}` : 'Cách nói ổn ở mọi mặt đã đo'}</h2>
      <ul class="free-rows">${s.report.rows.map((row) => `
        <li class="${row.state}"><span class="free-label">${esc(row.label)}</span><span class="free-value">${esc(row.value)}</span><span class="free-advice">${esc(row.advice)}</span></li>`).join('')}</ul>
      ${s.report.pending ? '<p class="hint" id="rhythm-pending">Đang đo nhịp bằng model…</p>' : ''}
      <div class="free-transcript" id="free-transcript">${s.report.transcript !== undefined
        ? (s.report.transcript === null ? '<p class="hint">Đang chép lời…</p>' : `<h3>App nghe được</h3><p lang="${lang === 'zh' ? 'zh-CN' : lang}">${esc(s.report.transcript || '(không nghe ra câu nào)')}</p><p class="hint">Chỗ nào khác với điều bạn định nói là chỗ người nghe dễ hiểu nhầm: luyện lại các từ đó.</p>${soundsHtml(s.report.sounds, lang)}`)
        : `<button type="button" class="start alt" id="free-asr">Chép lời bạn vừa nói</button><p class="hint">Nhận dạng chạy ngay trên máy, lần đầu tải ${ASR_MB[deps.lang]} MB.</p>`}</div>
      <p class="lesson-kind">Khoảng so sánh lấy từ người bản ngữ đọc từng câu. Nói tự do thường chậm hơn và ngắt nhiều hơn đọc, nên hãy coi đây là hướng điều chỉnh, không phải điểm số. App không kiểm tra nội dung hay ngữ pháp của câu trả lời.</p>
      <button type="button" class="start alt" id="free-replay">Nghe lại bản thu</button>
    </section>`;
  $root.innerHTML = `
    <div class="practice" id="free" data-lang="${lang}">
      <header class="bar"><a class="bar-back" href="${deps.backHref}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">Nói tự do</span>
        <span class="bar-pos"><span>${(s.idx % prompts.length) + 1}/${prompts.length}</span></span></header>
      <main class="lesson">
        <p class="lesson-kind">Không có mẫu để đọc theo. Trả lời câu hỏi bằng lời của bạn trong 20 đến 60 giây.</p>
        <div class="word-main plain long" lang="${lang === 'zh' ? 'zh-CN' : lang}">${esc(q)}</div>
        <p class="free-vi">${esc(vi)}</p>
        ${s.error ? `<p class="caution">${esc(s.error)}</p>` : ''}
        ${s.phase === 'recording' ? '<p class="hint">Đang thu. Bấm Dừng khi nói xong; app tự dừng sau 3 giây im lặng.</p>' : s.phase === 'analyzing' ? '<p class="hint">Đang đo…</p>' : ''}
        ${s.phase === 'idle' && !s.report ? `<p class="hint"><label class="linkish">Hoặc dùng file ghi âm có sẵn<input type="file" id="free-file" accept="audio/*,video/mp4,.m4a,.mp3,.wav" hidden></label> (ghi âm cuộc họp, ghi chú giọng nói; app đo ${MAX_IMPORT_SEC} giây đầu và coi cả đoạn là giọng một người, nên hãy cắt lấy đoạn chỉ có bạn nói).</p>` : ''}
        ${report}
      </main>
      <footer class="actions">
        <button type="button" class="act" id="free-say">${ICON.speaker}<span>Đọc câu hỏi</span></button>
        <button type="button" class="rec" id="rec" aria-pressed="${s.phase === 'recording'}" data-phase="${s.phase}"><span class="rec-core"></span><span class="rec-label">${s.phase === 'recording' ? 'Dừng' : s.phase === 'analyzing' ? 'Đang đo' : 'Thu âm'}</span></button>
        <button type="button" class="act next" id="free-next">${ICON.next}<span>Câu khác</span></button>
      </footer>
    </div>`;
  document.getElementById('rec').addEventListener('click', toggle);
  document.getElementById('free-file')?.addEventListener('change', (e) => importFile(e.target.files[0]));
  document.getElementById('free-say').addEventListener('click', () => deps.player.speak(q, deps.ttsLang));
  document.getElementById('free-next').addEventListener('click', () => { if (s.phase === 'idle') { s.idx++; Object.assign(s, { report: null, take: null, error: null }); paint(); } });
  document.getElementById('free-replay')?.addEventListener('click', () => deps.player.playSamples(s.take.x, SR));
  document.getElementById('free-asr')?.addEventListener('click', async () => {
    const report = s.report;
    report.transcript = null; paint();
    try { report.transcript = await transcribe(s.take.x, deps.lang); } catch (e) { report.transcript = undefined; s.error = `Chưa chép lời được (${e.message}).`; }
    if (document.getElementById('free') && s.report === report) paint();
    // With per-sound scoring on, the sounds of what was heard are scored too.
    if (report.transcript && deps.scoreSounds) {
      report.sounds = 'loading'; if (s.report === report) paint();
      try { report.sounds = await deps.scoreSounds(s.take.x, report.transcript); } catch { report.sounds = null; }
      if (document.getElementById('free') && s.report === report) paint();
    }
  });
}
