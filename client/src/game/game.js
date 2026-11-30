// =====================================================================
//  Cliente de partida: une mundo, render, HUD y entrada
// =====================================================================
import * as THREE from 'three';
import { UNITS, FACTIONS, FACTION_BUILDINGS, MODES, PLAYER_COLORS, fmtTime } from '../../../shared/defs.js';
import { World } from './world.js';
import { Terrain } from './terrain.js';
import { EntityView } from './view.js';
import { Fx } from './fx.js';
import { Fog, Minimap } from './fog.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Guide } from './guide.js';
import { Army } from './army.js';
import { settings } from './scene.js';
import { sfx } from './audio.js';
import { renderIcons, unitGeo, buildingGeo } from './models.js';
import { openHelp } from '../ui/help.js';
import { copyReport } from '../report.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let ICON_CACHE = null;

export class GameClient {
  constructor({ stage, net, init, ui, toast }) {
    this.stage = stage; this.net = net; this.ui = ui; this._toast = toast;
    this.world = new World(init);
    const W = this.world;
    this.root = new THREE.Group();
    stage.scene.add(this.root);
    this.fog = new Fog(W);
    const q = settings.quality;
    this.terrain = new Terrain(this.root, W.map, this.fog.uniforms, q);
    this.view = new EntityView(this.root, W, this.fog.uniforms, q);
    this.fx = new Fx(this.root, q);
    this.fx.setupAmbient(W.map);
    stage.layoutPuffs(W.map.cx, W.map.cz, W.S * 0.7);
    stage.setLook(true);
    stage.scene.fog.near = 140; stage.scene.fog.far = 520;

    // iconos (render de modelos)
    if (!ICON_CACHE) {
      const list = [];
      for (const k in UNITS) list.push({ key: 'u_' + UNITS[k].model, geo: unitGeo(UNITS[k].model) });
      for (const f in FACTIONS) for (const b of FACTION_BUILDINGS[f]) list.push({ key: 'b_' + f + '_' + b, geo: buildingGeo(f, b) });
      ICON_CACHE = renderIcons(list, '#4f8fe8');
    }
    this.icons = ICON_CACHE;

    this.layer = document.createElement('div');
    this.layer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    ui.appendChild(this.layer);
    this.army = new Army(this);
    this.input = new Input(this);
    this.hud = new Hud(this, this.layer);
    this.guide = new Guide(this, this.hud.$('h-guide'));
    this.minimap = new Minimap(this.hud.$('h-mini'), W, this.fog);
    this.modal = null;
    this.chatOpen = false;
    this.lastAlert = null;
    this.ended = false;
    this.proposals = new Set();

    const me = W.players.find((p) => p.id === W.me);
    const st = W.map.starts[me ? me.slot : 0] || { x: W.S / 2, z: W.S / 2 };
    this.input.camera.jump(st.x + 2.5, st.z + 6);
    const mode = MODES[init.mode];
    const fac = FACTIONS[W.faction];
    setTimeout(() => {
      const goal = init.opts?.faros ? `Sé el último en pie o domina ${init.faroNeed} Faros` : 'Sé el último en pie: destruye todos los Núcleos enemigos. Los Faros dan recursos';
      this.hud.banner(`<b>${fac.name}</b> · ${mode.name}<small>${mode.duration ? 'Duración ' + fmtTime(mode.duration) + ' · ' : ''}${goal}</small>`, 6500);
    }, 300);
    this.hud.refreshCard(true);
  }

  // ---------------- red ----------------
  cmd(c) { this.net.send({ t: 'cmd', c }); }

