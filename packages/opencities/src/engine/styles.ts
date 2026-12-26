import type { Look } from "./shaders.ts";

/** Typical building materials for each kind of place. The map doesn't say what every real building is made of. Add one here if none fits your city. */
export const STYLES: Record<string, Look> = {
  city: { walls: ["#b9b2a4", "#a4694f", "#cdc3b1", "#97989a", "#d6cdbd", "#8f7a68"], roofs: ["#a6a5a2", "#8a8987", "#c9c6c0"], ground: "#a19e96", road: "#66666a", green: "#647b4c" },
  vancouver: { walls: ["#9aaeb5", "#d8d2c7", "#94afab", "#b8c6c7", "#b4866f", "#d3dad7"], roofs: ["#97a3a6", "#828e94", "#b9c1bf"], ground: "#a29f96", road: "#62676e", green: "#537a50", tiles: ["#696e73", "#586165", "#875d51"] },
  newengland: { walls: ["#e9e5dc", "#a2553f", "#f0ede6", "#8e5344", "#d5cbb8", "#b7b9b5"], roofs: ["#6b6d70", "#84807a", "#54585c"], ground: "#98a07f", road: "#67676b", green: "#66804b", wild: "#6c7d58", tiles: ["#5d6166", "#6f6a65", "#4f5459", "#7a5a4c"] },
  // Red brick, brownstone and granite, with dark slate and tar roofs.
  boston: { walls: ["#94523f", "#a5634d", "#7d4a3c", "#b9ada0", "#8f6a58", "#a9a7a3"], roofs: ["#6f6e6d", "#87857f", "#5b5d60"], ground: "#9c988c", road: "#646468", green: "#64794a" },
  chicago: { walls: ["#8d97a0", "#b9b2a4", "#6f7f8c", "#a4694f", "#cfc8ba", "#7c8790"], roofs: ["#a6a5a2", "#8a8987", "#c9c6c0"], ground: "#9f9d98", road: "#626266", green: "#66794c" },
  "new-york": { walls: ["#9a5f4a", "#c9bda6", "#8a6552", "#b7a88f", "#7d8a93", "#d3c8b4"], roofs: ["#9c9a96", "#827f7c", "#bdbab4"], ground: "#9e9b95", road: "#5f5f63", green: "#61774a", glass: 0.3 },
  // Yellow stock brick, red brick, Portland stone and white stucco, with slate roofs.
  london: { walls: ["#a58d62", "#8f5a46", "#cfcabd", "#b39a6c", "#e2dccd", "#9a958a"], roofs: ["#7d7f80", "#94928d", "#62676b"], ground: "#a09c93", road: "#5f6064", green: "#5f7d47", tiles: ["#565c62", "#666a6d", "#7a5546", "#4d5358"], glass: 0.6 },
  // Pale tile, mortar and concrete, with gray roof decks, and dark or blue-gray tiles on small houses.
  tokyo: { walls: ["#dcd3c3", "#b8b2a7", "#c6a98a", "#e6e1d6", "#9c7a64", "#cdbb9e"], roofs: ["#b0aea6", "#8d938e", "#c9c5ba"], ground: "#a5a197", road: "#5f6165", green: "#5c7a47", tiles: ["#565b61", "#636a72", "#4e5a68", "#6e6a66"], glass: 0.5 },
  // Cream limestone and plaster, with gray zinc roofs.
  paris: { walls: ["#dccba8", "#d2c09b", "#e0d4b8", "#d6c5a2", "#c9b998", "#dccfb3"], roofs: ["#8f979d", "#7f888f", "#a3a8aa"], ground: "#aba292", road: "#6b6a69", green: "#5f7a48", glass: 0.2, photo: 0.35 },
  // White and pale plaster, beige tile and concrete, with clay roofs on old houses and dark green forest on the hills.
  rio: { walls: ["#e6e1d6", "#d8cdb9", "#c9c3b7", "#efece4", "#c9ae93", "#b9b6ae"], roofs: ["#b5b0a6", "#9a968f", "#c4beb2"], ground: "#aea798", road: "#626367", green: "#4d6b3a", tiles: ["#a8674a", "#b0755a", "#94604a", "#a98068"], wild: "#5c6b4f", glass: 0.35 },
  // Pale tile and painted concrete, some blue-gray glass, gray roof decks and deep green hills.
  "hong-kong": { walls: ["#d9d2c5", "#c9b9a6", "#bfc4c3", "#e2ddd2", "#c4a898", "#a9b3b6"], roofs: ["#a3a29c", "#8b8d8a", "#bbb8af"], ground: "#a09d95", road: "#5e6064", green: "#4c6e40", wild: "#4c6b41", glass: 0.45 },
  // Whitewash and pale plaster under orange clay tiles, with golden limestone cliffs and dusty green pines.
  portugal: { walls: ["#efece4", "#e8e2d5", "#f0eeea", "#e3d6bd", "#dcd4c4", "#e6d3c3"], roofs: ["#b9aa9a", "#a39a8f", "#c9c0b3"], ground: "#aea594", road: "#66666a", green: "#66784a", tiles: ["#b0694c", "#a65f45", "#b97656", "#9a5a44"], wild: "#737a55", glass: 0.25, rock: "#a08f76" },
  // Pale painted concrete, white and pastel plaster and blue-gray glass, with clay tiles on shophouses and deep green trees.
  singapore: { walls: ["#e4dfd3", "#cfd3d2", "#d9c9ae", "#ece8de", "#c4b5a3", "#a9b6bb"], roofs: ["#b3b0a8", "#94979a", "#cbc7bd"], ground: "#a6a297", road: "#606266", green: "#4f7a3f", tiles: ["#a5634a", "#b0705a", "#8f5a47", "#96705c"], glass: 0.5 },
  // White, cream and sand painted concrete towers with some blue-green glass, over low houses with gray, green and brown roofs, under evergreen ridges.
  honolulu: { walls: ["#e8e3d8", "#d9cdb8", "#efece4", "#cdc6ba", "#dcc3ac", "#b7c2c3"], roofs: ["#b9b5ac", "#9b9b98", "#cfcac0"], ground: "#a8a190", road: "#636467", green: "#587a40", tiles: ["#7d7f7c", "#6d7a6c", "#8a7263", "#a08f80", "#94604c"], wild: "#54703f", glass: 0.35, photo: 0.45, clear: 30_000 },
  // Buff and gray local stone, cream and pastel plaster stained by the monsoon, and pale concrete towers, with clay tiles on old houses.
  mumbai: { walls: ["#d8cbb2", "#c4b193", "#dcd6ca", "#b9a88f", "#cdb8a0", "#bfc0bb", "#d3bfa9"], roofs: ["#a39e95", "#8b8781", "#bbb5a9"], ground: "#a89f8f", road: "#646467", green: "#5b7a42", tiles: ["#9c5c46", "#8a5342", "#a66a50", "#7b6257"], glass: 0.3 },
  // Cream and pale stone-colored panels, sand plaster and blue-green glass, with gray and rust metal roofs on dry steppe ground.
  astana: { walls: ["#ddd3bf", "#cdbfa6", "#e6e0d3", "#c2a98c", "#b7bbb8", "#a98873", "#8fa6ac"], roofs: ["#a3a19c", "#87898a", "#c3c0b8"], ground: "#aca48f", road: "#646669", green: "#6c7f4c", tiles: ["#8a4f42", "#5f6f7a", "#6d7470", "#9a6550"], glass: 0.5 },
  // Pale and ocher plaster, light gray panel concrete and blue-gray glass, with gray roof decks, and clay tiles in the Old Town.
  warsaw: { walls: ["#d8cfbd", "#c9c5bc", "#dcc9a4", "#b9b8b3", "#cdb596", "#e2ddd1"], roofs: ["#9d9c98", "#86878a", "#b8b6b0"], ground: "#9d9b90", road: "#626468", green: "#5f7b45", tiles: ["#9a5a45", "#a9684e", "#84503f", "#77706b"], glass: 0.45 },
  // Ocher, apricot and faded red plaster with pale travertine, under clay tiles and light roof terraces.
  rome: { walls: ["#d9b383", "#cf9f72", "#e0c9a0", "#c58d6b", "#e3d6bd", "#d4bd97"], roofs: ["#b9a893", "#a99a87", "#c6b8a4"], ground: "#ada390", road: "#646260", green: "#5f763f", tiles: ["#b0704f", "#a5654a", "#b97d5c", "#98614a"], glass: 0.12 },
  // Dark red and buff brick, limestone and gray steel, with gray and brown shingle roofs on the hillsides and deep green slopes between them.
  pittsburgh: { walls: ["#8a4f3f", "#a26a50", "#c2a882", "#b5aea2", "#7a5a4b", "#8f979b"], roofs: ["#8f8e8b", "#76777a", "#b1afa9"], ground: "#9d9a8e", road: "#646569", green: "#5b7545", tiles: ["#66676a", "#575a5e", "#7a655a", "#6d5148"], wild: "#54693f", glass: 0.35 },
  // Tan brick, pale concrete and pink-brown granite with blue and gray glass, under light gray roofs on dry ground. Long shadows cover downtown in the aerial photo, so less of it shows.
  dallas: { walls: ["#bfa888", "#cfc7b8", "#a87a5e", "#b8aea0", "#d9d1c2", "#8f6a55"], roofs: ["#bdbab3", "#a3a19c", "#cfccc4"], ground: "#a8a08f", road: "#6a6a6b", green: "#66794a", tiles: ["#7d726a", "#8a7a6c", "#6d6762", "#957f6e"], photo: 0.45 },
  // White, cream and pastel plaster under red and brown clay tiles, in the hop country north of Munich.
  hallertau: { walls: ["#efeae0", "#e6dcc4", "#e9dfca", "#dccaa6", "#f0ede6", "#d9cbb8", "#d6d3c9"], roofs: ["#a5a29b", "#8b8985", "#bab6ae"], ground: "#959c78", road: "#636467", green: "#5f7d42", tiles: ["#a0523c", "#8a4836", "#b0634a", "#7a4a3c", "#6b5a52"], wild: "#6a7d4c", glass: 0.15 },
  // Cream, ocher and pale pastel plaster with gray panel concrete farther out, under steep clay roofs. The roof colors were measured in the city's own photo.
  prague: { walls: ["#e0d2b4", "#d8c193", "#e6dcc8", "#d3b99a", "#cfc8b8", "#dfc9b0"], roofs: ["#9b9a96", "#83858a", "#b5b2ab"], ground: "#a09a8f", road: "#67676a", green: "#5f7a46", tiles: ["#a65f45", "#94553f", "#b56b4e", "#7d4a3a"], glass: 0.35, photo: 0.45 },
  washington: { walls: ["#8e5344", "#a56c57", "#cdc3b1", "#b6aca0", "#a5a29c", "#7b8d98"], roofs: ["#bbb9b4", "#908e8b", "#d3d1cc"], ground: "#a5a198", road: "#66666a", green: "#637a48" },
  "san-francisco": { walls: ["#e4dccf", "#d6c6ad", "#c7cdcc", "#d3b7a1", "#b5a491", "#ece6dc"], roofs: ["#aaa59d", "#8d8984", "#cbc6be"], ground: "#a19d96", road: "#67676b", green: "#647b4c" },
  // Gray-blue glass, pale concrete and old red brick, under dark firs.
  seattle: { walls: ["#8f9ea8", "#c9c5bb", "#7f8f9a", "#9a5d4a", "#b3bcc0", "#d7d2c6"], roofs: ["#9b9e9f", "#83888b", "#bcbfbd"], ground: "#a09e97", road: "#616569", green: "#4f7048", tiles: ["#5f6468", "#52595d", "#7a5a4c"] },
  // Honey sandstone, red-brown brick, pale render and blue-gray glass, with terracotta tiles on the houses.
  sydney: { walls: ["#c8ab7f", "#99604a", "#ddd5c6", "#8fa0aa", "#b8b3a9", "#a8745a", "#e6e0d4"], roofs: ["#a9a7a2", "#8b8c8c", "#c8c5be"], ground: "#9f9c8e", road: "#616367", green: "#647d46", tiles: ["#a5583f", "#8f4b38", "#b0694c", "#6a6664", "#7c5a4c"], glass: 0.55 },
  // Warm sandy limestone, champagne plaster and silver-blue glass, with pale sand roofs on desert ground.
  dubai: { walls: ["#d9ceb9", "#ccbba0", "#9fb2be", "#e0d8c9", "#8ea5b5", "#bfb19a"], roofs: ["#c4bdb0", "#afa89c", "#d2ccc0"], ground: "#c2b49a", road: "#5f6166", green: "#5c7d46", tiles: ["#b58766", "#a67456", "#c09a7a"], glass: 1.65 },
  // White and cream plaster with red clay tile roofs on the houses, and deep green parks and street trees.
  "kfar-saba": { walls: ["#f0ece2", "#e8dfcc", "#efe9db", "#ddd2ba", "#e9e2d2", "#d8cdb4"], roofs: ["#c9c4b8", "#b3aea2", "#d6d1c4"], ground: "#a8a58c", road: "#62605c", green: "#55763e", tiles: ["#a85a40", "#b56a4c", "#96503a", "#a98068"], glass: 0.15 },
  // White Bauhaus plaster and cream render, pale flat roofs, clay tiles on small Jaffa houses, and blue-gray glass towers.
  "tel-aviv": { walls: ["#f0ece2", "#e6ddcb", "#efe9db", "#ddd2ba", "#e9e2d2", "#d8cdb4"], roofs: ["#c9c4b8", "#b3aea2", "#d6d1c4"], ground: "#b0a58f", road: "#62605c", green: "#5d7a44", tiles: ["#a8674a", "#b0755a", "#94604a", "#a98068"], glass: 0.3 },
  // Pale and yellow plaster, painted wood, gray concrete and some red brick, under gray, brown and black metal roofs. The roof colors were measured in the city's own photo.
  turku: { walls: ["#d8d0bf", "#c9b98d", "#bdb8ae", "#e4e0d6", "#97604e", "#b9a994"], roofs: ["#878683", "#95938f", "#a9a29a", "#787873"], ground: "#a09e95", road: "#646569", green: "#627a48", tiles: ["#888979", "#686d5d", "#555d51", "#7d5a4c", "#9c9889"], wild: "#5d6e4c", glass: 0.4 },
  desert: { walls: ["#cdb496", "#b99a7b", "#dccbb3", "#a98a70", "#c4ab8e", "#e3d8c7"], roofs: ["#d9d4ca", "#c0b7a9", "#a97c5c"], ground: "#b3a288", road: "#6d6a68", green: "#73824f", tiles: ["#a8674a", "#b4785a", "#94614c", "#b08a6c", "#bfa184"] },
  // Warm Mesopotamian buff brick, sandstone and pale plaster with flat sand roofs and date-palm green parks.
  baghdad: { walls: ["#d4c09e", "#c4ab85", "#dfd3be", "#b89b78", "#cbb694", "#e5ddd0"], roofs: ["#c8bfae", "#b3aa9a", "#d6cfc2"], ground: "#b5a68c", road: "#6b6865", green: "#5c7544", glass: 0.2 },
  // Warm Karbala buff brick, sandstone and cream plaster with flat desert roofs and date-palm oasis greens.
  karbala: { walls: ["#d7c4a3", "#c7af88", "#e2d6c1", "#bca07c", "#ceb997", "#e8e0d2"], roofs: ["#cbc2b1", "#b7ae9e", "#d8d1c4"], ground: "#b8a98e", road: "#6c6966", green: "#597542", glass: 0.15 },
  // Gray and cream plaster, timber and metal siding, dark and blue tile roofs, and deep green forest on black and rust-colored cinders.
  fuji: { walls: ["#d5cdbf", "#b9b1a3", "#c8b194", "#e2dcd0", "#8f7a66", "#a9a59b"], roofs: ["#7c8084", "#9a9a95", "#5f666d"], ground: "#8b8878", road: "#6a6b6c", green: "#51683f", tiles: ["#4d535a", "#5a6673", "#6e6a66", "#7b5548", "#4a5c70"], wild: "#50633f", conifers: true, country: true, clear: 30_000, fades: true },
  // Bariloche, whose photo is from a satellite, so little of it shows in town: green-gray volcanic stone, dark cypress wood and cream plaster, under slate and painted metal roofs, among cypress and pine at the edge of the dry steppe.
  bariloche: { walls: ["#a9a28d", "#8a6b50", "#ddd3bf", "#c4b8a2", "#e6dfd0", "#93917f"], roofs: ["#8d8f8c", "#6f7476", "#a8a59c"], ground: "#96947e", road: "#67676a", green: "#5a7046", tiles: ["#4f565c", "#5b6a5c", "#7a4a3e", "#6a6c6d", "#5a4a42"], wild: "#66704f", conifers: true, rock: "#8a8378", clear: 30_000, glass: 0.4, photo: 0.35 },
  // Milford Sound: beech rainforest, dark wet rock, and low timber and metal buildings.
  fiordland: { walls: ["#7d6a57", "#8d8f8a", "#a39a88", "#6a6f6b", "#5f6f62", "#b0a995"], roofs: ["#5d6664", "#747a79", "#4f5f55"], ground: "#8d8f80", road: "#6d6e6c", green: "#4c6640", tiles: ["#54625a", "#666b6b", "#5a5650"], wild: "#4a6040", country: true },
  park: { walls: ["#8a6b50", "#7a5f49", "#a08a70", "#93765a", "#b3a48e", "#6d5a48"], roofs: ["#6b6d70", "#5c6b58", "#7a6a5a"], ground: "#a39f92", road: "#77756f", green: "#6d7f4d", tiles: ["#5c6b58", "#6b5d50", "#565b5e"], wild: "#6d7857", conifers: true, country: true },
  // Gray stone lodges with blue, green and rust metal roofs, on brown and gray moraine under dark rock and snow.
  himalaya: { walls: ["#8f897f", "#a39c90", "#7d776e", "#b5aea1", "#94836f", "#c4beb2"], roofs: ["#5f7f96", "#6c8a76", "#8d8f90"], ground: "#8d8479", road: "#a59a8a", green: "#7c7a58", tiles: ["#4f7391", "#5d8570", "#8c5a48", "#7f8487"], wild: "#a9a7a4", conifers: true, country: true, rock: "#6f675d", clear: 30_000 },
  // Brown log and board siding, buff Kaibab limestone and red sandstone, under brown and gray shingles, among pinyon, juniper and ponderosa. The cliffs are red and buff sandstone, limestone and shale.
  "grand-canyon": { walls: ["#6b5644", "#8a7058", "#a8957b", "#7d5f4a", "#b8a78c", "#5f5043"], roofs: ["#7b7168", "#8f8375", "#6a625b"], ground: "#ab9674", road: "#6f6b66", green: "#6b754c", tiles: ["#6f6257", "#7d6a59", "#5f5a55"], wild: "#a88f6e", conifers: true, country: true, rock: "#b27a58", clear: 34_000 },
};
