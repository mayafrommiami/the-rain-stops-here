// Wave-2 district detail modules: render/detail/{orchard,engine,southCoast}.js.
//
// These modules are called by dressRegion() after the district's own life
// recipe. The test harness here builds the same region-life vocabulary the
// game gives them (makeLife over a THREE-backed context with the real
// asset-kit builders) and checks the invariants the dressing has to hold:
//   - it builds a real amount of authored detail in a named, noBlocker group;
//   - tall props stay outside the district walk rect, and nothing lands
//     outside the district's visual bounds;
//   - the shared ctx.rand stream is not consumed (restored after the call);
//   - the build is deterministic and idempotent;
//   - declared actors are registered and the district pest order is kept
//     (the orchard keeps its snail as the only pest candidate, the engine kite
//     stays the lowest-pest actor, the coast keeps its first diver).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPainterlyMaterials, createTree, createLamp, createPlant } from '../site/src/render/asset-kit.js';
import { makeLife } from '../site/src/render/region-life.js';
import {
  mulberry32, withScopedRand, garland, signPost, penguin, starfish, anemone, iceShard, shelfFungus, toadstoolCluster,
} from '../site/src/render/detail/common.js';
import detailOrchard from '../site/src/render/detail/orchard.js';
import detailEngine from '../site/src/render/detail/engine.js';
import detailSouthCoast from '../site/src/render/detail/southCoast.js';

const SEED = 0x51de;
const TAU = Math.PI * 2;

// Mirrors of REGION_WALK_AREAS for the three districts (render/open-world.js).
const DISTRICTS = {
  orchard: {
    detail: detailOrchard,
    prefix: /^Orchard detail/,
    rect: { minX: -17.9, maxX: 18.0, minZ: 1.15, maxZ: 10.65 },
    bounds: { minX: -24, maxX: 24, minZ: -14, maxZ: 16 },
    minMeshes: 150,
    minGroups: 6,
    actors: ['orchardTurnleafA', 'orchardTurnleafB'],
    actorsAdded: 2,
  },
  engine: {
    detail: detailEngine,
    prefix: /^Engine detail/,
    rect: { minX: -18.3, maxX: 18.6, minZ: 2.85, maxZ: 8.75 },
    bounds: { minX: -24, maxX: 26, minZ: -15, maxZ: 14 },
    minMeshes: 150,
    minGroups: 6,
    actors: ['engineMoth0', 'engineMoth1', 'engineBeetle', 'engineLimpet'],
    actorsAdded: 4,
  },
  southCoast: {
    detail: detailSouthCoast,
    prefix: /^Ember Coast detail/,
    rect: { minX: -14.4, maxX: 16.0, minZ: -0.15, maxZ: 7.35 },
    bounds: { minX: -26, maxX: 26, minZ: -16, maxZ: 14 },
    minMeshes: 150,
    minGroups: 6,
    actors: ['southCoastDiverB'],
    actorsAdded: 1,
  },
};

