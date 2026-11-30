// =====================================================================
//  Gestión del ejército: escuadrones con nombre, formaciones y editor
//  - Los escuadrones son los grupos 1-9 (Ctrl+número), ahora con nombre,
//    formación propia y un panel (F3) para organizarlos.
//  - "Organizar automáticamente" reparte el ejército por funciones.
//  - Editor de formaciones: un plano de 15×15 donde pintas los huecos.
// =====================================================================
import { UNITS } from '../../../shared/defs.js';
import { FORMATIONS, FORMATION_KEYS, CUSTOM_GRID, presetSlots, unitRank } from '../../../shared/formations.js';
import { sfx } from './audio.js';

const STORE = 'deriva.formations';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROLE_SQUADS = [
  { key: 'van', name: 'Vanguardia', fm: 'linea', test: (d) => d.attack && d.attack.range < 1.5 && !d.hero && !d.air },
  { key: 'tir', name: 'Tiradores', fm: 'linea', test: (d) => d.attack && d.attack.range >= 1.5 && d.attack.range < 9 && !d.attack.minRange && !d.air && !d.hero },
  { key: 'ase', name: 'Asedio', fm: 'bloque', test: (d) => d.attack && (d.attack.minRange || d.attack.range >= 9) && !d.air },
  { key: 'air', name: 'Escuadra aérea', fm: 'disperso', test: (d) => d.air && !d.hero && !d.worker },
  { key: 'apo', name: 'Apoyo', fm: 'bloque', test: (d) => !!d.heal },
  { key: 'cap', name: 'Capitán', fm: null, test: (d) => !!d.hero },
];

export function loadCustomFormations() {
  try { const v = JSON.parse(localStorage.getItem(STORE) || '[]'); return Array.isArray(v) ? v.filter((f) => f && Array.isArray(f.cells)) : []; } catch { return []; }
}
function saveCustomFormations(list) { try { localStorage.setItem(STORE, JSON.stringify(list.slice(0, 16))); } catch {} }

export function formationLabel(fm) {
  if (!fm) return 'Sin formación';
  if (fm.startsWith('custom:')) return loadCustomFormations().find((f) => f.id === fm.slice(7))?.name || 'Personalizada';
  return FORMATIONS[fm]?.name || fm;
}

export class Army {
  constructor(app) {
    this.app = app;
    this.squads = {}; // '1'..'9' → {ids, name, fm, fs}
    this.selForm = null; // formación elegida para la selección actual (si no es un escuadrón)
    this.panel = null;
    this.editor = null;
  }

  get world() { return this.app.world; }

  // ---------------- escuadrones ----------------
  squad(k) { return this.squads[k]; }
  aliveIds(k) {
    const s = this.squads[k];
    if (!s) return [];
    s.ids = s.ids.filter((id) => this.world.ents.has(id));
    return s.ids;
  }
  assign(k, ids, add = false) {
    const own = ids.filter((id) => this.world.ents.get(id)?.owner === this.world.me);
    const s = this.squads[k] || (this.squads[k] = { ids: [], name: 'Escuadrón ' + k, fm: null, fs: 1 });
    // una unidad solo pertenece a un escuadrón a la vez
    for (const o in this.squads) if (o !== k) this.squads[o].ids = this.squads[o].ids.filter((id) => !own.includes(id));
    s.ids = add ? [...new Set([...s.ids, ...own])] : own;
    this.refresh();
    return s;
  }
  clear(k) { if (this.squads[k]) this.squads[k].ids = []; this.refresh(); }
  firstFree() { for (let i = 1; i <= 9; i++) if (!this.aliveIds(String(i)).length) return String(i); return null; }

  // escuadrón que coincide con la selección actual (para usar su formación)
  matchSelection(ids) {
    if (!ids.length) return null;
    const set = new Set(ids);
    for (const k in this.squads) {
      const s = this.aliveIds(k);
      if (s.length && s.length === set.size && s.every((id) => set.has(id))) return k;
    }
    return null;
  }

