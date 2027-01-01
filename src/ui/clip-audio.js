// The bundled native clips: the list with texts, and the samples of one clip.
import { resample } from '../dsp/resample.js';

let list = null;
export async function clipsOf(lang) {
  list ||= fetch('audio/shadow/library.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));
  try { return (await list).clips[lang] || []; } catch { list = null; return []; }
}
export const clipUrl = (file) => `audio/shadow/${file}`;

const samples = new Map();
export function clipSamples(player, file) {
  if (!samples.has(file)) {
    samples.set(file, (async () => {
      const r = await fetch(clipUrl(file));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const b = await player.context().decodeAudioData(await r.arrayBuffer());
      return resample(b.getChannelData(0), b.sampleRate, 16000);
    })().catch((e) => { samples.delete(file); throw e; }));
  }
  return samples.get(file);
}
