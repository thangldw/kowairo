// Reverse interpreting: read a Vietnamese sentence, say it in the target language, and compare what
// the recogniser heard with the native speaker's sentence, by sound (as in dictation). There are many
// right ways to say a thing, so the result is a prompt to compare with one good version, not a grade.

import { resample } from '../dsp/resample.js';
import { transcribe, ASR_MB } from '../asr/tinyasr.js';
import { compare, tokensOf } from './dictation-screen.js';
import { ICON, micErrorText } from './common.js';
import { esc } from './notation.js';

const SR = 16000;
let deps = null, $root = null, library = null;
const s = { at: 0, phase: 'idle', result: null, error: null };

export async function renderInterpret($app, d) {
  deps = d; $root = $app;
  Object.assign(s, { at: 0, phase: 'idle', result: null, error: null });
  paint();
  if (!library) {
    try { const r = await fetch('audio/shadow/library.json'); library = r.ok ? await r.json() : { clips: {} }; } catch { library = { clips: {} }; }
  }
  if (document.getElementById('interpret')) paint();
}

export function leaveInterpret() {
  if (!deps) return;
  deps.recorder.release(); deps.player.stop();
  s.phase = 'idle';
}

async function toggle() {
  if (s.phase === 'recording') return finish();
  if (s.phase !== 'idle') return;
  deps.player.stop(); s.error = null; s.result = null;
  try {
    await deps.recorder.start({
      onLevel: (rms) => document.getElementById('rec')?.style.setProperty('--level', Math.min(1, rms * 8).toFixed(3)),
      onAutoStop: finish,
      endpoint: { silenceMs: 2000, maxMs: 30000 },
    });
  } catch (err) { s.error = micErrorText(err); return paint(); }
  s.phase = 'recording'; paint();
}

async function finish() {
  if (s.phase !== 'recording') return;
  s.phase = 'hearing'; paint();
  const take = await deps.recorder.stop();
  const x = take ? resample(take.samples, take.sampleRate, SR) : null;
  const clip = library.clips[deps.lang][s.at], lang = deps.lang;
  try {
    const heard = x && x.length > SR * 0.5 ? await transcribe(x, lang) : '';
    if (!heard) s.error = 'App chưa nghe ra câu nào. Nói gần micro hơn và thử lại.';
    else {
      const [refR, gotR] = lang === 'en' ? [null, null] : await Promise.all([deps.readingOf(lang, clip.text), deps.readingOf(lang, heard)]);
      const ref = tokensOf(lang, clip.text, refR), c = compare(ref, tokensOf(lang, heard, gotR));
      s.result = { ...c, ref, heard, score: ref.length ? c.right / ref.length : 0 };
    }
  } catch (e) { s.error = `Chưa chép lời được (${e.message}).`; }
  s.phase = 'idle';
  if (document.getElementById('interpret')) paint();
}

function paint() {
  const lang = deps.lang, l = lang === 'zh' ? 'zh-CN' : lang;
  const clips = library?.clips[lang] || [], clip = clips[s.at], r = s.result;
  const head = `<header class="bar"><a class="bar-back" href="${deps.backHref}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">Nói lại bằng tiếng đích</span><span>${clips.length ? `${s.at + 1}/${clips.length}` : ''}</span></header>`;
  if (!clip) { $root.innerHTML = `<div class="practice" id="interpret">${head}<main class="lesson"><p class="hint">${library ? 'Chưa có câu nào cho ngôn ngữ này.' : 'Đang tải…'}</p></main></div>`; return; }
  const busy = s.phase === 'hearing';
  const unit = lang === 'ja' ? 'âm' : lang === 'zh' ? 'âm tiết' : 'từ';
  $root.innerHTML = `<div class="practice" id="interpret">${head}
    <main class="lesson">
      <p class="lesson-kind">Đọc câu tiếng Việt rồi nói ý đó bằng ${lang === 'ja' ? 'tiếng Nhật' : lang === 'zh' ? 'tiếng Trung' : 'tiếng Anh'}. App chép lời bạn (trên máy, lần đầu tải ${ASR_MB[lang]} MB) và so với câu của người bản ngữ.</p>
      <p class="interp-vi">${esc(clip.vi)}</p>
      ${busy ? '<p class="hint">Đang chép lời…</p>' : ''}
      ${s.error ? `<p class="caution">${esc(s.error)}</p>` : ''}
      ${r ? `<section id="interp-result">
        <h2>App nghe bạn nói</h2><p class="ref-text" lang="${l}">${esc(r.heard)}</p>
        <h2>Người bản ngữ nói</h2><p class="ref-text" lang="${l}">${esc(clip.text)}</p>
        <p class="dict-ref" lang="${l}">${r.ref.map((t, i) => `<span class="${r.marks[i] ? 'hit' : 'miss'}">${esc(t)}</span>`).join(lang === 'ja' ? '' : ' ')}</p>
        <p class="hint">Trùng ${r.right}/${r.ref.length} ${unit} (${Math.round(r.score * 100)}%). Phần tô đậm là chỗ câu của bạn khác: có thể bạn dùng cách nói khác vẫn đúng, hoặc thiếu ý. Nghe câu mẫu rồi nói lại.</p>
        <p><button type="button" class="start alt" id="interp-play">${ICON.speaker} Nghe câu mẫu</button>
          <button type="button" class="start" id="interp-next">${s.at + 1 < clips.length ? 'Câu tiếp' : 'Về đầu danh sách'}</button></p>
      </section>` : ''}
    </main>
    <footer class="actions">
      <button type="button" class="act" id="interp-skip">${ICON.next}<span>Bỏ qua</span></button>
      <span></span>
      <button type="button" class="rec" id="rec" ${busy ? 'disabled' : ''} aria-pressed="${s.phase === 'recording'}" data-phase="${s.phase}"><span class="rec-core"></span><span class="rec-label">${s.phase === 'recording' ? 'Dừng' : busy ? 'Chờ' : 'Nói'}</span></button>
      <span></span><span></span>
    </footer></div>`;
  const next = () => { if (s.phase !== 'idle') return; deps.player.stop(); Object.assign(s, { at: (s.at + 1) % clips.length, result: null, error: null }); paint(); };
  document.getElementById('rec').addEventListener('click', toggle);
  document.getElementById('interp-skip').addEventListener('click', next);
  document.getElementById('interp-next')?.addEventListener('click', next);
  document.getElementById('interp-play')?.addEventListener('click', () => deps.player.playUrl(`audio/shadow/${clip.file}`));
}
