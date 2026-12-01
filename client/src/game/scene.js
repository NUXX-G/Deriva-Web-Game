// =====================================================================
//  Escena: renderer, cielo, mar de nubes, luces y postprocesado
// =====================================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Etalonaje final (en espacio de pantalla, tras el tone mapping): contraste, saturación, viraje
// sombras-frías / luces-cálidas (el "atardecer de éter" de DERIVA), viñeta y un grano muy leve.
// Cada juego ajusta los valores con stage.setGrade().
const GRADE = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 },
    uContrast: { value: 1.12 }, uSat: { value: 1.15 }, uVig: { value: 0.32 }, uGrain: { value: 0.025 },
    uShadow: { value: new THREE.Color('#2a2a6a') }, uHigh: { value: new THREE.Color('#ffd9a0') }, uSplit: { value: 0.12 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uContrast, uSat, uVig, uGrain, uSplit; uniform vec3 uShadow, uHigh; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 t = texture2D(tDiffuse, vUv); vec3 c = t.rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = (c - 0.5) * uContrast + 0.5;
      // viraje: las sombras tiran a índigo y las luces a latón
      c += (uShadow - 0.5) * uSplit * (1.0 - smoothstep(0.0, 0.55, l)) + (uHigh - 0.5) * uSplit * smoothstep(0.45, 1.0, l);
      vec2 q = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.25, 0.85, dot(q, q) * 2.2);
      c += (h(vUv * 917.0 + uTime) - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), t.a);
    }`,
};

export const settings = {
  quality: +(localStorage.getItem('deriva.quality') ?? (navigator.hardwareConcurrency >= 8 ? 2 : 1)), // 0 baja, 1 media, 2 alta
  volume: +(localStorage.getItem('deriva.volume') ?? 0.6),
  edgeScroll: localStorage.getItem('deriva.edge') !== '0',
  guide: localStorage.getItem('deriva.guide') !== '0',
  save() {
    localStorage.setItem('deriva.quality', this.quality);
    localStorage.setItem('deriva.volume', this.volume);
    localStorage.setItem('deriva.edge', this.edgeScroll ? '1' : '0');
    localStorage.setItem('deriva.guide', this.guide ? '1' : '0');
  },
};

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const q = settings.quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q >= 1, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q >= 2 ? 2 : q === 1 ? 1.5 : 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = q >= 1;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#9fb4e6', 120, 420);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 1200);

    // ---- luces ----
    this.hemi = new THREE.HemisphereLight('#d7e4ff', '#5b4a6e', 1.25);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff0d6', 2.6);
    this.sun.castShadow = q >= 1;
    const sm = q >= 2 ? 2048 : 1024;
    this.sun.shadow.mapSize.set(sm, sm);
    const sc = this.sun.shadow.camera;
    sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 260;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;
    this.sunOffset = new THREE.Vector3(-55, 95, 40);
    this.scene.add(this.sun, this.sun.target);
    this.rim = new THREE.DirectionalLight('#9fd8ff', 0.7);
    this.rim.position.set(60, 30, -80);
    this.scene.add(this.rim);

    // ---- cielo ----
    const skyGeo = new THREE.SphereGeometry(900, 32, 16);
    this.sky = new THREE.Mesh(skyGeo, new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#3a4d9a') }, mid: { value: new THREE.Color('#9fb4e6') }, low: { value: new THREE.Color('#f3c9a8') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP;
        void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, low, pow(min(1.0, -h * 3.0), 0.8));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    // ---- mar de nubes ----
    this.time = { value: 0 };
    const cg = new THREE.PlaneGeometry(2400, 2400, 1, 1);
    cg.rotateX(-Math.PI / 2);
    this.clouds = new THREE.Mesh(cg, new THREE.ShaderMaterial({
      transparent: false, fog: false,
      uniforms: { uTime: this.time, uCol: { value: new THREE.Color('#f5ecf2') }, uShade: { value: new THREE.Color('#8f9fd6') }, uFar: { value: new THREE.Color('#9fb4e6') }, uCam: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; uniform vec3 uCol; uniform vec3 uShade; uniform vec3 uFar; uniform vec3 uCam; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
        void main(){
          vec2 p = vW.xz * 0.012 + vec2(uTime * 0.012, uTime * 0.004);
          float c = fbm(p); float c2 = fbm(p * 2.3 + c + uTime * 0.01);
          float v = smoothstep(0.3, 0.75, c * 0.6 + c2 * 0.5);
          vec3 col = mix(uShade, uCol, v);
          float d = length(vW.xz - uCam.xz);
          col = mix(col, uFar, smoothstep(150.0, 900.0, d));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.clouds.position.y = -55;
    this.scene.add(this.clouds);

    // nubes flotantes (bocetos)
    this.puffs = new THREE.Group();
    const pm = new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1, transparent: true, opacity: 0.85 });
    for (let i = 0; i < (q >= 1 ? 26 : 12); i++) {
      const g = new THREE.Group();
      const n = 3 + ((Math.random() * 4) | 0);
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + Math.random() * 4, 0), pm);
        m.position.set(k * 4 - n * 2 + Math.random() * 2, Math.random() * 2, Math.random() * 4);
        m.scale.y = 0.6;
        g.add(m);
      }
      g.userData.speed = 0.6 + Math.random() * 1.2;
      this.puffs.add(g);
    }
    this.scene.add(this.puffs);

    // ---- postprocesado ----
    this.composer = null;
    if (q >= 1) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0.82);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.grade = new ShaderPass(GRADE);
      this.composer.addPass(this.grade);
    }
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  // etalonaje por juego/escena; sin argumentos vuelve al de por defecto
  setGrade(o = {}) {
    if (!this.grade) return;
    const u = this.grade.uniforms, d = { contrast: 1.12, sat: 1.15, vig: 0.32, grain: 0.025, split: 0.12, shadow: '#2a2a6a', high: '#ffd9a0' }, v = { ...d, ...o };
    u.uContrast.value = v.contrast; u.uSat.value = v.sat; u.uVig.value = v.vig; u.uGrain.value = v.grain; u.uSplit.value = v.split;
    u.uShadow.value.set(v.shadow); u.uHigh.value.set(v.high);
  }

  // aspecto de partida (más contraste) o de menú (más luminoso)
  setLook(game) {
    const u = this.clouds.material.uniforms;
    if (game) {
      u.uCol.value.set('#b9c4e6'); u.uShade.value.set('#4f5d96'); u.uFar.value.set('#7d8fc9');
      this.scene.fog.color.set('#7d8fc9');
      this.sky.material.uniforms.mid.value.set('#7d8fc9');
      this.puffs.visible = false;
      if (this.bloom) { this.bloom.strength = 0.42; this.bloom.threshold = 0.88; }
      this.hemi.intensity = 1.35; this.sun.intensity = 2.8;
    } else {
      u.uCol.value.set('#f5ecf2'); u.uShade.value.set('#8f9fd6'); u.uFar.value.set('#9fb4e6');
      this.scene.fog.color.set('#9fb4e6');
      this.sky.material.uniforms.mid.value.set('#9fb4e6');
      this.puffs.visible = true;
      if (this.bloom) { this.bloom.strength = 0.55; this.bloom.threshold = 0.82; }
      this.hemi.intensity = 1.25; this.sun.intensity = 2.6;
    }
  }

  layoutPuffs(cx, cz, R) {
    this.puffs.children.forEach((g, i) => {
      const a = (i / this.puffs.children.length) * Math.PI * 2 + Math.random();
      const r = R * (0.3 + Math.random() * 1.1);
      g.position.set(cx + Math.cos(a) * r, -18 - Math.random() * 26, cz + Math.sin(a) * r);
      g.userData.cx = cx; g.userData.R = R * 1.5;
    });
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setSize(w, h);
      this.bloom?.setSize(w / 2, h / 2);
    }
  }

  followSun(target) {
    this.sun.position.copy(target).add(this.sunOffset);
    this.sun.target.position.copy(target);
  }

  render(dt) {
    this.time.value += dt;
    if (this.grade) this.grade.uniforms.uTime.value = this.time.value % 100;
    this.clouds.material.uniforms.uCam.value.copy(this.camera.position);
    this.clouds.position.x = this.camera.position.x;
    this.clouds.position.z = this.camera.position.z;
    for (const g of this.puffs.children) {
      g.position.x += g.userData.speed * dt;
      if (g.userData.R && g.position.x > g.userData.cx + g.userData.R) g.position.x -= g.userData.R * 2;
    }
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
