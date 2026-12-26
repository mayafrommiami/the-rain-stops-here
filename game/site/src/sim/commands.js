import {
  CROPS, RECIPES, BUILDINGS, MATERIALS, SHOP_MATERIALS, STORY_THREADS, OPTIONAL_QUESTS, SMALL_STORIES, MODES,
  SIGNAL_MINUTE, WATER_CAN_MAX,
} from '../content/world.js';
import {
  calendarRate, addGameMinutes, advanceActiveSeconds, sleepToMorning, absoluteMinute,
  weatherAt, weatherForDay, formatClock,
} from './clock.js';
import {
  plantSeed, waterPlot, applyWaterRow, harvestPlot, refillCan, tickAgronomyMinute,
  cookRecipe, serveMeal, canCook, applyRainToPlant, addIngredient, addItemExport,
} from './agronomy.js';
import {
  completeScene, activeScene, scenePrerequisite, endingInvitationStatus, summitChecklist,
  evaluateClearance, deriveInspectionInput, inspection, firstActivePublicService,
} from './story.js';
import { evaluateAchievements } from './achievements.js';
import { advanceInvariant } from './invariant.js';
import {
  openingStage, openingFeature, ensureOpening, OPENING_INDEX, OPENING_TARGETS, FLAG_REACH,
} from './opening.js';

// The travel atlas is earned at the route board: before that beat openMap()
// refuses, so no gate, skiff or board may offer an "Open the travel map"
// prompt that would be pressed for nothing. At the board beat itself the map
// opens (and marks the step read), exactly as openMap() allows.
function travelMapEarned(state) {
  return openingFeature(state, 'map') || ensureOpening(state).stage >= OPENING_INDEX.board;
}

export function emit(state, type, data = {}) {
  const event = {
    id: `evt-${state.film.ledger.length + 1}`,
    type,
    timestamp: new Date().toISOString(),
    day: state.calendar.day,
    minute: state.calendar.minute,
    region: state.player.region,
    mode: state.mode,
    seed: state.seed,
    ...data,
  };
  state.film.ledger.push(event);
  state.film.events.push({
    id: event.id, type, day: event.day, minute: event.minute, region: event.region,
    data,
    actors: data.actors || [],
    visualAppearanceVersion: 1,
  });
  return event;
}

// Small persistent ledger for flavor interactions that should happen once,
// or once per day. Old saves without the field simply start empty.
function onceDone(state, key) {
  return Boolean(state.oneShots && state.oneShots[key]);
}
function markOnce(state, key) {
  state.oneShots ||= {};
  state.oneShots[key] = true;
}
function dayDone(state, key) {
  return Boolean(state.oneShots) && state.oneShots[key] === state.calendar.day;
}
function markDay(state, key) {
  state.oneShots ||= {};
  state.oneShots[key] = state.calendar.day;
}

// ---------- the ruled catalogue: once per playthrough vs repeatable ----------
// Pure looks and small inspections: once the keeper has read one, the option
// retires for the rest of the save. Most of the game's interactive things sit
// here. Practical loops and toggles stay open; everything else is already
// one-shot by state (a repaired flag, a solved mosaic, a finished scene).
export const ONCE_CHOICES = Object.freeze(new Set([
  // station
  'flag_inspect', 'cup_inspect', 'plant_inspect', 'plant_visit', 'gutter_inspect',
  'hatch_listen', 'drawer_inspect', 'greenhouse_inspect', 'bench_inspect',
  'lamp_inspect_quiet', 'calibration_inspect', 'beds_inspect',
  // ward
  'bell_inspect', 'ledge_inspect', 'stones_inspect', 'stones_wait', 'lift_inspect', 'tray_inspect',
  // canopy
  'prints_inspect', 'bridle_inspect', 'fence_inspect', 'winch_inspect', 'refuge_inspect',
  'report_inspect',
  // lungworks
  'mine_inspect', 'rubbing_taken_inspect', 'rubbing_inspect', 'drum_inspect', 'heat_inspect',
  // salt
  'mosaic_inspect', 'echo_inspect', 'negative_inspect', 'salt_chair_inspect', 'salt_bench_inspect',
  // orchard
  'casts_inspect', 'tuner_inspect', 'field_bench_inspect', 'archive_drawer_inspect',
  'stand_inspect', 'stand_inspect_after',
  // engine
  'gallery_inspect', 'gallery_inspect_empty', 'inspectors_inspect', 'oru_watch_visit',
  // outer districts
  'sound_inspect', 'north_inspect', 'south_inspect',
]));

// The choices that stay repeatable on purpose: resource loops, daily gifts,
// the bowl, sleep, the basin model, aperture modes and the side screen, the
// archive drawers and the feeding casts, and the information boards.
export const REPEATABLE_CHOICES = Object.freeze(new Set([
  'open_map', 'shop_open', 'frontier_open', 'small_stories_open',
  'cup_refill', 'can_refill_gutter', 'plant_care',
  'kettle_meal', 'shelter_rest',
  'ward_gather', 'rill_weather', 'rill_chat', 'migration_wait',
  'model_open', 'mode_lens', 'mode_irrigation', 'mode_manual', 'raise_screen',
  'casts_fit', 'drawer_open_archive',
]));

// bench_inspect names three different station spots (the keeper room door,
// the bench nook and the teaching bench), so that one retires per anchor.
const ANCHOR_KEYED_ONCE = new Set(['bench_inspect']);
function onceChoiceKey(region, anchor, choice) {
  return ANCHOR_KEYED_ONCE.has(choice)
    ? `seen:${region}:${anchor}:${choice}`
    : `seen:${region}:${choice}`;
}

// Ilex is met early: the knock on the pressure hatch is their first scene,
// with the kettle pipe and the first morning carrying their own versions of
// the introduction if the hatch was never knocked. `lastSeenDay` is the field
// the field guide's Residents list already reads for "met", so the first
// scene writes it and the guide stops saying "Not met yet".
function ilexIntroduced(state) {
  const r = state.residents?.ilex;
  return Boolean(r && ((r.lastSeenDay || 0) > 0 || (r.trust || 0) > 0));
}

function markIlexIntroduced(state) {
  const r = state.residents?.ilex;
  if (r && !((r.lastSeenDay || 0) > 0)) r.lastSeenDay = state.calendar.day;
}

// Ilex's first words at the pressure hatch: who is behind the wall, what they
// keep, and the one thing to do next.
const ILEX_AT_THE_HATCH = 'Two knocks answer from inside the wall. A warm voice through the brass: Ilex. I keep the warm ledger, and you must be the new keeper. Clear the leaf from the roof gutter and the water will run.';

function addItem(state, id, n = 1) {
  state.inventory.items[id] = Math.max(0, (state.inventory.items[id] || 0) + n);
}

function hasItem(state, id, n = 1) {
  return (state.inventory.items[id] || 0) >= n;
}

function removeItem(state, id, n = 1) {
  if (!hasItem(state, id, n)) return false;
  state.inventory.items[id] -= n;
  return true;
}

function unlockRegion(state, id, reason = '') {
  if (state.world.unlocked.includes(id)) return [];
  state.world.unlocked.push(id);
  return [emit(state, 'region_unlocked', { region: id, reason })];
}

function complete(state, sceneId, disposition = null, data = {}) {
  const result = completeScene(state, sceneId, disposition, data);
  if (!result.ok) return result;
  const events = result.events.map((e) => emit(state, e.type, e));
  return { ...result, events };
}

function finishResult(state, ok, events = [], extra = {}) {
  autoProgress(state);
  const ach = evaluateAchievements(state);
  return { ok, events: [...events, ...ach.events], achievements: ach.newly, ...extra };
}

export function initialMarkerDescription(state, region, anchor) {
  return {
    region,
    anchor,
    day: state.calendar.day,
    time: formatClock(state.calendar.minute),
  };
}

