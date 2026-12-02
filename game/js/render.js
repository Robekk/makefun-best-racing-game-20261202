// render.js — everything the player sees: the sunset backdrop, the projected
// road, the cars, and the screens around the race. Drawn fresh each frame
// from the game state; the HUD keeps to the edges so the road stays clear.
'use strict';

const VIEW_W = 1280;
const VIEW_H = 800;
const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
const FOG_COLOR = '247,166,107';

const PALETTE = {
  sandLight: '#d9905f', sandDark: '#c97a49',
  roadLight: '#5a5a66', roadDark: '#51515c',
  rumbleLight: '#f3ead8', rumbleDark: '#d23c32',
  lane: '#ffe9a8',
  sky: ['#2b1055', '#7b2d5b', '#d76d77', '#ffaf7b'],
  sea: '#3d6e8f',
};

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = p.world.z - cameraZ;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + p.screen.scale * p.camera.x * VIEW_W / 2);
  p.screen.y = Math.round(VIEW_H / 2 - p.screen.scale * p.camera.y * VIEW_H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_WIDTH * VIEW_W / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function drawSegment(ctx, seg, fogAlpha) {
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const sand = seg.dark ? PALETTE.sandDark : PALETTE.sandLight;
  ctx.fillStyle = sand;
  ctx.fillRect(0, p2.y, VIEW_W, p1.y - p2.y);
  const r1 = p1.w / 5, r2 = p2.w / 5;
  const rum1 = seg.dark ? PALETTE.rumbleDark : PALETTE.rumbleLight;
  polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rum1);
  polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rum1);
  if (seg.finish) {
    // The start/finish line: eight checker squares across the road.
    for (let i = 0; i < 8; i++) {
      const a1 = p1.x - p1.w + (2 * p1.w) * (i / 8), b1 = p1.x - p1.w + (2 * p1.w) * ((i + 1) / 8);
      const a2 = p2.x - p2.w + (2 * p2.w) * (i / 8), b2 = p2.x - p2.w + (2 * p2.w) * ((i + 1) / 8);
      polygon(ctx, a1, p1.y, b1, p1.y, b2, p2.y, a2, p2.y, (i + seg.index) % 2 ? '#20202a' : '#f5f2e8');
    }
  } else {
    polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y,
      seg.dark ? PALETTE.roadDark : PALETTE.roadLight);
    if (!seg.dark) {
      const l1 = p1.w / 28, l2 = p2.w / 28;
      for (const lanePos of [-1 / 3, 1 / 3]) {
        polygon(ctx,
          p1.x + p1.w * lanePos - l1, p1.y, p1.x + p1.w * lanePos + l1, p1.y,
          p2.x + p2.w * lanePos + l2, p2.y, p2.x + p2.w * lanePos - l2, p2.y, PALETTE.lane);
      }
    }
  }
  if (fogAlpha > 0.01) {
    ctx.fillStyle = 'rgba(' + FOG_COLOR + ',' + fogAlpha.toFixed(3) + ')';
    ctx.fillRect(0, p2.y, VIEW_W, p1.y - p2.y);
  }
}

// --- backdrop ---------------------------------------------------------------

const ridgeFar = [];
const ridgeNear = [];
(function makeRidges() {
  const rng = makeRng(777);
  for (let i = 0; i <= 16; i++) ridgeFar.push(0.30 + rng() * 0.13);
  for (let i = 0; i <= 16; i++) ridgeNear.push(0.40 + rng() * 0.09);
})();

function drawRidge(ctx, ridge, baseY, amp, offset, color) {
  const step = VIEW_W / 8;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-step, VIEW_H);
  for (let i = -1; i <= 9; i++) {
    const idx = ((Math.floor(offset / step) + i) % 16 + 16) % 16;
    const frac = (offset % step) / step;
    const x = i * step - frac * step;
    ctx.lineTo(x, baseY - ridge[idx] * amp);
    ctx.lineTo(x + step / 2, baseY - ridge[(idx + 1) % 16] * amp * 0.7);
  }
  ctx.lineTo(VIEW_W + step, VIEW_H);
  ctx.closePath();
  ctx.fill();
}

