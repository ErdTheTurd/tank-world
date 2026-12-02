/**
 * Hand-inked sprites. Outlines are rebuilt with a seeded wobble and cached
 * onto small canvases so the frame loop only blits.
 */

import { CLASSES } from "../sim/classes.js";
import { makeRand } from "../sim/math.js";

export const INK = "#241c15";
export const INK_SOFT = "#5a4a38";
export const PAPER = "#e6d2ac";
export const PAPER_DEEP = "#cbb58a";
export const BONE = "#f4ead8";
export const RUST = "#b15c38";
export const GOLD = "#c8963a";

export const PAINTS = [
  { fill: "#6d7748", dark: "#3e4628", light: "#a3ad76", metal: "#8b8274" },
  { fill: "#b15c38", dark: "#6c3422", light: "#e09a74", metal: "#8c8176" },
  { fill: "#4a6272", dark: "#2c3c48", light: "#8eabbb", metal: "#8a8178" },
  { fill: "#7a4e5c", dark: "#4c2e38", light: "#c4a0aa", metal: "#8a8178" },
  { fill: "#c48a3c", dark: "#7a541e", light: "#e8c57a", metal: "#8a8072" },
  { fill: "#3c4c5c", dark: "#232b34", light: "#8b9bab", metal: "#8e8474" },
  { fill: "#9c3a3a", dark: "#5c2222", light: "#d98980", metal: "#8a756e" },
  { fill: "#2f5580", dark: "#1c334c", light: "#8eb0d0", metal: "#7e8790" },
];

const SHAPE_FILL = [
  null,
  { fill: "#e4c78a", dark: "#b08a48", light: "#f3e2bc", ink: "#6a5030" },
  { fill: "#c4623c", dark: "#8a3c24", light: "#e29a68", ink: "#4a2418" },
  { fill: "#8d8472", dark: "#5c564c", light: "#d2c8b4", ink: "#3a342c" },
  { fill: "#3e4a58", dark: "#232a32", light: "#d7b15a", ink: "#1c2228" },
];

const hullCache = new Map();
const shapeCache = new Map();
let shellSprite = null;
let paperCanvas = null;
let stains = null;
let doodles = null;

function blob(ctx, cx, cy, rx, ry, seed, wobble, n) {
  const rnd = makeRand(seed);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const j = 1 + (rnd() - 0.5) * wobble;
    pts.push([cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * (0.92 + rnd() * 0.16)]);
  }
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % n];
    const mx = (p0[0] + p1[0]) / 2;
    const my = (p0[1] + p1[1]) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.quadraticCurveTo(p0[0], p0[1], mx, my);
  }
  ctx.closePath();
}

function jitterRect(ctx, x, y, w, h, seed, amp) {
  const rnd = makeRand(seed);
  const j = () => (rnd() - 0.5) * amp;
  const r = Math.min(8, h * 0.35);
  ctx.beginPath();
  ctx.moveTo(x + r + j(), y + j());
  ctx.lineTo(x + w - r + j(), y + j());
  ctx.quadraticCurveTo(x + w + j(), y + j(), x + w + j(), y + r + j());
  ctx.lineTo(x + w + j(), y + h - r + j());
  ctx.quadraticCurveTo(x + w + j(), y + h + j(), x + w - r + j(), y + h + j());
  ctx.lineTo(x + r + j(), y + h + j());
  ctx.quadraticCurveTo(x + j(), y + h + j(), x + j(), y + h - r + j());
  ctx.lineTo(x + j(), y + r + j());
  ctx.quadraticCurveTo(x + j(), y + j(), x + r + j(), y + j());
  ctx.closePath();
}

function strokeInk(ctx, width) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}

function fillAndInk(ctx, fill, light, width) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = light;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = width + 1.6;
  ctx.stroke();
  ctx.restore();
  strokeInk(ctx, width);
}

export function hullBox(hull) {
  if (hull === "wide") return { rx: 34, ry: 26 };
  if (hull === "sleek") return { rx: 33, ry: 16 };
  return { rx: 30, ry: 20 };
}

