// audio.js — every sound is an oscillator the game starts itself: a two-voice
// engine whose pitch follows the speedo, plus short bleeps for the countdown,
// near misses, lap lines and the boost. No audio files, nothing to load.
'use strict';

const GameAudio = {
  ctx: null,
  engineOsc: null,
  engineSub: null,
  engineGain: null,

  // Browsers only let audio start after a gesture; main.js calls this from the
  // first key press or click. Safe to call again, and safe where audio is
  // unavailable (it just stays silent).
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.engineOsc = this.ctx.createOscillator();
      this.engineSub = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      this.engineOsc.type = 'sawtooth';
      this.engineSub.type = 'square';
      this.engineGain.gain.value = 0.0;
      this.engineOsc.connect(this.engineGain);
      this.engineSub.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineSub.start();
    } catch (e) {
      this.ctx = null;
    }
  },

  // Pitch and volume track the car: idle growl, working snarl, boost scream.
  setEngine(speedPct, boosting, running) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const f = 55 + speedPct * 165 + (boosting ? 40 : 0);
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(f / 2, t, 0.05);
    this.engineGain.gain.setTargetAtTime(running ? 0.05 + speedPct * 0.05 : 0.0, t, 0.08);
  },

  beep(freq, seconds, type, volume) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume || 0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + seconds);
  },

  countdown(final) { this.beep(final ? 880 : 440, final ? 0.35 : 0.15, 'square', 0.09); },
  nearMiss() { this.beep(1320, 0.09, 'sine', 0.07); },
  lapLine() { this.beep(660, 0.12, 'square', 0.07); this.beep(990, 0.2, 'square', 0.06); },
  crash() { this.beep(110, 0.3, 'sawtooth', 0.12); },
  boost() { this.beep(220, 0.4, 'sawtooth', 0.05); },
};
