/** Stall previews. Same pen as the field, drawn once per selection. */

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

function tankAt(ctx, look, x, y, sc) {
  const paint = PAINTS[0];
  const box = hullBox("std");
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  drawTreads(ctx, box.rx, box.ry, 4);
  if (look.decal === "notches") drawTreadNotches(ctx, box.rx, box.ry);
  const hull = getHull("scuff", 0, 1, look.hull);
  ctx.drawImage(hull.canvas, -hull.lw / 2, -hull.lh / 2, hull.lw, hull.lh);
  drawTurret(ctx, paint, 2, 0);
  const barrel = CLASSES.scuff.barrels[0];
  drawBarrel(ctx, barrel, 0);
  if (look.decal === "chevron" || look.decal === "tally") drawDecal(ctx, look.decal, barrel);
  ctx.restore();
}

function trailAt(ctx, style, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  if (style === "dotted") {
    for (let i = 0; i < 6; i++) {
      ctx.globalAlpha = 0.45 + (i % 3) * 0.15;
      ctx.beginPath();
      ctx.arc(-28 + i * 11, Math.sin(i * 1.3) * 3, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === "dashed") {
    ctx.beginPath();
    ctx.setLineDash([7, 6]);
    ctx.moveTo(-34, 2);
    ctx.quadraticCurveTo(0, -6, 34, 1);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (style === "blot") {
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(-24 + i * 16, (i % 2) * 3, 7, 4.2, i * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function scatterAt(ctx, style, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK;
  ctx.fillStyle = style === "burst" ? INK : BONE;
  ctx.lineWidth = 1.2;
  if (style === "scraps") {
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate(i * 0.7);
      ctx.translate(8 + i * 4, (i - 2) * 6);
      ctx.fillRect(-7, -3, 14, 6);
      ctx.strokeRect(-7, -3, 14, 6);
      ctx.restore();
    }
  } else if (style === "ticks") {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
      ctx.lineTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.stroke();
    }
  } else if (style === "burst") {
    ctx.globalAlpha = 0.8;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse((i - 1.5) * 8, (i % 2) * 6 - 3, 8 + i, 5 + (i % 3), i, 0, Math.PI * 2);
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
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  const w = ctx.measureText(label).width;
  if (style === "banner") drawPlateBack(ctx, 0, 0, w);
  ctx.fillText(label, 0, 0);
  if (style === "underline" || style === "brackets") drawPlateMark(ctx, style, 0, 0, w);
  ctx.restore();
}

export function paintThumb(canvas, item) {
  const { ctx, w, h } = fit(canvas);
  const look = { hull: "", decal: "", trail: "", scatter: "", plate: "" };
  look[item.slot] = item.id;
  if (item.slot === "trail") {
    trailAt(ctx, item.id, w * 0.5, h * 0.55);
  } else if (item.slot === "scatter") {
    scatterAt(ctx, item.id, w * 0.5, h * 0.5);
  } else if (item.slot === "plate") {
    plateAt(ctx, item.id, w * 0.5, h * 0.55);
  } else {
    tankAt(ctx, look, w * 0.5, h * 0.58, Math.min(w, h) / 150);
  }
}

export function paintStage(canvas, item, equipped) {
  const { ctx, w, h } = fit(canvas);
  const look = {
    hull: equipped.hull || "",
    decal: equipped.decal || "",
    trail: equipped.trail || "",
    scatter: equipped.scatter || "",
    plate: equipped.plate || "",
  };
  if (item) look[item.slot] = item.id;
  const sc = Math.min(w * 0.42, h * 0.7) / 70;
  tankAt(ctx, look, item && (item.slot === "trail" || item.slot === "scatter" || item.slot === "plate") ? w * 0.32 : w * 0.5, h * 0.58, sc);
  if (look.trail) trailAt(ctx, look.trail, w * 0.72, h * 0.42);
  if (look.scatter) scatterAt(ctx, look.scatter, w * 0.74, h * 0.62);
  if (look.plate) plateAt(ctx, look.plate, w * 0.68, h * 0.22);
}
