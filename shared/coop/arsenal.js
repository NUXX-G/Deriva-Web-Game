// =====================================================================
//  EXPEDICIÓN - Arsenal automático (estilo "supervivientes")
//  Las armas disparan solas al enemigo más cercano; el jugador solo se
//  mueve (y esquiva). Al subir de nivel se elige 1 de 3: un arma nueva
//  (hasta 6), subir de nivel una que ya tienes (hasta 5) o un pasivo.
// =====================================================================
import { BOONS, BOON_BY } from './defs.js';

// kind: arc (golpe en arco), bolt (proyectil), cone (perdigones), fan (abanico), orbit (orbes que
// giran alrededor), aura (daño continuo alrededor), zone (zona en el suelo), chain (rayo que salta),
// slam (golpe en área), gale (torbellino que atraviesa)
export const AUTO = {
  martillo: { name: 'Martillazo', icon: '⚒', kind: 'arc', start: 'forja', dmg: 34, range: 4.2, arc: 3.4, cd: 0.95, knock: 5, desc: 'Golpe en arco al enemigo más cercano.' },
  esporas: { name: 'Esporas', icon: '✿', kind: 'bolt', start: 'espesura', dmg: 22, speed: 19, range: 18, cd: 0.85, homing: 2.6, n: 1, proj: 'spore', desc: 'Esporas que buscan al enemigo.' },
  flechas: { name: 'Flechas', icon: '➶', kind: 'bolt', start: 'alados', dmg: 15, speed: 40, range: 24, cd: 0.5, pierce: 1, n: 1, proj: 'arrow', desc: 'Flechas rápidas que atraviesan.' },
  metralla: { name: 'Metralla', icon: '✸', kind: 'cone', dmg: 12, pellets: 6, spread: 0.65, range: 10, speed: 30, cd: 2.1, knock: 3, proj: 'shot', desc: 'Ráfaga de clavos a bocajarro.' },
  orbes: { name: 'Orbes de éter', icon: '◉', kind: 'orbit', dmg: 15, n: 2, radius: 2.6, spin: 2.6, tick: 0.45, desc: 'Orbes que giran a tu alrededor y queman lo que tocan.' },
  aura: { name: 'Calor de fragua', icon: '♨', kind: 'aura', dmg: 7, radius: 2.7, tick: 0.5, desc: 'Daño continuo a todo lo que se acerque.' },
  raices: { name: 'Raíces', icon: '❦', kind: 'zone', dmg: 11, radius: 3.2, dur: 3, slow: 0.55, cd: 4.2, range: 12, desc: 'Brotan raíces bajo un grupo: dañan y frenan.' },
  rayo: { name: 'Rayo de faro', icon: 'ϟ', kind: 'chain', dmg: 28, n: 3, range: 12, cd: 2.4, desc: 'Un rayo que salta entre enemigos.' },
  yunque: { name: 'Yunque', icon: '▼', kind: 'slam', dmg: 70, radius: 4.2, cd: 5.8, knock: 8, stun: 0.8, desc: 'Cae un yunque sobre el grupo más grande cercano.' },
  plumas: { name: 'Abanico de plumas', icon: '⋔', kind: 'fan', dmg: 16, count: 5, spread: 0.95, speed: 34, range: 16, cd: 2.3, pierce: 1, proj: 'feather', desc: 'Un abanico de plumas que atraviesan.' },
  vendaval: { name: 'Vendaval', icon: '≋', kind: 'gale', dmg: 14, speed: 9, range: 30, cd: 4.6, r: 1.4, proj: 'gale', desc: 'Un torbellino que avanza arrasando.' },
};
export const AUTO_KEYS = Object.keys(AUTO);
export const START_WEAPON = { forja: 'martillo', espesura: 'esporas', alados: 'flechas' };
export const MAX_WEAPONS = 6, MAX_WLVL = 5;

