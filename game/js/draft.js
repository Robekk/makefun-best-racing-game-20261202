// draft.js — the slipstream gauge and the boost it buys.
//
// Sit in a rival's tow and the gauge fills over about a second and a half.
// Out of the tow it leaks away slowly. A full gauge can be spent with one
// press: the boost burns the whole gauge over a couple of seconds and,
// while it burns, the car's top speed and acceleration stretch. There is
// no partial spend — a boost is a decision, not a dial.

const DraftLib = (() => {
  'use strict';

  const FILL_SECONDS = 1.5;  // tow time from empty to full
  const BURN_SECONDS = 2.3;  // boost time from full to empty
  const LEAK_SECONDS = 7;    // time for a stored gauge to fade away

  const state = { meter: 0, active: false };

  function reset() {
    state.meter = 0;
    state.active = false;
  }

  function update(dt, inTow) {
    if (state.active) {
      state.meter -= dt / BURN_SECONDS;
      if (state.meter <= 0) {
        state.meter = 0;
        state.active = false;
      }
    } else if (inTow) {
      state.meter = Math.min(1, state.meter + dt / FILL_SECONDS);
    } else {
      state.meter = Math.max(0, state.meter - dt / LEAK_SECONDS);
    }
    return state;
  }

  // Spend a full gauge. Returns true when the boost actually fired.
  function fire() {
    if (!state.active && state.meter >= 0.999) {
      state.active = true;
      return true;
    }
    return false;
  }

  function ready() {
    return !state.active && state.meter >= 0.999;
  }

  return { state, reset, update, fire, ready };
})();
