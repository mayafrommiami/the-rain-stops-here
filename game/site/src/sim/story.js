import {
  STORY_THREADS, VOICE_CUES, FILM_SUBTITLES, BUILDINGS, HOME_THREAD, DISTRICT_GUIDE,
} from '../content/world.js';
import { SIGNAL_MINUTE } from '../content/world.js';
import { EVENING_GUESTS } from '../content/endgame.js';
import { openingGoal, openingDone } from './opening.js';

export const THREAD_ORDER = ['I', 'II', 'III', 'IV', 'V'];

export function sceneThreadId(sceneId) {
  const match = /^([IV]+)\d+$/.exec(String(sceneId || ''));
  return match ? match[1] : null;
}

export function activeScene(state, threadId) {
  const cursor = state.story[threadId]?.cursor || 0;
  if (cursor >= 5) return null;
  return STORY_THREADS[threadId].scenes[cursor];
}

export function completedSceneCount(state) {
  return THREAD_ORDER.reduce((n, id) => n + Math.min(5, state.story[id]?.cursor || 0), 0);
}

export function allThreadsComplete(state) {
  return THREAD_ORDER.every((id) => (state.story[id]?.cursor || 0) >= 5);
}

export function scenePrerequisite(state, sceneId) {
  const threadId = sceneThreadId(sceneId);
  if (!threadId || !state.story[threadId]) return { ok: false, reason: `Unknown scene ${sceneId}.` };
  const cursor = state.story[threadId]?.cursor || 0;
  const sceneIndex = Number(sceneId.match(/\d+$/)?.[0] || 0) - 1;
  if (cursor > sceneIndex) return { ok: false, complete: true, reason: 'Already recorded.' };
  if (cursor < sceneIndex) {
    const previous = STORY_THREADS[threadId].scenes[cursor];
    return { ok: false, reason: `First finish “${previous.title}”.` };
  }
  switch (sceneId) {
    case 'I1':
      return state.calendar.signalPending || state.calendar.lastSignalDay >= 1
        ? { ok: true }
        : { ok: false, reason: 'The platform clock is counting toward 18:12.' };
    case 'I2':
      return state.station.kettleHeated
        ? { ok: true }
        : { ok: false, reason: 'The lift dial is cold. The station kettle has not been lit.' };
    case 'I3':
      return state.clues.drawings.some((d) => d === 'negative' || d === 'rubbing')
        ? { ok: true }
        : { ok: false, reason: 'The teaching bench has nothing to copy yet. Salt keeps a negative; the Lungworks keeps a rubbing.' };
    case 'I4':
      return state.station.benchDrawerOpen
        ? { ok: true }
        : { ok: false, reason: 'The catch-tray drawer is still shut. The teaching bench keeps its matching test.' };
    case 'I5':
      return endingInvitationStatus(state).ready
        ? { ok: true }
        : { ok: false, reason: endingInvitationStatus(state).reason };
    case 'II1':
      return state.world.unlocked.includes('ward')
        ? { ok: true }
        : { ok: false, reason: 'The way down to the Ward is cold. The station kettle has not been lit.' };
    case 'II2':
    case 'II3':
      return { ok: true };
    case 'II4':
      return state.home.phase >= 2
        ? { ok: true }
        : { ok: false, reason: 'The keeper’s table has room for one bowl. A roof supper would need a kitchen.' };
    case 'II5':
      return state.home.phase >= 3 && state.home.assemblyTable
        ? { ok: true }
        : { ok: false, reason: 'The assembly table is bare. The survey drum is still down in the Lungworks.' };
    case 'III1':
      return state.world.unlocked.includes('canopy')
        ? { ok: true }
        : { ok: false, reason: 'The hand-tow has not taken up its rope. The station kettle is still cold.' };
    case 'III2':
    case 'III3':
      return { ok: true };
    case 'III4':
      return state.migration.plan
        ? { ok: true }
        : { ok: false, reason: 'The herd has not crossed yet. The east-span winch model still has a loose girder.' };
    case 'III5':
      return state.migration.outcome
        ? { ok: true }
        : { ok: false, reason: 'The crossing has not happened yet. The refuge tent is dry and the moss is quiet.' };
    case 'IV1':
      return state.world.unlocked.includes('orchard')
        ? { ok: true }
        : { ok: false, reason: 'A high path must open toward the Red Orchard.' };
    case 'IV2':
      return state.inventory.archive.last_bell_bulb
        ? { ok: true }
        : { ok: false, reason: 'The archive cradle is empty. An intact Last Bell bulb is still out in the orchard.' };
    case 'IV3':
      return state.orchard.tuning.tuned
        ? { ok: true }
        : { ok: false, reason: 'The bloom has not come through its dark interval yet.' };
    case 'IV4':
      return state.orchard.fieldTests.length >= 2
        ? { ok: true }
        : { ok: false, reason: 'The bench has not been tried two different ways yet.' };
    case 'IV5':
      return state.orchard.bedDrawerOpened >= 2
        ? { ok: true }
        : { ok: false, reason: 'A few archive drawers are still shut. The Last Bell can wait one more morning.' };
    case 'V1':
      return { ok: true };
    case 'V2':
      return state.clues.invitation
        ? { ok: true }
        : { ok: false, reason: 'A glint repeats at the kitchen shutter with no glass to explain it.' };
    case 'V3':
      return state.clues.calibration.tuned && state.invariant.completed
        ? { ok: true }
        : { ok: false, reason: 'The Invariant has not kept the vane’s minute yet.' };
    case 'V4':
      return state.clues.oruLearned || state.clues.oruWatched
        ? { ok: true }
        : { ok: false, reason: 'Oru has not answered from the far grass yet.' };
    case 'V5':
      return endingInvitationStatus(state).ready
        ? { ok: true }
        : { ok: false, reason: endingInvitationStatus(state).reason };
    default:
      return { ok: false, reason: 'Unknown scene prerequisite.' };
  }
}

