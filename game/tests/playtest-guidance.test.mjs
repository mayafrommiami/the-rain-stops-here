// Playtest feedback pass (2026-12-24): guidance, introduces and masks.
//   1. Ilex is introduced by name and trade on the first morning (and at the
//      kettle pipe if the player skipped sleep); the field guide then marks
//      them met.
//   2. The gauge-alignment puzzle explains both gauges, and a one-sided
//      submit names the gauge that is still missing.
//   3. The Railway Atlas keeps locked stops nameless: padlock emblem only,
//      and the detail column says "Not open yet" without the region name,
//      tagline, palette or leads.
//   4. The catch tray's one button reads "Collect All Items".
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../site/src/sim/state.js';
import { dispatch, submitPanel, availableInteractions } from '../site/src/sim/commands.js';
import {
  renderMap, renderGaugePanel, renderCatchTrayPanel,
} from '../site/src/ui/panels.js';
import { REGIONS, REGION_ORDER, STORY_THREADS } from '../site/src/content/world.js';

const fresh = () => createInitialState({ seed: 612, slotId: 'test-guidance' });
const interact = (state, anchor, choice) => dispatch(state, { type: 'interact', anchor, choice });

function readyToSleep(state) {
  state.player.sheltered = true;
  state.calendar.opening = false;
  state.calendar.signalPending = false;
  state.calendar.minute = 20 * 60;
  return state;
}

// ---------------------------------------------------------------------------
// 1. Ilex, keeper of the warm ledger, introduced early

test('the first morning introduces Ilex by name and trade, once', () => {
  const s = readyToSleep(fresh());
  assert.equal(s.residents.ilex.lastSeenDay, 0, 'Ilex starts unmet');
  const res = dispatch(s, { type: 'sleep' });
  assert.equal(res.ok, true, res.reason);
  assert.equal(s.calendar.day, 2);
  assert.equal(res.dialogue?.speaker, 'Ilex', 'the first morning line is spoken by Ilex');
  assert.match(res.dialogue.text, /Ilex, keeper of the warm ledger/);
  assert.match(res.dialogue.text, /^Morning, day 2\. /, 'the morning and weather line is kept');
  assert.match(res.dialogue.text, /mind the kettle/, 'Ilex says what they do here');
  assert.equal(s.residents.ilex.lastSeenDay, 2, 'the field guide now lists Ilex as met');
  assert.ok(s.film.ledger.some((e) => e.type === 'ilex_met'), 'the meeting is recorded in the ledger');

  // Later mornings return to the quiet weather line: the introduction is not repeated.
  s.player.sheltered = true;
  const next = dispatch(s, { type: 'sleep' });
  assert.equal(next.ok, true, next.reason);
  assert.equal(next.dialogue.speaker, null);
  assert.match(next.dialogue.text, /^Morning, day 3\. /);
  assert.ok(!/warm ledger/.test(next.dialogue.text), 'no second introduction');
  assert.equal(s.film.ledger.filter((e) => e.type === 'ilex_met').length, 1);
});

test('if sleep is skipped, fitting the kettle pipe introduces Ilex by name and trade', () => {
  const s = fresh();
  assert.equal(interact(s, 'gutter', 'gutter_clear').ok, true);
  const pipe = availableInteractions(s, 'station', 'kettle').find((o) => o.id === 'kettle_pipe');
  assert.ok(pipe && pipe.enabled, 'pipe is offered once the brass nut is found');
  const res = interact(s, 'kettle', 'kettle_pipe');
  assert.equal(res.ok, true, res.reason);
  assert.equal(res.dialogue.speaker, 'Ilex');
  assert.match(res.dialogue.text, /^Ilex\. Keeper of the warm ledger\. One end, please\./);
  assert.equal(s.residents.ilex.lastSeenDay, s.calendar.day, 'met, so the Residents list shows Ilex');

  // Once introduced, the later kettle lines carry no second introduction.
  s.player.sheltered = true;
  s.calendar.opening = false;
  s.calendar.signalPending = false;
  s.calendar.minute = 20 * 60;
  const night = dispatch(s, { type: 'sleep' });
  assert.equal(night.ok, true, night.reason);
  assert.equal(night.dialogue.speaker, null, 'the first morning is quiet when Ilex was already met');
});

