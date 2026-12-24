import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../site/src/sim/state.js';
import {
  OPENING_STAGE_IDS, OPENING_TOTAL, OPENING_INDEX, OPENING_TARGETS,
  defaultOpeningState, doneOpeningState, ensureOpening, openingDone, openingStage,
  openingFeature, openingGoal, advanceOpening, openingTabAllowed, openingJournalTab,
} from '../site/src/sim/opening.js';

const fresh = (seed = 612) => createInitialState({ seed, slotId: 'test-opening' });

// Each beat's real simulation flag, in order (mirrors what commands.js sets).
const BEAT_SIGNALS = {
  wake: (s) => { s.onboarding.moved = 3.2; },
  cup: (s) => { s.station.cupTaken = true; s.player.carrying = 'cup'; },
  pour: (s) => { s.plant.firstCause = 'cup'; s.player.carrying = null; },
  flag: (s) => { s.station.firstEveningResolved = true; s.calendar.opening = false; s.calendar.signalPending = false; },
  rest: (s) => { s.calendar.day = 2; s.calendar.minute = 6 * 60; },
  board: (s) => { s.opening.sawMap = true; },
  plant: (s) => { s.farm.starterPlanted = 1; },
  water: (s) => { s.farm.rowsWatered = 1; },
  gutter: (s) => { s.station.gutterCleared = true; },
  drawer: (s) => { s.station.drawerOpened = true; },
  nut: (s) => { s.station.nutSeated = true; },
  heat: (s) => { s.station.kettleHeated = true; },
};

test('a fresh journey starts on the first beat with the guide ready', () => {
  const s = fresh();
  assert.deepEqual(s.opening, { stage: 0, moved: 0, sawMap: false });
  assert.equal(OPENING_TOTAL, OPENING_STAGE_IDS.length);
  assert.equal(OPENING_TOTAL, 12);
  assert.equal(openingDone(s), false);
  assert.equal(openingStage(s).id, 'wake');
  const goal = openingGoal(s);
  assert.equal(goal.id, 'wake');
  assert.equal(goal.index, 1);
  assert.equal(goal.total, OPENING_TOTAL);
  assert.match(goal.kicker, /FIRST STEPS • 1\/12/);
  assert.match(goal.title, /Walk the platform/);
  assert.ok(goal.hint.length > 0 && goal.hint.length <= 48, 'one short line');
  assert.equal(goal.icon[0], 'misc');
  assert.equal(goal.target.anchorId, 'walk');
  assert.equal(goal.target.region, 'station');
  // every target is a real station point
  for (const id of [goal.target.anchorId, ...OPENING_STAGE_IDS.map((k) => id2target(k))]) assert.ok(OPENING_TARGETS[id], `target ${id} exists`);
  // touch gets its own verb line
  assert.notEqual(openingGoal(s, { touch: true }).hint, goal.hint);
  // a fresh journey starts untouched by the opening having any spend
  assert.equal(s.world.unlocked.length, 1);
});

function id2target(stageId) {
  const def = { wake: 'walk', cup: 'cup', pour: 'plant', flag: 'flag', rest: 'shelter', board: 'mapBoard', plant: 'beds', water: 'beds', gutter: 'gutter', drawer: 'drawer', nut: 'kettle', heat: 'kettle' };
  return def[stageId];
}

test('the opening advances beat by beat on the real simulation flags', () => {
  const s = fresh();
  const seen = [];
  for (const id of OPENING_STAGE_IDS) {
    const before = ensureOpening(s).stage;
    assert.equal(OPENING_STAGE_IDS[before], id, `next beat is ${id}`);
    const goal = openingGoal(s);
    assert.equal(goal.id, id);
    assert.equal(goal.index, before + 1);
    assert.ok(goal.title.length <= 30 && goal.hint.length <= 48, `${id} copy stays terse`);
    assert.ok(goal.why && goal.why.length <= 46, `${id} says what the chore is for in one tiny line`);
    const res = advanceOpening(s);
    assert.deepEqual(res.finished, [], `${id} does not complete on its own`);
    BEAT_SIGNALS[id](s);
    const adv = advanceOpening(s);
    assert.deepEqual(adv.finished, [id], `${id} completes on its flag`);
    assert.equal(adv.from, before);
    assert.equal(adv.to, before + 1);
    seen.push(id);
    // legacy onboarding step stays in step for the first four beats
    assert.equal(s.onboarding.step, Math.min(4, adv.to));
  }
  assert.deepEqual(seen, [...OPENING_STAGE_IDS]);
  assert.equal(openingDone(s), true);
  assert.equal(openingStage(s), null);
  assert.equal(openingGoal(s), null);
  assert.equal(s.onboarding.step, 4);
  assert.deepEqual(advanceOpening(s).finished, [], 'done is sticky');
});

