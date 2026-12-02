/** Small paper-thump sounds. Only the local tank, and only after a gesture. */

let ctx = null;
let master = null;
let noise = null;
let enabled = true;

function context() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.08;
  master.connect(ctx.destination);
  const n = Math.floor(ctx.sampleRate * 0.25);
  noise = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

export function audioEnabled() {
  return enabled;
}

export function setAudioEnabled(on) {
  enabled = on;
  if (master) master.gain.value = on ? 0.08 : 0;
}

export function audioResume() {
  const c = context();
  if (c && c.state === "suspended") c.resume();
}

function envNoise(freq, q, dur, gain) {
  const c = context();
  if (!c || !enabled || !noise) return;
  const src = c.createBufferSource();
  src.buffer = noise;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = c.createGain();
  const t = c.currentTime;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
}

function tone(freq, dur, gain) {
  const c = context();
  if (!c || !enabled) return;
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.value = freq;
  const g = c.createGain();
  const t = c.currentTime;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function playShot() {
  envNoise(180, 0.7, 0.07, 0.5);
}

export function playHit() {
  envNoise(220, 0.55, 0.07, 0.45);
  tone(128, 0.045, 0.05);
}

export function playShatter() {
  envNoise(140, 0.5, 0.12, 0.4);
}

export function playLevel() {
  tone(392, 0.09, 0.12);
  const c = context();
  if (!c || !enabled) return;
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.value = 523;
  const g = c.createGain();
  const t = c.currentTime + 0.08;
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.setValueAtTime(0.1, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + 0.16);
}

export function playTick() {
  envNoise(500, 1.2, 0.03, 0.2);
}
