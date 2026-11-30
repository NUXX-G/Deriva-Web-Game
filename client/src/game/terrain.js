// =====================================================================
//  Terreno: islas flotantes, errantes, puentes, rampas, Corriente, decoración
// =====================================================================
import * as THREE from 'three';
import { T } from '../../../shared/defs.js';
import { makeNoise, rng } from '../../../shared/mapgen.js';
import { bridgeTiles } from '../../../shared/geom.js';
import { addFog, makeTeamMaterial, treeGeo } from './models.js';

const C = (h) => new THREE.Color(h);
const PAL = {
  grass: [C('#6fae5a'), C('#7dbb62'), C('#5f9f55'), C('#86c46a')],
  grassErr: [C('#5fb8a2'), C('#6cc6ae'), C('#57a998'), C('#79d2b8')],
  stone: [C('#a8a39a'), C('#b6b0a5'), C('#9c978e')],
  rim: C('#c9b98a'),
  soil: C('#6b5138'),
  rock: C('#7d6a5e'),
  rock2: C('#5b4a52'),
  deep: C('#3a3048'),
};

function islandGeometry(S, isLand, opts) {
  const { seed, errant = false, center = null, centerR = 0 } = opts;
  const noise = makeNoise(seed + 991);
  // distancia al borde
  const d = new Float32Array(S * S).fill(0);
  const q = [];
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const i = z * S + x;
    if (!isLand(x, z)) { d[i] = 0; continue; }
    let edge = false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!isLand(x + dx, z + dz)) edge = true;
    if (edge) { d[i] = 1; q.push(i); } else d[i] = Infinity;
  }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % S, z = (i / S) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
      const j = nz * S + nx;
      if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q.push(j); }
    }
  }
  const S1 = S + 1;
  const topY = new Float32Array(S1 * S1), depth = new Float32Array(S1 * S1), offX = new Float32Array(S1 * S1), offZ = new Float32Array(S1 * S1); const ejx = new Float32Array(S1 * S1), ejz = new Float32Array(S1 * S1);
  for (let z = 0; z <= S; z++) for (let x = 0; x <= S; x++) {
    let sum = 0, n = 0, edge = false;
    for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      const tx = x + dx, tz = z + dz;
      if (isLand(tx, tz)) { sum += d[tz * S + tx]; n++; } else edge = true;
    }
    const c = z * S1 + x;
    const nn = noise(x * 0.37 + 7, z * 0.37 + 3);
    topY[c] = (nn - 0.5) * 0.12;
    const avg = n ? sum / n : 0;
    depth[c] = edge ? 0.9 + nn * 0.7 : Math.min(30, 1.2 + Math.pow(avg, 1.15) * 1.55 + (noise(x * 0.21, z * 0.21) - 0.5) * 3.5);
    offX[c] = (noise(x * 0.5 + 40, z * 0.5) - 0.5) * 0.5;
    offZ[c] = (noise(x * 0.5, z * 0.5 + 40) - 0.5) * 0.5;
    if (edge && n) { ejx[c] = (noise(x * 0.9 + 70, z * 0.9 + 13) - 0.5) * 0.8; ejz[c] = (noise(x * 0.9 + 5, z * 0.9 + 77) - 0.5) * 0.8; offX[c] = ejx[c] * 1.3; offZ[c] = ejz[c] * 1.3; }
  }
  const pos = [], col = [];
  const push = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); };
  const tmp = new THREE.Color();
  // color de la superficie por esquina: degradados suaves en vez de baldosas
  const topCol = new Array(S1 * S1);
  const gA = errant ? C('#58b39c') : C('#5f9f4e'), gB = errant ? C('#86dcc0') : C('#9ccd6a'), gC = errant ? C('#4a9a8a') : C('#4f8a4a');
  const meadow = C('#c9d77a'), dirt = C('#a58a5c'), flower = C('#e6c76a'), stoneA = C('#b3ada2'), stoneB = C('#8f8a82');
  for (let z = 0; z <= S; z++) for (let x = 0; x <= S; x++) {
    let land = 0, edge = 0;
    for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { if (isLand(x + dx, z + dz)) land++; else edge++; }
    if (!land) continue;
    const n1 = noise(x * 0.07 + 11, z * 0.07 + 5), n2 = noise(x * 0.23 + 3, z * 0.23 + 9), n3 = noise(x * 0.6, z * 0.6);
    const c = new THREE.Color().copy(gA).lerp(gB, Math.max(0, Math.min(1, (n1 - 0.25) * 1.6)));
    c.lerp(gC, Math.max(0, (n2 - 0.6) * 2));
    if (n2 > 0.72 && !errant) c.lerp(meadow, (n2 - 0.72) * 2.2);
    if (n3 > 0.82 && !errant) c.lerp(flower, 0.35);
    if (n1 < 0.2) c.lerp(dirt, (0.2 - n1) * 2.5);
    if (center) {
      const r = Math.hypot(x - center[0], z - center[1]);
      const pave = r < centerR * 0.88 ? Math.max(0, Math.min(1, (noise(x * 0.35, z * 0.35) - 0.28) * 3)) : 0;
      if (pave > 0) c.lerp(tmp.copy(stoneA).lerp(stoneB, noise(x * 0.9 + 21, z * 0.9 + 4)), pave * 0.85);
    }
    if (edge) c.lerp(PAL.rim, 0.3);
    c.multiplyScalar(0.94 + n3 * 0.12);
    topCol[z * S1 + x] = c;
  }
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    if (!isLand(x, z)) continue;
    const i = z * S + x;
    const c00 = z * S1 + x, c10 = z * S1 + x + 1, c01 = (z + 1) * S1 + x, c11 = (z + 1) * S1 + x + 1;
    // ---- superficie ----
    push(x + ejx[c00], topY[c00], z + ejz[c00], topCol[c00]); push(x + ejx[c01], topY[c01], z + 1 + ejz[c01], topCol[c01]); push(x + 1 + ejx[c10], topY[c10], z + ejz[c10], topCol[c10]);
    push(x + 1 + ejx[c10], topY[c10], z + ejz[c10], topCol[c10]); push(x + ejx[c01], topY[c01], z + 1 + ejz[c01], topCol[c01]); push(x + 1 + ejx[c11], topY[c11], z + 1 + ejz[c11], topCol[c11]);
    // ---- parte inferior ----
    const under = (c) => { const t = Math.min(1, depth[c] / 18); return tmp.copy(PAL.rock).lerp(PAL.rock2, t * 0.8).lerp(PAL.deep, Math.max(0, t - 0.5)); };
    const ux = (c, xx) => xx + offX[c], uz = (c, zz) => zz + offZ[c];
    push(ux(c00, x), -depth[c00], uz(c00, z), under(c00).clone());
    push(ux(c10, x + 1), -depth[c10], uz(c10, z), under(c10).clone());
    push(ux(c01, x), -depth[c01], uz(c01, z + 1), under(c01).clone());
    push(ux(c10, x + 1), -depth[c10], uz(c10, z), under(c10).clone());
    push(ux(c11, x + 1), -depth[c11], uz(c11, z + 1), under(c11).clone());
    push(ux(c01, x), -depth[c01], uz(c01, z + 1), under(c01).clone());
    // ---- paredes ----
    const wall = (ax0, az0, ca, bx0, bz0, cb) => {
      const ax = ax0 + ejx[ca], az = az0 + ejz[ca], bx = bx0 + ejx[cb], bz = bz0 + ejz[cb];
      const ya = topY[ca], yb = topY[cb];
      const sa = ya - 0.35, sb = yb - 0.35;
      const da = -depth[ca], db = -depth[cb];
      // franja de tierra
      push(ax, ya, az, PAL.soil); push(bx, yb, bz, PAL.soil); push(ax, sa, az, PAL.soil);
      push(bx, yb, bz, PAL.soil); push(bx, sb, bz, PAL.soil); push(ax, sa, az, PAL.soil);
      // roca hasta la parte inferior (con el desplazamiento de la cara inferior)
      const r1 = PAL.rock;
      push(ax, sa, az, r1); push(bx, sb, bz, r1); push(ux(ca, ax0), da, uz(ca, az0), PAL.rock2);
      push(bx, sb, bz, r1); push(ux(cb, bx0), db, uz(cb, bz0), PAL.rock2); push(ux(ca, ax0), da, uz(ca, az0), PAL.rock2);
    };
    if (!isLand(x, z - 1)) wall(x + 1, z, c10, x, z, c00);
    if (!isLand(x, z + 1)) wall(x, z + 1, c01, x + 1, z + 1, c11);
    if (!isLand(x - 1, z)) wall(x, z, c00, x, z + 1, c01);
    if (!isLand(x + 1, z)) wall(x + 1, z + 1, c11, x + 1, z, c10);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// divide una geometría no indexada en trozos cuadrados por el centro de cada triángulo
