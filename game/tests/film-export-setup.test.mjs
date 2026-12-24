import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../site/src/sim/state.js';
import { dispatch, submitPanel, tickWorld } from '../site/src/sim/commands.js';
import { advanceInvariant } from '../site/src/sim/invariant.js';
import { endingInvitationStatus } from '../site/src/sim/story.js';
import { buildFilmEdit, validateEdit } from '../site/src/sim/film-model.js';

const ok = (r, what) => {
  assert.equal(r.ok, true, `${what}: ${r.reason || 'failed'}`);
  return r;
};

// Mirrors the scripted journey in tools/export-film.mjs. The first 18:12 has
// to be answered at the red flag (the remote prompt refuses from a distance),
// otherwise story I sticks on "The salute" and the summit reports
// "Still needed: The closed gate."
test('film export route answers the first signal at the flag and reaches a valid film edit', () => {
  const s = createInitialState({ seed: 612, slotId: 'film-export-setup' });
  const c = (x) => dispatch(s, x);
  const tr = (r) => ok(c({ type: 'travel', region: r }), `travel ${r}`);

  tickWorld(s, 240);
  const remote = c({ type: 'resolve_signal', action: 'observe' });
  assert.equal(remote.ok, false, 'remote first signal stays gated away from the flag');
  assert.match(remote.reason, /Walk to the red flag/);
  ok(c({ type: 'interact', anchor: 'flag', choice: 'salute_observe' }), 'first signal at flag');
  assert.equal(s.story.I.cursor, 1);

  for (const cmd of [
    { type: 'interact', anchor: 'gutter', choice: 'gutter_clear' },
    { type: 'interact', anchor: 'drawer', choice: 'drawer_open' },
    { type: 'plant_seed', plotId: 'plot.station.1', cropId: 'pocket_bean' },
    { type: 'plant_seed', plotId: 'plot.station.2', cropId: 'pocket_bean' },
    { type: 'interact', anchor: 'kettle', choice: 'kettle_pipe' },
    { type: 'interact', anchor: 'kettle', choice: 'kettle_heat' },
    { type: 'interact', anchor: 'greenhouse', choice: 'pane_greenhouse' },
  ]) ok(c(cmd), `${cmd.anchor || cmd.type} ${cmd.choice || ''}`.trim());
  ok(submitPanel(s, 'kettle_meal', {}), 'kettle_meal');

  tr('ward');
  for (const [anchor, choice] of [['bell', 'bell_shutter'], ['ledge', 'ledge_outdoor'], ['stones', 'stones_exchange'], ['liftDial', 'lift_align']]) {
    ok(c({ type: 'interact', anchor, choice }), `${anchor} ${choice}`);
  }
  tr('station');
  ok(submitPanel(s, 'supper_choice', { choice: 'meal' }), 'supper_choice');
  tr('canopy');
  for (const [anchor, choice] of [['prints', 'prints_match'], ['fence', 'fence_ramp'], ['winch', 'winch_seasonal'], ['shelter', 'migration_wait'], ['report', 'report_count']]) {
    ok(c({ type: 'interact', anchor, choice }), `${anchor} ${choice}`);
  }

  tr('lungworks');
  ok(c({ type: 'interact', anchor: 'mine', choice: 'mine_borrow' }), 'mine_borrow');
  for (let i = 0; i < 8 && !s.lungworks.oreFractured; i++) {
    const r = c({ type: 'interact', anchor: 'mine', choice: 'mine_strike' });
    if (!r.ok) tickWorld(s, 7);
  }
  assert.equal(s.lungworks.oreFractured, true);
  ok(c({ type: 'interact', anchor: 'rubbing', choice: 'take_rubbing' }), 'take_rubbing');
  for (const key of ['a', 'b', 'c']) ok(c({ type: 'interact', anchor: 'vent', choice: `vent_cycle_${key}` }), `vent ${key}`);
  for (const [anchor, choice] of [['drum', 'drum_recover'], ['table', 'table_recover'], ['table', 'entry_shared'], ['table', 'service_pavilion']]) {
    ok(c({ type: 'interact', anchor, choice }), `${anchor} ${choice}`);
  }

  tr('salt');
  for (const [anchor, choice] of [['mosaic', 'mosaic_solve'], ['echo', 'echo_right'], ['negative', 'negative_develop']]) {
    ok(c({ type: 'interact', anchor, choice }), `${anchor} ${choice}`);
  }
  tr('station');
  ok(submitPanel(s, 'bench_delay', { delay: 1, mode: 'cord', snag: true }), 'bench_delay');
  ok(submitPanel(s, 'cast_examine', { uniformChoice: 'hang' }), 'cast_examine');
  assert.ok(s.story.I.cursor >= 4, 'closed gate completed');
  ok(c({ type: 'interact', anchor: 'kitchenLamp', choice: 'lamp_compare' }), 'lamp_compare');
  ok(submitPanel(s, 'gauge_align', { straight: true, curling: true }), 'gauge_align');
  for (let i = 0; i < 60; i++) advanceInvariant(s, 60);
  ok(c({ type: 'interact', anchor: 'calibration', choice: 'vane_tune' }), 'vane_tune');

  tr('orchard');
  for (let i = 0; i < 3; i++) ok(c({ type: 'interact', anchor: 'casts', choice: 'casts_fit' }), `casts_fit ${i}`);
  ok(submitPanel(s, 'tuner_open', { damper: 'ceramic-mid', filtered: true, shutterClosed: true, pitch: 0.53 }), 'tuner_open');
  for (const [anchor, choice] of [['bench', 'field_brush'], ['bench', 'field_slide'], ['drawers', 'drawer_open_archive'], ['drawers', 'drawer_open_archive'], ['stand', 'bulb_press']]) {
    ok(c({ type: 'interact', anchor, choice }), `${anchor} ${choice}`);
  }

  tr('engine');
  for (const intervals of [[0.55, 0.28, 0.82], [0.72, 0.32, 0.94], [0.55, 0.28, 0.82]]) {
    ok(submitPanel(s, 'oru_pulse', { intervals, repeated: true }), 'oru_pulse');
  }
  for (const [anchor, choice] of [['lens', 'mode_lens'], ['lens', 'practice_lens'], ['chair', 'gallery_lens']]) {
    ok(c({ type: 'interact', anchor, choice }), `${anchor} ${choice}`);
  }
  ok(submitPanel(s, 'model_open', { policy: 'sky' }), 'model_open');
  if (s.calendar.signalPending) {
    ok(c({ type: 'resolve_signal', action: 'observe' }), 'later signal');
  }

  const invite = endingInvitationStatus(s);
  assert.equal(invite.ready, true, invite.reason);
  for (const payload of [
    { action: 'service', service: 'seasonal' },
    { action: 'clearance', service: 'seasonal' },
    { action: 'witness', witness: 'oru' },
    { action: 'water', policy: 'sky' },
    { action: 'begin' },
  ]) ok(submitPanel(s, 'summit_open', payload), `summit ${payload.action}`);
  ok(c({ type: 'interact', anchor: 'flag', choice: 'final_raise' }), 'final_raise');

  const edit = buildFilmEdit(s);
  const check = validateEdit(edit);
  assert.equal(check.ok, true, check.errors.join(' '));
  assert.equal(edit.slots.length, 36);
  assert.equal(s.engine.finalCommitted, true);
});
