// =====================================================================
//  DUELO - Arena: dibuja un mapa (lista de cajas) con el estilo de su
//  facción. Las cajas usan un shader con patrones procedurales por
//  material (ladrillo, chapa remachada, tablones, cestería, mármol
//  veteado, tejas), bisel iluminado y sombra de contacto. Debajo de cada
//  islote, panza de roca con cristales; encima, hierba. Las plataformas
//  de salto enseñan su trayectoria con un arco de puntos.
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M } from '../../../shared/duel/map.js';
import { MV } from '../../../shared/duel/move.js';
import { WEAPONS } from '../../../shared/duel/weapons.js';
import { weaponGeometry, propMaterial } from './models.js';

export const DUEL_THEMES = {
  forja: {
    idx: 0, pal: ['#7a8a4a', '#5a4a44', '#9a4f38', '#c9944a', '#5b6070', '#4b5163', '#6e4a2e', '#ffb347', '#3d4250', '#ff7a2a'],
    sky: ['#2e2a5e', '#f08a5a', '#ffd29a'], fog: '#e8a27c', near: 85, far: 320, sun: '#ffc08a', sunI: 3.3, sunOff: [-60, 45, 30], hemi: ['#ffe2c4', '#4a2a36', 0.95],
    clouds: ['#ffd6b0', '#7a5068'], crystal: '#ff8a3a', grass: '#6f7f3e', motes: '#ffb347',
  },
  espesura: {
    idx: 1, pal: ['#4f9a3c', '#5a4632', '#8a6a44', '#c9a46a', '#9a7a4a', '#4a5a3a', '#5a3e28', '#c07bff', '#4f7e3c', '#9be36f'],
    sky: ['#2a6f8f', '#d6eca0', '#fff3c4'], fog: '#d4e6ae', near: 90, far: 340, sun: '#fff2c0', sunI: 2.9, sunOff: [-40, 60, 40], hemi: ['#e0f4c8', '#3a3a3a', 0.95],
    clouds: ['#f4f7d8', '#7d9a78'], crystal: '#c07bff', grass: '#4f9e3c', motes: '#d6f57a',
  },
  alados: {
    idx: 2, pal: ['#6fae4c', '#b0aa9e', '#ece9e0', '#e3bb5a', '#d9d3c4', '#c9c3b2', '#b89a70', '#9fd8ff', '#5a7fb0', '#9fd8ff'],
    sky: ['#1d55c0', '#acd8ff', '#f0f8ff'], fog: '#d2e6f8', near: 110, far: 420, sun: '#fffaf0', sunI: 2.9, sunOff: [-45, 55, 25], hemi: ['#cfe2ff', '#5a5f80', 0.9],
    clouds: ['#ffffff', '#9fb4d6'], crystal: '#9fd8ff', grass: '#5f9e42', motes: '#ffffff',
  },
};

