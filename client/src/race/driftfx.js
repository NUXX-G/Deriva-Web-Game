// =====================================================================
//  LA CORRIENTE - Efectos de derrape
//  Surcos de éter: al derrapar, el casco deja en la cinta dos estelas
//  luminosas que tardan unos segundos en apagarse (como las marcas de
//  neumático de los juegos de drift, pero de luz). El color es el del
//  nivel de carga del derrape.
// =====================================================================
import * as THREE from 'three';

// nivel 0 en turquesa suave (antes blanco puro: los surcos parecían pintura de carril)
export const TIER_COLORS = ['#7fe9df', '#6ff0e6', '#ffb347', '#c07bff'];
const LIFE = 4.5;

export class SkidMarks {
  constructor(parent, maxSegs = 900) {
    this.max = maxSegs;
    this.n = 0; this.head = 0;
    // cada segmento es un quad (4 vértices) entre dos puntos sucesivos de un surco
    this.pos = new Float32Array(maxSegs * 4 * 3);
    this.col = new Float32Array(maxSegs * 4 * 3);
    this.born = new Float32Array(maxSegs * 4).fill(-99);
    const idx = new Uint32Array(maxSegs * 6);
    for (let i = 0; i < maxSegs; i++) { const v = i * 4, o = i * 6; idx[o] = v; idx[o + 1] = v + 1; idx[o + 2] = v + 2; idx[o + 3] = v + 1; idx[o + 4] = v + 3; idx[o + 5] = v + 2; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('born', new THREE.BufferAttribute(this.born, 1).setUsage(THREE.DynamicDrawUsage));
    // borde del surco (-1 izquierda, +1 derecha) para difuminar los lados
    const edge = new Float32Array(maxSegs * 4); for (let i = 0; i < maxSegs * 4; i++) edge[i] = (i % 2) ? 1 : -1;
    g.setAttribute('e', new THREE.BufferAttribute(edge, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo = g;
    this.uTime = { value: 0 };
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uTime: this.uTime, uLife: { value: LIFE } },
      vertexShader: `attribute float born; attribute float e; varying vec3 vC; varying float vA; varying float vE;
        uniform float uTime; uniform float uLife;
        void main(){ vC = color; vE = e; float age = uTime - born; vA = clamp(1.0 - age / uLife, 0.0, 1.0); vA = vA * vA;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vC; varying float vA; varying float vE; void main(){ if (vA <= 0.0) discard; float s = 1.0 - smoothstep(0.15, 1.0, abs(vE)); float a = vA * s; gl_FragColor = vec4(vC * a * 0.38, a); }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    parent.add(this.mesh);
    this.last = new Map(); // surco abierto por clave → {a, b} (dos esquinas anteriores)
    this.c = new THREE.Color();
  }

  // añade un tramo al surco `key` hasta el punto p (centro) con anchura w a lo largo de `right`
  add(key, p, right, w, color, time) {
    const prev = this.last.get(key);
    const a = p.clone().addScaledVector(right, -w), b = p.clone().addScaledVector(right, w);
    if (prev && prev.p.distanceToSquared(p) < 0.3) return; // demasiado cerca: espera
    if (prev && prev.p.distanceToSquared(p) < 196) {
      const i = this.head;
      this.head = (this.head + 1) % this.max;
      this.n = Math.min(this.max, this.n + 1);
      const v = i * 4;
      const set = (k, q) => { this.pos[(v + k) * 3] = q.x; this.pos[(v + k) * 3 + 1] = q.y; this.pos[(v + k) * 3 + 2] = q.z; };
      set(0, prev.a); set(1, prev.b); set(2, a); set(3, b);
      this.c.set(color);
      for (let k = 0; k < 4; k++) { this.col[(v + k) * 3] = this.c.r; this.col[(v + k) * 3 + 1] = this.c.g; this.col[(v + k) * 3 + 2] = this.c.b; this.born[v + k] = k < 2 ? prev.t : time; }
      this.dirty = true;
    }
    this.last.set(key, { p: p.clone(), a, b, t: time });
  }
  cut(key) { this.last.delete(key); }

  update(time) {
    this.uTime.value = time;
    if (this.dirty) {
      this.dirty = false;
      for (const k of ['position', 'color', 'born']) this.geo.attributes[k].needsUpdate = true;
    }
  }
}
