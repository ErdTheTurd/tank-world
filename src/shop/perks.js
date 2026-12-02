/**
 * Bench perks. Permanent tiers cap near +24%. Consumables last one run.
 * The packed integer is what a room presence carries. Coin gain stays local.
 */

export const PERK_STATS = ["hp", "regen", "dmg", "reload", "move", "xp", "start"];
export const RUN_IDS = ["bubble", "study", "spare", "magnet"];
const STARTS = [0, 5, 10, 15];

export const PERKS = [
  { id: "hp", name: "Plate", stat: "max health", base: 100, step: 0.08, prices: [250, 700, 1800], digits: 0 },
  { id: "regen", name: "Mend", stat: "regen", base: 5.55, step: 0.08, prices: [250, 700, 1800], digits: 2 },
  { id: "dmg", name: "Punch", stat: "shell damage", base: 17, step: 0.08, prices: [280, 760, 1900], digits: 1 },
  { id: "reload", name: "Crank", stat: "reload seconds", base: 0.58, step: 0.08, prices: [280, 760, 1900], digits: 2, lower: true },
  { id: "move", name: "Stride", stat: "move", base: 208, step: 0.08, prices: [250, 700, 1800], digits: 0 },
  { id: "xp", name: "Study", stat: "experience", base: 100, step: 0.08, prices: [300, 800, 2000], digits: 0, suffix: "%" },
  { id: "coins", name: "Purse", stat: "coin gain", base: 100, step: 0.08, prices: [300, 800, 2000], digits: 0, suffix: "%", local: true },
  { id: "start", name: "Head start", stat: "starting level", prices: [400, 1000, 2500], levels: [5, 10, 15] },
];

export const RUNS = [
  { id: "bubble", name: "Bubble", price: 80, blurb: "The first hit after you roll out lands on the ink, not on you." },
  { id: "study", name: "Double study", price: 120, blurb: "For sixty seconds, experience counts twice." },
  { id: "spare", name: "Spare hull", price: 160, blurb: "Once, when you would scatter, you keep half the scratch and roll on." },
  { id: "magnet", name: "Magnet", price: 100, blurb: "A stone that breaks near you leaves a crumb of experience." },
];

export const TURRETS = [
  { id: "quill", name: "Quill", price: 600, blurb: "A long nib of our own. Shells leave 12% faster." },
  { id: "stamp", name: "Stamp", price: 600, blurb: "A short block. Shells hit 12% harder." },
];

const perkById = Object.create(null);
for (let i = 0; i < PERKS.length; i++) perkById[PERKS[i].id] = PERKS[i];
const runById = Object.create(null);
for (let i = 0; i < RUNS.length; i++) runById[RUNS[i].id] = RUNS[i];
const turretById = Object.create(null);
for (let i = 0; i < TURRETS.length; i++) turretById[TURRETS[i].id] = TURRETS[i];

export function perkDef(id) {
  return perkById[id] || null;
}
export function runDef(id) {
  return runById[id] || null;
}
export function turretDef(id) {
  return turretById[id] || null;
}

export function freshPerkState() {
  return {
    perks: { hp: 0, regen: 0, dmg: 0, reload: 0, move: 0, xp: 0, coins: 0, start: 0 },
    armed: { bubble: 0, study: 0, spare: 0, magnet: 0 },
    turrets: [],
    turret: "",
  };
}

export function packPerk(state) {
  const src = state || freshPerkState();
  let code = 0;
  for (let i = 0; i < PERK_STATS.length; i++) {
    const tier = src.perks && src.perks[PERK_STATS[i]] ? src.perks[PERK_STATS[i]] : 0;
    code |= (tier & 3) << (i * 2);
  }
  for (let i = 0; i < RUN_IDS.length; i++) {
    if (src.armed && src.armed[RUN_IDS[i]]) code |= 1 << (14 + i);
  }
  const turret = src.turret === "quill" ? 1 : src.turret === "stamp" ? 2 : 0;
  code |= (turret & 3) << 18;
  return code;
}

export function unpackPerk(code) {
  const n = code | 0;
  const tier = (i) => (n >>> (i * 2)) & 3;
  const gun = (n >>> 18) & 3;
  return {
    hp: tier(0) * 0.08,
    regen: tier(1) * 0.08,
    dmg: tier(2) * 0.08,
    reload: tier(3) * 0.08,
    move: tier(4) * 0.08,
    xp: tier(5) * 0.08,
    startLevel: STARTS[tier(6)] || 0,
    bubble: (n >>> 14) & 1,
    study: (n >>> 15) & 1,
    spare: (n >>> 16) & 1,
    magnet: (n >>> 17) & 1,
    turret: gun === 1 ? "quill" : gun === 2 ? "stamp" : "",
  };
}

export function formatPerk(def, tier) {
  const t = Math.max(0, tier | 0);
  if (def.levels) {
    const now = t ? def.levels[t - 1] : 1;
    const next = t < 3 ? def.levels[t] : now;
    return { now, next, maxed: t >= 3, price: t < 3 ? def.prices[t] : 0 };
  }
  const mult = 1 + def.step * t;
  const nextMult = 1 + def.step * Math.min(3, t + 1);
  const value = (m) => {
    const raw = def.lower ? def.base / m : def.base * m;
    const n = def.digits ? raw.toFixed(def.digits) : String(Math.round(raw));
    return n + (def.suffix || "");
  };
  return { now: value(mult), next: value(t >= 3 ? mult : nextMult), maxed: t >= 3, price: t < 3 ? def.prices[t] : 0 };
}
