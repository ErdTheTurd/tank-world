/**
 * Tank World simulation.
 * No DOM, no audio, no rendering. Input arrives as a command object.
 * Fixed tick, seeded RNG, and snapshot.js so a later host can run this
 * (including bots) and broadcast state. No networking lives here.
 */

import { CLASSES } from "./classes.js";
import {
  ARENA,
  BASE,
  BOT_COUNT,
  BOT_NAMES,
  CELL,
  EV_CLASS,
  EV_DIE,
  EV_HURT,
  EV_LEVEL,
  EV_POP,
  EV_SHATTER,
  EV_SHOT,
  EV_XP,
  MAX_LEVEL,
  SHAPE_DEFS,
  STAT_CAP,
  xpToNext,
} from "./constants.js";
import { createGrid, gridClear, gridInsert, gridVisit } from "./grid.js";
import { clamp, makeRand, turnToward } from "./math.js";
import { controlBot, preferredClass } from "./bots.js";
import { unpackPerk } from "../shop/perks.js";

const MAX_TANKS = BOT_COUNT + 1;
const MAX_SHAPES = 260;
const MAX_SHELLS = 380;
const MAX_DRONES = 32;
const MAX_TRAPS = 80;
const MAX_EVENTS = 240;

const START_LEVELS = [1, 1, 2, 2, 3, 3, 4, 5, 6, 7, 4, 8];
const PERSONAS = [
  "grazer",
  "poacher",
  "bully",
  "skittish",
  "bruiser",
  "grazer",
  "poacher",
  "bully",
  "skittish",
  "bruiser",
  "poacher",
  "grazer",
];
const FLEE_AT = { grazer: 0.4, poacher: 0.34, bully: 0.28, skittish: 0.55, bruiser: 0.18 };
const JITTER = { grazer: 0.11, poacher: 0.07, bully: 0.09, skittish: 0.15, bruiser: 0.12 };

export function blankCmd() {
  return {
    moveX: 0,
    moveY: 0,
    aimX: ARENA / 2 + 100,
    aimY: ARENA / 2,
    fire: false,
    upgrade: -1,
    classKey: -1,
    respawn: false,
  };
}

function makeTank(index) {
  return {
    index,
    alive: false,
    isPlayer: index === 0,
    isBot: index !== 0,
    sessionId: "",
    scripted: false,
    team: 0,
    name: "",
    persona: "grazer",
    seed: 1,
    gen: 1,
    paint: 0,
    x: ARENA / 2,
    y: ARENA / 2,
    vx: 0,
    vy: 0,
    body: 0,
    turret: 0,
    track: 0,
    hp: BASE.hp,
    maxHp: BASE.hp,
    regen: BASE.regen,
    ram: BASE.ram,
    shellSpeed: BASE.shellSpeed,
    shellDmg: BASE.shellDmg,
    pierce: 1,
    reload: BASE.reload,
    move: BASE.move,
    r: 26,
    turn: BASE.turn,
    stat: new Float64Array(8),
    points: 0,
    level: 1,
    xp: 0,
    xpNext: xpToNext(1),
    score: 0,
    kills: 0,
    classId: "scuff",
    classTier: 0,
    choosing: 0,
    cd: new Float64Array(8),
    recoil: 0,
    trapCd: 0.6,
    slow: 1,
    inX: 0,
    inY: 0,
    aimX: ARENA / 2,
    aimY: ARENA / 2,
    wantFire: false,
    desiredStat: -1,
    desiredClass: "",
    mode: "wander",
    targetKind: "",
    target: -1,
    targetGen: 0,
    think: 0,
    wanderX: ARENA / 2,
    wanderY: ARENA / 2,
    wanderT: 0,
    strafe: 1,
    strafeT: 1,
    noise: 0,
    noiseT: 0,
    aimJitter: 0.1,
    fleeAt: 0.35,
    invuln: 0,
    regenHold: 0,
    holdFire: 0,
    roused: -1,
    clips: 0,
    chooseIn: 0,
    deadTimer: 0,
  };
}

function makeShape(index) {
  return {
    index,
    alive: false,
    type: 1,
    x: 0,
    y: 0,
    r: 20,
    hp: 1,
    maxHp: 1,
    seed: 1,
    variant: 0,
    gen: 1,
    respawn: 0,
  };
}

function makeShell() {
  return {
    alive: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    r: 5,
    dmg: 1,
    hp: 1,
    owner: -1,
    team: 0,
    life: 0,
    stuckKind: 0,
    stuckId: -1,
    stuckGen: 0,
  };
}

function makeDrone() {
  return {
    used: false,
    alive: false,
    owner: -1,
    team: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    hp: 1,
    maxHp: 1,
    r: 14,
    cd: 0.4,
    respawn: 0,
    phase: 0,
    orbit: 100,
    range: 360,
    dmg: 0.4,
    reload: 0.8,
    t: 0,
    gen: 1,
  };
}

function makeTrap() {
  return {
    alive: false,
    x: 0,
    y: 0,
    r: 30,
    dps: 20,
    slow: 0.6,
    life: 5,
    maxLife: 5,
    owner: -1,
    team: 0,
    seed: 1,
  };
}

function makeEvent() {
  return { type: 0, x: 0, y: 0, a: 0, b: 0, nx: 0, ny: 0 };
}

function pushEvent(world, type, x, y, a, b, nx, ny) {
  if (world.evN >= MAX_EVENTS) return;
  const e = world.events[world.evN++];
  e.type = type;
  e.x = x;
  e.y = y;
  e.a = a;
  e.b = b;
  e.nx = nx || 0;
  e.ny = ny || 0;
}

