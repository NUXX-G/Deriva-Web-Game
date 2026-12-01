// =====================================================================
//  Manuales de La Corriente, Duelo y Expedición (los de Imperios están en
//  help.js). Las tablas salen de las definiciones compartidas para que
//  nunca se queden desfasadas.
// =====================================================================
import { HULLS } from '../../../shared/race/boat.js';
import { WEAPONS } from '../../../shared/duel/weapons.js';
import { HEROES, ENEMIES, BOONS } from '../../../shared/coop/defs.js';

const K = (k) => `<span class="kbd">${k}</span>`;
const RARE = ['Común', 'Rara', 'Legendaria'];

export function gameSections(kind) {
  if (kind === 'race') return [
    ['La Corriente', `<h3>La Corriente</h3>
      <p>Alrededor del Archipiélago Central sopla un vendaval que nunca se detiene. Los pilotos más locos de las tres facciones lo usan para correr regatas a bordo de <b>veleros de éter</b>: cascos ligeros con una vela que muerde la Corriente como si fuera agua.</p>
      <p>Cada circuito es un río de éter colgado sobre el abismo: si te sales, caes y reapareces en el último arco de control. Gana quien cruce primero la meta… o quien siga en pie en Eliminación.</p>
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
    ['Controles', `<h3>Controles</h3>
      <table class="tbl"><tr><td>${K('W')} ${K('↑')}</td><td>Velas a tope</td></tr><tr><td>${K('S')} ${K('↓')}</td><td>Frenar / marcha atrás</td></tr><tr><td>${K('A')} ${K('D')}</td><td>Timón</td></tr>
      <tr><td>${K('Espacio')} + timón</td><td>Derrapar (mantén para cargar, suelta para el mini-turbo)</td></tr><tr><td>${K('Mayús')}</td><td>Turbo</td></tr><tr><td>${K('R')}</td><td>Reaparecer</td></tr><tr><td>${K('C')}</td><td>Cambiar cámara</td></tr></table>
      <p>Con mando: gatillos para acelerar y frenar, stick izquierdo para el timón, X o RB para derrapar y A para el turbo. En el móvil las velas van solas: arrastra el pulgar izquierdo para girar.</p>`],
  ];
  if (kind === 'duel') return [
    ['Los Islotes del Desafío', `<h3>Los Islotes del Desafío</h3>
      <p>Rocas diminutas donde las tres facciones resuelven sus deudas de honor. Cada ronda se juega en <b>un mapa nuevo</b> generado al azar; empiezas con las manos vacías y tienes que agarrar el arma que pilles.</p>
      <ul><li><b>A rondas:</b> todos contra todos, gana la ronda el último en pie.</li><li><b>Por equipos:</b> dos equipos a rondas.</li><li><b>Caos:</b> 3 minutos con reaparición; gana quien más bajas haga.</li></ul>
      <p>Si una ronda se alarga, llega la <b>tormenta de éter</b> y quema a todos poco a poco. Si caes al abismo, se acabó; si alguien te había golpeado justo antes, la baja es suya.</p>`],
    ['Moverse rápido', `<h3>Moverse rápido</h3>
      <p>El movimiento es la mitad del juego:</p>
      <ul><li><b>Encadenar saltos:</b> mantén ${K('Espacio')} y saltarás nada más tocar el suelo sin perder velocidad.</li>
      <li><b>Air strafe:</b> en el aire, gira el ratón suavemente hacia un lado mientras pulsas ${K('A')} o ${K('D')} hacia ese mismo lado. Ganas velocidad con cada salto.</li>
      <li><b>Deslizar:</b> agáchate (${K('Ctrl')} o ${K('C')}) a la carrera y sales disparado; salta durante el deslizamiento para conservar el impulso.</li>
      <li><b>Propulsor de éter:</b> ${K('Mayús')}, dos cargas que se recargan solas.</li>
      <li>Las <b>plataformas de salto</b> enseñan su trayectoria con un arco de puntos.</li></ul>`],
    ['Armas', `<h3>Armas</h3><p>Solo llevas una (más la patada). Pasa por encima de un arma con las manos vacías para cogerla, o pulsa ${K('E')} para cambiarla por la tuya. Cuando se vacía, <b>lánzala</b> con ${K('Q')}: también hace daño y empuja.</p>
      <table class="tbl"><tr><th>Arma</th><th>Daño</th><th>Cabeza</th><th>Munición</th></tr>
      ${WEAPONS.map((w) => `<tr><td style="color:${w.color}">${w.name}</td><td>${w.pellets ? w.pellets + ' × ' : ''}${w.dmg}</td><td>×${w.head}</td><td>${w.ammo === Infinity ? '∞' : w.ammo}</td></tr>`).join('')}</table>
      <p>La <b>patada</b> (${K('F')} o clic derecho) hace poco daño pero empuja mucho: úsala al borde de un islote.</p>`],
    ['Controles', `<h3>Controles</h3><table class="tbl">
      <tr><td>${K('W')}${K('A')}${K('S')}${K('D')}</td><td>Moverse</td></tr><tr><td>${K('Espacio')}</td><td>Saltar (mantén para encadenar)</td></tr><tr><td>${K('Ctrl')} / ${K('C')}</td><td>Agacharse · a la carrera, deslizar</td></tr>
      <tr><td>${K('Mayús')}</td><td>Propulsor de éter</td></tr><tr><td>Clic</td><td>Disparar</td></tr><tr><td>${K('F')} / clic derecho</td><td>Patada</td></tr><tr><td>${K('Q')}</td><td>Lanzar el arma</td></tr><tr><td>${K('E')}</td><td>Cambiar de arma</td></tr><tr><td>${K('Tab')}</td><td>Marcador</td></tr></table>
      <p>La sensibilidad del ratón y el campo de visión se ajustan en la pantalla de "Haz clic para jugar".</p>`],
  ];
  if (kind === 'coop') return [
    ['Más allá de los Faros', `<h3>Más allá de los Faros</h3>
      <p>Pasados los Faros, las islas no tienen nombre: nadie ha vuelto para ponérselo. Vuestra expedición cruza una cadena de ellas. En cada isla:</p>
      <ol><li>Explorad: los <b>altares</b> dan una mejora a quien los use (${K('E')}).</li><li>Encontrad el <b>Faro roto</b> y encendedlo (${K('E')}): despierta a su <b>guardián</b>.</li><li>Venced al guardián y <b>cada uno elige una mejora</b> (1 de 3).</li><li>Cruzad el abismo a la siguiente isla.</li></ol>
      <p>En la última, el <b>Ojo del Abismo</b>, espera el <b>Titán Errante</b>. Ojo con el reloj: <b>la amenaza crece con el tiempo</b> (Calma → Brisa → … → TITÁNICO). Si alguien cae, <b>quedaos a su lado</b> y se levanta; solo se pierde si caéis todos.</p>`],
    ['Héroes', `<h3>Héroes</h3><p>Tu facción elige tu héroe.</p>
      ${Object.values(HEROES).map((h) => `<h4 style="color:${h.color}">${h.title}</h4><p>${h.desc}</p><ul><li><b>Clic · ${h.primary.name}</b></li><li><b>Clic derecho · ${h.secondary.name}</b> (recarga ${h.secondary.cd} s)</li><li><b>${K('Q')} · ${h.ult.name}</b> (recarga ${h.ult.cd} s)</li></ul>`).join('')}
      <p>Todos esquivan con ${K('Espacio')}: un impulso con un instante de invulnerabilidad.</p>`],
    ['Criaturas', `<h3>Criaturas de las islas</h3><table class="tbl"><tr><th>Criatura</th><th>Cómo se comporta</th></tr>
      ${Object.values(ENEMIES).map((e) => `<tr><td style="color:${e.color}">${e.name}</td><td>${{ chase: 'Te persigue y golpea.', fly: 'Rápido y frágil; vuela sobre los obstáculos.', bomb: 'Se acerca y estalla: ¡apártate del círculo!', kite: 'Mantiene la distancia y dispara.', charge: 'Embiste en línea recta tras avisar.' }[e.ai]}</td></tr>`).join('')}</table>
      <p>Los golpes fuertes se <b>anuncian en el suelo</b> (círculos y franjas rojas o violetas): sal de ahí o esquiva. Lo que cae fuera de la isla, no vuelve.</p>`],
    ['Mejoras', `<h3>Mejoras</h3><p>Se acumulan: coger dos veces la misma suma su efecto.</p><table class="tbl"><tr><th></th><th>Mejora</th><th>Efecto</th><th>Rareza</th></tr>
      ${BOONS.map((b) => `<tr><td>${b.icon}</td><td>${b.name}</td><td>${b.desc}</td><td>${RARE[b.rare]}</td></tr>`).join('')}</table>`],
    ['Controles', `<h3>Controles</h3><table class="tbl">
      <tr><td>${K('W')}${K('A')}${K('S')}${K('D')}</td><td>Moverse</td></tr><tr><td>Ratón</td><td>Apuntar</td></tr><tr><td>Clic (mantén)</td><td>Ataque principal</td></tr><tr><td>Clic derecho</td><td>Habilidad</td></tr>
      <tr><td>${K('Espacio')}</td><td>Esquivar</td></tr><tr><td>${K('Q')}</td><td>Definitiva</td></tr><tr><td>${K('E')}</td><td>Encender el Faro / usar altar</td></tr><tr><td>${K('1')} ${K('2')} ${K('3')}</td><td>Elegir mejora</td></tr><tr><td>Rueda</td><td>Zoom</td></tr></table>
      <p>En el móvil: stick izquierdo para moverte, stick derecho para apuntar y atacar.</p>`],
  ];
  return null;
}
