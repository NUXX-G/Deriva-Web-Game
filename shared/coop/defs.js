// =====================================================================
//  EXPEDICIÓN - Definiciones (compartido cliente + servidor)
//  Roguelike cooperativo: una cadena de islas sin nombre más allá de los
//  Faros. En cada isla hay que encender el Faro roto, vencer al guardián
//  que despierta y elegir una mejora (1 de 3). En la última espera el
//  Titán Errante. La amenaza crece con el tiempo: no os durmáis.
// =====================================================================

// ---------- héroes (uno por facción) ----------
export const HEROES = {
  forja: {
    key: 'forja', name: 'Martillo', title: 'Martillo de la Forja', hp: 200, speed: 6.4, color: '#e0a050',
    desc: 'Aguanta lo que le echen. Golpes en arco, metralla a bocajarro y un salto que aplasta.',
    primary: { name: 'Martillazo', kind: 'arc', dmg: 34, range: 3.1, arc: 2.0, cd: 0.52, knock: 5 },
    secondary: { name: 'Metralla', kind: 'cone', dmg: 16, pellets: 7, spread: 0.55, range: 11, speed: 34, cd: 4.5, knock: 3 },
    ult: { name: 'Yunque', kind: 'slam', dmg: 160, radius: 5.5, cd: 14, knock: 10, stun: 1.2 },
  },
  espesura: {
    key: 'espesura', name: 'Druida', title: 'Druida de la Espesura', hp: 150, speed: 6.9, color: '#9be36f',
    desc: 'Esporas que buscan al enemigo, raíces que frenan y una arboleda que cura a todo el grupo.',
    primary: { name: 'Espora', kind: 'bolt', dmg: 24, speed: 22, range: 20, cd: 0.36, homing: 2.2 },
    secondary: { name: 'Raíces', kind: 'zone', dmg: 14, radius: 4.5, dur: 4, slow: 0.55, cd: 8, range: 12 },
    ult: { name: 'Arboleda', kind: 'heal', heal: 22, radius: 7, dur: 6, cd: 20 },
  },
  alados: {
    key: 'alados', name: 'Exploradora', title: 'Exploradora de los Alados', hp: 130, speed: 7.8, color: '#9fd8ff',
    desc: 'Flechas rápidas que atraviesan, un abanico de plumas y un vendaval que lo arrasa todo.',
    primary: { name: 'Flecha', kind: 'bolt', dmg: 15, speed: 42, range: 26, cd: 0.19, pierce: 1 },
    secondary: { name: 'Abanico', kind: 'fan', dmg: 22, count: 7, spread: 0.9, speed: 38, range: 18, cd: 5, pierce: 1 },
    ult: { name: 'Vendaval', kind: 'dashstrike', dmg: 130, dist: 12, width: 2.4, cd: 12, knock: 9 },
  },
};
export const DASH = { speed: 22, time: 0.16, cd: 1.5, iframes: 0.22 };

// ---------- enemigos ----------
// ai: 'chase' cuerpo a cuerpo, 'kite' a distancia, 'bomb' se acerca y explota, 'charge' embiste, 'fly' rápido
export const ENEMIES = {
  errante: { name: 'Errante', hp: 28, speed: 4.2, dmg: 9, range: 1.6, rate: 1.1, ai: 'chase', r: 0.55, cost: 1, color: '#7a6f8f', xp: 1 },
  cuervo: { name: 'Cuervo de éter', hp: 14, speed: 7.5, dmg: 7, range: 1.3, rate: 0.8, ai: 'fly', r: 0.45, cost: 1, color: '#3d3a5c', xp: 1 },
  espora: { name: 'Vaina de esporas', hp: 24, speed: 3.2, dmg: 20, range: 2.6, rate: 0, ai: 'bomb', r: 0.6, cost: 1.5, color: '#a86fd0', xp: 1 },
  arquero: { name: 'Fuego fatuo', hp: 26, speed: 3.6, dmg: 11, range: 15, rate: 1.7, ai: 'kite', r: 0.5, cost: 2, color: '#6ff0e6', xp: 2, proj: 14 },
  bruto: { name: 'Bruto de piedra', hp: 150, speed: 3.0, dmg: 22, range: 2.2, rate: 1.8, ai: 'charge', r: 1.1, cost: 5, color: '#8a7a68', xp: 5 },
};
export const GUARDIANS = [
  { key: 'g0', base: 'bruto', name: 'Mole Antigua', hp: 1500, scale: 2.4, color: '#b08a5a', moves: ['slam', 'charge', 'summon'] },
  { key: 'g1', base: 'arquero', name: 'Ojo del Faro Roto', hp: 1400, scale: 2.6, color: '#6ff0e6', moves: ['ring', 'spiral', 'summon'] },
  { key: 'g2', base: 'espora', name: 'Madre de Esporas', hp: 1600, scale: 2.6, color: '#c07bff', moves: ['bombs', 'ring', 'summon'] },
  { key: 'g3', base: 'cuervo', name: 'Bandada Reina', hp: 1450, scale: 2.4, color: '#5a4a8f', moves: ['dive', 'spiral', 'summon'] },
];
export const TITAN = { key: 'titan', name: 'Titán Errante', hp: 6500, scale: 6, color: '#d8b46a', moves: ['slam', 'ring', 'spiral', 'summon', 'charge'] };

