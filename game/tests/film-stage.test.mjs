// Film stage: the valley's grey last light, clean cemetery stones, and a
// camera plan for every film act.
//
// The film used to render its sets brighter and far more saturated than the
// live world (plain warm lamps, half the fog, no grade). Its keeper-cemetery
// headstones were a tilted box plus a mis-yawed cylinder cap, with the carved
// line flush on the face, so the foreground of the pipe and kettle shots
// shimmered as the camera drifted. And several shot plans put a lamp post, the
// kettle-house roof or the Refuge tent in front of the lens and left actors
// off-frame. These tests pin the pure parts of that fix.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildRegion } from '../site/src/render/region-kit.js';
import { FILM_SLOTS } from '../site/src/content/world.js';
import {
  FILM_GRADE, FILM_PLANS, filmEnvironment, filmGradeFor, repairKeeperCemetery,
} from '../site/src/film/film-stage.js';

const STATION_ENV = Object.freeze({ exposure: 1.12, fogDensity: 0.0055 });

test('the film grade darkens exposure, thickens the mist and pulls colour to grey', () => {
  const day = filmEnvironment(STATION_ENV, {});
  const dusk = filmEnvironment(STATION_ENV, { light: 'dusk' });

  // Lower than the region's own exposure, never above it.
  assert.ok(day.exposure < STATION_ENV.exposure, `day exposure ${day.exposure}`);
  assert.ok(day.exposure > 0.9, `day exposure ${day.exposure} stays usable`);
  assert.ok(dusk.exposure < day.exposure, 'dusk shots are darker than day shots');

  // More mist than the old half-density formula.
  assert.ok(day.fogDensity > STATION_ENV.fogDensity * 0.75, `day fog ${day.fogDensity}`);
  assert.ok(dusk.fogDensity >= day.fogDensity, 'dusk keeps at least the day mist');

  // Damped lights: below the old 1.5 / 2.8 / 1.05 values.
  assert.ok(day.hemi < 1.5 && day.key < 2.8 && day.rim < 1.05, JSON.stringify(day));
  assert.ok(dusk.key < day.key, 'dusk key light is dimmer');

  // The pass itself: desaturated toward a cool grey and vignetted.
  const grade = filmGradeFor({});
  assert.ok(grade.saturation < 0.95 && grade.saturation > 0.5, `day saturation ${grade.saturation}`);
  assert.ok(grade.tintMix > 0 && grade.tintMix < 0.5, `tint mix ${grade.tintMix}`);
  assert.ok(grade.vignette >= 0.25, `vignette ${grade.vignette}`);
  assert.ok(grade.tint[2] >= grade.tint[0], 'the wash leans cool');
  assert.ok(grade.lift > 0, 'blacks lift a touch like mist');

  const duskGrade = filmGradeFor({ light: 'dusk' });
  assert.ok(duskGrade.saturation < grade.saturation, 'dusk is even greyer');
  assert.ok(duskGrade.tint[0] >= duskGrade.tint[2], 'dusk wash leans warm');
  assert.ok(duskGrade.vignette >= grade.vignette, 'dusk vignette is at least as deep');

  // Insert and invariant shots still get the pass, gently.
  for (const kind of ['insert', 'invariant']) {
    const g = filmGradeFor({ kind });
    assert.ok(g.saturation < 1 && g.vignette > 0 && g.vignette <= FILM_GRADE.vignette, `${kind} grade`);
  }
});

