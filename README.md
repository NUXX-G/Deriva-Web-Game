# DERIVA

**Cuatro juegos multijugador de navegador, de 2 a 20 jugadores, en un mismo mundo: un archipiélago de islas flotantes sobre un mar de nubes.**

[![CI y despliegue](https://github.com/NUXX-G/Deriva-Web-Game/actions/workflows/deploy.yml/badge.svg)](https://github.com/NUXX-G/Deriva-Web-Game/actions/workflows/deploy.yml)
![Node](https://img.shields.io/badge/node-%E2%89%A520.11-3c873a)
![Three.js](https://img.shields.io/badge/three.js-r187-black)
![Docker](https://img.shields.io/badge/docker-ghcr.io-2496ed)
![Licencia](https://img.shields.io/badge/licencia-MIT-blue)

**Jugar:** https://deriva.nelsonffkarlsson.com · réplica: https://nelsonfardilha2dam.alwaysdata.net

> Hace mil años la Gran Piedra de Éter que sostenía el mundo se partió. Los continentes quedaron flotando, hechos pedazos, sobre un mar infinito de nubes. Los cronistas lo llaman *el Quiebre*; los obreros lo llaman *"el lunes"*. Desde entonces todo deriva.

Todo lo que se ve y se oye en DERIVA (modelos 3D, texturas, iconos, música de motor, disparos y explosiones) **se genera por código**. El repositorio no contiene ni un solo asset binario.

---

## Índice

1. [El mundo](#el-mundo)
2. [Los juegos](#los-juegos)
   - [Imperios](#imperios--estrategia-en-tiempo-real)
   - [La Corriente](#la-corriente--carreras-de-veleros-de-éter)
   - [Duelo](#duelo--shooter-de-arena-en-primera-persona)
   - [Expedición](#expedición--roguelike-cooperativo)
3. [La plataforma](#la-plataforma)
4. [Bajo el capó, juego a juego](#bajo-el-capó-juego-a-juego)
5. [Tecnología](#tecnología)
6. [Rendimiento](#rendimiento)
7. [Pruebas y CI](#pruebas-y-ci)
8. [Instalar con Docker (uno o dos servidores)](#instalar-con-docker) · [producción actual](#producción-derivanelsonffkarlssoncom)
9. [Desarrollo local](#desarrollo-local)
10. [Despliegue en alwaysdata](#despliegue-en-alwaysdata)
11. [Configuración](#configuración)
12. [Estructura del proyecto](#estructura-del-proyecto)
13. [Licencia](#licencia)

---

## El mundo

Al entrar no hay una lista de juegos: hay **una carta de navegación**. El portal es un portulano en pergamino, dibujado entero en SVG, con líneas de rumbo, rosa de los vientos y notas al margen de la Hermandad de Cartógrafos Mareados. Cada juego es un lugar del mapa:

| Lugar | Juego | Qué pasa allí |
|---|---|---|
| **El Archipiélago Central** | Imperios | Donde los Faros canalizan el éter y cada isla tiene tres dueños y ningún notario. |
| **La Corriente** | La Corriente | El vendaval eterno que rodea el centro. Los veleros más rápidos lo cruzan de lado. |
| **Islotes del Desafío** | Duelo | Rocas diminutas donde se resuelven las deudas de honor. |
| **Más allá de los Faros** | Expedición | Islas sin nombre, guardianes sin dueño y algo enorme que camina sobre las nubes. |

Las tres facciones atraviesan los cuatro juegos y les dan su aspecto:

- **La Forja.** Mineros que quedaron atrapados en las islas más pesadas: hierro, vapor, latón y remaches. *"Si flota, se remacha. Si no flota, también."*
- **La Espesura.** El bosque que creció sobre los restos del Quiebre: raíces, esporas y una mente colectiva que no conquista, *crece*.
- **Los Alados.** Monjes-pilotos que renunciaron al suelo: santuarios de mármol, alas doradas y la convicción de que *el suelo es una sugerencia*.

Cada menú tiene su voz (Mesa de guerra, Tablón de regatas, Cartel de desafío, Cuaderno de expedición) y cada juego su manual (`F1` o *Cómo se juega*), con tablas que se generan de las reglas reales.

---

## Los juegos

**Todos los modos admiten de 2 a 20 jugadores** y todos se pueden jugar **solo contra bots** (cuatro dificultades: fácil, normal, difícil y experto). Salas, código de invitación, cuentas, ELO y clasificación son comunes.

### Imperios · estrategia en tiempo real

Cada jugador dirige una de las tres facciones asimétricas en un mapa procedural de islas flotantes: recoge Éter y Mineral, levanta una base, investiga a lo largo de tres Eras y forma un ejército para dominar el cielo.

- **La Deriva.** Un anillo de islas errantes gira periódicamente alrededor del centro. Ancladas, unas rampas las unen a sus vecinas; al derivar, las rampas desaparecen y lo que esté encima viaja con ellas. El mapa cambia durante la partida.
- **Terreno que se modifica:** puentes (que se pueden destruir con tropas encima), murallas, **puertas levadizas** y **caminos** que aceleran un 35 %. Demolición con reembolso.
- **Escuadrones y formaciones:** seis formaciones que marchan al paso del más lento, editor de formaciones en un plano de 15×15 y formación **dibujada a mano** con el botón derecho.
- **Counters de RTS clásico:** cuatro tipos de ataque contra cinco de armadura, con una matriz explícita.
- **Capitanes** que suben de nivel, 16 unidades con habilidades, **diplomacia libre** (pactos, traiciones, regalos), guardianes neutrales, **Lluvia de Éter** y **Faros**.
- **Bots** que eligen estrategia (presión temprana, expansión o tecnología), reúnen el ejército antes de atacar, se retiran a tiempo, abren dos frentes y pelean por los Faros.

### La Corriente · carreras de veleros de éter

Un arcade de carreras con el espíritu de los grandes de la época de PS2 (y una pizca de karts), pero sobre ríos de éter colgados del cielo y con veleros en vez de coches.

- **Un derrape de los buenos.** Mantén `Espacio` mientras giras: el velero da un saltito, cruza la popa y entra en derrape. **Se carga en tres niveles** (chispas cian, naranjas y violetas) y al soltar sale disparado con un **mini-turbo**. Los derrapes dan **puntos de estilo** con combo; se pierden si tocas el borde.
- **Control de coche:** el timón se suaviza con la velocidad y, al soltarlo, la Corriente te endereza hacia el sentido de la pista. El ratón queda capturado mientras corres; `Esc` pausa y `Q` abandona.
- **Objetos al estilo de los karts:** cajas de éter que cruzan la pista dan seta de vapor, arpón, arpón buscador, mina, escudo de faro, rayo de tormenta o nube de tinta (mejores cuanto más atrás vas). Se usan con `E`. Opción de sala *Carrera limpia*.
- **Nueve circuitos** procedurales: Anillo de los Faros, Cañón de la Forja, Raíces de la Espesura, Cumbres de los Alados, Cascadas de Éter, Espiral del Vértigo, Fundición Negra, Gran Vuelta del Archipiélago y Ojo de la Tormenta. Peralte, **saltos sobre cascadas**, **lomas** para volar un poco, placas de turbo y cristales.
- **Astillero:** casco, vela, colores y estela; **mejoras** (velas, quilla, timón, caldera) que se compran con los **doblones** que ganas corriendo; y un **pintor de velas** píxel a píxel con simetría y emblemas que ven todos los rivales.
- Turbo, rebufo y embestidas. Modos **Gran Premio**, **Sprint**, **Eliminación** y **Resistencia**. Mando y controles táctiles.

### Duelo · shooter de arena en primera persona

Rondas cortas, islotes y cero piedad, con la sensación de los shooters de arena de movimiento rápido (la referencia es STRAFTAT).

- **Movimiento a lo Quake/Source:** *air strafe*, **saltos encadenados**, **deslizamiento** con impulso y *slide-jump*, **propulsor de éter**, **encaramarse a bordes** y **salto de pared** (hasta dos seguidos). Un buen jugador pasa de 9 a más de 20 m/s.
- **Un mapa nuevo en cada ronda**, generado por semilla: cinco arquetipos (corona, mesetas, anillo, **fortaleza** y **archipiélago**) y tres temas de facción, con **torres de vigía**, **pasarelas elevadas**, **ruinas con ventanas**, casetas con tejado, puentes con escaleras y plataformas de salto que dibujan su trayectoria.
- **Veinte armas** que se recogen del suelo: revólver, pistolas gemelas, trabuco, escopeta de clavos, gatling de vapor, carabina, aguijón, rifle de éter y rifle de cristal, ballesta, lanzaesporas, **lanzacohetes** (con salto-cohete), granadero, arpón, jabalina, lanzaespinos, **sable con estocada** y **martillo** que manda al abismo… Vacías, **se lanzan**.
- **Patada** que empuja: el abismo es la mejor arma. El retroceso va al arma, no a la cámara.
- Si solo quedan bots, se reparten la ronda en 3 s (`Intro` para pasar ya); si nadie se hace daño, llega antes la **tormenta de éter**. Modos **A rondas**, **Por equipos** y **Caos**.

### Expedición · roguelike cooperativo de supervivencia

Una expedición más allá de los Faros, por una cadena de islas generadas al azar, hasta plantaros ante el **Titán Errante**. Al estilo de los grandes "supervivientes": **tus armas disparan solas**; tú te mueves, esquivas y eliges.

- **Hordas que crecen sin parar** en cada isla. Recoge el **éter** que sueltan y, al subir de nivel, **elige 1 de 3** sin que se pare la partida: un arma nueva (hasta 6), subir una que ya tienes (hasta nivel 5) o un pasivo.
- **Once armas automáticas:** martillazo, esporas que buscan, flechas que atraviesan, metralla, orbes que giran, calor de fragua, raíces, rayo que salta, yunque, abanico de plumas y vendaval. **Diecisiete pasivos** (daño, cadencia, imán de éter, área, reflejo, pluma de fénix…).
- **Un héroe por facción** con su arma de salida: Martillo de la Forja, Druida de la Espesura y Exploradora de los Alados.
- A los 2:20 el **Faro despierta a su guardián** (o antes con `E`); cuatro guardianes con golpes **anunciados en el suelo** y el Titán al final. **Caer no es morir:** un compañero cerca te levanta.

---

## La plataforma

```mermaid
flowchart LR
  subgraph Navegador
    P[Portal · Carta del Archipiélago]
    C1[Imperios] & C2[La Corriente] & C3[Duelo] & C4[Expedición]
  end
  subgraph Servidor Node.js
    H[HTTP estático<br/>gzip en memoria]
    WS[WebSocket<br/>latido + límite de mensajes]
    RM[Salas · lobby genérico]
    G1[Game] & G2[RaceGame] & G3[DuelGame] & G4[CoopGame]
    A[(Cuentas · ELO)]
  end
  S[shared/<br/>reglas, física y generadores deterministas]
  P --> C1 & C2 & C3 & C4
  C1 & C2 & C3 & C4 <-- JSON --> WS --> RM --> G1 & G2 & G3 & G4
  RM <--> A
  S -. importado por .- G1 & G2 & G3 & G4
  S -. importado por .- C1 & C2 & C3 & C4
```

### Un contrato para los cuatro juegos

`shared/games.js` es el registro de juegos: nombre, género, color, modos, opciones de sala, número de bots al jugar solo y si usan facciones. El portal, el menú de cada juego y la sala se construyen a partir de esa tabla. `server/games.js` crea la partida de la clase adecuada, y `server/rooms.js` la ejecuta sin saber de qué juego se trata. Cada partida cumple el mismo contrato:

| Miembro | Qué hace |
|---|---|
| `tickRate`, `snapEvery` | Frecuencia de simulación y de envío (RTS 20/10 Hz, carreras 30/15 Hz, Duelo 60/20 Hz, Expedición 30/15 Hz) |
| `step()` | Avanza un tick |
| `command(id, orden)` | Aplica una orden de un jugador (validada) |
| `initFor(id)` / `snapshotFor(id)` | Estado inicial y snapshot para un jugador concreto |
| `takeEvents(id)` | Eventos pendientes de ese jugador |
| `eliminate(p)` | El jugador abandona a mitad de partida |
| `over`, `winners`, `summary()` | Final, ganadores y estadísticas (ELO e historial) |

### Modelos de red

Cada juego usa el modelo que le pide su género:

| Juego | Modelo | Por qué |
|---|---|---|
| **Imperios** | **Servidor autoritativo total** con snapshots delta **filtrados por la niebla de guerra** | En un RTS nadie debe poder ver lo que su equipo no ve leyendo el tráfico |
| **La Corriente** | Cada cliente **simula su velero** con la física compartida; el servidor **valida** con un presupuesto de distancia por tiempo real y descarta vueltas imposibles | Respuesta inmediata del timón y del derrape a cualquier latencia |
| **Duelo** | **Predicción** del propio movimiento + **compensación de lag** en los disparos (el servidor rebobina a los rivales al instante que veía quien dispara, máx. 350 ms) | La sensación de un shooter competitivo: lo que ves es lo que das |
| **Expedición** | Movimiento predicho y validado; ataques, enemigos, proyectiles, daño y progreso en el servidor | Cientos de enemigos coherentes para 20 jugadores |

### Defensas contra trampas

- **Movimiento:** presupuesto de distancia que se recarga con el tiempo real (sin márgenes fijos por mensaje). No se acepta una posición dentro de una caja, y la altura ganada en el aire está limitada por el salto, el propulsor, las plataformas y los empujones recibidos.
- **Disparos:** arma, cadencia y munición validadas en el servidor. El origen del disparo debe estar a menos de 1 m del ojo y sin una pared en medio.
- **Atribuciones:** una embestida que reporta un cliente solo cuenta si el servidor vio a los dos barcos juntos y la víctima estaba cayendo.
- **Red:** límite de mensajes por conexión (cubo de 60 a 40/s), `maxPayload` de 64 KB y latido cada 25 s.
- **Reconexión:** cada navegador guarda un token y vuelve a su hueco de la partida en curso.

### Cuentas y clasificación

`server/accounts.js` implementa cuentas mínimas, sin correo ni datos personales:

- Contraseñas con `scrypt` y sal por usuario.
- Tokens de sesión de 192 bits.
- Persistencia JSON con escritura atómica.
- **ELO por equipos** (K = 28 contra humanos, 12 contra bots).
- Historial de las últimas 20 partidas y clasificación.

Los nombres registrados están protegidos.

---

## Bajo el capó, juego a juego

### Imperios

**Bucle.** `server/game/Game.js` avanza a 20 ticks/s con acumulador de tiempo fijo. Cada tick, en este orden:

1. Deriva de las islas errantes.
2. Rejilla de navegación.
3. Hash espacial de 4×4.
4. Efectos diferidos.
5. IA de cada unidad.
6. Separación y caídas al abismo.
7. Edificios.
8. Faros, visión, población y victoria.
9. Bots, escalonados entre ticks.

**Navegación con flow fields** (`server/game/grid.js`): Dijkstra octil con heap binario, más barato por los caminos y más caro junto a bordes y obstáculos (transformada de distancia), para que las rutas vayan por el centro de los pasillos. Además:

- Suavizado por línea de visión.
- Detección de atascos midiendo la distancia de ruta.
- Destino alcanzable más cercano.
- Caché LRU de 80 campos, con versiones menor y mayor de la rejilla.
- Presupuesto de 6 ms por tick.

**Snapshots delta:** cada entidad se serializa una vez por tick; a cada jugador se le envían solo las visibles para su equipo y que cambiaron, entre 1 y 3 KB antes de comprimir. El cliente conserva como "fantasmas" los edificios enemigos que deja de ver.

**Render:**

- Terreno troceado en bloques de 48×48.
- Un `InstancedMesh` por modelo, con el color de equipo por instancia inyectado en el shader estándar.
- Niebla de guerra en una `DataTexture` muestreada en el fragment shader.
- Iconos del HUD renderizados a partir de los propios modelos 3D.

### La Corriente

**Circuitos.** `shared/race/track.js` genera cada circuito con una Catmull-Rom cerrada a partir de la semilla. La curvatura máxima está limitada (suavizado laplaciano hasta `K_MAX`), y cada punto lleva marco de Frenet (tangente, normal y derecha), peralte, anchura y banderas de hueco, rampa o placa. El generador comprueba que todo aterrizaje esté más bajo que su despegue.

**Física en coordenadas de pista** (`shared/race/boat.js`):

- El velero vive en `(s, l, h)`, es decir, avance, lateral y altura, con el rumbo relativo a la tangente.
- El derrape separa la trayectoria (controlable con el timón) del ángulo visual. Así se puede derrapar a 250 km/h sin acabar en el abismo, pero sí se ve como un derrape de verdad.
- La carga es proporcional al ángulo, la velocidad y el tiempo. El mini-turbo sale en la dirección de la velocidad, no de la proa.

**Cliente:**

- Cinta del río con shader propio.
- Surcos luminosos del derrape en un búfer circular de quads.
- Cortina de espuma del color del nivel de carga.
- Cámara de persecución que se abre al derrapar, con *FOV punch* y vibración proporcional al cuadrado del trauma.
- Temas por circuito con su escenografía (pórticos, chimeneas, arcos de raíces, obeliscos) y partículas de ambiente.

**Bots:** siguen una trazada que se ciñe al interior de las curvas, frenan según la curvatura que viene, derrapan con histéresis (no en las eses) y usan el turbo en las rectas.

### Duelo

**Movimiento compartido** (`shared/duel/move.js`, el mismo en cliente, servidor y bots):

- Aceleración por dirección deseada, con tope de velocidad añadida en el aire. Eso es lo que hace posible el *air strafe*.
- Salto con memoria y *coyote time*. Si mantienes el salto, no se aplica fricción al tocar el suelo.
- Deslizamiento con fricción casi nula.
- Colisión de una caja contra cajas alineadas con los ejes, resuelta por ejes y con subida automática de escalones.

**Mapas** (`shared/duel/map.js`):

- Islotes, puentes (que solo se tienden si apoyan en los dos lados), escaleras, casetas, cobertura y armas.
- Apariciones repartidas por muestreo del punto más lejano.
- Al final se **simula cada plataforma de salto con la física real**: se prueban arcos más altos hasta aterrizar donde debe, y si ninguno sirve, la plataforma se retira.

**Impactos:**

- Rayos contra cajas por el método de las losas.
- Cuerpo y cabeza como cajas aparte.
- La dispersión es determinista por número de disparo, así que el cliente dibuja las trazadoras donde el servidor resuelve el impacto.
- El servidor guarda 0,8 s de historial de posiciones para rebobinar.

**Bots:**

- Grafo de navegación sobre todas las superficies pisables: andar, subir saltando, dejarse caer, saltar huecos a la carrera y usar plataformas, con A* sobre montículo binario.
- Combate con *strafe* y distancia preferida para cada arma.
- Puntería con tiempo de reacción, velocidad de giro y un error que se recoloca cada cierto tiempo (no ruido blanco), por dificultad.
- Anticipación de bordes según su propia inercia.

**Cliente:**

- Predicción a 60 Hz e interpolación de render entre pasos.
- Brazos y arma en primera persona con balanceo y retroceso, y una **bota que entra en pantalla** al dar una patada.
- Arena con un shader de cajas que dibuja ladrillo, chapa remachada, tablones, cestería o mármol veteado según el material y la facción, con biseles iluminados y sombra de contacto.

### Expedición

**Islas** (`shared/coop/island.js`): contorno por suma de armónicos, cinco biomas, obstáculos circulares, altares, el Faro roto y los puntos de aparición en el borde.

**Director:** acumula créditos al ritmo `(0,32 + 0,2·jugadores) · dificultad^0,65`. La dificultad crece con el reloj y con cada isla. Con esos créditos compra grupos de criaturas que aparecen en el borde, a media distancia de un jugador al azar.

**Guardianes:** se mueven con una máquina de estados de movimientos con aviso (golpe en área, anillo, espiral, embestida, bombas, invocación) y se enfurecen por debajo del 40 % de vida.

**Bots compañeros:** levantan a los caídos, esquivan los avisos del suelo y los proyectiles que vienen directos, mantienen la distancia de su clase, exploran y, sin humanos, encienden el Faro.

**Cliente:**

- Vista isométrica con la isla en una sola malla: anillos con color, acantilado y panza de roca.
- Hierba, flores y piedrecitas instanciadas.
- Proyectiles en un solo `InstancedMesh`.
- Avisos de ataque que se rellenan hasta el impacto.
- Números de daño.
- Cartas de mejora.

---

## Tecnología

| Capa | Tecnología | Por qué |
|---|---|---|
| Render | **Three.js r187** (WebGL2) | Instancing, shaders a medida (`onBeforeCompile`) y bloom sin un motor pesado |
| Build | **Vite 8** | ES modules y recarga en caliente |
| Servidor | **Node.js ≥ 20** (ESM) | El mismo lenguaje que el cliente: `shared/` se importa en los dos lados |
| Tiempo real | **ws** + `permessage-deflate` | WebSocket mínimo y rápido, con snapshots comprimidos |
| Persistencia | JSON con escritura atómica | Sin base de datos externa |
| Audio | WebAudio sintetizado | Disparos, motores, derrapes y explosiones generados al vuelo |
| Contenedores | **Docker** multi-etapa + **Caddy** + **Tailscale** | Instalar en un servidor o en dos, con HTTPS automático |
| CI/CD | **GitHub Actions** | Compilación, simulaciones de los cuatro juegos, imagen en ghcr.io y despliegue |

La única dependencia de ejecución es `ws`; `three` y `vite` solo se usan para compilar el cliente.

---

## Rendimiento

Medido con las simulaciones sin interfaz (bots, sin red) en un portátil de desarrollo.

| Juego | Escenario | Tick medio | Peor tick |
|---|---|---|---|
| Imperios | 4 jugadores, ~170 unidades | 0,7 ms | — |
| Imperios | 20 jugadores, ~700 unidades | 6–8 ms | — (presupuesto: 50 ms) |
| La Corriente | 6 veleros por circuito | < 0,5 ms | 1–4 ms |
| Duelo | 20 bots, mapa de 72 m | 0,06 ms | 12 ms (generar el grafo de navegación de una ronda nueva) |
| Expedición | 12 bots, hasta 136 enemigos | 0,3 ms | 8 ms |

En el navegador, un fotograma de Duelo cuesta unos 0,3 ms de CPU (lógica y render), así que el límite lo pone la GPU.

---

## Pruebas y CI

```bash
npm test             # todo lo siguiente, en orden
npm run sim -- 4 3 rapida   # Imperios: 4 bots, 3 minutos
npm run sim:race     # La Corriente: 6 bots en cada uno de los 9 circuitos (con objetos)
npm run sim:duel     # Duelo: rondas, equipos, caos y 20 bots
node server/duel/stairtest.js   # Duelo: se suben todas las escaleras de 24 mapas (cliente + servidor)
node server/duel/stalltest.js   # Duelo: las rondas avanzan aunque solo queden bots
node server/duel/flytest.js     # Duelo: el anti-vuelo aguanta a un cliente tramposo
npm run sim:coop     # Expedición: grupos de 2, 3, 4 y 12 bots
npm run test:rooms   # servidor real + WebSocket: crea salas, añade bots y juega
```

Cada simulación falla si una partida no termina, si nadie puntúa o si un tick se pasa de presupuesto. `test:rooms` arranca el servidor de verdad y juega por WebSocket.

Cada *push* a `main` ejecuta `.github/workflows/deploy.yml`:

1. **test:** `npm ci`, compilación, todas las simulaciones y pruebas, y `/health`.
2. **imagen:** construye la imagen Docker y la publica en `ghcr.io/nuxx-g/deriva-web-game` (`:latest` y `:<sha>`).
3. **casa:** actualiza el contenedor del servidor de casa (saltando por el VPS) y comprueba que `https://deriva.nelsonffkarlsson.com/health` responde **con ese mismo commit**.
4. **deploy:** despliega también en alwaysdata.

---

## Instalar con Docker

La guía completa está en **[deploy/README.md](deploy/README.md)**. Resumen:

| Variante | Para qué | Carpeta |
|---|---|---|
| **A. Todo en uno** | Un único servidor con IP pública. Lo más sencillo. | [`deploy/todo-en-uno/`](deploy/todo-en-uno) |
| **B. Dos servidores** | Un **frontal** barato abierto a internet que **solo reenvía el tráfico**, y un **pesado** (por ejemplo, el ordenador de casa) que ejecuta todo: web, salas, simulación y cuentas. Se conectan por **Tailscale**, así que el pesado no abre ningún puerto. | [`deploy/frontal/`](deploy/frontal) + [`deploy/pesado/`](deploy/pesado) |

```mermaid
flowchart LR
  J[Jugadores] -- HTTPS / WSS --> F
  subgraph Frontal [Frontal · VPS]
    F[Caddy<br/>HTTPS automático] --- TF[Tailscale]
  end
  TF == WireGuard ==> TP
  subgraph Pesado [Pesado · casa]
    TP[Tailscale] --- D[DERIVA<br/>web, salas, simulación, cuentas]
    D --- V[(volumen /datos)]
  end
```

```bash
# A. todo en uno
cd deploy/todo-en-uno && cp .env.example .env   # pon tu DOMINIO
docker compose up -d

# B. dos servidores: primero el pesado (en casa)…
cd deploy/pesado && cp .env.example .env        # TS_AUTHKEY de Tailscale
docker compose up -d
# …y luego el frontal (VPS)
cd deploy/frontal && cp .env.example .env       # DOMINIO + TS_AUTHKEY + PESADO=100.x.y.z
docker compose up -d
```

### Producción: deriva.nelsonffkarlsson.com

Es una variante C de "dos servidores" que no necesita que el VPS esté en Tailscale (ficheros en [`deploy/tunel/`](deploy/tunel)):

```mermaid
flowchart LR
  J[Jugadores] -- HTTPS / WSS --> A
  subgraph VPS [VPS público]
    A[Apache + Let's Encrypt<br/>deriva.conf] --> L[127.0.0.1:3300]
  end
  L <== túnel SSH inverso ==> C
  subgraph Casa [Servidor de casa]
    C[deriva-tunel.service] --- D[Docker: DERIVA<br/>127.0.0.1:3300]
  end
```

- El juego corre en el **servidor de casa** con `docker compose` (imagen de ghcr.io) y solo escucha en `127.0.0.1:3300`.
- `deriva-tunel.service` (systemd) abre un **túnel SSH inverso** hacia el VPS: el puerto 3300 del VPS llega al juego y el 2223 al SSH de casa (para desplegar). La clave del túnel está limitada en el VPS a esos dos puertos (`restrict,permitlisten=…`).
- En el VPS, **Apache** sirve el dominio con certificado de **Let's Encrypt** y reenvía HTTP y WebSocket al túnel. Nada de casa queda abierto a internet.
- GitHub Actions despliega con los secretos `DERIVA_SSH_KEY` y `DERIVA_KNOWN_HOSTS` (huellas de los dos servidores fijadas).
- Si algún día el VPS entra en Tailscale, basta con apuntar Apache a `100.x.y.z:3300` y apagar el túnel.

---

## Desarrollo local

Requisitos: **Node.js 20.11 o superior**.

```bash
git clone https://github.com/NUXX-G/Deriva-Web-Game.git
cd Deriva-Web-Game
npm install
npm run dev          # servidor + Vite con recarga en caliente → http://localhost:3000
```

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor con Vite en modo middleware y recarga en caliente del cliente (el servidor se reinicia a mano) |
| `npm run build` | Compila el cliente en `dist/` |
| `npm start` | Servidor de producción: sirve `dist/` desde memoria con gzip |
| `npm test` | Todas las simulaciones y la prueba de salas |

Para jugar en red local, el servidor muestra al arrancar la dirección `http://TU-IP:3000`. En desarrollo, `__deriva.game.autopilot = true` activa en La Corriente un piloto automático que derrapa solo, útil para probar efectos.

---

## Despliegue en alwaysdata

1. `scripts/deploy.sh` hace `git reset --hard origin/main`, `npm ci --include=dev` y `npm run build`, y toca el archivo `.restart`.
2. El servidor en marcha vigila `.restart`: si hay partidas en curso, avisa a los jugadores y **espera a que terminen** (máximo 20 min) antes de reiniciarse.

Secretos del repositorio: `ALWAYSDATA_HOST`, `ALWAYSDATA_USER` y `ALWAYSDATA_SSH_KEY` (clave ed25519). Variable: `SITE_URL`. El sitio se configura como Node.js con el comando `node server/index.js`; `IP` y `PORT` los pone alwaysdata.

---

## Configuración

| Variable | Por defecto | Descripción |
|---|---|---|
| `PORT` | `3000` | Puerto HTTP |
| `IP` / `HOST` | `0.0.0.0` | Interfaz en la que escuchar (alwaysdata usa IPv6) |
| `BASE_PATH` | `/deriva` | Ruta base opcional; se aceptan peticiones con y sin ella. Vacía = solo la raíz |
| `DATA_DIR` | `./data` | Dónde se guardan las cuentas (en Docker, el volumen `/datos`) |
| `DERIVA_COMMIT` | — | Versión que se muestra en el pie (la pone el build de la imagen) |

---

## Estructura del proyecto

```
deriva/
├─ shared/                      Código común cliente/servidor
│  ├─ games.js                  Registro de juegos: modos, opciones, bots al jugar solo
│  ├─ defs.js · mapgen.js       Imperios: reglas y generador de mapas determinista
│  ├─ formations.js · geom.js   Imperios: formaciones, puentes y murallas
│  ├─ race/  track.js · boat.js Corriente: circuitos y física del velero (con el derrape)
│  ├─ duel/  map.js · move.js · weapons.js     Duelo: mapas, movimiento y armas
│  └─ coop/  defs.js · island.js               Expedición: héroes, criaturas, mejoras e islas
├─ server/
│  ├─ index.js                  HTTP estático con gzip, WebSocket, latido, reinicio tras despliegue
│  ├─ rooms.js · games.js       Salas genéricas y fábrica de partidas
│  ├─ accounts.js               Cuentas, sesiones, ELO y clasificación
│  ├─ roomtest.js · simtest.js  Prueba de salas por WebSocket · simulación de Imperios
│  ├─ game/                     Imperios: Game.js, grid.js (flow fields), bot.js
│  ├─ race/                     RaceGame.js (+ bots) · simrace.js
│  ├─ duel/                     DuelGame.js · DuelBot.js · nav.js (A*) · simduel.js
│  └─ coop/                     CoopGame.js · CoopBot.js · simcoop.js
├─ client/
│  ├─ index.html
│  └─ src/
│     ├─ main.js                Conexión, portal, menús, cuentas, sala y transición a cada juego
│     ├─ styles.css
│     ├─ ui/                    atlas.js (la Carta del Archipiélago) · help.js · gamehelp.js
│     ├─ game/                  Imperios (y escena, audio y modelos compartidos)
│     ├─ race/                  race.js · trackview.js · themes.js · driftfx.js · boatmodel.js · garage.js
│     ├─ duel/                  duel.js · arena.js · models.js · fx.js
│     └─ coop/                  coop.js · models.js
├─ deploy/                      Docker: todo-en-uno, frontal, pesado, Caddyfile y guía
├─ Dockerfile · .dockerignore
├─ scripts/deploy.sh            Despliegue en alwaysdata
└─ .github/workflows/           CI, imagen en ghcr.io y despliegue continuo
```

---

## Licencia

[MIT](LICENSE) © 2026 NUXX-G
