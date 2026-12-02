/**
 * Purse storage.
 *
 * A store is two methods: load() returns the saved text or null, save(text)
 * writes it. localStorage is the one used today. A later Supabase sync can
 * implement the same pair and keep this JSON. The blob is coins and item
 * ids only. No name, no account, no machine id.
 */

import { SLOTS, itemById, packLook } from "./catalog.js";

export const WALLET_KEY = "tankworld-wallet-v1";
const LEGACY_KEY = "tankworld-wallet";
const VERSION = 1;
const COIN_CAP = 1000000;

function fresh() {
  return {
    v: VERSION,
    coins: 0,
    owned: [],
    equipped: { hull: "", decal: "", trail: "", scatter: "", plate: "" },
  };
}

function safeInt(n) {
  let v = NaN;
  if (typeof n === "number") v = n;
  else if (typeof n === "string") {
    const t = n.trim();
    if (t) v = Number(t);
  }
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.min(COIN_CAP, Math.floor(v));
}

/** Accepts any earlier or later version and keeps the fields this game knows. */
export function migrateWallet(text) {
  if (text == null || text === "") return fresh();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return fresh();
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return fresh();
  const next = fresh();
  next.coins = safeInt(data.coins);
  const seen = Object.create(null);
  if (Array.isArray(data.owned)) {
    for (let i = 0; i < data.owned.length; i++) {
      const id = data.owned[i];
      if (typeof id !== "string" || seen[id] || !itemById(id)) continue;
      seen[id] = 1;
      next.owned.push(id);
    }
  }
  const src = data.equipped && typeof data.equipped === "object" ? data.equipped : {};
  for (let i = 0; i < SLOTS.length; i++) {
    const slot = SLOTS[i];
    const id = typeof src[slot] === "string" ? src[slot] : "";
    const item = itemById(id);
    if (item && item.slot === slot && seen[id]) next.equipped[slot] = id;
  }
  return next;
}

export function createMemoryStore(seed) {
  let text = seed == null ? null : String(seed);
  return {
    load() {
      return text;
    },
    save(value) {
      text = String(value);
    },
  };
}

export function createLocalStore() {
  return {
    load() {
      try {
        const cur = localStorage.getItem(WALLET_KEY);
        if (cur) return cur;
        return localStorage.getItem(LEGACY_KEY);
      } catch {
        return null;
      }
    },
    save(value) {
      try {
        localStorage.setItem(WALLET_KEY, value);
      } catch {
        /* private mode, or the disk is full */
      }
    },
  };
}

export function createWallet(storage) {
  const port = storage || createMemoryStore(null);
  let state = migrateWallet(port.load());
  function persist() {
    port.save(JSON.stringify(state));
  }
  const loaded = port.load();
  if (JSON.stringify(state) !== loaded) persist();

  return {
    coins() {
      return state.coins;
    },
    owned() {
      return state.owned.slice();
    },
    look() {
      return {
        hull: state.equipped.hull,
        decal: state.equipped.decal,
        trail: state.equipped.trail,
        scatter: state.equipped.scatter,
        plate: state.equipped.plate,
      };
    },
    code() {
      return packLook(state.equipped);
    },
    owns(id) {
      return state.owned.indexOf(id) >= 0;
    },
    equipped(slot) {
      return state.equipped[slot] || "";
    },
    addCoins(n) {
      const add = safeInt(n);
      if (!add) return state.coins;
      state.coins = Math.min(COIN_CAP, state.coins + add);
      persist();
      return state.coins;
    },
    buy(id) {
      const item = itemById(id);
      if (!item) return "missing";
      if (state.owned.indexOf(id) >= 0) return "owned";
      if (state.coins < item.price) return "short";
      state.coins -= item.price;
      state.owned.push(id);
      state.equipped[item.slot] = id;
      persist();
      return "bought";
    },
    equip(id) {
      const item = itemById(id);
      if (!item || state.owned.indexOf(id) < 0) return false;
      state.equipped[item.slot] = id;
      persist();
      return true;
    },
    clear(slot) {
      if (!state.equipped[slot]) return false;
      state.equipped[slot] = "";
      persist();
      return true;
    },
  };
}
