// Sound, all synthesised with the Web Audio API. Every sound has a real
// source in the world: gunshots, footsteps, the infected, doors, wind in the
// trees. Positional sounds are panned and fade with distance.

let ctx = null, master = null, reverb = null, listenerPos = { x: 0, y: 0, z: 0 };
const buffers = {};

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  // simple outdoor reverb tail for loud sounds
  reverb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.2;
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < 800 ? i / 800 : 1);
  }
  reverb.buffer = ir;
  const rg = ctx.createGain(); rg.gain.value = 0.35;
  reverb.connect(rg).connect(master);
  // shared noise buffers
  buffers.white = noiseBuffer(1.5, 0);
  buffers.brown = noiseBuffer(3, 1);
  startAmbience();
}

export function audioReady() { return !!ctx; }

function noiseBuffer(sec, brown) {
  const len = Math.floor(ctx.sampleRate * sec);
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return b;
}

export function setListener(x, y, z, yaw) {
  if (!ctx) return;
  listenerPos = { x, y, z };
  const L = ctx.listener;
  const fx = Math.cos(yaw), fz = Math.sin(yaw);
  if (L.positionX) {
    L.positionX.value = x; L.positionY.value = y; L.positionZ.value = z;
    L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz;
    L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
  } else { L.setPosition(x, y, z); L.setOrientation(fx, 0, fz, 0, 1, 0); }
}

// Output node for a sound at a position (or null for "in your head")
function out(pos, { ref = 4, wet = 0, hrtf = false } = {}) {
  const g = ctx.createGain();
  if (pos) {
    const p = ctx.createPanner();
    p.panningModel = hrtf ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse';
    p.refDistance = ref; p.rolloffFactor = 1.1; p.maxDistance = 1000;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; }
    else p.setPosition(pos.x, pos.y, pos.z);
    // distant sounds lose their high end
    const d = Math.hypot(pos.x - listenerPos.x, pos.y - listenerPos.y, pos.z - listenerPos.z);
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass'; air.frequency.value = Math.max(500, 16000 / (1 + d / 40));
    g.connect(air).connect(p).connect(master);
    // the echo comes from the same direction and fades with distance too
    if (wet) { const s = ctx.createGain(); s.gain.value = wet * Math.min(1, (ref * 1.5) / (d + ref)); p.connect(s).connect(reverb); }
  } else {
    g.connect(master);
    if (wet) { const s = ctx.createGain(); s.gain.value = wet; g.connect(s).connect(reverb); }
  }
  return g;
}

function noise(dest, t, dur, { type = 'white', filter = 'lowpass', freq = 2000, q = 0.7, gain = 1, attack = 0.002, sweepTo = null } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = buffers[type];
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filter; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t, Math.random() * 1); src.stop(t + dur + 0.05);
}

function tone(dest, t, dur, { type = 'sine', freq = 100, to = null, gain = 1, attack = 0.005 } = {}) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
}

// ---- Weapons ------------------------------------------------------------------
export function gunshot(pos, { power = 1, suppressed = false, rifle = false } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (suppressed) {
    const o = out(pos, { ref: 3, wet: 0.1, hrtf: !!pos });
    noise(o, t, 0.12, { freq: 1400, gain: 0.5 * power });
    noise(o, t, 0.05, { filter: 'bandpass', freq: 3500, q: 1, gain: 0.25 });
    tone(o, t, 0.08, { freq: 120, to: 60, gain: 0.3 });
    return;
  }
  const o = out(pos, { ref: 8, wet: 0.9, hrtf: !!pos });
  noise(o, t, 0.35 + power * 0.25, { freq: 3500 * power, sweepTo: 300, gain: 1.4 * power, attack: 0.001 });
  noise(o, t, 0.04, { filter: 'highpass', freq: 2500, gain: rifle ? 1.2 : 0.6, attack: 0.0005 });
  tone(o, t, 0.25, { freq: 90, to: 38, gain: 1.2 * power });
}

export function dryFire() { if (!ctx) return; const t = ctx.currentTime; noise(out(null), t, 0.03, { filter: 'bandpass', freq: 3000, q: 4, gain: 0.5 }); }

export function clicks(n = 2, spacing = 0.18, freq = 2200) {
  if (!ctx) return;
  const t = ctx.currentTime, o = out(null);
  for (let i = 0; i < n; i++) noise(o, t + i * spacing, 0.04, { filter: 'bandpass', freq: freq * (0.8 + Math.random() * 0.4), q: 3, gain: 0.45 });
}

export function swing() { if (!ctx) return; const t = ctx.currentTime; noise(out(null), t, 0.22, { filter: 'bandpass', freq: 600, sweepTo: 2400, q: 1.5, gain: 0.35, attack: 0.05 }); }

