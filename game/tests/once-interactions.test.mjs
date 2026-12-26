// Once-per-playthrough interactions: pure looks and small inspections retire
// after they are read, for the rest of the save.
//
// The rule: if the keeper chooses a look (inspect the cup, inspect the clear
// gutter, look at the far bank, inspect the mural) and reads its description,
// the option is gone next time. Practical loops stay: refilling the can,
// watering the plant, the kettle bowl, sleep, the daily drift, Rill's forecast
// and chat, the basin model, aperture modes, the side screen, the archive
// drawers and the feeding casts, the map and the seed counter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInitialState } from '../site/src/sim/state.js';
import {
  dispatch, availableInteractions, primaryInteraction, ONCE_CHOICES, REPEATABLE_CHOICES,
} from '../site/src/sim/commands.js';
import { hasEvent } from '../site/src/sim/achievements.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const COMMANDS = resolve(HERE, '..', 'site', 'src', 'sim', 'commands.js');

const fresh = () => createInitialState({ seed: 612, slotId: 'test-once' });

function interact(state, anchor, choice) {
  return dispatch(state, { type: 'interact', anchor, choice });
}

function ids(state, region, anchor) {
  return availableInteractions(state, region, anchor).map((o) => o.id);
}

function goto(state, region) {
  if (!state.world.unlocked.includes(region)) state.world.unlocked.push(region);
  return dispatch(state, { type: 'travel', region });
}

// ---------- the ruled catalogue ----------

