// Weather Engine district QC, in play and in the film.
//
// The engine deck looked wrong in the browser and in the film room:
//   - three thick translucent water ribbons crossed the lane at chest height,
//     right through the camera's view of the levers and basins;
//   - the giant ascent ring had its centre at y 5.8, so the bottom of the
//     stone torus sank 0.6 m under the deck;
//   - the cloud bank spilled pale puffs over the balustrade and the front
//     corner of the deck;
//   - in the film, the far-gallery residents (Oru, Spindle) were placed at the
//     engine's flat surfaceY 0.44 while the gallery floor is 0.895, so they
//     stood buried to the neck, and the wave shot put Purl behind the summit
//     rail (only her head and flag showed).
// These tests pin the geometry, the floor probe that gives film actors their
// real platform height, and the wave / far-shape framing.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildRegion } from '../site/src/render/region-kit.js';
import { FILM_PLANS, filmFloorYAt } from '../site/src/film/film-stage.js';

const WALK = [{ minX: -18.3, maxX: 18.6, minZ: 2.85, maxZ: 8.75 }];
let cached = null;
function engineSet() {
  if (!cached) {
    cached = buildRegion('engine', { quality: 'high', walkAreas: WALK });
    cached.group.updateMatrixWorld(true);
  }
  return cached;
}
const isOpaque = (obj) => {
  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
  return mats.some((m) => m && !m.transparent);
};

test('the final levers, wheel and basins stand above the lane, never in the deck', () => {
  const g = engineSet().group;
  const laneTop = 0.42;
  for (const name of ['Large distribution wheel', 'Left final lever', 'Right final lever']) {
    const o = g.getObjectByName(name);
    assert.ok(o, `${name} exists`);
    const b = new THREE.Box3().setFromObject(o);
    assert.ok(b.min.y >= laneTop + 0.15, `${name} bottom ${b.min.y.toFixed(2)} stays above the lane`);
    assert.ok(b.max.y > 2.2 && b.max.y < 4, `${name} top ${b.max.y.toFixed(2)} is inside the district frame`);
  }
  const assembly = g.getObjectByName('Inaccessible final levers');
  assert.ok(assembly, 'the lever assembly exists');
  const ab = new THREE.Box3().setFromObject(assembly);
  assert.ok(ab.min.y >= 0.3 && ab.min.y <= 0.45, `lever base ${ab.min.y.toFixed(2)} sits in the lane, not under the deck`);
  assert.ok(ab.max.y > 2.4 && ab.max.y < 4, `lever tops ${ab.max.y.toFixed(2)} stand in the frame`);
  const basins = [];
  g.traverse((o) => { if (o.name === 'Water budget basin') basins.push(o); });
  assert.equal(basins.length, 3, 'three water-budget basins');
  for (const basin of basins) {
    const b = new THREE.Box3().setFromObject(basin);
    assert.ok(b.min.y >= 0.2 && b.min.y <= 0.4, `basin base ${b.min.y.toFixed(2)} sits on the plate`);
    assert.ok(b.max.y >= 0.75 && b.max.y <= 1.0, `basin rim ${b.max.y.toFixed(2)} stands proud of the lane`);
  }
});

test('the ascent ring rests on its plinth on the plate instead of sinking through the deck', () => {
  const g = engineSet().group;
  const ring = g.getObjectByName('District-sized ascent ring');
  assert.ok(ring, 'the ascent ring exists');
  const rb = new THREE.Box3().setFromObject(ring);
  assert.ok(rb.min.y >= 0.55 && rb.min.y <= 0.75, `ring bottom ${rb.min.y.toFixed(2)} rests on the plinth (0.65), not under the deck`);
  assert.ok(rb.max.y > 12, `the ring is still district sized (top ${rb.max.y.toFixed(2)})`);
  const deck = g.getObjectByName('Hydraulic weather deck');
  const plinths = deck.children.filter((c) => c.isMesh).map((c) => new THREE.Box3().setFromObject(c)).filter((b) => Math.abs(b.max.y - 0.65) < 0.03 && b.min.x < 8 && b.max.x > 8 && b.min.z < -4.5 && b.max.z > -4.5);
  assert.equal(plinths.length, 1, 'a plinth stands under the ring at (8, -4.5)');
});

