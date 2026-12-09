// A short burst of confetti over the page, for a record or a new badge. Skipped when the learner
// asks for reduced motion. Drawn on one temporary canvas that removes itself.
const COLORS = ['--model', '--you', '--native', '--amber'];

export function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  c.setAttribute('aria-hidden', 'true');
  document.body.append(c);
  const dpr = devicePixelRatio || 1, w = innerWidth, h = innerHeight;
  c.width = w * dpr; c.height = h * dpr;
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const palette = COLORS.map((v) => css.getPropertyValue(v).trim() || '#0b7a75');
  const bits = Array.from({ length: 90 }, () => ({
    x: w / 2 + (Math.random() - 0.5) * w * 0.3, y: h * 0.35, vx: (Math.random() - 0.5) * 9, vy: -Math.random() * 9 - 4,
    r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, s: 5 + Math.random() * 5, col: palette[Math.floor(Math.random() * palette.length)],
  }));
  const t0 = performance.now();
  const frame = (t) => {
    const age = t - t0;
    g.clearRect(0, 0, w, h);
    g.globalAlpha = Math.max(0, 1 - age / 1600);
    for (const b of bits) {
      b.vy += 0.25; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.col; g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore();
    }
    if (age < 1600) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}

// A small message at the bottom of the screen that leaves by itself.
export function toast(html, ms = 3500) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.innerHTML = html;
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}
