/**
 * Plain-data snapshot of the simulation.
 *
 * A later online match can be host-authoritative: the oldest player runs this
 * fixed-tick sim (including bots), clients send the same command object at
 * about 15Hz, and the host broadcasts a snapshot at about 15Hz. Nothing in
 * this file opens a socket. Particles and screen shake stay on the client.
 */

const TANK_NUMS = [
  "x", "y", "vx", "vy", "body", "turret", "track", "hp", "maxHp", "regen", "ram",
  "shellSpeed", "shellDmg", "pierce", "reload", "move", "r", "turn", "points",
  "level", "xp", "xpNext", "score", "kills", "classTier", "choosing", "recoil",
  "trapCd", "slow", "inX", "inY", "aimX", "aimY", "target", "targetGen", "think",
  "wanderX", "wanderY", "wanderT", "strafe", "strafeT", "noise", "noiseT",
  "aimJitter", "fleeAt", "invuln", "chooseIn", "deadTimer", "gen", "team", "paint",
  "seed",
];

function copyNums(src, keys, dst) {
  for (let i = 0; i < keys.length; i++) dst[keys[i]] = src[keys[i]];
}

export function captureSnapshot(world) {
  const tanks = [];
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    const row = {
      alive: t.alive ? 1 : 0,
      classId: t.classId,
      wantFire: t.wantFire ? 1 : 0,
      stat: Array.from(t.stat),
      cd: Array.from(t.cd),
    };
    copyNums(t, TANK_NUMS, row);
    tanks.push(row);
  }
  const shapes = [];
  for (let i = 0; i < world.shapeN; i++) {
    const s = world.shapes[i];
    shapes.push({
      alive: s.alive ? 1 : 0,
      type: s.type,
      x: s.x,
      y: s.y,
      hp: s.hp,
      maxHp: s.maxHp,
      gen: s.gen,
      respawn: s.respawn,
      seed: s.seed,
      variant: s.variant,
    });
  }
  const shells = [];
  for (let i = 0; i < world.shells.length; i++) {
    const s = world.shells[i];
    shells.push({
      alive: s.alive ? 1 : 0,
      x: s.x,
      y: s.y,
      vx: s.vx,
      vy: s.vy,
      r: s.r,
      dmg: s.dmg,
      hp: s.hp,
      owner: s.owner,
      team: s.team,
      life: s.life,
    });
  }
  return {
    v: 1,
    mode: world.mode,
    time: world.time,
    rng: world.rand.getState(),
    playerDead: world.playerDead ? 1 : 0,
    teamScore: [world.teamScore[0], world.teamScore[1]],
    tanks,
    shapes,
    shells,
  };
}

export function applySnapshot(world, snap) {
  world.time = snap.time;
  world.playerDead = !!snap.playerDead;
  world.teamScore[0] = snap.teamScore[0];
  world.teamScore[1] = snap.teamScore[1];
  if (world.rand.setState) world.rand.setState(snap.rng);
  for (let i = 0; i < snap.tanks.length; i++) {
    const row = snap.tanks[i];
    const t = world.tanks[i];
    t.alive = !!row.alive;
    t.classId = row.classId;
    t.wantFire = !!row.wantFire;
    for (let k = 0; k < 8; k++) {
      t.stat[k] = row.stat[k];
      t.cd[k] = row.cd[k];
    }
    copyNums(row, TANK_NUMS, t);
  }
  for (let i = 0; i < snap.shapes.length; i++) {
    const row = snap.shapes[i];
    const s = world.shapes[i];
    s.alive = !!row.alive;
    s.type = row.type;
    s.x = row.x;
    s.y = row.y;
    s.hp = row.hp;
    s.maxHp = row.maxHp;
    s.gen = row.gen;
    s.respawn = row.respawn;
    s.seed = row.seed;
    s.variant = row.variant;
  }
  for (let i = 0; i < snap.shells.length; i++) {
    const row = snap.shells[i];
    const s = world.shells[i];
    s.alive = !!row.alive;
    s.x = row.x;
    s.y = row.y;
    s.vx = row.vx;
    s.vy = row.vy;
    s.r = row.r;
    s.dmg = row.dmg;
    s.hp = row.hp;
    s.owner = row.owner;
    s.team = row.team;
    s.life = row.life;
  }
}