// Human-readable interaction list used by the action strip, long press and
// accessible Inspect sheet. Each entry maps directly to dispatch(..., choice).
export function availableInteractions(state, region, anchor) {
  const a = anchor;
  const s = state.station;
  const inv = state.inventory;
  const list = [];
  const add = (id, label, detail = '', enabled = true, reason = '') =>
    list.push({ id, label, detail, enabled, reason: enabled ? '' : reason });
  if (region === 'station') {
    if (a === 'flag') {
      if (state.engine.lastEveningBegun && !state.engine.finalCommitted) {
        add('final_raise', 'Raise the flag', 'Let the signal leave the platform.');
        add('final_pass', 'Pass the flag', state.engine.graduationNear ? 'Give the pole to a trained near keeper.' : 'Needs a trained near keeper.', state.engine.graduationNear, 'Train a near keeper at the School of repairs.');
        add('final_rest', 'Sit and let the evening arrive', 'No signal tonight.');
      } else if (state.calendar.signalPending) {
        add('salute_raise', 'Raise the flag', 'Answer the 18:12 signal.');
        add('salute_observe', 'Watch the far bank', 'Let the pole stand and watch.');
        add('salute_decline', 'Leave the flag folded', 'You may let this evening pass.');
      } else {
        // The first evening is a small ceremony at the pole: while the guide
        // is counting down to 18:12, the flag itself offers the wait, so the
        // player can let the evening arrive instead of standing idle.
        if (openingStage(state)?.id === 'flag') add('flag_wait', 'Wait for 18:12', 'Let the evening come to the socket.');
        if (s.flagRepaired) add('flag_inspect', 'Inspect the mended flag', 'Red swallowtail. The petal is mended; the seam still shows.');
        else add('flag_inspect', 'Inspect the flag', 'Red swallowtail. Two punctures. One missing petal.');
        if (state.story.I.cursor >= 1 && !s.flagRepaired) add('flag_repair', 'Mend the loose petal', 'Stitch it with a loose red fiber.');
      }
    } else if (a === 'cup') {
      if (!s.cupTaken) add('cup_pick', 'Pick up the cracked cup', 'It holds roof water for the plant.');
      else if (state.player.carrying === 'cup') {
        add('cup_plant', 'Carry the cup to the plant', 'Walk to the six-handed plant.', false, 'Walk to the six-handed plant.');
        add('cup_refill', 'Refill the cup at the gutter', state.station.gutterCleared ? 'Roof water is running.' : 'Clear the gutter leaf first.', state.station.gutterCleared, 'Clear the gutter leaf.');
      } else add('cup_inspect', 'Inspect the cup', 'A hair and a bead of water in the crack.');
    } else if (a === 'plant') {
      if (!state.plant.firstCause) {
        if (state.player.carrying === 'cup') add('plant_pour_cup', 'Pour the cup on the plant', 'The first water decides how it opens.');
        if (s.gutterCleared) add('plant_gutter', 'Let the cleared gutter feed it', 'Water crosses the roof lip.');
        if (!s.gutterCleared && state.player.carrying !== 'cup') {
          add('plant_inspect', 'Inspect the folded plant', 'Six little hands hold an amber light.');
        }
      } else {
        add('plant_visit', 'Sit with the first plant', 'Its leaves stay open for good.');
        if (state.plant.lastWateredDay === state.calendar.day) {
          add('plant_care', 'Water the persistent plant', 'Watered today. It will drink again tomorrow.', false, 'This plant was watered today. It will drink again tomorrow.');
        } else if (state.player.water > 0) {
          add('plant_care', 'Water the persistent plant', 'It remembers who opened it first.');
        } else {
          add('plant_care', 'Water the persistent plant', 'The can is empty.', false, 'The watering can is empty. Refill it at the gutter or rain tank.');
        }
      }
    } else if (a === 'gutter') {
      if (!s.gutterLeafCleared) add('gutter_clear', 'Clear the leaf from the gutter', 'A brass nut is caught beneath it.');
      else {
        if (state.player.water < WATER_CAN_MAX) add('can_refill_gutter', 'Refill the watering can', 'Water runs from the cleared gutter. One fill tops up all four pours.');
        if (!onceDone(state, 'station:roof-scrap')) add('gutter_gather', 'Gather roof scrap', 'A twist of metal and a glazed tile shard in the grate.');
        if (state.player.water >= WATER_CAN_MAX && onceDone(state, 'station:roof-scrap')) {
          add('gutter_inspect', 'Inspect the clear gutter', 'Roof water runs clean. The grate is picked bare.');
        }
      }
    } else if (a === 'drawer') {
      if (!s.gearNutFound && !s.gutterLeafCleared && !s.hatchKnocked) add('hatch_knock', 'Knock on the pressure hatch', 'Something answers from inside the wall.');
      else if (!s.gearNutFound && !s.gutterLeafCleared && s.hatchKnocked) add('hatch_listen', 'Listen at the sealed hatch', 'Something shifts behind the wall, waiting for the leaf to clear.');
      if (s.gearNutFound && !s.drawerOpened) add('drawer_open', 'Open the catch tray', 'The brass nut fell into this tray.');
      if (state.story.I.cursor === 3 && state.station.benchDrawerOpen && !state.clues.gateCastSolved) {
        add('cast_examine', 'Match cast to gate drawing', 'A thumb latch outside. None inside.');
      }
      if (s.drawerOpened && state.clues.gateCastSolved) add('drawer_inspect', 'Inspect the dry drawer', 'Dry inside. Seeds, chalk, a glazed key.');
    } else if (a === 'kettle') {
      if (!s.nutSeated) add('kettle_pipe', 'Fit the nut and join the pipe', s.gearNutFound ? 'The brass nut fits the pipe joint.' : 'The gutter leaf hides a brass nut.', s.gearNutFound, 'Clear the gutter leaf first.');
      else if (!s.kettleHeated) add('kettle_heat', 'Heat the kettle', 'Steam reaches the mended pipe.');
      else {
        // The first bowl is a one-time welcome. Once it is shared, the kettle
        // stays a repeatable place to serve warm broth.
        const firstBowl = !state.film.ledger.some((e) => e.type === 'first_kettle_bowl');
        add('kettle_meal', firstBowl ? 'Share the first bowl' : 'Share a bowl of warm broth',
          firstBowl ? 'Ilex swaps the cracked bowl for a whole one.' : 'A warm bowl from the kettle.');
      }
    } else if (a === 'greenhouse') {
      if (s.paneChoice === 'none') {
        add('pane_greenhouse', 'Fit Ilex’s pane to greenhouse', 'The borrowed cloth becomes the lift dial.');
        add('pane_lift', 'Use the pane on the Ward lift', 'A cloth flap patches the greenhouse.');
        add('pane_cloth', 'Patch the greenhouse with cloth', 'The offered pane stays with you.');
      } else add('greenhouse_inspect', 'Inspect the patched glass', 'Warm leaves move behind the mended pane.');
    } else if (a === 'shelter' || a === 'bench') {
      // The first morning after waking: no "Rest until morning" prompt at the
      // door (a stray E would skip a whole day) and no naming panel yet.
      const morningBoard = openingStage(state)?.id === 'board';
      if (!state.home.named && s.firstEveningResolved && !morningBoard) add('shelter_name', 'Name the shelter', 'Give the dry roof a name.');
      if (state.story.II.cursor === 3 && state.home.phase >= 2) add('supper_begin', 'Host the roof supper', 'Three bowls and a storm front from the Ward.');
      if (!state.calendar.opening && !state.calendar.signalPending && !morningBoard) add('shelter_rest', 'Rest until morning', 'A dry bunk indoors. Wakes at 6:00.');
      else if (a === 'shelter') add('bench_inspect', 'Look into the keeper room', 'A bunk, a warm stove and a folded red blanket.');
      else add('bench_inspect', 'Inspect the bench nook', 'A small dry hollow under a very old repair.');
    } else if (a === 'benchTest') {
      if (state.story.I.cursor === 2) add('bench_open', 'Set up the two-contact test', state.clues.drawings.some((d) => d === 'negative' || d === 'rubbing') ? 'One pole, one distant socket, one delay.' : 'Bring a Salt negative or mine rubbing first.', state.clues.drawings.some((d) => d === 'negative' || d === 'rubbing'), 'Find the drawing in Salt or Lungworks.');
      else add('bench_inspect', 'Inspect the teaching bench', 'Two footprints, a taut cord, a pawl drawer.');
    } else if (a === 'kitchenLamp') {
      if (!s.blinkCompared) add('lamp_compare', 'Compare the kitchen lantern with the far bank', 'Close the pieced kitchen shutter and watch the far-bank light answer.');
      else if (!onceDone(state, 'station:far-bank')) add('lamp_inspect', 'Look at the far bank', 'One light returns without a reflection.');
      else add('lamp_inspect_quiet', 'Inspect the kitchen lantern', 'The shutter is closed. The far bank keeps its one light.');
    } else if (a === 'calibration') {
      if (state.story.V.cursor === 1 && !state.clues.apertureAligned) add('gauge_align', 'Align the 2 gauges for the aperture', 'Gauge 1: the straight cut, which ends at the closed gate drawing. Gauge 2: the curling approach, which points at this vane.');
      else if (state.clues.apertureAligned && !state.invariant.completed) add('invariant_enter', 'Enter the Invariant', 'The room with the unchanging minute.');
      else if (state.invariant.completed && !state.clues.calibration.tuned) add('vane_tune', 'Tune the exterior supports', 'Hold two cycles against the unchanging minute.');
      else if (state.clues.calibration.tuned) add('calibration_inspect', 'Inspect the calibrated vane', 'The mark is filled. Both mechanisms agree.');
      else add('calibration_inspect', 'Inspect the station vane', 'Two gauges wait for a straight cut and a curling approach.');
    } else if (a === 'mapBoard') {
      if (travelMapEarned(state)) add('open_map', 'Open the route board', 'Live leads, open routes and three next steps.');
      add('shop_open', 'Visit the seed counter', 'Seeds, repair parts and a patient seed bench.');
      if (state.story.V.cursor >= 4) {
        add('frontier_open', 'Open the frontier ledger', 'Map fifty-metre cells out to ring eight.');
        add('small_stories_open', 'Open the small detours board', 'Small seeded detours for the quiet days.');
      }
    } else if (a === 'ferry' || a === 'wardGate' || a === 'canopyGate') {
      // The map is earned at the route board during the opening: a gate that
      // offers "Open the travel map" before then would be a dead prompt.
      if (travelMapEarned(state)) add('open_map', 'Open the travel map', 'Choose an unlocked district.');
    } else if (a === 'beds') {
      add('beds_inspect', 'Inspect starter squares', 'Four numbered squares. Pick one, plant, water once a day.');
    } else if (a === 'ward') {
      if (travelMapEarned(state)) add('open_map', 'Open the travel map');
    }
  } else if (region === 'ward') {
    if (a === 'bell') {
      if (state.story.II.cursor === 0) {
        add('bell_shutter', 'Arcade call; open low shutter', 'The safe high route keeps Fen an exit.');
        add('bell_tray', 'Launch the rope tray', 'Three impacts pull bubbles through the pipe.');
        add('bell_arcade', 'Upper arcade: find cistern', 'Take the long way while Fen keeps moving.');
      } else add('bell_inspect', 'Touch the chipped glass tongue', 'The bell repeats the same interval with one missing chip.');
    } else if (a === 'ledge') {
      if (state.story.II.cursor === 1) {
        add('ledge_landing', 'Prepare a low-water landing', 'Fen can enter and leave from three sides.');
        add('ledge_window', 'Raise sill; add visiting ledge', 'A visiting arrangement is complete in itself.');
        add('ledge_outdoor', 'Offer an outside landing', 'Fen keeps a dry ledge within reach.');
        add('ledge_visitor', 'Leave Fen a travel route', 'A guest can choose a different bed later.');
      } else add('ledge_inspect', 'Inspect Fen’s room', 'A lamp, three exits and one object Fen moved in themselves.');
    } else if (a === 'stones') {
      if (state.story.II.cursor === 2) {
        add('stones_leave', 'Leave the black pebble for Fen', 'Fen keeps count without asking you to answer.');
        add('stones_return', 'Return the pebble later', 'Fen sees who picked their stone up.');
        add('stones_exchange', 'Offer a second black stone', 'One has a tiny window-like inclusion.');
        add('stones_acknowledge', 'Touch it, no exchange', 'You understand the count.');
      } else if (state.story.II.cursor >= 3) {
        if (!onceDone(state, 'ward:stones-count')) add('stones_count', 'Watch Fen count', 'One pebble down. One picked up on return.');
        if (!onceDone(state, 'ward:crab-trade')) {
          const hasShard = hasItem(state, 'glazed_shard');
          add('crab_exchange', 'Trade a shard to the crab', hasShard ? 'It returns two borrowed washers.' : 'It only trades for a glazed tile shard.', hasShard, 'A glazed tile shard may still lie in the station roof grate.');
        }
        if (onceDone(state, 'ward:stones-count') && onceDone(state, 'ward:crab-trade')) {
          add('stones_inspect', 'Inspect the black stones', 'Fen keeps the count without you.');
        }
      } else {
        add('stones_wait', 'Look at the counting stones', 'Black pebbles wait beside the water. Fen will come to count them.');
      }
    } else if (a === 'liftDial') {
      if (state.story.I.cursor === 1) {
        add('lift_align', 'Align the three marks', s.kettleHeated ? 'Let your free hand find the painted-over pin.' : 'The lift approach opens after the kettle is warm.', s.kettleHeated, 'Heat the station kettle first.');
      } else add('lift_inspect', 'Inspect the lift dial', 'A cloth dial or borrowed glass turns a second groove.');
    } else if (a === 'tray') {
      if (dayDone(state, 'ward:gather-day')) {
        add('ward_gather', 'Gather sand and clay', 'The next drift brings more tomorrow.', false, 'The drift has already given what it will today. Come back tomorrow.');
      } else {
        add('ward_gather', 'Gather sand and clay', 'Two sand and two clay recover with the next drift.');
      }
      if (!onceDone(state, 'ward:awl-knock')) add('ward_awl', 'Leave a gravel knock for the awl', 'Watch it investigate away from your path.');
      else add('tray_inspect', 'Inspect the gravel tray', 'Loose tile, wet gravel and a velvet awl keeping its distance.');
    } else if (a === 'ferry') {
      if (travelMapEarned(state)) add('open_map', 'Open the travel map');
    }
  } else if (region === 'canopy') {
    if (a === 'prints') {
      if (state.story.III.cursor === 0) add('prints_match', 'Match prints to a leaf tracing', 'Big six-kneed Sailback. Small toes follow.');
      else add('prints_inspect', 'Inspect the moss impressions', 'Three old layers show where the herd crossed.');
    } else if (a === 'bridle') {
      const watched = onceDone(state, 'canopy:bridle-watch');
      const ridden = onceDone(state, 'canopy:bridle-ride');
      if (!watched) add('bridle_watch', 'Watch the living bridge', 'Every frond lifts before it moves.');
      if (state.story.III.cursor >= 1 && !ridden) add('bridle_ride', 'Ask the Bridle to carry you', 'It taps each false foot, then lowers its back.');
      if (watched || ridden) add('bridle_inspect', 'Inspect the living bridge', 'The fronds rest. Every false foot taps once in a while.');
    } else if (a === 'fence') {
      if (state.story.III.cursor === 1) {
        add('fence_ramp', 'Weave a ramp over the fence', 'A leaf boat tests it first.');
        add('fence_panel', 'Lift one fence panel', 'The abandoned pump lies clear.');
        add('fence_reed', 'Ring a reed to turn the parent', 'No animal has to be hurt.');
        add('fence_wait', 'Wait for falling water', 'One straggler may need a late rescue.');
        add('fence_rescue', 'Build a low rescue ramp', 'A juvenile can follow the sound of boots.');
      } else add('fence_inspect', 'Inspect the tested route', 'A leaf boat’s dry track still crosses.');
    } else if (a === 'winch') {
      if (state.story.III.cursor === 2) {
        add('winch_raised', 'Test a raised permanent span', 'A counterweight lifts the girder clear.');
        add('winch_seasonal', 'Test a seasonal passage', 'A gate opens only in the clear interval.');
        add('winch_ferry', 'Restore wetland; hand ferry', 'Reeds carry the family while the rails rest.');
        add('winch_standBack', 'Stand back from the winch', 'The herd will take its inland bypass.');
      } else add('winch_inspect', 'Inspect the east-span model', 'The model girder lowers when the piston turns.');
    } else if (a === 'shelter' || a === 'refuge') {
      if (state.story.III.cursor === 3 && state.migration.active) {
        add('migration_wait', 'Wait under the refuge', 'Wait out the 42-second crossing.');
      } else add('refuge_inspect', 'Inspect the canopy refuge', 'A dry hollow above the crossing.');
    } else if (a === 'report') {
      if (state.story.III.cursor === 4) {
        add('report_count', 'Count by low notes', 'Leave a map of prints and empty spaces.');
        add('report_return', 'Return a stray to the herd', 'Use the rear-guard’s report to close the gap.');
        add('report_companion', 'Keep a juvenile nearby', 'Only if one genuinely chose to follow.');
        add('report_baskets', 'Leave baskets for next season', 'The roof plant flowers where they rested.');
      } else add('report_inspect', 'Inspect the visitors’ book', 'Clay pages hold the pressure of many feet.');
    } else if (a === 'rill') {
      if (!dayDone(state, 'canopy:rill-weather-day')) add('rill_weather', 'Ask Rill which way it breathes', 'A forecast that includes a recipe.');
      if (!onceDone(state, 'canopy:moth-shelter')) add('moth_shelter', 'Shelter a moth under the lantern', 'Two pale heads flash twice and fold into silver.');
      add('rill_chat', 'Talk with Rill', 'Rill keeps one eye on the dough and one on the sky.');
    }
  } else if (region === 'lungworks') {
    if (a === 'mine' || a === 'vent') {
      if (!state.lungworks.toolsBorrowed) add('mine_borrow', 'Borrow pick, lamp and bladder', 'No deposit. Bring the loaner back later.');
      else if (!state.lungworks.oreFractured) add('mine_strike', 'Strike the seam’s thin side', 'Watch the three vanes. Strike when they settle.');
      else {
        add('mine_inspect', 'Inspect the fracture', 'Violet stone, a gold arc, more ore below.');
        if (!onceDone(state, 'lungworks:coin-sky')) add('coin_sky', 'Look up the hollow chimney', 'The sky is no bigger than a coin.');
      }
      if (!state.home.utilities.heat) {
        if (!state.lungworks.bypass.a) add('vent_cycle_a', 'Turn vane A to the warm pipe');
        if (!state.lungworks.bypass.b) add('vent_cycle_b', 'Turn vane B to the warm pipe');
        if (!state.lungworks.bypass.c) add('vent_cycle_c', 'Turn vane C to the warm pipe');
      }
    } else if (a === 'rubbing') {
      if (state.lungworks.oreFractured && !state.lungworks.rubbingTaken) add('take_rubbing', 'Take a marked charcoal rubbing', 'Two contacts, a closed gate, a curved approach.');
      else if (state.lungworks.rubbingTaken) add('rubbing_taken_inspect', 'Inspect the charcoal rubbing', 'Two contacts, a closed gate, a curved approach.');
      else add('rubbing_inspect', 'Inspect the marked wall seam', 'Break the ore to see the diagram inside.');
    } else if (a === 'drum') {
      if (!state.lungworks.drumRecovered) {
        const ready = state.home.phase >= 2 && (state.story.III.cursor || 0) >= 2 &&
          state.home.utilities.gutter && state.home.utilities.heat;
        add('drum_recover', 'Recover the survey drum', ready ? 'Inside: a folding table and plot stencil.' : 'Needs Home, a tested route, gutter and heat.', ready, 'Finish Home, III2, gutter and heat.');
      } else add('drum_inspect', 'Inspect the survey stencil', 'It snaps to 0.625 m on three linked terraces.');
    } else if (a === 'table' || a === 'assembly') {
      if (!state.lungworks.tableRecovered) add('table_recover', 'Open the assembly table', state.lungworks.drumRecovered ? 'Four loaner braces and reusable plans unfold.' : 'Recover the survey drum first.', state.lungworks.drumRecovered, 'Recover the survey drum.');
      if (state.home.phase >= 3 && state.story.II.cursor === 4) {
        add('entry_resident', 'Set a resident custody key', 'One dwelling holds the right of entry.');
        add('entry_shared', 'Offer a shared ferry-shelter key', 'No one has to own the doorway.');
        add('entry_traveling', 'Cut a traveling loop key', 'The key works at any participating household.');
      }
      if (state.home.phase >= 3 && !state.home.publicService) {
        add('service_pavilion', 'Lay out a public pavilion', 'Loaned ropes and one brace. Returned on dismantle.');
      }
    } else if (a === 'heat' || a === 'bypass') {
      if (!state.home.utilities.heat) {
        if (!state.lungworks.bypass.a) add('vent_cycle_a', 'Turn vane A toward heat', 'Three vanes redirect the pressure sleeve.');
        if (!state.lungworks.bypass.b) add('vent_cycle_b', 'Turn vane B toward heat', 'Three vanes redirect the pressure sleeve.');
        if (!state.lungworks.bypass.c) add('vent_cycle_c', 'Turn vane C toward heat', 'Three vanes redirect the pressure sleeve.');
      } else add('heat_inspect', 'Inspect the restored heat line', 'Warm air reaches the beds and the archive pump.');
    }
  } else if (region === 'salt') {
    if (a === 'mosaic') {
      if (!state.salt.mosaicComplete) add('mosaic_solve', 'Fit tiles into the deep end', 'A swimmer takes shape in the deep end.');
      else add('mosaic_inspect', 'Compare swimmer and basin', 'From across the pool, a human proportion.');
    } else if (a === 'echo') {
      if (!state.salt.echoSolved) {
        add('echo_left', 'Mark the left arch', 'Its return arrives first.');
        add('echo_middle', 'Mark the middle arch', 'Its two echoes nearly overlap.');
        add('echo_right', 'Mark the right arch', 'The second echo returns visibly latest.');
      } else add('echo_inspect', 'Listen to the solved arch', 'A shell catches a slow line of brine.');
    } else if (a === 'negative') {
      if (state.salt.echoSolved && !state.salt.negativeDeveloped) add('negative_develop', 'Develop the glass negative', 'A gate, daylight, one blurred passenger.');
      else if (state.salt.negativeDeveloped) add('negative_inspect', 'Inspect the developed negative', 'The two contacts match the station bench.');
      else add('negative_inspect', 'Inspect the undeveloped glass', 'It needs brine from the correct echo arch.');
    } else if (a === 'gallery' || a === 'chair') {
      if (!state.salt.chairInspected) add('salt_chair', 'Inspect ladder and chair', 'The last rung is too high for a human reach.');
      else add('salt_chair_inspect', 'Inspect the repaired seat', 'Eleven seats. One has a darker foot.');
    } else if (a === 'bench') {
      add('salt_bench_inspect', 'Inspect the doorway scrape', 'An outward boot scrape points away from the gate.');
    }
  } else if (region === 'orchard') {
    if (a === 'casts') {
      if (state.story.IV.cursor === 0) {
        const casts = state.inventory.archive.casts || 0;
        add('casts_fit', casts === 0 ? 'Fit a feeding cast' : 'Fit another feeding cast', `${casts} of 3 organic hollows matched.`);
      }
      else add('casts_inspect', 'Inspect casts and spoon', 'Three mouths fit. The fourth has no match.');
    } else if (a === 'tuner') {
      if (state.story.IV.cursor === 1)
        add('tuner_open', 'Set the archive spring', 'Set damper, water, shutter, pump. Rest 24 hours.');
      else {
        const bloomed = state.inventory.archive.last_bell_bulb === 'last_bell.bloom.01' || state.inventory.archive.last_bell_state === 'bloom_open';
        add('tuner_inspect', bloomed ? 'Inspect the grown bloom' : 'Inspect the archive spring', bloomed ? 'One white tongue unrolls beyond Purl’s arms.' : 'The spring is still set for the dark hours.');
      }
    } else if (a === 'bench') {
      if (state.story.IV.cursor === 2) {
        // Each field test runs once: a test already on the bench slate is no
        // longer offered, and two distinct tests finish the scene.
        if (!state.orchard.fieldTests.includes('brush')) add('field_brush', 'Try a dry brush', 'Pollen moves, but no fruit sets.');
        if (!state.orchard.fieldTests.includes('moth')) add('field_moth', 'Offer the flower to a moth', 'Watch how close the living visitor can reach.');
        if (!state.orchard.fieldTests.includes('slide')) add('field_slide', 'Compare the newest slide', 'One wrong mark repeats in every surviving clone.');
      } else add('field_bench_inspect', 'Inspect the field bench', 'Brush dust, a slide, one missing curve in clay.');
    } else if (a === 'drawers') {
      if (state.story.IV.cursor === 3) {
        const opened = state.orchard.bedDrawerOpened || 0;
        add('drawer_open_archive', opened === 0 ? 'Open an archive drawer' : 'Open another archive drawer', 'Each drawer is numbered by the shape of a mouth.');
      } else add('archive_drawer_inspect', 'Inspect the closed drawer wall', 'Hundreds of lids, each slightly different.');
    } else if (a === 'stand' || a === 'bloom' || a === 'sedgespot') {
      if (state.story.IV.cursor === 4) {
        add('bulb_tend', 'Tend the living clone', 'Leave the bulb in its pot under the archive lamp.');
        add('bulb_press', 'Press a record when it blooms', 'Keep the shape, not the living line.');
        add('bulb_plant', 'Plant a seed by the empty stand', 'Let the empty outline join a fuller garden.');
      } else if (state.orchard.disposition) {
        const returned = onceDone(state, 'orchard:stand-return');
        const laterMorning = state.calendar.day > (state.story.IV.scenes.IV5?.day || state.calendar.day);
        if (returned) add('stand_inspect_after', 'Inspect the stand', 'A lived-in pot, a lamp and the shape of one choice.');
        else if (laterMorning) add('stand_visit', 'Return to the stand', 'The choice you made is still visible.');
        else if (!onceDone(state, 'orchard:stand-visit-day')) add('stand_visit', 'Visit the stand', 'The choice you made is still visible.');
      } else add('stand_inspect', 'Inspect the empty stand', 'A pot, a lamp, a space the size of one bloom.');
    }
  } else if (region === 'engine') {
    if (a === 'model' || a === 'levers') {
      add('model_open', 'Open the valley model', 'Move three basins. See what each choice costs.');
      if (state.engine.waterPolicy && !state.engine.lastEveningBegun && !state.engine.waterPreviewConfirmed) add('summit_model_confirm', 'Confirm the edge of the valley', 'Keep this policy ready for the summit.');
    } else if (a === 'oru') {
      if (state.story.V.cursor === 2) {
        add('oru_pulse', 'Offer Oru a pattern', 'Any three intervals. Repeat them once.');
        add('oru_watch', 'Watch quietly', 'The grass keeps its own patience.');
      } else add('oru_watch_visit', 'Watch the far filaments', 'One patch of shade follows the roots.');
    } else if (a === 'lens' || a === 'shutter') {
      add('mode_lens', 'Fit the aperture as a far lens', 'Oru’s reply can count as a clear inspection.');
      add('mode_irrigation', 'Aperture to irrigation', 'Water for the orchard. A side screen keeps sight.');
      add('mode_manual', 'Manual far shutters', 'A reliable sightline for each crossing.');
      if (!state.engine.oruPractice) add('practice_lens', 'Practice through the lens', 'Needs a learned Oru pattern and a fitted lens.', state.clues.oruLearned && state.engine.lensSet, 'Learn Oru’s pattern and fit the far lens.');
      add('raise_screen', 'Raise the side screen', 'A sightline for Oru while the orchard drinks.');
    } else if (a === 'chair' || a === 'gallery') {
      if (state.story.V.cursor === 3) {
        add('gallery_lens', 'Envelope down: far lens', null);
        add('gallery_irrigation', 'Envelope down: irrigation', null);
        add('gallery_manual', 'Envelope down: manual shutters', null);
      } else if (state.engine.farChairVisited) {
        add('gallery_inspect', 'Inspect the far chair', 'Salt dust spares one arm of the far chair.');
        if (state.engine.graduationNear && state.engine.graduationFar) {
          add('inspectors_inspect', 'Watch the trained inspectors', 'Two graduates test both ends of the line.');
        } else {
          add('train_inspectors', 'Train near and far inspectors', state.home.servicesActive.includes('school') ? 'Two graduates test both ends of the line.' : 'A School of repairs must be active.', state.home.servicesActive.includes('school'), 'Build and staff the School of repairs.');
        }
      } else add('gallery_inspect_empty', 'Inspect the far gallery', 'A maintenance lift offers a safer way up.');
    } else if (a === 'summit') {
      if (endingInvitationStatus(state).ready) {
        add('summit_open', 'Open the summit inspection', 'Check route, witness, service and water.');
        if (state.engine.lastEveningBegun && !state.engine.finalCommitted) add('return_final_evening', 'Return for the last evening');
      } else {
        add('summit_preview', 'Inspect the summit checklist', endingInvitationStatus(state).reason);
      }
    } else if (a === 'invariantApproach') {
      add('invariant_enter', 'Follow the rail interval', state.clues.apertureAligned ? 'The chamber is open.' : 'Align the aperture at the station calibration vane first.', state.clues.apertureAligned, 'Align both gauges at the station vane.');
    }
  } else if (region === 'sound') {
    if (a === 'mooring' || a === 'feeding' || a === 'panel') {
      if (state.frontier.soundOutcome) {
        add('sound_inspect', 'Look out over the reef', 'Three orange curtains breathe with the tide.');
      } else {
        if (!onceDone(state, 'sound:moor')) add('sound_moor', 'Moor the skiff and look below', 'Leaf fish move as one over the waking reef.');
        if (!onceDone(state, 'sound:observe')) add('sound_observe', 'Watch the feeder in silence', 'Three pleated orange curtains open in order.');
        add('sound_protect', 'Move the rope; protect the kelp', 'Kelp comes home for a pot of ferry cakes.');
        add('sound_shelter', 'Leave the kelp; take a minnow', 'A glass minnow comes home for the pan.');
      }
    } else if (a === 'lead') {
      if (state.frontier.soundOutcome) add('sound_inspect', 'Look out over the reef', 'Three orange curtains breathe with the tide.');
      else add('sound_drift', 'Wait for the tide to free it', 'No tap needed. The tide frees it.');
    }
  } else if (region === 'northIce') {
    if (a === 'mast' || a === 'panel' || a === 'lead' || a === 'mooring' || a === 'feeding') {
      if (state.frontier.northOutcome) {
        add('north_inspect', 'Watch the ice from the fixed mast', 'Two fan-eared divers surface and swim out.');
      } else {
        add('north_mark', 'Swing the marker clear', 'The fixed mast stays; the ice moves around it.');
        add('north_guide', 'Strike both posts in order', 'Guides both fan-eared divers along the dark lane.');
        add('north_bypass', 'Open the low-risk bypass', 'Held contact with timing assist does the same.');
      }
    }
  } else if (region === 'southCoast') {
    if (a === 'rookery' || a === 'panel' || a === 'tunnel' || a === 'mooring' || a === 'feeding' || a === 'lead') {
      if (state.frontier.southOutcome) {
        add('south_inspect', 'Watch the colony', 'A parent calls. A chick answers. The path between them fills.');
      } else {
        add('south_breakwind', 'Turn the panel into a windbreak', 'Two diver colonies keep the slick calm.');
        add('south_tunnel', 'Open the low service tunnel', 'The colony crosses without the wind-torn panel.');
        add('south_watch', 'Watch the parent find its chick', 'The empty path between the two groups fills.');
      }
    }
  }
  // Once-only looks retire after they have been read (see ONCE_CHOICES).
  return list.filter((o) => !(ONCE_CHOICES.has(o.id) && onceDone(state, onceChoiceKey(region, a, o.id))));
}

