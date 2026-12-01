// =====================================================================
//  PORTAL - La Carta del Archipiélago
//  Un portulano en pergamino dibujado entero en SVG (sin imágenes): líneas
//  de rumbo desde la rosa de los vientos, la Corriente en tinta de éter y
//  cada juego como un lugar del mundo, con notas al margen del cartógrafo.
// =====================================================================

// isla "a mano alzada": contorno suave con ruido determinista
function blob(cx, cy, r, seed, n = 11, squash = 0.78) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.72 + rnd() * 0.5);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * squash]);
  }
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    d += i === 0 ? `M${mx.toFixed(1)} ${my.toFixed(1)}` : '';
    const nq = pts[(i + 1) % n], nn = pts[(i + 2) % n];
    d += ` Q${nq[0].toFixed(1)} ${nq[1].toFixed(1)} ${((nq[0] + nn[0]) / 2).toFixed(1)} ${((nq[1] + nn[1]) / 2).toFixed(1)}`;
  }
  return d + 'Z';
}
const island = (cx, cy, r, seed, fill = '#b9c79a', extra = '') => `
  <path d="${blob(cx, cy, r * 1.16, seed)}" class="coast2"/>
  <path d="${blob(cx, cy, r, seed)}" fill="${fill}" class="land" ${extra}/>
  <path d="${blob(cx, cy, r, seed)}" fill="url(#hatch)" opacity="0.5"/>`;
