// =====================================================================
//  LA CORRIENTE - Física arcade del velero de éter (compartida)
//  Se integra en "coordenadas de pista": s (avance), l (lateral, + derecha),
//  h (altura sobre la cinta). La velocidad (vs, vl) y el rumbo (yaw) son
//  relativos a la tangente; cuando la pista gira, el marco gira con ella,
//  así que hay que girar el timón para seguir la curva.
// =====================================================================
import { frameAt, wrapS } from './track.js';

export const RACE_DT = 1 / 60;

// cascos: compromiso entre velocidad, aceleración y manejo
export const HULLS = [
  { key: 'balandro', name: 'Balandro', desc: 'Ligero y nervioso. Acelera y gira como nadie; punta algo baja.', accel: 34, top: 70, turn: 2.35, grip: 8.5, mass: 0.85 },
  { key: 'galeon', name: 'Galeón de la Forja', desc: 'Pesado y con la mejor punta. Cuesta lanzarlo, pero en recta no hay quien lo pille. Gana las embestidas.', accel: 25, top: 78, turn: 1.9, grip: 7, mass: 1.35 },
  { key: 'catamaran', name: 'Catamarán celeste', desc: 'Equilibrado y estable. El que mejor derrapa: carga el turbo más rápido.', accel: 29, top: 74, turn: 2.15, grip: 7.6, mass: 1, driftBonus: 1.35 },
];
export const SAILS = [{ key: 'latina', name: 'Vela latina' }, { key: 'cuadra', name: 'Vela cuadra' }, { key: 'ala', name: 'Ala de los Alados' }];
export const TRAILS = ['#6ff0e6', '#ffd36b', '#ff6b5e', '#b46fe0', '#9be36f', '#ffffff', '#ff9ad1', '#6fb6ff'];
export const BOAT_COLORS = ['#e8433a', '#3a8ee8', '#35c46a', '#f0a82a', '#a35be8', '#2ad0c8', '#f06ab4', '#e8e2cf', '#ff7a1a', '#2448c8', '#a6e22e', '#8e1f3a', '#4a4f5c', '#ffd84a', '#7a5634', '#1b1f2a'];

// Astillero: mejoras que se compran con doblones ganados en las carreras. Pequeñas a propósito
// (3 niveles, como mucho +6 % de punta): se notan, pero no rompen el multijugador.
export const UPGRADES = [
  { key: 'uv', name: 'Velas de seda', stat: 'top', per: 0.02, desc: '+2 % de velocidad punta por nivel.' },
  { key: 'uq', name: 'Quilla de latón', stat: 'accel', per: 0.04, desc: '+4 % de aceleración por nivel.' },
  { key: 'ut', name: 'Timón fino', stat: 'turn', per: 0.03, desc: '+3 % de giro por nivel.' },
  { key: 'ub', name: 'Caldera de éter', stat: 'boostMul', per: 0.1, desc: '+10 % de carga de turbo por nivel.' },
];
export const UP_MAX = 3, UP_COST = [150, 380, 800];
// casco + mejoras (niveles recortados a 0..3)
export function hullStats(hull, look = {}) {
  const H = { ...(HULLS[hull] || HULLS[0]), boostMul: HULLS[hull]?.boostMul || 1 };
  for (const u of UPGRADES) { const lv = Math.max(0, Math.min(UP_MAX, look?.[u.key] | 0)); H[u.stat] *= 1 + u.per * lv; }
  return H;
}

export const PHYS = {
  drag: 0.22, brake: 46, reverse: 14, airGravity: 34, hover: 0.55,
  edgeSoft: 2.2,        // margen con "corriente de rebote" antes de caer
  fallDepth: 26,        // tras caer tanto, se reaparece
  turboTop: 1.42, turboAccel: 2.2, turboUse: 0.42,
  driftGrip: 1.15, driftTurn: 1.55, driftCharge: 0.62,
  slipCharge: 0.16, slipTop: 1.07,
  padBoost: 24, rampKick: 0.3,
};

export function newBoat(s, l, hull = 0) {
  return { s, l, h: 0, vh: 0, vs: 0, vl: 0, yaw: 0, boost: 0.25, air: false, falling: 0, drift: 0, turbo: false, hull: HULLS[hull] ? hull : 0, slip: false, padT: 0, hitBy: null, hitT: 0, lastCp: s, drifting: false, ddir: 1, dT: 0, dCharge: 0, tier: 0, dPts: 0, combo: 1, comboT: 99, style: 0, mini: 0, hop: 0, lastBank: 0, lastTier: 0 };
}