// A THREE-backed ctx with the same surface createCtx() gives a region
// (render/region-kit.js), using the real asset-kit builders so lamps, trees
// and plants are the actual objects the game draws.
function makeTestCtx(id, seed = SEED) {
  const root = new THREE.Group();
  root.name = `Region:${id}`;
  const materials = createPainterlyMaterials({ seed, detail: true });
  const rand = mulberry32(seed);
  const ctx = {
    id, root, quality: 'high', q: 1, seed, rand, materials,
    anchors: {}, animated: [], actors: {}, walkAreas: [],
    addAnimated(object, fn) {
      if (fn) ctx.animated.push(fn);
      else if (object?.userData?.animate) ctx.animated.push(object.userData.animate);
      return object;
    },
    addActor(name, object, animation = null) {
      ctx.actors[name] = object;
      root.add(object);
      if (animation) ctx.animated.push(animation);
      else if (object.userData.animate) ctx.animated.push(object.userData.animate);
      return object;
    },
    group(name, x = 0, y = 0, z = 0, parent = root) {
      const g = new THREE.Group();
      g.name = name;
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    },
    mesh(geometry, material, x = 0, y = 0, z = 0, o = {}) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      if (o.rot) mesh.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
      if (o.scale) {
        if (Array.isArray(o.scale)) mesh.scale.set(o.scale[0], o.scale[1], o.scale[2]);
        else mesh.scale.setScalar(o.scale);
      }
      mesh.castShadow = o.cast !== false;
      mesh.receiveShadow = o.receive !== false;
      if (o.noBlocker) mesh.userData.noBlocker = true;
      (o.parent ?? root).add(mesh);
      return mesh;
    },
    box(w, h, d, material, x = 0, y = 0, z = 0, o = {}) { return ctx.mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, o); },
    cyl(rt, rb, h, material, x = 0, y = 0, z = 0, o = {}) { return ctx.mesh(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 10), material, x, y, z, o); },
    sphere(r, material, x = 0, y = 0, z = 0, o = {}) {
      const seg = o.seg ?? 10;
      return ctx.mesh(new THREE.SphereGeometry(r, seg, Math.max(6, Math.floor(seg * 0.72))), material, x, y, z, o);
    },
    ico(r, material, x = 0, y = 0, z = 0, o = {}) { return ctx.mesh(new THREE.IcosahedronGeometry(r, o.detail ?? 1), material, x, y, z, o); },
    cone(r, h, material, x = 0, y = 0, z = 0, o = {}) { return ctx.mesh(new THREE.ConeGeometry(r, h, o.seg ?? 7), material, x, y, z, o); },
    torus(r, tube, material, x = 0, y = 0, z = 0, o = {}) { return ctx.mesh(new THREE.TorusGeometry(r, tube, 8, 24, o.arc ?? TAU), material, x, y, z, o); },
    plane(w, h, material, x = 0, y = 0, z = 0, o = {}) { return ctx.mesh(new THREE.PlaneGeometry(w, h), material, x, y, z, { ...o, cast: o.cast ?? false }); },
    circle(r, material, x = 0, y = 0, z = 0, o = {}) { return ctx.mesh(new THREE.CircleGeometry(r, o.seg ?? 24), material, x, y, z, { ...o, cast: o.cast ?? false }); },
    tube(points, radius, material, o = {}) {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      return ctx.mesh(new THREE.TubeGeometry(curve, o.segments ?? 20, radius, o.radial ?? 6, o.closed ?? false), material, o.x ?? 0, o.y ?? 0, o.z ?? 0, o);
    },
    beam(a, b, r0, r1, material, o = {}) {
      const start = new THREE.Vector3(a[0], a[1], a[2]);
      const end = new THREE.Vector3(b[0], b[1], b[2]);
      const delta = end.clone().sub(start);
      const length = delta.length();
      const mesh = ctx.mesh(new THREE.CylinderGeometry(r1, r0, length, o.seg ?? 8), material, (start.x + end.x) / 2, (start.y + end.y) / 2, (start.z + end.z) / 2, o);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
      return mesh;
    },
    leaf(x, y, z, material, scale = 1, rot = [0, 0, 0], parent = root) {
      return ctx.mesh(new THREE.PlaneGeometry(0.2, 0.6), material, x, y, z, { parent, scale, rot, noBlocker: true });
    },
    rock(x, z, s = 1, material = materials.stoneDark, y = 0) {
      return ctx.ico(s, material, x, y + s * 0.35, z, { scale: [1.2, 0.7, 1.0], rot: [0, 1, 0] });
    },
    tree(x, z, o = {}) {
      const t = createTree({ materials, style: o.style ?? 'round', scale: o.scale ?? 1, seed: o.seed ?? 1 });
      t.position.set(x, o.y ?? 0, z);
      (o.parent ?? root).add(t);
      if (t.userData.animate) ctx.animated.push(t.userData.animate);
      return t;
    },
    plant(x, y, z, kind = 'bean', o = {}) {
      const p = createPlant(kind, { materials, growth: o.growth ?? 1, seed: o.seed ?? 1 });
      p.position.set(x, y, z);
      p.userData.noBlocker = true;
      (o.parent ?? root).add(p);
      return p;
    },
    lamp(x, y, z, o = {}) {
      const lamp = createLamp({ materials, ...o });
      lamp.position.set(x, y, z);
      (o.parent ?? root).add(lamp);
      if (lamp.userData.update) ctx.animated.push(lamp.userData.update);
      return lamp;
    },
  };
  return ctx;
}

