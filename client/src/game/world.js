// =====================================================================
//  Estado del mundo en el cliente (a partir de snapshots)
// =====================================================================
import { T, UNITS, buildingDef, PLAYER_COLORS } from '../../../shared/defs.js';
import { generateMap } from '../../../shared/mapgen.js';
import { bridgeTiles } from '../../../shared/geom.js';

const LERP_MS = 110;

export class World {
  constructor(init) {
    this.init = init;
    this.me = init.you;
    this.players = init.players;
    this.P = new Map(init.players.map((p) => [p.id, p]));
    this.mp = this.P.get(this.me);
    this.myTeam = this.mp ? this.mp.team : -1;
    this.faction = this.mp ? this.mp.faction : 'forja';
    this.map = generateMap(init.players.length, init.mode, init.seed);
    this.S = this.map.S;
    this.base = new Uint8Array(this.map.tiles);
    this.ents = new Map();
    this.res = { e: 0, m: 0, pop: 0, popCap: 0, era: 1, weapons: 0, armor: 0, done: new Set(), elim: false, breath: -1 };
    this.errants = this.map.errant.map((e) => { const s = this.map.slots[e.slot]; return { ox: s.ox, oz: s.oz, shape: e.shape, set: new Set(e.shape.map(([dx, dz]) => (dz + 64) * 128 + dx + 64)) }; });
    this.drift = { phase: 0, left: 0 };
    this.gloria = {};
    this.faroHold = [-1, 0];
    this.ramps = [];
    this.rampSet = new Set();
    this.time = 0;
    this.elim = new Set();
    this.colors = new Map(init.players.map((p) => [p.id, PLAYER_COLORS[p.color]?.hex || '#ffffff']));
    this.snapCount = 0;
  }

  color(owner) { return owner === 'n' ? '#8f96ad' : this.colors.get(owner) || '#cccccc'; }
  isMine(e) { return e.owner === this.me; }
  isAlly(e) { const p = this.P.get(e.owner); return p && p.team === this.myTeam; }
  isEnemy(e) { if (e.owner === 'n') return true; const p = this.P.get(e.owner); return p && p.team !== this.myTeam; }

