import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../site/src/sim/state.js';
import { submitPanel } from '../site/src/sim/commands.js';
import { endingInvitationStatus } from '../site/src/sim/story.js';
import {
  ensureEvening, eveningOpen, eveningAfter, eveningStatus, eveningChoices, eveningPrimary,
  eveningInteract, eveningCeremony, eveningEpilogue, eveningEndingCard, defaultEveningState,
} from '../site/src/sim/evening.js';
import { EVENING_GUESTS, EVENING_MORNING, EVENING_MORNING_IDS, eveningSummaryLines } from '../site/src/content/endgame.js';
import { RESIDENTS } from '../site/src/content/world.js';
import { playSoloToSummit, prepareSummit, interact } from './solo-route.mjs';

function summitState() {
  const state = playSoloToSummit();
  prepareSummit(state, 'seasonal', 'oru');
  return state;
}

test('evening defaults: a fresh journey has an empty company and the evening is closed', () => {
  const state = createInitialState({ seed: 612 });
  assert.deepEqual(state.evening, defaultEveningState());
  assert.equal(eveningOpen(state), false);
  assert.equal(eveningAfter(state), false);
  const st = eveningStatus(state);
  assert.equal(st.guestCount, 0);
  assert.equal(st.guestTotal, EVENING_GUESTS.length);
  assert.equal(st.lanternCount, 0);
  assert.equal(st.canLight, false);
  assert.deepEqual(eveningChoices(state, 'station', 'kettle'), []);
  assert.equal(eveningPrimary(state, 'station', 'kettle'), null);
  // The four new neighbours are real residents in the field guide.
  for (const id of ['brazier', 'sallow', 'winds', 'trundle']) {
    assert.ok(RESIDENTS[id], `${id} is in RESIDENTS`);
    assert.equal(state.residents[id].state, 'traveling');
  }
});

test('evening opens with the summit invitation and offers the four guests at their anchors', () => {
  const state = summitState();
  assert.equal(endingInvitationStatus(state).ready, true);
  assert.equal(eveningOpen(state), true);
  assert.deepEqual(eveningChoices(state, 'station', 'kettle').map((c) => c.id), ['eg_brazier']);
  assert.deepEqual(eveningChoices(state, 'canopy', 'report').map((c) => c.id), ['eg_sallow_ask', 'eg_sallow_plain']);
  assert.deepEqual(eveningChoices(state, 'sound', 'mooring').map((c) => c.id), ['eg_winds_trade']);
  assert.deepEqual(eveningChoices(state, 'ward', 'tray').map((c) => c.id), ['eg_trundle_sign']);
  assert.equal(eveningPrimary(state, 'canopy', 'report').id, 'eg_sallow_ask');
  // Nothing on the engine summit itself, and nothing before the invitation is open.
  assert.deepEqual(eveningChoices(state, 'engine', 'summit'), []);
  const fresh = createInitialState({ seed: 612 });
  assert.deepEqual(eveningChoices(fresh, 'station', 'kettle'), []);
});

test('Brazier comes for a warm kettle; the Trundle come for a signature; both are idempotent', () => {
  const state = summitState();
  const b = eveningInteract(state, 'station', 'kettle', 'eg_brazier');
  assert.equal(b.ok, true, b.reason);
  assert.equal(state.evening.guests.brazier, true);
  assert.match(b.dialogue.text, /lantern/);
  assert.equal(eveningInteract(state, 'station', 'kettle', 'eg_brazier').ok, false, 'cannot be invited twice');
  assert.deepEqual(eveningChoices(state, 'station', 'kettle'), [], 'no choice left once he is coming');

  const t = eveningInteract(state, 'ward', 'tray', 'eg_trundle_sign');
  assert.equal(t.ok, true, t.reason);
  assert.equal(state.evening.guests.trundle, true);
  assert.equal(eveningInteract(state, 'ward', 'tray', 'eg_trundle_sign').ok, false);
  assert.equal(eveningStatus(state).guestCount, 2);

  // A cold kettle refuses Brazier politely.
  const cold = summitState();
  cold.station.kettleHeated = false;
  const refused = eveningInteract(cold, 'station', 'kettle', 'eg_brazier');
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /kettle/i);
  assert.equal(cold.evening.guests.brazier, false);
});

