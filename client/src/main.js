// =====================================================================
//  DERIVA - punto de entrada del cliente
// =====================================================================
import * as THREE from 'three';
import { MODES, FACTIONS, PLAYER_COLORS, MAX_PLAYERS, BOT_LEVELS, fmtTime } from '../../shared/defs.js';
import { GAMES as GAME_DEFS } from '../../shared/games.js';
import { RaceClient } from './race/race.js';
import { DuelClient } from './duel/duel.js';
import { CoopClient } from './coop/coop.js';
import { BoatEditor, loadLook } from './race/garage.js';
import { generateMap } from '../../shared/mapgen.js';
import { Stage, settings } from './game/scene.js';
import { Terrain } from './game/terrain.js';
import { crystalGeo, mineralGeo, addFog } from './game/models.js';
import { GameClient } from './game/game.js';
import { openHelp } from './ui/help.js';
import { atlasSVG } from './ui/atlas.js';
import { sfx, unlockAudio } from './game/audio.js';
import { VERSION } from './report.js';

const ui = document.getElementById('ui');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stage = new Stage(document.getElementById('view'));

// ---------------- avisos ----------------
const toastEl = document.getElementById('toast');
let toastT;
function toast(text, ok) {
  toastEl.textContent = text;
  toastEl.style.borderColor = ok ? '#7be38f' : '#ff6b5e';
  toastEl.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('on'), 2600);
}

// ---------------- red ----------------
const net = {
  ws: null, ready: false, id: null, queue: [], handlers: [],
  connect() {
    const base = location.pathname.replace(/[^/]*$/, '');
    const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + base + 'ws';
    const ws = (this.ws = new WebSocket(url));
    ws.onopen = () => {
      ws.send(JSON.stringify(app.helloMsg()));
    };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'welcome') {
        this.id = m.id; this.ready = true;
        localStorage.setItem('deriva.token', m.token);
        for (const q of this.queue) ws.send(JSON.stringify(q));
        this.queue = [];
        app.onWelcome(m);
        return;
      }
      app.onMessage(m);
    };
    ws.onclose = () => {
      this.ready = false;
      app.onDisconnect();
      setTimeout(() => this.connect(), 1500);
    };
  },
  send(m) {
    if (this.ready && this.ws.readyState === 1) this.ws.send(JSON.stringify(m));
    else this.queue.push(m);
  },
};

// ---------------- fondo del menú ----------------
class MenuBackdrop {
  constructor() {
    const map = generateMap(4, 'normal', 777);
    this.map = map;
    this.root = new THREE.Group();
    stage.scene.add(this.root);
    const tex = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat);
    tex.needsUpdate = true;
    const fog = { fogTex: { value: tex }, fogSize: { value: map.S } };
    this.terrain = new Terrain(this.root, map, fog, settings.quality);
    const cm = addFog(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, emissive: '#2fc9c0', emissiveIntensity: 0.75 }), fog);
    const mm = addFog(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, emissive: '#6a4fb0', emissiveIntensity: 0.25 }), fog);
    const ce = map.resources.filter((r) => r.type === 'eter'), mi = map.resources.filter((r) => r.type === 'mineral');
    const m4 = new THREE.Matrix4();
    const ci = new THREE.InstancedMesh(crystalGeo(false), cm, ce.length);
    ce.forEach((r, i) => ci.setMatrixAt(i, m4.makeRotationY(i).setPosition(r.x, 0, r.z)));
    const mi2 = new THREE.InstancedMesh(mineralGeo(), mm, mi.length);
    mi.forEach((r, i) => mi2.setMatrixAt(i, m4.makeRotationY(i).setPosition(r.x, 0, r.z)));
    this.root.add(ci, mi2);
    // errantes con sus recursos
    this.terrain.setRamps([]);
    stage.setLook(false);
    stage.layoutPuffs(map.cx, map.cz, map.S * 0.8);
    this.t = 0;
  }
  frame(dt) {
    this.t += dt;
    const m = this.map;
    const a = this.t * 0.035 + 0.6;
    const r = m.S * 0.62;
    const cam = stage.camera;
    cam.position.set(m.cx + Math.cos(a) * r, m.S * 0.34 + Math.sin(this.t * 0.1) * 4, m.cz + Math.sin(a) * r);
    cam.lookAt(m.cx + Math.cos(a + 1.2) * m.S * 0.12, -6, m.cz + Math.sin(a + 1.2) * m.S * 0.12);
    stage.followSun(new THREE.Vector3(m.cx, 0, m.cz));
    stage.sun.shadow.camera.left = -m.S * 0.6; stage.sun.shadow.camera.right = m.S * 0.6;
    stage.sun.shadow.camera.top = m.S * 0.6; stage.sun.shadow.camera.bottom = -m.S * 0.6;
    stage.sun.shadow.camera.far = 400;
    stage.sun.shadow.camera.updateProjectionMatrix();
    this.terrain.update(dt, true);
  }
  dispose() {
    stage.scene.remove(this.root);
    const sc = stage.sun.shadow.camera;
    sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.far = 260; sc.updateProjectionMatrix();
  }
}

