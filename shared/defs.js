// =====================================================================
//  DERIVA - Definiciones compartidas (cliente + servidor)
// =====================================================================

export const TICK_RATE = 20;          // ticks de simulación por segundo
export const DT = 1 / TICK_RATE;
export const SNAP_EVERY = 2;          // snapshot cada 2 ticks (10 Hz)
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 20;

export const T = { VOID: 0, LAND: 1, BRIDGE: 2, RAMP: 3 };

export const PLAYER_COLORS = [
  { name: 'Carmesí', hex: '#e8433a' },
  { name: 'Azur', hex: '#3a8ee8' },
  { name: 'Jade', hex: '#35c46a' },
  { name: 'Ámbar', hex: '#f0a82a' },
  { name: 'Violeta', hex: '#a35be8' },
  { name: 'Turquesa', hex: '#2ad0c8' },
  { name: 'Rosa', hex: '#f06ab4' },
  { name: 'Hueso', hex: '#e8e2cf' },
  { name: 'Naranja', hex: '#ff7a1a' },
  { name: 'Cobalto', hex: '#2448c8' },
  { name: 'Lima', hex: '#a6e22e' },
  { name: 'Granate', hex: '#8e1f3a' },
  { name: 'Cielo', hex: '#8fd3ff' },
  { name: 'Oliva', hex: '#7a8a2a' },
  { name: 'Lavanda', hex: '#c8a8ff' },
  { name: 'Marrón', hex: '#8a5a2b' },
  { name: 'Grafito', hex: '#4a4f5c' },
  { name: 'Coral', hex: '#ff9e8a' },
  { name: 'Menta', hex: '#9ff0c8' },
  { name: 'Oro', hex: '#ffd84a' },
];

// ---------------------------------------------------------------------
//  TIPOS DE ATAQUE Y ARMADURA (sistema de counters)
// ---------------------------------------------------------------------
export const ATK_TYPES = {
  normal: { name: 'Normal', desc: 'Daño equilibrado. Poco eficaz contra edificios.' },
  perforante: { name: 'Perforante', desc: 'Flechas y balas. Fuerte contra unidades ligeras y aéreas; débil contra pesadas y edificios.' },
  asedio: { name: 'Asedio', desc: 'Golpes demoledores. Fuerte contra edificios y unidades pesadas; débil contra ligeras.' },
  magico: { name: 'Mágico', desc: 'Energía de éter. Fiable contra todo tipo de unidad, flojo contra edificios.' },
};
export const ARMOR_TYPES = {
  ligera: { name: 'Ligera' },
  pesada: { name: 'Pesada' },
  aerea: { name: 'Aérea' },
  estructura: { name: 'Estructura' },
  heroe: { name: 'Héroe' },
};
export const COUNTER = {
  normal: { ligera: 1.0, pesada: 0.75, aerea: 1.0, estructura: 0.6, heroe: 0.9 },
  perforante: { ligera: 1.5, pesada: 0.6, aerea: 1.4, estructura: 0.4, heroe: 0.8 },
  asedio: { ligera: 0.7, pesada: 1.5, aerea: 0.8, estructura: 2.0, heroe: 0.8 },
  magico: { ligera: 1.2, pesada: 1.25, aerea: 1.2, estructura: 0.5, heroe: 0.9 },
};
export function counterText(atk) {
  const row = COUNTER[atk];
  if (!row) return { strong: [], weak: [] };
  const strong = [], weak = [];
  for (const k in row) { if (row[k] >= 1.2) strong.push(ARMOR_TYPES[k].name.toLowerCase()); else if (row[k] <= 0.65) weak.push(ARMOR_TYPES[k].name.toLowerCase()); }
  return { strong, weak };
}

// ---------------------------------------------------------------------
//  MODOS DE PARTIDA
// ---------------------------------------------------------------------
export const MODES = {
  rapida: {
    key: 'rapida', name: 'Escaramuza', duration: 20 * 60,
    blurb: '~20 min. Economía acelerada, mapa compacto y Faros que se ganan rápido. Ideal para una partida corta.',
    startRes: { e: 350, m: 250 }, startWorkers: 6, gatherMult: 1.6, buildMult: 1.6, trainMult: 1.35,
    faroHold: 90, docked: 95, transit: 16, popCap: 120, scale: 0.9, graceSec: 45, rainEvery: 150,
  },
  normal: {
    key: 'normal', name: 'Estándar', duration: 30 * 60,
    blurb: '~30 min. El equilibrio clásico: tiempo para expandirse, subir de Era y pelear por los Faros.',
    startRes: { e: 300, m: 200 }, startWorkers: 5, gatherMult: 1.3, buildMult: 1.3, trainMult: 1.15,
    faroHold: 150, docked: 130, transit: 18, popCap: 150, scale: 1.0, graceSec: 60, rainEvery: 200,
  },
  epica: {
    key: 'epica', name: 'Épica', duration: 60 * 60,
    blurb: '~60 min. Mapa grande, economía a ritmo normal, Faros difíciles de mantener. Guerras largas con remontadas.',
    startRes: { e: 250, m: 150 }, startWorkers: 5, gatherMult: 1.0, buildMult: 1.0, trainMult: 1.0,
    faroHold: 300, docked: 180, transit: 20, popCap: 200, scale: 1.15, graceSec: 90, rainEvery: 260,
  },
  leyenda: {
    key: 'leyenda', name: 'Leyenda', duration: 0,
    blurb: 'Sin límite de tiempo (60-120 min). Solo se gana por Conquista o dominando los Faros durante 7 minutos.',
    startRes: { e: 250, m: 150 }, startWorkers: 5, gatherMult: 1.0, buildMult: 1.0, trainMult: 1.0,
    faroHold: 420, docked: 200, transit: 20, popCap: 200, scale: 1.2, graceSec: 90, rainEvery: 260,
  },
};

