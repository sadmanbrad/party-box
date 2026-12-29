/** An error whose message is safe and useful to show to the person who caused it. */
export class GameError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

/** Collapse whitespace and cut to `max` characters. Anything but a string becomes ''. */
export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return [...value.replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim();
}

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export const ROOM_LIFETIME_MS = 24 * 60 * 60 * 1000; // unused rooms are deleted after a day

// No vowels or look-alikes: easy to read off a TV, and can't spell anything rude.
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

export function randomRoomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('');
}

/** The ?room= code of a request, or null if it isn't one. */
export function roomCodeFrom(url) {
  const code = (url.searchParams.get('room') ?? '').toUpperCase();
  return /^[A-Z]{4}$/.test(code) ? code : null;
}
