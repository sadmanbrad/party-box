import test from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../src/engine.js';
import { levelPoints } from '../src/minigames/level.js';

const token = (n) => `token-${n}`.padEnd(20, 'x');
const host = { role: 'host' };
const screen = { role: 'screen' };
const as = (p) => ({ role: 'player', id: p.id });
const prompt = { topic: 'Food', low: 'Bad', high: 'Good' };

function party(...names) {
  const state = engine.createRoom('BCDF', 'secret-host-key');
  const players = names.map((name) => engine.join(state, { token: token(name), name }));
  return { state, players };
}

/** Run a round up to the first entry; returns the current entry as the host sees it. */
function toPlay(state, players, gameId) {
  engine.hostAction(state, { t: 'startRound', gameId, hotSeat: players[0].id, prompt });
  for (const p of players) engine.playerAction(state, p.id, { t: 'submit', text: `${p.name}'s entry` });
  engine.hostAction(state, { t: 'startPlay' });
  return current(state);
}
const current = (state) => engine.viewFor(state, host).round.current;

test('joining: refresh keeps your seat, names are unique, offline seats can be reclaimed', () => {
  const { state, players: [ann] } = party('Ann', 'Bob');
  ann.score = 50;
  assert.equal(engine.join(state, { token: token('Ann') }).score, 50);
  assert.throws(() => engine.join(state, { token: token('new'), name: 'ann' }, new Set([ann.id])), { code: 'name-taken' });
  assert.throws(() => engine.join(state, { token: token('new'), name: 'ann' }), { code: 'name-offline' });
  assert.equal(engine.join(state, { token: token('new'), name: 'ann', claim: true }).score, 50);
  assert.throws(() => engine.join(state, { token: token('x'), name: '   ' }), { code: 'need-name' });
  assert.equal(state.players.length, 2);
});

test('views never leak tokens or the host key', () => {
  const { state, players } = party('Ann', 'Bob');
  toPlay(state, players, 'level');
  for (const viewer of [host, screen, as(players[0])]) {
    const json = JSON.stringify(engine.viewFor(state, viewer));
    assert.ok(!json.includes('token-') && !json.includes('secret-host-key'));
  }
});

test('level scoring: closer is better, never negative', () => {
  assert.deepEqual([5, 6, 7, 8, 9, 10].map((g) => levelPoints(5, g)), [100, 80, 60, 40, 20, 0]);
  assert.equal(levelPoints(10, 1), 0);
});

test('level: secrets stay secret until the reveal, then points land on the hot seat', () => {
  const { state, players } = party('Ann', 'Bob');
  const [ann, bob] = players;
  const { id: entryId } = toPlay(state, players, 'level');

  engine.hostAction(state, { t: 'reveal', entryId });
  assert.equal(current(state).points, null, 'cannot reveal before both have picked');

  engine.hostAction(state, { t: 'hostLevel', entryId, level: 7 });
  engine.playerAction(state, bob.id, { t: 'guess', entryId, level: 1 });
  assert.equal(current(state).guessLocked, false, 'only the hot seat guesses');
  engine.playerAction(state, ann.id, { t: 'guess', entryId, level: 11 });
  assert.equal(current(state).guessLocked, false, 'levels are 1 to 10');
  engine.playerAction(state, ann.id, { t: 'guess', entryId, level: 8 });

  for (const viewer of [screen, as(ann), as(bob)]) {
    const seen = engine.viewFor(state, viewer).round.current;
    assert.equal(seen.hostLevel, null);
    assert.equal(seen.hostLocked, true);
    assert.equal(seen.byName, null);
  }
  assert.equal(current(state).guess, null, 'the host cannot peek at the guess');

  engine.hostAction(state, { t: 'reveal', entryId });
  engine.hostAction(state, { t: 'reveal', entryId });
  assert.equal(ann.score, 80, 'a double tap pays once');
  assert.equal(engine.viewFor(state, screen).round.current.hostLevel, 7);
});

test('sucks: buy pays, pass does not, and stale taps are ignored', () => {
  const { state, players } = party('Ann', 'Bob');
  const first = toPlay(state, players, 'sucks').id;
  engine.hostAction(state, { t: 'verdict', entryId: first, buy: true });
  engine.hostAction(state, { t: 'verdict', entryId: first, buy: false });
  assert.equal(players[0].score, 100);
  engine.hostAction(state, { t: 'next', entryId: first });
  engine.hostAction(state, { t: 'next', entryId: first });
  assert.equal(engine.viewFor(state, screen).round.index, 1);
  const second = current(state).id;
  engine.hostAction(state, { t: 'verdict', entryId: second, buy: false });
  engine.hostAction(state, { t: 'next', entryId: second });
  const { round } = engine.viewFor(state, screen);
  assert.equal(round.stage, 'done');
  assert.deepEqual(round.results.map((r) => r.bought), [true, false]);
  assert.equal(round.points, 100);
  engine.hostAction(state, { t: 'endRound' });
  assert.equal(state.phase, 'lobby');
});

test('submissions: editable, moderated, closed on time', () => {
  const { state, players: [ann, bob] } = party('Ann', 'Bob');
  engine.hostAction(state, { t: 'startRound', gameId: 'sucks', hotSeat: ann.id });
  assert.throws(() => engine.hostAction(state, { t: 'startPlay' }), engine.GameError);
  engine.playerAction(state, bob.id, { t: 'submit', text: 'wet sock' });
  engine.playerAction(state, bob.id, { t: 'submit', text: '  wetter   sock ' });
  engine.playerAction(state, ann.id, { t: 'submit', text: 'z'.repeat(500) });
  const { queue } = engine.viewFor(state, host).round;
  assert.equal(queue[0].text, 'wetter sock');
  assert.equal(queue[1].text.length, 60);
  assert.equal(engine.viewFor(state, screen).round.queue, undefined);
  engine.hostAction(state, { t: 'removeEntry', entryId: queue[1].id });
  engine.hostAction(state, { t: 'startPlay' });
  assert.equal(engine.viewFor(state, screen).round.total, 1);
  assert.throws(() => engine.playerAction(state, ann.id, { t: 'submit', text: 'late' }), engine.GameError);
});

test('host: refused start changes nothing; kicking the hot seat ends the round; new game resets', () => {
  const { state, players: [ann, bob] } = party('Ann', 'Bob');
  assert.throws(() => engine.hostAction(state, { t: 'startRound', gameId: 'level', hotSeat: ann.id, prompt: {} }));
  assert.throws(() => engine.hostAction(state, { t: 'startRound', gameId: 'constructor', hotSeat: ann.id }));
  assert.deepEqual([ann.turns, state.phase, state.roundNo], [0, 'lobby', 0]);
  engine.hostAction(state, { t: 'startRound', gameId: 'sucks', hotSeat: ann.id });
  assert.deepEqual(engine.hostAction(state, { t: 'kick', playerId: ann.id }), { kicked: ann.id });
  assert.equal(state.phase, 'lobby');
  engine.hostAction(state, { t: 'adjustScore', playerId: bob.id, delta: 20 });
  assert.equal(bob.score, 20);
  engine.hostAction(state, { t: 'showFinal' });
  assert.equal(state.phase, 'final');
  engine.hostAction(state, { t: 'newGame' });
  assert.deepEqual([bob.score, state.phase, state.players.length], [0, 'lobby', 1]);
});
