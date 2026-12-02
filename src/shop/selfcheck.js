/**
 * Purse, wallet migration, and the cosmetic id.
 *   node --experimental-default-type=module src/shop/selfcheck.js
 */

import { buildSnap } from "../net/protocol.js";
import { createWorld } from "../sim/world.js";
import { cheapestPrice, itemById, packLook, SLOTS, unpackLook } from "./catalog.js";
import { packPerk, unpackPerk } from "./perks.js";
import { coinsForRun } from "./purse.js";
import { createMemoryStore, createWallet, migrateWallet } from "./store.js";

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exitCode = 1;
    throw new Error(msg);
  }
}

const ordinary = coinsForRun({ score: 459, kills: 0, level: 6, time: 75 });
const careful = coinsForRun({ score: 1422, kills: 1, level: 10, time: 80 });
assert(ordinary === 119, "ordinary life pays 119, got " + ordinary);
assert(careful === 250, "decent life pays 250, got " + careful);
const cheap = cheapestPrice();
assert(cheap === 150, "cheapest ink is 150");
assert(ordinary < cheap, "an ordinary life is short of the first ink");
assert(careful >= cheap, "one decent life buys the first ink");
assert(coinsForRun({ score: 0, kills: 0, level: 1, time: 0 }) === 24, "showing up still pays");
assert(coinsForRun({ score: 99999, kills: 99, level: 80, time: 9999 }) === 350, "caps stay put");
assert(coinsForRun(null) === 24, "empty run");

const bad = migrateWallet("{");
assert(bad.coins === 0 && bad.owned.length === 0, "broken json becomes an empty purse");
const messy = migrateWallet(
  JSON.stringify({
    v: 2,
    coins: -12.9,
    owned: ["soot", "nope", "soot", 4, "chevron"],
    equipped: { hull: "nope", decal: "chevron", trail: "dotted", plate: "banner" },
    name: "should-not-stick",
  }),
);
assert(messy.coins === 0, "negative coins clamp");
assert(migrateWallet(JSON.stringify({ coins: { toString: null } })).coins === 0, "object coins do not throw");
assert(messy.owned.join(",") === "soot,chevron", "unknown ids drop");
assert(messy.equipped.decal === "chevron", "owned decal stays");
assert(messy.equipped.hull === "", "equipped id must be owned");
assert(messy.equipped.trail === "", "dotted was not owned");
assert(!("name" in messy), "no personal field kept");

const legacy = createMemoryStore(JSON.stringify({ coins: "40", owned: ["underline"] }));
const wallet = createWallet(legacy);
assert(wallet.coins() === 40, "string coins migrate");
assert(wallet.owns("underline"), "legacy owned item");
assert(wallet.buy("soot") === "short", "short of coins");
assert(wallet.coins() === 40 && !wallet.owns("soot"), "short purchase does not take the coins");
wallet.addCoins(150);
assert(wallet.buy("soot") === "bought", "buy when able");
assert(wallet.coins() === 40, "price left the purse");
assert(wallet.equipped("hull") === "soot", "buying equips");
assert(wallet.buy("soot") === "owned", "no second charge");
assert(wallet.equip("underline"), "equip owned");
assert(wallet.equipped("plate") === "underline");
wallet.clear("hull");
assert(wallet.equipped("hull") === "", "cleared");
const code = wallet.code();
const back = unpackLook(code);
assert(back.plate === "underline" && back.hull === "", "pack roundtrip " + code);
assert(packLook(unpackLook(code)) === code, "pack is stable");
const wild = unpackLook(999999);
for (let i = 0; i < SLOTS.length; i++) {
  const id = wild[SLOTS[i]];
  assert(id === "" || itemById(id), "wild code stays in catalog");
}

const world = createWorld({ mode: "ffa", name: "Ada", seed: 3 });
world.tanks[0].kills = 2;
const delta = buildSnap(world, "h", 1, false);
const full = buildSnap(world, "h", 2, true);
assert(delta.tanks[0].length === 17, "delta row stays 17 fields");
assert(full.tanks[0].length === 19, "full row adds kills then the name");
assert(full.tanks[0][17] === 2, "kills sit on the full row");
assert(full.tanks[0][18] === "Ada", "name follows kills");
assert(JSON.stringify(delta).indexOf('"Ada"') < 0, "delta omits the name");

const perkCode = packPerk({
  perks: { hp: 2, regen: 0, dmg: 1, reload: 0, move: 0, xp: 3, start: 2 },
  armed: { bubble: 1, study: 0, spare: 0, magnet: 0 },
  turret: "stamp",
});
const perk = unpackPerk(perkCode);
assert(perk.hp === 0.16 && perk.dmg === 0.08 && perk.xp === 0.24, "perk tiers");
assert(perk.startLevel === 10 && perk.bubble === 1 && perk.turret === "stamp", "start, bubble, turret");
assert(packPerk({ perks: unpackTiers(perkCode), armed: { bubble: 1 }, turret: "stamp" }) === perkCode, "perk pack stable");

function unpackTiers(code) {
  const n = code | 0;
  return {
    hp: (n >>> 0) & 3,
    regen: (n >>> 2) & 3,
    dmg: (n >>> 4) & 3,
    reload: (n >>> 6) & 3,
    move: (n >>> 8) & 3,
    xp: (n >>> 10) & 3,
    start: (n >>> 12) & 3,
    coins: 0,
  };
}

console.log("shop selfcheck ok", { ordinary, careful, cheap, code, perkCode });
