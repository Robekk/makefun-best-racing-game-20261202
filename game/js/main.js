// main.js — Slipstream GP's game loop and state: the countdown, the physics
// (steering, centrifugal pull, the drift that punishes greedy cornering,
// off-road scrub), lap timing, the race clock, and the staged ?shot= scenes
// the screenshots are taken from.
'use strict';

const TIME_LIMIT = 165;
const ACCEL = MAX_SPEED / 3.2;
const BRAKE = MAX_SPEED / 1.1;
const DECEL = MAX_SPEED / 6;
const OFFROAD_DECEL = MAX_SPEED / 1.4;
const OFFROAD_MAX = MAX_SPEED / 4;
const CENTRIFUGAL = 0.32;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

buildTrack();
const minimap = buildMinimap();
resetRivals();

const keys = {};
let frozen = false;

function freshState() {
  return {
    phase: 'title',
    position: 0, distance: 0, total: PLAYER_Z,
    playerX: 0, speed: 0, steer: 0,
    spin: 0, drift: false,
    meter: 0, boosting: 0, inTow: false,
    combo: 0, comboTimer: 0, score: 0, nearMisses: 0,
    lap: 1, raceTime: 0, timeLeft: TIME_LIMIT, lapStart: 0, bestLap: null,
    countdown: 0, countdownBeeps: 4,
    banner: '', bannerSub: '', bannerT: 0, flash: '', flashT: 0,
    position1: 6, leaderName: 'CAPTAIN',
    bgFar: 0, bgNear: 0, animTime: 0,
    bestRaceTime: null,
  };
}

let state = freshState();

function setBanner(text, sub, seconds) {
  state.banner = text;
  state.bannerSub = sub || '';
  state.bannerT = seconds || 1.6;
}

function setFlash(text) {
  state.flash = text;
  state.flashT = 1.1;
}

function startRace() {
  const best = state.bestRaceTime;
  state = freshState();
  state.bestRaceTime = best;
  state.phase = 'countdown';
  state.countdown = 3.4;
  state.countdownBeeps = 4;
  resetRivals();
  placeRivalsInSegments();
}

function finishRace() {
  state.phase = 'finished';
  state.position1 = playerPosition(state.total);
  state.score += (7 - state.position1) * 1000 + Math.round(state.timeLeft) * 15;
  if (!state.bestRaceTime || state.raceTime < state.bestRaceTime) state.bestRaceTime = state.raceTime;
  GameAudio.lapLine();
}

