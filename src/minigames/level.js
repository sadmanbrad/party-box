import { entryRound } from './entry-round.js';

const MAX_POINTS = 100;
const LOST_PER_LEVEL = 20; // 100, 80, 60, 40, 20, then nothing

export const levelPoints = (hostLevel, guess) =>
  Math.max(0, MAX_POINTS - LOST_PER_LEVEL * Math.abs(hostLevel - guess));

const isLevel = (n) => Number.isInteger(n) && n >= 1 && n <= 10;

// Each prompt asks for `topic`, and the host rates it from low (1) to high (10).
const prompts = [
  { topic: 'Something the host might do this year', low: 'Least likely', high: 'Most likely' },
  { topic: 'A pizza topping', low: 'Disgusting', high: 'Delicious' },
  { topic: 'A way to spend a Sunday', low: 'Boring', high: 'Thrilling' },
  { topic: 'A thing to say on a first date', low: 'Run away', high: 'Marry me' },
  { topic: 'An animal to fight barehanded', low: 'Easy win', high: 'Certain death' },
  { topic: 'A thing people do on public transport', low: 'Fine', high: 'Unforgivable' },
  { topic: 'A smell', low: 'Awful', high: 'Heavenly' },
  { topic: 'A thing to bring to a desert island', low: 'Useless', high: 'Lifesaver' },
  { topic: 'A hobby', low: 'Red flag', high: 'Green flag' },
  { topic: 'A purchase under 50 bucks', low: 'Waste of money', high: 'Life-changing' },
  { topic: 'A minor inconvenience', low: 'Barely noticed', high: 'Day ruined' },
  { topic: 'A celebrity to be stuck in a lift with', low: 'Nightmare', high: 'Dream' },
  { topic: 'A thing to put in a sandwich', low: 'Crime', high: 'Masterpiece' },
  { topic: 'A superpower', low: 'Pointless', high: 'Overpowered' },
  { topic: 'A song to play at a funeral', low: 'Wildly wrong', high: 'Perfect' },
];

export const level = entryRound({
  id: 'level',
  title: 'Get on my level',
  tagline: 'Match the host, 1 to 10',
  howTo: 'Everyone writes something that fits the topic. For each one you secretly pick a level, and the hot seat tries to land on the same number.',
  prompts,
  maxLength: 40,
  hotSeatSubmits: true,

  // Both sides may change their mind until the host reveals.
  onHotSeat(ctx, entry, msg) {
    if (msg.t === 'guess' && isLevel(msg.level)) entry.guess = msg.level;
  },
  onHostPlay(ctx, entry, msg) {
    if (msg.t === 'hostLevel' && isLevel(msg.level)) entry.hostLevel = msg.level;
    if (msg.t === 'reveal' && entry.guess && entry.hostLevel) {
      entry.points = levelPoints(entry.hostLevel, entry.guess);
      ctx.award(entry.points);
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
