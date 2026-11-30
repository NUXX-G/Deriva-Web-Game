// =====================================================================
//  Modelos low-poly procedurales (todo generado en código)
//  Convención: el modelo mira hacia +X; la base está en y=0.
//  Atributos: color (vértice) + teamMask (1 = pintar con color de jugador)
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

class Builder {
  constructor() { this.parts = []; }
  add(geo, color, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (g.attributes.uv1) g.deleteAttribute('uv1');
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0);
    _q.setFromEuler(_e);
    _v.set(o.x || 0, o.y || 0, o.z || 0);
    _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    _m.compose(_v, _q, _s);
    g.applyMatrix4(_m);
    const n = g.attributes.position.count;
    const c = new THREE.Color(color);
    const col = new Float32Array(n * 3), mask = new Float32Array(n);
    const jitter = o.jitter ?? 0.04;
    for (let i = 0; i < n; i += 3) {
      const j = 1 + (Math.random() - 0.5) * jitter;
      for (let k = 0; k < 3 && i + k < n; k++) {
        col[(i + k) * 3] = c.r * j; col[(i + k) * 3 + 1] = c.g * j; col[(i + k) * 3 + 2] = c.b * j;
        mask[i + k] = o.team ? 1 : 0;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('teamMask', new THREE.BufferAttribute(mask, 1));
    this.parts.push(g);
    return this;
  }
  box(w, h, d, color, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  cyl(rt, rb, h, seg, color, o = {}) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, o); }
  cone(r, h, seg, color, o = {}) { return this.add(new THREE.ConeGeometry(r, h, seg), color, o); }
  ico(r, color, o = {}, detail = 0) { return this.add(new THREE.IcosahedronGeometry(r, detail), color, o); }
  oct(r, color, o = {}) { return this.add(new THREE.OctahedronGeometry(r, 0), color, o); }
  dode(r, color, o = {}) { return this.add(new THREE.DodecahedronGeometry(r, 0), color, o); }
  dome(r, color, o = {}) { return this.add(new THREE.SphereGeometry(r, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), color, o); }
  tor(r, t, color, o = {}) { return this.add(new THREE.TorusGeometry(r, t, 4, 10), color, o); }
  build() {
    const g = mergeGeometries(this.parts, false);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// ---------------- paletas ----------------
const F = {
  steel: '#7a8291', iron: '#454b59', brass: '#c9944a', glow: '#ff9a4a', skin: '#e2b48f', dark: '#2c2f38', wood: '#7a5634',
  bark: '#6e4a2e', leaf: '#4f9e3c', moss: '#86cc5c', spore: '#b46fe0', petal: '#f2d36b', root: '#5a3a24',
  marble: '#ece9e0', gold: '#e3bb5a', sky: '#8fd3ff', wing: '#f8f6ee', stone: '#bdb7a8', cloth: '#d9d4c5',
};
const TEAM = '#ffffff';

// ---------------- UNIDADES ----------------
const U = {};

U.f_worker = () => new Builder()
  .box(0.34, 0.36, 0.3, F.steel, { y: 0.3 })
  .box(0.36, 0.1, 0.32, TEAM, { y: 0.45, team: 1 })
  .ico(0.13, F.skin, { y: 0.62 })
  .cyl(0.15, 0.16, 0.08, 6, F.brass, { y: 0.72 })
  .box(0.18, 0.22, 0.24, F.iron, { x: -0.22, y: 0.36 })
  .box(0.06, 0.06, 0.5, F.wood, { x: 0.16, y: 0.38, z: 0.12, rx: 0.4 })
  .box(0.2, 0.06, 0.06, F.iron, { x: 0.16, y: 0.5, z: 0.32 })
  .box(0.1, 0.14, 0.1, F.dark, { y: 0.07, z: 0.1 }).box(0.1, 0.14, 0.1, F.dark, { y: 0.07, z: -0.1 });

U.f_melee = () => new Builder()
  .box(0.42, 0.46, 0.38, F.iron, { y: 0.4 })
  .box(0.5, 0.14, 0.5, TEAM, { y: 0.6, team: 1 })
  .box(0.26, 0.24, 0.26, F.steel, { y: 0.8 })
  .box(0.27, 0.05, 0.12, F.glow, { x: 0.06, y: 0.82 })
  .box(0.1, 0.2, 0.1, F.dark, { y: 0.1, z: 0.12 }).box(0.1, 0.2, 0.1, F.dark, { y: 0.1, z: -0.12 })
  .box(0.06, 0.6, 0.06, F.wood, { x: 0.2, y: 0.5, z: 0.28, rz: -0.5 })
  .box(0.22, 0.22, 0.3, F.steel, { x: 0.42, y: 0.75, z: 0.28 });

U.f_ranged = () => new Builder()
  .box(0.32, 0.4, 0.28, F.steel, { y: 0.36 })
  .box(0.34, 0.12, 0.3, TEAM, { y: 0.5, team: 1 })
  .ico(0.12, F.skin, { y: 0.68 })
  .cyl(0.16, 0.13, 0.1, 6, F.iron, { y: 0.78 })
  .box(0.7, 0.07, 0.07, F.dark, { x: 0.25, y: 0.5, z: 0.12 })
  .box(0.1, 0.18, 0.1, F.dark, { y: 0.08, z: 0.08 }).box(0.1, 0.18, 0.1, F.dark, { y: 0.08, z: -0.08 });

U.f_heavy = () => new Builder()
  .box(0.9, 0.7, 0.8, F.iron, { y: 0.85 })
  .box(0.92, 0.18, 0.82, TEAM, { y: 1.1, team: 1 })
  .box(0.4, 0.3, 0.4, F.steel, { x: 0.1, y: 1.35 })
  .box(0.42, 0.08, 0.2, F.glow, { x: 0.22, y: 1.36 })
  .box(0.26, 0.55, 0.3, F.steel, { y: 0.28, z: 0.24 }).box(0.26, 0.55, 0.3, F.steel, { y: 0.28, z: -0.24 })
  .box(0.3, 0.7, 0.24, F.steel, { x: 0.2, y: 0.75, z: 0.55 }).box(0.3, 0.7, 0.24, F.steel, { x: 0.2, y: 0.75, z: -0.55 })
  .box(0.42, 0.3, 0.36, F.dark, { x: 0.36, y: 0.38, z: 0.55 }).box(0.42, 0.3, 0.36, F.dark, { x: 0.36, y: 0.38, z: -0.55 })
  .cyl(0.08, 0.1, 0.5, 6, F.brass, { x: -0.38, y: 1.4, z: 0.2 });

U.f_artillery = () => new Builder()
  .box(1.0, 0.25, 0.7, F.wood, { y: 0.32 })
  .cyl(0.22, 0.22, 0.12, 8, F.dark, { y: 0.22, z: 0.4, rx: Math.PI / 2 }).cyl(0.22, 0.22, 0.12, 8, F.dark, { y: 0.22, z: -0.4, rx: Math.PI / 2 })
  .cyl(0.22, 0.22, 0.12, 8, F.dark, { x: 0.35, y: 0.22, z: 0.4, rx: Math.PI / 2 }).cyl(0.22, 0.22, 0.12, 8, F.dark, { x: 0.35, y: 0.22, z: -0.4, rx: Math.PI / 2 })
  .cyl(0.2, 0.26, 0.9, 8, F.iron, { x: 0.2, y: 0.75, rz: -0.9 })
  .tor(0.22, 0.05, F.brass, { x: 0.48, y: 0.95, ry: Math.PI / 2, rz: 0.7 })
  .box(0.3, 0.3, 0.72, TEAM, { x: -0.35, y: 0.55, team: 1 });

U.f_air = () => new Builder()
  .ico(0.9, F.cloth, { y: 0.6, sx: 1.5, sy: 0.7, sz: 0.75 }, 1)
  .box(1.6, 0.08, 0.1, TEAM, { y: 0.92, team: 1 })
  .box(0.7, 0.25, 0.35, F.wood, { y: -0.15 })
  .box(0.72, 0.06, 0.37, F.brass, { y: 0.0 })
  .box(0.3, 0.4, 0.04, TEAM, { x: -1.3, y: 0.65, team: 1 })
  .box(0.3, 0.04, 0.5, F.iron, { x: -1.3, y: 0.6 })
  .cyl(0.08, 0.08, 0.3, 6, F.glow, { x: -0.36, y: -0.1, rz: Math.PI / 2 });

U.f_elite = () => new Builder()
  .box(1.4, 0.9, 1.2, F.iron, { y: 1.3 })
  .box(1.42, 0.2, 1.22, TEAM, { y: 1.65, team: 1 })
  .box(0.7, 0.5, 0.8, F.steel, { x: 0.1, y: 2.0 })
  .cyl(0.13, 0.15, 1.2, 6, F.dark, { x: 0.8, y: 2.05, z: 0.18, rz: Math.PI / 2 }).cyl(0.13, 0.15, 1.2, 6, F.dark, { x: 0.8, y: 2.05, z: -0.18, rz: Math.PI / 2 })
  .box(0.36, 0.95, 0.42, F.steel, { y: 0.45, z: 0.38 }).box(0.36, 0.95, 0.42, F.steel, { y: 0.45, z: -0.38 })
  .box(0.6, 0.2, 0.5, F.dark, { x: 0.12, y: 0.08, z: 0.38 }).box(0.6, 0.2, 0.5, F.dark, { x: 0.12, y: 0.08, z: -0.38 })
  .cyl(0.12, 0.14, 0.7, 6, F.brass, { x: -0.5, y: 2.1, z: 0.4 }).cyl(0.12, 0.14, 0.7, 6, F.brass, { x: -0.5, y: 2.1, z: -0.4 })
  .box(0.5, 0.1, 0.5, F.glow, { x: 0.46, y: 2.0 });

U.e_worker = () => new Builder()
  .ico(0.22, F.moss, { y: 0.28, sy: 1.1 })
  .ico(0.06, F.dark, { x: 0.17, y: 0.36, z: 0.07 }).ico(0.06, F.dark, { x: 0.17, y: 0.36, z: -0.07 })
  .cone(0.08, 0.3, 5, F.leaf, { y: 0.62 })
  .cone(0.16, 0.06, 5, TEAM, { x: -0.05, y: 0.55, rz: 0.7, team: 1 })
  .cyl(0.04, 0.05, 0.18, 4, F.bark, { y: 0.06, z: 0.09 }).cyl(0.04, 0.05, 0.18, 4, F.bark, { y: 0.06, z: -0.09 });

U.e_melee = () => new Builder()
  .ico(0.3, F.bark, { y: 0.35, sx: 1.3, sy: 0.8 })
  .cone(0.07, 0.4, 4, F.moss, { x: 0.1, y: 0.62, rz: -0.4 })
  .cone(0.07, 0.36, 4, F.moss, { x: -0.15, y: 0.6, rz: 0.4 })
  .cone(0.07, 0.32, 4, TEAM, { y: 0.62, z: 0.15, rx: 0.4, team: 1 })
  .cone(0.07, 0.32, 4, TEAM, { y: 0.62, z: -0.15, rx: -0.4, team: 1 })
  .cone(0.06, 0.4, 4, F.root, { x: 0.45, y: 0.32, rz: -Math.PI / 2 })
  .cyl(0.04, 0.06, 0.3, 4, F.root, { x: 0.15, y: 0.1, z: 0.2, rx: 0.5 }).cyl(0.04, 0.06, 0.3, 4, F.root, { x: -0.15, y: 0.1, z: -0.2, rx: -0.5 })
  .cyl(0.04, 0.06, 0.3, 4, F.root, { x: 0.15, y: 0.1, z: -0.2, rx: -0.5 }).cyl(0.04, 0.06, 0.3, 4, F.root, { x: -0.15, y: 0.1, z: 0.2, rx: 0.5 });

U.e_ranged = () => new Builder()
  .cyl(0.1, 0.16, 0.5, 6, F.bark, { y: 0.25 })
  .dome(0.34, F.spore, { y: 0.48 })
  .ico(0.07, TEAM, { x: 0.18, y: 0.56, team: 1 }).ico(0.07, TEAM, { x: -0.1, y: 0.6, z: 0.15, team: 1 }).ico(0.07, TEAM, { x: -0.1, y: 0.6, z: -0.15, team: 1 })
  .cone(0.08, 0.3, 5, F.moss, { x: 0.3, y: 0.32, rz: -1.2 });

U.e_hunter = () => new Builder()
  .ico(0.3, F.leaf, { y: 0.45, sx: 1.6, sy: 0.65 })
  .cone(0.12, 0.4, 4, F.moss, { x: 0.55, y: 0.5, rz: -Math.PI / 2 })
  .cone(0.05, 0.55, 4, F.petal, { x: 0.45, y: 0.62, z: 0.2, rz: -1.1 }).cone(0.05, 0.55, 4, F.petal, { x: 0.45, y: 0.62, z: -0.2, rz: -1.1 })
  .box(0.5, 0.04, 0.3, TEAM, { x: -0.15, y: 0.62, z: 0.25, rx: 0.5, team: 1 }).box(0.5, 0.04, 0.3, TEAM, { x: -0.15, y: 0.62, z: -0.25, rx: -0.5, team: 1 })
  .cyl(0.03, 0.04, 0.5, 4, F.bark, { x: 0.15, y: 0.2, z: 0.18, rx: 0.3 }).cyl(0.03, 0.04, 0.5, 4, F.bark, { x: 0.15, y: 0.2, z: -0.18, rx: -0.3 })
  .cyl(0.03, 0.04, 0.5, 4, F.bark, { x: -0.25, y: 0.2, z: 0.18, rx: 0.3 }).cyl(0.03, 0.04, 0.5, 4, F.bark, { x: -0.25, y: 0.2, z: -0.18, rx: -0.3 });

U.e_healer = () => new Builder()
  .ico(0.38, F.moss, { y: 0.38, sy: 0.75 }, 1)
  .ico(0.12, F.petal, { y: 0.7 })
  .cone(0.2, 0.12, 6, TEAM, { y: 0.66, team: 1 })
  .ico(0.08, '#9ff0a0', { x: 0.25, y: 0.55 }).ico(0.08, '#9ff0a0', { x: -0.2, y: 0.55, z: 0.2 });

U.e_air = () => new Builder()
  .ico(0.22, F.bark, { sx: 2.2, sy: 0.9 })
  .box(0.8, 0.04, 1.0, TEAM, { x: 0.05, y: 0.08, z: 0.55, rx: -0.25, team: 1 }).box(0.8, 0.04, 1.0, TEAM, { x: 0.05, y: 0.08, z: -0.55, rx: 0.25, team: 1 })
  .box(0.6, 0.04, 0.7, F.spore, { x: -0.3, y: 0.05, z: 0.45, rx: -0.2 }).box(0.6, 0.04, 0.7, F.spore, { x: -0.3, y: 0.05, z: -0.45, rx: 0.2 })
  .cone(0.03, 0.35, 3, F.petal, { x: 0.55, y: 0.2, z: 0.08, rz: -0.6 }).cone(0.03, 0.35, 3, F.petal, { x: 0.55, y: 0.2, z: -0.08, rz: -0.6 });

U.e_elite = () => new Builder()
  .cyl(0.45, 0.7, 1.8, 7, F.bark, { y: 1.1 })
  .ico(1.0, F.leaf, { y: 2.4, sy: 0.75 }, 0)
  .ico(0.7, F.moss, { x: 0.3, y: 2.8, z: 0.2 }, 0)
  .ico(0.18, TEAM, { x: 0.65, y: 2.3, team: 1 }).ico(0.18, TEAM, { x: -0.4, y: 2.5, z: 0.6, team: 1 }).ico(0.18, TEAM, { x: -0.3, y: 2.4, z: -0.65, team: 1 })
  .cyl(0.12, 0.25, 1.0, 5, F.root, { x: 0.6, y: 0.3, z: 0.4, rz: 0.8, rx: 0.4 }).cyl(0.12, 0.25, 1.0, 5, F.root, { x: -0.6, y: 0.3, z: 0.4, rz: -0.8, rx: 0.4 })
  .cyl(0.12, 0.25, 1.0, 5, F.root, { x: 0.6, y: 0.3, z: -0.4, rz: 0.8, rx: -0.4 }).cyl(0.12, 0.25, 1.0, 5, F.root, { x: -0.6, y: 0.3, z: -0.4, rz: -0.8, rx: -0.4 })
  .ico(0.12, '#ffe58a', { x: 0.45, y: 1.6, z: 0.15 }).ico(0.12, '#ffe58a', { x: 0.45, y: 1.6, z: -0.15 });

U.a_worker = () => new Builder()
  .cone(0.16, 0.45, 6, F.marble, { y: 0.22 })
  .ico(0.11, F.skin, { y: 0.52 })
  .box(0.08, 0.03, 0.55, TEAM, { x: -0.05, y: 0.38, z: 0.25, rx: 0.4, team: 1 }).box(0.08, 0.03, 0.55, TEAM, { x: -0.05, y: 0.38, z: -0.25, rx: -0.4, team: 1 })
  .box(0.22, 0.02, 0.4, F.wing, { x: -0.1, y: 0.4, z: 0.3, rx: 0.4 }).box(0.22, 0.02, 0.4, F.wing, { x: -0.1, y: 0.4, z: -0.3, rx: -0.4 })
  .box(0.16, 0.16, 0.16, F.gold, { x: 0.05, y: 0.05 });

U.a_melee = () => new Builder()
  .cyl(0.18, 0.24, 0.5, 6, F.marble, { y: 0.4 })
  .cyl(0.25, 0.25, 0.1, 6, TEAM, { y: 0.55, team: 1 })
  .ico(0.13, F.skin, { y: 0.78 })
  .cone(0.15, 0.25, 6, F.gold, { y: 0.95 })
  .box(0.04, 1.1, 0.04, F.wood, { x: 0.25, y: 0.6, z: 0.2 })
  .cone(0.06, 0.22, 4, F.gold, { x: 0.25, y: 1.25, z: 0.2 })
  .cyl(0.22, 0.22, 0.05, 8, F.gold, { x: 0.18, y: 0.5, z: -0.24, rx: Math.PI / 2 })
  .box(0.1, 0.18, 0.1, F.stone, { y: 0.08, z: 0.08 }).box(0.1, 0.18, 0.1, F.stone, { y: 0.08, z: -0.08 });

U.a_ranged = () => new Builder()
  .cyl(0.14, 0.2, 0.46, 6, F.marble, { y: 0.36 })
  .cyl(0.21, 0.21, 0.08, 6, TEAM, { y: 0.5, team: 1 })
  .ico(0.12, F.skin, { y: 0.7 })
  .tor(0.32, 0.025, F.gold, { x: 0.22, y: 0.55, ry: Math.PI / 2, sx: 0.5 })
  .box(0.08, 0.3, 0.08, F.cloth, { x: -0.2, y: 0.55, rz: 0.3 })
  .box(0.1, 0.16, 0.1, F.stone, { y: 0.08, z: 0.08 }).box(0.1, 0.16, 0.1, F.stone, { y: 0.08, z: -0.08 });

U.a_light = () => new Builder()
  .cone(0.18, 0.8, 5, F.marble, { rz: -Math.PI / 2 })
  .box(0.4, 0.03, 1.4, F.wing, { x: -0.05, y: 0.04 })
  .box(0.3, 0.035, 0.6, TEAM, { x: -0.08, y: 0.05, team: 1 })
  .cone(0.06, 0.2, 4, F.gold, { x: 0.45, rz: -Math.PI / 2 })
  .box(0.3, 0.02, 0.5, F.wing, { x: -0.42, y: 0.03 });

U.a_caster = () => new Builder()
  .oct(0.35, F.sky, { y: 0.1, sy: 1.5 })
  .tor(0.45, 0.04, F.gold, { y: 0.1, rx: Math.PI / 2 })
  .tor(0.38, 0.04, TEAM, { y: 0.1, ry: Math.PI / 2, team: 1 })
  .box(0.5, 0.03, 0.9, F.wing, { x: -0.2, y: 0.3, z: 0.4, rx: -0.5 }).box(0.5, 0.03, 0.9, F.wing, { x: -0.2, y: 0.3, z: -0.4, rx: 0.5 })
  .ico(0.12, '#e8fbff', { y: 0.65 });

U.a_heavy = () => new Builder()
  .ico(0.38, F.gold, { sx: 1.7, sy: 0.9 })
  .ico(0.2, F.cloth, { x: 0.65, y: 0.2 })
  .cone(0.07, 0.25, 4, F.dark, { x: 0.88, y: 0.18, rz: -Math.PI / 2 })
  .box(0.6, 0.04, 1.3, F.wing, { x: -0.05, y: 0.25, z: 0.65, rx: -0.35 }).box(0.6, 0.04, 1.3, F.wing, { x: -0.05, y: 0.25, z: -0.65, rx: 0.35 })
  .box(0.45, 0.05, 0.7, TEAM, { x: -0.05, y: 0.28, z: 0.45, rx: -0.35, team: 1 }).box(0.45, 0.05, 0.7, TEAM, { x: -0.05, y: 0.28, z: -0.45, rx: 0.35, team: 1 })
  .cone(0.15, 0.5, 4, F.gold, { x: -0.7, y: 0.05, rz: Math.PI / 2 });

U.a_elite = () => new Builder()
  .ico(0.7, F.marble, { sx: 2.2, sy: 0.6, sz: 1.0 }, 1)
  .dome(0.55, F.gold, { y: 0.25 })
  .cone(0.08, 0.9, 5, F.gold, { y: 0.9 })
  .box(1.2, 0.06, 2.6, F.wing, { x: -0.3, y: 0.05 })
  .box(0.9, 0.08, 1.6, TEAM, { x: -0.3, y: 0.08, team: 1 })
  .cyl(0.1, 0.1, 0.8, 6, F.sky, { x: 1.4, y: -0.05, z: 0.3, rz: Math.PI / 2 }).cyl(0.1, 0.1, 0.8, 6, F.sky, { x: 1.4, y: -0.05, z: -0.3, rz: Math.PI / 2 })
  .ico(0.2, '#e8fbff', { x: -1.4, y: 0.1 });

U.e_ram = () => new Builder()
  .ico(0.55, '#4a3a5c', { y: 0.5, sx: 1.5, sy: 0.75, sz: 1.0 }, 1)
  .ico(0.35, TEAM, { x: -0.2, y: 0.78, sx: 1.3, sy: 0.5, team: 1 })
  .cone(0.18, 0.7, 5, F.root, { x: 0.95, y: 0.55, rz: -Math.PI / 2 })
  .ico(0.28, '#3b2f48', { x: 0.65, y: 0.5 })
  .cyl(0.04, 0.06, 0.45, 4, F.bark, { x: 0.3, y: 0.15, z: 0.4, rx: 0.5 }).cyl(0.04, 0.06, 0.45, 4, F.bark, { x: -0.3, y: 0.15, z: 0.4, rx: 0.5 })
  .cyl(0.04, 0.06, 0.45, 4, F.bark, { x: 0.3, y: 0.15, z: -0.4, rx: -0.5 }).cyl(0.04, 0.06, 0.45, 4, F.bark, { x: -0.3, y: 0.15, z: -0.4, rx: -0.5 })
  .ico(0.06, '#d6f57a', { x: 0.82, y: 0.62, z: 0.14 }).ico(0.06, '#d6f57a', { x: 0.82, y: 0.62, z: -0.14 });

// ---------------- CAPITANES ----------------
U.f_hero = () => new Builder()
  .box(0.5, 0.55, 0.42, F.iron, { y: 0.55 })
  .box(0.56, 0.16, 0.48, TEAM, { y: 0.78, team: 1 })
  .box(0.24, 0.3, 0.6, F.brass, { y: 0.82 })
  .ico(0.16, F.skin, { y: 1.05 })
  .cyl(0.2, 0.22, 0.12, 8, F.dark, { y: 1.18 }).cyl(0.12, 0.12, 0.22, 8, F.dark, { y: 1.3 })
  .box(0.08, 0.7, 0.5, TEAM, { x: -0.3, y: 0.75, team: 1 })
  .cyl(0.07, 0.07, 0.75, 6, F.dark, { x: 0.35, y: 0.72, z: 0.24, rz: Math.PI / 2 })
  .cyl(0.12, 0.1, 0.2, 6, F.glow, { x: 0.7, y: 0.72, z: 0.24, rz: Math.PI / 2 })
  .box(0.14, 0.32, 0.14, F.dark, { y: 0.16, z: 0.12 }).box(0.14, 0.32, 0.14, F.dark, { y: 0.16, z: -0.12 });

U.e_hero = () => new Builder()
  .cone(0.36, 0.95, 7, '#4d6b3a', { y: 0.48 })
  .cone(0.4, 0.3, 7, TEAM, { y: 0.55, team: 1 })
  .ico(0.16, '#c9a47a', { y: 1.02 })
  .cone(0.07, 0.4, 4, F.bark, { x: 0.08, y: 1.25, z: 0.12, rx: 0.5 }).cone(0.07, 0.4, 4, F.bark, { x: 0.08, y: 1.25, z: -0.12, rx: -0.5 })
  .cyl(0.04, 0.05, 1.35, 5, F.bark, { x: 0.32, y: 0.68, z: 0.2 })
  .ico(0.14, '#d6f57a', { x: 0.32, y: 1.42, z: 0.2 })
  .ico(0.08, F.petal, { x: -0.2, y: 0.8, z: 0.25 }).ico(0.08, F.spore, { x: -0.2, y: 0.7, z: -0.25 });

U.a_hero = () => new Builder()
  .cone(0.22, 0.7, 7, F.marble, { y: 0.1 })
  .cyl(0.24, 0.24, 0.1, 8, TEAM, { y: 0.28, team: 1 })
  .ico(0.15, F.skin, { y: 0.58 })
  .tor(0.22, 0.03, F.gold, { y: 0.82, rx: Math.PI / 2 })
  .box(0.5, 0.04, 1.5, F.wing, { x: -0.18, y: 0.45, z: 0.75, rx: -0.45 }).box(0.5, 0.04, 1.5, F.wing, { x: -0.18, y: 0.45, z: -0.75, rx: 0.45 })
  .box(0.36, 0.05, 0.9, TEAM, { x: -0.15, y: 0.47, z: 0.5, rx: -0.45, team: 1 }).box(0.36, 0.05, 0.9, TEAM, { x: -0.15, y: 0.47, z: -0.5, rx: 0.45, team: 1 })
  .cyl(0.03, 0.03, 1.1, 5, F.gold, { x: 0.28, y: 0.35, rz: 0.25 })
  .oct(0.1, F.sky, { x: 0.42, y: 0.9 });

// ---------------- NEUTRALES ----------------
U.n_golem = () => new Builder()
  .dode(0.5, '#6f6a7c', { y: 0.75, sy: 1.1, jitter: 0.2 })
  .dode(0.28, '#7d7890', { y: 1.35, jitter: 0.2 })
  .oct(0.08, '#ff9a4a', { x: 0.24, y: 1.38, z: 0.1 }).oct(0.08, '#ff9a4a', { x: 0.24, y: 1.38, z: -0.1 })
  .dode(0.25, '#5d586b', { x: 0.1, y: 0.75, z: 0.55 }).dode(0.25, '#5d586b', { x: 0.1, y: 0.75, z: -0.55 })
  .dode(0.22, '#5d586b', { y: 0.2, z: 0.25 }).dode(0.22, '#5d586b', { y: 0.2, z: -0.25 })
  .oct(0.12, '#c9b4ff', { x: -0.2, y: 1.1, z: 0.3, sy: 2 }).oct(0.12, '#c9b4ff', { x: -0.3, y: 1.0, z: -0.2, sy: 2 });

U.n_sentinel = () => new Builder()
  .cyl(0.35, 0.45, 0.3, 6, '#5d586b', { y: 0.15 })
  .oct(0.3, '#e0476a', { y: 1.0, sy: 2.6 })
  .oct(0.12, '#8a2a45', { x: 0.3, y: 0.7, sy: 2 }).oct(0.12, '#8a2a45', { x: -0.25, y: 0.6, z: 0.2, sy: 2 }).oct(0.12, '#8a2a45', { x: -0.1, y: 0.6, z: -0.3, sy: 2 })
  .ico(0.14, '#ffb36b', { y: 1.05 })
  .tor(0.4, 0.04, '#d8b46a', { y: 1.1, rx: Math.PI / 2 });

U.n_titan = () => new Builder()
  .dode(0.85, '#5d6b78', { y: 1.4, sx: 1.1, sy: 1.2, jitter: 0.2 })
  .dode(0.42, '#6f7f8c', { x: 0.2, y: 2.35, jitter: 0.2 })
  .oct(0.13, '#6ff0e6', { x: 0.55, y: 2.4, z: 0.15 }).oct(0.13, '#6ff0e6', { x: 0.55, y: 2.4, z: -0.15 })
  .dode(0.45, '#4f5c68', { x: 0.25, y: 1.3, z: 0.95 }).dode(0.45, '#4f5c68', { x: 0.25, y: 1.3, z: -0.95 })
  .dode(0.38, '#4f5c68', { x: 0.55, y: 0.75, z: 1.0 }).dode(0.38, '#4f5c68', { x: 0.55, y: 0.75, z: -1.0 })
  .dode(0.36, '#4f5c68', { y: 0.35, z: 0.45 }).dode(0.36, '#4f5c68', { y: 0.35, z: -0.45 })
  .oct(0.22, '#6ff0e6', { x: -0.3, y: 2.0, z: 0.45, sy: 2.4 }).oct(0.22, '#6ff0e6', { x: -0.45, y: 1.9, z: -0.3, sy: 2.4 }).oct(0.18, '#6ff0e6', { x: -0.6, y: 1.6, sy: 2.2 });

// ---------------- EDIFICIOS ----------------
function style(f) {
  if (f === 'forja') return { wall: F.iron, wall2: F.steel, roof: '#5a3b2a', trim: F.brass, glow: F.glow, base: '#5b5a5e' };
  if (f === 'espesura') return { wall: F.bark, wall2: '#8a6440', roof: F.leaf, trim: F.moss, glow: '#d6f57a', base: '#5c4630' };
  return { wall: F.marble, wall2: F.stone, roof: F.gold, trim: F.gold, glow: F.sky, base: '#c9c3b2' };
}

function roof(b, f, w, d, y, h, S, o = {}) {
  if (f === 'forja') b.box(w + 0.15, h * 0.35, d + 0.15, S.roof, { y: y + h * 0.17, ...o }).box(w * 0.7, h * 0.3, d * 0.7, S.roof, { y: y + h * 0.5, ...o });
  else if (f === 'espesura') b.ico(Math.max(w, d) * 0.62, S.roof, { y: y + h * 0.25, sy: 0.6, ...o });
  else b.dome(Math.min(w, d) * 0.52, S.roof, { y, ...o });
}

function pillar(b, f, x, z, h, S, r = 0.18) {
  if (f === 'forja') b.box(r * 2, h, r * 2, S.wall2, { x, y: h / 2, z });
  else if (f === 'espesura') b.cyl(r * 0.7, r * 1.3, h, 5, S.wall, { x, y: h / 2, z });
  else b.cyl(r, r, h, 8, S.wall, { x, y: h / 2, z }).box(r * 2.6, 0.12, r * 2.6, S.trim, { x, y: h, z });
}

function banner(b, x, z, h) {
  b.box(0.06, h, 0.06, F.dark, { x, y: h / 2, z }).box(0.04, 0.5, 0.4, TEAM, { x, y: h - 0.3, z: z + 0.22, team: 1 });
}

const BLD = {};

BLD.core = (f) => {
  const S = style(f), b = new Builder();
  b.box(4.8, 0.35, 4.8, S.base, { y: 0.17 });
  if (f === 'forja') {
    b.box(3.6, 1.8, 3.6, S.wall, { y: 1.25 }).box(3.7, 0.25, 3.7, TEAM, { y: 2.2, team: 1 })
      .box(2.4, 1.4, 2.4, S.wall2, { y: 2.9 })
      .cyl(0.32, 0.4, 2.6, 8, S.wall, { x: -1.3, y: 3.0, z: -1.3 }).cyl(0.32, 0.4, 2.2, 8, S.wall, { x: 1.3, y: 2.8, z: -1.3 })
      .tor(0.4, 0.07, S.trim, { x: -1.3, y: 4.2, z: -1.3, rx: Math.PI / 2 })
      .box(1.2, 0.6, 0.1, S.glow, { x: 1.85, y: 1.2 }).box(0.1, 0.6, 1.2, S.glow, { x: 0, y: 1.2, z: 1.85 })
      .box(0.8, 0.8, 0.8, S.trim, { y: 3.9, ry: 0.78 });
  } else if (f === 'espesura') {
    b.cyl(1.1, 1.8, 3.4, 7, S.wall, { y: 1.9 })
      .ico(2.4, S.roof, { y: 4.4, sy: 0.7 }, 1).ico(1.4, S.trim, { x: 0.9, y: 5.0, z: 0.6 }, 0)
      .ico(0.35, TEAM, { x: 1.9, y: 4.2, team: 1 }).ico(0.35, TEAM, { x: -1.6, y: 4.6, z: 1, team: 1 }).ico(0.35, TEAM, { x: -0.6, y: 4.4, z: -2, team: 1 })
      .cyl(0.25, 0.5, 2.0, 5, F.root, { x: 1.6, y: 0.5, z: 1.2, rz: 0.9, rx: 0.5 }).cyl(0.25, 0.5, 2.0, 5, F.root, { x: -1.6, y: 0.5, z: -1.2, rz: -0.9, rx: -0.5 })
      .cyl(0.25, 0.5, 2.0, 5, F.root, { x: 1.4, y: 0.5, z: -1.4, rz: 0.9, rx: -0.5 })
      .ico(0.5, S.glow, { x: 1.2, y: 1.0, z: 0 });
  } else {
    b.box(4.0, 0.5, 4.0, S.wall2, { y: 0.55 }).box(3.4, 0.4, 3.4, S.wall2, { y: 0.95 });
    for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4], [0, -1.6], [0, 1.6], [-1.6, 0], [1.6, 0]]) pillar(b, f, x, z, 2.6, S, 0.18);
    b.cyl(1.8, 1.8, 0.3, 10, S.wall, { y: 3.2 }).cyl(1.85, 1.85, 0.12, 10, TEAM, { y: 3.4, team: 1 })
      .dome(1.6, S.roof, { y: 3.35 }).cone(0.18, 1.6, 6, S.trim, { y: 5.6 })
      .oct(0.45, S.glow, { y: 2.0, sy: 1.6 });
  }
  return b.build();
};

