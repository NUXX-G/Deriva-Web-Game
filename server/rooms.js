// =====================================================================
//  Salas, lobby y bucle de partida
// =====================================================================
import { createGame } from './games.js';
import { GAMES, sanitizeOpts } from '../shared/games.js';
import { MODES, MAX_PLAYERS, MIN_PLAYERS, FACTIONS, TICK_RATE, SNAP_EVERY, PLAYER_COLORS, BOT_LEVELS } from '../shared/defs.js';
import { register, login, logout, leaderboard, recordGame, accountView, byToken, shipyardOf, creditDoblones, buyUpgrade, raceReward } from './accounts.js';

const rooms = new Map();
const BOT_NAMES = ['Aurelia', 'Brontes', 'Cirro', 'Dédalo', 'Estela', 'Fénix', 'Galerna', 'Halcyon', 'Ícaro', 'Jaspe', 'Kairos', 'Lumen', 'Mistral', 'Nimbo', 'Orión', 'Pólux', 'Quimera', 'Rayo', 'Siroco', 'Tifón', 'Umbra', 'Vega', 'Zéfiro'];

function code() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = ''; for (let i = 0; i < 4; i++) c += A[(Math.random() * A.length) | 0]; } while (rooms.has(c));
  return c;
}

function send(client, msg) {
  if (client && client.ws && client.ws.readyState === 1) client.ws.send(JSON.stringify(msg));
}

// ¿sigue existiendo la sala? (para reconectar sin avisos de error si ya se cerró)
export function roomExists(code) { return rooms.has(code); }
// resumen para avisar al volver al portal de que hay una partida a medias
export function roomBrief(code) { const r = rooms.get(code); return r ? { code: r.code, kind: r.kind, state: r.state } : null; }

export function listRooms() {
  const out = [];
  for (const r of rooms.values()) {
    if (!r.public) continue;
    out.push({ code: r.code, game: r.kind, name: r.name, mode: r.mode, players: r.slots.length, max: MAX_PLAYERS, state: r.state, host: r.slots.find((s) => s.id === r.host)?.name || '?' });
  }
  return out;
}

function roomView(r) {
  return {
    code: r.code, game: r.kind, kind: r.kind, name: r.name, mode: r.mode, public: r.public, host: r.host, state: r.state, teamsMode: r.teamsMode, teamsN: r.teamsN, opts: r.opts,
    slots: r.slots.map((s) => ({ id: s.id, name: s.name, faction: s.faction, team: s.team, color: s.color, ready: s.ready, bot: s.bot || null, look: s.look || null, online: s.bot ? true : !!s.client?.ws, elo: s.client?.account ? accountView(s.client.account)?.elo : null })),
  };
}

function broadcastRoom(r) {
  const v = roomView(r);
  for (const s of r.slots) if (s.client) send(s.client, { t: 'room', room: v });
}

function freeColor(r) {
  for (let i = 0; i < PLAYER_COLORS.length; i++) if (!r.slots.some((s) => s.color === i)) return i;
  return 0;
}
function freeTeam(r) {
  if (r.teamsMode === 'ffa') {
    for (let i = 0; i < MAX_PLAYERS; i++) if (!r.slots.some((s) => s.team === i)) return i;
  }
  let best = 0, bc = Infinity;
  for (let t = 0; t < r.teamsN; t++) { const c = r.slots.filter((s) => s.team === t).length; if (c < bc) { bc = c; best = t; } }
  return best;
}

function accountReply(client, res) {
  if (res.error) { send(client, { t: 'authError', text: res.error }); return; }
  const info = byToken(res.token);
  client.account = info.key;
  client.accToken = res.token;
  client.name = res.account.name;
  send(client, { t: 'account', token: res.token, account: res.account });
}

