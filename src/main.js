import { armOnline, blankCmd, claimSlot, createWorld, debugAward, debugKill, localTank, notePerk, releaseSlot, step } from "./sim/world.js";
import { createInput } from "./input.js";
import { createUi } from "./ui.js";
import { createView, drawTitlePlate, drawWorld, eatEvents, screenToWorld } from "./render/view.js";
import { audioResume, playHit, playLevel, playShatter, playShot, setAudioEnabled } from "./audio.js";
import { EV_DIE, EV_HURT, EV_LEVEL, EV_SHATTER, EV_SHOT } from "./sim/constants.js";
import { applySnap, blendPoses, poseOf } from "./net/protocol.js";
import { createLocalStore, createWallet } from "./shop/store.js";

const canvas = document.getElementById("view");
const ctx = canvas.getContext("2d", { alpha: false });
const view = createView();
const input = createInput(canvas);
const cmd = blankCmd();
const aimTmp = { x: 0, y: 0 };

const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
view.reduce = reduceMq.matches;
reduceMq.addEventListener?.("change", () => {
  view.reduce = reduceMq.matches;
});

let world = null;
let phase = "title";
let acc = 0;
let last = 0;
let session = null;
let hosting = false;
let clientView = null;
let olderPose = null;
let newerPose = null;
const STEP = 1 / 60;
const params = new URLSearchParams(location.search);
const wallet = createWallet(createLocalStore());
const grant = Number(params.get("coins"));
if (!window.__twCoinsGranted && params.has("coins") && Number.isFinite(grant) && grant > 0) {
  window.__twCoinsGranted = true;
  wallet.addCoins(Math.floor(grant));
}
const hurtRaw = params.get("hurt");
let hurtTest = false;
if (!window.__twHurtGranted && params.has("hurt") && (hurtRaw === "" || hurtRaw === "1" || Number(hurtRaw) === 1)) {
  window.__twHurtGranted = true;
  hurtTest = true;
}
const demoRaw = params.get("hitdemo");
let hitDemo = false;
if (!window.__twHitDemo && params.has("hitdemo") && (demoRaw === "" || demoRaw === "1" || Number(demoRaw) === 1)) {
  window.__twHitDemo = true;
  hitDemo = true;
}
if (params.has("coins") || params.has("hurt") || params.has("hitdemo")) {
  params.delete("coins");
  params.delete("hurt");
  params.delete("hitdemo");
  const parts = [];
  for (const [key, value] of params.entries()) {
    parts.push(value === "" ? key : key + "=" + encodeURIComponent(value));
  }
  const query = parts.join("&");
  history.replaceState(null, "", location.pathname + (query ? "?" + query : "") + location.hash);
}

function armHurt(world) {
  if (!world) return;
  if (hitDemo) world.hitDemo = true;
  if (!hurtTest) return;
  world.hurtFrac = 0.25;
  if (world.hurtArmed) return;
  world.hurtArmed = true;
  const me = localTank(world);
  if (me && me.alive) me.hp = Math.max(1, Math.round(me.maxHp * world.hurtFrac));
}
const remoteLook = new Map();
const remotePerk = new Map();
const netReady = import("./net/session.js");
let joinGen = 0;

function solo(mode, name) {
  leaveOnline();
  view.wasAlive = null;
  world = createWorld({ mode, name, seed: (Math.random() * 0x7fffffff) | 0 });
  notePerk(world, "", wallet.perkCode());
  armHurt(world);
  wallet.consumeRun();
  view.camX = world.tanks[0].x;
  view.camY = world.tanks[0].y;
  hosting = false;
  phase = "play";
  acc = 0;
  audioResume();
  ui.setPhase(phase);
}

function leaveOnline() {
  if (session) {
    const s = session;
    session = null;
    s.leave();
  }
  hosting = false;
  clientView = null;
  olderPose = null;
  newerPose = null;
  remoteLook.clear();
  remotePerk.clear();
}

function ensureMatch() {
  if (!session) return;
  view.wasAlive = null;
  if (session.isHost()) {
    if (clientView) {
      world = clientView;
      clientView = null;
      world.online = true;
      world.localSid = session.sid;
    } else if (!world) {
      world = createWorld({
        mode: session.mode,
        name: session.name,
        seed: (Math.random() * 0x7fffffff) | 0,
        online: true,
        sessionId: session.sid,
      });
    } else {
      armOnline(world, session.sid);
    }
    const me = localTank(world);
    if (me) {
      view.camX = me.x;
      view.camY = me.y;
    }
    hosting = true;
    phase = "play";
    ui.setPhase("play");
    for (const p of session.present.values()) {
      if (p.sid !== session.sid) claimSlot(world, p.sid, p.name);
    }
    session.markPlaying();
    session.noteJoin();
  } else {
    phase = "play";
    ui.setPhase("play");
  }
  if (world) {
    if (session.isHost()) {
      for (const p of session.present.values()) {
        if (p.sid !== session.sid) notePerk(world, p.sid, p.k | 0);
      }
    }
    notePerk(world, session.sid, wallet.perkCode());
    armHurt(world);
    wallet.consumeRun();
  }
  acc = 0;
}

