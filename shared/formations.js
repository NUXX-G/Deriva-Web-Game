// =====================================================================
//  DERIVA - Formaciones (compartido cliente + servidor)
//  Una formación es una lista de huecos {r, b, p}:
//    r = desplazamiento lateral (en "pasos" de separación), + a la derecha
//    b = profundidad, + hacia atrás (0 = primera fila)
//    p = prioridad: los huecos con p menor se dan a la primera línea
//  La separación real (un "paso") depende del tamaño de las unidades.
// =====================================================================

export const FORMATIONS = {
  bloque: { name: 'Bloque', desc: 'Rejilla compacta. Cuerpo a cuerpo delante, tiradores detrás. Es la formación por defecto.' },
  linea: { name: 'Línea', desc: 'Frente muy ancho y poco profundo: todos los tiradores disparan a la vez.' },
  cuna: { name: 'Cuña', desc: 'Punta de flecha: rompe líneas enemigas por el centro.' },
  columna: { name: 'Columna', desc: 'Estrecha y profunda: ideal para cruzar puentes y rampas sin atascos.' },
  circulo: { name: 'Círculo', desc: 'Anillo defensivo: los resistentes fuera, tiradores y curanderos dentro.' },
  disperso: { name: 'Dispersa', desc: 'Mucha separación entre unidades: reduce el daño en área de morteros y tormentas.' },
};
export const FORMATION_KEYS = Object.keys(FORMATIONS);

// límites para validar plantillas que llegan del cliente
export const CUSTOM_MAX_CELLS = 120;
export const CUSTOM_GRID = 15;
export const SHAPE_MAX_POINTS = 64;

// ---------------------------------------------------------------------
//  Rango de una unidad: quién va delante
// ---------------------------------------------------------------------
export function unitRank(def) {
  if (!def) return 2;
  if (def.worker) return 5;
  if (def.heal) return 3.5;
  const a = def.attack;
  if (!a) return 4;
  if (a.minRange || a.range >= 9) return 4;   // artillería, siempre al fondo
  if (def.hero) return 1.5;
  if (a.range < 1.5) return def.armorType === 'pesada' ? 0 : 0.5;
  return 2.5;
}

// ---------------------------------------------------------------------
//  Huecos de cada formación predefinida
// ---------------------------------------------------------------------
function grid(n, cols, step = 1) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols), col = i % cols;
    const inRow = Math.min(cols, n - row * cols);
    out.push({ r: (col - (inRow - 1) / 2) * step, b: row * step, p: row });
  }
  return out;
}

export function presetSlots(kind, n) {
  n = Math.max(1, n | 0);
  switch (kind) {
    case 'linea': return grid(n, Math.min(n, 18));
    case 'columna': return grid(n, n <= 6 ? 2 : 3);
    case 'disperso': return grid(n, Math.max(1, Math.ceil(Math.sqrt(n * 1.4))), 2.1);
    case 'cuna': {
      const out = [];
      for (let k = 0; out.length < n; k++) {
        for (let j = -k; j <= k && out.length < n; j++) out.push({ r: j * 0.9, b: k * 0.85, p: k + Math.abs(j) * 0.01 });
      }
      return out;
    }
    case 'circulo': {
      // anillos hexagonales: 1, 6, 12, 18...
      const caps = [1];
      let total = 1;
      while (total < n) { const c = 6 * caps.length; caps.push(c); total += c; }
      const K = caps.length - 1;
      const inner = total - caps[K];
      const outerN = n - inner;
      const out = [];
      for (let k = 0; k <= K; k++) {
        const m = k === K ? outerN : caps[k];
        if (m <= 0) continue;
        if (k === 0) { out.push({ r: 0, b: 0, p: K + 1 }); continue; }
        for (let i = 0; i < m; i++) {
          const a = (i / m) * Math.PI * 2 + (k % 2) * 0.3;
          out.push({ r: Math.cos(a) * k, b: Math.sin(a) * k, p: K - k });
        }
      }
      return out;
    }
    default: return grid(n, Math.max(1, Math.ceil(Math.sqrt(n * 1.4))));
  }
}

// Plantilla dibujada por el jugador: celdas [x, z] de una rejilla (z = 0 es el frente),
// en el orden en que se pintaron. Si hay más unidades que celdas, el resto forma filas detrás.
export function customSlots(cells, n) {
  if (!cells || !cells.length) return presetSlots('bloque', n);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of cells) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
  const midX = (minX + maxX) / 2;
  const out = [];
  for (let i = 0; i < Math.min(n, cells.length); i++) {
    const [x, z] = cells[i];
    out.push({ r: x - midX, b: z - minZ, p: z - minZ });
  }
  if (n > cells.length) {
    const cols = Math.max(2, maxX - minX + 1);
    const extra = grid(n - cells.length, cols);
    const depth = maxZ - minZ + 1;
    for (const s of extra) out.push({ r: s.r, b: s.b + depth, p: s.p + depth });
  }
  return out;
}

export function sanitizeCustom(cells) {
  if (!Array.isArray(cells)) return null;
  const seen = new Set(), out = [];
  for (const c of cells.slice(0, CUSTOM_MAX_CELLS)) {
    if (!Array.isArray(c) || c.length < 2) continue;
    const x = c[0] | 0, z = c[1] | 0;
    if (x < 0 || z < 0 || x >= CUSTOM_GRID || z >= CUSTOM_GRID) continue;
    const k = z * CUSTOM_GRID + x;
    if (seen.has(k)) continue;
    seen.add(k); out.push([x, z]);
  }
  return out.length ? out : null;
}

