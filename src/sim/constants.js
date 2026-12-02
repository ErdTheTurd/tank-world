/** Shared numbers for Tank World. Rendering never owns these. */

export const ARENA = 3200;
export const MID = ARENA / 2;
export const CELL = 200;

export const MAX_LEVEL = 45;
export const STAT_CAP = 7;
export const BOT_COUNT = 12;

export const BASE = {
  hp: 100,
  regen: 5.55,
  ram: 15,
  shellSpeed: 540,
  shellDmg: 17,
  pierce: 1,
  reload: 0.58,
  move: 208,
  turn: 7.2,
};

/** Index matches the hotkey, 1 through 8. */
export const STATS = [
  { id: "hull", name: "Hull", hint: "more plate" },
  { id: "mend", name: "Mend", hint: "slow repair" },
  { id: "ram", name: "Ram", hint: "heavier shove" },
  { id: "zip", name: "Zip", hint: "faster shot" },
  { id: "punch", name: "Punch", hint: "harder shot" },
  { id: "bore", name: "Bore", hint: "shots keep going" },
  { id: "crank", name: "Crank", hint: "faster reload" },
  { id: "stride", name: "Stride", hint: "quicker roll" },
];

export const SHAPE_DEFS = [
  null,
  { name: "Pebble", r: 20, hp: 16, xp: 12, resist: 8, touch: 10, count: 120 },
  { name: "Cinder", r: 36, hp: 58, xp: 40, resist: 15, touch: 16, count: 46 },
  { name: "Boulder", r: 58, hp: 190, xp: 140, resist: 28, touch: 26, count: 18 },
  { name: "Standing stone", r: 98, hp: 900, xp: 860, resist: 52, touch: 40, count: 4 },
];

export const EV_SHOT = 1;
export const EV_POP = 2;
export const EV_HURT = 3;
export const EV_DIE = 4;
export const EV_SHATTER = 5;
export const EV_XP = 6;
export const EV_LEVEL = 7;
export const EV_CLASS = 8;

export function xpToNext(level) {
  return (30 + level * 14 + level * level * 1.85) | 0;
}

export const BOT_NAMES = [
  "Bramble",
  "Cinderjack",
  "Mossmoth",
  "Rut",
  "Pell",
  "Harrow",
  "Quill",
  "Soot",
  "Marlow",
  "Vetch",
  "Tallow",
  "Nib",
  "Grogan",
  "Plover",
  "Wick",
  "Husk",
  "Odder",
  "Fenn",
  "Crumb",
  "Lark",
];