export function primaryInteraction(state, region, anchor) {
  const options = availableInteractions(state, region, anchor);
  return options.find((o) => o.enabled) || options[0] || null;
}

export function dispatch(state, command, context = {}) {
  if (!command || typeof command !== 'object') return { ok: false, reason: 'Malformed command.' };
  const id = command.commandId || null;
  if (id && state.receipts[id]) {
    state.commandCounters.duplicateCommands = (state.commandCounters.duplicateCommands || 0) + 1;
    return state.receipts[id];
  }
  state.commandCounters.total = (state.commandCounters.total || 0) + 1;
  let result;
  switch (command.type) {
    case 'interact':
      result = handleInteract(state, command.anchor, command.choice, command.payload || {}, context);
      break;
    case 'water_plot':
      result = waterPlot(state, command.plotId);
      if (result.ok) {
        const applied = result.events.map((e) => emit(state, e.type, e));
        if (state.engine.finalCommitted) applied.push(emit(state, 'postscript_care', { act: 'water', target: command.plotId }));
        result.events = applied;
      }
      break;
    case 'water_row': {
      const before = state.commandCounters.pours;
      const applied = applyWaterRow(state, command.cells || [], id, Boolean(command.cancelled));
      if (applied.cancelled) result = { ok: true, ...applied, events: [] };
      else {
        result = { ok: applied.wet.length > 0, ...applied, events: [] };
        for (const plotId of applied.wet) {
          const plot = state.plots.find((p) => p.id === plotId);
          if (plot) plot.care.push({ type: 'row_water', day: state.calendar.day, minute: state.calendar.minute });
        }
        if (applied.wet.length) {
          state.commandCounters.pours = before + applied.wet.length;
          result.events.push(emit(state, 'row_watered', { plotIds: applied.wet, count: applied.wet.length }));
        }
      }
      break;
    }
    case 'plant_seed':
      result = plantSeed(state, command.plotId, command.cropId);
      if (result.ok) result.events.forEach((e) => emit(state, e.type, e));
      break;
    case 'harvest':
      result = harvestPlot(state, command.plotId);
      if (result.ok) result.events.forEach((e) => emit(state, e.type, e));
      break;
    case 'refill_can':
      result = refillCan(state, command.source || 'gutter');
      if (result.ok) result.events.forEach((e) => emit(state, e.type, e));
      break;
    case 'cook':
      result = cookRecipe(state, command.recipeId);
      if (result.ok) result.events.forEach((e) => emit(state, e.type, e));
      break;
    case 'serve_meal':
      result = serveMeal(state, command.recipeId, command.seats || 1, command.guestId || null);
      if (result.ok) result.events.forEach((e) => emit(state, e.type, e));
      if (result.ok && state.engine.finalCommitted) {
        const ev = emit(state, 'postscript_care', { act: 'meal' });
        result.events.push(ev);
      }
      break;
    case 'select_tool':
      if (!state.tools.owned.includes(command.tool) && state.tools.selected !== command.tool) {
        result = { ok: false, reason: 'That tool is not in the kit yet.' };
      } else {
        state.tools.selected = command.tool;
        state.player.tool = command.tool;
        state.tools.primary = command.tool;
        result = { ok: true, selected: command.tool, events: [] };
      }
      break;
    case 'move':
      if (typeof command.x === 'number' && Number.isFinite(command.x) && typeof command.z === 'number' && Number.isFinite(command.z)) {
        state.player.x = command.x; state.player.z = command.z;
        if (typeof command.yaw === 'number' && Number.isFinite(command.yaw)) state.player.yaw = command.yaw;
        state.player.region = command.region || state.player.region;
        state.player.sheltered = Boolean(command.sheltered ?? state.player.sheltered);
        result = { ok: true, events: [] };
      } else result = { ok: false, reason: 'Invalid position.' };
      break;
    case 'travel':
      result = travelTo(state, command.region);
      break;
    case 'sleep':
      result = doSleep(state);
      break;
    case 'wait':
      result = doWait(state, command.minutes || 0);
      break;
    case 'resolve_signal':
      // The prompt/banner route (not a face-to-face interact at the pole).
      result = resolveSignal(state, command.action, { remote: true });
      break;
    case 'build':
      result = buildStructure(state, command.planId, command.x, command.z, command.rotation || 0);
      break;
    case 'undo_build':
      result = undoLastBuild(state);
      break;
    case 'invariant':
      result = invariantCommand(state, command.action, command.payload || {});
      break;
    case 'screening':
      result = recordScreening(state, command.completed, command.uninterrupted, command.elapsed);
      break;
    case 'set_credit':
      result = setCredits(state, command.mode, command.text);
      break;
    case 'postscript_care':
      result = postscriptCare(state, command.act || 'plant', command.target || 'plant');
      break;
    case 'shop_action':
      result = handleShop(state, command.action, command.payload || {});
      break;
    case 'graft_crops':
      result = graftCrops(state, command.parentA, command.parentB);
      break;
    case 'small_story':
      result = handleSmallStory(state, command.id, command.payload || {});
      break;
    case 'name_home':
      result = nameHome(state, command.name);
      break;
    case 'debug_grant':
      if (!context.allowDebug) result = { ok: false, reason: 'Developer commands are disabled in release play.' };
      else result = debugGrant(state, command.key);
      break;
    default:
      result = { ok: false, reason: `Unknown command ${command.type}.` };
  }
  if (id) state.receipts[id] = result;
  return result;
}

function handleInteract(state, anchor, choice, payload, context) {
  const region = state.player.region;
  if (choice && ONCE_CHOICES.has(choice)) {
    const key = onceChoiceKey(region, anchor, choice);
    if (onceDone(state, key)) {
      return { ok: false, reason: 'You have already had a good look at this.', events: [] };
    }
    const result = handleInteractChoice(state, anchor, choice, payload, context);
    if (result && result.ok) markOnce(state, key);
    return result;
  }
  return handleInteractChoice(state, anchor, choice, payload, context);
}