  // formación que hay que mandar con una orden de movimiento
  formPayload(ids) {
    const k = this.matchSelection(ids);
    const fm = k ? this.squads[k].fm : this.selForm?.fm;
    const fs = k ? this.squads[k].fs : this.selForm?.fs || 1;
    if (!fm || ids.length < 2) return {};
    if (fm.startsWith('custom:')) {
      const f = loadCustomFormations().find((x) => x.id === fm.slice(7));
      return f ? { fm: 'custom', cells: f.cells, fs: f.fs || fs } : {};
    }
    return { fm, fs };
  }

  // elegir formación para la selección (y para su escuadrón, si coincide) y reagruparla en el sitio
  setFormation(ids, fm) {
    const k = this.matchSelection(ids);
    if (k) this.squads[k].fm = fm; else this.selForm = fm ? { fm, fs: 1 } : null;
    this.refresh();
    if (!fm || ids.length < 2) return;
    // reagrupar donde están, mirando hacia donde miran
    let x = 0, z = 0, sx = 0, sz = 0, n = 0;
    for (const id of ids) { const e = this.world.ents.get(id); if (!e) continue; x += e.rx; z += e.rz; sx += Math.cos(e.rf || 0); sz += Math.sin(e.rf || 0); n++; }
    if (!n) return;
    this.app.cmd({ k: 'move', ids, x: x / n, z: z / n, face: Math.atan2(sz, sx), ...this.formPayload(ids) });
    sfx('move');
  }

  onSelectionChanged() { this.selForm = null; }

  // reparte todo el ejército en escuadrones por función, con formaciones adecuadas
  autoOrganize() {
    const W = this.world;
    const units = [...W.ents.values()].filter((e) => e.kind === 'u' && e.owner === W.me && !e.def.worker);
    if (!units.length) { this.app.toast('No tienes tropas que organizar'); return; }
    const buckets = ROLE_SQUADS.map((r) => ({ r, ids: [] }));
    for (const u of units) { const b = buckets.find((b) => b.r.test(u.def)) || buckets[1]; b.ids.push(u.id); }
    this.squads = {};
    let i = 1;
    for (const b of buckets) {
      if (!b.ids.length) continue;
      this.squads[String(i)] = { ids: b.ids, name: b.r.name, fm: b.r.fm, fs: 1 };
      i++;
    }
    this.app.toast('Ejército organizado en ' + (i - 1) + ' escuadrones (teclas 1-' + (i - 1) + ')', true);
    sfx('research');
    this.refresh();
  }

  // ---------------- panel (F3) ----------------
  toggle() { if (this.panel) this.close(); else this.open(); }
  close() { this.panel?.remove(); this.panel = null; }
  open() {
    const el = document.createElement('div');
    el.className = 'army glass';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Ejército');
    this.app.layer.appendChild(el);
    this.panel = el;
    el.addEventListener('click', (e) => this.onPanelClick(e));
    el.addEventListener('change', (e) => this.onPanelChange(e));
    el.addEventListener('keydown', (e) => e.stopPropagation());
    this.render();
  }
  refresh() { if (this.panel) this.render(); }

