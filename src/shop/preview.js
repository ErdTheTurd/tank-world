/** Stall previews. Cards are still. The stage tank turns and fires. */

import { CLASSES } from "../sim/classes.js";
import {
  BONE,
  INK,
  PAINTS,
  drawBarrel,
  drawDecal,
  drawPlateBack,
  drawPlateMark,
  drawTreadNotches,
  drawTreads,
  drawTurret,
  getHull,
  hullBox,
} from "../render/art.js";

function fit(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 160;
  const h = canvas.clientHeight || 72;
  const pw = Math.max(1, Math.round(w * dpr));
  const ph = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function emptyLook() {
  return { hull: "", decal: "", trail: "", scatter: "", plate: "" };
}

function tankAt(ctx, look, x, y, sc, pose) {
  const body = pose ? pose.body : -0.2;
  const turret = pose ? pose.turret : 0.1;
  const recoil = pose ? pose.recoil : 0;
  const paint = PAINTS[0];
  const box = hullBox("std");
  const barrel = CLASSES.scuff.barrels[0];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.rotate(body);
  drawTreads(ctx, box.rx, box.ry, pose ? pose.track : 4);
  if (look.decal === "notches") drawTreadNotches(ctx, box.rx, box.ry);
  const hull = getHull("scuff", 0, 1, look.hull);
  ctx.drawImage(hull.canvas, -hull.lw / 2, -hull.lh / 2, hull.lw, hull.lh);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.rotate(turret);
  drawTurret(ctx, paint, 2, 0);
  const kick = recoil * 0.15;
  ctx.translate(-recoil, 0);
  drawBarrel(ctx, barrel, kick);
  if (look.decal === "chevron" || look.decal === "tally") drawDecal(ctx, look.decal, barrel, kick);
  ctx.restore();
}

function frameOf(ctx, x, y, w, h) {
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 2, -h / 2);
  ctx.lineTo(w / 2 - 1, -h / 2 + 1);
  ctx.lineTo(w / 2, h / 2 - 1);
  ctx.lineTo(-w / 2 + 1, h / 2);
  ctx.closePath();
  ctx.fillStyle = BONE;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.clip();
}

function finishSwatch(ctx, skin, x, y, w, h) {
  ctx.save();
  frameOf(ctx, x, y, w, h);
  const hull = getHull("scuff", 0, 1, skin);
  const zoom = Math.max(w, h) / 26;
  ctx.scale(zoom, zoom);
  ctx.drawImage(hull.canvas, -hull.lw / 2 + 6, -hull.lh / 2 + 2, hull.lw, hull.lh);
  ctx.restore();
}

function barrelClose(ctx, id, x, y, w, h) {
  ctx.save();
  frameOf(ctx, x, y, w, h);
  const sc = Math.min(w, h) / 28;
  ctx.scale(sc, sc);
  const barrel = CLASSES.scuff.barrels[0];
  ctx.translate(-barrel.length * 0.45, 0);
  drawBarrel(ctx, barrel, 0);
  drawDecal(ctx, id, barrel);
  ctx.restore();
}

function treadClose(ctx, x, y, w, h) {
  ctx.save();
  frameOf(ctx, x, y, w, h);
  ctx.fillStyle = "#2c261f";
  ctx.fillRect(-w / 2, -h / 2, w, h);
  const box = hullBox("std");
  const band = Math.max(8, box.ry * 0.34);
  const sc = Math.min((w * 0.92) / (box.rx * 1.9), (h * 0.78) / (band * 1.6));
  ctx.scale(sc, sc);
  ctx.translate(0, box.ry + band * 0.55);
  drawTreads(ctx, box.rx, box.ry, 3);
  drawTreadNotches(ctx, box.rx, box.ry);
  ctx.restore();
}

