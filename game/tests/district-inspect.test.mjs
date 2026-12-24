// District Inspect (C) moments: two small findings in every district beyond
// the Last Platform. They share the station's rules (terse copy, human-sized
// reach, one-shot in state.oneShots) and add two of their own: each spot is
// placed in its district's region-local frame and reachable from a walkable
// point, and the sim layer's copy of the region origins stays equal to
// WORLD_LAYOUT.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../site/src/sim/state.js';
import {
  STATION_INSPECT_SPOTS, DISTRICT_INSPECT_SPOTS, ALL_INSPECT_SPOTS,
  INSPECT_REGION_ORIGINS, inspectSpotsForRegion, inspectSpotFor,
} from '../site/src/content/anchors.js';
import {
  inspectSpotNear, inspectSpotFound, inspectFoundCount, markInspectSpotFound,
} from '../site/src/sim/opening.js';
import { WORLD_LAYOUT, REGION_WALK_AREAS } from '../site/src/render/open-world.js';

const DISTRICTS = ['ward', 'canopy', 'lungworks', 'salt', 'orchard', 'engine', 'sound', 'northIce', 'southCoast'];
const fresh = () => createInitialState({ seed: 612, slotId: 'test-district-inspect' });

// World position of a region-local point.
const world = (region, x, z) => ({ x: INSPECT_REGION_ORIGINS[region].x + x, z: INSPECT_REGION_ORIGINS[region].z + z });

// Nearest point inside any of the region's walk rects, and the distance to it.
function nearestWalk(region, x, z) {
  let best = Infinity;
  for (const rect of REGION_WALK_AREAS[region]) {
    const nx = Math.min(rect.maxX, Math.max(rect.minX, x));
    const nz = Math.min(rect.maxZ, Math.max(rect.minZ, z));
    best = Math.min(best, Math.hypot(x - nx, z - nz));
  }
  return best;
}

test('district inspect spots: two or more per district, terse copy, human reach, no long dashes', () => {
  for (const region of DISTRICTS) {
    const spots = inspectSpotsForRegion(region);
    assert.ok(spots.length >= 2, `${region}: at least two inspects, got ${spots.length}`);
    for (const spot of spots) {
      assert.equal(spot.region, region, `${spot.id} carries its region`);
      assert.equal(inspectSpotFor(spot.id), spot, `${spot.id} resolves by id`);
      assert.equal(STATION_INSPECT_SPOTS.includes(spot), false, `${spot.id} is not a station spot`);
      assert.ok(Number.isFinite(spot.x) && Number.isFinite(spot.z), `${spot.id} has local coordinates`);
      assert.ok(spot.radius >= 1.5 && spot.radius <= 4, `${spot.id} reach is human sized`);
      assert.ok(spot.label.length <= 28, `${spot.id} label is terse (${spot.label.length})`);
      assert.ok(spot.title.length <= 34, `${spot.id} title is terse (${spot.title.length})`);
      assert.ok(spot.note.length > 30 && spot.note.length <= 140, `${spot.id} note is one short finding (${spot.note.length})`);
      assert.ok(spot.journal.length > 12 && spot.journal.length <= 90, `${spot.id} journal line is one line (${spot.journal.length})`);
      for (const text of [spot.label, spot.title, spot.note, spot.journal]) {
        assert.doesNotMatch(text, /[\u2013\u2014]/, `${spot.id} copy has no long dashes`);
      }
    }
  }
  const ids = ALL_INSPECT_SPOTS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'spot ids are unique across station and districts');
  const titles = ALL_INSPECT_SPOTS.map((s) => s.title);
  assert.equal(new Set(titles).size, titles.length, 'spot titles are unique');
  assert.equal(inspectSpotsForRegion('station').length, STATION_INSPECT_SPOTS.length, 'station keeps its own list');
  assert.equal(inspectSpotsForRegion('nowhere').length, 0, 'an unknown region has no spots');
});

test('district inspect spots: every spot sits in its district frame and inside reach of a walkable point', () => {
  for (const region of DISTRICTS) {
    const rect = REGION_WALK_AREAS[region][0];
    for (const spot of inspectSpotsForRegion(region)) {
      // Inside the district's own map, near its lane.
      assert.ok(spot.x >= rect.minX - 2 && spot.x <= rect.maxX + 2, `${spot.id} x ${spot.x} within ${region}`);
      assert.ok(spot.z >= rect.minZ - 4 && spot.z <= rect.maxZ + 4, `${spot.id} z ${spot.z} within ${region}`);
      // A walkable point exists inside the spot's reach (with a little margin
      // so the keeper is never forced onto the very edge of the reach).
      const gap = nearestWalk(region, spot.x, spot.z);
      assert.ok(gap <= spot.radius - 0.25, `${spot.id} reach ${spot.radius} covers the ${gap.toFixed(2)} m to the lane`);
    }
  }
});

