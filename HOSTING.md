# Putting Box Party on the internet

The game runs on Cloudflare Workers, on the free plan. It never sleeps, and scores
survive a restart. Cloudflare builds it from GitHub, so you don't need Node.js or
npm on your PC.

## Deploy

1. In the [Cloudflare dashboard](https://dash.cloudflare.com), open **Workers & Pages** and select **Create application**.
2. Select **GitHub**, then the `party-box` repository.
3. Check these settings, then select **Save and Deploy**:

   | Setting | Value |
   |---|---|
   | Project name | `party-box` (must match `name` in `wrangler.jsonc`) |
   | Branch | `main` |
   | Build command | leave empty |
   | Deploy command | `npx wrangler deploy` (the default; it runs on Cloudflare) |
   | Root directory | leave as is |

4. When the build finishes, the address is `https://party-box.<you>.workers.dev`.

After that, every push to `main` deploys itself. A deploy during a party makes
everyone reconnect for a moment, but scores are kept.

To deploy from your PC instead (needs [Node.js](https://nodejs.org)), run
`npm.cmd install`, `npx.cmd wrangler login`, then `npm.cmd run deploy:cloudflare`.

The free plan allows 100,000 requests a day, and 20 WebSocket messages count as
one request, so a party uses a tiny part of it. If you ever did hit the limit,
the game would stop until midnight UTC; you would not be charged.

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
