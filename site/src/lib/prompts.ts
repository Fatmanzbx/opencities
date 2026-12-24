import { REPO, SITE } from "./brand";

export type Job = "place" | "area" | "building" | "business" | "style";
export type About = { place?: { id: string; name: string }; subject?: string; building?: { id: string; name?: string; at: [number, number] } };

const start = `Set up first:
1. If you are not already in the OpenCities repo, fork and clone it: gh repo fork william-wei-zhu/opencities --clone (or clone ${REPO} if I have no GitHub login yet).
2. Read AGENTS.md. It has the file formats, the style standard and the rules on sources.
3. Run npm install.`;
const finish = (building?: string) => `Before you finish:
1. Run npm run check and fix everything it lists.
2. Run npm run dev (again after every edit), open http://localhost:3517 and look at the result. Compare it with what your sources say.${building ? " For close-up pictures: node site/scripts/shots.mjs pictures " + building : ""}
3. Show me what you made and where each fact came from. Once I agree, open a pull request.

Never copy or trace anything from Google Maps, Google Earth, Street View or Apple Maps. If you can't find a source for a fact, leave it out.`;

/** One message that gets any coding agent from nothing to a pull request. */
export function promptFor(job: Job, { place, subject, building }: About) {
  const where = place ? `${place.name} (places/${place.id})` : "the city I name";
  const what = subject?.trim();
  const task: Record<Job, string> = {
    place: `Help me add ${what || "[your city, town or national park]"} to OpenCities, an open-source 3D map of real cities and national parks.`,
    area: `Help me improve ${what || "[a neighborhood, park, campus or street]"} in ${where} on OpenCities, an open-source 3D map of real cities.`,
    building: building
      ? `Help me improve a building on OpenCities, an open-source 3D map of real cities: ${building.name ?? "an unnamed building"} in ${where}, map id ${building.id}, at ${building.at.join(", ")}.`
      : `Help me improve ${what || "[a building]"} in ${where} on OpenCities, an open-source 3D map of real cities.`,
    business: `Help me add ${what || "[a business]"} in ${where} to OpenCities, an open-source 3D map of real cities.`,
    style: `Help me improve how OpenCities looks in every city: ${what || "[trees, water, light, windows or roofs]"}. OpenCities is an open-source 3D map of real cities.`,
  };
  const steps: Record<Job, string> = {
    place: `Then:
1. Run npm run new -- "${what || "City, State or Country"}". It checks that the place qualifies and builds a first version from open map data.
2. Pick or add a style in packages/opencities/src/engine/styles.ts that matches the real local materials.
3. Improve the two or three landmarks people would look for first, using the building format in AGENTS.md.`,
    area: `Then:
1. List the buildings there and what is missing: wrong heights, plain shapes, missing names.
2. Suggest the five that would make the biggest difference, and ask me which to do.
3. Add one file for each in places/<country>/<city>/buildings/.`,
    building: `Then:
1. Research its real height, shape, materials, year and architect from official or open sources.
2. Write ${building && place ? `places/${place.id}/buildings/${building.id}.json` : "places/<country>/<city>/buildings/<map id>.json"} with its facts, each with a source and date, and its shape as sections.
3. Make the shape match the real one: setbacks, towers, roof and colors.`,
    business: `Then:
1. Confirm the name, address and hours on its official website.
2. Find the map id of its building in facts.json or on ${SITE}.
3. Write places/<country>/<city>/businesses/<name>.json.`,
    style: `Then:
1. Read STYLE.md, then the engine in packages/opencities/src/engine.
2. Make the change, keeping it as fast as it is now on a phone.
3. Take before and after pictures of three cities for the pull request.`,
  };
  return [task[job], start, steps[job], finish(job === "building" && place && building ? `${place.id}/${building.id}` : undefined)].join("\n\n");
}

export const usePrompt = (place: { id: string; name: string }, idea?: string) => `Help me use a 3D city from OpenCities in my project${idea?.trim() ? `: ${idea.trim()}` : ""}.

OpenCities is an open-source 3D map of real cities. I want to start with ${place.name}.

- Quickest: import { mountCity } from "${SITE}/opencities.js" in a module script, then mountCity("#city", { place: "${place.id}", onPick: (picked) => {} }). The element needs a height. mountCity returns a function that removes the city, and onReady gives you controls: zoom, turn, tilt, reset, goTo([lat, lon]), select(buildingId), needsHelp(true) and weather("snow").
- Raw data: ${SITE}/places/${place.id}/place.json, scene.json, facts.json and edits.json. All places: ${SITE}/places/index.json.
- Formats and source code: ${REPO}, file AGENTS.md.

Look at my project first, then suggest the simplest way to add the city and build it.

Keep the credit line the viewer shows in the corner. The code is MIT. The city data is ODbL: credit OpenStreetMap and OpenCities, and share improvements to the data under the same license.`;

export const embedCode = (id: string) => `<div id="city" style="height: 500px"></div>
<script type="module">
  import { mountCity } from "${SITE}/opencities.js";
  mountCity("#city", { place: "${id}" });
</script>`;
/** Works in any agent, since each one knows how to add a server to itself. */
export const MCP = { prompt: `Connect yourself to the OpenCities MCP server, so you can look up real cities and buildings in 3D.

- Name: opencities
- Address: ${SITE}/api/mcp
- Type: remote, streamable HTTP. No key or sign-in. Read-only.

Add it to your own MCP settings for all my projects, using your built-in command if you have one. Check your current docs if you are unsure of the format, and keep my other servers as they are. Tell me if I need to restart you. Then call list_places and show me what is there.` };
