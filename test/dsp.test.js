import assert from 'node:assert/strict';
import test from 'node:test';

import { extractContour } from '../src/dsp/contour.js';
import { dtw } from '../src/dsp/dtw.js';
import { trackPitch } from '../src/dsp/pitch.js';
import { checkQuality } from '../src/dsp/quality.js';
import { resample } from '../src/dsp/resample.js';
import { median } from '../src/dsp/util.js';
import { synth } from './helpers/synth.js';

const SR = 16000;
const voicedHz = (track) => Array.from(track.f0).filter((f) => f > 0);

test('YIN tracks steady tones within 1%', () => {
  for (const hz of [90, 120, 220, 330, 440]) {
    const track = trackPitch(synth(() => hz, () => 1, 0.5), SR);
    const got = median(voicedHz(track));
    assert.ok(Math.abs(got - hz) / hz < 0.01, `${hz} Hz tracked as ${got.toFixed(2)}`);
  }
});

test('YIN follows a glide and stays silent on silence and noise', () => {
  const track = trackPitch(synth((t) => 150 + 200 * t, () => 1, 0.6), SR);
  const v = voicedHz(track);
  assert.ok(v[2] < 175 && v[v.length - 3] > 245, `glide ${v[2]} -> ${v[v.length - 3]}`);
  // Leading 350 ms is noise floor only: no frame there may be voiced.
  for (let i = 0; i < track.f0.length; i++) if (track.times[i] < 0.3) assert.equal(track.f0[i], 0);
  const noiseOnly = trackPitch(synth(() => 0, () => 1, 0.5, { noiseDb: -20 }), SR);
  assert.ok(voicedHz(noiseOnly).length <= 2, 'noise tracked as voiced');
});

test('YIN survives 15 dB SNR', () => {
  const track = trackPitch(synth(() => 180, () => 1, 0.5, { noiseDb: -30, level: 0.3 }), SR);
  const v = voicedHz(track);
  assert.ok(v.length > 35, `only ${v.length} voiced frames`);
  assert.ok(Math.abs(median(v) - 180) < 3);
});

test('resampler keeps pitch from 48 kHz and 44.1 kHz', () => {
  for (const sr of [48000, 44100]) {
    const x = synth(() => 200, () => 1, 0.5, { sr });
    const y = resample(x, sr, SR);
    assert.ok(Math.abs(y.length - (x.length * SR) / sr) <= 1);
    assert.ok(Math.abs(median(voicedHz(trackPitch(y, SR))) - 200) < 2);
  }
});

test('contour bridges unvoiced gaps and is mean-removed', () => {
  const f0 = (t) => (t > 0.2 && t < 0.26 ? 0 : 140 * Math.pow(2, t));
  const c = extractContour(trackPitch(synth(f0, () => 1, 0.5), SR));
  assert.equal(c.st.length, 64);
  assert.ok(Math.abs(c.st.reduce((a, b) => a + b, 0)) < 1e-2);
  assert.ok(c.voiced.includes(0), 'gap not marked unvoiced');
  for (let i = 1; i < 64; i++) assert.ok(c.st[i] - c.st[i - 1] > -0.3, 'rise not monotonic across gap');
  assert.ok(c.st[63] - c.st[0] > 4.5, `span ${c.st[63] - c.st[0]}`);
});

test('DTW absorbs a time shift that plain distance does not', () => {
  const n = 64;
  const a = Float32Array.from({ length: n }, (_, i) => (i < 24 ? 0 : 5));
  const b = Float32Array.from({ length: n }, (_, i) => (i < 32 ? 0 : 5));
  let plain = 0;
  for (let i = 0; i < n; i++) plain += (a[i] - b[i]) ** 2;
  const { cost, path } = dtw(a, b);
  assert.ok(cost < plain / n / 10, `dtw ${cost} vs plain ${plain / n}`);
  assert.deepEqual(path[0], [0, 0]);
  assert.deepEqual(path[path.length - 1], [n - 1, n - 1]);
});

test('quality gate flags clipping, silence and heavy noise, passes clean audio', () => {
  const clean = synth(() => 150, () => 1, 0.5);
  assert.deepEqual(checkQuality(clean, trackPitch(clean, SR)).blocking, []);
  const clipped = clean.map((v) => Math.max(-1, Math.min(1, v * 12)));
  assert.ok(checkQuality(clipped, trackPitch(clipped, SR)).blocking.includes('clipping'));
  const silent = synth(() => 0, () => 0, 0.5);
  assert.ok(checkQuality(silent, trackPitch(silent, SR)).blocking.includes('too_quiet'));
  const noisy = synth(() => 150, () => 1, 0.5, { noiseDb: -12, level: 0.2 });
  assert.ok(checkQuality(noisy, trackPitch(noisy, SR)).blocking.includes('noisy'));
});

test('takes are stored as 16-bit PCM and read back', async () => {
  const { toPcm16, fromPcm16 } = await import('../src/audio/takes.js');
  const x = Float32Array.from([0, 0.5, -0.5, 1.2, -1.2]);
  const back = fromPcm16(toPcm16(x));
  assert.ok(Math.abs(back[1] - 0.5) < 1e-3 && Math.abs(back[2] + 0.5) < 1e-3);
  assert.ok(back[3] <= 1 && back[4] >= -1.001); // clipped, not wrapped
});
