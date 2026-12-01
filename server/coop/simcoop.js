// Prueba sin interfaz de Expedición: grupos de bots recorren la expedición.
// Falla (código 1) si una partida no termina, si nadie llega a la 2ª isla o un tick tarda demasiado.
import { CoopGame } from './CoopGame.js';

const CASES = [
  { n: 2, opts: { length: 'corta' } },
  { n: 3, opts: { length: 'completa' } }, // como juega un humano con sus 2 bots
  { n: 4, opts: { length: 'completa' } },
  { n: 12, opts: { length: 'corta', difficulty: 'dura' } },
];
const facs = ['forja', 'espesura', 'alados'];
let ok = true;
for (const c of CASES) {
  const players = [];
  for (let i = 0; i < c.n; i++) players.push({ id: 'b' + i, name: 'Bot' + i, color: i, faction: facs[i % 3], bot: { difficulty: 'normal' } });
  const g = new CoopGame({ players, mode: 'expedicion', seed: 41 + c.n, options: c.opts });
  let worst = 0, maxE = 0; const t0 = performance.now(); let ticks = 0;
  const log = [];
  for (; ticks < 30 * 60 * 25 && !g.over; ticks++) {
    const a = performance.now(); g.step(); worst = Math.max(worst, performance.now() - a);
    maxE = Math.max(maxE, g.enemies.length);
    for (const p of g.players) for (const e of g.takeEvents(p.id)) if (p.slot === 0 && ['island', 'guardian', 'cleared', 'win', 'lose'].includes(e.k)) log.push(`${e.k}${e.n != null ? e.n : ''}@${Math.round(g.runT)}s`);
  }
  const avg = (performance.now() - t0) / ticks;
  const st = g.players.reduce((s, p) => ({ k: s.k + p.stats.kills, d: s.d + p.stats.downs, r: s.r + p.stats.revives, b: s.b + p.stats.boons }), { k: 0, d: 0, r: 0, b: 0 });
  console.log(`${c.n} bots ${JSON.stringify(c.opts)}: ${g.over ? g.result : 'SIN TERMINAR'} · isla ${g.island + 1}/${g.total} · ${(g.runT / 60).toFixed(1)} min · bajas ${st.k} caídas ${st.d} reanimaciones ${st.r} mejoras ${st.b} · máx. enemigos ${maxE} · tick ${avg.toFixed(2)} ms (peor ${worst.toFixed(1)})`);
  console.log('   ' + log.join(' '));
  console.log('   niveles: ' + g.players.map((p) => p.lvl + ':' + Object.entries(p.weapons).map(([k, l]) => k + l).join('/')).join('  '));
  if (!g.over || (c.n >= 3 && g.island < 1) || worst > 60) ok = false;
}
process.exit(ok ? 0 : 1);
