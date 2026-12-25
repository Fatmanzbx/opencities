# Building a great 3D place

What we have learned so far about building cities, towns and national parks, and where the limits are. Read it before you add a place or change how places are made. [AGENTS.md](AGENTS.md) has the commands and file formats, and [STYLE.md](STYLE.md) has the look.

**Add what you learn.** If something surprised you, put it here in the same pull request. If you remove a limit, move it out of the list.

## The order that works

1. **Build the base** with `npm run new`. It brings outlines, streets, water, parks, trees, ground heights and, in most of the US, aerial photos.
2. **Read the summary it prints.** It says how many heights were recorded, worked out from floors, or estimated. In Hanover, 1,402 of 1,437 were estimated, so a skyline can look believable and still be wrong.
3. **Measure it.** In the US and Turku, `npm run measure -- places/us/<place>` reads a public laser scan and corrects building heights, the ground, trees and raised roads. Boston's scan took about two and a half minutes to read the first time, and is kept for later runs.
4. **Pick a style** that matches the local materials. Color does more than detail to make a place feel like itself.
5. **Set the opening view** on the landmark people know best.
6. **Fix the skyline first.** The tallest and best-known buildings matter more than a hundred ordinary ones.
7. **Get each shape right in this order:** height, setbacks, roof, wall color, windows.
8. **List its five landmarks** for the tour, as "List its five landmarks" in `AGENTS.md` describes. `npm run check` fails without them. Make sure a click opens each one: a bridge needs a `shape`, and in a landmark made of several buildings, the click may land on another one, so list those in `also`.
9. **Compare it with openly licensed photos**, from far away, up close and from four sides. Then look at it on a phone.
10. **Check its neighbors.** If its map overlaps another, run `npm run neighbors`, then cross the border both ways, as in "When people can't get from one city to the next".
11. **Go through the rules once more,** in "The rules for every new place" in `AGENTS.md`.

## Heights

