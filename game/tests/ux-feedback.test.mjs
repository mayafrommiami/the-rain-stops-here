import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState } from '../site/src/sim/state.js';
import { dispatch, submitPanel, availableInteractions, primaryInteraction } from '../site/src/sim/commands.js';
import {
  STATION_INSPECT_SPOTS, inspectSpotFor, ANCHOR_FALLBACKS,
} from '../site/src/content/anchors.js';
import {
  inspectSpotNear, inspectSpotFound, inspectFoundCount, markInspectSpotFound,
  EVADE_MOMENT, canOfferEvadeMoment, seedPodAtPlayer, seedPodXAt,
  seedPodTutorialSeen, markSeedPodTutorial, seedPodGiftGiven, markSeedPodGift,
  openingFeature, advanceOpening, OPENING_STAGE_DEFS, OPENING_TARGETS,
} from '../site/src/sim/opening.js';
import { STORY_THREADS } from '../site/src/content/world.js';
import { renderCatchTrayPanel } from '../site/src/ui/panels.js';

const fresh = () => createInitialState({ seed: 612, slotId: 'test-ux' });

function interact(state, anchor, choice) {
  return dispatch(state, { type: 'interact', anchor, choice });
}

function option(state, region, anchor, id) {
  return availableInteractions(state, region, anchor).find((o) => o.id === id);
}

// ---------------------------------------------------------------------------
// 1. Organic Inspect (C) moments

test('inspect spots: 3 to 5 distinct station landmarks with short, real findings', () => {
  assert.ok(STATION_INSPECT_SPOTS.length >= 3 && STATION_INSPECT_SPOTS.length <= 5, '3 to 5 spots');
  const ids = new Set();
  for (const spot of STATION_INSPECT_SPOTS) {
    assert.ok(spot.id && !ids.has(spot.id), `unique id ${spot.id}`);
    ids.add(spot.id);
    assert.equal(inspectSpotFor(spot.id), spot);
    assert.ok(Number.isFinite(spot.x) && Number.isFinite(spot.z));
    assert.ok(spot.radius >= 1.5 && spot.radius <= 4, `${spot.id} reach is human sized`);
    // Every spot sits on the Last Platform tile or its terrace/yard.
    assert.ok(spot.x >= -19.4 && spot.x <= 24 && spot.z >= -0.8 && spot.z <= 14.45, `${spot.id} fits the station map`);
    assert.ok(spot.label.length <= 28 && spot.title.length <= 34, `${spot.id} copy stays terse`);
    assert.ok(spot.note.length > 30 && spot.note.length <= 140, `${spot.id} note is a short finding`);
    assert.ok(spot.journal.length > 12 && spot.journal.length <= 90, `${spot.id} journal note is one line`);
    // No em or en dashes in the new copy.
    for (const text of [spot.label, spot.title, spot.note, spot.journal]) {
      assert.doesNotMatch(text, /[\u2013\u2014]/, `${spot.id} copy has no long dashes`);
    }
  }
  // One spot is teachable on the first day, within reach of the opening walk
  // from the spawn to the route board and the cracked cup.
  const spawn = { x: -16.6, z: 2.8 };
  const walk = OPENING_TARGETS.walk;
  const cup = OPENING_TARGETS.cup;
  const early = STATION_INSPECT_SPOTS.some((spot) => {
    for (let t = 0; t <= 1.001; t += 0.05) {
      const x = spawn.x + (cup.x - spawn.x) * t, z = spawn.z + (cup.z - spawn.z) * t;
      if (Math.hypot(x - spot.x, z - spot.z) <= spot.radius) return true;
    }
    return Math.hypot(walk.x - spot.x, walk.z - spot.z) <= spot.radius + 0.6;
  });
  assert.equal(early, true, 'an inspect spot is reachable on the first walk');
});

