// =====================================================================
//  DUELO - Mapas generados por semilla (uno nuevo cada ronda)
//  Islotes flotantes sobre el abismo, con tres arquetipos:
//   - 'corona': islote central y satélites alrededor
//   - 'mesetas': rejilla irregular de mesetas a distintas alturas
//   - 'anillo': anillo de islotes con un púlpito central alto
//  Temas por facción: forja (hierro, ladrillo, chimeneas), espesura
//  (madera, troncos, setas-trampolín), alados (mármol, columnas, arcos).
//  Todo es una lista de cajas alineadas con los ejes (colisión exacta y
//  barata) + plataformas de salto + puntos de armas y de aparición.
// =====================================================================
import { MV, newMover, stepMover } from './move.js';

export const MAP_THEMES = {
  forja: { name: 'Fundiciones de la Forja', faction: 'forja' },
  espesura: { name: 'Copas de la Espesura', faction: 'espesura' },
  alados: { name: 'Templetes de los Alados', faction: 'alados' },
};
export const ARCHETYPES = ['corona', 'mesetas', 'anillo', 'fortaleza', 'archipielago'];

// materiales (el cliente los pinta según el tema)
export const M = { TOP: 0, ROCK: 1, WALL: 2, TRIM: 3, CRATE: 4, METAL: 5, WOOD: 6, PAD: 7, ROOF: 8, GLOW: 9 };

