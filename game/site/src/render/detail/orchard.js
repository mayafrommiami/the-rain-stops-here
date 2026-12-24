// Red Orchard: Wave-2 detail pass.
//
// Adds the harvest-festival layer the station has and the orchard was missing:
// paper bunting between the lantern posts and warm bulb strings between the
// south maples, big apples and hanging brass lanterns in the red crowns,
// a keeper's scarecrow, ladder, wheelbarrow, cider press and harvest camp,
// a far-bank jetty with a punt and candle lanterns on the red mirror pond,
// roots, toadstools and shelf fungi, more reeds, boulders, lilies and
// dragonflies, fallen apples and leaf drifts, a painted RED ORCHARD sign,
// two floating turnleaf actors, moths and beetles.
//
// Called by dressRegion() after the orchard life recipe; see detail/common.js.
// Tall props stand outside the orchard walk rect (x -17.9..18, z 1.15..10.65).
import * as THREE from 'three';
import { createCreature } from '../asset-kit.js';
import {
  detailRoot, withScopedRand, toadstoolCluster, shelfFungus, signPost, garland, paintDisc, TAU,
  reedClump, flutter, bloomBed, leafLitter, pebbleScatter, glowMotes, driftItems, skyBirds, steamPuffs,
} from './common.js';

const GY = -0.06;     // orchard meadow / border ground
const PY = 0.13;      // coral path and ceramic strip top
const POND_Y = 0.08;  // red mirror pond surface

// A single lily pad with optional lotus bloom (same look as the life recipe).
function lily(life, parent, x, z, r, opts = {}) {
  const { rand } = life;
  const y = opts.y ?? POND_Y;
  const padMat = opts.mat ?? life.mat(rand() < 0.5 ? 0x4f8a4a : 0x6fa25a, { flat: false, roughness: 0.8 });
  const pad = life.disc(x, y + rand() * 0.004, z, r, r * (0.78 + rand() * 0.22), padMat, { rot: rand() * 6, seg: 12, receive: false, parent });
  if (opts.lotus) {
    const petalMat = life.mat(opts.lotus === 2 ? 0xffd9e2 : 0xfff1d0, { flat: false, roughness: 0.6, emissive: 0x4a2a20, emissiveIntensity: 0.25 });
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU + rand() * 0.3;
      const lf = life.ctx.leaf(x + Math.cos(a) * 0.06, y + 0.03, z + Math.sin(a) * 0.06, petalMat, 0.26 + rand() * 0.06, [0, 0, 0], parent);
      lf.rotation.set(0.55, Math.PI / 2 - a, 0, 'YXZ');
      lf.castShadow = false;
    }
    life.ctx.sphere(0.045, life.mat(0xffe28a, { emissive: 0xffc85a, emissiveIntensity: 0.6 }), x, y + 0.05, z, { parent, seg: 6, cast: false });
  }
  return pad;
}