export function createWorld(opts) {
  const options = opts || {};
  const seed = options.seed >>> 0 || 1;
  const world = {
    mode: options.mode === "teams" ? "teams" : "ffa",
    rand: makeRand(seed),
    time: 0,
    playerDead: false,
    killerName: "",
    killerKind: "",
    deathScore: 0,
    deathLevel: 1,
    deathClass: "scuff",
    deathTime: 0,
    deathKills: 0,
    deathReady: false,
    teamScore: [0, 0],
    online: false,
    localSid: "",
    inbox: null,
    tankN: MAX_TANKS,
    shapeN: 0,
    tanks: [],
    shapes: [],
    shells: [],
    drones: [],
    traps: [],
    events: [],
    evN: 0,
    grid: createGrid(ARENA, CELL, MAX_SHAPES + 8),
    spotX: 0,
    spotY: 0,
  };
  for (let i = 0; i < MAX_EVENTS; i++) world.events.push(makeEvent());
  for (let i = 0; i < MAX_TANKS; i++) world.tanks.push(makeTank(i));
  for (let i = 0; i < MAX_SHAPES; i++) world.shapes.push(makeShape(i));
  for (let i = 0; i < MAX_SHELLS; i++) world.shells.push(makeShell());
  for (let i = 0; i < MAX_DRONES; i++) world.drones.push(makeDrone());
  for (let i = 0; i < MAX_TRAPS; i++) world.traps.push(makeTrap());

  let n = 0;
  for (let type = 1; type <= 4; type++) {
    const count = SHAPE_DEFS[type].count;
    for (let k = 0; k < count; k++) {
      const s = world.shapes[n++];
      s.type = type;
      s.r = SHAPE_DEFS[type].r;
      placeShape(world, s, true);
    }
  }
  world.shapeN = n;

  const player = world.tanks[0];
  bootTank(world, player, {
    name: options.name || "Wanderer",
    level: 1,
    team: 0,
    paint: options.mode === "teams" ? 6 : 0,
    persona: "grazer",
    auto: false,
    player: true,
  });
  findQuietSpot(world, world.mode === "teams" ? 80 : 90, 0);
  player.x = world.spotX;
  player.y = world.spotY;
  player.aimX = player.x + 180;
  player.aimY = player.y;
  player.alive = true;
  player.invuln = 9.5;
  player.roused = -1;
  world.online = !!options.online;
  world.localSid = options.sessionId || "";
  if (world.online) {
    player.sessionId = world.localSid;
    player.isBot = false;
    player.isPlayer = true;
  }

  for (let i = 0; i < BOT_COUNT; i++) {
    const bot = world.tanks[i + 1];
    const team = world.mode === "teams" ? (i % 2 === 0 ? 1 : 0) : i + 1;
    bootTank(world, bot, {
      name: BOT_NAMES[i % BOT_NAMES.length],
      level: START_LEVELS[i],
      team,
      paint: world.mode === "teams" ? (team === 0 ? 6 : 7) : (i % 5) + 1,
      persona: PERSONAS[i],
      auto: true,
      player: false,
    });
    const far = world.mode === "teams" ? (team === player.team ? 340 : 980) : 1480;
    if (!findQuietSpot(world, far, team)) {
      if (world.mode === "teams") findHalfSpot(world, team, 140);
      else findSpot(world, 160);
    }
    bot.x = world.spotX;
    bot.y = world.spotY;
    separateFromPlayer(world, bot, far);
    bot.holdFire = 2.4;
    bot.roused = -1;
    bot.wanderX = bot.x;
    bot.wanderY = bot.y;
    bot.turret = world.rand() * Math.PI * 2;
    bot.body = bot.turret;
    bot.alive = true;
    bot.think = world.rand() * 0.4;
  }
  if (world.online) markBots(world);
  return world;
}

function bootTank(world, tank, spec) {
  tank.isPlayer = !!spec.player;
  tank.isBot = !spec.player;
  tank.name = spec.name;
  tank.team = spec.team;
  tank.paint = spec.paint;
  tank.persona = spec.persona;
  tank.seed = ((tank.index * 97 + (world.rand() * 10000)) | 0) + 3;
  tank.fleeAt = FLEE_AT[spec.persona] || 0.35;
  tank.aimJitter = JITTER[spec.persona] || 0.1;
  tank.gen += 1;
  tank.score = 0;
  tank.kills = 0;
  tank.vx = 0;
  tank.vy = 0;
  tank.recoil = 0;
  tank.level = 1;
  tank.xp = 0;
  tank.points = 0;
  tank.classId = "scuff";
  tank.classTier = 0;
  tank.choosing = 0;
  tank.desiredClass = "";
  tank.desiredStat = -1;
  tank.stat.fill(0);
  tank.scripted = false;
  tank.deadTimer = 0;
  tank.holdFire = spec.auto ? 2.4 : 0;
  tank.roused = -1;
  tank.clips = 0;
  tank.mode = "wander";
  tank.targetKind = "";
  if (spec.auto && spec.level > 1) {
    tank.level = spec.level;
    tank.points = spec.level - 1;
    tank.xpNext = xpToNext(tank.level);
    recompute(tank);
    let guard = 0;
    while (guard++ < 4) {
      considerChoice(tank);
      if (!tank.choosing) break;
      tryChoose(world, tank, preferredClass(tank));
    }
    guard = 0;
    while (tank.points > 0 && guard++ < MAX_LEVEL) {
      const s = preferredStatIndex(tank);
      if (s < 0) break;
      spendStat(tank, s);
    }
  } else {
    tank.level = spec.level || 1;
    tank.points = Math.max(0, tank.level - 1);
    tank.xpNext = xpToNext(tank.level);
  }
  recompute(tank);
  tank.hp = tank.maxHp;
  resetCds(tank);
  tank.alive = false;
}

function preferredStatIndex(tank) {
  // Local mirror of the bot weighting, used when booting so world
  // doesn't need a second pass through controlBot.
  const bias = [2, 1, 1, 1, 2, 1, 2, 2];
  if (tank.persona === "bruiser") bias[2] += 3;
  if (tank.persona === "skittish") {
    bias[0] += 2;
    bias[7] += 2;
  }
  if (tank.persona === "poacher") {
    bias[4] += 2;
    bias[6] += 2;
  }
  const id = tank.classId;
  if (id === "longline" || id === "needler" || id === "lancer") {
    bias[3] += 3;
    bias[4] += 3;
    bias[5] += 3;
  } else if (id === "ramhorn" || id === "ironhide" || id === "hulker") {
    bias[0] += 3;
    bias[2] += 3;
    bias[1] += 2;
  } else if (id === "brace" || id === "triad" || id === "cadence") {
    bias[6] += 3;
    bias[4] += 2;
  }
  let best = -1;
  let score = -1;
  for (let i = 0; i < 8; i++) {
    if (tank.stat[i] >= STAT_CAP) continue;
    if (bias[i] > score) {
      score = bias[i];
      best = i;
    }
  }
  return best;
}

function recompute(tank) {
  const m = CLASSES[tank.classId].mods;
  const s = tank.stat;
  const p = tank.perk || {};
  const prev = tank.maxHp;
  const gun = p.turret === "quill" ? 1.12 : 1;
  const stamp = p.turret === "stamp" ? 1.12 : 1;
  tank.maxHp = BASE.hp * m.hp * (1 + s[0] * 0.2) * (1 + (p.hp || 0));
  tank.regen = BASE.regen * m.regen * (1 + s[1] * 0.32) * (1 + (p.regen || 0));
  tank.ram = BASE.ram * m.ram * (1 + s[2] * 0.26);
  tank.shellSpeed = BASE.shellSpeed * m.speed * (1 + s[3] * 0.1) * gun;
  tank.shellDmg = BASE.shellDmg * m.dmg * (1 + s[4] * 0.19) * stamp * (1 + (p.dmg || 0));
  tank.pierce = BASE.pierce * m.pierce * (1 + s[5] * 0.24);
  tank.reload = (BASE.reload * m.reload) / (1 + s[6] * 0.14) / (1 + (p.reload || 0));
  tank.move = BASE.move * m.move * (1 + s[7] * 0.07) * (1 + (p.move || 0));
  tank.r = m.radius;
  tank.turn = BASE.turn * m.turn;
  if (tank.hp > tank.maxHp) tank.hp = tank.maxHp;
  return tank.maxHp - prev;
}

function raiseStart(tank) {
  const start = tank.perk ? tank.perk.startLevel : 0;
  if (!start || start <= tank.level) return;
  const gain = start - tank.level;
  tank.level = start;
  tank.points += gain;
  tank.xp = 0;
  tank.xpNext = xpToNext(start);
  recompute(tank);
  tank.hp = tank.maxHp;
}

function armFresh(tank) {
  const p = tank.perk;
  if (!p || tank.perkSpent) return;
  tank.perkSpent = 1;
  if (p.bubble) tank.shieldHits = 1;
  if (p.study) tank.studyLeft = 60;
  if (p.spare) tank.spareLives = 1;
  if (p.magnet) tank.magnet = 1;
}

export function notePerk(world, sessionId, code) {
  const unpacked = unpackPerk(code);
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (t.isBot) continue;
    const mine = sessionId ? t.sessionId === sessionId : t.isPlayer && !t.sessionId;
    if (!mine) continue;
    t.perkCode = code | 0;
    t.perk = unpacked;
    armFresh(t);
    raiseStart(t);
    recompute(t);
    if (t.alive && t.hp > t.maxHp) t.hp = t.maxHp;
  }
}

