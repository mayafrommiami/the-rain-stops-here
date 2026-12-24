import test from 'node:test';
import assert from 'node:assert/strict';
import { STATION_LOOP } from '../site/src/sim/walk-path.js';
import {
  TILE, DRAGON_POND, pondMetric, inDragonPond, STARTER_SQUARES, starterSquare,
  growInSpring, growthTween, WILD_TREES, dressStationWilds,
} from '../site/src/render/world-wilds.js';
import { buildRegion } from '../site/src/render/region-kit.js';

// Station walk rects that matter for the wild dressing (from REGION_WALK_AREAS):
// the platform band, the terrace garden, the fence-gate strip and the cemetery yard.
const WALK_BANDS = [
  { minX: -19.0, maxX: 24.0, minZ: -0.8, maxZ: 6.05 },
  { minX: -19.4, maxX: 18.5, minZ: 5.75, maxZ: 11.5 },
  { minX: -12.45, maxX: -11.2, minZ: 11.3, maxZ: 12.25 },
  { minX: -16.4, maxX: -10.9, minZ: 12.15, maxZ: 14.45 },
];
const insideBand = (b, x, z, pad = 0) => x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad;

test('station loop tile constants match STATION_LOOP', () => {
  assert.equal(TILE.minX, STATION_LOOP.minX);
  assert.equal(TILE.maxX, STATION_LOOP.maxX);
  assert.equal(TILE.width, STATION_LOOP.period);
  assert.equal(TILE.centerX, (TILE.minX + TILE.maxX) / 2);
});

test('wild trees stay inside one loop tile so the echo repeats them without overlap', () => {
  assert.ok(WILD_TREES.length >= 24, 'expected a rich roster on both banks');
  for (const [x, z, style, scale, silhouette, seed] of WILD_TREES) {
    assert.ok(x >= TILE.minX + 0.3 && x <= TILE.maxX - 0.3, `tree at x ${x} must sit inside the tile`);
    assert.ok(scale > 0.5 && scale < 2, 'tree scale stays sensible');
    for (const band of WALK_BANDS) assert.ok(!insideBand(band, x, z, 0.6), `tree at (${x}, ${z}) intrudes on a walk rect`);
    assert.ok(Number.isFinite(seed) && Number.isFinite(z) && typeof silhouette === 'string' && typeof style === 'string');
  }
  // No copy-paste: seeds are unique, and the roster uses many silhouettes.
  const seeds = new Set(WILD_TREES.map((t) => t[5]));
  assert.equal(seeds.size, WILD_TREES.length, 'every tree has its own seed');
  const silhouettes = new Set(WILD_TREES.map((t) => t[4]));
  assert.ok(silhouettes.size >= 6, `expected 6+ silhouettes, got ${[...silhouettes].join(', ')}`);
  const styles = new Set(WILD_TREES.map((t) => t[2]));
  assert.ok(styles.size >= 5, 'expected varied leaf tones');
  // Both banks are dressed.
  assert.ok(WILD_TREES.filter((t) => t[1] > 12).length >= 10, 'south garden trees');
  assert.ok(WILD_TREES.filter((t) => t[1] < -6.5).length >= 10, 'north bank trees');
});

test('dragon pond sits outside every walk rect and inside the loop tile', () => {
  assert.ok(DRAGON_POND.x - DRAGON_POND.rx >= TILE.minX && DRAGON_POND.x + DRAGON_POND.rx <= TILE.maxX);
  for (const band of WALK_BANDS) {
    const nx = Math.max(band.minX, Math.min(DRAGON_POND.x, band.maxX));
    const nz = Math.max(band.minZ, Math.min(DRAGON_POND.z, band.maxZ));
    assert.ok(pondMetric(nx, nz) > 1.4, 'pond bank stays clear of the walk rects');
  }
  assert.equal(inDragonPond(DRAGON_POND.x, DRAGON_POND.z), true);
  assert.equal(inDragonPond(DRAGON_POND.x + DRAGON_POND.rx + 0.1, DRAGON_POND.z), false);
  assert.equal(inDragonPond(-13.3, 13.6), false, 'the cemetery yard is dry land');
  // Pond is near the cemetery yard, framed from the gate.
  const d = Math.hypot(DRAGON_POND.x + 13.5, DRAGON_POND.z - 14.4);
  assert.ok(d < 6, 'pond is within view of the cemetery');
});