function paintHull(ctx, cls, paint, variant) {
  const rnd = makeRand(variant * 17 + cls.id.length * 13 + 4);
  const box = hullBox(cls.hull);
  const cx = 90;
  const cy = 75;
  jitterRect(ctx, cx - box.rx, cy - box.ry, box.rx * 2, box.ry * 2, 20 + variant * 9, 2.4);
  fillAndInk(ctx, paint.fill, paint.light, 2.1);

  // Front glacis, so the nose reads before the barrel does.
  ctx.beginPath();
  ctx.moveTo(cx + box.rx - 10, cy - box.ry + 4);
  ctx.lineTo(cx + box.rx - 2, cy);
  ctx.lineTo(cx + box.rx - 10, cy + box.ry - 4);
  ctx.closePath();
  ctx.fillStyle = paint.dark;
  ctx.globalAlpha = 0.35;
  ctx.fill();
  ctx.globalAlpha = 1;

  // A dry-brush lighter patch, off center on purpose.
  blob(ctx, cx - 6, cy - 4, box.rx * 0.42, box.ry * 0.36, 30 + variant, 0.35, 7);
  ctx.fillStyle = paint.light;
  ctx.globalAlpha = 0.28;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Rivets. One of them is scratched out.
  const rivets = [
    [cx - box.rx + 7, cy - box.ry + 6],
    [cx + box.rx - 12, cy - box.ry + 6],
    [cx - box.rx + 7, cy + box.ry - 6],
    [cx + 2, cy + box.ry - 5],
    [cx - 8, cy - box.ry + 6],
  ];
  for (let i = 0; i < rivets.length; i++) {
    if (i === variant % rivets.length) continue;
    const [rx, ry] = rivets[i];
    ctx.beginPath();
    ctx.arc(rx + rnd() * 1.2, ry, 1.7, 0, Math.PI * 2);
    ctx.fillStyle = paint.metal;
    ctx.fill();
    strokeInk(ctx, 0.8);
  }

  // Dent and a scratch.
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy + 6);
  ctx.quadraticCurveTo(cx - 8, cy + 9, cx - 4, cy + 4);
  ctx.strokeStyle = paint.dark;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  blob(ctx, cx + 8, cy + 7, 4, 2.4, 90 + variant, 0.4, 6);
  ctx.fillStyle = paint.dark;
  ctx.globalAlpha = 0.45;
  ctx.fill();
  ctx.globalAlpha = 1;

  if (cls.spikes) {
    const n = cls.spikes;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.2;
      const inner = box.rx * 0.92;
      const len = 10 + rnd() * 6;
      const px = cx + Math.cos(a) * inner;
      const py = cy + Math.sin(a) * (box.ry * 0.92);
      const ox = Math.cos(a + Math.PI / 2) * 3.2;
      const oy = Math.sin(a + Math.PI / 2) * 3.2;
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy);
      ctx.lineTo(cx + Math.cos(a) * (inner + len), cy + Math.sin(a) * (box.ry + len * 0.55));
      ctx.lineTo(px - ox, py - oy);
      ctx.closePath();
      ctx.fillStyle = paint.dark;
      ctx.fill();
      strokeInk(ctx, 1.3);
    }
  }

  if (cls.perch) {
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy - box.ry + 2);
    ctx.lineTo(cx - 18, cy - box.ry - 12);
    strokeInk(ctx, 1.6);
    ctx.beginPath();
    ctx.arc(cx - 18, cy - box.ry - 13, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = BONE;
    ctx.fill();
    strokeInk(ctx, 1);
    if (cls.perch > 1) {
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + box.ry - 2);
      ctx.lineTo(cx - 6, cy + box.ry + 11);
      strokeInk(ctx, 1.6);
    }
  }

  // Plating line on the heavy hulls.
  if (cls.hull === "wide") {
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - box.ry + 3);
    ctx.quadraticCurveTo(cx + 4, cy - 2, cx - 6, cy + box.ry - 3);
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

const COLORWAYS = {
  soot: { fill: "#3a342c", dark: "#1e1a16", light: "#8d8274", metal: "#6e675e" },
  bone: { fill: "#efe2c8", dark: "#b6a78a", light: "#f7f1e4", metal: "#8a8176" },
  moss: { fill: "#55643a", dark: "#2e3a20", light: "#a3b07a", metal: "#7c7668" },
};

