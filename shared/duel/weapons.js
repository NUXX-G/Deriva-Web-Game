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
  { id: 1, key: 'revolver', name: 'Revólver de remaches', fac: 'forja', kind: 'hit', dmg: 42, head: 2.4, rof: 0.3, ammo: 8, spread: 0.003, range: 120, knock: 2, recoil: 0.06, color: '#e0a050' },
  { id: 2, key: 'escopeta', name: 'Escopeta de clavos', fac: 'forja', kind: 'hit', dmg: 13, head: 1.5, rof: 0.8, ammo: 6, pellets: 9, spread: 0.075, range: 32, knock: 1.1, recoil: 0.14, color: '#d07a3a' },
  { id: 3, key: 'vapor', name: 'Ametralladora de vapor', fac: 'forja', kind: 'hit', dmg: 14, head: 2, rof: 0.085, ammo: 36, auto: true, spread: 0.018, bloom: 0.004, range: 90, knock: 0.6, recoil: 0.025, color: '#c9c3b2' },
  { id: 4, key: 'rifle', name: 'Rifle de éter', fac: 'alados', kind: 'hit', dmg: 95, head: 2, rof: 1.25, ammo: 4, spread: 0, range: 220, knock: 4, recoil: 0.2, rail: true, color: '#9fd8ff' },
  { id: 5, key: 'ballesta', name: 'Ballesta de espinas', fac: 'espesura', kind: 'proj', dmg: 68, head: 2, rof: 0.65, ammo: 6, speed: 75, grav: 5, radius: 0, knock: 3, recoil: 0.08, color: '#9be36f' },
  { id: 6, key: 'esporas', name: 'Lanzaesporas', fac: 'espesura', kind: 'proj', dmg: 85, head: 1, rof: 0.9, ammo: 5, speed: 30, grav: 0, radius: 3.6, knock: 14, selfKnock: 1.15, recoil: 0.12, color: '#c07bff' },
  { id: 7, key: 'jabalina', name: 'Jabalina alada', fac: 'alados', kind: 'proj', dmg: 110, head: 1.5, rof: 0.9, ammo: 2, speed: 46, grav: 9, radius: 0, knock: 9, recoil: 0.1, color: '#ffd36b' },
];
// arma lanzada (cualquier arma, también vacía)
export const THROWN = { dmg: 30, speed: 30, grav: 14, knock: 9 };
export const PICKABLE = WEAPONS.filter((w) => w.id > 0).map((w) => w.id);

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
