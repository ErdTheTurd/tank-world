/**
 * Canvas renderer. Reads the simulation, never writes it (aside from the
 * event cursor the caller clears).
 */

import { CLASSES } from "../sim/classes.js";
import { ARENA } from "../sim/constants.js";
import { EV_HURT, EV_LEVEL, EV_POP, EV_SHATTER, EV_SHOT, EV_XP } from "../sim/constants.js";
import { clamp } from "../sim/math.js";
import { localTank } from "../sim/world.js";
import { unpackLook } from "../shop/catalog.js";
import { unpackPerk } from "../shop/perks.js";
import {
  BONE,
  FIELD_MARKS,
  FIELD_PATCHES,
  FIELD_STAINS,
  INK,
  INK_SOFT,
  PAINTS,
  PAPER_DEEP,
  RUST,
  drawBarrel,
  drawCracks,
  drawDecal,
  drawKite,
  drawPlateBack,
  drawPlateMark,
  drawTrap,
  drawTreadNotches,
  drawTreads,
  drawTurret,
  drawTurretMark,
  getDoodles,
  getHull,
  getPaper,
  getPatches,
  getShape,
  getShell,
  getStains,
  hullBox,
} from "./art.js";

const PARTS = 320;
const TRAIL = 5;

export function createView() {
  const parts = [];
  for (let i = 0; i < PARTS; i++) {
    parts.push({ alive: 0, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, kind: 0, r: 2, rot: 0, vr: 0, tint: 0 });
  }
  return {
    w: 800,
    h: 600,
    dpr: 1,
    zoom: 1,
    camX: ARENA / 2,
    camY: ARENA / 2,
    shake: 0,
    pattern: null,
    parts,
    pCur: 0,
    trailX: new Float32Array(380 * TRAIL),
    trailY: new Float32Array(380 * TRAIL),
    trailN: new Uint8Array(380),
    wasShell: new Uint8Array(380),
    tankFlash: new Float32Array(16),
    playerFlash: 0,
    shapeFlash: new Float32Array(280),
    droneFlash: new Float32Array(32),
    reduce: false,
    shakeT: 0,
    mx: -1,
    my: -1,
    showCross: false,
    sticks: null,
    fps: 0,
    frames: 0,
    fpsT: 0,
    showFps: false,
  };
}

function spawn(view, kind, x, y, vx, vy, life, r, tint) {
  if (view.reduce && kind !== 10 && (view.pCur & 3) !== 0) {
    view.pCur = (view.pCur + 1) % PARTS;
    return;
  }
  const p = view.parts[view.pCur];
  view.pCur = (view.pCur + 1) % PARTS;
  p.alive = 1;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.life = life;
  p.max = life;
  p.kind = kind;
  p.r = r;
  p.rot = 0;
  p.vr = (kind === 2 || kind === 4 ? 1 : 0.2) * (view.pCur % 2 ? 1 : -1);
  p.tint = tint;
}

function splatter(view, x, y, nx, ny) {
  const ang = Math.atan2(ny || -1, nx || 0);
  const n = view.reduce ? 5 : 12;
  for (let i = 0; i < n; i++) {
    const spread = (i / Math.max(1, n - 1) - 0.5) * 1.2;
    const a = ang + spread;
    const speed = view.reduce ? 0 : 80 + (i % 5) * 26;
    const dist = view.reduce ? 8 + (i % 3) * 7 : 0;
    spawn(view, 9, x + Math.cos(a) * dist, y + Math.sin(a) * dist, Math.cos(a) * speed, Math.sin(a) * speed, view.reduce ? 0.16 : 0.34, 4.2 + (i % 4) * 1.8, i % 2);
  }
}

function burst(view, kind, x, y, n, speed, life, r, tint) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + i * 0.17;
    const s = speed * (0.4 + ((i * 17) % 10) / 16);
    spawn(view, kind, x, y, Math.cos(a) * s, Math.sin(a) * s, life, r, tint);
  }
}

