// =====================================================================
//  EXPEDICIÓN - Modelos: armas de los héroes, criaturas de las islas sin
//  nombre (Errantes, Cuervos de éter, Vainas de esporas, Fuegos fatuos,
//  Brutos de piedra), guardianes y el Titán Errante.
//  Primitivas fusionadas con color y brillo por vértice (ver propMaterial).
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, glow = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), gl = new Float32Array(n).fill(glow);
  for (let i = 0; i < n; i++) { const j = 0.92 + ((i * 7919) % 17) / 100; col[i * 3] = c.r * j; col[i * 3 + 1] = c.g * j; col[i * 3 + 2] = c.b * j; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
  return g;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const C = (a, b, h, s = 7) => new THREE.CylinderGeometry(a, b, h, s);
const S = (r, w = 7, h = 5) => new THREE.SphereGeometry(r, w, h);
const merge = (p) => { const g = mergeGeometries(p, false); g.computeVertexNormals(); return g; };

// ---------- armas de los héroes (orientadas a -Z, como las de Duelo) ----------
const cache = new Map();
export function heroWeapon(hk) {
  if (cache.has(hk)) return cache.get(hk);
  let P;
  if (hk === 'forja') P = [
    part(C(0.04, 0.05, 1.0), '#6e4a2e', 0, 0, -0.35, Math.PI / 2),
    part(B(0.36, 0.26, 0.26), '#4b5163', 0, 0, -0.9),
    part(B(0.38, 0.06, 0.28), '#c9944a', 0, 0.1, -0.9),
    part(B(0.1, 0.18, 0.18), '#ff8a3a', 0.2, 0, -0.9, 0, 0, 0, 1, 1, 1, 0.8),
  ];
  else if (hk === 'espesura') P = [
    part(C(0.03, 0.04, 1.3), '#5a3e28', 0, 0, -0.45, Math.PI / 2),
    part(S(0.12), '#c07bff', 0, 0, -1.15, 0, 0, 0, 1, 1, 1, 1.2),
    ...[0, 1, 2, 3].map((k) => part(new THREE.ConeGeometry(0.04, 0.24, 4), '#6fbf4c', Math.cos(k * 1.57) * 0.1, Math.sin(k * 1.57) * 0.1, -1.05, Math.PI / 2 + Math.sin(k) * 0.4, 0, k * 1.57)),
  ];
  else P = [
    part(new THREE.TorusGeometry(0.42, 0.025, 4, 14, Math.PI * 1.1), '#e3bb5a', 0, 0, -0.25, 0, Math.PI / 2, Math.PI / 2 + 0.85),
    part(B(0.006, 0.82, 0.006), '#e6fffb', 0, 0, -0.05, 0, 0, 0, 1, 1, 1, 0.8),
    part(B(0.05, 0.14, 0.06), '#ece9e0', 0, 0, -0.1),
  ];
  const g = merge(P); cache.set(hk, g); return g;
}

// ---------- criaturas ----------
const ecache = new Map();
export function enemyGeometry(type, boss) {
  const key = type + (boss ? '*' + boss : '');
  if (ecache.has(key)) return ecache.get(key);
  let P;
  switch (type) {
    case 'errante': P = [ // figura encorvada de ceniza, ojos de éter
      part(C(0.22, 0.34, 0.9, 6), '#5d5470', 0, 0.75, 0.05, 0.35),
      part(S(0.24, 6, 4), '#4a4258', 0, 1.25, -0.15),
      part(B(0.08, 0.05, 0.04), '#6ff0e6', -0.08, 1.27, -0.37, 0, 0, 0, 1, 1, 1, 1.6), part(B(0.08, 0.05, 0.04), '#6ff0e6', 0.08, 1.27, -0.37, 0, 0, 0, 1, 1, 1, 1.6),
      part(C(0.06, 0.04, 0.75, 5), '#4a4258', -0.3, 0.75, -0.15, 0.6, 0, 0.2), part(C(0.06, 0.04, 0.75, 5), '#4a4258', 0.3, 0.75, -0.15, 0.6, 0, -0.2),
      part(C(0.08, 0.06, 0.5, 5), '#3d3648', -0.12, 0.25, 0), part(C(0.08, 0.06, 0.5, 5), '#3d3648', 0.12, 0.25, 0),
      part(new THREE.ConeGeometry(0.3, 0.5, 5), '#2e2838', 0, 1.0, 0.2, -0.6), // jirones
    ]; break;
    case 'cuervo': P = [
      part(S(0.25, 6, 4), '#2e2b48', 0, 1.6, 0, 0, 0, 0, 0.8, 0.7, 1.4),
      part(new THREE.ConeGeometry(0.08, 0.3, 4), '#d8b46a', 0, 1.62, -0.42, -Math.PI / 2),
      part(B(0.06, 0.06, 0.04), '#ff6b5e', 0, 1.72, -0.3, 0, 0, 0, 1, 1, 1, 1.6),
      part(B(0.9, 0.04, 0.32), '#3d3a5c', -0.5, 1.62, 0.05, 0, 0, 0.25), part(B(0.9, 0.04, 0.32), '#3d3a5c', 0.5, 1.62, 0.05, 0, 0, -0.25),
      part(new THREE.ConeGeometry(0.2, 0.4, 4), '#2e2b48', 0, 1.58, 0.42, Math.PI / 2),
    ]; break;
    case 'espora': P = [
      part(S(0.55, 8, 6), '#7a4f9a', 0, 0.6, 0, 0, 0, 0, 1, 0.9, 1),
      ...[0, 1, 2, 3, 4, 5].map((k) => part(S(0.1, 5, 4), '#e6b8ff', Math.cos(k * 1.05) * 0.45, 0.65 + Math.sin(k * 2.1) * 0.25, Math.sin(k * 1.05) * 0.45, 0, 0, 0, 1, 1, 1, 1.2)),
      part(C(0.22, 0.32, 0.25, 7), '#4a3a2a', 0, 0.12, 0),
      part(new THREE.ConeGeometry(0.18, 0.4, 6), '#a86fd0', 0, 1.15, 0),
    ]; break;
    case 'arquero': P = [ // fuego fatuo: cristal flotante con anillo
      part(new THREE.OctahedronGeometry(0.35, 0), '#6ff0e6', 0, 1.5, 0, 0, 0, 0, 0.8, 1.4, 0.8, 1.3),
      part(new THREE.TorusGeometry(0.55, 0.035, 4, 18), '#d8b46a', 0, 1.5, 0, Math.PI / 2 + 0.3),
      part(new THREE.OctahedronGeometry(0.1, 0), '#e6fffb', 0.6, 1.5, 0, 0, 0, 0, 1, 1, 1, 1.5), part(new THREE.OctahedronGeometry(0.1, 0), '#e6fffb', -0.6, 1.5, 0, 0, 0, 0, 1, 1, 1, 1.5),
      part(new THREE.ConeGeometry(0.15, 0.6, 5), '#3a8f9a', 0, 0.95, 0, Math.PI, 0, 0, 1, 1, 1, 0.5),
    ]; break;
    default: P = [ // bruto de piedra
      part(B(1.0, 0.9, 0.7), '#7a6c5c', 0, 1.25, 0, 0.15),
      part(B(0.55, 0.45, 0.5), '#6a5c4c', 0, 1.85, -0.2),
      part(B(0.3, 0.08, 0.05), '#ff8a3a', 0, 1.9, -0.46, 0, 0, 0, 1, 1, 1, 1.4),
      part(B(0.42, 1.0, 0.42), '#8a7a68', -0.78, 1.0, -0.1, 0.25, 0, 0.12), part(B(0.42, 1.0, 0.42), '#8a7a68', 0.78, 1.0, -0.1, 0.25, 0, -0.12),
      part(B(0.5, 0.36, 0.5), '#5a4c3c', -0.82, 0.42, -0.25), part(B(0.5, 0.36, 0.5), '#5a4c3c', 0.82, 0.42, -0.25),
      part(B(0.32, 0.8, 0.32), '#5a4c3c', -0.26, 0.4, 0.05), part(B(0.32, 0.8, 0.32), '#5a4c3c', 0.26, 0.4, 0.05),
      ...[0, 1, 2].map((k) => part(new THREE.OctahedronGeometry(0.14, 0), '#9be36f', -0.3 + k * 0.3, 1.7, 0.3, 0, 0, 0, 1, 1, 1, 0.6)), // musgo luminoso
    ];
  }
  if (boss) {
    // corona de éter de guardián (o el núcleo del Titán)
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; P.push(part(new THREE.ConeGeometry(0.06, 0.32, 4), '#d8b46a', Math.cos(a) * 0.3, 2.25, Math.sin(a) * 0.3, 0, 0, 0, 1, 1, 1, 0.7)); }
    if (boss === 'titan') {
      P.push(part(new THREE.OctahedronGeometry(0.32, 0), '#6ff0e6', 0, 1.35, -0.4, 0, 0, 0, 1, 1, 1, 2));
      for (let k = 0; k < 6; k++) P.push(part(new THREE.DodecahedronGeometry(0.25 + (k % 3) * 0.08, 0), '#4b4550', Math.sin(k * 2) * 0.6, 1.6 + Math.cos(k) * 0.4, 0.35, k, k, 0)); // trozos de isla incrustados
      P.push(part(new THREE.ConeGeometry(0.5, 0.5, 6), '#7fb85a', 0, 2.0, 0.1)); // una isleta en la espalda
    }
  }
  const g = merge(P); ecache.set(key, g); return g;
}

