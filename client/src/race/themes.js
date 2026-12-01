// =====================================================================
//  LA CORRIENTE - Temas de circuito: cada uno con su luz y su escenografía
//  - Anillo de los Faros: atardecer rosado, faros dorados y estandartes
//  - Cañón de la Forja: ocaso naranja con bruma, pórticos de hierro con
//    faroles, chimeneas humeantes y grúas mineras
//  - Raíces de la Espesura: luz dorada verdosa, árboles colosales, arcos de
//    raíces que hacen túneles, setas luminosas y esporas flotando
//  - Cumbres de los Alados: mediodía limpio, arcos y columnas de mármol,
//    obeliscos con alas doradas
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frameAt } from '../../../shared/race/track.js';

export const THEMES = {
  anillo: { sky: ['#2a3f8f', '#e9b59a', '#f7d8bd'], fog: '#d9a99a', near: 320, far: 1700, sun: '#ffd2a6', sunI: 3.0, sunOff: [-140, 70, 90], hemi: ['#cdd9ff', '#6a4a5e', 1.1], clouds: ['#fde4d2', '#8a7fb4'], amb: { color: '#ffe7c4', n: 220, size: 0.9, rise: 0.5 } },
  canon: { sky: ['#3b2a52', '#f08a4b', '#ffcf8f'], fog: '#c9805e', near: 220, far: 1300, sun: '#ffb070', sunI: 3.2, sunOff: [-160, 45, 60], hemi: ['#ffd9b8', '#4a2e2a', 1.0], clouds: ['#ffd6b0', '#7a5068'], amb: { color: '#ffb347', n: 380, size: 0.7, rise: 2.2 } },
  espesura: { sky: ['#1f4a5e', '#cfe39a', '#f2e6b0'], fog: '#9cb98a', near: 200, far: 1200, sun: '#fff0b0', sunI: 2.8, sunOff: [-100, 110, 70], hemi: ['#e6ffcf', '#3e4a2a', 1.25], clouds: ['#f4f7d8', '#7d9a78'], amb: { color: '#d6f57a', n: 520, size: 0.8, rise: 0.25 } },
  cumbres: { sky: ['#1d4fb0', '#a9d6ff', '#eaf6ff'], fog: '#b9d4ef', near: 380, far: 2000, sun: '#fffaf0', sunI: 3.4, sunOff: [-60, 160, 40], hemi: ['#e8f2ff', '#7a7f99', 1.3], clouds: ['#ffffff', '#9fb4d6'], amb: { color: '#ffffff', n: 160, size: 1.1, rise: 0.8 } },
};

// ---------------- utilidades de geometría ----------------
function painted(geo, color, glow = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const j = 1 + ((i * 7919) % 13) / 130 - 0.05; col[i * 3] = c.r * j; col[i * 3 + 1] = c.g * j; col[i * 3 + 2] = c.b * j; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  return g;
};
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// marco de pista → matriz (X = tangente, Y = arriba, Z = derecha)
function frameMatrix(t, s, lift = 0) {
  const f = frameAt(t, s);
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(f.tx, f.ty, f.tz), new THREE.Vector3(f.ux, f.uy, f.uz), new THREE.Vector3(f.rx, f.ry, f.rz));
  m.setPosition(f.px + f.ux * lift, f.py + f.uy * lift, f.pz + f.uz * lift);
  return { m, f };
}
// posiciones s libres (lejos de saltos y placas) para arcos sobre la pista
function arcSpots(t, every, R) {
  const out = [];
  for (let s = 120; s < t.L - 60; s += every * (0.75 + R() * 0.5)) {
    const si = Math.floor(s);
    if (t.jumps.some((j) => si > j.s - 40 && si < j.s + j.ramp + j.gap + 30)) continue;
    if (t.checkpoints.some((c) => Math.abs(c - si) < 30)) continue;
    out.push(si);
  }
  return out;
}

