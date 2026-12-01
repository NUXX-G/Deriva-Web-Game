// =====================================================================
//  LA CORRIENTE - Partida en el servidor
//  Modelo de red: cada cliente simula SU velero (respuesta inmediata) y
//  envía su estado ~20 veces/s; el servidor lo valida (velocidad máxima,
//  avance posible), lleva vueltas, posiciones y meta, simula los bots con
//  la misma física y reparte el estado de todos a 15 Hz.
// =====================================================================
import { GAMES } from '../../shared/games.js';
import { generateTrack, TRACKS, frameAt, wrapS, dS } from '../../shared/race/track.js';
import { HULLS, PHYS, RACE_DT, newBoat, stepBoat, shouldRespawn, respawn, collide, hullStats, UPGRADES } from '../../shared/race/boat.js';
import { ITEMS, ITEM, rollItem, SPIN_T, SHIELD_T, INK_T, BOX_RESPAWN } from '../../shared/race/items.js';

const COUNTDOWN = 4.5;
const FINISH_GRACE = 40; // s para el resto tras el primero en llegar
const BOT_SKILL = {
  facil: { top: 0.8, line: 0.4, noise: 0.35, drift: 0, turbo: 0.5, react: 0.5 },
  normal: { top: 0.9, line: 0.65, noise: 0.2, drift: 0.4, turbo: 0.8, react: 0.75 },
  dificil: { top: 0.97, line: 0.85, noise: 0.1, drift: 0.8, turbo: 1, react: 0.9 },
  experto: { top: 1.0, line: 1, noise: 0.04, drift: 1, turbo: 1, react: 1 },
};