export default function dressOrchardDetail(life) {
  if (life.__orchardDetail) return;
  life.__orchardDetail = true;
  const { ctx, m } = life;
  withScopedRand(life, 0x0a2c0d, (rand) => {
    const root = detailRoot(life, 'Orchard detail: harvest, pond and lanterns');
    const FRUIT = [0xd8452f, 0xf0a23a, 0xc23a32, 0xe8c25a];

    // ---- 1. Bunting between the south lantern posts, bulb strings in the maples
    const bunting = ctx.group('Orchard bunting', 0, 0, 0, root);
    const posts = [[-12.6, 11.22], [1.3, 11.3], [9.4, 11.22], [17.2, 11.24]];
    const paper = [0xe2542e, 0xf2b04a, 0xf4e3c2, 0x3f8f79, 0xc23a32];
    for (let i = 0; i < posts.length - 1; i += 1) {
      const [x0, z0] = posts[i], [x1, z1] = posts[i + 1];
      const n = Math.max(6, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.72));
      garland(life, bunting, { from: [x0, GY + 2.02, z0], to: [x1, GY + 2.02, z1], sag: 0.42, count: n, colors: paper, shape: 'pennant', size: 1.05, sway: 0.16, cord: 0x4a3324 });
    }
    const strings = ctx.group('Orchard bulb strings', 0, 0, 0, root);
    const southTrees = [[-16.0, 13.35, 1.0], [-9.6, 13.6, 1.08], [-2.0, 13.75, 1.05], [5.2, 13.65, 1.1], [11.9, 13.5, 1.05], [16.8, 13.3, 1.0]];
    const shoreTrees = [[-9.9, -1.1, 1.0], [-14.8, -3.0, 1.1], [3.6, -8.9, 1.2], [12.4, -8.6, 1.2], [-4.6, -9.8, 1.15], [-11.0, -8.8, 1.1]];
    for (let i = 0; i < southTrees.length - 1; i += 1) {
      const [x0, z0] = southTrees[i], [x1, z1] = southTrees[i + 1];
      garland(life, strings, { from: [x0, GY + 3.55, z0], to: [x1, GY + 3.55, z1], sag: 0.55, count: Math.round(Math.hypot(x1 - x0, z1 - z0) * 0.8), colors: [0xffd27a, 0xffe2a8, 0xffc060], shape: 'bulb', size: 1.05, glow: 1.35, sway: 0.5, cord: 0x3a2a22 });
    }

    // ---- 2. Hanging apples and brass lanterns in the red crowns -------------
    const apples = [];
    const allTrees = [...southTrees, ...shoreTrees, [-19.6, 9.3, 0.9], [20.2, 7.6, 0.9]];
    for (let ti = 0; ti < allTrees.length; ti += 1) {
      const [tx, tz, s] = allTrees[ti];
      const n = 3 + (ti % 2);
      for (let i = 0; i < n; i += 1) {
        const a = ti * 1.3 + i * 2.1 + rand() * 0.5;
        const rr = (0.72 + rand() * 0.55) * s;
        apples.push({
          x: tx + Math.cos(a) * rr, y: 2.3 + rand() * 0.68, z: tz + Math.sin(a) * rr * 0.85,
          s: (0.15 + rand() * 0.06) * s, col: FRUIT[(ti + i) % FRUIT.length],
        });
      }
    }
    const appleGeo = new THREE.SphereGeometry(1, 9, 7);
    const appleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, emissive: 0x2a0a04, emissiveIntensity: 0.26 });
    const appleInst = new THREE.InstancedMesh(appleGeo, appleMat, apples.length);
    const stemGeo = new THREE.CylinderGeometry(0.013, 0.02, 0.16, 5);
    const stemMat = life.mat(0x5a3a22, { flat: false, roughness: 0.9 });
    const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, apples.length);
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    apples.forEach((ap, i) => {
      d.position.set(ap.x, ap.y, ap.z);
      d.rotation.set(0, ap.col * 0.01, 0);
      d.scale.set(ap.s, ap.s * 0.92, ap.s);
      d.updateMatrix();
      appleInst.setMatrixAt(i, d.matrix);
      appleInst.setColorAt(i, col.setHex(ap.col));
      d.position.set(ap.x, ap.y + ap.s * 0.95 + 0.06, ap.z);
      d.rotation.set(0.15, 0, 0.2);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      stemInst.setMatrixAt(i, d.matrix);
    });
    appleInst.instanceMatrix.needsUpdate = true;
    if (appleInst.instanceColor) appleInst.instanceColor.needsUpdate = true;
    stemInst.instanceMatrix.needsUpdate = true;
    appleInst.castShadow = false; stemInst.castShadow = false;
    bunting.add(appleInst, stemInst);

    const hangingLamps = [[-9.6, 13.6], [5.2, 13.65], [11.9, 13.5], [3.6, -8.9], [-9.9, -1.1]];
    for (const [tx, tz] of hangingLamps) {
      const hx = tx + 0.5, hz = tz + 0.22;
      ctx.cyl(0.014, 0.014, 0.62, m.iron, hx, 2.95, hz, { parent: bunting, seg: 5, cast: false });
      ctx.cone(0.16, 0.16, m.brass, hx, 2.52, hz, { parent: bunting, seg: 8, cast: false });
      ctx.box(0.2, 0.24, 0.2, m.lamp, hx, 2.34, hz, { parent: bunting, cast: false });
      for (const sx of [-0.105, 0.105]) for (const sz of [-0.105, 0.105]) ctx.box(0.025, 0.26, 0.025, m.brass, hx + sx, 2.34, hz + sz, { parent: bunting, cast: false });
      ctx.box(0.24, 0.04, 0.24, m.brass, hx, 2.2, hz, { parent: bunting, cast: false });
      life.halo(hx, 2.34, hz + 0.2, 0.55, { color: 0xffc27a, opacity: 0.26, glow: 0.75, parent: bunting });
    }

    // ---- 3. Harvest props on the borders ------------------------------------
    const props = ctx.group('Orchard harvest props', 0, 0, 0, root);
    const wood = m.wood;
    const dark = m.woodDark;

    // 3a. Keeper's scarecrow in the south border.
    {
      const g = ctx.group('Keeper scarecrow', -5.9, GY, 12.28, props);
      g.rotation.y = 0.12;
      const straw = life.mat(0xe8c25a, { flat: false, roughness: 0.9 });
      const coat = life.mat(0x8a4a3a, { flat: false, roughness: 0.9 });
      const patch = life.mat(0x3f6f68, { flat: false, roughness: 0.9 });
      const skin = life.mat(0xd9b38c, { flat: false, roughness: 0.8 });
      ctx.cyl(0.07, 0.09, 2.86, dark, 0, 1.43, 0, { parent: g, seg: 7 });
      ctx.box(1.62, 0.09, 0.09, dark, 0, 2.02, 0, { parent: g });
      // coat, flared hem with patches, sleeve cuffs
      ctx.box(0.96, 0.86, 0.3, coat, 0, 1.62, 0.02, { parent: g });
      ctx.box(0.96, 0.2, 0.3, patch, 0.12, 1.28, 0.02, { parent: g, rot: [0, 0, 0.05], cast: false });
      ctx.box(0.32, 0.26, 0.32, patch, -0.2, 1.86, 0.04, { parent: g, cast: false });
      for (const sx of [-1, 1]) {
        ctx.box(0.42, 0.24, 0.26, coat, sx * 0.66, 2.0, 0.02, { parent: g });
        for (let i = 0; i < 3; i += 1) ctx.cone(0.045, 0.24, straw, sx * (0.9 + i * 0.02), 1.98 - i * 0.04 + (i - 1) * 0.08, 0.02 + (i - 1) * 0.07, { parent: g, rot: [0, 0, sx * -1.35], seg: 5, cast: false });
      }
      for (let i = 0; i < 5; i += 1) ctx.cone(0.05, 0.24, straw, -0.36 + i * 0.18, 1.1, 0.02 + (i % 2 ? 0.06 : -0.04), { parent: g, rot: [Math.PI, 0, (i - 2) * 0.12], seg: 5, cast: false });
      ctx.torus(0.34, 0.035, m.iron, 0, 1.56, 0.02, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 14, cast: false });
      // burlap head, stitched eyes, long nose, hat
      ctx.sphere(0.27, skin, 0, 2.3, 0.02, { parent: g, seg: 12, scale: [1, 0.96, 0.95] });
      for (const sx of [-0.1, 0.1]) {
        ctx.sphere(0.038, m.iron, sx, 2.36, 0.25, { parent: g, seg: 6, cast: false });
        ctx.box(0.11, 0.02, 0.02, m.iron, sx, 2.44, 0.245, { parent: g, cast: false });
      }
      ctx.cone(0.05, 0.22, life.mat(0xe08a3a, { flat: false }), 0, 2.26, 0.29, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 6, cast: false });
      ctx.box(0.22, 0.03, 0.02, m.iron, 0, 2.13, 0.26, { parent: g, cast: false });
      for (const ex of [-0.07, 0, 0.07]) ctx.box(0.03, 0.06, 0.02, m.iron, ex, 2.13, 0.265, { parent: g, rot: [0, 0, ex * 4], cast: false });
      ctx.cyl(0.52, 0.54, 0.06, dark, 0, 2.5, 0.02, { parent: g, seg: 14 });
      ctx.cone(0.32, 0.36, dark, 0, 2.7, 0.02, { parent: g, seg: 10, rot: [0, 0, 0.08] });
      ctx.torus(0.3, 0.035, m.coral, 0, 2.56, 0.02, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 14, cast: false });
      // a crow keeping watch on the hat
      const crow = ctx.group('Scarecrow crow', 0.3, 2.72, 0.06, g);
      crow.rotation.y = 0.7;
      const ink = life.mat(0x1e2430, { flat: false, roughness: 0.8 });
      ctx.sphere(0.1, ink, 0, 0.08, 0, { parent: crow, scale: [1.15, 0.9, 0.85], seg: 8 });
      ctx.sphere(0.06, ink, 0.09, 0.19, 0.02, { parent: crow, seg: 7 });
      ctx.cone(0.028, 0.11, life.mat(0xd9a64a, { flat: false }), 0.17, 0.19, 0.02, { parent: crow, rot: [0, 0, -Math.PI / 2], seg: 5, cast: false });
      ctx.box(0.14, 0.04, 0.06, ink, -0.14, 0.12, 0, { parent: crow, rot: [0, 0, 0.4], cast: false });
      for (const sz of [-0.03, 0.03]) ctx.cyl(0.01, 0.01, 0.07, m.iron, 0, 0.01, sz, { parent: crow, seg: 4, cast: false });
    }

    // 3b. Ladder leaning on the maple at (11.9, 13.5).
    {
      const a = [12.62, GY + 0.02, 12.32], b = [12.05, 3.2, 13.12];
      for (const sx of [-0.24, 0.24]) {
        ctx.beam([a[0] + sx, a[1], a[2]], [b[0] + sx, b[1], b[2]], 0.035, 0.03, wood, { parent: props, seg: 6 });
      }
      for (let i = 0; i < 6; i += 1) {
        const t = 0.14 + i * 0.15;
        const px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t, pz = a[2] + (b[2] - a[2]) * t;
        ctx.beam([px - 0.24, py, pz], [px + 0.24, py, pz], 0.022, 0.022, dark, { parent: props, seg: 5 });
      }
    }

    // 3c. Wheelbarrow of windfalls on the south border at (7.1, 12.45).
    {
      const g = ctx.group('Apple wheelbarrow', 7.1, GY, 12.45, props);
      g.rotation.y = 0.35;
      ctx.box(1.02, 0.36, 0.62, wood, 0, 0.44, 0, { parent: g });
      ctx.box(1.06, 0.06, 0.66, dark, 0, 0.63, 0, { parent: g, cast: false });
      ctx.box(0.06, 0.1, 0.62, dark, -0.52, 0.76, 0, { parent: g, cast: false });
      for (const sz of [-0.3, 0.3]) ctx.box(0.72, 0.05, 0.06, dark, 0.62, 0.52, sz, { parent: g, rot: [0, 0, 0.12], cast: false });
      ctx.torus(0.23, 0.055, m.iron, -0.63, 0.23, 0, { parent: g, seg: 16 });
      for (let i = 0; i < 3; i += 1) ctx.beam([-0.63, 0.23, 0], [-0.63 + Math.cos(i * 2.1) * 0.2, 0.23 + Math.sin(i * 2.1) * 0.2, 0], 0.02, 0.02, m.brass, { parent: g, seg: 5, cast: false });
      ctx.sphere(0.06, m.brass, -0.63, 0.23, 0, { parent: g, seg: 7, cast: false });
      for (const sz of [-0.24, 0.24]) ctx.beam([0.5, 0.5, sz], [1.35, 0.72, sz], 0.035, 0.035, dark, { parent: g, seg: 5 });
      for (const sz of [-0.22, 0.22]) ctx.box(0.07, 0.34, 0.07, dark, 0.3, 0.22, sz, { parent: g });
      const fruitMat = FRUIT.map((c) => life.mat(c, { roughness: 0.55, emissive: 0x2a0a04, emissiveIntensity: 0.25 }));
      for (let i = 0; i < 6; i += 1) {
        ctx.sphere(0.13, fruitMat[i % fruitMat.length], -0.28 + (i % 3) * 0.26, 0.69 + (i > 2 ? 0.1 : 0), -0.12 + (i > 2 ? 0.16 : 0) + (i % 2) * 0.12, { parent: g, seg: 8, cast: false });
      }
    }

    // 3d. Cider press on the east flank at (19.3, 3.6).
    {
      const g = ctx.group('Cider press', 19.3, GY, 3.6, props);
      g.rotation.y = -0.25;
      ctx.box(1.34, 0.16, 1.02, dark, 0, 0.08, 0, { parent: g });
      for (const sx of [-0.44, 0.44]) ctx.box(0.13, 1.3, 0.16, wood, sx, 0.72, -0.3, { parent: g });
      ctx.box(1.1, 0.15, 0.2, wood, 0, 1.34, -0.3, { parent: g });
      for (const sx of [-0.3, 0.3]) ctx.beam([sx * 1.4, 0.1, 0.26], [sx * 0.75, 0.9, -0.22], 0.04, 0.04, dark, { parent: g, seg: 5 });
      ctx.cyl(0.07, 0.08, 0.62, m.iron, 0, 1.0, 0.02, { parent: g, seg: 8, rot: [0.1, 0, 0] });
      ctx.beam([-0.42, 1.3, 0.02], [0.42, 1.3, 0.02], 0.045, 0.045, m.brass, { parent: g, seg: 6 });
      ctx.cyl(0.32, 0.32, 0.09, wood, 0, 0.7, 0.03, { parent: g, seg: 14 });
      ctx.cyl(0.26, 0.3, 0.46, m.iron, 0, 0.38, 0.03, { parent: g, seg: 14 });
      for (const y of [0.24, 0.44, 0.6]) ctx.torus(0.31, 0.03, m.brass, 0, y, 0.03, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 16, cast: false });
      ctx.tube([[0.05, 0.26, 0.33], [0.3, 0.12, 0.5], [0.52, 0.02, 0.72]], 0.035, m.brass, { parent: g, segments: 12, radial: 5, cast: false });
      ctx.cyl(0.17, 0.13, 0.24, life.mat(0x9aa06a, { flat: false, roughness: 0.5 }), 0.66, 0.12, 0.78, { parent: g, seg: 12 });
      ctx.cyl(0.14, 0.14, 0.02, life.mat(0xe8b25a, { flat: false, roughness: 0.35, emissive: 0x6a4a12, emissiveIntensity: 0.3 }), 0.66, 0.245, 0.78, { parent: g, seg: 12, cast: false });
      for (let i = 0; i < 4; i += 1) ctx.sphere(0.12, life.mat(FRUIT[i % 4], { roughness: 0.55 }), -0.6 - (i % 2) * 0.14, 0.1, 0.34 + (i > 1 ? 0.26 : 0) + (i % 2) * 0.08, { parent: g, seg: 8, cast: false });
    }

    // 3e. Sacks by the west flank maple, and the far-bank harvest camp.
    const sack = (parent, x, y, z, s = 1, rot = 0) => {
      const g = ctx.group('Grain sack', x, y, z, parent);
      g.rotation.y = rot;
      const burlap = life.mat(0xc9a875, { flat: false, roughness: 0.95 });
      ctx.sphere(0.34 * s, burlap, 0, 0.3 * s, 0, { parent: g, scale: [1, 0.9, 0.86], seg: 10 });
      ctx.sphere(0.2 * s, burlap, 0, 0.58 * s, 0, { parent: g, scale: [0.85, 0.7, 0.8], seg: 8 });
      ctx.cyl(0.09 * s, 0.13 * s, 0.12 * s, burlap, 0, 0.7 * s, 0, { parent: g, seg: 7 });
      ctx.torus(0.11 * s, 0.025 * s, m.iron, 0, 0.74 * s, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 10, cast: false });
      return g;
    };
    const simpleCrate = (parent, x, y, z, s, rot) => {
      const g = ctx.group('Harvest crate', x, y, z, parent);
      g.rotation.y = rot;
      ctx.box(0.78 * s, 0.44 * s, 0.56 * s, wood, 0, 0.22 * s, 0, { parent: g });
      ctx.box(0.84 * s, 0.06 * s, 0.6 * s, dark, 0, 0.46 * s, 0, { parent: g, cast: false });
      for (const sx of [-0.4, 0.4]) ctx.box(0.06 * s, 0.46 * s, 0.6 * s, dark, sx * s, 0.23 * s, 0, { parent: g, cast: false });
      const fm = FRUIT.map((c) => life.mat(c, { roughness: 0.55 }));
      for (let i = 0; i < 3; i += 1) ctx.sphere(0.095 * s, fm[i % 4], -0.2 * s + i * 0.16 * s, 0.5 * s, (i % 2) * 0.12 * s, { parent: g, seg: 7, cast: false });
      return g;
    };
    sack(props, -18.5, GY, 8.0, 1.0, 0.3);
    sack(props, -18.2, GY, 8.4, 0.86, -0.4);
    simpleCrate(props, -18.9, GY, 7.5, 0.95, 0.5);
    {
      const camp = ctx.group('Far-bank harvest camp', -14.4, GY, -7.9, props);
      simpleCrate(camp, 0, 0, 0, 1, 0.25);
      simpleCrate(camp, 0.86, 0, 0.12, 0.84, -0.4);
      sack(camp, -0.7, 0, 0.55, 0.9, 0.8);
      // small camp lantern on a crooked post
      ctx.cyl(0.045, 0.06, 1.3, dark, 0.5, 0.65, -0.5, { parent: camp, seg: 6, rot: [0.08, 0, -0.06] });
      ctx.box(0.16, 0.2, 0.16, m.lamp, 0.5, 1.42, -0.46, { parent: camp, cast: false });
      ctx.cone(0.14, 0.12, m.brass, 0.5, 1.58, -0.46, { parent: camp, seg: 7, cast: false });
      life.halo(0.5, 1.42, -0.25, 0.5, { color: 0xffc27a, opacity: 0.25, glow: 0.7, parent: camp });
    }
    // 3f. Birdhouse post on the far bank.
    {
      const g = ctx.group('Birdhouse post', 15.6, GY, -7.6, props);
      g.rotation.y = -0.3;
      ctx.cyl(0.06, 0.08, 1.55, dark, 0, 0.775, 0, { parent: g, seg: 7 });
      ctx.box(0.36, 0.38, 0.3, wood, 0, 1.7, 0, { parent: g });
      ctx.box(0.44, 0.05, 0.38, dark, 0, 2.0, 0, { parent: g, rot: [0, 0, 0], cast: false });
      ctx.cone(0.32, 0.2, m.coral, 0, 2.02, 0, { parent: g, seg: 4, rot: [0, Math.PI / 4, 0], cast: false });
      ctx.circle(0.075, life.mat(0x201812, { flat: false, roughness: 0.9 }), 0, 1.72, 0.156, { parent: g, seg: 10, cast: false });
      ctx.cyl(0.02, 0.02, 0.14, dark, 0, 1.62, 0.2, { parent: g, seg: 5, rot: [Math.PI / 2, 0, 0], cast: false });
      const bird = ctx.group('Birdhouse sparrow', 0.2, 2.1, 0.02, g);
      const bm = life.mat(0xb98a52, { flat: false, roughness: 0.8 });
      ctx.sphere(0.075, bm, 0, 0.06, 0, { parent: bird, scale: [1.2, 0.9, 0.85], seg: 7 });
      ctx.sphere(0.05, bm, 0.07, 0.13, 0, { parent: bird, seg: 6 });
      ctx.cone(0.02, 0.07, m.brass, 0.12, 0.13, 0, { parent: bird, rot: [0, 0, -Math.PI / 2], seg: 4, cast: false });
    }
    // 3g. Picnic rug and luncheon basket in the south border grass.
    {
      const g = ctx.group('Orchard picnic rug', -7.4, GY, 12.55, props);
      g.rotation.y = 0.14;
      const cream = life.mat(0xf2e2c2, { flat: false, roughness: 0.95 });
      const stripe = life.mat(0xc9523a, { flat: false, roughness: 0.95 });
      ctx.box(1.5, 0.03, 1.04, cream, 0, 0.02, 0, { parent: g, cast: false });
      for (const sx of [-0.5, 0, 0.5]) ctx.box(0.14, 0.035, 1.04, stripe, sx, 0.024, 0, { parent: g, cast: false });
      ctx.box(1.5, 0.035, 0.1, stripe, 0, 0.024, 0.44, { parent: g, cast: false });
      ctx.box(1.5, 0.035, 0.1, stripe, 0, 0.024, -0.44, { parent: g, cast: false });
      ctx.cyl(0.22, 0.17, 0.26, wood, -0.3, 0.16, 0.12, { parent: g, seg: 10 });
      ctx.torus(0.2, 0.025, m.brass, -0.3, 0.3, 0.12, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
      ctx.torus(0.18, 0.02, dark, -0.3, 0.36, 0.12, { parent: g, rot: [0, 0, 0], arc: Math.PI, seg: 10, cast: false });
      for (const [cx, cz] of [[0.22, 0.2], [0.42, -0.05]]) {
        ctx.cyl(0.07, 0.055, 0.16, m.ceramic, cx, 0.1, cz, { parent: g, seg: 9 });
        ctx.torus(0.06, 0.015, m.coral, cx + 0.075, 0.11, cz, { parent: g, rot: [0, 0, 0], seg: 9, cast: false });
      }
      for (const [ax, az, ac] of [[0.1, 0.42, 0], [-0.05, -0.3, 1], [0.5, 0.34, 2]]) ctx.sphere(0.09, life.mat(FRUIT[ac], { roughness: 0.55 }), ax, 0.11, az, { parent: g, seg: 8, cast: false });
    }
    // 3h. Painted orchard sign near the south border, clear of the lane.
    signPost(life, { x: -8.6, z: 11.55, y: GY + 0.02, rotY: 0.04, text: 'RED ORCHARD', sub: 'windfalls welcome', w: 1.72, h: 0.72, postH: 1.62, parent: props });

    // ---- 4. Pond: far-bank jetty and punt, lilies, reeds, boulders ----------
    const pond = ctx.group('Orchard pond life', 0, 0, 0, root);
    {
      const jetty = ctx.group('Far-bank pond jetty', -2.0, POND_Y, -7.6, pond);
      for (let i = 0; i < 7; i += 1) {
        ctx.box(0.92, 0.06, 0.28, i % 2 ? wood : dark, (i % 2 ? 0.03 : -0.03), 0.3, -0.72 + i * 0.32, { parent: jetty });
      }
      for (const [px, pz] of [[-0.42, -0.86], [0.42, -0.86], [-0.42, 0.1], [0.42, 0.8]]) {
        ctx.cyl(0.075, 0.09, 1.0, dark, px, 0.24, pz, { parent: jetty, seg: 7 });
        ctx.torus(0.1, 0.025, m.brass, px, 0.46, pz, { parent: jetty, rot: [Math.PI / 2, 0, 0], seg: 10, cast: false });
      }
      for (const pz of [-0.86, 0.1, 0.8]) ctx.beam([-0.42, 0.22, pz], [0.42, 0.22, pz], 0.04, 0.04, dark, { parent: jetty, seg: 5 });
      // mooring post with a lantern at the jetty tip
      ctx.cyl(0.05, 0.065, 1.42, dark, 0.42, 0.95, 1.0, { parent: jetty, seg: 7 });
      ctx.box(0.17, 0.22, 0.17, m.lamp, 0.42, 1.74, 1.0, { parent: jetty, cast: false });
      ctx.cone(0.15, 0.13, m.brass, 0.42, 1.92, 1.0, { parent: jetty, seg: 7, cast: false });
      ctx.box(0.21, 0.04, 0.21, m.brass, 0.42, 1.62, 1.0, { parent: jetty, cast: false });
      life.halo(0.42, 1.74, 1.18, 0.6, { color: 0xffc27a, opacity: 0.28, glow: 0.8, parent: jetty });
      // little punt moored beside the jetty
      const punt = ctx.group('Moored punt', 1.25, 0.08, 0.15, jetty);
      punt.rotation.y = 0.28;
      ctx.sphere(1, dark, 0, 0.05, 0, { parent: punt, scale: [0.95, 0.17, 0.34], seg: 14 });
      ctx.sphere(1, wood, 0, 0.11, 0, { parent: punt, scale: [0.8, 0.09, 0.26], seg: 12 });
      ctx.box(0.16, 0.04, 0.54, wood, -0.18, 0.18, 0, { parent: punt });
      ctx.box(0.16, 0.04, 0.54, wood, 0.32, 0.18, 0, { parent: punt });
      ctx.beam([-0.8, 0.3, 0.2], [0.9, 0.16, -0.28], 0.025, 0.025, wood, { parent: punt, seg: 5 });
      ctx.sphere(0.17, wood, 0.92, 0.17, -0.3, { parent: punt, scale: [1.5, 0.25, 0.7], seg: 8, cast: false });
      ctx.tube([[0.06, 0.46, 0.6], [0.3, 0.34, 0.96], [0.4, 0.3, 1.0]], 0.02, m.clothCream, { parent: jetty, segments: 10, radial: 4, cast: false });
    }
    // Lily pads and lotus in the far half of the pond (the recipe covers the near half).
    const farPads = [[-4.2, -3.2, 0.25, 2], [-2.9, -4.6, 0.3, 0], [-0.8, -3.3, 0.26, 1], [-1.9, -5.3, 0.22, 0], [0.9, -4.7, 0.24, 0], [-3.6, -1.9, 0.27, 1], [-5.4, -3.4, 0.22, 0], [-0.3, -5.6, 0.2, 2], [0.4, -2.4, 0.25, 0], [-2.6, -2.5, 0.21, 0], [1.8, -3.7, 0.22, 0], [-6.4, -2.2, 0.2, 0]];
    for (const [x, z, r, lotus] of farPads) lily(life, pond, x, z, r, { lotus });
    // Floating candle lanterns on the red mirror.
    for (const [lx, lz] of [[-5.2, -4.6], [1.9, -5.9], [-3.2, -5.7]]) {
      life.disc(lx, POND_Y + 0.006, lz, 0.26, 0.24, life.mat(0x4f8a4a, { flat: false, roughness: 0.8 }), { seg: 12, receive: false, parent: pond });
      ctx.box(0.14, 0.16, 0.14, m.lamp, lx, POND_Y + 0.14, lz, { parent: pond, cast: false });
      ctx.cone(0.12, 0.1, m.brass, lx, POND_Y + 0.27, lz, { parent: pond, seg: 6, cast: false });
      life.halo(lx, POND_Y + 0.15, lz + 0.16, 0.42, { color: 0xffc27a, opacity: 0.26, glow: 0.7, parent: pond });
    }
    // Reeds on the far and north-east shore.
    for (const [x, z, s] of [[-3.2, -7.6, 1.0], [0.9, -8.6, 0.9], [5.4, -7.8, 1.05], [8.4, -7.9, 0.95], [-7.6, -7.4, 1.0], [13.7, -7.4, 0.9], [4.9, -5.6, 0.85], [-11.8, -6.4, 1.05]]) {
      reedClump(life, x, z, s, { y: GY, count: 5, headColor: 0x8a5a3a, stemColor: 0x7f8a4a, parent: pond });
    }
    // Mossy boulders along the far rim and east bank.
    for (const [x, z, s] of [[-5.8, -7.3, 0.55], [2.0, -7.5, 0.45], [9.0, -7.8, 0.6], [-12.6, -6.8, 0.7], [14.6, -7.0, 0.5], [4.4, -5.0, 0.42]]) {
      const rockMat = life.mat(0x6a625c, { roughness: 0.95, flat: true });
      ctx.ico(s, rockMat, x, POND_Y + s * 0.32, z, { parent: pond, seg: 7, scale: [1.2 + rand() * 0.4, 0.58 + rand() * 0.25, 0.85 + rand() * 0.3], rot: [rand() * 0.3, rand() * TAU, rand() * 0.2], cast: false });
      ctx.sphere(s * 0.6, m.moss, x - s * 0.12, POND_Y + s * 0.62, z + s * 0.08, { parent: pond, seg: 7, scale: [1.2, 0.32, 0.9], cast: false });
      ctx.sphere(s * 0.34, m.leafGold ?? m.moss, x + s * 0.45, POND_Y + s * 0.4, z - s * 0.2, { parent: pond, seg: 6, scale: [1.1, 0.4, 0.8], cast: false });
    }
    // Dragonflies over the pond (flapping butterfly bodies in teal and gold).
    flutter(life, { box: { minX: -7, maxX: 5, minZ: -8, maxZ: 1.5 }, count: 6, colors: [0x7fe0d0, 0xffd27a, 0x9ad8ff, 0xfff0c8], y: 0.72, scale: 1.2, parent: pond, radius: 1.6 });

    // ---- 5. Roots, toadstools and shelf fungi --------------------------------
    const wild = ctx.group('Orchard roots and fungi', 0, 0, 0, root);
    const rootMat = life.mat(0x5a3a26, { flat: true, roughness: 0.95 });
    const rootStrands = [
      [[-9.8, 0.1, -0.8], [-9.1, 0.13, -0.1], [-8.5, 0.1, 0.6], [-8.8, 0.04, 1.15]],
      [[-10.2, 0.1, -0.6], [-10.8, 0.13, 0.2], [-11.4, 0.06, 0.95]],
      [[3.5, 0.12, -8.2], [2.6, 0.16, -7.7], [1.7, 0.1, -7.4], [1.0, 0.05, -7.7]],
      [[12.2, 0.1, -7.9], [11.4, 0.17, -7.2], [10.6, 0.1, -6.8], [10.9, 0.05, -6.25]],
      [[-1.5, 0.02, 13.2], [-0.6, 0.14, 12.8], [0.3, 0.09, 12.5], [0.9, 0.02, 12.85]],
      [[4.7, 0.02, 13.05], [3.9, 0.15, 12.75], [3.1, 0.08, 12.5]],
      [[-19.2, 0.05, 8.85], [-18.5, 0.13, 8.55], [-18.1, 0.05, 8.1]],
      [[16.3, 0.02, 12.8], [15.7, 0.14, 12.6], [15.0, 0.06, 12.3]],
    ];
    for (const pts of rootStrands) {
      ctx.tube(pts, 0.075, rootMat, { parent: wild, segments: 18, radial: 6, cast: false });
      const mid = pts[Math.floor(pts.length / 2)];
      ctx.tube([mid, [mid[0] + 0.28, mid[1] + 0.14, mid[2] + 0.3], [mid[0] + 0.5, mid[1] + 0.03, mid[2] + 0.42]], 0.045, rootMat, { parent: wild, segments: 10, radial: 5, cast: false });
      ctx.sphere(0.16, m.moss, mid[0], mid[1] + 0.06, mid[2], { parent: wild, seg: 7, scale: [1.2, 0.3, 1.0], cast: false });
    }
    // Toadstools: south border, far bank, west/east flanks.
    for (const [x, z, s, off] of [
      [-18.0, 12.7, 1.0, 0], [-11.4, 12.35, 0.95, 1], [-6.5, 13.2, 0.9, 2], [-3.4, 12.7, 0.95, 3], [1.2, 12.4, 0.95, 0],
      [7.6, 13.1, 1.0, 1], [14.2, 12.65, 0.95, 2], [18.6, 12.4, 0.95, 3], [-13.2, -7.6, 0.95, 0], [-6.6, -8.4, 1.0, 1],
      [1.4, -9.3, 0.95, 2], [8.4, -8.9, 1.0, 3], [15.9, -8.5, 0.95, 1], [-18.9, 0.7, 0.9, 2], [-18.4, 10.95, 0.85, 3], [19.0, 1.4, 0.9, 0],
    ]) {
      toadstoolCluster(life, wild, x, GY, z, s, { count: 3, offset: off });
    }
    // Shelf fungus on the old tree and a few shore trunks.
    for (const [x, y, z, s, c, r] of [
      [-18.55, 1.3, 3.72, 1.1, 0xd98a52, 0.1], [-18.3, 2.2, 3.66, 0.9, 0xc9573f, 0.2], [-18.05, 3.0, 3.72, 0.8, 0xe0a04a, 0.0],
      [4.0, 1.3, -8.5, 1.0, 0xd98a52, 0.3], [3.2, 1.85, -8.5, 0.85, 0xc9573f, -0.2],
      [-9.35, 1.2, -0.72, 0.95, 0xe0a04a, 0.25], [-10.4, 1.6, -0.78, 0.8, 0xc9573f, -0.3],
      [12.85, 1.3, -8.25, 0.9, 0xd98a52, 0.3], [-14.35, 1.2, -2.6, 0.85, 0xe0a04a, -0.25],
    ]) shelfFungus(life, wild, x, y, z, s, c, r);

    // ---- 6. Ground cover: flowers, leaf drifts, fallen apples ----------------
    const ground = ctx.group('Orchard ground cover', 0, 0, 0, root);
    const blooms = [0xffd166, 0xff8a6a, 0xffe9c0, 0xf05a4a, 0xf2a03a];
    for (const [x, z, r, n] of [[-14.2, 12.2, 1.2, 14], [-0.6, 12.7, 1.1, 12], [6.9, 12.1, 1.1, 12], [17.4, 12.2, 1.0, 10], [-8.6, -7.4, 1.0, 10], [11.2, -7.4, 1.0, 10], [-16.4, -6.6, 1.0, 10], [-18.8, 1.9, 0.9, 9], [17.9, 1.9, 0.9, 9]]) {
      bloomBed(life, x, z, r, { y: GY + 0.01, count: n, palette: blooms, height: 0.28, size: 0.9, parent: ground });
    }
    for (const [x, z, r, n, y, cols, size] of [
      [-9.4, 12.6, 2.6, 26, GY + 0.01, [0xe8543a, 0xf0854a, 0xf2b04a, 0xd8452f], 0.12],
      [5.4, 12.4, 2.8, 28, GY + 0.01, [0xe8543a, 0xf0854a, 0xf2b04a], 0.12],
      [-2.4, -8.6, 2.6, 22, GY + 0.01, [0xe8543a, 0xf0854a, 0xf2b04a, 0xd8452f], 0.12],
      [8.0, -8.2, 2.4, 20, GY + 0.01, [0xf0854a, 0xf2b04a, 0xc23a32], 0.115],
      [-14.8, 11.6, 2.0, 18, GY + 0.01, [0xe8543a, 0xf2b04a, 0xf4e3c2], 0.11],
      [12.2, 11.7, 2.0, 18, GY + 0.01, [0xf0854a, 0xf2b04a, 0xf4e3c2], 0.11],
    ]) leafLitter(life, x, z, r, { y, count: n, colors: cols, size, parent: ground });
    // Fallen apples along the path lips and the south strip.
    const fallen = [];
    for (let i = 0; i < 26; i += 1) {
      const lane = i % 3;
      const x = -16 + rand() * 32;
      const z = lane === 0 ? 3.08 + rand() * 0.3 : lane === 1 ? 7.25 + rand() * 0.35 : 10.95 + rand() * 1.3;
      if (Math.hypot(x - 6.3, z - 2.55) < 2.2 || Math.hypot(x + 6.1, z - 6.1) < 2.1 || Math.hypot(x + 2.6, z - 6.2) < 2.1 || Math.hypot(x - 4.4, z - 4.7) < 1.9 || Math.hypot(x - 11.9, z - 1.72) < 2.0 || Math.hypot(x - 9.5, z - 4.9) < 1.8) continue;
      fallen.push({ x, y: (lane === 2 ? GY : PY) + 0.085, z, s: 0.075 + rand() * 0.035, col: FRUIT[(i + 1) % FRUIT.length] });
    }
    const fallenInst = new THREE.InstancedMesh(appleGeo, appleMat, fallen.length);
    fallen.forEach((ap, i) => {
      d.position.set(ap.x, ap.y, ap.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(ap.s, ap.s * 0.9, ap.s);
      d.updateMatrix();
      fallenInst.setMatrixAt(i, d.matrix);
      fallenInst.setColorAt(i, col.setHex(ap.col));
    });
    fallenInst.instanceMatrix.needsUpdate = true;
    if (fallenInst.instanceColor) fallenInst.instanceColor.needsUpdate = true;
    fallenInst.castShadow = false;
    ground.add(fallenInst);
    for (const [x, z, r, n] of [[-15.2, 12.9, 1.1, 6], [5.0, 12.1, 1.0, 5], [-3.6, -8.2, 1.0, 5], [13.0, -6.2, 1.0, 5]]) {
      pebbleScatter(life, x, z, r, { y: GY + 0.01, count: n, size: 0.1, color: 0xa89080, parent: ground });
    }
    paintDisc(life, -10.6, GY + 0.014, 12.0, 1.6, 0.7, 0x5a4a2a, 0.3, { parent: ground });
    paintDisc(life, 9.4, GY + 0.014, 12.2, 1.8, 0.7, 0x5a4a2a, 0.28, { parent: ground });

    // ---- 7. Creatures: two drifting turnleaf actors, moths and beetles -------
    const hover = ctx.group('Orchard hoverers', 0, 0, 0, root);
    const leafActors = [
      ['orchardTurnleafA', -13.2, 8.8, 0.86, 0.3], ['orchardTurnleafB', 10.8, 8.6, 0.78, 2.1],
    ];
    for (const [name, hx, hz, sc, ph] of leafActors) {
      const tl = createCreature('turnleaf', { materials: m });
      tl.userData.noBlocker = true;   // actor: must never add a decor collider
      tl.position.set(hx, GY + 0.04, hz);
      tl.scale.setScalar(sc);
      ctx.addActor(name, tl, (t) => {
        tl.userData.animate(t);
        tl.position.x = hx + Math.sin(t * 0.17 + ph) * 1.9;
        tl.position.z = hz + Math.cos(t * 0.13 + ph * 1.7) * 0.85;
        tl.position.y = GY + 0.04 + Math.sin(t * 0.42 + ph) * 0.16;
        tl.rotation.y = Math.sin(t * 0.21 + ph) * 0.55;
      });
    }
    // Moths around the pond and the south lanterns; beetles trundling in the grass.
    const moths = [[-8.6, 1.7, 2.8, 1.0], [2.4, 1.6, 1.9, 0.85], [-12.2, 1.4, 10.6, 0.95]];
    const mothActors = [];
    for (const [hx, hy, hz, sc] of moths) {
      const moth = createCreature('moth', { materials: m });
      moth.scale.setScalar(sc);
      moth.position.set(hx, hy, hz);
      hover.add(moth);
      mothActors.push({ moth, hx, hy, hz, ph: rand() * TAU, r: 0.8 + rand() * 0.6, sp: 0.35 + rand() * 0.25 });
    }
    const beetles = [[-8.9, 0.02, 8.3, 0.8], [9.6, 0.02, 10.1, 0.7]];
    const beetleActors = [];
    for (const [hx, hy, hz, sc] of beetles) {
      const beetle = createCreature('beetle', { materials: m });
      beetle.scale.setScalar(sc);
      beetle.position.set(hx, hy, hz);
      hover.add(beetle);
      beetleActors.push({ beetle, hx, hy, hz, ph: rand() * TAU, rx: 1.1 + rand() * 0.5, rz: 0.55 + rand() * 0.3 });
    }
    life.animate((t) => {
      for (const it of mothActors) {
        it.moth.userData.animate(t);
        it.moth.position.set(it.hx + Math.cos(t * it.sp + it.ph) * it.r, it.hy + Math.sin(t * it.sp * 1.7 + it.ph) * 0.22, it.hz + Math.sin(t * it.sp * 0.8 + it.ph) * it.r * 0.6);
      }
      for (const it of beetleActors) {
        it.beetle.userData.animate(t);
        it.beetle.position.set(it.hx + Math.sin(t * 0.14 + it.ph) * it.rx, it.hy, it.hz + Math.cos(t * 0.11 + it.ph) * it.rz);
      }
    });

    // ---- 8. Air: glows, drifting seeds, birds, pond mist ----------------------
    glowMotes(life, -4.0, -4.2, { count: 10, color: 0xffc88a, rx: 4.5, rz: 2.4, y: POND_Y + 0.25, height: 1.4, size: 0.045, opacity: 0.75, parent: root });
    glowMotes(life, -9.6, 12.2, { count: 8, color: 0xffb07a, rx: 4.0, rz: 0.8, y: GY + 0.4, height: 1.5, size: 0.045, opacity: 0.7, parent: root });
    glowMotes(life, 9.2, 12.1, { count: 8, color: 0xffd166, rx: 3.6, rz: 0.8, y: GY + 0.4, height: 1.5, size: 0.045, opacity: 0.7, parent: root });
    driftItems(life, { box: { minX: -19, maxX: 19, minZ: 10.8, maxZ: 13.6 }, count: 14, colors: [0xf05a4a, 0xffb07a, 0xf2c04a], y: GY + 0.5, height: 2.8, size: 0.085, speed: 0.4, fall: 0.22, parent: root });
    skyBirds(life, { count: 2, z: -14, y: 7.8, color: 0x2a1c16, speed: 0.95, scale: 1.0, parent: root });
    steamPuffs(life, -2.0, POND_Y + 0.1, -4.8, { count: 4, color: 0xffd8c0, opacity: 0.1, height: 1.6, size: 0.42, spread: 1.6, life: 5.0, parent: root });
    flutter(life, { box: { minX: -17, maxX: 17, minZ: 11.1, maxZ: 13.2 }, count: 5, colors: [0xff8a5a, 0xffd166, 0xfff0c8], y: GY + 1.1, scale: 1.0, parent: root });
  });
}
