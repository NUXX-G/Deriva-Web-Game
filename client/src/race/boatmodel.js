// =====================================================================
//  LA CORRIENTE - Veleros de éter procedurales
//  Convención: proa hacia +X, arriba +Y, la quilla toca y = 0.
//  look = { hull: 0..2, sail: 0..2, c1: color casco, c2: color vela, tr: estela }
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BOAT_COLORS, TRAILS } from '../../../shared/race/boat.js';

function paint(geo, color, emissive = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = new THREE.Color(color);
  const col = new Float32Array(n * 3), em = new Float32Array(n);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; em[i] = emissive; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(em, 1));
  return g;
}
const tr = (g, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  return g;
};

// casco: perfil en planta extruido hacia arriba y recogido abajo (forma de barca)
function hullGeo(len, wid, hgt) {
  const s = new THREE.Shape();
  const L = len / 2, W = wid / 2;
  s.moveTo(-L, -W * 0.82);
  s.quadraticCurveTo(-L - 0.18, 0, -L, W * 0.82);
  s.lineTo(L * 0.15, W);
  s.quadraticCurveTo(L * 0.75, W * 0.85, L, 0);
  s.quadraticCurveTo(L * 0.75, -W * 0.85, L * 0.15, -W);
  s.lineTo(-L, -W * 0.82);
  const g = new THREE.ExtrudeGeometry(s, { depth: hgt, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); // la extrusión pasa a ser vertical (+Y)
  // estrechar la parte baja (fondo en V)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = 0.55 + 0.45 * Math.min(1, Math.max(0, y / hgt));
    p.setZ(i, p.getZ(i) * k);
    if (y < 0.05) p.setX(i, p.getX(i) * 0.94);
  }
  g.computeVertexNormals();
  return g;
}

function sailGeo(kind, h) {
  const s = new THREE.Shape();
  if (kind === 1) { // cuadra
    s.moveTo(-1.0, 0.5); s.lineTo(1.0, 0.5); s.quadraticCurveTo(1.25, h * 0.5, 1.0, h); s.lineTo(-1.0, h); s.quadraticCurveTo(-0.8, h * 0.5, -1.0, 0.5);
  } else if (kind === 2) { // ala
    s.moveTo(0, 0.4); s.quadraticCurveTo(1.6, h * 0.35, 2.2, h * 0.9); s.quadraticCurveTo(1.2, h * 0.7, 0.2, h); s.lineTo(0, 0.4);
  } else { // latina
    s.moveTo(0, 0.4); s.lineTo(0, h); s.quadraticCurveTo(-1.1, h * 0.45, -1.9, 0.5); s.lineTo(0, 0.4);
  }
  const g = new THREE.ShapeGeometry(s, 8);
  // hinchar la vela con el viento: se curva hacia un lado (se ve también desde atrás)
  const p = g.attributes.position;
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < p.count; i++) { minX = Math.min(minX, p.getX(i)); maxX = Math.max(maxX, p.getX(i)); }
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) - minX) / (maxX - minX || 1), v = Math.min(1, Math.max(0, p.getY(i) / h));
    p.setZ(i, Math.sin(u * Math.PI) * (0.55 + 0.25 * Math.sin(v * Math.PI)) * (kind === 1 ? 0.7 : 1));
  }
  // más subdivisión para que la curva sea suave
  const g2 = g.index ? g.toNonIndexed() : g;
  g2.computeVertexNormals();
  return g2;
}

