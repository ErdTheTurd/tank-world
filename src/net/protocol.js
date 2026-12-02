/** Compact snapshots. Positions are whole pixels; angles are hundredths of a radian. */

const q = (v) => (Number.isFinite(v) ? Math.round(v) : 0);
const qa = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 0);

export function buildSnap(world, hostSid, tick, full) {
  const tanks = [];
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    const row = [
      i,
      q(t.x),
      q(t.y),
      q(t.vx),
      q(t.vy),
      qa(t.body),
      qa(t.turret),
      q(t.hp),
      q(t.maxHp),
      t.alive ? 1 : 0,
      t.level | 0,
      t.score | 0,
      t.team | 0,
      t.paint | 0,
      t.isBot ? 1 : 0,
      t.sessionId || "",
      t.classId || "scuff",
    ];
    if (full) {
      row.push(t.kills | 0);
      row.push(t.name || "");
    }
    tanks.push(row);
  }
  const shapes = [];
  for (let i = 0; i < world.shapeN; i++) {
    const s = world.shapes[i];
    if (!full && s.alive && s.hp > s.maxHp - 1) continue;
    shapes.push([i, s.alive ? 1 : 0, q(s.hp), q(s.x), q(s.y), s.type | 0]);
  }
  const shells = [];
  for (let i = 0; i < world.shells.length; i++) {
    const s = world.shells[i];
    if (!s.alive) continue;
    shells.push([q(s.x), q(s.y), q(s.vx), q(s.vy), qa(s.r), s.owner | 0, s.team | 0]);
    if (shells.length >= 80) break;
  }
  const msg = {
    t: tick,
    h: hostSid,
    tanks,
    shapes,
    shells,
    score: [world.teamScore[0] | 0, world.teamScore[1] | 0],
    time: q(world.time),
  };
  if (full) {
    msg.full = 1;
    msg.rng = world.rand.getState();
    msg.mode = world.mode;
  }
  return msg;
}

export function applySnap(world, msg) {
  const seen = new Set();
  for (let n = 0; n < msg.tanks.length; n++) {
    const r = msg.tanks[n];
    const t = world.tanks[r[0]];
    if (!t) continue;
    seen.add(t.index);
    t.ax = r[1];
    t.ay = r[2];
    t.vx = r[3];
    t.vy = r[4];
    t.body = r[5];
    t.turret = r[6];
    t.hp = r[7];
    t.maxHp = r[8];
    t.alive = r[9] === 1;
    t.level = r[10];
    t.score = r[11];
    t.team = r[12];
    t.paint = r[13];
    t.isBot = r[14] === 1;
    t.sessionId = r[15] || "";
    t.classId = r[16] || "scuff";
    if (r.length >= 19) {
      t.kills = r[17] | 0;
      if (r[18]) t.name = r[18];
    } else if (r.length === 18 && r[17]) {
      t.name = r[17];
    }
    t.isPlayer = !!(world.localSid && t.sessionId === world.localSid);
    if (!t._hasPose) {
      t.x = t.ax;
      t.y = t.ay;
      t._hasPose = 1;
    }
  }
  for (let i = 0; i < msg.shapes.length; i++) {
    const r = msg.shapes[i];
    const s = world.shapes[r[0]];
    if (!s) continue;
    s.alive = r[1] === 1;
    s.hp = r[2];
    s.x = r[3];
    s.y = r[4];
    s.type = r[5];
  }
  for (let i = 0; i < world.shells.length; i++) world.shells[i].alive = false;
  const shells = msg.shells || [];
  for (let i = 0; i < shells.length && i < world.shells.length; i++) {
    const r = shells[i];
    const s = world.shells[i];
    s.alive = true;
    s.x = r[0];
    s.y = r[1];
    s.vx = r[2];
    s.vy = r[3];
    s.r = r[4];
    s.owner = r[5];
    s.team = r[6];
  }
  if (msg.score) {
    world.teamScore[0] = msg.score[0];
    world.teamScore[1] = msg.score[1];
  }
  if (Number.isFinite(msg.time)) world.time = msg.time;
  if (msg.full && world.rand.setState && msg.rng) world.rand.setState(msg.rng);
  const me = world.tanks.find((t) => t.sessionId && t.sessionId === world.localSid);
  world.playerDead = !!(me && !me.alive);
}

/** Pose lerp. The set of tanks comes from the newest snapshot; only x/y move. */
export function blendPoses(world, older, newer, f, now, input) {
  const lag = now - (newer.at || now);
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    if (!t.alive) continue;
    const b = newer.tanks[i];
    const a = older && older.tanks[i];
    if (t.isPlayer && input) {
      const m = Math.hypot(input.moveX, input.moveY) || 0;
      const mx = m > 1 ? input.moveX / m : input.moveX;
      const my = m > 1 ? input.moveY / m : input.moveY;
      if (!t.pred) t.pred = { x: t.ax, y: t.ay };
      const leadX = t.ax + t.vx * 0.08;
      const leadY = t.ay + t.vy * 0.08;
      t.pred.x += (mx * t.move - (t.pred.x - leadX)) * 0.15;
      t.pred.y += (my * t.move - (t.pred.y - leadY)) * 0.15;
      const err = Math.hypot(leadX - t.pred.x, leadY - t.pred.y);
      if (err > 90) {
        t.pred.x = leadX;
        t.pred.y = leadY;
      } else {
        t.pred.x += (leadX - t.pred.x) * 0.35;
        t.pred.y += (leadY - t.pred.y) * 0.35;
      }
      t.x = t.pred.x;
      t.y = t.pred.y;
      if (input.aimX || input.aimY) {
        t.aimX = input.aimX;
        t.aimY = input.aimY;
      }
      continue;
    }
    if (b && a) {
      t.x = a.x + (b.x - a.x) * f;
      t.y = a.y + (b.y - a.y) * f;
    } else if (b) {
      t.x = b.x + (b.vx || 0) * Math.min(0.1, lag / 1000);
      t.y = b.y + (b.vy || 0) * Math.min(0.1, lag / 1000);
    } else {
      t.x = t.ax;
      t.y = t.ay;
    }
  }
}

export function poseOf(world) {
  const tanks = [];
  for (let i = 0; i < world.tankN; i++) {
    const t = world.tanks[i];
    tanks.push({ x: t.ax || t.x, y: t.ay || t.y, vx: t.vx, vy: t.vy, alive: t.alive });
  }
  return { at: performance.now(), tanks };
}
