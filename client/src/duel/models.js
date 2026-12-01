// =====================================================================
//  DUELO - Modelos procedurales: armas (vista en primera persona y en el
//  suelo) y duelistas (figura enmascarada con capa, por facción).
//  Todo se construye con primitivas fusionadas y color por vértice; el
//  brillo de éter va en un atributo aparte para que el bloom lo recoja.
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WEAPONS } from '../../../shared/duel/weapons.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

// pieza: geometría + transformación + color (+ brillo)
function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, glow = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
  g.applyMatrix4(_m);
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), gl = new Float32Array(n);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; gl[i] = glow; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
  return g;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const C = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);
const merge = (parts) => { const g = mergeGeometries(parts, false); g.computeVertexNormals(); return g; };

// material compartido: color por vértice + brillo emisivo por vértice
export function propMaterial(opts = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: opts.rough ?? 0.6, metalness: opts.metal ?? 0.25 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.2;');
  };
  mat.customProgramCacheKey = () => 'glowprop';
  return mat;
}

// ---------------- armas ----------------
// orientación: el cañón apunta a -Z, empuñadura en el origen
const BRASS = '#c9944a', IRON = '#3d4250', DARK = '#23262e', WOOD = '#7a4e2c', BONE = '#ece9e0', LEAF = '#6fbf4c';
const cache = new Map();
export function weaponGeometry(id) {
  if (cache.has(id)) return cache.get(id);
  const P = [];
  switch (id) {
    case 1: // revólver de remaches
      P.push(part(B(0.07, 0.16, 0.1), WOOD, 0, -0.06, 0.03, 0.25));
      P.push(part(B(0.08, 0.08, 0.16), IRON, 0, 0.04, -0.04));
      P.push(part(C(0.05, 0.05, 0.08, 6), BRASS, 0, 0.04, -0.06, Math.PI / 2, 0, 0));
      P.push(part(C(0.022, 0.026, 0.3, 8), IRON, 0, 0.06, -0.24, Math.PI / 2));
      P.push(part(B(0.02, 0.025, 0.02), BRASS, 0, 0.1, -0.36));
      for (let k = 0; k < 3; k++) P.push(part(new THREE.SphereGeometry(0.012, 4, 3), BRASS, 0.042, 0.04, -0.01 - k * 0.04));
      break;
    case 2: // escopeta de clavos
      P.push(part(B(0.07, 0.12, 0.3), WOOD, 0, -0.04, 0.16, 0.12));
      P.push(part(B(0.09, 0.1, 0.22), IRON, 0, 0.03, -0.06));
      P.push(part(C(0.035, 0.035, 0.5, 8), DARK, -0.022, 0.05, -0.4, Math.PI / 2));
      P.push(part(C(0.035, 0.035, 0.5, 8), DARK, 0.022, 0.05, -0.4, Math.PI / 2));
      P.push(part(B(0.1, 0.06, 0.14), WOOD, 0, -0.02, -0.3));
      P.push(part(C(0.045, 0.045, 0.04, 8), BRASS, 0, 0.05, -0.62, Math.PI / 2, 0, 0, 1.6, 1, 1));
      break;
    case 3: // ametralladora de vapor
      P.push(part(B(0.06, 0.14, 0.08), WOOD, 0, -0.08, 0.04, 0.2));
      P.push(part(B(0.1, 0.12, 0.34), IRON, 0, 0.03, -0.1));
      P.push(part(C(0.07, 0.07, 0.2, 10), BRASS, 0, 0.13, -0.08, Math.PI / 2, 0, 0));
      for (let k = 0; k < 4; k++) P.push(part(C(0.075, 0.075, 0.015, 10), DARK, 0, 0.13, -0.0 - k * 0.05, Math.PI / 2));
      P.push(part(C(0.025, 0.03, 0.36, 8), DARK, 0, 0.04, -0.44, Math.PI / 2));
      P.push(part(B(0.04, 0.16, 0.05), IRON, 0, -0.07, -0.16));
      P.push(part(C(0.012, 0.012, 0.04, 6), '#ffb347', 0, 0.24, -0.08, 0, 0, 0, 1, 1, 1, 0.8));
      break;
    case 4: // rifle de éter
      P.push(part(B(0.06, 0.14, 0.32), BONE, 0, -0.04, 0.18, 0.08));
      P.push(part(B(0.08, 0.1, 0.4), '#d9d3c4', 0, 0.03, -0.12));
      P.push(part(C(0.022, 0.022, 0.7, 8), BRASS, 0, 0.05, -0.62, Math.PI / 2));
      for (let k = 0; k < 4; k++) P.push(part(new THREE.TorusGeometry(0.045, 0.01, 4, 10), '#9fd8ff', 0, 0.05, -0.38 - k * 0.12, 0, 0, 0, 1, 1, 1, 1));
      P.push(part(C(0.03, 0.03, 0.18, 8), DARK, 0, 0.12, -0.08, Math.PI / 2));
      P.push(part(B(0.3, 0.012, 0.05), '#e3bb5a', 0, 0.06, 0.05)); // ala dorada
      break;
    case 5: // ballesta de espinas
      P.push(part(B(0.06, 0.12, 0.3), WOOD, 0, -0.03, 0.12, 0.1));
      P.push(part(B(0.06, 0.06, 0.4), '#5a3e28', 0, 0.03, -0.16));
      P.push(part(new THREE.TorusGeometry(0.24, 0.018, 4, 12, Math.PI), '#4f9e3c', 0, 0.04, -0.3, Math.PI / 2, 0, Math.PI));
      P.push(part(B(0.48, 0.004, 0.004), '#e6fffb', 0, 0.04, -0.28, 0, 0, 0, 1, 1, 1, 0.5));
      P.push(part(C(0.008, 0.008, 0.42, 4), LEAF, 0, 0.07, -0.22, Math.PI / 2, 0, 0, 1, 1, 1, 0.6));
      for (let k = 0; k < 3; k++) P.push(part(new THREE.ConeGeometry(0.02, 0.07, 4), LEAF, 0.04, 0.03, -0.05 - k * 0.1, 0, 0, -Math.PI / 2));
      break;
    case 6: // lanzaesporas
      P.push(part(B(0.07, 0.14, 0.12), WOOD, 0, -0.08, 0.05, 0.2));
      P.push(part(C(0.09, 0.075, 0.5, 9), '#5a3e28', 0, 0.04, -0.18, Math.PI / 2));
      P.push(part(new THREE.SphereGeometry(0.12, 8, 6), '#c07bff', 0, 0.13, 0.02, 0, 0, 0, 1, 0.8, 1, 0.9));
      P.push(part(C(0.11, 0.09, 0.06, 9), '#4f9e3c', 0, 0.04, -0.45, Math.PI / 2));
      for (let k = 0; k < 4; k++) P.push(part(new THREE.SphereGeometry(0.03, 5, 4), '#e6b8ff', Math.cos(k * 1.6) * 0.09, 0.04 + Math.sin(k * 1.6) * 0.09, -0.08 - k * 0.07, 0, 0, 0, 1, 1, 1, 0.7));
      break;
    case 7: // jabalina alada
      P.push(part(C(0.018, 0.018, 1.3, 6), '#d9d3c4', 0, 0, -0.25, Math.PI / 2));
      P.push(part(new THREE.ConeGeometry(0.05, 0.26, 4), '#ffd36b', 0, 0, -1.02, -Math.PI / 2, 0, 0, 1, 1, 1, 0.6));
      for (const s of [-1, 1]) P.push(part(B(0.18, 0.008, 0.1), '#e3bb5a', s * 0.1, 0, -0.82, 0, s * 0.3, 0));
      P.push(part(B(0.04, 0.04, 0.12), WOOD, 0, 0, 0.02));
      break;
    default: {
      // segunda hornada: modelo por arquetipo, teñido con el color del arma
      const W = WEAPONS[id], col = W?.color || BRASS;
      switch (W?.model) {
        case 'pistol':
          P.push(part(B(0.06, 0.15, 0.09), WOOD, 0, -0.06, 0.03, 0.22));
          P.push(part(B(0.07, 0.07, 0.26), IRON, 0, 0.04, -0.1));
          P.push(part(B(0.02, 0.02, 0.24), col, 0.036, 0.05, -0.1));
          P.push(part(B(0.015, 0.025, 0.02), BRASS, 0, 0.085, -0.21));
          break;
        case 'dual':
          for (const sx of [-0.13, 0.13]) {
            P.push(part(B(0.05, 0.13, 0.08), WOOD, sx, -0.06, 0.03, 0.22));
            P.push(part(B(0.06, 0.06, 0.22), IRON, sx, 0.03, -0.08));
            P.push(part(C(0.018, 0.02, 0.16, 6), col, sx, 0.04, -0.26, Math.PI / 2));
          }
          break;
        case 'sawed':
          P.push(part(B(0.07, 0.12, 0.14), WOOD, 0, -0.06, 0.05, 0.3));
          P.push(part(B(0.09, 0.09, 0.18), IRON, 0, 0.02, -0.06));
          for (const sx of [-0.024, 0.024]) P.push(part(C(0.034, 0.04, 0.26, 8), DARK, sx, 0.04, -0.26, Math.PI / 2));
          P.push(part(C(0.07, 0.07, 0.03, 10), col, 0, 0.04, -0.4, Math.PI / 2, 0, 0, 1.4, 1, 1, 0.3));
          break;
        case 'gatling':
          P.push(part(B(0.12, 0.14, 0.3), IRON, 0, -0.02, 0.0));
          for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; P.push(part(C(0.018, 0.018, 0.6, 6), DARK, Math.cos(a) * 0.05, 0.03 + Math.sin(a) * 0.05, -0.42, Math.PI / 2)); }
          for (const z of [-0.2, -0.62]) P.push(part(C(0.085, 0.085, 0.03, 10), BRASS, 0, 0.03, z, Math.PI / 2));
          P.push(part(C(0.07, 0.07, 0.18, 10), col, 0, 0.13, 0.06, Math.PI / 2, 0, 0, 1, 1, 1, 0.4));
          P.push(part(B(0.04, 0.12, 0.05), WOOD, 0, -0.12, 0.1));
          break;
        case 'rifle':
          P.push(part(B(0.06, 0.13, 0.34), WOOD, 0, -0.04, 0.2, 0.08));
          P.push(part(B(0.07, 0.09, 0.38), IRON, 0, 0.03, -0.1));
          P.push(part(C(0.02, 0.022, 0.62, 8), DARK, 0, 0.05, -0.56, Math.PI / 2));
          P.push(part(C(0.028, 0.028, 0.22, 8), col, 0, 0.12, -0.06, Math.PI / 2, 0, 0, 1, 1, 1, 0.5));
          break;
        case 'smg':
          P.push(part(B(0.06, 0.12, 0.07), WOOD, 0, -0.08, 0.02, 0.2));
          P.push(part(B(0.08, 0.1, 0.3), '#5a3e28', 0, 0.03, -0.08));
          P.push(part(B(0.04, 0.14, 0.05), IRON, 0, -0.08, -0.12));
          P.push(part(C(0.02, 0.024, 0.2, 6), DARK, 0, 0.04, -0.32, Math.PI / 2));
          for (let k = 0; k < 3; k++) P.push(part(new THREE.ConeGeometry(0.018, 0.06, 4), col, 0.045, 0.06, -0.02 - k * 0.08, 0, 0, -Math.PI / 2, 1, 1, 1, 0.4));
          break;
        case 'launcher':
          P.push(part(C(0.075, 0.075, 0.8, 10), IRON, 0, 0.05, -0.18, Math.PI / 2));
          P.push(part(C(0.09, 0.085, 0.08, 10), BRASS, 0, 0.05, -0.6, Math.PI / 2));
          P.push(part(C(0.09, 0.09, 0.06, 10), BRASS, 0, 0.05, 0.2, Math.PI / 2));
          P.push(part(B(0.05, 0.14, 0.06), WOOD, 0, -0.08, -0.05));
          P.push(part(new THREE.ConeGeometry(0.05, 0.12, 6), col, 0, 0.05, -0.68, -Math.PI / 2, 0, 0, 1, 1, 1, 0.6));
          break;
        case 'grenade':
          P.push(part(C(0.06, 0.06, 0.4, 8), '#d9d3c4', 0, 0.04, -0.12, Math.PI / 2));
          P.push(part(new THREE.SphereGeometry(0.09, 8, 6), col, 0, 0.04, -0.34, 0, 0, 0, 1, 1, 1, 0.5));
          P.push(part(B(0.05, 0.14, 0.06), BONE, 0, -0.08, 0.02, 0.2));
          P.push(part(B(0.26, 0.01, 0.05), '#e3bb5a', 0, 0.09, -0.04));
          break;
        case 'harpoon':
          P.push(part(B(0.06, 0.12, 0.26), WOOD, 0, -0.04, 0.1, 0.1));
          P.push(part(C(0.03, 0.03, 0.46, 6), '#5a3e28', 0, 0.03, -0.18, Math.PI / 2));
          P.push(part(C(0.012, 0.012, 0.5, 5), BONE, 0, 0.07, -0.3, Math.PI / 2));
          P.push(part(new THREE.ConeGeometry(0.035, 0.12, 4), col, 0, 0.07, -0.6, -Math.PI / 2, 0, 0, 1, 1, 1, 0.5));
          break;
        case 'sword':
          P.push(part(B(0.04, 0.04, 0.16), WOOD, 0, 0, 0.06));
          P.push(part(B(0.2, 0.03, 0.04), BRASS, 0, 0, -0.03));
          P.push(part(B(0.012, 0.06, 0.78), col, 0, 0.0, -0.44, 0, 0, 0, 1, 1, 1, 0.25));
          break;
        case 'hammer':
          P.push(part(C(0.022, 0.026, 0.7, 6), WOOD, 0, 0, -0.2, Math.PI / 2));
          P.push(part(B(0.14, 0.14, 0.28), IRON, 0, 0, -0.58, 0, Math.PI / 2, 0));
          P.push(part(B(0.15, 0.04, 0.29), col, 0, 0.0, -0.58, 0, Math.PI / 2, 0, 1, 1, 1, 0.3));
          break;
        default: P.push(part(B(0.01, 0.01, 0.01), DARK)); // patada / nada
      }
    }
  }
  const g = merge(P);
  cache.set(id, g);
  return g;
}