function splitGeometry(g, size) {
  const pos = g.attributes.position.array, col = g.attributes.color.array, nor = g.attributes.normal.array;
  const buckets = new Map();
  for (let i = 0; i < pos.length; i += 9) {
    const cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
    const key = Math.floor(cx / size) + ',' + Math.floor(cz / size);
    let b = buckets.get(key);
    if (!b) { b = { p: [], c: [], n: [] }; buckets.set(key, b); }
    for (let k = 0; k < 9; k++) { b.p.push(pos[i + k]); b.c.push(col[i + k]); b.n.push(nor[i + k]); }
  }
  const out = [];
  for (const b of buckets.values()) {
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    cg.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    cg.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    cg.computeBoundingSphere();
    out.push(cg);
  }
  return out;
}

export class Terrain {
  constructor(scene, map, fogUniforms, quality) {
    this.scene = scene;
    this.map = map;
    this.fog = fogUniforms;
    const S = map.S;
    this.group = new THREE.Group();
    scene.add(this.group);

    // ---- tierra fija ----
    this.landMat = addFog(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }), fogUniforms);
    const tiles = map.tiles;
    const g = islandGeometry(S, (x, z) => x >= 0 && z >= 0 && x < S && z < S && tiles[z * S + x] === T.LAND, { seed: map.seed, center: [map.cx, map.cz], centerR: map.rCenter });
    // en trozos: así el navegador descarta lo que queda fuera de la cámara
    this.land = [];
    for (const cg of splitGeometry(g, 48)) {
      const mesh = new THREE.Mesh(cg, this.landMat);
      mesh.receiveShadow = true;
      mesh.castShadow = quality >= 2;
      this.group.add(mesh);
      this.land.push(mesh);
    }
    g.dispose();

    // ---- islas errantes ----
    this.errMat = addFog(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide }), fogUniforms);
    this.errants = map.errant.map((e, i) => {
      let minx = 0, minz = 0, maxx = 0, maxz = 0;
      for (const [dx, dz] of e.shape) { minx = Math.min(minx, dx); minz = Math.min(minz, dz); maxx = Math.max(maxx, dx); maxz = Math.max(maxz, dz); }
      const pad = 2, W = Math.max(maxx - minx, maxz - minz) + 1 + pad * 2;
      const set = new Set(e.shape.map(([dx, dz]) => (dz - minz + pad) * W + (dx - minx + pad)));
      const geo = islandGeometry(W, (x, z) => x >= 0 && z >= 0 && x < W && z < W && set.has(z * W + x), { seed: e.seed, errant: true });
      geo.translate(minx - pad, 0, minz - pad);
      const mesh = new THREE.Mesh(geo, this.errMat);
      mesh.receiveShadow = true;
      mesh.castShadow = quality >= 2;
      // cristales colgantes brillantes
      const hang = new THREE.Group();
      const cm = new THREE.MeshStandardMaterial({ color: '#6ff0e6', emissive: '#3fd8cf', emissiveIntensity: 1.6, flatShading: true });
      const R = rng(e.seed);
      for (let k = 0; k < 7; k++) {
        const [dx, dz] = e.shape[Math.floor(R() * e.shape.length)];
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.4 + R() * 0.4, 0), cm);
        m.scale.set(1, 3 + R() * 2, 1);
        m.position.set(dx + 0.5, -4 - R() * 6, dz + 0.5);
        hang.add(m);
      }
      mesh.add(hang);
      this.group.add(mesh);
      const slot = map.slots[e.slot];
      mesh.position.set(slot.ox, 0, slot.oz);
      return { mesh, x: slot.ox, z: slot.oz, tx: slot.ox, tz: slot.oz };
    });

    // ---- la Corriente ----
    this.time = { value: 0 };
    const rg = new THREE.RingGeometry(map.rIn + 0.5, map.rOut - 0.5, 160, 4);
    rg.rotateX(-Math.PI / 2);
    rg.translate(map.cx, -1.6, map.cz);
    this.corriente = new THREE.Mesh(rg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.time, uC: { value: new THREE.Vector2(map.cx, map.cz) }, uR: { value: new THREE.Vector2(map.rIn, map.rOut) }, uFlow: { value: 0 } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform float uTime; uniform vec2 uC; uniform vec2 uR; uniform float uFlow; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 d = vW.xz - uC; float r = length(d); float a = atan(d.y, d.x);
          float t = (r - uR.x) / (uR.y - uR.x);
          float edge = smoothstep(0.0, 0.18, t) * smoothstep(1.0, 0.82, t);
          float sp = uTime * (0.03 + uFlow * 0.12);
          float s = n(vec2(a * 9.0 - sp * 25.0, t * 34.0)) * n(vec2(a * 16.0 - sp * 45.0, t * 52.0 + 3.0));
          float streak = smoothstep(0.42, 0.85, s);
          vec3 col = mix(vec3(0.45,0.75,1.0), vec3(0.45,1.0,0.92), t);
          gl_FragColor = vec4(col * (streak * 0.28 + 0.035) * edge * (0.6 + uFlow * 1.2), 1.0);
        }`,
    }));
    this.corriente.renderOrder = 1;
    this.group.add(this.corriente);

    // ---- rampas ----
    const rampGeo = new THREE.BoxGeometry(1, 0.12, 1);
    this.rampMat = new THREE.MeshStandardMaterial({ color: '#7ff6ee', emissive: '#39d6cb', emissiveIntensity: 1.1, transparent: true, opacity: 0.78, roughness: 0.3 });
    this.ramps = new THREE.InstancedMesh(rampGeo, this.rampMat, 1200);
    this.ramps.count = 0;
    this.group.add(this.ramps);

    // ---- puentes ----
    this.bridges = new Map();
    this.plankMat = addFog(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide }), fogUniforms);

    // ---- decoración ----
    this.decor = [];
    this.buildDecor(map, quality);
  }

  buildDecor(map, quality) {
    const S = map.S, R = rng(map.seed + 5);
    const mat = makeTeamMaterial(this.fog);
    const noise = makeNoise(map.seed + 77);
    const blocked = new Set();
    for (const r of map.resources) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) blocked.add((Math.floor(r.z) + dz) * S + Math.floor(r.x) + dx);
    for (const st of map.starts) if (st) for (let dz = -6; dz <= 11; dz++) for (let dx = -6; dx <= 11; dx++) blocked.add((st.z + dz) * S + st.x + dx);
    for (const f of map.faros) for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) blocked.add((Math.round(f.z) + dz) * S + Math.round(f.x) + dx);
    const lists = [[], [], [], [], []];
    const density = quality >= 1 ? 1 : 0.5;
    for (let z = 1; z < S - 1; z++) for (let x = 1; x < S - 1; x++) {
      const i = z * S + x;
      if (map.tiles[i] !== T.LAND) continue;
      if (R() < 0.22 * density) lists[4].push([x + R(), z + R(), 0.7 + R() * 0.6, R() * 6.28]);
      if (blocked.has(i)) continue;
      const n = noise(x * 0.12, z * 0.12);
      const p = (n > 0.62 ? 0.32 : n > 0.5 ? 0.08 : 0.015) * density;
      if (R() > p) continue;
      const k = n > 0.62 ? (R() < 0.6 ? 0 : 1) : R() < 0.5 ? 2 : (R() < 0.5 ? 3 : 1);
      lists[k].push([x + 0.2 + R() * 0.6, z + 0.2 + R() * 0.6, 0.7 + R() * 0.7, R() * 6.28]);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const CH = 64;
    lists.forEach((all, k) => {
      if (!all.length) return;
      const geo = treeGeo(k);
      // agrupar por trozos para poder descartar los que no se ven
      const chunks = new Map();
      for (const it of all) { const key = Math.floor(it[0] / CH) + ',' + Math.floor(it[1] / CH); if (!chunks.has(key)) chunks.set(key, []); chunks.get(key).push(it); }
      for (const list of chunks.values()) {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3).fill(1), 3);
        list.forEach(([x, z, sc, rot], i) => {
          q.setFromAxisAngle(up, rot); s.set(sc, sc, sc); p.set(x, 0, z);
          im.setMatrixAt(i, m4.compose(p, q, s));
        });
        im.computeBoundingSphere();
        im.castShadow = quality >= 2 && k < 4;
        im.receiveShadow = true;
        im.userData.grass = k === 4;
        this.group.add(im);
        this.decor.push({ im, list });
      }
    });
  }

  // ocultar decoración bajo una huella
  clearDecor(x0, z0, w, h) {
    const m4 = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const d of this.decor) {
      let ch = false;
      d.list.forEach((it, i) => {
        if (it[0] > x0 - 0.3 && it[0] < x0 + w + 0.3 && it[1] > z0 - 0.3 && it[1] < z0 + h + 0.3 && it[2] > 0) {
          it[2] = 0; d.im.setMatrixAt(i, m4); ch = true;
        }
      });
      if (ch) d.im.instanceMatrix.needsUpdate = true;
    }
  }

  setErrantTarget(i, x, z) { const e = this.errants[i]; if (e) { e.tx = x; e.tz = z; } }

  setRamps(list) {
    const S = this.map.S, m4 = new THREE.Matrix4();
    const n = Math.min(list.length, 1200);
    for (let k = 0; k < n; k++) {
      const j = list[k];
      m4.makeTranslation((j % S) + 0.5, -0.04, ((j / S) | 0) + 0.5);
      this.ramps.setMatrixAt(k, m4);
    }
    this.ramps.count = n;
    this.ramps.instanceMatrix.needsUpdate = true;
  }

  setBridge(id, b, S) {
    // b: {x1,z1,x2,z2,prog}
    let rec = this.bridges.get(id);
    if (!rec) {
      const tiles = bridgeTiles(S, b.x1, b.z1, b.x2, b.z2).filter((j) => this.map.tiles[j] !== T.LAND);
      const ux = b.x2 - b.x1, uz = b.z2 - b.z1, L = Math.hypot(ux, uz) || 1;
      tiles.sort((a, c) => (((a % S) - b.x1) * ux + (((a / S) | 0) - b.z1) * uz) - (((c % S) - b.x1) * ux + (((c / S) | 0) - b.z1) * uz));
      const pos = [], col = [];
      const ang = Math.atan2(uz, ux);
      const wood = [new THREE.Color('#9a6b3f'), new THREE.Color('#87592f'), new THREE.Color('#a87a4a')];
      const box = new THREE.BoxGeometry(1.02, 0.18, 1.02).toNonIndexed();
      const bp = box.attributes.position;
      for (let t = 0; t < tiles.length; t++) {
        const j = tiles[t], cx = (j % S) + 0.5, cz = ((j / S) | 0) + 0.5;
        const c = wood[(j * 7) % 3];
        for (let v = 0; v < bp.count; v++) {
          const x = bp.getX(v), y = bp.getY(v), z = bp.getZ(v);
          const rx = x * Math.cos(-ang) - z * Math.sin(-ang), rz = x * Math.sin(-ang) + z * Math.cos(-ang);
          pos.push(cx + rx * 0.98, y - 0.1, cz + rz * 0.98);
          col.push(c.r, c.g, c.b);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, this.plankMat);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      // postes con cuerdas
      rec = { mesh, n: tiles.length, per: bp.count, tiles };
      this.bridges.set(id, rec);
    }
    const shown = Math.max(1, Math.ceil(rec.n * Math.min(1, b.prog / 100)));
    rec.mesh.geometry.setDrawRange(0, shown * rec.per);
    rec.mesh.material.opacity = 1;
    rec.ghost = b.prog < 100;
  }

  removeBridge(id) {
    const r = this.bridges.get(id);
    if (!r) return;
    this.group.remove(r.mesh);
    r.mesh.geometry.dispose();
    this.bridges.delete(id);
  }

  update(dt, drifting, camDist = 40) {
    // hierba solo de cerca (ahorra mucho al alejar la cámara)
    const showGrass = camDist < 72;
    if (showGrass !== this.grassOn) { this.grassOn = showGrass; for (const d of this.decor) if (d.im.userData.grass) d.im.visible = showGrass; }
    this.time.value += dt;
    this.corriente.material.uniforms.uFlow.value += ((drifting ? 1 : 0) - this.corriente.material.uniforms.uFlow.value) * Math.min(1, dt * 1.5);
    const k = Math.min(1, dt * 10);
    for (const e of this.errants) {
      e.x += (e.tx - e.x) * k; e.z += (e.tz - e.z) * k;
      e.mesh.position.set(e.x, Math.sin(this.time.value * 0.6 + e.tx) * 0.0, e.z);
    }
    this.rampMat.emissiveIntensity = 0.9 + Math.sin(this.time.value * 3) * 0.3;
  }
}
