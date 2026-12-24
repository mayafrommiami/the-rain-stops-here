import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../site/src/sim/state.js';
import { dispatch, submitPanel, availableInteractions, primaryInteraction } from '../site/src/sim/commands.js';
import { hasEvent, countEvents } from '../site/src/sim/achievements.js';
import { canCook, applyRainToPlant } from '../site/src/sim/agronomy.js';

const fresh = () => createInitialState({ seed: 612, slotId: 'test-oneshots' });

function interact(state, anchor, choice) {
  return dispatch(state, { type: 'interact', anchor, choice });
}

function ids(state, region, anchor) {
  return availableInteractions(state, region, anchor).map((o) => o.id);
}

function option(state, region, anchor, id) {
  return availableInteractions(state, region, anchor).find((o) => o.id === id);
}

function goto(state, region) {
  if (!state.world.unlocked.includes(region)) state.world.unlocked.push(region);
  return dispatch(state, { type: 'travel', region });
}

// ---------- Station ----------

test('gather roof scrap is a single discovery that leaves the grate picked clean', () => {
  const state = fresh();
  state.player.water = 0; // keep the refill prompt out of the way; not required
  assert.equal(interact(state, 'gutter', 'gutter_clear').ok, true);
  assert.ok(ids(state, 'station', 'gutter').includes('gutter_gather'));
  const scrapBefore = state.inventory.items.scrap || 0;
  const first = interact(state, 'gutter', 'gutter_gather');
  assert.equal(first.ok, true, first.reason);
  assert.equal(state.inventory.items.scrap, scrapBefore + 1);
  assert.equal(state.inventory.items.clay, 1);
  assert.equal(state.inventory.items.glazed_shard, 1, 'the grate also yields a glazed tile shard');
  assert.equal(hasEvent(state, 'gutter_scrap'), true);
  // Hidden from the prompt list, and a stale direct call grants nothing.
  assert.equal(ids(state, 'station', 'gutter').includes('gutter_gather'), false);
  const stale = interact(state, 'gutter', 'gutter_gather');
  assert.equal(stale.ok, false);
  assert.match(stale.reason, /picked clean/i);
  assert.equal(state.inventory.items.scrap, scrapBefore + 1);
  assert.equal(state.inventory.items.clay, 1);
  assert.equal(state.inventory.items.glazed_shard, 1);
  assert.equal(countEvents(state, 'gutter_scrap'), 1);
});

test('knocking on the pressure hatch answers once, then becomes a quiet listen', () => {
  const state = fresh();
  assert.ok(ids(state, 'station', 'drawer').includes('hatch_knock'));
  const first = interact(state, 'drawer', 'hatch_knock');
  assert.equal(first.ok, true);
  assert.equal(state.station.hatchKnocked, true);
  assert.equal(ids(state, 'station', 'drawer').includes('hatch_knock'), false);
  assert.ok(ids(state, 'station', 'drawer').includes('hatch_listen'));
  const second = interact(state, 'drawer', 'hatch_knock');
  assert.equal(second.ok, false);
  assert.match(second.reason, /already answered/i);
  assert.equal(countEvents(state, 'hatch_knock'), 1);
  assert.equal(interact(state, 'drawer', 'hatch_listen').ok, true);
});

test('the far bank is looked at once, without "again" wording', () => {
  const state = fresh();
  assert.equal(interact(state, 'kitchenLamp', 'lamp_compare').ok, true);
  assert.equal(state.station.blinkCompared, true);
  const opt = option(state, 'station', 'kitchenLamp', 'lamp_inspect');
  assert.ok(opt, 'lamp_inspect offered after comparing');
  assert.match(opt.label, /^Look at the far bank$/);
  assert.doesNotMatch(opt.label, /again/i);
  const first = interact(state, 'kitchenLamp', 'lamp_inspect');
  assert.equal(first.ok, true, first.reason);
  assert.equal(ids(state, 'station', 'kitchenLamp').includes('lamp_inspect'), false);
  // The anchor does not go dead: a quiet lantern inspect replaces the one-shot.
  assert.deepEqual(ids(state, 'station', 'kitchenLamp'), ['lamp_inspect_quiet']);
  assert.equal(interact(state, 'kitchenLamp', 'lamp_inspect_quiet').ok, true);
  const stale = interact(state, 'kitchenLamp', 'lamp_inspect');
  assert.equal(stale.ok, false);
  assert.match(stale.reason, /already looked/i);
});

test('the first kettle bowl is a one-time label; warm broth stays repeatable', () => {
  const state = fresh();
  state.station.nutSeated = true;
  state.station.kettleHeated = true;
  let opt = option(state, 'station', 'kettle', 'kettle_meal');
  assert.equal(opt.label, 'Share the first bowl');
  assert.equal(submitPanel(state, 'kettle_meal', {}).ok, true);
  assert.equal(hasEvent(state, 'first_kettle_bowl'), true);
  opt = option(state, 'station', 'kettle', 'kettle_meal');
  assert.equal(opt.label, 'Share a bowl of warm broth');
  assert.doesNotMatch(opt.label, /first/i);
  // The roof supper before the kettle does not steal the first-bowl greeting.
  const other = fresh();
  other.station.nutSeated = true;
  other.station.kettleHeated = true;
  other.station.mealCount = 2;
  assert.equal(option(other, 'station', 'kettle', 'kettle_meal').label, 'Share the first bowl');
});