  render() {
    const el = this.panel, W = this.world, icons = this.app.icons;
    const customs = loadCustomFormations();
    const fmOpts = (cur) => `<option value="">Sin formación</option>` + FORMATION_KEYS.map((k) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${FORMATIONS[k].name}</option>`).join('')
      + (customs.length ? `<optgroup label="Tus formaciones">${customs.map((f) => `<option value="custom:${f.id}" ${cur === 'custom:' + f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</optgroup>` : '');
    const rows = [];
    for (let i = 1; i <= 9; i++) {
      const k = String(i), s = this.squads[k];
      const ids = this.aliveIds(k);
      if (!s && i > 1 && !this.squads[String(i - 1)]) continue;
      const comp = new Map();
      let hp = 0, max = 0;
      for (const id of ids) { const e = W.ents.get(id); comp.set(e.type, (comp.get(e.type) || 0) + 1); hp += e.hp; max += e.maxHp; }
      const f = max ? hp / max : 0;
      rows.push(`<div class="sq${ids.length ? '' : ' empty'}" data-k="${k}">
        <span class="num">${k}</span>
        <input class="nm" value="${esc(s?.name || 'Escuadrón ' + k)}" maxlength="24" aria-label="Nombre del escuadrón ${k}" data-k="${k}">
        <div class="comp">${ids.length ? [...comp].map(([t, n]) => `<span title="${esc(UNITS[t].name)}"><img src="${icons['u_' + UNITS[t].model]}" alt="">${n}</span>`).join('') : '<em>vacío</em>'}</div>
        <div class="hp" title="Vida total"><i style="width:${Math.round(f * 100)}%;background:${f > 0.6 ? '#7be38f' : f > 0.3 ? '#f2d35c' : '#ff6b5e'}"></i></div>
        <select data-fm="${k}" aria-label="Formación del escuadrón ${k}">${fmOpts(s?.fm || '')}</select>
        <div class="acts">
          <button class="btn small" data-act="sel" data-k="${k}" ${ids.length ? '' : 'disabled'} title="Seleccionar (tecla ${k})">Seleccionar</button>
          <button class="btn small ghost" data-act="set" data-k="${k}" title="Asignar la selección actual (Ctrl+${k})">Asignar</button>
          <button class="btn small ghost" data-act="add" data-k="${k}" title="Añadir la selección (Mayús+Ctrl+${k})">+</button>
          <button class="btn small ghost" data-act="clr" data-k="${k}" ${ids.length ? '' : 'disabled'} title="Vaciar">✕</button>
        </div>
      </div>`);
    }
    el.innerHTML = `<header><h3>Ejército</h3><span class="sub">Escuadrones, formaciones y planes de batalla · F3</span><button class="btn small ghost" data-act="close">Cerrar</button></header>
      <div class="list">${rows.join('')}</div>
      <footer>
        <button class="btn small primary" data-act="new">Nuevo escuadrón con la selección</button>
        <button class="btn small" data-act="auto" title="Reparte tus tropas en escuadrones por función (vanguardia, tiradores, asedio, aire, apoyo) con formaciones adecuadas">Organizar automáticamente</button>
        <button class="btn small" data-act="editor">Editor de formaciones…</button>
      </footer>
      <p class="tip">Con un escuadrón seleccionado, sus órdenes de movimiento usan su formación y <b>marchan al paso del más lento</b>. Arrastra con el <b>botón derecho</b> para dibujar la formación a mano.</p>`;
  }

  onPanelClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const k = b.dataset.k, inp = this.app.input;
    const sel = [...inp.selected].filter((id) => this.world.ents.get(id)?.kind === 'u');
    switch (b.dataset.act) {
      case 'close': this.close(); return;
      case 'sel': inp.select(this.aliveIds(k)); inp.centerOnSelection(); break;
      case 'set': if (!sel.length) { this.app.toast('Selecciona tropas primero'); return; } this.assign(k, sel); break;
      case 'add': if (!sel.length) { this.app.toast('Selecciona tropas primero'); return; } this.assign(k, sel, true); break;
      case 'clr': this.clear(k); break;
      case 'new': {
        if (!sel.length) { this.app.toast('Selecciona tropas primero'); return; }
        const f = this.firstFree();
        if (!f) { this.app.toast('Ya tienes 9 escuadrones'); return; }
        this.assign(f, sel);
        this.app.toast('Escuadrón ' + f + ' creado', true);
        break;
      }
      case 'auto': this.autoOrganize(); break;
      case 'editor': this.openEditor(); return;
    }
    sfx('click');
  }

  onPanelChange(e) {
    const t = e.target;
    if (t.dataset.fm) {
      const k = t.dataset.fm;
      const s = this.squads[k] || (this.squads[k] = { ids: [], name: 'Escuadrón ' + k, fm: null, fs: 1 });
      s.fm = t.value || null;
      const ids = this.aliveIds(k);
      if (ids.length > 1 && s.fm) {
        // reagrupar el escuadrón ya
        let x = 0, z = 0, sx = 0, sz = 0;
        for (const id of ids) { const u = this.world.ents.get(id); x += u.rx; z += u.rz; sx += Math.cos(u.rf || 0); sz += Math.sin(u.rf || 0); }
        this.app.cmd({ k: 'move', ids, x: x / ids.length, z: z / ids.length, face: Math.atan2(sz, sx), ...this.formPayload(ids.length ? ids : []) });
      }
      sfx('click');
    } else if (t.classList.contains('nm')) {
      const k = t.dataset.k;
      const s = this.squads[k] || (this.squads[k] = { ids: [], name: '', fm: null, fs: 1 });
      s.name = t.value.trim().slice(0, 24) || 'Escuadrón ' + k;
    }
  }

  // ---------------- editor de formaciones ----------------
  openEditor(initial) {
    if (this.editor) return;
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    const N = CUSTOM_GRID;
    const st = { cells: initial?.cells ? initial.cells.map((c) => [...c]) : [], mirror: true, name: initial?.name || '', fs: initial?.fs || 1, id: initial?.id || null, paint: 0 };
    bg.innerHTML = `<div class="formed glass" role="dialog" aria-label="Editor de formaciones">
      <header><h3>Plano de formación</h3><button class="btn small ghost" data-act="close">Cerrar</button></header>
      <div class="formed-body">
        <div class="board-wrap">
          <div class="front">▲ Frente · hacia donde marchan</div>
          <div class="board" style="--n:${N}">${Array.from({ length: N * N }, (_, i) => `<i data-i="${i}"></i>`).join('')}</div>
          <p class="tip">Clic o arrastra para poner huecos · clic derecho para quitarlos. El número es el orden: los primeros huecos se dan a la primera línea (cuerpo a cuerpo) y los últimos a tiradores y apoyo.</p>
        </div>
        <div class="side">
          <label>Nombre <input type="text" id="fe-name" maxlength="24" placeholder="Mi formación"></label>
          <label class="opt"><input type="checkbox" id="fe-mirror"> Simétrica (pinta también el lado opuesto)</label>
          <label>Separación <input type="range" id="fe-fs" min="0.8" max="2" step="0.1"><span id="fe-fsv"></span></label>
          <div class="count" id="fe-count"></div>
          <div class="presets"><span>Partir de:</span>${FORMATION_KEYS.map((k) => `<button class="btn small ghost" data-pre="${k}">${FORMATIONS[k].name}</button>`).join('')}</div>
          <div class="row"><button class="btn small ghost" data-act="clear">Vaciar plano</button><button class="btn small primary" data-act="save">Guardar</button></div>
          <div class="row"><button class="btn small" data-act="apply">Guardar y usar con la selección</button></div>
          <h4>Tus formaciones</h4>
          <div class="saved" id="fe-saved"></div>
        </div>
      </div>
    </div>`;
    this.app.layer.appendChild(bg);
    this.app.modal = { close: () => { bg.remove(); this.editor = null; }, el: bg };
    this.editor = bg;
    const board = bg.querySelector('.board');
    const $ = (s) => bg.querySelector(s);
    $('#fe-name').value = st.name;
    $('#fe-mirror').checked = st.mirror;
    $('#fe-fs').value = st.fs;
    const draw = () => {
      const order = new Map(st.cells.map(([x, z], i) => [z * N + x, i + 1]));
      board.querySelectorAll('i').forEach((c) => {
        const i = +c.dataset.i, o = order.get(i);
        c.className = o ? 'on' : '';
        c.textContent = o && o <= 99 ? o : '';
        c.style.setProperty('--h', o ? Math.min(1, o / Math.max(8, st.cells.length)) : 0);
      });
      $('#fe-count').innerHTML = `<b>${st.cells.length}</b> huecos · si tienes más tropas, el resto forma filas detrás`;
      $('#fe-fsv').textContent = ' ×' + (+st.fs).toFixed(1);
      const saved = loadCustomFormations();
      $('#fe-saved').innerHTML = saved.length ? saved.map((f) => `<div class="sv"><button class="btn small ghost" data-load="${f.id}">${esc(f.name)} <small>${f.cells.length}</small></button><button class="btn small ghost" data-del="${f.id}" aria-label="Borrar ${esc(f.name)}">✕</button></div>`).join('') : '<em>Aún no has guardado ninguna.</em>';
    };
    const has = (x, z) => st.cells.findIndex(([a, b]) => a === x && b === z);
    const setCell = (x, z, on) => {
      const pts = [[x, z]];
      if (st.mirror && x !== N - 1 - x) pts.push([N - 1 - x, z]);
      for (const [px, pz] of pts) {
        const i = has(px, pz);
        if (on && i < 0) st.cells.push([px, pz]);
        if (!on && i >= 0) st.cells.splice(i, 1);
      }
    };
    const cellAt = (e) => { const c = e.target.closest('[data-i]'); if (!c) return null; const i = +c.dataset.i; return [i % N, (i / N) | 0]; };
    board.addEventListener('contextmenu', (e) => e.preventDefault());
    board.addEventListener('pointerdown', (e) => {
      const p = cellAt(e); if (!p) return;
      st.paint = e.button === 2 ? -1 : 1;
      setCell(p[0], p[1], st.paint > 0); draw();
      board.setPointerCapture?.(e.pointerId);
    });
    board.addEventListener('pointermove', (e) => {
      if (!st.paint) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const c = el?.closest?.('[data-i]'); if (!c || !board.contains(c)) return;
      const i = +c.dataset.i; setCell(i % N, (i / N) | 0, st.paint > 0); draw();
    });
    window.addEventListener('pointerup', () => (st.paint = 0));
    $('#fe-mirror').onchange = (e) => (st.mirror = e.target.checked);
    $('#fe-fs').oninput = (e) => { st.fs = +e.target.value; draw(); };
    $('#fe-name').addEventListener('keydown', (e) => e.stopPropagation());
    const save = () => {
      if (!st.cells.length) { this.app.toast('Pinta al menos un hueco'); return null; }
      const list = loadCustomFormations();
      const name = $('#fe-name').value.trim().slice(0, 24) || 'Formación ' + (list.length + 1);
      const id = st.id || Math.random().toString(36).slice(2, 8);
      const f = { id, name, cells: st.cells.slice(0, 120), fs: st.fs };
      const i = list.findIndex((x) => x.id === id);
      if (i >= 0) list[i] = f; else list.push(f);
      saveCustomFormations(list);
      st.id = id;
      this.app.toast('Formación "' + name + '" guardada', true);
      sfx('research');
      draw(); this.refresh();
      return f;
    };
    bg.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'close') { this.app.closeModal(); return; }
      if (b.dataset.act === 'clear') { st.cells = []; draw(); return; }
      if (b.dataset.act === 'save') { save(); return; }
      if (b.dataset.act === 'apply') {
        const f = save(); if (!f) return;
        const ids = [...this.app.input.selected].filter((id) => this.world.ents.get(id)?.kind === 'u' && this.world.ents.get(id).owner === this.world.me);
        this.app.closeModal();
        if (ids.length > 1) this.setFormation(ids, 'custom:' + f.id);
        else this.app.toast('Selecciona tropas para usar la formación', true);
        return;
      }
      if (b.dataset.pre) {
        // convertir una predefinida en celdas del plano
        const slots = presetSlots(b.dataset.pre, 24);
        const mid = (N - 1) / 2;
        st.cells = [];
        for (const s of slots) {
          const x = Math.round(mid + s.r), z = Math.round(s.b + (b.dataset.pre === 'circulo' ? 4 : 0));
          if (x >= 0 && x < N && z >= 0 && z < N && has(x, z) < 0) st.cells.push([x, z]);
        }
        st.name = st.name || FORMATIONS[b.dataset.pre].name + ' (mía)';
        $('#fe-name').value = st.name;
        draw();
        return;
      }
      if (b.dataset.load) { const f = loadCustomFormations().find((x) => x.id === b.dataset.load); if (f) { st.cells = f.cells.map((c) => [...c]); st.name = f.name; st.fs = f.fs || 1; st.id = f.id; $('#fe-name').value = f.name; $('#fe-fs').value = st.fs; draw(); } return; }
      if (b.dataset.del) { saveCustomFormations(loadCustomFormations().filter((x) => x.id !== b.dataset.del)); if (st.id === b.dataset.del) st.id = null; draw(); this.refresh(); }
    });
    bg.addEventListener('pointerdown', (e) => { if (e.target === bg) this.app.closeModal(); });
    draw();
  }
}

export { unitRank };
