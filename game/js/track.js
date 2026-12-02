// track.js — the Ember Coast Circuit, laid out as a ribbon of road segments.
//
// The circuit is built from named stretches. Each stretch contributes a run
// of segments that share a bend (negative bends left, positive right) and a
// total climb, both eased in and out so the road never kinks. A segment
// records the road height at its near and far edges, which is all the
// renderer needs to project it. The climbs around the whole lap sum to
// zero, so the far edge of the last segment meets the near edge of the
// first and the circuit closes.
//
// Roadside dressing (palms, lamps, rocks, signs) is scattered with a seeded
// generator, so every run of the game — and every staged screenshot — sees
// the same coast.

const TrackLib = (() => {
  'use strict';

  const SEG_LEN = 200;      // world units along the road per segment
  const ROAD_HALF = 1080;   // world units from centre line to road edge
  const CAM_HEIGHT = 1050;  // camera height above the road surface

  const segments = [];
  const stretches = [];   // {count, bend} per stretch, for the minimap trace
  let buildingHeight = 0;

  function smooth01(t) {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  // Append `count` segments bending by `bend` and climbing `climb` in all.
  function layStretch(count, bend, climb) {
    stretches.push({ count, bend });
    const baseHeight = buildingHeight;
    for (let i = 0; i < count; i++) {
      const edgeEase = Math.min(1, i / 6, (count - 1 - i) / 6);
      segments.push({
        bend: bend * smooth01(edgeEase),
        yNear: baseHeight + climb * smooth01(i / count),
        yFar: baseHeight + climb * smooth01((i + 1) / count),
        shade: segments.length % 2,
        sprite: null,
      });
    }
    buildingHeight = baseHeight + climb;
  }

  // Gull Straight, past the start gantry.
  layStretch(55, 0, 0);
  // Kestrel Climb: a long right hander that gains the headland.
  layStretch(34, 2.0, 260);
  // Lantern Bend: a gentle left along the cliff top.
  layStretch(26, -1.5, 60);
  // The Drop: the signature corner, a hard left that falls away downhill.
  layStretch(30, -3.2, -420);
  // Harbour Run: a near-straight recovery along the water.
  layStretch(40, 0.6, -80);
  // Ember Sweep: a fast right that starts the run home.
  layStretch(36, 2.6, 120);
  // Ember Straight: flat out, nothing to do but aim.
  layStretch(24, 0, 0);
  // Cinder Curve: a tightening left onto the finish straight.
  layStretch(30, -2.2, 60);
  // Home: a mild right that hands the lap back to Gull Straight.
  layStretch(45, 1.2, 0);

  // Seeded scatter of roadside dressing.
  let seed = 987654321;
  function nextRandom() {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  }

  function dressTheRoadside() {
    for (let i = 8; i < segments.length; i++) {
      const roll = nextRandom();
      if (i % 7 === 3) {
        segments[i].sprite = { kind: 'palm', side: -1, off: 1.5 + roll * 0.5, lean: roll * 0.5 - 0.25 };
      } else if (i % 11 === 5) {
        segments[i].sprite = { kind: 'lamp', side: 1, off: 1.32, lean: 0 };
      } else if (i % 13 === 7) {
        segments[i].sprite = { kind: 'sign', side: 1, off: 1.45, lean: 0 };
      } else if (roll < 0.09) {
        segments[i].sprite = { kind: 'rock', side: roll < 0.045 ? -1 : 1, off: 1.5 + roll, lean: roll * 6.28 };
      }
    }
  }
  dressTheRoadside();

  const COUNT = segments.length;
  const LENGTH = COUNT * SEG_LEN;

  function wrapIndex(i) {
    return ((i % COUNT) + COUNT) % COUNT;
  }

  function segmentAt(distance) {
    return segments[wrapIndex(Math.floor(distance / SEG_LEN))];
  }

  function indexAt(distance) {
    return wrapIndex(Math.floor(distance / SEG_LEN));
  }

  // Road height at an absolute distance along the circuit.
  function heightAt(distance) {
    const seg = segmentAt(distance);
    const frac = (((distance % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
    return seg.yNear + (seg.yFar - seg.yNear) * frac;
  }

  // A top-down trace of the circuit for the minimap. It is a schematic,
  // drawn the way circuit diagrams are: one arc per stretch, the arc's
  // sweep proportional to the stretch's bend (the Drop sweeps widest, the
  // straights run straight), its length proportional to the stretch's
  // segment count, with the straights compressed so the loop's shape fits
  // a small panel. Walked end to end, the arcs form the loop's shape.
  function traceOutline() {
    const pts = [];
    let x = 0;
    let z = 0;
    let heading = 0;
    for (const st of stretches) {
      const sweepPerSegment = (st.bend * 0.55) / st.count;
      const step = SEG_LEN * (st.bend === 0 ? 0.35 : 0.8);
      for (let i = 0; i < st.count; i++) {
        pts.push([x, z]);
        heading += sweepPerSegment;
        x += Math.sin(heading) * step;
        z -= Math.cos(heading) * step;
      }
    }
    return pts;
  }

  return {
    SEG_LEN,
    ROAD_HALF,
    CAM_HEIGHT,
    segments,
    count: COUNT,
    length: LENGTH,
    segmentAt,
    indexAt,
    heightAt,
    traceOutline,
  };
})();
