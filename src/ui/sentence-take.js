// Recording one sentence against a native clip, shared by the voice check and sentence practice:
// the learner's line follows the voice, then the take is checked and compared.
import { LivePitch } from '../dsp/live-pitch.js';
import { trackPitch } from '../dsp/pitch.js';
import { checkQuality } from '../dsp/quality.js';
import { resample } from '../dsp/resample.js';
import { median } from '../dsp/util.js';
import { comparePhrase, compareSentence } from '../scoring/intonation.js';
import { clipSamples } from './clip-audio.js';

// view: () => the mounted melody (it may be redrawn meanwhile). Rejects when the microphone fails.
export function startSentence({ recorder, view, data, baseHz, onLevel, onEnd }) {
  const live = new LivePitch(), pts = [], t0 = data.units[0][1], span = data.units.at(-1)[2] - t0;
  let begin = null;
  return recorder.start({
    onLevel,
    onChunk(chunk, rate) {
      for (const [t, hz] of live.push(chunk, rate)) { begin ??= t; pts.push([t0 + (t - begin), hz]); }
      if (!pts.length) return;
      const mid = pts.length > 40 ? median(pts.map((p) => p[1])) : baseHz || median(pts.map((p) => p[1]));
      // The rough live tracker sometimes reads an octave low: a point nearer to the voice when doubled is.
      view()?.user(pts.map(([t, hz]) => { const st = 12 * Math.log2(hz / mid); return [t, st < -9 ? st + 12 : st]; }));
    },
    onAutoStop: onEnd,
    endpoint: { silenceMs: 1200, maxMs: (span * 2.5 + 4) * 1000 },
  });
}

// -> { x, blocked: reason[] } or { x, cmp } once the recording has stopped; null if there was none.
// phrase: data holds only a part of the clip.
export async function endSentence({ recorder, player, file, data, phrase = false }) {
  const take = await recorder.stop();
  if (!take) return null;
  await new Promise((r) => setTimeout(r, 30));
  const x = resample(take.samples, take.sampleRate, 16000), q = checkQuality(x, trackPitch(x, 16000));
  if (q.blocking.length) return { x, blocked: q.blocking };
  const cmp = (phrase ? comparePhrase : compareSentence)(await clipSamples(player, file), data.units, x);
  return cmp ? { x, cmp } : { x, blocked: ['no_voice'] };
}
