# The Rain Stops Here

![The Rain Stops Here title screen](docs/title.jpg)

> Every evening at 6:12 a small creature walks to the edge of an abandoned railway platform and raises a red flag. No train has arrived in three hundred years. It doesn't remember why it does this.
>
> Make me care whether anyone waves back.

**Play it:** [games.frontierrl.com/play/the-rain-stops-here](https://games.frontierrl.com/play/the-rain-stops-here/)

The Rain Stops Here is a complete, original Three.js action-farming fable built by STAR (FrontierRL) from a single written brief. Story and design: John Haugeland.

A small stationkeeper wakes under a bench at the Last Platform, finds one cracked cup of rainwater and a thirsty six-handed plant, and starts bringing a living valley back to an empty railway. The game has ten procedural districts in one continuous walkable world, five interlocking stories, sixteen crops, ten recipes, twelve building plans, a deterministic side-room called the Invariant, five ticket types (including a one-life One-Way Ticket), local-only saves, and a 350-second film assembled from the player's own decisions.

![At the Last Platform, beside the cracked cup](docs/station.jpg)

## What is in this repository

| Path | What it is |
| --- | --- |
| [`game/`](game/README.md) | Complete game source, tests, tools, documentation and the offline build. Start with the game's own [README](game/README.md). |
| [`game/dist/The-Rain-Stops-Here.html`](game/dist/The-Rain-Stops-Here.html) | The whole game in one 1.2 MB offline HTML file. Open it in Chrome, Edge, Firefox or Safari. |
| [`prompt/`](prompt/README.md) | The complete brief that produced the game, preserved as submitted. |

![The ticket desk: Hearth, Wanderer, Wild, Custom and One-Way Ticket](docs/ticket.jpg)

### The prompt that made the game

Everything STAR was given is in [`prompt/`](prompt/README.md):

- [`prompt/PROMPT.md`](prompt/PROMPT.md) is the implementation brief: 1,692 lines, chapters 01 through 19, from the promise in one playable minute to the acceptance tests.
- [`prompt/AGENTS.md`](prompt/AGENTS.md) is the start-here map for the brief.
- [`prompt/references/`](prompt/references) holds the twenty numbered art-direction plates the brief refers to (01 to 20).
- [`prompt/testing/`](prompt/testing/README.md) is the supplied Playwright test kit, and [`prompt/voice/`](prompt/voice/README.md) holds four timed film voice lines.
- [`prompt/documentation/complete-book.pdf`](prompt/documentation/complete-book.pdf) is the illustrated book edition, and [`prompt/documentation/tool-guide.md`](prompt/documentation/tool-guide.md) is the tool manual.
- [`prompt/soundtrack/suno-prompts.md`](prompt/soundtrack/suno-prompts.md) holds 250 music briefs written for the score.
- [`prompt/evaluation/`](prompt/evaluation) holds the observer notes, risks and scoring rubric.

The short instruction that accompanied the brief:

> Read AGENTS.md and the whole of PROMPT.md, inspect the referenced images, then build and test the game in the designated implementation workspace. Ask before downloading or installing any dependency.

STAR built the first playable version on December 21, 2026, and the working repository records four follow-up revisions through December 22 (tags v2 to v5). The ledger of what was built and verified is in [`game/PROGRESS.md`](game/PROGRESS.md) and [`game/EVIDENCE.md`](game/EVIDENCE.md).

## Play and run it

- **Online:** [games.frontierrl.com/play/the-rain-stops-here](https://games.frontierrl.com/play/the-rain-stops-here/)
- **Offline:** open [`game/dist/The-Rain-Stops-Here.html`](game/dist/The-Rain-Stops-Here.html) directly in a browser. No server, network or install is needed.
- **From source:**

```sh
cd game
npm install
npm run serve
# open http://127.0.0.1:4173/
```

- **Tests and rebuild:**

```sh
cd game
npm test             # 51 production, story, film, audio and frontier tests
npm run build        # rebuilds dist/The-Rain-Stops-Here.html
npm run check        # tests plus a clean headless Chrome boot
```

Controls, the source layout, the dependency inventory and the honest limits are documented in [`game/README.md`](game/README.md). Saves stay in your browser; the game makes no network requests.

## Notes on this publication

- The game source here is the latest revision, v5 (tagged `v5` in the working repository). Its single-file build matches a fresh `npm run build` bit for bit.
- The original build workspace also contained about 550 MB of capture, audit and film artifacts under `proof/` (screenshots, review sheets and a 350-second film export). That media is not included here; the source, tests, single-file build and evidence summary are.
- The prompt pack is preserved as submitted, so its own README still links to the private working repositories it came from, and it describes the brief as a working draft.
- Screenshots in [`docs/`](docs) were captured from this v5 source build in Chrome.

## Fork notes — local corrections

Changes layered on top of v5 (source under `game/site/src/`, offline build in `game/dist/`). The friend's upstream repository is untouched; this fork lives on its own branch.

**Playtest polish (2026-12-23, later pass)**
- **Title and ticket desk**: Purl ambles on the title card (walks between the bench, flag and cup, hops, waves, picks up the cup); the old eyebrow subtitle and 18:12 / Platform 1 stamp are gone; the title lede is the book serif with 6:12 set in amber; "Continue" reads "Continue journey" for an unnamed stop and shows a named shelter on a second line; the ticket desk is rebuilt as rough paper tickets with a conductor's punch animation; the travel map is a hand-inked valley atlas that keeps its art and compass on phones.
- **Hand-drawn interface**: Caveat handwriting and DM Sans body are bundled; every key hint is a chunky typewriter keycap (including the E prompt); menu corners are hand-cut, rules are wavy squiggles, sliders and checkboxes are redrawn, and no perfect circles remain on menus; copy is trimmed across journal, build, shop, field guide, tickets, pause and settings, with balanced line wrapping; menus fit 390×844 with no horizontal scroll.
- **Keeper's house, gate and cemetery**: the kettle room has a real arched doorway into a keeper's room (bunk, stove, shelf, table, chest, hanging lamps) with a broken door; window boxes sit below the sills; the threshold steps cleanly; a tool bench stands on the terrace; the broken fence has a walkable gate (rails skip the gap) leading to a keeper's cemetery with headstone colliders, stepping stones, ivy and wild growth (weasel burrows, firefly swarms, ferns, toadstools) beyond. Decorative plants and leaves no longer create decor colliders, so the west lane, the door lane and the cemetery path are clear; holding a key rounds poles and corners without flip-flopping.
- **World detail**: shingled roof with ridge caps, gutters, downspouts and ivy; a proper kitchen bay (tile back, shelves, jars, copperware, gingham curtain) replacing the blank cream slab; varied tree silhouettes with exposed roots and undergrowth; rust, verdigris and ivy on lamp posts; busier organic tiles and grass spilling over the kerb; wavy ballast, uneven sleepers, rusted rails and ragged grass fringes on both embankment banks; torn cloth valance replacing the old floating roof spikes; clearer numbered starter beds with rings and a painted sign; mottled earth, puddles and leaf litter around the house.
- **Lighting, shadows, clock**: the rim light now follows the keeper like the key and fill lights (the real cause of the brightness jump at the west seam when walking left); the key light's shadow centre snaps to shadow-map texels so leaning headstones and thin props stop shimmering while moving; mist shafts oscillate around their authored height instead of drifting; the Greenhouse stays solid while only the Kettle room ghosts (its interior linings fade with it so Purl stays visible behind the house); the rebuilt clock is clear of canopy geometry and keeps normal depth testing.
- **Opening and day two**: every First Steps card has a short title, why and control hint; the cup sits by the station sign; the keeper room is the place to sleep; "Wait for 18:12" at the flag skips the four-minute idle wait; the first 18:12 ceremony opens at the flag and its prompt walks Purl there from afar; inspecting the folded plant no longer opens it for free; every starter square can be reached from its rim; Day 2 weather follows the calendar roll (Garden drizzle); journal leads and pause show First steps while the opening runs; portrait phones show a wider camera slice so Purl is visible at spawn.

**Second playtest pass (2026-12-24)**
- **Tool wheel is now Purl's peg board**: the radial ring and round tokens are gone. Six hand-cut tool cards (Drip can, Lid hook, Seam pick, Root fork, Way flag, Long rod) sit on a lopsided plank with brass tacks, washi tape, a twine line, doodles and a hand-drawn pointer; the selected tool hangs on a keeper's tag with a personality line, in-hand / ready / on-the-peg states, a "this one!" tab and an equip stamp. Card peek works by mouse, tap, Tab and Enter; no circles anywhere in the wheel, and 720p, short-landscape and 390×844 layouts fit.
- **Watering that makes sense**: one can holds four pours; each square takes one drink per day; watering a growing crop nudges it up by 0.12 growth (a fresh seed becomes a sprout), and the prompt, garden row and care button all show "watered today" and refuse a second drink until the next day. Row dragging skips already-watered squares without spending water; refilling tops the can up to four; the six-handed plant also takes one pour a day.
- **One-shot interactions and honest prompts**: a persistent `oneShots` ledger gates the little discoveries that should happen once, and stale commands are guarded. Gather roof scrap (which now yields the glazed tile shard the crab trade needs), Look at the far bank, Watch Fen count, the crab trade, the awl knock, the living bridge watch and ride, the moth shelter, the hollow-chimney look, the charcoal rubbing, the later-morning stand return, inspector training, Oru practice, the frontier outcome choices, and the public garden's starter seeds all fire once (or once per day where a drift or forecast makes sense). Dead options were removed or given quiet inspect fallbacks; kettle bowls open a real first-bowl panel; the three vent vanes filter correctly; a handful of contradictory or stale lines were corrected.
- **Ripe crop luminescence**: every harvest-ready crop now announces itself with a soft Rune Factory-style glow: a tinted halo and core bloom, a hand-drawn petal and dewdrop wreath on the ground, rising and orbiting star motes, a warm point light and a gentle emissive lift on cloned crop materials. Sixteen crop tints, dimmer at night, fully static under reduced motion, and all glow parts are disposed on rebuild or harvest.
- **Film room repaired and verified**: the WebGL title, credit, maker and subtitle cards were cropped at the left and right edges by an 8.25 m fixed camera; they now fit their 1440×810 card inside any frame (verified at 16:10, 16:9 and 390×844 with projected corners inside NDC). The close button reads "Back to title" when the room opens from the title; playback, pause, Space, arrow stepping, seeking, captions, the credit rebuild, the export side and Thumbnail.png export were exercised end to end from both the journal tab and the title with zero console errors.

**Third playtest pass (2026-12-24)**
- **Lettering and hand-made UI**: Chewy (the platform-sign lettering) now drives headings, buttons, prompts, tickets, journal, HUD and even the title card and lede, with Fredoka/DM Sans for body copy; the old perfect wavy rules are gone, replaced by a few genuinely irregular ink strokes; buttons, tabs, cards and keycaps are hand-cut polygons with no straight borders or perfect circles; the field book is a small tilted hand-bound journal with spine stitching, page block and ribbon; copy across journal tabs, shop, field guide, tickets, pause and settings was cut sharply, and dialogue/paragraph lines use balanced and orphan-free wrapping.
- **Ticket desk and atlas**: selected tickets lift with a red inked edge, a "Boarding" ribbon and a rotated BOARDING stamp while the others dim; plain "The Valley Line" repeats are replaced by a per-mode hand-drawn train scribble SVG; the travel atlas is torn deckle-edged parchment with curved folds and stains instead of a straight rectangle.
- **Loop and exits fixed**: the Last Platform band now wraps unconditionally at both ends (x −19 ↔ 24, same level), even after Ward or Canopy unlock; the Ward Viaduct, Hand-Tow Span and Lantern Ice Road are no longer walkable or drawn over the loop platform (districts are reached by the travel map and gates), so walking left no longer jams in the arch and past the greenhouse no longer leaves the level; the loop echoes stay on at both seams and the old "east/west end" hint is direction-neutral.
- **World rendering bugs**: the moving shimmer was coplanar z-fighting between the 43 m loop echo and wide old ground/embankment/wild planes (plus stretched textures); ground, embankment, ballast, rails and wild floors now tile exactly to the loop, with anisotropy 8, mipmaps and polygon offsets, and the world extends to layered foothills and forest in every direction so no boundary shows from the cemetery. Canopy red pillars were rebuilt (stepped capital, brass drum, saddle collars) so ribs no longer pierce the roof; pink/blue/cream cloth banners sit on a real eave rail with cords of pennants.
- **Detail and creatures**: nine tree silhouettes with gnarled roots and a 28-tree wild roster; 21 long snaking roots, coloured fungus rings, snails, moths and fireflies; a full north bank (trees, giant caps, boulders, logs, pools, burrows, glider dragon, hills); a cemetery pond with ripples, lilies, reeds, three animated mini dragons and two water snakes; giant mushroom clusters and a breathing bog dragon beside the pond. Starter squares 1–4 each have their own soil, furrow pattern, accent colour, seed glyph and numbered badge; planted beans pop from a soil mound with a springy grow-in, and watering tweens growth; the starter-bed sign was nudged clear of bed 3.
- **Controls learned through play**: Inspect (C) now has five organic landmarks with finding cards and journal "Found" entries; Evade (Space) has a visible rolling seed-pod (mesh, ring, cue toast and pulsing button) that only bumps harmlessly if missed and gifts a pocket-bean seed on the first clean sidestep; the kitchen-lantern lead card explains the comparison, appears only after the opening and only beside the lamp, and the prompt names the verb ("Compare the kitchen lantern with the far bank"); the rest transition is now a full-screen dusk-to-dawn soak with sun, stars and moon; sleep runs inside it and Red trails reduced-motion; the catch tray opens as an icon panel (Seeds, Spoon, Chalk, Loan cloth, Glazed key); the HP petals stay hidden until Wild/One-Way play or real damage; HUD captions and context line were nudged for readability. An independent QA polish pass widened the seed-pod's live window to about a second (still a harmless bump if missed), made the title amble start walking sooner, and collapsed the Field guide's unseen neighbours into one quiet summary with resident wants and fears revealed only after meeting them (cutting visible guide text from 362 to 149 words).
- **Film**: the command-line exporter's scripted journey answers the first 18:12 at the red flag (the remote prompt refuses away from the pole, which had left Story I on "The salute" and the summit reporting "Still needed: The closed gate"), asserts both signals, supports `--setup-only`, and has a regression test; the Film Room play/pause button no longer rewrites its icon every frame, so real clicks land; the full 350 s export was run end to end (H.264 1280×720, 24 fps, 8400 frames, AAC 48 kHz stereo, no private data).
- **Clock brought forward (watcher fix)**: the third-pass full-depth canopy roof had hidden the station clock dial (it stood at z 1.15 under the blue roof plane at y ~6.6, so the dial was invisible from every platform camera). The clock now stands just south of the canopy eave at (−9.9, 4.55), in the open on the platform in front of the banner rail, with its inspect spot and post collider moved with it; the dial reads clearly from the platform and both approach lanes, and the lanes around the post stay walkable (north lane, south lane z 5.6, both sides). The journal's Garden Water button now shows a disabled "Empty can" state when the can is empty, matching the in-world prompt; the offline HTML tab title and the film assembly heading use a middle dot and colon instead of an em dash.
- **Notes**: headless Chrome for Testing on this Mac renders WebGL on the software path and measures ~14–18 fps (~2,000–3,500 draw calls) even though it measured the same before this pass; the game is built for a real GPU-backed browser, and the next lower-priority pass is bringing every district to Last Platform detail and fixing foreground/background ordering.

**District detail and depth pass (2026-12-24)**
- **Every district brought up toward the station's density**: each district beyond the Last Platform gained a wave of authored set dressing spread across its own `life/<id>.js` recipe, the new `render/detail/` layer and the shared hero pieces. Low-quality headless mesh counts rose in every district: Drowned Ward 1,354 → 1,629, Saffron Canopy 1,823 → 2,382, Lungworks 892 → 1,281, Salt Cathedral 909 → 1,176, Red Orchard 1,749 → 2,698, Weather Engine 838 → 1,422, Outer Sound 745 → 1,000, Lantern Pack 880 → 1,202, Ember Coast 1,200 → 1,883 (the station stays at 9,945 with the same counting method).
  - **Drowned Ward**: wisteria drapes and hanging baskets along the garlands, the half-sunk cafe table with teapot and bent chairs, two herons, a moored pontoon and skiff, a paddling duck family, dragonflies and bubbles, plus the drowned guardian carp (a ring-spotted shadow cruising the open channel).
  - **Saffron Canopy**: 16 hanging lianas with glow bells, the giant violet and gold parasol grove, a glowing rill with lily pads and reeds, a lamp-bright glowcap grove, shelf fungi on the great trunk, slanted sun shafts, painted trail markers and turnleaf actors.
  - **Lungworks**: five great breathing bellows behind the deck, a swinging mine cage lantern, chevron hazard boards, wisteria and ginkgo boughs, a lantern grotto, gold nuggets, an ore cart loaded with ore on the mine rails with a spill by the seam, a rail buffer and tool crate, a survey tripod and steam plumes.
  - **Salt Cathedral**: five coral fan trees (instanced petals), a gold-ribbed glasshouse vault with hanging drops, additive sun shafts, pool steps, dripstones under the gallery and arches, lavender urns, a tile sun medallion in the middle bay, skittering sand lizards and tall salt crystal spires at the rim.
  - **Red Orchard** (`render/detail/orchard.js`): the harvest-festival layer with bunting between the lantern posts, bulb strings in the south maples, hanging apples and brass lanterns, a keeper's scarecrow, ladder, apple wheelbarrow, cider press, sacks, far-bank harvest camp, picnic rug, far-bank jetty and punt, lilies, roots, toadstools, shelf fungi, a painted RED ORCHARD sign, turnleaf actors, moths and beetles, plus an apiary of three beehives and their bees.
  - **Weather Engine** (`render/detail/engine.js`): wisteria strands on the ascent ring, brass hydrangea tubs, north lantern posts, a great brass sundial clock, the rainmaking flume with a waterfall into the cloud deck, a pipe manifold, sky lanterns, balustrade bunting, barrel and coil stacks, a tool rack, a painted WEATHER ENGINE plaque, plus two tether balloons drifting over the cloud sea.
  - **Outer Sound**: two manta rays, sea stacks with foam collars and a perched gull, harbour seals, jetty cargo, a sweeping lighthouse beam, an anemometer mast, a tide-line driftwood band, mooring floats and rolling crests, plus giant kelp fronds, feeder trailing filaments and a second silver fish swirl.
  - **Lantern Pack**: five more ice hares with snow pups, animated aurora curtains, icicles and snow caps, an ice camp (sledge, cairn, frozen letter, stool), far ice ruins, drifting lanterns and extra snow pines, plus two more hares in the lead.
  - **Ember Coast** (`render/detail/southCoast.js`): a glacier ice arch with icicles, crested penguins (chicks, sentinels, a marching line, swimmers, birds on floes), tide-pool starfish and swaying anemones, snow drifts and snow-capped stacks, a rowboat, drying line, survey tripod, ribboned cairn, lantern posts, fishing net, ice-block stack, painted EMBER COAST sign, another diver, a crab and a limpet.
- **Foreground and background ordering**: `GameRenderer.updateOccluders()` now also runs `updateAutoOccluders()` for the nine districts. Any opaque prop whose box crosses the camera-to-Purl sight line (feet, chest or head) is ghosted to 30 % with `depthWrite:false` and restored once the line clears (0.3 s hysteresis, instant under reduced motion); candidates are collected lazily per district, slab-tested with `rayHitsBox`, then ray-tested. The station keeps its hand-tuned Kettle-room fade and the Greenhouse stays solid. The Weather Engine arrival spawn moved to (0.45, 3.6) north of the final levers so the lever frame and distribution wheel no longer sit between the camera and Purl, and one transparent summit shadow strip no longer writes depth.
- **Tests**: three new suites cover the detail and depth work: `detail-districts` (7), `detail-ward-salt-sound` (10) and `region-detail-bcn` (3). They assert group presence and mesh minimums, placement outside each walk rect and inside bounds, untouched shared random streams, deterministic rebuilds, actor and pest order, point-light budgets and animation safety.
- **Notes**: the film stage builds districts without occluder ghosts, so snapshots are unaffected; a few props near connector corridors are hidden by the existing swath carve. Painted lettered signs for Red Orchard, Weather Engine and Ember Coast are already in this push; painted terrain, water and masonry textures, lettered signs for the other six districts, inspect spots and an evade moment beyond the station remain for a later pass.

**Moving and controls**
- **Click-to-move with pathfinding** (`game/site/src/sim/walk-path.js`, wired into `main.js`): clicking or tapping the ground plans a walkable route around benches, beds, plots and pillars, with a target marker and clean arrival/cancel. Clicking a plot, anchor or obstacle centre walks Purl up to its edge. Clicks land on the raised deck under the cursor (the pick plane is the local ground height, not y = 0), accurate to a few centimetres on desktop and on phone viewports.
- **Sprint**: hold Shift (desktop), push the touch ring to the edge, or push a gamepad stick; holding Shift while click-walking also hurries along the planned path.
- **A one-step collision resolver** (`resolveStep`): the seam wrap, axis sliding, a head-on tangent slip, and an escape when Purl's spot is itself blocked — Purl no longer wedges at bed corners or gets stuck sliding into raised beds.
- **The Last Platform loops** — walking off either end of the 43 m station tile (x −19 → 24) wraps to the other end on the same level, whether or not Ward or Canopy are unlocked; the station scene (tiles, tracks, canopy, arbors, kiosk, trees, hills) is repeated 43 m either side of the seam so the view stays continuous. Clicking near a platform end walks off and loops too. District roads are travel-map/gate routes now, not walked exits.
- **Guided opening** (`game/site/src/sim/opening.js`): a 12-beat first evening and first morning disguised as play (walk → cup → pour → 18:12 flag → sleep → route board → plant → water → gutter → drawer → nut → heat the kettle). One visible goal at a time with an in-world icon bubble; the HUD starts with only Pause and the card, then the action cluster, watering can, journal, map and build arrive as rewards. Out-of-order actions count, QA and old saves normalise to "done"; 9 tests in `game/tests/opening.test.mjs`.

**Character and creatures**
- **Purl**: no outline; docile face (large glossy eyes, arched brows, smile, blush); leaf-bud head of broad layered petals with veins; antennae with teardrop tips; coat with belt, buckle, buttons, fur trim; chunky boots; brass pack with a glowing lantern orb; flag with bloom stamps. Motion: planted heel-to-toe steps with a body bob and run bounce, idle breathing/blink/look-around, hop/wave, and a rare clumsy trip-and-recover. Feet are driven by the distance actually walked.
- **Creatures**: every animal in the game — 54 in all, including the 36-bird coast huddles — moves, startles when Purl comes close, varies in size and colour, and one pest per district follows her around.
- **Company** (`game/site/src/render/company.js`): 16 extra characters — Old Kettle automaton, a leaf-mantled butler, a bug-ball porter train with windsock, a wind-kite trio, beetle porters, glow-grass fountains and nine shy peekers that hide and peek back.

**World and graphics**
- **Closer camera** (station 11.8 → 10.1, outer districts 15.5 → 13.3, engine 21.0 → 18.0) and a **hand-laid terracotta tile floor** (uneven joints, per-tile tones, cracks, chips, missing tiles, moss, fallen leaves, a sprout-dot border).
- **Station placement**: the kettle room, greenhouse and test bench sit on the terrace rather than across the platform lane; the starter beds are solid brick; the spawn is the west edge of the platform; the name board stands on posts; hanging lanterns are arc-lamp posts; a broken arch stands on piers; the Outer Sound's cobalt sea is back (connector carving no longer hides region-spanning floors).
- **Region life** (`game/site/src/render/region-life.js` + `life/*.js`): every district gained ground paint, feathered grass, blooms, lanterns, pools, backdrop silhouettes, mist, birds and drifters — 790–1,849 meshes per district.
- **Lighting** (`lighting.js` + `game-render.js`): a time-of-day and weather rig (golden hour → sunset → blue hour → night; rain dims and cools), lantern halos and light pools, a glow cloud for bright emissives, drifting mist, a warm/cool grade overlay, and rain in the opening scene. The Kettle room fades to a 40 % ghost while it would hide Purl (its interior linings fade with it); the Greenhouse stays fully visible.
- **Speed**: `transmission` was removed from the glass materials and only the active district keeps its point lights on. Headless Chrome for Testing on this machine (software WebGL) measures ~14–18 fps in the station/cemetery with ~2,000–3,500 draw calls; that figure was already ~16 fps at the cemetery before the third pass, so it is a software-rendering limitation rather than a new regression. Real-browser GPU performance was not measured; draw-call reduction is a candidate for the next pass.
- **UI**: Chewy display lettering (the platform-sign face) leads every screen after the third pass, with Fredoka/DM Sans body copy; hand-cut keycaps and buttons; brush-sketched HUD icons; 143 painted content icons across the journal, travel atlas, build, shop and guide; trimmed panel copy; the missing "Name the shelter" panel added.

**Endgame**
- **Last Evening** (`sim/evening.js`, `content/endgame.js`, `ui/endgame-panels.js`, 11 tests): four guests with small asks (Brazier, Sallow, the Loose Winds, the Trundle), corner lanterns, flag words, shared tea, and five morning-after rounds with a card epilogue.

**Tests and build**
- `node --test tests/*.test.mjs` → **184 passed, 0 failed** (walk-path includes the unconditional loop and real-open-world regressions; world-feedback includes the clock-clear-of-roof-bounds regression; world-feedback, ux-feedback and film-export-setup suites cover the third pass; watering 15, one-shots 31, ripe-glow 6, frontier 16, audio 9, endgame 11, features 9, opening 9, core 12, story 5; district detail: detail-districts 7, detail-ward-salt-sound 10, region-detail-bcn 3).
- `game/dist/The-Rain-Stops-Here.html` is rebuilt with `node game/tools/build-single-offline.mjs` (a dependency-free Node bundler; esbuild is not installed here): unminified, 4.59 MiB, sha256 `b3f4eacc8250757c2089ffd670e4d2b1bb633bc636a2c2944a6cf2b69ebf41d4`. The "matches a fresh `npm run build` bit for bit" note above applies to the original v5 commit, not to this fork's dist.
- Browser playtests (Chrome for Testing, 1440×900 and 390×844, plus an independent QA pass): the 12-beat opening plays end to end through the real controls; the ticket desk with train scribble logos and selected boarding state, journal book, torn-parchment atlas, catch tray icon panel (with Seeds), full-screen dusk/dawn rest, hidden-until-enemy HP petals, loop seams with all roads open, cemetery pond and creatures, starter squares, bean grow-in, inspect findings and seed-pod evade all work with zero page/console errors. The built offline HTML boots from `file://`, starts a journey and plays cleanly.

## Credits

- Story and design: John Haugeland
- Built by: STAR, FrontierRL
- Three.js 0.180.0, MIT license; see [`game/THIRD_PARTY_NOTICES.md`](game/THIRD_PARTY_NOTICES.md)