export function hit(pos, flesh = true) {
  if (!ctx) return;
  const t = ctx.currentTime, o = out(pos, { ref: 3 });
  tone(o, t, 0.12, { freq: flesh ? 110 : 220, to: flesh ? 55 : 120, gain: 0.9 });
  noise(o, t, 0.08, { freq: flesh ? 900 : 4000, gain: 0.6 });
}

export function impact(pos) {
  if (!ctx) return;
  const t = ctx.currentTime;
  noise(out(pos, { ref: 2 }), t, 0.06, { filter: 'bandpass', freq: 2500, q: 1, gain: 0.5 });
}

// ---- Footsteps --------------------------------------------------------------
const SURF = { grass: [900, 0.25, 0.09], forest: [700, 0.3, 0.1], gravel: [2600, 0.45, 0.07], dirt: [800, 0.3, 0.08], asphalt: [1800, 0.3, 0.05], wood: [450, 0.5, 0.09], concrete: [1500, 0.35, 0.05], tile: [2200, 0.35, 0.04] };
export function footstep(pos, surface, loud = 1) {
  if (!ctx) return;
  const [f, g, d] = SURF[surface] || SURF.grass;
  const t = ctx.currentTime;
  const o = out(pos, { ref: pos ? 5 : 1, hrtf: !!pos });
  noise(o, t, d, { type: surface === 'gravel' ? 'white' : 'brown', freq: f * (0.85 + Math.random() * 0.3), gain: g * loud * (pos ? 1.6 : 1) });
  if (surface === 'wood') tone(o, t, 0.06, { freq: 140, to: 90, gain: 0.25 * loud });
}

// ---- The infected ---------------------------------------------------------
export function groan(pos, { angry = false, pitch = 1 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const dur = angry ? 0.7 + Math.random() * 0.4 : 1.2 + Math.random() * 1.0;
  const o = out(pos, { ref: 4, wet: 0.15, hrtf: true });
  const src = ctx.createOscillator();
  src.type = 'sawtooth';
  const base = (angry ? 150 : 85) * pitch * (0.85 + Math.random() * 0.3);
  src.frequency.setValueAtTime(base, t);
  src.frequency.linearRampToValueAtTime(base * (angry ? 1.4 : 0.8), t + dur * 0.6);
  src.frequency.linearRampToValueAtTime(base * 0.7, t + dur);
  const vib = ctx.createOscillator(); vib.frequency.value = 6 + Math.random() * 5;
  const vg = ctx.createGain(); vg.gain.value = base * 0.06;
  vib.connect(vg).connect(src.frequency);
  // vocal formants
  const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = angry ? 800 : 500; f1.Q.value = 4;
  const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = angry ? 1500 : 1100; f2.Q.value = 6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(angry ? 0.9 : 0.5, t + 0.12);
  g.gain.setValueAtTime(angry ? 0.8 : 0.45, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f1).connect(g); src.connect(f2).connect(g);
  g.connect(o);
  noise(o, t, dur * 0.8, { type: 'white', filter: 'bandpass', freq: 1800, q: 1, gain: angry ? 0.25 : 0.12, attack: 0.1 });
  src.start(t); vib.start(t); src.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
}

export function door(pos, opening) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = out(pos, { ref: 2 });
  if (opening) tone(o, t, 0.5, { type: 'triangle', freq: 420 + Math.random() * 200, to: 260, gain: 0.08, attack: 0.1 });
  tone(o, t + (opening ? 0 : 0.15), 0.12, { freq: 120, to: 70, gain: opening ? 0.2 : 0.5 });
  noise(o, t + (opening ? 0 : 0.15), 0.08, { freq: 900, gain: opening ? 0.15 : 0.35 });
}

export function hurt() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = out(null);
  tone(o, t, 0.25, { type: 'sawtooth', freq: 180, to: 120, gain: 0.15, attack: 0.02 });
  noise(o, t, 0.15, { freq: 600, gain: 0.3 });
}

// ---- Ambience: wind, and leaves rustling near trees -------------------------
let windGain = null, leafGain = null;
function startAmbience() {
  const wind = ctx.createBufferSource(); wind.buffer = buffers.brown; wind.loop = true;
  const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 500;
  windGain = ctx.createGain(); windGain.gain.value = 0;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08;
  const lg = ctx.createGain(); lg.gain.value = 250;
  lfo.connect(lg).connect(wf.frequency);
  wind.connect(wf).connect(windGain).connect(master);
  const leaves = ctx.createBufferSource(); leaves.buffer = buffers.white; leaves.loop = true;
  const lf = ctx.createBiquadFilter(); lf.type = 'bandpass'; lf.frequency.value = 5000; lf.Q.value = 0.6;
  leafGain = ctx.createGain(); leafGain.gain.value = 0;
  const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.23;
  const lg2 = ctx.createGain(); lg2.gain.value = 0.015;
  lfo2.connect(lg2).connect(leafGain.gain);
  leaves.connect(lf).connect(leafGain).connect(master);
  wind.start(); leaves.start(); lfo.start(); lfo2.start();
}

