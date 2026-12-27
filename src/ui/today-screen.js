// Home: one thing to do now, chosen from the voice profile, and what comes after it.
import { MELODY } from '../data/melody.js';
import { PROBE } from '../data/probe.js';
import { firstFix } from '../scoring/profile.js';
import { getSentences, today } from '../store.js';
import { clipUrl } from './clip-audio.js';
import { kowaSvg } from './mascot.js';
import { mountMelody, playAlong, wordMelody } from './melody.js';
import { navHtml } from './nav.js';
import { esc } from './notation.js';
import { nextSentence } from './sentence-screen.js';

const LANG_TAG = { ja: 'ja', zh: 'zh-CN', en: 'en' };

// What the hero offers. d.check: latest voice check or null; d.weakSound: { href, label } or null.
export function planToday(d) {
  const fix = d.check && firstFix(d.check.levels), base = `#/${d.lang}`;
  if (!d.check && !d.skipped && !d.practised) return { id: 'measure', title: 'Bắt đầu bằng giọng của bạn', why: 'Nghe vài giai điệu, nói theo hai câu. Khoảng ba phút, app sẽ biết bạn nên sửa gì trước.', href: `${base}/measure`, go: 'Đo giọng' };
  // For a week the new check leads; after that it waits in the list below.
  if (d.recheck?.due && d.recheck.late < 7) return { id: 'recheck', title: 'Nghe xem giọng bạn đã khác chưa', why: `Đã ${d.recheck.days} ngày từ lần đo đầu. Nói lại đúng hai câu đó, rồi nghe hai bản cạnh nhau. Khoảng ba phút.`, href: `${base}/measure`, go: 'Đo lại' };
  if (!d.check && d.skipped) return { id: 'start', title: 'Buổi hôm nay', why: 'Mười mục ngắn, đi từ những âm đầu tiên. Khoảng năm phút.', href: `${base}/today/0`, go: 'Bắt đầu' };
  if (fix === 'word') return { id: 'word', title: { ja: 'Hôm nay, tập cao độ của từ', zh: 'Hôm nay, tập thanh điệu', en: 'Hôm nay, tập trọng âm của từ' }[d.lang], why: 'Đây là điều cần sửa trước theo bài đo của bạn.', href: `${base}/today/0`, go: 'Tập ngay' };
  if (fix === 'sounds' && d.weakSound) return { id: 'sounds', title: `Hôm nay, tập ${d.weakSound.label}`, why: 'Âm này app nghe chưa đúng nhiều nhất trong các lần bạn đọc.', href: d.weakSound.href, go: 'Tập ngay' };
  if (fix === 'ear') return { id: 'ear', title: 'Hôm nay, luyện tai trước', why: 'Tai nghe ra khác biệt thì miệng mới nói đúng. Tám giai điệu, khoảng hai phút.', href: `${base}/ear`, go: 'Luyện tai' };
  return { id: 'sentence', title: fix === 'rhythm' ? 'Hôm nay, tập nói liền hơi' : 'Hôm nay, tập cho giọng lên xuống', href: null, go: 'Tập câu này',
    why: fix === 'intonation' || fix === 'rhythm' ? 'Đây là điều cần sửa trước theo bài đo của bạn. Nghe câu này rồi nói theo.' : 'Nghe một câu của người bản xứ rồi nói theo.' };
}

const week = (days) => `<div class="week-days" role="img" aria-label="Bảy ngày qua: luyện ${days.filter(Boolean).length} ngày">${days.map((on, i) => `<i class="${on ? 'on' : ''}${i === 6 ? ' now' : ''}"></i>`).join('')}</div>`;

const REVIEW = { title: 'Hôm nay, ôn lại câu này', why: 'Bạn đã tập câu này mấy hôm trước. Nói lại xem giọng còn giữ được không.' };