// guantes/brazo de la vista en primera persona (color del jugador en la manga)
export function armGeometry(color, faction) {
  const glove = faction === 'forja' ? '#6b4a32' : faction === 'espesura' ? '#4a5a2e' : '#d9d3c4';
  const P = [
    part(C(0.05, 0.06, 0.42, 7), color, 0, 0, 0.21, Math.PI / 2),
    part(B(0.1, 0.09, 0.12), glove, 0, 0, -0.03),
    part(B(0.11, 0.025, 0.05), faction === 'alados' ? '#e3bb5a' : BRASS, 0, 0.04, 0.12),
  ];
  return merge(P);
}
// pierna de la patada (bota que entra en pantalla)
export function kickLegGeometry(faction) {
  const boot = faction === 'forja' ? '#4a3a32' : faction === 'espesura' ? '#5a3e28' : '#d9d3c4';
  return merge([
    part(C(0.09, 0.1, 0.6, 7), '#2b2f3a', 0, 0.3, 0),
    part(B(0.16, 0.14, 0.32), boot, 0, -0.02, -0.08),
    part(B(0.17, 0.04, 0.34), faction === 'forja' ? BRASS : faction === 'espesura' ? LEAF : '#e3bb5a', 0, -0.09, -0.08, 0, 0, 0, 1, 1, 1, 0.25),
  ]);
}

