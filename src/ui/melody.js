// A sentence written on its own melody: each word stands as high as the voice says it and as large
// as it is loud. Long sentences run over several rows.

import { esc } from './notation.js';

const SVG_FONT = 'var(--sans)';
const weightOf = (db) => (db > -4 ? 700 : db > -9 ? 600 : 400);
const sizeOf = (db, base) => base * (0.78 + 0.5 * Math.max(0, Math.min(1, 1 + db / 14)));

// Splits units into rows of about equal width. widths: px per unit; returns [first, end) pairs.
// A unit wider than `max` gets a row of its own.
export function melodyRows(widths, max) {
  const total = widths.reduce((a, b) => a + b, 0), target = total / Math.max(1, Math.ceil(total / max));
  const rows = [];
  let start = 0, sum = 0;
  widths.forEach((w, i) => {
    if (i > start && (sum + w > max || sum + w / 2 > target)) { rows.push([start, i]); start = i; sum = 0; }
    sum += w;
  });
  if (widths.length) rows.push([start, widths.length]);
  return rows;
}

const smooth = (pts) => pts.map(([t, v], i) => { const n = pts.slice(Math.max(0, i - 1), i + 2).filter((p) => Math.abs(p[0] - t) < 0.08); return [t, n.reduce((a, p) => a + p[1], 0) / n.length]; });

let ctx = null;
const textWidth = (text, size, weight, family) => { ctx ||= document.createElement('canvas').getContext('2d'); ctx.font = `${weight} ${size}px ${family}`; return ctx.measureText(text).width; };

