// =====================================================================
//  Generación de mapa determinista (se ejecuta en servidor y cliente)
// =====================================================================
import { T, mapSizeFor, faroCount } from './defs.js';

export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Ruido de valor 2D suave
export function makeNoise(seed) {
  const r = rng(seed);
  const P = new Float32Array(256 * 256);
  for (let i = 0; i < P.length; i++) P[i] = r();
  const at = (x, y) => P[((y & 255) << 8) | (x & 255)];
  const sm = (t) => t * t * (3 - 2 * t);
  return function (x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = sm(x - xi), yf = sm(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}

export function generateMap(nPlayers, modeKey, seed) {
  const S = mapSizeFor(nPlayers, modeKey);
  const R = rng(seed);
  const noise = makeNoise(seed + 17);
  const tiles = new Uint8Array(S * S);
  const cx = S / 2, cz = S / 2;

  const sectors = nPlayers === 2 ? 4 : nPlayers === 3 ? 6 : nPlayers;
  const playerSectors = [];
  const step = sectors / nPlayers;
  for (let i = 0; i < nPlayers; i++) playerSectors.push(Math.round(i * step));

  const rCenter = 0.14 * S;
  const rIn = 0.19 * S;
  const rOut = 0.29 * S;
  const rA = rOut + 2;
  const rB = 0.485 * S;
  const rRing = (rA + rB) / 2;
  const ringHalf = (rB - rA) / 2;
  const angle0 = -Math.PI / 2 + (R() - 0.5) * 0.4;

  const setLand = (x, z) => {
    x = Math.floor(x); z = Math.floor(z);
    if (x < 1 || z < 1 || x >= S - 1 || z >= S - 1) return;
    tiles[z * S + x] = T.LAND;
  };
  const inBand = (x, z) => {
    const r = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
    return r > rIn - 0.5 && r < rOut + 0.5;
  };
  const blob = (bx, bz, rad, rough = 0.22, nscale = 0.18) => {
    const R2 = Math.ceil(rad * (1 + rough)) + 1;
    for (let z = Math.floor(bz - R2); z <= bz + R2; z++) {
      for (let x = Math.floor(bx - R2); x <= bx + R2; x++) {
        const dx = x + 0.5 - bx, dz = z + 0.5 - bz;
        const d = Math.hypot(dx, dz);
        const n = noise(x * nscale + 31.7, z * nscale + 11.3) - 0.5;
        if (d < rad * (1 + n * rough * 2)) { if (!inBand(x, z)) setLand(x, z); }
      }
    }
  };
  const thickLine = (x1, z1, x2, z2, w) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.ceil(len * 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x1 + (x2 - x1) * t, pz = z1 + (z2 - z1) * t;
      for (let oz = -w; oz <= w; oz++) for (let ox = -w; ox <= w; ox++) {
        if (ox * ox + oz * oz <= w * w + 0.5) {
          const tx = Math.floor(px + ox), tz = Math.floor(pz + oz);
          if (!inBand(tx, tz)) setLand(tx, tz);
        }
      }
    }
  };
  const polar = (ang, r) => [cx + Math.cos(ang) * r, cz + Math.sin(ang) * r];

  // ---------- Isla central ----------
  blob(cx, cz, rCenter, 0.12, 0.12);

  // ---------- Anillo exterior ----------
  const sectorAng = (2 * Math.PI) / sectors;
  const arc = rRing * sectorAng;
  const baseR = Math.min(ringHalf + 1, arc * 0.32);
  const expR = Math.min(ringHalf * 0.8, Math.max(8, arc * 0.22));
  const bases = [];
  const expansions = [];
  const islets = [];
  const slots = [];
  const bridgeHints = [];

  for (let s = 0; s < sectors; s++) {
    const a = angle0 + s * sectorAng;
    const [bx, bz] = polar(a, rRing);
    blob(bx, bz, baseR, 0.15, 0.15);
    const isPlayer = playerSectors.indexOf(s);
    bases.push({ x: bx, z: bz, angle: a, player: isPlayer, sector: s });

    // Expansión conectada por cuello
    const dExp = baseR + expR + 3;
    const aExp = a + dExp / rRing;
    const [ex, ez] = polar(aExp, rRing + (R() - 0.5) * 4);
    blob(ex, ez, expR, 0.2, 0.2);
    thickLine(bx, bz, ex, ez, 2);
    expansions.push({ x: ex, z: ez, angle: aExp, sector: s });

    // Islotes de paso hasta la siguiente base
    const aNext = a + sectorAng;
    const gapStart = aExp + expR / rRing;
    const gapEnd = aNext - baseR / rRing;
    const remArc = (gapEnd - gapStart) * rRing;
    const k = Math.max(0, Math.floor((remArc - 8) / 16));
    const isletR = 5;
    const gap = (remArc - k * isletR * 2) / (k + 1);
    let cursor = gapStart;
    let prev = [ex, ez];
    for (let i = 0; i < k; i++) {
      cursor += (gap + isletR) / rRing;
      const [ix, iz] = polar(cursor, rRing + (R() - 0.5) * 6);
      blob(ix, iz, isletR, 0.25, 0.25);
      islets.push({ x: ix, z: iz });
      bridgeHints.push({ from: prev, to: [ix, iz] });
      prev = [ix, iz];
      cursor += isletR / rRing;
    }
    const [nx, nz] = polar(aNext, rRing);
    bridgeHints.push({ from: prev, to: [nx, nz] });

    // Slots de anclaje (uno frente a la base y uno frente a la expansión)
    slots.push({ angle: a });
    slots.push({ angle: aExp });
  }

  // ---------- Muelles hacia la Corriente ----------
  for (const sl of slots) {
    const [ix, iz] = polar(sl.angle, rCenter - 3);
    const [jx, jz] = polar(sl.angle, rIn - 1.2);
    thickLine(ix, iz, jx, jz, 2);
    const [ox, oz] = polar(sl.angle, rOut + 1.2);
    const [px, pz] = polar(sl.angle, rRing);
    thickLine(ox, oz, px, pz, 2);
  }

  // ---------- Limpieza: quitar tiles sueltos ----------
  for (let pass = 0; pass < 2; pass++) {
    for (let z = 1; z < S - 1; z++) for (let x = 1; x < S - 1; x++) {
      const i = z * S + x;
      let n = 0;
      if (tiles[i - 1]) n++; if (tiles[i + 1]) n++; if (tiles[i - S]) n++; if (tiles[i + S]) n++;
      if (tiles[i] && n <= 1) tiles[i] = T.VOID;
      else if (!tiles[i] && n >= 3 && !inBand(x, z)) tiles[i] = T.LAND;
    }
  }

  // ---------- Islas errantes ----------
  const nErrant = sectors;
  const rMid = (rIn + rOut) / 2;
  const eR = (rOut - rIn) / 2 - 1.6;
  const errant = [];
  for (let i = 0; i < nErrant; i++) {
    const shape = [];
    const lr = rng(seed * 7 + i * 131);
    const ln = makeNoise(seed + 1000 + i);
    const RR = Math.ceil(eR);
    for (let dz = -RR; dz <= RR; dz++) for (let dx = -RR; dx <= RR; dx++) {
      const d = Math.hypot(dx + 0.5, dz + 0.5);
      const n = ln(dx * 0.3 + 5, dz * 0.3 + 5) - 0.5;
      if (d < eR * (1 + n * 0.25) && d < eR + 0.3) shape.push([dx, dz]);
    }
    errant.push({ shape, slot: i * 2, seed: Math.floor(lr() * 1e6) });
  }
  const slotPos = slots.map((sl) => {
    const [x, z] = polar(sl.angle, rMid);
    return { angle: sl.angle, ox: Math.round(x - 0.5), oz: Math.round(z - 0.5) };
  });

  // ---------- Faros ----------
  const nFaros = faroCount(nPlayers);
  const faros = [{ x: Math.round(cx) - 1.5 + 1.5, z: Math.round(cz) - 1.5 + 1.5 }];
  for (let i = 0; i < nFaros - 1; i++) {
    const a = angle0 + Math.PI / sectors + (i * 2 * Math.PI) / (nFaros - 1);
    const [fx, fz] = polar(a, rCenter * 0.62);
    faros.push({ x: Math.round(fx), z: Math.round(fz) });
  }
  // asegurar tierra bajo los faros
  for (const f of faros) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) setLand(f.x + dx, f.z + dz);

  // ---------- Recursos ----------
  const resources = [];
  const used = new Set();
  const isLand = (x, z) => x >= 0 && z >= 0 && x < S && z < S && tiles[z * S + x] === T.LAND;
  const free = (x, z, sz) => {
    for (let dz = -1; dz <= sz; dz++) for (let dx = -1; dx <= sz; dx++) {
      if (used.has((z + dz) * S + x + dx)) return false;
    }
    for (let dz = 0; dz < sz; dz++) for (let dx = 0; dx < sz; dx++) if (!isLand(x + dx, z + dz)) return false;
    return true;
  };
  const mark = (x, z, sz, pad = 0) => {
    for (let dz = -pad; dz < sz + pad; dz++) for (let dx = -pad; dx < sz + pad; dx++) used.add((z + dz) * S + x + dx);
  };
  const place = (type, px, pz, rich = false, sz = type === 'mineral' ? 2 : 1) => {
    // buscar casilla libre cercana
    for (let r = 0; r < 6; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = Math.floor(px) + dx, z = Math.floor(pz) + dz;
        if (free(x, z, sz)) {
          mark(x, z, sz);
          resources.push({ type, x: x + sz / 2, z: z + sz / 2, size: sz, rich });
          return true;
        }
      }
    }
    return false;
  };

  // reservar zonas de núcleo
  const starts = [];
  for (const b of bases) {
    if (b.player < 0) continue;
    const coreX = Math.round(b.x - 2.5), coreZ = Math.round(b.z - 2.5);
    for (let dz = -2; dz < 7; dz++) for (let dx = -2; dx < 7; dx++) { setLand(coreX + dx, coreZ + dz); used.add((coreZ + dz) * S + coreX + dx); }
    starts[b.player] = { x: coreX, z: coreZ, angle: b.angle };
  }
  for (const f of faros) mark(Math.round(f.x - 1.5), Math.round(f.z - 1.5), 3, 2);

  for (const b of bases) {
    const out = b.angle; // dirección hacia fuera
    const n = b.player >= 0 ? 8 : 6;
    for (let i = 0; i < n; i++) {
      const a = out + (-0.95 + (1.9 * i) / (n - 1));
      const d = 8.5 + (i % 2) * 1.2;
      place('eter', b.x + Math.cos(a) * d * 0.9 + Math.cos(out) * 0.5, b.z + Math.sin(a) * d * 0.9 + Math.sin(out) * 0.5);
    }
    for (const sgn of [-1, 1]) {
      const a = out + sgn * 1.75;
      place('mineral', b.x + Math.cos(a) * 8.5 - 1, b.z + Math.sin(a) * 8.5 - 1);
    }
  }
  for (const e of expansions) {
    for (let i = 0; i < 5; i++) {
      const a = e.angle + (i / 5) * Math.PI * 1.2 - 0.3;
      place('eter', e.x + Math.cos(a) * (expR * 0.55), e.z + Math.sin(a) * (expR * 0.55));
    }
    place('mineral', e.x - 1 + Math.cos(e.angle + Math.PI) * 3, e.z - 1 + Math.sin(e.angle + Math.PI) * 3);
  }
  for (const it of islets) {
    place('eter', it.x - 1, it.z);
    place('eter', it.x + 1, it.z + 1);
  }
  // centro: mineral rico entre faros
  for (let i = 0; i < 4; i++) {
    const a = angle0 + (i * Math.PI) / 2 + Math.PI / 4;
    place('mineral', cx + Math.cos(a) * rCenter * 0.35 - 1, cz + Math.sin(a) * rCenter * 0.35 - 1, true);
  }

  // recursos de islas errantes (coordenadas locales)
  const errantRes = [];
  for (let i = 0; i < errant.length; i++) {
    const list = [];
    const pts = [[-3, -2], [2, -3], [3, 2], [-2, 3]];
    for (const [dx, dz] of pts) list.push({ type: 'eter', dx: dx + 0.5, dz: dz + 0.5, size: 1, rich: true });
    list.push({ type: 'mineral', dx: 0, dz: 0, size: 2, rich: true });
    errantRes.push(list);
  }

  return {
    S, seed, tiles, cx, cz, rIn, rOut, rCenter, rRing,
    sectors, slots: slotPos, errant, errantRes, faros, resources, starts, bridgeHints,
    bases: bases.map((b) => ({ x: b.x, z: b.z, player: b.player })),
    islets: islets.map((i) => ({ x: i.x, z: i.z })),
    expansions: expansions.map((e) => ({ x: e.x, z: e.z })),
  };
}