function paintPattern(ctx, id, cls) {
  const box = hullBox(cls.hull);
  const cx = 90;
  const cy = 75;
  ctx.save();
  jitterRect(ctx, cx - box.rx + 5, cy - box.ry + 4, box.rx * 2 - 10, box.ry * 2 - 8, 21, 1.1);
  ctx.clip();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1;
  ctx.lineCap = "round";
  if (id === "ruled") {
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3.6;
    for (let y = cy - box.ry + 8; y < cy + box.ry - 2; y += 7.2) {
      const wob = Math.sin(y * 0.9) * 0.8;
      ctx.beginPath();
      ctx.moveTo(cx - box.rx + 4, y);
      ctx.quadraticCurveTo(cx, y + wob, cx + box.rx - 4, y - wob * 0.4);
      ctx.stroke();
    }
  } else if (id === "hatch") {
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3.3;
    ctx.beginPath();
    for (let i = -3; i <= 3; i++) {
      const o = i * 12;
      const j = Math.sin(i * 1.7) * 1.6;
      ctx.moveTo(cx - box.rx + 1, cy + o + j);
      ctx.lineTo(cx + box.rx - 1, cy + o - 20 - j);
      ctx.moveTo(cx - box.rx + 1, cy + o - j);
      ctx.lineTo(cx + box.rx - 1, cy + o + 20 + j);
    }
    ctx.stroke();
  } else if (id === "stipple") {
    const rnd = makeRand(77);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 48; i++) {
      const x = cx - box.rx + 6 + rnd() * (box.rx * 2 - 12);
      const y = cy - box.ry + 5 + rnd() * (box.ry * 2 - 10);
      const rad = 2.2 + rnd() * 1.5;
      ctx.beginPath();
      if (rnd() < 0.25) {
        ctx.moveTo(x - rad, y);
        ctx.lineTo(x + rad * 0.6, y + rad * 0.8);
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else {
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (id === "margin") {
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3.4;
    ctx.strokeRect(cx - box.rx + 7, cy - box.ry + 6, box.rx * 2 - 14, box.ry * 2 - 12);
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.85;
    ctx.strokeRect(cx - box.rx + 12, cy - box.ry + 10, box.rx * 2 - 24, box.ry * 2 - 20);
  }
  ctx.restore();
}

function hullFinish(skin) {
  if (COLORWAYS[skin] || skin === "ruled" || skin === "hatch" || skin === "stipple" || skin === "margin") return skin;
  return "";
}

export function getHull(classId, paintIndex, variant, skin) {
  const finish = hullFinish(skin);
  const key = classId + ":" + paintIndex + ":" + (variant % 3) + ":" + finish;
  const hit = hullCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  const lw = 180;
  const lh = 150;
  canvas.width = lw * 2;
  canvas.height = lh * 2;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  const base = PAINTS[paintIndex] || PAINTS[0];
  const cls = CLASSES[classId];
  paintHull(ctx, cls, COLORWAYS[skin] || base, variant % 3);
  if (skin === "ruled" || skin === "hatch" || skin === "stipple" || skin === "margin") paintPattern(ctx, skin, cls);
  const sprite = { canvas, lw, lh };
  hullCache.set(key, sprite);
  return sprite;
}

function inkMark(ctx) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = RUST;
  ctx.lineWidth = 3.6;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawDecal(ctx, id, barrel, recoil) {
  if (!barrel) return;
  const known = id === "chevron" || id === "tally" || id === "ring" || id === "cross" || id === "rivets";
  if (!known) return;
  const len = barrel.length;
  ctx.save();
  ctx.translate(0, barrel.oy || 0);
  ctx.rotate(barrel.angle || 0);
  ctx.translate(-(recoil || 0) * 5, 0);
  if (id === "chevron") {
    for (let n = 0; n < 2; n++) {
      const x = len * 0.4 + n * 12;
      ctx.beginPath();
      ctx.moveTo(x, -9);
      ctx.lineTo(x + 13, 0);
      ctx.lineTo(x, 9);
      inkMark(ctx);
    }
  } else if (id === "tally") {
    const x0 = len * 0.22;
    for (let i = 0; i < 5; i++) {
      const x = x0 + i * 5.8;
      ctx.beginPath();
      ctx.moveTo(x, -8);
      ctx.lineTo(x + 2.4, 8);
      inkMark(ctx);
    }
  } else if (id === "ring") {
    ctx.beginPath();
    ctx.arc(len * 0.72, 0, 7, 0, Math.PI * 2);
    inkMark(ctx);
  } else if (id === "cross") {
    const x = len * 0.55;
    ctx.beginPath();
    ctx.moveTo(x - 6, -6);
    ctx.lineTo(x + 6, 6);
    ctx.moveTo(x - 6, 6);
    ctx.lineTo(x + 6, -6);
    inkMark(ctx);
  } else {
    const x0 = len * 0.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(x0 + i * 7, (i - 1) * 3.2, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = RUST;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawTurretMark(ctx, id, barrel) {
  if (!barrel || (id !== "quill" && id !== "stamp")) return;
  ctx.save();
  ctx.translate(0, barrel.oy || 0);
  ctx.rotate(barrel.angle || 0);
  ctx.strokeStyle = INK;
  ctx.fillStyle = "#5c5146";
  ctx.lineCap = "round";
  if (id === "quill") {
    ctx.beginPath();
    ctx.moveTo(barrel.length - 2, 0);
    ctx.lineTo(barrel.length + 18, 0);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(barrel.length + 18, 0);
    ctx.lineTo(barrel.length + 12, -2.4);
    ctx.lineTo(barrel.length + 12, 2.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillRect(6, -7, 14, 14);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(6, -7, 14, 14);
  }
  ctx.restore();
}

export function drawTreadNotches(ctx, rx, ry) {
  const len = rx * 0.78;
  const wid = Math.max(8, ry * 0.34);
  ctx.save();
  ctx.lineJoin = "round";
  for (let side = -1; side <= 1; side += 2) {
    const y = side * (ry + wid * 0.55);
    for (let i = -2; i <= 2; i++) {
      const x = i * (len * 0.34);
      const h = wid * 0.95;
      ctx.beginPath();
      ctx.moveTo(x - 2.2, y - h * 0.42);
      ctx.lineTo(x + 4.2, y - h * 0.12);
      ctx.lineTo(x + 2.6, y + h * 0.46);
      ctx.lineTo(x - 3.4, y + h * 0.16);
      ctx.closePath();
      ctx.fillStyle = BONE;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawPlateBack(ctx, x, y, textWidth) {
  const w = Math.min(168, textWidth + 16);
  const top = y - 14;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, top + 1);
  ctx.lineTo(x + w / 2 + 2, top);
  ctx.lineTo(x + w / 2 - 1, y + 5);
  ctx.lineTo(x - w / 2 + 3, y + 4);
  ctx.closePath();
  ctx.fillStyle = BONE;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

export function drawPlateMark(ctx, id, x, y, textWidth) {
  const half = Math.min(84, textWidth / 2 + 4);
  ctx.beginPath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.25;
  ctx.lineCap = "round";
  if (id === "underline") {
    ctx.moveTo(x - half, y + 3);
    ctx.quadraticCurveTo(x, y + 7, x + half, y + 2);
    ctx.stroke();
  } else if (id === "brackets") {
    const top = y - 13;
    const bot = y + 4;
    ctx.moveTo(x - half + 5, top);
    ctx.lineTo(x - half, top);
    ctx.lineTo(x - half, bot);
    ctx.lineTo(x - half + 5, bot);
    ctx.moveTo(x + half - 5, top);
    ctx.lineTo(x + half, top);
    ctx.lineTo(x + half, bot);
    ctx.lineTo(x + half - 5, bot);
    ctx.stroke();
  } else if (id === "nameticks") {
    const top = y - 16;
    ctx.moveTo(x - 8, top);
    ctx.lineTo(x - 8, top + 5);
    ctx.moveTo(x, top - 2);
    ctx.lineTo(x, top + 5);
    ctx.moveTo(x + 8, top);
    ctx.lineTo(x + 8, top + 5);
    ctx.stroke();
  } else if (id === "namebox") {
    ctx.strokeRect(x - half - 2, y - 15, half * 2 + 4, 20);
  } else if (id === "ribbon") {
    ctx.moveTo(x - half, y + 3);
    ctx.quadraticCurveTo(x, y + 6, x + half - 6, y + 2);
    ctx.lineTo(x + half + 2, y - 3);
    ctx.stroke();
  }
}

function stonePath(ctx, rad, seed, n, squash) {
  const rnd = makeRand(seed);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.15;
    const j = 0.62 + rnd() * 0.58;
    const x = Math.cos(a) * rad * j;
    const y = Math.sin(a) * rad * squash * (0.7 + rnd() * 0.45);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function paintShape(ctx, type, variant) {
  const pal = SHAPE_FILL[type];
  const rnd = makeRand(100 + type * 20 + variant * 7);
  if (type === 4) {
    jitterRect(ctx, -70, -54, 132, 108, 10 + variant, 4);
    fillAndInk(ctx, pal.fill, pal.light, 2.8);
    jitterRect(ctx, -58, -42, 70, 78, 18 + variant, 2);
    ctx.fillStyle = pal.dark;
    ctx.globalAlpha = 0.28;
    ctx.fill();
    ctx.globalAlpha = 1;
    strokeInk(ctx, 1.2);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-24, -28);
    ctx.lineTo(-4, -6);
    ctx.lineTo(-20, 16);
    ctx.moveTo(16, -30);
    ctx.lineTo(34, -8);
    ctx.lineTo(14, 22);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(42, -16, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = pal.dark;
    ctx.fill();
    strokeInk(ctx, 1.2);
    ctx.fillStyle = GOLD;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-46, 36, 22, 3);
    ctx.fillRect(-40, 42, 10, 2);
    ctx.globalAlpha = 1;
    return;
  }
  const rad = type === 3 ? 98 : type === 1 ? 86 : 92;
  const n = type === 1 ? 8 : type === 2 ? 6 : 10;
  stonePath(ctx, rad, type * 40 + variant * 9 + 2, n, type === 2 ? 0.86 : 0.94);
  fillAndInk(ctx, pal.fill, pal.light, type === 3 ? 2.8 : 2.3);
  blob(ctx, -rad * 0.18, -rad * 0.16, rad * 0.36, rad * 0.24, 80 + variant, 0.4, 7);
  ctx.fillStyle = pal.light;
  ctx.globalAlpha = 0.33;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = type === 3 ? 2.2 : 1.6;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(-rad * 0.2, -rad * 0.05);
  ctx.lineTo(rad * 0.08, rad * 0.16);
  ctx.lineTo(-rad * 0.12, rad * 0.34);
  if (type > 1) {
    ctx.moveTo(rad * 0.15, -rad * 0.2);
    ctx.lineTo(rad * 0.28, rad * 0.05);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  const chip = type === 1 ? 0.42 : 0.28;
  ctx.moveTo(rad * chip, -rad * 0.22);
  ctx.lineTo(rad * (chip + 0.22), -rad * 0.02);
  ctx.lineTo(rad * (chip - 0.02), rad * 0.08);
  ctx.closePath();
  ctx.fillStyle = pal.dark;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  strokeInk(ctx, 1.1);
  for (let i = 0; i < (type === 3 ? 14 : 8); i++) {
    ctx.fillStyle = i % 3 === 0 ? pal.dark : pal.light;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(-rad * 0.45 + rnd() * rad * 0.9, -rad * 0.4 + rnd() * rad * 0.8, rnd() < 0.3 ? 2.4 : 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (type === 2) {
    blob(ctx, 6, 8, 16, 12, 40 + variant, 0.35, 6);
    ctx.fillStyle = "#6a2c1c";
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
    strokeInk(ctx, 1.2);
  }
  if (type === 3) {
    for (let i = 0; i < 5; i++) {
      blob(ctx, -40 + rnd() * 70, -36 + rnd() * 60, 7 + rnd() * 4, 5, 200 + i + variant, 0.45, 6);
      ctx.fillStyle = "#6a7844";
      ctx.globalAlpha = 0.55;
      ctx.fill();
      strokeInk(ctx, 1);
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(-8, 10, 6, 0, Math.PI * 2);
    ctx.fillStyle = pal.dark;
    ctx.fill();
    strokeInk(ctx, 1.2);
  }
}

export function getShape(type, variant) {
  const key = type + ":" + (variant % 4);
  const hit = shapeCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.translate(128, 128);
  paintShape(ctx, type, variant % 4);
  const sprite = { canvas };
  shapeCache.set(key, sprite);
  return sprite;
}

export function drawTurret(ctx, paint, seed, flash) {
  blob(ctx, 2, 0, 13.2, 12, 50 + (seed % 5), 0.14, 9);
  if (flash > 0.15) {
    ctx.fillStyle = BONE;
    ctx.globalAlpha = Math.min(1, flash);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  fillAndInk(ctx, paint.dark, paint.light, 1.7);
  blob(ctx, 1, -1, 5, 4.2, 70 + (seed % 4), 0.22, 7);
  ctx.fillStyle = paint.fill;
  ctx.fill();
  strokeInk(ctx, 1.2);
  ctx.beginPath();
  ctx.moveTo(-2, -1);
  ctx.lineTo(3.4, 1);
  strokeInk(ctx, 1);
}

export function getShell() {
  if (shellSprite) return shellSprite;
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  jitterRect(ctx, 4, 6, 34, 12, 3, 1.4);
  ctx.fillStyle = "#8d8478";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "rgba(244, 234, 216, 0.35)";
  ctx.fillRect(4, 6, 16, 6);
  ctx.restore();
  strokeInk(ctx, 1.6);
  ctx.beginPath();
  ctx.moveTo(22, 7);
  ctx.lineTo(22, 17);
  strokeInk(ctx, 1.3);
  ctx.beginPath();
  ctx.arc(34, 12, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = "#2a241c";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(2, 12);
  ctx.lineTo(8, 9);
  ctx.lineTo(8, 15);
  ctx.closePath();
  ctx.fillStyle = "#5c5146";
  ctx.fill();
  strokeInk(ctx, 1);
  shellSprite = canvas;
  return canvas;
}

export function getPaper() {
  if (paperCanvas) return paperCanvas;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, 256, 256);
  const rnd = makeRand(11);
  for (let i = 0; i < 2200; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const dark = rnd() < 0.55;
    ctx.globalAlpha = 0.03 + rnd() * 0.06;
    ctx.fillStyle = dark ? "#5a4630" : "#fff8ea";
    ctx.fillRect(x, y, rnd() < 0.15 ? 2 : 1, 1);
  }
  ctx.globalAlpha = 0.05;
  ctx.strokeStyle = "#6a5438";
  ctx.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.moveTo(rnd() * 256, rnd() * 256);
    ctx.quadraticCurveTo(rnd() * 256, rnd() * 256, rnd() * 256, rnd() * 256);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  paperCanvas = canvas;
  return canvas;
}

function makeStain(seed, r) {
  const canvas = document.createElement("canvas");
  const s = r * 4;
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d");
  blob(ctx, s / 2, s / 2, r, r * 0.86, seed, 0.28, 10);
  ctx.fillStyle = "rgba(120, 70, 40, 0.07)";
  ctx.fill();
  blob(ctx, s / 2 + 6, s / 2 - 4, r * 0.62, r * 0.5, seed + 1, 0.35, 8);
  ctx.fillStyle = "rgba(90, 50, 30, 0.05)";
  ctx.fill();
  ctx.beginPath();
  blob(ctx, s / 2, s / 2, r * 0.95, r * 0.8, seed + 2, 0.2, 12);
  ctx.strokeStyle = "rgba(80, 50, 30, 0.08)";
  ctx.lineWidth = 3;
  ctx.stroke();
  return canvas;
}

export function getStains() {
  if (stains) return stains;
  stains = [makeStain(4, 70), makeStain(9, 46), makeStain(15, 100)];
  return stains;
}

function makeDoodle(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.62;
  if (kind === 0) {
    ctx.beginPath();
    ctx.moveTo(64, 96);
    ctx.lineTo(64, 28);
    ctx.moveTo(64, 28);
    ctx.lineTo(52, 42);
    ctx.moveTo(64, 28);
    ctx.lineTo(76, 42);
    ctx.stroke();
    ctx.font = "700 14px serif";
    ctx.fillText("N", 78, 40);
  } else if (kind === 1) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      ctx.moveTo(24, 30 + i * 14);
      ctx.quadraticCurveTo(64, 24 + i * 14, 104, 34 + i * 14);
    }
    ctx.stroke();
  } else if (kind === 2) {
    ctx.beginPath();
    ctx.arc(64, 64, 22, 0.2, Math.PI * 1.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(80, 48);
    ctx.lineTo(96, 36);
    ctx.stroke();
  } else if (kind === 3) {
    ctx.beginPath();
    ctx.moveTo(30, 64);
    ctx.lineTo(98, 64);
    ctx.moveTo(64, 30);
    ctx.lineTo(64, 98);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(64, 64, 8, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 4) {
    ctx.strokeRect(28, 36, 72, 48);
    ctx.font = "700 18px serif";
    ctx.fillText("14", 48, 68);
  } else {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      ctx.moveTo(24 + i * 12, 40);
      ctx.lineTo(30 + i * 12, 88);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return canvas;
}

export function getDoodles() {
  if (doodles) return doodles;
  doodles = [0, 1, 2, 3, 4, 5].map(makeDoodle);
  return doodles;
}

export function drawBarrel(ctx, barrel, recoil) {
  const len = barrel.length;
  const w = barrel.width * 0.5;
  const flare = barrel.flare ? 1 + barrel.flare * 0.55 : 1;
  const back = 8 + recoil * (6 + barrel.recoil * 3);
  ctx.save();
  ctx.translate(0, barrel.oy);
  ctx.rotate(barrel.angle);
  ctx.translate(-recoil * 5, 0);
  ctx.beginPath();
  ctx.moveTo(back, -w);
  ctx.lineTo(len - 2, -w * flare);
  ctx.quadraticCurveTo(len + 2, 0, len - 2, w * flare);
  ctx.lineTo(back, w);
  ctx.quadraticCurveTo(back - 3, 0, back, -w);
  ctx.closePath();
  ctx.fillStyle = "#8a8176";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "rgba(255,248,236,0.18)";
  ctx.fillRect(back, -w, len, w);
  ctx.restore();
  strokeInk(ctx, 1.7);
  // Band.
  ctx.beginPath();
  ctx.moveTo(len * 0.55, -w * 0.9);
  ctx.lineTo(len * 0.55, w * 0.9);
  strokeInk(ctx, 1.4);
  // Muzzle.
  ctx.beginPath();
  ctx.arc(len - 1, 0, Math.max(1.4, w * flare * 0.45), 0, Math.PI * 2);
  ctx.fillStyle = "#2a241c";
  ctx.fill();
  ctx.restore();
}

export function drawTreads(ctx, rx, ry, phase) {
  const len = rx * 0.92;
  const wid = Math.max(6, ry * 0.28);
  const offset = (phase * 0.09) % 7;
  for (let side = -1; side <= 1; side += 2) {
    const y = side * (ry + wid * 0.72);
    ctx.save();
    ctx.translate(0, y);
    jitterRect(ctx, -len, -wid / 2, len * 2, wid, 5 + side, 1.3);
    ctx.fillStyle = "#3a342c";
    ctx.fill();
    strokeInk(ctx, 1.4);
    ctx.beginPath();
    ctx.strokeStyle = "#cbbba4";
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.55;
    for (let x = -len + 3 + offset; x < len - 2; x += 7) {
      ctx.moveTo(x, -wid / 2 + 1.5);
      ctx.lineTo(x + 2.2, wid / 2 - 1.5);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

export function drawKite(ctx, angle, flash) {
  ctx.save();
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.quadraticCurveTo(6, -5, 0, -14);
  ctx.quadraticCurveTo(-4, -5, -12, 0);
  ctx.quadraticCurveTo(-4, 5, 0, 14);
  ctx.quadraticCurveTo(6, 5, 18, 0);
  ctx.closePath();
  ctx.fillStyle = flash > 0.2 ? BONE : "#f3e6c8";
  ctx.fill();
  strokeInk(ctx, 1.5);
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(15, 0);
  ctx.moveTo(2, -11);
  ctx.lineTo(2, 11);
  strokeInk(ctx, 1);
  ctx.strokeStyle = RUST;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(-18, 7, -15, 13);
  ctx.stroke();
  ctx.restore();
}

export function drawTrap(ctx, x, y, r, seed, alpha) {
  ctx.save();
  ctx.translate(x, y);
  blob(ctx, 0, 0, r, r * 0.78, seed, 0.34, 9);
  ctx.fillStyle = "rgba(28, 22, 16, " + alpha + ")";
  ctx.fill();
  blob(ctx, r * 0.15, -r * 0.08, r * 0.55, r * 0.4, seed + 3, 0.4, 7);
  ctx.fillStyle = "rgba(28, 22, 16, " + alpha * 0.75 + ")";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-r * 0.1, -r * 0.05, Math.max(2, r * 0.08), 0, Math.PI * 2);
  ctx.fillStyle = "rgba(244, 234, 216, 0.18)";
  ctx.fill();
  ctx.restore();
}

export function drawCracks(ctx, seed, r, hpFrac) {
  if (hpFrac > 0.72) return;
  const rnd = makeRand(seed + 99);
  const lines = hpFrac < 0.36 ? 3 : 1;
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.3;
  for (let i = 0; i < lines; i++) {
    const a = rnd() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15);
    ctx.lineTo(Math.cos(a + 0.4) * r * (0.5 + rnd() * 0.4), Math.sin(a) * r * 0.7);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

let patches = null;

function makePatch(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = 220;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  const rnd = makeRand(70 + kind * 9);
  if (kind === 0) {
    blob(ctx, 110, 80, 90, 58, 4 + kind, 0.35, 9);
    ctx.fillStyle = "rgba(120, 98, 58, 0.28)";
    ctx.fill();
    blob(ctx, 90, 70, 40, 24, 12, 0.4, 7);
    ctx.fillStyle = "rgba(90, 70, 40, 0.1)";
    ctx.fill();
  } else if (kind === 1) {
    blob(ctx, 100, 84, 80, 48, 8, 0.4, 8);
    ctx.fillStyle = "rgba(90, 110, 62, 0.26)";
    ctx.fill();
    ctx.strokeStyle = "rgba(50, 60, 30, 0.25)";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(40 + rnd() * 120, 40 + rnd() * 80);
      ctx.lineTo(40 + rnd() * 120, 40 + rnd() * 80);
      ctx.stroke();
    }
  } else if (kind === 2) {
    ctx.strokeStyle = "rgba(70, 52, 32, 0.28)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(16, 100);
    ctx.quadraticCurveTo(80, 40, 200, 70);
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(30, 112);
    ctx.quadraticCurveTo(90, 60, 190, 88);
    ctx.stroke();
  } else {
    blob(ctx, 110, 80, 70, 50, 15, 0.3, 8);
    ctx.fillStyle = "rgba(150, 90, 60, 0.22)";
    ctx.fill();
    ctx.strokeStyle = "rgba(90, 50, 30, 0.2)";
    ctx.stroke();
  }
  return canvas;
}

export function getPatches() {
  if (patches) return patches;
  patches = [0, 1, 2, 3].map(makePatch);
  return patches;
}

export const FIELD_PATCHES = (() => {
  const rnd = makeRand(44);
  const list = [];
  for (let i = 0; i < 22; i++) {
    list.push({
      kind: i % 4,
      x: 140 + rnd() * 2920,
      y: 140 + rnd() * 2920,
      rot: (rnd() - 0.5) * 1.2,
      s: 0.8 + rnd() * 1.3,
    });
  }
  return list;
})();

export const FIELD_MARKS = (() => {
  const rnd = makeRand(21);
  const marks = [];
  for (let i = 0; i < 26; i++) {
    marks.push({
      kind: i % 6,
      x: 180 + rnd() * 2840,
      y: 180 + rnd() * 2840,
      rot: (rnd() - 0.5) * 0.8,
      s: 0.7 + rnd() * 0.8,
    });
  }
  return marks;
})();

export const FIELD_STAINS = (() => {
  const rnd = makeRand(33);
  const list = [];
  for (let i = 0; i < 9; i++) {
    list.push({
      which: i % 3,
      x: 160 + rnd() * 2880,
      y: 160 + rnd() * 2880,
    });
  }
  return list;
})();
