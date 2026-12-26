// Travel-map prompt, pause and loop-click wiring.
//
// The playtest note: near the arch on the Last Platform the prompt read
// "E, open the travel map" and pressing E did nothing; the same prompt kept
// showing while a panel was open; clicking at the platform threshold stopped
// there instead of carrying on round the loop.
//
//   1. Before the opening hands the map over at the route board, no gate, skiff
//      or board offers "Open the travel map" (a prompt that could only fail),
//      and a stale open_map is refused with a reason instead of opening an
//      empty panel.
//   2. At the board beat and after it, the board and every gate open the map.
//   3. The HUD context rests while a panel, dialogue or the film room owns the
//      screen, so the world prompt does not linger over the travel map.
//   4. Pointer clicks at the loop thresholds go to the loop planner with the
//      raw click (walker detail lives in tests/walk-path.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState } from '../site/src/sim/state.js';
import { dispatch, availableInteractions, primaryInteraction } from '../site/src/sim/commands.js';
import { OPENING_INDEX, OPENING_TOTAL } from '../site/src/sim/opening.js';

const fresh = () => createInitialState({ seed: 612, slotId: 'test-travel-map-prompt' });
const ids = (state, region, anchor) => availableInteractions(state, region, anchor).map((o) => o.id);
const interact = (state, anchor, choice) => dispatch(state, { type: 'interact', anchor, choice });

// Every place the atlas can be opened from: the station arch and gates, the
// route board, the Ward skiff and the Ward 'ward' mark.
const STATION_GATES = ['ferry', 'wardGate', 'canopyGate', 'ward'];

test('before the route board beat no gate, skiff or board offers a travel-map prompt', () => {
  const state = fresh();
  // The opening starts at the walk beat; the board beat is several steps in.
  assert.ok(OPENING_INDEX.board > 0);
  for (const region of ['station', 'ward']) {
    for (const anchor of region === 'station' ? [...STATION_GATES, 'mapBoard'] : ['ferry']) {
      const offered = ids(state, region, anchor);
      assert.equal(offered.includes('open_map'), false, `${region}:${anchor} must not offer open_map before the board beat`);
    }
  }
  // The arch the player walks up to has no primary verb at all, so no prompt
  // shows: no dead "Open the travel map" pill on the first platform.
  assert.equal(primaryInteraction(state, 'station', 'canopyGate'), null);
  assert.equal(primaryInteraction(state, 'station', 'wardGate'), null);
  // A stale command is refused with a reason, not an empty map panel.
  const stale = interact(state, 'canopyGate', 'open_map');
  assert.equal(stale.ok, false);
  assert.match(stale.reason, /route board/i);
  assert.equal(stale.openPanel, undefined);
  assert.equal(interact(state, 'mapBoard', 'open_map').ok, false);
  assert.equal(interact(fresh(), 'ferry', 'open_map').ok, false);
});

test('at the board beat the route board opens the map, then every gate follows', () => {
  const state = fresh();
  state.player.region = 'station';
  state.opening.stage = OPENING_INDEX.board;
  // The board itself is live the moment its beat arrives: E opens the atlas.
  assert.ok(ids(state, 'station', 'mapBoard').includes('open_map'));
  const open = interact(state, 'mapBoard', 'open_map');
  assert.equal(open.ok, true);
  assert.equal(open.openPanel, 'map');
  // The app's openMap() records the beat when the board's panel opens; the
  // sim command only answers "open the map panel" (pinned in the source test).
  // With the beat seen, the arch prompt appears and works.
  state.opening.sawMap = true;
  assert.ok(ids(state, 'station', 'canopyGate').includes('open_map'));
  assert.equal(primaryInteraction(state, 'station', 'canopyGate').id, 'open_map');
  for (const anchor of STATION_GATES) {
    const res = interact(state, anchor, 'open_map');
    assert.equal(res.ok, true, `${anchor} opens the map once it is earned`);
    assert.equal(res.openPanel, 'map');
  }
});