// ---------- Drowned Ward ----------

test('watching Fen count and trading with the crab are single-use and the trade needs a real shard', () => {
  const state = fresh();
  goto(state, 'ward');
  state.story.II.cursor = 3;
  const opt = option(state, 'ward', 'stones', 'stones_count');
  assert.ok(opt);
  assert.equal(opt.label, 'Watch Fen count');
  assert.doesNotMatch(opt.label, /again/i);
  assert.equal(interact(state, 'stones', 'stones_count').ok, true);
  assert.equal(interact(state, 'stones', 'stones_count').ok, false);
  assert.equal(countEvents(state, 'stone_count_watched'), 1);
  assert.equal(ids(state, 'ward', 'stones').includes('stones_count'), false);

  // No shard, no trade: the old handler conjured a free shard and two washers.
  const washers = state.inventory.washers;
  const crab = option(state, 'ward', 'stones', 'crab_exchange');
  assert.ok(crab);
  assert.equal(crab.enabled, false);
  assert.match(crab.reason, /glazed tile shard/i);
  const refused = interact(state, 'stones', 'crab_exchange');
  assert.equal(refused.ok, false);
  assert.equal(state.inventory.washers, washers);
  assert.equal(state.inventory.items.glazed_shard, undefined, 'no free shard is created');
  assert.equal(hasEvent(state, 'crab_exchange'), false);

  // Carry a real shard: the trade works once and consumes it.
  state.inventory.items.glazed_shard = 1;
  assert.equal(option(state, 'ward', 'stones', 'crab_exchange').enabled, true);
  const traded = interact(state, 'stones', 'crab_exchange');
  assert.equal(traded.ok, true, traded.reason);
  assert.equal(state.inventory.washers, washers + 2);
  assert.equal(state.inventory.items.glazed_shard, 0);
  assert.equal(hasEvent(state, 'crab_exchange'), true);
  assert.equal(ids(state, 'ward', 'stones').includes('crab_exchange'), false);
  const again = interact(state, 'stones', 'crab_exchange');
  assert.equal(again.ok, false);
  assert.equal(state.inventory.washers, washers + 2);
  assert.equal(countEvents(state, 'crab_exchange'), 1);
  assert.ok(ids(state, 'ward', 'stones').includes('stones_inspect'));
  assert.equal(interact(state, 'stones', 'stones_inspect').ok, true);
});

test('the roof-scrap shard feeds the crab trade end to end', () => {
  const state = fresh();
  interact(state, 'gutter', 'gutter_clear');
  assert.equal(interact(state, 'gutter', 'gutter_gather').ok, true);
  assert.equal(state.inventory.items.glazed_shard, 1);
  goto(state, 'ward');
  state.story.II.cursor = 3;
  const washers = state.inventory.washers;
  assert.equal(interact(state, 'stones', 'crab_exchange').ok, true);
  assert.equal(state.inventory.washers, washers + 2);
  assert.equal(state.inventory.items.glazed_shard || 0, 0);
});

test('the stones before Fen counts offer only a quiet look', () => {
  const state = fresh();
  goto(state, 'ward');
  assert.equal(state.story.II.cursor, 0);
  const list = ids(state, 'ward', 'stones');
  assert.deepEqual(list, ['stones_wait']);
  assert.equal(interact(state, 'stones', 'stones_wait').ok, true);
});

test('ward sand and clay gather once per day, and the awl knock is one-time', () => {
  const state = fresh();
  goto(state, 'ward');
  assert.ok(option(state, 'ward', 'tray', 'ward_gather').enabled);
  const first = interact(state, 'tray', 'ward_gather');
  assert.equal(first.ok, true, first.reason);
  assert.equal(state.inventory.items.sand, 2);
  assert.equal(state.inventory.items.clay, 2);
  const sameDay = interact(state, 'tray', 'ward_gather');
  assert.equal(sameDay.ok, false);
  assert.match(sameDay.reason, /tomorrow/i);
  assert.equal(state.inventory.items.sand, 2);
  assert.equal(state.inventory.items.clay, 2);
  const prompt = option(state, 'ward', 'tray', 'ward_gather');
  assert.equal(prompt.enabled, false);
  assert.match(prompt.detail, /tomorrow/i);
  // Next day the drift brings two more.
  state.calendar.day += 1;
  assert.equal(option(state, 'ward', 'tray', 'ward_gather').enabled, true);
  assert.equal(interact(state, 'tray', 'ward_gather').ok, true);
  assert.equal(state.inventory.items.sand, 4);
  assert.equal(state.inventory.items.clay, 4);
  // The first gather of a new day is the only one, again.
  assert.equal(interact(state, 'tray', 'ward_gather').ok, false);

  const knock = interact(state, 'tray', 'ward_awl');
  assert.equal(knock.ok, true, knock.reason);
  assert.equal(hasEvent(state, 'weighted_knock'), true);
  const knockAgain = interact(state, 'tray', 'ward_awl');
  assert.equal(knockAgain.ok, false);
  assert.equal(countEvents(state, 'weighted_knock'), 1);
  assert.equal(ids(state, 'ward', 'tray').includes('ward_awl'), false);
  assert.ok(ids(state, 'ward', 'tray').includes('tray_inspect'));
  assert.equal(interact(state, 'tray', 'tray_inspect').ok, true);
});

