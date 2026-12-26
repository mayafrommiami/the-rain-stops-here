// Once-only looks: complementary checks to once-interactions.test.mjs after
// the playtest note that inspecting the cup (or clearing the gutter) should
// not offer the same description a second time in one journey.
//
// ONCE_CHOICES and REPEATABLE_CHOICES in sim/commands.js rule the catalogue.
// This suite pins what the sibling suite does not:
//   1. every once-only look answers with its own line, never a region
//      fallback and never "that action is not available here yet" (sixteen
//      looks used to fall through to those or to an error);
//   2. the two playtest examples end with no prompt at all on the anchor;
//   3. the special once rules: the flag before and after the mend, the Last
//      Bell stand across a night, and the field bench tests;
//   4. the repeatable mechanics that must keep answering.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState } from '../site/src/sim/state.js';
import {
  dispatch, availableInteractions, primaryInteraction, ONCE_CHOICES, REPEATABLE_CHOICES,
} from '../site/src/sim/commands.js';
import { applyRainToPlant } from '../site/src/sim/agronomy.js';
import { countEvents } from '../site/src/sim/achievements.js';
import { OPENING_TOTAL } from '../site/src/sim/opening.js';

const fresh = () => createInitialState({ seed: 612, slotId: 'test-once-looks' });
const interact = (state, anchor, choice) => dispatch(state, { type: 'interact', anchor, choice });
const ids = (state, region, anchor) => availableInteractions(state, region, anchor).map((o) => o.id);
const option = (state, region, anchor, id) => availableInteractions(state, region, anchor).find((o) => o.id === id);
const goto = (state, region) => {
  if (!state.world.unlocked.includes(region)) state.world.unlocked.push(region);
  return dispatch(state, { type: 'travel', region });
};

// ---------------------------------------------------------------------------
// 1. The ruled catalogue: sets, coverage, and the once-only share.

