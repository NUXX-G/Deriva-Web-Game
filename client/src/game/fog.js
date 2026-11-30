// =====================================================================
//  Niebla de guerra (calculada en el cliente con las unidades aliadas)
// =====================================================================
import * as THREE from 'three';
import { FARO, T } from '../../../shared/defs.js';

const OFF = [];
for (let r = 0; r <= 16; r++) {
  const a = [];
  for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (x * x + z * z <= r * r + r * 0.6) a.push(x, z);
  OFF[r] = Int16Array.from(a);
}

export class Fog {
  constructor(world) {
    this.w = world;
    const S = (this.S = world.S);
    this.vis = new Uint8Array(S * S);
    this.explored = new Uint8Array(S * S);
    this.data = new Uint8Array(S * S);
    this.target = new Uint8Array(S * S);
    this.tex = new THREE.DataTexture(this.data, S, S, THREE.RedFormat, THREE.UnsignedByteType);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.flipY = false;
    this.tex.needsUpdate = true;
    this.uniforms = { fogTex: { value: this.tex }, fogSize: { value: S } };
    this.acc = 0;
    this.revealAll = false;
  }

  compute() {
    const W = this.w, S = this.S, vis = this.vis;
    vis.fill(0);
    if (this.revealAll) { vis.fill(1); this.explored.fill(1); }
    else {
      const mark = (x, z, r) => {
        r = Math.min(16, Math.round(r));
        const off = OFF[r], cx = Math.floor(x), cz = Math.floor(z);
        for (let i = 0; i < off.length; i += 2) {
          const tx = cx + off[i], tz = cz + off[i + 1];
          if (tx >= 0 && tz >= 0 && tx < S && tz < S) vis[tz * S + tx] = 1;
        }
      };
      for (const e of W.ents.values()) {
        if (e.kind === 'u' && W.isAlly(e)) mark(e.x, e.z, e.def.vision);
        else if (e.kind === 'b' && W.isAlly(e) && !e.ghost) mark(e.x, e.z, e.prog >= 100 ? e.def.vision + e.size / 2 : 4);
        else if (e.kind === 'f' && e.ownerTeam === W.myTeam) mark(e.x, e.z, FARO.vision);
        else if (e.kind === 'br' && W.isAlly(e)) mark(e.x, e.z, 3);
      }
      for (let i = 0; i < vis.length; i++) if (vis[i]) this.explored[i] = 1;
    }
    for (let i = 0; i < vis.length; i++) this.target[i] = vis[i] ? 255 : this.explored[i] ? 128 : 0;
    // quitar fantasmas visibles que ya no existen
    for (const e of W.ents.values()) {
      if (e.ghost) {
        const tx = Math.floor(e.x), tz = Math.floor(e.z);
        if (vis[tz * S + tx]) { W.ents.delete(e.id); }
      }
    }
  }

  visibleAt(x, z) {
    const tx = Math.floor(x), tz = Math.floor(z);
    if (tx < 0 || tz < 0 || tx >= this.S || tz >= this.S) return false;
    return this.vis[tz * this.S + tx] === 1;
  }

  update(dt) {
    this.acc += dt;
    if (this.acc > 0.2) { this.acc = 0; this.compute(); }
    // transición suave
    const d = this.data, t = this.target;
    const step = Math.max(1, Math.round(dt * 900));
    let ch = false;
    for (let i = 0; i < d.length; i++) {
      const a = d[i], b = t[i];
      if (a === b) continue;
      d[i] = a < b ? Math.min(b, a + step) : Math.max(b, a - step);
      ch = true;
    }
    if (ch) this.tex.needsUpdate = true;
  }
}