function updateRace(dt) {
  const playerSeg = findSegment(state.position + PLAYER_Z);
  const speedPct = state.speed / MAX_SPEED;

  // Steering: keys lean the car, and the road's curve drags it outward.
  let steerKey = 0;
  if (keys.ArrowLeft || keys.KeyA) steerKey -= 1;
  if (keys.ArrowRight || keys.KeyD) steerKey += 1;
  state.steer = lerp(state.steer, steerKey, Math.min(1, dt * 10));
  const dx = dt * 2.2 * speedPct;
  state.playerX += dx * state.steer * 1.6;
  state.playerX -= dx * speedPct * playerSeg.curve * CENTRIFUGAL;

  // The drift: carry too much speed into a real corner and the rear steps
  // out — more outward slide, speed scrubbed away, smoke at the tyres.
  state.drift = Math.abs(playerSeg.curve) >= 3 && speedPct > 0.74 && state.spin <= 0;
  if (state.drift) {
    state.playerX -= dx * speedPct * playerSeg.curve * 0.22;
    state.speed -= MAX_SPEED * 0.10 * dt;
  }

  if (state.spin > 0) {
    state.spin -= dt;
    state.speed = Math.max(0, state.speed - MAX_SPEED * 0.5 * dt);
  } else if (keys.ArrowUp || keys.KeyW) {
    state.speed += ACCEL * dt * (state.boosting > 0 ? 1.5 : 1);
  } else {
    state.speed -= DECEL * dt;
  }
  if (keys.ArrowDown || keys.KeyS) state.speed -= BRAKE * dt;

  if (Math.abs(state.playerX) > 1 && state.speed > OFFROAD_MAX) state.speed -= OFFROAD_DECEL * dt;
  state.playerX = clamp(state.playerX, -2.3, 2.3);
  state.speed = clamp(state.speed, 0, effectiveMaxSpeed(state));

  state.distance += state.speed * dt;
  state.total = state.distance + PLAYER_Z;
  state.position = state.distance % trackLength;
  state.raceTime += dt;
  state.timeLeft = TIME_LIMIT - state.raceTime;

  updateRivals(dt, state.total, state.raceTime);
  placeRivalsInSegments();

  const event = resolvePlayerContact(state);
  if (event === 'crash') {
    setFlash('SPIN OUT!');
    GameAudio.crash();
  } else if (event === 'nearmiss') {
    state.combo += 1;
    state.comboTimer = 3;
    state.nearMisses += 1;
    const pts = 150 * state.combo;
    state.score += pts;
    setFlash('NEAR MISS +' + pts);
    GameAudio.nearMiss();
  }
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }

  updateSlipstream(state, dt);
  if ((keys.Space) && tryBoost(state)) {
    setFlash('BOOST!');
    GameAudio.boost();
  }

  // Lap line: crossing segment 0 with a full lap of distance behind you.
  const lapNow = Math.floor(state.distance / trackLength) + 1;
  if (lapNow > state.lap) {
    const lapTime = state.raceTime - state.lapStart;
    state.lapStart = state.raceTime;
    if (!state.bestLap || lapTime < state.bestLap) state.bestLap = lapTime;
    if (lapNow > LAP_COUNT) {
      finishRace();
      return;
    }
    state.lap = lapNow;
    setBanner(lapNow === LAP_COUNT ? 'FINAL LAP' : 'LAP ' + lapNow, 'lap ' + fmtTime(lapTime), 1.6);
    GameAudio.lapLine();
  }

  state.position1 = playerPosition(state.total);
  let leader = null;
  for (const r of rivals) if (!leader || r.total > leader.total) leader = r;
  state.leaderName = state.position1 === 1 ? 'YOU' : leader.name;

  if (state.timeLeft <= 0 && state.phase === 'race') {
    state.phase = 'gameover';
    GameAudio.crash();
  }
}

function updateCountdown(dt) {
  state.countdown -= dt;
  const beeps = Math.ceil(state.countdown);
  if (beeps < state.countdownBeeps && beeps >= 0) {
    state.countdownBeeps = beeps;
    GameAudio.countdown(beeps === 0);
  }
  if (state.countdown <= 0) {
    state.phase = 'race';
    setBanner('GO!', '', 0.7);
  }
}

// The title screen idles along the circuit on its own, rivals and all.
function updateTitle(dt) {
  state.distance += MAX_SPEED * 0.30 * dt;
  state.total = state.distance + PLAYER_Z;
  state.position = state.distance % trackLength;
  state.speed = MAX_SPEED * 0.30;
  const seg = findSegment(state.position + PLAYER_Z);
  state.playerX = lerp(state.playerX, clamp(-seg.curve * 0.16, -0.5, 0.5), dt * 1.5);
  updateRivals(dt, state.total, 0);
  placeRivalsInSegments();
}

function update(dt) {
  state.animTime += dt;
  const seg = findSegment(state.position + PLAYER_Z);
  const speedPct = state.speed / MAX_SPEED;
  state.bgFar += seg.curve * speedPct * dt * 5 + state.steer * speedPct * dt * 6;
  state.bgNear += seg.curve * speedPct * dt * 12 + state.steer * speedPct * dt * 14;
  if (state.bannerT > 0) state.bannerT -= dt;
  if (state.flashT > 0) state.flashT -= dt;
  if (state.phase === 'title') updateTitle(dt);
  else if (state.phase === 'countdown') updateCountdown(dt);
  else if (state.phase === 'race') updateRace(dt);
  GameAudio.setEngine(speedPct, state.boosting > 0, state.phase === 'race' || state.phase === 'countdown');
}