// ---------------------------------------------------------------------
//  Colocación: de huecos abstractos a posiciones del mundo
//  units: [{x, z, def, radius}] · devuelve [{u, x, z}] en el mismo número
// ---------------------------------------------------------------------
export function spacingFor(units, mul = 1) {
  let avgR = 0;
  for (const u of units) avgR += u.radius || 0.45;
  avgR /= Math.max(1, units.length);
  return (avgR * 2.3 + 0.2) * mul;
}

export function placeFormation(units, tx, tz, slots, opts = {}) {
  const n = units.length;
  let cx = 0, cz = 0;
  for (const u of units) { cx += u.x; cz += u.z; }
  cx /= n; cz /= n;
  const ang = opts.face ?? Math.atan2(tz - cz, tx - cx);
  const fx = Math.cos(ang), fz = Math.sin(ang), rx = -fz, rz = fx;
  const sp = opts.spacing ?? spacingFor(units, opts.mul || 1);
  // primera línea = huecos de menor prioridad; se reparten por bandas
  const order = slots.map((s, i) => i).sort((a, b) => slots[a].p - slots[b].p || Math.abs(slots[a].r) - Math.abs(slots[b].r));
  const sorted = [...units].sort((a, b) => unitRank(a.def) - unitRank(b.def));
  const out = [];
  let i = 0;
  while (i < n) {
    const p0 = Math.round(slots[order[i]].p * 4);
    let j = i;
    while (j < n && Math.round(slots[order[j]].p * 4) === p0) j++;
    const band = order.slice(i, j);
    const us = sorted.slice(i, j);
    // dentro de la banda, emparejar por posición lateral para que no se crucen
    band.sort((a, b) => slots[a].r - slots[b].r);
    us.sort((a, b) => ((a.x - cx) * rx + (a.z - cz) * rz) - ((b.x - cx) * rx + (b.z - cz) * rz));
    for (let k = 0; k < band.length; k++) {
      const s = slots[band[k]];
      out.push({ u: us[k], x: tx + rx * s.r * sp - fx * s.b * sp, z: tz + rz * s.r * sp - fz * s.b * sp, face: ang });
    }
    i = j;
  }
  return out;
}

// Formación a mano alzada: las unidades se reparten a lo largo de la línea dibujada.
// Si la línea es corta para todas, se añaden filas detrás (hacia el lado donde están las tropas).
export function placeOnShape(units, pts, opts = {}) {
  const n = units.length;
  const sp = opts.spacing ?? spacingFor(units, opts.mul || 1);
  // longitud acumulada
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = acc[acc.length - 1];
  let cx = 0, cz = 0;
  for (const u of units) { cx += u.x; cz += u.z; }
  cx /= n; cz /= n;
  const at = (d) => {
    d = Math.max(0, Math.min(L, d));
    let k = 1;
    while (k < acc.length - 1 && acc[k] < d) k++;
    const seg = acc[k] - acc[k - 1] || 1;
    const t = (d - acc[k - 1]) / seg;
    const [x0, z0] = pts[k - 1], [x1, z1] = pts[k];
    const tx = (x1 - x0) / seg, tz = (z1 - z0) / seg;
    return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, tx, tz];
  };
  // normal "hacia atrás": del lado donde está el grupo
  const [mx, mz, mtx, mtz] = at(L / 2);
  let sgn = ((cx - mx) * -mtz + (cz - mz) * mtx) >= 0 ? 1 : -1;
  if (L < 0.5) sgn = 1;
  const perRow = Math.max(1, Math.min(n, Math.floor(L / sp) + 1));
  const sorted = [...units].sort((a, b) => unitRank(a.def) - unitRank(b.def));
  const out = [];
  for (let i = 0; i < n; i += perRow) {
    const row = i / perRow;
    const us = sorted.slice(i, i + perRow);
    const m = us.length;
    // posiciones de la fila a lo largo de la curva
    const pos = [];
    for (let k = 0; k < m; k++) {
      const d = m === 1 ? L / 2 : (k / (m - 1)) * Math.min(L, (m - 1) * sp) + (L - Math.min(L, (m - 1) * sp)) / 2;
      const [x, z, ttx, ttz] = at(d);
      const nx = -ttz * sgn, nz = ttx * sgn;
      pos.push({ x: x + nx * row * sp, z: z + nz * row * sp, face: Math.atan2(-nz, -nx), d });
    }
    // emparejar por proyección sobre la dirección de la línea
    const ax = pts[pts.length - 1][0] - pts[0][0], az = pts[pts.length - 1][1] - pts[0][1];
    us.sort((a, b) => (a.x * ax + a.z * az) - (b.x * ax + b.z * az));
    for (let k = 0; k < m; k++) out.push({ u: us[k], x: pos[k].x, z: pos[k].z, face: pos[k].face });
  }
  return out;
}

// Simplifica una línea dibujada: quita puntos muy juntos y limita el total
export function simplifyPath(pts, minStep = 0.6, max = SHAPE_MAX_POINTS) {
  const out = [];
  for (const p of pts) {
    if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) >= minStep) out.push([p[0], p[1]]);
  }
  if (out.length > max) {
    const k = (out.length - 1) / (max - 1), r = [];
    for (let i = 0; i < max; i++) r.push(out[Math.round(i * k)]);
    return r;
  }
  return out;
}
