# Add a neighboring area

Use this example when someone wants to cross from one place into another. For a single city, the ordinary place builder and the site's preparation step already produce squares. The regional example also replaces whole areas as the camera moves. The public site still opens one place at a time.

## Play the example

From the repository root, after installing dependencies:

```sh
node site/scripts/prepare.mjs --bay
python3 -m http.server 3528 --bind 127.0.0.1 --directory .cache/bay-preview
```

Open [the crossing](http://127.0.0.1:3528/). Play travels from the Financial District across both spans to Oakland City Hall. Pause to orbit, use the slider to move, or reverse to retrace the camera path. The area count opens a live inventory. Reverse playback retraces the eastbound line. It does not describe westbound lanes.

## Build another crossing

1. Read AGENTS.md and BUILDING.md. Check the catalog and outstanding contributions. Use the existing origin place unchanged. Run the normal new-place builder for a destination that belongs in the catalog. Verify the ground, buildings, traffic, sources, attributions and city card in isolation.
2. Choose an actual connecting route from compatible open data. Keep the ordered way IDs, provenance, and a reproducible build. Store coordinates as [latitude, longitude] degrees. Densify long segments and check the route in meters. Verify coastlines, bridge decks, tunnels and approaches in the rendered view. A straight line across water is a poor test.
3. Compare the edge clearance for each sample against the places' square footprints. If a gap remains, build a small intervening area with its own place metadata, generated scene and attribution. Use a separate ID outside the city catalog. Overlap far enough to see and prepare the next area. Match aerial sources and heights at both ends. Look for pylons and supports inadvertently drawn a second time as buildings.
4. In the example, replace the three sources in the preview list in site/scripts/prepare.mjs, the route file, and the example's labels, stop coordinate and controls. The shared controller needs only IDs, centers and reaches. Update the expected stops in the browser check. For a different number of stops, replace the three buttons and their bindings too. Keep the preview build isolated until tested.
5. Prepare the preview. Check region.json for the intended order, bounds and square counts. Inspect each generated place.json for a streamed square manifest and scenery. Never commit the generated preview. Honor the source licenses on every layer.
6. Follow the same geographic point and pose in both viewers. The example looks 1,300 m ahead, about 4.8 seconds at this accelerated camera speed. A challenger must have 250 m more interior room before taking over within an overlap. The outgoing map stays visible during the fade. If the next map cannot load, forward movement holds up to 500 m inside current coverage and can resume on reconnect. Tune those distances against the speed, view and network of each route. Two slots include loading work. A third area replaces the old neighbor.
7. Prove both handoffs, a reversal, rapid jumps, an outage, and a return. Inspect traffic for distant requests at startup and whole-scene fallbacks. Check that released views lose their canvases and graphics contexts, and that failures outside the current view clear on reconnect. The example requires squares so a failed detail request cannot silently expand into an entire scene download.

## Repeat the checks

Keep the server running. From another terminal in the repository root:

```sh
node --test examples/bay/connector.test.mjs packages/opencities/tests/{area-window,bay-route}.test.mjs
CHANNEL=chrome node site/scripts/check-bay.mjs
CHANNEL=chrome DESKTOP=1 node site/scripts/check-bay.mjs
CHANNEL=chrome node examples/bay/compare.mjs
```

Set SITE to another preview root with a trailing slash. The comparison starts a fresh browser context per policy and counts map response bodies after a 3.5 s settling period. The first policy opens only the starting view. The control deliberately opens all three complete scenes in parallel and waits for all three. This is a hypothetical eager region. It is separate from the public single-city default. Encoded bytes depend on HTTP compression. JavaScript heap after collection excludes most graphics allocations. The live inventory sums square buffer sizes, scenery working estimates and terrain geometry, excluding each area's base, textures outside that estimate, browser caches, overhead and transient allocations.

## Limits

This is an opt-in guided flight. Panning a paused view does not change regions. A pedestrian or car needs a separate handoff of the vehicle, controls, heading, velocity, lane, collisions and elevation before this can support free travel. The tunnel is covered by terrain. Building heights outside documented landmarks often come from estimates. See [the connector sources and rebuild steps](README.md).

The controller scans the small area list for each update. The two-view limit bounds loaded maps, while the index, preparation time, storage and total bytes traveled still grow. The base roads, water and height grid of each resident area also cost memory. For a large network, measure before adding a spatial index, stream just the neighboring index entries, and agree on a shared memory budget across areas. Do not extrapolate a phone-sized Chrome test to physical phones without testing one.
