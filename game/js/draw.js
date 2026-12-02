// draw.js — everything the player sees: the sunset, the projected road, the
// cars, the instruments and the screens.
//
// The road is drawn the pseudo-3D way: segments ahead of the camera are
// projected one by one, each segment's bend nudging the road centre further
// sideways than the last, and the visible list is then painted far to near
// so hills hide what is behind them. Cars and roadside dressing ride on the
// segment they stand on. Everything is flat canvas shapes — no images.

const DrawLib = (() => {
  'use strict';

  const CAM_DEPTH = 0.8;   // projection constant: scale = CAM_DEPTH / distance
  const PLAYER_Z = TrackLib.CAM_HEIGHT * CAM_DEPTH; // camera trails the car by this much
  const DRAW_SEGMENTS = 170;
  const BEND_STEP = 1.35;  // road-centre world shift per unit of bend, per segment

  const CREAM = '#f6f1e3';
  const AMBER = '#ffb703';
  const DIM = '#cbbd9d';
  const PANEL = 'rgba(11, 9, 26, 0.58)';
  const FOG = '224, 110, 70';

  const GROUND = ['#653148', '#5f2d43'];
  const RUMBLE = ['#e8ded0', '#b3402e'];
  const ASPHALT = ['#454650', '#3d3f47'];
  const LANE_PAINT = 'rgba(232, 227, 208, 0.8)';

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function fmtClock(sec) {
    if (sec == null || !isFinite(sec)) return '--:--.--';
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return m + ':' + s.toFixed(2).padStart(5, '0');
  }

  function ordinal(n) {
    return ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH'][n - 1] || n + 'TH';
  }

  function panel(g, x, y, w, h) {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, 9); else g.rect(x, y, w, h);
    g.fillStyle = PANEL;
    g.fill();
    g.strokeStyle = 'rgba(246, 241, 227, 0.28)';
    g.lineWidth = 1;
    g.stroke();
  }

  function quad(g, x1, y1, x2, y2, x3, y3, x4, y4, fill) {
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.lineTo(x3, y3);
    g.lineTo(x4, y4);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }

  // ---- backdrop -----------------------------------------------------------

  function backdrop(g, W, H, G) {
    const horizon = H * 0.515;
    const sky = g.createLinearGradient(0, 0, 0, horizon * 1.04);
    sky.addColorStop(0, '#22103f');
    sky.addColorStop(0.42, '#6d2450');
    sky.addColorStop(0.74, '#c8503c');
    sky.addColorStop(1, '#f2a65a');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, horizon + 2);

    // The low sun, with a soft halo.
    const sunX = W * 0.665 - (G.travel * 0.006) % 90;
    const sunY = horizon - 26;
    const halo = g.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    halo.addColorStop(0, 'rgba(255, 205, 130, 0.55)');
    halo.addColorStop(1, 'rgba(255, 205, 130, 0)');
    g.fillStyle = halo;
    g.fillRect(sunX - 200, sunY - 200, 400, 400);
    g.beginPath();
    g.arc(sunX, sunY, 40, 0, Math.PI * 2);
    g.fillStyle = '#ffdca8';
    g.fill();

    // Two ridge lines, drifting at different rates as the car travels.
    ridge(g, W, horizon, 15, '#54264f', G.travel * 0.011, 9);
    ridge(g, W, horizon + 4, 26, '#371a3e', G.travel * 0.023, 15);

    // Ground wash below the horizon, behind the road.
    g.fillStyle = '#4c2136';
    g.fillRect(0, horizon, W, H - horizon);
  }

  function ridge(g, W, baseY, amp, fill, phase, jag) {
    g.beginPath();
    g.moveTo(-4, baseY + 4);
    for (let x = -4; x <= W + 32; x += 32) {
      const y = baseY - 6
        - Math.abs(Math.sin(x * 0.006 + phase)) * amp
        - Math.sin(x * 0.017 + phase * 1.7) * jag * 0.4;
      g.lineTo(x, y);
    }
    g.lineTo(W + 4, baseY + 4);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }

  // ---- road projection ----------------------------------------------------

  function projectRoad(g, W, H, G) {
    const SEG = TrackLib.SEG_LEN;
    const segs = TrackLib.segments;
    const total = TrackLib.count;
    const camZ = G.travel - PLAYER_Z;
    const absBase = Math.floor(camZ / SEG);
    const baseIdx = ((absBase % total) + total) % total;
    const off = camZ - absBase * SEG;
    const baseSeg = segs[baseIdx];
    const camY = TrackLib.CAM_HEIGHT + baseSeg.yNear + (baseSeg.yFar - baseSeg.yNear) * (off / SEG);
    const camX = G.px * TrackLib.ROAD_HALF;

    let centreX = 0;
    let centreDX = -(baseSeg.bend * (off / SEG)) * BEND_STEP;
    let maxY = H;
    const vis = [];

    for (let n = 0; n < DRAW_SEGMENTS; n++) {
      const idx = (baseIdx + n) % total;
      const seg = segs[idx];
      const dNear = n * SEG - off;
      const dFar = dNear + SEG;
      const cxNear = centreX;
      const cxFar = centreX + centreDX;
      centreX = cxFar;
      centreDX += seg.bend * BEND_STEP;
      if (dFar < PLAYER_Z * 0.55) continue;

      const sN = CAM_DEPTH / Math.max(dNear, 70);
      const sF = CAM_DEPTH / dFar;
      const near = {
        x: W / 2 + sN * (cxNear - camX) * (W / 2),
        y: H / 2 - sN * (seg.yNear - camY) * (H / 2),
        w: sN * TrackLib.ROAD_HALF * (W / 2),
      };
      const far = {
        x: W / 2 + sF * (cxFar - camX) * (W / 2),
        y: H / 2 - sF * (seg.yFar - camY) * (H / 2),
        w: sF * TrackLib.ROAD_HALF * (W / 2),
      };
      if (far.y >= near.y - 0.5 || far.y >= maxY) continue;
      vis.push({ idx, seg, near, far, cxNear, cxFar, clip: maxY, fog: n / DRAW_SEGMENTS });
      maxY = near.y;
    }

    const byIndex = new Map();
    for (const v of vis) byIndex.set(v.idx, v);

    for (let i = vis.length - 1; i >= 0; i--) {
      const v = vis[i];
      paintSegment(g, W, v);
      paintRoadside(g, v);
    }
    // Rivals after the road, still far to near, so a nearer car covers one behind.
    for (let i = vis.length - 1; i >= 0; i--) {
      paintRivalsOn(g, W, H, G, vis[i], camZ, camY, camX);
    }
    return { camZ, camY, camX, byIndex };
  }

  function paintSegment(g, W, v) {
    const { seg, near, far } = v;
    const shade = seg.shade;
    // Ground to the horizon edges.
    quad(g, -4, far.y, W + 4, far.y, W + 4, near.y, -4, near.y, GROUND[shade]);
    // Rumble strips.
    quad(g,
      far.x - far.w * 1.16, far.y, far.x + far.w * 1.16, far.y,
      near.x + near.w * 1.16, near.y, near.x - near.w * 1.16, near.y,
      RUMBLE[shade]);
    // Asphalt.
    quad(g,
      far.x - far.w, far.y, far.x + far.w, far.y,
      near.x + near.w, near.y, near.x - near.w, near.y,
      ASPHALT[shade]);
    // Dashed centre line, two segments on, two off.
    if (v.idx % 4 === 0 || v.idx % 4 === 1) {
      quad(g,
        far.x - far.w * 0.022, far.y, far.x + far.w * 0.022, far.y,
        near.x + near.w * 0.022, near.y, near.x - near.w * 0.022, near.y,
        LANE_PAINT);
    }
    // The start line is a checkerboard painted across segment zero.
    if (v.idx === 0) paintStartLine(g, v);
    // Distance fog toward the sunset.
    if (v.fog > 0.03) {
      quad(g,
        far.x - far.w * 1.16, far.y, far.x + far.w * 1.16, far.y,
        near.x + near.w * 1.16, near.y, near.x - near.w * 1.16, near.y,
        `rgba(${FOG}, ${(v.fog * 0.5).toFixed(3)})`);
    }
  }

  function paintStartLine(g, v) {
    const rows = 2;
    const cols = 10;
    for (let r = 0; r < rows; r++) {
      const t0 = r / rows;
      const t1 = (r + 1) / rows;
      const y0 = lerp(v.far.y, v.near.y, t0);
      const y1 = lerp(v.far.y, v.near.y, t1);
      const l0 = lerp(v.far.x - v.far.w, v.near.x - v.near.w, t0);
      const rr0 = lerp(v.far.x + v.far.w, v.near.x + v.near.w, t0);
      const l1 = lerp(v.far.x - v.far.w, v.near.x - v.near.w, t1);
      const rr1 = lerp(v.far.x + v.far.w, v.near.x + v.near.w, t1);
      for (let c = 0; c < cols; c++) {
        if ((r + c) % 2 !== 0) continue;
        const u0 = c / cols;
        const u1 = (c + 1) / cols;
        quad(g,
          lerp(l0, rr0, u0), y0, lerp(l0, rr0, u1), y0,
          lerp(l1, rr1, u1), y1, lerp(l1, rr1, u0), y1,
          '#efe9da');
      }
    }
  }

  // ---- roadside dressing ----------------------------------------------------

  function paintRoadside(g, v) {
    const spr = v.seg.sprite;
    if (!spr) return;
    if (v.near.y > v.clip + 6) return; // hidden behind a nearer crest
    const baseX = v.near.x + spr.side * v.near.w * spr.off;
    const baseY = v.near.y;
    // The anchor stays true to the projection, but a sprite's size is
    // capped: on the nearest segments the honest size would fill the
    // whole frame edge and read as a wall, not as dressing.
    const unit = Math.min(v.near.w, 560);
    if (unit < 3) return;
    if (spr.kind === 'palm') paintPalm(g, baseX, baseY, unit, spr.lean);
    else if (spr.kind === 'lamp') paintLamp(g, baseX, baseY, unit);
    else if (spr.kind === 'rock') paintRock(g, baseX, baseY, unit, spr.lean);
    else if (spr.kind === 'sign') paintSign(g, baseX, baseY, unit);
  }

  function paintPalm(g, x, y, unit, lean) {
    const h = unit * 1.7;
    g.strokeStyle = '#4a2c20';
    g.lineWidth = Math.max(1, unit * 0.05);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + lean * unit * 0.5, y - h * 0.6, x + lean * unit, y - h);
    g.stroke();
    const topX = x + lean * unit;
    const topY = y - h;
    g.strokeStyle = '#2c5a2e';
    g.lineWidth = Math.max(1, unit * 0.04);
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (0.08 + i * 0.17);
      g.beginPath();
      g.moveTo(topX, topY);
      g.quadraticCurveTo(
        topX + Math.cos(a) * unit * 0.44, topY - Math.sin(a) * unit * 0.36 - unit * 0.07,
        topX + Math.cos(a) * unit * 0.74, topY - Math.sin(a) * unit * 0.2 + unit * 0.16);
      g.stroke();
    }
  }

  function paintLamp(g, x, y, unit) {
    const h = unit * 1.12;
    g.strokeStyle = '#22242e';
    g.lineWidth = Math.max(1, unit * 0.045);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y - h);
    g.lineTo(x - unit * 0.22, y - h);
    g.stroke();
    const glow = g.createRadialGradient(x - unit * 0.24, y - h, 1, x - unit * 0.24, y - h, unit * 0.26);
    glow.addColorStop(0, 'rgba(255, 217, 160, 0.95)');
    glow.addColorStop(1, 'rgba(255, 217, 160, 0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(x - unit * 0.24, y - h, unit * 0.26, 0, Math.PI * 2);
    g.fill();
  }

  function paintRock(g, x, y, unit, rot) {
    const w = unit * 0.42;
    const h = unit * 0.24;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.lineTo(x - w * 0.22, y - h);
    g.lineTo(x + w * 0.14, y - h * (0.75 + (rot % 0.2)));
    g.lineTo(x + w / 2, y);
    g.closePath();
    g.fillStyle = '#59525f';
    g.fill();
  }

  function paintSign(g, x, y, unit) {
    const h = unit * 1.05;
    g.fillStyle = '#22242e';
    g.fillRect(x - unit * 0.02, y - h, unit * 0.04, h);
    g.beginPath();
    if (g.roundRect) g.roundRect(x - unit * 0.18, y - h - unit * 0.17, unit * 0.36, unit * 0.2, unit * 0.03);
    else g.rect(x - unit * 0.18, y - h - unit * 0.17, unit * 0.36, unit * 0.2);
    g.fillStyle = '#20303c';
    g.fill();
    g.strokeStyle = AMBER;
    g.lineWidth = Math.max(1, unit * 0.022);
    g.stroke();
    g.beginPath();
    const cy = y - h - unit * 0.085;
    g.moveTo(x - unit * 0.07, cy - unit * 0.05);
    g.lineTo(x + unit * 0.05, cy);
    g.lineTo(x - unit * 0.07, cy + unit * 0.05);
    g.strokeStyle = CREAM;
    g.lineWidth = Math.max(1, unit * 0.032);
    g.stroke();
  }

  // ---- cars ---------------------------------------------------------------

  function paintRivalsOn(g, W, H, G, v, camZ, camY, camX) {
    for (const car of G.rivals) {
      if (TrackLib.indexAt(car.dist) !== v.idx) continue;
      const relD = car.dist - camZ;
      if (relD < 80) continue;
      const t = (((car.dist % TrackLib.SEG_LEN) + TrackLib.SEG_LEN) % TrackLib.SEG_LEN) / TrackLib.SEG_LEN;
      const centreWorld = lerp(v.cxNear, v.cxFar, t) + car.laneNow * TrackLib.ROAD_HALF;
      const worldY = lerp(v.seg.yNear, v.seg.yFar, t);
      const s = CAM_DEPTH / relD;
      const sx = W / 2 + s * (centreWorld - camX) * (W / 2);
      const sy = H / 2 - s * (worldY - camY) * (H / 2);
      const carW = s * 800 * (W / 2);
      if (carW < 7) continue;
      if (sy > v.clip + carW * 0.3) continue;
      paintCar(g, sx, sy, carW, car.paint, car.accent, 0);
      if (carW > 74) paintNameTag(g, sx, sy - carW * 0.62, car.name);
    }
  }

  function paintNameTag(g, cx, y, name) {
    g.font = '700 13px Arial, sans-serif';
    const w = g.measureText(name).width + 14;
    g.beginPath();
    if (g.roundRect) g.roundRect(cx - w / 2, y - 11, w, 20, 6); else g.rect(cx - w / 2, y - 11, w, 20);
    g.fillStyle = 'rgba(11, 9, 26, 0.66)';
    g.fill();
    g.fillStyle = CREAM;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, cx, y);
  }

  // A car from behind: shadow, tyres, body, glass, wing, lights.
  function paintCar(g, cx, baseY, w, paint, accent, tilt) {
    const h = w * 0.54;
    g.save();
    g.translate(cx, baseY);
    if (tilt) g.rotate(tilt);
    g.beginPath();
    g.ellipse(0, -h * 0.02, w * 0.52, h * 0.1, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0, 0, 0, 0.38)';
    g.fill();
    // Tyres.
    g.fillStyle = '#131318';
    g.fillRect(-w * 0.5, -h * 0.3, w * 0.13, h * 0.3);
    g.fillRect(w * 0.37, -h * 0.3, w * 0.13, h * 0.3);
    // Body.
    const bodyGrad = g.createLinearGradient(0, -h * 0.82, 0, 0);
    bodyGrad.addColorStop(0, paint);
    bodyGrad.addColorStop(1, shade(paint, -28));
    g.beginPath();
    if (g.roundRect) g.roundRect(-w * 0.46, -h * 0.8, w * 0.92, h * 0.74, w * 0.07);
    else g.rect(-w * 0.46, -h * 0.8, w * 0.92, h * 0.74);
    g.fillStyle = bodyGrad;
    g.fill();
    // Accent stripe over the top.
    g.fillStyle = accent;
    g.fillRect(-w * 0.07, -h * 0.8, w * 0.14, h * 0.3);
    // Glasshouse.
    g.beginPath();
    if (g.roundRect) g.roundRect(-w * 0.27, -h * 0.78, w * 0.54, h * 0.3, w * 0.05);
    else g.rect(-w * 0.27, -h * 0.78, w * 0.54, h * 0.3);
    g.fillStyle = '#14161f';
    g.fill();
    // Rear wing and its struts.
    g.fillStyle = '#191a21';
    g.fillRect(-w * 0.3, -h * 0.97, w * 0.035, h * 0.17);
    g.fillRect(w * 0.265, -h * 0.97, w * 0.035, h * 0.17);
    g.fillRect(-w * 0.48, -h * 1.02, w * 0.96, h * 0.075);
    // Tail lights.
    g.fillStyle = '#ff2a1e';
    g.fillRect(-w * 0.4, -h * 0.36, w * 0.24, h * 0.075);
    g.fillRect(w * 0.16, -h * 0.36, w * 0.24, h * 0.075);
    g.fillStyle = 'rgba(255, 42, 30, 0.35)';
    g.fillRect(-w * 0.4, -h * 0.3, w * 0.24, h * 0.05);
    g.fillRect(w * 0.16, -h * 0.3, w * 0.24, h * 0.05);
    // Plate and exhausts.
    g.fillStyle = '#efe9da';
    g.fillRect(-w * 0.1, -h * 0.2, w * 0.2, h * 0.09);
    g.fillStyle = '#0c0c10';
    g.beginPath();
    g.arc(-w * 0.2, -h * 0.05, w * 0.032, 0, Math.PI * 2);
    g.arc(w * 0.2, -h * 0.05, w * 0.032, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = clamp((n >> 16) + amt, 0, 255);
    const gg = clamp(((n >> 8) & 0xff) + amt, 0, 255);
    const b = clamp((n & 0xff) + amt, 0, 255);
    return `rgb(${r}, ${gg}, ${b})`;
  }

  function paintPlayerCar(g, W, H, G) {
    const w = W * 0.315;
    const bounce = Math.sin(G.travel * 0.045) * 1.6 * G.speedPct + (G.offroad ? Math.sin(G.time * 71) * 2.4 : 0);
    const cx = W / 2 + G.steerVis * 16;
    const baseY = H - 14 + bounce;
    if (DraftLib.state.active) {
      // Boost flame, flickering with travel so a still frame still reads fast.
      const flick = 0.75 + (Math.sin(G.travel * 0.9) * 0.5 + 0.5) * 0.5;
      for (const side of [-1, 1]) {
        const fx = cx + side * w * 0.2;
        g.beginPath();
        g.moveTo(fx - w * 0.035, baseY - 2);
        g.lineTo(fx + w * 0.035, baseY - 2);
        g.lineTo(fx, baseY + w * 0.16 * flick);
        g.closePath();
        g.fillStyle = 'rgba(255, 122, 26, 0.85)';
        g.fill();
        g.beginPath();
        g.moveTo(fx - w * 0.018, baseY - 2);
        g.lineTo(fx + w * 0.018, baseY - 2);
        g.lineTo(fx, baseY + w * 0.09 * flick);
        g.closePath();
        g.fillStyle = '#ffd23e';
        g.fill();
      }
    }
    const tilt = G.steerVis * 0.045 + (G.spinT > 0 ? Math.sin(G.spinT * 22) * 0.16 : 0);
    paintCar(g, cx, baseY, w, '#0fa3a3', '#ffd23e', tilt);
  }

  function paintSpeedLines(g, W, H, G) {
    const boosting = DraftLib.state.active;
    if (!boosting && G.speedPct < 0.92) return;
    const alpha = boosting ? 0.5 : 0.22;
    g.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    g.lineWidth = 2;
    const seedBase = Math.floor(G.travel / 260);
    for (let i = 0; i < 14; i++) {
      let s = (seedBase * 31 + i * 7919) % 1000 / 1000;
      const y = (s * 7919 % 1) * H;
      const left = i % 2 === 0;
      const len = 70 + s * 130;
      const x0 = left ? s * W * 0.2 : W - s * W * 0.2 - len;
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x0 + len, y);
      g.stroke();
    }
  }

  // ---- instruments and screens ---------------------------------------------

  function paintHud(g, W, H, G) {
    g.textBaseline = 'alphabetic';
    // Lap and place, top left.
    panel(g, 16, 16, 176, 98);
    g.textAlign = 'left';
    g.fillStyle = CREAM;
    g.font = '700 31px Arial, sans-serif';
    g.fillText(`LAP ${Math.min(G.lap, G.lapTotal)}/${G.lapTotal}`, 30, 56);
    g.fillStyle = AMBER;
    g.font = '700 25px Arial, sans-serif';
    g.fillText(`POS ${G.pos}/${FieldLib.size + 1}`, 30, 94);

    // Clock and score, top right.
    panel(g, W - 232, 16, 216, 98);
    g.fillStyle = CREAM;
    g.font = '700 22px Arial, sans-serif';
    g.fillText(`TIME ${fmtClock(G.raceClock)}`, W - 216, 50);
    g.fillStyle = DIM;
    g.font = '400 18px Arial, sans-serif';
    g.fillText(`BEST ${fmtClock(G.bestLap)}`, W - 216, 78);
    g.fillStyle = CREAM;
    g.fillText(`SCORE ${G.score.toLocaleString('en-US')}`, W - 216, 103);

    paintMinimap(g, W, G);
    paintDraftGauge(g, H, G);
    paintSpeedo(g, W, H, G);

    if (G.comboT > 0) {
      g.globalAlpha = clamp(G.comboT / 0.5, 0, 1);
      g.textAlign = 'center';
      g.fillStyle = AMBER;
      g.font = '700 32px Arial, sans-serif';
      g.fillText(`NEAR MISS ×${G.combo}`, W / 2, H * 0.3);
      g.fillStyle = CREAM;
      g.font = '700 22px Arial, sans-serif';
      g.fillText(`+${G.lastNearPts}`, W / 2, H * 0.3 + 30);
      g.globalAlpha = 1;
    }

    if (G.msg) {
      g.globalAlpha = clamp(G.msgT / 0.4, 0, 1);
      g.textAlign = 'center';
      g.fillStyle = CREAM;
      g.font = '700 56px Georgia, serif';
      g.fillText(G.msg.title, W / 2, H * 0.42);
      if (G.msg.sub) {
        g.fillStyle = AMBER;
        g.font = '700 23px Arial, sans-serif';
        g.fillText(G.msg.sub, W / 2, H * 0.42 + 38);
      }
      g.globalAlpha = 1;
    }
  }

  let outlineCache = null;
  function paintMinimap(g, W, G) {
    if (!outlineCache) {
      const pts = TrackLib.traceOutline();
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of pts) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      outlineCache = { pts, minX, maxX, minZ, maxZ };
    }
    const { pts, minX, maxX, minZ, maxZ } = outlineCache;
    const boxW = 168;
    const boxH = 104;
    const x0 = W / 2 - boxW / 2;
    const y0 = 14;
    panel(g, x0, y0, boxW, boxH);
    // The circuit runs long and thin, so the schematic is fitted to the
    // panel on each axis separately — the way circuit diagrams are drawn —
    // rather than shrunk to a thread by its longest side.
    const pad = 12;
    const scX = (boxW - pad * 2) / Math.max(1, maxX - minX);
    const scZ = (boxH - pad * 2) / Math.max(1, maxZ - minZ);
    const ox = x0 + boxW / 2 - ((minX + maxX) / 2) * scX;
    const oy = y0 + boxH / 2 - ((minZ + maxZ) / 2) * scZ;
    g.beginPath();
    pts.forEach(([x, z], i) => {
      const px = ox + x * scX;
      const py = oy + z * scZ;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    });
    g.closePath();
    g.strokeStyle = 'rgba(246, 241, 227, 0.75)';
    g.lineWidth = 2;
    g.stroke();
    const dotAt = (dist) => {
      const idx = TrackLib.indexAt(dist);
      const [x, z] = pts[idx];
      return [ox + x * scX, oy + z * scZ];
    };
    for (const car of G.rivals) {
      const [dx, dy] = dotAt(car.dist);
      g.beginPath();
      g.arc(dx, dy, 3, 0, Math.PI * 2);
      g.fillStyle = car.paint;
      g.fill();
    }
    const [px, py] = dotAt(G.travel);
    g.beginPath();
    g.arc(px, py, 4.4, 0, Math.PI * 2);
    g.fillStyle = AMBER;
    g.fill();
    g.strokeStyle = '#17102b';
    g.lineWidth = 1.4;
    g.stroke();
  }

  function paintDraftGauge(g, H, G) {
    const x = 16;
    const y = H - 58;
    const w = 246;
    g.textAlign = 'left';
    g.fillStyle = DIM;
    g.font = '700 13px Arial, sans-serif';
    g.fillText('SLIPSTREAM', x, y - 10);
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, 15, 7); else g.rect(x, y, w, 15);
    g.fillStyle = 'rgba(11, 9, 26, 0.6)';
    g.fill();
    const fill = DraftLib.state.meter * (w - 4);
    if (fill > 1) {
      const grad = g.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, '#ff7a1a');
      grad.addColorStop(1, AMBER);
      g.beginPath();
      if (g.roundRect) g.roundRect(x + 2, y + 2, fill, 11, 5); else g.rect(x + 2, y + 2, fill, 11);
      g.fillStyle = grad;
      g.fill();
    }
    if (DraftLib.ready()) {
      const pulse = G.frozen ? 1 : 0.6 + 0.4 * Math.sin(G.time * 6);
      g.globalAlpha = pulse;
      g.fillStyle = AMBER;
      g.font = '700 16px Arial, sans-serif';
      g.fillText('SPACE — BOOST READY', x, y - 32);
      g.globalAlpha = 1;
    } else if (DraftLib.state.active) {
      g.fillStyle = '#ff7a1a';
      g.font = '700 16px Arial, sans-serif';
      g.fillText('BOOST!', x, y - 32);
    }
  }

  function paintSpeedo(g, W, H, G) {
    panel(g, W - 196, H - 118, 180, 102);
    g.textAlign = 'right';
    g.fillStyle = CREAM;
    g.font = '700 52px Arial, sans-serif';
    g.fillText(String(Math.round(G.speedKmh)), W - 82, H - 52);
    g.fillStyle = DIM;
    g.font = '400 17px Arial, sans-serif';
    g.fillText('km/h', W - 26, H - 52);
    g.fillStyle = DraftLib.state.active ? '#ff7a1a' : DIM;
    g.font = '700 14px Arial, sans-serif';
    g.fillText(DraftLib.state.active ? 'BOOSTING' : `TOP ${Math.round(G.topKmh)}`, W - 26, H - 26);
  }

  function paintCountdown(g, W, H, G) {
    g.fillStyle = 'rgba(10, 8, 24, 0.28)';
    g.fillRect(0, 0, W, H);
    const cy = H * 0.32;
    for (let i = 0; i < 3; i++) {
      const cx = W / 2 + (i - 1) * 84;
      g.beginPath();
      g.arc(cx, cy, 27, 0, Math.PI * 2);
      g.fillStyle = i < G.countStage ? '#e2452c' : 'rgba(20, 16, 36, 0.8)';
      g.fill();
      g.strokeStyle = 'rgba(246, 241, 227, 0.5)';
      g.lineWidth = 2;
      g.stroke();
    }
    g.textAlign = 'center';
    g.fillStyle = CREAM;
    g.font = '700 30px Georgia, serif';
    g.fillText('EMBER COAST CIRCUIT', W / 2, cy + 92);
  }

  function paintGoFlash(g, W, H) {
    g.textAlign = 'center';
    g.fillStyle = '#37d67a';
    g.font = '700 96px Georgia, serif';
    g.fillText('GO!', W / 2, H * 0.4);
  }

  function paintTitle(g, W, H, G) {
    const grad = g.createLinearGradient(0, H * 0.08, 0, H * 0.62);
    grad.addColorStop(0, 'rgba(10, 8, 24, 0.72)');
    grad.addColorStop(1, 'rgba(10, 8, 24, 0)');
    g.fillStyle = grad;
    g.fillRect(0, H * 0.08, W, H * 0.54);
    g.textAlign = 'center';
    g.fillStyle = AMBER;
    g.font = '700 21px Arial, sans-serif';
    g.fillText('T H E   E M B E R   C O A S T   C I R C U I T', W / 2, H * 0.185);
    g.fillStyle = CREAM;
    g.font = '700 96px Georgia, serif';
    g.fillText('DUSKLINE GP', W / 2, H * 0.185 + 96);
    g.fillStyle = DIM;
    g.font = '400 21px Georgia, serif';
    g.fillText('Three laps at sundown against five rivals who will not let you past.', W / 2, H * 0.185 + 138);
    g.font = '400 18px Arial, sans-serif';
    g.fillText('Ride a rival\'s slipstream to fill the gauge — SPACE spends it on a boost.', W / 2, H * 0.185 + 168);
    g.fillText('◀ ▶ steer · ▲ throttle · ▼ brake · SPACE boost', W / 2, H * 0.185 + 196);
    const blink = G.frozen ? 1 : 0.55 + 0.45 * Math.sin(G.time * 4);
    g.globalAlpha = blink;
    g.fillStyle = AMBER;
    g.font = '700 26px Arial, sans-serif';
    g.fillText('PRESS ENTER TO RACE', W / 2, H * 0.185 + 244);
    g.globalAlpha = 1;
  }

  function paintFinish(g, W, H, G) {
    g.fillStyle = 'rgba(10, 8, 24, 0.45)';
    g.fillRect(0, 0, W, H);
    const pw = 580;
    const ph = 396;
    const x = W / 2 - pw / 2;
    const y = H / 2 - ph / 2;
    // A more solid panel than the instruments use, so the road and the
    // player's car behind it do not ghost through the results.
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, pw, ph, 9); else g.rect(x, y, pw, ph);
    g.fillStyle = 'rgba(11, 9, 26, 0.88)';
    g.fill();
    g.strokeStyle = 'rgba(246, 241, 227, 0.35)';
    g.lineWidth = 1;
    g.stroke();
    const R = G.results;
    g.textAlign = 'center';
    g.fillStyle = CREAM;
    g.font = '700 44px Georgia, serif';
    g.fillText('FINISH', W / 2, y + 66);
    g.fillStyle = AMBER;
    g.font = '700 64px Georgia, serif';
    g.fillText(ordinal(R.pos), W / 2, y + 138);
    g.font = '400 19px Arial, sans-serif';
    g.fillStyle = DIM;
    g.fillText(`of ${FieldLib.size + 1} cars on the Ember Coast`, W / 2, y + 168);
    const rows = [
      ['TOTAL TIME', fmtClock(R.total)],
      ['BEST LAP', fmtClock(R.best)],
      ['NEAR MISSES', String(R.nearMiss)],
      ['SCORE', R.score.toLocaleString('en-US')],
    ];
    g.font = '700 21px Arial, sans-serif';
    rows.forEach(([label, value], i) => {
      const ry = y + 208 + i * 32;
      g.textAlign = 'left';
      g.fillStyle = DIM;
      g.fillText(label, x + 90, ry);
      g.textAlign = 'right';
      g.fillStyle = CREAM;
      g.fillText(value, x + pw - 90, ry);
    });
    g.textAlign = 'center';
    g.fillStyle = AMBER;
    g.font = '700 19px Arial, sans-serif';
    g.fillText('PRESS ENTER — RACE AGAIN', W / 2, y + ph - 22);
  }

  // ---- the whole frame ------------------------------------------------------

  function paint(g, W, H, G) {
    backdrop(g, W, H, G);
    g.save();
    if (G.offroad && G.speedPct > 0.1) {
      g.translate(Math.sin(G.time * 67) * 2.2, Math.cos(G.time * 59) * 1.6);
    }
    projectRoad(g, W, H, G);
    g.restore();
    paintPlayerCar(g, W, H, G);
    paintSpeedLines(g, W, H, G);
    if (G.state === 'race' || G.state === 'count') paintHud(g, W, H, G);
    if (G.state === 'count') paintCountdown(g, W, H, G);
    if (G.goFlash > 0 && G.state === 'race') paintGoFlash(g, W, H);
    if (G.state === 'title') paintTitle(g, W, H, G);
    if (G.state === 'done') paintFinish(g, W, H, G);
  }

  return { paint, fmtClock };
})();
