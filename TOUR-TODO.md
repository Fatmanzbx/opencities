# Top landmark tour: what is left

Work so far is on the branch `claude/keen-planck-bmjjq0`. No pull request is open. Delete this file before opening one.

**To a coding agent:** read `AGENTS.md`, then do the steps below in order. Never open a pull request until William asks. Never use an em dash in any text.

## Start

```sh
git fetch && git switch claude/keen-planck-bmjjq0
npm install
npm run dev        # http://localhost:3517, try /us/hanover first
```

## What was asked for, and decided

- Every city and park has a tour of its top five landmarks, listed in `landmarks` in its `place.json`.
- A click on the landmark or its pin counts, in the overview and while roaming. A search, a shared link and a press in the tour list don't count. The list only flies there, or points the way while roaming.
- Confetti for about a second right on the click, without waiting for Exa. A click in the air adds a "Flew there" stamp.
- All five give a bigger celebration and a badge to share, in the style of the contributor certificates.
- Progress stays in the browser (`localStorage`, key `opencities-tour`). No account.
- PostHog gets three anonymous counts with only the place: landmark visited, tour finished, badge shared.
- Only landmarks that can already be clicked. Bridges and Alcatraz come later, in their own pull request.
- All text works in all 10 languages.
- `npm run check`, `AGENTS.md` and the pull request template require five landmarks for each new place.

## Where the code is

| Part | Files |
| --- | --- |
| Lists, names, check | `places/*/*/place.json`, `packages/opencities/src/builder/tour.mjs`, `packages/opencities/src/check.mjs`, `packages/opencities/bin/opencities.mjs`, `site/scripts/prepare.mjs` |
| Pins, and telling a click from a search | `packages/opencities/src/engine/view.ts`: `pinTour`, `placeTags`, `tour`, `show`, `toward`, and `tapped` in `onPick` |
| Progress | `site/src/lib/tour.ts` |
| Card, map button, confetti, celebration | `site/src/components/`: `tour.tsx`, `confetti.tsx`, `celebrate.tsx`, wired up in `home.tsx`, `walk.tsx`, `panels.tsx` |
| Badge picture and page | `site/src/lib/badge.ts`, `site/src/app/badges/`, `site/src/app/tours/`, `site/src/components/take.tsx` |
| Words | `tour*`, `privacy.none` and `privacy.posthog` in `site/src/i18n/*.json` |

## Checked so far

- `npm test`, `npm run check` and the site's type check pass.
- In Hanover, desktop and phone size, with Exa blocked: all five pins, the count, a reload, the celebration once, and closing it with Escape. A shared link and a list press didn't count.
- Roaming in Hanover on desktop: a click on foot counted, and a click while hovering added the stamp.
- Badges looked right in English and the nine other languages, for about a dozen places. Addresses that don't exist answer 404.

## Left to do

### 1. Names of the landmarks in the other nine languages

Not started. Every landmark shows its name from the map in all languages until this is done. The rest of the tour is translated.

1. These have no Wikidata entry on the map. Find each on wikidata.org, check that its coordinates match, and add `"wikidata": "Q..."` to it in `place.json`:
   - `br/rio-de-janeiro`: Sugarloaf Cable Car (Q1134683, whose spot is 894 m from ours, so check it), Copacabana Palace (Q2637352, 35 m away)
   - `gb/london`: Tower Bridge
   - `hk/hong-kong`: Two International Finance Centre
   - `jp/mount-fuji`: Chureito Pagoda, Okumiya
   - `jp/tokyo`: Tokyo Skytree, Sensō-ji, Tokyo Station
   - `mx/mexico-city`: Torre Latinoamericana
   - `sg/singapore`: Marina Bay Sands, Cloud Forest
   - `us/camden`: The Victor
   - `us/hanover`: Baker Memorial Library, Dartmouth Hall, Rollins Chapel
   - `us/philadelphia`: Liberty Bell Center, Eastern State Penitentiary
   - `us/scottsdale`: OdySea Aquarium, Butterfly Wonderland, Scottsdale Stadium, Scottsdale Center for the Performing Arts
2. Run `npm run languages -- places/<country>/<place>` for all 24 places. Look at `git diff`: only names should change.
3. Read the names. A wrong Wikidata entry gives a wrong name.
4. Restart `npm run dev`, and look at a few badges again, such as `/badges/hi/jp/tokyo.jpg` and `/badges/ko/fr/paris.jpg`. Long names must still fit.

Behind a proxy, Node needs `NODE_USE_ENV_PROXY=1` to reach Wikidata. A Mac at home doesn't.

### 2. Click all 120 landmarks

Take each tour once, on a computer with a graphics card. Click the pin, and also the building itself.

- About 15 were tried in Sydney, Rio, Vancouver and Paris. All pins worked except **Theatro Municipal and Copacabana Palace in Rio**. The likely cause is that a pin above the top of the screen was hidden. Pins now wait at the edge, but these two haven't been tried since.
- After choosing a landmark in the list, a click in the middle of the screen opened another building at **St Mary's Cathedral** (Sydney), **Arcos da Lapa**, **Theatro Municipal** and **Museum of Tomorrow** (Rio) and **Marine Building** (Vancouver). Something may just stand in front. If a click on the landmark itself opens another map id, add that id to `also`.

### 3. Try roaming again

The last three changes to the pins passed the type check, but have only partly been seen in a browser:

- Pins stay at the top edge when the landmark is higher than the screen: 80 px down in the overview, 150 px while roaming, and 240 px on a phone, to clear the small map.
- Pins stay fully inside the left and right edges.
- On a phone, the button shows only the arrow and the distance.

Still untested: the stamp on a phone, a phone held sideways, reduced motion, using only the keyboard, and roaming from Philadelphia into Camden, where the tour should switch.

Also look at the green "visited" message on a computer while roaming: it can cover part of the help text.

### 4. Checks not run yet

- `npm run build`, then `npm run start`, and open `/badges/ja/jp/tokyo.jpg` and `/tours/ja/jp/tokyo`. The fonts for Chinese, Japanese, Korean and Hindi must also reach Vercel, through `outputFileTracingIncludes` in `site/next.config.ts`, so open the same two on a preview deployment.
- `npm run neighbors`
- `npm run speed -- fr/paris gb/london`, on this branch and on `main`.
- One contributor certificate, compared with the live site. `certificate.tsx` only had parts exported, so it should look the same.
- `npm test` and `npm run check` again after the names.

### 5. People to ask

- Someone fluent should read the tour's words in each language, and the two changed privacy lines.
- William should look over the five landmarks chosen for each place.

### 6. After it is merged

- The open pull requests for new places, #21 to #25, will fail `npm run check` on their next run until they list five landmarks.
- Compare visit length in PostHog for the two weeks before and after. It was about 27 seconds.