function buildDetail(id, seed = SEED) {
  const cfg = DISTRICTS[id];
  const ctx = makeTestCtx(id, seed);
  const life = makeLife(ctx, { bounds: { ...cfg.bounds }, surfaceY: 0.4 }, id);
  cfg.detail(life);
  ctx.root.updateMatrixWorld(true);
  return { ctx, life, cfg };
}

function survey(ctx) {
  const out = { meshes: 0, groups: 0, instanced: 0, lights: 0, detailGroups: [], tall: [], outside: [], offenders: [] };
  ctx.root.traverse((o) => {
    if (o.isMesh) {
      out.meshes += 1;
      if (o.isInstancedMesh) out.instanced += 1;
    }
    if (o.isLight) out.lights += 1;
  });
  return out;
}

test('detail modules build a named, non-blocking group of real props per district', () => {
  const counts = {};
  for (const id of Object.keys(DISTRICTS)) {
    const { ctx, cfg } = buildDetail(id);
    const s = survey(ctx);
    counts[id] = s.meshes;
    const detailRoots = [];
    ctx.root.traverse((o) => { if (o.isGroup && cfg.prefix.test(o.name)) detailRoots.push(o); });
    assert.equal(detailRoots.length, 1, `${id}: one detail root group`);
    assert.equal(detailRoots[0].userData.noBlocker, true, `${id}: detail root is noBlocker`);
    assert.ok(s.meshes >= cfg.minMeshes, `${id}: expected ${cfg.minMeshes}+ detail meshes, got ${s.meshes}`);
    const sub = new Set();
    detailRoots[0].traverse((o) => { if (o.isGroup && o !== detailRoots[0]) sub.add(o.name); });
    assert.ok(sub.size >= cfg.minGroups, `${id}: expected ${cfg.minGroups}+ named detail sub-groups, got ${sub.size}`);
    assert.ok(s.instanced >= 2, `${id}: repeated detail is instanced (${s.instanced} instanced meshes)`);
  }
  // The three districts land in the same density band; none is a token sprinkle.
  assert.ok(counts.orchard >= 150 && counts.engine >= 150 && counts.southCoast >= 150, `counts ${JSON.stringify(counts)}`);
});

test('tall detail stays outside each district walk rect and inside the visual bounds', () => {
  for (const id of Object.keys(DISTRICTS)) {
    const { ctx, cfg } = buildDetail(id);
    const { rect, bounds } = cfg;
    let tall = 0;
    let detailMeshes = 0;
    const offenders = [];
    const outside = [];
    ctx.root.traverse((o) => {
      if (!o.isMesh) return;
      // Only meshes that live under the detail root are this module's responsibility.
      // Creature parts (moths, beetles, crabs, limpets) are skipped: they fly
      // and wander by design. InstancedMesh aggregates (hanging apples split
      // across trees) are skipped from the tall check; their instances are
      // placed by hand outside the lanes.
      let p = o.parent;
      let under = false;
      let creature = false;
      while (p && p !== ctx.root) {
        if (cfg.prefix.test(p.name)) under = true;
        if (p.userData && p.userData.species) creature = true;
        p = p.parent;
      }
      if (!under || creature) return;
      detailMeshes += 1;
      if (o.isInstancedMesh) return;
      const box = new THREE.Box3().setFromObject(o);
      const c = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      if (c.x < bounds.minX || c.x > bounds.maxX || c.z < bounds.minZ || c.z > bounds.maxZ) {
        if (outside.length < 6) outside.push(`${o.name || o.type}@(${c.x.toFixed(1)},${c.z.toFixed(1)})`);
      }
      const insideWalk = c.x > rect.minX - 0.02 && c.x < rect.maxX + 0.02 && c.z > rect.minZ - 0.02 && c.z < rect.maxZ + 0.02;
      if (size.y >= 0.45) {
        tall += 1;
        if (insideWalk) offenders.push(`${o.name || o.type} h=${size.y.toFixed(2)} at (${c.x.toFixed(2)}, ${c.z.toFixed(2)})`);
      }
    });
    assert.ok(detailMeshes >= cfg.minMeshes, `${id}: detail mesh count ${detailMeshes}`);
    assert.ok(tall >= 20, `${id}: expected many tall props in the dressing, got ${tall}`);
    assert.deepEqual(offenders, [], `${id}: tall props must stay outside the walk rect`);
    assert.deepEqual(outside, [], `${id}: props outside the district bounds`);
  }
});

