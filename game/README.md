# The Rain Stops Here

A complete local Three.js action-farming fable about a small stationkeeper, an empty railway, an irreversible botanical discovery, and what grows while waiting.

The game is offline-first. All world geometry, characters, textures, animation, sound, music and film imagery are generated locally by the project. There are no accounts, analytics, uploads, CDNs, remote fonts, generated images or online services.

## Open and play

The easiest build is the single offline HTML file:

**[dist/The-Rain-Stops-Here.html](dist/The-Rain-Stops-Here.html)**

Open it in Chrome, Edge, Firefox or Safari. It embeds the game, all procedural code and Three.js; no nearby folder or server is needed.

For the normal source build:

```sh
npm run serve
# then open http://127.0.0.1:4173/
```

The server binds only to `127.0.0.1`. If that port is already occupied, use `node tools/serve.mjs --port 4312`.

On the ticket desk:

- **New journey** opens a fresh local slot. Seed may be a number or text.
- **Continue** appears when this browser has a resumable or lease-released journey.
- **Film room** opens the latest completed living film without consuming its save.
- **Memorials** lists closed One-Way journeys and ordinary memorial worlds.
- The five ticket types are Hearth, Wanderer, Wild, Custom and One-Way Ticket. One-Way requires a second explicit confirmation and can never be imported or copied.

## Controls

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move | WASD or arrows (hold Shift to sprint), or click the ground to walk there (hold Shift to hurry); clicking near a platform end walks off and loops | Left stick (push to the edge to sprint) | Floating left stick; tap ground to walk |
| Run | Shift | Push stick fully | Push stick toward edge |
| Use / pour / place | E or Enter | South / A | Large right action |
| Evade / cancel | Space | East / B | Small right action |
| Inspect / all actions | C | North / Y or RB | Inspect button |
| Tool wheel | Q | LB or X | Tool button |
| Journal | J or I | View | Journal button |
| Map | M | D-pad | Map or journal-map tab |
| Build plans | B | — | Build button |
| Signal / flag | F | — | Use when near flag |
| Pause | Esc | Menu | Pause button |

The tool wheel has six fixed positions: Watering can, Hook, Pick, Hand fork, Flag and Rod. Preview never equips or spends. Menus pause time, flush held inputs, keep native focus outlines and restore focus to the canvas.

Touch uses one pointer owner per gesture. A tap can walk or use a nearby object; a drag starting on the garden takes ownership as a row-watering preview, cancels when pulled off the bed, and commits only the affordable prefix once. The inventory is scrollable without grabbing the world.

## First useful path

1. Pick up the cracked cup beside the bench, or clear the leaf from the roof gutter and leave the cup in place. Whichever first opens the six-handed plant permanently owns that memory.
2. Open the catch tray, plant the gifted pocket beans, join and heat the kettle, and share the first bowl.
3. Choose what Ilex’s one pane repairs; cloth and later trade-counter materials keep both routes possible.
4. Travel to the Drowned Ward and answer the three impacts in the hydraulic bell. Prepare a four-exit landing for Fen and choose what to do with the black counting pebble.
5. In the Saffron Canopy, match the moss prints, test the boundary fence, model the migration, wait under the refuge, and finish the visitors’ book.
6. In the Lungworks, read the three vent vanes, turn the heat bypass, break the seam, take the rubbing, recover the survey drum, place the assembly table, and choose how a household holds the right of entry.
7. In the Salt Cathedral, fit the swimmer mosaic, identify the right echo arch, develop the glass negative, then carry its two-contact clue to the station teaching bench. A delayed cord can produce a late reply; the bench opens the gate-cast drawer.
8. Compare the kitchen lantern with the far bank. Align the brass aperture, enter the Invariant, take a trace or stay through one turnover, and tune the exterior vane.
9. In the Red Orchard, fit three feeding casts, tune the 24-hour archive spring, perform two honest pollination tests, open the spare drawers, and choose the Last Bell’s ordinary morning.
10. On the Weather Engine, teach Oru a three-interval pattern over three exchanges, practice through the clear lens or choose another sightline, set the invitation under the far chair, and preview the three water policies.

At the summit, route clearance, the far witness, railway service and water policy are separate decisions. A friendly Oru wave can coexist with a red railway latch. Only a qualified inspection reply plus a safe open service releases it. Raising, passing or sitting writes the same closing evening without inventing a train.

## What is in the build

### World and movement