function drawBackdrop(ctx, state) {
  const horizon = VIEW_H * 0.545;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 60);
  sky.addColorStop(0, PALETTE.sky[0]);
  sky.addColorStop(0.45, PALETTE.sky[1]);
  sky.addColorStop(0.78, PALETTE.sky[2]);
  sky.addColorStop(1, PALETTE.sky[3]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // The sun, low and huge, with its glow.
  const sunX = VIEW_W * 0.68 - state.bgFar * 0.4;
  const glow = ctx.createRadialGradient(sunX, horizon - 60, 10, sunX, horizon - 60, 320);
  glow.addColorStop(0, 'rgba(255,205,110,0.85)');
  glow.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, horizon + 40);
  ctx.fillStyle = '#ffd97b';
  ctx.beginPath();
  ctx.arc(sunX, horizon - 60, 74, 0, Math.PI * 2);
  ctx.fill();
  drawRidge(ctx, ridgeFar, horizon + 6, 300, state.bgFar, 'rgba(84,42,94,0.85)');
  drawRidge(ctx, ridgeNear, horizon + 10, 190, state.bgNear, 'rgba(52,24,64,0.95)');
}

// --- roadside and cars ------------------------------------------------------

function drawPalm(ctx, x, groundY, h, swayPhase, t) {
  const lean = Math.sin(t * 0.7 + swayPhase) * h * 0.03;
  ctx.strokeStyle = '#4a2c20';
  ctx.lineWidth = Math.max(1.5, h * 0.045);
  ctx.beginPath();
  ctx.moveTo(x, groundY);
  ctx.quadraticCurveTo(x + lean * 0.4, groundY - h * 0.6, x + lean, groundY - h);
  ctx.stroke();
  ctx.strokeStyle = '#2e7d46';
  ctx.lineWidth = Math.max(1.5, h * 0.035);
  for (let i = 0; i < 5; i++) {
    const a = -0.35 - i * 0.42;
    ctx.beginPath();
    ctx.moveTo(x + lean, groundY - h);
    ctx.quadraticCurveTo(
      x + lean + Math.cos(a) * h * 0.34, groundY - h + Math.sin(a) * h * 0.30 - h * 0.08,
      x + lean + Math.cos(a) * h * 0.52, groundY - h + Math.sin(a) * h * 0.44);
    ctx.stroke();
  }
}

function drawRock(ctx, x, groundY, w) {
  ctx.fillStyle = '#6e4a3a';
  ctx.beginPath();
  ctx.moveTo(x - w / 2, groundY);
  ctx.lineTo(x - w * 0.22, groundY - w * 0.62);
  ctx.lineTo(x + w * 0.14, groundY - w * 0.8);
  ctx.lineTo(x + w / 2, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,190,130,0.35)';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.22, groundY - w * 0.62);
  ctx.lineTo(x + w * 0.14, groundY - w * 0.8);
  ctx.lineTo(x + w * 0.05, groundY);
  ctx.lineTo(x - w * 0.1, groundY);
  ctx.closePath();
  ctx.fill();
}

function drawBoard(ctx, x, groundY, h) {
  ctx.fillStyle = '#3a3f4a';
  ctx.fillRect(x - h * 0.03, groundY - h * 0.55, h * 0.06, h * 0.55);
  ctx.fillStyle = '#f5efe0';
  ctx.fillRect(x - h * 0.34, groundY - h, h * 0.68, h * 0.45);
  ctx.fillStyle = '#c73e3a';
  ctx.font = '700 ' + Math.round(h * 0.26) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SGP', x, groundY - h * 0.77);
}

