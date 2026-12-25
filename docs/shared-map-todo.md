# Shared map groundwork: what is left to do

Handoff notes from December 25, 2026, for the next session. Delete this file when the work is done.

**State:** only research is finished. No code, place or other document has changed, and `docs/shared-map.md` still needs all three updates below.

## What William asked for

- Prepare the current places so they are ready for the plan in [shared-map.md](shared-map.md). The site must look and work the same.
- No Philadelphia to New York build-out, nothing that costs money, and no new file storage. William will set up storage himself on his desktop.
- The aim for later: fly, walk or drag from one city to the next, such as Washington DC to Baltimore, without switching maps.

## To do

### 1. Update `docs/shared-map.md`

- [ ] **Say what happens now.** The work for now is preparing the current places. Connecting regions such as Philadelphia to New York comes later, and nothing is built out or paid for until William decides.
- [ ] **Add "Storage and hosting".** Code and each city's source "recipes" stay in GitHub, the app stays on Vercel, and generated map files go in a public Cloudflare R2 bucket under the same license. Use the checked figures below.
- [ ] **Add "Detailed buildings", as a plan only.** Each building gets a simple version seen from far away and a detailed one that loads up close. Add a detail budget per building, such as a most number of triangles, and a check on every pull request that flags a building over it. Fit it to rule 3 (the ladder of detail) and the speed limits.

### 2. Put the current places on one world grid

- [ ] `cut` in `packages/opencities/src/engine/squares.ts` divides each city by distance from its own center, with names such as `8000_0_-1`. That breaks rule 1 of the plan.
- [ ] Idea, not tried: divide by standard web map tiles and name squares `zoom_x_y`. Zoom 13 to 16 is close to today's sizes at Philadelphia's latitude, and 17 for streamed places. `cut` would need the place's `center`.
- [ ] Callers to change: `engine/view.ts`, `src/weight.mjs`, `site/scripts/prepare.mjs` and the tests. `validPlan` in `view.ts` already accepts names in that form.
- [ ] Test that Philadelphia and Camden give a shared spot the same tile, and test spots south of the equator, across the date line and in the far north. `tests/squares.test.mjs` already proves that squares draw the same shapes as the whole map.

### 3. Settle heights above the sea

Maps can only join if their heights count from the same zero.

- [ ] Chicago, Washington and Mexico City have no `hills`, so their ground is drawn at 0. Mexico City is really over 2,200 m up. The builder drops ground heights when relief is under 25 m (`builder/ground.mjs`), and the elevation is lost with them.
- [ ] Vancouver, San Francisco and Scottsdale have `hills` without `low`, which the viewer reads as sea level. Check whether that is true for each.
- [ ] The other 18 places record `low`.
- [ ] Decide where a flat place keeps its elevation. Don't edit `scene.json` by hand, and don't rebuild Chicago, San Francisco, Scottsdale, Vancouver or Washington with `npm run new`.

### 4. Update the contributor docs

- [ ] Say in `AGENTS.md` and `BUILDING.md` how to add a place so that it stays ready, and add a check for it to `npm run check` where possible.

### 5. Check and show

- [ ] Run `npm test`, `npm run check`, `npm run neighbors`, `npm run build` and `npm run typecheck -w site`. None has been run in this work yet.
- [ ] Compare pictures and `npm run speed` before and after. There is no "before" speed yet: the page crashed twice in the cloud session, which has no graphics card. The cause wasn't found.

## Checked figures

All read on December 25, 2026.

| What | Figure | Source |
| --- | --- | --- |
| GitHub repo size | Ideally under 1 GB, and under 5 GB strongly recommended | [GitHub](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) |
| GitHub file size | Warns above 50 MiB, blocks above 100 MiB | Same page |
| Vercel free plan | 100 GB of data transfer and 1,000,000 CDN requests a month | [Vercel](https://vercel.com/docs/plans/hobby) |
| R2 free amount, each month | 10 GB stored, 1 million writes (Class A), 10 million reads (Class B) | [Cloudflare](https://developers.cloudflare.com/r2/pricing/) |
| R2 storage after that | $0.0185 per GB-month for subscriptions from January 1, 2027. Earlier ones pay $0.015 until March 15, 2027, then $0.0185 | Same page |
| R2 operations after that | $4.50 per million writes, $0.36 per million reads | Same page |
| R2 downloads (egress) | Free | Same page |
| Google Cloud Storage downloads | $0.12 per GiB for the first 10 TiB a month to most of the world. Australia is $0.19, and China $0.23 for the first TiB | [Google Cloud](https://cloud.google.com/storage/pricing) |
| Google Cloud Storage free amount, each month | 5 GB stored, 5,000 writes, 50,000 reads and 100 GB of downloads, in three US regions only | [Google Cloud](https://docs.cloud.google.com/free/docs/free-cloud-features) |
| Firebase Storage | Needs the pay-as-you-go plan. New buckets have the same free amounts, then Google Cloud Storage prices | [Firebase](https://firebase.google.com/pricing) |

- **Added to what was said on the call:** Google's free amount includes 100 GB of downloads a month.
- **R2 needs a custom domain for the live site.** Its `r2.dev` address is limited in speed and [meant only for development](https://developers.cloudflare.com/r2/buckets/public-buckets/). By default only some file types are cached, so map files need a cache rule.
- **Sizes today:** `places/` is 288 MB, and the files prepared for the site are 443 MB. A place may download up to 10 MB, so 100 GB is about 10,000 openings of a place at that limit.

## Detail limits that already exist

From `packages/opencities/src/check.mjs` and `src/weight.mjs`. Build the detail budget on these:

- Each `near/` file: 600 KB, 130,000 triangles and 260,000 corners. `npm run landmark` aims for about 120,000 triangles.
- Each light model: 600 KB.
- Each contributed building: 400 sections, with 200 corners in each outline. It has no triangle limit.
- Each place: a 10 MB download, and 250 MB of graphics memory for shapes.
- `npm run check` already runs on every pull request, so the new check can go there.
