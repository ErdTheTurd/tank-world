/**
 * Headless simulation check. Run:
 *   node --experimental-default-type=module src/sim/selfcheck.js
 */

import { CLASSES } from "./classes.js";
import { ARENA, SHAPE_DEFS } from "./constants.js";
import { blankCmd, createWorld, step } from "./world.js";

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exitCode = 1;
    throw new Error(msg);
  }
}

function finiteTank(t, label) {
  assert(Number.isFinite(t.x) && Number.isFinite(t.y), label + " position");
  assert(Number.isFinite(t.vx) && Number.isFinite(t.vy), label + " velocity");
  assert(Number.isFinite(t.hp), label + " hp");
}

const world = createWorld({ mode: "ffa", name: "Ada", seed: 42 });
assert(world.shapeN > 80, "shapes spawned");
assert(world.tanks[0].name === "Ada", "player name");
assert(world.tanks.filter((t) => t.alive).length === 13, "player plus 12 bots");

const cmd = blankCmd();
const player = world.tanks[0];
player.invuln = 0;

// Park the player on a pebble and shoot it.
let pebble = null;
for (let i = 0; i < world.shapeN; i++) {
  if (world.shapes[i].alive && world.shapes[i].type === 1) {
    pebble = world.shapes[i];
    break;
  }
}
assert(pebble, "found a pebble");
player.x = pebble.x - 80;
player.y = pebble.y;
player.turret = 0;
cmd.aimX = pebble.x;
cmd.aimY = pebble.y;
cmd.fire = true;
cmd.moveX = 0;
cmd.moveY = 0;

let popped = false;
for (let i = 0; i < 180; i++) {
  step(world, 1 / 60, cmd);
  world.evN = 0;
  if (!pebble.alive) {
    popped = true;
    break;
  }
}
assert(popped, "player destroyed a pebble");
assert(player.score > 0, "score from the pebble");
finiteTank(player, "player");

// Level into a class choice and take the first hull.
const need = player.xpNext - player.xp + 4000;
player.xp = player.xpNext - 1;
// Feed XP by hurting a private shape via overlap-free direct grant:
// step a scripted high-damage situation instead — bump xp through many pebbles
// by calling the public level path: set xp just below and destroy a cinder.
let cinder = null;
for (let i = 0; i < world.shapeN; i++) {
  const s = world.shapes[i];
  if (s.alive && s.type === 2) {
    cinder = s;
    break;
  }
}
assert(cinder, "found a cinder");
player.level = 9;
player.xp = player.xpNext - 5;
player.x = cinder.x - 70;
player.y = cinder.y;
player.turret = 0;
player.hp = player.maxHp;
cmd.aimX = cinder.x;
cmd.aimY = cinder.y;
cmd.fire = true;
for (let i = 0; i < 400 && cinder.alive; i++) {
  // Keep the player glued in place so bots don't matter.
  player.x = cinder.x - 70;
  player.y = cinder.y;
  player.invuln = 0.2;
  step(world, 1 / 60, cmd);
  world.evN = 0;
}
assert(!cinder.alive, "cinder destroyed at the level gate");
assert(player.level >= 10, "reached level 10, got " + player.level);
assert(player.choosing === 1, "class choice opened");
assert(CLASSES[player.classId].next && CLASSES[player.classId].next.length === 3, "three tier-1 hulls");

cmd.fire = false;
cmd.classKey = 1; // Longline
step(world, 1 / 60, cmd);
world.evN = 0;
assert(player.classId === "longline", "picked Longline, got " + player.classId);
assert(player.choosing === 0, "choice closed");
assert(CLASSES.longline.barrels[0].length > 50, "longline barrel is long");

cmd.upgrade = 4; // Punch
const before = player.stat[4];
const pts = player.points;
step(world, 1 / 60, cmd);
world.evN = 0;
if (pts > 0) assert(player.stat[4] === before + 1, "spent a point on Punch");