function handleInteractChoice(state, anchor, choice, payload, context) {
  const region = state.player.region;
  const opts = availableInteractions(state, region, anchor);
  if (!choice) {
    const primary = opts.find((o) => o.enabled) || opts[0];
    if (!primary) return { ok: false, reason: 'Nothing here answers.' };
    if (!primary.enabled) {
      return {
        ok: false, reason: primary.reason, events: [],
        dialogue: { speaker: null, text: primary.reason },
      };
    }
    if (primary.id.startsWith('final_') || primary.id === 'bench_open' || primary.id === 'gauge_align' ||
        primary.id === 'tuner_open' || primary.id === 'oru_pulse' || primary.id === 'summit_open' ||
        primary.id === 'supper_begin' || primary.id === 'cast_examine' || primary.id === 'kettle_meal' ||
        primary.id === 'shelter_name') {
      return openInteractionPanel(state, anchor, primary.id, opts);
    }
    return handleInteract(state, anchor, primary.id, payload, context);
  }
  const chosen = opts.find((o) => o.id === choice);
  if (chosen && !chosen.enabled) return { ok: false, reason: chosen.reason, events: [] };

  // Station
  if (region === 'station') {
    if (anchor === 'flag') {
      if (choice === 'flag_wait') return waitAtFlag(state);
      if (choice === 'flag_inspect') {
        return finishResult(state, true, [], { dialogue: { speaker: null, text: state.station.flagRepaired ? 'Red swallowtail, mended with red thread. The seam still shows.' : 'A red fiber is caught in the socket. One petal is missing.' } });
      }
      if (choice === 'flag_repair') {
        state.station.flagRepaired = true;
        state.station.flagThreadColor = 'red';
        const ev = emit(state, 'flag_repaired', { color: 'red' });
        return finishResult(state, true, [ev], { dialogue: { speaker: null, text: 'New thread, same red. The petal is whole; the seam still shows.' } });
      }
      if (['salute_raise', 'salute_observe', 'salute_decline'].includes(choice)) {
        return resolveSignal(state, choice.replace('salute_', ''));
      }
      if (['final_raise', 'final_pass', 'final_rest'].includes(choice)) {
        return finalChoice(state, choice.replace('final_', ''));
      }
    }
    if (anchor === 'cup') {
      if (choice === 'cup_pick') {
        state.station.cupTaken = true;
        state.inventory.items.cup = 0;
        state.player.carrying = 'cup';
        const ev = emit(state, 'cup_picked', {});
        return finishResult(state, true, [ev], { dialogue: { speaker: null, text: 'The cup leaves its ring in the dust. The plant stays rooted.' } });
      }
      if (choice === 'cup_refill') {
        state.player.carrying = 'cup';
        return finishResult(state, true, [emit(state, 'cup_refilled', {})], { dialogue: { speaker: null, text: 'Roof water fills the cup in a bright thread.' } });
      }
      if (choice === 'cup_plant' || choice === 'plant_pour_cup') {
        return pourCupOnPlant(state);
      }
      if (choice === 'cup_inspect') {
        return finishResult(state, true, [], { dialogue: { speaker: null, text: 'A hair in the old glued seam. The water is clear.' } });
      }
      if (choice === 'plant_inspect') {
        return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Six leaves close around an amber light.' } });
      }
    }
    if (anchor === 'plant') {
      if (choice === 'plant_pour_cup') return pourCupOnPlant(state);
      if (choice === 'plant_gutter') {
        // Only a cleared gutter can feed the first plant from the roof.
        if (!state.station.gutterCleared || state.plant.firstCause) {
          return finishResult(state, false, [], { reason: 'Clear the gutter leaf first.' });
        }
        const r = applyRainToPlant(state, 'gutter');
        const events = r.events.map((e) => emit(state, e.type, e));
        return finishResult(state, true, events, {
          dialogue: { speaker: null, text: 'The gutter tips. Water crosses the roof. Six leaves open.' },
        });
      }
      if (choice === 'plant_care') {
        if (!state.plant.firstCause) return finishResult(state, false, [], { reason: 'The folded plant waits for its first water.' });
        if (state.plant.lastWateredDay === state.calendar.day) {
          return finishResult(state, false, [], { reason: 'This plant was watered today. It will drink again tomorrow.' });
        }
        if ((state.player.water || 0) <= 0) return finishResult(state, false, [], { reason: 'The can is empty. Refill it at the gutter or rain tank.' });
        state.player.water--;
        state.plant.lastWateredDay = state.calendar.day;
        state.plant.lastWateredMinute = state.calendar.minute;
        state.plant.waterings++;
        const ev = emit(state, 'persistent_plant_watered', { firstCause: state.plant.firstCause });
        return finishResult(state, true, [ev], { dialogue: { speaker: null, text: 'The leaves open wider. What happened first still stands.' } });
      }
      if (choice === 'plant_inspect' || choice === 'plant_visit') {
        // Inspecting is a pure look: it never opens the plant. The first
        // opening is only ever the poured cup or the cleared gutter.
        if (!state.plant.firstCause) {
          return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Six little hands hold an amber light. The folded leaves wait for water.' } });
        }
        // Sitting with the plant is a pure look: only plant_care spends a pour.
        return finishResult(state, true, [], { dialogue: { speaker: null, text: state.plant.firstCause === 'cup' ? 'It remembers the cup. One amber lamp stays lit by the gutter.' : 'It remembers the gutter. One amber lamp stays lit by the cup ring.' } });
      }
    }
    if (anchor === 'gutter') {
      if (choice === 'gutter_clear') {
        if (state.station.gutterLeafCleared) {
          return finishResult(state, false, [], { reason: 'The gutter leaf is already clear. Water runs freely.' });
        }
        state.station.gutterLeafCleared = true;
        state.station.gutterCleared = true;
        state.station.gearNutFound = true;
        state.home.utilities.gutter = true;
        addItem(state, 'gear_nut', 1);
        addItem(state, 'scrap', 1);
        const evs = [emit(state, 'gutter_cleared', {})];
        if (!state.plant.firstCause && !state.station.cupTaken) {
          const r = applyRainToPlant(state, 'gutter');
          r.events.forEach((e) => evs.push(emit(state, e.type, e)));
        }
        return finishResult(state, true, evs, {
          dialogue: { speaker: null, text: 'The leaf pulls free. A brass nut rolls into the hatch tray. Water runs.' },
        });
      }
      if (choice === 'can_refill_gutter') {
        const r = refillCan(state, 'gutter');
        if (r.ok) r.events.forEach((e) => emit(state, e.type, e));
        return finishResult(state, r.ok, r.events || [], { reason: r.reason });
      }
      if (choice === 'gutter_gather') {
        if (onceDone(state, 'station:roof-scrap')) {
          return finishResult(state, false, [], { reason: 'The grate is picked clean. Nothing else is caught in it.' });
        }
        markOnce(state, 'station:roof-scrap');
        addItem(state, 'scrap', 1);
        addItem(state, 'clay', 1);
        addItem(state, 'glazed_shard', 1);
        return finishResult(state, true, [emit(state, 'gutter_scrap', {})], { dialogue: { speaker: null, text: 'A warm glazed shard, a twist of roof metal and a pinch of clay.' } });
      }
      if (choice === 'gutter_inspect') {
        return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Roof water runs clean. The grate is picked bare.' } });
      }
    }
    if (anchor === 'drawer') {
      if (choice === 'hatch_knock') {
        if (state.station.hatchKnocked) {
          return finishResult(state, false, [], { reason: 'Something already answered. It is waiting for the gutter leaf to clear.' });
        }
        state.station.hatchKnocked = true;
        const firstMeeting = !ilexIntroduced(state);
        markIlexIntroduced(state);
        const evs = [emit(state, 'hatch_knock', {})];
        if (firstMeeting) evs.push(emit(state, 'ilex_met', { day: state.calendar.day }));
        return finishResult(state, true, evs, {
          dialogue: { speaker: 'Ilex', text: ILEX_AT_THE_HATCH },
        });
      }
      if (choice === 'hatch_listen') {
        return finishResult(state, true, [], {
          dialogue: { speaker: 'Ilex', text: 'Ilex taps back once: the leaf, keeper. Clear the leaf and the roof water runs.' },
        });
      }
      if (choice === 'drawer_open') {
        if (state.station.drawerOpened) {
          return finishResult(state, false, [], { reason: 'The catch tray is already open and empty.' });
        }
        state.station.drawerOpened = true;
        addItem(state, 'glazed_key', 1);
        addItem(state, 'chalk', 1);
        addItem(state, 'loan_cloth', 1);
        state.inventory.items.loan_cloth = Math.max(1, state.inventory.items.loan_cloth || 1);
        addItem(state, 'spoon', 1);
        // A small paper packet of pocket-bean seeds was tucked in with the
        // keepsakes; the catch tray shows it as a seeds tile.
        state.inventory.seeds ||= {};
        state.inventory.seeds.pocket_bean = (state.inventory.seeds.pocket_bean || 0) + 2;
        const ev = emit(state, 'drawer_opened', {});
        // The tray opens as an illustrated panel (items shown as icons, not a
        // text list). The items above are granted exactly as before; closing
        // the panel is all the player has to do.
        return finishResult(state, true, [ev], {
          panel: 'catch_tray',
          inventoryNotice: 'Next: fit the brass nut on the kettle stove.',
        });
      }
      if (choice === 'cast_examine') {
        return openInteractionPanel(state, anchor, 'cast_examine', opts);
      }
      if (choice === 'drawer_inspect') {
        return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Dry inside. One slot fits a hand that never curled.' } });
      }
    }
    if (anchor === 'kettle') {
      if (choice === 'kettle_pipe') {
        if (state.station.nutSeated) {
          return finishResult(state, false, [], { reason: 'The brass nut is already seated and the pipe is joined.' });
        }
        state.station.nutSeated = true;
        state.station.kettlePiped = true;
        removeItem(state, 'gear_nut', 1);
        state.home.utilities.gutter = state.station.gutterCleared;
        // If the player never slept through a first morning, the pipe is the
        // first meeting: Ilex gives their name and trade with the request.
        const firstMeeting = !state.residents.ilex.lastSeenDay;
        state.residents.ilex.lastSeenDay = state.residents.ilex.lastSeenDay || state.calendar.day;
        const ev = emit(state, 'pipe_fitted', { helper: context.helper || 'groove', requestLine: 'One end, please.' });
        if (firstMeeting) {
          const met = emit(state, 'ilex_met', { day: state.calendar.day });
          return finishResult(state, true, [ev, met], {
            dialogue: { speaker: 'Ilex', text: 'Ilex. Keeper of the warm ledger. One end, please. The groove catches it.' },
          });
        }
        return finishResult(state, true, [ev], {
          dialogue: { speaker: 'Ilex', text: 'One end, please. The groove catches it. Were you here yesterday?' },
        });
      }
      if (choice === 'kettle_heat') {
        if (state.station.kettleHeated) {
          return finishResult(state, false, [], { reason: 'The kettle is already warm and the lift is awake.' });
        }
        if (!state.station.nutSeated) {
          return finishResult(state, false, [], { reason: 'Fit the nut and join the pipe first.' });
        }
        state.station.kettleHeated = true;
        state.residents.ilex.trust = Math.max(1, state.residents.ilex.trust);
        state.residents.ilex.lastSeenDay = state.residents.ilex.lastSeenDay || state.calendar.day;
        state.residents.ilex.active = true;
        state.tools.owned = [...new Set([...state.tools.owned, 'rod'])];
        state.tools.discovered = [...new Set([...state.tools.discovered, 'rod'])];
        const evs = [
          emit(state, 'kettle_heated', {}),
          ...unlockRegion(state, 'ward', 'kettle lift route'),
          ...unlockRegion(state, 'canopy', 'kettle hand tow'),
        ];
        return finishResult(state, true, evs, {
          dialogue: { speaker: 'Ilex', text: 'Here today. The lift answers now. Ward and Canopy are open.' },
        });
      }
      if (choice === 'kettle_meal') return openInteractionPanel(state, anchor, 'kettle_meal', opts);
    }
    if (anchor === 'greenhouse') {
      if (['pane_greenhouse', 'pane_lift', 'pane_cloth'].includes(choice)) {
        if (state.station.paneChoice !== 'none') {
          return finishResult(state, false, [], { reason: 'The pane and cloth are already placed.' });
        }
        const evs = [];
        if (choice === 'pane_greenhouse') {
          state.station.paneChoice = 'greenhouse';
          state.station.clothDial = true;
          state.home.repairedRoutes = [...new Set([...state.home.repairedRoutes, 'greenhouse', 'lift-cloth'])];
          addItem(state, 'greenhouse_pane', 1);
          evs.push(emit(state, 'pane_to_greenhouse', { liftDial: 'cloth' }));
        } else if (choice === 'pane_lift') {
          state.station.paneChoice = 'lift';
          state.station.clothDial = false;
          state.home.repairedRoutes = [...new Set([...state.home.repairedRoutes, 'lift-glass', 'greenhouse-cloth'])];
          addItem(state, 'greenhouse_cloth', 1);
          evs.push(emit(state, 'pane_to_lift', { liftDial: 'glass' }));
        } else {
          state.station.paneChoice = 'cloth';
          state.station.clothDial = true;
          state.home.repairedRoutes = [...new Set([...state.home.repairedRoutes, 'lift-cloth', 'greenhouse-cloth'])];
          addItem(state, 'cloth', 1);
          evs.push(emit(state, 'pane_cloth', {}));
        }
        return finishResult(state, true, evs, {
          dialogue: { speaker: null, text: choice === 'pane_greenhouse' ? 'The pane fits the greenhouse. The borrowed cloth becomes the lift dial.' : choice === 'pane_lift' ? 'A clean pane dial for the lift. Cloth closes the greenhouse.' : 'Ilex tucks the pane away. Cloth closes both openings.' },
        });
      }
      if (choice === 'greenhouse_inspect') {
        return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Condensation beads. A warm leaf taps the glass from inside.' } });
      }
    }
    if (anchor === 'shelter' || anchor === 'bench') {
      if (choice === 'shelter_name') return openInteractionPanel(state, anchor, 'shelter_name', opts);
      if (choice === 'supper_begin') return openInteractionPanel(state, anchor, 'supper_begin', opts);
      if (choice === 'shelter_rest') return doSleep(state);
      if (choice === 'bench_inspect') return finishResult(state, true, [], { dialogue: { speaker: null, text: anchor === 'shelter' ? 'A bunk, a warm stove and a folded red blanket.' : 'A dry hollow under the bench. Just keeper-sized.' } });
    }
    if (anchor === 'benchTest') {
      if (choice === 'bench_open') return openInteractionPanel(state, anchor, 'bench_open', opts);
      if (choice === 'bench_inspect') return finishResult(state, true, [], { dialogue: { speaker: null, text: 'A cord, a pawl, two footprints. The drawer waits below.' } });
    }
    if (anchor === 'kitchenLamp') {
      if (choice === 'lamp_compare') {
        state.station.blinkCompared = true;
        state.clues.invitation = true;
        const ev = emit(state, 'blink_compared', { glints: [0, 0, 1], darkResponse: true });
        if (state.story.V.cursor === 0) {
          const done = complete(state, 'V1', 'compared', { glints: [0, 0, 1] });
          return finishResult(state, true, [ev, ...(done.events || [])], {
            dialogue: { speaker: 'Spindle', text: 'Two match. One lags. One answers in the dark. The letter is yours.' },
            inventoryNotice: 'Received: an unfinished brass invitation',
          });
        }
        return finishResult(state, true, [ev], { dialogue: { speaker: null, text: 'The far light answers when the kitchen shutter is closed.' } });
      }
      if (choice === 'lamp_inspect') {
        if (onceDone(state, 'station:far-bank')) {
          return finishResult(state, false, [], { reason: 'You have already looked at the far bank. One light is enough.' });
        }
        markOnce(state, 'station:far-bank');
        return finishResult(state, true, [], { dialogue: { speaker: null, text: 'One glint repeats without any glass to explain it.' } });
      }
      if (choice === 'lamp_inspect_quiet') {
        return finishResult(state, true, [], { dialogue: { speaker: null, text: 'The shutter is closed. The far bank keeps its one light.' } });
      }
    }
    if (anchor === 'calibration') {
      if (choice === 'gauge_align') return openInteractionPanel(state, anchor, 'gauge_align', opts);
      if (choice === 'invariant_enter') return { ok: true, enterInvariant: true, events: [] };
      if (choice === 'vane_tune') return tuneCalibrationVane(state);
      if (choice === 'calibration_inspect') {
        return finishResult(state, true, [], { dialogue: { speaker: null, text: state.clues.calibration.tuned ? 'The mark is filled. Both mechanisms agree on one interval.' : 'Two brass gauges wait at the vane. The straight-cut gauge follows the rail that ends at the closed gate drawing; the curling-approach gauge follows the rail that bends toward these two brass marks.' } });
      }
    }
    if (choice === 'open_map') {
      if (!travelMapEarned(state)) return finishResult(state, false, [], { reason: 'Read the route board first.' });
      return { ok: true, openPanel: 'map', events: [] };
    }
    if (choice === 'shop_open') return { ok: true, openPanel: 'shop', events: [] };
    if (choice === 'frontier_open') return { ok: true, openPanel: 'frontier', events: [] };
    if (choice === 'small_stories_open') return { ok: true, openPanel: 'small_stories', events: [] };
    if (choice === 'beds_inspect') return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Four numbered squares. Each differs a little. Pick one, plant a seed, then water it once a day.' } });
  }

  // Drowned Ward
  if (region === 'ward') {
    if (anchor === 'bell' && state.story.II.cursor === 0 && ['bell_shutter', 'bell_tray', 'bell_arcade'].includes(choice)) {
      const method = choice.replace('bell_', '');
      state.mantle.fenChoice = method;
      state.residents.fen.state = 'guest';
      state.residents.fen.location = 'ward';
      state.residents.fen.active = true;
      state.residents.fen.trust = Math.max(1, state.residents.fen.trust);
      state.clues.people = [...new Set([...state.clues.people, 'fen'])];
      const done = complete(state, 'II1', method, { method });
      const ev = emit(state, 'bell_three_impacts', { method });
      return finishResult(state, true, [ev, ...(done.events || [])], {
        dialogue: { speaker: 'Fen', text: 'Fen hauls a neighbor’s things uphill. All three ways out stay open.' },
      });
    }
    if (anchor === 'ledge' && state.story.II.cursor === 1 && ['ledge_landing', 'ledge_window', 'ledge_outdoor', 'ledge_visitor'].includes(choice)) {
      const arrangement = choice.replace('ledge_', '');
      state.mantle.fenArrangement = arrangement;
      state.mantle.fenLandingBuilt = true;
      state.residents.fen.trust = Math.max(2, state.residents.fen.trust);
      if (arrangement !== 'visitor') state.residents.fen.state = 'resident';
      const done = complete(state, 'II2', arrangement, { arrangement });
      const ev = emit(state, 'four_doors', { arrangement });
      return finishResult(state, true, [ev, ...(done.events || [])], {
        dialogue: { speaker: null, text: arrangement === 'visitor' ? 'Fen tests the dry ledge, then brings a bright shell back.' : 'Fen tries each way out, then moves a lamp in and a cracked pot out.' },
      });
    }
    if (anchor === 'stones' && state.story.II.cursor === 2 &&
        ['stones_leave', 'stones_return', 'stones_exchange', 'stones_acknowledge'].includes(choice)) {
      const action = choice.replace('stones_', '');
      state.mantle.fenCountSeen = true;
      state.clues.pebbleAction = action;
      if (action === 'exchange') state.clues.twoStonePledge = true;
      const done = complete(state, 'II3', action, { pebbleAction: action });
      const ev = emit(state, 'stone_count', { pebbleAction: action });
      return finishResult(state, true, [ev, ...(done.events || [])], {
        dialogue: { speaker: null, text: action === 'exchange' ? 'Fen holds both black stones. Their ripples meet in one dark seam.' : action === 'acknowledge' ? 'Fen dips once without asking you to pick it up.' : 'One black stone stays by the water, counting the gap until you come back.' },
      });
    }
    if (anchor === 'liftDial' && state.story.I.cursor === 1 && choice === 'lift_align') {
      state.clues.liftedPin = true;
      state.clues.brassRubbing = true;
      state.residents.spindle.state = 'guest';
      state.residents.spindle.location = 'ward';
      state.residents.spindle.trust = Math.max(1, state.residents.spindle.trust);
      const done = complete(state, 'I2', 'aligned', { pin: true });
      const ev = emit(state, 'lift_pin', {});
      return finishResult(state, true, [ev, ...(done.events || [])], {
        dialogue: { speaker: 'Spindle', text: 'Painted over longer than we’ve held keys. You found it anyway.' },
      });
    }
    if (anchor === 'tray' && choice === 'ward_gather') {
      if (dayDone(state, 'ward:gather-day')) {
        return finishResult(state, false, [], { reason: 'The drift has already given what it will today. Come back tomorrow.' });
      }
      addItem(state, 'sand', 2); addItem(state, 'clay', 2);
      markDay(state, 'ward:gather-day');
      return finishResult(state, true, [emit(state, 'ward_gather', {})], { dialogue: { speaker: null, text: 'Two clean sand and two clay settle out of the drift.' } });
    }
    if (anchor === 'tray' && choice === 'ward_awl') {
      if (onceDone(state, 'ward:awl-knock')) {
        return finishResult(state, false, [], { reason: 'The velvet awl already knows this knock. It keeps to the warm vent.' });
      }
      markOnce(state, 'ward:awl-knock');
      const ev = emit(state, 'weighted_knock', {});
      return finishResult(state, true, [ev], { dialogue: { speaker: null, text: 'A loose tile rings. The velvet awl turns toward it and steps aside.' } });
    }
    if (anchor === 'tray' && choice === 'tray_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Loose tile, wet gravel and a velvet awl keeping its distance.' } });
    }
    if (anchor === 'stones' && choice === 'stones_count') {
      if (state.story.II.cursor < 3) return finishResult(state, false, [], { reason: 'Fen has not counted here yet.' });
      if (onceDone(state, 'ward:stones-count')) {
        return finishResult(state, false, [], { reason: 'You have already watched Fen count. The stones stay where they are.' });
      }
      markOnce(state, 'ward:stones-count');
      return finishResult(state, true, [emit(state, 'stone_count_watched', {})], { dialogue: { speaker: null, text: 'One stone for each passenger. Each hand finds its own on return.' } });
    }
    if (anchor === 'stones' && choice === 'crab_exchange') {
      if (state.story.II.cursor < 3) return finishResult(state, false, [], { reason: 'Fen has not counted the stones yet.' });
      if (onceDone(state, 'ward:crab-trade')) {
        return finishResult(state, false, [], { reason: 'The crab is done trading. It sits back under its mosaic with the shard.' });
      }
      if (!hasItem(state, 'glazed_shard')) {
        return finishResult(state, false, [], { reason: 'The crab only trades for a glazed tile shard. One may still lie in the station roof grate.' });
      }
      removeItem(state, 'glazed_shard', 1);
      state.inventory.washers += 2;
      markOnce(state, 'ward:crab-trade');
      return finishResult(state, true, [emit(state, 'crab_exchange', {})], { dialogue: { speaker: null, text: 'The crab swaps two stolen washers for the shard and taps a shell.' } });
    }
    if (anchor === 'stones' && (choice === 'stones_inspect' || choice === 'stones_wait')) {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: choice === 'stones_inspect' ? 'Black pebbles hold the count. A tile crab watches from the shallows.' : 'Black pebbles wait beside the water. Fen will come to count them.' } });
    }
    if (choice === 'bell_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'The chipped glass tongue rings the same interval, one chip short of whole.' } });
    }
    if (choice === 'ledge_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'A lamp, three exits and one small object Fen moved in themselves.' } });
    }
    if (choice === 'lift_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'The dial turns a second groove. Cloth or borrowed glass sits in the seat.' } });
    }
    if (choice === 'open_map') {
      if (!travelMapEarned(state)) return finishResult(state, false, [], { reason: 'Read the route board first.' });
      return { ok: true, openPanel: 'map', events: [] };
    }
    return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Blue water moves light across the soffit. Something answers the wall.' } });
  }

  // Saffron Canopy
  if (region === 'canopy') {
    if (anchor === 'prints' && state.story.III.cursor === 0 && choice === 'prints_match') {
      state.migration.provisionalPlan = 'pending';
      state.clues.migrationPrints = true;
      state.clues.shellStainObservation = true;
      state.residents.rill.state = 'guest';
      state.residents.rill.location = 'canopy';
      state.residents.rill.trust = Math.max(1, state.residents.rill.trust);
      const done = complete(state, 'III1', 'matched', { prints: 3 });
      const evs = [emit(state, 'bridle_lifts', {}), emit(state, 'shell_stain_observed', {})];
      return finishResult(state, true, [...evs, ...(done.events || [])], {
        dialogue: { speaker: 'Rill', text: 'See the stained shells? The water came this high when I was small.' },
      });
    }
    if (anchor === 'bridle' && choice === 'bridle_ride') {
      if (onceDone(state, 'canopy:bridle-ride')) {
        return finishResult(state, false, [], { reason: 'The Bridle has already carried you across.' });
      }
      if (state.story.III.cursor < 1) {
        return finishResult(state, false, [], { reason: 'The bridge is still shy of you. Watch it first.' });
      }
      markOnce(state, 'canopy:bridle-ride');
      return finishResult(state, true, [emit(state, 'sailback_ride', {})], { dialogue: { speaker: null, text: 'The living bridge lowers its back and carries you across.' } });
    }
    if (anchor === 'fence' && state.story.III.cursor === 1 && ['fence_ramp', 'fence_panel', 'fence_reed', 'fence_wait', 'fence_rescue'].includes(choice)) {
      const fenceChoice = choice.replace('fence_', '');
      state.migration.fenceChoice = fenceChoice;
      state.migration.routeTested = true;
      const evs = [emit(state, 'fence_route_tested', { fenceChoice })];
      if (fenceChoice !== 'wait') evs.push(emit(state, 'family_through', { fenceChoice }));
      const done = complete(state, 'III2', fenceChoice, { fenceChoice });
      return finishResult(state, true, [...evs, ...(done.events || [])], {
        dialogue: { speaker: null, text: fenceChoice === 'rescue' ? 'A leaf boat clears the low ramp. One juvenile turns back to the herd.' : 'A leaf boat rides the tested route. No parent is hurt.' },
      });
    }
    if (anchor === 'winch' && state.story.III.cursor === 2 && ['winch_raised', 'winch_seasonal', 'winch_ferry', 'winch_standBack'].includes(choice)) {
      const plan = choice.replace('winch_', '');
      state.migration.plan = plan;
      state.migration.provisionalPlan = plan;
      state.migration.announced = true;
      state.migration.active = plan !== 'standBack';
      state.migration.progress = 0;
      state.migration.duration = 42;
      const done = complete(state, 'III3', plan, { plan });
      const ev = emit(state, 'migration_plan', { plan });
      return finishResult(state, true, [ev, ...(done.events || [])], {
        dialogue: { speaker: null, text: plan === 'raised' ? 'The model girder lifts. The real winch answers: a clear path.' : plan === 'seasonal' ? 'A small gate closes the model trail outside the clear interval.' : plan === 'ferry' ? 'Reed floats gather in the model channel. The rail line stays empty.' : 'You leave the winch. The model’s family turns inland by itself.' },
      });
    }
    if ((anchor === 'shelter' || anchor === 'refuge') && choice === 'migration_wait') {
      state.player.sheltered = true;
      const remaining = Math.max(0, state.migration.duration - state.migration.progress);
      const tick = tickWorld(state, remaining, { migrationAllowed: true });
      return finishResult(state, true, tick.events, { dialogue: { speaker: null, text: state.migration.outcome === 'survived' ? 'Bodies move past like a soft train. The last small footstep lingers.' : state.migration.outcome === 'lateRescue' ? 'The main herd takes the inland pass. One juvenile turns at the sound of boots.' : 'The crossing leaves only empty impressions in the mud.' } });
    }
    if (anchor === 'report' && state.story.III.cursor === 4 && ['report_count', 'report_return', 'report_companion', 'report_baskets'].includes(choice)) {
      const mode = choice.replace('report_', '');
      state.migration.count = mode;
      state.migration.visitorChoice = mode;
      state.migration.herbBloomed = state.migration.outcome !== 'missed';
      if (mode === 'count') {
        state.clues.filmTones = [...new Set([...(state.clues.filmTones || []), 'counted'])];
      }
      const evs = [emit(state, 'migration_report', { mode, outcome: state.migration.outcome })];
      if (mode === 'count') evs.push(emit(state, 'migration_count_quiet', {}));
      if (mode === 'return' || state.migration.outcome === 'lateRescue') evs.push(emit(state, 'rear_guard_return', {}));
      const done = complete(state, 'III5', mode, { mode, outcome: state.migration.outcome });
      return finishResult(state, true, [...evs, ...(done.events || [])], {
        dialogue: { speaker: null, text: 'The map shows real footprints, empty rooms, and a flower where they rested.' },
      });
    }
    if (anchor === 'rill' && choice === 'rill_weather') {
      if (dayDone(state, 'canopy:rill-weather-day')) {
        return finishResult(state, false, [], { reason: 'Rill has already given today’s forecast. The dough is still rising.' });
      }
      markDay(state, 'canopy:rill-weather-day');
      state.residents.rill.trust = Math.max(2, state.residents.rill.trust);
      return finishResult(state, true, [emit(state, 'rill_forecast', {})], { dialogue: { speaker: 'Rill', text: 'If the dough rises before the spoons go in, bring your laundry down.' } });
    }
    if (anchor === 'rill' && choice === 'moth_shelter') {
      if (onceDone(state, 'canopy:moth-shelter')) {
        return finishResult(state, false, [], { reason: 'The mirror moth is already folded asleep beside the lamp.' });
      }
      markOnce(state, 'canopy:moth-shelter');
      return finishResult(state, true, [emit(state, 'moth_shelter', {})], { dialogue: { speaker: null, text: 'Two silver heads flash twice, fold into one letter and sleep beside the lamp.' } });
    }
    if (anchor === 'rill' && choice === 'rill_chat') {
      return finishResult(state, true, [], { dialogue: { speaker: 'Rill', text: 'Dough likes a steady warm and a little patience. So do most things.' } });
    }
    if (anchor === 'bridle' && choice === 'bridle_watch') {
      if (onceDone(state, 'canopy:bridle-watch')) {
        return finishResult(state, false, [], { reason: 'You have already watched the bridge wake.' });
      }
      markOnce(state, 'canopy:bridle-watch');
      return finishResult(state, true, [emit(state, 'bridle_watched', {})], { dialogue: { speaker: null, text: 'A ripple of tiny feet crosses the bark before the enormous back lifts.' } });
    }
    if (anchor === 'bridle' && choice === 'bridle_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'The fronds rest. Every false foot taps once in a while.' } });
    }
    if (choice === 'prints_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Three layers of moss prints overlap. The oldest are the deepest.' } });
    }
    if (choice === 'fence_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'A leaf boat’s dry track still crosses. Every post has been mended.' } });
    }
    if (choice === 'winch_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'The model girder lowers when the piston turns. The counterweight waits its half.' } });
    }
    if (choice === 'refuge_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'A dry hollow above the crossing. Ropes and old leaves keep the rain out.' } });
    }
    if (choice === 'report_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Clay pages hold the pressure of many feet, counted low and left to dry.' } });
    }
    return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Leaf backs turn violet. Above, a hundred tiny feet step together.' } });
  }

  // Lungworks
  if (region === 'lungworks') {
    if (choice === 'mine_borrow') {
      state.lungworks.toolsBorrowed = true;
      state.tools.pickBorrowed = true;
      state.tools.loaned = [...new Set([...state.tools.loaned, 'pick.lungworks'])];
      state.tools.owned = [...new Set([...state.tools.owned, 'pick', 'hook'])];
      state.tools.discovered = [...new Set([...state.tools.discovered, 'pick', 'hook'])];
      return finishResult(state, true, [emit(state, 'mine_tools_borrowed', {})], { dialogue: { speaker: null, text: 'A looped pick, a lamp and an air bladder. Keep them till the bell.' } });
    }
    if (choice === 'mine_strike') {
      if (state.lungworks.oreFractured) {
        return finishResult(state, false, [], { reason: 'The seam is already split. The diagram glows in the fracture.' });
      }
      const sequence = state.calendar.activeSeconds % 22;
      const gust = sequence >= 10 && sequence < 15;
      if (gust) {
        state.lungworks.ventGustsSurvived += 1;
        const evs = [emit(state, 'mine_gust_warning', { sequence, survived: state.lungworks.ventGustsSurvived })];
        if (state.lungworks.ventGustsSurvived >= 3) evs.push(emit(state, 'three_gust_gates', {}));
        return finishResult(state, false, evs, { reason: 'Vent exhaling: vanes flat. Step into a niche and wait.', dialogue: { speaker: null, text: 'The vanes flatten. Loose gravel lifts sideways. You wait instead of striking.' } });
      }
      state.lungworks.oreStrikes += 1;
      const clean = sequence >= 15 || sequence < 7;
      if (state.lungworks.oreStrikes >= 2) {
        state.lungworks.oreFractured = true;
        state.lungworks.bestStrike = clean;
        const evs = [emit(state, 'ore_fractured', { best: clean })];
        if (clean) evs.push(emit(state, 'best_strike', {}));
        return finishResult(state, true, evs, { dialogue: { speaker: null, text: 'The thin side splits. Gold runs past the contact; a diagram glows.' } });
      }
      return finishResult(state, true, [emit(state, 'ore_strike', { first: true, clean })], { dialogue: { speaker: null, text: 'A pale line turns gold. One more clean strike will break the seam.' } });
    }
    if (choice?.startsWith('vent_cycle_')) {
      const key = choice.slice(-1);
      if (!['a', 'b', 'c'].includes(key)) return finishResult(state, false, [], { reason: 'Unknown vane.' });
      if (state.home.utilities.heat) {
        return finishResult(state, false, [], { reason: 'All three vanes already turn toward the warm pipe.' });
      }
      if (state.lungworks.bypass[key]) {
        return finishResult(state, false, [], { reason: `Vane ${key.toUpperCase()} already points to the warm pipe.` });
      }
      state.lungworks.bypass[key] = true;
      const evs = [emit(state, 'vent_bypass_turned', { key })];
      if (state.lungworks.bypass.a && state.lungworks.bypass.b && state.lungworks.bypass.c) {
        state.lungworks.heatRestored = true;
        state.home.utilities.heat = true;
        evs.push(emit(state, 'heat_restored', {}));
      }
      return finishResult(state, true, evs, { dialogue: { speaker: null, text: state.home.utilities.heat ? 'Warm air turns through all three vanes and runs under the station beds.' : `Vane ${key.toUpperCase()} turns toward the warm pipe.` } });
    }
    if (choice === 'take_rubbing') {
      if (!state.lungworks.oreFractured) return finishResult(state, false, [], { reason: 'Break the ore to see the diagram inside.' });
      if (state.lungworks.rubbingTaken) {
        return finishResult(state, false, [], { reason: 'The rubbing is already folded in your satchel.' });
      }
      state.lungworks.rubbingTaken = true;
      if (!state.clues.drawings.includes('rubbing')) state.clues.drawings.push('rubbing');
      return finishResult(state, true, [emit(state, 'rubbing_taken', {})], { dialogue: { speaker: null, text: 'Charcoal rubs two contacts and a curved approach.' } });
    }
    if (choice === 'rubbing_taken_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Two contacts, a closed gate and a curved approach in charcoal.' } });
    }
    if (choice === 'coin_sky') {
      if (!state.lungworks.oreFractured) return finishResult(state, false, [], { reason: 'The chimney opens above the unbroken seam.' });
      if (onceDone(state, 'lungworks:coin-sky')) {
        return finishResult(state, false, [], { reason: 'You have already looked up the hollow chimney. The sky stays small and bright.' });
      }
      markOnce(state, 'lungworks:coin-sky');
      return finishResult(state, true, [emit(state, 'coin_sky', {})], { dialogue: { speaker: null, text: 'The sky is no bigger than a coin. A thin cloud crosses it.' } });
    }
    if (choice === 'drum_recover') {
      if (state.lungworks.drumRecovered) {
        return finishResult(state, false, [], { reason: 'The survey drum is already open in its niche.' });
      }
      state.lungworks.drumRecovered = true;
      state.home.surveyDrum = true;
      return finishResult(state, true, [emit(state, 'survey_drum_recovered', {})], { dialogue: { speaker: null, text: 'A folding table and plot stencil. Three terraces open.' } });
    }
    if (choice === 'table_recover') {
      if (state.lungworks.tableRecovered) {
        return finishResult(state, false, [], { reason: 'The assembly table is already unfolded.' });
      }
      if (!state.lungworks.drumRecovered) return finishResult(state, false, [], { reason: 'Recover the survey drum first.' });
      state.lungworks.tableRecovered = true;
      state.home.assemblyTable = true;
      return finishResult(state, true, [emit(state, 'assembly_table_ready', {})], { dialogue: { speaker: null, text: 'The table snaps level. Four ropes and a brace stay on loan.' } });
    }
    if (choice?.startsWith('entry_') && state.story.II.cursor === 4 && ['entry_resident', 'entry_shared', 'entry_traveling'].includes(choice)) {
      const custody = choice.replace('entry_', '');
      state.mantle.custody = custody;
      const done = complete(state, 'II5', custody, { custody });
      const ev = emit(state, 'entry_rights_set', { custody });
      return finishResult(state, true, [ev, ...(done.events || [])], {
        dialogue: { speaker: null, text: custody === 'traveling' ? 'A toothless loop key. It opens any participating household.' : custody === 'shared' ? 'The key hangs at the ferry shelter for anyone arriving cold.' : 'One resident gets a key that floats on an invitation offcut.' },
      });
    }
    if (choice === 'service_pavilion' && state.home.phase >= 3 && !state.home.publicService) {
      state.home.structures.push({ id: `built.${Date.now().toString(36)}`, planId: 'pavilion', x: -5, z: -2, rotation: 0, active: true, loaned: true, builtDay: state.calendar.day });
      state.home.publicService = 'pavilion';
      state.home.servicesActive = [...new Set([...state.home.servicesActive, 'pavilion'])];
      state.home.loanRegistry.pavilion = { rope: 4, brace: 1, reclaimable: true };
      return finishResult(state, true, [emit(state, 'public_service', { service: 'pavilion' }), emit(state, 'resident_project', { project: 'pavilion' })], { dialogue: { speaker: null, text: 'A roof rises on loan ropes. It seats travelers, no residents needed.' } });
    }
    if (choice === 'mine_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Violet stone, a gold arc and more ore waiting below the split.' } });
    }
    if (choice === 'rubbing_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'The seam is whole. The diagram stays locked inside the ore.' } });
    }
    if (choice === 'drum_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'The stencil snaps to 0.625 m on three linked terraces. The drum is empty and dry.' } });
    }
    if (choice === 'heat_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Warm air runs under the beds and on to the archive pump.' } });
    }
    return finishResult(state, true, [], { dialogue: { speaker: null, text: 'The Lungworks breathes in. Three small vanes on the wall answer it.' } });
  }

  // Salt Cathedral
  if (region === 'salt') {
    if (choice === 'mosaic_solve') {
      if (state.salt.mosaicComplete) {
        return finishResult(state, false, [], { reason: 'The swimmer is already whole in the deep end.' });
      }
      state.salt.mosaicComplete = true;
      return finishResult(state, true, [emit(state, 'mosaic_swimmer', {})], { dialogue: { speaker: null, text: 'Fired tiles click into a swimmer. One arm reaches too far.' } });
    }
    if (choice === 'mosaic_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'From across the pool, the swimmer takes a human proportion.' } });
    }
    if (choice === 'echo_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'A shell catches a slow line of brine. The right arch keeps its echo.' } });
    }
    if (choice?.startsWith('echo_')) {
      if (state.salt.echoSolved) {
        return finishResult(state, false, [], { reason: 'The right arch already answered. A shell holds the brine.' });
      }
      const arch = choice.replace('echo_', '');
      if (arch !== 'right') {
        return finishResult(state, false, [emit(state, 'echo_wrong_arch', { arch })], { reason: 'Too early. Watch the luminous mark beside the arches.', dialogue: { speaker: null, text: 'The first return is loud. The second comes too soon.' } });
      }
      state.salt.echoSolved = true;
      state.clues.echoArch = 'right';
      return finishResult(state, true, [emit(state, 'echo_arch', { arch: 'right' })], { dialogue: { speaker: null, text: 'A second echo returns. A shell beneath catches brine.' } });
    }
    if (choice === 'negative_develop') {
      if (state.salt.negativeDeveloped) {
        return finishResult(state, false, [], { reason: 'The glass negative is already developed.' });
      }
      if (!state.salt.echoSolved) {
        return finishResult(state, false, [], { reason: 'It needs brine from the correct echo arch.' });
      }
      state.salt.negativeDeveloped = true;
      if (!state.clues.drawings.includes('negative')) state.clues.drawings.push('negative');
      const evs = [emit(state, 'negative_developed', {})];
      evs.push(...unlockRegion(state, 'orchard', 'salt high path'));
      return finishResult(state, true, evs, { dialogue: { speaker: null, text: 'The brine clears a glass negative: a gate, daylight, one unnamed passenger.' } });
    }
    if (choice === 'negative_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: state.salt.negativeDeveloped ? 'The two contacts match the station bench.' : 'It needs brine from the correct echo arch.' } });
    }
    if (choice === 'salt_chair') {
      if (state.salt.chairInspected) {
        return finishResult(state, false, [], { reason: 'You have already counted both rows and the repaired eleventh seat.' });
      }
      state.salt.chairInspected = true;
      return finishResult(state, true, [emit(state, 'chair_eleven', {})], { dialogue: { speaker: null, text: 'Ten seats face the north wall. An eleventh lies sideways, foot repaired.' } });
    }
    if (choice === 'salt_chair_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Eleven seats. One has a darker foot.' } });
    }
    if (choice === 'salt_bench_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'An outward boot scrape points away from the gate.' } });
    }
    return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Salt light crosses the dry pool. Tiny pink fans turn without wind.' } });
  }

  // Red Orchard
  if (region === 'orchard') {
    if (choice === 'casts_fit') {
      if (state.story.IV.cursor !== 0) {
        return finishResult(state, false, [], { reason: 'All three casts already fit. The spoon rests in the first hollow.' });
      }
      state.inventory.archive.casts = Math.min(3, state.inventory.archive.casts + 1);
      const evs = [emit(state, 'cast_fitted', { count: state.inventory.archive.casts })];
      if (state.inventory.archive.casts >= 3) {
        state.inventory.archive.last_bell_bulb = 'last_bell.bulb.01';
        state.inventory.archive.last_bell_state = 'tuning';
        evs.push(emit(state, 'three_casts', {}));
        const done = complete(state, 'IV1', 'bulb_recovered', { casts: 3 });
        return finishResult(state, true, [...evs, ...(done.events || [])], {
          dialogue: { speaker: 'Sedge', text: 'A patient spoon, then. Hold the Last Bell here, in the old light.' },
        });
      }
      return finishResult(state, true, evs, { dialogue: { speaker: null, text: `${state.inventory.archive.casts} of 3 casts fit. The next tray has no match.` } });
    }
    if (choice === 'tuner_open') return openInteractionPanel(state, anchor, 'tuner_open', opts);
    if (choice === 'tuner_inspect') {
      const bloomed = state.inventory.archive.last_bell_bulb === 'last_bell.bloom.01' || state.inventory.archive.last_bell_state === 'bloom_open';
      return finishResult(state, true, [], { dialogue: { speaker: null, text: bloomed ? 'One white tongue unrolls beyond Purl’s arms.' : 'The spring is still set for the dark hours.' } });
    }
    if (['field_brush', 'field_moth', 'field_slide'].includes(choice)) {
      const test = choice.replace('field_', '');
      if (state.orchard.fieldTests.includes(test)) {
        return finishResult(state, false, [], { reason: 'That test is already written on the bench slate.' });
      }
      if (state.story.IV.cursor === 2) {
        state.orchard.fieldTests.push(test);
        const evs = [emit(state, 'field_test', { test })];
        if (state.orchard.fieldTests.length >= 2) {
          const done = complete(state, 'IV3', state.orchard.fieldTests.join('+'), { tests: [...state.orchard.fieldTests] });
          const infer = emit(state, 'pollination_inferred', { tests: [...state.orchard.fieldTests] });
          return finishResult(state, true, [...evs, infer, ...(done.events || [])], {
            dialogue: { speaker: null, text: 'Pollen sets no fruit. The moth can’t reach the throat. No perfect cross exists.' },
          });
        }
        const line = test === 'brush' ? 'The brush gathers pale dust. The petals simply let it fall.' : test === 'moth' ? 'The moth reaches the lip and no farther. It leaves safely.' : 'The newest pollen matches the old slide. Every clone fails the same way.';
        return finishResult(state, true, evs, { dialogue: { speaker: null, text: line } });
      }
    }
    if (choice === 'drawer_open_archive' && state.story.IV.cursor === 3) {
      state.orchard.bedDrawerOpened += 1;
      state.inventory.archive.drawersOpened = state.orchard.bedDrawerOpened;
      const evs = [emit(state, 'archive_drawer_opened', { count: state.orchard.bedDrawerOpened })];
      if (state.orchard.bedDrawerOpened >= 2) {
        const done = complete(state, 'IV4', 'opened', { drawers: state.orchard.bedDrawerOpened });
        const line = state.orchard.sedgePresent ? 'I kept thinking I had another drawer.' : 'The hand that opened the first drawer closes the last one very carefully.';
        return finishResult(state, true, [...evs, ...(done.events || [])], { dialogue: { speaker: state.orchard.sedgePresent ? 'Sedge' : null, text: line, silence: true } });
      }
      return finishResult(state, true, evs, { dialogue: { speaker: null, text: 'A small drawer: three sterile labels marked like the Last Bell. Nothing living.' } });
    }
    if (choice?.startsWith('bulb_') && state.story.IV.cursor === 4 && ['bulb_tend', 'bulb_press', 'bulb_plant'].includes(choice)) {
      const disposition = choice.replace('bulb_', '');
      state.orchard.disposition = disposition === 'plant' ? 'plantElsewhere' : disposition;
      state.inventory.archive.last_bell_state = disposition === 'tend' ? 'living' : disposition === 'press' ? 'pressed' : 'planted_elsewhere';
      state.orchard.displayChoices.push(state.orchard.disposition);
      const evs = [emit(state, 'last_bell_choice', { disposition: state.orchard.disposition })];
      if (disposition === 'press') evs.push(emit(state, 'archive_sprout', { ordinary: true }));
      const done = complete(state, 'IV5', state.orchard.disposition, { disposition: state.orchard.disposition });
      return finishResult(state, true, [...evs, ...(done.events || [])], {
        dialogue: { speaker: null, text: disposition === 'tend' ? 'You leave the bulb in its pot. A lamp and can wait for tomorrow.' : disposition === 'press' ? 'The bloom is pressed flat. The room keeps its silence.' : 'An ordinary seed goes in. The Last Bell’s outline stays empty.' },
      });
    }
    if (choice === 'stand_visit') {
      if (onceDone(state, 'orchard:stand-return')) {
        return finishResult(state, false, [], { reason: 'You have already returned to the stand. What you chose is growing there now.' });
      }
      if (state.calendar.day > (state.story.IV.scenes.IV5?.day || state.calendar.day)) {
        markOnce(state, 'orchard:stand-return');
        return finishResult(state, true, [emit(state, 'return_to_stand', { disposition: state.orchard.disposition })], { dialogue: { speaker: null, text: 'By morning the stand shows your choice. The left side stayed dark.' } });
      }
      // The day of the choice reads once; the later-morning return above has its own line.
      if (onceDone(state, 'orchard:stand-visit-day')) {
        return finishResult(state, false, [], { reason: 'The pot and the empty outline are just as you left them. Come back in the morning.' });
      }
      markOnce(state, 'orchard:stand-visit-day');
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'The pot and the empty outline remain exactly where you left them.' } });
    }
    if (choice === 'stand_inspect_after' || choice === 'stand_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: choice === 'stand_inspect_after' ? 'A lived-in pot, a lamp and the shape of one choice.' : 'A pot, a lamp, a space the size of one bloom.' } });
    }
    if (choice === 'casts_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Three mouths fit the trays. The fourth hollow has no match in the rack.' } });
    }
    if (choice === 'field_bench_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Brush dust, a glass slide and one missing curve pressed in clay.' } });
    }
    if (choice === 'archive_drawer_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Hundreds of lids, each a slightly different mouth, every drawer shut.' } });
    }
  }

  // Weather Engine
  if (region === 'engine') {
    if (choice === 'model_open') {
      state.engine.modelOpened = true;
      return openInteractionPanel(state, anchor, 'model_open', opts);
    }
    if (choice === 'summit_model_confirm') {
      if (state.engine.waterPreviewConfirmed) {
        return finishResult(state, false, [], { reason: 'The valley model is already set for the summit. Move it again to change the policy.' });
      }
      state.engine.waterPreviewConfirmed = true;
      return finishResult(state, true, [emit(state, 'water_policy_previewed', { policy: state.engine.waterPolicy })]);
    }
    if (choice === 'oru_pulse' && state.story.V.cursor === 2) return openInteractionPanel(state, anchor, 'oru_pulse', opts);
    if (choice === 'oru_watch' && state.story.V.cursor === 2) {
      state.clues.oruWatched = true;
      const done = complete(state, 'V3', 'watched', {});
      return finishResult(state, true, [emit(state, 'oru_watched', {}), ...(done.events || [])], { dialogue: { speaker: null, text: 'You send nothing. The far filaments keep their shade.' } });
    }
    if (choice === 'mode_lens') {
      state.engine.lensSet = true; state.engine.irrigationSet = false; state.engine.manualShutters = false;
      return finishResult(state, true, [emit(state, 'aperture_mode', { mode: 'lens' })], { dialogue: { speaker: null, text: 'The brass aperture seats in the far lens. A clear line opens across the water.' } });
    }
    if (choice === 'mode_irrigation') {
      state.engine.irrigationSet = true; state.engine.lensSet = false; state.engine.manualShutters = false;
      return finishResult(state, true, [emit(state, 'aperture_mode', { mode: 'irrigation' })], { dialogue: { speaker: null, text: 'A bright channel turns to the orchard. The lens line is lost.' } });
    }
    if (choice === 'mode_manual') {
      state.engine.manualShutters = true; state.engine.lensSet = false; state.engine.irrigationSet = false;
      return finishResult(state, true, [emit(state, 'aperture_mode', { mode: 'manual' })], { dialogue: { speaker: null, text: 'Two shutters can now be opened by hand for each crossing.' } });
    }
    if (choice === 'raise_screen') {
      state.engine.sideScreenRaised = !state.engine.sideScreenRaised;
      return finishResult(state, true, [emit(state, 'side_screen', { raised: state.engine.sideScreenRaised })], { dialogue: { speaker: null, text: state.engine.sideScreenRaised ? 'The side screen rises. Oru has a sightline.' : 'The side screen folds down.' } });
    }
    if (choice === 'practice_lens') {
      if (state.engine.oruPractice) return finishResult(state, false, [], { reason: 'The practiced reply is already ready.' });
      if (!state.clues.oruLearned || !state.engine.lensSet) return { ok: false, reason: 'The practiced reply needs Oru’s learned pattern and a clear far lens.' };
      state.engine.oruPractice = true;
      return finishResult(state, true, [emit(state, 'oru_practice', {})], { dialogue: { speaker: null, text: 'The far grass answers once, with the same pause.' } });
    }
    if (choice?.startsWith('gallery_') && state.story.V.cursor === 3 && ['gallery_lens', 'gallery_irrigation', 'gallery_manual'].includes(choice)) {
      const mode = choice.replace('gallery_', '');
      state.clues.galleryChoice = mode;
      state.clues.farChairVisited = true;
      state.clues.envelopeSetDown = true;
      if (mode === 'lens') state.engine.lensSet = true;
      if (mode === 'irrigation') state.engine.irrigationSet = true;
      if (mode === 'manual') state.engine.manualShutters = true;
      const done = complete(state, 'V4', mode, { mode });
      const evs = [emit(state, 'gallery_envelope', { mode })];
      evs.push(...unlockRegion(state, 'sound', 'far landing repair'));
      evs.push(...unlockRegion(state, 'northIce', 'calibrated sea route'));
      evs.push(...unlockRegion(state, 'southCoast', 'calibrated land route'));
      return finishResult(state, true, [...evs, ...(done.events || [])], {
        dialogue: { speaker: null, text: mode === 'lens' ? 'The envelope sits under the far rocking chair. The aperture is a clear lens.' : mode === 'irrigation' ? 'The aperture feeds orchard irrigation. Raise the side screen first.' : 'Far shutters stay manual: one deliberate opening per crossing.' },
      });
    }
    if (choice === 'train_inspectors') {
      if (state.engine.graduationNear && state.engine.graduationFar) {
        return finishResult(state, false, [], { reason: 'Both inspectors are already trained and on the line.' });
      }
      if (!state.home.servicesActive.includes('school')) {
        return finishResult(state, false, [], { reason: 'A School of repairs must be active.' });
      }
      state.engine.graduationNear = true;
      state.engine.graduationFar = true;
      return finishResult(state, true, [emit(state, 'inspectors_trained', { near: true, far: true })], { dialogue: { speaker: null, text: 'Two graduates pass the practice line and send back a clear flag.' } });
    }
    if (choice === 'inspectors_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Two graduates test both ends of the line and send back a clear flag.' } });
    }
    if (choice === 'gallery_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Salt dust spares one arm of the far chair.' } });
    }
    if (choice === 'gallery_inspect_empty') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'A maintenance lift offers a safer way up to the far gallery.' } });
    }
    if (choice === 'oru_watch_visit') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'One patch of shade follows the roots, always a breath behind the flag.' } });
    }
    if (choice === 'return_final_evening') {
      if (!state.engine.lastEveningBegun || state.engine.finalCommitted) {
        return finishResult(state, false, [], { reason: 'The last evening is not waiting to be resumed.' });
      }
      state.player.region = 'station';
      state.player.x = -1.8;
      state.player.z = 2.4;
      state.player.sheltered = true;
      return finishResult(state, true, [emit(state, 'returned_for_last_evening', {})], {
        dialogue: { speaker: null, text: 'The platform waits just short of 18:12. The flag is ready.' },
        travelTo: 'station', finalEvening: true,
      });
    }
    if (anchor === 'invariantApproach' && choice === 'invariant_enter') {
      // The Weather Engine's painted rail interval is the second door into
      // the Invariant. The prompt "Follow the rail interval" is offered above
      // (see availableInteractions); without this branch it fell through to
      // "That action is not available here yet."
      if (!state.clues.apertureAligned) {
        return finishResult(state, false, [], { reason: 'Align both gauges at the station vane first.' });
      }
      return { ok: true, enterInvariant: true, events: [] };
    }
    if (choice === 'summit_preview') {
      return finishResult(state, false, [], { dialogue: { speaker: null, text: endingInvitationStatus(state).reason } });
    }
    if (choice === 'summit_open') return openInteractionPanel(state, anchor, 'summit_open', opts);
  }

  // Optional frontier
  if (region === 'sound') {
    if (choice === 'sound_moor' || choice === 'sound_observe') {
      const key = choice === 'sound_moor' ? 'sound:moor' : 'sound:observe';
      if (state.frontier.soundOutcome || onceDone(state, key)) {
        return finishResult(state, false, [], { reason: 'The reef has already shown you its fish. The next choice is still yours to make.' });
      }
      markOnce(state, key);
      state.frontier.soundFirstSeen = true;
      const seenLine = choice === 'sound_moor'
        ? 'Leaf fish move as one beneath the moored skiff, then scatter into the reef.'
        : 'Three pleated orange curtains open in order. Silver fish turn beneath them.';
      return finishResult(state, true, [emit(state, 'sound_observed', { choice })], { dialogue: { speaker: null, text: seenLine } });
    }
    if (choice === 'sound_protect' || choice === 'sound_shelter') {
      if (state.frontier.soundOutcome) {
        return finishResult(state, false, [], { reason: 'The reef has already answered. The choice is made.' });
      }
      state.frontier.soundOutcome = choice === 'sound_protect' ? 'protect_kelp' : 'shelter_juveniles';
      addIngredient(state, choice === 'sound_protect' ? 'kelp' : 'minnow', 1);
      return finishResult(state, true, [emit(state, choice === 'sound_protect' ? 'sound_kelp_protected' : 'sound_juvenile_shelter', {})], {
        dialogue: {
          speaker: null,
          text: choice === 'sound_protect'
            ? 'The line moves clear. A ribbon of kelp comes home for a pot of ferry cakes.'
            : 'The juveniles hide behind the curtain. A glass minnow comes home for the pan.',
        },
      });
    }
    if (choice === 'sound_drift') {
      if (state.frontier.soundOutcome) {
        return finishResult(state, false, [], { reason: 'The mooring is already free.' });
      }
      state.frontier.soundOutcome = 'drift';
      return finishResult(state, true, [emit(state, 'sound_drift', {})], { dialogue: { speaker: null, text: 'You wait. The tide frees the mooring without a single tap.' } });
    }
    if (choice === 'sound_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Three orange curtains breathe with the tide. The reef keeps its own record.' } });
    }
  }
  if (region === 'northIce') {
    if (choice === 'north_mark' || choice === 'north_guide' || choice === 'north_bypass') {
      if (state.frontier.northOutcome) {
        return finishResult(state, false, [], { reason: 'The divers have already found their opening.' });
      }
      state.frontier.northSafeLead = true;
      state.frontier.northOutcome = choice;
      const northLine = choice === 'north_mark'
        ? 'The marker swings clear. Two fan-eared divers surface and swim out.'
        : choice === 'north_guide'
          ? 'Two sharp knocks ring along the dark lane. The fan-eared divers follow the sound and surface.'
          : 'The low bypass opens. Both divers take the quiet lane and surface.';
      return finishResult(state, true, [emit(state, 'north_lead_safe', { method: choice })], { dialogue: { speaker: null, text: northLine } });
    }
    if (choice === 'north_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'Two fan-eared divers surface and breathe at a distance from the fixed mast.' } });
    }
  }
  if (region === 'southCoast') {
    if (choice === 'south_breakwind' || choice === 'south_tunnel' || choice === 'south_watch') {
      if (state.frontier.southOutcome) {
        return finishResult(state, false, [], { reason: 'The colony has already crossed. The path stays filled.' });
      }
      state.frontier.southPathFilled = true;
      state.frontier.southOutcome = choice;
      const southLine = choice === 'south_breakwind'
        ? 'The panel turns edge-on. Two diver colonies settle into the calm behind it.'
        : choice === 'south_tunnel'
          ? 'The low service tunnel opens. The colony files through out of the wind.'
          : 'A parent calls. A chick answers. The path between them fills.';
      return finishResult(state, true, [emit(state, 'south_return', { method: choice })], { dialogue: { speaker: null, text: southLine } });
    }
    if (choice === 'south_inspect') {
      return finishResult(state, true, [], { dialogue: { speaker: null, text: 'A parent calls. A chick answers. The path between them stays filled.' } });
    }
  }
  return finishResult(state, false, [], { reason: 'That action is not available here yet.' });
}