export async function renderToday($app, d) {
  const p = planToday(d), base = `#/${d.lang}`, { streak } = d;
  const rows = [
    p.href === `${base}/today/0` ? '' : [`${base}/today/0`, streak.doneToday ? 'Luyện thêm một buổi' : 'Buổi ôn hôm nay', `${d.size} mục, khoảng 5 phút${d.due ? `. Có ${d.due} mục đến hạn ôn` : ''}`],
    !['sentence', 'measure', 'recheck'].includes(p.id) ? [`${base}/sentence/`, 'Tập một câu', 'Nói cả câu, tập cụm còn yếu, rồi nói lại. Khoảng ba phút'] : '',
    d.fixes >= 2 ? [`${base}/fix/0`, 'Sửa lỗi nhanh', `${d.fixes} mục bạn hay sai nhất, khoảng 2 phút`] : '',
    d.recheck?.due && p.id !== 'recheck' ? [`${base}/measure`, 'Đo lại giọng', `Đã ${d.recheck.days} ngày từ lần đo đầu, nghe xem đã khác chưa`] : '',
    !d.check && p.id !== 'measure' ? [`${base}/measure`, 'Đo giọng của bạn', 'Khoảng ba phút, để app chọn bài đúng chỗ bạn cần sửa'] : '',
  ].filter(Boolean);
  $app.innerHTML = `
    <main class="shell" id="today" data-plan="${p.id}">
      <section class="hero"><div class="wrap">${d.top}
        <p class="sync-note" id="sync-note" hidden><a href="#/settings">Thư mục đồng bộ có dữ liệu từ máy khác. Mở Cài đặt để chọn dữ liệu muốn giữ.</a></p>
        <h1>${esc(p.title)}</h1><p class="hero-why">${esc(p.why)}</p>
        <div class="hero-stage" lang="${LANG_TAG[d.lang]}"></div>
        <div class="hero-go"><a class="btn" id="hero-go" href="${p.href || `${base}/sentence/`}">${p.go}</a>${p.id === 'sentence' ? '<button type="button" class="btn alt" id="hero-hear">Nghe câu mẫu</button>' : ''}</div>
      </div></section>
      <div class="wrap two">
        <section class="days-row"><div><h2>${streak.streak ? `${streak.streak} ngày liên tiếp` : 'Bắt đầu chuỗi ngày luyện'}</h2><p class="hint">${d.takes ? `Hôm nay ${d.takes} trên ${d.goal} lượt nói` : streak.doneToday ? 'Hôm nay đã luyện xong' : streak.streak ? 'Nói một lượt hôm nay để giữ chuỗi' : 'Mỗi ngày năm phút là đủ'}</p></div>${week(d.week)}</section>
        ${rows.length ? `<section><h2>${p.id === 'measure' ? 'Hoặc vào luyện luôn' : 'Sau bài này'}</h2><ul class="next-list">${rows.map(([href, t, sub]) => `<li><a href="${href}"><b>${esc(t)}</b><span class="hint">${esc(sub)}</span></a></li>`).join('')}</ul></section>` : ''}
      </div>
    </main>${navHtml('today', d.lang)}`;
  const stage = $app.querySelector('.hero-stage');
  let data = null, clip = null;
  if (p.id === 'sentence' || p.id === 'measure' || p.id === 'recheck') {
    clip = p.id === 'recheck' ? { file: PROBE[d.lang].clips[0] } : await nextSentence(d.lang);
    if (!stage.isConnected) return;
    if (clip) data = MELODY[clip.voices?.[0] || clip.file];
    if (clip && p.id === 'sentence') {
      document.getElementById('hero-go').href = `${base}/sentence/${clip.file.slice(3, -4)}`;
      if (getSentences(d.lang)[clip.file]?.due <= today()) { $app.querySelector('h1').textContent = REVIEW.title; $app.querySelector('.hero-why').textContent = REVIEW.why; }
    }
  } else data = wordMelody(d.wordTemplate);
  const hear = document.getElementById('hero-hear');
  if (!data) { hear?.remove(); return; }
  const view = mountMelody(stage, data, { lang: d.lang, height: window.innerWidth >= 1000 ? 300 : 230, base: clip ? undefined : 34 });
  stage.insertAdjacentHTML('beforeend', `<span class="hero-bird">${kowaSvg(streak.doneToday ? 'happy' : 'calm', 44)}</span>`);
  if (hear) hear.onclick = () => playAlong(d.player, clipUrl(clip.voices?.[0] || clip.file), view);
}
