// Lines up two recordings of the same sentence by how they sound, so that pitch can be compared
// word by word even when the learner is slower or pauses elsewhere. Mel cepstra and dynamic time
// warping; pure functions over 16 kHz samples.

const SR = 16000, N_FFT = 512, HOP_SEC = 0.02, N_MEL = 24, N_CEP = 13;
const HOP = HOP_SEC * SR;

const mel = (f) => 2595 * Math.log10(1 + f / 700), hz = (m) => 700 * (10 ** (m / 2595) - 1);
const WINDOW = Float64Array.from({ length: N_FFT }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N_FFT));
const BANDS = (() => {
  const lo = mel(100), hi = mel(7000), c = Array.from({ length: N_MEL + 2 }, (_, i) => (hz(lo + ((hi - lo) * i) / (N_MEL + 1)) * N_FFT) / SR);
  return Array.from({ length: N_MEL }, (_, m) => {
    const out = [];
    for (let k = Math.ceil(c[m]); k <= c[m + 2]; k++) out.push([k, k <= c[m + 1] ? (k - c[m]) / (c[m + 1] - c[m]) : (c[m + 2] - k) / (c[m + 2] - c[m + 1])]);
    return out;
  });
})();

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
      for (let i = k; i < n; i += len) {
        const j = i + len / 2, xr = re[j] * wr - im[j] * wi, xi = re[j] * wi + im[j] * wr;
        re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi;
      }
    }
  }
}

// Cepstra per 20 ms frame, each coefficient scaled to zero mean and unit spread over the speech in
// the clip, which removes most of the difference between voices and microphones.
export function features(x) {
  const n = Math.max(0, Math.floor((x.length - N_FFT) / HOP) + 1), ceps = [], loud = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    const re = new Float64Array(N_FFT), im = new Float64Array(N_FFT);
    for (let i = 0; i < N_FFT; i++) re[i] = (x[f * HOP + i] - (i ? 0.95 * x[f * HOP + i - 1] : 0)) * WINDOW[i];
    fft(re, im);
    const e = BANDS.map((b) => Math.log(b.reduce((a, [k, w]) => a + w * (re[k] ** 2 + im[k] ** 2), 0) + 1e-8));
    loud[f] = e.reduce((a, v) => a + v, 0) / N_MEL;
    ceps.push(Float64Array.from({ length: N_CEP }, (_, q) => e.reduce((a, v, m) => a + v * Math.cos((Math.PI * q * (m + 0.5)) / N_MEL), 0)));
  }
  const top = [...loud].sort((a, b) => b - a)[Math.floor(n * 0.05)] ?? 0;
  const speech = Array.from(loud, (v) => v > top - 5); // natural log of power: about 22 dB
  for (let q = 0; q < N_CEP; q++) {
    const v = ceps.filter((_, f) => speech[f]).map((c) => c[q]), m = v.reduce((a, b) => a + b, 0) / (v.length || 1);
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length || 1)) || 1;
    for (const c of ceps) c[q] = (c[q] - m) / sd;
  }
  return { ceps, first: Math.max(0, speech.indexOf(true)), last: speech.lastIndexOf(true) };
}

// Maps times of recording A to times in recording B. Returns { at(t), cost }: `cost` is the average
// distance along the path (lower = more alike), null when either clip has no speech.
export function alignAudio(xa, xb) {
  const a = features(xa), b = features(xb), n = a.last - a.first + 1, m = b.last - b.first + 1;
  if (a.last < 0 || b.last < 0 || n < 10 || m < 10) return null;
  const D = new Float64Array(n * m).fill(Infinity), back = new Uint8Array(n * m);
  const dist = (i, j) => { let s = 0; const p = a.ceps[a.first + i], q = b.ceps[b.first + j]; for (let k = 0; k < N_CEP; k++) s += (p[k] - q[k]) ** 2; return Math.sqrt(s / N_CEP); };
  const band = Math.max(25, 0.3 * m);
  for (let i = 0; i < n; i++) {
    const mid = (i * (m - 1)) / (n - 1);
    for (let j = Math.max(0, Math.floor(mid - band)); j <= Math.min(m - 1, mid + band); j++) {
      const d = dist(i, j), k = i * m + j;
      if (!i && !j) { D[k] = d; continue; }
      const diag = i && j ? D[k - m - 1] : Infinity, up = i ? D[k - m] + 0.2 : Infinity, left = j ? D[k - 1] + 0.2 : Infinity;
      const best = Math.min(diag, up, left);
      D[k] = best + d; back[k] = best === diag ? 0 : best === up ? 1 : 2;
    }
  }
  const sum = new Float64Array(n), cnt = new Uint16Array(n);
  let steps = 0, total = 0;
  for (let i = n - 1, j = m - 1; ;) {
    sum[i] += j; cnt[i]++; steps++; total += dist(i, j);
    if (!i && !j) break;
    const s = back[i * m + j];
    if (s !== 2) i--;
    if (s !== 1) j--;
  }
  const at = (t) => {
    const f = Math.min(n - 1, Math.max(0, t / HOP_SEC - a.first)), i = Math.floor(f), u = f - i;
    const v = (k) => sum[k] / cnt[k];
    return (b.first + (i + 1 < n ? v(i) * (1 - u) + v(i + 1) * u : v(i))) * HOP_SEC;
  };
  return { at, cost: total / steps };
}
