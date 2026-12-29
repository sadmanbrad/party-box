// The host's saved prompt sets, shared by every room and kept between parties.
// Cloudflare stores them in a Durable Object (library-store.js), the Node server
// in a file (server.js).
//
// A set is { id, gameId, level, title, items: [text] }, plus low and high for a
// spectrum. Its level says how far into the show it belongs (see engine.js).
import { MAX_LEVEL } from './engine.js';
import { minigames } from './minigames/index.js';
import { GameError, newId } from './util.js';

const MAX_SETS = 200;
export const MAX_LIBRARY_REQUEST = 64 * 1024; // characters

/**
 * Handle one request. `saved` is the stored list, or null if nothing was ever
 * saved; `input` is the set to save or delete.
 * Returns { status, body, save }, where `save` is the new list to store, if any.
 */
export function libraryRequest(saved, method, input) {
  const sets = saved ?? starterSets();
  try {
    if (method === 'GET') return { status: 200, body: { sets } };
    const changed = method === 'PUT' ? putSet(sets, input) : sets.filter((s) => s.id !== input?.id);
    return { status: 200, body: { sets: changed }, save: changed };
  } catch (err) {
    if (!(err instanceof GameError)) throw err;
    return { status: 400, body: { error: err.message } };
  }
}

/** Replace the set with the same id, or add a new one. */
function putSet(sets, input) {
  const game = Object.hasOwn(minigames, input?.gameId) && minigames[input.gameId];
  if (!game) throw new GameError('Unknown minigame.');
  const { level } = input;
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) throw new GameError(`Pick a level from 1 to ${MAX_LEVEL}.`);
  const clean = { gameId: game.id, level, ...game.cleanSet(input) };
  if (sets.some((s) => s.id === input.id)) {
    return sets.map((s) => (s.id === input.id ? { id: s.id, ...clean } : s));
  }
  if (sets.length >= MAX_SETS) throw new GameError('The library is full. Delete a set first.');
  return [...sets, { id: newId(), ...clean }];
}

/** Something to play with on day one. The ids are fixed so that they can be edited. */
const starterSets = () => [
  { id: 'starter-1', gameId: 'level', level: 1, title: 'Pizza toppings', low: 'Disgusting', high: 'Delicious', items: ['Pineapple', 'Anchovies', 'Extra olives', 'Banana and curry', 'Just more cheese'] },
  { id: 'starter-2', gameId: 'level', level: 2, title: 'Things to say on a first date', low: 'Run away', high: 'Marry me', items: ['"My ex would have loved this place"', '"I made you a playlist"', '"I already told my mum about you"', '"Want to split a dessert?"', '"Can you hold my lizard?"'] },
  { id: 'starter-3', gameId: 'level', level: 3, title: 'Animals to fight barehanded', low: 'Easy win', high: 'Certain death', items: ['A goose', 'Twenty hamsters', 'One angry kangaroo', 'A swan with a grudge', 'A sleepy bear'] },
  { id: 'starter-4', gameId: 'sucks', level: 1, title: 'Slightly broken', items: ['A fork with one prong', 'Left-handed carpet', 'A very short ladder', 'An umbrella for indoors'] },
  { id: 'starter-5', gameId: 'sucks', level: 2, title: 'Actively annoying', items: ['A lamp that only screams', 'A doorbell with opinions', 'A pillow full of keys', 'Soap that makes you sticky'] },
  { id: 'starter-6', gameId: 'sucks', level: 3, title: 'Beyond saving', items: ['A glass hammer', 'A single wet sock', 'A toaster for soup', 'A smoke alarm that smokes'] },
];