BLD.house = (f) => {
  const S = style(f), b = new Builder();
  if (f === 'espesura') {
    b.cyl(0.3, 0.45, 0.8, 5, S.wall, { y: 0.4 }).dome(0.85, '#c96a4a', { y: 0.7, sy: 0.8 })
      .ico(0.12, '#f6e7c8', { x: 0.4, y: 1.1, z: 0.3 }).ico(0.1, '#f6e7c8', { x: -0.3, y: 1.2, z: -0.4 })
      .cone(0.3, 0.1, 6, TEAM, { y: 1.42, team: 1 });
  } else {
    b.box(1.6, 0.9, 1.5, S.wall2, { y: 0.45 });
    roof(b, f, 1.6, 1.5, 0.9, 0.9, S);
    b.box(0.3, 0.5, 0.06, S.glow, { x: 0.3, y: 0.4, z: 0.76 });
    banner(b, -0.65, 0.6, 1.8);
  }
  return b.build();
};

BLD.barracks = (f) => {
  const S = style(f), b = new Builder();
  b.box(3.8, 0.25, 3.8, S.base, { y: 0.12 });
  if (f === 'espesura') {
    b.ico(1.5, S.wall, { y: 0.9, sx: 1.3, sy: 0.7 }, 1).cone(0.6, 1.2, 5, S.trim, { x: 0.8, y: 1.9 }).cone(0.5, 1.0, 5, S.trim, { x: -0.8, y: 1.8, z: 0.5 })
      .ico(0.3, TEAM, { x: 0.8, y: 2.6, team: 1 }).ico(0.3, TEAM, { x: -0.8, y: 2.4, z: 0.5, team: 1 })
      .box(0.1, 0.8, 1.0, '#251a10', { x: 1.9, y: 0.6 });
  } else {
    b.box(3.2, 1.4, 2.6, S.wall, { y: 0.95 });
    roof(b, f, 3.2, 2.6, 1.65, 1.1, S);
    b.box(0.1, 1.0, 1.0, '#251a10', { x: 1.62, y: 0.75 }).box(0.12, 0.25, 1.4, TEAM, { x: 1.63, y: 1.5, team: 1 });
    banner(b, 1.6, 1.5, 2.8); banner(b, 1.6, -1.5, 2.8);
    if (f === 'alados') for (const z of [-1.1, 0, 1.1]) pillar(b, f, 1.7, z, 1.6, S, 0.12);
  }
  return b.build();
};

