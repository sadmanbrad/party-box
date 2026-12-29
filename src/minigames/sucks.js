import { entryRound } from './entry-round.js';

const POINTS_FOR_A_SALE = 100;

export const sucks = entryRound({
  id: 'sucks',
  title: 'This sucks, prove me wrong',
  tagline: 'Sell the unsellable',
  howTo: 'The hot seat has to talk you into buying each terrible object on your list. You decide: buy or pass.',
  prompts: { title: 'Name (only you see it)', items: 'Terrible objects', spectrum: false },

  onHotSeat() {}, // the pitch happens out loud
  onHostPlay(ctx, entry, msg) {
    if (msg.t !== 'verdict' || typeof msg.buy !== 'boolean') return;
    entry.bought = msg.buy;
    entry.points = ctx.award(msg.buy ? POINTS_FOR_A_SALE : 0);
  },

  viewCurrent: (entry) => ({ bought: entry.bought ?? null }),
  summary: (entry) => ({ bought: entry.bought ?? null }),
});