export function completeScene(state, sceneId, disposition = null, data = {}) {
  const threadId = sceneThreadId(sceneId);
  if (!threadId || !state.story[threadId]) return { ok: false, reason: `Unknown scene ${sceneId}.` };
  const cursor = state.story[threadId].cursor;
  const expected = STORY_THREADS[threadId].scenes[cursor]?.id;
  if (expected !== sceneId) return { ok: false, reason: `Expected ${expected || 'no scene'} before ${sceneId}.` };
  const check = scenePrerequisite(state, sceneId);
  if (!check.ok) return check;
  const record = {
    id: sceneId,
    disposition,
    day: state.calendar.day,
    minute: state.calendar.minute,
    data,
  };
  state.story[threadId].scenes[sceneId] = record;
  state.story[threadId].cursor += 1;
  return {
    ok: true,
    record,
    events: [{ type: 'story_completed', sceneId, threadId, disposition, ...data }],
  };
}

// While the guided opening runs, the journal, map and pause card carry exactly
// one lead: the current First Step in the same words as the guide card. The
// five valley threads arrive when the opening hands them over.
function openingLead(state) {
  const goal = openingGoal(state);
  if (!goal) return null;
  const thread = STORY_THREADS.I;
  return {
    thread: { id: thread.id, name: thread.name, color: thread.color },
    scene: {
      id: `${goal.index}/${goal.total}`,
      title: goal.title,
      hint: goal.why || goal.hint,
      region: 'station',
    },
    complete: false,
    ready: true,
    reason: null,
    threadName: thread.name,
    color: thread.color,
  };
}