BLD.workshop = (f) => {
  const S = style(f), b = new Builder();
  b.box(3.8, 0.25, 3.8, S.base, { y: 0.12 });
  if (f === 'forja') {
    b.box(3.0, 1.8, 3.0, S.wall, { y: 1.15 }).box(3.1, 0.2, 3.1, TEAM, { y: 2.1, team: 1 })
      .cyl(0.3, 0.35, 2.5, 8, S.wall2, { x: -1.0, y: 3.0, z: -1.0 }).cyl(0.25, 0.3, 2.0, 8, S.wall2, { x: -0.2, y: 2.8, z: -1.1 })
      .tor(0.8, 0.15, S.trim, { x: 0.5, y: 2.6, z: 0.4, rx: Math.PI / 2 })
      .box(0.1, 1.2, 1.6, S.glow, { x: 1.52, y: 0.9 })
      .box(0.1, 2.4, 0.1, F.dark, { x: 1.4, y: 2.4, z: 1.2 }).box(1.6, 0.1, 0.1, F.dark, { x: 0.7, y: 3.6, z: 1.2 });
  } else if (f === 'espesura') {
    b.ico(1.6, '#3f2f22', { y: 0.6, sy: 0.6 }, 0).cyl(0.5, 0.9, 2.2, 6, S.wall, { y: 1.4, z: -0.6 })
      .ico(1.2, S.roof, { y: 2.8, z: -0.6, sy: 0.6 }).box(0.1, 0.9, 1.2, S.glow, { x: 1.4, y: 0.6 })
      .cone(0.2, 1.1, 4, F.petal, { x: 1.2, y: 1.6, z: 1.0, rz: -0.5 }).cone(0.2, 1.1, 4, F.petal, { x: -1.2, y: 1.6, z: 1.0, rz: 0.5 })
      .ico(0.28, TEAM, { y: 3.3, z: -0.6, team: 1 });
  } else {
    b.box(3.2, 0.4, 3.2, S.wall2, { y: 0.45 });
    for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) pillar(b, f, x, z, 2.4, S, 0.2);
    b.box(3.2, 0.3, 3.2, S.wall, { y: 2.6 }).cone(2.1, 1.3, 4, S.roof, { y: 3.4, ry: Math.PI / 4 }).box(3.3, 0.12, 3.3, TEAM, { y: 2.8, team: 1 })
      .ico(0.5, S.glow, { y: 1.3 });
  }
  return b.build();
};