async function playOnline(mode, name) {
  const gen = ++joinGen;
  leaveOnline();
  world = createWorld({ mode, name, seed: (Math.random() * 0x7fffffff) | 0 });
  view.camX = world.tanks[0].x;
  view.camY = world.tanks[0].y;
  phase = "connecting";
  acc = 0;
  ui.setPhase("connecting");
  ui.showJoin("Finding a room…", "The paper is already down.", 0.12);
  let createSession;
  try {
    ({ createSession } = await netReady);
  } catch (err) {
    if (gen !== joinGen) return;
    ui.notice("Online is unavailable. Rolling out alone.");
    solo(mode, name);
    return;
  }
  if (gen !== joinGen) return;
  const fixed = params.get("room");
  session = createSession({
    onProgress(info) {
      if (gen !== joinGen || phase !== "connecting") return;
      ui.showJoin(info.title, info.copy, info.frac);
    },
    onPresence(ev) {
      if (!session) return;
      if (ev.present) {
        remoteLook.clear();
        remotePerk.clear();
        for (const [id, meta] of ev.present) {
          remoteLook.set(id, meta && meta.c ? meta.c | 0 : 0);
          remotePerk.set(id, meta && meta.k ? meta.k | 0 : 0);
        }
      }
      if (ev.left) {
        for (let i = 0; i < ev.left.length; i++) {
          remoteLook.delete(ev.left[i]);
          remotePerk.delete(ev.left[i]);
        }
      }
      if (hosting && world) {
        for (let i = 0; i < ev.left.length; i++) releaseSlot(world, ev.left[i]);
        for (let i = 0; i < ev.joined.length; i++) {
          const id = ev.joined[i];
          if (id === session.sid) continue;
          const meta = ev.present.get(id);
          claimSlot(world, id, meta ? meta.name : "Wanderer");
        }
        if (ev.joined.length) session.noteJoin();
        for (const [id, meta] of ev.present) notePerk(world, id, meta && meta.k ? meta.k | 0 : 0);
      } else if (ev.left.length && world) {
        for (let i = 0; i < ev.left.length; i++) {
          const gone = ev.left[i];
          for (let t = 0; t < world.tankN; t++) {
            if (world.tanks[t].sessionId === gone) world.tanks[t].alive = false;
          }
        }
      }
      if (ev.becameHost && world && phase === "play") {
        hosting = true;
        clientView = null;
        world.online = true;
        world.localSid = session.sid;
        session.noteJoin();
      }
      if (ev.becameHost && phase === "lobby") {
        if (!session.startsAt) session.beginLobby();
        else session.broadcastLobby();
      }
      if (phase === "lobby") ui.showLobby(session.info());
    },
    onLobby(msg) {
      if (!session) return;
      if (msg.phase === "playing") {
        if (phase !== "play") ensureMatch();
      } else if (phase !== "play") {
        phase = "lobby";
        ui.setPhase("lobby");
        ui.showLobby(session.info());
      }
    },
    onStartNow() {
      ensureMatch();
    },
    onSnap(msg) {
      if (!session || hosting || !session.channel) return;
      if (!clientView) {
        clientView = createWorld({
          mode: session.mode,
          name: session.name,
          seed: 1,
          online: true,
          sessionId: session.sid,
        });
      }
      olderPose = newerPose;
      applySnap(clientView, msg);
      newerPose = poseOf(clientView);
      if (!olderPose) olderPose = newerPose;
      world = clientView;
      if (phase !== "play") {
        view.wasAlive = null;
        phase = "play";
        hosting = false;
        ui.setPhase("play");
      }
    },
    onOverfill() {
      if (gen !== joinGen) return;
      ui.showJoin("Finding a room…", "That one filled. Trying another.", 0.4);
    },
  });
  session.setCosmetic(wallet.code());
  session.setPerk(wallet.perkCode());
  try {
    await session.quickPlay(mode, name, fixed || undefined);
  } catch (err) {
    if (gen !== joinGen) return;
    leaveOnline();
    ui.notice("Online is unavailable. Rolling out alone.");
    solo(mode, name);
    return;
  }
  if (gen !== joinGen) {
    leaveOnline();
    return;
  }
  if (phase === "play") return;
  if (session.isHost()) session.beginLobby();
  phase = "lobby";
  ui.setPhase("lobby");
  ui.showLobby(session.info());
}

