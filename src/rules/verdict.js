import { entryRound } from './entry-round.js';

const POINTS_FOR_YES = 100;

export const verdict = entryRound({
  id: 'verdict',
  name: 'Convince the host',
  howTo: 'The hot seat performs each prompt out loud, and you say yes or no.',
  prompts: { title: 'Name (optional, only you see it)', items: 'Prompts', spectrum: false },
  answers: true,

  onHotSeat() {}, // the performance happens out loud
  onHostPlay(ctx, entry, msg) {
    if (msg.t !== 'verdict' || typeof msg.yes !== 'boolean') return;
    entry.yes = msg.yes;
    entry.points = ctx.award(msg.yes ? POINTS_FOR_YES : 0);
  },

  viewCurrent: (entry) => ({ yes: entry.yes ?? null }),
  summary: (entry) => ({ yes: entry.yes ?? null }),
});
