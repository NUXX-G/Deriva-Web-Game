// Prueba sin interfaz de Duelo: partidas de bots en los tres modos.
// Falla (código 1) si una partida no termina, nadie hace bajas o un tick tarda demasiado.
import { DuelGame } from './DuelGame.js';

const diffs = ['facil', 'normal', 'dificil', 'experto'];
const CASES = [
  { mode: 'rondas', n: 4, opts: { rounds: 'corto' } },
  { mode: 'equipos', n: 6, opts: { rounds: 'corto' } },
  { mode: 'caos', n: 8, opts: {} },
  { mode: 'rondas', n: 20, opts: { rounds: 'corto' } },
];
let ok = true;
for (const c of CASES) {
  const players = [];
  for (let i = 0; i < c.n; i++) players.push({ id: 'b' + i, name: 'Bot' + i, color: i, bot: { difficulty: diffs[i % 4] } });
  const g = new DuelGame({ players, mode: c.mode, seed: 77 + c.n, options: c.opts });
  let worst = 0, ticks = 0, kills = { shot: 0, head: 0, push: 0, fall: 0, storm: 0 }, shots = 0;
  const t0 = performance.now();
  for (; ticks < 60 * 60 * (c.n > 10 ? 14 : 8) && !g.over; ticks++) {
    const a = performance.now(); g.step(); worst = Math.max(worst, performance.now() - a);
    for (const p of g.players) for (const e of g.takeEvents(p.id)) { if (p.slot === 0) { if (e.k === 'kill') kills[e.how] = (kills[e.how] || 0) + 1; if (e.k === 'shot') shots++; } }
  }
  const avg = (performance.now() - t0) / ticks;
  const k = g.players.reduce((s, p) => s + p.stats.kills, 0);
  const best = [...g.players].sort((a, b) => b.stats.kills - a.stats.kills).slice(0, 3).map((p) => `${p.bot.difficulty}:${p.stats.kills}k/${p.stats.rounds}r`).join(' ');
  console.log(`${c.mode} ${c.n} bots: ${g.over ? 'terminada' : 'SIN TERMINAR'} en ${(g.time / 60).toFixed(1)} min · ${g.round} rondas · bajas ${k} ${JSON.stringify(kills)} · disparos ${shots} · top ${best} · tick medio ${avg.toFixed(2)} ms, peor ${worst.toFixed(1)} ms`);
  if (!g.over || !k || worst > 60) ok = false;
}
process.exit(ok ? 0 : 1);
