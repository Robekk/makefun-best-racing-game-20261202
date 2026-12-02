// rng.js — deterministic helpers: a seeded random generator and the ?shot=
// scene selector the screenshot renders use. Nothing here reads the clock or
// the network, so a shot scene is the same picture every time it is opened.
'use strict';

// mulberry32: tiny seeded PRNG, good enough for scattering palms and signs.
function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Which staged scene (if any) the page was opened with: ?shot=title, ?shot=race,
// ?shot=boost or ?shot=finish freeze the game in that state for a screenshot.
// No parameter means the live, playable game.
function shotName() {
  const m = /[?&]shot=([a-z]+)/.exec(window.location.search || '');
  return m ? m[1] : '';
}

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function overlap(aPos, aHalf, bPos, bHalf) {
  return Math.abs(aPos - bPos) < (aHalf + bHalf);
}
