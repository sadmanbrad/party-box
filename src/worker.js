// Cloudflare entry point. Files in /public are served automatically; only
// requests that don't match a file reach this code.
import { MAX_LIBRARY_REQUEST } from './library.js';
import { joinQr } from './qr.js';
import { parseJson, randomRoomCode, roomCodeFrom } from './util.js';

export { Library } from './library-store.js';
export { Room } from './room.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/rooms' && request.method === 'POST') return createRoom(request, env);

    const code = roomCodeFrom(url);
    if (code && url.pathname === '/api/ws') return roomFor(env, code).fetch(request);
    if (code && url.pathname === '/api/qr') {
      return new Response(joinQr(url.origin, code), { headers: { 'content-type': 'image/svg+xml' } });
    }
    if (code && url.pathname === '/api/library') return library(request, env, code);
    return new Response('Not found', { status: 404 });
  },
};

const roomFor = (env, code) => env.ROOMS.get(env.ROOMS.idFromName(code));
const libraryOf = (env) => env.LIBRARY.get(env.LIBRARY.idFromName('main'));
const json = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** The host's categories and prompts. Any room's host key opens them. */
async function library(request, env, code) {
  const { method } = request;
  if (!['GET', 'PUT', 'DELETE'].includes(method)) return json(405, { error: 'Method not allowed' });
  const room = roomFor(env, code);
  if (!(await room.isHost(request.headers.get('x-host-key')))) return json(403, { error: 'Only the host can do that.' });
  const text = await request.text();
  if (text.length > MAX_LIBRARY_REQUEST) return json(413, { error: 'That is too much text.' });
  const { status, body } = await libraryOf(env).request(method, parseJson(text));
  if (status === 200) await room.setCategories(body.categories);
  return json(status, body);
}

async function createRoom(request, env) {
  if (!env.HOST_PASSWORD) {
    return json(503, { error: 'No host password has been set up yet. See "Set the host password" in HOSTING.md.' });
  }
  const text = await request.text();
  const refusal = await libraryOf(env).refuse(text.length < 1000 ? parseJson(text)?.password : null);
  if (refusal) return json(refusal.status, { error: refusal.error });

  const hostKey = crypto.randomUUID();
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomRoomCode();
    if (await roomFor(env, code).create(code, hostKey)) return json(200, { code, hostKey });
  }
  return json(503, { error: 'Could not find a free room code. Try again.' });
}