// ---------- Saffron Canopy ----------

test('the living bridge is watched once and ridden once; talking with Rill stays repeatable', () => {
  const state = fresh();
  goto(state, 'canopy');
  state.story.III.cursor = 1;
  assert.equal(interact(state, 'bridle', 'bridle_watch').ok, true);
  assert.equal(hasEvent(state, 'bridle_watched'), true);
  assert.equal(ids(state, 'canopy', 'bridle').includes('bridle_watch'), false);
  assert.equal(interact(state, 'bridle', 'bridle_watch').ok, false);
  assert.equal(countEvents(state, 'bridle_watched'), 1);
  // Ride once, then a stale call and the prompt both stop.
  assert.equal(interact(state, 'bridle', 'bridle_ride').ok, true);
  assert.equal(hasEvent(state, 'sailback_ride'), true);
  assert.equal(interact(state, 'bridle', 'bridle_ride').ok, false);
  assert.equal(countEvents(state, 'sailback_ride'), 1);
  assert.deepEqual(ids(state, 'canopy', 'bridle'), ['bridle_inspect']);
  assert.equal(interact(state, 'bridle', 'bridle_inspect').ok, true);

  // Rill: forecast once a day, moth once per playthrough, chat any time.
  assert.equal(interact(state, 'rill', 'rill_weather').ok, true);
  assert.equal(hasEvent(state, 'rill_forecast'), true);
  assert.equal(interact(state, 'rill', 'rill_weather').ok, false);
  assert.equal(countEvents(state, 'rill_forecast'), 1);
  state.calendar.day += 1;
  assert.ok(ids(state, 'canopy', 'rill').includes('rill_weather'));
  assert.equal(interact(state, 'rill', 'rill_weather').ok, true);
  assert.equal(countEvents(state, 'rill_forecast'), 2);

  assert.equal(interact(state, 'rill', 'moth_shelter').ok, true);
  assert.equal(hasEvent(state, 'moth_shelter'), true);
  assert.equal(interact(state, 'rill', 'moth_shelter').ok, false);
  assert.equal(countEvents(state, 'moth_shelter'), 1);
  assert.deepEqual(ids(state, 'canopy', 'rill'), ['rill_chat']);
  assert.equal(interact(state, 'rill', 'rill_chat').ok, true);
  assert.equal(interact(state, 'rill', 'rill_chat').ok, true, 'chat has no reward and repeats cleanly');
  assert.equal(countEvents(state, 'rill_forecast'), 2);
  assert.equal(countEvents(state, 'moth_shelter'), 1);
});

// ---------- Lungworks ----------

test('the charcoal rubbing, the penny sky and the vent vanes do not repeat', () => {
  const state = fresh();
  goto(state, 'lungworks');
  state.lungworks.oreFractured = true;
  assert.ok(ids(state, 'lungworks', 'rubbing').includes('take_rubbing'));
  assert.equal(interact(state, 'rubbing', 'take_rubbing').ok, true);
  assert.equal(state.lungworks.rubbingTaken, true);
  assert.ok(state.clues.drawings.includes('rubbing'));
  assert.equal(ids(state, 'lungworks', 'rubbing').includes('take_rubbing'), false);
  assert.equal(interact(state, 'rubbing', 'take_rubbing').ok, false);
  assert.equal(countEvents(state, 'rubbing_taken'), 1);
  assert.ok(ids(state, 'lungworks', 'rubbing').includes('rubbing_taken_inspect'));
  assert.equal(interact(state, 'rubbing', 'rubbing_taken_inspect').ok, true);

  // The sky is a single look, whether or not the split was a best strike.
  for (const best of [false, true]) {
    const s = fresh();
    goto(s, 'lungworks');
    s.lungworks.toolsBorrowed = true;
    s.lungworks.oreFractured = true;
    s.lungworks.bestStrike = best;
    assert.ok(ids(s, 'lungworks', 'mine').includes('coin_sky'), `offered with bestStrike=${best}`);
    assert.equal(interact(s, 'mine', 'coin_sky').ok, true);
    assert.equal(hasEvent(s, 'coin_sky'), true);
    assert.equal(ids(s, 'lungworks', 'mine').includes('coin_sky'), false);
    assert.equal(interact(s, 'mine', 'coin_sky').ok, false);
    assert.equal(countEvents(s, 'coin_sky'), 1);
  }

  // Vanes are a one-way utility: each once, gone once heat is restored.
  const v = fresh();
  goto(v, 'lungworks');
  v.lungworks.toolsBorrowed = true;
  // Both vent anchors list every unturned vane, never an already-turned one.
  assert.deepEqual(ids(v, 'lungworks', 'bypass'), ['vent_cycle_a', 'vent_cycle_b', 'vent_cycle_c']);
  assert.ok(ids(v, 'lungworks', 'mine').includes('vent_cycle_a'));
  assert.equal(interact(v, 'mine', 'vent_cycle_a').ok, true);
  assert.equal(interact(v, 'mine', 'vent_cycle_a').ok, false);
  const afterA = ids(v, 'lungworks', 'mine');
  assert.equal(afterA.includes('vent_cycle_a'), false, 'turned vane is no longer listed');
  assert.ok(afterA.includes('vent_cycle_b') && afterA.includes('vent_cycle_c'));
  assert.deepEqual(ids(v, 'lungworks', 'bypass'), ['vent_cycle_b', 'vent_cycle_c'], 'the bypass anchor can finish B and C');
  assert.equal(interact(v, 'bypass', 'vent_cycle_b').ok, true);
  assert.equal(interact(v, 'mine', 'vent_cycle_c').ok, true);
  assert.equal(v.home.utilities.heat, true);
  assert.equal(ids(v, 'lungworks', 'mine').some((id) => id.startsWith('vent_cycle_')), false);
  assert.equal(interact(v, 'mine', 'vent_cycle_c').ok, false);
  assert.equal(interact(v, 'bypass', 'vent_cycle_a').ok, false);
});

