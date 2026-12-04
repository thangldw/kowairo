// Hands-free listen and repeat, for a commute or the kitchen: the app says an item, leaves a gap
// for you to say it, says it once more, and moves on. Nothing is recorded or scored.

import { ICON } from './common.js';
import { esc } from './notation.js';

let deps = null, $root = null, run = 0;
const s = { on: false, i: 0, step: 'idle' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function renderHandsfree($app, d) {
  deps = d; $root = $app; run++;
  Object.assign(s, { on: false, i: 0, step: 'idle' });
  paint();
}

export function leaveHandsfree() { run++; s.on = false; deps?.player.stop(); }

// The gap for the learner: a bit longer than the model took, never under two seconds.
export const gapMs = (modelMs) => Math.max(2000, Math.round(modelMs * 1.3));

async function loop() {
  const mine = ++run;
  const alive = () => mine === run && s.on;
  while (alive() && s.i < deps.items.length) {
    const it = deps.items[s.i];
    s.step = 'listen'; paint();
    const t0 = performance.now();
    await deps.say(it);
    if (!alive()) return;
    s.step = 'you'; paint();
    await sleep(gapMs(performance.now() - t0));
    if (!alive()) return;
    s.step = 'again'; paint();
    await deps.say(it);
    if (!alive()) return;
    await sleep(700);
    s.i++;
  }
  if (mine === run) { s.on = false; s.step = s.i >= deps.items.length ? 'done' : 'idle'; paint(); }
}

function paint() {
  const it = deps.items[Math.min(s.i, deps.items.length - 1)], l = deps.lang === 'zh' ? 'zh-CN' : deps.lang;
  const label = { idle: 'Bấm Bắt đầu rồi cất máy đi', listen: 'Nghe', you: 'Đến lượt bạn nói', again: 'Nghe lại', done: 'Hết danh sách' }[s.step];
  $root.innerHTML = `<div class="practice" id="handsfree">
    <header class="bar"><a class="bar-back" href="${deps.backHref}" aria-label="Về trang chính">${ICON.prev}</a><span class="bar-title">Nghe và nhắc lại rảnh tay</span><span>${deps.items.length ? `${Math.min(s.i + 1, deps.items.length)}/${deps.items.length}` : ''}</span></header>
    <main class="lesson">
      ${it ? `<p class="hf-step" data-step="${s.step}">${label}</p>
        <p class="hf-text" lang="${l}">${esc(deps.textOf(it))}</p>
        <p class="hf-vi">${esc(it.vi || '')}</p>` : '<p>Chưa có mục nào để luyện.</p>'}
      <p class="lesson-kind">App đọc một mục, chừa khoảng lặng để bạn nói theo, đọc lại lần nữa rồi sang mục kế. Không thu âm, không chấm: dùng khi đi tàu, đi bộ, nấu ăn.</p>
      ${it ? `<p><button type="button" class="start" id="hf-toggle">${s.on ? 'Dừng' : s.step === 'done' ? 'Nghe lại từ đầu' : s.i ? 'Tiếp tục' : 'Bắt đầu'}</button></p>` : ''}
    </main></div>`;
  document.getElementById('hf-toggle')?.addEventListener('click', () => {
    if (s.on) { leaveHandsfree(); s.step = 'idle'; paint(); return; }
    if (s.step === 'done') s.i = 0;
    s.on = true; loop();
  });
}
