// Wave 2 district detail pass for the Drowned Ward, Salt Cathedral and Outer
// Sound (site/src/render/life/{ward,salt,sound}.js). Confirms the new named
// set pieces build with real mesh counts, animate without warnings, and never
// seed an implicit collider inside a district's walkable band.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildRegion } from '../site/src/render/region-kit.js';
import { REGION_WALK_AREAS } from '../site/src/render/open-world.js';

const SURFACE = { ward: 0.74, salt: 0.42, sound: 0.72 };

const NEW_GROUPS = {
  ward: [
    'Ward wisteria drapes', 'Ward hanging baskets', 'Drowned cafe table', 'Ward herons',
    'Ward moored pontoon', 'Ward moored skiff', 'Ward duck family',
  ],
  salt: [
    'Salt coral trees', 'Salt glasshouse vault', 'Salt sun shafts', 'Salt pool steps',
    'Salt dripstones', 'Salt lavender urns', 'Salt sun medallion', 'Salt lizards',
  ],
  sound: [
    'Sound manta ray', 'Sound sea stacks', 'Sound harbour seals', 'Sound jetty cargo',
    'Sound lighthouse beam', 'Sound anemometer mast', 'Sound tide line', 'Sound mooring floats',
  ],
};

const MIN_NEW_MESHES = { ward: 180, salt: 180, sound: 110 };

function scan(id) {
  const built = buildRegion(id, { quality: 'low' });
  built.group.updateMatrixWorld(true);
  const wanted = new Set(NEW_GROUPS[id]);
  const found = new Map();
  const roots = [];
  let regionMeshes = 0;
  built.group.traverse((o) => {
    if (o.isMesh) regionMeshes += 1;
    if (o.name && wanted.has(o.name)) {
      found.set(o.name, (found.get(o.name) || 0) + 1);
      roots.push(o);
    }
  });
  const meshes = [];
  for (const root of roots) root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  return { built, found, roots, meshes, regionMeshes };
}

function markedNoBlocker(mesh, regionGroup) {
  let p = mesh;
  while (p && p !== regionGroup) {
    if (p.userData?.noBlocker) return true;
    p = p.parent;
  }
  return false;
}

for (const id of Object.keys(NEW_GROUPS)) {
  test(`${id}: reference detail set pieces build at full authored density`, () => {
    const { built, found, meshes, regionMeshes } = scan(id);
    for (const name of NEW_GROUPS[id]) {
      assert.ok((found.get(name) || 0) >= 1, `${id}: missing set piece group "${name}"`);
    }
    assert.ok(meshes.length >= MIN_NEW_MESHES[id], `${id}: only ${meshes.length} new meshes in the detail set (expected >= ${MIN_NEW_MESHES[id]})`);
    assert.ok(regionMeshes >= 600, `${id}: region total mesh count unexpectedly low (${regionMeshes})`);
    built.dispose();
  });

  test(`${id}: reference detail adds no implicit collider inside the walk band`, () => {
    const { built, meshes } = scan(id);
    const rects = REGION_WALK_AREAS[id];
    const anchors = Object.values(built.anchors || {});
    const surface = SURFACE[id];
    const offenders = [];
    for (const mesh of meshes) {
      if (markedNoBlocker(mesh, built.group)) continue;
      const box = new THREE.Box3().setFromObject(mesh);
      const size = box.getSize(new THREE.Vector3());
      if (size.y < 0.3 || box.max.y < surface + 0.28 || box.min.y > surface + 2.2) continue;
      if (size.x > 6.5 || size.z > 6.5) continue;
      const c = box.getCenter(new THREE.Vector3());
      const inWalk = rects.some((r) => c.x >= r.minX - 0.15 && c.x <= r.maxX + 0.15 && c.z >= r.minZ - 0.15 && c.z <= r.maxZ + 0.15);
      if (!inWalk) continue;
      const nearAnchor = anchors.some((a) => a.position && Math.hypot(c.x - a.position.x, c.z - a.position.z) < (a.radius || 2) + 0.6);
      if (nearAnchor) continue;
      offenders.push(`${mesh.name || mesh.parent?.name || 'mesh'} @ ${c.x.toFixed(2)},${c.y.toFixed(2)},${c.z.toFixed(2)}`);
    }
    assert.deepEqual(offenders, [], `${id}: new detail would create decor blockers: ${offenders.join('; ')}`);
    built.dispose();
  });

  test(`${id}: reference detail animates cleanly and moves over time`, () => {
    const built = buildRegion(id, { quality: 'low' });
    const warns = [];
    const origWarn = console.warn;
    console.warn = (...a) => { warns.push(a.map(String).join(' ')); };
    try {
      for (const t of [0.5, 3.2, 11.7, 41.3, 127.9]) built.update(t, 0.016, { player: { x: -1.2, z: 3.4 } });
    } finally {
      console.warn = origWarn;
    }
    assert.deepEqual(warns, [], `${id}: animation warnings: ${warns.join(' | ')}`);
    // The new animated set piece with the clearest state must move between times.
    const probeName = id === 'ward' ? 'Ward moored pontoon' : id === 'salt' ? 'Salt lizards' : 'Sound manta ray';
    let node = null;
    built.group.traverse((o) => { if (!node && o.name === probeName) node = o; });
    assert.ok(node, `${id}: missing animated probe group ${probeName}`);
    built.update(1.0, 0.016, null);
    const before = [];
    node.traverse((o) => before.push(`${o.position.x.toFixed(3)},${o.position.y.toFixed(3)},${o.position.z.toFixed(3)},${o.rotation.x.toFixed(3)},${o.rotation.z.toFixed(3)}`));
    built.update(13.0, 0.016, null);
    const after = [];
    node.traverse((o) => after.push(`${o.position.x.toFixed(3)},${o.position.y.toFixed(3)},${o.position.z.toFixed(3)},${o.rotation.x.toFixed(3)},${o.rotation.z.toFixed(3)}`));
    assert.notDeepEqual(before, after, `${id}: ${probeName} did not move between t=1 and t=13`);
    assert.ok(Object.keys(built.actors || {}).length >= 1, `${id}: district actors missing`);
    built.dispose();
  });
}

test('ward, salt and sound keep their pre-existing actors alongside the new detail', () => {
  const war = buildRegion('ward', { quality: 'low' });
  assert.ok(war.actors.keelback && war.actors.diver, 'ward actors keelback/diver missing');
  war.dispose();
  const sou = buildRegion('sound', { quality: 'low' });
  assert.ok(sou.actors.diver && sou.actors.kite, 'sound actors diver/kite missing');
  sou.dispose();
  const sal = buildRegion('salt', { quality: 'low' });
  assert.ok(sal.actors.glasswing, 'salt glasswing actor missing');
  sal.dispose();
});
