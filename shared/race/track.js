// =====================================================================
//  LA CORRIENTE - Generador de circuitos (determinista: misma semilla,
//  mismo circuito en el servidor y en todos los clientes)
//
//  El circuito es una cinta de éter (la Corriente) que serpentea entre
//  islas flotantes. Se define por una curva cerrada muestreada cada metro:
//    P = punto central, T = tangente, R = derecha (peraltada), U = arriba
//    k = curvatura horizontal (+ = curva a la derecha), w = anchura
//  Sobre ella hay saltos con hueco, placas de turbo, cristales y arcos.
// =====================================================================

export const TRACKS = {
  anillo: { name: 'Anillo de los Faros', seed: 1101, radius: 410, wobble: 0.22, height: 34, pts: 14, width: 26, narrow: 0.15, jumps: 2, pads: 6, lore: 'La ruta clásica alrededor de los Faros del centro. Ancha, rápida y con curvas largas para derrapar.' },
  canon: { name: 'Cañón de la Forja', seed: 2207, radius: 360, wobble: 0.38, height: 46, pts: 18, width: 22, narrow: 0.35, jumps: 3, pads: 5, lore: 'Entre las islas mineras de la Forja: curvas cerradas, pasos estrechos y saltos sobre las chimeneas.' },
  espesura: { name: 'Raíces de la Espesura', seed: 3313, radius: 380, wobble: 0.34, height: 40, pts: 17, width: 24, narrow: 0.25, jumps: 4, pads: 5, lore: 'La Corriente atraviesa el bosque flotante. Eses enlazadas y saltos entre copas gigantes.' },
  cumbres: { name: 'Cumbres de los Alados', seed: 4421, radius: 430, wobble: 0.26, height: 95, pts: 15, width: 25, narrow: 0.2, jumps: 3, pads: 7, kickers: 2, lore: 'Subidas y caídas de vértigo junto a los santuarios de mármol. El turbo en las bajadas es pura fe.' },
  // ---- segunda temporada: más saltos, rampas y trazados distintos (reutilizan los cuatro temas) ----
  cascadas: { name: 'Cascadas de Éter', theme: 'espesura', seed: 5531, radius: 440, wobble: 0.3, height: 60, pts: 16, width: 25, narrow: 0.2, jumps: 6, pads: 7, kickers: 4, lore: 'La Corriente se despeña en cascadas: un salto tras otro sobre el vacío del bosque.' },
  vertigo: { name: 'Espiral del Vértigo', theme: 'cumbres', seed: 6607, radius: 400, wobble: 0.24, height: 150, pts: 15, width: 24, narrow: 0.25, jumps: 4, pads: 8, kickers: 3, lore: 'Sube hasta los templos más altos y baja en picado. Quien frena en las bajadas, pierde.' },
  fundicion: { name: 'Fundición Negra', theme: 'canon', seed: 7713, radius: 370, wobble: 0.45, height: 40, pts: 22, width: 21, narrow: 0.4, jumps: 4, pads: 6, kickers: 3, lore: 'El circuito más técnico de la Forja: horquillas, pasos estrechos y saltos entre hornos.' },
  archipielago: { name: 'Gran Vuelta del Archipiélago', theme: 'anillo', seed: 8821, radius: 640, wobble: 0.28, height: 70, pts: 20, width: 26, narrow: 0.18, jumps: 6, pads: 10, kickers: 4, lore: 'La vuelta larga alrededor de todas las islas. Rectas para el turbo, saltos para el valor.' },
  tormenta: { name: 'Ojo de la Tormenta', theme: 'canon', seed: 9931, radius: 330, wobble: 0.4, height: 55, pts: 17, width: 23, narrow: 0.3, jumps: 5, pads: 6, kickers: 5, lore: 'Un circuito corto y salvaje en el corazón de la tormenta: rampas por todas partes.' },
};

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Catmull-Rom centrípeta cerrada
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), f(p0[2], p1[2], p2[2], p3[2])];
}

// curvatura máxima permitida (radio mínimo ~75 m): curvas cerradas pero tomables
const K_MAX = 0.0135;

export function generateTrack(key, seedOverride) {
  const def = TRACKS[key] || TRACKS.anillo;
  const seed = seedOverride ?? def.seed;
  // si sale alguna curva imposible, se suavizan los puntos de control y se repite
  let smooth = 0, t;
  do { t = buildTrack(def, key, seed, smooth); smooth++; } while (t.kMax > K_MAX && smooth < 12);
  return t;
}

