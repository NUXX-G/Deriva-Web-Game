// Utilidades geométricas compartidas
import { T, BRIDGE } from './defs.js';

// Casillas que ocupa un puente entre (x1,z1) y (x2,z2) (centros de casilla)
export function bridgeTiles(S, x1, z1, x2, z2) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const out = new Set();
  if (len < 0.5) return [];
  const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
  const px = -uz, pz = ux;
  const steps = Math.ceil(len * 3);
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * len;
    for (const o of [-0.85, -0.3, 0.3, 0.85]) {
      const x = Math.floor(x1 + ux * t + px * o), z = Math.floor(z1 + uz * t + pz * o);
      if (x >= 0 && z >= 0 && x < S && z < S) out.add(z * S + x);
    }
  }
  return [...out];
}

// Valida un puente sobre un terreno base. Devuelve {ok, tiles(vacías), span, reason}
export function checkBridge(map, baseTiles, x1, z1, x2, z2, isBridgeTile) {
  const S = map.S;
  const tx1 = Math.floor(x1), tz1 = Math.floor(z1), tx2 = Math.floor(x2), tz2 = Math.floor(z2);
  if (baseTiles[tz1 * S + tx1] !== T.LAND || baseTiles[tz2 * S + tx2] !== T.LAND)
    return { ok: false, reason: 'Ambos extremos deben estar sobre tierra firme' };
  const all = bridgeTiles(S, tx1 + 0.5, tz1 + 0.5, tx2 + 0.5, tz2 + 0.5);
  const voids = [];
  for (const j of all) {
    const t = baseTiles[j];
    if (t === T.VOID) {
      const x = j % S, z = (j / S) | 0;
      const r = Math.hypot(x + 0.5 - map.cx, z + 0.5 - map.cz);
      if (r > map.rIn - 2 && r < map.rOut + 2) return { ok: false, reason: 'No se puede construir sobre la Corriente' };
      if (isBridgeTile && isBridgeTile(j)) return { ok: false, reason: 'Se cruza con otro puente' };
      voids.push(j);
    }
  }
  if (voids.length === 0) return { ok: false, reason: 'Ahí no hay abismo que cruzar' };
  const span = Math.round(Math.hypot(tx2 - tx1, tz2 - tz1));
  if (span > BRIDGE.maxLen) return { ok: false, reason: 'Demasiado largo (máx. ' + BRIDGE.maxLen + ' casillas)' };
  return { ok: true, tiles: voids, span: Math.max(2, Math.ceil(voids.length / 2.5)) };
}

// casillas de una muralla recta de (x1,z1) a (x2,z2), sin huecos en diagonal
export function wallLine(x1, z1, x2, z2) {
  const out = [[x1, z1]];
  let x = x1, z = z1, ix = 0, iz = 0;
  const nx = Math.abs(x2 - x1), nz = Math.abs(z2 - z1);
  const sx = x2 > x1 ? 1 : -1, sz = z2 > z1 ? 1 : -1;
  while ((ix < nx || iz < nz) && out.length < 200) {
    // pasos de 4 vecinos (nunca en diagonal) siguiendo la recta ideal
    if ((0.5 + ix) / nx < (0.5 + iz) / nz) { x += sx; ix++; } else { z += sz; iz++; }
    out.push([x, z]);
  }
  return out;
}

export function distPointRect(px, pz, rx, rz, w, h) {
  const dx = Math.max(rx - px, 0, px - (rx + w));
  const dz = Math.max(rz - pz, 0, pz - (rz + h));
  return Math.hypot(dx, dz);
}

export function distPointSeg(px, pz, x1, z1, x2, z2) {
  const vx = x2 - x1, vz = z2 - z1;
  const l2 = vx * vx + vz * vz;
  let t = l2 ? ((px - x1) * vx + (pz - z1) * vz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + vx * t), pz - (z1 + vz * t));
}