test('the hatch knock is an early Ilex scene: name, trade and the next step', () => {
  const s = fresh();
  const knock = interact(s, 'drawer', 'hatch_knock');
  assert.equal(knock.ok, true, knock.reason);
  assert.equal(knock.dialogue?.speaker, 'Ilex', 'the knock answers in Ilex\'s voice');
  assert.match(knock.dialogue.text, /Ilex\. I keep the warm ledger/, 'the scene names Ilex and their trade');
  assert.match(knock.dialogue.text, /new keeper/, 'Ilex greets the new keeper');
  assert.match(knock.dialogue.text, /gutter/, 'Ilex points at the leaf that jams the gutter');
  assert.equal(s.residents.ilex.lastSeenDay, s.calendar.day, 'the field guide lists Ilex as met from the knock');
  assert.equal(s.film.ledger.filter((e) => e.type === 'ilex_met').length, 1, 'the meeting is recorded once');

  const listen = interact(s, 'drawer', 'hatch_listen');
  assert.equal(listen.ok, true, listen.reason);
  assert.equal(listen.dialogue?.speaker, 'Ilex', 'listening at the hatch keeps Ilex\'s voice');

  // The first morning does not introduce Ilex a second time after the knock.
  s.player.sheltered = true;
  s.calendar.opening = false;
  s.calendar.signalPending = false;
  s.calendar.minute = 20 * 60;
  const morning = dispatch(s, { type: 'sleep' });
  assert.equal(morning.ok, true, morning.reason);
  assert.equal(morning.dialogue.speaker, null);
  assert.ok(!/warm ledger/.test(morning.dialogue.text), 'no second introduction');
  assert.equal(s.film.ledger.filter((e) => e.type === 'ilex_met').length, 1);
});

// ---------------------------------------------------------------------------
// 2. Gauge alignment guidance

test('the gauge panel explains both gauges, the vane and how they seat', () => {
  const panel = renderGaugePanel();
  assert.match(panel.title, /gauge/i);
  assert.match(panel.content, /id="gauge-straight"/);
  assert.match(panel.content, /id="gauge-curling"/);
  assert.match(panel.content, /Gauge 1/i);
  assert.match(panel.content, /Gauge 2/i);
  assert.match(panel.content, /Straight cut/i);
  assert.match(panel.content, /Curling approach/i);
  assert.match(panel.content, /closed gate/i, 'the straight cut says where it ends');
  assert.match(panel.content, /calibration vane/i, 'the curling approach says where it ends');
  assert.match(panel.content, /Both gauges must read true/i, 'the panel says what seating takes');
  assert.match(panel.footer, /Seat the aperture/);
});

test('the gauge prompt and refusal name which gauge is still missing', () => {
  const s = fresh();
  // Comparing the kitchen lantern hands over the brass invitation (V1 -> V2).
  const lamp = interact(s, 'kitchenLamp', 'lamp_compare');
  assert.equal(lamp.ok, true, lamp.reason);
  assert.equal(s.story.V.cursor, 1, 'V2 is the live scene');
  const opt = availableInteractions(s, 'station', 'calibration').find((o) => o.id === 'gauge_align');
  assert.ok(opt, 'gauge_align is offered at the station vane');
  assert.match(opt.detail, /straight cut/i);
  assert.match(opt.detail, /curling approach/i);
  assert.match(STORY_THREADS.V.scenes[1].hint, /gauges/i);

  const half1 = submitPanel(s, 'gauge_align', { straight: true, curling: false });
  assert.equal(half1.ok, false);
  assert.match(half1.reason, /Gauge 2/, 'a one-gauge submit names the other gauge');
  assert.match(half1.reason, /curling approach/i);
  const half2 = submitPanel(s, 'gauge_align', { straight: false, curling: true });
  assert.equal(half2.ok, false);
  assert.match(half2.reason, /Gauge 1/);
  assert.match(half2.reason, /straight cut/i);
  const none = submitPanel(s, 'gauge_align', {});
  assert.equal(none.ok, false);
  assert.match(none.reason, /Neither gauge/i);
  assert.equal(s.clues.apertureAligned, false, 'half-set gauges do not seat the aperture');

  const seated = submitPanel(s, 'gauge_align', { straight: true, curling: true });
  assert.equal(seated.ok, true, seated.reason);
  assert.equal(s.clues.apertureAligned, true);
});

// ---------------------------------------------------------------------------
// 3. Locked stops in the Railway Atlas stay nameless

function nodeHtml(html, id) {
  const m = html.match(new RegExp(`<button[^>]*data-map-region="${id}"[^>]*>([\\s\\S]*?)</button>`));
  assert.ok(m, `node for ${id} renders`);
  return m[1];
}

