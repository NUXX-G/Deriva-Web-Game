# DERIVA — progreso del trabajo autónomo

## Intención y restricciones (del usuario)
- Plataforma de 4 juegos en el mundo de DERIVA: Imperios (RTS, hecho), La Corriente (carreras), Expedición (roguelike coop), Duelo (FPS tipo STRAFTAT).
- Todos: 2-20 jugadores + jugar solo con bots. Personalidad y arte basados en el lore: "el arte y la personalidad lo es todo", gráficos Three.js muy por encima de lo actual.
- La Corriente: arcade tipo grandes juegos de carreras de PS2, con un **drift espectacular** (estilo mejores juegos de drift), adaptado a veleros.
- Trabajo autónomo total: commits, push, merges permitidos; no parar a preguntar.
- Sin claves de Tripo/Gemini/ElevenLabs → todo procedural (ya era la filosofía: cero assets binarios).

## Hecho
- [x] Issues #2-#10 de Imperios (commit b98de76) y cerrados.
- [x] Docker: todo-en-uno y frontal+pesado con Tailscale, imagen en ghcr.io (08b9c15).
- [x] Plataforma multi-juego: shared/games.js, server/games.js, salas genéricas, portal/menú/sala por juego.
- [x] La Corriente v0: circuitos procedurales (4), física compartida, servidor con bots, cliente con cámara, estela, partículas, HUD, taller con vista previa 3D.

- [x] La Corriente v1: drift de 3 niveles con mini-turbo, temas por circuito, controles táctiles, anti-trampas (c802edd, 3346446, 8311e3b).
- [x] Arreglo: salas no-RTS fallaban en cada snapshot (clearFx) y no cerraban; prueba de integración server/roomtest.js en CI (702b3c0).

## Expedición v1 (hecho, c32d95d)
- shared/coop: defs.js (3 héroes, 5 criaturas, 4 guardianes + Titán, 15 mejoras, curva de dificultad), island.js (islas por armónicos, 5 biomas, movimiento de héroes).
- server/coop: CoopGame (director, IA de criaturas, guardianes con avisos, caídas/reanimación, mejoras 1 de 3, travesía), CoopBot (reaniman, esquivan avisos y proyectiles, exploran, encienden el Faro sin humanos).
- client/src/coop: coop.js (isométrico, predicción, HUD de grupo, cartas de mejora, números de daño, táctil), models.js, coop.css.
- Equilibrio medido con bots: 4 bots llegaron al Titán (isla 5) en una pasada; normalmente caen en la isla 2-3 (los bots esquivan peor que un humano).

## Portal y personalidad (hecho, 515cd99)
- Carta del Archipiélago (client/src/ui/atlas.js): portulano SVG con lugares por juego, ficha y notas del cartógrafo; versión móvil.
- Sellos y citas por menú; manuales por juego (client/src/ui/gamehelp.js).
- README de plataforma reescrito (faca15b).

## Duelo v1 (hecho)
- shared/duel: map.js (3 arquetipos × 3 temas, plataformas validadas con la física real), move.js (Quake/Source), weapons.js (8 armas).
- server/duel: DuelGame (rondas/equipos/caos, lag-comp, proyectiles, patadas, tormenta), DuelBot + nav.js (A*, anticipación de bordes).
- client/src/duel: duel.js (FPS, predicción, viewmodel, espectador, táctil), arena.js (shader de cajas por tema), models.js, fx.js, duel.css.
- Pruebas: server/duel/simduel.js (CI), roomtest con Duelo. Medido: bhop+air strafe hasta 21 m/s, slide 12,5 m/s; impactos verificados (revólver 42, escopeta 91, rifle 95, patada 25 + empuje ~10 m/s).
- Pendiente de pulir: navegador ocluido en esta máquina limita la QA en tiempo real (rAF ~1 fps): validar sensación con jugador real.