export function handle(client, m) {
  const r = client.room ? rooms.get(client.room) : null;
  switch (m.t) {
    case 'register': accountReply(client, register(m.name, m.pass)); break;
    case 'login': accountReply(client, login(m.name, m.pass)); break;
    case 'logout': if (client.accToken) logout(client.accToken); client.account = null; client.accToken = null; send(client, { t: 'account', account: null }); break;
    case 'me': if (client.account) send(client, { t: 'account', account: accountView(client.account) }); break;
    case 'leaderboard': send(client, { t: 'leaderboard', list: leaderboard() }); break;
    case 'shipyard': send(client, { t: 'shipyard', data: client.account ? shipyardOf(client.account) : null }); break;
    case 'buyUp': { const res = buyUpgrade(client.account, String(m.k || '')); if (res.error) send(client, { t: 'error', text: res.error }); send(client, { t: 'shipyard', data: client.account ? shipyardOf(client.account) : null }); break; }
    case 'listRooms': send(client, { t: 'rooms', rooms: listRooms() }); break;
    case 'createRoom': {
      leave(client);
      const kind = GAMES[m.game]?.ready ? m.game : 'rts';
      const G = GAMES[kind];
      const R = {
        code: code(), name: String(m.name || ('Sala de ' + client.name)).slice(0, 32),
        mode: G.modes[m.mode] ? m.mode : G.defaultMode, public: m.public !== false, host: client.id,
        kind, teamsMode: 'ffa', teamsN: 2, opts: sanitizeOpts(kind, {}, null), slots: [], state: 'lobby', game: null, timer: null, created: Date.now(),
      };
      rooms.set(R.code, R);
      join(client, R);
      break;
    }
    case 'joinRoom': {
      const R = rooms.get(String(m.code || '').toUpperCase().trim());
      if (!R) { send(client, { t: 'error', text: 'No existe ninguna sala con ese código' }); return; }
      // reconexión a partida en curso
      const existing = R.slots.find((s) => s.id === client.id);
      if (existing) { existing.client = client; existing.name = client.name; client.room = R.code; broadcastRoom(R); if (R.state === 'playing') sendStart(R, existing); return; }
      if (R.state !== 'lobby') { send(client, { t: 'error', text: 'La partida ya ha empezado' }); return; }
      if (R.slots.length >= MAX_PLAYERS) { send(client, { t: 'error', text: 'La sala está llena (máx. ' + MAX_PLAYERS + ')' }); return; }
      leave(client);
      join(client, R);
      break;
    }
    case 'leaveRoom': leave(client); send(client, { t: 'left' }); break;
    case 'slot': {
      if (!r || r.state !== 'lobby') return;
      let s = r.slots.find((x) => x.id === client.id);
      if (m.bot && r.host === client.id) s = r.slots.find((x) => x.id === m.bot);
      if (!s) return;
      if (m.faction && (FACTIONS[m.faction] || m.faction === 'random')) s.faction = m.faction;
      if (typeof m.team === 'number' && m.team >= 0 && m.team < MAX_PLAYERS) s.team = m.team;
      if (typeof m.color === 'number' && m.color >= 0 && m.color < PLAYER_COLORS.length && !r.slots.some((x) => x !== s && x.color === m.color)) s.color = m.color;
      if (m.difficulty && s.bot && BOT_LEVELS[m.difficulty]) s.bot.difficulty = m.difficulty;
      // aspecto (p. ej. el velero en La Corriente): números pequeños, nada más
      if (m.look && typeof m.look === 'object') {
        const look = {};
        for (const k of Object.keys(m.look).slice(0, 12)) if (/^[a-z0-9]{1,8}$/i.test(k) && Number.isInteger(m.look[k]) && m.look[k] >= 0 && m.look[k] < 64) look[k] = m.look[k];
        // dibujo de la vela: 48×48 píxeles, un dígito hexadecimal por píxel (índice de color)
        if (typeof m.look.pt === 'string' && m.look.pt.length === 2304 && /^[0-9a-f]+$/.test(m.look.pt)) look.pt = m.look.pt;
        s.look = look;
      }
      if (!s.bot) s.ready = false;
      broadcastRoom(r);
      break;
    }
    case 'ready': {
      if (!r || r.state !== 'lobby') return;
      const s = r.slots.find((x) => x.id === client.id);
      if (s) { s.ready = !!m.v; broadcastRoom(r); }
      break;
    }
    case 'roomCfg': {
      if (!r || r.host !== client.id || r.state !== 'lobby') return;
      if (GAMES[r.kind].modes[m.mode]) r.mode = m.mode;
      if (typeof m.public === 'boolean') r.public = m.public;
      if (typeof m.teamsN === 'number') r.teamsN = Math.max(2, Math.min(10, m.teamsN | 0));
      if (m.teamsMode === 'ffa' || m.teamsMode === 'teams' || typeof m.teamsN === 'number') {
        if (m.teamsMode) r.teamsMode = m.teamsMode;
        r.slots.forEach((s, i) => (s.team = r.teamsMode === 'ffa' ? i : i % r.teamsN));
      }
      if (m.opts && typeof m.opts === 'object' && r.kind !== 'rts') r.opts = sanitizeOpts(r.kind, r.opts, m.opts);
      else if (m.opts && typeof m.opts === 'object') {
        if (m.opts.startRes === 'normal' || m.opts.startRes === 'alto') r.opts.startRes = m.opts.startRes;
        if (typeof m.opts.faros === 'boolean') r.opts.faros = m.opts.faros;
        if (typeof m.opts.diplomacy === 'boolean') r.opts.diplomacy = m.opts.diplomacy;
      }
      for (const s of r.slots) if (!s.bot) s.ready = false;
      broadcastRoom(r);
      break;
    }
    case 'addBot': {
      if (!r || r.host !== client.id || r.state !== 'lobby' || r.slots.length >= MAX_PLAYERS) return;
      const used = new Set(r.slots.map((s) => s.name));
      const name = BOT_NAMES.find((n) => !used.has('Bot ' + n)) || 'X';
      const facs = Object.keys(FACTIONS);
      r.slots.push({ id: 'bot' + Math.random().toString(36).slice(2, 8), name: 'Bot ' + name, faction: facs[(Math.random() * 3) | 0], team: freeTeam(r), color: freeColor(r), ready: true, bot: { difficulty: BOT_LEVELS[m.difficulty] ? m.difficulty : 'normal' } });
      broadcastRoom(r);
      break;
    }
    case 'kick': {
      if (!r || r.host !== client.id || r.state !== 'lobby') return;
      const i = r.slots.findIndex((s) => s.id === m.id);
      if (i < 0 || m.id === client.id) return;
      const s = r.slots[i];
      r.slots.splice(i, 1);
      if (s.client) { s.client.room = null; send(s.client, { t: 'kicked' }); }
      broadcastRoom(r);
      break;
    }
    case 'chat': {
      if (!r) return;
      const text = String(m.text || '').slice(0, 200).trim();
      if (!text) return;
      const s = r.slots.find((x) => x.id === client.id);
      const toTeam = !!m.team && r.state === 'playing';
      for (const o of r.slots) {
        if (!o.client) continue;
        if (toTeam && o.team !== s?.team) continue;
        send(o.client, { t: 'chat', from: client.name, color: s?.color ?? 7, text, team: toTeam });
      }
      break;
    }
    case 'start': {
      if (!r || r.host !== client.id || r.state !== 'lobby') return;
      const err = canStart(r);
      if (err) { send(client, { t: 'error', text: err }); return; }
      startGame(r);
      break;
    }
    case 'cmd': {
      if (!r || r.state !== 'playing' || !r.game) return;
      r.game.command(client.id, m.c);
      break;
    }
    case 'backToLobby': {
      if (!r || r.state !== 'ended') return;
      r.state = 'lobby';
      r.game = null;
      for (const s of r.slots) if (!s.bot) s.ready = false;
      r.slots = r.slots.filter((s) => s.bot || s.client);
      broadcastRoom(r);
      break;
    }
  }
}