// ---------------- duelistas ----------------
// Figura por piezas (para animar): torso+capa, cabeza+máscara, brazos, piernas.
export function makeFighter(colorHex, faction) {
  const g = new THREE.Group();
  const mat = propMaterial({ rough: 0.7, metal: 0.15 });
  const accent = faction === 'forja' ? BRASS : faction === 'espesura' ? LEAF : '#e3bb5a';
  const eye = faction === 'forja' ? '#ffb347' : faction === 'espesura' ? '#9be36f' : '#9fd8ff';
  const cloth = colorHex;
  const dark = '#2b2f3a';
  // torso
  const tunic = '#' + new THREE.Color(cloth).lerp(new THREE.Color(dark), 0.35).getHexString();
  const torso = new THREE.Mesh(merge([
    part(B(0.5, 0.6, 0.3), tunic, 0, 0.3, 0),
    part(B(0.2, 0.42, 0.04), dark, 0, 0.3, -0.155), // pechera
    part(new THREE.OctahedronGeometry(0.075, 0), eye, 0, 0.4, -0.18, 0, 0, 0, 1, 1, 0.6, 1.4), // núcleo de éter
    part(B(0.5, 0.22, 0.32), tunic, 0, -0.12, 0, 0, 0, 0, 1.08, 1, 1.05), // faldón
    part(B(0.54, 0.14, 0.34), accent, 0, 0.02, 0), // cinturón
    part(B(0.56, 0.18, 0.36), cloth, 0, 0.58, 0), // hombreras/bufanda
    part(new THREE.ConeGeometry(0.42, 0.95, 5, 1, true), cloth, 0, 0.22, 0.12, 0.12, Math.PI / 5, 0, 1, 1, 0.55), // capa
  ]), mat);
  torso.position.y = 0.88;
  g.add(torso);
  // cabeza con máscara
  const headParts = [part(new THREE.SphereGeometry(0.2, 8, 6), dark, 0, 0, 0)];
  if (faction === 'forja') {
    headParts.push(part(C(0.22, 0.24, 0.3, 8), BRASS, 0, 0.02, 0));
    headParts.push(part(B(0.3, 0.04, 0.05), eye, 0, 0.04, -0.22, 0, 0, 0, 1, 1, 1, 1.2)); // visera
    headParts.push(part(C(0.03, 0.03, 0.2, 5), IRON, 0, 0.22, 0));
  } else if (faction === 'espesura') {
    headParts.push(part(new THREE.SphereGeometry(0.22, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.6), WOOD, 0, 0.0, -0.02, -Math.PI / 2));
    headParts.push(part(B(0.06, 0.04, 0.03), eye, -0.08, 0.04, -0.21, 0, 0, 0, 1, 1, 1, 1.2));
    headParts.push(part(B(0.06, 0.04, 0.03), eye, 0.08, 0.04, -0.21, 0, 0, 0, 1, 1, 1, 1.2));
    for (let k = 0; k < 5; k++) headParts.push(part(new THREE.ConeGeometry(0.05, 0.26, 4), LEAF, Math.cos(k * 1.25) * 0.15, 0.2 + Math.sin(k) * 0.03, Math.sin(k * 1.25) * 0.15, Math.sin(k) * 0.4, 0, Math.cos(k * 1.25) * 0.5));
  } else {
    headParts.push(part(new THREE.SphereGeometry(0.215, 8, 6), BONE, 0, 0.01, -0.02));
    headParts.push(part(B(0.22, 0.035, 0.03), eye, 0, 0.04, -0.22, 0, 0, 0, 1, 1, 1, 1.2));
    for (const s of [-1, 1]) headParts.push(part(B(0.03, 0.22, 0.3), '#e3bb5a', s * 0.24, 0.12, 0.05, 0.3, 0, s * 0.35)); // alas
  }
  const head = new THREE.Mesh(merge(headParts), mat);
  head.position.y = 1.62;
  g.add(head);
  // brazos y piernas (pivotes en hombro y cadera)
  const limb = (len, w, col, tip) => {
    const piv = new THREE.Group();
    const m = new THREE.Mesh(merge([part(B(w, len, w), col, 0, -len / 2, 0), part(B(w * 1.15, 0.12, w * 1.2), tip, 0, -len + 0.05, -0.02)]), mat);
    piv.add(m);
    return piv;
  };
  const armL = limb(0.62, 0.13, cloth, dark), armR = limb(0.62, 0.13, cloth, dark);
  armL.position.set(-0.33, 1.42, 0); armR.position.set(0.33, 1.42, 0);
  const legL = limb(0.82, 0.16, dark, accent), legR = limb(0.82, 0.16, dark, accent);
  legL.position.set(-0.14, 0.84, 0); legR.position.set(0.14, 0.84, 0);
  g.add(armL, armR, legL, legR);
  // arma en la mano derecha
  const gun = new THREE.Mesh(weaponGeometry(0), mat);
  gun.position.set(0, -0.58, -0.08);
  gun.rotation.x = -Math.PI / 2;
  gun.scale.setScalar(1.25);
  armR.add(gun);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  g.userData = { torso, head, armL, armR, legL, legR, gun, mat, phase: 0, w: 0 };
  return g;
}

