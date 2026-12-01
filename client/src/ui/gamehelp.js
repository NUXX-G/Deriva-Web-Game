// =====================================================================
//  Manuales de La Corriente, Duelo y Expedición (los de Imperios están en
//  help.js). Las tablas salen de las definiciones compartidas para que
//  nunca se queden desfasadas.
// =====================================================================
import { HULLS, UPGRADES, UP_COST } from '../../../shared/race/boat.js';
import { ITEMS } from '../../../shared/race/items.js';
import { TRACKS } from '../../../shared/race/track.js';
import { WEAPONS } from '../../../shared/duel/weapons.js';
import { HEROES, ENEMIES, BOONS } from '../../../shared/coop/defs.js';
import { AUTO, START_WEAPON } from '../../../shared/coop/arsenal.js';

const K = (k) => `<span class="kbd">${k}</span>`;
const RARE = ['Común', 'Rara', 'Legendaria'];

export function gameSections(kind) {
  if (kind === 'race') return [
    ['La Corriente', `<h3>La Corriente</h3>
      <p>Alrededor del Archipiélago Central sopla un vendaval que nunca se detiene. Los pilotos más locos de las tres facciones lo usan para correr regatas a bordo de <b>veleros de éter</b>: cascos ligeros con una vela que muerde la Corriente como si fuera agua.</p>
      <p>Cada circuito es un río de éter colgado sobre el abismo: si te sales, caes y reapareces en el último arco de control. Gana quien cruce primero la meta… o quien siga en pie en Eliminación.</p>
      <h4>Circuitos</h4><ul>${Object.values(TRACKS).map((t) => `<li><b>${t.name}:</b> ${t.lore}</li>`).join('')}</ul>
      <h4>Modos</h4><ul><li><b>Gran Premio:</b> 3 vueltas.</li><li><b>Sprint:</b> 1 vuelta, sin margen de error.</li><li><b>Eliminación:</b> cada 25 s cae el último.</li><li><b>Resistencia:</b> 6 vueltas; el turbo se gana, no se regala.</li></ul>`],
    ['El derrape', `<h3>El derrape</h3>
      <p>Mantén ${K('Espacio')} mientras giras: el velero da un saltito, cruza la popa y entra en derrape. <b>Mientras derrapas se carga el mini-turbo en tres niveles</b> (chispas cian → naranjas → violeta, "éter puro"). Al soltar sales disparado: cuanto más nivel, más impulso.</p>
      <ul><li>El timón ajusta el ángulo: contravolante abre la curva, girar hacia dentro la cierra.</li>
      <li>Los derrapes dan <b>puntos de estilo</b> (ángulo × velocidad × tiempo) y se encadenan en combo si sales de uno y entras en otro en menos de 1,5 s.</li>
      <li>Si tocas el borde o caes, el derrape falla y pierdes los puntos.</li></ul>`],
    ['Turbo, saltos y embestidas', `<h3>Turbo, saltos y embestidas</h3>
      <ul><li>El <b>turbo</b> (${K('Mayús')}) se llena derrapando, con los cristales de éter y con el rebufo (ir pegado detrás de otro).</li>
      <li>Las <b>placas de turbo</b> del suelo te lanzan; las <b>rampas</b> te hacen saltar sobre cascadas de éter.</li>
      <li>Con embestidas activadas puedes <b>mandar a tus rivales al abismo</b> chocando de lado.</li></ul>
      <h4>Cascos</h4><table class="tbl"><tr><th>Casco</th><th>Punta</th><th>Giro</th><th>Agarre</th></tr>
      ${HULLS.map((h) => `<tr><td>${h.name}</td><td>${Math.round(h.top * 3.6)} km/h</td><td>${h.turn.toFixed(1)}</td><td>${h.grip.toFixed(1)}</td></tr>`).join('')}</table>`],
    ['Objetos', `<h3>Objetos</h3><p>Las <b>cajas de éter</b> cruzan la pista en filas: pasa por una y te toca un objeto (cuanto más atrás vas, mejores). Se usa con ${K('E')}. Si te da uno, tu velero da un trompo y pierde velocidad; el escudo te protege.</p>
      <table class="tbl"><tr><th></th><th>Objeto</th><th>Qué hace</th></tr>${ITEMS.map((i) => `<tr><td>${i.icon}</td><td>${i.name}</td><td>${i.desc}</td></tr>`).join('')}</table>
      <p>El anfitrión puede elegir <b>Carrera limpia</b> (sin objetos) en las opciones de la sala.</p>`],
    ['Astillero', `<h3>El astillero</h3><p>Cada carrera te da <b>doblones</b> (por tu puesto, tus derrapes y los objetos que aciertas). En el astillero de la sala los gastas en mejoras, y además puedes <b>pintar tu vela</b> píxel a píxel (con simetría y emblemas): todos los rivales la verán.</p>
      <table class="tbl"><tr><th>Mejora</th><th>Efecto</th><th>Precio por nivel</th></tr>${UPGRADES.map((u) => `<tr><td>${u.name}</td><td>${u.desc}</td><td>${UP_COST.join(' · ')}</td></tr>`).join('')}</table>
      <p>Las mejoras son pequeñas a propósito: se notan, pero la carrera la sigue ganando quien mejor pilota.</p>`],
    ['Controles', `<h3>Controles</h3>
      <table class="tbl"><tr><td>${K('W')} ${K('↑')}</td><td>Velas a tope</td></tr><tr><td>${K('S')} ${K('↓')}</td><td>Frenar / marcha atrás</td></tr><tr><td>${K('A')} ${K('D')}</td><td>Timón</td></tr>
      <tr><td>${K('Espacio')} + timón</td><td>Derrapar (mantén para cargar, suelta para el mini-turbo)</td></tr><tr><td>${K('Mayús')}</td><td>Turbo</td></tr><tr><td>${K('E')}</td><td>Usar objeto</td></tr><tr><td>${K('R')}</td><td>Reaparecer</td></tr><tr><td>${K('C')}</td><td>Cambiar cámara</td></tr><tr><td>${K('Esc')}</td><td>Pausa (suelta el ratón) · en la pausa ${K('Q')} abandona</td></tr></table>
      <p>Con mando: gatillos para acelerar y frenar, stick izquierdo para el timón, X o RB para derrapar, A para el turbo y B para usar el objeto. En el móvil las velas van solas: arrastra el pulgar izquierdo para girar.</p>`],
  ];
  if (kind === 'duel') return [
    ['Los Islotes del Desafío', `<h3>Los Islotes del Desafío</h3>
      <p>Rocas diminutas donde las tres facciones resuelven sus deudas de honor. Cada ronda se juega en <b>un mapa nuevo</b> generado al azar; empiezas con las manos vacías y tienes que agarrar el arma que pilles.</p>
      <ul><li><b>A rondas:</b> todos contra todos, gana la ronda el último en pie.</li><li><b>Por equipos:</b> dos equipos a rondas.</li><li><b>Caos:</b> 3 minutos con reaparición; gana quien más bajas haga.</li></ul>
      <p>Si caes y solo quedan bots, se reparten la ronda en 3 s (o pulsa ${K('Intro')} para pasar ya). Si una ronda se alarga o nadie se hace daño, llega la <b>tormenta de éter</b> y quema a todos poco a poco. Si caes al abismo, se acabó; si alguien te había golpeado justo antes, la baja es suya.</p>`],
    ['Moverse rápido', `<h3>Moverse rápido</h3>
      <p>El movimiento es la mitad del juego:</p>
      <ul><li><b>Encadenar saltos:</b> mantén ${K('Espacio')} y saltarás nada más tocar el suelo sin perder velocidad.</li>
      <li><b>Air strafe:</b> en el aire, gira el ratón suavemente hacia un lado mientras pulsas ${K('A')} o ${K('D')} hacia ese mismo lado. Ganas velocidad con cada salto.</li>
      <li><b>Deslizar:</b> agáchate (${K('Ctrl')} o ${K('C')}) a la carrera y sales disparado; salta durante el deslizamiento para conservar el impulso.</li>
      <li><b>Propulsor de éter:</b> ${K('Mayús')}, dos cargas que se recargan solas.</li>
      <li><b>Encaramarse:</b> salta contra un borde (hasta ~1,6 m sobre tus pies) empujando hacia delante y te subes encima.</li>
      <li><b>Salto de pared:</b> en el aire, pegado a una pared, pulsa ${K('Espacio')}: te impulsa hacia fuera y arriba. Hasta dos seguidos.</li>
      <li>Las armas de cuerpo a cuerpo con <b>estocada</b> (el sable) te lanzan hacia donde miras: sirven para moverse.</li>
      <li>Las <b>plataformas de salto</b> enseñan su trayectoria con un arco de puntos.</li></ul>`],
    ['Armas', `<h3>Armas</h3><p>Solo llevas una (más la patada). Pasa por encima de un arma con las manos vacías para cogerla, o pulsa ${K('E')} para cambiarla por la tuya. Cuando se vacía, <b>lánzala</b> con ${K('Q')}: también hace daño y empuja.</p>
      <table class="tbl"><tr><th>Arma</th><th>Daño</th><th>Cabeza</th><th>Munición</th></tr>
      ${WEAPONS.map((w) => `<tr><td style="color:${w.color}">${w.name}</td><td>${w.pellets ? w.pellets + ' × ' : ''}${w.dmg}</td><td>×${w.head}</td><td>${w.ammo === Infinity || w.kind === 'melee' ? '∞' : w.ammo}</td></tr>`).join('')}</table>
      <p>La <b>patada</b> (${K('F')} o clic derecho) hace poco daño pero empuja mucho: úsala al borde de un islote.</p>`],
    ['Controles', `<h3>Controles</h3><table class="tbl">
      <tr><td>${K('W')}${K('A')}${K('S')}${K('D')}</td><td>Moverse</td></tr><tr><td>${K('Espacio')}</td><td>Saltar (mantén para encadenar)</td></tr><tr><td>${K('Ctrl')} / ${K('C')}</td><td>Agacharse · a la carrera, deslizar</td></tr>
      <tr><td>${K('Mayús')}</td><td>Propulsor de éter</td></tr><tr><td>Clic</td><td>Disparar</td></tr><tr><td>${K('F')} / clic derecho</td><td>Patada</td></tr><tr><td>${K('Q')}</td><td>Lanzar el arma</td></tr><tr><td>${K('E')}</td><td>Cambiar de arma</td></tr><tr><td>${K('Tab')}</td><td>Marcador</td></tr><tr><td>${K('Intro')}</td><td>Pasar de ronda si solo quedan bots</td></tr><tr><td>${K('Esc')}</td><td>Soltar el ratón (pausa)</td></tr></table>
      <p>La sensibilidad del ratón y el campo de visión se ajustan en la pantalla de "Haz clic para jugar".</p>`],
  ];
  if (kind === 'coop') return [
    ['Más allá de los Faros', `<h3>Más allá de los Faros</h3>
      <p>Pasados los Faros, las islas no tienen nombre: nadie ha vuelto para ponérselo. Vuestra expedición cruza una cadena de ellas y <b>la horda no para de crecer</b>.</p>
      <ol><li><b>Sobrevivid</b>: tus armas <b>disparan solas</b> al enemigo más cercano. Tú solo te mueves y esquivas.</li>
      <li>Recoge el <b>éter</b> que sueltan las criaturas: al subir de nivel <b>eliges 1 de 3</b> (${K('1')} ${K('2')} ${K('3')}) sin que se pare la partida: un arma nueva, subir una que ya tienes o un pasivo.</li>
      <li>Cuando se acaba el tiempo de la isla, el <b>Faro despierta a su guardián</b> (o enciéndelo antes con ${K('E')} si os veis fuertes). Los <b>altares</b> (${K('E')}) dan una mejora extra.</li>
      <li>Venced al guardián: <b>cada uno elige una mejora</b> y cruzáis a la siguiente isla.</li></ol>
      <p>En la última, el <b>Ojo del Abismo</b>, espera el <b>Titán Errante</b>. Si alguien cae, <b>quedaos a su lado</b> y se levanta; solo se pierde si caéis todos. Hasta 6 armas y nivel 5 en cada una: haced una combinación rota.</p>`],
    ['Héroes', `<h3>Héroes</h3><p>Tu facción elige tu héroe y su arma de salida.</p>
      ${Object.values(HEROES).map((h) => `<h4 style="color:${h.color}">${h.title}</h4><p>${h.desc} Empieza con <b>${AUTO[START_WEAPON[h.key]].name}</b>.</p>`).join('')}
      <p>Todos esquivan con ${K('Espacio')}: un impulso con un instante de invulnerabilidad.</p>`],
    ['Arsenal', `<h3>Arsenal</h3><p>Disparan solas. Cada nivel (hasta 5) da más daño y menos recarga; los niveles 3 y 5 añaden un proyectil.</p><table class="tbl"><tr><th></th><th>Arma</th><th>Qué hace</th></tr>
      ${Object.values(AUTO).map((a) => `<tr><td>${a.icon}</td><td>${a.name}</td><td>${a.desc}</td></tr>`).join('')}</table>`],
    ['Criaturas', `<h3>Criaturas de las islas</h3><table class="tbl"><tr><th>Criatura</th><th>Cómo se comporta</th></tr>
      ${Object.values(ENEMIES).map((e) => `<tr><td style="color:${e.color}">${e.name}</td><td>${{ chase: 'Te persigue y golpea.', fly: 'Rápido y frágil; vuela sobre los obstáculos.', bomb: 'Se acerca y estalla: ¡apártate del círculo!', kite: 'Mantiene la distancia y dispara.', charge: 'Embiste en línea recta tras avisar.' }[e.ai]}</td></tr>`).join('')}</table>
      <p>Los golpes fuertes se <b>anuncian en el suelo</b> (círculos y franjas rojas o violetas): sal de ahí o esquiva. Lo que cae fuera de la isla, no vuelve.</p>`],
    ['Pasivos', `<h3>Pasivos y mejoras</h3><p>Se acumulan: coger dos veces el mismo suma su efecto.</p><table class="tbl"><tr><th></th><th>Mejora</th><th>Efecto</th><th>Rareza</th></tr>
      ${BOONS.map((b) => `<tr><td>${b.icon}</td><td>${b.name}</td><td>${b.desc}</td><td>${RARE[b.rare]}</td></tr>`).join('')}</table>`],
    ['Controles', `<h3>Controles</h3><table class="tbl">
      <tr><td>${K('W')}${K('A')}${K('S')}${K('D')}</td><td>Moverse</td></tr><tr><td>${K('Espacio')}</td><td>Esquivar</td></tr><tr><td>${K('1')} ${K('2')} ${K('3')}</td><td>Elegir mejora al subir de nivel</td></tr>
      <tr><td>${K('E')}</td><td>Altar / encender ya el Faro</td></tr><tr><td>Rueda</td><td>Zoom</td></tr><tr><td>${K('Esc')}</td><td>Pausa (suelta el ratón) · en la pausa ${K('Q')} abandona</td></tr></table>
      <p>En el móvil: stick izquierdo para moverte; botones para esquivar, usar y elegir mejora.</p>`],
  ];
  return null;
}
