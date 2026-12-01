// =====================================================================
//  DUELO - Armas (compartido cliente + servidor)
//  Una sola arma en la mano (más la patada, siempre disponible). Las armas
//  se recogen del suelo; sin munición solo sirven para lanzarlas a la cara
//  de alguien. TTK bajo: dos o tres impactos y fuera.
//
//  kind: 'hit' = impacto instantáneo (rayo), 'proj' = proyectil simulado,
//        'melee' = cuerpo a cuerpo
// =====================================================================
export const WEAPONS = [
  { id: 0, key: 'patada', name: 'Patada', fac: null, kind: 'melee', dmg: 25, head: 1, rof: 0.55, ammo: Infinity, range: 2.3, knock: 11, color: '#ffffff' },
  { id: 1, key: 'revolver', name: 'Revólver de remaches', fac: 'forja', kind: 'hit', weight: 5, dmg: 42, head: 2.4, rof: 0.3, ammo: 8, spread: 0.003, range: 120, knock: 2, recoil: 0.06, color: '#e0a050' },
  { id: 2, key: 'escopeta', name: 'Escopeta de clavos', fac: 'forja', kind: 'hit', weight: 4, dmg: 13, head: 1.5, rof: 0.8, ammo: 6, pellets: 9, spread: 0.075, range: 32, knock: 1.1, recoil: 0.14, color: '#d07a3a' },
  { id: 3, key: 'vapor', name: 'Ametralladora de vapor', fac: 'forja', kind: 'hit', weight: 4, dmg: 14, head: 2, rof: 0.085, ammo: 36, auto: true, spread: 0.018, bloom: 0.004, range: 90, knock: 0.6, recoil: 0.025, color: '#c9c3b2' },
  { id: 4, key: 'rifle', name: 'Rifle de éter', fac: 'alados', kind: 'hit', weight: 2, dmg: 95, head: 2, rof: 1.25, ammo: 4, spread: 0, range: 220, knock: 4, recoil: 0.2, rail: true, color: '#9fd8ff' },
  { id: 5, key: 'ballesta', name: 'Ballesta de espinas', fac: 'espesura', kind: 'proj', weight: 3, pv: 'bolt', dmg: 68, head: 2, rof: 0.65, ammo: 6, speed: 75, grav: 5, radius: 0, knock: 3, recoil: 0.08, color: '#9be36f' },
  { id: 6, key: 'esporas', name: 'Lanzaesporas', fac: 'espesura', kind: 'proj', weight: 2, pv: 'orb', dmg: 85, head: 1, rof: 0.9, ammo: 5, speed: 30, grav: 0, radius: 3.6, knock: 14, selfKnock: 1.15, recoil: 0.12, color: '#c07bff' },
  { id: 7, key: 'jabalina', name: 'Jabalina alada', fac: 'alados', kind: 'proj', weight: 2, pv: 'spear', dmg: 110, head: 1.5, rof: 0.9, ammo: 2, speed: 46, grav: 9, radius: 0, knock: 9, recoil: 0.1, color: '#ffd36b' },
  // ---- segunda hornada (inspirada en la variedad de STRAFTAT, con armas del mundo de DERIVA) ----
  // model: arquetipo de modelo 3D · snd: sonido que reutiliza · pv: aspecto del proyectil
  { id: 8, key: 'pistola', name: 'Pistola de bolsillo', fac: 'forja', kind: 'hit', weight: 6, model: 'pistol', snd: 'w1', dmg: 24, head: 2.2, rof: 0.16, ammo: 12, spread: 0.006, range: 90, knock: 1.2, recoil: 0.04, color: '#c9c3b2' },
  { id: 9, key: 'gemelas', name: 'Pistolas gemelas', fac: 'forja', kind: 'hit', weight: 4, model: 'dual', snd: 'w1', dmg: 16, head: 2, rof: 0.09, ammo: 28, auto: true, spread: 0.024, bloom: 0.003, range: 70, knock: 0.8, recoil: 0.03, color: '#e0a050' },
  { id: 10, key: 'trabuco', name: 'Trabuco recortado', fac: 'forja', kind: 'hit', weight: 3, model: 'sawed', snd: 'w2', dmg: 11, head: 1.3, rof: 0.45, ammo: 2, pellets: 12, spread: 0.13, range: 16, knock: 2.6, recoil: 0.2, color: '#ff9a4a' },
  { id: 11, key: 'gatling', name: 'Gatling de vapor', fac: 'forja', kind: 'hit', weight: 1, model: 'gatling', snd: 'w3', dmg: 10, head: 1.8, rof: 0.05, ammo: 110, auto: true, spread: 0.034, bloom: 0.002, range: 80, knock: 0.5, recoil: 0.015, color: '#ffd36b' },
  { id: 12, key: 'carabina', name: 'Carabina de remaches', fac: 'forja', kind: 'hit', weight: 3, model: 'rifle', snd: 'w1', dmg: 52, head: 2, rof: 0.42, ammo: 7, spread: 0.002, range: 160, knock: 2, recoil: 0.08, color: '#d07a3a' },
  { id: 13, key: 'aguijon', name: 'Aguijón', fac: 'espesura', kind: 'hit', weight: 4, model: 'smg', snd: 'w3', dmg: 15, head: 1.8, rof: 0.07, ammo: 30, auto: true, spread: 0.03, bloom: 0.003, range: 60, knock: 0.6, recoil: 0.025, color: '#9be36f' },
  { id: 14, key: 'cohetes', name: 'Lanzacohetes de la Forja', fac: 'forja', kind: 'proj', weight: 1, model: 'launcher', snd: 'w6', pv: 'rocket', dmg: 120, head: 1, rof: 1.0, ammo: 2, speed: 34, grav: 0, radius: 4.2, knock: 18, selfKnock: 1.35, recoil: 0.15, color: '#ff7a2a' },
  { id: 15, key: 'granadero', name: 'Granadero de éter', fac: 'alados', kind: 'proj', weight: 2, model: 'grenade', snd: 'w6', pv: 'grenade', dmg: 95, head: 1, rof: 0.8, ammo: 3, speed: 22, grav: 16, radius: 4, knock: 15, selfKnock: 1.15, recoil: 0.1, color: '#9fd8ff' },
  { id: 16, key: 'arpon', name: 'Arpón de cazador', fac: 'espesura', kind: 'proj', weight: 2, model: 'harpoon', snd: 'w5', pv: 'spear', dmg: 75, head: 2, rof: 1.0, ammo: 3, speed: 62, grav: 3, radius: 0, knock: 22, recoil: 0.1, color: '#c8ff9a' },
  { id: 17, key: 'sable', name: 'Sable de latón', fac: 'alados', kind: 'melee', weight: 3, model: 'sword', snd: 'kick', dmg: 60, head: 1, rof: 0.55, ammo: 999, range: 2.9, knock: 7, lunge: 12, color: '#e3bb5a' },
  { id: 18, key: 'martillo', name: 'Martillo de la Forja', fac: 'forja', kind: 'melee', weight: 2, model: 'hammer', snd: 'kickhit', dmg: 80, head: 1, rof: 1.0, ammo: 999, range: 2.6, knock: 21, color: '#ff8a3a' },
  { id: 19, key: 'cristal', name: 'Rifle de cristal', fac: 'alados', kind: 'hit', weight: 1, model: 'rifle', snd: 'w4', dmg: 130, head: 2, rof: 1.6, ammo: 3, spread: 0, range: 250, knock: 5, recoil: 0.22, rail: true, color: '#e6fffb' },
  { id: 20, key: 'espinos', name: 'Lanzaespinos', fac: 'espesura', kind: 'hit', weight: 3, model: 'sawed', snd: 'w5', dmg: 21, head: 1.8, rof: 0.55, ammo: 6, pellets: 5, spread: 0.035, range: 45, knock: 1.4, recoil: 0.1, color: '#6fbf4c' },
];
// arma lanzada (cualquier arma, también vacía)
export const THROWN = { dmg: 30, speed: 30, grav: 14, knock: 9 };
export const PICKABLE = WEAPONS.filter((w) => w.id > 0).map((w) => w.id);
// las de cuerpo a cuerpo no gastan: no se muestra munición
export const isMelee = (w) => WEAPONS[w]?.kind === 'melee';