test('out-of-order play is caught up without soft-locking', () => {
  const s = fresh();
  // a player who somehow heats the kettle first still finishes in one pass
  s.station.kettleHeated = true;
  s.station.gutterCleared = true;
  s.station.drawerOpened = true;
  s.station.nutSeated = true;
  s.farm.starterPlanted = 2;
  s.farm.rowsWatered = 3;
  s.opening.sawMap = true;
  s.calendar.day = 3;
  s.station.firstEveningResolved = true;
  s.plant.firstCause = 'gutter';
  s.station.cupTaken = true;
  s.onboarding.moved = 12;
  const res = advanceOpening(s);
  assert.equal(openingDone(s), true);
  assert.deepEqual(res.finished, [...OPENING_STAGE_IDS]);

  // a partial out-of-order player catches up the moment the missing beat lands
  const t = fresh();
  t.station.gutterCleared = true;
  t.station.drawerOpened = true;
  t.station.nutSeated = true;
  t.station.kettleHeated = true;
  assert.deepEqual(advanceOpening(t).finished, []);
  assert.equal(openingStage(t).id, 'wake');
  t.onboarding.moved = 5;
  t.station.cupTaken = true;
  t.plant.firstCause = 'cup';
  t.station.firstEveningResolved = true;
  t.calendar.day = 2;
  t.opening.sawMap = true;
  t.farm.starterPlanted = 1;
  t.farm.rowsWatered = 1;
  const res2 = advanceOpening(t);
  assert.equal(openingDone(t), true);
  assert.equal(res2.finished.length, OPENING_TOTAL);
});

test('feature gating unlocks one verb at a time, and everything once done', () => {
  const s = fresh();
  const f = (name) => openingFeature(s, name);
  assert.equal(f('use'), false);
  assert.equal(f('context'), false);
  assert.equal(f('tools'), false);
  assert.equal(f('inspect'), false);
  assert.equal(f('wheel'), false);
  assert.equal(f('evade'), false);
  assert.equal(f('journal'), false);
  assert.equal(f('map'), false);
  assert.equal(f('build'), false);
  assert.equal(f('vitals'), false);
  s.onboarding.moved = 3.2; advanceOpening(s);                       // wake done -> cup
  assert.equal(f('use'), true);
  assert.equal(f('context'), true);
  assert.equal(f('tools'), false);
  s.station.cupTaken = true; advanceOpening(s);                      // cup done -> pour
  assert.equal(f('tools'), false, 'the can arrives with the pour, not before');
  assert.equal(f('evade'), false);
  s.plant.firstCause = 'cup'; advanceOpening(s);                     // pour done -> flag
  assert.equal(f('tools'), true);
  assert.equal(f('inspect'), true);
  assert.equal(f('wheel'), true);
  assert.equal(f('vitals'), true);
  assert.equal(f('evade'), false);
  assert.equal(f('journal'), false);
  assert.equal(f('map'), false);
  s.station.firstEveningResolved = true; advanceOpening(s);          // flag -> rest
  assert.equal(f('evade'), false);
  assert.equal(f('journal'), false);
  s.calendar.day = 2; advanceOpening(s);                             // rest -> board
  assert.equal(f('evade'), true);
  assert.equal(f('journal'), false, 'the map is met at the route board, not before');
  s.opening.sawMap = true; advanceOpening(s);                        // board -> plant
  assert.equal(f('journal'), true);
  assert.equal(f('map'), true);
  assert.equal(f('build'), false, 'build waits for the kettle / home');
  s.home.phase = 2;
  assert.equal(f('build'), true, 'home phase 2 opens build even mid-opening');
  s.home.phase = 0;
  for (const fn of [BEAT_SIGNALS.plant, BEAT_SIGNALS.water, BEAT_SIGNALS.gutter, BEAT_SIGNALS.drawer, BEAT_SIGNALS.nut, BEAT_SIGNALS.heat]) { fn(s); advanceOpening(s); }
  assert.equal(openingDone(s), true);
  for (const name of ['use', 'context', 'tools', 'inspect', 'wheel', 'evade', 'journal', 'map', 'build', 'vitals', 'leadChip', 'fullTabs', 'anything']) assert.equal(openingFeature(s, name), true, `${name} open when done`);
});

test('journal tabs stay few during the opening and all return afterwards', () => {
  const s = fresh();
  assert.equal(openingTabAllowed(s, 'leads'), true);
  assert.equal(openingTabAllowed(s, 'garden'), true);
  assert.equal(openingTabAllowed(s, 'settings'), true);
  assert.equal(openingTabAllowed(s, 'film'), false);
  assert.equal(openingTabAllowed(s, 'home'), false);
  assert.equal(openingTabAllowed(s, 'recipes'), false);
  assert.equal(openingJournalTab(s, 'film'), 'leads');
  assert.equal(openingJournalTab(s, 'garden'), 'garden');
  s.opening = doneOpeningState();
  for (const tab of ['leads', 'garden', 'home', 'recipes', 'field', 'tickets', 'film', 'settings']) {
    assert.equal(openingTabAllowed(s, tab), true);
    assert.equal(openingJournalTab(s, tab), tab);
  }
});

