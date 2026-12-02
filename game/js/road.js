// road.js — the Sunset Hook circuit: a closed loop of pseudo-3D road segments
// with curves, hills, roadside dressing and a start/finish line at segment 0.
// The same builder also traces the mini-map outline the HUD draws, so the
// track's shape on screen is the shape the player actually drives.
'use strict';

const SEG_LEN = 200;          // world units per segment
const RUMBLE = 3;             // segments per light/dark colour band
const ROAD_WIDTH = 2200;      // half-width of the road in world units
const DRAW_DISTANCE = 110;    // segments rendered ahead of the camera
const CAMERA_HEIGHT = 1050;
const CAMERA_DEPTH = 0.84;    // 1 / tan(field of view / 2)
const MAX_SPEED = SEG_LEN * 60;
const LAP_COUNT = 3;

const segments = [];
let trackLength = 0;

function lastY() {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve: curve,
    p1: { world: { y: lastY(), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { y: y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    dark: Math.floor(n / RUMBLE) % 2 === 1,
    finish: n < 2,
    cars: [],
    objects: [],
    clip: 0,
    fog: 0,
    looped: false,
  });
}

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }

// One piece of road: ease onto the curve, hold it, ease off, while the height
// glides from the current lastY to lastY + dy across the whole piece.
function addRoad(enter, hold, leave, curve, dy) {
  const startY = lastY();
  const endY = startY + dy;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++)
    addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++)
    addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++)
    addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

// The Sunset Hook, piece by piece. Heights sum back to zero so the loop joins.
function buildTrack() {
  addRoad(30, 30, 30, 0, 0);        // start/finish straight under the gantry
  addRoad(30, 30, 30, 2, 0);        // gentle right along the shore
  addRoad(25, 25, 25, 0, 60);       // the climb to the lookout
  addRoad(20, 25, 20, -4, -30);     // the Hook: hard left, dropping
  addRoad(20, 20, 20, 0, -30);      // through the dip, back to sea level
  addRoad(25, 30, 25, 3, 20);       // long right sweeper, rising
  addRoad(18, 18, 18, -2.5, 0);     // chicane, first flick left
  addRoad(18, 18, 18, 2.5, 0);      // chicane, flick back right
  addRoad(25, 25, 25, 0, -20);      // cliff straight, settling home
  addRoad(20, 20, 20, 4, 0);        // final hard right onto the straight
  trackLength = segments.length * SEG_LEN;
  dressRoadside();
}

// Palms, rocks and distance boards scattered with a fixed seed: the same
// circuit dressing on every load, kept clear of the start/finish line.
function dressRoadside() {
  const rng = makeRng(20261202);
  for (let n = 8; n < segments.length - 4; n++) {
    const roll = rng();
    if (roll < 0.30) {
      segments[n].objects.push({ kind: 'palm', offset: (rng() < 0.5 ? -1 : 1) * (1.8 + rng() * 1.6), sway: rng() * 6.28 });
    } else if (roll < 0.38) {
      segments[n].objects.push({ kind: 'rock', offset: (rng() < 0.5 ? -1 : 1) * (1.5 + rng() * 1.2), sway: 0 });
    } else if (roll < 0.44) {
      segments[n].objects.push({ kind: 'board', offset: 1.7, sway: 0 });
    }
  }
  segments[0].objects.push({ kind: 'gantry', offset: 0, sway: 0 });
}

function findSegment(z) {
  return segments[Math.floor(z / SEG_LEN) % segments.length];
}

// Trace the circuit from its own curve values and normalise the total turn to
// a full circle, so the HUD mini-map closes into the loop the player drives.
function buildMinimap() {
  let netTurn = 0;
  for (const s of segments) netTurn += s.curve;
  const turnScale = (Math.PI * 2) / netTurn;
  let heading = -Math.PI / 2, x = 0, y = 0;
  const pts = [{ x: 0, y: 0 }];
  for (const s of segments) {
    heading += s.curve * turnScale;
    x += Math.cos(heading) * SEG_LEN;
    y += Math.sin(heading) * SEG_LEN;
    pts.push({ x: x, y: y });
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { pts: pts, minX: minX, maxX: maxX, minY: minY, maxY: maxY };
}
