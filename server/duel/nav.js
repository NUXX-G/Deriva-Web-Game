// =====================================================================
//  DUELO - Grafo de navegación para los bots
//  Nodos cada ~1,4 m sobre toda superficie donde cabe un jugador de pie.
//  Enlaces: andar (|Δy| ≤ escalón), saltar (subir ≤ 1,15 m), dejarse caer,
//  saltar huecos (≤ 4,5 m a la carrera) y plataformas de salto.
// =====================================================================
import { MV, freeAt } from '../../shared/duel/move.js';
import { M } from '../../shared/duel/map.js';

const CELL = 1.4;

export function buildNav(map) {
  const nodes = [];
  const key = (x, z) => Math.floor(x / 3) + ',' + Math.floor(z / 3);
  const hash = new Map();
  const add = (x, y, z) => {
    for (const n of near3(x, z)) if (Math.abs(n.x - x) < CELL * 0.6 && Math.abs(n.z - z) < CELL * 0.6 && Math.abs(n.y - y) < 0.3) return;
    const n = { i: nodes.length, x, y, z, edge: false };
    nodes.push(n);
    const k = key(x, z); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(n);
  };
  function* near3(x, z) {
    const cx = Math.floor(x / 3), cz = Math.floor(z / 3);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = hash.get((cx + a) + ',' + (cz + b)); if (l) yield* l; }
  }
  for (const s of map.solids) {
    if (s.mat === M.PAD) continue;
    const b = s.b, top = b[4];
    const w = b[3] - b[0], d = b[5] - b[2];
    // los escalones (0,62 de fondo) también son nodos: sin ellos, torres, pasarelas y tejados
    // quedaban fuera del grafo y los bots no llegaban a las armas de arriba
    if ((w < 0.7 || d < 0.7) && !s.stair) continue;
    const nx = Math.max(1, Math.round((w - 0.6) / CELL)), nz = Math.max(1, Math.round((d - 0.6) / CELL));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = nx === 1 ? (b[0] + b[3]) / 2 : b[0] + 0.35 + (i + 0.5) * ((w - 0.7) / nx);
      const z = nz === 1 ? (b[2] + b[5]) / 2 : b[2] + 0.35 + (j + 0.5) * ((d - 0.7) / nz);
      if (freeAt(map, x, top + 0.02, z, MV.H)) add(x, top, z);
    }
  }
  // ¿hay suelo bajo (x,z) cerca de la altura y?
  const groundAt = (x, y, z) => {
    for (const s of map.solids) { const b = s.b; if (x > b[0] - 0.1 && x < b[3] + 0.1 && z > b[2] - 0.1 && z < b[5] + 0.1 && b[4] <= y + 0.6 && b[4] > y - 0.7) return true; }
    return false;
  };
  const adj = nodes.map(() => []);
  for (const a of nodes) {
    for (const b of near3(a.x, a.z)) {
      if (b === a) continue;
      const h = Math.hypot(b.x - a.x, b.z - a.z), dy = b.y - a.y;
      if (h > 4.6) continue;
      if (h <= CELL * 1.5) {
        // andar: el punto medio tiene que tener suelo y sitio
        const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, my = Math.max(a.y, b.y);
        if (Math.abs(dy) <= MV.STEP && groundAt(mx, my, mz) && freeAt(map, mx, my + 0.05, mz, MV.H)) adj[a.i].push({ to: b.i, kind: 0, cost: h });
        else if (dy > MV.STEP && dy <= 1.15 && freeAt(map, a.x, b.y + 0.05, a.z, MV.H)) adj[a.i].push({ to: b.i, kind: 1, cost: h + 0.8 });
        else if (dy < -MV.STEP && dy > -6) adj[a.i].push({ to: b.i, kind: 2, cost: h + 0.3 });
      } else if (h > CELL * 1.5 && dy <= 0.6 && dy > -3) {
        // hueco: sin suelo en medio, pero se salta a la carrera
        const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        if (!groundAt(mx, Math.max(a.y, b.y), mz) && clearArc(map, a, b)) adj[a.i].push({ to: b.i, kind: 3, cost: h + 6 }); // caro: mejor puente o plataforma
      }
    }
  }
  // plataformas de salto
  for (const p of map.pads) {
    const from = nearest(nodes, p.x, p.y, p.z, 2.5), to = nearest(nodes, p.to[0], p.to[1], p.to[2], 3.5);
    if (from && to) adj[from.i].push({ to: to.i, kind: 4, cost: Math.hypot(p.to[0] - p.x, p.to[2] - p.z) * 0.6 + 1, pad: p });
  }
  // nodos de borde (cerca del abismo): penalizan para no rondarlos
  for (const n of nodes) {
    let open = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!groundAt(n.x + dx * 1.3, n.y, n.z + dz * 1.3) && !groundAt(n.x + dx * 1.3, n.y - 2, n.z + dz * 1.3)) open++;
    n.edge = open > 0;
  }
  return { nodes, adj, near: (x, y, z, r = 3) => nearest(nodes, x, y, z, r, hash, near3) };
}

function clearArc(map, a, b) {
  // salto a la carrera: comprobamos que el arco no choque con nada (3 muestras)
  for (const t of [0.25, 0.5, 0.75]) {
    const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t + 1.0;
    if (!freeAt(map, x, y, z, MV.H_CROUCH)) return false;
  }
  return true;
}

function nearest(nodes, x, y, z, r = 3, hash, near3) {
  let best = null, bd = r * r;
  const list = near3 ? [...near3(x, z)] : nodes;
  for (const n of list.length ? list : nodes) {
    const d = (n.x - x) ** 2 + (n.z - z) ** 2 + ((n.y - y) * 1.5) ** 2;
    if (d < bd) { bd = d; best = n; }
  }
  if (!best && near3) for (const n of nodes) { const d = (n.x - x) ** 2 + (n.z - z) ** 2 + ((n.y - y) * 1.5) ** 2; if (d < bd * 4) { bd = d; best = n; } }
  return best;
}

// A* con montículo binario
export function findPath(nav, from, to, edgePenalty = 1.5) {
  if (!from || !to) return null;
  if (from === to) return [from.i];
  const N = nav.nodes.length;
  const g = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const heap = [];
  const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const h = (n) => Math.hypot(n.x - to.x, n.z - to.z);
  g[from.i] = 0; push(from.i, h(from));
  let it = 0;
  while (heap.length && it++ < 20000) {
    const [, i] = pop();
    if (i === to.i) break;
    for (const e of nav.adj[i]) {
      const n = nav.nodes[e.to];
      const c = g[i] + e.cost + (n.edge ? edgePenalty : 0);
      if (c < g[e.to]) { g[e.to] = c; prev[e.to] = i; push(e.to, c + h(n)); }
    }
  }
  if (prev[to.i] < 0) return null;
  const path = [];
  for (let i = to.i; i >= 0; i = prev[i]) path.push(i);
  return path.reverse();
}
