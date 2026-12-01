// =====================================================================
//  EXPEDICIÓN - Cliente
//  Vista isométrica que sigue a tu héroe. WASD para moverte, ratón para
//  apuntar. Tu movimiento se predice aquí; enemigos, proyectiles y daño
//  vienen del servidor (interpolados ~100 ms).
// =====================================================================
import * as THREE from 'three';
import { HEROES, ENEMIES, BOON_BY, heroStats, DASH } from '../../../shared/coop/defs.js';
import { generateIsland, newHero, stepHero } from '../../../shared/coop/island.js';
import { GAMES } from '../../../shared/games.js';
import { PLAYER_COLORS } from '../../../shared/defs.js';
import { makeFighter, animateFighter, propMaterial } from '../duel/models.js';
import { DuelFx } from '../duel/fx.js';
import { heroWeapon, enemyGeometry, obstacleGeometry } from './models.js';
import { settings } from '../game/scene.js';
import { sfx, sfxAt } from '../game/audio.js';
import './coop.css';
import { GameLock, isTouchDevice, pauseMenu } from '../game/lock.js';
import { AUTO, choiceInfo } from '../../../shared/coop/arsenal.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const INTERP = 0.1, SEND_HZ = 20;
const EKEYS = Object.keys(ENEMIES);
const PROJ_COL = { arrow: '#e6fffb', feather: '#ffd36b', spore: '#c07bff', shot: '#ffb347', wisp: '#6ff0e6', orb: '#ff5e8a', gale: '#bfefff' };
const now = () => performance.now() / 1000;
const _v = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const fmtT = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// Suelo pintado: manchas en espacio de mundo que mezclan hierba, hierba seca y tierra, solo en las
// caras horizontales (el acantilado conserva su roca). Rompe el verde plano y da escala al terreno.
function paintedGround(B) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
  const a = new THREE.Color(B.ground), b = new THREE.Color(B.ground2);
  const dry = a.clone().lerp(new THREE.Color(B.key === 'abismo' ? '#6a5a9a' : '#d6b86a'), 0.45);
  const dirt = new THREE.Color(B.rock).lerp(new THREE.Color('#5a4030'), 0.5);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uA: { value: a }, uB: { value: b }, uDry: { value: dry }, uDirt: { value: dirt } });
    sh.vertexShader = `varying vec3 vWp; varying float vUp;
` + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vUp = normalize(mat3(modelMatrix) * objectNormal).y;`);
    sh.fragmentShader = `uniform vec3 uA, uB, uDry, uDirt; varying vec3 vWp; varying float vUp;
      float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
      float gf(vec2 p){ return gn(p) * 0.55 + gn(p * 2.1 + 3.7) * 0.3 + gn(p * 4.3 + 7.1) * 0.15; }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (vUp > 0.8) {
          vec2 p = vWp.xz;
          float n1 = gf(p * 0.06), n2 = gf(p * 0.19 + 11.0), n3 = gf(p * 0.7 + 5.0);
          vec3 g = mix(uA, uB, smoothstep(0.32, 0.72, n1));
          g = mix(g, uDry, smoothstep(0.6, 0.8, n2) * 0.8);
          g = mix(g, uDirt, smoothstep(0.74, 0.86, n2 * 0.6 + n1 * 0.5) * 0.85);
          g *= 0.9 + n3 * 0.2;
          float shade = clamp(dot(vColor.rgb, vec3(0.333)) / max(0.05, dot(uA, vec3(0.333))), 0.6, 1.1);
          diffuseColor.rgb = g * shade;
        }`);
  };
  return m;
}

export class CoopClient {
  constructor({ stage, net, init, ui, toast }) {
    this.stage = stage; this.net = net; this.init = init; this.ui = ui; this._toast = toast;
    this.root = new THREE.Group(); stage.scene.add(this.root);
    const sky = stage.sky.material.uniforms, cu = stage.clouds.material.uniforms;
    this.saved = {
      near: stage.scene.fog.near, far: stage.scene.fog.far, fogC: stage.scene.fog.color.clone(), camNear: stage.camera.near, camFar: stage.camera.far, fov: stage.camera.fov, cloudsY: stage.clouds.position.y,
      top: sky.top.value.clone(), mid: sky.mid.value.clone(), low: sky.low.value.clone(), sunCol: stage.sun.color.clone(), sunI: stage.sun.intensity, sunOff: stage.sunOffset.clone(),
      hemiC: stage.hemi.color.clone(), hemiG: stage.hemi.groundColor.clone(), hemiI: stage.hemi.intensity, cu: [cu.uCol.value.clone(), cu.uShade.value.clone(), cu.uFar.value.clone()],
      bloom: stage.bloom ? [stage.bloom.strength, stage.bloom.threshold, stage.bloom.radius] : null,
    };
    stage.setLook(false); stage.puffs.visible = false;
    stage.camera.near = 0.5; stage.camera.far = 900; stage.camera.fov = 42; stage.camera.updateProjectionMatrix();
    stage.clouds.position.y = -40;
    this.fx = new DuelFx(this.root);
    this.propMat = propMaterial({ rough: 0.75, metal: 0.1 });
    this.you = init.you;
    this.total = init.total;
    this.players = init.players.map((p) => {
      const color = PLAYER_COLORS[p.color]?.hex || '#fff';
      const fig = makeFighter(color, p.hk);
      fig.userData.gun.geometry = heroWeapon(p.hk); fig.userData.w = 'coop'; fig.userData.gun.scale.setScalar(1);
      fig.scale.setScalar(1.3); // un poco más grandes: desde arriba tienen que leerse bien
      this.root.add(fig);
      const tag = document.createElement('div'); tag.className = 'ctag'; tag.innerHTML = `<b style="color:${color}">${esc(p.name)}</b><i><u></u></i>`;
      return { ...p, me: p.id === init.you, color, fig, tag, snaps: [], hp: 1, maxHp: 1, shield: 0, fl: 0, rev: 0, kills: 0, boons: p.boons || {} };
    });
    this.bySlot = new Map(this.players.map((p) => [p.slot, p]));
    this.meP = this.players.find((p) => p.me);
    this.hk = this.meP?.hk || 'forja';
    this.H = HEROES[this.hk];
    this.h = newHero(this.meP?.x || 0, this.meP?.z || 0);
    this.prev = { x: this.h.x, z: this.h.z }; this.acc = 0;
    this.keys = new Set(); this.mouse = { l: false, r: false, x: innerWidth / 2, y: innerHeight / 2 }; this.aim = new THREE.Vector3();
    this.enemies = new Map(); this.projMesh = null; this.zones = []; this.tels = [];
    this.cd = { p: 0, s: 0, u: 0 }; this.dashes = 1; this.dashMax = 1;
    this.clockOff = null; this.camDist = 23; this.shake = 0; this.time = 0; this.phase = init.phase;
    this.lastSend = 0; this.lastAtk = { p: 0, s: 0, u: 0 };
    this.buildHud();
    this.bindInput();
    this.buildProjectiles();
    this.loadIsland(init.island, init.seed);
    if (init.guardian) this.bossName = init.guardian.name;
  }

  // ---------------- isla ----------------
  loadIsland(n, seed) {
    this.islandG?.parent?.remove(this.islandG);
    this.islandG?.traverse((o) => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); });
    for (const e of this.enemies.values()) this.root.remove(e.mesh);
    this.enemies.clear();
    for (const z of [...this.zones, ...this.tels]) this.root.remove(z.mesh);
    this.zones = []; this.tels = [];
    this.islandN = n;
    this.isl = generateIsland(seed, n, this.players.length, this.total);
    const B = this.isl.biome;
    this.applyLight(B);
    const g = new THREE.Group(); this.islandG = g; this.root.add(g);
    const N = this.isl.N, R = this.isl.radius;
    // suelo: disco con anillos (color con ruido), borde de acantilado y panza de roca
    const rings = 7, pos = [], col = [], idx = [];
    const c1 = new THREE.Color(B.ground), c2 = new THREE.Color(B.ground2), tmp = new THREE.Color();
    const hsh = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
    pos.push(0, 0, 0); col.push(c1.r, c1.g, c1.b);
    for (let r = 1; r <= rings; r++) for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, k = r / rings, rr = R[i] * k;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      pos.push(x, r === rings ? 0 : (hsh(x, z) - 0.5) * 0.15, z);
      tmp.copy(c1).lerp(c2, hsh(Math.floor(x / 4), Math.floor(z / 4)) * 0.8); if (r === rings) tmp.multiplyScalar(0.85);
      col.push(tmp.r, tmp.g, tmp.b);
    }
    for (let i = 0; i < N; i++) idx.push(0, 1 + ((i + 1) % N), 1 + i);
    for (let r = 1; r < rings; r++) for (let i = 0; i < N; i++) {
      const a = 1 + (r - 1) * N + i, b = 1 + (r - 1) * N + ((i + 1) % N), c = 1 + r * N + i, d = 1 + r * N + ((i + 1) % N);
      idx.push(a, b, d, a, d, c);
    }
    // acantilado
    const base = pos.length / 3, rock = new THREE.Color(B.rock);
    const drops = [0, -1.2, -3.5, -7];
    drops.forEach((dy, j) => { for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, rr = R[i] * (1 - j * 0.06) + (j ? (hsh(i, j) - 0.5) * 1.6 : 0); pos.push(Math.cos(a) * rr, dy, Math.sin(a) * rr); tmp.copy(j ? rock : c2).multiplyScalar(j ? 0.75 + hsh(i, j * 3) * 0.3 : 0.8); col.push(tmp.r, tmp.g, tmp.b); } });
    for (let j = 0; j < drops.length - 1; j++) for (let i = 0; i < N; i++) {
      const a = base + j * N + i, b = base + j * N + ((i + 1) % N), c = base + (j + 1) * N + i, d = base + (j + 1) * N + ((i + 1) % N);
      idx.push(a, d, b, a, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, paintedGround(B));
    ground.receiveShadow = true; g.add(ground);
    // detalles del suelo: matas, flores del color del bioma y piedrecitas
    {
      const RND = (() => { let q = (seed * 31 + 7) >>> 0 || 1; return () => ((q = (q * 1664525 + 1013904223) >>> 0) / 4294967296); })();
      const blocked = (x, z) => this.isl.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.3);
      const scatter = (geo, n, colorFn, sMin, sMax, yOff = 0) => {
        const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 }), n);
        const c = new THREE.Color(); let k = 0;
        for (let t = 0; t < n * 2 && k < n; t++) {
          const a = RND() * Math.PI * 2, d = Math.sqrt(RND()) * (this.isl.radiusAt(a) - 1.5);
          const x = Math.cos(a) * d, z = Math.sin(a) * d;
          if (blocked(x, z)) continue;
          const sc = sMin + RND() * (sMax - sMin);
          im.setMatrixAt(k, _m4.compose(_v.set(x, yOff, z), _q.setFromEuler(new THREE.Euler((RND() - 0.5) * 0.4, RND() * 6, (RND() - 0.5) * 0.4)), _s.set(sc, sc * (0.7 + RND() * 0.6), sc)));
          im.setColorAt(k, colorFn(c)); k++;
        }
        im.count = k; im.receiveShadow = true; g.add(im);
      };
      const area = Math.PI * this.isl.base * this.isl.base;
      const tuft = new THREE.ConeGeometry(0.06, 0.32, 3); tuft.translate(0, 0.16, 0);
      // normales hacia arriba: la mata se ilumina como el suelo y no sale como una espina oscura
      { const nn = tuft.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0); }
      const g1 = new THREE.Color(B.ground), g2 = new THREE.Color(B.ground2);
      scatter(tuft, Math.min(5000, Math.floor(area * 0.45)), (c) => c.copy(g1).lerp(g2, RND() * 0.6).multiplyScalar(1.1 + RND() * 0.3), 1.2, 2.4);
      const flower = new THREE.IcosahedronGeometry(0.09, 0); flower.translate(0, 0.28, 0);
      const fl = [B.accent, '#ffffff', '#ffd36b', '#ff9ac0'];
      if (B.key !== 'abismo' && B.key !== 'paramo') scatter(flower, Math.floor(area * 0.05), (c) => c.set(fl[Math.floor(RND() * fl.length)]), 0.8, 1.4);
      const pebble = new THREE.DodecahedronGeometry(0.18, 0);
      scatter(pebble, Math.floor(area * 0.02), (c) => c.set(B.rock).multiplyScalar(0.8 + RND() * 0.4), 0.6, 1.8, 0.05);
    }
    // panza de roca colgante
    const under = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + hsh(k, 1), rr = this.isl.base * (0.15 + hsh(k, 2) * 0.55), cr = this.isl.base * (0.22 + hsh(k, 3) * 0.25);
      const ch = cr * (1.4 + hsh(k, 4));
      const cone = new THREE.ConeGeometry(cr, ch, 7, 2); cone.rotateX(Math.PI); cone.translate(Math.cos(a) * rr, -6.5 - ch / 2, Math.sin(a) * rr);
      under.push(cone.toNonIndexed());
    }
    const core = new THREE.ConeGeometry(this.isl.base * 0.75, this.isl.base * 0.9, 9, 2); core.rotateX(Math.PI); core.translate(0, -7 - this.isl.base * 0.45, 0);
    under.push(core.toNonIndexed());
    for (const u of under) u.deleteAttribute('uv');
    const ug = new THREE.BufferGeometry().copy(under.length > 1 ? mergeAll(under) : under[0]); ug.computeVertexNormals();
    g.add(new THREE.Mesh(ug, new THREE.MeshStandardMaterial({ color: B.rock, flatShading: true, roughness: 1 })));
    // obstáculos (instanciados por tipo)
    const byKind = new Map();
    for (const o of this.isl.obstacles) { if (o.kind === 'faro') continue; const k = o.kind + (o.kind === 'tree' ? Math.round(o.v * 2) : ''); if (!byKind.has(k)) byKind.set(k, []); byKind.get(k).push(o); }
    for (const [, list] of byKind) {
      const o0 = list[0];
      const geo2 = obstacleGeometry(o0.kind, B, o0.kind === 'tree' ? 1 : 1, o0.v);
      const im = new THREE.InstancedMesh(geo2, this.propMat, list.length);
      list.forEach((o, i) => { const s = o.kind === 'tree' ? o.r / 0.9 : o.kind === 'rock' ? o.r : o.kind === 'ruin' ? o.r / 2 : 1; im.setMatrixAt(i, _m4.compose(_v.set(o.x, 0, o.z), _q.setFromAxisAngle(_s.set(0, 1, 0), o.rot), _s.set(s, s, s).clone())); });
      im.castShadow = true; im.receiveShadow = true;
      g.add(im);
    }
    // altares
    this.altarMeshes = this.isl.altars.map((a) => {
      const m = new THREE.Mesh(obstacleGeometry('altar', B), this.propMat); m.position.set(a.x, 0, a.z); m.castShadow = true; g.add(m);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), new THREE.MeshBasicMaterial({ color: '#d8b46a', toneMapped: false })); gem.position.set(a.x, 2.3, a.z); g.add(gem);
      return { a, gem };
    });
    // el Faro roto
    const f = this.isl.faro;
    const faro = new THREE.Mesh(obstacleGeometry('faro', B), this.propMat); faro.position.set(f.x, 0, f.z); faro.castShadow = true; g.add(faro);
    this.lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), new THREE.MeshBasicMaterial({ color: '#555566', toneMapped: false })); this.lantern.position.set(f.x, 9.2, f.z); g.add(this.lantern);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.2, 60, 12, 1, true), new THREE.MeshBasicMaterial({ color: B.accent, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    this.beam.position.set(f.x, 39, f.z); g.add(this.beam);
    this.faroOn = false;
    this.faroRing = ring(4.5, B.accent, 0.35); this.faroRing.position.set(f.x, 0.06, f.z); g.add(this.faroRing);
    // héroes en la llegada
    this.h = newHero(this.isl.start[0], this.isl.start[1]);
    this.applyStats();
    this.prev = { x: this.h.x, z: this.h.z };
    this.renderParty();
  }

  applyLight(B) {
    const st = this.stage, sky = st.sky.material.uniforms, cu = st.clouds.material.uniforms;
    sky.top.value.set(B.sky[0]); sky.mid.value.set(B.sky[1]); sky.low.value.set(B.sky[2]);
    st.scene.fog.color.set(B.fog); st.scene.fog.near = 70; st.scene.fog.far = 260;
    cu.uCol.value.set(B.key === 'abismo' ? '#6a5a9a' : '#ffffff'); cu.uShade.value.set(B.key === 'abismo' ? '#1a1430' : '#8f9fd6'); cu.uFar.value.set(B.fog);
    // luz con carácter: sol cálido y rasante (sombras largas que dibujan la forma) y un cielo de
    // relleno flojo y teñido del bioma, en vez de un blanco plano que lo lavaba todo
    st.sun.color.set(B.key === 'paramo' ? '#ffb070' : B.key === 'abismo' ? '#b8a0ff' : '#ffe6b8'); st.sun.intensity = B.key === 'abismo' ? 2.2 : 2.9;
    st.sunOffset.set(-55, 48, 34);
    st.hemi.color.set(B.key === 'abismo' ? '#8a7ad0' : B.sky[1]); st.hemi.groundColor.set(B.key === 'abismo' ? '#1a1430' : '#3a3050'); st.hemi.intensity = B.key === 'abismo' ? 0.9 : 0.85;
    st.setGrade(B.key === 'abismo' ? { contrast: 1.15, sat: 1.1, vig: 0.42, split: 0.16, shadow: '#1a0f40', high: '#a0fff4' } : { contrast: 1.1, sat: 1.02, vig: 0.38, split: 0.14 });
    if (B.key !== 'abismo') { cu.uCol.value.set('#e4e2ef'); cu.uShade.value.set('#6f7bb4'); }
    if (st.bloom) st.bloom.threshold = 0.93;
    if (st.bloom) { st.bloom.strength = B.key === 'abismo' ? 0.8 : 0.5; st.bloom.threshold = 0.85; }
  }

  applyStats() {
    this.st = heroStats(this.hk, this.meP?.boons || {});
    this.h.dashMax = this.st.dashes;
    this.h.dashes = Math.min(this.h.dashes || this.st.dashes, this.st.dashes);
  }

  // ---------------- proyectiles (una malla instanciada) ----------------
  buildProjectiles() {
    const geo = new THREE.SphereGeometry(0.22, 8, 6);
    this.projMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ toneMapped: false }), 600);
    this.projMesh.count = 0; this.projMesh.frustumCulled = false;
    this.projMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(600 * 3), 3);
    this.root.add(this.projMesh);
    this.projs = [];
  }

  // ---------------- HUD ----------------
  buildHud() {
    const el = document.createElement('div');
    el.className = 'coop-hud';
    const A = (k, key, name) => `<div class="ab" id="c-ab-${k}"><b>${key}</b><span>${esc(name)}</span><i></i></div>`;
    el.innerHTML = `
      <div class="ch-top"><div class="ch-isle" id="c-isle"></div><div class="ch-obj" id="c-obj"></div></div>
      <div class="ch-diff"><span id="c-time">0:00</span><b id="c-dn">Calma</b><i id="c-dbar"></i></div>
      <div class="ch-boss" id="c-boss"><span id="c-bname"></span><div><i id="c-bhp"></i></div></div>
      <div class="ch-party" id="c-party"></div>
      <div class="ch-bar">
        <div class="ch-hp"><div class="hpb"><i id="c-hpb"></i><u id="c-shb"></u></div><span id="c-hpn"></span></div>
        <div class="ch-xp"><b id="c-lvl">1</b><div><i id="c-xpb"></i></div><small id="c-xpn"></small></div>
        <div class="ch-abs"><div class="ch-ws" id="c-ws"></div>${A('d', 'Espacio', 'Esquiva')}</div>
        <div class="ch-boons" id="c-boons"></div>
      </div>
      <div class="ch-prompt" id="c-prompt"></div>
      <div class="ch-banner" id="c-banner"></div>
      <div class="ch-feed" id="c-feed"></div>
      <div class="ch-pick" id="c-pick"></div>
      <div class="ch-down" id="c-down"></div>
      <div class="ch-dmg" id="c-dmg"></div>
      <div class="ch-help" id="c-help"><b>WASD</b> moverse · <b>Espacio</b> esquivar · tus armas disparan solas · recoge el <b>éter</b> para subir de nivel · <b>1 2 3</b> elegir mejora · <b>E</b> altar / Faro · <b>rueda</b> zoom · <b>Esc</b> pausa</div>`;
    this.ui.appendChild(el);
    this.hud = el; this.$ = (id) => el.querySelector('#' + id);
    this.tags = document.createElement('div'); this.tags.className = 'ctags';
    for (const p of this.players) if (!p.me) this.tags.appendChild(p.tag);
    this.ui.appendChild(this.tags);
    setTimeout(() => this.$('c-help')?.classList.add('fade'), 16000);
  }

  renderParty() {
    this.$('c-party').innerHTML = this.players.map((p) => `<div class="pm ${p.me ? 'me' : ''}" data-s="${p.slot}"><b style="color:${p.color}">${esc(p.name)}</b><small>${HEROES[p.hk].name}</small><div class="pb"><i></i></div></div>`).join('');
    this.partyEls = new Map([...this.$('c-party').children].map((d) => [+d.dataset.s, d]));
    this.renderBoons();
  }
  renderBoons() {
    const b = this.meP?.boons || {};
    this.$('c-boons').innerHTML = Object.entries(b).map(([k, n]) => `<span class="bn r${BOON_BY[k]?.rare || 0}" title="${esc(BOON_BY[k]?.name)}: ${esc(BOON_BY[k]?.desc)}">${BOON_BY[k]?.icon || '?'}${n > 1 ? `<sub>${n}</sub>` : ''}</span>`).join('');
  }
  banner(t, sub = '', ms = 2600, cls = '') {
    const b = this.$('c-banner'); b.className = 'ch-banner ' + cls; b.innerHTML = `<h2>${esc(t)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}`;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    clearTimeout(this._bt); this._bt = setTimeout(() => (b.innerHTML = ''), ms);
  }
  feed(html) {
    const f = this.$('c-feed'); const d = document.createElement('div'); d.innerHTML = html; f.prepend(d);
    while (f.children.length > 5) f.lastChild.remove(); setTimeout(() => d.remove(), 5000);
  }
  dmgNumber(x, z, v, crit, color) {
    const d = document.createElement('i');
    d.textContent = v; if (crit) d.className = 'crit'; if (color) d.style.color = color;
    d._p = new THREE.Vector3(x + (Math.random() - 0.5) * 0.6, 2.2, z + (Math.random() - 0.5) * 0.6); d._t = 0;
    this.$('c-dmg').appendChild(d);
    (this.nums ||= []).push(d);
    if (this.nums.length > 60) this.nums.shift().remove();
  }

  showChoices(list, lvl = 0) {
    const el = this.$('c-pick');
    const W = Object.fromEntries(this.myWeapons || []), Bn = this.meP?.boons || {};
    el.classList.toggle('lvlup', !!lvl);
    el.innerHTML = `<h3>${lvl ? `¡Nivel ${lvl}! Elige con <b>1</b> <b>2</b> <b>3</b>` : 'Elige una mejora'}</h3><div class="cards">${list.map((c, i) => {
      const I = choiceInfo(c, W, Bn);
      const tag = I.kind === 'w' ? (I.isNew ? 'Arma nueva' : `Arma · nivel ${I.lvl}`) : `${['Común', 'Rara', 'Legendaria'][I.rare]}${I.lvl > 1 ? ' · nivel ' + I.lvl : ''}`;
      return `<button class="card r${I.rare} ${I.kind === 'w' ? 'wpn' : ''}" data-i="${i}"><span class="ic">${I.icon}</span><b>${esc(I.name)}</b><p>${esc(I.desc)}</p><small>${tag} · ${i + 1}</small></button>`; }).join('')}</div>`;
    el.classList.add('on');
    el.querySelectorAll('[data-i]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); this.pick(+b.dataset.i); }));
    this.choosing = list;
    sfx('research');
  }
  pick(i) {
    if (!this.choosing) return;
    this.net.send({ t: 'cmd', c: { k: 'boon', i } });
    this.choosing = null;
    this.$('c-pick').classList.remove('on');
    sfx('built');
  }

  // ---------------- entrada ----------------
  bindInput() {
    const canvas = this.stage.renderer.domElement;
    this.h_ = {
      down: (e) => {
        if (e.target?.tagName === 'INPUT') return;
        const k = e.key.toLowerCase(); this.keys.add(k);
        if (this.menu) {
          if (k === 'q') { e.preventDefault(); this.net.send({ t: 'leaveRoom' }); return; }
          if (k === 'escape' && performance.now() - (this.unlockAt || 0) > 350) { this.toggleMenu(); this.lock.request(); }
          return;
        }
        if (k === 'escape') { if (!this.lock.wanted) this.toggleMenu(); return; }
        if (!this.ended) this.lock.request();
        if (k === 'e') this.net.send({ t: 'cmd', c: { k: 'use' } });
        if (this.choosing && ['1', '2', '3'].includes(k)) this.pick(+k - 1);
        if (k === ' ') e.preventDefault();
      },
      up: (e) => this.keys.delete(e.key.toLowerCase()),
      blur: () => { this.keys.clear(); this.mouse.l = this.mouse.r = false; },
      move: (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; },
      mdown: (e) => { if (!this.menu && !this.ended && !e.target.closest?.('button, input, select, a')) this.lock.request(); },
      mup: (e) => { if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; },
      ctx: (e) => { if (e.target === canvas) e.preventDefault(); },
      wheel: (e) => { if (!this.menu) this.camDist = Math.max(16, Math.min(48, this.camDist + Math.sign(e.deltaY) * 2.5)); },
    };
    addEventListener('keydown', this.h_.down); addEventListener('keyup', this.h_.up); addEventListener('blur', this.h_.blur);
    addEventListener('mousemove', this.h_.move); addEventListener('mousedown', this.h_.mdown); addEventListener('mouseup', this.h_.mup);
    addEventListener('contextmenu', this.h_.ctx); addEventListener('wheel', this.h_.wheel, { passive: true });
    // ratón capturado: no hace falta para nada (las armas apuntan solas); Esc lo suelta y pausa
    this.lock = new GameLock(canvas, { onLock: () => { if (this.menu) this.toggleMenu(); }, onUnlock: () => { this.unlockAt = performance.now(); if (!this.ended && !this.menu) this.toggleMenu(); } });
    if (isTouchDevice()) this.bindTouch();
  }

  // táctil: stick izquierdo para moverse, stick derecho para apuntar y atacar, botones
  bindTouch() {
    this.touch = { mx: 0, mz: 0, ax: 0, az: 0, fire: false };
    const pad = document.createElement('div'); pad.className = 'ch-touch';
    pad.innerHTML = `<div class="ts l"><i></i></div><div class="ts r"><i></i></div><button data-t="d">ESQUIVA</button><button data-t="e">USAR</button><button data-t="1">1</button><button data-t="2">2</button><button data-t="3">3</button>`;
    this.hud.appendChild(pad);
    const [L, Rr] = pad.querySelectorAll('.ts');
    const st = { l: null, r: null };
    const setStick = (which, t, el) => {
      const o = st[which]; const dx = Math.max(-50, Math.min(50, t.clientX - o.x)), dy = Math.max(-50, Math.min(50, t.clientY - o.y));
      el.querySelector('i').style.transform = `translate(${dx}px,${dy}px)`;
      if (which === 'l') { this.touch.mx = dx / 50; this.touch.mz = dy / 50; } else { this.touch.ax = dx / 50; this.touch.az = dy / 50; this.touch.fire = Math.hypot(dx, dy) > 18; }
    };
    this.h_.ts = (e) => {
      let used = false;
      for (const t of e.changedTouches) {
        const b = t.target.closest?.('[data-t]');
        if (b) { const k = b.dataset.t; used = true; if (k === 'e') this.net.send({ t: 'cmd', c: { k: 'use' } }); else if (k === 'd') this.touch.dash = true; else if (this.choosing) this.pick(+k - 1); continue; }
        if (t.target.closest?.('.ch-pick, .end, .modal-bg')) continue;
        const which = t.clientX < innerWidth / 2 ? 'l' : 'r';
        if (st[which]) continue;
        st[which] = { id: t.identifier, x: t.clientX, y: t.clientY };
        const el = which === 'l' ? L : Rr; el.style.left = (t.clientX - 50) + 'px'; el.style.top = (t.clientY - 50) + 'px'; el.classList.add('on'); used = true;
      }
      if (used) e.preventDefault();
    };
    this.h_.tm = (e) => { for (const t of e.changedTouches) for (const w of ['l', 'r']) if (st[w]?.id === t.identifier) { setStick(w, t, w === 'l' ? L : Rr); e.preventDefault(); } };
    this.h_.te = (e) => { for (const t of e.changedTouches) for (const w of ['l', 'r']) if (st[w]?.id === t.identifier) { st[w] = null; const el = w === 'l' ? L : Rr; el.classList.remove('on'); el.querySelector('i').style.transform = ''; if (w === 'l') this.touch.mx = this.touch.mz = 0; else this.touch.fire = false; } };
    addEventListener('touchstart', this.h_.ts, { passive: false }); addEventListener('touchmove', this.h_.tm, { passive: false });
    addEventListener('touchend', this.h_.te); addEventListener('touchcancel', this.h_.te);
  }

  readInput() {
    const k = this.keys, T = this.touch;
    let mx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let mz = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    if (T && (Math.abs(T.mx) > 0.15 || Math.abs(T.mz) > 0.15)) { mx = T.mx; mz = T.mz; }
    const dashNow = k.has(' ') || !!T?.dash; if (T) T.dash = false;
    const dash = dashNow && !this.dashWas; this.dashWas = dashNow;
    if (mx || mz) this.face = Math.atan2(mx, mz);
    return { mx, mz, dash, face: this.face };
  }

  updateAim() {
    // la cámara se adelanta un poco hacia donde caminas
    this.aim.set(this.h.x + Math.sin(this.face || 0) * 6, 0, this.h.z + Math.cos(this.face || 0) * 6);
    return;
    if (this.touch) {
      if (Math.hypot(this.touch.ax, this.touch.az) > 0.2) this.face = Math.atan2(this.touch.ax, this.touch.az);
      this.aim.set(this.h.x + Math.sin(this.face || 0) * 8, 0, this.h.z + Math.cos(this.face || 0) * 8);
      return;
    }
    const cam = this.stage.camera;
    _v.set((this.mouse.x / innerWidth) * 2 - 1, -(this.mouse.y / innerHeight) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
    const t = -cam.position.y / _v.y;
    if (t > 0) this.aim.copy(cam.position).addScaledVector(_v, t);
    this.face = Math.atan2(this.aim.x - this.h.x, this.aim.z - this.h.z);
  }

  attack(a) {
    if (!this.alive() || this.phase === 'travel' || this.phase === 'boons') return;
    if (this.cd[a] > 0.05) { if (a !== 'p') sfx('nores', 0.3); return; }
    const A = a === 'p' ? this.H.primary : a === 's' ? this.H.secondary : this.H.ult;
    this.cd[a] = A.cd * (a === 'p' ? 1 / this.st.atkSpeed : this.st.cdMul); // predicción (el servidor manda la real)
    this.net.send({ t: 'cmd', c: { k: 'atk', a, face: +this.face.toFixed(3), tx: +this.aim.x.toFixed(2), tz: +this.aim.z.toFixed(2) } });
    this.meP.atkT = 0.25;
    if (a === 'p') { sfxAt(this.hk === 'forja' ? 'kick' : this.hk === 'espesura' ? 'w6' : 'w5', 0.5, 0.05); if (this.hk === 'forja') this.swing(); }
    else sfx(a === 'u' ? 'ability' : 'select');
  }
  swing() {
    const h = this.h, f = this.face;
    for (let i = 0; i < 9; i++) { const a = f - 1 + (i / 8) * 2; this.fx.sparks.emit(h.x + Math.sin(a) * 2.4, 1.0, h.z + Math.cos(a) * 2.4, 1, '#ffb347', 1.5, 0.25, 0.14, 0); }
  }
  alive() { return this.meP && !(this.meP.fl & 3); }

  // ---------------- red ----------------
  onSnap(m) {
    const t = now(), off = m.time - t;
    if (this.clockOff == null || Math.abs(off - this.clockOff) > 0.5) this.clockOff = off; else this.clockOff += (off - this.clockOff) * 0.05;
    this.phase = m.ph; this.phaseT = m.pt; this.runT = m.run; this.coef = m.coef; this.dn = m.dn;
    for (const e of m.ev || []) this.onEvent(e);
    for (const r of m.p) {
      const p = this.bySlot.get(r[0]); if (!p) continue;
      p.hp = r[4]; p.maxHp = r[5]; p.shield = r[6]; p.fl = r[7]; p.rev = r[8]; p.kills = r[9]; p.lvl = r[10]; p.orbN = r[11] || 0; p.orbR = r[12] || 0; p.auraR = r[13] || 0;
      if (!p.me) { p.snaps.push({ t: m.time, x: r[1], z: r[2], face: r[3] }); if (p.snaps.length > 20) p.snaps.shift(); }
    }
    if (m.me) { this.lvl = m.me[0]; this.xp = m.me[1]; this.xpNeed = m.me[2]; this.myWeapons = m.me[3]; this.pendLv = m.me[6]; }
    this.gems = m.gm || []; this.islandLeft = m.it;
    // enemigos
    const seen = new Set();
    for (const r of m.e) {
      seen.add(r[0]);
      let e = this.enemies.get(r[0]);
      if (!e) e = this.makeEnemy(r);
      e.snaps.push({ t: m.time, x: r[2], z: r[3], face: r[4] });
      if (e.snaps.length > 12) e.snaps.shift();
      e.hp = r[5]; e.fl = r[6];
    }
    for (const [id, e] of this.enemies) if (!seen.has(id) && !e.dying) { e.dying = 0.01; }
    this.boss = m.g;
    this.projs = m.q; this.projT = m.time;
  }

  makeEnemy(r) {
    const type = EKEYS[r[1]], boss = r[6] & 8;
    const mesh = new THREE.Mesh(enemyGeometry(type, boss ? (this.islandN === this.total - 1 ? 'titan' : 'g') : null), this.propMat);
    mesh.scale.setScalar(r[7] || 1);
    mesh.castShadow = true;
    mesh.position.set(r[2], 0, r[3]);
    this.root.add(mesh);
    const e = { id: r[0], type, mesh, snaps: [], hp: 100, fl: 0, boss: !!boss, scale: r[7] || 1, ph: Math.random() * 6, spawn: 0 };
    this.enemies.set(r[0], e);
    if (!boss) this.fx.sparks.emit(r[2], 0.6, r[3], 10, ENEMIES[type].color, 3, 0.6, 0.15, -2);
    return e;
  }

  onEvent(e) {
    const me = this.meP?.slot;
    switch (e.k) {
      case 'island': {
        this.loadIsland(e.n, e.seed);
        const sp = e.spawn?.[me]; if (sp) { this.h.x = sp[0]; this.h.z = sp[1]; this.prev = { x: sp[0], z: sp[1] }; }
        this.bossName = null;
        const final = e.n === e.total - 1;
        this.banner(final ? 'El Ojo del Abismo' : `Isla ${e.n + 1} de ${e.total}`, final ? 'El Titán Errante os espera' : this.isl.biome.name + ' · encended el Faro roto', 3400, final ? 'titan' : '');
        sfx(final ? 'alarm' : 'faro');
        break;
      }
      case 'guardian': this.bossName = e.name; this.faroOn = true; this.banner(e.titan ? 'El Titán Errante' : e.name, e.titan ? 'Derribadlo y la expedición habrá valido la pena' : 'El guardián del Faro despierta', 3000, 'boss'); sfx('warn'); this.shake += 0.6; break;
      case 'faro': { const p = this.bySlot.get(e.by); if (p) this.feed(`${this.nameOf(p)} enciende el Faro`); else this.banner('El Faro despierta', 'Su guardián viene a por vosotros', 2400, 'boss'); break; }
      case 'altar': { const p = this.bySlot.get(e.by); this.feed(`${this.nameOf(p)} usa un altar`); const a = this.altarMeshes.find((x) => Math.hypot(x.a.x - e.x, x.a.z - e.z) < 1); if (a) { a.a.used = true; a.gem.material.color.set('#444455'); } break; }
      case 'boons': this.showChoices(e.c, e.lvl); break;
      case 'lvl': { const p = this.bySlot.get(e.s); if (p?.me) { sfx('built', 0.1); this.fx.burst?.(this.h.x, 1, this.h.z, '#ffd36b'); } break; }
      case 'swing': { const p = this.bySlot.get(e.s); if (p) { const f = p.fig.position; for (let i = 0; i < 10; i++) { const a = e.a - 1.6 + (i / 9) * 3.2; this.fx.sparks.emit(f.x + Math.sin(a) * e.r * 0.8, 1.0, f.z + Math.cos(a) * e.r * 0.8, 1, '#ffb347', 1.5, 0.25, 0.14, 0); } if (p.me) sfxAt('kick', 0.35, 0.08); } break; }
      case 'boon': { const p = this.bySlot.get(e.s); if (!p) break; if (e.w) { if (p.me) this.banner(AUTO[e.w].name + (e.l > 1 ? ' · nivel ' + e.l : ''), e.l > 1 ? 'Más daño y menos recarga' : AUTO[e.w].desc, 1400, 'boon'); break; } p.boons[e.b] = (p.boons[e.b] || 0) + 1; if (p.me) { this.applyStats(); this.renderBoons(); this.banner(BOON_BY[e.b].name, BOON_BY[e.b].desc, 1600, 'boon'); } break; }
      case 'cleared': this.banner('¡Isla despejada!', 'El Faro brilla. Elegid vuestras mejoras.', 3000, 'win'); sfx('win'); for (const en of this.enemies.values()) en.dying = 0.01; break;
      case 'travel': this.banner('Cruzando el abismo…', `Rumbo a la isla ${e.n + 1}`, e.t * 1000, ''); sfx('dock'); break;
      case 'dmg': this.dmgNumber(e.x, e.z, e.v, e.c); break;
      case 'hurt': this.shake += Math.min(0.5, e.v / 40); this.hud.classList.remove('hit'); void this.hud.offsetWidth; this.hud.classList.add('hit'); sfx('hurt', 0.12); break;
      case 'kb': this.h.vx += e.x; this.h.vz += e.z; break;
      case 'fix': this.h.x = e.x; this.h.z = e.z; this.prev = { x: e.x, z: e.z }; break;
      case 'tp': this.h.x = e.x; this.h.z = e.z; this.prev = { x: e.x, z: e.z }; break;
      case 'edie': {
        const en = this.enemies.get(e.id);
        if (en) en.dying = 0.01;
        const col = en ? ENEMIES[en.type].color : '#ffffff';
        this.fx.death(e.x, e.fell ? -2 : 0, e.z, col);
        if (e.boss) { this.fx.explosion(e.x, 2, e.z, 8, '#d8b46a'); this.shake += 1; sfx('dboom'); }
        else if (e.boom) { this.fx.explosion(e.x, 0.8, e.z, 2.8, '#c07bff'); sfxAt('dboom', this.distVol(e.x, e.z)); }
        else sfxAt('die', this.distVol(e.x, e.z) * 0.4, 0.06);
        break;
      }
      case 'boom': this.fx.explosion(e.x, 0.8, e.z, e.r, '#c07bff'); sfxAt('dboom', this.distVol(e.x, e.z)); this.shake += 0.15; break;
      case 'burst': this.fx.explosion(e.x, 0.8, e.z, 3, '#ffb347'); break;
      case 'slam': this.fx.explosion(e.x, 0.3, e.z, e.r, '#ffb347'); this.fx.dust(e.x, 0, e.z, 30, '#d9cbb8'); this.shake += 0.4; sfxAt('kickhit', this.distVol(e.x, e.z)); break;
      case 'gale': { const a = new THREE.Vector3(e.x0, 1.2, e.z0), b = new THREE.Vector3(e.x1, 1.2, e.z1); this.fx.tracers.add(a, b, '#9fd8ff', 0.5, 0.4); this.fx.tracers.add(a, b, '#ffffff', 0.15, 0.3); sfxAt('dash', this.distVol(e.x1, e.z1)); break; }
      case 'chain': for (let i = 1; i < e.p.length; i++) this.fx.tracers.add(new THREE.Vector3(e.p[0][0], 1.2, e.p[0][1]), new THREE.Vector3(e.p[i][0], 1.2, e.p[i][1]), '#9fd8ff', 0.08, 0.25); break;
      case 'zone': this.addZone(e); break;
      case 'tel': this.addTel(e); break;
      case 'down': { const p = this.bySlot.get(e.s); this.feed(`${this.nameOf(p)} <em>ha caído</em> · ¡levantadlo!`); if (p?.me) { this.banner('Has caído', 'Un compañero cerca te levanta', 2500, 'down'); sfx('die'); } else sfx('warn'); break; }
      case 'up': { const p = this.bySlot.get(e.s); this.feed(`${this.nameOf(p)} <em>vuelve a la lucha</em>`); sfx('trained'); break; }
      case 'dead': { const p = this.bySlot.get(e.s); this.feed(`${this.nameOf(p)} <em>se ha desangrado</em> · volverá en la próxima isla`); break; }
      case 'fenix': { const p = this.bySlot.get(e.s); this.feed(`${this.nameOf(p)} <em>renace de sus plumas</em>`); if (p) this.fx.explosion(p.fig.position.x, 1, p.fig.position.z, 4, '#ffd36b'); break; }
      case 'roar': this.shake += 0.3; sfx(e.summon ? 'alarm' : 'warn', 0.5); break;
      case 'eshot': break;
      case 'win': this.banner('¡El Titán ha caído!', 'La expedición vuelve a casa con gloria', 6000, 'win'); sfx('win'); break;
      case 'lose': this.banner('La expedición ha caído', 'El abismo se lo traga todo', 6000, 'down'); sfx('lose'); break;
      case 'left': { const p = this.bySlot.get(e.s); this.feed(`${this.nameOf(p)} <em>ha abandonado</em>`); break; }
      case 'spawn': break;
    }
  }
  nameOf(p) { return p ? `<b style="color:${p.color}">${esc(p.name)}</b>` : '?'; }
  distVol(x, z) { return Math.min(1, 14 / (Math.hypot(x - this.h.x, z - this.h.z) + 6)); }

  addZone(e) {
    const color = e.kind === 'roots' ? '#6fbf4c' : '#ffd36b';
    const mesh = ring(e.r, color, 0.5, true);
    mesh.position.set(e.x, 0.07, e.z); this.root.add(mesh);
    this.zones.push({ mesh, t: e.t, max: e.t, kind: e.kind, x: e.x, z: e.z, r: e.r });
  }
  addTel(e) {
    let mesh;
    if (e.kind === 'line') {
      const g = new THREE.PlaneGeometry(e.r * 2, e.l); g.rotateX(-Math.PI / 2);
      mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }));
      mesh.rotation.y = e.a;
    } else mesh = ring(e.r, e.kind === 'bomb' ? '#c07bff' : '#ff4a3a', 0.4, true);
    mesh.position.set(e.x, 0.08, e.z); this.root.add(mesh);
    this.tels.push({ mesh, t: e.t, max: e.t });
  }

  sendState() {
    const h = this.h;
    this.net.send({ t: 'cmd', c: { k: 'st', x: +h.x.toFixed(2), z: +h.z.toFixed(2), vx: +h.vx.toFixed(2), vz: +h.vz.toFixed(2), face: +(this.face || 0).toFixed(3), dash: this.justDashed ? 1 : 0 } });
    this.justDashed = false;
  }

  // ---------------- bucle ----------------
  frame(dt) {
    this.time += dt;
    for (const k of ['p', 's', 'u']) this.cd[k] = Math.max(0, this.cd[k] - dt);
    this.updateAim();
    if (this.alive() && this.phase !== 'travel') {
      const inp = this.readInput();
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= 1 / 60) {
        this.acc -= 1 / 60;
        this.prev.x = this.h.x; this.prev.z = this.h.z;
        const ev = stepHero(this.isl, this.h, inp, this.st.speed, 1 / 60);
        if (ev.includes('dash')) { sfx('dash', 0.1); this.justDashed = true; this.fx.dust(this.h.x, 0, this.h.z, 8); }
        inp.dash = false;
      }
      if (now() - this.lastSend > 1 / SEND_HZ) { this.lastSend = now(); this.sendState(); }
    }
    this.updatePlayers(dt);
    this.updateEnemies(dt);
    this.updateProjs();
    this.updateGems(dt);
    this.updateZones(dt);
    this.updateWorld(dt);
    this.updateCamera(dt);
    this.fx.update(dt, this.stage.camera);
    this.stage.followSun(_v.set(this.h.x, 0, this.h.z));
    this.updateHud(dt);
  }

  renderTime() { return (this.clockOff == null ? 0 : now() + this.clockOff) - INTERP; }

  updatePlayers(dt) {
    const rt = this.renderTime(), cam = this.stage.camera;
    for (const p of this.players) {
      let x, z, face;
      if (p.me) { const k = this.acc * 60; x = this.prev.x + (this.h.x - this.prev.x) * k; z = this.prev.z + (this.h.z - this.prev.z) * k; face = this.face || 0; }
      else {
        const S = p.snaps; if (!S.length) continue;
        let a = S[0], b = S[S.length - 1];
        for (let i = 0; i < S.length - 1; i++) if (S[i].t <= rt && S[i + 1].t >= rt) { a = S[i]; b = S[i + 1]; break; }
        const k = a === b ? 1 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t)));
        x = a.x + (b.x - a.x) * k; z = a.z + (b.z - a.z) * k; face = a.face + wrap(b.face - a.face) * k;
      }
      const f = p.fig, vx = (x - f.position.x) / Math.max(dt, 1e-3), vz = (z - f.position.z) / Math.max(dt, 1e-3);
      f.position.set(x, 0, z);
      f.rotation.y = face + Math.PI; // los duelistas miran a -Z
      f.visible = !(p.fl & 8);
      const down = p.fl & 3;
      p.atkT = Math.max(0, (p.atkT || 0) - dt);
      animateFighter(f, dt, { vx: down ? 0 : vx, vz: down ? 0 : vz, ground: true, crouch: !!down, slide: false, pitch: down ? 0.6 : -0.1, w: 'coop', kick: 0 });
      if (down) f.rotation.x = THREE.MathUtils.lerp(f.rotation.x, -1.2, Math.min(1, dt * 6)); else f.rotation.x *= 0.8;
      // etiqueta con vida
      if (!p.me) {
        _v.set(x, 2.6, z).project(cam);
        const show = _v.z < 1 && f.visible;
        p.tag.style.display = show ? 'block' : 'none';
        if (show) {
          p.tag.style.transform = `translate(${((_v.x + 1) / 2) * innerWidth}px, ${((1 - _v.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
          p.tag.querySelector('u').style.width = Math.round((p.hp / Math.max(1, p.maxHp)) * 100) + '%';
          p.tag.classList.toggle('down', !!(p.fl & 1));
        }
      }
    }
  }

  updateEnemies(dt) {
    const rt = this.renderTime();
    for (const [id, e] of this.enemies) {
      if (e.dying) {
        e.dying += dt;
        e.mesh.scale.setScalar(e.scale * Math.max(0, 1 - e.dying * 3));
        if (e.dying > 0.35) { this.root.remove(e.mesh); this.enemies.delete(id); }
        continue;
      }
      const S = e.snaps; if (!S.length) continue;
      let a = S[0], b = S[S.length - 1];
      for (let i = 0; i < S.length - 1; i++) if (S[i].t <= rt && S[i + 1].t >= rt) { a = S[i]; b = S[i + 1]; break; }
      const k = a === b ? 1 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t)));
      const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      e.ph += dt * 6;
      const T = ENEMIES[e.type];
      let y = 0, sq = 1;
      if (T.ai === 'fly' || e.type === 'arquero') y = Math.sin(e.ph * 0.6) * 0.25;
      if (e.type === 'espora') sq = 1 + Math.sin(e.ph * (e.fl & 2 ? 4 : 1)) * (e.fl & 2 ? 0.12 : 0.04);
      if (e.fl & 4) { e.spawn += dt; y -= Math.max(0, 1.5 - e.spawn * 3); }
      e.mesh.position.set(x, y, z);
      e.mesh.rotation.y = (a.face + wrap(b.face - a.face) * k) + Math.PI;
      e.mesh.scale.set(e.scale * sq, e.scale / sq, e.scale * sq);
      if (e.fl & 1) e.mesh.rotation.z = Math.sin(e.ph * 3) * 0.1; else e.mesh.rotation.z = 0;
    }
  }

  updateProjs() {
    const P = this.projs || [], ext = Math.min(0.15, Math.max(0, this.renderTime() + INTERP - (this.projT || 0)));
    const im = this.projMesh, c = new THREE.Color();
    im.count = Math.min(600, P.length);
    for (let i = 0; i < im.count; i++) {
      const q = P[i];
      const x = q[2] + q[4] * ext, z = q[3] + q[5] * ext;
      const sp = Math.hypot(q[4], q[5]) || 1;
      const long = q[1] === 'arrow' || q[1] === 'feather' ? 3 : 1;
      _q.setFromUnitVectors(_s.set(0, 0, 1), _v.set(q[4] / sp, 0, q[5] / sp));
      const big = q[1] === 'orb' ? 1.8 : q[1] === 'wisp' ? 1.4 : 1;
      im.setMatrixAt(i, _m4.compose(_v.set(x, 1.1, z), _q, _s.set(big * (long > 1 ? 0.5 : 1), big * (long > 1 ? 0.5 : 1), big * long)));
      im.setColorAt(i, c.set(PROJ_COL[q[1]] || '#ffffff'));
    }
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }

  // éter en el suelo, orbes que giran y auras (con la misma fórmula que el servidor)
  updateGems(dt) {
    if (!this.gemMesh) {
      const geo = new THREE.OctahedronGeometry(0.22, 0); geo.scale(1, 1.5, 1);
      this.gemMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ toneMapped: false }), 260);
      this.gemMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(260 * 3), 3);
      this.gemMesh.frustumCulled = false; this.root.add(this.gemMesh);
      this.orbMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshBasicMaterial({ color: '#aef6ff', toneMapped: false }), 200);
      this.orbMesh.frustumCulled = false; this.root.add(this.orbMesh);
      this.auras = new Map();
    }
    const G = this.gems || [], c = new THREE.Color();
    const gm = this.gemMesh; gm.count = Math.min(260, G.length);
    for (let i = 0; i < gm.count; i++) {
      const q = G[i], big = q[3] ? 1.6 : 1;
      _q.setFromAxisAngle(_s.set(0, 1, 0), this.time * 2 + q[0]);
      gm.setMatrixAt(i, _m4.compose(_v.set(q[1], 0.45 + Math.sin(this.time * 3 + q[0]) * 0.12, q[2]), _q, _s.set(big, big, big)));
      gm.setColorAt(i, c.set(q[3] ? '#ffd36b' : '#6ff0e6'));
    }
    gm.instanceMatrix.needsUpdate = true; if (gm.instanceColor) gm.instanceColor.needsUpdate = true;
    const t = (this.clockOff == null ? 0 : now() + this.clockOff);
    const om = this.orbMesh; let n = 0;
    for (const p of this.players) {
      if (!p.orbN || p.fl & 3) continue;
      const f = p.fig.position;
      for (let k = 0; k < p.orbN && n < 200; k++) { const a = t * AUTO.orbes.spin + (k / p.orbN) * Math.PI * 2; om.setMatrixAt(n++, _m4.compose(_v.set(f.x + Math.sin(a) * p.orbR, 1.0, f.z + Math.cos(a) * p.orbR), _q.identity(), _s.set(1, 1, 1))); }
    }
    om.count = n; om.instanceMatrix.needsUpdate = true;
    for (const p of this.players) {
      let au = this.auras.get(p.slot);
      if (p.auraR && !(p.fl & 3)) {
        if (!au) { au = ring(1, '#ff9a4a', 0.22, true); this.root.add(au); this.auras.set(p.slot, au); }
        au.visible = true; au.position.set(p.fig.position.x, 0.08, p.fig.position.z); au.scale.setScalar(p.auraR * (1 + Math.sin(this.time * 6) * 0.04)); au.material.opacity = 0.16 + Math.sin(this.time * 6) * 0.05;
      } else if (au) au.visible = false;
    }
  }

  updateZones(dt) {
    for (const list of [this.zones, this.tels]) for (let i = list.length - 1; i >= 0; i--) {
      const z = list[i]; z.t -= dt;
      const k = 1 - z.t / z.max;
      if (list === this.tels) { z.mesh.material.opacity = 0.2 + k * 0.5; if (z.mesh.userData.fill) z.mesh.userData.fill.scale.setScalar(Math.max(0.01, k)); }
      else { z.mesh.material.opacity = 0.45 * Math.min(1, z.t * 2); if (Math.random() < 0.3) { const a = Math.random() * 6.28, r = Math.random() * z.r; this.fx.sparks.emit(z.x + Math.cos(a) * r, 0.2, z.z + Math.sin(a) * r, 1, z.kind === 'roots' ? '#9be36f' : '#ffd36b', 1, 0.8, 0.12, -2); } }
      if (z.t <= 0) { this.root.remove(z.mesh); z.mesh.geometry.dispose(); z.mesh.material.dispose(); list.splice(i, 1); }
    }
  }

  updateWorld(dt) {
    // faro y altares
    const on = this.faroOn || this.phase !== 'explore';
    this.beam.material.opacity = THREE.MathUtils.lerp(this.beam.material.opacity, on ? 0.22 : 0, dt * 2);
    this.lantern.material.color.set(on ? this.isl.biome.accent : '#555566');
    this.lantern.rotation.y += dt;
    this.faroRing.material.opacity = this.phase === 'explore' ? 0.25 + Math.sin(this.time * 3) * 0.15 : 0;
    for (const a of this.altarMeshes) { a.gem.rotation.y += dt * 1.5; a.gem.position.y = 2.3 + Math.sin(this.time * 2 + a.a.x) * 0.15; }
    // números de daño
    if (this.nums) for (let i = this.nums.length - 1; i >= 0; i--) {
      const d = this.nums[i]; d._t += dt; d._p.y += dt * 1.6;
      _v.copy(d._p).project(this.stage.camera);
      d.style.transform = `translate(${((_v.x + 1) / 2) * innerWidth}px, ${((1 - _v.y) / 2) * innerHeight}px) translate(-50%, -50%) scale(${d.className ? 1.4 : 1})`;
      d.style.opacity = Math.max(0, 1 - d._t / 0.9);
      if (d._t > 0.9) { d.remove(); this.nums.splice(i, 1); }
    }
  }

  updateCamera(dt) {
    const cam = this.stage.camera;
    this.shake = Math.max(0, this.shake - dt * 2);
    const tx = this.prev.x + (this.h.x - this.prev.x) * this.acc * 60, tz = this.prev.z + (this.h.z - this.prev.z) * this.acc * 60;
    // un poco hacia donde apuntas
    const lx = tx + (this.aim.x - tx) * 0.18, lz = tz + (this.aim.z - tz) * 0.18;
    this.camT ||= new THREE.Vector3(lx, 0, lz);
    this.camT.lerp(_v.set(lx, 0, lz), Math.min(1, dt * 8));
    const s = this.shake * this.shake;
    cam.position.set(this.camT.x + (Math.random() - 0.5) * s, this.camDist * 0.82, this.camT.z + this.camDist * 0.58 + (Math.random() - 0.5) * s);
    cam.lookAt(this.camT.x, 0, this.camT.z);
  }

  updateHud() {
    const me = this.meP; if (!me) return;
    const $ = this.$;
    $('c-hpb').style.width = Math.max(0, (me.hp / Math.max(1, me.maxHp)) * 100) + '%';
    $('c-shb').style.width = Math.min(100, (me.shield / Math.max(1, me.maxHp)) * 100) + '%';
    $('c-hpn').textContent = `${Math.max(0, Math.round(me.hp))} / ${me.maxHp}`;
    // nivel, experiencia y arsenal
    $('c-lvl').textContent = this.lvl || 1;
    $('c-xpb').style.width = Math.min(100, ((this.xp || 0) / Math.max(1, this.xpNeed || 1)) * 100) + '%';
    $('c-xpn').textContent = this.pendLv > 1 ? `+${this.pendLv - 1} por elegir` : '';
    const sig = JSON.stringify(this.myWeapons || []);
    if (sig !== this._wsig) { this._wsig = sig; $('c-ws').innerHTML = (this.myWeapons || []).map(([k, l]) => `<span class="w" title="${esc(AUTO[k]?.name)}"><i>${AUTO[k]?.icon || '?'}</i><b>${'•'.repeat(l)}</b></span>`).join(''); }
    const dEl = $('c-ab-d'); dEl.querySelector('i').style.height = this.h.dashes > 0 ? '0%' : Math.min(100, (this.h.dashCd / DASH.cd) * 100) + '%'; dEl.classList.toggle('ready', this.h.dashes > 0); dEl.dataset.n = this.h.dashMax > 1 ? this.h.dashes : '';
    $('c-isle').textContent = this.isl.final ? 'Ojo del Abismo' : `Isla ${this.islandN + 1}/${this.total} · ${this.isl.biome.name}`;
    $('c-time').textContent = fmtT(this.runT || 0);
    $('c-dn').textContent = this.dn || 'Calma';
    $('c-dbar').style.width = Math.min(100, ((this.coef || 1) - 1) * 18) + '%';
    let obj = '';
    if (this.phase === 'explore') obj = `Sobrevive: el Faro despierta en ${fmtT(this.islandLeft ?? 0)} · altares (E) para mejoras`;
    else if (this.phase === 'guardian') obj = this.isl.final ? 'Derrota al Titán Errante' : 'Derrota al guardián del Faro';
    else if (this.phase === 'boons') obj = `Elegid mejora · ${Math.ceil(this.phaseT || 0)} s`;
    else if (this.phase === 'travel') obj = 'Cruzando el abismo…';
    $('c-obj').textContent = obj;
    // jefe
    const boss = $('c-boss');
    if (this.boss) { boss.classList.add('on'); $('c-bname').textContent = this.bossName || 'Guardián'; $('c-bhp').style.width = this.boss[1] / 10 + '%'; } else boss.classList.remove('on');
    // grupo
    for (const p of this.players) {
      const d = this.partyEls?.get(p.slot); if (!d) continue;
      d.querySelector('i').style.width = Math.max(0, (p.hp / Math.max(1, p.maxHp)) * 100) + '%';
      d.classList.toggle('down', !!(p.fl & 1)); d.classList.toggle('dead', !!(p.fl & 2));
    }
    // caído / aviso de interacción
    const down = $('c-down');
    if (me.fl & 1) { down.classList.add('on'); down.innerHTML = `<b>Has caído</b><span>Un compañero cerca te levanta</span><div><i style="width:${me.rev}%"></i></div>`; }
    else if (me.fl & 2) { down.classList.add('on'); down.innerHTML = '<b>Fuera de combate</b><span>Volverás en la próxima isla</span>'; }
    else down.classList.remove('on');
    let prompt = '';
    if (this.alive() && this.phase === 'explore') {
      const f = this.isl.faro;
      if (Math.hypot(this.h.x - f.x, this.h.z - f.z) < 4.5) prompt = '<b>E</b> Encender ya el Faro (el guardián despierta antes)';
      else for (const a of this.altarMeshes) if (!a.a.used && Math.hypot(this.h.x - a.a.x, this.h.z - a.a.z) < 3) prompt = '<b>E</b> Ofrenda en el altar: elige una mejora';
      // compañero caído cerca
      for (const p of this.players) if (!p.me && p.fl & 1 && Math.hypot(p.fig.position.x - this.h.x, p.fig.position.z - this.h.z) < 3) prompt = `Levantando a ${esc(p.name)}… ${p.rev}%`;
    }
    $('c-prompt').innerHTML = prompt; $('c-prompt').classList.toggle('on', !!prompt);
  }

  onChat(m) { this.feed(`<b style="color:${PLAYER_COLORS[m.color]?.hex || '#fff'}">${esc(m.from)}:</b> ${esc(m.text)}`); }
  toast(t, ok) { this._toast(t, ok); }
  toggleMenu() {
    if (this.menu) { this.menu.remove(); this.menu = null; return; }
    this.keys.clear();
    this.menu = pauseMenu(this.ui, {
      note: 'La expedición sigue mientras tanto: tus compañeros cuentan contigo.', leaveLabel: 'Abandonar la expedición', settings,
      onResume: () => { this.toggleMenu(); this.lock.request(); },
      onLeave: () => this.net.send({ t: 'leaveRoom' }),
    });
  }

  showEnd(sum) {
    this.ended = true;
    this.lock?.release(); this.menu?.remove(); this.menu = null;
    const won = sum.result === 'win';
    const rows = [...sum.players].sort((a, b) => b.stats.dmg - a.stats.dmg);
    const el = document.createElement('div'); el.className = 'end';
    el.innerHTML = `<div class="card glass coop-end"><h2 class="${won ? 'win' : ''}">${won ? 'Expedición completada' : 'Expedición perdida'}</h2>
      <p class="why">${won ? 'El Titán Errante ha caído.' : `Llegasteis a la isla ${sum.island + 1} de ${sum.total}.`} Tiempo: ${fmtT(sum.time)}</p>
      <table class="score" style="position:static;transform:none;min-width:0;padding:0"><tr><th>Expedicionario</th><th>Héroe</th><th>Nivel</th><th>Daño</th><th>Bajas</th><th>Caídas</th><th>Rescates</th><th>Mejoras</th></tr>
      ${rows.map((p) => `<tr class="${p.id === this.init.you ? 'me' : ''}"><td><span class="dot" style="background:${PLAYER_COLORS[p.color]?.hex}"></span>${esc(p.name)}${p.bot ? ' <small>bot</small>' : ''}</td><td>${HEROES[p.hk]?.name || ''}</td><td>${p.stats.lvl || 1}</td><td>${p.stats.dmg.toLocaleString('es-ES')}</td><td>${p.stats.kills}</td><td>${p.stats.downs}</td><td>${p.stats.revives}</td><td>${Object.entries(p.weapons || {}).map(([k, l]) => `<span title="${esc(AUTO[k]?.name)} · nivel ${l}">${AUTO[k]?.icon}${l}</span>`).join(' ')} ${Object.entries(p.boons || {}).map(([k, n]) => `<span title="${esc(BOON_BY[k]?.name)}">${BOON_BY[k]?.icon}${n > 1 ? n : ''}</span>`).join(' ')}</td></tr>`).join('')}</table>
      <div style="display:flex;gap:10px;margin-top:20px"><button class="btn primary" id="e-lobby">Volver a la sala</button></div></div>`;
    this.ui.appendChild(el);
    el.querySelector('#e-lobby').onclick = () => this.net.send({ t: 'backToLobby' });
  }

  dispose() {
    const H = this.h_;
    removeEventListener('keydown', H.down); removeEventListener('keyup', H.up); removeEventListener('blur', H.blur);
    this.lock?.dispose();
    removeEventListener('mousemove', H.move); removeEventListener('mousedown', H.mdown); removeEventListener('mouseup', H.mup);
    removeEventListener('contextmenu', H.ctx); removeEventListener('wheel', H.wheel);
    if (H.ts) { removeEventListener('touchstart', H.ts); removeEventListener('touchmove', H.tm); removeEventListener('touchend', H.te); removeEventListener('touchcancel', H.te); }
    this.hud.remove(); this.tags.remove(); this.menu?.remove();
    this.fx.dispose();
    this.stage.scene.remove(this.root);
    this.root.traverse((o) => { if (o.isMesh && o.material?.dispose && o.material !== this.propMat) o.material.dispose(); });
    const s = this.stage, sv = this.saved, sky = s.sky.material.uniforms, cu = s.clouds.material.uniforms;
    s.scene.fog.near = sv.near; s.scene.fog.far = sv.far; s.scene.fog.color.copy(sv.fogC);
    s.camera.near = sv.camNear; s.camera.far = sv.camFar; s.camera.fov = sv.fov; s.camera.updateProjectionMatrix();
    s.clouds.position.y = sv.cloudsY;
    sky.top.value.copy(sv.top); sky.mid.value.copy(sv.mid); sky.low.value.copy(sv.low);
    cu.uCol.value.copy(sv.cu[0]); cu.uShade.value.copy(sv.cu[1]); cu.uFar.value.copy(sv.cu[2]);
    s.sun.color.copy(sv.sunCol); s.sun.intensity = sv.sunI; s.sunOffset.copy(sv.sunOff);
    s.hemi.color.copy(sv.hemiC); s.hemi.groundColor.copy(sv.hemiG); s.hemi.intensity = sv.hemiI;
    if (s.bloom && sv.bloom) [s.bloom.strength, s.bloom.threshold, s.bloom.radius] = sv.bloom;
    s.puffs.visible = true; s.setLook(false); s.setGrade();
  }
}

function wrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
// anillo en el suelo (con relleno opcional que crece: avisos de ataque)
function ring(r, color, opacity, fill = false) {
  const g = new THREE.RingGeometry(Math.max(0.1, r - 0.18), r, 48); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  if (fill) {
    const fg = new THREE.CircleGeometry(r, 40); fg.rotateX(-Math.PI / 2);
    const f = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }));
    f.scale.setScalar(0.01); m.add(f); m.userData.fill = f;
  }
  return m;
}
function mergeAll(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3); let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return out;
}
