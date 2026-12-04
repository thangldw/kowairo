// Dictation: hear a native clip at natural speed, type what was said, see what was missed.
// What is compared is the sound, not the spelling: Japanese by kana reading, Mandarin by pinyin
// syllables with tone, English by words. So 東京 typed as とうきょう counts, and a homophone in
// Mandarin counts, while a wrong tone or a missed word does not.

import { ICON } from './common.js';
import { esc } from './notation.js';

// Tokens to compare, from a g2p result ({ target } as in src/g2p) or plain text for English.
export function tokensOf(lang, text, reading) {
  if (lang === 'en') return (text.toLowerCase().replace(/[’`]/g, "'").match(/[a-z0-9]+(?:'[a-z]+)?/g) || []);
  if (!reading) return [];
  return lang === 'ja' ? [...reading.target.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))] : reading.target;
}

// Longest common subsequence of the reference and what was typed.
// Returns { marks: [true if the reference token was heard], right, extra } (extra: typed tokens not in the reference).
export function compare(ref, typed) {
  const n = ref.length, m = typed.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = ref[i] === typed[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const marks = new Array(n).fill(false);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (ref[i] === typed[j]) { marks[i] = true; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  const right = marks.filter(Boolean).length;
  return { marks, right, extra: m - right };
}

let deps = null, $root = null, library = null;
const s = { at: 0, result: null, busy: false, error: null, rate: 1 };

export async function renderDictation($app, d) {
  deps = d; $root = $app;
  Object.assign(s, { at: 0, result: null, busy: false, error: null, rate: 1 });
  paint();
  if (!library) {
    try { const r = await fetch('audio/shadow/library.json'); library = r.ok ? await r.json() : { clips: {} }; } catch { library = { clips: {} }; }
  }
  // Start at the first clip not yet written down well.
  const clips = library.clips[deps.lang] || [], best = deps.getBest();
  s.at = Math.max(0, clips.findIndex((c) => !(best[c.file] >= 0.9)));
  if (document.getElementById('dictation')) paint();
}

export function leaveDictation() { deps?.player.stop(); }

function play() {
  const clip = (library?.clips[deps.lang] || [])[s.at];
  if (!clip) return;
  deps.player.stop();
  const a = new Audio(`audio/shadow/${clip.file}`);
  a.playbackRate = s.rate; a.preservesPitch = true;
  deps.player.clip = { audio: a, url: null, done() {} };
  a.play().catch(() => {});
}

async function check() {
  const clip = library.clips[deps.lang][s.at], typed = document.getElementById('dict-text').value.trim();
  if (!typed || s.busy) return;
  s.busy = true; s.error = null; s.typed = typed; paint();
  try {
    const lang = deps.lang;
    const [refR, typedR] = lang === 'en' ? [null, null] : await Promise.all([deps.readingOf(lang, clip.text), deps.readingOf(lang, typed)]);
    const ref = tokensOf(lang, clip.text, refR), got = tokensOf(lang, typed, typedR);
    const c = compare(ref, got);
    s.result = { ...c, ref, score: ref.length ? c.right / ref.length : 0 };
    deps.saveBest(clip.file, s.result.score);
  } catch (e) { s.error = e.message || 'Chưa so được câu này.'; }
  s.busy = false; paint();
}

function paint() {
  const lang = deps.lang, l = lang === 'zh' ? 'zh-CN' : lang;
  const clips = library?.clips[lang] || [], clip = clips[s.at], best = deps.getBest();
  const head = `<header class="bar"><a class="bar-back" href="${deps.backHref}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">Nghe chép</span><span>${clips.length ? `${s.at + 1}/${clips.length}` : ''}</span></header>`;
  if (!library) { $root.innerHTML = `<div class="practice" id="dictation">${head}<main class="lesson"><p class="hint">Đang tải…</p></main></div>`; return; }
  if (!clip) { $root.innerHTML = `<div class="practice" id="dictation">${head}<main class="lesson"><p>Chưa có câu nào cho ngôn ngữ này.</p></main></div>`; return; }
  const r = s.result;
  const unit = lang === 'ja' ? 'âm' : lang === 'zh' ? 'âm tiết' : 'từ';
  $root.innerHTML = `<div class="practice" id="dictation">${head}
    <main class="lesson">
      <h1>Nghe và chép lại</h1>
      <p class="lesson-kind">Người bản ngữ nói ở tốc độ thật. Nghe bao nhiêu lần cũng được, rồi gõ lại bằng ${lang === 'ja' ? 'tiếng Nhật (kana hay kanji đều được)' : lang === 'zh' ? 'chữ Hán' : 'tiếng Anh'}. App so theo âm, không so chính tả.</p>
      <p class="dict-play">
        <button type="button" class="start" id="dict-play">${ICON.speaker} Nghe</button>
        <button type="button" class="start alt small" id="dict-slow" aria-pressed="${s.rate < 1}">Chậm 0,75x</button>
        <span class="hint">${clip.sec} giây${best[clip.file] !== undefined ? `, lần tốt nhất ${Math.round(best[clip.file] * 100)}%` : ''}</span>
      </p>
      <form id="dict-form" class="mine-form">
        <textarea id="dict-text" rows="3" lang="${l}" placeholder="Gõ điều bạn nghe được" ${r ? 'readonly' : ''}>${esc(s.typed || '')}</textarea>
        ${r ? '' : `<button type="submit" class="start" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Đang so…' : 'Kiểm tra'}</button>`}
      </form>
      ${s.error ? `<p class="caution">${esc(s.error)}</p>` : ''}
      ${r ? `<section id="dict-result">
        <h2>Nghe được ${r.right}/${r.ref.length} ${unit} (${Math.round(r.score * 100)}%)</h2>
        <p class="dict-ref" lang="${l}">${r.ref.map((t, i) => `<span class="${r.marks[i] ? 'hit' : 'miss'}">${esc(t)}</span>`).join(lang === 'ja' ? '' : ' ')}</p>
        <p class="hint">Phần tô đậm là chỗ bạn chưa nghe ra.${r.extra ? ` Bạn gõ thừa ${r.extra} ${unit} không có trong câu.` : ''}</p>
        <p class="ref-text" lang="${l}">${esc(clip.text)}</p>
        <p class="hint">${esc(clip.vi)}</p>
        <p><button type="button" class="start" id="dict-next">${s.at + 1 < clips.length ? 'Câu tiếp' : 'Về đầu danh sách'}</button>
          <button type="button" class="start alt" id="dict-again">Chép lại câu này</button></p>
      </section>` : ''}
    </main></div>`;
  document.getElementById('dict-play').onclick = play;
  document.getElementById('dict-slow').onclick = () => { s.rate = s.rate < 1 ? 1 : 0.75; paint(); play(); };
  document.getElementById('dict-form').addEventListener('submit', (e) => { e.preventDefault(); check(); });
  document.getElementById('dict-next')?.addEventListener('click', () => { deps.player.stop(); Object.assign(s, { at: (s.at + 1) % clips.length, result: null, typed: '' }); paint(); });
  document.getElementById('dict-again')?.addEventListener('click', () => { Object.assign(s, { result: null, typed: '' }); paint(); });
}
