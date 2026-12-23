// The Last Evening: the host, the company, the ceremony and the morning after.
// Pure state machine on top of the existing summit flow. Nothing here is
// required to finish the game — every beat is optional and idempotent, and the
// classic route (begin → final_raise/pass/rest at the flag) is untouched.
import {
  EVENING_GUESTS, EVENING_WORDS, EVENING_MORNING, EVENING_GUEST_IDS, EVENING_MORNING_IDS,
  guestById, wordById, morningById, eveningSummaryLines,
} from '../content/endgame.js';
import { endingInvitationStatus } from './story.js';
import { emit } from './commands.js';
import { evaluateAchievements } from './achievements.js';

export function defaultEveningState() {
  return {
    guests: Object.fromEntries(EVENING_GUEST_IDS.map((id) => [id, false])),
    teaAsked: false,
    teaCaddy: false,
    lanterns: [false, false, false, false],
    lanternsLit: false,
    words: null,
    teaShared: false,
    morning: Object.fromEntries(EVENING_MORNING_IDS.map((id) => [id, false])),
    morningCard: false,
  };
}

/** Fill in any missing evening fields (old saves, partial fixtures). */
export function ensureEvening(state) {
  if (!state || typeof state !== 'object') return defaultEveningState();
  const d = defaultEveningState();
  if (!state.evening || typeof state.evening !== 'object') state.evening = d;
  const ev = state.evening;
  const oldGuests = ev.guests && typeof ev.guests === 'object' ? ev.guests : {};
  const oldMorning = ev.morning && typeof ev.morning === 'object' ? ev.morning : {};
  ev.guests = Object.fromEntries(EVENING_GUEST_IDS.map((id) => [id, Boolean(oldGuests[id])]));
  ev.morning = Object.fromEntries(EVENING_MORNING_IDS.map((id) => [id, Boolean(oldMorning[id])]));
  void d;
  if (!Array.isArray(ev.lanterns)) ev.lanterns = d.lanterns.slice();
  while (ev.lanterns.length < 4) ev.lanterns.push(false);
  ev.lanterns = ev.lanterns.slice(0, 4).map(Boolean);
  for (const k of ['teaAsked', 'teaCaddy', 'lanternsLit', 'teaShared', 'morningCard']) {
    if (typeof ev[k] !== 'boolean') ev[k] = false;
  }
  if (!EVENING_WORDS.some((w) => w.id === ev.words)) ev.words = null;
  return ev;
}

/** True while guests can still be won over (invitation open or evening begun). */
export function eveningOpen(state) {
  if (!state?.engine || state.engine.finalCommitted) return false;
  if (state.engine.lastEveningBegun) return true;
  try { return endingInvitationStatus(state).ready; } catch { return false; }
}

/** True once the evening is committed: the world stays open and the morning rounds unlock. */
export function eveningAfter(state) {
  return Boolean(state?.engine?.finalCommitted);
}

export function eveningStatus(state) {
  const ev = ensureEvening(state);
  const guests = EVENING_GUESTS.map((g) => ({ ...g, came: Boolean(ev.guests[g.id]), lit: Boolean(ev.lanterns[g.lantern]) }));
  const guestCount = guests.filter((g) => g.came).length;
  const lanternCount = ev.lanterns.filter(Boolean).length;
  const morning = EVENING_MORNING.map((m) => ({ ...m, done: Boolean(ev.morning[m.id]) }));
  const morningCount = morning.filter((m) => m.done).length;
  const anyDarkGuest = guests.some((g) => g.came && !g.lit);
  return {
    open: eveningOpen(state),
    after: eveningAfter(state),
    begun: Boolean(state?.engine?.lastEveningBegun),
    guests, guestCount, guestTotal: EVENING_GUESTS.length,
    lanterns: ev.lanterns.slice(), lanternCount,
    canLight: eveningOpen(state) && (anyDarkGuest || (!ev.lanternsLit && lanternCount === 0)),
    words: ev.words, wordsLabel: wordById(ev.words)?.line || null, wordsChoice: wordById(ev.words)?.label || null,
    teaAsked: ev.teaAsked, teaCaddy: ev.teaCaddy, teaShared: ev.teaShared,
    canTea: eveningOpen(state) && Boolean(ev.guests.sallow) && ev.teaCaddy && !ev.teaShared,
    morning, morningCount, morningTotal: morning.length, morningCard: ev.morningCard,
    summary: eveningSummaryLines(state),
  };
}

