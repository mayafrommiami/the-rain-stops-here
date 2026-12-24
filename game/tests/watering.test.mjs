import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, ensureWaterState } from '../site/src/sim/state.js';
import { WATER_CAN_MAX, WATER_GROWTH_BOOST, TOOLS } from '../site/src/content/world.js';
import {
  waterPlot, applyWaterRow, coolDownWaterRow, refillCan, plotPreview, cropStage,
  plantSeed, harvestPlot, applyRainToPlant, WATERED_TODAY_REASON,
} from '../site/src/sim/agronomy.js';
import { dispatch, availableInteractions, primaryInteraction, tickWorld } from '../site/src/sim/commands.js';
import { advanceOpening, openingStage, OPENING_INDEX } from '../site/src/sim/opening.js';

const fresh = () => createInitialState({ seed: 612, slotId: 'test-watering' });

function readyBed() {
  const state = fresh();
  state.calendar.opening = false;
  state.station.gutterCleared = true;
  state.station.gutterLeafCleared = true;
  state.weather = { id: 'clear', name: 'Dry', rain: 0, intensity: 0, wind: 0.1, warningUntil: 0 };
  return state;
}

test('watering balance constants: a full can holds four pours and boosts growth a little', () => {
  assert.equal(WATER_CAN_MAX, 4);
  assert.ok(WATER_GROWTH_BOOST >= 0.12 && WATER_GROWTH_BOOST <= 0.15);
  // A freshly planted seed (0) moves to at least the sprout threshold (0.12).
  assert.ok(WATER_GROWTH_BOOST >= 0.12);
  const can = TOOLS.find((t) => t.id === 'can');
  assert.match(can.desc, /four squares/i);
  assert.match(can.desc, /once|one drink|a day/i);
});

test('a new journey starts with a full four-pour can and untouched squares', () => {
  const state = fresh();
  assert.equal(state.player.water, 4);
  assert.equal(state.player.water, WATER_CAN_MAX);
  for (const plot of state.plots) {
    assert.equal(plot.lastWateredDay, null);
    const preview = plotPreview(state, plot.id);
    assert.equal(preview.wateredToday, false);
    assert.equal(preview.canWater, plot.unlocked);
  }
  assert.equal(state.plant.lastWateredDay, null);
});

test('one can waters four distinct squares and refuses a fifth', () => {
  const state = readyBed();
  const ids = state.plots.filter((p) => p.unlocked).map((p) => p.id);
  assert.equal(ids.length, 4);
  for (const id of ids) {
    const plot = state.plots.find((p) => p.id === id);
    const before = plot.moisture;
    const res = waterPlot(state, id);
    assert.equal(res.ok, true, res.reason);
    assert.ok(Math.abs(plot.moisture - Math.min(1, before + 0.34)) < 1e-9);
    assert.equal(plot.lastWateredDay, state.calendar.day);
  }
  assert.equal(state.player.water, 0);
  assert.equal(state.farm.rowsWatered, 4);
  assert.equal(state.commandCounters.pours, 4);
  // A fifth square (even a fresh one) cannot be poured with an empty can.
  state.plots[0].lastWateredDay = null;
  const fifth = waterPlot(state, ids[0]);
  assert.equal(fifth.ok, false);
  assert.match(fifth.reason, /empty/i);
  assert.equal(state.player.water, 0);
});

test('a square watered today rejects a second drink without spending water', () => {
  const state = readyBed();
  const before = state.player.water;
  const first = waterPlot(state, 'plot.station.1');
  assert.equal(first.ok, true);
  const moisture = state.plots[0].moisture;
  const pours = state.commandCounters.pours;
  const second = waterPlot(state, 'plot.station.1');
  assert.equal(second.ok, false);
  assert.equal(second.reason, WATERED_TODAY_REASON);
  assert.equal(state.player.water, before - 1);
  assert.equal(state.plots[0].moisture, moisture);
  assert.equal(state.commandCounters.pours, pours);
  const preview = plotPreview(state, 'plot.station.1');
  assert.equal(preview.wateredToday, true);
  assert.equal(preview.canWater, false);
});