export class RaceGame {
  constructor({ players, mode, seed, options = {} }) {
    this.kind = 'race';
    this.tickRate = 30;
    this.snapEvery = 2;
    this.modeDef = GAMES.race.modes[mode] || GAMES.race.modes.carrera;
    this.modeKey = this.modeDef.key;
    let trackKey = options.track || 'anillo';
    let tseed;
    if (trackKey === 'azar' || !TRACKS[trackKey]) { const keys = Object.keys(TRACKS); trackKey = keys[seed % keys.length]; tseed = seed; }
    this.trackKey = trackKey; this.trackSeed = tseed;
    this.track = generateTrack(trackKey, tseed);
    this.collisions = options.collisions !== 'off';
    this.items = options.items !== 'off';
    this.boxes = this.track.boxes.map(() => 0); // hora a la que reaparece cada caja (0 = disponible)
    this.iprojs = []; this.nextIid = 1;
    let rs = (seed >>> 0) || 7; this.R = () => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296);
    this.laps = this.modeDef.laps;
    this.tick = 0; this.time = 0; this.over = false; this.winners = null;
    this.phase = 'count'; this.phaseT = COUNTDOWN;
    this.events = new Map();
    const t = this.track;
    // parrilla: filas de 2, detrás de la línea de salida
    this.players = players.map((p, i) => {
      const row = Math.floor(i / 2), side = i % 2 ? 1 : -1;
      const s = wrapS(t, -10 - row * 9);
      const hull = p.look && Number.isInteger(p.look.hull) ? Math.min(HULLS.length - 1, p.look.hull) : Math.floor(Math.random() * HULLS.length);
      const b = newBoat(s, side * Math.min(5, t.W[Math.floor(s)] / 4) + (row % 2 ? 1 : -1) * 0.8, hull);
      return {
        id: p.id, name: p.name, color: p.color, team: i, bot: p.bot || null, account: p.account || null, faction: p.faction,
        look: { hull, sail: p.look?.sail ?? Math.floor(Math.random() * 3), c1: p.look?.c1 ?? (p.color % 16), c2: p.look?.c2 ?? ((p.color + 7) % 16), tr: p.look?.tr ?? (i % 8), ...Object.fromEntries(UPGRADES.map((u) => [u.key, Math.max(0, Math.min(3, p.look?.[u.key] | 0))])), ...(p.look?.pt ? { pt: p.look.pt } : {}) },
        b, prog: -dS(t, s, 0) * -1, lastS: s, lap: 0, finished: false, finishT: 0, place: i + 1, eliminated: false,
        stats: { kills: 0, place: 0, best: 0, lapT: 0, hits: 0 }, lapStart: 0, lastUpdate: 0, slot: i, item: -1, shieldT: 0, spinT: 0,
      };
    });
    // estadísticas efectivas (casco + mejoras del astillero) para la física y el anti-trampas
    for (const p of this.players) p.b.H = hullStats(p.b.hull, p.look);
    // progreso inicial negativo (estamos detrás de la línea)
    for (const p of this.players) p.prog = dS(t, 0, p.b.s);
    this.P = new Map(this.players.map((p) => [p.id, p]));
    this.bots = this.players.filter((p) => p.bot).map((p) => new RaceBot(this, p));
    this.firstFinish = 0;
    this.elimNext = this.modeDef.elim ? COUNTDOWN + this.modeDef.elim + 10 : 0;
  }

  notify(pid, ev) { if (!this.events.has(pid)) this.events.set(pid, []); this.events.get(pid).push(ev); }
  notifyAll(ev) { for (const p of this.players) this.notify(p.id, ev); }
  takeEvents(pid) { const e = this.events.get(pid) || []; this.events.set(pid, []); return e; }

  // ---------------- órdenes de los clientes ----------------
  command(pid, c) {
    const p = this.P.get(pid);
    if (!p || p.bot || !c || typeof c !== 'object') return;
    if (c.k === 'st') this.applyState(p, c);
    else if (c.k === 'use') this.useItem(p);
    else if (c.k === 'fell') {
      // solo cuenta si el servidor vio a los dos barcos juntos hace poco y la víctima está cayendo
      const by = this.P.get(c.by);
      const met = by && p.near?.get(by.id);
      if (by && by !== p && met !== undefined && this.time - met < 3.5 && (p.b.falling || p.b.h < -2) && this.time - (p.lastFellT || -9) > 1.5) {
        p.lastFellT = this.time; this.takedown(by, p);
      }
    }
  }

  applyState(p, c) {
    if (this.phase === 'count' || p.finished || p.eliminated) return;
    const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
    const t = this.track;
    const s = wrapS(t, num(c.s, p.b.s));
    const H = p.b.H || HULLS[p.b.hull] || HULLS[0];
    // presupuesto de distancia: se recarga con el tiempo real a la velocidad máxima posible
    // (turbo + mini-turbo + placa) y cada avance lo gasta. Sin márgenes fijos por mensaje.
    const vmax = H.top * PHYS.turboTop * 1.25 + PHYS.padBoost;
    const now = this.time;
    p.budget = Math.min(vmax * 1.0, (p.budget ?? vmax * 0.3) + vmax * Math.max(0, now - (p.lastUpdate ?? now)));
    p.lastUpdate = now;
    let ds = dS(t, p.b.s, s);
    // un salto atrás grande solo vale si es para reaparecer en un arco de control
    const isRespawn = ds < -20 && t.checkpoints.some((cp) => Math.abs(dS(t, cp, s)) < 2);
    if (ds > p.budget) ds = p.budget; // más rápido de lo posible: se recorta
    else if (ds < -vmax && !isRespawn) ds = -vmax;
    if (ds > 0) p.budget -= ds;
    p.b.s = wrapS(t, p.b.s + ds);
    p.b.l = Math.max(-80, Math.min(80, num(c.l)));
    p.b.h = Math.max(-60, Math.min(80, num(c.h)));
    p.b.yaw = num(c.y);
    p.b.vs = Math.max(-40, Math.min(H.top * PHYS.turboTop * 1.3, num(c.v)));
    p.b.vl = Math.max(-60, Math.min(60, num(c.vl)));
    p.b.boost = Math.max(0, Math.min(1, num(c.b)));
    const fl = c.f | 0;
    p.b.drift = fl & 1 ? 1 : 0; p.b.turbo = !!(fl & 2); p.b.air = !!(fl & 4); p.b.falling = fl & 8 ? 1 : 0; p.b.mini = fl & 16 ? 1 : 0;
    p.b.tier = Math.max(0, Math.min(3, c.dt | 0)); p.b.ddir = c.dd < 0 ? -1 : 1;
    p.b.style = Math.max(0, Math.min(5e6, num(c.p, p.b.style || 0)));
    this.advance(p, ds);
  }

  // avance continuo (prog) y vueltas
  advance(p, ds) {
    const t = this.track;
    p.prog += ds;
    const lap = Math.floor(p.prog / t.L);
    if (lap > p.lap) {
      const lt = this.time - p.lapStart;
      // una vuelta más rápida de lo físicamente posible no cuenta
      const H = p.b.H || HULLS[p.b.hull] || HULLS[0];
      const minLap = t.L / (H.top * PHYS.turboTop * 1.25 + PHYS.padBoost);
      if (lt < minLap) { p.prog = p.lap * t.L + t.L - 1; return; }
      p.lap = lap;
      if (p.lap >= 1) { p.stats.lapT = lt; if (!p.stats.best || lt < p.stats.best) p.stats.best = lt; }
      p.lapStart = this.time;
      if (p.lap >= this.laps) this.finish(p);
      else this.notify(p.id, { k: 'lap', lap: p.lap + 1, of: this.laps, t: lt });
    }
  }

  finish(p) {
    if (p.finished) return;
    p.finished = true;
    p.finishT = this.time - COUNTDOWN;
    const done = this.players.filter((q) => q.finished).length;
    p.stats.place = done;
    if (done === 1) { this.firstFinish = this.time; this.notifyAll({ k: 'msg', text: p.name + ' cruza la meta en primer lugar', big: true }); }
    this.notify(p.id, { k: 'finish', place: done, t: p.finishT });
  }

  takedown(by, victim) {
    by.stats.kills++;
    this.notifyAll({ k: 'td', by: by.id, v: victim.id });
    if (by.bot) by.b.boost = Math.min(1, by.b.boost + 0.6);
  }

  // ---------------- objetos ----------------
  useItem(p) {
    if (!this.items || p.item < 0 || this.phase !== 'race' || p.finished || p.eliminated) return;
    const it = p.item; p.item = -1;
    const key = ITEMS[it].key, b = p.b, t = this.track;
    this.notifyAll({ k: 'iuse', s: p.slot, it });
    if (key === 'seta') { if (p.bot) { b.mini = 1.4; b.vs += 14; } else this.notify(p.id, { k: 'iboost' }); }
    else if (key === 'escudo') { p.shieldT = this.time + SHIELD_T; if (p.bot) b.boost = 1; else this.notify(p.id, { k: 'ishield', t: SHIELD_T }); }
    else if (key === 'arpon') this.iprojs.push({ id: this.nextIid++, it, owner: p.id, s: wrapS(t, b.s + 4), l: b.l, v: Math.max(70, b.vs + 40), life: 3.2, age: 0 });
    else if (key === 'buscador') {
      const ahead = this.players.filter((q) => q !== p && !q.finished && !q.eliminated && q.prog > p.prog).sort((a, c) => a.prog - c.prog)[0];
      this.iprojs.push({ id: this.nextIid++, it, owner: p.id, s: wrapS(t, b.s + 4), l: b.l, v: Math.max(80, b.vs + 45), life: 6, age: 0, target: ahead?.id });
    }
    else if (key === 'mina') this.iprojs.push({ id: this.nextIid++, it, owner: p.id, s: wrapS(t, b.s - 6), l: b.l, v: 0, life: 40, age: 0 });
    else if (key === 'rayo') { for (const q of this.players) if (q !== p && !q.finished && !q.eliminated && q.place < p.place) this.hit(q, p, it, 0.6); }
    else if (key === 'tinta') { for (const q of this.players) if (q !== p && !q.finished && q.place < p.place && !q.bot) this.notify(q.id, { k: 'ink', t: INK_T }); }
  }

  // un objeto le da a q: gira y pierde velocidad (salvo con escudo)
  hit(q, by, it, power = 1) {
    if (q.finished || q.eliminated) return false;
    if (q.shieldT > this.time) { this.notifyAll({ k: 'iblock', v: q.slot }); return true; }
    if (q.spinT > this.time) return false;
    q.spinT = this.time + SPIN_T * power;
    if (q.bot) { q.b.vs *= 1 - 0.6 * power; q.b.vl *= 0.3; q.b.drifting = false; }
    else this.notify(q.id, { k: 'spin', p: power });
    if (by && by !== q) by.stats.hits++;
    this.notifyAll({ k: 'ihit', v: q.slot, by: by ? by.slot : -1, it });
    return true;
  }

  stepItems(dt) {
    if (!this.items) return;
    const t = this.track;
    // cajas: se cogen al pasar por encima
    t.boxes.forEach((bx, i) => {
      if (this.boxes[i] > this.time) return;
      for (const p of this.players) {
        if (p.item >= 0 || p.finished || p.eliminated || p.b.h > 2.5 || p.b.falling) continue;
        if (Math.abs(dS(t, p.b.s, bx.s)) < 2.4 && Math.abs(p.b.l - bx.l) < 2.4) {
          this.boxes[i] = this.time + BOX_RESPAWN;
          const n = this.players.length;
          p.item = rollItem(this.R, n > 1 ? (p.place - 1) / (n - 1) : 0);
          this.notifyAll({ k: 'ibox', i, s: p.slot });
          if (!p.bot) this.notify(p.id, { k: 'item', it: p.item });
          break;
        }
      }
    });
    // proyectiles y minas (en coordenadas de pista)
    for (const q of this.iprojs) {
      q.age += dt; q.life -= dt;
      if (q.v) {
        const tg = q.target && this.P.get(q.target);
        if (tg && !tg.finished) { q.l += Math.max(-14 * dt, Math.min(14 * dt, tg.b.l - q.l)); if (dS(t, q.s, tg.b.s) < 0) q.v = Math.max(q.v, tg.b.vs + 30); }
        q.s = wrapS(t, q.s + q.v * dt);
        const half = t.W[Math.floor(q.s) % t.L] / 2;
        q.l = Math.max(-half + 0.5, Math.min(half - 0.5, q.l));
      }
      for (const p of this.players) {
        if (p.finished || p.eliminated || p.b.falling) continue;
        if (p.id === q.owner && q.age < (q.v ? 9 : 1.2)) continue;
        if (Math.abs(dS(t, p.b.s, q.s)) < 2.6 && Math.abs(p.b.l - q.l) < 2.1 && p.b.h < 3) { this.hit(p, this.P.get(q.owner), q.it); q.life = 0; break; }
      }
    }
    this.iprojs = this.iprojs.filter((q) => q.life > 0);
    // con escudo, embestir hace girar al otro
    for (const p of this.players) {
      if (!(p.shieldT > this.time)) continue;
      for (const q of this.players) if (q !== p && Math.abs(dS(t, p.b.s, q.b.s)) < 3 && Math.abs(p.b.l - q.b.l) < 2.4) this.hit(q, p, ITEM.escudo, 0.7);
    }
  }

  eliminate(p, why) {
    if (p.eliminated || p.finished) return;
    p.eliminated = true;
    this.notifyAll({ k: 'msg', text: p.name + ' ' + (why || 'queda eliminado') });
  }

  // ---------------- simulación ----------------
  step() {
    if (this.over) return;
    this.tick++;
    const dt = 1 / this.tickRate;
    this.time += dt;
    const t = this.track;
    if (this.phase === 'count') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.phase = 'race'; for (const p of this.players) p.lapStart = this.time; }
      return;
    }
    // registro de cercanía (para validar las embestidas que reportan los clientes)
    if (this.tick % 3 === 0) {
      for (const a of this.players) {
        if (a.finished || a.eliminated) continue;
        for (const q of this.players) {
          if (q === a || q.finished || q.eliminated) continue;
          if (Math.abs(dS(t, a.b.s, q.b.s)) < 8 && Math.abs(a.b.l - q.b.l) < 5) (a.near ||= new Map()).set(q.id, this.time);
        }
      }
    }
    // bots: misma física que los clientes, en pasos de 1/60
    for (const bot of this.bots) bot.update(dt);
    this.stepItems(dt);
    // choques de los bots con todos (los humanos se resuelven en su navegador)
    if (this.collisions) {
      for (const bot of this.bots) {
        const a = bot.p;
        if (a.finished || a.eliminated) continue;
        for (const q of this.players) {
          if (q === a || q.finished || q.eliminated) continue;
          if (collide(a.b, q.b, t)) { a.b.hitBy = q.id; a.b.hitT = this.time; if (q.bot) { q.b.hitBy = a.id; q.b.hitT = this.time; } }
        }
      }
    }
    // posiciones
    const order = [...this.players].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished) return a.finishT - b.finishT;
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      return b.prog - a.prog;
    });
    order.forEach((p, i) => (p.place = i + 1));
    // eliminación: cada X segundos cae el último en carrera
    if (this.elimNext && this.time >= this.elimNext) {
      this.elimNext = this.time + this.modeDef.elim;
      const alive = order.filter((p) => !p.eliminated && !p.finished);
      if (alive.length > 1) this.eliminate(alive[alive.length - 1], 'queda eliminado (último)');
      const left = this.players.filter((p) => !p.eliminated);
      if (left.length <= 1) { for (const p of left) this.finish(p); this.end(); return; }
    }
    // fin de carrera
    const racing = this.players.filter((p) => !p.finished && !p.eliminated);
    if (!racing.length || (this.firstFinish && this.time - this.firstFinish > FINISH_GRACE)) this.end();
  }

  end() {
    if (this.over) return;
    // los que no han llegado: por posición actual
    let place = this.players.filter((p) => p.finished).length;
    for (const p of [...this.players].sort((a, b) => a.place - b.place)) if (!p.finished) p.stats.place = ++place;
    const win = [...this.players].sort((a, b) => a.stats.place - b.stats.place)[0];
    this.over = true;
    this.winners = { teams: win ? [win.team] : [], reason: 'carrera' };
  }

  // ---------------- red ----------------
  initFor(pid) {
    return {
      kind: 'race', you: pid, mode: this.modeKey, laps: this.laps, track: this.trackKey, trackSeed: this.trackSeed ?? null, collisions: this.collisions, items: this.items,
      countdown: this.phaseT,
      players: this.players.map((p) => ({ id: p.id, name: p.name, color: p.color, bot: !!p.bot, look: p.look, slot: p.slot, s: p.b.s, l: p.b.l })),
    };
  }

  snapshotFor(pid) {
    const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
    return {
      t: 's', tick: this.tick, time: r1(this.time), ph: this.phase === 'count' ? 0 : 1, cd: r1(Math.max(0, this.phaseT)),
      el: this.elimNext ? r1(this.elimNext - this.time) : -1,
      b: this.players.map((p) => [p.slot, r1(p.b.s), r2(p.b.l), r2(p.b.h), r2(p.b.yaw), r1(p.b.vs), r1(p.b.vl), Math.round(p.b.boost * 100),
        (p.b.drift > 0.5 ? 1 : 0) | (p.b.turbo ? 2 : 0) | (p.b.air ? 4 : 0) | (p.b.falling ? 8 : 0) | (p.finished ? 16 : 0) | (p.eliminated ? 32 : 0),
        p.lap, p.place, p.stats.kills, (p.b.tier || 0) | (p.b.mini > 0 ? 4 : 0) | (p.b.ddir < 0 ? 8 : 0), Math.round(p.b.style || 0)]),
      ip: this.iprojs.map((q) => [q.id, q.it, r1(q.s), r2(q.l)]),
      ib: this.boxes.map((v, i) => (v > this.time ? i : -1)).filter((i) => i >= 0),
      it: this.P.get(pid)?.item ?? -1,
      sh: this.players.filter((p) => p.shieldT > this.time).map((p) => p.slot),
      ev: this.takeEvents(pid),
    };
  }

  summary() {
    return {
      kind: 'race', winners: this.winners, time: this.time - COUNTDOWN, laps: this.laps, track: this.track.name,
      players: this.players.map((p) => ({ id: p.id, name: p.name, team: p.team, color: p.color, bot: !!p.bot, account: p.account, faction: p.faction,
        stats: { kills: p.stats.kills, hits: p.stats.hits, place: p.stats.place, style: Math.round(p.b.style || 0), best: Math.round(p.stats.best * 100) / 100, time: p.finished ? Math.round(p.finishT * 100) / 100 : null }, eliminated: p.eliminated })),
    };
  }
}

