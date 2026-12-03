// Samples a list of prosodic units (morae / syllables) into a fixed-length target contour.
// A unit is { label, dur, pts: [[fraction, semitones], ...], en?: dB }.

import { meanRemoved, smooth } from '../dsp/util.js';

function interp(pts, f) {
  if (f <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (f <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return y0 + ((y1 - y0) * (f - x0)) / (x1 - x0);
    }
  }
  return pts[pts.length - 1][1];
}

export function buildTemplate(units, n, smoothFrac = 0.3) {
  const total = units.reduce((a, u) => a + u.dur, 0);
  let acc = 0;
  const edges = units.map((u) => {
    const e0 = acc;
    acc += u.dur;
    return [e0 / total, acc / total];
  });
  const raw = new Float32Array(n), en = new Float32Array(n);
  let ui = 0;
  for (let i = 0; i < n; i++) {
    const pos = (i + 0.5) / n;
    while (ui < units.length - 1 && pos >= edges[ui][1]) ui++;
    raw[i] = interp(units[ui].pts, (pos - edges[ui][0]) / (edges[ui][1] - edges[ui][0]));
    en[i] = units[ui].en ?? 0;
  }
  const k = Math.round((n / units.length) * smoothFrac);
  return {
    st: meanRemoved(smooth(raw, k)),
    en: meanRemoved(smooth(en, k)),
    raw,
    edges,
    labels: units.map((u) => u.label),
    totalDur: total,
  };
}