- Ten procedural 3D districts—Last Platform, Drowned Ward, Saffron Canopy, Lungworks, Salt Cathedral, Red Orchard, Weather Engine, Outer Sound, northern Lantern Pack and southern Ember Coast—are built once in one live Three.js scene on shared world coordinates. Walking across a district boundary never swaps scenes, reloads geometry or interrupts movement.
- Eleven external paved routes and three local ramps connect the districts through real walkable, continuous-height geometry. Route gates read the canonical unlock set, region lighting follows the player, and the HUD names the route while Purl is between districts. The railway atlas remains as an optional loopback fast-travel control.
- A hand-built Play-perspective orthographic camera, damped follow, portrait span adaptation, rain, wet reflections, warm/cool lighting, wind motion, point lights, shadow maps, depth fog and low/medium/high/ultra tiers.
- Purl is one continuous articulated model with folded-paper head, feelers, mitten hands, feet, brass receiver, folding wings and one stitched red swallowtail. The missing petal, repair, flag stow/pass behavior and carrying pose are saved facts.
- Six residents and twelve original creatures share recognizable silhouettes and idle animation. The regional art kit includes several hundred authored meshes and instanced growth per district.

### Simulation

- Fixed canonical state and semantic command queue. Plants, story, garden, building, clock, weather, hunger, exposure, saves, film and achievements all read the same state.
- 60 Hz actor movement target, swept-style camera hygiene and fixed deterministic domain logic. Opening is exactly 240 active seconds from 16:52 to the first 18:12.
- Calendar: four seven-day seasons, per-region day lengths, opening rate, mode multipliers, exact 18:12 boundary handling and event previews through sleep/archive waits.
- 16 cultivars with target time, moisture band, light preference, salt tolerance, yield, regrowth, nutrient use, stress, dormancy, family pressure, pollination and gift-bean exception.
- 10 recipes, seated recovery and named modifiers, a shared meal system, favorites, harvest sales, a 14-item trade counter, daily labor pulley, free emergency bean and lost-pepper light-strip fixture.
- Twelve building plans, phase-two Home and phase-three Civilization, cost-once confirmation, exact undo refund, loan-pavilion reserve, public-service tracking and a graft bench with a two-trait budget.
- Three optional frontier expeditions with persistent outcomes; all optional content is revisitable after the film.
- Eight of twelve seeded small detours per world, covering the home, water, field and late families.
- Deterministic frontier generator: 50 m cells, 80×80 samples, shared 1 mm ports, spanning backbone, nine grammars with three arrangements, maintenance fallback, swept-capsule traversal, bounded resident cache and ecology continuation. The survey ledger lets the player walk validated cells, record grammars and return from ring eight.

### Five stories and the Invariant

- All 25 authored scene IDs, five independent cursors, conditional dispositions, protected refusal/missed-event outcomes and the complete solo zero-resident route.
- The Invariant is a separate exact 60 Hz analytic room: 8.4 × 5.8 m plan, eleven seats, paper cup, yellow raincoat, fixed city/bus/bird/dust/drop/laugh/pressure events, clear return portal and one boundary turnover at 3,600 ticks. It ignores world seed and outside weather, freezes exterior time, and resumes stored phase after reload.
- A tactile sill trace, pressure-sound comparison and visual/accessible event captions provide equivalent observations.
- Summit and final evening evaluate clearance, reply, latch, service and actual train movement independently. No screenshot, rig, friend or wave is promoted into qualified clearance.

### Film room and export

- 36 fixed slots covering exactly 350 seconds / 8,400 frames at 24 fps / 16,800,000 stereo sample frames at 48 kHz.
- Film facts come from the event ledger: first water cause, first gesture, kettle repair, Fen method/pebble, migration plan/outcome, botanical disposition, Invariant clue, bench attempt, water policy, service, witness, final action, reply, latch and coda.
- Four optional voice windows accept only local take evidence: matching cue/event/actor, presence, action in cut, decoded audio, duration within the written window, approval and unmuted state. None ships with the project; witnessed actions and location sound work without voices.
- Clean Three.js cinema stage with thirty-six distinct authored compositions, including titles and credits rendered inside the export canvas. Captions and editor controls remain separate UI layers for time scrubbing, 24 fps frame stepping, credit rebuilding with invalidation, clean stills, 1280×720 thumbnail, 2400×3600 poster, VTT/SRT, metadata, procedural recipe and the capability screen.
- Real-time clean WebM capture uses Chrome’s actual MediaRecorder and canvas capture when supported. The output is never relabeled `.mp4`; local FFmpeg instructions and `tools/export-film.mjs` create a verified H.264/AAC MP4.

### Accessibility and privacy

- Text scale 80–200%, high contrast, reduced motion, reduced flashes, captions, sound descriptions, remappable keyboard/gamepad basics, handedness, hold/toggle setting, timing/aim/warning assists and four quality tiers.
- Native HTML buttons with 48 px minimum test targets, keyboard focus, accessible names and long-press/all-actions sheet.
- Local-only saves, local credit, no OS-derived name, no tracking, no network requests. The public folder allowlist excludes save data, leases, private seeds and machine paths.
- IndexedDB slots use revision compare-and-swap, run IDs, lease expiry, One-Way continuation consumption, atomic memorial closure, corrupt-save preservation, bounded recovery journal hooks, confirmed deletion, safe copy only for ordinary tickets and validated imports.

## Run tests and verification

```sh
npm test
npm run test:contracts
npm run verify:frontier
node tools/audit-world.mjs
node tools/audit-ui.mjs
node tools/film-coverage.mjs
npm run build
npm run check
```

