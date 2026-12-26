// Weather Engine geometry: gallery bridge, approach gate, lever plinth, aqueduct end.
//
// Four defects from the Weather Engine QC audit:
//   - the Gallery bridge ran 7.2 m from x 7.2 to 14.4, so its east half lay
//     inside the raised far gallery and its rail posts poked up through the
//     gallery slab (its west end also ran under the summit deck);
//   - the calibration approach gate was a solid 0.7 x 1.65 x 1.55 m brass block
//     standing on the anchor, so Purl walked into the block; the two "rails"
//     beside it were shin-high bars across the deck;
//   - the final-lever plinth (4.8 x 1.35 m, top 1.12) was only covered by the
//     levers circle at its centre, leaving both ends of the iron base walkable;
//   - the orchard-engine aqueduct curled 4.2 m into the deck to local (0, 7.0),
//     inside the levers circle and through the plinth.
// These tests pin the corrected geometry and the new plinth collider.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildRegion } from '../site/src/render/region-kit.js';

const WALK = [{ minX: -18.3, maxX: 18.6, minZ: 2.85, maxZ: 8.75 }];
let cached = null;
function engineSet() {
  if (!cached) {
    cached = buildRegion('engine', { quality: 'high', walkAreas: WALK });
    cached.group.updateMatrixWorld(true);
  }
  return cached;
}
const boxOf = (o) => new THREE.Box3().setFromObject(o);
const xzOverlap = (a, b, pad = 0) => a.min.x < b.max.x - pad && a.max.x > b.min.x + pad && a.min.z < b.max.z - pad && a.max.z > b.min.z + pad;

test('the gallery bridge spans only the gap between the summit deck and the far gallery', () => {
  const g = engineSet().group;
  const bridge = g.getObjectByName('Gallery bridge');
  const summit = g.getObjectByName('Summit inspection point');
  const gallery = g.getObjectByName('Far gallery across the river');
  assert.ok(bridge && summit && gallery, 'bridge, summit and gallery exist');
  const slabOf = (group, top) => {
    const hit = group.children.find((c) => c.isMesh && Math.abs(boxOf(c).max.y - top) < 0.03);
    assert.ok(hit, `slab with top ${top} found in ${group.name}`);
    return boxOf(hit);
  };
  const summitSlab = slabOf(summit, 0.82);
  const gallerySlab = slabOf(gallery, 0.895);
  const galleryBase = slabOf(gallery, 0.79);
  const bb = boxOf(bridge);
  // Contact with both platforms (the rail posts add 8 cm either side of the deck).
  assert.ok(bb.min.x >= summitSlab.max.x - 0.12 && bb.min.x <= summitSlab.max.x + 0.08,
    `bridge west end ${bb.min.x.toFixed(2)} meets the summit edge ${summitSlab.max.x.toFixed(2)}`);
  assert.ok(bb.max.x >= galleryBase.min.x - 0.08 && bb.max.x <= galleryBase.min.x + 0.12,
    `bridge east end ${bb.max.x.toFixed(2)} meets the gallery base ${galleryBase.min.x.toFixed(2)}`);
  // No footprint shared with either raised deck: no post or rail can rise through a floor.
  assert.equal(xzOverlap(bb, summitSlab, 0.15), false, 'the bridge never runs under the summit deck');
  assert.equal(xzOverlap(bb, gallerySlab, 0.15), false, 'the bridge never runs into the gallery slab');
  assert.equal(xzOverlap(bb, galleryBase, 0.15), false, 'the bridge never runs into the gallery base');
  // The bridge deck is now flush with the summit deck (0.82) and the gallery
  // base (0.79), so its rails rise to about 1.86 like both neighbouring
  // parapets instead of sitting as a low boardwalk at deck-top 0.44.
  assert.ok(bb.max.y <= 1.95 && bb.max.y >= 1.75, `the raised bridge rails match the parapets (top ${bb.max.y.toFixed(2)})`);
  assert.ok(bb.min.y >= 0.2 && bb.min.y <= 0.36, `the bridge deck foot reaches down into the plate (bottom ${bb.min.y.toFixed(2)})`);
  // No bridge mesh has its centre inside a raised deck footprint.
  const centres = [];
  bridge.traverse((o) => { if (o.isMesh) centres.push(boxOf(o).getCenter(new THREE.Vector3())); });
  assert.ok(centres.length >= 4, 'the bridge has its deck, strips, posts and rails');
  for (const c of centres) {
    // The end posts stand exactly on the platform faces, so keep a 2 cm skin
    // off each edge: a centre on the face is outside, not inside.
    const eps = 0.02;
    const inSummit = c.x > summitSlab.min.x + eps && c.x < summitSlab.max.x - eps && c.z > summitSlab.min.z + eps && c.z < summitSlab.max.z - eps;
    const inGallery = c.x > galleryBase.min.x + eps && c.x < galleryBase.max.x - eps && c.z > galleryBase.min.z + eps && c.z < galleryBase.max.z - eps;
    assert.equal(inSummit || inGallery, false, `bridge mesh centre (${c.x.toFixed(2)}, ${c.z.toFixed(2)}) sits outside the raised decks`);
  }
  // The bridge opts out of the auto-collider pass so its slim posts never block the crossing.
  assert.equal(bridge.userData.noBlocker, true, 'the bridge is a noBlocker group');
});

