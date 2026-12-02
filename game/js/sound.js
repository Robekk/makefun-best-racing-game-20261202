// sound.js — a small WebAudio voice for the game: no audio files at all.
//
// An engine note (two detuned oscillators through a low-pass filter whose
// pitch and brightness follow the car's speed) plus short blips for the
// countdown, near misses, contact and the boost. The context is created
// lazily on the player's first input, as browsers require, and every call
// is safe before that: silence until then.

const SoundLib = (() => {
  'use strict';

  let ac = null;
  let engineOscA = null;
  let engineOscB = null;
  let engineFilter = null;
  let engineGain = null;

  function ensure() {
    if (ac) {
      if (ac.state === 'suspended') ac.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    ac = new Ctor();
    engineOscA = ac.createOscillator();
    engineOscA.type = 'sawtooth';
    engineOscB = ac.createOscillator();
    engineOscB.type = 'square';
    engineFilter = ac.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 380;
    engineGain = ac.createGain();
    engineGain.gain.value = 0;
    engineOscA.connect(engineFilter);
    engineOscB.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ac.destination);
    engineOscA.start();
    engineOscB.start();
  }

  function engine(speedPct, boosting, running) {
    if (!ac) return;
    const t = ac.currentTime;
    const pitch = 50 + speedPct * 180 + (boosting ? 26 : 0);
    engineOscA.frequency.setTargetAtTime(pitch, t, 0.06);
    engineOscB.frequency.setTargetAtTime(pitch * 0.5 + 3, t, 0.06);
    engineFilter.frequency.setTargetAtTime(300 + speedPct * 950, t, 0.1);
    engineGain.gain.setTargetAtTime(running ? 0.03 + speedPct * 0.05 : 0, t, 0.09);
  }

  function blip(freq, dur, type, vol, delay) {
    if (!ac) return;
    const t = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol || 0.1, t);
    gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  return {
    ensure,
    engine,
    countBeep(isGo) {
      blip(isGo ? 880 : 440, isGo ? 0.34 : 0.15, 'square', 0.09);
    },
    nearMiss() {
      blip(1318, 0.09, 'sine', 0.09);
      blip(1760, 0.13, 'sine', 0.07, 0.05);
    },
    thud() {
      blip(88, 0.26, 'sawtooth', 0.15);
    },
    boost() {
      blip(280, 0.4, 'sawtooth', 0.05);
      blip(560, 0.34, 'sine', 0.05, 0.06);
    },
  };
})();