function pourCupOnPlant(state) {
  if (state.player.carrying !== 'cup') return { ok: false, reason: 'Pick up the cup by the station sign first.' };
  state.player.carrying = null;
  state.inventory.items.cup = 1;
  state.station.cupAtPlant = true;
  const r = applyRainToPlant(state, 'cup');
  const events = r.events.map((e) => emit(state, e.type, e));
  return finishResult(state, true, events, {
    dialogue: { speaker: null, text: r.first ? 'Warm water falls from the cup. Six leaves open around an amber light.' : 'The plant drinks again. The first opening remains the one you made first.' },
  });
}

// The first 18:12 is a small ceremony at the pole. The prompt route (banner or
// automatic notice) can only answer it when Purl is actually standing at the
// flag; the face-to-face interact at the flag anchor is always allowed.
function atFirstFlag(state) {
  const f = OPENING_TARGETS.flag;
  if (state.player.region !== 'station') return false;
  return Math.hypot(state.player.x - f.x, state.player.z - f.z) <= FLAG_REACH;
}

// Wait out the rest of the opening evening at the flag: no idle countdown.
function waitAtFlag(state) {
  if (state.calendar.signalPending) return { ok: false, reason: '18:12 is already here.' };
  const left = SIGNAL_MINUTE - state.calendar.minute;
  if (!(left > 0)) return { ok: false, reason: 'The clock has passed 18:12.' };
  const from = state.calendar.minute;
  const raw = addGameMinutes(state, left, calendarHooks(state));
  const events = raw.filter((e) => e.type === 'signal').map((e) => emit(state, 'signal_waited', { day: e.day, minute: e.minute, from }));
  autoProgress(state);
  return finishResult(state, true, events, {
    dialogue: { speaker: null, text: 'You wait by the pole. The clock reaches 18:12.' },
  });
}