test('the 18:12 goal carries a live countdown and pulses when the signal lands', () => {
  const s = fresh();
  for (const k of ['wake', 'cup', 'pour']) { BEAT_SIGNALS[k](s); advanceOpening(s); }
  assert.equal(openingStage(s).id, 'flag');
  s.calendar.minute = 16 * 60 + 50;                    // 82 game minutes before 18:12
  let g = openingGoal(s);
  assert.equal(g.id, 'flag');
  assert.equal(g.countdown, Math.ceil((1092 - (16 * 60 + 50)) * 3));
  assert.match(g.hint, /18:12 in \d+:\d\d/);
  assert.equal(g.pulse, false);
  s.calendar.minute = 18 * 60 + 12;
  s.calendar.signalPending = true;
  g = openingGoal(s);
  assert.equal(g.pulse, true);
  assert.equal(g.countdown, 0);
  assert.match(g.hint, /Press E at the flag/);
  assert.match(g.why, /raise the flag/i);
  // resolving the signal with any of the three answers advances the beat
  for (const action of ['observe', 'decline']) {
    const t = fresh();
    for (const k of ['wake', 'cup', 'pour']) { BEAT_SIGNALS[k](t); advanceOpening(t); }
    t.station.firstGesture = action;
    t.station.firstEveningResolved = true;
    t.calendar.opening = false;
    t.calendar.signalPending = false;
    assert.deepEqual(advanceOpening(t).finished, ['flag']);
    assert.equal(openingStage(t).id, 'rest');
  }
});

test('the first walk can also finish by arriving at the ring on the ground', () => {
  const s = fresh();
  const t = OPENING_TARGETS.walk;
  s.player.x = t.x; s.player.z = t.z;
  assert.deepEqual(advanceOpening(s).finished, ['wake']);
  const u = fresh();
  u.player.x = OPENING_TARGETS.cup.x; u.player.z = OPENING_TARGETS.cup.z;
  assert.deepEqual(advanceOpening(u).finished, [], 'arriving elsewhere does not count');
});

test('opening state survives a JSON round-trip and legacy saves normalise to done', () => {
  const s = fresh();
  BEAT_SIGNALS.wake(s); BEAT_SIGNALS.cup(s); advanceOpening(s);
  const back = JSON.parse(JSON.stringify(s));
  assert.equal(back.opening.stage, 2);
  assert.equal(openingStage(back).id, 'pour');
  assert.equal(openingFeature(back, 'tools'), false);
  BEAT_SIGNALS.pour(back);
  assert.deepEqual(advanceOpening(back).finished, ['pour']);
  assert.equal(openingStage(back).id, 'flag');

  // Legacy save: no opening slice at all, mid-opening onboarding step.
  const legacy = JSON.parse(JSON.stringify(fresh()));
  delete legacy.opening;
  legacy.onboarding = { step: 2, moved: 4 };
  const o = ensureOpening(legacy);
  assert.equal(o.stage, OPENING_INDEX.pour);
  assert.equal(openingStage(legacy).id, 'pour');
  assert.equal(openingFeature(legacy, 'use'), true);

  // Legacy saves past the opening (or any state that is plainly finished) are done.
  const cases = [
    (x) => { x.onboarding = { step: 4, moved: 9 }; },
    (x) => { x.calendar.opening = false; },
    (x) => { x.station.firstEveningResolved = true; },
    (x) => { x.calendar.day = 2; },
    (x) => { x.story.I.cursor = 1; },
    (x) => { x.qa.stationFixture = true; },
    (x) => { x.world.unlocked.push('ward'); },
    (x) => { delete x.onboarding; },
  ];
  for (const mutate of cases) {
    const old = JSON.parse(JSON.stringify(fresh()));
    delete old.opening;
    mutate(old);
    ensureOpening(old);
    assert.equal(openingDone(old), true, `legacy case ${mutate} is done`);
    assert.equal(openingGoal(old), null);
    for (const name of ['use', 'tools', 'evade', 'journal', 'map', 'build', 'vitals']) assert.equal(openingFeature(old, name), true);
  }

  // A state that is already done never regresses, even if flags look early.
  const done = fresh();
  done.opening = doneOpeningState();
  done.onboarding = { step: 0, moved: 0 };
  assert.equal(openingDone(done), true);
  assert.deepEqual(advanceOpening(done).finished, []);
});

test('the opening leaves the evening/endgame slice and unlocked world untouched', () => {
  const s = fresh();
  assert.ok(s.evening && s.evening.guests && typeof s.evening.lanterns === 'object');
  const before = JSON.stringify(s.evening);
  BEAT_SIGNALS.wake(s); advanceOpening(s);
  BEAT_SIGNALS.cup(s); advanceOpening(s);
  assert.equal(JSON.stringify(s.evening), before);
  assert.deepEqual(s.world.unlocked, ['station']);
  assert.equal(s.engine.finalCommitted, false);
  assert.equal(s.opening.sawMap, false);
});