test('the survey drum and assembly table recover once, and a split seam cannot be struck again', () => {
  const state = fresh();
  goto(state, 'lungworks');
  state.lungworks.toolsBorrowed = true;
  state.lungworks.oreFractured = true;
  const struck = interact(state, 'mine', 'mine_strike');
  assert.equal(struck.ok, false);
  assert.equal(state.lungworks.oreStrikes, 0);

  state.lungworks.drumRecovered = true;
  assert.equal(interact(state, 'drum', 'drum_recover').ok, false);
  state.lungworks.tableRecovered = true;
  assert.equal(interact(state, 'table', 'table_recover').ok, false);
  assert.equal(countEvents(state, 'survey_drum_recovered'), 0);
  assert.equal(countEvents(state, 'assembly_table_ready'), 0);
});

// ---------- Salt Cathedral ----------

test('Salt discovery events fire once and the solved arch inspects cleanly', () => {
  const state = fresh();
  goto(state, 'salt');
  assert.equal(interact(state, 'mosaic', 'mosaic_solve').ok, true);
  assert.equal(interact(state, 'mosaic', 'mosaic_solve').ok, false);
  assert.equal(countEvents(state, 'mosaic_swimmer'), 1);
  assert.equal(interact(state, 'mosaic', 'mosaic_inspect').ok, true);

  assert.equal(interact(state, 'echo', 'echo_left').ok, false);
  assert.equal(interact(state, 'echo', 'echo_right').ok, true);
  assert.equal(interact(state, 'echo', 'echo_right').ok, false);
  assert.equal(countEvents(state, 'echo_arch'), 1);
  // The solved-arch prompt used to be caught by the echo_ left/middle/right
  // prefix and answered "Too early"; it now gives its own quiet line.
  const inspect = interact(state, 'echo', 'echo_inspect');
  assert.equal(inspect.ok, true, inspect.reason);
  assert.match(inspect.dialogue?.text || '', /shell|brine|echo/i);

  assert.equal(interact(state, 'negative', 'negative_develop').ok, true);
  assert.equal(interact(state, 'negative', 'negative_develop').ok, false);
  assert.equal(countEvents(state, 'negative_developed'), 1);
  assert.equal(interact(state, 'negative', 'negative_inspect').ok, true);

  assert.equal(interact(state, 'gallery', 'salt_chair').ok, true);
  assert.equal(interact(state, 'gallery', 'salt_chair').ok, false);
  assert.equal(countEvents(state, 'chair_eleven'), 1);
  assert.equal(interact(state, 'gallery', 'salt_chair_inspect').ok, true);
  assert.equal(interact(state, 'bench', 'salt_bench_inspect').ok, true);
});

// ---------- Red Orchard ----------

test('the Last Bell stand returns once on a later morning and then stays an inspect', () => {
  const state = fresh();
  goto(state, 'orchard');
  state.story.IV.cursor = 5;
  state.story.IV.scenes.IV5 = { id: 'IV5', day: 4 };
  state.orchard.disposition = 'press';
  state.calendar.day = 4;
  let opt = option(state, 'orchard', 'stand', 'stand_visit');
  assert.ok(opt);
  assert.equal(opt.label, 'Visit the stand');
  const sameDay = interact(state, 'orchard', 'stand_visit');
  assert.equal(sameDay.ok, true);
  assert.equal(hasEvent(state, 'return_to_stand'), false);

  state.calendar.day = 5;
  opt = option(state, 'orchard', 'stand', 'stand_visit');
  assert.equal(opt.label, 'Return to the stand');
  const later = interact(state, 'orchard', 'stand_visit');
  assert.equal(later.ok, true, later.reason);
  assert.equal(hasEvent(state, 'return_to_stand'), true);
  assert.equal(countEvents(state, 'return_to_stand'), 1);
  assert.equal(interact(state, 'orchard', 'stand_visit').ok, false);
  assert.equal(countEvents(state, 'return_to_stand'), 1);
  assert.deepEqual(ids(state, 'orchard', 'stand'), ['stand_inspect_after']);
  assert.equal(interact(state, 'orchard', 'stand_inspect_after').ok, true);
});

