// Prueba sin interfaz de La Corriente: 6 bots en cada circuito.
// Falla (código 1) si en algún circuito nadie termina o un tick tarda demasiado.
import { RaceGame } from './RaceGame.js';
import { TRACKS } from '../../shared/race/track.js';

const diffs = ['facil', 'normal', 'dificil', 'experto'];
let ok = true;
for (const track of Object.keys(TRACKS)) {
  const players = [];
  for (let i = 0; i < 6; i++) players.push({ id: 'b' + i, name: 'Bot' + i, color: i, bot: { difficulty: diffs[i % 4] }, look: { hull: i % 3 } });
  const g = new RaceGame({ players, mode: 'sprint', seed: 11, options: { track, collisions: 'on' } });
  let worst = 0;
  for (let i = 0; i < 30 * 150 && !g.over; i++) {
    const t0 = performance.now(); g.step(); worst = Math.max(worst, performance.now() - t0);
    for (const p of g.players) g.takeEvents(p.id);
  }
  const done = g.players.filter((p) => p.finished).length;
  const style = g.players.reduce((s, p) => s + (p.b.style || 0), 0);
  const hits = g.players.reduce((s, p) => s + p.stats.hits, 0);
  console.log(`${g.track.name}: ${done}/6 terminan · impactos de objetos ${hits} · ${g.over ? 'carrera cerrada' : 'SIN CERRAR'} · estilo total ${Math.round(style)} · peor tick ${worst.toFixed(1)} ms`);
  if (!done || !g.over || worst > 40) ok = false;
}
process.exit(ok ? 0 : 1);
