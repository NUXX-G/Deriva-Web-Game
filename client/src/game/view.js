// =====================================================================
//  Render de entidades (instanciado) + barras de vida + selección
// =====================================================================
import * as THREE from 'three';
import { unitGeo, buildingGeo, crystalGeo, mineralGeo, faroGeo, makeTeamMaterial, addFog } from './models.js';
import { PLAYER_COLORS, FARO } from '../../../shared/defs.js';

const AIR_Y = 3.2;
// escala visual (los modelos se ven más grandes que su radio de colisión)
export function unitScale(def) {
  if (def.hero) return 1.6;
  if (def.radius <= 0.5) return 1.5;
  if (def.radius <= 0.8) return 1.3;
  return 1.15;
}
const AURAS = [[32, '#ffd36b'], [1, '#6fb6ff'], [2, '#ff8a5a'], [4, '#c07bff'], [8, '#ffe066'], [16, '#9be36f']];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

class Pool {
  constructor(group, geo, mat, opts = {}) {
    this.group = group; this.geo = geo; this.mat = mat; this.opts = opts;
    this.cap = 0; this.n = 0; this.mesh = null;
    this.ensure(opts.cap || 32);
  }
  ensure(n) {
    if (n <= this.cap) return;
    const cap = Math.max(n, this.cap * 2, 16);
    const m = new THREE.InstancedMesh(this.geo, this.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = !!this.opts.shadow;
    m.receiveShadow = !!this.opts.receive;
    m.frustumCulled = false;
    m.renderOrder = this.opts.order || 0;
    if (this.mesh) { this.group.remove(this.mesh); this.mesh.dispose(); }
    this.mesh = m; this.cap = cap;
    m.count = 0;
    this.group.add(m);
  }
  begin() { this.n = 0; }
  push(matrix, color) {
    if (this.n >= this.cap) this.ensure(this.n + 1);
    this.mesh.setMatrixAt(this.n, matrix);
    if (color) this.mesh.setColorAt(this.n, color);
    this.n++;
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class EntityView {
  constructor(scene, world, fog, quality) {
    this.scene = scene; this.world = world; this.fog = fog; this.q = quality;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.teamMat = makeTeamMaterial(fog);
    this.ghostMat = makeTeamMaterial(fog, { transparent: true, opacity: 0.5 });
    this.unitPools = new Map();
    this.bldPools = new Map();
    this.ghostPools = new Map();
    this.time = 0;

    const crysMat = addFog(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, emissive: '#2fc9c0', emissiveIntensity: 0.75, roughness: 0.35 }), fog);
    this.crystal = new Pool(this.group, crystalGeo(false), crysMat, { cap: 128, shadow: quality >= 2 });
    this.crystalRich = new Pool(this.group, crystalGeo(true), crysMat, { cap: 32 });
    const minMat = addFog(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, emissive: '#6a4fb0', emissiveIntensity: 0.25, roughness: 0.7 }), fog);
    this.mineral = new Pool(this.group, mineralGeo(), minMat, { cap: 64, shadow: quality >= 2, receive: true });

    // carga (cristal sobre la cabeza)
    this.carryE = new Pool(this.group, new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshStandardMaterial({ color: '#7ff6ee', emissive: '#3fd8cf', emissiveIntensity: 1.4 }), { cap: 64 });
    this.carryM = new Pool(this.group, new THREE.DodecahedronGeometry(0.13, 0), new THREE.MeshStandardMaterial({ color: '#c9b4ff', emissive: '#7a5fd0', emissiveIntensity: 0.8 }), { cap: 64 });