export function eatEvents(world, view) {
  const player = localTank(world);
  for (let i = 0; i < world.evN; i++) {
    const e = world.events[i];
    if (e.type === EV_SHOT) {
      burst(view, 0, e.x, e.y, view.reduce ? 2 : 5, 40, 0.28, 3.5, 0);
      if (player && e.a === player.index && !view.reduce) view.shake = Math.min(view.shake + 1.4, 6);
    } else if (e.type === EV_POP) {
      burst(view, 1, e.x, e.y, 3, 50, 0.22, 2, 1);
    } else if (e.type === EV_HURT) {
      const idx = e.a;
      if (idx >= 3000) view.droneFlash[idx - 3000] = 1;
      else if (idx >= 1000) view.shapeFlash[idx - 1000] = 1;
      else view.tankFlash[idx] = 1;
      burst(view, 1, e.x, e.y, view.reduce ? 2 : 7, 90, 0.32, 3.1, 1);
      if (player && idx === player.index) {
        view.playerFlash = 0.16;
        const nx = e.nx || 0;
        const ny = e.ny || -1;
        splatter(view, e.x, e.y, nx, ny);
        if (e.b > 0.5) spawn(view, 10, e.x, e.y - 16, nx * 8, (view.reduce ? 0 : -22) + ny * 6, 0.7, Math.max(1, Math.round(e.b)), 0);
        if (!view.reduce && e.b > 0) view.shake = Math.min(8, view.shake + Math.min(7.5, 1.4 + e.b * 0.16));
      }
    } else if (e.type === EV_SHATTER) {
      const n = e.a === 4 ? 22 : e.a === 3 ? 16 : 12;
      burst(view, 2, e.x, e.y, view.reduce ? 4 : n, 120 + e.a * 18, 0.7, 4.2 + e.a, e.a);
      if (player && player.alive) {
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        if (dx * dx + dy * dy < 220 * 220) view.shake = Math.min(7, view.shake + e.a * 0.35);
      }
    } else if (e.type === EV_LEVEL && player && e.a === player.index) {
      view.shake = Math.min(5, view.shake + 2);
      if (!view.hpShow) view.hpShow = new Float32Array(16);
      view.hpShow[player.index] = 2.2;
    } else if (e.type === EV_XP && player && e.a === player.index) {
      spawn(view, 3, e.x, e.y - 10, 0, -28, 0.7, e.b, 2);
    }
  }
}

function edgeWob(n) {
  return Math.sin(n * 0.031) * 3.2 + Math.sin(n * 0.017 + 1.4) * 1.8;
}

function roundCamera(view, world, dt) {
  const player = localTank(world);
  let fx = player.x;
  let fy = player.y;
  if (player.alive) {
    const dx = player.aimX - player.x;
    const dy = player.aimY - player.y;
    const d = Math.hypot(dx, dy) || 1;
    const look = Math.min(90, d * 0.12);
    fx += (dx / d) * look;
    fy += (dy / d) * look;
  }
  const k = 1 - Math.exp(-dt * 4.5);
  view.camX += (fx - view.camX) * k;
  view.camY += (fy - view.camY) * k;
  const hw = view.w / 2 / view.zoom;
  const hh = view.h / 2 / view.zoom;
  view.camX = clamp(view.camX, Math.min(hw - 60, ARENA / 2), Math.max(ARENA - hw + 60, ARENA / 2));
  view.camY = clamp(view.camY, Math.min(hh - 60, ARENA / 2), Math.max(ARENA - hh + 60, ARENA / 2));
  if (view.reduce) view.shake = 0;
  else view.shake *= Math.exp(-dt * 4.2);
}

export function screenToWorld(view, sx, sy, out) {
  out.x = (sx - view.w / 2) / view.zoom + view.camX;
  out.y = (sy - view.h / 2) / view.zoom + view.camY;
  return out;
}

function inView(view, x, y, pad) {
  const hw = view.w / 2 / view.zoom + pad;
  const hh = view.h / 2 / view.zoom + pad;
  return Math.abs(x - view.camX) < hw && Math.abs(y - view.camY) < hh;
}

function drawArena(ctx, view, world) {
  if (!view.pattern) view.pattern = ctx.createPattern(getPaper(), "repeat");
  ctx.fillStyle = PAPER_DEEP;
  const hw = view.w / view.zoom + 40;
  const hh = view.h / view.zoom + 40;
  ctx.fillRect(view.camX - hw, view.camY - hh, hw * 2, hh * 2);
  ctx.fillStyle = view.pattern;
  ctx.fillRect(0, 0, ARENA, ARENA);

  const patches = getPatches();
  for (let i = 0; i < FIELD_PATCHES.length; i++) {
    const p = FIELD_PATCHES[i];
    if (!inView(view, p.x, p.y, 160)) continue;
    const img = patches[p.kind];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.scale(p.s, p.s);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }

  if (world.mode === "teams") {
    const mid = ARENA / 2;
    ctx.fillStyle = "rgba(156, 58, 58, 0.13)";
    ctx.fillRect(0, 0, mid, ARENA);
    ctx.fillStyle = "rgba(40, 78, 128, 0.13)";
    ctx.fillRect(mid, 0, mid, ARENA);
    ctx.strokeStyle = "rgba(36, 28, 21, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let y = 0; y <= ARENA; y += 22) {
      ctx.moveTo(mid + edgeWob(y) * 0.4, y);
      ctx.lineTo(mid + edgeWob(y + 22) * 0.4, Math.min(ARENA, y + 22));
    }
    ctx.stroke();
    drawBase(ctx, mid * 0.42, mid, "#9c3a3a", "red");
    drawBase(ctx, mid * 1.58, mid, "#2f5580", "blue");
  }

  const stains = getStains();
  for (let i = 0; i < FIELD_STAINS.length; i++) {
    const s = FIELD_STAINS[i];
    if (!inView(view, s.x, s.y, 180)) continue;
    const img = stains[s.which];
    ctx.drawImage(img, s.x - img.width / 2, s.y - img.height / 2);
  }

  ctx.lineWidth = 1.25;
  ctx.strokeStyle = "rgba(36, 28, 21, 0.16)";
  const left = Math.max(0, view.camX - hw);
  const right = Math.min(ARENA, view.camX + hw);
  const top = Math.max(0, view.camY - hh);
  const bot = Math.min(ARENA, view.camY + hh);
  const x0 = Math.floor(left / 200) * 200;
  const y0 = Math.floor(top / 200) * 200;
  ctx.beginPath();
  for (let x = x0; x <= right; x += 200) {
    for (let y = top; y < bot; y += 36) {
      const y2 = Math.min(bot, y + 36);
      ctx.moveTo(x + edgeWob(y), y);
      ctx.lineTo(x + edgeWob(y2), y2);
    }
  }
  for (let y = y0; y <= bot; y += 200) {
    for (let x = left; x < right; x += 36) {
      const x2 = Math.min(right, x + 36);
      ctx.moveTo(x, y + edgeWob(x + 80));
      ctx.lineTo(x2, y + edgeWob(x2 + 80));
    }
  }
  ctx.stroke();

  const doodles = getDoodles();
  for (let i = 0; i < FIELD_MARKS.length; i++) {
    const m = FIELD_MARKS[i];
    if (!inView(view, m.x, m.y, 80)) continue;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.rot);
    ctx.scale(m.s, m.s);
    ctx.drawImage(doodles[m.kind], -32, -32, 64, 64);
    ctx.restore();
  }
}

