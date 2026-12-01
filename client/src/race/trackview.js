// =====================================================================
//  LA CORRIENTE - Vista del circuito
//  - La cinta de éter: corriente luminosa que fluye (sombreador propio)
//  - Boyas en los bordes, arcos de control, arco de salida
//  - Placas de turbo, rampas y cascadas de éter en los huecos de los saltos
//  - Cristales que dan turbo, islas flotantes con árboles y el Gran Faro
// =====================================================================
import * as THREE from 'three';
import { ITEMS } from '../../../shared/race/items.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frameAt } from '../../../shared/race/track.js';
import { treeGeo } from '../game/models.js';
import { buildTheme } from './themes.js';

const STEP = 2; // metros por anillo de la malla

// ---------------- sombreador de la Corriente ----------------
function ribbonMaterial(uTime) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, side: THREE.DoubleSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: `
      attribute vec2 tuv; varying vec2 vUv; varying float vFog;
      #include <fog_pars_vertex>
      void main(){ vUv = tuv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ return n(p) * 0.5 + n(p * 2.03 + 1.7) * 0.3 + n(p * 4.1 + 3.1) * 0.2; }
      void main(){
        float u = vUv.x; float s = vUv.y;
        float a = abs(u);
        // la Corriente: un río de éter. Flujo deformado (domain warp) que corre hacia delante,
        // venas brillantes estilo cáustica y espuma rota en las orillas. Nada de líneas de carril.
        vec2 p = vec2(u * 3.2, s * 0.045);
        vec2 w = vec2(fb(p + vec2(0.0, -uTime * 0.55)), fb(p * 1.3 + vec2(5.2, -uTime * 0.8)));
        float flow = fb(p * 1.6 + w * 1.8 + vec2(0.0, -uTime * 1.1));
        // cáusticas: crestas finas donde el ruido cruza 0.5
        float cau = 1.0 - smoothstep(0.0, 0.06, abs(fb(vec2(u * 5.5, s * 0.11) + w * 1.4 + vec2(0.0, -uTime * 1.6)) - 0.5));
        float cau2 = 1.0 - smoothstep(0.0, 0.04, abs(fb(vec2(u * 9.0, s * 0.2) + w * 2.0 + vec2(3.0, -uTime * 2.6)) - 0.5));
        vec3 deep = vec3(0.012, 0.02, 0.085), mid = vec3(0.0, 0.16, 0.22), shallow = vec3(0.05, 0.42, 0.46), hi = vec3(0.55, 1.0, 0.92);
        float depth = smoothstep(0.0, 0.9, a) * 0.7 + flow * 0.5;
        vec3 col = mix(deep, mid, smoothstep(0.15, 0.7, depth));
        col = mix(col, shallow, smoothstep(0.75, 1.1, depth) * 0.6);
        col += hi * (cau * 0.22 + cau2 * 0.12) * (0.4 + flow);
        // vetas largas de corriente (indican el sentido sin ser marcas pintadas)
        float streak = smoothstep(0.7, 0.95, n(vec2(u * 7.0, s * 0.05 - uTime * 3.2)));
        col += hi * streak * 0.12;
        // orillas: espuma rota en vez de una línea
        float foamN = fb(vec2(u * 12.0, s * 0.35 - uTime * 2.0));
        float edge = smoothstep(0.86 + foamN * 0.08, 0.99, a);
        col = mix(col, vec3(0.75, 1.0, 0.97), edge * 0.9);
        col += vec3(0.1, 0.55, 0.6) * smoothstep(0.7, 0.9, a) * 0.25;
        // destellos que viajan con la corriente
        // (puntos redondos y suaves: las celdas rectangulares de antes parecían marcas de carril)
        vec2 gp = vec2(u * 10.0, s * 0.35 - uTime * 3.2); vec2 gi = floor(gp), gf2 = fract(gp) - 0.5;
        float on = step(0.93, h(gi)); vec2 off = vec2(h(gi + 3.1), h(gi + 7.7)) - 0.5;
        float sp = on * smoothstep(0.16, 0.0, length((gf2 - off * 0.6) * vec2(1.0, 0.5)));
        col += vec3(0.8, 1.0, 0.98) * sp * (0.35 + 0.35 * sin(uTime * 6.0 + h(gi) * 20.0));
        float alpha = mix(0.9, 1.0, edge);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

export class TrackView {
  constructor(scene, track, quality = 1) {
    this.t = track; this.q = quality;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.time = 0;
    this.buildRibbon();
    this.buildBuoys();
    this.buildGates();
    this.buildPads();
    this.buildJumps();
    this.buildCrystals();
    this.buildBoxes();
    this.buildIslands();
    this.buildLandmarks();
    this.theme = buildTheme(track.theme || track.key, this.group, track);
  }

  // ---------------- cinta ----------------
  buildRibbon() {
    const t = this.t, COLS = 8;
    const pos = [], uv = [], idx = [];
    let rows = 0, prevGap = true;
    const fr = {};
    const segs = [];
    for (let s = 0; s <= t.L; s += STEP) {
      frameAt(t, s, fr);
      const gap = (t.F[Math.floor(s) % t.L] & 1) !== 0;
      if (gap) { prevGap = true; continue; }
      const base = pos.length / 3;
      for (let c = 0; c <= COLS; c++) {
        const u = (c / COLS) * 2 - 1;
        const l = u * fr.w / 2;
        pos.push(fr.px + fr.rx * l, fr.py + fr.ry * l, fr.pz + fr.rz * l);
        uv.push(u, s);
      }
      if (!prevGap) {
        const a = base - (COLS + 1);
        for (let c = 0; c < COLS; c++) idx.push(a + c, base + c, a + c + 1, a + c + 1, base + c, base + c + 1);
      }
      prevGap = false;
      rows++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('tuv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    this.ribbonMat = ribbonMaterial();
    const m = new THREE.Mesh(g, this.ribbonMat);
    m.renderOrder = 1;
    this.group.add(m);
    // panza rocosa/oscura bajo la cinta (da cuerpo y sombra)
    const under = [], uidx = [];
    prevGap = true;
    for (let s = 0; s <= t.L; s += STEP * 2) {
      frameAt(t, s, fr);
      if (t.F[Math.floor(s) % t.L] & 1) { prevGap = true; continue; }
      const base = under.length / 3;
      const w = fr.w / 2 + 0.2;
      for (const [l, d] of [[-w, 0.05], [-w * 0.6, 1.3], [w * 0.6, 1.3], [w, 0.05]]) under.push(fr.px + fr.rx * l - fr.ux * d, fr.py + fr.ry * l - fr.uy * d, fr.pz + fr.rz * l - fr.uz * d);
      if (!prevGap) { const a = base - 4; for (let c = 0; c < 3; c++) uidx.push(a + c, a + c + 1, base + c, a + c + 1, base + c + 1, base + c); }
      prevGap = false;
    }
    const ug = new THREE.BufferGeometry();
    ug.setAttribute('position', new THREE.Float32BufferAttribute(under, 3));
    ug.setIndex(uidx); ug.computeVertexNormals();
    const um = new THREE.Mesh(ug, new THREE.MeshStandardMaterial({ color: '#2b3a5c', roughness: 0.9, metalness: 0.1, side: THREE.DoubleSide, emissive: '#0d3b4a', emissiveIntensity: 0.6 }));
    this.group.add(um);
  }

  // ---------------- boyas luminosas en los bordes ----------------
  buildBuoys() {
    const t = this.t, fr = {};
    const geo = new THREE.OctahedronGeometry(0.45, 0); geo.scale(1, 1.8, 1);
    const post = new THREE.CylinderGeometry(0.08, 0.12, 1.4, 5); post.translate(0, -0.7, 0);
    const list = [];
    for (let s = 0; s < t.L; s += 16) {
      if (t.F[s] & 1) continue;
      frameAt(t, s, fr);
      for (const sg of [-1, 1]) list.push([fr.px + fr.rx * sg * (fr.w / 2 + 0.6) + fr.ux * 1.6, fr.py + fr.ry * sg * (fr.w / 2 + 0.6) + fr.uy * 1.6, fr.pz + fr.rz * sg * (fr.w / 2 + 0.6) + fr.uz * 1.6]);
    }
    const orb = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#9ffcf4' }), list.length);
    const pst = new THREE.InstancedMesh(post, new THREE.MeshStandardMaterial({ color: '#3b4a6e', roughness: 0.6 }), list.length);
    const m = new THREE.Matrix4();
    list.forEach((p, i) => { m.makeTranslation(p[0], p[1], p[2]); orb.setMatrixAt(i, m); pst.setMatrixAt(i, m); });
    this.orbs = orb;
    this.group.add(orb, pst);
  }

  // ---------------- arcos de control (y el de salida) ----------------
  buildGates() {
    const t = this.t, fr = {};
    this.gates = [];
    t.checkpoints.forEach((s, i) => {
      frameAt(t, s, fr);
      const start = i === 0;
      const w = fr.w / 2 + 1.5, h = start ? 14 : 10;
      const g = new THREE.Group();
      const stone = new THREE.MeshStandardMaterial({ color: start ? '#e8e2cf' : '#b9b3c7', roughness: 0.75, flatShading: true });
      const gold = new THREE.MeshStandardMaterial({ color: '#d8b46a', roughness: 0.35, metalness: 0.6, flatShading: true });
      for (const sg of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.0, h, 6), stone);
        pil.position.set(0, h / 2 - 1, sg * w);
        g.add(pil);
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), new THREE.MeshBasicMaterial({ color: start ? '#ffd36b' : '#9ffcf4' }));
        cap.position.set(0, h + 0.4, sg * w);
        g.add(cap);
      }
      const arch = new THREE.Mesh(new THREE.TorusGeometry(w, 0.45, 6, 32, Math.PI), gold);
      arch.rotation.y = Math.PI / 2; arch.position.y = h - 1.5; arch.scale.set(1, 0.35, 1);
      g.add(arch);
      if (start) {
        // banda de salida con el "tablero" de éter
        const c = document.createElement('canvas'); c.width = 256; c.height = 32;
        const x = c.getContext('2d');
        for (let k = 0; k < 16; k++) for (let r = 0; r < 2; r++) { x.fillStyle = (k + r) % 2 ? '#1b2244' : '#e8f6ff'; x.fillRect(k * 16, r * 16, 16, 16); }
        const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
        const band = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, 2.2), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
        band.rotation.y = Math.PI / 2; band.position.y = h - 2.8;
        g.add(band);
      }
      // orientar: X local = tangente, Z local = derecha, Y = arriba
      const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(fr.tx, fr.ty, fr.tz), new THREE.Vector3(fr.ux, fr.uy, fr.uz), new THREE.Vector3(fr.rx, fr.ry, fr.rz));
      g.quaternion.setFromRotationMatrix(M);
      g.position.set(fr.px, fr.py, fr.pz);
      this.group.add(g);
      this.gates.push(g);
    });
  }

  // ---------------- placas de turbo ----------------
  buildPads() {
    const t = this.t, fr = {};
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(0,0,0,0)'; x.clearRect(0, 0, 64, 128);
    x.strokeStyle = '#fff'; x.lineWidth = 9; x.lineCap = 'round';
    for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(8, 100 - k * 38); x.lineTo(32, 76 - k * 38); x.lineTo(56, 100 - k * 38); x.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    this.padMat = new THREE.MeshBasicMaterial({ map: tex, color: '#ffb347', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const p of t.pads) {
      frameAt(t, p.s + p.len / 2, fr);
      // placa en el plano XZ con las flechas hacia +X; luego se orienta con (T, U, R)
      const pg = new THREE.PlaneGeometry(5.5, p.len);
      pg.rotateZ(-Math.PI / 2); pg.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(pg, this.padMat);
      const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(fr.tx, fr.ty, fr.tz), new THREE.Vector3(fr.ux, fr.uy, fr.uz), new THREE.Vector3(fr.rx, fr.ry, fr.rz));
      m.quaternion.setFromRotationMatrix(M);
      m.position.set(fr.px + fr.rx * p.l + fr.ux * 0.06, fr.py + fr.ry * p.l + fr.uy * 0.06, fr.pz + fr.rz * p.l + fr.uz * 0.06);
      m.renderOrder = 2;
      this.group.add(m);
    }
  }

  // ---------------- saltos: rampa y cascada de éter en el hueco ----------------
  buildJumps() {
    const t = this.t, fr = {};
    this.falls = [];
    const fallMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        void main(){ float v = vUv.y; float s = h(vec2(floor(vUv.x * 40.0), 0.0));
          float st = fract(v * 3.0 + uTime * (0.8 + s) + s * 7.0);
          float a = smoothstep(0.0, 0.25, v) * (1.0 - v) * (0.35 + 0.65 * smoothstep(0.6, 1.0, st)) * (0.6 + 0.4 * s);
          gl_FragColor = vec4(vec3(0.45, 1.0, 0.95) * a * 1.6, a); }`,
    });
    this.fallMat = fallMat;
    const rampMat = new THREE.MeshStandardMaterial({ color: '#e8e2cf', emissive: '#6ff0e6', emissiveIntensity: 0.35, roughness: 0.4, flatShading: true });
    for (const j of [...t.jumps, ...(t.kickers || [])]) {
      // rampa: cuña sobre la cinta
      frameAt(t, j.s + j.ramp / 2, fr);
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(j.ramp, 0.5, fr.w * 0.92), rampMat);
      const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(fr.tx, fr.ty, fr.tz), new THREE.Vector3(fr.ux, fr.uy, fr.uz), new THREE.Vector3(fr.rx, fr.ry, fr.rz));
      ramp.quaternion.setFromRotationMatrix(M);
      ramp.rotateZ(0.05);
      ramp.position.set(fr.px + fr.ux * 0.1, fr.py + fr.uy * 0.1, fr.pz + fr.uz * 0.1);
      this.group.add(ramp);
      // cascadas a ambos lados del hueco (las lomas no tienen hueco)
      for (const end of j.kicker ? [] : [j.s + j.ramp, j.s + j.ramp + j.gap]) {
        frameAt(t, end, fr);
        const fall = new THREE.Mesh(new THREE.PlaneGeometry(fr.w, 80, 1, 1), fallMat);
        const rh = new THREE.Vector3(fr.rx, 0, fr.rz).normalize();
        const M2 = new THREE.Matrix4().makeBasis(rh, new THREE.Vector3(0, 1, 0), new THREE.Vector3().crossVectors(rh, new THREE.Vector3(0, 1, 0)));
        fall.quaternion.setFromRotationMatrix(M2);
        fall.position.set(fr.px, fr.py - 40, fr.pz);
        this.group.add(fall);
      }
      // señal de salto: dos postes con banderolas
      frameAt(t, j.s - 10, fr);
      for (const sg of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3, 4), new THREE.MeshBasicMaterial({ color: '#ffd36b' }));
        p.position.set(fr.px + fr.rx * sg * (fr.w / 2 + 1) + fr.ux * 1.5, fr.py + fr.ry * sg * (fr.w / 2 + 1) + fr.uy * 1.5, fr.pz + fr.rz * sg * (fr.w / 2 + 1) + fr.uz * 1.5);
        this.group.add(p);
      }
    }
  }

  // ---------------- cajas de objetos y objetos lanzados ----------------
  buildBoxes() {
    const t = this.t, fr = {};
    const boxes = t.boxes || [];
    const geo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffe7a0', emissive: '#ffb347', emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.2, transparent: true, opacity: 0.85 });
    this.boxMesh = new THREE.InstancedMesh(geo, mat, Math.max(1, boxes.length));
    this.boxMesh.frustumCulled = false;
    this.boxPos = boxes.map((bx) => { frameAt(t, bx.s, fr); return new THREE.Vector3(fr.px + fr.rx * bx.l + fr.ux * 1.4, fr.py + fr.ry * bx.l + fr.uy * 1.4, fr.pz + fr.rz * bx.l + fr.uz * 1.4); });
    this.boxScale = boxes.map(() => 1);
    this.group.add(this.boxMesh);
    // signo de interrogación de éter dentro de cada caja (halo)
    this.boxHalo = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: '#6ff0e6', toneMapped: false }), Math.max(1, boxes.length));
    this.boxHalo.frustumCulled = false; this.group.add(this.boxHalo);
    this.itemMeshes = new Map();
  }
  updateItems(dt, taken, projs) {
    if (!this.boxMesh) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), e = new THREE.Euler();
    this.boxPos.forEach((p, i) => {
      const want = taken?.has(i) ? 0.01 : 1;
      this.boxScale[i] += (want - this.boxScale[i]) * Math.min(1, dt * (want > 0.5 ? 3 : 12));
      e.set(this.time * 0.9 + i, this.time * 1.3 + i * 0.7, 0); q.setFromEuler(e);
      const s = this.boxScale[i] * (1 + Math.sin(this.time * 4 + i) * 0.05);
      m.compose(p, q, sc.set(s, s, s)); this.boxMesh.setMatrixAt(i, m);
      e.set(0, -this.time * 2, 0); q.setFromEuler(e); m.compose(p, q, sc.set(s, s * 1.4, s)); this.boxHalo.setMatrixAt(i, m);
    });
    this.boxMesh.instanceMatrix.needsUpdate = true; this.boxHalo.instanceMatrix.needsUpdate = true;
    // objetos en la pista
    const seen = new Set(), fr = {};
    for (const [id, it, s, l] of projs || []) {
      seen.add(id);
      let o = this.itemMeshes.get(id);
      if (!o) {
        const key = ITEMS[it]?.key, col = ITEMS[it]?.color || '#fff';
        const geo = key === 'mina' ? new THREE.IcosahedronGeometry(0.7, 0) : new THREE.ConeGeometry(0.35, 1.6, 6).rotateX(Math.PI / 2);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
        o = { mesh, s, l, key }; this.itemMeshes.set(id, o); this.group.add(mesh);
      }
      o.s += (s - o.s) * Math.min(1, dt * 12); o.l += (l - o.l) * Math.min(1, dt * 12);
      frameAt(this.t, o.s, fr);
      o.mesh.position.set(fr.px + fr.rx * o.l + fr.ux * 1.0, fr.py + fr.ry * o.l + fr.uy * 1.0, fr.pz + fr.rz * o.l + fr.uz * 1.0);
      if (o.key === 'mina') { o.mesh.rotation.y += dt * 2; o.mesh.scale.setScalar(1 + Math.sin(this.time * 8) * 0.12); }
      else o.mesh.lookAt(o.mesh.position.x + fr.tx, o.mesh.position.y + fr.ty, o.mesh.position.z + fr.tz);
    }
    for (const [id, o] of this.itemMeshes) if (!seen.has(id)) { this.group.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh.material.dispose(); this.itemMeshes.delete(id); }
  }

  // ---------------- cristales de turbo ----------------
  buildCrystals() {
    const t = this.t, fr = {};
    const geo = new THREE.OctahedronGeometry(0.7, 0); geo.scale(1, 1.6, 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#bffaf5', emissive: '#3fd8cf', emissiveIntensity: 1.6, roughness: 0.2, flatShading: true });
    this.crystals = new THREE.InstancedMesh(geo, mat, t.crystals.length);
    this.crystals.frustumCulled = false;
    this.crystalPos = t.crystals.map((c) => { frameAt(t, c.s, fr); return new THREE.Vector3(fr.px + fr.rx * c.l + fr.ux * 1.6, fr.py + fr.ry * c.l + fr.uy * 1.6, fr.pz + fr.rz * c.l + fr.uz * 1.6); });
    this.crystalHidden = new Float32Array(t.crystals.length); // segundos hasta reaparecer
    this.group.add(this.crystals);
  }

  // ---------------- islas flotantes ----------------
  buildIslands() {
    const t = this.t;
    const variants = [0, 1, 2].map((v) => islandGeo(v));
    const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
    const byV = [[], [], []];
    t.islands.forEach((is, i) => byV[is.seed % 3].push(is));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const treeSpots = [];
    byV.forEach((list, v) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(variants[v], rockMat, list.length);
      list.forEach((is, k) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (is.seed % 628) / 100);
        sc.set(is.r, is.r * (0.9 + (is.seed % 7) / 20), is.r);
        p.set(is.x, is.y, is.z);
        im.setMatrixAt(k, m.compose(p, q, sc));
        const n = Math.min(14, Math.floor(is.r * 0.8));
        for (let a = 0; a < n; a++) {
          const ang = a * 2.39 + is.seed, rr = Math.sqrt((a + 0.5) / n) * is.r * 0.75;
          treeSpots.push([is.x + Math.cos(ang) * rr, is.y + 0.15 * is.r, is.z + Math.sin(ang) * rr, (is.seed + a) % 4, 1.4 + ((is.seed + a * 7) % 10) / 6]);
        }
      });
      im.receiveShadow = true;
      this.group.add(im);
    });
    // árboles (los mismos del mundo de Imperios)
    const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
    for (let kind = 0; kind < 4; kind++) {
      const spots = treeSpots.filter((s) => s[3] === kind);
      if (!spots.length) continue;
      const im = new THREE.InstancedMesh(treeGeo(kind === 3 ? 3 : kind), treeMat, spots.length);
      spots.forEach((s, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i); sc.setScalar(s[4] * 1.6); p.set(s[0], s[1], s[2]); im.setMatrixAt(i, m.compose(p, q, sc)); });
      this.group.add(im);
    }
  }

  // ---------------- el Gran Faro en el centro del circuito ----------------
  buildLandmarks() {
    const t = this.t;
    const y = t.minY - 30;
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: '#b5aebe', roughness: 0.8, flatShading: true });
    const isl = new THREE.Mesh(islandGeo(1), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }));
    isl.scale.set(60, 50, 60);
    g.add(isl);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(6, 11, 90, 8), stone);
    tower.position.y = 52;
    g.add(tower);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(10, 1.2, 6, 24), new THREE.MeshStandardMaterial({ color: '#d8b46a', metalness: 0.6, roughness: 0.3 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 98;
    g.add(ring);
    this.lamp = new THREE.Mesh(new THREE.OctahedronGeometry(7, 0), new THREE.MeshBasicMaterial({ color: '#fff3c4' }));
    this.lamp.position.y = 108;
    g.add(this.lamp);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 9, 600, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.position.y = 400;
    g.add(beam);
    g.position.set(0, y, 0);
    this.group.add(g);
    // faros menores en la lejanía
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + 0.4, r = 900 + (k % 2) * 250;
      const f = new THREE.Mesh(new THREE.CylinderGeometry(4, 8, 70, 6), stone);
      f.position.set(Math.cos(a) * r, y + 10 + k * 6, Math.sin(a) * r);
      const l = new THREE.Mesh(new THREE.OctahedronGeometry(4, 0), new THREE.MeshBasicMaterial({ color: k % 2 ? '#9ffcf4' : '#ffd36b' }));
      l.position.y = 40;
      f.add(l);
      const base = new THREE.Mesh(islandGeo(k % 3), isl.material);
      base.scale.set(30, 26, 30); base.position.y = -35;
      f.add(base);
      this.group.add(f);
    }
  }

  // ---------------- animación ----------------
  update(dt, myS) {
    this.time += dt;
    this.ribbonMat.uniforms.uTime.value = this.time;
    this.theme?.update(this.time);
    if (this.fallMat) this.fallMat.uniforms.uTime.value = this.time;
    if (this.padMat) this.padMat.opacity = 0.65 + Math.sin(this.time * 10) * 0.3;
    if (this.lamp) this.lamp.rotation.y += dt * 0.6;
    // cristales: girando, y ocultos un rato tras recogerlos
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < this.crystalPos.length; i++) {
      if (this.crystalHidden[i] > 0) this.crystalHidden[i] -= dt;
      const k = this.crystalHidden[i] > 0 ? 0.0001 : 1 + Math.sin(this.time * 4 + i) * 0.08;
      q.setFromAxisAngle(up, this.time * 2 + i);
      sc.setScalar(k);
      const p = this.crystalPos[i];
      m.compose(new THREE.Vector3(p.x, p.y + Math.sin(this.time * 2 + i) * 0.25, p.z), q, sc);
      this.crystals.setMatrixAt(i, m);
    }
    this.crystals.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose?.(); });
  }
}

