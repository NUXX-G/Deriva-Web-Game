// =====================================================================
//  EXPEDICIÓN - Islas generadas por semilla y movimiento de los héroes
//  Cada isla es un contorno irregular (radio por ángulo) sobre el abismo,
//  con obstáculos circulares (rocas, árboles, ruinas), el Faro roto, un
//  par de altares de mejora y la zona de llegada de la expedición.
//  Bioma por isla: praderas, bosque de la Espesura, páramo de la Forja,
//  ruinas de los Alados y, al final, el Ojo del Abismo (isla del Titán).
// =====================================================================
import { DASH } from './defs.js';

export const BIOMES = [
  { key: 'pradera', name: 'Praderas sin nombre', ground: '#7fb85a', ground2: '#5f9a48', rock: '#8a8478', accent: '#d8b46a', fog: '#cfe3c0', sky: ['#3a6fb0', '#bfe0f0', '#f4f0dc'], trees: 0.5, ruins: 0.2 },
  { key: 'bosque', name: 'Bosque Hondo', ground: '#4f8f3c', ground2: '#3a6e2e', rock: '#6a5a48', accent: '#c07bff', fog: '#a8c89a', sky: ['#1f4a5e', '#a8d090', '#e8f0c0'], trees: 1, ruins: 0.1 },
  { key: 'paramo', name: 'Páramo de Ceniza', ground: '#8a7a62', ground2: '#6a5a4a', rock: '#4b4550', accent: '#ff8a3a', fog: '#d8a884', sky: ['#3b2a52', '#e8875a', '#ffc98f'], trees: 0.15, ruins: 0.5 },
  { key: 'ruinas', name: 'Ruinas Aladas', ground: '#a9c98a', ground2: '#8fb070', rock: '#d9d3c4', accent: '#9fd8ff', fog: '#d6e8f8', sky: ['#1d55c0', '#acd8ff', '#f0f8ff'], trees: 0.25, ruins: 1 },
  { key: 'abismo', name: 'Ojo del Abismo', ground: '#4a4a6a', ground2: '#35354f', rock: '#2a2838', accent: '#6ff0e6', fog: '#4a3f6e', sky: ['#0b0820', '#3b2a6e', '#8a5ab0'], trees: 0, ruins: 0.6 },
];

function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function generateIsland(seed, index, nPlayers = 4, total = 5) {
  const R = rng(seed * 13 + index * 7919);
  const final = index === total - 1;
  const biome = final ? BIOMES[4] : BIOMES[(seed + index) % 4];
  const base = (final ? 40 : 46) + Math.min(20, nPlayers * 1.4) + index * 2;
  // contorno: suma de armónicos (con forma de isla, sin agujeros)
  const N = 96, radius = new Float32Array(N);
  const harm = [];
  for (let k = 2; k <= 7; k++) harm.push([k, (R() - 0.5) * (final ? 0.08 : 0.32) / Math.sqrt(k), R() * Math.PI * 2]);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    let r = 1;
    for (const [k, amp, ph] of harm) r += amp * Math.sin(k * a + ph);
    radius[i] = base * Math.max(0.55, r);
  }
  const radiusAt = (a) => {
    a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const f = (a / (Math.PI * 2)) * N, i = Math.floor(f) % N, t = f - Math.floor(f);
    return radius[i] * (1 - t) + radius[(i + 1) % N] * t;
  };
  const inside = (x, z, margin = 0) => Math.hypot(x, z) < radiusAt(Math.atan2(z, x)) - margin;

  // obstáculos
  const obstacles = [];
  const clear = (x, z, r) => obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r + 1.2);
  const place = (kind, r, tries = 30, minC = 9) => {
    for (let t = 0; t < tries; t++) {
      const a = R() * Math.PI * 2, d = minC + R() * (radiusAt(a) - minC - r - 2);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (inside(x, z, r + 1.5) && clear(x, z, r)) { const o = { kind, x, z, r, rot: R() * 6, v: R() }; obstacles.push(o); return o; }
    }
    return null;
  };
  // el Faro roto: lejos de la llegada
  const startA = R() * Math.PI * 2;
  const start = [Math.cos(startA) * base * 0.55, Math.sin(startA) * base * 0.55];
  const faroA = startA + Math.PI + (R() - 0.5) * 0.8;
  const faro = final ? { x: 0, z: 0, r: 2.2 } : { x: Math.cos(faroA) * base * 0.5, z: Math.sin(faroA) * base * 0.5, r: 2.2 };
  obstacles.push({ kind: 'faro', x: faro.x, z: faro.z, r: faro.r, rot: 0, v: 0 });
  // reservar la llegada y el claro del faro
  obstacles.push({ kind: 'void', x: start[0], z: start[1], r: 6, rot: 0, v: 0 });
  obstacles.push({ kind: 'void', x: faro.x, z: faro.z, r: final ? 18 : 8, rot: 0, v: 0 });
  const area = Math.PI * base * base;
  const nTrees = Math.floor((area / 90) * biome.trees);
  const nRocks = Math.floor(area / 260);
  const nRuins = Math.floor((area / 400) * biome.ruins);
  for (let i = 0; i < nRuins; i++) place('ruin', 1.6 + R() * 1.4);
  for (let i = 0; i < nRocks; i++) place('rock', 0.9 + R() * 1.8);
  for (let i = 0; i < nTrees; i++) place('tree', 0.7 + R() * 0.5);
  // altares de mejora (1-2 por isla, no en la final)
  const altars = [];
  if (!final) for (let i = 0; i < 1 + (R() < 0.6 ? 1 : 0); i++) { const o = place('altar', 1.2, 40, 14); if (o) altars.push({ x: o.x, z: o.z, used: false }); }
  // puntos de aparición de enemigos: cerca del borde
  const spawns = [];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; const d = radiusAt(a) - 4; spawns.push([Math.cos(a) * d, Math.sin(a) * d]); }

  return {
    seed, index, final, biome, base, radius: Array.from(radius), N, start, faro, altars, spawns,
    obstacles: obstacles.filter((o) => o.kind !== 'void'),
    radiusAt, inside,
  };
}