    // auras de mejoras temporales
    const ag = new THREE.RingGeometry(0.75, 1.0, 28); ag.rotateX(-Math.PI / 2);
    this.aura = new Pool(this.group, ag, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), { cap: 32, order: 4 });
    this.dying = [];

    // sombras de unidades aéreas
    const sh = new THREE.CircleGeometry(1, 16); sh.rotateX(-Math.PI / 2);
    this.airShadow = new Pool(this.group, sh, new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false }), { cap: 32, order: 2 });

    // anillos de selección
    const rg = new THREE.RingGeometry(0.92, 1.08, 32); rg.rotateX(-Math.PI / 2);
    this.rings = new Pool(this.group, rg, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.9, depthWrite: false }), { cap: 64, order: 3 });
    // barras de vida
    const bar = new THREE.PlaneGeometry(1, 1);
    this.barBg = new Pool(this.group, bar, new THREE.MeshBasicMaterial({ color: '#0b0e1c', transparent: true, opacity: 0.75, depthTest: false, depthWrite: false }), { cap: 64, order: 10 });
    this.barFg = new Pool(this.group, bar, new THREE.MeshBasicMaterial({ color: '#fff', depthTest: false, depthWrite: false, transparent: true }), { cap: 64, order: 11 });
    this.barFg.mesh.renderOrder = 11;

    // faros
    this.faros = new Map();
    this.faroGeo = faroGeo();
    this.faroMat = addFog(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 }), fog);

    // punto de reunión
    this.rallyLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: '#d8b46a', dashSize: 0.5, gapSize: 0.3, transparent: true, opacity: 0.85 }));
    this.rallyFlag = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.2, 4), new THREE.MeshBasicMaterial({ color: '#d8b46a' }));
    this.rallyLine.visible = this.rallyFlag.visible = false;
    this.group.add(this.rallyLine, this.rallyFlag);

    // marcador de órdenes
    const mg = new THREE.RingGeometry(0.5, 0.75, 24); mg.rotateX(-Math.PI / 2);
    this.marker = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ color: '#7be38f', transparent: true, depthWrite: false }));
    this.marker.visible = false;
    this.group.add(this.marker);
    this.markerT = 0;
  }

  pool(map, key, geo, mat, opts) {
    let p = map.get(key);
    if (!p) { p = new Pool(this.group, geo, mat, opts); map.set(key, p); }
    return p;
  }

  showMarker(x, z, color) {
    this.marker.position.set(x, 0.08, z);
    this.marker.material.color.set(color);
    this.marker.visible = true;
    this.markerT = 0;
  }

  update(dt, camera, selected, hover) {
    this.time += dt;
    const W = this.world, t = this.time;
    for (const p of this.unitPools.values()) p.begin();
    for (const p of this.bldPools.values()) p.begin();
    for (const p of this.ghostPools.values()) p.begin();
    this.crystal.begin(); this.crystalRich.begin(); this.mineral.begin();
    this.carryE.begin(); this.carryM.begin(); this.airShadow.begin();
    this.rings.begin(); this.barBg.begin(); this.barFg.begin(); this.aura.begin();

    const camQ = camera.quaternion;
    const bars = [];

    for (const e of W.ents.values()) {
      if (e.kind === 'u') {
        const p = this.pool(this.unitPools, e.def.model, unitGeo(e.def.model), this.teamMat, { cap: 32, shadow: this.q >= 1 });
        const moving = e.state === 1;
        const atk = e.state === 2;
        const vs = unitScale(e.def);
        const stunned = e.mask & 8;
        let y = 0, tilt = 0, fwd = 0, roll = 0;
        if (e.air) {
          y = AIR_Y + Math.sin(t * 2 + e.id) * 0.18;
          tilt = moving ? -0.12 : 0;
          roll = moving ? Math.sin(t * 1.5 + e.id) * 0.08 : 0;
        } else if (!stunned) {
          if (moving) { y = Math.abs(Math.sin(t * 10 + e.id)) * 0.07; tilt = Math.sin(t * 10 + e.id) * 0.06; }
          if (atk || e.state === 3 || e.state === 4) fwd = Math.max(0, Math.sin(t * 9 + e.id)) * 0.14;
          else if (!moving) y = Math.sin(t * 2 + e.id) * 0.012;
        } else roll = Math.sin(t * 12) * 0.12;
        _e.set(tilt, -e.rf, roll, 'YXZ');
        _q.setFromEuler(_e);
        _p.set(e.rx + Math.cos(e.rf) * fwd, y, e.rz + Math.sin(e.rf) * fwd);
        _s.set(vs, vs, vs);
        _m.compose(_p, _q, _s);
        _c.set(W.color(e.owner));
        p.push(_m, _c);
        if (e.carry) {
          const cp = e.carry === 1 ? this.carryE : this.carryM;
          _q.setFromAxisAngle(UP, t * 2);
          _p.set(e.rx, y + (e.air ? 0.3 : 1.25) + Math.sin(t * 4 + e.id) * 0.04, e.rz);
          cp.push(_m.compose(_p, _q, _s.set(1.2, 1.2, 1.2)));
        }
        if (e.air) {
          _q.identity(); _p.set(e.rx, 0.05, e.rz); _s.set(e.radius * 1.4, 1, e.radius * 1.4);
          this.airShadow.push(_m.compose(_p, _q, _s));
        }
        // auras
        const m = e.mask | 0;
        if (m) {
          const ay = e.air ? y - 0.3 : 0.05;
          const ar = e.radius * 1.35 + 0.25;
          let k = 0;
          for (const [bit, col] of AURAS) {
            if (!(m & bit)) continue;
            const pul = 1 + Math.sin(t * 5 + k) * 0.06;
            _q.identity(); _p.set(e.rx, ay + k * 0.02, e.rz); _s.set(ar * pul * (1 + k * 0.15), 1, ar * pul * (1 + k * 0.15));
            this.aura.push(_m.compose(_p, _q, _s), _c.set(col));
            k++;
          }
        }
        const sel = selected.has(e.id);
        if (sel || hover === e.id) this.ring(e.rx, e.rz, e.radius * 1.25 + 0.2, e.air ? 0.06 : 0.04, W, e, sel);
        if (sel || e.hp < e.maxHp || hover === e.id) bars.push([e.rx, y + (e.air ? 1.4 : 0.6 + 1.15 * vs * Math.max(0.8, e.radius * 1.3)), e.rz, e.hp / e.maxHp, Math.max(1.0, e.radius * 2.3), e]);
      } else if (e.kind === 'b') {
        const ghost = e.ghost;
        const road = !!e.def?.road;
        const built = e.prog >= 100;
        const type = e.def?.gate && e.open && built ? 'gate_open' : e.type;
        const p = this.pool(ghost ? this.ghostPools : this.bldPools, e.faction + type, buildingGeo(e.faction, type), ghost ? this.ghostMat : this.teamMat, { cap: road ? 64 : 8, shadow: this.q >= 1 && !road, receive: true });
        const sy = built || road ? 1 : 0.15 + 0.85 * (e.prog / 100);
        let rot = 0;
        if (e.def?.gate) rot = this.gateRot(e, W);
        _q.setFromAxisAngle(UP, rot);
        _p.set(e.rx, road && !built ? -0.03 : 0, e.rz);
        _s.set(1, sy, 1);
        _m.compose(_p, _q, _s);
        _c.set(W.color(e.owner));
        if (!built) _c.multiplyScalar(road ? 0.5 : 0.7);
        p.push(_m, _c);
        const sel = selected.has(e.id);
        if (sel || hover === e.id) this.ring(e.rx, e.rz, e.size * 0.72, 0.05, W, e, sel);
        // los caminos solo muestran barra si están seleccionados (si no, serían cientos)
        if (!ghost && (sel || hover === e.id || (!road && (e.hp < e.maxHp || !built)))) bars.push([e.rx, (road ? 0.4 : 1) + e.size * 0.9 * sy * (road ? 0 : 1), e.rz, e.hp / e.maxHp, e.size * 0.9, e, built ? null : e.prog / 100]);
      } else if (e.kind === 'r') {
        const pool = e.rtype === 'eter' ? (e.rich ? this.crystalRich : this.crystal) : this.mineral;
        const k = 0.6 + 0.4 * Math.min(1, e.amount / (e.rtype === 'eter' ? 2200 : 5000));
        _q.setFromAxisAngle(UP, e.id * 1.7);
        _p.set(e.rx, 0, e.rz);
        _s.set(k, k, k);
        pool.push(_m.compose(_p, _q, _s));
        if (selected.has(e.id) || hover === e.id) this.ring(e.rx, e.rz, e.size * 0.75, 0.05, W, e, true);
      } else if (e.kind === 'f') {
        this.updateFaro(e, dt);
        if (selected.has(e.id) || hover === e.id) this.ring(e.x, e.z, 2.2, 0.06, W, e, true);
      } else if (e.kind === 'br') {
        if (selected.has(e.id) || hover === e.id || e.hp < e.maxHp) {
          if (selected.has(e.id) || hover === e.id) this.ring(e.x, e.z, 1.2, 0.08, W, e, true);
          bars.push([e.x, 1.0, e.z, e.hp / e.maxHp, 2, e, e.prog < 100 ? e.prog / 100 : null]);
        }
      }
    }

    // unidades muriendo
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      d.t += dt;
      if (d.t > 1.6) { this.dying.splice(i, 1); continue; }
      const p = this.pool(this.unitPools, d.model, unitGeo(d.model), this.teamMat, { cap: 32, shadow: this.q >= 1 });
      let y, rx, rz;
      if (d.air || d.fall) { y = (d.air ? AIR_Y : 0) - d.t * d.t * 7; rx = d.t * 3; rz = d.t * 2; }
      else { const k = Math.min(1, d.t / 0.45); rz = k * k * 1.45 * d.side; rx = 0; y = -Math.max(0, d.t - 0.6) * 0.9; }
      _e.set(rx, -d.f, rz, 'YXZ');
      _q.setFromEuler(_e);
      _p.set(d.x, y, d.z);
      const sc = d.vs * (d.t > 1.1 ? 1 - (d.t - 1.1) * 1.6 : 1);
      _s.set(sc, sc, sc);
      _c.set(d.color).multiplyScalar(0.55);
      p.push(_m.compose(_p, _q, _s), _c);
    }

    // barras de vida (billboard)
    for (const [x, y, z, f, w, e, prog] of bars) {
      _p.set(x, y, z); _s.set(w, 0.16, 1);
      this.barBg.push(_m.compose(_p, camQ, _s));
      const ff = Math.max(0, Math.min(1, prog ?? f));
      const off = new THREE.Vector3(-(w * (1 - ff)) / 2, 0, 0).applyQuaternion(camQ);
      _p.set(x + off.x, y + off.y, z + off.z); _s.set(w * ff, 0.12, 1);
      const col = prog != null ? '#d8b46a' : W.isAlly(e) || !e.owner ? (f > 0.6 ? '#7be38f' : f > 0.3 ? '#f2d35c' : '#ff6b5e') : '#ff6b5e';
      this.barFg.push(_m.compose(_p, camQ, _s), _c.set(col));
    }

    for (const p of this.unitPools.values()) p.end();
    for (const p of this.bldPools.values()) p.end();
    for (const p of this.ghostPools.values()) p.end();
    this.crystal.end(); this.crystalRich.end(); this.mineral.end();
    this.carryE.end(); this.carryM.end(); this.airShadow.end();
    this.rings.end(); this.barBg.end(); this.barFg.end(); this.aura.end();

    // marcador
    if (this.marker.visible) {
      this.markerT += dt;
      const k = this.markerT / 0.5;
      this.marker.scale.setScalar(1.4 - k * 0.8);
      this.marker.material.opacity = 1 - k;
      if (k >= 1) this.marker.visible = false;
    }
  }

  // la hoja de la puerta cierra el paso perpendicular a la muralla en la que está
  gateRot(e, W) {
    if (e.gRotT && this.time - e.gRotT < 2) return e.gRot;
    e.gRotT = this.time;
    const tx = Math.floor(e.x), tz = Math.floor(e.z);
    let alongX = 0, alongZ = 0;
    for (const o of W.ents.values()) {
      if (o.kind !== 'b' || (o.type !== 'wall' && o.type !== 'gate') || o === e) continue;
      const ox = Math.floor(o.x), oz = Math.floor(o.z);
      if (oz === tz && Math.abs(ox - tx) === 1) alongX++;
      if (ox === tx && Math.abs(oz - tz) === 1) alongZ++;
    }
    e.gRot = alongX > alongZ ? Math.PI / 2 : 0;
    return e.gRot;
  }

  addCorpse(e, how) {
    if (this.dying.length > 120) return;
    this.dying.push({ model: e.def.model, x: e.rx, z: e.rz, f: e.rf || 0, air: e.air, t: 0, vs: unitScale(e.def), color: this.world.color(e.owner), side: e.id % 2 ? 1 : -1, fall: how === 2 });
  }

  ring(x, z, r, y, W, e, sel) {
    _q.identity(); _p.set(x, y, z); _s.set(r, 1, r);
    const col = e.owner === undefined || e.kind === 'r' || e.kind === 'f' || e.kind === 'br' ? '#f2d35c' : W.isMine(e) ? '#7be38f' : W.isAlly(e) ? '#6fb6ff' : '#ff6b5e';
    _c.set(col);
    if (!sel) _c.multiplyScalar(0.6);
    this.rings.push(_m.compose(_p, _q, _s), _c);
  }

  updateFaro(f, dt) {
    let o = this.faros.get(f.id);
    if (!o) {
      const g = new THREE.Group();
      g.position.set(f.x, 0, f.z);
      const body = new THREE.Mesh(this.faroGeo, this.faroMat);
      body.castShadow = true;
      g.add(body);
      const lampMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.2, flatShading: true });
      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), lampMat);
      lamp.position.y = 4.5;
      g.add(lamp);
      const beamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.9, 40, 12, 1, true), beamMat);
      beam.position.y = 24;
      g.add(beam);
      // anillo de zona de captura
      const zg = new THREE.RingGeometry(FARO.radius - 0.15, FARO.radius, 64); zg.rotateX(-Math.PI / 2);
      const zone = new THREE.Mesh(zg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }));
      zone.position.y = 0.06;
      g.add(zone);
      // progreso de captura
      const pm = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
      const prog = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.3, 48, 1, 0, 0.01), pm);
      prog.rotation.x = -Math.PI / 2;
      prog.position.y = 0.75;
      g.add(prog);
      this.group.add(g);
      o = { g, lamp, beam, zone, prog, lastP: -1, lastC: '' };
      this.faros.set(f.id, o);
    }
    const W = this.world;
    const teamColor = (team) => {
      const p = W.players.find((pp) => pp.team === team);
      return p ? PLAYER_COLORS[p.color].hex : '#ffffff';
    };
    const owner = f.ownerTeam >= 0 ? teamColor(f.ownerTeam) : '#ffffff';
    const cap = f.capTeam >= 0 ? teamColor(f.capTeam) : '#ffffff';
    o.lamp.material.color.set(owner); o.lamp.material.emissive.set(owner);
    o.lamp.material.emissiveIntensity = f.ownerTeam >= 0 ? 2.2 : 0.6;
    o.lamp.rotation.y += dt * 0.8;
    o.beam.visible = f.ownerTeam >= 0;
    o.beam.material.color.set(owner);
    o.zone.material.color.set(f.contested ? '#ff6b5e' : f.ownerTeam >= 0 ? owner : '#ffffff');
    o.zone.material.opacity = f.contested ? 0.5 + Math.sin(this.time * 8) * 0.3 : 0.35;
    const key = Math.round(f.prog) + (f.ownerTeam >= 0 ? owner : cap);
    if (key !== o.lastC) {
      o.lastC = key;
      o.prog.geometry.dispose();
      o.prog.geometry = new THREE.RingGeometry(1.9, 2.3, 48, 1, Math.PI / 2, Math.max(0.01, (f.prog / 100) * Math.PI * 2));
      o.prog.material.color.set(f.ownerTeam >= 0 ? owner : cap);
    }
  }

  setRally(b) {
    if (!b || !b.rally) { this.rallyLine.visible = this.rallyFlag.visible = false; return; }
    const [x, z] = b.rally;
    const g = this.rallyLine.geometry;
    g.setFromPoints([new THREE.Vector3(b.rx, 0.3, b.rz), new THREE.Vector3(x, 0.3, z)]);
    this.rallyLine.computeLineDistances();
    this.rallyFlag.position.set(x, 0.6, z);
    this.rallyLine.visible = this.rallyFlag.visible = true;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.isMesh && o.geometry && !o.isInstancedMesh) o.geometry.dispose?.(); });
  }
}

export { AIR_Y };
