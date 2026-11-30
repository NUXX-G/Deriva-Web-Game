// =====================================================================
//  IA de bots
// =====================================================================
import { UNITS, RESEARCH, T, ABILITIES, COUNTER, buildingDef, canAfford, trainList, FACTION_BUILDINGS } from '../../shared/defs.js';
import { checkBridge } from '../../shared/geom.js';

const DIFF = {
  facil: { workers: 13, every: 3, wave0: 10, waveGrow: 2, maxEra: 2, apm: 0.5 },
  normal: { workers: 20, every: 2, wave0: 8, waveGrow: 3, maxEra: 3, apm: 1 },
  dificil: { workers: 26, every: 1, wave0: 7, waveGrow: 4, maxEra: 3, apm: 1 },
};

export class Bot {
  constructor(game, p) {
    this.g = game;
    this.p = p;
    this.d = DIFF[p.bot?.difficulty] || DIFF.normal;
    this.n = 0;
    this.waveSize = this.d.wave0;
    this.lastAttack = 0;
    this.bridgesDone = new Set();
    this.state = 'build';
    this.target = null;
  }

  think() {
    const g = this.g, p = this.p;
    if (p.eliminated || g.over) return;
    this.n++;
    if (this.n % this.d.every !== 0) return;

    const mine = { units: [], workers: [], army: [], b: {}, sites: [], all: [] };
    for (const e of g.ents.values()) {
      if (e.owner !== p.id) continue;
      if (e.kind === 'u') { mine.units.push(e); (e.def.worker ? mine.workers : mine.army).push(e); }
      else if (e.kind === 'b') {
        (mine.b[e.type] ||= []).push(e);
        if (!e.built) mine.sites.push(e);
      }
    }
    this.mine = mine;
    const cores = (mine.b.core || []).filter((b) => b.built);
    if (!cores.length) {
      // intentar reconstruir núcleo
      if (mine.workers.length && !(mine.b.core || []).length) this.tryBuild('core', mine.workers[0].x, mine.workers[0].z);
      return;
    }
    this.home = cores[0];
    this.economy(mine, cores);
    this.construction(mine);
    this.production(mine);
    this.hero(mine, cores);
    this.military(mine);
    this.abilities(mine);
  }

  hero(mine, cores) {
    const g = this.g, p = this.p;
    if (this.n % 6 !== 0 || mine.workers.length < 10 || !this.builtCount('barracks')) return;
    const key = Object.keys(UNITS).find((k) => UNITS[k].hero && UNITS[k].faction === p.faction);
    if (!key || g.hasHero(p)) return;
    const d = UNITS[key];
    if (canAfford(p.res, { e: d.cost.e + 50, m: d.cost.m }) && p.pop + d.pop <= p.popCap) this.cmd({ k: 'train', bids: cores.map((c) => c.id), u: key });
  }

  abilities(mine) {
    const g = this.g;
    if (this.d === DIFF.facil && this.n % 3) return;
    for (const u of mine.army) {
      const abs = u.def.abilities;
      if (!abs || u.stun > 0) continue;
      const o = u.orders[0];
      const t = o && o.type === 'attack' ? g.ents.get(o.target) : null;
      if (!t || t.hp <= 0) continue;
      const d = Math.hypot(t.x - u.x, t.z - u.z);
      if (d > 10) continue;
      for (const k of abs) {
        if (u.acd[k] > 0) continue;
        const A = ABILITIES[k];
        if (A.target === 'self') {
          if (k === 'bloom' || k === 'light') { if (u.hp > u.maxHp * 0.7 && k === 'bloom') continue; }
          if ((k === 'siege' || k === 'root') && d > (u.def.attack?.range || 1) + 3) continue;
          this.cmd({ k: 'ability', ids: [u.id], a: k });
        } else if (A.target === 'point') {
          if (k === 'eye') continue;
          this.cmd({ k: 'ability', ids: [u.id], a: k, x: t.x, z: t.z });
        } else {
          this.cmd({ k: 'ability', ids: [u.id], a: k, target: t.id });
        }
        break;
      }
    }
  }

  neutralNear(x, z, r) {
    for (const e of this.g.ents.values()) if (e.neutral && Math.hypot(e.x - x, e.z - z) < r) return e;
    return null;
  }

