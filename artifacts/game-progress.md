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

## En curso
- La Corriente v1: drift de verdad (sistema de derrape con niveles de carga, mini-turbo al soltar, cámara y VFX), atajos, pulido visual y de personalidad, QA en navegador.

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
