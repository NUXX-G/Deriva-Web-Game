// =====================================================================
//  DERIVA - Servidor HTTP + WebSocket
//  npm run dev   -> Vite en modo middleware (recarga en caliente)
//  npm start     -> sirve la build de /dist
// =====================================================================
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { handle, leave, disconnected, listRooms, activeGames, broadcastAll, roomExists, roomBrief } from './rooms.js';
import { byToken, isRegisteredName } from './accounts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEV = process.argv.includes('--dev');
const PORT = +(process.env.PORT || 3000);
// alwaysdata (y otros alojamientos) indican la IP en la que escuchar con la variable IP
const HOST = process.env.IP || process.env.HOST || '0.0.0.0';
// ruta base opcional (vacía = raíz). Se aceptan peticiones con y sin ella.
const BASE = (process.env.BASE_PATH ?? '/deriva').replace(/\/+$/, '');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

let vite = null;
if (DEV) {
  const { createServer } = await import('vite');
  vite = await createServer({ configFile: path.join(ROOT, 'vite.config.js'), server: { middlewareMode: true, hmr: { port: PORT + 1 } }, appType: 'spa' });
}

// ---------------- archivos estáticos (en memoria, con gzip) ----------------
const DIST = path.join(ROOT, 'dist');
const files = new Map();
function loadDist() {
  files.clear();
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir)) {
      const full = path.join(dir, f);
      if (fs.statSync(full).isDirectory()) { walk(full); continue; }
      const data = fs.readFileSync(full);
      const ext = path.extname(full);
      const rel = '/' + path.relative(DIST, full).split(path.sep).join('/');
      const gz = /\.(js|css|html|svg|json)$/.test(ext) ? zlib.gzipSync(data, { level: 9 }) : null;
      files.set(rel, { data, gz, type: MIME[ext] || 'application/octet-stream', html: ext === '.html' });
    }
  };
  walk(DIST);
}
if (!DEV) {
  loadDist();
  if (!files.has('/index.html')) console.warn('  AVISO: no existe dist/. Ejecuta "npm run build" antes de "npm start".');
}

const server = http.createServer((req, res) => {
  if (vite) return vite.middlewares(req, res);
  let p = (req.url || '/').split('?')[0];
  try { p = decodeURIComponent(p); } catch { res.writeHead(400); res.end(); return; }
  // el juego puede servirse en la raíz o bajo una ruta (p. ej. /deriva en alwaysdata)
  if (BASE && p === BASE) { res.writeHead(301, { Location: BASE + '/' }); res.end(); return; }
  if (BASE && p.startsWith(BASE + '/')) p = p.slice(BASE.length);
  if (p === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end('ok ' + (process.env.DERIVA_COMMIT || 'dev').slice(0, 7)); return; }
  const f = files.get(p) || (path.extname(p) ? null : files.get('/index.html'));
  if (!f) {
    res.writeHead(files.size ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(files.size ? 'No encontrado' : 'Ejecuta "npm run build" primero o usa "npm run dev"');
    return;
  }
  const headers = { 'Content-Type': f.type, 'Cache-Control': f.html ? 'no-cache' : 'public, max-age=31536000, immutable', Vary: 'Accept-Encoding' };
  if (f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    headers['Content-Encoding'] = 'gzip';
    res.writeHead(200, headers); res.end(f.gz);
  } else { res.writeHead(200, headers); res.end(f.data); }
});

// ---------------- WebSocket ----------------
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024, perMessageDeflate: { threshold: 256, zlibDeflateOptions: { level: 3 } } });
const clientsByToken = new Map();
server.on('upgrade', (req, socket, head) => {
  const u = (req.url || '').split('?')[0];
  if (u === '/ws' || (BASE && u === BASE + '/ws')) wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  else socket.destroy();
});

// latido: mantiene viva la conexión tras proxies y detecta clientes muertos
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.alive === false) { ws.terminate(); continue; }
    ws.alive = false;
    try { ws.ping(); } catch {}
  }
}, 25000);

