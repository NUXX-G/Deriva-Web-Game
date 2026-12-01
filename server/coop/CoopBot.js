// =====================================================================
//  EXPEDICIÓN - Compañeros bot
//  Prioridades: levantar a quien ha caído → pelear (el Martillo entra al
//  cuerpo a cuerpo; Druida y Exploradora mantienen la distancia) → ir con
//  el jugador humano más cercano → altares → (si no hay humanos) el Faro.
// =====================================================================
import { stepHero } from '../../shared/coop/island.js';
import { BOON_BY } from '../../shared/coop/defs.js';

const KEEP = { forja: 2.6, espesura: 8, alados: 10 };
const RANGE = { forja: 3, espesura: 17, alados: 22 };

export class CoopBot {
  constructor(g, p) {
    this.g = g; this.p = p;
    let s = (p.slot * 2654435761) >>> 0 || 3;
    this.R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    this.strafe = this.R() < 0.5 ? 1 : -1; this.stT = 0; this.wander = null;
  }

  pickBoon(choices) {
    // armas nuevas y subir las que ya tiene primero; luego pasivos raros y los de su clase
    const pref = { forja: ['coraza', 'titan', 'sangre', 'filo'], espesura: ['eco', 'chispa', 'multi', 'regen'], alados: ['multi', 'prisa', 'ojo', 'racimo'] }[this.p.hk] || [];
    let best = 0, bs = -1;
    choices.forEach((c, i) => {
      const [t, k] = c.includes(':') ? c.split(':') : ['b', c];
      const s = t === 'w' ? (this.p.weapons[k] ? 9 : 12) : (BOON_BY[k]?.rare || 0) * 6 + (pref.includes(k) ? 5 : 0);
      if (s + this.R() > bs) { bs = s + this.R(); best = i; }
    });
    return best;
  }

  update(dt) {
    const g = this.g, p = this.p, h = p.h;
    if (p.downed || p.dead || p.gone || g.phase === 'travel') return;
    let mx = 0, mz = 0, dash = false;
    const hk = p.hk;
    // enemigo objetivo
    let tgt = null, td = Infinity, near = 0;
    for (const e of g.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const d = Math.hypot(e.x - h.x, e.z - h.z) - (e.boss ? 2 : 0);
      if (d < 6) near++;
      if (d < td) { td = d; tgt = e; }
    }
    // compañero caído cerca
    let down = null, dd = 30;
    for (const q of g.players) if (q !== p && q.downed && !q.gone) { const d = Math.hypot(q.h.x - h.x, q.h.z - h.z); if (d < dd) { dd = d; down = q; } }
    const go = (x, z, stop = 1) => { const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz); if (d > stop) { mx = dx / d; mz = dz / d; } };

