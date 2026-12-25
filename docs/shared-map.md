# One shared map: from two cities to the whole Earth

**Status:** a plan, written in December 2026. Nothing here is built yet, and each stage starts only when a maintainer says so. How cities join today is under "Connecting two places" in [BUILDING.md](../BUILDING.md).

## Context

Each city is its own square map laid over the next. That works for pairs. Philadelphia to New York (135 km) would take about 25 overlapping maps, with every overlap stored twice, seams in the water, and no way to zoom out. The Earth would be impossible.

**Goal:** one map of the Earth. Zoom out to the globe, zoom in anywhere, and walk between any two places. Detailed cities sit on top of a light map that is everywhere.

## Six rules that keep it ready for the globe

Every stage follows these, starting with the first two cities.

1. **A tile knows where it is on Earth,** never how far it is from a city. It uses the standard web map grid, so every spot has one fixed tile. (The grid stops at 85 degrees north and south, which leaves out only the poles.)
2. **Everything is drawn relative to the camera.** One flat projection from Philadelphia already stretches New York by 1.2%, and our tree format overflows past 16 km. Close up the ground is treated as flat. Far out, the same tiles bend around the globe.
3. **Levels of detail, like steps on a ladder.** Full detail nearby, then simpler tiles, up to one picture of the Earth. Memory depends on what is in view, not on how much exists.
4. **Tiles may be missing.** The viewer then shows the simpler tile above. So any area can be filled in at any time, in any order, with no list of neighbors.
5. **Build only what changed.** Adding a building remakes the few tiles it touches, never the whole map.
6. **The repo holds what people make; storage holds what machines make.** `places/` stays the source for cities, landmarks, facts and certificates. Generated tiles live in separate file storage.

## Where the map comes from

| Layer | Source | Where |
| --- | --- | --- |
| Detailed cities | `places/`, built and checked by people as today | Where someone built one |
| Light map: land, water, roads, plain buildings | OpenStreetMap downloads, then a whole-planet tile file | Everywhere |
| Terrain | The open terrain tiles we use now | Everywhere |
| Photos | National aerial photos where open, satellite pictures elsewhere | Everywhere, sharper in some countries |

Where a city exists, it replaces the light map inside its real border.

**To check before relying on them:** the license, size and update schedule of a planet tile file and of worldwide satellite pictures. Google, Apple and Bing are never used.

## Stages

### Stage 1. Philadelphia and Camden on shared tiles

- **Build:** `site/scripts/tiles.mjs` cuts both places into tiles, remaking only those whose source changed. Reuse `cut` (`engine/squares.ts`), `ownerOf` (`engine/beside.ts`, the real border decides), clipping (`builder/shapes.mjs`) and `photosFor` (`builder/ground.mjs`). Roads, water and green areas are cut too; today they load whole.
- **Draw:** `engine/world.ts` picks tiles by distance and view, on top of `stream()` in `engine/tiles.ts`, which already has a memory budget and retries.
- **Edges:** neighboring tiles share the same corners and heights above the sea, so no cracks show. Photos get one color correction for the region, which should remove the shade change in the river.
- **Move over** what is measured from a city's center today: camera limits, tapping, collisions, traffic, lamps, shadows, small map, credits and search (`view.ts`, `build.ts`, `detail.ts`, `explore/`).
- **Kept:** building colors, page addresses, `?building=` links, and names that change at the real border. Other cities keep today's path until stage 4.

### Stage 2. Philadelphia to New York

- The light map first, for a band about 16 km wide, from New Jersey, Pennsylvania and New York downloads.
- New York joins with its landmarks unchanged.
- Then Trenton, Princeton and Newark in detail, one at a time, through the usual steps and checks.
- **Move tiles to file storage here,** before the band is added to anything.

### Stage 3. Regions join up

- The light map grows by state and country, using the same command.
- Tiles are remade automatically when a contribution is merged.
- Contributors can fill in any town, and it appears in place with no setup.

### Stage 4. The globe

- Move all remaining places to shared tiles, and retire the old path and the joining maps.
- Zoom out from any street to the whole Earth. The light map covers every country.
- Detailed areas keep growing where people build them. The whole Earth in full detail is not the goal.

## Rough size

From today's places, as a guide only:

| Area | Size at Camden's detail (about 0.12 MB per square km) |
| --- | --- |
| Philadelphia to New York band, about 2,200 square km | About 0.3 GB, less for light tiles |
| All land on Earth, 149 million square km | About 18,000 GB |

The repo's `places/` folder is 0.28 GB now. So full detail everywhere is out of reach, the light map has to be much smaller, and storage will cost money at some point. In stage 2 we measure 10 km of light tiles and work out the real cost before building more.

## What each stage must pass

- **Looks:** no worse than the live site at the opening view, from above, at street level, at sunset and at night. This is the main risk in stage 1, because our earlier test with tiled photos lost woods and sharpness.
- **Speed:** opens in 2 s, freezes 0.2 s at most, 250 MB of shapes, 150 MB for the page, 2.5 MB to open. Memory stays level on a long flight.
- **Travel:** all crossings and bridge drives pass, starting where a visitor starts.
- **Tests:** tile edges match, every building is in one full-detail tile, colors match, and a missing tile shows the simpler one.
- **Globe rules:** the same code draws a test tile south of the equator, one across the date line, and one in the far north.
- **People:** a maintainer tries each stage locally, in an ordinary browser and on a phone, before it is published.

## When to stop and ask

- A limit can't be met, or a city looks worse.
- Something would cost money, such as file storage.
- The way contributors add places would have to change.
- A data source's license is unclear.
