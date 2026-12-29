# Box Party

A game show for parties of up to 8 players. Guests play on their phones, a TV shows the action, and
a host runs the show: picks the minigame and the hot seat for each round, judges
the answers, and can fix scores or remove players.

| Page | For |
|---|---|
| `/` | Players (the QR code leads here) |
| `/host` | The host |
| `/screen` | The TV |

**To put it online, see [HOSTING.md](HOSTING.md).**

## Minigames

- **Get on my level.** For each thing on a list, the host secretly picks a number
  from 1 to 10 and the hot seat tries to match it. Exact is 100 points, minus 20
  for each number off.
- **This sucks, prove me wrong.** The hot seat pitches terrible household objects
  out loud. Buy is 100 points, pass is 0.

**Prompts.** The host prepares them on the host page under **Your prompts**. They are
saved on the server and shared by every room, so they are there for the next party.
Anyone who opens `/host` can see and change them.

**Levels.** Each prompt set has a level from 1 to 5. A minigame starts at level 1 and
goes up one each time it is played, which suggests harder sets and pays 50% more
per level (100, 150, 200, 250, 300). A new game starts over at level 1.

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
- `src/library.js`: the host's saved prompts
- `src/room-core.js`: connections and messages
- `src/server.js` runs it on Node (your PC, prompts in `data/`); `src/worker.js`,
  `src/room.js` and `src/library-store.js` run it on Cloudflare
- `public/minigames/`: what the phone, host and TV show for each minigame

To add a minigame, follow the steps at the top of `src/minigames/index.js`.