const cache = new Map();
export function boatGeometry(look) {
  const key = [look.hull, look.sail, look.c1, look.c2, look.tr].join(',');
  if (cache.has(key)) return cache.get(key);
  const c1 = BOAT_COLORS[look.c1 % BOAT_COLORS.length], c2 = BOAT_COLORS[look.c2 % BOAT_COLORS.length];
  const wood = '#7a5634', dark = '#262833', brass = '#c9944a', glowC = TRAILS[(look.tr ?? 0) % TRAILS.length];
  const parts = [];
  const hullN = look.hull | 0;
  if (hullN === 2) {
    // catamarán: dos cascos finos y una cubierta entre ellos
    for (const z of [-0.95, 0.95]) {
      parts.push(paint(tr(hullGeo(4.6, 0.75, 0.55), { z }), c1));
      parts.push(paint(tr(new THREE.BoxGeometry(4.2, 0.08, 0.5), { y: 0.66, z }), '#e8e2cf'));
    }
    parts.push(paint(tr(new THREE.BoxGeometry(2.6, 0.12, 2.1), { y: 0.62, x: -0.2 }), wood));
  } else if (hullN === 1) {
    // galeón: casco ancho y alto con castillo de popa
    parts.push(paint(hullGeo(5.0, 2.1, 0.9), c1));
    parts.push(paint(tr(new THREE.BoxGeometry(3.6, 0.08, 1.6), { y: 1.02, x: 0.1 }), wood));
    parts.push(paint(tr(new THREE.BoxGeometry(1.4, 0.65, 1.7), { x: -1.75, y: 1.3 }), c1));
    parts.push(paint(tr(new THREE.BoxGeometry(1.5, 0.08, 1.8), { x: -1.75, y: 1.66 }), brass));
    parts.push(paint(tr(new THREE.BoxGeometry(4.6, 0.12, 0.08), { y: 0.95, z: 1.02 }), brass));
    parts.push(paint(tr(new THREE.BoxGeometry(4.6, 0.12, 0.08), { y: 0.95, z: -1.02 }), brass));
  } else {
    // balandro: estilizado y bajo
    parts.push(paint(hullGeo(4.6, 1.5, 0.65), c1));
    parts.push(paint(tr(new THREE.BoxGeometry(3.2, 0.07, 1.05), { y: 0.76, x: 0.2 }), wood));
    parts.push(paint(tr(new THREE.BoxGeometry(4.2, 0.08, 0.06), { y: 0.72, z: 0.74, rz: 0.02 }), '#e8e2cf'));
    parts.push(paint(tr(new THREE.BoxGeometry(4.2, 0.08, 0.06), { y: 0.72, z: -0.74, rz: 0.02 }), '#e8e2cf'));
  }
  // quilla de éter (brilla) y motor a popa
  const deckY = hullN === 1 ? 1.05 : hullN === 2 ? 0.7 : 0.78;
  const sternX = hullN === 1 ? -2.6 : -2.35;
  parts.push(paint(tr(new THREE.CylinderGeometry(0.32, 0.42, 0.7, 10), { x: sternX, y: deckY * 0.55, rz: Math.PI / 2 }), dark));
  parts.push(paint(tr(new THREE.TorusGeometry(0.36, 0.07, 6, 14), { x: sternX - 0.36, y: deckY * 0.55, ry: Math.PI / 2 }), glowC, 1));
  parts.push(paint(tr(new THREE.BoxGeometry(3.4, 0.08, 0.1), { y: 0.06, x: 0.1 }), glowC, 1));
  // mástil, botavara y vela
  const mastH = hullN === 1 ? 4.6 : 4.0;
  parts.push(paint(tr(new THREE.CylinderGeometry(0.07, 0.09, mastH, 6), { x: 0.4, y: deckY + mastH / 2 }), wood));
  parts.push(paint(tr(new THREE.CylinderGeometry(0.045, 0.045, 2.2, 5), { x: -0.55, y: deckY + 0.6, rz: Math.PI / 2 }), wood));
  // latina y ala van a lo largo del barco (plano XY); la cuadra, atravesada (plano ZY)
  const sk = look.sail | 0;
  const sail = paint(tr(sailGeo(sk, mastH - 0.4), { x: 0.4, y: deckY - 0.1, ry: sk === 1 ? Math.PI / 2 : 0 }), c2);
  parts.push(sail);
  parts.push(paint(tr(new THREE.ConeGeometry(0.16, 0.5, 4), { x: 0.4, y: deckY + mastH + 0.2 }), brass));
  parts.push(paint(tr(new THREE.BoxGeometry(0.5, 0.3, 0.03), { x: 0.15, y: deckY + mastH - 0.1 }), glowC, 0.8));
  // mascarón de proa
  parts.push(paint(tr(new THREE.ConeGeometry(0.12, 0.6, 5), { x: (hullN === 1 ? 2.55 : 2.35), y: deckY * 0.75, rz: -Math.PI / 2 }), brass));
  const g = mergeGeometries(parts, false);
  g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}

// material con brillo por vértice (atributo glow) para que el motor y la quilla destaquen con el bloom
let MAT = null;
export function boatMaterial() {
  if (MAT) return MAT;
  MAT = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide });
  MAT.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.4;');
  };
  return MAT;
}
