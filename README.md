# DERIVA

**Estrategia en tiempo real multijugador para navegador, de 2 a 20 jugadores, sobre un archipiélago de islas flotantes que se mueven.**

[![CI y despliegue](https://github.com/NUXX-G/Deriva-Web-Game/actions/workflows/deploy.yml/badge.svg)](https://github.com/NUXX-G/Deriva-Web-Game/actions/workflows/deploy.yml)
![Node](https://img.shields.io/badge/node-%E2%89%A520.11-3c873a)
![Three.js](https://img.shields.io/badge/three.js-r187-black)
![Licencia](https://img.shields.io/badge/licencia-MIT-blue)

**Jugar:** https://nelsonfardilha2dam.alwaysdata.net

---

## Índice

1. [El juego](#el-juego)
2. [Arquitectura](#arquitectura)
3. [Tecnología](#tecnología)
4. [Servidor y simulación](#servidor-y-simulación)
5. [Red y protocolo](#red-y-protocolo)
6. [Cliente y render](#cliente-y-render)
7. [Cuentas y clasificación](#cuentas-y-clasificación)
8. [Rendimiento](#rendimiento)
9. [Estructura del proyecto](#estructura-del-proyecto)
10. [Desarrollo local](#desarrollo-local)
11. [Despliegue continuo](#despliegue-continuo)
12. [Configuración](#configuración)
13. [Licencia](#licencia)

---

## El juego

Cada jugador dirige una de tres facciones asimétricas (**La Forja**, **La Espesura** y **Los Alados**) en un mapa procedural de islas flotantes. Recolecta Éter y Mineral, construye una base, investiga tecnología a lo largo de tres Eras y forma un ejército para dominar el cielo.

Lo que lo distingue:

- **La Deriva.** Un anillo de islas errantes gira periódicamente alrededor de la isla central. Mientras están ancladas, unas rampas las conectan con las islas vecinas; cuando derivan, las rampas desaparecen y todo lo que esté encima viaja con ellas. El mapa cambia durante la partida.
- **Puentes, murallas, puertas y caminos.** El terreno se modifica: los puentes unen islas (y se pueden destruir con tropas encima), las murallas cierran pasos, las **puertas levadizas** dejan pasar a tus tropas (automáticas, abiertas o cerradas) y los **caminos** aceleran un 35% a las unidades terrestres, que los prefieren al trazar rutas.
- **Demolición** de edificios y puentes propios, recuperando parte del coste.
- **Escuadrones y formaciones.** Escuadrones con nombre (Ctrl+1…9, panel F3), organización automática por funciones, seis formaciones (bloque, línea, cuña, columna, círculo, dispersa) que marchan unidas al paso del más lento, **editor de formaciones** en un plano de 15×15 y formación **dibujada a mano** arrastrando con el botón derecho.
- **Counters estilo RTS clásico.** Cuatro tipos de ataque (normal, perforante, asedio, mágico) contra cinco tipos de armadura (ligera, pesada, aérea, estructura, héroe), con una matriz de multiplicadores explícita.
- **Capitanes y habilidades.** Un héroe por jugador que sube de nivel, más 16 unidades con habilidades activas.
- **Diplomacia libre** en todos contra todos: pactos, ruptura de pactos, envío de recursos y señales en el mapa.
- **Guardianes neutrales**, **Lluvia de Éter** (evento de recursos disputados) y **Faros**, la gran fuente de recursos del mapa: Éter y Mineral pasivos (el Gran Faro central, el doble) y cristales ricos que condensan cada 50 s.
- **Cuatro modos de duración** (20, 30 y 60 minutos, y sin límite). Gana el **último en pie**; si se acaba el tiempo, la Gloria. La victoria por Faros es una opción de sala, desactivada por defecto.
- **Bots** en cuatro dificultades (fácil, normal, difícil y experto). Los dos últimos eligen estrategia (presión temprana, economía con expansión o tecnología), reúnen el ejército antes de atacar, evalúan la pelea y se retiran a tiempo, refuerzan el frente, atacan en dos frentes, acosan obreros y pelean por los Faros.

El manual completo está dentro del juego (`F1`), junto con una guía de primeros pasos que se completa sola.

---

## Arquitectura

```mermaid
flowchart LR
  subgraph Navegador
    UI[HUD / menús<br/>DOM + CSS]
    R[Render Three.js<br/>instancing, shaders]
    W[World<br/>estado interpolado]
    I[Input<br/>órdenes]
  end
  subgraph Servidor Node.js
    H[HTTP estático<br/>gzip en memoria]
    WS[WebSocket<br/>latido + rate limit]
    RM[Salas / lobby]
    G[Game<br/>simulación 20 Hz]
    B[Bots]
    A[(Cuentas<br/>data/accounts.json)]
  end
  S[shared/<br/>reglas + mapgen determinista]

  I -- órdenes JSON --> WS --> RM --> G
  B -- órdenes --> G
  G -- snapshots delta 10 Hz<br/>filtrados por niebla --> WS --> W --> R
  W --> UI
  RM <--> A
  S -. importado por .- G
  S -. importado por .- W
```

El modelo es **cliente ligero con servidor autoritativo**:

- **El servidor** ejecuta toda la simulación: movimiento, combate, economía, visión y victoria. El cliente nunca decide resultados; solo envía órdenes (`move`, `attack`, `build`…), que el servidor valida.
- **El cliente** recibe snapshots, interpola posiciones y lo dibuja todo. La niebla de guerra se aplica en el servidor: **solo se envían las entidades enemigas que tu equipo ve**, así que no se pueden hacer trampas leyendo el tráfico.
- **El código compartido** (`shared/`) contiene las reglas (unidades, edificios, habilidades, counters) y el **generador de mapas determinista**. El servidor solo envía la semilla y ambos lados generan exactamente el mismo mapa, sin transferir los datos del terreno.

---

## Tecnología

| Capa | Tecnología | Por qué |
|---|---|---|
| Render | **Three.js r187** (WebGL2) | Instancing, shaders personalizables y postprocesado (bloom) sin motor pesado |
| Build | **Vite 8** | Empaquetado ES modules, recarga en caliente en desarrollo |
| Servidor | **Node.js ≥ 20** (ESM) | Mismo lenguaje que el cliente, comparte `shared/` directamente |
| Tiempo real | **ws** + `permessage-deflate` | WebSocket mínimo y rápido, compresión de snapshots |
| Persistencia | JSON con escritura atómica | Sin base de datos externa; suficiente para cuentas y ELO |
| Contraseñas | `crypto.scrypt` con sal por usuario | KDF resistente a fuerza bruta, incluida en Node |
| Audio | WebAudio sintetizado | Sin archivos de sonido: cero peso extra |
| CI/CD | **GitHub Actions** + SSH | Compilación, simulación de humo y despliegue automático |
| Hosting | **alwaysdata** (sitio Node.js) | IPv6 + `PORT`/`IP` por variables de entorno, HTTPS y WebSocket |

Todos los modelos 3D, texturas, iconos y sonidos se generan por código. El repositorio no contiene ningún asset binario.

---

## Servidor y simulación

### Bucle

`server/game/Game.js` avanza la simulación a **20 ticks/s** (`DT = 50 ms`) con un acumulador de tiempo fijo, que recupera hasta 4 ticks si el proceso se retrasa. Cada tick, en orden:

1. Deriva de islas errantes (interpolación angular, transporte de pasajeros, rampas).
2. Reconstrucción de la rejilla de navegación si algo cambió.
3. Hash espacial (celdas de 4×4) para consultas de proximidad en O(vecinos).
4. Efectos diferidos de habilidades y eventos (Lluvia de Éter).
5. IA de cada unidad: órdenes `move`, `attack`, `gather`, `build`, `cast` y `patrol`, posturas y adquisición automática de objetivos.
6. Separación entre unidades (empuje suave) y caídas al abismo.
7. Edificios: construcción, producción, investigación y torres.
8. Faros, visión por equipo (cada 4 ticks), población, eliminación y victoria.
9. Bots (escalonados para repartir la carga entre ticks).

### Navegación: flow fields

`server/game/grid.js` mantiene una rejilla de casillas (`terr`, `occ`, `walk`) y calcula **campos de flujo con Dijkstra octil** (heap binario, sin cortar esquinas). Las unidades que van al mismo destino comparten un campo. Detalles:

- **Coste por casilla**: más caro junto a obstáculos y bordes (transformada de distancia de Chebyshev hasta 3 casillas), de modo que las rutas van por el centro de los pasillos, y más barato sobre los caminos.
- **Suavizado por línea de visión**: cada unidad baja por el gradiente hasta 7 casillas y se dirige a la más lejana que ve en línea recta, en vez de ir en zigzag de casilla en casilla.
- **Atascos**: el progreso se mide por la distancia de la ruta (no en línea recta), las unidades bloqueadas esquivan girando a un lado, y un campo desfasado nunca decide "no hay camino".
- **Destino alcanzable**: si el clic cae en el abismo o en un islote sin conexión, se elige la casilla alcanzable más cercana.

Optimizaciones:

- **Caché por clave de destino** con desalojo LRU (máx. 80 campos).
- **Versión menor y mayor** de la rejilla: un edificio nuevo no invalida las rutas al instante (se reutilizan hasta 1,5 s), pero un cambio de geografía (puentes, rampas, islas en movimiento) sí.
- **Presupuesto de tiempo por tick** (6 ms).
- **Atajo de línea recta**: si el objetivo está cerca y la línea está despejada, no se calcula ningún campo.

### Combate

El daño sigue `daño = base × (1 + 0,12 · nivelArmas) × COUNTER[tipoAtaque][tipoArmadura] × modificadores − armadura`, con un mínimo de 1. Los modificadores temporales (*buffs*) se recalculan por tick a partir de una lista con caducidad: velocidad, cadencia, daño, armadura, alcance, daño recibido, inmovilidad y regeneración. El aturdimiento es un temporizador aparte.

### Diplomacia

Los equipos son dinámicos. Un pacto fusiona el equipo del que acepta en el del que propone; romperlo asigna un equipo nuevo con su propio mapa de visión. Al cambiar de equipo se actualiza el `team` de todas las entidades del jugador, se reasignan los Faros y se avisa a los clientes con un delta `tm` en el siguiente snapshot. Hay límites para evitar abusos: tamaño máximo de alianza, siempre debe quedar alguien fuera y 60 s de enfriamiento.

### Bots

`server/game/bot.js` toma decisiones cada 0,5–1,5 s según la dificultad: saturar la economía con reparto 60/40 de Éter y Mineral, viviendas por anticipado, orden de edificios, Era, investigación, puentes en puntos sugeridos por el generador de mapas, **producción por counters** (puntúa cada unidad disponible contra la composición enemiga vista), oleadas con retirada, limpieza de campamentos neutrales, uso de habilidades en combate y respuesta a propuestas de pacto.

---

## Red y protocolo

- Transporte: **WebSocket** en `/ws` (o `<base>/ws`), mensajes JSON con `permessage-deflate`.
- **Latido** cada 25 s (ping/pong) para atravesar proxies y detectar clientes caídos.
- **Rate limit** por conexión (cubo de 60 mensajes que se rellena a 40/s) y `maxPayload` de 64 KB.
- **Reconexión**: cada navegador guarda un token de sesión y, si se cae, vuelve a su hueco de la partida en curso.

### Snapshots delta

Cada 2 ticks (10 Hz) el servidor serializa **una sola vez** cada entidad a un array compacto (`['u', id, tipo, dueño, x, z, hp, …]`). Después, para cada jugador:

1. Filtra por visibilidad de su equipo.
2. Compara la cadena serializada con la última que se le envió y solo manda **las que cambiaron**.
3. Manda las bajas (`gone`) indicando si la entidad se destruyó o solo salió de la vista. El cliente conserva los edificios enemigos que ya no ve como "fantasmas".
4. Añade los eventos del jugador (avisos, señales, propuestas de pacto), los efectos visibles (disparos, muertes, habilidades) y el estado global (Deriva, Gloria, Faros).

Tamaño típico: **1–3 KB por snapshot y jugador** antes de comprimir.

### Mensajes principales

| Cliente → servidor | Uso |
|---|---|
| `hello` | Identificación (token de sesión y, opcionalmente, de cuenta) |
| `register` / `login` / `logout` | Cuentas |
| `createRoom` / `joinRoom` / `roomCfg` / `slot` / `addBot` / `start` | Lobby |
| `cmd` | Orden de juego: `move`, `attack`, `gather`, `build`, `walls`, `bridge`, `train`, `research`, `ability`, `stance`, `patrol`, `trade`, `ally`, `unally`, `gift`, `ping`… |

| Servidor → cliente | Uso |
|---|---|
| `welcome` / `account` | Sesión y datos de la cuenta |
| `room` / `rooms` / `leaderboard` | Lobby y clasificación |
| `start` | Semilla del mapa, jugadores y opciones |
| `s` | Snapshot delta |
| `end` | Resultado y estadísticas |

---

## Cliente y render

- **Terreno procedural** (`client/src/game/terrain.js`): superficie con colores por vértice suavizados, bordes con ruido, paredes y una cara inferior rocosa cuya profundidad depende de la distancia al borde. La malla se **trocea en bloques de 48×48** para que Three.js descarte por frustum lo que no se ve.
- **Unidades y edificios instanciados** (`view.js`): un `InstancedMesh` por modelo. El color de equipo va **por instancia** mediante un atributo `teamMask` inyectado en el shader estándar (`onBeforeCompile`), de modo que todo un ejército se dibuja en una sola llamada sin duplicar materiales.
- **Niebla de guerra en shader**: una `DataTexture` de una casilla por píxel (visible / explorado / inexplorado) que se muestrea en el fragment shader de terreno, edificios y decoración, con transición suave.
- **Decoración** (árboles, rocas, hierba) instanciada y troceada por bloques; la hierba se oculta al alejar la cámara.
- **Efectos**: partículas con un único `Points` y blending aditivo, proyectiles instanciados con trayectoria parabólica, rayos con `Line` y anillos expansivos reutilizados.
- **Iconos del HUD**: renders de los propios modelos 3D generados al iniciar la partida en un renderer aparte.
- **Postprocesado** opcional: UnrealBloom a media resolución, con tone mapping ACES. Hay tres niveles de calidad, que activan o desactivan sombras, bloom y densidad de decoración.
- **Interpolación**: posiciones y orientación con un retardo de ~110 ms, más interpolación propia de las islas errantes.

---

## Cuentas y clasificación

`server/accounts.js` implementa cuentas mínimas, sin correo ni datos personales:

- **Registro / login** con nombre (3–16 caracteres) y contraseña. Se guarda `scrypt(contraseña, sal)` con una sal aleatoria por usuario.
- **Sesiones**: tokens aleatorios de 192 bits, hasta 5 por cuenta.
- **Persistencia** en `data/accounts.json` (excluido de git) con escritura atómica (`tmp` + `rename`), guardado periódico y al salir.
- **ELO por equipos**: se compara la media del equipo con la media de los rivales. K = 28 contra humanos y 12 en partidas solo contra bots. Invitados y bots cuentan como 1000.
- **Estadísticas** (partidas, victorias, bajas), **historial** de las últimas 20 partidas y **clasificación** de las 25 mejores cuentas.
- Los nombres registrados están protegidos: un invitado no puede usar uno (se le añade `*`).

---

## Rendimiento

Medido con `npm run sim` (bots contra bots, sin red), en un portátil de desarrollo:

| Jugadores | Mapa | Unidades | Tick medio | Snapshot por jugador |
|---|---|---|---|---|
| 4 | 172² | ~170 | 0,7 ms | ~1,4 KB |
| 8 | 248² | ~200 | 2–3 ms | ~2–3 KB |
| 20 | 336² | ~700 | 6–8 ms | ~2–3 KB |

El presupuesto por tick es de 50 ms. Con muchos jugadores el límite de población por jugador baja automáticamente (2600 / jugadores, mínimo 80) para acotar el coste total.

---

## Estructura del proyecto

```
deriva/
├─ shared/                 Código común cliente/servidor
│  ├─ defs.js              Reglas: modos, facciones, unidades, edificios, habilidades, counters
│  ├─ mapgen.js            Generador de mapas determinista (semilla → mapa)
│  ├─ formations.js        Formaciones: predefinidas, plantillas del jugador y trazo a mano
│  └─ geom.js              Puentes, murallas y utilidades geométricas
├─ server/
│  ├─ index.js             HTTP estático con gzip, WebSocket, latido, reinicio tras despliegue
│  ├─ rooms.js             Salas, lobby, opciones, bucle de partida y snapshots
│  ├─ accounts.js          Cuentas, sesiones, ELO y clasificación
│  ├─ simtest.js           Simulación sin interfaz para pruebas y rendimiento
│  └─ game/
│     ├─ Game.js           Simulación autoritativa
│     ├─ grid.js           Rejilla de navegación y flow fields
│     └─ bot.js            IA de los bots
├─ client/
│  ├─ index.html
│  └─ src/
│     ├─ main.js           Conexión, menú, cuentas, sala y transición a la partida
│     ├─ styles.css
│     ├─ ui/help.js        Manual del juego y lore
│     └─ game/
│        ├─ game.js        Orquestación de la partida en el cliente
│        ├─ world.js       Estado a partir de snapshots e interpolación
│        ├─ scene.js       Renderer, cielo, mar de nubes, luces y bloom
│        ├─ terrain.js     Islas, puentes, rampas, la Corriente y decoración
│        ├─ models.js      Modelos low-poly procedurales y materiales con color de equipo
│        ├─ view.js        Render instanciado de entidades, barras de vida y auras
│        ├─ fx.js          Partículas, proyectiles y efectos
│        ├─ fog.js         Niebla de guerra y minimapa
│        ├─ input.js       Cámara RTS, selección, órdenes y modos de colocación
│        ├─ hud.js         Interfaz de partida
│        ├─ army.js        Escuadrones, panel de Ejército y editor de formaciones
│        ├─ guide.js       Guía de primeros pasos
│        └─ audio.js       Sonido sintetizado
├─ scripts/deploy.sh       Despliegue en el servidor
└─ .github/workflows/      CI y despliegue continuo
```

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
| `npm run dev` | Servidor con Vite en modo middleware y recarga en caliente |
| `npm run build` | Compila el cliente en `dist/` |
| `npm start` | Servidor de producción (sirve `dist/` desde memoria con gzip) |
| `npm run sim -- 8 15 epica` | Simulación sin interfaz: 8 bots, 15 minutos, modo Épica |

Para jugar en una red local, el servidor muestra al arrancar la dirección `http://TU-IP:3000`.

---

## Despliegue continuo

Cada *push* a `main` ejecuta `.github/workflows/deploy.yml`:

1. **test**: `npm ci`, compilación, una simulación de humo de 4 bots y una comprobación de que el servidor arranca y responde en `/health`.
2. **deploy** (solo `main`): conecta por SSH con alwaysdata y ejecuta `scripts/deploy.sh`, que hace `git reset --hard origin/main`, `npm ci` y `npm run build`, y toca el archivo `.restart`.
3. El servidor en ejecución vigila `.restart`. Si hay partidas en curso, avisa a los jugadores y **espera a que terminen** (máx. 20 min). Luego sale y alwaysdata lo relanza con la versión nueva en la siguiente petición.
4. El workflow comprueba que `SITE_URL/health` responde.

Secretos y variables que necesita el repositorio:

| Nombre | Tipo | Valor |
|---|---|---|
| `ALWAYSDATA_HOST` | secret | `ssh-<cuenta>.alwaysdata.net` |
| `ALWAYSDATA_USER` | secret | usuario SSH |
| `ALWAYSDATA_SSH_KEY` | secret | clave privada ed25519 autorizada en `~/.ssh/authorized_keys` del servidor |
| `SITE_URL` | variable | URL pública del juego |

### Configurar el sitio en alwaysdata

- **Tipo:** Node.js
- **Comando:** `node server/index.js`
- **Directorio de trabajo:** el clon del repositorio (p. ej. `~/deriva/`)
- **Variables de entorno:** ninguna obligatoria (alwaysdata define `IP` y `PORT`).

---

## Configuración

| Variable | Por defecto | Descripción |
|---|---|---|
| `PORT` | `3000` | Puerto HTTP |
| `IP` / `HOST` | `0.0.0.0` | Interfaz en la que escuchar (alwaysdata usa IPv6) |
| `BASE_PATH` | `/deriva` | Ruta base opcional; se aceptan peticiones con y sin ella. Vacía = solo raíz |

---

## Licencia

[MIT](LICENSE) © 2026 NUXX-G