view.lookOf = (tank) => {
  if (!tank) return 0;
  if (tank.isPlayer) return wallet.code();
  if (tank.sessionId && remoteLook.has(tank.sessionId)) return remoteLook.get(tank.sessionId) | 0;
  return 0;
};
view.perkOf = (tank) => {
  if (!tank) return 0;
  if (tank.isPlayer) return wallet.perkCode();
  if (tank.sessionId && remotePerk.has(tank.sessionId)) return remotePerk.get(tank.sessionId) | 0;
  return tank.perkCode | 0;
};

const ui = createUi({
  start(mode, name, link) {
    audioResume();
    if (link === "online") playOnline(mode, name);
    else solo(mode, name);
  },
  cancelJoin() {
    joinGen++;
    leaveOnline();
    phase = "title";
    world = null;
    ui.setPhase("title");
  },
  startNow() {
    if (session) session.requestStart();
  },
  pause() {
    if (phase === "play" && world && !session && !world.playerDead) {
      phase = "pause";
      ui.setPhase(phase);
    }
  },
  resume() {
    if (phase === "pause") {
      phase = "play";
      ui.setPhase(phase);
    }
  },
  menu() {
    leaveOnline();
    phase = "title";
    world = null;
    ui.setPhase(phase);
  },
  respawn() {
    cmd.respawn = true;
    if (session && !session.isHost()) session.sendAction("respawn");
  },
  upgrade(i) {
    cmd.upgrade = i;
    if (session && !session.isHost()) session.sendAction("upgrade", i);
  },
  choose(i) {
    cmd.classKey = i;
    if (session && !session.isHost()) session.sendAction("class", i);
  },
  toggleAuto() {
    input.setAuto(!input.state.auto);
    ui.setAuto(input.state.auto);
  },
  sound(on) {
    setAudioEnabled(on);
    if (on) audioResume();
  },
}, wallet);

setAudioEnabled(ui.soundOn());
ui.setAuto(false);
ui.setPhase("title");

input.bindZone(document.getElementById("zone-l"), "left");
input.bindZone(document.getElementById("zone-r"), "right");

function touchLayout() {
  return (
    window.matchMedia("(pointer: coarse)").matches ||
    window.innerWidth < 980 ||
    window.innerHeight < 540 ||
    params.has("touch")
  );
}

function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  view.dpr = dpr;
  const pw = Math.max(1, Math.round(view.w * dpr));
  const ph = Math.max(1, Math.round(view.h * dpr));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const z = Math.min(view.w, view.h) / 760;
  view.zoom = z < 0.8 ? 0.8 : z > 1.08 ? 1.08 : z;
}

function soundsFrom(worldNow) {
  const player = localTank(worldNow);
  if (!player) return;
  let shots = 0;
  for (let i = 0; i < worldNow.evN; i++) {
    const e = worldNow.events[i];
    if (e.type === EV_SHOT && e.a === player.index && shots < 2) {
      playShot();
      shots++;
    } else if (e.type === EV_HURT && e.a === player.index) {
      playHit();
    } else if (e.type === EV_SHATTER && player.alive) {
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      if (dx * dx + dy * dy < 240 * 240) playShatter();
    } else if (e.type === EV_LEVEL && e.a === player.index) {
      playLevel();
    }
  }
}

