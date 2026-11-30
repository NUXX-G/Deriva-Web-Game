// =====================================================================
//  DERIVA - Simulación autoritativa del servidor
// =====================================================================
import {
  T, DT, TICK_RATE, MODES, UNITS, RESEARCH, RES, FARO, BRIDGE, ABILITIES, TRADE,
  buildingDef, buildingName, canAfford, damageVs, bridgeCost, bridgeTime, FACTION_BUILDINGS, heroLevel, heroMult,
} from '../../shared/defs.js';

const BASE_MODS = Object.freeze({ speed: 1, rate: 1, dmg: 1, armor: 0, range: 0, taken: 1, immobile: false, regen: 0, mask: 0 });
export const NT = 99; // equipo neutral
const NEUTRAL = { id: 'n', team: NT, faction: 'neutral' };
import { generateMap } from '../../shared/mapgen.js';
import { checkBridge, distPointRect, distPointSeg, wallLine } from '../../shared/geom.js';
import { Grid, footprint } from './grid.js';
import { Bot } from './bot.js';

const ST = { IDLE: 0, MOVE: 1, ATTACK: 2, GATHER: 3, BUILD: 4, HOLD: 5 };
const CELL = 4;

// offsets de visión precalculados
const VIS_OFF = [];
for (let r = 0; r <= 16; r++) {
  const a = [];
  for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (x * x + z * z <= r * r + r * 0.6) a.push(x, z);
  VIS_OFF[r] = Int16Array.from(a);
}

export class Game {
  constructor({ players, mode = 'normal', seed = (Math.random() * 1e9) | 0, options = {} }) {
    this.mode = MODES[mode] || MODES.normal;
    this.modeKey = this.mode.key;
    this.opts = { diplomacy: !!options.diplomacy, startRes: options.startRes === 'alto' ? 'alto' : 'normal', faros: options.faros !== false };
    // límite de población por jugador: baja con muchos jugadores para mantener el rendimiento
    this.popLimit = Math.min(this.mode.popCap, Math.max(80, Math.floor(2600 / Math.max(2, players.length))));
    this.seed = seed;
    this.tick = 0;
    this.time = 0;
    this.over = false;
    this.winners = null;
    this.ents = new Map();
    this.nextId = 1;
    this.fx = [];
    this.events = new Map();
    this.map = generateMap(players.length, this.modeKey, seed);
    const S = (this.S = this.map.S);
    this.grid = new Grid(S, this.map.tiles);
    this.gridDirty = true;

    // --- jugadores ---
    this.players = players.map((p, i) => ({
      id: p.id, name: p.name, faction: p.faction, team: p.team, color: p.color, bot: p.bot || null, slot: i,
      res: { e: this.mode.startRes.e * (this.opts.startRes === 'alto' ? 3 : 1), m: this.mode.startRes.m * (this.opts.startRes === 'alto' ? 3 : 1) },
      pop: 0, popCap: 0, era: 1, upg: { weapons: 0, armor: 0 }, done: new Set(),
      eliminated: false, breath: -1, surrendered: false,
      stats: { gathered: 0, kills: 0, lost: 0, built: 0, unitsMade: 0, razed: 0 },
      alerts: {}, heroXp: 0, gloria: 0, account: p.account || null,
      proposals: new Set(), diploT: -999,
    }));
    this.P = new Map(this.players.map((p) => [p.id, p]));
    this.teams = [...new Set(this.players.map((p) => p.team))];
    this.nextTeam = Math.max(...this.teams) + 1;
    this.teamVer = 1;
    this.vis = {};
    for (const t of this.teams) this.vis[t] = new Uint8Array(S * S);

    // --- deriva ---
    const m = this.map;
    this.errants = m.errant.map((e, i) => {
      const sp = m.slots[e.slot];
      const set = new Set(e.shape.map(([dx, dz]) => (dz + 64) * 128 + dx + 64));
      return { i, shape: e.shape, set, slot: e.slot, ox: sp.ox, oz: sp.oz, fromSlot: e.slot, toSlot: e.slot, dx: 0, dz: 0 };
    });
    this.drift = { phase: 'docked', left: this.mode.docked, count: 0 };
    this.ramps = [];
    this.rampVer = 0;
    this.bridgeTileSet = new Set();

    // --- entidades iniciales ---
    for (const f of m.faros) {
      const tx = Math.round(f.x) - 1, tz = Math.round(f.z) - 1;
      this.add({ kind: 'f', x: tx + 1.5, z: tz + 1.5, size: 3, ownerTeam: -1, capTeam: -1, prog: 0, hp: 1 });
    }
    for (const r of m.resources) this.addRes(r.type, r.x, r.z, r.size, r.rich, -1);
    m.errantRes.forEach((list, i) => {
      const e = this.errants[i];
      for (const r of list) this.addRes(r.type, e.ox + r.dx + (r.size === 2 ? 0 : 0), e.oz + r.dz, r.size, r.rich, i);
    });
    this.players.forEach((p, i) => {
      const st = m.starts[i];
      const core = this.addBuilding(p, 'core', st.x, st.z, true);
      const ang = st.angle + Math.PI;
      const uk = this.workerKey(p.faction);
      for (let k = 0; k < this.mode.startWorkers; k++) {
        const a = ang + (k - (this.mode.startWorkers - 1) / 2) * 0.45;
        this.spawnUnit(p, uk, core.x + Math.cos(a) * 4.2, core.z + Math.sin(a) * 4.2);
        p.pop += UNITS[uk].pop;
      }
      p.startX = core.x; p.startZ = core.z;
    });
    this.rebuildGrid();
    this.ramps = this.computeRamps();
    this.rampVer++;
    this.gridDirty = true;
    this.recalcPop();
    this.timed = [];
    this.reveals = [];
    this.rainAt = this.mode.rainEvery * 0.8;
    this.spawnNeutrals();
    this.bots = this.players.filter((p) => p.bot).map((p) => new Bot(this, p));
    this.faroNeed = Math.floor(m.faros.length / 2) + 1;
    this.faroHold = { team: -1, t: 0 };
  }

  // ------------------------------------------------------------------
  //  GUARDIANES NEUTRALES
  // ------------------------------------------------------------------
  spawnNeutrals() {
    const m = this.map, g = this.grid;
    const place = (key, x, z, home) => {
      const j = g.nearestWalkable(x, z, 5);
      if (j < 0) return;
      const ux = (j % this.S) + 0.5, uz = ((j / this.S) | 0) + 0.5;
      const u = this.spawnUnit(NEUTRAL, key, ux, uz);
      u.home = home || { x: ux, z: uz };
      u.homeErr = -1;
    };
    const camp = (x, z, list) => list.forEach((k, i) => { const a = (i / list.length) * Math.PI * 2; place(k, x + Math.cos(a) * 1.6, z + Math.sin(a) * 1.6); });
    for (const it of m.islets) camp(it.x, it.z, ['n_golem', 'n_sentinel']);
    m.expansions.forEach((e) => camp(e.x, e.z, ['n_golem', 'n_sentinel']));
    m.bases.forEach((b) => { if (b.player < 0) camp(b.x, b.z, ['n_golem', 'n_golem', 'n_sentinel']); });
    this.errants.forEach((e) => {
      const cx = e.ox + 0.5, cz = e.oz + 0.5;
      for (const [k, dx, dz] of [['n_titan', 1.5, 1.5], ['n_sentinel', -2, 1]]) {
        const u = this.spawnUnit(NEUTRAL, k, cx + dx, cz + dz);
        u.homeErr = e.i; u.homeLx = cx + dx - e.ox; u.homeLz = cz + dz - e.oz;
        u.home = { x: cx + dx, z: cz + dz };
      }
    });
  }

  // ------------------------------------------------------------------
  //  LLUVIA DE ÉTER
  // ------------------------------------------------------------------
  updateRain() {
    if (this.time < this.rainAt) return;
    this.rainAt = this.time + this.mode.rainEvery;
    const m = this.map;
    const spots = [...m.islets, ...m.expansions, ...m.bases.filter((b) => b.player < 0)];
    if (!spots.length) return;
    const s = spots[(Math.random() * spots.length) | 0];
    let n = 0;
    for (let k = 0; k < 30 && n < 4; k++) {
      const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 3.5;
      const tx = Math.floor(s.x + Math.cos(a) * r), tz = Math.floor(s.z + Math.sin(a) * r);
      if (!this.grid.inside(tx, tz)) continue;
      const j = tz * this.S + tx;
      if (!this.grid.walk[j] || this.grid.errIdx[j] >= 0) continue;
      let occupied = false;
      for (const e of this.ents.values()) if (e.kind === 'u' && !e.air && Math.floor(e.x) === tx && Math.floor(e.z) === tz) { occupied = true; break; }
      if (occupied) continue;
      const r2 = this.addRes('eter', tx + 0.5, tz + 0.5, 1, true, -1);
      r2.amount = 1400;
      this.grid.walk[j] = 0; this.grid.occ[j] = r2.id;
      n++;
    }
    if (!n) return;
    this.gridDirty = true;
    this.fx.push(['rain', 0, 0, s.x, s.z]);
    this.notifyAll('¡Lluvia de Éter! Han caído cristales ricos en el mapa', { lvl: 'info', x: s.x, z: s.z, snd: 'rain', big: true, ping: 1 });
  }

  // ------------------------------------------------------------------
  //  CREACIÓN DE ENTIDADES
  // ------------------------------------------------------------------
  add(e) { e.id = this.nextId++; this.ents.set(e.id, e); return e; }

  addRes(type, x, z, size, rich, onErrant) {
    const R = RES[type];
    return this.add({ kind: 'r', rtype: type, x, z, size, rich, amount: rich ? R.rich : R.amount, onErrant });
  }

  workerKey(faction) { return faction === 'forja' ? 'f_peon' : faction === 'espesura' ? 'e_brote' : 'a_recolector'; }

  addBuilding(p, type, tx, tz, built) {
    const def = buildingDef(p.faction, type);
    const b = this.add({
      kind: 'b', type, def, owner: p.id, team: p.team, size: def.size,
      x: tx + def.size / 2, z: tz + def.size / 2,
      hp: built ? def.hp : Math.max(1, def.hp * 0.1), maxHp: def.hp,
      built, progress: built ? 1 : 0, builders: 0, queue: [], rally: null, cd: 0,
      onErrant: this.errIdxAt(tx + def.size / 2, tz + def.size / 2), isBuilding: true, armor: def.armor || 0,
    });
    this.buildingBonuses(p, b);
    this.gridDirty = true;
    return b;
  }

  spawnUnit(p, key, x, z) {
    const def = UNITS[key];
    const u = this.add({
      kind: 'u', type: key, def, owner: p.id, team: p.team, x, z, hp: def.hp, maxHp: def.hp,
      facing: 0, air: !!def.air, radius: def.radius, light: def.light, orders: [], cd: Math.random() * 0.5,
      carry: null, state: ST.IDLE, scan: (Math.random() * 5) | 0, stuck: 0, lastD: Infinity, lastHurt: -99, ride: -1,
      acd: {}, buffs: [], stun: 0, lvl: 1, m: BASE_MODS, neutral: p.id === 'n', stance: 'def',
    });
    if (def.hero) {
      u.lvl = heroLevel(p.heroXp || 0);
      u.maxHp = Math.round(def.hp * heroMult(u.lvl));
      u.hp = u.maxHp;
    }
    return u;
  }

  // ------------------------------------------------------------------
  //  MEJORAS TEMPORALES (buffs) Y HABILIDADES
  // ------------------------------------------------------------------
  addBuff(u, b) {
    // b: {k, t, speed, rate, dmg, armor, range, taken, immobile, regen, kind}
    const ex = u.buffs.find((x) => x.k === b.k);
    if (ex) Object.assign(ex, b); else u.buffs.push(b);
  }

  calcMods(u) {
    if (!u.buffs.length && u.lvl === 1 && !u.bonusSpeed && !u.bonusRange) { u.m = BASE_MODS; return; }
    const m = { speed: 1, rate: 1, dmg: 1, armor: 0, range: 0, taken: 1, immobile: false, regen: 0, mask: 0 };
    for (let i = u.buffs.length - 1; i >= 0; i--) {
      const b = u.buffs[i];
      b.t -= DT;
      if (b.t <= 0) { u.buffs.splice(i, 1); continue; }
      if (b.speed) m.speed *= b.speed;
      if (b.rate) m.rate *= b.rate;
      if (b.dmg) m.dmg *= b.dmg;
      if (b.armor) m.armor += b.armor;
      if (b.range) m.range += b.range;
      if (b.taken) m.taken *= b.taken;
      if (b.immobile) m.immobile = true;
      if (b.regen) m.regen += b.regen;
      m.mask |= b.mask || 0;
    }
    if (u.lvl > 1) m.dmg *= heroMult(u.lvl);
    if (u.bonusSpeed) m.speed *= u.bonusSpeed;
    if (u.bonusRange) m.range += u.bonusRange;
    if (u.def.hero) m.mask |= 32;
    u.m = m;
  }

  // bonificaciones permanentes por investigaciones
  unitBonuses(p, u) {
    if (!p || !p.done) return;
    let sp = 1;
    if (u.air && p.done.has('a_winds')) sp *= 1.2;
    if (!u.air && !u.def.worker && p.done.has('march')) sp *= 1.12;
    u.bonusSpeed = sp !== 1 ? sp : 0;
    u.bonusRange = p.done.has('range1') && u.def.atkType === 'perforante' && u.def.attack?.range > 1 ? 1 : 0;
    u.scout = p.done.has('scouting') ? 2 : 0;
  }
  buildingBonuses(p, b) {
    if (!p || !p.done || b.masonry || !p.done.has('masonry')) return;
    b.masonry = true;
    const ratio = b.hp / b.maxHp;
    b.maxHp = Math.round(b.maxHp * 1.2);
    b.hp = b.built ? b.maxHp * ratio : b.hp;
    b.armor += 1;
  }
  teamGloria() {
    const g = {};
    for (const p of this.players) g[p.team] = (g[p.team] || 0) + p.gloria;
    return g;
  }