function finish(state, ok, events = [], extra = {}) {
  const ach = evaluateAchievements(state);
  return { ok, events: [...events, ...ach.events], achievements: ach.newly, ...extra };
}

const say = (text, speaker = null, choices = null) => ({ dialogue: { speaker, text }, ...(choices ? { choices } : {}) });

// ---------------------------------------------------------------------------
// Choices offered at anchors in the world (Inspect list + E prompt).
// Returned items match availableInteractions(): { id, label, detail, enabled, reason }.
// ---------------------------------------------------------------------------
export function eveningChoices(state, region, anchor) {
  const list = [];
  if (!state || !region || !anchor) return list;
  const ev = ensureEvening(state);
  if (eveningAfter(state)) {
    for (const m of EVENING_MORNING) {
      if (m.region !== region || !m.anchors.includes(anchor)) continue;
      if (ev.morning[m.id]) continue;
      list.push({ id: m.choice, label: m.label, detail: m.detail, enabled: true, reason: '', evening: true });
    }
    return list;
  }
  if (!eveningOpen(state)) return list;
  // The ceremony beats sit beside the final gesture at the red flag.
  if (region === 'station' && anchor === 'flag' && state.engine?.lastEveningBegun && !state.engine?.finalCommitted) {
    const st = eveningStatus(state);
    list.push({ id: 'eg_gaze', label: 'Look at who came', detail: 'Who is here, and who is still missing.', enabled: true, reason: '', evening: true });
    list.push({ id: 'eg_lanterns', label: 'Light the corner lanterns', detail: st.canLight ? 'One corner for each guest, and one for Purl.' : 'Nothing left to light.', enabled: st.canLight, reason: 'Nothing left to light.', evening: true });
    list.push({ id: 'eg_words', label: 'Choose what the flag will say', detail: st.wordsChoice ? `Now: ${st.wordsChoice}` : 'Come back. Stay a while. I will wait with you.', enabled: true, reason: '', evening: true });
    list.push({ id: 'eg_tea', label: 'Share Sallow’s tea', detail: st.teaShared ? 'The cups are empty.' : st.canTea ? 'Two cups before the flag.' : 'Needs Sallow and the tea caddy.', enabled: st.canTea, reason: 'Needs Sallow and the tea caddy.', evening: true });
    return list;
  }
  if (region === 'station' && anchor === 'kettle' && !ev.guests.brazier) {
    const g = guestById('brazier');
    const warm = Boolean(state.station?.kettleHeated);
    list.push({ id: g.askChoice, label: g.askLabel, detail: warm ? g.askDetail : g.notYet, enabled: warm, reason: g.notYet, evening: true });
  }
  if (region === 'canopy' && anchor === 'report' && !ev.guests.sallow) {
    const g = guestById('sallow');
    if (!ev.teaAsked) {
      list.push({ id: g.askChoice, label: g.askLabel, detail: g.askDetail, enabled: true, reason: '', evening: true });
    }
    if (ev.teaCaddy) {
      list.push({ id: g.returnChoice, label: g.returnLabel, detail: g.returnDetail, enabled: true, reason: '', evening: true });
    }
    list.push({
      id: g.plainChoice, label: g.plainLabel,
      detail: ev.teaAsked ? 'Leave the tea caddy to the kites.' : 'Skip the tea and bring the tray anyway.',
      enabled: true, reason: '', evening: true,
    });
  }
  if (region === 'sound' && anchor === 'mooring' && !ev.guests.winds) {
    const g = guestById('winds');
    const washers = state.inventory?.washers || 0;
    list.push({
      id: g.askChoice,
      label: ev.teaAsked ? g.askLabel : g.plainLabel,
      detail: ev.teaAsked ? g.askDetail : g.plainDetail,
      enabled: washers >= 1, reason: g.notYet, evening: true,
    });
  }
  if (region === 'ward' && anchor === 'tray' && !ev.guests.trundle) {
    const g = guestById('trundle');
    list.push({ id: g.askChoice, label: g.askLabel, detail: g.askDetail, enabled: true, reason: '', evening: true });
  }
  return list;
}