// ---------------- aplicación ----------------
const app = {
  name: localStorage.getItem('deriva.name') || '',
  screen: null,
  room: null,
  game: null,
  backdrop: null,
  rooms: [],
  chatLog: [],

  start() {
    if (!this.name) this.name = 'Piloto' + Math.floor(100 + Math.random() * 900);
    // el enlace con el que se entró (#CODIGO): showHub() limpia el hash, así que se guarda antes
    const h = location.hash.replace('#', '').trim().toUpperCase();
    this.entryCode = /^[A-Z0-9]{4}$/.test(h) ? h : null;
    this.backdrop = new MenuBackdrop();
    this.showHub();
    net.connect();
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    setInterval(() => { if (this.screen === 'menu' && net.ready) net.send({ t: 'listRooms' }); }, 3000);
  },

  onWelcome(m) {
    this.myId = m.id;
    if (m.account) { this.account = m.account; this.name = m.account.name; }
    else { if (localStorage.getItem('deriva.acc')) localStorage.removeItem('deriva.acc'); this.account = null; if (m.name) this.name = m.name; }
    if (this.screen === 'menu' || this.screen === 'hub') this.renderAccount();
    if (this.screen === 'connecting') this.showMenu();
    const foot = ui.querySelector('.menu-foot .conn'); if (foot) foot.remove();
    net.send({ t: 'listRooms' });
    const code = this.entryCode || location.hash.replace('#', '').trim().toUpperCase();
    this.entryCode = null;
    if (!m.room && code.length === 4 && (this.screen === 'menu' || this.screen === 'hub')) net.send({ t: 'joinRoom', code });
    // partida que se dejó a medias: se pregunta en vez de meter al jugador a la fuerza
    this.pending = m.pending && m.pending.code !== code ? m.pending : null;
    this.renderPending();
  },

  onDisconnect() {
    if (this.game) this.game.hud?.banner?.('Conexión perdida. Reconectando…', 3000, true);
  },

  onMessage(m) {
    switch (m.t) {
      case 'rooms': this.rooms = m.rooms; if (this.screen === 'menu') this.renderRooms(); break;
      case 'room': {
        const prev = this.room;
        this.room = m.room;
        if (m.room.state === 'lobby' || m.room.state === 'ended') {
          if (this.game && m.room.state === 'lobby') this.leaveGame();
          if (!this.game) {
            if (this.screen !== 'lobby' || !prev || prev.code !== m.room.code || prev.kind !== m.room.kind) { this.chatLog = []; this.showLobby(); }
            else this.renderLobby();
          }
        }
        location.hash = m.room.code;
        break;
      }
      case 'start': this.startGame(m.init); break;
      case 's': if (this.game) this.game.onSnap(m); break;
      case 'end': if (this.game) this.game.showEnd(m.summary); break;
      case 'chat':
        if (this.game) this.game.onChat(m);
        else { this.chatLog.push(m); if (this.screen === 'lobby') this.renderChat(); }
        break;
      case 'error': toast(m.text); sfx('err'); break;
      case 'authError': toast(m.text); sfx('err'); break;
      case 'account':
        if (m.token) localStorage.setItem('deriva.acc', m.token);
        if (!m.account) localStorage.removeItem('deriva.acc');
        if (m.token && m.account) toast('Sesión iniciada como ' + m.account.name, true);
        this.account = m.account;
        if (m.account) { this.name = m.account.name; localStorage.setItem('deriva.name', this.name); }
        if (this.screen === 'menu' || this.screen === 'hub') this.renderAccount();
        if (this.game && this.game.ended && m.account) this.game.showAccount?.(m.account);
        break;
      case 'leaderboard': this.leader = m.list; if (this.screen === 'menu') this.renderRooms(); break;
      case 'shipyard': this.garage?.setYard?.(m.data); break;
      case 'left':
        this.room = null; location.hash = '';
        if (this.dropping) { this.dropping = false; toast('Partida abandonada', true); break; } // se quedó en el portal
        if (this.game) this.leaveGame();
        this.showMenu(); break;
      case 'kicked': this.room = null; location.hash = ''; this.showMenu(); toast('El anfitrión te ha expulsado de la sala'); break;
    }
  },

  // ---------------- portal: todos los juegos ----------------
  showHub() {
    this.garage?.dispose(); this.garage = null;
    this.screen = 'hub';
    if (!this.backdrop) this.backdrop = new MenuBackdrop();
    location.hash = '';
    // cada juego es un lugar del mundo
    const PLACES = {
      rts: { place: 'El Archipiélago Central', voice: 'Donde los Faros canalizan el éter y cada isla tiene tres dueños y ningún notario.' },
      race: { place: 'La Corriente', voice: 'El vendaval que rodea el centro. Los veleros más rápidos lo cruzan de lado, y a veces de canto.' },
      coop: { place: 'Más allá de los Faros', voice: 'Islas sin nombre, guardianes sin dueño y, al final, algo muy grande que camina sobre las nubes.' },
      duel: { place: 'Islotes del Desafío', voice: 'Rocas diminutas donde se resuelven las deudas de honor. Gana quien sigue en pie… o quien sigue en la roca.' },
    };
    const order = ['rts', 'race', 'coop', 'duel'];
    ui.innerHTML = `
      <div class="hub atlas-hub">
        <div class="hub-side plate">
          <div class="brand"><h1>DERIVA</h1><span class="drift-line"></span>
            <p>Hace mil años la Gran Piedra de Éter se partió y el mundo quedó flotando sobre un mar de nubes. Esta es la carta del archipiélago: elige adónde zarpar.</p></div>
          <div class="actions"><button class="btn ghost" id="h-lore">De qué va DERIVA <small>Historia del mundo</small></button></div>
          <div id="m-account"></div>
          <nav class="destinos" aria-label="Destinos">${order.map((k) => `<button class="dest" data-game="${k}" style="--acc:${GAME_DEFS[k].color}"><b>${esc(GAME_DEFS[k].name)}</b><small>${esc(PLACES[k].place)}</small></button>`).join('')}</nav>
          <div class="ficha plate" id="h-ficha"></div>
        </div>
        <div class="atlas">${atlasSVG()}</div>
        <div class="menu-foot">${net.ready ? '' : '<span class="conn">Conectando con el servidor… </span>'}<span class="ver">v${VERSION} · <a href="https://github.com/NUXX-G/Deriva-Web-Game" target="_blank" rel="noopener">Código en GitHub</a> · <a href="https://github.com/NUXX-G/Deriva-Web-Game/issues/new/choose" target="_blank" rel="noopener">Informar de un fallo</a></span></div>
      </div>`;
    this.renderAccount();
    ui.querySelector('#h-lore').onclick = () => openHelp(ui, null, 0);
    const ficha = ui.querySelector('#h-ficha');
    const show = (k) => {
      const G = GAME_DEFS[k], P = PLACES[k];
      ficha.style.setProperty('--acc', G.color);
      ficha.innerHTML = `<span class="f-place">${esc(P.place)}</span><h2>${esc(G.name)}</h2><span class="f-genre">${esc(G.genre)} · ${G.players.join('-')} jugadores</span>
        <p class="f-voice">«${esc(P.voice)}»</p><p>${esc(G.desc)}</p>${G.ready ? '<button class="btn primary" id="h-go">Zarpar hacia aquí</button>' : '<span class="badge">En desarrollo</span>'}`;
      const go = ficha.querySelector('#h-go'); if (go) go.onclick = () => enter(k);
      ui.querySelectorAll('[data-game]').forEach((el) => el.classList.toggle('active', el.dataset.game === k));
    };
    const enter = (k) => {
      if (GAME_DEFS[k]?.ready) { sfx('click'); this.showMenu(k); }
      else toast('Este juego está en desarrollo. ¡Muy pronto!', true);
    };
    ui.querySelectorAll('[data-game]').forEach((el) => {
      const k = el.dataset.game;
      el.addEventListener('mouseenter', () => show(k));
      el.addEventListener('focus', () => show(k));
      el.addEventListener('click', () => { if (el.classList.contains('active') || el.tagName === 'BUTTON' || matchMedia('(hover: hover)').matches) enter(k); else show(k); });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(k); } });
    });
    show(this.menuKind || 'rts');
    this.renderPending();
  },

  // ---------------- menú de Imperios (RTS) ----------------
  showMenu(kind = this.menuKind || 'rts') {
    this.garage?.dispose(); this.garage = null;
    this.screen = 'menu';
    this.menuKind = kind;
    const G = GAME_DEFS[kind];
    if (!this.backdrop) this.backdrop = new MenuBackdrop();
    const VOICE = {
      rts: ['Mesa de guerra', '«Si flota, se remacha. Si no flota, también.»', 'dicho de la Forja'],
      race: ['Tablón de regatas', '«La Corriente no perdona, pero se deja derrapar.»', 'viejo patrón de velero'],
      coop: ['Cuaderno de expedición', '«Día tres: el mapa se acaba aquí. Seguimos.»', 'diario de un cartógrafo extraviado'],
      duel: ['Cartel de desafío', '«Se busca a alguien que aguante en la roca. Razón: el abismo.»', 'tablón de los Islotes'],
    }[kind];
    const createHint = { rts: 'Eliges modo y facción', race: 'Eliges circuito y velero', coop: 'Eliges a tu héroe', duel: 'Eliges arena y armas' }[kind];
    const soloHint = kind === 'rts' ? 'Partida rápida contra un bot' : 'Tú contra ' + G.soloBots + ' bots';
    ui.innerHTML = `
      <div class="menu" data-kind="${kind}" style="--acc:${G.color}">
        <div class="menu-col plate">
          <button class="btn ghost small back" id="m-back">← Todos los juegos</button>
          <div class="brand">
            <span class="menu-seal">${esc(VOICE[0])}</span>
            <h1 class="sub-title">${esc(G.name.toUpperCase())}</h1>
            <span class="drift-line"></span>
            <p>${esc(G.tagline)}</p>
          </div>
          <div class="actions">
            <button class="btn primary" id="m-create">Crear partida <small>${createHint}</small></button>
            <div class="join-row"><input type="text" id="m-code" maxlength="4" placeholder="CÓDIGO" aria-label="Código de sala"><button class="btn" id="m-join">Unirse</button></div>
            <button class="btn" id="m-solo">${kind === 'rts' ? 'Practicar contra un bot' : 'Jugar solo con bots'} <small>${soloHint}</small></button>
            <button class="btn ghost" id="m-lore">De qué va DERIVA <small>Historia</small></button>
            <button class="btn ghost" id="m-help">Cómo se juega <small>F1</small></button>
          </div>
          <div id="m-account"></div>
          <blockquote class="menu-quote">${esc(VOICE[1])}<cite>— ${esc(VOICE[2])}</cite></blockquote>
        </div>
        <div class="spacer"></div>
        <div class="rooms plate">
          <div class="seg tabs" id="m-tabs"><button data-tab="rooms" aria-pressed="${this.tab !== 'rank'}">Salas abiertas</button><button data-tab="rank" aria-pressed="${this.tab === 'rank'}">Clasificación</button></div>
          <p class="hint" id="m-hint"></p>
          <div id="m-rooms"></div>
        </div>
        <div class="menu-foot">${net.ready ? '' : '<span class="conn">Conectando con el servidor… </span>'}<span class="ver">v${VERSION} · <a href="https://github.com/NUXX-G/Deriva-Web-Game/issues/new/choose" target="_blank" rel="noopener">Informar de un fallo</a></span></div>
      </div>`;
    const saveName = () => {
      const nameIn = ui.querySelector('#m-name');
      if (nameIn) { this.name = nameIn.value.trim() || this.name; localStorage.setItem('deriva.name', this.name); }
    };
    this.renderAccount();
    ui.querySelector('#m-tabs').onclick = (e) => {
      const b = e.target.closest('[data-tab]'); if (!b) return;
      this.tab = b.dataset.tab;
      ui.querySelectorAll('#m-tabs button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      if (this.tab === 'rank') net.send({ t: 'leaderboard' });
      this.renderRooms();
    };
    ui.querySelector('#m-lore').onclick = () => openHelp(ui, null, 0);
    ui.querySelector('#m-back').onclick = () => this.showHub();
    ui.querySelector('#m-create').onclick = () => { saveName(); this.ensureName(); net.send({ t: 'createRoom', game: kind }); sfx('click'); };
    ui.querySelector('#m-solo').onclick = () => { saveName(); this.ensureName(); this.soloPending = kind; net.send({ t: 'createRoom', game: kind, mode: kind === 'rts' ? 'rapida' : undefined, public: false }); sfx('click'); };
    const join = () => { saveName(); this.ensureName(); const c = ui.querySelector('#m-code').value.trim().toUpperCase(); if (c.length !== 4) { toast('El código tiene 4 caracteres'); return; } net.send({ t: 'joinRoom', code: c }); };
    ui.querySelector('#m-join').onclick = join;
    ui.querySelector('#m-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
    ui.querySelector('#m-help').onclick = () => openHelp(ui, null, 0, kind);
    this.renderRooms();
    this.renderPending();
  },

  // caja de cuenta del menú principal
  renderAccount() {
    const box = ui.querySelector('#m-account');
    if (!box) return;
    const a = this.account;
    if (a) {
      const wr = a.games ? Math.round((a.wins / a.games) * 100) : 0;
      box.innerHTML = `<div class="acc glass">
        <div class="acc-top"><div><span class="acc-label">Sesión iniciada</span><b class="acc-name">${esc(a.name)}</b></div><button class="btn small ghost" id="a-out">Cerrar sesión</button></div>
        <div class="acc-stats"><span><b>${a.elo}</b> ELO</span><span><b>${a.games}</b> partidas</span><span><b>${a.wins}</b> victorias (${wr}%)</span><span><b>${a.kills}</b> bajas</span></div>
        ${a.history?.length ? `<div class="acc-hist">${a.history.slice(0, 5).map((h) => `<i class="${h.won ? 'w' : 'l'}" title="${h.won ? 'Victoria' : 'Derrota'} · ${esc(h.mode)} · ${h.players} jugadores">${h.won ? 'V' : 'D'}</i>`).join('')}<small>últimas partidas</small></div>` : ''}
      </div>`;
      box.querySelector('#a-out').onclick = () => { net.send({ t: 'logout' }); localStorage.removeItem('deriva.acc'); };
      return;
    }
    box.innerHTML = `<label class="field">Tu nombre (como invitado)
        <input type="text" id="m-name" maxlength="18" value="${esc(this.name)}" autocomplete="off">
      </label>
      <details class="acc-login"${this.loginOpen ? ' open' : ''}><summary>Entrar con una cuenta <small>opcional: guarda estadísticas y ELO</small></summary>
        <div class="acc-form">
          <input type="text" id="a-user" maxlength="16" placeholder="Usuario" autocomplete="username">
          <input type="password" id="a-pass" maxlength="64" placeholder="Contraseña" autocomplete="current-password">
          <div class="acc-btns"><button class="btn small primary" id="a-login">Entrar</button><button class="btn small" id="a-reg">Crear cuenta</button></div>
          <small class="hint">Solo necesitas un nombre y una contraseña. Sin correo ni datos personales.</small>
        </div>
      </details>`;
    const nameIn = box.querySelector('#m-name');
    nameIn.addEventListener('change', () => { this.name = nameIn.value.trim() || this.name; localStorage.setItem('deriva.name', this.name); net.send(this.helloMsg()); });
    const det = box.querySelector('details');
    det.addEventListener('toggle', () => (this.loginOpen = det.open));
    const send = (t) => {
      const name = box.querySelector('#a-user').value.trim(), pass = box.querySelector('#a-pass').value;
      if (!name || !pass) { toast('Escribe usuario y contraseña'); return; }
      net.send({ t, name, pass });
    };
    box.querySelector('#a-login').onclick = () => send('login');
    box.querySelector('#a-reg').onclick = () => send('register');
    box.querySelector('#a-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') send('login'); });
  },

  ensureName() { net.send(this.helloMsg()); },
  // resume: volver solo a la partida si se entró con su enlace o se estaba dentro (reconexión tras un corte)
  helloMsg() { return { t: 'hello', name: this.name, token: localStorage.getItem('deriva.token'), acc: localStorage.getItem('deriva.acc') || undefined, resume: !!(this.room || this.game || this.entryCode) }; },

  renderPending() {
    document.getElementById('pending-bar')?.remove();
    const p = this.pending;
    if (!p || this.game || (this.screen !== 'hub' && this.screen !== 'menu')) return;
    const G = GAME_DEFS[p.kind] || GAME_DEFS.rts;
    const bar = document.createElement('div');
    bar.id = 'pending-bar'; bar.className = 'pending plate'; bar.style.setProperty('--acc', G.color);
    bar.innerHTML = `<span><b>Tienes una partida de ${esc(G.name)} a medias</b><small>Sala ${esc(p.code)} · ${p.state === 'playing' ? 'sigue en juego sin ti' : 'te espera en la sala'}</small></span>
      <button class="btn primary small" id="pb-back">Volver a la partida</button><button class="btn ghost small" id="pb-drop">Abandonarla</button>`;
    ui.appendChild(bar);
    bar.querySelector('#pb-back').onclick = () => { this.pending = null; bar.remove(); net.send({ t: 'joinRoom', code: p.code }); };
    bar.querySelector('#pb-drop').onclick = () => { this.pending = null; this.dropping = true; bar.remove(); net.send({ t: 'leaveRoom' }); };
  },

  renderRooms() {
    const box = ui.querySelector('#m-rooms');
    if (!box) return;
    const foot = ui.querySelector('.menu-foot');
    if (foot && net.ready) foot.querySelector('.conn')?.remove();
    const hint = ui.querySelector('#m-hint');
    if (this.tab === 'rank') {
      if (hint) hint.textContent = 'Los mejores jugadores registrados según su ELO. Gana partidas para subir.';
      const list = this.leader || [];
      box.innerHTML = list.length ? `<table class="rank"><tr><th>#</th><th>Jugador</th><th>ELO</th><th>Partidas</th><th>Victorias</th></tr>${list.map((u, i) => `<tr class="${this.account && u.name === this.account.name ? 'me' : ''}"><td>${i + 1}</td><td>${esc(u.name)}</td><td><b>${u.elo}</b></td><td>${u.games}</td><td>${u.wins}</td></tr>`).join('')}</table>` : '<p class="hint" style="margin:0">Aún nadie ha jugado una partida con cuenta. ¡Sé el primero!</p>';
      return;
    }
    if (hint) hint.textContent = 'Partidas públicas en este servidor. Haz clic para unirte.';
    if (!this.rooms.length) { box.innerHTML = '<p class="hint" style="margin:0">Todavía no hay salas. Crea una y pásales el código a tus amigos.</p>'; return; }
    box.innerHTML = this.rooms.filter((r) => (r.game || 'rts') === (this.menuKind || 'rts')).map((r) => `<div class="room-item" data-code="${r.code}" tabindex="0" role="button">
      <b>${esc(r.name)}</b><span class="code">${r.code}</span>
      <span>${GAME_DEFS[r.game || 'rts']?.modes[r.mode]?.name || r.mode} · ${r.players}/${r.max} jugadores${r.state !== 'lobby' ? ' · en curso' : ''}</span></div>`).join('');
    box.querySelectorAll('.room-item').forEach((el) => {
      const go = () => { this.ensureName(); net.send({ t: 'joinRoom', code: el.dataset.code }); };
      el.onclick = go;
      el.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    });
  },

  // ---------------- sala ----------------
  showLobby() {
    this.screen = 'lobby';
    if (!this.backdrop) this.backdrop = new MenuBackdrop();
    this.garage?.dispose(); this.garage = null;
    const kind = this.room?.kind || 'rts';
    const G = GAME_DEFS[kind];
    ui.innerHTML = `<div class="lobby" data-kind="${kind}" style="--acc:${G.color}">
      <div class="lobby-main">
        <div class="lobby-head plate">
          <div><span class="kicker">${esc(G.name)}</span><h2 id="l-name"></h2><span id="l-sub" style="color:var(--nube-3)"></span></div>
          <div class="room-code"><span>Código de sala (clic para copiar el enlace)</span><b id="l-code" title="Copiar enlace"></b></div>
        </div>
        <div class="modes" id="l-modes"></div>
        <div class="lobby-bar">
          ${kind === 'rts' ? `<div class="seg" id="l-teams"><button data-v="ffa">Todos contra todos</button><button data-v="teams">Por equipos</button></div>
          <select id="l-teamsn" aria-label="Número de equipos" title="Número de equipos"></select>
          <div class="seg" id="l-res" title="Recursos iniciales"><button data-v="normal">Recursos normales</button><button data-v="alto">Recursos altos</button></div>
          <label class="opt" title="Opcional. Desactivado: solo gana el último en pie (o el que tenga más Gloria si se acaba el tiempo). Los Faros siempre dan recursos."><input type="checkbox" id="l-faros"> Victoria también por Faros</label>
          <label class="opt" title="Solo en todos contra todos: los jugadores pueden firmar y romper pactos durante la partida"><input type="checkbox" id="l-diplo"> Diplomacia libre</label>` : '<span id="l-gopts" class="gopts"></span>'}
          <span class="grow"></span>
          <span id="l-host-tools"></span>
        </div>
        <div class="slots plate" id="l-slots"></div>
        <div class="lobby-bar">
          <button class="btn ghost" id="l-leave">Salir</button>
          <button class="btn ghost" id="l-help">Cómo se juega</button>
          <span class="grow"></span>
          <span id="l-status" style="color:var(--nube-3);font-size:14px"></span>
          <button class="btn" id="l-ready">Estoy listo</button>
          <button class="btn primary" id="l-start">Empezar partida</button>
        </div>
      </div>
      <div class="lobby-side">
        <div class="faction-info plate" id="l-fac"></div>
        <div class="chat plate"><div class="log" id="l-log"></div><input type="text" id="l-chat" maxlength="200" placeholder="Escribe en el chat y pulsa Intro"></div>
      </div>
    </div>`;
    ui.querySelector('#l-leave').onclick = () => { net.send({ t: 'leaveRoom' }); };
    ui.querySelector('#l-help').onclick = () => openHelp(ui, null, 0, this.room?.kind || 'rts');
    ui.querySelector('#l-ready').onclick = () => { const me = this.room.slots.find((s) => s.id === this.myId); net.send({ t: 'ready', v: !me?.ready }); sfx('click'); };
    ui.querySelector('#l-start').onclick = () => { net.send({ t: 'start' }); sfx('click'); };
    ui.querySelector('#l-code').onclick = () => {
      const link = location.origin + location.pathname.replace(/[^/]*$/, '') + '#' + this.room.code;
      navigator.clipboard?.writeText(link).then(() => toast('Enlace copiado: ' + link, true), () => toast('Código: ' + this.room.code, true));
    };
    const lt = ui.querySelector('#l-teams');
    if (lt) lt.onclick = (e) => { const b = e.target.closest('[data-v]'); if (b && this.isHost()) net.send({ t: 'roomCfg', teamsMode: b.dataset.v }); };
    if (kind === 'race') this.garage = new BoatEditor(ui.querySelector('#l-fac'), () => this.sendLook(), this.account ? { send: (msg) => net.send(msg) } : null);
    ui.querySelector('#l-chat').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const t = e.target.value.trim(); if (t) net.send({ t: 'chat', text: t }); e.target.value = ''; }
    });
    this.renderLobby();
    this.renderChat();
    if (this.soloPending && this.isHost()) {
      const kind = this.room.kind || 'rts';
      this.soloPending = false;
      if (kind === 'rts') net.send({ t: 'addBot', difficulty: 'facil' });
      else { const mix = ['normal', 'facil', 'dificil', 'normal', 'experto', 'facil', 'dificil']; for (let i = 0; i < GAME_DEFS[kind].soloBots; i++) net.send({ t: 'addBot', difficulty: mix[i % mix.length] }); }
    }
    if (this.room.kind === 'race') this.sendLook();
  },

  isHost() { return this.room && this.room.host === this.myId; },

  sendLook() { if (this.room?.kind === 'race') net.send({ t: 'slot', look: loadLook() }); },

  // sala de los juegos que no son Imperios: modos, opciones del juego, pilotos y bots
  renderLobbyGeneric() {
    const r = this.room, G = GAME_DEFS[r.kind];
    const host = this.isHost();
    const me = r.slots.find((s) => s.id === this.myId);
    ui.querySelector('#l-name').textContent = r.name;
    ui.querySelector('#l-sub').textContent = (r.public ? 'Sala pública' : 'Sala privada') + ' · ' + r.slots.length + '/' + MAX_PLAYERS + ' jugadores' + (r.state === 'ended' ? ' · la partida terminó' : '');
    ui.querySelector('#l-code').textContent = r.code;
    ui.querySelector('#l-modes').innerHTML = Object.values(G.modes).map((m) => `<button class="mode-card" data-m="${m.key}" aria-pressed="${r.mode === m.key}" ${host ? '' : 'disabled'}>
      <h3>${esc(m.name)}</h3>${m.laps && m.laps < 99 ? `<span class="dur">${m.laps} ${m.laps === 1 ? 'vuelta' : 'vueltas'}</span>` : ''}<p>${esc(m.blurb)}</p></button>`).join('');
    ui.querySelectorAll('.mode-card').forEach((b) => (b.onclick = () => host && net.send({ t: 'roomCfg', mode: b.dataset.m })));
    const o = r.opts || {};
    ui.querySelector('#l-gopts').innerHTML = Object.entries(G.options).map(([k, op]) => `<label class="opt" title="${esc(op.desc)}">${esc(op.name)}
      <select data-opt="${k}" ${host ? '' : 'disabled'}>${op.values.map(([v, n]) => `<option value="${v}" ${o[k] === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`).join('');
    ui.querySelectorAll('[data-opt]').forEach((s) => (s.onchange = () => net.send({ t: 'roomCfg', opts: { [s.dataset.opt]: s.value } })));
    ui.querySelector('#l-host-tools').innerHTML = host ? Object.entries(BOT_LEVELS).map(([k, b]) => `<button class="btn small" data-bot="${k}" title="${esc(b.desc)}">+ Bot ${b.name.toLowerCase()}</button>`).join(' ') : '';
    ui.querySelectorAll('[data-bot]').forEach((b) => (b.onclick = () => net.send({ t: 'addBot', difficulty: b.dataset.bot })));
    const facSel = (s) => G.factions && (s.id === this.myId || (s.bot && host)) ? `<select data-k="faction" aria-label="Facción">${Object.values(FACTIONS).map((f) => `<option value="${f.key}" ${s.faction === f.key ? 'selected' : ''}>${f.name}</option>`).join('')}<option value="random" ${s.faction === 'random' ? 'selected' : ''}>Aleatoria</option></select>` : G.factions ? `<small class="fac">${FACTIONS[s.faction]?.name || 'Aleatoria'}</small>` : '';
    const rows = r.slots.map((s) => `<div class="slot gslot ${G.factions ? 'fslot' : ''}" data-id="${s.id}">
        <span class="sw" style="background:${PLAYER_COLORS[s.color].hex}"></span>${facSel(s)}
        <span class="nm">${esc(s.name)}${s.id === r.host ? '<small>anfitrión</small>' : ''}${s.elo ? '<small>ELO ' + s.elo + '</small>' : ''}${s.bot ? `<small>bot ${(BOT_LEVELS[s.bot.difficulty]?.name || 'Normal').toLowerCase()}</small>` : ''}${!s.online ? '<small>desconectado</small>' : ''}</span>
        ${s.bot && host ? `<select data-k="difficulty" aria-label="Dificultad del bot">${Object.entries(BOT_LEVELS).map(([k, b]) => `<option value="${k}" ${s.bot.difficulty === k ? 'selected' : ''}>${b.name}</option>`).join('')}</select>` : '<span></span>'}
        <span class="rd ${s.ready || s.bot ? 'on' : ''}">${s.bot ? 'Listo' : s.id === r.host ? 'Anfitrión' : s.ready ? 'Listo' : 'Esperando'}</span>
        ${host && s.id !== this.myId ? `<button class="btn small ghost" data-kick="${s.id}" aria-label="Quitar">✕</button>` : '<span></span>'}
      </div>`);
    if (r.slots.length < MAX_PLAYERS) rows.push(`<div class="slot empty"><span>Hueco libre: comparte el código <b style="color:var(--laton);font-style:normal">${r.code}</b> o añade un bot</span><span></span></div>`);
    ui.querySelector('#l-slots').innerHTML = rows.join('');
    ui.querySelectorAll('#l-slots select').forEach((sel) => (sel.onchange = () => {
      const id = sel.closest('.slot').dataset.id, bot = id !== this.myId ? id : undefined;
      net.send(sel.dataset.k === 'faction' ? { t: 'slot', bot, faction: sel.value } : { t: 'slot', bot: id, difficulty: sel.value });
    }));
    ui.querySelectorAll('[data-kick]').forEach((b) => (b.onclick = () => net.send({ t: 'kick', id: b.dataset.kick })));
    const readyBtn = ui.querySelector('#l-ready'), startBtn = ui.querySelector('#l-start');
    readyBtn.style.display = host ? 'none' : '';
    readyBtn.textContent = me?.ready ? 'Ya no estoy listo' : 'Estoy listo';
    startBtn.style.display = host ? '' : 'none';
    const notReady = r.slots.filter((s) => !s.bot && !s.ready && s.id !== r.host);
    let status = r.slots.length < 2 ? 'Hacen falta al menos 2 jugadores (añade bots para jugar solo).' : notReady.length ? 'Esperando a: ' + notReady.map((s) => s.name).join(', ') : host ? 'Todo listo.' : 'Esperando a que el anfitrión empiece.';
    if (r.state === 'ended') status = 'La partida ha terminado. Vuelve a la sala desde la pantalla de resultados.';
    ui.querySelector('#l-status').textContent = status;
    startBtn.disabled = r.slots.length < 2 || notReady.length > 0 || r.state === 'ended';
  },

  renderLobby() {
    const r = this.room;
    if (!r || this.screen !== 'lobby') return;
    if ((r.kind || 'rts') !== 'rts') { this.renderLobbyGeneric(); return; }
    const host = this.isHost();
    const me = r.slots.find((s) => s.id === this.myId);
    ui.querySelector('#l-name').textContent = r.name;
    ui.querySelector('#l-sub').textContent = (r.public ? 'Sala pública' : 'Sala privada') + ' · ' + r.slots.length + '/' + MAX_PLAYERS + ' jugadores' + (r.state === 'ended' ? ' · la partida terminó' : '');
    ui.querySelector('#l-code').textContent = r.code;
    ui.querySelector('#l-modes').innerHTML = Object.values(MODES).map((m) => `<button class="mode-card" data-m="${m.key}" aria-pressed="${r.mode === m.key}" ${host ? '' : 'disabled'}>
      <h3>${m.name}</h3><span class="dur">${m.duration ? fmtTime(m.duration) + ' min' : 'Sin límite'}</span><p>${m.blurb}</p></button>`).join('');
    ui.querySelectorAll('.mode-card').forEach((b) => (b.onclick = () => host && net.send({ t: 'roomCfg', mode: b.dataset.m })));
    ui.querySelectorAll('#l-teams button').forEach((b) => { b.setAttribute('aria-pressed', r.teamsMode === b.dataset.v); b.disabled = !host; });
    // opciones de partida
    const tn = ui.querySelector('#l-teamsn');
    tn.innerHTML = [2, 3, 4, 5, 6, 8, 10].map((n) => `<option value="${n}" ${r.teamsN === n ? 'selected' : ''}>${n} equipos</option>`).join('');
    tn.style.display = r.teamsMode === 'teams' ? '' : 'none';
    tn.disabled = !host;
    tn.onchange = () => net.send({ t: 'roomCfg', teamsN: +tn.value });
    const o = r.opts || {};
    ui.querySelectorAll('#l-res button').forEach((b) => { b.setAttribute('aria-pressed', (o.startRes || 'normal') === b.dataset.v); b.disabled = !host; b.onclick = () => net.send({ t: 'roomCfg', opts: { startRes: b.dataset.v } }); });
    const fa = ui.querySelector('#l-faros'), di = ui.querySelector('#l-diplo');
    fa.checked = o.faros === true; fa.disabled = !host; fa.onchange = () => net.send({ t: 'roomCfg', opts: { faros: fa.checked } });
    di.checked = !!o.diplomacy; di.disabled = !host || r.teamsMode !== 'ffa'; di.onchange = () => net.send({ t: 'roomCfg', opts: { diplomacy: di.checked } });
    di.parentElement.style.opacity = r.teamsMode === 'ffa' ? '' : '0.45';
    ui.querySelector("#l-host-tools").innerHTML = host ? Object.entries(BOT_LEVELS).map(([k, b]) => `<button class="btn small" data-bot="${k}" title="${b.desc}">+ Bot ${b.name.toLowerCase()}</button>`).join(" ") : "";
    ui.querySelectorAll('[data-bot]').forEach((b) => (b.onclick = () => net.send({ t: 'addBot', difficulty: b.dataset.bot })));

    const teamOpts = (sel) => {
        const n = r.teamsMode === 'ffa' ? MAX_PLAYERS : r.teamsN;
      let o = '';
      for (let i = 0; i < n; i++) o += `<option value="${i}" ${sel === i ? 'selected' : ''}>Equipo ${i + 1}</option>`;
      return o;
    };
    const facOpts = (sel) => Object.values(FACTIONS).map((f) => `<option value="${f.key}" ${sel === f.key ? 'selected' : ''}>${f.name}</option>`).join('') + `<option value="random" ${sel === 'random' ? 'selected' : ''}>Aleatoria</option>`;
    const rows = r.slots.map((s) => {
      const editable = s.id === this.myId || (host && s.bot);
      return `<div class="slot" data-id="${s.id}">
        <span class="sw" style="background:${PLAYER_COLORS[s.color].hex}" data-color="${s.id}" title="${editable ? 'Cambiar color' : PLAYER_COLORS[s.color].name}"></span>
        <span class="nm">${esc(s.name)}${s.id === r.host ? '<small>anfitrión</small>' : ''}${s.elo ? '<small>ELO ' + s.elo + '</small>' : ''}${s.bot ? `<small>bot ${(BOT_LEVELS[s.bot.difficulty]?.name || 'Normal').toLowerCase()}</small>` : ''}${!s.online ? '<small>desconectado</small>' : ''}</span>
        <select data-k="faction" ${editable ? '' : 'disabled'} aria-label="Facción">${facOpts(s.faction)}</select>
        ${s.bot && host ? `<select data-k="difficulty" aria-label="Dificultad del bot">${Object.entries(BOT_LEVELS).map(([k, b]) => `<option value="${k}" ${s.bot.difficulty === k ? 'selected' : ''}>${b.name}</option>`).join('')}</select>` : ''}
        <select data-k="team" ${editable ? '' : 'disabled'} aria-label="Equipo">${teamOpts(s.team)}</select>
        <span class="rd ${s.ready || s.bot ? 'on' : ''}">${s.bot ? 'Listo' : s.id === r.host ? 'Anfitrión' : s.ready ? 'Listo' : 'Esperando'}</span>
        ${host && s.id !== this.myId ? `<button class="btn small ghost" data-kick="${s.id}" aria-label="Quitar">✕</button>` : '<span></span>'}
      </div>`;
    });
    for (let i = r.slots.length; i < Math.max(2, Math.min(MAX_PLAYERS, r.slots.length + 1)); i++) rows.push(`<div class="slot empty"><span>Hueco libre: comparte el código <b style="color:var(--laton);font-style:normal">${r.code}</b> o añade un bot</span><span></span></div>`);
    ui.querySelector('#l-slots').innerHTML = rows.join('');
    ui.querySelectorAll('#l-slots select').forEach((sel) => {
      sel.onchange = () => {
        const id = sel.closest('.slot').dataset.id;
        const msg = { t: 'slot' };
        if (id !== this.myId) msg.bot = id;
        msg[sel.dataset.k] = sel.dataset.k === 'team' ? +sel.value : sel.value;
        net.send(msg);
        if (sel.dataset.k === 'faction') this.renderFaction(sel.value);
      };
    });
    ui.querySelectorAll('[data-color]').forEach((el) => {
      el.onclick = () => {
        const id = el.dataset.color;
        if (id !== this.myId && !(host && r.slots.find((s) => s.id === id)?.bot)) return;
        const used = new Set(r.slots.map((s) => s.color));
        const cur = r.slots.find((s) => s.id === id).color;
        for (let k = 1; k <= PLAYER_COLORS.length; k++) {
          const c = (cur + k) % PLAYER_COLORS.length;
          if (!used.has(c)) { const msg = { t: 'slot', color: c }; if (id !== this.myId) msg.bot = id; net.send(msg); break; }
        }
      };
    });
    ui.querySelectorAll('[data-kick]').forEach((b) => (b.onclick = () => net.send({ t: 'kick', id: b.dataset.kick })));
    // estado y botones
    const readyBtn = ui.querySelector('#l-ready'), startBtn = ui.querySelector('#l-start');
    readyBtn.style.display = host ? 'none' : '';
    readyBtn.textContent = me?.ready ? 'Ya no estoy listo' : 'Estoy listo';
    startBtn.style.display = host ? '' : 'none';
    const notReady = r.slots.filter((s) => !s.bot && !s.ready && s.id !== r.host);
    const teams = new Set(r.slots.map((s) => s.team));
    let status = '';
    if (r.slots.length < 2) status = 'Hacen falta al menos 2 jugadores (añade un bot para practicar).';
    else if (teams.size < 2) status = 'Hay que repartir a los jugadores en al menos dos equipos.';
    else if (notReady.length) status = 'Esperando a: ' + notReady.map((s) => s.name).join(', ');
    else status = host ? 'Todo listo.' : 'Esperando a que el anfitrión empiece.';
    ui.querySelector('#l-status').textContent = status;
    startBtn.disabled = r.slots.length < 2 || teams.size < 2 || notReady.length > 0;
    if (r.state === 'ended') { startBtn.disabled = true; ui.querySelector('#l-status').textContent = 'La partida ha terminado. Vuelve a la sala desde la pantalla de resultados.'; }
    this.renderFaction(me?.faction || 'forja');
  },

  renderFaction(key) {
    const box = ui.querySelector('#l-fac');
    if (!box) return;
    if (key === 'random') { box.innerHTML = '<h3>Aleatoria</h3><p class="tag">Que decida el viento.</p><p style="color:var(--nube-2)">Te tocará una de las tres facciones al empezar.</p>'; return; }
    const f = FACTIONS[key];
    box.innerHTML = `<h3 style="color:${f.color}">${f.name}</h3><div class="tag">${f.tagline}</div>
      <p style="color:var(--nube-2);margin:0">${f.desc}</p><ul>${f.perks.map((p) => `<li>${p}</li>`).join('')}</ul><div class="diff">Dificultad: ${f.difficulty}</div>`;
  },

  renderChat() {
    const log = ui.querySelector('#l-log');
    if (!log) return;
    log.innerHTML = this.chatLog.length ? this.chatLog.map((m) => `<div><b style="color:${PLAYER_COLORS[m.color]?.hex || '#fff'}">${esc(m.from)}:</b> ${esc(m.text)}</div>`).join('') : '<div class="sys">Aquí aparecerán los mensajes de la sala.</div>';
    log.scrollTop = log.scrollHeight;
  },

  // ---------------- partida ----------------
  startGame(init) {
    if (this.game) this.leaveGame();
    if (this.backdrop) { this.backdrop.dispose(); this.backdrop = null; }
    ui.innerHTML = '';
    this.screen = 'game';
    try {
      const Client = { race: RaceClient, duel: DuelClient, coop: CoopClient }[init.kind] || GameClient;
      this.game = new Client({ stage, net, init, ui, toast });
      this.garage?.dispose(); this.garage = null;
    } catch (e) {
      console.error(e);
      toast('Error al iniciar la partida: ' + e.message);
    }
  },

  leaveGame() {
    if (this.game) { this.game.dispose(); this.game = null; }
    ui.innerHTML = '';
    this.backdrop = new MenuBackdrop();
  },
};

// ---------------- bucle ----------------
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (app.game) app.game.frame(dt);
  else if (app.backdrop) app.backdrop.frame(dt);
  stage.render(dt);
}
window.__deriva = app;
app.start();
requestAnimationFrame(loop);

window.addEventListener('keydown', (e) => {
  if (!app.game && e.key === 'F1') { e.preventDefault(); openHelp(ui, null, 0, app.screen === 'lobby' ? app.room?.kind || 'rts' : app.menuKind || 'rts'); }
  if (e.key === 'F1' || e.key === 'F10' || (e.key === 'Tab' && app.game)) e.preventDefault();
});