test('the water-budget channels are thin inlaid threads on the plate, not ribbons across the lane', () => {
  const g = engineSet().group;
  const ch = g.getObjectByName('Water budget channels');
  assert.ok(ch, 'the channels group exists');
  const cb = new THREE.Box3().setFromObject(ch);
  assert.ok(cb.max.y <= 1.0, `channels top ${cb.max.y.toFixed(2)} stays below the basin rims`);
  assert.ok(cb.min.y >= 0.24, `channels sink no lower than the plate edge (min y ${cb.min.y.toFixed(2)})`);
  assert.ok(cb.max.z <= 4.0, `channels stop at the basin rims (z ${cb.max.z.toFixed(2)}), never crossing the lane centre at z 5.2`);
  assert.ok(cb.min.x < -20 && cb.max.x > 3, 'the channel arrives from the west edge and reaches the third basin');
  assert.ok(ch.children.length >= 6, 'trunk, three branches and fittings');
  // No long translucent water-coloured mesh survives outside the inlaid set.
  const water = new Set(['58c9c8', 'f0c35a', '8fd79f']);
  const stray = [];
  const walk = (o, inside) => {
    o.children.forEach((c) => {
      const within = inside || c === ch;
      if (c.isMesh && !within && c.material && c.material.transparent && water.has(c.material.color?.getHexString?.())) {
        const b = new THREE.Box3().setFromObject(c);
        const len = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
        if (len > 4) stray.push(`${c.material.color.getHexString()} length ${len.toFixed(1)}`);
      }
      walk(c, within);
    });
  };
  walk(g, false);
  assert.deepEqual(stray, [], 'no long floating water ribbon remains in the engine set');
});

test('the cloud bank stays beyond the deck sightline instead of washing over the rail', () => {
  const g = engineSet().group;
  const bank = g.getObjectByName('Cloud bank');
  assert.ok(bank, 'the cloud bank exists');
  let south = 0;
  for (const p of bank.children) {
    if (!p.isMesh) continue;
    if (p.position.z <= 11.5) continue;
    south += 1;
    const top = p.position.y + p.scale.y;
    // Screen height of the deck's front edge (z 11.5, y 0.25) rises 0.82 m for
    // every metre of z toward the camera; a puff must stay well below it.
    const sightline = 0.25 + 0.82 * (p.position.z - 11.5);
    assert.ok(top <= sightline - 1.0, `puff at z ${p.position.z.toFixed(1)} top ${top.toFixed(2)} stays below the deck front edge (${sightline.toFixed(2)})`);
    assert.ok(p.position.z - p.scale.z >= 13.0, `puff at z ${p.position.z.toFixed(1)} sits clear of the balustrade`);
  }
  assert.ok(south >= 20, 'the cloud sea is still there');
});

test('film actors stand on the real platform floor, not the flat surface height', () => {
  const set = engineSet();
  const near = (a, b, tol = 0.03) => Math.abs(a - b) <= tol;
  const fallback = set.surfaceY;
  assert.equal(fallback, 0.44, 'engine nominal surface height');
  assert.ok(near(filmFloorYAt(set, 16.3, 5.2, fallback), 0.895), 'far gallery floor probes to the gallery deck');
  assert.ok(near(filmFloorYAt(set, 5.0, 7.4, fallback), 0.82), 'summit platform probes to the summit slab');
  assert.ok(near(filmFloorYAt(set, 5.9, 5.8, fallback), 0.42), 'lane probes to the lane surface');
  assert.ok(near(filmFloorYAt(set, 1.0, 7.65, fallback), 0.36), 'violet plate probes to the plate');
  for (const [x, z] of [[15.45, 6.05], [18.05, 5.75], [15.3, 6.15], [14.4, 5.25]]) {
    assert.ok(filmFloorYAt(set, x, z, fallback) > fallback + 0.4, `resident spot (${x}, ${z}) probes to the gallery deck`);
  }
  // A transparent overlay (glow pool, puddle) never counts as a floor.
  assert.ok(near(filmFloorYAt(set, 6.4, 4.2, fallback), 0.42), 'transparent glow overlay is ignored');
});

