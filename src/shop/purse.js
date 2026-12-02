/**
 * Coins for one life. Same numbers solo and online.
 * A decent climb to level 10 pays enough for the cheapest ink.
 * The bench's top tiers are many runs beyond that.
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
  const base = 24;
  const scratch = Math.min(140, Math.floor(score / 12));
  const fromKills = Math.min(48, kills * 14);
  const climbed = Math.min(90, (level - 1) * 9);
  const endured = Math.min(48, Math.floor(time / 6));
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
  if (parts.purse) bits.push(parts.purse + " from the purse perk");
  bits.push(parts.base + " for rolling out");
  return bits.join(", ") + ".";
}
