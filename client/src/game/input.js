// =====================================================================
//  Entrada: cámara RTS, selección, órdenes, colocación
// =====================================================================
import * as THREE from 'three';
import { buildingDef, buildingName, bridgeCost, fmtCost, T, ABILITIES } from '../../../shared/defs.js';
import { checkBridge, distPointSeg, wallLine } from '../../../shared/geom.js';
import { simplifyPath, SHAPE_MAX_POINTS } from '../../../shared/formations.js';
import { buildingGeo } from './models.js';
import { AIR_Y } from './view.js';
import { settings } from './scene.js';
import { sfx } from './audio.js';

export class RTSCamera {
  constructor(cam, S) {
    this.cam = cam; this.S = S;
    this.target = new THREE.Vector3(S / 2, 0, S / 2);
    this.goal = this.target.clone();
    this.dist = 34; this.distGoal = 34;
    this.min = 14; this.max = 100;
  }
  jump(x, z) { this.goal.set(x, 0, z); this.target.set(x, 0, z); }
  moveTo(x, z) { this.goal.set(x, 0, z); }
  pan(dx, dz) { this.goal.x += dx; this.goal.z += dz; }
  zoom(f) { this.distGoal = Math.max(this.min, Math.min(this.max, this.distGoal * f)); }
  update(dt) {
    const S = this.S;
    this.goal.x = Math.max(-10, Math.min(S + 10, this.goal.x));
    this.goal.z = Math.max(-10, Math.min(S + 10, this.goal.z));
    const k = 1 - Math.pow(0.0001, dt);
    this.target.lerp(this.goal, k);
    this.dist += (this.distGoal - this.dist) * k;
    const t = (this.dist - this.min) / (this.max - this.min);
    const pitch = 0.74 + t * 0.36;
    this.cam.position.set(this.target.x, Math.sin(pitch) * this.dist, this.target.z + Math.cos(pitch) * this.dist);
    this.cam.lookAt(this.target);
  }
}

export class Input {
  constructor(app) {
    this.app = app;
    const { stage, world } = app;
    this.stage = stage; this.world = world; this.canvas = stage.canvas;
    this.camera = new RTSCamera(stage.camera, world.S);
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2, inside: false };
    this.selected = new Set();
    this.lastGroupTap = { k: 0, t: 0 };
    this.mode = null;
    this.drag = null;
    this.hover = 0;
    this.keys = new Set();
    this.lastClick = { t: 0, id: 0 };

    // caja de selección
    this.box = document.createElement('div');
    Object.assign(this.box.style, { position: 'fixed', border: '1px solid #7be38f', background: 'rgba(123,227,143,0.12)', pointerEvents: 'none', display: 'none', zIndex: 5 });
    document.body.appendChild(this.box);