function resolveSignal(state, action, options = {}) {
  if (!['raise', 'observe', 'decline'].includes(action)) return { ok: false, reason: 'Choose raise, observe or decline.' };
  if (!state.calendar.signalPending) return { ok: false, reason: 'The clock has not reached 18:12.' };
  const firstEvening = !state.station.firstEveningResolved;
  if (options.remote && firstEvening && !atFirstFlag(state)) {
    return { ok: false, reason: 'Walk to the red flag at 18:12.' };
  }
  state.calendar.signalPending = false;
  if (firstEvening) {
    state.station.firstGesture = action;
    state.station.firstEveningResolved = true;
  }
  state.calendar.opening = false;
  const evs = [];
  if (action === 'raise') evs.push(emit(state, 'flag_raised', { first: firstEvening, evening: state.calendar.day }));
  else if (action === 'observe') evs.push(emit(state, 'flag_observed', { first: firstEvening, evening: state.calendar.day }));
  else evs.push(emit(state, 'flag_declined', { first: firstEvening, evening: state.calendar.day }));
  if (firstEvening) {
    const done = complete(state, 'I1', action, { action });
    evs.push(...(done.events || []));
    const firstLine = action === 'raise' ? 'The flag lifts. Nothing moves across the cutting.' : action === 'observe' ? 'Purl’s hand hovers by the pole. Nothing answers.' : 'Purl leaves the cloth folded. The evening passes anyway.';
    return finishResult(state, true, evs, {
      dialogue: { speaker: null, text: `${firstLine} A single red fiber remains caught in the socket.` },
    });
  }
  const line = action === 'raise'
    ? 'The flag lifts again. The far bank stays quiet.'
    : action === 'observe'
      ? 'Purl watches the old minute pass without lifting the pole.'
      : 'The cloth stays folded. The clock ticks past 18:12 and 18:13.';
  return finishResult(state, true, evs, { dialogue: { speaker: null, text: line } });
}

function doSleep(state) {
  const res = sleepToMorning(state, calendarHooks(state));
  if (!res.ok) return res;
  const firstMorning = (state.calendar.sleeps || 0) === 0;
  state.calendar.sleeps += 1;
  state.player.sheltered = true;
  const ev = emit(state, 'slept', { day: state.calendar.day });
  const events = [ev, ...(res.events || []).filter((e) => e.type === 'signal').map((e) => emit(state, 'signal_while_resting', e))];
  autoProgress(state);
  // The day's rolled weather lives on the calendar (clock.js writes it at each
  // midnight); state.weather is only the day-one seed, so prefer the calendar.
  const weatherName = state.calendar.weather?.name || weatherForDay(state.seed, state.calendar.day).name;
  // The first morning is Ilex's introduction. The keeper of the warm ledger
  // greets Purl at the kettle stove by name and trade, before the pipe, the
  // pane or the shared bowl ever ask the player to know who Ilex is. The
  // field guide's Residents list reads lastSeenDay to mark them met.
  if (firstMorning && !state.residents.ilex.lastSeenDay) {
    state.residents.ilex.lastSeenDay = state.calendar.day;
    events.push(emit(state, 'ilex_met', { day: state.calendar.day }));
    return finishResult(state, true, events, {
      dialogue: { speaker: 'Ilex', text: `Morning, day ${state.calendar.day}. ${weatherName}. Ilex, keeper of the warm ledger. I mind the kettle; you mind the flag.` },
    });
  }
  return finishResult(state, true, events, { dialogue: { speaker: null, text: `Morning, day ${state.calendar.day}. ${weatherName}.` } });
}

function doWait(state, minutes) {
  const mins = Math.max(0, Math.min(24 * 60, Number(minutes) || 0));
  if (!state.player.sheltered) return { ok: false, reason: 'Time advance needs a dry shelter.' };
  const events = addGameMinutes(state, mins, calendarHooks(state));
  autoProgress(state);
  return finishResult(state, true, events.map((e) => emit(state, e.type, e)), {});
}

function travelTo(state, region) {
  if (!state.world.unlocked.includes(region)) return { ok: false, reason: 'No safe route to that district is open yet.' };
  state.player.region = region;
  state.player.x = 0;
  state.player.z = 2;
  state.player.yaw = 0;
  state.player.sheltered = region === 'station';
  state.world.visited = [...new Set([...state.world.visited, region])];
  const day = String(state.calendar.day);
  state.world.dayVisits[day] = [...new Set([...(state.world.dayVisits[day] || []), region])];
  const evs = [emit(state, 'traveled', { region })];
  if (region === 'station' && state.home.phase >= 2 &&
      (state.calendar.minute >= 20 * 60 || state.calendar.minute < 5 * 60)) {
    const anyoneHome = Object.values(state.residents).some((r) => r.state === 'resident');
    if (anyoneHome && !state.station.quietReturn) {
      state.station.quietReturn = true;
      evs.push(emit(state, 'quiet_return', {}));
    }
    if (anyoneHome && state.world.visited.length > 1 && !state.station.lamplitReturn) {
      state.station.lamplitReturn = true;
      evs.push(emit(state, 'lamplit_return', {}));
    }
  }
  if (region === 'frontier') state.frontier.returnedFrom = [...new Set([...state.frontier.returnedFrom, 'frontier'])];
  autoProgress(state);
  return finishResult(state, true, evs, {});
}

function calendarHooks(state) {
  return {
    minute(s, minutes = 1) {
      const events = [];
      // Hunger drains 40 per normal active day and never kills at home.
      const mode = MODES[s.mode] || MODES.wanderer;
      s.player.hunger = Math.max(0, s.player.hunger - (40 / 1440) * mode.hunger * minutes);
      if (s.player.hunger > 15) s.player.energy = Math.min(100, s.player.energy + (s.player.sheltered ? 0.12 : 0.03) * minutes);
      else s.player.energy = Math.max(0, s.player.energy - 0.02 * minutes);
      if (s.player.sheltered) s.player.exposure = Math.max(0, s.player.exposure - 10 * (minutes * calendarRate(s)));
      else {
        const weather = weatherAt(s);
        if (weather.id === 'downpour') s.player.exposure = Math.min(100, s.player.exposure + (100 / 60) * (minutes / calendarRate(s)) * mode.damage);
      }
      const ag = tickAgronomyMinute(s);
      events.push(...ag);
      if (s.orchard.tuning.tuned && s.orchard.tuning.startedMinute != null && !s.orchard.tuning.completed) {
        const elapsed = absoluteMinute(s.calendar) - s.orchard.tuning.startedMinute;
        if (elapsed >= 1440) {
          s.orchard.tuning.completed = true;
          s.inventory.archive.last_bell_bulb = 'last_bell.bloom.01';
          s.inventory.archive.last_bell_state = 'bloom_open';
          events.push({ type: 'bloom_open' });
          const done = completeScene(s, 'IV2', 'tuned', { darkHours: 24 });
          if (done.ok) events.push(...done.events.map((e) => emit(s, e.type, e)));
        }
      }
      return events;
    },
  };
}

export function tickWorld(state, activeSeconds, options = {}) {
  if (!(activeSeconds > 0) || !Number.isFinite(activeSeconds)) return { events: [] };
  const events = [];
  if (state.migration.active && options.migrationAllowed !== false) {
    state.migration.progress += activeSeconds;
    if (state.migration.progress >= state.migration.duration) {
      resolveMigrationOutcome(state, events);
    }
  }
  const raw = advanceActiveSeconds(state, activeSeconds, {
    ...calendarHooks(state),
    minute: (s, m) => calendarHooks(s).minute(s, m),
  });
  for (const e of raw) {
    if (e.type === 'signal') {
      events.push(e);
    } else if (['crop_ripe', 'plant_dormant', 'gift_bean_ripen', 'tank_full_from_rain', 'bloom_open', 'story_completed'].includes(e.type)) {
      events.push(emit(state, e.type, e));
    }
  }
  // If the player is elsewhere when the crossing finishes, the same event
  // resolves offscreen and leaves its real traces at home.
  if (state.migration.active && state.calendar.opening === false && !state.migration.outcome) {
    // natural tick continues above; the finish occurs on the later tick
  }
  autoProgress(state);
  const ach = evaluateAchievements(state);
  events.push(...ach.events);
  return { events, achievements: ach.newly };
}