test('the tea caddy errand: Sallow asks, the Loose Winds trade it for a glazed washer, Sallow pours', () => {
  const state = summitState();
  const washers = state.inventory.washers;

  // Sallow explains what is missing.
  const ask = eveningInteract(state, 'canopy', 'report', 'eg_sallow_ask');
  assert.equal(ask.ok, true, ask.reason);
  assert.equal(state.evening.teaAsked, true);
  assert.match(ask.dialogue.text, /kites/);
  // Now the report anchor offers the "come as you are" shortcut and the Winds' trade is for the caddy.
  assert.deepEqual(eveningChoices(state, 'canopy', 'report').map((c) => c.id), ['eg_sallow_plain']);
  assert.equal(eveningChoices(state, 'sound', 'mooring')[0].label, 'Trade a glazed washer for the tea caddy');

  // No washer, no trade.
  state.inventory.washers = 0;
  const broke = eveningInteract(state, 'sound', 'mooring', 'eg_winds_trade');
  assert.equal(broke.ok, false);
  assert.equal(eveningChoices(state, 'sound', 'mooring')[0].enabled, false);
  assert.equal(eveningPrimary(state, 'sound', 'mooring'), null, 'a disabled trade does not take the prompt');

  // With a washer the Winds hand over the caddy.
  state.inventory.washers = washers;
  const trade = eveningInteract(state, 'sound', 'mooring', 'eg_winds_trade');
  assert.equal(trade.ok, true, trade.reason);
  assert.equal(state.evening.guests.winds, true);
  assert.equal(state.evening.teaCaddy, true);
  assert.equal(state.inventory.washers, washers - 1);
  // Sallow can now be won properly.
  assert.deepEqual(eveningChoices(state, 'canopy', 'report').map((c) => c.id), ['eg_sallow_return', 'eg_sallow_plain']);
  const ret = eveningInteract(state, 'canopy', 'report', 'eg_sallow_return');
  assert.equal(ret.ok, true, ret.reason);
  assert.equal(state.evening.guests.sallow, true);
  assert.equal(eveningStatus(state).guestCount, 2, 'the Winds and Sallow');

  // The shortcut still works on a fresh state and skips the tea.
  const shortcut = summitState();
  const plain = eveningInteract(shortcut, 'canopy', 'report', 'eg_sallow_plain');
  assert.equal(plain.ok, true, plain.reason);
  assert.equal(shortcut.evening.guests.sallow, true);
  assert.equal(shortcut.evening.teaCaddy, false);
});

test('the ceremony: lanterns, words and tea only work once the last evening has begun', () => {
  const state = summitState();
  assert.equal(eveningCeremony(state, 'lanterns').ok, false, 'not before the evening begins');
  eveningInteract(state, 'station', 'kettle', 'eg_brazier');
  eveningInteract(state, 'ward', 'tray', 'eg_trundle_sign');
  assert.equal(submitPanel(state, 'summit_open', { action: 'begin' }).ok, true);
  assert.equal(state.engine.lastEveningBegun, true);

  // Two guests => two corner lanterns (Brazier's is the first corner, the Trundle's the last).
  const light = eveningCeremony(state, 'lanterns');
  assert.equal(light.ok, true, light.reason);
  assert.deepEqual(state.evening.lanterns, [true, false, false, true]);
  assert.match(light.dialogue.text, /2 of 4 lanterns/);
  assert.equal(eveningCeremony(state, 'lanterns').ok, false, 'nothing left to light');

  // Words can be chosen and changed; only the three authored lines are accepted.
  assert.equal(eveningCeremony(state, 'words', 'shout').ok, false);
  assert.equal(eveningCeremony(state, 'words', 'wait').ok, true);
  assert.equal(state.evening.words, 'wait');
  assert.equal(eveningCeremony(state, 'words', 'come').ok, true);
  assert.equal(state.evening.words, 'come');
  assert.equal(eveningStatus(state).wordsLabel, 'The flag says: Come back.');

  // Tea needs Sallow and the caddy.
  assert.equal(eveningCeremony(state, 'tea').ok, false);
  const withTea = summitState();
  eveningInteract(withTea, 'canopy', 'report', 'eg_sallow_ask');
  eveningInteract(withTea, 'sound', 'mooring', 'eg_winds_trade');
  eveningInteract(withTea, 'canopy', 'report', 'eg_sallow_return');
  assert.equal(submitPanel(withTea, 'summit_open', { action: 'begin' }).ok, true);
  assert.equal(eveningStatus(withTea).canTea, true);
  assert.equal(eveningCeremony(withTea, 'tea').ok, true);
  assert.equal(withTea.evening.teaShared, true);
  assert.equal(eveningCeremony(withTea, 'tea').ok, false);

  // The company list reads the room.
  const gaze = eveningCeremony(withTea, 'gaze');
  assert.equal(gaze.ok, true);
  assert.match(gaze.dialogue.text, /Sallow — here/);
  assert.match(gaze.dialogue.text, /Brazier — not yet/);
});

