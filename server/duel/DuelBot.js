// =====================================================================
//  DUELO - Bots
//  Usan la misma física que los jugadores. Cada ronda:
//   1) con las manos vacías van a por el arma más cercana (o a patadas si
//      tienen a alguien encima);
//   2) con arma, cazan: ruta A* hasta el rival, y al verlo combaten con
//      strafe, saltos y distancia preferida del arma;
//   3) apuntan con reacción, velocidad de giro y error según dificultad,
//      adelantan el tiro con proyectiles y lanzan el arma vacía.
// =====================================================================
import { MV, stepMover, rayMap, lookDir, eyeOf } from '../../shared/duel/move.js';
import { WEAPONS } from '../../shared/duel/weapons.js';
import { buildNav, findPath } from './nav.js';

const SKILL = {
  facil: { react: 0.65, turn: 3.2, err: 0.09, track: 0.5, bhop: 0, strafe: 0.4, dash: 0.1 },
  normal: { react: 0.42, turn: 5.5, err: 0.05, track: 0.7, bhop: 0.3, strafe: 0.7, dash: 0.3 },
  dificil: { react: 0.28, turn: 8.5, err: 0.028, track: 0.85, bhop: 0.6, strafe: 0.9, dash: 0.55 },
  experto: { react: 0.18, turn: 12, err: 0.016, track: 0.95, bhop: 0.85, strafe: 1, dash: 0.8 },
};
const PREF = { 0: 1.2, 1: 14, 2: 5, 3: 11, 4: 26, 5: 16, 6: 12, 7: 14, 8: 13, 9: 9, 10: 4, 11: 12, 12: 20, 13: 8, 14: 16, 15: 13, 16: 18, 17: 1.8, 18: 1.6, 19: 30, 20: 10 };

let navCache = { seed: null, nav: null };

