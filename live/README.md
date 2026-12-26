# OpenCities live

A small server that lets people who roam the same map see each other's avatars and send an emoji. It runs on Cloudflare's free plan, with [PartyServer](https://github.com/cloudflare/partykit) and Durable Objects.

- **One room for each map**, such as `us/new-york`, for up to 40 people. The next person goes to a second room. At most 5 of them come from one internet address, so nobody can fill a room alone, and an address can join 60 times a minute.
- **What it passes on:** an avatar, a spot in the 3D city, how someone gets around, and one emoji from a fixed list. `src/rules.ts` checks every message. There are no names, and nothing anyone typed can get through. Keep it that way.
- **What it keeps:** nothing. Someone's last spot stays with their connection and is gone when they leave.
- **When it is down or over its daily limit,** the site works as usual, without other people.

## Run it

`npm run live` starts it at `ws://localhost:8787`. Start the site beside it with `NEXT_PUBLIC_LIVE_URL=ws://localhost:8787 npm run dev`, and open a city in two windows. `npm run crowd -w opencities-live -- us/new-york 11` adds 11 pretend people.

## Use it on your own site

It is off until you set it up, so forks connect to nothing.

1. Put your site's address in `ORIGINS` in `wrangler.jsonc`.
2. Run `npx wrangler login`, then `npm run deploy -w opencities-live`.
3. Set `NEXT_PUBLIC_LIVE_URL` to the address it prints, starting with `wss://`, and build the site again.

To turn it off, remove that variable and build again.
