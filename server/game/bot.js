// =====================================================================
//  IA de bots
//  Cada bot elige una estrategia al empezar (según su dificultad):
//   - rush: cuartel muy pronto, presión temprana constante
//   - eco:  expansión rápida (Almacén y segundo Núcleo) y gran ejército después
//   - tech: Era II cuanto antes y unidades avanzadas / aéreas
//  En combate: reúne el ejército antes de atacar, evalúa la pelea y se retira
//  si pierde, envía refuerzos al frente, acosa obreros y pelea por los Faros.
// =====================================================================
import { UNITS, RESEARCH, T, ABILITIES, COUNTER, MINOR_BUILDINGS, buildingDef, canAfford, trainList, FACTION_BUILDINGS } from '../../shared/defs.js';
import { checkBridge } from '../../shared/geom.js';

const DIFF = {
  facil: { key: 'facil', workers: 13, every: 3, wave0: 10, waveGrow: 2, maxEra: 2, apm: 0.5, strategies: ['standard'], expand: false, smart: false },
  normal: { key: 'normal', workers: 20, every: 2, wave0: 8, waveGrow: 3, maxEra: 3, apm: 1, strategies: ['standard'], expand: false, smart: false },
  dificil: { key: 'dificil', workers: 26, every: 1, wave0: 7, waveGrow: 4, maxEra: 3, apm: 1, strategies: ['rush', 'eco', 'tech'], expand: true, smart: true },
  experto: { key: 'experto', workers: 34, every: 1, wave0: 6, waveGrow: 5, maxEra: 3, apm: 2, strategies: ['rush', 'eco', 'eco', 'tech'], expand: true, smart: true, split: true },
};
const STRAT = {
  standard: { barracksAt: 8, wave0: 1, workerCap: 1, eraAt: 14, depotAt: 18, expandAt: 999 },
  rush: { barracksAt: 6, wave0: 0.75, workerCap: 0.7, eraAt: 18, depotAt: 20, expandAt: 30, barracks2At: 9 },
  eco: { barracksAt: 9, wave0: 1.5, workerCap: 1.2, eraAt: 15, depotAt: 12, expandAt: 20 },
  tech: { barracksAt: 8, wave0: 1.2, workerCap: 1, eraAt: 12, depotAt: 16, expandAt: 26 },
};

// "poder" de una unidad: vida × daño por segundo (aprox.)
function power(u) {
  const a = u.def.attack;
  const dps = a ? a.dmg / a.cd * (a.splash ? 1.4 : 1) : (u.def.heal ? 6 : 1);
  return Math.sqrt(Math.max(1, u.hp) * dps * 4);
}

