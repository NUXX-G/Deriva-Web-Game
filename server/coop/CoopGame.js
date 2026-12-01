// =====================================================================
//  EXPEDICIÓN - Partida en el servidor
//  Bucle de cada isla: explorar (el "director" manda oleadas cada vez más
//  duras según el reloj) → encender el Faro roto → vencer al guardián →
//  elegir mejora (1 de 3) → cruzar a la siguiente isla. En la última,
//  el Titán Errante. Caer no es morir: un compañero cerca te levanta.
//  Si caéis todos, se acabó la expedición.
//  El movimiento de cada héroe lo simula su cliente (validado); ataques,
//  enemigos, proyectiles, daño y progreso, aquí.
// =====================================================================
import { GAMES } from '../../shared/games.js';
import { HEROES, ENEMIES, GUARDIANS, TITAN, BOONS, BOON_BY, heroStats, difficulty, diffName, ISLANDS, DASH } from '../../shared/coop/defs.js';
import { generateIsland, newHero, stepHero } from '../../shared/coop/island.js';
import { CoopBot } from './CoopBot.js';

const TICK = 30;
const ENEMY_KEYS = Object.keys(ENEMIES);
const BOON_TIME = 25, TRAVEL_TIME = 4, REVIVE_TIME = 2.4, BLEED_TIME = 28;
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

export class CoopGame {
  constructor({ players, mode, seed, options = {} }) {
    this.kind = 'coop';
    this.tickRate = TICK; this.snapEvery = 2;
    this.modeDef = GAMES.coop.modes[mode] || GAMES.coop.modes.expedicion;
    this.total = options.length === 'corta' ? 3 : ISLANDS;
    this.hardMul = options.difficulty === 'dura' ? 1.35 : options.difficulty === 'suave' ? 0.75 : 1;
    this.seed = seed; this.R = rng(seed);
    this.tick = 0; this.time = 0; this.runT = 0; this.over = false; this.winners = null;
    this.events = new Map(); this.nextId = 1;
    this.players = players.map((p, i) => {
      const hk = HEROES[p.faction] ? p.faction : ['forja', 'espesura', 'alados'][i % 3];
      return {
        id: p.id, name: p.name, color: p.color, faction: hk, account: p.account || null, bot: p.bot || null, slot: i, team: 0,
        hk, H: HEROES[hk], h: newHero(0, 0), boons: {}, st: heroStats(hk, {}), hp: HEROES[hk].hp, shield: 0, lastHurtT: -9,
        cd: { p: 0, s: 0, u: 0 }, downed: false, dead: false, downT: 0, revive: 0, fenixUsed: false, choices: null, slowT: 0,
        budget: 0, lastUpdate: null, kb: 0,
        stats: { kills: 0, dmg: 0, downs: 0, revives: 0, boons: 0 },
      };
    });
    this.P = new Map(this.players.map((p) => [p.id, p]));
    this.enemies = []; this.projs = []; this.zones = []; this.tels = [];
    this.bots = this.players.filter((p) => p.bot).map((p) => new CoopBot(this, p));
    this.island = -1;
    this.nextIsland();
  }

  notify(pid, ev) { if (!this.events.has(pid)) this.events.set(pid, []); this.events.get(pid).push(ev); }
  notifyAll(ev) { for (const p of this.players) this.notify(p.id, ev); }
  takeEvents(pid) { const e = this.events.get(pid) || []; this.events.set(pid, []); return e; }
  alivePlayers() { return this.players.filter((p) => !p.downed && !p.dead && !p.gone); }

  // ---------------- islas ----------------
  nextIsland() {
    this.island++;
    this.islandSeed = (this.seed + this.island * 104729) >>> 0;
    this.isl = generateIsland(this.islandSeed, this.island, this.players.length, this.total);
    this.final = this.island === this.total - 1;
    this.enemies = []; this.projs = []; this.zones = [];
    this.phase = 'explore'; this.phaseT = 0; this.islandT = 0;
    this.credits = 2 + this.players.length; this.spawnCd = 4;
    this.guardian = null; this.faroOn = false;
    const [sx, sz] = this.isl.start;
    this.players.forEach((p, i) => {
      if (p.gone) return;
      const a = (i / this.players.length) * Math.PI * 2;
      p.h = newHero(sx + Math.cos(a) * 2.5, sz + Math.sin(a) * 2.5);
      p.h.dashMax = p.h.dashes = p.st.dashes;
      if (p.dead || p.downed) { p.dead = false; p.downed = false; p.hp = p.st.maxHp * 0.5; }
      p.fenixUsed = false; p.lastUpdate = null; p.budget = 0;
    });
    this.notifyAll({ k: 'island', n: this.island, total: this.total, seed: this.islandSeed, spawn: this.players.map((p) => [r2(p.h.x), r2(p.h.z)]) });
    if (this.final) this.startGuardian(); // el Titán ya espera
  }

  startGuardian() {
    if (this.guardian) return;
    const G = this.final ? TITAN : GUARDIANS[(this.islandSeed >> 3) % GUARDIANS.length];
    const base = this.final ? ENEMIES.bruto : ENEMIES[G.base];
    const hpMul = (1 + (this.players.length - 1) * 0.6) * this.hardMul * Math.pow(1.15, this.island);
    const e = this.spawnEnemy(this.final ? 'bruto' : G.base, this.isl.faro.x + 3, this.isl.faro.z + 3, {
      boss: G.key, name: G.name, scale: G.scale, hp: G.hp * hpMul, dmg: base.dmg * 1.15, speed: base.speed * (this.final ? 0.55 : 0.8), r: base.r * G.scale * 0.8, moves: G.moves, color: G.color,
    });
    e.moveT = 3;
    this.guardian = e;
    this.phase = 'guardian';
    this.faroOn = true;
    this.notifyAll({ k: 'guardian', id: e.id, name: G.name, titan: this.final });
  }

