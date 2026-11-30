// =====================================================================
//  Guía de primeros pasos (se completa sola)
// =====================================================================
import { buildingName } from '../../../shared/defs.js';
import { settings } from './scene.js';
import { sfx } from './audio.js';

const TIPS = [
  'Mira qué unidades entrena tu rival: perforante contra ligeras y aéreas, asedio contra pesadas y edificios.',
  'Pulsa Y con tropas seleccionadas para cambiar su postura. «Mantener» es ideal para defender un puente.',
  'Una muralla bien puesta delante de un puente obliga al enemigo a traer asedio.',
  'F2 selecciona todo tu ejército de golpe. Alt + clic manda una señal a tus aliados.',
  'Los guardianes neutrales de los islotes dan botín de Éter y Mineral al vencerlos. ¡Y experiencia a tu Capitán!',
  'Cuando suene la Lluvia de Éter, mira el minimapa: han caído cristales ricos. Llega antes que nadie.',
  'Las habilidades (Z, X, C, V) cambian una batalla: escudos antes del choque y bombardeos sobre los grupos.',
  'Si te sobra Éter y te falta Mineral (o al revés), usa el Mercado de tu Núcleo.',
  'Pulsa Espacio para ir al último aviso (ataques, edificios terminados…).',
  'Ctrl + número guarda un grupo de unidades; el número lo selecciona y pulsarlo dos veces centra la cámara.',
  'Doble clic sobre una unidad selecciona todas las de ese tipo que estén en pantalla.',
  'Mayús + clic derecho encadena órdenes (por ejemplo, varios edificios seguidos).',
  'Las unidades a distancia van detrás; las de cuerpo a cuerpo, delante.',
  'Antes de que empiece la Deriva, saca tus tropas de las rampas brillantes: si desaparecen bajo sus pies, caen al abismo.',
  'Puedes subir tu ejército a una isla errante: viajará con ella hasta el siguiente anclaje.',
  'Un Almacén junto a recursos lejanos hace que tus obreros traigan mucho más por minuto.',
  'Las torres disparan a tierra y aire: son buenas para defender un puente.',
  'Romper el puente del enemigo con sus tropas encima es devastador.',
  'Si te quedas sin Núcleos tienes un tiempo límite para reconstruir uno antes de ser eliminado.',
];

export class Guide {
  constructor(app, el) {
    this.app = app; this.el = el; this.w = app.world;
    const f = this.w.faction;
    this.flags = new Set();
    this.startWorkers = 0;
    this.collapsed = !settings.guide;
    this.steps = [
      { t: 'Selecciona a tus obreros', why: 'Arrastra un recuadro con el clic izquierdo sobre ellos.', ok: () => [...app.input.selected].some((id) => { const e = this.w.ents.get(id); return e && e.kind === 'u' && e.def.worker && e.owner === this.w.me; }) || this.flags.has('gather') },
      { t: 'Recolecta Éter', why: 'Con los obreros seleccionados, haz clic derecho sobre un cristal azul. Tu Núcleo recibe lo que traigan.', ok: () => this.flags.has('gather') || this.count((e) => e.def.worker && e.carry) >= 2 },
      { t: 'Entrena más obreros', why: 'Selecciona tu Núcleo y pulsa Q. Más obreros = más recursos por minuto.', ok: () => this.flags.has('trainW') || this.count((e) => e.def.worker) > this.startWorkers },
      { t: 'Construye un ' + buildingName(f, 'house'), why: 'Cada uno da +10 de población. Obrero → B (Construir) → Q.', ok: () => this.hasB('house') },
      { t: 'Construye un ' + buildingName(f, 'barracks'), why: 'Te permite entrenar tropas. Obrero → B → W.', ok: () => this.hasB('barracks') },
      { t: 'Entrena a tu Capitán', why: 'Núcleo → W. Es un héroe con 3 habilidades (teclas Z, X, C) que sube de nivel luchando.', ok: () => this.count((e) => e.def.hero) > 0 || this.flags.has('hero') },
      { t: 'Reúne 6 unidades de combate', why: 'Selecciona el ' + buildingName(f, 'barracks') + ' y entrena con Q / W.', ok: () => this.count((e) => !e.def.worker) >= 6 },
      { t: 'Captura un Faro', why: 'Están en la isla central. Cruza por las rampas de las islas errantes cuando estén ancladas, o construye un puente (obrero → P).', ok: () => [...this.w.ents.values()].some((e) => e.kind === 'f' && e.ownerTeam === this.w.myTeam) },
      { t: 'Avanza a la Era II', why: 'Núcleo → botón de Era (A). Desbloquea unidades avanzadas y aéreas.', ok: () => this.w.res.era >= 2 },
    ];
    this.done = new Set();
    this.tipI = 0;
    this.el.addEventListener('click', (e) => {
      if (e.target.closest('header')) { this.collapsed = !this.collapsed; settings.guide = !this.collapsed; settings.save(); this.render(); }
    });
    this.acc = 1;
    this.tipAcc = 0;
  }
  count(fn) { let n = 0; for (const e of this.w.ents.values()) if (e.kind === 'u' && e.owner === this.w.me && fn(e)) n++; return n; }
  hasB(t) { for (const e of this.w.ents.values()) if (e.kind === 'b' && e.owner === this.w.me && e.type === t) return true; return false; }
  flag(f) { this.flags.add(f); }

  update(dt) {
    if (!this.startWorkers && this.w.snapCount > 1) this.startWorkers = this.count((e) => e.def.worker);
    this.acc += dt;
    this.tipAcc += dt;
    if (this.acc < 0.5) return;
    this.acc = 0;
    let changed = false;
    for (let i = 0; i < this.steps.length; i++) {
      if (this.done.has(i)) continue;
      if (this.startWorkers && this.steps[i].ok()) { this.done.add(i); changed = true; if (this.w.time > 3) sfx('click'); }
    }
    if (this.done.size === this.steps.length && this.tipAcc > 45) { this.tipAcc = 0; this.tipI = (this.tipI + 1) % TIPS.length; changed = true; }
    if (changed || !this.rendered) this.render();
  }

  render() {
    this.rendered = true;
    const n = this.done.size, N = this.steps.length;
    const all = n === N;
    const cur = this.steps.findIndex((_, i) => !this.done.has(i));
    this.el.className = 'guide glass' + (this.collapsed ? ' collapsed' : '');
    this.el.innerHTML = `<header title="Mostrar / ocultar"><h3>${all ? 'Consejo' : 'Primeros pasos'}</h3><span class="prog">${all ? '' : n + '/' + N}</span><span class="prog">${this.collapsed ? '▸' : '▾'}</span></header>
      <ol>${all ? `<li class="cur"><span class="ck">✦</span><span class="t">${TIPS[this.tipI]}</span></li>` : this.steps.map((s, i) => {
        const d = this.done.has(i);
        return `<li class="${d ? 'done' : i === cur ? 'cur' : ''}"><span class="ck">${d ? '✓' : ''}</span><span><span class="t">${s.t}</span>${i === cur ? `<span class="why">${s.why}</span>` : ''}</span></li>`;
      }).join('')}</ol>`;
  }
}