test('starter squares are four distinct designs', () => {
  assert.equal(STARTER_SQUARES.length, 4);
  assert.deepEqual(STARTER_SQUARES.map((s) => s.num), [1, 2, 3, 4]);
  assert.equal(new Set(STARTER_SQUARES.map((s) => s.soil)).size, 4, 'distinct soil tints');
  assert.equal(new Set(STARTER_SQUARES.map((s) => s.furrow)).size, 4, 'distinct furrow colours');
  assert.equal(new Set(STARTER_SQUARES.map((s) => s.accent)).size, 4, 'distinct accent colours');
  assert.equal(new Set(STARTER_SQUARES.map((s) => s.pattern)).size, 4, 'distinct furrow patterns');
  assert.equal(new Set(STARTER_SQUARES.map((s) => s.glyph)).size, 4, 'distinct seed glyphs');
  assert.equal(starterSquare(1).num, 1);
  assert.equal(starterSquare(4).pattern, 'mound');
  assert.equal(starterSquare(99).num, 4, 'out-of-range clamps safely');
  assert.equal(starterSquare(-3).num, 1);
});

test('crop grow-in spring starts at zero, overshoots and settles at one', () => {
  assert.equal(growInSpring(0), 0);
  assert.ok(Math.abs(growInSpring(1) - 1) < 0.02);
  assert.ok(Math.abs(growInSpring(1.7) - 1) < 0.02, 'clamps past 1');
  let peak = 0;
  for (let i = 0; i <= 100; i += 1) peak = Math.max(peak, growInSpring(i / 100));
  assert.ok(peak > 1.05 && peak < 1.25, `expected a springy overshoot, peak ${peak}`);
  // Stays positive after the first frame so nothing flickers inside-out.
  for (let i = 1; i <= 100; i += 1) assert.ok(growInSpring(i / 100) > 0);
  assert.ok(Math.abs(growthTween(0)) < 1e-9);
  assert.ok(Math.abs(growthTween(1) - 1) < 1e-6);
  assert.ok(growthTween(0.6) > 1, 'tween eases out past its target before settling');
  assert.ok(Math.abs(growthTween(2) - 1) < 1e-6);
});

test('station region builds headless (film stage / Node) with the wild dressing attached', () => {
  const built = buildRegion('station', { quality: 'low' });
  assert.ok(built && built.group, 'region group');
  const names = [];
  built.group.traverse((o) => { if (o.name) names.push(o.name); });
  for (const wanted of ['Embankment and railway', 'Keeper cemetery', 'Wilds: roots, fungi, pond and dragons', 'Broken botanical canopy', 'Starter garden beds']) {
    assert.ok(names.includes(wanted), `missing "${wanted}"`);
  }
  assert.ok(typeof dressStationWilds === 'function');
  // Every wild node is visual only: the wilds group opts out of auto-colliders.
  const wilds = built.group.children.find((c) => c.name === 'Wilds: roots, fungi, pond and dragons');
  assert.equal(wilds.userData.noBlocker, true);
});

test('station clock dial stands forward of the full-depth canopy roof so it is never hidden', () => {
  // The third-pass canopy roof is a full-depth plane (z -1.9..3.9, y ~6.4..7.0).
  // The clock dial used to sit at z 1.28 under the blue panel and was invisible
  // from every platform camera. These bounds catch any regression that moves
  // the clock back under the roof or drops the roof over the dial again.
  const built = buildRegion('station', { quality: 'low' });
  const clocks = [];
  const roof = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, minY: Infinity, maxY: -Infinity };
  let roofMeshes = 0;
  built.group.updateMatrixWorld(true);
  built.group.traverse((o) => {
    if (o.name === 'Station clock') clocks.push(o);
    if (o.isMesh && o.material && /Canopy (blue|rose) roof/.test(o.material.name || '')) {
      roofMeshes += 1;
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      const v = new (o.position.constructor)();
      for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
        v.set(x, y, z).applyMatrix4(o.matrixWorld);
        roof.minX = Math.min(roof.minX, v.x); roof.maxX = Math.max(roof.maxX, v.x);
        roof.minY = Math.min(roof.minY, v.y); roof.maxY = Math.max(roof.maxY, v.y);
        roof.minZ = Math.min(roof.minZ, v.z); roof.maxZ = Math.max(roof.maxZ, v.z);
      }
    }
  });
  assert.equal(clocks.length, 1, 'one station clock group');
  assert.ok(roofMeshes >= 4, 'canopy roof panels present');
  const clock = clocks[0];
  const scale = clock.scale.x;
  const dialZ = clock.position.z + 0.146 * scale; // dial face in the clock group's local units
  const drumBackZ = clock.position.z - 0.10 * scale; // back of the brass drum (local z ~ -0.10)
  assert.ok(clock.position.x > roof.minX && clock.position.x < roof.maxX, 'clock stands under the canopy x span');
  assert.ok(clock.position.z > roof.maxZ + 0.4, `clock z ${clock.position.z} must clear the roof front edge ${roof.maxZ.toFixed(2)}`);
  assert.ok(dialZ > roof.maxZ, `dial face z ${dialZ.toFixed(2)} must be forward of the roof edge ${roof.maxZ.toFixed(2)}`);
  assert.ok(drumBackZ > roof.maxZ, `clock drum z ${drumBackZ.toFixed(2)} must clear the roof edge too`);
});
