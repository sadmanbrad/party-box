# Box Party

A game show for parties. Guests play on their phones, a TV shows the action, and
a host runs the show: picks the minigame and the hot seat for each round, judges
the answers, and can fix scores or remove players.

| Page | For |
|---|---|
| `/` | Players (the QR code leads here) |
| `/host` | The host |
| `/screen` | The TV |

**To put it online, see [HOSTING.md](HOSTING.md).**

## Minigames

- **Get on my level.** Everyone writes something that fits a topic. For each one,
  the host secretly picks a level from 1 to 10 and the hot seat tries to match it.
  Exact is 100 points, minus 20 for each level off.
- **This sucks, prove me wrong.** Everyone writes a terrible household object. The
  hot seat pitches each one out loud. Buy is 100 points, pass is 0.

Topics are in `src/minigames/level.js`; the host can also type their own.

## Run it on your PC

Needs [Node.js](https://nodejs.org) 22 or newer.

```powershell
npm.cmd install
```

```powershell
npm.cmd run dev
```

Open <http://localhost:8787/host>. To rehearse alone, fill the room with bots
(use your room code, and how many you want):

```powershell
npm.cmd run bots -- ABCD 6
```

`npm.cmd test` runs the tests.

## How it fits together

There is no build step: `public/` is served as is.

- `src/engine.js`: players, scores, rounds, and what each viewer may see
- `src/minigames/`: the rules of each minigame
- `src/room-core.js`: connections and messages
- `src/server.js` runs it on Node (your PC, Render); `src/worker.js` and
  `src/room.js` run it on Cloudflare
- `public/minigames/`: what the phone, host and TV show for each minigame

To add a minigame, follow the steps at the top of `src/minigames/index.js`.
