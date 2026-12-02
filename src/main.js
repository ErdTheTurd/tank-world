import { blankCmd, createWorld, debugAward, debugKill, step } from "./sim/world.js";
import { createInput } from "./input.js";
import { createUi } from "./ui.js";
import { createView, drawTitlePlate, drawWorld, eatEvents, screenToWorld } from "./render/view.js";
import { audioResume, playHit, playLevel, playShatter, playShot, setAudioEnabled } from "./audio.js";
import { EV_HURT, EV_LEVEL, EV_SHATTER, EV_SHOT } from "./sim/constants.js";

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
const STEP = 1 / 60;
const params = new URLSearchParams(location.search);

const ui = createUi({
  start(mode, name) {
    world = createWorld({ mode, name, seed: (Math.random() * 0x7fffffff) | 0 });
    view.camX = world.tanks[0].x;
    view.camY = world.tanks[0].y;
    phase = "play";
    acc = 0;
    audioResume();
    ui.setPhase(phase);
  },
  pause() {
    if (phase === "play" && world && !world.playerDead) {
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
    phase = "title";
    world = null;
    ui.setPhase(phase);
  },
  respawn() {
    cmd.respawn = true;
  },
  upgrade(i) {
    cmd.upgrade = i;
  },
  choose(i) {
    cmd.classKey = i;
  },
  toggleAuto() {
    input.setAuto(!input.state.auto);
    ui.setAuto(input.state.auto);
  },
  sound(on) {
    setAudioEnabled(on);
    if (on) audioResume();
  },
});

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
  const player = worldNow.tanks[0];
  let shots = 0;
  for (let i = 0; i < worldNow.evN; i++) {
    const e = worldNow.events[i];
    if (e.type === EV_SHOT && e.a === 0 && shots < 2) {
      playShot();
      shots++;
    } else if (e.type === EV_HURT && e.a === 0) {
      playHit();
    } else if (e.type === EV_SHATTER && player.alive) {
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      if (dx * dx + dy * dy < 240 * 240) playShatter();
    } else if (e.type === EV_LEVEL && e.a === 0) {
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
  document.getElementById("zones").hidden = !touch;

  if (input.takePause()) {
    if (phase === "play" && world && !world.playerDead) {
      phase = "pause";
      ui.setPhase(phase);
    } else if (phase === "pause") {
      phase = "play";
      ui.setPhase(phase);
    }
  }

  if (phase === "play" && world) {
    input.sample(cmd, (sx, sy, out) => screenToWorld(view, sx, sy, out));
    const player = world.tanks[0];
    if (cmd._stick) {
      const m = Math.hypot(cmd._stickX, cmd._stickY) || 1;
      cmd.aimX = player.x + (cmd._stickX / m) * 320;
      cmd.aimY = player.y + (cmd._stickY / m) * 320;
    }
    if (world.tanks[0].alive) world.time += dt;
    world.evN = 0;
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 4) {
      step(world, STEP, cmd);
      acc -= STEP;
      n++;
    }
    soundsFrom(world);
    eatEvents(world, view);
    ui.sync(world, dt);
  } else if (phase === "pause" && world) {
    ui.sync(world, dt);
  }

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

  if (phase === "title" || !world) {
    const stage = document.getElementById("title-stage");
    const rect = stage.getBoundingClientRect();
    drawTitlePlate(ctx, view, rect, now / 1000);
  } else {
    drawWorld(ctx, view, world, dt || STEP);
  }

  requestAnimationFrame(frame);
}

document.addEventListener("pointerdown", () => audioResume(), { once: false });

if (params.has("debug")) {
  window.TW = {
    award(xp) {
      if (world) debugAward(world, xp);
    },
    kill() {
      if (world) debugKill(world);
    },
    get world() {
      return world;
    },
  };
}

requestAnimationFrame(frame);
