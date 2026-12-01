// =====================================================================
//  LA CORRIENTE - Astillero: personaliza, mejora y pinta tu velero
//  - Casco, tipo de vela, colores y estela (gratis)
//  - Mejoras con doblones que se ganan corriendo (3 niveles por pieza)
//  - Pintar la vela: 48×48 píxeles con la paleta de los barcos
//  Todo se guarda en este navegador (las mejoras viajan con tu barco y el
//  servidor las recorta al máximo permitido).
// =====================================================================
import * as THREE from 'three';
import { HULLS, SAILS, TRAILS, BOAT_COLORS, UPGRADES, UP_MAX, UP_COST } from '../../../shared/race/boat.js';
import { boatGeometry, boatMaterial, sailDecal, paintCanvas, PAINT_N } from './boatmodel.js';

const KEY = 'deriva.boat', CASH = 'deriva.doblones';
export function loadLook() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && Number.isInteger(v.hull)) return v;
  } catch {}
  return { hull: 2, sail: 0, c1: 1, c2: 7, tr: 0 };
}
function saveLook(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch {} }
export function doblones() { try { return Math.max(0, parseInt(localStorage.getItem(CASH) || '0', 10) || 0); } catch { return 0; } }
export function addDoblones(n) { try { localStorage.setItem(CASH, String(doblones() + Math.max(0, n | 0))); } catch {} }
function spend(n) { const c = doblones(); if (c < n) return false; try { localStorage.setItem(CASH, String(c - n)); } catch { return false; } return true; }

