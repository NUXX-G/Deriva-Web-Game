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
// 2) en campo abierto (sin pared al lado) declarar altura no debe servir de nada
const open = g.map.islands[0];
let y2 = open.top; const ox = open.cx, oz = open.cz;
Object.assign(p.m, { x: ox, y: y2, z: oz }); p.rise = 0; p.riseBonus = 0; p.airCredit = 0; p.budget = 5; p.lastUpdate = g.time;
let top2 = y2;
for (let t = 0; t < 300; t++) { g.time += 1 / 30; y2 += 0.25; g.applyState(p, { k: 'st', x: ox, y: y2, z: oz, vx: 0, vy: 7, vz: 0, yaw: 0, pitch: 0, f: 0, rc: 4 }); top2 = Math.max(top2, p.m.y); }
console.log(`tramposo en campo abierto: altura ganada ${(top2 - open.top).toFixed(2)} m (máx. legítimo de un salto ~1,9 m)`);
process.exit(gained < 8 && top2 - open.top < 2.2 ? 0 : 1);
