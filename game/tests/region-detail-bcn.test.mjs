// Fourth-pass detail regression tests for the Saffron Canopy, the Lungworks
// and the Lantern Pack (northIce). Each district's own life module now adds a
// second layer of set dressing (hanging lianas, parasols, rill, bellows, cage
// lantern, ice hares, aurora, ruins and more). These tests build each region
// headlessly and guard three things:
//   1. the new named groups exist and are visual-only (noBlocker),
//   2. the new props sit off the walk band or hang above head height,
//   3. the anchors and update loop still work at several times.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRegion } from '../site/src/render/region-kit.js';

const CANOPY_GROUPS = [
  'Canopy hanging lianas', 'Canopy parasol grove', 'Canopy glowwater rill',
  'Canopy glowcap grove', 'Canopy trunk fungi', 'Canopy sun shafts', 'Canopy trail markers',
];
const LUNG_GROUPS = [
  'Great breathing bellows', 'Mine cage lantern', 'Hazard markers', 'Hanging boughs',
  'Lantern grotto', 'Lungworks gold nuggets', 'Rail buffer and tool crate', 'Survey tripod',
];
const ICE_GROUPS = ['Ice hares', 'Aurora curtains', 'Ice trimmings', 'Ice camp', 'Far ice ruins', 'Drifting lanterns'];

function findGroup(root, name) {
  let hit = null;
  root.traverse((o) => { if (!hit && o.name === name && o.isGroup) hit = o; });
  return hit;
}

function countMeshes(root) {
  let meshes = 0, inst = 0;
  root.traverse((o) => { if (o.isMesh) { meshes += 1; if (o.isInstancedMesh) inst += 1; } });
  return { meshes, inst };
}

function worldBounds(root) {
  root.updateMatrixWorld(true);
  const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    const v = new (o.position.constructor)();
    const inst = new (o.matrixWorld.constructor)();
    const m = new (o.matrixWorld.constructor)();
    const count = o.isInstancedMesh ? o.count : 1;
    for (let i = 0; i < count; i += 1) {
      if (o.isInstancedMesh) { o.getMatrixAt(i, inst); m.multiplyMatrices(o.matrixWorld, inst); } else m.copy(o.matrixWorld);
      for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
        v.set(x, y, z).applyMatrix4(m);
        box.minX = Math.min(box.minX, v.x); box.maxX = Math.max(box.maxX, v.x);
        box.minY = Math.min(box.minY, v.y); box.maxY = Math.max(box.maxY, v.y);
        box.minZ = Math.min(box.minZ, v.z); box.maxZ = Math.max(box.maxZ, v.z);
      }
    }
  });
  return box;
}

function assertDetailGroups(built, names, minMeshes, label) {
  const found = [];
  for (const name of names) {
    const g = findGroup(built.group, name);
    assert.ok(g, `${label}: missing detail group "${name}"`);
    assert.equal(g.userData.noBlocker, true, `${label}: "${name}" must be visual only (noBlocker)`);
    found.push(g);
  }
  let meshes = 0, inst = 0;
  for (const g of found) { const c = countMeshes(g); meshes += c.meshes; inst += c.inst; }
  assert.ok(meshes >= minMeshes, `${label}: expected at least ${minMeshes} detail meshes, got ${meshes}`);
  assert.ok(inst >= 2, `${label}: expected instanced detail batches, got ${inst}`);
  return { meshes, inst };
}

test('Saffron Canopy: fourth-pass detail groups exist, hang clear and keep anchors', () => {
  const built = buildRegion('canopy', { quality: 'high' });
  const counts = assertDetailGroups(built, CANOPY_GROUPS, 400, 'canopy');
  assert.ok(counts.meshes <= 900, 'canopy detail stays within a lean mesh budget');

  // Lianas and their bells hang above head height: nothing dips into the lane.
  const lianas = findGroup(built.group, 'Canopy hanging lianas');
  const lb = worldBounds(lianas);
  assert.ok(lb.minY > 2.4, `lianas hang clear (lowest point ${lb.minY.toFixed(2)} m)`);

  // Parasol caps rise over the viaduct line (>= 4.5 m above the ground).
  const grove = findGroup(built.group, 'Canopy parasol grove');
  assert.ok(worldBounds(grove).maxY > 6, 'parasol grove rises above the viaduct');

  // More residents in the grove; the original actors are untouched.
  for (const id of ['bridle', 'awl', 'moth', 'turnleafA', 'turnleafB', 'turnleafC', 'mothB', 'mothC', 'beetleB', 'beetleC']) {
    assert.ok(built.actors[id], `canopy actor ${id} present`);
  }
  assert.deepEqual(Object.keys(built.anchors).sort(), ['bridle', 'fence', 'prints', 'refuge', 'report', 'rill', 'shelter', 'winch']);
  built.update(1.1, 0.016); built.update(6.4, 0.016); built.update(14.2, 0.016);
  built.dispose();
});

