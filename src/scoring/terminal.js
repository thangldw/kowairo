// Sentence-final pitch movement: does the last stretch of the utterance rise or fall?
// Works on the normalised contour, so it is independent of the words in the sentence.

export const TERMINAL = {
  tail: 0.25,     // fraction of the voiced span treated as the ending
  minRise: 2.5,   // st the voice must climb from the tail's lowest point to count as a rise
  minFall: 1.5,   // st the voice must drop from the tail's highest point to count as a fall
};

export function scoreTerminal(contour, item) {
  const st = contour.st, n = st.length;
  const from = Math.floor(n * (1 - TERMINAL.tail));
  let lo = Infinity, hi = -Infinity;
  for (let i = from; i < n - 3; i++) { lo = Math.min(lo, st[i]); hi = Math.max(hi, st[i]); }
  const end = (st[n - 1] + st[n - 2] + st[n - 3]) / 3;
  const up = end - lo, down = hi - end;
  let detected = null;
  if (up >= TERMINAL.minRise && up > down) detected = 'rise';
  else if (down >= TERMINAL.minFall && up < 1) detected = 'fall';
  const verdict = !detected ? 'uncertain' : detected === item.expect ? 'match' : 'mismatch';
  return { kind: 'terminal', verdict, expectedId: item.expect, detectedId: detected || 'unclear', up, down, tailFrom: from / n, score: verdict === 'match' ? 100 : 0 };
}

// Mandarin questions without 吗 keep every tone's shape and raise the pitch of the ending
// instead, so "rise or fall" is the wrong test. The learner first says the sentence as a
// statement (item.expect === 'base'); the question is then judged against that take of the
// very same words, which cancels out the tones.
export const REGISTER = {
  minRaise: 2,    // st the ending must sit above the statement's ending to count as a question
  maxSame: 0.5,   // st below which the ending was clearly not raised
};

export function tailLevel(contour) {
  const st = contour.st, from = Math.floor(st.length * (1 - TERMINAL.tail));
  let sum = 0;
  for (let i = from; i < st.length; i++) sum += st[i];
  return contour.meanSt + sum / (st.length - from);
}

export function scoreRegister(contour, item, reference) {
  const level = tailLevel(contour);
  const base = { kind: 'terminal', mode: 'register', expectedId: item.expect, level, tailFrom: 1 - TERMINAL.tail };
  if (item.expect === 'base') return { ...base, verdict: 'match', detectedId: 'base', score: 100 };
  if (reference == null) return { ...base, verdict: 'uncertain', detectedId: 'unclear', needsBase: true, score: 0 };
  const raise = level - reference;
  const verdict = raise >= REGISTER.minRaise ? 'match' : raise <= REGISTER.maxSame ? 'mismatch' : 'uncertain';
  return { ...base, verdict, detectedId: verdict === 'match' ? 'raised' : verdict === 'mismatch' ? 'base' : 'unclear', raise, score: verdict === 'match' ? 100 : 0 };
}
