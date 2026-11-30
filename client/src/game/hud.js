// =====================================================================
//  HUD de partida
// =====================================================================
import {
  UNITS, RESEARCH, FACTIONS, MODES, PLAYER_COLORS, FACTION_BUILDINGS, RES, FARO, ABILITIES, TRADE, HERO_XP, ATK_TYPES, ARMOR_TYPES, counterText,
  buildingDef, buildingName, trainList, fmtCost, fmtTime, canAfford, heroLevel, LINE_BUILDINGS, DEMOLISH_REFUND,
} from '../../../shared/defs.js';
import { FORMATIONS, FORMATION_KEYS } from '../../../shared/formations.js';
import { loadCustomFormations, formationLabel } from './army.js';
import { settings } from './scene.js';
import { sfx } from './audio.js';

export const ICON = {
  eter: '<svg viewBox="0 0 24 24"><path d="M12 2l5 8-5 12-5-12z" fill="#6ff0e6"/><path d="M12 2l5 8h-10z" fill="#bffaf5"/></svg>',
  mineral: '<svg viewBox="0 0 24 24"><path d="M4 16l4-9 6-2 6 7-3 8H7z" fill="#7c7590"/><path d="M9 9l3-5 2 6z" fill="#c9b4ff"/><path d="M15 12l3-4 1 5z" fill="#b9a3ff"/></svg>',
  pop: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="4" fill="#eef1f7"/><path d="M4 21c0-5 4-8 8-8s8 3 8 8z" fill="#eef1f7"/></svg>',
  era: '<svg viewBox="0 0 24 24"><path d="M3 20h18M5 20V9M10 20V9M14 20V9M19 20V9M2 9l10-6 10 6z" stroke="#d8b46a" stroke-width="2" fill="none"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" stroke="#eef1f7" stroke-width="2" fill="none"/><path d="M12 7v5l3 3" stroke="#eef1f7" stroke-width="2" fill="none"/></svg>',
  drift: '<svg viewBox="0 0 24 24"><path d="M2 9c3-3 6 3 10 0s7 3 10 0M2 15c3-3 6 3 10 0s7 3 10 0" stroke="#6ff0e6" stroke-width="2" fill="none"/></svg>',
  faro: '<svg viewBox="0 0 24 24"><path d="M9 22l1-12h4l1 12z" fill="#b5aebe"/><path d="M8 10h8l-1-3H9z" fill="#d8b46a"/><circle cx="12" cy="5" r="2.5" fill="#fff"/></svg>',
  move: '<svg viewBox="0 0 24 24"><path d="M12 3l4 5h-3v8h-2V8H8z M4 20h16" stroke="currentColor" stroke-width="2" fill="currentColor"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
  hold: '<svg viewBox="0 0 24 24"><path d="M12 2l8 4v6c0 5-4 9-8 10-4-1-8-5-8-10V6z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 12h8" stroke="currentColor" stroke-width="2"/></svg>',
  attack: '<svg viewBox="0 0 24 24"><path d="M4 20l9-9M14 4l6 0 0 6-9 9-6-6z" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  build: '<svg viewBox="0 0 24 24"><path d="M3 21h18M5 21V11l7-6 7 6v10M10 21v-6h4v6" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  bridge: '<svg viewBox="0 0 24 24"><path d="M2 16h20M4 16V9M20 16V9M4 9c4 4 12 4 16 0M8 16v-3M12 16v-2M16 16v-3" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  ret: '<svg viewBox="0 0 24 24"><path d="M9 14l-5-5 5-5M4 9h10a6 6 0 010 12h-3" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  diplo: '<svg viewBox="0 0 24 24"><path d="M3 12l4-4 5 3 5-3 4 4-5 5-4-2-4 2z M7 8l5 7M17 8l-5 7" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>',
  patrol: '<svg viewBox="0 0 24 24"><path d="M4 8h13l-3-3M20 16H7l3 3" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  rally: '<svg viewBox="0 0 24 24"><path d="M6 22V3M6 4h12l-3 4 3 4H6" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2.5" fill="none"/></svg>',
  cancel: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5"/></svg>',
  worker: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="3.5" fill="currentColor"/><path d="M5 21c0-4 3-7 7-7s7 3 7 7z" fill="currentColor"/><path d="M17 3l4 4" stroke="currentColor" stroke-width="2"/></svg>',
  score: '<svg viewBox="0 0 24 24"><path d="M5 20V10M12 20V4M19 20v-7" stroke="currentColor" stroke-width="3"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" fill="none"/><path d="M9.5 9.5a2.5 2.5 0 115 0c0 2-2.5 2-2.5 4M12 17v.5" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.2"/></svg>',
  research: '<svg viewBox="0 0 24 24"><path d="M9 3h6M10 3v6l-5 10a2 2 0 002 3h10a2 2 0 002-3l-5-10V3" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  army: '<svg viewBox="0 0 24 24"><path d="M4 20l6-6M14 4h6v6l-8 8-4-4z" stroke="currentColor" stroke-width="2" fill="none"/><path d="M3 4l5 5M3 9V4h5" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  formation: '<svg viewBox="0 0 24 24"><g fill="currentColor"><circle cx="5" cy="6" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="8.5" cy="12" r="2"/><circle cx="15.5" cy="12" r="2"/><circle cx="12" cy="18" r="2"/></g></svg>',
  demolish: '<svg viewBox="0 0 24 24"><path d="M4 20h16M6 20v-6l4-3 4 3v6M14 9l5-5M16 4h3v3" stroke="currentColor" stroke-width="2" fill="none"/><path d="M8 7l1-2M11 6V3" stroke="currentColor" stroke-width="1.6"/></svg>',
  gateAuto: '<svg viewBox="0 0 24 24"><path d="M4 21V5h16v16M4 21h16" stroke="currentColor" stroke-width="2" fill="none"/><path d="M8 15l4-6 4 6" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  gateOpen: '<svg viewBox="0 0 24 24"><path d="M4 21V5M20 21V5M4 5h16" stroke="currentColor" stroke-width="2" fill="none"/><path d="M4 21l9-3h7" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  gateClosed: '<svg viewBox="0 0 24 24"><path d="M4 21V5h16v16z" stroke="currentColor" stroke-width="2" fill="none"/><path d="M8 5v16M12 5v16M16 5v16M4 12h16" stroke="currentColor" stroke-width="1.5"/></svg>',
};
const ERA_ICON = (n) => `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="19" fill="none" stroke="#d8b46a" stroke-width="2.5"/><text x="24" y="31" font-size="20" font-family="Josefin Sans" font-weight="700" fill="#d8b46a" text-anchor="middle">${'I'.repeat(n)}</text></svg>`;
const UPG_PATH = {
  weapons: 'M10 38l18-18M24 10h14v14L20 42l-12-12z',
  armor: 'M24 6l14 6v10c0 9-6 16-14 19-8-3-14-10-14-19V12z',
  gather: 'M8 40l16-16M22 12l8-6 12 12-6 8zM28 18l6 6',
  special: 'M24 5l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z',
};
const UPG_ICON = (kind, n) => `<svg viewBox="0 0 48 48"><path d="${UPG_PATH[kind]}" fill="none" stroke="#eef1f7" stroke-width="2.5" stroke-linejoin="round"/><text x="36" y="44" font-size="14" font-weight="700" fill="#d8b46a">${'I'.repeat(n)}</text></svg>`;
const TRADE_ICON = (from) => `<svg viewBox="0 0 48 48"><path d="M8 18h26l-6-6M40 30H14l6 6" fill="none" stroke="#eef1f7" stroke-width="2.5"/><circle cx="10" cy="${from === 'e' ? 18 : 30}" r="5" fill="#6ff0e6"/><circle cx="38" cy="${from === 'e' ? 30 : 18}" r="5" fill="#b9a3ff"/></svg>`;
const AB_GLYPH = {
  shield: ['M24 6l14 6v10c0 9-6 16-14 19-8-3-14-10-14-19V12z', '#6fb6ff'],
  formation: ['M24 6l14 6v10c0 9-6 16-14 19-8-3-14-10-14-19V12zM16 22h16', '#6fb6ff'],
  fortify: ['M8 40V18l8-6 8 6 8-6 8 6v22zM20 40v-9h8v9', '#6fb6ff'],
  overdrive: ['M26 4L12 28h11l-3 16 16-24H25z', '#ff8a5a'],
  frenzy: ['M10 38L38 10M14 10l24 28M24 4v8M24 36v8', '#ff8a5a'],
  warcry: ['M10 20v8l8 2 12 10V8L18 18zM36 16c3 3 3 13 0 16M40 12c5 5 5 19 0 24', '#ff8a5a'],
  siege: ['M6 30h26l10-8M12 30v8h18v-8M18 24l4-8', '#9be36f'],
  root: ['M24 6v20M24 26l-10 14M24 26l10 14M24 26v16M14 16l10 6 10-6', '#9be36f'],
  entangle: ['M8 40c6-10 10-20 16-30 6 10 10 20 16 30M16 32h16', '#9be36f'],
  barrage: ['M24 8v6M24 34v6M8 24h6M34 24h6M13 13l4 4M31 31l4 4M35 13l-4 4M17 31l-4 4M24 24m-6 0a6 6 0 1012 0a6 6 0 10-12 0', '#ffb347'],
  bombs: ['M20 18a10 10 0 1014 4M30 12l4-4M34 8l4 2', '#ffb347'],
  grenade: ['M18 18a10 10 0 1014 4M28 12l6-6M36 4v6', '#ffb347'],
  volley: ['M10 10l10 10M20 6l10 10M30 4l10 10M14 26l-4 14M24 24l-2 16M34 24l2 16', '#f4ecd8'],
  spores: ['M24 24m-10 0a10 10 0 1020 0a10 10 0 10-20 0M14 12a3 3 0 106 0M32 10a3 3 0 106 0M36 34a3 3 0 106 0', '#c07bff'],
  storm: ['M12 22a8 8 0 0116-6 7 7 0 0110 8H12zM22 26l-4 10h6l-3 8', '#bff4ff'],
  smite: ['M26 4L14 26h10l-4 18 14-24H24z', '#ffe7a0'],
  pounce: ['M8 36c8-2 14-10 18-22M26 14l-8 2M26 14l2 8M34 30l6 6', '#ffd9a0'],
  dive: ['M38 8L14 32M14 32l2-10M14 32l10-2M10 40h28', '#ffd9a0'],
  bloom: ['M24 24m-4 0a4 4 0 108 0a4 4 0 10-8 0M24 8c4 6 4 8 0 12-4-4-4-6 0-12M24 40c4-6 4-8 0-12-4 4-4 6 0 12M8 24c6-4 8-4 12 0-4 4-6 4-12 0M40 24c-6-4-8-4-12 0 4 4 6 4 12 0', '#9ff0a0'],
  light: ['M24 24m-6 0a6 6 0 1012 0a6 6 0 10-12 0M24 4v8M24 36v8M4 24h8M36 24h8M10 10l6 6M32 32l6 6M38 10l-6 6M16 32l-6 6', '#ffe7a0'],
  eye: ['M4 24c8-12 32-12 40 0-8 12-32 12-40 0zM24 24m-5 0a5 5 0 1010 0a5 5 0 10-10 0', '#7ff6ee'],
};
const AB_ICON = (k) => { const [d, c] = AB_GLYPH[k] || AB_GLYPH.light; return `<svg viewBox="0 0 48 48"><path d="${d}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`; };

