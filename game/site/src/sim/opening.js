// ─────────────────────────────────────────────────────────────────────────────
// The Opening — a guided first evening and first morning, disguised as play.
//
// What Animal Crossing: New Horizons and Rune Factory 5 do, distilled:
//
// 1. ONE VERB AT A TIME. The world itself is the prompt: the next useful thing
//    is ringed in the scene and the single context button names the verb.
// 2. FEATURES ARRIVE AS REWARDS, never as a tour. The map is met at the route
//    board. The watering can is earned by pouring the first cup. The side
//    districts open when the kettle wakes the lift ("Ilex: the lift answers
//    now, and the hand tow will carry you under the canopy").
// 3. LIMITED CONTROLS, GROWING. No wall of buttons on the first frame: the
//    action cluster, vitals, journal, map and build buttons appear only when
//    they can be used, one at a time.
// 4. SHOW, DON'T TELL. A ring on the ground, a bobbing icon over the thing, a
//    short title and at most one tiny line. No paragraphs, no modal tutorial.
// 5. A SMALL FIRST CEREMONY. The 18:12 salute is the payoff of the evening;
//    sleeping on the bench is the door to the next morning; the first morning
//    is a short chain of small chores that hands over to the real leads.
// 6. NEVER TRAP ANYONE. Out-of-order actions count, every beat can be caught
//    up on, nothing is ever taken away permanently, and QA fixtures and old
//    saves are treated as already finished.
//
// Beat sheet (stage — verb taught — unlock — cue — done when):
//   wake   walk                ring at the bench, "W A S D / click the tiles"           moved 3 m or near the bench
//   cup    pick up / use       bottom action pill + Use cluster appear                  E on the cracked cup / cupTaken || plant open
//   pour   carry + use         watering can, tool wheel, inspect, vitals               E at the six-handed plant / plant.firstCause
//   flag   the evening signal  (wait) 18:12 prompt; ring at the flag socket             firstEveningResolved
//   rest   sleep               ring at the sheltered nook by the kettle house          calendar.day >= 2
//   board  map & journal       E at the route board opens the atlas                     opening.sawMap
//   plant  garden              journal + map buttons, garden tab                        farm.starterPlanted >= 1
//   water  watering            E on the planted square                                  farm.rowsWatered >= 1
//   gutter clear a drain       E at the gutter channel                                  station.gutterCleared
//   drawer open the catch tray E at the pressure hatch                                  station.drawerOpened
//   nut    repair              E at the kettle house                                    station.nutSeated
//   heat   wake the kettle     E at the kettle -> Ward lift + Canopy hand-tow open      station.kettleHeated  (opening DONE)
//
// The module is pure: it reads and normalises `state.opening` and the real
// simulation flags, so saves, tests and the UI agree without extra plumbing.
// ─────────────────────────────────────────────────────────────────────────────
import { SIGNAL_MINUTE } from '../content/world.js';

// Station anchor positions (region-local = world; the station layout is 0,0).
// Used by the pure completion rules and as a fallback for the world bubble.
export const OPENING_TARGETS = Object.freeze({
  bench: { x: -5.0, z: 2.5 },
  cup: { x: 0.25, z: 3.42 },
  plant: { x: 1.84, z: 3.42 },
  flag: { x: -2.05, z: 2.35 },
  mapBoard: { x: -11.6, z: 3.42 },
  beds: { x: 7.85, z: 4.05 },
  gutter: { x: 3.9, z: 1.5 },
  drawer: { x: -7.2, z: 5.0 },
  kettle: { x: -9.85, z: 9.78 },
  shelter: { x: -7.1, z: 9.86 },
  // A first step along the platform, on open paving just west of the route board.
  walk: { x: -13.2, z: 2.7 },
});

const near = (state, id, radius) => {
  const t = OPENING_TARGETS[id];
  const p = state?.player;
  if (!t || !p) return false;
  return Math.hypot(p.x - t.x, p.z - t.z) <= radius;
};

