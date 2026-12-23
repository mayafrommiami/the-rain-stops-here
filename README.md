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

**Moving and controls**
- **Click-to-move with pathfinding** (`game/site/src/sim/walk-path.js`, wired into `main.js`): clicking or tapping the ground plans a walkable route around benches, beds, plots and pillars, with a target marker and clean arrival/cancel. Clicking a plot, anchor or obstacle centre walks Purl up to its edge. Clicks land on the raised deck under the cursor (the pick plane is the local ground height, not y = 0), accurate to a few centimetres on desktop and on phone viewports.
- **Sprint**: hold Shift (desktop), push the touch ring to the edge, or push a gamepad stick; holding Shift while click-walking also hurries along the planned path.
- **A one-step collision resolver** (`resolveStep`): the seam wrap, axis sliding, a head-on tangent slip, and an escape when Purl's spot is itself blocked — Purl no longer wedges at bed corners or gets stuck sliding into raised beds.
- **The Last Platform loops** — walking off either end of the 43 m station tile (x −19 → 24) wraps to the other end, and the whole station scene (tiles, tracks, canopy, arbors, kiosk, trees, hills) is repeated 43 m either side of the seam so the view stays continuous. Clicking near a platform end walks off and loops too. Open road connections stay real exits.
- **Guided opening** (`game/site/src/sim/opening.js`): a 12-beat first evening and first morning disguised as play (walk → cup → pour → 18:12 flag → sleep → route board → plant → water → gutter → drawer → nut → heat the kettle). One visible goal at a time with an in-world icon bubble; the HUD starts with only Pause and the card, then the action cluster, watering can, journal, map and build arrive as rewards. Out-of-order actions count, QA and old saves normalise to "done"; 9 tests in `game/tests/opening.test.mjs`.

**Character and creatures**
- **Purl**: no outline; docile face (large glossy eyes, arched brows, smile, blush); leaf-bud head of broad layered petals with veins; antennae with teardrop tips; coat with belt, buckle, buttons, fur trim; chunky boots; brass pack with a glowing lantern orb; flag with bloom stamps. Motion: planted heel-to-toe steps with a body bob and run bounce, idle breathing/blink/look-around, hop/wave, and a rare clumsy trip-and-recover. Feet are driven by the distance actually walked.
- **Creatures**: every animal in the game — 54 in all, including the 36-bird coast huddles — moves, startles when Purl comes close, varies in size and colour, and one pest per district follows her around.
- **Company** (`game/site/src/render/company.js`): 16 extra characters — Old Kettle automaton, a leaf-mantled butler, a bug-ball porter train with windsock, a wind-kite trio, beetle porters, glow-grass fountains and nine shy peekers that hide and peek back.

**World and graphics**
- **Closer camera** (station 11.8 → 10.1, outer districts 15.5 → 13.3, engine 21.0 → 18.0) and a **hand-laid terracotta tile floor** (uneven joints, per-tile tones, cracks, chips, missing tiles, moss, fallen leaves, a sprout-dot border).
- **Station placement**: the kettle room, greenhouse and test bench sit on the terrace rather than across the platform lane; the starter beds are solid brick; the spawn is the west edge of the platform; the name board stands on posts; hanging lanterns are arc-lamp posts; a broken arch stands on piers; the Outer Sound's cobalt sea is back (connector carving no longer hides region-spanning floors).
- **Region life** (`game/site/src/render/region-life.js` + `life/*.js`): every district gained ground paint, feathered grass, blooms, lanterns, pools, backdrop silhouettes, mist, birds and drifters — 790–1,849 meshes per district.
- **Lighting** (`lighting.js` + `game-render.js`): a time-of-day and weather rig (golden hour → sunset → blue hour → night; rain dims and cools), lantern halos and light pools, a glow cloud for bright emissives, drifting mist, a warm/cool grade overlay, and rain in the opening scene. Foreground buildings (Kettle room, Greenhouse) fade to a 20 % ghost while they would hide Purl.
- **Speed**: `transmission` was removed from the glass materials and only the active district keeps its point lights on — every district holds 60 fps in Chrome for Testing on an M4 (the station was 19 fps).
- **UI**: Trattatello / Chalkboard SE / Noteworthy type; brush-sketched HUD icons; 143 painted content icons across the journal, travel atlas, build, shop and guide; trimmed panel copy; the missing "Name the shelter" panel added.

**Endgame**
- **Last Evening** (`sim/evening.js`, `content/endgame.js`, `ui/endgame-panels.js`, 11 tests): four guests with small asks (Brazier, Sallow, the Loose Winds, the Trundle), corner lanterns, flag words, shared tea, and five morning-after rounds with a card epilogue.

**Tests and build**
- `node --test tests/*.test.mjs` → **85 passed, 0 failed** (51 original + 14 in `walk-path.test.mjs` + 11 in `endgame.test.mjs` + 9 in `opening.test.mjs`).
- `game/dist/The-Rain-Stops-Here.html` is rebuilt with `node game/tools/build-single-offline.mjs` (a dependency-free Node bundler; esbuild is not installed here): unminified, 3.61 MiB, sha256 `b3ba777252b6a83481c7b0289d8465a5fa662cc108f191b9c87986d996bbdad8`. The "matches a fresh `npm run build` bit for bit" note above applies to the original v5 commit, not to this fork's dist.
- Browser playtests (Chrome for Testing, 1366×768 and 390×844): the 12-beat opening plays end to end with no page errors; ten-district tour clean; random-walk in five districts with every finish position walkable; all districts at 60 fps.

## Credits

- Story and design: John Haugeland
- Built by: STAR, FrontierRL
- Three.js 0.180.0, MIT license; see [`game/THIRD_PARTY_NOTICES.md`](game/THIRD_PARTY_NOTICES.md)
