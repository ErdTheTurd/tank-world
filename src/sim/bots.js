/**
 * Bot brains. They read the world and write intent fields on their tank.
 * The world applies movement, firing, stat spends, and class picks.
 */

import { CLASSES, preferRange, fireRange, fireTolerance } from "./classes.js";
import { ARENA, MID, STAT_CAP } from "./constants.js";
import { angDiff } from "./math.js";

const PREF = {
  grazer: ["longline", "needler", "lancer", "pitfall", "quagmire"],
  poacher: ["brace", "triad", "cadence", "longline", "needler"],
  bully: ["brace", "scatterkettle", "hailspit", "hulker"],
  skittish: ["longline", "kite", "rookery", "needler", "lancer"],
  bruiser: ["hulker", "ramhorn", "ironhide", "pitfall", "quagmire"],
};

const WEIGHTS = {
  scuff: [2, 1, 1, 1, 2, 1, 2, 2],
  brace: [2, 1, 1, 2, 3, 1, 4, 3],
  longline: [2, 1, 0, 4, 4, 3, 1, 1],
  hulker: [4, 3, 4, 0, 1, 1, 1, 1],
  triad: [2, 1, 1, 2, 3, 1, 4, 2],
  scatterkettle: [2, 1, 1, 1, 3, 2, 3, 2],
  needler: [2, 1, 0, 3, 3, 5, 1, 1],
  kite: [3, 2, 0, 1, 2, 1, 2, 3],
  ramhorn: [4, 2, 5, 0, 0, 0, 0, 3],
  pitfall: [3, 2, 2, 1, 2, 1, 2, 1],
  cadence: [2, 1, 1, 2, 3, 1, 5, 2],
  hailspit: [2, 1, 1, 2, 4, 2, 3, 1],
  lancer: [2, 1, 0, 4, 4, 5, 1, 1],
  rookery: [3, 2, 0, 1, 2, 1, 2, 3],
  ironhide: [5, 4, 5, 0, 0, 0, 0, 2],
  quagmire: [3, 3, 2, 1, 2, 1, 2, 1],
};

export function preferredClass(tank) {
  const opts = CLASSES[tank.classId].next;
  if (!opts || !opts.length) return "";
  const prefs = PREF[tank.persona] || PREF.grazer;
  if ((tank.seed + tank.level * 3) % 4 === 0) {
    return opts[(tank.seed + tank.classTier) % opts.length];
  }
  for (let i = 0; i < prefs.length; i++) {
    if (opts.indexOf(prefs[i]) >= 0) return prefs[i];
  }
  return opts[0];
}

function bestStat(tank) {
  const w = WEIGHTS[tank.classId] || WEIGHTS.scuff;
  let best = -1;
  let score = -1;
  for (let i = 0; i < 8; i++) {
    if (tank.stat[i] >= STAT_CAP) continue;
    let s = w[i];
    if (tank.persona === "bruiser" && i === 2) s += 2;
    if (tank.persona === "skittish" && (i === 0 || i === 7)) s += 1.6;
    if (tank.persona === "poacher" && (i === 4 || i === 6)) s += 1.2;
    if (tank.persona === "grazer" && (i === 5 || i === 3)) s += 1;
    if (s > score) {
      score = s;
      best = i;
    }
  }
  return best;
}

function resolveTarget(world, tank) {
  if (tank.targetKind === "tank") {
    const t = world.tanks[tank.target];
    if (!t || !t.alive || t.gen !== tank.targetGen) return null;
    return t;
  }
  if (tank.targetKind === "shape") {
    const s = world.shapes[tank.target];
    if (!s || !s.alive || s.gen !== tank.targetGen) return null;
    return s;
  }
  return null;
}

function hostile(world, a, b) {
  if (!b.alive || a.index === b.index) return false;
  if (world.mode === "teams" && a.team === b.team) return false;
  return true;
}

function spared(world, hunter, prey) {
  if (hunter.roused === prey.index) return false;
  if (world.time < 30 && prey.level < 5) return true;
  if (world.time < 60 && !prey.isBot && prey.level < 8) return true;
  return false;
}