BLD.airfield = (f) => {
  const S = style(f), b = new Builder();
  b.box(3.8, 0.3, 3.8, S.base, { y: 0.15 }).cyl(1.5, 1.5, 0.12, 12, S.wall2, { y: 0.35 }).tor(1.25, 0.06, TEAM, { y: 0.42, rx: Math.PI / 2, team: 1 });
  if (f === 'forja') {
    b.box(1.0, 2.6, 1.0, S.wall, { x: -1.4, y: 1.3, z: -1.4 }).box(1.4, 0.5, 1.4, S.wall2, { x: -1.4, y: 2.8, z: -1.4 })
      .box(0.1, 0.4, 0.8, S.glow, { x: -0.9, y: 2.8, z: -1.4 })
      .ico(0.7, F.cloth, { x: 1.2, y: 3.0, z: -1.2, sx: 1.5, sy: 0.6 }).box(0.04, 2.4, 0.04, F.dark, { x: 1.2, y: 1.4, z: -1.2 });
  } else if (f === 'espesura') {
    b.cyl(0.4, 0.7, 2.6, 6, S.wall, { x: -1.3, y: 1.3, z: -1.3 }).ico(1.0, '#c9a24a', { x: -1.3, y: 2.8, z: -1.3, sy: 1.2 }, 0)
      .ico(0.3, '#1d1208', { x: -0.6, y: 2.8, z: -1.0 }).ico(0.25, TEAM, { x: -1.3, y: 3.8, z: -1.3, team: 1 });
  } else {
    pillar(b, f, -1.4, -1.4, 3.2, S, 0.22); pillar(b, f, 1.4, -1.4, 3.2, S, 0.22);
    b.box(3.4, 0.2, 0.6, S.trim, { y: 3.3, z: -1.4 }).box(0.04, 0.9, 0.9, TEAM, { y: 2.7, z: -1.4, team: 1 })
      .box(1.6, 0.06, 0.5, F.wing, { y: 3.6, z: -1.4, rz: 0.15 });
  }
  return b.build();
};