wss.on('connection', (ws) => {
  let client = null;
  ws.alive = true;
  ws.on('pong', () => (ws.alive = true));
  let budget = 60, last = Date.now();
  ws.on('message', (data) => {
    // límite de mensajes: ~40/s sostenidos con ráfagas de 60
    const now = Date.now();
    budget = Math.min(60, budget + ((now - last) / 1000) * 40);
    last = now;
    if (budget < 1) return;
    budget--;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'hello') {
      const name = String(m.name || 'Jugador').replace(/[<>]/g, '').slice(0, 18).trim() || 'Jugador';
      const tok = typeof m.token === 'string' && m.token.length < 64 ? m.token : null;
      if (tok && clientsByToken.has(tok)) {
        client = clientsByToken.get(tok);
        if (client.ws && client.ws !== ws) { try { client.ws.close(); } catch {} }
        client.ws = ws;
        client.name = name;
      } else {
        client = { id: 'p' + crypto.randomBytes(5).toString('hex'), token: crypto.randomBytes(16).toString('hex'), name, ws, room: null };
        clientsByToken.set(client.token, client);
      }
      // sesión de cuenta (opcional)
      const acc = typeof m.acc === 'string' ? byToken(m.acc) : null;
      if (acc) { client.account = acc.key; client.accToken = m.acc; client.name = acc.account.name; }
      else if (!client.account && isRegisteredName(client.name)) client.name = client.name.slice(0, 15) + '*';
      if (client.room && !roomExists(client.room)) client.room = null;
      // resume:false = el jugador abre el portal sin enlace de sala: no se le mete a la fuerza en la
      // partida que dejó a medias; el cliente le pregunta si quiere volver o abandonarla
      const resume = m.resume !== false;
      ws.send(JSON.stringify({ t: 'welcome', id: client.id, token: client.token, room: resume ? client.room : null, pending: !resume && client.room ? roomBrief(client.room) : null, name: client.name, account: acc ? acc.account : null }));
      if (client.room && resume) handle(client, { t: 'joinRoom', code: client.room });
      return;
    }
    if (!client) return;
    if (m.t === 'ping') { ws.send(JSON.stringify({ t: 'pong', c: m.c })); return; }
    try { handle(client, m); } catch (e) { console.error('Error manejando', m.t, e); }
  });
  ws.on('close', () => {
    if (client && client.ws === ws) {
      client.ws = null;
      disconnected(client);
    }
  });
});

// limpiar clientes inactivos
setInterval(() => {
  for (const [tok, c] of clientsByToken) if (!c.ws && !c.room) clientsByToken.delete(tok);
}, 60000);

// ---------------- reinicio tras un despliegue ----------------
// El despliegue (scripts/deploy.sh) toca el archivo .restart. Si hay partidas en curso se espera
// a que terminen (máx. 20 min) avisando a los jugadores; luego el proceso sale y el alojamiento
// lo vuelve a lanzar con el código nuevo.
const RESTART_FILE = path.join(ROOT, '.restart');
const mtimeOf = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
let restartSeen = mtimeOf(RESTART_FILE), restartAt = 0;
if (!DEV) setInterval(() => {
  const m = mtimeOf(RESTART_FILE);
  if (m !== restartSeen && !restartAt) {
    restartSeen = m;
    restartAt = Date.now();
    console.log('  Nueva versión desplegada: reinicio pendiente');
    broadcastAll({ t: 'chat', from: 'Servidor', color: 7, text: 'Hay una nueva versión de DERIVA. El servidor se reiniciará al terminar las partidas en curso.' });
  }
  if (restartAt && (activeGames() === 0 || Date.now() - restartAt > 20 * 60 * 1000)) {
    console.log('  Reiniciando para cargar la nueva versión');
    process.exit(0);
  }
}, 5000).unref();

process.on('uncaughtException', (e) => console.error('Error no controlado:', e));
process.on('unhandledRejection', (e) => console.error('Promesa rechazada:', e));

server.listen(PORT, HOST, () => {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i.family === 'IPv4' && !i.internal) ips.push(i.address);
  console.log('\n  DERIVA listo' + (DEV ? ' (modo desarrollo)' : ''));
  console.log('  Local:     http://localhost:' + PORT);
  for (const ip of ips) console.log('  En tu red: http://' + ip + ':' + PORT + '   <- pásale esto a tus amigos');
  console.log('');
});
