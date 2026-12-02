// race.js — Duskline GP itself: the states, the physics, the input, and the
// staged scenes the screenshots are taken from.
//
// States: title (the grid, waiting) → count (the lamps) → race → done (the
// finish panel). Physics runs on plain per-second rates — acceleration,
// braking, drag, an off-road ceiling, and the bend of the segment under the
// car pushing it toward the outside of every corner, which is what makes
// braking early worth doing. The slipstream and boost live in draft.js;
// the rivals in field.js; everything seen is drawn by draw.js.

(() => {
  'use strict';

  const SEG = TrackLib.SEG_LEN;
  const TRACK_LEN = TrackLib.length;
  const MAX_SPEED = SEG * 62;              // 12,400 world units a second
  const ACCEL = MAX_SPEED / 4.2;
  const BRAKE = -MAX_SPEED * 0.92;
  const DRAG = -MAX_SPEED / 7;
  const OFFROAD_TOP = MAX_SPEED * 0.4;
  const CENTRIFUGAL = 0.36;                // how hard a bend throws the car wide
  const TOP_KMH = 318;                     // the speedo's reading at full pace
  const LAPS = 3;

  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const G = {
    state: 'title',
    time: 0,
    travel: 0,
    px: 0,
    speed: 0,
    speedPct: 0,
    speedKmh: 0,
    topKmh: 0,
    steerVis: 0,
    offroad: false,
    rivals: FieldLib.makeGrid(),
    pos: FieldLib.size + 1,
    lap: 1,
    lapTotal: LAPS,
    raceClock: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    countT: 0,
    countStage: 0,
    goFlash: 0,
    spinT: 0,
    combo: 0,
    comboT: 0,
    lastNearPts: 0,
    score: 0,
    nearMiss: 0,
    msg: null,
    msgT: 0,
    results: null,
    frozen: false,
  };

  const keys = Object.create(null);
  let audioWoken = false;

  function wakeAudio() {
    if (!audioWoken) {
      audioWoken = true;
      SoundLib.ensure();
    }
  }

  window.addEventListener('keydown', (ev) => {
    wakeAudio();
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(ev.code)) ev.preventDefault();
    if (ev.code === 'Enter') {
      if (G.state === 'title' || G.state === 'done') startRace();
    }
    if (ev.code === 'Space' && G.state === 'race') {
      if (DraftLib.fire()) SoundLib.boost();
    }
    keys[ev.code] = true;
  });
  window.addEventListener('keyup', (ev) => {
    keys[ev.code] = false;
  });
  canvas.addEventListener('pointerdown', () => {
    wakeAudio();
    if (G.state === 'title' || G.state === 'done') startRace();
  });

  function held(...codes) {
    return codes.some((c) => keys[c]);
  }

  function setMsg(title, sub, seconds) {
    G.msg = { title, sub: sub || '' };
    G.msgT = seconds || 1.6;
  }

  function resetRace() {
    G.travel = 0;
    G.px = 0;
    G.speed = 0;
    G.steerVis = 0;
    G.rivals = FieldLib.makeGrid();
    G.pos = FieldLib.size + 1;
    G.lap = 1;
    G.raceClock = 0;
    G.lapStart = 0;
    G.lapTimes = [];
    G.bestLap = null;
    G.spinT = 0;
    G.combo = 0;
    G.comboT = 0;
    G.score = 0;
    G.nearMiss = 0;
    G.msg = null;
    G.msgT = 0;
    G.results = null;
    G.topKmh = 0;
    DraftLib.reset();
  }

  function startRace() {
    resetRace();
    G.state = 'count';
    G.countT = 0;
    G.countStage = 0;
  }

  function finishRace() {
    G.state = 'done';
    const best = G.lapTimes.length ? Math.min(...G.lapTimes) : null;
    G.bestLap = best;
    G.score += (FieldLib.size + 2 - G.pos) * 250;
    G.results = {
      pos: G.pos,
      total: G.raceClock,
      best,
      nearMiss: G.nearMiss,
      score: G.score,
    };
  }

  // One step of the countdown lamps.
  function updateCount(dt) {
    G.countT += dt;
    const lit = Math.min(3, Math.floor((G.countT + 0.83) / 0.95));
    if (lit > G.countStage) {
      G.countStage = lit;
      SoundLib.countBeep(false);
    }
    if (G.countT >= 3.05) {
      G.state = 'race';
      G.goFlash = 0.8;
      SoundLib.countBeep(true);
    }
  }

  // One step of the race itself.
  function updateRace(dt, scripted) {
    const seg = TrackLib.segmentAt(G.travel);
    const input = scripted || {
      left: held('ArrowLeft', 'KeyA'),
      right: held('ArrowRight', 'KeyD'),
      up: held('ArrowUp', 'KeyW'),
      down: held('ArrowDown', 'KeyS'),
    };

    // Steering: authority grows with speed, and the bend under the car
    // pushes it wide — the faster the corner, the earlier the braking.
    const steerIn = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    G.steerVis += ((steerIn) - G.steerVis) * Math.min(1, dt * 9);
    const speedPct = G.speed / MAX_SPEED;
    if (G.spinT <= 0) {
      G.px += steerIn * dt * (1.5 + 1.1 * speedPct) * Math.min(1, G.speed / (MAX_SPEED * 0.22) + 0.001);
    }
    G.px -= seg.bend * speedPct * dt * CENTRIFUGAL;
    G.px = Math.max(-2.1, Math.min(2.1, G.px));
    G.offroad = Math.abs(G.px) > 1;

    // Longitudinal forces.
    const boosting = DraftLib.state.active;
    if (G.spinT > 0) {
      G.spinT -= dt;
      G.speed = Math.max(0, G.speed - MAX_SPEED * 1.4 * dt);
    } else if (input.up) {
      G.speed += ACCEL * (boosting ? 1.55 : 1) * dt;
    } else if (input.down) {
      G.speed += BRAKE * dt;
    } else {
      G.speed += DRAG * dt;
    }
    const topSpeed = MAX_SPEED * (boosting ? 1.27 : 1);
    if (G.speed > topSpeed) G.speed = Math.max(topSpeed, G.speed - MAX_SPEED * 0.7 * dt);
    if (G.offroad && G.speed > OFFROAD_TOP) {
      G.speed = Math.max(OFFROAD_TOP, G.speed - MAX_SPEED * 0.85 * dt);
    }
    if (G.speed < 0) G.speed = 0;

    G.travel += G.speed * dt;
    G.raceClock += dt;

    // Rivals, then the tow: a rival just ahead, close to our line.
    FieldLib.stepAll(G.rivals, dt, MAX_SPEED, G.travel);
    let towCar = null;
    for (const car of G.rivals) {
      const dz = car.dist - G.travel;
      if (dz > 260 && dz < 2500 && Math.abs(car.laneNow - G.px) < 0.37) {
        towCar = car;
        break;
      }
    }
    DraftLib.update(dt, !!towCar);

    // Contact and near misses.
    for (const car of G.rivals) {
      const dz = car.dist - G.travel;
      const gap = Math.abs(car.laneNow - G.px);
      if (Math.abs(dz) < 300 && gap < 0.4 && G.spinT <= 0 && G.speed > MAX_SPEED * 0.2) {
        G.spinT = 0.85;
        G.speed *= 0.32;
        G.px += (G.px < car.laneNow ? -0.3 : 0.3);
        G.combo = 0;
        DraftLib.reset();
        SoundLib.thud();
        setMsg('CONTACT!', 'you spin — the field is gone', 1.1);
      }
      if (car.prevDz > 0 && dz <= 0 && G.spinT <= 0) {
        if (gap >= 0.4 && gap < 0.95 && G.speed > MAX_SPEED * 0.45) {
          G.combo++;
          G.nearMiss++;
          G.lastNearPts = 100 * G.combo;
          G.score += G.lastNearPts;
          G.comboT = 1.15;
          SoundLib.nearMiss();
        } else if (gap >= 0.95) {
          G.combo = 0;
        }
      }
      car.prevDz = dz;
    }
    if (G.comboT > 0) G.comboT -= dt;

    // Laps.
    const lapNow = Math.floor(G.travel / TRACK_LEN) + 1;
    if (lapNow > G.lap) {
      const lapTime = G.raceClock - G.lapStart;
      G.lapTimes.push(lapTime);
      G.lapStart = G.raceClock;
      if (G.bestLap == null || lapTime < G.bestLap) G.bestLap = lapTime;
      if (lapNow > LAPS) {
        G.pos = FieldLib.rankOf(G.rivals, G.travel);
        finishRace();
        return;
      }
      G.lap = lapNow;
      if (lapNow === LAPS) setMsg('FINAL LAP', `best ${DrawLib.fmtClock(G.bestLap)}`, 1.7);
      else setMsg(`LAP ${lapNow}`, `lap ${DrawLib.fmtClock(lapTime)}`, 1.7);
    }
    G.pos = FieldLib.rankOf(G.rivals, G.travel);

    if (G.goFlash > 0) G.goFlash -= dt;
    if (G.msgT > 0) {
      G.msgT -= dt;
      if (G.msgT <= 0) G.msg = null;
    }
  }

  function update(dt) {
    G.time += dt;
    if (G.state === 'count') updateCount(dt);
    else if (G.state === 'race') updateRace(dt, null);
    else if (G.state === 'done') {
      // The field rolls on behind the results panel.
      FieldLib.stepAll(G.rivals, dt, MAX_SPEED, G.travel);
      G.speed = Math.max(0, G.speed - MAX_SPEED * 0.5 * dt);
      G.travel += G.speed * dt;
    }
    G.speedPct = G.speed / MAX_SPEED;
    // The speed itself already stretches under boost, so the reading
    // follows it directly — no second factor for the boost.
    G.speedKmh = G.speedPct * TOP_KMH;
    if (G.speedKmh > G.topKmh) G.topKmh = G.speedKmh;
  }

  // ---- staged scenes for the screenshots -----------------------------------
  //
  // ?shot=title|race|boost|finish sets up a deterministic scene, runs a few
  // fixed steps so the physics settles into it, and then freezes: the frame
  // the screenshot tools capture is a real render of the game in that state.

  function stageShot(name) {
    resetRace();
    if (name === 'title') {
      G.state = 'title';
    } else if (name === 'race' || name === 'boost') {
      G.state = 'race';
      const onLap = name === 'race' ? 1 : 2;         // zero-based lap index
      const frac = name === 'race' ? 0.52 : 0.8;
      G.travel = TRACK_LEN * onLap + TRACK_LEN * frac;
      G.lap = onLap + 1;
      G.lapTimes = name === 'race' ? [61.24] : [60.02, 59.87];
      G.bestLap = Math.min(...G.lapTimes);
      G.raceClock = name === 'race' ? 96.4 : 158.3;
      G.lapStart = G.raceClock - (name === 'race' ? 35.16 : 38.41);
      G.px = name === 'race' ? 0.1 : -0.06;
      G.speed = MAX_SPEED * (name === 'race' ? 0.8 : 0.97);
      const ahead = name === 'race' ? [950, 2300, 5400] : [680, 2600, 6100];
      const behind = name === 'race' ? [-1500, -4200] : [-1900, -3600];
      G.rivals.forEach((car, i) => {
        if (i < ahead.length) car.dist = G.travel + ahead[i];
        else car.dist = G.travel + behind[i - ahead.length];
        car.speed = MAX_SPEED * car.pace * 0.94;
        car.laneNow = car.lane;
        car.prevDz = car.dist - G.travel;
      });
      if (name === 'race') {
        DraftLib.state.meter = 0.62;
        G.combo = 2;
      } else {
        DraftLib.state.meter = 0.5;
        DraftLib.state.active = true;
        G.combo = 3;
        // The car being passed sits close on the right.
        G.rivals[0].lane = G.px + 0.55;
        G.rivals[0].laneNow = G.rivals[0].lane;
      }
      G.pos = FieldLib.rankOf(G.rivals, G.travel);
      // Settle the scene with a few fixed, scripted steps.
      for (let i = 0; i < 36; i++) {
        const seg = TrackLib.segmentAt(G.travel);
        updateRace(1 / 60, {
          left: seg.bend < -0.4,
          right: seg.bend > 0.4,
          up: true,
          down: false,
        });
      }
      if (name === 'boost') {
        DraftLib.state.active = true;
        DraftLib.state.meter = 0.46;
      } else {
        DraftLib.state.meter = 0.62;
      }
      G.raceClock = name === 'race' ? 96.4 : 158.3;
    } else if (name === 'finish') {
      G.state = 'done';
      G.travel = TRACK_LEN * 3 + 320;
      G.speed = MAX_SPEED * 0.35;
      G.lapTimes = [62.31, 59.87, 62.0];
      G.bestLap = 59.87;
      G.raceClock = 184.18;
      G.nearMiss = 7;
      G.score = 4850;
      G.pos = 2;
      G.rivals.forEach((car, i) => {
        car.dist = G.travel + (i === 0 ? 5200 : -1400 - i * 2100);
        car.speed = MAX_SPEED * car.pace * 0.9;
        car.laneNow = car.lane;
      });
      G.results = {
        pos: 2,
        total: 184.18,
        best: 59.87,
        nearMiss: 7,
        score: 4850,
      };
    }
    G.speedPct = G.speed / MAX_SPEED;
    G.speedKmh = G.speedPct * TOP_KMH;
    G.topKmh = Math.max(G.speedKmh, 271);
    G.frozen = true;
  }

  const shotName = new URLSearchParams(window.location.search).get('shot');
  if (shotName) stageShot(shotName);

  // ---- the loop --------------------------------------------------------------

  let lastStamp = null;
  function frame(stamp) {
    if (lastStamp == null) lastStamp = stamp;
    const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
    lastStamp = stamp;
    if (!G.frozen) update(dt);
    DrawLib.paint(ctx, W, H, G);
    SoundLib.engine(G.speedPct, DraftLib.state.active, G.state === 'race' || G.state === 'count');
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
})();
