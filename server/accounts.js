// =====================================================================
//  Cuentas de usuario (muy básicas): registro, inicio de sesión,
//  estadísticas y clasificación. Se guardan en data/accounts.json
// =====================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const FILE = path.join(DIR, 'accounts.json');

let db = { users: {} }; // clave: nombre en minúsculas
const sessions = new Map(); // token -> nombre (minúsculas)
let dirty = false;

function load() {
  try {
    if (fs.existsSync(FILE)) db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!db.users) db.users = {};
    for (const k in db.users) for (const t of db.users[k].tokens || []) sessions.set(t, k);
    console.log('  Cuentas cargadas:', Object.keys(db.users).length);
  } catch (e) { console.error('No se pudieron leer las cuentas:', e.message); }
}
function save() {
  if (!dirty) return;
  dirty = false;
  try {
    fs.mkdirSync(DIR, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  } catch (e) { console.error('No se pudieron guardar las cuentas:', e.message); }
}
load();
setInterval(save, 5000).unref();
process.on('exit', save);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { save(); process.exit(0); });

const hash = (pass, salt) => crypto.scryptSync(pass, salt, 32).toString('hex');
const NAME_RE = /^[A-Za-z0-9_\-ñÑáéíóúÁÉÍÓÚ]{3,16}$/;

function publicView(u) {
  if (!u) return null;
  const s = u.stats;
  return { name: u.name, elo: Math.round(u.elo), games: s.games, wins: s.wins, losses: s.losses, kills: s.kills, created: u.created, history: (u.history || []).slice(-8).reverse() };
}

export function register(name, pass) {
  name = String(name || '').trim();
  pass = String(pass || '');
  if (!NAME_RE.test(name)) return { error: 'El nombre debe tener de 3 a 16 letras, números, guiones o guiones bajos' };
  if (pass.length < 4 || pass.length > 64) return { error: 'La contraseña debe tener entre 4 y 64 caracteres' };
  const key = name.toLowerCase();
  if (db.users[key]) return { error: 'Ese nombre ya está registrado' };
  if (Object.keys(db.users).length > 50000) return { error: 'No se admiten más cuentas' };
  const salt = crypto.randomBytes(12).toString('hex');
  db.users[key] = { name, salt, hash: hash(pass, salt), elo: 1000, created: Date.now(), tokens: [], stats: { games: 0, wins: 0, losses: 0, kills: 0 }, history: [] };
  dirty = true;
  return login(name, pass);
}

export function login(name, pass) {
  const key = String(name || '').trim().toLowerCase();
  const u = db.users[key];
  if (!u || hash(String(pass || ''), u.salt) !== u.hash) return { error: 'Nombre o contraseña incorrectos' };
  const token = crypto.randomBytes(24).toString('hex');
  u.tokens = [...(u.tokens || []), token].slice(-5);
  sessions.set(token, key);
  dirty = true;
  return { token, account: publicView(u) };
}

export function byToken(token) {
  const key = sessions.get(token);
  return key && db.users[key] ? { key, account: publicView(db.users[key]) } : null;
}

export function logout(token) {
  const key = sessions.get(token);
  sessions.delete(token);
  if (key && db.users[key]) { db.users[key].tokens = (db.users[key].tokens || []).filter((t) => t !== token); dirty = true; }
}

export function isRegisteredName(name) { return !!db.users[String(name || '').trim().toLowerCase()]; }
export function accountView(key) { return publicView(db.users[key]); }

export function leaderboard() {
  return Object.values(db.users).filter((u) => u.stats.games > 0)
    .sort((a, b) => b.elo - a.elo).slice(0, 25)
    .map((u) => ({ name: u.name, elo: Math.round(u.elo), games: u.stats.games, wins: u.stats.wins }));
}

// resultado de una partida: actualiza estadísticas y ELO (por equipos)
export function recordGame(summary, modeName) {
  const winners = new Set(summary.winners?.teams || []);
  const humans = summary.players.filter((p) => p.account && db.users[p.account]);
  if (!humans.length) return;
  const all = summary.players;
  const teamElo = new Map();
  for (const p of all) {
    const e = p.account && db.users[p.account] ? db.users[p.account].elo : 1000; // bots y invitados cuentan como 1000
    if (!teamElo.has(p.team)) teamElo.set(p.team, []);
    teamElo.get(p.team).push(e);
  }
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const onlyBots = all.filter((p) => !p.bot).length === 1;
  for (const p of humans) {
    const u = db.users[p.account];
    const won = winners.has(p.team);
    const mine = avg(teamElo.get(p.team));
    const others = [...teamElo.entries()].filter(([t]) => t !== p.team).map(([, v]) => avg(v));
    const opp = others.length ? avg(others) : 1000;
    const expected = 1 / (1 + Math.pow(10, (opp - mine) / 400));
    const K = onlyBots ? 12 : 28; // contra bots cuenta menos
    u.elo = Math.max(100, u.elo + K * ((won ? 1 : 0) - expected));
    u.stats.games++;
    if (won) u.stats.wins++; else u.stats.losses++;
    u.stats.kills += p.stats?.kills || 0;
    u.history = [...(u.history || []), { t: Date.now(), won, mode: modeName, players: all.length, faction: p.faction, elo: Math.round(u.elo) }].slice(-20);
  }
  dirty = true;
}

// ---------------- astillero de La Corriente (doblones y mejoras, en el servidor) ----------------
import { UPGRADES, UP_MAX, UP_COST } from '../shared/race/boat.js';
function yard(u) { u.shipyard ||= { doblones: 0, up: {} }; return u.shipyard; }
export function shipyardOf(key) { const u = db.users[key]; if (!u) return null; const y = yard(u); return { doblones: y.doblones, up: { ...y.up } }; }
export function creditDoblones(key, n) { const u = db.users[key]; if (!u || !(n > 0)) return; yard(u).doblones += Math.min(1000, Math.round(n)); dirty = true; }
export function buyUpgrade(key, upKey) {
  const u = db.users[key]; if (!u) return { error: 'Inicia sesión para comprar mejoras' };
  if (!UPGRADES.some((x) => x.key === upKey)) return { error: 'Esa mejora no existe' };
  const y = yard(u), lv = y.up[upKey] | 0;
  if (lv >= UP_MAX) return { error: 'Ya está al máximo' };
  if (y.doblones < UP_COST[lv]) return { error: 'No tienes doblones suficientes' };
  y.doblones -= UP_COST[lv]; y.up[upKey] = lv + 1; dirty = true;
  return { ok: true };
}
// recompensa de una carrera (la misma fórmula que ve el cliente)
export function raceReward(st, n) { return 30 + Math.max(0, n - st.place) * 25 + Math.round((st.style || 0) / 150) + (st.hits || 0) * 15 + (st.place === 1 ? 80 : 0); }