function spendStat(tank, i) {
  if (i < 0 || i > 7) return;
  if (tank.points <= 0) return;
  if (tank.stat[i] >= STAT_CAP) return;
  const before = tank.maxHp;
  tank.stat[i] += 1;
  tank.points -= 1;
  recompute(tank);
  if (tank.maxHp > before) tank.hp += tank.maxHp - before;
}

function resetCds(tank) {
  const barrels = CLASSES[tank.classId].barrels;
  for (let i = 0; i < 8; i++) {
    const b = barrels[i];
    tank.cd[i] = b ? tank.reload * b.reload * b.stagger : 0;
  }
  tank.trapCd = 0.35;
}

function considerChoice(tank) {
  if (tank.choosing) return;
  const want = tank.level >= 30 ? 3 : tank.level >= 20 ? 2 : tank.level >= 10 ? 1 : 0;
  if (want <= tank.classTier) return;
  const next = CLASSES[tank.classId].next;
  if (!next || !next.length) return;
  if (CLASSES[next[0]].tier !== tank.classTier + 1) return;
  tank.choosing = 1;
  tank.chooseIn = tank.isPlayer ? 999 : 0.9 + (tank.seed % 6) * 0.18;
}

function tryChoose(world, tank, id) {
  if (!tank.choosing || !id) return;
  const next = CLASSES[tank.classId].next;
  if (!next || next.indexOf(id) < 0) return;
  tank.classId = id;
  tank.classTier = CLASSES[id].tier;
  tank.choosing = 0;
  const before = tank.maxHp;
  recompute(tank);
  tank.hp = Math.min(tank.maxHp, tank.hp + Math.max(0, tank.maxHp - before) + tank.maxHp * 0.18);
  resetCds(tank);
  rebuildDrones(world, tank);
  pushEvent(world, EV_CLASS, tank.x, tank.y, tank.index, tank.classTier);
  considerChoice(tank);
}

function scaledXp(tank, amount) {
  let n = amount;
  if (tank.perk && tank.perk.xp) n *= 1 + tank.perk.xp;
  if (tank.studyLeft > 0) n *= 2;
  return n;
}

function grantXp(world, tank, amount) {
  if (!tank.alive || amount <= 0) return;
  if (tank.level >= MAX_LEVEL) return;
  tank.xp += amount;
  let gained = 0;
  while (tank.level < MAX_LEVEL && tank.xp >= tank.xpNext) {
    tank.xp -= tank.xpNext;
    tank.level += 1;
    tank.points += 1;
    tank.xpNext = xpToNext(tank.level);
    gained += 1;
  }
  if (gained) {
    tank.hp = Math.min(tank.maxHp, tank.hp + tank.maxHp * 0.07 * gained);
    pushEvent(world, EV_LEVEL, tank.x, tank.y, tank.index, tank.level);
    considerChoice(tank);
  }
  if (tank.level >= MAX_LEVEL) tank.xp = 0;
}

function credit(world, killer, xp, x, y, killedTank) {
  if (killer < 0) return;
  const t = world.tanks[killer];
  if (!t || !t.alive) return;
  t.score += xp;
  if (world.mode === "teams") world.teamScore[t.team] += xp;
  if (killedTank) t.kills += 1;
  pushEvent(world, EV_XP, x, y, t.index, xp);
  const gain = t.isBot ? Math.max(1, Math.round(xp * 0.36)) : Math.max(1, Math.round(scaledXp(t, xp)));
  grantXp(world, t, gain);
}

function spotOk(world, x, y, clearance) {
  const c2 = clearance * clearance;
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (!t.alive) continue;
    const dx = t.x - x;
    const dy = t.y - y;
    const need = clearance + t.r;
    if (dx * dx + dy * dy < need * need) return false;
  }
  for (let i = 0; i < world.shapeN; i++) {
    const s = world.shapes[i];
    if (!s.alive) continue;
    const dx = s.x - x;
    const dy = s.y - y;
    const touch = s.r + 28;
    if (dx * dx + dy * dy < touch * touch) return false;
  }
  return true;
}

function findQuietSpot(world, minDist, team) {
  const mid = ARENA / 2;
  for (let i = 0; i < 48; i++) {
    let x;
    const y = 220 + world.rand() * (ARENA - 440);
    if (world.mode === "teams") {
      x = team === 0 ? 180 + world.rand() * (mid - 380) : mid + 200 + world.rand() * (mid - 380);
    } else {
      x = 180 + world.rand() * (ARENA - 360);
    }
    if (spotOk(world, x, y, minDist)) {
      world.spotX = x;
      world.spotY = y;
      return true;
    }
  }
  return false;
}

function findHalfSpot(world, team, clearance) {
  const mid = ARENA / 2;
  for (let i = 0; i < 28; i++) {
    const x = team === 0 ? 200 + world.rand() * (mid - 420) : mid + 220 + world.rand() * (mid - 420);
    const y = 200 + world.rand() * (ARENA - 400);
    if (spotOk(world, x, y, clearance)) {
      world.spotX = x;
      world.spotY = y;
      return;
    }
  }
  world.spotX = team === 0 ? mid * 0.42 : mid * 1.58;
  world.spotY = ARENA / 2;
}

function separateFromPlayer(world, tank, minDist) {
  const p = world.tanks[0];
  let bestX = tank.x;
  let bestY = tank.y;
  let bestD = Math.hypot(tank.x - p.x, tank.y - p.y);
  if (bestD >= minDist) return;
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2 + tank.index;
    let x = clamp(p.x + Math.cos(a) * minDist, 180, ARENA - 180);
    let y = clamp(p.y + Math.sin(a) * minDist, 180, ARENA - 180);
    if (world.mode === "teams") {
      const mid = ARENA / 2;
      if (tank.team === 0) x = Math.min(x, mid - 80);
      else x = Math.max(x, mid + 80);
    }
    const d = Math.hypot(x - p.x, y - p.y);
    if (d > bestD) {
      bestD = d;
      bestX = x;
      bestY = y;
    }
  }
  tank.x = bestX;
  tank.y = bestY;
}

function findSpot(world, clearance, centered) {
  for (let i = 0; i < 28; i++) {
    const x = centered
      ? ARENA * (0.3 + world.rand() * 0.4)
      : 180 + world.rand() * (ARENA - 360);
    const y = centered
      ? ARENA * (0.3 + world.rand() * 0.4)
      : 180 + world.rand() * (ARENA - 360);
    if (spotOk(world, x, y, clearance)) {
      world.spotX = x;
      world.spotY = y;
      return;
    }
  }
  world.spotX = ARENA * (0.35 + world.rand() * 0.3);
  world.spotY = ARENA * (0.35 + world.rand() * 0.3);
}

function placeShape(world, shape, scattered) {
  const def = SHAPE_DEFS[shape.type];
  shape.r = def.r;
  shape.maxHp = def.hp;
  shape.hp = def.hp;
  shape.gen += 1;
  shape.seed = (world.rand() * 100000) | 0;
  shape.variant = shape.seed % 4;
  if (scattered) {
    const cols = 16;
    const cell = ARENA / cols;
    const gx = shape.index % cols;
    const gy = (Math.floor(shape.index / cols) + (shape.index % 5)) % cols;
    shape.x = clamp((gx + 0.18 + world.rand() * 0.64) * cell, 70, ARENA - 70);
    shape.y = clamp((gy + 0.18 + world.rand() * 0.64) * cell, 70, ARENA - 70);
  } else {
    findSpot(world, def.r + 36);
    shape.x = world.spotX;
    shape.y = world.spotY;
  }
  shape.alive = true;
  shape.respawn = 0;
}

