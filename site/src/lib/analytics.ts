import { beenHere, isNew } from "./explorers";

/** Set only on opencities.dev. Without it, as in every fork and local copy, nothing is loaded or sent. */
const TOKEN = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN, HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST;
type Send = (event: string, about?: Record<string, string | number>, /** The page may be closing, so it goes out right away. */ last?: boolean) => void;
let send: Send | undefined;
const waiting: Parameters<Send>[] = [];

/** Counts something people do. Never pass anything a visitor typed, or where they are. */
export const track: Send = (event, about, last) => { if (send) send(event, about, last); else if (TOKEN && HOST) waiting.push([event, about, last]); };

async function load(before: boolean) {
  const [{ posthog }, { AnalyticsExtensions }] = await Promise.all([import("posthog-js/dist/module.slim.no-external"), import("posthog-js/dist/extension-bundles")]);
  posthog.init(TOKEN!, {
    api_host: HOST, defaults: "2026-08-30", extensionClasses: AnalyticsExtensions,
    // PostHog keeps nothing in the browser, and nobody is recognized from one day to the next.
    cookieless_mode: "always", person_profiles: "never",
    // Links and buttons only, so moving the map isn't counted as clicks. `ph-no-capture` leaves out the ones that repeat what someone typed.
    autocapture: { dom_event_allowlist: ["click"], element_allowlist: ["a", "button"] }, rageclick: false,
    disable_session_recording: true, disable_surveys: true, capture_heatmaps: false, capture_dead_clicks: false, capture_exceptions: false, capture_performance: false, advanced_disable_flags: true, disable_external_dependency_loading: true,
  });
  send = (event, about, last) => { posthog.capture(event, about, last ? { transport: "sendBeacon", send_instantly: true } : undefined); };
  for (const e of waiting.splice(0)) send(...e);
  // How many people have explored OpenCities is the number of these, plus the daily visitors from before the first one.
  if (isNew(() => localStorage, before)) send("new explorer");
}

/** Waits until the page has loaded and has a quiet moment, so the map always comes first. */
export function startAnalytics() {
  if (!TOKEN || !HOST) return;
  const before = beenHere(() => localStorage);
  const quiet = () => { const go = () => void load(before).catch(() => {}); if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 3000 }); else setTimeout(go, 1000); };
  if (document.readyState === "complete") quiet(); else addEventListener("load", quiet, { once: true });
}
