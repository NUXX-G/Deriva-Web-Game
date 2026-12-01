// =====================================================================
//  DUELO - Movimiento y colisión (compartido cliente + servidor + bots)
//  Estilo Quake/Source: aceleración por dirección deseada, fricción en el
//  suelo, air-strafe (girar en el aire con A/D gana velocidad), bhop
//  (saltar justo al tocar suelo no aplica fricción), slide con impulso,
//  slide-jump, propulsor de éter con 2 cargas y escalones automáticos.
//  Colisión: caja del jugador contra cajas alineadas con los ejes.
// =====================================================================
export const MV = {
  G: 22, JUMP: 7.4, RUN: 8.8, CROUCH: 4.2, ACCEL: 11, FRICTION: 6.2, STOP: 3,
  AIR_ACCEL: 70, AIR_CAP: 0.95, // air strafe: tope de velocidad añadida por dirección
  SLIDE_BOOST: 3.8, SLIDE_MIN: 6.2, SLIDE_FRICTION: 0.7, SLIDE_T: 0.85, SLIDE_CD: 1.1,
  DASH: 11.5, DASH_CHARGES: 2, DASH_RECHARGE: 2.4,
  HALF: 0.34, H: 1.8, H_CROUCH: 1.1, EYE: 1.62, EYE_CROUCH: 0.98,
  STEP: 0.56, VMAX: 34, KILL_Y: -28, DT: 1 / 60,
  WALLJUMP: 7.0, WALLPUSH: 6.5, WALLJUMPS: 2, MANTLE: 1.6, // salto de pared y encaramarse a bordes
};

export function newMover(x, y, z, yaw = 0) {
  return {
    x, y, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0,
    ground: false, crouch: false, slide: 0, slideCd: 0, dash: MV.DASH_CHARGES, dashT: 0,
    jumpBuf: 0, coyote: 0, jumpHeld: false, landT: 0, padT: 0, airT: 0,
  };
}

export const heightOf = (m) => (m.crouch ? MV.H_CROUCH : MV.H);
export const eyeOf = (m) => (m.crouch ? MV.EYE_CROUCH : MV.EYE);

// ---------- colisión ----------
function overlaps(b, x, y, z, h) {
  const r = MV.HALF;
  return x + r > b[0] && x - r < b[3] && y + h > b[1] && y < b[4] && z + r > b[2] && z - r < b[5];
}
export function freeAt(map, x, y, z, h) {
  for (const b of map.boxes) if (overlaps(b, x, y, z, h)) return false;
  return true;
}

// ¿hay apoyo bajo los pies? Mira toda la planta (no solo el centro): en una escalera el centro
// queda sobre el escalón de abajo mientras los pies ya pisan el de arriba
export function supportAt(map, x, y, z, below = 0.35) {
  const r = MV.HALF - 0.02;
  for (const b of map.boxes) if (x + r > b[0] && x - r < b[3] && z + r > b[2] && z - r < b[5] && b[4] <= y + 0.1 && b[4] >= y - below) return true;
  return false;
}

// mueve por ejes y resuelve choques. Devuelve flags de contacto
function moveAxis(map, m, axis, d, h, ev) {
  if (!d) return;
  const r = MV.HALF;
  if (axis === 0) m.x += d; else if (axis === 1) m.y += d; else m.z += d;
  for (const b of map.boxes) {
    if (!overlaps(b, m.x, m.y, m.z, h)) continue;
    if (axis === 1) {
      if (d < 0) { m.y = b[4]; if (m.vy < 0) { if (m.vy < -9) ev.push(['land', -m.vy]); m.vy = 0; } m.ground = true; m.groundBox = b; }
      else { m.y = b[1] - h; if (m.vy > 0) m.vy = 0; }
      continue;
    }
    // escalón: si la caja es baja y hay sitio encima, subimos
    const top = b[4];
    if ((m.wasG || m.coyote > 0) && top - m.y <= MV.STEP && top - m.y > 0 && freeAt(map, m.x, top + 0.001, m.z, h)) { m.y = top + 0.001; m.stepped = true; continue; }
    if (axis === 0) { m.x = d > 0 ? b[0] - r - 1e-4 : b[3] + r + 1e-4; m.vx = 0; m.wallN = [d > 0 ? -1 : 1, 0]; }
    else { m.z = d > 0 ? b[2] - r - 1e-4 : b[5] + r + 1e-4; m.vz = 0; m.wallN = [0, d > 0 ? -1 : 1]; }
    m.wallT = 0.18; m.wallBox = b;
  }
}

