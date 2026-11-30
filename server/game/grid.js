// =====================================================================
//  Rejilla de navegación + flow fields (Dijkstra octil con costes)
//  - Coste por casilla: más caro junto a obstáculos y bordes (las rutas
//    van por el centro de los pasillos) y más barato sobre los caminos.
//  - Las puertas abiertas ocupan casilla (no se puede construir) pero
//    se pueden atravesar.
// =====================================================================
import { T } from '../../shared/defs.js';

const SQ2 = Math.SQRT2;
const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQ2], [-1, 1, SQ2], [1, -1, SQ2], [-1, -1, SQ2],
];
// coste extra según la distancia (en casillas) al obstáculo más cercano
const CLEAR_COST = [1, 1.5, 1.14, 1.03];
export const ROAD_COST = 0.6;

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length; k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v;
    const top = v[0];
    const lk = k.pop(), lv = v.pop();
    const n = k.length;
    if (n > 0) {
      let i = 0;
      while (true) {
        let l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        if (r < n && k[r] < k[l]) l = r;
        if (k[l] >= lk) break;
        k[i] = k[l]; v[i] = v[l]; i = l;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

export class Grid {
  constructor(S, baseTiles) {
    this.S = S;
    this.base = new Uint8Array(baseTiles);   // terreno estático (vacío/tierra/puente)
    this.terr = new Uint8Array(S * S);       // terreno efectivo (con errantes y rampas)
    this.errIdx = new Int8Array(S * S).fill(-1); // índice de isla errante o -1
    this.occ = new Int32Array(S * S);        // id de entidad que ocupa la casilla
    this.pass = new Uint8Array(S * S);       // 1 = ocupada pero transitable (puerta abierta)
    this.road = new Uint8Array(S * S);       // 1 = camino terminado
    this.walk = new Uint8Array(S * S);
    this.clr = new Uint8Array(S * S);        // distancia al obstáculo más cercano (0..3)
    this.cost = new Float32Array(S * S);     // coste de pisar la casilla
    this.version = 0;
    this.budgetMs = 6;
    this.spent = 0;
    this.clock = 0;
    this.major = 0;
    this.baseVer = 0;
    this.topoKey = '';
    this.fields = new Map();
    this.heap = new Heap();
  }

  rebuild(errants, ramps, blockers, roads = []) {
    const S = this.S;
    this.terr.set(this.base);
    this.errIdx.fill(-1);
    for (let i = 0; i < errants.length; i++) {
      const e = errants[i];
      const ox = Math.round(e.ox), oz = Math.round(e.oz);
      for (const [dx, dz] of e.shape) {
        const x = ox + dx, z = oz + dz;
        if (x < 0 || z < 0 || x >= S || z >= S) continue;
        const j = z * S + x;
        this.terr[j] = T.LAND;
        this.errIdx[j] = i;
      }
    }
    for (const j of ramps) if (this.terr[j] === T.VOID) this.terr[j] = T.RAMP;
    this.occ.fill(0);
    this.pass.fill(0);
    for (const b of blockers) {
      const { tx, tz, size } = footprint(b);
      for (let z = tz; z < tz + size; z++) for (let x = tx; x < tx + size; x++) {
        if (x < 0 || z < 0 || x >= S || z >= S) continue;
        const j = z * S + x;
        this.occ[j] = b.id;
        if (b.passable) this.pass[j] = 1;
      }
    }
    this.road.fill(0);
    for (const r of roads) {
      const x = Math.floor(r.x), z = Math.floor(r.z);
      if (x >= 0 && z >= 0 && x < S && z < S && this.terr[z * S + x] !== T.VOID) this.road[z * S + x] = 1;
    }
    const n = S * S;
    for (let j = 0; j < n; j++) this.walk[j] = this.terr[j] !== T.VOID && (this.occ[j] === 0 || this.pass[j]) ? 1 : 0;
    this.computeClearance();
    this.version++;
    // cambio "mayor" = cambia la geografía (islas, rampas, puentes): las rutas viejas ya no valen
    let key = this.baseVer + ':' + ramps.length;
    for (const e of errants) key += ':' + Math.round(e.ox) + ',' + Math.round(e.oz);
    if (key !== this.topoKey) { this.topoKey = key; this.major++; }
  }

  // transformada de distancia (Chebyshev, máx. 3) en dos pasadas
  computeClearance() {
    const S = this.S, walk = this.walk, c = this.clr, cost = this.cost, road = this.road;
    const MAX = 3;
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const j = z * S + x;
      if (!walk[j]) { c[j] = 0; continue; }
      let v = MAX;
      if (x === 0 || z === 0) v = 1;
      else {
        const a = c[j - 1] + 1, b = c[j - S] + 1, d = c[j - S - 1] + 1, e = x < S - 1 ? c[j - S + 1] + 1 : 1;
        v = Math.min(v, a, b, d, e);
      }
      c[j] = v;
    }
    for (let z = S - 1; z >= 0; z--) for (let x = S - 1; x >= 0; x--) {
      const j = z * S + x;
      if (!c[j]) continue;
      let v = c[j];
      if (x === S - 1 || z === S - 1) v = 1;
      else {
        v = Math.min(v, c[j + 1] + 1, c[j + S] + 1, c[j + S + 1] + 1, x > 0 ? c[j + S - 1] + 1 : 1);
      }
      c[j] = v;
      cost[j] = CLEAR_COST[v] * (road[j] ? ROAD_COST : 1);
    }
  }

  inside(x, z) { return x >= 0 && z >= 0 && x < this.S && z < this.S; }
  walkableAt(px, pz) {
    const x = Math.floor(px), z = Math.floor(pz);
    return this.inside(x, z) && this.walk[z * this.S + x] === 1;
  }
  groundAt(px, pz) {
    const x = Math.floor(px), z = Math.floor(pz);
    return this.inside(x, z) && this.terr[z * this.S + x] !== T.VOID;
  }
  roadAt(px, pz) {
    const x = Math.floor(px), z = Math.floor(pz);
    return this.inside(x, z) && this.road[z * this.S + x] === 1;
  }

  // ¿se puede ir en línea recta? (muestreo cada media casilla)
  lineClear(x1, z1, x2, z2) {
    const L = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.ceil(L * 2.5);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!this.walkableAt(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t)) return false;
    }
    return true;
  }

  // Casilla caminable más cercana a (px,pz)
  nearestWalkable(px, pz, maxR = 12) {
    const S = this.S;
    const cx = Math.floor(px), cz = Math.floor(pz);
    if (this.inside(cx, cz) && this.walk[cz * S + cx]) return cz * S + cx;
    let best = -1, bd = Infinity;
    for (let r = 1; r <= maxR; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = cx + dx, z = cz + dz;
        if (!this.inside(x, z) || !this.walk[z * S + x]) continue;
        const d = (x + 0.5 - px) ** 2 + (z + 0.5 - pz) ** 2;
        if (d < bd) { bd = d; best = z * S + x; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  // Semillas = casillas caminables alrededor de una huella
  ringSeeds(tx, tz, size, size2 = size) {
    const S = this.S, out = [];
    for (let z = tz - 1; z <= tz + size2; z++) for (let x = tx - 1; x <= tx + size; x++) {
      if (x >= tx && x < tx + size && z >= tz && z < tz + size2) continue;
      if (this.inside(x, z) && this.walk[z * S + x]) out.push(z * S + x);
    }
    return out;
  }

  getField(key, seedsFn) {
    let f = this.fields.get(key);
    if (f && f.version === this.version) { f.lastUse = this.clock; return f; }
    // un campo algo desfasado sigue siendo útil si la geografía no ha cambiado (solo edificios nuevos)
    if (f && f.major === this.major && (this.clock - f.at < 30 || this.spent > this.budgetMs)) { f.lastUse = this.clock; return f; }
    if (f && this.spent > this.budgetMs * 2) { f.lastUse = this.clock; return f; }
    const t0 = performance.now();
    const seeds = seedsFn();
    if (!f) {
      if (this.fields.size > 80) this.evict();
      f = { dist: new Float32Array(this.S * this.S), version: -1, seeds: null };
      this.fields.set(key, f);
    }
    f.seeds = seeds;
    this.compute(f.dist, seeds);
    f.version = this.version;
    f.major = this.major;
    f.at = this.clock;
    f.lastUse = this.clock;
    this.spent += performance.now() - t0;
    return f;
  }

  evict() {
    let oldest = null, ot = Infinity;
    for (const [k, f] of this.fields) if (f.lastUse < ot) { ot = f.lastUse; oldest = k; }
    if (oldest !== null) this.fields.delete(oldest);
  }

  compute(dist, seeds) {
    const S = this.S, walk = this.walk, cost = this.cost;
    dist.fill(Infinity);
    const h = this.heap; h.k.length = 0; h.v.length = 0;
    for (const s of seeds) { dist[s] = 0; h.push(0, s); }
    while (h.size) {
      const key0 = h.k[0];
      const i = h.pop();
      const d = dist[i];
      if (key0 > d) continue;
      if (d > this.S * 5) break; // seguridad: ninguna ruta real es tan larga
      const x = i % S, z = (i / S) | 0;
      for (let k = 0; k < 8; k++) {
        const D = DIRS[k];
        const nx = x + D[0], nz = z + D[1];
        if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
        const j = nz * S + nx;
        if (!walk[j]) continue;
        if (k >= 4 && (!walk[z * S + nx] || !walk[nz * S + x])) continue;
        // la clave del montículo se redondea a float32 igual que dist[]: si no, el
        // redondeo hace que algunas casillas parezcan obsoletas y nunca se expanden
        const nd = Math.fround(d + D[2] * (cost[i] + cost[j]) * 0.5);
        if (nd < dist[j]) { dist[j] = nd; h.push(nd, j); }
      }
    }
  }

  // casilla vecina con menor distancia (o -1)
  descend(f, x, z) {
    const S = this.S, walk = this.walk, dist = f.dist;
    let best = -1, bd = dist[z * S + x];
    for (let k = 0; k < 8; k++) {
      const D = DIRS[k];
      const nx = x + D[0], nz = z + D[1];
      if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
      const j = nz * S + nx;
      if (!walk[j]) continue;
      if (k >= 4 && (!walk[z * S + nx] || !walk[nz * S + x])) continue;
      if (dist[j] < bd) { bd = dist[j]; best = j; }
    }
    return best;
  }

  // Punto al que dirigirse desde (px,pz) siguiendo el campo.
  // Baja por el gradiente hasta `look` casillas y se queda con la más lejana
  // que se vea en línea recta: rutas suaves en vez de zigzag de casilla en casilla.
  nextStep(f, px, pz, look = 7) {
    const S = this.S;
    const x = Math.floor(px), z = Math.floor(pz);
    if (!this.inside(x, z)) return null;
    let cx = x, cz = z;
    const chain = [];
    for (let s = 0; s < look; s++) {
      const j = this.descend(f, cx, cz);
      if (j < 0) break;
      cx = j % S; cz = (j / S) | 0;
      chain.push(j);
      if (f.dist[j] === 0) break;
    }
    if (!chain.length) return null;
    for (let i = chain.length - 1; i > 0; i--) {
      const j = chain[i];
      const tx = (j % S) + 0.5, tz = ((j / S) | 0) + 0.5;
      if (this.lineClear(px, pz, tx, tz)) return [tx, tz, f.dist[j]];
    }
    const j = chain[0];
    return [(j % S) + 0.5, ((j / S) | 0) + 0.5, f.dist[j]];
  }
}

export function footprint(e) {
  const size = e.size || 1;
  const tx = Math.round(e.x - size / 2), tz = Math.round(e.z - size / 2);
  return { tx, tz, size };
}
