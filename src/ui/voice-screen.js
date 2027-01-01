// The voice profile: the sentence that shows it best, the one thing to change, and every aspect.
import { loadCheckTake } from '../audio/takes.js';
import { MELODY } from '../data/melody.js';
import { adviseSentence } from '../scoring/intonation.js';
import { AXES, firstFix } from '../scoring/profile.js';
import { mean } from '../dsp/util.js';
import { adviceText, axisName, LEVEL_NAME } from './advice.js';
import { clipUrl } from './clip-audio.js';
import { mountMelody, playAlong } from './melody.js';
import { navHtml } from './nav.js';
import { esc } from './notation.js';

const LANG_TAG = { ja: 'ja', zh: 'zh-CN', en: 'en' };
const TITLE = { intonation: 'Sửa ngữ điệu câu trước', rhythm: 'Sửa nhịp nói trước', sounds: 'Sửa từng âm trước', ear: 'Luyện tai trước' };
const dayText = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('vi-VN', { day: 'numeric', month: 'long' });

function why(axis, c, d) {
  const clips = c.clips || [], avg = (k) => mean(clips.map((x) => x[k]));
  const ears = c.ears || [], words = (c.words || []).filter((v) => v !== 'uncertain');
  if (!c.levels[axis]) {
    if (axis === 'word' || axis === 'sounds') return d.canWords ? `Đọc tám từ để đo phần này. <a href="#/${d.lang}/measure/words">Đọc tám từ</a>` : 'Cần bộ nhận dạng âm mới chấm được đáng tin. Bật ở mục “Chấm từng âm” bên dưới.';
    return `Chưa đủ bản thu để kết luận. <a href="#/${d.lang}/measure">Đo lại</a>`;
  }
  switch (axis) {
    case 'intonation': return `Giọng bạn lên xuống ${avg('range').toFixed(1)} nửa cung, hai người mẫu ${avg('refRange').toFixed(1)}. ${c.levels.intonation === 1 ? 'Hầu hết người bản xứ lên xuống nhiều hơn thế, nên người nghe khó nhận ra từ nào là ý chính.' : c.levels.intonation === 2 ? 'Độ lên xuống ổn hoặc gần ổn, nhưng chưa rơi đúng những từ người mẫu nhấn.' : 'Lên xuống đủ rộng và khá đúng chỗ.'}`;
    case 'rhythm': { const t = avg('tempo'), n = clips.reduce((a, x) => a + x.extraPauses, 0); return `${t > 1.1 ? `Bạn nói chậm hơn mẫu ${Math.round((t - 1) * 100)}%` : t < 0.9 ? `Bạn nói nhanh hơn mẫu ${Math.round((1 - t) * 100)}%` : 'Tốc độ của bạn khớp với mẫu'}, ${n ? `ngắt thừa ${n} chỗ trong hai câu` : 'không ngắt thừa chỗ nào'}.`; }
    case 'word': return `Đúng ${words.filter((v) => v === 'match').length} trên ${words.length} từ app chấm chắc chắn được.`;
    case 'sounds': return `App nghe đúng ${c.sounds.ok} trên ${c.sounds.n} âm trong tám từ. <a href="#/reading">Đọc một đoạn 30 giây</a> để xét đủ các âm.`;
    default: return `Nghe đúng ${ears.filter(Boolean).length} trên ${ears.length} giai điệu.`;
  }
}

const num = (v) => v.toFixed(1).replace('.', ',');
const pace = (v) => (v > 1.1 ? `chậm hơn mẫu ${Math.round((v - 1) * 100)}%` : v < 0.9 ? `nhanh hơn mẫu ${Math.round((1 - v) * 100)}%` : 'khớp với mẫu');
// First check against the latest one: heard first, then what the levels say.
function changeHtml(d) {
  const { change: g, lang } = d;
  if (!g) return '';
  const names = (l) => l.map((a) => axisName(a, lang).toLowerCase()).join(', ');
  const say = g.up.length ? `Lên bậc: ${names(g.up)}.${g.down.length ? ` Xuống bậc: ${names(g.down)}.` : ''}` : g.down.length ? `Xuống bậc: ${names(g.down)}. Một lần đo có thể lệch vì mệt, micro hay phòng ồn.` : 'Chưa mặt nào đổi bậc. Mỗi bậc khá rộng, nên hãy nghe hai bản thu bên dưới.';
  return `<section class="change" data-up="${g.up.join(' ')}" data-down="${g.down.join(' ')}"><h2>Sau ${g.days} ngày</h2><p>${say}</p>
    ${g.clips.map((c, i) => `<div class="change-clip"><p lang="${LANG_TAG[lang]}">${esc(MELODY[c.file].units.map((u) => u[0]).join(lang === 'en' ? ' ' : ''))}</p>
      <div class="voice-hear"><button type="button" data-then="${i}" hidden>Nghe ngày ${dayText(g.from.day)}</button><button type="button" data-now="${i}" hidden><i class="k-you"></i>Nghe ngày ${dayText(g.to.day)}</button></div></div>`).join('')}
    ${g.range ? `<p class="hint">Độ lên xuống: ${num(g.range[0])} nửa cung, giờ ${num(g.range[1])}. Tốc độ: ${pace(g.tempo[0])}, giờ ${pace(g.tempo[1])}. Số nhỏ có thể đổi giữa hai lần đo dù giọng không đổi.</p>` : ''}</section>`;
}