BLD.tower = (f) => {
  const S = style(f), b = new Builder();
  if (f === 'forja') {
    b.box(1.5, 0.4, 1.5, S.base, { y: 0.2 }).cyl(0.55, 0.7, 2.6, 6, S.wall, { y: 1.7 }).box(1.4, 0.4, 1.4, S.wall2, { y: 3.1 })
      .box(1.45, 0.12, 1.45, TEAM, { y: 2.85, team: 1 }).cyl(0.1, 0.12, 0.9, 6, F.dark, { x: 0.6, y: 3.4, rz: Math.PI / 2 }).box(0.3, 0.2, 0.3, S.glow, { y: 3.4 });
  } else if (f === 'espesura') {
    b.cyl(0.3, 0.7, 3.0, 5, S.wall, { y: 1.5 }).ico(0.75, S.roof, { y: 3.2 }, 0)
      .cone(0.12, 1.0, 4, F.petal, { x: 0.5, y: 3.5, rz: -0.8 }).cone(0.12, 1.0, 4, F.petal, { x: -0.4, y: 3.6, z: 0.3, rz: 0.8 })
      .ico(0.22, TEAM, { y: 3.9, team: 1 });
  } else {
    b.box(1.5, 0.3, 1.5, S.wall2, { y: 0.15 }).cyl(0.35, 0.5, 3.4, 8, S.wall, { y: 1.9 }).cyl(0.5, 0.5, 0.15, 8, TEAM, { y: 3.0, team: 1 })
      .cone(0.4, 1.0, 8, S.trim, { y: 4.1 }).oct(0.25, S.glow, { y: 3.4 });
  }
  return b.build();
};

