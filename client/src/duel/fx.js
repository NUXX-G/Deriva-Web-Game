// =====================================================================
//  DUELO - Efectos: trazadoras, fogonazos, chispas, explosiones de
//  esporas, marcas de impacto y estallidos de éter al morir (en DERIVA
//  no hay sangre: los duelistas sangran luz).
//  Todo en pools fijos, sin crear objetos por disparo.
// =====================================================================
import * as THREE from 'three';

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _w = new THREE.Vector3();

// ---------- trazadoras: cintas que miran a cámara ----------
class Tracers {
  constructor(root, n = 64) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 6 * 3); this.col = new Float32Array(n * 6 * 4); this.side = new Float32Array(n * 6);
    this.data = Array.from({ length: n }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), t: 1, life: 0.12, w: 0.03, c: new THREE.Color() }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    root.add(this.mesh);
  }
  add(a, b, color, w = 0.035, life = 0.12) {
    const d = this.data[this.i++ % this.n];
    d.a.copy(a); d.b.copy(b); d.t = 0; d.life = life; d.w = w; d.c.set(color);
  }
  update(dt, cam) {
    const P = this.pos, C = this.col;
    for (let k = 0; k < this.n; k++) {
      const d = this.data[k];
      d.t += dt;
      const o = k * 18, oc = k * 24;
      const a = Math.max(0, 1 - d.t / d.life);
      if (a <= 0) { for (let j = 0; j < 24; j++) C[oc + j] = 0; continue; }
      // la cola avanza hacia la punta (la bala "viaja")
      _a.copy(d.a).lerp(d.b, Math.min(1, (d.t / d.life) * 0.85));
      _b.copy(d.b);
      const side = _d.subVectors(_b, _a).cross(_w.subVectors(cam.position, _a)).normalize().multiplyScalar(d.w);
      const quad = [[_a, -1], [_b, -1], [_b, 1], [_a, -1], [_b, 1], [_a, 1]];
      for (let j = 0; j < 6; j++) {
        const [p, s] = quad[j];
        P[o + j * 3] = p.x + side.x * s; P[o + j * 3 + 1] = p.y + side.y * s; P[o + j * 3 + 2] = p.z + side.z * s;
        const tip = p === _b ? 1 : 0.15;
        C[oc + j * 4] = d.c.r * a * tip * 2; C[oc + j * 4 + 1] = d.c.g * a * tip * 2; C[oc + j * 4 + 2] = d.c.b * a * tip * 2; C[oc + j * 4 + 3] = a;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}

// ---------- partículas (chispas, éter, polvo) ----------
class Sparks {
  constructor(root, n = 900) {
    this.n = n; this.i = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.c = new Float32Array(n * 3); this.size = new Float32Array(n); this.grav = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size; attribute float alpha; varying vec3 vC; varying float vA; void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * 500.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vC * 1.6, (1.0 - d * 2.0) * vA); }',
      vertexColors: true,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    root.add(this.points);
  }
  emit(x, y, z, n, color, speed = 6, life = 0.5, size = 0.09, grav = 12, spread = null) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.i++ % this.n;
      let dx = Math.random() * 2 - 1, dy = Math.random() * 2 - 1, dz = Math.random() * 2 - 1;
      if (spread) { dx = dx * 0.6 + spread[0]; dy = dy * 0.6 + spread[1]; dz = dz * 0.6 + spread[2]; }
      const l = Math.hypot(dx, dy, dz) || 1, s = speed * (0.4 + Math.random() * 0.8);
      this.p.set([x, y, z], i * 3); this.v.set([dx / l * s, dy / l * s, dz / l * s], i * 3);
      this.life[i] = this.max[i] = life * (0.6 + Math.random() * 0.8);
      this.c.set([c.r, c.g, c.b], i * 3); this.size[i] = size * (0.6 + Math.random() * 0.8); this.grav[i] = grav;
    }
  }
  update(dt) {
    const al = this.points.geometry.attributes.alpha.array;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { al[i] = 0; continue; }
      this.life[i] -= dt;
      const o = i * 3;
      this.v[o + 1] -= this.grav[i] * dt;
      const drag = Math.exp(-dt * 2.5);
      this.v[o] *= drag; this.v[o + 1] *= drag; this.v[o + 2] *= drag;
      this.p[o] += this.v[o] * dt; this.p[o + 1] += this.v[o + 1] * dt; this.p[o + 2] += this.v[o + 2] * dt;
      al[i] = Math.max(0, this.life[i] / this.max[i]);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.alpha.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
  }
}