function rethink(world, tank) {
  let threat = null;
  let threatD = 560 * 560;
  let prey = null;
  let preyScore = 1e9;

  const tanks = world.tanks;
  for (let i = 0; i < world.tankN; i++) {
    const o = tanks[i];
    if (!hostile(world, tank, o)) continue;
    const dx = o.x - tank.x;
    const dy = o.y - tank.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < threatD && !spared(world, tank, o) && (o.level >= tank.level - 2 || o.hp > tank.hp * 0.85)) {
      threat = o;
      threatD = d2;
    }
    if (d2 > 900 * 900) continue;
    if (o.invuln > 0 && !o.isBot) continue;
    if (spared(world, tank, o)) continue;
    if (world.time < 60 && tank.roused === o.index && d2 > 480 * 480) continue;
    // The first minute is for farming. After that, press a driver you can see.
    if (!o.isBot) {
      const late = world.time >= 60;
      const bullyNow = tank.persona === "bully" && ((tank.seed + (world.time | 0)) % 23 === 0);
      const reach = late ? 780 * 780 : 420 * 420;
      if (d2 > reach && !bullyNow) continue;
      if (!late && tank.level > o.level + 1 && d2 > 190 * 190 && !bullyNow) continue;
    }
    const d = Math.sqrt(d2);
    const late = world.time >= 60;
    const canHunt = late && !o.isBot
      ? d < 780
      : tank.persona === "bully"
        ? o.level <= tank.level + 2 || o.hp < o.maxHp * 0.6
        : tank.persona === "poacher"
          ? o.level <= tank.level + 5
          : tank.persona === "bruiser"
            ? d < 460
            : o.hp < o.maxHp * 0.42 && d < 400;
    if (!canHunt) continue;
    const interest = d + o.hp * 0.35 + Math.max(0, o.level - tank.level) * 28;
    if (interest < preyScore) {
      prey = o;
      preyScore = interest;
    }
  }

  if (tank.hp < tank.maxHp * tank.fleeAt && threat) {
    tank.mode = "flee";
    tank.targetKind = "tank";
    tank.target = threat.index;
    tank.targetGen = threat.gen;
    return;
  }

  const hungry =
    tank.persona === "poacher" ||
    tank.persona === "bully" ||
    tank.persona === "bruiser";
  const farming = world.time < 60 && tank.roused !== (prey && prey.index);
  if (prey && farming && prey.hp > prey.maxHp * 0.35) prey = null;
  if (prey && (hungry || prey.hp < prey.maxHp * 0.4 || tank.roused === prey.index)) {
    tank.mode = "hunt";
    tank.targetKind = "tank";
    tank.target = prey.index;
    tank.targetGen = prey.gen;
    return;
  }

  const shape = pickShape(world, tank);
  if (shape) {
    tank.mode = "farm";
    tank.targetKind = "shape";
    tank.target = shape.index;
    tank.targetGen = shape.gen;
    return;
  }

  tank.mode = "wander";
  tank.targetKind = "";
}