function canStart(r) {
  if (r.slots.length < MIN_PLAYERS) return 'Hacen falta al menos ' + MIN_PLAYERS + ' jugadores (puedes añadir bots)';
  const teams = new Set(r.slots.map((s) => s.team));
  if (GAMES[r.kind].teams && teams.size < 2) return 'Tiene que haber al menos dos equipos distintos';
  const notReady = r.slots.filter((s) => !s.bot && !s.ready && s.id !== r.host);
  if (notReady.length) return 'Faltan jugadores por marcar "Listo": ' + notReady.map((s) => s.name).join(', ');
  return null;
}

function join(client, R) {
  client.room = R.code;
  R.slots.push({ id: client.id, name: client.name, faction: 'forja', team: freeTeam(R), color: freeColor(R), ready: false, client });
  broadcastRoom(R);
}

export function leave(client) {
  const r = client.room ? rooms.get(client.room) : null;
  client.room = null;
  if (!r) return;
  const i = r.slots.findIndex((s) => s.id === client.id);
  try {
    if (i >= 0) {
      if (r.state === 'playing') {
        r.slots[i].client = null;
        if (r.game) {
          const p = r.game.P.get(client.id);
          if (p && !p.eliminated) r.game.eliminate?.(p, 'ha abandonado la partida');
        }
      } else r.slots.splice(i, 1);
    }
  } catch (e) { console.error('Error al sacar a un jugador de la partida', e); }
  finally { cleanup(r); }
}

export function disconnected(client) {
  const r = client.room ? rooms.get(client.room) : null;
  if (!r) return;
  const s = r.slots.find((x) => x.id === client.id);
  if (r.state === 'playing') {
    if (s) s.client = null; // puede reconectar
    for (const o of r.slots) if (o.client) send(o.client, { t: 'chat', from: 'Sistema', color: 7, text: client.name + ' se ha desconectado. Puede volver a entrar con el mismo navegador.' });
  } else {
    const i = r.slots.findIndex((x) => x.id === client.id);
    if (i >= 0) r.slots.splice(i, 1);
  }
  cleanup(r);
}

function cleanup(r) {
  const humans = r.slots.filter((s) => !s.bot && s.client);
  if (humans.length === 0) {
    if (r.state === 'playing') {
      // esperar 3 minutos por si alguien reconecta
      if (!r.abandonTimer) r.abandonTimer = setTimeout(() => destroy(r), 180000);
      return;
    }
    destroy(r);
    return;
  }
  if (r.abandonTimer) { clearTimeout(r.abandonTimer); r.abandonTimer = null; }
  if (!r.slots.some((s) => s.id === r.host && s.client)) r.host = humans[0].id;
  broadcastRoom(r);
}