function drawGantry(ctx, seg) {
  const p = seg.p1.screen;
  const topY = p.y - p.w * 1.05;
  ctx.fillStyle = '#2c2c38';
  ctx.fillRect(p.x - p.w - p.w * 0.06, topY, p.w * 0.07, p.y - topY);
  ctx.fillRect(p.x + p.w - p.w * 0.01, topY, p.w * 0.07, p.y - topY);
  ctx.fillRect(p.x - p.w - p.w * 0.06, topY, p.w * 2.12, p.w * 0.16);
  const sq = (p.w * 2.12) / 14;
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? '#f5f2e8' : '#20202a';
    ctx.fillRect(p.x - p.w - p.w * 0.06 + i * sq, topY + p.w * 0.16, sq, p.w * 0.07);
  }
  ctx.fillStyle = '#ffd97b';
  ctx.font = '700 ' + Math.round(p.w * 0.11) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SLIPSTREAM GP', p.x, topY + p.w * 0.08);
}

// One car, rear three-quarter by polygons. Styles: 0 low wedge, 1 tall tourer,
// 2 winged. The player car passes isPlayer for its number roundel and flames.
function drawCar(ctx, cx, baseY, w, def, opts) {
  const h = w * 0.54;
  const top = baseY - h;
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(opts.tilt || 0);
  ctx.translate(-cx, -baseY);
  // shadow
  ctx.fillStyle = 'rgba(20,8,16,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY - h * 0.02, w * 0.52, h * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  // wheels
  ctx.fillStyle = '#17171d';
  const ww = w * 0.16, wh = h * 0.42;
  ctx.fillRect(cx - w * 0.5, baseY - wh, ww, wh);
  ctx.fillRect(cx + w * 0.5 - ww, baseY - wh, ww, wh);
  ctx.fillStyle = '#3c3c46';
  ctx.fillRect(cx - w * 0.5 + ww * 0.25, baseY - wh * 0.72, ww * 0.5, wh * 0.44);
  ctx.fillRect(cx + w * 0.5 - ww * 0.75, baseY - wh * 0.72, ww * 0.5, wh * 0.44);
  // body
  ctx.fillStyle = def.color;
  ctx.beginPath();
  if (def.style === 1) {
    ctx.moveTo(cx - w * 0.46, baseY - h * 0.06);
    ctx.lineTo(cx - w * 0.46, top + h * 0.30);
    ctx.lineTo(cx - w * 0.30, top + h * 0.24);
    ctx.lineTo(cx - w * 0.26, top);
    ctx.lineTo(cx + w * 0.26, top);
    ctx.lineTo(cx + w * 0.30, top + h * 0.24);
    ctx.lineTo(cx + w * 0.46, top + h * 0.30);
    ctx.lineTo(cx + w * 0.46, baseY - h * 0.06);
  } else if (def.style === 2) {
    ctx.moveTo(cx - w * 0.47, baseY - h * 0.06);
    ctx.lineTo(cx - w * 0.44, top + h * 0.38);
    ctx.lineTo(cx - w * 0.20, top + h * 0.30);
    ctx.lineTo(cx - w * 0.15, top + h * 0.08);
    ctx.lineTo(cx + w * 0.15, top + h * 0.08);
    ctx.lineTo(cx + w * 0.20, top + h * 0.30);
    ctx.lineTo(cx + w * 0.44, top + h * 0.38);
    ctx.lineTo(cx + w * 0.47, baseY - h * 0.06);
  } else {
    ctx.moveTo(cx - w * 0.47, baseY - h * 0.06);
    ctx.lineTo(cx - w * 0.45, top + h * 0.42);
    ctx.lineTo(cx - w * 0.24, top + h * 0.30);
    ctx.lineTo(cx - w * 0.13, top + h * 0.02);
    ctx.lineTo(cx + w * 0.13, top + h * 0.02);
    ctx.lineTo(cx + w * 0.24, top + h * 0.30);
    ctx.lineTo(cx + w * 0.45, top + h * 0.42);
    ctx.lineTo(cx + w * 0.47, baseY - h * 0.06);
  }
  ctx.closePath();
  ctx.fill();
  // canopy glass
  ctx.fillStyle = 'rgba(16,20,34,0.9)';
  const cw = def.style === 1 ? 0.44 : 0.30;
  ctx.fillRect(cx - w * cw / 2, top + h * (def.style === 1 ? 0.06 : 0.14), w * cw, h * 0.22);
  // trim stripe and tail lights
  ctx.fillStyle = def.trim;
  ctx.fillRect(cx - w * 0.47, baseY - h * 0.30, w * 0.94, h * 0.09);
  ctx.fillStyle = '#ff3b30';
  ctx.fillRect(cx - w * 0.40, baseY - h * 0.44, w * 0.17, h * 0.08);
  ctx.fillRect(cx + w * 0.23, baseY - h * 0.44, w * 0.17, h * 0.08);
  ctx.fillStyle = 'rgba(255,120,90,0.5)';
  ctx.fillRect(cx - w * 0.40, baseY - h * 0.44, w * 0.17, h * 0.03);
  ctx.fillRect(cx + w * 0.23, baseY - h * 0.44, w * 0.17, h * 0.03);
  // wing for the finned style, and for the player's car
  if (def.style === 2 || opts.isPlayer) {
    ctx.fillStyle = def.trim;
    ctx.fillRect(cx - w * 0.52, top - h * 0.02, w * 1.04, h * 0.07);
    ctx.fillRect(cx - w * 0.40, top + h * 0.03, w * 0.07, h * 0.34);
    ctx.fillRect(cx + w * 0.33, top + h * 0.03, w * 0.07, h * 0.34);
  }
  if (opts.isPlayer) {
    ctx.fillStyle = '#f5efe0';
    ctx.beginPath();
    ctx.arc(cx, baseY - h * 0.52, w * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20202a';
    ctx.font = '700 ' + Math.round(w * 0.15) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('7', cx, baseY - h * 0.51);
    if (opts.boosting) {
      ctx.fillStyle = 'rgba(120,200,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.10, baseY + h * 0.02);
      ctx.lineTo(cx, baseY + h * (0.30 + Math.random() * 0.12));
      ctx.lineTo(cx + w * 0.10, baseY + h * 0.02);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// --- the race view ------------------------------------------------------------

const CAR_WORLD_W = 1250;

function drawRoadside(ctx, seg, obj, state) {
  const p = seg.p1.screen;
  const destX = p.x + p.scale * obj.offset * ROAD_WIDTH * VIEW_W / 2;
  if (obj.kind === 'gantry') { drawGantry(ctx, seg); return; }
  if (obj.kind === 'palm') drawPalm(ctx, destX, p.y, p.scale * 1500 * VIEW_H / 2, obj.sway, state.animTime);
  else if (obj.kind === 'rock') drawRock(ctx, destX, p.y, p.scale * 900 * VIEW_W / 2);
  else if (obj.kind === 'board') drawBoard(ctx, destX, p.y, p.scale * 1300 * VIEW_H / 2);
}

function drawRivalCar(ctx, seg, car) {
  const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, car.percent);
  const destX = lerp(seg.p1.screen.x, seg.p2.screen.x, car.percent) + scale * car.offset * ROAD_WIDTH * VIEW_W / 2;
  const destY = lerp(seg.p1.screen.y, seg.p2.screen.y, car.percent);
  drawCar(ctx, destX, destY, scale * CAR_WORLD_W * VIEW_W / 2, car, { tilt: 0, isPlayer: false });
}

function drawPlayerCar(ctx, state) {
  const bounce = Math.sin(state.animTime * 31) * 1.6 * (state.speed / MAX_SPEED);
  let tilt = state.steer * 0.055;
  if (state.spin > 0) tilt += Math.sin((0.9 - state.spin) / 0.9 * Math.PI * 2) * 0.5;
  if (state.drift) tilt += state.steer * 0.05;
  drawCar(ctx, VIEW_W / 2 + state.steer * 30, VIEW_H - 14 + bounce, 336,
    { color: '#ff5340', trim: '#ffd97b', style: 2 },
    { tilt: tilt, isPlayer: true, boosting: state.boosting > 0 });
  if (state.drift && state.speed > MAX_SPEED * 0.4) {
    ctx.fillStyle = 'rgba(240,240,240,0.5)';
    for (let i = 0; i < 3; i++) {
      const sx = VIEW_W / 2 - 120 + i * 26 + Math.sin(state.animTime * 40 + i) * 8;
      ctx.beginPath();
      ctx.ellipse(sx, VIEW_H - 26 - i * 5, 16 - i * 3, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSpeedLines(ctx, state) {
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  const rng = makeRng(1000 + Math.floor(state.animTime * 24));
  for (let i = 0; i < 14; i++) {
    const y = 140 + rng() * 520;   // keep the streaks off the corner HUD panels
    const x = rng() < 0.5 ? rng() * 180 : VIEW_W - rng() * 180;
    const len = 60 + rng() * 130;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (x < VIEW_W / 2 ? -len : len), y);
    ctx.stroke();
  }
}

function renderRace(ctx, state, minimap) {
  drawBackdrop(ctx, state);
  const base = findSegment(state.position);
  const basePct = (state.position % SEG_LEN) / SEG_LEN;
  const playerSeg = findSegment(state.position + PLAYER_Z);
  const playerPct = ((state.position + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  let maxY = VIEW_H;
  let x = 0, dx = -(base.curve * basePct);
  const drawn = [];
  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = segments[(base.index + n) % segments.length];
    seg.looped = seg.index < base.index;
    seg.clip = maxY;
    const camZ = state.position - (seg.looped ? trackLength : 0);
    project(seg.p1, state.playerX * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, camZ);
    project(seg.p2, state.playerX * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, camZ);
    x += dx; dx += seg.curve;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    drawSegment(ctx, seg, Math.pow(n / DRAW_DISTANCE, 2.2) * 0.6);
    maxY = seg.p1.screen.y;
    drawn.push(seg);
  }
  for (let i = drawn.length - 1; i >= 0; i--) {
    const seg = drawn[i];
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, seg.clip);
    ctx.clip();
    for (const obj of seg.objects) drawRoadside(ctx, seg, obj, state);
    for (const car of seg.cars) drawRivalCar(ctx, seg, car);
    ctx.restore();
  }
  if (state.boosting > 0) drawSpeedLines(ctx, state);
  drawPlayerCar(ctx, state);
  // The title screen carries its own panel; the race HUD would only clutter it.
  if (state.phase !== 'title') drawHud(ctx, state, minimap);
  drawBanners(ctx, state);
}

// --- HUD ----------------------------------------------------------------------

function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(14,10,28,0.62)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function drawMinimap(ctx, state, minimap) {
  const bx = VIEW_W - 232, by = 118, bw = 208, bh = 138;
  panel(ctx, bx, by, bw, bh);
  const pad = 14;
  const sx = (bw - pad * 2) / (minimap.maxX - minimap.minX);
  const sy = (bh - pad * 2) / (minimap.maxY - minimap.minY);
  const sc = Math.min(sx, sy);
  const ox = bx + pad + (bw - pad * 2 - (minimap.maxX - minimap.minX) * sc) / 2;
  const oy = by + pad + (bh - pad * 2 - (minimap.maxY - minimap.minY) * sc) / 2;
  const px = (wx) => ox + (wx - minimap.minX) * sc;
  const py = (wy) => oy + (wy - minimap.minY) * sc;
  ctx.strokeStyle = 'rgba(255,233,168,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  minimap.pts.forEach((p, i) => { if (i === 0) ctx.moveTo(px(p.x), py(p.y)); else ctx.lineTo(px(p.x), py(p.y)); });
  ctx.stroke();
  ctx.fillStyle = '#f5f2e8';
  ctx.fillRect(px(minimap.pts[0].x) - 4, py(minimap.pts[0].y) - 4, 8, 8);
  for (const r of rivals) {
    const p = minimap.pts[Math.floor(r.z / SEG_LEN) % minimap.pts.length];
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(px(p.x), py(p.y), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const carSeg = Math.floor(((state.position + PLAYER_Z) % trackLength) / SEG_LEN) % minimap.pts.length;
  const cp = minimap.pts[carSeg];
  ctx.fillStyle = '#ffd23e';
  ctx.strokeStyle = '#20202a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(px(cp.x), py(cp.y), 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawHud(ctx, state, minimap) {
  ctx.textBaseline = 'alphabetic';
  // top-left: lap and times
  panel(ctx, 18, 16, 252, 104);
  ctx.fillStyle = '#ffd97b';
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP ' + Math.min(state.lap, LAP_COUNT) + '/' + LAP_COUNT, 34, 56);
  ctx.fillStyle = '#f5efe0';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('TIME ' + fmtTime(state.raceTime), 34, 84);
  ctx.fillStyle = 'rgba(245,239,224,0.75)';
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillText('BEST LAP ' + fmtTime(state.bestLap), 34, 106);
  // top-right: position, then the circuit map
  panel(ctx, VIEW_W - 232, 16, 214, 88);
  ctx.fillStyle = '#ffd97b';
  ctx.font = '700 36px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('POS ' + state.position1 + '/6', VIEW_W - 36, 58);
  ctx.fillStyle = 'rgba(245,239,224,0.8)';
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillText(state.leaderName + ' LEADS', VIEW_W - 36, 84);
  drawMinimap(ctx, state, minimap);
  // top-center: score
  ctx.fillStyle = 'rgba(245,239,224,0.92)';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCORE ' + state.score.toLocaleString('en-US'), VIEW_W / 2, 42);
  // bottom-left: slipstream meter
  panel(ctx, 18, VIEW_H - 96, 300, 78);
  ctx.fillStyle = state.meter >= 0.999 ? '#7df0ff' : 'rgba(245,239,224,0.85)';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(state.boosting > 0 ? 'BOOST!' : (state.inTow ? 'SLIPSTREAM…' : 'SLIPSTREAM'), 34, VIEW_H - 68);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(34, VIEW_H - 56, 268, 16);
  ctx.fillStyle = state.boosting > 0 ? '#ffb340' : '#37c8d9';
  ctx.fillRect(34, VIEW_H - 56, 268 * state.meter, 16);
  if (state.meter >= 0.999 && state.boosting <= 0) {
    ctx.fillStyle = '#7df0ff';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('SPACE — BOOST!', 34, VIEW_H - 24);
  }
  // bottom-right: the speedo
  panel(ctx, VIEW_W - 218, VIEW_H - 118, 200, 100);
  ctx.fillStyle = '#f5efe0';
  ctx.font = '700 56px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(state.speed / MAX_SPEED * 320)), VIEW_W - 84, VIEW_H - 52);
  ctx.fillStyle = 'rgba(245,239,224,0.75)';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('km/h', VIEW_W - 34, VIEW_H - 52);
  if (state.combo > 1) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('COMBO ×' + state.combo, VIEW_W - 34, VIEW_H - 128);
  }
  // race clock warning
  if (state.phase === 'race' && state.timeLeft < 20) {
    ctx.fillStyle = state.timeLeft < 10 ? '#ff5340' : '#ffd97b';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TIME ' + Math.ceil(state.timeLeft), VIEW_W / 2, 78);
  }
}

function drawBanners(ctx, state) {
  ctx.textAlign = 'center';
  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countdown);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < (3 - n + (state.countdown <= 0.05 ? 1 : 0)) || state.countdown <= 0.05 ? '#51e07a' : '#e33f2f';
      ctx.beginPath();
      ctx.arc(VIEW_W / 2 - 60 + i * 60, 150, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,8,20,0.6)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#fff7e6';
    ctx.font = '800 84px system-ui, sans-serif';
    ctx.fillText(state.countdown <= 0.05 ? 'GO!' : String(n), VIEW_W / 2, 268);
    return;
  }
  if (state.banner && state.bannerT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.bannerT / 0.4);
    ctx.fillStyle = 'rgba(14,10,28,0.55)';
    ctx.fillRect(0, 128, VIEW_W, 96);
    ctx.fillStyle = '#ffd97b';
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText(state.banner, VIEW_W / 2, 176);
    if (state.bannerSub) {
      ctx.fillStyle = '#f5efe0';
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.fillText(state.bannerSub, VIEW_W / 2, 208);
    }
    ctx.restore();
  }
  if (state.flash && state.flashT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.flashT / 0.3);
    ctx.fillStyle = '#7df0ff';
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillText(state.flash, VIEW_W / 2, 300);
    ctx.restore();
  }
}

// --- title and end screens ------------------------------------------------------

function drawTitleScreen(ctx, state) {
  ctx.fillStyle = 'rgba(16,8,30,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97b';
  ctx.font = '800 96px system-ui, sans-serif';
  ctx.fillText('SLIPSTREAM GP', VIEW_W / 2, 208);
  ctx.fillStyle = '#f5efe0';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText('The Sunset Hook Circuit — 3 laps against a field of five', VIEW_W / 2, 252);
  panel(ctx, VIEW_W / 2 - 330, 300, 660, 218);
  ctx.fillStyle = '#f5efe0';
  ctx.font = '500 21px system-ui, sans-serif';
  const lines = [
    '◀ ▶  or  A / D — steer      ▲ accelerate      ▼ brake',
    'Tuck in behind a rival to fill the SLIPSTREAM meter,',
    'then SPACE spends it on a boost burst.',
    'Thread past cars for near-miss combos — touch one and you spin.',
    'Brake early for the Hook: corners punish the greedy.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 348 + i * 36));
  ctx.fillStyle = '#7df0ff';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO RACE', VIEW_W / 2, 586);
  ctx.fillStyle = 'rgba(245,239,224,0.8)';
  ctx.font = '500 19px system-ui, sans-serif';
  ctx.fillText(state.bestRaceTime ? 'BEST RACE ' + fmtTime(state.bestRaceTime) : 'Finish all 3 laps before the clock runs out', VIEW_W / 2, 630);
}

function drawEndScreen(ctx, state) {
  ctx.fillStyle = 'rgba(12,6,24,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const won = state.phase === 'finished';
  ctx.fillStyle = won ? '#ffd97b' : '#ff8a75';
  ctx.font = '800 72px system-ui, sans-serif';
  ctx.fillText(won ? 'FINISH — P' + state.position1 : 'OUT OF TIME', VIEW_W / 2, 216);
  ctx.fillStyle = '#f5efe0';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText(won ? 'You crossed the line ' + ordinal(state.position1) + ' of six' : 'The clock beat you on lap ' + Math.min(state.lap, LAP_COUNT), VIEW_W / 2, 260);
  panel(ctx, VIEW_W / 2 - 260, 300, 520, 196);
  ctx.font = '500 22px system-ui, sans-serif';
  const rows = [
    ['TOTAL TIME', fmtTime(state.raceTime)],
    ['BEST LAP', fmtTime(state.bestLap)],
    ['NEAR MISSES', String(state.nearMisses)],
    ['SCORE', state.score.toLocaleString('en-US')],
  ];
  rows.forEach((row, i) => {
    ctx.fillStyle = 'rgba(245,239,224,0.75)';
    ctx.textAlign = 'left';
    ctx.fillText(row[0], VIEW_W / 2 - 220, 348 + i * 42);
    ctx.fillStyle = '#ffd97b';
    ctx.textAlign = 'right';
    ctx.fillText(row[1], VIEW_W / 2 + 220, 348 + i * 42);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7df0ff';
  ctx.font = '700 28px system-ui, sans-serif';
  ctx.fillText('ENTER — RACE AGAIN', VIEW_W / 2, 566);
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th'][n - 1] || (n + 'th');
}