function accelerate(m, wx, wz, wishspeed, accel, cap, dt) {
  const cur = m.vx * wx + m.vz * wz;
  const add = Math.min(wishspeed, cap) - cur;
  if (add <= 0) return;
  const a = Math.min(accel * wishspeed * dt, add);
  m.vx += a * wx; m.vz += a * wz;
}

// inp: { f, s (-1..1), jump (bool mantenido), crouch (bool), dash (bool flanco), yaw, pitch }
// devuelve eventos de sonido/efecto: ['jump'], ['land', v], ['slide'], ['dash'], ['pad']
export function stepMover(map, m, inp, dt = MV.DT) {
  const ev = [];
  m.yaw = inp.yaw ?? m.yaw; m.pitch = inp.pitch ?? m.pitch;
  m.slideCd = Math.max(0, m.slideCd - dt);
  m.padT = Math.max(0, m.padT - dt);
  if (m.dash < MV.DASH_CHARGES) { m.dashT += dt; if (m.dashT >= MV.DASH_RECHARGE) { m.dashT = 0; m.dash++; } }

  // agacharse (no se puede levantar si hay techo)
  const wantCrouch = !!inp.crouch;
  if (wantCrouch && !m.crouch) {
    m.crouch = true;
    const hs = Math.hypot(m.vx, m.vz);
    if (m.ground && hs > MV.SLIDE_MIN && m.slideCd <= 0) {
      m.slide = MV.SLIDE_T; m.slideCd = MV.SLIDE_CD;
      const k = (hs + MV.SLIDE_BOOST) / hs; m.vx *= k; m.vz *= k;
      ev.push(['slide']);
    }
  } else if (!wantCrouch && m.crouch && freeAt(map, m.x, m.y, m.z, MV.H)) { m.crouch = false; m.slide = 0; }
  if (m.slide > 0) { m.slide -= dt; if (!m.ground) m.slide = Math.max(m.slide, 0.05); }

  // dirección deseada (en el plano)
  const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw);
  let wx = -sy * (inp.f || 0) + cy * (inp.s || 0), wz = -cy * (inp.f || 0) - sy * (inp.s || 0);
  const wl = Math.hypot(wx, wz);
  if (wl > 1e-3) { wx /= wl; wz /= wl; }
  const wish = wl > 1e-3 ? (m.crouch && m.slide <= 0 ? MV.CROUCH : MV.RUN) : 0;

  // salto con memoria (buffer) y coyote time; mantener = autosalto (bhop)
  if (inp.jump && (!m.jumpHeld || m.ground)) m.jumpBuf = 0.12;
  m.jumpHeld = !!inp.jump;
  m.jumpBuf = Math.max(0, m.jumpBuf - dt);
  m.coyote = m.ground ? 0.1 : Math.max(0, m.coyote - dt);

  let jumped = false;
  m.wallT = Math.max(0, (m.wallT || 0) - dt);
  if (m.ground) m.wallJumps = 0;
  // SALTO DE PARED: en el aire, tocando una pared, al pulsar saltar. Empuja hacia fuera y arriba
  if (m.jumpBuf > 0 && !m.ground && m.coyote <= 0 && m.wallT > 0 && (m.wallJumps || 0) < MV.WALLJUMPS && m.wallN) {
    const [nx, nz] = m.wallN;
    m.vy = MV.WALLJUMP; m.vx += nx * MV.WALLPUSH; m.vz += nz * MV.WALLPUSH;
    m.wallJumps = (m.wallJumps || 0) + 1; m.wallT = 0; m.jumpBuf = 0; jumped = true;
    m.riseCredit = (m.riseCredit || 0) + (MV.WALLJUMP * MV.WALLJUMP) / (2 * MV.G) + 0.3;
    ev.push(['walljump']);
  }
  if (!jumped && m.jumpBuf > 0 && (m.ground || m.coyote > 0) && freeAt(map, m.x, m.y + 0.05, m.z, MV.H_CROUCH)) {
    m.vy = MV.JUMP; m.ground = false; m.coyote = 0; m.jumpBuf = 0; jumped = true;
    if (m.slide > 0) { m.slide = 0; ev.push(['slidejump']); }
    ev.push(['jump']);
  }

  if (m.ground && !jumped) {
    // fricción (el slide casi no frena)
    const sp = Math.hypot(m.vx, m.vz);
    if (sp > 0) {
      const fr = m.slide > 0 ? MV.SLIDE_FRICTION : MV.FRICTION;
      const drop = Math.max(sp, MV.STOP) * fr * dt;
      const k = Math.max(0, sp - drop) / sp;
      m.vx *= k; m.vz *= k;
    }
    if (m.slide <= 0) accelerate(m, wx, wz, wish, MV.ACCEL, wish, dt);
    else accelerate(m, wx, wz, wish * 0.3, MV.ACCEL, wish * 0.3, dt); // en slide se corrige poco
  } else if (wish > 0) {
    accelerate(m, wx, wz, MV.RUN, MV.AIR_ACCEL / MV.RUN, MV.AIR_CAP, dt);
  }

  // propulsor de éter
  if (inp.dash && m.dash > 0) {
    m.dash--; if (m.dash === MV.DASH_CHARGES - 1) m.dashT = 0;
    let dx = wx, dz = wz;
    if (wl < 1e-3) { dx = -sy; dz = -cy; }
    const along = m.vx * dx + m.vz * dz;
    const add = Math.max(MV.DASH * 0.55, MV.DASH - Math.max(0, along) * 0.4);
    m.vx += dx * add; m.vz += dz * add;
    m.vy = Math.max(m.vy, m.ground ? 2.5 : 3.2);
    m.ground = false;
    ev.push(['dash']);
  }

  // gravedad
  if (!m.ground || jumped) m.vy -= MV.G * dt;
  // tope de velocidad
  const hs = Math.hypot(m.vx, m.vz);
  if (hs > MV.VMAX) { m.vx *= MV.VMAX / hs; m.vz *= MV.VMAX / hs; }

  // mover por ejes
  const h = heightOf(m);
  const wasGround = m.ground; m.wasG = wasGround;
  m.ground = false; m.stepped = false; m.groundBox = null;
  moveAxis(map, m, 0, m.vx * dt, h, ev);
  moveAxis(map, m, 2, m.vz * dt, h, ev);
  moveAxis(map, m, 1, m.vy * dt, h, ev);
  // pegarse al suelo al bajar escalones pequeños
  // (al caja MÁS ALTA bajo los pies: antes cogía la primera de la lista —el suelo del islote—
  // y tras subir un escalón te volvía a hundir dentro de él; el servidor te devolvía abajo)
  if (!m.ground && wasGround && !jumped && m.vy <= 0) {
    let best = null;
    for (const b of map.boxes) {
      if (m.x + MV.HALF > b[0] && m.x - MV.HALF < b[3] && m.z + MV.HALF > b[2] && m.z - MV.HALF < b[5] && b[4] <= m.y + 1e-3 && m.y - b[4] < MV.STEP && (!best || b[4] > best[4])) best = b;
    }
    if (best) { m.y = best[4]; m.ground = true; m.groundBox = best; m.vy = 0; }
  }
  // en el aire, detectar paredes pegadas (a ~10 cm) aunque no se empuje contra ellas
  if (!m.ground) {
    const hh = heightOf(m) - 0.5;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const px = m.x + dx * 0.1, pz = m.z + dz * 0.1, r = MV.HALF;
      const b = map.boxes.find((q) => px + r > q[0] && px - r < q[3] && m.y + 0.3 + hh > q[1] && m.y + 0.3 < q[4] && pz + r > q[2] && pz - r < q[5]);
      if (b) { m.wallN = [-dx, -dz]; m.wallT = Math.max(m.wallT || 0, 0.12); m.wallBox = b; break; }
    }
  }
  // ENCARAMARSE (mantle): de frente contra un borde que queda entre el escalón y ~1,6 m sobre los pies,
  // en el aire (o al saltar) y empujando hacia delante: impulso justo para subir y un poco hacia dentro
  m.mantleCd = Math.max(0, (m.mantleCd || 0) - dt);
  if (!m.ground && m.wallT > 0.1 && m.wallBox && m.mantleCd <= 0 && wl > 1e-3 && (inp.f || 0) > 0 && m.vy < 4) {
    const [nx, nz] = m.wallN, into = -(wx * nx + wz * nz);
    const top = m.wallBox[4], dh = top - m.y;
    if (into > 0.5 && dh > MV.STEP * 0.6 && dh <= MV.MANTLE && freeAt(map, m.x - nx * (MV.HALF + 0.25), top + 0.02, m.z - nz * (MV.HALF + 0.25), MV.H_CROUCH)) {
      const need = Math.sqrt(2 * MV.G * (dh + 0.18));
      if (need > m.vy) { m.riseCredit = (m.riseCredit || 0) + dh + 0.3; m.vy = need; }
      m.mantle = 0.32; m.mantleN = [nx, nz]; m.mantleCd = 0.45;
      ev.push(['mantle']);
    }
  }
  // mientras sube, sigue apretando hacia el borde para quedar encima
  if (m.mantle > 0) { m.mantle -= dt; const [nx, nz] = m.mantleN; const along = -(m.vx * nx + m.vz * nz); if (along < 3) { m.vx -= nx * (3 - along); m.vz -= nz * (3 - along); } }
  if (m.ground) { m.airT = 0; m.mantle = 0; } else m.airT += dt;

  // plataformas de salto
  if (m.ground && m.padT <= 0) {
    for (const p of map.pads) {
      if (Math.abs(m.x - p.x) < p.r && Math.abs(m.z - p.z) < p.r && Math.abs(m.y - p.y) < 0.3) {
        m.vx = p.v[0]; m.vy = p.v[1]; m.vz = p.v[2]; m.ground = false; m.padT = 0.4; m.slide = 0;
        ev.push(['pad']);
        break;
      }
    }
  }
  return ev;
}

