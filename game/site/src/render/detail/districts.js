// Signature district detail: plate-inspired set pieces that lift the
// districts beyond the Last Platform toward the station's density. This
// module holds the pieces that are not already covered by the per-district
// life recipes and the detail/{orchard,engine,southCoast}.js layers:
//
//   ward       the drowned guardian carp, a ring-spotted shadow under the flood
//   lungworks  a loaded ore cart on the mine rails and a spill of ore
//   salt       tall salt-crystal spires catching the warm key light
//   orchard    a small apiary of beehives with a bee cloud on the meadow edge
//   engine     tether balloons floating over the cloud sea north of the deck
//   sound      giant kelp fronds, feeder filaments and a silver fish swirl
//   northIce   two ice hares surfacing in the lead with ripple rings
//
// (Canopy has its hanging lianas, parasol grove and glowcap fields in
// life/canopy.js; the Ember Coast rookery and its crested penguins live in
// detail/southCoast.js, so neither is repeated here.)
//
// Everything here is set dressing: props sit outside the walk rects, clear of
// anchors and connector swaths, and every group opts out of auto-colliders.
// Transparent pieces use depthWrite:false so they never punch holes in the
// pass; none of the new materials request renderOrder beyond the surface
// decals already there.
import * as THREE from 'three';
import { signPost, fingerPost } from './common.js';

const TAU = Math.PI * 2;

function clearOfAnchors(life, x, z, pad = 1.4) {
  for (const a of Object.values(life.ctx.anchors || {})) {
    const p = a.position || a;
    if (Math.hypot(x - p.x, z - p.z) < (a.radius || 1.7) + pad) return false;
  }
  return true;
}

function flatRing(ctx, mat, x, y, z, r, tube, o = {}) {
  return ctx.torus(r, tube, mat, x, y, z, { rot: [Math.PI / 2, 0, 0], seg: o.seg ?? 20, cast: false, receive: false, ...(o.parent ? { parent: o.parent } : {}) });
}