// ---------- obstáculos y estructuras de la isla ----------
export function obstacleGeometry(kind, biome, r, v) {
  if (kind === 'tree') {
    const leaf = biome.key === 'paramo' ? '#8a7a4a' : biome.key === 'ruinas' ? '#9fcf7a' : biome.key === 'abismo' ? '#5a4a8f' : v > 0.5 ? '#4f9e3c' : '#6fbf4c';
    return merge([
      part(C(0.18 * r, 0.3 * r, 2.2 * r, 6), '#5a3e28', 0, 1.1 * r, 0),
      part(new THREE.IcosahedronGeometry(1.3 * r, 0), leaf, 0, 2.6 * r, 0, v * 3, v, 0, 1, 0.85, 1),
      part(new THREE.IcosahedronGeometry(0.9 * r, 0), leaf, 0.5 * r, 3.3 * r, 0.2 * r, v, v * 2, 0),
    ]);
  }
  if (kind === 'rock') return merge([part(new THREE.DodecahedronGeometry(r * 1.05, 0), biome.rock, 0, r * 0.55, 0, v * 3, v * 5, v, 1, 0.75, 1), part(new THREE.DodecahedronGeometry(r * 0.5, 0), biome.rock, r * 0.7, r * 0.25, r * 0.2, v, v, v)]);
  if (kind === 'ruin') {
    const P = [part(B(r * 2, 0.3, r * 2), '#b8b0a0', 0, 0.15, 0)];
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + v; const h = 1 + ((k * 37 + v * 100) % 3); P.push(part(C(0.22, 0.26, h, 8), '#d9d3c4', Math.cos(a) * r * 0.75, h / 2 + 0.3, Math.sin(a) * r * 0.75)); }
    P.push(part(B(r * 1.6, 0.25, 0.4), '#c9c3b2', 0, 2.2, 0, 0, v, 0.08));
    P.push(part(new THREE.OctahedronGeometry(0.18, 0), biome.accent, 0, 0.6, 0, 0, 0, 0, 1, 1, 1, 1.2));
    return merge(P);
  }
  if (kind === 'altar') return merge([
    part(C(0.9, 1.1, 0.5, 8), '#8a8478', 0, 0.25, 0), part(C(0.5, 0.6, 0.9, 8), '#d9d3c4', 0, 0.95, 0),
    part(C(0.7, 0.55, 0.15, 8), '#d8b46a', 0, 1.45, 0),
  ]);
  if (kind === 'faro') {
    // el Faro roto: torre de piedra quebrada con su linterna
    return merge([
      part(C(2.0, 2.3, 1.0, 8), '#6a6258', 0, 0.5, 0),
      part(C(1.3, 1.7, 6, 8), '#d9d3c4', 0, 4, 0),
      part(C(1.35, 1.35, 0.3, 8), '#d8b46a', 0, 2.5, 0), part(C(1.25, 1.25, 0.3, 8), '#d8b46a', 0, 5.5, 0),
      part(C(1.0, 1.25, 1.6, 8), '#4b4550', 0, 7.7, 0),
      part(B(0.5, 0.5, 0.5), '#9a9488', 1.9, 0.25, 1.2, 0.4, 0.6, 0), part(B(0.7, 0.4, 0.5), '#9a9488', -2.0, 0.2, -0.8, 0, 0.3, 0.2), // cascotes
    ]);
  }
  return merge([part(B(1, 1, 1), '#888888')]);
}