// ---------------- escenografía por tema ----------------
export function buildTheme(key, group, t) {
  const R = rng(t.seed * 31 + 7);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, metalness: 0.1 });
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.45, metalness: 0.6 });
  const glow = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  const parts = [], metalParts = [], glowParts = new Map();
  const addGlow = (c, g) => { if (!glowParts.has(c)) glowParts.set(c, []); glowParts.get(c).push(g); };
  const sideSpot = (minOff, maxOff) => {
    const s = Math.floor(R() * t.L), f = frameAt(t, s), sg = R() < 0.5 ? -1 : 1, off = f.w / 2 + minOff + R() * (maxOff - minOff);
    const x = f.px + f.rx * off * sg, z = f.pz + f.rz * off * sg;
    for (let m = 0; m < t.L; m += 8) { const d = Math.hypot(t.P[m * 3] - x, t.P[m * 3 + 2] - z); if (d < t.W[m] / 2 + 6) return null; }
    return { x, y: f.py, z, s, f };
  };
  const anim = [];

  if (key === 'canon') {
    // pórticos de hierro sobre la pista con faroles
    for (const s of arcSpots(t, 170, R)) {
      const { m, f } = frameMatrix(t, s);
      const w = f.w / 2 + 2.5, h = 11;
      const gs = [];
      for (const z of [-w, w]) { gs.push(painted(at(new THREE.BoxGeometry(1.2, h, 1.2), 0, h / 2 - 1, z), '#3d4250')); gs.push(painted(at(new THREE.BoxGeometry(2, 1, 2), 0, -0.5, z), '#2a2d36')); }
      gs.push(painted(at(new THREE.BoxGeometry(1.4, 1.4, w * 2 + 1.5), 0, h - 0.5, 0), '#4b5163'));
      for (let k = -2; k <= 2; k++) gs.push(painted(at(new THREE.BoxGeometry(0.25, 2.2, 0.25), 0, h - 2.2, k * w * 0.4, 0, 0, 0.6), '#5b6070'));
      for (const g of gs) metalParts.push(g.applyMatrix4(m));
      for (const z of [-w * 0.55, 0, w * 0.55]) addGlow('#ffb347', at(new THREE.OctahedronGeometry(0.55, 0), 0, h - 2.6, z).applyMatrix4(m));
    }
    // chimeneas humeantes y grúas en islotes laterales
    for (let k = 0; k < 26; k++) {
      const p = sideSpot(14, 90); if (!p) continue;
      const hh = 25 + R() * 45, r = 2 + R() * 2.5, base = p.y - 8 - R() * 25;
      parts.push(painted(at(new THREE.CylinderGeometry(r * 3, r * 0.5, 14, 7), p.x, base - 7, p.z, Math.PI), '#5d4a44'));
      metalParts.push(painted(at(new THREE.CylinderGeometry(r * 0.75, r, hh, 8), p.x, base + hh / 2, p.z), '#463a3a'));
      metalParts.push(painted(at(new THREE.TorusGeometry(r * 0.85, 0.3, 5, 10), p.x, base + hh * 0.7, p.z, Math.PI / 2), '#c9944a'));
      addGlow('#ff7a2a', at(new THREE.CylinderGeometry(r * 0.78, r * 0.78, 0.8, 8), p.x, base + hh, p.z));
      anim.push({ kind: 'smoke', x: p.x, y: base + hh + 1, z: p.z });
      if (k % 3 === 0) {
        metalParts.push(painted(at(new THREE.BoxGeometry(0.8, 18, 0.8), p.x + 8, base + 9, p.z), '#c9944a'));
        metalParts.push(painted(at(new THREE.BoxGeometry(16, 0.8, 0.8), p.x + 4, base + 18, p.z, 0, R() * 6), '#c9944a'));
      }
    }
  } else if (key === 'espesura') {
    // arcos de raíces sobre la pista: túneles vivos
    for (const s of arcSpots(t, 140, R)) {
      const { m, f } = frameMatrix(t, s);
      const w = f.w / 2 + 3;
      const gs = [];
      const arc = new THREE.TorusGeometry(w, 1.3 + R() * 0.6, 6, 16, Math.PI);
      gs.push(painted(at(arc, 0, -1, 0, 0, Math.PI / 2, 0, 1, 0.75 + R() * 0.2, 1), '#5a3a24'));
      gs.push(painted(at(new THREE.TorusGeometry(w * 0.92, 0.55, 5, 14, Math.PI), 2.4, -1, 0, 0, Math.PI / 2 + 0.15, 0, 1, 0.7, 1), '#6e4a2e'));
      for (let k = 0; k < 7; k++) { const a = 0.3 + (k / 6) * (Math.PI - 0.6); gs.push(painted(at(new THREE.ConeGeometry(0.25, 2.6 + R() * 2.5, 4), 0, Math.sin(a) * w * 0.78 - 2.5, Math.cos(a) * w, Math.PI), '#6aa84f')); }
      for (const g of gs) parts.push(g.applyMatrix4(m));
      addGlow('#c07bff', at(new THREE.IcosahedronGeometry(0.5, 0), 0.5, w * 0.7, w * 0.4).applyMatrix4(m));
    }
    // árboles colosales
    for (let k = 0; k < 30; k++) {
      const p = sideSpot(16, 120); if (!p) continue;
      const H = 50 + R() * 80, base = p.y - 30 - R() * 30;
      parts.push(painted(at(new THREE.CylinderGeometry(2.5 + R() * 2, 5 + R() * 3, H, 7), p.x, base + H / 2, p.z), '#5a3e28'));
      for (let c = 0; c < 4; c++) parts.push(painted(at(new THREE.IcosahedronGeometry(10 + R() * 10, 0), p.x + (R() - 0.5) * 16, base + H - 4 + c * 6, p.z + (R() - 0.5) * 16, 0, R() * 3, 0, 1, 0.55, 1), c % 2 ? '#4f9e3c' : '#6fbf4c'));
      parts.push(painted(at(new THREE.ConeGeometry(14, 22, 7), p.x, base - 11, p.z, Math.PI), '#4a3a2a'));
      for (let mm = 0; mm < 3; mm++) addGlow(mm % 2 ? '#6ff0e6' : '#c07bff', at(new THREE.SphereGeometry(1.2 + R(), 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), p.x + (R() - 0.5) * 10, base + 2 + R() * 6, p.z + (R() - 0.5) * 10));
    }
  } else if (key === 'cumbres') {
    // arcos de mármol sobre la pista
    for (const s of arcSpots(t, 200, R)) {
      const { m, f } = frameMatrix(t, s);
      const w = f.w / 2 + 2.5, h = 13;
      const gs = [];
      for (const z of [-w, w]) {
        gs.push(painted(at(new THREE.CylinderGeometry(0.9, 1.1, h, 10), 0, h / 2 - 1, z), '#ece9e0'));
        gs.push(painted(at(new THREE.BoxGeometry(2.6, 0.6, 2.6), 0, h - 0.7, z), '#d9d3c4'));
      }
      gs.push(painted(at(new THREE.BoxGeometry(2.4, 1.8, w * 2 + 3), 0, h + 0.5, 0), '#ece9e0'));
      gs.push(painted(at(new THREE.BoxGeometry(2.6, 0.4, w * 2 + 3.4), 0, h + 1.5, 0), '#e3bb5a'));
      for (const g of gs) parts.push(g.applyMatrix4(m));
      addGlow('#9fd8ff', at(new THREE.OctahedronGeometry(0.9, 0), 0, h + 3, 0).applyMatrix4(m));
    }
    // obeliscos con alas doradas y columnas en ruinas
    for (let k = 0; k < 24; k++) {
      const p = sideSpot(14, 110); if (!p) continue;
      const H = 22 + R() * 35, base = p.y - 10 - R() * 30;
      parts.push(painted(at(new THREE.CylinderGeometry(10 + R() * 6, 3, 16, 8), p.x, base - 8, p.z, Math.PI), '#c9c3b2'));
      if (k % 2) {
        parts.push(painted(at(new THREE.CylinderGeometry(1.2, 2.2, H, 4), p.x, base + H / 2, p.z, 0, Math.PI / 4), '#ece9e0'));
        for (const sg of [-1, 1]) metalParts.push(painted(at(new THREE.BoxGeometry(0.3, 4, 9), p.x + sg * 2.5, base + H - 4, p.z, 0, 0, sg * 0.5), '#e3bb5a'));
        addGlow('#fff3c4', at(new THREE.OctahedronGeometry(1.4, 0), p.x, base + H + 2, p.z));
      } else {
        for (let c = 0; c < 5; c++) { const a = (c / 5) * Math.PI * 2; parts.push(painted(at(new THREE.CylinderGeometry(0.8, 0.9, 6 + R() * 10, 8), p.x + Math.cos(a) * 7, base + 4, p.z + Math.sin(a) * 7), '#e6e1d6')); }
      }
    }
  } else {
    // anillo: estandartes en las boyas y faros dorados lejanos
    for (const s of arcSpots(t, 260, R)) {
      const { m, f } = frameMatrix(t, s);
      const w = f.w / 2 + 2;
      for (const z of [-w, w]) {
        metalParts.push(painted(at(new THREE.CylinderGeometry(0.15, 0.18, 9, 6), 0, 4.5, z), '#c9944a').applyMatrix4(m));
        // gallardete de cola de golondrina, ondeando hacia atrás (el viento de la Corriente)
        const fl = new THREE.Shape();
        fl.moveTo(0, 8.4); fl.bezierCurveTo(-1.2, 8.7, -2.2, 8.0, -3.4, 8.2); fl.lineTo(-2.4, 7.0); fl.lineTo(-3.4, 5.8);
        fl.bezierCurveTo(-2.2, 5.6, -1.2, 6.1, 0, 5.6); fl.lineTo(0, 8.4);
        const flag = new THREE.ExtrudeGeometry(fl, { depth: 0.06, bevelEnabled: false, curveSegments: 6 });
        parts.push(painted(at(flag, -0.1, 0, z - 0.03), z > 0 ? '#c8352e' : '#2f78c8').applyMatrix4(m));
        const band = new THREE.Shape(); band.moveTo(0, 8.4); band.lineTo(-0.45, 8.45); band.lineTo(-0.45, 5.62); band.lineTo(0, 5.6);
        metalParts.push(painted(at(new THREE.ExtrudeGeometry(band, { depth: 0.09, bevelEnabled: false }), -0.1, 0, z - 0.045), '#e0bd72').applyMatrix4(m));
        metalParts.push(painted(at(new THREE.SphereGeometry(0.28, 8, 6), 0, 9.1, z), '#e0bd72').applyMatrix4(m));
      }
    }
  }

  const merge = (list, material) => { if (!list.length) return; const g = mergeGeometries(list, false); g.computeVertexNormals(); const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; group.add(mesh); };
  merge(parts, mat);
  merge(metalParts, metal);
  for (const [c, list] of glowParts) { const g = mergeGeometries(list.map((x) => { const y = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(y.attributes)) if (k !== 'position' && k !== 'normal') y.deleteAttribute(k); return y; }), false); group.add(new THREE.Mesh(g, glow(c))); }

  // ---- ambiente: humo, esporas, polvo de luz (una nube de puntos animada) ----
  const A = THEMES[key]?.amb || THEMES.anillo.amb;
  const n = A.n, pos = new Float32Array(n * 3), seed = new Float32Array(n);
  const sources = anim.length ? anim : null;
  for (let i = 0; i < n; i++) {
    if (sources) { const s = sources[i % sources.length]; pos[i * 3] = s.x; pos[i * 3 + 1] = s.y; pos[i * 3 + 2] = s.z; }
    else { const s = Math.floor(R() * t.L), f = frameAt(t, s); pos[i * 3] = f.px + (R() - 0.5) * 120; pos[i * 3 + 1] = f.py + (R() - 0.3) * 40; pos[i * 3 + 2] = f.pz + (R() - 0.5) * 120; }
    seed[i] = R();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const smoke = !!sources;
  const pm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uCol: { value: new THREE.Color(smoke ? '#4a3f3f' : A.color) }, uSize: { value: A.size }, uRise: { value: A.rise }, uSmoke: { value: smoke ? 1 : 0 } },
    vertexShader: `attribute float seed; uniform float uTime, uSize, uRise, uSmoke; varying float vA;
      void main(){ vec3 p = position; float t = fract(uTime * (0.05 + seed * 0.05) + seed);
        if (uSmoke > 0.5) { p.y += t * 40.0; p.x += sin(t * 3.0 + seed * 9.0) * 6.0 * t + t * 14.0; p.z += cos(seed * 7.0) * 5.0 * t; vA = (1.0 - t) * smoothstep(0.0, 0.1, t) * 0.55; }
        else { p.y += sin(uTime * 0.4 + seed * 20.0) * 3.0 + uTime * uRise * (seed - 0.4); p.x += sin(uTime * 0.2 + seed * 31.0) * 4.0; vA = 0.5 + 0.5 * sin(uTime * 2.0 + seed * 40.0); }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * (uSmoke > 0.5 ? (8.0 + t * 26.0) : 3.0) * (300.0 / -mv.z);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uSmoke; varying float vA;
      void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(uCol * (uSmoke > 0.5 ? 1.0 : 1.6), a); }`,
  });
  const pts = new THREE.Points(g, pm);
  pts.frustumCulled = false;
  group.add(pts);
  return { update(time) { pm.uniforms.uTime.value = time; } };
}

// aplica la luz del tema a la escena
export function applyThemeLight(key, stage) {
  const T = THEMES[key] || THEMES.anillo;
  const sky = stage.sky.material.uniforms, cu = stage.clouds.material.uniforms;
  sky.top.value.set(T.sky[0]); sky.mid.value.set(T.sky[1]); sky.low.value.set(T.sky[2]);
  stage.scene.fog.color.set(T.fog);
  stage.scene.fog.near = T.near; stage.scene.fog.far = T.far;
  cu.uCol.value.set(T.clouds[0]); cu.uShade.value.set(T.clouds[1]); cu.uFar.value.set(T.fog);
  stage.sun.color.set(T.sun); stage.sun.intensity = T.sunI;
  stage.sunOffset.set(...T.sunOff);
  stage.hemi.color.set(T.hemi[0]); stage.hemi.groundColor.set(T.hemi[1]); stage.hemi.intensity = T.hemi[2];
}
