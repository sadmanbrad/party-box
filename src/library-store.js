// Cloudflare: the single Library (a Durable Object) that keeps the host's prompts.
import { DurableObject } from 'cloudflare:workers';
import { libraryRequest } from './library.js';

export class Library extends DurableObject {
  async request(method, input) {
    const saved = (await this.ctx.storage.get('sets')) ?? null;
    const { status, body, save } = libraryRequest(saved, method, input);
    if (save) await this.ctx.storage.put('sets', save);
    return { status, body };
  }
}