test('a guest who arrives after the lanterns were lit gets a lantern on the next lighting', () => {
  const state = summitState();
  assert.equal(submitPanel(state, 'summit_open', { action: 'begin' }).ok, true);
  // Nobody invited: Purl lights one lantern alone.
  assert.equal(eveningCeremony(state, 'lanterns').ok, true);
  assert.deepEqual(state.evening.lanterns, [true, false, false, false]);
  // Sallow arrives later (shortcut) and can be lit.
  assert.equal(eveningInteract(state, 'canopy', 'report', 'eg_sallow_plain').ok, true);
  assert.equal(eveningStatus(state).canLight, true);
  assert.equal(eveningCeremony(state, 'lanterns').ok, true);
  assert.deepEqual(state.evening.lanterns, [true, true, false, false]);
});

test('the classic route still finishes with nobody invited, and the summary says so', () => {
  const state = summitState();
  assert.equal(submitPanel(state, 'summit_open', { action: 'begin' }).ok, true);
  const final = interact(state, 'flag', 'final_raise');
  assert.equal(final.ok, true, final.reason);
  assert.equal(state.engine.finalCommitted, true);
  assert.equal(eveningAfter(state), true);
  const s = eveningSummaryLines(state);
  assert.equal(s.lanternLine, 'No lantern was lit for the evening.');
  assert.equal(s.companyLine, 'The platform kept its own company that night.');
  assert.equal(s.wordsLine, '');
  assert.equal(s.morningLine, 'The morning after was left for later.');
  assert.equal(eveningEndingCard(state).card, 'No lantern was lit for the evening. The platform kept its own company that night.');
  // No guest can be invited after the evening.
  assert.equal(eveningInteract(state, 'station', 'kettle', 'eg_brazier').ok, false);
});

test('a full company evening writes the ending, then opens the five morning rounds', () => {
  const state = summitState();
  eveningInteract(state, 'station', 'kettle', 'eg_brazier');
  eveningInteract(state, 'canopy', 'report', 'eg_sallow_ask');
  eveningInteract(state, 'sound', 'mooring', 'eg_winds_trade');
  eveningInteract(state, 'canopy', 'report', 'eg_sallow_return');
  eveningInteract(state, 'ward', 'tray', 'eg_trundle_sign');
  assert.equal(eveningStatus(state).guestCount, 4);

  assert.equal(submitPanel(state, 'summit_open', { action: 'begin' }).ok, true);
  assert.equal(eveningCeremony(state, 'lanterns').ok, true);
  assert.equal(eveningStatus(state).lanternCount, 4);
  assert.equal(eveningCeremony(state, 'words', 'stay').ok, true);
  assert.equal(eveningCeremony(state, 'tea').ok, true);
  assert.equal(interact(state, 'flag', 'final_rest').ok, true);
  assert.equal(state.engine.finalCommitted, true);

  const s = eveningSummaryLines(state);
  assert.equal(s.guestCount, 4);
  assert.equal(s.lanternLine, 'Four lanterns burned over the platform, one for every corner of the canopy.');
  assert.equal(s.companyLine, 'Brazier, Sallow, the Loose Winds and the Trundle all stayed for the last evening.');
  assert.equal(s.wordsLine, 'The flag says: Stay a while.');
  assert.equal(s.teaShared, true);
  const card = eveningEndingCard(state);
  assert.match(card.card, /Stay a while\./);
  assert.match(card.card, /Four lanterns/);

  // Morning rounds are offered at the guests' anchors (before the ending they were not).
  assert.deepEqual(eveningChoices(state, 'engine', 'gallery').map((c) => c.id), ['eg_morning_longroad']);
  assert.deepEqual(eveningChoices(state, 'engine', 'chair').map((c) => c.id), ['eg_morning_longroad']);
  assert.deepEqual(eveningChoices(state, 'station', 'kettle').map((c) => c.id), ['eg_morning_brazier']);
  assert.equal(eveningPrimary(state, 'ward', 'tray').id, 'eg_morning_trundle');
  assert.equal(EVENING_MORNING.length, EVENING_MORNING_IDS.length);

  // Walk all five rounds; the last one draws the morning card exactly once.
  const order = [
    ['station', 'kettle', 'eg_morning_brazier', 'brazier'],
    ['canopy', 'report', 'eg_morning_sallow', 'sallow'],
    ['sound', 'mooring', 'eg_morning_winds', 'winds'],
    ['ward', 'tray', 'eg_morning_trundle', 'trundle'],
  ];
  for (const [region, anchor, choice, id] of order) {
    const r = eveningInteract(state, region, anchor, choice);
    assert.equal(r.ok, true, r.reason);
    assert.equal(state.evening.morning[id], true);
    assert.equal(state.evening.morningCard, false);
  }
  // Repeating a round is refused and changes nothing.
  assert.equal(eveningInteract(state, 'ward', 'tray', 'eg_morning_trundle').ok, false);
  const last = eveningInteract(state, 'engine', 'gallery', 'eg_morning_longroad');
  assert.equal(last.ok, true, last.reason);
  assert.equal(state.evening.morningCard, true);
  assert.match(last.dialogue.text, /long road/);
  assert.match(last.dialogue.text, /morning after/i);
  assert.equal(eveningStatus(state).morningCount, 5);
  assert.equal(eveningInteract(state, 'engine', 'chair', 'eg_morning_longroad').ok, false);
  const s2 = eveningSummaryLines(state);
  assert.equal(s2.morningLine, 'The morning after: every guest was visited and the long road was walked.');
});

