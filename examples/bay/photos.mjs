import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PHOTOS, photosFor } from "../../packages/opencities/src/builder/ground.mjs";

const folder = new URL("bridge/", import.meta.url), metadata = new URL("place.json", folder);
const place = JSON.parse(readFileSync(metadata, "utf8"));
const cached = process.argv[2] === "--cached-naip";
if (cached) {
  const service = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer";
  PHOTOS.us.at = (bbox, size) => `${service}/export?${new URLSearchParams({
    bbox: bbox.join(","), bboxSR: "4326", imageSR: "3857", size: `${size},${size}`, format: "jpg", f: "image",
  })}`;
  PHOTOS.us.source = { name: "USDA NAIP through the USGS imagery cache", url: service, license: "Public domain" };
}
place.photos = await photosFor(place.center, place.reach, fileURLToPath(folder), { country: "us" });
place.sources = place.sources.filter(source => !source.name.startsWith("USDA NAIP"));
place.sources.push({ ...PHOTOS.us.source, used: "Aerial photos" });
writeFileSync(metadata, JSON.stringify(place, null, 2) + "\n");
console.log("Photo half-widths in meters:", place.photos);
