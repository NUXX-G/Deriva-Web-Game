// Prueba de integración de salas: arranca el servidor real, crea una sala por WebSocket
// de cada juego listo, añade bots, juega hasta el final y comprueba que no hay errores.
// Uso: node server/roomtest.js   (sale con código 1 si algo falla)
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import { GAMES } from '../shared/games.js';

const PORT = 3990 + Math.floor(Math.random() * 9);
const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), IP: '127.0.0.1', DATA_DIR: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
srv.stdout.on('data', (d) => (log += d));
srv.stderr.on('data', (d) => (log += d));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// la carrera se juega entera (sprint); Duelo y Expedición, 40 s de partida real (sus partidas
// completas las cubren simduel.js y simcoop.js). Imperios tiene simtest.
const CASES = [
  { game: 'race', mode: 'sprint', opts: { track: 'anillo' }, bots: 3, timeout: 150 },
  ...(GAMES.duel?.ready ? [{ game: 'duel', mode: Object.keys(GAMES.duel.modes)[0], opts: { rounds: 'corto' }, bots: 3, timeout: 60, runFor: 40 }] : []),
  ...(GAMES.coop?.ready ? [{ game: 'coop', mode: Object.keys(GAMES.coop.modes)[0], opts: { length: 'corta' }, bots: 3, timeout: 60, runFor: 40 }] : []),
];

function play(c) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    const send = (m) => ws.send(JSON.stringify(m));
    let snaps = 0, started = false, botsAdded = false;
    const done = (ok, why) => { clearTimeout(to); try { ws.close(); } catch {} resolve({ ok, why, snaps }); };
    const to = setTimeout(() => done(false, 'tiempo agotado'), c.timeout * 1000);
    ws.on('open', () => send({ t: 'hello', name: 'Prueba' }));
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      if (m.t === 'welcome') send({ t: 'createRoom', game: c.game, mode: c.mode, public: false, name: 'prueba' });
      if (m.t === 'room' && m.room.state === 'lobby' && !botsAdded) {
        botsAdded = true;
        if (m.room.kind !== c.game) return done(false, 'la sala no es de ' + c.game);
        send({ t: 'roomCfg', opts: c.opts });
        for (let i = 0; i < c.bots; i++) send({ t: 'addBot', difficulty: 'experto' });
        setTimeout(() => { send({ t: 'ready', v: true }); send({ t: 'start' }); }, 300);
      }
      if (m.t === 'start') { started = true; if (c.runFor) setTimeout(() => done(snaps > c.runFor * 5, `${c.runFor} s de partida sin cortes`), c.runFor * 1000); }
      if (m.t === 's') snaps++;
      if (m.t === 'error') return done(false, 'error: ' + m.text);
      if (m.t === 'end') done(started && snaps > 20, 'fin: ' + JSON.stringify(m.summary.winners));
    });
    ws.on('error', (e) => done(false, String(e)));
  });
}

let ok = true;
for (let i = 0; i < 40 && !/escuchando|listening|http:\/\//i.test(log); i++) await sleep(250);
for (const c of CASES) {
  const r = await play(c);
  console.log(`${GAMES[c.game].name} (${c.mode}): ${r.ok ? 'OK' : 'FALLO'} · ${r.snaps} snapshots · ${r.why}`);
  if (!r.ok) ok = false;
}
const errs = log.split('\n').filter((l) => /error|TypeError|ReferenceError/i.test(l) && !/Error guardando/.test(l));
if (errs.length) { console.log('Errores del servidor:\n' + [...new Set(errs)].slice(0, 10).join('\n')); ok = false; }
srv.kill();
process.exit(ok ? 0 : 1);
