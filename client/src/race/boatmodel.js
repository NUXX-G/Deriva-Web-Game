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
  // mástil, botavara y vela
  const mastH = hullN === 1 ? 4.6 : 4.0;
  parts.push(paint(tr(new THREE.CylinderGeometry(0.07, 0.09, mastH, 6), { x: 0.4, y: deckY + mastH / 2 }), wood));
  parts.push(paint(tr(new THREE.CylinderGeometry(0.045, 0.045, 2.2, 5), { x: -0.55, y: deckY + 0.6, rz: Math.PI / 2 }), wood));
  // latina y ala van a lo largo del barco (plano XY); la cuadra, atravesada (plano ZY)
  const sk = look.sail | 0;
  const sail = paint(tr(sailGeo(sk, mastH - 0.4), { x: 0.4, y: deckY - 0.1, ry: sk === 1 ? Math.PI / 2 : 0 }), c2);
  {
    // paños de la vela: franjas alternas un poco más oscuras (se lee como lona cosida)
    const p = sail.attributes.position, c = sail.attributes.color;
    for (let i = 0; i < p.count; i += 3) {
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, k = Math.floor((y - deckY) / 0.55) % 2 ? 0.86 : 1;
      for (let j = 0; j < 3; j++) c.setXYZ(i + j, c.getX(i + j) * k, c.getY(i + j) * k, c.getZ(i + j) * k);
    }
  }
  parts.push(sail);
  parts.push(paint(tr(new THREE.ConeGeometry(0.16, 0.5, 4), { x: 0.4, y: deckY + mastH + 0.2 }), brass));
  parts.push(paint(tr(new THREE.BoxGeometry(0.5, 0.3, 0.03), { x: 0.15, y: deckY + mastH - 0.1 }), glowC, 0.8));
  // jarcia: obenques desde el tope del palo a proa y a las bandas (silueta de velero de verdad)
  const top = new THREE.Vector3(0.4, deckY + mastH - 0.15, 0);
  const stay = (to, r = 0.02) => { const d = new THREE.Vector3().subVectors(to, top), len = d.length(); const g = new THREE.CylinderGeometry(r, r, len, 3); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(top.x, top.y, top.z); return paint(g, '#2b2a2e'); };
  const halfW = hullN === 1 ? 1.0 : hullN === 2 ? 1.25 : 0.7;
  parts.push(stay(new THREE.Vector3(hullN === 1 ? 2.4 : 2.2, deckY, 0)), stay(new THREE.Vector3(-0.3, deckY, halfW)), stay(new THREE.Vector3(-0.3, deckY, -halfW)));
  // gallardete en el tope
  const pen = new THREE.Shape(); pen.moveTo(0, 0); pen.lineTo(-0.9, 0.09); pen.lineTo(0, 0.24);
  parts.push(paint(tr(new THREE.ShapeGeometry(pen), { x: 0.36, y: deckY + mastH + 0.05 }), c2));
  // filete de latón a lo largo de la borda
  if (hullN !== 1) for (const z of hullN === 2 ? [-0.95 - 0.38, -0.95 + 0.38, 0.95 - 0.38, 0.95 + 0.38] : [-0.76, 0.76]) parts.push(paint(tr(new THREE.BoxGeometry(hullN === 2 ? 4.0 : 4.1, 0.05, 0.04), { y: deckY - 0.1, z, x: 0.05 }), brass, 0.15));
  // portillas del galeón
  if (hullN === 1) for (const z of [-1.0, 1.0]) for (let k = 0; k < 4; k++) parts.push(paint(tr(new THREE.TorusGeometry(0.13, 0.035, 4, 10), { x: -1.0 + k * 0.85, y: 0.55, z: z * 1.01 }), brass, 0.2), paint(tr(new THREE.CircleGeometry(0.1, 8), { x: -1.0 + k * 0.85, y: 0.55, z: z * 1.02, ry: z > 0 ? 0 : Math.PI }), glowC, 0.7));
  // aletas de éter bajo la quilla (sustituyen a la barra plana)
  for (const z of hullN === 2 ? [-0.95, 0.95] : [-0.18, 0.18]) {
    const fin = new THREE.Shape(); fin.moveTo(0.9, 0); fin.lineTo(-0.9, 0); fin.quadraticCurveTo(-1.1, -0.35, -0.6, -0.42); fin.lineTo(0.9, 0);
    parts.push(paint(tr(new THREE.ShapeGeometry(fin), { x: 0.2, y: 0.08, z, rz: 0 }), glowC, 0.9));
  }
  // timonel: un tripulante a popa con sombrero del color de la vela
  const helmX = hullN === 1 ? -1.75 : -1.5, helmY = hullN === 1 ? 1.7 : deckY;
  parts.push(paint(tr(new THREE.CapsuleGeometry(0.17, 0.32, 2, 6), { x: helmX, y: helmY + 0.36 }), '#3d3a4a'));
  parts.push(paint(tr(new THREE.SphereGeometry(0.15, 8, 6), { x: helmX + 0.02, y: helmY + 0.78 }), '#e9c9a6'));
  parts.push(paint(tr(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 10), { x: helmX + 0.02, y: helmY + 0.9 }), c2));
  parts.push(paint(tr(new THREE.CylinderGeometry(0.12, 0.14, 0.16, 8), { x: helmX + 0.02, y: helmY + 0.99 }), c2));
  parts.push(paint(tr(new THREE.TorusGeometry(0.22, 0.03, 4, 10), { x: helmX + 0.38, y: helmY + 0.55, ry: Math.PI / 2 }), wood));
  // mascarón de proa
  parts.push(paint(tr(new THREE.ConeGeometry(0.12, 0.6, 5), { x: (hullN === 1 ? 2.55 : 2.35), y: deckY * 0.75, rz: -Math.PI / 2 }), brass));
  const g = mergeGeometries(parts, false);
  g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}