// ---------------------------------------------------------------------
//  ECONOMÍA
// ---------------------------------------------------------------------
export const RES = {
  eter: { name: 'Éter', short: 'e', carry: 5, time: 1.6, amount: 2200, rich: 3500 },
  mineral: { name: 'Mineral', short: 'm', carry: 5, time: 1.8, amount: 5000, rich: 7000 },
};

// ---------------------------------------------------------------------
//  FACCIONES
// ---------------------------------------------------------------------
export const FACTIONS = {
  forja: {
    key: 'forja', name: 'La Forja', color: '#d9772b',
    tagline: 'Hierro, vapor y paciencia.',
    desc: 'Unidades lentas pero muy resistentes y la mejor artillería. Sus edificios tienen +25% de vida y construye puentes al doble de velocidad y a mitad de precio.',
    perks: ['Edificios +25% vida', 'Puentes x2 rápidos y -50% coste', 'Artillería de largo alcance (Mortero)'],
    difficulty: 'Fácil',
  },
  espesura: {
    key: 'espesura', name: 'La Espesura', color: '#6bcf4a',
    tagline: 'Lo que crece, vuelve a crecer.',
    desc: 'Criaturas baratas y rápidas. Sus unidades se regeneran solas cerca de sus edificios. Gana con números, velocidad y curación.',
    perks: ['Unidades baratas y rápidas', 'Regeneración cerca de tus edificios', 'Curanderos (Musgo)'],
    difficulty: 'Media',
  },
  alados: {
    key: 'alados', name: 'Los Alados', color: '#9fd8ff',
    tagline: 'El abismo no es un obstáculo.',
    desc: 'Casi todo su ejército vuela y no necesita puentes, incluidos sus obreros. Unidades caras y frágiles contra antiaéreos: muy móviles pero castigan los errores.',
    perks: ['Obreros y ejército voladores', 'Ignoran puentes y abismo', 'Nido disponible desde la Era I'],
    difficulty: 'Difícil',
  },
};