test('inspect spots: nearest unfound spot wins, found spots stop offering, once only', () => {
  const state = fresh();
  const clock = inspectSpotFor('clock');
  // Out of region: nothing to inspect.
  assert.equal(inspectSpotNear({ ...state, player: { ...state.player, region: 'ward' } }, clock.x, clock.z), null);
  // Far away: nothing.
  assert.equal(inspectSpotNear(state, 10, 4), null);
  // Within reach: the spot, and it isn't marked found until C reveals it.
  const near = inspectSpotNear(state, clock.x, clock.z + 1.2);
  assert.equal(near.id, 'clock');
  assert.equal(inspectSpotFound(state, 'clock'), false);
  assert.equal(inspectFoundCount(state), 0);
  assert.equal(markInspectSpotFound(state, 'clock'), true);
  assert.equal(markInspectSpotFound(state, 'clock'), false, 'second mark is a no-op');
  assert.equal(inspectSpotFound(state, 'clock'), true);
  assert.equal(inspectFoundCount(state), 1);
  // The same place no longer offers the spot; standing between two spots
  // picks the closer unfound one.
  assert.equal(inspectSpotNear(state, clock.x, clock.z), null);
  const seam = inspectSpotFor('track_seam');
  const cairn = inspectSpotFor('cairn');
  assert.ok(seam && cairn);
  assert.equal(markInspectSpotFound(state, 'nope'), false, 'unknown ids are ignored');
  // A midpoint between two spots inside both reaches picks the nearer one.
  const probe = { x: (seam.x + clock.x) / 2, z: (seam.z + clock.z) / 2 };
  const picked = inspectSpotNear(state, probe.x, probe.z);
  if (picked) {
    const dPicked = Math.hypot(probe.x - picked.x, probe.z - picked.z);
    for (const spot of STATION_INSPECT_SPOTS) {
      if (inspectSpotFound(state, spot.id)) continue;
      if (Math.hypot(probe.x - spot.x, probe.z - spot.z) <= spot.radius) {
        assert.ok(dPicked <= Math.hypot(probe.x - spot.x, probe.z - spot.z) + 1e-9);
      }
    }
  }
  // Bad input never throws.
  assert.equal(inspectSpotNear(null, 0, 0), null);
  assert.equal(inspectSpotNear(state, NaN, 0), null);
});

test('inspect unlocks with the first cup so C can be taught on day one', () => {
  const s = fresh();
  assert.equal(openingFeature(s, 'inspect'), false, 'not before the first move');
  s.onboarding.moved = 3.2; advanceOpening(s);             // wake -> cup
  assert.equal(openingFeature(s, 'inspect'), true, 'C is available from the first cup');
  assert.equal(openingFeature(s, 'tools'), false, 'the can still waits for the pour');
  s.station.cupTaken = true; advanceOpening(s);            // cup -> pour
  assert.equal(openingFeature(s, 'inspect'), true);
  assert.equal(openingFeature(s, 'tools'), false);
  s.plant.firstCause = 'cup'; advanceOpening(s);           // pour -> flag
  assert.equal(openingFeature(s, 'tools'), true);
  assert.equal(openingFeature(s, 'inspect'), true);
});

// ---------------------------------------------------------------------------
// 2. Windblown seed-pod Evade (Space) moment

test('seed-pod evade moment: pure phases are forgiving and never punishing', () => {
  const lane = EVADE_MOMENT.laneZ;
  // The pod rolls along the clear track-side lane inside the loop tile.
  assert.ok(EVADE_MOMENT.laneZ >= -0.8 && EVADE_MOMENT.laneZ <= 6.05);
  assert.ok(EVADE_MOMENT.startX >= -19 && EVADE_MOMENT.endX <= 24);
  assert.ok(EVADE_MOMENT.endX - EVADE_MOMENT.startX >= 18, 'a visible roll across the tiles');
  assert.ok(EVADE_MOMENT.speed > 2 && EVADE_MOMENT.speed < 8);
  const liveSeconds = (EVADE_MOMENT.nearX + 0.85) / EVADE_MOMENT.speed;
  assert.ok(liveSeconds >= 0.9, `expected at least ~0.9 s to react, got ${liveSeconds.toFixed(2)} s`);
  const pod = { x: 0 };
  // Standing in the lane: coming, then live, then passed (a small window either side).
  assert.equal(seedPodAtPlayer(null, 0, lane), 'none');
  assert.equal(seedPodAtPlayer({ x: -5 }, 0, lane), 'coming');
  assert.equal(seedPodAtPlayer({ x: -EVADE_MOMENT.nearX - 0.01 }, 0, lane), 'coming');
  assert.equal(seedPodAtPlayer({ x: -EVADE_MOMENT.nearX }, 0, lane), 'live');
  assert.equal(seedPodAtPlayer(pod, 0, lane), 'live');
  assert.equal(seedPodAtPlayer({ x: 0.85 }, 0, lane), 'live', 'still live once at Purl’s feet');
  assert.equal(seedPodAtPlayer({ x: 0.9 }, 0, lane), 'passed');
  // Out of the lane (e.g. on the terrace): clear, no cue, no bump.
  assert.equal(seedPodAtPlayer(pod, 0, lane + EVADE_MOMENT.nearZ + 0.01), 'clear');
  assert.equal(seedPodAtPlayer(pod, 0, 6.0), 'clear');
  // The pod's position is a simple function of time and ends past the tile lane.
  assert.equal(seedPodXAt(0), EVADE_MOMENT.startX);
  assert.ok(seedPodXAt(3) > EVADE_MOMENT.startX);
  assert.ok(seedPodXAt(100) > EVADE_MOMENT.endX);
});