// Canopy hints name the landmark the keeper is standing beside: every scene of
// thread III is a short walk from the living bridge ramp at the centre of the
// golden path, so the lead says which way to go and not only what to do.
const CANOPY_LEAD_HINTS = Object.freeze({
  III1: 'Moss prints cross the golden path west of the living bridge ramp, each as wide as a leaf.',
  III2: 'An old boundary fence splits the golden path east of the living bridge ramp. Something small has been squeezing through the slats.',
  III3: 'The east-span winch model sits a little further east along the path. One girder is still loose.',
  III4: 'A yellow refuge tent stands off the south side of the path, facing a quiet stretch of moss.',
  III5: 'A visitors’ book lies open beside the wind organ, east of the winch. The last page is blank.',
});

export function activeLeads(state) {
  const opening = openingLead(state);
  if (opening) return [opening];
  const leads = THREAD_ORDER.map((threadId) => {
    const thread = STORY_THREADS[threadId];
    const active = activeScene(state, threadId);
    if (!active) {
      return { thread, scene: null, complete: true, threadName: thread.name, color: thread.color };
    }
    const scene = CANOPY_LEAD_HINTS[active.id] ? { ...active, hint: CANOPY_LEAD_HINTS[active.id] } : active;
    const req = scenePrerequisite(state, active.id);
    return {
      thread, scene, complete: false, ready: req.ok, reason: req.reason || null,
      threadName: thread.name, color: thread.color, hook: thread.hook || '',
    };
  });
  // The HUD lead and the pause card show the first incomplete thread. A keeper
  // standing in a district sees that district's own open scene first, so the
  // Saffron Canopy's hints (and its living bridge ramp) lead while the keeper
  // is actually in the canopy. Other threads keep their order and the list
  // still holds every thread.
  const here = state?.player?.region;
  if (here) {
    const at = leads.findIndex((l) => !l.complete && l.scene?.region === here);
    if (at > 0) leads.unshift(...leads.splice(at, 1));
  }
  return leads;
}

// The one lead the HUD should carry next. Like a Rune Factory request board it
// always offers something the keeper can do now: a ready scene in the district
// they stand in first, then the first ready scene of any unlocked district,
// and only then a scene that is still waiting on a prerequisite. (The old
// "first incomplete thread" rule left the HUD on thread I's blocked Inspection
// step while the Ward and Canopy threads sat ready and unmentioned.) The full
// list of five threads stays in the field book exactly as activeLeads() orders
// it, and the opening lead still wins while the guided opening runs.
export function featuredLead(state) {
  const leads = activeLeads(state);
  const open = leads.filter((l) => !l.complete);
  if (!open.length) return null;
  const here = state?.player?.region;
  if (here) {
    const own = open.find((l) => l.scene?.region === here && l.ready);
    if (own) return own;
  }
  const unlocked = new Set(state?.world?.unlocked || []);
  const ready = open.find((l) => l.ready && (!l.scene?.region || unlocked.has(l.scene.region)));
  return ready || open[0];
}