test('the day rollover allows watering the same square again', () => {
  const state = readyBed();
  assert.equal(waterPlot(state, 'plot.station.1').ok, true);
  state.player.water = WATER_CAN_MAX;
  state.calendar.day += 1;
  const again = waterPlot(state, 'plot.station.1');
  assert.equal(again.ok, true, again.reason);
  assert.equal(state.plots[0].lastWateredDay, state.calendar.day);
  assert.equal(state.player.water, WATER_CAN_MAX - 1);
  // Sleeping through midnight is the real rollover path; make sure the next
  // morning accepts a pour on the same square.
  const sleepState = readyBed();
  assert.equal(waterPlot(sleepState, 'plot.station.1').ok, true);
  sleepState.calendar.minute = 20 * 60;
  const slept = dispatch(sleepState, { type: 'sleep' });
  assert.equal(slept.ok, true, slept.reason);
  assert.equal(sleepState.calendar.day, 2);
  sleepState.player.water = WATER_CAN_MAX;
  assert.equal(waterPlot(sleepState, 'plot.station.1').ok, true);
});

test('watering nudges a freshly planted seed to the sprout stage and can ripen a crop', () => {
  const state = readyBed();
  assert.equal(plantSeed(state, 'plot.station.1', 'rain_radish').ok, true);
  assert.equal(plantSeed(state, 'plot.station.2', 'rain_radish').ok, true);
  const plant = state.plots[0].plant;
  assert.equal(plant.growth, 0);
  assert.equal(cropStage(plant), 'seed');
  const res = waterPlot(state, 'plot.station.1');
  assert.equal(res.ok, true);
  assert.ok(Math.abs(plant.growth - WATER_GROWTH_BOOST) < 1e-9);
  assert.equal(cropStage(plant), 'sprout');
  assert.ok(res.events.some((e) => e.type === 'watered'));
  // Watering a crop that is nearly ready finishes it and announces the ripeness.
  const state2 = readyBed();
  plantSeed(state2, 'plot.station.1', 'rain_radish');
  state2.plots[0].plant.growth = 0.95;
  const ripened = dispatch(state2, { type: 'water_plot', plotId: 'plot.station.1' });
  assert.equal(ripened.ok, true);
  assert.equal(state2.plots[0].plant.growth, 1);
  assert.equal(state2.plots[0].state, 'ripe');
  assert.equal(state2.plots[0].plant.ripeAnnounced, true);
  assert.ok(state2.film.ledger.some((e) => e.type === 'crop_ripe'));
  assert.ok(ripened.events.some((e) => e.type === 'crop_ripe'));
  assert.equal(harvestPlot(state2, 'plot.station.1').ok, true);
  // Watering an unplanted square is still fine and does not invent growth.
  const state3 = readyBed();
  const fallow = waterPlot(state3, 'plot.station.1');
  assert.equal(fallow.ok, true);
  assert.equal(state3.plots[0].plant, null);
});

