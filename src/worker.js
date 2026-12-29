// Cloudflare entry point. Files in /public are served automatically; only
// requests that don't match a file reach this code.
import { joinQr } from './qr.js';
import { randomRoomCode, roomCodeFrom } from './util.js';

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
    return new Response('Not found', { status: 404 });
  },
};

async function createRoom(env) {
  const hostKey = crypto.randomUUID();
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomRoomCode();
    const room = env.ROOMS.get(env.ROOMS.idFromName(code));
    if (await room.create(code, hostKey)) return Response.json({ code, hostKey });
  }
  return new Response('Could not find a free room code, try again', { status: 503 });
}