const _f = {};
// inp: { thr: 0..1, brk: 0..1, steer: -1..1, drift: bool, turbo: bool }
// env: { slipstream: bool } · devuelve eventos: 'fall', 'land', 'pad', 'ramp'
export function stepBoat(b, inp, t, dt, env = {}) {
  const H = b.H || HULLS[b.hull] || HULLS[0];
  const ev = [];
  const fr = frameAt(t, b.s, _f);
  if (b.falling > 0) {
    // cayendo al abismo: sin control
    b.falling += dt;
    b.vh -= PHYS.airGravity * dt;
    b.h += b.vh * dt;
    b.s = wrapS(t, b.s + b.vs * dt);
    b.l += b.vl * dt;
    return ev;
  }
  const speed = Math.hypot(b.vs, b.vl);
  const fwd = b.vs * Math.cos(b.yaw) + b.vl * Math.sin(b.yaw);
  const sf = Math.min(1, Math.abs(fwd) / 18) * (1 - Math.min(0.35, Math.abs(fwd) / 300));
  b.comboT = (b.comboT ?? 99) + dt;
  b.hop = Math.max(0, (b.hop || 0) - dt);
  // ---- DERRAPE: empezar ----
  if (!b.drifting && inp.drift && Math.abs(inp.steer) > 0.3 && fwd > 22 && !b.air) {
    b.drifting = true; b.ddir = Math.sign(inp.steer); b.dT = 0; b.dCharge = 0; b.tier = 0; b.dPts = 0;
    b.hop = 0.28;                 // saltito al cruzar la popa
    ev.push('drift');
  }
  // ---- timón ----
  // El derrape separa TRAYECTORIA (controlable: el timón regula el radio) y ÁNGULO (visual: el
  // velero cruza la popa 25-45º, como en los grandes arcades de drift). b.dAng es ese ángulo.
  let slip = 0, rel = 0;
  if (b.drifting) {
    // contravolante = curva abierta, neutro = media, todo hacia dentro = horquilla
    rel = Math.max(-1, Math.min(1, inp.steer * b.ddir));
    const rate = H.turn * (0.5 + 0.55 * rel) * sf * (H.driftBonus ? 1.06 : 1);
    b.yaw += b.ddir * rate * dt;
    const want = b.ddir * (0.58 + 0.2 * rel) * Math.min(1, b.dT * 5 + 0.3);
    b.dAng = (b.dAng || 0) + (want - (b.dAng || 0)) * Math.min(1, dt * 9);
  } else {
    b.dAng = (b.dAng || 0) * Math.exp(-dt * 9);
    // timón de coche: más suave cuanto más rápido (a toda vela ~55 %), así un toque de teclado
    // corrige sin hacer eses
    const hi = 1 / (1 + Math.max(0, Math.abs(fwd) - 25) / 55);
    const turn = H.turn * (b.air ? 0.35 : 1) * hi;
    b.yaw += inp.steer * turn * sf * dt * Math.sign(fwd || 1);
    // sin timón, la Corriente te endereza hacia el sentido de la pista (en curva hay que seguir girando)
    if (!b.air && Math.abs(inp.steer) < 0.1) b.yaw *= Math.exp(-dt * 1.7);
  }
  // ---- empuje ----
  b.turbo = !!(inp.turbo && b.boost > 0.01 && !b.air);
  b.mini = Math.max(0, (b.mini || 0) - dt);
  const top = H.top * (b.turbo ? PHYS.turboTop : 1) * (b.mini > 0 ? 1.2 : 1) * (env.slipstream ? PHYS.slipTop : 1);
  let acc = 0;
  if (!b.air) {
    if (inp.thr > 0) acc += H.accel * inp.thr * (b.turbo ? PHYS.turboAccel : b.mini > 0 ? 1.8 : 1) * Math.max(0, 1 - Math.max(0, fwd) / top);
    if (inp.brk > 0) acc -= fwd > 1 ? PHYS.brake * inp.brk : PHYS.reverse * inp.brk * (fwd > -15 ? 1 : 0);
    if (fwd > top) acc -= (fwd - top) * 1.6; // pasado de vueltas: frena suave
  }
  if (b.turbo) b.boost = Math.max(0, b.boost - PHYS.turboUse * dt);
  const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw);
  b.vs += cy * acc * dt; b.vl += sy * acc * dt;
  // ---- agarre lateral: en derrape casi no hay; si el ángulo se pasa, se autocorrige (sin trompos) ----
  let lat = -b.vs * sy + b.vl * cy;
  const along = b.vs * cy + b.vl * sy;
  slip = Math.atan2(Math.abs(lat), Math.max(1, Math.abs(along)));
  b.slipA = Math.atan2(-lat, Math.max(1, Math.abs(along))); // morro respecto al rumbo real (con signo)
  let grip = b.air ? 0.4 : H.grip;
  if (b.drifting) grip = H.grip * 0.7; // desliza un poco, pero la trayectoria manda
  const nl = lat * Math.exp(-grip * dt);
  b.vs += -sy * (nl - lat); b.vl += cy * (nl - lat);
  lat = nl;
  b.drift = b.drifting ? Math.min(1, b.drift + dt * 5) : Math.max(0, b.drift - dt * 4);
  // ---- DERRAPE: carga, puntos y final ----
  if (b.drifting) {
    b.dT += dt;
    const sp = Math.min(1, Math.max(0, fwd) / 55);
    // carga más rápido cuanto más cerrado y más rápido derrapes
    const ang = Math.abs(b.dAng);
    b.dCharge += dt * (0.55 + 0.75 * (rel + 1) / 2) * sp * (H.driftBonus || 1);
    const tier = b.dCharge > 3.3 ? 3 : b.dCharge > 2.0 ? 2 : b.dCharge > 0.9 ? 1 : 0;
    if (tier > b.tier) { b.tier = tier; ev.push('tier'); }
    b.dPts += dt * (ang * 57.3) * Math.max(0, fwd) * 0.5;
    b.boost = Math.min(1, b.boost + 0.18 * sp * dt * (H.boostMul || 1));
    b.vs *= Math.exp(-0.05 * dt); b.vl *= Math.exp(-0.05 * dt); // el derrape apenas frena
    const end = !inp.drift || fwd < 12 || b.air;
    if (end) {
      // el impulso va en el rumbo real (el ángulo visual se recoge solo)
      const vd = Math.atan2(b.vl, b.vs);
      if (b.tier > 0 && !b.air) {
        const kick = [0, 11, 18, 27][b.tier];
        b.vs += Math.cos(vd) * kick; b.vl += Math.sin(vd) * kick;
        b.mini = [0, 0.7, 1.1, 1.6][b.tier];
        ev.push('mini');
      }
      b.combo = b.comboT < 1.6 ? Math.min(5, (b.combo || 1) + 1) : 1;
      b.lastBank = Math.round(b.dPts * b.combo);
      b.style = (b.style || 0) + b.lastBank;
      b.comboT = 0;
      ev.push('bank');
      b.drifting = false; b.lastTier = b.tier; b.tier = 0;
    }
  }
  if (env.slipstream && !b.air) b.boost = Math.min(1, b.boost + PHYS.slipCharge * dt);
  // resistencia
  const dr = Math.exp(-PHYS.drag * dt * (b.air ? 0.3 : 1) * (inp.thr > 0 ? 0.6 : 1.4));
  b.vs *= dr; b.vl *= dr;
  // ---- el marco gira con la pista ----
  // en el aire el velero sigue la curva de la pista (arcade): si no, en un vuelo de 100 m
  // una curva suave lo sacaba ~12 m por un lado y caía fuera
  const a = b.air ? 0 : -fr.k * b.vs * dt;
  const ca = Math.cos(a), sa = Math.sin(a);
  const vs2 = b.vs * ca - b.vl * sa, vl2 = b.vs * sa + b.vl * ca;
  b.vs = vs2; b.vl = vl2;
  b.yaw += a;
  while (b.yaw > Math.PI) b.yaw -= Math.PI * 2;
  while (b.yaw < -Math.PI) b.yaw += Math.PI * 2;
  // ---- avance ----
  const s0 = b.s;
  b.s = wrapS(t, b.s + b.vs * dt);
  b.l += b.vl * dt;
  // ---- placas de turbo y rampas ----
  const f2 = frameAt(t, b.s, _f);
  b.padT = Math.max(0, b.padT - dt);
  if (!b.air && (f2.f & 4) && b.padT <= 0) {
    for (const p of t.pads) {
      let ds = b.s - p.s; if (ds < 0) ds += t.L;
      if (ds >= 0 && ds < p.len && Math.abs(b.l - p.l) < 3.6) {
        b.vs += Math.cos(b.yaw) * PHYS.padBoost; b.vl += Math.sin(b.yaw) * PHYS.padBoost * 0.3;
        b.padT = 1; ev.push('pad'); break;
      }
    }
  }
  const f0 = frameAt(t, s0, {}).f;
  const onRamp = (f0 & 2) && !(f2.f & 2);
  if (!b.air && onRamp && b.vs > 10) {
    b.air = true; b.vh = b.vs * PHYS.rampKick + 4; ev.push('ramp');
  }
  // loma: un vuelo corto que cae otra vez sobre la cinta
  if (!b.air && (f0 & 8) && !(f2.f & 8) && b.vs > 10) { b.air = true; b.vh = b.vs * 0.17 + 3; ev.push('ramp'); }
  // ---- vertical: vuelo y aterrizaje ----
  const half = f2.w / 2;
  if (b.air) {
    b.vh -= PHYS.airGravity * dt;
    b.h += b.vh * dt;
    if (b.h <= 0) {
      const over = Math.abs(b.l) <= half + 0.6 && !(f2.f & 1);
      if (over) { b.h = 0; b.vh = 0; b.air = false; ev.push('land'); }
      else if (b.h < -2) { b.falling = 0.001; ev.push('fall'); failDrift(b, ev); }
    }
  } else {
    // sobre la cinta: ¿hay hueco debajo o se ha salido por el borde?
    if (f2.f & 1) { b.air = true; b.vh = 0; }
    else if (Math.abs(b.l) > half) {
      const out = Math.abs(b.l) - half;
      if (out < PHYS.edgeSoft) {
        // la corriente del borde empuja hacia dentro y frena
        const sgn = Math.sign(b.l);
        if (b.drifting && out > 0.6) failDrift(b, ev);
        b.vl -= sgn * (18 + out * 30) * dt;
        b.vs *= Math.exp(-0.9 * dt);
      } else { b.air = true; b.vh = 0; b.falling = 0.001; ev.push('fall'); failDrift(b, ev); }
    }
  }
  return ev;
}

