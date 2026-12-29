import test from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../src/engine.js';
import { libraryRequest } from '../src/library.js';
import { judgeAttempt, samePassword } from '../src/password.js';
import { levelPoints } from '../src/rules/level.js';

const token = (n) => `token-${n}`.padEnd(20, 'x');
const host = { role: 'host' };
const screen = { role: 'screen' };
const as = (p) => ({ role: 'player', id: p.id });
const set = { id: 'set-1', title: 'Food', low: 'Bad', high: 'Good', items: ['Soup', 'Cake'] };

function party(...names) {
  const state = engine.createRoom('BCDF', 'secret-host-key');
  engine.setCategories(state, libraryRequest(null, 'GET').body.categories);
  const players = names.map((name) => engine.join(state, { token: token(name), name }));
  return { state, players };
}

/** Start a round with Ann in the hot seat; returns the first entry as the host sees it. */
function toPlay(state, players, categoryId) {
  engine.hostAction(state, { t: 'startRound', categoryId, hotSeat: players[0].id, set });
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
  for (const name of 'CDEFGH') engine.join(state, { token: token(name), name });
  assert.throws(() => engine.join(state, { token: token('I'), name: 'I' }), { code: 'full' });
  assert.equal(engine.join(state, { token: token('H') }).name, 'H', 'a full room still lets its own players back in');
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
  }
  assert.equal(current(state).guess, null, 'the host cannot peek at the guess');

  engine.hostAction(state, { t: 'reveal', entryId });
  engine.hostAction(state, { t: 'reveal', entryId });
  assert.equal(ann.score, 80, 'a double tap pays once');
  assert.equal(engine.viewFor(state, screen).round.current.hostLevel, 7);
});

test('verdict: yes pays, no does not, and stale taps are ignored', () => {
  const { state, players } = party('Ann', 'Bob');
  const first = toPlay(state, players, 'sucks').id;
  engine.hostAction(state, { t: 'verdict', entryId: first, yes: true });
  engine.hostAction(state, { t: 'verdict', entryId: first, yes: false });
  assert.equal(players[0].score, 100);
  engine.hostAction(state, { t: 'next', entryId: first });
  engine.hostAction(state, { t: 'next', entryId: first });
  assert.equal(engine.viewFor(state, screen).round.index, 1);
  const second = current(state).id;
  engine.hostAction(state, { t: 'verdict', entryId: second, yes: false });
  engine.hostAction(state, { t: 'next', entryId: second });
  const { round } = engine.viewFor(state, screen);
  assert.equal(round.stage, 'done');
  assert.deepEqual(round.results.map((r) => r.yes), [true, false]);
  assert.equal(round.points, 100);
  engine.hostAction(state, { t: 'endRound' });
  assert.equal(state.phase, 'lobby');
});

test('only the host knows what is coming, and can drop it', () => {
  const { state, players: [ann, bob] } = party('Ann', 'Bob');
  toPlay(state, [ann, bob], 'sucks');
  for (const viewer of [screen, as(ann), as(bob)]) {
    assert.ok(!JSON.stringify(engine.viewFor(state, viewer)).includes('Cake'));
  }
  const [cake] = engine.viewFor(state, host).round.queue;
  engine.hostAction(state, { t: 'removeEntry', entryId: current(state).id });
  assert.equal(engine.viewFor(state, screen).round.total, 2, 'the one on screen stays');
  engine.hostAction(state, { t: 'removeEntry', entryId: cake.id });
  assert.equal(engine.viewFor(state, screen).round.total, 1);
});

test('levels: each play raises the level and the reward, up to a limit', () => {
  const { state, players } = party('Ann', 'Bob');
  const menu = (id) => engine.viewFor(state, screen).categories.find((c) => c.id === id);
  const paid = [];
  for (let play = 0; play < 6; play++) {
    const { id: entryId } = toPlay(state, players, 'sucks');
    engine.hostAction(state, { t: 'verdict', entryId, yes: true });
    assert.equal(current(state).points, menu('sucks').reward, 'pays what the menu promised');
    paid.push(current(state).points);
    engine.hostAction(state, { t: 'endRound' });
  }
  assert.deepEqual(paid, [100, 150, 200, 250, 300, 300]);
  assert.equal(players[0].score, 1300);
  assert.deepEqual([menu('level').level, menu('level').reward], [1, 100], 'each category counts for itself');

  toPlay(state, players, 'level');
  engine.hostAction(state, { t: 'endRound' });
  assert.equal(menu('level').level, 1, 'a round nobody scored in does not count');
  assert.ok(engine.viewFor(state, host).usedSets.includes('set-1'));
  engine.hostAction(state, { t: 'newGame' });
  assert.equal(menu('sucks').level, 1);
});

test('level: partial points grow with the level too', () => {
  const { state, players } = party('Ann', 'Bob');
  state.plays = { level: 1 };
  const { id: entryId } = toPlay(state, players, 'level');
  engine.hostAction(state, { t: 'hostLevel', entryId, level: 5 });
  engine.playerAction(state, players[0].id, { t: 'guess', entryId, level: 7 });
  engine.hostAction(state, { t: 'reveal', entryId });
  assert.equal(players[0].score, 90); // 60% of 150
});

/** Apply a change that should work; returns the new library. */
const change = (library, method, input) => {
  const { status, body, save } = libraryRequest(library, method, input);
  assert.equal(status, 200, body.error);
  assert.deepEqual(save, body);
  return save;
};
const refused = (library, input) => {
  const { status, body, save } = libraryRequest(library, 'PUT', input);
  assert.equal(status, 400);
  assert.ok(body.error && !save);
};
const empty = { categories: [], sets: [] };

