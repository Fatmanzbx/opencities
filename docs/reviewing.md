# Reviewing a new place

For maintainers and their AI agents. This is the order that worked, so a review takes one pass. The rules themselves are in "The rules for every new place" in [AGENTS.md](../AGENTS.md), and this page never repeats their limits.

Every pull request is merged under the newest rules. Main moves quickly, so if the work is good, bring it up to date yourself and tell the contributor what you changed. Don't send it back for something you can fix in a few minutes.

## Start with one command

`npm run review -- 31` does steps 1 and 2 below: it makes a worktree in `../opencities-pr-31`, merges the newest main, runs every check, measures the speed, takes a picture of each landmark, and writes one report in `.cache/review/31/`. It never pushes, merges or comments.

- **Data lane:** the pull request changes only places and documents. Read the report, compare the heights with their sources, take the tour, and merge.
- **Code lane:** it changes something that can run. The command stops before running anything and lists the files. Read them, then run it again with the `--read` it prints. If the code would be useful without the place, suggest a pull request of its own next time.

**Keep what the contributor chose.** If the checks pass and nothing is wrong on the map, merge it as it is. Don't add optional extras, such as a missing Wikidata number, and don't hold a merge for them.

**Simple shapes are fine.** Don't model a landmark yourself or hold a merge because one is still a plain block. Fix a shape only when the map shows something wrong, such as a tower floating in the air. Suggest the rest as the contributor's next pull request.

## Checklist

Copy this into your notes for each review.

**1. Read before you run**

- [ ] Take the oldest open pull request first: `gh pr list --state open --json number,title,createdAt --jq 'sort_by(.createdAt)'`
- [ ] Read the description, and every change outside `places/`. Read scripts before you run them, because they are someone else's code
- [ ] See what changed in the rules since the branch started: `git diff $(git merge-base origin/main <branch>) origin/main -- AGENTS.md BUILDING.md`

**2. Merge main into it, in a separate worktree**

- [ ] Fix conflicts by keeping both sides' intent
- [ ] Run `npm ci` in the worktree. A link to another folder's `node_modules` tests that folder's code instead
- [ ] Run `npm run check`, `npm run neighbors`, `npm test` and `npm run typecheck -w site`. They don't depend on each other
- [ ] A change to shared code leaves the other places as they were

**3. Bring it up to today's rules**

- [ ] Five landmarks, the most famous first, spread over the map
- [ ] The place and its landmarks have names in every language that has one. Run `npm run languages` if not. You don't have to read them all
- [ ] Anything else `npm run check` names

**4. Check the shapes and heights**

- [ ] No facts are filled in ahead of time. Years, architects, styles and stories come from Exa, as "What a building's page says" in [AGENTS.md](../AGENTS.md) explains. Remove them from the pull request, and say why. A fact that corrects a mistake Exa made can stay
- [ ] Search with Exa. Contributors may cite Wikipedia or Wikidata, and `npm run check` lists where they did. Look for a better page for those. See "Sources" below
- [ ] Open each source and find the number on the page
- [ ] A height says what it includes: the roof, the spire or the antenna
- [ ] Recent towers are finished
- [ ] Open two or three buildings on the live site after the merge, and see that Exa describes the right ones
- [ ] Where sources disagree, `notes` says so
- [ ] If a script in `site/scripts/art/` writes the building files, change the script and run it again. Then compare `sections` before and after

**5. Look at it in Chrome**

- [ ] The opening view shows the best-known landmark, and the skyline looks right
- [ ] Take the tour once, quickly: press "Tour the top 5 landmarks", then "Next" four times, with one look at each stop. Each stop also opens the landmark's page, so there is no need to click them again. If the pull request improves a place that is already live, look at the pictures in the report and visit only the landmarks it changed
- [ ] Close the map, then run `npm run speed -- <place> gb/london` with nothing else running

**6. Merge and finish**

- [ ] Push the fixes to the contributor's branch, so the pull request stays theirs
- [ ] Merge once the checks on GitHub pass. The Vercel check on a fork fails until someone authorizes it, and that says nothing about the code. Only the owner may update `main`, so `gh pr merge` is refused: merge locally with `--no-ff` and push from the owner's account
- [ ] Follow "After a merge" in [AGENTS.md](../AGENTS.md): check the live site, thank the contributor and clean up

**7. Give it a tune**

Do this after the merge, for several places at once if more are waiting.

Music is optional for contributors, so never ask for it or hold a merge for it. Until a place has its own tune, it plays the shared tracks. **Put the tune live without asking William first.** Then tell him the style and send him the file, so he can ask for another.