// ---------------------------------------------------------------------
//  UNIDADES
//  speed en casillas/s, range de borde a borde, cd = segundos entre ataques
// ---------------------------------------------------------------------
export const UNITS = {
  // ---------------- FORJA ----------------
  f_peon: { faction: 'forja', name: 'Peón', role: 'Obrero', model: 'f_worker', worker: true,
    desc: 'Recolecta Éter y Mineral, construye edificios y puentes y repara.',
    cost: { e: 50, m: 0 }, pop: 1, time: 12, hp: 60, armor: 0, speed: 3.0, radius: 0.38, vision: 8, era: 1, from: 'core',
    attack: { dmg: 4, range: 0.4, cd: 1.3, air: false } },
  f_martillo: { faction: 'forja', name: 'Martillero', role: 'Infantería cuerpo a cuerpo', model: 'f_melee',
    desc: 'Infantería pesada. Aguanta mucho castigo. Ponlo delante de tus Fusileros.',
    cost: { e: 55, m: 10 }, pop: 1, time: 15, hp: 165, armor: 1, speed: 2.6, radius: 0.45, vision: 8, era: 1, from: 'barracks',
    attack: { dmg: 12, range: 0.4, cd: 1.3, air: false } },
  f_fusil: { faction: 'forja', name: 'Fusilero', role: 'Infantería a distancia', model: 'f_ranged',
    desc: 'Dispara a tierra y aire. Barato y versátil; sus remaches de punta hacen +40% de daño a lo que vuela.',
    cost: { e: 65, m: 10 }, pop: 1, time: 14, hp: 82, armor: 0, speed: 2.8, radius: 0.4, vision: 9, era: 1, from: 'barracks',
    attack: { dmg: 9, range: 6.5, cd: 1.1, air: true, proj: 'bullet', bonus: { air: 1.4 } } },
  f_automata: { faction: 'forja', name: 'Autómata', role: 'Mecha pesado', model: 'f_heavy',
    desc: 'Golpea en área a todo lo que tiene delante. Perfecto para romper líneas.',
    cost: { e: 140, m: 60 }, pop: 3, time: 28, hp: 440, armor: 3, speed: 2.2, radius: 0.75, vision: 8, era: 2, from: 'workshop',
    attack: { dmg: 30, range: 0.5, cd: 1.6, air: false, splash: 1.3 } },
  f_mortero: { faction: 'forja', name: 'Mortero', role: 'Artillería', model: 'f_artillery',
    desc: 'Alcance enorme y daño en área. Destroza edificios. No puede disparar de cerca ni a unidades aéreas.',
    cost: { e: 150, m: 80 }, pop: 3, time: 30, hp: 160, armor: 0, speed: 2.0, radius: 0.7, vision: 10, era: 2, from: 'workshop',
    attack: { dmg: 40, range: 13, minRange: 3, cd: 3.2, air: false, splash: 2.2, proj: 'shell' } },
  f_dirigible: { faction: 'forja', name: 'Dirigible', role: 'Bombardero y antiaéreo', model: 'f_air', air: true,
    desc: 'Lento y muy blindado. Suelta bombas de metralla que estallan en el aire o en el suelo: castiga grupos de tropas, edificios y bandadas de voladores.',
    cost: { e: 180, m: 100 }, pop: 4, time: 34, hp: 400, armor: 2, speed: 1.9, radius: 1.0, vision: 10, era: 2, from: 'airfield',
    attack: { dmg: 26, range: 3.5, cd: 2.2, air: true, splash: 1.8, proj: 'bomb' } },
  f_coloso: { faction: 'forja', name: 'Coloso', role: 'Élite', model: 'f_elite',
    desc: 'Una fortaleza andante con cañón doble. Dispara a tierra y aire.',
    cost: { e: 350, m: 250 }, pop: 6, time: 50, hp: 1300, armor: 4, speed: 1.8, radius: 1.1, vision: 11, era: 3, from: 'workshop',
    attack: { dmg: 45, range: 9, cd: 1.5, air: true, splash: 1.0, proj: 'shell' } },

  // ---------------- ESPESURA ----------------
  e_brote: { faction: 'espesura', name: 'Brote', role: 'Obrero', model: 'e_worker', worker: true,
    desc: 'Recolecta Éter y Mineral, construye edificios y puentes y repara.',
    cost: { e: 45, m: 0 }, pop: 1, time: 11, hp: 55, armor: 0, speed: 3.2, radius: 0.36, vision: 8, era: 1, from: 'core',
    attack: { dmg: 4, range: 0.4, cd: 1.3, air: false } },
  e_espino: { faction: 'espesura', name: 'Espino', role: 'Enjambre cuerpo a cuerpo', model: 'e_melee',
    desc: 'Barato y rapidísimo. Atácale en masa y rodea al enemigo.',
    cost: { e: 50, m: 0 }, pop: 1, time: 13, hp: 88, armor: 0, speed: 3.7, radius: 0.4, vision: 8, era: 1, from: 'barracks',
    attack: { dmg: 8, range: 0.4, cd: 0.9, air: false } },
  e_esporas: { faction: 'espesura', name: 'Lanzaesporas', role: 'A distancia / antiaéreo', model: 'e_ranged',
    desc: 'Lanza esporas a tierra y aire. Daño extra contra unidades voladoras.',
    cost: { e: 60, m: 10 }, pop: 1, time: 14, hp: 65, armor: 0, speed: 3.0, radius: 0.4, vision: 9, era: 1, from: 'barracks',
    attack: { dmg: 8, range: 6.5, cd: 1.1, air: true, proj: 'spore' } },
  e_cazadora: { faction: 'espesura', name: 'Cazadora', role: 'Asesina rápida', model: 'e_hunter',
    desc: 'Muy rápida y letal. Ideal para cazar obreros, artillería y unidades a distancia.',
    cost: { e: 110, m: 30 }, pop: 2, time: 22, hp: 230, armor: 1, speed: 4.3, radius: 0.55, vision: 9, era: 2, from: 'workshop',
    attack: { dmg: 22, range: 0.5, cd: 1.0, air: false, bonus: { light: 1.4 } } },
  e_musgo: { faction: 'espesura', name: 'Musgo Curandero', role: 'Apoyo', model: 'e_healer',
    desc: 'No ataca. Cura automáticamente a las unidades aliadas heridas cercanas.',
    cost: { e: 90, m: 60 }, pop: 2, time: 22, hp: 130, armor: 0, speed: 2.9, radius: 0.5, vision: 9, era: 2, from: 'workshop',
    heal: { amount: 11, range: 5, cd: 1.0 } },
  e_polilla: { faction: 'espesura', name: 'Polilla Gigante', role: 'Caza aéreo', model: 'e_air', air: true,
    desc: 'Vuela sobre el abismo y ataca a tierra y aire. Rápida y versátil.',
    cost: { e: 130, m: 70 }, pop: 3, time: 28, hp: 210, armor: 0, speed: 4.0, radius: 0.8, vision: 10, era: 2, from: 'airfield',
    attack: { dmg: 14, range: 4, cd: 1.0, air: true, proj: 'spore' } },
  e_raiz: { faction: 'espesura', name: 'Raíz Ancestral', role: 'Élite', model: 'e_elite',
    desc: 'Un árbol colosal que aplasta todo a su alrededor. Arrasa edificios.',
    cost: { e: 320, m: 200 }, pop: 6, time: 50, hp: 1550, armor: 3, speed: 1.9, radius: 1.15, vision: 10, era: 3, from: 'workshop',
    attack: { dmg: 50, range: 0.8, cd: 1.8, air: false, splash: 2.0 } },

  // ---------------- ALADOS ----------------
  a_recolector: { faction: 'alados', name: 'Recolector Alado', role: 'Obrero volador', model: 'a_worker', worker: true, air: true,
    desc: 'Obrero que vuela: puede trabajar en cualquier isla sin puentes. Recolecta un poco más despacio que los obreros de tierra (va directo, pero sus garras no rascan tanto). Construye y repara.', gatherRate: 0.8,
    cost: { e: 60, m: 0 }, pop: 1, time: 13, hp: 50, armor: 0, speed: 3.4, radius: 0.38, vision: 8, era: 1, from: 'core',
    attack: { dmg: 3, range: 0.4, cd: 1.3, air: true } },
  a_guardian: { faction: 'alados', name: 'Guardián', role: 'Infantería cuerpo a cuerpo', model: 'a_melee',
    desc: 'Lancero terrestre con armadura. Defiende la base y protege a tus Arqueros.',
    cost: { e: 70, m: 10 }, pop: 1, time: 16, hp: 150, armor: 2, speed: 2.7, radius: 0.45, vision: 8, era: 1, from: 'barracks',
    attack: { dmg: 11, range: 0.5, cd: 1.2, air: false } },
  a_arquero: { faction: 'alados', name: 'Arquero del Viento', role: 'A distancia / antiaéreo', model: 'a_ranged',
    desc: 'Gran alcance. Hace daño extra a unidades voladoras.',
    cost: { e: 65, m: 15 }, pop: 1, time: 16, hp: 70, armor: 0, speed: 3.0, radius: 0.4, vision: 10, era: 1, from: 'barracks',
    attack: { dmg: 9, range: 7, cd: 1.1, air: true, proj: 'arrow' } },
  a_halcon: { faction: 'alados', name: 'Halcón', role: 'Hostigador aéreo', model: 'a_light', air: true,
    desc: 'El más rápido del juego. Hostiga obreros y explora. Frágil.',
    cost: { e: 75, m: 25 }, pop: 1, time: 18, hp: 75, armor: 0, speed: 5.0, radius: 0.5, vision: 11, era: 1, from: 'airfield',
    attack: { dmg: 7, range: 4, cd: 0.9, air: true, proj: 'arrow' } },
  a_tormentero: { faction: 'alados', name: 'Tormentero', role: 'Hechicero aéreo', model: 'a_caster', air: true,
    desc: 'Lanza rayos que dañan en área a tierra y aire.',
    cost: { e: 150, m: 100 }, pop: 3, time: 30, hp: 190, armor: 0, speed: 3.2, radius: 0.65, vision: 10, era: 2, from: 'airfield',
    attack: { dmg: 22, range: 7, cd: 2.2, air: true, splash: 2.0, proj: 'bolt' } },
  a_grifo: { faction: 'alados', name: 'Grifo', role: 'Bestia aérea', model: 'a_heavy', air: true,
    desc: 'Bestia voladora acorazada que ataca cuerpo a cuerpo a tierra y aire.',
    cost: { e: 160, m: 60 }, pop: 3, time: 30, hp: 440, armor: 2, speed: 3.8, radius: 0.85, vision: 9, era: 2, from: 'airfield',
    attack: { dmg: 26, range: 0.8, cd: 1.4, air: true } },
  a_arca: { faction: 'alados', name: 'Arca Celeste', role: 'Élite', model: 'a_elite', air: true,
    desc: 'Nave sagrada con cañones de luz. Alcance largo contra tierra y aire.',
    cost: { e: 380, m: 260 }, pop: 6, time: 55, hp: 1150, armor: 3, speed: 2.2, radius: 1.2, vision: 12, era: 3, from: 'airfield',
    attack: { dmg: 34, range: 8, cd: 1.2, air: true, splash: 1.0, proj: 'bolt' } },
};

