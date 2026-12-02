/** Tiny math helpers. No allocations. */

export function makeRand(seed) {
  let a = seed >>> 0;
  function rand() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  rand.getState = () => a >>> 0;
  rand.setState = (s) => {
    a = s >>> 0;
  };
  return rand;
}

export function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function turnToward(current, target, maxStep) {
  const d = angDiff(target, current);
  if (d > maxStep) return current + maxStep;
  if (d < -maxStep) return current - maxStep;
  return current + d;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