test('every film act has an authored camera plan, and the re-framed shots clear their old obstructions', () => {
  for (const slot of FILM_SLOTS) {
    const plan = FILM_PLANS[slot.act];
    assert.ok(plan, `${slot.id} ${slot.act} has a plan`);
    if (plan.kind) continue;
    const nums = [...(plan.cam || []), ...(plan.look || []), ...(plan.lookAt || [])];
    assert.ok(nums.length >= 3 && nums.every((n) => Number.isFinite(n)), `${slot.act}: finite camera numbers`);
    assert.ok(plan.fov >= 30 && plan.fov <= 46, `${slot.act}: lens ${plan.fov}`);
    for (const who of [plan.purl, ...(plan.residents || [])].filter(Boolean)) {
      const at = who.at || who.offset;
      assert.ok(Array.isArray(at) && at.every((n) => Number.isFinite(n)), `${slot.act}: actor has a spot`);
    }
  }
  // The bench shot looks from the west side now; the lamp post at (-3.58, 4.98)
  // no longer stands between the lens and Purl.
  assert.ok(FILM_PLANS['bench-hand'].cam[0] < 0, 'bench-hand camera moved west of the lamp post');
  // The two wide platform shots come from the south-east, not from behind the
  // kettle-house roof at x -8.4 / -6.8.
  assert.ok(FILM_PLANS['home-accrues'].cam[0] > 0, 'home-accrues camera east of the kettle house');
  assert.ok(FILM_PLANS['wide-route'].cam[0] > 0, 'wide-route camera east of the kettle house');
  assert.ok(FILM_PLANS['home-accrues'].purl.at[0] > 0 && FILM_PLANS['wide-route'].purl.at[0] > 0, 'Purl stands in the open east of the station sign');
  // With the south-east camera, Fen and Rill stand on the terrace beside Purl
  // (their old spots deep in the starter beds fell off the right edge).
  for (const r of FILM_PLANS['home-accrues'].residents) {
    assert.ok(r.at[0] < 6, `${r.id} stands near the platform, not off in the beds`);
  }
  // Canopy shots sit north of the Refuge tent (tent spans z 7.8..11.3).
  assert.ok(FILM_PLANS.girder.cam[2] < 7.8 && FILM_PLANS['migration-work'].cam[2] < 7.8, 'canopy cameras north of the Refuge tent');
  // Two-contact is no longer a steep top-down frame, and Ilex stands beside
  // Purl instead of behind the kettle-house side.
  assert.ok(FILM_PLANS['two-contact'].cam[1] < 6, 'two-contact camera lowered');
  const two = FILM_PLANS['two-contact'];
  const ilex = two.residents.find((r) => r.id === 'ilex');
  assert.ok(ilex && ilex.offset[0] > two.purl.offset[0], 'Ilex stands to the right of Purl in the two-contact frame');
  // The wave shot widened so Oru and Spindle at the far gallery are in frame.
  assert.ok(FILM_PLANS.wave.fov >= 40, 'wave lens widened');
  assert.ok(FILM_PLANS.wave.lookAt[0] > 7, 'wave looks between the basin and the gallery');
  // Last light brings Fen onto the platform, inside the lens.
  const lastLightFen = FILM_PLANS['last-light'].residents.find((r) => r.id === 'fen');
  assert.ok(lastLightFen && lastLightFen.at[0] < 5 && lastLightFen.at[0] > -1, 'Fen stands on the platform tiles');
});