function buildTrack(def, key, seed, smooth) {
  const R = rng(seed);
  // ---- puntos de control alrededor de una elipse deformada ----
  const n = def.pts;
  const ctrl = [];
  const ex = 1 + (R() - 0.5) * 0.35;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (R() - 0.5) * (Math.PI / n) * 0.8;
    const r = def.radius * (1 + (R() - 0.5) * 2 * def.wobble);
    const y = (R() - 0.5) * 2 * def.height + Math.sin(a * 2 + seed) * def.height * 0.35;
    ctrl.push([Math.cos(a) * r * ex, y, Math.sin(a) * r / ex]);
  }
  // suavizado laplaciano (solo si hace falta para quitar curvas imposibles)
  for (let it = 0; it < smooth; it++) {
    const c2 = ctrl.map((p, i) => { const a = ctrl[(i - 1 + n) % n], b = ctrl[(i + 1) % n]; return [p[0] * 0.6 + (a[0] + b[0]) * 0.2, p[1] * 0.6 + (a[1] + b[1]) * 0.2, p[2] * 0.6 + (a[2] + b[2]) * 0.2]; });
    // mantener el tamaño del circuito
    const sz = (pts) => pts.reduce((s, p) => s + Math.hypot(p[0], p[2]), 0);
    const f = sz(ctrl) / sz(c2);
    for (let i = 0; i < n; i++) ctrl[i] = [c2[i][0] * f, c2[i][1], c2[i][2] * f];
  }
  // ---- muestreo fino y reparametrización por longitud de arco (1 m) ----
  const fine = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    for (let k = 0; k < 60; k++) fine.push(catmull(p0, p1, p2, p3, k / 60));
  }
  const acc = [0];
  for (let i = 1; i <= fine.length; i++) {
    const a = fine[i - 1], b = fine[i % fine.length];
    acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const L = Math.floor(acc[fine.length]);
  const N = L; // una muestra por metro
  const P = new Float32Array(N * 3), T = new Float32Array(N * 3), Rt = new Float32Array(N * 3), U = new Float32Array(N * 3);
  const K = new Float32Array(N), W = new Float32Array(N), F = new Uint8Array(N); // F: 1 = hueco (salto), 2 = rampa, 4 = placa
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = (i / N) * acc[fine.length];
    while (acc[j + 1] < s) j++;
    const t = (s - acc[j]) / (acc[j + 1] - acc[j] || 1);
    const a = fine[j], b = fine[(j + 1) % fine.length];
    P[i * 3] = a[0] + (b[0] - a[0]) * t; P[i * 3 + 1] = a[1] + (b[1] - a[1]) * t; P[i * 3 + 2] = a[2] + (b[2] - a[2]) * t;
  }
  // tangentes y curvatura horizontal
  const head = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i - 2 + N) % N, b = (i + 2) % N;
    let tx = P[b * 3] - P[a * 3], ty = P[b * 3 + 1] - P[a * 3 + 1], tz = P[b * 3 + 2] - P[a * 3 + 2];
    const l = Math.hypot(tx, ty, tz) || 1;
    T[i * 3] = tx / l; T[i * 3 + 1] = ty / l; T[i * 3 + 2] = tz / l;
    head[i] = Math.atan2(tz, tx);
  }
  for (let i = 0; i < N; i++) {
    let d = head[(i + 3) % N] - head[(i - 3 + N) % N];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    K[i] = d / 6;
  }
  // suavizar la curvatura (peralte y física más estables)
  const K2 = new Float32Array(N);
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -12; k <= 12; k++) s += K[(i + k + N) % N]; K2[i] = s / 25; }
  K.set(K2);
  // anchura: tramos estrechos suaves
  const nn = 3 + Math.floor(R() * 3);
  const narrows = [];
  for (let k = 0; k < nn; k++) narrows.push([R() * N, 60 + R() * 120]);
  for (let i = 0; i < N; i++) {
    let w = def.width;
    for (const [c, len] of narrows) {
      let d = Math.abs(i - c); d = Math.min(d, N - d);
      if (d < len) w -= def.width * def.narrow * (0.5 + 0.5 * Math.cos((d / len) * Math.PI));
    }
    W[i] = w;
  }
  // marcos peraltados: R = T x Y girado según la curvatura
  for (let i = 0; i < N; i++) {
    const tx = T[i * 3], ty = T[i * 3 + 1], tz = T[i * 3 + 2];
    let rx = -tz, ry = 0, rz = tx; // T × (0,1,0)
    const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    // arriba = R × T
    let ux = ry * tz - rz * ty, uy = rz * tx - rx * tz, uz = rx * ty - ry * tx;
    // peralte: en curva a la derecha (k > 0) el lado derecho baja
    const bank = Math.max(-0.42, Math.min(0.42, K[i] * 26));
    const c = Math.cos(bank), sn = Math.sin(bank);
    const nrx = rx * c - ux * sn, nry = ry * c - uy * sn, nrz = rz * c - uz * sn;
    const nux = ux * c + rx * sn, nuy = uy * c + ry * sn, nuz = uz * c + rz * sn;
    Rt[i * 3] = nrx; Rt[i * 3 + 1] = nry; Rt[i * 3 + 2] = nrz;
    U[i * 3] = nux; U[i * 3 + 1] = nuy; U[i * 3 + 2] = nuz;
  }
  // ---- saltos: rampa de 14 m y hueco después, en tramos casi rectos ----
  const jumps = [];
  // (80 m de recta tras la caída: se aterriza a toda velocidad y una curva justo después tiraba a todos)
  const straight = (i, len) => { for (let k = -20; k < len + 80; k++) if (Math.abs(K[(i + k + N) % N]) > 0.0035) return false; return true; };
  for (let tries = 0; tries < 400 && jumps.length < def.jumps; tries++) {
    const i = Math.floor(R() * N);
    if (i < 140 || i > N - 120) continue; // lejos de la salida
    if (jumps.some((jp) => Math.abs(jp.s - i) < 260)) continue;
    const gap = 26 + Math.floor(R() * 16);
    if (!straight(i, gap + 14)) continue;
    // la llegada no puede estar más alta que el despegue (el salto tiene que ser posible)
    const yA = P[((i + 14) % N) * 3 + 1], yB = P[((i + 14 + gap) % N) * 3 + 1];
    if (yB > yA + 1.5) continue;
    jumps.push({ s: i, ramp: 14, gap });
    for (let k = 0; k < 14; k++) F[(i + k) % N] |= 2;
    for (let k = 14; k < 14 + gap; k++) F[(i + k) % N] |= 1;
  }
  // ---- lomas: rampas sin hueco para volar un poco (bit 8) ----
  const kickers = [];
  for (let tries = 0; tries < 400 && kickers.length < (def.kickers || 0); tries++) {
    const i = Math.floor(R() * N);
    if (i < 160 || i > N - 80 || F[i] || F[(i + 10) % N]) continue;
    if (jumps.some((jp) => Math.abs(jp.s - i) < 140) || kickers.some((kq) => Math.abs(kq.s - i) < 160)) continue;
    if (!straight(i, 30)) continue;
    kickers.push({ s: i, ramp: 10, gap: 0, kicker: true });
    for (let k = 0; k < 10; k++) F[(i + k) % N] |= 8;
  }
  // ---- placas de turbo ----
  const pads = [];
  for (let tries = 0; tries < 400 && pads.length < def.pads; tries++) {
    const i = Math.floor(R() * N);
    if (i < 60 || F[i] || pads.some((p) => Math.abs(p.s - i) < 120) || jumps.some((jp) => i > jp.s - 40 && i < jp.s + jp.ramp + jp.gap + 20)) continue;
    const l = (R() - 0.5) * W[i] * 0.55;
    pads.push({ s: i, l, len: 8 });
    for (let k = 0; k < 8; k++) F[(i + k) % N] |= 4;
  }
  // ---- filas de cristales de éter (turbo extra) ----
  const crystals = [];
  for (let tries = 0; tries < 300 && crystals.length < 60; tries++) {
    const i = Math.floor(R() * N);
    if (i < 40 || F[i] & 3 || crystals.some((c) => Math.abs(c.s - i) < 70 && c.row)) continue;
    const l0 = (R() - 0.5) * W[i] * 0.6, dl = (R() - 0.5) * 0.25;
    for (let k = 0; k < 5; k++) { const s = (i + k * 7) % N; if (F[s] & 1) break; crystals.push({ s, l: l0 + dl * k * 7, row: k === 0 }); }
  }
  // ---- cajas de objetos: filas que cruzan la pista ----
  const boxes = [];
  for (let k = 0; k < 4; k++) {
    let i = Math.floor(((k + 0.55) / 4) * N);
    for (let g = 0; g < 200 && (F[i] || F[(i + 4) % N]); g++) i = (i + 7) % N;
    const n = W[i] > 23 ? 5 : 4;
    for (let j = 0; j < n; j++) boxes.push({ s: i, l: ((j + 0.5) / n - 0.5) * W[i] * 0.78 });
  }
  // ---- arcos de control (8 por vuelta) ----
  const checkpoints = [];
  for (let k = 0; k < 8; k++) {
    let s = Math.floor((k / 8) * N);
    while (F[s] & 3) s = (s + 5) % N;
    checkpoints.push(s);
  }
  // ---- islas del paisaje a los lados ----
  const islands = [];
  for (let k = 0; k < Math.floor(N / 45); k++) {
    const i = Math.floor(R() * N);
    const side = R() < 0.5 ? -1 : 1;
    const big = R() < 0.18;
    const off = W[i] / 2 + (big ? 70 : 16) + R() * (big ? 120 : 70);
    const x = P[i * 3] + Rt[i * 3] * off * side, z = P[i * 3 + 2] + Rt[i * 3 + 2] * off * side;
    // no meter islas encima de la propia pista
    let clash = false;
    for (let m = 0; m < N; m += 6) {
      const d = Math.hypot(P[m * 3] - x, P[m * 3 + 2] - z);
      if (d < W[m] / 2 + (big ? 40 : 14)) { clash = true; break; }
    }
    if (clash) continue;
    islands.push({ x, y: P[i * 3 + 1] - 6 - R() * (big ? 40 : 18), z, r: big ? 22 + R() * 30 : 5 + R() * 9, seed: Math.floor(R() * 1e6) });
  }
  let minY = Infinity, maxY = -Infinity, kMax = 0;
  for (let i = 0; i < N; i++) { minY = Math.min(minY, P[i * 3 + 1]); maxY = Math.max(maxY, P[i * 3 + 1]); kMax = Math.max(kMax, Math.abs(K[i])); }

  const tkey = TRACKS[key] ? key : 'anillo';
  return { key: tkey, theme: def.theme || tkey, name: def.name, lore: def.lore, seed, L: N, P, T, R: Rt, U, K, W, F, jumps, kickers, boxes, pads, crystals, checkpoints, islands, minY, maxY, kMax };
}