  apply(s, now) {
    const out = { added: [], removed: [], fx: s.fx || [], ev: s.ev || [], bridges: [], rampsChanged: false };
    this.time = s.time;
    this.snapCount++;
    for (const a of s.ents) {
      const id = a[1];
      let e = this.ents.get(id);
      const isNew = !e;
      if (isNew) { e = { id, kind: a[0] }; this.ents.set(id, e); out.added.push(e); }
      e.ghost = false;
      switch (a[0]) {
        case 'u': {
          e.type = a[2]; e.def = UNITS[a[2]]; e.owner = a[3];
          if (isNew) { e.rx = a[4]; e.rz = a[5]; e.px = a[4]; e.pz = a[5]; e.rf = a[7]; e.pf = a[7]; e.hpShown = a[6]; e.vx = 0; e.vz = 0; }
          else {
            const dt = Math.max(60, now - (e.t0 || now)) / 1000;
            const nvx = (a[4] - e.x) / dt, nvz = (a[5] - e.z) / dt;
            e.vx = Math.abs(nvx) < 12 ? nvx : 0; e.vz = Math.abs(nvz) < 12 ? nvz : 0;
            e.px = e.rx; e.pz = e.rz; e.pf = e.rf;
            // saltos grandes (rampas, islas, teletransportes): sin suavizar
            if (Math.hypot(a[4] - e.rx, a[5] - e.rz) > 4) { e.rx = a[4]; e.rz = a[5]; }
          }
          e.x = a[4]; e.z = a[5]; e.hp = a[6]; e.facing = a[7]; e.state = a[8]; e.carry = a[9];
          e.mask = a[10] || 0; e.lvl = a[11] || 1; e.acd = a[13] || null;
          e.maxHp = a[12] || e.def.hp; e.air = !!e.def.air; e.radius = e.def.radius; e.t0 = now; e.neutral = e.owner === 'n';
          break;
        }
        case 'b': {
          e.type = a[2]; e.owner = a[3];
          const p = this.P.get(e.owner);
          e.faction = p ? p.faction : 'forja';
          e.def = buildingDef(e.faction, e.type);
          e.size = e.def.size;
          if (isNew || Math.abs(e.x - a[4]) > 3 || Math.abs(e.z - a[5]) > 3) { e.rx = a[4]; e.rz = a[5]; }
          e.px = e.rx; e.pz = e.rz; e.t0 = now;
          e.x = a[4]; e.z = a[5]; e.hp = a[6]; e.prog = a[7]; e.maxHp = a[8];
          const fl = a[9] || 0;
          if (e.def.gate) { e.open = !!(fl & 1); e.gmode = ['auto', 'open', 'closed'][(fl >> 1) & 3] || 'auto'; }
          e.queue = a[10] || null; e.rally = a[11] || null;
          break;
        }
        case 'r': {
          e.rtype = a[2];
          if (isNew) { e.rx = a[3]; e.rz = a[4]; }
          e.px = e.rx; e.pz = e.rz; e.t0 = now;
          e.x = a[3]; e.z = a[4]; e.amount = a[5]; e.rich = !!a[6]; e.size = a[7];
          break;
        }
        case 'f': e.x = e.rx = a[2]; e.z = e.rz = a[3]; e.ownerTeam = a[4]; e.prog = a[5]; e.capTeam = a[6]; e.contested = !!a[7]; e.size = 3; e.central = Math.hypot(e.x - this.map.cx, e.z - this.map.cz) < 4; break;
        case 'br': {
          const wasBuilt = e.prog >= 100;
          e.owner = a[2]; e.x1 = a[3]; e.z1 = a[4]; e.x2 = a[5]; e.z2 = a[6]; e.hp = a[7]; e.prog = a[8]; e.maxHp = a[9];
          e.x = e.rx = (e.x1 + e.x2) / 2; e.z = e.rz = (e.z1 + e.z2) / 2;
          if (!e.tiles) e.tiles = bridgeTiles(this.S, e.x1, e.z1, e.x2, e.z2).filter((j) => this.map.tiles[j] !== T.LAND);
          if (e.prog >= 100 && !wasBuilt) for (const j of e.tiles) this.base[j] = T.BRIDGE;
          out.bridges.push(e);
          break;
        }
      }
    }
    for (const [id, destroyed] of s.gone) {
      const e = this.ents.get(id);
      if (!e) continue;
      if (!destroyed && e.kind === 'b' && !this.isAlly(e)) { e.ghost = true; continue; }
      if (e.kind === 'br') for (const j of e.tiles || []) if (this.base[j] === T.BRIDGE) this.base[j] = T.VOID;
      this.ents.delete(id);
      e.dead = true;
      e.destroyed = !!destroyed;
      out.removed.push(e);
    }
    if (s.er) s.er.forEach(([x, z], i) => { if (this.errants[i]) { this.errants[i].ox = x; this.errants[i].oz = z; } });
    if (s.dr) { this.drift.phase = s.dr[0]; this.drift.left = s.dr[1]; this.drift.at = now; }
    if (s.gl) this.gloria = s.gl;
    if (s.fh) this.faroHold = s.fh;
    if (s.me) {
      const m = s.me;
      this.res.e = m[0]; this.res.m = m[1]; this.res.pop = m[2]; this.res.popCap = m[3]; this.res.era = m[4];
      this.res.weapons = m[5]; this.res.armor = m[6]; this.res.done = new Set(m[7]); this.res.elim = !!m[8]; this.res.breath = m[9]; this.res.heroXp = m[10] || 0;
    }
    if (s.ramps) { this.ramps = s.ramps; this.rampSet = new Set(s.ramps); out.rampsChanged = true; }
    if (s.elim) this.elim = new Set(s.elim);
    if (s.tm) {
      for (const [id, team] of s.tm) { const p = this.P.get(id); if (p) p.team = team; }
      this.myTeam = this.mp ? this.mp.team : -1;
      out.teamsChanged = true;
    }
    return out;
  }

