/** Keyboard, mouse, and the two thumb sticks. Writes a command the sim already understands. */

const AIM = { x: 0, y: 0 };

export function createInput(canvas) {
  const keys = Object.create(null);
  const state = {
    mx: 0,
    my: 0,
    overCanvas: false,
    mouse: false,
    auto: false,
    upgrade: -1,
    classKey: -1,
    respawn: false,
    pause: false,
    left: null,
    right: null,
  };

  const tap = (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return false;
    return true;
  };

  window.addEventListener("keydown", (e) => {
    if (!tap(e)) return;
    keys[e.key.toLowerCase()] = true;
    if (e.key === " " || e.key.startsWith("Arrow")) e.preventDefault();
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= "8") state.upgrade = Number(k) - 1;
    else if (k === "z") state.classKey = 0;
    else if (k === "x") state.classKey = 1;
    else if (k === "c") state.classKey = 2;
    else if (k === "f") state.auto = !state.auto;
    else if (k === "enter") state.respawn = true;
    else if (k === "escape" || k === "p") state.pause = true;
  });
  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });
  window.addEventListener("blur", () => {
    for (const k in keys) keys[k] = false;
    state.mouse = false;
    state.left = null;
    state.right = null;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    state.mx = e.clientX;
    state.my = e.clientY;
    state.overCanvas = true;
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return;
    if (e.button === 0) state.mouse = true;
    state.mx = e.clientX;
    state.my = e.clientY;
  });
  window.addEventListener("pointerup", (e) => {
    if (e.pointerType !== "touch" && e.button === 0) state.mouse = false;
  });
  canvas.addEventListener("pointerleave", () => {
    state.overCanvas = false;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  const bindZone = (zone, which) => {
    const end = (e) => {
      const cur = state[which];
      if (!cur || cur.id !== e.pointerId) return;
      state[which] = null;
    };
    zone.addEventListener("pointerdown", (e) => {
      zone.setPointerCapture(e.pointerId);
      state[which] = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
      e.preventDefault();
    });
    zone.addEventListener("pointermove", (e) => {
      const cur = state[which];
      if (!cur || cur.id !== e.pointerId) return;
      let dx = e.clientX - cur.ox;
      let dy = e.clientY - cur.oy;
      const m = Math.hypot(dx, dy);
      const max = 46;
      if (m > max) {
        dx = (dx / m) * max;
        dy = (dy / m) * max;
      }
      cur.dx = dx;
      cur.dy = dy;
    });
    zone.addEventListener("pointerup", end);
    zone.addEventListener("pointercancel", end);
  };

  return {
    state,
    bindZone,
    setAuto(on) {
      state.auto = on;
    },
    sample(cmd, screenToWorld) {
      let mx = 0;
      let my = 0;
      if (keys["w"] || keys["arrowup"]) my -= 1;
      if (keys["s"] || keys["arrowdown"]) my += 1;
      if (keys["a"] || keys["arrowleft"]) mx -= 1;
      if (keys["d"] || keys["arrowright"]) mx += 1;
      if (state.left) {
        mx = state.left.dx / 46;
        my = state.left.dy / 46;
      }
      cmd.moveX = mx;
      cmd.moveY = my;

      if (state.right) {
        cmd._stickX = state.right.dx || 1;
        cmd._stickY = state.right.dy || 0;
        cmd._stick = true;
      } else if (screenToWorld) {
        screenToWorld(state.mx, state.my, AIM);
        cmd.aimX = AIM.x;
        cmd.aimY = AIM.y;
        cmd._stick = false;
      } else {
        cmd._stick = false;
      }

      const stickFire = !!(state.right && Math.hypot(state.right.dx, state.right.dy) > 14);
      cmd.fire = state.mouse || state.auto || keys[" "] || stickFire;
      if (state.upgrade >= 0) cmd.upgrade = state.upgrade;
      if (state.classKey >= 0) cmd.classKey = state.classKey;
      if (state.respawn) cmd.respawn = true;
      state.upgrade = -1;
      state.classKey = -1;
      state.respawn = false;
    },
    takePause() {
      const p = state.pause;
      state.pause = false;
      return p;
    },
  };
}