test('the ruled catalogue covers every offered prompt and most of them read once', () => {
  assert.ok(ONCE_CHOICES instanceof Set && REPEATABLE_CHOICES instanceof Set);
  for (const id of ONCE_CHOICES) assert.equal(REPEATABLE_CHOICES.has(id), false, `${id} is in both lists`);
  for (const id of REPEATABLE_CHOICES) assert.doesNotMatch(id, /inspect/, `${id} is a mechanic, not an inspect`);
  const src = readFileSync(new URL('../site/src/sim/commands.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('export function availableInteractions'), src.indexOf('export function primaryInteraction'));
  const listed = new Set([...body.matchAll(/add\('([a-z0-9_]+)'/g)].map((m) => m[1]));
  for (const id of ONCE_CHOICES) assert.ok(listed.has(id), `${id} is offered by availableInteractions`);
  for (const id of REPEATABLE_CHOICES) assert.ok(listed.has(id), `${id} is offered by availableInteractions`);
  assert.ok(listed.size > 150, `saw ${listed.size} interactive choice ids`);
  assert.ok(ONCE_CHOICES.size >= 47, `once-only looks: ${ONCE_CHOICES.size}`);
  const oneShotShare = (listed.size - REPEATABLE_CHOICES.size) / listed.size;
  assert.ok(oneShotShare > 0.8, `one-shot share of interactive choices ${(oneShotShare * 100).toFixed(0)}%`);
  // The playtest's named examples are ledger looks.
  for (const id of ['cup_inspect', 'gutter_inspect', 'plant_inspect', 'plant_visit', 'bench_inspect', 'lamp_inspect_quiet', 'calibration_inspect']) {
    assert.ok(ONCE_CHOICES.has(id), `${id} retires after one read`);
  }
});

// ---------------------------------------------------------------------------
// 2. Every once look answers with its own line, then hides and refuses a repeat.

const FALLBACK_LINE = /Leaf backs turn violet|Blue water moves light|The Lungworks breathes in|not available here yet/i;

const LOOK_PROBES = [
  // Station
  { region: 'station', anchor: 'flag', id: 'flag_inspect' },
  { region: 'station', anchor: 'flag', id: 'flag_inspect', name: 'flag mended', setup: (s) => { s.station.flagRepaired = true; } },
  { region: 'station', anchor: 'cup', id: 'cup_inspect', setup: (s) => { s.station.cupTaken = true; } },
  { region: 'station', anchor: 'plant', id: 'plant_inspect' },
  { region: 'station', anchor: 'plant', id: 'plant_visit', setup: (s) => { applyRainToPlant(s, 'cup'); } },
  { region: 'station', anchor: 'gutter', id: 'gutter_inspect', setup: (s) => { interact(s, 'gutter', 'gutter_clear'); interact(s, 'gutter', 'gutter_gather'); } },
  { region: 'station', anchor: 'drawer', id: 'hatch_listen', setup: (s) => { s.station.hatchKnocked = true; } },
  { region: 'station', anchor: 'drawer', id: 'drawer_inspect', setup: (s) => { s.station.drawerOpened = true; s.clues.gateCastSolved = true; } },
  { region: 'station', anchor: 'greenhouse', id: 'greenhouse_inspect', setup: (s) => { s.station.paneChoice = 'greenhouse'; } },
  { region: 'station', anchor: 'shelter', id: 'bench_inspect' },
  { region: 'station', anchor: 'bench', id: 'bench_inspect' },
  { region: 'station', anchor: 'benchTest', id: 'bench_inspect' },
  { region: 'station', anchor: 'kitchenLamp', id: 'lamp_inspect_quiet', setup: (s) => { s.station.blinkCompared = true; s.oneShots['station:far-bank'] = true; } },
  { region: 'station', anchor: 'calibration', id: 'calibration_inspect' },
  { region: 'station', anchor: 'beds', id: 'beds_inspect' },
  // Drowned Ward
  { region: 'ward', anchor: 'bell', id: 'bell_inspect', setup: (s) => { s.story.II.cursor = 1; } },
  { region: 'ward', anchor: 'ledge', id: 'ledge_inspect', setup: (s) => { s.story.II.cursor = 2; } },
  { region: 'ward', anchor: 'stones', id: 'stones_inspect', setup: (s) => { s.story.II.cursor = 3; s.oneShots['ward:stones-count'] = true; s.oneShots['ward:crab-trade'] = true; } },
  { region: 'ward', anchor: 'stones', id: 'stones_wait' },
  { region: 'ward', anchor: 'liftDial', id: 'lift_inspect', setup: (s) => { s.story.I.cursor = 2; } },
  { region: 'ward', anchor: 'tray', id: 'tray_inspect', setup: (s) => { s.oneShots['ward:awl-knock'] = true; } },
  // Saffron Canopy
  { region: 'canopy', anchor: 'prints', id: 'prints_inspect', setup: (s) => { s.story.III.cursor = 1; } },
  { region: 'canopy', anchor: 'bridle', id: 'bridle_inspect', setup: (s) => { s.oneShots['canopy:bridle-watch'] = true; s.oneShots['canopy:bridle-ride'] = true; } },
  { region: 'canopy', anchor: 'fence', id: 'fence_inspect', setup: (s) => { s.story.III.cursor = 2; } },
  { region: 'canopy', anchor: 'winch', id: 'winch_inspect', setup: (s) => { s.story.III.cursor = 3; } },
  { region: 'canopy', anchor: 'refuge', id: 'refuge_inspect' },
  { region: 'canopy', anchor: 'report', id: 'report_inspect' },
  // Lungworks
  { region: 'lungworks', anchor: 'mine', id: 'mine_inspect', setup: (s) => { s.lungworks.toolsBorrowed = true; s.lungworks.oreFractured = true; s.oneShots['lungworks:coin-sky'] = true; } },
  { region: 'lungworks', anchor: 'rubbing', id: 'rubbing_inspect' },
  { region: 'lungworks', anchor: 'rubbing', id: 'rubbing_taken_inspect', setup: (s) => { s.lungworks.rubbingTaken = true; } },
  { region: 'lungworks', anchor: 'drum', id: 'drum_inspect', setup: (s) => { s.lungworks.drumRecovered = true; } },
  { region: 'lungworks', anchor: 'heat', id: 'heat_inspect', setup: (s) => { s.home.utilities.heat = true; } },
  // Salt Cathedral
  { region: 'salt', anchor: 'mosaic', id: 'mosaic_inspect', setup: (s) => { s.salt.mosaicComplete = true; } },
  { region: 'salt', anchor: 'echo', id: 'echo_inspect', setup: (s) => { s.salt.echoSolved = true; } },
  { region: 'salt', anchor: 'negative', id: 'negative_inspect', setup: (s) => { s.salt.negativeDeveloped = true; } },
  { region: 'salt', anchor: 'gallery', id: 'salt_chair_inspect', setup: (s) => { s.salt.chairInspected = true; } },
  { region: 'salt', anchor: 'bench', id: 'salt_bench_inspect' },
  // Red Orchard
  { region: 'orchard', anchor: 'casts', id: 'casts_inspect', setup: (s) => { s.story.IV.cursor = 1; } },
  { region: 'orchard', anchor: 'tuner', id: 'tuner_inspect' },
  { region: 'orchard', anchor: 'bench', id: 'field_bench_inspect' },
  { region: 'orchard', anchor: 'drawers', id: 'archive_drawer_inspect' },
  { region: 'orchard', anchor: 'stand', id: 'stand_inspect' },
  { region: 'orchard', anchor: 'stand', id: 'stand_inspect_after', setup: (s) => { s.story.IV.cursor = 5; s.orchard.disposition = 'press'; s.oneShots['orchard:stand-return'] = true; } },
  // Weather Engine
  { region: 'engine', anchor: 'oru', id: 'oru_watch_visit', setup: (s) => { s.story.V.cursor = 3; } },
  { region: 'engine', anchor: 'chair', id: 'gallery_inspect', setup: (s) => { s.story.V.cursor = 4; s.engine.farChairVisited = true; s.clues.farChairVisited = true; } },
  { region: 'engine', anchor: 'chair', id: 'inspectors_inspect', setup: (s) => { s.story.V.cursor = 4; s.engine.farChairVisited = true; s.clues.farChairVisited = true; s.engine.graduationNear = true; s.engine.graduationFar = true; } },
  { region: 'engine', anchor: 'chair', id: 'gallery_inspect_empty' },
  // Frontier
  { region: 'sound', anchor: 'mooring', id: 'sound_inspect', setup: (s) => { s.story.V.cursor = 4; s.frontier.soundOutcome = 'drift'; } },
  { region: 'northIce', anchor: 'mast', id: 'north_inspect', setup: (s) => { s.frontier.northOutcome = 'north_mark'; } },
  { region: 'southCoast', anchor: 'rookery', id: 'south_inspect', setup: (s) => { s.frontier.southOutcome = 'south_tunnel'; } },
];

test('every once look has a probe and every probe id is a ledger look', () => {
  const probed = new Set(LOOK_PROBES.map((p) => p.id));
  assert.deepEqual([...probed].sort(), [...ONCE_CHOICES].sort());
  // flag_inspect is probed before and after the mend; bench_inspect at its
  // three station anchors; every other look once.
  assert.equal(LOOK_PROBES.length, ONCE_CHOICES.size + 3);
});

test('every once look reads its own line, then hides and refuses a stale repeat', () => {
  for (const probe of LOOK_PROBES) {
    const label = `${probe.name || ''} ${probe.region}:${probe.anchor}:${probe.id}`.trim();
    const state = fresh();
    if (probe.setup) probe.setup(state);
    if (probe.region !== 'station') goto(state, probe.region);
    assert.ok(ids(state, probe.region, probe.anchor).includes(probe.id), `${label}: offered before use`);
    const first = interact(state, probe.anchor, probe.id);
    assert.equal(first.ok, true, `${label}: first look answers (${first.reason || ''})`);
    assert.ok(first.dialogue && typeof first.dialogue.text === 'string' && first.dialogue.text.length > 10, `${label}: has a description`);
    assert.doesNotMatch(first.dialogue.text, FALLBACK_LINE, `${label}: its own line, not a region fallback or an error`);
    const expectKey = probe.id === 'bench_inspect'
      ? `seen:${probe.region}:${probe.anchor}:${probe.id}`
      : `seen:${probe.region}:${probe.id}`;
    assert.equal(state.oneShots[expectKey], true, `${label}: ledger key recorded`);
    assert.equal(ids(state, probe.region, probe.anchor).includes(probe.id), false, `${label}: hidden after one read`);
    assert.equal(option(state, probe.region, probe.anchor, probe.id), undefined, `${label}: no longer in the Inspect list`);
    const again = interact(state, probe.anchor, probe.id);
    assert.equal(again.ok, false, `${label}: stale repeat refused`);
    assert.match(again.reason, /already had a good look/i, `${label}: refusal is quiet and plain`);
    assert.equal(again.dialogue, undefined, `${label}: no repeated description`);
  }
});

// ---------------------------------------------------------------------------
// 3. The two examples from the playtest.

test('the cup description is offered once and then leaves the anchor', () => {
  const state = fresh();
  assert.equal(interact(state, 'cup', 'cup_pick').ok, true);
  assert.equal(interact(state, 'plant', 'plant_pour_cup').ok, true);
  assert.deepEqual(ids(state, 'station', 'cup'), ['cup_inspect']);
  const first = interact(state, 'cup', 'cup_inspect');
  assert.equal(first.ok, true);
  assert.match(first.dialogue.text, /glued seam/);
  assert.deepEqual(ids(state, 'station', 'cup'), [], 'no inspection option once the description has been read');
  assert.equal(primaryInteraction(state, 'station', 'cup'), null);
  const again = interact(state, 'cup', 'cup_inspect');
  assert.equal(again.ok, false);
  assert.match(again.reason, /already had a good look/i);
  assert.equal(interact(state, 'cup').ok, false, 'E at the cup has nothing left to offer either');
});

test('clearing the gutter, gathering the scrap and inspecting it each read once; refilling stays repeatable', () => {
  const state = fresh();
  assert.equal(interact(state, 'gutter', 'gutter_clear').ok, true);
  assert.deepEqual(ids(state, 'station', 'gutter'), ['gutter_gather'], 'a full can hides the refill; the scrap wait');
  assert.equal(interact(state, 'gutter', 'gutter_gather').ok, true);
  assert.deepEqual(ids(state, 'station', 'gutter'), ['gutter_inspect']);
  const look = interact(state, 'gutter', 'gutter_inspect');
  assert.equal(look.ok, true);
  assert.deepEqual(ids(state, 'station', 'gutter'), [], 'a picked-clean, inspected gutter rests');
  const stale = interact(state, 'gutter', 'gutter_inspect');
  assert.equal(stale.ok, false);
  assert.match(stale.reason, /already had a good look/i);
  // Refilling is a mechanic: spend water and the refill prompt returns, again and again.
  state.player.water = 1;
  assert.deepEqual(ids(state, 'station', 'gutter'), ['can_refill_gutter']);
  assert.equal(interact(state, 'gutter', 'can_refill_gutter').ok, true);
  assert.equal(state.player.water, 4);
  assert.deepEqual(ids(state, 'station', 'gutter'), [], 'full again');
  state.player.water = 0;
  assert.equal(interact(state, 'gutter', 'can_refill_gutter').ok, true);
  assert.equal(state.player.water, 4);
});

// ---------------------------------------------------------------------------
// 4. Special once rules: the flag, the Last Bell stand and the field tests.

test('the flag reads once: before the mend, or the mended flag if it was saved for after', () => {
  // Read it first: the look is spent and mending does not bring it back.
  const early = fresh();
  assert.deepEqual(ids(early, 'station', 'flag'), ['flag_inspect']);
  assert.equal(interact(early, 'flag', 'flag_inspect').ok, true);
  early.story.I.cursor = 1;
  assert.deepEqual(ids(early, 'station', 'flag'), ['flag_repair'], 'mending is still the next verb');
  assert.equal(interact(early, 'flag', 'flag_repair').ok, true);
  assert.deepEqual(ids(early, 'station', 'flag'), [], 'both the look and the mend are done');
  assert.equal(interact(early, 'flag', 'flag_inspect').ok, false);
  // Mend first: the one look is the mended flag, and it reads that way.
  const late = fresh();
  late.story.I.cursor = 1;
  assert.equal(interact(late, 'flag', 'flag_repair').ok, true);
  const mended = option(late, 'station', 'flag', 'flag_inspect');
  assert.equal(mended.label, 'Inspect the mended flag');
  const read = interact(late, 'flag', 'flag_inspect');
  assert.equal(read.ok, true);
  assert.match(read.dialogue.text, /mended with red thread/);
  assert.deepEqual(ids(late, 'station', 'flag'), []);
  assert.equal(interact(late, 'flag', 'flag_inspect').ok, false);
});

test('stand_visit reads once the day of the choice and returns once the next morning', () => {
  const state = fresh();
  goto(state, 'orchard');
  state.story.IV.cursor = 5;
  state.orchard.disposition = 'press';
  state.story.IV.scenes.IV5 = { id: 'IV5', day: 4 };
  state.calendar.day = 4;
  assert.deepEqual(ids(state, 'orchard', 'stand'), ['stand_visit']);
  assert.equal(interact(state, 'stand', 'stand_visit').ok, true);
  assert.deepEqual(ids(state, 'orchard', 'stand'), [], 'no second look the same day');
  const stale = interact(state, 'stand', 'stand_visit');
  assert.equal(stale.ok, false);
  assert.match(stale.reason, /come back in the morning/i);
  state.calendar.day = 5;
  assert.deepEqual(ids(state, 'orchard', 'stand'), ['stand_visit'], 'the later-morning return is offered');
  const ret = interact(state, 'stand', 'stand_visit');
  assert.equal(ret.ok, true, ret.reason);
  assert.equal(countEvents(state, 'return_to_stand'), 1);
  assert.equal(interact(state, 'stand', 'stand_visit').ok, false, 'the return happens once');
  assert.deepEqual(ids(state, 'orchard', 'stand'), ['stand_inspect_after']);
  assert.equal(interact(state, 'stand', 'stand_inspect_after').ok, true);
  assert.deepEqual(ids(state, 'orchard', 'stand'), [], 'the stand rests after both looks');
});

test('each field bench test runs once; two distinct tests finish the scene', () => {
  const orchard = fresh();
  goto(orchard, 'orchard');
  orchard.story.IV.cursor = 2;
  orchard.orchard.tuning.tuned = true; // IV3's story prerequisite (the bloom had its dark interval)
  assert.deepEqual(ids(orchard, 'orchard', 'bench').sort(), ['field_brush', 'field_moth', 'field_slide']);
  assert.equal(interact(orchard, 'bench', 'field_brush').ok, true);
  assert.deepEqual(ids(orchard, 'orchard', 'bench').sort(), ['field_moth', 'field_slide']);
  const repeat = interact(orchard, 'bench', 'field_brush');
  assert.equal(repeat.ok, false);
  assert.match(repeat.reason, /already written/i);
  assert.equal(interact(orchard, 'bench', 'field_slide').ok, true);
  assert.equal(orchard.story.IV.cursor, 3);
});

// ---------------------------------------------------------------------------
// 5. The repeatable verbs keep working.

test('mechanics, boards and residents stay repeatable while looks leave', () => {
  // Aperture modes and the side screen toggle any number of times.
  const engine = fresh();
  goto(engine, 'engine');
  for (const mode of ['mode_lens', 'mode_irrigation', 'mode_manual', 'mode_lens']) {
    assert.equal(interact(engine, 'lens', mode).ok, true, mode);
  }
  assert.equal(interact(engine, 'shutter', 'raise_screen').ok, true);
  assert.equal(engine.engine.sideScreenRaised, true);
  assert.equal(interact(engine, 'shutter', 'raise_screen').ok, true);
  assert.equal(engine.engine.sideScreenRaised, false);

  // The summit checklist preview is a status read and keeps answering.
  const summit = fresh();
  goto(summit, 'engine');
  assert.ok(ids(summit, 'engine', 'summit').includes('summit_preview'));
  for (let i = 0; i < 2; i += 1) {
    const res = interact(summit, 'summit', 'summit_preview');
    assert.match(res.dialogue?.text || '', /Still needed|summit invitation/i);
    assert.ok(ids(summit, 'engine', 'summit').includes('summit_preview'), 'preview stays listed');
  }

  // Travel and shop boards stay open any time once the opening has handed the
  // map over at the route board (before that beat the travel atlas is not yet
  // earned, and its prompt waits for the board).
  const station = fresh();
  station.opening.stage = OPENING_TOTAL;
  assert.equal(interact(station, 'mapBoard', 'open_map').ok, true);
  assert.equal(interact(station, 'mapBoard', 'open_map').ok, true);
  assert.equal(interact(station, 'mapBoard', 'shop_open').ok, true);
  assert.ok(ids(station, 'station', 'mapBoard').includes('open_map'));
  assert.ok(ids(station, 'station', 'mapBoard').includes('shop_open'));

  // The Invariant room can be entered again.
  const inv = fresh();
  inv.clues.apertureAligned = true;
  assert.ok(ids(inv, 'station', 'calibration').includes('invariant_enter'));
  assert.equal(interact(inv, 'calibration', 'invariant_enter').ok, true);
  assert.equal(interact(inv, 'calibration', 'invariant_enter').ok, true);

  // Talking with Rill stays open (a resident, not a landmark).
  const rill = fresh();
  goto(rill, 'canopy');
  assert.ok(REPEATABLE_CHOICES.has('rill_chat'));
  assert.equal(interact(rill, 'rill', 'rill_chat').ok, true);
  assert.equal(interact(rill, 'rill', 'rill_chat').ok, true, 'Rill keeps talking');

  // Wrong echo guesses can be tried again until the right arch answers.
  const salt = fresh();
  goto(salt, 'salt');
  assert.equal(interact(salt, 'echo', 'echo_left').ok, false);
  assert.equal(interact(salt, 'echo', 'echo_left').ok, false);
  assert.ok(ids(salt, 'salt', 'echo').includes('echo_left'));
  assert.equal(interact(salt, 'echo', 'echo_right').ok, true);
  assert.deepEqual(ids(salt, 'salt', 'echo'), ['echo_inspect'], 'solved: only the one-time look remains');
});