const STAT = (v, min, max) => Math.round(((v - min) / (max - min)) * 70 + 30);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class BoatEditor {
  // remote: { send } si hay sesión iniciada (doblones y mejoras viven en el servidor)
  constructor(box, onChange, remote = null) {
    this.box = box; this.onChange = onChange; this.remote = remote; this.yard = null;
    if (remote) remote.send({ t: 'shipyard' });
    this.look = loadLook();
    box.innerHTML = `<h3>Astillero</h3><div class="tag">Así te verán los demás en la Corriente.</div>
      <canvas class="garage-view" width="560" height="300"></canvas>
      <div class="g-cash"><b id="g-cash"></b> doblones <small>· se ganan corriendo (puesto, derrapes y objetos)</small></div>
      <div class="garage" id="g-opts"></div>`;
    this.canvas = box.querySelector('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(32, 560 / 300, 0.1, 100);
    this.cam.position.set(7.5, 4.2, 8.5); this.cam.lookAt(0, 1.4, 0);
    this.scene.add(new THREE.HemisphereLight('#d7e4ff', '#5b4a6e', 1.6));
    const sun = new THREE.DirectionalLight('#fff0d6', 2.4); sun.position.set(4, 8, 5); this.scene.add(sun);
    const pl = new THREE.Mesh(new THREE.CircleGeometry(4.2, 40), new THREE.MeshBasicMaterial({ color: '#1c6f86', transparent: true, opacity: 0.85 }));
    pl.rotation.x = -Math.PI / 2; pl.position.y = -0.05; this.scene.add(pl);
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.0, 4.25, 48), new THREE.MeshBasicMaterial({ color: '#9ffcf4' }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = -0.03; this.scene.add(ring);
    this.mesh = new THREE.Mesh(boatGeometry(this.look), boatMaterial());
    this.mesh.position.y = 0.45;
    this.scene.add(this.mesh);
    this.refreshDecal();
    this.renderOpts();
    this.t = 0;
    const loop = () => { if (this.dead) return; this.raf = requestAnimationFrame(loop); this.t += 0.016; this.mesh.rotation.y = this.t * 0.5; this.mesh.position.y = 0.45 + Math.sin(this.t * 2) * 0.08; this.renderer.render(this.scene, this.cam); };
    loop();
  }

  refreshDecal() {
    const old = this.mesh.getObjectByName('sailDecal'); if (old) { this.mesh.remove(old); old.material.map?.dispose(); old.material.dispose(); }
    const d = sailDecal(this.look); if (d) this.mesh.add(d);
  }
  apply(patch) {
    this.look = { ...this.look, ...patch };
    saveLook(this.look);
    this.mesh.geometry = boatGeometry(this.look);
    this.refreshDecal();
    this.renderOpts();
    this.onChange?.(this.look);
  }

  // respuesta del servidor: doblones y niveles reales
  setYard(data) {
    if (!data) return;
    this.yard = data;
    const patch = {}; for (const u of UPGRADES) patch[u.key] = data.up[u.key] | 0;
    this.look = { ...this.look, ...patch }; saveLook(this.look); this.renderOpts(); this.onChange?.(this.look);
  }

  renderOpts() {
    const L = this.look, cash = this.remote ? (this.yard?.doblones ?? 0) : doblones();
    this.box.querySelector('#g-cash').textContent = cash.toLocaleString('es-ES');
    const sw = (key, list, cur) => `<div class="sw-row">${list.map((c, i) => `<button class="sw${i === cur ? ' on' : ''}" data-k="${key}" data-v="${i}" style="background:${c}" aria-label="Color ${i + 1}"></button>`).join('')}</div>`;
    this.box.querySelector('#g-opts').innerHTML = `
      <div class="g-label">Casco</div>
      <div class="hulls">${HULLS.map((h, i) => `<button class="hull${i === L.hull ? ' on' : ''}" data-k="hull" data-v="${i}">
        <b>${h.name}</b><small>${h.desc}</small>
        <span class="bars"><i style="--w:${STAT(h.top, 68, 80)}%">Punta</i><i style="--w:${STAT(h.accel, 24, 35)}%">Aceleración</i><i style="--w:${STAT(h.turn, 1.85, 2.4)}%">Manejo</i></span></button>`).join('')}</div>
      <div class="g-label">Mejoras del astillero</div>${this.remote ? '' : '<p class="g-note">Como invitado, tus mejoras solo cuentan contra bots. <b>Inicia sesión</b> para que valgan también contra otras personas.</p>'}
      <div class="ups">${UPGRADES.map((u) => { const lv = L[u.key] | 0, cost = UP_COST[lv]; return `<div class="up">
        <span><b>${u.name}</b><small>${u.desc}</small></span><i class="pips">${[0, 1, 2].map((k) => `<u class="${k < lv ? 'on' : ''}"></u>`).join('')}</i>
        ${lv >= UP_MAX ? '<em>Al máximo</em>' : `<button class="btn small ${cash >= cost ? 'primary' : ''}" data-up="${u.key}" ${cash >= cost ? '' : 'disabled'}>${cost} ⛁</button>`}</div>`; }).join('')}</div>
      <div class="g-label">Vela</div>
      <div class="seg sails">${SAILS.map((s, i) => `<button data-k="sail" data-v="${i}" aria-pressed="${i === L.sail}">${s.name}</button>`).join('')}</div>
      <button class="btn small g-paint" data-paint="1">✎ Pintar la vela${L.pt ? ' (tiene dibujo)' : ''}</button>
      <div class="g-label">Color del casco</div>${sw('c1', BOAT_COLORS, L.c1)}
      <div class="g-label">Color de la vela</div>${sw('c2', BOAT_COLORS, L.c2)}
      <div class="g-label">Estela de éter</div>${sw('tr', TRAILS, L.tr)}`;
    this.box.querySelector('#g-opts').onclick = (e) => {
      const up = e.target.closest('[data-up]');
      if (up) { const u = up.dataset.up, lv = this.look[u] | 0; if (this.remote) { this.remote.send({ t: 'buyUp', k: u }); return; } if (lv < UP_MAX && spend(UP_COST[lv])) this.apply({ [u]: lv + 1 }); return; }
      if (e.target.closest('[data-paint]')) { this.openPainter(); return; }
      const b = e.target.closest('[data-k]'); if (!b) return;
      this.apply({ [b.dataset.k]: +b.dataset.v });
    };
  }

  // ---------- pintor de velas ----------
  openPainter() {
    const N = PAINT_N, px = new Uint8Array(N * N);
    if (this.look.pt) for (let i = 0; i < px.length; i++) px[i] = parseInt(this.look.pt[i], 16) || 0;
    let color = (this.look.c1 ?? 0) + 1, size = 2, tool = 'pincel', mirror = true, down = false;
    const undo = [];
    const bg = document.createElement('div'); bg.className = 'modal-bg painter-bg';
    bg.innerHTML = `<div class="painter plate"><h3>Pintar la vela</h3>
      <div class="p-body"><canvas class="p-canvas" width="${N * 8}" height="${N * 8}"></canvas>
        <div class="p-side">
          <div class="g-label">Color</div><div class="sw-row p-pal"><button class="sw era" data-c="0" title="Borrar">✕</button>${BOAT_COLORS.slice(0, 15).map((c, i) => `<button class="sw" data-c="${i + 1}" style="background:${c}"></button>`).join('')}</div>
          <div class="g-label">Herramienta</div><div class="seg p-tools"><button data-t="pincel">Pincel</button><button data-t="cubo">Cubo</button></div>
          <div class="g-label">Grosor</div><div class="seg p-size"><button data-s="1">1</button><button data-s="2">2</button><button data-s="4">4</button></div>
          <label class="opt"><input type="checkbox" class="p-mirror" checked> Simetría (espejo)</label>
          <div class="g-label">Emblemas</div><div class="p-emb"><button data-e="ancla">⚓</button><button data-e="estrella">★</button><button data-e="sol">☀</button><button data-e="ola">≋</button><button data-e="rayas">▤</button><button data-e="faro">♜</button></div>
          <div class="p-acts"><button class="btn small" data-a="undo">Deshacer</button><button class="btn small" data-a="clear">Borrar todo</button></div>
          <div class="p-acts"><button class="btn primary" data-a="save">Guardar</button><button class="btn ghost" data-a="cancel">Cancelar</button></div>
        </div></div></div>`;
    document.getElementById('ui').appendChild(bg);
    const cv = bg.querySelector('canvas'), ctx = cv.getContext('2d');
    const draw = () => {
      ctx.fillStyle = '#e8e2cf'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = 'rgba(0,0,0,0.05)'; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x + y) % 2) ctx.fillRect(x * 8, y * 8, 8, 8);
      ctx.drawImage(paintCanvas(hex(), 8), 0, 0);
    };
    const hex = () => Array.from(px, (v) => v.toString(16)).join('');
    const sel = () => {
      bg.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('on', +b.dataset.c === color));
      bg.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === tool));
      bg.querySelectorAll('[data-s]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.s === size));
    };
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) px[y * N + x] = c; };
    const stamp = (x, y) => {
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) { put(x + dx, y + dy, color); if (mirror) put(N - 1 - x - dx, y + dy, color); }
    };
    const fill = (x, y) => {
      const from = px[y * N + x]; if (from === color) return;
      const st = [[x, y]];
      while (st.length) { const [a, b] = st.pop(); if (a < 0 || b < 0 || a >= N || b >= N || px[b * N + a] !== from) continue; px[b * N + a] = color; st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
    };
    const at = (e) => { const r = cv.getBoundingClientRect(); return [Math.floor(((e.clientX - r.left) / r.width) * N), Math.floor(((e.clientY - r.top) / r.height) * N)]; };
    cv.onpointerdown = (e) => { undo.push(px.slice()); if (undo.length > 30) undo.shift(); const [x, y] = at(e); if (tool === 'cubo') fill(x, y); else { down = true; stamp(x, y); cv.setPointerCapture(e.pointerId); } draw(); };
    cv.onpointermove = (e) => { if (!down) return; const [x, y] = at(e); stamp(x, y); draw(); };
    cv.onpointerup = cv.onpointercancel = () => { down = false; };
    // emblemas: dibujos sencillos en el centro de la vela
    const emblem = (k) => {
      undo.push(px.slice());
      const c = color, C = N / 2;
      const disc = (cx, cy, r) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(x, y, c); };
      const line = (x0, y0, x1, y1, w = 2) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 || 1; for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) put(x + a, y + b, c); } };
      if (k === 'ancla') { line(C, 10, C, 36, 3); line(C - 8, 16, C + 8, 16, 2); disc(C, 9, 3); for (let a = 0; a <= 20; a++) { const t = Math.PI * (a / 20); put(Math.round(C + Math.cos(t) * 12), Math.round(30 + Math.sin(t) * 7), c); put(Math.round(C + Math.cos(t) * 12), Math.round(31 + Math.sin(t) * 7), c); } }
      if (k === 'estrella') for (let i = 0; i < 5; i++) { const a1 = -Math.PI / 2 + i * 2 * Math.PI / 5, a2 = a1 + 4 * Math.PI / 5; line(Math.round(C + Math.cos(a1) * 14), Math.round(C + Math.sin(a1) * 14), Math.round(C + Math.cos(a2) * 14), Math.round(C + Math.sin(a2) * 14), 2); }
      if (k === 'sol') { disc(C, C, 7); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; line(Math.round(C + Math.cos(a) * 10), Math.round(C + Math.sin(a) * 10), Math.round(C + Math.cos(a) * 16), Math.round(C + Math.sin(a) * 16), 2); } }
      if (k === 'ola') for (let r = 0; r < 3; r++) for (let x = 2; x < N - 2; x++) put(x, Math.round(14 + r * 10 + Math.sin(x / 4) * 3), c), put(x, Math.round(15 + r * 10 + Math.sin(x / 4) * 3), c);
      if (k === 'rayas') for (let y = 0; y < N; y++) if (Math.floor(y / 6) % 2) for (let x = 0; x < N; x++) put(x, y, c);
      if (k === 'faro') { for (let y = 14; y < 40; y++) { const w = Math.round(4 + (y - 14) * 0.2); for (let x = C - w; x <= C + w; x++) put(x, y, c); } disc(C, 10, 4); line(C - 14, 10, C - 6, 10, 1); line(C + 6, 10, C + 14, 10, 1); }
      draw();
    };
    bg.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.c != null) color = +b.dataset.c;
      if (b.dataset.t) tool = b.dataset.t;
      if (b.dataset.s) size = +b.dataset.s;
      if (b.dataset.e) emblem(b.dataset.e);
      if (b.dataset.a === 'undo' && undo.length) { px.set(undo.pop()); draw(); }
      if (b.dataset.a === 'clear') { undo.push(px.slice()); px.fill(0); draw(); }
      if (b.dataset.a === 'save') { const h = hex(); bg.remove(); this.apply({ pt: /[1-9a-f]/.test(h) ? h : undefined }); return; }
      if (b.dataset.a === 'cancel') { bg.remove(); return; }
      sel();
    };
    bg.querySelector('.p-mirror').onchange = (e) => { mirror = e.target.checked; };
    sel(); draw();
  }

  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.renderer.dispose(); }
}
