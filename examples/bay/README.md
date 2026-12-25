# Bay Bridge connector

The connector is an experimental map for the crossing between the San Francisco and Oakland maps. Its center is 37.811° N, 122.342° W and its reach is 5.5 km. It stands outside the city catalog. The city footprints overlap the west and east ends of this map.

`route.json` contains west-to-east `[latitude, longitude]` points from the Financial District to Broadway beside Oakland City Hall. `route-ways.json` records the underlying OSM ways and their entry and exit nodes. The builder preserves those turns and subdivides long links at intervals of at most 32 meters. The crossing follows eastbound I‑80 through the Yerba Buena Tunnel. Treasure Island is the adjacent island north of the freeway. The route continues east of the connector's terrain boundary into the Oakland map.

## Rebuild

From the repository root, using Node 24 and the repository's installed dependencies:

```sh
node examples/bay/build.mjs PATH/TO/Berkeley.osm.pbf PATH/TO/SanFrancisco.osm.pbf
node --test examples/bay/connector.test.mjs
```

The input BBBike extracts used for this scene were:

| File | SHA-256 |
| --- | --- |
| Berkeley.osm.pbf | `8b4f7a6e68a23438a0d48843eb98e678f70298b8847d2c12369597348bcdbe16` |
| SanFrancisco.osm.pbf | `1a3982d31167238e381a8694abeecb579229bafc94faaa4f87270f00ff5a1226` |

A rebuild reuses the committed elevation grid. Add `--refresh-elevation` to resample USGS 3DEP. Shorelines, streets, building outlines, bridge centerlines, and surveyed support locations are © OpenStreetMap contributors under the ODbL. The elevation data is public domain. [OpenStreetMap copyright](https://www.openstreetmap.org/copyright) · [USGS 3DEP](https://www.usgs.gov/3d-elevation-program)

Run `node examples/bay/photos.mjs` to refresh the three aerial photo bands and their smaller versions with the same pipeline as the Oakland map. Add `--cached-naip` to use the USGS imagery cache when the live NAIP Plus service is slow. The connector's committed bands came from that cache. The USDA NAIP imagery is public domain. [USDA NAIP imagery through USGS](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip) · [USGS cached orthoimagery](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer)

The West Span model uses separate upper and lower decks, four towers, and a center anchorage. The East Span uses a single four-shaft tower, an asymmetric suspension span and two skyway carriageways. Deck elevations and repeated supports are approximations based on published profiles. The scene includes the tunnel deck alignment through the island, while the existing terrain surface covers the tunnel interior. The route is suitable for the overhead trip camera. It is not a road-navigation product. [Historic American Engineering Record CA-1352](https://www.loc.gov/pictures/item/ca1352/) · [Caltrans/BATA East Span drawings](https://files.mtc.ca.gov/pdf/UpdatedFinal-QAQC-Rpt-2011Nov-v1.pdf) · [Caltrans I-80 corridor report](https://dot.ca.gov/-/media/dot-media/district-4/documents/d4-transportation-planning-local-assistance/system-regional-planning/tcrs/f0020234_draft-final-i-80-sfobb-tcr-final-091917-a11y.pdf)