    // fantasma de colocación
    this.ghostMat = new THREE.MeshBasicMaterial({ color: '#7be38f', transparent: true, opacity: 0.45, depthWrite: false });
    this.ghost = new THREE.Mesh(new THREE.BufferGeometry(), this.ghostMat);
    this.ghost.visible = false;
    const fp = new THREE.PlaneGeometry(1, 1); fp.rotateX(-Math.PI / 2);
    this.ghostFoot = new THREE.Mesh(fp, new THREE.MeshBasicMaterial({ color: '#7be38f', transparent: true, opacity: 0.3, depthWrite: false }));
    this.ghostFoot.visible = false;
    this.bridgeLine = new THREE.Mesh(new THREE.BoxGeometry(1, 0.15, 1.8), new THREE.MeshBasicMaterial({ color: '#7be38f', transparent: true, opacity: 0.5, depthWrite: false }));
    this.bridgeLine.visible = false;
    this.wallGhost = new THREE.InstancedMesh(new THREE.BoxGeometry(0.96, 1.2, 0.96), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.5, depthWrite: false }), 40);
    this.wallGhost.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(40 * 3).fill(1), 3);
    this.wallGhost.visible = false;
    this.wallGhost.frustumCulled = false;
    // trazo de la formación dibujada a mano (clic derecho y arrastrar)
    this.shapeBuf = new Float32Array(SHAPE_MAX_POINTS * 4 * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.shapeBuf, 3));
    this.lineGhost = new THREE.Line(sg, new THREE.LineBasicMaterial({ color: '#7be38f', transparent: true, opacity: 0.9, depthWrite: false }));
    this.lineGhost.frustumCulled = false;
    this.lineGhost.renderOrder = 5;
    this.lineGhost.visible = false;
    app.root.add(this.lineGhost);
    app.root.add(this.ghost, this.ghostFoot, this.bridgeLine, this.wallGhost);

    this.h = {
      down: (e) => this.onDown(e), up: (e) => this.onUp(e), move: (e) => this.onMove(e),
      wheel: (e) => this.onWheel(e), key: (e) => this.onKey(e), keyup: (e) => this.keys.delete(e.key.toLowerCase()),
      ctx: (e) => e.preventDefault(), leave: () => (this.mouse.inside = false), blur: () => this.keys.clear(),
    };
    this.canvas.addEventListener('pointerdown', this.h.down);
    window.addEventListener('pointerup', this.h.up);
    window.addEventListener('pointermove', this.h.move);
    this.canvas.addEventListener('wheel', this.h.wheel, { passive: false });
    window.addEventListener('keydown', this.h.key);
    window.addEventListener('keyup', this.h.keyup);
    this.canvas.addEventListener('contextmenu', this.h.ctx);
    document.addEventListener('mouseleave', this.h.leave);
    window.addEventListener('blur', this.h.blur);
  }

  dispose() {
    this.canvas.removeEventListener('pointerdown', this.h.down);
    window.removeEventListener('pointerup', this.h.up);
    window.removeEventListener('pointermove', this.h.move);
    this.canvas.removeEventListener('wheel', this.h.wheel);
    window.removeEventListener('keydown', this.h.key);
    window.removeEventListener('keyup', this.h.keyup);
    this.canvas.removeEventListener('contextmenu', this.h.ctx);
    document.removeEventListener('mouseleave', this.h.leave);
    window.removeEventListener('blur', this.h.blur);
    this.box.remove();
  }

  // ---------------- utilidades ----------------
  ground(sx, sy, y = 0) {
    const v = new THREE.Vector2((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1);
    this.ray.setFromCamera(v, this.stage.camera);
    this.plane.constant = -y;
    const p = new THREE.Vector3();
    return this.ray.ray.intersectPlane(this.plane, p) ? p : null;
  }
  screen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.stage.camera);
    return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, v.z];
  }
  pxPerUnit(x, y, z) {
    const d = this.stage.camera.position.distanceTo(new THREE.Vector3(x, y, z));
    return innerHeight / (2 * d * Math.tan((this.stage.camera.fov * Math.PI) / 360));
  }

  pick(sx, sy) {
    const W = this.world;
    const g = this.ground(sx, sy);
    let best = null, bs = Infinity;
    for (const e of W.ents.values()) {
      let s = Infinity;
      if (e.kind === 'u') {
        const y = e.air ? AIR_Y + 0.3 : 0.7;
        const [px, py] = this.screen(e.rx, y, e.rz);
        const r = Math.max(16, e.radius * 2.0 * this.pxPerUnit(e.rx, y, e.rz));
        const d = Math.hypot(px - sx, py - sy);
        if (d < r) s = d / r;
      } else if (g && (e.kind === 'b')) {
        const h = e.size / 2 + 0.2;
        if (Math.abs(g.x - e.rx) < h && Math.abs(g.z - e.rz) < h) s = 1.5;
        else {
          const [px, py] = this.screen(e.rx, e.size * 0.45, e.rz);
          const r = e.size * 0.5 * this.pxPerUnit(e.rx, 0, e.rz);
          const d = Math.hypot(px - sx, py - sy);
          if (d < r) s = 1.6 + d / r;
        }
      } else if (g && e.kind === 'r') {
        if (Math.hypot(g.x - e.rx, g.z - e.rz) < e.size * 0.6 + 0.45) s = 2.5;
      } else if (g && e.kind === 'f') {
        if (Math.hypot(g.x - e.x, g.z - e.z) < 2) s = 2.6;
      } else if (g && e.kind === 'br') {
        if (distPointSeg(g.x, g.z, e.x1, e.z1, e.x2, e.z2) < 1.1) s = 3;
      }
      if (s < bs) { bs = s; best = e; }
    }
    return best;
  }

  myUnits() { const out = []; for (const id of this.selected) { const e = this.world.ents.get(id); if (e && e.kind === 'u' && e.owner === this.world.me) out.push(e); } return out; }
  myBuildings() { const out = []; for (const id of this.selected) { const e = this.world.ents.get(id); if (e && e.kind === 'b' && e.owner === this.world.me) out.push(e); } return out; }

  select(ids, add = false) {
    if (!add) this.selected.clear();
    for (const id of ids) { if (this.selected.size >= 144) break; this.selected.add(id); }
    this.app.onSelection();
  }

  cleanSelection() {
    let ch = false;
    for (const id of this.selected) if (!this.world.ents.has(id)) { this.selected.delete(id); ch = true; }
    if (ch) this.app.onSelection();
  }

  setMode(m) {
    this.mode = m;
    this.canvas.style.cursor = m ? (m.type === 'place' || m.type === 'bridge' || m.type === 'walls' ? 'cell' : 'crosshair') : 'default';
    this.ghost.visible = this.ghostFoot.visible = this.bridgeLine.visible = false;
    if (this.wallGhost) this.wallGhost.visible = false;
    if (m?.type === 'place') {
      this.ghost.geometry = buildingGeo(this.world.faction, m.b);
      const def = buildingDef(this.world.faction, m.b);
      this.ghostFoot.scale.set(def.size, 1, def.size);
    }
    this.app.hud?.refreshCard();
  }

  // ---------------- ratón ----------------
  onDown(e) {
    if (this.app.blocked()) return;
    this.mouse.x = e.clientX; this.mouse.y = e.clientY;
    if (e.button === 1) { this.drag = { type: 'pan', x: e.clientX, y: e.clientY, t: this.camera.goal.clone() }; e.preventDefault(); return; }
    if (e.button === 2) {
      if (this.mode) { this.setMode(null); return; }
      if (this.myUnits().length) { this.drag = { type: 'rline', x: e.clientX, y: e.clientY, shift: e.shiftKey }; return; }
      this.smartCommand(e.clientX, e.clientY, e.shiftKey);
      return;
    }
    if (e.button === 0) {
      if (e.altKey) { const g = this.ground(e.clientX, e.clientY); if (g) this.send({ k: 'ping', x: g.x, z: g.z }); return; }
      if (this.mode) { this.modeClick(e.clientX, e.clientY, e.shiftKey); return; }
      this.drag = { type: 'box', x: e.clientX, y: e.clientY, shift: e.shiftKey, ctrl: e.ctrlKey };
    }
  }

  onMove(e) {
    this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = true;
    if (!this.drag) return;
    if (this.drag.type === 'pan') {
      const k = this.camera.dist / innerHeight * 1.6;
      this.camera.goal.set(this.drag.t.x - (e.clientX - this.drag.x) * k, 0, this.drag.t.z - (e.clientY - this.drag.y) * k);
    } else if (this.drag.type === 'rline') {
      // formación a mano alzada: se va guardando el trazo sobre el suelo
      const d = Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y);
      if (d > 18 || this.drag.pts) {
        const g = this.ground(e.clientX, e.clientY);
        if (!g) return;
        if (!this.drag.pts) { const a = this.ground(this.drag.x, this.drag.y); this.drag.pts = a ? [[a.x, a.z]] : []; }
        const pts = this.drag.pts, last = pts[pts.length - 1];
        if (!last || Math.hypot(g.x - last[0], g.z - last[1]) > 0.35) pts.push([g.x, g.z]);
        const simp = simplifyPath(pts, 0.5, SHAPE_MAX_POINTS * 4);
        for (let i = 0; i < simp.length; i++) { this.shapeBuf[i * 3] = simp[i][0]; this.shapeBuf[i * 3 + 1] = 0.18; this.shapeBuf[i * 3 + 2] = simp[i][1]; }
        const geo = this.lineGhost.geometry;
        geo.attributes.position.needsUpdate = true;
        geo.setDrawRange(0, simp.length);
        this.lineGhost.visible = simp.length > 1;
      }
    } else if (this.drag.type === 'box') {
      const x0 = Math.min(this.drag.x, e.clientX), y0 = Math.min(this.drag.y, e.clientY);
      const w = Math.abs(e.clientX - this.drag.x), h = Math.abs(e.clientY - this.drag.y);
      if (w > 5 || h > 5) Object.assign(this.box.style, { display: 'block', left: x0 + 'px', top: y0 + 'px', width: w + 'px', height: h + 'px' });
    }
  }

  onUp(e) {
    const d = this.drag;
    this.drag = null;
    this.box.style.display = 'none';
    if (d && d.type === 'rline' && e.button === 2) {
      this.lineGhost.visible = false;
      if (d.pts && d.pts.length > 1) {
        const pts = simplifyPath(d.pts, 0.6, SHAPE_MAX_POINTS);
        const ids = this.myUnits().map((u) => u.id);
        const f = this.app.army.formPayload(ids);
        this.send({ k: 'shape', ids, pts, q: d.shift, fs: f.fs || 1 });
        const m = pts[Math.floor(pts.length / 2)];
        this.app.view.showMarker(m[0], m[1], '#7be38f');
        sfx('move');
      } else this.smartCommand(e.clientX, e.clientY, d.shift);
      return;
    }
    if (!d || d.type !== 'box' || e.button !== 0) return;
    const W = this.world;
    const w = Math.abs(e.clientX - d.x), h = Math.abs(e.clientY - d.y);
    if (w < 6 && h < 6) {
      const t = this.pick(e.clientX, e.clientY);
      const now = performance.now();
      if (!t) { if (!d.shift) this.select([]); return; }
      if (t.kind === 'u' && t.owner === W.me && (d.ctrl || (now - this.lastClick.t < 350 && this.lastClick.id === t.id))) {
        // seleccionar todas las del mismo tipo en pantalla
        const ids = [];
        for (const u of W.ents.values()) {
          if (u.kind !== 'u' || u.owner !== W.me || u.type !== t.type) continue;
          const [px, py, pz] = this.screen(u.rx, 0.5, u.rz);
          if (pz < 1 && px >= 0 && py >= 0 && px <= innerWidth && py <= innerHeight) ids.push(u.id);
        }
        this.select(ids, d.shift);
      } else if (d.shift && this.selected.has(t.id)) {
        this.selected.delete(t.id); this.app.onSelection();
      } else if (t.kind === 'b' && t.owner === W.me && (now - this.lastClick.t < 350 && this.lastClick.id === t.id)) {
        const ids = [];
        for (const b of W.ents.values()) if (b.kind === 'b' && b.owner === W.me && b.type === t.type) ids.push(b.id);
        this.select(ids);
      } else {
        const own = t.owner === W.me;
        const curOwn = [...this.selected].some((id) => W.ents.get(id)?.owner === W.me);
        this.select([t.id], d.shift && own && curOwn);
      }
      this.lastClick = { t: now, id: t.id };
      sfx('select');
      return;
    }
    const x0 = Math.min(d.x, e.clientX), x1 = Math.max(d.x, e.clientX), y0 = Math.min(d.y, e.clientY), y1 = Math.max(d.y, e.clientY);
    const ids = [], bids = [];
    for (const u of W.ents.values()) {
      if (u.owner !== W.me) continue;
      if (u.kind === 'u') {
        const [px, py, pz] = this.screen(u.rx, u.air ? AIR_Y : 0.4, u.rz);
        if (pz < 1 && px >= x0 && px <= x1 && py >= y0 && py <= y1) ids.push(u.id);
      } else if (u.kind === 'b') {
        const [px, py] = this.screen(u.rx, 0.5, u.rz);
        if (px >= x0 && px <= x1 && py >= y0 && py <= y1) bids.push(u.id);
      }
    }
    // si hay tropas, ignorar obreros si también hay militares? no: seleccionar todo
    if (ids.length) { this.select(ids, d.shift); sfx('select'); }
    else if (bids.length) { this.select(bids, d.shift); sfx('select'); }
    else if (!d.shift) this.select([]);
  }

  onWheel(e) {
    e.preventDefault();
    if (this.app.blocked()) return;
    this.camera.zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12);
  }

  // ---------------- órdenes ----------------
  send(c) { this.app.cmd(c); }

  smartCommand(sx, sy, q) {
    const W = this.world;
    const units = this.myUnits(), blds = this.myBuildings();
    const t = this.pick(sx, sy);
    const g = this.ground(sx, sy);
    if (units.length) {
      const ids = units.map((u) => u.id);
      const workers = units.filter((u) => u.def.worker).map((u) => u.id);
      const others = units.filter((u) => !u.def.worker).map((u) => u.id);
      if (t && (t.kind === 'u' || t.kind === 'b') && W.isEnemy(t) && !t.ghost) {
        this.send({ k: 'attack', ids, target: t.id, q });
        this.app.view.showMarker(t.rx, t.rz, '#ff6b5e'); sfx('attack');
        return;
      }
      if (t && t.kind === 'r' && workers.length) {
        this.send({ k: 'gather', ids: workers, target: t.id, q });
        if (others.length && g) this.send({ k: 'move', ids: others, x: g.x, z: g.z, q });
        this.app.view.showMarker(t.rx, t.rz, '#6ff0e6'); sfx('move');
        this.app.guideFlag('gather');
        return;
      }
      if (t && (t.kind === 'b' || t.kind === 'br') && W.isAlly(t) && workers.length && (t.prog < 100 || t.hp < t.maxHp)) {
        this.send({ k: 'assist', ids: workers, target: t.id, q });
        if (others.length && g) this.send({ k: 'move', ids: others, x: g.x, z: g.z, q });
        this.app.view.showMarker(t.rx, t.rz, '#d8b46a'); sfx('move');
        return;
      }
      if (t && t.kind === 'b' && t.owner === W.me && t.def.dropoff && workers.length) {
        const carrying = units.filter((u) => u.def.worker && u.carry).map((u) => u.id);
        if (carrying.length) { this.send({ k: 'return', ids: carrying, q }); sfx('move'); return; }
      }
      if (!g) return;
      const y = units.every((u) => u.air) ? AIR_Y : 0;
      const gp = y ? this.ground(sx, sy, y) || g : g;
      this.send({ k: 'move', ids, x: gp.x, z: gp.z, q, ...this.app.army.formPayload(ids) });
      this.app.view.showMarker(gp.x, gp.z, '#7be38f'); sfx('move');
      return;
    }
    if (blds.length && g) {
      this.send({ k: 'rally', bids: blds.map((b) => b.id), x: g.x, z: g.z, target: t && t.kind === 'r' ? t.id : 0 });
      this.app.view.showMarker(g.x, g.z, '#d8b46a'); sfx('click');
    }
  }

  modeClick(sx, sy, shift) {
    const m = this.mode, W = this.world;
    const g = this.ground(sx, sy);
    const units = this.myUnits();
    if (m.type === 'ability') {
      const owners = units.filter((u) => u.def.abilities?.includes(m.a));
      if (!owners.length) { this.setMode(null); return; }
      if (m.target === 'unit') {
        const t = this.pick(sx, sy);
        if (!t || (t.kind !== 'u' && t.kind !== 'b') || !W.isEnemy(t)) { this.app.toast('Elige un enemigo como objetivo'); return; }
        this.send({ k: 'ability', ids: owners.map((u) => u.id), a: m.a, target: t.id, q: shift });
        this.app.view.showMarker(t.rx, t.rz, '#ffd36b');
      } else if (g) {
        this.send({ k: 'ability', ids: owners.map((u) => u.id), a: m.a, x: g.x, z: g.z, q: shift });
        this.app.view.showMarker(g.x, g.z, '#ffd36b');
      }
      sfx('ability');
      this.setMode(null);
      return;
    }
    if (m.type === 'walls') {
      if (!g) return;
      const tx = Math.floor(g.x), tz = Math.floor(g.z);
      if (!m.start) { m.start = [tx, tz]; sfx('click'); return; }
      const ws = units.filter((u) => u.def.worker).map((u) => u.id);
      const chk = this.wallCheck(m.start[0], m.start[1], tx, tz, m.b);
      if (!chk.ok) { this.app.toast(chk.reason); sfx('err'); return; }
      this.send({ k: 'walls', b: m.b || 'wall', ids: ws, x1: m.start[0], z1: m.start[1], x2: tx, z2: tz, q: shift });
      if (m.b === 'road') this.app.terrain.clearDecor(Math.min(m.start[0], tx), Math.min(m.start[1], tz), Math.abs(tx - m.start[0]) + 1, Math.abs(tz - m.start[1]) + 1);
      sfx('place');
      if (shift) m.start = [tx, tz]; else this.setMode(null);
      return;
    }
    if (m.type === 'ping') {
      if (!g) return;
      this.send({ k: 'ping', x: g.x, z: g.z });
      this.setMode(null);
      return;
    }
    if (m.type === 'patrol') {
      if (!g) return;
      this.send({ k: 'patrol', ids: units.map((u) => u.id), x: g.x, z: g.z, q: shift });
      this.app.view.showMarker(g.x, g.z, '#d8b46a');
      sfx('move');
      this.setMode(null);
      return;
    }
    if (m.type === 'amove' || m.type === 'move') {
      const t = this.pick(sx, sy);
      const ids = units.map((u) => u.id);
      if (!ids.length) { this.setMode(null); return; }
      if (m.type === 'amove' && t && (t.kind === 'u' || t.kind === 'b' || t.kind === 'br') && !W.isAlly(t)) {
        this.send({ k: 'attack', ids, target: t.id, q: shift });
        this.app.view.showMarker(t.rx, t.rz, '#ff6b5e');
      } else if (m.type === 'amove' && t && t.kind === 'br') {
        this.send({ k: 'attack', ids, target: t.id, q: shift });
        this.app.view.showMarker(t.x, t.z, '#ff6b5e');
      } else if (g) {
        this.send({ k: 'move', ids, x: g.x, z: g.z, q: shift, am: m.type === 'amove', ...this.app.army.formPayload(ids) });
        this.app.view.showMarker(g.x, g.z, m.type === 'amove' ? '#ff6b5e' : '#7be38f');
      }
      sfx(m.type === 'amove' ? 'attack' : 'move');
      if (!shift) this.setMode(null);
    } else if (m.type === 'place') {
      if (!g) return;
      const def = buildingDef(W.faction, m.b);
      const tx = Math.round(g.x - def.size / 2), tz = Math.round(g.z - def.size / 2);
      const why = W.placeCheck(m.b, tx, tz);
      if (why) { this.app.toast(why); sfx('err'); return; }
      const ws = units.filter((u) => u.def.worker).map((u) => u.id);
      this.send({ k: 'build', ids: ws, b: m.b, x: tx, z: tz, q: shift });
      this.app.terrain.clearDecor(tx, tz, def.size, def.size);
      sfx('place');
      if (!shift) this.setMode(null);
    } else if (m.type === 'bridge') {
      if (!g) return;
      const tx = Math.floor(g.x), tz = Math.floor(g.z);
      if (!m.start) {
        if (W.base[tz * W.S + tx] !== T.LAND) { this.app.toast('Empieza el puente en el borde de una isla (tierra firme)'); sfx('err'); return; }
        m.start = [tx, tz];
        sfx('click');
        return;
      }
      const chk = this.bridgeCheck(m.start[0], m.start[1], tx, tz);
      if (!chk.ok) { this.app.toast(chk.reason); sfx('err'); return; }
      const ws = units.filter((u) => u.def.worker).map((u) => u.id);
      this.send({ k: 'bridge', ids: ws, x1: m.start[0] + 0.5, z1: m.start[1] + 0.5, x2: tx + 0.5, z2: tz + 0.5, q: shift });
      sfx('place');
      this.setMode(null);
    } else if (m.type === 'rally') {
      if (!g) return;
      const t = this.pick(sx, sy);
      this.send({ k: 'rally', bids: this.myBuildings().map((b) => b.id), x: g.x, z: g.z, target: t && t.kind === 'r' ? t.id : 0 });
      this.app.view.showMarker(g.x, g.z, '#d8b46a');
      this.setMode(null);
    }
  }

  wallCheck(x1, z1, x2, z2, type = 'wall') {
    const W = this.world;
    const tiles = wallLine(x1, z1, x2, z2).slice(0, 40);
    const def = buildingDef(W.faction, type);
    const ok = tiles.map(([x, z]) => {
      const why = W.placeCheck(type, x, z);
      return !why || why.startsWith('No tienes');
    });
    const n = ok.filter(Boolean).length;
    const cost = { e: def.cost.e * n, m: def.cost.m * n };
    let reason = null;
    if (!n) reason = 'Ningún tramo se puede construir ahí';
    else if (W.res.m < cost.m) reason = `Necesitas ${cost.m} de Mineral (tienes ${W.res.m})`;
    return { ok: !reason, reason, tiles, valid: ok, n, cost };
  }

  bridgeCheck(x1, z1, x2, z2) {
    const W = this.world;
    const bt = new Set();
    for (const e of W.ents.values()) if (e.kind === 'br') for (const j of e.tiles) bt.add(j);
    const chk = checkBridge(W.map, W.base, x1 + 0.5, z1 + 0.5, x2 + 0.5, z2 + 0.5, (j) => bt.has(j));
    if (chk.ok) {
      const c = bridgeCost(W.faction, chk.span);
      chk.cost = c;
      if (W.res.m < c.m) { chk.ok = false; chk.reason = 'Necesitas ' + c.m + ' de Mineral'; }
    }
    return chk;
  }

  // ---------------- teclado ----------------
  onKey(e) {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const k = e.key.toLowerCase();
    if (this.app.onGlobalKey(e, k)) { e.preventDefault(); return; }
    if (this.app.blocked()) return;
    this.keys.add(k);
    if (k === 'escape') {
      if (this.mode) this.setMode(null);
      else if (this.app.hud.sub) this.app.hud.back();
      else this.select([]);
      e.preventDefault();
      return;
    }
    // escuadrones (grupos con nombre y formación; panel en F3)
    const digit = /^Digit[1-9]$/.test(e.code) ? e.code.slice(5) : /^[1-9]$/.test(k) ? k : null;
    if (digit) {
      const army = this.app.army;
      if (e.ctrlKey || e.metaKey) {
        const s = army.assign(digit, [...this.selected], e.shiftKey);
        this.app.toast((e.shiftKey ? 'Añadidas al ' : '') + s.name + ' (' + s.ids.length + ')', true);
      } else if (e.shiftKey && army.squad(digit)) {
        army.assign(digit, [...this.selected], true);
      } else if (army.aliveIds(digit).length) {
        this.select(army.aliveIds(digit));
        const now = performance.now();
        if (this.lastGroupTap.k === digit && now - this.lastGroupTap.t < 400) this.centerOnSelection();
        this.lastGroupTap = { k: digit, t: now };
      }
      e.preventDefault();
      return;
    }
    if (k === 'f3') { this.app.army.toggle(); e.preventDefault(); return; }
    if (this.app.hud.onKey(k, e)) { e.preventDefault(); return; }
    if (k === ' ') { this.app.jumpToAlert(); e.preventDefault(); return; }
    if (k === 'i') { this.app.selectIdleWorker(); e.preventDefault(); return; }
    if (k === 'g') { this.setMode({ type: 'ping' }); e.preventDefault(); return; }
    if (k === 'f2') { this.selectArmy(); e.preventDefault(); return; }
    if (k === 'c' && !e.ctrlKey) { this.centerOnSelection(); }
  }

  selectArmy() {
    const ids = [];
    for (const e of this.world.ents.values()) if (e.kind === 'u' && e.owner === this.world.me && !e.def.worker) ids.push(e.id);
    this.select(ids);
    if (ids.length) sfx('select');
  }

  centerOnSelection() {
    let x = 0, z = 0, n = 0;
    for (const id of this.selected) { const e = this.world.ents.get(id); if (e) { x += e.rx; z += e.rz; n++; } }
    if (n) this.camera.moveTo(x / n, z / n);
  }

  update(dt) {
    // desplazamiento de cámara
    const sp = this.camera.dist * 1.1 * dt;
    let dx = 0, dz = 0;
    if (this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('arrowright')) dx += 1;
    if (this.keys.has('arrowup')) dz -= 1;
    if (this.keys.has('arrowdown')) dz += 1;
    if (settings.edgeScroll && this.mouse.inside && !this.drag && document.hasFocus() && !this.app.blocked()) {
      const m = 4;
      if (this.mouse.x <= m) dx -= 1; else if (this.mouse.x >= innerWidth - m) dx += 1;
      if (this.mouse.y <= m) dz -= 1; else if (this.mouse.y >= innerHeight - m) dz += 1;
    }
    if (dx || dz) this.camera.pan(dx * sp, dz * sp);
    this.camera.update(dt);

    // hover
    this.hoverAcc = (this.hoverAcc || 0) + dt;
    if (this.hoverAcc > 0.06 && !this.drag) {
      this.hoverAcc = 0;
      const el = document.elementFromPoint(this.mouse.x, this.mouse.y);
      const t = el === this.canvas ? this.pick(this.mouse.x, this.mouse.y) : null;
      this.hover = t ? t.id : 0;
      if (!this.mode) {
        const W = this.world;
        const enemy = t && (t.kind === 'u' || t.kind === 'b') && W.isEnemy(t);
        const units = this.selected.size ? this.myUnits() : [];
        this.canvas.style.cursor = enemy && units.length ? 'crosshair' : t ? 'pointer' : 'default';
      }
    }

    // fantasmas
    const m = this.mode;
    if (m && (m.type === 'place' || m.type === 'bridge')) {
      const g = this.ground(this.mouse.x, this.mouse.y);
      if (!g) return;
      const W = this.world;
      if (m.type === 'place') {
        const def = buildingDef(W.faction, m.b);
        const tx = Math.round(g.x - def.size / 2), tz = Math.round(g.z - def.size / 2);
        const why = W.placeCheck(m.b, tx, tz);
        const col = why ? '#ff6b5e' : '#7be38f';
        this.ghostMat.color.set(col); this.ghostFoot.material.color.set(col);
        this.ghost.position.set(tx + def.size / 2, 0.02, tz + def.size / 2);
        this.ghostFoot.position.set(tx + def.size / 2, 0.06, tz + def.size / 2);
        this.ghost.visible = this.ghostFoot.visible = true;
        this.app.hud.cursorTip(why || 'Clic izquierdo para construir · Mayús para varios · Clic derecho cancela', !!why);
      } else {
        const tx = Math.floor(g.x), tz = Math.floor(g.z);
        if (!m.start) {
          const ok = W.base[tz * W.S + tx] === T.LAND;
          this.ghostFoot.scale.set(1, 1, 1);
          this.ghostFoot.position.set(tx + 0.5, 0.06, tz + 0.5);
          this.ghostFoot.material.color.set(ok ? '#7be38f' : '#ff6b5e');
          this.ghostFoot.visible = true;
          this.bridgeLine.visible = false;
          this.app.hud.cursorTip('Paso 1 de 2: haz clic en el borde de tu isla donde empieza el puente', !ok);
        } else {
          const [sx, sz] = m.start;
          const chk = this.bridgeCheck(sx, sz, tx, tz);
          const L = Math.hypot(tx - sx, tz - sz);
          this.bridgeLine.visible = L > 0.5;
          this.bridgeLine.position.set((sx + tx) / 2 + 0.5, 0.05, (sz + tz) / 2 + 0.5);
          this.bridgeLine.scale.set(Math.max(0.5, L), 1, 1);
          this.bridgeLine.rotation.y = -Math.atan2(tz - sz, tx - sx);
          this.bridgeLine.material.color.set(chk.ok ? '#7be38f' : '#ff6b5e');
          this.app.hud.cursorTip(chk.ok ? 'Paso 2 de 2: clic para confirmar · Coste: ' + fmtCost(chk.cost) : chk.reason, !chk.ok);
        }
      }
    } else if (m && m.type === 'walls') {
      const g = this.ground(this.mouse.x, this.mouse.y);
      if (!g) return;
      const tx = Math.floor(g.x), tz = Math.floor(g.z);
      const [sx, sz] = m.start || [tx, tz];
      const chk = this.wallCheck(sx, sz, tx, tz, m.b);
      const mm = new THREE.Matrix4(), col = new THREE.Color();
      chk.tiles.forEach(([x, z], i) => {
        this.wallGhost.setMatrixAt(i, mm.makeTranslation(x + 0.5, 0.6, z + 0.5));
        this.wallGhost.setColorAt(i, col.set(chk.valid[i] ? '#7be38f' : '#ff6b5e'));
      });
      this.wallGhost.count = chk.tiles.length;
      this.wallGhost.instanceMatrix.needsUpdate = true;
      if (this.wallGhost.instanceColor) this.wallGhost.instanceColor.needsUpdate = true;
      this.wallGhost.visible = true;
      const what = buildingName(this.world.faction, m.b || 'wall');
      this.app.hud.cursorTip(!m.start ? `${what}, paso 1 de 2: clic donde empieza` : chk.ok ? `Paso 2 de 2: clic para ${m.b === 'road' ? 'trazar' : 'levantar'} ${chk.n} tramos · Coste ${fmtCost(chk.cost)} (tienes ${this.world.res.m} Mineral) · Mayús encadena` : chk.reason, !chk.ok && !!m.start);
    } else if (m && m.type === 'ping') {
      this.app.hud.cursorTip('Señal: haz clic en el mapa para avisar a tus aliados');
    } else if (m && m.type === 'ability') {
      const A = ABILITIES[m.a];
      this.app.hud.cursorTip(A.name + ': ' + (m.target === 'unit' ? 'haz clic en un enemigo' : 'haz clic en la zona objetivo') + (A.range ? ' (alcance ' + A.range + ')' : '') + ' · Clic derecho cancela');
    } else if (m && m.type === 'patrol') this.app.hud.cursorTip('Patrullar: haz clic en el punto final de la ruta');
    else this.app.hud.cursorTip(null);
  }

  cameraCorners() {
    const pts = [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]];
    return pts.map(([x, y]) => { const g = this.ground(x, y); return g ? [g.x, g.z] : [this.camera.target.x, this.camera.target.z]; });
  }
}