// ---------------- CAPITANES (héroes: uno por jugador) ----------------
Object.assign(UNITS, {
  f_capitan: { faction: 'forja', name: 'Comandante de Hierro', role: 'Capitán (héroe)', model: 'f_hero', hero: true,
    desc: 'Héroe único. Sube de nivel combatiendo (hasta nivel 5). Si cae, puedes volver a entrenarlo conservando su nivel.',
    cost: { e: 200, m: 120 }, pop: 4, time: 40, hp: 680, armor: 3, speed: 2.9, radius: 0.6, vision: 11, era: 1, from: 'core',
    attack: { dmg: 22, range: 5, cd: 1.1, air: true, proj: 'bullet' }, abilities: ['warcry', 'grenade', 'fortify'] },
  e_capitan: { faction: 'espesura', name: 'Druida Ancestral', role: 'Capitán (héroe)', model: 'e_hero', hero: true,
    desc: 'Héroe único. Sube de nivel combatiendo (hasta nivel 5). Si cae, puedes volver a entrenarlo conservando su nivel.',
    cost: { e: 200, m: 120 }, pop: 4, time: 40, hp: 620, armor: 2, speed: 3.3, radius: 0.6, vision: 11, era: 1, from: 'core',
    attack: { dmg: 20, range: 4.5, cd: 1.0, air: true, proj: 'spore' }, abilities: ['warcry', 'entangle', 'bloom'] },
  a_capitan: { faction: 'alados', name: 'Arconte Alado', role: 'Capitán (héroe)', model: 'a_hero', hero: true, air: true,
    desc: 'Héroe único y volador. Sube de nivel combatiendo (hasta nivel 5). Si cae, puedes volver a entrenarlo conservando su nivel.',
    cost: { e: 200, m: 120 }, pop: 4, time: 40, hp: 540, armor: 2, speed: 3.7, radius: 0.65, vision: 12, era: 1, from: 'core',
    attack: { dmg: 24, range: 5, cd: 1.1, air: true, proj: 'bolt' }, abilities: ['warcry', 'smite', 'eye'] },
  // ---------------- NEUTRALES ----------------
  n_golem: { faction: 'neutral', name: 'Gólem del Abismo', role: 'Guardián neutral', model: 'n_golem',
    desc: 'Protege los islotes. Al vencerlo obtienes recursos. Si te alejas, vuelve a su puesto y se cura.',
    cost: { e: 0, m: 0 }, bounty: { e: 45, m: 30 }, pop: 0, time: 0, hp: 340, armor: 2, speed: 2.3, radius: 0.7, vision: 7, era: 1,
    attack: { dmg: 14, range: 0.5, cd: 1.4, air: false } },
  n_sentinel: { faction: 'neutral', name: 'Centinela de Cristal', role: 'Guardián neutral', model: 'n_sentinel',
    desc: 'Obelisco vivo que dispara a tierra y aire. Al vencerlo obtienes recursos.',
    cost: { e: 0, m: 0 }, bounty: { e: 55, m: 15 }, pop: 0, time: 0, hp: 190, armor: 1, speed: 2.0, radius: 0.55, vision: 7, era: 1,
    attack: { dmg: 11, range: 5, cd: 1.2, air: true, proj: 'spore' } },
  n_titan: { faction: 'neutral', name: 'Titán Errante', role: 'Guardián neutral', model: 'n_titan',
    desc: 'Coloso que custodia las islas errantes y sus recursos ricos. Muy peligroso al principio. Gran botín.',
    cost: { e: 0, m: 0 }, bounty: { e: 140, m: 90 }, pop: 0, time: 0, hp: 820, armor: 3, speed: 2.0, radius: 1.0, vision: 7, era: 1,
    attack: { dmg: 26, range: 0.7, cd: 1.6, air: false, splash: 1.3 } },
});

