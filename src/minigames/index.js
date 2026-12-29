// Every minigame the host can pick. To add one:
//   1. write src/minigames/<name>.js   (rules, runs on the server)
//   2. write public/minigames/<name>.js (what each device shows)
//   3. list it here and in public/minigames/index.js
//
// A minigame is an object with:
//   id, title, tagline, howTo   text for the menus
//   prompts, cleanSet(raw)      what the host prepares for it (entry-round.js does this)
//   start({ set })              -> the round's starting data (plain JSON)
//   onPlayer(ctx, player, msg)  a phone sent something
//   onHost(ctx, msg)            the host pressed something
//   view(ctx, viewer)           -> what this viewer may see (keep secrets out!)
//
// ctx is { round, players, award(score) }; award takes a score out of 100, pays
// the hot seat player what that is worth at the current level, and returns it.
// If the game goes through a list the host prepared, one entry at a time, build
// on entry-round.js and most of this is done for you.
import { level } from './level.js';
import { sucks } from './sucks.js';

export const minigames = Object.fromEntries([level, sucks].map((g) => [g.id, g]));
