// What the host has prepared: prompt categories, and the sets of prompts in them.
// Shared by every room and kept between parties. Cloudflare stores it in a
// Durable Object (library-store.js), the Node server in a file (server.js).
//
//   category  { id, rules, title, tagline }, plus yes and no if its rules have answers
//   set       { id, categoryId, level, title, items: [text] }, plus low and high for a
//             spectrum. Its level says how far into the show it belongs (see engine.js).
import { MAX_LEVEL } from './engine.js';
import { rules } from './rules/index.js';
import { GameError, newId, requiredText } from './util.js';

const MAX_CATEGORIES = 9; // the big screen is laid out for this many
const MAX_SETS = 200;
export const MAX_LIBRARY_REQUEST = 64 * 1024; // characters

/**
 * Handle one request. `saved` is what was stored, or null if nothing ever was.
 * `input` is { category } or { set }: the thing to save, or for DELETE, its id.
 * Returns { status, body, save }, where `save` is what to store, if anything.
 */
export function libraryRequest(saved, method, input) {
  const library = saved ?? starters();
  if (method === 'GET') return { status: 200, body: library };
  try {
    const change = { PUT: { category: putCategory, set: putSet }, DELETE: { category: deleteCategory, set: deleteSet } }[method];
    const changed = input?.category ? change.category(library, input.category) : change.set(library, input?.set ?? {});
    return { status: 200, body: changed, save: changed };
  } catch (err) {
    if (!(err instanceof GameError)) throw err;
    return { status: 400, body: { error: err.message } };
  }
}

function putCategory({ categories, sets }, input) {
  const existing = categories.find((c) => c.id === input.id);
  // Fixed once made: prompts written for one kind of play don't fit another.
  const kind = existing?.rules ?? input.rules;
  if (!Object.hasOwn(rules, kind)) throw new GameError('Choose how this category is played.');
  const category = {
    id: existing?.id ?? newId(),
    rules: kind,
    title: requiredText(input.title, 30, 'Name'),
    tagline: requiredText(input.tagline, 50, 'What the hot seat has to do'),
  };
  if (rules[kind].answers) {
    category.yes = requiredText(input.yes, 10, 'Your yes button');
    category.no = requiredText(input.no, 10, 'Your no button');
  }
  if (!existing && categories.length >= MAX_CATEGORIES) {
    throw new GameError(`You can have ${MAX_CATEGORIES} categories. Delete one first.`);
  }
  return { categories: put(categories, category), sets };
}

function putSet({ categories, sets }, input) {
  const category = categories.find((c) => c.id === input.categoryId);
  if (!category) throw new GameError('That category no longer exists.');
  const { level } = input;
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) throw new GameError(`Pick a level from 1 to ${MAX_LEVEL}.`);
  const existing = sets.find((s) => s.id === input.id);
  if (!existing && sets.length >= MAX_SETS) throw new GameError('The library is full. Delete some prompts first.');
  const set = { id: existing?.id ?? newId(), categoryId: category.id, level, ...rules[category.rules].cleanSet(input) };
  return { categories, sets: put(sets, set) };
}

const deleteCategory = ({ categories, sets }, { id }) => ({
  categories: categories.filter((c) => c.id !== id),
  sets: sets.filter((s) => s.categoryId !== id),
});
const deleteSet = ({ categories, sets }, { id }) => ({ categories, sets: sets.filter((s) => s.id !== id) });

/** Replace the item with the same id, or add it at the end. */
const put = (list, item) =>
  (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]);

/** Something to play with on day one. The ids are fixed so that they can be edited. */
const starters = () => ({
  categories: [
    { id: 'level', rules: 'level', title: 'Get on my level', tagline: 'Match the host, 1 to 10' },
    { id: 'sucks', rules: 'verdict', title: 'This sucks, prove me wrong', tagline: 'Sell it to the host', yes: 'Sold', no: 'Pass' },
  ],
  sets: [
    { id: 'starter-1', categoryId: 'level', level: 1, title: 'Pizza toppings', low: 'Disgusting', high: 'Delicious', items: ['Pineapple', 'Anchovies', 'Extra olives', 'Banana and curry', 'Just more cheese'] },
    { id: 'starter-2', categoryId: 'level', level: 2, title: 'Things to say on a first date', low: 'Run away', high: 'Marry me', items: ['"My ex would have loved this place"', '"I made you a playlist"', '"I already told my mum about you"', '"Want to split a dessert?"', '"Can you hold my lizard?"'] },
    { id: 'starter-3', categoryId: 'level', level: 3, title: 'Animals to fight barehanded', low: 'Easy win', high: 'Certain death', items: ['A goose', 'Twenty hamsters', 'One angry kangaroo', 'A swan with a grudge', 'A sleepy bear'] },
    { id: 'starter-4', categoryId: 'sucks', level: 1, title: 'Slightly broken', items: ['A fork with one prong', 'Left-handed carpet', 'A very short ladder', 'An umbrella for indoors'] },
    { id: 'starter-5', categoryId: 'sucks', level: 2, title: 'Actively annoying', items: ['A lamp that only screams', 'A doorbell with opinions', 'A pillow full of keys', 'Soap that makes you sticky'] },
    { id: 'starter-6', categoryId: 'sucks', level: 3, title: 'Beyond saving', items: ['A glass hammer', 'A single wet sock', 'A toaster for soup', 'A smoke alarm that smokes'] },
  ],
});
