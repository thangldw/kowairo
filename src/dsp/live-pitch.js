// Pitch while the learner is still speaking, for the line that follows the voice. Rough on purpose:
// the take is analysed again as a whole once it ends.

import { trackPitch } from './pitch.js';
import { resample } from './resample.js';

const KEEP_SEC = 0.12, GATE_DB = -28;

export class LivePitch {
  constructor() { this.tail = new Float32Array(0); this.time = 0; this.loudest = 0; this.done = 0; this.hz = []; }

  // Feeds one block; returns the new points [seconds since the start, Hz].
  push(chunk, sampleRate) {
    const keep = Math.round(KEEP_SEC * sampleRate), all = new Float32Array(this.tail.length + chunk.length);
    all.set(this.tail); all.set(chunk, this.tail.length);
    const start = this.time - this.tail.length / sampleRate;
    this.time += chunk.length / sampleRate;
    this.tail = all.slice(-keep);
    const tr = trackPitch(resample(all, sampleRate, 16000), 16000), out = [];
    for (let i = 0; i < tr.f0.length; i++) {
      this.loudest = Math.max(this.loudest * 0.9995, tr.rms[i]);
      const t = start + tr.times[i];
      if (t <= this.done || !tr.f0[i] || tr.rms[i] < 0.004 || tr.rms[i] < this.loudest * 10 ** (GATE_DB / 20)) continue;
      out.push([t, tr.f0[i]]); this.done = t; this.hz.push(tr.f0[i]);
    }
    return out;
  }
}