// data: { units: [text, start, end, dB][], pitch: [t, semitones][] }.
// opts: { lang, user: [t, st][], bad: unit index, height: px, base: font px, label }.
// Returns { seek(t), user(points) }; t is the time in the native clip.
export function mountMelody(el, data, opts = {}) {
  const { units } = data, W = el.clientWidth || 320, spaced = opts.lang === 'en';
  const family = getComputedStyle(el).getPropertyValue(spaced ? '--sans' : '--display') || 'sans-serif';
  let base = opts.base || Math.max(19, Math.min(38, W / 17));
  const gap = spaced ? 0.34 : 0.12;
  const widthsAt = (b) => units.map(([text, , , db]) => { const s = sizeOf(db, b); return textWidth(text, s, weightOf(db), family) + b * gap; });
  let widths = widthsAt(base), rows = melodyRows(widths, W);
  while (base > 14 && (widths.some((w) => w > W) || rows.length * base * 3.1 > (opts.height || Infinity))) { base -= 1; widths = widthsAt(base); rows = melodyRows(widths, W); }

  const pitch = smooth(data.pitch), sorted = pitch.map((p) => p[1]).sort((a, b) => a - b);
  const q = (f) => sorted[Math.round(f * (sorted.length - 1))] ?? 0;
  const hi = Math.max(4, q(0.98)), lo = Math.min(-4, q(0.04));
  const head = base * 1.75, wave = Math.max(base * 1.7, Math.min(W * 0.42, (opts.height || 0) / rows.length - head - 10)), rowH = head + wave + 10;
  const H = rowH * rows.length;
  const y = (row, st) => row * rowH + head + (1 - (Math.max(lo - 1.5, Math.min(hi + 1.5, st)) - lo) / (hi - lo)) * wave;

  const slot = [];
  rows.forEach(([a, b], row) => {
    const used = widths.slice(a, b).reduce((s, w) => s + w, 0), slack = rows.length === 1 || row < rows.length - 1 || used > W * 0.7 ? Math.min(1.35, W / used) : 1;
    let x = 0;
    for (let i = a; i < b; i++) { slot[i] = { row, x0: x, x1: x + widths[i] * slack }; x = slot[i].x1; }
  });
  const unitAt = (t) => { let k = 0; while (k + 1 < units.length && t >= units[k + 1][1]) k++; return k; };
  const xAt = (t) => { const k = unitAt(t), [, s, e] = units[k], end = k + 1 < units.length ? Math.max(e, units[k + 1][1]) : e; return slot[k].x0 + Math.min(1, Math.max(0, (t - s) / (end - s))) * (slot[k].x1 - slot[k].x0); };
  const path = (pts, breakSec) => {
    let d = '', prev = null;
    for (const [t, st] of pts) {
      const row = slot[unitAt(t)].row, join = prev && prev.row === row && t - prev.t <= breakSec;
      d += `${join ? 'L' : 'M'}${xAt(t).toFixed(1)} ${y(row, st).toFixed(1)}`;
      if (!join) d += 'h0'; // a lone point still shows as a dot
      prev = { row, t };
    }
    return d;
  };
  const words = units.map(([text, s, e, db], i) => {
    const own = pitch.filter(([t]) => t >= s && t <= e), near = own.length ? own : [pitch.reduce((a, p) => (Math.abs(p[0] - s) < Math.abs(a[0] - s) ? p : a), pitch[0] || [0, 0])];
    const top = Math.max(...near.map((p) => p[1])), size = sizeOf(db, base), { row, x0, x1 } = slot[i];
    return `<text data-u="${i}"${opts.bad === i ? ' class="bad"' : ''} x="${((x0 + x1) / 2).toFixed(1)}" y="${(y(row, top) - base * 0.5).toFixed(1)}" text-anchor="middle" font-size="${size.toFixed(1)}" font-weight="${weightOf(db)}">${esc(text)}</text>`;
  }).join('');
  const bad = slot[opts.bad];
  const line = path(pitch, 0.2);
  const label = opts.label || `${units.map((u) => u[0]).join(spaced ? ' ' : '')}. Chữ đứng cao là lên giọng, chữ to là nói mạnh.`;
  el.innerHTML = `<svg class="melody" width="${W}" height="${H.toFixed(0)}" viewBox="0 0 ${W} ${H.toFixed(0)}" role="img" aria-label="${esc(label)}" style="font-family:${spaced ? SVG_FONT : 'var(--display)'}">
    ${bad ? `<rect class="mel-zone" x="${bad.x0.toFixed(1)}" y="${(bad.row * rowH).toFixed(1)}" width="${(bad.x1 - bad.x0).toFixed(1)}" height="${rowH.toFixed(1)}" rx="10"/>` : ''}
    <path class="mel-band" d="${line}"/><path class="mel-line" d="${line}"/><path class="mel-you" d="${opts.user ? path(smooth(opts.user), 0.2) : ''}"/>${words}<circle class="mel-dot" r="7" visibility="hidden"/></svg>`;
  const dot = el.querySelector('.mel-dot'), texts = [...el.querySelectorAll('text')], you = el.querySelector('.mel-you');
  const first = units[0][1], last = units.at(-1)[2];
  return {
    seek(t) {
      const on = t >= first && t <= last, k = on ? unitAt(t) : -1;
      texts.forEach((n, i) => n.classList.toggle('now', i === k));
      const p = on && pitch.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a), pitch[0]);
      const show = p && Math.abs(p[0] - t) < 0.12;
      dot.setAttribute('visibility', show ? 'visible' : 'hidden');
      if (show) { dot.setAttribute('cx', xAt(t)); dot.setAttribute('cy', y(slot[k].row, p[1])); }
    },
    user(points) { you.setAttribute('d', path(points.filter(([t]) => t >= first && t <= last), 0.2)); },
  };
}

// Plays a native clip while the dot runs along its melody. Resolves when it ends or is stopped.
export async function playAlong(player, url, view) {
  const done = player.playUrl(url), clip = player.clip;
  let live = true;
  const tick = () => { if (!live) return; view.seek(clip?.audio.currentTime ?? -1); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  await done;
  live = false;
  view.seek(-1);
}

// A single word's textbook pattern in the same form, from its contour template.
export function wordMelody(tpl) {
  return { units: tpl.labels.map((text, i) => [text, tpl.edges[i][0], tpl.edges[i][1], -2]), pitch: Array.from(tpl.st, (st, i) => [(i + 0.5) / tpl.st.length, st]) };
}
