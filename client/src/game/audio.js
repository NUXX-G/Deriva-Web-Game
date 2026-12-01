// =====================================================================
//  Sonido sintetizado (WebAudio, sin archivos)
// =====================================================================
import { settings } from './scene.js';

let ctx = null, master = null;
let volMul = 1; // multiplicador temporal (sonidos con distancia)
const last = {};

function ac() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.connect(ctx.destination);
    } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  master.gain.value = settings.volume * 0.5;
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.2, slide = 0, delay = 0) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * volMul), t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.2, freq = 1200, q = 1, delay = 0) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const n = Math.floor(c.sampleRate * dur);
  const b = c.createBuffer(1, n, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(); s.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); g.gain.value = vol * volMul;
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t);
}

const SFX = {
  click: () => tone(660, 0.05, 'triangle', 0.06),
  select: () => { tone(520, 0.06, 'triangle', 0.07); tone(780, 0.06, 'triangle', 0.05, 0, 0.04); },
  move: () => tone(440, 0.07, 'sine', 0.07, 1.3),
  attack: () => { tone(220, 0.1, 'sawtooth', 0.05, 0.7); },
  place: () => { noise(0.15, 0.25, 400, 0.8); tone(180, 0.15, 'triangle', 0.1); },
  built: () => { tone(523, 0.12, 'triangle', 0.1); tone(659, 0.12, 'triangle', 0.1, 0, 0.1); tone(784, 0.22, 'triangle', 0.1, 0, 0.2); },
  trained: () => { tone(600, 0.08, 'sine', 0.06); tone(900, 0.1, 'sine', 0.05, 0, 0.06); },
  research: () => { tone(392, 0.2, 'triangle', 0.1); tone(523, 0.2, 'triangle', 0.1, 0, 0.15); tone(784, 0.35, 'triangle', 0.1, 0, 0.3); },
  err: () => { tone(200, 0.12, 'square', 0.05); tone(160, 0.15, 'square', 0.05, 0, 0.1); },
  nores: () => { tone(240, 0.14, 'square', 0.05); tone(200, 0.18, 'square', 0.05, 0, 0.12); },
  nopop: () => { tone(240, 0.14, 'square', 0.05); tone(200, 0.18, 'square', 0.05, 0, 0.12); },
  warn: () => { tone(440, 0.18, 'sawtooth', 0.06); tone(330, 0.25, 'sawtooth', 0.06, 0, 0.2); },
  alarm: () => { for (let i = 0; i < 3; i++) tone(520, 0.14, 'square', 0.06, 0.8, i * 0.2); },
  faro: () => { tone(330, 0.3, 'sine', 0.1); tone(495, 0.4, 'sine', 0.1, 0, 0.15); tone(660, 0.6, 'sine', 0.08, 0, 0.3); },
  drift: () => { noise(1.6, 0.18, 500, 0.4); tone(110, 1.4, 'sine', 0.08, 1.5); },
  dock: () => { tone(196, 0.3, 'triangle', 0.1); tone(294, 0.5, 'triangle', 0.08, 0, 0.2); },
  elim: () => { tone(300, 0.5, 'sawtooth', 0.06, 0.4); },
  shot: () => noise(0.05, 0.05, 2400, 2),
  ability: () => { tone(500, 0.12, 'triangle', 0.08, 1.6); tone(900, 0.18, 'sine', 0.05, 0.8, 0.06); },
  rain: () => { for (let i = 0; i < 6; i++) tone(1200 + i * 180, 0.25, 'sine', 0.04, 0.6, i * 0.07); noise(1.2, 0.08, 3000, 0.5); },
  boom: () => { noise(0.4, 0.22, 200, 0.6); tone(70, 0.35, 'sine', 0.15, 0.5); },
  win: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, 0, i * 0.15)); },
  lose: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.1, 0, i * 0.2)); },
  // ---- La Corriente ----
  beep: () => tone(440, 0.18, 'square', 0.07),
  go: () => { tone(880, 0.5, 'square', 0.08); tone(1320, 0.5, 'triangle', 0.05); },
  turbo: () => { noise(0.6, 0.18, 900, 0.7); tone(180, 0.5, 'sawtooth', 0.05, 2.2); },
  pad: () => { tone(500, 0.25, 'sawtooth', 0.06, 2.5); noise(0.3, 0.12, 2000, 0.8); },
  crystal: () => { tone(1320, 0.12, 'sine', 0.06); tone(1760, 0.18, 'sine', 0.05, 0, 0.06); },
  bump: () => { noise(0.18, 0.25, 300, 0.7); tone(90, 0.2, 'sine', 0.12, 0.6); },
  takedown: () => { noise(0.5, 0.3, 250, 0.5); [392, 523, 784].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.06, 1, i * 0.08)); },
  ramp: () => { noise(0.4, 0.15, 1400, 0.6); tone(300, 0.4, 'sine', 0.05, 1.8); },
  land: () => { noise(0.22, 0.25, 500, 0.6); tone(80, 0.18, 'sine', 0.1, 0.7); },
  fall: () => { tone(500, 1.2, 'sine', 0.07, 0.25); noise(1.2, 0.1, 700, 0.4); },
  lap: () => { tone(660, 0.15, 'triangle', 0.08); tone(990, 0.3, 'triangle', 0.08, 0, 0.12); },
  hop: () => { noise(0.12, 0.18, 1800, 1.2); tone(300, 0.12, 'sine', 0.05, 1.6); },
  tier1: () => { tone(880, 0.12, 'triangle', 0.08); tone(1320, 0.18, 'sine', 0.05, 0, 0.05); },
  tier2: () => { tone(988, 0.12, 'triangle', 0.09); tone(1480, 0.2, 'sine', 0.06, 0, 0.05); tone(1976, 0.22, 'sine', 0.04, 0, 0.1); },
  tier3: () => { [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.25, 'triangle', 0.08, 1, i * 0.045)); noise(0.3, 0.1, 4000, 1); },
  mini: () => { noise(0.7, 0.28, 700, 0.6); tone(140, 0.6, 'sawtooth', 0.08, 2.8); tone(420, 0.4, 'square', 0.03, 2.2, 0.05); },
  bank: () => { tone(784, 0.1, 'triangle', 0.06); tone(1175, 0.16, 'triangle', 0.05, 0, 0.07); },
  bigbank: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, 1, i * 0.06)); },
  // ---- Duelo ----
  w1: () => { noise(0.18, 0.35, 900, 0.7); tone(150, 0.12, 'square', 0.08, 0.4); noise(0.05, 0.25, 4000, 1.5); },
  w2: () => { noise(0.32, 0.45, 500, 0.5); tone(90, 0.25, 'sawtooth', 0.12, 0.5); noise(0.08, 0.3, 2500, 1); },
  w3: () => { noise(0.07, 0.22, 1500, 1.1); tone(240, 0.05, 'square', 0.05, 0.6); },
  w4: () => { tone(1800, 0.5, 'sawtooth', 0.06, 0.12); noise(0.35, 0.3, 3000, 0.6); tone(60, 0.4, 'sine', 0.18, 0.6); },
  w5: () => { noise(0.12, 0.2, 2600, 2); tone(520, 0.12, 'triangle', 0.06, 0.5); },
  w6: () => { tone(200, 0.3, 'sine', 0.1, 0.5); noise(0.25, 0.18, 700, 0.8); tone(700, 0.2, 'triangle', 0.04, 1.8); },
  w7: () => { noise(0.25, 0.18, 1200, 0.9); tone(400, 0.25, 'sine', 0.05, 0.6); },
  kick: () => { noise(0.12, 0.25, 600, 0.9); },
  kickhit: () => { noise(0.18, 0.4, 300, 0.7); tone(110, 0.18, 'sine', 0.2, 0.5); },
  hit: () => { tone(1500, 0.05, 'square', 0.05); tone(2200, 0.04, 'sine', 0.04, 1, 0.02); },
  head: () => { tone(2400, 0.09, 'triangle', 0.09); tone(3600, 0.12, 'sine', 0.06, 1, 0.03); noise(0.06, 0.12, 6000, 2); },
  kill: () => { tone(880, 0.1, 'triangle', 0.09); tone(1320, 0.18, 'triangle', 0.08, 1, 0.07); tone(1760, 0.25, 'sine', 0.05, 1, 0.13); },
  hurt: () => { noise(0.14, 0.22, 400, 0.8); tone(160, 0.12, 'sawtooth', 0.06, 0.6); },
  die: () => { tone(400, 0.6, 'sawtooth', 0.07, 0.25); noise(0.6, 0.2, 800, 0.5); tone(80, 0.7, 'sine', 0.2, 0.5); },
  jump: () => { noise(0.08, 0.08, 1400, 1.2); },
  land: () => { noise(0.1, 0.14, 350, 0.8); },
  slide: () => { noise(0.55, 0.16, 900, 0.5); },
  dash: () => { noise(0.35, 0.25, 1800, 0.6); tone(300, 0.3, 'sine', 0.07, 2.4); },
  jpad: () => { tone(260, 0.4, 'sine', 0.1, 3.2); noise(0.3, 0.15, 1500, 0.7); },
  pick: () => { tone(660, 0.06, 'square', 0.05); tone(990, 0.08, 'triangle', 0.06, 1, 0.05); noise(0.05, 0.1, 3000, 2); },
  throw: () => { noise(0.22, 0.2, 1100, 0.7); tone(220, 0.2, 'sine', 0.05, 0.6); },
  empty: () => { tone(1800, 0.03, 'square', 0.04); },
  dboom: () => { noise(0.8, 0.5, 220, 0.5); tone(55, 0.7, 'sine', 0.25, 0.4); tone(420, 0.3, 'triangle', 0.05, 0.3); },
  round: () => { tone(392, 0.15, 'triangle', 0.09); tone(523, 0.2, 'triangle', 0.09, 1, 0.12); },
  fight: () => { tone(523, 0.12, 'square', 0.08); tone(784, 0.35, 'square', 0.08, 1, 0.1); noise(0.3, 0.15, 2000, 0.6, 0.1); },
  storm: () => { tone(110, 1.2, 'sawtooth', 0.06, 0.8); noise(1.2, 0.15, 400, 0.4); },
  dfail: () => { tone(330, 0.25, 'sawtooth', 0.06, 0.5); noise(0.3, 0.12, 300, 0.6); },
};

export function sfx(name, minGap = 0.05) {
  if (!settings.volume) return;
  const now = performance.now() / 1000;
  if (last[name] && now - last[name] < minGap) return;
  last[name] = now;
  try { SFX[name]?.(); } catch {}
}
export function unlockAudio() { ac(); }
// sonido con volumen relativo (0..1), p. ej. por distancia
export function sfxAt(name, vol, minGap = 0.03) {
  if (!settings.volume || vol < 0.03) return;
  const now = performance.now() / 1000, k = name + '@';
  if (last[k] && now - last[k] < minGap) return;
  last[k] = now;
  volMul = Math.min(1, vol);
  try { SFX[name]?.(); } catch {}
  volMul = 1;
}

// acceso al contexto de audio (para sonidos continuos, como el motor de los veleros)
export function audioOut() { const c = ac(); return c ? { ctx: c, out: master } : null; }