BLD.depot = (f) => {
  const S = style(f), b = new Builder();
  b.box(2.8, 0.25, 2.8, S.base, { y: 0.12 });
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) pillar(b, f, x, z, 1.6, S, 0.12);
  roof(b, f, 2.6, 2.6, 1.6, 0.6, S);
  b.box(0.6, 0.6, 0.6, F.wood, { x: -0.4, y: 0.55, z: 0.3 }).box(0.5, 0.5, 0.5, F.wood, { x: 0.4, y: 0.5, z: -0.2, ry: 0.4 })
    .oct(0.22, '#6ff0e6', { x: 0.3, y: 0.55, z: 0.6 }).oct(0.2, '#b9a3ff', { x: -0.5, y: 0.5, z: -0.6 })
    .box(0.12, 0.2, 2.8, TEAM, { x: 1.35, y: 1.5, team: 1 });
  return b.build();
};

BLD.arsenal = (f) => {
  const S = style(f), b = new Builder();
  b.box(2.8, 0.25, 2.8, S.base, { y: 0.12 }).box(2.2, 1.4, 2.0, S.wall, { y: 0.95, z: -0.3 });
  roof(b, f, 2.2, 2.0, 1.65, 0.9, S, { z: -0.3 });
  b.box(0.5, 0.35, 0.3, F.dark, { x: 0.5, y: 0.45, z: 1.0 }).box(0.25, 0.25, 0.25, S.glow, { x: -0.5, y: 0.35, z: 1.0 })
    .box(2.25, 0.15, 2.05, TEAM, { y: 1.55, z: -0.3, team: 1 });
  if (f === 'forja') b.cyl(0.2, 0.25, 1.6, 6, S.wall2, { x: 0.8, y: 2.3, z: -0.8 });
  return b.build();
};

