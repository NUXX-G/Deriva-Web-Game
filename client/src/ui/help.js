// =====================================================================
//  Manual "Cómo se juega"
// =====================================================================
import { FACTIONS, UNITS, MODES, BUILDINGS, BUILDING_NAMES, FACTION_BUILDINGS, RESEARCH, FARO, ABILITIES, TRADE, ATK_TYPES, ARMOR_TYPES, COUNTER, fmtCost, fmtTime, buildingDef } from '../../../shared/defs.js';
import { FORMATIONS } from '../../../shared/formations.js';
import { gameSections } from './gamehelp.js';

const MAP_SVG = `<svg class="diagram" viewBox="0 0 520 300" width="520" role="img" aria-label="Esquema del mapa">
  <defs><radialGradient id="g1"><stop offset="0" stop-color="#6fae5a"/><stop offset="1" stop-color="#4f8a46"/></radialGradient></defs>
  <rect width="520" height="300" rx="12" fill="#1b2244"/>
  <g transform="translate(150 150)">
    <circle r="128" fill="none" stroke="#6ff0e6" stroke-opacity=".18" stroke-width="34"/>
    <circle r="62" fill="url(#g1)"/>
    ${[0, 1, 2, 3, 4].map((i) => { const a = i === 0 ? 0 : (i * 2 * Math.PI) / 4 + 0.6; const r = i === 0 ? 0 : 36; return `<g transform="translate(${Math.cos(a) * r} ${Math.sin(a) * r})"><rect x="-5" y="-5" width="10" height="10" transform="rotate(45)" fill="#fff" stroke="#141a33"/></g>`; }).join('')}
    ${[0, 1, 2, 3].map((i) => { const a = (i * Math.PI) / 2 + 0.3; return `<circle cx="${Math.cos(a) * 95}" cy="${Math.sin(a) * 95}" r="13" fill="#5fb8a2" stroke="#7ff6ee" stroke-width="2"/>`; }).join('')}
    ${[0, 1, 2, 3].map((i) => { const a = (i * Math.PI) / 2 + Math.PI / 4; return `<circle cx="${Math.cos(a) * 140}" cy="${Math.sin(a) * 140}" r="0" />`; }).join('')}
    <path d="M 0 -128 A 128 128 0 0 1 128 0" fill="none" stroke="#6ff0e6" stroke-width="2" stroke-dasharray="4 6" marker-end="url(#arr)"/>
  </g>
  <g font-family="Figtree, sans-serif" font-size="13" fill="#eef1f7">
    <text x="300" y="60">● Isla central con los <tspan fill="#d8b46a">Faros</tspan> (rombos)</text>
    <text x="300" y="100"><tspan fill="#6ff0e6">●</tspan> La Corriente: anillo de viento</text>
    <text x="300" y="118" fill="#b9c1d9">  donde giran las islas errantes</text>
    <text x="300" y="158"><tspan fill="#5fb8a2">●</tspan> Islas errantes: recursos ricos.</text>
    <text x="300" y="176" fill="#b9c1d9">  Ancladas = rampas abiertas</text>
    <text x="300" y="216">● Bases de los jugadores en el anillo</text>
    <text x="300" y="234" fill="#b9c1d9">  exterior, con islas de expansión</text>
    <text x="300" y="252" fill="#b9c1d9">  e islotes. Se unen con puentes.</text>
  </g>
</svg>`;

