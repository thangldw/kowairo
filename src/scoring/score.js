// Closed-set prosody scoring: fit every candidate pattern's template to the learner's contour
// and report which one matches best. A mismatch is only reported when the gap is clear.

import { dtw } from '../dsp/dtw.js';
import { buildTemplate } from './template.js';

// Not calibrated against human raters yet; tune these once labelled learner audio exists.
export const PARAMS = {
  band: 0.12,             // DTW warp limit as a fraction of the contour length
  slopeWeight: 6,         // weight of the pitch-slope channel (st per point) against pitch height
  minSlope: 0.3,          // a best fit needing less range than this means the take was monotone
  scaleMin: 0.5,          // allowed pitch-range scaling of a template
  scaleMax: 1.8,
  uncertainMargin: 0.25,  // relative MSE gap below which a mismatch is not reported
  maxRmse: 4.5,           // st; a best fit worse than this is too far from every pattern to judge
  tau: 3,                 // st; score = 100 * exp(-(rmse / tau)^2)
};

function slopes(a) {
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const lo = Math.max(0, i - 2), hi = Math.min(a.length - 1, i + 2);
    out[i] = (a[hi] - a[lo]) / (hi - lo);
  }
  return out;
}

// Fits a target ({ st, en }) to a contour; exported for shadowing, where the target is another recording.
export function fit(contour, tpl, wE = 0) {
  const u = contour.st, t = tpl.st;
  const uD = slopes(u), tD = slopes(t);
  const scaled = new Float32Array(t.length), scaledD = new Float32Array(t.length);
  const extra = [{ u: uD, t: scaledD, w: PARAMS.slopeWeight }];
  if (wE) extra.push({ u: contour.en, t: tpl.en, w: wE });
  let a = 1, b = 0, raw = 1, res;
  for (let iter = 0; ; iter++) {
    for (let j = 0; j < t.length; j++) { scaled[j] = a * t[j] + b; scaledD[j] = a * tD[j]; }
    res = dtw(u, scaled, { band: PARAMS.band, extra });
    if (iter === 2) break;
    // Least-squares range (a) and register (b) along the current alignment.
    let su = 0, stt = 0;
    for (const [i, j] of res.path) { su += u[i]; stt += t[j]; }
    const mu = su / res.path.length, mt = stt / res.path.length;
    let cov = 0, vr = 0;
    for (const [i, j] of res.path) { cov += (u[i] - mu) * (t[j] - mt); vr += (t[j] - mt) ** 2; }
    raw = vr / res.path.length > 0.25 ? cov / vr : 1; // a level template has no range to fit
    a = Math.min(PARAMS.scaleMax, Math.max(PARAMS.scaleMin, raw));
    b = mu - a * mt;
  }
  return { mse: res.cost, a, b, raw, path: res.path };
}

export function scoreAttempt(contour, item, driver) {
  const n = contour.st.length;
  const expId = driver.expectedId(item);
  const ranked = driver.candidateIds(item)
    .map((id) => {
      const tpl = buildTemplate(driver.units(item, id), n, driver.smoothing);
      return { id, tpl, ...fit(contour, tpl, driver.energyWeight) };
    })
    .sort((x, y) => x.mse - y.mse);
  const best = ranked[0];
  const exp = ranked.find((r) => r.id === expId);
  const rmse = Math.sqrt(exp.mse);
  let verdict;
  const flat = best.raw < PARAMS.minSlope;
  if (flat || Math.sqrt(best.mse) > PARAMS.maxRmse) verdict = 'uncertain';
  else if (best.id === expId) verdict = 'match';
  else if ((exp.mse - best.mse) / exp.mse < PARAMS.uncertainMargin) verdict = 'uncertain';
  else verdict = 'mismatch';
  return {
    verdict,
    flat,
    expectedId: expId,
    detectedId: best.id,
    rmse,
    score: Math.round(100 * Math.exp(-((rmse / PARAMS.tau) ** 2))),
    expected: exp,
    ranked: ranked.map((r) => ({ id: r.id, rmse: Math.sqrt(r.mse), scale: r.a })),
  };
}

// Maps the expected template onto the learner's own time axis for drawing.
export function alignForDisplay(exp, n) {
  const { path, a, b, tpl } = exp;
  const m = tpl.st.length;
  const sum = new Float64Array(n), cnt = new Uint16Array(n);
  const firstI = new Int32Array(m).fill(-1);
  for (const [i, j] of path) {
    sum[i] += a * tpl.st[j] + b;
    cnt[i]++;
    if (firstI[j] < 0) firstI[j] = i;
  }
  const target = new Float32Array(n);
  for (let i = 0; i < n; i++) target[i] = cnt[i] ? sum[i] / cnt[i] : 0;
  const toUser = (e) => (e <= 0 ? 0 : e >= 1 ? 1 : firstI[Math.min(m - 1, Math.round(e * m))] / n);
  return { target, edges: tpl.edges.map(([e0, e1]) => [toUser(e0), toUser(e1)]) };
}

// How far the learner's pitch sat from the fitted target inside each unit (mora / syllable),
// in semitones; positive = higher than the model. `edges` come from alignForDisplay.
export function unitDeviations(contour, target, edges) {
  const n = contour.st.length;
  return edges.map(([e0, e1]) => {
    const a = Math.min(n - 1, Math.floor(e0 * n)), b = Math.max(a + 1, Math.min(n, Math.ceil(e1 * n)));
    let sum = 0;
    for (let i = a; i < b; i++) sum += contour.st[i] - target[i];
    return sum / (b - a);
  });
}

// Fits only the expected pattern (no classification): for long utterances, where the number of
// possible patterns explodes, and for drills whose pitch is shown but not graded.
export function fitExpected(contour, item, driver) {
  const expId = driver.expectedId(item);
  const tpl = buildTemplate(driver.units(item, expId), contour.st.length, driver.smoothing);
  const expected = { id: expId, tpl, ...fit(contour, tpl, driver.energyWeight) };
  const rmse = Math.sqrt(expected.mse);
  return { verdict: null, expectedId: expId, detectedId: expId, rmse, score: Math.round(100 * Math.exp(-((rmse / PARAMS.tau) ** 2))), expected, ranked: [] };
}
