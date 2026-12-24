import { REPO } from "./brand";

type About = { place?: { id: string; name: string }; /** What someone wants to do, such as "add Boston". */ subject?: string; building?: { id: string; name?: string; at: [number, number] } };

/** One short message that takes any coding agent from nothing to a pull request. AGENTS.md holds the details. */
export function contributePrompt({ place, subject, building }: About = {}) {
  const near = place ? ` in ${place.name}` : "";
  const goal = building ? `I want to improve ${building.name ?? "an unnamed building"}${near}. Its map id is ${building.id}, at ${building.at.join(", ")}.`
    : subject?.trim() ? `I want to ${subject.trim()}.`
    : `Ask me what I want to add or fix. If I'm not sure, suggest five buildings${near} that need help.`;
  return `Help me contribute to OpenCities, an open-source 3D map of real cities.

Fork and clone ${REPO}, then read AGENTS.md and follow it.

${goal}

Show me the result before you open a pull request.`;
}

/** One short message that puts a city into someone's own project. The README holds the details. */
export const usePrompt = (place: { id: string; name: string }) => `Help me use the 3D map of ${place.name} from OpenCities in my project. It's free and open source.

Read ${REPO} to learn how.

Look at my project and ask me what I want to build. Then suggest the simplest way and build it.`;