// ---------------- HABILIDADES ----------------
// target: 'self' (instantánea), 'point' (clic en el suelo), 'unit' (clic en un enemigo)
export const ABILITIES = {
  shield: { name: 'Muro de escudos', target: 'self', cd: 20, dur: 6, desc: 'Durante 6 s recibe la mitad de daño, pero se mueve más despacio.' },
  overdrive: { name: 'Sobrecarga', target: 'self', cd: 25, dur: 6, desc: 'Durante 6 s ataca un 60% más rápido y corre un 40% más. Le cuesta un 10% de su vida.' },
  barrage: { name: 'Andanada', target: 'point', range: 15, cd: 30, desc: 'Lanza 5 proyectiles sobre una zona (radio 3). Ideal contra grupos y edificios.' },
  bombs: { name: 'Lluvia de bombas', target: 'self', cd: 25, desc: 'Suelta 6 bombas alrededor de sí mismo.' },
  siege: { name: 'Modo asedio', target: 'self', cd: 30, dur: 8, desc: 'Durante 8 s no puede moverse, pero gana +4 de alcance y dispara un 30% más rápido.' },
  frenzy: { name: 'Frenesí', target: 'self', cd: 18, dur: 5, desc: 'Durante 5 s ataca un 50% más rápido y corre un 30% más.' },
  spores: { name: 'Nube de esporas', target: 'point', range: 8, cd: 26, desc: 'Daña un poco y ralentiza un 50% a los enemigos de la zona durante 4 s.' },
  pounce: { name: 'Salto', target: 'unit', range: 8, cd: 14, desc: 'Salta sobre un enemigo, le hace 40 de daño y lo aturde un momento.' },
  bloom: { name: 'Floración', target: 'self', cd: 22, desc: 'Cura 70 de vida a todos los aliados cercanos (radio 5).' },
  root: { name: 'Enraizar', target: 'self', cd: 25, dur: 8, desc: 'Durante 8 s no puede moverse, gana +5 de armadura, se regenera y pega un 20% más.' },
  formation: { name: 'Formación', target: 'self', cd: 20, dur: 8, desc: 'Durante 8 s gana +3 de armadura, pero se mueve más despacio.' },
  volley: { name: 'Lluvia de flechas', target: 'point', range: 9, cd: 18, desc: 'Daña a todos los enemigos de la zona, en tierra y en el aire.' },
  eye: { name: 'Ojo del cielo', target: 'point', range: 40, cd: 30, desc: 'Revela una zona grande del mapa durante 10 s.' },
  storm: { name: 'Tormenta', target: 'point', range: 8, cd: 25, desc: 'Invoca una tormenta de 4 s que daña sin parar a los enemigos de la zona.' },
  dive: { name: 'Picado', target: 'unit', range: 7, cd: 16, desc: 'Se lanza en picado sobre un enemigo: 50 de daño y lo aturde 1,5 s.' },
  light: { name: 'Luz sagrada', target: 'self', cd: 35, desc: 'Cura 120 a los aliados cercanos y hace 50 de daño a los enemigos cercanos (radio 6).' },
  warcry: { name: 'Grito de guerra', target: 'self', cd: 30, dur: 8, desc: 'Los aliados cercanos (radio 8) hacen un 25% más de daño y corren un 20% más durante 8 s.' },
  grenade: { name: 'Granada de vapor', target: 'point', range: 8, cd: 14, desc: 'Explosión de 45 de daño en área que aturde 1 s.' },
  fortify: { name: 'Fortificar', target: 'self', cd: 35, dur: 10, desc: 'Las unidades y edificios aliados cercanos (radio 8) ganan +3 de armadura durante 10 s.' },
  entangle: { name: 'Raíces', target: 'point', range: 9, cd: 18, desc: 'Las raíces atrapan a los enemigos de la zona: no pueden moverse ni atacar durante 2,5 s.' },
  smite: { name: 'Juicio', target: 'unit', range: 7, cd: 14, desc: 'Un rayo sagrado hace 110 de daño a un objetivo.' },
};
for (const k in ABILITIES) ABILITIES[k].key = k;
const UNIT_AB = {
  f_martillo: ['shield'], f_automata: ['overdrive'], f_mortero: ['barrage'], f_dirigible: ['bombs'], f_coloso: ['siege'],
  e_espino: ['frenzy'], e_esporas: ['spores'], e_cazadora: ['pounce'], e_musgo: ['bloom'], e_raiz: ['root'],
  a_guardian: ['formation'], a_arquero: ['volley'], a_halcon: ['eye'], a_tormentero: ['storm'], a_grifo: ['dive'], a_arca: ['light'],
};
// Asedio de La Espesura (Era II)
UNITS.e_ariete = { faction: 'espesura', name: 'Escarabajo Ariete', role: 'Asedio', model: 'e_ram',
  desc: 'Escarabajo acorazado que embiste estructuras y unidades pesadas. Indefenso contra el aire.',
  cost: { e: 120, m: 70 }, pop: 3, time: 26, hp: 420, armor: 2, speed: 2.4, radius: 0.75, vision: 7, era: 2, from: 'workshop',
  attack: { dmg: 34, range: 0.5, cd: 2.0, air: false } };
