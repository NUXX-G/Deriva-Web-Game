// Prueba: subir TODAS las escaleras de varios mapas con la física del cliente y la validación
// del servidor, como en una partida real. Falla si el servidor corrige (devuelve) al jugador
// o si no se llega arriba. (Antes el servidor comprobaba el apoyo con un rayo desde el centro
// del cuerpo y, en una escalera, a partir del 4.º escalón te devolvía abajo.)
import { DuelGame } from './DuelGame.js';
import { MV, newMover, stepMover } from '../../shared/duel/move.js';

let fails = 0, climbs = 0;
for (let seed = 1; seed <= 24; seed++) {
  const g = new DuelGame({ players: [{ id: 'h', name: 'Humano', color: 0 }, { id: 'b', name: 'Bot', color: 1, bot: { difficulty: 'facil' } }], mode: 'rondas', seed, options: {} });
  g.phase = 'fight';
  const p = g.P.get('h');
  const map = g.map;
  // escaleras: grupos de cajas consecutivas que suben (las de las casetas y las de los puentes)
  const steps = map.solids.filter((s) => s.stair);
  const flights = new Map();
  for (const s of steps) { const k = s.stair; if (!flights.has(k)) flights.set(k, []); flights.get(k).push(s.b); }
  for (const [, fl] of flights) {
    fl.sort((a, b) => a[4] - b[4]);
    const lo = fl[0], hi = fl[fl.length - 1];
    // dirección de subida: del centro del primer escalón al del último
    const cx = (b) => (b[0] + b[3]) / 2, cz = (b) => (b[2] + b[5]) / 2;
    let ux = cx(hi) - cx(lo), uz = cz(hi) - cz(lo); const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    // salida: un metro y medio antes del primer escalón, a ras de suelo
    const sx = cx(lo) - ux * 1.6, sz = cz(lo) - uz * 1.6, sy = lo[1];
    const m = newMover(sx, sy + 0.01, sz, Math.atan2(-ux, -uz));
    m.ground = true;
    Object.assign(p.m, { x: m.x, y: m.y, z: m.z }); p.alive = true; p.rise = 0; p.budget = 5; p.lastUpdate = g.time;
    let fixes = 0;
    const tgt = hi[4];
    for (let t = 0; t < 60 * 4 && m.y < tgt - 0.05; t++) {
      stepMover(map, m, { f: 1, s: 0, yaw: Math.atan2(-ux, -uz), pitch: 0 });
      g.time += MV.DT;
      const before = g.takeEvents('h').length;
      g.applyState(p, { k: 'st', x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, vz: m.vz, yaw: m.yaw, pitch: 0, f: m.ground ? 4 : 0 });
      const evs = g.takeEvents('h');
      if (evs.some((e) => e.k === 'fix')) fixes++;
      void before;
    }
    climbs++;
    if (fixes || m.y < tgt - 0.05) { fails++; console.log(`semilla ${seed}: escalera hasta y=${tgt.toFixed(2)} · llegó a ${m.y.toFixed(2)} · correcciones del servidor ${fixes}`); }
  }
}
console.log(`Escaleras: ${climbs - fails}/${climbs} subidas sin correcciones`);
process.exit(fails || !climbs ? 1 : 0);
