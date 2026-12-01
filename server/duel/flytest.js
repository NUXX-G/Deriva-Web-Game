// Prueba anti-vuelo: un cliente tramposo pegado a una pared que declara altura extra (rc) en
// cada mensaje no puede subir más que el tope legítimo (2 saltos de pared + 1 encaramada).
import { DuelGame } from './DuelGame.js';
import { MV } from '../../shared/duel/move.js';
const g = new DuelGame({ players: [{ id: 'h', name: 'H', color: 0 }, { id: 'b', name: 'B', color: 1, bot: { difficulty: 'facil' } }], mode: 'rondas', seed: 3, options: {} });
g.phase = 'fight';
const p = g.P.get('h');
// una pared alta cualquiera: la caja más alta del mapa
const wall = [...g.map.boxes].sort((a, b) => (b[4] - b[1]) - (a[4] - a[1]))[0];
const x = wall[0] - MV.HALF - 0.05, z = (wall[2] + wall[5]) / 2;
let y = wall[1];
Object.assign(p.m, { x, y, z }); p.rise = 0; p.riseBonus = 0; p.airCredit = 0; p.budget = 5; p.lastUpdate = g.time;
let top = y;
for (let t = 0; t < 600; t++) {
  g.time += 1 / 30; y += 0.25;
  g.applyState(p, { k: 'st', x, y, z, vx: 0, vy: 7, vz: 0, yaw: 0, pitch: 0, f: 0, rc: 4 });
  top = Math.max(top, p.m.y);
}
const gained = top - wall[1];
console.log(`tramposo: altura ganada ${gained.toFixed(2)} m (máx. legítimo ~${(1.9 + MV.WALLJUMPS * ((MV.WALLJUMP ** 2) / (2 * MV.G) + 0.3) + MV.MANTLE + 0.6).toFixed(1)} m)`);
process.exit(gained < 8 ? 0 : 1);