// ---------------------------------------------------------------------------
// Drowned Ward: the guardian carp under the flood. A long, flat, translucent
// body with ring-spots, drifting slowly across the open channel north of the
// boardwalk (outside the walk band and the ferry lane at x = 0).
// ---------------------------------------------------------------------------
function addWard(life) {
  const { m, ctx } = life;
  const X = -7.1, Z = 0.35, Y = 0.098;
  if (life.inWalk(X, Z, 0.6) || !clearOfAnchors(life, X, Z, 2.2)) return;
  const g = ctx.group('Drowned guardian carp', X, Y, Z);
  g.userData.noBlocker = true;
  const body = life.mat(0x1f6f78, { opacity: 0.58, flat: false, roughness: 0.55, emissive: 0x0e3a44, emissiveIntensity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const fin = life.mat(0x3b9a95, { opacity: 0.5, flat: false, roughness: 0.6, emissive: 0x104550, emissiveIntensity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  const ring = life.mat(0xe8c46a, { opacity: 0.82, flat: false, roughness: 0.4, emissive: 0x8a5a18, emissiveIntensity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  const eye = life.mat(0xfff0c8, { roughness: 0.4, emissive: 0x7a5a20, emissiveIntensity: 0.8 });
  // Body, head, snout, all flattened so the fish reads as a shadow seen through water.
  ctx.sphere(1, body, 0, 0, 0, { parent: g, scale: [2.7, 0.12, 0.92], seg: 22, cast: false, receive: false });
  ctx.sphere(1, body, 2.15, 0, 0, { parent: g, scale: [1.0, 0.15, 0.76], seg: 18, cast: false, receive: false });
  ctx.sphere(1, body, 3.05, 0, 0, { parent: g, scale: [0.5, 0.1, 0.42], seg: 12, cast: false, receive: false });
  // Paired fins along the flanks.
  for (const s of [-1, 1]) {
    ctx.sphere(1, fin, 0.95, 0.01, s * 0.88, { parent: g, scale: [0.62, 0.05, 0.34], rot: [s * 0.24, 0, 0], seg: 10, cast: false, receive: false });
    ctx.sphere(1, fin, -1.35, 0.01, s * 0.78, { parent: g, scale: [0.42, 0.05, 0.28], rot: [s * 0.28, 0, 0], seg: 10, cast: false, receive: false });
  }
  // Tail: two lobes on a pivot that sways.
  const tail = ctx.group('Carp tail', -2.55, 0, 0, g);
  for (const s of [-1, 1]) {
    ctx.sphere(1, fin, -0.55, 0.01, s * 0.42, { parent: tail, scale: [0.95, 0.05, 0.42], rot: [0, s * 0.52, 0], seg: 12, cast: false, receive: false });
  }
  // Ring spots down the back (the plate's luminous eyes on the great fish).
  for (let i = 0; i < 9; i += 1) {
    const x = -1.95 + i * 0.46;
    const z = ((i % 3) - 1) * 0.34;
    ctx.torus(0.15, 0.034, ring, x, 0.09, z, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 14, cast: false, receive: false });
    ctx.sphere(0.045, m.glowCool, x, 0.09, z, { parent: g, seg: 8, cast: false, receive: false });
  }
  for (const s of [-1, 1]) ctx.sphere(0.07, eye, 2.78, 0.05, s * 0.42, { parent: g, seg: 8, cast: false });
  // Under-water shadow stain beneath the body so it sits in the flood.
  const shade = life.mat(0x061a22, { opacity: 0.34, flat: false, depthWrite: false });
  life.disc(X, Y - 0.035, Z, 3.0, 1.05, shade, { receive: false, renderOrder: 0 });
  g.traverse((o) => { if (o.isMesh) o.renderOrder = 1; });
  life.animate((t) => {
    g.position.x = X + Math.sin(t * 0.2) * 0.7;
    g.position.z = Z + Math.sin(t * 0.15 + 1.1) * 0.3;
    g.rotation.y = Math.sin(t * 0.16) * 0.08;
    tail.rotation.y = Math.sin(t * 1.05) * 0.4;
  });
}

// ---------------------------------------------------------------------------
// Lungworks: a loaded ore cart sitting on the mine rails, and a spill of ore
// beside the tapering seam. Background dressing north of the walk band.
// ---------------------------------------------------------------------------
function addLungworks(life) {
  const { m, ctx } = life;
  // Rails run at z -4.68 and -3.95 (world-local), top y 0.45, from the
  // mine mouth (x < -6.9) east to the buffer stop at x 5.5. The canopy pipe
  // walk is carved along x -6.2..-1.8, so the cart stands east of it at x 1.0,
  // in front of the breathing bellows.
  const CX = 1.0, CZ = -4.32, CY = 0.45;
  if (!clearOfAnchors(life, CX, CZ, 1.0)) return;
  const cart = ctx.group('Ore cart on the mine rails', CX, CY, CZ);
  cart.userData.noBlocker = true;
  ctx.box(1.45, 0.56, 0.92, m.woodDark, 0, 0.5, 0, { parent: cart });
  for (const sx of [-0.7, 0.7]) ctx.box(0.08, 0.6, 0.96, m.brass, sx, 0.52, 0, { parent: cart, cast: false });
  for (const sz of [-0.46, 0.46]) ctx.box(1.5, 0.1, 0.07, m.brass, 0, 0.78, sz, { parent: cart, cast: false });
  ctx.box(1.2, 0.08, 0.72, m.iron, 0, 0.26, 0, { parent: cart, cast: false });
  for (const sx of [-0.46, 0.46]) for (const sz of [-0.52, 0.52]) {
    ctx.torus(0.17, 0.055, m.iron, sx, 0.155, sz, { parent: cart, seg: 14, cast: false });
    ctx.cyl(0.06, 0.06, 0.08, m.brass, sx, 0.155, sz, { parent: cart, rot: [Math.PI / 2, 0, 0], seg: 8, cast: false });
  }
  // Heap of ore in the cart: amber sulfur chunks and a few cool crystals.
  const oreMats = [m.sulfur, m.brass, m.lampCool, m.sulfur, m.coral];
  for (let i = 0; i < 7; i += 1) {
    const a = i * 1.7;
    const x = -0.42 + (i % 4) * 0.28, z = Math.sin(a) * 0.24;
    const s = 0.17 + ((i * 7) % 4) * 0.035;
    ctx.ico(s, oreMats[i % oreMats.length], x, 0.86 + (i % 2) * 0.07, z, { parent: cart, scale: [1.05, 0.85, 1], rot: [0.3 * i, a, 0.2], seg: 6, cast: false });
  }
  // A spilled pile of ore just in front of the seam, west of the cart.
  const spill = ctx.group('Ore spill', -13.3, 0.42, -1.9);
  spill.userData.noBlocker = true;
  for (let i = 0; i < 9; i += 1) {
    const a = i * 2.1;
    const r = 0.14 + (i % 3) * 0.2;
    ctx.ico(0.16 + ((i * 5) % 3) * 0.05, oreMats[(i + 1) % oreMats.length], Math.cos(a) * r, 0.1 + (i % 3) * 0.06, Math.sin(a) * r * 0.7, { parent: spill, scale: [1.1, 0.8, 0.95], rot: [0.4 * i, a, 0.25], seg: 6, cast: false });
  }
  ctx.cyl(0.34, 0.42, 0.1, m.woodDark, 0, 0.04, 0, { parent: spill, seg: 9, cast: false });
  life.glows(-13.3, -1.9, { count: 7, color: 0xffd45a, rx: 1.1, rz: 0.8, y: 0.7, height: 1.0, size: 0.045, opacity: 0.7 });
}

// ---------------------------------------------------------------------------
// Salt Cathedral: three tall salt-crystal spires rising at the basin's edge,
// with a soft warm glow caught in the facets.
// ---------------------------------------------------------------------------
function addSalt(life) {
  const { ctx } = life;
  const G = -0.08;
  const spots = [[-15.9, 1.5, 1.0], [16.6, 0.9, 0.95]];
  const crystal = life.mat(0xf6ead8, { flat: true, roughness: 0.42, emissive: 0x8a6a4a, emissiveIntensity: 0.35, opacity: 0.92 });
  const crystalWarm = life.mat(0xffe2b8, { flat: true, roughness: 0.38, emissive: 0xb07a3a, emissiveIntensity: 0.5, opacity: 0.9 });
  for (const [x, z, s] of spots) {
    if (life.inWalk(x, z, 0.6) || !clearOfAnchors(life, x, z, 0.9)) continue;
    const g = ctx.group('Salt crystal spires', x, G, z);
    g.userData.noBlocker = true;
    // A crust shelf the spires grow from.
    ctx.ico(0.95 * s, life.mat(0xf3e6d4, { roughness: 0.85, flat: true }), 0, 0.06, 0, { parent: g, scale: [1.6, 0.14, 1.15], rot: [0, 0.4, 0], seg: 9, cast: false });
    const spires = [[0.0, 0.0, 2.5, 0.22, 0.05], [0.42, -0.2, 1.7, 0.17, -0.22], [-0.5, 0.22, 1.95, 0.19, 0.2], [0.1, 0.44, 1.05, 0.13, 0.32]];
    for (let i = 0; i < spires.length; i += 1) {
      const [sx, sz, h, r, tilt] = spires[i];
      ctx.cyl(r * 0.55, r, h * s, i % 2 ? crystal : crystalWarm, sx * s, (h * s) / 2 + 0.1, sz * s, { parent: g, seg: 6, rot: [tilt * 0.4, i * 0.6, tilt], cast: false });
      ctx.cone(r * 0.55 * 0.86, h * s * 0.16, crystal, sx * s + Math.sin(tilt) * h * s * 0.42, h * s + 0.12, sz * s, { parent: g, seg: 6, rot: [tilt * 0.4, i * 0.6, tilt], cast: false });
    }
    life.glows(x, z, { count: 6, color: 0xffe6c0, rx: 1.2, rz: 0.9, y: G + 1.4, height: 1.6, size: 0.045, opacity: 0.6 });
  }
}

// ---------------------------------------------------------------------------
// Red Orchard: a small apiary of three beehives on the south meadow border,
// with a slow cloud of bees around them.
// ---------------------------------------------------------------------------
function addOrchard(life) {
  const { m, ctx, rand } = life;
  const Y = -0.06;
  const hives = [[-15.4, 11.35], [-14.55, 11.6], [-13.7, 11.3]];
  const wood = life.mat(0xc98a4a, { flat: false, roughness: 0.7 });
  const roof = life.mat(0x7a4a3a, { flat: true, roughness: 0.75 });
  const band = life.mat(0xf0e2c0, { flat: true, roughness: 0.8 });
  let built = 0;
  for (const [x, z] of hives) {
    if (life.inWalk(x, z, 0.5) || !clearOfAnchors(life, x, z, 1.5)) continue;
    built += 1;
    const g = ctx.group('Orchard beehive', x, Y, z);
    g.userData.noBlocker = true;
    // Stand legs and a slatted hive box with a pitched lid.
    for (const sx of [-0.28, 0.28]) for (const sz of [-0.22, 0.22]) ctx.box(0.08, 0.26, 0.08, m.woodDark, sx, 0.13, sz, { parent: g });
    ctx.box(0.74, 0.52, 0.58, wood, 0, 0.52, 0, { parent: g });
    ctx.box(0.78, 0.06, 0.62, band, 0, 0.4, 0, { parent: g, cast: false });
    ctx.box(0.74, 0.05, 0.62, band, 0, 0.62, 0, { parent: g, cast: false });
    ctx.box(0.86, 0.1, 0.7, roof, 0, 0.83, 0, { parent: g });
    ctx.cone(0.62, 0.24, roof, 0, 0.98, 0, { parent: g, seg: 4, rot: [0, Math.PI / 4, 0], scale: [1.25, 1, 0.98] });
    ctx.cyl(0.07, 0.07, 0.05, m.iron, 0, 0.34, 0.3, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 8, cast: false });
    // A painted warm entrance slot so the hive reads from the path.
    ctx.box(0.28, 0.06, 0.03, m.lamp, 0, 0.32, 0.305, { parent: g, cast: false });
  }
  if (!built) return;
  // A small cloud of bees hovering between the hives and the path.
  const beeMat = new THREE.MeshBasicMaterial({ color: 0xffd45a, transparent: true, opacity: 0.9, depthWrite: false });
  const bees = [];
  for (let i = 0; i < 10; i += 1) {
    const b = ctx.sphere(0.045, beeMat, -14.5, Y + 0.9, 11.2, { seg: 6, cast: false, receive: false });
    bees.push({ b, ph: rand() * TAU, r: 0.5 + rand() * 0.9, sp: 0.8 + rand() * 0.8 });
    b.renderOrder = 2;
  }
  life.animate((t) => {
    for (const { b, ph, r, sp } of bees) {
      b.position.set(-14.5 + Math.cos(t * sp + ph) * r, Y + 1.0 + Math.sin(t * sp * 1.6 + ph) * 0.22, 11.1 + Math.sin(t * sp * 0.8 + ph) * r * 0.6);
    }
  });
}

// ---------------------------------------------------------------------------
// Weather Engine: two brass tether balloons drifting over the cloud sea to the
// north, their ropes tied to the far spires. Pure sky dressing (background).
// ---------------------------------------------------------------------------
function addEngine(life) {
  const { m, ctx } = life;
  const gas = life.mat(0xe9c46a, { flat: false, roughness: 0.5, emissive: 0x8a5a20, emissiveIntensity: 0.35 });
  const stripe = life.mat(0xd06a4a, { flat: false, roughness: 0.6, emissive: 0x5a1f10, emissiveIntensity: 0.3 });
  const rope = life.mat(0x3a3550, { flat: true, roughness: 0.9 });
  const spots = [[-10.2, 8.6, -12.6, 1.35, 0.9], [6.6, 10.0, -14.4, 1.6, 1.0]];
  const drift = [];
  for (const [x, y, z, s, ph] of spots) {
    const g = ctx.group('Tether balloon', x, y, z);
    g.userData.noBlocker = true;
    ctx.sphere(1.0 * s, gas, 0, 0, 0, { parent: g, scale: [1, 1.12, 1], seg: 18, cast: false });
    ctx.torus(1.0 * s * 0.99, 0.07 * s, stripe, 0, 0.18 * s, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 20, cast: false });
    ctx.torus(1.0 * s * 0.99, 0.05 * s, stripe, 0, -0.28 * s, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 20, cast: false });
    ctx.cone(0.28 * s, 0.4 * s, m.brass, 0, -1.28 * s, 0, { parent: g, seg: 8, cast: false });
    ctx.sphere(0.16 * s, m.lamp, 0, -1.5 * s, 0, { parent: g, seg: 8, cast: false });
    // Rope down into the cloud bank, disappearing near the far edge.
    ctx.tube([[0, -1.6 * s, 0], [0.2, -3.2, 0.3], [-0.25, -5.0, 0.6], [0.1, -6.4, 0.9]], 0.028, rope, { parent: g, segments: 16, radial: 4, cast: false });
    life.halo(x, y, z + 0.2, 1.1 * s, { color: 0xffd88a, opacity: 0.16, glow: 0.55 });
    drift.push({ g, x, y, z, ph });
  }
  life.animate((t) => {
    for (const { g, x, y, z, ph } of drift) {
      g.position.set(x + Math.sin(t * 0.13 + ph) * 0.8, y + Math.sin(t * 0.5 + ph) * 0.22, z + Math.sin(t * 0.1 + ph) * 0.35);
      g.rotation.z = Math.sin(t * 0.4 + ph) * 0.06;
    }
  });
}

// ---------------------------------------------------------------------------
// Outer Sound: giant kelp fronds standing out of the water at the edges of
// the view (the plate's pink-orange forest), trailing golden filaments from
// the filter feeder, and a second swirl of silver fish.
// ---------------------------------------------------------------------------
function addSound(life) {
  const { m, ctx, rand } = life;
  const SEA = 0.03;
  const frondMats = [
    life.mat(0xe0663a, { flat: false, roughness: 0.7, emissive: 0x4a1a0c, emissiveIntensity: 0.3, side: THREE.DoubleSide }),
    life.mat(0xf09a4a, { flat: false, roughness: 0.7, emissive: 0x5a2a0c, emissiveIntensity: 0.3, side: THREE.DoubleSide }),
    life.mat(0xd84a62, { flat: false, roughness: 0.7, emissive: 0x4a1420, emissiveIntensity: 0.3, side: THREE.DoubleSide }),
  ];
  const stalk = life.mat(0x2f6a4a, { flat: true, roughness: 0.8 });
  const frondSpots = [[-15.6, 2.4, 1.35], [-16.0, 8.4, 1.1], [-13.4, 9.3, 0.95], [10.4, 8.6, 1.15], [12.8, 7.9, 0.95], [-9.8, 9.2, 0.9], [5.4, 9.1, 0.9]];
  const swaying = [];
  for (const [x, z, s] of frondSpots) {
    if (life.inWalk(x, z, 0.35) || !clearOfAnchors(life, x, z, 1.2)) continue;
    const g = ctx.group('Giant kelp frond', x, SEA, z);
    g.userData.noBlocker = true;
    // A cluster of three long blades rising and curling from the water.
    for (let i = 0; i < 3; i += 1) {
      const a = i * 2.1 + rand();
      const h = (1.5 + rand() * 0.9) * s;
      const lean = 0.3 + rand() * 0.35;
      ctx.tube([[0, 0, 0], [Math.cos(a) * 0.2, h * 0.45, Math.sin(a) * 0.2], [Math.cos(a) * 0.55 * lean, h * 0.85, Math.sin(a) * 0.55 * lean], [Math.cos(a) * 0.9 * lean, h, Math.sin(a) * 0.9 * lean]], 0.035 * s, stalk, { parent: g, segments: 12, radial: 5, cast: false });
      for (let k = 0; k < 3; k += 1) {
        const t = 0.35 + k * 0.25;
        ctx.leaf(Math.cos(a) * 0.55 * lean * t, h * t, Math.sin(a) * 0.55 * lean * t, frondMats[(i + k) % 3], (0.9 + rand() * 0.5) * s, [1.15 + rand() * 0.4, a + k * 0.5, 0.4 * (k - 1)], g);
      }
      // Small orange bladders along the blade.
      for (let k = 0; k < 2; k += 1) ctx.sphere(0.07 * s, m.coral, Math.cos(a) * 0.22 * s, h * (0.4 + k * 0.3), Math.sin(a) * 0.22 * s, { parent: g, seg: 7, cast: false });
    }
    flatRing(ctx, life.mat(0xeaf6fa, { opacity: 0.4, flat: false, polygonOffset: true, depthWrite: false }), 0, SEA + 0.02, 0, 0.5 * s, 0.03, { parent: g, seg: 16 });
    swaying.push({ g, ph: rand() * TAU });
  }
  life.animate((t) => {
    for (const { g, ph } of swaying) g.rotation.z = Math.sin(t * 0.7 + ph) * 0.08;
  });

  // Golden trailing filaments from the filter feeder (feeder sits at 5.1, -4.3).
  const filament = life.mat(0xffcf7a, { opacity: 0.7, flat: false, roughness: 0.5, emissive: 0xc07a2a, emissiveIntensity: 0.7, depthWrite: false });
  const fil = ctx.group('Feeder trailing filaments', 0, 0, 0);
  fil.userData.noBlocker = true;
  const filRoots = [[2.6, 0.55, -3.2], [4.2, 0.5, -2.9], [6.2, 0.55, -3.1], [7.8, 0.5, -3.3], [5.1, 0.48, -2.6]];
  filRoots.forEach(([x, y, z], i) => {
    const d = 2.6 + (i % 3) * 0.7;
    ctx.tube([[x, y, z], [x - 0.5 + i * 0.2, y - 0.12, z + d * 0.32], [x + 0.4 - i * 0.15, 0.14, z + d * 0.66], [x - 0.2 + i * 0.2, 0.1, z + d]], 0.035, filament, { parent: fil, segments: 16, radial: 5, cast: false });
  });
  fil.traverse((o) => { if (o.isMesh) o.renderOrder = 1; });

  // A second swirl of silver fish near the dock, drifting around a lazy loop.
  const fishMat = new THREE.MeshBasicMaterial({ color: 0xf2f4ea, transparent: true, opacity: 0.8, depthWrite: false });
  const fishGeo = new THREE.IcosahedronGeometry(1, 0);
  const N = 18;
  const inst = new THREE.InstancedMesh(fishGeo, fishMat, N);
  inst.frustumCulled = false; inst.castShadow = false; inst.renderOrder = 1;
  ctx.root.add(inst);
  const dummy = new THREE.Object3D();
  life.animate((t) => {
    for (let i = 0; i < N; i += 1) {
      const a = t * 0.32 + (i / N) * TAU + Math.sin(t * 0.2 + i) * 0.15;
      const r = 1.15 + Math.sin(i * 1.7) * 0.35;
      dummy.position.set(-7.6 + Math.cos(a) * r * 1.7, 0.075 + Math.sin(t * 1.2 + i) * 0.012, 0.45 + Math.sin(a) * r * 0.8);
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.scale.set(0.17, 0.035, 0.055);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });
}

// ---------------------------------------------------------------------------
// Lantern Pack (northIce): two ice hares surfacing in the lead beyond the
// walk band, ears up, breath steaming, rings spreading around them. The
// life/northIce.js detail pass adds five more in the same coat, so the lead
// reads as one colony.
// ---------------------------------------------------------------------------
function addNorthIce(life) {
  const { m, ctx } = life;
  const LEAD = 0.02;
  const fur = life.mat(0x3d4a78, { flat: false, roughness: 0.8, emissive: 0x151a34, emissiveIntensity: 0.35 });
  const belly = life.mat(0xd8d4ee, { flat: false, roughness: 0.85 });
  const ruff = life.mat(0xf08a4a, { flat: false, roughness: 0.7, emissive: 0x6a2a10, emissiveIntensity: 0.35 });
  const earIn = life.mat(0xf0c8c8, { flat: false, roughness: 0.8 });
  const ringMat = life.mat(0xcfe2ff, { opacity: 0.42, flat: false, roughness: 0.3, emissive: 0x6a8ad8, emissiveIntensity: 0.3, depthWrite: false });
  const spots = [[-8.2, -2.4, 1.0, 0.35], [9.6, -2.7, 0.86, -0.25]];
  const hares = [];
  for (const [x, z, s, face] of spots) {
    if (life.inWalk(x, z, 0.4)) continue;
    const g = ctx.group('Ice hare surfacing', x, LEAD, z);
    g.userData.noBlocker = true;
    g.rotation.y = face;
    // Shoulders emerging from the water.
    ctx.sphere(1, fur, 0, 0.16 * s, -0.1 * s, { parent: g, scale: [0.72 * s, 0.42 * s, 0.62 * s], seg: 14, cast: false });
    // Chest and ruff.
    ctx.sphere(1, belly, 0, 0.42 * s, 0.16 * s, { parent: g, scale: [0.34 * s, 0.4 * s, 0.3 * s], seg: 12, cast: false });
    ctx.torus(0.34 * s, 0.11 * s, ruff, 0, 0.52 * s, 0.08 * s, { parent: g, rot: [Math.PI / 2 - 0.35, 0, 0], seg: 16, cast: false });
    // Head and muzzle.
    ctx.sphere(1, fur, 0, 0.9 * s, 0.14 * s, { parent: g, scale: [0.34 * s, 0.36 * s, 0.34 * s], seg: 14, cast: false });
    ctx.sphere(1, belly, 0, 0.82 * s, 0.44 * s, { parent: g, scale: [0.19 * s, 0.17 * s, 0.18 * s], seg: 10, cast: false });
    ctx.sphere(0.055 * s, m.iron, 0.13 * s, 0.98 * s, 0.4 * s, { parent: g, seg: 7, cast: false });
    ctx.sphere(0.055 * s, m.iron, -0.13 * s, 0.98 * s, 0.4 * s, { parent: g, seg: 7, cast: false });
    ctx.sphere(0.05 * s, m.iron, 0, 0.86 * s, 0.6 * s, { parent: g, seg: 7, cast: false });
    // Two long ears, pale inside, flicking now and then.
    const ears = [];
    for (const e of [-1, 1]) {
      const ear = ctx.group('Hare ear', e * 0.17 * s, 1.16 * s, 0.1 * s, g);
      ear.rotation.z = e * -0.22;
      ctx.sphere(1, fur, 0, 0.3 * s, 0, { parent: ear, scale: [0.11 * s, 0.42 * s, 0.07 * s], seg: 10, cast: false });
      ctx.sphere(1, earIn, 0, 0.3 * s, 0.045 * s, { parent: ear, scale: [0.075 * s, 0.32 * s, 0.04 * s], seg: 8, cast: false });
      ears.push(ear);
    }
    // Ripple rings on the lead.
    const rings = [];
    for (let k = 0; k < 3; k += 1) {
      const rm = life.mat(0xd8ecff, { opacity: 0.4, flat: false, roughness: 0.3, emissive: 0x6a8ad8, emissiveIntensity: 0.3, depthWrite: false });
      const ring = flatRing(ctx, rm, 0, 0.02, 0, 0.7 * s, 0.028);
      ring.position.set(x, LEAD + 0.03, z);
      ring.renderOrder = 1;
      rings.push({ ring, rm, ph: k * 0.33 });
    }
    life.steam(x + Math.sin(face) * 0.5 * s, LEAD + 0.95 * s, z + Math.cos(face) * 0.5 * s, { count: 4, color: 0xe8f0ff, opacity: 0.22, height: 1.6, size: 0.22, spread: 0.25, life: 3.0 });
    hares.push({ g, ears, rings, ph: x * 0.4, baseY: LEAD, x, z, s });
  }
  life.animate((t) => {
    for (const h of hares) {
      h.g.position.y = h.baseY + Math.sin(t * 0.75 + h.ph) * 0.035;
      h.g.rotation.y = Math.sin(t * 0.3 + h.ph) * 0.1 + (h.x < 0 ? 0.35 : -0.25);
      for (let e = 0; e < h.ears.length; e += 1) {
        const sign = e === 0 ? -1 : 1;
        h.ears[e].rotation.z = sign * -0.22 + Math.sin(t * 1.4 + h.ph + e * 1.7) * 0.09 + (Math.sin(t * 0.37 + h.ph) > 0.93 ? sign * 0.16 : 0);
      }
      for (const r of h.rings) {
        const k = ((t * 0.22 + r.ph) % 1 + 1) % 1;
        r.ring.scale.setScalar(0.55 + k * 0.95);
        r.rm.opacity = 0.42 * (1 - k) * Math.min(1, k * 6);
      }
    }
  });
  void ringMat;
}


// ---------------------------------------------------------------------------
// Lettered hand-painted waymarkers and trail posts. Every district beyond
// the Last Platform carries a named painted board on its border and a
// fingerpost of arrow boards pointing on to the next stops. Red Orchard,
// Weather Engine and Ember Coast already have their named board from their
// own detail modules, so they only add the fingerpost. Everything stands just
// outside the walk rects (checked with a downward raycast for the foot
// height) and is flagged noBlocker, so no lane is fenced or moved.
// ---------------------------------------------------------------------------
const WAYMARKERS = {
  ward: {
    sign: { x: -7.0, z: 8.0, y: 0.08, rotY: 0.06, text: 'DROWNED WARD', sub: 'tea below the tide' },
    post: { x: 6.4, z: 2.7, y: 0.05, rotY: 0.05, boards: [{ text: 'LAST PLATFORM', dir: 1 }, { text: 'OUTER SOUND', dir: 1 }] },
  },
  canopy: {
    sign: { x: -8.0, z: 10.7, y: -0.06, rotY: 0.04, text: 'SAFFRON CANOPY', sub: 'look up, walk soft' },
    post: { x: 11.2, z: 10.7, y: -0.08, rotY: -0.04, boards: [{ text: 'LAST PLATFORM', dir: -1 }, { text: 'RED ORCHARD', dir: 1 }] },
  },
  lungworks: {
    sign: { x: 3.2, z: 2.55, y: -0.08, rotY: 0.03, text: 'LUNGWORKS', sub: 'the valley breathes' },
    post: { x: 10.4, z: 2.5, y: -0.05, rotY: 0.04, boards: [{ text: 'SAFFRON CANOPY', dir: -1 }, { text: 'SALT STAIR', dir: 1 }] },
  },
  salt: {
    sign: { x: -8.6, z: 9.05, y: -0.08, rotY: 0.04, text: 'SALT CATHEDRAL', sub: 'measure the light' },
    post: { x: -5.4, z: 9.05, y: -0.08, rotY: -0.03, boards: [{ text: 'LUNGWORKS', dir: -1 }, { text: 'CALIBRATION STAIR', dir: 1 }] },
  },
  orchard: {
    post: { x: -11.3, z: 11.0, y: -0.08, rotY: 0.03, boards: [{ text: 'SAFFRON CANOPY', dir: -1 }, { text: 'ENGINE AQUEDUCT', dir: 1 }] },
  },
  engine: {
    post: { x: 5.2, z: 9.05, y: 0.36, rotY: 0.03, boards: [{ text: 'SALT CATHEDRAL', dir: -1 }, { text: 'EMBER COAST', dir: 1 }, { text: 'RED ORCHARD', dir: -1 }] },
  },
  sound: {
    sign: { x: -11.8, z: 7.0, y: 0.03, rotY: 0.05, text: 'OUTER SOUND', sub: 'ferry landing' },
    post: { x: 4.4, z: 7.1, y: 0.05, rotY: -0.04, boards: [{ text: 'DROWNED WARD', dir: -1 }, { text: 'THE FEEDING FANS', dir: 1 }] },
  },
  northIce: {
    sign: { x: 2.4, z: 8.1, y: 0.13, rotY: 0.04, text: 'LANTERN PACK', sub: 'mind the open lead' },
    post: { x: 6.6, z: 8.25, y: 0.07, rotY: -0.04, boards: [{ text: 'LAST PLATFORM', dir: 1 }, { text: 'THE OPEN LEAD', dir: -1 }] },
  },
  southCoast: {
    post: { x: 3.0, z: 7.9, y: 0.39, rotY: 0.04, boards: [{ text: 'WEATHER ENGINE', dir: -1 }, { text: 'THE ROOKERY', dir: 1 }] },
  },
};

function placeWaymarkers(life, id) {
  const spec = WAYMARKERS[id];
  if (!spec) return;
  if (spec.sign) signPost(life, { ...spec.sign });
  if (spec.post) fingerPost(life, { ...spec.post, name: `Trail post: ${id}` });
}

const BUILDERS = {
  ward: addWard,
  lungworks: addLungworks,
  salt: addSalt,
  orchard: addOrchard,
  engine: addEngine,
  sound: addSound,
  northIce: addNorthIce,
};

export function dressDistrictDetail(life, id) {
  const fn = BUILDERS[id];
  if (typeof fn === 'function') fn(life);
  placeWaymarkers(life, id);
}
