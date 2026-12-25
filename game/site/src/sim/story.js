import {
  STORY_THREADS, VOICE_CUES, FILM_SUBTITLES, BUILDINGS,
} from '../content/world.js';
import { SIGNAL_MINUTE } from '../content/world.js';
import { EVENING_GUESTS } from '../content/endgame.js';
import { openingGoal } from './opening.js';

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
        : { ok: false, reason: 'Be on the platform when the clock reaches 18:12.' };
    case 'I2':
      return state.station.kettleHeated
        ? { ok: true }
        : { ok: false, reason: 'Heat the station kettle first.' };
    case 'I3':
      return state.clues.drawings.some((d) => d === 'negative' || d === 'rubbing')
        ? { ok: true }
        : { ok: false, reason: 'Bring a Salt negative or a Lungworks rubbing.' };
    case 'I4':
      return state.station.benchDrawerOpen
        ? { ok: true }
        : { ok: false, reason: 'Finish the two-contact test to open the drawer.' };
    case 'I5':
      return endingInvitationStatus(state).ready
        ? { ok: true }
        : { ok: false, reason: endingInvitationStatus(state).reason };
    case 'II1':
      return state.world.unlocked.includes('ward')
        ? { ok: true }
        : { ok: false, reason: 'Heat the kettle to reach the Drowned Ward.' };
    case 'II2':
    case 'II3':
      return { ok: true };
    case 'II4':
      return state.home.phase >= 2
        ? { ok: true }
        : { ok: false, reason: 'Open Home before setting the roof table.' };
    case 'II5':
      return state.home.phase >= 3 && state.home.assemblyTable
        ? { ok: true }
        : { ok: false, reason: 'Recover the survey drum, then set the table.' };
    case 'III1':
      return state.world.unlocked.includes('canopy')
        ? { ok: true }
        : { ok: false, reason: 'Heat the kettle to reach the Saffron Canopy.' };
    case 'III2':
    case 'III3':
      return { ok: true };
    case 'III4':
      return state.migration.plan
        ? { ok: true }
        : { ok: false, reason: 'Test a plan at the east-span winch first.' };
    case 'III5':
      return state.migration.outcome
        ? { ok: true }
        : { ok: false, reason: 'Wait in shelter for the announced crossing.' };
    case 'IV1':
      return state.world.unlocked.includes('orchard')
        ? { ok: true }
        : { ok: false, reason: 'A high path must open toward the Red Orchard.' };
    case 'IV2':
      return state.inventory.archive.last_bell_bulb
        ? { ok: true }
        : { ok: false, reason: 'Recover the intact Last Bell bulb first.' };
    case 'IV3':
      return state.orchard.tuning.tuned
        ? { ok: true }
        : { ok: false, reason: 'Bring the bloom through its dark interval first.' };
    case 'IV4':
      return state.orchard.fieldTests.length >= 2
        ? { ok: true }
        : { ok: false, reason: 'Run two distinct field tests at the bench.' };
    case 'IV5':
      return state.orchard.bedDrawerOpened >= 2
        ? { ok: true }
        : { ok: false, reason: 'Open the spare drawers before choosing.' };
    case 'V1':
      return { ok: true };
    case 'V2':
      return state.clues.invitation
        ? { ok: true }
        : { ok: false, reason: 'Compare the kitchen glint to get Spindle’s letter.' };
    case 'V3':
      return state.clues.calibration.tuned && state.invariant.completed
        ? { ok: true }
        : { ok: false, reason: 'Carry the vane through the Invariant, then tune it.' };
    case 'V4':
      return state.clues.oruLearned || state.clues.oruWatched
        ? { ok: true }
        : { ok: false, reason: 'Meet Oru after calibration. Teach or watch.' };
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
  III1: 'Match the moss prints to a leaf tracing. They lie on the golden path just west of the living bridge ramp.',
  III2: 'The old boundary fence stands just east of the living bridge ramp. Get past it without hurting the parents.',
  III3: 'Test one plan on the east-span winch model, a little further east along the path.',
  III4: 'Wait in the yellow refuge tent on the south side of the path for the crossing.',
  III5: 'Count the crossing at the visitors’ book and wind organ, east of the winch.',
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
      threadName: thread.name, color: thread.color,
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

export function firstActivePublicService(state) {
  const active = state.home.servicesActive || [];
  if (active.length === 0) return null;
  return active.find((id) => BUILDINGS[id]?.service) || null;
}

export function endingInvitationStatus(state) {
  const missing = [];
  if ((state.story.I.cursor || 0) < 4) missing.push('The closed gate');
  if ((state.story.II.cursor || 0) < 4) missing.push('Three bowls too many');
  if ((state.story.III.cursor || 0) < 4) missing.push('The procession');
  if ((state.story.IV.cursor || 0) < 5) missing.push('An ordinary morning');
  if ((state.story.V.cursor || 0) < 4) missing.push('A chair across the river');
  if (!firstActivePublicService(state)) missing.push('a public service');
  if (state.calendar.signalPending) missing.push('the 18:12 signal');
  let reason = missing.length ? `Still needed: ${missing.join('; ')}.` : 'The summit invitation is open.';
  // Once the invitation is open, the Last Evening Company is the other thing
  // worth saying out loud — four guests around the valley can still be won.
  if (!missing.length && state.evening && !state.engine?.finalCommitted) {
    const came = EVENING_GUESTS.filter((g) => state.evening.guests?.[g.id]).length;
    if (came === 0) reason += ' Four guests can still be asked (Inspect with C).';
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
  if ((state.story.II.cursor || 0) < 5) pending.push('II5: right of entry');
  if ((state.story.III.cursor || 0) < 5) pending.push('III5: migration report');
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
        : 'No raised bridge. Build one or choose seasonal or ferry.',
    };
  }
  if (service === 'seasonal') {
    const tested = state.migration.plan === 'seasonal' || state.migration.plan === 'raised';
    const gate = state.migration.routeTested || structureActive('raised_bridge');
    return {
      clear: Boolean(tested && gate && waterOk),
      details: gate && tested
        ? 'The seasonal gate has a tested clear interval.'
        : 'Test the seasonal plan, then keep the high route open.',
    };
  }
  if (service === 'ferry') {
    const ferry = structureActive('ferry_pier') || state.migration.plan === 'ferry' || state.home.servicesActive.includes('ferry_pier');
    return {
      clear: Boolean(ferry),
      details: ferry ? 'The ferry keeps a dry route while the rails stay closed.' : 'Open a ferry landing or choose a rail service.',
    };
  }
  return { clear: false, details: 'Choose a service before checking the route.' };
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
