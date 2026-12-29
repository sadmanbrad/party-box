// Cloudflare: one Room (a Durable Object) runs per room code and owns its
// WebSockets and storage. The behaviour is in room-core.js and engine.js.
//
// It uses the "hibernation" WebSocket API, so an idle room is dropped from
// memory while its sockets stay open. That is what keeps it on the free plan,
// and why nothing important may live only in instance fields.
import { DurableObject } from 'cloudflare:workers';
import { createRoom, setCategories } from './engine.js';
import { broadcast, receive, rejectMissingRoom } from './room-core.js';
import { ROOM_LIFETIME_MS } from './util.js';

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.ctx.blockConcurrencyWhile(async () => {
      this.state = (await this.ctx.storage.get('state')) ?? null;
    });
  }

  sockets() { return this.ctx.getWebSockets(); }
  identify(ws, who) { ws.serializeAttachment(who); }
  whoIs(ws) { return ws.deserializeAttachment(); }

  /** Called by the worker. Returns false when the code is already taken. */
  async create(code, hostKey) {
    if (this.state) return false;
    this.state = createRoom(code, hostKey);
    await this.save();
    await this.ctx.storage.setAlarm(Date.now() + ROOM_LIFETIME_MS);
    return true;
  }

  /** Called by the worker: may this key act as the host? */
  isHost(key) {
    return !!this.state && key === this.state.hostKey;
  }

  /** Called by the worker whenever the host loads or changes their library. */
  async setCategories(categories) {
    if (!this.state || !setCategories(this.state, categories)) return;
    await this.save();
    broadcast(this);
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a WebSocket', { status: 426 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    if (!this.state) rejectMissingRoom(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (!this.state || !receive(this, ws, raw)) return;
    await this.save();
    broadcast(this);
  }

  async webSocketClose(ws) {
    if (this.state) broadcast(this, ws);
  }

  async webSocketError(ws) {
    if (this.state) broadcast(this, ws);
  }

  async alarm() {
    const idleFor = Date.now() - (this.state?.updatedAt ?? 0);
    if (idleFor < ROOM_LIFETIME_MS) {
      await this.ctx.storage.setAlarm(Date.now() + ROOM_LIFETIME_MS - idleFor);
      return;
    }
    this.state = null;
    for (const ws of this.ctx.getWebSockets()) ws.close(4004, 'room expired');
    await this.ctx.storage.deleteAll();
  }

  async save() {
    this.state.updatedAt = Date.now();
    await this.ctx.storage.put('state', this.state);
  }
}
