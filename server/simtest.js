// Prueba sin cabeza: N bots juegan entre sí y se mide el rendimiento
import { Game } from './game/Game.js';
import { TICK_RATE } from '../shared/defs.js';

const n = +(process.argv[2] || 4);
const minutes = +(process.argv[3] || 12);
const mode = process.argv[4] || 'normal';
const facs = ['forja', 'espesura', 'alados'];
const players = [];
for (let i = 0; i < n; i++) players.push({ id: 'b' + i, name: 'Bot' + i, faction: facs[i % 3], team: i, color: i, bot: { difficulty: 'dificil' } });
const g = new Game({ players, mode, seed: 12345 });
console.log('Mapa', g.S, 'x', g.S, 'entidades', g.ents.size, 'faros', g.map.faros.length);
const caches = new Map(players.map((p) => [p.id, new Map()]));
let worst = 0, total = 0, snapBytes = 0, snaps = 0;
const ticks = minutes * 60 * TICK_RATE;
for (let i = 0; i < ticks && !g.over; i++) {
  const t0 = performance.now();
  g.step();
  if (g.tick % 2 === 0) {
    const all = g.serializeAll();
    for (const p of players) { const s = JSON.stringify(g.snapshotFor(p.id, caches.get(p.id), all)); snapBytes += s.length; snaps++; }
    g.clearFx();
  }
  const dt = performance.now() - t0;
  total += dt; if (dt > worst) worst = dt;
  if (g.tick % (TICK_RATE * 60) === 0) {
    const units = [...g.ents.values()].filter((e) => e.kind === 'u').length;
    const blds = [...g.ents.values()].filter((e) => e.kind === 'b').length;
    const brs = [...g.ents.values()].filter((e) => e.kind === 'br').length;
    console.log(`min ${g.tick / TICK_RATE / 60}: unidades ${units} edificios ${blds} puentes ${brs} | avg ${(total / g.tick).toFixed(2)}ms peor ${worst.toFixed(1)}ms | snap ${(snapBytes / snaps / 1024).toFixed(1)}KB | ` +
      g.players.map((p) => `${p.name}(${p.faction[0]}) e${Math.floor(p.res.e)} m${Math.floor(p.res.m)} pop${p.pop}/${p.popCap} era${p.era}${p.eliminated ? ' ELIM' : ''}`).join(' '));
    worst = 0;
  }
}
console.log('Fin:', g.over ? JSON.stringify(g.winners) : 'sin ganador', 'gloria', JSON.stringify(g.teamGloria()));
