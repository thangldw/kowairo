// Windowed-sinc resampler. Used instead of OfflineAudioContext so the result does not depend
// on which sample rates a given browser accepts.

export function resample(x, srIn, srOut) {
  if (srIn === srOut) return x;
  const ratio = srIn / srOut;
  const n = Math.floor(x.length / ratio);
  const y = new Float32Array(n);
  const fc = Math.min(1, srOut / srIn) * 0.95; // cutoff as a fraction of the input Nyquist
  const half = Math.ceil(12 / fc);
  for (let i = 0; i < n; i++) {
    const p = i * ratio;
    const k0 = Math.floor(p);
    let acc = 0, norm = 0;
    const kEnd = Math.min(x.length - 1, k0 + half);
    for (let k = Math.max(0, k0 - half + 1); k <= kEnd; k++) {
      const tt = k - p;
      const a = Math.PI * fc * tt;
      const h = (tt === 0 ? 1 : Math.sin(a) / a) * (0.5 + 0.5 * Math.cos((Math.PI * tt) / half));
      acc += x[k] * h;
      norm += h;
    }
    y[i] = norm ? acc / norm : 0;
  }
  return y;
}