// ¿la barca debe reaparecer? (tras caer lo bastante)
export function shouldRespawn(b) { return b.falling > 0 && (b.h < -PHYS.fallDepth || b.falling > 2.2); }

// reaparecer en el último arco de control, centrado y algo lanzado
export function respawn(b, t, s) {
  b.s = s; b.l = 0; b.h = 0; b.vh = 0; b.vs = 32; b.vl = 0; b.yaw = 0; b.air = false; b.falling = 0; b.drift = 0; b.turbo = false; b.drifting = false; b.tier = 0; b.mini = 0;
}

// choque entre dos barcas (en coordenadas de pista). Devuelve true si chocaron
export function collide(a, b, t) {
  if (a.falling || b.falling) return false;
  let ds = b.s - a.s; if (ds > t.L / 2) ds -= t.L; if (ds < -t.L / 2) ds += t.L;
  const dl = b.l - a.l, dh = b.h - a.h;
  if (Math.abs(ds) > 4.4 || Math.abs(dl) > 2.6 || Math.abs(dh) > 2.5) return false;
  // elipse: largas a lo largo, estrechas a lo ancho
  const ex = ds / 4.2, el = dl / 2.3;
  const d2 = ex * ex + el * el;
  if (d2 >= 1) return false;
  const d = Math.sqrt(d2) || 0.01;
  const nx = (ex / d), nl = (el / d);
  const pen = (1 - d);
  const ma = (HULLS[a.hull] || HULLS[0]).mass, mb = (HULLS[b.hull] || HULLS[0]).mass;
  const wa = mb / (ma + mb), wb = ma / (ma + mb);
  a.s = wrapS(t, a.s - nx * pen * 2.1 * wa); a.l -= nl * pen * 1.2 * wa;
  b.s = wrapS(t, b.s + nx * pen * 2.1 * wb); b.l += nl * pen * 1.2 * wb;
  // intercambio de velocidad lateral (empujón)
  const rel = (b.vl - a.vl) * nl + (b.vs - a.vs) * nx;
  if (rel < 0) {
    const j = -rel * 1.25;
    a.vl -= j * nl * wa * 1.4; a.vs -= j * nx * wa;
    b.vl += j * nl * wb * 1.4; b.vs += j * nx * wb;
  }
  return true;
}

// derrape fallido (tocar el borde o caer): se pierden los puntos y el mini-turbo
function failDrift(b, ev) {
  if (!b.drifting) return;
  b.drifting = false; b.tier = 0; b.dCharge = 0; b.dPts = 0; b.combo = 1; b.comboT = 99;
  ev.push('dfail');
}