function killShape(world, shape, killer) {
  if (!shape.alive) return;
  shape.alive = false;
  shape.hp = 0;
  shape.respawn = 2.4 + world.rand() * 3.2;
  pushEvent(world, EV_SHATTER, shape.x, shape.y, shape.type, shape.seed);
  credit(world, killer, SHAPE_DEFS[shape.type].xp, shape.x, shape.y, false);
  const xp = SHAPE_DEFS[shape.type].xp;
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (!t.alive || !t.magnet || t.isBot) continue;
    const dx = t.x - shape.x;
    const dy = t.y - shape.y;
    if (dx * dx + dy * dy > 220 * 220) continue;
    const share = t.index === killer ? xp * 0.25 : xp * 0.4;
    grantXp(world, t, Math.max(1, Math.round(scaledXp(t, share))));
  }
}

function releaseDrones(world, tank) {
  for (let i = 0; i < MAX_DRONES; i++) {
    const d = world.drones[i];
    if (d.used && d.owner === tank.index) {
      d.used = false;
      d.alive = false;
    }
  }
}

function allocDrone(world, tank, phase, spec) {
  for (let i = 0; i < MAX_DRONES; i++) {
    const d = world.drones[i];
    if (d.used) continue;
    d.used = true;
    d.alive = true;
    d.owner = tank.index;
    d.team = tank.team;
    d.phase = phase;
    d.orbit = spec.orbit;
    d.range = spec.range;
    d.dmg = spec.dmg;
    d.reload = spec.reload;
    d.maxHp = spec.hp;
    d.hp = spec.hp;
    d.r = 13;
    d.cd = 0.3 + phase * 0.2;
    d.respawn = 0;
    d.t = phase;
    d.gen += 1;
    d.vx = 0;
    d.vy = 0;
    d.x = tank.x + Math.cos(phase) * spec.orbit;
    d.y = tank.y + Math.sin(phase) * spec.orbit;
    d.angle = tank.turret;
    return;
  }
}

function rebuildDrones(world, tank) {
  releaseDrones(world, tank);
  const spec = CLASSES[tank.classId].drones;
  if (!spec) return;
  for (let n = 0; n < spec.count; n++) allocDrone(world, tank, n * 2.2, spec);
}

function killTank(world, tank, killer, shapeType) {
  if (!tank.alive) return;
  if (tank.spareLives > 0) {
    tank.spareLives = 0;
    tank.hp = Math.max(1, tank.maxHp * 0.55);
    tank.score = Math.floor(tank.score * 0.5);
    tank.invuln = 2.4;
    tank.wantFire = false;
    tank.vx = 0;
    tank.vy = 0;
    if (findQuietSpot(world, 280, tank.team)) {
      tank.x = world.spotX;
      tank.y = world.spotY;
    }
    pushEvent(world, EV_HURT, tank.x, tank.y, tank.index, 0);
    return;
  }
  tank.alive = false;
  tank.hp = 0;
  tank.choosing = 0;
  tank.wantFire = false;
  tank.vx = 0;
  tank.vy = 0;
  releaseDrones(world, tank);
  pushEvent(world, EV_DIE, tank.x, tank.y, tank.index, killer);
  if (killer >= 0 && killer !== tank.index) {
    const xp = 80 + tank.level * 28;
    credit(world, killer, xp, tank.x, tank.y, true);
  }
  if (tank.isPlayer) {
    world.playerDead = true;
    world.deathScore = tank.score;
    world.deathLevel = tank.level;
    world.deathClass = tank.classId;
    world.deathTime = world.time;
    world.deathKills = tank.kills;
    world.deathReady = true;
    if (killer >= 0 && world.tanks[killer]) {
      world.killerName = world.tanks[killer].name;
      world.killerKind = "tank";
    } else if (shapeType > 0) {
      world.killerName = SHAPE_DEFS[shapeType].name;
      world.killerKind = "shape";
    } else {
      world.killerName = "the paper";
      world.killerKind = "field";
    }
  } else {
    tank.deadTimer = 2.5 + world.rand() * 1.2;
  }
}

function awayFrom(tank, srcX, srcY, killer, world) {
  let nx = 0;
  let ny = 0;
  if (srcX != null && srcY != null) {
    nx = tank.x - srcX;
    ny = tank.y - srcY;
  } else if (killer >= 0 && world.tanks[killer]) {
    nx = tank.x - world.tanks[killer].x;
    ny = tank.y - world.tanks[killer].y;
  }
  const mag = Math.hypot(nx, ny);
  if (mag < 0.001) return { nx: 0, ny: -1 };
  return { nx: nx / mag, ny: ny / mag };
}

function hurtTank(world, tank, amount, killer, shapeType, srcX, srcY) {
  if (!tank.alive || tank.invuln > 0 || amount <= 0) return;
  const away = awayFrom(tank, srcX, srcY, killer, world);
  if (tank.shieldHits > 0) {
    tank.shieldHits = 0;
    tank.invuln = Math.max(tank.invuln, 0.45);
    if (tank.isPlayer) {
      tank.vx += away.nx * 28;
      tank.vy += away.ny * 28;
    }
    pushEvent(world, EV_HURT, tank.x, tank.y, tank.index, 0, away.nx, away.ny);
    return;
  }
  if (killer >= 0 && tank.isBot) {
    const src = world.tanks[killer];
    if (src && !src.isBot) {
      const dx = src.x - tank.x;
      const dy = src.y - tank.y;
      const d2 = dx * dx + dy * dy;
      if (world.time >= 90 || d2 < 300 * 300) tank.roused = killer;
      else if (d2 < 520 * 520) {
        tank.clips += 1;
        if (tank.clips >= 3) tank.roused = killer;
      }
    }
  }
  tank.hp -= amount;
  tank.regenHold = 3;
  if (tank.isPlayer) {
    const kick = Math.min(86, 16 + amount * 2.4);
    tank.vx += away.nx * kick;
    tank.vy += away.ny * kick;
    const shove = Math.min(16, 5 + amount * 0.18);
    tank.x += away.nx * shove;
    tank.y += away.ny * shove;
  }
  pushEvent(world, EV_HURT, tank.x, tank.y, tank.index, amount, away.nx, away.ny);
  if (tank.hp <= 0) killTank(world, tank, killer, shapeType || 0);
}

function hurtShape(world, shape, amount, killer) {
  if (!shape.alive || amount <= 0) return;
  shape.hp -= amount;
  pushEvent(world, EV_HURT, shape.x, shape.y, 1000 + shape.index, amount);
  if (shape.hp <= 0) killShape(world, shape, killer);
}

function popShell(world, shell) {
  if (!shell.alive) return;
  shell.alive = false;
  pushEvent(world, EV_POP, shell.x, shell.y, shell.owner, 0);
}

