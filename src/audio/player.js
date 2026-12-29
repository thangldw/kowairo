// Playback: the learner's own take, a hummed version of the target melody, and device TTS.

import { resample } from '../dsp/resample.js';
import { encodeWav } from '../dsp/wav.js';

export class Player {
  context() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state !== 'running') this.ctx.resume();
    return this.ctx;
  }

  stop() {
    try { this.current?.stop(); } catch { /* not started */ }
    this.current = null;
    if (this.clip) {
      this.clip.audio.pause();
      if (this.clip.url) URL.revokeObjectURL(this.clip.url);
      this.clip.done();
      this.clip = null;
    }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  // Plays a clip at a slower or faster rate. An <audio> element is used because browsers
  // time-stretch it without shifting the pitch, which a buffer source does not do.
  // Resolves when the clip ends or playback is stopped.
  playClip(samples, sampleRate, rate = 1) {
    this.stop();
    const url = URL.createObjectURL(new Blob([encodeWav(samples, sampleRate)], { type: 'audio/wav' }));
    const audio = new Audio(url);
    audio.preservesPitch = true;
    audio.webkitPreservesPitch = true; // older iOS Safari
    audio.playbackRate = rate;
    return new Promise((resolve) => {
      const clip = { audio, url, done: resolve };
      this.clip = clip;
      const finish = () => { if (this.clip === clip) this.stop(); else resolve(); };
      audio.onended = audio.onerror = finish;
      audio.play().catch(finish);
    });
  }

  // A recording by URL (a native speaker's take). Resolves when it ends or is stopped.
  playUrl(src) {
    this.stop();
    const audio = new Audio(src);
    return new Promise((resolve) => {
      const clip = { audio, url: null, done: resolve };
      this.clip = clip;
      const finish = () => { if (this.clip === clip) this.stop(); else resolve(); };
      audio.onended = audio.onerror = finish;
      audio.play().catch(finish);
    });
  }

  playSamples(samples, sampleRate) {
    this.stop();
    const ctx = this.context();
    let buf;
    try {
      buf = ctx.createBuffer(1, samples.length, sampleRate);
    } catch {
      // Some browsers reject low buffer rates; fall back to the context's own rate.
      samples = resample(samples, sampleRate, ctx.sampleRate);
      buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    }
    buf.getChannelData(0).set(samples);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
    this.current = src;
  }

  // Plays a semitone curve as a plain tone: the pitch movement with no consonants or vowels.
  // Unlike TTS, this is right by construction.
  hum(stCurve, durSec, baseHz) {
    this.humSequence([stCurve], durSec, baseHz);
  }

  // Several curves one after another with a short gap, e.g. "what you said" then "the target".
  humSequence(curves, durSec, baseHz, gapSec = 0.45) {
    this.stop();
    const ctx = this.context();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    const nodes = curves.map((curve, i) => {
      const t0 = ctx.currentTime + 0.05 + i * (durSec + gapSec);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueCurveAtTime(Float32Array.from(curve, (st) => baseHz * Math.pow(2, st / 12)), t0, durSec);
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(0.25, t0 + 0.03);
      gain.gain.setValueAtTime(0.25, t0 + durSec - 0.06);
      gain.gain.linearRampToValueAtTime(0, t0 + durSec);
      osc.connect(gain);
      osc.start(t0);
      osc.stop(t0 + durSec + 0.02);
      return osc;
    });
    this.current = { stop: () => nodes.forEach((n) => { try { n.stop(); } catch { /* already ended */ } }) };
  }

  // The rhythm of a word as drum beats, a loud low one on the stressed syllable. Resolves when done.
  beats(count, strong) {
    this.stop();
    const ctx = this.context(), step = 0.34, t0 = ctx.currentTime + 0.05;
    const nodes = Array.from({ length: count }, (_, i) => {
      const on = i === strong, t = t0 + i * step, osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.setValueAtTime(on ? 210 : 330, t);
      osc.frequency.exponentialRampToValueAtTime(on ? 95 : 260, t + 0.12);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(on ? 0.7 : 0.13, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (on ? 0.3 : 0.09));
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
      return osc;
    });
    this.current = { stop: () => nodes.forEach((n) => { try { n.stop(); } catch { /* already ended */ } }) };
    return new Promise((resolve) => setTimeout(resolve, 1000 * (count * step + 0.15)));
  }

  // Two quick rising notes: the "that was right" signal.
  chime() {
    const ctx = this.context();
    const t0 = ctx.currentTime + 0.02;
    [[660, 0], [990, 0.11]].forEach(([hz, at]) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0, t0 + at);
      gain.gain.linearRampToValueAtTime(0.14, t0 + at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + at + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + 0.25);
    });
  }

  // The device's voices for a language (any region), the exact locale first.
  voicesFor(lang) {
    if (!('speechSynthesis' in window)) return [];
    const prefix = lang.slice(0, 2).toLowerCase();
    return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(prefix))
      .sort((a, b) => (b.lang.replace('_', '-') === lang) - (a.lang.replace('_', '-') === lang));
  }

  // The learner's chosen voice (this.pref.voice[lang], by name) when the device still has it.
  voiceFor(lang) {
    const voices = this.voicesFor(lang);
    return voices.find((v) => v.name === this.pref?.voice?.[lang]) || voices[0] || null;
  }

  // speak(), resolving when the voice has finished (or was stopped, or never started).
  speakAsync(text, lang) {
    this.stop();
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang; u.rate = this.pref?.rate || 0.85;
      const v = this.voiceFor(lang);
      if (v) u.voice = v;
      const timer = setTimeout(resolve, 15000 + text.length * 200); // some engines never fire "end"
      u.onend = u.onerror = () => { clearTimeout(timer); resolve(); };
      speechSynthesis.speak(u);
    });
  }

  speak(text, lang) {
    this.stop();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = this.pref?.rate || 0.85;
    const v = this.voiceFor(lang);
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }
}
