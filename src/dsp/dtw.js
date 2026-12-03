// Banded dynamic time warping (Sakoe-Chiba, symmetric step pattern) between a user contour
// and a template. Extra feature channels (slope, energy) are passed as { u, t, w }.

export function dtw(u, t, opts = {}) {
  const { band = 0.25, extra = [] } = opts;
  const n = u.length, m = t.length, cols = m + 1;
  const w = Math.max(Math.ceil(band * Math.max(n, m)), Math.abs(n - m));
  const D = new Float64Array((n + 1) * cols).fill(Infinity);
  const B = new Uint8Array((n + 1) * cols); // 0 = diagonal, 1 = up (i-1), 2 = left (j-1)
  D[0] = 0;
  for (let i = 1; i <= n; i++) {
    const jc = Math.round((i * m) / n);
    const j1 = Math.min(m, jc + w);
    for (let j = Math.max(1, jc - w); j <= j1; j++) {
      let c = (u[i - 1] - t[j - 1]) ** 2;
      for (const ch of extra) c += ch.w * (ch.u[i - 1] - ch.t[j - 1]) ** 2;
      const idx = i * cols + j;
      let best = D[idx - cols - 1] + 2 * c, dir = 0;
      const up = D[idx - cols] + c;
      if (up < best) { best = up; dir = 1; }
      const left = D[idx - 1] + c;
      if (left < best) { best = left; dir = 2; }
      D[idx] = best;
      B[idx] = dir;
    }
  }
  const path = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    path.push([i - 1, j - 1]);
    const dir = B[i * cols + j];
    if (dir === 0) { i--; j--; } else if (dir === 1) i--; else j--;
  }
  path.reverse();
  return { cost: D[n * cols + m] / (n + m), path };
}