function sections() {
  const s = [];
  s.push(['De qué va DERIVA', `
    <h3>De qué va DERIVA</h3>
    <p><b>DERIVA</b> es un juego de estrategia en tiempo real (RTS) para navegador, de <b>2 a 20 jugadores</b>. Cada jugador dirige una facción en un archipiélago de islas flotantes: recoge recursos, levanta una base, investiga tecnología y forma un ejército para dominar el cielo. Todo pasa a la vez y en directo: no hay turnos.</p>
    <h4>Una partida típica</h4>
    <ol>
      <li><b>Arranque (primeros minutos):</b> pones a tus obreros a recolectar, entrenas más y construyes viviendas. Una economía fuerte gana partidas.</li>
      <li><b>Expansión:</b> limpias de guardianes los islotes cercanos, construyes Almacenes y tiendes puentes. Más territorio = más recursos.</li>
      <li><b>Tecnología:</b> avanzas de Era, investigas mejoras y eliges qué unidades necesitas según lo que veas en el enemigo.</li>
      <li><b>Control del mapa:</b> peleas por los Faros (que dan muchos recursos), por las islas errantes y por la Lluvia de Éter. Con muchos jugadores, firmas pactos… y los rompes en el peor momento.</li>
      <li><b>Final:</b> el último en pie gana. Murallas, puertas y torres te ayudan a resistir; escuadrones y formaciones, a romper las defensas ajenas.</li>
    </ol>
    <h4>El mundo: la Deriva</h4>
    <p>Hace mil años, la <b>Gran Piedra de Éter</b> que sostenía el mundo se partió. Los continentes se rompieron en pedazos y quedaron flotando sobre un mar infinito de nubes. Los cronistas lo llaman <i>el Quiebre</i>; los obreros lo llaman <i>"el lunes"</i>.</p>
    <p>Desde entonces todo deriva. Alrededor del Archipiélago Central sopla <b>la Corriente</b>, un vendaval que nunca se detiene y que arrastra a las islas errantes en una órbita eterna. En el centro se alzan los <b>Faros</b>: agujas antiguas que canalizan el éter. Cuenta la leyenda que quien los controle a todos podrá detener la Deriva. Cuenta también que nadie lo ha conseguido, porque siempre hay alguien que llega con más tropas.</p>
    <p>De vez en cuando aún caen del cielo fragmentos de la Gran Piedra: es la <b>Lluvia de Éter</b>, y cada vez provoca una pequeña guerra.</p>
    <h4>Las facciones</h4>
    <p><b style="color:#d9772b">La Forja.</b> Descendientes de los mineros que quedaron atrapados en las islas más pesadas. Creen que el cielo se conquista a base de hierro, vapor y remaches. Su lema oficial es <i>"Si flota, se remacha"</i>; el extraoficial, <i>"Si no flota, también"</i>.</p>
    <p><b style="color:#6bcf4a">La Espesura.</b> El bosque que creció sobre los restos del Quiebre: una mente colectiva de raíces, esporas y bichos que trata el éter como savia. No conquista: <i>crece</i>. Lo malo es que crece encima de tu base.</p>
    <p><b style="color:#9fd8ff">Los Alados.</b> Una orden de monjes-pilotos que renunció al suelo hace generaciones. Viven en santuarios de mármol y consideran el abismo un templo. Su filosofía: <i>"El suelo es una sugerencia"</i>.</p>
    <p><b>Los Guardianes</b> son gólems, centinelas y titanes de la antigua civilización que aún vigilan los islotes. No tienen bando. Tampoco sentido del humor.</p>
    <div class="callout">¿Primera vez? Pulsa <b>Practicar contra un bot</b> y sigue el panel <b>Primeros pasos</b>. Y en cualquier momento, <span class="kbd">F1</span>.</div>`]);
  s.push(['Objetivo', `
    <h3>Objetivo</h3>
    <p><b>DERIVA</b> es un juego de estrategia en tiempo real para 2 a 20 jugadores. Cada uno empieza con un <b>Núcleo</b> y unos pocos obreros en una isla flotante. Recolecta recursos, levanta tu base, entrena un ejército y conquista el cielo.</p>
    <h4>Cómo se gana</h4>
    <ul>
      <li><b>Conquista (siempre):</b> sé el último en pie. Destruye todos los Núcleos enemigos; quien se queda sin Núcleos tiene un tiempo límite para construir otro y, si no lo consigue, queda eliminado. <i>Un enemigo muerto no vuelve a por más.</i></li>
      <li><b>Gloria (si hay límite de tiempo):</b> si se acaba el tiempo y quedan varios en pie, gana el equipo con más Gloria. La Gloria se gana sobre todo destruyendo unidades y edificios enemigos.</li>
      <li><b>Faros (opcional):</b> el anfitrión puede activar en la sala la <b>victoria por Faros</b>: si tu equipo controla la mayoría el tiempo suficiente, gana. Desactivada por defecto: los Faros dan recursos, no la partida.</li>
    </ul>
    ${MAP_SVG}
    <div class="callout">Si es tu primera partida, crea una sala, añade un bot <b>Fácil</b> y sigue el panel <b>Primeros pasos</b> de arriba a la izquierda.</div>`]);
  s.push(['Primeros pasos', `
    <h3>Primeros pasos</h3>
    <ol>
      <li><b>Pon a trabajar a los obreros.</b> Arrastra un recuadro sobre ellos y haz <b>clic derecho</b> en un cristal de Éter (azul). Irán y volverán solos al Núcleo.</li>
      <li><b>Entrena más obreros.</b> Haz clic en el Núcleo y pulsa <span class="kbd">Q</span>. Una buena economía tiene entre 16 y 24 obreros.</li>
      <li><b>Pon algunos en el Mineral.</b> Las vetas violetas dan Mineral, que necesitas para los edificios. Una proporción de 2 en Éter por cada 1 en Mineral funciona bien.</li>
      <li><b>Construye viviendas</b> antes de llegar al límite de población (el número se pone rojo arriba). Obrero → <span class="kbd">B</span> → <span class="kbd">Q</span>.</li>
      <li><b>Construye un cuartel</b> y entrena tropas. Usa el punto de reunión (clic derecho con el edificio seleccionado) para que se agrupen en un sitio.</li>
      <li><b>Explora y expándete.</b> Cerca de tu base hay una isla de expansión unida por tierra. Construye allí un Almacén para recolectar más.</li>
      <li><b>Avanza de Era</b> desde el Núcleo para desbloquear unidades potentes.</li>
      <li><b>Ve a por los Faros</b> cuando tengas un ejército: dan Éter y Mineral sin parar.</li>
      <li><b>Organiza tu ejército</b> con <span class="kbd">F3</span>: escuadrones con nombre y formación.</li>
    </ol>`]);
  s.push(['Economía', `
    <h3>Economía</h3>
    <table><tr><th>Recurso</th><th>De dónde sale</th><th>Para qué sirve</th></tr>
      <tr><td style="color:#6ff0e6">Éter</td><td>Cristales azules. También ${FARO.eterPerSec}/s por cada Faro capturado.</td><td>Casi todas las unidades y la mayoría de mejoras.</td></tr>
      <tr><td style="color:#b9a3ff">Mineral</td><td>Vetas de roca violeta.</td><td>Edificios, puentes, unidades avanzadas.</td></tr></table>
    <p>Los obreros llevan cada carga al <b>Núcleo</b> o <b>Almacén</b> más cercano. Cuanto más lejos esté el recurso, más tarda cada viaje, así que construye Almacenes junto a los recursos lejanos.</p>
    <p>Los recursos de las <b>islas errantes</b> y del centro son <b>ricos</b>: cada viaje da un 60% más. Recolectarlos tiene riesgo, porque las islas se mueven.</p>
    <h4>Población</h4>
    <p>Cada unidad ocupa población (los obreros, 1; las unidades grandes, hasta 6). El Núcleo da 12 y cada vivienda +10, hasta el máximo del modo de juego.</p>`]);
  s.push(['Construir y puentes', `
    <h3>Construir y puentes</h3>
    <p>Selecciona un obrero, pulsa <span class="kbd">B</span>, elige el edificio y haz clic en el mapa. El fantasma se ve <span style="color:#7be38f">verde</span> si se puede construir y <span style="color:#ff6b5e">rojo</span> si no (pasa el ratón para ver el motivo). Con <span class="kbd">Mayús</span> puedes colocar varios seguidos.</p>
    <p>Más obreros en la misma obra la terminan antes: selecciónalos y haz clic derecho sobre ella. Con ese mismo gesto los obreros también <b>reparan</b> edificios dañados.</p>
    <p><b>Obras en cadena:</b> con <span class="kbd">Mayús</span> el obrero apunta varias obras y las hace una detrás de otra, aunque estuviera recolectando; al terminar vuelve a su recurso. Si una obra se queda a medias, un obrero ocioso cercano la remata.</p>
    <h4>Demoler</h4>
    <p>Selecciona un edificio tuyo (o varios del mismo tipo, o un puente) y pulsa <b>Demoler</b> (<span class="kbd">Supr</span>) dos veces. Recuperas la mitad del coste según la vida que le quede. Sirve para recolocar la base, liberar espacio o volar un puente con el enemigo encima.</p>
    <h4>Murallas, puertas y caminos</h4>
    <ul>
      <li><b>Murallas:</b> clic en el inicio y clic en el final para levantar una línea entera. Bloquean el paso a todos.</li>
      <li><b>Puertas:</b> colócalas sobre un tramo de tu muralla (lo sustituyen). En modo <b>automático</b> la hoja baja como un puente levadizo cuando llegan tus tropas y sube si hay enemigos cerca. También puedes dejarla siempre abierta o siempre cerrada.</li>
      <li><b>Caminos:</b> se trazan como las murallas y cuestan muy poco. Las tropas terrestres van un 35% más rápido por ellos y los prefieren al buscar ruta. El enemigo también los puede usar.</li>
    </ul>
    <h4>Puentes</h4>
    <p>Las islas están separadas por el abismo. Para unirlas por tierra, selecciona un obrero, pulsa <span class="kbd">P</span>, haz clic en el borde de tu isla y luego en la otra orilla (máx. 16 casillas).</p>
    <ul>
      <li>Cuestan Mineral por casilla (la mitad para La Forja).</li>
      <li><b>Cualquiera puede cruzarlos</b>, incluido el enemigo. Un puente es una puerta en las dos direcciones.</li>
      <li>Se pueden <b>destruir</b> (tropas → <span class="kbd">A</span> → clic en el puente). Lo que haya encima cae al abismo.</li>
      <li>No se pueden construir sobre <b>la Corriente</b> (el anillo de viento que rodea la isla central).</li>
    </ul>
    <h4>Edificios</h4>
    <table><tr><th>Edificio</th><th>Coste</th><th>Para qué sirve</th></tr>
      ${Object.keys(BUILDINGS).map((k) => { const b = buildingDef('espesura', k); return `<tr><td>${BUILDING_NAMES.forja[k]} / ${BUILDING_NAMES.espesura[k]} / ${BUILDING_NAMES.alados[k]}</td><td>${fmtCost(b.cost)}</td><td>${b.desc}${b.era > 1 ? ' (Era ' + 'I'.repeat(b.era) + ')' : ''}</td></tr>`; }).join('')}
    </table>`]);
  s.push(['Combate', `
    <h3>Combate</h3>
    <ul>
      <li><b>Clic derecho</b> sobre un enemigo: atacarlo.</li>
      <li><span class="kbd">A</span> + clic en el suelo: <b>avance de ataque</b>. Avanzan y atacan a todo lo que encuentren. Es la forma más segura de mover un ejército.</li>
      <li><span class="kbd">H</span>: <b>mantener posición</b>. No se mueven, pero disparan a lo que tengan a su alcance. Muy útil para defender un puente.</li>
      <li>Las unidades sin órdenes atacan solas a los enemigos que ven y ayudan a los aliados cercanos que estén siendo atacados.</li>
    </ul>
    <h4>Tierra y aire</h4>
    <p>Las unidades aéreas vuelan sobre el abismo y no necesitan puentes, pero <b>solo las pueden atacar las unidades que disparan al aire</b> (lo pone en su ficha). Ten siempre algo antiaéreo.</p>
    <h4>Armadura y mejoras</h4>
    <p>La armadura resta daño a cada golpe. En el Arsenal puedes investigar <b>Armas</b> (+12% de daño) y <b>Blindaje</b> (+1 de armadura) para todas tus unidades.</p>
    <h4>Gloria</h4>
    <p>Destruir unidades da una Gloria igual a la décima parte de su coste, y destruir edificios, la quinta parte. Cada Faro da ${FARO.gloriaPerSec} de Gloria por segundo.</p>`]);
  s.push(['Estrategia y counters', `
    <h3>Estrategia y counters</h3>
    <p>Cada unidad tiene un <b>tipo de ataque</b> y un <b>tipo de armadura</b>. El daño se multiplica según la combinación, así que la composición del ejército decide la batalla mucho más que el número de unidades. Mira qué entrena tu rival y responde.</p>
    <table><tr><th>Ataque \\ Armadura</th>${Object.keys(ARMOR_TYPES).map((k) => `<th>${ARMOR_TYPES[k].name}</th>`).join('')}</tr>
      ${Object.keys(COUNTER).map((a) => `<tr><td>${ATK_TYPES[a].name}</td>${Object.keys(ARMOR_TYPES).map((k) => { const v = COUNTER[a][k]; return `<td style="color:${v >= 1.2 ? '#7be38f' : v <= 0.65 ? '#ff6b5e' : '#b9c1d9'};font-weight:${v >= 1.2 || v <= 0.65 ? 700 : 400}">×${v}</td>`; }).join('')}</tr>`).join('')}
    </table>
    <ul>
      <li><b>Perforante</b> (fusileros, arqueros, lanzaesporas, torres): destroza unidades ligeras y aéreas, pero rebota en las pesadas y en los edificios.</li>
      <li><b>Asedio</b> (morteros, autómatas, arietes, grifos): imprescindible para derribar bases y muy bueno contra pesadas.</li>
      <li><b>Normal</b>: equilibrado. <b>Mágico</b>: fiable contra cualquier unidad, flojo contra edificios.</li>
      <li>Los edificios son duros: sin unidades de asedio, atacar una base es muy lento. Y al revés: una buena defensa compra tiempo.</li>
    </ul>
    <h4>Posturas</h4>
    <p>Selecciona tropas y pulsa <span class="kbd">Y</span> para cambiar su postura: <b>Agresiva</b> (persiguen lejos), <b>Defensiva</b> (persiguen un poco y vuelven) o <b>Mantener</b> (no se mueven por su cuenta). Con Mantener, unos tiradores protegen un puente sin que los atraigan a una trampa.</p>
    <h4>Murallas</h4>
    <p>Obrero → <span class="kbd">B</span> → Muralla. Haz clic donde empieza y donde acaba y se levanta la línea entera (con <span class="kbd">Mayús</span> encadenas tramos). Bloquean el paso a todos, también a ti: deja huecos o ciérralas por completo para tapar un puente o una rampa. Cuestan poco Mineral y los obreros las construyen rápido.</p>
    <h4>Mejoras</h4>
    <p>Además de Armas y Blindaje (hasta nivel III), hay mejoras de <b>Puntería</b> (+1 de alcance perforante, en el cuartel), <b>Marcha forzada</b>, <b>Mampostería</b> (edificios más duros), <b>Exploradores</b> (más visión) y una mejora especial de cada facción. Investigar en el momento justo vale tanto como tener más tropas.</p>
    <h4>Consejos de estratega</h4>
    <ul>
      <li>Explora pronto: lo que no ves no lo puedes contrarrestar.</li>
      <li>No dejes de producir obreros los primeros minutos.</li>
      <li>Expándete cuando tu base principal esté saturada (unos 16-20 obreros).</li>
      <li>Ataca donde el rival no está: un grupo pequeño en su economía obliga a su ejército a volver.</li>
      <li>Combate con el Capitán y las habilidades listas, nunca con todo recargándose.</li>
    </ul>`]);
  s.push(['Ejército y formaciones', `
    <h3>Ejército y formaciones</h3>
    <p>Un ejército grande se maneja por <b>escuadrones</b>. Selecciona tropas y pulsa <span class="kbd">Ctrl</span> + un número para crear uno; el número lo vuelve a seleccionar. En el panel de <b>Ejército</b> (<span class="kbd">F3</span> o el botón de las espadas) puedes ponerles nombre, ver su composición y su vida, y asignarles una formación.</p>
    <p><b>Organizar automáticamente</b> reparte todas tus tropas por función: Vanguardia (cuerpo a cuerpo), Tiradores, Asedio, Escuadra aérea, Apoyo y Capitán, cada uno con una formación adecuada.</p>
    <h4>Formaciones</h4>
    <ul>
      ${Object.values(FORMATIONS).map((f) => `<li><b>${f.name}:</b> ${f.desc}</li>`).join('')}
    </ul>
    <p>Con formación, las tropas <b>marchan unidas al paso del más lento</b> (los rezagados aceleran para alcanzar al grupo) y al llegar se colocan en su sitio, mirando hacia el destino. Los de cuerpo a cuerpo siempre van delante y los tiradores, curanderos y artillería, detrás.</p>
    <h4>Tus propias formaciones</h4>
    <p>En el <b>Editor de formaciones</b> tienes un plano de 15×15: pinta los huecos (el número indica el orden: los primeros son la primera línea), activa la simetría si quieres, ajusta la separación y guárdala. Aparecerá en el selector de formaciones y en el panel de Ejército.</p>
    <p>Y si no quieres planos: <b>arrastra con el botón derecho</b> para dibujar la línea donde quieres a tus tropas, recta o curva.</p>`]);
  s.push(['Diplomacia y equipos', `
    <h3>Diplomacia y equipos</h3>
    <p>En la sala, el anfitrión elige entre <b>todos contra todos</b> o <b>por equipos</b> (de 2 a 10 equipos), de 2 a 20 jugadores y con números impares incluidos. En todos contra todos se puede activar la <b>diplomacia libre</b>.</p>
    <h4>Pactos</h4>
    <ul>
      <li>Abre el panel de <b>Diplomacia</b> (botón de arriba a la derecha) y pulsa <i>Proponer pacto</i>. Si el otro jugador acepta, pasáis a ser aliados.</li>
      <li>Los aliados comparten visión, no se pueden atacar y ganan juntos si son los últimos en pie.</li>
      <li>Una alianza no puede superar la mitad de los jugadores, y tiene que quedar alguien fuera.</li>
      <li>Un pacto dura al menos 1 minuto. Después puedes <b>romperlo</b> cuando quieras… y todo el mundo se enterará.</li>
    </ul>
    <h4>Ayudar a tus aliados</h4>
    <ul>
      <li><b>Enviar recursos:</b> desde el panel de Diplomacia, de 100 en 100.</li>
      <li><b>Señales:</b> <span class="kbd">Alt</span> + clic en el mapa (o la tecla <span class="kbd">G</span>) marca un punto para tu equipo, con aviso en el minimapa.</li>
      <li><b>Chat de equipo:</b> <span class="kbd">Intro</span> y luego <span class="kbd">Tab</span> para cambiar entre Todos y Equipo.</li>
    </ul>
    <h4>Cuentas y clasificación</h4>
    <p>Puedes jugar como invitado o crear una cuenta (solo nombre y contraseña). Con cuenta, cada partida suma a tus estadísticas y a tu <b>ELO</b>, que aparece en la clasificación del menú. Ganar a jugadores con más ELO da más puntos; las partidas solo contra bots cuentan menos.</p>`]);
  s.push(['Capitanes y habilidades', `
    <h3>Capitanes y habilidades</h3>
    <h4>El Capitán</h4>
    <p>Cada facción tiene un <b>Capitán</b>, un héroe único que se entrena en el Núcleo. Solo puedes tener uno a la vez.</p>
    <ul>
      <li>Gana <b>experiencia</b> cuando derrota enemigos y cuando caen enemigos cerca de él. Sube hasta el <b>nivel 5</b>, y con cada nivel tiene un 15% más de vida, de daño y de potencia en sus habilidades.</li>
      <li>Si cae, puedes volver a entrenarlo y <b>conserva su nivel</b>.</li>
      <li>Tiene un aura dorada para que lo reconozcas en la batalla.</li>
    </ul>
    <table><tr><th>Capitán</th><th>Habilidades</th></tr>
      ${['f_capitan', 'e_capitan', 'a_capitan'].map((k) => `<tr><td>${UNITS[k].name}<br><small style="color:#8590b3;font-weight:400">${FACTIONS[UNITS[k].faction].name}</small></td><td>${UNITS[k].abilities.map((a) => `<b>${ABILITIES[a].name}:</b> ${ABILITIES[a].desc}`).join('<br>')}</td></tr>`).join('')}
    </table>
    <h4>Habilidades de las unidades</h4>
    <p>Muchas unidades tienen una habilidad. Selecciónalas y pulsa <span class="kbd">Z</span> <span class="kbd">X</span> <span class="kbd">C</span> <span class="kbd">V</span> (o el botón de la fila de abajo). Algunas se lanzan al instante y otras piden un clic en el suelo o en un enemigo. El botón muestra los segundos de recarga.</p>
    <p>Los colores bajo las unidades indican qué les pasa: <span style="color:#6fb6ff">azul</span> = protegida, <span style="color:#ff8a5a">naranja</span> = potenciada, <span style="color:#c07bff">violeta</span> = ralentizada, <span style="color:#ffe066">amarillo</span> = aturdida, <span style="color:#9be36f">verde</span> = inmóvil.</p>
    <table><tr><th>Unidad</th><th>Habilidad</th></tr>
      ${Object.values(UNITS).filter((u) => u.abilities && !u.hero).map((u) => `<tr><td>${u.name}<br><small style="color:#8590b3;font-weight:400">${FACTIONS[u.faction].name}</small></td><td><b>${ABILITIES[u.abilities[0]].name}:</b> ${ABILITIES[u.abilities[0]].desc} <span style="color:#8590b3">(recarga ${ABILITIES[u.abilities[0]].cd} s)</span></td></tr>`).join('')}
    </table>`]);
  s.push(['Guardianes y eventos', `
    <h3>Guardianes y eventos</h3>
    <h4>Guardianes neutrales</h4>
    <p>Los islotes, las islas de expansión y las islas errantes están protegidos por <b>guardianes</b>. No atacan bases: defienden su zona y, si te alejas, vuelven a su puesto y se curan.</p>
    <table><tr><th>Guardián</th><th>Vida</th><th>Botín</th><th>Dónde</th></tr>
      <tr><td>${UNITS.n_golem.name}</td><td>${UNITS.n_golem.hp}</td><td>${fmtCost(UNITS.n_golem.bounty)}</td><td>Islotes y expansiones</td></tr>
      <tr><td>${UNITS.n_sentinel.name}</td><td>${UNITS.n_sentinel.hp}</td><td>${fmtCost(UNITS.n_sentinel.bounty)}</td><td>Islotes, expansiones e islas errantes. Ataca también al aire.</td></tr>
      <tr><td>${UNITS.n_titan.name}</td><td>${UNITS.n_titan.hp}</td><td>${fmtCost(UNITS.n_titan.bounty)}</td><td>Islas errantes</td></tr>
    </table>
    <p>Vencerlos da <b>botín</b>, Gloria y experiencia a tu Capitán, y te deja libres sus recursos. Al principio de la partida es una buena forma de ganar ventaja.</p>
    <h4>Lluvia de Éter</h4>
    <p>Cada pocos minutos cae una <b>Lluvia de Éter</b> en algún punto del mapa: aparecen varios cristales ricos. Todos los jugadores reciben el aviso y la zona parpadea en el minimapa. Pulsa <span class="kbd">Espacio</span> para ir allí. Quien llegue primero se lo lleva.</p>
    <h4>Mercado</h4>
    <p>Desde el Núcleo puedes cambiar ${TRADE.give} de un recurso por ${TRADE.get} del otro (teclas <span class="kbd">Z</span> y <span class="kbd">X</span>). Sale caro, pero te saca de un apuro.</p>`]);
  s.push(['La Deriva', `
    <h3>La Deriva</h3>
    <p>Entre las bases y la isla central gira <b>la Corriente</b>, un anillo de viento. Dentro flotan las <b>islas errantes</b>, con recursos ricos.</p>
    <ul>
      <li><b>Fase anclada:</b> las islas están quietas y unas <span style="color:#6ff0e6">rampas brillantes</span> las conectan con la isla central y con las islas exteriores. Es el momento de cruzar a pie.</li>
      <li><b>Fase de deriva:</b> cuando el contador llega a cero, las rampas desaparecen y las islas avanzan hasta el siguiente punto de anclaje. <b>Todo lo que esté sobre una rampa cae al abismo.</b></li>
      <li>Lo que esté <b>encima</b> de una isla errante (tropas, obreros o edificios) <b>viaja con ella</b>. Puedes usarlas como transporte para desembarcar junto a la base de otro jugador.</li>
      <li>Cada Deriva cambia a qué base queda unida cada isla, así que el mapa cambia durante la partida.</li>
    </ul>
    <div class="callout">El contador de la barra superior te dice cuánto falta. Quince segundos antes suena un aviso.</div>`]);
  s.push(['Faros y victoria', `
    <h3>Faros y victoria</h3>
    <p>Para capturar un Faro, mete unidades dentro de su círculo sin que haya enemigos. Primero hay que <b>neutralizarlo</b> si es de otro equipo y después tomarlo. Más unidades lo capturan más rápido; los obreros cuentan la mitad. Si hay unidades de dos equipos, queda <b>en disputa</b> y nadie avanza.</p>
    <p>Los Faros son la gran fuente de recursos del mapa:</p>
    <ul>
      <li><b>Ingreso pasivo:</b> cada Faro tuyo da <b>${FARO.eterPerSec} Éter/s y ${FARO.mineralPerSec} Mineral/s</b> a cada jugador de tu equipo. El <b>Gran Faro</b> del centro da el doble.</li>
      <li><b>Ingreso activo:</b> cada ${FARO.condenseEvery} s el Faro <b>condensa un cristal rico</b> (${FARO.condenseAmount} de Éter) a su lado. Manda obreros a recogerlo… si te atreves.</li>
      <li>También dan visión de la zona y algo de Gloria.</li>
    </ul>
    <p><b>Victoria por Faros (opcional):</b> si el anfitrión la activa, cuando tu equipo controla la <b>mayoría</b> de los Faros empieza una cuenta atrás que ven todos. Si llega a cero, ganas; si pierdes la mayoría, la cuenta retrocede.</p>
    <h4>Modos de partida</h4>
    <table><tr><th>Modo</th><th>Duración</th><th>Faros</th><th>Descripción</th></tr>
      ${Object.values(MODES).map((m) => `<tr><td>${m.name}</td><td>${m.duration ? fmtTime(m.duration) + ' min' : 'Sin límite'}</td><td>${fmtTime(m.faroHold)}</td><td>${m.blurb}</td></tr>`).join('')}
    </table>`]);
  for (const f of Object.values(FACTIONS)) {
    const units = Object.values(UNITS).filter((u) => u.faction === f.key && !u.hero);
    s.push([f.name, `
      <h3>${f.name}</h3><p style="color:#d8b46a;font-style:italic">${f.tagline}</p><p>${f.desc}</p>
      <p><b>Dificultad:</b> ${f.difficulty}. <b>Ventajas:</b> ${f.perks.join(' · ')}</p>
      <table><tr><th>Unidad</th><th>Coste</th><th>Vida</th><th>Daño</th><th>Alcance</th><th>Tipo</th><th>Notas</th></tr>
        ${units.map((u) => `<tr><td>${u.name}<br><small style="color:#8590b3;font-weight:400">${u.role} · Era ${'I'.repeat(u.era)} · ${BUILDING_NAMES[f.key][u.from]}</small></td><td>${fmtCost(u.cost)}<br><small>${u.pop} pob.</small></td><td>${u.hp}${u.armor ? ' (+' + u.armor + ' arm.)' : ''}</td><td>${u.attack ? u.attack.dmg + (u.attack.splash ? ' área' : '') : 'Cura ' + u.heal.amount}</td><td>${u.attack ? (u.attack.range < 1 ? 'Cuerpo a cuerpo' : u.attack.range) : u.heal.range}</td><td>${u.attack ? ATK_TYPES[u.atkType].name : '—'} / ${ARMOR_TYPES[u.armorType].name}</td><td>${u.air ? 'Vuela. ' : ''}${u.attack?.air ? 'Ataca aire. ' : u.attack ? 'Solo tierra. ' : ''}${u.desc}</td></tr>`).join('')}
      </table>`]);
  }
  s.push(['Controles', `
    <h3>Controles</h3>
    <table>
      <tr><td>Clic izquierdo / arrastrar</td><td>Seleccionar. <span class="kbd">Mayús</span> añade o quita de la selección.</td></tr>
      <tr><td>Doble clic o Ctrl + clic</td><td>Selecciona todas las unidades de ese tipo en pantalla.</td></tr>
      <tr><td>Clic derecho</td><td>Orden inteligente: mover, atacar, recolectar, ayudar a construir o fijar el punto de reunión.</td></tr>
      <tr><td><span class="kbd">Mayús</span> + orden</td><td>Encadena órdenes en cola.</td></tr>
      <tr><td>Flechas / ratón en el borde</td><td>Mover la cámara. También con el botón central arrastrando o con clic en el minimapa.</td></tr>
      <tr><td>Rueda</td><td>Zoom.</td></tr>
      <tr><td>Clic derecho y arrastrar</td><td><b>Dibujar una formación</b>: las tropas se reparten a lo largo del trazo (recto o curvo), mirando hacia delante. Si el trazo es corto, forman varias filas.</td></tr>
      <tr><td><span class="kbd">Ctrl</span> + <span class="kbd">1</span>…<span class="kbd">9</span></td><td>Crear escuadrón. El número lo selecciona y pulsarlo dos veces centra la cámara. <span class="kbd">Ctrl</span> + <span class="kbd">Mayús</span> + número añade la selección.</td></tr>
      <tr><td><span class="kbd">F3</span></td><td>Panel de Ejército: escuadrones con nombre, formación de cada uno, organización automática y editor de formaciones.</td></tr>
      <tr><td><span class="kbd">F</span></td><td>Con varias tropas seleccionadas: elegir formación (bloque, línea, cuña, columna, círculo, dispersa o una tuya). Marchan unidas al paso del más lento.</td></tr>
      <tr><td><span class="kbd">Supr</span></td><td>Demoler el edificio o puente seleccionado (pulsa dos veces).</td></tr>
      <tr><td><span class="kbd">A</span> <span class="kbd">M</span> <span class="kbd">D</span> <span class="kbd">H</span> <span class="kbd">T</span></td><td>Atacar / Mover / Detener / Mantener posición / Patrullar.</td></tr>
      <tr><td><span class="kbd">Z</span> <span class="kbd">X</span> <span class="kbd">C</span> <span class="kbd">V</span></td><td>Habilidades de las unidades seleccionadas. En el Núcleo: Mercado.</td></tr>
      <tr><td><span class="kbd">B</span> · <span class="kbd">P</span> · <span class="kbd">R</span></td><td>Obreros: Construir · Puente · Entregar carga.</td></tr>
      <tr><td><span class="kbd">Q</span> <span class="kbd">W</span> <span class="kbd">E</span> <span class="kbd">R</span> <span class="kbd">T</span></td><td>Edificios: entrenar unidades. <span class="kbd">A</span> <span class="kbd">S</span> <span class="kbd">D</span> <span class="kbd">F</span>: investigaciones. <span class="kbd">Y</span>: punto de reunión.</td></tr>
      <tr><td><span class="kbd">I</span></td><td>Seleccionar un obrero ocioso.</td></tr>
      <tr><td><span class="kbd">C</span></td><td>Centrar la cámara en la selección.</td></tr>
      <tr><td><span class="kbd">Espacio</span></td><td>Ir al último aviso.</td></tr>
      <tr><td><span class="kbd">Intro</span></td><td>Chat (<span class="kbd">Tab</span> dentro del chat cambia entre Todos y Equipo).</td></tr>
      <tr><td><span class="kbd">Tab</span> (mantener)</td><td>Marcador.</td></tr>
      <tr><td><span class="kbd">F1</span> · <span class="kbd">F10</span> · <span class="kbd">Esc</span></td><td>Ayuda · Menú · Cancelar.</td></tr>
    </table>`]);
  return s;
}