// =====================================================================
//  Bot piloto: sigue una trazada (interior de las curvas), frena antes de
//  las curvas cerradas, derrapa en ellas, usa el turbo en las rectas y en
//  los saltos va recto y a fondo.
// =====================================================================
class RaceBot {
  constructor(g, p) {
    this.g = g; this.p = p;
    this.k = BOT_SKILL[p.bot?.difficulty] || BOT_SKILL.normal;
    this.noiseT = 0; this.noise = 0; this.acc = 0;
    this.side = (Math.random() - 0.5) * 0.6;
  }
  update(dt) {
    const p = this.p, b = p.b, g = this.g, t = g.track;
    if (p.finished || p.eliminated) { b.vs *= 0.98; return; }
    this.acc += dt;
    while (this.acc >= RACE_DT) {
      this.acc -= RACE_DT;
      const inp = p.spinT > g.time ? { thr: 0, brk: 0, steer: 0, drift: false, turbo: false } : this.think();
      // rebufo: alguien delante y cerca
      let slip = false;
      for (const q of g.players) { if (q === p) continue; const ds = dS(t, b.s, q.b.s); if (ds > 3 && ds < 22 && Math.abs(q.b.l - b.l) < 2.2) { slip = true; break; } }
      const ev = stepBoat(b, inp, t, RACE_DT, { slipstream: slip });
      const s0 = p.lastS;
      p.lastS = b.s;
      g.advance(p, dS(t, s0, b.s));
      for (const cp of t.checkpoints) if (Math.abs(dS(t, cp, b.s)) < 3 && !b.falling) b.lastCp = cp;
      if (ev.includes('fall') && b.hitBy && g.time - b.hitT < 3) { const by = g.P.get(b.hitBy); if (by) g.takedown(by, p); b.hitBy = null; }
      if (shouldRespawn(b)) { const s = b.lastCp ?? 0; const d = dS(t, b.s, s); respawn(b, t, s); g.advance(p, 0); p.lastS = s; p.prog += d; }
      if (p.finished || p.eliminated) break;
    }
  }
  useItems() {
    const p = this.p, g = this.g, t = g.track, b = p.b;
    if (p.item < 0 || (this.itemT = (this.itemT || 0) - RACE_DT) > 0) return;
    this.itemT = 0.5 + Math.random();
    const key = ITEMS[p.item].key;
    const ahead = g.players.some((q) => q !== p && !q.finished && dS(t, b.s, q.b.s) > 5 && dS(t, b.s, q.b.s) < 45 && Math.abs(q.b.l - b.l) < 3);
    const behind = g.players.some((q) => q !== p && dS(t, b.s, q.b.s) < -4 && dS(t, b.s, q.b.s) > -30);
    const straight = Math.abs(frameAt(t, b.s + 30).k) < 0.004;
    if ((key === 'arpon' && ahead) || (key === 'mina' && behind) || (key === 'seta' && straight) || ['buscador', 'escudo', 'rayo', 'tinta'].includes(key) || Math.random() < 0.05) g.useItem(p);
  }
  think() {
    this.useItems();
    const b = this.p.b, t = this.g.track, k = this.k;
    const speed = Math.max(0, b.vs);
    // mirar adelante: curvatura máxima en los próximos metros
    const look = 18 + speed * 0.9;
    let kmax = 0, ksum = 0, gapAhead = false;
    for (let d = 6; d < look + 40; d += 4) {
      const fr = frameAt(t, b.s + d);
      if (d < look) { ksum += fr.k; if (Math.abs(fr.k) > Math.abs(kmax)) kmax = fr.k; }
      if (fr.f & 3 && d < speed * 1.2 + 20) gapAhead = true;
    }
    const fr = frameAt(t, b.s + look);
    // trazada: al interior de la curva que viene
    this.noiseT -= RACE_DT;
    if (this.noiseT <= 0) { this.noiseT = 0.6 + Math.random(); this.noise = (Math.random() - 0.5) * 2 * k.noise; }
    let target = -Math.sign(ksum) * Math.min(fr.w * 0.32, Math.abs(ksum) * 40) * k.line + this.side * fr.w * 0.25 + this.noise * fr.w * 0.3;
    if (gapAhead) target = 0;
    target = Math.max(-fr.w * 0.4, Math.min(fr.w * 0.4, target));
    // rumbo deseado hacia ese punto (compensando el giro de la pista)
    const want = Math.atan2(target - b.l, look) + frameAt(t, b.s + look * 0.5).k * look * 0.55;
    let steer = (want - b.yaw) * 2.4 * k.react - b.vl * 0.02;
    steer = Math.max(-1, Math.min(1, steer));
    // velocidad segura según la curva
    const H = b.H || HULLS[b.hull] || HULLS[0];
    // en curva, el giro máximo del timón limita la velocidad: v = giro / curvatura
    const vsafe = Math.min(H.top * k.top * 1.4, (0.62 + 0.25 * k.drift) * H.turn / Math.max(0.0005, Math.abs(kmax)));
    const top = H.top * k.top;
    let thr = speed < Math.min(top, vsafe) ? 1 : 0, brk = speed > vsafe + 6 ? Math.min(1, (speed - vsafe) / 20) : 0;
    if (gapAhead) { thr = 1; brk = 0; steer *= 0.3; }
    // derrape con histéresis: entra en curvas cerradas, lo mantiene mientras dure la curva y suelta al salir (mini-turbo)
    if (!this.drifting && k.drift > 0 && Math.abs(kmax) > 0.0075 && speed > 30 && Math.random() < k.drift * 0.2) this.drifting = true;
    if (this.drifting && (Math.abs(kmax) < 0.0035 || speed < 20 || b.dT > 5 || gapAhead || (b.drifting && Math.sign(ksum) !== b.ddir) || (b.drifting && steer * b.ddir < -0.2))) this.drifting = false;
    const drift = this.drifting;
    if (drift && !b.drifting) steer = Math.sign(ksum || 1) * Math.max(0.6, Math.abs(steer));
    // en derrape: el morro debe ir por delante del rumbo deseado el ángulo de cruce (~0,45 rad)
    // en derrape el timón regula el radio: se traduce el giro que pediría conduciendo normal
    if (b.drifting) steer = b.ddir * Math.max(-1, Math.min(1, (steer * b.ddir - 0.5) / 0.55));
    const turbo = !gapAhead && b.boost > 0.25 && Math.abs(kmax) < 0.004 && Math.random() < k.turbo;
    return { thr, brk, steer, drift, turbo: turbo || (gapAhead && b.boost > 0.1) };
  }
}