// Every beat: id, short title, one-line hint (desktop / touch), icon, target,
// and the real simulation condition that means "this verb is done".
export const OPENING_STAGE_DEFS = Object.freeze([
  {
    id: 'wake', title: 'Walk the platform', target: 'walk', icon: ['misc', 'flag'],
    hint: 'W A S D, arrows or click the tiles', hintTouch: 'Drag the ring or tap the tiles',
    done: (s) => (s.opening?.moved || 0) >= 3 || near(s, 'walk', 1.2),
  },
  {
    id: 'cup', title: 'Take the cracked cup', target: 'cup', icon: ['misc', 'drop'],
    hint: 'By the bench • press E', hintTouch: 'Tap the cup by the bench',
    done: (s) => Boolean(s.station?.cupTaken || s.plant?.firstCause),
  },
  {
    id: 'pour', title: 'Pour the cup on the plant', target: 'plant', icon: ['crop', 'pocket_bean'],
    hint: 'The six-handed plant • press E', hintTouch: 'Tap the six-handed plant',
    done: (s) => Boolean(s.plant?.firstCause),
  },
  {
    id: 'flag', title: 'Raise the flag at 18:12', target: 'flag', icon: ['misc', 'flag'],
    hint: 'Wait at the flag for 18:12', hintTouch: 'Wait at the flag for 18:12',
    done: (s) => Boolean(s.station?.firstEveningResolved),
  },
  {
    id: 'rest', title: 'Sleep until morning', target: 'shelter', icon: ['misc', 'cloud'],
    hint: 'The kettle-house nook • press E', hintTouch: 'Tap the sheltered nook',
    done: (s) => (s.calendar?.day || 1) >= 2,
  },
  {
    id: 'board', title: 'Open the route board', target: 'mapBoard', icon: ['tab', 'map'],
    hint: 'Read the station map • press E', hintTouch: 'Tap the route board',
    done: (s) => Boolean(s.opening?.sawMap),
  },
  {
    id: 'plant', title: 'Plant a seed in the bed', target: 'beds', icon: ['crop', 'pocket_bean'],
    hint: 'The four starter squares • press E', hintTouch: 'Tap the starter squares',
    done: (s) => (s.farm?.starterPlanted || 0) >= 1,
  },
  {
    id: 'water', title: 'Water the seed', target: 'beds', icon: ['misc', 'drop'],
    hint: 'Water the square • press E', hintTouch: 'Tap the square again',
    done: (s) => (s.farm?.rowsWatered || 0) >= 1,
  },
  {
    id: 'gutter', title: 'Clear the gutter leaf', target: 'gutter', icon: ['misc', 'hand'],
    hint: 'The roof channel • press E', hintTouch: 'Tap the gutter channel',
    done: (s) => Boolean(s.station?.gutterCleared),
  },
  {
    id: 'drawer', title: 'Open the catch tray', target: 'drawer', icon: ['misc', 'coin'],
    hint: 'The pressure hatch • press E', hintTouch: 'Tap the catch tray',
    done: (s) => Boolean(s.station?.drawerOpened),
  },
  {
    id: 'nut', title: 'Fit the nut at the kettle', target: 'kettle', icon: ['misc', 'wrench'],
    hint: 'The kettle house • press E', hintTouch: 'Tap the kettle house',
    done: (s) => Boolean(s.station?.nutSeated),
  },
  {
    id: 'heat', title: 'Heat the kettle', target: 'kettle', icon: ['misc', 'flame'],
    hint: 'Wake the station kettle • press E', hintTouch: 'Tap the kettle again',
    done: (s) => Boolean(s.station?.kettleHeated),
  },
]);

export const OPENING_STAGE_IDS = Object.freeze(OPENING_STAGE_DEFS.map((d) => d.id));
export const OPENING_TOTAL = OPENING_STAGE_DEFS.length;
export const OPENING_INDEX = Object.freeze(Object.fromEntries(OPENING_STAGE_IDS.map((id, i) => [id, i])));

// Small celebration lines for the moments a feature is handed over.
export const OPENING_UNLOCKS = Object.freeze({
  pour: 'Watering can unlocked',
  flag: 'The evening signal is coming',
  rest: 'First morning',
  board: 'Map & journal unlocked',
  heat: 'The lift hums: Ward and Canopy are open',
});

export function defaultOpeningState() {
  return { stage: 0, moved: 0, sawMap: false };
}

export function doneOpeningState() {
  return { stage: OPENING_TOTAL, moved: 0, sawMap: true };
}

/**
 * Read or back-fill `state.opening`. Old saves, imported states and QA
 * fixtures that predate the opening slice (or are already past the first
 * evening) normalise to "done", so nothing about them changes.
 */
export function ensureOpening(state) {
  if (!state || typeof state !== 'object') return defaultOpeningState();
  const cur = state.opening;
  if (cur && typeof cur === 'object') {
    if (!Number.isInteger(cur.stage)) cur.stage = 0;
    cur.stage = Math.max(0, Math.min(OPENING_TOTAL, cur.stage));
    const moved = Number(state.onboarding?.moved);
    if (!Number.isFinite(cur.moved)) cur.moved = Number.isFinite(moved) ? moved : 0;
    else if (Number.isFinite(moved) && moved > cur.moved) cur.moved = moved;
    cur.sawMap = Boolean(cur.sawMap || (state.world?.visited?.length || 0) > 1 || (state.world?.unlocked?.length || 0) > 1);
    return cur;
  }
  const step = Number(state.onboarding?.step ?? 4);
  const past = Boolean(state.qa?.stationFixture)
    || (state.calendar?.day || 1) > 1
    || state.calendar?.opening === false
    || Boolean(state.station?.firstEveningResolved)
    || (state.world?.unlocked?.length || 0) > 1
    || step >= 4
    || (state.story?.I?.cursor || 0) >= 1;
  const o = past ? doneOpeningState() : { stage: Math.max(0, Math.min(3, step | 0)), moved: 0, sawMap: false };
  state.opening = o;
  return o;
}

