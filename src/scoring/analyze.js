// Whole pipeline for one take: samples -> quality gate -> contour -> verdict.
// Pure, so the same code path runs in the app and in the Node tests.

import { extractContour } from '../dsp/contour.js';
import { trackPitch } from '../dsp/pitch.js';
import { checkQuality } from '../dsp/quality.js';
import { resample } from '../dsp/resample.js';
import { DRIVERS } from './langs.js';
import { canClassify, pitchItem } from './listen-pitch.js';
import { fitExpected, scoreAttempt } from './score.js';
import { scoreChunk, scoreFocus } from './sentence.js';
import { scoreRegister, scoreTerminal } from './terminal.js';

export const ANALYSIS_RATE = 16000;

// `reference` is the ending level of the paired statement, for register-comparison drills.
// `trackOptions` overrides the pitch tracker's settings (used by the real-speech benchmark).
export function analyze(samples, sampleRate, item, lang, reference, trackOptions) {
  const x = resample(samples, sampleRate, ANALYSIS_RATE);
  const track = trackPitch(x, ANALYSIS_RATE, trackOptions);
  const quality = checkQuality(x, track);
  if (quality.blocking.length) return { quality, contour: null, result: null };
  const contour = extractContour(track);
  if (!contour) {
    quality.blocking.push('no_voice');
    return { quality, contour: null, result: null };
  }
  let result = null;
  if (item.mode === 'register') result = scoreRegister(contour, item, reference);
  else if (item.kind === 'terminal') result = scoreTerminal(contour, item);
  else if (item.kind === 'focus') result = scoreFocus(contour, item);
  else if (item.kind === 'chunk') result = scoreChunk(contour, item);
  else if (item.kind !== 'listen') result = scoreAttempt(contour, item, DRIVERS[lang]);
  // Sound drills stay self-rated, but their pitch is still compared with the model when known.
  let pitch = null;
  const model = pitchItem(lang, item);
  if (model) pitch = (canClassify(lang, model) ? scoreAttempt : fitExpected)(contour, model, DRIVERS[lang]);
  return { quality, contour, result, pitch };
}