test('every interactive choice is ruled: once-only looks, repeatable loops, or one-shot by state', () => {
  assert.ok(ONCE_CHOICES instanceof Set && REPEATABLE_CHOICES instanceof Set);
  for (const id of ONCE_CHOICES) assert.equal(REPEATABLE_CHOICES.has(id), false, `${id} is in both lists`);
  const src = readFileSync(COMMANDS, 'utf8');
  const body = src.slice(src.indexOf('export function availableInteractions'), src.indexOf('export function primaryInteraction'));
  const listed = new Set([...body.matchAll(/add\('([a-z0-9_]+)'/g)].map((m) => m[1]));
  assert.ok(listed.size > 90, `saw ${listed.size} interactive choice ids in availableInteractions`);
  for (const id of ONCE_CHOICES) assert.ok(listed.has(id), `${id} is offered by availableInteractions`);
  for (const id of REPEATABLE_CHOICES) assert.ok(listed.has(id), `${id} is offered by availableInteractions`);
  // The looks the keeper named by hand and the ones around them.
  for (const id of ['cup_inspect', 'gutter_inspect', 'plant_inspect', 'bench_inspect', 'lamp_inspect_quiet', 'calibration_inspect']) {
    assert.ok(ONCE_CHOICES.has(id), `${id} retires after one read`);
  }
  // Loops and toggles that stay open on purpose.
  for (const id of ['plant_care', 'can_refill_gutter', 'cup_refill', 'kettle_meal', 'shelter_rest', 'ward_gather',
    'rill_weather', 'rill_chat', 'model_open', 'mode_lens', 'mode_irrigation', 'mode_manual', 'raise_screen',
    'open_map', 'shop_open', 'drawer_open_archive', 'casts_fit', 'migration_wait']) {
    assert.ok(REPEATABLE_CHOICES.has(id), `${id} stays repeatable`);
  }
  // One-shot by state after use: never listed as repeatable either.
  for (const id of ['gutter_clear', 'cup_pick', 'flag_repair', 'kettle_pipe', 'kettle_heat', 'drawer_open',
    'pane_greenhouse', 'shelter_name', 'gauge_align', 'mosaic_solve', 'echo_right', 'negative_develop',
    'take_rubbing', 'drum_recover', 'bulb_tend', 'train_inspectors']) {
    assert.equal(ONCE_CHOICES.has(id), false, `${id} is one-shot by state, not by the ledger`);
    assert.equal(REPEATABLE_CHOICES.has(id), false, `${id} is one-shot by state`);
  }
  // Most of the catalogue is one-time: the ledger looks alone outnumber the
  // repeatable loops many times over, and with the state-gated choices the
  // one-shot share is far above half.
  assert.ok(ONCE_CHOICES.size >= 47, `once-only looks: ${ONCE_CHOICES.size}`);
  assert.ok(ONCE_CHOICES.size > REPEATABLE_CHOICES.size * 2);
  const oneShotShare = (listed.size - REPEATABLE_CHOICES.size) / listed.size;
  assert.ok(oneShotShare > 0.8, `one-shot share of interactive choices ${(oneShotShare * 100).toFixed(0)}%`);
});

// ---------- the retirement itself: every once-only look ----------

const FIXTURES = [
  // [region, anchor, once choice, setup that makes it available]
  ['station', 'cup', 'cup_inspect', (s) => {
    assert.equal(interact(s, 'cup', 'cup_pick').ok, true);
    assert.equal(interact(s, 'plant', 'plant_pour_cup').ok, true);
  }],
  ['station', 'gutter', 'gutter_inspect', (s) => {
    assert.equal(interact(s, 'gutter', 'gutter_clear').ok, true);
    assert.equal(interact(s, 'gutter', 'gutter_gather').ok, true);
    s.player.water = 4;
  }],
  ['station', 'plant', 'plant_inspect', () => {}],
  ['station', 'plant', 'plant_visit', (s) => { s.plant.firstCause = 'cup'; s.player.water = 1; }],
  ['station', 'flag', 'flag_inspect', () => {}],
  ['station', 'shelter', 'bench_inspect', () => {}],
  ['station', 'bench', 'bench_inspect', () => {}],
  ['station', 'benchTest', 'bench_inspect', () => {}],
  ['station', 'drawer', 'hatch_listen', (s) => { s.station.hatchKnocked = true; }],
  ['station', 'drawer', 'drawer_inspect', (s) => { s.station.drawerOpened = true; s.clues.gateCastSolved = true; }],
  ['station', 'greenhouse', 'greenhouse_inspect', (s) => { s.station.paneChoice = 'greenhouse'; }],
  ['station', 'kitchenLamp', 'lamp_inspect_quiet', (s) => { s.station.blinkCompared = true; s.oneShots['station:far-bank'] = true; }],
  ['station', 'calibration', 'calibration_inspect', (s) => { s.clues.calibration.tuned = true; }],
  ['station', 'beds', 'beds_inspect', () => {}],
  ['ward', 'bell', 'bell_inspect', (s) => { s.story.II.cursor = 1; }],
  ['ward', 'ledge', 'ledge_inspect', () => {}],
  ['ward', 'stones', 'stones_inspect', (s) => {
    s.story.II.cursor = 3;
    s.oneShots['ward:stones-count'] = true;
    s.oneShots['ward:crab-trade'] = true;
  }],
  ['ward', 'stones', 'stones_wait', () => {}],
  ['ward', 'liftDial', 'lift_inspect', () => {}],
  ['ward', 'tray', 'tray_inspect', (s) => { s.oneShots['ward:awl-knock'] = true; }],
  ['canopy', 'prints', 'prints_inspect', (s) => { s.story.III.cursor = 1; }],
  ['canopy', 'bridle', 'bridle_inspect', (s) => { s.oneShots['canopy:bridle-watch'] = true; }],
  ['canopy', 'fence', 'fence_inspect', () => {}],
  ['canopy', 'winch', 'winch_inspect', () => {}],
  ['canopy', 'shelter', 'refuge_inspect', () => {}],
  ['canopy', 'report', 'report_inspect', () => {}],
  ['lungworks', 'mine', 'mine_inspect', (s) => { s.lungworks.toolsBorrowed = true; s.lungworks.oreFractured = true; }],
  ['lungworks', 'rubbing', 'rubbing_inspect', () => {}],
  ['lungworks', 'rubbing', 'rubbing_taken_inspect', (s) => { s.lungworks.rubbingTaken = true; }],
  ['lungworks', 'drum', 'drum_inspect', (s) => { s.lungworks.drumRecovered = true; }],
  ['lungworks', 'heat', 'heat_inspect', (s) => { s.home.utilities.heat = true; }],
  ['salt', 'mosaic', 'mosaic_inspect', (s) => { s.salt.mosaicComplete = true; }],
  ['salt', 'echo', 'echo_inspect', (s) => { s.salt.echoSolved = true; }],
  ['salt', 'negative', 'negative_inspect', (s) => { s.salt.negativeDeveloped = true; }],
  ['salt', 'gallery', 'salt_chair_inspect', (s) => { s.salt.chairInspected = true; }],
  ['salt', 'bench', 'salt_bench_inspect', () => {}],
  ['orchard', 'casts', 'casts_inspect', (s) => { s.story.IV.cursor = 1; }],
  ['orchard', 'tuner', 'tuner_inspect', () => {}],
  ['orchard', 'bench', 'field_bench_inspect', () => {}],
  ['orchard', 'drawers', 'archive_drawer_inspect', () => {}],
  ['orchard', 'stand', 'stand_inspect', () => {}],
  ['orchard', 'stand', 'stand_inspect_after', (s) => { s.orchard.disposition = 'press'; s.oneShots['orchard:stand-return'] = true; }],
  ['engine', 'oru', 'oru_watch_visit', () => {}],
  ['engine', 'chair', 'gallery_inspect_empty', () => {}],
  ['engine', 'chair', 'gallery_inspect', (s) => { s.engine.farChairVisited = true; s.clues.farChairVisited = true; }],
  ['engine', 'chair', 'inspectors_inspect', (s) => {
    s.engine.farChairVisited = true;
    s.clues.farChairVisited = true;
    s.engine.graduationNear = true;
    s.engine.graduationFar = true;
  }],
  ['sound', 'mooring', 'sound_inspect', (s) => { s.frontier.soundOutcome = 'protect_kelp'; }],
  ['northIce', 'mast', 'north_inspect', (s) => { s.frontier.northOutcome = 'north_guide'; }],
  ['southCoast', 'rookery', 'south_inspect', (s) => { s.frontier.southOutcome = 'south_tunnel'; }],
];

test('every once-only look is offered, read once, then gone and refused', () => {
  const covered = new Set();
  for (const [region, anchor, choice, setup] of FIXTURES) {
    const state = fresh();
    goto(state, region);
    setup(state);
    assert.ok(ids(state, region, anchor).includes(choice), `${region}/${anchor}: ${choice} is offered before reading`);
    const first = interact(state, anchor, choice);
    assert.equal(first.ok, true, `${region}/${anchor}: ${choice} reads (${first.reason || ''})`);
    assert.ok((first.dialogue?.text || '').length > 0, `${region}/${anchor}: ${choice} has a description`);
    assert.equal(ids(state, region, anchor).includes(choice), false, `${region}/${anchor}: ${choice} retires after reading`);
    const again = interact(state, anchor, choice);
    assert.equal(again.ok, false, `${region}/${anchor}: ${choice} is refused a second time`);
    assert.match(again.reason, /already had a good look/i);
    covered.add(choice);
  }
  for (const id of ONCE_CHOICES) assert.ok(covered.has(id), `${id} is exercised by a fixture`);
});

test('inspecting the cup leaves the cup anchor with no prompt at all', () => {
  const state = fresh();
  assert.equal(interact(state, 'cup', 'cup_pick').ok, true);
  assert.equal(interact(state, 'plant', 'plant_pour_cup').ok, true);
  assert.deepEqual(ids(state, 'station', 'cup'), ['cup_inspect']);
  const look = interact(state, 'cup', 'cup_inspect');
  assert.equal(look.ok, true);
  assert.match(look.dialogue.text, /hair/i);
  assert.deepEqual(ids(state, 'station', 'cup'), []);
  assert.equal(primaryInteraction(state, 'station', 'cup'), null, 'no primary interaction, so no prompt');
  assert.equal(interact(state, 'cup').ok, false);
});

test('clearing the gutter stays one-shot and its last look retires after one read', () => {
  const state = fresh();
  assert.ok(ids(state, 'station', 'gutter').includes('gutter_clear'));
  assert.equal(interact(state, 'gutter', 'gutter_clear').ok, true);
  assert.equal(ids(state, 'station', 'gutter').includes('gutter_clear'), false, 'clearing is never offered twice');
  assert.equal(interact(state, 'gutter', 'gutter_clear').ok, false, 'a stale clear is refused');
  assert.equal(interact(state, 'gutter', 'gutter_gather').ok, true);
  state.player.water = 4;
  assert.deepEqual(ids(state, 'station', 'gutter'), ['gutter_inspect']);
  assert.equal(interact(state, 'gutter', 'gutter_inspect').ok, true);
  assert.deepEqual(ids(state, 'station', 'gutter'), [], 'the gutter has said everything it has to say');
});

test('the same look offered at several anchors retires once, across all of them', () => {
  // Outer Sound: the reef view is one description shared by four anchors.
  const sound = fresh();
  goto(sound, 'sound');
  sound.frontier.soundOutcome = 'protect_kelp';
  for (const anchor of ['mooring', 'feeding', 'panel', 'lead']) {
    assert.deepEqual(ids(sound, 'sound', anchor), ['sound_inspect'], `${anchor} offers the reef view`);
  }
  assert.equal(interact(sound, 'mooring', 'sound_inspect').ok, true);
  for (const anchor of ['mooring', 'feeding', 'panel', 'lead']) {
    assert.deepEqual(ids(sound, 'sound', anchor), [], `${anchor} retires with the look`);
  }
  // The orchard stand look is shared by the stand, the bloom and the sedge spot.
  const orchard = fresh();
  goto(orchard, 'orchard');
  assert.ok(ids(orchard, 'orchard', 'bloom').includes('stand_inspect'));
  assert.equal(interact(orchard, 'stand', 'stand_inspect').ok, true);
  assert.equal(ids(orchard, 'orchard', 'bloom').includes('stand_inspect'), false);
  assert.equal(ids(orchard, 'orchard', 'sedgespot').includes('stand_inspect'), false);
});

test('bench_inspect retires per spot: the keeper room, the bench nook and the teaching bench are separate looks', () => {
  const state = fresh();
  assert.deepEqual(ids(state, 'station', 'shelter'), ['bench_inspect']);
  assert.deepEqual(ids(state, 'station', 'bench'), ['bench_inspect']);
  assert.deepEqual(ids(state, 'station', 'benchTest'), ['bench_inspect']);
  assert.equal(interact(state, 'shelter', 'bench_inspect').ok, true);
  assert.deepEqual(ids(state, 'station', 'shelter'), []);
  assert.deepEqual(ids(state, 'station', 'bench'), ['bench_inspect'], 'the bench nook keeps its own look');
  assert.deepEqual(ids(state, 'station', 'benchTest'), ['bench_inspect'], 'the teaching bench keeps its own look');
  assert.equal(interact(state, 'bench', 'bench_inspect').ok, true);
  assert.equal(interact(state, 'bench', 'bench_inspect').ok, false);
  assert.deepEqual(ids(state, 'station', 'benchTest'), ['bench_inspect']);
});

test('retiring a look never removes the functional options beside it', () => {
  // Plant: sitting with it retires, watering stays (once a day).
  const plant = fresh();
  plant.plant.firstCause = 'cup';
  plant.player.water = 2;
  assert.deepEqual(ids(plant, 'station', 'plant').sort(), ['plant_care', 'plant_visit']);
  assert.equal(interact(plant, 'plant', 'plant_visit').ok, true);
  assert.deepEqual(ids(plant, 'station', 'plant'), ['plant_care']);
  assert.equal(interact(plant, 'plant', 'plant_care').ok, true);
  plant.calendar.day += 1;
  assert.deepEqual(ids(plant, 'station', 'plant'), ['plant_care'], 'watering returns the next day');
  // Tray: the daily drift stays after the gravel tray is inspected.
  const tray = fresh();
  goto(tray, 'ward');
  tray.oneShots['ward:awl-knock'] = true;
  assert.deepEqual(ids(tray, 'ward', 'tray').sort(), ['tray_inspect', 'ward_gather']);
  assert.equal(interact(tray, 'tray', 'tray_inspect').ok, true);
  assert.deepEqual(ids(tray, 'ward', 'tray'), ['ward_gather']);
  // Mine: the chimney look retires, the fracture inspect stays.
  const mine = fresh();
  goto(mine, 'lungworks');
  mine.lungworks.toolsBorrowed = true;
  mine.lungworks.oreFractured = true;
  assert.ok(ids(mine, 'lungworks', 'mine').includes('coin_sky'));
  assert.equal(interact(mine, 'mine', 'coin_sky').ok, true);
  assert.ok(ids(mine, 'lungworks', 'mine').includes('mine_inspect'));
  assert.equal(ids(mine, 'lungworks', 'mine').includes('coin_sky'), false);
  assert.equal(ids(mine, 'lungworks', 'vent').includes('coin_sky'), false, 'the same chimney at the vent anchor retires too');
  // Kettle broth and Rill's chat stay open; the daily forecast keeps coming back.
  const kettle = fresh();
  kettle.station.nutSeated = true;
  kettle.station.kettleHeated = true;
  assert.equal(availableInteractions(kettle, 'station', 'kettle').length, 1);
  const rill = fresh();
  goto(rill, 'canopy');
  assert.equal(interact(rill, 'rill', 'rill_chat').ok, true);
  assert.deepEqual(ids(rill, 'canopy', 'rill'), ['rill_weather', 'moth_shelter', 'rill_chat']);
  assert.equal(interact(rill, 'rill', 'rill_chat').ok, true, 'Rill keeps talking');
  rill.calendar.day += 1;
  assert.ok(ids(rill, 'canopy', 'rill').includes('rill_weather'), 'the forecast returns the next day');
});

test('save and reload keeps a retired look retired', () => {
  const state = fresh();
  state.player.water = 4;
  assert.equal(interact(state, 'gutter', 'gutter_clear').ok, true);
  assert.equal(interact(state, 'gutter', 'gutter_gather').ok, true);
  assert.equal(interact(state, 'gutter', 'gutter_inspect').ok, true);
  // The ledger is plain JSON on state, so it round-trips through a save.
  const reloaded = JSON.parse(JSON.stringify(state));
  assert.deepEqual(ids(reloaded, 'station', 'gutter'), []);
  assert.equal(interact(reloaded, 'gutter', 'gutter_inspect').ok, false);
  assert.ok(hasEvent(state, 'gutter_scrap'));
});

// ---------- playtest 2026-12-24: the two named prompts must never come back ----------

test('playtest examples: "Sit with the first plant" and "Inspect the clear gutter" are offered once and never again', () => {
  // Sit with the first plant: the prompt appears after the first pour, is read
  // once, and the prompt slot falls through to the daily watering.
  const plant = fresh();
  plant.player.carrying = 'cup';
  plant.station.cupTaken = true;
  assert.equal(interact(plant, 'plant', 'plant_pour_cup').ok, true);
  assert.equal(plant.plant.firstCause, 'cup');
  const firstPrompt = primaryInteraction(plant, 'station', 'plant');
  assert.equal(firstPrompt.id, 'plant_visit');
  assert.equal(firstPrompt.label, 'Sit with the first plant');
  assert.equal(interact(plant, 'plant', 'plant_visit').ok, true);
  // Gone the very next time the HUD asks, and it stays gone for a new day, a
  // refilled can and a save round-trip.
  assert.notEqual(primaryInteraction(plant, 'station', 'plant')?.id, 'plant_visit');
  assert.equal(ids(plant, 'station', 'plant').includes('plant_visit'), false);
  plant.calendar.day += 1;
  plant.player.water = 4;
  assert.equal(ids(plant, 'station', 'plant').includes('plant_visit'), false, 'still gone the next day');
  const reloadedPlant = JSON.parse(JSON.stringify(plant));
  assert.equal(ids(reloadedPlant, 'station', 'plant').includes('plant_visit'), false, 'still gone after a reload');
  assert.equal(interact(plant, 'plant', 'plant_visit').ok, false, 'a stale press is refused');
  assert.equal(interact(plant, 'plant', 'plant_visit').reason, 'You have already had a good look at this.');

  // Inspect the clear gutter: offered once the leaf is cleared, the scrap is
  // gathered and the can is full; read once, then the gutter offers nothing.
  const gutter = fresh();
  assert.equal(interact(gutter, 'gutter', 'gutter_clear').ok, true);
  assert.equal(interact(gutter, 'gutter', 'gutter_gather').ok, true);
  gutter.player.water = 4;
  const clearPrompt = primaryInteraction(gutter, 'station', 'gutter');
  assert.equal(clearPrompt.id, 'gutter_inspect');
  assert.equal(clearPrompt.label, 'Inspect the clear gutter');
  assert.equal(interact(gutter, 'gutter', 'gutter_inspect').ok, true);
  assert.equal(primaryInteraction(gutter, 'station', 'gutter'), null, 'no prompt at all after the one read');
  assert.deepEqual(ids(gutter, 'station', 'gutter'), []);
  gutter.calendar.day += 1;
  assert.deepEqual(ids(gutter, 'station', 'gutter'), [], 'still nothing the next day');
  const reloadedGutter = JSON.parse(JSON.stringify(gutter));
  assert.deepEqual(ids(reloadedGutter, 'station', 'gutter'), [], 'still nothing after a reload');
  assert.equal(interact(gutter, 'gutter', 'gutter_inspect').ok, false);
});
