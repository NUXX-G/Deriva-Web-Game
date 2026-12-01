// =====================================================================
//  DUELO - Partida en el servidor
//  Modelo de red (estilo shooter competitivo):
//   - cada cliente simula SU movimiento (respuesta inmediata) y manda su
//     estado ~30 veces/s; el servidor lo valida con un presupuesto de
//     distancia (velocidad máxima + empujones + plataformas).
//   - disparos: el servidor comprueba arma, cadencia, munición y origen y
//     resuelve los impactos con compensación de lag (rebobina a los demás
//     al instante que veía el que dispara, con un límite).
//   - proyectiles, explosiones, patadas, armas del suelo y muertes: todo
//     en el servidor.
//  Modos: 'rondas' (todos contra todos, último en pie), 'equipos' (dos
//  equipos a rondas) y 'caos' (reaparición, gana quien más bajas haga).
// =====================================================================
import { GAMES } from '../../shared/games.js';
import { generateMap } from '../../shared/duel/map.js';
import { MV, newMover, stepMover, rayMap, rayBox, hitboxes, lookDir, eyeOf, freeAt, supportAt } from '../../shared/duel/move.js';
import { WEAPONS, THROWN, PICKABLE, damageAt, spreadDir } from '../../shared/duel/weapons.js';
import { DuelBot } from './DuelBot.js';

const PRE = 2.6;        // cuenta atrás antes de cada ronda
const POST = 3.6;       // pausa tras cada ronda
const STORM_AT = 50;    // la tormenta de éter empieza a los 50 s de ronda
const HIST = 48;        // historial de posiciones (0,8 s a 60 Hz)
const MAX_REWIND = 0.35;
const CAOS_TIME = 180, RESPAWN_T = 2.4, PICK_RESPAWN = 14;
const ROUNDS = { corto: 3, normal: 5, largo: 7 };