// daño con caída por distancia para las de perdigones
export function damageAt(w, dist, head) {
  let d = w.dmg * (head ? w.head : 1);
  if (w.pellets) d *= Math.max(0.35, 1 - Math.max(0, dist - 8) / 26);
  return d;
}

// dirección con dispersión determinista (semilla = nº de disparo) para que cliente y servidor coincidan
export function spreadDir(dir, spread, seed, i = 0) {
  if (!spread) return dir;
  let s = (seed * 9301 + i * 49297 + 233280) % 233280;
  const r1 = (s = (s * 9301 + 49297) % 233280) / 233280, r2 = (s = (s * 9301 + 49297) % 233280) / 233280;
  const a = r1 * Math.PI * 2, m = Math.sqrt(r2) * spread;
  // base ortonormal alrededor de dir
  const [dx, dy, dz] = dir;
  let ux = 0, uy = 1, uz = 0;
  if (Math.abs(dy) > 0.95) { ux = 1; uy = 0; }
  let rx = dy * uz - dz * uy, ry = dz * ux - dx * uz, rz = dx * uy - dy * ux;
  const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
  const vx = ry * dz - rz * dy, vy = rz * dx - rx * dz, vz = rx * dy - ry * dx;
  const ox = Math.cos(a) * m, oy = Math.sin(a) * m;
  const x = dx + rx * ox + vx * oy, y = dy + ry * ox + vy * oy, z = dz + rz * ox + vz * oy;
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}