export class DuelBot {
  constructor(g, p) {
    this.g = g; this.p = p;
    this.k = SKILL[p.bot?.difficulty] || SKILL.normal;
    this.R = (() => { let s = (p.slot * 2654435761) >>> 0 || 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
    if (g.map) this.newRound();
  }

  newRound() {
    const g = this.g;
    if (navCache.seed !== g.mapSeed) navCache = { seed: g.mapSeed, nav: buildNav(g.map) };
    this.nav = navCache.nav;
    this.path = null; this.pi = 0; this.goal = null; this.replan = 0;
    this.target = null; this.seenT = 0; this.reactT = 0;
    this.aimYaw = this.p.m.yaw; this.aimPitch = 0;
    this.strafeDir = this.R() < 0.5 ? -1 : 1; this.strafeT = 0;
    this.stuckT = 0; this.lastPos = [0, 0, 0]; this.wander = null; this.idleT = 0;
    this.jumpHold = 0; this.think = this.R() * 0.2; this.inp = { f: 0, s: 0 };
  }

  pickWander() {
    const ns = this.nav.nodes;
    if (!ns.length) return;
    // un nodo que no esté al borde del abismo (si no hay, cualquiera)
    let n = null;
    const m = this.p.m;
    for (let t = 0; t < 24 && (!n || n.edge || Math.hypot(n.x - m.x, n.z - m.z) > 25); t++) n = ns[Math.floor(this.R() * ns.length)];
    this.wander = [n.x, n.y, n.z]; this.path = null; this.replan = 0; this.idleT = 0;
  }

  update(dt) {
    const g = this.g, p = this.p, m = p.m;
    if (!p.alive) return;
    if (g.phase === 'pre') { stepMover(g.map, m, { yaw: m.yaw, pitch: m.pitch }, dt); return; }
    const W = WEAPONS[p.w];
    const empty = p.w === 0 || p.ammo <= 0;

    // ---- elegir objetivo visible ----
    this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.15 + this.R() * 0.1;
      const eye = [m.x, m.y + eyeOf(m), m.z];
      let best = null, bd = Infinity;
      for (const q of g.players) {
        if (!g.canHurt(p, q)) continue;
        const dx = q.m.x - eye[0], dy = q.m.y + 1.2 - eye[1], dz = q.m.z - eye[2];
        const d = Math.hypot(dx, dy, dz);
        if (d > 90) continue;
        const vis = rayMap(g.map, eye[0], eye[1], eye[2], dx / d, dy / d, dz / d, d) >= d - 0.3;
        const score = d * (vis ? 1 : 2.5);
        if (score < bd) { bd = score; best = { q, vis, d }; }
      }
      if (best?.vis) {
        if (this.target !== best.q) { this.reactT = this.k.react * (0.7 + this.R() * 0.6); }
        this.target = best.q; this.seenT = g.time;
      } else if (this.target && (!this.target.alive || g.time - this.seenT > 3)) this.target = null;
      this.hunt = best?.q || null;
      this.visible = !!best?.vis && best.q === this.target;
    }
    this.reactT -= dt;

    // ---- a dónde ir ----
    let goal = null, wantDist = 0;
    if (empty) {
      // arma más cercana (por distancia simple)
      let bk = null, bd = Infinity;
      for (const k of g.pickups) { if (k.taken) continue; const d = Math.hypot(k.x - m.x, k.z - m.z) + Math.abs(k.y - m.y) * 2; if (d < bd) { bd = d; bk = k; } }
      if (this.target && this.visible && Math.hypot(this.target.m.x - m.x, this.target.m.z - m.z) < 5) { goal = [this.target.m.x, this.target.m.y, this.target.m.z]; wantDist = 0.9; }
      else if (bk) goal = [bk.x, bk.y, bk.z];
      else if (this.hunt) { goal = [this.hunt.m.x, this.hunt.m.y, this.hunt.m.z]; wantDist = 1; }
    } else if (this.target && this.visible) {
      goal = null; wantDist = PREF[p.w] || 12;
    } else if (this.hunt) {
      goal = [this.hunt.m.x, this.hunt.m.y, this.hunt.m.z]; wantDist = 6;
    }
    // tormenta: al centro del mapa
    if (g.storm && !this.visible) goal = goal || [0, 0, 0];

    // sin nada que hacer (o con un objetivo inalcanzable): pasear por el mapa hasta topar con alguien
    if (!goal && !(this.target && this.visible) && this.wander) goal = this.wander;
    // ---- ruta ----
    this.replan -= dt;
    if (goal && (this.replan <= 0 || !this.path)) {
      this.replan = 0.6 + this.R() * 0.3;
      const from = this.nav.near(m.x, m.y, m.z, 2.5), to = this.nav.near(goal[0], goal[1], goal[2], 4);
      this.path = findPath(this.nav, from, to, 2.5);
      this.pi = this.path && this.path.length > 1 ? 1 : 0;
      if (!this.path && goal !== this.wander) this.pickWander();
    }

    let mvx = 0, mvz = 0, jump = false, crouch = false, dash = false;
    const combat = this.target && this.visible && !empty;
    if (this.path && this.pi < this.path.length && !(combat && Math.hypot(this.target.m.x - m.x, this.target.m.z - m.z) < wantDist * 1.3)) {
      const n = this.nav.nodes[this.path[this.pi]];
      const dx = n.x - m.x, dz = n.z - m.z, dh = Math.hypot(dx, dz);
      const prevI = this.path[this.pi - 1];
      const edge = prevI != null ? this.nav.adj[prevI].find((e) => e.to === n.i) : null;
      if (dh < 0.7 && Math.abs(n.y - m.y) < 1.4) { this.pi++; }
      else {
        mvx = dx / dh; mvz = dz / dh;
        if (edge?.kind === 1 && dh < 1.8 && m.ground) jump = true;
        if (edge?.kind === 3 && m.ground && dh < 4.8) { jump = true; }
        if (edge?.kind === 4) { /* plataforma: basta con pisarla */ }
      }
    }
    if (combat) {
      // combate: mantener distancia, strafe lateral y saltos
      const tq = this.target.m;
      const dx = tq.x - m.x, dz = tq.z - m.z, dh = Math.hypot(dx, dz) || 1;
      const fx = dx / dh, fz = dz / dh;
      let along = dh > wantDist * 1.25 ? 1 : dh < wantDist * 0.7 ? -0.8 : 0;
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeT = 0.35 + this.R() * 0.7; if (this.R() < 0.6) this.strafeDir *= -1; }
      const st = this.strafeDir * this.k.strafe;
      if (!(this.path && mvx)) { mvx = fx * along - fz * st; mvz = fz * along + fx * st; }
      else { mvx += -fz * st * 0.6; mvz += fx * st * 0.6; }
      if (m.ground && this.R() < this.k.bhop * dt * 3) jump = true;
      if (p.w === 0 && dh < 2.2) crouch = false;
      if (dh > 10 && m.ground && this.R() < this.k.dash * dt * 0.8) dash = true;
    }
    // bhop mientras viaja
    if (!combat && mvx && m.ground && this.R() < this.k.bhop * 0.04) jump = true;

    // no caerse: anticipar dónde acabaremos con la inercia actual
    const ground = (x, z) => rayMap(g.map, x, m.y + 0.6, z, 0, -1, 0, 8) < 8;
    const plannedDrop = this.path && this.nav.adj[this.path[this.pi - 1]]?.some((e) => e.to === this.path[this.pi] && e.kind >= 2);
    let ml = Math.hypot(mvx, mvz);
    if (ml > 0.01) { mvx /= ml; mvz /= ml; }
    const lead = m.ground ? 0.35 : 0.55;
    const px = m.x + m.vx * lead + mvx * 1.2, pz = m.z + m.vz * lead + mvz * 1.2;
    // segunda mirada más lejos (0,9 s): con la inercia del strafe y los saltos se caían en islotes pequeños
    const px2 = m.x + m.vx * 0.9 + mvx * 2.2, pz2 = m.z + m.vz * 0.9 + mvz * 2.2;
    if (!plannedDrop && (!ground(px, pz) || (combat && !ground(px2, pz2)))) {
      // rumbo al nodo seguro más cercano (también en el aire: el air-strafe corrige)
      const safe = this.nav.near(m.x, m.y, m.z, 6);
      if (safe) { const dx = safe.x - m.x, dz = safe.z - m.z, dl = Math.hypot(dx, dz) || 1; mvx = dx / dl; mvz = dz / dl; ml = 1; }
      else { mvx = -mvx; mvz = -mvz; }
      jump = false; dash = false;
      if (combat) this.strafeDir *= -1;
    }
    // saltos y propulsor solo si hay suelo donde caeremos
    if (jump && !plannedDrop && !ground(m.x + (m.vx + mvx * 3) * 0.7, m.z + (m.vz + mvz * 3) * 0.7)) jump = false;
    if (dash && !ground(m.x + (m.vx + mvx * 11) * 0.6, m.z + (m.vz + mvz * 11) * 0.6)) dash = false;

    // quieto sin pelear más de un segundo: a otra parte del mapa
    if (!combat && ml < 0.01) { this.idleT = (this.idleT || 0) + dt; if (this.idleT > 1) this.pickWander(); } else this.idleT = 0;
    if (this.wander && Math.hypot(this.wander[0] - m.x, this.wander[2] - m.z) < 2) this.wander = null;
    // atascado: saltar o cambiar de ruta
    if (g.tick % 30 === 0) {
      const moved = Math.hypot(m.x - this.lastPos[0], m.z - this.lastPos[2]);
      if (ml > 0.01 && moved < 0.4) { this.stuckT++; if (this.stuckT > 1) { jump = true; this.path = null; } } else this.stuckT = 0;
      this.lastPos = [m.x, m.y, m.z];
    }

    // ---- puntería ----
    let wantYaw = mvx || mvz ? Math.atan2(-mvx, -mvz) : m.yaw, wantPitch = 0;
    if (this.target && (this.visible || g.time - this.seenT < 0.6)) {
      const tq = this.target.m;
      let tx = tq.x, ty = tq.y + (tq.crouch ? 0.75 : 1.25), tz = tq.z;
      const eye = [m.x, m.y + eyeOf(m), m.z];
      const d = Math.hypot(tx - eye[0], ty - eye[1], tz - eye[2]);
      if (W && W.kind === 'proj') { const t = d / W.speed; tx += tq.vx * t; tz += tq.vz * t; ty += (tq.ground ? 0 : tq.vy * t) + (W.grav ? 0.5 * W.grav * t * t : 0); if (W.radius) ty -= 1; }
      else if (this.R() < this.k.track) { tx += tq.vx * 0.06; tz += tq.vz * 0.06; }
      wantYaw = Math.atan2(-(tx - eye[0]), -(tz - eye[2]));
      wantPitch = Math.atan2(ty - eye[1], Math.hypot(tx - eye[0], tz - eye[2]));
    }
    const turn = this.k.turn * dt * (this.target && this.visible ? 1 : 0.7);
    const dyaw = wrap(wantYaw - this.aimYaw);
    this.aimYaw += Math.max(-turn, Math.min(turn, dyaw));
    this.aimPitch += Math.max(-turn, Math.min(turn, wantPitch - this.aimPitch));
    // error que se recoloca cada cierto tiempo (no ruido blanco)
    if (!this.errT || (this.errT -= dt) <= 0) { this.errT = 0.25 + this.R() * 0.3; this.ex = (this.R() - 0.5) * 2 * this.k.err; this.ey = (this.R() - 0.5) * 2 * this.k.err; }
    const yaw = this.aimYaw + this.ex, pitch = Math.max(-1.4, Math.min(1.4, this.aimPitch + this.ey));

    // movimiento relativo a la mirada
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const f = -(mvx * sy + mvz * cy), s = mvx * cy - mvz * sy;
    const ev = stepMover(g.map, m, { f, s, jump, crouch, dash, yaw, pitch }, dt);
    void ev;

    // ---- disparar / patear / lanzar ----
    if (this.target && this.visible && this.reactT <= 0 && g.phase === 'fight') {
      const tq = this.target.m;
      const dist = Math.hypot(tq.x - m.x, tq.y - m.y, tq.z - m.z);
      const aimErr = Math.abs(wrap(wantYaw - yaw)) + Math.abs(wantPitch - pitch);
      const tol = Math.max(0.04, Math.atan2(0.5, dist)) + (W?.pellets ? 0.06 : 0);
      if (empty) {
        if (p.w && p.ammo <= 0 && dist < 18 && aimErr < tol * 2) g.throwWeapon(p);
        else if (dist < 2.4 && aimErr < 0.5) this.fireW(WEAPONS[0]);
      } else if (aimErr < tol && dist < (W.range || 60)) {
        if (dist < 2.0 && this.R() < 0.3) this.fireW(WEAPONS[0]);
        else this.fireW(W);
      }
    }
  }

  fireW(W) {
    const g = this.g, p = this.p, m = p.m;
    if (g.time - (this.lastShot?.[W.id] ?? -9) < W.rof) return;
    this.lastShot = this.lastShot || {}; this.lastShot[W.id] = g.time;
    if (W.id !== 0) { if (p.ammo <= 0 || p.w !== W.id) return; p.ammo--; }
    const d = lookDir(m.yaw, m.pitch);
    g.shoot(p, W, [m.x, m.y + eyeOf(m), m.z], d, g.time, (g.tick * 31 + p.slot) & 0xffff);
  }
}

function wrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