## Diseño original de Duelo (FPS de arena, sensación STRAFTAT)
### Brief
- Promesa: rondas de 20-40 s a toda velocidad en islotes diminutos: corre, desliza, encadena saltos, agarra el arma más cercana y manda a tu rival al abismo.
- Verbo principal: moverse rápido y disparar. Secundarios: recoger/lanzar armas, patada (empuja al vacío), propulsor de éter (dash), plataformas de salto.
- Cada 5-30 s: encontronazo, muerte o baja. Cada 1-5 min: mapa nuevo cada ronda, marcador a N rondas.
- Derrota: mueres → espectas hasta fin de ronda (corta). Reinicio en 3 s.
- Un jugador mejor: bhop + slide-jump + air strafe, saltos con explosión (esporas), patadas al borde, control del mapa.
### Bucle
El jugador **se mueve y dispara** para **ser el último en pie** mientras **el abismo, el TTK bajo y la tormenta de éter** crean riesgo; ganar suma ronda, morir te deja mirando 20 s.
### Mapas (generados por semilla cada ronda)
- Arquetipos: islote central + satélites, mesetas en rejilla, anillo con plataforma central. Tema por facción (Forja hierro y chimeneas, Espesura troncos y setas-trampolín, Alados mármol y columnas).
- Puentes entre islotes cercanos, plataformas de salto para los lejanos, cobertura (cajas, muros, casetas con tejado accesible), armas repartidas, apariciones separadas.
### Movimiento (shared/duel/move.js, igual en cliente, servidor y bots)
- Aceleración tipo Quake/Source: suelo 8,6 m/s, fricción 6,5, aire con air-strafe, salto 7,2, gravedad 22, bhop con salto mantenido/buffer, slide con impulso (+3,5 m/s), slide-jump, propulsor (2 cargas), escalones 0,55 m.
### Red
- Movimiento propio predicho en cliente y validado (presupuesto de distancia). Disparos: el servidor valida cadencia/munición y resuelve impactos con compensación de lag (historial de posiciones). Proyectiles simulados en servidor.

## Diseño del drift (La Corriente v1)
- Promesa: "derrapar un velero sobre un río de éter a 250 km/h y salir disparado".
- Verbo: mantener Derrape (Espacio / X / RB) girando → salto corto (hop) y el velero cruza la popa; el timón ajusta el ángulo (contravolante lo abre menos, hacia dentro más).
- Carga en 3 niveles (chispas cian → naranjas → violeta "éter puro"); al soltar, mini-turbo proporcional (+12/+20/+30 m/s y llamas 0,6/1/1,5 s).
- Puntos de estilo (ángulo × velocidad × tiempo) con combo si encadenas derrapes en < 1,5 s (×1…×5). Se cobran al salir limpio; si tocas el borde o caes, "¡Fallido!" y se pierden.
- Feedback: surcos luminosos persistentes en la cinta, cortina de espuma del color del nivel, escora fuerte, cámara que gira para enseñar el costado, FOV, sonido de silbido que sube de tono y campanas por nivel, HUD con nivel y puntos.
- Resultados: columna "Estilo". Bots derrapan con el mismo sistema.

## Pasada de jugabilidad real y arte (2026-12-01, f74eb60…cedd42c)
El usuario no podía jugar Duelo: la regla `#ui > *` (especificidad de id) ponía pointer-events:auto a las capas de etiquetas (.dtags/.ctags/.rtags) y tapaba el "Haz clic para jugar", el botón de abandonar y las cartas de mejora. Arreglado con `:where(#ui) > *`. Además:
- Al abrir la web sin enlace ya no se mete al jugador a la fuerza en la partida que dejó (hello lleva `resume`; el servidor manda `pending` y el portal ofrece Volver/Abandonarla). Los enlaces #CODIGO vuelven a funcionar (showHub borraba el hash antes de conectar).
- Sistema visual de la web: placas opacas con escuadras de latón, botones grabados, titulares IM Fell SC; contraseña visible (input[type=password] no tenía estilo); columnas con scroll interno; salas arregladas en móvil. Se decidió NO migrar a React/Astro: los problemas eran de CSS y diseño, no de framework.
- Etalonaje global (ShaderPass tras OutputPass, `stage.setGrade()` por juego).
- Expedición: paletas y luz con contraste, suelo pintado en shader, matas con normales hacia arriba.
- La Corriente: cinta como río de éter (sin línea central ni destellos rectangulares que parecían carriles), surcos de derrape suaves, gallardetes, veleros con jarcia y timonel.
- Duelo: cartel de desafío, menos relleno de luz (Alados salía quemado), anillos de salto que se desvanecen de cerca.
Verificación: flujo real en Playwright (portal → menú → solo con bots → empezar → clic → abandonar) a 1440×900 y 390×844, `npm test` completo en verde.

## Pendiente
- Validar la sensación de Duelo y Expedición con jugadores reales (la máquina de pruebas tiene el navegador ocluido: rAF ~1 fps, WebSocket frenado).
- (hecho, 9aa9537) Equilibrio de facciones de Imperios: obrero alado al 80 %, fusilero +40 % a voladores, dirigible antiaéreo, bot que no acumula recursos.

## Defectos conocidos
- (resuelto) Equilibrio de facciones en Imperios.
- (resuelto) avisos de consola toNonIndexed, THREE.Clock y PCFSoftShadowMap.
