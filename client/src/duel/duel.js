// =====================================================================
//  DUELO - Cliente
//  Primera persona con predicción: tu movimiento se simula aquí a 60 Hz
//  con la misma física que el servidor (shared/duel/move.js); los demás
//  llegan del servidor y se interpolan ~100 ms en el pasado. Los
//  disparos se ven al instante y el servidor confirma los impactos.
// =====================================================================
import * as THREE from 'three';
import { generateMap } from '../../../shared/duel/map.js';
import { MV, newMover, stepMover, rayMap, rayBox, normalOf, hitboxes, lookDir, eyeOf } from '../../../shared/duel/move.js';
import { WEAPONS, spreadDir } from '../../../shared/duel/weapons.js';
import { GAMES } from '../../../shared/games.js';
import { PLAYER_COLORS, FACTIONS } from '../../../shared/defs.js';
import { ArenaView, applyDuelLight, DUEL_THEMES } from './arena.js';
import { DuelFx } from './fx.js';
import { makeFighter, animateFighter, weaponGeometry, armGeometry, kickLegGeometry, propMaterial } from './models.js';
import { settings } from '../game/scene.js';
import { sfx, sfxAt } from '../game/audio.js';
import './duel.css';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const INTERP = 0.1;
const SEND_HZ = 30;
const TWO_HANDED = new Set([2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20]);
const HOW = { shot: '', head: 'a la cabeza', push: 'al abismo', fall: 'cayó al abismo', storm: 'la tormenta' };
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const now = () => performance.now() / 1000;
const SENS_KEY = 'deriva.duel.sens', FOV_KEY = 'deriva.duel.fov';

export class DuelClient {
  constructor({ stage, net, init, ui, toast }) {
    this.stage = stage; this.net = net; this.init = init; this.ui = ui; this._toast = toast;
    this.mode = GAMES.duel.modes[init.mode] || GAMES.duel.modes.rondas;
    this.quality = settings.quality;
    this.root = new THREE.Group();
    stage.scene.add(this.root);
    // estado de la cámara/escena para restaurarlo al salir
    const sky = stage.sky.material.uniforms, cu = stage.clouds.material.uniforms;
    this.saved = {
      near: stage.scene.fog.near, far: stage.scene.fog.far, fogC: stage.scene.fog.color.clone(), camNear: stage.camera.near, camFar: stage.camera.far, fov: stage.camera.fov, cloudsY: stage.clouds.position.y,
      top: sky.top.value.clone(), mid: sky.mid.value.clone(), low: sky.low.value.clone(), sunCol: stage.sun.color.clone(), sunI: stage.sun.intensity, sunOff: stage.sunOffset.clone(),
      hemiC: stage.hemi.color.clone(), hemiG: stage.hemi.groundColor.clone(), hemiI: stage.hemi.intensity, cu: [cu.uCol.value.clone(), cu.uShade.value.clone(), cu.uFar.value.clone()],
      bloom: stage.bloom ? [stage.bloom.strength, stage.bloom.threshold, stage.bloom.radius] : null, exposure: stage.renderer.toneMappingExposure,
    };
    stage.setLook(false);
    stage.puffs.visible = false;
    if (stage.bloom) { stage.bloom.strength = 0.5; stage.bloom.threshold = 0.85; stage.bloom.radius = 0.5; }
    stage.camera.near = 0.03; stage.camera.far = 700;
    stage.renderer.toneMappingExposure = 1.08;
    stage.clouds.position.y = -55;
    stage.scene.add(stage.camera);
    this.sens = +(localStorage.getItem(SENS_KEY) || 1);
    this.baseFov = +(localStorage.getItem(FOV_KEY) || 100);

    this.fx = new DuelFx(this.root);
    // ---- jugadores ----
    this.you = init.you;
    this.players = init.players.map((p) => {
      const color = PLAYER_COLORS[p.color]?.hex || '#ffffff';
      const fac = FACTIONS[p.faction] ? p.faction : ['forja', 'espesura', 'alados'][p.slot % 3];
      const me = p.id === init.you;
      const fig = makeFighter(color, fac);
      fig.visible = false;
      this.root.add(fig);
      const tag = document.createElement('div');
      tag.className = 'dtag'; tag.innerHTML = `<i style="background:${color}"></i>${esc(p.name)}`;
      return { ...p, me, color, fac, fig, tag, snaps: [], alive: true, hp: 100, w: 0, kills: 0, rounds: 0, deaths: 0, kick: 0, st: {} };
    });
    this.bySlot = new Map(this.players.map((p) => [p.slot, p]));
    this.meP = this.players.find((p) => p.me);
    this.mySlot = this.meP?.slot ?? 0;
    this.teams = !!init.teams;
    this.caos = !!init.caos;

    // ---- estado local ----
    this.m = newMover(0, 0, 0);
    this.prev = { x: 0, y: 0, z: 0 };
    this.acc = 0;
    this.alive = true; this.hp = 100; this.w = 0; this.ammo = 0;
    this.yaw = 0; this.pitch = 0;
    this.keys = new Set(); this.mouse = { l: false, r: false };
    this.phase = 0; this.phaseT = 0;
    this.lastSend = 0; this.seq = 0; this.cool = 0; this.kickT = 0; this.throwT = 0; this.equipT = 0;
    this.clockOff = null;
    this.camKick = 0; this.camRollK = 0; this.shake = 0; this.landDip = 0; this.fovPunch = 0;
    this.sway = { x: 0, y: 0 }; this.bob = 0; this.mouseD = { x: 0, y: 0 };
    this.projs = new Map();
    this.specIdx = 0; this.deadT = 0;
    this.time = 0; this.tick = 0; this.frameN = 0;
    this.ended = false;

    this.buildViewmodel();
    this.buildHud();
    this.bindInput();
    this.loadRound(init.round);
    this.phase = init.phase === 'fight' ? 1 : init.phase === 'post' ? 2 : 0;
  }

  // ---------------- ronda / mapa ----------------
  loadRound(r) {
    this.arena?.dispose();
    for (const pr of this.projs.values()) this.root.remove(pr.mesh);
    this.projs.clear();
    this.map = generateMap(r.seed, r.theme, this.players.length);
    this.theme = this.map.theme;
    applyDuelLight(this.theme, this.stage);
    this.arena = new ArenaView(this.root, this.map, this.quality);
    for (const k of r.pickups || []) this.arena.addPickup(k[0], k[1], k[2], k[3], k[4]);
    this.pickInfo = new Map((r.pickups || []).map((k) => [k[0], { w: k[1], x: k[2], y: k[3], z: k[4] }]));
    this.round = r.n;
    this.score = r.score;
    const sp = r.spawns?.[this.mySlot];
    if (sp) this.respawnAt(sp);
    for (const p of this.players) { p.alive = true; p.snaps = []; const s = r.spawns?.[p.slot]; if (s && !p.me) { p.fig.position.set(s[0], s[1], s[2]); p.fig.rotation.y = s[3]; } }
    this.phase = 0; this.phaseT = r.pre ?? 2.5;
    this.storm = false;
    this.hud?.classList.remove('storm');
    if (this.$) {
      this.banner(`Ronda ${r.n}`, `${esc(this.map.name)}${this.caos ? '' : ' · gana quien quede en pie'}`, 2200);
      this.renderScore();
    }
  }

  respawnAt(sp) {
    this.m = newMover(sp[0], sp[1], sp[2], sp[3]);
    this.m.ground = true;
    this.prev = { x: sp[0], y: sp[1], z: sp[2] };
    this.yaw = sp[3]; this.pitch = 0;
    this.alive = true; this.hp = 100; this.w = 0; this.ammo = 0; this.cool = 0;
    this.deadT = 0; this.spec = null;
    this.vm.visible = true;
    this.hud?.classList.remove('dead');
    this.equipT = 0.3;
  }

