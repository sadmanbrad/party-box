// Node entry point, used by `npm run dev` and by Render.
// Rooms live in memory: restarting the server ends every game in progress.
import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createRoom } from './engine.js';
import { joinQr } from './qr.js';
import { broadcast, receive, rejectMissingRoom } from './room-core.js';
import { ROOM_LIFETIME_MS, randomRoomCode, roomCodeFrom } from './util.js';

const PORT = Number(process.env.PORT ?? 8787);
const MAX_ROOMS = 500;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

// Only files listed here at startup can be served, so no path can escape /public.
const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const files = new Map();
for (const file of readdirSync(publicDir, { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const path = join(file.parentPath, file.name);
  const url = '/' + path.slice(publicDir.length).split(sep).join('/');
  files.set(url.replace(/(index)?\.html$/, ''), path); // "/", "/host", "/screen"
}

const rooms = new Map();

function newRoom() {
  if (rooms.size >= MAX_ROOMS) return null;
  let code;
  do code = randomRoomCode(); while (rooms.has(code));
  const people = new Map(); // socket -> who
  const room = {
    state: createRoom(code, crypto.randomUUID()),
    sockets: () => people.keys(),
    identify: (ws, who) => people.set(ws, who),
    whoIs: (ws) => people.get(ws) ?? null,
    people,
  };
  rooms.set(code, room);
  return room;
}

const server = createServer((request, response) => {
  const reply = (status, type, body) => {
    response.writeHead(status, { 'content-type': type, 'cache-control': 'no-cache' });
    response.end(body);
  };
  const url = parseUrl(request);
  const code = url && roomCodeFrom(url);

  if (url?.pathname === '/api/rooms' && request.method === 'POST') {
    const room = newRoom();
    if (!room) return reply(503, 'text/plain', 'Too many rooms right now');
    const { code, hostKey } = room.state;
    return reply(200, 'application/json', JSON.stringify({ code, hostKey }));
  }
  if (code && url.pathname === '/api/qr') return reply(200, 'image/svg+xml', joinQr(url.origin, code));
  const file = url && files.get(url.pathname);
  if (file) return reply(200, TYPES[extname(file)] ?? 'application/octet-stream', readFileSync(file));
  reply(404, 'text/plain', 'Not found');
});

/** Render terminates https in front of us, so the real scheme is in a header. */
function parseUrl(request) {
  const scheme = request.headers['x-forwarded-proto']?.split(',')[0] ?? 'http';
  return URL.parse(request.url, `${scheme}://${request.headers.host ?? 'localhost'}`);
}

const sockets = new WebSocketServer({ server, path: '/api/ws', maxPayload: 16 * 1024 });

sockets.on('connection', (ws, request) => {
  ws.on('error', () => {}); // always followed by 'close'
  const url = parseUrl(request);
  const room = url && rooms.get(roomCodeFrom(url));
  if (!room) return rejectMissingRoom(ws);

  room.people.set(ws, null);
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (data) => {
    ws.alive = true;
    const text = data.toString();
    if (text === 'ping') return ws.send('pong');
    if (!receive(room, ws, text)) return;
    room.state.updatedAt = Date.now();
    broadcast(room);
  });
  ws.on('close', () => {
    room.people.delete(ws);
    broadcast(room);
  });
});

// Phones that lose signal never say goodbye; drop them once they stop answering.
setInterval(() => {
  for (const ws of sockets.clients) {
    if (!ws.alive) ws.terminate();
    ws.alive = false;
    ws.ping();
  }
}, 30_000).unref();

setInterval(() => {
  for (const [code, room] of rooms) {
    if (Date.now() - room.state.updatedAt < ROOM_LIFETIME_MS) continue;
    rooms.delete(code);
    for (const ws of room.people.keys()) ws.close(4004, 'room expired');
  }
}, 60 * 60 * 1000).unref();

server.listen(PORT, () => console.log(`Box Party is on http://localhost:${server.address().port}`));