/** The prompt to show on the HUD when Purl is close to an anchor with an evening choice. */
export function eveningPrimary(state, region, anchor) {
  // At the red flag the final gesture (raise / pass / rest) stays the E prompt;
  // the ceremony beats live one step inside it, in the Inspect list.
  if (region === 'station' && anchor === 'flag') return null;
  const choices = eveningChoices(state, region, anchor).filter((c) => c.enabled);
  if (!choices.length) return null;
  const top = choices[0];
  const short = { eg_brazier: 'Brazier', eg_sallow_ask: 'Sallow', eg_sallow_plain: 'Sallow', eg_sallow_return: 'Sallow', eg_winds_trade: 'Winds', eg_trundle_sign: 'Manifest' };
  if (short[top.id]) return { id: top.id, label: top.label, detail: top.detail, shortLabel: short[top.id], glyph: '✦', enabled: true };
  const m = EVENING_MORNING.find((x) => x.choice === top.id);
  return { id: top.id, label: top.label, detail: top.detail, shortLabel: m?.short || 'Visit', glyph: '✦', enabled: true };
}

// ---------------------------------------------------------------------------
// World interactions.
// ---------------------------------------------------------------------------
export function eveningInteract(state, region, anchor, choice) {
  const ev = ensureEvening(state);
  if (!choice || typeof choice !== 'string' || !choice.startsWith('eg_')) return { ok: false, reason: 'Unknown action.' };

  // Morning rounds (after the last evening).
  const morning = EVENING_MORNING.find((m) => m.choice === choice);
  if (morning) {
    if (!eveningAfter(state)) return { ok: false, reason: 'That comes after the last evening.' };
    if (ev.morning[morning.id]) return { ok: false, reason: 'You have already been.' };
    ev.morning[morning.id] = true;
    const events = [emit(state, 'evening_morning', { round: morning.id, guest: morning.id === 'longroad' ? null : morning.id })];
    let text = morning.line;
    const done = EVENING_MORNING_IDS.every((id) => ev.morning[id]);
    if (done && !ev.morningCard) {
      ev.morningCard = true;
      events.push(emit(state, 'evening_morning_card', { rounds: EVENING_MORNING_IDS.length }));
      const s = eveningSummaryLines(state);
      text = `The morning after is complete. ${text} ${eveningEpilogue(state)}`;
      return finish(state, true, events, say(text, 'The morning after'));
    }
    return finish(state, true, events, say(text, morning.name));
  }

  if (!eveningOpen(state)) {
    if (eveningAfter(state)) return { ok: false, reason: 'The last evening is over.' };
    return { ok: false, reason: 'The last evening is not ready yet — finish the five threads first.' };
  }

  if (choice.startsWith('eg_morning')) return { ok: false, reason: 'That comes after the last evening.' };

  // The ceremony beats offered beside the flag in the Inspect list.
  if (['eg_gaze', 'eg_lanterns', 'eg_tea'].includes(choice)) {
    return eveningCeremony(state, choice.slice(3));
  }
  if (choice === 'eg_words') {
    if (!state.engine?.lastEveningBegun) return { ok: false, reason: 'Begin the last evening first.' };
    return {
      ok: true,
      events: [],
      achievements: [],
      dialogue: { speaker: 'The flag', text: 'What will the flag say tonight?' },
      choices: EVENING_WORDS.map((w) => ({ id: w.id, label: w.label, detail: 'Tie these words into the flag’s hem.' })),
      onChoice: (value) => ({ ...eveningCeremony(state, 'words', value), panel: null }),
    };
  }

  // Brazier — kettle automaton at the station kettle room.
  if (choice === 'eg_brazier') {
    if (region !== 'station' || anchor !== 'kettle') return { ok: false, reason: 'Brazier is at the station kettle room.' };
    if (ev.guests.brazier) return { ok: false, reason: 'Brazier is already coming.' };
    const g = guestById('brazier');
    if (!state.station?.kettleHeated) return { ok: false, reason: g.notYet };
    ev.guests.brazier = true;
    return finish(state, true, [emit(state, 'evening_guest_arrived', { guest: 'brazier', via: 'kettle' })], say(g.come, 'Brazier'));
  }

  // Sallow — leaf-mantled butler at the Canopy visitors' book.
  if (choice === 'eg_sallow_ask') {
    if (region !== 'canopy' || anchor !== 'report') return { ok: false, reason: 'Sallow waits at the visitors’ book in the Canopy.' };
    if (ev.teaAsked) return { ok: false, reason: 'Sallow has already told you.' };
    const g = guestById('sallow');
    ev.teaAsked = true;
    return finish(state, true, [emit(state, 'evening_tea_asked', {})], say(
      'Sallow holds a tray with a teapot, two cups and a very clean space where the tea caddy should be. “Three kites in the Outer Sound borrowed it,” they sigh. “They always mean to give it back. They trade for glazed washers.”',
      'Sallow',
    ));
  }
  if (choice === 'eg_sallow_plain') {
    if (region !== 'canopy' || anchor !== 'report') return { ok: false, reason: 'Sallow waits at the visitors’ book in the Canopy.' };
    if (ev.guests.sallow) return { ok: false, reason: 'Sallow is already coming.' };
    const g = guestById('sallow');
    ev.guests.sallow = true;
    return finish(state, true, [emit(state, 'evening_guest_arrived', { guest: 'sallow', via: 'tray' })], say(g.come, 'Sallow'));
  }
  if (choice === 'eg_sallow_return') {
    if (region !== 'canopy' || anchor !== 'report') return { ok: false, reason: 'Sallow waits at the visitors’ book in the Canopy.' };
    if (ev.guests.sallow) return { ok: false, reason: 'Sallow is already coming.' };
    if (!ev.teaCaddy) return { ok: false, reason: 'The tea caddy is still with the Loose Winds in the Outer Sound.' };
    const g = guestById('sallow');
    ev.guests.sallow = true;
    return finish(state, true, [emit(state, 'evening_guest_arrived', { guest: 'sallow', via: 'tea' })], say(g.returnText, 'Sallow'));
  }

  // The Loose Winds — three kites at the Outer Sound mooring.
  if (choice === 'eg_winds_trade') {
    if (region !== 'sound' || anchor !== 'mooring') return { ok: false, reason: 'The Loose Winds are at the Outer Sound mooring.' };
    if (ev.guests.winds) return { ok: false, reason: 'The Loose Winds are already coming.' };
    const g = guestById('winds');
    if ((state.inventory?.washers || 0) < 1) return { ok: false, reason: g.notYet };
    state.inventory.washers -= 1;
    ev.guests.winds = true;
    const events = [emit(state, 'evening_winds_trade', { washer: true })];
    if (ev.teaAsked && !ev.teaCaddy) {
      ev.teaCaddy = true;
      events.push(emit(state, 'evening_tea_recovered', {}));
      return finish(state, true, events, say(g.come, 'The Loose Winds'));
    }
    return finish(state, true, events, say(g.comePlain, 'The Loose Winds'));
  }

  // The Trundle — three beetle-ball porters at the Ward rope tray.
  if (choice === 'eg_trundle_sign') {
    if (region !== 'ward' || anchor !== 'tray') return { ok: false, reason: 'The Trundle is waiting at the Ward rope tray.' };
    if (ev.guests.trundle) return { ok: false, reason: 'The Trundle is already hauling.' };
    const g = guestById('trundle');
    ev.guests.trundle = true;
    return finish(state, true, [emit(state, 'evening_guest_arrived', { guest: 'trundle', via: 'manifest' })], say(g.come, 'The Trundle'));
  }

  return { ok: false, reason: 'Nothing answers that.' };
}