  onSnap(s) {
    const now = performance.now();
    const W = this.world;
    const out = W.apply(s, now);
    for (const e of out.added) {
      if (e.kind === 'b') { const sz = e.size; this.terrain.clearDecor(Math.round(e.x - sz / 2), Math.round(e.z - sz / 2), sz, sz); }
    }
    for (const b of out.bridges) this.terrain.setBridge(b.id, { x1: b.x1, z1: b.z1, x2: b.x2, z2: b.z2, prog: b.prog }, W.S);
    const how = new Map(); for (const fx of out.fx) if (fx[0] === 'die') how.set(fx[1], fx[5]);
    for (const e of out.removed) {
      if (e.kind === 'br') this.terrain.removeBridge(e.id);
      else if (e.kind === 'u' && e.destroyed) this.view.addCorpse(e, how.get(e.id));
    }
    if (out.rampsChanged) this.terrain.setRamps(W.ramps);
    W.errants.forEach((e, i) => this.terrain.setErrantTarget(i, e.ox, e.oz));
    if (out.fx.length) {
      this.fx.handle(out.fx, W.ents, W);
      let shots = 0, booms = 0, abs = 0;
      for (const f of out.fx) { if (f[0] === 'shot' && this.onScreen(f[5], f[6])) shots++; if (f[0] === 'die' && f[2] === 'b' && this.onScreen(f[3], f[4])) booms++; if (f[0] === 'ab' && this.onScreen(f[3], f[4])) abs++; }
      if (abs) sfx('ability', 0.15);
      if (shots) sfx('shot', 0.09);
      if (booms) sfx('boom', 0.2);
    }
    for (const ev of out.ev) this.onEvent(ev);
    if (W.res.elim && !this.fog.revealAll) {
      this.fog.revealAll = true;
      if (!this.ended) this.hud.banner('Has sido eliminado<small>Puedes seguir mirando la partida como espectador</small>', 7000, true);
    }
    if (out.teamsChanged) { this.fog.compute(); this.renderDiplomacy(); this.hud.lastSelSig = ''; }
    this.input.cleanSelection();
  }

  onEvent(ev) {
    if (ev.k === 'trained') { sfx('trained', 0.3); return; }
    if (ev.k === 'ping') {
      const col = PLAYER_COLORS[ev.color]?.hex || '#ffd36b';
      this.minimap.ping(ev.x, ev.z, col);
      this.view.showMarker(ev.x, ev.z, col);
      this.fx.ringFx(ev.x, ev.z, 3, col, 1.4);
      this.hud.note(ev.from + ' señala un punto del mapa (Espacio para ir)', 'info', ev.x, ev.z);
      this.lastAlert = [ev.x, ev.z];
      sfx('dock', 0.5);
      return;
    }
    if (ev.diplo) { this.proposals.add(ev.diplo); if (this.diploEl) this.renderDiplomacy(); }
    if (ev.k !== 'n') return;
    if (ev.text) {
      const lvl = ev.lvl || 'info';
      if (lvl === 'err') this.toast(ev.text);
      else this.hud.note(ev.text, lvl, ev.x, ev.z);
      if (ev.big) this.hud.banner(esc(ev.text), 5000, lvl === 'warn');
      if (ev.x !== undefined && (lvl === 'warn' || lvl === 'ok')) {
        this.lastAlert = [ev.x, ev.z];
        if (lvl === 'warn') this.minimap.ping(ev.x, ev.z);
      }
      if (ev.ping && ev.x !== undefined) {
        this.minimap.ping(ev.x, ev.z, '#6ff0e6');
        this.lastAlert = [ev.x, ev.z];
      }
      if (/Deriva comienza/.test(ev.text) && !this.driftExplained) {
        this.driftExplained = true;
        this.hud.note('Las islas errantes van a moverse: lo que esté sobre las rampas brillantes caerá; lo que esté sobre las islas viajará con ellas.', 'info');
      }
    }
    if (ev.snd) sfx(ev.snd, 0.4);
    else if (ev.lvl === 'warn') sfx('warn', 2);
  }

  onScreen(x, z) {
    const v = new THREE.Vector3(x, 0, z).project(this.stage.camera);
    return Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && v.z < 1;
  }

  // ---------------- interfaz ----------------
  blocked() { return !!this.modal || this.chatOpen; }
  toast(text, ok) { this._toast(text, ok); if (!ok) sfx('err', 0.3); }
  guideFlag(f) { this.guide.flag(f); }

  onSelection() {
    this.army.onSelectionChanged();
    this.hud.sub = null;
    this.hud.lastSelSig = '';
    this.hud.refreshCard();
    this.hud.refreshSel();
    const bl = this.input.myBuildings();
    this.view.setRally(bl.length === 1 ? bl[0] : null);
  }

  jumpToAlert() { if (this.lastAlert) this.input.camera.moveTo(this.lastAlert[0], this.lastAlert[1]); }

  selectIdleWorker() {
    const W = this.world;
    const idle = [...W.ents.values()].filter((e) => e.kind === 'u' && e.owner === W.me && e.def.worker && e.state === 0 && !e.carry);
    if (!idle.length) { this.toast('No tienes obreros ociosos', true); return; }
    this.idleI = ((this.idleI || 0) + 1) % idle.length;
    const u = idle[this.idleI];
    this.input.select([u.id]);
    this.input.camera.moveTo(u.rx, u.rz);
    sfx('select');
  }

