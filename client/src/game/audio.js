// =====================================================================
//  Sonido sintetizado (WebAudio, sin archivos)
// =====================================================================
import { settings } from './scene.js';

let ctx = null, master = null;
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
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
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
  const g = c.createGain(); g.gain.value = vol;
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
};

export function sfx(name, minGap = 0.05) {
  if (!settings.volume) return;
  const now = performance.now() / 1000;
  if (last[name] && now - last[name] < minGap) return;
  last[name] = now;
  try { SFX[name]?.(); } catch {}
}
export function unlockAudio() { ac(); }
