import { entryRound } from './entry-round.js';

const POINTS_FOR_A_SALE = 100;

export const sucks = entryRound({
  id: 'sucks',
  title: 'This sucks, prove me wrong',
  tagline: 'Sell the unsellable',
  howTo: 'Everyone writes a terrible household object. The hot seat has to talk you into buying each one. You decide: buy or pass.',
  prompts: null,
  maxLength: 60,
  hotSeatSubmits: true,

  onHotSeat() {}, // the pitch happens out loud
  onHostPlay(ctx, entry, msg) {
    if (msg.t !== 'verdict' || typeof msg.buy !== 'boolean') return;
    entry.points = msg.buy ? POINTS_FOR_A_SALE : 0;
    entry.bought = msg.buy;
    ctx.award(entry.points);
  },

  viewCurrent: (entry) => ({ bought: entry.bought ?? null }),
  summary: (entry) => ({ bought: entry.bought ?? null }),
});
