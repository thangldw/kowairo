// The learning path: where you are and what today holds, the place to start after the voice check,
// the five steps of a unit, and the listening step.
import { N_POINTS } from '../dsp/contour.js';
import { buildTemplate } from '../scoring/template.js';
import { ICON } from './common.js';
import { kowaSvg } from './mascot.js';
import { curve } from './measure-screen.js';
import { navHtml } from './nav.js';
import { esc } from './notation.js';

export const STEP_TITLE = { read: 'Hiểu cách đọc', ear: 'Nghe phân biệt', say: 'Nói từ', sent: 'Nói câu', test: 'Kiểm tra' };
export const stepTitle = (unit, key) => (key === 'say' && /^a/.test(unit.id) ? 'Nói từng câu' : key === 'sent' && /^a/.test(unit.id) ? 'Nói câu dài hơn' : STEP_TITLE[key]);

// ---------- the road ----------

// The line swings between high and low like a spoken melody turned on its side.
const ROW = 84, XS = [18, 50, 34, 54, 22];
function roadHtml(level, d) {
  const at = d.units.findIndex((u) => u.id === d.at), base = d.units.indexOf(level.units[0]);
  const info = level.units.map((u, k) => {
    const n = base + k, done = d.isDone(u.id), now = !d.pick && u.id === d.at, x = XS[(k + d.levels.indexOf(level)) % 5], y = ROW * k + ROW / 2;
    const note = d.pick ? u.desc : now ? d.nowNote : done ? 'Đã xong' : d.begun(u.id) ? 'Đang học dở' : at >= 0 && n < at ? 'Bỏ qua, học lại lúc nào cũng được' : u.desc;
    return { u, k, done: done && !d.pick, now, x, y, note };
  });
  const lines = info.slice(1).map((b, i) => { const a = info[i], m = (a.y + b.y) / 2; return `<path class="${a.done && (b.done || b.now) ? 'did' : ''}" d="M${a.x} ${a.y}C${a.x} ${m} ${b.x} ${m} ${b.x} ${b.y}"/>`; }).join('');
  const dots = info.map((p) => `<circle class="${p.now ? 'cur' : p.done ? 'did' : ''}" cx="${p.x}" cy="${p.y}" r="11"/>${p.done && !p.now ? `<path class="tick" d="M${p.x - 4} ${p.y}l3 3.5 5.5-7"/>` : ''}`).join('');
  return `<div class="road"><svg aria-hidden="true">${lines}${dots}</svg><ol>${info.map((p) => `<li><a class="${p.now ? 'now' : ''}" ${p.now ? 'aria-current="step"' : ''} href="${d.pick ? `#/${d.lang}/place/${p.u.id}` : `#/${d.lang}/${p.u.id}`}"><b>${p.k + 1}. ${esc(p.u.title)}</b><small>${esc(p.note)}</small></a></li>`).join('')}</ol></div>`;
}

const levelRoads = (d) => {
  const now = d.levels.findIndex((l) => l.units.some((u) => u.id === d.at));
  return d.levels.map((l, i) => {
    const done = l.units.filter((u) => d.isDone(u.id)).length;
    const test = d.pick ? '' : `<p class="lv-test"><a href="#/${d.lang}/test-${l.id}/0">Kiểm tra lên cấp</a><span class="hint">${d.passed(l.id) ? 'Đã đạt' : 'Mười mục lấy từ cả cấp'}</span></p>`;
    if (!d.pick && (i < now || now < 0)) return `<details class="lv old"><summary><b>${esc(l.title)}</b><span>${done ? `Xong ${done} trên ${l.units.length} bài` : `Bỏ qua ${l.units.length} bài`}</span></summary>${roadHtml(l, d)}${test}</details>`;
    return `<section class="lv"><h2>${esc(l.title)}</h2><p>${esc(l.goal)}</p>${roadHtml(l, d)}${test}</section>`;
  }).join('');
};

const week = (days) => `<div class="week-days" role="img" aria-label="Bảy ngày qua: luyện ${days.filter(Boolean).length} ngày">${days.map((on, i) => `<i class="${on ? 'on' : ''}${i === 6 ? ' now' : ''}"></i>`).join('')}</div>`;