// ---------- mejoras (1 de 3 al final de cada isla y en los altares) ----------
// rare: 0 común, 1 rara, 2 legendaria
export const BOONS = [
  { key: 'filo', name: 'Filo templado', desc: '+15 % de daño.', rare: 0, icon: '⚔' },
  { key: 'prisa', name: 'Pulso de vapor', desc: '+14 % de cadencia de todas las armas.', rare: 0, icon: '⚙' },
  { key: 'viento', name: 'Viento de cola', desc: '+9 % de velocidad de movimiento.', rare: 0, icon: '≋' },
  { key: 'coraza', name: 'Coraza de latón', desc: '+30 de vida máxima (y te cura 30).', rare: 0, icon: '⛨' },
  { key: 'regen', name: 'Savia', desc: 'Regeneras 1,5 de vida por segundo.', rare: 0, icon: '❦' },
  { key: 'ojo', name: 'Ojo de halcón', desc: '+10 % de probabilidad de crítico (daño ×2).', rare: 0, icon: '◎' },
  { key: 'sangre', name: 'Sed de éter', desc: 'Te curas un 4 % del daño que haces.', rare: 1, icon: '♥' },
  { key: 'aliento', name: 'Segundo aliento', desc: '+1 carga de esquiva.', rare: 1, icon: '»' },
  { key: 'chispa', name: 'Chispa encadenada', desc: '15 % de que el golpe salte a 3 enemigos cercanos.', rare: 1, icon: 'ϟ' },
  { key: 'racimo', name: 'Racimo', desc: 'Los enemigos estallan al morir (40 % de su vida máxima, radio 3).', rare: 1, icon: '✺' },
  { key: 'eco', name: 'Eco del Faro', desc: 'Todas las armas −10 % de recarga.', rare: 1, icon: '◔' },
  { key: 'escudo', name: 'Escudo de faro', desc: 'Escudo de 30 que se regenera si no recibes daño en 4 s.', rare: 1, icon: '◈' },
  { key: 'multi', name: 'Reflejo', desc: '+1 proyectil, orbe o salto de rayo en todas las armas.', rare: 2, icon: '⧉' },
  { key: 'fenix', name: 'Pluma de fénix', desc: 'Una vez por isla, te levantas solo al caer.', rare: 2, icon: '✦' },
  { key: 'titan', name: 'Corazón de titán', desc: '+25 % de daño y +50 de vida máxima, pero −5 % de velocidad.', rare: 2, icon: '❂' },
];
export const BOON_BY = Object.fromEntries(BOONS.map((b) => [b.key, b]));

// estadísticas efectivas a partir de las mejoras
export function heroStats(heroKey, boons = {}) {
  const H = HEROES[heroKey] || HEROES.forja;
  const n = (k) => boons[k] || 0;
  return {
    maxHp: H.hp + n('coraza') * 30 + n('titan') * 50,
    speed: H.speed * (1 + n('viento') * 0.09) * Math.pow(0.95, n('titan')),
    dmg: Math.pow(1.15, n('filo')) * Math.pow(1.25, n('titan')),
    atkSpeed: 1 + n('prisa') * 0.14,
    crit: Math.min(0.75, 0.05 + n('ojo') * 0.1),
    leech: n('sangre') * 0.04,
    regen: 0.6 + n('regen') * 1.5, // un poco de regeneración de base: la horda no perdona
    dashes: 1 + n('aliento'),
    chain: Math.min(0.6, n('chispa') * 0.15),
    burst: n('racimo') * 0.4,
    cdMul: Math.pow(0.9, n('eco')),
    area: 1 + n('area') * 0.12,
    pickup: 3.2 * (1 + n('iman') * 0.4),
    shield: n('escudo') * 30,
    multi: n('multi'),
    fenix: n('fenix'),
  };
}

// ---------- expedición ----------
export const ISLANDS = 5; // la 5ª es la del Titán
export const DIFF_NAMES = ['Calma', 'Brisa', 'Viento', 'Tormenta', 'Tempestad', 'Cataclismo', 'TITÁNICO'];
// coeficiente de dificultad (estilo "el reloj aprieta"): crece con el tiempo y con la isla
export function difficulty(time, island, players) {
  // (el número de jugadores ya escala la cantidad de enemigos: aquí pesa poco)
  return (1 + time / 150) * Math.pow(1.22, island) * (1 + (players - 1) * 0.025);
}
export function diffName(coef) { return DIFF_NAMES[Math.min(DIFF_NAMES.length - 1, Math.floor(Math.log(coef) / Math.log(1.45)))]; }
