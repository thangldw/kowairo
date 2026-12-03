// Sentence-level drills that go beyond the final rise or fall.
//
// focus - which part of the sentence carries the emphasis. The sentence is split into parts with
//         rough length weights (syllables or morae); the part where the voice peaks is the one
//         the listener hears as emphasised.
// chunk - where the speaker pauses. Only the number of pauses inside the sentence is judged.
//
// Both work on the normalised contour. Thresholds are set by reasoning and synthetic takes, not
// yet by recordings of learners.

export const FOCUS = {
  margin: 1.0,       // st by which the strongest part must beat the next one
  declination: 2.0,  // st of natural downward drift over a sentence, credited back to later parts
  energy: 0.15,      // st per dB: loudness counts a little towards prominence
  slack: 0.04,       // part boundaries are approximate; look this far past each edge
};

export function partEdges(item) {
  const total = item.weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  return item.weights.map((w) => [acc / total, (acc += w) / total]);
}

export function scoreFocus(contour, item) {
  const n = contour.st.length, edges = partEdges(item);
  const peak = edges.map(([a, b]) => {
    let best = -Infinity;
    for (let i = Math.max(0, Math.floor((a - FOCUS.slack) * (n - 1))); i <= Math.min(n - 1, Math.ceil((b + FOCUS.slack) * (n - 1))); i++) {
      if (!contour.voiced[i]) continue;
      best = Math.max(best, contour.st[i] + (FOCUS.declination * i) / (n - 1) + FOCUS.energy * contour.en[i]);
    }
    return best;
  });
  const order = peak.map((_, k) => k).sort((x, y) => peak[y] - peak[x]);
  const lead = peak[order[0]] - peak[order[1]];
  const detected = lead >= FOCUS.margin ? order[0] : null;
  const verdict = detected === null ? 'uncertain' : detected === item.focus ? 'match' : 'mismatch';
  return { kind: 'sentence', mode: 'focus', verdict, expectedId: String(item.focus), detectedId: detected === null ? 'unclear' : String(detected), lead, edges, score: verdict === 'match' ? 100 : 0 };
}

export function scoreChunk(contour, item) {
  const verdict = contour.pauses === item.pauses ? 'match' : 'mismatch';
  return { kind: 'sentence', mode: 'chunk', verdict, expectedId: String(item.pauses), detectedId: String(contour.pauses), pauses: contour.pauses, score: verdict === 'match' ? 100 : 0 };
}
