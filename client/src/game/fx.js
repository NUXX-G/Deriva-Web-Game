// =====================================================================
//  Efectos: proyectiles, partículas, rayos
// =====================================================================
import * as THREE from 'three';
import { AIR_Y } from './view.js';

const MAXP = 3000;

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

const PROJ = {
  bullet: { color: '#ffe08a', speed: 60, size: [0.06, 0.06, 0.7], arc: 0 },
  shell: { color: '#3a3530', speed: 18, size: [0.22, 0.22, 0.22], arc: 3.5, boom: 1.6 },
  spore: { color: '#c08cff', speed: 22, size: [0.18, 0.18, 0.18], arc: 0.8, glow: true },
  arrow: { color: '#f4ecd8', speed: 36, size: [0.04, 0.04, 0.8], arc: 0.6 },
  bomb: { color: '#2a2a2a', speed: 10, size: [0.25, 0.25, 0.25], arc: -0.5, boom: 1.4 },
  bolt: null,
};

export class Fx {
  constructor(scene, quality) {
    this.scene = scene;
    this.q = quality;
    this.group = new THREE.Group();
    scene.add(this.group);
    // partículas
    this.pPos = new Float32Array(MAXP * 3);
    this.pCol = new Float32Array(MAXP * 3);
    this.pSize = new Float32Array(MAXP);
    this.pVel = new Float32Array(MAXP * 3);
    this.pLife = new Float32Array(MAXP);
    this.pMax = new Float32Array(MAXP);
    this.pGrav = new Float32Array(MAXP);
    this.pBase = new Float32Array(MAXP);
    this.pi = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: { map: { value: dotTexture() }, scale: { value: window.innerHeight / 2 } },
      vertexShader: `attribute float size; varying vec3 vC; uniform float scale;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); if (t.a < 0.02) discard; gl_FragColor = vec4(vC * t.a, t.a); }`,
    }));
    this.points.frustumCulled = false;
    this.group.add(this.points);
    // humo (normal blending)
    this.smoke = [];

    // proyectiles
    this.projGeo = new THREE.BoxGeometry(1, 1, 1);
    this.projMat = new THREE.MeshBasicMaterial({ color: '#fff' });
    this.proj = new THREE.InstancedMesh(this.projGeo, this.projMat, 600);
    this.proj.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(600 * 3), 3);
    this.proj.frustumCulled = false;
    this.proj.count = 0;
    this.group.add(this.proj);
    this.shots = [];

    // rayos
    this.bolts = [];
    this.boltMat = new THREE.LineBasicMaterial({ color: '#bff4ff', transparent: true, blending: THREE.AdditiveBlending });
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Color();
  }

  spawn(x, y, z, vx, vy, vz, color, size, life, grav = 0) {
    const i = this.pi; this.pi = (this.pi + 1) % MAXP;
    this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y; this.pPos[i * 3 + 2] = z;
    this.pVel[i * 3] = vx; this.pVel[i * 3 + 1] = vy; this.pVel[i * 3 + 2] = vz;
    const c = this._c.set(color);
    this.pCol[i * 3] = c.r; this.pCol[i * 3 + 1] = c.g; this.pCol[i * 3 + 2] = c.b;
    this.pBase[i] = size; this.pSize[i] = size; this.pLife[i] = life; this.pMax[i] = life; this.pGrav[i] = grav;
  }

  burst(x, y, z, n, color, speed, size, life, grav = -6, up = 1) {
    if (this.q === 0) n = Math.ceil(n / 2);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
      this.spawn(x, y, z, Math.cos(a) * s, (Math.random() * 0.8 + 0.2) * s * up, Math.sin(a) * s, color, size * (0.6 + Math.random() * 0.6), life * (0.6 + Math.random() * 0.6), grav);
    }
  }

  explosion(x, y, z, scale = 1) {
    this.burst(x, y + 0.3, z, 18 * scale, '#ffb347', 6 * scale, 0.9 * scale, 0.5, -4);
    this.burst(x, y + 0.3, z, 10 * scale, '#ff6a3a', 4 * scale, 1.2 * scale, 0.7, -2);
    this.burst(x, y + 0.2, z, 8 * scale, '#5a4f60', 2 * scale, 1.6 * scale, 1.2, 1.5);
  }

  // fx del servidor
  handle(list, ents, world) {
    for (const f of list) {
      const kind = f[0];
      if (kind === 'shot') {
        const [, sid, tid, x1, z1, x2, z2, proj, sAir, tAir, splash] = f;
        const y1 = sAir ? AIR_Y + 0.3 : 0.7, y2 = tAir ? AIR_Y + 0.2 : 0.5;
        if (proj === 'melee') {
          this.burst(x2, y2 + 0.2, z2, 4, '#fff2cc', 3, 0.35, 0.25, -8);
          continue;
        }
        if (proj === 'bolt') {
          this.lightning(x1, y1, z1, x2, y2, z2);
          if (splash) this.burst(x2, y2, z2, 14, '#bff4ff', 5, 0.6, 0.35, 0);
          continue;
        }
        const P = PROJ[proj] || PROJ.bullet;
        const d = Math.hypot(x2 - x1, z2 - z1);
        this.shots.push({ x1, y1, z1, x2, y2, z2, t: 0, dur: Math.max(0.08, d / P.speed), P, splash });
        if (proj === 'shell') this.burst(x1, y1 + 0.4, z1, 6, '#fff1c0', 3, 0.6, 0.2, 0);
      } else if (kind === 'die') {
        const [, id, ekind, x, z, how, type, size, air] = f;
        if (ekind === 'u') {
          const y = air ? AIR_Y : 0.4;
          if (how === 2) { this.fall(x, z); continue; }
          if (air) this.explosion(x, y, z, 0.8);
          else this.burst(x, y, z, 10, '#e8e2cf', 3, 0.5, 0.6, -6);
        } else if (ekind === 'b') {
          if (how === 3) { this.burst(x, 0.5, z, 20, '#e8e2cf', 3, 0.8, 0.8, -3); continue; }
          if (how === 5) {
            // demolición: nube de polvo y cascotes que caen, sin explosión
            const n = Math.min(70, 14 + size * size * 4);
            this.burst(x, 0.4, z, n, '#b8ad98', 2.2 + size * 0.4, 1.4, 1.3, 1.2);
            this.burst(x, size * 0.5, z, n / 2, '#6f6658', 3, 0.7, 0.7, -9);
            this.ringFx(x, z, size * 0.9 + 0.5, '#d8c9a8', 0.7);
            continue;
          }
          for (let k = 0; k < 4; k++) this.explosion(x + (Math.random() - 0.5) * size, 0.5 + Math.random() * size * 0.4, z + (Math.random() - 0.5) * size, 1.2);
        } else if (ekind === 'r') {
          this.burst(x, 0.5, z, 12, '#6ff0e6', 2.5, 0.5, 0.8, -2);
        } else if (ekind === 'br') {
          this.explosion(x, 0, z, 1.4);
        }
      } else if (kind === 'ab') {
        this.ability(f);
      } else if (kind === 'rain') {
        const [, , , x, z] = f;
        for (let k = 0; k < 90; k++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * 4.5;
          this.spawn(x + Math.cos(a) * r, 18 + Math.random() * 14, z + Math.sin(a) * r, 0, -26 - Math.random() * 8, 0, '#9ffcf4', 0.5, 0.9 + Math.random() * 0.5, 0);
        }
        this.ringFx(x, z, 5, '#6ff0e6', 1.2);
      } else if (kind === 'gate') {
        const [, , open, x, z] = f;
        this.burst(x, 0.3, z, 10, open ? '#d8c9a8' : '#8f8676', 1.6, 0.5, 0.6, -2);
      } else if (kind === 'heal') {
        const [, , , , , x2, z2] = f;
        for (let k = 0; k < 5; k++) this.spawn(x2 + (Math.random() - 0.5) * 0.6, 0.4, z2 + (Math.random() - 0.5) * 0.6, 0, 1.5 + Math.random(), 0, '#9ff0a0', 0.4, 0.8, 0);
      }
    }
  }

  ability(f) {
    const [, , kind, x, z, r, z2] = f;
    switch (kind) {
      case 'spores': this.ringFx(x, z, r, '#c07bff', 0.8); this.burst(x, 0.6, z, 40, '#b46fe0', 3, 1.0, 1.4, 0.6); break;
      case 'volley': for (let k = 0; k < 30; k++) { const a = Math.random() * 6.28, d = Math.random() * r; this.spawn(x + Math.cos(a) * d, 9, z + Math.sin(a) * d, 0, -22, 0, '#f4ecd8', 0.25, 0.4, 0); } this.ringFx(x, z, r, '#f4ecd8', 0.5); break;
      case 'dash': { const x2 = r; for (let k = 0; k < 16; k++) { const t = k / 15; this.spawn(x + (x2 - x) * t, 0.6, z + (z2 - z) * t, 0, 0.5, 0, '#ffd9a0', 0.5, 0.45, 0); } break; }
      case 'bloom': this.ringFx(x, z, r, '#9ff0a0', 0.9); for (let k = 0; k < 40; k++) { const a = Math.random() * 6.28, d = Math.random() * r; this.spawn(x + Math.cos(a) * d, 0.3, z + Math.sin(a) * d, 0, 1.8 + Math.random(), 0, '#b6ffb0', 0.45, 1.1, 0); } break;
      case 'light': this.ringFx(x, z, r, '#ffe7a0', 0.9); this.burst(x, 1.5, z, 50, '#fff2c0', 7, 0.8, 0.7, 0); break;
      case 'eye': this.ringFx(x, z, r, '#7ff6ee', 1.5); for (let k = 0; k < 30; k++) this.spawn(x, 0.5 + k * 0.6, z, (Math.random() - 0.5) * 0.4, 2, (Math.random() - 0.5) * 0.4, '#7ff6ee', 0.8, 1.2, 0); break;
      case 'storm': for (let k = 0; k < 50; k++) { const a = Math.random() * 6.28, d = Math.random() * r; this.spawn(x + Math.cos(a) * d, 6 + Math.random(), z + Math.sin(a) * d, (Math.random() - 0.5), 0, (Math.random() - 0.5), '#5f6b8a', 2.2, 4, 0); } break;
      case 'warcry': this.ringFx(x, z, r, '#ff8a5a', 0.8); this.burst(x, 1, z, 24, '#ffb08a', 5, 0.5, 0.6, 0); break;
      case 'fortify': this.ringFx(x, z, r, '#6fb6ff', 0.8); this.burst(x, 1, z, 24, '#a8d4ff', 5, 0.5, 0.6, 0); break;
      case 'entangle': this.ringFx(x, z, r, '#9be36f', 0.8); for (let k = 0; k < 36; k++) { const a = Math.random() * 6.28, d = Math.random() * r; this.spawn(x + Math.cos(a) * d, 0.1, z + Math.sin(a) * d, 0, 1.2, 0, '#7a5a34', 0.5, 0.8, -1); } break;
      case 'condense': this.ringFx(x, z, 2.2, '#6ff0e6', 1.2); for (let k = 0; k < 40; k++) { const a = Math.random() * 6.28; this.spawn(x + Math.cos(a) * 2.4, 0.4 + Math.random() * 2, z + Math.sin(a) * 2.4, -Math.cos(a) * 2.2, 0.6, -Math.sin(a) * 2.2, '#9ffcf4', 0.4, 1.0, 0); } break;
      case 'levelup': for (let k = 0; k < 40; k++) this.spawn(x + (Math.random() - 0.5) * 1.2, 0.2, z + (Math.random() - 0.5) * 1.2, 0, 3 + Math.random() * 3, 0, '#ffd36b', 0.5, 1.2, 0); this.ringFx(x, z, 2.5, '#ffd36b', 0.8); break;
    }
  }

  ringFx(x, z, r, color, dur) {
    if (!this.ringPool) {
      this.ringPool = [];
      this.ringGeo = new THREE.RingGeometry(0.85, 1, 48); this.ringGeo.rotateX(-Math.PI / 2);
    }
    let m = this.ringPool.find((o) => !o.visible);
    if (!m) {
      m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      this.ringPool.push(m); this.group.add(m);
    }
    m.visible = true;
    m.position.set(x, 0.12, z);
    m.material.color.set(color);
    m.userData = { t: 0, dur, r };
  }

  // cascadas en los bordes y motas de éter cerca de la cámara
  setupAmbient(map) {
    const S = map.S, tiles = map.tiles;
    this.falls = [];
    let seed = 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let z = 1; z < S - 1; z++) for (let x = 1; x < S - 1; x++) {
      const i = z * S + x;
      if (tiles[i] !== 1) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (tiles[i + dx + dz * S] === 0 && rnd() < 0.035) this.falls.push([x + 0.5 + dx * 0.55, z + 0.5 + dz * 0.55, dx, dz]);
      }
    }
  }

  ambient(dt, cx, cz, world) {
    if (this.q === 0) return;
    if (this.falls) {
      for (const [x, z, dx, dz] of this.falls) {
        if (Math.abs(x - cx) > 45 || Math.abs(z - cz) > 40) continue;
        if (Math.random() < dt * 14) this.spawn(x + (Math.random() - 0.5) * 0.6, -0.1, z + (Math.random() - 0.5) * 0.6, dx * 0.6, -0.5, dz * 0.6, '#d8ecff', 0.55, 1.8, -7);
      }
    }
    if (world) {
      for (const e of world.ents.values()) {
        if (e.kind !== 'r' || e.rtype !== 'eter') continue;
        if (Math.abs(e.rx - cx) > 40 || Math.abs(e.rz - cz) > 35) continue;
        if (Math.random() < dt * 0.9) this.spawn(e.rx + (Math.random() - 0.5) * 0.8, 0.4, e.rz + (Math.random() - 0.5) * 0.8, 0, 0.5 + Math.random() * 0.5, 0, '#7ff6ee', 0.22, 2.2, 0);
      }
    }
  }

  fall(x, z) {
    for (let k = 0; k < 14; k++) this.spawn(x, 0.2, z, (Math.random() - 0.5) * 1.5, -2 - Math.random() * 4, (Math.random() - 0.5) * 1.5, '#e8e2cf', 0.5, 1.6, -12);
  }

  lightning(x1, y1, z1, x2, y2, z2) {
    const pts = [];
    const n = 8;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const j = i === 0 || i === n ? 0 : 0.45;
      pts.push(new THREE.Vector3(x1 + (x2 - x1) * t + (Math.random() - 0.5) * j, y1 + (y2 - y1) * t + (Math.random() - 0.5) * j, z1 + (z2 - z1) * t + (Math.random() - 0.5) * j));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), this.boltMat.clone());
    this.group.add(line);
    this.bolts.push({ line, t: 0 });
  }

  update(dt) {
    // partículas
    for (let i = 0; i < MAXP; i++) {
      if (this.pLife[i] <= 0) { if (this.pSize[i] !== 0) this.pSize[i] = 0; continue; }
      this.pLife[i] -= dt;
      const k = i * 3;
      this.pVel[k + 1] += this.pGrav[i] * dt;
      this.pPos[k] += this.pVel[k] * dt; this.pPos[k + 1] += this.pVel[k + 1] * dt; this.pPos[k + 2] += this.pVel[k + 2] * dt;
      const l = Math.max(0, this.pLife[i] / this.pMax[i]);
      this.pSize[i] = this.pBase[i] * (0.4 + 0.6 * l);
      if (this.pLife[i] <= 0) this.pSize[i] = 0;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.size.needsUpdate = true; g.attributes.color.needsUpdate = true;
    // proyectiles
    let n = 0;
    const m = this._m, q = this._q, v = this._v, s = this._s;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const sh = this.shots[i];
      sh.t += dt;
      const k = Math.min(1, sh.t / sh.dur);
      const x = sh.x1 + (sh.x2 - sh.x1) * k, z = sh.z1 + (sh.z2 - sh.z1) * k;
      const y = sh.y1 + (sh.y2 - sh.y1) * k + Math.sin(k * Math.PI) * sh.P.arc;
      if (k >= 1) {
        if (sh.P.boom) this.explosion(sh.x2, sh.y2, sh.z2, sh.splash ? sh.P.boom : 0.6);
        else this.burst(sh.x2, sh.y2, sh.z2, 3, sh.P.color, 2, 0.3, 0.2, 0);
        this.shots.splice(i, 1);
        continue;
      }
      if (n >= 600) continue;
      const dx = sh.x2 - sh.x1, dz = sh.z2 - sh.z1;
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v.set(dx, (sh.y2 - sh.y1) + Math.cos(k * Math.PI) * sh.P.arc * 2, dz).normalize());
      s.set(...sh.P.size);
      m.compose(v.set(x, y, z), q, s);
      this.proj.setMatrixAt(n, m);
      this.proj.setColorAt(n, this._c.set(sh.P.color));
      if (sh.P.glow && Math.random() < 0.5) this.spawn(x, y, z, 0, 0, 0, sh.P.color, 0.35, 0.25, 0);
      n++;
    }
    this.proj.count = n;
    this.proj.instanceMatrix.needsUpdate = true;
    if (this.proj.instanceColor) this.proj.instanceColor.needsUpdate = true;
    // anillos expansivos
    if (this.ringPool) for (const m of this.ringPool) {
      if (!m.visible) continue;
      const u = m.userData;
      u.t += dt;
      const k = u.t / u.dur;
      if (k >= 1) { m.visible = false; continue; }
      const s = u.r * (0.3 + 0.7 * Math.sqrt(k));
      m.scale.set(s, 1, s);
      m.material.opacity = 0.9 * (1 - k);
    }
    // rayos
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      b.line.material.opacity = 1 - b.t / 0.18;
      if (b.t > 0.18) { this.group.remove(b.line); b.line.geometry.dispose(); b.line.material.dispose(); this.bolts.splice(i, 1); }
    }
  }

  dispose() { this.scene.remove(this.group); }
}
