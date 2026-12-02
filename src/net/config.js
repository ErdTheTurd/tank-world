/** Public, browser-safe Supabase project shared with other games. Channels stay namespaced. */
export const SUPABASE_URL = "https://qhiddojozadcdafzaptx.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_CLr8K1b9RJwGGDkqMtnQYg__fYYarZa";

export const CHANNEL_PREFIX = "tankworld:";
export const ROOM_CAPACITY = 12;
export const ROOM_POOL = 24;
export const JOIN_TIMEOUT_MS = 7000;
export const LOBBY_MS = 8000;

export const NET = {
  snapshotMs: 66,
  fullMs: 3000,
  inputMs: 66,
  interpMs: 90,
  predictLead: 0.08,
  predictSnap: 90,
  staleInputMs: 1200,
};

export function roomChannel(mode, roomId) {
  const kind = mode === "teams" ? "team" : "ffa";
  return CHANNEL_PREFIX + "room:" + kind + ":" + roomId;
}