// Bots keep their numbers finite over a stretch of real play, and somebody farms.
cmd.fire = false;
cmd.moveX = 1;
cmd.moveY = 0;
const t0 = Date.now();
for (let i = 0; i < 60 * 12; i++) {
  cmd.aimX = player.x + 200;
  cmd.aimY = player.y + Math.sin(i / 20) * 40;
  step(world, 1 / 60, cmd);
  if ((i & 15) === 0) world.evN = 0;
}
const elapsed = Date.now() - t0;
for (let i = 0; i < world.tankN; i++) finiteTank(world.tanks[i], "tank " + i);
for (let i = 0; i < world.shapeN; i++) {
  const s = world.shapes[i];
  if (!s.alive) continue;
  assert(Number.isFinite(s.x) && s.hp <= s.maxHp + 0.001, "shape " + i);
}
let leveledBot = false;
for (let i = 1; i < world.tankN; i++) if (world.tanks[i].level > 1 || world.tanks[i].score > 0) leveledBot = true;
assert(leveledBot, "a bot scored or leveled");
assert(elapsed < 2500, "12s of sim took " + elapsed + "ms");

// Team mode: a scripted ally shot must not hurt the player.
const teams = createWorld({ mode: "teams", name: "Ada", seed: 7 });
for (let i = 1; i < teams.tankN; i++) {
  teams.tanks[i].scripted = true;
  teams.tanks[i].wantFire = false;
  teams.tanks[i].x = 200;
  teams.tanks[i].y = 200 + i * 40;
}
const ally = teams.tanks[2];
assert(teams.tanks[0].team === 0 && ally.team === 0, "a red bot shares the player's ink");
const foe = teams.tanks[1];
assert(foe.team === 1, "a blue bot is the other ink");
const you = teams.tanks[0];
you.invuln = 0;
you.x = 800;
you.y = 800;
you.hp = you.maxHp;
ally.scripted = true;
ally.alive = true;
ally.x = 800;
ally.y = 860;
ally.turret = -Math.PI / 2;
ally.aimX = you.x;
ally.aimY = you.y;
ally.wantFire = true;
ally.inX = 0;
ally.inY = 0;
const hp0 = you.hp;
const idle = blankCmd();
idle.aimX = you.x + 10;
idle.aimY = you.y;
for (let i = 0; i < 90; i++) {
  you.x = 800;
  you.y = 800;
  you.invuln = 0;
  ally.x = 800;
  ally.y = 900;
  ally.wantFire = true;
  ally.aimX = you.x;
  ally.aimY = you.y;
  step(teams, 1 / 60, idle);
  teams.evN = 0;
}
assert(you.hp === hp0, "ally fire did not scratch the player");

// A hostile scripted shot does.
foe.scripted = true;
foe.alive = true;
foe.x = 800;
foe.y = 980;
foe.turret = -Math.PI / 2;
foe.wantFire = true;
foe.classId = "scuff";
let hurt = false;
for (let i = 0; i < 120; i++) {
  you.x = 800;
  you.y = 800;
  you.invuln = 0;
  foe.x = 800;
  foe.y = 980;
  foe.wantFire = true;
  foe.aimX = you.x;
  foe.aimY = you.y;
  foe.turret = -Math.PI / 2;
  const beforeHp = you.hp;
  step(teams, 1 / 60, idle);
  teams.evN = 0;
  if (you.hp < beforeHp) hurt = true;
}
assert(hurt, "hostile fire lands");

// Tree covers three tiers and at least 8 hulls.
const ids = Object.keys(CLASSES);
assert(ids.length >= 8, "class count");
const tiers = new Set(ids.map((id) => CLASSES[id].tier));
assert(tiers.has(1) && tiers.has(2) && tiers.has(3), "three upgrade tiers");
assert(SHAPE_DEFS[4].name === "Standing stone", "rare shape name");
assert(ARENA > 2000, "arena");

if (process.exitCode) {
  console.error("selfcheck failed");
} else {
  console.log("selfcheck ok in " + elapsed + "ms for the long stretch");
}
