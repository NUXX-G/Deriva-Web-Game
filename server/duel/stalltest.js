// Prueba: un humano que no hace nada + bots. Las rondas tienen que avanzar solas:
// cuando el humano cae, los bots se reparten la ronda en ~3 s; ninguna ronda se eterniza.
import { DuelGame } from './DuelGame.js';
const players = [{ id: 'h', name: 'Humano', color: 0 }];
for (let i = 0; i < 3; i++) players.push({ id: 'b' + i, name: 'Bot' + i, color: i + 1, bot: { difficulty: ['normal', 'dificil', 'facil'][i] } });
const g = new DuelGame({ players, mode: 'rondas', seed: 5, options: { rounds: 'normal' } });
let roundStart = 0, worst = 0, rounds = 0, lastRound = g.round, botsonly = 0;
for (let t = 0; t < 60 * 60 * 8 && !g.over; t++) {
  g.step();
  for (const e of g.takeEvents('h')) if (e.k === 'botsonly') botsonly++;
  if (g.round !== lastRound) { worst = Math.max(worst, g.time - roundStart); roundStart = g.time; lastRound = g.round; rounds++; }
}
console.log(`rondas ${rounds} · terminada ${g.over} · ronda más larga ${worst.toFixed(1)} s · avisos "solo bots" ${botsonly} · ${(g.time / 60).toFixed(1)} min`);
process.exit(g.over && worst < 80 ? 0 : 1);