BLD.wall = (f) => {
  const S = style(f), b = new Builder();
  if (f === 'espesura') {
    b.cyl(0.38, 0.48, 0.9, 6, S.wall, { y: 0.45 }).cone(0.07, 0.5, 4, F.moss, { x: 0.2, y: 1.0, rz: -0.6 }).cone(0.07, 0.5, 4, F.moss, { x: -0.2, y: 1.0, z: 0.15, rz: 0.6 })
      .cone(0.07, 0.45, 4, TEAM, { y: 1.05, z: -0.2, rx: -0.6, team: 1 }).cone(0.06, 0.4, 4, F.root, { y: 0.9, z: 0.25, rx: 0.7 });
  } else if (f === 'alados') {
    b.box(0.98, 1.1, 0.98, S.wall, { y: 0.55 }).box(1.0, 0.14, 1.0, S.trim, { y: 1.12 }).box(0.5, 0.18, 0.5, TEAM, { y: 1.26, team: 1 });
  } else {
    b.box(0.98, 1.15, 0.98, S.wall, { y: 0.57 }).box(1.0, 0.1, 1.0, S.trim, { y: 0.9 })
      .box(0.3, 0.25, 0.3, S.wall2, { x: -0.3, y: 1.27, z: -0.3 }).box(0.3, 0.25, 0.3, S.wall2, { x: 0.3, y: 1.27, z: 0.3 }).box(0.3, 0.2, 0.3, TEAM, { x: 0.3, y: 1.25, z: -0.3, team: 1 });
  }
  return b.build();
};

// Puerta levadiza: dos postes y una hoja. Cerrada, la hoja está de pie entre los postes;
// abierta, cae al suelo como un puente. Orientación: la hoja cierra el paso a lo largo de X.
function gatePosts(b, f, S) {
  if (f === 'espesura') {
    for (const z of [-0.44, 0.44]) b.cyl(0.11, 0.17, 1.7, 5, F.root, { y: 0.85, z }).cone(0.06, 0.4, 4, F.moss, { y: 1.75, z, rz: 0.4 });
    b.cyl(0.05, 0.05, 1.0, 4, S.trim, { y: 1.62, rx: Math.PI / 2 });
  } else if (f === 'alados') {
    for (const z of [-0.44, 0.44]) b.box(0.2, 1.7, 0.16, S.wall, { y: 0.85, z }).box(0.26, 0.12, 0.22, S.trim, { y: 1.72, z });
    b.box(0.16, 0.12, 1.06, S.trim, { y: 1.62 });
  } else {
    for (const z of [-0.44, 0.44]) b.box(0.24, 1.75, 0.16, S.wall, { y: 0.87, z }).box(0.3, 0.16, 0.22, S.trim, { y: 1.75, z });
    b.box(0.18, 0.18, 1.06, S.wall2, { y: 1.62 }).cyl(0.06, 0.06, 1.0, 6, F.dark, { y: 1.5, rx: Math.PI / 2 });
  }
}
function gateLeaf(b, f, S, open) {
  const col = f === 'espesura' ? '#6b4a2b' : f === 'alados' ? F.marble : F.iron;
  // cerrada: hoja vertical con la bisagra abajo; abierta: girada 90° sobre la bisagra,
  // tumbada hacia +X (hace de pasarela). dx = grosor, dy = altura sobre el centro de la hoja.
  const leaf = (dx, dy, w, h, d, c, extra = {}) => {
    if (open) b.box(w, h, d, c, { x: 0.6 + dy, y: 0.08 + dx, z: extra.z || 0, rz: -Math.PI / 2, ...extra.o });
    else b.box(w, h, d, c, { x: dx, y: 0.66 + dy, z: extra.z || 0, ...extra.o });
  };
  leaf(0, 0, 0.1, 1.3, 0.8, col);
  if (f === 'forja') { for (const z of [-0.25, 0, 0.25]) leaf(0.06, 0, 0.04, 1.32, 0.06, F.steel, { z }); leaf(0.06, 0.35, 0.04, 0.08, 0.8, F.brass); leaf(0.06, -0.35, 0.04, 0.08, 0.8, F.brass); }
  else if (f === 'espesura') { leaf(0.06, 0.2, 0.04, 0.1, 0.82, F.moss); leaf(0.06, -0.3, 0.04, 0.1, 0.82, F.root); }
  else { leaf(0.06, 0, 0.03, 1.1, 0.12, F.gold); leaf(0.06, 0.45, 0.03, 0.1, 0.7, F.gold); }
  leaf(0.07, 0.15, 0.05, 0.28, 0.28, TEAM, { o: { team: 1 } });
  if (open) b.cyl(0.015, 0.015, 1.3, 4, F.dark, { x: 0.35, y: 0.85, z: 0.38, rz: 0.95 }).cyl(0.015, 0.015, 1.3, 4, F.dark, { x: 0.35, y: 0.85, z: -0.38, rz: 0.95 });
}
BLD.gate = (f) => { const S = style(f), b = new Builder(); gatePosts(b, f, S); gateLeaf(b, f, S, false); return b.build(); };
BLD.gate_open = (f) => { const S = style(f), b = new Builder(); gatePosts(b, f, S); gateLeaf(b, f, S, true); return b.build(); };

// Camino: losa plana (las unidades lo pisan). Muy pocos triángulos: puede haber cientos.
BLD.road = (f) => {
  const b = new Builder();
  if (f === 'forja') {
    b.box(1.0, 0.05, 1.0, '#4b4a4f', { y: 0.025, jitter: 0 });
    for (const [x, z, w] of [[-0.25, -0.25, 0.42], [0.25, -0.25, 0.42], [-0.25, 0.25, 0.42], [0.25, 0.25, 0.42]]) b.box(w, 0.05, w, '#7d7a80', { x, y: 0.06, z, jitter: 0.25 });
  } else if (f === 'espesura') {
    b.box(1.0, 0.04, 1.0, '#5b4630', { y: 0.02, jitter: 0 });
    b.box(0.7, 0.05, 0.7, '#7fae4f', { y: 0.05, ry: 0.4, jitter: 0.3 }).box(0.3, 0.06, 0.3, '#9bcc63', { x: 0.25, y: 0.06, z: -0.2, jitter: 0.3 });
  } else {
    b.box(1.0, 0.05, 1.0, F.gold, { y: 0.025, jitter: 0 }).box(0.9, 0.06, 0.9, '#e9e4d6', { y: 0.04, jitter: 0.08 });
  }
  return b.build();
};