  // ejecuta la habilidad (ya en rango). Devuelve true si se lanzó
  castAbility(u, key, x, z, target) {
    const A = ABILITIES[key];
    const p = this.P.get(u.owner);
    const lvlMul = heroMult(u.lvl || 1);
    const allies = (r, fn) => this.query(u.x, u.z, r + 1, (e) => { if (e.kind === 'u' && e.team === u.team && Math.hypot(e.x - u.x, e.z - u.z) <= r) fn(e); });
    const enemiesAt = (cx, cz, r, fn, air = true) => this.query(cx, cz, r + 1, (e) => {
      if ((e.kind !== 'u' && e.kind !== 'b') || e.team === u.team || e.hp <= 0) return;
      if (e.kind === 'u' && e.air && !air) return;
      const d = e.kind === 'u' ? Math.hypot(e.x - cx, e.z - cz) - e.radius : distPointRect(cx, cz, e.x - e.size / 2, e.z - e.size / 2, e.size, e.size);
      if (d <= r) fn(e);
    });
    const hit = (e, dmg) => this.applyDamage(e, dmg, u, true);
    switch (key) {
      case 'shield': this.addBuff(u, { k: key, t: A.dur, taken: 0.5, speed: 0.6, mask: 1 }); break;
      case 'overdrive': this.addBuff(u, { k: key, t: A.dur, rate: 1.6, speed: 1.4, mask: 2 }); u.hp = Math.max(1, u.hp - u.maxHp * 0.1); break;
      case 'siege': this.addBuff(u, { k: key, t: A.dur, range: 4, rate: 1.3, immobile: true, mask: 16 }); break;
      case 'frenzy': this.addBuff(u, { k: key, t: A.dur, rate: 1.5, speed: 1.3, mask: 2 }); break;
      case 'root': this.addBuff(u, { k: key, t: A.dur, armor: 5, regen: 0.02, dmg: 1.2, immobile: true, mask: 16 }); break;
      case 'formation': this.addBuff(u, { k: key, t: A.dur, armor: 3, speed: 0.7, mask: 1 }); break;
      case 'barrage': case 'bombs': {
        const n = key === 'bombs' ? 6 : 5;
        const cx = key === 'bombs' ? u.x : x, cz = key === 'bombs' ? u.z : z;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * 3;
          const px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r;
          this.timed.push({ t: this.time + 0.35 + i * 0.22, fn: () => {
            this.fx.push(['shot', u.id, 0, u.x, u.z, px, pz, key === 'bombs' ? 'bomb' : 'shell', u.air ? 1 : 0, 0, 1]);
            enemiesAt(px, pz, 1.6, (e) => hit(e, 32 * (e.isBuilding ? 1.4 : 1)), false);
          } });
        }
        break;
      }
      case 'spores': this.fx.push(['ab', u.id, 'spores', x, z, 3]); enemiesAt(x, z, 3, (e) => { hit(e, 15); if (e.kind === 'u') this.addBuff(e, { k: 'slow', t: 4, speed: 0.5, mask: 4 }); }); break;
      case 'volley': this.fx.push(['ab', u.id, 'volley', x, z, 2.5]); enemiesAt(x, z, 2.5, (e) => hit(e, 25)); break;
      case 'pounce': case 'dive': {
        const t = this.ents.get(target);
        if (!t || t.hp <= 0) return false;
        const dx = t.x - u.x, dz = t.z - u.z, L = Math.hypot(dx, dz) || 1;
        const tr = (t.kind === 'u' ? t.radius : (t.size || 1) * 0.72) + u.radius + 0.1;
        const nx = t.x - (dx / L) * tr, nz = t.z - (dz / L) * tr;
        if (u.air || this.grid.walkableAt(nx, nz)) { this.fx.push(['ab', u.id, 'dash', u.x, u.z, nx, nz]); u.x = nx; u.z = nz; }
        hit(t, key === 'dive' ? 50 : 40);
        if (t.kind === 'u' && t.hp > 0) t.stun = Math.max(t.stun, key === 'dive' ? 1.5 : 0.8);
        break;
      }
      case 'bloom': this.fx.push(['ab', u.id, 'bloom', u.x, u.z, 5]); allies(5, (e) => { e.hp = Math.min(e.maxHp, e.hp + (u.def.hero ? 90 * lvlMul : 70)); }); break;
      case 'light':
        this.fx.push(['ab', u.id, 'light', u.x, u.z, 6]);
        allies(6, (e) => { e.hp = Math.min(e.maxHp, e.hp + 120); });
        enemiesAt(u.x, u.z, 6, (e) => hit(e, 50));
        break;
      case 'eye': this.reveals.push({ team: u.team, x, z, r: 12, t: this.time + 10 }); this.fx.push(['ab', u.id, 'eye', x, z, 12]); break;
      case 'storm': {
        this.fx.push(['ab', u.id, 'storm', x, z, 3]);
        for (let i = 1; i <= 8; i++) this.timed.push({ t: this.time + i * 0.5, fn: () => {
          enemiesAt(x, z, 3, (e) => hit(e, 10));
          if (i % 2) this.fx.push(['shot', u.id, 0, x, z + 0.01, x + (Math.random() - 0.5) * 4, z + (Math.random() - 0.5) * 4, 'bolt', 1, 0, 0]);
        } });
        break;
      }
      case 'warcry': this.fx.push(['ab', u.id, 'warcry', u.x, u.z, 8]); allies(8, (e) => this.addBuff(e, { k: 'warcry', t: A.dur, dmg: 1.25, speed: 1.2, mask: 2 })); break;
      case 'fortify': {
        this.fx.push(['ab', u.id, 'fortify', u.x, u.z, 8]);
        allies(8, (e) => this.addBuff(e, { k: 'fortify', t: A.dur, armor: 3, mask: 1 }));
        this.query(u.x, u.z, 9, (e) => { if (e.kind === 'b' && e.team === u.team) { e.fortT = this.time + A.dur; } });
        break;
      }
      case 'grenade': this.fx.push(['shot', u.id, 0, u.x, u.z, x, z, 'shell', 0, 0, 1]); this.timed.push({ t: this.time + 0.5, fn: () => enemiesAt(x, z, 2.5, (e) => { hit(e, 45 * lvlMul); if (e.kind === 'u') e.stun = Math.max(e.stun, 1); }) }); break;
      case 'entangle': this.fx.push(['ab', u.id, 'entangle', x, z, 3]); enemiesAt(x, z, 3, (e) => { hit(e, 20 * lvlMul); if (e.kind === 'u' && !e.air) e.stun = Math.max(e.stun, 2.5); }, false); break;
      case 'smite': {
        const t = this.ents.get(target);
        if (!t || t.hp <= 0) return false;
        this.fx.push(['shot', u.id, t.id, u.x, u.z, t.x, t.z, 'bolt', u.air ? 1 : 0, t.air ? 1 : 0, 1]);
        hit(t, 110 * lvlMul);
        break;
      }
      default: return false;
    }
    u.acd[key] = A.cd;
    return true;
  }

  errIdxAt(x, z) {
    const tx = Math.floor(x), tz = Math.floor(z);
    if (tx < 0 || tz < 0 || tx >= this.S || tz >= this.S) return -1;
    return this.grid ? this.grid.errIdx[tz * this.S + tx] : -1;
  }

  // ------------------------------------------------------------------
  //  REJILLA
  // ------------------------------------------------------------------
  rebuildGrid() {
    const blockers = [];
    for (const e of this.ents.values()) {
      if (e.kind === 'b' || e.kind === 'f' || e.kind === 'r') blockers.push(e);
    }
    this.grid.rebuild(this.errants, this.ramps, blockers);
    this.gridDirty = false;
  }

  errantSupport(x, z) {
    // atajo: las islas errantes solo están en el anillo de la Corriente
    const m = this.map;
    const r = Math.hypot(x - m.cx, z - m.cz);
    if (r < m.rIn - 2 || r > m.rOut + 2) return -1;
    for (const e of this.errants) {
      const lx = Math.floor(x - e.ox), lz = Math.floor(z - e.oz);
      if (lx < -20 || lz < -20 || lx > 20 || lz > 20) continue;
      if (e.set.has((lz + 64) * 128 + lx + 64)) return e.i;
    }
    return -1;
  }

  supported(x, z) {
    return this.grid.groundAt(x, z) || this.errantSupport(x, z) >= 0;
  }

  computeRamps() {
    const S = this.S, m = this.map, base = this.grid.base;
    const out = [];
    for (const e of this.errants) {
      const c = { x: e.ox + 0.5, z: e.oz + 0.5 };
      const inx = m.cx - c.x, inz = m.cz - c.z;
      const L = Math.hypot(inx, inz) || 1;
      for (const sgn of [1, -1]) {
        const dx = (inx / L) * sgn, dz = (inz / L) * sgn;
        const px = -dz, pz = dx;
        const tiles = [];
        let found = false;
        for (let s = 0; s < 22; s += 0.5) {
          const x = c.x + dx * s, z = c.z + dz * s;
          const tx = Math.floor(x), tz = Math.floor(z);
          if (tx < 0 || tz < 0 || tx >= S || tz >= S) break;
          const lx = tx - Math.round(e.ox), lz = tz - Math.round(e.oz);
          if (e.set.has((lz + 64) * 128 + lx + 64)) continue;
          if (base[tz * S + tx] !== T.VOID) { found = true; break; }
          for (const o of [-1.3, -0.65, 0, 0.65, 1.3]) {
            const qx = Math.floor(x + px * o), qz = Math.floor(z + pz * o);
            if (qx < 0 || qz < 0 || qx >= S || qz >= S) continue;
            const llx = qx - Math.round(e.ox), llz = qz - Math.round(e.oz);
            if (e.set.has((llz + 64) * 128 + llx + 64)) continue;
            if (base[qz * S + qx] === T.VOID) tiles.push(qz * S + qx);
          }
        }
        if (found && tiles.length < 60) for (const t of tiles) out.push(t);
      }
    }
    return [...new Set(out)];
  }

  // ------------------------------------------------------------------
  //  EVENTOS / AVISOS
  // ------------------------------------------------------------------
  notify(pid, text, opts = {}) {
    if (!this.events.has(pid)) this.events.set(pid, []);
    this.events.get(pid).push({ k: 'n', text, ...opts });
  }
  notifyAll(text, opts = {}) { for (const p of this.players) this.notify(p.id, text, opts); }
  alert(p, key, text, x, z, cooldown = 12) {
    if (!p) return;
    const now = this.time;
    if (p.alerts[key] && now - p.alerts[key] < cooldown) return;
    p.alerts[key] = now;
    this.notify(p.id, text, { x, z, lvl: 'warn' });
  }
  takeEvents(pid) { const e = this.events.get(pid) || []; this.events.set(pid, []); return e; }

  // ------------------------------------------------------------------
  //  COMANDOS
  // ------------------------------------------------------------------
  myUnits(pid, ids) {
    const out = [];
    if (!Array.isArray(ids)) return out;
    for (const id of ids.slice(0, 400)) {
      const e = this.ents.get(id);
      if (e && e.kind === 'u' && e.owner === pid && e.hp > 0) out.push(e);
    }
    return out;
  }

  command(pid, c) {
    const p = this.P.get(pid);
    if (!p || p.eliminated || this.over || !c || typeof c !== 'object') return;
    try { this._command(p, c); } catch (err) { console.error('cmd error', err); }
  }

  _command(p, c) {
    const pid = p.id;
    const q = !!c.q;
    const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
    switch (c.k) {
      case 'move': {
        const us = this.myUnits(pid, c.ids);
        this.groupMove(us, num(c.x), num(c.z), q, !!c.am);
        break;
      }
      case 'attack': {
        const t = this.ents.get(c.target);
        if (!t || t.hp <= 0) return;
        for (const u of this.myUnits(pid, c.ids)) {
          if (!u.def.attack) continue;
          if (t.kind === 'u' && t.air && !u.def.attack.air) continue;
          this.order(u, { type: 'attack', target: t.id }, q);
        }
        break;
      }
      case 'gather': {
        const r = this.ents.get(c.target);
        if (!r || r.kind !== 'r') return;
        for (const u of this.myUnits(pid, c.ids)) if (u.def.worker) this.order(u, { type: 'gather', target: r.id, phase: 'go', rtype: r.rtype }, q);
        break;
      }
      case 'return': {
        for (const u of this.myUnits(pid, c.ids)) if (u.def.worker && u.carry) this.order(u, { type: 'gather', target: u.lastRes || 0, phase: 'ret', rtype: u.carry.type }, q);
        break;
      }
      case 'assist': {
        const t = this.ents.get(c.target);
        if (!t || (t.kind !== 'b' && t.kind !== 'br') || t.team !== p.team) return;
        for (const u of this.myUnits(pid, c.ids)) if (u.def.worker) this.order(u, { type: 'build', target: t.id }, q);
        break;
      }
      case 'build': {
        const ws = this.myUnits(pid, c.ids).filter((u) => u.def.worker);
        if (!ws.length) return;
        const key = c.b;
        if (!FACTION_BUILDINGS[p.faction].includes(key)) return;
        const def = buildingDef(p.faction, key);
        const tx = Math.floor(num(c.x)), tz = Math.floor(num(c.z));
        const why = this.canPlace(p, key, tx, tz);
        if (why) { this.notify(pid, why, { lvl: 'err' }); return; }
        p.res.e -= def.cost.e; p.res.m -= def.cost.m;
        const site = this.addBuilding(p, key, tx, tz, false);
        this.rebuildGrid();
        // obrero más cercano
        ws.sort((a, b) => Math.hypot(a.x - site.x, a.z - site.z) - Math.hypot(b.x - site.x, b.z - site.z));
        const w = ws[0];
        const resume = w.orders[0]?.type === 'gather' ? w.orders[0].target : w.lastRes;
        this.order(w, { type: 'build', target: site.id, resume }, q);
        break;
      }
      case 'bridge': {
        const ws = this.myUnits(pid, c.ids).filter((u) => u.def.worker);
        if (!ws.length) return;
        const chk = checkBridge(this.map, this.grid.base, num(c.x1), num(c.z1), num(c.x2), num(c.z2), (j) => this.bridgeTileSet.has(j));
        if (!chk.ok) { this.notify(pid, chk.reason, { lvl: 'err' }); return; }
        const cost = bridgeCost(p.faction, chk.span);
        if (!canAfford(p.res, cost)) { this.notify(pid, 'No tienes suficiente Mineral para el puente', { lvl: 'err' }); return; }
        p.res.e -= cost.e; p.res.m -= cost.m;
        const x1 = Math.floor(num(c.x1)) + 0.5, z1 = Math.floor(num(c.z1)) + 0.5, x2 = Math.floor(num(c.x2)) + 0.5, z2 = Math.floor(num(c.z2)) + 0.5;
        const hp = BRIDGE.hpBase + BRIDGE.hpPerTile * chk.span;
        const br = this.add({
          kind: 'br', owner: pid, team: p.team, x1, z1, x2, z2, x: (x1 + x2) / 2, z: (z1 + z2) / 2,
          tiles: chk.tiles, span: chk.span, hp: hp * 0.1, maxHp: hp, built: false, progress: 0, builders: 0,
          time: bridgeTime(p.faction, chk.span), cost, isBuilding: true, armor: 1,
        });
        for (const j of chk.tiles) this.bridgeTileSet.add(j);
        ws.sort((a, b) => Math.hypot(a.x - x1, a.z - z1) - Math.hypot(b.x - x1, b.z - z1));
        const n = Math.min(ws.length, 2);
        for (let i = 0; i < n; i++) this.order(ws[i], { type: 'build', target: br.id, resume: ws[i].lastRes }, q);
        break;
      }
      case 'ability': {
        const A = ABILITIES[c.a];
        if (!A) return;
        const us = this.myUnits(pid, c.ids).filter((u) => u.def.abilities?.includes(c.a));
        if (!us.length) return;
        const ready = us.filter((u) => !(u.acd[c.a] > 0));
        if (!ready.length) { this.notify(pid, A.name + ': todavía se está recargando', { lvl: 'err' }); return; }
        if (A.target === 'self') {
          for (const u of ready) if (u.stun <= 0) this.castAbility(u, c.a, u.x, u.z, 0);
          return;
        }
        let tx = num(c.x), tz = num(c.z), tgt = 0;
        if (A.target === 'unit') {
          const t = this.ents.get(c.target);
          if (!t || t.hp <= 0 || t.team === p.team || (t.kind !== 'u' && t.kind !== 'b')) { this.notify(pid, 'Elige un enemigo como objetivo', { lvl: 'err' }); return; }
          tgt = t.id; tx = t.x; tz = t.z;
        }
        ready.sort((a, b) => Math.hypot(a.x - tx, a.z - tz) - Math.hypot(b.x - tx, b.z - tz));
        const u = ready[0];
        const o = { type: 'cast', a: c.a, x: tx, z: tz, target: tgt };
        if (q) u.orders.push(o);
        else { u.orders = u.orders.filter((x) => x.type !== 'cast' && !x.auto); u.orders.unshift(o); }
        u.stuck = 0; u.lastD = Infinity;
        break;
      }
      case 'line': {
        // formación dibujada: una posición por unidad a lo largo de una línea
        const us = this.myUnits(pid, c.ids);
        const x1 = num(c.x1), z1 = num(c.z1), x2 = num(c.x2), z2 = num(c.z2);
        if (!us.length) return;
        const L = Math.hypot(x2 - x1, z2 - z1);
        const n = us.length;
        let avgR = 0; for (const u of us) avgR += u.radius; avgR /= n;
        const sp = avgR * 2.3 + 0.2;
        const perRow = Math.max(1, Math.min(n, Math.floor(L / sp) + 1));
        const ux = L > 0.01 ? (x2 - x1) / L : 1, uz = L > 0.01 ? (z2 - z1) / L : 0;
        // fondo de la formación: perpendicular a la línea, hacia atrás (lado de las unidades)
        let cx = 0, cz = 0; for (const u of us) { cx += u.x; cz += u.z; } cx /= n; cz /= n;
        let px = -uz, pz = ux;
        const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
        if ((cx - mx) * px + (cz - mz) * pz < 0) { px = -px; pz = -pz; }
        // cuerpo a cuerpo delante, a distancia detrás
        const sorted = [...us].sort((a, b) => ((a.def.attack?.range || 0) - (b.def.attack?.range || 0)));
        const slots = [];
        for (let i = 0; i < n; i++) {
          const row = Math.floor(i / perRow), col = i % perRow;
          const inRow = Math.min(perRow, n - row * perRow);
          const off = inRow > 1 ? (col / (inRow - 1)) * Math.min(L, (inRow - 1) * sp) - Math.min(L, (inRow - 1) * sp) / 2 : 0;
          slots.push([mx + ux * off + px * row * sp, mz + uz * off + pz * row * sp]);
        }
        const tgt = this.grid.nearestWalkable(mx, mz, 14);
        sorted.forEach((u, i) => {
          let [sx, sz] = slots[i];
          if (!u.air && !this.grid.walkableAt(sx, sz)) { sx = mx; sz = mz; }
          this.order(u, { type: 'move', x: sx, z: sz, key: 'p' + tgt, gx: mx, gz: mz, am: !!c.am, face: Math.atan2(-pz, -px) }, q);
        });
        break;
      }
      case 'patrol': {
        for (const u of this.myUnits(pid, c.ids)) {
          this.order(u, { type: 'patrol', ax: u.x, az: u.z, bx: num(c.x), bz: num(c.z), leg: 1 }, q);
        }
        break;
      }
      case 'trade': {
        const b = this.ents.get(c.bid);
        if (!b || b.kind !== 'b' || b.owner !== pid || !b.built || b.type !== 'core') return;
        const from = c.dir === 'm2e' ? 'm' : 'e', to = from === 'e' ? 'm' : 'e';
        if (p.res[from] < TRADE.give) { this.notify(pid, 'Necesitas ' + TRADE.give + (from === 'e' ? ' de Éter' : ' de Mineral'), { lvl: 'err', snd: 'nores' }); return; }
        p.res[from] -= TRADE.give; p.res[to] += TRADE.get;
        break;
      }
      case 'stop': for (const u of this.myUnits(pid, c.ids)) { u.orders.length = 0; if (u.stance === 'hold') u.stance = 'def'; } break;
      case 'hold': for (const u of this.myUnits(pid, c.ids)) { u.orders.length = 0; u.stance = 'hold'; } break;
      case 'stance': { const s = ['agr', 'def', 'hold'].includes(c.s) ? c.s : 'def'; for (const u of this.myUnits(pid, c.ids)) u.stance = s; break; }
      case 'train': {
        const def = UNITS[c.u];
        if (!def || def.faction !== p.faction) return;
        const bids = Array.isArray(c.bids) ? c.bids : [c.bid];
        let best = null;
        for (const id of bids) {
          const b = this.ents.get(id);
          if (!b || b.kind !== 'b' || b.owner !== pid || !b.built || b.type !== def.from) continue;
          if (b.queue.length >= 5) continue;
          if (!best || b.queue.length < best.queue.length) best = b;
        }
        if (!best) { if (bids.length) this.notify(pid, 'La cola de producción está llena', { lvl: 'err' }); return; }
        if (def.era > p.era) { this.notify(pid, 'Necesitas la Era ' + 'I'.repeat(def.era), { lvl: 'err' }); return; }
        if (def.hero && this.hasHero(p)) { this.notify(pid, 'Solo puedes tener un Capitán a la vez', { lvl: 'err' }); return; }
        if (!canAfford(p.res, def.cost)) { this.notify(pid, this.lackMsg(p, def.cost), { lvl: 'err', snd: 'nores' }); return; }
        if (p.pop + def.pop > p.popCap) {
          this.notify(pid, p.popCap >= this.popLimit ? 'Has alcanzado el límite de población' : 'Población insuficiente: construye más ' + buildingName(p.faction, 'house'), { lvl: 'err', snd: 'nopop' });
          return;
        }
        p.res.e -= def.cost.e; p.res.m -= def.cost.m; p.pop += def.pop;
        best.queue.push({ kind: 'u', key: c.u, t: 0, total: def.time / this.mode.trainMult });
        break;
      }
      case 'research': {
        const r = RESEARCH[c.r];
        const b = this.ents.get(c.bid);
        if (!r || !b || b.kind !== 'b' || b.owner !== pid || !b.built || b.type !== r.at) return;
        if (p.done.has(r.key) || this.isResearching(p, r.key)) return;
        if (r.needEra && p.era < r.needEra) return;
        if (r.faction && r.faction !== p.faction) return;
        if (r.era > p.era && !r.needEra) { this.notify(pid, 'Necesitas la Era ' + 'I'.repeat(r.era), { lvl: 'err' }); return; }
        if (r.needs && !p.done.has(r.needs)) return;
        if (b.queue.length >= 5) return;
        if (!canAfford(p.res, r.cost)) { this.notify(pid, this.lackMsg(p, r.cost), { lvl: 'err', snd: 'nores' }); return; }
        p.res.e -= r.cost.e; p.res.m -= r.cost.m;
        b.queue.push({ kind: 'r', key: r.key, t: 0, total: r.time / this.mode.trainMult });
        break;
      }
      case 'cancel': {
        const b = this.ents.get(c.bid);
        if (!b || b.kind !== 'b' || b.owner !== pid) return;
        const idx = Math.max(0, Math.min(b.queue.length - 1, c.idx | 0));
        const it = b.queue[idx];
        if (!it) return;
        b.queue.splice(idx, 1);
        this.refundQueueItem(p, it);
        break;
      }
      case 'cancelSite': {
        const b = this.ents.get(c.id);
        if (!b || b.owner !== pid || b.built) return;
        const cost = b.kind === 'br' ? b.cost : b.def.cost;
        p.res.e += Math.floor(cost.e * 0.75); p.res.m += Math.floor(cost.m * 0.75);
        this.kill(b, null, 3);
        break;
      }
      case 'rally': {
        const bids = Array.isArray(c.bids) ? c.bids : [];
        for (const id of bids) {
          const b = this.ents.get(id);
          if (!b || b.kind !== 'b' || b.owner !== pid) continue;
          b.rally = { x: num(c.x), z: num(c.z), target: c.target || 0 };
        }
        break;
      }
      case 'walls': {
        const ws = this.myUnits(pid, c.ids).filter((u) => u.def.worker);
        if (!ws.length) return;
        const tiles = wallLine(Math.floor(num(c.x1)), Math.floor(num(c.z1)), Math.floor(num(c.x2)), Math.floor(num(c.z2))).slice(0, 40);
        const made = [];
        let why = null;
        for (const [tx, tz] of tiles) {
          const w = this.canPlace(p, 'wall', tx, tz);
          if (w) { why = w; if (w.startsWith('No tienes')) break; continue; }
          const def = buildingDef(p.faction, 'wall');
          p.res.e -= def.cost.e; p.res.m -= def.cost.m;
          made.push(this.addBuilding(p, 'wall', tx, tz, false));
          this.grid.occ[tz * this.S + tx] = -1;
        }
        if (!made.length) { this.notify(pid, why || 'No se puede construir ahí', { lvl: 'err' }); return; }
        if (why && made.length < tiles.length) this.notify(pid, 'Se han colocado ' + made.length + ' de ' + tiles.length + ' tramos (' + why.toLowerCase() + ')', { lvl: 'info' });
        this.rebuildGrid();
        ws.sort((a, b) => Math.hypot(a.x - made[0].x, a.z - made[0].z) - Math.hypot(b.x - made[0].x, b.z - made[0].z));
        const n = Math.min(ws.length, Math.ceil(made.length / 3));
        for (let i = 0; i < n; i++) {
          const w = ws[i];
          const resume = w.orders[0]?.type === 'gather' ? w.orders[0].target : w.lastRes;
          let first = true;
          for (let k = i; k < made.length; k += n) { this.order(w, { type: 'build', target: made[k].id, resume }, q || !first); first = false; }
        }
        break;
      }
      case 'ally': {
        if (!this.opts.diplomacy) { this.notify(pid, 'La diplomacia está desactivada en esta partida', { lvl: 'err' }); return; }
        const t = this.P.get(c.target);
        if (!t || t === p || t.eliminated || t.team === p.team) return;
        if (this.time - p.diploT < 60) { this.notify(pid, 'Espera ' + Math.ceil(60 - (this.time - p.diploT)) + ' s antes de un nuevo pacto', { lvl: 'err' }); return; }
        if (t.proposals.has(p.id)) { this.formAlliance(t, p); return; }
        p.proposals.add(t.id);
        this.notify(pid, 'Has propuesto un pacto a ' + t.name, { lvl: 'info' });
        this.notify(t.id, p.name + ' te propone un pacto', { lvl: 'info', k: 'n', diplo: p.id, snd: 'faro' });
        if (t.bot) this.timed.push({ t: this.time + 3, fn: () => {
          if (!p.proposals.has(t.id) || t.eliminated || p.eliminated) return;
          if (Math.random() < 0.55) this.formAlliance(p, t);
          else { p.proposals.delete(t.id); this.notify(pid, t.name + ' ha rechazado tu pacto', { lvl: 'warn' }); }
        } });
        break;
      }
      case 'unally': {
        if (!this.opts.diplomacy) return;
        const mates = this.players.filter((q) => q.team === p.team && q !== p);
        if (!mates.length) return;
        if (this.time - p.diploT < 60) { this.notify(pid, 'Un pacto debe durar al menos 1 minuto antes de romperlo', { lvl: 'err' }); return; }
        this.setTeam(p, this.nextTeam++);
        p.diploT = this.time;
        this.notifyAll(p.name + ' ha roto su pacto', { lvl: 'warn', big: true, snd: 'alarm' });
        break;
      }
      case 'gift': {
        const t = this.P.get(c.target);
        if (!t || t === p || t.team !== p.team || t.eliminated) return;
        const e = Math.max(0, Math.min(p.res.e, num(c.e) | 0)), m = Math.max(0, Math.min(p.res.m, num(c.m) | 0));
        if (!e && !m) return;
        p.res.e -= e; p.res.m -= m; t.res.e += e; t.res.m += m;
        this.notify(t.id, p.name + ' te ha enviado ' + (e ? e + ' Éter ' : '') + (m ? m + ' Mineral' : ''), { lvl: 'ok' });
        this.notify(pid, 'Recursos enviados a ' + t.name, { lvl: 'ok' });
        break;
      }
      case 'ping': {
        const x = num(c.x), z = num(c.z);
        for (const q of this.players) if (q.team === p.team) this.notify(q.id, null, { k: 'ping', x, z, from: p.name, color: p.color });
        break;
      }
      case 'surrender': this.eliminate(p, 'se ha rendido'); break;
    }
  }

  // ---------------- diplomacia ----------------
  setTeam(p, team) {
    if (!this.vis[team]) this.vis[team] = new Uint8Array(this.S * this.S);
    p.team = team;
    for (const e of this.ents.values()) if (e.owner === p.id) e.team = team;
    this.teamVer++;
  }

  formAlliance(a, b) {
    // b se une al equipo de a (con todos sus aliados actuales)
    const A = a.team, B = b.team;
    const joining = this.players.filter((q) => q.team === B);
    const size = this.players.filter((q) => q.team === A).length + joining.length;
    const maxSize = Math.max(2, Math.floor(this.players.length / 2));
    const otherTeams = new Set(this.players.filter((q) => !q.eliminated && q.team !== A && q.team !== B).map((q) => q.team));
    a.proposals.delete(b.id); b.proposals.delete(a.id);
    if (size > maxSize) { this.notify(a.id, 'Ese pacto superaría el máximo de ' + maxSize + ' jugadores por alianza', { lvl: 'err' }); this.notify(b.id, 'Ese pacto superaría el máximo de ' + maxSize + ' jugadores por alianza', { lvl: 'err' }); return; }
    if (!otherTeams.size) { this.notify(a.id, 'No puede haber una alianza con todos los jugadores', { lvl: 'err' }); return; }
    for (const q of joining) { this.setTeam(q, A); q.diploT = this.time; }
    a.diploT = this.time;
    for (const f of this.ents.values()) if (f.kind === 'f') { if (f.ownerTeam === B) f.ownerTeam = A; if (f.capTeam === B) f.capTeam = A; }
    if (this.faroHold.team === B) this.faroHold.team = A;
    this.notifyAll(a.name + ' y ' + b.name + ' han firmado un pacto', { lvl: 'info', big: true, snd: 'faro' });
  }

  hasHero(p) {
    for (const e of this.ents.values()) {
      if (e.owner !== p.id) continue;
      if (e.kind === 'u' && e.def.hero) return true;
      if (e.kind === 'b' && e.queue.some((q) => q.kind === 'u' && UNITS[q.key].hero)) return true;
    }
    return false;
  }

  lackMsg(p, cost) {
    if (p.res.e < cost.e) return 'No tienes suficiente Éter';
    return 'No tienes suficiente Mineral';
  }

  isResearching(p, key) {
    for (const e of this.ents.values()) if (e.kind === 'b' && e.owner === p.id && e.queue.some((q) => q.kind === 'r' && q.key === key)) return true;
    return false;
  }

  refundQueueItem(p, it) {
    if (it.kind === 'u') { const d = UNITS[it.key]; p.res.e += d.cost.e; p.res.m += d.cost.m; p.pop -= d.pop; }
    else { const r = RESEARCH[it.key]; p.res.e += r.cost.e; p.res.m += r.cost.m; }
  }

  canPlace(p, key, tx, tz) {
    const def = buildingDef(p.faction, key);
    if (!def) return 'Edificio desconocido';
    if (def.era > p.era) return 'Necesitas la Era ' + 'I'.repeat(def.era);
    if (def.req && !this.hasBuilt(p, def.req)) return 'Necesitas un ' + buildingName(p.faction, def.req) + ' terminado';
    if (!canAfford(p.res, def.cost)) return this.lackMsg(p, def.cost);
    const S = this.S, g = this.grid;
    let err = null;
    for (let z = tz; z < tz + def.size; z++) for (let x = tx; x < tx + def.size; x++) {
      if (x < 1 || z < 1 || x >= S - 1 || z >= S - 1) return 'Fuera del mapa';
      const j = z * S + x;
      if (g.terr[j] !== T.LAND) return 'Debe construirse sobre tierra firme';
      if (g.occ[j]) return 'Hay algo en medio';
      const ei = g.errIdx[j];
      if (err === null) err = ei; else if (err !== ei) return 'Debe estar sobre una sola isla';
    }
    if (err >= 0 && this.drift.phase === 'transit') return 'No puedes construir en una isla a la deriva mientras se mueve';
    // no encima de enemigos
    for (const e of this.ents.values()) {
      if (e.kind === 'u' && !e.air && e.team !== p.team && e.x >= tx - 0.3 && e.x <= tx + def.size + 0.3 && e.z >= tz - 0.3 && e.z <= tz + def.size + 0.3) return 'Hay enemigos en medio';
    }
    return null;
  }

  hasBuilt(p, type) {
    for (const e of this.ents.values()) if (e.kind === 'b' && e.owner === p.id && e.type === type && e.built) return true;
    return false;
  }

  order(u, o, queue) {
    if (!queue) { u.orders.length = 0; }
    if (u.stance === 'hold' && !o.auto && (o.type === 'move' || o.type === 'patrol')) u.stance = 'def';
    u.stuck = 0; u.lastD = Infinity;
    u.orders.push(o);
  }

  groupMove(units, x, z, queue, attackMove) {
    if (!units.length) return;
    x = Math.max(0.5, Math.min(this.S - 0.5, x));
    z = Math.max(0.5, Math.min(this.S - 0.5, z));
    const tgtTile = this.grid.nearestWalkable(x, z, 14);
    const key = 'p' + tgtTile;
    // formación en rejilla
    const n = units.length;
    let avgR = 0; for (const u of units) avgR += u.radius; avgR /= n;
    const sp = avgR * 2.3 + 0.2;
    const cols = Math.ceil(Math.sqrt(n));
    let cx = 0, cz = 0; for (const u of units) { cx += u.x; cz += u.z; } cx /= n; cz /= n;
    const ang = Math.atan2(z - cz, x - cx);
    const fx = Math.cos(ang), fz = Math.sin(ang), rx = -fz, rz = fx;
    const slots = [];
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols), c = i % cols;
      const ox = (c - (cols - 1) / 2) * sp, oz = -r * sp;
      slots.push([x + rx * ox + fx * oz, z + rz * ox + fz * oz]);
    }
    // asignación: ordenar unidades por proyección lateral
    const sorted = [...units].sort((a, b) => ((a.x - cx) * rx + (a.z - cz) * rz) - ((b.x - cx) * rx + (b.z - cz) * rz));
    const rows = [];
    for (let i = 0; i < n; i += cols) rows.push(sorted.slice(i, i + cols));
    let si = 0;
    for (const row of rows) for (const u of row) {
      let [sx, sz] = slots[si++];
      if (!u.air && !this.grid.walkableAt(sx, sz)) { sx = x; sz = z; }
      this.order(u, { type: 'move', x: sx, z: sz, key, gx: x, gz: z, am: attackMove }, queue);
    }
  }

  // ------------------------------------------------------------------
  //  BUCLE PRINCIPAL
  // ------------------------------------------------------------------
  step() {
    if (this.over) return;
    this.tick++;
    this.time += DT;
    this.grid.spent = 0;
    this.dropCache = null;
    this.resCache = null;
    this.grid.clock = this.tick;
    this.updateDrift();
    if (this.gridDirty) this.rebuildGrid();
    this.buildHash();
    // efectos diferidos de habilidades
    if (this.timed.length) {
      const now = this.time;
      const due = this.timed.filter((t) => t.t <= now);
      if (due.length) { this.timed = this.timed.filter((t) => t.t > now); for (const t of due) t.fn(); }
    }
    if (this.reveals.length && this.tick % 20 === 0) this.reveals = this.reveals.filter((r) => r.t > this.time);
    this.updateRain();

    for (const e of this.ents.values()) {
      if (e.kind === 'u') this.updateUnit(e);
    }
    this.separate();
    for (const e of this.ents.values()) {
      if (e.kind === 'b') this.updateBuilding(e);
      else if (e.kind === 'br') this.updateBridge(e);
    }
    this.checkFalls();
    this.updateFaros();
    if (this.tick % 4 === 0) this.computeVision();
    if (this.tick % TICK_RATE === 0) { this.recalcPop(); this.checkElimination(); }
    for (let i = 0; i < this.bots.length; i++) {
      if ((this.tick + i * 7) % 10 === 0) { try { this.bots[i].think(); } catch (e) { console.error('bot error', e); } }
    }
    this.checkVictory();
  }

  // ------------------------------------------------------------------
  //  DERIVA
  // ------------------------------------------------------------------
  updateDrift() {
    const d = this.drift;
    d.left -= DT;
    const m = this.map;
    if (d.phase === 'docked') {
      if (Math.abs(d.left - 15) < DT / 2) this.notifyAll('La Deriva comienza en 15 s: ¡las rampas de anclaje van a desaparecer!', { lvl: 'warn', snd: 'drift' });
      if (d.left <= 0) {
        d.phase = 'transit';
        d.left = this.mode.transit;
        d.elapsed = 0;
        this.ramps = [];
        this.rampVer++;
        this.gridDirty = true;
        for (const e of this.errants) {
          e.fromSlot = e.slot;
          e.toSlot = (e.slot + 1) % m.slots.length;
          e.sx = e.ox; e.sz = e.oz;
        }
        this.notifyAll('¡Las islas errantes están a la deriva!', { lvl: 'info', snd: 'drift' });
      }
    } else {
      d.elapsed += DT;
      const T0 = this.mode.transit;
      let t = Math.min(1, d.elapsed / T0);
      t = t * t * (3 - 2 * t);
      const rMid = (m.rIn + m.rOut) / 2;
      for (const e of this.errants) {
        const s0 = m.slots[e.fromSlot], s1 = m.slots[e.toSlot];
        let a0 = s0.angle, a1 = s1.angle;
        while (a1 < a0) a1 += Math.PI * 2;
        const arc = (tt) => {
          const a = a0 + (a1 - a0) * tt;
          return [m.cx + Math.cos(a) * rMid - 0.5, m.cz + Math.sin(a) * rMid - 0.5];
        };
        const [ax0, az0] = arc(0), [ax1, az1] = arc(1), [ax, az] = arc(t);
        const nx = ax + (s0.ox - ax0) * (1 - t) + (s1.ox - ax1) * t;
        const nz = az + (s0.oz - az0) * (1 - t) + (s1.oz - az1) * t;
        const ddx = nx - e.ox, ddz = nz - e.oz;
        const oldRX = Math.round(e.ox), oldRZ = Math.round(e.oz);
        // pasajeros
        if (ddx || ddz) {
          for (const en of this.ents.values()) {
            if (en.kind === 'u') { if (!en.air && en.ride === e.i) { en.x += ddx; en.z += ddz; } }
            else if ((en.kind === 'b' || en.kind === 'r') && en.onErrant === e.i) { en.x += ddx; en.z += ddz; }
          }
        }
        e.ox = nx; e.oz = nz;
        if (Math.round(nx) !== oldRX || Math.round(nz) !== oldRZ) this.gridDirty = true;
      }
      if (d.left <= 0) {
        for (const e of this.errants) {
          const s1 = m.slots[e.toSlot];
          const ddx = s1.ox - e.ox, ddz = s1.oz - e.oz;
          for (const en of this.ents.values()) {
            if (en.kind === 'u' && !en.air && en.ride === e.i) { en.x += ddx; en.z += ddz; }
            else if ((en.kind === 'b' || en.kind === 'r') && en.onErrant === e.i) { en.x += ddx; en.z += ddz; }
          }
          e.ox = s1.ox; e.oz = s1.oz; e.slot = e.toSlot;
        }
        d.phase = 'docked';
        d.left = this.mode.docked;
        d.count++;
        this.rebuildGrid();
        this.ramps = this.computeRamps();
        this.rampVer++;
        this.gridDirty = true;
        this.notifyAll('Las islas errantes han anclado. Rampas abiertas.', { lvl: 'info', snd: 'dock' });
      }
    }
  }

  // ------------------------------------------------------------------
  //  HASH ESPACIAL
  // ------------------------------------------------------------------
  buildHash() {
    const n = Math.ceil(this.S / CELL);
    this.hn = n;
    if (!this.hash || this.hash.length !== n * n) { this.hash = []; for (let i = 0; i < n * n; i++) this.hash.push([]); }
    for (const b of this.hash) b.length = 0;
    for (const e of this.ents.values()) {
      if (e.kind !== 'u' && e.kind !== 'b') continue;
      if (!Number.isFinite(e.x) || !Number.isFinite(e.z)) { console.warn('posición inválida', e.type, e.id); e.x = e.px ?? this.S / 2; e.z = e.pz ?? this.S / 2; if (e.kind === 'u') e.orders.length = 0; }
      if (e.kind === 'u') { e.px = e.x; e.pz = e.z; }
      const cx =Math.max(0, Math.min(n - 1, Math.floor(e.x / CELL)));
      const cz = Math.max(0, Math.min(n - 1, Math.floor(e.z / CELL)));
      this.hash[cz * n + cx].push(e);
    }
  }

  query(x, z, r, fn) {
    const n = this.hn;
    const r2 = r + 3;
    const x0 = Math.max(0, Math.floor((x - r2) / CELL)), x1 = Math.min(n - 1, Math.floor((x + r2) / CELL));
    const z0 = Math.max(0, Math.floor((z - r2) / CELL)), z1 = Math.min(n - 1, Math.floor((z + r2) / CELL));
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const b = this.hash[cz * n + cx];
      for (let i = 0; i < b.length; i++) fn(b[i]);
    }
  }

  // distancia de borde a borde
  edgeDist(u, t) {
    if (t.kind === 'u') return Math.hypot(t.x - u.x, t.z - u.z) - u.radius - t.radius;
    if (t.kind === 'br') return distPointSeg(u.x, u.z, t.x1, t.z1, t.x2, t.z2) - u.radius - 0.9;
    const s = t.size || 1;
    return distPointRect(u.x, u.z, t.x - s / 2, t.z - s / 2, s, s) - u.radius;
  }

  canSee(team, e) {
    if (team === NT) return true;
    const v = this.vis[team];
    if (!v) return false;
    const S = this.S;
    if (e.kind === 'u') {
      const x = Math.floor(e.x), z = Math.floor(e.z);
      return x >= 0 && z >= 0 && x < S && z < S && v[z * S + x] === 1;
    }
    const s = (e.size || 1) / 2;
    for (const [ox, oz] of [[0, 0], [-s + 0.1, -s + 0.1], [s - 0.1, s - 0.1], [-s + 0.1, s - 0.1], [s - 0.1, -s + 0.1]]) {
      const x = Math.floor(e.x + ox), z = Math.floor(e.z + oz);
      if (x >= 0 && z >= 0 && x < S && z < S && v[z * S + x] === 1) return true;
    }
    return false;
  }

  canHit(u, t) {
    const a = u.def.attack;
    if (!a || !t || t.hp <= 0) return false;
    if (t.kind === 'u' && t.air && !a.air) return false;
    if (t.kind === 'f' || t.kind === 'r') return false;
    return true;
  }

  // ------------------------------------------------------------------
  //  MOVIMIENTO
  // ------------------------------------------------------------------
  // Devuelve 0 = moviendo, 1 = llegado, 2 = sin camino
  moveTo(u, fx, fz, stop, key, seedsFn) {
    const d = Math.hypot(fx - u.x, fz - u.z);
    if (d <= stop) return 1;
    u.state = ST.MOVE;
    const spd = u.def.speed * this.speedMult(u) * DT;
    if (u.air) {
      this.stepDir(u, (fx - u.x) / d, (fz - u.z) / d, Math.min(spd, d));
      return 0;
    }
    const f = this.grid.getField(key, seedsFn);
    const S = this.S;
    const tx = Math.floor(u.x), tz = Math.floor(u.z);
    const cur = tx >= 0 && tz >= 0 && tx < S && tz < S ? f.dist[tz * S + tx] : Infinity;
    if (cur <= 2.5 && this.lineClear(u.x, u.z, fx, fz)) {
      this.stepDir(u, (fx - u.x) / d, (fz - u.z) / d, Math.min(spd, d));
    } else {
      const st = this.grid.nextStep(f, u.x, u.z);
      if (!st) {
        if (cur === 0 || cur < 1.5) { this.stepDir(u, (fx - u.x) / d, (fz - u.z) / d, Math.min(spd, d)); return 0; }
        if (cur === Infinity && this.grid.walkableAt(u.x, u.z)) return 2;
        // fuera de la malla caminable: buscar salida
        const j = this.grid.nearestWalkable(u.x, u.z, 3);
        if (j < 0) return 2;
        const ex = (j % S) + 0.5 - u.x, ez = ((j / S) | 0) + 0.5 - u.z;
        const L = Math.hypot(ex, ez) || 1;
        this.stepDir(u, ex / L, ez / L, spd, true);
        return 0;
      }
      const sx = st[0] - u.x, sz = st[1] - u.z;
      const L = Math.hypot(sx, sz) || 1;
      this.stepDir(u, sx / L, sz / L, spd);
    }
    // detección de atasco
    if (d < u.lastD - 0.02) { u.lastD = d; u.stuck = 0; } else u.stuck += DT;
    if (u.stuck > 2.5 && d < 3.5) return 1;
    if (u.stuck > 6) return 1;
    return 0;
  }

  speedMult(u) { return u.m.speed; }

  stepDir(u, dx, dz, dist, force = false) {
    // giro suave hacia la dirección deseada
    const want = Math.atan2(dz, dx);
    let da = want - u.facing;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const turn = (u.air ? 7 : 11) * DT;
    u.facing += Math.max(-turn, Math.min(turn, da));
    if (u.m.immobile && !force) return;
    // aceleración: arrancan suave y frenan al girar bruscamente
    if (!force) {
      const accel = u.def.radius > 0.7 ? 3.5 : 6;
      u.spd = Math.min(1, (u.spd || 0) + accel * DT);
      const turnPenalty = Math.max(0.35, 1 - Math.abs(da) / Math.PI);
      dist *= u.spd * turnPenalty;
      u.movedTick = this.tick;
    }
    const nx = u.x + dx * dist, nz = u.z + dz * dist;
    if (u.air || force) { u.x = nx; u.z = nz; this.clampMap(u); return; }
    const g = this.grid;
    if (g.walkableAt(nx, nz)) { u.x = nx; u.z = nz; }
    else if (g.walkableAt(nx, u.z)) u.x = nx;
    else if (g.walkableAt(u.x, nz)) u.z = nz;
    else if (!g.walkableAt(u.x, u.z)) { u.x = nx; u.z = nz; }
  }

  clampMap(u) {
    u.x = Math.max(0.5, Math.min(this.S - 0.5, u.x));
    u.z = Math.max(0.5, Math.min(this.S - 0.5, u.z));
  }

  lineClear(x1, z1, x2, z2) {
    const L = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.ceil(L * 2);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!this.grid.walkableAt(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t)) return false;
    }
    return true;
  }

  moveToEntity(u, t, stop) {
    // stop = distancia de borde a borde
    const ed = this.edgeDist(u, t);
    if (ed <= stop) return 1;
    u.state = ST.MOVE;
    const spd = u.def.speed * u.m.speed * DT;
    if (u.air) {
      const dx = t.x - u.x, dz = t.z - u.z, L = Math.hypot(dx, dz) || 1;
      this.stepDir(u, dx / L, dz / L, Math.min(spd, ed - stop + 0.05));
      return 0;
    }
    let key, seeds;
    const S = this.S;
    if (t.kind === 'u') {
      const dd = Math.hypot(t.x - u.x, t.z - u.z);
      if (dd < 14 && this.lineClear(u.x, u.z, t.x, t.z)) {
        this.stepDir(u, (t.x - u.x) / dd, (t.z - u.z) / dd, Math.min(spd, ed - stop + 0.05));
        return 0;
      }
      const ti = this.grid.nearestWalkable(t.x, t.z, 4);
      key = 'p' + ti;
      seeds = () => (ti >= 0 ? [ti] : []);
    } else if (t.kind === 'br') {
      key = 'br' + t.id;
      seeds = () => {
        const out = [];
        for (const [ex, ez] of [[t.x1, t.z1], [t.x2, t.z2]]) {
          for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
            const x = Math.floor(ex) + dx, z = Math.floor(ez) + dz;
            if (this.grid.inside(x, z) && this.grid.walk[z * S + x]) out.push(z * S + x);
          }
        }
        for (const j of t.tiles) if (this.grid.walk[j]) out.push(j);
        return out;
      };
    } else {
      const { tx, tz, size } = footprint(t);
      // camino directo si está cerca y despejado
      const nx = Math.max(tx, Math.min(tx + size, u.x)), nz = Math.max(tz, Math.min(tz + size, u.z));
      const ddx = u.x - nx, ddz = u.z - nz, dl = Math.hypot(ddx, ddz);
      if (dl > 0.01 && dl < 12) {
        const px = nx + (ddx / dl) * 0.45, pz = nz + (ddz / dl) * 0.45;
        if (this.lineClear(u.x, u.z, px, pz)) {
          this.stepDir(u, (px - u.x) / dl, (pz - u.z) / dl, Math.min(spd, ed - stop + 0.05));
          if (ed < u.lastD - 0.02) { u.lastD = ed; u.stuck = 0; } else u.stuck += DT;
          return u.stuck > 3 ? 2 : 0;
        }
      }
      key = 'e' + t.id + ':' + tx + ',' + tz;
      seeds = () => this.grid.ringSeeds(tx, tz, size);
    }
    const f = this.grid.getField(key, seeds);
    const tx = Math.floor(u.x), tz = Math.floor(u.z);
    const cur = this.grid.inside(tx, tz) ? f.dist[tz * S + tx] : Infinity;
    const st = this.grid.nextStep(f, u.x, u.z);
    if (!st) {
      if (cur <= 1.5) {
        const dx = t.x - u.x, dz = t.z - u.z, L = Math.hypot(dx, dz) || 1;
        this.stepDir(u, dx / L, dz / L, spd);
        u.stuck += DT;
        return u.stuck > 2 ? 2 : 0;
      }
      if (cur === Infinity && this.grid.walkableAt(u.x, u.z)) return 2;
      const j = this.grid.nearestWalkable(u.x, u.z, 3);
      if (j < 0) return 2;
      const ex = (j % S) + 0.5 - u.x, ez = ((j / S) | 0) + 0.5 - u.z;
      const L = Math.hypot(ex, ez) || 1;
      this.stepDir(u, ex / L, ez / L, spd, true);
      return 0;
    }
    const sx = st[0] - u.x, sz = st[1] - u.z, L = Math.hypot(sx, sz) || 1;
    this.stepDir(u, sx / L, sz / L, spd);
    if (ed < u.lastD - 0.02) { u.lastD = ed; u.stuck = 0; } else u.stuck += DT;
    if (u.stuck > 5) return 2;
    return 0;
  }

  // ------------------------------------------------------------------
  //  IA DE UNIDAD
  // ------------------------------------------------------------------
  updateUnit(u) {
    if (u.cd > 0) u.cd -= DT;
    for (const k in u.acd) if (u.acd[k] > 0) u.acd[k] -= DT;
    if (u.movedTick !== this.tick - 1) u.spd = 0.25;
    if (!u.air) u.ride = this.errantSupport(u.x, u.z);
    this.calcMods(u);
    const def = u.def;
    // regeneración
    if (this.tick % 10 === 0 && u.hp < u.maxHp) {
      let r = u.m.regen;
      if (def.faction === 'espesura' && this.time - u.lastHurt > 4) {
        const p = this.P.get(u.owner);
        if (this.nearOwnBuilding(u, 12)) r += 0.03;
        else if (p && p.done.has('e_sap')) r += 0.015;
      }
      if (u.neutral && this.time - u.lastHurt > 5) r += 0.05;
      if (r) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * r * 0.5);
    }
    if (u.stun > 0) { u.stun -= DT; u.state = ST.IDLE; return; }
    if (def.heal) { this.doHeal(u); }
    if (u.neutral) { this.neutralAI(u); return; }
    const o = u.orders[0];
    if (!o) { this.idleUnit(u); return; }
    switch (o.type) {
      case 'move': this.doMove(u, o); break;
      case 'attack': this.doAttack(u, o); break;
      case 'gather': this.doGather(u, o); break;
      case 'build': this.doBuild(u, o); break;
      case 'cast': this.doCast(u, o); break;
      case 'patrol': this.doPatrol(u, o); break;
      default: u.orders.shift();
    }
  }

  doCast(u, o) {
    const A = ABILITIES[o.a];
    if (!A || (u.acd[o.a] > 0)) { u.orders.shift(); return; }
    let tx = o.x, tz = o.z, t = null;
    if (A.target === 'unit') {
      t = this.ents.get(o.target);
      if (!t || t.hp <= 0) { u.orders.shift(); return; }
      tx = t.x; tz = t.z;
    }
    const d = t ? this.edgeDist(u, t) : Math.hypot(tx - u.x, tz - u.z);
    if (d <= (A.range || 0) + 0.2) {
      u.facing = Math.atan2(tz - u.z, tx - u.x);
      u.orders.shift();
      this.castAbility(u, o.a, tx, tz, o.target);
      return;
    }
    const r = t ? this.moveToEntity(u, t, A.range) : u.air ? this.moveAir(u, tx, tz) : this.moveTo(u, tx, tz, A.range, 'p' + this.grid.nearestWalkable(tx, tz, 8), () => { const j = this.grid.nearestWalkable(tx, tz, 8); return j >= 0 ? [j] : []; });
    if (r === 2) u.orders.shift();
  }

  doPatrol(u, o) {
    if (u.def.attack && (this.tick + u.scan) % 5 === 0) {
      const t = this.findEnemy(u, Math.max(u.def.attack.range, u.def.vision - 1));
      if (t) { u.orders.unshift({ type: 'attack', target: t.id, auto: true, ox: u.x, oz: u.z }); return; }
    }
    const x = o.leg ? o.bx : o.ax, z = o.leg ? o.bz : o.az;
    const r = u.air ? this.moveAir(u, x, z) : this.moveTo(u, x, z, 0.6, 'p' + this.grid.nearestWalkable(x, z, 10), () => { const j = this.grid.nearestWalkable(x, z, 10); return j >= 0 ? [j] : []; });
    if (r !== 0) { o.leg = o.leg ? 0 : 1; u.stuck = 0; u.lastD = Infinity; }
  }

  // guardianes: defienden su puesto y vuelven a él
  neutralAI(u) {
    let hx = u.home.x, hz = u.home.z;
    if (u.homeErr >= 0) { const e = this.errants[u.homeErr]; hx = e.ox + u.homeLx; hz = e.oz + u.homeLz; }
    const away = Math.hypot(u.x - hx, u.z - hz);
    const t = u.target && this.ents.get(u.target);
    if (away > 10 || (t && Math.hypot(t.x - hx, t.z - hz) > 12)) { u.target = 0; u.returning = true; }
    if (u.returning) {
      const r = u.air ? this.moveAir(u, hx, hz) : this.moveTo(u, hx, hz, 0.8, 'p' + this.grid.nearestWalkable(hx, hz, 6), () => { const j = this.grid.nearestWalkable(hx, hz, 6); return j >= 0 ? [j] : []; });
      if (r !== 0 || away < 1) { u.returning = false; u.state = ST.IDLE; }
      return;
    }
    if (!t || t.hp <= 0 || !this.canHit(u, t)) {
      u.target = 0;
      if ((this.tick + u.scan) % 6 === 0) {
        const e = this.findEnemy(u, u.def.vision - 1);
        if (e && Math.hypot(e.x - hx, e.z - hz) < 9) { u.target = e.id; u.aggroT = this.time + 6; }
      }
      u.state = ST.IDLE;
      return;
    }
    u.aggroT = this.time + 6;
    const a = u.def.attack;
    const ed = this.edgeDist(u, t);
    if (ed <= a.range + 0.05) {
      u.state = ST.ATTACK;
      u.facing = Math.atan2(t.z - u.z, t.x - u.x);
      if (u.cd <= 0) { this.fire(u, t, a); u.cd = a.cd; }
    } else if (this.moveToEntity(u, t, a.range) === 2) u.target = 0;
  }

  nearOwnBuilding(u, r) {
    let ok = false;
    this.query(u.x, u.z, r, (e) => { if (!ok && e.kind === 'b' && e.owner === u.owner && Math.hypot(e.x - u.x, e.z - u.z) < r) ok = true; });
    return ok;
  }

  doHeal(u) {
    const h = u.def.heal;
    if (!u.hcd) u.hcd = 0;
    u.hcd -= DT;
    if (u.hcd > 0) return;
    let best = null, bv = 1;
    this.query(u.x, u.z, h.range + 1, (e) => {
      if (e.kind !== 'u' || e.team !== u.team || e === u || e.hp >= e.maxHp) return;
      if (this.edgeDist(u, e) > h.range) return;
      const r = e.hp / e.maxHp;
      if (r < bv) { bv = r; best = e; }
    });
    if (best) {
      best.hp = Math.min(best.maxHp, best.hp + h.amount);
      u.hcd = h.cd;
      this.fx.push(['heal', u.id, best.id, u.x, u.z, best.x, best.z]);
    } else u.hcd = 0.3;
  }

  findEnemy(u, range) {
    let best = null, bs = Infinity;
    const a = u.def.attack;
    this.query(u.x, u.z, range + 2, (e) => {
      if (e.team === u.team || e.hp <= 0) return;
      if (e.kind === 'u' && e.air && !a.air) return;
      const d = this.edgeDist(u, e);
      if (d > range) return;
      // los guardianes neutrales solo se atacan si están cerca o están peleando
      if (e.neutral && !u.neutral && d > a.range + 1.5 && !(e.aggroT > this.time)) return;
      if (!this.canSee(u.team, e)) return;
      // prioridad: unidades que atacan > obreros > edificios
      let s = d;
      if (e.kind === 'b') s += e.def.attack ? 4 : 12;
      else if (!e.def.attack) s += 3;
      if (s < bs) { bs = s; best = e; }
    });
    return best;
  }

  idleUnit(u) {
    const hold = u.stance === 'hold';
    u.state = hold ? ST.HOLD : ST.IDLE;
    u.stuck = 0;
    if (!u.def.attack || u.def.worker) return;
    if ((this.tick + u.scan) % 5 !== 0) return;
    const range = hold ? u.def.attack.range + u.m.range : u.stance === 'agr' ? u.def.vision + 2 : Math.max(u.def.attack.range, u.def.vision - 1);
    const t = this.findEnemy(u, range);
    if (t) u.orders.push({ type: 'attack', target: t.id, auto: true, ox: u.x, oz: u.z });
  }

  doMove(u, o) {
    if (o.am && u.def.attack && !u.def.worker) {
      if ((this.tick + u.scan) % 5 === 0) {
        const t = this.findEnemy(u, Math.max(u.def.attack.range, u.def.vision - 1));
        if (t) { u.orders.unshift({ type: 'attack', target: t.id, auto: true, ox: u.x, oz: u.z }); return; }
      }
    }
    const r = u.air ? this.moveAir(u, o.x, o.z) : this.moveTo(u, o.x, o.z, 0.15, o.key, () => { const j = this.grid.nearestWalkable(o.gx, o.gz, 14); return j >= 0 ? [j] : []; });
    if (r === 1) { if (o.face !== undefined) u.facing = o.face; u.orders.shift(); u.stuck = 0; u.lastD = Infinity; }
    else if (r === 2) { u.orders.shift(); if (u.owner) this.alert(this.P.get(u.owner), 'nopath', 'No hay camino hasta allí: construye un puente o espera a que anclen las islas', u.x, u.z, 8); }
  }

  moveAir(u, x, z) {
    const d = Math.hypot(x - u.x, z - u.z);
    if (d < 0.2) return 1;
    u.state = ST.MOVE;
    const spd = u.def.speed * u.m.speed * DT;
    this.stepDir(u, (x - u.x) / d, (z - u.z) / d, Math.min(spd, d));
    return 0;
  }

  doAttack(u, o) {
    const t = this.ents.get(o.target);
    if (!t || t.hp <= 0 || !this.canHit(u, t) || (t.kind === 'u' && !this.canSee(u.team, t))) {
      u.orders.shift(); u.state = ST.IDLE; return;
    }
    const a = u.def.attack;
    // correa para ataques automáticos
    if (o.auto && Math.hypot(u.x - o.ox, u.z - o.oz) > (u.stance === 'agr' ? 26 : 13) && u.stance !== 'hold') {
      u.orders.shift();
      if (!u.orders.length) u.orders.push({ type: 'move', x: o.ox, z: o.oz, key: 'p' + this.grid.nearestWalkable(o.ox, o.oz), gx: o.ox, gz: o.oz });
      return;
    }
    // cambiar a objetivo más prioritario si este es un edificio y hay unidades cerca
    if (o.auto && t.kind === 'b' && (this.tick + u.scan) % 10 === 0) {
      const t2 = this.findEnemy(u, a.range + 2);
      if (t2 && t2.kind === 'u') o.target = t2.id;
    }
    const ed = this.edgeDist(u, t);
    const range = a.range + u.m.range;
    if (ed <= range + 0.05) {
      if (a.minRange && ed < a.minRange) {
        // demasiado cerca para artillería: retroceder un poco
        if (u.stance !== 'hold') { const dx = u.x - t.x, dz = u.z - t.z, L = Math.hypot(dx, dz) || 1; this.stepDir(u, dx / L, dz / L, u.def.speed * DT); }
        return;
      }
      // micro automático: los tiradores retroceden ante cuerpo a cuerpo mientras recargan
      if (a.range >= 4 && !u.air && t.kind === 'u' && t.def.attack && t.def.attack.range < 1.5 && !t.air
        && ed < 1.6 && u.cd > 0.25 && u.stance !== 'hold' && !u.m.immobile) {
        const dx = u.x - t.x, dz = u.z - t.z, L = Math.hypot(dx, dz) || 1;
        const sp = u.def.speed * u.m.speed * DT;
        if (this.grid.walkableAt(u.x + (dx / L) * 1.5, u.z + (dz / L) * 1.5)) { this.stepDir(u, dx / L, dz / L, sp, true); u.state = ST.MOVE; return; }
      }
      u.state = ST.ATTACK;
      u.facing = Math.atan2(t.z - u.z, t.x - u.x);
      u.stuck = 0; u.lastD = Infinity;
      if (u.cd <= 0) { this.fire(u, t, a); u.cd = a.cd / u.m.rate; }
      return;
    }
    if ((o.auto && u.stance === 'hold') || u.m.immobile) { if (o.auto) u.orders.shift(); return; }
    const r = this.moveToEntity(u, t, range);
    if (r === 2) { u.orders.shift(); }
  }

  fire(src, t, a) {
    const p = this.P.get(src.owner);
    const lvl = p ? p.upg.weapons : 0;
    const air = t.kind === 'u' && t.air;
    const mult = src.m ? src.m.dmg : 1;
    this.fx.push(['shot', src.id, t.id, src.x, src.z, t.x, t.z, a.proj || 'melee', src.air ? 1 : 0, air ? 1 : 0, a.splash ? 1 : 0]);
    this.applyDamage(t, damageVs(a, t, lvl) * mult, src);
    if (a.splash) {
      const r = a.splash;
      this.query(t.x, t.z, r + 1, (e) => {
        if (e === t || e.team === src.team || e.hp <= 0) return;
        if (e.kind === 'u' && e.air !== air) return;
        const d = e.kind === 'u' ? Math.hypot(e.x - t.x, e.z - t.z) - e.radius : distPointRect(t.x, t.z, e.x - e.size / 2, e.z - e.size / 2, e.size, e.size);
        if (d <= r) this.applyDamage(e, damageVs(a, e, lvl) * 0.55 * mult, src);
      });
    }
  }

  applyDamage(t, dmg, src) {
    const tp = this.P.get(t.owner);
    let armor = (t.armor ?? t.def?.armor ?? 0) + (t.kind === 'u' && tp ? tp.upg.armor : 0);
    if (t.kind === 'u') { armor += t.m.armor; dmg *= t.m.taken; }
    else if (t.kind === 'b') {
      if (t.fortT > this.time) armor += 3;
      if (tp && tp.done.has('f_rivets')) armor += 2;
    }
    const d = Math.max(1, dmg - armor);
    t.hp -= d;
    t.lastHurt = this.time;
    if (t.neutral && src && src.team !== NT) {
      if (!t.target) t.target = src.id;
      t.aggroT = this.time + 6;
      this.query(t.x, t.z, 8, (e) => { if (e.neutral && !e.target && !e.returning && this.canHit(e, src)) { e.target = src.id; e.aggroT = this.time + 6; } });
    }
    if (tp && src) {
      if (t.kind === 'b' || t.kind === 'br') this.alert(tp, 'base' + Math.floor(t.x / 20) + ',' + Math.floor(t.z / 20), '¡Tu base está bajo ataque!', t.x, t.z, 15);
      else if (t.def.worker) this.alert(tp, 'wk' + Math.floor(t.x / 20) + ',' + Math.floor(t.z / 20), '¡Tus obreros están bajo ataque!', t.x, t.z, 15);
      else this.alert(tp, 'army' + Math.floor(t.x / 24) + ',' + Math.floor(t.z / 24), 'Tus tropas están combatiendo', t.x, t.z, 25);
      // represalia automática
      if (t.kind === 'u' && !t.orders.length && t.def.attack && !t.def.worker && t.stance !== 'hold' && this.canHit(t, src)) {
        t.orders.push({ type: 'attack', target: src.id, auto: true, ox: t.x, oz: t.z });
      }
      // obreros huyen? no: se quedan. Aliados cercanos ayudan
      if (t.kind !== 'br') this.query(t.x, t.z, 7, (e) => {
        if (e.kind === 'u' && e.team === t.team && !e.orders.length && e.def.attack && !e.def.worker && e.stance !== 'hold' && this.canHit(e, src)) {
          e.orders.push({ type: 'attack', target: src.id, auto: true, ox: e.x, oz: e.z });
        }
      });
    }
    if (t.hp <= 0) this.kill(t, src, 1);
  }

  kill(e, src, how) {
    if (!this.ents.has(e.id)) return;
    e.hp = 0;
    this.ents.delete(e.id);
    this.fx.push(['die', e.id, e.kind, e.x, e.z, how, e.kind === 'u' ? e.type : e.kind === 'b' ? e.type : e.kind, e.size || e.radius || 1, e.air ? 1 : 0]);
    const p = this.P.get(e.owner);
    if (e.kind === 'u') {
      if (p) {
        p.pop -= e.def.pop; p.stats.lost++;
        if (e.def.hero && how !== 4) this.notify(p.id, '¡Tu Capitán ha caído! Puedes volver a entrenarlo en el Núcleo (conserva su nivel)', { lvl: 'warn', x: e.x, z: e.z, big: true, snd: 'alarm' });
      }
      if (src && src.owner && how === 1) {
        const sp = this.P.get(src.owner);
        if (sp) {
          sp.stats.kills++;
          const value = e.neutral ? (e.def.bounty.e + e.def.bounty.m) : (e.def.cost.e + e.def.cost.m);
          sp.gloria += value / 10;
          if (e.neutral) {
            sp.res.e += e.def.bounty.e; sp.res.m += e.def.bounty.m;
            this.notify(sp.id, 'Botín: +' + e.def.bounty.e + ' Éter, +' + e.def.bounty.m + ' Mineral', { lvl: 'ok', x: e.x, z: e.z });
          }
          this.giveXp(src, e, value);
        }
      }
    } else if (e.kind === 'b') {
      if (p) {
        for (const it of e.queue) if (it.kind === 'u') p.pop -= UNITS[it.key].pop;
        if (how === 1) this.alert(p, 'lost' + e.id, buildingName(p.faction, e.type) + ' destruido', e.x, e.z, 1);
      }
      if (src && src.owner && how === 1) {
        const sp = this.P.get(src.owner);
        if (sp) { sp.stats.razed++; sp.gloria += (e.def.cost.e + e.def.cost.m) / 5; }
      }
      this.gridDirty = true;
    } else if (e.kind === 'br') {
      for (const j of e.tiles) { this.bridgeTileSet.delete(j); if (e.built) this.grid.base[j] = T.VOID; }
      this.grid.baseVer++;
      this.gridDirty = true;
      if (p && how === 1) this.alert(p, 'br' + e.id, 'Un puente ha sido destruido', e.x, e.z, 1);
    } else if (e.kind === 'r') {
      this.gridDirty = true;
    }
  }

  // experiencia del Capitán: por sus bajas y por las de aliados cercanos
  giveXp(src, victim, value) {
    const sp = this.P.get(src.owner);
    if (!sp) return;
    let hero = null;
    for (const e of this.ents.values()) if (e.kind === 'u' && e.owner === sp.id && e.def.hero) { hero = e; break; }
    if (!hero) return;
    let xp = 0;
    if (hero === src) xp = value / 3;
    else if (Math.hypot(hero.x - victim.x, hero.z - victim.z) < 11) xp = value / 8;
    if (!xp) return;
    sp.heroXp += xp;
    const lvl = heroLevel(sp.heroXp);
    if (lvl > hero.lvl) {
      const ratio = hero.hp / hero.maxHp;
      hero.lvl = lvl;
      hero.maxHp = Math.round(hero.def.hp * heroMult(lvl));
      hero.hp = Math.max(hero.hp, hero.maxHp * ratio);
      this.fx.push(['ab', hero.id, 'levelup', hero.x, hero.z, 2]);
      this.notify(sp.id, '¡Tu Capitán sube a nivel ' + lvl + '! Más vida, daño y habilidades más potentes', { lvl: 'ok', x: hero.x, z: hero.z, snd: 'research' });
    }
  }

  // ---------------- recolección ----------------
  doGather(u, o) {
    const R = RES[o.rtype];
    if (u.carry && u.carry.type !== o.rtype && o.phase === 'go') o.phase = 'ret';
    if (u.carry && u.carry.amt >= R.carry && o.phase === 'go') o.phase = 'ret';
    if (o.phase === 'go') {
      let r = this.ents.get(o.target);
      if (!r || r.kind !== 'r') {
        r = this.nearestRes(u, o.rtype, u.x, u.z, 14);
        if (!r) { u.orders.shift(); if (u.carry) this.order(u, { type: 'gather', target: 0, phase: 'ret', rtype: u.carry.type }, true); return; }
        o.target = r.id;
      }
      u.state = ST.GATHER;
      const res = this.moveToEntity(u, r, 0.35);
      if (res === 1) { o.phase = 'mine'; o.timer = R.time; u.lastRes = r.id; }
      else if (res === 2) {
        const alt = this.nearestRes(u, o.rtype, u.x, u.z, 10, r.id);
        if (alt) { o.target = alt.id; u.stuck = 0; u.lastD = Infinity; } else u.orders.shift();
      }
    } else if (o.phase === 'mine') {
      const r = this.ents.get(o.target);
      if (!r) { o.phase = 'go'; return; }
      u.state = ST.GATHER;
      u.facing = Math.atan2(r.z - u.z, r.x - u.x);
      o.timer -= DT * this.mode.gatherMult;
      if (o.timer <= 0) {
        const gp = this.P.get(u.owner);
        const cap = R.carry + (gp && gp.done.has('gather1') ? 1 : 0) + (gp && gp.done.has('gather2') ? 1 : 0);
        const amt = Math.min(r.amount, Math.round(cap * (r.rich ? 1.6 : 1)));
        r.amount -= amt;
        u.carry = { type: o.rtype, amt };
        if (r.amount <= 0) this.kill(r, null, 3);
        o.phase = 'ret'; u.stuck = 0; u.lastD = Infinity;
      }
    } else if (o.phase === 'ret') {
      if (!u.carry) { o.phase = 'go'; return; }
      const drop = this.nearestDrop(u);
      if (!drop) { this.alert(this.P.get(u.owner), 'nodrop', 'No tienes ningún Núcleo o Almacén donde entregar recursos', u.x, u.z, 20); u.state = ST.IDLE; return; }
      u.state = ST.GATHER;
      const res = this.moveToEntity(u, drop, 0.45);
      if (res === 1) {
        const p = this.P.get(u.owner);
        if (u.carry.type === 'eter') p.res.e += u.carry.amt; else p.res.m += u.carry.amt;
        p.stats.gathered += u.carry.amt;
        u.carry = null;
        o.phase = 'go'; u.stuck = 0; u.lastD = Infinity;
        if (!o.target) { u.orders.shift(); }
      } else if (res === 2) { u.orders.shift(); }
    }
  }

  // listas cacheadas por tick (evitan recorrer todas las entidades una y otra vez)
  resList() {
    if (!this.resCache) { this.resCache = []; for (const e of this.ents.values()) if (e.kind === 'r') this.resCache.push(e); }
    return this.resCache;
  }
  dropList(owner) {
    if (!this.dropCache) {
      this.dropCache = new Map();
      for (const e of this.ents.values()) {
        if (e.kind !== 'b' || !e.built || !e.def.dropoff) continue;
        if (!this.dropCache.has(e.owner)) this.dropCache.set(e.owner, []);
        this.dropCache.get(e.owner).push(e);
      }
    }
    return this.dropCache.get(owner) || [];
  }

  nearestRes(u, type, x, z, maxD, exclude) {
    let best = null, bd = maxD;
    for (const e of this.resList()) {
      if (e.rtype !== type || e.id === exclude || e.hp === 0 || !this.ents.has(e.id)) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  nearestDrop(u) {
    let best = null, bd = Infinity;
    for (const e of this.dropList(u.owner)) {
      if (!this.ents.has(e.id)) continue;
      let d = Math.hypot(e.x - u.x, e.z - u.z);
      if (!u.air && this.errIdxAt(e.x, e.z) !== this.errIdxAt(u.x, u.z) && this.drift.phase === 'transit') d += 200;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // ---------------- construcción ----------------
  doBuild(u, o) {
    const t = this.ents.get(o.target);
    const finish = () => {
      u.orders.shift();
      if (!u.orders.length) {
        const r = o.resume && this.ents.get(o.resume);
        const rr = r && r.kind === 'r' ? r : this.nearestRes(u, 'eter', u.x, u.z, 16);
        if (rr) u.orders.push({ type: 'gather', target: rr.id, phase: 'go', rtype: rr.rtype });
      }
    };
    if (!t || t.hp <= 0) { finish(); return; }
    if (t.built && t.hp >= t.maxHp) { finish(); return; }
    const range = t.kind === 'br' ? 1.0 : 0.6;
    const r = this.moveToEntity(u, t, range);
    if (r === 1) {
      u.state = ST.BUILD;
      u.facing = Math.atan2(t.z - u.z, t.x - u.x);
      t.builders++;
    } else if (r === 2) {
      u.orders.shift();
      this.alert(this.P.get(u.owner), 'nobuild', 'Un obrero no puede llegar a la obra', u.x, u.z, 8);
    } else u.state = ST.MOVE;
  }

  // ------------------------------------------------------------------
  //  SEPARACIÓN Y CAÍDAS
  // ------------------------------------------------------------------
  separate() {
    for (const u of this.ents.values()) {
      if (u.kind !== 'u') continue;
      const moving = u.orders.length > 0 && u.state === ST.MOVE;
      this.query(u.x, u.z, u.radius + 1.3, (v) => {
        if (v.kind !== 'u' || v.id <= u.id || v.air !== u.air) return;
        const dx = v.x - u.x, dz = v.z - u.z;
        const min = u.radius + v.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) return;
        const d = Math.sqrt(d2) || 0.01;
        const ov = (min - d) * (u.air ? 0.25 : 0.5);
        const nx = d2 > 0.0001 ? dx / d : Math.cos(u.id), nz = d2 > 0.0001 ? dz / d : Math.sin(u.id);
        const vm = v.orders.length > 0 && v.state === ST.MOVE;
        let wu = 0.5, wv = 0.5;
        if (moving && !vm) { wu = 0.2; wv = 0.8; } else if (vm && !moving) { wu = 0.8; wv = 0.2; }
        if (u.state === ST.ATTACK || u.state === ST.GATHER || u.state === ST.BUILD) { wu *= 0.3; }
        if (v.state === ST.ATTACK || v.state === ST.GATHER || v.state === ST.BUILD) { wv *= 0.3; }
        this.push(u, -nx * ov * wu * 2, -nz * ov * wu * 2);
        this.push(v, nx * ov * wv * 2, nz * ov * wv * 2);
      });
    }
  }

  push(u, dx, dz) {
    const nx = u.x + dx, nz = u.z + dz;
    if (u.air) { u.x = nx; u.z = nz; this.clampMap(u); return; }
    if (this.grid.walkableAt(nx, nz) || !this.grid.walkableAt(u.x, u.z)) { u.x = nx; u.z = nz; }
  }

  checkFalls() {
    if (this.tick % 2) return;
    for (const u of this.ents.values()) {
      if (u.kind !== 'u' || u.air) continue;
      if (!this.supported(u.x, u.z)) {
        const p = this.P.get(u.owner);
        if (p) this.alert(p, 'fall', 'Una unidad ha caído al abismo', u.x, u.z, 6);
        this.kill(u, null, 2);
      }
    }
  }

  // ------------------------------------------------------------------
  //  EDIFICIOS
  // ------------------------------------------------------------------
  updateBuilding(b) {
    const p = this.P.get(b.owner);
    if (!b.built) {
      if (b.builders > 0) {
        const rate = (this.mode.buildMult * (1 + 0.55 * (b.builders - 1))) / b.def.time;
        const dp = Math.min(1 - b.progress, rate * DT);
        b.progress += dp;
        b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.9 * dp);
        if (b.progress >= 1) {
          b.built = true;
          p.stats.built++;
          this.recalcPop();
          if (b.type !== 'wall') this.notify(p.id, 'Construcción terminada: ' + buildingName(p.faction, b.type), { lvl: 'ok', x: b.x, z: b.z, snd: 'built' });
        }
      }
      b.builders = 0;
      return;
    }
    if (b.builders > 0 && b.hp < b.maxHp) {
      b.hp = Math.min(b.maxHp, b.hp + (b.maxHp / b.def.time) * 0.6 * DT * (1 + 0.5 * (b.builders - 1)));
    }
    b.builders = 0;
    // producción
    const it = b.queue[0];
    if (it) {
      it.t += DT;
      if (it.t >= it.total) {
        if (it.kind === 'u') {
          this.spawnFrom(b, p, it.key);
          p.stats.unitsMade++;
        } else {
          this.finishResearch(p, it.key);
        }
        b.queue.shift();
      }
    }
    // torre
    const a = b.def.attack;
    if (a) {
      if (b.cd > 0) b.cd -= DT;
      if (b.cd <= 0 && (this.tick + b.id) % 3 === 0) {
        const pseudo = { x: b.x, z: b.z, radius: b.size / 2, team: b.team, def: { attack: a }, owner: b.owner, id: b.id, air: false, m: { dmg: p && p.done.has('f_rivets') ? 1.3 : 1 } };
        const t = this.findEnemy(pseudo, a.range);
        if (t) { this.fire(pseudo, t, a); b.cd = a.cd; }
      }
    }
  }

  spawnFrom(b, p, key) {
    const def = UNITS[key];
    let tx = b.x, tz = b.z + b.size / 2 + 1;
    if (b.rally) { const dx = b.rally.x - b.x, dz = b.rally.z - b.z, L = Math.hypot(dx, dz) || 1; tx = b.x + (dx / L) * (b.size / 2 + 1); tz = b.z + (dz / L) * (b.size / 2 + 1); }
    let x = tx, z = tz;
    if (!def.air) {
      const j = this.grid.nearestWalkable(tx, tz, 8);
      if (j >= 0) { x = (j % this.S) + 0.5; z = ((j / this.S) | 0) + 0.5; }
    }
    const u = this.spawnUnit(p, key, x, z);
    this.unitBonuses(p, u);
    if (b.rally) {
      const t = b.rally.target && this.ents.get(b.rally.target);
      if (t && t.kind === 'r' && def.worker) u.orders.push({ type: 'gather', target: t.id, phase: 'go', rtype: t.rtype });
      else this.groupMove([u], b.rally.x, b.rally.z, false, !def.worker);
    } else if (def.worker) {
      const r = this.nearestRes(u, 'eter', u.x, u.z, 14);
      if (r) u.orders.push({ type: 'gather', target: r.id, phase: 'go', rtype: 'eter' });
    }
    this.notify(p.id, null, { k: 'trained', unit: key, snd: 'trained' });
  }

  finishResearch(p, key) {
    p.done.add(key);
    const r = RESEARCH[key];
    if (key === 'era2') p.era = Math.max(p.era, 2);
    if (key === 'era3') p.era = Math.max(p.era, 3);
    if (key === 'weapons1' || key === 'weapons2') p.upg.weapons++;
    if (key === 'armor1' || key === 'armor2') p.upg.armor++;
    if (key === 'weapons3') p.upg.weapons++;
    if (key === 'armor3') p.upg.armor++;
    for (const e of this.ents.values()) { if (e.owner !== p.id) continue; if (e.kind === 'u') this.unitBonuses(p, e); else if (e.kind === 'b' && key === 'masonry') this.buildingBonuses(p, e); }
    this.notify(p.id, r.name + ': ¡completado!', { lvl: 'ok', snd: 'research' });
    if (key === 'era2' || key === 'era3') {
      for (const o of this.players) if (o.id !== p.id) this.notify(o.id, p.name + ' ha avanzado a la ' + (key === 'era2' ? 'Era II' : 'Era III'), { lvl: 'info' });
    }
  }

  updateBridge(br) {
    if (!br.built) {
      if (br.builders > 0) {
        const rate = (this.mode.buildMult * (1 + 0.55 * (br.builders - 1))) / br.time;
        const dp = Math.min(1 - br.progress, rate * DT);
        br.progress += dp;
        br.hp = Math.min(br.maxHp, br.hp + br.maxHp * 0.9 * dp);
        if (br.progress >= 1) {
          br.built = true;
          for (const j of br.tiles) this.grid.base[j] = T.BRIDGE;
          this.grid.baseVer++;
          this.gridDirty = true;
          this.notify(br.owner, 'Puente terminado', { lvl: 'ok', x: br.x, z: br.z, snd: 'built' });
        }
      }
    } else if (br.builders > 0 && br.hp < br.maxHp) {
      br.hp = Math.min(br.maxHp, br.hp + (br.maxHp / br.time) * 0.6 * DT);
    }
    br.builders = 0;
  }

  recalcPop() {
    for (const p of this.players) p.popCap = 0;
    for (const e of this.ents.values()) {
      if (e.kind === 'b' && e.built && e.def.pop) { const p = this.P.get(e.owner); if (p) p.popCap += e.def.pop; }
    }
    for (const p of this.players) p.popCap = Math.min(this.popLimit, p.popCap);
  }

  // ------------------------------------------------------------------
  //  FAROS
  // ------------------------------------------------------------------
  updateFaros() {
    const R = FARO.radius;
    const owned = {};
    for (const f of this.ents.values()) {
      if (f.kind !== 'f') continue;
      const cnt = new Map();
      this.query(f.x, f.z, R, (e) => {
        if (e.kind !== 'u' || e.hp <= 0) return;
        if (Math.hypot(e.x - f.x, e.z - f.z) > R) return;
        if (e.neutral) return;
        cnt.set(e.team, (cnt.get(e.team) || 0) + (e.def.worker ? 0.5 : 1));
      });
      f.contested = cnt.size > 1;
      if (cnt.size === 1) {
        const [team, n] = [...cnt][0];
        const rate = FARO.capRate * Math.min(3, 1 + (n - 1) * 0.2) * DT;
        if (f.ownerTeam === team) f.prog = Math.min(100, f.prog + rate);
        else if (f.ownerTeam !== -1) {
          f.prog -= rate;
          if (f.prog <= 0) {
            const old = f.ownerTeam;
            f.ownerTeam = -1; f.prog = 0; f.capTeam = team;
            for (const p of this.players) if (p.team === old) this.notify(p.id, '¡Has perdido un Faro!', { lvl: 'warn', x: f.x, z: f.z, snd: 'faro' });
          }
        } else {
          if (f.capTeam !== team) { f.prog -= rate; if (f.prog <= 0) { f.prog = 0; f.capTeam = team; } }
          else {
            f.prog += rate;
            if (f.prog >= 100) {
              f.prog = 100; f.ownerTeam = team;
              for (const p of this.players) {
                if (p.team === team) this.notify(p.id, '¡Faro capturado!', { lvl: 'ok', x: f.x, z: f.z, snd: 'faro' });
                else this.notify(p.id, 'Un enemigo ha capturado un Faro', { lvl: 'warn', x: f.x, z: f.z, snd: 'faro' });
              }
            }
          }
        }
      } else if (cnt.size === 0 && f.ownerTeam === -1 && f.prog > 0) {
        f.prog = Math.max(0, f.prog - 2 * DT);
        if (f.prog === 0) f.capTeam = -1;
      }
      if (f.ownerTeam >= 0) owned[f.ownerTeam] = (owned[f.ownerTeam] || 0) + 1;
    }
    // ingresos y gloria
    for (const t in owned) {
      const n = owned[t];
      const mem = this.players.filter((p) => String(p.team) === t && !p.eliminated);
      for (const p of mem) p.gloria += (n * FARO.gloriaPerSec * DT) / mem.length;
      for (const p of this.players) if (String(p.team) === t && !p.eliminated) p.res.e += n * FARO.eterPerSec * DT;
    }
    // victoria por faros
    let leader = -1;
    for (const t in owned) if (owned[t] >= this.faroNeed) leader = +t;
    const fh = this.faroHold;
    if (leader >= 0 && this.opts.faros) {
      if (fh.team !== leader) {
        fh.team = leader; fh.t = 0;
        for (const p of this.players) {
          if (p.team === leader) this.notify(p.id, '¡Dominas la mayoría de los Faros! Mantenlos ' + Math.round(this.mode.faroHold / 60 * 10) / 10 + ' min para ganar', { lvl: 'ok', snd: 'faro', big: true });
          else this.notify(p.id, '¡' + this.teamName(leader) + ' domina los Faros! Quítaselos o perderás', { lvl: 'warn', snd: 'alarm', big: true });
        }
      }
      fh.t += DT;
      if (fh.t >= this.mode.faroHold) this.endGame([leader], 'faros');
    } else if (fh.team >= 0) {
      fh.t -= DT * 2;
      if (fh.t <= 0) { fh.t = 0; fh.team = -1; }
    }
  }

  teamName(team) {
    const ps = this.players.filter((p) => p.team === team);
    if (ps.length === 1) return ps[0].name;
    return 'El equipo ' + (team + 1);
  }

  // ------------------------------------------------------------------
  //  VISIÓN
  // ------------------------------------------------------------------
  computeVision() {
    const S = this.S;
    for (const t in this.vis) this.vis[t].fill(0);
    const mark = (v, x, z, r) => {
      r = Math.min(16, Math.round(r));
      const off = VIS_OFF[r];
      const cx = Math.floor(x), cz = Math.floor(z);
      for (let i = 0; i < off.length; i += 2) {
        const tx = cx + off[i], tz = cz + off[i + 1];
        if (tx >= 0 && tz >= 0 && tx < S && tz < S) v[tz * S + tx] = 1;
      }
    };
    for (const e of this.ents.values()) {
      if (e.neutral) continue;
      if (e.kind === 'u') mark(this.vis[e.team], e.x, e.z, e.def.vision + (e.scout || 0));
      else if (e.kind === 'b') mark(this.vis[e.team], e.x, e.z, e.built ? e.def.vision + e.size / 2 : 4);
      else if (e.kind === 'f' && e.ownerTeam >= 0 && this.vis[e.ownerTeam]) mark(this.vis[e.ownerTeam], e.x, e.z, FARO.vision);
      else if (e.kind === 'br') mark(this.vis[e.team], e.x, e.z, 3);
    }
    for (const r of this.reveals) if (this.vis[r.team]) mark(this.vis[r.team], r.x, r.z, r.r);
  }

  // ------------------------------------------------------------------
  //  ELIMINACIÓN / VICTORIA
  // ------------------------------------------------------------------
  checkElimination() {
    for (const p of this.players) {
      if (p.eliminated) continue;
      let cores = 0, anything = 0;
      for (const e of this.ents.values()) {
        if (e.owner !== p.id) continue;
        anything++;
        if (e.kind === 'b' && e.type === 'core') cores++;
      }
      if (!anything) { this.eliminate(p, 'ha sido aniquilado'); continue; }
      if (cores === 0) {
        if (p.breath < 0) {
          p.breath = this.mode.graceSec;
          this.notify(p.id, '¡Has perdido todos tus Núcleos! Construye uno nuevo en ' + p.breath + ' s o serás eliminado', { lvl: 'warn', big: true, snd: 'alarm' });
        } else {
          p.breath -= 1;
          if (p.breath <= 0) this.eliminate(p, 'ha perdido todos sus Núcleos');
        }
      } else p.breath = -1;
    }
  }

  eliminate(p, why) {
    if (p.eliminated) return;
    p.eliminated = true;
    for (const e of [...this.ents.values()]) if (e.owner === p.id) this.kill(e, null, 4);
    this.notifyAll(p.name + ' ' + why, { lvl: 'info', big: true, snd: 'elim' });
  }

  checkVictory() {
    if (this.over) return;
    const alive = new Set(this.players.filter((p) => !p.eliminated).map((p) => p.team));
    if (this.teams.length > 1 && alive.size <= 1) { this.endGame([...alive], 'conquista'); return; }
    if (this.teams.length <= 1 && alive.size === 0) { this.endGame([], 'conquista'); return; }
    const dur = this.mode.duration;
    if (dur && this.time >= dur) {
      let best = -1, bv = -1;
      const tg = this.teamGloria();
      for (const t of alive) if ((tg[t] || 0) > bv) { bv = tg[t] || 0; best = t; }
      this.endGame(best >= 0 ? [best] : [], 'tiempo');
    } else if (dur && Math.abs(this.time - (dur - 300)) < DT / 2) {
      this.notifyAll('Quedan 5 minutos. Al acabar el tiempo gana quien tenga más Gloria', { lvl: 'warn', big: true });
    }
  }

  endGame(winTeams, reason) {
    if (this.over) return;
    this.over = true;
    this.winners = { teams: winTeams, reason };
  }

  summary() {
    return {
      winners: this.winners,
      time: this.time,
      gloria: this.teamGloria(),
      players: this.players.map((p) => ({ id: p.id, name: p.name, team: p.team, faction: p.faction, color: p.color, eliminated: p.eliminated, stats: p.stats, bot: !!p.bot, gloria: Math.floor(p.gloria), account: p.account })),
    };
  }

  // ------------------------------------------------------------------
  //  SERIALIZACIÓN
  // ------------------------------------------------------------------
  initFor(pid) {
    return {
      seed: this.seed, mode: this.modeKey, you: pid, n: this.players.length,
      players: this.players.map((p) => ({ id: p.id, name: p.name, faction: p.faction, team: p.team, color: p.color, bot: !!p.bot, slot: p.slot })),
      faroNeed: this.faroNeed, popLimit: this.popLimit, opts: this.opts,
    };
  }

  serializeAll() {
    const r1 = (v) => Math.round(v * 10) / 10;
    const out = new Map();
    for (const e of this.ents.values()) {
      let s;
      switch (e.kind) {
        case 'u': s = ['u', e.id, e.type, e.owner, r1(e.x), r1(e.z), Math.ceil(e.hp), Math.round(e.facing * 20) / 20, e.state, e.carry ? (e.carry.type === 'eter' ? 1 : 2) : 0, e.m.mask | (e.stun > 0 ? 8 : 0), e.lvl, e.maxHp]; break;
        case 'b': s = ['b', e.id, e.type, e.owner, r1(e.x), r1(e.z), Math.ceil(e.hp), Math.floor(e.progress * 100), e.maxHp]; break;
        case 'r': s = ['r', e.id, e.rtype, r1(e.x), r1(e.z), e.amount, e.rich ? 1 : 0, e.size]; break;
        case 'f': s = ['f', e.id, e.x, e.z, e.ownerTeam, Math.floor(e.prog), e.capTeam, e.contested ? 1 : 0]; break;
        case 'br': s = ['br', e.id, e.owner, e.x1, e.z1, e.x2, e.z2, Math.ceil(e.hp), Math.floor(e.progress * 100), e.maxHp]; break;
      }
      out.set(e.id, { e, s, str: JSON.stringify(s) });
    }
    return out;
  }

  snapshotFor(pid, cache, all) {
    const p = this.P.get(pid);
    const team = p ? p.team : null;
    const spectator = !p || p.eliminated;
    const ents = [];
    const seen = new Set();
    for (const [id, rec] of all) {
      const e = rec.e;
      let visible;
      if (spectator) visible = true;
      else if (e.kind === 'r' || e.kind === 'f' || e.kind === 'br') visible = true;
      else visible = e.team === team || this.canSee(team, e);
      if (!visible) continue;
      seen.add(id);
      let str = rec.str;
      let s = rec.s;
      if (e.kind === 'u' && e.owner === pid && e.def.abilities) {
        s = s.concat([e.def.abilities.map((k) => Math.max(0, Math.ceil(e.acd[k] || 0)))]);
        str = JSON.stringify(s);
      }
      if (e.kind === 'b' && (e.owner === pid)) {
        const extra = [e.queue.map((q) => [q.key, Math.floor((q.t / q.total) * 100)]), e.rally ? [Math.round(e.rally.x * 10) / 10, Math.round(e.rally.z * 10) / 10] : 0];
        s = s.concat(extra);
        str = JSON.stringify(s);
      }
      if (cache.get(id) !== str) { cache.set(id, str); ents.push(s); }
    }
    const gone = [];
    for (const id of cache.keys()) {
      if (!seen.has(id)) {
        cache.delete(id);
        gone.push([id, this.ents.has(id) ? 0 : 1]);
      }
    }
    const fx = [];
    for (const f of this.fx) {
      if (spectator) { fx.push(f); continue; }
      const x = f[0] === 'die' ? f[3] : f[3], z = f[4];
      const x2 = f[0] === 'die' ? x : f[5], z2 = f[0] === 'die' ? z : f[6];
      if (this.visAt(team, x, z) || this.visAt(team, x2, z2)) fx.push(f);
    }
    const snap = {
      t: 's', tick: this.tick, time: Math.round(this.time * 10) / 10,
      ents, gone, fx,
      er: this.errants.map((e) => [Math.round(e.ox * 100) / 100, Math.round(e.oz * 100) / 100]),
      dr: [this.drift.phase === 'docked' ? 0 : 1, Math.round(this.drift.left * 10) / 10],
      gl: this.teamGloria(),
      fh: [this.faroHold.team, Math.round(this.faroHold.t)],
      ev: this.takeEvents(pid),
    };
    if (p) {
      snap.me = [Math.floor(p.res.e), Math.floor(p.res.m), p.pop, p.popCap, p.era, p.upg.weapons, p.upg.armor, [...p.done], p.eliminated ? 1 : 0, p.breath, Math.floor(p.heroXp)];
    }
    if (cache.rampVer !== this.rampVer) { cache.rampVer = this.rampVer; snap.ramps = this.ramps; }
    if (cache.teamVer !== this.teamVer) { cache.teamVer = this.teamVer; snap.tm = this.players.map((q) => [q.id, q.team]); }
    if (!cache.elimSent) cache.elimSent = '';
    const el = this.players.filter((q) => q.eliminated).map((q) => q.id).join(',');
    if (cache.elimSent !== el) { cache.elimSent = el; snap.elim = this.players.filter((q) => q.eliminated).map((q) => q.id); }
    return snap;
  }

  visAt(team, x, z) {
    const S = this.S, tx = Math.floor(x), tz = Math.floor(z);
    if (tx < 0 || tz < 0 || tx >= S || tz >= S) return false;
    return this.vis[team][tz * S + tx] === 1;
  }

  clearFx() { this.fx.length = 0; }
}
