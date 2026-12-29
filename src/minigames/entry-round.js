// Shared shape for minigames where everybody submits a short text and the show
// then goes through the entries one by one.
//
// round.stage:  submit -> play (one entry at a time) -> done
//
// A game supplies, on top of its menu text:
//   maxLength                      longest entry allowed
//   hotSeatSubmits                 does the hot seat player write one too?
//   onHotSeat(ctx, entry, msg)     the hot seat player acts on the current entry
//   onHostPlay(ctx, entry, msg)    the host acts on the current entry
//   viewCurrent(entry, viewer)     extra fields to show; viewer.isHost / viewer.isHotSeat
//   summary(entry)                 what to keep for the end-of-round list
//
// An entry is finished once entry.points is a number.
import { GameError, cleanText, newId, shuffle } from '../util.js';

export function entryRound(game) {
  return {
    ...game,

    start(options) {
      const prompt = game.prompts ? cleanPrompt(options.prompt) : null;
      return { stage: 'submit', prompt, entries: [], index: 0 };
    },

    onPlayer(ctx, player, msg) {
      const { round } = ctx;
      const isHotSeat = player.id === round.hotSeat;

      if (msg.t === 'submit') {
        if (round.stage !== 'submit') throw new GameError("Too late, time's up!");
        if (isHotSeat && !game.hotSeatSubmits) return;
        const text = cleanText(msg.text, game.maxLength);
        if (!text) throw new GameError('Write something first.');
        const existing = round.entries.find((e) => e.by === player.id);
        if (existing) existing.text = text;
        else round.entries.push({ id: newId(), by: player.id, byName: player.name, text, points: null });
        return;
      }

      const entry = currentEntry(round, msg);
      if (entry && isHotSeat && entry.points === null) game.onHotSeat(ctx, entry, msg);
    },

    onHost(ctx, msg) {
      const { round } = ctx;
      if (msg.t === 'removeEntry') {
        // Moderation. Entries already on the big screen are skipped instead.
        const i = round.entries.findIndex((e) => e.id === msg.entryId);
        if (i >= 0 && (round.stage === 'submit' || i > round.index)) round.entries.splice(i, 1);
        return;
      }
      if (msg.t === 'startPlay') {
        if (round.stage !== 'submit') return;
        if (!round.entries.length) throw new GameError('Nobody has sent anything in yet.');
        shuffle(round.entries);
        round.stage = 'play';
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

    view({ round, players }, viewer) {
      const isHost = viewer.role === 'host';
      const isHotSeat = viewer.role === 'player' && viewer.id === round.hotSeat;
      const view = {
        stage: round.stage,
        prompt: round.prompt,
        maxLength: game.maxLength,
        submitters: players.filter((p) => game.hotSeatSubmits || p.id !== round.hotSeat).map((p) => p.id),
        submitted: round.entries.map((e) => e.by),
        yourEntry: round.entries.find((e) => e.by === viewer.id)?.text ?? null,
        total: round.entries.length,
      };
      // Only during submissions is the order harmless; afterwards it would give
      // away who wrote the entry on screen.
      if (round.stage !== 'submit') view.submitted = [...view.submitted].sort();
      if (isHost) {
        const queue = round.stage === 'submit' ? round.entries : round.entries.slice(round.index + 1);
        view.queue = round.stage === 'done' ? [] : queue.map(({ id, text, byName }) => ({ id, text, byName }));
      }
      if (round.stage === 'play') {
        const entry = round.entries[round.index];
        const finished = entry.points !== null;
        view.index = round.index;
        view.current = {
          id: entry.id,
          text: entry.text,
          points: entry.points,
          byName: finished || isHost ? entry.byName : null,
          ...game.viewCurrent(entry, { isHost, isHotSeat, finished }),
        };
      }
      if (round.stage === 'done') {
        view.results = round.entries.map((e) => ({
          id: e.id, text: e.text, byName: e.byName, points: e.points, ...game.summary(e),
        }));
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

function cleanPrompt(prompt) {
  const low = cleanText(prompt?.low, 40);
  const high = cleanText(prompt?.high, 40);
  if (!low || !high) throw new GameError('Fill in both ends of the spectrum.');
  return { topic: cleanText(prompt?.topic, 60), low, high };
}