- [ ] If the contributor suggested one, check it against "Suggest a tune" in [AGENTS.md](../AGENTS.md), above all the rights, and listen to all of it
- [ ] If there is none, or it doesn't fit, make one with Higgsfield, about 120 seconds long. Choose a style the place is known for, with a tempo, meter and instruments that no other place has
- [ ] Set it to -22 LUFS, as AAC in stereo at 44.1 kHz and 112 kbps, like the others
- [ ] Check the file: about 2 minutes, the right loudness, and no long silence. Don't wait for approval
- [ ] Put the file in the music store as `music/places/<country>-<place>.m4a`, never in this repository. To replace a tune, add a number to the name, such as `us-scottsdale-2.m4a`, and set it in `VERSIONS` in `site/src/lib/music.ts`, because browsers keep the old file for a year
- [ ] Add the place to `THEMES` in `site/src/lib/music.ts`, and play it on the live site
- [ ] If a contributor made it, credit them, and add its terms to "Not included: the music" in [DATA-LICENSE.md](../DATA-LICENSE.md)

## Sources

Use Exa to find a better page than Wikipedia or Wikidata. Both are fine from a contributor, and for finding out what to look for. If Exa finds nothing better, keep their link and don't hold the merge for it. The same goes for copies of Wikipedia. `npm run languages` still reads names from Wikidata, so check a landmark's local name with Exa. Look in this order:

1. The building's own site, its owner, developer or architect
2. The city, or the country's heritage register, such as zabytek.pl in Poland
3. For towers, the [Skyscraper Center](https://www.skyscrapercenter.com). It lists the height "to tip" separately from the architectural height, which leaves out antennas
4. Engineers, builders and the trade press

In Warsaw this replaced every Wikipedia link on 12 buildings, and showed that one tower was finished in 2025, not 2026.

## Changing a rule

A new rule counts for every open pull request at once. So add its check to `npm run check` in the same commit, with a message that says how to fix it, and bring the places already on the map up to date with a command, not by hand.

## What slowed us down

Add to this list when a review teaches you something.

- **Warsaw (#21):** it was opened before the landmark tour existed, so the only failed check was the missing list. Eight of Wikidata's names needed correcting.
- **Astana (#22):** every cited fact was right, but two of the five landmarks weren't among the improved buildings, and the map drew them wrong: a mosque as a 24 m box, and a pyramid as a tall block with a small point. Look at all five up close, not only the ones in the pull request. Minarets can be separate buildings on the map, so give each its own shape and list them under `also`.
- **Düsseldorf (#27):** the contributor's 14 models were excellent, but the city's most famous landmark, the Rhine Tower, wasn't among them, and the map drew only its pod and antenna, floating in the air. Nine models cited unrelated Wikidata pages, so open every link, even when it looks right. The files credited a different GitHub account from the one that opened the pull request. Compare `by` and `maintainers` with the pull request's author.
- **Mumbai (#23):** most tower facts cited one Wikipedia list. The Skyscraper Center's list for the whole country covered nearly all of them in one page, and seven towers differed. A landmark can also be several outlines on the map: Haji Ali Dargah's islet, tomb, mosque and sanatorium each had a guessed height of 22 to 25 m, so each needed its own shape. When a shape gets a dome, check that the page doesn't still show the old guessed height from `facts.json`.
- **Exa needs a name to look up.** Two of Bariloche's landmarks had no name on the map, so their pages stayed empty after the merge. Give each landmark a `name` and a `wikidata` number in `facts.json`.
- **Bariloche (#28):** the Museo de la Patagonia is a wing of the Centro Cívico, so arriving at one landmark checked off both. Keep the five at least a few hundred meters apart, and list the wings under `also`. A hilltop landmark can also hide behind a neighbor with a guessed height, so give the neighbor its real shape too.
- **Turku (#31):** the city's own laser scan made the heights excellent, so the weak spot was what a scan can't show: a museum ship without its three masts. When a landmark is a ship, a wheel or a crane, look for its published measurements and an old side view. Check each photo too, because the first "Suomen Joutsen" on Wikimedia Commons is a playground with the same name.
- **Tel Aviv and Kfar Saba (#24, #25):** the Azrieli Center, the first stop of the tour, stood on a false hill of 112 m that no check caught. Look at the ground around the tallest towers, and set `bare` in `builder/records.mjs` if it swells. A rebuild with `npm run new` resets names and heights in `facts.json`, and `npm run languages` replaces landmark names, so compare both with the version before. When one person opens two places, put the second on top of the first and check them once.
- **Itahari (#38):** the Chowk monument stood 17 m from its roundabout, with cars driving through it, because OpenStreetMap's point for a junction isn't its middle. Compare a monument's spot with the roundabout around it. OpenStreetMap had also named private homes after the people who live there. Look through the names in `facts.json`, and leave those out, with their addresses in `about.json`.
- **Honolulu (#41):** the laser scan was from 2020, and two towers kept heights guessed from their floors, about 20 m too tall. After a scan, look up the tallest buildings it didn't measure. A height alone changes only the page, so add one section with the map's outline too. Many homes carried people's names, and nearly all were on the state's register of historic places, which makes the name public. Compare the names with that register, and leave out the others with their addresses.
