// What each device shows for each minigame; the rules are in /src/minigames.
//
// A minigame exports Player, Host and Screen components. They all receive
//   state  this viewer's state     round  shortcut for state.round
//   hot    the hot seat player     me     this phone's player (Player only)
//   send   send({ t, ... }) reaches the game's onPlayer / onHost on the server
import * as level from './level.js';
import * as sucks from './sucks.js';

export const minigames = { level, sucks };
