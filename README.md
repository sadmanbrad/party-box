# Box Party

A game show for parties of up to 8 players. Guests play on their phones, a TV shows the action, and
a host runs the show: picks the category and the hot seat for each round, judges
the answers, and can fix scores or remove players.

| Page | For |
|---|---|
| `/` | Players (the QR code leads here) |
| `/host` | The host |
| `/screen` | The TV |

**To put it online, see [HOSTING.md](HOSTING.md).**

## Prompt categories

Each round plays one category, with prompts the host prepared. The host makes both
on the host page, under **Your prompts**. They are saved on the server and shared by
every room, so they are there for the next party.

A category is played in one of two ways:

- **Match the host.** The host secretly rates each prompt from 1 to 10 and the hot
  seat tries to pick the same number. Exact is 100 points, minus 20 for each number
  off. *Get on my level* works like this.
- **Convince the host.** The hot seat performs each prompt out loud and the host says
  yes (100 points) or no. The category names both buttons. *This sucks, prove me
  wrong* works like this.

**Levels.** Prompts are grouped in sets, each with a level from 1 to 5. A category
starts at level 1 and goes up one each time it is played, which suggests harder sets
and pays 50% more per level (100, 150, 200, 250, 300). A new game starts over at level 1.

## Run it on your PC

Needs [Node.js](https://nodejs.org) 22 or newer.

```powershell
npm.cmd install
```

```powershell
npm.cmd run dev
```

Open <http://localhost:8787/host>. There is no host password on your PC unless you
set `HOST_PASSWORD`; leave the field empty. To rehearse alone, fill the room with bots
(use your room code, and how many you want):

```powershell
npm.cmd run bots -- ABCD 6
```

`npm.cmd test` runs the tests.

## How it fits together

There is no build step: `public/` is served as is.

- `src/engine.js`: players, scores, rounds, and what each viewer may see
- `src/rules/`: the ways to play a category
- `src/library.js`: the host's saved categories and prompts
- `src/password.js`: the host password
- `src/room-core.js`: connections and messages
- `src/server.js` runs it on Node (your PC, prompts in `data/`); `src/worker.js`,
  `src/room.js` and `src/library-store.js` run it on Cloudflare
- `public/rules/`: what the phone, host and TV show for each way to play

To add a new way to play, follow the steps at the top of `src/rules/index.js`.
