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
      track: { name: 'Circuito', desc: 'Cada circuito tiene su trazado, sus saltos y sus atajos.', values: [['anillo', 'Anillo de los Faros'], ['canon', 'Cañón de la Forja'], ['espesura', 'Raíces de la Espesura'], ['cumbres', 'Cumbres de los Alados'], ['cascadas', 'Cascadas de Éter'], ['vertigo', 'Espiral del Vértigo'], ['fundicion', 'Fundición Negra'], ['archipielago', 'Gran Vuelta del Archipiélago'], ['tormenta', 'Ojo de la Tormenta'], ['azar', 'Corriente al azar']], def: 'anillo' },
      items: { name: 'Objetos', desc: 'Cajas de éter con objetos para lanzar (arpones, minas, rayos…).', values: [['on', 'Con objetos'], ['off', 'Carrera limpia']], def: 'on' },
      collisions: { name: 'Embestidas', desc: 'Si están activadas, los veleros chocan y se pueden tirar al abismo.', values: [['on', 'Activadas'], ['off', 'Fantasmas (sin choques)']], def: 'on' },
    },
    defaultOpts: { track: 'anillo', collisions: 'on', items: 'on' },
    soloBots: 5,
  },
  coop: {
    key: 'coop', name: 'Expedición', genre: 'Roguelike cooperativo', color: '#9be36f', ready: true,
    players: [2, 20], teams: false, factions: true,
    tagline: 'Más allá de los Faros, las islas no tienen nombre.',
    desc: 'Sobrevivid a hordas que no paran de crecer: tus armas disparan solas, tú te mueves, recoges éter y al subir de nivel eliges armas y mejoras hasta tener una combinación rota. Guardianes en cada isla y el Titán Errante al final.',
    modes: { expedicion: { key: 'expedicion', name: 'Expedición', blurb: 'Una cadena de islas hasta el Titán Errante. Tu facción elige tu héroe.' } },
    defaultMode: 'expedicion',
    options: {
      length: { name: 'Recorrido', desc: 'Cuántas islas hasta el Titán.', values: [['completa', '5 islas'], ['corta', '3 islas']], def: 'completa' },
      difficulty: { name: 'Amenaza', desc: 'Lo duros que son los enemigos.', values: [['normal', 'Normal'], ['suave', 'Suave'], ['dura', 'Dura']], def: 'normal' },
    },
    defaultOpts: { length: 'completa', difficulty: 'normal' }, soloBots: 2,
  },
  duel: {
    key: 'duel', name: 'Duelo', genre: 'Shooter de arena en primera persona', color: '#ff6b5e', ready: true,
    players: [2, 20], teams: false, factions: true,
    tagline: 'Rondas cortas, islotes diminutos, cero piedad.',
    desc: 'Rondas a toda velocidad en islotes que cambian cada ronda: desliza, encadena saltos, agarra el arma que pilles, lánzala cuando se vacíe y manda a tus rivales al abismo de una patada.',
    modes: {
      rondas: { key: 'rondas', name: 'A rondas', blurb: 'Todos contra todos. Gana la ronda el último en pie; mapa nuevo cada ronda.' },
      equipos: { key: 'equipos', name: 'Por equipos', blurb: 'Dos equipos a rondas. Gana la ronda el equipo que quede en pie.' },
      caos: { key: 'caos', name: 'Caos', blurb: '3 minutos con reaparición. Gana quien más bajas haga.' },
    },
    defaultMode: 'rondas',
    options: {
      rounds: { name: 'Rondas para ganar', desc: 'Cuántas rondas hay que ganar para llevarse la partida.', values: [['corto', '3 rondas'], ['normal', '5 rondas'], ['largo', '7 rondas']], def: 'normal' },
      theme: { name: 'Islotes', desc: 'Dónde se pelea. Al azar cambia en cada ronda.', values: [['azar', 'Al azar (cambia cada ronda)'], ['forja', 'Fundiciones de la Forja'], ['espesura', 'Copas de la Espesura'], ['alados', 'Templetes de los Alados']], def: 'azar' },
    },
    defaultOpts: { rounds: 'normal', theme: 'azar' },
    soloBots: 3,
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