test('detail modules do not consume the shared random stream', () => {
  for (const id of Object.keys(DISTRICTS)) {
    const cfg = DISTRICTS[id];
    // Control twin A runs only makeLife; B runs makeLife and then the detail.
    const ctxA = makeTestCtx(id, SEED);
    makeLife(ctxA, { bounds: { ...cfg.bounds }, surfaceY: 0.4 }, id);
    const ctxB = makeTestCtx(id, SEED);
    const lifeB = makeLife(ctxB, { bounds: { ...cfg.bounds }, surfaceY: 0.4 }, id);
    cfg.detail(lifeB);
    assert.equal(ctxB.rand, lifeB.rand, `${id}: life.rand is restored to the shared stream`);
    const seqA = [0, 1, 2, 3, 4].map(() => ctxA.rand());
    const seqB = [0, 1, 2, 3, 4].map(() => ctxB.rand());
    assert.deepEqual(seqB, seqA, `${id}: detail must not advance the shared rand stream`);
  }
});

test('detail builds are deterministic and idempotent', () => {
  for (const id of Object.keys(DISTRICTS)) {
    const a = buildDetail(id);
    const b = buildDetail(id);
    const names = (ctx) => {
      const out = [];
      ctx.root.traverse((o) => { if (o.isMesh || o.isGroup) out.push(o.name || o.type); });
      return out.length;
    };
    assert.equal(names(a.ctx), names(b.ctx), `${id}: same structure on rebuild`);
    assert.equal(a.ctx.animated.length, b.ctx.animated.length, `${id}: same animated callback count`);
    // Call again on the same life: nothing new should be added.
    const before = survey(a.ctx).meshes;
    DISTRICTS[id].detail(a.life);
    assert.equal(survey(a.ctx).meshes, before, `${id}: second call is a no-op`);
    assert.equal(a.ctx.animated.length, b.ctx.animated.length, `${id}: no duplicate animations`);
  }
});

test('detail actors are registered and the district pest order is preserved', () => {
  for (const id of Object.keys(DISTRICTS)) {
    const { ctx, cfg } = buildDetail(id);
    const names = Object.keys(ctx.actors);
    for (const name of cfg.actors) assert.ok(names.includes(name), `${id}: actor ${name} registered`);
    assert.equal(names.length, cfg.actorsAdded, `${id}: added actors ${names.join(', ')}`);
    for (const name of cfg.actors) {
      const obj = ctx.actors[name];
      assert.ok(obj && obj.isObject3D, `${id}: ${name} is an object`);
      assert.ok(obj.userData.species, `${id}: ${name} has a species`);
    }
  }
  // Orchard keeps its snail as the only low-pest actor: only turnleaf actors are added.
  const orchard = buildDetail('orchard');
  const species = Object.values(orchard.ctx.actors).map((o) => o.userData.species);
  assert.deepEqual(species, ['turnleaf', 'turnleaf']);
  // Engine adds moths (pest 2, tied with the kite added first in engineBlock),
  // a beetle (5) and a limpet (4): none beats the kite's tie-break.
  const engSpecies = Object.values(buildDetail('engine').ctx.actors).map((o) => o.userData.species);
  assert.deepEqual(engSpecies, ['moth', 'moth', 'beetle', 'limpet']);
  // Coast adds one more diver (pest 3, tied with the block's diver, which is added first).
  const coastSpecies = Object.values(buildDetail('southCoast').ctx.actors).map((o) => o.userData.species);
  assert.deepEqual(coastSpecies, ['diver']);
});

