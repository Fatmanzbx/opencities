export const NAME = "OpenCities";
export const TAGLINE = "Build your city in 3D, together.";
export const SITE = "https://opencities.dev";
export const REPO = "https://github.com/william-wei-zhu/opencities";
export type Listed = { id: string; name: string; region: string | null; country: string; kind: "city" | "park"; status: "draft" | "reviewed"; center: [number, number]; buildings: number | null; edits: number };