  // ---------------- vista en primera persona ----------------
  buildViewmodel() {
    const vm = new THREE.Group();
    this.vmMat = propMaterial({ rough: 0.45, metal: 0.45 });
    const fac = this.meP?.fac || 'forja';
    const col = this.meP?.color || '#cccccc';
    this.armR = new THREE.Mesh(armGeometry(col, fac), this.vmMat);
    this.armL = new THREE.Mesh(armGeometry(col, fac), this.vmMat);
    this.gun = new THREE.Mesh(weaponGeometry(0), this.vmMat);
    this.leg = new THREE.Mesh(kickLegGeometry(fac), this.vmMat);
    this.gunHold = new THREE.Group();
    this.gunHold.add(this.gun);
    this.armR.position.set(0, -0.02, 0.02);
    this.gunHold.add(this.armR);
    vm.add(this.gunHold, this.armL, this.leg);
    // fogonazo
    this.flashSprite = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({ map: flashTexture(), color: '#ffd9a0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.flashSprite.visible = false;
    this.gunHold.add(this.flashSprite);
    vm.scale.setScalar(0.34);
    vm.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 10; } });
    this.vm = vm;
    this.stage.camera.add(vm);
    this.setVmWeapon(0);
  }

  setVmWeapon(w) {
    this.vmW = w;
    this.gun.geometry = weaponGeometry(w);
    this.gun.visible = w !== 0;
    this.armL.visible = TWO_HANDED.has(w);
    this.armR.visible = w !== 0 || this.kickT <= 0;
    this.gun.geometry.computeBoundingBox();
    const bb = this.gun.geometry.boundingBox;
    this.muzzleZ = bb ? bb.min.z : -0.4;
    this.flashSprite.position.set(0, (bb ? (bb.max.y + bb.min.y) / 2 + 0.02 : 0.05), this.muzzleZ - 0.06);
    this.equipT = 0.28;
  }

  // ---------------- HUD ----------------
  buildHud() {
    const el = document.createElement('div');
    el.className = 'duel-hud';
    el.innerHTML = `
      <div class="dh-cross" id="d-cross"><i></i><i></i><i></i><i></i><b></b></div>
      <div class="dh-hit" id="d-hit"><i></i><i></i><i></i><i></i></div>
      <div class="dh-dmg" id="d-dmg"></div>
      <div class="dh-vig" id="d-vig"></div>
      <div class="dh-top"><div class="dh-round" id="d-round"></div><div class="dh-score" id="d-score"></div><div class="dh-storm" id="d-storm">Tormenta de éter</div></div>
      <div class="dh-feed" id="d-feed"></div>
      <div class="dh-banner" id="d-banner"></div>
      <div class="dh-hint" id="d-hint"></div>
      <div class="dh-hp"><b id="d-hpn">100</b><div class="bar"><i id="d-hpb"></i></div><div class="dash" id="d-dash"><i></i><i></i></div></div>
      <div class="dh-wpn"><span id="d-wname">Patada</span><b id="d-ammo"></b><small id="d-whint"></small></div>
      <div class="dh-speed" id="d-speed"></div>
      <div class="dh-spec" id="d-spec"></div>
      <div class="dh-lock" id="d-lock"><div><h3>Duelo</h3><p>Haz clic para jugar</p>
        <div class="keys"><span><b>WASD</b> moverse</span><span><b>Espacio</b> saltar (mantén para encadenar)</span><span><b>Ctrl / C</b> agacharse · a la carrera, deslizar</span>
        <span><b>Mayús</b> propulsor de éter</span><span><b>Clic</b> disparar</span><span><b>F / clic der.</b> patada</span><span><b>Q</b> lanzar el arma</span><span><b>E</b> cambiar de arma</span><span><b>Tab</b> marcador</span></div>
        <label>Sensibilidad <input type="range" min="0.2" max="3" step="0.05" id="d-sens"></label>
        <label>Campo de visión <input type="range" min="80" max="120" step="1" id="d-fov"></label>
        <label>Volumen <input type="range" min="0" max="1" step="0.05" id="d-vol"></label>
        <button class="btn ghost small" id="d-leave">Abandonar la partida</button></div></div>
      <div class="dh-board" id="d-board"></div>`;
    this.ui.appendChild(el);
    this.hud = el;
    this.$ = (id) => el.querySelector('#' + id);
    this.tags = document.createElement('div');
    this.tags.className = 'dtags';
    for (const p of this.players) if (!p.me) this.tags.appendChild(p.tag);
    this.ui.appendChild(this.tags);
    const sens = this.$('d-sens'), fov = this.$('d-fov');
    sens.value = this.sens; fov.value = this.baseFov;
    sens.oninput = () => { this.sens = +sens.value; localStorage.setItem(SENS_KEY, this.sens); };
    fov.oninput = () => { this.baseFov = +fov.value; localStorage.setItem(FOV_KEY, this.baseFov); };
    const vol = this.$('d-vol'); vol.value = settings.volume;
    vol.oninput = () => { settings.volume = +vol.value; settings.save(); };
    for (const k of [sens, fov, vol]) k.onclick = (e) => e.stopPropagation();
    // confirmación en dos pulsaciones, sin diálogo nativo del navegador
    const leaveBtn = this.$('d-leave');
    leaveBtn.onclick = (e) => {
      e.stopPropagation();
      if (leaveBtn.dataset.armed) { this.net.send({ t: 'leaveRoom' }); return; }
      leaveBtn.dataset.armed = '1'; leaveBtn.textContent = '¿Seguro? Pulsa otra vez: no volverás a esta partida';
      clearTimeout(this._lv); this._lv = setTimeout(() => { delete leaveBtn.dataset.armed; leaveBtn.textContent = 'Abandonar la partida'; }, 3000);
    };
    this.$('d-lock').onclick = () => this.lock();
    this.renderScore();
  }

  renderScore() {
    if (!this.$) return;
    const s = this.score || {};
    if (this.caos) { this.$('d-round').textContent = 'Caos'; }
    else this.$('d-round').textContent = `Ronda ${this.round} · ${this.teams ? 'gana el equipo que llegue a' : 'primero a'} ${s.target}`;
    let html = '';
    if (this.teams) {
      const t = s.teams || [0, 0];
      html = `<span class="team a">${t[0]}</span><span class="vs">·</span><span class="team b">${t[1]}</span>`;
    } else {
      html = this.players.map((p) => `<i class="${p.alive ? '' : 'out'} ${p.me ? 'me' : ''}" style="--c:${p.color}" title="${esc(p.name)}">${this.caos ? p.kills : p.rounds}</i>`).join('');
    }
    this.$('d-score').innerHTML = html;
  }

  banner(title, sub = '', ms = 2000, cls = '') {
    const b = this.$('d-banner');
    b.className = 'dh-banner ' + cls;
    b.innerHTML = `<h2>${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ''}`;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    clearTimeout(this._bt); this._bt = setTimeout(() => (b.innerHTML = ''), ms);
  }
  feed(html) {
    const f = this.$('d-feed');
    const d = document.createElement('div'); d.innerHTML = html; f.prepend(d);
    while (f.children.length > 6) f.lastChild.remove();
    setTimeout(() => d.classList.add('fade'), 5000);
    setTimeout(() => d.remove(), 5600);
  }
  name(p) { return p ? `<span style="color:${p.color}">${esc(p.name)}</span>` : '?'; }

  // ---------------- entrada ----------------
  lock() {
    if (this.touch) return;
    const c = this.stage.renderer.domElement;
    const plain = () => { try { c.requestPointerLock?.()?.catch?.(() => this.lockFailed()); } catch { this.lockFailed(); } };
    // unadjustedMovement (ratón crudo) no existe en todos los navegadores: si falla, se pide el normal
    try { const r = c.requestPointerLock?.({ unadjustedMovement: true }); if (r?.catch) r.catch(plain); } catch { plain(); }
  }
  // el navegador rechaza capturar el ratón (p. ej. Chrome durante ~1 s tras pulsar Esc): decirlo en vez de no hacer nada
  lockFailed() {
    const p = this.$?.('d-lock')?.querySelector('p');
    if (!p) return;
    p.textContent = 'El navegador no ha soltado aún el ratón: espera un segundo y vuelve a hacer clic';
    clearTimeout(this._lf); this._lf = setTimeout(() => (p.textContent = 'Haz clic para jugar'), 2500);
  }
  get locked() { return document.pointerLockElement === this.stage.renderer.domElement || this.touch; }

  bindInput() {
    const canvas = this.stage.renderer.domElement;
    this.h = {
      down: (e) => {
        if (e.target?.tagName === 'INPUT') return;
        const k = e.key.toLowerCase();
        if (k === 'tab') { e.preventDefault(); this.showBoard(true); return; }
        if (k === 'enter' && this.alive === false) { this.net.send({ t: 'cmd', c: { k: 'skip' } }); return; }
        if (k === 'escape') return;
        this.keys.add(k);
        if (e.code === 'ControlLeft' || e.code === 'ControlRight') this.keys.add('ctrl');
        if (!this.locked) return;
        if (k === 'q') this.doThrow();
        if (k === 'e') this.net.send({ t: 'cmd', c: { k: 'use' } });
        if (k === 'f') this.doKick();
        if ([' ', 'tab'].includes(k) || e.code.startsWith('Control')) e.preventDefault();
      },
      up: (e) => {
        const k = e.key.toLowerCase();
        if (k === 'tab') { this.showBoard(false); return; }
        this.keys.delete(k);
        if (e.code === 'ControlLeft' || e.code === 'ControlRight') this.keys.delete('ctrl');
      },
      blur: () => { this.keys.clear(); this.mouse.l = this.mouse.r = false; },
      move: (e) => {
        if (document.pointerLockElement !== canvas) return;
        const s = 0.0022 * this.sens;
        this.yaw -= e.movementX * s; this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - e.movementY * s));
        this.mouseD.x += e.movementX; this.mouseD.y += e.movementY;
      },
      mdown: (e) => {
        if (!this.locked) { if (e.target === canvas) this.lock(); return; }
        if (e.button === 0) this.mouse.l = true;
        if (e.button === 2) this.doKick();
        if (this.alive === false && this.deadT > 1) this.specIdx++;
      },
      mup: (e) => { if (e.button === 0) this.mouse.l = false; },
      ctx: (e) => { if (this.locked) e.preventDefault(); },
      plc: () => {
        const on = document.pointerLockElement === canvas;
        this.$('d-lock').classList.toggle('hide', on || this.ended);
        if (!on) { this.keys.clear(); this.mouse.l = false; }
      },
    };
    window.addEventListener('keydown', this.h.down);
    window.addEventListener('keyup', this.h.up);
    window.addEventListener('blur', this.h.blur);
    document.addEventListener('mousemove', this.h.move);
    window.addEventListener('mousedown', this.h.mdown);
    window.addEventListener('mouseup', this.h.mup);
    window.addEventListener('contextmenu', this.h.ctx);
    document.addEventListener('pointerlockchange', this.h.plc);
    if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) this.bindTouch();
  }

  // controles táctiles: stick a la izquierda, arrastrar a la derecha para mirar, botones
  bindTouch() {
    this.touch = { mx: 0, my: 0 };
    this.$('d-lock').classList.add('hide');
    const pad = document.createElement('div');
    pad.className = 'dh-touch';
    pad.innerHTML = `<div class="ts" id="dt-stick"><i></i></div>
      <button data-t="fire" class="big">FUEGO</button><button data-t="jump">SALTO</button><button data-t="crouch">DESLIZ</button>
      <button data-t="dash">IMPULSO</button><button data-t="kick">PATADA</button><button data-t="throw">LANZAR</button><button data-t="use">COGER</button>`;
    this.hud.appendChild(pad);
    const stick = pad.querySelector('#dt-stick'), knob = stick.querySelector('i');
    let sid = null, sx = 0, sy = 0, lid = null, lx = 0, ly = 0;
    this.h.ts = (e) => {
      let used = false;
      for (const t of e.changedTouches) {
        const b = t.target.closest?.('[data-t]');
        if (b) {
          const k = b.dataset.t; b._tid = t.identifier; b.classList.add('on'); used = true;
          if (k === 'fire') this.mouse.l = true; else if (k === 'kick') this.doKick(); else if (k === 'throw') this.doThrow();
          else if (k === 'use') this.net.send({ t: 'cmd', c: { k: 'use' } }); else this.touch[k] = true;
          continue;
        }
        if (t.target.closest?.('.end, .modal-bg, .dh-board')) continue;
        if (t.clientX < innerWidth * 0.4 && sid === null) { sid = t.identifier; sx = t.clientX; sy = t.clientY; stick.style.left = (sx - 55) + 'px'; stick.style.top = (sy - 55) + 'px'; stick.classList.add('on'); used = true; }
        else if (lid === null) { lid = t.identifier; lx = t.clientX; ly = t.clientY; used = true; }
      }
      if (used) e.preventDefault();
    };
    this.h.tm = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) { const dx = Math.max(-55, Math.min(55, t.clientX - sx)), dy = Math.max(-55, Math.min(55, t.clientY - sy)); this.touch.mx = dx / 55; this.touch.my = -dy / 55; knob.style.transform = `translate(${dx}px,${dy}px)`; }
        if (t.identifier === lid) { this.yaw -= (t.clientX - lx) * 0.006 * this.sens; this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - (t.clientY - ly) * 0.006 * this.sens)); lx = t.clientX; ly = t.clientY; }
      }
      if (sid !== null || lid !== null) e.preventDefault();
    };
    this.h.te = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) { sid = null; this.touch.mx = this.touch.my = 0; knob.style.transform = ''; stick.classList.remove('on'); }
        if (t.identifier === lid) lid = null;
        for (const b of pad.querySelectorAll('[data-t]')) if (b._tid === t.identifier) { b._tid = null; b.classList.remove('on'); const k = b.dataset.t; if (k === 'fire') this.mouse.l = false; else this.touch[k] = false; }
      }
    };
    addEventListener('touchstart', this.h.ts, { passive: false });
    addEventListener('touchmove', this.h.tm, { passive: false });
    addEventListener('touchend', this.h.te);
    addEventListener('touchcancel', this.h.te);
  }

  readInput() {
    const k = this.keys, T = this.touch;
    let f = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0), s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    if (T) { if (Math.abs(T.my) > 0.15) f = T.my; if (Math.abs(T.mx) > 0.15) s = T.mx; }
    const dashNow = k.has('shift') || !!T?.dash;
    const dash = dashNow && !this.dashWas;
    this.dashWas = dashNow;
    return { f, s, jump: k.has(' ') || !!T?.jump, crouch: k.has('ctrl') || k.has('c') || !!T?.crouch, dash, yaw: this.yaw, pitch: this.pitch };
  }

  // ---------------- acciones ----------------
  eye() { return [this.m.x, this.m.y + eyeOf(this.m), this.m.z]; }
  renderTime() { return (this.clockOff == null ? 0 : now() + this.clockOff) - INTERP; }

  tryFire() {
    if (!this.alive || this.phase !== 1 || this.cool > 0 || this.throwT > 0) return;
    const W = WEAPONS[this.w];
    if (this.w === 0) { this.doKick(); return; }
    if (this.ammo <= 0) {
      if (!this.emptyT || this.emptyT < now()) { sfx('empty'); this.emptyT = now() + 0.25; this.hint('Sin munición · <b>Q</b> para lanzarla a la cara de alguien', 1600); }
      return;
    }
    if (!W.auto && this.fired) return;
    this.fired = true;
    this.cool = W.rof;
    this.ammo--;
    this.seq = (this.seq + 1) & 0xffff;
    const o = this.eye(), d = lookDir(this.yaw, this.pitch);
    this.net.send({ t: 'cmd', c: { k: 'fire', w: W.id, o: o.map((v) => +v.toFixed(3)), d: d.map((v) => +v.toFixed(4)), vt: +this.renderTime().toFixed(3), seq: this.seq } });
    sfx(W.snd || 'w' + W.id, 0.02);
    // cuerpo a cuerpo con estocada: un impulso hacia donde miras (movilidad, como la katana de STRAFTAT)
    if (W.kind === 'melee') {
      this.ammo = W.ammo;
      if (W.lunge) { this.m.vx += d[0] * W.lunge; this.m.vz += d[2] * W.lunge; this.m.vy = Math.max(this.m.vy, d[1] * W.lunge * 0.6 + 1.5); this.m.ground = false; this.fovPunch += 6; }
      this.recoilT = 0.2; this.camKick -= 0.02;
      return;
    }
    // efectos locales: retroceso, fogonazo y trazadoras al punto de impacto previsto
    // el retroceso va sobre todo al arma (viewmodel); la cámara solo da un toque que vuelve solo
    this.camKick += Math.min(0.025, (W.recoil || 0.05) * 0.18);
    this.recoilT = 0.12;
    this.flashSprite.visible = true; this.flashSprite.rotation.z = Math.random() * 6; this.flashT = 0.05;
    this.flashSprite.material.color.set(W.color);
    const mz = this.muzzleWorld();
    this.fx.flashes.add(mz, W.color, W.rail ? 50 : 26, 0.06, 10);
    if (W.kind === 'hit') {
      const n = W.pellets || 1;
      for (let i = 0; i < n; i++) {
        const dir = spreadDir(d, W.spread, this.seq, i);
        const hit = this.traceLocal(o, dir, W.range);
        _v.set(hit.p[0], hit.p[1], hit.p[2]);
        if (W.rail) this.fx.tracers.add(mz, _v, W.color, 0.07, 0.45);
        else if (i < 5) this.fx.tracers.add(mz, _v, W.color, W.pellets ? 0.018 : 0.03, 0.1);
        if (hit.wall) this.fx.impact(hit.p, hit.n, W.color);
      }
      if (W.rail) this.shake += 0.06;
    } else {
      this.throwT = 0; // proyectil: lo dibuja el servidor
    }
    if (this.ammo === 0) this.hint('¡Vacía! <b>Q</b> para lanzarla', 1600);
  }

  // rayo local (mapa + rivales dibujados) para dibujar trazadoras e impactos al instante
  traceLocal(o, d, range) {
    let best = rayMap(this.map, o[0], o[1], o[2], d[0], d[1], d[2], range);
    let nrm = rayMap.n ? normalOf(rayMap.n) : null, wall = best < range, who = null;
    for (const p of this.players) {
      if (p.me || !p.alive || !p.fig.visible) continue;
      if (this.teams && p.team === this.meP?.team) continue;
      const f = p.fig.position;
      for (const hb of hitboxes(f.x, f.y, f.z, p.st.crouch)) {
        const t = rayBox(o[0], o[1], o[2], d[0], d[1], d[2], ...hb.b, best);
        if (t < best) { best = t; who = p; wall = false; }
      }
    }
    return { p: [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best], n: nrm, wall, who };
  }

  muzzleWorld() {
    this.flashSprite.updateWorldMatrix(true, false);
    return _v2.setFromMatrixPosition(this.flashSprite.matrixWorld).clone();
  }

  doKick() {
    if (!this.alive || this.phase !== 1 || this.kickT > 0) return;
    this.kickT = 0.42;
    const o = this.eye(), d = lookDir(this.yaw, this.pitch);
    this.seq = (this.seq + 1) & 0xffff;
    this.net.send({ t: 'cmd', c: { k: 'fire', w: 0, o: o.map((v) => +v.toFixed(3)), d: d.map((v) => +v.toFixed(4)), vt: +this.renderTime().toFixed(3), seq: this.seq } });
    sfx('kick');
    this.camKick -= 0.03;
  }

  doThrow() {
    if (!this.alive || this.phase !== 1 || !this.w) return;
    this.net.send({ t: 'cmd', c: { k: 'throw' } });
    this.throwT = 0.35;
    sfx('throw');
  }

  hint(html, ms = 1400) {
    const h = this.$('d-hint');
    h.innerHTML = html; h.classList.add('on');
    clearTimeout(this._ht); this._ht = setTimeout(() => h.classList.remove('on'), ms);
  }

  showBoard(on) {
    const b = this.$('d-board');
    if (!on) { b.classList.remove('on'); return; }
    const rows = [...this.players].sort((a, b2) => (this.caos ? b2.kills - a.kills : b2.rounds - a.rounds || b2.kills - a.kills));
    b.innerHTML = `<table><tr><th>Duelista</th>${this.caos ? '' : '<th>Rondas</th>'}<th>Bajas</th><th>Muertes</th></tr>
      ${rows.map((p) => `<tr class="${p.me ? 'me' : ''} ${p.alive ? '' : 'out'}"><td><span class="dot" style="background:${p.color}"></span>${esc(p.name)}${p.bot ? ' <small>bot</small>' : ''}${this.teams ? ` <small class="tm t${p.team}">${p.team ? 'B' : 'A'}</small>` : ''}</td>${this.caos ? '' : `<td>${p.rounds}</td>`}<td>${p.kills}</td><td>${p.deaths}</td></tr>`).join('')}</table>`;
    b.classList.add('on');
  }

  // ---------------- red ----------------
  onSnap(m) {
    const t = now();
    const off = m.time - t;
    // el reloj se ajusta poco a poco y nunca hacia atrás de golpe
    if (this.clockOff == null || Math.abs(off - this.clockOff) > 0.5) this.clockOff = off;
    else this.clockOff += (off - this.clockOff) * 0.05;
    this.phase = m.ph; this.phaseT = m.pt;
    if (m.left >= 0) this.left = m.left;
    for (const e of m.ev || []) this.onEvent(e);
    for (const r of m.p) {
      const p = this.bySlot.get(r[0]); if (!p) continue;
      const fl = r[6];
      p.alive = !!(fl & 1); p.hp = r[7]; p.w = r[8]; p.kills = r[9]; p.rounds = r[10]; p.deaths = r[14];
      if (p.me) {
        if (!p.alive && this.alive && this.phase !== 0) this.setDead(null);
        continue;
      }
      p.snaps.push({ t: m.time, x: r[1], y: r[2], z: r[3], yaw: r[4], pitch: r[5], crouch: !!(fl & 2), slide: !!(fl & 4), ground: !!(fl & 8), vx: r[11], vy: r[12], vz: r[13], w: r[8] });
      if (p.snaps.length > 30) p.snaps.shift();
    }
    if (m.me) { this.w !== m.me[0] && this.setVmWeapon(m.me[0]); this.w = m.me[0]; if (Math.abs(this.ammo - m.me[1]) > 1 || this.cool <= 0) this.ammo = m.me[1]; this.hp = m.me[2]; }
    // proyectiles
    const seen = new Set();
    for (const q of m.pr || []) {
      seen.add(q[0]);
      let pr = this.projs.get(q[0]);
      if (!pr) { pr = this.makeProj(q); this.projs.set(q[0], pr); }
      pr.x = q[2]; pr.y = q[3]; pr.z = q[4]; pr.vx = q[5]; pr.vy = q[6]; pr.vz = q[7]; pr.t = 0;
    }
    for (const [id, pr] of this.projs) if (!seen.has(id)) { this.root.remove(pr.mesh); this.projs.delete(id); }
    if (this.tick++ % 10 === 0) this.renderScore();
  }

  makeProj(q) {
    const w = q[1], thrown = !!q[8];
    let mesh;
    const pv = WEAPONS[w]?.pv, col = WEAPONS[w]?.color || '#c8ff9a';
    if (thrown || pv === 'spear') { mesh = new THREE.Mesh(weaponGeometry(w), this.vmMat); mesh.scale.setScalar(thrown ? 1.5 : 1.3); }
    else if (pv === 'orb') mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), new THREE.MeshBasicMaterial({ color: '#d9a8ff', toneMapped: false }));
    else if (pv === 'rocket') mesh = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.5, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    else if (pv === 'grenade') mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 1), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    else mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    mesh.position.set(q[2], q[3], q[4]);
    this.root.add(mesh);
    return { mesh, w, thrown, x: q[2], y: q[3], z: q[4], vx: q[5], vy: q[6], vz: q[7], t: 0, spin: Math.random() * 6 };
  }

  onEvent(e) {
    const me = this.mySlot;
    switch (e.k) {
      case 'round': this.loadRound(e); sfx('round'); break;
      case 'go': this.phase = 1; this.banner(this.caos ? '¡Caos!' : '¡Luchad!', '', 900, 'go'); sfx('fight'); break;
      case 'shot': {
        if (e.s === me) break;
        const p = this.bySlot.get(e.s); const W = WEAPONS[e.w];
        const o = _v.set(e.o[0], e.o[1] - 0.15, e.o[2]);
        const dist = this.stage.camera.position.distanceTo(o);
        sfxAt(WEAPONS[e.w]?.snd || 'w' + e.w, Math.min(1, 9 / (dist + 4)));
        if (p) p.flashT = 0.06;
        if (e.e.length) {
          this.fx.flashes.add(o, W.color, 20, 0.06, 8);
          for (const end of e.e.slice(0, 5)) {
            const b = _v2.set(end[0], end[1], end[2]);
            this.fx.tracers.add(o, b, W.color, W.rail ? 0.07 : 0.03, W.rail ? 0.45 : 0.1);
            if (end[3] === 0) this.fx.impact([end[0], end[1], end[2]], null, W.color, false);
          }
        }
        if (e.w === 0 && p) p.kick = 0.4;
        break;
      }
      case 'hit': {
        const hm = this.$('d-hit');
        hm.className = 'dh-hit on' + (e.kill ? ' kill' : e.h ? ' head' : '');
        clearTimeout(this._hm); this._hm = setTimeout(() => (hm.className = 'dh-hit'), e.kill ? 380 : 160);
        sfx(e.kill ? 'kill' : e.h ? 'head' : 'hit', 0.03);
        const p = this.bySlot.get(e.s);
        if (p) this.fx.bodyHit([p.fig.position.x, p.fig.position.y + (e.h ? 1.65 : 1.1), p.fig.position.z], e.h);
        break;
      }
      case 'hurt': {
        this.hp = e.hp;
        this.shake += Math.min(0.25, e.d / 120);
        const v = this.$('d-vig'); v.classList.remove('on'); void v.offsetWidth; v.classList.add('on');
        if (e.storm) v.classList.add('storm'); else v.classList.remove('storm');
        if (!e.storm) sfx('hurt', 0.08);
        if (e.from) {
          const a = Math.atan2(e.from[0] - this.m.x, e.from[1] - this.m.z);
          const rel = a - Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw));
          const d = document.createElement('i'); d.style.setProperty('--a', (-rel) + 'rad');
          this.$('d-dmg').appendChild(d); setTimeout(() => d.remove(), 900);
        }
        break;
      }
      case 'kb': this.m.vx += e.v[0]; this.m.vy += e.v[1]; this.m.vz += e.v[2]; this.m.ground = false; this.shake += 0.2; sfx('kickhit'); break;
      case 'fix': this.m.x = e.x; this.m.y = e.y; this.m.z = e.z; this.prev = { x: e.x, y: e.y, z: e.z }; break;
      case 'kill': {
        const v = this.bySlot.get(e.v), by = this.bySlot.get(e.by);
        if (v) { v.alive = false; v.fig.visible = false; v.tag.style.display = 'none'; this.fx.death(e.at[0], e.at[1], e.at[2], v.color); }
        const W = e.w >= 0 ? WEAPONS[e.w] : null;
        if (e.how === 'left') { this.renderScore(); break; }
        const how = e.how === 'push' ? `<em>al abismo</em>` : e.how === 'fall' ? `<em>cayó al abismo</em>` : e.how === 'storm' ? `<em>tormenta</em>` : `<em>${esc(W?.name || '')}${e.how === 'head' ? ' · cabeza' : ''}</em>`;
        if (by) this.feed(`${this.name(by)} ${how} ${this.name(v)}`);
        else this.feed(`${this.name(v)} ${how}`);
        if (e.v === me) this.setDead(by);
        else if (e.by === me) { this.banner(e.how === 'push' ? '¡Al abismo!' : e.how === 'head' ? '¡A la cabeza!' : 'Baja', esc(v?.name || ''), 1100, 'kill'); }
        if (this.alive && v) { const d = Math.hypot(e.at[0] - this.m.x, e.at[2] - this.m.z); sfxAt('die', Math.min(1, 6 / (d + 3))); }
        this.renderScore();
        break;
      }
      case 'boom': {
        this.fx.explosion(e.x, e.y, e.z, e.r, WEAPONS[e.w]?.color || '#c07bff');
        const d = Math.hypot(e.x - this.m.x, e.y - this.m.y, e.z - this.m.z);
        sfxAt('dboom', Math.min(1, 12 / (d + 6)));
        this.shake += Math.max(0, 0.6 - d * 0.04);
        break;
      }
      case 'pimp': {
        const pr = this.projs.get(e.id); if (pr) { this.root.remove(pr.mesh); this.projs.delete(e.id); }
        this.fx.impact([e.x, e.y, e.z], null, e.t ? '#ffffff' : '#c8ff9a', false);
        if (e.hit) sfxAt('kickhit', 0.5);
        break;
      }
      case 'pick': {
        this.arena.removePickup(e.id); this.pickInfo.delete(e.id);
        if (e.s === me) { this.w = e.w; this.ammo = e.a; this.setVmWeapon(e.w); sfx('pick'); this.hint(`${esc(WEAPONS[e.w].name)}`, 1200); }
        break;
      }
      case 'drop': this.arena.addPickup(e.p[0], e.p[1], e.p[2], e.p[3], e.p[4]); this.pickInfo.set(e.p[0], { w: e.p[1], x: e.p[2], y: e.p[3], z: e.p[4] }); break;
      case 'throw': if (e.s === me) { this.w = 0; this.ammo = 0; this.setVmWeapon(0); } break;
      case 'rend': {
        for (let i = 0; i < e.rounds.length; i++) { const p = this.bySlot.get(i); if (p) p.rounds = e.rounds[i]; }
        this.score = e.score;
        let title = 'Empate', sub = 'Nadie queda en pie';
        if (this.teams && e.win != null) { const mine = this.meP && e.win === this.meP.team; title = mine ? 'Ronda para tu equipo' : 'Ronda perdida'; sub = `Equipo A ${e.score.teams[0]} · ${e.score.teams[1]} Equipo B`; }
        else if (e.slot >= 0) { const p = this.bySlot.get(e.slot); title = p?.me ? '¡Último en pie!' : `${p?.name || '?'} gana la ronda`; sub = `${p?.rounds ?? 0} de ${e.score.target}`; }
        if (e.final) sub += ' · ¡fin de la partida!';
        this.banner(title, esc(sub), 3200, e.slot === me || (this.teams && e.win === this.meP?.team) ? 'win' : '');
        sfx(e.slot === me || (this.teams && e.win === this.meP?.team) ? 'win' : 'round');
        this.renderScore();
        break;
      }
      case 'left': { const p = this.bySlot.get(e.s); if (p) { p.alive = false; p.fig.visible = false; this.feed(`${this.name(p)} <em>ha abandonado</em>`); } break; }
      case 'botsonly': this.banner('Solo quedan bots', 'Se reparten la ronda en 3 s · <b>Intro</b> para pasar ya', 3000, 'storm'); break;
      case 'storm': this.storm = true; this.hud.classList.add('storm'); this.banner('Tormenta de éter', 'El cielo quema: acabad ya', 2200, 'storm'); sfx('storm'); break;
      case 'resp': {
        const p = this.bySlot.get(e.s);
        if (p) { p.alive = true; p.snaps = []; p.fig.position.set(e.at[0], e.at[1], e.at[2]); }
        if (e.s === me) this.respawnAt(e.at);
        break;
      }
    }
  }

  setDead(by) {
    if (!this.alive) return;
    this.alive = false; this.deadT = 0; this.killer = by;
    this.vm.visible = false;
    this.hud.classList.add('dead');
    sfx('die');
    this.banner('Has caído', by ? `te ha derribado ${this.name(by)}` : '', 2400, 'dead');
  }

  sendState() {
    const m = this.m;
    this.net.send({ t: 'cmd', c: { k: 'st', x: +m.x.toFixed(3), y: +m.y.toFixed(3), z: +m.z.toFixed(3), vx: +m.vx.toFixed(2), vy: +m.vy.toFixed(2), vz: +m.vz.toFixed(2), yaw: +this.yaw.toFixed(4), pitch: +this.pitch.toFixed(4), f: (m.crouch ? 1 : 0) | (m.slide > 0 ? 2 : 0) | (m.ground ? 4 : 0), rc: m.riseCredit ? +m.riseCredit.toFixed(2) : undefined } });
    m.riseCredit = 0;
  }

  // ---------------- bucle ----------------
  frame(dt) {
    this.time += dt;
    this.cool = Math.max(0, this.cool - dt);
    this.kickT = Math.max(0, this.kickT - dt);
    this.throwT = Math.max(0, this.throwT - dt);
    this.equipT = Math.max(0, this.equipT - dt);
    if (!this.mouse.l) this.fired = false;

    // ---- física propia a paso fijo ----
    if (this.alive) {
      const inp = this.readInput();
      if (this.phase === 0 || !this.locked) { inp.f = inp.s = 0; inp.jump = inp.dash = false; inp.crouch = false; }
      if (this.phase === 0) { inp.yaw = this.yaw; }
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= MV.DT) {
        this.acc -= MV.DT;
        this.prev.x = this.m.x; this.prev.y = this.m.y; this.prev.z = this.m.z;
        if (this.phase === 0) { this.m.yaw = this.yaw; this.m.pitch = this.pitch; continue; }
        const ev = stepMover(this.map, this.m, inp, MV.DT);
        inp.dash = false;
        for (const e of ev) this.onMoveEvent(e);
      }
      if (this.mouse.l && this.locked) this.tryFire();
      if (now() - this.lastSend > 1 / SEND_HZ) { this.lastSend = now(); this.sendState(); }
    } else this.deadT += dt;

    this.updateOthers(dt);
    this.updateProjs(dt);
    this.updateCamera(dt);
    this.updateViewmodel(dt);
    this.arena.update(dt);
    this.fx.update(dt, this.stage.camera);
    this.stage.followSun(this.stage.camera.position);
    this.updateHud(dt);
  }

  onMoveEvent(e) {
    const k = e[0];
    if (k === 'jump') sfxAt('jump', 0.6, 0.08);
    else if (k === 'land') { sfx('land', 0.1); this.landDip = Math.min(0.12, e[1] * 0.008); this.fx.dust(this.m.x, this.m.y, this.m.z, 6); }
    else if (k === 'slide') { sfx('slide', 0.2); this.fx.dust(this.m.x, this.m.y, this.m.z, 10); }
    else if (k === 'slidejump') this.fovPunch += 3;
    else if (k === 'dash') { sfx('dash', 0.1); this.fovPunch += 8; this.shake += 0.08; }
    else if (k === 'pad') { sfx('jpad', 0.1); this.fovPunch += 10; }
    else if (k === 'walljump') { sfxAt('jump', 0.8, 0.05); this.fovPunch += 4; this.fx.dust(this.m.x, this.m.y + 0.6, this.m.z, 5); }
    else if (k === 'mantle') { sfxAt('land', 0.35, 0.1); this.landDip = 0.06; }
  }

  updateOthers(dt) {
    const rt = this.renderTime();
    const cam = this.stage.camera;
    const W = innerWidth, H = innerHeight;
    for (const p of this.players) {
      if (p.me) continue;
      p.kick = Math.max(0, p.kick - dt);
      const S = p.snaps;
      if (!p.alive || !S.length) { p.fig.visible = false; p.tag.style.display = 'none'; continue; }
      let a = S[0], b = S[S.length - 1];
      for (let i = 0; i < S.length - 1; i++) if (S[i].t <= rt && S[i + 1].t >= rt) { a = S[i]; b = S[i + 1]; break; }
      let x, y, z, yaw, pitch;
      if (rt >= b.t) { const ex = Math.min(0.15, rt - b.t); x = b.x + b.vx * ex; y = b.y + (b.ground ? 0 : b.vy * ex); z = b.z + b.vz * ex; yaw = b.yaw; pitch = b.pitch; a = b; }
      else { const k = (rt - a.t) / Math.max(1e-4, b.t - a.t); x = a.x + (b.x - a.x) * k; y = a.y + (b.y - a.y) * k; z = a.z + (b.z - a.z) * k; yaw = a.yaw + wrap(b.yaw - a.yaw) * k; pitch = a.pitch + (b.pitch - a.pitch) * k; }
      p.fig.visible = true;
      p.fig.position.set(x, y, z);
      p.fig.rotation.y = yaw;
      p.st = { vx: b.vx, vz: b.vz, vy: b.vy, ground: b.ground, crouch: b.crouch, slide: b.slide, pitch, w: b.w, kick: p.kick };
      animateFighter(p.fig, dt, p.st);
      // etiqueta
      _v.set(x, y + (b.crouch ? 1.5 : 2.2), z).project(cam);
      if (_v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1) {
        const d = cam.position.distanceTo(p.fig.position);
        const vis = d < 40 && rayMap(this.map, cam.position.x, cam.position.y, cam.position.z, (x - cam.position.x) / d, (y + 1.6 - cam.position.y) / d, (z - cam.position.z) / d, d) >= d - 0.5;
        p.tag.style.display = vis || (this.teams && p.team === this.meP?.team) ? 'block' : 'none';
        p.tag.style.transform = `translate(${((_v.x + 1) / 2) * W}px, ${((1 - _v.y) / 2) * H}px) translate(-50%, -100%) scale(${Math.max(0.6, 1.2 - d / 50)})`;
      } else p.tag.style.display = 'none';
    }
  }

  updateProjs(dt) {
    for (const pr of this.projs.values()) {
      pr.t += dt;
      const t = Math.min(pr.t, 0.2);
      const g = pr.thrown ? 14 : WEAPONS[pr.w].grav || 0;
      const x = pr.x + pr.vx * t, y = pr.y + pr.vy * t - 0.5 * g * t * t, z = pr.z + pr.vz * t;
      pr.mesh.position.set(x, y, z);
      if (pr.thrown) { pr.spin += dt * 18; pr.mesh.rotation.set(pr.spin, Math.atan2(-pr.vx, -pr.vz), 0); }
      else { pr.mesh.lookAt(x + pr.vx, y + pr.vy - g * t, z + pr.vz); if (WEAPONS[pr.w]?.pv !== 'spear') pr.mesh.rotateY(Math.PI); }
      const pv = pr.thrown ? null : WEAPONS[pr.w]?.pv;
      if (pv === 'orb' && Math.random() < 0.7) this.fx.sparks.emit(x, y, z, 1, '#c07bff', 0.6, 0.5, 0.18, -0.5);
      else if (pv === 'bolt' && Math.random() < 0.4) this.fx.sparks.emit(x, y, z, 1, '#c8ff9a', 0.3, 0.3, 0.06, 0);
      else if (pv === 'rocket') this.fx.sparks.emit(x, y, z, 2, Math.random() < 0.5 ? '#ffb347' : '#8a8078', 0.8, 0.6, 0.22, -0.2);
      else if (pv === 'grenade' && Math.random() < 0.5) this.fx.sparks.emit(x, y, z, 1, WEAPONS[pr.w].color, 0.3, 0.3, 0.08, 0);
    }
  }

  updateCamera(dt) {
    const cam = this.stage.camera;
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.camKick *= Math.exp(-dt * 14);
    this.landDip *= Math.exp(-dt * 10);
    this.fovPunch *= Math.exp(-dt * 4);
    if (this.alive) {
      // posición interpolada entre pasos de física (suave a cualquier tasa de refresco)
      const k = this.acc / MV.DT;
      const x = this.prev.x + (this.m.x - this.prev.x) * k, y = this.prev.y + (this.m.y - this.prev.y) * k, z = this.prev.z + (this.m.z - this.prev.z) * k;
      this.eyeH = THREE.MathUtils.lerp(this.eyeH ?? MV.EYE, eyeOf(this.m), Math.min(1, dt * 16));
      cam.position.set(x, y + this.eyeH - this.landDip, z);
      const sp = Math.hypot(this.m.vx, this.m.vz);
      // inclinación: strafe y deslizamiento
      const s = this.readInput().s;
      this.camRollK = THREE.MathUtils.lerp(this.camRollK, -s * 0.018 + (this.m.slide > 0 ? 0.07 : 0), Math.min(1, dt * 8));
      const tr = this.shake * this.shake;
      cam.rotation.set(0, 0, 0, 'YXZ');
      cam.rotation.y = this.yaw + (Math.random() - 0.5) * tr * 0.08;
      cam.rotation.x = this.pitch + this.camKick + (Math.random() - 0.5) * tr * 0.08;
      cam.rotation.z = this.camRollK;
      const fov = this.baseFov + Math.min(6, Math.max(0, sp - MV.RUN) * 0.4) + this.fovPunch * 0.6;
      // el FOV de Three es vertical: convertimos el horizontal elegido a 16:9
      const vf = 2 * Math.atan(Math.tan((fov * Math.PI / 180) / 2) / (16 / 9)) * 180 / Math.PI;
      if (Math.abs(cam.fov - vf) > 0.05) { cam.fov = THREE.MathUtils.lerp(cam.fov, vf, Math.min(1, dt * 10)); cam.updateProjectionMatrix(); }
    } else {
      // espectador: tercera persona detrás de alguien vivo
      const alive = this.players.filter((p) => !p.me && p.alive && p.fig.visible);
      let target = null;
      if (this.deadT < 1.4 && this.killer && this.killer.alive) target = this.killer;
      else if (alive.length) target = alive[this.specIdx % alive.length];
      const spec = this.$('d-spec');
      if (target) {
        const f = target.fig.position;
        const yaw = target.fig.rotation.y;
        const back = _v.set(Math.sin(yaw) * 4.2, 2.2, Math.cos(yaw) * 4.2);
        const want = _v2.set(f.x + back.x, f.y + back.y, f.z + back.z);
        cam.position.lerp(want, Math.min(1, dt * 5));
        cam.lookAt(f.x, f.y + 1.4, f.z);
        spec.innerHTML = this.deadT > 1.4 ? `Mirando a ${this.name(target)}<small>clic para cambiar</small>` : '';
      } else {
        cam.position.y += dt * 1.5;
        cam.lookAt(this.m.x, this.m.y, this.m.z);
        spec.innerHTML = '';
      }
    }
  }

  updateViewmodel(dt) {
    if (!this.alive) return;
    const sp = Math.hypot(this.m.vx, this.m.vz);
    // balanceo al moverse (solo en el suelo) y sway con el ratón
    this.bob += dt * (this.m.ground ? 6 + sp * 0.6 : 2);
    const bobA = this.m.ground ? Math.min(1, sp / MV.RUN) : 0.15;
    this.sway.x = THREE.MathUtils.lerp(this.sway.x, -this.mouseD.x * 0.0009, Math.min(1, dt * 10));
    this.sway.y = THREE.MathUtils.lerp(this.sway.y, this.mouseD.y * 0.0009, Math.min(1, dt * 10));
    this.mouseD.x = this.mouseD.y = 0;
    this.recoilT = Math.max(0, (this.recoilT || 0) - dt);
    const rk = this.recoilT / 0.12;
    const equip = this.equipT / 0.28;
    const gh = this.gunHold;
    gh.position.set(0.44 + this.sway.x + Math.cos(this.bob) * 0.012 * bobA, -0.42 + this.sway.y - Math.abs(Math.sin(this.bob)) * 0.018 * bobA - equip * 0.3 - this.landDip * 0.5 - (this.m.slide > 0 ? 0.04 : 0), -0.66 + rk * 0.07);
    gh.rotation.set(rk * 0.18 + equip * -0.6, this.sway.x * 1.5, this.m.slide > 0 ? 0.25 : 0);
    if (this.throwT > 0) { const k = 1 - this.throwT / 0.35; gh.position.y -= Math.sin(k * Math.PI) * 0.1; gh.rotation.x = -Math.sin(k * Math.PI) * 1.2; }
    this.armL.position.set(gh.position.x - 0.12, gh.position.y - 0.04, gh.position.z - 0.26);
    this.armL.rotation.set(gh.rotation.x, 0.35, 0.2);
    // patada: la bota entra desde abajo
    if (this.kickT > 0) {
      const k = 1 - this.kickT / 0.42;
      const e = Math.sin(Math.min(1, k * 1.6) * Math.PI);
      this.leg.visible = true;
      this.leg.position.set(0.05, -1.05 + e * 0.6, -0.55 - e * 0.25);
      this.leg.rotation.set(-1.25 * e - 0.2, 0, 0);
      if (this.vmW === 0) gh.position.y -= 0.4;
    } else this.leg.visible = false;
    this.armR.visible = this.vmW !== 0;
    this.gun.visible = this.vmW !== 0;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flashSprite.visible = false; }
  }

  updateHud(dt) {
    const $ = this.$;
    if (this.hp !== this._hp) { this._hp = this.hp; $('d-hpn').textContent = Math.max(0, Math.round(this.hp)); $('d-hpb').style.width = Math.max(0, this.hp) + '%'; this.hud.classList.toggle('low', this.hp <= 30); }
    const W = WEAPONS[this.w];
    const ammoTxt = this.w && WEAPONS[this.w]?.kind !== 'melee' ? String(this.ammo) : '';
    if (this._w !== this.w || this._ammo !== this.ammo) {
      this._w = this.w; this._ammo = this.ammo;
      $('d-wname').textContent = this.w ? W.name : 'Manos vacías · Patada';
      $('d-ammo').textContent = ammoTxt;
      $('d-whint').innerHTML = this.w ? (this.ammo ? '<b>Q</b> lanzar' : '<b>Q</b> ¡lánzala!') : 'Pasa por encima de un arma para cogerla';
      $('d-ammo').classList.toggle('empty', !!this.w && !this.ammo);
    }
    const dash = $('d-dash').children;
    for (let i = 0; i < 2; i++) dash[i].className = i < this.m.dash ? 'on' : i === this.m.dash ? 'chg' : '';
    $('d-dash').style.setProperty('--p', (this.m.dashT / MV.DASH_RECHARGE).toFixed(2));
    const sp = Math.hypot(this.m.vx, this.m.vz);
    $('d-speed').textContent = this.alive && sp > 0.5 ? Math.round(sp * 3.6) : '';
    $('d-speed').classList.toggle('fast', sp > 13);
    // mira dinámica
    const spread = (W?.spread || 0) * 600 + Math.min(10, sp * 0.4) + (this.m.ground ? 0 : 6) + (this.recoilT > 0 ? 6 : 0);
    $('d-cross').style.setProperty('--s', (4 + spread).toFixed(1) + 'px');
    $('d-cross').classList.toggle('kick', !this.w);
    // aviso de arma cercana
    if (this.alive && ++this.frameN % 6 === 0) {
      let near = null, bd = 2.2;
      for (const [, k] of this.pickInfo) { const d = Math.hypot(k.x - this.m.x, k.z - this.m.z); if (d < bd && Math.abs(k.y - this.m.y) < 1.6) { bd = d; near = k; } }
      if (near && this.w) this.hint(`<b>E</b> cambiar por ${esc(WEAPONS[near.w].name)}`, 500);
    }
    // cuenta atrás / tiempo
    if (this.phase === 0 && this.phaseT > 0) {
      const n = Math.ceil(this.phaseT);
      if (n !== this._cd) { this._cd = n; if (n <= 3) { sfx('beep'); this.banner(String(n), '', 800, 'count'); } }
    } else this._cd = null;
    if (this.caos && this.left != null) $('d-round').textContent = `Caos · ${Math.floor(this.left / 60)}:${String(this.left % 60).padStart(2, '0')}`;
  }

  // ---------------- otros ----------------
  onChat(m) { this.feed(`<b style="color:${PLAYER_COLORS[m.color]?.hex || '#fff'}">${esc(m.from)}:</b> ${esc(m.text)}`); }
  toast(t, ok) { this._toast(t, ok); }

  toggleMenu() {}

  showEnd(sum) {
    this.ended = true;
    document.exitPointerLock?.();
    this.$('d-lock').classList.add('hide');
    const key = sum.mode === 'caos' ? (p) => p.stats.kills * 1000 - p.stats.deaths : (p) => p.stats.rounds * 1000 + p.stats.kills;
    const rows = [...sum.players].sort((a, b) => key(b) - key(a));
    const meRow = rows.find((p) => p.id === this.init.you);
    const won = meRow && sum.winners?.teams?.includes(meRow.team);
    const el = document.createElement('div');
    el.className = 'end';
    el.innerHTML = `<div class="card glass duel-end">
      <h2 class="${won ? 'win' : ''}">${won ? 'Victoria' : 'Derrota'}</h2>
      <p class="why">${esc(this.mode.name)} · ${sum.rounds} ${sum.rounds === 1 ? 'ronda' : 'rondas'}${sum.teamWins ? ` · Equipo A ${sum.teamWins[0]} - ${sum.teamWins[1]} Equipo B` : ''}</p>
      <table class="score" style="position:static;transform:none;min-width:0;padding:0"><tr><th>Duelista</th>${sum.mode === 'caos' ? '' : '<th>Rondas</th>'}<th>Bajas</th><th>Muertes</th><th>Daño</th><th>Cabeza</th></tr>
      ${rows.map((p) => `<tr class="${p.id === this.init.you ? 'me' : ''}"><td><span class="dot" style="background:${PLAYER_COLORS[p.color]?.hex}"></span>${esc(p.name)}${p.bot ? ' <small>bot</small>' : ''}</td>${sum.mode === 'caos' ? '' : `<td>${p.stats.rounds}</td>`}<td>${p.stats.kills}</td><td>${p.stats.deaths}</td><td>${p.stats.dmg}</td><td>${p.stats.heads}</td></tr>`).join('')}</table>
      <div style="display:flex;gap:10px;margin-top:20px"><button class="btn primary" id="e-lobby">Volver a la sala</button></div></div>`;
    this.ui.appendChild(el);
    el.querySelector('#e-lobby').onclick = () => this.net.send({ t: 'backToLobby' });
  }

  dispose() {
    window.removeEventListener('keydown', this.h.down);
    window.removeEventListener('keyup', this.h.up);
    window.removeEventListener('blur', this.h.blur);
    document.removeEventListener('mousemove', this.h.move);
    window.removeEventListener('mousedown', this.h.mdown);
    window.removeEventListener('mouseup', this.h.mup);
    window.removeEventListener('contextmenu', this.h.ctx);
    document.removeEventListener('pointerlockchange', this.h.plc);
    if (this.h.ts) { removeEventListener('touchstart', this.h.ts); removeEventListener('touchmove', this.h.tm); removeEventListener('touchend', this.h.te); removeEventListener('touchcancel', this.h.te); }
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.hud.remove(); this.tags.remove();
    this.arena.dispose(); this.fx.dispose();
    for (const p of this.players) this.root.remove(p.fig);
    this.stage.camera.remove(this.vm);
    this.stage.scene.remove(this.stage.camera);
    this.stage.scene.remove(this.root);
    const s = this.stage, sv = this.saved;
    const sky = s.sky.material.uniforms, cu = s.clouds.material.uniforms;
    s.scene.fog.near = sv.near; s.scene.fog.far = sv.far; s.scene.fog.color.copy(sv.fogC);
    s.camera.near = sv.camNear; s.camera.far = sv.camFar; s.camera.fov = sv.fov; s.camera.rotation.set(0, 0, 0); s.camera.updateProjectionMatrix();
    s.clouds.position.y = sv.cloudsY;
    sky.top.value.copy(sv.top); sky.mid.value.copy(sv.mid); sky.low.value.copy(sv.low);
    cu.uCol.value.copy(sv.cu[0]); cu.uShade.value.copy(sv.cu[1]); cu.uFar.value.copy(sv.cu[2]);
    s.sun.color.copy(sv.sunCol); s.sun.intensity = sv.sunI; s.sunOffset.copy(sv.sunOff);
    s.hemi.color.copy(sv.hemiC); s.hemi.groundColor.copy(sv.hemiG); s.hemi.intensity = sv.hemiI;
    if (s.bloom && sv.bloom) [s.bloom.strength, s.bloom.threshold, s.bloom.radius] = sv.bloom;
    s.renderer.toneMappingExposure = sv.exposure;
    s.puffs.visible = true;
    s.setLook(false); s.setGrade?.();
  }
}

function wrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

// textura de fogonazo (estrella de 6 puntas difusa)
let _flashTex = null;
function flashTexture() {
  if (_flashTex) return _flashTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,230,180,0.9)'); g.addColorStop(1, 'rgba(255,160,60,0)');
  x.fillStyle = g;
  x.beginPath();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = i % 2 ? 12 : 32; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  x.fill();
  _flashTex = new THREE.CanvasTexture(c);
  return _flashTex;
}
