// Captures one take from the microphone with the browser's voice processing switched off.
// Echo cancellation, noise suppression and auto gain are built for calls; they erode
// consonants and flatten loudness, which is exactly what a pronunciation scorer measures.

import { Endpointer } from './endpointer.js';

const CONSTRAINTS = {
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  video: false,
};

// iOS/iPadOS Safari (16.4+): without this, playback after a recording stays quiet and comes
// out of the earpiece. Other browsers do not have the API and need nothing.
function setAudioSession(type) {
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* unsupported type */ }
}

export class Recorder {
  constructor() {
    this.ctx = null;
    this.moduleLoaded = false;
    this.active = false;
  }

  async start({ onLevel, onChunk, onAutoStop, endpoint } = {}) {
    // Created before the first await so it still counts as started by the user's tap.
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    setAudioSession('play-and-record');
    this.stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
    try {
      if (this.ctx.state !== 'running') await this.ctx.resume();
      if (!this.moduleLoaded) {
        await this.ctx.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url));
        this.moduleLoaded = true;
      }
    } catch (err) {
      this.release();
      throw err;
    }
    const track = this.stream.getAudioTracks()[0];
    const s = track.getSettings ? track.getSettings() : {};
    this.info = {
      label: track.label || '',
      sampleRate: this.ctx.sampleRate,
      echoCancellation: s.echoCancellation,
      noiseSuppression: s.noiseSuppression,
      autoGainControl: s.autoGainControl,
    };
    this.chunks = [];
    this.endpointer = new Endpointer(endpoint);
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, 'recorder', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
    // The graph must reach the destination to be pulled; the zero gain keeps it silent.
    this.sink = this.ctx.createGain();
    this.sink.gain.value = 0;
    this.source.connect(this.node).connect(this.sink).connect(this.ctx.destination);
    this.node.port.onmessage = (e) => {
      if (e.data === 'flushed') { this.onFlushed?.(); return; }
      if (!this.active && !this.flushing) return;
      const chunk = e.data;
      this.chunks.push(chunk);
      let sum = 0;
      for (let i = 0; i < chunk.length; i++) sum += chunk[i] * chunk[i];
      const rms = Math.sqrt(sum / chunk.length);
      onLevel?.(rms);
      onChunk?.(chunk, this.ctx.sampleRate);
      if (this.active && this.endpointer.feed(rms, (chunk.length / this.ctx.sampleRate) * 1000)) onAutoStop?.();
    };
    this.active = true;
  }

  async stop() {
    if (!this.active) return null;
    this.active = false;
    this.flushing = true;
    await new Promise((resolve) => {
      this.onFlushed = resolve;
      this.node.port.postMessage('flush');
      setTimeout(resolve, 300);
    });
    this.flushing = false;
    const total = this.chunks.reduce((a, c) => a + c.length, 0);
    const samples = new Float32Array(total);
    let off = 0;
    for (const c of this.chunks) { samples.set(c, off); off += c.length; }
    const info = this.info;
    this.release();
    return { samples, sampleRate: info.sampleRate, info };
  }

  // The microphone is released after every take: the indicator goes off, and on iOS playback
  // returns to the loudspeaker instead of the earpiece.
  release() {
    this.active = false;
    try { this.source?.disconnect(); this.node?.disconnect(); this.sink?.disconnect(); } catch { /* already gone */ }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = this.source = this.node = this.sink = null;
    setAudioSession('playback');
  }
}

export function looksLikeBluetooth(label) {
  return /airpods|bluetooth|hands-?free|headset|buds|beats/i.test(label || '');
}