// isla flotante de radio 1: copa de hierba arriba, roca en punta abajo
function islandGeo(v) {
  const parts = [];
  const col = (g, c) => {
    const n = g.attributes.position.count, cc = new THREE.Color(c), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const j = 1 + (Math.sin(i * 12.9898 + v) * 43758.5453 % 1) * 0.08; a[i * 3] = cc.r * j; a[i * 3 + 1] = cc.g * j; a[i * 3 + 2] = cc.b * j; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g;
  };
  const top = new THREE.CylinderGeometry(1, 0.92, 0.22, 9 + v * 2, 1).toNonIndexed();
  top.translate(0, 0.05, 0);
  parts.push(col(top, v === 2 ? '#7fae4f' : v === 1 ? '#6aa84f' : '#5f9f4e'));
  const rock = new THREE.ConeGeometry(0.95, 1.6 + v * 0.3, 8 + v, 3).toNonIndexed();
  rock.rotateX(Math.PI);
  rock.translate(0, -0.85 - v * 0.15, 0);
  const p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = 1 + Math.sin(i * 1.7 + v * 3) * 0.12;
    if (y < -0.1) { p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  }
  rock.computeVertexNormals();
  parts.push(col(rock, v === 1 ? '#6b5a4e' : '#5d5466'));
  const crys = new THREE.OctahedronGeometry(0.12, 0);
  crys.scale(1, 2.4, 1); crys.translate(0.35, -1.0, 0.2);
  parts.push(col(crys, '#6ff0e6'));
  const g = mergeGeometries(parts, false);
  g.computeVertexNormals();
  return g;
}
