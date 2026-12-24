import {
  GAME_VERSION, GENERATION_VERSION, MODES, CROPS, STORY_THREADS, RESIDENTS, WATER_CAN_MAX,
} from '../content/world.js';
import { seasonOf } from './clock.js';
import { EVENING_GUEST_IDS, EVENING_MORNING_IDS } from '../content/endgame.js';
import { defaultOpeningState } from './opening.js';

export const SCHEMA_VERSION = 1;
export const START_MINUTE = 16 * 60 + 52;

function safeUUID() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch {}
  return `run-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

export function normalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return (Math.trunc(seed) >>> 0);
  const text = String(seed ?? '').trim();
  if (!text) return 612;
  if (/^-?\d+$/.test(text)) return (Number(BigInt.asUintN(32, BigInt(text))));
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createInitialState(options = {}) {
  const seed = normalizeSeed(options.seed ?? 612);
  const mode = MODES[options.mode] ? options.mode : 'wanderer';
  const slotId = options.slotId || 'slot-1';
  const runId = options.runId || safeUUID();
  const plots = Array.from({ length: 8 }, (_, i) => {
    const j = i < 4 ? i : i - 4;
    const col = j % 2;
    const row = Math.floor(j / 2);
    const baseZ = i < 4 ? 4.05 : 7.6;
    return {
      id: `plot.station.${i + 1}`,
      index: i,
      x: 7.85 + (col === 0 ? -0.94 : 0.94),
      z: baseZ + (row === 0 ? -0.83 : 0.83),
      unlocked: i < 4,
      moisture: 0.48,
      nutrients: 0.72,
      salt: 0.08,
      disease: 0,
      light: row === 1 ? 'partial' : 'sun',
      heat: false,
      state: 'fallow',
      plant: null,
      everSupported: false,
      wateredByGravity: false,
      lastWateredDay: null,
      lastWateredMinute: null,
      care: [],
    };
  });
  const residents = {};
  for (const resident of Object.values(RESIDENTS)) {
    residents[resident.id] = {
      id: resident.id,
      state: resident.id === 'ilex' ? 'guest' : 'traveling',
      trust: 0,
      home: null,
      bed: null,
      location: resident.home,
      active: resident.id === 'ilex',
      milestones: [],
      project: null,
      lastSeenDay: 0,
    };
  }
  const story = {};
  for (const thread of Object.values(STORY_THREADS)) {
    story[thread.id] = {
      cursor: 0,
      scenes: {},
      deferred: [],
    };
  }

  return {
    schema: SCHEMA_VERSION,
    generation: GENERATION_VERSION,
    gameVersion: GAME_VERSION,
    slotId,
    runId,
    seed,
    mode,
    revision: 0,
    status: 'active', // active | resumable | memorial | retired
    onboarding: { step: 0, moved: 0 },
    // The guided first evening and first morning (see sim/opening.js).
    opening: defaultOpeningState(),
    createdAt: options.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    calendar: {
      day: 1,
      minute: START_MINUTE,
      activeSeconds: 0,
      season: seasonOf(1),
      opening: true,
      gameRemainder: 0,
      signalPending: false,
      signalDays: [],
      lastSignalDay: 0,
      weather: null,
      sleeps: 0,
      rests: 0,
    },
    weather: {
      id: 'clear', name: 'Clearing evening', rain: 0, intensity: 0,
      wind: 0.2, warningUntil: 0, frontName: null, activeTick: 0,
    },
    player: {
      region: 'station',
      // New journeys begin at the west edge of the Last Platform tile, where the
      // looping platform reads as a road rather than a room.
      x: -16.75,
      z: 2.95,
      yaw: 0,
      tool: 'can',
      carrying: null,
      water: WATER_CAN_MAX,
      health: 6,
      energy: 100,
      hunger: 100,
      exposure: 0,
      wet: 0,
      sheltered: true,
      staminaLocked: false,
      lastMovedMinute: 0,
      safeBoundary: { region: 'station', x: -16.75, z: 2.95 },
    },
    inventory: {
      washers: 12,
      items: {
        cup: 1,
        spoon: 1,
        spare_beans: 0,
        cloth: 1,
        rope: 2,
        brace: 1,
        glass_pane: 0,
        loan_cloth: 1,
      },
      seeds: {
        pocket_bean: 4,
        small_carrot: 2,
        rain_radish: 2,
        mirror_cress: 1,
      },
      seedStock: {
        pocket_bean: 4, small_carrot: 2, rain_radish: 2, mirror_cress: 1,
      },
      giftedSeedIds: ['gift-bean-1', 'gift-bean-2', 'gift-bean-3', 'gift-bean-4'],
      meals: {},
      ingredients: {},
      archive: {
        last_bell_bulb: null,
        last_bell_state: 'in_archive', // in_archive | tuning | living | pressed | planted_elsewhere
        casts: 0,
        tests: [],
        drawersOpened: 0,
      },
      tank: { charge: 2, capacity: 6, fromRain: 0 },
      dryStorage: {},
    },
    tools: {
      owned: ['can', 'pole', 'fork'],
      selected: 'can',
      primary: 'can',
      pickBorrowed: false,
      loaned: [],
      discovered: ['can', 'pole', 'fork'],
    },
    skills: {
      cultivation: { points: 0, level: 1, actions: [] },
      fieldcraft: { points: 0, level: 1, actions: [] },
      craft: { points: 0, level: 1, actions: [] },
      cooking: { points: 0, level: 1, actions: [] },
      listening: { points: 0, level: 1, actions: [] },
    },
    plots,
    plant: {
      id: 'plant.station.sixhand',
      name: 'Six-handed roof plant',
      firstCause: null,
      firstSource: null,
      day: null,
      moisture: 0.28,
      open: false,
      sobriety: 0,
      waterings: 0,
      lampLit: false,
      lastWateredDay: null,
      lastWateredMinute: null,
    },
    station: {
      cupTaken: false,
      cupAtPlant: false,
      gutterCleared: false,
      gutterLeafCleared: false,
      gearNutFound: false,
      drawerOpened: false,
      nutSeated: false,
      kettleHeated: false,
      kettlePiped: false,
      paneChoice: 'none', // none | greenhouse | lift | cloth
      clothDial: false,
      firstGesture: null,
      firstEveningResolved: false,
      blinkCompared: false,
      benchDelaySet: false,
      benchAttempts: 0,
      benchLastInterval: null,
      benchDrawerOpen: false,
      gateCastViewed: false,
      uniformChoice: null,
      flagRepaired: false,
      flagThreadColor: null,
      hatchKnocked: false,
      mealCount: 0,
      recipesServed: {},
      favoriteGuestMeal: {},
      quietReturn: false,
      lamplitReturn: false,
      tallies: {},
    },
    home: {
      name: 'The Unnamed Stop',
      named: false,
      phase: 0,
      sharedMeals: 0,
      packedMeals: 0,
      repairedRoutes: [],
      structures: [],
      utilities: { gutter: false, heat: false },
      twoFertilePlots: false,
      assemblyTable: false,
      surveyDrum: false,
      publicService: null,
      servicesActive: [],
      loanRegistry: {},
      lampsLit: 0,
      inhabited: 0,
      entries: [],
      projects: [],
    },
    farm: {
      firstWaterSource: null,
      starterPlanted: 0,
      starterHarvested: 0,
      rowsWatered: 0,
      totalHarvested: 0,
      cropsHarvestedToday: {},
      cropDays: {},
      sameFamilyStreak: {},
      graftSeeds: [],
      beneficialVisits: 0,
      fullTankFromRain: false,
    },
    story,
    clues: {
      drawings: [],
      liftedPin: false,
      brassRubbing: false,
      migrationPrints: false,
      contactBenchSolved: false,
      gateCastSolved: false,
      invitation: false,
      apertureAligned: false,
      invariantApproach: false,
      calibration: { markFilled: false, supportsSet: false, tuned: false },
      echoArch: null,
      negativeDeveloped: false,
      shellStainObservation: false,
      twoStonePledge: false,
      pebbleAction: null,
      oruPattern: null,
      oruExchanges: 0,
      oruLearned: false,
      oruWatched: false,
      oruShadeEarned: false,
      oruShadeSeen: false,
      galleryChoice: null,
      farChairVisited: false,
      envelopeSetDown: false,
      voiceEvents: {},
      people: [],
    },
    stationBench: {
      attempts: [],
      delay: 1,
      cordSnag: false,
      lateReplyAchieved: false,
      solved: false,
    },
    orchard: {
      castsFit: [],
      tuning: { damper: 0, water: false, shutter: false, pitch: 0, tuned: false, startedMinute: null },
      displayChoices: [],
      fieldTests: [],
      bedDrawerOpened: 0,
      disposition: null,
      sedgePresent: true,
    },
    migration: {
      plan: null,
      provisionalPlan: null,
      fenceChoice: null,
      routeTested: false,
      announced: false,
      active: false,
      progress: 0,
      duration: 42,
      outcome: null,
      count: null,
      visitorChoice: null,
      nestLost: false,
      herbBloomed: false,
    },
    mantle: {
      fenChoice: null,
      fenArrangement: null,
      fenCountSeen: false,
      supperChoice: null,
      custody: null,
      keyOwner: null,
      guestMeal: false,
      fenLandingBuilt: false,
      tree: {
        looming: true,
        figure: null,
        relief: null,
      },
    },
    lungworks: {
      toolsBorrowed: false,
      oreStrikes: 0,
      oreFractured: false,
      bestStrike: false,
      ventGustsSurvived: 0,
      heatRestored: false,
      rubbingTaken: false,
      drumRecovered: false,
      tableRecovered: false,
      bypass: { a: false, b: false, c: false },
      choice: null,
    },
    salt: {
      mosaicComplete: false,
      echoSolved: false,
      negativeDeveloped: false,
      chairInspected: false,
      ladderHelp: null,
    },
    engine: {
      waterPolicy: null,
      waterPreviewConfirmed: false,
      modelOpened: false,
      summitReady: false,
      inspectionClear: null,
      witness: null,
      service: null,
      finalAction: null,
      finalReply: null,
      finalReleased: false,
      trainMoved: false,
      finalCommitted: false,
      finalFilmPending: true,
      graduationNear: false,
      graduationFar: false,
      oruPractice: false,
      sideScreenRaised: false,
      lensSet: false,
      irrigationSet: false,
      manualShutters: false,
    },
    // The Last Evening (see content/endgame.js): the four new guests, the
    // tea-caddy errand, the corner lanterns and words, and the morning after.
    evening: {
      guests: Object.fromEntries(EVENING_GUEST_IDS.map((id) => [id, false])),
      teaAsked: false,
      teaCaddy: false,
      lanterns: [false, false, false, false],
      lanternsLit: false,
      words: null,
      teaShared: false,
      morning: Object.fromEntries(EVENING_MORNING_IDS.map((id) => [id, false])),
      morningCard: false,
    },
    frontier: {
      visits: [],
      cells: {},
      grammarsSeen: [],
      soundOutcome: null,
      northOutcome: null,
      southOutcome: null,
      soundFirstSeen: false,
      northSafeLead: false,
      southPathFilled: false,
      bestRing: 0,
      returnedFrom: [],
    },
    smallStories: {
      done: [],
      choices: {},
      nicknames: [],
    },
    invariant: {
      phaseTicks: 0,
      entered: false,
      loops: 0,
      latchedLoops: 0,
      completed: false,
      turnoverWitnessed: false,
      comparedTick: false,
      tactileTrace: false,
      fullMinuteWitnessed: false,
      exits: 0,
      timeCompressedReplay: false,
    },
    residents,
    world: {
      unlocked: ['station'],
      visited: ['station'],
      knownAnchors: {},
      weatherHistory: [],
      dayVisits: {},
      speciesSeen: {},
      flock: { active: false, day: 0, variant: 0, start: 0, duration: 0, cooldownUntilDay: 3 },
      notices: [],
      unseenEvents: [],
    },
    film: {
      events: [],
      ledger: [],
      credit: { mode: 'anonymous', text: '', revision: 0 },
      takes: {},
      screenings: [],
      fullScreening: false,
      lastEditId: 'unrendered',
      exports: [],
      subtitle: 'What We Watered',
      favouriteMoments: [],
      filmSeen: false,
      memorialSeen: false,
    },
    achievements: {
      run: [],
      profile: [],
      evaluatedThroughEvent: 0,
      spoilers: false,
    },
    receipts: {},
    // One-time discoveries, mini-events and resource grants that should not
    // repeat within a playthrough (roof scrap, far bank, crab trade, frontier
    // outcomes). Missing keys mean "not used yet", so old saves stay valid.
    oneShots: {},
    commandCounters: {
      total: 0,
      duplicateCommands: 0,
      pours: 0,
      invalidNumbers: 0,
    },
    qa: {
      stationFixture: false,
      noAmbientRefill: false,
    },
    settings: {
      textScale: 1,
      highContrast: false,
      reducedMotion: false,
      reducedFlashes: false,
      captions: true,
      soundDescriptions: false,
      holdToCharge: true,
      autoTiming: false,
      quality: 'medium',
      handedness: 'right',
      touchControls: true,
      showButtonLabels: true,
      volume: { master: 0.6, music: 0.55, effects: 0.6, ambience: 0.55, voice: 0.8 },
      customDaySpeed: 1,
      customAggression: 1,
      customDamage: 1,
      customDrops: 1,
      customHunger: 1,
      customLoss: 0.2,
      warningAssist: true,
      aimAssist: true,
      timingAssist: false,
      debug: false,
    },
  };
}

export function cloneState(state) {
  if (globalThis.structuredClone) return globalThis.structuredClone(state);
  return JSON.parse(JSON.stringify(state));
}

// Normalise the save-compatible watering fields added with the four-square
// can. Undefined means the square or plant has not been watered yet.
export function ensureWaterState(state) {
  if (!state?.player) return state;
  if (!Number.isFinite(state.player.water)) state.player.water = 0;
  state.player.water = Math.max(0, Math.min(WATER_CAN_MAX, Math.trunc(state.player.water)));
  if (Array.isArray(state.plots)) {
    for (const plot of state.plots) {
      if (plot && plot.lastWateredDay === undefined) plot.lastWateredDay = null;
    }
  }
  if (state.plant && state.plant.lastWateredDay === undefined) state.plant.lastWateredDay = null;
  return state;
}

export function finiteNumber(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

export function assertValidStateNumbers(state) {
  const bad = [];
  const visit = (value, path) => {
    if (typeof value === 'number' && !Number.isFinite(value)) bad.push(path);
    else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) visit(v, `${path}.${k}`);
    }
  };
  visit(state, 'state');
  return bad;
}

export function currentCropInfo(cropId) {
  const crop = CROPS[cropId];
  if (!crop) throw new Error(`Unknown crop ${cropId}`);
  return crop;
}

// A quiet first-steps guide (never a modal tutorial): four small hints that
// follow the opening instead of throwing the player at everything at once.
export function onboardingHint(state, touch = false) {
  const step = state?.onboarding?.step ?? 4;
  if (step >= 4) return null;
  const desktop = [
    ['Move', 'Walk with W A S D, the arrow keys, or click the ground. Hold Shift to sprint. The platform loops at both ends.'],
    ['The cup', 'Follow the platform east. Take the cracked cup by the station sign.'],
    ['The six-handed plant', 'Carry the cup to the six-handed plant and pour it there.'],
    ['The evening signal', 'The 18:12 signal is coming: stay by the red flag.'],
  ];
  const touchRows = [
    ['Move', 'Drag the ring to walk, or tap the ground to walk there. Push the ring to the edge to sprint. The platform loops at both ends.'],
    ['The cup', 'Follow the platform east and tap the cracked cup by the station sign.'],
    ['The six-handed plant', 'Walk to the six-handed plant and tap it to pour the cup there.'],
    ['The evening signal', 'The 18:12 signal is coming: stay by the red flag.'],
  ];
  const rows = touch ? touchRows : desktop;
  const [title, text] = rows[step] || rows[0];
  return { step, title, text };
}