test('the station cemetery builds clean round-topped slabs with no flush carved strips', () => {
  const set = buildRegion('station', { quality: 'low' });
  let group = null;
  set.group.traverse((o) => { if (!group && o.name === 'Keeper cemetery') group = o; });
  assert.ok(group, 'the station builds the keeper cemetery');
  const P = (o) => o.geometry?.parameters || {};
  const isOldCap = (o) => o.isMesh && o.geometry?.type === 'CylinderGeometry'
    && Math.abs((P(o).height ?? 0) - 0.14) < 1e-4 && P(o).radialSegments === 12;
  // No stray mis-yawed cylinder caps: rounded stones are one extruded shape.
  assert.equal(group.children.filter(isOldCap).length, 0, 'no loose cylinder caps in the cemetery');
  const slabs = [];
  group.traverse((o) => { if (o.isMesh && o.geometry?.type === 'ExtrudeGeometry') slabs.push(o); });
  assert.ok(slabs.length >= 7, `expected extruded headstones, found ${slabs.length}`);
  for (const slab of slabs) {
    slab.geometry.computeBoundingBox();
    const bb = slab.geometry.boundingBox;
    assert.ok(bb.max.y - bb.min.y > 0.5 && bb.max.x - bb.min.x > 0.35, 'slab keeps full headstone size');
  }
  // Every carved strip sits in its stone's own frame, 1.15 cm proud of the face.
  const carved = [];
  group.traverse((o) => {
    if (!o.isMesh || o.geometry?.type !== 'BoxGeometry') return;
    if (Math.abs((P(o).height ?? 0) - 0.035) < 1e-4 && Math.abs((P(o).depth ?? 0) - 0.02) < 1e-4) carved.push(o);
  });
  assert.ok(carved.length >= 7, `expected carved strips on the standing stones, found ${carved.length}`);
  for (const line of carved) {
    assert.ok(line.position.z - 0.01 > 0.07 + 0.0005, 'carved strip floats proud of its stone face');
  }
  // Toppled carved strips are lifted off their flat slabs (0.157 vs 0.145).
  const toppled = [];
  group.traverse((o) => {
    if (o.isMesh && o.geometry?.type === 'BoxGeometry'
      && Math.abs((P(o).height ?? 0) - 0.03) < 1e-4 && Math.abs((P(o).depth ?? 0) - 0.02) < 1e-4) toppled.push(o);
  });
  assert.ok(toppled.length >= 3, 'toppled carved strips exist');
  for (const line of toppled) assert.ok(line.position.y > 0.100, `toppled strip lifted off its slab (${line.position.y})`);
  // The film-side repair helper is a no-op on this clean build.
  assert.equal(repairKeeperCemetery(set.group), 0, 'film repair leaves clean stones alone');
});

test('the film cemetery repair still cleans an old-style box-and-cap stone', () => {
  // A miniature of the old kit's stone: tilted box, mis-yawed cylinder cap,
  // carved strip at a slightly different yaw, and a flat slab with a flush strip.
  const root = new THREE.Group();
  const g = new THREE.Group();
  g.name = 'Keeper cemetery';
  root.add(g);
  const mat = new THREE.MeshStandardMaterial();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.9, 0.14), mat);
  box.position.set(0, 0.4, 0); box.rotation.set(0.03, 0.2, 0.1);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 12), mat);
  cap.position.set(-0.045, 0.85, 0.01); cap.rotation.set(Math.PI / 2 + 0.03, 0, 0.1);
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.02), mat);
  line.position.set(0, 0.5, 0.075); line.rotation.set(0.03, -0.04, 0.1);
  const toppled = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.78, 0.13), mat);
  toppled.position.set(2, 0.02, 0); toppled.rotation.set(Math.PI / 2 - 0.08, 0.5, 0.05);
  const flatLine = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.03, 0.02), mat);
  flatLine.position.set(2, 0.095, 0); flatLine.rotation.copy(toppled.rotation);
  g.add(box, cap, line, toppled, flatLine);

  assert.equal(repairKeeperCemetery(root), 1, 'one old-style stone rebuilt');
  assert.ok(!g.children.includes(box) && !g.children.includes(cap), 'old box and cap removed');
  assert.ok(!g.children.includes(line), 'old mis-yawed strip removed');
  const slab = g.children.find((o) => o.name === 'Headstone slab');
  assert.ok(slab && slab.geometry.type === 'ExtrudeGeometry', 'single extruded slab replaces them');
  assert.equal(slab.children.length, 1, 'carved strip rides in the slab frame');
  assert.ok(slab.children[0].position.z - 0.01 > 0.07 + 0.0005, 'carved strip proud of the face');
  assert.equal(flatLine.position.y, 0.095 + 0.012, 'toppled strip lifted 1.2 cm off its slab');
  // Idempotent.
  assert.equal(repairKeeperCemetery(root), 0, 'second repair is a no-op');
});