// ---------------- RECURSOS / ENTORNO ----------------
export function crystalGeo(rich) {
  const b = new Builder();
  const n = rich ? 5 : 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random();
    const h = 0.6 + Math.random() * 0.7 + (i === 0 ? 0.5 : 0);
    b.oct(0.2, i === 0 ? '#bffaf5' : '#6ff0e6', { x: i ? Math.cos(a) * 0.22 : 0, z: i ? Math.sin(a) * 0.22 : 0, y: h * 0.5, sy: h * 2.4, rz: i ? Math.cos(a) * 0.3 : 0, rx: i ? Math.sin(a) * 0.3 : 0, jitter: 0.25 });
  }
  b.dode(0.28, '#5b5470', { y: 0.05, sy: 0.4 });
  return b.build();
}

export function mineralGeo() {
  const b = new Builder();
  b.dode(0.85, '#6a6378', { y: 0.35, sy: 0.7, jitter: 0.15 }).dode(0.55, '#7c7590', { x: 0.5, y: 0.25, z: 0.4, jitter: 0.15 }).dode(0.5, '#5d576b', { x: -0.55, y: 0.2, z: -0.3 });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1;
    b.oct(0.13, '#c9b4ff', { x: Math.cos(a) * 0.55, z: Math.sin(a) * 0.55, y: 0.6 + (i % 3) * 0.12, sy: 2.2, rz: Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5 });
  }
  return b.build();
}

export function faroGeo() {
  const b = new Builder();
  b.cyl(1.5, 1.7, 0.35, 8, '#9a93a6', { y: 0.17 }).cyl(1.2, 1.3, 0.25, 8, '#b5aebe', { y: 0.45 });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; b.box(0.3, 1.6, 0.3, '#8a8396', { x: Math.cos(a) * 1.0, y: 1.3, z: Math.sin(a) * 1.0 }); }
  b.cyl(0.35, 0.6, 3.2, 6, '#a7a0b3', { y: 2.0 }).cyl(0.8, 0.8, 0.2, 8, '#d8b46a', { y: 3.65 });
  return b.build();
}

export function treeGeo(kind) {
  const b = new Builder();
  if (kind === 0) b.cyl(0.07, 0.1, 0.5, 5, '#6b4a2f', { y: 0.25 }).cone(0.45, 0.9, 6, '#3f8a52', { y: 0.85 }).cone(0.33, 0.7, 6, '#4fa362', { y: 1.3 });
  else if (kind === 1) b.cyl(0.07, 0.1, 0.6, 5, '#7a5634', { y: 0.3 }).ico(0.5, '#5aa84a', { y: 0.95 }, 0).ico(0.32, '#78c060', { x: 0.2, y: 1.2, z: 0.1 }, 0);
  else if (kind === 2) b.dode(0.35, '#8b8598', { y: 0.15, sy: 0.6, jitter: 0.2 }).dode(0.2, '#9d97aa', { x: 0.3, y: 0.1, z: 0.1 });
  else if (kind === 3) b.cyl(0.05, 0.07, 0.4, 5, '#d8d2c4', { y: 0.2 }).ico(0.28, '#f2b6c8', { y: 0.55 }, 0).ico(0.2, '#f7c9d6', { x: 0.15, y: 0.7 }, 0);
  else for (let i = 0; i < 4; i++) { const a = i * 1.7; b.cone(0.05, 0.32 + (i % 2) * 0.12, 3, i % 2 ? '#7fbf5a' : '#5e9e48', { x: Math.cos(a) * 0.12, y: 0.16, z: Math.sin(a) * 0.12, rz: Math.cos(a) * 0.25, rx: Math.sin(a) * 0.25 }); }
  return b.build();
}

// ---------------- API ----------------
const cache = new Map();
export function unitGeo(model) {
  if (!cache.has('u' + model)) cache.set('u' + model, (U[model] || U.f_worker)().build());
  return cache.get('u' + model);
}
export function buildingGeo(faction, type) {
  const k = 'b' + faction + type;
  if (!cache.has(k)) cache.set(k, (BLD[type] || BLD.house)(faction));
  return cache.get(k);
}

// Material con color de equipo por instancia (teamMask) y niebla de guerra
export function makeTeamMaterial(fogUniforms, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0.05, ...opts });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float teamMask;\nvarying float vTeam;\nvarying vec2 vFogW;')
      .replace('#include <color_vertex>', `
        #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
          vColor = vec4(1.0);
          vec3 baseC = color.rgb;
          #ifdef USE_INSTANCING_COLOR
            vColor.rgb = mix(baseC, instanceColor.rgb * (0.75 + 0.25 * baseC.r), teamMask);
          #else
            vColor.rgb = baseC;
          #endif
        #endif
        vTeam = teamMask;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 fwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fwp = instanceMatrix * fwp;
        #endif
        fwp = modelMatrix * fwp;
        vFogW = fwp.xz;`);
    if (fogUniforms) {
      Object.assign(sh.uniforms, fogUniforms);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D fogTex;\nuniform float fogSize;\nvarying vec2 vFogW;\nvarying float vTeam;')
        .replace('#include <dithering_fragment>', FOG_FRAG + '\n#include <dithering_fragment>');
    } else {
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFogW;\nvarying float vTeam;');
    }
  };
  return mat;
}

export const FOG_FRAG = `
  {
    float fv = texture2D(fogTex, vFogW / fogSize).r;
    float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 fogged = mix(vec3(lum) * vec3(0.55, 0.6, 0.85), gl_FragColor.rgb, 0.35) * 0.55;
    vec3 unexplored = vec3(0.04, 0.05, 0.12) + lum * 0.06;
    vec3 c = fv < 0.5 ? mix(unexplored, fogged, fv * 2.0) : mix(fogged, gl_FragColor.rgb, (fv - 0.5) * 2.0);
    gl_FragColor.rgb = c;
  }`;

// Aplica niebla de guerra a un material estándar cualquiera
export function addFog(mat, fogUniforms) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, fogUniforms);
    if (!sh.vertexShader.includes('vFogW')) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFogW;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 fwp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            fwp = instanceMatrix * fwp;
          #endif
          fwp = modelMatrix * fwp;
          vFogW = fwp.xz;`);
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D fogTex;\nuniform float fogSize;\nvarying vec2 vFogW;')
      .replace('#include <dithering_fragment>', FOG_FRAG + '\n#include <dithering_fragment>');
  };
  return mat;
}

// ---------------- ICONOS (render de los modelos) ----------------
export function renderIcons(list, colorHex = '#4f8fe8') {
  // list: [{key, geo, scale, air}]
  const size = 128;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(size, size);
  r.setPixelRatio(1);
  r.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#4a3f5a', 1.6));
  const d = new THREE.DirectionalLight('#fff3dc', 2.4); d.position.set(3, 5, 4); scene.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const mat = makeTeamMaterial(null);
  const out = {};
  for (const it of list) {
    const geo = it.geo;
    const mesh = new THREE.InstancedMesh(geo, mat, 1);
    mesh.setColorAt(0, new THREE.Color(colorHex));
    mesh.setMatrixAt(0, new THREE.Matrix4().makeRotationY(-0.6));
    scene.add(mesh);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const c = new THREE.Vector3(); bb.getCenter(c);
    const sz = bb.getSize(new THREE.Vector3()).length();
    cam.position.set(c.x + sz * 1.15, c.y + sz * 0.95, c.z + sz * 1.45);
    cam.lookAt(c);
    r.render(scene, cam);
    out[it.key] = r.domElement.toDataURL();
    scene.remove(mesh);
    mesh.dispose();
  }
  r.dispose();
  r.forceContextLoss?.();
  return out;
}
