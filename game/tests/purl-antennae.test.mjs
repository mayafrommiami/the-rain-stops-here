// Purl's antennae: two arched wires with cream teardrop buds.
//
// The flag on Purl's shoulder used to line up with the left antenna: the pole
// shared its x, the cloth hem sat level with the bud tips and, on a walk or a
// wave, the cloth swung over them. In the film's flag shots the pole cut one
// antenna in half so the bud read as a detached petal. The fix mounts the
// flag higher, behind the shoulder and leaning away, and builds each wire as
// three overlapping sections with joint beads and a weld bead under the bud.
// The film stage draws Purl with the same createPurl(), so one set of checks
// covers the live game and the film shots.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPainterlyMaterials, createPurl } from '../site/src/render/asset-kit.js';

function build() {
  const purl = createPurl({ materials: createPainterlyMaterials({ seed: 901, detail: false }) });
  purl.updateMatrixWorld(true);
  return purl;
}

// Lowest point of the flag cloth over the antennae's x-range minus the highest
// antenna bud top. Positive means the cloth hem clears the antennae.
function clothGapOverAntennae(purl) {
  const rig = purl.userData.rig;
  const budL = rig.feelerL.seg3.getObjectByName('feelerBudL');
  const budR = rig.feelerR.seg3.getObjectByName('feelerBudR');
  purl.updateMatrixWorld(true);
  const boxL = new THREE.Box3().setFromObject(budL);
  const boxR = new THREE.Box3().setFromObject(budR);
  const top = Math.max(boxL.max.y, boxR.max.y);
  const minX = Math.min(boxL.min.x, boxR.min.x);
  const maxX = Math.max(boxL.max.x, boxR.max.x);
  const pos = rig.flag.geometry.attributes.position;
  const v = new THREE.Vector3();
  let minClothY = Infinity;
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i).applyMatrix4(rig.flag.matrixWorld);
    if (v.x >= minX - 0.08 && v.x <= maxX + 0.08) minClothY = Math.min(minClothY, v.y);
  }
  return minClothY - top;
}

test('Purl wears two antennae: three sections, joint beads, a weld bead and a teardrop bud', () => {
  const purl = build();
  const rig = purl.userData.rig;
  for (const side of ['L', 'R']) {
    const feeler = rig[`feeler${side}`];
    assert.ok(feeler && feeler.pivot && feeler.seg1 && feeler.seg2 && feeler.seg3, `feeler${side} rig exists`);
    const meshesIn = (o) => o.children.filter((c) => c.isMesh);
    assert.ok(meshesIn(feeler.seg1).length >= 2, `feeler${side} first section carries its wire and elbow bead`);
    assert.ok(meshesIn(feeler.seg2).length >= 2, `feeler${side} second section carries its wire and elbow bead`);
    const bud = feeler.seg3.getObjectByName(`feelerBud${side}`);
    assert.ok(bud && bud.isMesh && bud.geometry, `feelerBud${side} teardrop bud sits on the last section`);
    assert.ok(meshesIn(feeler.seg3).length >= 2, `feeler${side} tip carries the weld bead and the bud`);
    const wire = meshesIn(feeler.seg1)[0].material;
    assert.ok(wire.emissiveIntensity >= 0.3, `feeler${side} wire is lifted so it reads in the grey film grade`);
  }
});

test('at rest the flag cloth and pole hang above and behind the antennae', () => {
  const purl = build();
  const rig = purl.userData.rig;
  const budL = new THREE.Box3().setFromObject(rig.feelerL.seg3.getObjectByName('feelerBudL'));
  const budR = new THREE.Box3().setFromObject(rig.feelerR.seg3.getObjectByName('feelerBudR'));
  const cloth = new THREE.Box3().setFromObject(rig.flag);
  const pole = new THREE.Box3().setFromObject(rig.pole);
  const budMinZ = Math.min(budL.min.z, budR.min.z);
  assert.ok(cloth.min.y > Math.max(budL.max.y, budR.max.y) + 0.12,
    `cloth hem ${cloth.min.y.toFixed(3)} clears antenna tops ${Math.max(budL.max.y, budR.max.y).toFixed(3)}`);
  assert.ok(cloth.max.z < budMinZ - 0.05, 'cloth hangs behind the antennae in depth');
  assert.ok(pole.max.z < budMinZ - 0.05, 'flag pole stands behind the antennae in depth');
  assert.ok(clothGapOverAntennae(purl) > 0.12, 'no cloth vertex sits near the antennae');
});

test('idle, the flag wave and a full run never drop the cloth onto the antennae', () => {
  const purl = build();
  let t = 50;
  purl.userData.animate(t, 0, false);
  assert.ok(clothGapOverAntennae(purl) > 0.12, 'rest gap');
  let idleMin = Infinity;
  for (let i = 0; i < 160; i += 1) { t += 0.05; purl.userData.animate(t, 0, false); idleMin = Math.min(idleMin, clothGapOverAntennae(purl)); }
  assert.ok(idleMin > 0.08, `idle keeps the cloth clear (min gap ${idleMin.toFixed(3)})`);
  purl.userData.wave();
  let waveMin = Infinity;
  for (let i = 0; i < 80; i += 1) { t += 0.016; purl.userData.animate(t, 0, false); waveMin = Math.min(waveMin, clothGapOverAntennae(purl)); }
  assert.ok(waveMin > 0.03, `wave keeps the cloth clear of the antennae (min gap ${waveMin.toFixed(3)})`);
  let runMin = Infinity;
  for (let i = 0; i < 160; i += 1) { t += 0.05; purl.userData.animate(t, 4.5, false); runMin = Math.min(runMin, clothGapOverAntennae(purl)); }
  assert.ok(runMin > 0.03, `run lean keeps the cloth clear of the antennae (min gap ${runMin.toFixed(3)})`);
});