function drawBase(ctx, x, y, color, label) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0.2, Math.PI * 1.8);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0.4, Math.PI * 1.5);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '700 13px "Fraunces TW", serif';
  ctx.textAlign = "center";
  ctx.fillText(label, 0, 4);
  ctx.restore();
}

function drawBorder(ctx) {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const drawEdge = (width, alpha) => {
    ctx.beginPath();
    const step = 28;
    ctx.moveTo(edgeWob(0), 0);
    for (let x = 0; x <= ARENA; x += step) ctx.lineTo(x + edgeWob(x) * 0.25, edgeWob(x + 20) * 0.35);
    for (let y = 0; y <= ARENA; y += step) ctx.lineTo(ARENA + edgeWob(y) * 0.35, y + edgeWob(y + 40) * 0.25);
    for (let x = ARENA; x >= 0; x -= step) ctx.lineTo(x + edgeWob(x + 10) * 0.25, ARENA + edgeWob(x) * 0.35);
    for (let y = ARENA; y >= 0; y -= step) ctx.lineTo(edgeWob(y) * 0.35, y + edgeWob(y + 15) * 0.25);
    ctx.closePath();
    ctx.strokeStyle = "rgba(36, 28, 21, " + alpha + ")";
    ctx.lineWidth = width;
    ctx.stroke();
  };
  drawEdge(7, 0.9);
  drawEdge(2, 0.45);
}

function maskOutside(ctx, view) {
  ctx.fillStyle = PAPER_DEEP;
  const pad = 800;
  ctx.fillRect(-pad, -pad, ARENA + pad * 2, pad);
  ctx.fillRect(-pad, ARENA, ARENA + pad * 2, pad);
  ctx.fillRect(-pad, 0, pad, ARENA);
  ctx.fillRect(ARENA, 0, pad, ARENA);
}

