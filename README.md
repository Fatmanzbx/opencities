<p align="center"><img src="site/public/brand/logo-large.webp" width="180" alt="OpenCities logo: a tower of the Brooklyn Bridge against a clear sky"></p>

# OpenCities

**Build our cities in 3D, together.**

OpenCities is a **100% open-source** 3D map of real cities and national parks. All of the code and city data is here. You can add to it with the AI you already use, and use any city in your own project for free.

**See it live: [opencities.dev](https://opencities.dev)**. Pick an avatar and roam around any city, on foot or in a car that can jump.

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

Or click any building on [opencities.dev](https://opencities.dev) to get a prompt for that building.

You can add:

- **A city, town or national park** in any country, built from open map data with one command
- **An area**, such as a campus, park or downtown
- **A building**, with its real shape and sourced facts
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
```

## What is accurate, and what isn't yet

- Outlines, streets and water come from OpenStreetMap.
- Many heights in Boston, Chicago, Washington, San Francisco, Scottsdale and Seattle were measured by public laser scans. Most in New York are recorded on the map or by the city. The rest come from the map or are estimated.
- Window patterns and most wall colors are typical of each place, not a record of each building.
- A fact counts as checked only when a contributor added its source and date.

## Learn and improve

[BUILDING.md](BUILDING.md) has what we have learned about building 3D places, the current limits, and ideas worth trying.

## Contributors

[Everyone who has built OpenCities, and what they added](https://opencities.dev/contributors). The page updates itself when a pull request is merged, and each person gets a certificate to share for each place they add.

## Licenses

The code is [MIT](LICENSE). The city data is mostly [ODbL](DATA-LICENSE.md): credit OpenStreetMap and OpenCities, and share improvements to the data under the same license. Keep the credit line that the viewer shows.