test('district inspect spots in one district keep their reaches apart so a cue is never ambiguous', () => {
  for (const region of DISTRICTS) {
    const spots = inspectSpotsForRegion(region);
    for (let i = 0; i < spots.length; i += 1) {
      for (let j = i + 1; j < spots.length; j += 1) {
        const a = spots[i], b = spots[j];
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        assert.ok(d >= 4, `${region}: ${a.id} and ${b.id} stand at least 4 m apart (${d.toFixed(2)} m)`);
        assert.ok(d > a.radius + b.radius, `${region}: ${a.id} and ${b.id} reaches must not overlap (${d.toFixed(2)} m apart, reach sum ${(a.radius + b.radius).toFixed(2)} m)`);
      }
    }
  }
});

test('district inspect origins match WORLD_LAYOUT exactly', () => {
  for (const region of ['station', ...DISTRICTS]) {
    assert.ok(INSPECT_REGION_ORIGINS[region], `${region} has an origin`);
    assert.equal(INSPECT_REGION_ORIGINS[region].x, WORLD_LAYOUT[region].x, `${region} x origin`);
    assert.equal(INSPECT_REGION_ORIGINS[region].z, WORLD_LAYOUT[region].z, `${region} z origin`);
  }
  assert.equal(Object.keys(INSPECT_REGION_ORIGINS).length, Object.keys(WORLD_LAYOUT).length, 'same region set');
});

test('district inspect spots resolve from world coordinates only in their own region', () => {
  const state = fresh();
  const wardSkiff = inspectSpotFor('ward_skiff');
  const p = world('ward', wardSkiff.x, wardSkiff.z);
  // Standing on the spot in the Ward: found by world position.
  const inWard = { ...state, player: { ...state.player, region: 'ward', x: p.x, z: p.z } };
  assert.equal(inspectSpotNear(inWard, p.x, p.z).id, 'ward_skiff');
  // Same world coordinates while the game thinks Purl is on the station: no.
  assert.equal(inspectSpotNear({ ...inWard, player: { ...inWard.player, region: 'station' } }, p.x, p.z), null);
  // A station spot is not offered by world coords in a district.
  const clock = inspectSpotFor('clock');
  assert.equal(inspectSpotNear({ ...state, player: { ...state.player, region: 'ward' } }, clock.x, clock.z), null);
  // Far from the spot in the right region: nothing.
  assert.equal(inspectSpotNear(inWard, p.x + 9, p.z + 4), null);
  // Reach shrinks with the pad argument and grows when padded.
  const edge = { ...inWard, player: { ...inWard.player, x: p.x + wardSkiff.radius - 0.05, z: p.z } };
  assert.equal(inspectSpotNear(edge, edge.player.x, edge.player.z)?.id, 'ward_skiff');
  assert.equal(inspectSpotNear(edge, edge.player.x + 0.25, edge.player.z, 0.5)?.id, 'ward_skiff');
});

test('district inspect spots: each finding fires once, is counted with the station set, and ignores unknown ids', () => {
  const state = fresh();
  assert.equal(inspectFoundCount(state), 0);
  const wardTable = inspectSpotFor('ward_table');
  const p = world('ward', wardTable.x, wardTable.z);
  const inWard = { ...state, player: { ...state.player, region: 'ward', x: p.x, z: p.z } };
  assert.equal(inspectSpotNear(inWard, p.x, p.z).id, 'ward_table');
  assert.equal(markInspectSpotFound(inWard, 'ward_table'), true);
  assert.equal(markInspectSpotFound(inWard, 'ward_table'), false, 'second mark is a no-op');
  assert.equal(inspectSpotFound(inWard, 'ward_table'), true);
  assert.equal(inspectSpotNear(inWard, p.x, p.z), null, 'a found spot stops offering');
  assert.equal(inspectFoundCount(inWard), 1);
  // Counting spans the station and the districts.
  assert.equal(markInspectSpotFound(inWard, 'clock'), true);
  assert.equal(inspectFoundCount(inWard), 2);
  assert.equal(markInspectSpotFound(inWard, 'nope'), false, 'unknown ids are ignored');
  // The station's own spots still resolve in world coordinates (origin 0, 0).
  const clock = inspectSpotFor('clock');
  assert.equal(inspectSpotNear(fresh(), clock.x, clock.z)?.id, 'clock');
  assert.equal(markInspectSpotFound(fresh(), 'clock'), true, 'station spot marks as before');
});

test('district inspect spots cover every district and every station helper still agrees', () => {
  const counts = DISTRICTS.map((d) => inspectSpotsForRegion(d).length);
  assert.equal(counts.reduce((a, b) => a + b, 0), DISTRICT_INSPECT_SPOTS.length);
  assert.equal(ALL_INSPECT_SPOTS.length, STATION_INSPECT_SPOTS.length + DISTRICT_INSPECT_SPOTS.length);
  for (const id of ['ward_skiff', 'canopy_parasol', 'lungworks_tripod', 'salt_mosaic', 'orchard_hives',
    'engine_plaque', 'sound_skiff', 'northIce_camp', 'southCoast_rowboat']) {
    assert.ok(inspectSpotFor(id), `${id} exists`);
  }
});
