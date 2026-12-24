// Cemetery flicker regression: the keeper cemetery's headstones used to be
// stacked from a tilted slab box, a separate cylinder cap and a carved strip,
// each carrying its own yaw. Up close the cap and the strip cut through the
// slab faces in jagged seams that shimmered as the camera moved around the
// yard. The region kit now builds every stone as one frame: rounded stones
// are a single extruded slab, pointed stones square their cap to the stone,
// and the carved strips stand proud of the face or float above toppled slabs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRegion } from '../site/src/render/region-kit.js';

const built = buildRegion('station', { quality: 'low' });
built.group.updateMatrixWorld(true);
let cemetery = null;
built.group.traverse((o) => { if (!cemetery && o.name === 'Keeper cemetery') cemetery = o; });
const stones = () => cemetery.children.filter((c) => c.name === 'Headstone');

test('keeper cemetery builds every headstone as a single-frame clean slab', () => {
  assert.ok(cemetery, 'Keeper cemetery group present');
  const list = stones();
  assert.ok(list.length >= 10, `expected 10 headstones, got ${list.length}`);
  // The old separate round cap was a CylinderGeometry 0.14 deep, 12 segments,
  // parented next to its box; none may come back.
  let oldCaps = 0;
  cemetery.traverse((o) => {
    if (o.isMesh && o.geometry?.type === 'CylinderGeometry'
      && Math.abs((o.geometry.parameters.height ?? 0) - 0.14) < 1e-4
      && o.geometry.parameters.radialSegments === 12) oldCaps += 1;
  });
  assert.equal(oldCaps, 0, 'no separate round caps remain beside the stones');
  const rounded = list.filter((s) => s.children.some((c) => c.isMesh && c.geometry.type === 'ExtrudeGeometry'));
  const pointed = list.filter((s) => s.children.some((c) => c.isMesh && c.geometry.type === 'ConeGeometry'));
  assert.ok(rounded.length >= 6, `rounded stones are extruded slabs (${rounded.length})`);
  assert.ok(pointed.length >= 3, `pointed stones keep their cap (${pointed.length})`);
  assert.equal(rounded.length + pointed.length, list.length, 'every stone is rounded or pointed');
  for (const stone of list) {
    assert.ok(stone.rotation.x !== 0 || stone.rotation.z !== 0 || stone.rotation.y !== 0, 'stones keep a natural lean');
    // One frame: every part of a stone is a direct child, so the slab, the cap
    // and the strip can never be rotated against one another.
    for (const child of stone.children) {
      assert.ok(child.isMesh, 'stone parts are meshes');
      assert.deepEqual([child.rotation.x, child.rotation.y, child.rotation.z].map((v) => Math.abs(v) < 1e-9 ? 0 : v),
        child.geometry.type === 'ConeGeometry' ? [0, Math.PI / 4, 0] : [0, 0, 0],
        `${child.geometry.type} shares the stone frame`);
    }
  }
});

test('carved strips stand proud of the stone face instead of lying flush on it', () => {
  for (const stone of stones()) {
    const strips = stone.children.filter((c) => c.isMesh && c.geometry.type === 'BoxGeometry'
      && Math.abs((c.geometry.parameters.height ?? 0) - 0.035) < 1e-4
      && Math.abs((c.geometry.parameters.depth ?? 0) - 0.02) < 1e-4);
    assert.equal(strips.length, 1, 'each headstone has one carved strip');
    const strip = strips[0];
    const slabFaceZ = 0.07; // slab depth 0.14 centred on the stone frame
    const backOfStrip = strip.position.z - strip.geometry.parameters.depth / 2;
    assert.ok(backOfStrip > slabFaceZ + 0.001, `strip back ${backOfStrip.toFixed(4)} must clear the slab face ${slabFaceZ}`);
  }
});

test('pointed headstones square their cap to the stone rather than a fixed world yaw', () => {
  const pointed = stones().filter((s) => s.children.some((c) => c.isMesh && c.geometry.type === 'ConeGeometry'));
  assert.ok(pointed.length >= 3);
  for (const stone of pointed) {
    const cone = stone.children.find((c) => c.isMesh && c.geometry.type === 'ConeGeometry');
    const box = stone.children.find((c) => c.isMesh && c.geometry.type === 'BoxGeometry' && Math.abs(c.geometry.parameters.depth - 0.14) < 1e-4);
    assert.ok(cone && box, 'pointed stone has body and cap');
    assert.ok(Math.abs(cone.position.x) < 1e-6 && Math.abs(cone.position.z) < 1e-6, 'cap sits on the stone axis');
    assert.ok(cone.position.y > box.geometry.parameters.height / 2, 'cap sits at the top of the body');
  }
});

test('toppled carved strips float above their slab instead of sitting flush', () => {
  const strips = [];
  const slabs = [];
  for (const o of cemetery.children) {
    if (!o.isMesh || o.geometry.type !== 'BoxGeometry') continue;
    const p = o.geometry.parameters;
    if (Math.abs(p.depth - 0.13) < 1e-4) slabs.push(o);
    if (Math.abs(p.height - 0.03) < 1e-4 && Math.abs(p.depth - 0.02) < 1e-4) strips.push(o);
  }
  assert.ok(slabs.length >= 3, `found toppled slabs (${slabs.length})`);
  assert.equal(strips.length, slabs.length, 'each toppled slab has its carved strip');
  for (const strip of strips) {
    const slab = slabs.find((s) => Math.hypot(s.position.x - strip.position.x, s.position.z - strip.position.z) < 0.05);
    assert.ok(slab, 'strip belongs to a nearby slab');
    const dy = strip.position.y - slab.position.y;
    // Flush was ground + 0.145 (dy 0.075); the strip now sits 1.2 cm higher.
    assert.ok(dy > 0.08, `strip is lifted above the slab top (dy ${dy.toFixed(3)})`);
    for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(strip.rotation[k] - slab.rotation[k]) < 1e-6, 'strip shares the slab tilt');
  }
});