// d.parts: today's parts [{ id, label, count, done, href }]; d.more: links [href, title, note].
export function renderPath($app, d) {
  const unit = d.units.find((u) => u.id === d.at), level = unit && d.levels.find((l) => l.units.includes(unit)), next = d.parts.find((p) => !p.done), { streak } = d;
  const go = next ? [next.href, `${d.parts.some((p) => p.done) ? 'Học tiếp' : 'Bắt đầu'}, khoảng ${d.minutes} phút`] : unit ? [d.stepHref, 'Học thêm'] : [`#/${d.lang}/measure`, 'Đo lại giọng'];
  $app.innerHTML = `
    <main class="shell" id="today" data-plan="path">
      <section class="hero path-hero"><div class="wrap">${d.top}
        <p class="sync-note" id="sync-note" hidden><a href="#/settings">Thư mục đồng bộ có dữ liệu từ máy khác. Mở Cài đặt để chọn dữ liệu muốn giữ.</a></p>
        ${unit ? `<p class="path-place">${esc(level.title)}, bài ${level.units.indexOf(unit) + 1} trên ${level.units.length}</p><h1>${esc(unit.title)}</h1>` : '<h1>Bạn đã đi hết lộ trình</h1><p class="hero-why">Đo lại giọng để nghe mình đã khác lúc đầu thế nào.</p>'}
        ${d.parts.length ? `<ul class="path-today">${d.parts.map((p) => `<li class="${p.done ? 'done' : ''}"><a href="${p.href}"><span>${esc(p.label)}</span><span>${p.done ? 'Xong' : esc(p.count)}</span></a></li>`).join('')}</ul>` : ''}
        ${!next && d.parts.length ? '<p class="hero-why">Xong phần hôm nay. Muốn học thêm thì đi tiếp bài này.</p>' : ''}
        <div class="hero-go"><a class="btn" id="hero-go" href="${go[0]}">${go[1]}</a></div>
      </div></section>
      <div class="wrap path-body">
        <div>${levelRoads(d)}</div>
        <aside>
          <section class="days-row"><div><h2>${streak.streak ? `${streak.streak} ngày liên tiếp` : 'Bắt đầu chuỗi ngày luyện'}</h2><p class="hint">${streak.doneToday ? 'Hôm nay đã luyện' : 'Học một phần hôm nay để giữ chuỗi'}</p></div>${week(d.week)}</section>
          <section><h2>Ngoài lộ trình</h2><ul class="next-list">${d.more.map(([href, t, sub]) => `<li><a href="${href}"><b>${esc(t)}</b><span class="hint">${esc(sub)}</span></a></li>`).join('')}</ul></section>
        </aside>
      </div>
    </main>${navHtml('today', d.lang)}`;
}