function spawnShell(world, owner, x, y, angle, dmg, speed, pierce, size, life) {
  const shells = world.shells;
  for (let i = 0; i < MAX_SHELLS; i++) {
    const s = shells[i];
    if (s.alive) continue;
    s.alive = true;
    s.x = x;
    s.y = y;
    s.vx = Math.cos(angle) * speed;
    s.vy = Math.sin(angle) * speed;
    s.r = 4.6 * size;
    s.dmg = dmg;
    s.hp = dmg * pierce;
    s.owner = owner;
    s.team = world.tanks[owner] ? world.tanks[owner].team : 0;
    s.life = life;
    s.stuckKind = 0;
    s.stuckId = -1;
    s.stuckGen = 0;
    return s;
  }
  return null;
}

function shootBarrel(world, tank, b) {
  const ang0 = tank.turret + b.angle;
  const recoil = tank.recoil;
  const muzzle = b.length * (1 - recoil * 0.08);
  const lx = -Math.sin(tank.turret);
  const ly = Math.cos(tank.turret);
  const pellets = b.pellets;
  for (let p = 0; p < pellets; p++) {
    let a = ang0;
    if (pellets > 1) a += (p / (pellets - 1) - 0.5) * b.spread;
    a += (world.rand() - 0.5) * b.jitter;
    const fx = Math.cos(a);
    const fy = Math.sin(a);
    const x = tank.x + fx * muzzle + lx * b.oy;
    const y = tank.y + fy * muzzle + ly * b.oy;
    spawnShell(
      world,
      tank.index,
      x,
      y,
      a,
      tank.shellDmg * b.dmg,
      tank.shellSpeed * b.speed,
      tank.pierce * b.pierce,
      b.size,
      b.life,
    );
  }
  const kick = 78 * b.recoil;
  tank.vx -= Math.cos(ang0) * kick;
  tank.vy -= Math.sin(ang0) * kick;
  tank.recoil = Math.min(1, tank.recoil + 0.55 + b.recoil * 0.2);
  pushEvent(world, EV_SHOT, tank.x + Math.cos(ang0) * muzzle, tank.y + Math.sin(ang0) * muzzle, tank.index, ang0);
}

function tryFire(world, tank, dt) {
  const cls = CLASSES[tank.classId];
  const barrels = cls.barrels;
  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (tank.cd[i] > 0) tank.cd[i] -= dt;
    if (!tank.wantFire || tank.cd[i] > 0) continue;
    shootBarrel(world, tank, b);
    tank.cd[i] = tank.reload * b.reload;
  }
  const traps = cls.traps;
  if (!traps) return;
  if (tank.trapCd > 0) tank.trapCd -= dt;
  if (tank.wantFire && tank.trapCd <= 0) {
    let live = 0;
    for (let i = 0; i < MAX_TRAPS; i++) if (world.traps[i].alive && world.traps[i].owner === tank.index) live++;
    if (live < traps.max) spawnTrap(world, tank, traps);
    tank.trapCd = traps.every;
  }
}

function spawnTrap(world, tank, spec) {
  for (let i = 0; i < MAX_TRAPS; i++) {
    const t = world.traps[i];
    if (t.alive) continue;
    const back = tank.turret + Math.PI;
    t.alive = true;
    t.x = tank.x + Math.cos(back) * (tank.r + 8);
    t.y = tank.y + Math.sin(back) * (tank.r + 8);
    t.r = spec.r;
    t.dps = spec.dps;
    t.slow = spec.slow;
    t.life = spec.life;
    t.maxLife = spec.life;
    t.owner = tank.index;
    t.team = tank.team;
    t.seed = (world.rand() * 9999) | 0;
    return;
  }
}

function sameSide(world, teamA, teamB) {
  return world.mode === "teams" && teamA === teamB;
}

let hitWorld = null;
let hitShell = null;
let hitTank = null;
let hitDt = 0;

function onShellShape(index) {
  const shell = hitShell;
  const world = hitWorld;
  if (!shell.alive) return;
  const shape = world.shapes[index];
  if (!shape.alive) return;
  const dx = shape.x - shell.x;
  const dy = shape.y - shell.y;
  const rr = shape.r + shell.r;
  if (dx * dx + dy * dy > rr * rr) return;
  if (shell.stuckKind === 2 && shell.stuckId === shape.index && shell.stuckGen === shape.gen) return;
  hurtShape(world, shape, shell.dmg, shell.owner);
  shell.hp -= SHAPE_DEFS[shape.type].resist;
  shell.stuckKind = 2;
  shell.stuckId = shape.index;
  shell.stuckGen = shape.gen;
  if (shell.hp <= 0) popShell(world, shell);
}

function onTankShape(index) {
  const a = hitTank;
  const world = hitWorld;
  if (!a.alive) return;
  const s = world.shapes[index];
  if (!s.alive) return;
  const sep = fillSep(a.x, a.y, a.r, s.x, s.y, s.r);
  if (!sep.hit) return;
  const nx = sep.nx;
  const ny = sep.ny;
  const overlap = sep.overlap;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  hurtShape(world, s, a.ram * hitDt * 3.1, a.index);
  if (!a.alive || a.invuln > 0) return;
  hurtTank(world, a, SHAPE_DEFS[s.type].touch * hitDt, -1, s.type, s.x, s.y);
}

function shellHits(world, shell) {
  // Tanks.
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (!t.alive || t.index === shell.owner) continue;
    if (sameSide(world, t.team, shell.team)) continue;
    const dx = t.x - shell.x;
    const dy = t.y - shell.y;
    const rr = t.r + shell.r;
    if (dx * dx + dy * dy > rr * rr) continue;
    if (shell.stuckKind === 1 && shell.stuckId === t.index && shell.stuckGen === t.gen) return false;
    const resist = 9 + t.ram * 0.2;
    hurtTank(world, t, shell.dmg, shell.owner, 0, shell.x, shell.y);
    shell.hp -= resist;
    t.vx += shell.vx * 0.018;
    t.vy += shell.vy * 0.018;
    shell.stuckKind = 1;
    shell.stuckId = t.index;
    shell.stuckGen = t.gen;
    if (shell.hp <= 0) {
      popShell(world, shell);
      return true;
    }
    return false;
  }
  // Drones.
  for (let i = 0; i < MAX_DRONES; i++) {
    const d = world.drones[i];
    if (!d.alive || d.owner === shell.owner) continue;
    if (sameSide(world, d.team, shell.team)) continue;
    const dx = d.x - shell.x;
    const dy = d.y - shell.y;
    const rr = d.r + shell.r;
    if (dx * dx + dy * dy > rr * rr) continue;
    if (shell.stuckKind === 3 && shell.stuckId === i && shell.stuckGen === d.gen) return false;
    d.hp -= shell.dmg;
    shell.hp -= 12;
    pushEvent(world, EV_HURT, d.x, d.y, 3000 + i, shell.dmg);
    shell.stuckKind = 3;
    shell.stuckId = i;
    shell.stuckGen = d.gen;
    if (d.hp <= 0) {
      d.alive = false;
      d.respawn = 7.5;
      credit(world, shell.owner, 22, d.x, d.y, false);
      pushEvent(world, EV_DIE, d.x, d.y, -1, shell.owner);
    }
    if (shell.hp <= 0) {
      popShell(world, shell);
      return true;
    }
    return false;
  }
  hitWorld = world;
  hitShell = shell;
  gridVisit(world.grid, shell.x, shell.y, shell.r + 120, onShellShape);
  return !shell.alive;
}