function drawShape(ctx, view, shape) {
  const spr = getShape(shape.type, shape.variant);
  const d = shape.r * 2.55;
  ctx.save();
  ctx.translate(shape.x, shape.y);
  ctx.fillStyle = "rgba(36, 28, 21, 0.1)";
  ctx.beginPath();
  ctx.ellipse(3, shape.r * 0.35, shape.r * 0.85, shape.r * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  const flash = view.shapeFlash[shape.index];
  ctx.drawImage(spr.canvas, -d / 2, -d / 2, d, d);
  drawCracks(ctx, shape.seed, shape.r * 0.9, shape.hp / shape.maxHp);
  if (flash > 0.05) {
    ctx.globalAlpha = Math.min(0.72, flash);
    ctx.fillStyle = BONE;
    ctx.beginPath();
    ctx.arc(0, 0, shape.r * (0.55 + flash * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = Math.min(0.9, flash);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, shape.r * 0.95, 0.2, Math.PI * 1.2);
    ctx.stroke();
  }
  ctx.restore();
}

function lookFor(view, tank) {
  if (!view.lookOf || !tank) return unpackLook(0);
  return unpackLook(view.lookOf(tank) | 0);
}

function drawOneTank(ctx, view, tank, time) {
  const cls = CLASSES[tank.classId];
  const paint = PAINTS[tank.paint] || PAINTS[0];
  const box = hullBox(cls.hull);
  const flash = view.tankFlash[tank.index];
  const look = lookFor(view, tank);
  const s = tank.r / box.rx;
  ctx.save();
  ctx.translate(tank.x, tank.y);
  ctx.save();
  ctx.rotate(tank.body);
  ctx.scale(s, s);
  // Ground contact. Drawn in body space so it follows the hull, not a glow.
  ctx.fillStyle = "rgba(36, 28, 21, 0.12)";
  ctx.beginPath();
  ctx.ellipse(3, 6, box.rx * 1.05, box.ry * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  drawTreads(ctx, box.rx, box.ry, tank.track);
  if (look.decal === "notches") drawTreadNotches(ctx, box.rx, box.ry);
  const hull = getHull(tank.classId, tank.paint, tank.seed % 3, look.hull);
  ctx.drawImage(hull.canvas, -hull.lw / 2, -hull.lh / 2, hull.lw, hull.lh);
  ctx.restore();

  ctx.save();
  ctx.rotate(tank.turret);
  ctx.scale(s, s);
  drawTurret(ctx, paint, tank.seed, flash);
  const barrels = cls.barrels;
  for (let i = 0; i < barrels.length; i++) {
    drawBarrel(ctx, barrels[i], tank.recoil);
    if (look.decal === "chevron" || look.decal === "tally" || look.decal === "ring" || look.decal === "cross" || look.decal === "rivets") {
      drawDecal(ctx, look.decal, barrels[i], tank.recoil);
    }
  }
  const perk = view.perkOf ? unpackPerk(view.perkOf(tank) | 0) : null;
  if (perk && perk.turret && barrels[0]) drawTurretMark(ctx, perk.turret, barrels[0]);
  ctx.restore();

  if (tank.invuln > 0) {
    const n = 8;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = view.reduce ? 0.75 : 0.62;
    for (let k = 0; k < n; k++) {
      const a = (view.reduce ? 0.4 : time * 1.6) + (k / n) * Math.PI * 2;
      const rad = tank.r + 9;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * (rad * 0.92));
      ctx.lineTo(Math.cos(a + 0.42) * (rad + 8), Math.sin(a + 0.42) * (rad * 0.92 + 8));
      ctx.stroke();
    }
    ctx.setLineDash([3, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, tank.r + 14, time * 0.7, time * 0.7 + Math.PI * 1.35);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  } else if (tank.isPlayer) {
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = time * 0.4 + (k * Math.PI) / 2;
      ctx.arc(0, 0, tank.r + 9, a, a + 0.45);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (tank.shieldHits > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, tank.r + 18, 0.2, Math.PI * 1.7);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (tank.isPlayer && view.playerFlash > 0) {
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = BONE;
    ctx.beginPath();
    ctx.arc(0, 0, tank.r * 0.98, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (flash > 0.08) {
    ctx.globalAlpha = Math.min(0.5, flash * 0.55);
    ctx.fillStyle = BONE;
    ctx.beginPath();
    ctx.arc(0, 0, tank.r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Name and a ruled health nick. Screen-stable size: divide by zoom later? Kept in world
  // units so it scales with the camera, which reads as part of the drawing.
  const hp = clamp(tank.hp / tank.maxHp, 0, 1);
  const barW = 36;
  const by = tank.y - tank.r - 16;
  ctx.fillStyle = "rgba(36, 28, 21, 0.12)";
  ctx.fillRect(tank.x - barW / 2, by, barW, 4);
  ctx.fillStyle = hp > 0.45 ? paint.fill : hp > 0.22 ? "#c4893e" : RUST;
  ctx.fillRect(tank.x - barW / 2, by, barW * hp, 4);
  ctx.strokeStyle = INK;
  const punched = tank.isPlayer && view.playerFlash > 0;
  ctx.lineWidth = punched || (flash > 0.08 && !view.reduce) ? 2.4 : 1;
  ctx.strokeRect(tank.x - barW / 2 + 0.5, by + 0.5, barW, 4);
  if ((punched || (flash > 0.08 && !view.reduce))) {
    const tip = tank.x - barW / 2 + barW * hp;
    ctx.beginPath();
    ctx.moveTo(tip, by - 3);
    ctx.lineTo(tip, by + 7);
    ctx.stroke();
  }
  if (view.hpShow && tank.isPlayer && view.hpShow[tank.index] > 0) {
    ctx.font = '650 13px "Fraunces TW", serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = INK;
    ctx.fillText(String(Math.round(tank.maxHp)), tank.x + barW / 2 + 6, by + 2);
  }
  const label = tank.name + "  " + tank.level;
  ctx.font = '600 12px "Atkinson TW", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.lineWidth = 1.2;
  const labelW = look.plate ? ctx.measureText(label).width : 0;
  if (look.plate === "banner") drawPlateBack(ctx, tank.x, by - 2, labelW);
  ctx.fillStyle = INK;
  ctx.fillText(label, tank.x, by - 2);
  if (look.plate === "underline" || look.plate === "brackets" || look.plate === "nameticks" || look.plate === "namebox" || look.plate === "ribbon") {
    drawPlateMark(ctx, look.plate, tank.x, by - 2, labelW);
  }
}

function drawMinimap(ctx, view, world) {
  const touch = view.sticks && view.sticks.on;
  const portrait = view.h > view.w && view.w <= 720;
  const compact = view.h <= 520;
  let s = compact ? 58 : touch ? 78 : 148;
  let x = view.w - s - 18;
  let y = view.h - s - 16;
  if (portrait) {
    s = 68;
    x = 10;
    y = 96;
  } else if (touch) {
    s = compact ? 54 : 72;
    x = 10;
    y = compact ? 58 : 72;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.02);
  ctx.fillStyle = "#f3e6cc";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  roundRect(ctx, 0, 0, s, s, 8);
  ctx.fill();
  ctx.stroke();
  ctx.font = '700 11px "Fraunces TW", serif';
  ctx.fillStyle = INK_SOFT;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("field", 8, 5);
  const m = 16;
  const inner = s - 8;
  const scale = (inner - m) / ARENA;
  const ox = 4 + m * 0.2;
  const oy = 16;
  for (let i = 0; i < world.shapeN; i++) {
    const sh = world.shapes[i];
    if (!sh.alive) continue;
    ctx.fillStyle = sh.type === 4 ? "#3e4a58" : sh.type === 3 ? "#8d8472" : sh.type === 2 ? "#c4623c" : "#d8c08a";
    const rr = sh.type >= 3 ? 2.4 : 1.3;
    ctx.fillRect(ox + sh.x * scale, oy + sh.y * scale, rr, rr);
  }
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (!t.alive) continue;
    ctx.fillStyle = (PAINTS[t.paint] || PAINTS[0]).fill;
    ctx.beginPath();
    ctx.arc(ox + t.x * scale, oy + t.y * scale, t.isPlayer ? 3.3 : 2.3, 0, Math.PI * 2);
    ctx.fill();
    if (t.isPlayer) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  const hw = view.w / 2 / view.zoom;
  const hh = view.h / 2 / view.zoom;
  ctx.strokeStyle = "rgba(36,28,21,0.65)";
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + (view.camX - hw) * scale, oy + (view.camY - hh) * scale, hw * 2 * scale, hh * 2 * scale);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCross(ctx, x, y) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 11, y);
  ctx.lineTo(x - 4, y);
  ctx.moveTo(x + 4, y);
  ctx.lineTo(x + 11, y);
  ctx.moveTo(x, y - 11);
  ctx.lineTo(x, y - 4);
  ctx.moveTo(x, y + 4);
  ctx.lineTo(x, y + 11);
  ctx.stroke();
}

function safePad() {
  const rs = getComputedStyle(document.documentElement);
  const n = (name) => {
    const v = parseFloat(rs.getPropertyValue(name));
    return Number.isFinite(v) ? v : 0;
  };
  return { t: n("--safe-t"), r: n("--safe-r"), b: n("--safe-b"), l: n("--safe-l") };
}

function drawStick(ctx, stick, hintX, hintY, label) {
  ctx.save();
  const active = stick && stick.on;
  const x = active ? stick.ox : hintX;
  const y = active ? stick.oy : hintY;
  ctx.globalAlpha = active ? 0.9 : 0.38;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 46, 0.2, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + (active ? stick.dx : 0), y + (active ? stick.dy : 0), 16, 0, Math.PI * 2);
  ctx.fillStyle = "#f3e6cc";
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = active ? 0.8 : 0.4;
  ctx.fillStyle = INK;
  ctx.font = '700 12px "Fraunces TW", serif';
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + 64);
  ctx.restore();
}

function tickParticles(view, dt) {
  for (let i = 0; i < PARTS; i++) {
    const p = view.parts[i];
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.alive = 0;
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-dt * 2.2);
    p.vy *= Math.exp(-dt * 2.2);
    p.rot += p.vr * dt;
  }
}

function drawParticles(ctx, view) {
  for (let i = 0; i < PARTS; i++) {
    const p = view.parts[i];
    if (!p.alive) continue;
    if (!inView(view, p.x, p.y, 20)) continue;
    const a = Math.max(0, p.life / p.max);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = a;
    if (p.kind === 3) {
      ctx.fillStyle = INK;
      ctx.font = '700 13px "Fraunces TW", serif';
      ctx.textAlign = "center";
      ctx.fillText("+" + p.r, 0, 0);
    } else if (p.kind === 4) {
      ctx.fillStyle = BONE;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.rect(-p.r, -p.r * 0.35, p.r * 1.5, p.r * 0.7);
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 5) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-1, 0);
      ctx.lineTo(p.r * 0.55, 0);
      ctx.stroke();
      } else if (p.kind === 6) {
      ctx.fillStyle = "rgba(36, 28, 21, 0.82)";
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r, p.r * 0.7, 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 7) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-p.r, 0);
      ctx.quadraticCurveTo(0, -p.r, p.r * 0.8, -p.r * 0.2);
      ctx.stroke();
    } else if (p.kind === 8) {
      ctx.fillStyle = BONE;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-p.r * 0.45, -p.r * 0.45, p.r, p.r);
      ctx.fillRect(-p.r * 0.45, -p.r * 0.45, p.r, p.r);
    } else if (p.kind === 2) {
      const pal = [BONE, "#e4c78a", "#c4623c", "#8d8472", "#3e4a58"];
      ctx.fillStyle = pal[p.tint] || BONE;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-p.r, 0);
      ctx.lineTo(p.r * 0.4, -p.r * 0.6);
      ctx.lineTo(p.r, p.r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 9) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * (1.15 + p.tint * 0.25), p.r * 0.7, 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 10) {
      ctx.globalAlpha = Math.min(1, a * 1.8);
      ctx.fillStyle = "#6e3422";
      ctx.font = '700 16px "Fraunces TW", serif';
      ctx.textAlign = "center";
      ctx.fillText("-" + Math.round(p.r), 0, 0);
    } else if (p.kind === 0) {
      ctx.fillStyle = "rgba(70, 58, 44, 0.35)";
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * (2 - a), p.r * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = BONE;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function updateTrails(view, world) {
  const shells = world.shells;
  for (let i = 0; i < shells.length; i++) {
    const s = shells[i];
    const base = i * TRAIL;
    if (!s.alive) {
      view.wasShell[i] = 0;
      view.trailN[i] = 0;
      continue;
    }
    if (!view.wasShell[i]) {
      for (let k = 0; k < TRAIL; k++) {
        view.trailX[base + k] = s.x;
        view.trailY[base + k] = s.y;
      }
      view.trailN[i] = TRAIL;
      view.wasShell[i] = 1;
    } else {
      for (let k = TRAIL - 1; k > 0; k--) {
        view.trailX[base + k] = view.trailX[base + k - 1];
        view.trailY[base + k] = view.trailY[base + k - 1];
      }
      view.trailX[base] = s.x;
      view.trailY[base] = s.y;
    }
  }
}

function noteDeaths(view, world) {
  const n = world.tankN;
  if (!view.wasAlive || view.wasAlive.length < n) view.wasAlive = new Uint8Array(Math.max(16, n));
  for (let i = 0; i < n; i++) {
    const t = world.tanks[i];
    const alive = t.alive ? 1 : 0;
    if (view.wasAlive[i] && !alive) {
      const style = lookFor(view, t).scatter;
      if (style === "scraps") burst(view, 4, t.x, t.y, view.reduce ? 4 : 10, 90, 0.7, 6, 0);
      else if (style === "ticks") burst(view, 5, t.x, t.y, view.reduce ? 4 : 12, 70, 0.55, 8, 0);
      else if (style === "burst") burst(view, 6, t.x, t.y, view.reduce ? 3 : 8, 40, 0.65, 10, 0);
      else if (style === "feathers") burst(view, 7, t.x, t.y, view.reduce ? 4 : 9, 80, 0.7, 8, 0);
      else if (style === "squares") burst(view, 8, t.x, t.y, view.reduce ? 4 : 9, 85, 0.65, 6, 0);
      else burst(view, 2, t.x, t.y, view.reduce ? 4 : 9, 110, 0.6, 5, 1);
      if (t.isPlayer) view.shake = view.reduce ? 0 : 9;
    }
    if (!view.wasAlive[i] && alive && t.isPlayer) {
      if (!view.hpShow) view.hpShow = new Float32Array(16);
      view.hpShow[i] = 2.2;
    }
    view.wasAlive[i] = alive;
  }
}

function drawVignette(ctx, view, world) {
  const me = localTank(world);
  if (!me || !me.alive || !(me.maxHp > 0)) return;
  const frac = me.hp / me.maxHp;
  if (frac >= 0.35) return;
  const depth = (0.35 - frac) / 0.35;
  let alpha = 0.32 + depth * 0.58;
  if (!view.reduce && frac < 0.2) alpha *= 0.72 + 0.28 * Math.sin(world.time * 2.1);
  const ink = "24, 16, 12";
  const edge = Math.min(128, Math.round(Math.min(view.w, view.h) * (0.14 + depth * 0.12)));
  ctx.save();
  const bands = [
    [0, 0, view.w, edge, 0, 0, 0, edge],
    [0, view.h - edge, view.w, edge, 0, view.h - edge, 0, view.h],
    [0, 0, edge, view.h, 0, 0, edge, 0],
    [view.w - edge, 0, edge, view.h, view.w - edge, 0, view.w, 0],
  ];
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    const g = ctx.createLinearGradient(b[4], b[5], b[6], b[7]);
    const edgeAlpha = i === 1 ? alpha * 0.55 : alpha;
    const fromEdge = i === 0 || i === 2;
    g.addColorStop(fromEdge ? 0 : 1, "rgba(" + ink + "," + edgeAlpha + ")");
    g.addColorStop(fromEdge ? 1 : 0, "rgba(" + ink + ",0)");
    ctx.fillStyle = g;
    ctx.fillRect(b[0], b[1], b[2], b[3]);
  }
  ctx.restore();
}

