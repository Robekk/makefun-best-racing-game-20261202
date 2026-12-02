// slipstream.js — the game's signature move: tuck in behind a rival and the
// tow fills a meter; spend a full meter on a boost burst that stretches the
// car's top speed until the meter runs dry.
'use strict';

const BOOST_SECONDS = 2.4;
const SLIP_RANGE = 1500;      // how far behind a rival the tow can be felt

// Advance the meter for one step. Fills while the player sits in a rival's
// tow at speed, drains while boosting, leaks slowly on an empty road.
function updateSlipstream(state, dt) {
  if (state.boosting > 0) {
    state.boosting = Math.max(0, state.boosting - dt);
    state.meter = state.boosting / BOOST_SECONDS;
    return;
  }
  const tow = state.speed > MAX_SPEED * 0.35 ? rivalAhead(state.total, state.playerX, SLIP_RANGE) : null;
  if (tow) {
    const closeness = 1 - tow.dist / SLIP_RANGE;
    state.meter = clamp(state.meter + dt * (0.35 + 0.55 * closeness), 0, 1);
    state.inTow = true;
  } else {
    state.meter = clamp(state.meter - dt * 0.10, 0, 1);
    state.inTow = false;
  }
}

// Spend the meter. Only a full meter fires, so a boost is a decision, not a
// habit. Returns true when the burst actually started.
function tryBoost(state) {
  if (state.meter >= 0.999 && state.boosting <= 0 && state.spin <= 0) {
    state.boosting = BOOST_SECONDS;
    return true;
  }
  return false;
}

function effectiveMaxSpeed(state) {
  return MAX_SPEED * (state.boosting > 0 ? 1.22 : 1);
}