  onGlobalKey(e, k) {
    if (k === 'f1') { this.openHelp(); return true; }
    if (k === 'f10') { this.modal ? this.closeModal() : this.openMenu(); return true; }
    if (this.modal && k === 'escape') { this.closeModal(); return true; }
    if (k === 'tab' && !e.repeat) { this.showScore(true); const up = (ev) => { if (ev.key === 'Tab') { this.showScore(false); window.removeEventListener('keyup', up); } }; window.addEventListener('keyup', up); return true; }
    if (k === 'tab') return true;
    if (k === 'enter' && !this.modal) { this.openChat(); return true; }
    return false;
  }

  openHelp() {
    if (this.modal) this.closeModal();
    const h = openHelp(this.layer, () => { if (this.modal === h) this.modal = null; });
    this.modal = h;
  }

  closeModal() { if (this.modal) { const m = this.modal; this.modal = null; m.close(); } }

  openMenu() {
    if (this.modal) this.closeModal();
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="pause glass" role="dialog" aria-label="Menú">
      <h3>Menú</h3>
      <label>Volumen <input type="range" min="0" max="1" step="0.05" value="${settings.volume}" id="o-vol"></label>
      <label>Desplazar la cámara con los bordes <input type="checkbox" id="o-edge" ${settings.edgeScroll ? 'checked' : ''}></label>
      <label>Calidad gráfica <select id="o-q"><option value="0">Baja</option><option value="1">Media</option><option value="2">Alta</option></select></label>
      <small style="color:#8590b3">El cambio de calidad se aplica en la siguiente partida.</small>
      <button class="btn" id="o-help">Cómo se juega (F1)</button>
      <button class="btn" id="o-report">Copiar informe técnico <small style="color:#8590b3">para informar de un fallo</small></button>
      <button class="btn" id="o-resume">Volver al juego (Esc)</button>
      <button class="btn danger" id="o-surr">Rendirse</button>
      <button class="btn ghost" id="o-leave">Salir al menú principal</button>
    </div>`;
    this.layer.appendChild(bg);
    bg.querySelector('#o-q').value = String(settings.quality);
    bg.querySelector('#o-vol').oninput = (e) => { settings.volume = +e.target.value; settings.save(); sfx('click'); };
    bg.querySelector('#o-edge').onchange = (e) => { settings.edgeScroll = e.target.checked; settings.save(); };
    bg.querySelector('#o-q').onchange = (e) => { settings.quality = +e.target.value; settings.save(); };
    bg.querySelector('#o-help').onclick = () => this.openHelp();
    bg.querySelector('#o-report').onclick = () => {
      const W = this.world;
      copyReport({ Juego: 'Imperios (RTS)', Modo: MODES[W.init.mode].name + (W.init.opts?.diplomacy ? ' + diplomacia' : ''), Jugadores: W.players.length + ' (' + W.players.filter((p) => p.bot).length + ' bots)', 'Mi facción': FACTIONS[W.faction]?.name, 'Tiempo de partida': fmtTime(W.time), Mapa: W.S + 'x' + W.S, Entidades: W.ents.size, 'Recursos / población': W.res.e + ' Éter, ' + W.res.m + ' Mineral, ' + W.res.pop + '/' + W.res.popCap, FPS: Math.round(this.fps || 0) }, this._toast);
      window.open('https://github.com/NUXX-G/Deriva-Web-Game/issues/new?template=1-fallo.yml', '_blank', 'noopener');
    };
    bg.querySelector('#o-resume').onclick = () => this.closeModal();
    bg.querySelector('#o-surr').onclick = (e) => {
      if (e.target.dataset.sure) { this.cmd({ k: 'surrender' }); this.closeModal(); }
      else { e.target.dataset.sure = 1; e.target.textContent = '¿Seguro? Pulsa otra vez para rendirte'; }
    };
    bg.querySelector('#o-leave').onclick = (e) => {
      if (e.target.dataset.sure || this.ended || this.world.res.elim) { this.net.send({ t: 'leaveRoom' }); }
      else { e.target.dataset.sure = 1; e.target.textContent = 'Saldrás de la partida y te rendirás. ¿Seguro?'; }
    };
    bg.addEventListener('pointerdown', (e) => { if (e.target === bg) this.closeModal(); });
    this.modal = { close: () => bg.remove(), el: bg };
  }

  // ---------------- diplomacia ----------------
  openDiplomacy() {
    if (this.diploEl) { this.diploEl.remove(); this.diploEl = null; return; }
    const el = document.createElement('div');
    el.className = 'diplo glass';
    this.layer.appendChild(el);
    this.diploEl = el;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const id = b.dataset.id;
      const act = b.dataset.act;
      if (act === 'close') { el.remove(); this.diploEl = null; return; }
      if (act === 'ally') { this.cmd({ k: 'ally', target: id }); this.proposals.delete(id); }
      if (act === 'unally') this.cmd({ k: 'unally' });
      if (act === 'gift-e') this.cmd({ k: 'gift', target: id, e: 100, m: 0 });
      if (act === 'gift-m') this.cmd({ k: 'gift', target: id, e: 0, m: 100 });
      sfx('click');
      setTimeout(() => this.diploEl && this.renderDiplomacy(), 300);
    });
    this.renderDiplomacy();
  }

  renderDiplomacy() {
    const W = this.world, el = this.diploEl;
    if (!el) return;
    const diplo = !!W.init.opts?.diplomacy;
    const meTeam = W.myTeam;
    const mates = W.players.filter((p) => p.team === meTeam && p.id !== W.me);
    const rows = W.players.filter((p) => p.id !== W.me).map((p) => {
      const ally = p.team === meTeam, dead = W.elim.has(p.id);
      const incoming = this.proposals.has(p.id);
      let actions = '';
      if (!dead && ally) actions = `<button class="btn small" data-act="gift-e" data-id="${p.id}" title="Enviar 100 Éter">+100 Éter</button><button class="btn small" data-act="gift-m" data-id="${p.id}" title="Enviar 100 Mineral">+100 Mineral</button>`;
      else if (!dead && diplo) actions = `<button class="btn small ${incoming ? 'primary' : ''}" data-act="ally" data-id="${p.id}">${incoming ? 'Aceptar pacto' : 'Proponer pacto'}</button>`;
      return `<tr><td><span class="dot" style="background:${PLAYER_COLORS[p.color].hex}"></span>${esc(p.name)}${p.bot ? ' <small style="color:#8590b3">bot</small>' : ''}</td><td>${FACTIONS[p.faction].name}</td>
        <td>${dead ? '<span style="color:#8590b3">Eliminado</span>' : ally ? '<span style="color:#7be38f">Aliado</span>' : '<span style="color:#ff6b5e">Enemigo</span>'}${incoming && !ally ? ' <small style="color:#ffd36b">te propone un pacto</small>' : ''}</td><td class="act">${actions}</td></tr>`;
    }).join('');
    el.innerHTML = `<header><h3>Diplomacia</h3><button class="btn small ghost" data-act="close">Cerrar</button></header>
      <p class="sub">${diplo ? 'Diplomacia libre: los pactos te dan visión compartida y no os podéis atacar. Un pacto dura al menos 1 minuto. Si toda tu alianza es la última en pie, ganáis juntos.' : 'Equipos fijos: no se pueden crear ni romper pactos, pero puedes ayudar a tus aliados enviándoles recursos.'}</p>
      <table>${rows}</table>
      ${diplo && mates.length ? '<button class="btn danger small" data-act="unally">Romper mi pacto</button>' : ''}
      <p class="sub">Consejo: <b>Alt + clic</b> o la tecla <b>G</b> en el mapa envía una señal a tus aliados.</p>`;
  }

  showScore(on) {
    if (!on) { this.scoreEl?.remove(); this.scoreEl = null; return; }
    const W = this.world;
    const el = document.createElement('div');
    el.className = 'score glass';
    const teams = [...new Set(W.players.map((p) => p.team))].sort((a, b) => (W.gloria[b] || 0) - (W.gloria[a] || 0));
    el.innerHTML = `<h3>Marcador · ${fmtTime(W.time)}</h3><table><tr><th>Jugador</th><th>Facción</th><th>Equipo</th><th>Gloria del equipo</th><th>Estado</th></tr>
      ${teams.map((t) => W.players.filter((p) => p.team === t).map((p) => `<tr><td><span class="dot" style="background:${PLAYER_COLORS[p.color].hex}"></span>${esc(p.name)}${p.id === W.me ? ' (tú)' : ''}${p.bot ? ' <small style="color:#8590b3">bot</small>' : ''}</td><td>${FACTIONS[p.faction].name}</td><td>${t + 1}</td><td>${Math.floor(W.gloria[t] || 0)}</td><td>${W.elim.has(p.id) ? '<span style="color:#ff6b5e">Eliminado</span>' : 'En juego'}</td></tr>`).join('')).join('')}
    </table>`;
    this.layer.appendChild(el);
    this.scoreEl = el;
  }
  toggleScore() { this.showScore(!this.scoreEl); if (this.scoreEl) setTimeout(() => this.showScore(false), 6000); }

  openChat() {
    if (this.chatOpen) return;
    this.chatOpen = true;
    const box = document.createElement('div');
    box.className = 'chat-input glass';
    let team = false;
    box.innerHTML = `<span id="c-to">Todos</span><input type="text" maxlength="200" placeholder="Escribe y pulsa Intro · Tab: todos/equipo · Esc: cerrar">`;
    this.layer.appendChild(box);
    const inp = box.querySelector('input');
    inp.focus();
    const close = () => { this.chatOpen = false; box.remove(); };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = inp.value.trim(); if (t) this.net.send({ t: 'chat', text: t, team }); close(); }
      else if (e.key === 'Escape') close();
      else if (e.key === 'Tab') { e.preventDefault(); team = !team; box.querySelector('#c-to').textContent = team ? 'Equipo' : 'Todos'; }
    });
    inp.addEventListener('blur', () => setTimeout(close, 100));
  }

  onChat(m) { this.hud.note((m.team ? '[Equipo] ' : '') + m.from + ': ' + m.text, 'chat'); sfx('click'); }

  showEnd(sum) {
    this.ended = true;
    const W = this.world;
    const won = sum.winners && sum.winners.teams.includes(W.myTeam);
    const reasons = { conquista: 'por conquista', faros: 'por dominar los Faros', tiempo: 'por Gloria al acabar el tiempo' };
    const winners = sum.players.filter((p) => sum.winners?.teams.includes(p.team)).map((p) => esc(p.name)).join(', ');
    sfx(won ? 'win' : 'lose');
    const el = document.createElement('div');
    el.className = 'end';
    el.innerHTML = `<div class="card glass">
      <h2 class="${won ? 'win' : ''}">${W.mp ? (won ? 'VICTORIA' : 'DERROTA') : 'FIN'}</h2>
      <p class="why">${winners ? 'Ganan ' + winners + ' ' + (reasons[sum.winners.reason] || '') : 'Partida terminada'} · ${fmtTime(sum.time)}</p>
      <table class="score" style="position:static;transform:none;min-width:0;padding:0"><tr><th>Jugador</th><th>Facción</th><th>Gloria eq.</th><th>Bajas causadas</th><th>Unidades perdidas</th><th>Recolectado</th><th>Edificios arrasados</th></tr>
      ${sum.players.map((p) => `<tr><td><span class="dot" style="background:${PLAYER_COLORS[p.color].hex}"></span>${esc(p.name)}</td><td>${FACTIONS[p.faction].name}</td><td>${Math.floor(sum.gloria[p.team] || 0)}</td><td>${p.stats.kills}</td><td>${p.stats.lost}</td><td>${p.stats.gathered}</td><td>${p.stats.razed}</td></tr>`).join('')}</table>
      <div style="display:flex;gap:10px;margin-top:20px"><button class="btn primary" id="e-lobby">Volver a la sala</button><button class="btn ghost" id="e-stay">Ver el mapa</button></div>
    </div>`;
    this.layer.appendChild(el);
    el.querySelector('#e-lobby').onclick = () => this.net.send({ t: 'backToLobby' });
    el.querySelector('#e-stay').onclick = () => { el.remove(); this.fog.revealAll = true; this.hud.banner('Partida terminada. Pulsa F10 para volver.', 5000); };
  }

  // ---------------- bucle ----------------
  frame(dt) {
    this.fps = this.fps ? this.fps * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05 : 60;
    const now = performance.now();
    this.world.interpolate(now);
    this.input.update(dt);
    this.stage.followSun(this.input.camera.target);
    this.fog.update(dt);
    this.terrain.update(dt, this.world.drift.phase === 1, this.input.camera.dist);
    this.view.update(dt, this.stage.camera, this.input.selected, this.input.hover);
    this.fx.ambient(dt, this.input.camera.target.x, this.input.camera.target.z, this.world);
    this.fx.update(dt);
    this.hud.update(dt);
    this.guide.update(dt);
    this.minimap.draw(dt, this.input.cameraCorners());
    if (this.input.selected.size === 1) { const b = this.input.myBuildings()[0]; if (b) this.view.setRally(b); }
  }

  dispose() {
    this.army.close();
    this.input.dispose();
    this.hud.dispose();
    this.layer.remove();
    this.stage.scene.remove(this.root);
    this.root.traverse((o) => { if (o.geometry && !o.isInstancedMesh) o.geometry.dispose?.(); });
  }
}
