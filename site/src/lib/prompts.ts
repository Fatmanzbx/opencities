import { REPO } from "./brand";
import type { Text } from "./language";

type About = { /** A missing place someone searched for, such as "Boston". */ missing?: string; /** What an agent says its person wants to do, in English, such as "add Boston". */ subject?: string; place?: { name: string; english?: string }; building?: { id: string; name?: string; at: [number, number] } };
/** Asks the agent to talk in the visitor's language. In English it goes without saying. */
const end = ({ t, language }: Text, last: string) => (language === "en" ? last : `${last}\n\n${t("prompt.speak")}`);

/** One short message that takes any coding agent from nothing to a pull request. AGENTS.md holds the details. */
export function contributePrompt(text: Text, { place, missing, subject, building }: About = {}) {
  const { t } = text;
  const goal = building && place ? t("prompt.building", { name: building.name ?? t("prompt.unnamed"), place: place.english ?? place.name, id: building.id, at: building.at.join(", ") })
    : missing?.trim() ? `${t("prompt.add", { name: missing.trim() })} ${t("prompt.claim")}`
    // Only the MCP server, which speaks English, asks for these two.
    : subject?.trim() ? `I want to ${subject.trim()}.`
    : place ? `Ask me what I want to add or fix in ${place.name}. Suggest a few buildings or attractions that need help.`
    : `${t("prompt.ask")}\n${t("prompt.new")}\n${t("prompt.better")}\n\n${t("prompt.claim")}`;
  return end(text, [t("prompt.help"), t("prompt.clone", { repo: REPO }), goal, t("prompt.show")].join("\n\n"));
}

/** One short message that puts a city into someone's own project. The README holds the details. */
export const usePrompt = (text: Text, place: { name: string; english?: string }) => end(text, [text.t("prompt.use", { place: place.english ?? place.name }), text.t("prompt.learn", { repo: REPO }), text.t("prompt.look")].join("\n\n"));
