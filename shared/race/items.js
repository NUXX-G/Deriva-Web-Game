// =====================================================================
//  LA CORRIENTE - Objetos (al estilo de los karts): se cogen de las cajas
//  de éter que cruzan la pista y se usan con E. Cuanto más atrás vas,
//  mejores te tocan.
// =====================================================================
export const ITEMS = [
  { key: 'seta', name: 'Seta de vapor', icon: '🍄', desc: 'Turbo instantáneo.', color: '#ffb347' },
  { key: 'arpon', name: 'Arpón', icon: '➹', desc: 'Sale recto por la pista y tumba al primero que pilla.', color: '#9be36f' },
  { key: 'buscador', name: 'Arpón buscador', icon: '⇶', desc: 'Persigue al barco que llevas justo delante.', color: '#ff6b5e' },
  { key: 'mina', name: 'Mina de éter', icon: '✹', desc: 'La sueltas detrás: quien la pise, gira.', color: '#c07bff' },
  { key: 'escudo', name: 'Escudo de faro', icon: '◈', desc: '6 s intocable y el turbo lleno.', color: '#ffd36b' },
  { key: 'rayo', name: 'Rayo de tormenta', icon: 'ϟ', desc: 'Frena a todos los que van por delante.', color: '#6ff0e6' },
  { key: 'tinta', name: 'Nube de tinta', icon: '☁', desc: 'Mancha la vista de los que van por delante.', color: '#3a2f5e' },
];
export const ITEM = Object.fromEntries(ITEMS.map((it, i) => [it.key, i]));
export const SPIN_T = 1.25, SHIELD_T = 6, INK_T = 3.2, BOX_RESPAWN = 2.5;

// pesos según el puesto (r: 0 = primero, 1 = último)
export function rollItem(R, r) {
  const w = [2 + 3 * r, 3 - 1.4 * r, 1 + 2 * r, 3 - 2 * r, 0.2 + 1.6 * r, r > 0.55 ? 1.2 * r : 0, 0.4 + r];
  const tot = w.reduce((a, b) => a + b, 0);
  let x = R() * tot;
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return i; }
  return 0;
}