// ---------------- consultas ----------------
export function wrapS(t, s) { s %= t.L; return s < 0 ? s + t.L : s; }
// diferencia de s más corta (con vuelta)
export function dS(t, a, b) { let d = (b - a) % t.L; if (d > t.L / 2) d -= t.L; if (d < -t.L / 2) d += t.L; return d; }

// marco interpolado en s → {px,py,pz, tx..., rx..., ux..., k, w, f}
export function frameAt(t, s, out = {}) {
  s = wrapS(t, s);
  const i = Math.floor(s), j = (i + 1) % t.L, f = s - i;
  const lerp = (A, k) => A[i * 3 + k] + (A[j * 3 + k] - A[i * 3 + k]) * f;
  out.px = lerp(t.P, 0); out.py = lerp(t.P, 1); out.pz = lerp(t.P, 2);
  out.tx = lerp(t.T, 0); out.ty = lerp(t.T, 1); out.tz = lerp(t.T, 2);
  out.rx = lerp(t.R, 0); out.ry = lerp(t.R, 1); out.rz = lerp(t.R, 2);
  out.ux = lerp(t.U, 0); out.uy = lerp(t.U, 1); out.uz = lerp(t.U, 2);
  out.k = t.K[i] + (t.K[j] - t.K[i]) * f;
  out.w = t.W[i] + (t.W[j] - t.W[i]) * f;
  out.f = t.F[i];
  return out;
}

// posición en el mundo de (s, l, h)
export function worldAt(t, s, l, h, out = {}) {
  const fr = frameAt(t, s);
  out.x = fr.px + fr.rx * l + fr.ux * h;
  out.y = fr.py + fr.ry * l + fr.uy * h;
  out.z = fr.pz + fr.rz * l + fr.uz * h;
  return out;
}