const tree = (x, y) => `<path d="M${x} ${y}l-4 7h8z" class="ink-fill"/><path d="M${x} ${y + 7}v3" class="ink"/>`;
const faro = (x, y) => `<path d="M${x - 3} ${y}h6l-1.5 -18h-3z" class="ink-fill"/><circle cx="${x}" cy="${y - 21}" r="3.2" class="ether-dot"/><path d="M${x - 9} ${y - 21}h-6M${x + 9} ${y - 21}h6" class="ether-ink"/>`;
const boat = (x, y, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-9 0h18l-4 5h-10z" class="ink-fill"/><path d="M0 -1v-15l-8 13z" class="sail"/><path d="M2 -14l7 11h-7z" class="sail2"/></g>`;

export function atlasSVG() {
  // líneas de rumbo desde dos rosas (como en los portulanos)
  const rhumbs = [[150, 560], [860, 130]].map(([x, y]) => Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return `<path d="M${x} ${y}L${(x + Math.cos(a) * 1300).toFixed(0)} ${(y + Math.sin(a) * 1300).toFixed(0)}" class="rhumb${i % 4 ? '' : ' main'}"/>`;
  }).join('')).join('');
  const grid = Array.from({ length: 11 }, (_, i) => `<path d="M${i * 100} 0V700" class="grat"/>`).join('') + Array.from({ length: 8 }, (_, i) => `<path d="M0 ${i * 100}H1000" class="grat"/>`).join('');
  // flechas de la Corriente
  const arrows = [0.15, 0.4, 0.65, 0.9].map((t) => {
    const a = t * Math.PI * 2, x = 500 + Math.cos(a) * 330, y = 345 + Math.sin(a) * 205;
    const ang = (Math.atan2(Math.cos(a) * 205, -Math.sin(a) * 330) * 180) / Math.PI;
    return `<path d="M0 -6L12 0L0 6" transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${ang.toFixed(0)})" class="ether-ink arrow"/>`;
  }).join('');
  return `<svg class="atlas-svg" viewBox="0 0 1000 700" role="img" aria-label="Carta del Archipiélago: elige un lugar para jugar">
  <defs>
    <radialGradient id="paper" cx="50%" cy="48%" r="70%"><stop offset="0" stop-color="#f3e6c6"/><stop offset="0.65" stop-color="#e6d2a6"/><stop offset="1" stop-color="#b68f58"/></radialGradient>
    <radialGradient id="burn" cx="50%" cy="50%" r="72%"><stop offset="0.72" stop-color="#5a3a16" stop-opacity="0"/><stop offset="1" stop-color="#3a2410" stop-opacity="0.75"/></radialGradient>
    <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V6" stroke="#5a4126" stroke-width="0.7"/></pattern>
    <pattern id="mist" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)"><path d="M0 0V10" stroke="#8a7a66" stroke-width="0.5" stroke-dasharray="2 3"/></pattern>
    <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.12  0 0 0 0.22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter>
    <filter id="glow"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="1000" height="700" fill="url(#paper)" filter="url(#rough)"/>
  <rect width="1000" height="700" filter="url(#grain)" fill="#000"/>
  <g class="lines">${grid}${rhumbs}</g>

  <!-- la Corriente -->
  <g class="place" data-game="race" tabindex="0" role="button" aria-label="La Corriente">
    <ellipse cx="500" cy="345" rx="333" ry="208" class="hit ring"/><rect x="760" y="148" width="210" height="50" class="hit"/>
    <ellipse cx="500" cy="345" rx="330" ry="205" class="current"/>
    <ellipse cx="500" cy="345" rx="345" ry="218" class="current thin"/>
    ${arrows}
    ${boat(812, 300, -70)}${boat(240, 430, 110)}${boat(620, 548, 10)}
    <path d="M770 205c10-14 30-10 28 4s-20 12-16 0" class="ether-ink"/><path d="M200 300c-8-12 6-26 18-16" class="ether-ink"/>
    <text x="790" y="170" class="label">LA CORRIENTE</text><text x="790" y="190" class="sub">Regatas de veleros de éter</text>
  </g>

  <!-- Archipiélago Central -->
  <g class="place" data-game="rts" tabindex="0" role="button" aria-label="El Archipiélago Central">
    <circle cx="500" cy="345" r="120" class="hit"/>
    ${island(500, 350, 78, 3)}${island(415, 300, 30, 8)}${island(590, 300, 26, 13)}${island(575, 410, 22, 21)}
    <path d="M440 310L470 330M560 312L540 330M560 400L540 380" class="bridge"/>
    ${faro(500, 345)}${faro(470, 372)}${faro(532, 370)}
    ${tree(455, 330)}${tree(545, 335)}${tree(520, 390)}${tree(410, 296)}${tree(590, 296)}
    <text x="500" y="455" class="label center">EL ARCHIPIÉLAGO CENTRAL</text><text x="500" y="475" class="sub center">Imperios · los Faros</text>
  </g>

  <!-- Islotes del Desafío -->
  <g class="place" data-game="duel" tabindex="0" role="button" aria-label="Los Islotes del Desafío">
    <circle cx="855" cy="560" r="80" class="hit"/>
    ${island(830, 560, 20, 31, '#c9b48a')}${island(885, 535, 14, 37, '#c9b48a')}${island(880, 595, 16, 41, '#c9b48a')}${island(800, 615, 10, 43, '#c9b48a')}${island(925, 575, 9, 47, '#c9b48a')}
    <path d="M822 548l16 16M838 548l-16 16" class="ink thick"/><path d="M885 525v-14l9 4-9 4" class="ink-fill flag"/>
    <text x="880" y="642" class="label center small">ISLOTES DEL DESAFÍO</text><text x="880" y="662" class="sub center">Duelo</text>
  </g>

  <!-- Más allá de los Faros -->
  <g class="place" data-game="coop" tabindex="0" role="button" aria-label="Más allá de los Faros">
    <circle cx="150" cy="150" r="120" class="hit"/>
    <g class="unknown">
      <path d="${blob(110, 130, 40, 51)}" fill="url(#mist)" class="coast-dash"/>
      <path d="${blob(205, 95, 26, 53)}" fill="url(#mist)" class="coast-dash"/>
      <path d="${blob(200, 205, 32, 57)}" fill="url(#mist)" class="coast-dash"/>
      <path d="${blob(70, 230, 18, 59)}" fill="url(#mist)" class="coast-dash"/>
    </g>
    <text x="104" y="138" class="q">?</text><text x="200" y="214" class="q">?</text><text x="202" y="102" class="q">?</text>
    <!-- el Titán Errante, pequeñito, caminando sobre las nubes -->
    <g transform="translate(282 176)"><g class="titan">
      <path d="M-26 34c-4-8 8-12 12-6 2-8 16-8 16 0 4-6 16-4 14 4 8-2 12 8 4 10h-44c-8 0-10-6-2-8z" class="cloud"/>
      <path d="M-15 -6Q0 -16 15 -6L11 18H-11Z" class="ink-fill"/>
      <circle cx="0" cy="-15" r="5.5" class="ink-fill"/>
      <path d="M-15 -4L-21 16M15 -4L21 16M-6 18L-8 31M6 18L8 31" class="ink thick"/>
      <path d="M-11 -10l-6 -5M11 -10l6 -5" class="ink"/>
      <circle cx="0" cy="2" r="2.6" class="ether-dot"/><path d="M-3 -16h2M1 -16h2" stroke="#6ff0e6" stroke-width="1.4"/>
    </g></g>
    <text x="92" y="282" class="label center">MÁS ALLÁ</text><text x="92" y="304" class="label center">DE LOS FAROS</text><text x="92" y="324" class="sub center">Expedición</text><text x="92" y="341" class="sub center">islas sin nombre</text>
    <text x="318" y="246" class="note">Hic sunt titanes</text>
  </g>

  <!-- rosa de los vientos -->
  <g transform="translate(150 560)" class="rose">
    <circle r="54" class="ink thin"/><circle r="40" class="ink thin"/>
    <path d="M0 -70L9 0L0 70L-9 0Z" class="rose-a"/><path d="M-70 0L0 9L70 0L0 -9Z" class="rose-a"/>
    <path d="M-38 -38L5 -5L38 38L-5 5Z" class="rose-b"/><path d="M38 -38L5 5L-38 38L-5 -5Z" class="rose-b"/>
    <text y="-78" class="sub center">N</text>
  </g>

  <!-- notas al margen -->
  <text x="640" y="95" class="note">Aquí el viento sopla de lado. Siempre.</text>
  <text x="330" y="610" class="note">Los Faros: no tocar (sí tocar).</text>
  <text x="900" y="460" class="note center">No se admiten reclamaciones.</text>
  <text x="40" y="380" class="note">Cartógrafo extraviado por esta zona</text>

  <!-- cartela -->
  <g transform="translate(560 662)" class="cartouche"><rect x="-150" y="-26" width="300" height="56" rx="6"/><text y="-4" class="label center small">CARTA DEL ARCHIPIÉLAGO</text><text y="16" class="sub center">levantada por la Hermandad de Cartógrafos Mareados</text></g>
  <rect width="1000" height="700" fill="url(#burn)" pointer-events="none"/>
</svg>`;
}
