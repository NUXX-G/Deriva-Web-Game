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

## Pendiente
- Expedición (roguelike coop) con bots.
- Duelo (FPS arena tipo STRAFTAT) con bots.
- Personalidad del portal y menús (atlas del archipiélago), lore ampliado.
- README final.

## Defectos conocidos
- Equilibrio de facciones en Imperios: la Forja pierde en duelos de bots en Escaramuza.
- Aviso de consola "toNonIndexed already non-indexed" en La Corriente (cosmético).