test('library: starts with examples that are themselves valid', () => {
  const starters = libraryRequest(null, 'GET').body;
  let copy = starters;
  for (const category of starters.categories) copy = change(copy, 'PUT', { category });
  for (const set of starters.sets) copy = change(copy, 'PUT', { set });
  assert.deepEqual(copy, starters);
  assert.deepEqual(libraryRequest(empty, 'GET').body, empty, 'deleting everything does not bring them back');
});

test('library: a category can be made, played, edited and deleted with its prompts', () => {
  const input = { rules: 'verdict', title: ' Opera ', tagline: 'Sing it', yes: 'Bravo', no: 'Boo', extra: 1 };
  let library = change(empty, 'PUT', { category: input });
  const [{ id }] = library.categories;
  assert.deepEqual(library.categories, [{ id, rules: 'verdict', title: 'Opera', tagline: 'Sing it', yes: 'Bravo', no: 'Boo' }]);
  library = change(library, 'PUT', { set: { categoryId: id, level: 1, items: ['A parking ticket'] } });

  const { state, players: [ann] } = party('Ann');
  assert.equal(engine.setCategories(state, library.categories), true);
  assert.equal(engine.setCategories(state, structuredClone(library.categories)), false);
  engine.hostAction(state, { t: 'startRound', categoryId: id, hotSeat: ann.id, set: library.sets[0] });
  engine.setCategories(state, []); // deleted halfway: the round carries on
  engine.hostAction(state, { t: 'verdict', entryId: current(state).id, yes: true });
  assert.equal(ann.score, 100);
  assert.equal(engine.viewFor(state, screen).round.category.yes, 'Bravo');

  library = change(library, 'PUT', { category: { ...input, id, title: 'Ballad', rules: 'level' } });
  assert.deepEqual([library.categories.length, library.categories[0].title, library.categories[0].rules], [1, 'Ballad', 'verdict'], 'how it is played stays');
  assert.deepEqual(change(library, 'DELETE', { category: { id } }), empty);

  for (const bad of [{ rules: 'constructor' }, { rules: undefined }, { title: ' ' }, { title: 'x'.repeat(31) }, { yes: '' }]) {
    refused(empty, { category: { ...input, ...bad } });
  }
  let full = empty;
  for (let i = 0; i < 9; i++) full = change(full, 'PUT', { category: input });
  refused(full, { category: input });
});

test('library: prompts are tidied and checked', () => {
  const library = { categories: [{ id: 'c', rules: 'level', title: 'C', tagline: 'c' }], sets: [] };
  const input = { categoryId: 'c', level: 2, title: ' Snacks ', low: 'No', high: 'Yes', items: ['Crisps', '  ', 'Raw  onion'], extra: 1 };
  const added = change(library, 'PUT', { set: input });
  const [set] = added.sets;
  assert.deepEqual(set, { id: set.id, categoryId: 'c', level: 2, title: 'Snacks', low: 'No', high: 'Yes', items: ['Crisps', 'Raw onion'] });
  assert.deepEqual(change(added, 'PUT', { set: { ...set, level: 3 } }).sets, [{ ...set, level: 3 }]);
  assert.deepEqual(change(added, 'DELETE', { set: { id: set.id } }), library);
  for (const bad of [{ categoryId: 'gone' }, { level: 6 }, { low: '' }, { title: '' }, { items: [] }, { items: 'text' }, { items: ['x'.repeat(61)] }, { items: Array(31).fill('x') }]) {
    refused(library, { set: { ...input, ...bad } });
  }
  refused(library, null);
});

test('password: only the right one, and not too many guesses', async () => {
  assert.equal(await samePassword('open sesame', ' open sesame '), true);
  for (const wrong of ['open', '', undefined, { length: 11 }]) assert.equal(await samePassword('open sesame', wrong), false);

  let failures = [];
  for (let i = 0; i < 20; i++) {
    const result = judgeAttempt(false, failures, 1000);
    assert.equal(result.refusal.status, 403);
    failures = result.failures;
  }
  assert.equal(judgeAttempt(true, failures, 1000).refusal.status, 429, 'even the right one has to wait');
  assert.deepEqual(judgeAttempt(true, failures, 1000 + 11 * 60 * 1000), { failures: [], refusal: null });
});

test('host: refused start changes nothing; kicking the hot seat ends the round; new game resets', () => {
  const { state, players: [ann, bob] } = party('Ann', 'Bob');
  assert.throws(() => engine.hostAction(state, { t: 'startRound', categoryId: 'level', hotSeat: ann.id, set: { ...set, items: [' '] } }));
  assert.throws(() => engine.hostAction(state, { t: 'startRound', categoryId: 'level', hotSeat: ann.id }), engine.GameError);
  assert.throws(() => engine.hostAction(state, { t: 'startRound', categoryId: 'constructor', hotSeat: ann.id }));
  assert.deepEqual([ann.turns, state.phase, state.roundNo], [0, 'lobby', 0]);
  engine.hostAction(state, { t: 'startRound', categoryId: 'sucks', hotSeat: ann.id, set });
  assert.deepEqual(engine.hostAction(state, { t: 'kick', playerId: ann.id }), { kicked: ann.id });
  assert.equal(state.phase, 'lobby');
  engine.hostAction(state, { t: 'adjustScore', playerId: bob.id, delta: 20 });
  assert.equal(bob.score, 20);
  engine.hostAction(state, { t: 'showFinal' });
  assert.equal(state.phase, 'final');
  engine.hostAction(state, { t: 'newGame' });
  assert.deepEqual([bob.score, state.phase, state.players.length], [0, 'lobby', 1]);
});
