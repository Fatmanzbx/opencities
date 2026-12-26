<p align="center"><img src="site/public/brand/logo-large.webp" width="180" alt="OpenCities logo: a tower of the Brooklyn Bridge against a clear sky"></p>

# OpenCities

**Build our cities in 3D, together.**

OpenCities is a **100% open-source** 3D map of real cities and national parks. All of the code and city data is here. You can add to it with the AI you already use, and use any city in your own project for free.

**See it live: [opencities.dev](https://opencities.dev)**. Pick an avatar and roam around any city, on foot, in a car that can jump, or on a magic carpet. Meet other people who are roaming the same city, and greet them with an emoji. Fly to a city's top five landmarks to earn its badge and a stamp in your passport. The site speaks 19 languages.

![The OpenCities home page, with Midtown Manhattan in 3D](docs/home.jpg)

## Contribute to the map

Paste this into Claude Code, Codex, Antigravity, Grok Build or any coding agent:

```text
Help me contribute to OpenCities, an open-source 3D map of real cities.

Fork and clone https://github.com/william-wei-zhu/opencities, then read AGENTS.md and follow it.

Ask me which one I want to do, and suggest a few ideas for each:
1. Add a new place: major cities or national parks missing from the map.
2. Improve a place already on the map: buildings or attractions that need help.

Show me the result before you open a pull request.
```

Every new place follows [the same rules](AGENTS.md#the-rules-for-every-new-place): it has a real position on Earth, stays light and fast, lines up with its neighbors, and lists its five best-known landmarks, which become a tour on the site. That is how all the cities can one day join into [one map of the Earth](docs/shared-map.md).

Or click any building on [opencities.dev](https://opencities.dev) to get a prompt for that building.

You can add:

- **A city, town or national park** anywhere in the world, built from open map data with one command
- **An area**, such as a campus, park or downtown
- **A building**, with its real shape and height. Its history and facts come live from Exa, so you don't have to write them
- **A business**, with its website, address and hours
- **The look** of every city, such as water, trees, light and windows

## Use a city in your project

```html
<div id="city" style="height: 500px"></div>
<script type="module">
  import { mountCity } from "https://opencities.dev/opencities.js";
  mountCity("#city", { place: "us/chicago" });
</script>
```

There is no key and no sign-up.

- **Every place and its id:** `https://opencities.dev/places/index.json`
- **Controls:** pass `onReady: (city) => {}` to get `zoom`, `turn`, `tilt`, `reset`, `goTo([lat, lon])`, `select(buildingId)`, `weather("snow")` and `time("night")`. Pass `onPick: (picked) => {}` to know what someone clicked. `mountCity` returns a function that removes the city.
- **Plain data:** `place.json`, `scene.json`, `facts.json` and `edits.json` in `https://opencities.dev/places/us/chicago/`. [AGENTS.md](AGENTS.md) explains the formats.
- **Credit:** keep the credit line in the corner of the map, and share improvements to the city data under the same license.

To let your agent search the map, paste this:

```text
Add the OpenCities MCP server to your own settings: https://opencities.dev/api/mcp
It is remote, streamable HTTP, needs no key and is read-only. Then call list_places.
```

## Run it yourself

You need Node 22 or later.

```sh
git clone https://github.com/william-wei-zhu/opencities
cd opencities
npm install
npm run dev                               # http://localhost:3517
npm run new -- "Hanover, New Hampshire"   # build a place
npm run check                             # check places before a pull request
npm test
npm run speed -- us/hanover               # print how fast a place loads, with the site running
```

Your copy works without other people in it. To let visitors see each other, run the small open-source server in [live/](live/README.md), which fits Cloudflare's free plan. Visitors can choose to stay private, and nobody can type a message.

## What is accurate, and what isn't yet

- Outlines, streets and water come from OpenStreetMap.
- Many heights in Boston, Chicago, Washington, San Francisco, Scottsdale and Seattle were measured by public laser scans. Most in New York are recorded on the map or by the city. The rest come from the map or are estimated.
- Window patterns and most wall colors are typical of each place, not a record of each building.
- What you read about a building is found live on the web by Exa, with links to its sources, so it may contain mistakes. A fact counts as checked only when a contributor added its source and date.

## Keep every place fast

Every city and park uses the same viewer, so these rules apply to all of them:

- **Show the first view first.** A map is cut into squares. The ones in view load first, the rest follow, and nothing off screen is drawn. This happens by itself for every place.
- **Stay within the limits.** On a phone, a place opens in about 2 seconds without freezing, and takes at most 250 MB of graphics memory and 150 MB of page memory. `npm run speed -- fr/paris` measures it, and `npm run check` refuses a place that takes too much graphics memory.
- **Never trade looks for speed.** Pictures before and after a speed change must match.
- **Keep the whole place light.** Its map, photos and trees add up to at most 10 MB. `npm run check` measures it.
- **Add as much detail as you like.** People see it up close, and a simple version from far away. Add a landmark with `npm run landmark`, which makes a light shape for the map and a detailed one that waits until someone comes near.
- **Store each corner once.** Buildings, bridges and landmarks share the corners of their walls and roofs, which takes about a quarter less memory. `npm test` checks this.
- **Test the biggest places.** After changing the viewer, measure Paris and London and compare them with the version before.

[BUILDING.md](BUILDING.md#speed) explains how.

## Learn and improve

[BUILDING.md](BUILDING.md) has what we have learned about building 3D places, the current limits, and ideas worth trying.

## Contributors

[Everyone who has built OpenCities, and what they added](https://opencities.dev/contributors). The [leaderboard](https://opencities.dev/contributors/leaderboard) ranks them by places added. The page updates itself when a pull request is merged, and each pull request gets its own certificate to share.

## Licenses

The code is [MIT](LICENSE). The city data is mostly [ODbL](DATA-LICENSE.md): credit OpenStreetMap and OpenCities, and share improvements to the data under the same license. Keep the credit line that the viewer shows.
