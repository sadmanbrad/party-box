// What each device shows for each way to play; the rules themselves are in /src/rules.
//
// Rules export Player, Host and Screen components. They all receive
//   state  this viewer's state     round  shortcut for state.round
//   hot    the hot seat player     me     this phone's player (Player only)
//   send   send({ t, ... }) reaches the rules' onPlayer / onHost on the server
import * as level from './level.js';
import * as verdict from './verdict.js';

const rules = { level, verdict };
export const viewsFor = (round) => rules[round.category.rules];
