// cars.js — the five rival cars: their look, their pace, the rubber band that
// keeps the field close, and what happens when the player reaches one
// (a near miss to celebrate, or a spin-out to regret).
'use strict';

const RIVAL_DEFS = [
  { name: 'VESK', color: '#37c8d9', trim: '#0d5a66', style: 0, base: 0.86, offset: -0.45 },
  { name: 'MORA', color: '#f2f0eb', trim: '#8c2f39', style: 1, base: 0.90, offset: 0.40 },
  { name: 'JUNIPER', color: '#7ac74f', trim: '#26532b', style: 2, base: 0.93, offset: -0.15 },
  { name: 'SOLACE', color: '#ffb340', trim: '#7a4416', style: 0, base: 0.96, offset: 0.55 },
  { name: 'CAPTAIN', color: '#c65df0', trim: '#4b2066', style: 1, base: 0.99, offset: 0.05 },
];

const rivals = [];

function resetRivals() {
  rivals.length = 0;
  RIVAL_DEFS.forEach((def, i) => {
    rivals.push({
      name: def.name, color: def.color, trim: def.trim, style: def.style,
      baseSpeed: def.base * MAX_SPEED,
      speed: def.base * MAX_SPEED,
      offset: def.offset, homeOffset: def.offset,
      total: 1400 + i * 1500,           // staggered grid, player starts last
      z: 0, percent: 0,
      wanderPhase: i * 1.7,
      wasAhead: true,
    });
  });
  for (const r of rivals) r.z = r.total % trackLength;
}

// Rivals ease toward a target pace: their own base speed, shaded by the gap to
// the player so nobody runs away and nobody is left behind — a close field.
function updateRivals(dt, playerTotal, raceTime) {
  for (const r of rivals) {
    const gap = r.total - playerTotal;
    let target = r.baseSpeed;
    if (gap > 7000) target *= 0.90;
    else if (gap < -7000) target *= 1.09;
    else if (gap < -3000) target *= 1.04;
    r.speed += clamp(target - r.speed, -MAX_SPEED * 0.25 * dt, MAX_SPEED * 0.25 * dt);
    r.total += r.speed * dt;
    r.z = r.total % trackLength;
    r.percent = (r.z % SEG_LEN) / SEG_LEN;
    // Drift gently between lanes, slower in the fast cars' way than across it.
    r.wanderPhase += dt * 0.35;
    r.offset = clamp(r.homeOffset + Math.sin(r.wanderPhase) * 0.28, -0.8, 0.8);
  }
}

// Put each rival into its segment's car list so the renderer finds it, and so
// the collision check only looks at the segments around the player.
function placeRivalsInSegments() {
  for (const s of segments) s.cars.length = 0;
  for (const r of rivals) findSegment(r.z).cars.push(r);
}

// The rival directly relevant to the player right now: the nearest one ahead
// within `range` whose lane is close to `lateral`. Null when the road is clear.
function rivalAhead(playerZPos, lateral, range) {
  let best = null, bestDist = range;
  for (const r of rivals) {
    let d = r.total - playerZPos;
    if (d < -trackLength / 2) d += trackLength;
    if (d > trackLength / 2) d -= trackLength;
    if (d > 0 && d < bestDist && Math.abs(r.offset - lateral) < 0.42) {
      best = r; bestDist = d;
    }
  }
  return best ? { car: best, dist: bestDist } : null;
}

// Resolve the player's contact with the field for this step. Returns an event
// string: 'crash' when bumpers met, 'nearmiss' when a pass was threaded
// cleanly, '' otherwise. Mutates state.spin / state.combo through the events.
function resolvePlayerContact(state) {
  const playerZPos = state.total;
  let event = '';
  for (const r of rivals) {
    let d = r.total - playerZPos;
    if (d < -trackLength / 2) d += trackLength;
    if (d > trackLength / 2) d -= trackLength;
    const latGap = Math.abs(r.offset - state.playerX);
    if (d > 0 && d < SEG_LEN * 1.15 && latGap < 0.52) {
      if (state.spin <= 0) {
        state.spin = 0.9;
        state.speed = Math.min(state.speed, r.speed * 0.3);
        state.combo = 0;
        event = 'crash';
      }
      r.wasAhead = true;
    } else if (r.wasAhead && d <= 0 && d > -SEG_LEN * 3) {
      r.wasAhead = false;
      if (latGap < 0.95 && state.spin <= 0) event = 'nearmiss';
    } else if (d > SEG_LEN * 3) {
      r.wasAhead = true;
    }
  }
  return event;
}

// Race position: 1 plus the number of rivals whose total distance beats the
// player's, over the whole race distance (laps included).
function playerPosition(playerTotal) {
  let pos = 1;
  for (const r of rivals) if (r.total > playerTotal) pos++;
  return pos;
}