test('seed-pod evade moment: offered only on the station once Evade is part of play', () => {
  const s = fresh();
  assert.equal(canOfferEvadeMoment(s), false, 'never during the first evening');
  // Walk the opening to the board beat (Evade unlocks at the route board).
  s.onboarding.moved = 3.2; advanceOpening(s);
  s.station.cupTaken = true; advanceOpening(s);
  s.plant.firstCause = 'cup'; advanceOpening(s);
  s.calendar.minute = 18 * 60 + 12; s.calendar.signalPending = true;
  s.station.firstEveningResolved = true; s.calendar.opening = false; s.calendar.signalPending = false;
  advanceOpening(s);
  s.calendar.day = 2; s.calendar.minute = 6 * 60; advanceOpening(s);
  assert.equal(openingFeature(s, 'evade'), true);
  // Still mid-opening (board beat): evade is unlocked, so pods may roll.
  assert.equal(canOfferEvadeMoment(s), true);
  // Not on other districts, and not without a state.
  assert.equal(canOfferEvadeMoment({ ...s, player: { ...s.player, region: 'ward' } }), false);
  assert.equal(canOfferEvadeMoment(null), false);
});

test('seed-pod evade moment: tutorial and gift flags are once-only oneShots', () => {
  const s = fresh();
  assert.equal(seedPodTutorialSeen(s), false);
  assert.equal(seedPodGiftGiven(s), false);
  markSeedPodTutorial(s);
  markSeedPodGift(s);
  assert.equal(seedPodTutorialSeen(s), true);
  assert.equal(seedPodGiftGiven(s), true);
  assert.equal(s.oneShots['evade:seedpod-tutorial'], true);
  assert.equal(s.oneShots['evade:seedpod-gift'], true);
  // Old saves without oneShots normalise to "not seen / not given".
  assert.equal(seedPodTutorialSeen({}), false);
  assert.equal(seedPodGiftGiven({}), false);
  // Marking without a state is a silent no-op.
  markSeedPodTutorial(null);
  markSeedPodGift(undefined);
});

// ---------------------------------------------------------------------------
// 3. Compare lantern / far bank context

test('the kitchen lantern prompt names the verb and the comparison in plain words', () => {
  const state = fresh();
  const cmp = option(state, 'station', 'kitchenLamp', 'lamp_compare');
  assert.ok(cmp, 'lamp_compare stays the action id');
  assert.equal(cmp.label, 'Compare the kitchen lantern with the far bank');
  assert.match(cmp.detail, /shutter/i);
  assert.match(cmp.detail, /far-bank/i);
  assert.equal(primaryInteraction(state, 'station', 'kitchenLamp').id, 'lamp_compare');
  assert.equal(primaryInteraction(state, 'station', 'kitchenLamp').label, cmp.label);
  // The lead / journal line explains the two lights before the prompt does.
  const v1 = STORY_THREADS.V.scenes[0];
  assert.equal(v1.id, 'V1');
  assert.equal(v1.anchor, 'kitchenLamp');
  assert.match(v1.hint, /kitchen lantern/i);
  assert.match(v1.hint, /far bank/i);
  // The comparison still works and still completes V1 the same way.
  const res = interact(state, 'kitchenLamp', 'lamp_compare');
  assert.equal(res.ok, true, res.reason);
  assert.equal(state.station.blinkCompared, true);
  assert.equal(state.clues.invitation, true);
  assert.equal(state.story.V.cursor, 1);
  assert.ok(option(state, 'station', 'kitchenLamp', 'lamp_inspect'), 'look at the far bank follows');
});

// ---------------------------------------------------------------------------
// 4. Catch tray opens as an icon panel, not a text list