function destroy(r) {
  if (r.timer) clearInterval(r.timer);
  rooms.delete(r.code);
}

// mejoras del astillero que valen de verdad: las compradas en el servidor (con cuenta). Las que dice
// el navegador de un invitado solo cuentan si no corre contra ningún otro humano.
function trustedLook(s, order) {
  const look = { ...(s.look || {}) };
  const keys = ['uv', 'uq', 'ut', 'ub'];
  if (s.bot) { for (const k of keys) delete look[k]; return look; }
  const acc = s.client?.account && shipyardOf(s.client.account);
  if (acc) { for (const k of keys) look[k] = acc.up[k] | 0; return look; }
  const otherHumans = order.some((o) => o !== s && !o.bot);
  if (otherHumans) for (const k of keys) delete look[k];
  return look;
}

function startGame(r) {
  const facs = Object.keys(FACTIONS);
  // normalizar equipos a 0..n-1
  const teamMap = new Map();
  for (const s of r.slots) if (!teamMap.has(s.team)) teamMap.set(s.team, teamMap.size);
  // orden: intercalar equipos para que los aliados no queden siempre juntos... en equipos, mejor juntos
  const order = [...r.slots];
  if (r.teamsMode === 'teams') order.sort((a, b) => teamMap.get(a.team) - teamMap.get(b.team));
  else order.sort(() => Math.random() - 0.5);
  const players = order.map((s) => ({
    id: s.id, name: s.name, faction: s.faction === 'random' ? facs[(Math.random() * 3) | 0] : s.faction,
    team: teamMap.get(s.team), color: s.color, bot: s.bot || null, account: s.client?.account || null, look: r.kind === 'race' ? trustedLook(s, order) : s.look || null,
  }));
  const options = r.kind === 'rts' ? { ...r.opts, diplomacy: r.teamsMode === 'ffa' && r.opts.diplomacy } : { ...r.opts };
  r.game = createGame(r.kind, { players, mode: r.mode, seed: (Math.random() * 2 ** 31) | 0, options });
  r.state = 'playing';
  r.caches = new Map();
  for (const s of r.slots) if (s.client) sendStart(r, s);
  broadcastRoom(r);
  let last = Date.now(), acc = 0;
  const stepMs = 1000 / (r.game.tickRate || TICK_RATE);
  const snapEvery = r.game.snapEvery || SNAP_EVERY;
  r.timer = setInterval(() => {
    const now = Date.now();
    acc += now - last; last = now;
    let n = 0;
    while (acc >= stepMs && n < 4) {
      acc -= stepMs; n++;
      const g = r.game;
      if (!g) return;
      g.step();
      if (g.tick % snapEvery === 0) {
        const all = g.serializeAll ? g.serializeAll() : null;
        for (const s of r.slots) {
          if (!s.client) { g.takeEvents(s.id); continue; }
          let cache = r.caches.get(s.id);
          if (!cache) { cache = new Map(); r.caches.set(s.id, cache); }
          send(s.client, g.snapshotFor(s.id, cache, all));
        }
        g.clearFx?.();
      }
      if (g.over) { finish(r); return; }
    }
    if (acc > stepMs * 10) acc = 0;
  }, stepMs / 2);
}

function sendStart(r, s) {
  r.caches?.set(s.id, new Map());
  send(s.client, { t: 'start', init: r.game.initFor(s.id) });
}

function finish(r) {
  clearInterval(r.timer);
  r.timer = null;
  const sum = r.game.summary();
  const G = GAMES[r.kind];
  try { recordGame(sum, (r.kind === 'rts' ? '' : G.name + ' · ') + (G.modes[r.mode]?.name || r.mode)); } catch (e) { console.error('Error guardando estadísticas', e); }
  if (r.kind === 'race') for (const p of sum.players) if (p.account) { const n = raceReward(p.stats, sum.players.length); p.stats.reward = n; creditDoblones(p.account, n); }
  r.state = 'ended';
  for (const s of r.slots) if (s.client) { send(s.client, { t: 'end', summary: sum }); if (s.client.account) send(s.client, { t: 'account', account: accountView(s.client.account) }); }
  broadcastRoom(r);
}

// número de partidas en curso (para no reiniciar el servidor en mitad de una)
export function activeGames() {
  let n = 0;
  for (const r of rooms.values()) if (r.state === 'playing') n++;
  return n;
}

// mensaje a todos los jugadores conectados en cualquier sala
export function broadcastAll(msg) {
  for (const r of rooms.values()) for (const s of r.slots) if (s.client) send(s.client, msg);
}