test('row watering skips squares already watered today and does not charge for them', () => {
  const state = readyBed();
  assert.equal(waterPlot(state, 'plot.station.1').ok, true);
  const before = state.player.water; // 3 left
  const result = applyWaterRow(state, ['plot.station.1', 'plot.station.2', 'plot.station.3', 'plot.station.1'], 'row-a');
  assert.deepEqual(result.wet, ['plot.station.2', 'plot.station.3']);
  assert.deepEqual(result.skipped, ['plot.station.1']);
  assert.equal(result.remaining, before - 2);
  assert.equal(state.player.water, before - 2);
  assert.equal(state.plots[0].lastWateredDay, state.calendar.day);
  assert.equal(state.plots[1].lastWateredDay, state.calendar.day);
  assert.equal(state.plots[2].lastWateredDay, state.calendar.day);
  assert.equal(state.plots[3].lastWateredDay, null);
  // Replaying the same command id is idempotent: same receipt, no new pours.
  const replay = applyWaterRow(state, ['plot.station.4'], 'row-a');
  assert.deepEqual(replay, result);
  assert.equal(state.player.water, before - 2);
  // A second row over only already-watered squares spends nothing at all.
  const dryRun = applyWaterRow(state, ['plot.station.1', 'plot.station.2'], 'row-b');
  assert.deepEqual(dryRun.wet, []);
  assert.deepEqual(dryRun.skipped, ['plot.station.1', 'plot.station.2']);
  assert.equal(state.player.water, before - 2);
});

test('row watering through dispatch charges once per fresh square and boosts growth', () => {
  const state = readyBed();
  plantSeed(state, 'plot.station.1', 'rain_radish');
  plantSeed(state, 'plot.station.2', 'rain_radish');
  const first = dispatch(state, { type: 'water_row', cells: ['plot.station.1', 'plot.station.2', 'plot.station.1'], commandId: 'row-dispatch-1' });
  assert.equal(first.ok, true);
  assert.deepEqual(first.wet, ['plot.station.1', 'plot.station.2']);
  assert.equal(state.player.water, 2);
  assert.ok(Math.abs(state.plots[0].plant.growth - WATER_GROWTH_BOOST) < 1e-9);
  assert.ok(state.plots[0].care.some((c) => c.type === 'row_water'));
  // The same squares in a fresh row are skipped and cost nothing.
  const second = dispatch(state, { type: 'water_row', cells: ['plot.station.1', 'plot.station.2', 'plot.station.3'], commandId: 'row-dispatch-2' });
  assert.deepEqual(second.wet, ['plot.station.3']);
  assert.deepEqual(second.skipped, ['plot.station.1', 'plot.station.2']);
  assert.equal(state.player.water, 1);
  // All-ineligible rows surface ok:false with no spend.
  const third = dispatch(state, { type: 'water_row', cells: ['plot.station.1', 'plot.station.2'], commandId: 'row-dispatch-3' });
  assert.equal(third.ok, false);
  assert.deepEqual(third.wet, []);
  assert.equal(state.player.water, 1);
});

test('coolDownWaterRow filters ineligible cells, applies once-per-day and keeps receipts', () => {
  const state = readyBed();
  plantSeed(state, 'plot.station.1', 'rain_radish');
  plantSeed(state, 'plot.station.2', 'rain_radish');
  assert.equal(waterPlot(state, 'plot.station.1').ok, true);
  const beforeWater = state.player.water;
  const beforeRows = state.farm.rowsWatered;
  const growsBefore = state.plots[1].plant.growth;
  const plan = coolDownWaterRow(state, ['plot.station.1', 'plot.station.2', 'plot.station.2', 'plot.station.99'], 'cool-1');
  assert.deepEqual(plan.wet, ['plot.station.2']);
  assert.equal(plan.remaining, beforeWater - 1);
  assert.equal(state.player.water, beforeWater - 1);
  assert.equal(state.farm.rowsWatered, beforeRows + 1);
  assert.equal(state.plots[1].lastWateredDay, state.calendar.day);
  assert.ok(Math.abs(state.plots[1].plant.growth - (growsBefore + WATER_GROWTH_BOOST)) < 1e-9);
  assert.ok(state.plots[1].care.some((c) => c.type === 'row_water'));
  const replay = coolDownWaterRow(state, ['plot.station.3'], 'cool-1');
  assert.deepEqual(replay, plan);
  assert.equal(state.player.water, beforeWater - 1);
  const cancelled = coolDownWaterRow(state, ['plot.station.3'], 'cool-cancel', true);
  assert.deepEqual(cancelled, { remaining: beforeWater - 1, wet: [] });
});