test('morning rounds are refused before the evening and the epilogue is deterministic', () => {
  const state = summitState();
  assert.equal(eveningInteract(state, 'engine', 'gallery', 'eg_morning_longroad').ok, false);
  assert.deepEqual(eveningChoices(state, 'engine', 'gallery'), []);
  const a = eveningEpilogue(state);
  const b = eveningEpilogue(state);
  assert.equal(a, b);
  assert.match(a, /platform is still here/);
});

test('evening state round-trips through JSON and older saves without the slice still work', () => {
  const state = summitState();
  eveningInteract(state, 'station', 'kettle', 'eg_brazier');
  assert.equal(submitPanel(state, 'summit_open', { action: 'begin' }).ok, true);
  eveningCeremony(state, 'lanterns');
  eveningCeremony(state, 'words', 'come');
  const clone = JSON.parse(JSON.stringify(state));
  assert.deepEqual(clone.evening, state.evening);
  assert.equal(eveningStatus(clone).lanternCount, 1, 'Brazier’s corner only');
  assert.equal(eveningSummaryLines(clone).wordsLine, 'The flag says: Come back.');

  // A save from before this slice has no evening object at all.
  const legacy = JSON.parse(JSON.stringify(state));
  delete legacy.evening;
  const ev = ensureEvening(legacy);
  assert.deepEqual(ev, defaultEveningState());
  assert.equal(eveningStatus(legacy).guestCount, 0);
  // Garbage in the slice is coerced back to sane values.
  legacy.evening = { guests: null, lanterns: 'nope', words: 'nonsense', morning: { brazier: 1 } };
  const fixed = ensureEvening(legacy);
  assert.equal(fixed.lanterns.length, 4);
  assert.equal(fixed.words, null);
  assert.equal(fixed.guests.brazier, false);
  assert.equal(fixed.morning.brazier, true);
});

test('the ceremony beats sit beside the final gesture in the flag Inspect list', () => {
  const state = summitState();
  // Before the evening begins the flag offers nothing extra.
  assert.deepEqual(eveningChoices(state, 'station', 'flag'), []);
  assert.equal(submitPanel(state, 'summit_open', { action: 'begin' }).ok, true);
  // The E prompt at the flag stays the final gesture; the beats are inside Inspect.
  assert.equal(eveningPrimary(state, 'station', 'flag'), null);
  const ids = eveningChoices(state, 'station', 'flag').map((c) => c.id);
  assert.deepEqual(ids, ['eg_gaze', 'eg_lanterns', 'eg_words', 'eg_tea']);
  const lanterns = eveningChoices(state, 'station', 'flag').find((c) => c.id === 'eg_lanterns');
  assert.equal(lanterns.enabled, true);
  const tea = eveningChoices(state, 'station', 'flag').find((c) => c.id === 'eg_tea');
  assert.equal(tea.enabled, false, 'no Sallow, no tea');
  // eg_lanterns delegates to the ceremony.
  const light = eveningInteract(state, 'station', 'flag', 'eg_lanterns');
  assert.equal(light.ok, true, light.reason);
  assert.deepEqual(state.evening.lanterns, [true, false, false, false]);
  // eg_words returns a three-way choice whose answer commits the words.
  const ask = eveningInteract(state, 'station', 'flag', 'eg_words');
  assert.equal(ask.ok, true);
  assert.deepEqual(ask.choices.map((c) => c.id), ['come', 'stay', 'wait']);
  const picked = ask.onChoice('stay');
  assert.equal(picked.ok, true, picked.reason);
  assert.equal(state.evening.words, 'stay');
  assert.match(picked.dialogue.text, /Stay a while/);
  // After the evening the flag list is back to the morning's business (nothing here).
  assert.equal(interact(state, 'flag', 'final_raise').ok, true);
  assert.deepEqual(eveningChoices(state, 'station', 'flag'), []);
});