function trailStroke(ctx, style, pts) {
  if (!pts.length) return;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineCap = "round";
  ctx.lineWidth = 2.4;
  if (style === "dotted") {
    for (let i = 0; i < pts.length; i++) {
      ctx.globalAlpha = 0.55 + (i % 2) * 0.35;
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === "blot") {
    for (let i = 0; i < pts.length; i++) {
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.ellipse(pts[i].x, pts[i].y, 6, 3.4, i * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === "seed") {
    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.ellipse(pts[i].x, pts[i].y, 4, 2, i, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === "tick") {
    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y - 5);
      ctx.lineTo(pts[i].x, pts[i].y + 5);
      ctx.stroke();
    }
  } else if (style === "twin") {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y - 3);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y - 3);
    ctx.moveTo(pts[0].x, pts[0].y + 3);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 3);
    ctx.stroke();
  } else {
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (style === "dashed") ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function scatterAt(ctx, style, x, y, spread) {
  const s = spread == null ? 1 : spread;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK;
  ctx.fillStyle = style === "burst" ? INK : BONE;
  ctx.lineWidth = 1.4;
  if (style === "scraps") {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.save();
      ctx.translate(Math.cos(a) * 16 * s, Math.sin(a) * 12 * s);
      ctx.rotate(i * 0.7);
      ctx.fillRect(-8, -3.5, 16, 7);
      ctx.strokeRect(-8, -3.5, 16, 7);
      ctx.restore();
    }
  } else if (style === "ticks") {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 6 * s, Math.sin(a) * 6 * s);
      ctx.lineTo(Math.cos(a) * 18 * s, Math.sin(a) * 18 * s);
      ctx.stroke();
    }
  } else if (style === "feathers") {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
      ctx.quadraticCurveTo(Math.cos(a) * 14 * s, Math.sin(a) * 6 * s, Math.cos(a) * 20 * s, Math.sin(a) * 14 * s);
      ctx.stroke();
    }
  } else if (style === "squares") {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.save();
      ctx.translate(Math.cos(a) * 12 * s, Math.sin(a) * 10 * s);
      ctx.rotate(a);
      ctx.fillRect(-4, -4, 8, 8);
      ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();
    }
  } else if (style === "burst") {
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 10 * s, Math.sin(a) * 8 * s, 7 + i, 4.5, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function plateAt(ctx, style, x, y) {
  const label = "Nib  4";
  ctx.save();
  ctx.translate(x, y);
  ctx.font = '600 13px "Atkinson TW", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = INK;
  const w = ctx.measureText(label).width;
  if (style === "banner") drawPlateBack(ctx, 0, 0, w);
  ctx.fillStyle = INK;
  ctx.fillText(label, 0, 0);
  if (style === "underline" || style === "brackets" || style === "nameticks" || style === "namebox" || style === "ribbon") {
    drawPlateMark(ctx, style, 0, 0, w);
  }
  ctx.restore();
}

export function paintThumb(canvas, item) {
  const { ctx, w, h } = fit(canvas);
  const look = emptyLook();
  look[item.slot] = item.id;
  const tankW = w > 168 ? Math.min(h * 0.92, w * 0.28) : Math.min(h * 0.95, w * 0.36);
  tankAt(ctx, look, tankW * 0.62, h * 0.56, tankW / 78);
  const cx = tankW + (w - tankW) * 0.5;
  const cw = Math.max(28, w - tankW - 8);
  const ch = h - 8;
  if (item.slot === "hull") finishSwatch(ctx, item.id, cx, h * 0.5, cw, ch);
  else if (item.slot === "decal" && item.id !== "notches") barrelClose(ctx, item.id, cx, h * 0.5, cw, ch);
  else if (item.id === "notches") treadClose(ctx, cx, h * 0.5, cw, ch);
  else if (item.slot === "trail") {
    const pts = [];
    for (let i = 0; i < 5; i++) pts.push({ x: cx - cw * 0.35 + i * (cw * 0.16), y: h * 0.5 + Math.sin(i) * 2 });
    trailStroke(ctx, item.id, pts);
  } else if (item.slot === "scatter") scatterAt(ctx, item.id, cx, h * 0.5, Math.min(1, ch / 40));
  else if (item.slot === "plate") plateAt(ctx, item.id, cx, h * 0.52);
}

function shellAt(ctx, x, y, ang) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = "#d7c4a2";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 3.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function paintStage(canvas, item, equipped, time, still) {
  const { ctx, w, h } = fit(canvas);
  const look = {
    hull: equipped.hull || "",
    decal: equipped.decal || "",
    trail: equipped.trail || "",
    scatter: equipped.scatter || "",
    plate: equipped.plate || "",
  };
  if (item) look[item.slot] = item.id;
  const t = still ? 0 : time || 0;
  const body = still ? -0.35 : Math.sin(t * 0.75) * 0.5;
  const turret = still ? 0.08 : 0.12 + Math.sin(t * 0.45) * 0.18;
  const cycle = still ? 1 : (t % 1.7) / 1.7;
  const recoil = !still && cycle < 0.1 ? (1 - cycle / 0.1) * 7 : 0;
  const sc = Math.min(w * 0.34, h * 0.72) / 78;
  const tx = w * 0.3;
  const ty = h * 0.58;
  const fly = still ? 0.5 : cycle < 0.08 ? -1 : Math.min(1, (cycle - 0.08) / 0.7);
  if (look.scatter) {
    const burst = still ? 0.65 : (t % 2.6) / 2.6;
    if (burst < 0.62) scatterAt(ctx, look.scatter, tx, ty, 0.35 + burst);
  }
  tankAt(ctx, look, tx, ty, sc, { body, turret, recoil, track: t * 14 });
  if (look.plate) plateAt(ctx, look.plate, tx, ty - 34 * sc - 8);
  if (fly >= 0) {
    const muzzle = 40 * sc;
    const ox = tx + Math.cos(turret) * muzzle;
    const oy = ty + Math.sin(turret) * muzzle;
    const reach = Math.min(w * 0.42, 120);
    const pts = [];
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      const u = fly - (steps - 1 - i) * 0.08;
      if (u < 0) continue;
      pts.push({
        x: ox + Math.cos(turret) * reach * u,
        y: oy + Math.sin(turret) * reach * u,
      });
    }
    trailStroke(ctx, look.trail || "plain", pts);
    if (pts.length) {
      const head = pts[pts.length - 1];
      shellAt(ctx, head.x, head.y, turret);
    }
  }
}