UNIT_AB.e_ariete = ['frenzy'];
for (const k in UNIT_AB) UNITS[k].abilities = UNIT_AB[k];

// tipo de ataque / tipo de armadura de cada unidad
const TYPES = {
  f_peon: ['normal', 'ligera'], f_martillo: ['normal', 'pesada'], f_fusil: ['perforante', 'ligera'], f_automata: ['asedio', 'pesada'],
  f_mortero: ['asedio', 'pesada'], f_dirigible: ['asedio', 'aerea'], f_coloso: ['normal', 'pesada'], f_capitan: ['perforante', 'heroe'],
  e_brote: ['normal', 'ligera'], e_espino: ['normal', 'ligera'], e_esporas: ['perforante', 'ligera'], e_cazadora: ['normal', 'ligera'],
  e_musgo: ['magico', 'ligera'], e_polilla: ['perforante', 'aerea'], e_raiz: ['asedio', 'pesada'], e_ariete: ['asedio', 'pesada'], e_capitan: ['magico', 'heroe'],
  a_recolector: ['normal', 'aerea'], a_guardian: ['normal', 'pesada'], a_arquero: ['perforante', 'ligera'], a_halcon: ['perforante', 'aerea'],
  a_tormentero: ['magico', 'aerea'], a_grifo: ['asedio', 'aerea'], a_arca: ['magico', 'aerea'], a_capitan: ['magico', 'heroe'],
  n_golem: ['normal', 'pesada'], n_sentinel: ['magico', 'ligera'], n_titan: ['asedio', 'pesada'],
};
for (const k in TYPES) { const u = UNITS[k]; u.atkType = TYPES[k][0]; u.armorType = TYPES[k][1]; if (u.attack) u.attack.type = u.atkType; }

export const HERO_XP = [0, 80, 200, 380, 620];
export function heroLevel(xp) { let l = 1; for (let i = 1; i < HERO_XP.length; i++) if (xp >= HERO_XP[i]) l = i + 1; return l; }
export function heroMult(lvl) { return 1 + 0.15 * (lvl - 1); }

// 'light' = unidades frágiles (bonus de Cazadora)
for (const k in UNITS) {
  const u = UNITS[k];
  u.key = k;
  u.light = u.hp <= 90 || !!u.attack?.proj;
}

// ---------------------------------------------------------------------
//  EDIFICIOS (genéricos con nombre por facción)
// ---------------------------------------------------------------------
export const BUILDINGS = {
  core: { size: 5, hp: 2000, armor: 2, cost: { e: 350, m: 250 }, time: 70, pop: 12, dropoff: true, vision: 10, era: 1,
    desc: 'El corazón de tu imperio. Entrena obreros, recibe recursos y desbloquea las Eras. ¡Si pierdes todos tus Núcleos, pierdes!' },
  house: { size: 2, hp: 400, armor: 1, cost: { e: 0, m: 75 }, time: 18, pop: 10, vision: 6, era: 1,
    desc: '+10 de población máxima. Necesitas más a medida que crece tu ejército.' },
  barracks: { size: 4, hp: 1000, armor: 1, cost: { e: 80, m: 140 }, time: 40, vision: 7, era: 1,
    desc: 'Entrena la infantería básica.' },
  workshop: { size: 4, hp: 1100, armor: 1, cost: { e: 150, m: 200 }, time: 50, vision: 7, era: 2, req: 'barracks',
    desc: 'Entrena unidades avanzadas y de élite. Requiere Era II.' },
  airfield: { size: 4, hp: 900, armor: 1, cost: { e: 150, m: 150 }, time: 45, vision: 8, era: 2, req: 'barracks',
    desc: 'Entrena unidades aéreas. Vuelan sobre el abismo sin necesitar puentes.' },
  tower: { size: 2, hp: 550, armor: 2, cost: { e: 50, m: 120 }, time: 30, vision: 11, era: 1,
    attack: { dmg: 13, range: 8, cd: 1.0, air: true, proj: 'bullet' },
    desc: 'Defensa fija. Dispara a tierra y aire.' },
  depot: { size: 3, hp: 600, armor: 1, cost: { e: 50, m: 100 }, time: 28, dropoff: true, vision: 7, era: 1,
    desc: 'Punto de entrega de recursos. Constrúyelo junto a recursos lejanos para recolectar más rápido.' },
  arsenal: { size: 3, hp: 800, armor: 1, cost: { e: 100, m: 150 }, time: 40, vision: 7, era: 1, req: 'barracks',
    desc: 'Investiga mejoras de Armas (+12% daño) y Blindaje (+1 armadura) para todas tus unidades, y la mejora especial de tu facción.' },
  wall: { size: 1, hp: 450, armor: 3, cost: { e: 0, m: 6 }, time: 4, vision: 2, era: 1, wall: true,
    desc: 'Tramo de muralla. Haz clic en el inicio y en el final para levantar una línea entera. Bloquea el paso a todos (también a ti): pon una Puerta para que pasen tus tropas.' },
  gate: { size: 1, hp: 900, armor: 4, cost: { e: 10, m: 40 }, time: 10, vision: 4, era: 1, gate: true,
    desc: 'Puerta levadiza. Colócala sobre un tramo de tu muralla (lo sustituye) o en un hueco. En modo automático se abre sola cuando llegan tus tropas y se cierra si hay enemigos cerca. También puedes abrirla o cerrarla a mano.' },
  road: { size: 1, hp: 150, armor: 0, cost: { e: 0, m: 2 }, time: 1.2, vision: 0, era: 1, road: true,
    desc: 'Tramo de camino. Haz clic en el inicio y en el final para trazar una línea. Las unidades terrestres van un 35% más rápido sobre él y lo prefieren al calcular sus rutas. No bloquea el paso (el enemigo también lo usa).' },
};
export const ROAD_SPEED = 1.35;
// las torres disparan perforante; los edificios son estructuras
BUILDINGS.tower.attack.type = 'perforante';
for (const k in BUILDINGS) BUILDINGS[k].key = k;

