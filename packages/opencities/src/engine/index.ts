/** Whether this browser can show the city in a headset right now. */
export const headsetReady = async () => { try { return Boolean(await navigator.xr?.isSessionSupported("immersive-vr")); } catch { return false; } };
export { mountCity, type CityView, type Options, type Picked, type Presence } from "./view.ts";
export { KNOWN, howKnown, type Business, type BuildingEdit, type Checked, type Edits, type Facts, type Block, type Landmark, type Place, type Section, type Sight, type Source } from "./data.ts";
export type { ShopCard } from "./explore/shops.ts";
export { isGear, isRide, PAINTS, WAYS } from "./explore/kit.ts";
export type { PaintName, Way } from "./explore/kit.ts";
export { neighborsOf, regions, type Region, type Shown } from "./regions.ts";
export { type Time } from "./light.ts";
export { STYLES } from "./styles.ts";
