/**
 * Cosmetic catalog. Order inside a slot is the network index.
 * Do not reorder an item; append new ones. Index 0 means nothing equipped.
 * Five slots, three bits each, packed into one integer.
 */

export const SLOTS = ["hull", "decal", "trail", "scatter", "plate"];

export const GROUPS = [
  { slot: "hull", title: "Hull ink" },
  { slot: "decal", title: "Barrel and tread" },
  { slot: "trail", title: "Shell trails" },
  { slot: "scatter", title: "When you scatter" },
  { slot: "plate", title: "Nameplate" },
];

export const ITEMS = [
  { id: "soot", slot: "hull", name: "Soot wash", price: 150, blurb: "The hull dipped in the ink pot and left to dry." },
  { id: "bone", slot: "hull", name: "Bone ink", price: 150, blurb: "A pale sheet. The outline is still the same pen." },
  { id: "moss", slot: "hull", name: "Moss blot", price: 240, blurb: "The green that sits on the north side of a stone." },
  { id: "ruled", slot: "hull", name: "Ruled sheet", price: 220, blurb: "Lines, as if someone meant to write a letter on you." },
  { id: "hatch", slot: "hull", name: "Hatch", price: 340, blurb: "Crossed strokes, pressed in while the ink was wet." },
  { id: "stipple", slot: "hull", name: "Stipple", price: 420, blurb: "Newsprint dots, each one put down by hand." },
  { id: "chevron", slot: "decal", name: "Chevron", price: 150, blurb: "A bent mark on the barrel. It does not sight any better." },
  { id: "tally", slot: "decal", name: "Tally", price: 240, blurb: "Five scratches along the barrel. They count nothing." },
  { id: "notches", slot: "decal", name: "Notches", price: 280, blurb: "The treads picked up a row of nicks." },
  { id: "dotted", slot: "trail", name: "Dotted trail", price: 180, blurb: "The shot leaves a row of pinpricks." },
  { id: "dashed", slot: "trail", name: "Dashed trail", price: 260, blurb: "A broken line that still knows where it is going." },
  { id: "blot", slot: "trail", name: "Blot trail", price: 400, blurb: "The pen was too wet. The path puddles." },
  { id: "scraps", slot: "scatter", name: "Paper scraps", price: 240, blurb: "You come apart as torn paper, not as metal." },
  { id: "ticks", slot: "scatter", name: "Tick ring", price: 360, blurb: "A circle of pen ticks where the hull was." },
  { id: "burst", slot: "scatter", name: "Ink burst", price: 480, blurb: "A blot big enough to read from the margin." },
  { id: "underline", slot: "plate", name: "Underline", price: 150, blurb: "A line under the name, slightly drunk." },
  { id: "brackets", slot: "plate", name: "Brackets", price: 320, blurb: "Corner marks, like a plate nailed to a crate." },
  { id: "banner", slot: "plate", name: "Torn banner", price: 460, blurb: "A scrap of paper sitting behind the name." },
  { id: "margin", slot: "hull", name: "Ink margin", price: 200, blurb: "A heavy rule inside the edge of the hull." },
  { id: "ring", slot: "decal", name: "Muzzle ring", price: 180, blurb: "A ring pressed near the mouth of the barrel." },
  { id: "cross", slot: "decal", name: "Cross", price: 220, blurb: "Two strokes crossing on the barrel." },
  { id: "rivets", slot: "decal", name: "Three rivets", price: 260, blurb: "Three dots, as if someone meant to bolt a plate on." },
  { id: "tick", slot: "trail", name: "Tick trail", price: 200, blurb: "The shot drags a row of short ticks." },
  { id: "twin", slot: "trail", name: "Twin line", price: 280, blurb: "Two lines, a hair apart." },
  { id: "seed", slot: "trail", name: "Seeds", price: 340, blurb: "Little seeds left along the path." },
  { id: "feathers", slot: "scatter", name: "Feathers", price: 260, blurb: "You come apart as pen feathers." },
  { id: "squares", slot: "scatter", name: "Cut squares", price: 320, blurb: "Small squares of paper, cut with a knife." },
  { id: "nameticks", slot: "plate", name: "Name ticks", price: 180, blurb: "Three ticks sitting over the name." },
  { id: "namebox", slot: "plate", name: "Name box", price: 300, blurb: "A ruled box around the name." },
  { id: "ribbon", slot: "plate", name: "Ribbon flick", price: 380, blurb: "A second line that flicks up at the end." },
];

const byId = Object.create(null);
const bySlot = Object.create(null);
for (let i = 0; i < SLOTS.length; i++) bySlot[SLOTS[i]] = [];
for (let i = 0; i < ITEMS.length; i++) {
  const item = ITEMS[i];
  byId[item.id] = item;
  bySlot[item.slot].push(item);
}

export function itemById(id) {
  return byId[id] || null;
}

export function itemsIn(slot) {
  return bySlot[slot] || [];
}

export function cheapestPrice() {
  let n = ITEMS[0].price;
  for (let i = 1; i < ITEMS.length; i++) if (ITEMS[i].price < n) n = ITEMS[i].price;
  return n;
}

export function packLook(equipped) {
  const src = equipped || {};
  let code = 0;
  for (let s = 0; s < SLOTS.length; s++) {
    const list = bySlot[SLOTS[s]];
    const id = src[SLOTS[s]] || "";
    let idx = 0;
    for (let n = 0; n < list.length; n++) if (list[n].id === id) idx = n + 1;
    code |= (idx & 7) << (s * 3);
  }
  return code;
}

export function unpackLook(code) {
  const out = { hull: "", decal: "", trail: "", scatter: "", plate: "" };
  const n = code | 0;
  for (let s = 0; s < SLOTS.length; s++) {
    const idx = (n >>> (s * 3)) & 7;
    const list = bySlot[SLOTS[s]];
    if (idx > 0 && idx <= list.length) out[SLOTS[s]] = list[idx - 1].id;
  }
  return out;
}
