# Putting Box Party on the internet

Two free options, both ready to go. The game is the same on either.

| | Render | Cloudflare Workers |
|---|---|---|
| How you deploy | Connect the GitHub repo once; every push goes live | Run one command on your PC |
| Before the party | Sleeps after 15 minutes without visitors; the next visit takes about a minute to load | Never sleeps |
| If the server restarts mid-game | The game is lost | The game carries on |
| Address | `https://box-party-xxxx.onrender.com` | `https://box-party.<you>.workers.dev` |

**Recommendation: Cloudflare for party night**, because a restart can't wipe the
scoreboard. Render is the simplest to keep updated, and is fine if you accept a
small risk: they say free services may be restarted at any time.

You need [Node.js](https://nodejs.org) (LTS) on your PC for Cloudflare and for
running the game locally. You don't need it to deploy on Render.

## Option A: Render

1. Sign up at <https://render.com> with your GitHub account.
2. Choose **New > Blueprint** and pick the `party-box` repository.
   Render reads [`render.yaml`](render.yaml), which asks for one free web service.
3. Approve it and wait for the first deploy. The address is at the top of the service page.

After that, every push to `main` deploys itself. **Don't push during a party:** a
deploy restarts the server and ends the game.

Open the site a few minutes before guests arrive so it is awake. While any phone
or the big screen is connected, the game's heartbeat keeps it awake.

## Option B: Cloudflare Workers

1. Create a free account at <https://dash.cloudflare.com/sign-up>.
2. In this folder, run:

   ```powershell
   npm.cmd install
   ```

   ```powershell
   npx.cmd wrangler login
   ```

   ```powershell
   npm.cmd run deploy:cloudflare
   ```

3. The first deploy asks you to pick a `workers.dev` name, then prints the address.

Run the last command again whenever you change something.

The free plan allows 100,000 requests a day, and 20 WebSocket messages count as
one request, so a party uses a tiny part of it. If you ever did hit the limit,
the game would stop until midnight UTC; you would not be charged.

(`npm.cmd` rather than `npm` avoids PowerShell's "running scripts is disabled" error.)

## On the night

1. Open `/host` on your phone or laptop and tap **Create a room**.
   **Bookmark that page:** the address contains your private host key. Anyone who
   has the full link is the host, so don't share it or put it on the TV.
2. On the computer connected to the TV, open `/screen` and enter the room code.
   Press F11 for full screen.
3. Guests scan the QR code. Nothing to install.

If a phone locks or loses signal, it reconnects by itself with its score. If
someone switches phones, they join with the same name and tap "Yes, that's me".
Rooms are deleted after a day without use.
