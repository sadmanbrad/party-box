// The ways a prompt category can be played. The host makes up the categories
// (see library.js); each one points at one of these by id. To add one:
//   1. write src/rules/<name>.js     (the rules, run on the server)
//   2. write public/rules/<name>.js  (what each device shows)
//   3. list it here and in public/rules/index.js
//
// Rules are an object with:
//   id, name, howTo             text for the host's category editor
//   prompts, cleanSet(raw)      what the host prepares for it (entry-round.js does this)
//   answers                     true if a category names its own yes and no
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
import { verdict } from './verdict.js';

export const rules = Object.fromEntries([level, verdict].map((r) => [r.id, r]));
