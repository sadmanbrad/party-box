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
    if (url.pathname === '/api/rooms' && request.method === 'POST') return createRoom(env);

    const code = roomCodeFrom(url);
    if (code && url.pathname === '/api/ws') {
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
    }
    if (code && url.pathname === '/api/qr') {
      return new Response(joinQr(url.origin, code), { headers: { 'content-type': 'image/svg+xml' } });
    }
    if (code && url.pathname === '/api/prompts') return prompts(request, env, code);
    return new Response('Not found', { status: 404 });
  },
};

/** The host's saved prompts. Any room's host key opens them. */
async function prompts(request, env, code) {
  const { method } = request;
  if (!['GET', 'PUT', 'DELETE'].includes(method)) return new Response('Method not allowed', { status: 405 });
  const isHost = await env.ROOMS.get(env.ROOMS.idFromName(code)).isHost(request.headers.get('x-host-key'));
  if (!isHost) return Response.json({ error: 'Only the host can do that.' }, { status: 403 });
  const text = await request.text();
  if (text.length > MAX_LIBRARY_REQUEST) return Response.json({ error: 'That set is too big.' }, { status: 413 });
  const library = env.LIBRARY.get(env.LIBRARY.idFromName('main'));
  const { status, body } = await library.request(method, parseJson(text));
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

async function createRoom(env) {
  const hostKey = crypto.randomUUID();
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomRoomCode();
    const room = env.ROOMS.get(env.ROOMS.idFromName(code));
    if (await room.create(code, hostKey)) return Response.json({ code, hostKey });
  }
  return new Response('Could not find a free room code, try again', { status: 503 });
}