// ---------- material de las cajas ----------
function boxMaterial(theme) {
  const T = DUEL_THEMES[theme];
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.05 });
  const uni = { uPal: { value: T.pal.map((c) => new THREE.Color(c)) }, uTheme: { value: T.idx }, uTime: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aMat; attribute vec3 aMin; attribute vec3 aMax;
        varying float vMat; varying vec3 vMin; varying vec3 vMax; varying vec3 vW; varying vec3 vNW;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vMat = aMat; vMin = aMin; vMax = aMax; vW = (modelMatrix * vec4(position, 1.0)).xyz; vNW = normal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uPal[10]; uniform int uTheme; uniform float uTime;
        varying float vMat; varying vec3 vMin; varying vec3 vMax; varying vec3 vW; varying vec3 vNW;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n21(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        float seam(float x, float w){ float f = fract(x); return 1.0 - smoothstep(0.0, w, min(f, 1.0 - f)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 n = normalize(vNW); vec3 p = vW;
        vec2 uv; vec2 e2;
        bool isTop = n.y > 0.5; bool isBot = n.y < -0.5;
        if (abs(n.y) > 0.5) { uv = p.xz; e2 = vec2(min(p.x - vMin.x, vMax.x - p.x), min(p.z - vMin.z, vMax.z - p.z)); }
        else if (abs(n.x) > 0.5) { uv = vec2(p.z, p.y); e2 = vec2(min(p.z - vMin.z, vMax.z - p.z), min(p.y - vMin.y, vMax.y - p.y)); }
        else { uv = vec2(p.x, p.y); e2 = vec2(min(p.x - vMin.x, vMax.x - p.x), min(p.y - vMin.y, vMax.y - p.y)); }
        float edge = min(e2.x, e2.y);
        int m = int(vMat + 0.5);
        vec3 col = uPal[m];
        float nz = n21(uv * 1.3) * 0.6 + n21(uv * 5.7) * 0.4;
        col *= 0.86 + nz * 0.26;
        if (m == 0) { // islote: hierba arriba, estratos de tierra y roca a los lados
          if (isTop) { col = mix(col * 0.78, col * 1.12, n21(uv * 0.7)); col = mix(col, col * 0.7, smoothstep(0.55, 0.9, n21(uv * 2.3)) * 0.5); }
          else { vec3 rock = uPal[1]; float st = seam(p.y * 1.4 + n21(uv * 0.8) * 0.8, 0.12);
            col = rock * (0.75 + 0.3 * n21(vec2(uv.x * 0.5, p.y * 3.0))) * (1.0 - st * 0.25);
            float lip = smoothstep(0.42, 0.12, vMax.y - p.y + n21(uv * 3.0) * 0.18); col = mix(col, uPal[0] * 0.9, lip); }
        } else if (m == 2) { // muros
          if (uTheme == 0) { float row = floor(uv.y / 0.3); float bx = uv.x / 0.62 + row * 0.5;
            float mort = max(seam(uv.y / 0.3, 0.09), seam(bx, 0.05)); col *= 0.82 + 0.3 * h21(vec2(floor(bx), row)); col = mix(col, vec3(0.32, 0.28, 0.27), mort * 0.8); }
          else if (uTheme == 1) { float pl = uv.x / 0.28; col *= 0.8 + 0.3 * h21(vec2(floor(pl), 3.0)); col *= 0.85 + 0.25 * n21(vec2(uv.x * 9.0, uv.y * 0.9));
            col = mix(col, col * 0.45, seam(pl, 0.06)); }
          else { float row = floor(uv.y / 0.6); float bx = uv.x / 1.2 + row * 0.5;
            float v = abs(sin(uv.x * 2.3 + uv.y * 1.1 + n21(uv * 1.5) * 5.0)); col = mix(col, vec3(0.62, 0.64, 0.7), smoothstep(0.06, 0.0, v) * 0.6);
            col = mix(col, col * 0.7, max(seam(uv.y / 0.6, 0.03), seam(bx, 0.015))); }
        } else if (m == 4) { // cajas
          float band = smoothstep(0.16, 0.12, edge);
          if (uTheme == 0) { col = mix(col, uPal[3] * 0.9, band); float rv = length(fract(uv * 2.0) - 0.5); col = mix(col, uPal[3], smoothstep(0.08, 0.05, rv) * 0.7 * (1.0 - band)); }
          else if (uTheme == 1) { float w = sin(uv.x * 22.0) * sin(uv.y * 22.0); col *= 0.82 + 0.25 * step(0.0, w); col = mix(col, uPal[6], band * 0.8); }
          else { col = mix(col, uPal[3], band * 0.85); }
        } else if (m == 5 || m == 3) { // chapa / remates
          float pn = max(seam(uv.x, 0.02), seam(uv.y, 0.02)); col = mix(col, col * 0.55, pn);
          if (uTheme == 0) { vec2 c = fract(uv) - 0.5; float rv = smoothstep(0.06, 0.03, length(abs(c) - 0.4)); col = mix(col, uPal[3] * 1.2, rv); }
          if (uTheme == 2 && m == 3) { col = mix(col, uPal[3], smoothstep(0.2, 0.15, abs(fract(p.y * 0.5) - 0.5))); }
        } else if (m == 6) { // madera / troncos
          col *= 0.75 + 0.35 * n21(vec2(uv.x * 7.0, uv.y * 0.6)); col = mix(col, col * 0.5, seam(uv.x / 0.3, 0.05) * (isTop ? 0.0 : 0.8));
          if (isTop) col = mix(col, col * 0.6, seam(length(uv - (vMin.xz + vMax.xz) * 0.5) * 3.0, 0.15) * 0.5);
        } else if (m == 8) { // tejado
          col *= 0.8 + 0.3 * seam(p.z * 2.6, 0.45); col = mix(col, col * 0.6, seam(p.x * 1.3 + floor(p.z * 2.6) * 0.5, 0.04));
        }
        // bisel: los cantos captan la luz
        float bev = 1.0 - smoothstep(0.0, 0.07, edge);
        col = mix(col, col * 1.32 + 0.05, bev * 0.55);
        // sombra de contacto en la base de las caras verticales
        if (!isTop && !isBot && m != 0) col *= mix(0.62, 1.0, smoothstep(0.0, 0.8, p.y - vMin.y));
        if (isBot) col *= 0.55;
        diffuseColor.rgb = col;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (m == 7) totalEmissiveRadiance += uPal[7] * (isTop ? (0.9 + 0.5 * sin(uTime * 5.0 - length(uv - (vMin.xz + vMax.xz) * 0.5) * 9.0)) : 0.35);
        if (m == 9) totalEmissiveRadiance += uPal[9] * 1.2;`);
  };
  mat.customProgramCacheKey = () => 'duelbox';
  mat.userData.uni = uni;
  return mat;
}

function boxGeometryFor(s) {
  const b = s.b;
  const g = new THREE.BoxGeometry(b[3] - b[0], b[4] - b[1], b[5] - b[2]).toNonIndexed();
  g.deleteAttribute('uv');
  g.translate((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
  const n = g.attributes.position.count;
  const mat = new Float32Array(n).fill(s.mat), mn = new Float32Array(n * 3), mx = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { mn.set([b[0], b[1], b[2]], i * 3); mx.set([b[3], b[4], b[5]], i * 3); }
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 1));
  g.setAttribute('aMin', new THREE.BufferAttribute(mn, 3));
  g.setAttribute('aMax', new THREE.BufferAttribute(mx, 3));
  return g;
}

function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export class ArenaView {
  constructor(root, map, quality = 1) {
    this.group = new THREE.Group();
    root.add(this.group);
    this.map = map;
    const T = DUEL_THEMES[map.theme];
    this.T = T;
    const R = rng(map.seed + 99);
    this.disposables = [];
    // ---- cajas ----
    this.mat = boxMaterial(map.theme);
    const geo = mergeGeometries(map.solids.map(boxGeometryFor), false);
    const mesh = new THREE.Mesh(geo, this.mat);
    mesh.castShadow = quality >= 1; mesh.receiveShadow = true;
    this.group.add(mesh);
    this.disposables.push(geo, this.mat);

    // ---- panzas de roca bajo los islotes, cristales colgantes ----
    const rock = [], glow = [];
    const rockCol = new THREE.Color(T.pal[1]);
    const paint = (g, c, k = 0.12) => { g = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); const n = g.attributes.position.count, col = new Float32Array(n * 3); const cc = new THREE.Color(c); for (let i = 0; i < n; i++) { const j = 1 - k + R() * k * 2; col[i * 3] = cc.r * j; col[i * 3 + 1] = cc.g * j; col[i * 3 + 2] = cc.b * j; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };
    for (const i of map.islands) {
      const r = Math.min(i.w, i.d) * 0.5, base = i.top - 2.2;
      const nCones = 2 + Math.floor(R() * 3);
      for (let k = 0; k < nCones; k++) {
        const rr = r * (0.55 + R() * 0.5), h = rr * (1.2 + R() * 1.4);
        const cx = i.cx + (R() - 0.5) * (i.w - rr * 1.2) * 0.6, cz = i.cz + (R() - 0.5) * (i.d - rr * 1.2) * 0.6;
        const g = new THREE.ConeGeometry(rr, h, 6 + Math.floor(R() * 3), 3);
        g.rotateX(Math.PI); g.rotateY(R() * 3); g.translate(cx, base - h / 2 + 0.3, cz);
        // abollar los anillos intermedios
        const pos = g.attributes.position;
        for (let v = 0; v < pos.count; v++) { const y = pos.getY(v); if (y < base - 0.2 && y > base - h + 0.2) { pos.setX(v, pos.getX(v) + (R() - 0.5) * rr * 0.25); pos.setZ(v, pos.getZ(v) + (R() - 0.5) * rr * 0.25); } }
        rock.push(paint(g, rockCol.clone().multiplyScalar(0.8 + R() * 0.3)));
      }
      // losas rectangulares bajo el islote (para que la caja no se vea "flotando")
      const slab = new THREE.BoxGeometry(i.w * 0.92, 1.6, i.d * 0.92); slab.translate(i.cx, base - 0.7, i.cz);
      rock.push(paint(slab, rockCol.clone().multiplyScalar(0.7)));
      // cristales colgantes
      const nc = 2 + Math.floor(R() * 4);
      for (let k = 0; k < nc; k++) {
        const g = new THREE.OctahedronGeometry(0.35 + R() * 0.6, 0); g.scale(0.6, 1.8, 0.6);
        g.translate(i.cx + (R() - 0.5) * i.w * 0.6, base - 1.5 - R() * r * 0.8, i.cz + (R() - 0.5) * i.d * 0.6);
        glow.push(paint(g, T.crystal, 0.05));
      }
    }
    if (rock.length) {
      const g = mergeGeometries(rock, false); g.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
      const rm = new THREE.Mesh(g, m); rm.receiveShadow = true; this.group.add(rm); this.disposables.push(g, m);
    }
    if (glow.length) {
      const g = mergeGeometries(glow, false);
      const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      this.group.add(new THREE.Mesh(g, m)); this.disposables.push(g, m);
    }

    // ---- hierba y detalles sobre los islotes ----
    const tufts = [];
    const blocked = (x, z, y) => map.solids.some((s) => s.b[4] > y + 0.05 && s.b[1] <= y + 0.05 && x > s.b[0] - 0.2 && x < s.b[3] + 0.2 && z > s.b[2] - 0.2 && z < s.b[5] + 0.2);
    const tuftGeo = new THREE.ConeGeometry(0.035, 0.17, 3); tuftGeo.translate(0, 0.085, 0);
    { const nn = tuftGeo.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0); } // se iluminan como el suelo
    for (const i of map.islands) {
      const n = Math.floor(i.w * i.d * (quality >= 1 ? 1.6 : 0.6));
      for (let k = 0; k < n; k++) {
        const x = i.x0 + 0.3 + R() * (i.w - 0.6), z = i.z0 + 0.3 + R() * (i.d - 0.6);
        if (blocked(x, z, i.top)) continue;
        tufts.push([x, i.top, z, R() * 6, 0.6 + R() * 0.9]);
      }
    }
    if (tufts.length) {
      const im = new THREE.InstancedMesh(tuftGeo, new THREE.MeshStandardMaterial({ color: T.grass, flatShading: true, roughness: 0.9 }), tufts.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
      tufts.forEach(([x, y, z, r, sc], k) => {
        m4.compose(p.set(x, y, z), q.setFromEuler(e.set((R() - 0.5) * 0.5, r, (R() - 0.5) * 0.5)), s.set(sc, sc * (0.6 + R() * 0.7), sc));
        im.setMatrixAt(k, m4); im.setColorAt(k, c.set(T.grass).multiplyScalar(1.0 + R() * 0.45));
      });
      this.group.add(im); this.disposables.push(tuftGeo, im.material);
    }

    // ---- decoración de props: humo de chimeneas, copas de árbol, capiteles ----
    const deco = [];
    const pm = propMaterial({ rough: 0.8, metal: 0.1 });
    this.disposables.push(pm);
    const addDeco = (geo, color, x, y, z, glowAmt = 0) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
      g.translate(x, y, z);
      const n = g.attributes.position.count, col = new Float32Array(n * 3), gl = new Float32Array(n).fill(glowAmt), cc = new THREE.Color(color);
      for (let v = 0; v < n; v++) { const j = 0.9 + R() * 0.2; col[v * 3] = cc.r * j; col[v * 3 + 1] = cc.g * j; col[v * 3 + 2] = cc.b * j; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
      deco.push(g);
    };
    this.smokes = [];
    for (const pr of map.props) {
      if (pr.k === 'chimney') {
        addDeco(new THREE.CylinderGeometry(pr.w * 0.62, pr.w * 0.55, 0.5, 8), '#c9944a', pr.x, pr.y + pr.h + 0.25, pr.z);
        addDeco(new THREE.CylinderGeometry(pr.w * 0.45, pr.w * 0.45, 0.1, 8), '#ff7a2a', pr.x, pr.y + pr.h + 0.52, pr.z, 1.2);
        this.smokes.push([pr.x, pr.y + pr.h + 0.6, pr.z]);
      } else if (pr.k === 'trunk') {
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; addDeco(new THREE.ConeGeometry(0.5, 1.6, 4), '#4a3424', pr.x + Math.cos(a) * pr.w * 0.6, pr.y + 0.6, pr.z + Math.sin(a) * pr.w * 0.6); }
        if (pr.h > 6) for (let k = 0; k < 5; k++) { const a = R() * Math.PI * 2, r = 1 + R() * 2; addDeco(new THREE.IcosahedronGeometry(1.6 + R() * 1.2, 0), k % 2 ? '#4f9e3c' : '#6fbf4c', pr.x + Math.cos(a) * r, pr.y + pr.h + 1.6 + R() * 1.5, pr.z + Math.sin(a) * r); }
        for (let k = 0; k < 3; k++) addDeco(new THREE.SphereGeometry(0.25 + R() * 0.2, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), k % 2 ? '#c07bff' : '#6ff0e6', pr.x + (R() - 0.5) * 3, pr.y, pr.z + (R() - 0.5) * 3, 1);
      } else if (pr.k === 'column') {
        addDeco(new THREE.BoxGeometry(pr.w * 1.5, 0.35, pr.w * 1.5), '#e3bb5a', pr.x, pr.y + pr.h + 0.17, pr.z);
        addDeco(new THREE.OctahedronGeometry(0.4, 0), '#9fd8ff', pr.x, pr.y + pr.h + 0.9, pr.z, 1.2);
      } else if (pr.k === 'post') {
        addDeco(new THREE.OctahedronGeometry(0.22, 0), T.pal[9], pr.x, pr.y + 0.3, pr.z, 1.3);
      } else if (pr.k === 'house') {
        // ventanas luminosas y dintel de la puerta
        const glowC = map.theme === 'forja' ? '#ffb347' : map.theme === 'espesura' ? '#d6f57a' : '#9fd8ff';
        addDeco(new THREE.BoxGeometry(0.06, 0.7, 1.0), glowC, pr.x + pr.w / 2 + 0.01, pr.y + 1.7, pr.z + pr.d * 0.22, 0.9);
        addDeco(new THREE.BoxGeometry(1.0, 0.7, 0.06), glowC, pr.x - pr.w * 0.25, pr.y + 1.7, pr.z + pr.d / 2 + 0.01, 0.9);
        addDeco(new THREE.BoxGeometry(2.2, 0.25, 0.55), T.pal[3], pr.x, pr.y + 2.1, pr.z - pr.d / 2 + 0.2);
      }
    }
    if (deco.length) { const g = mergeGeometries(deco, false); g.computeVertexNormals(); const dm = new THREE.Mesh(g, pm); dm.castShadow = quality >= 1; this.group.add(dm); this.disposables.push(g); }

    // ---- plataformas: anillos y arco de trayectoria ----
    this.padRings = [];
    const ringGeo = new THREE.TorusGeometry(0.75, 0.07, 6, 24); ringGeo.rotateX(Math.PI / 2);
    // se desvanecen al tenerlos encima: al aparecer junto a una plataforma tapaban media pantalla
    const ringMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uCol: { value: new THREE.Color(T.pal[7]) } },
      vertexShader: 'varying float vD; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uCol; varying float vD; void main(){ gl_FragColor = vec4(uCol * 1.2, 0.9 * smoothstep(1.6, 5.0, vD)); }',
    });
    this.disposables.push(ringGeo, ringMat);
    const arcPts = [];
    for (const p of map.pads) {
      for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(ringGeo, ringMat); r.position.set(p.x, p.y + 0.05, p.z); r.userData.k = k; r.userData.y0 = p.y + 0.05; this.group.add(r); this.padRings.push(r); }
      // arco de puntos con la física real
      let x = p.x, y = p.y, z = p.z, vx = p.v[0], vy = p.v[1], vz = p.v[2];
      for (let t = 0; t < 3; t += 1 / 30) {
        vy -= MV.G / 30; x += vx / 30; y += vy / 30; z += vz / 30;
        if (t > 0.1 && Math.round(t * 30) % 2 === 0) arcPts.push(x, y + 0.9, z, t);
        if (y < p.to[1] + 0.2 && vy < 0) break;
      }
    }
    if (arcPts.length) {
      const n = arcPts.length / 4, pos = new Float32Array(n * 3), tt = new Float32Array(n);
      for (let k = 0; k < n; k++) { pos[k * 3] = arcPts[k * 4]; pos[k * 3 + 1] = arcPts[k * 4 + 1]; pos[k * 3 + 2] = arcPts[k * 4 + 2]; tt[k] = arcPts[k * 4 + 3]; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.BufferAttribute(tt, 1));
      this.arcMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uCol: { value: new THREE.Color(T.pal[7]) } },
        vertexShader: 'attribute float aT; uniform float uTime; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vA = (0.35 + 0.65 * pow(0.5 + 0.5 * sin(aT * 9.0 - uTime * 6.0), 4.0)) * smoothstep(1.5, 5.0, -mv.z); gl_PointSize = min(40.0, 0.22 * 600.0 / -mv.z); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(uCol * 1.5, (1.0 - d * 2.0) * vA * 0.7); }',
      });
      const pts = new THREE.Points(g, this.arcMat); pts.frustumCulled = false; this.group.add(pts); this.disposables.push(g, this.arcMat);
    }

    // ---- motas de éter / ceniza / esporas + humo ----
    const nm = quality >= 1 ? 260 : 120;
    const bnd = map.bounds;
    const mp = new Float32Array(nm * 3), ms = new Float32Array(nm);
    for (let k = 0; k < nm; k++) { mp[k * 3] = bnd.minX - 10 + R() * (bnd.maxX - bnd.minX + 20); mp[k * 3 + 1] = -8 + R() * 22; mp[k * 3 + 2] = bnd.minZ - 10 + R() * (bnd.maxZ - bnd.minZ + 20); ms[k] = R(); }
    const sm = this.smokes.length, smP = new Float32Array(sm * 14 * 3), smS = new Float32Array(sm * 14);
    for (let k = 0; k < sm * 14; k++) { const s = this.smokes[k % sm]; smP[k * 3] = s[0]; smP[k * 3 + 1] = s[1]; smP[k * 3 + 2] = s[2]; smS[k] = R(); }
    const mkPts = (pos, seed, smoke) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uCol: { value: new THREE.Color(smoke ? '#3a3232' : T.motes) } },
        vertexShader: `attribute float seed; uniform float uTime; varying float vA;
          void main(){ vec3 p = position; float t = fract(uTime * (0.06 + seed * 0.05) + seed);
            ${smoke ? 'p.y += t * 14.0; p.x += t * 5.0 + sin(seed * 20.0 + t * 4.0) * t * 1.5; vA = (1.0 - t) * smoothstep(0.0, 0.1, t) * 0.5;' : 'p.y += sin(uTime * 0.5 + seed * 30.0) * 1.5 + t * 3.0; p.x += sin(uTime * 0.3 + seed * 17.0) * 2.0; vA = 0.5 + 0.5 * sin(uTime * 2.0 + seed * 40.0);'}
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = ${smoke ? '(1.0 + t * 4.0) * 220.0' : '0.09 * 600.0'} / -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; if (a < 0.01) discard; gl_FragColor = vec4(uCol, a); }',
      });
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; this.group.add(pts); this.disposables.push(g, m);
      return m;
    };
    this.motesMat = mkPts(mp, ms, false);
    this.smokeMat = sm ? mkPts(smP, smS, true) : null;

    // ---- armas en el suelo ----
    this.pickMat = propMaterial({ rough: 0.4, metal: 0.5 });
    this.disposables.push(this.pickMat);
    this.beamGeo = new THREE.CylinderGeometry(0.16, 0.34, 2.2, 10, 1, true); this.beamGeo.translate(0, 1.1, 0);
    this.disposables.push(this.beamGeo);
    this.pickups = new Map();
    this.time = 0;
  }

  addPickup(id, w, x, y, z) {
    this.removePickup(id);
    const W = WEAPONS[w];
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const mesh = new THREE.Mesh(weaponGeometry(w), this.pickMat);
    mesh.scale.setScalar(1.7); mesh.position.y = 0.9; mesh.castShadow = true;
    g.add(mesh);
    const beamMat = new THREE.MeshBasicMaterial({ color: W.color, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, toneMapped: false });
    const beam = new THREE.Mesh(this.beamGeo, beamMat);
    g.add(beam);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 5, 20), new THREE.MeshBasicMaterial({ color: W.color, toneMapped: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.04;
    g.add(ring);
    g.userData = { mesh, beamMat, ring, ph: Math.random() * 6 };
    this.group.add(g);
    this.pickups.set(id, g);
  }
  removePickup(id) {
    const g = this.pickups.get(id);
    if (!g) return;
    this.group.remove(g);
    g.userData.beamMat.dispose(); g.userData.ring.geometry.dispose(); g.userData.ring.material.dispose();
    this.pickups.delete(id);
  }

  update(dt) {
    this.time += dt;
    this.mat.userData.uni.uTime.value = this.time;
    if (this.arcMat) this.arcMat.uniforms.uTime.value = this.time;
    this.motesMat.uniforms.uTime.value = this.time;
    if (this.smokeMat) this.smokeMat.uniforms.uTime.value = this.time;
    for (const r of this.padRings) { const t = (this.time * 0.9 + r.userData.k / 3) % 1; r.scale.setScalar(1 - t * 0.55); r.position.y = r.userData.y0 + t * 1.8; }
    for (const g of this.pickups.values()) { const u = g.userData; u.mesh.rotation.y += dt * 1.6; u.mesh.position.y = 0.9 + Math.sin(this.time * 2.2 + u.ph) * 0.12; }
  }

  dispose() {
    for (const id of [...this.pickups.keys()]) this.removePickup(id);
    this.group.parent?.remove(this.group);
    for (const d of this.disposables) d.dispose?.();
  }
}

// luz y cielo del tema
export function applyDuelLight(theme, stage) {
  const T = DUEL_THEMES[theme] || DUEL_THEMES.forja;
  const sky = stage.sky.material.uniforms, cu = stage.clouds.material.uniforms;
  sky.top.value.set(T.sky[0]); sky.mid.value.set(T.sky[1]); sky.low.value.set(T.sky[2]);
  stage.scene.fog.color.set(T.fog); stage.scene.fog.near = T.near; stage.scene.fog.far = T.far;
  cu.uCol.value.set(T.clouds[0]); cu.uShade.value.set(T.clouds[1]); cu.uFar.value.set(T.fog);
  stage.sun.color.set(T.sun); stage.sun.intensity = T.sunI;
  stage.sunOffset.set(...T.sunOff);
  stage.hemi.color.set(T.hemi[0]); stage.hemi.groundColor.set(T.hemi[1]); stage.hemi.intensity = T.hemi[2];
  // en primera persona: viñeta más floja (no tapar los flancos) y algo más de contraste para leer siluetas
  stage.setGrade?.({ contrast: 1.1, sat: 1.08, vig: 0.22, split: 0.1, grain: 0.02 });
}