- **Never trust one number.** One building in Washington was 166.5 m on the map and is really 48 m. If a height looks odd beside its neighbors, check it.
- **Best to worst:** a public laser scan, an official record, a recorded height on the map, the number of floors, an estimate.
- **When reading a laser scan:**
  - Measure from the ground under the middle of the building. Streets slope, and roofs don't.
  - Stay away from the edges, where points may belong to a wall or the building next door.
  - A tower on a wide base shows up as two groups of heights. Split them into two sections.
  - Compare the scan's date with the building's. A newer building isn't in it, or shows up as a construction site.
  - Very tall, thin points are often cranes or masts.
  - The scan can miss the thin top of a spire. Old North Church reads 45 m and is really 58 m, so use the published height there.
  - A small, low roof beside a tower can pick up the tower's height. Compare the highest points with the middle ones.
  - Boats, bridge cables and the sides of raised highways are sometimes marked as plants, which puts trees in the harbor and on the road.
  - Some areas are left out on purpose. Washington's scan has gaps around the White House and the Capitol.
  - **Check what the survey labels.** In Philadelphia, the [2015 Delaware Valley survey](https://www.fisheries.noaa.gov/inport/item/60138) has ground and bridge points but no points marked as roofs or vegetation in Center City. Save the original `trees.bin` and tree count before measuring. If the result reports zero buildings measured and zero trees, keep the original trees and describe which heights actually came from the scan in `place.json`. Check the collection date too. This survey's file name ends in 2017.

- **Some scans mark only the ground.** King County's 2021 scan, which covers Seattle, sorts points into ground, bridges and everything else, with no roofs or plants. `npm run measure` then takes the highest point inside each outline as the roof, and keeps the trees `npm run new` planted. A tree that hangs over a small roof can make it read too high, so look at low houses under big trees.
- **Look at sections after a scan.** Oakland's 2021 scan is of this kind too. A thin section that hides what is under it once lifted a 56 m building to 91 m, so `npm run measure` now leaves a building alone when a section would end up above both the map and the scan. A pointed or curved top still comes out as one flat, middle height, as the Tribune Tower and the cathedral did, so give those their own `buildings/<map id>.json`. The scan has almost nothing southwest of the estuary, so buildings there keep their old heights.
- **Look for typing mistakes in recorded heights.** In Mumbai, a building of 21 floors was 500 m tall, one of 40 floors was "450 meters above sea level", and one of 6 floors was 100 m. List every building whose height divided by its floors is over 5 m, or that is over 80 m without enough floors.
- **Look at every stadium.** The map calls indoor arenas stadiums too, and Seattle's Climate Pledge Arena first came out as an open bowl. `hasRoof` in `builder/scene.mjs` now tells them apart by the sport. A movable roof is worse: the scan sees its top and not the air below, so T-Mobile Park's became a solid tower. Give such a roof its own `buildings/<map id>.json` with a `base`.
- **A stadium with its own model loses its plain bowl.** Open stadiums have no map id in `scene.json`, so `npm run landmark` removes the bowl that the model stands on.
- **Compare two sources before you trust either.** Boston publishes its own roof heights, and 95% of them are within 1 m of the scan. Where they differ by a lot, one of them is usually older than the building.
- **Use the city's own file.** New York publishes a roof height for every building, and `builder/records.mjs` uses it where the map has none. It supplied Citigroup Center, 383 Madison Avenue and others that would have been guesses. Add your city there if it publishes heights that anyone may use.
- **Japan has PLATEAU,** the government's open 3D models of more than 200 cities. `builder/plateau.mjs` reads its building heights, which gave Tokyo 273,000 heights the map lacked. The map doesn't record PLATEAU's building numbers, so buildings are matched by where they stand. A shop at the foot of a tower can lie inside the tower's outline and pick up its height, so an outline counts only for a building that fills a good part of it.
- **Rio de Janeiro publishes three layers** under CC BY 4.0: building outlines with heights, bare ground from a 2019 laser scan, and aerial photos in which buildings don't lean. `builder/rio.mjs` reads them. The buildings are from 2013, so check anything newer.
- **Turku publishes its own laser scan and photos** under CC BY 4.0, and `builder/turku.mjs` reads them. To add another city's scan, copy it: list the files around a point, turn the file's own grid into meters from the center, and say what the class numbers mean.
  - **Read the numbers before you trust them.** Turku marks bridge decks with 10, which other scans use for rails.
  - **Whole files are big.** Each is 500 m on a side and 100 to 150 MB, so a map 8 km across reads about 40 GB, two files at a time for each worker. It took about 40 minutes the first time, and the small grids it makes are kept.
  - **A scan can stop partway up a steep spire.** At Mikaelinkirkko there are no points above 44 m, where the walls are still upright, so the scan can't give its height.
  - **A photo can end inside the map.** The sharp 2022 photo leaves the corners nearly black, not empty. `missing` finds them in blocks, and the 2023 photo fills them after its colors are matched where both cover the same ground.
- **Read the notes on the map's own sections.** Three pieces of Turku Castle say in OpenStreetMap that they were made from Google's pictures. Those can't be used here, so the castle has its own `buildings/<map id>.json`, measured from the scan. When a section's `note` or `source` names Google, `npm run new` leaves out all of that building's sections and draws its plain outline.
- **When the free map service is busy,** a downloaded extract can stand in for it after `npm run new` too: add `--extract file.osm.pbf` to `npm run measure`, `roads` or `street`. `measure` saves the heights before it reads the roads again, so if only that last step fails, run `npm run roads`.
- **The map can miss whole neighborhoods.** OpenStreetMap had about 69,000 buildings in Rio, and the city's file had about 100,000 more houses, over a quarter of them in favelas. Without them, those hillsides looked like empty forest. `unmapped` finds them, and they are joined into blocks, because they have no map id.
- **In a city of towers, mappers record the towers first.** In Hong Kong, the usual height learned from recorded buildings made houses and park pavilions as tall as flats. With `towers` in `LOCAL` (`builder/sections.mjs`), a building without a height is compared only with its own kind and size, an unknown kind gets the lower quarter, and a small building in a park gets one floor. `LOCAL` also holds the height of a floor in homes: 3.2 m in Hong Kong, from 259 residential towers with both numbers, against 3.4 m elsewhere.
- **A small city between bigger ones needs a smaller reach.** Kfar Saba at the default 6 km took in Ra'anana and Hod Hasharon, hit the 26,000-building cap, and most of its recorded heights were the neighbors' towers. At 4 km all 17,359 buildings drawn are inside the cap, but only 11 have a recorded height and 327 come from floors, so nearly every height is an estimate. Its best-known historic building, the Khan town hall, is only a point on OpenStreetMap, so it can't be a landmark or be improved until someone draws its outline there.
- **Hong Kong's official heights aren't used yet.** The Lands Department publishes about 42,000, with a 5 m ground grid and 3D models. Its [terms](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC) allow copying and sharing with credit, but don't mention changed versions or sharing under another license such as the ODbL, so we need its permission first. Until then, about 40% of the buildings drawn there are estimates.
- **Two sources can be wrong together.** The map and PLATEAU both give the mall under Tokyo Skytree part of the tower's height. Look at the tallest 50 buildings after every build.
- **France records every building.** IGN's BD TOPO gives heights, roof materials and wall materials under an open license, and `builder/france.mjs` reads it for any French city. In Paris it covered 43,402 of the 44,200 buildings drawn. Its heights stop at the gutter, so the builder adds a typical roof above and never shows that total as a recorded height.
- **Check the top of a stack of parts against the whole building.** In Mexico City the mapped parts of the Palacio de Bellas Artes stop at 48 m, below [INBAL's 53 m](https://inba.gob.mx/multimedia/prensa/galerias/19054/19054-bol._1611_el_palacio_de_bellas_artes_recibe_mencion_honorifica_durante_el_dia_de_los_edificios.pdf). At the Torre Latinoamericana the stack puts occupied floors above the [operator's 139 m roof](https://torrelatinoamericana.com.mx/historia/). Check where the mast starts as well as where it ends.
- **A roof height is not the highest point.** City files usually leave out spires, so a difference at the Empire State Building is expected.
- **Australia has no open file of building heights that we found.** In Sydney, 914 of the 44,200 buildings drawn have a recorded height, and most of the rest are typical for their size. More than 20 of the 50 tallest were 10 m or more off, because the map gave only floors, so each was set to its published height in `buildings/`. New South Wales has an open laser scan on [ELVIS](https://elevation.fsdf.org.au/), which would be the next step.
- **Facts alone don't change a shape.** A height in `buildings/` fills in the panel, but the drawn building keeps its old height until the file has `sections`.
- **Unfinished towers are left out.** The map gives 2 World Trade Center its planned 374 m while it is still a building site. The builder skips anything marked as under construction, so check for new towers when you rebuild. Some mappers draw a tower as if it were finished. List those by hand in `unfinished` in `place.json`, with an `id`, a reason, a `source` and the date you `checked`, and they stay out of every rebuild until you remove them.
- **Tel Aviv's towers are mapped, its houses are not.** Only 428 of 26,000 buildings drawn had a recorded height, and 21,760 were estimated, so check the tallest 50 and the landmarks by hand. A 6 km reach from the center also takes in the Ramat Gan and Givatayim tower districts, which is where the tallest buildings on the map stand. The map had the Jaffa Clock Tower at 18.2 m; it is 27.8 m to the top of its antenna. The map gives Azrieli Sarona 3 floors; it is 238.4 m. The world's ground heights also put a hill of 112 m under the Azrieli Center, so `bare: 40` in `builder/records.mjs` takes the towers out.
- **Singapore shares no open heights that fit here.** We found no open laser scan or 3D city model. The housing board's list of floors has a license that limits passing the data on, which may not fit the ODbL, so it isn't used. The map's own heights are good downtown. Farther out, most are estimates. Compare the skyline with a published list of the tallest buildings: seven towers were 18 to 95 m off.
- **Towers on the map often stop at the roof.** In Warsaw, Q22, Rondo 1 and the LIM tower had no mast, which left them 25 to 40 m short of their published heights, and Varso's spire was a few rings hanging in the air. Lists of the tallest buildings mix the two numbers, so read which one a list gives before you change a tower. Where two lists disagreed, or no photo showed a mast, the map's height was kept.
- **Try the floor height on your own city.** In Warsaw, 3.3 m came closest to 295 homes with both a height and floors on the map (2.3 m off on average), so Poland has its own `home` in `LOCAL`.
- **Poland measures every building from the air.** The survey office, GUGiK, publishes [3D buildings](https://www.geoportal.gov.pl/pl/dane/inne-dane/modele-3d-budynkow/) free for any use, and its [terms](https://www.geoportal.gov.pl/pl/o-geoportalu/regulamin/) ask to name the source (both read December 25, 2026). `builder/poland.mjs` reads one file for each county, and gave Warsaw about 22,700 of the 26,000 heights it draws. To add a Polish city, add its box and county number to `builder/records.mjs`.
  - **Each height is the middle of the whole roof,** so a tower on a wide base reads as low as the base: Rondo 1 reads 120 m instead of 192 m. Recorded heights stay, and where the laser is under three quarters of what the floors say, the floors stay too.
  - **Garages can be drawn together with the tower beside them** and read 40 m. A building far above its floors keeps them, unless it is a hall, a silo or a church.
  - **The scan is from 2023,** so newer buildings keep the map's heights.
  - **Floors were a good guess in Warsaw.** Half of the heights worked out from them were within 1.3 m of the laser. The biggest gains are buildings with no floors on the map.

## Shapes

- The map often draws a landmark as one solid block. Salesforce Tower and Sutro Tower in San Francisco both came out that way and had to be redrawn from a scan.
- A few correct sections look better than many guessed ones. Most buildings need fewer than ten.
- Look for existing open models before you draw a landmark. Check the license, keep its notice in `DATA-LICENSE.md`, and test the model against a scan. An older model can be worse than a plain block.
- Put detail where people are close enough to see it. `npm run landmark` keeps a light shape in the city and loads the full one only nearby, so detail never slows down the first view.
- **Simplify by distance, not by triangle count.** London's landmarks may move by at most about 30 cm. A fixed number of triangles cut 6 m off the top of St Paul's.
- **A whole street can share one method.** Krakowskie Przedmieście in Warsaw has about 60 buildings by one script. Poland's LoD2 models give each roof plane, and every plane becomes one `slope` section that reaches the ground. The laser grid gives chimneys and cornice heights, and one straight-on photo of each front gives its windows and colors.
- **LoD2 can hide a mansard.** A steep lower roof often comes as a plain wall up to a flat one. If the photo shows attic windows in a roof and the model has none, trust the photo and take the height of the break from the laser grid.
- **On a slope, check the foot of the front.** Heights count from the average ground under the whole outline. Where the ground drops behind a building, its front sinks or floats, by up to 5 m on Warsaw's escarpment. Move the whole shape by the difference between that average and the ground along the street, and check that your ground data covers the whole outline first.
- **Stay below 2,000 sections by spending them on the street side.** Plain windows on yard walls, windows of three or four sections on long fronts, arches of four slices and wider spacing in balustrades kept palaces between 1,000 and 1,900.
- **A surface model gives a modern building its roof.** For the Copernicus Science Centre in Warsaw, a 0.5 m grid of heights was turned to line up with the walls. That showed the roof's craters, the garden beds and the planetarium's edges to within about half a meter. An openly licensed drone photo, straightened with the four corners of the roof, then gave the place of every window on the street side. `site/scripts/art/kopernik.mjs` draws it.
- **Poland lets people share pictures and other copies of buildings in public places,** for any use except the same one ([article 33](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Poland#Freedom_of_panorama)). It doesn't name 3D models, but unlike Singapore and Hong Kong it doesn't limit the kinds of copy either. Credit the architect.
- **Straighten a photo to place windows.** The corners of a front, with its width and height from a scan, turn any straight-on open photo into a measured drawing. At the POLIN Museum in Warsaw this gave the outlines of the great window, the entrance and the smaller openings. `site/scripts/art/polin.mjs` draws it.
- **Call milky or printed glass `metal`, not `glass`.** Everything named `glass` is lit at random after dark, like the windows of a room, so a whole glass skin turned into a checkerboard. To show a lit hall behind a big window, leave the panes out, keep the bars, and make the walls inside of `lamp`.
- **Two photos can measure a wall that a scan can't see.** A surface model looks straight down, so it shows the top and the foot of a curved tower but not the overhang between them. For Złota 44 in Warsaw, corners known from that model showed where two openly licensed photos were taken from. Following the tower's edge in both then gave its curve at every height. A photo straightened by its author didn't fit, so use one that wasn't. `site/scripts/art/zlota44.mjs` draws the result.
- **A cable roof can be measured from above.** For Warsaw's National Stadium, a 0.5 m grid of official heights gave the height of the roof at 9 points along each of its 72 cables, the tops of the masts and the terrace. It also showed that the roof was open that day. A spire this thin is easy to miss, so its height came from an engineers' article. `site/scripts/art/narodowy.mjs` draws it.
- **Loose panels disappear from far away.** The light shape drops small separate pieces, so the stadium's red and silver facade turned gray. Larger patches of the same colors, just behind the panels, bring it back. Use fewer than 18 colors too, because the light shape merges the rest.
- **Set windows slightly behind the wall** before simplifying, or they show through it as dark patches.
- **Some towers aren't buildings on the map.** Tokyo Skytree is tagged as a tower, so `npm run landmark` needs `--at` to know where it stands.
- **PLATEAU's most detailed shapes** (LOD2) have real roofs, and `site/scripts/art/tokyo.mjs` turns them into landmarks. They stand at their height above the sea, and some reach below the street, so the script sets the top to the published height and cuts off what is underground. Their photo textures can show ads, so it leaves them out.
- **Old, dense cities need three things** that a plain block misses: open courtyards, steep mansard roofs with attic windows, and no slope on a wall shared with a neighbor. `builder/mansard.mjs` does all three where roof materials are recorded.
- **Christ the Redeemer isn't in Rio, on purpose.** The Archdiocese of Rio de Janeiro claims the rights to the statue. Brazilian law lets people depict works in public places, but it doesn't mention 3D models, and the court rulings we found don't settle it. Please don't add it without written permission.
- **A shape can be a trademark too.** The Sydney Opera House Trust has registered the building's shape and asks for approval of every use of its image. So it is only simple flat pieces in `buildings/`, with no detailed model, and it is never the subject of Sydney's share pictures, which are made with `VIEW="-33.8562,151.2090,168,2450,0.15"`.
- **Curved shells from flat pieces:** a `slope` roof over a triangle is an exact flat facet, so a few dozen make a curved shell. `site/scripts/art/sydney.mjs` does this for the Opera House.
- **A building can be protected by its architect's copyright.** France's exception for buildings in public places leaves out commercial use, which this project's open license allows. So the Centre Pompidou, whose architects include Renzo Piano, stays a plain block. Check this before modeling any recent landmark. Singapore's exception ([section 265](https://lawplayer.com/sg/article/CA2021/265)) lists pictures and film of buildings, not 3D models, so Marina Bay Sands, the ArtScience Museum and the Supertrees keep the map's own simple shapes. Its custom shapes are of old buildings, whose architects died long ago. Hong Kong's exception (section 71 of its Copyright Ordinance) names drawings, photos and film but not 3D models, so recent buildings there are simple sections, not detailed models.
- **A clock face is a picture on a disc, and its hands are their own shapes.** Roman numerals are far too fine for sections. Warsaw's Palace of Culture has a 1,024-pixel picture on each 6.3 m dial. The hands are black pictures cut to the hands' outline and set 24 to 34 cm in front, because pictured triangles stay whole on phones, where plain ones this thin are simplified away. Nothing on the map moves, so choose a time and say so in `notes`.
- **A row of old houses can share one outline.** In Warsaw's Old Town, one outline on the map often holds two to four narrow houses, each with its own color, eaves and roof. Cut the outline at right angles to the street where the house numbers change, measure each strip of the surface model by itself, and give each front its own color. `site/scripts/art/old-town.mjs` does this for 158 buildings.
- **A shared wall shows only above the lower neighbor.** For houses that touch, start each side wall at the neighbor's measured roof. Walls that nobody sees then cost no sections, and no walls flicker where two houses meet.
- **Look at a building with many sections from 800 m away.** Above 4,000 triangles, the engine joins small sections of the same color into larger ones for the far view. Warsaw's Royal Castle has 1,970 sections, and pale slabs covered its roofs from far away, while it looked right up close. Turning the sections into a model fixed it, because a model is simplified by distance. `site/scripts/art/sections.mjs` does that.
- **Keep a detailed model light for the far view.** The simple shape is simplified more and more until it fits, and a thin spire is the first thing to go. The Palace lost 37 m of its height that way. Three things brought it back: windows drawn as panes between raised frames instead of holes, one long pane per column of windows with the wall panels in front of it, and flat blades hidden inside the mast. `site/scripts/art/masonry.mjs` has walls, ledges, columns and roof stones for other stone buildings.
- **A building can start above the ground.** `min_height` on a whole building, such as the deck across the three towers of Marina Bay Sands, is now kept. Before, the deck reached the street and hid the towers. Places built earlier get this when they are built again.
- **Sections that cover little of an outline are left out,** and a plain block is drawn. If they are the better shape, as at the ArtScience Museum, put them in `buildings/<map id>.json`.
- **A palace is one outline on the map.** The Louvre came out as a single flat slab until its wings took their separate heights from the national record. Its model was then drawn in code from the same record: walls up to each wing's gutter, steep roofs set in from the edge, and domes where the record has a taller piece.
- **A landmark can be missing.** Mumbai's Chhatrapati Shivaji Maharaj Terminus is only a `building:part` on the map, with no building around it, so nothing was drawn there. `npm run landmark` with `--at` and the part's own id puts it back. Search for each famous building by name after the first build.
- **Two of Mumbai's buildings are registered trademarks:** the [Taj Mahal Palace](https://www.huffpost.com/archive/in/entry/how-mumbais-taj-mahal-palace-hotel-became-the-first-indian-buil_a_22491458), with its dome, and the [Bombay Stock Exchange](https://en.wikipedia.org/wiki/Phiroze_Jeejeebhoy_Towers). Both are plain blocks here, and neither is the subject of Mumbai's share pictures, which are made with `VIEW="18.9399,72.8353,80,330,0.2"`.
- **Split large walls when shade is baked into a model.** Shade is kept only at corners, so a wall whose corners sit under a ledge turned dark all over. `npm run landmark` now does this for you.
- **A river inland isn't at sea level.** The Seine is about 26 m up, and its quays are nearly as high as its bridges. Bridges there are measured from the ground around them.
- **The map may cut a bridge in pieces.** The road through Tower Bridge's towers is tagged as a passage through a building, which the builder normally leaves out.
- **Ask for names one place at a time.** OpenStreetMap's free name service takes one question a second. When we asked about three places at once, it refused us, and still did after a pause of several minutes. Wikidata has the names of cities and states too, and answers about 50 entries in one question, so we used it for the last 22 places. Many landmarks in small cities have no name there in Indonesian, Turkish or Vietnamese, and show their English one.
- **Measure a bridge's road before you draw the bridge.** Warsaw's estimated roads crossed the Vistula at 11 m, but the surface scan has them at 19 to 23 m, so every arch would have been squashed. Sample the scan across the road every 10 m: the middle gives the height, and the two edges give the true width and middle line. Put them in the model's `road` as `along`. The same scan shows pylons, the outermost cables and islands around piers, which is enough to place them. It can't see under the deck, so girders come from photos and published spans. `site/scripts/art/vistula-bridges.mjs` draws ten bridges this way. Railway bridges work too, though the map has no tracks to join them.
- **An arch bridge** such as Sydney Harbour Bridge is `"type": "arch"` in `bridges/`. The map may draw its pylons again as buildings, and the builder leaves those out when their name starts with the bridge's name. To put a bridge on the tour, give it a `shape` in `place.json`, with one block for each part of the arch.
- **Names from Wikidata are sometimes wrong.** A name in the wrong alphabet is now left out by itself, and nobody has to read the rest. Fix one when you notice it. Wikidata gave "çl" for Sensō-ji in Portuguese, the name of a shopping center for Sydney Tower, and the White Tower for the Tower of London. We read the names of all 120 landmarks in nine languages and corrected about 45 of the landmarks.
- **A landmark someone is sent to must be in view.** Cities with tall skylines look well above the ground, so the Statue of Liberty and the Copacabana Palace ended up below the screen. `show` in `engine/view.ts` now looks at the landmark itself, and turns to the nearest side where the buildings around it leave it in view.
- **A button that appears under a finger gets that finger's tap.** On a phone held sideways, one tap visited a landmark and also pressed "Next". That button now waits 0.4 seconds before it listens.

## Ground, photos and trees

- **Hills:** the builder keeps ground heights only when a place has at least 25 m of relief. Flat places get sharper streets and shadows without them.
- **Mountains inside a city:** `mountains: true` on a city in `builder/records.mjs` gives it what parks have: ground every 20 m, bare rock on steep walls, no trees on cliffs, and hills past the map's edge. Rio needs it for Sugarloaf and Corcovado. San Francisco doesn't.
- **Far hills need the coastline.** Coarse heights blur the shore, and once turned Guanabara Bay into a green plain. `sinkSea` lowers them wherever the coastline says there is water. It only does so where the downloaded map holds the whole coast.
- **Joined blocks on a hill must be short.** A long one is buried at one end and hangs in the air at the other, so `mergeHouses` splits any whose ground climbs more than 5 m.
- **Australia's bare ground is open.** `builder/australia.mjs` reads Geoscience Australia's 5 m heights, and any Australian city can use it in `builder/records.mjs`. The survey leaves the sea empty, so the usual terrain tiles fill in the water. Its server only answers when both coordinate systems are EPSG:4283.
- **New Zealand's surveys are open files that need no key.** `builder/newzealand.mjs` reads LINZ's heights and photos straight from its public storage, only the tiles a map needs. To add a place, give `builder/records.mjs` its box, and check on [LINZ's list](https://github.com/linz/elevation) which scans cover it. The country's 8 m heights cover all of its land.
- **World heights can put spikes on a steep shore.** Along Milford Sound the usual tiles held 31 false spikes at the foot of the cliffs, up to 43 m high, which looked like teeth along the water. The country's own heights had none.
- **Seabed must not become the map's zero.** Heights count from the lowest one, and a few spots at 5 m below the sea lifted every shore above the water. Raise anything below the sea to 0 first.
- **World ground heights include tall buildings.** In Tokyo they put a false hill as high as a house on the avenue in front of the palace. If a flat street climbs beside towers, look for the country's bare ground heights and add them in `builder/records.mjs`, as Tokyo does. Where a country doesn't share them, set `bare: true` there. `builder/bare.mjs` then drops the heights near tall buildings and fills the gap from the open ground around. In Singapore it took a false hill of 104 m under Raffles Place down to about 10 m, and left wooded hills such as Mount Faber alone. Compare the result with the peaks the map names. It also levels lakes, reservoirs and wide rivers of 10 hectares or more, because their measured heights are bumpy.
- **On a real slope, take out only the towers.** Warsaw's Palace of Culture stood on a false hill of 13 m. With `bare: true`, the four-story houses of the Old Town counted as tall too, and its square sank by 10 m, because it lies on the edge of a real slope. A number, such as `bare: 40`, sets how tall a building must be to count. Check one spot under a tower and one on a real hill. GEDTM30 didn't help: it had the same false hill, and `settle` leaves ground above 80 m alone, which is nearly all of central Warsaw.
- **A dense city on hills can use a world model of the bare ground instead.** `builder/gedtm.mjs` reads [GEDTM30](https://zenodo.org/records/18887460), an open model of the whole world with buildings taken off. It is one 432 GB file, so only the tiles needed are read. The file says its numbers are tenths of a meter, but they are meters. In Hong Kong the usual tiles put Nathan Road 49 m up and Des Voeux Road 69 m, and the named hills we checked in Kowloon now match the map within about 6 m.
- **A coastal city's hills can count as flat.** Relief leaves out the highest and lowest 2% of the map, and more than half of Mumbai's map is sea, so Malabar Hill, 55 m high, disappeared. `hilly: true` in `builder/records.mjs` keeps the ground heights there. Compare a few hills and stations with the heights (`ele`) on the map.
- **Streets show where the ground is still wrong.** Some of the tallest towers remain in GEDTM30 too. `settle` lowers a street until it is no steeper than its kind usually is, and leaves hillsides above 80 m alone. Central and Causeway Bay still swell by about 10 to 15 m. To use both in another city, add its box with `ground: townGround, groundSource: GEDTM` to `CITIES` in `builder/records.mjs`.
- **Open hillsides can come out as bare earth,** because only woods and parks were drawn green. Where they stay green all year, set `lush` in `LOCAL`.
- **Tall buildings lean in aerial photos,** and their shadows look like stains. Where you can, combine several summers to cancel both out. The viewer shows the photo only on low roofs for the same reason.
- **Pick the photo's year.** The newest photo of Paris shows a temporary Olympic stadium below the Eiffel Tower, so `--photo-year 2021` asks for an older one.
- **In a dense city, show less of the photo.** Shadows and cars fill narrow streets. `photo` in a style sets how much of it is seen there.
- **Match photos to the scene's light.** They are usually too dark and too blue.
- **One city's photos stop at its border.** Rio's come back empty over the open sea and in Niterói. Ask for them with a see-through background, never white, and fill the gaps with `fillGaps`. White spoils the brightness and leaves a pale edge along the shore. A `box` in `PHOTOS` keeps other cities from asking the same server. Asking for see-through white also cuts holes in bright white roofs, so small gaps on land are filled with white.
- **Brightening deep shade brings out colors that aren't there.** Shaded forest under Sugarloaf turned brown. `fillGaps` gives shade its own color: green in mapped woods, and gray elsewhere.
- **A satellite can color what a plane saw in shade.** In Fiordland's deep valleys the aerial photo is dark teal, and the newest one is almost black. `lightUp` takes the color of shaded ground from LINZ's 10 m satellite picture and keeps the detail of the photo. Look at the newest photo before choosing it, because an older one can be better.
- **Photo servers can shift or leave holes** in large requests. Ask in smaller pieces, turn off any "adjust aspect ratio" setting, and look at the result.
- **Finding real trees:** plants reflect near infrared light strongly, and walls don't. That test removes most false trees from a scan.
- **Trees in parks:** in the lower 48 states, `npm run new` plants typical trees wherever a summer infrared photo shows treetops, so lawns and ballfields stay open. A city's own tree list can skip its parks: New York's has almost nothing inside Central Park, so check a big park up close.
- **Lakes:** an aerial photo of a lake is often muddy or dark, so the viewer mixes in a water color on hilly maps.

- **Water is often drawn twice.** Where a river meets the sea, the map may have a coastline, a water shape and a center line for the same water. The builder keeps only one.
- **A square or a park can be a 3D model.** `site/scripts/art/saski.mjs` lays the paving of Warsaw's Piłsudski Square, and the paths, lawns, flower beds and benches of the Saxon Garden, as detail that loads up close. A map model covers up to 500 m around its spot. Give it a tiny light shape, such as a flagpole or a fountain, or the whole park becomes one block that people bump into.
- **Paving must follow the drawn ground exactly.** The ground is two flat triangles in each square of its grid, so cut every shape along them. Keep the layers 1 to 8 cm above the ground: at 10 cm, people sink in to their ankles.
- **Cut a repeating picture at the edge of each copy,** and leave a gap of under a tenth of a percent. Otherwise the simplifier joins the copies and the slabs smear into stripes.
- **A small landmark can do without a close-up version.** Each one takes 5 MB of a phone's 45 MB for its shadow alone. Eight around one square pushed each other out, and the park's paths vanished. Leave `near` out for simple shapes, such as a cross or a tent.
- **Check the mapped trees in a park.** A big city can have more mapped trees than the 40,000 the builder keeps, and a park in the middle can lose most of its own.
- **Photos can fail at full size.** The builder then asks for quarters. If `far.webp` and `far-small.webp` are nearly the same size, the photo came back small, so run the command again later.

## Overpasses and interchanges

- **The map has no heights.** OpenStreetMap says which roads are bridges, which `layer` they are on, and where roads join. `builder/roads.mjs` works out the rest, the same way for every city, with no settings.
- **How it works:** every road starts on the ground and is only ever pushed up: far enough to clear what it crosses, no steeper than a real road, with rounded tops and dips, and level with a road it runs beside. Rules that only push up have one lowest answer, so the result never depends on the order.
- **When the map contradicts itself,** the loop of roads that can't all be right is found exactly. It gives up smoothness first, then being level with its neighbors, then a gentle slope, and a crossing last.
- **`layer` only compares two roads where they cross.** It isn't a height, and it isn't a floor number.
- **Join roads by the map's node ids,** never by position. Two roads can cross at the same spot on different levels.
- **Approaches aren't tagged as bridges.** A 60 m overpass that starts from the ground at its own ends only gets about a meter high, so the road before it has to rise too.
- **Heights are the lowest that work,** so real ones are often higher: about 4 m typically, around Interstate 93 in Boston. Where there is a laser scan, a bridge stays at the height the scan saw, even when that is lower than a typical one, and only the roads around it move.
- **A scan sees only the top road.** Where two raised roads cross, the lower one's scanned height is really the upper one's, so it is worked out from the road on either side instead.
- **A post never stands on another road,** and a ramp's solid sides leave room for the roads beside it.
- **A freeway in a trench stays on the ground,** and the streets over it go up, because the ground can't be cut open yet.

## Street level

- **`npm run new` writes `street.json`,** for a street-level view. Roaming around loads `street.json` for its shop signs.
- **`about.json` fills in the building panel.** The site cuts it and the shops inside each building into 64 pieces, so opening a building downloads only one of them. Houses never show an address.
- **We stopped filling in building facts ahead of time.** Years, architects, styles and heritage labels came from OpenStreetMap and Wikidata. They were often wrong: in London, a third of the churches' dates disagreed with the map. Each new language also needed hundreds of their names per city. Exa now finds them live. With only a place's name and its five landmarks to translate, Mumbai took 6 seconds for three languages. The rule is in "What a building's page says" in [AGENTS.md](AGENTS.md).
- **The panel opens with what Exa finds** (`site/src/app/api/more`), for any building with a name or an address. Without an answer, or once the day's limit is reached, the panel shows only the address, links and facts that a contributor checked. We used to keep Wikipedia's introductions in each place, but they went out of date, copied vandalism and made every new city and language a slow download. Exa can read Wikipedia as it is today. It needs `EXA_API_KEY` on the server, and asks at most `EXA_DAILY` new questions a day (2000 unless set). Answers are kept for up to a year, and an empty one for 30 days. Raise `VERSION` in that file to ask everything again. When the first question finds nothing, it asks once more with the names Wikidata has and in the language of the country. `lib/more.ts` drops anything whose source page doesn't fit the building or lacks a number it mentions. A page fits if it has the address and the city, or the name and the building's street or one nearby (`near` in `about/`). The name and the city are enough only when Wikidata or a website of its own knows the building, because many buildings share a name: in our tests, Exa described namesakes in other parts of Tokyo and New York, and the same street in Oxford instead of London. A building with nothing but a name is never asked about. Streets in Japan have no names, so there `areas` in `about.json` gives each named building its neighborhood, and a page has to mention it. `builder/areas.mjs` lists the border level each such country uses. Add a line there when you build in another one. Nothing it finds goes into `places/`.
- **Shops** come from OpenStreetMap: names, places, addresses and opening hours. Volunteers record them, so some are out of date and many have no hours.
- **Ratings aren't saved.** Google's terms don't allow its ratings on another map.
- **Buildings above a street:** a `layer` tag isn't enough to raise one, because people also give it to ordinary buildings over a tunnel. The United States Capitol has one. The map must give the underside's height, call it a bridge, or show a station with a street beneath it. The height is a typical 5 m when the map doesn't say.

## Time of day

- **All light comes from one set of values.** `engine/light.ts` holds the colors and sun position for each time, and every shader reads them. Don't write a sun direction or light color into a shader.
- **The sun's light never sits very low.** Shadows get longer without limit as it drops, so sunrise and sunset light comes from higher than the sun you see.
- **See-through layers draw after solid ones, whatever their order number.** A glow on the ground needs the depth test, or it paints over whatever stands on it.
- **Which windows, lamps and crowns are lit is made up.** They aren't records of the real buildings.

## Speed

**The principle:** load and draw what someone can see first, keep each thing in memory only once, and never pay for speed with looks.

Every place must stay within these limits, measured by `npm run speed -- fr/paris` as a phone with a slow processor:

| | Limit | Paris before | Paris now |
| --- | --- | --- | --- |
| Opens in | 2 s | 3.3 s | 1.3 s |
| Longest freeze | 0.2 s | 3.2 s | 0.1 s |
| Graphics memory for shapes | 250 MB | 321 MB | 214 MB |
| Page memory | 150 MB | 384 MB | 29 MB |
| Map data before it opens | 2.5 MB | 3.5 MB | 1.6 MB |

Times depend on the computer, so compare with Paris on the same one. The other three don't. `npm run check` also works out the graphics memory without a browser, so a new place that is too heavy can't be merged by accident.

Every place loads by squares, and a new one does too without any extra work. On the same test, London went from 3.0 to 1.0 s, New York to 1.0 s and Tokyo to 1.1 s. The smaller cities open in about half a second.

How Paris got there, and what to keep doing:

- **Cut the map into squares.** `cut` in `engine/squares.ts` divides buildings, sections, landmarks and raised roads into squares, smaller where it is dense. Each is a tile of the standard web map grid, from zoom 13 (about 4 km wide) to zoom 16 (about 500 m). `site/scripts/prepare.mjs` makes the files, so `scene.json` never changes and nobody does this by hand. The viewer cuts `scene.json` the same way when a site serves a place without those files.
- **First view first.** The place opens when the squares in view are built. The rest follow, nearest first. If a file can't be loaded, the viewer takes that square from `scene.json`.
- **Nothing waits for what isn't on the screen.** London's landmarks and the facts about its buildings were almost half of what it downloaded before opening. Landmarks now come with their square, and `facts.json` comes after the first view.
- **Work in short steps.** Anything longer than about 50 ms on a slow phone freezes the page. Give new work to `bringIn` as steps. Pausing after every tiny step is slow too: it took up almost half of Paris's opening time, so steps under 30 ms run together.
- **Keep shapes once.** After a shape is on the graphics chip, `letGo` drops the page's copy. Whoever needs its corners later, such as someone walking on a roof, makes that one square again with `pieces()`.
- **Use small numbers.** `compact` stores a corner in 36 to 40 bytes instead of 48 to 60. Positions stay exact.
- **Unpack photos in the background,** and show a tiny one first. `picture` in `engine/detail.ts` does the first, and `prepare.mjs` makes the tiny ones.
- **Write corners as steps from the one before.** Lawns, water and roads were most of what Warsaw downloads before it opens. `pack` in `engine/pack.ts` writes each corner as the change from the last one, and `unpack` gives back exactly the same numbers. It saves 0.1 to 0.5 MB in the places we measured.
- **Let the smallest pieces of detailed houses wait.** Two rebuilt streets put hundreds of windows and chimneys in Warsaw's opening view. `smallOnes` in `engine/heavy.ts` puts them in `<square>-small.json`, which loads right after the first view. A place with few such houses isn't changed.
- **Prove that it looks the same.** Compare pictures of the opening view, from above, at street level, at sunset and at night. Across the 13 places we had then, at most 0.05% of the pixels changed.

Older lessons that still hold:

- Show the plain city first, then fade in photos and trees.
- Save three photo sizes by distance, with smaller copies for phones.
- Leave out small, unnamed buildings far from the center before you leave out anything people would notice.
- **Count the lawns too.** Warsaw's mappers drew every strip of grass: 32,000 green areas, three times London's, and over a third of the map data. That put it over the 2.5 MB limit. `fewLawns` in `builder/scene.mjs` now leaves out the smallest ones far from the center when a map has more than 12,000.
- **Memory matters as much as the download.** Paris downloads about as much as London, but its sloped roofs and courtyards filled about 400 MB of memory, against 53 MB for London's. Phones have little to spare. When you add geometry for a whole city, count its corners first.
- **Share corners, and fill typed arrays.** `cornersOf` in `engine/corners.ts` reuses the corners that two triangles of a wall have in common, and writes numbers straight into a `Float32Array`. Every building, bridge, overpass and light landmark goes through it. That took about a quarter off the memory in every city, and the shapes stayed the same. Use it for any new geometry, and read shapes through `shapes()`, which handles shared corners.
- **Simplify what stands in for many.** Tokyo first took 359 MB of graphics memory against 220 MB for London. Its joined blocks had about eight corners each and rooftop machinery that small houses don't have, and raised roads kept every corner loose. Outlines may now stray 4 m from the houses, `joinedFrom` in `scene.json` tells the viewer to leave those roofs bare, and raised roads and flat roofs share their corners too. That took it to 274 MB, and it opens and runs as fast as London.
- **A very long landmark is simplified until it fits.** `npm run landmark` removes more small detail from the light shape of a palace such as the Louvre, and keeps the detail up close.

### Loading squares as people move

Philadelphia alone opts in. The same viewer and preparation step work for other places. The camera chooses which buildings to keep, and in the Bay preview also which trees and aerial details. Ground-level roads, water, exact heights and the paint layer still cover the place.

#### Enable a place

1. Read the exact `id` in the place's `place.json`. Add it to `STREAMED` in `packages/opencities/src/streamed.mjs`. For example, to try London and keep Philadelphia, use `export const STREAMED = new Set(["us/philadelphia", "gb/london"]);`.
2. Run `npm run prepare-data -w site` from the repository root. Check that `site/public/places/gb/london/place.json` has `squares.stream` set to `true`. Restart `npm run dev`. Keep generated files out of Git. To revert, remove the ID and rebuild.
3. Compare the opening view, a long pan and a turn at street level. Start walking, drive, change rides and use the small map to move across town. Watch for missing walls, trees and changes in ground height. Run `npm run speed -- gb/london` before and after. Run `npm test` and `npm run check`. With the site running, `CHANNEL=chrome node site/scripts/check-tiles.mjs` and `CHANNEL=chrome node site/scripts/check-streets.mjs` check recovery and movement in Philadelphia.

#### Connecting two places

**Roaming goes on into the next place.** Someone who walks, drives or flies out of one map continues in the next, like a new region in a game. `regions.ts` works out the neighbors from each place's `center` and `reach`, so a new place that touches or overlaps another connects with nothing to set up. Three things stay separate: the map's square says what can be drawn, the city's real border says which city someone is in, and a joining area fills a gap. The border is in `border.json`, from OpenStreetMap, and `npm run border -- places/us/camden` reads it again. The city changes 100 m past it. Where nobody has a border, or within 300 m of the end of a map, it is the map someone is deepest in. The ordinary map goes on into the next city too: both are drawn in one picture, split along the border, and the name and address change as the view crosses. The map someone roams with names the next city in blue, and a click on the name, or on any spot past the edge, goes there. So let neighbors overlap by a kilometer or more around their border. `npm run neighbors` compares the ground, bridges and wide roads of every two maps that overlap, and pull requests must pass it. The next map loads hidden from 1,500 m before the change, then rests, and at most two are open. Someone who gets there first waits at the edge. Two places with a gap need an area between them, listed in `examples/links.json`, as the Bay Bridge is between San Francisco and Oakland. With the site running, `node site/scripts/check-regions.mjs` crosses the bay both ways. Heights pass between maps as meters above the sea, so every map has to say how high its own zero is. See "Keep every place ready for the shared map".

Roads carry on too. Someone on a bridge stays on the same deck, even where the two maps hold it a few meters apart. `node site/scripts/check-travel.mjs` drives, walks and flies both ways over the Bay Bridge and the Benjamin Franklin Bridge, so add a route there for each new crossing. If the car stops, look for a building drawn through the road. A road through a hill needs `tunnels` in `place.json`: both ends as latitude, longitude and meters above the sea, the width, and the height of each deck over the lowest. A building on two maps, such as a bridge tower, is shaped once and used on both.

If the player jumps up or down where two maps meet, compare the road heights on both maps in each direction. Find a stretch where both decks agree. The [Bay Bridge](examples/bay/bridge/place.json) uses `preferred` to keep the bridge map in view up to that stretch. Both maps then draw the bridge from the bridge map, so people always travel on the road they see. City names and pages still follow the real border. Draw the outline as pairs of latitude and longitude, without crossing the line or repeating the first point. Only a joining area can use it, and only within its reach. Keep the cities’ real borders in `border.json`. Leave it out where the usual crossing works.

For a larger region, keep the cities independently usable. The [Bay crossing example](examples/bay/EXPANDING.md) uses overlapping areas, one geographic camera and at most one neighbor beside the active place. Run `node site/scripts/prepare.mjs --bay` for an isolated preview. A missing detail square retries individually there. A missing area leaves the last usable map on screen. Test the return trip and a dropped connection before extending the route. Check bridge supports for duplicate building outlines and keep aerial coverage consistent across both seams. For a drive, keep one car simulation outside both maps and convert road heights to the same reference. Test a missing destination while the network is otherwise healthy. The connector map may extend beyond its road, so check both edges before advancing.

#### Keep every place ready for the shared map

One day all places will be one map, as planned in [docs/shared-map.md](docs/shared-map.md). Philadelphia and Camden already work that way on a test page. Two things have to be true of each place now, or it can't join later. `npm run new` takes care of both, and `npm run check` tests them.

- **It is on the world grid.** `cut` names each square after its web map tile, as `zoom_x_y`, so a spot has the same tile on every map it is on. Never divide or name anything by its distance from a city's center. `tileOf` in `engine/grid.ts` gives the tile of any spot.
- **It says how high its zero is.** Heights in a map count from its own zero.
  - A map with hills has `low` in the `hills` of `scene.json`: the meters above the sea that its zero stands for.
  - A flat map has no hills, so `place.json` has `elevation` instead: the middle height of its land. Maps from before `low` existed, such as Scottsdale's, use it too.
  - If the check says it is missing, run `npm run elevation -- places/us/chicago`. It changes only that line. Never add it to a map that has `low`.
  - In code, ask `zeroOf` in `engine/sea.mjs`, and never read `hills.low` yourself.

**To look at places on the shared map:**

1. Run `npm run dev`.
2. In a second terminal, run `npm run tiles -- us/philadelphia us/camden`, with any places you like.
3. Open `http://localhost:3517/shared-map`. The buttons switch between the shared map and today's, from the same spot. The page is only on your own computer, and its shortcuts are views of these two cities.

If a place is refused, the message says what the tiles can't hold yet. That isn't a mistake in the place, and it can still be added to the site.

**When you add a new kind of thing to the map,** such as a new shape or layer:

- Give it a real position on Earth, and a height that `zeroOf` can turn into meters above the sea.
- Keep its OpenStreetMap id, so it is drawn once where two maps have it.
- Teach `site/scripts/tiles.mjs` to cut it, or add its name to `LATER` there, so a place with it is refused and not drawn without it.
- Add it to `site/tests/world.test.mjs`.

**Detail belongs up close.** A detailed building needs a simple version for far away, and a file of its own that loads nearby. The site does both by itself, in `engine/heavy.ts` and `engine/near.ts`. Keep it that way for anything new, and never load full detail for the whole city. "Detailed buildings" in `docs/shared-map.md` has the limits.

**When you change what a visitor downloads,** think of 500 cities. Never add a file that lists every place and grows with each one, and load only what is near the visitor. `regions.json` still lists every place, and the shared map is meant to replace it.

What we learned:

- **A missing height isn't the sea.** Scottsdale's zero is 331 m up, Chicago's 181 m and Mexico City's 2,241 m, and all three were read as 0. Nobody noticed, because none of them has a neighbor yet.
- **Washington is drawn flat but isn't.** Its ground has about 85 m between low and high, and the map never held it. Its `elevation` of 24 m is only a middle, and the Potomac is really at the sea. It needs real ground heights before it can join Baltimore.

#### When people can't get from one city to the next

In December 2026, nobody could drag the map from Philadelphia to Camden, though every automatic test passed. This is what went wrong, so it doesn't happen again.

| What people saw | Root cause | What we changed |
| --- | --- | --- |
| The map ended at Philadelphia's east edge, with no Camden across the river | Only roaming joined the cities. The ordinary map still held one city, and its camera stopped at the edge | `engine/beside.ts` draws the neighbors in the same picture. A small map of who owns each spot makes every spot belong to one city, so nothing is drawn twice |
| On the live site, a returning visitor had no Camden label and flew into empty gray | Browsers could keep `regions.json` and `place.json` for an hour, and use an old copy for a day after that. An old copy most likely hid the new neighbor | Both files are now checked for a newer version on every visit, by the header in `next.config.ts` and by `cache: "no-cache"` where they are read |
| The blue name of the next city, and spots past the edge of the small map, did nothing when clicked | They were drawn, but nothing listened for the click | Both now go there |
| The view sometimes jumped back after crossing | The map changed in the middle of a drag, so letting go counted as a click on the new one | The change waits until the drag ends, and a release without a press is ignored |
| The name changed 600 m too early | The middle of the overlap decided, not the border | The real border in `border.json` decides |

**Why the tests missed it:** they started on the bridge, with someone already roaming, in an empty browser. Real visitors start on the ordinary map, and some have been here before.

**When you add a neighbor, or change how maps join:**

1. Let the two maps overlap by at least a kilometer around the border, and run `npm run neighbors`. It also says when a place has more than three neighbors close to one spot. A place can have any number, and the three closest in view are drawn, so the farthest may be missing there until someone comes closer.
2. With the site running, run `node site/scripts/check-regions.mjs`. Add a "drag the map" line for the new pair. Each trip must start where a visitor does and use real clicks and drags.
3. Try it by hand both ways: drag the ordinary map across, then roam across.
4. Try the live site in a browser that visited before the change, not only in a new one.
5. When someone says it doesn't work, first do exactly what they did, in their browser if you can. Ask whether they were on the ordinary map or roaming.
6. Never let browsers keep a file for long if it lists other files or places. Only files named after their content, such as those in `squares/`, can be kept for good.

### One bridge on two maps

On the Bay Bridge, the car dropped about a meter and a half when the map changed. The route and the deck number were right. The two maps had estimated different heights for the same road. Moving the border helped at one spot but left different slopes on either side.

For a straight stretch that crosses a map edge, add a row to `examples/shared-decks.json`. Give `places` the two map IDs (two cities, or a city and a joining road). Give `from` and `to` as [latitude, longitude, meters above sea level]. Use the existing surveys to choose a common grade. Put both ends inside one continuous road on each map, with room for the car to cross at speed in either direction. Give stacked decks and separate carriageways their own rows. Leave the generated scenes alone.

The build looks for a single road within 2 m sideways and 4 m vertically on each map. It refuses bends outside that range, ambiguous matches and grades over 10% on the new stretch or either join. Check the road again if either survey changes. The same points go into the map squares and the whole map, so the drawn surface and the wheels agree.

Add a route in `site/scripts/check-travel.mjs` and drive both ways. Check the height, speed and deck at each change and the slope in the frames on both sides. A return trip along the same line can miss another road overhead or alongside it. On the Ben Franklin Bridge, the return test retraced the eastbound road. A separate westbound drive caught a 2 mm difference on the other carriageway. Check the starting height too, since a nearby path can put the car on a different deck.

Walk both ways and try a slow download. On the Ben Franklin Bridge the map sometimes changed 110 m farther along on foot, beyond the first shared stretch. Match the roads through the crest and down the other side. Check the joins off center too, since even a flat section can end at different spots on the two maps.

Watch the drive from behind the car as well. The scenery can change hands before the player does. Clipping the car along with the road once hid it for three seconds on the way into Philadelphia. The viewer now keeps the player in view, lines up the scenery by latitude and longitude, and draws the next frame before showing it at full opacity. Try looking back and turning around. Check that traffic on the same road keeps moving.

**Still open:** the water changes shade a little at a border, because the cities use different aerial photos. Each view can keep the other side of the crossing in memory for a return trip. This hasn't been tried on a real phone.

#### What loads

- **Buildings.** The site applies edits before cutting squares. The checker still sees the original outlines. The viewer ranks visible squares, looks ahead and can keep six nearby squares for a turn back. Street mode puts nearby walls and raised roads first, including those behind the player. It waits for safe footing and nearby trunks before moving into a new area. If a jump on the small map fails, the player stays in place. Retry repeats the jump. On reconnect, the viewer retries missing building and scenery downloads without repeating a jump or changing the selection.
- **Terrain.** The height grid stays in memory so vehicles, buildings and players agree on the ground. Hilly places build exact terrain near the player or camera and use simpler geometry farther away. Adjacent patches use the same edges. This reduces geometry memory at the cost of extra draw calls.
- **Trees and photos.** The site groups trees into 400 m cells. Three small photos cover the map while sharper tiles arrive. A 4 by 4 texture holds up to 16 nearby photo tiles, each with a border from adjacent pixels. Missing tiles fall back to the small photos. Places without photos can still load trees. For now only the Bay preview loads them this way. In Philadelphia the tiles left out the woods in Fairmount Park, blurred the ground from above and drew dashed lines on large roofs, so `prepare.mjs` keeps whole files on the site until the pictures match.
- **Loading and release** use up to six building requests at once. Each has eight seconds. A square that fails is tried again after one second, and then cut from the whole map after three more. If the opening squares take more than 2.5 seconds, the base appears while downloads continue. The viewer checks downloaded files against the prepared map. Releasing a square removes its tap targets, shadows and graphics together. Estimates reserve space until the renderer can count the compact vertex and index arrays. The 90 MB small-screen and 150 MB large-screen limits cover these arrays for streamed squares only. They exclude the rest of the scene and temporary work. Scenery uses three more requests with the same time limits and two retries against the original tile. It has a separate 9 or 12 MiB working estimate.
- **Embedding.** Use `mountCity` as before. Inspect `city.tileStatus()`, `city.sceneryStatus()` and `city.terrainStatus()`. Connect `onTileError` to `city.retryTiles()`. Explicit `city.complete()` and links to unloaded buildings from above can still load and keep every building until the place closes. Scenery continues to follow the camera. Pass `streamBuildings: false` for the original scene.

## By kind of place

- **Big cities:** the skyline and the waterfront carry the view. Expect the map to have many recorded heights and real sections downtown, and few farther out. Around New York there are about 97,000 buildings within 6 km, so most of them can't be drawn. When water divides the city, the shore the map is centered on is kept fullest.
- **Very dense cities:** Tokyo has about 319,000 buildings in 6 km, twelve times what can be drawn one by one. When a map has more than ten times the limit, `builder/scene.mjs` draws the large, tall and named ones, and `builder/blocks.mjs` joins the small houses between them into simple blocks that never cross a street. The blocks are not real outlines, and they can't be tapped. Estimates for missing heights must use all the buildings, not only the ones drawn alone: those are the tall ones, and they once made the Imperial Palace's guardhouses 40 m high.
- **Map files have edges.** A city's extract may end just past the map, and a coastline cut there can flood the land or fill the sea. Look at the coast first, and use the region's file if it breaks.
- **Towns:** expect almost no recorded heights. Pitched roofs, trees and the main street matter most. Fix the town hall, the church, the library and the campus by hand.
- **National parks:** Yosemite was the first. What it taught us:
  - **Center the map on the sights,** not on the park. The middle of a park is often empty, and most parks are far larger than one map. `--at "37.737,-119.603" --reach 7000` holds Yosemite Valley from Tunnel View to Half Dome.
  - **Cliffs need the survey's own heights.** In US parks, the builder reads ground from USGS 3DEP every 20 m, and falls back to the open terrain tiles, which blur a wall into a hill. At El Capitan, Half Dome and Glacier Point the map is within about 3 m of USGS.
  - **A photo from above is a smear on a wall.** Where the ground is steeper than about 50 degrees, the viewer draws granite in the photo's color instead (`granite` in `engine/shaders.ts`). Its stains and cracks are made up.
  - **Mountains can't stop at the edge.** `beyond` in `scene.json` holds coarse ground out to 20 km, with its own photo, `beyond.webp`. Nobody can walk there.
  - **Waterfalls** come from `waterway=waterfall` points that have a name and a height of 20 m or more. The map marks some at the top and others at the foot, so `builder/falls.mjs` finds the steepest piece of the stream nearby that drops as far. Widths are typical, and every fall is drawn with spring water, even those that are dry by late summer.
  - **Labels** show the peaks and falls that the most Wikipedias write about, up to eight at once, and falls without an article by their height, and never through a hill.
  - **Every name opens a page.** `npm run sights` matches each peak and waterfall named on the map to its OpenStreetMap node, then to Wikidata. A sight without a `wikidata` tag still gets a page, with less to say, so adding the tag on OpenStreetMap helps everyone. The view turns to the side where the ground falls away, because a summit often stands far behind its famous wall, as El Capitan's does.
  - **Trees** stand nearest the roads and lowest in the valley first, because a park has more than can be drawn. They are conifers when the style says `conifers`.
  - **A wide map needs to know where people look from.** On Mount Fuji's map, the summit and the lake viewpoints are 17 km apart, with forest in the middle. `--near` and `--mid` put the sharper photos on the sights, and `photoSpots` in `place.json` keeps them for the next rebuild. Streamed photos (`scenery`) still expect centered ones, so don't combine the two yet. Buildings and trees are then fullest around those spots, the opening view and the walking start.
  - **Clear air:** haze hides everything past about 14 km. `clear` in a style moves it further out, so Fuji can be seen from the lake.
  - **Photos pieced together from many years look like a quilt.** Around Fuji, neighboring pieces of Japan's aerial photo come from different seasons, and one has clouds. `builder/japan.mjs` takes the color from one clear day of the Sentinel-2 satellite, and only the fine detail from the aerial photo. The snow on the summit is what lay there on May 17, 2023.
  - **Summits come out low.** The open terrain tiles cut off sharp tops, so `raisePeaks` lifts each one to the height the map gives.
  - **Trees stop at the tree line.** Add it to `TREELINE` in `builder/sections.mjs`, with its source. Buildings above it become one low story, because the usual estimates put office blocks beside Fuji's summit shrine.
  - **In a park, mappers count the floors of hotels first.** Too few known heights would make every large building as tall as a hotel, so the builder ignores them when they are under 5 percent.
  - **Building heights** are nearly all estimates. `npm run measure` relies on a list of scans that leaves Yosemite out, though USGS has the 2019 scan as separate files.
  - **A fiord needs a view along the water.** Fiordland is centered between Mitre Peak and the village of Milford Sound, and opens looking up the fiord. The famous falls drop straight into the sea there, so check that each one starts on the cliff and ends at the water.
  - **Without infrared, find trees by height.** In Milford Sound, anything over 3 m in the laser scan that isn't a building counts as a tree. Where the scan ends, the satellite's green does. Set `conifers` only where they grow: Fiordland's forest is round-crowned beech.
- **High mountains outside the US:** Sagarmatha (Everest) was the first. What it taught us:
  - **The world's heights cut off sharp summits.** They put Everest 98 m too low and Lhotse 86 m. `raisePeaks` in `builder/ground.mjs` raises the ground around each peak that has a height (`ele`) on the map. It never lowers one, and it ignores a difference over 150 m as a likely mistake. US parks use the survey's heights and don't need it.
  - **Two other sources didn't help.** Copernicus GLO-30 is as low at the summit. Japan's ALOS World 3D is closer, but its [terms](https://earth.jaxa.jp/en/data/policy/) ask people to give notice before commercial use, which doesn't fit an open license.
  - **Satellite photos work for mountains.** Sentinel-2 is open, covers the world, and shows 10 m in a pixel. That is fine for a mountain and far too coarse for a city. For another range, add its `area` to `PHOTOS` with the items of one clear day. Look at a few days first, because snow, clouds and long shadows change everything.
  - **Read the separate color bands (B04, B03, B02).** In the ready-made color picture, all sunlit snow is burned out to pure white. One satellite tile also often stops in the middle of a map, so list every tile that day has.
  - **Leave snow alone.** Evening out the light, as we do for aerial photos, turns snow gray and its shade yellow. `snowy` in `PHOTOS` turns that off.
  - **A place can have no roads and no trees.** Everest was the first, and an empty list of cars stopped the viewer from drawing. Look at such a map up close, from above and from the street.
  - **Some summits are still too low.** Lhotse Shar is about 190 m under its real height, and Lhotse Middle about 380 m, because the difference is over the limit for blur. A better open survey would fix them.
  - **Name the famous spots, not only the summits.** People look for Everest Base Camp first. List such spots in `named` in `place.json`. A camp sits low, so its name is hidden by any ground in front of it, checked every few meters near the eye. A page view of 3,200 m suits a 10 m photo; closer looks blurry.
  - **Rock and air belong to the style.** `rock` sets the color of cliffs and keeps the photo's snow on them. `clear` sets how far people see, because Everest is almost 10 km from its best viewpoint.
- **Hong Kong has its own country code,** `hk`, but the map files it under China. `countryOf` in `builder/places.mjs` sets it, because the code decides the folder, the side of the road people drive on and the name in each language. Macau would need the same.
- **Places outside the US:** the builder uses the style's ground colors where it has no aerial photos. In Vancouver, we subtracted [LidarBC](https://lidar.gov.bc.ca/) ground heights from surface heights inside each footprint to estimate roofs. The City's [2009 survey](https://opendata.vancouver.ca/explore/dataset/building-footprints-2009/) separates wings of older landmarks. Check newer construction against the scan.
- **Germany:** Düsseldorf was the first. What it taught us:
  - **A TV tower mapped in pieces can lose its shaft.** OpenStreetMap has 17 pieces for the Rhine Tower, and the map kept only the pod and antenna. Its `buildings/` file now stacks sections with the same widths and heights. Look at every tower from the ground up.
- **A mountain city without open photos or heights:** Bariloche, in Argentina, was the first. What it taught us:
  - **Give it mountains.** A `box` with `mountains: true` in `CITIES` in `builder/records.mjs` is enough to draw the Andes past the map's edge. Set `clear` in its style too, or haze hides them. It used to work only in parks.
  - **A satellite photo suits the mountains and not the streets.** At 10 m in a pixel it hid the street grid downtown. `photo: 0.35` in the style keeps its color on the slopes and lets the streets show.
  - **The map lacks most houses.** Downtown is nearly complete, but whole neighborhoods uphill had streets and few buildings: OpenStreetMap had about 3,500 buildings, and Overture about 54,000 more, found in photos by Google and Microsoft. `builder/overture.mjs` reads only the parts of Overture's newest files that cover the map, straight from its public bucket, and leaves out what came from OpenStreetMap. They fill the gaps as `houses`, the way Rio's do, joined into blocks with the usual height for their size, because Overture has no heights there. Any city can use it: give its `box` in `CITIES` `outlines: overturePieces, houses: unmapped`.
  - **A house number can end up as floors.** A housing estate at number 15 had 15 floors, and came out as a 51 m wall. List the tallest buildings after the build.
  - **Argentina's copyright law names no exception for buildings in public places.** The Centro Cívico and the cathedral are by architects who died after 1980, so they are a few simple sections, not detailed models.
- **Kazakhstan:** Astana was the first. What it taught us:
  - **Its exception for buildings in public places leaves out commercial use** ([Wikimedia Commons' summary](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Kazakhstan)). So Bayterek, Khan Shatyr and the Nur Alem sphere are simple sections, not detailed models.
  - **Check the floor counts of famous towers.** Transport Tower had 25 floors on the map and has 34, which made it 86 m instead of 155 m. Abu Dhabi Plaza was too tall: 382 m on the map, and 310.8 m when finished.
  - **A city that changed its name keeps the old one in some languages.** The Japanese and Hindi names still said Nur-Sultan. Compare `names` in `place.json` with Wikidata.
  - **Cones inside cones make a tent.** Khan Shatyr is a few `pointed` sections, each narrower and taller than the last, which gives its hollow curve.
- **Hawaii:** Honolulu was the first. What it taught us:
  - **The US aerial photo covers Oʻahu too,** but the server was often too busy, answering 502 or 504 for minutes at a time. Finished pieces are kept, so run `npm run new` again later, and `npm run measure` after it. White roofs came out mint green, so `photo: 0.45` in the style shows less of the photo.
  - **The photo has no summer date there,** so no trees are planted from it. The woods and single trees come from the map.
  - **The 2020 scan marks no roofs or plants.** Heights still come out well: Diamond Head's summit is 232.0 m, as the state park says. A tall tower leaves a shadow with no points beside it, so an empty patch isn't a low roof.
  - **A block can be drawn as high as its tower.** Some mappers tag the outline of the whole block as a tall building part, on top of its real podium and tower. Marco Polo, Waihonua and two hotels were giant slabs. After measuring, compare the large tall sections with the scan, and list the right ones in `buildings/`.
  - **Whole neighborhoods had almost no houses,** such as Kaimukī and Kapahulu. Overture had 15,000 more, and `--most 44200` left room for all of them. When every house fits, each now keeps its own outline, and they are joined into blocks only when they don't. The laser scan then measures them like any other building. A few harbor cranes come in as buildings too.
  - **A mountain can be a landmark in a city.** Diamond Head has a `shape` of blocks along its rim, like a bridge's, with the summit first, so the pin stands there.
- **Bridges:** sample the road along its center line and remove returns from towers and overhead signs. Check both ends against the viewer's ground grid. At Lions Gate, the north approach needed about 7 m of adjustment to meet the coarser ground. Leave the raised road out of the ground streets so cars only cross on the deck.

## Limits today, and ideas to try

**The next big step** is one shared map in small tiles, from Philadelphia to New York and in time the whole Earth. The first two cities work on a test page. The plan and its rules are in [docs/shared-map.md](docs/shared-map.md). Read it before you change how places are stored, cut or joined.

| Limit | Ideas |
| --- | --- |
| `npm run measure` reads only US scans and Turku's | Add other public scans to `OWN` in `builder/scan.mjs`, as `builder/turku.mjs` does, or their official heights to `builder/records.mjs` |
| Buildings newer than the scan keep their map height, which can be wrong | Official records, or a newer scan |
| Window patterns, and most wall colors, are typical and not real | Read them from openly licensed photos, and record which ones are real |
| Aerial photos cover only the lower 48 US states, Oʻahu, France, Rio de Janeiro, Turku, Milford Sound and Mount Fuji, with satellite photos around Everest | Add a country to `PHOTOS` in `builder/ground.mjs` |
| Ground heights are 20 to 32 m apart, and outside US parks and Milford Sound cliffs look soft. Arches, caves and overhangs can't be drawn | Finer ground near famous spots, separate models for them, and other countries' elevation surveys |
| Outside the US, bridge road heights are estimated from the water they cross and a typical slope | Read them from other countries' scans |
| Railway bridges, elevated trains and walkways aren't raised | Extend `builder/roads.mjs` to tracks and paths |
| Freeways in trenches are drawn at street level | Cut the ground open along them |
| Landmarks and contributed buildings show all their detail up close, but the ordinary buildings around them are plain at every distance | Load detailed walls, shopfronts and street furniture block by block, the same way |
| A place is limited to a 10 MB download, and to 26,000 buildings and 6 km from the center, or about 44,000 buildings and 15 km when asked for. Trees can't be saved past 16 km, and on maps wider than about 13 km (8 km in the mountains) the ground heights are further apart, to save memory. Except in Philadelphia, the whole map loads in the end | Try loading on demand in more places and simplify distant scenery |
| Trees share a few typical shapes and keep their leaves all year | Local species and seasons |
| Automatic checks cover format, position, size and whether a source is listed. They can't tell whether a fact is true | A checker that opens each source and compares it with the fact |
| Places don't update when the map changes | A scheduled job that finds changed buildings and opens a pull request |

## Mistakes to avoid

- **Don't rebuild Chicago, San Francisco, Scottsdale, Vancouver or Washington with `npm run new`.** Their scan detail would be replaced by estimates, so the command refuses.
- **Don't edit `scene.json` by hand.** Put improvements in `buildings/`, which survives a rebuild.
- **Don't hide a guess.** Say what you estimated in `notes`. An honest gap is better than a confident mistake.
- **Don't trace Google, Apple or Bing,** even to check a shape. It would put the whole project's license at risk.

## Seen from the street

People can walk around every place, so the same data is also seen from eye level. Nothing extra is needed to make a place walkable.

- **What comes from the map:** where streets run, how wide they are, building outlines, bridges, hills and trees.
- **What is typical, not recorded:** sidewalks, lane lines, crosswalks, lamp posts, traffic lights and shopfronts.
- **Shop signs** (`explore/shops.ts`) are real names from `street.json`, hung on the nearest wall that faces a street. A shop with no free wall, or on another floor, gets no sign. The wall is our choice, so a sign can be a few meters from the real door. Opening hours show only when they are fully understood.
- **Traffic lights** (`explore/posts.ts`) stand where two main streets cross, and change in turns. While someone roams, traffic stops at red, waits behind other cars and brakes for people (`engine/traffic.ts`). Pieces of a main street are joined first, because the map often splits a street at every crossing. Countries that drive on the left are listed in the same file, by the code a place's id starts with. They, the lamp shape, the signs and the opening hours come from zhou-boxuan.
- **Collisions** use building outlines and bridges (`explore/collide.ts`), and trunks, lamp posts, traffic lights and traffic (`explore/things.ts`). A tree recorded in the middle of a drawn road is passed through, so it can't block the street.
- **Buildings without a map id** can't be tapped, but they must still stop people who walk. `solidsOf(data, ground, true)` includes them.
- **How high people can go** (`explore/jump.ts`) is 1,000 m above where they first jumped, or 300 m above the highest ground on the map if that is more. Bigger jumps and a faster dive come with it, so a new park needs no settings.
- **Roofs:** people jump very high and land on roofs, so `explore/roofs.ts` reads the roof that is drawn, not the recorded height.
- **The car** (`explore/car.ts`, `drive.ts`, `jets.ts`) is an original design by zhou-boxuan, made by `site/scripts/art/car.mjs`. Jumping, hovering and coming down fast (hold Shift, or Down on a phone) work the same on foot and in the car. The first jump turns hovering on by itself, so people stay up until they turn it off or come down. Hovering stays still in midair until someone goes forward. Holding forward builds up speed over three seconds, on foot, driving and flying (`explore/rush.ts`). Holding it for five goes into top gear, about twice as fast on the ground and 2.5 times in the air, and the map then loads farther ahead (`street-stream.ts`, `regions.ts`). People wear a jetpack for it (`explore/jetpack.ts`), an original design built in code. Raised roads have railings that keep the car on, so a road that stops in midair shows up quickly when you drive it. The idea of jumping on jets of compressed air comes from a real car shown in October 2026, but nothing else is copied from it.
- **Other things to ride** (`explore/rides`) are a magic carpet, a giant rubber duck, a bathtub and a little flying saucer, and the car comes in six paints. Each is made in code from simple shapes, by zhou-boxuan, and is loaded only when someone picks it. They all move and collide as the car does (`drive.ts`), so a new one needs only a `Design`: its shapes, how high it floats, where the person sits and how (`cross`, `astride` or `bench`, in `avatar.ts`), and its own movements and trail. The person sits on them in the open, so they use the avatar's lights and have none of their own. Add its name to `RIDES` in `explore/kit.ts`, a drawing to `DRAWN` in `site/src/components/walk.tsx`, and its name in every language.
- **One list, chosen while roaming.** Walking, rides and flying gear are one choice (`WAYS`), behind one large button. People see each change on the person right away, so nothing has to be decided before they start. `use` in `explore/index.ts` makes every change, in the middle of a drive or a flight too. New gear is fitted to the body at rest (`wear` in `avatar.ts`), whatever it was doing. Everything works on the ground and in the air, and is seen in both: gear is carried, walks along, or glides (`glide` in `gear/index.ts`), and Hover takes off.
- **Other ways to fly** (`explore/gear`) are a bunch of balloons, a big bird, a broom and a cloud. Each one is a pose for the body (`gear/pose.ts`) and something to hold or stand on, with the same four calls as the jetpack, so flying itself is the same for all of them. `lean` is how far the body tips forward at speed, and `trail` is what it leaves behind. Add a name to `GEAR` in `explore/kit.ts`.
- **Everything here is peaceful.** Nothing to ride or to carry may be a weapon or hurt anyone.
- **Music** is kept outside this repository too, for the same reason. Each place in `THEMES` in `site/src/lib/music.ts` opens with its own tune, in a style people know the city for, and then plays the shared tracks in a random order. A place without one starts with the shared tracks, so a new place needs nothing. Contributors may suggest one: see "Suggest a tune" in `AGENTS.md`.
- **Avatars** are kept outside this repository, like the music, because their license doesn't let others reuse them. The local site loads them from opencities.dev's storage. A person and an outfit are separate files on the same skeleton, so any head fits any outfit: `heads/a.glb` with `outfits/astronaut.glb` is the avatar `a+astronaut`. The people on the "Roam around" button are one picture, `looks/crew-trio.webp`, drawn from the same avatars, rides and gear. Pictures there are kept by browsers for a month, so give a new one a new name.
- **Ideas to try:** better trees up close, and the ground of parks and plazas.