// ---------- marcas de impacto (quads pegados a las paredes) ----------
class Decals {
  constructor(root, n = 120) {
    this.n = n; this.i = 0;
    const g = new THREE.PlaneGeometry(0.18, 0.18);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#1a1416', transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), n);
    this.mesh.count = 0; this.mesh.frustumCulled = false;
    root.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion();
  }
  add(p, n) {
    const i = this.i++ % this.n;
    this.q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _v.set(n[0], n[1], n[2]));
    this.m.compose(_a.set(p[0] + n[0] * 0.01, p[1] + n[1] * 0.01, p[2] + n[2] * 0.01), this.q, _b.setScalar(0.7 + Math.random() * 0.6));
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.count = Math.min(this.n, Math.max(this.mesh.count, i + 1));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- ondas (explosiones, muertes) ----------
class Shocks {
  constructor(root, n = 12) {
    this.list = [];
    this.geo = new THREE.SphereGeometry(1, 20, 12);
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      m.visible = false; root.add(m);
      this.list.push({ m, t: 1, life: 0.4, r: 1 });
    }
    this.i = 0;
  }
  add(x, y, z, r, color, life = 0.4) {
    const s = this.list[this.i++ % this.list.length];
    s.m.position.set(x, y, z); s.m.material.color.set(color); s.t = 0; s.life = life; s.r = r; s.m.visible = true;
  }
  update(dt) {
    for (const s of this.list) {
      if (!s.m.visible) continue;
      s.t += dt;
      const k = s.t / s.life;
      if (k >= 1) { s.m.visible = false; continue; }
      s.m.scale.setScalar(s.r * (0.25 + Math.pow(k, 0.4) * 0.85));
      s.m.material.opacity = (1 - k) * 0.7;
    }
  }
}

// ---------- luces de fogonazo (pocas, reutilizadas) ----------
class Flashes {
  constructor(root, n = 4) {
    this.list = [];
    for (let k = 0; k < n; k++) { const l = new THREE.PointLight('#ffb347', 0, 9, 2); root.add(l); this.list.push({ l, t: 1, life: 0.06, i: 0 }); }
    this.i = 0;
  }
  add(p, color, intensity = 30, life = 0.06, range = 9) {
    const f = this.list[this.i++ % this.list.length];
    f.l.position.copy(p); f.l.color.set(color); f.l.distance = range; f.t = 0; f.life = life; f.i = intensity;
  }
  update(dt) { for (const f of this.list) { f.t += dt; f.l.intensity = f.t < f.life ? f.i * (1 - f.t / f.life) : 0; } }
}

export class DuelFx {
  constructor(root) {
    this.root = new THREE.Group(); root.add(this.root);
    this.tracers = new Tracers(this.root);
    this.sparks = new Sparks(this.root);
    this.decals = new Decals(this.root);
    this.shocks = new Shocks(this.root);
    this.flashes = new Flashes(this.root);
  }
  impact(p, n, color = '#ffd9a0', wall = true) {
    this.sparks.emit(p[0], p[1], p[2], 7, color, 5, 0.35, 0.07, 14, n);
    this.sparks.emit(p[0], p[1], p[2], 3, '#9a8f86', 1.5, 0.7, 0.18, 2, n);
    if (wall && n) this.decals.add(p, n);
  }
  bodyHit(p, head) {
    this.sparks.emit(p[0], p[1], p[2], head ? 22 : 12, head ? '#ffffff' : '#6ff0e6', head ? 7 : 5, 0.45, head ? 0.12 : 0.09, 6);
  }
  explosion(x, y, z, r, color = '#c07bff') {
    this.shocks.add(x, y, z, r * 1.1, color, 0.45);
    this.shocks.add(x, y, z, r * 0.55, '#ffffff', 0.18);
    this.sparks.emit(x, y, z, 70, color, 11, 0.8, 0.16, 4);
    this.sparks.emit(x, y, z, 30, '#e6b8ff', 4, 1.6, 0.3, -1);
    this.flashes.add(_v.set(x, y, z), color, 60, 0.25, r * 5);
  }
  death(x, y, z, color) {
    this.shocks.add(x, y + 1, z, 1.6, color, 0.5);
    this.sparks.emit(x, y + 1, z, 60, color, 7, 1.1, 0.14, 3);
    this.sparks.emit(x, y + 1, z, 40, '#ffffff', 3, 1.6, 0.08, -2);
  }
  dust(x, y, z, n = 8, color = '#d9cbb8') { this.sparks.emit(x, y + 0.05, z, n, color, 2.5, 0.5, 0.2, 1, [0, 0.4, 0]); }
  update(dt, cam) {
    this.tracers.update(dt, cam); this.sparks.update(dt); this.shocks.update(dt); this.flashes.update(dt);
  }
  dispose() {
    this.root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.root.parent?.remove(this.root);
  }
}