test('refilling tops the can up to four: gutter once, tank spends one charge', () => {
  const state = readyBed();
  state.inventory.tank.charge = 2;
  assert.equal(refillCan(state, 'gutter').ok, false, 'already full at four');
  state.player.water = 1;
  const gutter = refillCan(state, 'gutter');
  assert.equal(gutter.ok, true, gutter.reason);
  assert.equal(state.player.water, WATER_CAN_MAX);
  assert.equal(refillCan(state, 'gutter').ok, false);
  state.player.water = 0;
  const tank = refillCan(state, 'tank');
  assert.equal(tank.ok, true, tank.reason);
  assert.equal(state.player.water, WATER_CAN_MAX);
  assert.equal(state.inventory.tank.charge, 1, 'one tank charge fills the can');
  state.player.water = 2;
  const viaDispatch = dispatch(state, { type: 'refill_can', source: 'tank' });
  assert.equal(viaDispatch.ok, true);
  assert.equal(state.player.water, WATER_CAN_MAX);
  assert.equal(state.inventory.tank.charge, 0);
  state.player.water = 0;
  const emptyTank = refillCan(state, 'tank');
  assert.equal(emptyTank.ok, false);
  assert.match(emptyTank.reason, /tank is empty/i);
  // Gutter refill is gated on clearing the leaf.
  const choked = fresh();
  choked.player.water = 0;
  assert.equal(refillCan(choked, 'gutter').ok, false);
});

test('refill_can interact at the gutter is offered only below four and fills to four', () => {
  const state = readyBed();
  state.player.water = 1;
  const opts = availableInteractions(state, 'station', 'gutter');
  assert.ok(opts.some((o) => o.id === 'can_refill_gutter' && o.enabled));
  const res = dispatch(state, { type: 'interact', anchor: 'gutter', choice: 'can_refill_gutter' });
  assert.equal(res.ok, true, res.reason);
  assert.equal(state.player.water, WATER_CAN_MAX);
  const after = availableInteractions(state, 'station', 'gutter');
  assert.equal(after.some((o) => o.id === 'can_refill_gutter'), false, 'no refill prompt at a full can');
});

test('the six-handed plant takes one can pour a day and respects the can', () => {
  const state = readyBed();
  applyRainToPlant(state, 'cup');
  state.player.water = WATER_CAN_MAX;
  const first = dispatch(state, { type: 'interact', anchor: 'plant', choice: 'plant_care' });
  assert.equal(first.ok, true, first.reason);
  assert.equal(state.player.water, WATER_CAN_MAX - 1);
  assert.equal(state.plant.lastWateredDay, state.calendar.day);
  assert.equal(state.plant.waterings, 2);
  const second = dispatch(state, { type: 'interact', anchor: 'plant', choice: 'plant_care' });
  assert.equal(second.ok, false);
  assert.match(second.reason, /watered today/i);
  assert.equal(state.player.water, WATER_CAN_MAX - 1);
  assert.equal(state.plant.waterings, 2);
  // An empty can is refused even on a fresh day.
  state.calendar.day += 1;
  state.player.water = 0;
  const empty = dispatch(state, { type: 'interact', anchor: 'plant', choice: 'plant_care' });
  assert.equal(empty.ok, false);
  assert.match(empty.reason, /can is empty/i);
  // Next day with water in the can works again.
  state.player.water = 1;
  const nextDay = dispatch(state, { type: 'interact', anchor: 'plant', choice: 'plant_care' });
  assert.equal(nextDay.ok, true, nextDay.reason);
  assert.equal(state.player.water, 0);
  assert.equal(state.plant.lastWateredDay, state.calendar.day);
});

