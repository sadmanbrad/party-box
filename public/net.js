// Connection to the room, with automatic reconnects. Phones drop WebSockets
// every time they lock, so this is the part that keeps a party running.
import { useCallback, useEffect, useRef, useState } from './vendor/preact.js';

const PING_EVERY = 15_000;
const SILENCE_LIMIT = 5_000;

function openRoom({ code, hello, onState, onError, onOnline }) {
  let ws = null;
  let stopped = false;
  let failures = 0;
  let retryTimer = null;
  let silenceTimer = null;

  function drop() {
    clearTimeout(retryTimer);
    clearTimeout(silenceTimer);
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onclose = null;
    ws.close();
    ws = null;
  }

  function connect() {
    drop();
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${scheme}://${location.host}/api/ws?room=${code}`);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', ...hello }));
    ws.onmessage = ({ data }) => {
      clearTimeout(silenceTimer);
      if (data === 'pong') return;
      const msg = JSON.parse(data);
      if (msg.t === 'state') {
        failures = 0;
        onOnline(true);
        onState(msg.state);
      } else if (msg.t === 'error') {
        onError(msg);
      }
    };
    ws.onclose = ({ code: reason }) => {
      onOnline(false);
      if (stopped || reason === 4003 || reason === 4004) return;
      retryTimer = setTimeout(connect, Math.min(5000, 400 * 2 ** failures++));
    };
  }

  // A dead connection often looks open. Ping, and reconnect if nothing answers.
  function check() {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send('ping');
      clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => {
        onOnline(false);
        connect();
      }, SILENCE_LIMIT);
    }
  }
  function onVisible() {
    if (document.visibilityState !== 'visible') return;
    if (ws?.readyState === WebSocket.OPEN) check();
    else if (ws?.readyState !== WebSocket.CONNECTING) connect();
  }

  const pinger = setInterval(check, PING_EVERY);
  document.addEventListener('visibilitychange', onVisible);
  connect();

  return {
    send(msg) {
      if (ws?.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify(msg));
      return true;
    },
    close() {
      stopped = true;
      clearInterval(pinger);
      document.removeEventListener('visibilitychange', onVisible);
      drop();
    },
  };
}

/** These mean "you are not in the room", as opposed to "that button did nothing". */
const REFUSED = new Set(['no-room', 'bad-key', 'kicked', 'need-name', 'name-taken', 'name-offline', 'full']);

/**
 * session: { code, hello } to be connected, or null.
 * Returns the latest state, whether we are online, a passing `notice`, and a
 * `refused` error if the room would not have us.
 */
export function useRoom(session) {
  const [state, setState] = useState(null);
  const [online, setOnline] = useState(false);
  const [notice, setNotice] = useState(null);
  const [refused, setRefused] = useState(null);
  const room = useRef(null);

  useEffect(() => {
    setState(null);
    if (!session) return;
    setRefused(null);
    const connection = openRoom({
      ...session,
      onState: setState,
      onOnline: setOnline,
      onError(err) {
        if (!REFUSED.has(err.code)) return setNotice(err.message);
        connection.close();
        setState(null);
        setRefused(err);
      },
    });
    room.current = connection;
    return () => connection.close();
  }, [session]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const send = useCallback((msg) => {
    const sent = room.current?.send(msg) ?? false;
    if (!sent) setNotice('Not connected. Try again in a second.');
    return sent;
  }, []);

  return { state, online, notice, refused, send };
}

/** Stop the display from sleeping while the page is visible, where supported. */
export function useKeepAwake() {
  useEffect(() => {
    const request = () => {
      if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').catch(() => {});
    };
    request();
    document.addEventListener('visibilitychange', request);
    document.addEventListener('click', request, { once: true }); // some phones need a tap first
    return () => {
      document.removeEventListener('visibilitychange', request);
      document.removeEventListener('click', request);
    };
  }, []);
}

export const roomFromUrl = () => cleanCode(new URLSearchParams(location.search).get('room') ?? '');
export const cleanCode = (text) => text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

/** localStorage throws in some private modes; the game should work regardless. */
export const store = {
  get(key) {
    try { return localStorage.getItem(`box-party:${key}`); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(`box-party:${key}`, value); } catch { /* not remembered */ }
  },
};