test('the engine film shots frame their actors in the clear on the real floor', () => {
  const set = engineSet();
  const g = set.group;
  const ray = new THREE.Raycaster();
  const blocker = (from, to) => {
    const dir = to.clone().sub(from);
    const dist = dir.length();
    dir.normalize();
    ray.set(from, dir);
    ray.near = 0.3;
    ray.far = dist - 0.05;
    const hit = ray.intersectObject(g, true).find((h) => h.object.isMesh && h.object.material && isOpaque(h.object));
    return hit ? `${hit.object.parent?.name || hit.object.name || 'mesh'} at y ${hit.point.y.toFixed(2)}` : null;
  };
  const anchor = (name) => set.anchors[name].position;
  const spotOf = (spec) => {
    if (spec.at) return [spec.at[0], spec.at[1]];
    const base = anchor(spec.anchor);
    const off = spec.offset || [0, 0];
    return [base.x + off[0], base.z + off[1]];
  };
  const checkPlan = (label, plan, feetFor = []) => {
    const actors = [['purl', plan.purl], ...(plan.residents || []).map((r) => [r.id, r])].filter(([, spec]) => Boolean(spec));
    assert.ok(actors.length > 0, `${label} has actors`);
    const drift = plan.drift || [0, 0, 0];
    for (const u of [0, 0.5, 1]) {
      const cam = plan.anchor
        ? anchor(plan.anchor).clone().add(new THREE.Vector3(...plan.cam)).add(new THREE.Vector3(drift[0] * u, drift[1] * u, drift[2] * u))
        : new THREE.Vector3(plan.cam[0] + drift[0] * u, plan.cam[1] + drift[1] * u, plan.cam[2] + drift[2] * u);
      for (const [id, spec] of actors) {
        const [x, z] = spotOf(spec);
        const floor = filmFloorYAt(set, x, z, set.surfaceY);
        const heights = feetFor.includes(id) ? [0.15, 0.35, 0.55, 0.8] : [0.35, 0.55, 0.8];
        for (const h of heights) {
          const hit = blocker(cam, new THREE.Vector3(x, floor + h, z));
          assert.equal(hit, null, `${label}: ${id} at u=${u} height ${h} is hidden behind ${hit}`);
        }
      }
    }
  };
  const wave = FILM_PLANS.wave;
  assert.ok(wave && wave.fov >= 40 && wave.lookAt[0] > 7, 'wave keeps its wide lens and cross-district look');
  assert.deepEqual(wave.purl.at, [5.9, 3.9], 'Purl stands north of the summit rail in the wave shot');
  const waveOru = wave.residents.find((r) => r.id === 'oru');
  const waveSpindle = wave.residents.find((r) => r.id === 'spindle');
  assert.ok(waveOru && waveSpindle, 'Oru and Spindle stand at the far gallery in the wave shot');
  assert.ok(waveOru.at[0] < 16.1, 'Oru stands in front of the side screen, clear of the chair');
  checkPlan('wave', wave, ['purl']);
  checkPlan('far-shape', FILM_PLANS['far-shape']);
  checkPlan('levers', FILM_PLANS.levers);
  checkPlan('water-model', FILM_PLANS['water-model']);
});

test('live walkers stand on the engine raised platforms instead of sinking into them', async () => {
  const { OpenWorld } = await import('../site/src/render/open-world.js');
  const world = Object.create(OpenWorld.prototype);
  world.localLinks = [];
  world.surfaceHeights = { engine: 0.44 };
  world.lastState = null;
  const at = (lx, lz) => world.groundHeightAt(276 + lx, -12 + lz);
  const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;
  assert.ok(near(at(16.3, 5.2), 0.895), 'far gallery slab');
  assert.ok(near(at(9.5, 5.2), 0.79), 'far gallery base at its west lip');
  assert.ok(near(at(5.0, 7.4), 0.82), 'summit platform');
  assert.ok(near(at(-17.0, 5.2), 0.63), 'calibration approach');
  assert.ok(near(at(5.9, 5.8), 0.44), 'the lane keeps the district surface height');
});