test('the opening water beat still completes with the four-pour can', () => {
  const state = fresh();
  state.onboarding.moved = 3.2;
  assert.equal(dispatch(state, { type: 'interact', anchor: 'cup', choice: 'cup_pick' }).ok, true);
  assert.equal(dispatch(state, { type: 'interact', anchor: 'plant', choice: 'plant_pour_cup' }).ok, true);
  tickWorld(state, 240);
  assert.equal(dispatch(state, { type: 'interact', anchor: 'flag', choice: 'salute_observe' }).ok, true);
  assert.equal(dispatch(state, { type: 'sleep' }).ok, true);
  state.opening.sawMap = true;
  advanceOpening(state);
  assert.equal(openingStage(state).id, 'plant');
  assert.equal(dispatch(state, { type: 'plant_seed', plotId: 'plot.station.1', cropId: 'pocket_bean' }).ok, true);
  advanceOpening(state);
  assert.equal(openingStage(state).id, 'water');
  // The opening prompt invites a pour on the planted square with the full can.
  state.player.x = state.plots[0].x; state.player.z = state.plots[0].z;
  const stage = openingStage(state);
  assert.equal(stage.id, 'water');
  const res = dispatch(state, { type: 'water_plot', plotId: 'plot.station.1' });
  assert.equal(res.ok, true, res.reason);
  assert.equal(state.farm.rowsWatered, 1);
  const adv = advanceOpening(state);
  assert.ok(adv.finished.includes('water'));
  assert.equal(openingStage(state)?.id, 'gutter');
  assert.ok(state.opening.stage > OPENING_INDEX.water);
  // Watering again right away is blocked, so the beat cannot be farmed.
  const again = dispatch(state, { type: 'water_plot', plotId: 'plot.station.1' });
  assert.equal(again.ok, false);
});

test('old saves without watering fields normalise safely', () => {
  const legacy = JSON.parse(JSON.stringify(readyBed()));
  delete legacy.oneShots;
  delete legacy.player.water;
  for (const plot of legacy.plots) { delete plot.lastWateredDay; delete plot.lastWateredMinute; }
  delete legacy.plant.lastWateredDay;
  legacy.player.water = 2;
  ensureWaterState(legacy);
  assert.equal(legacy.player.water, 2, 'old two-pour can keeps its current charge');
  for (const plot of legacy.plots) assert.equal(plot.lastWateredDay, null);
  assert.equal(legacy.plant.lastWateredDay, null);
  const res = waterPlot(legacy, 'plot.station.1');
  assert.equal(res.ok, true, res.reason);
  assert.equal(legacy.player.water, 1);
  assert.equal(legacy.plots[0].lastWateredDay, legacy.calendar.day);
  const refill = refillCan(legacy, 'gutter');
  assert.equal(refill.ok, true);
  assert.equal(legacy.player.water, WATER_CAN_MAX);
  // Water above the new cap is clamped.
  legacy.player.water = 9;
  ensureWaterState(legacy);
  assert.equal(legacy.player.water, WATER_CAN_MAX);
});

test('plot context offers Water only while the square is dry and the can has water', () => {
  // Context selection lives in main.js; here we check the simulation-side
  // contract it reads: preview flags and the one-per-day rule.
  const state = readyBed();
  plantSeed(state, 'plot.station.1', 'pocket_bean');
  let preview = plotPreview(state, 'plot.station.1');
  assert.equal(preview.wateredToday, false);
  assert.equal(preview.canWater, true);
  assert.equal(primaryInteraction(state, 'station', 'beds').id, 'beds_inspect');
  assert.equal(waterPlot(state, 'plot.station.1').ok, true);
  preview = plotPreview(state, 'plot.station.1');
  assert.equal(preview.wateredToday, true);
  assert.equal(preview.canWater, false);
  assert.equal(waterPlot(state, 'plot.station.1').ok, false);
  state.plots[1].lastWateredDay = null;
  state.player.water = 0;
  assert.equal(plotPreview(state, 'plot.station.2').canWater, false, 'empty can disables canWater');
});
