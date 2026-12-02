import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";
import {
  CHANNEL_PREFIX,
  JOIN_TIMEOUT_MS,
  LOBBY_MS,
  NET,
  ROOM_CAPACITY,
  ROOM_POOL,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  roomChannel,
} from "./config.js";
import { buildSnap } from "./protocol.js";

let client = null;
function supabase() {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 20 } },
    });
  }
  return client;
}

function sid() {
  const b = new Uint8Array(9);
  crypto.getRandomValues(b);
  return Array.from(b, (n) => n.toString(36).padStart(2, "0")).join("");
}

function saneJoin(raw, now) {
  if (!Number.isFinite(raw)) return now;
  if (raw > now + 5000) return now;
  if (raw < now - 6 * 60 * 60 * 1000) return now;
  return raw;
}

/** Small clock skew must not flip the host; a real earlier join still wins. */
function older(a, b) {
  const dt = a.joinedAt - b.joinedAt;
  if (Math.abs(dt) < 1500) return a.sid < b.sid ? a : b;
  return dt < 0 ? a : b;
}

function elect(present) {
  let best = null;
  for (const m of present.values()) {
    if (!best || older(m, best) === m) best = m;
  }
  return best ? best.sid : "";
}

function delay(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

/**
 * One seat in a tankworld room. Oldest presence is the host and runs the sim.
 */
export function createSession(hooks) {
  const self = {
    sid: sid(),
    joinedAt: Date.now(),
    mode: "ffa",
    roomId: 0,
    name: "",
    channel: null,
    present: new Map(),
    hostSid: "",
    phase: "idle",
    startsAt: 0,
    inbox: {},
    world: null,
    tick: 0,
    lastSnap: 0,
    lastFull: 0,
    forceFull: true,
    lastSend: 0,
    cosmetic: 0,
    perk: 0,
    hooks,
  };

  function ranked() {
    return [...self.present.values()].sort((a, b) => (older(a, b) === a ? -1 : 1));
  }

  function refresh() {
    const ch = self.channel;
    if (!ch) return;
    const next = new Map();
    const state = ch.presenceState();
    for (const key of Object.keys(state)) {
      const row = state[key] && state[key][0];
      if (!row) continue;
      const id = row.sid || key;
      next.set(id, {
        sid: id,
        name: String(row.name || "Wanderer").slice(0, 14),
        joinedAt: saneJoin(row.joinedAt, Date.now()),
        c: Number.isFinite(row.c) ? row.c | 0 : 0,
        k: Number.isFinite(row.k) ? row.k | 0 : 0,
      });
    }
    next.set(self.sid, { sid: self.sid, name: self.name, joinedAt: self.joinedAt, c: self.cosmetic | 0, k: self.perk | 0 });
    const joined = [];
    const left = [];
    for (const id of next.keys()) if (!self.present.has(id)) joined.push(id);
    for (const id of self.present.keys()) if (!next.has(id)) left.push(id);
    const prev = self.hostSid;
    self.present = next;
    self.hostSid = elect(next);
    if (ranked().length > ROOM_CAPACITY && ranked().slice(ROOM_CAPACITY).some((p) => p.sid === self.sid)) {
      self.hooks.onOverfill();
      return;
    }
    if (joined.length || left.length || prev !== self.hostSid) {
      self.hooks.onPresence({ joined, left, hostSid: self.hostSid, present: next, becameHost: prev !== self.sid && self.hostSid === self.sid });
    }
  }

  function wire(ch) {
    let syncResolve = () => {};
    const first = new Promise((res) => {
      syncResolve = res;
    });
    ch.on("broadcast", { event: "snap" }, ({ payload }) => self.hooks.onSnap(payload));
    ch.on("broadcast", { event: "in" }, ({ payload }) => {
      if (!payload || payload.s === self.sid) return;
      if (self.hostSid !== self.sid) return;
      self.inbox[payload.s] = {
        moveX: payload.mx || 0,
        moveY: payload.my || 0,
        aimX: payload.ax || 0,
        aimY: payload.ay || 0,
        fire: !!payload.f,
        upgrade: -1,
        classKey: -1,
        respawn: false,
      };
    });
    ch.on("broadcast", { event: "act" }, ({ payload }) => {
      if (!payload) return;
      if (payload.a === "start") {
        if (self.hostSid === self.sid) self.hooks.onStartNow();
        return;
      }
      if (self.hostSid !== self.sid) return;
      const box = self.inbox[payload.s] || {
        moveX: 0, moveY: 0, aimX: 0, aimY: 0, fire: false, upgrade: -1, classKey: -1, respawn: false,
      };
      if (payload.a === "respawn") box.respawn = true;
      if (payload.a === "upgrade") box.upgrade = payload.n | 0;
      if (payload.a === "class") box.classKey = payload.n | 0;
      self.inbox[payload.s] = box;
    });
    ch.on("broadcast", { event: "lobby" }, ({ payload }) => {
      if (!payload || self.channel !== ch || self.hostSid === self.sid) return;
      if (self.hostSid && payload.h !== self.hostSid) return;
      self.phase = payload.phase;
      self.startsAt = payload.startsAt || 0;
      self.hooks.onLobby(payload);
    });
    ch.on("presence", { event: "sync" }, () => {
      syncResolve();
      if (self.channel === ch) refresh();
    });
    return first;
  }

  async function subscribe(ch, ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), ms);
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          clearTimeout(timer);
          resolve(true);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          clearTimeout(timer);
          resolve(false);
        }
      });
    });
  }

  async function openRoom(mode, roomId, name) {
    const ch = supabase().channel(roomChannel(mode, roomId), {
      config: { broadcast: { self: false, ack: false }, presence: { key: self.sid } },
    });
    const first = wire(ch);
    const ok = await subscribe(ch, 5000);
    if (!ok || self.abandoned) {
      await supabase().removeChannel(ch);
      if (self.abandoned) return false;
      throw new Error("subscribe failed");
    }
    self.hooks.onProgress?.({
      title: "Joining…",
      copy: "Putting your name on the list.",
      frac: 0.62,
    });
    await Promise.race([first, delay(280)]);
    if (self.abandoned) {
      await supabase().removeChannel(ch);
      return false;
    }
    if (Object.keys(ch.presenceState()).length >= ROOM_CAPACITY) {
      await supabase().removeChannel(ch);
      return false;
    }
    const status = await ch.track({ sid: self.sid, name, joinedAt: self.joinedAt, c: self.cosmetic | 0, k: self.perk | 0 });
    if (status !== "ok" || self.abandoned) {
      await supabase().removeChannel(ch);
      if (self.abandoned) return false;
      throw new Error("track failed");
    }
    await delay(40);
    if (self.abandoned) {
      await supabase().removeChannel(ch);
      return false;
    }
    self.channel = ch;
    self.roomId = roomId;
    self.mode = mode;
    self.name = name;
    refresh();
    if (ranked().length > ROOM_CAPACITY && ranked().slice(ROOM_CAPACITY).some((p) => p.sid === self.sid)) {
      await self.leave();
      return false;
    }
    return true;
  }

  self.setCosmetic = (code) => {
    self.cosmetic = code | 0;
  };

  self.setPerk = (code) => {
    self.perk = code | 0;
  };

  self.quickPlay = async (mode, name, fixedRoom) => {
    self.mode = mode === "teams" ? "teams" : "ffa";
    self.name = name;
    const deadline = Date.now() + JOIN_TIMEOUT_MS;
    const ids = fixedRoom ? [fixedRoom] : range(1, ROOM_POOL);
    for (let n = 0; n < ids.length; n++) {
      if (self.abandoned || Date.now() > deadline) break;
      self.hooks.onProgress?.({
        title: "Finding a room…",
        copy: n === 0 ? "Looking for a scrap of paper with space on it." : "That one filled. Trying another.",
        frac: 0.18 + (n / ids.length) * 0.4,
      });
      const joined = await openRoom(self.mode, ids[n], name);
      if (joined) return self.roomId;
    }
    throw new Error("no room");
  };

  self.abandoned = false;

  self.leave = async () => {
    self.abandoned = true;
    const ch = self.channel;
    self.channel = null;
    self.present = new Map();
    self.hostSid = "";
    self.phase = "idle";
    self.inbox = {};
    if (!ch) return;
    try {
      await ch.untrack();
      await supabase().removeChannel(ch);
    } catch {
      /* already closed */
    }
  };

  self.isHost = () => self.hostSid === self.sid && !!self.channel;

  self.beginLobby = () => {
    self.phase = "lobby";
    self.startsAt = Date.now() + LOBBY_MS;
    self.broadcastLobby();
    self.hooks.onLobby({ h: self.sid, phase: "lobby", startsAt: self.startsAt });
  };

  self.markPlaying = () => {
    const already = self.phase === "playing";
    self.phase = "playing";
    self.broadcastLobby();
    if (!already) self.hooks.onLobby({ h: self.sid, phase: "playing", startsAt: self.startsAt });
  };

  self.shortenLobby = (ms) => {
    if (!self.isHost() || self.phase !== "lobby") return;
    self.startsAt = Date.now() + Math.max(0, ms);
    self.broadcastLobby();
  };

  self.requestStart = () => {
    if (self.isHost()) {
      self.hooks.onStartNow();
      return;
    }
    if (!self.channel) return;
    void self.channel.send({ type: "broadcast", event: "act", payload: { s: self.sid, a: "start" } });
  };

  self.broadcastLobby = () => {
    if (!self.channel || !self.isHost()) return;
    void self.channel.send({
      type: "broadcast",
      event: "lobby",
      payload: { h: self.sid, phase: self.phase, startsAt: self.startsAt },
    });
  };

  self.sendInput = (cmd) => {
    if (!self.channel || self.isHost()) return;
    const now = performance.now();
    if (now - self.lastSend < NET.inputMs) return;
    self.lastSend = now;
    void self.channel.send({
      type: "broadcast",
      event: "in",
      payload: {
        s: self.sid,
        mx: Math.round(cmd.moveX * 100) / 100,
        my: Math.round(cmd.moveY * 100) / 100,
        ax: Math.round(cmd.aimX),
        ay: Math.round(cmd.aimY),
        f: cmd.fire ? 1 : 0,
      },
    });
  };

  self.sendAction = (a, n) => {
    if (!self.channel) return;
    void self.channel.send({ type: "broadcast", event: "act", payload: { s: self.sid, a, n: n | 0 } });
  };

  self.broadcastSnap = (world) => {
    if (!self.channel || !self.isHost()) return;
    const now = performance.now();
    const full = self.forceFull || now - self.lastFull > NET.fullMs;
    if (now - self.lastSnap < NET.snapshotMs && !full) return;
    self.lastSnap = now;
    if (full) self.lastFull = now;
    self.forceFull = false;
    self.tick += 1;
    void self.channel.send({
      type: "broadcast",
      event: "snap",
      payload: buildSnap(world, self.sid, self.tick, full),
    });
  };

  self.noteJoin = () => {
    self.forceFull = true;
    self.lastSnap = 0;
  };

  self.info = () => ({
    sid: self.sid,
    room: self.roomId,
    mode: self.mode,
    hosting: self.isHost(),
    hostSid: self.hostSid,
    players: self.present.size,
    phase: self.phase,
    startsAt: self.startsAt,
    names: ranked().map((p) => p.name),
    channel: self.channel ? roomChannel(self.mode, self.roomId) : "",
    prefix: CHANNEL_PREFIX,
  });

  return self;
}

function range(a, b) {
  const out = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}