// estadísticas de un arma a un nivel (1..5) con los pasivos del jugador
export function weaponAt(key, lvl, st) {
  const A = AUTO[key];
  const L = Math.max(1, Math.min(MAX_WLVL, lvl)) - 1;
  const extra = Math.floor(L / 2) + (st?.multi || 0); // +1 proyectil/orbe/salto en los niveles 3 y 5 y por Reflejo
  return {
    ...A,
    dmg: A.dmg * (1 + 0.28 * L) * (st?.dmg || 1),
    cd: (A.cd || 0) * (1 - 0.07 * L) * (st?.cdMul || 1) / (st?.atkSpeed || 1),
    n: (A.n || 0) + (A.n ? extra : 0),
    count: (A.count || 0) + (A.count ? extra : 0),
    pellets: (A.pellets || 0) + (A.pellets ? extra * 2 : 0),
    radius: (A.radius || 0) * (1 + 0.1 * L) * (st?.area || 1),
    range: (A.range || 0) * (1 + 0.05 * L),
    pierce: (A.pierce || 0) + (L >= 3 ? 1 : 0),
  };
}

// experiencia para pasar del nivel l al l+1
export const xpNeed = (l) => Math.round(3 + l * 3 + l * l * 0.5);

// pasivos que se pueden elegir al subir de nivel (los de las islas siguen siendo las "mejoras")
export const PASSIVE_MAX = { filo: 5, prisa: 5, viento: 4, coraza: 5, regen: 4, ojo: 4, sangre: 3, aliento: 2, chispa: 3, racimo: 3, eco: 4, escudo: 3, multi: 2, fenix: 1, titan: 2, iman: 4, area: 4 };
export const EXTRA_PASSIVES = [
  { key: 'iman', name: 'Imán de éter', desc: 'Atraes el éter desde un 40 % más lejos.', rare: 0, icon: '⊙' },
  { key: 'area', name: 'Mareas', desc: '+12 % de área de las armas.', rare: 0, icon: '◌' },
];
for (const b of EXTRA_PASSIVES) if (!BOON_BY[b.key]) { BOONS.push(b); BOON_BY[b.key] = b; }

// nombre/icono/descripción de una opción ('w:clave' arma, 'b:clave' pasivo)
export function choiceInfo(c, weapons = {}, boons = {}) {
  const [t, k] = c.split(':');
  if (t === 'w') {
    const A = AUTO[k]; const have = weapons[k] || 0;
    return { kind: 'w', key: k, name: A.name, icon: A.icon, desc: have ? `Nivel ${have + 1}: más daño${(have + 1) % 2 ? '' : ', +1 proyectil'} y menos recarga.` : A.desc, lvl: have + 1, rare: have ? 0 : 1, isNew: !have };
  }
  const B = BOON_BY[k];
  return { kind: 'b', key: k, name: B?.name || k, icon: B?.icon || '✦', desc: B?.desc || '', lvl: (boons[k] || 0) + 1, rare: B?.rare || 0 };
}

// tres opciones al subir de nivel
export function levelChoices(R, weapons, boons) {
  const owned = Object.keys(weapons);
  const pool = [];
  for (const k of owned) if (weapons[k] < MAX_WLVL) pool.push(['w:' + k, 3]);
  if (owned.length < MAX_WEAPONS) for (const k of AUTO_KEYS) if (!weapons[k] && !AUTO[k].start) pool.push(['w:' + k, 2]);
  for (const k of Object.keys(PASSIVE_MAX)) if ((boons[k] || 0) < PASSIVE_MAX[k] && BOON_BY[k]) pool.push(['b:' + k, BOON_BY[k].rare === 2 ? 0.4 : BOON_BY[k].rare === 1 ? 1 : 1.6]);
  const out = [];
  while (out.length < 3 && pool.length) {
    const tot = pool.reduce((s, p) => s + p[1], 0);
    let r = R() * tot, i = 0;
    for (; i < pool.length - 1; i++) { r -= pool[i][1]; if (r <= 0) break; }
    out.push(pool.splice(i, 1)[0][0]);
  }
  return out;
}
