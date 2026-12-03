// Decides when a take is over: speech was heard and then followed by sustained silence.
// Fed one block level at a time, so it is independent of the audio API and easy to test.

export class Endpointer {
  constructor({ calibrateMs = 150, minSpeechMs = 120, silenceMs = 800, maxMs = 6000 } = {}) {
    Object.assign(this, { calibrateMs, minSpeechMs, silenceMs, maxMs });
    this.t = 0;
    this.noise = 0;
    this.speechMs = 0;
    this.silentMs = 0;
  }

  // Returns true when recording should stop.
  feed(rms, ms) {
    this.t += ms;
    if (this.t >= this.maxMs) return true;
    if (this.t <= this.calibrateMs) {
      this.noise = Math.max(this.noise, rms);
      return false;
    }
    // Capped so that someone who starts talking during calibration is still detected.
    const threshold = Math.min(0.04, Math.max(0.008, this.noise * 3));
    if (rms > threshold) {
      this.speechMs += ms;
      this.silentMs = 0;
    } else if (this.speechMs >= this.minSpeechMs) {
      this.silentMs += ms;
    }
    return this.silentMs >= this.silenceMs;
  }
}
