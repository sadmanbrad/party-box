// The host password: needed to create a room, which is what makes you the host.
// It is never stored by the game. It comes from the HOST_PASSWORD setting.
const MAX_FAILURES = 20;
const FAILURE_WINDOW_MS = 10 * 60 * 1000;

/** Compares hashes, so how long it takes says nothing about how close a guess was. */
export async function samePassword(expected, given) {
  if (typeof given !== 'string' || !given.trim()) return false;
  const hash = async (text) => String(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text.trim()))));
  return (await hash(expected)) === (await hash(given));
}

/**
 * Judge one attempt. `failures` are the times of recent wrong ones; store the
 * returned list for next time. `refusal` is { status, error }, or null if they may in.
 */
export function judgeAttempt(right, failures, now = Date.now()) {
  const recent = failures.filter((t) => now - t < FAILURE_WINDOW_MS);
  if (recent.length >= MAX_FAILURES) {
    return { failures: recent, refusal: { status: 429, error: 'Too many wrong passwords. Try again in 10 minutes.' } };
  }
  if (right) return { failures: [], refusal: null };
  return { failures: [...recent, now], refusal: { status: 403, error: "That's not the host password." } };
}