export function openingDone(state) {
  return ensureOpening(state).stage >= OPENING_TOTAL;
}

export function openingStage(state) {
  const o = ensureOpening(state);
  return o.stage < OPENING_TOTAL ? OPENING_STAGE_DEFS[o.stage] : null;
}

/**
 * Which parts of the interface a journey has earned so far. Pure; QA mode,
 * finished openings and old saves return true for everything.
 */
export function openingFeature(state, feature) {
  if (!state) return true;
  const o = ensureOpening(state);
  const stage = o.stage;
  const done = stage >= OPENING_TOTAL;
  const at = (id) => OPENING_INDEX[id];
  switch (feature) {
    case 'use':
    case 'context':
      return stage >= at('cup');
    case 'tools':
    case 'wheel':
    case 'inspect':
      return stage >= at('flag');
    case 'evade':
      return stage >= at('board');
    case 'journal':
    case 'map':
      return done || stage > at('board') || Boolean(o.sawMap);
    case 'build':
      return done || (state.home?.phase ?? 0) >= 2;
    case 'vitals':
      return stage >= at('flag');
    case 'leadChip':
      return done;
    default:
      return true;
  }
}

// The journal opens at the route board with only the tabs that make sense on
// the first morning; everything else arrives when the kettle has woken.
const OPENING_TABS = Object.freeze(['leads', 'garden', 'settings']);

export function openingJournalTab(state, tab) {
  if (openingDone(state)) return tab;
  return OPENING_TABS.includes(tab) ? tab : 'leads';
}

export function openingTabAllowed(state, tab) {
  return openingDone(state) || OPENING_TABS.includes(tab);
}

function clock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * The one visible goal: what to do next, where it is, its icon and (for the
 * evening signal) the seconds left before 18:12. Null once the opening is done.
 */
export function openingGoal(state, options = {}) {
  if (!state) return null;
  const o = ensureOpening(state);
  if (o.stage >= OPENING_TOTAL) return null;
  const def = OPENING_STAGE_DEFS[o.stage];
  const touch = Boolean(options.touch);
  let hint = touch ? def.hintTouch : def.hint;
  let countdown = 0;
  let pulse = false;
  if (def.id === 'flag') {
    const left = Math.max(0, SIGNAL_MINUTE - (state.calendar?.minute ?? SIGNAL_MINUTE));
    if (state.calendar?.signalPending) {
      hint = 'Press E at the flag';
      pulse = true;
    } else if (left > 0) {
      // During the opening one game minute lasts three active seconds.
      const secs = Math.ceil(left * 3);
      countdown = secs;
      pulse = secs <= 30;
      hint = `Wait at the flag • 18:12 in ${clock(secs)}`;
    } else {
      pulse = true;
    }
  }
  if (def.id === 'rest' && state.calendar?.signalPending) {
    hint = touch ? 'Raise the flag first' : 'Answer the 18:12 signal first';
  }
  const t = OPENING_TARGETS[def.target];
  return {
    id: def.id,
    index: o.stage + 1,
    total: OPENING_TOTAL,
    kicker: `FIRST STEPS • ${o.stage + 1}/${OPENING_TOTAL}`,
    title: def.title,
    hint,
    icon: def.icon,
    touch,
    countdown,
    pulse,
    target: { region: 'station', anchorId: def.target, x: t.x, z: t.z },
  };
}

/**
 * Advance the opening as far as the state allows (several beats at once when
 * the player acted out of order). Returns the beat ids that just completed.
 * Keeps the legacy `state.onboarding.step` in step for old callers/tests.
 */
export function advanceOpening(state) {
  const o = ensureOpening(state);
  const from = o.stage;
  const finished = [];
  while (o.stage < OPENING_TOTAL) {
    const def = OPENING_STAGE_DEFS[o.stage];
    let ok = false;
    try { ok = Boolean(def.done(state)); } catch { ok = false; }
    if (!ok) break;
    finished.push(def.id);
    o.stage += 1;
  }
  if (state.onboarding && typeof state.onboarding === 'object') {
    state.onboarding.step = o.stage >= 4 ? 4 : o.stage;
  }
  return { from, to: o.stage, finished, done: o.stage >= OPENING_TOTAL };
}