test('the film stage cemetery repair has nothing left to rebuild', async () => {
  const { repairKeeperCemetery } = await import('../site/src/film/film-stage.js');
  assert.equal(typeof repairKeeperCemetery, 'function');
  assert.equal(repairKeeperCemetery(built.group), 0, 'the region kit now builds the clean stones the film stage used to patch in');
});

test('stepping stones are spaced clear of each other and of the headstones, with distinct top heights', () => {
  const boxes = [];
  const worldBox = (o) => {
    // Compute world AABB by hand from the mesh's geometry bounding box.
    o.updateWorldMatrix(true, false);
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    const pts = [];
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      const v = { x, y, z };
      const e = o.matrixWorld.elements;
      pts.push({ x: e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12], y: e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13], z: e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14] });
    }
    return {
      minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)),
      minY: Math.min(...pts.map((p) => p.y)), maxY: Math.max(...pts.map((p) => p.y)),
      minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)),
    };
  };
  cemetery.updateMatrixWorld(true);
  cemetery.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.parameters || {};
    const step = o.geometry.type === 'CylinderGeometry' && Math.abs((p.height ?? 0) - 0.09) < 1e-4 && (p.radialSegments ?? 0) === 9;
    if (step) boxes.push({ kind: 'step', box: worldBox(o), name: o.name, o });
    if (o.geometry.type === 'ExtrudeGeometry' || (o.geometry.type === 'BoxGeometry' && Math.abs((p.depth ?? 0) - 0.14) < 1e-4 && (p.height ?? 0) >= 0.55)) {
      boxes.push({ kind: 'headstone', box: worldBox(o), name: o.name, o });
    }
  });
  const steps = boxes.filter((b) => b.kind === 'step');
  const heads = boxes.filter((b) => b.kind === 'headstone');
  assert.ok(steps.length >= 5, `found stepping stones (${steps.length})`);
  assert.ok(heads.length >= 10, `found headstones (${heads.length})`);
  const overlap = (a, b, pad = 0.01) => Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > pad
    && Math.min(a.minZ, b.maxZ) - Math.max(a.minZ, b.minZ) > pad
    && Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > pad;
  for (let i = 0; i < steps.length; i += 1) {
    for (let j = i + 1; j < steps.length; j += 1) {
      assert.ok(!overlap(steps[i].box, steps[j].box), 'stepping stones do not overlap each other (coplanar tops z-fought in the film)');
    }
    for (const h of heads) {
      assert.ok(!overlap(steps[i].box, h.box), 'a stepping stone must not run into a headstone base');
    }
  }
  // Any two stones whose footprints come within 0.25 m must not share a top
  // height either: near neighbours at the same height are what z-fought.
  for (let i = 0; i < steps.length; i += 1) {
    for (let j = i + 1; j < steps.length; j += 1) {
      const A = steps[i].box, B = steps[j].box;
      const gap = Math.max(A.minX - B.maxX, B.minX - A.maxX, A.minZ - B.maxZ, B.minZ - A.maxZ);
      if (gap < 0.25) assert.ok(Math.abs(A.maxY - B.maxY) > 0.002, 'nearby stepping stones must not share a top plane');
    }
  }
});

test('the back iron fence stands behind the toppled slabs instead of passing through them', () => {
  cemetery.updateMatrixWorld(true);
  const slabBoxes = [];
  const postBoxes = [];
  cemetery.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.parameters || {};
    if (o.geometry.type === 'BoxGeometry' && Math.abs((p.depth ?? 0) - 0.13) < 1e-4 && (p.width ?? 0) >= 0.35) {
      o.updateWorldMatrix(true, false);
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      const e = o.matrixWorld.elements;
      const xs = [], ys = [], zs = [];
      for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
        xs.push(e[0] * x + e[4] * y + e[8] * z + e[12]);
        ys.push(e[1] * x + e[5] * y + e[9] * z + e[13]);
        zs.push(e[2] * x + e[6] * y + e[10] * z + e[14]);
      }
      slabBoxes.push({ minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys), minZ: Math.min(...zs), maxZ: Math.max(...zs) });
    }
    if (o.geometry.type === 'CylinderGeometry' && Math.abs((p.radiusBottom ?? 0) - 0.045) < 1e-4) {
      o.updateWorldMatrix(true, false);
      const x = o.matrixWorld.elements[12], z = o.matrixWorld.elements[14];
      postBoxes.push({ minX: x - 0.1, maxX: x + 0.1, minZ: z - 0.1, maxZ: z + 0.1 });
    }
  });
  assert.ok(slabBoxes.length >= 3, `found toppled slabs (${slabBoxes.length})`);
  assert.ok(postBoxes.length >= 6, `found fence posts (${postBoxes.length})`);
  for (const s of slabBoxes) {
    for (const p of postBoxes) {
      const hit = Math.min(s.maxX, p.maxX) - Math.max(s.minX, p.minX) > 0.01 && Math.min(s.maxZ, p.maxZ) - Math.max(s.minZ, p.minZ) > 0.01;
      assert.ok(!hit, 'a fence post must not rise through a toppled slab');
    }
  }
});
