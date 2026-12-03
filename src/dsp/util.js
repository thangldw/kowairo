// Small numeric helpers shared by the DSP and scoring modules.

export function mean(a) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return a.length ? s / a.length : 0;
}

export function percentile(a, p) {
  const s = Float64Array.from(a).sort();
  if (!s.length) return NaN;
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
}

export function median(a) {
  return percentile(a, 0.5);
}

export function meanRemoved(a) {
  const m = mean(a);
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] - m;
  return out;
}

// Centered moving average with edge clamping; k is forced odd.
export function smooth(a, k) {
  const half = Math.max(0, Math.floor(k / 2));
  if (!half) return Float32Array.from(a);
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    let s = 0;
    for (let j = i - half; j <= i + half; j++) s += a[Math.min(a.length - 1, Math.max(0, j))];
    out[i] = s / (2 * half + 1);
  }
  return out;
}

export function resampleLinear(a, n) {
  const out = new Float32Array(n);
  if (a.length === 1) return out.fill(a[0]);
  for (let i = 0; i < n; i++) {
    const p = (i * (a.length - 1)) / (n - 1);
    const k = Math.min(a.length - 2, Math.floor(p));
    out[i] = a[k] + (a[k + 1] - a[k]) * (p - k);
  }
  return out;
}

// Linear interpolation over NaN runs, in place; leading/trailing NaNs take the nearest value.
export function fillGaps(a) {
  let prev = -1;
  for (let i = 0; i < a.length; i++) {
    if (Number.isNaN(a[i])) continue;
    if (prev < 0) for (let j = 0; j < i; j++) a[j] = a[i];
    else for (let j = prev + 1; j < i; j++) a[j] = a[prev] + ((a[i] - a[prev]) * (j - prev)) / (i - prev);
    prev = i;
  }
  if (prev >= 0) for (let j = prev + 1; j < a.length; j++) a[j] = a[prev];
  return a;
}