// ---------------------------------------------------------------------------
// Ceremony beats (from the evening panel at the flag / Weather Engine).
// Kinds: 'lanterns' | 'words' (value = word id) | 'tea' | 'gaze'
// ---------------------------------------------------------------------------
export function eveningCeremony(state, kind, value = null) {
  const ev = ensureEvening(state);
  const eng = state.engine;
  if (!eng?.lastEveningBegun) return { ok: false, reason: 'Begin the last evening at the Weather Engine first.' };
  if (eng.finalCommitted) return { ok: false, reason: 'The evening is already written.' };
  const status = eveningStatus(state);

  if (kind === 'lanterns') {
    if (!status.canLight) return { ok: false, reason: status.lanternCount > 0 ? 'Every lantern that has a guest is already burning.' : 'Nothing to light yet.' };
    const fresh = [];
    // Purl's own small lantern always lights the first corner.
    if (!ev.lanterns[0]) { ev.lanterns[0] = true; }
    for (const g of EVENING_GUESTS) {
      if (ev.guests[g.id] && !ev.lanterns[g.lantern]) { ev.lanterns[g.lantern] = true; fresh.push(g); }
    }
    ev.lanternsLit = true;
    const count = ev.lanterns.filter(Boolean).length;
    const arrived = EVENING_GUESTS.filter((g) => ev.guests[g.id]);
    let text;
    if (count >= 4) text = 'Four lanterns come on at the corners of the canopy. The pillars throw their colours across the tiles: coal-orange, leaf-green, a blue that will not stay still, and brass-gold.';
    else if (arrived.length === 0) text = 'Purl lights one lantern alone. Three corners stay dark, but the platform is not empty.';
    else text = `${fresh.map((g) => g.lanternLine).join(' ')} ${count} of 4 lanterns burn; the dark corners wait for the guests who have not come.`;
    return finish(state, true, [emit(state, 'evening_lanterns', { count, guests: arrived.map((g) => g.id) })], say(text, 'The corner lanterns'));
  }

  if (kind === 'words') {
    const word = wordById(value);
    if (!word) return { ok: false, reason: 'Choose one of the three lines for the flag.' };
    ev.words = word.id;
    return finish(state, true, [emit(state, 'evening_words', { words: word.id })], say(`${word.line} Purl ties the words into the flag’s hem, small enough to carry.`, 'The flag'));
  }

  if (kind === 'tea') {
    if (!ev.guests.sallow) return { ok: false, reason: 'Sallow has not arrived with the tray.' };
    if (!ev.teaCaddy) return { ok: false, reason: 'There is no tea caddy yet.' };
    if (ev.teaShared) return { ok: false, reason: 'The cups are already empty.' };
    ev.teaShared = true;
    return finish(state, true, [emit(state, 'evening_tea', { shared: true })], say('Sallow pours two cups on the edge of the platform. The steam goes up into the canopy and does not come down.', 'Sallow'));
  }

  if (kind === 'gaze') {
    const lines = EVENING_GUESTS.map((g) => (ev.guests[g.id]
      ? `${g.name} — here. ${ev.lanterns[g.lantern] ? 'Lantern lit.' : 'Waiting for a lantern.'}`
      : `${g.name} — not yet. ${g.where[0].toUpperCase()}${g.where.slice(1)}.`));
    const tail = status.lanternCount > 0 ? ` ${status.lanternCount} of 4 lanterns are burning.` : ' No lanterns are lit yet.';
    return finish(state, true, [], say(`${lines.join(' ')}${tail}`, 'The company'));
  }

  return { ok: false, reason: 'The evening does not know that beat.' };
}

/** The morning-after card: a short epilogue built from what the player did. */
export function eveningEpilogue(state) {
  const s = eveningSummaryLines(state);
  const ev = ensureEvening(state);
  const parts = [];
  if (s.wordsLine) parts.push(s.wordsLine);
  parts.push(s.lanternLine);
  parts.push(s.companyLine);
  if (ev.teaShared) parts.push('The tea was finished before the flag went up.');
  parts.push('The platform is still here, and the kettle is on again.');
  return parts.join(' ');
}

/** Extra ending lines for the film-offer dialogue and the evening panel footer. */
export function eveningEndingCard(state) {
  const s = eveningSummaryLines(state);
  return {
    ...s,
    card: [s.wordsLine, s.lanternLine, s.companyLine].filter(Boolean).join(' '),
  };
}