export function drawWorld(ctx, view, world, dt) {
  view.frames++;
  view.fpsT += dt;
  if (view.fpsT >= 0.5) {
    view.fps = view.frames / view.fpsT;
    view.frames = 0;
    view.fpsT = 0;
  }
  view.shakeT += dt;
  roundCamera(view, world, dt);
  tickParticles(view, dt);
  for (let i = 0; i < view.tankFlash.length; i++) {
    if (view.tankFlash[i] > 0) view.tankFlash[i] = Math.max(0, view.tankFlash[i] - dt * 6);
  }
  if (view.playerFlash > 0) view.playerFlash = Math.max(0, view.playerFlash - dt);
  if (view.hpShow) {
    for (let i = 0; i < view.hpShow.length; i++) {
      if (view.hpShow[i] > 0) view.hpShow[i] = Math.max(0, view.hpShow[i] - dt);
    }
  }
  for (let i = 0; i < world.shapeN; i++) {
    if (view.shapeFlash[i] > 0) view.shapeFlash[i] = Math.max(0, view.shapeFlash[i] - dt * 3.2);
  }
  for (let i = 0; i < view.droneFlash.length; i++) {
    if (view.droneFlash[i] > 0) view.droneFlash[i] = Math.max(0, view.droneFlash[i] - dt * 6);
  }
  updateTrails(view, world);
  noteDeaths(view, world);

  const shakeX = view.reduce ? 0 : Math.sin(view.shakeT * 46) * view.shake;
  const shakeY = view.reduce ? 0 : Math.cos(view.shakeT * 37) * view.shake;
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.clearRect(0, 0, view.w, view.h);
  ctx.fillStyle = PAPER_DEEP;
  ctx.fillRect(0, 0, view.w, view.h);

  ctx.save();
  ctx.translate(view.w / 2 + shakeX, view.h / 2 + shakeY);
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-view.camX, -view.camY);

  drawArena(ctx, view, world);

  for (let i = 0; i < world.traps.length; i++) {
    const t = world.traps[i];
    if (!t.alive || !inView(view, t.x, t.y, t.r + 10)) continue;
    const alpha = 0.28 + 0.35 * clamp(t.life / t.maxLife, 0, 1);
    drawTrap(ctx, t.x, t.y, t.r, t.seed, alpha);
  }

  for (let i = 0; i < world.shapeN; i++) {
    const s = world.shapes[i];
    if (!s.alive || !inView(view, s.x, s.y, s.r + 8)) continue;
    drawShape(ctx, view, s);
  }

  const shellImg = getShell();
  ctx.lineCap = "round";
  for (let i = 0; i < world.shells.length; i++) {
    const s = world.shells[i];
    if (!s.alive || !inView(view, s.x, s.y, 30)) continue;
    const base = i * TRAIL;
    const owner = s.owner >= 0 ? world.tanks[s.owner] : null;
    const trail = owner ? lookFor(view, owner).trail : "";
    if (trail === "dotted" || trail === "blot" || trail === "seed") {
      for (let k = 0; k < TRAIL; k++) {
        const x = view.trailX[base + k];
        const y = view.trailY[base + k];
        ctx.beginPath();
        if (trail === "blot") {
          ctx.globalAlpha = 0.34;
          ctx.fillStyle = INK;
          ctx.ellipse(x, y, Math.max(2.2, s.r * 0.85), Math.max(1.4, s.r * 0.42), k, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        } else if (trail === "seed") {
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = INK;
          ctx.ellipse(x, y, 3.2, 1.6, k, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        } else {
          ctx.globalAlpha = 0.62;
          ctx.fillStyle = INK;
          ctx.arc(x, y, Math.max(1.15, s.r * 0.28), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    } else if (trail === "tick" || trail === "twin") {
      ctx.strokeStyle = INK;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = trail === "twin" ? 1.4 : 1.6;
      if (trail === "twin") {
        ctx.beginPath();
        ctx.moveTo(view.trailX[base + TRAIL - 1], view.trailY[base + TRAIL - 1] - 3);
        for (let k = TRAIL - 2; k >= 0; k--) ctx.lineTo(view.trailX[base + k], view.trailY[base + k] - 3);
        ctx.moveTo(view.trailX[base + TRAIL - 1], view.trailY[base + TRAIL - 1] + 3);
        for (let k = TRAIL - 2; k >= 0; k--) ctx.lineTo(view.trailX[base + k], view.trailY[base + k] + 3);
        ctx.stroke();
      } else {
        for (let k = 0; k < TRAIL; k++) {
          ctx.beginPath();
          ctx.moveTo(view.trailX[base + k], view.trailY[base + k] - 4);
          ctx.lineTo(view.trailX[base + k], view.trailY[base + k] + 4);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.beginPath();
      ctx.moveTo(view.trailX[base + TRAIL - 1], view.trailY[base + TRAIL - 1]);
      for (let k = TRAIL - 2; k >= 0; k--) ctx.lineTo(view.trailX[base + k], view.trailY[base + k]);
      ctx.strokeStyle = "rgba(36, 28, 21, 0.55)";
      ctx.lineWidth = Math.max(1.6, s.r * 0.7);
      if (trail === "dashed") ctx.setLineDash([5, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.atan2(s.vy, s.vx));
    const w = s.r * 4.2;
    ctx.drawImage(shellImg, -w * 0.72, -w * 0.22, w, w * 0.42);
    ctx.restore();
  }

  for (let i = 0; i < world.drones.length; i++) {
    const d = world.drones[i];
    if (!d.alive || !inView(view, d.x, d.y, 30)) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.fillStyle = "rgba(36,28,21,0.1)";
    ctx.beginPath();
    ctx.ellipse(2, 8, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    drawKite(ctx, d.angle, view.droneFlash[i]);
    ctx.restore();
  }

  const time = world.time;
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (!t.alive || !inView(view, t.x, t.y, 80)) continue;
    drawOneTank(ctx, view, t, time);
    ctx.globalAlpha = 1;
  }

  drawParticles(ctx, view);
  maskOutside(ctx, view);
  drawBorder(ctx);
  ctx.restore();

  drawVignette(ctx, view, world);
  drawMinimap(ctx, view, world);
  if (view.showCross && view.mx >= 0) drawCross(ctx, view.mx, view.my);
  if (view.sticks && view.sticks.on) {
    const portrait = view.h > view.w && view.w <= 720;
    const lift = portrait ? 78 : 86;
    const pad = safePad();
    drawStick(ctx, view.sticks.left, 72 + pad.l, view.h - lift - pad.b, "roll");
    drawStick(ctx, view.sticks.right, view.w - 72 - pad.r, view.h - lift - pad.b, "aim");
  }
  if (view.showFps) {
    ctx.fillStyle = INK;
    ctx.font = '600 12px "Atkinson TW", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(view.fps.toFixed(0) + " fps", 12, view.h - 12);
  }
}

export function drawTitlePlate(ctx, view, rect, time) {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = PAPER_DEEP;
  ctx.fillRect(0, 0, view.w, view.h);
  if (!view.pattern) view.pattern = ctx.createPattern(getPaper(), "repeat");
  ctx.fillStyle = view.pattern;
  ctx.fillRect(0, 0, view.w, view.h);
  const stain = getStains()[2];
  ctx.drawImage(stain, view.w * 0.08, view.h * 0.62);

  // A ruled margin down the left, like a field notebook.
  ctx.strokeStyle = "rgba(180, 70, 54, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(28, 0);
  ctx.lineTo(28 + edgeWob(40) * 0.15, view.h);
  ctx.stroke();
  ctx.strokeStyle = "rgba(36,28,21,0.12)";
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.lineTo(34, view.h);
  ctx.stroke();

  if (!rect || rect.width < 40) return;
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.46;
  ctx.save();
  ctx.translate(cx, cy);
  const bob = view.reduce ? 0 : Math.sin(time * 0.8) * 3;
  ctx.translate(0, bob);
  const sc = Math.min(rect.width, rect.height) / 280;
  ctx.scale(sc, sc);

  // A pebble and a cinder sitting beside the hull, as if someone arranged the still life.
  ctx.save();
  ctx.translate(-78, 46);
  ctx.rotate(-0.3);
  const peb = getShape(1, 1);
  ctx.drawImage(peb.canvas, -36, -36, 72, 72);
  ctx.restore();
  ctx.save();
  ctx.translate(86, 36);
  ctx.rotate(0.4);
  const cin = getShape(2, 2);
  ctx.drawImage(cin.canvas, -40, -40, 80, 80);
  ctx.restore();

  ctx.rotate(-0.15);
  const paint = PAINTS[0];
  const box = hullBox("std");
  const mine = unpackLook(view.mine | 0);
  ctx.scale(1.15, 1.15);
  drawTreads(ctx, box.rx, box.ry, time * 18);
  if (mine.decal === "notches") drawTreadNotches(ctx, box.rx, box.ry);
  const hull = getHull("scuff", 0, 1, mine.hull);
  ctx.drawImage(hull.canvas, -hull.lw / 2, -hull.lh / 2, hull.lw, hull.lh);
  ctx.rotate(view.reduce ? 0.2 : Math.sin(time * 0.6) * 0.35);
  drawTurret(ctx, paint, 2, 0);
  const showBarrel = CLASSES.scuff.barrels[0];
  const showKick = view.reduce ? 0 : Math.max(0, Math.sin(time * 2.2));
  drawBarrel(ctx, showBarrel, showKick);
  if (mine.decal && mine.decal !== "notches") drawDecal(ctx, mine.decal, showBarrel, showKick);
  if (view.myPerk) {
    const gun = unpackPerk(view.myPerk).turret;
    if (gun) drawTurretMark(ctx, gun, showBarrel);
  }
  ctx.restore();

  ctx.fillStyle = INK_SOFT;
  ctx.font = '600 13px "Atkinson TW", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("fig. I  —  the Scuff, from above", cx, rect.bottom - 18);
}
