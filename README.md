<p align="center"><img src="art/mascot.png" width="180" alt="OpenCities logo: a beaver in a hard hat holding the earth"></p>

# OpenCities

**Build your city in 3D, together.**

OpenCities is a **100% open-source** 3D map of real cities and national parks. All of the code and city data is here. You can add to it with the AI you already use, and use any city in your own project for free.

**See it live: [opencities.dev](https://opencities.dev)**

![Downtown San Francisco on OpenCities](docs/san-francisco.jpg)

## Add to the map

Paste this into Claude Code, Codex, Antigravity, Grok Build or any coding agent:

```text
Help me contribute to OpenCities, an open-source 3D map of real cities.
Fork and clone https://github.com/william-wei-zhu/opencities, read AGENTS.md, and run npm install.
Then ask me what I want to add: a city or national park, an area, a building, a business, or a better look.
```

[opencities.dev](https://opencities.dev) writes a more specific prompt for you. Click any building there to get one for that building.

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

There is no key and no sign-up. You can also download the plain JSON from `https://opencities.dev/places/us/chicago/`.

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
- Many heights in Chicago, Washington, San Francisco and Scottsdale were measured by public laser scans. The rest come from the map or are estimated.
- Window patterns and most wall colors are typical of each place, not a record of each building.
- A fact counts as checked only when a contributor added its source and date.

## Licenses

The code is [MIT](LICENSE). The city data is mostly [ODbL](DATA-LICENSE.md): credit OpenStreetMap and OpenCities, and share improvements to the data under the same license. Keep the credit line that the viewer shows.