export class Bot {
  constructor(game, p) {
    this.g = game;
    this.p = p;
    this.d = DIFF[p.bot?.difficulty] || DIFF.normal;
    const strats = this.d.strategies;
    this.strat = strats[(Math.random() * strats.length) | 0];
    // los Alados no tienen rush terrestre útil: preferir tech
    if (p.faction === 'alados' && this.strat === 'rush' && Math.random() < 0.5) this.strat = 'tech';
    this.S = STRAT[this.strat];
    this.n = 0;
    this.waveSize = Math.max(4, Math.round(this.d.wave0 * this.S.wave0));
    this.lastAttack = 0;
    this.bridgesDone = new Set();
    this.state = 'build';
    this.target = null;
    this.staging = null;
    this.waves = 0;
    this.lastAttacker = null;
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
        if (!e.built && !MINOR_BUILDINGS.has(e.type)) mine.sites.push(e);
      }
    }
    this.mine = mine;
    const cores = (mine.b.core || []).filter((b) => b.built);
    if (!cores.length) {
      // intentar reconstruir núcleo
      if (mine.workers.length && !(mine.b.core || []).length) this.tryBuild('core', mine.workers[0].x, mine.workers[0].z);
      if (mine.army.length) this.military(mine);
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
    const need = this.d.smart ? 8 : 10;
    if (this.n % 6 !== 0 || mine.workers.length < need || !this.builtCount('barracks')) return;
    const key = Object.keys(UNITS).find((k) => UNITS[k].hero && UNITS[k].faction === p.faction);
    if (!key || g.hasHero(p)) return;
    const d = UNITS[key];
    if (canAfford(p.res, { e: d.cost.e + 50, m: d.cost.m }) && p.pop + d.pop <= p.popCap) this.cmd({ k: 'train', bids: cores.map((c) => c.id), u: key });
  }

  abilities(mine) {
    const g = this.g;
    if (this.d === DIFF.facil && this.n % 3) return;
    // no apilar la misma habilidad de zona sobre el mismo punto (un humano tampoco puede)
    this.casts = (this.casts || []).filter((c) => g.time - c.t < 4);
    const recent = (k, x, z) => this.casts.some((c) => c.k === k && Math.hypot(c.x - x, c.z - z) < 4);
    let budget = this.d.key === 'experto' ? 3 : this.d.smart ? 2 : 1; // habilidades por "pensamiento"
    for (const u of mine.army) {
      if (budget <= 0) break;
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
          if (k === 'bloom' && u.hp > u.maxHp * 0.7) continue;
          if ((k === 'siege' || k === 'root') && d > (u.def.attack?.range || 1) + 3) continue;
          if (k === 'overdrive' && u.hp < u.maxHp * 0.3) continue;
          this.cmd({ k: 'ability', ids: [u.id], a: k });
        } else if (A.target === 'point') {
          if (k === 'eye') continue;
          // apuntar al centro del grupo enemigo más denso cerca del objetivo
          const c = this.d.smart ? this.clusterAt(t.x, t.z, 3.5) : t;
          if (recent(k, c.x, c.z)) continue;
          this.cmd({ k: 'ability', ids: [u.id], a: k, x: c.x, z: c.z });
          this.casts.push({ k, x: c.x, z: c.z, t: g.time });
        } else {
          if (recent(k, t.x, t.z)) continue;
          this.cmd({ k: 'ability', ids: [u.id], a: k, target: t.id });
          this.casts.push({ k, x: t.x, z: t.z, t: g.time });
        }
        budget--;
        break;
      }
    }
  }

  // centro de masas de enemigos alrededor de un punto
  clusterAt(x, z, r) {
    const g = this.g, p = this.p;
    let sx = 0, sz = 0, n = 0;
    g.query(x, z, r + 1, (e) => {
      if (e.kind !== 'u' || e.team === p.team || e.hp <= 0 || e.neutral) return;
      if (Math.hypot(e.x - x, e.z - z) > r) return;
      sx += e.x; sz += e.z; n++;
    });
    return n ? { x: sx / n, z: sz / n } : { x, z };
  }

  neutralNear(x, z, r) {
    for (const e of this.g.ents.values()) if (e.neutral && Math.hypot(e.x - x, e.z - z) < r) return e;
    return null;
  }

  cmd(c) { this.g.command(this.p.id, c); }

  // ---------------- economía ----------------
  economy(mine, cores) {
    const g = this.g, p = this.p;
    let wTarget = Math.round(this.d.workers * this.S.workerCap) + (mine.b.depot?.length || 0) * 4 + (cores.length - 1) * 8;
    // tras la primera oleada, el rush también hace economía
    if (this.strat === 'rush' && this.waves > 0) wTarget = Math.max(wTarget, this.d.workers);
    wTarget = Math.min(wTarget, this.d.key === 'experto' ? 55 : 40);
    // al principio, un mínimo de ejército antes que más obreros (si no, un rush te barre)
    const armyPop = mine.army.reduce((s, u) => s + u.def.pop, 0);
    const underDefended = this.d.smart && armyPop < this.minArmy() && mine.workers.length >= 12 && p.res.e < 140;
    if (mine.workers.length < wTarget && !underDefended) {
      const maxQ = this.d.smart ? 2 : 1;
      for (const c of cores) {
        if (c.queue.length < maxQ && p.res.e >= 50 && p.pop < p.popCap) {
          this.cmd({ k: 'train', bids: [c.id], u: g.workerKey(p.faction) });
          if (!this.d.smart) break;
        }
      }
    }
    let eterW = 0, minW = 0;
    for (const w of mine.workers) {
      const o = w.orders[0];
      if (o?.type === 'gather') { if (o.rtype === 'eter') eterW++; else minW++; }
    }
    // reequilibrar: las unidades gastan sobre todo Éter; el Mineral, edificios y mejoras
    let ratio = this.d.smart ? 0.3 : 0.4;
    if (p.res.e > p.res.m * 2 + 250) ratio += 0.15;
    else if (p.res.m > p.res.e * 2 + 250) ratio -= 0.12;
    if (p.res.m > 500 && p.res.e < 200) ratio = 0.15;
    const wantMin = Math.max(2, Math.round((eterW + minW) * ratio));
    if (minW < wantMin - 1 && this.n % 4 === 0) {
      const r = this.nearestResFromDrops('mineral');
      if (r) {
        const ws = mine.workers.filter((w) => w.orders[0]?.type === 'gather' && w.orders[0].rtype === 'eter' && !w.carry).slice(0, wantMin - minW);
        if (ws.length) { this.cmd({ k: 'gather', ids: ws.map((w) => w.id), target: r.id }); minW += ws.length; eterW -= ws.length; }
      }
    }
    for (const w of mine.workers) {
      if (w.orders.length) continue;
      const wantMineral = minW < Math.max(2, Math.round((eterW + minW) * ratio));
      const type = wantMineral ? 'mineral' : 'eter';
      const r = this.nearestResFromDrops(type) || this.nearestResFromDrops(type === 'eter' ? 'mineral' : 'eter') || this.anyRes(w);
      if (r) {
        this.cmd({ k: 'gather', ids: [w.id], target: r.id });
        if (type === 'mineral') minW++; else eterW++;
      }
    }
    // cambiar recursos sobrantes en el mercado
    if (this.d.smart && this.n % 4 === 0) {
      const core = cores[0];
      if (p.res.e > 600 && p.res.m < 150) this.cmd({ k: 'trade', bid: core.id, dir: 'e2m' });
      else if (p.res.m > 450 && p.res.e < 200) this.cmd({ k: 'trade', bid: core.id, dir: 'm2e' });
    }
  }

  // ejército mínimo según el minuto de partida (solo bots listos, primeros 10 min)
  minArmy() {
    const min = this.g.time / 60;
    if (min > 10) return 0;
    return Math.round(min * (this.strat === 'rush' ? 3 : 2.4));
  }

  // memoria del tamaño de los ejércitos enemigos (lo visto se recuerda un rato)
  updateSeen() {
    const g = this.g, p = this.p;
    if (this.seenT && g.time - this.seenT < 4) return;
    const dt = this.seenT ? g.time - this.seenT : 0;
    this.seenT = g.time;
    this.seen ||= new Map();
    const now = new Map();
    for (const e of g.ents.values()) {
      if (e.kind !== 'u' || e.team === p.team || e.neutral || e.def.worker || !g.canSee(p.team, e)) continue;
      now.set(e.owner, (now.get(e.owner) || 0) + e.def.pop);
    }
    for (const [o, v] of this.seen) this.seen.set(o, v * Math.pow(0.985, dt)); // se olvida despacio
    for (const [o, v] of now) this.seen.set(o, Math.max(v, this.seen.get(o) || 0));
  }

  anyRes(w) {
    let best = null, bd = 30;
    for (const e of this.g.resList()) {
      if (e.onErrant >= 0) continue;
      const d = Math.hypot(e.x - w.x, e.z - w.z);
      if (d < bd && !this.neutralNear(e.x, e.z, 7)) { bd = d; best = e; }
    }
    return best;
  }

  nearestResFromDrops(type) {
    const g = this.g;
    const drops = g.dropList(this.p.id);
    let best = null, bd = 22;
    for (const e of g.resList()) {
      if (e.rtype !== type || e.onErrant >= 0) continue;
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
    if (mine.sites.length >= (this.d.smart ? 3 : 2)) { this.helpSites(mine); return; }
    const W = mine.workers.length;
    const fac = p.faction;
    const S = this.S;
    const want = [];
    const housing = mine.sites.some((s) => s.type === 'house' || s.type === 'core');
    const margin = this.d.smart ? 6 + Math.floor(p.popCap / 10) : 5 + Math.floor(p.popCap / 12);
    if (!housing && p.popCap < g.popLimit && p.pop + margin >= p.popCap) want.push('house');
    if (this.d.smart && !housing && p.popCap < g.popLimit && p.pop + margin + 8 >= p.popCap && p.res.m > 300) want.push('house');
    if (W >= S.barracksAt && this.count('barracks') < 1) want.push('barracks');
    if (S.barracks2At && W >= S.barracks2At && this.count('barracks') < 2) want.push('barracks');
    if (fac === 'alados' && W >= 11 && this.count('airfield') < 1 && this.builtCount('barracks')) want.push('airfield');
    if (W >= 13 && this.count('arsenal') < 1 && this.builtCount('barracks')) want.push('arsenal');
    if (W >= 16 && this.count('barracks') < 2) want.push('barracks');
    // defensa si nos atacaron pronto
    if (this.d.smart && this.rushedT && g.time - this.rushedT < 120 && this.count('tower') < 2) want.push('tower');
    if (this.d === DIFF.dificil && W >= 12 && this.count('tower') < 1) want.push('tower');
    if (p.era >= 2) {
      if (fac !== 'alados' && this.count('workshop') < (this.strat === 'tech' ? 2 : 1)) want.push('workshop');
      // si el enemigo vuela mucho, el aeródromo (antiaéreo) no puede esperar
      const airThreat = this.enemyComp().aerea > 0.9;
      if (this.count('airfield') < (fac === 'alados' ? 2 : 1) && (g.time > 600 || this.strat === 'tech' || airThreat)) want.push('airfield');
    }
    if (W >= S.depotAt && this.count('depot') < (this.strat === 'eco' ? 2 : 1) && g.time > 240) want.push('depot');
    // expansión: segundo Núcleo
    if (this.d.expand && W >= S.expandAt && this.count('core') < 2 && g.time > 300 && p.res.e > 300) want.push('core');
    // si sobran recursos, más edificios de producción
    const prod = this.count('barracks') + this.count('workshop') + this.count('airfield');
    const rich = this.d.smart ? (p.res.e > 380 && p.res.m > 260) : (p.res.e > 500 && p.res.m > 350);
    // con mucho banco acumulado, más producción (y hasta dos obras a la vez): no dejar recursos parados
    const bank = p.res.e + p.res.m;
    const prodCap = (this.d.key === 'experto' ? 9 : 6) + (bank > 2200 ? 4 : bank > 1200 ? 2 : 0);
    if (rich && prod < prodCap && mine.sites.length < (bank > 1200 ? 2 : 1)) {
      const opts = ['barracks'];
      if (p.era >= 2 || fac === 'alados') opts.push('airfield');
      if (p.era >= 2 && fac !== 'alados') opts.push('workshop', 'workshop');
      want.push(opts[(Math.random() * opts.length) | 0]);
    }
    // investigación
    this.research(mine);
    for (const k of want) {
      if (!FACTION_BUILDINGS[fac].includes(k)) continue;
      const def = buildingDef(fac, k);
      if (!canAfford(p.res, def.cost)) break;
      let nx = this.home.x, nz = this.home.z;
      if (k === 'depot' || k === 'core') {
        const spot = k === 'core' ? this.expansionBase() : this.expansionSpot();
        if (!spot) continue;
        nx = spot.x; nz = spot.z;
      }
      if (k === 'tower') {
        // entre el Núcleo y el centro del mapa (por donde viene el enemigo)
        const m = g.map;
        nx = this.home.x + (m.cx - this.home.x) * 0.12; nz = this.home.z + (m.cz - this.home.z) * 0.12;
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
      const want = this.d.smart && (s.type === 'core' || s.type === 'barracks') ? 2 : 1;
      if (builders < want) {
        const w = this.closestWorker(s.x, s.z);
        if (w) this.cmd({ k: 'assist', ids: [w.id], target: s.id });
      }
    }
  }

  closestWorker(x, z) {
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
    for (const e of g.resList()) {
      if (e.onErrant >= 0) continue;
      const d = Math.hypot(e.x - this.home.x, e.z - this.home.z);
      if (d < 16 || d > 45) continue;
      if (this.neutralNear(e.x, e.z, 9)) continue;
      let near = false;
      for (const b of g.ents.values()) if (b.kind === 'b' && b.def.dropoff && Math.hypot(b.x - e.x, b.z - e.z) < 10) { near = true; break; }
      if (near) continue;
      if (!g.grid.walkableAt(e.x + 1.5, e.z) && !g.grid.walkableAt(e.x - 1.5, e.z)) continue;
      if (!this.reachable(this.home.x, this.home.z, e.x, e.z, this.p.faction === 'alados')) continue;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // base de expansión libre (islas de expansión del mapa o bases vacías) para un segundo Núcleo
  expansionBase() {
    const g = this.g, m = g.map;
    const spots = [...m.expansions, ...m.bases.filter((b) => b.player < 0)];
    let best = null, bd = Infinity;
    for (const s of spots) {
      const d = Math.hypot(s.x - this.home.x, s.z - this.home.z);
      if (d < 14) continue;
      if (this.neutralNear(s.x, s.z, 8)) continue;
      let taken = false;
      for (const b of g.ents.values()) if (b.kind === 'b' && !MINOR_BUILDINGS.has(b.type) && Math.hypot(b.x - s.x, b.z - s.z) < 12) { taken = true; break; }
      if (taken) continue;
      if (!this.reachable(this.home.x, this.home.z, s.x, s.z, this.p.faction === 'alados')) continue;
      if (d < bd) { bd = d; best = s; }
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
    const homeErr = grid.inside(cx, cz) ? grid.errIdx[cz * S + cx] : -1;
    for (let r = 2; r < 22; r++) {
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
        for (const e of g.resList()) {
          if (Math.abs(e.x - (tx + size / 2)) < size / 2 + 2.5 && Math.abs(e.z - (tz + size / 2)) < size / 2 + 2.5) { nearRes = true; break; }
        }
        if (nearRes) continue;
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
    const smart = this.d.smart;
    const eraAt = this.S.eraAt;
    if (p.era === 1 && this.d.maxEra >= 2 && mine.workers.length >= eraAt && army >= (this.strat === 'tech' ? 2 : 4) && !p.done.has('era2')) {
      const c = cores.find((c) => !c.queue.some((q) => q.kind === 'r'));
      if (c && canAfford(p.res, RESEARCH.era2.cost) && !g.isResearching(p, 'era2')) this.cmd({ k: 'research', bid: c.id, r: 'era2' });
    }
    const era3T = this.strat === 'tech' ? 600 : smart ? 780 : 900;
    if (p.era === 2 && this.d.maxEra >= 3 && g.time > era3T && army >= (smart ? 8 : 12) && !p.done.has('era3')) {
      const c = cores.find((c) => !c.queue.some((q) => q.kind === 'r'));
      if (c && canAfford(p.res, RESEARCH.era3.cost) && !g.isResearching(p, 'era3')) this.cmd({ k: 'research', bid: c.id, r: 'era3' });
    }
    const ars = (mine.b.arsenal || []).find((b) => b.built && !busy(b));
    if (ars && army >= (smart ? 4 : 6)) {
      const special = { forja: 'f_rivets', espesura: 'e_sap', alados: 'a_winds' }[p.faction];
      const buf = smart ? { e: 40, m: 20 } : { e: 100, m: 50 };
      for (const r of ['weapons1', 'armor1', 'march', 'weapons2', special, 'armor2', 'weapons3', 'armor3']) {
        const R = RESEARCH[r];
        if (p.done.has(r) || g.isResearching(p, r)) continue;
        if (R.era > p.era) continue;
        if (R.needs && !p.done.has(R.needs)) continue;
        if (canAfford(p.res, { e: R.cost.e + buf.e, m: R.cost.m + buf.m })) { this.cmd({ k: 'research', bid: ars.id, r }); }
        break;
      }
    }
    // mejoras de alcance en el cuartel
    if (smart && p.era >= 2) {
      const br = (mine.b.barracks || []).find((b) => b.built && !busy(b));
      if (br && !p.done.has('range1') && !g.isResearching(p, 'range1') && canAfford(p.res, { e: 200, m: 180 })) this.cmd({ k: 'research', bid: br.id, r: 'range1' });
    }
    // mejoras económicas y de exploración en el Núcleo
    const core = cores.find((c) => !c.queue.length);
    if (core && mine.workers.length >= 10) {
      for (const r of ['gather1', 'scouting', 'gather2', 'masonry']) {
        const R = RESEARCH[r];
        if (p.done.has(r) || g.isResearching(p, r) || R.era > p.era || (R.needs && !p.done.has(R.needs))) continue;
        if (canAfford(p.res, { e: R.cost.e + (smart ? 60 : 120), m: R.cost.m + (smart ? 40 : 80) })) this.cmd({ k: 'research', bid: core.id, r });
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
    if (mine.workers.length < (this.strat === 'rush' ? 5 : 7)) return;
    const maxQ = this.d.smart ? 2 : 2;
    for (const type of ['barracks', 'workshop', 'airfield']) {
      for (const b of mine.b[type] || []) {
        if (!b.built || b.queue.length >= maxQ) continue;
        const opts = trainList(p.faction, type).filter((k) => UNITS[k].era <= p.era && !UNITS[k].hero);
        if (!opts.length) continue;
        // elegir la unidad que mejor contrarresta lo que ha visto del enemigo
        const comp = this.enemyComp();
        let pick = opts[0], bestS = -Infinity;
        const healers = mine.army.filter((u) => u.def.heal).length;
        for (const k of opts) {
          const u = UNITS[k];
          if (!u.attack) {
            // curanderos: uno por cada ~8 soldados
            if (healers < mine.army.length / 8 && Math.random() < 0.5) { pick = k; bestS = 99; }
            continue;
          }
          let s = u.era * 0.6 + Math.random() * (this.d.smart ? 0.4 : 0.8);
          for (const arm in comp) {
            if (arm === 'aerea' && !u.attack.air) { s -= comp[arm] * 1.2; continue; }
            s += comp[arm] * (COUNTER[u.atkType]?.[arm] ?? 1);
          }
          // la estrategia tech prefiere lo caro; el rush, lo barato y rápido
          if (this.strat === 'tech') s += (u.cost.e + u.cost.m) / 300;
          if (this.strat === 'rush' && g.time < 480) s += u.speed / 3 - (u.cost.e + u.cost.m) / 200;
          if (s > bestS) { bestS = s; pick = k; }
        }
        const def = UNITS[pick];
        const reserve = mine.workers.length < this.d.workers * this.S.workerCap ? 50 : 0;
        if (p.res.e - reserve >= def.cost.e && p.res.m >= def.cost.m && p.pop + def.pop <= p.popCap) {
          this.cmd({ k: 'train', bids: [b.id], u: pick });
        }
        const rx = this.rallyX(), rz = this.rallyZ();
        if (!b.rally || (this.n % 20 === 0 && Math.hypot(b.rally.x - rx, b.rally.z - rz) > 6)) this.cmd({ k: 'rally', bids: [b.id], x: rx, z: rz });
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

  // punto de reunión: en casa, o junto al ejército si está atacando (refuerzos al frente)
  rallyX() {
    if (this.d.smart && this.state === 'attack' && this.front) return this.front.x;
    const m = this.g.map; return this.home.x + (m.cx - this.home.x) * 0.18;
  }
  rallyZ() {
    if (this.d.smart && this.state === 'attack' && this.front) return this.front.z;
    const m = this.g.map; return this.home.z + (m.cz - this.home.z) * 0.18;
  }

  // ---------------- ejército ----------------
  military(mine) {
    const g = this.g, p = this.p;
    let army = mine.army;
    if (!army.length) { this.scout(mine); return; }
    if (!this.home) this.home = army[0];
    if (this.d.smart) this.updateSeen();
    this.micro(army);
    this.scout(mine);
    // escuadrón de acoso: unidades rápidas que van a por los obreros enemigos
    army = this.harass(army);
    // escuadrón de Faros: captura Faros libres cuando no hay guerra
    army = this.faroSquad(army);
    // defensa de cualquier edificio propio (no solo del Núcleo)
    let threat = null;
    if (this.n % 2 === 0) {
      const blds = Object.values(mine.b).flat().filter((b) => !MINOR_BUILDINGS.has(b.type));
      for (const b of blds) {
        g.query(b.x, b.z, 14, (e) => {
          if (threat || e.kind !== 'u' || e.team === p.team || e.hp <= 0 || e.neutral) return;
          if (Math.abs(e.x - b.x) < 14 && Math.abs(e.z - b.z) < 14 && g.canSee(p.team, e)) threat = e;
        });
        if (threat) break;
      }
      this.threat = threat;
      if (threat) {
        this.lastAttacker = threat.owner;
        if (g.time < 420 && !this.rushedT) this.rushedT = g.time;
      }
    } else threat = this.threat && g.ents.has(this.threat.id) ? this.threat : null;
    if (threat) {
      // responde la parte necesaria del ejército si el ataque es pequeño; todo si es grande
      let enemy = 0;
      g.query(threat.x, threat.z, 10, (e) => { if (e.kind === 'u' && e.team !== p.team && !e.neutral) enemy += e.def.pop; });
      const near = [...army].sort((a, b) => Math.hypot(a.x - threat.x, a.z - threat.z) - Math.hypot(b.x - threat.x, b.z - threat.z));
      const ownPop = army.reduce((s, u) => s + u.def.pop, 0);
      // los bots listos abortan su ataque si les entra un ejército serio en casa
      if (this.d !== DIFF.facil && (this.state === 'attack' || this.state === 'stage') && enemy >= Math.max(5, ownPop * (this.d.smart ? 0.4 : 0.6))) { this.state = 'defend'; this.front = null; }
      let sent = 0;
      const ids = [];
      for (const u of near) { if (sent > enemy * 1.6 + 4 && this.state === 'attack') break; ids.push(u.id); sent += u.def.pop; }
      const free = ids.filter((id) => g.ents.get(id)?.orders[0]?.type !== 'attack');
      if (free.length) this.cmd({ k: 'move', ids: free, x: threat.x, z: threat.z, am: true });
      // si el ataque nos supera, los obreros de alrededor también pelean (bots listos)
      if (this.d.smart && enemy > ownPop + 2 && this.n % 3 === 0) {
        const core = this.home;
        if (Math.hypot(threat.x - core.x, threat.z - core.z) < 16) {
          const ws = mine.workers.filter((w) => Math.hypot(w.x - threat.x, w.z - threat.z) < 10).slice(0, Math.min(14, enemy * 2));
          if (ws.length >= 3) this.cmd({ k: 'move', ids: ws.map((w) => w.id), x: threat.x, z: threat.z, am: true });
          this.pulled = true;
        }
      }
      if (this.state !== 'attack') { this.state = 'defend'; return; }
    }
    if (this.state === 'defend') { this.state = 'build'; }
    // tras defender con obreros, devolverlos al trabajo
    if (this.pulled) {
      this.pulled = false;
      const fighting = mine.workers.filter((w) => w.orders[0]?.type === 'attack' || (w.orders[0]?.type === 'move' && w.orders[0].am));
      if (fighting.length) this.cmd({ k: 'stop', ids: fighting.map((w) => w.id) });
    }

    const armyPop = army.reduce((s, u) => s + u.def.pop, 0);
    if (this.state === 'build' && armyPop >= this.waveSize) {
      this.target = this.pickTarget(army);
      // no atacar en inferioridad: comparar con lo que hemos visto del ejército del objetivo
      if (this.target && this.d.smart && this.seen) {
        const owner = this.target.e?.owner ?? this.g.players.find((q) => q.team === this.target.faro?.ownerTeam)?.id;
        const theirs = (owner && this.seen.get(owner)) || 0;
        if (theirs > armyPop * 0.9 && armyPop < this.waveSize * 2.5) { this.target = null; this.waveSize = Math.max(this.waveSize, Math.ceil(theirs * 1.15)); }
      }
      if (this.target) {
        this.state = this.d.smart ? 'stage' : 'attack';
        this.lastAttack = g.time;
        this.staging = this.d.smart ? this.stagingPoint(army, this.target) : null;
        if (this.staging) this.cmd({ k: 'move', ids: army.map((u) => u.id), x: this.staging.x, z: this.staging.z });
      }
    }
    if (this.state === 'stage') {
      // esperar a que llegue el grueso del ejército antes de atacar
      const st = this.staging;
      const near = st ? army.filter((u) => Math.hypot(u.x - st.x, u.z - st.z) < 9).length : army.length;
      if (!st || near >= army.length * 0.75 || g.time - this.lastAttack > 30) {
        this.state = 'attack';
        this.waves++;
        this.lastAttack = g.time;
        this.cmd({ k: 'move', ids: army.map((u) => u.id), x: this.target.x, z: this.target.z, am: true });
        this.secondFront(army);
      } else if (this.n % 6 === 0) {
        const lag = army.filter((u) => !u.orders.length && Math.hypot(u.x - st.x, u.z - st.z) >= 9);
        if (lag.length) this.cmd({ k: 'move', ids: lag.map((u) => u.id), x: st.x, z: st.z });
      }
      return;
    }
    if (this.state === 'attack') {
      if (!this.target || (this.target.e && !g.ents.has(this.target.e.id)) || (this.target.faro && this.target.faro.ownerTeam === p.team && this.target.faro.prog >= 100)) {
        this.target = this.pickTarget(army);
      }
      if (!this.target) { this.state = 'build'; return; }
      // frente: centro del ejército (refuerzos)
      let cx = 0, cz = 0;
      for (const u of army) { cx += u.x; cz += u.z; }
      this.front = { x: cx / army.length, z: cz / army.length };
      // evaluar la pelea: si el enemigo cercano es mucho más fuerte, retirada a tiempo
      if (this.d.smart && this.n % 3 === 0) {
        const mineP = this.powerNear(this.front.x, this.front.z, 12, true);
        const theirs = this.powerNear(this.front.x, this.front.z, 13, false);
        if (theirs > mineP * 1.45 && theirs > 20) { this.retreat(army); return; }
      }
      if (armyPop < this.waveSize * 0.35) { this.retreat(army); return; }
      if (this.n % 4 === 0) {
        const idle = army.filter((u) => !u.orders.length || u.orders[0].type === 'move' && !u.orders[0].am);
        if (idle.length) this.cmd({ k: 'move', ids: idle.map((u) => u.id), x: this.target.x, z: this.target.z, am: true });
      }
      const maxT = this.d.smart ? 220 : 150;
      if (g.time - this.lastAttack > maxT) { this.state = 'build'; this.waveSize += this.d.waveGrow; }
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
          // solo si el campamento (y cualquier Titán anclado al lado) es asequible
          let theirs = 0;
          g.query(best.x, best.z, 11, (e) => { if (e.kind === 'u' && e.neutral && e.hp > 0 && Math.hypot(e.x - best.x, e.z - best.z) < 11) theirs += power(e); });
          const idle = army.filter((u) => !u.orders.length || (u.orders[0].type === 'move' && !u.orders[0].am));
          const ours = idle.reduce((s, u) => s + power(u), 0);
          if (idle.length >= 4 && ours > theirs * 2.2) { this.cmd({ k: 'move', ids: idle.map((u) => u.id), x: best.x, z: best.z, am: true }); return; }
        }
      }
      // reunir ejército
      if (this.n % 8 === 0) {
        const far = army.filter((u) => !u.orders.length && Math.hypot(u.x - this.rallyX(), u.z - this.rallyZ()) > 10);
        if (far.length) this.cmd({ k: 'move', ids: far.map((u) => u.id), x: this.rallyX(), z: this.rallyZ() });
      }
    }
  }

  retreat(army) {
    const g = this.g;
    this.state = 'build';
    this.front = null;
    this.waveSize += this.d.waveGrow;
    this.cmd({ k: 'move', ids: army.map((u) => u.id), x: this.rallyX(), z: this.rallyZ() });
    // tras una retirada, los bots listos vuelven antes con lo que tengan
    if (this.d.smart) this.waveSize = Math.max(this.waveSize, Math.round(army.reduce((s, u) => s + u.def.pop, 0) * 1.3));
    this.lastRetreat = g.time;
  }

  powerNear(x, z, r, own) {
    const g = this.g, p = this.p;
    let s = 0;
    g.query(x, z, r + 1, (e) => {
      if (e.hp <= 0 || e.neutral) return;
      if (Math.hypot(e.x - x, e.z - z) > r) return;
      if (own ? e.team !== p.team : e.team === p.team) return;
      if (e.kind === 'u') { if (!e.def.worker) s += power(e); }
      else if (e.kind === 'b' && e.def.attack && e.built) s += 18;
    });
    return s;
  }

  // punto de reunión antes del ataque: a 2/3 del camino, en terreno caminable
  stagingPoint(army, t) {
    const g = this.g;
    let cx = 0, cz = 0;
    for (const u of army) { cx += u.x; cz += u.z; }
    cx /= army.length; cz /= army.length;
    const d = Math.hypot(t.x - cx, t.z - cz);
    if (d < 25) return null;
    const k = Math.max(0.35, 1 - 20 / d);
    const x = cx + (t.x - cx) * k, z = cz + (t.z - cz) * k;
    const j = g.grid.nearestWalkable(x, z, 8);
    if (j < 0) return null;
    return { x: (j % g.S) + 0.5, z: ((j / g.S) | 0) + 0.5 };
  }

  // experto: con un ejército grande, una parte rápida ataca otro punto a la vez
  secondFront(army) {
    if (!this.d.split) return;
    const pop = army.reduce((s, u) => s + u.def.pop, 0);
    if (pop < 26) return;
    const g = this.g, p = this.p;
    const fast = army.filter((u) => u.def.speed >= 3.2 && !u.def.hero).sort((a, b) => b.def.speed - a.def.speed);
    const n = Math.floor(army.length * 0.3);
    if (fast.length < 4 || n < 4) return;
    const grp = fast.slice(0, n);
    // otro objetivo: obreros o edificios de otro sitio
    let best = null, bd = -1;
    for (const e of g.ents.values()) {
      if (e.team === p.team || e.neutral || e.hp <= 0) continue;
      if (!(e.kind === 'b' && e.def.dropoff) && !(e.kind === 'u' && e.def.worker)) continue;
      const d = Math.hypot(e.x - this.target.x, e.z - this.target.z);
      if (d > bd && d > 20 && this.reachable(grp[0].x, grp[0].z, e.x, e.z, grp.every((u) => u.air))) { bd = d; best = e; }
    }
    if (best) this.cmd({ k: 'move', ids: grp.map((u) => u.id), x: best.x, z: best.z, am: true });
  }

  // micro: retirar heridos valiosos y concentrar fuego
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
    // tiradores: elegir el enemigo más débil a su alcance (el que antes muere)
    const ranged = army.filter((u) => u.def.attack && u.def.attack.range >= 4 && u.orders[0]?.type === 'attack');
    for (const u of ranged) {
      let best = null, bs = Infinity;
      g.query(u.x, u.z, u.def.attack.range + 2, (e) => {
        if (e.kind !== 'u' || e.team === p.team || e.hp <= 0 || (e.air && !u.def.attack.air)) return;
        if (g.edgeDist(u, e) > u.def.attack.range + u.m.range) return;
        let s = e.hp / (COUNTER[u.def.atkType]?.[e.def.armorType] || 1);
        // prioridad: curanderos, artillería y héroes
        if (this.d.smart && (e.def.heal || e.def.attack?.minRange || e.def.hero)) s *= 0.6;
        if (s < bs) { bs = s; best = e; }
      });
      if (best && u.orders[0].target !== best.id) u.orders[0].target = best.id;
    }
    // cuerpo a cuerpo listo: ir a por los tiradores cercanos en vez de pegarse a lo primero
    if (this.d.smart) {
      for (const u of army) {
        const o = u.orders[0];
        if (!o || o.type !== 'attack' || !u.def.attack || u.def.attack.range >= 1.5) continue;
        const t = g.ents.get(o.target);
        if (!t || t.kind !== 'u' || (t.def.attack?.range || 0) >= 4) continue;
        let best = null, bd = 5;
        g.query(u.x, u.z, 5, (e) => {
          if (e.kind !== 'u' || e.team === p.team || e.hp <= 0 || e.air || e.neutral) return;
          if ((e.def.attack?.range || 0) < 4 && !e.def.heal) return;
          const d = Math.hypot(e.x - u.x, e.z - u.z);
          if (d < bd) { bd = d; best = e; }
        });
        if (best) o.target = best.id;
      }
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
    if (this.d === DIFF.facil || g.time < (this.d.smart ? 240 : 300)) return army;
    this.squad = (this.squad || []).filter((id) => g.ents.has(id));
    if (!this.squad.length && this.n % (this.d.smart ? 25 : 40) === 0) {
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
    // el escuadrón huye si su objetivo tiene defensas fuertes
    if (this.squad.length && this.d.smart && this.n % 4 === 0) {
      const s = this.squad.map((id) => g.ents.get(id)).filter(Boolean);
      if (s.length) {
        const x = s[0].x, z = s[0].z;
        if (this.powerNear(x, z, 8, false) > this.powerNear(x, z, 8, true) * 1.5 + 10) {
          this.cmd({ k: 'move', ids: this.squad, x: this.rallyX(), z: this.rallyZ() });
          this.squad = [];
        }
      }
    }
    const sq = new Set(this.squad);
    return army.filter((u) => !sq.has(u.id));
  }

  // los Faros dan muchos recursos: los bots listos mandan un pequeño grupo a por ellos
  faroSquad(army) {
    const g = this.g, p = this.p;
    if (!this.d.smart || g.time < 300 || this.state === 'attack' || this.state === 'stage') return army;
    this.fsq = (this.fsq || []).filter((id) => g.ents.has(id));
    if (!this.fsq.length && this.n % 30 === 0 && army.length >= 10) {
      let best = null, bd = Infinity;
      for (const f of g.ents.values()) {
        if (f.kind !== 'f' || f.ownerTeam === p.team) continue;
        const d = Math.hypot(f.x - this.home.x, f.z - this.home.z) - (f.central ? 15 : 0);
        if (d < bd) { bd = d; best = f; }
      }
      if (best) {
        const grp = army.filter((u) => !u.def.hero).slice(0, Math.min(6, Math.floor(army.length / 3)));
        if (grp.length >= 3 && this.reachable(grp[0].x, grp[0].z, best.x, best.z, grp.every((u) => u.air))) {
          this.fsq = grp.map((u) => u.id);
          this.cmd({ k: 'move', ids: this.fsq, x: best.x, z: best.z, am: true });
        }
      }
    }
    const sq = new Set(this.fsq);
    return army.filter((u) => !sq.has(u.id));
  }

  reachable(fromX, fromZ, toX, toZ, air) {
    if (air) return true;
    const g = this.g;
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
    // fuerza militar vista de cada enemigo: los listos atacan al más débil o a quien les atacó
    const strength = new Map();
    if (this.d.smart) {
      for (const e of g.ents.values()) {
        if (e.kind !== 'u' || e.team === p.team || e.neutral || e.def.worker) continue;
        strength.set(e.owner, (strength.get(e.owner) || 0) + e.def.pop);
      }
    }
    const cands = [];
    for (const e of g.ents.values()) {
      if (e.kind === 'f' && e.ownerTeam !== p.team && e.ownerTeam >= 0) cands.push({ x: e.x, z: e.z, faro: e, w: 0.8 });
      else if (e.kind === 'b' && e.team !== p.team && !MINOR_BUILDINGS.has(e.type) && (g.canSee(p.team, e) || e.type === 'core')) {
        let w = e.type === 'core' ? 0.9 : 1;
        if (this.d.smart) {
          w *= 1 + (strength.get(e.owner) || 0) / 40;
          if (e.owner === this.lastAttacker) w *= 0.7;
          if (e.def.dropoff && e.type !== 'core') w *= 0.85; // expansiones: blanco jugoso
        }
        cands.push({ x: e.x, z: e.z, e, w });
      }
    }
    cands.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) * a.w - Math.hypot(b.x - cx, b.z - cz) * b.w);
    for (const c of cands.slice(0, 4)) {
      if (this.reachable(cx, cz, c.x, c.z, allAir)) return c;
    }
    return null;
  }
}

// temporizador ligado al reloj de la partida (no al real)
function setTimeoutLike(bot, sec, fn) { bot.g.timed.push({ t: bot.g.time + sec, fn }); }
