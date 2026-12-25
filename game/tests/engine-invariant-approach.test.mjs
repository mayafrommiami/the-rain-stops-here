// Weather Engine: the "Painted rail interval" anchor (invariantApproach) offers
// "Follow the rail interval" once the aperture is aligned, but the command
// used to fall through to "That action is not available here yet." These
// tests pin the door: gated before alignment, opens the Invariant once
// aligned, and matches the station calibration vane's answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../site/src/sim/state.js';
import { availableInteractions, dispatch } from '../site/src/sim/commands.js';

const fresh = () => createInitialState({ seed: 612, slotId: 'test-engine-door' });

test('the painted rail interval offers a gated door that is disabled before the aperture is aligned', () => {
  const state = fresh();
  state.world.unlocked = ['station', 'engine'];
  state.player.region = 'engine';
  const opts = availableInteractions(state, 'engine', 'invariantApproach');
  assert.deepEqual(opts.map((o) => o.id), ['invariant_enter']);
  assert.equal(opts[0].enabled, false);
  assert.match(opts[0].reason, /Align/i);
  const refused = dispatch(state, { type: 'interact', anchor: 'invariantApproach', choice: 'invariant_enter' });
  assert.equal(refused.ok, false);
  assert.doesNotMatch(refused.reason || '', /not available here yet/i);
});

test('once the aperture is aligned the rail interval opens the Invariant, like the station vane', () => {
  const state = fresh();
  state.world.unlocked = ['station', 'engine'];
  state.clues.apertureAligned = true;
  state.player.region = 'engine';
  const door = availableInteractions(state, 'engine', 'invariantApproach').find((o) => o.id === 'invariant_enter');
  assert.ok(door, 'the door is offered');
  assert.equal(door.enabled, true, 'the door is enabled');
  const first = dispatch(state, { type: 'interact', anchor: 'invariantApproach', choice: 'invariant_enter' });
  assert.equal(first.ok, true, first.reason || 'engine door answers');
  assert.equal(first.enterInvariant, true, 'the engine door sends the keeper into the Invariant');
  const again = dispatch(state, { type: 'interact', anchor: 'invariantApproach', choice: 'invariant_enter' });
  assert.equal(again.ok, true);
  assert.equal(again.enterInvariant, true);
  state.player.region = 'station';
  const stationDoor = dispatch(state, { type: 'interact', anchor: 'calibration', choice: 'invariant_enter' });
  assert.equal(stationDoor.ok, true);
  assert.equal(stationDoor.enterInvariant, true);
});
