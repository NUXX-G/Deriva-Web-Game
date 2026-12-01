// =====================================================================
//  LA CORRIENTE - Cliente de carrera
//  Tu velero se simula aquí (respuesta inmediata); el resto llega del
//  servidor y se interpola con ~110 ms de retraso.
// =====================================================================
import * as THREE from 'three';
import { generateTrack, frameAt, wrapS, dS } from '../../../shared/race/track.js';
import { HULLS, PHYS, RACE_DT, TRAILS, newBoat, stepBoat, shouldRespawn, respawn, collide, hullStats } from '../../../shared/race/boat.js';
import { GAMES } from '../../../shared/games.js';
import { PLAYER_COLORS } from '../../../shared/defs.js';
import { TrackView } from './trackview.js';
import { SkidMarks, TIER_COLORS } from './driftfx.js';
import { applyThemeLight } from './themes.js';
import { boatGeometry, boatMaterial, sailDecal } from './boatmodel.js';
import { addDoblones } from './garage.js';
import { settings } from '../game/scene.js';
import { sfx, audioOut } from '../game/audio.js';
import { GameLock, activePad, isTouchDevice, pauseMenu } from '../game/lock.js';
import { ITEMS, SPIN_T } from '../../../shared/race/items.js';
import './race.css';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const INTERP = 0.11;
const TRAIL_N = 36;
const fmt = (t) => { if (t == null || !isFinite(t)) return '--:--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
const ord = (n) => n + 'º';
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();

export class RaceClient {
  constructor({ stage, net, init, ui, toast }) {
    this.stage = stage; this.net = net; this.init = init; this.ui = ui; this._toast = toast;
    this.track = generateTrack(init.track, init.trackSeed ?? undefined);
    const t = this.track;
    this.mode = GAMES.race.modes[init.mode] || GAMES.race.modes.carrera;
    this.root = new THREE.Group();
    stage.scene.add(this.root);
    // escena: lejos, cielo de tarde, mar de nubes bajo el circuito
    stage.setLook(false);
    stage.puffs.visible = true;
    stage.layoutPuffs(0, 0, 900);
    for (const g of stage.puffs.children) { g.position.y = t.minY - 20 - Math.random() * 60; g.scale.setScalar(2 + Math.random() * 2); }
    const sky = stage.sky.material.uniforms, cu = stage.clouds.material.uniforms;
    this.saved = {
      near: stage.scene.fog.near, far: stage.scene.fog.far, camFar: stage.camera.far, fov: stage.camera.fov, cloudsY: stage.clouds.position.y,
      top: sky.top.value.clone(), low: sky.low.value.clone(), sunCol: stage.sun.color.clone(), sunOff: stage.sunOffset.clone(), hemiG: stage.hemi.groundColor.clone(),
      bloom: stage.bloom ? [stage.bloom.strength, stage.bloom.threshold, stage.bloom.radius] : null, exposure: stage.renderer.toneMappingExposure,
    };
    // luz propia de cada circuito (atardecer, ocaso de forja, bosque dorado, mediodía en las cumbres)
    applyThemeLight(t.theme || t.key, stage);
    if (stage.bloom) { stage.bloom.strength = 0.6; stage.bloom.threshold = 0.9; stage.bloom.radius = 0.55; }
    stage.renderer.toneMappingExposure = 1.0;
    stage.camera.far = 3000; stage.camera.near = 0.3;
    stage.clouds.position.y = t.minY - 85;
    stage.camera.updateProjectionMatrix();
    const q = settings.quality;
    this.view = new TrackView(this.root, t, q);
    // ---- veleros ----
    this.boats = init.players.map((p) => {
      const mesh = new THREE.Mesh(boatGeometry(p.look), boatMaterial());
      mesh.castShadow = q >= 1;
      const decal = sailDecal(p.look); if (decal) mesh.add(decal);
      this.root.add(mesh);
      const color = PLAYER_COLORS[p.color]?.hex || '#ffffff';
      const trail = makeTrail(TRAILS[(p.look?.tr ?? 0) % TRAILS.length]);
      this.root.add(trail.mesh);
      // nombre flotante
      const tag = document.createElement('div');
      tag.className = 'rtag';
      tag.innerHTML = `<i style="background:${color}"></i>${esc(p.name)}`;
      return { ...p, color, mesh, trail, tag, snaps: [], st: { s: p.s, l: p.l, h: 0, yaw: 0, vs: 0, vl: 0, boost: 0, fl: 0 }, lap: 0, place: p.slot + 1, kills: 0, me: p.id === init.you };
    });
    this.me = this.boats.find((b) => b.me);
    const hull = this.me?.look?.hull ?? 0;
    this.b = newBoat(this.me ? this.me.st.s : 0, this.me ? this.me.st.l : 0, hull);
    this.b.H = hullStats(hull, this.me?.look); // casco + mejoras del astillero
    this.b.lastCp = 0;
    this.phase = 0; this.countdown = init.countdown || 4;
    this.acc = 0; this.sendT = 0; this.time = 0;
    this.lap = 0; this.lapStart = 0; this.lapT = 0; this.best = 0; this.finished = false; this.place = 1;
    this.camMode = 0; this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.camInit = false; this.shake = 0;
    this.keys = new Set();
    this.steer = 0;
    this.msgs = [];
    this.elim = -1;
    this.particles = new Particles(this.root, q >= 1 ? 3200 : 1200);
    this.skids = new SkidMarks(this.root, q >= 1 ? 1400 : 600);
    this.buildHud();
    this.bindInput();
    this.engine = makeEngine();
    this.lastBeep = 99;
    this.firstFrame = true;
  }

  // ---------------- interfaz ----------------
  buildHud() {
    const el = document.createElement('div');
    el.className = 'race-hud';
    el.innerHTML = `
      <div class="rh-pos"><b id="r-pos">1º</b><small id="r-of">/ ${this.boats.length}</small></div>
      <div class="rh-lap"><span id="r-lap">Vuelta 1/${this.mode.laps >= 99 ? '∞' : this.mode.laps}</span><span id="r-time">0:00.00</span><span id="r-best" class="dim">Mejor --:--</span><span id="r-style" class="style">Estilo 0</span></div>
      <div class="rh-flash" id="r-flash"></div>
      <div class="rh-drift" id="r-drift"><span class="lbl">DERRAPE</span><span class="pips"><i></i><i></i><i></i></span><b id="r-dpts">0</b><small id="r-dcombo"></small></div>
      <div class="rh-dscore" id="r-dscore"></div>
      <div class="rh-dpop" id="r-dpop"></div>
      <ol class="rh-board" id="r-board"></ol>
      <canvas class="rh-mini" id="r-mini" width="220" height="220"></canvas>
      <div class="rh-center" id="r-center"></div>
      <div class="rh-msgs" id="r-msgs"></div>
      <div class="rh-elim" id="r-elim"></div>
      <div class="rh-speed"><b id="r-kmh">0</b><small>km/h</small>
        <div class="rh-boost"><i id="r-boost"></i><span>TURBO</span></div>
      </div>
      <div class="rh-item" id="r-item"><i id="r-iic"></i><small id="r-iname"></small><b>E</b></div>
      <div class="rh-ink" id="r-ink"><span></span><span></span><span></span><span></span><span></span></div>
      <div class="rh-help" id="r-help"><b>W</b> / <b>↑</b> velas · <b>S</b> frenar · <b>A D</b> timón · <b>Espacio</b> + timón: derrapar (mantén para cargar, suelta = mini-turbo) · <b>Mayús</b> turbo · <b>E</b> usar objeto · <b>R</b> reaparecer · <b>C</b> cámara · mando compatible</div>
      <canvas class="rh-lines" id="r-lines"></canvas>
      <div class="rh-touch" id="r-touch">
        <div class="rt-stick" id="rt-stick"><i id="rt-knob"></i></div>
        <div class="rt-btns">
          <button data-t="drift" class="rt-drift">DERRAPE</button>
          <button data-t="turbo" class="rt-turbo">TURBO</button>
          <button data-t="brk" class="rt-brk">FRENO</button>
          <button data-t="cam" class="rt-small">CÁM</button>
          <button data-t="resp" class="rt-small">↺</button>
          <button data-t="item" class="rt-small rt-item">OBJ</button>
        </div>
      </div>`;
    this.ui.appendChild(el);
    this.hud = el;
    this.$ = (id) => el.querySelector('#' + id);
    this.tags = document.createElement('div');
    this.tags.className = 'rtags';
    this.ui.appendChild(this.tags);
    for (const b of this.boats) if (!b.me) this.tags.appendChild(b.tag);
    // minimapa: trazado precalculado
    const t = this.track, mini = this.$('r-mini'), ctx = mini.getContext('2d');
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < t.L; i += 8) { const x = t.P[i * 3], z = t.P[i * 3 + 2]; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
    const sc = 190 / Math.max(maxX - minX, maxZ - minZ);
    this.miniXf = (x, z) => [15 + (x - minX) * sc + (190 - (maxX - minX) * sc) / 2, 15 + (z - minZ) * sc + (190 - (maxZ - minZ) * sc) / 2];
    this.miniBg = document.createElement('canvas'); this.miniBg.width = 220; this.miniBg.height = 220;
    const bx = this.miniBg.getContext('2d');
    bx.lineCap = 'round'; bx.lineJoin = 'round';
    for (const [w, c] of [[9, 'rgba(10,20,40,0.65)'], [4, '#6ff0e6']]) {
      bx.strokeStyle = c; bx.lineWidth = w; bx.beginPath();
      for (let i = 0; i <= t.L; i += 6) { const [x, y] = this.miniXf(t.P[(i % t.L) * 3], t.P[(i % t.L) * 3 + 2]); i ? bx.lineTo(x, y) : bx.moveTo(x, y); }
      bx.stroke();
    }
    for (const j of t.jumps) { const [x, y] = this.miniXf(t.P[j.s * 3], t.P[j.s * 3 + 2]); bx.fillStyle = '#ffd36b'; bx.fillRect(x - 3, y - 3, 6, 6); }
    const [sx, sy] = this.miniXf(t.P[0], t.P[2]); bx.fillStyle = '#fff'; bx.fillRect(sx - 4, sy - 4, 8, 8);
    this.miniCtx = ctx;
    this.lines = this.$('r-lines'); this.linesCtx = this.lines.getContext('2d');
    setTimeout(() => this.$('r-help')?.classList.add('fade'), 14000);
  }

  bindInput() {
    // ratón capturado mientras se juega: Esc lo suelta y abre la pausa
    this.lock = new GameLock(this.stage.renderer.domElement, {
      onLock: () => { if (this.menu) this.toggleMenu(); },
      onUnlock: () => { this.unlockAt = performance.now(); if (!this.ended && !this.menu) this.toggleMenu(); },
    });
    this.h = {
      down: (e) => {
        if (e.target?.tagName === 'INPUT' && e.target.type !== 'range') return;
        const k = e.key.toLowerCase();
        if (this.menu) {
          if (k === 'q') { e.preventDefault(); this.net.send({ t: 'leaveRoom' }); return; }
          if (k === 'escape' && performance.now() - (this.unlockAt || 0) > 350) { this.toggleMenu(); this.lock.request(); }
          return;
        }
        if (k === 'escape') { if (!this.lock.wanted) this.toggleMenu(); return; }
        if (!this.ended) this.lock.request();
        this.keys.add(k);
        if (k === 'c') this.camMode = (this.camMode + 1) % 3;
        if (k === 'e' || k === 'q') this.useItem();
        if (k === 'r' && this.phase === 1 && !this.finished) this.forceRespawn();
        if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
      },
      up: (e) => this.keys.delete(e.key.toLowerCase()),
      blur: () => this.keys.clear(),
      mdown: (e) => { if (!this.menu && !this.ended && !e.target.closest?.('button, input, select, a')) this.lock.request(); },
    };
    window.addEventListener('mousedown', this.h.mdown);
    window.addEventListener('keydown', this.h.down);
    window.addEventListener('keyup', this.h.up);
    window.addEventListener('blur', this.h.blur);
    this.bindTouch();
  }

  // controles táctiles: timón analógico a la izquierda (arrastrando el pulgar), botones a la derecha.
  // Con pantalla táctil las velas van siempre a tope (como en los arcade de móvil).
  bindTouch() {
    // solo móviles/tabletas de verdad: un portátil con pantalla táctil se juega con teclado
    this.touch = { on: isTouchDevice(), steer: 0, drift: false, turbo: false, brk: false };
    const pad = this.$('r-touch');
    if (!this.touch.on) { pad.remove(); return; }
    this.hud.classList.add('is-touch');
    const stick = this.$('rt-stick'), knob = this.$('rt-knob');
    let sid = null, x0 = 0;
    const zone = window;
    const move = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== sid) continue;
        const dx = Math.max(-70, Math.min(70, t.clientX - x0));
        this.touch.steer = dx / 70;
        knob.style.transform = `translateX(${dx}px)`;
      }
    };
    this.h.tstart = (e) => {
      let used = false;
      if (e.target.closest?.('.race-res, .race-menu, button:not([data-t]), a, input, select')) return;
      for (const t of e.changedTouches) {
        const btn = t.target.closest?.('[data-t]');
        if (btn) {
          const k = btn.dataset.t;
          btn.classList.add('on');
          if (k === 'cam') this.camMode = (this.camMode + 1) % 3;
          else if (k === 'item') this.useItem();
          else if (k === 'resp') { if (this.phase === 1 && !this.finished) this.forceRespawn(); }
          else this.touch[k] = true;
          btn._tid = t.identifier; used = true;
          continue;
        }
        if (sid === null && t.clientX < innerWidth * 0.55) {
          sid = t.identifier; x0 = t.clientX;
          stick.style.left = (t.clientX - 60) + 'px'; stick.style.top = (t.clientY - 60) + 'px';
          stick.classList.add('on'); used = true;
        }
      }
      if (used) e.preventDefault();
    };
    this.h.tmove = (e) => { if (sid !== null) { move(e); e.preventDefault(); } };
    this.h.tend = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) { sid = null; this.touch.steer = 0; knob.style.transform = ''; stick.classList.remove('on'); }
        for (const btn of pad.querySelectorAll('[data-t]')) if (btn._tid === t.identifier) { btn.classList.remove('on'); btn._tid = null; if (this.touch[btn.dataset.t] === true) this.touch[btn.dataset.t] = false; }
      }
    };
    zone.addEventListener('touchstart', this.h.tstart, { passive: false });
    zone.addEventListener('touchmove', this.h.tmove, { passive: false });
    zone.addEventListener('touchend', this.h.tend);
    zone.addEventListener('touchcancel', this.h.tend);
  }

  // piloto automático de pruebas (solo en desarrollo: __deriva.game.autopilot = true)
  autoInput() {
    const b = this.b, t = this.track;
    const look = 18 + Math.max(0, b.vs) * 0.9;
    let ksum = 0, kmax = 0;
    for (let d = 6; d < look; d += 4) { const k = frameAt(t, b.s + d).k; ksum += k; if (Math.abs(k) > Math.abs(kmax)) kmax = k; }
    const want = Math.atan2(-b.l * 0.5, look) + frameAt(t, b.s + look * 0.5).k * look * 0.55;
    let steer = Math.max(-1, Math.min(1, (want - b.yaw) * 2.4 - b.vl * 0.02));
    if (!this.ad && Math.abs(kmax) > 0.0035 && b.vs > 30) this.ad = true;
    if (this.ad && (Math.abs(kmax) < 0.002 || (b.drifting && Math.sign(ksum) !== b.ddir))) this.ad = false;
    if (this.ad && !b.drifting) steer = Math.sign(ksum || 1);
    if (b.drifting) steer = b.ddir * Math.max(-1, Math.min(1, (steer * b.ddir - 0.5) / 0.55));
    this.steer = steer;
    return { thr: 1, brk: 0, steer, drift: !!this.ad, turbo: b.boost > 0.5 && Math.abs(kmax) < 0.002 };
  }

  readInput(dt) {
    if (this.autopilot && import.meta.env?.DEV) return this.autoInput();
    const k = this.keys;
    let thr = k.has('w') || k.has('arrowup') ? 1 : 0;
    let brk = k.has('s') || k.has('arrowdown') ? 1 : 0;
    let st = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let drift = k.has(' ');
    let turbo = k.has('shift');
    // mando: gatillos, stick izquierdo, A turbo, X/RB derrape
    // mando solo si se ha usado de verdad, y el teclado manda sobre él
    const kbSteer = st !== 0;
    for (const gp of [activePad()]) {
      if (!gp) continue;
      const ax = gp.axes[0] || 0;
      if (!kbSteer && Math.abs(ax) > 0.15) st = ax;
      if (gp.buttons[7]?.value > 0.1) thr = Math.max(thr, gp.buttons[7].value);
      if (gp.buttons[6]?.value > 0.1) brk = Math.max(brk, gp.buttons[6].value);
      if (gp.buttons[0]?.pressed) turbo = true;
      if (gp.buttons[2]?.pressed || gp.buttons[5]?.pressed) drift = true;
      if (gp.buttons[3]?.pressed && !this.padY) this.camMode = (this.camMode + 1) % 3;
      if (gp.buttons[1]?.pressed && !this.padB) this.useItem();
      this.padB = gp.buttons[1]?.pressed;
      this.padY = gp.buttons[3]?.pressed;
      break;
    }
    // táctil
    const T = this.touch;
    if (T?.on) {
      if (!brk && !T.brk) thr = 1;
      if (Math.abs(T.steer) > 0.08) st = Math.sign(T.steer) * Math.min(1, Math.abs(T.steer) * 1.15);
      if (T.drift) drift = true;
      if (T.turbo) turbo = true;
      if (T.brk) { brk = 1; thr = 0; }
    }
    // timón con algo de inercia (teclado), directo con mando
    const target = Math.max(-1, Math.min(1, st));
    this.steer += (target - this.steer) * Math.min(1, dt * (Math.abs(target) > Math.abs(this.steer) ? 9 : 14));
    if (turbo && !this.turboWas && this.b.boost > 0.05) sfx('turbo', 0.3);
    this.turboWas = turbo;
    return { thr, brk, steer: this.steer, drift, turbo };
  }

  forceRespawn() {
    respawn(this.b, this.track, this.b.lastCp ?? 0);
    this.b.vs = 20;
    this.flash('Reapareces en el último arco');
  }

  // ---------------- red ----------------
  onSnap(m) {
    const now = performance.now() / 1000;
    if (m.ph === 1 && this.phase === 0) { this.phase = 1; this.lapStart = this.time; sfx('go'); this.flash('¡A TODA VELA!', true); }
    this.countdown = m.cd;
    this.elim = m.el;
    for (const a of m.b) {
      const bt = this.boats.find((x) => x.slot === a[0]);
      if (!bt) continue;
      const st = { s: a[1], l: a[2], h: a[3], yaw: a[4], vs: a[5], vl: a[6], boost: a[7] / 100, fl: a[8], dx: a[12] || 0 };
      bt.lap = a[9]; bt.place = a[10]; bt.kills = a[11]; bt.fl = a[8]; bt.style = a[13] || 0; bt.dx = a[12] || 0;
      if (bt.me) { this.place = a[10]; if (a[8] & 16) this.finished = true; if (a[8] & 32) this.out = true; continue; }
      bt.snaps.push({ t: now, st });
      if (bt.snaps.length > 12) bt.snaps.shift();
    }
    this.item = m.it ?? -1; this.iprojs = m.ip || []; this.boxTaken = new Set(m.ib || []); this.shielded = new Set(m.sh || []);
    for (const ev of m.ev || []) this.onEvent(ev);
  }

  onEvent(ev) {
    if (ev.k === 'lap') {
      this.lap = ev.lap - 1;
      if (ev.t) { this.lapT = ev.t; if (!this.best || ev.t < this.best) { this.best = ev.t; if (ev.lap > 2) this.flash('¡Vuelta rápida! ' + fmt(ev.t), true); } }
      this.lapStart = this.time;
      if (ev.lap === ev.of) this.flash('ÚLTIMA VUELTA', true); else this.flash('Vuelta ' + ev.lap + ' de ' + ev.of);
      sfx('lap');
    } else if (ev.k === 'finish') {
      this.finished = true;
      this.flash('¡META! ' + ord(ev.place) + ' · ' + fmt(ev.t), true, 6000);
      sfx(ev.place <= 3 ? 'win' : 'lap');
    } else if (ev.k === 'td') {
      const by = this.boats.find((b) => b.id === ev.by), v = this.boats.find((b) => b.id === ev.v);
      if (by?.me) { this.flash('¡EMBESTIDA! ' + (v?.name || '') + ' al abismo', true); this.b.boost = 1; sfx('takedown'); this.shake = 0.6; }
      else if (v?.me) this.flash((by?.name || 'Alguien') + ' te ha embestido');
      else this.note((by?.name || '?') + ' ha embestido a ' + (v?.name || '?'));
    } else if (ev.k === 'item') { sfx('pick', 0.3); this.flash(ITEMS[ev.it].icon + ' ' + ITEMS[ev.it].name + ' · E para usar');
    } else if (ev.k === 'iboost') { this.b.mini = 1.4; this.b.vs += 14; sfx('turbo', 0.4); this.shake = Math.max(this.shake, 0.3);
    } else if (ev.k === 'ishield') { this.b.boost = 1; sfx('ability', 0.3); this.flash('¡Escudo de faro!', true, 1500);
    } else if (ev.k === 'spin') { const p = ev.p || 1; this.spinT = SPIN_T * p; this.b.vs *= 1 - 0.6 * p; this.b.vl *= 0.3; this.b.drifting = false; this.shake = 0.6; sfx('bump', 0.4); this.flash('¡Te han dado!');
    } else if (ev.k === 'ink') { const el = this.$('r-ink'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(this._ink); this._ink = setTimeout(() => el.classList.remove('on'), ev.t * 1000); sfx('splash', 0.3);
    } else if (ev.k === 'ihit') { const v = this.boats.find((b) => b.slot === ev.v), by = this.boats.find((b) => b.slot === ev.by); if (v) { v.spin = SPIN_T; this.particles.burst(this.worldPos(v.st), 18, ITEMS[ev.it]?.color || '#fff', 8, 0.5); } if (by?.me && !v?.me) this.flash('¡Le has dado a ' + (v?.name || '?') + '!', true, 1400); else if (!v?.me) this.note((by?.name || '¿?') + ' ' + ITEMS[ev.it].icon + ' ' + (v?.name || '?'));
    } else if (ev.k === 'iblock') { const v = this.boats.find((b) => b.slot === ev.v); if (v) this.particles.burst(this.worldPos(v.st), 12, '#ffd36b', 6, 0.4);
    } else if (ev.k === 'iuse') { const u = this.boats.find((b) => b.slot === ev.s); if (u && !u.me && ITEMS[ev.it].key === 'rayo') { this.flash('ϟ ' + u.name + ' ha llamado al rayo'); this.shake = 0.4; }
    } else if (ev.k === 'msg') {
      if (ev.big) this.flash(ev.text); else this.note(ev.text);
    }
  }

  useItem() { if (this.item >= 0 && this.phase === 1 && !this.finished && !this.out) { this.net.send({ t: 'cmd', c: { k: 'use' } }); this.item = -1; } }
  onChat(m) { this.note((m.from || '') + ': ' + m.text); }
  sendState() {
    const b = this.b;
    this.net.send({ t: 'cmd', c: { k: 'st', s: +b.s.toFixed(2), l: +b.l.toFixed(2), h: +b.h.toFixed(2), y: +b.yaw.toFixed(3), v: +b.vs.toFixed(1), vl: +b.vl.toFixed(1), b: +b.boost.toFixed(2),
      f: (b.drifting ? 1 : 0) | (b.turbo ? 2 : 0) | (b.air ? 4 : 0) | (b.falling ? 8 : 0) | (b.mini > 0 ? 16 : 0), dt: b.drifting ? b.tier : 0, dd: b.ddir, p: Math.round(b.style || 0) } });
  }

  // ---------------- mensajes ----------------
  flash(text, gold, ms = 2600) {
    const c = this.$('r-center');
    c.innerHTML = `<div class="${gold ? 'gold' : ''}">${esc(text)}</div>`;
    c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
    clearTimeout(this._ft); this._ft = setTimeout(() => (c.innerHTML = ''), ms);
  }
  note(text) {
    const box = this.$('r-msgs');
    const d = document.createElement('div'); d.textContent = text; box.prepend(d);
    while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => d.remove(), 5000);
  }
  toast(t, ok) { this._toast(t, ok); }

  toggleMenu() {
    if (this.menu) { this.menu.remove(); this.menu = null; return; }
    this.keys.clear();
    this.menu = pauseMenu(this.ui, {
      note: 'La carrera sigue mientras tanto: ¡los demás no paran!', leaveLabel: 'Abandonar la carrera', settings,
      onResume: () => { this.toggleMenu(); this.lock.request(); },
      onLeave: () => this.net.send({ t: 'leaveRoom' }),
    });
  }

  // ---------------- bucle ----------------
  frame(dt) {
    this.time += dt;
    const t = this.track, b = this.b;
    let inp = this.phase === 1 && !this.out ? this.readInput(dt) : { thr: 0, brk: 0, steer: 0, drift: false, turbo: false };
    if (this.spinT > 0) { this.spinT -= dt; inp = { thr: 0, brk: 0, steer: 0, drift: false, turbo: false }; }
    if (this.finished && this.phase === 1) { inp.thr = 0.6; inp.turbo = false; }
    // cuenta atrás
    if (this.phase === 0) {
      const n = Math.ceil(this.countdown - 0.5);
      if (n !== this.lastBeep && n >= 1 && n <= 3) { this.lastBeep = n; sfx('beep'); this.$('r-center').innerHTML = `<div class="count">${n}</div>`; }
    }
    // física local a 60 Hz
    if (this.phase === 1 && this.me && !this.out) {
      this.acc += dt;
      while (this.acc >= RACE_DT) {
        this.acc -= RACE_DT;
        const slip = this.slipstream();
        const ev = stepBoat(b, inp, t, RACE_DT, { slipstream: slip });
        this.slip = slip;
        this.handleEvents(ev);
        // choques contra los demás (posición interpolada)
        for (const o of this.boats) {
          if (o.me || !init_ok(o) || !this.init.collisions || (o.fl & 48)) continue;
          const tmp = { ...o.st, hull: o.look?.hull ?? 0, falling: o.st.fl & 8 ? 1 : 0 };
          const v0 = b.vl;
          if (collide(b, tmp, t)) {
            b.hitBy = o.id; b.hitT = this.time;
            if (Math.abs(b.vl - v0) > 4) { sfx('bump', 0.25); this.shake = Math.max(this.shake, 0.35); this.particles.burst(this.worldPos(b), 14, '#ffe7a0', 6, 0.4); }
          }
        }
        // arcos de control (para reaparecer)
        for (const cp of t.checkpoints) if (Math.abs(dS(t, cp, b.s)) < 3 && !b.falling && !b.air) b.lastCp = cp;
        if (shouldRespawn(b)) {
          if (b.hitBy && this.time - b.hitT < 3) this.net.send({ t: 'cmd', c: { k: 'fell', by: b.hitBy } });
          b.hitBy = null;
          respawn(b, t, b.lastCp ?? 0);
          this.flash('¡Al abismo! Reapareces en el último arco');
        }
        this.pickCrystals();
      }
      this.sendT += dt;
      if (this.sendT >= 0.05) { this.sendT = 0; this.sendState(); }
    }
    if (this.me) { this.me.st = { s: b.s, l: b.l, h: b.h, yaw: b.yaw, vs: b.vs, vl: b.vl, boost: b.boost, fl: (b.drifting ? 1 : 0) | (b.turbo ? 2 : 0) | (b.air ? 4 : 0) | (b.falling ? 8 : 0), dx: (b.drifting ? b.tier : 0) | (b.mini > 0 ? 4 : 0) | (b.ddir < 0 ? 8 : 0) }; this.me.style = b.style || 0; }
    // los demás: interpolación
    const rt = performance.now() / 1000 - INTERP;
    for (const o of this.boats) if (!o.me) interpolate(o, rt, t);
    this.view.update(dt, b.s);
    this.view.updateItems?.(dt, this.boxTaken, this.iprojs);
    this.updateBoats(dt);
    this.updateCamera(dt);
    this.particles.update(dt);
    this.skids.update(this.time);
    this.updateHud(dt);
    this.updateAudio(dt);
    this.stage.followSun(this.camLook);
  }

  slipstream() {
    const b = this.b, t = this.track;
    for (const o of this.boats) {
      if (o.me) continue;
      const ds = dS(t, b.s, o.st.s);
      if (ds > 3 && ds < 22 && Math.abs(o.st.l - b.l) < 2.2) return true;
    }
    return false;
  }

  handleEvents(ev) {
    for (const e of ev) {
      if (e === 'pad') { sfx('pad'); this.shake = 0.25; this.flash('¡Corriente de turbo!'); }
      else if (e === 'ramp') { sfx('ramp'); }
      else if (e === 'land') { sfx('land'); this.shake = Math.max(this.shake, 0.4); this.particles.burst(this.worldPos(this.b), 30, '#bffaf5', 9, 0.6); }
      else if (e === 'fall') { sfx('fall'); }
      // ---- derrape ----
      else if (e === 'drift') { sfx('hop', 0.15); this.driftUi(true); }
      else if (e === 'tier') {
        const tr = this.b.tier;
        sfx('tier' + tr, 0.1);
        this.trauma(0.08 * tr);
        this.particles.burst(this.worldPos(this.b), 10 + tr * 8, TIER_COLORS[tr], 5 + tr * 2, 0.5);
        this.driftUi(true, true);
      } else if (e === 'mini') {
        const tr = this.b.lastTier || 1;
        sfx('mini', 0.2);
        this.fovPunch = Math.min(14, (this.fovPunch || 0) + 4 + tr * 2.5);
        this.trauma(0.18 + tr * 0.08);
        this.miniCol = TIER_COLORS[tr];
        this.flashScreen(TIER_COLORS[tr], 0.18 + tr * 0.05);
        this.driftPop(['', 'MINI-TURBO', 'SÚPER TURBO', 'TURBO DE ÉTER PURO'][tr], TIER_COLORS[tr]);
      } else if (e === 'bank') {
        const pts = this.b.lastBank || 0, c = this.b.combo || 1;
        const label = pts < 600 ? 'Derrape' : pts < 1600 ? 'Buen derrape' : pts < 3500 ? 'Gran derrape' : pts < 7000 ? '¡Derrape brutal!' : '¡DERRAPE LEGENDARIO!';
        if (pts >= 150) { this.driftScore(`+${pts.toLocaleString('es-ES')}`, label, c); sfx(pts >= 3500 ? 'bigbank' : 'bank', 0.1); }
        this.driftUi(false);
        this.skids.cut('me:a'); this.skids.cut('me:b');
      } else if (e === 'dfail') {
        sfx('dfail', 0.2);
        this.driftScore('¡Fallido!', 'Has tocado el borde: pierdes el derrape', 0, true);
        this.driftUi(false);
        this.trauma(0.25);
      }
    }
  }

  trauma(v) { this.shake = Math.min(1, this.shake + v); }

  // destello de pantalla del color del nivel (mini-turbo)
  flashScreen(color, a) {
    const f = this.$('r-flash');
    f.style.background = `radial-gradient(ellipse at 50% 60%, transparent 30%, ${color} 140%)`;
    f.animate([{ opacity: a }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
  }

  // panel de derrape: niveles y puntos en curso
  driftUi(on, tierUp) {
    const el = this.$('r-drift');
    el.classList.toggle('on', on);
    if (tierUp) el.animate([{ transform: 'translateX(-50%) scale(1.18)' }, { transform: 'translateX(-50%) scale(1)' }], { duration: 220, easing: 'cubic-bezier(.2,1.6,.4,1)' });
  }
  driftScore(big, small, combo, fail) {
    const el = this.$('r-dscore');
    el.className = 'rh-dscore' + (fail ? ' fail' : '');
    el.innerHTML = `<b>${esc(big)}</b><span>${esc(small)}${combo > 1 ? ` <i>×${combo}</i>` : ''}</span>`;
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ opacity: 0, transform: 'translate(-50%, 14px) scale(0.85)' }, { opacity: 1, transform: 'translate(-50%, 0) scale(1.05)', offset: 0.15 }, { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%, -10px) scale(1)' }], { duration: 2200, easing: 'ease-out', fill: 'forwards' });
  }
  driftPop(text, color) {
    const el = this.$('r-dpop');
    el.textContent = text; el.style.color = color;
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ opacity: 0, transform: 'translate(-50%, 0) scale(0.6)', letterSpacing: '0.6em' }, { opacity: 1, transform: 'translate(-50%, 0) scale(1.1)', letterSpacing: '0.18em', offset: 0.2 }, { opacity: 0, transform: 'translate(-50%, -30px) scale(1)', letterSpacing: '0.12em' }], { duration: 1100, easing: 'ease-out', fill: 'forwards' });
  }

  pickCrystals() {
    const t = this.track, b = this.b, v = this.view;
    for (let i = 0; i < t.crystals.length; i++) {
      if (v.crystalHidden[i] > 0) continue;
      const c = t.crystals[i];
      if (Math.abs(dS(t, b.s, c.s)) < 2.2 && Math.abs(b.l - c.l) < 2.2 && b.h < 3) {
        v.crystalHidden[i] = 10;
        b.boost = Math.min(1, b.boost + 0.1);
        sfx('crystal', 0.04);
        this.particles.burst(v.crystalPos[i], 16, '#9ffcf4', 5, 0.5);
      }
    }
  }

  worldPos(st, out = new THREE.Vector3()) {
    const fr = frameAt(this.track, st.s);
    const h = st.h + PHYS.hover;
    return out.set(fr.px + fr.rx * st.l + fr.ux * h, fr.py + fr.ry * st.l + fr.uy * h, fr.pz + fr.rz * st.l + fr.uz * h);
  }

  updateBoats(dt) {
    const t = this.track;
    const cam = this.stage.camera;
    for (const o of this.boats) {
      const st = o.me ? this.b : o.st;
      const fr = frameAt(t, st.s);
      const T = new THREE.Vector3(fr.tx, fr.ty, fr.tz), R = new THREE.Vector3(fr.rx, fr.ry, fr.rz), U = new THREE.Vector3(fr.ux, fr.uy, fr.uz);
      // derrape: ángulo visual (cruzar la popa), salto inicial y escora hacia fuera
      const drifting = o.me ? this.b.drifting : !!(st.fl & 1);
      const dx = o.me ? ((this.b.drifting ? this.b.tier : 0) | (this.b.mini > 0 ? 4 : 0) | (this.b.ddir < 0 ? 8 : 0)) : (st.dx || 0);
      const ddir = dx & 8 ? -1 : 1, tier = dx & 3, mini = !!(dx & 4);
      if (o.me) o.vAng = this.b.dAng || 0;
      else o.vAng = (o.vAng || 0) + ((drifting ? ddir * 0.6 : 0) - (o.vAng || 0)) * Math.min(1, dt * 8);
      if (!o.me && drifting && !o.wasDrift) o.hopT = 0.28;
      o.wasDrift = drifting;
      const hopT = o.me ? this.b.hop : (o.hopT = Math.max(0, (o.hopT || 0) - dt));
      const hop = hopT > 0 ? Math.sin((1 - hopT / 0.28) * Math.PI) * 0.7 : 0;
      const yaw = st.yaw + o.vAng;
      const fwd = T.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(R, Math.sin(yaw));
      // inclinación: escora en las curvas (fuerte y hacia fuera en derrape) y cabeceo en el aire
      const lat = o.me ? -this.steer : Math.max(-1, Math.min(1, -(st.vl || 0) / 18));
      const lean = drifting ? -ddir * 0.3 : lat * 0.28 * Math.min(1, Math.abs(st.vs) / 40);
      o.lean = (o.lean || 0) + (lean - (o.lean || 0)) * Math.min(1, dt * 10);
      const pitch = st.air || (st.fl & 4) ? Math.max(-0.4, Math.min(0.5, (st.vh || 0) * 0.025)) : (mini ? -0.08 : 0) + Math.sin(this.time * 3 + o.slot) * 0.02;
      const up = U.clone().applyAxisAngle(fwd, o.lean);
      const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
      const fwd2 = fwd.clone().applyAxisAngle(right, pitch);
      const up2 = new THREE.Vector3().crossVectors(right, fwd2).normalize();
      _m.makeBasis(fwd2, up2, right);
      o.mesh.quaternion.setFromRotationMatrix(_m);
      // trompo al recibir un objeto (propio o ajeno) y burbuja del escudo
      const spinning = o.me ? this.spinT > 0 : (o.spin = Math.max(0, (o.spin || 0) - dt)) > 0;
      if (spinning) o.mesh.rotateY((o.me ? this.spinT : o.spin) * 14);
      if (!o.bubble) { o.bubble = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffd36b', transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); o.mesh.add(o.bubble); }
      o.bubble.visible = !!this.shielded?.has(o.slot);
      const bob = st.air || (st.fl & 4) ? 0 : Math.sin(this.time * 2.2 + o.slot) * 0.08;
      this.worldPos(st, o.mesh.position).addScaledVector(U, bob + hop);
      o.mesh.visible = !((st.fl ?? 0) & 32);
      // surcos de éter (marcas de derrape persistentes) y cortina de espuma del color del nivel
      const near0 = o.mesh.position.distanceTo(cam.position) < 160;
      const onRib = !(st.air || (st.fl & 4)) && !(st.falling || (st.fl & 8)) && hopT <= 0;
      // solo derrapes sostenidos: el de los rivales llega a tramos por red y dejaba trazos sueltos
      o.driftT = drifting ? (o.driftT || 0) + dt : 0;
      if (drifting && onRib && near0 && o.driftT > 0.2) {
        const col = TIER_COLORS[tier];
        const base = this.worldPos({ s: st.s, l: st.l, h: 0.07 - PHYS.hover });
        const Rf = new THREE.Vector3(fr.rx, fr.ry, fr.rz);
        // dos surcos: proa y popa barren arcos distintos al ir cruzado
        this.skids.add(o.id + ':a', base.clone().addScaledVector(fwd, 1.7), Rf, 0.28, col, this.time);
        this.skids.add(o.id + ':b', base.clone().addScaledVector(fwd, -1.9), Rf, 0.4, col, this.time);
        const outward = right.clone().multiplyScalar(-ddir);
        const n = 4 + tier * 3;
        for (let k = 0; k < n; k++) {
          const p = o.mesh.position.clone().addScaledVector(fwd2, (Math.random() - 0.4) * 3.6).addScaledVector(outward, 1.1).addScaledVector(up2, -0.3);
          const v = outward.clone().multiplyScalar(6 + Math.random() * 9).addScaledVector(up2, 5 + Math.random() * 7).addScaledVector(fwd2, -st.vs * 0.18);
          this.particles.spawn(p, v, Math.random() < 0.3 ? '#ffffff' : col, 0.75 + tier * 0.18, 0.5 + Math.random() * 0.35, 12);
        }
        if (tier > 0 && Math.random() < 0.6) {
          const sp = o.mesh.position.clone().addScaledVector(fwd2, -2).addScaledVector(outward, 0.8);
          this.particles.spawn(sp, outward.clone().multiplyScalar(2 + Math.random() * 3).addScaledVector(up2, 6 + Math.random() * 4), col, 0.25, 0.4, 14);
        }
      } else if (o.wasSkid) { this.skids.cut(o.id + ':a'); this.skids.cut(o.id + ':b'); }
      o.wasSkid = drifting && onRib;
      if (mini && near0) {
        const stern2 = o.mesh.position.clone().addScaledVector(fwd2, -2.7).addScaledVector(up2, 0.45);
        const mc = o.me ? (this.miniCol || TIER_COLORS[1]) : TIER_COLORS[2];
        for (let k = 0; k < 4; k++) this.particles.spawn(stern2, fwd2.clone().multiplyScalar(-14 - Math.random() * 8).addScaledVector(up2, Math.random() * 1.6 - 0.8).addScaledVector(right, Math.random() * 1.6 - 0.8), k % 2 ? '#ffffff' : mc, 0.9, 0.3, 0);
      }
      // estela
      const speed = Math.abs(st.vs);
      const stern = o.mesh.position.clone().addScaledVector(fwd2, -2.6).addScaledVector(up2, 0.4);
      o.trail.push(stern, right, speed > 8 && !(st.falling || (st.fl & 8)) ? Math.min(1, speed / 60) * ((st.turbo || (st.fl & 2)) ? 1.5 : 1) : 0, this.time);
      // partículas: espuma de éter, turbo y derrape
      const onRibbon = !(st.air || (st.fl & 4)) && !(st.falling || (st.fl & 8));
      const near = o.mesh.position.distanceTo(cam.position) < 140;
      if (near && onRibbon && speed > 15 && Math.random() < dt * speed * 0.6) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const p = o.mesh.position.clone().addScaledVector(fwd2, 1.6).addScaledVector(right, side * 0.9);
        this.particles.spawn(p, right.clone().multiplyScalar(side * 3).addScaledVector(up2, 2 + Math.random() * 2), '#bffaf5', 0.35, 0.5, 6);
      }
      if (near && (st.turbo || (st.fl & 2))) {
        for (let k = 0; k < 3; k++) this.particles.spawn(stern.clone(), fwd2.clone().multiplyScalar(-10 - Math.random() * 6).addScaledVector(up2, Math.random() * 2 - 1).addScaledVector(right, Math.random() * 2 - 1), TRAILS[(o.look?.tr ?? 0) % TRAILS.length], 0.7, 0.35, 0);
      }
      // nombre sobre el barco
      if (!o.me) {
        _v.copy(o.mesh.position).addScaledVector(up2, 4.6).project(cam);
        const vis = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 && o.mesh.visible && o.mesh.position.distanceTo(cam.position) < 260;
        o.tag.style.display = vis ? '' : 'none';
        if (vis) o.tag.style.transform = `translate(${((_v.x + 1) / 2) * innerWidth}px, ${((1 - _v.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
      }
    }
  }

  updateCamera(dt) {
    const cam = this.stage.camera, b = this.b;
    const fr = frameAt(this.track, b.s);
    const T = new THREE.Vector3(fr.tx, fr.ty, fr.tz), R = new THREE.Vector3(fr.rx, fr.ry, fr.rz), U = new THREE.Vector3(fr.ux, fr.uy, fr.uz);
    const pos = this.me ? this.me.mesh.position : new THREE.Vector3(fr.px, fr.py, fr.pz);
    // dirección del movimiento (no del morro): en un derrape se ve el barco de lado
    const vdir = T.clone().multiplyScalar(b.vs).addScaledVector(R, b.vl);
    if (vdir.lengthSq() < 4) vdir.copy(T.clone().multiplyScalar(Math.cos(b.yaw)).addScaledVector(R, Math.sin(b.yaw)));
    vdir.normalize();
    const speed = Math.hypot(b.vs, b.vl);
    const [dist, hgt] = this.camMode === 0 ? [9.5 + speed * 0.03, 3.6] : this.camMode === 1 ? [16 + speed * 0.04, 6.5] : [0.2, 1.7];
    // se suaviza el desplazamiento cámara-barco (dirección y altura), no la posición absoluta:
    // así la cámara no se queda atrás a 250 km/h, pero los giros y derrapes se ven con elegancia
    // en derrape la cámara se abre hacia fuera de la curva para enseñar el costado del velero cruzado
    const swing = this.camMode === 2 ? 0 : (b.drifting ? -b.ddir * (0.32 + 0.06 * b.tier) : 0);
    this.camSwing = (this.camSwing || 0) + (swing - (this.camSwing || 0)) * Math.min(1, dt * 3.2);
    const back = vdir.clone().applyAxisAngle(U, this.camSwing);
    const offWant = back.multiplyScalar(-dist * (b.drifting ? 0.92 : 1)).addScaledVector(U, hgt * (b.drifting ? 0.85 : 1));
    if (!this.camOff || this.firstFrame) { this.camOff = offWant.clone(); this.lookOff = new THREE.Vector3(); }
    this.camOff.lerp(offWant, 1 - Math.exp(-dt * (this.camMode === 2 ? 30 : 5)));
    const want = pos.clone().add(this.camOff);
    if (b.falling) want.y = Math.max(want.y, pos.y + 8);
    const lookAhead = vdir.clone().multiplyScalar(this.camMode === 2 ? 20 : 8).addScaledVector(U, this.camMode === 2 ? 1.2 : 1.4);
    this.lookOff.lerp(lookAhead, 1 - Math.exp(-dt * 10));
    const look = pos.clone().add(this.lookOff);
    this.firstFrame = false;
    this.camPos.copy(want);
    this.camLook.copy(look);
    cam.position.copy(this.camPos);
    // temblor por trauma (trauma²: lo pequeño apenas se nota, lo grande sacude)
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 1.4); const k = this.shake * this.shake * 1.1, tt = this.time * 32; cam.position.add(new THREE.Vector3(Math.sin(tt * 1.3), Math.sin(tt * 1.7 + 2), Math.sin(tt * 1.1 + 4)).multiplyScalar(k)); }
    // horizonte: sigue el peralte de la pista a medias, y alabea un poco hacia dentro al derrapar
    const roll = (this.camSwing || 0) * -0.22;
    cam.up.copy(new THREE.Vector3(0, 1, 0).lerp(U, 0.55).normalize());
    cam.lookAt(this.camLook);
    if (roll) cam.rotateZ(roll);
    this.fovPunch = (this.fovPunch || 0) * Math.exp(-dt / 0.35);
    const fov = 66 + Math.min(18, speed * 0.16) + (b.turbo ? 9 : 0) + (b.mini > 0 ? 6 : 0) + (b.drifting ? 2 + b.tier : 0);
    this.fovBase = (this.fovBase || cam.fov) + (fov - (this.fovBase || cam.fov)) * Math.min(1, dt * 4);
    cam.fov = this.fovBase + this.fovPunch;
    cam.updateProjectionMatrix();
  }

  updateHud(dt) {
    // casilla de objeto
    if (this._item !== this.item) {
      this._item = this.item; const has = this.item >= 0 && this.init.items !== false;
      this.$('r-item').classList.toggle('on', has);
      if (has) { this.$('r-iic').textContent = ITEMS[this.item].icon; this.$('r-iname').textContent = ITEMS[this.item].name; this.$('r-item').style.setProperty('--ic', ITEMS[this.item].color); }
    }
    const b = this.b, t = this.track;
    this.hudT = (this.hudT || 0) + dt;
    const speed = Math.max(0, b.vs) * 3.6;
    this.$('r-kmh').textContent = Math.round(speed);
    // panel de derrape en vivo
    if (b.drifting) {
      const d = this.$('r-drift');
      d.dataset.tier = b.tier;
      d.querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('on', i < b.tier));
      this.$('r-dpts').textContent = Math.round(b.dPts).toLocaleString('es-ES');
      const nextC = b.comboT < 1.6 ? Math.min(5, (b.combo || 1) + 1) : 1;
      this.$('r-dcombo').textContent = nextC > 1 ? '×' + nextC : '';
    }
    const bo = this.$('r-boost');
    bo.style.width = Math.round(b.boost * 100) + '%';
    bo.parentElement.classList.toggle('on', b.turbo);
    bo.parentElement.classList.toggle('full', b.boost > 0.98);
    if (this.hudT > 0.1) {
      this.hudT = 0;
      this.$('r-pos').textContent = ord(this.place);
      const L = this.mode.laps;
      this.$('r-lap').textContent = this.finished ? 'Meta' : 'Vuelta ' + Math.min(L, this.lap + 1) + '/' + (L >= 99 ? '∞' : L);
      this.$('r-time').textContent = this.phase === 1 ? fmt(this.time - this.lapStart) : '0:00.00';
      this.$('r-best').textContent = 'Mejor ' + fmt(this.best || null);
      this.$('r-style').textContent = 'Estilo ' + Math.round(b.style || 0).toLocaleString('es-ES');
      const sorted = [...this.boats].sort((a, c) => a.place - c.place);
      this.$('r-board').innerHTML = sorted.slice(0, 10).map((o) => `<li class="${o.me ? 'me' : ''}${(o.fl & 32) ? ' out' : ''}"><span>${o.place}</span><i style="background:${o.color}"></i>${esc(o.name)}${(o.fl & 16) ? ' <b>✓</b>' : ''}${o.kills ? ` <small>${o.kills}⚔</small>` : ''}</li>`).join('');
      const el = this.$('r-elim');
      el.textContent = this.elim >= 0 && this.phase === 1 ? 'Siguiente eliminación en ' + Math.ceil(this.elim) + ' s' : '';
      el.classList.toggle('warn', this.elim >= 0 && this.elim < 6 && this.place === this.boats.filter((o) => !(o.fl & 48)).length);
      // sentido contrario
      if (this.phase === 1 && !this.finished && Math.cos(b.yaw) < -0.3 && b.vs < -3) this.$('r-center').innerHTML = '<div class="warn">SENTIDO CONTRARIO</div>';
    }
    // minimapa
    const mc = this.miniCtx;
    mc.clearRect(0, 0, 220, 220);
    mc.drawImage(this.miniBg, 0, 0);
    for (const o of this.boats) {
      if (o.fl & 32) continue;
      const st = o.me ? b : o.st;
      const [x, y] = this.miniXf(frameAt(t, st.s).px, frameAt(t, st.s).pz);
      mc.fillStyle = o.color; mc.beginPath(); mc.arc(x, y, o.me ? 6 : 4, 0, Math.PI * 2); mc.fill();
      if (o.me) { mc.strokeStyle = '#fff'; mc.lineWidth = 2; mc.stroke(); }
    }
    // líneas de velocidad
    const lc = this.linesCtx, W = (this.lines.width = innerWidth), H = (this.lines.height = innerHeight);
    const intensity = Math.max(0, (Math.max(0, b.vs) - 55) / 45) + (b.turbo ? 0.6 : 0);
    if (intensity > 0.02) {
      lc.strokeStyle = `rgba(220,255,250,${Math.min(0.35, intensity * 0.3)})`;
      lc.lineWidth = 2;
      const cx = W / 2, cy = H * 0.45;
      lc.beginPath();
      for (let i = 0; i < 26 * Math.min(2, intensity); i++) {
        const a = Math.random() * Math.PI * 2, r0 = Math.max(W, H) * (0.32 + Math.random() * 0.2), r1 = r0 + 40 + Math.random() * 140 * intensity;
        lc.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); lc.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      }
      lc.stroke();
    }
  }

  updateAudio() {
    const b = this.b;
    if (!this.engine) return;
    const sp = Math.max(0, Math.abs(b.vs)) / 80;
    this.engine.set(sp, b.turbo, b.drift > 0.5, settings.volume, this.phase === 1 && !b.falling);
  }

  // ---------------- final ----------------
  showEnd(sum) {
    this.ended = true;
    // doblones del astillero: por puesto, estilo de derrape y objetos que acertaste
    const mine = sum.players.find((p) => p.id === this.init.you);
    let reward = 0;
    // con cuenta los abona el servidor; como invitado se guardan en este navegador
    if (mine?.stats.reward != null) reward = mine.stats.reward;
    else if (mine) { const n = sum.players.length; reward = 30 + Math.max(0, n - mine.stats.place) * 25 + Math.round((mine.stats.style || 0) / 150) + (mine.stats.hits || 0) * 15 + (mine.stats.place === 1 ? 80 : 0); addDoblones(reward); }
    this.reward = reward;
    this.lock?.release(); this.menu?.remove(); this.menu = null;
    const rows = [...sum.players].sort((a, b) => a.stats.place - b.stats.place);
    const me = rows.find((p) => p.id === this.init.you);
    const el = document.createElement('div');
    el.className = 'end';
    el.innerHTML = `<div class="card glass race-end">
      <h2 class="${me && me.stats.place === 1 ? 'win' : ''}">${me ? ord(me.stats.place) + ' PUESTO' : 'FIN'}</h2>
      <p class="why">${esc(sum.track)} · ${esc(this.mode.name)}${this.reward ? ` · <b style="color:#ffd36b">+${this.reward} doblones</b> para el astillero` : ''}</p>
      <table class="score" style="position:static;transform:none;min-width:0;padding:0"><tr><th>#</th><th>Piloto</th><th>Tiempo</th><th>Mejor vuelta</th><th>Estilo</th><th>Embestidas</th></tr>
      ${rows.map((p) => `<tr class="${p.id === this.init.you ? 'me' : ''}"><td>${p.stats.place}</td><td><span class="dot" style="background:${PLAYER_COLORS[p.color]?.hex}"></span>${esc(p.name)}${p.bot ? ' <small>bot</small>' : ''}</td><td>${p.stats.time != null ? fmt(p.stats.time) : p.eliminated ? 'Eliminado' : 'No terminó'}</td><td>${p.stats.best ? fmt(p.stats.best) : '--'}</td><td>${(p.stats.style || 0).toLocaleString('es-ES')}</td><td>${p.stats.kills}</td></tr>`).join('')}</table>
      <div style="display:flex;gap:10px;margin-top:20px"><button class="btn primary" id="e-lobby">Volver a la sala</button></div></div>`;
    this.ui.appendChild(el);
    el.querySelector('#e-lobby').onclick = () => this.net.send({ t: 'backToLobby' });
  }

  dispose() {
    window.removeEventListener('keydown', this.h.down);
    window.removeEventListener('keyup', this.h.up);
    window.removeEventListener('mousedown', this.h.mdown);
    this.lock?.dispose();
    if (this.h.tstart) { removeEventListener('touchstart', this.h.tstart); removeEventListener('touchmove', this.h.tmove); removeEventListener('touchend', this.h.tend); removeEventListener('touchcancel', this.h.tend); }
    window.removeEventListener('blur', this.h.blur);
    this.engine?.stop();
    this.hud.remove(); this.tags.remove(); this.menu?.remove();
    this.view.dispose();
    this.stage.scene.remove(this.root);
    const s = this.stage;
    s.scene.fog.near = this.saved.near; s.scene.fog.far = this.saved.far;
    s.camera.far = this.saved.camFar; s.camera.near = 0.5; s.camera.fov = this.saved.fov; s.camera.up.set(0, 1, 0);
    s.camera.updateProjectionMatrix();
    s.clouds.position.y = this.saved.cloudsY;
    for (const g of s.puffs.children) g.scale.setScalar(1);
    const sky = s.sky.material.uniforms;
    sky.top.value.copy(this.saved.top); sky.low.value.copy(this.saved.low);
    s.sun.color.copy(this.saved.sunCol); s.sunOffset.copy(this.saved.sunOff); s.hemi.groundColor.copy(this.saved.hemiG); s.hemi.color.set('#d7e4ff');
    if (s.bloom && this.saved.bloom) [s.bloom.strength, s.bloom.threshold, s.bloom.radius] = this.saved.bloom;
    s.renderer.toneMappingExposure = this.saved.exposure;
    s.setLook(false); s.setGrade?.();
  }
}

function init_ok(o) { return o.snaps.length > 0; }

// interpolación de un rival entre dos instantáneas (con vuelta en s)
function interpolate(o, rt, t) {
  const S = o.snaps;
  if (!S.length) return;
  let a = S[0], b = S[S.length - 1];
  for (let i = 0; i < S.length - 1; i++) if (S[i].t <= rt && S[i + 1].t >= rt) { a = S[i]; b = S[i + 1]; break; }
  if (rt > b.t) a = b;
  const k = a === b ? 0 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t)));
  const A = a.st, B = b.st;
  let ex = 0;
  if (rt > b.t) ex = Math.min(0.2, rt - b.t); // extrapolar un poco si faltan datos
  o.st = {
    s: wrapS(t, A.s + dS(t, A.s, B.s) * k + B.vs * ex), l: A.l + (B.l - A.l) * k, h: A.h + (B.h - A.h) * k,
    yaw: A.yaw + angDiff(A.yaw, B.yaw) * k, vs: B.vs, vl: B.vl, boost: B.boost, fl: B.fl, air: !!(B.fl & 4), turbo: !!(B.fl & 2), falling: B.fl & 8 ? 1 : 0, vh: (B.h - A.h) * 10,
  };
}
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

// ---------------- estela de cinta ----------------
function makeTrail(color) {
  const pos = new Float32Array(TRAIL_N * 2 * 3), alpha = new Float32Array(TRAIL_N * 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('a', new THREE.BufferAttribute(alpha, 1));
  const idx = [];
  for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(color) } },
    vertexShader: 'attribute float a; varying float vA; void main(){ vA = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol * vA * 1.6, vA); }',
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  const pts = [];
  return {
    mesh,
    push(p, right, strength, time) {
      if (!pts.length || time - pts[0].t > 0.04) { pts.unshift({ p: p.clone(), r: right.clone(), s: strength, t: time }); if (pts.length > TRAIL_N) pts.pop(); }
      else { pts[0].p.copy(p); pts[0].r.copy(right); pts[0].s = strength; }
      for (let i = 0; i < TRAIL_N; i++) {
        const q = pts[Math.min(i, pts.length - 1)];
        const f = 1 - i / TRAIL_N;
        const w = 0.75 * f + 0.1;
        for (let sgn = 0; sgn < 2; sgn++) {
          const o = (i * 2 + sgn) * 3, d = sgn ? w : -w;
          pos[o] = q.p.x + q.r.x * d; pos[o + 1] = q.p.y + q.r.y * d; pos[o + 2] = q.p.z + q.r.z * d;
          alpha[i * 2 + sgn] = q.s * f * f * 0.7;
        }
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.a.needsUpdate = true;
    },
  };
}

// ---------------- partículas (un único sistema, mezcla aditiva) ----------------
class Particles {
  constructor(parent, max) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.life = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.maxLife = new Float32Array(max); this.grav = new Float32Array(max); this.baseSize = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: 'attribute float size; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * (300.0 / -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vC * a, a); }',
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    parent.add(this.points);
    this.c = new THREE.Color();
  }
  spawn(p, v, color, size, life, grav = 0) {
    let i = this.n < this.max ? this.n++ : Math.floor(Math.random() * this.max);
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    this.c.set(color); this.col[i * 3] = this.c.r; this.col[i * 3 + 1] = this.c.g; this.col[i * 3 + 2] = this.c.b;
    this.baseSize[i] = size; this.life[i] = life; this.maxLife[i] = life; this.grav[i] = grav;
  }
  burst(p, n, color, speed, life) {
    for (let k = 0; k < n; k++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
      this.spawn(p, v, color, 0.5 + Math.random() * 0.4, life * (0.6 + Math.random() * 0.6), 8);
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const f = Math.max(0, this.life[i] / this.maxLife[i]);
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.baseSize[i] * (0.4 + 0.6 * f) * (f > 0 ? 1 : 0);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.setDrawRange(0, this.n);
  }
}

// ---------------- motor y viento (sonido continuo) ----------------
function makeEngine() {
  const A = audioOut();
  if (!A) return null;
  const { ctx, out } = A;
  const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 60;
  const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 90;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
  const g1 = ctx.createGain(); g1.gain.value = 0.35;
  o1.connect(g1); o2.connect(g1); g1.connect(f); f.connect(g);
  // viento: ruido filtrado
  const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const ns = ctx.createBufferSource(); ns.buffer = buf; ns.loop = true;
  const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 800; nf.Q.value = 0.6;
  const ng = ctx.createGain(); ng.gain.value = 0;
  ns.connect(nf); nf.connect(ng); ng.connect(out);
  o1.start(); o2.start(); ns.start();
  return {
    set(sp, turbo, drift, vol, on) {
      const t = ctx.currentTime;
      const v = on && vol ? 1 : 0;
      g.gain.setTargetAtTime(v * (0.05 + sp * 0.07) * (turbo ? 1.5 : 1), t, 0.1);
      o1.frequency.setTargetAtTime(55 + sp * 120 + (turbo ? 40 : 0), t, 0.08);
      o2.frequency.setTargetAtTime(82 + sp * 170 + (turbo ? 60 : 0), t, 0.08);
      f.frequency.setTargetAtTime(400 + sp * 1400 + (turbo ? 900 : 0), t, 0.1);
      ng.gain.setTargetAtTime(v * (sp * 0.09 + (drift ? 0.06 : 0)), t, 0.15);
      nf.frequency.setTargetAtTime(600 + sp * 1600, t, 0.15);
    },
    stop() { try { o1.stop(); o2.stop(); ns.stop(); g.disconnect(); ng.disconnect(); } catch {} },
  };
}
