// =====================================================================
//  Registro de juegos en el servidor: tipo de sala → clase de partida
// =====================================================================
import { Game } from './game/Game.js';
import { RaceGame } from './race/RaceGame.js';
import { DuelGame } from './duel/DuelGame.js';

export function createGame(kind, args) {
  switch (kind) {
    case 'race': return new RaceGame(args);
    case 'duel': return new DuelGame(args);
    default: return new Game(args);
  }
}