function clearStuck(shell, world) {
  if (!shell.stuckKind) return;
  let x = 0;
  let y = 0;
  let r = 0;
  let ok = false;
  if (shell.stuckKind === 1) {
    const t = world.tanks[shell.stuckId];
    if (t && t.alive && t.gen === shell.stuckGen) {
      x = t.x;
      y = t.y;
      r = t.r;
      ok = true;
    }
  } else if (shell.stuckKind === 2) {
    const s = world.shapes[shell.stuckId];
    if (s && s.alive && s.gen === shell.stuckGen) {
      x = s.x;
      y = s.y;
      r = s.r;
      ok = true;
    }
  } else if (shell.stuckKind === 3) {
    const d = world.drones[shell.stuckId];
    if (d && d.alive && d.gen === shell.stuckGen) {
      x = d.x;
      y = d.y;
      r = d.r;
      ok = true;
    }
  }
  if (!ok) {
    shell.stuckKind = 0;
    return;
  }
  const dx = x - shell.x;
  const dy = y - shell.y;
  const rr = r + shell.r + 2;
  if (dx * dx + dy * dy > rr * rr) shell.stuckKind = 0;
}

function tickShell(world, shell, dt) {
  shell.life -= dt;
  if (shell.life <= 0) {
    popShell(world, shell);
    return;
  }
  const steps = 2;
  const h = dt / steps;
  for (let n = 0; n < steps; n++) {
    shell.x += shell.vx * h;
    shell.y += shell.vy * h;
    if (shell.x < 10 || shell.y < 10 || shell.x > ARENA - 10 || shell.y > ARENA - 10) {
      popShell(world, shell);
      return;
    }
    if (shellHits(world, shell)) return;
    clearStuck(shell, world);
  }
}

const SEP = { hit: 0, overlap: 0, nx: 0, ny: 0 };

function fillSep(ax, ay, ar, bx, by, br) {
  let dx = bx - ax;
  let dy = by - ay;
  let d2 = dx * dx + dy * dy;
  const min = ar + br;
  SEP.hit = 0;
  if (d2 >= min * min) return SEP;
  if (d2 < 0.0001) {
    dx = 1;
    dy = 0;
    d2 = 1;
  }
  const d = Math.sqrt(d2);
  SEP.hit = 1;
  SEP.overlap = min - d;
  SEP.nx = dx / d;
  SEP.ny = dy / d;
  return SEP;
}

function ramPass(world, dt) {
  const tanks = world.tanks;
  hitWorld = world;
  hitDt = dt;
  for (let i = 0; i < world.tankN; i++) {
    const a = tanks[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < world.tankN; j++) {
      const b = tanks[j];
      if (!b.alive) continue;
      const sep = fillSep(a.x, a.y, a.r, b.x, b.y, b.r);
      if (!sep.hit) continue;
      const nx = sep.nx;
      const ny = sep.ny;
      const push = sep.overlap * 0.55;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      if (sameSide(world, a.team, b.team)) continue;
      hurtTank(world, a, b.ram * dt * 1.35, b.index, 0);
      if (!b.alive) continue;
      hurtTank(world, b, a.ram * dt * 1.35, a.index, 0);
    }
    if (!a.alive) continue;
    hitTank = a;
    gridVisit(world.grid, a.x, a.y, a.r + 120, onTankShape);
  }
}

function trapTouch(world, tank, dt) {
  let slow = 1;
  if (!tank.alive) return 1;
  for (let i = 0; i < MAX_TRAPS; i++) {
    const trap = world.traps[i];
    if (!trap.alive || trap.owner === tank.index) continue;
    if (sameSide(world, trap.team, tank.team)) continue;
    const dx = trap.x - tank.x;
    const dy = trap.y - tank.y;
    const rr = trap.r + tank.r * 0.35;
    if (dx * dx + dy * dy > rr * rr) continue;
    if (trap.slow < slow) slow = trap.slow;
    hurtTank(world, tank, trap.dps * dt, trap.owner, 0, trap.x, trap.y);
    if (!tank.alive) break;
  }
  return slow;
}

function integrateTank(world, tank, dt) {
  if (tank.isPlayer && tank.wantFire && tank.invuln > 0) tank.invuln = 0;
  const slow = trapTouch(world, tank, dt);
  if (!tank.alive) return;
  const spd = tank.move * slow;
  const ax = tank.inX * spd - tank.vx;
  const ay = tank.inY * spd - tank.vy;
  const blend = Math.min(1, dt * 7.5);
  tank.vx += ax * blend;
  tank.vy += ay * blend;
  tank.x += tank.vx * dt;
  tank.y += tank.vy * dt;
  if (tank.x < tank.r) {
    tank.x = tank.r;
    tank.vx = Math.abs(tank.vx) * 0.2;
  } else if (tank.x > ARENA - tank.r) {
    tank.x = ARENA - tank.r;
    tank.vx = -Math.abs(tank.vx) * 0.2;
  }
  if (tank.y < tank.r) {
    tank.y = tank.r;
    tank.vy = Math.abs(tank.vy) * 0.2;
  } else if (tank.y > ARENA - tank.r) {
    tank.y = ARENA - tank.r;
    tank.vy = -Math.abs(tank.vy) * 0.2;
  }
  const sp = Math.hypot(tank.vx, tank.vy);
  const cap = tank.move * 1.85;
  if (sp > cap) {
    tank.vx = (tank.vx / sp) * cap;
    tank.vy = (tank.vy / sp) * cap;
  }
  if (sp > 26) tank.body = turnToward(tank.body, Math.atan2(tank.vy, tank.vx), dt * 5.5);
  tank.track += sp * dt;
  const adx = tank.aimX - tank.x;
  const ady = tank.aimY - tank.y;
  if (adx * adx + ady * ady > 36) {
    tank.turret = turnToward(tank.turret, Math.atan2(ady, adx), tank.turn * dt);
  }
  tryFire(world, tank, dt);
  if (tank.invuln > 0) tank.invuln -= dt;
  if (tank.regenHold > 0) tank.regenHold -= dt;
  else if (tank.hp < tank.maxHp) tank.hp = Math.min(tank.maxHp, tank.hp + tank.regen * dt);
  if (tank.studyLeft > 0) tank.studyLeft = Math.max(0, tank.studyLeft - dt);
  tank.recoil *= Math.exp(-dt * 14);
  if (!Number.isFinite(tank.x) || !Number.isFinite(tank.y)) {
    tank.x = ARENA / 2;
    tank.y = ARENA / 2;
    tank.vx = 0;
    tank.vy = 0;
  }
}

const PREY = { ent: null };

function nearestForDrone(world, d) {
  PREY.ent = null;
  let bestD = d.range * d.range;
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (!t.alive || t.index === d.owner) continue;
    if (sameSide(world, t.team, d.team)) continue;
    const dx = t.x - d.x;
    const dy = t.y - d.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      PREY.ent = t;
    }
  }
  if (PREY.ent) return PREY;
  for (let i = 0; i < world.shapeN; i++) {
    const s = world.shapes[i];
    if (!s.alive) continue;
    const dx = s.x - d.x;
    const dy = s.y - d.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      PREY.ent = s;
    }
  }
  return PREY.ent ? PREY : null;
}