// d.why: reasons; d.at: the proposed unit.
export function renderPlace($app, d) {
  const unit = d.units.find((u) => u.id === d.at), level = d.levels.find((l) => l.units.includes(unit));
  $app.innerHTML = `
    <main class="shell" id="place"><div class="wrap"><div class="place-bird">${kowaSvg('happy', 72)}</div>
      <h1>Bạn bắt đầu ở ${esc(level.title)}, bài ${level.units.indexOf(unit) + 1}</h1><p>${esc(unit.title)}. ${esc(unit.desc)}</p>
      ${d.why.length ? `<ul class="why">${d.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul><p class="hint">Đây là ước lượng ban đầu. Thấy dễ quá hay khó quá thì chọn bài khác, không bài nào bị khoá.</p>` : ''}
      <div class="path-acts"><button type="button" class="btn" id="place-go">Bắt đầu ở đây</button><a class="btn alt" href="#/${d.lang}/pick">Chọn bài khác</a>${d.measured ? `<a class="btn alt" href="#/${d.lang}/voice">Xem kết quả đo</a>` : ''}</div>
    </div></main>${navHtml('today', d.lang)}`;
  document.getElementById('place-go').onclick = d.start;
}

export function renderPick($app, d) {
  $app.innerHTML = `<main class="shell" id="pick"><div class="wrap"><a class="path-back" href="#/${d.lang}">Quay lại</a><h1>Bạn muốn học từ bài nào?</h1><p class="hint">Chọn bài nào cũng được, sau này vẫn đổi được.</p>${levelRoads({ ...d, pick: true })}</div></main>${navHtml('today', d.lang)}`;
}

// ---------- a unit's steps ----------

export function stepsHtml(d) {
  const { unit, steps, next } = d, [say, sent] = [steps[2], steps[3]], title = (key) => stepTitle(unit, key);
  const text = {
    ear: 'Tám câu hỏi, chỉ nghe và chọn.',
    say: `${say.n ? `Đã qua ${say.n} trên ${say.of} mục. ` : `${say.of} mục, mỗi lượt tám mục. `}Nói từng mục, nghe lại và so với mẫu.`,
    sent: `${sent.n ? `Đã qua ${sent.n} trên ${sent.of} câu. ` : `${sent.of} câu `}${sent.n ? '' : 'có dùng điều vừa học.'}`,
    test: steps[4].last && !steps[4].done ? `Lần gần nhất đúng ${steps[4].last.right} trên ${steps[4].last.total}. Đúng từ 80% thì sang bài sau.` : 'Nhiều nhất mười mục. Đúng từ 80% thì app đưa bạn sang bài sau.',
  };
  const ex = { ear: d.earExamples, sent: d.sents.slice(0, 2).map((it) => it.text) };
  const concept = unit.concept.map((p) => `<p>${esc(p)}</p>`).join('');
  return `<ol class="steps">${steps.map((s, i) => `
    <li class="${s.done ? 'done' : s.key === next ? 'on' : ''}" data-step="${s.key}">
      <div class="step-head"><h2>${i + 1}. ${title(s.key)}</h2>${s.done ? '<span>Đã xong</span>' : ''}</div>
      ${s.key === 'read' ? (s.done ? `<details><summary>Xem lại</summary>${concept}</details>` : `<div class="step-read">${concept}</div><button type="button" class="btn" id="read-done">Đã hiểu, sang phần nghe</button>`)
    : `<p>${text[s.key]}</p>${ex[s.key]?.length ? `<p class="step-ex" lang="ja">${ex[s.key].map((t) => `<span>${esc(t)}</span>`).join('')}</p>` : ''}<a class="btn${s.key === next ? '' : ' alt'}" href="#/${d.lang}/${unit.id}~${s.key}/0">${s.done ? 'Làm lại' : s.n ? 'Tập tiếp' : s.key === 'test' ? 'Làm bài kiểm tra' : 'Bắt đầu'}</a>`}
    </li>`).join('')}</ol>`;
}

// ---------- listening ----------

let d = null, q = null;
export function leavePathEar() { d = null; q = null; }

// deps: { lang, unit, questions, player, driver, hz(), canSpeak, finish(right, total), nextHref, nextLabel }
export function renderPathEar($app, deps) {
  d = deps;
  q = { at: 0, heard: false, picked: null, right: 0, over: false };
  $app.innerHTML = '<div class="say-screen" id="path-ear"></div>';
  paint();
}

const tpl = (item, id) => buildTemplate(d.driver.units(item, id), N_POINTS, d.driver.smoothing);
async function play() {
  const { play: p } = d.questions[q.at], mine = q, at = q.at;
  if (!q.heard) { q.heard = true; paint(); }
  if (p.raw) return d.player.hum(p.raw, p.sec, d.hz());
  if (p.item) { const t = tpl(p.item, p.id); return d.player.hum(t.raw, t.totalDur * d.driver.unitSec, d.hz()); }
  for (const [i, part] of p.say.entries()) {
    if (i) await new Promise((r) => setTimeout(r, 450));
    if (q !== mine || q.at !== at || q.over) return;
    await d.player.speakAsync(part, d.driver.ttsLang);
  }
}

function paint() {
  const root = document.getElementById('path-ear');
  if (!root || !d) return;
  const back = `#/${d.lang}/${d.unit.id}`, n = d.questions.length;
  const bar = `<header class="bar"><a class="bar-back" href="${back}" aria-label="Về bài học">${ICON.prev}</a><span class="bar-title">${esc(d.unit.title)}</span><span></span></header>`;
  const voice = d.questions.some((x) => x.play.say);
  if (voice && !d.canSpeak) {
    root.innerHTML = `${bar}<div class="say-intro"><h1>Máy này chưa có giọng đọc tiếng Nhật</h1><p>Phần nghe của bài này cần giọng đọc của máy. Cài thêm giọng tiếng Nhật trong cài đặt hệ thống, hoặc đi tiếp sang phần nói.</p></div><div class="say-ctl one"><button type="button" class="btn" id="ear-skip">Đi tiếp</button></div>`;
    document.getElementById('ear-skip').onclick = () => { const href = d.nextHref; d.finish(0, 0); location.hash = href; };
    return;
  }
  if (q.over) {
    root.innerHTML = `${bar}<div class="say-msg first" id="ear-over"><h1>Nghe đúng ${q.right} trên ${n}</h1><p>${q.right >= n * 0.75 ? 'Tai bạn phân biệt được rồi. Giờ tới lượt miệng.' : 'Còn lẫn vài chỗ. Nghe thêm một lượt thì phần nói sẽ dễ hơn.'}</p></div>
      <div class="path-acts center"><a class="btn" href="${d.nextHref}">${esc(d.nextLabel)}</a><button type="button" class="btn alt" id="ear-again">Nghe lượt nữa</button></div>`;
    document.getElementById('ear-again').onclick = d.again;
    return;
  }
  const x = d.questions[q.at], done = q.picked !== null, right = q.picked === x.answer, ans = x.options.find((o) => o.id === x.answer);
  root.innerHTML = `${bar}
    <div class="step-bar" role="progressbar" aria-label="Tiến độ" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${q.at}">${d.questions.map((_, i) => `<span class="${i < q.at ? 'done' : i === q.at ? 'cur' : ''}"></span>`).join('')}</div>
    <div class="say-msg first" aria-live="polite"><h1>${done ? (right ? 'Đúng rồi' : 'Chưa đúng') : 'Bạn nghe thấy gì?'}</h1><p>${done ? `Vừa rồi là <span lang="ja">${esc(ans.label)}</span>.` : x.play.say ? 'Giọng máy đọc một trong các lựa chọn dưới đây.' : 'App ngân giai điệu, không có lời.'}${x.prompt ? ` ${x.play.raw ? 'Câu' : 'Từ'}: <span lang="ja">${esc(x.prompt)}</span>` : ''}</p></div>
    <div class="ear-pick words" role="group" aria-label="Các lựa chọn">${x.options.map((o) => `<button type="button" data-ear="${esc(o.id)}" ${!q.heard || done ? 'disabled' : ''} class="${done ? (o.id === x.answer ? 'right' : o.id === q.picked ? 'wrong' : '') : ''}"><b lang="ja">${esc(o.label)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}${o.item && (done || o.item.id === x.options[0].item.id && x.prompt) ? curve(tpl(o.item, o.pattern)) : ''}</button>`).join('')}</div>
    <div class="path-acts center"><button type="button" class="btn${q.heard ? ' alt' : ''}" id="ear-play">${q.heard ? 'Nghe lại' : 'Nghe'}</button>${done ? '<button type="button" class="btn" id="ear-go">Tiếp</button>' : ''}</div>`;
  document.getElementById('ear-play').onclick = play;
  const go = document.getElementById('ear-go');
  if (go) go.onclick = () => {
    d.player.stop();
    Object.assign(q, { at: q.at + 1, heard: false, picked: null });
    if (q.at >= n) { q.at = n - 1; q.over = true; d.finish(q.right, n); } else play();
    paint();
  };
  root.querySelectorAll('[data-ear]').forEach((b) => { b.onclick = () => { q.picked = b.dataset.ear; if (q.picked === x.answer) { q.right++; d.player.chime(); } paint(); }; });
}