test('once the opening is done every travel-map prompt opens the map', () => {
  for (const region of ['station', 'ward']) {
    const state = fresh();
    state.opening.stage = OPENING_TOTAL;
    state.player.region = region;
    for (const anchor of region === 'station' ? [...STATION_GATES, 'mapBoard'] : ['ferry']) {
      assert.ok(ids(state, region, anchor).includes('open_map'), `${region}:${anchor} offers open_map after the opening`);
      const res = interact(state, anchor, 'open_map');
      assert.equal(res.ok, true, `${region}:${anchor} open_map succeeds`);
      assert.equal(res.openPanel, 'map');
    }
  }
  // The board's other counters survive beside it.
  const state = fresh();
  state.opening.stage = OPENING_TOTAL;
  assert.ok(ids(state, 'station', 'mapBoard').includes('shop_open'));
  // The board beat is recorded by the app's openMap(), which also lets the
  // map open at the board stage.
  const main = readFileSync(new URL('../site/src/main.js', import.meta.url), 'utf8');
  const om = main.slice(main.indexOf('  openMap(parent = null) {'), main.indexOf('  openMap(parent = null) {') + 520);
  assert.match(om, /opening\.stage === OPENING_INDEX\.board\) opening\.sawMap = true/, 'openMap records the board beat');
  assert.match(om, /if \(!this\.openingAllows\('map'\) && opening\.stage < OPENING_INDEX\.board\) return;/, 'openMap opens from the board beat on');
});

test('the world prompt rests while a panel, dialogue or the film room owns the screen', () => {
  const main = readFileSync(new URL('../site/src/main.js', import.meta.url), 'utf8');
  const at = main.indexOf('  computeContext() {');
  assert.ok(at > 0, 'computeContext is in main.js');
  const head = main.slice(at, at + 1400);
  assert.match(head, /if \(this\.panelKind \|\| this\.filmOpen \|\| this\.ui\.isDialogueOpen\(\)\) \{/, 'computeContext holds an idle context while the screen is owned');
  const guard = head.slice(head.indexOf('if (this.panelKind || this.filmOpen || this.ui.isDialogueOpen()) {'));
  assert.match(guard.slice(0, 260), /kind: 'none', label: ''/, 'the resting context carries no label, so nothing shows over the map');
  // The guard sits before the invariant/build/anchor branches.
  assert.ok(head.indexOf('this.panelKind || this.filmOpen') < head.indexOf("this.view === 'invariant'"));
  // A gamepad press on Use cannot fire the world verb under an open panel.
  const up = main.slice(main.indexOf('  usePrimary() {'), main.indexOf('  usePrimary() {') + 500);
  assert.match(up, /if \(this\.panelKind \|\| this\.filmOpen\) return;/, 'usePrimary bows out while a panel or the film room is open');
});

test('pointer clicks at the loop thresholds hand the raw click to the loop planner', () => {
  const main = readFileSync(new URL('../site/src/main.js', import.meta.url), 'utf8');
  assert.match(main, /import \{[^}]*stationLoopThreshold[^}]*\} from '\.\/sim\/walk-path\.js'/, 'main imports the shared threshold helper');
  const ptr = main.slice(main.indexOf('  onCanvasPointerUp(event) {'), main.indexOf('  findWalkableTarget(x, z) {'));
  assert.match(ptr, /stationLoopThreshold\(nearest\.x, nearest\.z\)/, 'an arch or gate on a loop threshold walks the loop instead of dead-ending');
  assert.match(ptr, /this\.setMoveTarget\(nearest\.x, nearest\.z, \{ loop: onThreshold \}\)/, 'the anchor click keeps its loop flag');
  assert.match(ptr, /stationLoopThreshold\(hit\.x, hit\.z\)/, 'a raw ground click in a threshold zone is checked before snapping');
  assert.match(ptr, /if \(loopPlan\.ok\) \{ this\.setMoveTarget\(hit\.x, hit\.z\); return; \}/, 'the unsnapped click is planned as a loop, so past-edge echoes land where they are shown');
});

test('the ending-speed loop: a completed opening stays a looping platform', async () => {
  // Sanity check against the real station rules: the east arch threshold and
  // the wrap agree on the same tile (after opening, with everything unlocked).
  const { OpenWorld } = await import('../site/src/render/open-world.js');
  const { planStationLoop: plan, stationLoopThreshold: zone, STATION_LOOP } = await import('../site/src/sim/walk-path.js');
  const world = Object.create(OpenWorld.prototype);
  world.lastState = null; world.safeSpawns = {}; world.localLinks = []; world.obstacles = []; world.rectObstacles = []; world.solidRects = []; world.decorBlockers = [];
  world.connections = [];
  const state = { world: { unlocked: ['station', 'ward', 'canopy'] } };
  assert.equal(zone(20.2, 4.5), 1);
  const res = plan(world, { x: 16, z: 4.5 }, { x: 20.6, z: 4.5 }, state, { wrap: (ax, az, bx, bz) => world.wrapStationMove(ax, az, bx, bz, state) });
  assert.equal(res.ok, true, `arch click loops on the real station (${res.reason || 'ok'})`);
  assert.deepEqual(res.goal, { x: STATION_LOOP.minX + (STATION_LOOP.maxX - 20.6), z: 4.5 });
});