function tickDrones(world, dt) {
  const ownerTank = (d) => world.tanks[d.owner];
  for (let i = 0; i < MAX_DRONES; i++) {
    const d = world.drones[i];
    if (!d.used) continue;
    const owner = ownerTank(d);
    const spec = owner && owner.alive ? CLASSES[owner.classId].drones : null;
    if (!spec) {
      d.used = false;
      d.alive = false;
      continue;
    }
    if (!d.alive) {
      d.respawn -= dt;
      if (d.respawn <= 0) allocRevive(d, owner, spec);
      continue;
    }
    d.t += dt;
    const prey = nearestForDrone(world, d);
    let tx = owner.x + Math.cos(d.t * 0.85 + d.phase) * d.orbit;
    let ty = owner.y + Math.sin(d.t * 0.85 + d.phase) * d.orbit;
    if (prey) {
      tx = prey.ent.x;
      ty = prey.ent.y;
    }
    const lx = tx - owner.x;
    const ly = ty - owner.y;
    const leash = Math.hypot(lx, ly);
    const maxL = d.orbit * 1.55;
    if (leash > maxL) {
      tx = owner.x + (lx / leash) * maxL;
      ty = owner.y + (ly / leash) * maxL;
    }
    d.vx += (tx - d.x) * dt * 5.5;
    d.vy += (ty - d.y) * dt * 5.5;
    d.vx *= Math.exp(-dt * 2.4);
    d.vy *= Math.exp(-dt * 2.4);
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.x = clamp(d.x, 20, ARENA - 20);
    d.y = clamp(d.y, 20, ARENA - 20);
    if (prey) {
      d.angle = Math.atan2(prey.ent.y - d.y, prey.ent.x - d.x);
      d.cd -= dt;
      if (d.cd <= 0) {
        const ownerTankRef = owner;
        spawnShell(
          world,
          ownerTankRef.index,
          d.x + Math.cos(d.angle) * 16,
          d.y + Math.sin(d.angle) * 16,
          d.angle + (world.rand() - 0.5) * 0.05,
          ownerTankRef.shellDmg * d.dmg,
          ownerTankRef.shellSpeed * 0.86,
          ownerTankRef.pierce * 0.7,
          0.62,
          0.55,
        );
        d.cd = d.reload;
        pushEvent(world, EV_SHOT, d.x, d.y, owner.index, d.angle);
      }
    }
    // Soft bump off the owner so a kite doesn't grind the hull down.
    const sep = fillSep(d.x, d.y, d.r, owner.x, owner.y, owner.r);
    if (sep.hit) {
      d.x -= sep.nx * sep.overlap;
      d.y -= sep.ny * sep.overlap;
    }
  }
}

function allocRevive(d, owner, spec) {
  d.alive = true;
  d.hp = spec.hp;
  d.maxHp = spec.hp;
  d.gen += 1;
  d.x = owner.x + Math.cos(d.phase) * 40;
  d.y = owner.y + Math.sin(d.phase) * 40;
  d.vx = 0;
  d.vy = 0;
  d.cd = 0.4;
}

function tickTraps(world, dt) {
  for (let i = 0; i < MAX_TRAPS; i++) {
    const t = world.traps[i];
    if (!t.alive) continue;
    t.life -= dt;
    if (t.life <= 0) t.alive = false;
  }
}

function respawnBot(world, tank) {
  const keep = Math.max(1, Math.min(5, Math.floor(tank.level * 0.28)));
  const name = tank.name;
  const team = tank.team;
  const paint = tank.paint;
  const persona = tank.persona;
  bootTank(world, tank, {
    name,
    level: keep,
    team,
    paint,
    persona,
    auto: true,
    player: false,
  });
  if (world.mode === "teams") findHalfSpot(world, team, 120);
  else findSpot(world, 200);
  tank.x = world.spotX;
  tank.y = world.spotY;
  tank.alive = true;
  tank.invuln = 1.3;
  tank.holdFire = 2.2;
  tank.roused = -1;
  tank.clips = 0;
  tank.think = 0.2;
}

function respawnPlayer(world) {
  const tank = world.tanks[0];
  const keep = Math.max(1, Math.floor(tank.level * 0.4));
  const name = tank.name;
  tank.level = keep;
  tank.xp = 0;
  tank.xpNext = xpToNext(keep);
  tank.points = keep - 1;
  tank.score = 0;
  tank.kills = 0;
  tank.classId = "scuff";
  tank.classTier = 0;
  tank.choosing = 0;
  tank.desiredClass = "";
  tank.desiredStat = -1;
  tank.stat.fill(0);
  tank.vx = 0;
  tank.vy = 0;
  tank.recoil = 0;
  recompute(tank);
  tank.hp = tank.maxHp;
  resetCds(tank);
  releaseDrones(world, tank);
  if (!findQuietSpot(world, world.mode === "teams" ? 520 : 1100, tank.team)) {
    if (world.mode === "teams") findHalfSpot(world, tank.team, 160);
    else findSpot(world, 280, true);
  }
  tank.x = world.spotX;
  tank.y = world.spotY;
  tank.aimX = tank.x + 160;
  tank.aimY = tank.y;
  tank.turret = 0;
  tank.body = 0;
  tank.alive = true;
  tank.invuln = 9.5;
  tank.roused = -1;
  tank.clips = 0;
  tank.gen += 1;
  tank.name = name;
  world.playerDead = false;
  world.time = 0;
  world.killerName = "";
  world.deathReady = false;
  considerChoice(tank);
  raiseStart(tank);
  if (world.hurtFrac && tank.isPlayer) tank.hp = Math.max(1, Math.round(tank.maxHp * world.hurtFrac));
}

function applyPlayer(world, tank, cmd) {
  let mx = cmd.moveX;
  let my = cmd.moveY;
  const m = Math.hypot(mx, my);
  if (m > 1) {
    mx /= m;
    my /= m;
  }
  tank.inX = mx;
  tank.inY = my;
  tank.aimX = cmd.aimX;
  tank.aimY = cmd.aimY;
  tank.wantFire = !!cmd.fire;
  if (cmd.upgrade >= 0) tank.desiredStat = cmd.upgrade;
  if (cmd.classKey >= 0 && tank.choosing) {
    const opts = CLASSES[tank.classId].next;
    if (opts && opts[cmd.classKey]) tank.desiredClass = opts[cmd.classKey];
  }
}

function applyDesires(world, tank) {
  if (tank.desiredStat >= 0) {
    spendStat(tank, tank.desiredStat);
    tank.desiredStat = -1;
  }
  if (tank.desiredClass) {
    tryChoose(world, tank, tank.desiredClass);
    tank.desiredClass = "";
  }
}

function commandFor(world, tank, localCmd) {
  if (!world.online) return tank.isPlayer ? localCmd : null;
  if (!tank.sessionId) return null;
  if (tank.sessionId === world.localSid) return localCmd;
  return (world.inbox && world.inbox[tank.sessionId]) || null;
}

function markBots(world) {
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (!t.isBot) continue;
    if (t.name.indexOf("[BOT]") < 0) t.name = t.name + " [BOT]";
  }
}

export function armOnline(world, sid) {
  world.online = true;
  world.localSid = sid;
  const me = world.tanks[0];
  me.sessionId = sid;
  me.isPlayer = true;
  me.isBot = false;
  markBots(world);
}

export function localTank(world) {
  if (!world) return null;
  if (world.online && world.localSid) {
    for (let i = 0; i < world.tankN; i++) {
      if (world.tanks[i].sessionId === world.localSid) return world.tanks[i];
    }
  }
  return world.tanks[0];
}

function humanTeam(world) {
  let red = 0;
  let blue = 0;
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (!t.sessionId) continue;
    if (t.team === 0) red++;
    else blue++;
  }
  return red <= blue ? 0 : 1;
}