test('the calibration approach gate is an open portal, not a solid block across the walkway', () => {
  const g = engineSet().group;
  const approach = g.getObjectByName('Invariant calibration approach');
  assert.ok(approach, 'the calibration approach exists');
  // Approach-local rays along the walk axis (+x). The deck top is local y 0.18.
  const ray = new THREE.Raycaster();
  const hitAt = (y, z) => {
    const from = new THREE.Vector3(-1.2, y, z).applyMatrix4(approach.matrixWorld);
    const dir = new THREE.Vector3(1, 0, 0).transformDirection(approach.matrixWorld);
    ray.set(from, dir);
    ray.near = 0;
    ray.far = 2.4;
    return ray.intersectObject(approach, true).find((h) => h.object.isMesh && h.object.visible);
  };
  // Open air through the doorway: waist, chest, and up to under the lintel (1.37 m of clear height).
  assert.equal(hitAt(0.75, 0), undefined, 'the doorway is open at waist height on the anchor');
  assert.equal(hitAt(1.0, 0), undefined, 'the doorway is open at chest height');
  assert.equal(hitAt(1.55, 0), undefined, 'clear up to 1.37 m above the deck top');
  assert.equal(hitAt(0.75, 0.46), undefined, 'the doorway is at least 0.92 m wide');
  assert.equal(hitAt(0.75, -0.46), undefined, 'the doorway is open on both sides of the centre line');
  // Solid structure around the opening.
  assert.ok(hitAt(0.75, 0.645), 'the east jamb stands beside the opening');
  assert.ok(hitAt(0.75, -0.645), 'the west jamb stands beside the opening');
  const lintel = hitAt(1.72, 0);
  assert.ok(lintel, 'a lintel closes the top of the portal');
  assert.ok(lintel.point.y >= 2.0, `lintel underside sits at y ${lintel.point.y.toFixed(2)} (at least 2.0), above Purl`);
  // The old solid block filled the doorway; nothing opaque sits at the anchor
  // between the jambs from the deck up to 1.37 m.
  const block = hitAt(0.95, 0.0);
  assert.equal(block, undefined, 'no solid block stands on the anchor');
});

