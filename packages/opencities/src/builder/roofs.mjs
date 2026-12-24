// Cities that publish their own roof heights. They cover buildings newer than the laser scan, and split each building where its roof steps.
import { getJson } from "./net.mjs";
import { METERS } from "./geo.mjs";

const FEET = 0.3048;
/** To add a city: a public ArcGIS layer of roof outlines, and how to read one roof's height above the sea in meters. */
const CITIES = {
  "us/boston": {
    layer: "https://gis.bostonplans.org/hosting/rest/services/Boston_Building_Roofprints/FeatureServer/15",
    fields: "OBJECTID,Roof_Elev_Ft,Gnd_Elev_Ft",
    up: (a) => (a.Roof_Elev_Ft > 0 && a.Roof_Elev_Ft > a.Gnd_Elev_Ft + 6 ? a.Roof_Elev_Ft * FEET : null),
    source: { name: "City of Boston Planning Department, Buildings with Roof Breaks", license: "PDDL-1.0", url: "https://data.boston.gov/dataset/boston-buildings-with-roof-breaks", used: "Roof outlines and heights in Boston" },
  },
};

/** Every roof section on the map, as an outline in half meters from the center and its height above the sea. */
export async function cityRoofs(id, center, half) {
  const city = CITIES[id];
  if (!city) return null;
  const [lat0, lon0] = center, kx = METERS * Math.cos((lat0 * Math.PI) / 180), across = 4, step = (2 * half) / across, boxes = [], roofs = new Map();
  for (let i = 0; i < across; i++) for (let j = 0; j < across; j++) boxes.push([lon0 + (i * step - half) / kx, lat0 + (j * step - half) / METERS, lon0 + ((i + 1) * step - half) / kx, lat0 + ((j + 1) * step - half) / METERS]);
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let box; (box = boxes.pop()); ) for (let from = 0; ; from += 2000) {
      const page = await getJson(`${city.layer}/query?${new URLSearchParams({ where: "1=1", geometry: box.join(","), geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326", outFields: city.fields, orderByFields: "OBJECTID", resultOffset: from, resultRecordCount: 2000, geometryPrecision: 7, f: "json" })}`);
      if (!page.features) throw new Error(`The city's roof records answered: ${page.error?.message}`);
      for (const { attributes, geometry } of page.features) {
        const up = city.up(attributes), ring = geometry?.rings?.[0];
        if (up && ring) roofs.set(attributes.OBJECTID, { up, ring: ring.slice(0, -1).map(([lon, lat]) => [(lon - lon0) * kx * 2, (lat - lat0) * METERS * 2]) });
      }
      if (page.features.length < 2000) break;
    }
  }));
  return { roofs: [...roofs.values()], source: city.source };
}