test('Lungworks: fourth-pass detail groups exist, sit off the walk band and keep anchors', () => {
  const built = buildRegion('lungworks', { quality: 'high' });
  const counts = assertDetailGroups(built, LUNG_GROUPS, 200, 'lungworks');
  assert.ok(counts.meshes <= 600, 'lungworks detail stays within a lean mesh budget');

  // The bellows wall and the cage lantern sit behind the walk band (z max < 3.15).
  const bellows = findGroup(built.group, 'Great breathing bellows');
  const bb = worldBounds(bellows);
  assert.ok(bb.maxZ < 3.0, `bellows stay behind the deck (max z ${bb.maxZ.toFixed(2)})`);
  assert.ok(bb.maxY > 4.5, 'bellows rise into the cavern wall');
  const cage = findGroup(built.group, 'Mine cage lantern');
  assert.ok(worldBounds(cage).maxZ < 1.0, 'cage lantern hangs over the mine mouth, not the lane');

  // Hazard boards line the deck edges without leaving the deck.
  const hazard = findGroup(built.group, 'Hazard markers');
  const hb = worldBounds(hazard);
  assert.ok(hb.minZ > 3.1 && hb.maxZ < 7.4, `hazard markers stay on the deck (z ${hb.minZ.toFixed(2)}..${hb.maxZ.toFixed(2)})`);

  // New residents join the limpet; original anchors are unchanged.
  for (const id of ['limpet', 'beetleA', 'beetleB', 'mothA', 'mothB', 'limpetB']) {
    assert.ok(built.actors[id], `lungworks actor ${id} present`);
  }
  assert.deepEqual(Object.keys(built.anchors).sort(), ['assembly', 'bypass', 'drum', 'heat', 'mine', 'rubbing', 'table', 'vent']);
  built.update(1.1, 0.016); built.update(6.4, 0.016); built.update(14.2, 0.016);
  built.dispose();
});

test('Lantern Pack: fourth-pass detail groups exist, hares sit in the lead and anchors stay', () => {
  const built = buildRegion('northIce', { quality: 'high' });
  const counts = assertDetailGroups(built, ICE_GROUPS, 180, 'northIce');
  assert.ok(counts.meshes <= 500, 'northIce detail stays within a lean mesh budget');

  const hares = findGroup(built.group, 'Ice hares');
  const big = hares.children.filter((c) => c.name === 'Ice hare');
  const pups = hares.children.filter((c) => c.name === 'Snow pup');
  assert.ok(big.length >= 5, 'at least five surfacing ice hares');
  assert.ok(pups.length >= 4, 'at least four snow pups');
  for (const h of big) {
    const z = h.position.z;
    assert.ok(z > 8.2 || z < -4.5, `ice hare at z ${z} surfaces beyond the snow lane`);
  }

  // Icicle batch and snow caps sit on the arches / mast, well clear of the lane floor.
  const trim = findGroup(built.group, 'Ice trimmings');
  const tb = worldBounds(trim);
  assert.ok(tb.maxY > 3.5, 'icicles and snow caps crown the mast and arches');
  assert.ok(tb.minY > -0.25, 'snow caps sit on the ice, not below it');
  let icicles = null;
  trim.traverse((o) => { if (o.isInstancedMesh && o.name === 'Icicles') icicles = o; });
  assert.ok(icicles && icicles.count >= 40, 'icicle batch built');
  assert.ok(worldBounds(icicles).minY >= 0, 'no icicle dips below the ice surface');

  assert.deepEqual(Object.keys(built.anchors).sort(), ['lead', 'mast', 'mooring', 'panel']);
  built.update(1.1, 0.016); built.update(6.4, 0.016); built.update(14.2, 0.016);
  built.dispose();
});