function render() {
  renderRace(ctx, state, minimap);
  if (state.phase === 'title') drawTitleScreen(ctx, state);
  if (state.phase === 'finished' || state.phase === 'gameover') drawEndScreen(ctx, state);
}

// --- staged scenes for screenshots -------------------------------------------

function setupShot(name) {
  frozen = true;
  state.animTime = 2.0;
  resetRivals();
  const setRival = (i, relTotal, offset) => {
    rivals[i].total = state.total + relTotal;
    rivals[i].z = rivals[i].total % trackLength;
    rivals[i].offset = offset;
    rivals[i].homeOffset = offset;
    rivals[i].percent = (rivals[i].z % SEG_LEN) / SEG_LEN;
  };
  if (name === 'title') {
    state.phase = 'title';
    state.distance = SEG_LEN * 96;
    state.total = state.distance + PLAYER_Z;
    state.position = state.distance % trackLength;
    state.speed = MAX_SPEED * 0.3;
    setRival(0, 2600, -0.3); setRival(1, 5200, 0.4); setRival(2, -3000, 0.1);
    setRival(3, 9000, -0.5); setRival(4, -6500, 0.2);
  } else if (name === 'race') {
    state.phase = 'race';
    state.distance = trackLength + SEG_LEN * 210;
    state.total = state.distance + PLAYER_Z;
    state.position = state.distance % trackLength;
    state.playerX = 0.25;
    state.speed = MAX_SPEED * 0.78;
    state.lap = 2;
    state.raceTime = 68.4;
    state.timeLeft = TIME_LIMIT - state.raceTime;
    state.lapStart = 7.2;
    state.bestLap = 61.2;
    state.score = 8450;
    state.combo = 3; state.comboTimer = 2;
    state.meter = 0.62; state.inTow = true;
    setRival(0, 1000, 0.1); setRival(1, 2300, -0.5); setRival(2, -1600, 0.3);
    setRival(3, -3400, -0.2); setRival(4, -5600, 0.55);
    state.position1 = playerPosition(state.total);
    state.leaderName = 'JUNIPER';
  } else if (name === 'boost') {
    state.phase = 'race';
    state.distance = SEG_LEN * 330;
    state.total = state.distance + PLAYER_Z;
    state.position = state.distance % trackLength;
    state.playerX = 0.02;
    state.boosting = 1.8;
    state.meter = 0.75;
    state.speed = MAX_SPEED * 1.04;
    state.raceTime = 31.7;
    state.timeLeft = TIME_LIMIT - state.raceTime;
    state.score = 5200;
    state.combo = 4; state.comboTimer = 2;
    setRival(0, 750, 0.08); setRival(1, 2600, -0.55); setRival(2, -2200, 0.4);
    setRival(3, 5400, 0.2); setRival(4, -4800, -0.3);
    state.position1 = playerPosition(state.total);
    state.leaderName = 'SOLACE';
  } else if (name === 'finish') {
    state.phase = 'finished';
    state.distance = trackLength * 3 + SEG_LEN * 12;
    state.total = state.distance + PLAYER_Z;
    state.position = state.distance % trackLength;
    state.speed = MAX_SPEED * 0.45;
    state.lap = 3;
    state.raceTime = 187.3;
    state.bestLap = 59.8;
    state.nearMisses = 9;
    state.score = 21400;
    setRival(0, 3200, -0.2); setRival(1, -1800, 0.35); setRival(2, -4200, 0);
    setRival(3, -7000, 0.5); setRival(4, -9900, -0.45);
    state.position1 = playerPosition(state.total);
    state.leaderName = 'VESK';
  } else {
    return false;
  }
  placeRivalsInSegments();
  return true;
}

// --- input and the loop --------------------------------------------------------

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  GameAudio.ensure();
  keys[e.code] = true;
  if (e.code === 'Enter') {
    if (state.phase === 'title' || state.phase === 'finished' || state.phase === 'gameover') startRace();
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('pointerdown', () => {
  GameAudio.ensure();
  if (state.phase === 'title' || state.phase === 'finished' || state.phase === 'gameover') startRace();
});

const shot = shotName();
if (shot) setupShot(shot);

let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  if (!frozen) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
