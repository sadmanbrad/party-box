import { entryRound } from './entry-round.js';

const MAX_POINTS = 100;
const LOST_PER_LEVEL = 20; // 100, 80, 60, 40, 20, then nothing

export const levelPoints = (hostLevel, guess) =>
  Math.max(0, MAX_POINTS - LOST_PER_LEVEL * Math.abs(hostLevel - guess));

const isLevel = (n) => Number.isInteger(n) && n >= 1 && n <= 10;

export const level = entryRound({
  id: 'level',
  title: 'Get on my level',
  tagline: 'Match the host, 1 to 10',
  howTo: 'For each thing on your list you secretly pick a level, and the hot seat tries to land on the same number.',
  prompts: { title: 'Topic', items: 'Things to rate', spectrum: true },

  // Both sides may change their mind until the host reveals.
  onHotSeat(ctx, entry, msg) {
    if (msg.t === 'guess' && isLevel(msg.level)) entry.guess = msg.level;
  },
  onHostPlay(ctx, entry, msg) {
    if (msg.t === 'hostLevel' && isLevel(msg.level)) entry.hostLevel = msg.level;
    if (msg.t === 'reveal' && entry.guess && entry.hostLevel) {
      entry.points = ctx.award(levelPoints(entry.hostLevel, entry.guess));
    }
  },

  viewCurrent: (entry, { isHost, isHotSeat, finished }) => ({
    hostLocked: !!entry.hostLevel,
    guessLocked: !!entry.guess,
    hostLevel: finished || isHost ? entry.hostLevel ?? null : null,
    guess: finished || isHotSeat ? entry.guess ?? null : null,
  }),
  summary: (entry) =>
    entry.points === null ? {} : { hostLevel: entry.hostLevel, guess: entry.guess },
});
