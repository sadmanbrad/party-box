// The game show itself: players, scores, rounds. Plain functions over a plain
// JSON state object, with no Cloudflare code, so it can be tested with `npm test`.
//
// state.phase:  lobby  -> scoreboard is up, host picks the next round
//               round  -> a minigame is running (state.round)
//               final  -> winner's podium
import { GameError, cleanText, newId } from './util.js';
import { minigames } from './minigames/index.js';

export { GameError };

const MAX_PLAYERS = 8; // the big screen is laid out for this many
const MAX_NAME = 14;
export const MAX_LEVEL = 5; // of difficulty; a minigame goes up one each time it is played
const RAISE_PER_LEVEL = 0.5; // level 1 pays 100%, level 2 150%, ... level 5 300%
const LOOKS = 24; // avatar variants, drawn in public/ui.js

export function createRoom(code, hostKey) {
  return { code, hostKey, phase: 'lobby', roundNo: 0, players: [], round: null, plays: {}, usedSets: [], updatedAt: Date.now() };
}

/**
 * Join, or come back. `token` is a secret the phone made up for itself, so a
 * refresh or dropped connection returns the same player with their score.
 */
export function join(state, { token, name, claim }, online = new Set()) {
  if (typeof token !== 'string' || token.length < 16 || token.length > 64) {
    throw new GameError('Bad join request.');
  }
  const returning = state.players.find((p) => p.token === token);
  if (returning) return returning;

  name = cleanText(name, MAX_NAME);
  if (!name) throw new GameError('Enter a name to join.', 'need-name');

  const sameName = state.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (sameName) {
    if (online.has(sameName.id)) {
      throw new GameError(`${sameName.name} is already playing. Pick another name.`, 'name-taken');
    }
    if (!claim) throw new GameError(`${sameName.name} was here before. Is that you?`, 'name-offline');
    sameName.token = token;
    return sameName;
  }

  if (state.players.length >= MAX_PLAYERS) throw new GameError(`This room is full (${MAX_PLAYERS} players).`, 'full');
  const used = new Set(state.players.map((p) => p.look));
  let look = 0;
  while (used.has(look)) look++;
  const player = { id: newId(), token, name, look: look % LOOKS, score: 0, turns: 0 };
  state.players.push(player);
  return player;
}

export function playerAction(state, playerId, msg) {
  const player = findPlayer(state, playerId);
  if (state.phase !== 'round') return;
  minigames[state.round.gameId].onPlayer(context(state), player, msg);
}

export function hostAction(state, msg) {
  switch (msg.t) {
    case 'startRound': {
      if (state.phase === 'round') return;
      const game = Object.hasOwn(minigames, msg.gameId) && minigames[msg.gameId];
      if (!game) throw new GameError('Pick a minigame first.');
      const hotSeat = findPlayer(state, msg.hotSeat);
      const round = game.start(msg); // may refuse, so nothing changes before it
      hotSeat.turns++;
      state.roundNo++;
      state.phase = 'round';
      state.round = {
        gameId: game.id, hotSeat: hotSeat.id, level: levelOf(state, game.id), setId: msg.set.id, points: 0, ...round,
      };
      return;
    }
    case 'endRound': // finish normally, or bail out halfway; points earned so far stay
      if (state.phase === 'round') closeRound(state);
      return;
    case 'adjustScore': {
      const delta = Math.trunc(Number(msg.delta));
      if (!Number.isFinite(delta) || Math.abs(delta) > 10000) return;
      findPlayer(state, msg.playerId).score += delta;
      return;
    }
    case 'kick': {
      const { id } = findPlayer(state, msg.playerId);
      state.players = state.players.filter((p) => p.id !== id);
      if (state.round?.hotSeat === id) closeRound(state);
      return { kicked: id };
    }
    case 'showFinal':
      if (state.phase === 'lobby' && state.players.length) state.phase = 'final';
      return;
    case 'backToLobby':
      if (state.phase === 'final') state.phase = 'lobby';
      return;
    case 'newGame': // same people, clean slate
      if (state.phase === 'round') return;
      state.phase = 'lobby';
      state.roundNo = 0;
      state.plays = {};
      state.usedSets = [];
      for (const p of state.players) p.score = p.turns = 0;
      return;
    default:
      if (state.phase === 'round') minigames[state.round.gameId].onHost(context(state), msg);
  }
}

/** What one viewer may see. viewer: {role: 'host' | 'screen'} or {role: 'player', id} */
export function viewFor(state, viewer, online = new Set()) {
  const view = {
    code: state.code,
    phase: state.phase,
    roundNo: state.roundNo,
    you: viewer.role === 'player' ? viewer.id : null,
    players: state.players.map(({ token, ...p }) => ({ ...p, online: online.has(p.id) })),
    round: null,
    games: Object.values(minigames).map(({ id, title, tagline, howTo, prompts }) => ({
      id, title, tagline, howTo, prompts, level: levelOf(state, id), reward: 100 * raise(levelOf(state, id)),
    })),
  };
  if (state.round) {
    const { gameId, hotSeat, points, level } = state.round;
    const { title, tagline } = minigames[gameId];
    view.round = {
      gameId, title, tagline, hotSeat, points, level, reward: 100 * raise(level),
      ...minigames[gameId].view(context(state), viewer),
    };
  }
  if (viewer.role === 'host') view.usedSets = state.usedSets ?? [];
  return view;
}

/** The level a minigame is on: 1 the first time it is played, then one more each time. */
const levelOf = (state, gameId) => Math.min(MAX_LEVEL, 1 + (state.plays?.[gameId] ?? 0));
const raise = (level) => 1 + RAISE_PER_LEVEL * (level - 1);

/** Back to the scoreboard. A round stopped before anything was scored doesn't count as played. */
function closeRound(state) {
  const { gameId, setId, scored } = state.round;
  if (scored) {
    state.plays = { ...state.plays, [gameId]: (state.plays?.[gameId] ?? 0) + 1 };
    state.usedSets = [...(state.usedSets ?? []), setId];
  }
  state.phase = 'lobby';
  state.round = null;
}

/** What a minigame gets to work with. */
function context(state) {
  return {
    round: state.round,
    players: state.players,
    /** Score an entry out of 100. Pays the hot seat what that is worth at this level, and returns it. */
    award(score) {
      const points = Math.round(score * raise(state.round.level));
      state.round.scored = true;
      state.round.points += points;
      findPlayer(state, state.round.hotSeat).score += points;
      return points;
    },
  };
}

function findPlayer(state, id) {
  const player = state.players.find((p) => p.id === id);
  if (!player) throw new GameError('That player is no longer in the game.');
  return player;
}