// vuelve a montar las funciones tras recibir la isla por red (solo números)
export function hydrateIsland(isl) {
  const N = isl.N, radius = isl.radius;
  isl.radiusAt = (a) => {
    a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const f = (a / (Math.PI * 2)) * N, i = Math.floor(f) % N, t = f - Math.floor(f);
    return radius[i] * (1 - t) + radius[(i + 1) % N] * t;
  };
  isl.inside = (x, z, margin = 0) => Math.hypot(x, z) < isl.radiusAt(Math.atan2(z, x)) - margin;
  return isl;
}

// ---------- movimiento de los héroes (cliente y servidor) ----------
export function newHero(x, z) {
  return { x, z, vx: 0, vz: 0, face: 0, dashT: 0, dashCd: 0, dashes: 1, dashMax: 1, dvx: 0, dvz: 0, iT: 0 };
}

// inp: { mx, mz (dirección -1..1 en el mundo), dash (flanco), face }
export function stepHero(isl, h, inp, speed, dt, slow = 1) {
  const ev = [];
  h.face = inp.face ?? h.face;
  h.iT = Math.max(0, h.iT - dt);
  if (h.dashes < h.dashMax) { h.dashCd -= dt; if (h.dashCd <= 0) { h.dashes++; h.dashCd = h.dashes < h.dashMax ? DASH.cd : 0; } }
  if (inp.dash && h.dashes > 0 && h.dashT <= 0) {
    let dx = inp.mx || 0, dz = inp.mz || 0;
    const l = Math.hypot(dx, dz);
    if (l < 0.1) { dx = Math.sin(h.face); dz = Math.cos(h.face); } else { dx /= l; dz /= l; }
    h.dvx = dx * DASH.speed; h.dvz = dz * DASH.speed; h.dashT = DASH.time; h.iT = DASH.iframes;
    if (h.dashes === h.dashMax) h.dashCd = DASH.cd;
    h.dashes--;
    ev.push('dash');
  }
  if (h.dashT > 0) { h.dashT -= dt; h.vx = h.dvx; h.vz = h.dvz; }
  else {
    let mx = inp.mx || 0, mz = inp.mz || 0;
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const k = Math.min(1, dt * 14);
    h.vx += (mx * speed * slow - h.vx) * k; h.vz += (mz * speed * slow - h.vz) * k;
  }
  let nx = h.x + h.vx * dt, nz = h.z + h.vz * dt;
  // obstáculos (círculos): empujar fuera
  for (const o of isl.obstacles) {
    const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz), min = o.r + 0.45;
    if (d < min && d > 1e-4) { nx = o.x + (dx / d) * min; nz = o.z + (dz / d) * min; }
  }
  // borde de la isla: los héroes no se caen (el abismo es para los enemigos)
  const a = Math.atan2(nz, nx), rmax = isl.radiusAt(a) - 0.8, d = Math.hypot(nx, nz);
  if (d > rmax) { nx *= rmax / d; nz *= rmax / d; }
  h.x = nx; h.z = nz;
  return ev;
}