// Rune Factory's "orders": the short homestead chain that is easy to miss
// because no thread names it. A shared kettle bowl, two growing squares and
// the greenhouse pane or cloth open Home; after that the build board takes
// over and the kitchen is the first thing worth raising. Pure and quiet: null
// while the opening still owns the next step, and null once the kitchen stands.
export function homeOrder(state) {
  const st = state?.station; const home = state?.home;
  if (!st || !home || !st.kettleHeated) return null;
  if (!((home.sharedMeals || 0) + (home.packedMeals || 0) > 0)) {
    return {
      id: 'home_bowl', region: 'station', anchor: 'kettle', icon: ['misc', 'flame'],
      title: 'Share a kettle bowl',
      hint: 'The station kettle is warm. The first bowl of the day is ready to share.',
    };
  }
  if ((home.phase || 0) < 2) {
    const fertile = (state.plots || []).filter((p) => p.everSupported).length;
    if (fertile < 2) {
      return {
        id: 'home_squares', region: 'station', anchor: 'beds', icon: ['crop', 'pocket_bean'],
        title: 'Tend two garden squares',
        hint: 'Two of the four starter squares are still bare. Plant them and keep the soil dark.',
      };
    }
    const route = (home.repairedRoutes || []).some((r) => r === 'lift-glass' || r === 'lift-cloth');
    if (!route) {
      return {
        id: 'home_pane', region: 'station', anchor: 'greenhouse', icon: ['misc', 'wrench'],
        title: 'Patch the greenhouse',
        hint: 'The greenhouse has a torn pane and a loose cloth. Either one, sent up by the lift, would close the gap.',
      };
    }
    return null;
  }
  const structures = home.structures || [];
  if (!structures.some((s) => s && s.planId === 'kitchen')) {
    return {
      id: 'home_kitchen', region: 'station', anchor: 'shelter', icon: ['misc', 'hand'],
      title: 'Raise the kitchen',
      hint: 'The house has rooms but no hearth. A kitchen would warm it.',
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Narrative direction beyond the five threads.
//
// Rune Factory gave the shape: a main thread for each place, plus a home
// thread that teaches cooking, the table and building. Rain World gave the
// tone: the world is the story, each district is waiting for one thing, and
// the game says it in a short line rather than a wall of text. These exports
// are the pure half; ui/shell.js puts them on the HUD lead chip and shows
// each home step once as a quiet toast.

function homeStepDone(state, key) {
  switch (key) {
    case 'twoFertile':
      return Boolean(state.home?.twoFertilePlots) || (state.plots || []).filter((p) => p.everSupported).length >= 2;
    case 'sharedMeal':
      return ((state.home?.sharedMeals || 0) + (state.home?.packedMeals || 0)) > 0;
    case 'liftRepaired': {
      const routes = state.home?.repairedRoutes || [];
      return routes.includes('lift-glass') || routes.includes('lift-cloth');
    }
    case 'built':
      return (state.home?.structures || []).some((b) => b && b.active);
    case 'cooked':
      return (state.skills?.cooking?.points || 0) > 0;
    default:
      return false;
  }
}

function guideDone(state, key) {
  switch (key) {
    case 'toolsBorrowed': return Boolean(state.lungworks?.toolsBorrowed);
    case 'oreFractured': return Boolean(state.lungworks?.oreFractured);
    case 'rubbingTaken': return Boolean(state.lungworks?.rubbingTaken);
    case 'heat': return Boolean(state.home?.utilities?.heat);
    case 'drumRecovered': return Boolean(state.lungworks?.drumRecovered);
    case 'tableRecovered': return Boolean(state.lungworks?.tableRecovered);
    case 'mosaic': return Boolean(state.salt?.mosaicComplete);
    case 'echoSolved': return Boolean(state.salt?.echoSolved);
    case 'negativeDeveloped': return Boolean(state.salt?.negativeDeveloped);
    case 'saltChair': return Boolean(state.salt?.chairInspected);
    case 'engineModel': return Boolean(state.engine?.waterPolicy);
    case 'engineChair': return Boolean(state.engine?.farChairVisited);
    case 'soundMoor': return Boolean(state.oneShots?.['sound:moor']);
    case 'soundObserve': return Boolean(state.oneShots?.['sound:observe']);
    case 'soundOutcome': return Boolean(state.frontier?.soundOutcome);
    case 'northOutcome': return Boolean(state.frontier?.northOutcome);
    case 'southOutcome': return Boolean(state.frontier?.southOutcome);
    default: return false;
  }
}

// The keeper's home thread in order, with whether each step is done and
// whether it can be done yet (building waits for Home's second phase).
export function homeSteps(state) {
  if (!state) return [];
  const open = openingDone(state);
  const phase2 = (state.home?.phase ?? 0) >= 2;
  return HOME_THREAD.steps.map((step) => ({
    id: step.id, title: step.title, hint: step.hint, pulse: step.pulse || null,
    done: open && homeStepDone(state, step.doneKey),
    ready: !open ? false : step.id === 'H4' ? phase2 : true,
  }));
}

// The next home step as a lead-shaped card, or null once the opening is done
// and every home step is complete.
export function homeLead(state) {
  if (!state || !openingDone(state)) return null;
  const next = homeSteps(state).find((step) => !step.done);
  if (!next) return null;
  return {
    thread: { id: HOME_THREAD.id, name: HOME_THREAD.name, color: HOME_THREAD.color },
    scene: { id: `home-${next.id}`, title: next.title, hint: next.hint, region: 'station' },
    complete: false,
    ready: next.ready,
    reason: null,
    threadName: HOME_THREAD.name,
    color: HOME_THREAD.color,
    home: true,
    stepId: next.id,
  };
}

// What the keeper should do next wherever they are standing. A district with
// an open thread scene leads with it (the same order and hints as
// activeLeads). A district without one (Lungworks, Salt, the outer rings, or
// a thread already finished) leads with its own next concrete thing.
export function districtObjective(state) {
  const region = state?.player?.region;
  if (!state || !region || !openingDone(state)) return null;
  const local = activeLeads(state).find((lead) => !lead.complete && lead.scene?.region === region);
  if (local) return { ...local, local: true };
  const guide = DISTRICT_GUIDE[region];
  if (!guide || !guide.steps || !guide.steps.length) return null;
  const step = guide.steps.find((item) => !guideDone(state, item.doneKey));
  if (!step) return null;
  return {
    thread: { id: '', name: guide.name, color: guide.color },
    scene: { id: `here-${step.id}`, title: step.title, hint: step.hint, region },
    complete: false,
    ready: true,
    reason: null,
    threadName: guide.name,
    color: guide.color,
    local: true,
    here: true,
  };
}

// One-time HUD prompts. The Leads menu is named once when the opening hands
// over, and every home step gets one short toast the first time it becomes
// the next thing (cooking, the greenhouse choice, building, a kitchen meal).
// The caller marks the returned keys in state.oneShots after showing them.
export const LEADS_PROMPT_KEY = 'hint:leads-menu';
export const HOME_GROWN_KEY = 'hint:home-grown';

export function leadsPrompt(state) {
  if (!state || !openingDone(state)) return null;
  if (state.oneShots?.[LEADS_PROMPT_KEY]) return null;
  return { keys: [LEADS_PROMPT_KEY], text: 'Open the journal (J): its Leads tab lists every open thread.', pulse: 'journal' };
}

export function homeNudge(state, home = homeLead(state)) {
  if (!state || !home || home.ready === false) return null;
  const key = `hint:home:${home.stepId}`;
  if (state.oneShots?.[key]) return null;
  const step = HOME_THREAD.steps.find((item) => item.id === home.stepId);
  const grown = (state.home?.phase ?? 0) >= 2 && !state.oneShots?.[HOME_GROWN_KEY];
  if (grown) {
    return { keys: [HOME_GROWN_KEY, key], text: HOME_THREAD.grown, pulse: step?.pulse || null };
  }
  return { keys: [key], text: `At home: ${home.scene.title}. ${home.scene.hint}`, pulse: step?.pulse || null };
}

export function firstActivePublicService(state) {
  const active = state.home.servicesActive || [];
  if (active.length === 0) return null;
  return active.find((id) => BUILDINGS[id]?.service) || null;
}

export function endingInvitationStatus(state) {
  const missing = [];
  if ((state.story.I.cursor || 0) < 4) missing.push('a gate not yet read');
  if ((state.story.II.cursor || 0) < 4) missing.push('a supper not yet shared');
  if ((state.story.III.cursor || 0) < 4) missing.push('a crossing not yet counted');
  if ((state.story.IV.cursor || 0) < 5) missing.push('an ordinary morning not yet chosen');
  if ((state.story.V.cursor || 0) < 4) missing.push('a chair not yet answered');
  if (!firstActivePublicService(state)) missing.push('a public service not yet kept');
  if (state.calendar.signalPending) missing.push('the 18:12 signal still waiting');
  let reason = missing.length ? `Still needed: ${missing.join('; ')}.` : 'The summit invitation is open.';
  // Once the invitation is open, the Last Evening Company is the other thing
  // worth saying out loud — four guests around the valley can still be won.
  if (!missing.length && state.evening && !state.engine?.finalCommitted) {
    const came = EVENING_GUESTS.filter((g) => state.evening.guests?.[g.id]).length;
    if (came === 0) reason += ' Four chairs at the long table are still empty.';
    else if (came < EVENING_GUESTS.length) reason += ` ${came}/${EVENING_GUESTS.length} guests are coming.`;
    else reason += ' Everyone is here for the last evening.';
  }
  return {
    ready: missing.length === 0,
    missing,
    reason,
  };
}

export function summitChecklist(state) {
  const invitation = endingInvitationStatus(state);
  const pending = [];
  if ((state.story.II.cursor || 0) < 5) pending.push('II5: a right of entry is still unset at the Lungworks table');
  if ((state.story.III.cursor || 0) < 5) pending.push('III5: the migration report is not yet in the visitors’ book');
  const water = state.engine.waterPolicy;
  const service = state.engine.service;
  const clear = state.engine.inspectionClear;
  const witness = state.engine.witness;
  const readyToBegin =
    invitation.ready && pending.length === 0 && Boolean(water) && Boolean(service) &&
    clear !== null && Boolean(witness) && !state.engine.finalCommitted;
  return { invitation, pending, water, service, clear, witness, readyToBegin };
}

export function evaluateClearance(state, service, waterPolicy = state.engine.waterPolicy) {
  const built = new Set(state.home.structures.map((b) => b.planId));
  const structureActive = (id) => state.home.structures.some((b) => b.planId === id && b.active !== false);
  const waterOk = waterPolicy !== 'stairs'
    ? state.migration.plan !== 'standBack' || structureActive('raised_bridge')
    : Boolean(state.migration.outcome);
  if (service === 'elevated') {
    const structure = structureActive('raised_bridge');
    const support = structure || state.home.servicesActive.includes('raised_bridge');
    return {
      clear: Boolean(support && (state.migration.plan === 'raised' || structureActive('raised_bridge')) && waterOk),
      details: support
        ? (waterOk ? 'Pier supports stay above the high water.' : 'The chosen water covers the upper landing.')
        : 'Nothing holds the upper landing above the high water yet.',
    };
  }
  if (service === 'seasonal') {
    const tested = state.migration.plan === 'seasonal' || state.migration.plan === 'raised';
    const gate = state.migration.routeTested || structureActive('raised_bridge');
    return {
      clear: Boolean(tested && gate && waterOk),
      details: gate && tested
        ? 'The seasonal gate has a tested clear interval.'
        : 'The seasonal gate has no tested clear interval yet.',
    };
  }
  if (service === 'ferry') {
    const ferry = structureActive('ferry_pier') || state.migration.plan === 'ferry' || state.home.servicesActive.includes('ferry_pier');
    return {
      clear: Boolean(ferry),
      details: ferry ? 'The ferry keeps a dry route while the rails stay closed.' : 'No ferry landing is built, and the rails are still closed.',
    };
  }
  return { clear: false, details: 'No service has been chosen for the line.' };
}

export function inspection(input = {}) {
  const action = input.action;
  const far = input.far || input.witness || 'none';
  const service = input.service;
  const learned = Boolean(input.learned);
  const lens = Boolean(input.lens);
  const practiced = Boolean(input.practiced);
  const visible = Boolean(input.visible ?? (lens || input.sideScreen));
  const clear = Boolean(input.clear);
  const openService = service === 'elevated' || service === 'seasonal';

  let reply = 'none';
  if (action === 'raise' || action === 'pass') {
    if (far === 'oru' && action === 'raise') {
      // A friendly Oru reply only requires a sightline. A qualified release
      // additionally requires the clear far lens and witnessed practice.
      if (learned && visible) reply = 'oru';
    } else if (far === 'graduate') {
      reply = 'graduate';
    }
  }
  const qualifiedWitness =
    (far === 'oru' && action === 'raise' && learned && practiced && lens) ||
    (far === 'graduate' && (action === 'raise' || action === 'pass'));
  const released = Boolean(qualifiedWitness && reply !== 'none' && clear && openService);
  return { reply, released };
}

export function deriveInspectionInput(state) {
  const validNear = state.engine.finalAction !== 'pass' || state.engine.graduationNear;
  return {
    action: state.engine.finalAction,
    clear: Boolean(state.engine.inspectionClear),
    service: state.engine.service,
    far: state.engine.witness || 'none',
    learned: state.clues.oruLearned,
    lens: Boolean(state.engine.lensSet || state.engine.manualShutters),
    practiced: Boolean(state.engine.oruPractice),
    visible: Boolean(
      state.engine.lensSet ||
      state.engine.manualShutters ||
      (state.engine.sideScreenRaised && (state.engine.galleryChoice === 'irrigation' || state.engine.irrigationSet)),
    ),
    validNear,
  };
}

export function voice(input = {}) {
  const cue = VOICE_CUES[input.cue];
  if (!cue) return false;
  if (!input.approved || input.muted) return false;
  if (!input.decoded || !input.present || !input.inCut) return false;
  if (input.event !== cue.event || input.actor !== cue.speaker) return false;
  const frames = Number(input.frames);
  if (!Number.isFinite(frames) || frames <= 0 || frames > cue.maxFrames) return false;
  return true;
}

export function setResidentPresenceForScene(state, sceneId) {
  const thread = sceneThreadId(sceneId);
  if (thread === 'IV' && state.residents.sedge) {
    state.orchard.sedgePresent = !['departed', 'traveling'].includes(state.residents.sedge.state) || state.residents.sedge.location === 'orchard';
  }
  return true;
}

export function chooseFilmSubtitle(state) {
  if (state.engine.waterPolicy === 'stairs') return FILM_SUBTITLES.stairs;
  if (state.engine.waterPolicy === 'rain') return FILM_SUBTITLES.rain;
  if (state.engine.finalAction === 'rest') return FILM_SUBTITLES.rest;
  if (state.engine.finalAction === 'pass') return FILM_SUBTITLES.pass;
  if (state.engine.service === 'seasonal') return FILM_SUBTITLES.seasonal;
  if (state.engine.finalReply === 'oru') return FILM_SUBTITLES.oru_reply;
  return FILM_SUBTITLES.cup_first;
}

export function endingSummary(state) {
  const e = state.engine;
  const replies = {
    oru: 'Oru answers from the far bank.',
    graduate: 'The far inspector raises what they carried.',
    none: 'No reply crosses the cutting.',
  };
  const actions = {
    raise: 'Purl raises the flag.', pass: 'Purl passes the flag to a trained keeper.',
    rest: 'Purl sits and lets the evening arrive.',
  };
  const policies = {
    sky: 'High basin holds the storm; lower pools run clean.',
    stairs: 'The lower Ward takes the water; terraces become home.',
    rain: 'The reservoir follows the rain.',
  };
  const services = {
    elevated: 'An elevated railway serves after a clear inspection.',
    seasonal: 'A seasonal gate opens in the tested interval.',
    ferry: 'The railway stays closed; the ferry runs.',
  };
  const current = {
    action: e.finalAction,
    service: e.service,
    reply: e.finalReply,
    released: e.finalReleased,
    trainMoved: e.trainMoved,
    waterPolicy: e.waterPolicy,
    filmSubtitle: chooseFilmSubtitle(state),
  };
  return {
    ...current,
    title: chooseFilmSubtitle(state),
    actionLine: actions[e.finalAction] || 'The evening has not been chosen.',
    replyLine: replies[e.finalReply] || replies.none,
    policyLine: policies[e.waterPolicy] || 'No water policy has been committed.',
    serviceLine: services[e.service] || 'No service was chosen.',
  };
}