// wind: 0..1 strength, trees: 0..1 how much forest is around you, indoors muffles both
export function setAmbience(wind, trees, indoors) {
  if (!ctx || !windGain) return;
  const t = ctx.currentTime;
  const m = indoors ? 0.35 : 1;
  windGain.gain.setTargetAtTime(0.05 + wind * 0.25 * m, t, 1.5);
  leafGain.gain.setTargetAtTime((0.02 + trees * 0.05) * wind * m, t, 1.5);
}

// ---- Weather sounds --------------------------------------------------------------
let rainGain = null, rainFilter = null;
function ensureRain() {
  if (rainGain || !ctx) return;
  const src = ctx.createBufferSource(); src.buffer = buffers.white; src.loop = true;
  rainFilter = ctx.createBiquadFilter(); rainFilter.type = 'lowpass'; rainFilter.frequency.value = 6000;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400;
  rainGain = ctx.createGain(); rainGain.gain.value = 0;
  src.connect(hp).connect(rainFilter).connect(rainGain).connect(master);
  src.start();
}

// intensity 0..1; indoors you hear it on the roof, muffled
export function setRain(intensity, indoors) {
  if (!ctx) return;
  ensureRain();
  const t = ctx.currentTime;
  rainGain.gain.setTargetAtTime(intensity * (indoors ? 0.22 : 0.3), t, 1.2);
  rainFilter.frequency.setTargetAtTime(indoors ? 1200 : 6000, t, 0.5);
}

export function thunder(distance) {
  if (!ctx) return;
  const t = ctx.currentTime + distance / 340;
  const o = out(null, { wet: 0.6 });
  const dur = 2.5 + Math.random() * 2;
  const gain = Math.max(0.25, 1.4 - distance / 1500);
  noise(o, t, dur, { type: 'brown', freq: 400, sweepTo: 80, gain, attack: distance < 400 ? 0.02 : 0.4 });
  if (distance < 500) noise(o, t, 0.4, { freq: 3000, sweepTo: 500, gain: 0.6 });
}

// ---- Gyrocopter engine: a buzzing two-stroke plus the rotor's whump ----------------
let eng = null;
export function engine(pos, throttle, rotor, on) {
  if (!ctx) return;
  if (!eng) {
    const p = ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 6; p.rolloffFactor = 1.0; p.maxDistance = 3000;
    const g = ctx.createGain(); g.gain.value = 0;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 1.5;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
    const o2 = ctx.createOscillator(); o2.type = 'square';
    const og2 = ctx.createGain(); og2.gain.value = 0.35;
    const n = ctx.createBufferSource(); n.buffer = buffers.brown; n.loop = true;
    const ng = ctx.createGain(); ng.gain.value = 0.6;
    // rotor: amplitude wobble
    const am = ctx.createGain(); am.gain.value = 0.75;
    const lfo = ctx.createOscillator(); lfo.type = 'sine';
    const lg = ctx.createGain(); lg.gain.value = 0.25;
    lfo.connect(lg).connect(am.gain);
    o1.connect(f); o2.connect(og2).connect(f); n.connect(ng).connect(f);
    f.connect(am).connect(g).connect(p).connect(master);
    o1.start(); o2.start(); n.start(); lfo.start();
    eng = { p, g, f, o1, o2, lfo };
  }
  const t = ctx.currentTime;
  if (eng.p.positionX) { eng.p.positionX.value = pos.x; eng.p.positionY.value = pos.y; eng.p.positionZ.value = pos.z; } else eng.p.setPosition(pos.x, pos.y, pos.z);
  const fr = 34 + throttle * 62;
  eng.o1.frequency.setTargetAtTime(fr, t, 0.15);
  eng.o2.frequency.setTargetAtTime(fr * 1.505, t, 0.15);
  eng.f.frequency.setTargetAtTime(350 + throttle * 1300, t, 0.2);
  eng.lfo.frequency.setTargetAtTime(2 + rotor * 6, t, 0.3);
  eng.g.gain.setTargetAtTime(on ? 0.12 + throttle * 0.22 : 0, t, on ? 0.3 : 0.8);
}