// ---------- rayos ----------
// rayo contra cajas del mapa: devuelve distancia o Infinity
export function rayMap(map, ox, oy, oz, dx, dy, dz, maxD) {
  let best = maxD, nrm = null;
  for (const b of map.boxes) {
    const r = rayBox(ox, oy, oz, dx, dy, dz, b[0], b[1], b[2], b[3], b[4], b[5], best);
    if (r < best) { best = r; nrm = rayBox.n; }
  }
  rayMap.n = nrm;
  return best;
}
export function rayBox(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1, maxD = Infinity) {
  let tmin = 0, tmax = maxD, n = 0;
  const o = [ox, oy, oz], d = [dx, dy, dz], lo = [x0, y0, z0], hi = [x1, y1, z1];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) return Infinity; continue; }
    const inv = 1 / d[a];
    let t0 = (lo[a] - o[a]) * inv, t1 = (hi[a] - o[a]) * inv;
    let na = -(a + 1);
    if (t0 > t1) { const t = t0; t0 = t1; t1 = t; na = a + 1; }
    if (t0 > tmin) { tmin = t0; n = na; }
    tmax = Math.min(tmax, t1);
    if (tmin > tmax) return Infinity;
  }
  rayBox.n = n; // eje golpeado con el signo de la normal de la cara: ±(eje+1)
  return tmin;
}
// normal de la cara golpeada a partir de rayBox.n
export function normalOf(n) {
  const a = Math.abs(n) - 1, s = n < 0 ? -1 : 1;
  const v = [0, 0, 0]; v[a] = s; return v;
}

// cajas de impacto de un jugador (cuerpo + cabeza) en la posición dada
export function hitboxes(x, y, z, crouch) {
  const h = crouch ? MV.H_CROUCH : MV.H, r = 0.36, hr = 0.24;
  const headY = y + h - 0.42;
  return [
    { head: false, b: [x - r, y, z - r, x + r, headY, z + r] },
    { head: true, b: [x - hr, headY, z - hr, x + hr, headY + 0.5, z + hr] },
  ];
}

// dirección de la mirada
export function lookDir(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}
