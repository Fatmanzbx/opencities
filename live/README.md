# OpenCities live

A small server that lets people who roam the same map see each other's avatars and send an emoji. It runs on Cloudflare's free plan, with [PartyServer](https://github.com/cloudflare/partykit) and Durable Objects.

- **One room for each map**, such as `us/new-york`, for up to 50 people, so friends in the same city always meet. Whoever comes next roams alone until someone leaves.
- **At most 2 avatars from one browser**, on all maps together. Each browser makes a random id the first time it connects, keeps it on the device and sends it along. So a whole classroom on one Wi-Fi gets in.
- **At most 100 people from one internet address**, on all maps together, and 60 joins a minute. This only stops a flood, because anyone can make up a new id. A browser that sends no id is counted with its address only.
- **What it passes on:** an avatar, a spot in the 3D city, how someone gets around, the number of a name from a fixed list, and one emoji from another. `src/rules.ts` checks every message. Nothing anyone typed can get through. Keep it that way.
- **How many people are there:** a plain request to `/` answers with a number for each map that has people. The maps report to one counter, and the site asks it through `/api/here`, which everybody shares for 30 seconds.
- **What it keeps:** someone's last spot stays with their connection, and is gone when they leave. To count the people from one address, it keeps random ids under a short code made from the address, which hundreds of addresses share, and deletes them when they leave. It counts the avatars of one browser the same way, under a code made from the id that the browser sent. The id itself is kept nowhere, and it never goes on to the room or to other people. It also keeps how many people are on each map, which is only a number.
- **When it is down or over its daily limit,** the site works as usual, without other people.

## Run it

`npm run live` starts it at `ws://localhost:8787`. Start the site beside it with `NEXT_PUBLIC_LIVE_URL=ws://localhost:8787 npm run dev`, and open a city in two windows. `npm run crowd -w opencities-live -- us/new-york 11` adds 11 pretend people.

## Use it on your own site

It is off until you set it up, so forks connect to nothing.

1. Put your site's address in `ORIGINS` in `wrangler.jsonc`.
2. Run `npx wrangler login`, then `npm run deploy -w opencities-live`.
3. Set `NEXT_PUBLIC_LIVE_URL` to the address it prints, starting with `wss://`, and build the site again.

To turn it off, remove that variable and build again.
