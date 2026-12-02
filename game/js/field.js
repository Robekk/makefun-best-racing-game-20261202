// field.js — the five rival cars and the running order.
//
// Each rival has a cruising pace a little under the player's top speed, a
// home lane on the road, and a slow weave around that lane. Rubber-banding
// keeps the field honest: a rival left far behind finds a few percent more
// pace, and one running far ahead eases off by a few percent, so the pack
// stays close enough to fight for the whole race without ever teleporting.

const FieldLib = (() => {
  'use strict';

  const ROSTER = [
    { name: 'VEX', paint: '#d8402a', accent: '#ffd23e', pace: 0.945, lane: -0.52 },
    { name: 'MIRA', paint: '#2a7fd8', accent: '#eaf6ff', pace: 0.928, lane: 0.44 },
    { name: 'OKON', paint: '#37b24d', accent: '#12300f', pace: 0.912, lane: -0.16 },
    { name: 'SOLA', paint: '#eef0ea', accent: '#d8402a', pace: 0.898, lane: 0.62 },
    { name: 'BRAM', paint: '#7a4fd0', accent: '#ffe066', pace: 0.884, lane: 0.02 },
  ];

  // The starting grid: staggered rows ahead of the player's car.
  function makeGrid() {
    return ROSTER.map((r, i) => ({
      name: r.name,
      paint: r.paint,
      accent: r.accent,
      pace: r.pace,
      lane: r.lane,
      laneNow: r.lane,
      dist: 750 + i * 820,
      speed: 0,
      weavePhase: i * 1.71,
      prevDz: Infinity,
    }));
  }

  function step(car, dt, maxSpeed, playerDist) {
    const gap = car.dist - playerDist;
    let wanted = maxSpeed * car.pace;
    if (gap < -500) {
      wanted *= 1 + Math.min(0.08, (-gap - 500) / 60000);
    } else if (gap > 2500) {
      wanted *= 1 - Math.min(0.05, (gap - 2500) / 90000);
    }
    const accel = 2500;
    const delta = wanted - car.speed;
    car.speed += Math.max(-accel * 1.7 * dt, Math.min(accel * dt, delta));
    if (car.speed < 0) car.speed = 0;
    car.dist += car.speed * dt;
    car.laneNow = car.lane + Math.sin(car.dist * 0.000045 + car.weavePhase) * 0.13;
  }

  function stepAll(cars, dt, maxSpeed, playerDist) {
    for (const car of cars) step(car, dt, maxSpeed, playerDist);
  }

  // The player's place: one plus the number of rivals ahead on the road.
  function rankOf(cars, playerDist) {
    let place = 1;
    for (const car of cars) {
      if (car.dist > playerDist) place++;
    }
    return place;
  }

  return { makeGrid, stepAll, rankOf, size: ROSTER.length };
})();
