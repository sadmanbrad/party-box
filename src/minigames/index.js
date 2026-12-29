// Every minigame the host can pick. To add one:
//   1. write src/minigames/<name>.js   (rules, runs on the server)
//   2. write public/minigames/<name>.js (what each device shows)
//   3. list it here and in public/minigames/index.js
//
// A minigame is an object with:
//   id, title, tagline, howTo   text for the host's menu
//   prompts                     suggestions for the host, or null if it has no prompt
//   start(options)              -> the round's starting data (plain JSON)
//   onPlayer(ctx, player, msg)  a phone sent something
//   onHost(ctx, msg)            the host pressed something
//   view(ctx, viewer)           -> what this viewer may see (keep secrets out!)
//
// ctx is { round, players, award(points) }; award pays the hot seat player.
// If everyone submits something and you then go through the entries one at a
// time, build on entry-round.js and most of this is done for you.
import { level } from './level.js';
import { sucks } from './sucks.js';

export const minigames = Object.fromEntries([level, sucks].map((g) => [g.id, g]));
