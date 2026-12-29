// Shared shape for minigames that go through a prompt set the host prepared,
// one entry at a time.
//
// round.stage:  play (one entry at a time) -> done
//
// A game supplies, on top of its menu text:
//   prompts                        how the host's editor describes a set, see level.js
//   onHotSeat(ctx, entry, msg)     the hot seat player acts on the current entry
//   onHostPlay(ctx, entry, msg)    the host acts on the current entry
//   viewCurrent(entry, viewer)     extra fields to show; viewer.isHost / viewer.isHotSeat
//   summary(entry)                 what to keep for the end-of-round list
//
// An entry is finished once entry.points is a number.
import { GameError, cleanText, newId } from '../util.js';

const MAX_ITEMS = 30;
const MAX_ITEM = 60;

export function entryRound(game) {
  /** Tidy a prompt set from the host's editor, or say what is wrong with it. */
  function cleanSet(raw) {
    const set = { title: required(raw?.title, 60, game.prompts.title) };
    if (game.prompts.spectrum) {
      set.low = required(raw.low, 40, '1 means');
      set.high = required(raw.high, 40, '10 means');
    }
    const items = Array.isArray(raw.items) ? raw.items : [];
    set.items = items.filter((i) => cleanText(i, 1)).map((i) => required(i, MAX_ITEM, game.prompts.items));
    if (!set.items.length) throw new GameError(`Fill in "${game.prompts.items}", one per line.`);
    if (set.items.length > MAX_ITEMS) throw new GameError(`That's ${set.items.length} lines. A set can have ${MAX_ITEMS}.`);
    return set;
  }

  return {
    ...game,
    cleanSet,

    start(options) {
      const { title, low, high, items } = cleanSet(options.set);
      return {
        stage: 'play',
        prompt: game.prompts.spectrum ? { topic: title, low, high } : null,
        entries: items.map((text) => ({ id: newId(), text, points: null })),
        index: 0,
      };
    },

    onPlayer(ctx, player, msg) {
      const entry = currentEntry(ctx.round, msg);
      if (entry && player.id === ctx.round.hotSeat && entry.points === null) game.onHotSeat(ctx, entry, msg);
    },

    onHost(ctx, msg) {
      const { round } = ctx;
      if (msg.t === 'removeEntry') { // only what hasn't been on the big screen yet
        const i = round.entries.findIndex((e) => e.id === msg.entryId);
        if (i > round.index) round.entries.splice(i, 1);
        return;
      }

      // Everything below names the entry it is about, so that a double tap or
      // a laggy second tap can never hit the entry after it.
      const entry = currentEntry(round, msg);
      if (!entry) return;
      if (msg.t === 'next') {
        if (round.index + 1 < round.entries.length) round.index++;
        else round.stage = 'done';
      } else if (entry.points === null) {
        game.onHostPlay(ctx, entry, msg);
      }
    },

    view({ round }, viewer) {
      const isHost = viewer.role === 'host';
      const isHotSeat = viewer.role === 'player' && viewer.id === round.hotSeat;
      const view = { stage: round.stage, prompt: round.prompt, total: round.entries.length };
      if (round.stage === 'play') {
        const entry = round.entries[round.index];
        const finished = entry.points !== null;
        view.index = round.index;
        view.current = {
          id: entry.id,
          text: entry.text,
          points: entry.points,
          ...game.viewCurrent(entry, { isHost, isHotSeat, finished }),
        };
        // What's coming is a surprise for everyone but the host.
        if (isHost) view.queue = round.entries.slice(round.index + 1).map(({ id, text }) => ({ id, text }));
      }
      if (round.stage === 'done') {
        view.results = round.entries.map((e) => ({ id: e.id, text: e.text, points: e.points, ...game.summary(e) }));
      }
      return view;
    },
  };
}

function currentEntry(round, msg) {
  if (round.stage !== 'play') return null;
  const entry = round.entries[round.index];
  return entry.id === msg.entryId ? entry : null;
}

/** Too-long text is refused rather than cut, so the host never finds half a joke on the TV. */
function required(value, max, label) {
  const text = cleanText(value, 1000);
  if (!text) throw new GameError(`Fill in "${label}".`);
  const { length } = [...text];
  if (length > max) throw new GameError(`"${cleanText(text, 25)}…" is ${length} characters long. The limit is ${max}.`);
  return text;
}