test('orchard story steps are guarded against stale repeats', () => {
  const state = fresh();
  goto(state, 'orchard');
  state.story.IV.cursor = 1;
  assert.equal(interact(state, 'casts', 'casts_fit').ok, false);
  state.story.IV.cursor = 2;
  const minutesBefore = state.calendar.minute;
  const dayBefore = state.calendar.day;
  const stale = submitPanel(state, 'tuner_open', { damper: 'ceramic-mid', filtered: true, shutterClosed: true, pitch: 0.53 });
  assert.equal(stale.ok, false);
  assert.equal(state.calendar.day, dayBefore);
  assert.equal(state.calendar.minute, minutesBefore, 'a stale spring tune cannot spend another day');
});

// ---------- Weather Engine ----------

test('inspectors train once, then become a static sight', () => {
  const state = fresh();
  goto(state, 'engine');
  state.story.V.cursor = 4;
  state.engine.farChairVisited = true;
  state.clues.farChairVisited = true;
  assert.equal(option(state, 'engine', 'chair', 'train_inspectors').enabled, false, 'needs a School');
  const refused = interact(state, 'chair', 'train_inspectors');
  assert.equal(refused.ok, false);
  assert.equal(state.engine.graduationFar, false);
  state.home.servicesActive = ['school'];
  assert.equal(option(state, 'engine', 'chair', 'train_inspectors').enabled, true);
  assert.equal(interact(state, 'chair', 'train_inspectors').ok, true);
  assert.equal(hasEvent(state, 'inspectors_trained'), true);
  assert.equal(interact(state, 'chair', 'train_inspectors').ok, false);
  assert.equal(countEvents(state, 'inspectors_trained'), 1);
  assert.ok(ids(state, 'engine', 'chair').includes('inspectors_inspect'));
  assert.equal(ids(state, 'engine', 'chair').includes('train_inspectors'), false);
  assert.equal(interact(state, 'chair', 'inspectors_inspect').ok, true);
});

test('practising through the lens is once, while aperture modes stay switchable', () => {
  const state = fresh();
  assert.equal(state.engine.oruPractice, false, 'fresh state starts with the real oruPractice field');
  assert.equal('okuPractice' in state.engine, false, 'the old typo field is gone');
  goto(state, 'engine');
  state.clues.oruLearned = true;
  state.engine.lensSet = true;
  // Without any test-side priming, the lens anchor offers practice_lens once ready.
  const opt = option(state, 'engine', 'lens', 'practice_lens');
  assert.ok(opt, 'practice_lens is listed through the UI');
  assert.equal(opt.enabled, true);
  assert.equal(interact(state, 'lens', 'practice_lens').ok, true);
  assert.equal(option(state, 'engine', 'lens', 'practice_lens'), undefined, 'hidden after practising');
  assert.equal(hasEvent(state, 'oru_practice'), true);
  assert.equal(interact(state, 'lens', 'practice_lens').ok, false);
  assert.equal(countEvents(state, 'oru_practice'), 1);
  assert.equal(interact(state, 'lens', 'mode_irrigation').ok, true);
  assert.equal(state.engine.irrigationSet, true);
  assert.equal(interact(state, 'lens', 'mode_lens').ok, true);
  assert.equal(state.engine.lensSet, true);
  assert.equal(interact(state, 'lens', 'mode_manual').ok, true);
  assert.equal(state.engine.manualShutters, true);
});

// ---------- Optional frontier ----------

