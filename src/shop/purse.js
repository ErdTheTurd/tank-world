/**
 * Coins for one life. Same numbers solo and online.
 * A careful climb to level 10 is a bit over a hundred.
 * Three ordinary lives (about level 6, a minute) buy the cheapest ink.
 */

function whole(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.floor(v);
}

export function coinParts(run) {
  const src = run || {};
  const score = whole(src.score);
  const kills = whole(src.kills);
  const level = Math.max(1, whole(src.level) || 1);
  const time = whole(src.time);
  const base = 10;
  const scratch = Math.min(70, Math.floor(score / 25));
  const fromKills = Math.min(24, kills * 8);
  const climbed = Math.min(36, (level - 1) * 4);
  const endured = Math.min(18, Math.floor(time / 15));
  return {
    base,
    scratch,
    kills: fromKills,
    climbed,
    endured,
    total: base + scratch + fromKills + climbed + endured,
  };
}

export function coinsForRun(run) {
  return coinParts(run).total;
}

export function coinLine(parts) {
  const bits = [];
  if (parts.scratch) bits.push(parts.scratch + " from the scratch");
  if (parts.kills) bits.push(parts.kills + " from kills");
  if (parts.climbed) bits.push(parts.climbed + " from the level");
  if (parts.endured) bits.push(parts.endured + " from the time");
  bits.push(parts.base + " for rolling out");
  return bits.join(", ") + ".";
}
