// =====================================================================
//  Captura del ratón para los juegos de acción (La Corriente, Expedición)
//  - Al primer clic o tecla dentro de la partida se captura el ratón: sin
//    cursor, estás "dentro" del juego.
//  - Esc lo suelta y abre la pausa (lo hace el navegador; aquí se detecta).
//  - En la pausa: Esc o clic en «Seguir» vuelve a capturar; Q abandona.
//  En pantallas táctiles no se captura nada.
// =====================================================================
export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;

export class GameLock {
  constructor(canvas, { onLock, onUnlock } = {}) {
    this.canvas = canvas;
    this.onLock = onLock; this.onUnlock = onUnlock;
    this.wanted = !isTouchDevice();
    this.lastExit = 0;
    this.h = {
      change: () => {
        if (this.locked) { this.onLock?.(); return; }
        this.lastExit = performance.now();
        this.onUnlock?.();
      },
      error: () => { this.lastExit = performance.now(); },
    };
    document.addEventListener('pointerlockchange', this.h.change);
    document.addEventListener('pointerlockerror', this.h.error);
  }
  get locked() { return document.pointerLockElement === this.canvas; }
  // pedir la captura; solo funciona dentro de un gesto del usuario (clic o tecla)
  request() {
    if (!this.wanted || this.locked) return;
    // Chrome rechaza volver a capturar durante ~1 s tras soltar con Esc
    if (performance.now() - this.lastExit < 1100) return;
    try { const r = this.canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* el navegador no deja */ }
  }
  release() { if (this.locked) document.exitPointerLock?.(); }
  dispose() {
    this.release();
    document.removeEventListener('pointerlockchange', this.h.change);
    document.removeEventListener('pointerlockerror', this.h.error);
  }
}

// Mando: solo cuenta si el jugador lo ha usado de verdad. Algunos dispositivos (volantes,
// mandos virtuales, tabletas) se anuncian como mando con un eje que no está en reposo, y
// antes ese eje pisaba al teclado: el barco giraba solo.
const rest = new Map();
export function activePad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp || !gp.connected) continue;
    let r = rest.get(gp.index);
    if (!r || r.id !== gp.id) { r = { id: gp.id, axes: gp.axes.slice(), active: false }; rest.set(gp.index, r); }
    if (!r.active) {
      const moved = gp.axes.some((a, i) => Math.abs(a - r.axes[i]) > 0.35);
      const pressed = gp.buttons.some((b) => b.pressed);
      if (moved || pressed) r.active = true;
    }
    if (r.active && gp.mapping === 'standard') return gp;
  }
  return null;
}

// Pausa común: Esc sigue, Q abandona. Devuelve el elemento (quitarlo con .remove()).
export function pauseMenu(ui, { note, leaveLabel, settings, onResume, onLeave }) {
  const m = document.createElement('div');
  m.className = 'modal-bg pause-bg';
  m.innerHTML = `<div class="pause plate"><h3>Pausa</h3>
    <p class="pause-note">${note}</p>
    <button class="btn primary" data-a="back">Volver al juego <small>Esc</small></button>
    <label>Volumen <input type="range" min="0" max="1" step="0.05" value="${settings.volume}" data-a="vol"></label>
    <button class="btn ghost" data-a="leave">${leaveLabel} <small>Q</small></button></div>`;
  ui.appendChild(m);
  m.querySelector('[data-a=vol]').oninput = (e) => { settings.volume = +e.target.value; settings.save(); };
  m.querySelector('[data-a=back]').onclick = (e) => { e.stopPropagation(); onResume(); };
  m.querySelector('[data-a=leave]').onclick = (e) => { e.stopPropagation(); onLeave(); };
  return m;
}