test('the final-lever plinth is solid at both ends and the levers anchor is still reachable', async () => {
  const { OpenWorld } = await import('../site/src/render/open-world.js');
  const world = Object.create(OpenWorld.prototype);
  world.lastState = null;
  world.connections = [];
  world.localLinks = [];
  world.obstacles = [];
  world.rectObstacles = [];
  world.solidRects = [];
  world.decorBlockers = [];
  world.regions = new Map();
  world.surfaceHeights = { engine: 0.44 };
  world.anchorsByRegion = new Map();
  world.anchorsByRegion.set('engine', {
    model: { localX: -3.5, localZ: 4.9 },
    levers: { localX: -0.5, localZ: 6.0 },
    summit: { localX: 5.0, localZ: 7.4 },
    gallery: { localX: 16.3, localZ: 5.2 },
    lens: { localX: 12.1, localZ: 5.25 },
    shutter: { localX: 15.2, localZ: 4.75 },
    oru: { localX: 17.85, localZ: 5.7 },
    invariantApproach: { localX: -17.3, localZ: 5.2 },
  });
  world.buildObstaclesBounds();
  const rect = world.rectObstacles.find((r) => r.region === 'engine' && r.anchorId === 'leversPlinth');
  assert.ok(rect, 'the engine lever-plinth rect obstacle is authored');
  assert.ok(Math.abs(rect.minX - (276 - 2.9)) < 1e-6 && Math.abs(rect.maxX - (276 + 1.9)) < 1e-6, 'rect spans the real lever base in x');
  assert.ok(Math.abs(rect.minZ - (-12 + 5.325)) < 1e-6 && Math.abs(rect.maxZ - (-12 + 6.675)) < 1e-6, 'rect spans the real lever base in z');
  const state = { world: { unlocked: ['engine'] }, player: { region: 'engine' } };
  const at = (lx, lz) => world.isWalkable(276 + lx, -12 + lz, state);
  const strict = (lx, lz) => world.isWalkableStrict(276 + lx, -12 + lz, state);
  // Both ends of the iron base (and its middle) are solid now.
  for (const [lx, lz] of [[1.5, 6.5], [1.8, 5.6], [1.9, 6.0], [0, 6.6], [-2.6, 6.5], [-2.7, 5.5], [-2.9, 6.0]]) {
    assert.equal(at(lx, lz), false, `plinth end (${lx}, ${lz}) is no longer walkable`);
  }
  assert.equal(strict(1.5, 6.5), false, 'the strict planner view also blocks the plinth end');
  assert.equal(strict(-2.6, 6.5), false, 'the strict planner view blocks the west end too');
  // The levers anchor keeps its approaches: north and south lane points are
  // walkable and inside its 2.1 m reach (the context picker divides by radius).
  assert.equal(at(1.0, 4.85), true, 'north approach point is walkable');
  assert.ok(Math.hypot(1.0 - (-0.5), 4.85 - 6.0) <= 2.1, 'north approach point is inside the levers anchor reach');
  assert.equal(at(0.4, 7.6), true, 'south approach point is walkable');
  assert.ok(Math.hypot(0.4 - (-0.5), 7.6 - 6.0) <= 2.1, 'south approach point is inside the levers anchor reach');
  assert.equal(at(0.45, 3.6), true, 'the district spawn stays walkable');
});

test('the orchard-engine aqueduct ends on the north lane, clear of the plinth and the levers circle', () => {
  const src = readFileSync(new URL('../site/src/render/open-world.js', import.meta.url), 'utf8');
  const at = src.indexOf("id: 'orchard-engine'");
  assert.ok(at >= 0, 'the orchard-engine connector definition exists');
  const def = src.slice(src.lastIndexOf('{', at), src.indexOf("label: 'The Engine Aqueduct'", at));
  const ptsMatch = /points:\s*(\[\[.*?\]\])/s.exec(def);
  assert.ok(ptsMatch, 'the points list is present');
  const pts = JSON.parse(ptsMatch[1].replace(/\s+/g, ''));
  const width = Number(/width:\s*([\d.]+)/.exec(def)[1]);
  const local = pts.map(([x, z]) => [x - 276, z + 12]);
  const last = local[local.length - 1];
  assert.ok(Math.abs(last[0]) < 1e-9 && Math.abs(last[1] - 2.8) < 1e-9, `the aqueduct ends at engine-local (0, 2.8), the north lane edge (got ${last})`);
  // No waypoint runs into the levers circle keep-out (r 1.3 + body pad 0.36) or the plinth keep-out.
  for (const [lx, lz] of local) {
    assert.ok(Math.hypot(lx - (-0.5), lz - 6.0) > 1.3 + 0.36, `waypoint (${lx}, ${lz}) stays outside the levers circle`);
    const inPlinth = lx > -2.9 - 0.36 && lx < 1.9 + 0.36 && lz > 5.325 - 0.36 && lz < 6.675 + 0.36;
    assert.equal(inPlinth, false, `waypoint (${lx}, ${lz}) stays out of the plinth keep-out`);
  }
  // The walkable swath apron at the end stays north of the plinth keep-out.
  const swath = width / 2 - 0.38;
  assert.ok(last[1] + swath < 5.325 - 0.36, `swath apron top ${(last[1] + swath).toFixed(2)} stops short of the plinth keep-out (4.965)`);
  // It arrives at the deck's north edge (walk rect minZ 2.85).
  assert.ok(last[1] >= 2.75 && last[1] <= 3.05, `the end ${last[1]} sits on the north lane edge`);
});
