// Cloudflare: the single Library (a Durable Object) that keeps the host's
// prompts and guards the host password.
import { DurableObject } from 'cloudflare:workers';
import { libraryRequest } from './library.js';
import { judgeAttempt, samePassword } from './password.js';

export class Library extends DurableObject {
  async request(method, input) {
    const saved = (await this.ctx.storage.get('library')) ?? null;
    const { status, body, save } = libraryRequest(saved, method, input);
    if (save) await this.ctx.storage.put('library', save);
    return { status, body };
  }

  /** Returns null if the password is right, or { status, error }. */
  async refuse(password) {
    const right = await samePassword(this.env.HOST_PASSWORD, password);
    const before = (await this.ctx.storage.get('failures')) ?? [];
    const { failures, refusal } = judgeAttempt(right, before);
    if (before.length || failures.length) await this.ctx.storage.put('failures', failures);
    return refusal;
  }
}
