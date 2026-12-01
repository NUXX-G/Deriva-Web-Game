// =====================================================================
//  LA CORRIENTE - Taller: personaliza tu velero (con vista previa 3D)
// =====================================================================
import * as THREE from 'three';
import { HULLS, SAILS, TRAILS, BOAT_COLORS } from '../../../shared/race/boat.js';
import { boatGeometry, boatMaterial } from './boatmodel.js';

const KEY = 'deriva.boat';
export function loadLook() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && Number.isInteger(v.hull)) return v;
  } catch {}
  return { hull: 2, sail: 0, c1: 1, c2: 7, tr: 0 };
}
function saveLook(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch {} }

const STAT = (v, min, max) => Math.round(((v - min) / (max - min)) * 70 + 30);

export class BoatEditor {
  constructor(box, onChange) {
    this.box = box; this.onChange = onChange;
    this.look = loadLook();
    box.innerHTML = `<h3>Tu velero</h3><div class="tag">Así te verán los demás en la Corriente.</div>
      <canvas class="garage-view" width="560" height="300"></canvas>
      <div class="garage" id="g-opts"></div>`;
    this.canvas = box.querySelector('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(32, 560 / 300, 0.1, 100);
    this.cam.position.set(7.5, 4.2, 8.5); this.cam.lookAt(0, 1.4, 0);
    this.scene.add(new THREE.HemisphereLight('#d7e4ff', '#5b4a6e', 1.6));
    const sun = new THREE.DirectionalLight('#fff0d6', 2.4); sun.position.set(4, 8, 5); this.scene.add(sun);
    // la "cinta" bajo el barco
    const pl = new THREE.Mesh(new THREE.CircleGeometry(4.2, 40), new THREE.MeshBasicMaterial({ color: '#1c6f86', transparent: true, opacity: 0.85 }));
    pl.rotation.x = -Math.PI / 2; pl.position.y = -0.05;
    this.scene.add(pl);
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.0, 4.25, 48), new THREE.MeshBasicMaterial({ color: '#9ffcf4' }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = -0.03;
    this.scene.add(ring);
    this.mesh = new THREE.Mesh(boatGeometry(this.look), boatMaterial());
    this.mesh.position.y = 0.45;
    this.scene.add(this.mesh);
    this.renderOpts();
    this.t = 0;
    const loop = () => { if (this.dead) return; this.raf = requestAnimationFrame(loop); this.t += 0.016; this.mesh.rotation.y = this.t * 0.5; this.mesh.position.y = 0.45 + Math.sin(this.t * 2) * 0.08; this.renderer.render(this.scene, this.cam); };
    loop();
  }

  renderOpts() {
    const L = this.look;
    const sw = (key, list, cur) => `<div class="sw-row">${list.map((c, i) => `<button class="sw${i === cur ? ' on' : ''}" data-k="${key}" data-v="${i}" style="background:${c}" aria-label="Color ${i + 1}"></button>`).join('')}</div>`;
    this.box.querySelector('#g-opts').innerHTML = `
      <div class="g-label">Casco</div>
      <div class="hulls">${HULLS.map((h, i) => `<button class="hull${i === L.hull ? ' on' : ''}" data-k="hull" data-v="${i}">
        <b>${h.name}</b><small>${h.desc}</small>
        <span class="bars"><i style="--w:${STAT(h.top, 68, 80)}%">Punta</i><i style="--w:${STAT(h.accel, 24, 35)}%">Aceleración</i><i style="--w:${STAT(h.turn, 1.85, 2.4)}%">Manejo</i></span></button>`).join('')}</div>
      <div class="g-label">Vela</div>
      <div class="seg sails">${SAILS.map((s, i) => `<button data-k="sail" data-v="${i}" aria-pressed="${i === L.sail}">${s.name}</button>`).join('')}</div>
      <div class="g-label">Casco</div>${sw('c1', BOAT_COLORS, L.c1)}
      <div class="g-label">Vela</div>${sw('c2', BOAT_COLORS, L.c2)}
      <div class="g-label">Estela de éter</div>${sw('tr', TRAILS, L.tr)}`;
    this.box.querySelector('#g-opts').onclick = (e) => {
      const b = e.target.closest('[data-k]'); if (!b) return;
      this.look = { ...this.look, [b.dataset.k]: +b.dataset.v };
      saveLook(this.look);
      this.mesh.geometry = boatGeometry(this.look);
      this.renderOpts();
      this.onChange?.(this.look);
    };
  }

  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.renderer.dispose(); }
}
