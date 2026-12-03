// Per-phoneme scoring from a CTC phoneme recogniser. Pure functions, no model code here.
// `logp` is frames x vocab log-probabilities (Float32Array, row-major); id 0 is the CTC blank.

export function logSoftmaxRows(logits, frames, vocab) {
  const out = new Float32Array(logits.length);
  for (let t = 0; t < frames; t++) {
    let max = -Infinity;
    for (let v = 0; v < vocab; v++) max = Math.max(max, logits[t * vocab + v]);
    let sum = 0;
    for (let v = 0; v < vocab; v++) sum += Math.exp(logits[t * vocab + v] - max);
    const lse = max + Math.log(sum);
    for (let v = 0; v < vocab; v++) out[t * vocab + v] = logits[t * vocab + v] - lse;
  }
  return out;
}

// What the model heard, with no expectation: best label per frame, repeats and blanks removed.
export function greedyDecode(logp, frames, vocab) {
  const ids = [];
  let prev = 0;
  for (let t = 0; t < frames; t++) {
    let best = 0;
    for (let v = 1; v < vocab; v++) if (logp[t * vocab + v] > logp[t * vocab + best]) best = v;
    if (best !== 0 && best !== prev) ids.push(best);
    prev = best;
  }
  return ids;
}

// Viterbi forced alignment. `sets` holds, per expected phoneme, the ids accepted at that position
// (the phoneme itself plus its legitimate variants). Returns one [startFrame, endFrame) span per
// phoneme (the frames where the path sits on it), or null if the audio is too short to fit them.
export function forcedAlign(logp, frames, vocab, sets) {
  const L = sets.length, S = L * 2 + 1;
  if (!L || frames < L) return null;
  const emit = (t, s) => {
    if (s % 2 === 0) return logp[t * vocab];
    let p = 0;
    for (const id of sets[(s - 1) / 2]) p += Math.exp(logp[t * vocab + id]);
    return Math.log(p + 1e-30);
  };
  const overlaps = (a, b) => a.some((id) => b.includes(id));
  let prev = new Float64Array(S).fill(-Infinity);
  const back = new Int8Array(frames * S);
  prev[0] = emit(0, 0);
  prev[1] = emit(0, 1);
  for (let t = 1; t < frames; t++) {
    const cur = new Float64Array(S).fill(-Infinity);
    for (let s = 0; s < S; s++) {
      let best = prev[s], step = 0;
      if (s > 0 && prev[s - 1] > best) { best = prev[s - 1]; step = 1; }
      // Skipping the blank between two phonemes is allowed unless they could be the same sound.
      if (s > 1 && s % 2 && prev[s - 2] > best && !overlaps(sets[(s - 1) / 2], sets[(s - 3) / 2])) { best = prev[s - 2]; step = 2; }
      cur[s] = best + emit(t, s);
      back[t * S + s] = step;
    }
    prev = cur;
  }
  let s = S > 1 && prev[S - 2] > prev[S - 1] ? S - 2 : S - 1;
  if (prev[s] === -Infinity) return null;
  const spans = sets.map(() => [frames, 0]);
  for (let t = frames - 1; t >= 0; t--) {
    if (s % 2) { const k = (s - 1) / 2; spans[k][0] = Math.min(spans[k][0], t); spans[k][1] = Math.max(spans[k][1], t + 1); }
    s -= back[t * S + s];
  }
  return spans;
}

// Per expected phoneme: `score` is the average probability of the accepted sounds over the
// aligned frames; `heard` is the strongest sound outside the accepted set, with its probability.
// `parts` splits `score` over the accepted symbols (used to tell Mandarin tones of one final apart).
export function scorePhonemes(logp, frames, vocab, sets) {
  const spans = forcedAlign(logp, frames, vocab, sets);
  if (!spans) return null;
  return sets.map((ids, k) => {
    const [a, b] = spans[k];
    const mean = new Float64Array(vocab);
    for (let t = a; t < b; t++) for (let v = 1; v < vocab; v++) mean[v] += Math.exp(logp[t * vocab + v]) / (b - a);
    const all = Float64Array.from(mean); // probability of every symbol in the span, before the accepted ones are removed
    let score = 0;
    const parts = ids.map((id) => mean[id]); // probability of each accepted symbol, in the order given
    for (const id of ids) { score += mean[id]; mean[id] = 0; }
    let heard = 1;
    for (let v = 2; v < vocab; v++) if (mean[v] > mean[heard]) heard = v;
    return { start: a, end: b, score, parts, heard, heardScore: mean[heard], all };
  });
}

// ok: the accepted sound is there. wrong: another sound clearly took its place. unclear: neither;
// for a sound that only adds length (second half of a long vowel, っ) this means it is missing.
export function verdict(p, threshold, win = 0.5) {
  if (p.score >= threshold) return 'ok';
  return p.heardScore >= win ? 'wrong' : 'unclear';
}

// Tone of one Mandarin final. `shares` maps tone -> share of the final's probability. ok: an
// accepted tone holds at least `threshold`. wrong: another tone clearly holds it instead.
export function toneVerdict(shares, accepted, threshold, win = 0.5) {
  const own = Math.max(...accepted.map((t) => shares[t] || 0));
  let heard = null;
  for (const [t, v] of Object.entries(shares)) if (!accepted.includes(Number(t)) && (heard === null || v > shares[heard])) heard = Number(t);
  if (own >= threshold) return { verdict: 'ok', heard: null };
  return heard !== null && shares[heard] >= win ? { verdict: 'wrong', heard } : { verdict: 'unclear', heard: null };
}
