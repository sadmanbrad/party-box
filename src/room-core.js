// What a room does with connections and messages, whichever server it runs on.
// room.js (Cloudflare) and server.js (Node, for your PC) supply the sockets.
import * as engine from './engine.js';

const OPEN = 1;
const MAX_MESSAGE_LENGTH = 8000; // starting a round sends a whole prompt set

/**
 * room must provide:
 *   state                    the engine's state object
 *   sockets()                every connected WebSocket
 *   identify(ws, who)        remember who a socket belongs to
 *   whoIs(ws)                -> what identify() stored, or null
 */
export function receive(room, ws, raw) {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_LENGTH) return false;
  try {
    const msg = JSON.parse(raw);
    if (!msg || typeof msg !== 'object') return false;
    handle(room, ws, msg);
    return true;
  } catch (err) {
    if (err instanceof engine.GameError) {
      send(ws, { t: 'error', code: err.code, message: err.message });
    } else if (!(err instanceof SyntaxError)) {
      console.error(err);
      send(ws, { t: 'error', message: 'Something went wrong on the server.' });
    }
    return false;
  }
}

function handle(room, ws, msg) {
  const who = room.whoIs(ws);
  if (msg.t === 'hello') {
    if (msg.role === 'host') {
      if (msg.key !== room.state.hostKey) {
        throw new engine.GameError('This is not the host link for this room.', 'bad-key');
      }
      room.identify(ws, { role: 'host' });
    } else if (msg.role === 'player') {
      const player = engine.join(room.state, msg, onlinePlayerIds(room));
      room.identify(ws, { role: 'player', id: player.id });
    } else {
      room.identify(ws, { role: 'screen' });
    }
  } else if (who?.role === 'host') {
    const kicked = engine.hostAction(room.state, msg)?.kicked;
    if (kicked) disconnectPlayer(room, kicked);
  } else if (who?.role === 'player') {
    engine.playerAction(room.state, who.id, msg);
  }
}

/** Everyone gets a fresh copy of what they are allowed to see. */
export function broadcast(room, closing) {
  const online = onlinePlayerIds(room, closing);
  for (const ws of openSockets(room, closing)) {
    const who = room.whoIs(ws);
    if (who) send(ws, { t: 'state', state: engine.viewFor(room.state, who, online) });
  }
}

export function rejectMissingRoom(ws) {
  send(ws, { t: 'error', code: 'no-room', message: "That room doesn't exist." });
  ws.close(4004, 'no such room');
}

const openSockets = (room, closing) =>
  [...room.sockets()].filter((ws) => ws !== closing && ws.readyState === OPEN);

function onlinePlayerIds(room, closing) {
  const people = openSockets(room, closing).map((ws) => room.whoIs(ws));
  return new Set(people.filter((p) => p?.role === 'player').map((p) => p.id));
}

function disconnectPlayer(room, id) {
  for (const ws of openSockets(room)) {
    if (room.whoIs(ws)?.id !== id) continue;
    send(ws, { t: 'error', code: 'kicked', message: 'The host removed you from the game.' });
    ws.close(4003, 'kicked');
  }
}

function send(ws, data) {
  try {
    ws.send(JSON.stringify(data));
  } catch {
    // The socket died between listing and sending; its close event will follow.
  }
}
