// Plays over real WebSockets. Starts the Node server itself, or tests a running
// one:  SITE=http://localhost:8787 npm test   (e.g. for `npm run dev:cloudflare`)
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

let site = process.env.SITE;
let server;
const open = [];

before(async () => {
  if (site) return;
  server = spawn(process.execPath, ['src/server.js'], { env: { ...process.env, PORT: '0' } });
  site = await new Promise((resolve, reject) => {
    server.stdout.on('data', (out) => resolve(String(out).match(/http:\S+/)[0]));
    server.stderr.on('data', (err) => reject(new Error(String(err))));
  });
});
after(() => {
  for (const ws of open) ws.close();
  server?.kill();
});

/** A client that remembers messages, so nothing is missed between awaits. */
async function connect(code, hello) {
  const ws = new WebSocket(`${site.replace('http', 'ws')}/api/ws?room=${code}`);
  open.push(ws);
  const client = { state: null, error: null, closed: null, send: (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)), ws };
  client.until = async (check, what) => {
    for (let i = 0; i < 200; i++) {
      if (check(client)) return client;
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.fail(`timed out waiting until ${what}`);
  };
  ws.onmessage = ({ data }) => {
    if (data === 'pong') return (client.pong = true);
    const msg = JSON.parse(data);
    if (msg.t === 'state') client.state = msg.state;
    else client.error = msg;
  };
  ws.onclose = (e) => { client.closed = e.code; };
  ws.onopen = () => client.send({ t: 'hello', ...hello });
  return client;
}
const newRoom = async () => (await fetch(`${site}/api/rooms`, { method: 'POST' })).json();
const player = (code, name) => connect(code, { role: 'player', name, token: `${name}-token`.padEnd(20, '.') });

test('pages, QR code and 404s', async () => {
  for (const path of ['/', '/host', '/screen', '/player.js', '/vendor/preact.js', '/minigames/level.js']) {
    assert.equal((await fetch(site + path)).status, 200, path);
  }
  assert.match(await (await fetch(`${site}/api/qr?room=BCDF`)).text(), /^<svg/);
  assert.equal((await fetch(`${site}/api/qr?room=nope!`)).status, 404);
  assert.equal((await fetch(`${site}/..%2fpackage.json`)).status, 404);
});

test('a round over the network, with a dropped phone, a wrong key and a kick', async () => {
  const { code, hostKey } = await newRoom();
  const host = await connect(code, { role: 'host', key: hostKey });
  const screen = await connect(code, { role: 'screen' });
  const ann = await player(code, 'Ann');
  let bob = await player(code, 'Bob');
  await screen.until((c) => c.state?.players.length === 2, 'both players are on screen');

  const intruder = await connect(code, { role: 'host', key: 'guess' });
  await intruder.until((c) => c.error?.code === 'bad-key', 'the wrong key is refused');
  ann.send({ t: 'adjustScore', playerId: ann.state.you, delta: 999 });

  host.send({ t: 'startRound', gameId: 'sucks', hotSeat: ann.state.you });
  await bob.until((c) => c.state.phase === 'round', 'the round starts');
  const bobId = bob.state.you;
  bob.ws.close();
  await screen.until((c) => c.state.players.some((p) => !p.online), 'Bob shows as away');
  bob = await player(code, 'Bob');
  await bob.until((c) => c.state?.you === bobId, 'Bob gets his seat back');
  bob.send({ t: 'submit', text: 'Soup shoes' });
  await host.until((c) => c.state.round.queue?.length === 1, 'the entry reaches the host');
  host.send({ t: 'startPlay' });
  await screen.until((c) => c.state.round.current?.text === 'Soup shoes', 'the entry is on screen');
  host.send({ t: 'verdict', entryId: host.state.round.current.id, buy: true });
  await ann.until((c) => c.state.players.find((p) => p.id === c.state.you).score === 100, 'Ann is paid, and only that');

  bob.send('ping');
  await bob.until((c) => c.pong, 'heartbeat is answered');
  host.send({ t: 'kick', playerId: bobId });
  await bob.until((c) => c.closed === 4003, 'Bob is disconnected');
  await screen.until((c) => c.state.players.length === 1, 'Bob is gone');
});

test('a room that does not exist says so', async () => {
  const lost = await connect('AAAA', { role: 'screen' }); // codes never contain vowels
  await lost.until((c) => c.error?.code === 'no-room', 'the error arrives');
});