    if (down && (td > 5 || dd < 3)) go(down.h.x, down.h.z, 1.2);
    else if (tgt && td < 18) {
      const dx = tgt.x - h.x, dz = tgt.z - h.z, d = Math.hypot(dx, dz) || 1;
      const keep = KEEP[hk] + (tgt.boss ? tgt.r : 0);
      if (d > keep + 1.5) { mx = dx / d; mz = dz / d; }
      else if (d < keep - 1) { mx = -dx / d; mz = -dz / d; }
      // rodear un poco
      this.stT -= dt; if (this.stT <= 0) { this.stT = 0.8 + this.R() * 1.5; if (this.R() < 0.5) this.strafe *= -1; }
      if (hk !== 'forja') { mx += -dz / d * this.strafe * 0.7; mz += dx / d * this.strafe * 0.7; }
    } else {
      // con un humano: seguirle; sin humanos: altares y luego el Faro
      const humans = g.players.filter((q) => !q.bot && !q.gone && !q.dead && !q.downed);
      const lead = humans.sort((a, b) => Math.hypot(a.h.x - h.x, a.h.z - h.z) - Math.hypot(b.h.x - h.x, b.h.z - h.z))[0];
      const altar = g.isl.altars.find((a) => !a.used && Math.hypot(a.x - h.x, a.z - h.z) < 22);
      if (altar && g.phase === 'explore') { go(altar.x, altar.z, 1.5); if (Math.hypot(altar.x - h.x, altar.z - h.z) < 2.5) g.use(p); }
      else if (lead) go(lead.h.x + Math.sin(p.slot) * 3, lead.h.z + Math.cos(p.slot) * 3, 2.5);
      else if (g.phase === 'explore' && !lead) {
        // explorar: un punto al azar de la isla cada cierto tiempo
        if (!this.wander || Math.hypot(this.wander[0] - h.x, this.wander[1] - h.z) < 3 || this.R() < dt * 0.1) { const a = this.R() * Math.PI * 2, r = g.isl.base * (0.2 + this.R() * 0.5); this.wander = [Math.cos(a) * r, Math.sin(a) * r]; }
        go(this.wander[0], this.wander[1], 2);
      }
      // (el Faro despierta solo al acabarse el tiempo de la isla: los bots ya no lo encienden antes)
      else if (g.guardian) go(g.guardian.x, g.guardian.z, 10);
    }
    // supervivencia: las armas disparan solas, así que lo importante es no dejarse rodear (huir de la
    // masa de enemigos cercanos) y recoger el éter cuando no hay peligro inmediato
    let rx = 0, rz = 0;
    const RR = p.weapons.martillo && Object.keys(p.weapons).length < 3 ? 2.4 : 6; // con el martillo hay que dejar que se acerquen
    for (const e of g.enemies) { if (e.dead || e.spawnT > 0) continue; const dx = h.x - e.x, dz = h.z - e.z, d = Math.hypot(dx, dz); if (d < RR && d > 0.01) { const w = (RR - d) / RR / d; rx += dx * w; rz += dz * w; } }
    const rl = Math.hypot(rx, rz);
    if (rl > 0.25) { mx = mx * 0.4 + rx / rl; mz = mz * 0.4 + rz / rl; }
    else if (!down && g.gems.length) {
      let gm = null, gd = 14; for (const q of g.gems) { const d = Math.hypot(q.x - h.x, q.z - h.z); if (d < gd) { gd = d; gm = q; } }
      if (gm && td > 4) go(gm.x, gm.z, 0.3);
    }
    // no acercarse al borde de la isla
    if (!g.isl.inside(h.x + mx * 2.5, h.z + mz * 2.5, 1)) { const a = Math.atan2(h.z, h.x); mx = -Math.cos(a) * 0.8 + mx * 0.3; mz = -Math.sin(a) * 0.8 + mz * 0.3; }
    const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    // esquivar proyectiles que vienen directos (de lado, como haría una persona)
    for (const q of g.projs) {
      if (q.team !== 1) continue;
      const rx = h.x - q.x, rz = h.z - q.z, d = Math.hypot(rx, rz);
      if (d > 5 || d < 0.01) continue;
      const sp = Math.hypot(q.vx, q.vz) || 1, ux = q.vx / sp, uz = q.vz / sp;
      const along = rx * ux + rz * uz, perp = rx * uz - rz * ux;
      if (along > 0 && Math.abs(perp) < 1.1) { const s = perp >= 0 ? 1 : -1; mx = uz * s; mz = -ux * s; break; }
    }
    // salir de las zonas anunciadas (explosiones, golpes de jefe, embestidas)
    for (const t of g.tels) {
      const dx = h.x - t.x, dz = h.z - t.z, d = Math.hypot(dx, dz);
      if (d < t.r + 0.8) { mx = dx / (d || 1); mz = dz / (d || 1); if (t.until - g.time < 0.45 && d < t.r) dash = true; break; }
    }
    // esquivar si va justo de vida y le rodean, o si un jefe embiste
    if ((p.hp < p.st.maxHp * 0.35 && td < 3) || (tgt?.boss && tgt.state === 13 && td < 6)) { dash = true; if (tgt) { const dx = h.x - tgt.x, dz = h.z - tgt.z, d = Math.hypot(dx, dz) || 1; mx = dx / d; mz = dz / d; } }
    const face = mx || mz ? Math.atan2(mx, mz) : h.face;
    stepHero(g.isl, h, { mx, mz, dash, face }, p.st.speed, dt);

    // (las armas disparan solas en el servidor)
    if (false) {
      const aim = Math.atan2(tgt.x - h.x, tgt.z - h.z) + (this.R() - 0.5) * 0.08;
      if (td < RANGE[hk]) g.attack(p, 'p', aim, tgt.x, tgt.z);
      const cluster = g.enemies.filter((e) => !e.dead && Math.hypot(e.x - tgt.x, e.z - tgt.z) < 5).length;
      if (p.cd.s <= 0 && td < (hk === 'forja' ? 8 : 14) && (cluster >= 3 || tgt.boss)) g.attack(p, 's', aim, tgt.x, tgt.z);
      if (p.cd.u <= 0) {
        if (hk === 'forja' && (near >= 4 || (tgt.boss && td < 4))) g.attack(p, 'u', aim, tgt.x, tgt.z);
        if (hk === 'alados' && (cluster >= 3 || tgt.boss) && td < 10) g.attack(p, 'u', aim, tgt.x, tgt.z);
      }
    }
    if (false) {
      const hurt = g.players.filter((q) => !q.gone && !q.dead && Math.hypot(q.h.x - h.x, q.h.z - h.z) < 6 && (q.downed || q.hp < q.st.maxHp * 0.5)).length;
      if (hurt >= 1) g.attack(p, 'u', h.face, h.x, h.z);
    }
  }
}