function inkIcon(ctx, id) {
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (id === "hp") {
    ctx.strokeRect(6, 10, 20, 12);
    ctx.beginPath();
    ctx.moveTo(8, 10);
    ctx.lineTo(16, 4);
    ctx.lineTo(26, 10);
    ctx.stroke();
  } else if (id === "regen") {
    ctx.beginPath();
    ctx.moveTo(16, 6);
    ctx.quadraticCurveTo(10, 16, 16, 26);
    ctx.quadraticCurveTo(22, 16, 16, 6);
    ctx.stroke();
  } else if (id === "dmg") {
    ctx.beginPath();
    ctx.ellipse(18, 16, 8, 3.2, 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 18);
    ctx.lineTo(4, 16);
    ctx.lineTo(8, 14);
    ctx.stroke();
  } else if (id === "reload") {
    ctx.beginPath();
    ctx.arc(16, 16, 8, 0.4, Math.PI * 1.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(22, 8);
    ctx.lineTo(24, 14);
    ctx.lineTo(18, 12);
    ctx.stroke();
  } else if (id === "move") {
    ctx.beginPath();
    ctx.moveTo(6, 12);
    ctx.lineTo(26, 12);
    ctx.moveTo(6, 20);
    ctx.lineTo(26, 20);
    ctx.moveTo(10, 9);
    ctx.lineTo(10, 23);
    ctx.moveTo(18, 9);
    ctx.lineTo(18, 23);
    ctx.stroke();
  } else if (id === "xp") {
    ctx.beginPath();
    ctx.moveTo(16, 6);
    ctx.lineTo(16, 26);
    ctx.moveTo(8, 16);
    ctx.lineTo(24, 16);
    ctx.stroke();
  } else if (id === "coins") {
    ctx.beginPath();
    ctx.arc(16, 16, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(13, 12);
    ctx.lineTo(19, 20);
    ctx.moveTo(16, 11);
    ctx.lineTo(16, 21);
    ctx.stroke();
  } else if (id === "start") {
    ctx.beginPath();
    ctx.moveTo(7, 22);
    ctx.lineTo(13, 14);
    ctx.lineTo(19, 18);
    ctx.lineTo(26, 8);
    ctx.stroke();
  } else if (id === "bubble") {
    ctx.beginPath();
    ctx.arc(16, 16, 9, 0.3, Math.PI * 1.8);
    ctx.stroke();
  } else if (id === "study") {
    ctx.beginPath();
    ctx.moveTo(8, 12);
    ctx.lineTo(24, 12);
    ctx.moveTo(8, 20);
    ctx.lineTo(24, 20);
    ctx.stroke();
  } else if (id === "spare") {
    ctx.strokeRect(6, 12, 12, 10);
    ctx.strokeRect(14, 8, 12, 10);
  } else if (id === "magnet") {
    ctx.beginPath();
    ctx.arc(16, 14, 7, Math.PI * 0.1, Math.PI * 0.9, true);
    ctx.moveTo(9, 14);
    ctx.lineTo(9, 22);
    ctx.moveTo(23, 14);
    ctx.lineTo(23, 22);
    ctx.stroke();
  } else if (id === "quill") {
    ctx.beginPath();
    ctx.moveTo(8, 22);
    ctx.lineTo(24, 8);
    ctx.moveTo(24, 8);
    ctx.lineTo(20, 10);
    ctx.lineTo(22, 14);
    ctx.stroke();
  } else if (id === "stamp") {
    ctx.strokeRect(8, 8, 16, 16);
    ctx.beginPath();
    ctx.moveTo(12, 16);
    ctx.lineTo(20, 16);
    ctx.stroke();
  }
}

export function paintPerkIcon(canvas, id) {
  const { ctx, w, h } = fit(canvas);
  ctx.save();
  ctx.translate((w - 32) / 2, (h - 32) / 2);
  inkIcon(ctx, id);
  ctx.restore();
}