`npm test` runs the production core, story, film, audio, feature and frontier tests. If esbuild is not installed, `node tools/build-single-offline.mjs` rebuilds `dist/The-Rain-Stops-Here.html` with a dependency-free module bundler (Node built-ins only; unminified, so larger than the `npm run build` output). `npm run check` also boots a clean headless Chrome through the local server and confirms the station is drawn with no console errors or outbound requests. The three audit commands produce the open-world topology/grounding/overlap report, the 200-capture desktop/portrait/landscape interface-fit matrix, and the 36-frame film uniqueness/blankness/motion report.

The supplied specification test kit can run against the production contracts and QA station scenario:

```sh
cd ../prompt
NODE_PATH=../game/node_modules \
LOCAL_BROWSER='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
node testing/run.cjs --game ../game --port 4312 --seed 612 --steps 64
```

The build's recorded evidence is summarized in [EVIDENCE.md](EVIDENCE.md). The original `proof/` capture, audit and film bundle is not part of this repository.

## Local film export

In the Film room:

1. Choose **Credit**, save the rebuild, and confirm the edit ID changes.
2. Choose **Export film**, download `Portable recipe.json` and `Download package files`.
3. If the capability screen reports supported capture, use **Record 350 s clean WebM**. It records in real time and must remain open for 05:50.
4. For an H.264/AAC MP4, use the included helper:

```sh
node tools/export-film.mjs
# or reuse a captured proof/film/work/Film.webm:
node tools/export-film.mjs --reuse-webm
```

The helper sets up the same solo route through production commands, captures the real FilmStage, synthesizes the 48 kHz score, encodes BT.709-compatible yuv420p H.264/AAC, validates decoded frame/audio counts, extracts 12 stills, writes package text, and scans public text for private paths/seeds. Set `LOCAL_BROWSER`, `FFMPEG_PATH` or `FFPROBE_PATH` when the defaults differ.

## Source layout

```text
site/
  index.html                 semantic shell and live controls
  manifest.webmanifest       optional install metadata
  src/content/               one registry: districts, crops, recipes, scenes, tickets, film slots
  src/sim/                   pure state, clock, agronomy, story, commands, Invariant, frontier, saves, film model
  src/render/                procedural Three.js art kit and ten regional builders
  src/film/                  clean Three.js cinema stage
  src/audio/                 gesture Web Audio, pooled ambience/SFX, five motifs, offline score
  src/ui/                    shell and panel projections
  src/main.js                fixed command route, input ownership, render/save coordination
tools/                       server, single-file build, smoke, world/UI/film audits, film audio/export, captures
tests/                       node:test production suites and spec production adapter
```

No engine object is stored in a save. User input, touch, gamepad and debug drivers all pass the same semantic commands. Unknown content IDs throw at boot/reference validation; stable IDs never depend on a translated label.

## Dependency inventory

Exact lockfile versions are in `package-lock.json`.

| Package | Version | Purpose | License |
|---|---:|---|---|
| three | 0.180.0 | WebGL2 scene, animation, renderer, film stage | MIT |
| esbuild | 0.25.12 | Local single-file production bundle | MIT |
| playwright / playwright-core | 1.66.0 | Local Chrome verification and film capture | Apache-2.0 |

Chrome, FFmpeg and Python 3 are host tools, not runtime dependencies. The game itself needs none of them after `dist/The-Rain-Stops-Here.html` is built.

## Honest limits

- The ten authored districts and their between-district routes are one continuous walkable Three.js world. The separate deterministic 50 m frontier is still presented through an interactive validated survey ledger; its cells are not streamed into that authored terrain.
- Twenty-five story scenes and all five arc dispositions are playable. Neighbour activity is represented through persistent household states, silhouette residents and regional animation; it is not a full minute-by-minute schedule simulation for every resident.
- The twelve optional stories use the seeded detour board and persistent physical/domestic results rather than twelve bespoke cutscene rigs. Eight are offered per seed as specified.
- The original score, ambience and effects are procedural Web Audio. The owner’s planned 250 external recordings are not bundled; a local catalogue can be added later without changing the fallback score.
- Portrait and touch behavior were verified through Chrome emulation, not on physical iOS/Android hardware. The 4K Ultra target and cinematic multi-sample path are engineered but were not profiled on a 4K display.
- The four-hour human pacing target has not been measured over a literal four-hour human playthrough. Systematic bot routes, clean-start journeys and the reusable solo route verify reachability and event coherence; they are not claimed as human playtest data.
- A real-time browser film capture is genuine VP9/Opus WebM. H.264/AAC MP4 delivery uses the included FFmpeg helper and was decoded and frame-checked in this environment.

## Credits

Designed and built as an original project for this commission. All characters, names, writing, procedural models, textures, animation, UI, sound design and music are original to the build. Three.js is used under its MIT license; see `site/vendor/three/LICENSE` and `THIRD_PARTY_NOTICES.md`.