// animación procedural: velocidad, agachado, deslizar, en el aire, apuntar
export function animateFighter(f, dt, st) {
  const u = f.userData;
  const sp = Math.hypot(st.vx || 0, st.vz || 0);
  u.phase += dt * (3 + sp * 1.1) * (st.ground ? 1 : 0.2);
  const sw = st.ground ? Math.min(1, sp / 7) : 0.25;
  const s = Math.sin(u.phase) * 0.9 * sw;
  const crouch = st.crouch ? 1 : 0, slide = st.slide ? 1 : 0;
  const lean = slide ? -0.9 : crouch * 0.35;
  u.torso.rotation.x = THREE.MathUtils.lerp(u.torso.rotation.x, lean * 0.5 - (st.ground ? 0 : 0.15), Math.min(1, dt * 12));
  u.torso.position.y = THREE.MathUtils.lerp(u.torso.position.y, 0.88 - crouch * 0.55 - slide * 0.1, Math.min(1, dt * 14));
  u.head.position.y = u.torso.position.y + 0.74;
  u.head.rotation.x = -(st.pitch || 0) * 0.7;
  u.legL.position.y = u.legR.position.y = u.torso.position.y - 0.04;
  u.legL.rotation.x = slide ? -1.3 : st.ground ? s : -0.6;
  u.legR.rotation.x = slide ? -1.1 : st.ground ? -s : 0.3;
  u.armL.position.y = u.armR.position.y = u.torso.position.y + 0.54;
  // brazo del arma apuntando hacia donde mira
  const aim = Math.PI / 2 + (st.pitch || 0);
  u.armR.rotation.x = THREE.MathUtils.lerp(u.armR.rotation.x, st.kick > 0 ? 0.3 : aim, Math.min(1, dt * 18));
  u.armL.rotation.x = st.w ? aim * 0.9 : -s * 0.8;
  u.armL.rotation.z = st.w ? -0.5 : 0;
  if (st.kick > 0) { u.legR.rotation.x = 1.5 * Math.sin(Math.min(1, st.kick) * Math.PI); }
  if (u.w !== st.w) { u.w = st.w; u.gun.geometry = weaponGeometry(st.w || 0); }
}