export function openHelp(root, onClose, startAt = 0, kind = 'rts') {
  const secs = (kind !== 'rts' && gameSections(kind)) || sections();
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="help plate" role="dialog" aria-label="Cómo se juega">
    <nav><h2>Cómo se juega</h2>${secs.map(([t], i) => `<button data-i="${i}">${t}</button>`).join('')}</nav>
    <article><button class="btn small ghost close">Cerrar (Esc)</button><div class="body"></div></article></div>`;
  root.appendChild(bg);
  const body = bg.querySelector('.body');
  const show = (i) => {
    body.innerHTML = secs[i][1];
    bg.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-current', +b.dataset.i === i ? 'true' : 'false'));
    bg.querySelector('article').scrollTop = 0;
  };
  show(startAt);
  bg.querySelector('nav').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) show(+b.dataset.i); });
  const close = () => { bg.remove(); window.removeEventListener('keydown', key, true); onClose && onClose(); };
  const key = (e) => { if (e.key === 'Escape' || e.key === 'F1') { e.preventDefault(); e.stopPropagation(); close(); } };
  window.addEventListener('keydown', key, true);
  bg.querySelector('.close').onclick = close;
  bg.addEventListener('pointerdown', (e) => { if (e.target === bg) close(); });
  return { close, el: bg };
}