function resolveMigrationOutcome(state, events = []) {
  const m = state.migration;
  if (m.outcome) return;
  let outcome = 'missed';
  if (m.plan === 'raised' || m.plan === 'seasonal' || m.plan === 'ferry') outcome = 'survived';
  else if (m.plan === 'standBack') outcome = 'lostNest';
  if (m.fenceChoice === 'rescue' && outcome !== 'survived') outcome = 'lateRescue';
  m.outcome = outcome;
  m.active = false;
  m.progress = m.duration;
  m.nestLost = outcome === 'lostNest' || outcome === 'missed';
  const ev = emit(state, 'migration_outcome', { outcome, plan: m.plan });
  events.push(ev);
  if (outcome === 'lateRescue') events.push(emit(state, 'rear_guard_return', {}));
  if (outcome === 'lostNest' && state.player.region !== 'canopy') {
    events.push(emit(state, 'migration_missed_offscreen', { outcome }));
  }
  if (state.story.III.cursor === 3) {
    const done = complete(state, 'III4', outcome, { outcome });
    if (done.ok) events.push(...done.events);
  }
}

export function autoProgress(state) {
  const s = state.station;
  const home = state.home;
  // Shelter and Home.
  if (s.kettleHeated) {
    if (state.story.I.cursor === 0) state.story.I.deferred = [...new Set([...state.story.I.deferred, 'I2-ready'])];
  }
  if (s.paneChoice !== 'none' && s.kettleHeated) {
    if (s.paneChoice !== 'none') state.home.repairedRoutes = [...new Set([...home.repairedRoutes, 'route.station'])]
  }
  const fertile = state.plots.filter((p) => p.everSupported).length;
  home.twoFertilePlots = fertile >= 2;
  if (!home.named && s.firstEveningResolved) {
    home.name = s.kettleHeated ? 'The Last Platform' : home.name;
  }
  const shared = home.sharedMeals + home.packedMeals > 0;
  const routeRepaired = home.repairedRoutes.includes('lift-glass') || home.repairedRoutes.includes('lift-cloth');
  if (home.phase < 2 && shared && home.twoFertilePlots && routeRepaired) {
    home.phase = 2;
    if (!home.name || home.name === 'The Unnamed Stop') home.name = 'The Last Platform';
    home.named = true;
    emit(state, 'home_phase_2', { phase: 2, name: home.name });
  }
  if (home.phase >= 2 && state.story.III.cursor >= 2 && home.utilities.gutter && home.utilities.heat && state.lungworks.drumRecovered && home.phase < 3) {
    home.phase = 3;
    emit(state, 'home_phase_3', { phase: 3 });
  }
  if (home.phase >= 2) {
    for (const plot of state.plots) plot.unlocked = true;
    state.residents.ilex.state = 'resident';
    state.residents.ilex.home = 'station';
    state.residents.ilex.active = true;
    if (state.story.II.cursor >= 2 && state.mantle.fenArrangement !== 'visitor') {
      state.residents.fen.state = 'resident';
      state.residents.fen.home = 'station';
      state.residents.fen.active = true;
    }
  }
  if (state.story.III.cursor >= 5) {
    state.residents.rill.state = 'resident';
    state.residents.rill.home = 'station';
    state.residents.rill.active = true;
  }
  if (state.story.IV.cursor >= 5 && state.orchard.disposition === 'tend') {
    state.residents.sedge.state = 'resident';
    state.residents.sedge.home = 'orchard';
    state.residents.sedge.active = true;
  }
  if (state.story.V.cursor >= 4) {
    state.residents.spindle.state = 'resident';
    state.residents.spindle.home = 'station';
    state.residents.spindle.active = true;
  }
  if (state.lungworks.drumRecovered && !state.lungworks.tableRecovered) {
    // Recovery makes the table available through the Lungworks anchor.
  }
  // Region gates.
  if (s.kettleHeated) {
    unlockRegion(state, 'ward', 'kettle lift route');
    unlockRegion(state, 'canopy', 'kettle hand tow');
  }
  if (state.story.II.cursor >= 1 || state.story.III.cursor >= 2) unlockRegion(state, 'lungworks', 'service approach');
  if (state.salt.echoSolved || state.story.III.cursor >= 4) unlockRegion(state, 'salt', 'Ward upper arcade');
  if (state.salt.negativeDeveloped || state.story.III.cursor >= 5) unlockRegion(state, 'orchard', 'high path');
  if (state.clues.apertureAligned || state.story.V.cursor >= 2) unlockRegion(state, 'engine', 'painted rail interval');
  if (state.story.V.cursor >= 4) {
    unlockRegion(state, 'sound', 'repaired far landing');
    unlockRegion(state, 'northIce', 'calibrated sea route');
    unlockRegion(state, 'southCoast', 'calibrated land route');
  }
  // Oru shade arrives the morning after the third exchange, during ordinary life.
  if (state.clues.oruLearned && state.clues.oruExchanges >= 3) {
    state.clues.oruShadeEarned = true;
    const exchangeDay = state.clues.oruExchangeDay || state.calendar.day;
    if (state.calendar.day > exchangeDay) state.clues.oruShadeSeen = true;
  }
  // Count people living at home.
  const residentCount = Object.values(state.residents).filter((r) => r.state === 'resident').length;
  home.inhabited = residentCount + 1;
  home.lampsLit = Math.max(home.lampsLit || 0, Math.min(home.inhabited, 1 + state.home.structures.length));
  home.servicesActive = home.structures.filter((b) => b.active && BUILDINGS[b.planId]?.service).map((b) => b.planId);
  if ((home.servicesActive.includes('raised_bridge') || home.servicesActive.includes('school')) &&
      state.residents.spindle.state === 'resident' &&
      !state.film.ledger.some((e) => e.type === 'courier_high_path')) {
    emit(state, 'courier_high_path', {});
  }
  if (state.story.V.cursor >= 4 && state.migration.herbBloomed) {
    // frontier routes remain revisitable after credits
  }
  state.engine.summitReady = endingInvitationStatus(state).ready;
  state.film.subtitle = state.film.subtitle || 'What We Watered';
}

function tuneCalibrationVane(state) {
  if (!state.invariant.completed) return { ok: false, reason: 'The Invariant minute has not completed.' };
  if (!(state.invariant.turnoverWitnessed || state.invariant.tactileTrace || state.invariant.comparedTick)) {
    return { ok: false, reason: 'Trace the sill, compare the sound, or witness turnover.' };
  }
  state.clues.calibration.markFilled = true;
  state.clues.calibration.supportsSet = true;
  state.clues.calibration.tuned = true;
  const evs = [emit(state, 'calibration_tuned', { loops: state.invariant.loops })];
  const done = complete(state, 'V2', 'tuned', {});
  evs.push(...(done.events || []));
  evs.push(...unlockRegion(state, 'engine', 'calibrated route'));
  return finishResult(state, true, evs, { dialogue: { speaker: null, text: 'The two supports agree on the filled mark. The room keeps time.' } });
}

function invariantCommand(state, action, payload) {
  if (action === 'compare_tick') {
    state.invariant.comparedTick = true;
    const ev = emit(state, 'invariant_tick_compared', { phaseTicks: state.invariant.phaseTicks });
    return finishResult(state, true, [ev], { dialogue: { speaker: null, text: 'The pressure sound and the station tick share one interval.' } });
  }
  if (action === 'tactile_trace') {
    state.invariant.tactileTrace = true;
    const ev = emit(state, 'invariant_tactile_trace', { phaseTicks: state.invariant.phaseTicks });
    return finishResult(state, true, [ev], { dialogue: { speaker: null, text: 'A raised trace under the sill marks sixty warm pulses and one return.' } });
  }
  if (action === 'leave') {
    state.invariant.exits = (state.invariant.exits || 0) + 1;
    const ev = emit(state, 'invariant_left', { phaseTicks: state.invariant.phaseTicks });
    return finishResult(state, true, [ev]);
  }
  if (action === 'complete') {
    // Called by the room controller only when the loop reaches the exact
    // half-open boundary; it never synthesizes an unwitnessed completion.
    state.invariant.turnoverWitnessed = true;
    state.invariant.completed = true;
    state.invariant.fullMinuteWitnessed = true;
    return finishResult(state, true, [emit(state, 'invariant_complete', { loop: state.invariant.loops })]);
  }
  return { ok: false, reason: 'Unknown Invariant action.' };
}

function openInteractionPanel(state, anchor, panel, options) {
  return { ok: true, panel, events: [], available: options };
}

// Panel submission receives the same ordinary command channel. Each payload
// is validated in the owning system before a fact is committed.
export function submitPanel(state, panel, payload = {}, context = {}) {
  if (panel === 'catch_tray') {
    // Informational panel: drawer_open already granted the keepsakes, so a
    // submit (or the Close button) only needs to close it cleanly.
    return { ok: true, events: [] };
  }
  if (panel === 'kettle_meal') {
    if (!state.station.kettleHeated) return { ok: false, reason: 'Heat the kettle first.' };
    if (state.station.mealCount === 0 || !state.film.ledger.some((e) => e.type === 'first_kettle_bowl')) {
      state.station.recipesServed.warm_broth = Math.max(1, state.station.recipesServed.warm_broth || 0);
      state.station.mealCount += 1;
      state.home.sharedMeals += 1;
      state.residents.ilex.trust = Math.max(2, state.residents.ilex.trust);
      const evs = [emit(state, 'first_kettle_bowl', { speaker: 'Ilex', line: 'Well. Here today.' }), emit(state, 'shared_meal_two', { recipeId: 'warm_broth' })];
      return finishResult(state, true, evs, { dialogue: { speaker: 'Ilex', text: 'Here today. The third handle on every pan is for someone still missing.' } });
    }
    return serveMeal(state, 'warm_broth', 2, 'ilex');
  }
  if (panel === 'shelter_name') {
    return nameHome(state, payload.name || 'The Last Platform');
  }
  if (panel === 'supper_begin') {
    return openInteractionPanel(state, 'shelter', 'supper_choice', availableInteractions(state, 'station', 'shelter'));
  }
  if (panel === 'supper_choice') {
    if (state.story.II.cursor !== 3 || state.home.phase < 2) return { ok: false, reason: 'The roof table is not ready.' };
    const choice = payload.choice;
    if (!['meal', 'invitations', 'cloth'].includes(choice)) return { ok: false, reason: 'Choose what survives the storm.' };
    state.mantle.supperChoice = choice;
    state.residents.rill.trust = Math.max(1, state.residents.rill.trust);
    state.home.sharedMeals += 1;
    const evs = [emit(state, 'supper_storm', { saved: choice })];
    if (choice !== 'cloth' || state.residents.rill.active) evs.push(emit(state, 'supper_saved', { saved: choice }));
    const done = complete(state, 'II4', choice, { saved: choice });
    return finishResult(state, true, [...evs, ...(done.events || [])], { dialogue: { speaker: null, text: choice === 'meal' ? 'The cloth tears away; the bowls stay hot. A chair is set beside yours.' : choice === 'invitations' ? 'The names stay dry. The supper cools; the room grows louder.' : 'The patched cloth survives. The bowls are rescued one by one.' } });
  }
  if (panel === 'cast_examine') {
    if (state.story.I.cursor !== 3 || !state.station.benchDrawerOpen) return { ok: false, reason: 'Complete the two-contact test first.' };
    state.station.gateCastViewed = true;
    state.clues.gateCastSolved = true;
    const uniformChoice = payload.uniformChoice || 'hang';
    state.station.uniformChoice = uniformChoice;
    const evs = [emit(state, 'closed_gate_cast', { uniformChoice })];
    const done = complete(state, 'I4', uniformChoice, { uniformChoice });
    return finishResult(state, true, [...evs, ...(done.events || [])], { dialogue: { speaker: null, text: 'A thumb latch outside, none inside. Keep the old uniform?' } });
  }
  if (panel === 'bench_open') {
    return finishResult(state, true, [], { panel: 'bench_delay', available: availableInteractions(state, 'station', 'benchTest') });
  }
  if (panel === 'bench_delay') {
    const prereq = scenePrerequisite(state, 'I3');
    if (!prereq.ok) return { ok: false, reason: prereq.reason };
    const delay = Math.max(0, Math.min(4, Number(payload.delay) || 0));
    const mode = ['cord', 'pendulum', 'ilex'].includes(payload.mode) ? payload.mode : 'cord';
    state.stationBench.attempts.push({ delay, mode, day: state.calendar.day });
    state.station.benchAttempts += 1;
    state.station.benchLastInterval = delay;
    const evs = [emit(state, 'bench_attempt', { delay, mode })];
    if (payload.snag && delay >= 1.1 && delay <= 1.8) {
      state.stationBench.lateReplyAchieved = true;
      evs.push(emit(state, 'late_reply_bench', { delay }));
    }
    if (delay >= 0.6 && delay <= 1.8) {
      state.stationBench.solved = true;
      state.clues.contactBenchSolved = true;
      state.station.benchDelaySet = true;
      state.station.benchDrawerOpen = true;
      evs.push(emit(state, 'bench_drawer_open', { delay }));
      const done = complete(state, 'I3', payload.snag ? 'late' : 'delayed', { delay });
      evs.push(...(done.events || []));
      return finishResult(state, true, evs, { dialogue: { speaker: null, text: 'The pole touches. A far echo returns. The bench drawer clicks open.' } });
    }
    return finishResult(state, false, evs, { reason: delay < 0.6 ? 'Too soon. Aim for 0.6 to 1.8 seconds.' : 'The contact missed. Try a 1.0-second delay.', dialogue: { speaker: null, text: 'No echo came back. Set the interval and try again.' } });
  }
  if (panel === 'gauge_align') {
    const straight = Boolean(payload.straight);
    const curling = Boolean(payload.curling);
    if (!(straight && curling)) {
      return { ok: false, reason: straight ? 'Gauge 1 reads true. Gauge 2 (the curling approach) still needs setting.' : curling ? 'Gauge 2 reads true. Gauge 1 (the straight cut) still needs setting.' : 'Neither gauge reads true yet. Set the straight cut and the curling approach, then seat the aperture.' };
    }
    state.clues.apertureAligned = true;
    state.clues.invariantApproach = true;
    const evs = [emit(state, 'gauge_aligned', {}), ...unlockRegion(state, 'engine', 'envelope approach')];
    return finishResult(state, true, evs, { dialogue: { speaker: null, text: 'The straight road ends at a cliff. The curling rail goes on.' } });
  }
  if (panel === 'tuner_open') {
    if (state.story.IV.cursor !== 1) return { ok: false, reason: 'The archive spring is already tuned.' };
    const damperOk = payload.damper === 'ceramic-mid';
    const waterOk = Boolean(payload.filtered);
    const darkOk = Boolean(payload.shutterClosed);
    const pitchOk = Number(payload.pitch) >= 0.45 && Number(payload.pitch) <= 0.62;
    if (!(damperOk && waterOk && darkOk && pitchOk)) {
      return { ok: false, reason: 'Damper mid, filtered water, shutter closed, pump tuned.' };
    }
    state.orchard.tuning = {
      damper: 'ceramic-mid', water: true, shutter: true, pitch: Number(payload.pitch),
      tuned: true, startedMinute: absoluteMinute(state.calendar), completed: false,
    };
    state.inventory.archive.last_bell_state = 'tuning';
    state.orchard.tuning.startedMinute = absoluteMinute(state.calendar);
    const evs = [emit(state, 'archive_spring_tuned', { pitch: Number(payload.pitch) })];
    // A sheltered 24-hour wait, explicitly requested in the modal, uses the
    // same calendar/agronomy tick as sleeping.
    const raw = addGameMinutes(state, 1440, calendarHooks(state));
    state.orchard.tuning.completed = true;
    state.inventory.archive.last_bell_bulb = 'last_bell.bloom.01';
    state.inventory.archive.last_bell_state = 'bloom_open';
    evs.push(emit(state, 'bloom_open', {}));
    const done = complete(state, 'IV2', 'tuned', { darkHours: 24 });
    evs.push(...(done.events || []));
    return finishResult(state, true, evs, { dialogue: { speaker: null, text: 'The damper holds warmth. A white filament unfurls.' } });
  }
  if (panel === 'oru_pulse') {
    const watch = payload.choice === 'watch';
    if (watch) {
      state.clues.oruWatched = true;
      const done = complete(state, 'V3', 'watched', {});
      return finishResult(state, true, [emit(state, 'oru_watched', {}), ...(done.events || [])]);
    }
    const intervals = Array.isArray(payload.intervals) && payload.intervals.length === 3
      ? payload.intervals.map((x) => Math.max(0.12, Math.min(1.8, Number(x) || 0.5)))
      : [0.55, 0.28, 0.82];
    if (!payload.repeated) return { ok: false, reason: 'Repeat the three intervals once.', panel: 'oru_pulse' };
    if (!state.clues.oruPattern) {
      state.clues.oruPattern = { intervals, source: 'player', firstDay: state.calendar.day };
    } else {
      const delta = intervals.reduce((sum, value, i) => sum + Math.abs(value - state.clues.oruPattern.intervals[i]), 0);
      if (delta > 0.08) {
        state.clues.oruPattern.intervals = intervals;
        state.clues.oruPattern.source = 'player';
        state.clues.oruPattern.altered = true;
      }
    }
    state.clues.oruExchanges += 1;
    if (state.clues.oruExchangeDay == null) state.clues.oruExchangeDay = state.calendar.day;
    const evs = [emit(state, 'oru_exchange', { exchange: state.clues.oruExchanges, intervals })];
    if (state.clues.oruPattern.altered) evs.push(emit(state, 'oru_altered_interval', { intervals }));
    if (state.clues.oruExchanges >= 3) {
      state.clues.oruLearned = true;
      const done = complete(state, 'V3', 'learned', { intervals });
      evs.push(emit(state, 'oru_learned', { intervals }), ...(done.events || []));
      return finishResult(state, true, evs, { panel: 'oru_complete', dialogue: { speaker: null, text: 'The third echo returns your pause. Shade waits by morning.' } });
    }
    return finishResult(state, true, evs, { panel: 'oru_pulse', dialogue: { speaker: null, text: `Exchange ${state.clues.oruExchanges} of 3. Oru adds a pause for you.` }, repeatPanel: true });
  }
  if (panel === 'model_open') {
    const policy = payload.policy;
    if (!['sky', 'stairs', 'rain'].includes(policy)) return { ok: false, reason: 'Choose sky, stairs or rain.' };
    state.engine.waterPolicy = policy;
    state.engine.waterPreviewConfirmed = false;
    const previews = {
      sky: 'High basin holds storms. Orchard stays wet.',
      stairs: 'The lower Ward floods. Homes rise. The herd passes dry.',
      rain: 'The reservoir follows the rain. Couriers rotate.',
    };
    return finishResult(state, true, [emit(state, 'water_model_moved', { policy })], { dialogue: { speaker: null, text: previews[policy] } });
  }
  if (panel === 'summit_open') {
    return summitPanelAction(state, payload, context);
  }
  if (panel === 'oru_complete') {
    return { ok: true, events: [] };
  }
  return { ok: false, reason: `Unknown panel ${panel}.` };
}

