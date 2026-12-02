/**
 * Original hull tree for Tank World.
 * Scuff at the start. A branch at levels 10, 20, and 30.
 * Names, silhouettes, and roles are written for this game.
 */

function barrel(p) {
  return {
    oy: 0,
    angle: 0,
    length: 36,
    width: 8,
    stagger: 0,
    pellets: 1,
    spread: 0,
    jitter: 0.028,
    dmg: 1,
    speed: 1,
    pierce: 1,
    size: 1,
    life: 0.84,
    reload: 1,
    recoil: 1,
    flare: 0,
    ...p,
  };
}

function mods(p) {
  return {
    hp: 1,
    regen: 1,
    ram: 1,
    speed: 1,
    dmg: 1,
    pierce: 1,
    reload: 1,
    move: 1,
    radius: 26,
    turn: 1,
    ...p,
  };
}

export const CLASSES = {
  scuff: {
    id: "scuff",
    name: "Scuff",
    tier: 0,
    flavor: "A dented starter hull. It still rolls.",
    next: ["brace", "longline", "hulker"],
    hull: "std",
    spikes: 0,
    perch: 0,
    barrels: [barrel({})],
    mods: mods({}),
  },
  brace: {
    id: "brace",
    name: "Brace",
    tier: 1,
    flavor: "Two barrels that refuse to take turns politely.",
    next: ["triad", "scatterkettle"],
    hull: "std",
    spikes: 0,
    perch: 0,
    barrels: [
      barrel({ oy: -8, stagger: 0, length: 32, width: 6.5, dmg: 0.78, recoil: 0.7 }),
      barrel({ oy: 8, stagger: 0.5, length: 32, width: 6.5, dmg: 0.78, recoil: 0.7 }),
    ],
    mods: mods({ reload: 0.9, move: 1.05, dmg: 0.96 }),
  },
  longline: {
    id: "longline",
    name: "Longline",
    tier: 1,
    flavor: "A long barrel, and the patience to use it.",
    next: ["needler", "kite"],
    hull: "sleek",
    spikes: 0,
    perch: 0,
    barrels: [
      barrel({
        length: 62,
        width: 5.2,
        dmg: 1.55,
        speed: 1.38,
        pierce: 1.45,
        life: 1.45,
        size: 0.82,
        recoil: 1.7,
        jitter: 0.012,
      }),
    ],
    mods: mods({ reload: 1.72, move: 0.95, turn: 0.72, radius: 25, speed: 1.08 }),
  },
  hulker: {
    id: "hulker",
    name: "Hulker",
    tier: 1,
    flavor: "Extra plate, short temper, shorter cannon.",
    next: ["ramhorn", "pitfall"],
    hull: "wide",
    spikes: 0,
    perch: 0,
    barrels: [
      barrel({
        length: 26,
        width: 13,
        dmg: 1.12,
        speed: 0.84,
        size: 1.28,
        life: 0.68,
        recoil: 1.35,
      }),
    ],
    mods: mods({
      hp: 1.4,
      ram: 1.55,
      regen: 1.18,
      move: 0.84,
      radius: 32,
      turn: 0.68,
      reload: 1.12,
    }),
  },
  triad: {
    id: "triad",
    name: "Triad",
    tier: 2,
    flavor: "Three mouths. One bad mood.",
    next: ["cadence"],
    hull: "std",
    spikes: 0,
    perch: 0,
    barrels: [
      barrel({ angle: -0.32, stagger: 0, length: 30, width: 6, dmg: 0.64, recoil: 0.55 }),
      barrel({ angle: 0, stagger: 0.34, length: 34, width: 6.5, dmg: 0.64, recoil: 0.55 }),
      barrel({ angle: 0.32, stagger: 0.67, length: 30, width: 6, dmg: 0.64, recoil: 0.55 }),
    ],
    mods: mods({ reload: 0.88, move: 1.03 }),
  },
  scatterkettle: {
    id: "scatterkettle",
    name: "Scatterkettle",
    tier: 2,
    flavor: "Boils a fistful of shot and tips the kettle.",
    next: ["hailspit"],
    hull: "std",
    spikes: 0,
    perch: 0,
    barrels: [
      barrel({
        length: 22,
        width: 15,
        flare: 1,
        pellets: 6,
        spread: 0.7,
        dmg: 0.32,
        pierce: 0.55,
        size: 0.7,
        life: 0.4,
        speed: 0.96,
        recoil: 1.45,
        jitter: 0.02,
      }),
    ],
    mods: mods({ reload: 1.08, move: 1.02 }),
  },
  needler: {
    id: "needler",
    name: "Needler",
    tier: 2,
    flavor: "A thin bolt that keeps going after the hole is made.",
    next: ["lancer"],
    hull: "sleek",
    spikes: 0,
    perch: 0,
    barrels: [
      barrel({
        length: 70,
        width: 3.4,
        dmg: 1.05,
        speed: 1.72,
        pierce: 2.15,
        size: 0.58,
        life: 1.2,
        recoil: 1.15,
        jitter: 0.008,
      }),
    ],
    mods: mods({ reload: 1.22, move: 0.98, turn: 0.8, pierce: 1.15, radius: 24 }),
  },
  kite: {
    id: "kite",
    name: "Kite",
    tier: 2,
    flavor: "Sends up a paper kite that bites.",
    next: ["rookery"],
    hull: "sleek",
    spikes: 0,
    perch: 1,
    barrels: [barrel({ length: 34, width: 6, dmg: 0.72, recoil: 0.8 })],
    drones: { count: 1, orbit: 108, dmg: 0.46, reload: 0.82, hp: 42, range: 380 },
    mods: mods({ move: 1.07, hp: 0.94, radius: 25, reload: 1.05 }),
  },
  ramhorn: {
    id: "ramhorn",
    name: "Ramhorn",
    tier: 2,
    flavor: "Horns first. The gun is mostly for show.",
    next: ["ironhide"],
    hull: "wide",
    spikes: 8,
    perch: 0,
    barrels: [
      barrel({ length: 16, width: 7, dmg: 0.38, life: 0.42, speed: 0.8, recoil: 0.4 }),
    ],
    mods: mods({ hp: 1.48, ram: 2.2, move: 1.12, radius: 33, regen: 1.12, dmg: 0.55, turn: 0.9 }),
  },
  pitfall: {
    id: "pitfall",
    name: "Pitfall",
    tier: 2,
    flavor: "Leaves wet ink where you wish you had not stepped.",
    next: ["quagmire"],
    hull: "wide",
    spikes: 0,
    perch: 0,
    barrels: [barrel({ length: 30, width: 8, dmg: 0.74 })],
    traps: { every: 2.05, max: 5, r: 40, dps: 30, slow: 0.6, life: 8.5 },
    mods: mods({ hp: 1.14, move: 0.95, radius: 29, reload: 1.05 }),
  },
  cadence: {
    id: "cadence",
    name: "Cadence",
    tier: 3,
    flavor: "Five barrels, fired like a drummer who will not stop.",
    next: null,
    hull: "std",
    spikes: 0,
    perch: 0,
    barrels: [
      barrel({ angle: -0.22, oy: -11, stagger: 0, length: 28, width: 5, dmg: 0.44, recoil: 0.4 }),
      barrel({ angle: -0.1, oy: -5.5, stagger: 0.2, length: 31, width: 5, dmg: 0.44, recoil: 0.4 }),
      barrel({ angle: 0, oy: 0, stagger: 0.4, length: 34, width: 5.4, dmg: 0.48, recoil: 0.45 }),
      barrel({ angle: 0.1, oy: 5.5, stagger: 0.6, length: 31, width: 5, dmg: 0.44, recoil: 0.4 }),
      barrel({ angle: 0.22, oy: 11, stagger: 0.8, length: 28, width: 5, dmg: 0.44, recoil: 0.4 }),
    ],
    mods: mods({ reload: 0.78, move: 1.02 }),
  },
  hailspit: {
    id: "hailspit",
    name: "Hailspit",
    tier: 3,
    flavor: "A mouthful of gravel, delivered up close.",
    next: null,
    hull: "std",
    spikes: 0,
    perch: 0,
    barrels: [
      barrel({
        length: 20,
        width: 18,
        flare: 1,
        pellets: 10,
        spread: 0.95,
        dmg: 0.26,
        pierce: 0.48,
        size: 0.62,
        life: 0.36,
        speed: 1.02,
        recoil: 1.6,
      }),
    ],
    mods: mods({ reload: 0.92, move: 1.04, hp: 1.05 }),
  },
  lancer: {
    id: "lancer",
    name: "Lancer",
    tier: 3,
    flavor: "One long iron tooth. It goes through the room.",
    next: null,
    hull: "sleek",
    spikes: 0,
    perch: 0,
    barrels: [
      barrel({
        length: 78,
        width: 4.2,
        dmg: 2.25,
        speed: 1.82,
        pierce: 2.8,
        size: 0.7,
        life: 1.55,
        recoil: 1.9,
        jitter: 0.006,
      }),
    ],
    mods: mods({ reload: 1.62, move: 0.97, turn: 0.7, radius: 25, pierce: 1.2 }),
  },
  rookery: {
    id: "rookery",
    name: "Rookery",
    tier: 3,
    flavor: "Two kites now, and they share a grudge.",
    next: null,
    hull: "sleek",
    spikes: 0,
    perch: 2,
    barrels: [barrel({ length: 30, width: 6, dmg: 0.62 })],
    drones: { count: 2, orbit: 124, dmg: 0.42, reload: 0.74, hp: 48, range: 400 },
    mods: mods({ move: 1.06, hp: 1.02, radius: 26, reload: 1.08 }),
  },
  ironhide: {
    id: "ironhide",
    name: "Ironhide",
    tier: 3,
    flavor: "Plates on plates. It heals while it leans on you.",
    next: null,
    hull: "wide",
    spikes: 10,
    perch: 0,
    barrels: [barrel({ length: 18, width: 8, dmg: 0.32, life: 0.4, speed: 0.78 })],
    mods: mods({
      hp: 1.9,
      ram: 2.45,
      regen: 1.75,
      move: 0.94,
      radius: 35,
      dmg: 0.45,
      turn: 0.62,
    }),
  },
  quagmire: {
    id: "quagmire",
    name: "Quagmire",
    tier: 3,
    flavor: "The ground gives up. You should too.",
    next: null,
    hull: "wide",
    spikes: 0,
    perch: 0,
    barrels: [
      barrel({
        length: 24,
        width: 11,
        flare: 0.6,
        pellets: 3,
        spread: 0.28,
        dmg: 0.4,
        life: 0.55,
      }),
    ],
    traps: { every: 1.7, max: 7, r: 56, dps: 38, slow: 0.48, life: 11 },
    mods: mods({ hp: 1.28, regen: 1.2, move: 0.92, radius: 31 }),
  },
};

export const CLASS_LIST = Object.keys(CLASSES);

export function preferRange(classId) {
  switch (classId) {
    case "longline":
      return 500;
    case "needler":
      return 540;
    case "lancer":
      return 580;
    case "ramhorn":
      return 34;
    case "ironhide":
      return 38;
    case "scatterkettle":
      return 200;
    case "hailspit":
      return 170;
    case "pitfall":
      return 280;
    case "quagmire":
      return 250;
    case "kite":
    case "rookery":
      return 320;
    default:
      return 260;
  }
}

export function fireRange(classId) {
  switch (classId) {
    case "hailspit":
    case "scatterkettle":
      return 250;
    case "lancer":
    case "needler":
    case "longline":
      return 780;
    case "ramhorn":
    case "ironhide":
      return 160;
    default:
      return 520;
  }
}

export function fireTolerance(classId) {
  if (classId === "hailspit" || classId === "scatterkettle") return 0.75;
  if (classId === "ramhorn" || classId === "ironhide") return 0.6;
  if (classId === "lancer" || classId === "needler" || classId === "longline") return 0.16;
  return 0.32;
}