test('Outer Sound: observing is one-time and rewards cannot be farmed after the choice', () => {
  const state = fresh();
  state.story.V.cursor = 4;
  goto(state, 'sound');
  const list = ids(state, 'sound', 'mooring');
  assert.deepEqual(list, ['sound_moor', 'sound_observe', 'sound_protect', 'sound_shelter']);
  assert.equal(interact(state, 'sound', 'sound_moor').ok, true);
  assert.equal(interact(state, 'sound', 'sound_moor').ok, false);
  assert.equal(interact(state, 'sound', 'sound_observe').ok, true);
  assert.equal(interact(state, 'sound', 'sound_observe').ok, false);
  assert.equal(countEvents(state, 'sound_observed'), 2);
  // Choice: protect the kelp. Reward lands once.
  assert.equal(interact(state, 'sound', 'sound_protect').ok, true);
  assert.equal(state.frontier.soundOutcome, 'protect_kelp');
  assert.equal(state.inventory.ingredients.kelp, 1);
  // Every event action is now hidden, including on the lead anchor.
  assert.deepEqual(ids(state, 'sound', 'mooring'), ['sound_inspect']);
  assert.deepEqual(ids(state, 'sound', 'lead'), ['sound_inspect']);
  for (const choice of ['sound_protect', 'sound_shelter', 'sound_moor', 'sound_observe', 'sound_drift']) {
    const res = interact(state, 'sound', choice);
    assert.equal(res.ok, false, `${choice} is refused after the outcome`);
  }
  assert.equal(state.inventory.ingredients.kelp, 1);
  assert.equal(state.inventory.ingredients.glass_fin, undefined);
  assert.equal(state.inventory.ingredients.minnow, undefined);
  // The kelp reward is the one ferry cakes actually read.
  state.inventory.ingredients.tin_potato = 1;
  assert.equal(canCook(state, 'ferry_cakes').ok, true);
  assert.equal(countEvents(state, 'sound_kelp_protected'), 1);
  assert.equal(countEvents(state, 'sound_juvenile_shelter'), 0);
  assert.equal(countEvents(state, 'sound_drift'), 0);
  assert.equal(interact(state, 'sound', 'sound_inspect').ok, true);
});

test('Outer Sound: waiting for the tide is a single drift outcome and cannot be repeated', () => {
  const state = fresh();
  state.story.V.cursor = 4;
  goto(state, 'sound');
  assert.deepEqual(ids(state, 'sound', 'lead'), ['sound_drift']);
  assert.equal(interact(state, 'sound', 'sound_drift').ok, true);
  assert.equal(state.frontier.soundOutcome, 'drift');
  assert.equal(interact(state, 'sound', 'sound_drift').ok, false);
  assert.equal(countEvents(state, 'sound_drift'), 1);
  assert.deepEqual(ids(state, 'sound', 'lead'), ['sound_inspect']);
});

test('Lantern Pack and Ember Coast choices are single-use and swap to a quiet view', () => {
  for (const [region, anchor, choices, inspectId, flag, outcomeKey] of [
    ['northIce', 'mast', ['north_mark', 'north_guide', 'north_bypass'], 'north_inspect', 'northOutcome', 'north_lead_safe'],
    ['southCoast', 'rookery', ['south_breakwind', 'south_tunnel', 'south_watch'], 'south_inspect', 'southOutcome', 'south_return'],
  ]) {
    const state = fresh();
    state.story.V.cursor = 4;
    goto(state, region);
    assert.deepEqual(ids(state, region, anchor), choices);
    const chosen = choices[1];
    const first = interact(state, region, chosen);
    assert.equal(first.ok, true, first.reason);
    assert.equal(state.frontier[flag], chosen);
    assert.equal(countEvents(state, outcomeKey), 1);
    assert.deepEqual(ids(state, region, anchor), [inspectId]);
    for (const c of choices) {
      const stale = interact(state, region, c);
      assert.equal(stale.ok, false, `${region} ${c} refused after outcome`);
    }
    assert.equal(countEvents(state, outcomeKey), 1);
    assert.equal(interact(state, region, inspectId).ok, true);
  }
});

test('Outer Sound shelter choice returns a glass minnow that ferry cakes can use', () => {
  const state = fresh();
  goto(state, 'sound');
  assert.equal(interact(state, 'mooring', 'sound_shelter').ok, true);
  assert.equal(state.frontier.soundOutcome, 'shelter_juveniles');
  assert.equal(state.inventory.ingredients.minnow, 1);
  assert.equal(state.inventory.ingredients.glass_fin, undefined);
  state.inventory.ingredients.tin_potato = 1;
  assert.equal(canCook(state, 'ferry_cakes').ok, true, 'the reward is the ingredient ferry cakes reads');
});

test('north and south outcome lines match the method chosen', () => {
  const n = fresh();
  goto(n, 'northIce');
  const north = interact(n, 'mast', 'north_guide');
  assert.equal(north.ok, true);
  assert.match(north.dialogue.text, /knocks/i);
  const s = fresh();
  goto(s, 'southCoast');
  const south = interact(s, 'rookery', 'south_tunnel');
  assert.equal(south.ok, true);
  assert.match(south.dialogue.text, /tunnel/i);
});

test('plant visits are a pure look and only plant_care spends a pour', () => {
  const state = fresh();
  applyRainToPlant(state, 'cup');
  state.player.water = 2;
  const before = state.plant.waterings;
  const visit = interact(state, 'plant', 'plant_visit');
  const look = interact(state, 'plant', 'plant_inspect');
  assert.equal(visit.ok, true);
  assert.equal(look.ok, true);
  assert.equal(state.plant.waterings, before, 'sitting with the plant does not count as a watering');
  assert.equal(state.player.water, 2, 'sitting with the plant does not spend the can');
  assert.equal(interact(state, 'plant', 'plant_care').ok, true);
  assert.equal(state.player.water, 1);
  assert.equal(state.plant.waterings, before + 1);
});