function pickShape(world, tank) {
  let best = null;
  let bestScore = 1e9;
  const shapes = world.shapes;
  for (let i = 0; i < world.shapeN; i++) {
    const s = shapes[i];
    if (!s.alive) continue;
    if (s.type === 4 && tank.level < 16) continue;
    if (s.type === 3 && tank.level < 5) continue;
    const dx = s.x - tank.x;
    const dy = s.y - tank.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > 1200 * 1200) continue;
    let score = Math.sqrt(d2) + s.type * 18;
    if (s.type === 1) score -= 30;
    // Don't walk into a stronger tank already chewing this stone.
    const tanks = world.tanks;
    for (let t = 0; t < world.tankN; t++) {
      const o = tanks[t];
      if (!o.alive || o.index === tank.index) continue;
      if (world.mode === "teams" && o.team === tank.team) continue;
      const ox = o.x - s.x;
      const oy = o.y - s.y;
      if (ox * ox + oy * oy < 160 * 160 && o.level > tank.level + 1) score += 420;
      if (world.time < 60 && !o.isBot && o.level < 8 && ox * ox + oy * oy < 280 * 280) score += 760;
    }
    if (score < bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

export function controlBot(world, tank, dt) {
  if (tank.scripted) return;

  tank.think -= dt;
  if (tank.think <= 0) {
    tank.think = (world.time >= 60 ? 0.12 : 0.2) + (tank.seed % 5) * 0.03;
    rethink(world, tank);
  }

  if (tank.choosing) {
    tank.chooseIn -= dt;
    if (tank.chooseIn <= 0) tank.desiredClass = preferredClass(tank);
  }

  if (tank.points > 0 && tank.desiredStat < 0) tank.desiredStat = bestStat(tank);

  tank.strafeT -= dt;
  if (tank.strafeT <= 0) {
    tank.strafeT = 0.9 + world.rand() * 1.1;
    tank.strafe = tank.strafe > 0 ? -1 : 1;
  }
  tank.noiseT -= dt;
  if (tank.noiseT <= 0) {
    tank.noiseT = 0.16 + world.rand() * 0.12;
    tank.noise = (world.rand() - 0.5) * tank.aimJitter * (world.time >= 60 ? 0.08 : 1);
  }
  if (tank.mode === "wander") {
    tank.wanderT -= dt;
    if (tank.wanderT <= 0) {
      tank.wanderT = 1.4 + world.rand() * 1.6;
      const ang = world.rand() * Math.PI * 2;
      const dist = 280 + world.rand() * 500;
      tank.wanderX = tank.x + Math.cos(ang) * dist;
      tank.wanderY = tank.y + Math.sin(ang) * dist;
    }
  }

  const target = resolveTarget(world, tank);
  let sx = 0;
  let sy = 0;
  let ax = 0;
  let ay = 0;
  let haveAim = false;

  if (target && tank.mode === "flee") {
    sx = tank.x - target.x;
    sy = tank.y - target.y;
    if (world.mode === "teams") {
      const homeX = tank.team === 0 ? MID * 0.35 : MID * 1.65;
      sx += (homeX - tank.x) * 0.35;
      sy += (MID - tank.y) * 0.15;
    }
    ax = target.x + target.vx * 0.25 - tank.x;
    ay = target.y + target.vy * 0.25 - tank.y;
    haveAim = true;
  } else if (target) {
    const dx = target.x - tank.x;
    const dy = target.y - tank.y;
    const dist = Math.hypot(dx, dy) || 1;
    const pref = preferRange(tank.classId);
    if (dist > pref * 1.18) {
      sx = dx;
      sy = dy;
    } else if (dist < pref * 0.7) {
      sx = -dx;
      sy = -dy;
    } else {
      sx = -dy * tank.strafe;
      sy = dx * tank.strafe;
      const fix = (pref - dist) / pref;
      sx += dx * fix * 0.65;
      sy += dy * fix * 0.65;
    }
    const lead = dist / (tank.shellSpeed || 500);
    const vx = target.vx || 0;
    const vy = target.vy || 0;
    const leadScale = world.time >= 60 && !target.isBot ? 1.05 : 0.82;
    ax = target.x + vx * lead * leadScale - tank.x;
    ay = target.y + vy * lead * leadScale - tank.y;
    haveAim = true;
  } else {
    sx = tank.wanderX - tank.x;
    sy = tank.wanderY - tank.y;
    ax = sx;
    ay = sy;
    haveAim = sx * sx + sy * sy > 40;
  }

  // Give each other room.
  const tanks = world.tanks;
  for (let i = 0; i < world.tankN; i++) {
    const o = tanks[i];
    if (!o.alive || o.index === tank.index) continue;
    const dx = tank.x - o.x;
    const dy = tank.y - o.y;
    const d2 = dx * dx + dy * dy;
    const reach = (tank.r + o.r + 26) * (tank.r + o.r + 26);
    if (d2 > 0 && d2 < reach) {
      const d = Math.sqrt(d2);
      const push = (1 - d / Math.sqrt(reach)) * 180;
      sx += (dx / d) * push;
      sy += (dy / d) * push;
    }
  }

  if (world.time < 60) {
    for (let i = 0; i < world.tankN; i++) {
      const o = tanks[i];
      if (!o.alive || o.isBot || !spared(world, tank, o)) continue;
      const dx = tank.x - o.x;
      const dy = tank.y - o.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 460 * 460 || d2 < 1) continue;
      const d = Math.sqrt(d2);
      const push = (1 - d / 460) * 240;
      sx += (dx / d) * push;
      sy += (dy / d) * push;
    }
  }

  if (tank.x < 240) sx += (240 - tank.x) * 0.9;
  if (tank.y < 240) sy += (240 - tank.y) * 0.9;
  if (tank.x > ARENA - 240) sx -= (tank.x - (ARENA - 240)) * 0.9;
  if (tank.y > ARENA - 240) sy -= (tank.y - (ARENA - 240)) * 0.9;

  const m = Math.hypot(sx, sy);
  if (m > 0.001) {
    tank.inX = sx / m;
    tank.inY = sy / m;
  } else {
    tank.inX = 0;
    tank.inY = 0;
  }

  if (haveAim) {
    const am = Math.hypot(ax, ay) || 1;
    const nx = ax / am;
    const ny = ay / am;
    const jx = -ny * tank.noise;
    const jy = nx * tank.noise;
    tank.aimX = tank.x + ax + jx * 80;
    tank.aimY = tank.y + ay + jy * 80;
  } else {
    tank.aimX = tank.x + Math.cos(tank.turret) * 200;
    tank.aimY = tank.y + Math.sin(tank.turret) * 200;
  }

  tank.wantFire = false;
  if (tank.holdFire > 0) tank.holdFire -= dt;
  if (target && haveAim && tank.holdFire <= 0) {
    const dist = Math.hypot(target.x - tank.x, target.y - tank.y);
    const want = Math.atan2(tank.aimY - tank.y, tank.aimX - tank.x);
    const aligned = Math.abs(angDiff(tank.turret, want)) < fireTolerance(tank.classId);
    const range = fireRange(tank.classId);
    if (aligned && dist < range) tank.wantFire = true;
    if (tank.mode === "flee" && dist > 520) tank.wantFire = false;
  }
}