// d: { lang, player, owner, check, change, recheck, top, cards, canWords, go: { href, label } }
export function renderVoice($app, d) {
  const c = d.check;
  if (!c) {
    $app.innerHTML = `<main class="shell" id="voice"><div class="wrap">${d.top}<h1>Giọng của bạn</h1><p class="lead">Chưa có bản đo nào. Bài đo mất khoảng ba phút và chỉ ra điều đáng sửa nhất.</p>
      <p class="voice-go"><a class="btn" href="#/${d.lang}/measure">Đo giọng</a></p><div class="voice-cards">${d.cards}</div></div></main>${navHtml('voice', d.lang)}`;
    return;
  }
  const fix = firstFix(c.levels), clips = c.clips || [];
  const advice = clips.map((x) => adviseSentence(x, d.lang)), i = Math.max(0, advice.findIndex((a) => a.key !== 'good')), clip = clips[i];
  const title = !fix ? (Object.values(c.levels).some(Boolean) ? 'Các mặt đã đo đều tốt' : 'Chưa đủ để kết luận') : fix === 'word' ? { ja: 'Sửa cao độ từ trước', zh: 'Sửa thanh điệu trước', en: 'Sửa trọng âm từ trước' }[d.lang] : TITLE[fix];
  $app.innerHTML = `
    <main class="shell" id="voice" data-fix="${fix || ''}"><div class="wrap">${d.top}
      <h1>${title}</h1>
      <p class="lead">${clip && (fix === 'intonation' || fix === 'rhythm') ? adviceText(advice[i], MELODY[clip.file].units, LANG_TAG[d.lang])[1] : fix ? why(fix, c, d) : Object.values(c.levels).some(Boolean) ? 'Tập thêm câu dài hơn để giữ giọng.' : 'Bài đo chưa có đủ bản thu.'}</p>
      ${clip ? `<div class="voice-stage" lang="${LANG_TAG[d.lang]}"></div>
      <div class="voice-hear"><button type="button" id="hear"><i class="k-model"></i>Nghe người mẫu</button><button type="button" id="mine" hidden><i class="k-you"></i>Nghe giọng bạn</button></div>` : ''}
      <p class="voice-go"><a class="btn" href="${d.go.href}">${d.go.label}</a></p>
      ${changeHtml(d)}
      <ul class="axes">${AXES.map((a) => { const l = c.levels[a]; return `<li class="${a === fix ? 'first' : ''}" data-axis="${a}" data-level="${l}"><details><summary><b>${axisName(a, d.lang)}</b><em>${LEVEL_NAME[l]}${a === fix ? ', sửa trước' : ''}</em><span class="steps" aria-hidden="true">${l ? [1, 2, 3].map((n) => `<i class="${n <= l ? 'on' : ''}"></i>`).join('') : ''}</span></summary><p>${why(a, c, d)}</p></details></li>`; }).join('')}</ul>
      ${c.free ? `<details class="free-notes"><summary>Khi bạn nói tự do</summary><ul>${c.free.map((r) => `<li><b>${esc(r.label.replace(/ \(.*/, ''))}.</b> ${esc(r.advice)}</li>`).join('')}</ul></details>` : ''}
      <p class="hint">Đo ngày ${dayText(c.day)}. Đây là ước lượng từ vài lượt thu, không phải điểm thi. Bản thu chỉ nằm trên máy này và không có trong file sao lưu. ${d.recheck && !d.recheck.due ? `Hẹn đo lại ngày ${dayText(d.recheck.day)}. ` : ''}<a href="#/${d.lang}/measure">Đo lại</a></p>
      <div class="voice-cards">${d.cards}</div>
    </div></main>${navHtml('voice', d.lang)}`;
  d.change?.clips.forEach(({ file }, i) => [['then', d.change.from.day], ['now', d.change.to.day]].forEach(async ([k, day]) => {
    const x = await loadCheckTake(d.owner, day, file), b = $app.querySelector(`[data-${k}="${i}"]`);
    if (x && b) { b.hidden = false; b.onclick = () => d.player.playSamples(x, 16000); }
  }));
  if (!clip) return;
  const view = mountMelody($app.querySelector('.voice-stage'), MELODY[clip.file], { lang: d.lang, user: clip.user, bad: advice[i].unit ?? undefined, height: window.innerWidth >= 1000 ? 280 : 240 });
  document.getElementById('hear').onclick = () => playAlong(d.player, clipUrl(clip.file), view);
  loadCheckTake(d.owner, c.day, clip.file).then((x) => {
    const b = document.getElementById('mine');
    if (x && b) { b.hidden = false; b.onclick = () => d.player.playSamples(x, 16000); }
  });
}
