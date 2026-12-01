// =====================================================================
//  DERIVA - Registro de juegos (compartido cliente + servidor)
//  Cada juego declara sus modos y opciones de sala. El servidor crea la
//  partida con su clase; el portal, el menú y la sala se construyen a
//  partir de esta tabla.
// =====================================================================
import { MODES } from './defs.js';

// Opciones de sala: { clave: { name, desc, values: [[valor, etiqueta], ...], def } }
export const GAMES = {
  rts: {
    key: 'rts', name: 'Imperios', genre: 'Estrategia en tiempo real', color: '#d8b46a', ready: true,
    players: [2, 20], teams: true, factions: true,
    tagline: 'Levanta un imperio sobre islas que se mueven.',
    desc: 'Economía, tecnología, counters, diplomacia y batallas de hasta 20 jugadores sobre un archipiélago que cambia de forma.',
    modes: MODES, defaultMode: 'normal',
    options: {}, // las opciones de Imperios tienen su propia interfaz en la sala
    defaultOpts: { startRes: 'normal', faros: false, diplomacy: false },
    soloBots: 1,
  },
  race: {
    key: 'race', name: 'La Corriente', genre: 'Carreras de veleros de éter', color: '#6ff0e6', ready: true,
    players: [2, 20], teams: false, factions: false,
    tagline: 'Velas al viento, turbo de éter y el abismo a un palmo.',
    desc: 'Carreras arcade a toda vela sobre la Corriente: derrapes de tres niveles que acaban en mini-turbo, rebufo, saltos sobre cascadas de éter y embestidas para mandar a tus rivales a las nubes.',
    modes: {
      carrera: { key: 'carrera', name: 'Gran Premio', blurb: '3 vueltas. Gana quien cruce primero la meta.', laps: 3 },
      sprint: { key: 'sprint', name: 'Sprint', blurb: '1 vuelta a fondo. Rápido y sin margen de error.', laps: 1 },
      eliminacion: { key: 'eliminacion', name: 'Eliminación', blurb: 'Cada 25 s cae el último. Sobrevive hasta el final.', laps: 99, elim: 25 },
      resistencia: { key: 'resistencia', name: 'Resistencia', blurb: '6 vueltas largas. El turbo se gana, no se regala.', laps: 6 },
    },
    defaultMode: 'carrera',
    options: {
      track: { name: 'Circuito', desc: 'Cada circuito tiene su trazado, sus saltos y sus atajos.', values: [['anillo', 'Anillo de los Faros'], ['canon', 'Cañón de la Forja'], ['espesura', 'Raíces de la Espesura'], ['cumbres', 'Cumbres de los Alados'], ['azar', 'Corriente al azar']], def: 'anillo' },
      collisions: { name: 'Embestidas', desc: 'Si están activadas, los veleros chocan y se pueden tirar al abismo.', values: [['on', 'Activadas'], ['off', 'Fantasmas (sin choques)']], def: 'on' },
    },
    defaultOpts: { track: 'anillo', collisions: 'on' },
    soloBots: 5,
  },
  coop: {
    key: 'coop', name: 'Expedición', genre: 'Roguelike cooperativo', color: '#9be36f', ready: false,
    players: [2, 20], teams: false, factions: true,
    tagline: 'Más allá de los Faros, las islas no tienen nombre.',
    desc: 'Explora islas generadas al azar con tus amigos, vence a los guardianes, elige mejoras y derrota al Titán Errante.',
    modes: { expedicion: { key: 'expedicion', name: 'Expedición', blurb: 'Una cadena de islas hasta el Titán.' } },
    defaultMode: 'expedicion', options: {}, defaultOpts: {}, soloBots: 2,
  },
  duel: {
    key: 'duel', name: 'Duelo', genre: 'Shooter de arena en primera persona', color: '#ff6b5e', ready: false,
    players: [2, 20], teams: true, factions: true,
    tagline: 'Rondas cortas, islas diminutas, cero piedad.',
    desc: 'Rondas rápidas en islas diminutas: gancho, propulsor de éter y armas de las tres facciones. Si caes al abismo, se acabó.',
    modes: { rondas: { key: 'rondas', name: 'A rondas', blurb: 'Gana la ronda el último en pie.' } },
    defaultMode: 'rondas', options: {}, defaultOpts: {}, soloBots: 3,
  },
};
export const GAME_KEYS = Object.keys(GAMES);

// valida y completa las opciones de sala de un juego
export function sanitizeOpts(kind, cur, upd) {
  const G = GAMES[kind];
  const out = { ...G.defaultOpts, ...cur };
  if (!upd || typeof upd !== 'object') return out;
  for (const k in G.options) {
    if (!(k in upd)) continue;
    if (G.options[k].values.some(([v]) => v === upd[k])) out[k] = upd[k];
  }
  return out;
}