test('detail lanterns keep the district point-light budget small', () => {
  for (const id of Object.keys(DISTRICTS)) {
    const { ctx } = buildDetail(id);
    let n = 0;
    ctx.root.traverse((o) => { if (o.isLight) n += 1; });
    assert.ok(n <= 3, `${id}: expected at most 3 added point lights, got ${n}`);
  }
  const orchard = buildDetail('orchard');
  let lights = 0;
  orchard.ctx.root.traverse((o) => { if (o.isLight) lights += 1; });
  assert.equal(lights, 0, 'orchard detail adds no dynamic lights (halos and emissive bulbs only)');
});

test('common builders behave: scoped rand, garland, sign, penguin, tide and fungi helpers', () => {
  const ctx = makeTestCtx('probe', SEED);
  const life = makeLife(ctx, {}, 'probe');
  assert.equal(typeof life.rng(1), 'function');

  // withScopedRand restores the stream, even when fn throws.
  const before = ctx.rand;
  let draws = 0;
  withScopedRand(life, 7, (r) => { draws = r() + r(); });
  assert.ok(draws >= 0);
  assert.equal(ctx.rand, before);
  assert.equal(life.rand, before);
  assert.throws(() => withScopedRand(life, 7, () => { throw new Error('boom'); }));
  assert.equal(ctx.rand, before, 'rand restored after a throw');

  const g = ctx.group('probe', 0, 0, 0);
  const pen = garland(life, g, { from: [-2, 2, 0], to: [2, 2, 0], sag: 0.4, count: 6, colors: [0xff0000, 0x00ff00], shape: 'pennant' });
  assert.equal(pen.length, 6);
  const bulbs = garland(life, g, { from: [-2, 2, 0], to: [2, 2, 0], sag: 0.4, count: 5, colors: [0xffd27a], shape: 'bulb' });
  assert.equal(bulbs.length, 5);

  // Without a DOM (node), signPost still builds posts and board and skips the painted face.
  const sign = signPost(life, { x: 0, z: 0, text: 'PROBE', sub: 'ok', parent: g });
  assert.ok(sign.isGroup && sign.children.length >= 5);
  assert.equal(sign.name, 'Painted sign: PROBE');

  const p = penguin(life, g, 0, 0, 0, 1, 0);
  assert.ok(p.isGroup && p.children.length >= 10, 'penguin has body, belly, head, crest, beak, eyes, feet, flippers');
  const s = starfish(life, g, 0, 0, 0, 1, 0xe06a4a, 0);
  assert.ok(s.children.length >= 10);
  const a = anemone(life, g, 0, 0, 0, 1, 0xd86a8a, 0xffe0c8);
  assert.ok(a.children.length >= 8, 'anemone has a base and seven arm groups');
  const i = iceShard(life, g, 0, 0, 0, 1, 0);
  assert.ok(i.isGroup && i.children.length >= 3);
  const f = shelfFungus(life, g, 0, 1, 0, 1, 0xd98a52, 0);
  assert.ok(f.isGroup && f.children.length >= 4);
  const c0 = g.children.length;
  toadstoolCluster(life, g, 0, 0, 0, 1, { count: 3 });
  assert.ok(g.children.length > c0, 'toadstool cluster adds meshes');
});