test('locked Railway Atlas stops show a padlock only, without their name', () => {
  const s = fresh();
  assert.deepEqual(s.world.unlocked, ['station']);
  const app = { state: s, mapParent: null };
  for (const id of REGION_ORDER) {
    if (s.world.unlocked.includes(id)) continue;
    const region = REGIONS[id];
    const html = renderMap(app, id).content;
    const body = nodeHtml(html, id);
    assert.ok(!body.includes(region.name), `${id}: the locked node must not print "${region.name}"`);
    assert.ok(!body.includes('<strong'), `${id}: a locked stop has no name slip`);
    assert.ok(body.includes('map-node-icon') && body.includes('<svg'), `${id}: the padlock emblem stays`);
    // Nothing else on the locked atlas leaks the stop either.
    assert.ok(!html.includes(region.name), `${id}: "${region.name}" must not appear while locked`);
    assert.ok(!html.includes(region.tagline), `${id}: the tagline must not appear while locked`);
    assert.match(html, /Not open yet/, `${id}: the detail column says the route is not open yet`);
  }
  // Unlocked stops keep their name slip and detail card.
  s.world.unlocked.push('ward');
  const open = renderMap(app, 'ward').content;
  assert.ok(nodeHtml(open, 'ward').includes(REGIONS.ward.name));
  assert.ok(open.includes(REGIONS.ward.name));
  assert.ok(open.includes(REGIONS.ward.tagline));
});

// ---------------------------------------------------------------------------
// 4. Catch tray button label

test('the catch tray offers "Collect All Items" rather than "Close"', () => {
  const tray = renderCatchTrayPanel(fresh());
  assert.match(tray.footer, /Collect All Items/);
  assert.ok(!/>Close</.test(tray.footer), 'no plain Close button on the tray');
  assert.match(tray.footer, /data-panel-action="close"/, 'the button still puts the panel away');
});

// ---------------------------------------------------------------------------
// 5. Field book Found list: the journal line leads, title and note on hover

test('field book Found chips show the journal line with the title and note on hover', async () => {
  const { renderJournal, esc } = await import('../site/src/ui/panels.js');
  const { markInspectSpotFound, inspectSpotFound } = await import('../site/src/sim/opening.js');
  const { ALL_INSPECT_SPOTS } = await import('../site/src/content/anchors.js');
  const s = fresh();
  const spots = ALL_INSPECT_SPOTS.slice(0, 4);
  for (const spot of spots) {
    assert.equal(inspectSpotFound(s, spot.id), false, `${spot.id} starts unfound`);
    assert.equal(markInspectSpotFound(s, spot.id), true, `${spot.id} marks as found`);
  }
  const html = renderJournal({ state: s }, 'leads').content;
  for (const spot of spots) {
    // The chip's visible text is the finding's one-line journal entry.
    assert.ok(html.includes(`<span>${esc(spot.journal)}</span>`), `${spot.id}: Found chip carries its journal line`);
    // The fuller title and note wait on hover.
    assert.ok(html.includes(`title="${esc(`${spot.title}. ${spot.note}`)}"`), `${spot.id}: title and note on hover`);
    // The old bare-title chip is retired.
    assert.ok(!html.includes(`title="${esc(spot.note)}"`), `${spot.id}: old title-only chip is gone`);
  }
  // Before any finding the list stays quiet.
  const empty = renderJournal({ state: fresh() }, 'leads').content;
  for (const spot of spots) assert.ok(!empty.includes(esc(spot.journal)), 'no journal line before the spot is found');
});

// ---------------------------------------------------------------------------
// 6. A locked atlas stop keeps its lock-only shape in the phone list layout

test('a locked atlas stop is a padlock with a Locked route caption, never a name', () => {
  const s = fresh();
  const html = renderMap({ state: s, mapParent: null }, 'engine').content;
  const body = nodeHtml(html, 'engine');
  assert.match(body, /class="map-node-copy is-lock-only"/, 'the lock-only caption span is the only copy');
  assert.match(body, /<small class="node-status">Locked route<\/small>/, 'the caption reads Locked route');
  assert.match(html, /data-map-region="engine"[^>]*aria-label="Locked route"/, 'screen readers hear Locked route only');
  assert.ok(!body.includes(REGIONS.engine.name), 'the locked stop is never named');
  assert.ok(!/<strong/.test(body), 'no name slip on a locked stop');
  // The pinned sheet hides the caption (padlock alone); the narrow list layouts reveal it.
  assert.match(html, /\.atl-board \.map-node \.map-node-copy\.is-lock-only \{ display: none; \}/);
  assert.match(html, /\.map-board\.atl-board \.map-node \.map-node-copy\.is-lock-only \{ display: block;/);
  // The enlarged-text list layout repeats the same reveal, so large text never shows a bare padlock with no caption.
  assert.match(html, /\.map-board\.atl-board\.atl-list \.map-node \.map-node-copy\.is-lock-only \{ display: block;/);
});
