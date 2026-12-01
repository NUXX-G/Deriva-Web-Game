// =====================================================================
//  Registro de juegos en el servidor: tipo de sala → clase de partida
// =====================================================================
import { Game } from './game/Game.js';
import { RaceGame } from './race/RaceGame.js';
import { DuelGame } from './duel/DuelGame.js';
import { CoopGame } from './coop/CoopGame.js';

export function createGame(kind, args) {
  switch (kind) {
    case 'race': return new RaceGame(args);
    case 'duel': return new DuelGame(args);
    case 'coop': return new CoopGame(args);
    default: return new Game(args);
  }
}