  // interpolación de posiciones
  interpolate(now) {
    const dt = Math.min(0.1, (now - (this.lastI || now)) / 1000);
    this.lastI = now;
    const kS = 1 - Math.exp(-dt * 14);
    for (const e of this.ents.values()) {
      if (e.t0 === undefined) continue;
      if (e.kind === 'u') {
        // posición prevista = última conocida + velocidad × tiempo transcurrido (máx. 0,15 s)
        const ahead = Math.min(0.15, (now - e.t0) / 1000);
        const tx = e.x + (e.vx || 0) * ahead, tz = e.z + (e.vz || 0) * ahead;
        e.rx += (tx - e.rx) * kS;
        e.rz += (tz - e.rz) * kS;
        let d = e.facing - e.rf;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        e.rf += d * Math.min(1, dt * 12);
      } else {
        const k = Math.min(1, (now - e.t0) / LERP_MS);
        e.rx = e.px + (e.x - e.px) * k;
        e.rz = e.pz + (e.z - e.pz) * k;
      }
    }
  }

  // ---- consultas de terreno (para colocar edificios) ----
  errantAt(x, z) {
    for (let i = 0; i < this.errants.length; i++) {
      const e = this.errants[i];
      const lx = Math.floor(x - Math.round(e.ox)), lz = Math.floor(z - Math.round(e.oz));
      if (lx < -60 || lz < -60 || lx > 60 || lz > 60) continue;
      if (e.set.has((lz + 64) * 128 + lx + 64)) return i;
    }
    return -1;
  }
  terrAt(tx, tz) {
    const S = this.S;
    if (tx < 0 || tz < 0 || tx >= S || tz >= S) return T.VOID;
    const j = tz * S + tx;
    if (this.base[j] !== T.VOID) return this.base[j];
    if (this.errantAt(tx + 0.5, tz + 0.5) >= 0) return T.LAND;
    if (this.rampSet.has(j)) return T.RAMP;
    return T.VOID;
  }

  // ¿qué ocupa ese rectángulo? null = libre · 'road' = solo caminos · 'ownwall' = solo tu muralla · true = otra cosa
  occupant(tx, tz, size) {
    let what = null;
    for (const e of this.ents.values()) {
      if (e.kind !== 'b' && e.kind !== 'r' && e.kind !== 'f') continue;
      const s = e.size || 1;
      const ex = Math.round(e.x - s / 2), ez = Math.round(e.z - s / 2);
      if (!(tx < ex + s && tx + size > ex && tz < ez + s && tz + size > ez)) continue;
      if (e.kind === 'b' && e.def?.road) { what = what || 'road'; continue; }
      if (e.kind === 'b' && e.type === 'wall' && e.owner === this.me) { if (what !== true) what = 'ownwall'; continue; }
      return true;
    }
    return what;
  }
  occupied(tx, tz, size) { return this.occupant(tx, tz, size) === true; }

  placeCheck(type, tx, tz) {
    const def = buildingDef(this.faction, type);
    if (!def) return 'Edificio desconocido';
    let err = null;
    for (let z = tz; z < tz + def.size; z++) for (let x = tx; x < tx + def.size; x++) {
      if (x < 1 || z < 1 || x >= this.S - 1 || z >= this.S - 1) return 'Fuera del mapa';
      const t = this.terrAt(x, z);
      if (t !== T.LAND) return 'Debe construirse sobre tierra firme';
      const ei = this.base[z * this.S + x] === T.LAND ? -1 : this.errantAt(x + 0.5, z + 0.5);
      if (err === null) err = ei; else if (err !== ei) return 'Debe estar sobre una sola isla';
    }
    if (err >= 0 && this.drift.phase === 1) return 'No puedes construir en una isla a la deriva mientras se mueve';
    const occ = this.occupant(tx, tz, def.size);
    if (occ === true) return 'Hay algo en medio';
    if (occ === 'ownwall' && !def.gate) return 'Hay algo en medio';
    if (occ === 'road' && def.road) return 'Ya hay un camino ahí';
    if (def.era > this.res.era) return 'Necesitas la Era ' + 'I'.repeat(def.era);
    if (this.res.e < def.cost.e) return 'No tienes suficiente Éter';
    if (this.res.m < def.cost.m) return 'No tienes suficiente Mineral';
    return null;
  }

  myBuilt(type) {
    for (const e of this.ents.values()) if (e.kind === 'b' && e.owner === this.me && e.type === type && e.prog >= 100) return true;
    return false;
  }

  count(fn) { let n = 0; for (const e of this.ents.values()) if (fn(e)) n++; return n; }
}