// ---------- vela pintada: 48×48 píxeles con la paleta de colores de los barcos (0 = transparente) ----------
export const PAINT_N = 48;
export function paintCanvas(pt, scale = 1) {
  const c = document.createElement('canvas'); c.width = c.height = PAINT_N * scale;
  const x = c.getContext('2d');
  if (pt && pt.length === PAINT_N * PAINT_N) for (let i = 0; i < pt.length; i++) {
    const v = parseInt(pt[i], 16); if (!v) continue;
    x.fillStyle = BOAT_COLORS[v - 1] || '#fff'; x.fillRect((i % PAINT_N) * scale, Math.floor(i / PAINT_N) * scale, scale, scale);
  }
  return c;
}
const decalCache = new Map();
// malla con el dibujo encima de la vela (misma forma y curvatura), o null si no hay dibujo
export function sailDecal(look) {
  if (!look?.pt || look.pt.length !== PAINT_N * PAINT_N) return null;
  const hullN = look.hull | 0, sk = look.sail | 0;
  const deckY = hullN === 1 ? 1.05 : hullN === 2 ? 0.7 : 0.78, mastH = hullN === 1 ? 4.6 : 4.0;
  const key = hullN + ':' + sk;
  let geo = decalCache.get(key);
  if (!geo) {
    geo = sailGeo(sk, mastH - 0.4);
    // las uv de ShapeGeometry son las coordenadas de la forma: normalizarlas a 0..1
    const uv = geo.attributes.uv; let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let i = 0; i < uv.count; i++) { a = Math.min(a, uv.getX(i)); b = Math.max(b, uv.getX(i)); c = Math.min(c, uv.getY(i)); d = Math.max(d, uv.getY(i)); }
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - a) / (b - a || 1), (uv.getY(i) - c) / (d - c || 1));
    tr(geo, { x: 0.4, y: deckY - 0.1, ry: sk === 1 ? Math.PI / 2 : 0 });
    decalCache.set(key, geo);
  }
  const tex = new THREE.CanvasTexture(paintCanvas(look.pt));
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false;
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'sailDecal';
  return mesh;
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