function summitPanelAction(state, payload, context) {
  const action = payload.action;
  const checklist = summitChecklist(state);
  if (!checklist.invitation.ready) return { ok: false, reason: checklist.invitation.reason };
  if (action === 'clearance') {
    const service = payload.service || state.engine.service;
    if (!service) return { ok: false, reason: 'Choose a service before testing track and habitat.' };
    state.engine.service = service;
    const result = evaluateClearance(state, service, state.engine.waterPolicy || 'sky');
    state.engine.inspectionClear = result.clear;
    return finishResult(state, true, [emit(state, 'inspection_preview', { service, clear: result.clear, details: result.details })], { dialogue: { speaker: null, text: result.details }, checklist: summitChecklist(state) });
  }
  if (action === 'service') {
    if (!['elevated', 'seasonal', 'ferry'].includes(payload.service)) return { ok: false, reason: 'Choose a service.' };
    state.engine.service = payload.service;
    state.engine.inspectionClear = null;
    return finishResult(state, true, [emit(state, 'service_selected', { service: payload.service })], { checklist: summitChecklist(state) });
  }
  if (action === 'witness') {
    const w = payload.witness;
    if (w === 'oru') {
      const visible = state.engine.lensSet || state.engine.manualShutters ||
        (state.engine.sideScreenRaised && (state.engine.galleryChoice === 'irrigation' || state.engine.irrigationSet));
      if (!(state.clues.oruLearned && state.engine.oruPractice && visible)) {
        return { ok: false, reason: 'Oru needs a learned pattern, a practice and a sightline.' };
      }
    } else if (w === 'graduate') {
      if (!state.engine.graduationFar) return { ok: false, reason: 'No far inspector booked. Train one at the School.' };
    } else if (w === 'none') {
      // Allowed, but cannot release the latch.
    } else return { ok: false, reason: 'Unknown witness.' };
    state.engine.witness = w;
    return finishResult(state, true, [emit(state, 'witness_selected', { witness: w })], { checklist: summitChecklist(state) });
  }
  if (action === 'water') {
    if (!['sky', 'stairs', 'rain'].includes(payload.policy)) return { ok: false, reason: 'Choose a water policy.' };
    state.engine.waterPolicy = payload.policy;
    return finishResult(state, true, [emit(state, 'water_policy_selected', { policy: payload.policy })], { checklist: summitChecklist(state) });
  }
  if (action === 'begin') {
    return beginLastEvening(state);
  }
  return { ok: false, reason: 'Choose one summit question.' };
}

function beginLastEvening(state) {
  const c = summitChecklist(state);
  if (!c.readyToBegin) return { ok: false, reason: 'Checklist first: invitation, II5, III5, water, service, witness, clearance.' };
  const clearance = evaluateClearance(state, state.engine.service, state.engine.waterPolicy);
  state.engine.inspectionClear = clearance.clear;
  if (!clearance.clear) {
    return { ok: false, reason: `Route has not passed inspection: ${clearance.details}` };
  }
  state.engine.lastEveningBegun = true;
  state.engine.finalFilmPending = true;
  const ev = emit(state, 'last_evening_begun', {
    service: state.engine.service, witness: state.engine.witness,
    waterPolicy: state.engine.waterPolicy, clear: clearance.clear,
  });
  // Travel home through the protected final sequence without touching the
  // calendar's automatic signal.
  state.player.region = 'station';
  state.player.x = -1.8;
  state.player.z = 2.4;
  state.player.sheltered = true;
  state.calendar.finalEveningDay = (state.calendar.day - 1) + 1;
  return finishResult(state, true, [ev], {
    dialogue: { speaker: null, text: 'Just short of 18:12. The roof, the rail, the empty third.' },
    travelTo: 'station',
    finalEvening: true,
  });
}

function finalChoice(state, action) {
  if (!state.engine.lastEveningBegun) return { ok: false, reason: 'The summit invitation has not opened the last evening.' };
  if (state.engine.finalCommitted) return { ok: false, reason: 'The last evening has already been decided.' };
  if (!['raise', 'pass', 'rest'].includes(action)) return { ok: false, reason: 'Choose raise, pass or rest.' };
  if (action === 'pass' && !state.engine.graduationNear) return { ok: false, reason: 'No trained near keeper is waiting to take the pole.' };
  state.engine.finalAction = action;
  const input = deriveInspectionInput(state);
  const result = inspection(input);
  state.engine.finalReply = result.reply;
  state.engine.finalReleased = result.released;
  state.engine.trainMoved = Boolean(result.released && state.engine.service === 'elevated');
  state.engine.finalCommitted = true;
  state.engine.finalFilmPending = false;
  state.calendar.lastFinalEveningDay = state.calendar.day;

  const evs = [
    emit(state, `ending_${action}`, { reply: result.reply, released: result.released, service: state.engine.service, trainMoved: state.engine.trainMoved }),
    emit(state, `policy_${state.engine.waterPolicy}`, { policy: state.engine.waterPolicy }),
  ];
  if (state.engine.service === 'elevated') evs.push(emit(state, 'elevated_service', {}));
  if (state.engine.service === 'seasonal') evs.push(emit(state, 'seasonal_crossing', {}));
  if (result.released) evs.push(emit(state, 'railway_latch_released', { service: state.engine.service }));
  const i5 = complete(state, 'I5', action, { reply: result.reply, released: result.released });
  const v5 = complete(state, 'V5', action, { reply: result.reply, released: result.released });
  evs.push(...(i5.events || []), ...(v5.events || []));
  if (['I', 'II', 'III', 'IV', 'V'].every((id) => state.story[id].cursor >= 5)) {
    evs.push(emit(state, 'living_ending', { reply: result.reply, action, service: state.engine.service, waterPolicy: state.engine.waterPolicy }));
  }
  state.achievements.profileEvidence = [
    ...(state.achievements.profileEvidence || []).filter((e) => e.runId !== state.runId),
    { runId: state.runId, seed: state.seed, reply: result.reply, action, completed: true },
  ];
  return finishResult(state, true, evs, {
    dialogue: { speaker: null, text: action === 'rest' ? 'Purl sits. No signal tonight; the evening still counts.' : action === 'pass' ? 'The pole passes to a trained keeper. Purl steps back.' : result.reply === 'none' ? 'Purl holds the flag. No answer, but a lamp comes on behind the bench.' : result.released ? 'The far answer is clear. The railway latch clicks once.' : 'A far gesture answers in friendship. The railway latch remains red.' },
    ending: true,
    filmReady: true,
  });
}

function buildStructure(state, planId, x, z, rotation = 0) {
  const plan = BUILDINGS[planId];
  if (!plan) return { ok: false, reason: 'Unknown building plan.' };
  if (state.home.phase < plan.phase) return { ok: false, reason: `This plan opens at settlement phase ${plan.phase}.` };
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { ok: false, reason: 'Invalid building position.' };
  if (plan.loan && state.home.publicService) return { ok: false, reason: 'A loan pavilion is already active. Dismantle it first.' };
  const cost = { ...plan.cost };
  for (const [id, amount] of Object.entries(cost)) {
    if (id === 'seed') continue;
    if (!plan.loan && (state.inventory.items[id] || 0) < amount) return { ok: false, reason: `Needs ${amount}× ${id.replace('_', ' ')}.` };
  }
  if (!plan.loan) for (const [id, amount] of Object.entries(cost)) if (id !== 'seed') state.inventory.items[id] -= amount;
  const record = {
    id: `built.${state.calendar.day}.${state.home.structures.length + 1}.${Math.random().toString(36).slice(2, 6)}`,
    planId, x, z, rotation, w: plan.w, d: plan.d, active: true, loaned: Boolean(plan.loan),
    builtDay: state.calendar.day,
  };
  state.home.structures.push(record);
  if (plan.service) {
    state.home.servicesActive = [...new Set([...state.home.servicesActive, planId])];
    if (!state.home.publicService) state.home.publicService = planId;
  }
  const evs = [emit(state, 'structure_built', { planId, id: record.id, loan: Boolean(plan.loan) })];
  if (planId === 'public_garden') {
    // A real public service gets its own ordinary seeds and bed. The starter
    // packets arrive once per journey; rebuilding after a dismantle does not
    // mint more.
    if (!onceDone(state, 'home:public-garden-seeds')) {
      markOnce(state, 'home:public-garden-seeds');
      for (const crop of ['pocket_bean', 'rain_radish', 'mirror_cress']) state.inventory.seeds[crop] = (state.inventory.seeds[crop] || 0) + 1;
    }
  }
  if (planId === 'cistern' && state.plots.filter((p) => p.everSupported).length >= 4) {
    for (const plot of state.plots) plot.wateredByGravity = true;
    evs.push(emit(state, 'gravity_twelve', { plots: state.plots.length, terraceEquivalent: true }));
  }
  if (planId === 'raised_bridge') evs.push(emit(state, 'raised_bridge_built', {}));
  if (planId === 'school') {
    state.residents.sedge.state = state.residents.sedge.state === 'traveling' ? 'resident' : state.residents.sedge.state;
    evs.push(emit(state, 'school_built', {}));
  }
  return finishResult(state, true, evs, { built: record });
}

function handleShop(state, action, payload = {}) {
  if (action === 'buy_seed') {
    const cropId = payload.cropId;
    const crop = CROPS[cropId];
    if (!crop) return { ok: false, reason: 'Unknown seed packet.' };
    if (crop.story || cropId === 'last_bell') return { ok: false, reason: 'The Last Bell is not for sale and cannot be catalogued like a common seed.' };
    const price = Math.max(1, Math.ceil(crop.seedPrice || 2));
    if (state.inventory.washers < price) return { ok: false, reason: `A ${crop.name} packet costs ${price} washers. Try the pulley shift.` };
    state.inventory.washers -= price;
    state.inventory.seeds[cropId] = (state.inventory.seeds[cropId] || 0) + 1;
    state.inventory.seedStock[cropId] = (state.inventory.seedStock[cropId] || 0) + 1;
    return finishResult(state, true, [emit(state, 'seed_bought', { cropId, price })], {
      inventoryNotice: `${crop.name} seed packet added to the dry drawer. ${crop.look}`,
    });
  }
  if (action === 'buy_material') {
    const id = payload.id;
    const item = SHOP_MATERIALS[id];
    if (!item) return { ok: false, reason: 'That repair material is not on this counter.' };
    if (state.inventory.washers < item.price) return { ok: false, reason: `${item.name} costs ${item.price} washers.` };
    state.inventory.washers -= item.price;
    addItem(state, id, 1);
    return finishResult(state, true, [emit(state, 'material_bought', { id, price: item.price })], {
      inventoryNotice: `${item.name} added to the work satchel.`,
    });
  }
  if (action === 'sell_ingredient') {
    const cropId = payload.cropId;
    if (!CROPS[cropId]) return { ok: false, reason: 'Unknown produce.' };
    if ((state.inventory.ingredients[cropId] || 0) <= 0) return { ok: false, reason: 'Nothing of that kind is in dry storage.' };
    const price = Math.max(1, CROPS[cropId].price);
    state.inventory.ingredients[cropId]--;
    state.inventory.dryStorage[cropId] = Math.max(0, (state.inventory.dryStorage[cropId] || 0) - 1);
    state.inventory.washers += price;
    return finishResult(state, true, [emit(state, 'produce_sold', { cropId, price })], {
      inventoryNotice: `Sold ${CROPS[cropId].name} for ${price} washers.`,
    });
  }
  if (action === 'labor_shift') {
    const day = String(state.calendar.day);
    if (state.station.tallies[`labor-${day}`]) return { ok: false, reason: 'The morning pulley shift is already filled today.' };
    state.station.tallies[`labor-${day}`] = true;
    state.inventory.washers += 4;
    return finishResult(state, true, [emit(state, 'labor_pulley', { washers: 4 })], {
      inventoryNotice: 'Pulley shift done: four washers drop into your palm.',
    });
  }
  if (action === 'free_seed') {
    if (state.inventory.washers >= 3) return { ok: false, reason: 'The seed library keeps its free packet for an empty purse.' };
    if ((state.inventory.seeds.pocket_bean || 0) > 0) return { ok: false, reason: 'You still have a pocket-bean packet.' };
    state.inventory.seeds.pocket_bean = (state.inventory.seeds.pocket_bean || 0) + 1;
    return finishResult(state, true, [emit(state, 'seed_library_loan', { cropId: 'pocket_bean' })], {
      inventoryNotice: 'Seed library loan: one renewed pocket-bean packet.',
    });
  }
  if (action === 'lost_pepper') {
    if (state.film.ledger.some((e) => e.type === 'lost_pepper')) return { ok: false, reason: 'The lost accession is already growing in the tray.' };
    if (state.inventory.washers < 8) return { ok: false, reason: 'The ceramic light strip needs eight washers for a two-light, one-dark cycle.' };
    state.inventory.washers -= 8;
    state.inventory.seeds.bell_pepper = (state.inventory.seeds.bell_pepper || 0) + 1;
    const evs = [emit(state, 'lost_pepper', { cycle: [2, 1], accession: 'lost.pepper.rumor' })];
    return finishResult(state, true, evs, { inventoryNotice: 'Pepper recovered: two lit hours, one dark hour. Seed added.' });
  }
  return { ok: false, reason: 'Unknown trade-counter action.' };
}

function graftCrops(state, parentA, parentB) {
  if (!parentA || !parentB || parentA === parentB || !CROPS[parentA] || !CROPS[parentB]) {
    return { ok: false, reason: 'Choose two different harvested specimens for the graft bench.' };
  }
  if (parentA === 'last_bell' || parentB === 'last_bell') {
    return { ok: false, reason: 'No crop crosses with the Last Bell.' };
  }
  if ((state.inventory.ingredients[parentA] || 0) < 1 || (state.inventory.ingredients[parentB] || 0) < 1) {
    return { ok: false, reason: 'The graft bench needs one specimen from each parent.' };
  }
  state.inventory.ingredients[parentA]--;
  state.inventory.ingredients[parentB]--;
  const id = `graft.${parentA}.${parentB}.${state.farm.graftSeeds.length + 1}`;
  const trait = CROPS[parentA].salt > CROPS[parentB].salt ? 'salt-tolerance' : 'short-bloom';
  const record = { id, parentA, parentB, trait, stable: true, day: state.calendar.day };
  state.farm.graftSeeds.push(record);
  // A stable graft yields one parent seed and a preserved dose of the chosen
  // trait; repeated species never exceed the inherited budget of two traits.
  state.inventory.seeds[parentA] = (state.inventory.seeds[parentA] || 0) + 1;
  const evs = [emit(state, 'graft_stable', record)];
  if (new Set([parentA, parentB]).has('brine_plum') && new Set([parentA, parentB]).has('lantern_pear')) {
    evs.push(emit(state, 'salt_pear', record));
  }
  const special = [['tin_potato', 'small_carrot'], ['pocket_bean', 'storm_pea'], ['lull_moss', 'ink_cap']];
  if (special.some(([a, b]) => [a, b].every((x) => [parentA, parentB].includes(x)))) {
    evs.push(emit(state, 'special_graft', record));
  }
  return finishResult(state, true, evs, { dialogue: { speaker: null, text: `One stable ${trait.replace('-', ' ')} seed. Two traits, never three.` } });
}

function handleSmallStory(state, id, payload = {}) {
  const story = SMALL_STORIES.find((s) => s.id === id);
  if (!story) return { ok: false, reason: 'Unknown small detour.' };
  if (state.smallStories.done.includes(id)) return { ok: false, reason: 'That small detour is already part of the routine.' };
  state.smallStories.done.push(id);
  const evs = [emit(state, 'small_story', { storyId: id, place: story.place })];
  if (['beetle_breakfast', 'eel_theater', 'coat_check', 'songs_rent', 'second_moon', 'six_boots'].includes(id)) {
    evs.push(emit(state, id, {}));
  }
  if (id === 'yesterday') evs.push(emit(state, 'snail_path', {}));
  if (id === 'unnamed_fruit') {
    const nickname = String(payload.nickname || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 30) || 'Little Lantern';
    state.smallStories.nicknames.push({ name: nickname, day: state.calendar.day, localOnly: true });
  }
  state.smallStories.choices[id] = true;
  return finishResult(state, true, evs, {
    dialogue: { speaker: null, text: story.result },
  });
}

function undoLastBuild(state) {
  if (!state.home.structures.length) return { ok: false, reason: 'There is no placement to undo.' };
  const record = state.home.structures[state.home.structures.length - 1];
  const plan = BUILDINGS[record.planId];
  if (!plan) return { ok: false, reason: 'Unknown structure.' };
  state.home.structures.pop();
  if (!record.loaned) {
    for (const [id, amount] of Object.entries(plan.cost)) if (id !== 'seed') state.inventory.items[id] = (state.inventory.items[id] || 0) + amount;
  }
  if (state.home.publicService === record.planId && !state.home.structures.some((b) => b.planId === record.planId)) {
    state.home.publicService = state.home.structures.find((b) => BUILDINGS[b.planId]?.service)?.planId || null;
  }
  state.home.servicesActive = state.home.structures.filter((b) => b.active && BUILDINGS[b.planId]?.service).map((b) => b.planId);
  return finishResult(state, true, [emit(state, 'structure_undone', { planId: record.planId, id: record.id })], {});
}

function nameHome(state, name) {
  const clean = String(name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40);
  if (!clean) return { ok: false, reason: 'Give the shelter a local name.' };
  state.home.name = clean;
  state.home.named = true;
  return finishResult(state, true, [emit(state, 'home_named', { name: clean })], { dialogue: { speaker: null, text: `${clean}. The name dries like a stamped ticket.` } });
}

function recordScreening(state, completed, uninterrupted, elapsed) {
  if (!completed || !uninterrupted || !(elapsed >= 349.5)) {
    return { ok: false, reason: 'A full 350-second screening, with no seeking.' };
  }
  if (state.film.fullScreening) return { ok: true, events: [] };
  state.film.fullScreening = true;
  state.film.filmSeen = true;
  const ev = emit(state, 'full_screening', { duration: elapsed, creditMode: state.film.credit.mode });
  return finishResult(state, true, [ev], {});
}

function setCredits(state, mode, text = '') {
  const cleanMode = mode === 'named' ? 'named' : 'anonymous';
  const clean = cleanMode === 'named' ? String(text || '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 64) : '';
  if (cleanMode === 'named' && !clean) return { ok: false, reason: 'Enter a local credit name or choose anonymous.' };
  state.film.credit = { mode: cleanMode, text: clean, revision: (state.film.credit.revision || 0) + 1 };
  state.film.lastEditId = 'unrendered';
  state.film.exports = [];
  return finishResult(state, true, [emit(state, 'credit_changed', { mode: cleanMode, revision: state.film.credit.revision })], {});
}

function postscriptCare(state, act, target) {
  if (!state.engine.finalCommitted) return { ok: false, reason: 'This becomes possible after the first ending.' };
  if (act === 'water') {
    if (state.player.water <= 0) return { ok: false, reason: 'The can is empty.' };
    state.player.water--;
    return finishResult(state, true, [emit(state, 'postscript_care', { act, target })], { dialogue: { speaker: null, text: 'The ordinary morning continues. Water darkens one square of soil.' } });
  }
  return finishResult(state, true, [emit(state, 'postscript_care', { act, target })], { dialogue: { speaker: null, text: 'The clock will still strike 18:12. Purl does not have to move.' } });
}

function debugGrant(state, key) {
  if (key === 'station_route') {
    state.calendar.signalPending = true;
    return { ok: true, events: [] };
  }
  return { ok: false, reason: 'Unknown debug key.' };
}

export function interactionLine(state, region, anchor) {
  return primaryInteraction(state, region, anchor)?.label || 'Inspect';
}
