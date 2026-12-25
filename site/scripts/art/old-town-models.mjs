// Draws the Old Town of Warsaw's 3D models and puts them on the map again: all of them, or the ones you name.
//   node site/scripts/art/old-town-models.mjs [syrenka barbican ...]
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const W = "places/pl/warsaw/", LASER = "https://www.geoportal.gov.pl/pl/dane/numeryczny-model-pokrycia-terenu-nmpt/", COMMONS = "https://commons.wikimedia.org/wiki/Category:", OUT = mkdtempSync(join(tmpdir(), "glb-"));
const MODELS = {
  syrenka: { building: "w404150162", name: "Syrenka Warszawska", source: `${COMMONS}Syrenka_in_the_Old_Town_Market_Square`, notes: "Drawn from openly licensed photos by site/scripts/art/syrenka.mjs. The pose, the sizes and the basin are estimated by eye from the photos." },
  barbican: { building: "w249395313", name: "Warsaw Barbican", source: LASER, notes: `Drawn by site/scripts/art/barbican.mjs. The plan follows OpenStreetMap, and the heights of walls and towers follow GUGiK's open surface model. Windows, battlements and brickwork are drawn by eye from ${COMMONS}Barbakan_in_Warsaw. The dry moat around it isn't on the map, so the arches in it are left out.` },
  sigismund: { building: "w238615551", name: "Sigismund's Column", source: `${COMMONS}Sigismund's_Column`, notes: `Drawn by site/scripts/art/sigismund.mjs. The steps, widths and the 22 m of height follow OpenStreetMap. The rest is drawn by eye from photos in that category.` },
  "jesuit-church": { building: "w196756143", name: "Our Lady of Grace Church", source: LASER, notes: `Drawn by site/scripts/art/jesuit-church.mjs. The plan follows OpenStreetMap, and the heights of the nave, aisle and tower follow GUGiK's open surface model. The front, windows and helmet are drawn by eye from ${COMMONS}Our_Lady_of_Graces_church_in_Warsaw.` },
  "st-martin": { building: "w128808348", name: "St. Martin's Church", source: LASER, notes: `Drawn by site/scripts/art/st-martin.mjs. The plan follows OpenStreetMap, and the heights follow GUGiK's open surface model. The front, windows and helmet are drawn by eye from ${COMMONS}Saint_Martin_church_in_Warsaw. The convent's tower beside the church is part of the model.` },
  "city-walls": { building: "w30064670", name: "Old Town City Walls", replaces: "w1564552440", source: LASER, notes: `Drawn by site/scripts/art/city-walls.mjs. The plan follows OpenStreetMap, and the heights follow GUGiK's open surface model. Battlements and openings are drawn by eye from ${COMMONS}Defensive_walls_in_Warsaw. The model includes the Knights' Tower and the Powder Tower.` },
};
const place = readFileSync(`${W}place.json`, "utf8"), run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8" }).trim();
try {
  for (const f of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(MODELS)) {
    const m = MODELS[f], glb = join(OUT, `${f}.glb`), js = `site/scripts/art/${f}.mjs`;
    run("node", [js, glb]);
    console.log(run("npm", ["run", "-s", "landmark", "--", W.slice(0, -1), glb, "--building", m.building, "--name", m.name, "--by", "pablo-mano", "--at", run("node", [js, "--at"]), "--license", "ODbL-1.0", "--source", m.source, "--notes", m.notes, ...(m.replaces ? ["--replaces", m.replaces] : [])]));
  }
  // The command writes place.json again in another layout and adds each source once more, so the file goes back to how it was.
} finally { writeFileSync(`${W}place.json`, place); }