  cmd(c) { this.g.command(this.p.id, c); }

  // ---------------- economía ----------------
  economy(mine, cores) {
    const g = this.g, p = this.p;
    const wTarget = Math.min(this.d.workers + (mine.b.depot?.length || 0) * 4, 40);
    if (mine.workers.length < wTarget) {
      for (const c of cores) {
        if (c.queue.length < 2 && p.res.e >= 60 && p.pop < p.popCap) {
          this.cmd({ k: 'train', bids: [c.id], u: g.workerKey(p.faction) });
          break;
        }
      }
    }
    let eterW = 0, minW = 0;
    for (const w of mine.workers) {
      const o = w.orders[0];
      if (o?.type === 'gather') { if (o.rtype === 'eter') eterW++; else minW++; }
    }
    // reequilibrar: ~40% al mineral
    const wantMin = Math.max(2, Math.round((eterW + minW) * 0.4));
    if (minW < wantMin - 1 && this.n % 4 === 0) {
      const r = this.nearestResFromDrops('mineral');
      if (r) {
        const ws = mine.workers.filter((w) => w.orders[0]?.type === 'gather' && w.orders[0].rtype === 'eter' && !w.carry).slice(0, wantMin - minW);
        if (ws.length) { this.cmd({ k: 'gather', ids: ws.map((w) => w.id), target: r.id }); minW += ws.length; eterW -= ws.length; }
      }
    }
    for (const w of mine.workers) {
      if (w.orders.length) continue;
      const wantMineral = minW < Math.max(2, Math.round((eterW + minW) * 0.35));
      const type = wantMineral ? 'mineral' : 'eter';
      const r = this.nearestResFromDrops(type) || this.nearestResFromDrops(type === 'eter' ? 'mineral' : 'eter');
      if (r) {
        this.cmd({ k: 'gather', ids: [w.id], target: r.id });
        if (type === 'mineral') minW++; else eterW++;
      }
    }
  }

  nearestResFromDrops(type) {
    const g = this.g;
    const drops = [];
    for (const e of g.ents.values()) if (e.kind === 'b' && e.owner === this.p.id && e.built && e.def.dropoff) drops.push(e);
    let best = null, bd = 22;
    for (const e of g.ents.values()) {
      if (e.kind !== 'r' || e.rtype !== type || e.onErrant >= 0) continue;
      if (this.neutralNear(e.x, e.z, 8)) continue;
      for (const d of drops) {
        const dd = Math.hypot(e.x - d.x, e.z - d.z);
        if (dd < bd) { bd = dd; best = e; }
      }
    }
    return best;
  }

  // ---------------- construcción ----------------
  count(type) { return (this.mine.b[type] || []).length; }
  builtCount(type) { return (this.mine.b[type] || []).filter((b) => b.built).length; }

  construction(mine) {
    const g = this.g, p = this.p;
    if (mine.sites.length >= 2) { this.helpSites(mine); return; }
    const W = mine.workers.length;
    const army = mine.army.length;
    const fac = p.faction;
    const want = [];
    const housing = mine.sites.some((s) => s.type === 'house' || s.type === 'core');
    if (!housing && p.popCap < g.mode.popCap && p.pop + 5 + Math.floor(p.popCap / 12) >= p.popCap) want.push('house');
    if (W >= 8 && this.count('barracks') < 1) want.push('barracks');
    if (fac === 'alados' && W >= 11 && this.count('airfield') < 1 && this.builtCount('barracks')) want.push('airfield');
    if (W >= 13 && this.count('arsenal') < 1 && this.builtCount('barracks')) want.push('arsenal');
    if (W >= 16 && this.count('barracks') < 2) want.push('barracks');
    if (this.d === DIFF.dificil && W >= 12 && this.count('tower') < 2) want.push('tower');
    if (p.era >= 2) {
      if (fac !== 'alados' && this.count('workshop') < 1) want.push('workshop');
      if (this.count('airfield') < (fac === 'alados' ? 2 : 1) && g.time > 600) want.push('airfield');
    }
    if (W >= 18 && this.count('depot') < 1 && g.time > 420) want.push('depot');
    // si sobran recursos, más edificios de producción
    const prod = this.count('barracks') + this.count('workshop') + this.count('airfield');
    if (p.res.e > 500 && p.res.m > 350 && prod < 6 && !mine.sites.length) {
      const opts = ['barracks'];
      if (p.era >= 2 || fac === 'alados') opts.push('airfield');
      if (p.era >= 2 && fac !== 'alados') opts.push('workshop');
      want.push(opts[(Math.random() * opts.length) | 0]);
    }
    // investigación
    this.research(mine);
    for (const k of want) {
      if (!FACTION_BUILDINGS[fac].includes(k)) continue;
      const def = buildingDef(fac, k);
      if (!canAfford(p.res, def.cost)) break;
      let nx = this.home.x, nz = this.home.z;
      if (k === 'depot') {
        const spot = this.expansionSpot();
        if (spot) { nx = spot.x; nz = spot.z; }
      }
      if (this.tryBuild(k, nx, nz)) break;
    }
    this.helpSites(mine);
    this.bridges(mine);
  }

