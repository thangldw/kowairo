// Synthetic "speech" for tests: a harmonic source following an F0 function, with unvoiced
// stretches, background noise, and silence around it. Deterministic given a seed.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// f0(t) returns Hz, or 0 for an unvoiced stretch; amp(t) returns 0..1.
export function synth(f0, amp, dur, opts = {}) {
  const { sr = 16000, noiseDb = -45, lead = 0.35, tail = 1.0, seed = 1, level = 0.3 } = opts;
  const total = Math.round((lead + dur + tail) * sr);
  const x = new Float32Array(total);
  const rng = mulberry32(seed);
  const noise = Math.pow(10, noiseDb / 20);
  let phase = 0;
  for (let i = 0; i < total; i++) {
    const t = i / sr - lead;
    let v = 0;
    if (t >= 0 && t < dur) {
      const f = f0(t), a = amp(t);
      if (f > 0) {
        phase += (2 * Math.PI * f) / sr;
        for (let h = 1; h <= 8; h++) v += Math.sin(h * phase) / h;
        v *= a * level * 0.6;
      } else {
        v = a * level * 0.08 * (rng() * 2 - 1);
      }
    }
    // Sum of uniforms is close enough to Gaussian for a noise floor.
    x[i] = v + noise * (rng() + rng() + rng() - 1.5);
  }
  return x;
}

export function stToHz(base, st) {
  return base * Math.pow(2, st / 12);
}
