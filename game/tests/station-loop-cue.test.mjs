// The Last Platform loops at both ends; the player is never told so.
//
// Walking to a platform end used to raise a one-time toast ("Platform end.
// Keep walking to loop around to the other side."). The wrap is seamless, so
// narrating it broke the illusion and read like a debug message. The cue, its
// flag and its call are gone; the wrap itself is untouched (walk-path tests
// cover it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../site/src/main.js', import.meta.url), 'utf8');
const shell = readFileSync(new URL('../site/src/ui/shell.js', import.meta.url), 'utf8');

test('the station loop cue toast is gone from the app', () => {
  assert.doesNotMatch(main, /Platform end/, 'no Platform end toast copy');
  assert.doesNotMatch(main, /loop around to the other side/i, 'no loop-around copy');
  assert.doesNotMatch(main, /maybeStationLoopCue/, 'no loop cue method or call');
  assert.doesNotMatch(main, /stationLoopCueShown/, 'no loop cue flag');
  assert.doesNotMatch(shell, /Platform end|loop around to the other side/i, 'shell has no loop cue copy either');
});

test('the station wrap and the general toast still exist', () => {
  assert.match(main, /planStationLoop/, 'station loop route planning stays');
  assert.match(shell, /\n  toast\(text, kind = 'info', duration = 3600\) \{/, 'the shell toast helper stays for real moments');
});