function frame(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  fit();
  const touch = touchLayout();
  ui.setTouch(touch);
  ui.setLayout({ portrait: view.h > view.w && view.w <= 720, short: view.h <= 520 });
  document.getElementById("zones").hidden = !touch;

  if (input.takePause() && !session) {
    if (phase === "play" && world && !world.playerDead) {
      phase = "pause";
      ui.setPhase(phase);
    } else if (phase === "pause") {
      phase = "play";
      ui.setPhase(phase);
    }
  }

  if (phase === "lobby" && session) {
    if (session.isHost() && session.startsAt && Date.now() >= session.startsAt) ensureMatch();
    if (session.isHost() && Math.floor(now / 1000) !== Math.floor((now - dt * 1000) / 1000)) session.broadcastLobby();
    ui.showLobby(session.info());
  }

  if (phase === "play" && world) {
    const lived = localTank(world);
    if (lived && lived.alive) {
      if (!lived._lifeRun) {
        lived._lifeT = 0;
        lived._lifeRun = 1;
      }
      lived._lifeT += dt;
    } else if (lived) {
      lived._lifeRun = 0;
    }
  }

  const live = world && (phase === "play" || phase === "connecting" || phase === "lobby");
  if (live) {
    input.sample(cmd, (sx, sy, out) => screenToWorld(view, sx, sy, out));
    const player = localTank(world);
    if (cmd._stick && player) {
      const m = Math.hypot(cmd._stickX, cmd._stickY) || 1;
      cmd.aimX = player.x + (cmd._stickX / m) * 320;
      cmd.aimY = player.y + (cmd._stickY / m) * 320;
    }
    const simHere = phase === "connecting" || phase === "lobby" || !session || hosting;
    if (simHere) {
      if (session) world.inbox = session.inbox;
      if (player && player.alive) world.time += dt;
      world.evN = 0;
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 4) {
        step(world, STEP, cmd);
        acc -= STEP;
        n++;
      }
      if (session && hosting) {
        for (let i = 0; i < world.evN; i++) {
          const ev = world.events[i];
          if (ev.type !== EV_DIE) continue;
          const dead = world.tanks[ev.a];
          if (dead && !dead.isBot) session.noteJoin();
        }
        session.broadcastSnap(world);
      }
      soundsFrom(world);
      eatEvents(world, view);
    } else if (clientView && newerPose && olderPose) {
      session.sendInput(cmd);
      if (cmd.respawn) session.sendAction("respawn");
      if (cmd.upgrade >= 0) session.sendAction("upgrade", cmd.upgrade);
      if (cmd.classKey >= 0) session.sendAction("class", cmd.classKey);
      const span = newerPose.at - olderPose.at || 1;
      const f = Math.max(0, Math.min(1, (now - 90 - olderPose.at) / span));
      blendPoses(clientView, olderPose, newerPose, f, now, cmd);
      world = clientView;
    }
    if (phase === "play" || phase === "pause") ui.sync(world, dt);
  } else if (phase === "pause" && world) {
    ui.sync(world, dt);
  }

  view.mine = wallet.code();
  view.myPerk = wallet.perkCode();
  view.mx = input.state.mx;
  view.my = input.state.my;
  view.showCross = phase === "play" && !touch && input.state.overCanvas;
  view.showFps = params.has("fps");
  if (touch) {
    const L = input.state.left;
    const R = input.state.right;
    view.sticks = view.sticks || { on: true, left: { on: false }, right: { on: false } };
    view.sticks.on = true;
    view.sticks.left.on = !!L;
    view.sticks.left.ox = L ? L.ox : 0;
    view.sticks.left.oy = L ? L.oy : 0;
    view.sticks.left.dx = L ? L.dx : 0;
    view.sticks.left.dy = L ? L.dy : 0;
    view.sticks.right.on = !!R;
    view.sticks.right.ox = R ? R.ox : 0;
    view.sticks.right.oy = R ? R.oy : 0;
    view.sticks.right.dx = R ? R.dx : 0;
    view.sticks.right.dy = R ? R.dy : 0;
  } else {
    view.sticks = null;
  }

  if (!world || phase === "title") {
    const stage = document.getElementById("title-stage");
    const rect = stage.getBoundingClientRect();
    drawTitlePlate(ctx, view, rect, now / 1000);
  } else {
    drawWorld(ctx, view, world, dt || STEP);
  }

  requestAnimationFrame(frame);
}

document.addEventListener("pointerdown", () => audioResume(), { once: false });

document.addEventListener("visibilitychange", () => {
  if (document.hidden && session) {
    leaveOnline();
    phase = "title";
    world = null;
    ui.setPhase("title");
    ui.notice("Left the room while the tab was hidden.");
  }
});
window.addEventListener("pagehide", () => {
  if (session) leaveOnline();
});

window.__tank = {
  getPhase: () => phase,
  info: () => (session ? session.info() : null),
  startNow: () => session && session.requestStart(),
  shortenLobby: (ms) => session && session.shortenLobby(ms),
  players: () =>
    world
      ? world.tanks
          .filter((t) => t.sessionId)
          .map((t) => ({
            name: t.name,
            x: Math.round(t.x),
            y: Math.round(t.y),
            team: t.team,
            alive: t.alive,
            sid: t.sessionId,
          }))
      : [],
  me: () => {
    const t = world ? localTank(world) : null;
    return t ? { name: t.name, x: Math.round(t.x), y: Math.round(t.y), team: t.team, alive: t.alive } : null;
  },
  shells: () => (world ? world.shells.filter((s) => s.alive).length : 0),
  coins: () => wallet.coins(),
  look: () => wallet.code(),
  owns: (id) => wallet.owns(id),
  looks: () => [...remoteLook.entries()].map(([sid, c]) => ({ sid, c })),
  fps: () => view.fps,
};

if (params.has("debug")) {
  window.TW = {
    award(xp) {
      if (world && (!session || hosting)) debugAward(world, xp);
    },
    kill() {
      if (world) debugKill(world);
    },
    get world() {
      return world;
    },
  };
}

if (params.get("online") === "1") {
  playOnline(params.get("mode") === "team" ? "teams" : "ffa", params.get("nick") || "Wanderer");
}

requestAnimationFrame(frame);