export const BUILDING_NAMES = {
  forja: { core: 'Núcleo de Forja', house: 'Barracón', barracks: 'Cuartel', workshop: 'Taller Pesado', airfield: 'Hangar', tower: 'Torreta', depot: 'Almacén', arsenal: 'Arsenal', wall: 'Muralla de hierro', gate: 'Rastrillo de hierro', road: 'Calzada de adoquines' },
  espesura: { core: 'Corazón Arbóreo', house: 'Madriguera', barracks: 'Semillero', workshop: 'Guarida', airfield: 'Colmena', tower: 'Espina Vigía', depot: 'Raíz Almacén', arsenal: 'Simbionte', wall: 'Seto de espinas', gate: 'Portón de raíces', road: 'Sendero de musgo' },
  alados: { core: 'Santuario', house: 'Pabellón', barracks: 'Cuartel del Viento', workshop: 'Templo', airfield: 'Nido', tower: 'Aguja de Luz', depot: 'Granero Celeste', arsenal: 'Armería Sagrada', wall: 'Muro de mármol', gate: 'Puerta de mármol', road: 'Vía de losas' },
};

// Edificios disponibles por facción (orden = orden de los botones)
export const FACTION_BUILDINGS = {
  forja: ['house', 'barracks', 'depot', 'tower', 'wall', 'gate', 'road', 'arsenal', 'workshop', 'airfield', 'core'],
  espesura: ['house', 'barracks', 'depot', 'tower', 'wall', 'gate', 'road', 'arsenal', 'workshop', 'airfield', 'core'],
  alados: ['house', 'barracks', 'airfield', 'depot', 'tower', 'wall', 'gate', 'road', 'arsenal', 'core'],
};
// tramos que se trazan como una línea (clic de inicio y clic de final)
export const LINE_BUILDINGS = new Set(['wall', 'road']);
// estructuras "menores": no cuentan para seguir vivo y los soldados no las atacan solos
export const MINOR_BUILDINGS = new Set(['wall', 'gate', 'road']);
// fracción del coste que se recupera al demoler (proporcional a la vida que le queda)
export const DEMOLISH_REFUND = 0.5;

// ---------------------------------------------------------------------
//  BOTS
// ---------------------------------------------------------------------
export const BOT_LEVELS = {
  facil: { name: 'Fácil', desc: 'Aprende a jugar. Ataca poco y tarde.' },
  normal: { name: 'Normal', desc: 'Un rival equilibrado que se expande y contraataca.' },
  dificil: { name: 'Difícil', desc: 'Economía rápida, oleadas coordinadas, acoso y micro.' },
  experto: { name: 'Experto', desc: 'Juega con estrategias de jugador avanzado: presión temprana, expansiones, ataques en varios frentes y retiradas a tiempo.' },
};

export function buildingDef(faction, key) {
  const b = BUILDINGS[key];
  if (!b) return null;
  let d = b;
  if (faction === 'forja') d = { ...b, hp: Math.round(b.hp * 1.25) };
  if (faction === 'alados' && key === 'airfield') d = { ...d, era: 1, cost: { e: 100, m: 130 } };
  return d;
}

export function buildingName(faction, key) {
  return BUILDING_NAMES[faction]?.[key] || key;
}

export function trainList(faction, bkey) {
  const out = [];
  for (const k in UNITS) {
    const u = UNITS[k];
    if (u.faction === faction && u.from === bkey) out.push(k);
  }
  return out;
}