export function claimSlot(world, sessionId, name) {
  if (!sessionId) return -1;
  for (let i = 0; i < world.tankN; i++) {
    if (world.tanks[i].sessionId === sessionId) return i;
  }
  let best = null;
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (t.sessionId) continue;
    if (!best || t.level < best.level) best = t;
  }
  if (!best) return -1;
  const team = world.mode === "teams" ? humanTeam(world) : best.index + 1;
  best.sessionId = sessionId;
  best.isBot = false;
  best.isPlayer = sessionId === world.localSid;
  best.name = name || "Wanderer";
  best.team = team;
  best.paint = world.mode === "teams" ? (team === 0 ? 6 : 7) : best.isPlayer ? 0 : (best.index % 5) + 1;
  if (world.mode === "teams") findHalfSpot(world, team, 80);
  else findSpot(world, 140, true);
  best.x = world.spotX;
  best.y = world.spotY;
  best.vx = 0;
  best.vy = 0;
  best.alive = true;
  best.hp = best.maxHp;
  best.invuln = 2.5;
  best.gen += 1;
  return best.index;
}

export function releaseSlot(world, sessionId) {
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (t.sessionId !== sessionId) continue;
    t.sessionId = "";
    t.isBot = true;
    t.isPlayer = false;
    const base = BOT_NAMES[i % BOT_NAMES.length];
    t.name = world.online ? base + " [BOT]" : base;
    t.persona = PERSONAS[i % PERSONAS.length];
    const keep = Math.max(1, Math.min(4, t.level));
    bootTank(world, t, {
      name: t.name,
      level: keep,
      team: world.mode === "teams" ? t.team : i + 1,
      paint: world.mode === "teams" ? t.paint : (i % 5) + 1,
      persona: t.persona,
      auto: true,
      player: false,
    });
    if (world.mode === "teams") findHalfSpot(world, t.team, 120);
    else findSpot(world, 180);
    t.x = world.spotX;
    t.y = world.spotY;
    t.alive = true;
    t.invuln = 1.2;
    if (world.online && t.name.indexOf("[BOT]") < 0) t.name += " [BOT]";
    return;
  }
}

function respawnHuman(world, tank) {
  const sid = tank.sessionId;
  const name = tank.name;
  const team = tank.team;
  const paint = tank.paint;
  const local = tank.isPlayer;
  const keep = Math.max(1, Math.floor(tank.level * 0.4));
  tank.level = keep;
  tank.xp = 0;
  tank.xpNext = xpToNext(keep);
  tank.points = keep - 1;
  tank.score = 0;
  tank.kills = 0;
  tank.classId = "scuff";
  tank.classTier = 0;
  tank.choosing = 0;
  tank.desiredClass = "";
  tank.desiredStat = -1;
  tank.stat.fill(0);
  tank.vx = 0;
  tank.vy = 0;
  tank.recoil = 0;
  recompute(tank);
  tank.hp = tank.maxHp;
  resetCds(tank);
  releaseDrones(world, tank);
  if (world.mode === "teams") findHalfSpot(world, team, 100);
  else findSpot(world, 200, true);
  tank.x = world.spotX;
  tank.y = world.spotY;
  tank.aimX = tank.x + 160;
  tank.aimY = tank.y;
  tank.alive = true;
  tank.invuln = 9.5;
  tank.roused = -1;
  tank.clips = 0;
  tank.gen += 1;
  tank.sessionId = sid;
  tank.name = name;
  tank.team = team;
  tank.paint = paint;
  tank.isBot = false;
  tank.isPlayer = local;
  if (local) {
    world.playerDead = false;
    world.time = 0;
    world.killerName = "";
    world.deathReady = false;
  }
  considerChoice(tank);
  raiseStart(tank);
  if (world.hurtFrac && tank.isPlayer) tank.hp = Math.max(1, Math.round(tank.maxHp * world.hurtFrac));
}

export function step(world, dt, cmd) {
  if (world.online) {
    for (let i = 0; i < world.tankN; i++) {
      const tank = world.tanks[i];
      if (!tank.sessionId) continue;
      const c = commandFor(world, tank, cmd);
      if (c && c.respawn && !tank.alive) respawnHuman(world, tank);
    }
  } else if (cmd && cmd.respawn && world.playerDead) {
    respawnPlayer(world);
  }

  for (let i = 0; i < world.shapeN; i++) {
    const s = world.shapes[i];
    if (s.alive) continue;
    s.respawn -= dt;
    if (s.respawn <= 0) placeShape(world, s);
  }

  for (let i = 0; i < world.tankN; i++) {
    const bot = world.tanks[i];
    if (!bot.isBot || bot.alive) continue;
    bot.deadTimer -= dt;
    if (bot.deadTimer <= 0) respawnBot(world, bot);
  }

  for (let i = 0; i < world.tankN; i++) {
    const tank = world.tanks[i];
    if (!tank.alive || tank.isBot) continue;
    const c = commandFor(world, tank, cmd);
    if (c) applyPlayer(world, tank, c);
  }

  for (let i = 0; i < world.tankN; i++) {
    const tank = world.tanks[i];
    if (!tank.alive) continue;
    if (tank.isBot) controlBot(world, tank, dt);
    applyDesires(world, tank);
  }

  // Grid of shapes for shots and rams. Rebuilt after movement too, since
  // shapes don't move; build once here.
  gridClear(world.grid);
  for (let i = 0; i < world.shapeN; i++) {
    const s = world.shapes[i];
    if (s.alive) gridInsert(world.grid, i, s.x, s.y);
  }

  for (let i = 0; i < world.tankN; i++) {
    const tank = world.tanks[i];
    if (!tank.alive) continue;
    integrateTank(world, tank, dt);
  }

  tickDrones(world, dt);
  tickTraps(world, dt);

  for (let i = 0; i < MAX_SHELLS; i++) {
    const s = world.shells[i];
    if (s.alive) tickShell(world, s, dt);
  }

  ramPass(world, dt);
  demoHit(world, dt);

  if (cmd) {
    cmd.upgrade = -1;
    cmd.classKey = -1;
    cmd.respawn = false;
  }
  if (world.inbox) {
    const keys = Object.keys(world.inbox);
    for (let i = 0; i < keys.length; i++) {
      const box = world.inbox[keys[i]];
      box.upgrade = -1;
      box.classKey = -1;
      box.respawn = false;
    }
  }
}

function demoHit(world, dt) {
  if (!world.hitDemo) return;
  world.hitDemoT = (world.hitDemoT || 0) + dt;
  if (world.hitDemoT < 1.5) return;
  world.hitDemoT -= 1.5;
  let tank = null;
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (t.isPlayer && t.alive) tank = t;
  }
  if (!tank || tank.hp <= 10) return;
  const amount = Math.min(8, tank.hp - 10);
  if (amount <= 0) return;
  const ang = world.rand() * Math.PI * 2;
  tank.invuln = 0;
  hurtTank(world, tank, amount, -1, 0, tank.x - Math.cos(ang) * 48, tank.y - Math.sin(ang) * 48);
}

export function classOptions(tank) {
  if (!tank || !tank.choosing) return null;
  return CLASSES[tank.classId].next;
}

/** Debug/screenshot helper. Awards XP to the player through the real level path. */
export function debugAward(world, xp) {
  const tank = world.tanks[0];
  if (!tank.alive) return;
  tank.score += xp;
  grantXp(world, tank, xp);
}

export function debugKill(world) {
  const tank = world.tanks[0];
  if (!tank.alive) return;
  tank.invuln = 0;
  hurtTank(world, tank, tank.hp + 10, -1, 0);
}

export { ARENA };