test('bridle ride can come before or after watching without stranding the anchor', () => {
  const state = fresh();
  goto(state, 'canopy');
  state.story.III.cursor = 1;
  assert.ok(ids(state, 'canopy', 'bridle').includes('bridle_ride'));
  assert.equal(interact(state, 'bridle', 'bridle_ride').ok, true);
  const afterRide = ids(state, 'canopy', 'bridle');
  assert.ok(afterRide.includes('bridle_watch'));
  assert.ok(afterRide.includes('bridle_inspect'));
  assert.equal(interact(state, 'bridle', 'bridle_watch').ok, true);
  assert.deepEqual(ids(state, 'canopy', 'bridle'), ['bridle_inspect']);
});

test('drawer inspect unlocks once the gate cast is solved', () => {
  const state = fresh();
  state.station.drawerOpened = true;
  assert.equal(ids(state, 'station', 'drawer').includes('drawer_inspect'), false);
  state.clues.gateCastSolved = true;
  assert.ok(ids(state, 'station', 'drawer').includes('drawer_inspect'));
  assert.equal(interact(state, 'drawer', 'drawer_inspect').ok, true);
});

test('return for the last evening travels home and reoffers the final gesture', () => {
  const state = fresh();
  goto(state, 'engine');
  state.engine.lastEveningBegun = true;
  state.engine.finalCommitted = false;
  const res = interact(state, 'summit', 'return_final_evening');
  assert.equal(res.ok, true, res.reason);
  assert.equal(res.travelTo, 'station');
  assert.equal(res.finalEvening, true);
  assert.equal(state.player.region, 'station');
  state.engine.finalCommitted = true;
  assert.equal(interact(state, 'summit', 'return_final_evening').ok, false);
});

test('copy branches follow the repaired flag, first casts and drawers, living bulb and inspection state', () => {
  const state = fresh();
  assert.equal(option(state, 'station', 'flag', 'flag_inspect').detail, 'Red swallowtail. Two punctures. One missing petal.');
  state.story.I.cursor = 1;
  assert.equal(interact(state, 'flag', 'flag_repair').ok, true);
  const repaired = option(state, 'station', 'flag', 'flag_inspect');
  assert.equal(repaired.label, 'Inspect the mended flag');
  assert.doesNotMatch(repaired.detail, /missing/);
  assert.doesNotMatch(interact(state, 'flag', 'flag_inspect').dialogue.text, /missing/);

  goto(state, 'orchard');
  assert.equal(option(state, 'orchard', 'casts', 'casts_fit').label, 'Fit a feeding cast');
  state.story.IV.cursor = 3;
  assert.equal(option(state, 'orchard', 'drawers', 'drawer_open_archive').label, 'Open an archive drawer');
  state.story.IV.cursor = 4;
  const tend = option(state, 'orchard', 'stand', 'bulb_tend');
  assert.doesNotMatch(tend.detail, /every morning/i);
  state.story.IV.cursor = 2;
  assert.equal(option(state, 'orchard', 'tuner', 'tuner_inspect').label, 'Inspect the archive spring');
  state.inventory.archive.last_bell_bulb = 'last_bell.bloom.01';
  state.inventory.archive.last_bell_state = 'bloom_open';
  assert.equal(option(state, 'orchard', 'tuner', 'tuner_inspect').label, 'Inspect the grown bloom');
  assert.match(interact(state, 'tuner', 'tuner_inspect').dialogue.text, /tongue/i);

  const c = fresh();
  const vane = option(c, 'station', 'calibration', 'calibration_inspect');
  assert.equal(vane.label, 'Inspect the station vane');
  assert.doesNotMatch(vane.detail, /filled/i);
  c.clues.calibration.tuned = true;
  assert.equal(option(c, 'station', 'calibration', 'calibration_inspect').label, 'Inspect the calibrated vane');
  assert.match(interact(c, 'calibration', 'calibration_inspect').dialogue.text, /filled/i);
});

test('station gutter dead-end, pane copy, crab copy and stale repeat guards', () => {
  // Pane dialogue now matches the chosen placement.
  const pane = fresh();
  const placed = interact(pane, 'greenhouse', 'pane_greenhouse');
  assert.equal(placed.ok, true);
  assert.match(placed.dialogue.text, /pane fits the greenhouse/i);
  assert.equal(interact(pane, 'greenhouse', 'pane_lift').ok, false, 'stale pane choice refused');
  assert.equal(interact(pane, 'greenhouse', 'pane_greenhouse').ok, false);

  // Station story actions refuse a stale repeat.
  const g = fresh();
  assert.equal(interact(g, 'gutter', 'gutter_clear').ok, true);
  assert.equal(interact(g, 'gutter', 'gutter_clear').ok, false);
  assert.equal(interact(g, 'drawer', 'drawer_open').ok, true);
  assert.equal(interact(g, 'drawer', 'drawer_open').ok, false);
  assert.equal(interact(g, 'kettle', 'kettle_pipe').ok, true);
  assert.equal(interact(g, 'kettle', 'kettle_pipe').ok, false);
  assert.equal(interact(g, 'kettle', 'kettle_heat').ok, true);
  assert.equal(interact(g, 'kettle', 'kettle_heat').ok, false);

  // The gutter is not a dead end when the can is full and the grate is bare.
  const full = fresh();
  interact(full, 'gutter', 'gutter_clear');
  interact(full, 'gutter', 'gutter_gather');
  full.player.water = 4;
  assert.deepEqual(ids(full, 'station', 'gutter'), ['gutter_inspect']);
  assert.equal(interact(full, 'gutter', 'gutter_inspect').ok, true);

  // Crab copy says two washers, matching the grant.
  const crab = fresh();
  goto(crab, 'ward');
  crab.story.II.cursor = 3;
  crab.inventory.items.glazed_shard = 1;
  assert.match(option(crab, 'ward', 'stones', 'crab_exchange').detail, /two borrowed washers/i);
  assert.match(interact(crab, 'stones', 'crab_exchange').dialogue.text, /two stolen washers/i);
});

