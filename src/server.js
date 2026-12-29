// Node entry point, for running the game on your own PC.
// Rooms live in memory: restarting the server ends every game in progress.
// The host's prompts are kept in data/library.json.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createRoom, setCategories } from './engine.js';
import { MAX_LIBRARY_REQUEST, libraryRequest } from './library.js';
import { judgeAttempt, samePassword } from './password.js';
import { joinQr } from './qr.js';
import { broadcast, receive, rejectMissingRoom } from './room-core.js';
import { ROOM_LIFETIME_MS, parseJson, randomRoomCode, roomCodeFrom } from './util.js';

const PORT = Number(process.env.PORT ?? 8787);
const DATA_DIR = process.env.DATA_DIR ?? fileURLToPath(new URL('../data', import.meta.url));
const { HOST_PASSWORD } = process.env; // without one, anybody can host: fine on your own PC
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

const libraryFile = join(DATA_DIR, 'library.json');
let saved = existsSync(libraryFile) ? JSON.parse(readFileSync(libraryFile, 'utf8')) : null;
let failures = []; // wrong host passwords

/** The request's text, or null if there is too much of it. */
async function readText(request, limit) {
  let text = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    text += chunk;
    if (text.length > limit) return null;
  }
  return text;
}

async function openRoom(request, json) {
  const text = await readText(request, 1000);
  if (HOST_PASSWORD) {
    const right = await samePassword(HOST_PASSWORD, parseJson(text)?.password);
    const verdict = judgeAttempt(right, failures);
    failures = verdict.failures;
    if (verdict.refusal) return json(verdict.refusal.status, { error: verdict.refusal.error });
  }
  const room = newRoom();
  if (!room) return json(503, { error: 'Too many rooms right now.' });
  json(200, { code: room.state.code, hostKey: room.state.hostKey });
}

/** The host's categories and prompts. Any room's host key opens them. */
async function library(request, code, json) {
  if (!['GET', 'PUT', 'DELETE'].includes(request.method)) return json(405, { error: 'Method not allowed' });
  const room = rooms.get(code);
  if (!room || request.headers['x-host-key'] !== room.state.hostKey) return json(403, { error: 'Only the host can do that.' });
  const text = await readText(request, MAX_LIBRARY_REQUEST);
  if (text === null) return json(413, { error: 'That is too much text.' });
  const { status, body, save } = libraryRequest(saved, request.method, parseJson(text));
  if (save) {
    // Write beside it, then swap, so a crash can't leave half a file.
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(`${libraryFile}.new`, JSON.stringify(save, null, 2));
    renameSync(`${libraryFile}.new`, libraryFile);
    saved = save;
  }
  if (status === 200 && setCategories(room.state, body.categories)) broadcast(room);
  json(status, body);
}

const server = createServer((request, response) => {
  const reply = (status, type, body) => {
    response.writeHead(status, { 'content-type': type, 'cache-control': 'no-cache' });
    response.end(body);
  };
  const json = (status, body) => reply(status, 'application/json', JSON.stringify(body));
  const failed = (err) => {
    console.error(err);
    if (!response.headersSent) json(500, { error: 'Something went wrong on the server.' });
  };
  const url = parseUrl(request);
  const code = url && roomCodeFrom(url);

  if (url?.pathname === '/api/rooms' && request.method === 'POST') return openRoom(request, json).catch(failed);
  if (code && url.pathname === '/api/qr') return reply(200, 'image/svg+xml', joinQr(url.origin, code));
  if (code && url.pathname === '/api/library') return library(request, code, json).catch(failed);
  const file = url && files.get(url.pathname);
  if (file) return reply(200, TYPES[extname(file)] ?? 'application/octet-stream', readFileSync(file));
  reply(404, 'text/plain', 'Not found');
});

function parseUrl(request) {
  return URL.parse(request.url, `http://${request.headers.host ?? 'localhost'}`);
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