export class Minimap {
  constructor(canvas, world, fog) {
    this.c = canvas; this.w = world; this.fog = fog;
    this.ctx = canvas.getContext('2d');
    const S = world.S;
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = S;
    const g = this.base.getContext('2d');
    const img = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      const t = world.map.tiles[i];
      const o = i * 4;
      if (t === T.LAND) { img.data[o] = 96; img.data[o + 1] = 150; img.data[o + 2] = 92; img.data[o + 3] = 255; }
      else { img.data[o] = 26; img.data[o + 1] = 32; img.data[o + 2] = 66; img.data[o + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
    // corriente
    g.strokeStyle = 'rgba(111,240,230,0.18)';
    g.lineWidth = (world.map.rOut - world.map.rIn);
    g.beginPath(); g.arc(world.map.cx, world.map.cz, (world.map.rIn + world.map.rOut) / 2, 0, Math.PI * 2); g.stroke();
    this.fogC = document.createElement('canvas');
    this.fogC.width = this.fogC.height = S;
    this.fogImg = this.fogC.getContext('2d').createImageData(S, S);
    this.pings = [];
    this.acc = 1;
  }

  ping(x, z, color = '#ff6b5e') { this.pings.push({ x, z, t: 0, color }); }

  draw(dt, camCorners) {
    this.acc += dt;
    for (const p of this.pings) p.t += dt;
    this.pings = this.pings.filter((p) => p.t < 3);
    if (this.acc < 0.12) return;
    this.acc = 0;
    const W = this.w, S = W.S, ctx = this.ctx, cw = this.c.width;
    const k = cw / S;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.base, 0, 0, cw, cw);
    // islas errantes y puentes
    ctx.fillStyle = '#5fb8a2';
    for (const e of W.errants) {
      for (const [dx, dz] of e.shape) ctx.fillRect((Math.round(e.ox) + dx) * k, (Math.round(e.oz) + dz) * k, k + 0.5, k + 0.5);
    }
    ctx.fillStyle = '#a87a4a';
    for (const e of W.ents.values()) if (e.kind === 'br' && e.prog >= 100) for (const j of e.tiles) ctx.fillRect((j % S) * k, ((j / S) | 0) * k, k + 0.5, k + 0.5);
    ctx.fillStyle = '#7ff6ee';
    for (const j of W.ramps) ctx.fillRect((j % S) * k, ((j / S) | 0) * k, k + 0.5, k + 0.5);
    // niebla
    const fd = this.fog.data, im = this.fogImg.data;
    for (let i = 0; i < S * S; i++) {
      const v = fd[i];
      im[i * 4] = 10; im[i * 4 + 1] = 12; im[i * 4 + 2] = 28;
      im[i * 4 + 3] = v >= 250 ? 0 : v >= 100 ? 110 : 235;
    }
    this.fogC.getContext('2d').putImageData(this.fogImg, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.fogC, 0, 0, cw, cw);
    // entidades
    for (const e of W.ents.values()) {
      if (e.kind === 'r') {
        if (this.fog.explored[Math.floor(e.z) * S + Math.floor(e.x)]) { ctx.fillStyle = e.rtype === 'eter' ? '#6ff0e6' : '#b9a3ff'; ctx.fillRect(e.rx * k - 1, e.rz * k - 1, 2, 2); }
      } else if (e.kind === 'b') {
        ctx.fillStyle = W.color(e.owner);
        const s = Math.max(3, e.size * k);
        ctx.globalAlpha = e.ghost ? 0.5 : 1;
        ctx.fillRect(e.rx * k - s / 2, e.rz * k - s / 2, s, s);
        ctx.globalAlpha = 1;
      }
    }
    for (const e of W.ents.values()) {
      if (e.kind !== 'u') continue;
      ctx.fillStyle = W.color(e.owner);
      const s = e.def.pop >= 3 ? 3.5 : 2.5;
      ctx.fillRect(e.rx * k - s / 2, e.rz * k - s / 2, s, s);
    }
    for (const e of W.ents.values()) {
      if (e.kind !== 'f') continue;
      const p = W.players.find((pp) => pp.team === e.ownerTeam);
      ctx.save();
      ctx.translate(e.x * k, e.z * k); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = p ? W.color(p.id) : '#ffffff';
      ctx.strokeStyle = '#141a33'; ctx.lineWidth = 1.5;
      ctx.fillRect(-4, -4, 8, 8); ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();
    }
    // pings
    for (const p of this.pings) {
      const r = 4 + (p.t % 1) * 14;
      ctx.strokeStyle = p.color; ctx.globalAlpha = 1 - (p.t % 1); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x * k, p.z * k, r, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // cámara
    if (camCorners) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      camCorners.forEach(([x, z], i) => (i ? ctx.lineTo(x * k, z * k) : ctx.moveTo(x * k, z * k)));
      ctx.closePath(); ctx.stroke();
    }
  }
}