test('public garden starter seeds are granted once, even after dismantle and rebuild', () => {
  const state = fresh();
  state.home.phase = 3;
  state.inventory.items.filter = 2;
  const before = { ...state.inventory.seeds };
  const built = dispatch(state, { type: 'build', planId: 'public_garden', x: 2, z: 2, rotation: 0 });
  assert.equal(built.ok, true, built.reason);
  assert.equal(state.inventory.seeds.pocket_bean, before.pocket_bean + 1);
  assert.equal(state.inventory.seeds.rain_radish, before.rain_radish + 1);
  assert.equal(state.inventory.seeds.mirror_cress, before.mirror_cress + 1);
  const afterFirst = { ...state.inventory.seeds };
  assert.equal(dispatch(state, { type: 'undo_build' }).ok, true);
  assert.equal(state.inventory.items.filter, 2, 'filter is refunded on dismantle');
  const rebuilt = dispatch(state, { type: 'build', planId: 'public_garden', x: 2, z: 2, rotation: 0 });
  assert.equal(rebuilt.ok, true, rebuilt.reason);
  assert.deepEqual(state.inventory.seeds, afterFirst, 'rebuilding does not mint more starter seeds');
});

// ---------- Legacy saves and labels ----------

test('every real frontier anchor offers its event choices and quiet fallback', () => {
  const probes = [
    ['sound', ['mooring', 'feeding', 'lead', 'panel'], 'lead', 'sound_drift', 'sound_inspect'],
    ['northIce', ['mast', 'lead', 'panel', 'mooring'], 'mooring', 'north_mark', 'north_inspect'],
    ['southCoast', ['rookery', 'panel', 'tunnel', 'mooring'], 'mooring', 'south_breakwind', 'south_inspect'],
  ];
  for (const [region, anchors, finishAnchor, finishChoice, fallback] of probes) {
    const state = fresh();
    goto(state, region);
    for (const anchor of anchors) {
      assert.ok(ids(state, region, anchor).length > 0, `${region}:${anchor} has interactable options`);
    }
    assert.equal(interact(state, finishAnchor, finishChoice).ok, true, `${region} ${finishChoice}`);
    for (const anchor of anchors) {
      assert.deepEqual(ids(state, region, anchor), [fallback], `${region}:${anchor} swaps to the quiet view`);
    }
  }
});

test('old saves without a oneShots slice use the one-shot actions normally', () => {
  const state = fresh();
  delete state.oneShots;
  assert.equal(interact(state, 'gutter', 'gutter_clear').ok, true);
  assert.equal(interact(state, 'gutter', 'gutter_gather').ok, true, 'works with no oneShots field');
  assert.equal(typeof state.oneShots, 'object');
  assert.equal(interact(state, 'gutter', 'gutter_gather').ok, false, 'and still only once');
});

test('no single-use prompt label tells the player to do it "again"', () => {
  const state = fresh();
  state.story.II.cursor = 3;
  state.station.blinkCompared = true;
  state.station.kettleHeated = true;
  state.story.IV.cursor = 5;
  state.story.IV.scenes.IV5 = { day: 1 };
  state.orchard.disposition = 'press';
  state.calendar.day = 2;
  state.story.V.cursor = 4;
  state.engine.farChairVisited = true;
  state.clues.farChairVisited = true;
  state.lungworks.oreFractured = true;
  const probes = [['station', 'kitchenLamp'], ['ward', 'stones'], ['orchard', 'stand'], ['engine', 'chair'], ['lungworks', 'mine']];
  for (const [region, anchor] of probes) {
    for (const label of ids(state, region, anchor).length ? availableInteractions(state, region, anchor).map((o) => o.label) : []) {
      assert.doesNotMatch(label, /\bagain\b/i, `${region}:${anchor} label "${label}"`);
    }
  }
  // The primary prompt for the stones is a watch, not a re-watch.
  assert.equal(primaryInteraction(state, 'ward', 'stones').label, 'Watch Fen count');
  assert.match(primaryInteraction(state, 'orchard', 'stand').label, /^Return to the stand$/);
});
