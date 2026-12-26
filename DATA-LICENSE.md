# City data license

This covers everything in `places/`. The code is under the [MIT License](LICENSE).

City data is made available under the [Open Database License 1.0 (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/), because it is built on OpenStreetMap. Facts, shapes and businesses that people contribute here are under the same license.

In short, you can use it for anything, including commercial work, if you:

- **Credit it.** Show "© OpenStreetMap contributors" linked to openstreetmap.org/copyright, "OpenCities", and the other sources listed in that place's `place.json`. The viewer does this for you.
- **Share improvements.** If you publish an improved version of the data, share it under the ODbL too. Your own app and images made from the map stay yours.

This summary is not the license. Please read the full text.

## Not included: the music

The background music on opencities.dev is not in this repository and is not covered by the MIT License or the ODbL. It was made with ElevenLabs Music through Higgsfield for the site only. Please don't copy or reuse it.

## Sources under other terms

- **Some websites and links to official records** in `about.json`, and names in other languages in `place.json`: from [Wikidata](https://www.wikidata.org/), in the public domain under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- **Vancouver, BC:** street trees, parks, shoreline and building surveys from the City of Vancouver. Contains information licensed under the [Open Government Licence – Vancouver](https://opendata.vancouver.ca/pages/licence/).
- **Vancouver, BC:** terrain, roof estimates and bridge profiles derived from [LidarBC](https://lidar.gov.bc.ca/) surface and ground grids. Contains information licensed under the [Open Government License – British Columbia](https://pub.data.gov.bc.ca/license/OGL-vbc2.0.pdf).
- **Washington, DC:** aerial photos, laser scan and 3D buildings from the District of Columbia (DC GIS, Office of Planning, CyberCity 3D), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cropped, recolored and simplified.
- **Boston:** roof outlines and heights from the City of Boston Planning Department ([Buildings with Roof Breaks](https://data.boston.gov/dataset/boston-buildings-with-roof-breaks)), in the public domain under the [PDDL](https://opendatacommons.org/licenses/pddl/1-0/).
- **New York:** building heights from the NYC Office of Technology and Innovation and trees from NYC Parks. City law (Administrative Code 23-502) publishes them without license requirements or restrictions on use.
- **Tokyo:** ground heights, building heights and the shapes of ten landmarks from [Project PLATEAU](https://www.mlit.go.jp/plateau/) by Japan's Ministry of Land, Infrastructure, Transport and Tourism, under its [site policy](https://www.mlit.go.jp/plateau/site-policy/), which is compatible with [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and allows use under the ODbL. OpenCities averaged, simplified and recolored the data, and the ministry did not make or check the result. 出典：国土交通省 PLATEAUウェブサイト（https://www.mlit.go.jp/plateau/）を加工して作成
- **Rio de Janeiro:** building outlines and heights ([Edificações, 2013](https://www.arcgis.com/home/item.html?id=124f1607b57d4292af5c0dfc2ff8572c)), ground heights ([Modelo Digital de Terreno, 2019](https://www.arcgis.com/home/item.html?id=4dd8af31ff8f4486802613a8d1a22f33)) and aerial photos ([Mosaico 2024](https://www.arcgis.com/home/item.html?id=64ca106e893945ce9657af09cc7c34f5)) from Instituto Pereira Passos, Prefeitura da Cidade do Rio de Janeiro, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). OpenCities simplified the shapes, joined small houses into blocks, and cropped and recolored the photos. The city did not make or check the result.
- **Hong Kong:** ground heights from [GEDTM30 v1.2](https://zenodo.org/records/18887460) by OpenGeoHub and the Open-Earth-Monitor project (Ho et al., 2025), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). OpenCities resampled them and lowered streets that were too steep.
- **Sydney:** ground heights from the [5 m Digital Elevation Model](https://services.ga.gov.au/gis/rest/services/DEM_LiDAR_5m_2025/MapServer), © Commonwealth of Australia (Geoscience Australia), and trees from the [City of Sydney](https://services1.arcgis.com/cNVyNtjGVZybOQWZ/arcgis/rest/services/Trees/FeatureServer), both under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Fiordland:** ground heights from the [New Zealand 8 m Digital Elevation Model](https://github.com/linz/elevation) by Toitū Te Whenua LINZ; ground and building heights from the [Southland LiDAR 1 m scan (2020-2024)](https://github.com/linz/elevation) by Environment Southland and LINZ; photos from the [Southland 0.75 m Rural Aerial Photos (2005-2011)](https://github.com/linz/imagery) by The Southland Consortium and LINZ, and the [10 m Satellite Imagery (2024-2025)](https://github.com/linz/imagery) by LINZ. All are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). OpenCities resampled, blended, recolored and simplified them.
- **Sagarmatha (Everest):** contains modified Copernicus Sentinel data 2022 (Sentinel-2, March 18, 2022), under the [Copernicus Sentinel data terms](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice), read through Microsoft's Planetary Computer, recolored and cropped. Summits are raised to the heights recorded in OpenStreetMap.
- **Aerial photos elsewhere in the US:** USDA NAIP, public domain. Treetops in parks are found in the same photos, read through Microsoft's Planetary Computer.
- **France:** building heights and materials from IGN's [BD TOPO](https://geoservices.ign.fr/bdtopo) and aerial photos from [BD ORTHO](https://geoservices.ign.fr/bdortho), under the [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/), cropped, recolored and simplified.
- **Mainland Portugal:** aerial photos from the [Ortofotos 25 cm, 2025](https://dados.gov.pt/pt/datasets/ortofotos-25-cm-portugal-continental-2025/) by Direção-Geral do Território, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cropped, recolored and simplified. Treetops in parks are found in the same photos. Ground heights in Nazaré come from the same agency's [laser scan of 2024 and 2025](https://dados.gov.pt/pt/datasets/dados-lidar-de-portugal-continental/), CC BY 4.0, read through [Mapterhorn](https://mapterhorn.com/attribution) and simplified. Houses there that OpenStreetMap lacks come from the Overture Maps Foundation (Global ML Building Footprints, licensed by Microsoft under the ODbL).
- **Mount Fuji:** contains modified Copernicus Sentinel data 2023, read through Microsoft's Planetary Computer. Fine detail comes from the seamless photo in [GSI Tiles](https://maps.gsi.go.jp/development/ichiran.html), by the Geospatial Information Authority of Japan, edited by OpenCities.
- **Bariloche:** contains modified Copernicus Sentinel data 2026 (Sentinel-2, January 9, 2026), under the [Copernicus Sentinel data terms](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice), read through Microsoft's Planetary Computer, recolored and cropped by OpenCities.
  Houses that OpenStreetMap lacks come from the [Overture Maps Foundation](https://docs.overturemaps.org/attribution/) buildings theme: [Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), licensed by Microsoft under the [ODbL](https://opendatacommons.org/licenses/odbl/), and [Google Open Buildings](https://sites.research.google/open-buildings/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) or the ODbL. OpenCities simplified the shapes and joined them into blocks with estimated heights.
- **Paris:** trees from the [City of Paris](https://opendata.paris.fr/explore/dataset/les-arbres/), under the ODbL.
- **Turku:** ground, tree, bridge and building heights from the [laser scan of April 18, 2021](https://avoindata.suomi.fi/data/en_GB/dataset/turun-kaupungin-kaupunkitietomalli), and aerial photos of [June 26, 2022](https://avoindata.suomi.fi/data/en_GB/dataset/turun-ilmakuva-2022) and August 7, 2023, by the City of Turku, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cropped, recolored and simplified.
- **Rome:** ground heights, building heights, the volumes of churches and the positions of trees from the [Database Geotopografico 1:5.000 (2014)](https://dati.lazio.it/en/dataset/2014-carta-tecnica-regionale-numerica-scala-1-5-000-provincia-di-roma) by Regione Lazio, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). OpenCities matched them to the map's buildings, and added typical roofs above the recorded gutters. The landmarks are drawn from OpenStreetMap, under the ODbL, and openly licensed photos, with the measurements named in each building's file. Separately from copyright, Italy's [cultural heritage code](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2004-01-22;42) (articles 107 and 108) can require permission and a fee for commercial use of images of its state monuments, such as the Colosseum. If you use them commercially, check whether that applies to you.
- **Warsaw:** building heights from the [3D building models](https://www.geoportal.gov.pl/pl/dane/inne-dane/modele-3d-budynkow/) (LoD1, 2024), and the shapes of nine landmarks, a sunken square and ten bridges measured from the [surface model (NMPT)](https://www.geoportal.gov.pl/pl/dane/numeryczny-model-pokrycia-terenu-nmpt/), both by Główny Urząd Geodezji i Kartografii (GUGiK), whose pages say they are free for any use, with the source named. OpenCities matched them to the map's buildings, and drew the shapes from them, OpenStreetMap and openly licensed photos. The Tomb of the Unknown Soldier, Piłsudski Square and the Saxon Garden are drawn from OpenStreetMap, under the ODbL, with heights from the same surface model. The Old Town and Krakowskie Przedmieście are drawn from OpenStreetMap, under the ODbL, with roofs and heights from the same surface model and, on Krakowskie Przedmieście, from GUGiK's [LoD2 building models](https://www.geoportal.gov.pl/pl/dane/inne-dane/modele-3d-budynkow/), with the same free use. The two digs on the square are GUGiK's [aerial photo](https://www.geoportal.gov.pl/pl/dane/ortofotomapa-orto/) of April 27, 2025, cropped and recolored, also free for any use with the source named. The Warszawa neon sign is drawn by eye from photos, with its size from the city road authority.
- **Prague:** roof heights, bare ground, trees, the orthophoto of June 8, 2024, and the shapes of 14 landmarks from the 3D models of buildings and bridges, from the [open data](https://geoportalpraha.cz/en/data-and-services/open-data) of IPR Praha, the city's Institute of Planning and Development, under CC BY 4.0. Data base © IPR Praha. OpenCities edited them: heights were moved to fit the map, and windows, wall colors, clock dials, spire tips and the figures on Charles Bridge were added.
- **Laser scans and US ground heights:** US Geological Survey, public domain.
- **Ground heights in places made with `npm run new`:** [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), which combines several open sources.
- **Landmark shapes** in San Francisco, Chicago, London, Itahari and Singapore come from the five MIT projects below, changed to fit this map.

## Slop San Francisco (github.com/unable12/slop-sanfrancisco)

MIT License

Copyright (c) 2026 Mr.doob
Copyright (c) 2026 Kamil (@unable0_) — San Francisco contributions

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Chicago Open World (github.com/AllStreets/Chicago-Open-World)

MIT License

Copyright (c) 2026 Connor Evans

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Boris Bikes (github.com/terminum-labs/boris-bikes)

MIT License

Copyright (c) 2026 Boris Bikes contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Streetahari (github.com/Aayush0966/Streetahari)

MIT License

Copyright (c) 2026 Aayush Budhathoki

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Singaride (github.com/rajivjc/singaride)

MIT License

Copyright (c) 2026 Rajiv Cheriyan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## The globe

The globe on the site uses NASA's Blue Marble picture, which is public domain.