function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function generateMap(seed, themeKey, nPlayers = 2, archetype = null) {
  const R = rng(seed * 7 + 13);
  const theme = MAP_THEMES[themeKey] ? themeKey : Object.keys(MAP_THEMES)[seed % 3];
  const arch = ARCHETYPES.includes(archetype) ? archetype : ARCHETYPES[Math.floor(R() * ARCHETYPES.length)];
  const N = Math.max(2, Math.min(20, nPlayers));
  const grow = Math.sqrt(N / 2); // el mapa crece con la gente: 1 (2 jug.) → 3,2 (20 jug.)
  const solids = [], pads = [], islands = [], props = [];
  let stairN = 0; // cada tramo de escalera lleva su id (para las pruebas y los bots)
  const box = (x0, y0, z0, x1, y1, z1, mat, extra) => { const s = { b: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], mat, ...extra }; solids.push(s); return s; };

  // ---------- islotes ----------
  const island = (cx, cz, w, d, top, main = false) => {
    const i = { cx, cz, w, d, top, main, x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, used: [] };
    box(i.x0, top - 2.2, i.z0, i.x1, top, i.z1, M.TOP, { island: islands.length });
    islands.push(i);
    return i;
  };
  const S = 1 + (grow - 1) * 0.55;
  // (mapas ~1,5 veces más grandes que la primera versión: había poco sitio para moverse bien)
  const H2 = () => Math.round((R() * 4.4 - 1.6) * 2) / 2;
  if (arch === 'corona') {
    const cw = (20 + R() * 6) * S;
    island(0, 0, cw, cw * (0.8 + R() * 0.3), 0, true);
    const n = Math.min(9, 3 + Math.floor(N / 3) + Math.floor(R() * 2));
    const ring = cw / 2 + 13 + R() * 4 + grow * 2;
    const a0 = R() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2 + (R() - 0.5) * 0.3;
      island(Math.cos(a) * ring, Math.sin(a) * ring, 11 + R() * 7, 11 + R() * 7, H2());
    }
  } else if (arch === 'mesetas') {
    const g = grow > 2 ? 4 : 3, cell = 23 + grow * 2;
    for (let gx = 0; gx < g; gx++) for (let gz = 0; gz < g; gz++) {
      if (R() < 0.16 && islands.length > 2) continue;
      const cx = (gx - (g - 1) / 2) * cell + (R() - 0.5) * 4, cz = (gz - (g - 1) / 2) * cell + (R() - 0.5) * 4;
      island(cx, cz, 12 + R() * 8, 12 + R() * 8, Math.round((R() * 6 - 2) * 2) / 2, gx === 1 && gz === 1);
    }
  } else if (arch === 'anillo') {
    const n = Math.min(10, 5 + Math.floor(N / 3));
    const ring = 23 + grow * 5.5;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      island(Math.cos(a) * ring, Math.sin(a) * ring, 13 + R() * 6, 13 + R() * 6, Math.round((R() * 2.4 - 1) * 2) / 2);
    }
    island(0, 0, 11, 11, 4.5, true); // púlpito central
  } else if (arch === 'fortaleza') {
    // un islote enorme con torres y pasarelas; satélites para flanquear
    const cw = (32 + R() * 8) * S, cd = cw * (0.8 + R() * 0.2);
    island(0, 0, cw, cd, 0, true);
    const n = 3 + Math.floor(R() * 2) + Math.floor(N / 6);
    const a0 = R() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2;
      const ring = Math.max(cw, cd) / 2 + 12 + R() * 4;
      island(Math.cos(a) * ring, Math.sin(a) * ring, 10 + R() * 5, 10 + R() * 5, Math.round((R() * 5 - 1) * 2) / 2);
    }
  } else {
    // archipiélago: muchos islotes medianos a alturas muy distintas
    const n = Math.min(16, 9 + Math.floor(N / 2));
    const rad = 28 + grow * 7;
    for (let t = 0; islands.length < n && t < 400; t++) {
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * rad;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, w = 12 + R() * 7, d = 12 + R() * 7;
      if (islands.some((i) => Math.abs(i.cx - x) < (i.w + w) / 2 + 5 && Math.abs(i.cz - z) < (i.d + d) / 2 + 5)) continue;
      island(x, z, w, d, Math.round((R() * 8 - 2.5) * 2) / 2, islands.length === 0);
    }
  }

  // ---------- conexiones: árbol de expansión mínima + algún extra ----------
  const dist = (a, b) => Math.hypot(a.cx - b.cx, a.cz - b.cz);
  const edges = [];
  for (let i = 0; i < islands.length; i++) for (let j = i + 1; j < islands.length; j++) edges.push([dist(islands[i], islands[j]), i, j]);
  edges.sort((a, b) => a[0] - b[0]);
  const parent = islands.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const links = [];
  for (const [d, i, j] of edges) {
    if (find(i) !== find(j)) { parent[find(i)] = find(j); links.push([i, j]); }
    else if (d < 22 && R() < 0.25) links.push([i, j]);
  }
  for (const [i, j] of links) connect(islands[i], islands[j]);

  function edgePoint(a, b) {
    // punto del borde de a en dirección a b (sobre el rectángulo)
    const dx = b.cx - a.cx, dz = b.cz - a.cz;
    const tx = dx ? (a.w / 2) / Math.abs(dx) : Infinity, tz = dz ? (a.d / 2) / Math.abs(dz) : Infinity;
    const t = Math.min(tx, tz);
    return [a.cx + dx * t, a.cz + dz * t];
  }
  function connect(a, b) {
    const [ax, az] = edgePoint(a, b), [bx, bz] = edgePoint(b, a);
    const gap = Math.hypot(bx - ax, bz - az), dy = b.top - a.top;
    const horiz = Math.abs(bx - ax) > Math.abs(bz - az);
    const mzz = (az + bz) / 2, mxx = (ax + bx) / 2;
    // el tablero (recto, alineado al eje dominante) tiene que apoyar en los dos islotes
    const fits = horiz ? (mzz - 1.3 > Math.max(a.z0, b.z0) && mzz + 1.3 < Math.min(a.z1, b.z1)) : (mxx - 1.3 > Math.max(a.x0, b.x0) && mxx + 1.3 < Math.min(a.x1, b.x1));
    if (fits && gap < 30 && Math.abs(dy) <= 1.6 && R() < 0.8) {
      const y = Math.min(a.top, b.top), w = 2.2;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const s = horiz ? box(Math.min(ax, bx) - 0.5, y - 0.45, mz - w / 2, Math.max(ax, bx) + 0.5, y, mz + w / 2, M.WOOD, { bridge: true })
        : box(mx - w / 2, y - 0.45, Math.min(az, bz) - 0.5, mx + w / 2, y, Math.max(az, bz) + 0.5, M.WOOD, { bridge: true });
      // escalones hacia el islote más alto
      if (Math.abs(dy) > 0.1) {
        const [hx, hz] = dy > 0 ? [bx, bz] : [ax, az];
        const steps = Math.ceil(Math.abs(dy) / 0.45);
        const ux = horiz ? Math.sign(hx - mx) : 0, uz = horiz ? 0 : Math.sign(hz - mz);
        const sid = ++stairN;
        for (let k = 0; k < steps; k++) {
          const sy = y + (k + 1) * (Math.abs(dy) / steps);
          const cx = hx - ux * (steps - k) * 0.7, cz = hz - uz * (steps - k) * 0.7;
          if (horiz) box(cx - 0.35, y - 0.45, mz - w / 2, cx + 0.35, sy, mz + w / 2, M.WOOD, { stair: sid });
          else box(mx - w / 2, y - 0.45, cz - 0.35, mx + w / 2, sy, cz + 0.35, M.WOOD, { stair: sid });
        }
      }
      // barandillas bajas (no cubren del todo: se dispara por encima)
      return;
    }
    // plataformas de salto en ambos sentidos
    padTo(a, ax, az, b, bx, bz);
    padTo(b, bx, bz, a, ax, az);
  }
  function padTo(a, ax, az, b, bx, bz) {
    // plataforma desplazada a la derecha del enlace y destino también a la derecha:
    // así la plataforma de vuelta (a la derecha del enlace inverso) queda al otro lado
    let ux = b.cx - a.cx, uz = b.cz - a.cz; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    const rx = -uz, rz = ux, side = 1.7;
    const px = clamp(ax - ux * 2.2 + rx * side, a.x0 + 1.4, a.x1 - 1.4);
    const pz = clamp(az - uz * 2.2 + rz * side, a.z0 + 1.4, a.z1 - 1.4);
    const tx = clamp(bx + ux * Math.min(3.5, b.w * 0.3) + rx * side, b.x0 + 1.5, b.x1 - 1.5);
    const tz = clamp(bz + uz * Math.min(3.5, b.d * 0.3) + rz * side, b.z0 + 1.5, b.z1 - 1.5);
    const { dx, dz, hd } = addPad(px, a.top, pz, tx, b.top, tz);
    a.used.push([px - 1.6, pz - 1.6, px + 1.6, pz + 1.6]);
    // pasillo libre de cobertura en la dirección del salto
    for (let k = 1; k <= 4; k++) { const cx = px + (dx / hd) * k * 1.6, cz = pz + (dz / hd) * k * 1.6; a.used.push([cx - 1, cz - 1, cx + 1, cz + 1]); }
  }
  function addPad(px, py, pz, tx, ty, tz, extraT = 0) {
    const dx = tx - px, dz = tz - pz, dy = ty - py;
    const hd = Math.hypot(dx, dz);
    const T = Math.max(0.85, Math.min(1.7, hd / 15)) + extraT;
    const vy = (dy + 0.5 * MV.G * T * T) / T;
    const sb = box(px - 0.8, py, pz - 0.8, px + 0.8, py + 0.18, pz + 0.8, M.PAD);
    pads.push({ x: px, y: py + 0.18, z: pz, r: 0.85, v: [dx / T, vy, dz / T], to: [tx, ty, tz], T, solid: sb });
    return { dx, dz, hd };
  }

  // ---------- cobertura y estructuras ----------
  const free = (i, x0, z0, x1, z1, m = 1.2) => {
    if (x0 < i.x0 + 0.8 || x1 > i.x1 - 0.8 || z0 < i.z0 + 0.8 || z1 > i.z1 - 0.8) return false;
    for (const u of i.used) if (x1 + m > u[0] && x0 - m < u[2] && z1 + m > u[1] && z0 - m < u[3]) return false;
    return true;
  };
  const mark = (i, x0, z0, x1, z1) => i.used.push([x0, z0, x1, z1]);
  const tryPlace = (i, w, d, fn, tries = 14) => {
    for (let t = 0; t < tries; t++) {
      const x = i.x0 + 1 + w / 2 + R() * (i.w - 2 - w), z = i.z0 + 1 + d / 2 + R() * (i.d - 2 - d);
      if (free(i, x - w / 2, z - d / 2, x + w / 2, z + d / 2)) { mark(i, x - w / 2, z - d / 2, x + w / 2, z + d / 2); fn(x, z); return true; }
    }
    return false;
  };
  const accentMat = theme === 'forja' ? M.METAL : theme === 'espesura' ? M.WOOD : M.TRIM;

  // tramo de escalera de columnas (cada escalón sube 0,48 y mide 0,62): sube en +z desde (x0..x1, z0)
  const flight = (x0, x1, z0, y0, n, mat) => { const sid = ++stairN; for (let k = 0; k < n; k++) box(x0, y0, z0 + k * 0.62, x1, y0 + (k + 1) * 0.48, z0 + (k + 1) * 0.62, mat, { stair: sid }); return z0 + n * 0.62; };
  // lo mismo girado: sube en +x desde (x0, z0..z1)
  const flightX = (z0, z1, x0, y0, n, mat) => { const sid = ++stairN; for (let k = 0; k < n; k++) box(x0 + k * 0.62, y0, z0, x0 + (k + 1) * 0.62, y0 + (k + 1) * 0.48, z1, mat, { stair: sid }); return x0 + n * 0.62; };

  for (const i of islands) {
    const y = i.top, area = i.w * i.d;
    // torre de vigía: cuatro postes, plataforma con parapeto y escalera exterior (se puede pasar por debajo)
    if (area > 170 && R() < (i.main ? 0.95 : 0.5)) {
      const n = 7 + Math.floor(R() * 4), h = n * 0.48, run = n * 0.62, D = Math.max(4.4, run + 0.4);
      tryPlace(i, 5.8, D, (xc, zc) => {
        const tx = xc - 0.7, z1 = zc + D / 2 - 0.2, tz = z1 - 2;
        for (const [px, pz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) box(tx + px - 0.3, y, tz + pz - 0.3, tx + px + 0.3, y + h - 0.35, tz + pz + 0.3, accentMat);
        box(tx - 2, y + h - 0.35, tz - 2, tx + 2, y + h, tz + 2, M.ROOF);
        box(tx - 2, y + h, tz - 2, tx + 2, y + h + 1, tz - 1.75, M.WALL);
        box(tx - 2, y + h, tz - 2, tx - 1.75, y + h + 1, tz + 2, M.WALL);
        box(tx - 2, y + h, tz + 1.75, tx + 2, y + h + 1, tz + 2, M.WALL);
        flight(tx + 2.05, tx + 3.45, z1 - run, y, n, accentMat);
      });
    }
    // pasarela elevada sobre postes, con escalera en un extremo: se pelea arriba y abajo
    if (area > 150 && R() < 0.55) {
      const L = 7 + R() * 4, n = 5, run = n * 0.62, hh = n * 0.48, alongX = R() < 0.5;
      tryPlace(i, alongX ? L + run : 2.6, alongX ? 2.6 : L + run, (xc, zc) => {
        if (alongX) {
          const x0 = xc - (L + run) / 2, xs = x0 + run;
          flightX(zc - 1.2, zc + 1.2, x0, y, n, accentMat);
          box(xs, y + hh - 0.3, zc - 1.2, xs + L, y + hh, zc + 1.2, M.WOOD);
          for (let p = 1.5; p < L; p += 3) { box(xs + p - 0.2, y, zc - 1.2, xs + p + 0.2, y + hh - 0.3, zc - 0.8, accentMat); box(xs + p - 0.2, y, zc + 0.8, xs + p + 0.2, y + hh - 0.3, zc + 1.2, accentMat); }
        } else {
          const z0 = zc - (L + run) / 2, zs = z0 + run;
          flight(xc - 1.2, xc + 1.2, z0, y, n, accentMat);
          box(xc - 1.2, y + hh - 0.3, zs, xc + 1.2, y + hh, zs + L, M.WOOD);
          for (let p = 1.5; p < L; p += 3) { box(xc - 1.2, y, zs + p - 0.2, xc - 0.8, y + hh - 0.3, zs + p + 0.2, accentMat); box(xc + 0.8, y, zs + p - 0.2, xc + 1.2, y + hh - 0.3, zs + p + 0.2, accentMat); }
        }
      });
    }
    // ruinas: muro en L con ventanas para asomarse y disparar
    const nRuin = Math.floor(area / 140) + (R() < 0.5 ? 1 : 0);
    for (let k = 0; k < nRuin; k++) {
      const a = 3.5 + R() * 2.5, b2 = 2.5 + R() * 2, hw = 2.7, flip = R() < 0.5 ? 1 : -1;
      tryPlace(i, a, b2, (xc, zc) => {
        const x0 = xc - a / 2, x1 = xc + a / 2, zw = zc - flip * (b2 / 2);
        const z0 = Math.min(zw, zw + flip * 0.4), z1 = Math.max(zw, zw + flip * 0.4);
        box(x0, y, z0, x1, y + 1.0, z1, M.WALL); box(x0, y + 1.9, z0, x1, y + hw, z1, M.WALL);
        for (const px of [x0, xc - 0.25, x1 - 0.5]) box(px, y + 1.0, z0, px + 0.5, y + 1.9, z1, M.WALL);
        const zz0 = Math.min(zw, zc + flip * (b2 / 2)), zz1 = Math.max(zw, zc + flip * (b2 / 2));
        box(x0, y, zz0, x0 + 0.4, y + hw * (0.6 + R() * 0.4), zz1, M.WALL);
      });
    }
    // caseta con tejado accesible (en islotes grandes)
    if (area > 120 && R() < (i.main ? 0.9 : 0.55)) {
      const w = 5 + R() * 1.5, d = 5 + R() * 1.5, h = 3;
      tryPlace(i, w + 1.6, d, (xc, z) => {
        const x = xc - 0.8;
        const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, t = 0.4, door = 1.7;
        // paredes con puerta en dos lados
        box(x0, y, z0, x0 + t, y + h, z - door / 2, M.WALL); box(x0, y, z + door / 2, x0 + t, y + h, z1, M.WALL);
        box(x1 - t, y, z0, x1, y + h, z1, M.WALL);
        box(x0, y, z0, x - door / 2, y + h, z0 + t, M.WALL); box(x + door / 2, y, z0, x1, y + h, z0 + t, M.WALL);
        box(x0, y, z1 - t, x1, y + h, z1, M.WALL);
        box(x0 - 0.2, y + h, z0 - 0.2, x1 + 0.2, y + h + 0.35, z1 + 0.2, M.ROOF);
        // ventanas: huecos simulados con dinteles (decoración en el cliente)
        props.push({ k: 'house', x, y, z, w, d, h });
        // escalera exterior hasta el tejado (en el lado +x)
        const steps = Math.ceil((h + 0.35) / 0.5);
        const sid = ++stairN;
        for (let k = 0; k < steps; k++) box(x1 + 0.1, y, z0 + 0.3 + k * 0.62, x1 + 1.5, y + (k + 1) * ((h + 0.35) / steps), z0 + 0.3 + (k + 1) * 0.62, accentMat, { stair: sid });
      });
    }
    // torre / chimenea / tronco alto (cobertura vertical)
    if (R() < 0.6) {
      const w = theme === 'espesura' ? 2.2 : 1.4, hh = 5 + R() * 4;
      tryPlace(i, w, w, (x, z) => {
        box(x - w / 2, y, z - w / 2, x + w / 2, y + hh, z + w / 2, theme === 'espesura' ? M.WOOD : theme === 'forja' ? M.METAL : M.TRIM, { tall: true });
        props.push({ k: theme === 'forja' ? 'chimney' : theme === 'espesura' ? 'trunk' : 'column', x, y, z, w, h: hh });
        // en la Espesura, copa transitable con seta-trampolín al pie
        if (theme === 'espesura' && hh > 6) {
          box(x - 2.6, y + hh, z - 2.6, x + 2.6, y + hh + 0.5, z + 2.6, M.TOP, { canopy: true });
          const ang = R() * Math.PI * 2, px = clamp(x + Math.cos(ang) * 4.4, i.x0 + 1.2, i.x1 - 1.2), pz = clamp(z + Math.sin(ang) * 4.4, i.z0 + 1.2, i.z1 - 1.2);
          if (free(i, px - 0.9, pz - 0.9, px + 0.9, pz + 0.9, 0.2)) { addPad(px, y, pz, x + Math.cos(ang) * 1.2, y + hh + 0.5, z + Math.sin(ang) * 1.2, 0.5); mark(i, px - 0.9, pz - 0.9, px + 0.9, pz + 0.9); }
        }
      });
    }
    // cajas, muretes y columnas bajas
    const nCover = Math.floor(area / 16) + 1;
    for (let k = 0; k < nCover; k++) {
      const r = R();
      if (r < 0.45) {
        const s = 1.1 + R() * 0.5;
        tryPlace(i, s, s, (x, z) => {
          box(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, M.CRATE);
          if (R() < 0.4) box(x - s * 0.4, y + s, z - s * 0.4, x + s * 0.4, y + s * 1.8, z + s * 0.4, M.CRATE);
        });
      } else if (r < 0.8) {
        const along = R() < 0.5, L = 2.5 + R() * 2.5;
        const w = along ? L : 0.5, d = along ? 0.5 : L;
        tryPlace(i, w, d, (x, z) => box(x - w / 2, y, z - d / 2, x + w / 2, y + 1.15, z + d / 2, M.WALL));
      } else {
        tryPlace(i, 1, 1, (x, z) => { box(x - 0.45, y, z - 0.45, x + 0.45, y + 2.6, z + 0.45, accentMat); props.push({ k: 'post', x, y: y + 2.6, z }); });
      }
    }
  }

  // ---------- validación de plataformas: se simula el salto con la física real ----------
  const probe = { boxes: solids.map((q) => q.b), pads: [] };
  const flies = (p, v) => {
    const q = newMover(p.x, p.y, p.z, 0); q.ground = true; q.vx = v[0]; q.vy = v[1]; q.vz = v[2];
    for (let k = 0; k < 360; k++) {
      stepMover(probe, q, { yaw: 0 });
      if (k > 6 && q.ground) return Math.hypot(q.x - p.to[0], q.z - p.to[2]) < 3.2 && q.y > p.to[1] - 0.6 && !pads.some((o) => o !== p && Math.abs(q.x - o.x) < 1.4 && Math.abs(q.z - o.z) < 1.4 && Math.abs(q.y - o.y) < 0.5);
      if (q.y < MV.KILL_Y) return false;
    }
    return false;
  };
  for (let k = pads.length - 1; k >= 0; k--) {
    const p = pads[k];
    const dx = p.to[0] - p.x, dz = p.to[2] - p.z, dy = p.to[1] - (p.y - 0.18);
    let ok = flies(p, p.v);
    for (let T = p.T + 0.15; !ok && T < 2.6; T += 0.15) {
      const v = [dx / T, (dy + 0.5 * MV.G * T * T) / T, dz / T];
      if (flies(p, v)) { p.v = v; p.T = T; ok = true; }
    }
    if (!ok) { pads.splice(k, 1); solids.splice(solids.indexOf(p.solid), 1); }
  }
  for (const p of pads) delete p.solid;

  // ---------- armas y apariciones ----------
  const floors = []; // superficies pisables (para armas, apariciones y bots)
  for (const s of solids) {
    const b = s.b;
    if (s.mat === M.PAD) continue;
    if ((b[3] - b[0]) < 1.2 || (b[5] - b[2]) < 1.2) continue;
    floors.push(b);
  }
  const onFloor = (x, z, y) => solids.some((s) => s.b[4] > y + 0.05 && s.b[1] < y + 1.8 && x + 0.5 > s.b[0] && x - 0.5 < s.b[3] && z + 0.5 > s.b[2] && z - 0.5 < s.b[5]);
  const pointOn = (i, margin = 1.2) => {
    for (let t = 0; t < 30; t++) {
      const x = i.x0 + margin + R() * (i.w - margin * 2), z = i.z0 + margin + R() * (i.d - margin * 2);
      if (!onFloor(x, z, i.top) && !pads.some((p) => Math.hypot(p.x - x, p.z - z) < 1.8)) return [x, i.top, z];
    }
    return [i.cx, i.top + 0.01, i.cz];
  };
  // puntos candidatos repartidos por área
  const totalA = islands.reduce((s, i) => s + i.w * i.d, 0);
  const cand = [];
  for (const i of islands) { const n = Math.max(2, Math.round((i.w * i.d / totalA) * (24 + N * 3))); for (let k = 0; k < n; k++) cand.push(pointOn(i)); }
  // tejados y copas también cuentan para armas
  const highSpots = solids.filter((s) => s.mat === M.ROOF || s.canopy).map((s) => [(s.b[0] + s.b[3]) / 2, s.b[4], (s.b[2] + s.b[5]) / 2]);

  // apariciones: muestreo del punto más lejano
  const spawns = [];
  const pool = cand.slice();
  spawns.push(pool.splice(Math.floor(R() * pool.length), 1)[0]);
  while (spawns.length < Math.max(N, 4) && pool.length) {
    let bi = 0, bd = -1;
    for (let k = 0; k < pool.length; k++) { let dmin = Infinity; for (const s of spawns) dmin = Math.min(dmin, Math.hypot(pool[k][0] - s[0], pool[k][2] - s[2])); if (dmin > bd) { bd = dmin; bi = k; } }
    spawns.push(pool.splice(bi, 1)[0]);
  }
  // armas: el resto de candidatos, sin pegarse a las apariciones (salvo una cerca de cada una)
  const nW = Math.min(36, Math.max(7, Math.round(N * 1.6) + 3));
  const weaponSpots = [];
  const R2 = pool.concat(highSpots).sort(() => R() - 0.5);
  for (const p of R2) {
    if (weaponSpots.length >= nW) break;
    if (weaponSpots.some((w) => Math.hypot(w[0] - p[0], w[2] - p[2]) < 4.5)) continue;
    weaponSpots.push(p);
  }

  // límites y altura de muerte
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = -Infinity;
  for (const s of solids) { minX = Math.min(minX, s.b[0]); maxX = Math.max(maxX, s.b[3]); minZ = Math.min(minZ, s.b[2]); maxZ = Math.max(maxZ, s.b[5]); maxY = Math.max(maxY, s.b[4]); }

  return {
    seed, theme, arch, name: MAP_THEMES[theme].name, solids, boxes: solids.map((s) => s.b), pads, islands, props,
    spawns, weaponSpots, floors, bounds: { minX, maxX, minZ, maxZ, maxY }, killY: MV.KILL_Y,
  };
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