// ---------------------------------------------------------------------
//  INVESTIGACIONES
// ---------------------------------------------------------------------
export const RESEARCH = {
  era2: { name: 'Avanzar a Era II', at: 'core', cost: { e: 200, m: 150 }, time: 60, era: 1,
    desc: 'Desbloquea unidades avanzadas, Taller/Guarida y unidades aéreas.' },
  era3: { name: 'Avanzar a Era III', at: 'core', cost: { e: 350, m: 300 }, time: 90, era: 2, needEra: 2,
    desc: 'Desbloquea las unidades de Élite y las mejoras de nivel II.' },
  weapons1: { name: 'Armas I', at: 'arsenal', cost: { e: 100, m: 100 }, time: 45, era: 1,
    desc: '+12% de daño para todas tus unidades y torres.' },
  weapons2: { name: 'Armas II', at: 'arsenal', cost: { e: 200, m: 200 }, time: 60, era: 2, needs: 'weapons1',
    desc: '+12% de daño adicional. Requiere Era II.' },
  armor1: { name: 'Blindaje I', at: 'arsenal', cost: { e: 100, m: 100 }, time: 45, era: 1,
    desc: '+1 de armadura para todas tus unidades.' },
  armor2: { name: 'Blindaje II', at: 'arsenal', cost: { e: 200, m: 200 }, time: 60, era: 2, needs: 'armor1',
    desc: '+1 de armadura adicional. Requiere Era II.' },
  weapons3: { name: 'Armas III', at: 'arsenal', cost: { e: 300, m: 300 }, time: 75, era: 3, needs: 'weapons2',
    desc: '+12% de daño adicional. Requiere Era III.' },
  armor3: { name: 'Blindaje III', at: 'arsenal', cost: { e: 300, m: 300 }, time: 75, era: 3, needs: 'armor2',
    desc: '+1 de armadura adicional. Requiere Era III.' },
  march: { name: 'Marcha forzada', at: 'arsenal', cost: { e: 150, m: 100 }, time: 50, era: 2,
    desc: 'Tus unidades terrestres de combate son un 12% más rápidas.' },
  range1: { name: 'Puntería', at: 'barracks', cost: { e: 125, m: 125 }, time: 50, era: 2,
    desc: '+1 de alcance para tus unidades y torres de ataque perforante (fusileros, arqueros, lanzaesporas…).' },
  masonry: { name: 'Mampostería', at: 'core', cost: { e: 100, m: 200 }, time: 50, era: 2,
    desc: 'Tus edificios y murallas ganan un 20% de vida y +1 de armadura.' },
  scouting: { name: 'Exploradores', at: 'core', cost: { e: 75, m: 50 }, time: 35, era: 1,
    desc: '+2 de visión para todas tus unidades. Ver antes es decidir antes.' },
  gather1: { name: 'Herramientas I', at: 'core', cost: { e: 75, m: 75 }, time: 40, era: 1,
    desc: 'Tus obreros cargan +1 de recursos por viaje (+20%).' },
  gather2: { name: 'Herramientas II', at: 'core', cost: { e: 150, m: 150 }, time: 55, era: 2, needs: 'gather1',
    desc: 'Tus obreros cargan +1 de recursos adicional por viaje. Requiere Era II.' },
  f_rivets: { name: 'Remaches reforzados', at: 'arsenal', faction: 'forja', cost: { e: 150, m: 200 }, time: 60, era: 2,
    desc: 'Especial de La Forja: tus edificios ganan +2 de armadura y tus torres hacen un 30% más de daño.' },
  e_sap: { name: 'Savia viva', at: 'arsenal', faction: 'espesura', cost: { e: 150, m: 150 }, time: 60, era: 2,
    desc: 'Especial de La Espesura: tus unidades se regeneran en cualquier lugar, no solo cerca de tus edificios.' },
  a_winds: { name: 'Vientos favorables', at: 'arsenal', faction: 'alados', cost: { e: 150, m: 150 }, time: 60, era: 2,
    desc: 'Especial de Los Alados: tus unidades voladoras son un 20% más rápidas.' },
};
for (const k in RESEARCH) RESEARCH[k].key = k;
export const TRADE = { give: 100, get: 60 };

// ---------------------------------------------------------------------
//  PUENTES
// ---------------------------------------------------------------------
export const BRIDGE = { maxLen: 16, costPerTile: 8, timePerTile: 1.6, hpBase: 350, hpPerTile: 40 };
export function bridgeCost(faction, len) {
  const per = faction === 'forja' ? BRIDGE.costPerTile / 2 : BRIDGE.costPerTile;
  return { e: 0, m: Math.ceil(per * len) };
}
export function bridgeTime(faction, len) {
  return BRIDGE.timePerTile * len * (faction === 'forja' ? 0.5 : 1);
}

// ---------------------------------------------------------------------
//  FAROS
// ---------------------------------------------------------------------
// Los Faros dan recursos (pasivos y activos), no la victoria: la victoria por Faros es una opción de sala.
//  - pasivo: Éter y Mineral por segundo (el Faro central, el doble)
//  - activo: cada `condenseEvery` s el Faro condensa un cristal rico junto a él que hay que recolectar
export const FARO = {
  radius: 6.5, capRate: 9, eterPerSec: 1.6, mineralPerSec: 0.8, centralMult: 2, vision: 13, gloriaPerSec: 0.3,
  condenseEvery: 50, condenseAmount: 500, condenseMax: 2,
};

// ---------------------------------------------------------------------
//  UTILIDADES
// ---------------------------------------------------------------------
export function canAfford(res, cost) { return res.e >= cost.e && res.m >= cost.m; }
export function fmtCost(c) {
  const p = [];
  if (c.e) p.push(c.e + ' Éter');
  if (c.m) p.push(c.m + ' Mineral');
  return p.join(' · ') || 'Gratis';
}
export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + ':' + String(s).padStart(2, '0');
}
export function armorTypeOf(t) {
  if (t.isBuilding || t.kind === 'b' || t.kind === 'br') return 'estructura';
  return t.def?.armorType || 'ligera';
}
export function damageVs(attack, target, weaponsLvl = 0) {
  let d = attack.dmg * (1 + 0.12 * weaponsLvl);
  const row = COUNTER[attack.type || 'normal'];
  d *= row[armorTypeOf(target)] ?? 1;
  const b = attack.bonus;
  if (b) {
    if (b.building && target.isBuilding) d *= b.building;
    if (b.air && target.air) d *= b.air;
    if (b.light && target.light) d *= b.light;
  }
  return d;
}

// Mapa determinista de tamaño
export function mapSizeFor(players, modeKey) {
  const m = MODES[modeKey] || MODES.normal;
  const n = Math.max(2, players);
  // crece rápido al principio y más despacio con muchos jugadores
  const base = n <= 8 ? 128 + n * 11 : 216 + (n - 8) * 10;
  return Math.round(base * m.scale / 2) * 2;
}
export function faroCount(players) { return players <= 3 ? 3 : players <= 8 ? 5 : players <= 14 ? 7 : 9; }