const ROMAN = ['', 'I', 'II', 'III'];
export function counterHtml(d) {
  if (!d.attack && !d.armorType) return '';
  const ct = d.attack ? counterText(d.atkType) : { strong: [], weak: [] };
  let h = `<div class="counter">`;
  if (d.attack) h += `Ataque <b>${ATK_TYPES[d.atkType].name.toLowerCase()}</b> · `;
  h += `Armadura <b>${ARMOR_TYPES[d.armorType]?.name.toLowerCase() || 'ligera'}</b>`;
  if (ct.strong.length) h += `<br><span class="s">Fuerte contra:</span> ${ct.strong.join(', ')}`;
  if (ct.weak.length) h += `<br><span class="w">Débil contra:</span> ${ct.weak.join(', ')}`;
  if (d.attack && !d.attack.air) h += `<br><span class="w">No puede atacar a unidades aéreas</span>`;
  return h + '</div>';
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Hud {
  constructor(app, root) {
    this.app = app; this.w = app.world; this.icons = app.icons;
    this.sub = null;
    this.stances = new Map();
    this.tips = [];
    this.cells = [];
    this.lastCardSig = '';
    this.lastSelSig = '';
    this.alerts = [];
    const el = (this.el = document.createElement('div'));
    el.className = 'hud';
    const mode = MODES[this.w.init.mode];
    el.innerHTML = `
      <div class="topbar glass">
        <div class="cell" data-tip="eter">${ICON.eter.replace('<svg', '<svg class="ic"')}<span id="h-e">0</span></div>
        <div class="cell" data-tip="mineral">${ICON.mineral.replace('<svg', '<svg class="ic"')}<span id="h-m">0</span></div>
        <div class="cell" data-tip="pop">${ICON.pop.replace('<svg', '<svg class="ic"')}<span id="h-pop">0/0</span></div>
        <div class="cell" data-tip="era">${ICON.era.replace('<svg', '<svg class="ic"')}<span id="h-era">Era I</span></div>
        <div class="cell" data-tip="time">${ICON.clock.replace('<svg', '<svg class="ic"')}<span id="h-time">0:00</span></div>
        <div class="cell" data-tip="drift">${ICON.drift.replace('<svg', '<svg class="ic"')}<span id="h-drift"></span></div>
        <div class="cell" data-tip="faros">${ICON.faro.replace('<svg', '<svg class="ic"')}<span class="faro-dots" id="h-faros"></span><span id="h-fh" class="lbl"></span></div>
      </div>
      <div class="banner glass" id="h-banner" style="opacity:0"></div>
      <div class="breath glass" id="h-breath" style="display:none"></div>
      <div class="top-right">
        <button class="icon-btn" id="h-idle" data-tip="idle" aria-label="Obreros ociosos" style="width:auto;padding:0 10px;gap:6px;display:flex">${ICON.worker}<b id="h-idlen">0</b></button>
        <button class="icon-btn" id="h-army" data-tip="army" aria-label="Ejército">${ICON.army}</button>
        <button class="icon-btn" id="h-diplo" data-tip="diplo" aria-label="Diplomacia">${ICON.diplo}</button>
        <button class="icon-btn" id="h-score" data-tip="score" aria-label="Marcador">${ICON.score}</button>
        <button class="icon-btn" id="h-help" data-tip="help" aria-label="Ayuda">${ICON.help}</button>
        <button class="icon-btn" id="h-menu" data-tip="menu" aria-label="Menú">${ICON.menu}</button>
      </div>
      <div class="guide glass" id="h-guide"></div>
      <div class="notes" id="h-notes"></div>
      <div class="bottom">
        <div class="minimap glass"><canvas id="h-mini" width="440" height="440"></canvas></div>
        <div class="sel glass empty" id="h-sel"></div>
        <div class="cmds glass" id="h-cmds"></div>
      </div>`;
    root.appendChild(el);
    this.$ = (id) => el.querySelector('#' + id);
    this.tt = document.getElementById('tooltip');
    this.topTips = {
      eter: '<h4>Éter</h4><p>El recurso principal. Sale de los cristales azules. Lo usan casi todas las unidades. Los Faros capturados también dan Éter.</p>',
      mineral: '<h4>Mineral</h4><p>Sale de las vetas de roca violeta. Se usa sobre todo para edificios, puentes y unidades avanzadas.</p>',
      pop: '<h4>Población</h4><p>Unidades actuales / máximo. Construye más ' + esc(buildingName(this.w.faction, 'house')) + ' para subir el máximo (límite de esta partida: ' + (this.w.init.popLimit || mode.popCap) + ').</p>',
      era: '<h4>Era</h4><p>Avanza de Era desde tu Núcleo para desbloquear unidades y edificios más potentes.</p>',
      time: '<h4>Tiempo</h4><p>' + (mode.duration ? 'Al llegar a ' + fmtTime(mode.duration) + ' gana el equipo con más Gloria.' : 'Modo sin límite de tiempo.') + '</p>',
      drift: '<h4>La Deriva</h4><p>Las islas errantes giran alrededor del centro. Mientras están <b>ancladas</b>, unas rampas brillantes las conectan con las islas vecinas. Cuando empiezan a <b>derivar</b> las rampas desaparecen: lo que haya encima cae al abismo, y lo que esté sobre la isla viaja con ella.</p>',
      faros: '<h4>Faros</h4><p>Cada Faro capturado da <b>Éter y Mineral</b> sin parar (el Gran Faro del centro, el doble) y cada ' + FARO.condenseEvery + ' s condensa a su lado un <b>cristal rico</b> que tus obreros pueden recoger. Se capturan con tropas cerca y sin enemigos.' + (this.w.init.opts?.faros ? ' En esta partida también dan la victoria: domina ' + this.w.init.faroNeed + ' Faros durante ' + fmtTime(mode.faroHold) + '.' : ' En esta partida no dan la victoria: solo gana el último en pie.') + '</p>',
      idle: '<h4>Obreros ociosos</h4><p>Obreros sin nada que hacer. Clic (o tecla <span class="kbd">I</span>) para seleccionar uno.</p>',
      army: '<h4>Ejército</h4><p>Escuadrones con nombre y formación, organización automática por funciones y editor de formaciones. Tecla <span class="kbd">F3</span>.</p>',
      diplo: '<h4>Diplomacia</h4><p>Mira quién es aliado o enemigo, propón o acepta pactos, rómpelos y envía recursos a tus aliados. Alt + clic (o G) en el mapa manda una señal a tu equipo.</p>',
      score: '<h4>Marcador</h4><p>Gloria por equipo y estado de los jugadores. Mantén pulsado <span class="kbd">Tab</span>.</p>',
      help: '<h4>Cómo se juega</h4><p>Manual completo. Tecla <span class="kbd">F1</span>.</p>',
      menu: '<h4>Menú</h4><p>Opciones, rendirse o salir. Tecla <span class="kbd">F10</span>.</p>',
    };
    // eventos
    el.addEventListener('mouseover', (e) => {
      const t = e.target.closest('[data-tip],[data-ci]');
      if (!t) return;
      if (t.dataset.ci !== undefined) { const c = this.cells[+t.dataset.ci]; if (c) this.showTip(this.cellTip(c), t); }
      else if (this.topTips[t.dataset.tip]) this.showTip(this.topTips[t.dataset.tip], t);
    });
    el.addEventListener('mouseout', (e) => { if (e.target.closest('[data-tip],[data-ci]')) this.hideTip(); });
    this.$('h-cmds').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ci]'); if (!b) return;
      const c = this.cells[+b.dataset.ci]; if (c) this.exec(c, e.shiftKey);
    });
    this.$('h-idle').onclick = () => app.selectIdleWorker();
    this.$('h-army').onclick = () => app.army.toggle();
    this.$('h-score').onclick = () => app.toggleScore();
    this.$('h-diplo').onclick = () => app.openDiplomacy();
    this.$('h-help').onclick = () => app.openHelp();
    this.$('h-menu').onclick = () => app.openMenu();
    this.$('h-sel').addEventListener('click', (e) => {
      const u = e.target.closest('[data-id]');
      if (u) {
        const id = +u.dataset.id;
        if (e.shiftKey) { app.input.selected.delete(id); app.onSelection(); }
        else app.input.select([id]);
        return;
      }
      const q = e.target.closest('[data-q]');
      if (q) { app.cmd({ k: 'cancel', bid: +q.dataset.b, idx: +q.dataset.q }); sfx('click'); }
    });
    // minimapa
    const mini = this.$('h-mini');
    const miniPos = (e) => { const r = mini.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * this.w.S, ((e.clientY - r.top) / r.height) * this.w.S]; };
    let miniDrag = false;
    mini.addEventListener('pointerdown', (e) => {
      const [x, z] = miniPos(e);
      if (e.button === 0) { miniDrag = true; app.input.camera.jump(x, z); mini.setPointerCapture(e.pointerId); }
      else if (e.button === 2) {
        const units = app.input.myUnits();
        if (units.length) { const ids = units.map((u) => u.id); app.cmd({ k: 'move', ids, x, z, q: e.shiftKey, ...app.army.formPayload(ids) }); sfx('move'); }
      }
    });
    mini.addEventListener('pointermove', (e) => { if (miniDrag) { const [x, z] = miniPos(e); app.input.camera.jump(x, z); } });
    mini.addEventListener('pointerup', () => (miniDrag = false));
    mini.addEventListener('contextmenu', (e) => e.preventDefault());
    this.acc = 1;
  }

  dispose() { this.el.remove(); this.hideTip(); }

  // ---------------- tooltips ----------------
  showTip(html, anchor) {
    const tt = this.tt;
    tt.innerHTML = html;
    tt.classList.add('on');
    const r = anchor.getBoundingClientRect();
    const tw = tt.offsetWidth, th = tt.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 8;
    if (y < 6) y = r.bottom + 8;
    x = Math.max(6, Math.min(innerWidth - tw - 6, x));
    tt.style.left = x + 'px'; tt.style.top = y + 'px';
  }
  hideTip() { this.tt.classList.remove('on'); }
  cursorTip(text, bad) {
    if (!text) { if (this._ct) { this._ct = null; this.hideTip(); } return; }
    if (this._ct !== text) {
      this._ct = text;
      this.tt.innerHTML = `<p style="margin:0;color:${bad ? '#ff9b91' : '#eef1f7'}">${esc(text)}</p>`;
      this.tt.classList.add('on');
    }
    const m = this.app.input.mouse;
    this.tt.style.left = Math.min(innerWidth - this.tt.offsetWidth - 6, m.x + 18) + 'px';
    this.tt.style.top = m.y + 22 + 'px';
  }

  cellTip(c) {
    const r = this.w.res;
    let h = `<h4>${esc(c.title)} ${c.key ? `<span class="hk">[${c.key.toUpperCase()}]</span>` : ''}</h4>`;
    if (c.cost) {
      const pe = r.e < c.cost.e ? 'bad' : 'e', pm = r.m < c.cost.m ? 'bad' : 'm';
      const have = (need, cur) => `<small class="have">tienes ${Math.floor(cur)}${cur < need ? ` · faltan ${Math.ceil(need - cur)}` : ''}</small>`;
      h += '<div class="cost">';
      if (c.cost.e) h += `<span class="${pe}">${c.cost.e} Éter ${have(c.cost.e, r.e)}</span>`;
      if (c.cost.m) h += `<span class="${pm}">${c.cost.m} Mineral ${have(c.cost.m, r.m)}</span>`;
      if (c.pop) { const free = r.popCap - r.pop; h += `<span class="${free < c.pop ? 'bad' : 't'}">${c.pop} pob. <small class="have">libre ${Math.max(0, free)}</small></span>`; }
      if (c.time) h += `<span class="t">${Math.round(c.time)} s</span>`;
      h += '</div>';
    }
    if (c.desc) h += `<p>${c.desc}</p>`;
    if (c.stats) h += `<p style="color:#b9c1d9">${c.stats}</p>`;
    if (c.counter) h += c.counter;
    if (c.req) h += `<div class="req">${esc(c.req)}</div>`;
    return h;
  }

  // ---------------- notificaciones ----------------
  note(text, lvl = 'info', x, z) {
    const box = this.$('h-notes');
    const d = document.createElement('div');
    d.className = 'note ' + lvl + (x !== undefined ? ' click' : '');
    d.textContent = text;
    if (x !== undefined) d.onclick = () => this.app.input.camera.moveTo(x, z);
    box.prepend(d);
    while (box.children.length > 7) box.lastChild.remove();
    setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 700); }, lvl === 'chat' ? 12000 : 7000);
  }
  banner(html, ms = 4000, warn = false) {
    const b = this.$('h-banner');
    b.innerHTML = html;
    b.className = 'banner glass' + (warn ? ' warn' : '');
    b.style.opacity = '1';
    clearTimeout(this._bt);
    this._bt = setTimeout(() => (b.style.opacity = '0'), ms);
  }

  // ---------------- tarjeta de órdenes ----------------
  back() { this.sub = null; this.refreshCard(); sfx('click'); }

  buildCard() {
    const W = this.w, app = this.app, inp = app.input, r = W.res, fac = W.faction;
    const units = inp.myUnits(), blds = inp.myBuildings();
    const cells = new Array(15).fill(null);
    const mode = inp.mode;
    if (units.length && this.sub === 'build') {
      const keys = 'qwertasdfgzxcv';
      FACTION_BUILDINGS[fac].forEach((k, i) => {
        const d = buildingDef(fac, k);
        let req = null;
        if (d.era > r.era) req = 'Requiere Era ' + ROMAN[d.era];
        else if (d.req && !W.myBuilt(d.req)) req = 'Requiere ' + buildingName(fac, d.req) + ' terminado';
        const trains = trainList(fac, k).map((u) => UNITS[u].name);
        const line = LINE_BUILDINGS.has(k);
        cells[i] = {
          key: keys[i], img: this.icons['b_' + fac + '_' + k], title: buildingName(fac, k), cost: d.cost, time: d.time / MODES[W.init.mode].buildMult,
          desc: esc(d.desc) + (trains.length ? '<br><b>Entrena:</b> ' + trains.join(', ') : ''), stats: line ? `Por tramo · Vida ${d.hp}` : `Tamaño ${d.size}×${d.size} · Vida ${d.hp}${d.pop ? ' · +' + d.pop + ' población' : ''}`,
          req, dis: !!req, poor: !canAfford(r, d.cost), active: (mode?.type === 'place' && mode.b === k) || (line && mode?.type === 'walls' && (mode.b || 'wall') === k),
          run: () => { inp.setMode(line ? { type: 'walls', b: k, start: null } : { type: 'place', b: k }); },
        };
      });
      cells[14] = { key: 'escape', label: 'Esc', svg: ICON.back, title: 'Volver', desc: 'Vuelve a las órdenes del obrero.', run: () => this.back() };
      return cells;
    }
    if (units.length && this.sub === 'form') {
      const ids = units.map((u) => u.id);
      const army = app.army;
      const sq = army.matchSelection(ids);
      const cur = sq ? army.squad(sq).fm : army.selForm?.fm || null;
      const keys = 'qwertasdfgzxc';
      const opts = [[null, 'Sin formación', 'Cada unidad va a su ritmo, en bloque. Lo de siempre.'], ...FORMATION_KEYS.map((k) => [k, FORMATIONS[k].name, FORMATIONS[k].desc])];
      for (const f of loadCustomFormations().slice(0, keys.length - opts.length)) opts.push(['custom:' + f.id, f.name, 'Tu formación (' + f.cells.length + ' huecos).']);
      opts.forEach(([fm, name, desc], i) => {
        cells[i] = {
          key: keys[i], svg: ICON.formation, title: name, active: cur === fm,
          desc: esc(desc) + (fm ? '<br><span style="color:#8590b3">Las órdenes de movimiento usarán esta formación y la tropa marchará unida, al paso del más lento.' + (sq ? ' Se guarda en el escuadrón ' + sq + '.' : '') + '</span>' : ''),
          run: () => { army.setFormation(ids, fm); this.back(); },
        };
      });
      cells[13] = { key: 'v', svg: ICON.build, title: 'Editor de formaciones', desc: 'Diseña tu propia formación en un plano y guárdala.', run: () => { this.back(); army.openEditor(); } };
      cells[14] = { key: 'escape', label: 'Esc', svg: ICON.back, title: 'Volver', desc: 'Vuelve a las órdenes.', run: () => this.back() };
      return cells;
    }
    if (units.length) {
      const anyAtk = units.some((u) => u.def.attack && !u.def.worker) || units.some((u) => u.def.attack);
      const workers = units.filter((u) => u.def.worker);
      cells[0] = { key: 'm', svg: ICON.move, title: 'Mover', desc: 'Mueve las unidades ignorando a los enemigos. Atajo: clic derecho en el suelo.', active: mode?.type === 'move', run: () => inp.setMode({ type: 'move' }) };
      cells[1] = { key: 'd', svg: ICON.stop, title: 'Detener', desc: 'Cancela todas las órdenes.', run: () => { app.cmd({ k: 'stop', ids: units.map((u) => u.id) }); sfx('click'); } };
      cells[2] = { key: 'h', svg: ICON.hold, title: 'Mantener posición', desc: 'Las unidades no se moverán, pero atacarán a lo que tengan a su alcance.', run: () => { app.cmd({ k: 'hold', ids: units.map((u) => u.id) }); sfx('click'); } };
      if (anyAtk) cells[3] = { key: 'a', svg: ICON.attack, title: 'Atacar / avance de ataque', desc: 'Haz clic en el suelo: avanzan y atacan a todo enemigo que encuentren por el camino. Haz clic en un enemigo, edificio o <b>puente</b>: lo atacan.', active: mode?.type === 'amove', run: () => inp.setMode({ type: 'amove' }) };
      if (workers.length) {
        cells[5] = { key: 'b', svg: ICON.build, title: 'Construir', desc: 'Abre el menú de edificios. Después haz clic en el mapa para colocarlo.', run: () => { this.sub = 'build'; this.refreshCard(); sfx('click'); } };
        const bc = fac === 'forja' ? 4 : 8;
        cells[6] = { key: 'p', svg: ICON.bridge, title: 'Construir puente', desc: `Une dos islas sobre el abismo. Haz clic en el borde de una isla y luego en la otra orilla. Cuesta ${bc} de Mineral por casilla (máx. 16). Cualquiera puede cruzarlo, ¡incluido el enemigo! No se puede construir sobre la Corriente.`, active: mode?.type === 'bridge', run: () => inp.setMode({ type: 'bridge', start: null }) };
        if (workers.some((w) => w.carry)) cells[7] = { key: 'r', svg: ICON.ret, title: 'Entregar carga', desc: 'Los obreros llevan lo que cargan al Núcleo o Almacén más cercano.', run: () => { app.cmd({ k: 'return', ids: workers.map((w) => w.id) }); sfx('click'); } };
      }
      if (workers.length < units.length) {
        const fighters = units.filter((u) => !u.def.worker);
        const cur = this.stances.get(fighters[0].id) || 'def';
        const ST = { agr: ['Agresiva', 'Persiguen a los enemigos lejos y buscan pelea en todo su campo de visión.', '#ff8a5a'], def: ['Defensiva', 'Atacan a lo que se acerca, persiguen un poco y vuelven a su sitio. Es la postura por defecto.', '#6fb6ff'], hold: ['Mantener', 'No se mueven nunca por su cuenta: solo disparan a lo que esté a su alcance. Ideal para tapar un puente.', '#9be36f'] };
        const next = cur === 'agr' ? 'def' : cur === 'def' ? 'hold' : 'agr';
        cells[9] = {
          key: 'y', svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="${ST[cur][2]}" stroke-width="2.5"/><circle cx="12" cy="12" r="3" fill="${ST[cur][2]}"/></svg>`,
          title: 'Postura: ' + ST[cur][0], desc: `${ST[cur][1]}<br><span style="color:#8590b3">Pulsa para cambiar a <b>${ST[next][0]}</b>.</span>`,
          run: () => { for (const u of fighters) this.stances.set(u.id, next); app.cmd({ k: 'stance', ids: fighters.map((u) => u.id), s: next }); sfx('click'); this.refreshCard(true); },
        };
      }
      if (anyAtk && workers.length < units.length) cells[4] = { key: 't', svg: ICON.patrol, title: 'Patrullar', desc: 'Haz clic en un punto: las unidades irán y volverán sin parar, atacando a lo que encuentren.', active: mode?.type === 'patrol', run: () => inp.setMode({ type: 'patrol' }) };
      if (units.length > 1) {
        const ids = units.map((u) => u.id);
        const sq = app.army.matchSelection(ids);
        const fm = sq ? app.army.squad(sq).fm : app.army.selForm?.fm;
        cells[8] = {
          key: 'f', svg: ICON.formation, title: 'Formación: ' + formationLabel(fm),
          desc: 'Elige cómo se colocan y marchan estas tropas: línea, cuña, columna, círculo… o una tuya del editor. También puedes <b>dibujarla</b>: arrastra con el botón derecho.' + (sq ? '<br><span style="color:#8590b3">Escuadrón ' + sq + ' (' + esc(app.army.squad(sq).name) + ')</span>' : ''),
          run: () => { this.sub = 'form'; this.refreshCard(); sfx('click'); },
        };
      }
      // habilidades
      const abs = [];
      for (const u of units) for (const k of u.def.abilities || []) if (!abs.includes(k)) abs.push(k);
      const akeys = 'zxcv';
      abs.slice(0, 4).forEach((k, i) => {
        const A = ABILITIES[k];
        const owners = units.filter((u) => u.def.abilities?.includes(k));
        let best = Infinity;
        for (const u of owners) { const idx = u.def.abilities.indexOf(k); const cd = u.acd ? u.acd[idx] || 0 : 0; if (cd < best) best = cd; }
        const tgt = A.target === 'self' ? 'Se lanza al instante.' : A.target === 'point' ? 'Después haz clic en el suelo.' : 'Después haz clic en un enemigo.';
        cells[10 + i] = {
          key: akeys[i], svg: AB_ICON(k), big: true, title: A.name,
          desc: esc(A.desc) + `<br><span style="color:#8590b3">${tgt} Recarga: ${A.cd} s.${A.range ? ' Alcance: ' + A.range + '.' : ''} Lo tienen: ${[...new Set(owners.map((u) => u.def.name))].join(', ')}.</span>`,
          req: best > 0 ? 'Recargando: ' + best + ' s' : null, dis: best > 0, cd: best > 0 ? best : 0, active: mode?.type === 'ability' && mode.a === k,
          run: () => {
            if (A.target === 'self') { app.cmd({ k: 'ability', ids: owners.map((u) => u.id), a: k }); sfx('ability'); }
            else inp.setMode({ type: 'ability', a: k, target: A.target });
          },
        };
      });
      return cells;
    }
    // puente propio seleccionado: se puede demoler (¡lo que haya encima cae!)
    if (!units.length && !blds.length && inp.selected.size === 1) {
      const br = W.ents.get([...inp.selected][0]);
      if (br && br.kind === 'br' && br.owner === W.me) {
        cells[14] = this.demolishCell([br], 'el puente', 'Lo que esté encima caerá al abismo.');
        return cells;
      }
    }
    if (blds.length) {
      const b = blds[0];
      const same = blds.filter((x) => x.type === b.type);
      if (b.prog < 100) {
        const sites = blds.filter((x) => x.prog < 100);
        cells[14] = { key: 'escape', label: 'Esc', svg: ICON.cancel, title: sites.length > 1 ? 'Cancelar ' + sites.length + ' obras' : 'Cancelar construcción', desc: 'Derriba la obra y recupera el 75% del coste.', run: () => { app.cmd({ k: 'demolish', ids: sites.map((x) => x.id) }); sfx('click'); } };
        return cells;
      }
      // demoler: todos los edificios propios seleccionados del mismo tipo
      const built = same.filter((x) => x.prog >= 100);
      cells[14] = this.demolishCell(built, built.length > 1 ? built.length + ' ' + buildingName(fac, b.type) : buildingName(fac, b.type), b.type === 'core' ? '¡Cuidado! Si te quedas sin Núcleos tienes poco tiempo para levantar otro.' : '');
      if (b.def.gate) {
        const gm = b.gmode || 'auto';
        const gate = (mode, key, svg, title, desc) => ({ key, svg, title, desc, active: gm === mode, run: () => { app.cmd({ k: 'gate', ids: same.map((x) => x.id), mode }); sfx('click'); } });
        cells[0] = gate('auto', 'q', ICON.gateAuto, 'Automática', 'Se abre sola cuando llegan tus tropas y se cierra si hay enemigos cerca. Es el modo por defecto.');
        cells[1] = gate('open', 'w', ICON.gateOpen, 'Siempre abierta', 'La hoja se queda bajada: pasa cualquiera, también el enemigo.');
        cells[2] = gate('closed', 'e', ICON.gateClosed, 'Siempre cerrada', 'No pasa nadie, ni siquiera tus tropas. Útil para sellar la base durante un asedio.');
        return cells;
      }
      if (b.def.road || b.type === 'wall') return cells;
      const keys = 'qwert';
      trainList(fac, b.type).forEach((k, i) => {
        const d = UNITS[k];
        let req = null;
        if (d.era > r.era) req = 'Requiere Era ' + ROMAN[d.era];
        if (d.hero && this.heroBusy()) req = 'Ya tienes un Capitán (vivo o en entrenamiento)';
        const a = d.attack;
        const stats = d.heal ? `Vida ${d.hp} · Cura ${d.heal.amount}/s` : `Vida ${d.hp} · Daño ${a.dmg}${a.splash ? ' (área)' : ''} · Alcance ${a.range < 1 ? 'cuerpo a cuerpo' : a.range} · ${d.air ? 'Vuela' : 'Terrestre'}${a.air ? ' · Ataca al aire' : ''}`;
        cells[i] = {
          key: keys[i], img: this.icons['u_' + d.model], title: d.name, cost: d.cost, pop: d.pop, time: d.time / MODES[W.init.mode].trainMult,
          desc: `<i>${esc(d.role)}.</i> ${esc(d.desc)}`, stats, req, dis: !!req, poor: !canAfford(r, d.cost) || r.popCap - r.pop < d.pop,
          counter: counterHtml(d),
          run: () => { app.cmd({ k: 'train', bids: same.map((x) => x.id), u: k }); sfx('click'); app.guideFlag('train' + (d.worker ? 'W' : 'A')); },
        };
      });
      const rkeys = 'asdfg';
      let ri = 0;
      for (const rk in RESEARCH) {
        const R = RESEARCH[rk];
        if (R.at !== b.type || ri >= 5) continue;
        if (R.faction && R.faction !== fac) continue;
        if (r.done.has(rk)) continue;
        if (rk === 'era3' && r.era < 2 && !r.done.has('era2')) continue;
        if (R.needs && !r.done.has(R.needs)) continue;
        let req = null;
        if (R.needEra && r.era < R.needEra) req = 'Requiere Era ' + ROMAN[R.needEra];
        else if (R.era > r.era) req = 'Requiere Era ' + ROMAN[R.era];
        const researching = [...W.ents.values()].some((e) => e.kind === 'b' && e.owner === W.me && e.queue && e.queue.some((q) => q[0] === rk));
        if (researching) req = 'Investigando…';
        const svg = rk.startsWith('era') ? ERA_ICON(rk === 'era2' ? 2 : 3) : rk.startsWith('weap') || rk.startsWith('armor') ? UPG_ICON(rk.startsWith('weap') ? 'weapons' : 'armor', rk.endsWith('2') ? 2 : 1) : rk.startsWith('gather') ? UPG_ICON('gather', rk.endsWith('2') ? 2 : 1) : UPG_ICON('special', 0);
        cells[5 + ri] = {
          key: rkeys[ri], svg, big: true, title: R.name, cost: R.cost, time: R.time / MODES[W.init.mode].trainMult, desc: esc(R.desc), req, dis: !!req, poor: !canAfford(r, R.cost),
          run: () => { app.cmd({ k: 'research', bid: b.id, r: rk }); sfx('click'); },
        };
        ri++;
      }
      if (b.type === 'core') {
        cells[12] = { key: 'z', svg: TRADE_ICON('e'), big: true, title: 'Mercado: Éter → Mineral', desc: `Cambia ${TRADE.give} de Éter por ${TRADE.get} de Mineral al instante. Útil cuando te sobra uno y te falta el otro.`, poor: r.e < TRADE.give, run: () => { app.cmd({ k: 'trade', bid: b.id, dir: 'e2m' }); sfx('click'); } };
        cells[13] = { key: 'x', svg: TRADE_ICON('m'), big: true, title: 'Mercado: Mineral → Éter', desc: `Cambia ${TRADE.give} de Mineral por ${TRADE.get} de Éter al instante.`, poor: r.m < TRADE.give, run: () => { app.cmd({ k: 'trade', bid: b.id, dir: 'm2e' }); sfx('click'); } };
      }
      if (trainList(fac, b.type).length) {
        cells[10] = { key: 'y', svg: ICON.rally, title: 'Punto de reunión', desc: 'Elige dónde aparecen las unidades nuevas. Si lo pones sobre un recurso, los obreros nuevos irán a recolectarlo. Atajo: clic derecho con el edificio seleccionado.', active: mode?.type === 'rally', run: () => inp.setMode({ type: 'rally' }) };
      }
      return cells;
    }
    return cells;
  }

  // botón de demoler con confirmación (segunda pulsación en 3 s)
  demolishCell(list, what, warn) {
    const app = this.app, W = this.w;
    let back = 0;
    for (const e of list) {
      const cost = e.kind === 'br' ? { e: 0, m: 0 } : e.def.cost;
      back += Math.floor((cost.e + cost.m) * DEMOLISH_REFUND * (e.hp / e.maxHp));
    }
    const armed = this.demolishArm && performance.now() - this.demolishArm.t < 3000 && this.demolishArm.sig === list.map((e) => e.id).join(',');
    return {
      key: 'delete', label: 'Supr', svg: ICON.demolish, title: armed ? '¿Seguro? Pulsa otra vez' : 'Demoler ' + what, active: armed,
      desc: 'Derriba ' + esc(what) + ' y recuperas parte del coste (la mitad, según la vida que le quede' + (back ? ': unos ' + back + ' recursos' : '') + '). Pulsa dos veces para confirmar.' + (warn ? '<br><span style="color:#ff9b91">' + esc(warn) + '</span>' : ''),
      run: () => {
        const sig = list.map((e) => e.id).join(',');
        if (this.demolishArm && this.demolishArm.sig === sig && performance.now() - this.demolishArm.t < 3000) {
          this.demolishArm = null;
          app.cmd({ k: 'demolish', ids: list.map((e) => e.id) });
          sfx('boom', 0.4);
        } else {
          this.demolishArm = { sig, t: performance.now() };
          app.toast('Pulsa otra vez Demoler (Supr) para confirmar', true);
          sfx('click');
          setTimeout(() => this.refreshCard(true), 3050);
        }
        this.refreshCard(true);
      },
    };
  }

  heroBusy() {
    const W = this.w;
    for (const e of W.ents.values()) {
      if (e.owner !== W.me) continue;
      if (e.kind === 'u' && e.def.hero) return true;
      if (e.kind === 'b' && e.queue && e.queue.some((q) => UNITS[q[0]]?.hero)) return true;
    }
    return false;
  }

  refreshCard(force) {
    const cells = this.buildCard();
    const sig = cells.map((c) => c ? c.title + (c.dis ? 1 : 0) + (c.poor ? 1 : 0) + (c.active ? 1 : 0) + (c.req || '') : '-').join('|');
    if (!force && sig === this.lastCardSig) { this.cells = cells; return; }
    this.lastCardSig = sig;
    this.cells = cells;
    this.$('h-cmds').innerHTML = cells.map((c, i) => {
      if (!c) return '<div></div>';
      const inner = c.img ? `<img src="${c.img}" alt="">` : c.big ? c.svg.replace('<svg', '<svg style="width:40px;height:40px"') : c.svg;
      const hk = c.label || (c.key ? c.key.toUpperCase() : '');
      return `<button class="cmd${c.dis ? ' dis' : ''}${c.poor && !c.dis ? ' poor' : ''}${c.active ? ' active' : ''}" data-ci="${i}" aria-label="${esc(c.title)}">${inner}<span class="hk">${hk}</span>${c.cd ? `<span class="cdn">${c.cd}</span>` : ''}</button>`;
    }).join('');
  }

  exec(c, shift) {
    if (c.dis) { this.app.toast(c.req || 'No disponible'); sfx('err'); return; }
    c.run(shift);
  }

  onKey(k, e) {
    for (const c of this.cells) {
      if (!c || c.key !== k) continue;
      if (k === 'escape') { c.run(); return true; }
      this.exec(c, e.shiftKey);
      return true;
    }
    return false;
  }

  xpBar(lvl) {
    const xp = this.w.res.heroXp || 0;
    if (lvl >= HERO_XP.length) return '<div class="stats"><span style="color:#ffd36b">Nivel máximo</span></div>';
    const a = HERO_XP[lvl - 1], b = HERO_XP[lvl];
    const f = Math.max(0, Math.min(1, (xp - a) / (b - a)));
    return `<div class="hpbar" style="height:5px;margin-top:6px"><i style="width:${f * 100}%;background:#ffd36b"></i></div><div class="stats"><span>Experiencia ${Math.floor(xp)} / ${b} para el nivel ${lvl + 1}</span></div>`;
  }

  // ---------------- panel de selección ----------------
  refreshSel() {
    const W = this.w, inp = this.app.input;
    const box = this.$('h-sel');
    const ents = [...inp.selected].map((id) => W.ents.get(id)).filter(Boolean);
    if (!ents.length) {
      if (this.lastSelSig !== 'none') {
        this.lastSelSig = 'none';
        box.className = 'sel glass empty';
        box.innerHTML = '<div style="max-width:56ch;line-height:1.6">Selecciona con <b>clic izquierdo</b> o arrastrando un recuadro. Da órdenes con <b>clic derecho</b>.<br>¿Perdido? Pulsa <span class="kbd">F1</span> para ver la ayuda.</div>';
      }
      return;
    }
    box.className = 'sel glass';
    if (ents.length > 1) {
      const sig = 'm' + ents.map((e) => e.id + ':' + Math.round((e.hp / e.maxHp) * 20)).join(',');
      if (sig === this.lastSelSig) return;
      this.lastSelSig = sig;
      const groups = new Map();
      for (const e of ents) groups.set(e.type, (groups.get(e.type) || 0) + 1);
      box.innerHTML = `<div class="multi">${ents.slice(0, 60).map((e) => {
        const img = e.kind === 'u' ? this.icons['u_' + e.def.model] : this.icons['b_' + e.faction + '_' + e.type];
        const f = e.hp / e.maxHp;
        return `<div class="u" data-id="${e.id}" title="${esc(e.kind === 'u' ? e.def.name : buildingName(e.faction, e.type))}"><img src="${img}" alt=""><i style="width:${Math.round(f * 38)}px;background:${f > 0.6 ? '#7be38f' : f > 0.3 ? '#f2d35c' : '#ff6b5e'}"></i></div>`;
      }).join('')}${ents.length > 60 ? `<div class="u"><em>+${ents.length - 60}</em></div>` : ''}</div>`;
      return;
    }
    const e = ents[0];
    let sig = e.id + ':' + Math.ceil(e.hp) + ':' + (e.prog ?? '') + ':' + JSON.stringify(e.queue || '') + ':' + (e.amount ?? '') + ':' + (e.carry ?? '') + (e.ownerTeam ?? '') + W.res.weapons + W.res.armor + ':' + (e.lvl || '') + ':' + (W.res.heroXp || 0) + ':' + (e.mask || 0) + ':' + (e.open ? 1 : 0) + (e.gmode || '');
    if (sig === this.lastSelSig) return;
    this.lastSelSig = sig;
    const owner = W.P.get(e.owner);
    const ownerTxt = owner && e.owner !== W.me ? `<span style="color:${W.color(e.owner)}">${esc(owner.name)}</span> · ` : '';
    const hp = (cur, max) => `<div class="hpbar"><i style="width:${Math.max(0, Math.min(100, (cur / max) * 100))}%;background:${cur / max > 0.6 ? '#7be38f' : cur / max > 0.3 ? '#f2d35c' : '#ff6b5e'}"></i></div><div class="stats"><span><b>${Math.ceil(cur)}</b> / ${max} vida</span></div>`;
    if (e.kind === 'u') {
      const d = e.def, a = d.attack;
      const mine = e.owner === W.me;
      const wl = mine ? W.res.weapons : 0, al = mine ? W.res.armor : 0;
      const dmg = a ? Math.round(a.dmg * (1 + 0.12 * wl) * (d.hero ? 1 + 0.15 * ((e.lvl || 1) - 1) : 1)) : 0;
      box.innerHTML = `<div class="portrait"><img src="${this.icons['u_' + d.model]}" alt=""></div><div class="info">
        <h3>${esc(d.name)}${d.hero ? ' <span style="color:#ffd36b;font-size:15px">Nivel ' + e.lvl + '</span>' : ''}</h3><div class="role">${ownerTxt}${esc(d.role)} · ${FACTIONS[d.faction]?.name || 'Neutral'}</div>${d.hero && e.owner === W.me ? this.xpBar(e.lvl) : ''}${d.bounty ? '<div class="stats"><span>Botín: <b>' + d.bounty.e + '</b> Éter y <b>' + d.bounty.m + '</b> Mineral</span></div>' : ''}
        ${hp(e.hp, e.maxHp)}
        <div class="stats">${a ? `<span>Daño <b>${dmg}</b>${a.splash ? ' área' : ''}</span><span>Alcance <b>${a.range < 1 ? 'cuerpo a cuerpo' : a.range}</b></span><span>${a.air ? 'Ataca tierra y aire' : 'Solo ataca tierra'}</span>` : `<span>Cura <b>${d.heal.amount}</b>/s</span>`}
        <span>Armadura <b>${d.armor + al}</b> ${ARMOR_TYPES[d.armorType]?.name.toLowerCase() || ''}</span>${a ? '<span>Ataque <b>' + ATK_TYPES[d.atkType].name.toLowerCase() + '</b></span>' : ''}<span>${d.air ? 'Unidad aérea' : 'Terrestre'}</span>${e.carry ? `<span>Carga: <b>${e.carry === 1 ? 'Éter' : 'Mineral'}</b></span>` : ''}</div>
        <p>${esc(d.desc)}</p></div>`;
    } else if (e.kind === 'b') {
      const d = e.def;
      let extra = '';
      if (e.prog < 100) extra = `<div class="stats"><span>En construcción: <b>${e.prog}%</b></span><span>Selecciona obreros y haz clic derecho sobre la obra para acelerarla.</span></div>`;
      else if (e.queue && e.queue.length) {
        extra = `<div class="queue">${e.queue.map(([k, p], i) => {
          const u = UNITS[k];
          if (u) return `<div class="q" data-q="${i}" data-b="${e.id}" title="Cancelar ${esc(u.name)}"><img src="${this.icons['u_' + u.model]}" alt="">${i === 0 ? `<span class="p" style="width:${p}%"></span>` : ''}</div>`;
          const R = RESEARCH[k];
          return `<div class="q res" data-q="${i}" data-b="${e.id}" title="Cancelar ${esc(R.name)}">${esc(R.name)}${i === 0 ? `<span class="p" style="width:${p}%"></span>` : ''}</div>`;
        }).join('')}<span class="stats">Clic para cancelar y recuperar el coste</span></div>`;
      }
      if (e.def.gate && e.prog >= 100) extra = `<div class="stats"><span>Estado: <b>${e.open ? 'abierta' : 'cerrada'}</b></span><span>Modo: <b>${{ auto: 'automático', open: 'siempre abierta', closed: 'siempre cerrada' }[e.gmode || 'auto']}</b></span></div>`;
      box.innerHTML = `<div class="portrait"><img src="${this.icons['b_' + e.faction + '_' + e.type]}" alt=""></div><div class="info">
        <h3>${esc(buildingName(e.faction, e.type))}</h3><div class="role">${ownerTxt}${FACTIONS[e.faction].name}${e.ghost ? ' · visto por última vez' : ''}</div>
        ${hp(e.hp, e.maxHp)}${extra}${!extra || e.prog >= 100 && !(e.queue && e.queue.length) ? `<p>${esc(d.desc)}</p>` : ''}</div>`;
    } else if (e.kind === 'r') {
      const R = RES[e.rtype];
      box.innerHTML = `<div class="portrait">${(e.rtype === 'eter' ? ICON.eter : ICON.mineral).replace('<svg', '<svg style="width:70px;height:70px"')}</div><div class="info">
        <h3>${e.rtype === 'eter' ? 'Cristal de Éter' : 'Veta de Mineral'}${e.rich ? ' (rico)' : ''}</h3><div class="role">Recurso · quedan ${e.amount}</div>
        <p>${e.rich ? 'Recurso rico: cada viaje da un 60% más. ' : ''}Selecciona obreros y haz <b>clic derecho</b> aquí para recolectar. Construye un Almacén cerca si está lejos de tu Núcleo.</p></div>`;
    } else if (e.kind === 'f') {
      const op = W.players.find((p) => p.team === e.ownerTeam);
      box.innerHTML = `<div class="portrait">${ICON.faro.replace('<svg', '<svg style="width:76px;height:76px"')}</div><div class="info">
        <h3>Faro</h3><div class="role">${op ? 'Controlado por ' + (W.players.filter((p) => p.team === e.ownerTeam).map((p) => esc(p.name)).join(' y ')) : 'Neutral'} · ${e.prog}%${e.contested ? ' · ¡en disputa!' : ''}</div>
        <p>Lleva tropas dentro del círculo y mantén fuera a los enemigos para capturarlo. Da <b>${(FARO.eterPerSec * (e.central ? FARO.centralMult : 1)).toFixed(1)} Éter/s y ${(FARO.mineralPerSec * (e.central ? FARO.centralMult : 1)).toFixed(1)} Mineral/s</b>, visión y cada ${FARO.condenseEvery} s condensa un cristal rico a su lado.${W.init.opts?.faros ? ` Si tu equipo controla ${W.init.faroNeed} Faros durante ${fmtTime(MODES[W.init.mode].faroHold)}, gana.` : ''}</p></div>`;
    } else if (e.kind === 'br') {
      box.innerHTML = `<div class="portrait">${ICON.bridge.replace('<svg', '<svg style="width:70px;height:70px;color:#d8b46a"')}</div><div class="info">
        <h3>Puente</h3><div class="role">${ownerTxt}${e.prog < 100 ? 'En construcción ' + e.prog + '%' : 'Terminado'}</div>${hp(e.hp, e.maxHp)}
        <p>Cualquier unidad terrestre puede cruzarlo, aliada o enemiga. Si lo destruyen, lo que haya encima cae al abismo. Para atacarlo: tropas seleccionadas → <span class="kbd">A</span> → clic en el puente.</p></div>`;
    }
  }

  // ---------------- barra superior ----------------
  update(dt) {
    this.acc += dt;
    if (this.acc < 0.15) return;
    this.acc = 0;
    const W = this.w, r = W.res, mode = MODES[W.init.mode];
    this.$('h-e').textContent = r.e;
    this.$('h-m').textContent = r.m;
    const pe = this.$('h-pop');
    pe.textContent = r.pop + '/' + r.popCap;
    pe.className = r.pop >= r.popCap && r.popCap < (W.init.popLimit || mode.popCap) ? 'warn' : '';
    this.$('h-era').textContent = 'Era ' + ROMAN[r.era];
    this.$('h-time').textContent = mode.duration ? fmtTime(W.time) + ' / ' + fmtTime(mode.duration) : fmtTime(W.time);
    const dl = Math.max(0, W.drift.left - (performance.now() - (W.drift.at || performance.now())) / 1000);
    const de = this.$('h-drift');
    de.innerHTML = W.drift.phase === 0 ? `<span class="lbl">Deriva en</span> ${fmtTime(dl)}` : `<span style="color:#6ff0e6">A la deriva ${fmtTime(dl)}</span>`;
    de.className = W.drift.phase === 0 && dl < 15 ? 'warn' : '';
    // faros
    const faros = [...W.ents.values()].filter((e) => e.kind === 'f');
    this.$('h-faros').innerHTML = faros.map((f) => {
      const p = W.players.find((pp) => pp.team === f.ownerTeam);
      return `<i style="${p ? `background:${W.color(p.id)};border-color:${W.color(p.id)}` : ''}${f.contested ? ';box-shadow:0 0 0 2px #ff6b5e' : ''}"></i>`;
    }).join('');
    const [fhTeam, fhT] = W.faroHold;
    const fh = this.$('h-fh');
    if (fhTeam >= 0) {
      const left = mode.faroHold - fhT;
      const mine = fhTeam === W.myTeam;
      fh.innerHTML = `<span style="color:${mine ? '#7be38f' : '#ff6b5e'}">${mine ? 'Victoria' : 'Derrota'} en ${fmtTime(left)}</span>`;
    } else fh.textContent = '';
    // obreros ociosos
    let idle = 0;
    for (const e of W.ents.values()) if (e.kind === 'u' && e.owner === W.me && e.def.worker && e.state === 0 && !e.carry) idle++;
    this.$('h-idlen').textContent = idle;
    this.$('h-idle').style.borderColor = idle ? '#d8b46a' : '';
    // último aliento
    const br = this.$('h-breath');
    if (r.breath > 0 && !r.elim) { br.style.display = ''; br.innerHTML = `¡Sin Núcleo! Construye uno nuevo en <span style="color:#ff6b5e">${r.breath} s</span>`; }
    else br.style.display = 'none';
    this.refreshCard();
    this.refreshSel();
  }
}