// pesos de aparición de armas (las potentes, más raras)
function pickWeapon(R) {
  const tot = PICKABLE.reduce((s, w) => s + (WEAPONS[w].weight || 2), 0);
  let r = R() * tot;
  for (const w of PICKABLE) { r -= WEAPONS[w].weight || 2; if (r <= 0) return w; }
  return 1;
}
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export class DuelGame {
  constructor({ players, mode, seed, options = {} }) {
    this.kind = 'duel';
    this.tickRate = 60;
    this.snapEvery = 3;
    this.modeDef = GAMES.duel.modes[mode] || GAMES.duel.modes.rondas;
    this.modeKey = this.modeDef.key;
    this.teams = this.modeKey === 'equipos';
    this.caos = this.modeKey === 'caos';
    this.target = ROUNDS[options.rounds] || ROUNDS.normal;
    this.maxRounds = this.target * 2 + 2; // en todos contra todos con mucha gente, la partida no se eterniza
    this.themeOpt = options.theme || 'azar';
    this.seed = seed;
    this.R = rng(seed);
    this.tick = 0; this.time = 0; this.over = false; this.winners = null;
    this.events = new Map();
    this.nextId = 1;
    this.players = players.map((p, i) => ({
      id: p.id, name: p.name, color: p.color, faction: p.faction, account: p.account || null, bot: p.bot || null, slot: i,
      team: this.teams ? i % 2 : i,
      m: newMover(0, 0, 0), hp: 100, alive: false, w: 0, ammo: 0, lastFire: -9, fireBudget: 0, lastHitBy: null, lastHitT: -9,
      hist: [], budget: 0, lastUpdate: null, kbBonus: 0, respawnT: 0, crouch: false,
      stats: { kills: 0, deaths: 0, rounds: 0, dmg: 0, heads: 0 },
    }));
    this.P = new Map(this.players.map((p) => [p.id, p]));
    this.teamWins = [0, 0];
    this.round = 0;
    this.projs = [];
    this.pickups = [];
    this.bots = this.players.filter((p) => p.bot).map((p) => new DuelBot(this, p));
    this.newRound();
    if (this.caos) this.endAt = PRE + CAOS_TIME;
  }

  notify(pid, ev) { if (!this.events.has(pid)) this.events.set(pid, []); this.events.get(pid).push(ev); }
  notifyAll(ev, except) { for (const p of this.players) if (p.id !== except) this.notify(p.id, ev); }
  takeEvents(pid) { const e = this.events.get(pid) || []; this.events.set(pid, []); return e; }

  // ---------------- rondas ----------------
  newRound() {
    this.round++;
    const themes = ['forja', 'espesura', 'alados'];
    const theme = themes.includes(this.themeOpt) ? this.themeOpt : themes[Math.floor(this.R() * 3)];
    this.mapSeed = (this.seed + this.round * 7919) >>> 0;
    this.map = generateMap(this.mapSeed, theme, this.players.length);
    this.phase = 'pre'; this.phaseT = PRE; this.roundT = 0; this.storm = 0; this.lastDmgT = this.time + PRE; this.botsOnlyT = 0; this.skipReq = false;
    this.projs = [];
    // armas en el suelo
    const RW = rng(this.mapSeed + 5);
    this.pickups = this.map.weaponSpots.map((s) => ({ id: this.nextId++, w: pickWeapon(RW), ammo: null, x: s[0], y: s[1], z: s[2], taken: false, back: 0 }));
    for (const k of this.pickups) k.ammo = WEAPONS[k.w].ammo;
    // apariciones (en equipos, cada equipo en un lado del mapa)
    const sp = this.map.spawns.slice();
    let order = this.players.map((p) => p);
    if (this.teams) { sp.sort((a, b) => a[0] - b[0]); order = [...this.players.filter((p) => p.team === 0), ...this.players.filter((p) => p.team === 1)]; }
    else order.sort(() => this.R() - 0.5);
    const spawns = {};
    order.forEach((p, i) => {
      if (p.gone) { p.alive = false; return; }
      const s = sp[i % sp.length];
      const yaw = Math.atan2(s[0], s[2]); // mirando al centro
      this.spawn(p, s[0], s[1] + 0.02, s[2], yaw);
      spawns[p.slot] = [round2(s[0]), round2(s[1] + 0.02), round2(s[2]), round2(yaw)];
    });
    for (const b of this.bots) b.newRound();
    this.notifyAll({ k: 'round', n: this.round, seed: this.mapSeed, theme, spawns, pickups: this.pickups.map(pickView), score: this.scoreView(), pre: PRE });
  }

  spawn(p, x, y, z, yaw) {
    p.m = newMover(x, y, z, yaw); p.m.ground = true;
    p.hp = 100; p.alive = true; p.w = 0; p.ammo = 0; p.lastFire = -9; p.lastHitBy = null; p.hist = [];
    p.fireBudget = 1; p.lastFireT = this.time;
    p.budget = 0; p.lastUpdate = null; p.kbBonus = 0; p.fixT = this.time;
  }

  // un jugador abandona: cae y no vuelve a aparecer
  eliminate(p, why) {
    p.gone = true; p.eliminated = true;
    if (p.alive) this.die(p, null, -1, 'left');
    this.notifyAll({ k: 'left', s: p.slot, why });
  }

  scoreView() {
    return this.teams ? { teams: this.teamWins.slice(), target: this.target } : { target: this.target, caos: this.caos, round: this.round, max: this.maxRounds };
  }

  aliveSides() {
    const s = new Set();
    for (const p of this.players) if (p.alive) s.add(p.team);
    return s;
  }

  endRound(forced = null) {
    this.phase = 'post'; this.phaseT = POST; this.botsOnlyT = 0; this.skipReq = false;
    const sides = this.aliveSides();
    let win = null;
    if (forced != null || sides.size === 1) {
      win = forced != null ? forced : [...sides][0];
      if (this.teams) this.teamWins[win]++;
      else for (const p of this.players) if (p.team === win) p.stats.rounds++;
    }
    const top = this.teams ? Math.max(...this.teamWins) : Math.max(...this.players.map((p) => p.stats.rounds));
    const last = forced != null ? this.players.filter((p) => p.alive && p.team === forced).sort((a, b) => b.hp - a.hp)[0] : this.players.find((p) => p.alive);
    this.notifyAll({ k: 'rend', win, slot: !this.teams && last ? last.slot : -1, score: this.scoreView(), rounds: this.players.map((p) => p.stats.rounds), final: top >= this.target || (!this.teams && this.round >= this.maxRounds) });
    if (top >= this.target || (!this.teams && this.round >= this.maxRounds)) this.matchOver = true;
  }

  // ---------------- órdenes ----------------
  command(pid, c) {
    const p = this.P.get(pid);
    if (!p || p.bot || !c || typeof c !== 'object') return;
    if (c.k === 'st') this.applyState(p, c);
    else if (c.k === 'fire') this.fire(p, c);
    else if (c.k === 'throw') this.throwWeapon(p, c);
    else if (c.k === 'use') this.use(p);
    else if (c.k === 'skip' && !p.alive && this.phase === 'fight') this.skipReq = true;
  }

  applyState(p, c) {
    if (!p.alive) return;
    const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
    const m = p.m;
    const now = this.time;
    if (this.phase === 'pre') { m.yaw = num(c.yaw, m.yaw); m.pitch = clampP(num(c.pitch, m.pitch)); return; } // quietos en la cuenta atrás
    // presupuesto: velocidad máxima (incluye plataformas y propulsor) + empujones recibidos
    const vmax = 40;
    p.budget = Math.min(vmax * 0.6 + p.kbBonus, (p.budget ?? 0) + vmax * Math.max(0, now - (p.lastUpdate ?? now)) + p.kbBonus);
    p.kbBonus = 0;
    p.lastUpdate = now;
    let x = num(c.x, m.x), y = num(c.y, m.y), z = num(c.z, m.z);
    let dx = x - m.x, dy = y - m.y, dz = z - m.z;
    const d = Math.hypot(dx, dy, dz);
    let over = false;
    if (d > p.budget + 0.05) {
      // demasiado rápido: se avanza solo lo permitido (y esa posición también se valida)
      const k = p.budget / d;
      dx *= k; dy *= k; dz *= k; x = m.x + dx; y = m.y + dy; z = m.z + dz;
      over = true;
    }
    p.budget = Math.max(0, p.budget - Math.min(d, p.budget));
    const h = (c.f | 0) & 1 ? MV.H_CROUCH : MV.H;
    // altura extra declarada por el cliente (salto de pared / encaramarse): solo cuenta si de
    // verdad hay una pared o un borde al alcance; con tope por mensaje
    // Tope TOTAL entre apoyos verificados por el servidor (2 saltos de pared + 1 encaramada) y
    // solo pegado a una pared de verdad (a ~30 cm del cuerpo), no por mensaje.
    const rc = Math.max(0, num(c.rc, 0));
    if (rc > 0) {
      const RC_MAX = MV.WALLJUMPS * ((MV.WALLJUMP * MV.WALLJUMP) / (2 * MV.G) + 0.3) + MV.MANTLE + 0.6;
      const reach = MV.HALF + 0.3;
      // a un lado (el centro fuera de su planta) y por encima de los pies: el suelo no cuenta como pared
      const wall = this.map.boxes.some((b) => m.x + reach > b[0] && m.x - reach < b[3] && m.z + reach > b[2] && m.z - reach < b[5] && !(m.x > b[0] && m.x < b[3] && m.z > b[2] && m.z < b[5]) && b[4] > m.y + 0.3 && b[1] < m.y + 2.4);
      if (wall) { const add = Math.min(rc, RC_MAX - (p.airCredit || 0)); if (add > 0) { p.airCredit = (p.airCredit || 0) + add; p.riseBonus = (p.riseBonus || 0) + add; } }
    }
    let ok = freeAt(this.map, x, y + 0.03, z, h - 0.06); // no se puede estar dentro de una caja
    if (ok) {
      // altura ganada desde el último apoyo: salto, plataformas, propulsor y empujones tienen su margen
      for (const pad of this.map.pads) if (Math.abs(m.x - pad.x) < pad.r + 0.6 && Math.abs(m.z - pad.z) < pad.r + 0.6 && Math.abs(m.y - pad.y) < 1) p.riseBonus = Math.max(p.riseBonus || 0, (pad.v[1] * pad.v[1]) / (2 * MV.G) + 1);
      const onGround = supportAt(this.map, x, y, z); // toda la planta del pie, no solo el centro
      const rise = onGround ? 0 : (p.rise || 0) + Math.max(0, dy);
      if (rise > 1.9 + (p.riseBonus || 0)) ok = false;
      else { p.rise = rise; if (onGround) { p.riseBonus = 0; p.airCredit = 0; } }
    }
    if (ok) { m.x = x; m.y = y; m.z = z; }
    if (!ok || over) this.fix(p);
    m.vx = clampV(num(c.vx, 0)); m.vy = clampV(num(c.vy, 0)); m.vz = clampV(num(c.vz, 0));
    m.yaw = num(c.yaw, m.yaw); m.pitch = clampP(num(c.pitch, m.pitch));
    const fl = c.f | 0;
    m.crouch = !!(fl & 1); m.slide = fl & 2 ? 0.1 : 0; m.ground = !!(fl & 4);
    p.crouch = m.crouch;
  }

  fix(p) {
    const m = p.m;
    if (this.time - (p.fixT || 0) > 0.2) { p.fixT = this.time; this.notify(p.id, { k: 'fix', x: round2(m.x), y: round2(m.y), z: round2(m.z) }); }
  }

  // posición de los demás en el instante vt (compensación de lag)
  posAt(q, vt) {
    if (!q.hist.length) return [q.m.x, q.m.y, q.m.z, q.m.crouch];
    const h = q.hist;
    if (vt >= h[h.length - 1][0]) { const e = h[h.length - 1]; return [e[1], e[2], e[3], e[4]]; }
    for (let i = h.length - 1; i > 0; i--) {
      const a = h[i - 1], b = h[i];
      if (vt >= a[0]) { const t = (vt - a[0]) / Math.max(1e-6, b[0] - a[0]); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t, t < 0.5 ? a[4] : b[4]]; }
    }
    const e = h[0]; return [e[1], e[2], e[3], e[4]];
  }

  canHurt(a, b) { return a !== b && b.alive && (!this.teams || a.team !== b.team); }

  fire(p, c) {
    if (!p.alive || this.phase !== 'fight') return;
    const W = WEAPONS[c.w | 0];
    if (!W || W.id !== p.w && W.id !== 0) return;
    const now = this.time;
    // cadencia con algo de tolerancia por el jitter de red (presupuesto de disparos)
    p.fireBudget = Math.min(2, p.fireBudget + (now - (p.lastFireT ?? now)) / W.rof);
    p.lastFireT = now;
    if (p.fireBudget < 0.7) return;
    p.fireBudget -= 1;
    if (W.id !== 0) { if (p.ammo <= 0) return; p.ammo--; }
    const m = p.m;
    const eye = [m.x, m.y + eyeOf(m), m.z];
    let o = Array.isArray(c.o) && c.o.length === 3 && c.o.every(Number.isFinite) ? c.o : eye;
    const od = Math.hypot(o[0] - eye[0], o[1] - eye[1], o[2] - eye[2]);
    if (od > 1.0 || (od > 0.05 && rayMap(this.map, eye[0], eye[1], eye[2], (o[0] - eye[0]) / od, (o[1] - eye[1]) / od, (o[2] - eye[2]) / od, od) < od)) o = eye;
    let d = Array.isArray(c.d) && c.d.length === 3 && c.d.every(Number.isFinite) ? c.d : lookDir(m.yaw, m.pitch);
    const dl = Math.hypot(...d) || 1; d = d.map((v) => v / dl);
    const vt = typeof c.vt === 'number' ? Math.max(now - MAX_REWIND, Math.min(now, c.vt)) : now;
    const seq = (c.seq | 0) & 0xffff;
    this.shoot(p, W, o, d, vt, seq);
  }

  // dispara (humanos y bots comparten esto)
  shoot(p, W, o, d, vt, seq) {
    const ends = [];
    if (W.kind === 'melee') this.kick(p, W, o, d, vt);
    else if (W.kind === 'hit') {
      const n = W.pellets || 1;
      const hitsBy = new Map();
      for (let i = 0; i < n; i++) {
        const dir = spreadDir(d, W.spread, seq, i);
        const dm = rayMap(this.map, o[0], o[1], o[2], dir[0], dir[1], dir[2], W.range);
        let best = dm, who = null, head = false;
        for (const q of this.players) {
          if (!this.canHurt(p, q)) continue;
          const [qx, qy, qz, qc] = q.bot ? this.posAt(q, vt) : this.posAt(q, vt);
          for (const hb of hitboxes(qx, qy, qz, qc)) {
            const t = rayBox(o[0], o[1], o[2], dir[0], dir[1], dir[2], ...hb.b, best);
            if (t < best) { best = t; who = q; head = hb.head; }
          }
        }
        ends.push([round2(o[0] + dir[0] * best), round2(o[1] + dir[1] * best), round2(o[2] + dir[2] * best), who ? 1 : best < W.range ? 0 : -1]);
        if (who) {
          const h = hitsBy.get(who) || { dmg: 0, head: false, dist: best };
          h.dmg += damageAt(W, best, head); h.head = h.head || head; hitsBy.set(who, h);
        }
      }
      for (const [q, h] of hitsBy) this.damage(q, h.dmg, p, W.id, h.head, d, W.knock * (W.pellets ? Math.min(1, h.dmg / 60) * 3 : 1));
    } else {
      this.projs.push({ id: this.nextId++, owner: p.id, w: W.id, x: o[0] + d[0] * 0.6, y: o[1] + d[1] * 0.6, z: o[2] + d[2] * 0.6, vx: d[0] * W.speed, vy: d[1] * W.speed, vz: d[2] * W.speed, grav: W.grav, life: 4, thrown: false });
    }
    this.notifyAll({ k: 'shot', s: p.slot, w: W.id, o: o.map(round2), e: ends }, p.bot ? null : p.id);
  }

  kick(p, W, o, d, vt) {
    for (const q of this.players) {
      if (!this.canHurt(p, q)) continue;
      const [qx, qy, qz, qc] = this.posAt(q, vt);
      const cx = qx - o[0], cy = qy + (qc ? 0.6 : 0.9) - o[1], cz = qz - o[2];
      const dist = Math.hypot(cx, cy, cz);
      if (dist > W.range + 0.4) continue;
      if ((cx * d[0] + cy * d[1] + cz * d[2]) / (dist || 1) < 0.55) continue;
      if (rayMap(this.map, o[0], o[1], o[2], cx / dist, cy / dist, cz / dist, dist) < dist - 0.3) continue;
      const kd = [d[0], Math.max(0.35, d[1] + 0.35), d[2]];
      this.damage(q, W.dmg, p, W.id, false, kd, W.knock);
    }
  }

  throwWeapon(p) {
    if (!p.alive || this.phase !== 'fight' || p.w === 0) return;
    const m = p.m;
    const d = lookDir(m.yaw, m.pitch);
    const o = [m.x, m.y + eyeOf(m) - 0.15, m.z];
    this.projs.push({ id: this.nextId++, owner: p.id, w: p.w, x: o[0] + d[0] * 0.5, y: o[1] + d[1] * 0.5, z: o[2] + d[2] * 0.5, vx: d[0] * THROWN.speed + m.vx * 0.5, vy: d[1] * THROWN.speed + 2.5, vz: d[2] * THROWN.speed + m.vz * 0.5, grav: THROWN.grav, life: 3, thrown: true });
    p.w = 0; p.ammo = 0;
    this.notifyAll({ k: 'throw', s: p.slot });
  }

  use(p) {
    // cambiar el arma por la del suelo más cercana
    if (!p.alive || this.phase === 'pre') return;
    const k = this.nearPickup(p, 2.2);
    if (!k) return;
    if (p.w) this.dropAt(p, k.x, k.y, k.z);
    this.take(p, k);
  }

  nearPickup(p, r) {
    let best = null, bd = r;
    for (const k of this.pickups) {
      if (k.taken) continue;
      const d = Math.hypot(k.x - p.m.x, k.z - p.m.z);
      if (d < bd && Math.abs(k.y - p.m.y) < 1.6) { bd = d; best = k; }
    }
    return best;
  }
  take(p, k) {
    k.taken = true; k.back = this.caos && !k.dropped ? PICK_RESPAWN : 0;
    p.w = k.w; p.ammo = k.ammo;
    this.notifyAll({ k: 'pick', id: k.id, s: p.slot, w: k.w, a: k.ammo });
  }
  dropAt(p, x, y, z) {
    if (!p.w || p.ammo <= 0) return;
    const k = { id: this.nextId++, w: p.w, ammo: p.ammo, x, y, z, taken: false, back: 0, dropped: true };
    this.pickups.push(k);
    this.notifyAll({ k: 'drop', p: pickView(k) });
    p.w = 0; p.ammo = 0;
  }

  // daño y empujón
  damage(q, dmg, by, w, head, dir, knock) {
    if (!q.alive || dmg <= 0 && !knock) return;
    if (dmg > 0) this.lastDmgT = this.time;
    if (by && by !== q) { q.lastHitBy = by.id; q.lastHitT = this.time; }
    if (knock) {
      const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      const kv = [dir[0] / l * knock, Math.max(dir[1] / l * knock, knock * 0.25), dir[2] / l * knock];
      if (q.bot) { q.m.vx += kv[0]; q.m.vy += kv[1]; q.m.vz += kv[2]; q.m.ground = false; }
      else { this.notify(q.id, { k: 'kb', v: kv.map(round2) }); q.kbBonus += knock * 1.4 + 4; q.riseBonus = (q.riseBonus || 0) + (kv[1] * kv[1]) / (2 * MV.G) + 1.5; }
    }
    if (dmg <= 0) return;
    dmg = Math.round(dmg);
    q.hp -= dmg;
    if (by && by !== q) { by.stats.dmg += dmg; this.notify(by.id, { k: 'hit', s: q.slot, d: dmg, h: head ? 1 : 0, kill: q.hp <= 0 ? 1 : 0 }); }
    this.notify(q.id, { k: 'hurt', d: dmg, from: by && by !== q ? [round2(by.m.x), round2(by.m.z)] : null, hp: Math.max(0, q.hp) });
    if (q.hp <= 0) this.die(q, by, w, head ? 'head' : 'shot');
  }

  die(q, by, w, how) {
    if (!q.alive) return;
    q.alive = false; q.hp = 0; q.stats.deaths++;
    // si cae al abismo tras un golpe reciente, la baja es de quien le golpeó
    if ((how === 'fall' || how === 'storm') && q.lastHitBy && this.time - q.lastHitT < 5) { by = this.P.get(q.lastHitBy); if (how === 'fall') how = 'push'; }
    if (by && by !== q && (!this.teams || by.team !== q.team)) { by.stats.kills++; if (how === 'head') by.stats.heads++; }
    // suelta el arma (con munición) donde muere, si no ha caído al vacío
    if (how !== 'fall' && how !== 'push' && q.w && q.ammo > 0) this.dropAt(q, q.m.x, q.m.y + 0.1, q.m.z);
    q.w = 0; q.ammo = 0;
    this.notifyAll({ k: 'kill', v: q.slot, by: by && by !== q ? by.slot : -1, w: w ?? -1, how, at: [round2(q.m.x), round2(q.m.y), round2(q.m.z)] });
    if (this.caos) q.respawnT = RESPAWN_T;
  }

  explode(x, y, z, W, owner) {
    const by = this.P.get(owner);
    for (const q of this.players) {
      if (!q.alive) continue;
      const cx = q.m.x - x, cy = q.m.y + 0.9 - y, cz = q.m.z - z;
      const dist = Math.hypot(cx, cy, cz);
      if (dist > W.radius) continue;
      const f = 1 - dist / W.radius;
      const self = by === q;
      if (!self && by && !this.canHurt(by, q)) continue;
      // línea de visión (las paredes cubren)
      if (dist > 0.5 && rayMap(this.map, x, y, z, cx / dist, cy / dist, cz / dist, dist) < dist - 0.4) continue;
      const dmg = W.dmg * (0.3 + 0.7 * f) * (self ? 0.3 : 1);
      const dir = dist > 0.1 ? [cx / dist, cy / dist + 0.4, cz / dist] : [0, 1, 0];
      this.damage(q, dmg, by, W.id, false, dir, W.knock * (0.4 + 0.6 * f) * (self ? W.selfKnock || 1 : 1));
    }
    this.notifyAll({ k: 'boom', x: round2(x), y: round2(y), z: round2(z), r: W.radius, w: W.id });
  }

  stepProjs(dt) {
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const pr = this.projs[i];
      pr.life -= dt;
      pr.vy -= pr.grav * dt;
      const sp = Math.hypot(pr.vx, pr.vy, pr.vz), step = sp * dt;
      const dx = pr.vx / sp, dy = pr.vy / sp, dz = pr.vz / sp;
      const W = WEAPONS[pr.w];
      const owner = this.P.get(pr.owner);
      // jugadores
      let best = rayMap(this.map, pr.x, pr.y, pr.z, dx, dy, dz, step), who = null, head = false;
      const wall = best < step;
      for (const q of this.players) {
        if (!q.alive || q.id === pr.owner || (owner && !this.canHurt(owner, q))) continue;
        for (const hb of hitboxes(q.m.x, q.m.y, q.m.z, q.m.crouch)) {
          const b = hb.b, pad = pr.thrown ? 0.15 : 0.05;
          const t = rayBox(pr.x, pr.y, pr.z, dx, dy, dz, b[0] - pad, b[1] - pad, b[2] - pad, b[3] + pad, b[4] + pad, b[5] + pad, best);
          if (t < best) { best = t; who = q; head = hb.head; }
        }
      }
      const hx = pr.x + dx * Math.min(best, step), hy = pr.y + dy * Math.min(best, step), hz = pr.z + dz * Math.min(best, step);
      if (who || wall || pr.life <= 0 || pr.y < MV.KILL_Y) {
        this.projs.splice(i, 1);
        if (pr.thrown) {
          if (who) this.damage(who, THROWN.dmg, owner, pr.w, false, [dx, 0.3, dz], THROWN.knock);
          this.notifyAll({ k: 'pimp', id: pr.id, x: round2(hx), y: round2(hy), z: round2(hz), t: 1, hit: who ? 1 : 0 });
        } else if (W.radius) this.explode(hx - dx * 0.2, hy - dy * 0.2, hz - dz * 0.2, W, pr.owner);
        else {
          if (who) this.damage(who, damageAt(W, 0, head), owner, W.id, head, [dx, dy, dz], W.knock);
          this.notifyAll({ k: 'pimp', id: pr.id, x: round2(hx), y: round2(hy), z: round2(hz), t: 0, hit: who ? 1 : 0 });
        }
        continue;
      }
      pr.x = hx; pr.y = hy; pr.z = hz;
    }
  }

  // ---------------- simulación ----------------
  step() {
    const dt = 1 / this.tickRate;
    this.tick++; this.time += dt;
    if (this.over) return;

    if (this.phase === 'pre') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.phase = 'fight'; this.notifyAll({ k: 'go' }); }
    } else if (this.phase === 'fight') {
      this.roundT += dt;
      // nadie se hace daño en 20 s: la tormenta llega antes y obliga a pelear
      if (!this.caos && this.roundT > 12 && this.time - (this.lastDmgT ?? 0) > 20 && this.roundT < STORM_AT) this.roundT = STORM_AT;
      if (!this.caos && this.roundT > STORM_AT) {
        const was = this.storm; this.storm = Math.min(30, 4 + (this.roundT - STORM_AT) * 0.6);
        if (!was) this.notifyAll({ k: 'storm' });
      }
    } else if (this.phase === 'post') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) {
        if (this.matchOver) { this.end(); return; }
        this.newRound();
      }
    }

    // bots
    for (const b of this.bots) b.update(dt);

    for (const p of this.players) {
      if (!p.alive) {
        if (this.caos && !p.gone && this.phase === 'fight' && (p.respawnT -= dt) <= 0) this.respawnCaos(p);
        continue;
      }
      const m = p.m;
      // historial para la compensación de lag
      p.hist.push([this.time, m.x, m.y, m.z, m.crouch]);
      if (p.hist.length > HIST) p.hist.shift();
      // caída al abismo
      if (m.y < MV.KILL_Y) { this.die(p, null, -1, 'fall'); continue; }
      // tormenta de éter
      if (this.storm && this.phase === 'fight') {
        p.stormAcc = (p.stormAcc || 0) + this.storm * dt;
        if (p.stormAcc >= 5) { const d = Math.floor(p.stormAcc); p.stormAcc -= d; p.hp -= d; this.notify(p.id, { k: 'hurt', d, from: null, hp: Math.max(0, p.hp), storm: 1 }); if (p.hp <= 0) this.die(p, null, -1, 'storm'); }
      }
      // recoger armas al pasar por encima con las manos vacías
      if (p.alive && p.w === 0 && this.phase !== 'pre') { const k = this.nearPickup(p, 1.3); if (k) this.take(p, k); }
    }
    // reaparición de armas (caos)
    if (this.caos) for (const k of this.pickups) if (k.taken && k.back > 0 && (k.back -= dt) <= 0) { k.taken = false; k.w = pickWeapon(this.R); k.ammo = WEAPONS[k.w].ammo; this.notifyAll({ k: 'drop', p: pickView(k) }); }
    if (this.phase === 'fight') this.stepProjs(dt);

    // fin de ronda / partida
    if (this.phase === 'fight') {
      if (this.caos) {
        if (this.time >= this.endAt) this.end();
      } else if (this.aliveSides().size <= 1) this.endRound();
      else {
        // solo quedan bots vivos: a los 3 s (o al pulsar Intro) se reparten la ronda
        const humans = this.players.filter((p) => !p.bot && !p.gone);
        if (humans.length && !humans.some((p) => p.alive)) {
          if (!this.botsOnlyT) this.notifyAll({ k: 'botsonly', t: 3 });
          this.botsOnlyT = (this.botsOnlyT || 0) + 1 / this.tickRate;
          if (this.botsOnlyT > 3 || this.skipReq) {
            const by = new Map();
            for (const p of this.players) if (p.alive) { const s = by.get(p.team) || { n: 0, hp: 0 }; s.n++; s.hp += p.hp; by.set(p.team, s); }
            let win = null, best = null;
            for (const [t, s] of by) if (!best || s.n > best.n || (s.n === best.n && s.hp > best.hp)) { best = s; win = t; }
            this.endRound(win);
          }
        } else this.botsOnlyT = 0;
      }
    }
  }

  respawnCaos(p) {
    // el punto de aparición más alejado de los enemigos vivos
    let best = this.map.spawns[0], bd = -1;
    for (const s of this.map.spawns) {
      let dmin = Infinity;
      for (const q of this.players) if (q.alive && q !== p) dmin = Math.min(dmin, Math.hypot(q.m.x - s[0], q.m.z - s[2]));
      if (dmin > bd) { bd = dmin; best = s; }
    }
    const yaw = Math.atan2(best[0], best[2]);
    this.spawn(p, best[0], best[1] + 0.02, best[2], yaw);
    this.notifyAll({ k: 'resp', s: p.slot, at: [round2(best[0]), round2(best[1] + 0.02), round2(best[2]), round2(yaw)] });
  }

  end() {
    if (this.over) return;
    this.over = true;
    let teams;
    if (this.teams) teams = [this.teamWins[0] >= this.teamWins[1] ? 0 : 1];
    else {
      const key = this.caos ? (p) => p.stats.kills * 1000 - p.stats.deaths : (p) => p.stats.rounds * 1000 + p.stats.kills;
      const best = [...this.players].sort((a, b) => key(b) - key(a))[0];
      teams = best ? [best.team] : [];
    }
    this.winners = { teams, reason: this.caos ? 'bajas' : 'rondas' };
  }

  // ---------------- red ----------------
  initFor(pid) {
    return {
      kind: 'duel', you: pid, mode: this.modeKey, target: this.target, teams: this.teams, caos: this.caos, time: this.time,
      players: this.players.map((p) => ({ id: p.id, name: p.name, color: p.color, bot: !!p.bot, slot: p.slot, team: p.team, faction: p.faction })),
      round: { n: this.round, seed: this.mapSeed, theme: this.map.theme, spawns: Object.fromEntries(this.players.map((p) => [p.slot, [round2(p.m.x), round2(p.m.y), round2(p.m.z), round2(p.m.yaw)]])), pickups: this.pickups.filter((k) => !k.taken).map(pickView), score: this.scoreView(), pre: this.phase === 'pre' ? this.phaseT : 0 },
      phase: this.phase,
    };
  }

  snapshotFor(pid) {
    const me = this.P.get(pid);
    const r2 = round2;
    return {
      t: 's', tick: this.tick, time: Math.round(this.time * 1000) / 1000, ph: this.phase === 'pre' ? 0 : this.phase === 'fight' ? 1 : 2,
      pt: Math.round(Math.max(0, this.phaseT) * 10) / 10, rt: Math.round(this.roundT * 10) / 10, storm: this.storm ? 1 : 0,
      left: this.caos ? Math.max(0, Math.round(this.endAt - this.time)) : -1,
      p: this.players.map((p) => [p.slot, r2(p.m.x), r2(p.m.y), r2(p.m.z), r2(p.m.yaw), r2(p.m.pitch),
        (p.alive ? 1 : 0) | (p.m.crouch ? 2 : 0) | (p.m.slide > 0 ? 4 : 0) | (p.m.ground ? 8 : 0), Math.max(0, Math.round(p.hp)), p.w, p.stats.kills, p.stats.rounds, r2(p.m.vx), r2(p.m.vy), r2(p.m.vz), p.stats.deaths]),
      pr: this.projs.map((q) => [q.id, q.w, r2(q.x), r2(q.y), r2(q.z), r2(q.vx), r2(q.vy), r2(q.vz), q.thrown ? 1 : 0, this.P.get(q.owner)?.slot ?? -1]),
      me: me ? [me.w, me.ammo, me.hp] : null,
      ev: this.takeEvents(pid),
    };
  }

  summary() {
    return {
      kind: 'duel', winners: this.winners, time: this.time, rounds: this.round, mode: this.modeKey, teamWins: this.teams ? this.teamWins : null,
      players: this.players.map((p) => ({ id: p.id, name: p.name, team: p.team, color: p.color, bot: !!p.bot, account: p.account, faction: p.faction, stats: { ...p.stats } })),
    };
  }
}

function pickView(k) { return [k.id, k.w, round2(k.x), round2(k.y), round2(k.z), k.ammo]; }
function round2(v) { return Math.round(v * 100) / 100; }
function clampP(v) { return Math.max(-1.55, Math.min(1.55, v)); }
function clampV(v) { return Math.max(-45, Math.min(45, v)); }