test('drawer_open grants the same keepsakes and opens the catch_tray panel', () => {
  const state = fresh();
  assert.equal(interact(state, 'gutter', 'gutter_clear').ok, true);
  const res = interact(state, 'drawer', 'drawer_open');
  assert.equal(res.ok, true, res.reason);
  assert.equal(res.panel, 'catch_tray');
  assert.equal(res.openPanel, undefined, 'no longer jumps to the seeds journal tab');
  assert.equal(res.dialogue, undefined, 'no text list of the tray contents');
  assert.equal(state.station.drawerOpened, true);
  assert.ok((state.inventory.items.glazed_key || 0) >= 1);
  assert.ok((state.inventory.items.chalk || 0) >= 1);
  assert.ok((state.inventory.items.loan_cloth || 0) >= 1);
  assert.ok((state.inventory.items.spoon || 0) >= 1);
  assert.equal(state.inventory.seeds.pocket_bean, 6, 'the drawer also tucks in two pocket-bean seeds');
  const tray = renderCatchTrayPanel(state);
  assert.match(tray.content, /Seeds/, 'the catch tray shows a Seeds icon tile');
  assert.match(tray.content, /×6/, 'the Seeds tile carries the packet count');
  assert.match(res.inventoryNotice, /brass nut/i);
  // The informational panel accepts a submit/close cleanly.
  const sub = submitPanel(state, 'catch_tray', {});
  assert.equal(sub.ok, true);
  // A second open is refused exactly as before.
  assert.equal(interact(state, 'drawer', 'drawer_open').ok, false);
});

test('main.js routes the catch tray, rest transition and organic moments', () => {
  const src = readFileSync(new URL('../site/src/main.js', import.meta.url), 'utf8');
  assert.match(src, /renderCatchTrayPanel\s*\(this\.state\)/, 'catch_tray route wired in openSpecialPanel');
  assert.match(src, /this\.ui\.restTransition\(mid\)/, 'sleep runs inside the rest transition');
  assert.match(src, /restTransition\(mid\)[\s\S]{0,220}else await mid\(\)/, 'guarded fallback when restTransition is missing');
  assert.match(src, /this\.resolveEvadeMoment\(\)/, 'Space evade resolves the seed-pod moment');
  assert.match(src, /this\.revealInspectSpot\(spot\)/, 'C reveals an inspect spot');
  assert.match(src, /maybeLampLead\(\)/, 'the lantern lead card is triggered in play');
  // The UI export really exists in panels.js (integration contract).
  const panels = readFileSync(new URL('../site/src/ui/panels.js', import.meta.url), 'utf8');
  assert.match(panels, /export function renderCatchTrayPanel\(state\)/);
  const shell = readFileSync(new URL('../site/src/ui/shell.js', import.meta.url), 'utf8');
  assert.match(shell, /async restTransition\(runMid\)/);
});

// ---------------------------------------------------------------------------
// 5. Starter squares clarity

test('opening copy explains the numbered starter squares and once-a-day watering', () => {
  const s = fresh();
  const defs = Object.fromEntries(OPENING_STAGE_DEFS.map((d) => [d.id, d]));
  assert.equal(defs.plant.title, 'Plant a seed');
  assert.match(defs.plant.why, /numbered square/i);
  assert.match(defs.plant.hint, /numbered square/i);
  assert.match(defs.water.why, /once|a day|drink/i);
  const beds = option(s, 'station', 'beds', 'beds_inspect');
  assert.ok(beds);
  assert.match(beds.detail, /numbered squares/i);
  assert.match(beds.detail, /once a day/i);
  const res = interact(s, 'beds', 'beds_inspect');
  assert.equal(res.ok, true);
  assert.match(res.dialogue.text, /numbered squares/i);
  assert.match(res.dialogue.text, /water it once a day/i);
  // All opening copy stays inside the short-card limits the opening tests assert.
  for (const def of OPENING_STAGE_DEFS) {
    assert.ok(def.title.length <= 30, `${def.id} title`);
    assert.ok(def.hint.length <= 48, `${def.id} hint`);
    assert.ok(def.hintTouch.length <= 48, `${def.id} touch hint`);
    assert.ok(def.why.length <= 46, `${def.id} why`);
  }
});

// ---------------------------------------------------------------------------
// 6. Station loop data and anchor contract

test('the loop band and station gate anchors keep their contract', () => {
  const src = readFileSync(new URL('../site/src/sim/walk-path.js', import.meta.url), 'utf8');
  const bandLine = /export const STATION_LOOP = Object\.freeze\(\{\s*minX: (-?[\d.]+), maxX: (-?[\d.]+), minZ: (-?[\d.]+), maxZ: (-?[\d.]+), period: (-?[\d.]+)/.exec(src);
  assert.ok(bandLine, 'STATION_LOOP literal present');
  assert.deepEqual(bandLine.slice(1).map(Number), [-19, 24, -0.8, 6.05, 43]);
  assert.doesNotMatch(src, /canExit\s*\(nextX/, 'stationLoopWrap ignores canExit');
  // Gate anchors stay as map-travel gates on the platform.
  assert.ok(ANCHOR_FALLBACKS.station.wardGate && ANCHOR_FALLBACKS.station.canopyGate);
});