  helpSites(mine) {
    for (const s of mine.sites) {
      let builders = 0;
      for (const w of mine.workers) if (w.orders[0]?.type === 'build' && w.orders[0].target === s.id) builders++;
      if (builders === 0) {
        const w = this.closestWorker(s.x, s.z);
        if (w) this.cmd({ k: 'assist', ids: [w.id], target: s.id });
      }
    }
  }

  closestWorker(x, z, avoid) {
    let best = null, bd = Infinity;
    for (const w of this.mine.workers) {
      const o = w.orders[0];
      if (o && o.type === 'build') continue;
      if (w.carry) continue;
      const d = Math.hypot(w.x - x, w.z - z);
      if (d < bd) { bd = d; best = w; }
    }
    if (!best) best = this.mine.workers.find((w) => w.orders[0]?.type !== 'build');
    return best;
  }

  expansionSpot() {
    const g = this.g;
    let best = null, bd = Infinity;
    for (const e of g.ents.values()) {
      if (e.kind !== 'r' || e.onErrant >= 0) continue;
      const d = Math.hypot(e.x - this.home.x, e.z - this.home.z);
      if (d < 16 || d > 45) continue;
      if (this.neutralNear(e.x, e.z, 9)) continue;
      let near = false;
      for (const b of g.ents.values()) if (b.kind === 'b' && b.def.dropoff && Math.hypot(b.x - e.x, b.z - e.z) < 10) { near = true; break; }
      if (near) continue;
      if (!g.grid.walkableAt(e.x + 1.5, e.z) && !g.grid.walkableAt(e.x - 1.5, e.z)) continue;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  tryBuild(type, nx, nz) {
    const g = this.g, p = this.p;
    const def = buildingDef(p.faction, type);
    const spot = this.findSpot(def.size, nx, nz);
    if (!spot) return false;
    const w = this.closestWorker(spot.x, spot.z);
    if (!w) return false;
    this.cmd({ k: 'build', ids: [w.id], b: type, x: spot.x, z: spot.z });
    return true;
  }

  findSpot(size, nx, nz) {
    const g = this.g, S = g.S, grid = g.grid;
    const cx = Math.floor(nx), cz = Math.floor(nz);
    const homeErr = grid.errIdx[cz * S + cx];
    for (let r = 4; r < 22; r++) {
      const cands = [];
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        cands.push([cx + dx - Math.floor(size / 2), cz + dz - Math.floor(size / 2)]);
      }
      for (let i = cands.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [cands[i], cands[j]] = [cands[j], cands[i]]; }
      for (const [tx, tz] of cands) {
        let ok = true;
        for (let z = tz - 1; z <= tz + size && ok; z++) for (let x = tx - 1; x <= tx + size; x++) {
          if (x < 1 || z < 1 || x >= S - 1 || z >= S - 1) { ok = false; break; }
          const j = z * S + x;
          if (grid.terr[j] !== T.LAND || grid.occ[j] || grid.errIdx[j] !== homeErr) { ok = false; break; }
        }
        if (!ok) continue;
        // no pegado a recursos
        let nearRes = false;
        for (const e of g.ents.values()) {
          if (e.kind === 'r' && Math.abs(e.x - (tx + size / 2)) < size / 2 + 2.5 && Math.abs(e.z - (tz + size / 2)) < size / 2 + 2.5) { nearRes = true; break; }
        }
        if (nearRes) continue;
        // dejar el camino entre núcleo y recursos libre: evitar zona detrás del núcleo
        return { x: tx, z: tz };
      }
    }
    return null;
  }

  research(mine) {
    const p = this.p, g = this.g;
    const cores = (mine.b.core || []).filter((b) => b.built);
    const army = mine.army.length;
    const busy = (b) => b.queue.length > 0;
    if (p.era === 1 && this.d.maxEra >= 2 && mine.workers.length >= 14 && army >= 4 && !p.done.has('era2')) {
      const c = cores.find((c) => !c.queue.some((q) => q.kind === 'r'));
      if (c && canAfford(p.res, RESEARCH.era2.cost) && !g.isResearching(p, 'era2')) this.cmd({ k: 'research', bid: c.id, r: 'era2' });
    }
    if (p.era === 2 && this.d.maxEra >= 3 && g.time > 900 && army >= 12 && !p.done.has('era3')) {
      const c = cores.find((c) => !c.queue.some((q) => q.kind === 'r'));
      if (c && canAfford(p.res, RESEARCH.era3.cost) && !g.isResearching(p, 'era3')) this.cmd({ k: 'research', bid: c.id, r: 'era3' });
    }
    const ars = (mine.b.arsenal || []).find((b) => b.built && !busy(b));
    if (ars && army >= 6) {
      const special = { forja: 'f_rivets', espesura: 'e_sap', alados: 'a_winds' }[p.faction];
      for (const r of ['weapons1', 'armor1', 'march', 'weapons2', special, 'armor2', 'weapons3', 'armor3']) {
        const R = RESEARCH[r];
        if (p.done.has(r) || g.isResearching(p, r)) continue;
        if (R.era > p.era) continue;
        if (R.needs && !p.done.has(R.needs)) continue;
        if (canAfford(p.res, { e: R.cost.e + 100, m: R.cost.m + 50 })) { this.cmd({ k: 'research', bid: ars.id, r }); }
        break;
      }
    }
    // mejoras económicas y de exploración en el Núcleo
    const core = cores.find((c) => !c.queue.length);
    if (core && mine.workers.length >= 10) {
      for (const r of ['gather1', 'scouting', 'gather2', 'masonry']) {
        const R = RESEARCH[r];
        if (p.done.has(r) || g.isResearching(p, r) || R.era > p.era || (R.needs && !p.done.has(R.needs))) continue;
        if (canAfford(p.res, { e: R.cost.e + 120, m: R.cost.m + 80 })) this.cmd({ k: 'research', bid: core.id, r });
        break;
      }
    }
  }

  // ---------------- puentes ----------------
  bridges(mine) {
    const g = this.g, p = this.p;
    if (g.time < 240 || p.res.m < 120 || mine.workers.length < 10) return;
    if (p.faction === 'alados') return;
    if (this.n % 10 !== 0) return;
    const hints = g.map.bridgeHints;
    const S = g.S, base = g.grid.base;
    // puentes cercanos a mi base
    const sorted = hints.map((h, i) => ({ h, i, d: Math.min(Math.hypot(h.from[0] - this.home.x, h.from[1] - this.home.z), Math.hypot(h.to[0] - this.home.x, h.to[1] - this.home.z)) }))
      .filter((o) => !this.bridgesDone.has(o.i)).sort((a, b) => a.d - b.d);
    const o = sorted[0];
    if (!o || o.d > 60) return;
    const [ax, az] = o.h.from, [bx, bz] = o.h.to;
    const edge = (x1, z1, x2, z2) => {
      const L = Math.hypot(x2 - x1, z2 - z1);
      let last = null;
      for (let s = 0; s < L; s += 0.5) {
        const x = Math.floor(x1 + ((x2 - x1) * s) / L), z = Math.floor(z1 + ((z2 - z1) * s) / L);
        if (base[z * S + x] === T.LAND) last = [x, z]; else if (last) break;
      }
      return last;
    };
    const A = edge(ax, az, bx, bz), B = edge(bx, bz, ax, az);
    this.bridgesDone.add(o.i);
    if (!A || !B) return;
    const chk = checkBridge(g.map, base, A[0] + 0.5, A[1] + 0.5, B[0] + 0.5, B[1] + 0.5, (j) => g.bridgeTileSet.has(j));
    if (!chk.ok) return;
    const w = this.closestWorker(A[0], A[1]);
    if (w) this.cmd({ k: 'bridge', ids: [w.id], x1: A[0] + 0.5, z1: A[1] + 0.5, x2: B[0] + 0.5, z2: B[1] + 0.5 });
  }

  // ---------------- producción militar ----------------
  production(mine) {
    const p = this.p, g = this.g;
    if (mine.workers.length < 7) return;
    for (const type of ['barracks', 'workshop', 'airfield']) {
      for (const b of mine.b[type] || []) {
        if (!b.built || b.queue.length >= 2) continue;
        const opts = trainList(p.faction, type).filter((k) => UNITS[k].era <= p.era);
        if (!opts.length) continue;
        // elegir la unidad que mejor contrarresta lo que ha visto del enemigo
        const comp = this.enemyComp();
        let pick = opts[0], bestS = -Infinity;
        for (const k of opts) {
          const u = UNITS[k];
          if (!u.attack) { if (Math.random() < 0.15) { pick = k; bestS = 99; } continue; }
          let s = u.era * 0.6 + Math.random() * 0.8;
          for (const arm in comp) {
            if (arm === 'aerea' && !u.attack.air) { s -= comp[arm] * 1.2; continue; }
            s += comp[arm] * (COUNTER[u.atkType]?.[arm] ?? 1);
          }
          if (s > bestS) { bestS = s; pick = k; }
        }
        const def = UNITS[pick];
        const reserve = mine.workers.length < this.d.workers ? 60 : 0;
        if (p.res.e - reserve >= def.cost.e && p.res.m >= def.cost.m && p.pop + def.pop <= p.popCap) {
          this.cmd({ k: 'train', bids: [b.id], u: pick });
          if (!b.rally) this.cmd({ k: 'rally', bids: [b.id], x: this.rallyX(), z: this.rallyZ() });
        }
      }
    }
  }

  // composición (proporción por tipo de armadura) de los enemigos vistos
  enemyComp() {
    const g = this.g, p = this.p;
    if (this.compT && g.time - this.compT < 15) return this.comp;
    const c = { ligera: 0, pesada: 0, aerea: 0, estructura: 0.5 };
    let n = 0;
    for (const e of g.ents.values()) {
      if (e.kind !== 'u' || e.team === p.team || e.neutral || e.def.worker) continue;
      if (!g.canSee(p.team, e)) continue;
      c[e.def.armorType === 'heroe' ? 'pesada' : e.def.armorType] += e.def.pop;
      n += e.def.pop;
    }
    if (n) for (const k in c) c[k] = (c[k] / n) * 3; else { c.ligera = 1.2; c.pesada = 1; c.aerea = 0.4; }
    this.comp = c; this.compT = g.time;
    return c;
  }

  rallyX() { const m = this.g.map; return this.home.x + (m.cx - this.home.x) * 0.18; }
  rallyZ() { const m = this.g.map; return this.home.z + (m.cz - this.home.z) * 0.18; }

  // ---------------- ejército ----------------
  military(mine) {
    const g = this.g, p = this.p;
    let army = mine.army;
    if (!army.length) { this.scout(mine); return; }
    this.micro(army);
    this.scout(mine);
    // escuadrón de acoso: unidades rápidas que van a por los obreros enemigos
    army = this.harass(army);
    // defensa de cualquier edificio propio (no solo del Núcleo)
    let threat = null;
    if (this.n % 2 === 0) {
      const blds = Object.values(mine.b).flat().filter((b) => b.type !== 'wall');
      for (const b of blds) {
        g.query(b.x, b.z, 14, (e) => {
          if (threat || e.kind !== 'u' || e.team === p.team || e.hp <= 0 || e.neutral) return;
          if (Math.abs(e.x - b.x) < 14 && Math.abs(e.z - b.z) < 14 && g.canSee(p.team, e)) threat = e;
        });
        if (threat) break;
      }
      this.threat = threat;
    } else threat = this.threat && g.ents.has(this.threat.id) ? this.threat : null;
    if (threat) {
      // solo responde la parte necesaria del ejército si el ataque es pequeño
      let enemy = 0;
      g.query(threat.x, threat.z, 10, (e) => { if (e.kind === 'u' && e.team !== p.team && !e.neutral) enemy += e.def.pop; });
      const near = [...army].sort((a, b) => Math.hypot(a.x - threat.x, a.z - threat.z) - Math.hypot(b.x - threat.x, b.z - threat.z));
      let sent = 0;
      const ids = [];
      for (const u of near) { if (sent > enemy * 1.6 + 4 && this.state === 'attack') break; ids.push(u.id); sent += u.def.pop; }
      const free = ids.filter((id) => g.ents.get(id)?.orders[0]?.type !== 'attack');
      if (free.length) this.cmd({ k: 'move', ids: free, x: threat.x, z: threat.z, am: true });
      if (this.state !== 'attack') { this.state = 'defend'; return; }
    }
    if (this.state === 'defend') { this.state = 'build'; }

    const armyPop = army.reduce((s, u) => s + u.def.pop, 0);
    if (this.state === 'build' && armyPop >= this.waveSize) {
      this.state = 'attack';
      this.target = this.pickTarget(army);
      this.lastAttack = g.time;
    }
    if (this.state === 'attack') {
      if (!this.target || (this.target.e && !g.ents.has(this.target.e.id)) || (this.target.faro && this.target.faro.ownerTeam === p.team && this.target.faro.prog >= 100)) {
        this.target = this.pickTarget(army);
      }
      if (!this.target) { this.state = 'build'; return; }
      if (armyPop < this.waveSize * 0.35) {
        // retirada
        this.cmd({ k: 'move', ids: army.map((u) => u.id), x: this.rallyX(), z: this.rallyZ() });
        this.state = 'build';
        this.waveSize += this.d.waveGrow;
        return;
      }
      if (this.n % 4 === 0) {
        const idle = army.filter((u) => !u.orders.length || u.orders[0].type === 'move' && !u.orders[0].am);
        if (idle.length) this.cmd({ k: 'move', ids: idle.map((u) => u.id), x: this.target.x, z: this.target.z, am: true });
      }
      if (g.time - this.lastAttack > 150) { this.state = 'build'; this.waveSize += this.d.waveGrow; }
    } else {
      // limpiar campamentos neutrales cercanos con un ejército mediano
      if (armyPop >= Math.max(6, this.waveSize * 0.6) && this.n % 8 === 0) {
        let best = null, bd = 55;
        for (const e of g.ents.values()) {
          if (!e.neutral || e.homeErr >= 0) continue;
          const d = Math.hypot(e.x - this.home.x, e.z - this.home.z);
          if (d < bd && this.reachable(this.rallyX(), this.rallyZ(), e.x, e.z, false)) { bd = d; best = e; }
        }
        if (best) {
          const idle = army.filter((u) => !u.orders.length || (u.orders[0].type === 'move' && !u.orders[0].am));
          if (idle.length >= 4) { this.cmd({ k: 'move', ids: idle.map((u) => u.id), x: best.x, z: best.z, am: true }); return; }
        }
      }
      // reunir ejército
      if (this.n % 8 === 0) {
        const far = army.filter((u) => !u.orders.length && Math.hypot(u.x - this.rallyX(), u.z - this.rallyZ()) > 10);
        if (far.length) this.cmd({ k: 'move', ids: far.map((u) => u.id), x: this.rallyX(), z: this.rallyZ() });
      }
    }
  }

  // micro: retirar heridos valiosos y concentrar fuego de los tiradores
  micro(army) {
    const g = this.g, p = this.p;
    if (this.d === DIFF.facil || this.n % 2) return;
    for (const u of army) {
      const o = u.orders[0];
      if (!o || o.type !== 'attack') continue;
      if ((u.def.hero || u.def.pop >= 3) && u.hp < u.maxHp * 0.25 && !u.retreating) {
        u.retreating = true;
        this.cmd({ k: 'move', ids: [u.id], x: this.home.x, z: this.home.z });
        setTimeoutLike(this, 15, () => { u.retreating = false; });
      }
    }
    // tiradores: elegir el enemigo más débil a su alcance
    const ranged = army.filter((u) => u.def.attack && u.def.attack.range >= 4 && u.orders[0]?.type === 'attack');
    for (const u of ranged) {
      let best = null, bs = Infinity;
      g.query(u.x, u.z, u.def.attack.range + 2, (e) => {
        if (e.kind !== 'u' || e.team === p.team || e.hp <= 0 || (e.air && !u.def.attack.air)) return;
        if (g.edgeDist(u, e) > u.def.attack.range + u.m.range) return;
        const s = e.hp / (COUNTER[u.def.atkType]?.[e.def.armorType] || 1);
        if (s < bs) { bs = s; best = e; }
      });
      if (best && u.orders[0].target !== best.id) u.orders[0].target = best.id;
    }
  }

  // explorar: un obrero (o unidad rápida) visita las bases enemigas al principio
  scout(mine) {
    const g = this.g;
    if (this.scouted || g.time < 75 || this.d === DIFF.facil) return;
    const sc = mine.army.find((u) => u.def.speed >= 3.5) || mine.workers[mine.workers.length - 1];
    if (!sc) return;
    this.scouted = true;
    const targets = g.map.bases.filter((b) => b.player >= 0 && Math.hypot(b.x - this.home.x, b.z - this.home.z) > 20)
      .sort((a, b) => Math.hypot(a.x - this.home.x, a.z - this.home.z) - Math.hypot(b.x - this.home.x, b.z - this.home.z)).slice(0, 2);
    targets.forEach((t, i) => this.cmd({ k: 'move', ids: [sc.id], x: t.x, z: t.z, q: i > 0 }));
  }

  // acoso: 3-4 unidades rápidas atacan obreros enemigos de vez en cuando
  harass(army) {
    const g = this.g, p = this.p;
    if (this.d === DIFF.facil || g.time < 300) return army;
    this.squad = (this.squad || []).filter((id) => g.ents.has(id));
    if (!this.squad.length && this.n % 40 === 0) {
      const fast = army.filter((u) => u.def.speed >= 3.6 && !u.def.hero).slice(0, 4);
      if (fast.length >= 3) {
        let best = null, bd = Infinity;
        for (const e of g.ents.values()) {
          if (e.kind !== 'u' || !e.def.worker || e.team === p.team || e.neutral) continue;
          const d = Math.hypot(e.x - this.home.x, e.z - this.home.z);
          if (d < bd) { bd = d; best = e; }
        }
        if (best && !this.reachable(fast[0].x, fast[0].z, best.x, best.z, fast.every((u) => u.air))) best = null;
        if (best) { this.squad = fast.map((u) => u.id); this.cmd({ k: 'move', ids: this.squad, x: best.x, z: best.z, am: true }); }
      }
    }
    const sq = new Set(this.squad);
    return army.filter((u) => !sq.has(u.id));
  }

  reachable(fromX, fromZ, toX, toZ, air) {
    if (air) return true;
    const g = this.g, S = g.S;
    const ti = g.grid.nearestWalkable(toX, toZ, 6);
    if (ti < 0) return false;
    const f = g.grid.getField('p' + ti, () => [ti]);
    const fi = g.grid.nearestWalkable(fromX, fromZ, 4);
    return fi >= 0 && f.dist[fi] < Infinity;
  }

  pickTarget(army) {
    const g = this.g, p = this.p;
    let cx = 0, cz = 0;
    for (const u of army) { cx += u.x; cz += u.z; }
    cx /= army.length; cz /= army.length;
    const allAir = army.every((u) => u.air);
    const cands = [];
    for (const e of g.ents.values()) {
      if (e.kind === 'f' && e.ownerTeam !== p.team) cands.push({ x: e.x, z: e.z, faro: e, w: 0.7 });
      else if (e.kind === 'b' && e.team !== p.team && (g.canSee(p.team, e) || e.type === 'core')) cands.push({ x: e.x, z: e.z, e, w: e.type === 'core' ? 0.9 : 1 });
    }
    cands.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) * a.w - Math.hypot(b.x - cx, b.z - cz) * b.w);
    for (const c of cands.slice(0, 3)) {
      if (this.reachable(cx, cz, c.x, c.z, allAir)) return c;
    }
    return null;
  }
}

// temporizador ligado al reloj de la partida (no al real)
function setTimeoutLike(bot, sec, fn) { bot.g.timed.push({ t: bot.g.time + sec, fn }); }