  // ---------------- órdenes ----------------
  command(pid, c) {
    const p = this.P.get(pid);
    if (!p || p.bot || !c || typeof c !== 'object') return;
    if (c.k === 'st') this.applyState(p, c);
    else if (c.k === 'atk') this.attack(p, c.a, num(c.face, p.h.face), num(c.tx, p.h.x), num(c.tz, p.h.z));
    else if (c.k === 'use') this.use(p);
    else if (c.k === 'boon') this.chooseBoon(p, c.i | 0);
  }

  applyState(p, c) {
    if (p.downed || p.dead || this.phase === 'travel') return;
    const h = p.h, now = this.time;
    const vmax = Math.max(DASH.speed, p.st.speed) * 1.25;
    p.budget = Math.min(vmax * 0.5 + p.kb, (p.budget ?? 0) + vmax * Math.max(0, now - (p.lastUpdate ?? now)) + p.kb);
    p.kb = 0; p.lastUpdate = now;
    let x = num(c.x, h.x), z = num(c.z, h.z);
    const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz);
    if (d > p.budget) { const k = p.budget / d; x = h.x + dx * k; z = h.z + dz * k; if (now - (p.fixT || 0) > 0.3) { p.fixT = now; this.notify(p.id, { k: 'fix', x: r2(x), z: r2(z) }); } }
    p.budget = Math.max(0, p.budget - Math.min(d, p.budget));
    // dentro de la isla y fuera de los obstáculos
    if (!this.isl.inside(x, z, 0.3)) { const a = Math.atan2(z, x), r = this.isl.radiusAt(a) - 0.8; x = Math.cos(a) * r; z = Math.sin(a) * r; }
    for (const o of this.isl.obstacles) { const ox = x - o.x, oz = z - o.z, od = Math.hypot(ox, oz), min = o.r + 0.4; if (od < min && od > 1e-4) { x = o.x + ox / od * min; z = o.z + oz / od * min; } }
    h.x = x; h.z = z; h.vx = num(c.vx, 0); h.vz = num(c.vz, 0); h.face = num(c.face, h.face);
    if (c.dash && h.iT <= 0 && now - (p.dashT || -9) > DASH.cd * 0.7) { h.iT = DASH.iframes; p.dashT = now; }
  }

  use(p) {
    if (p.downed || p.dead) return;
    const f = this.isl.faro;
    if (this.phase === 'explore' && Math.hypot(p.h.x - f.x, p.h.z - f.z) < 4.5) { this.startGuardian(); this.notifyAll({ k: 'faro', by: p.slot }); return; }
    for (const a of this.isl.altars) {
      if (!a.used && Math.hypot(p.h.x - a.x, p.h.z - a.z) < 3) { a.used = true; this.offerBoons(p, 1); this.notifyAll({ k: 'altar', x: r1(a.x), z: r1(a.z), by: p.slot }); return; }
    }
  }

  // ---------------- mejoras ----------------
  offerBoons(p, luck = 0) {
    const pool = BOONS.filter((b) => !(b.key === 'fenix' && p.boons.fenix));
    const pick = () => {
      const roll = this.R() * 100 - luck * 8;
      const rare = roll < 6 ? 2 : roll < 32 ? 1 : 0;
      const list = pool.filter((b) => b.rare === rare && !choices.includes(b.key));
      return list.length ? list[Math.floor(this.R() * list.length)].key : pool.filter((b) => !choices.includes(b.key))[0]?.key;
    };
    const choices = [];
    for (let i = 0; i < 3; i++) { const k = pick(); if (k) choices.push(k); }
    p.choices = choices; p.choiceT = BOON_TIME;
    this.notify(p.id, { k: 'boons', c: choices });
  }
  chooseBoon(p, i) {
    if (!p.choices) return;
    const key = p.choices[Math.max(0, Math.min(p.choices.length - 1, i))];
    p.choices = null;
    p.boons[key] = (p.boons[key] || 0) + 1; p.stats.boons++;
    const before = p.st.maxHp;
    p.st = heroStats(p.hk, p.boons);
    p.hp = Math.min(p.st.maxHp, p.hp + Math.max(0, p.st.maxHp - before));
    p.h.dashMax = p.st.dashes; p.h.dashes = Math.min(p.h.dashes + (key === 'aliento' ? 1 : 0), p.st.dashes);
    this.notifyAll({ k: 'boon', s: p.slot, b: key });
  }

  // ---------------- ataques de los héroes ----------------
  attack(p, a, face, tx, tz) {
    if (p.downed || p.dead || this.phase === 'travel' || this.phase === 'boons') return;
    const A = a === 's' ? p.H.secondary : a === 'u' ? p.H.ult : a === 'p' ? p.H.primary : null;
    if (!A) return;
    const key = a;
    const cdMul = a === 'p' ? 1 / p.st.atkSpeed : p.st.cdMul;
    if (p.cd[key] > 0.06) return;
    p.cd[key] = A.cd * cdMul;
    const h = p.h; h.face = face;
    const dx = Math.sin(face), dz = Math.cos(face);
    const dmg = (base) => { const crit = this.R() < p.st.crit; return [base * p.st.dmg * (crit ? 2 : 1), crit]; };
    const reps = a === 'p' ? 1 + p.st.multi : 1;
    for (let rep = 0; rep < reps; rep++) {
      const off = rep ? (rep % 2 ? 0.12 : -0.12) * Math.ceil(rep / 2) : 0;
      const fx = Math.sin(face + off), fz = Math.cos(face + off);
      switch (A.kind) {
        case 'arc': {
          for (const e of this.enemies) {
            const ex = e.x - h.x, ez = e.z - h.z, d = Math.hypot(ex, ez);
            if (d > A.range + e.r) continue;
            const ang = Math.acos(Math.max(-1, Math.min(1, (ex * fx + ez * fz) / (d || 1))));
            if (ang > A.arc / 2 && d > e.r + 0.5) continue;
            const [v, crit] = dmg(A.dmg);
            this.hurtEnemy(e, v, p, crit, ex / (d || 1) * A.knock, ez / (d || 1) * A.knock);
          }
          break;
        }
        case 'cone': case 'fan': {
          const n = A.pellets || A.count;
          for (let i = 0; i < n; i++) {
            const ang = face + off + (n > 1 ? (i / (n - 1) - 0.5) * A.spread : 0) + (A.kind === 'cone' ? (this.R() - 0.5) * 0.08 : 0);
            this.addProj(p, h.x, h.z, Math.sin(ang) * A.speed, Math.cos(ang) * A.speed, A.dmg, A.range / A.speed, A.kind === 'cone' ? 'shot' : 'feather', { pierce: A.pierce || 0, knock: A.knock || 0 });
          }
          break;
        }
        case 'bolt':
          this.addProj(p, h.x + fx * 0.6, h.z + fz * 0.6, fx * A.speed, fz * A.speed, A.dmg, A.range / A.speed, p.hk === 'espesura' ? 'spore' : 'arrow', { pierce: A.pierce || 0, homing: A.homing || 0 });
          break;
        case 'slam': {
          for (const e of this.enemies) {
            const ex = e.x - h.x, ez = e.z - h.z, d = Math.hypot(ex, ez);
            if (d > A.radius + e.r) continue;
            const [v, crit] = dmg(A.dmg * (1 - 0.4 * d / A.radius));
            this.hurtEnemy(e, v, p, crit, ex / (d || 1) * A.knock, ez / (d || 1) * A.knock);
            e.stun = Math.max(e.stun, A.stun * (e.boss ? 0.3 : 1));
          }
          this.notifyAll({ k: 'slam', x: r1(h.x), z: r1(h.z), r: A.radius, s: p.slot });
          break;
        }
        case 'zone': {
          const d = Math.min(A.range, Math.hypot(tx - h.x, tz - h.z));
          const zx = h.x + dx * d, zz = h.z + dz * d;
          this.zones.push({ id: this.nextId++, kind: 'roots', x: zx, z: zz, r: A.radius, t: A.dur, owner: p.id, dmg: A.dmg, slow: A.slow, tick: 0 });
          this.notifyAll({ k: 'zone', kind: 'roots', x: r1(zx), z: r1(zz), r: A.radius, t: A.dur });
          break;
        }
        case 'heal': {
          this.zones.push({ id: this.nextId++, kind: 'heal', x: h.x, z: h.z, r: A.radius, t: A.dur, owner: p.id, heal: A.heal, tick: 0 });
          this.notifyAll({ k: 'zone', kind: 'heal', x: r1(h.x), z: r1(h.z), r: A.radius, t: A.dur });
          break;
        }
        case 'dashstrike': {
          // vendaval: recorre la línea y golpea todo lo que hay en ella
          const L = A.dist;
          let ex2 = h.x + dx * L, ez2 = h.z + dz * L;
          if (!this.isl.inside(ex2, ez2, 1)) { const aa = Math.atan2(ez2, ex2), rr = this.isl.radiusAt(aa) - 1.2; ex2 = Math.cos(aa) * rr; ez2 = Math.sin(aa) * rr; }
          for (const e of this.enemies) {
            const t = Math.max(0, Math.min(1, ((e.x - h.x) * (ex2 - h.x) + (e.z - h.z) * (ez2 - h.z)) / (L * L)));
            const px = h.x + (ex2 - h.x) * t, pz = h.z + (ez2 - h.z) * t;
            if (Math.hypot(e.x - px, e.z - pz) > A.width / 2 + e.r) continue;
            const [v, crit] = dmg(A.dmg);
            this.hurtEnemy(e, v, p, crit, -dz * A.knock * (this.R() < 0.5 ? 1 : -1), dx * A.knock);
          }
          this.notifyAll({ k: 'gale', s: p.slot, x0: r1(h.x), z0: r1(h.z), x1: r1(ex2), z1: r1(ez2) });
          if (!p.bot) this.notify(p.id, { k: 'tp', x: r2(ex2), z: r2(ez2) });
          h.x = ex2; h.z = ez2; h.iT = 0.35; p.kb += L + 4;
          break;
        }
      }
    }
    if (a !== 'p') this.notifyAll({ k: 'cast', s: p.slot, a });
  }

  addProj(p, x, z, vx, vz, dmg, life, kind, o = {}) {
    this.projs.push({ id: this.nextId++, own: p ? p.id : null, team: p ? 0 : 1, x, z, vx, vz, dmg, life, kind, r: o.r ?? 0.35, pierce: o.pierce || 0, homing: o.homing || 0, knock: o.knock || 0, hit: new Set() });
  }

  // ---------------- daño ----------------
  hurtEnemy(e, v, p, crit, kx = 0, kz = 0, chain = true) {
    if (e.hp <= 0) return;
    e.hp -= v;
    const kres = e.boss ? 0.08 : e.type === 'bruto' ? 0.35 : 1;
    e.kx += kx * kres; e.kz += kz * kres;
    if (p) {
      p.stats.dmg += v;
      if (p.st.leech) p.hp = Math.min(p.st.maxHp, p.hp + v * p.st.leech);
      if (!p.bot) this.notify(p.id, { k: 'dmg', x: r1(e.x), z: r1(e.z), v: Math.round(v), c: crit ? 1 : 0 });
      if (chain && p.st.chain && this.R() < p.st.chain) {
        const near = this.enemies.filter((o) => o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.z - e.z) < 7).slice(0, 3);
        for (const o of near) this.hurtEnemy(o, v * 0.6, p, false, 0, 0, false);
        if (near.length) this.notifyAll({ k: 'chain', p: [[r1(e.x), r1(e.z)], ...near.map((o) => [r1(o.x), r1(o.z)])] });
      }
    }
    e.lastBy = p?.id ?? e.lastBy;
    if (e.hp <= 0) this.killEnemy(e, p);
  }

  killEnemy(e, p, fell = false) {
    e.hp = 0; e.dead = true;
    const killer = p || this.P.get(e.lastBy);
    if (killer) killer.stats.kills++;
    this.notifyAll({ k: 'edie', id: e.id, x: r1(e.x), z: r1(e.z), fell: fell ? 1 : 0, boss: e.boss ? 1 : 0 });
    // racimo: estallido al morir
    const burst = killer?.st.burst;
    if (burst && !e.boss && !fell) {
      for (const o of this.enemies) if (!o.dead && o !== e && Math.hypot(o.x - e.x, o.z - e.z) < 3 + o.r) this.hurtEnemy(o, e.maxHp * burst, killer, false, 0, 0, false);
      this.notifyAll({ k: 'burst', x: r1(e.x), z: r1(e.z) });
    }
    if (e === this.guardian) this.guardianDown();
  }

  guardianDown() {
    this.guardian = null;
    if (this.final) { this.win(); return; }
    // limpiar la isla: los enemigos restantes se deshacen en éter
    for (const e of this.enemies) if (!e.dead) { e.dead = true; this.notifyAll({ k: 'edie', id: e.id, x: r1(e.x), z: r1(e.z), fell: 0, boss: 0 }); }
    this.projs = this.projs.filter((q) => q.team === 0);
    this.phase = 'boons'; this.phaseT = BOON_TIME;
    for (const p of this.players) if (!p.gone) { if (p.downed) { p.downed = false; p.hp = p.st.maxHp * 0.4; } if (!p.dead) this.offerBoons(p, 0); }
    this.notifyAll({ k: 'cleared', n: this.island });
  }

  hurtPlayer(p, v, src) {
    if (p.downed || p.dead || p.gone || p.h.iT > 0 || this.phase === 'boons' || this.phase === 'travel') return;
    p.lastHurtT = this.time;
    if (p.shield > 0) { const s = Math.min(p.shield, v); p.shield -= s; v -= s; }
    p.hp -= v;
    if (!p.bot) this.notify(p.id, { k: 'hurt', v: Math.round(v), from: src ? [r1(src.x), r1(src.z)] : null });
    if (p.hp <= 0) {
      if (p.st.fenix && !p.fenixUsed) { p.fenixUsed = true; p.hp = p.st.maxHp * 0.5; p.h.iT = 1.5; this.notifyAll({ k: 'fenix', s: p.slot }); return; }
      p.hp = 0; p.downed = true; p.downT = BLEED_TIME; p.revive = 0; p.stats.downs++;
      this.notifyAll({ k: 'down', s: p.slot });
    }
  }

  // ---------------- enemigos ----------------
  spawnEnemy(type, x, z, extra = {}) {
    const T = ENEMIES[type];
    const coef = this.coef();
    const hp = (extra.hp ?? T.hp * (0.7 + 0.3 * coef)) * (extra.boss ? 1 : this.hardMul);
    const e = {
      id: this.nextId++, type, ti: ENEMY_KEYS.indexOf(type), x, z, kx: 0, kz: 0, face: 0, hp, maxHp: hp, r: extra.r ?? T.r,
      speed: (extra.speed ?? T.speed) * (1 + Math.min(0.35, (coef - 1) * 0.05)), dmg: (extra.dmg ?? T.dmg) * (0.8 + 0.2 * coef) * (extra.boss ? 1 : this.hardMul),
      atkT: 1 + this.R(), stun: 0, slow: 1, state: 0, stT: 0, boss: extra.boss || null, name: extra.name, scale: extra.scale || 1, moves: extra.moves, moveT: 4, color: extra.color, dead: false, target: null, spawnT: 0.6,
    };
    this.enemies.push(e);
    return e;
  }

  // aviso de ataque: se dibuja en los clientes y los bots lo esquivan
  tel(ev) {
    this.notifyAll({ k: 'tel', ...ev });
    if (ev.kind !== 'line') this.tels.push({ x: ev.x, z: ev.z, r: ev.r, until: this.time + ev.t });
    else this.tels.push({ x: ev.x, z: ev.z, r: ev.l / 2 + ev.r, until: this.time + ev.t });
  }

  coef() { return difficulty(this.runT, this.island, this.players.length) * this.hardMul; }

  director(dt) {
    const coef = this.coef();
    const alive = this.alivePlayers();
    if (!alive.length) return;
    const cap = Math.min(160, 30 + this.players.length * 8);
    this.credits += dt * (0.32 + 0.2 * this.players.length) * Math.pow(coef, 0.65) * (this.phase === 'guardian' ? 0.6 : 1);
    this.spawnCd -= dt;
    const live = this.enemies.filter((e) => !e.dead).length;
    if (this.spawnCd > 0 || live >= cap) return;
    // elegir un grupo que se pueda pagar
    const options = ENEMY_KEYS.filter((k) => ENEMIES[k].cost <= this.credits && (k !== 'bruto' || coef > 1.4) && (k !== 'arquero' || coef > 1.15 || this.island > 0));
    if (!options.length) return;
    const type = options[Math.floor(this.R() * options.length)];
    const T = ENEMIES[type];
    const n = Math.max(1, Math.min(8, Math.floor(this.credits / T.cost / (1 + this.R() * 2))));
    const p = alive[Math.floor(this.R() * alive.length)];
    // punto de aparición: borde de la isla, a media distancia del jugador elegido
    let best = null, bd = Infinity;
    for (const s of this.isl.spawns) { const d = Math.abs(Math.hypot(s[0] - p.h.x, s[1] - p.h.z) - 22); if (d < bd) { bd = d; best = s; } }
    for (let i = 0; i < n; i++) {
      const a = this.R() * Math.PI * 2, rr = this.R() * 3;
      this.spawnEnemy(type, best[0] + Math.cos(a) * rr, best[1] + Math.sin(a) * rr);
    }
    this.credits -= n * T.cost;
    this.spawnCd = 1.2 + this.R() * 2.5;
    this.notifyAll({ k: 'spawn', x: r1(best[0]), z: r1(best[1]), n });
  }

  stepEnemies(dt) {
    const alive = this.alivePlayers();
    const all = this.enemies;
    for (const e of all) {
      if (e.dead) continue;
      if (e.spawnT > 0) { e.spawnT -= dt; continue; }
      e.stun = Math.max(0, e.stun - dt);
      e.atkT -= dt;
      // objetivo: el jugador vivo más cercano (los jefes, el que más daño le hace de vez en cuando)
      let tgt = null, td = Infinity;
      for (const p of alive) { const d = Math.hypot(p.h.x - e.x, p.h.z - e.z); if (d < td) { td = d; tgt = p; } }
      e.target = tgt;
      // empuje (decae)
      e.x += e.kx * dt; e.z += e.kz * dt;
      e.kx *= Math.exp(-dt * 6); e.kz *= Math.exp(-dt * 6);
      // ralentización por raíces
      let slow = 1;
      for (const zn of this.zones) if (zn.kind === 'roots' && Math.hypot(zn.x - e.x, zn.z - e.z) < zn.r + e.r) slow = Math.min(slow, zn.slow);
      if (!tgt || e.stun > 0) { this.edgeCheck(e); continue; }
      const dx = tgt.h.x - e.x, dz = tgt.h.z - e.z, d = Math.hypot(dx, dz) || 1;
      e.face = Math.atan2(dx, dz);
      const T = ENEMIES[e.type];
      let mvx = dx / d, mvz = dz / d, sp = e.speed * slow;
      if (e.boss) { this.bossThink(e, tgt, dt); if (e.state) { this.edgeCheck(e); continue; } }
      if (T.ai === 'kite') {
        if (d < T.range * 0.55) { mvx = -mvx; mvz = -mvz; } else if (d < T.range * 0.9) { mvx = -mvz * 0.6; mvz = mvx * 0.6; }
        if (d < T.range && e.atkT <= 0) {
          e.atkT = T.rate * (e.boss ? 0.95 : 1);
          this.addProj(null, e.x, e.z, dx / d * T.proj, dz / d * T.proj, e.dmg, T.range / T.proj + 0.3, 'wisp', { r: 0.4 });
          this.notifyAll({ k: 'eshot', id: e.id });
        }
      } else if (T.ai === 'bomb') {
        if (d < T.range * 0.8 && e.state === 0) { e.state = 2; e.stT = 1.0; this.tel({ x: r1(e.x), z: r1(e.z), r: 2.8, t: 1.0, kind: 'bomb' }); }
      } else if (T.ai === 'charge' && !e.boss) {
        if (d < 9 && d > 3 && e.atkT <= 0 && e.state === 0) { e.state = 3; e.stT = 0.7; e.cx = dx / d; e.cz = dz / d; e.atkT = 4; this.tel({ x: r1(e.x + e.cx * 5), z: r1(e.z + e.cz * 5), r: 1.4, t: 0.7, kind: 'line', a: r2(Math.atan2(e.cx, e.cz)), l: 10 }); }
      }
      // estados con anuncio: explotar / embestir
      if (e.state === 2) { e.stT -= dt; if (e.stT <= 0) { this.aoe(e.x, e.z, 2.8, e.dmg, e); e.dead = true; e.hp = 0; this.notifyAll({ k: 'edie', id: e.id, x: r1(e.x), z: r1(e.z), fell: 0, boss: 0, boom: 1 }); } continue; }
      if (e.state === 3) { e.stT -= dt; if (e.stT <= 0) { e.state = 4; e.stT = 0.45; } this.edgeCheck(e); continue; }
      if (e.state === 4) {
        e.stT -= dt; e.x += e.cx * 18 * dt; e.z += e.cz * 18 * dt;
        for (const p of alive) if (Math.hypot(p.h.x - e.x, p.h.z - e.z) < e.r + 0.6 && !e.hitSet?.has(p.id)) { (e.hitSet ||= new Set()).add(p.id); this.hurtPlayer(p, e.dmg, e); p.kb += 6; if (!p.bot) this.notify(p.id, { k: 'kb', x: r2(e.cx * 9), z: r2(e.cz * 9) }); else { p.h.vx += e.cx * 9; p.h.vz += e.cz * 9; } }
        if (e.stT <= 0) { e.state = 0; e.hitSet = null; }
        this.edgeCheck(e); continue;
      }
      // cuerpo a cuerpo
      if (T.ai !== 'kite' && d < T.range + e.r && e.atkT <= 0) {
        e.atkT = T.rate; this.hurtPlayer(tgt, e.dmg, e);
        this.notifyAll({ k: 'ehit', id: e.id });
      }
      if (T.ai !== 'kite' && d < T.range * 0.8 + e.r) { mvx = 0; mvz = 0; }
      e.x += mvx * sp * dt; e.z += mvz * sp * dt;
      // obstáculos (los voladores pasan por encima)
      if (T.ai !== 'fly') for (const o of this.isl.obstacles) { const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz), min = o.r + e.r; if (od < min && od > 1e-4) { e.x = o.x + ox / od * min; e.z = o.z + oz / od * min; } }
      this.edgeCheck(e);
    }
    // separación entre enemigos (rejilla simple)
    const grid = new Map();
    for (const e of all) { if (e.dead) continue; const k = (Math.floor(e.x / 3) * 4099 + Math.floor(e.z / 3)) | 0; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(e); }
    for (const e of all) {
      if (e.dead || e.boss) continue;
      const gx = Math.floor(e.x / 3), gz = Math.floor(e.z / 3);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = grid.get(((gx + a) * 4099 + gz + b) | 0); if (!l) continue;
        for (const o of l) {
          if (o === e || o.dead) continue;
          const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz), min = e.r + o.r;
          if (d < min && d > 1e-4) { const push = (min - d) * 0.5; e.x += dx / d * push; e.z += dz / d * push; }
        }
      }
    }
    this.enemies = all.filter((e) => !e.dead);
  }

  edgeCheck(e) {
    // fuera de la isla = cae al abismo (los voladores no caen)
    if (ENEMIES[e.type].ai === 'fly' && !e.boss) {
      const a = Math.atan2(e.z, e.x), r = this.isl.radiusAt(a) + 4, d = Math.hypot(e.x, e.z);
      if (d > r) { e.x *= r / d; e.z *= r / d; }
      return;
    }
    if (!this.isl.inside(e.x, e.z, -e.r * 0.5)) {
      if (e.boss) { const a = Math.atan2(e.z, e.x), r = this.isl.radiusAt(a) - e.r, d = Math.hypot(e.x, e.z); e.x *= r / d; e.z *= r / d; return; }
      this.killEnemy(e, null, true);
    }
  }

  aoe(x, z, r, dmg, src) {
    for (const p of this.alivePlayers()) if (Math.hypot(p.h.x - x, p.h.z - z) < r + 0.4) this.hurtPlayer(p, dmg, src);
    this.notifyAll({ k: 'boom', x: r1(x), z: r1(z), r });
  }

  // ---------------- jefes ----------------
  bossThink(e, tgt, dt) {
    e.moveT -= dt;
    if (e.state === 10) { // golpe en área anunciado
      e.stT -= dt; if (e.stT <= 0) { this.aoe(e.mx, e.mz, e.mr, e.dmg * 1.4, e); e.state = 0; } return;
    }
    if (e.state === 11) { // espiral
      e.stT -= dt; e.spinA = (e.spinA || 0) + dt * 2.6; e.sT = (e.sT || 0) - dt;
      if (e.sT <= 0) { e.sT = 0.09; for (let k = 0; k < 3; k++) { const a = e.spinA + k * Math.PI * 2 / 3; this.addProj(null, e.x, e.z, Math.sin(a) * 11, Math.cos(a) * 11, e.dmg * 0.45, 3.5, 'orb', { r: 0.5 }); } }
      if (e.stT <= 0) e.state = 0; return;
    }
    if (e.state === 12) { // embestida anunciada
      e.stT -= dt; if (e.stT <= 0) { e.state = 13; e.stT = 0.7; } return;
    }
    if (e.state === 13) {
      e.stT -= dt; e.x += e.cx * 20 * dt; e.z += e.cz * 20 * dt;
      for (const p of this.alivePlayers()) if (Math.hypot(p.h.x - e.x, p.h.z - e.z) < e.r + 0.8 && !e.hitSet?.has(p.id)) { (e.hitSet ||= new Set()).add(p.id); this.hurtPlayer(p, e.dmg * 1.2, e); if (!p.bot) this.notify(p.id, { k: 'kb', x: r2(e.cx * 12), z: r2(e.cz * 12) }); }
      if (e.stT <= 0) { e.state = 0; e.hitSet = null; }
      return;
    }
    if (e.moveT > 0) return;
    const enraged = e.hp < e.maxHp * 0.4;
    e.moveT = (enraged ? 2.2 : 3.4) * (this.final ? 0.85 : 1);
    const mv = e.moves[Math.floor(this.R() * e.moves.length)];
    const dx = tgt.h.x - e.x, dz = tgt.h.z - e.z, d = Math.hypot(dx, dz) || 1;
    if (mv === 'slam') {
      e.state = 10; e.stT = 1.0; e.mx = tgt.h.x; e.mz = tgt.h.z; e.mr = this.final ? 7 : 5;
      this.tel({ x: r1(e.mx), z: r1(e.mz), r: e.mr, t: 1.0, kind: 'slam' });
    } else if (mv === 'ring') {
      const n = enraged ? 22 : 16;
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; this.addProj(null, e.x, e.z, Math.sin(a) * 9, Math.cos(a) * 9, e.dmg * 0.5, 4, 'orb', { r: 0.5 }); }
      this.notifyAll({ k: 'roar', id: e.id });
    } else if (mv === 'spiral') {
      e.state = 11; e.stT = enraged ? 3 : 2.2;
      this.notifyAll({ k: 'roar', id: e.id });
    } else if (mv === 'charge' || mv === 'dive') {
      e.state = 12; e.stT = 0.85; e.cx = dx / d; e.cz = dz / d;
      this.tel({ x: r1(e.x + e.cx * 7), z: r1(e.z + e.cz * 7), r: e.r + 0.6, t: 0.85, kind: 'line', a: r2(Math.atan2(e.cx, e.cz)), l: 14 });
    } else if (mv === 'bombs') {
      for (const p of this.alivePlayers().slice(0, 6)) {
        const x = p.h.x + (this.R() - 0.5) * 3, z = p.h.z + (this.R() - 0.5) * 3;
        this.zones.push({ id: this.nextId++, kind: 'bomb', x, z, r: 2.6, t: 1.1, dmg: e.dmg, owner: null, src: e });
        this.tel({ x: r1(x), z: r1(z), r: 2.6, t: 1.1, kind: 'bomb' });
      }
    } else if (mv === 'summon') {
      const types = this.final ? ['errante', 'arquero', 'espora'] : [e.type === 'bruto' ? 'errante' : e.type, 'errante'];
      const n = Math.min(10, 2 + Math.ceil(this.players.length / 2));
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; this.spawnEnemy(types[k % types.length], e.x + Math.sin(a) * (e.r + 2.5), e.z + Math.cos(a) * (e.r + 2.5)); }
      this.notifyAll({ k: 'roar', id: e.id, summon: 1 });
    }
  }

  // ---------------- proyectiles y zonas ----------------
  stepProjs(dt) {
    const alive = this.alivePlayers();
    for (const q of this.projs) {
      q.life -= dt;
      if (q.homing) {
        let best = null, bd = 9;
        for (const e of this.enemies) { if (e.dead || q.hit.has(e.id)) continue; const d = Math.hypot(e.x - q.x, e.z - q.z); if (d < bd) { bd = d; best = e; } }
        if (best) { const sp = Math.hypot(q.vx, q.vz), dx = best.x - q.x, dz = best.z - q.z, d = Math.hypot(dx, dz) || 1; q.vx += (dx / d * sp - q.vx) * Math.min(1, q.homing * dt); q.vz += (dz / d * sp - q.vz) * Math.min(1, q.homing * dt); }
      }
      q.x += q.vx * dt; q.z += q.vz * dt;
      if (q.team === 0) {
        const own = this.P.get(q.own);
        for (const e of this.enemies) {
          if (e.dead || q.hit.has(e.id) || Math.hypot(e.x - q.x, e.z - q.z) > e.r + q.r) continue;
          q.hit.add(e.id);
          const crit = own && this.R() < own.st.crit;
          const sp = Math.hypot(q.vx, q.vz) || 1;
          this.hurtEnemy(e, q.dmg * (own?.st.dmg || 1) * (crit ? 2 : 1), own, crit, q.vx / sp * q.knock, q.vz / sp * q.knock);
          if (q.pierce-- <= 0) { q.life = 0; break; }
        }
      } else {
        for (const p of alive) if (Math.hypot(p.h.x - q.x, p.h.z - q.z) < 0.5 + q.r) { this.hurtPlayer(p, q.dmg, q); q.life = 0; break; }
      }
      // obstáculos frenan los proyectiles bajos (no los orbes de jefe)
      if (q.life > 0 && q.kind !== 'orb') for (const o of this.isl.obstacles) if (o.kind !== 'tree' && Math.hypot(o.x - q.x, o.z - q.z) < o.r) { q.life = 0; break; }
    }
    this.projs = this.projs.filter((q) => q.life > 0);
  }

  stepZones(dt) {
    for (const zn of this.zones) {
      zn.t -= dt; zn.tick -= dt;
      if (zn.kind === 'bomb') { if (zn.t <= 0) this.aoe(zn.x, zn.z, zn.r, zn.dmg, zn.src); continue; }
      if (zn.tick > 0) continue;
      zn.tick = 0.5;
      const own = this.P.get(zn.owner);
      if (zn.kind === 'roots') for (const e of this.enemies) { if (!e.dead && Math.hypot(e.x - zn.x, e.z - zn.z) < zn.r + e.r) this.hurtEnemy(e, zn.dmg * (own?.st.dmg || 1) * 0.5, own, false); }
      if (zn.kind === 'heal') for (const p of this.players) {
        if (p.dead || p.gone || Math.hypot(p.h.x - zn.x, p.h.z - zn.z) > zn.r) continue;
        if (p.downed) { p.revive += 0.5 * 0.6; continue; } // la arboleda también ayuda a levantar
        p.hp = Math.min(p.st.maxHp, p.hp + zn.heal * 0.5);
      }
    }
    this.zones = this.zones.filter((z) => z.t > 0);
  }

  // ---------------- bucle ----------------
  step() {
    const dt = 1 / TICK;
    this.tick++; this.time += dt;
    if (this.over) return;
    if (this.phase === 'travel') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) this.nextIsland();
      return;
    }
    if (this.phase === 'boons') {
      this.phaseT -= dt;
      for (const b of this.bots) if (b.p.choices) this.chooseBoon(b.p, b.pickBoon(b.p.choices));
      for (const p of this.players) if (p.choices && (p.choiceT -= dt) <= 0) this.chooseBoon(p, 0);
      const pending = this.players.some((p) => p.choices && !p.gone);
      if (!pending || this.phaseT <= 0) { for (const p of this.players) if (p.choices) this.chooseBoon(p, 0); this.phase = 'travel'; this.phaseT = TRAVEL_TIME; this.notifyAll({ k: 'travel', t: TRAVEL_TIME, n: this.island + 1 }); }
      // en la fase de mejoras los jugadores pueden moverse por la isla vacía
      for (const b of this.bots) b.update(dt);
      return;
    }
    this.runT += dt; this.islandT += dt;
    // altares para los bots y mejoras personales pendientes
    for (const p of this.players) if (p.choices && p.bot) this.chooseBoon(p, this.bots.find((b) => b.p === p)?.pickBoon(p.choices) ?? 0);
    // héroes: enfriamientos, regeneración, escudo, sangrado y reanimación
    for (const p of this.players) {
      if (p.gone) continue;
      for (const k of ['p', 's', 'u']) p.cd[k] = Math.max(0, p.cd[k] - dt);
      if (p.downed) {
        p.downT -= dt;
        // un compañero cerca te levanta
        const helper = this.alivePlayers().some((q) => Math.hypot(q.h.x - p.h.x, q.h.z - p.h.z) < 2.8);
        if (helper) p.revive += dt; else p.revive = Math.max(0, p.revive - dt * 0.5);
        if (p.revive >= REVIVE_TIME) {
          p.downed = false; p.hp = p.st.maxHp * 0.4; p.h.iT = 1.2;
          const by = this.alivePlayers().find((q) => q !== p && Math.hypot(q.h.x - p.h.x, q.h.z - p.h.z) < 2.8); if (by) by.stats.revives++;
          this.notifyAll({ k: 'up', s: p.slot });
        } else if (p.downT <= 0) { p.downed = false; p.dead = true; this.notifyAll({ k: 'dead', s: p.slot }); }
        continue;
      }
      if (p.dead) continue;
      if (p.st.regen) p.hp = Math.min(p.st.maxHp, p.hp + p.st.regen * dt);
      if (p.st.shield && this.time - p.lastHurtT > 4) p.shield = Math.min(p.st.shield, p.shield + dt * 10);
      p.h.iT = Math.max(0, p.h.iT - dt);
    }
    for (const b of this.bots) b.update(dt);
    if (this.phase === 'explore' || this.phase === 'guardian') this.director(dt);
    this.stepEnemies(dt);
    this.stepProjs(dt);
    this.stepZones(dt);
    if (this.tick % 15 === 0) this.tels = this.tels.filter((t) => t.until > this.time);
    // derrota: nadie en pie
    const standing = this.players.filter((p) => !p.gone && !p.downed && !p.dead);
    if (!standing.length) this.lose();
  }

  win() { if (this.over) return; this.over = true; this.result = 'win'; this.winners = { teams: [0], reason: 'titan' }; this.notifyAll({ k: 'win' }); }
  lose() { if (this.over) return; this.over = true; this.result = 'lose'; this.winners = { teams: [], reason: 'caida' }; this.notifyAll({ k: 'lose' }); }

  eliminate(p) { p.gone = true; p.eliminated = true; p.downed = false; p.dead = true; this.notifyAll({ k: 'left', s: p.slot }); }

  // ---------------- red ----------------
  initFor(pid) {
    return {
      kind: 'coop', you: pid, total: this.total, island: this.island, seed: this.islandSeed, phase: this.phase,
      players: this.players.map((p) => ({ id: p.id, name: p.name, color: p.color, bot: !!p.bot, slot: p.slot, hk: p.hk, boons: p.boons, x: r2(p.h.x), z: r2(p.h.z) })),
      guardian: this.guardian ? { id: this.guardian.id, name: this.guardian.name, titan: this.final } : null,
    };
  }

  snapshotFor(pid) {
    const me = this.P.get(pid);
    const coef = this.coef();
    return {
      t: 's', time: Math.round(this.time * 1000) / 1000, ph: this.phase, pt: r1(this.phaseT), run: Math.round(this.runT), coef: r2(coef), dn: diffName(coef),
      g: this.guardian ? [this.guardian.id, Math.max(0, Math.round((this.guardian.hp / this.guardian.maxHp) * 1000))] : null,
      p: this.players.map((p) => [p.slot, r2(p.h.x), r2(p.h.z), r2(p.h.face), Math.round(p.hp), Math.round(p.st.maxHp), Math.round(p.shield), (p.downed ? 1 : 0) | (p.dead ? 2 : 0) | (p.h.iT > 0 ? 4 : 0) | (p.gone ? 8 : 0), Math.round((p.revive / REVIVE_TIME) * 100), p.stats.kills]),
      e: this.enemies.map((e) => [e.id, e.ti, r1(e.x), r1(e.z), r2(e.face), Math.max(1, Math.round((e.hp / e.maxHp) * 100)), (e.stun > 0 ? 1 : 0) | (e.state ? 2 : 0) | (e.spawnT > 0 ? 4 : 0) | (e.boss ? 8 : 0), e.boss ? e.scale : 1]),
      q: this.projs.map((q) => [q.id, q.kind, r1(q.x), r1(q.z), r1(q.vx), r1(q.vz)]),
      me: me ? [r2(me.cd.p), r2(me.cd.s), r2(me.cd.u), me.h.dashes, me.h.dashMax] : null,
      ev: this.takeEvents(pid),
    };
  }

  summary() {
    return {
      kind: 'coop', winners: this.winners, result: this.result, island: this.island, total: this.total, time: Math.round(this.runT),
      players: this.players.map((p) => ({ id: p.id, name: p.name, team: 0, color: p.color, bot: !!p.bot, account: p.account, faction: p.faction, hk: p.hk, stats: { ...p.stats, dmg: Math.round(p.stats.dmg) }, boons: p.boons })),
    };
  }
}

function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
