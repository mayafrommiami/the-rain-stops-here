// Ember Coast: Wave-2 detail pass.
//
// The basalt rookery had its two diver huddles, gulls, tide pools, vents,
// stacks and glacier, but it read sparse next to the station. This module
// adds, on top of the southCoast life recipe:
//   - a great ice arch on the back horizon with icicles and a snow crown;
//   - more penguin life: three chicks by the west huddle, two sentinels, a
//     waddling line of six along the west rookery, two swimmers in the sea,
//     and ice floes carrying little standing penguins;
//   - tide-pool life: starfish, swaying anemones and shells on the rims;
//   - snow mounds along the ice shelf, snow patches, icicles under the old
//     tunnel arch and snow caps on the sea stacks;
//   - foreground shore dressing: a hauled-up rowboat, a drying line with
//     cloth and kelp, a survey tripod, a ribboned cairn, two lantern posts,
//     a fishing net by the mooring, an ice-block stack with a pick, floating
//     buoys and a painted EMBER COAST sign;
//   - low frost grass, flowers, glows, drifters and steam;
//   - a second stove-diver actor, a crab and a limpet.
//
// Called by dressRegion() after the southCoast life recipe; see detail/common.js.
// Tall props stand outside the walk rect (x -14.4..16, z -0.15..7.35), and
// nothing is placed inside the Ember Coast Descent swath (x -2.3..2.3 for
// z < -1.75) where open-world would carve it away.
import * as THREE from 'three';
import { createCreature } from '../asset-kit.js';
import {
  detailRoot, withScopedRand, penguin, starfish, anemone, signPost, garland, paintDisc, TAU,
  tuftField, bloomBed, glowMotes, driftItems, steamPuffs,
} from './common.js';

const SHORE = 0.39;   // top of the basalt shore
const SEA = 0.04;     // decal level over the sea plane (y 0.02)
const ICE = 0.48;     // ice-shelf path top

function snowMound(life, parent, x, y, z, s, rand) {
  const { ctx, m } = life;
  const g = ctx.group('Snow drift', x, y, z, parent);
  ctx.sphere(0.5 * s, m.snow, 0, 0.1 * s, 0, { parent: g, scale: [1.7 + rand() * 0.5, 0.36 + rand() * 0.1, 1.0 + rand() * 0.3], rot: [0, rand() * TAU, 0], seg: 10, cast: false });
  ctx.sphere(0.26 * s, life.mat(0xe8f6f4, { flat: false, roughness: 0.5 }), 0.45 * s, 0.08 * s, 0.14 * s, { parent: g, scale: [1.2, 0.4, 1.0], seg: 8, cast: false });
  return g;
}

function icicle(life, parent, x, y, z, len, s = 1, rand) {
  const { ctx, m } = life;
  const mat = life.mat(0xcaf6ec, { opacity: 0.8, flat: true, roughness: 0.25, emissive: 0x2a6a66, emissiveIntensity: 0.35 });
  ctx.cone(0.06 * s, len, mat, x, y - len / 2, z, { parent, seg: 5, rot: [Math.PI + (rand() - 0.5) * 0.1, rand() * TAU, 0], cast: false });
  if (len > 0.34) ctx.cone(0.035 * s, len * 0.55, mat, x + 0.09 * s, y - len * 0.28, z + 0.02, { parent, seg: 5, rot: [Math.PI, 0, 0.08], cast: false });
}

function buoy(life, parent, x, y, z, s, rand) {
  const { ctx, m } = life;
  const g = ctx.group('Shore buoy', x, y, z, parent);
  const coral = life.mat(0xd8553a, { flat: false, roughness: 0.6, emissive: 0x4a1408, emissiveIntensity: 0.25 });
  const cream = life.mat(0xf2e6cc, { flat: false, roughness: 0.7 });
  ctx.sphere(0.19 * s, coral, 0, 0.06, 0, { parent: g, scale: [1, 0.95, 1], seg: 10 });
  ctx.torus(0.15 * s, 0.03 * s, cream, 0, 0.06, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
  ctx.cyl(0.03 * s, 0.03 * s, 0.34 * s, m.brass, 0, 0.3 * s, 0, { parent: g, seg: 5 });
  ctx.cone(0.09 * s, 0.2 * s, cream, 0.08 * s, 0.42 * s, 0, { parent: g, rot: [0, 0, -1.2], seg: 5, cast: false });
  const ringMat = life.mat(0xdff6f0, { opacity: 0.42, flat: false, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 4, 16), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.scale.set(0.42 * s, 0.3 * s, 1);
  ring.position.set(x, SEA + 0.03, z);
  parent.add(ring);
  const ph = rand() * TAU;
  life.animate((t) => {
    g.position.y = y + Math.sin(t * 0.9 + ph) * 0.05;
    g.rotation.z = Math.sin(t * 0.7 + ph) * 0.12;
  });
  return g;
}

export default function dressSouthCoastDetail(life) {
  if (life.__southCoastDetail) return;
  life.__southCoastDetail = true;
  const { ctx, m } = life;
  withScopedRand(life, 0x50c0a5, (rand) => {
    const root = detailRoot(life, 'Ember Coast detail: rookery, ice arch, tide life');
    const dimBrass = life.mat(0xc9963f, { roughness: 0.42, metalness: 0.55, emissive: 0x4a2c08, emissiveIntensity: 0.25, flat: false });

    // ---- 1. The great ice arch on the back horizon ---------------------------
    {
      const g = ctx.group('Glacier ice arch', 5.0, 0.02, -11.5, root);
      const iceMat = life.mat(0x74c6b8, { flat: true, roughness: 0.4, emissive: 0x1a4a48, emissiveIntensity: 0.5 });
      const iceLit = life.mat(0xc8f2e6, { flat: true, roughness: 0.4, emissive: 0x2a5a56, emissiveIntensity: 0.45 });
      const snow = m.snow;
      for (const sx of [-2.15, 2.15]) {
        ctx.cyl(0.62, 0.86, 4.6, iceMat, sx, 2.3, 0, { parent: g, seg: 7, rot: [0, sx * 0.3, sx * 0.03] });
        ctx.cyl(0.72, 0.72, 0.2, iceLit, sx, 4.66, 0, { parent: g, seg: 7 });
        ctx.sphere(0.62, snow, sx, 4.84, 0, { parent: g, scale: [1.15, 0.32, 1.05], seg: 9, cast: false });
        for (let i = 0; i < 3; i += 1) {
          ctx.cone(0.26 + rand() * 0.2, 0.9 + rand() * 0.7, i % 2 ? iceMat : iceLit, sx + (i - 1) * 0.38, 5.15 + (i % 2) * 0.22, (rand() - 0.5) * 0.4, { parent: g, seg: 5, rot: [(rand() - 0.5) * 0.2, rand() * TAU, (rand() - 0.5) * 0.2], cast: false });
        }
      }
      const arc = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.72, 8, 20, Math.PI), iceMat);
      arc.position.set(0, 4.6, 0);
      arc.castShadow = false;
      arc.receiveShadow = false;
      g.add(arc);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.3, 6, 20, Math.PI), iceLit);
      lip.position.set(0, 4.6, 0.48);
      lip.castShadow = false;
      g.add(lip);
      // snow cap on the crown and icicles along the underside
      ctx.sphere(1.5, snow, 0, 7.24, 0.1, { parent: g, scale: [1.15, 0.34, 0.8], seg: 10, cast: false });
      for (let i = 0; i < 8; i += 1) {
        const a = Math.PI * (0.14 + i * 0.1);
        const ix = Math.cos(a) * 2.15, iy = 4.6 + Math.sin(a) * 2.15 - 0.55;
        icicle(life, g, ix, iy, 0.36, 0.26 + rand() * 0.34, 1.25, rand);
      }
      for (let i = 0; i < 3; i += 1) icicle(life, g, -3.4 - i * 0.42, 1.1 - i * 0.1, 0.4, 0.34 + rand() * 0.3, 1.3, rand);
      life.halo(5.0, 3.4, -11.2, 3.4, { color: 0xcaf6ff, opacity: 0.12, glow: 0.5, parent: root });
    }

    // ---- 2. More of the rookery: chicks, sentinels, marchers, swimmers ------
    const flock = ctx.group('Rookery detail: penguins', 0, 0, 0, root);
    const waddlers = [];
    const placePenguin = (x, z, s, rot, opts = {}) => {
      const g = penguin(life, flock, x, SHORE + 0.015, z, s, rot, opts);
      return g;
    };
    // three chicks huddled by the west colony
    placePenguin(-11.5, -2.6, 0.44, 0.5, { crest2: false });
    placePenguin(-10.8, -3.05, 0.4, -0.3, { crest2: false });
    placePenguin(-10.05, -2.85, 0.42, 0.9, { crest2: false });
    // two sentinels on the open basalt
    placePenguin(3.5, -3.55, 0.82, 0.2);
    placePenguin(-5.6, -3.65, 0.86, -0.35);
    // a waddling line of six along the west rookery (x < -4, clear of the descent swath)
    const march = [[-8.1, -2.65], [-7.3, -2.92], [-6.5, -2.7], [-5.7, -2.96], [-4.9, -2.74], [-4.1, -3.02]];
    march.forEach(([mx, mz], i) => {
      const g = placePenguin(mx, mz, 0.7 + (i % 2) * 0.06, Math.PI / 2 + 0.12 * ((i % 2) ? 1 : -1));
      waddlers.push({ g, mx, mz, ph: i * 0.9 });
    });
    life.animate((t) => {
      for (const w of waddlers) {
        w.g.rotation.z = Math.sin(t * 4.2 + w.ph) * 0.09;
        w.g.position.y = SHORE + 0.015 + Math.abs(Math.sin(t * 4.2 + w.ph)) * 0.02;
        w.g.position.x = w.mx + Math.sin(t * 0.22 + w.ph) * 0.22;
      }
    });
    // two swimmers bobbing in the green sea beyond the tide line
    const swimmers = [[-8.4, -6.0, 0.86, 0.3], [6.4, -6.3, 0.8, -0.4]];
    for (let i = 0; i < swimmers.length; i += 1) {
      const [sx, sz, ss, srot] = swimmers[i];
      const g = penguin(life, flock, sx, -0.27, sz, ss, srot, { crest2: i === 0 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 4, 18), life.mat(0xe8f6f2, { opacity: 0.5, flat: false, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.scale.set(0.36, 0.28, 1);
      ring.position.set(sx, SEA + 0.035, sz);
      flock.add(ring);
      const ph = rand() * TAU;
      life.animate((t) => {
        g.position.y = -0.27 + Math.sin(t * 0.8 + ph) * 0.035;
        g.position.x = sx + Math.sin(t * 0.11 + ph) * 0.5;
        ring.position.x = g.position.x;
        ring.scale.set(0.36 + Math.sin(t * 1.4 + ph) * 0.03, 0.28 + Math.sin(t * 1.4 + ph) * 0.02, 1);
      });
    }

    // ---- 3. Ice floes with standing penguins, buoys, snow caps on stacks -----
    const sea = ctx.group('Ember Coast sea details', 0, 0, 0, root);
    const floes = [[-3.4, -6.6, 1.15, 0.78, 1, 0.2], [7.8, -6.3, 1.3, 0.82, 2, 0.1], [14.0, -6.2, 0.95, 0.62, 0, 0.4]];
    for (const [fx, fz, frx, frz, riders, frot] of floes) {
      const g = ctx.group('Ice floe', fx, SEA + 0.025, fz, sea);
      g.rotation.y = frot;
      life.disc(0, 0.01, 0, frx * 1.12, frz * 1.12, life.mat(0x9fe0d8, { flat: false, roughness: 0.4 }), { parent: g, seg: 16, receive: false });
      life.disc(0, 0.03, 0, frx, frz, life.mat(0xeaf8f4, { flat: false, roughness: 0.55 }), { parent: g, seg: 16, receive: false });
      ctx.sphere(0.5, m.snow, 0.15, 0.05, -0.05, { parent: g, scale: [frx * 0.9, 0.28, frz * 0.8], seg: 9, cast: false });
      for (let r = 0; r < riders; r += 1) {
        penguin(life, g, -0.32 + r * 0.58, 0.05, 0.06 + (r % 2) * 0.16, 0.5 + (r % 2) * 0.06, 0.4 + r, { crest2: r === 0 });
      }
      const ph = rand() * TAU;
      life.animate((t) => { g.position.y = SEA + 0.025 + Math.sin(t * 0.55 + ph) * 0.02; g.rotation.z = Math.sin(t * 0.45 + ph) * 0.02; });
    }
    buoy(life, sea, 13.6, SEA + 0.02, -5.95, 1.0, rand);
    buoy(life, sea, 16.0, SEA + 0.02, -6.15, 0.9, rand);
    buoy(life, sea, 18.3, SEA + 0.02, -5.9, 0.95, rand);
    buoy(life, sea, -7.6, SEA + 0.02, -6.25, 0.9, rand);
    // snow caps on the sea stacks
    for (const [x, z, r, h] of [[-19.6, -6.8, 1.15, 3.0], [-16.4, -7.4, 1.25, 3.8], [17.0, -7.0, 1.1, 3.2], [20.9, -6.4, 0.9, 2.6], [24.0, -7.9, 1.45, 4.2], [-23.2, -7.5, 0.92, 2.4]]) {
      ctx.sphere(r * 0.52, m.snow, x, h + 0.52, z, { parent: sea, scale: [1.2, 0.34, 1.05], seg: 9, cast: false });
      for (let i = 0; i < 2; i += 1) icicle(life, sea, x + (i ? 0.4 : -0.35) * r, h + 0.35, z + r * 0.5, 0.3 + rand() * 0.25, 1.3, rand);
    }

    // ---- 4. Tide pools: starfish, anemones and shells -------------------------
    const tide = ctx.group('Tide pool life', 0, 0, 0, root);
    const stars = [[-5.7, 1.25, 0.9, 0xe06a4a, 0.4], [6.5, 1.35, 0.8, 0xd8563a, 1.2], [13.1, 1.15, 0.85, 0xf08a5a, 2.1], [-11.9, 7.35, 0.9, 0xe06a4a, 0.8], [8.3, 7.3, 0.8, 0xd8563a, 1.7], [14.2, 3.9, 0.85, 0xf08a5a, 0.2], [-14.9, -2.4, 0.8, 0xe06a4a, 2.6]];
    for (const [sx, sz, ss, sc, rot] of stars) starfish(life, tide, sx, SHORE + 0.01, sz, ss, sc, rot);
    const anem = [[-7.75, 0.25, 0.85, 0xd86a8a, 0xffe0c8], [4.2, 1.15, 0.8, 0x9a7ae0, 0xfff0c8], [11.2, 0.95, 0.85, 0xd86a8a, 0xffe0c8], [7.85, 6.55, 0.8, 0x6fa8d8, 0xfff0c8], [-10.0, 7.35, 0.78, 0x9a7ae0, 0xe8ffff]];
    for (const [ax, az, as, ac, tc] of anem) anemone(life, tide, ax, SHORE + 0.01, az, as, ac, tc);
    // spiral shells and little limpet shapes along the rims
    for (const [px, pz, s] of [[-6.0, 0.85, 0.08], [-9.2, 6.6, 0.075], [5.6, 0.3, 0.08], [12.9, 0.5, 0.075], [7.9, 7.55, 0.08], [13.8, 3.0, 0.07], [-14.2, -2.2, 0.075], [-11.2, 7.8, 0.07]]) {
      const gm = life.mat(0xf2e2cc, { flat: false, roughness: 0.55 });
      ctx.cyl(0.07 * 1, 0.1 * 1, 0.1, gm, px, SHORE + 0.05, pz, { parent: tide, seg: 8, rot: [0.3, 0, 0.25], scale: s * 10, cast: false });
      ctx.sphere(0.05, life.mat(0xe0b8a0, { flat: false, roughness: 0.55 }), px + 0.07, SHORE + 0.08, pz + 0.03, { parent: tide, seg: 6, scale: s * 10, cast: false });
    }

    // ---- 5. Snow mounds, snow patches and icicles under the tunnel arch ------
    const frost = ctx.group('Ember Coast frost', 0, 0, 0, root);
    for (const [x, z, s] of [[-12.6, -4.75, 0.6], [-7.8, -4.82, 0.5], [-3.6, -4.7, 0.55], [3.6, -4.85, 0.6], [7.6, -4.72, 0.52], [12.8, -4.78, 0.58]]) {
      snowMound(life, frost, x, ICE - 0.02, z, s, rand);
    }
    paintDisc(life, -9.8, SHORE + 0.014, -1.6, 1.2, 0.6, 0xdff3ee, 0.32, { parent: frost });
    paintDisc(life, 11.0, SHORE + 0.014, -2.0, 1.0, 0.5, 0xdff3ee, 0.28, { parent: frost });
    paintDisc(life, 4.4, SHORE + 0.014, -3.9, 1.4, 0.6, 0xdff3ee, 0.3, { parent: frost });
    paintDisc(life, -12.4, SHORE + 0.014, -3.6, 1.1, 0.5, 0xdff3ee, 0.28, { parent: frost });
    // icicles hanging from the old tunnel arch lip (tunnel at -5.9, 6.65; arch face z ~8.03)
    for (let i = 0; i < 6; i += 1) {
      const a = Math.PI * (0.12 + i * 0.15);
      const ix = -5.9 + Math.cos(a) * 0.92;
      const iy = 0.44 + 0.83 + Math.sin(a) * 0.92 - 0.22;
      icicle(life, frost, ix, iy, 8.06, 0.16 + rand() * 0.22, 1.1, rand);
    }
    // frost-tipped tufts on the basalt shelf between the ice path and the rookery
    for (const zn of [
      { minX: -14.0, maxX: -4.2, minZ: -4.25, maxZ: -3.35, tufts: 14 },
      { minX: 3.2, maxX: 13.8, minZ: -4.25, maxZ: -3.35, tufts: 16 },
    ]) {
      tuftField(life, zn, { y: SHORE + 0.004, tufts: zn.tufts, perTuft: 5, height: 0.26, colors: [0x6a8a6a, 0x8aa87a, 0x9ab8a0, 0x5f7a6a], tuftRadius: 0.26, parent: frost });
    }

    // ---- 6. Foreground shore dressing -----------------------------------------
    const shore = ctx.group('Ember Coast shore props', 0, 0, 0, root);
    const wood = m.wood;
    const dark = m.woodDark;
    // 6a. Rowboat hauled up on the south strip at (2.2, 9.4).
    {
      const g = ctx.group('Hauled rowboat', 2.2, SHORE, 9.4, shore);
      g.rotation.y = 0.24;
      ctx.sphere(1, dark, 0, 0.24, 0, { parent: g, scale: [1.52, 0.3, 0.62], seg: 16 });
      ctx.sphere(1, wood, 0, 0.3, 0, { parent: g, scale: [1.36, 0.18, 0.5], seg: 14 });
      ctx.torus(0.58, 0.05, dark, 0, 0.34, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 18, scale: [2.3, 0.95, 1], cast: false });
      for (const bx of [-0.75, 0.1, 0.85]) ctx.box(0.16, 0.05, 0.92, wood, bx, 0.34, 0, { parent: g, scale: [1, 1, 1 - Math.abs(bx) * 0.35] });
      ctx.beam([-0.4, 0.42, 0.36], [1.5, 0.36, 0.62], 0.028, 0.028, wood, { parent: g, seg: 5 });
      ctx.beam([-0.4, 0.42, -0.36], [1.5, 0.36, -0.52], 0.028, 0.028, wood, { parent: g, seg: 5 });
      ctx.sphere(0.16, wood, 1.6, 0.36, 0.66, { parent: g, scale: [1.7, 0.24, 0.7], seg: 8, cast: false });
      ctx.sphere(0.16, wood, 1.6, 0.36, -0.56, { parent: g, scale: [1.7, 0.24, 0.7], seg: 8, cast: false });
      ctx.sphere(0.13, life.mat(0xf2e2c2, { flat: false, roughness: 0.8 }), 0.95, 0.4, 0.03, { parent: g, scale: [1.1, 0.3, 1.0], seg: 8, cast: false });
      for (let i = 0; i < 3; i += 1) ctx.torus(0.2 - i * 0.03, 0.04, m.clothCream, -1.3, 0.1 + i * 0.07, 0.24, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12 });
    }
    // 6b. Drying line between four posts with cloth pennants and kelp ribbons.
    {
      const g = ctx.group('Shore drying line', 0, SHORE, 0, shore);
      const posts = [[-12.9, 8.62, 1.38], [-10.8, 8.72, 1.5], [-8.7, 8.66, 1.34], [-6.6, 8.74, 1.46]];
      for (const [px, pz, ph] of posts) {
        ctx.cyl(0.05, 0.07, ph, dark, px, ph / 2, pz, { parent: g, seg: 6, rot: [0.04, 0, (rand() - 0.5) * 0.12] });
        ctx.torus(0.07, 0.02, m.brass, px, ph - 0.05, pz, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 8, cast: false });
      }
      for (let i = 0; i < posts.length - 1; i += 1) {
        const [x0, z0, h0] = posts[i], [x1, z1, h1] = posts[i + 1];
        garland(life, g, { from: [x0, h0, z0], to: [x1, h1, z1], sag: 0.26, count: 4, colors: [0xe2542e, 0xf4e3c2, 0x3f9a8f, 0xf2b04a], shape: 'pennant', size: 1.05, sway: 0.18, cord: 0x4a3324 });
      }
      // two kelp ribbons drying over the line
      for (const [kx, kz] of [[-10.2, 8.56], [-8.0, 8.52]]) {
        const kg = ctx.group('Drying kelp', kx, 1.14, kz, g);
        ctx.tube([[0, 0, 0], [0.12, -0.34, 0.06], [-0.08, -0.68, -0.03]], 0.055, m.moss, { parent: kg, segments: 10, radial: 5, cast: false });
        for (let j = 0; j < 3; j += 1) ctx.sphere(0.06, j % 2 ? m.coral : m.lamp, Math.sin(j * 2) * 0.1, -0.16 - j * 0.2, 0.04, { parent: kg, seg: 6, cast: false });
        const ph = rand() * TAU;
        life.animate((t) => { kg.rotation.z = Math.sin(t * 0.9 + ph) * 0.12; });
      }
    }
    // 6c. Survey tripod with brass scope at (-13.6, 8.9).
    {
      const g = ctx.group('Survey tripod', -13.6, SHORE, 8.9, shore);
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * TAU + 0.4;
        ctx.beam([Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52], [0, 1.34, 0], 0.032, 0.026, dark, { parent: g, seg: 5 });
      }
      ctx.cyl(0.07, 0.09, 0.12, m.brass, 0, 1.38, 0, { parent: g, seg: 8 });
      ctx.cyl(0.075, 0.095, 0.62, m.brass, 0.16, 1.52, 0.05, { parent: g, seg: 10, rot: [0.1, 0, -1.12] });
      ctx.cyl(0.1, 0.1, 0.07, dimBrass, 0.2, 1.72, 0.07, { parent: g, seg: 10, rot: [0.1, 0, -1.12] });
      ctx.cyl(0.055, 0.055, 0.05, m.glassWarm, 0.43, 1.47, 0.05, { parent: g, seg: 9, rot: [0.1, 0, -1.12], cast: false });
      // little red pennant on the tripod crown
      ctx.cyl(0.018, 0.018, 0.46, m.iron, 0, 1.62, 0, { parent: g, seg: 5 });
      const flag = ctx.box(0.28, 0.16, 0.02, life.mat(0xe2542e, { flat: false, roughness: 0.85, side: THREE.DoubleSide }), 0.15, 1.76, 0, { parent: g, cast: false });
      life.animate((t) => { flag.rotation.y = Math.sin(t * 1.7) * 0.25; });
    }
    // 6d. Ribboned cairn at (15.8, 9.05).
    {
      const g = ctx.group('Ribbon cairn', 15.8, SHORE, 9.05, shore);
      const stoneMats = [life.mat(0x3a4044, { roughness: 1, flat: true }), life.mat(0x2c3338, { roughness: 1, flat: true })];
      ctx.ico(0.34, stoneMats[0], 0, 0.14, 0, { parent: g, seg: 7, scale: [1.15, 0.55, 0.95], rot: [0.1, 0.5, 0.05], cast: false });
      ctx.ico(0.27, stoneMats[1], 0.02, 0.36, 0.02, { parent: g, seg: 7, scale: [1.1, 0.55, 0.9], rot: [0, 2.1, 0.08], cast: false });
      ctx.ico(0.2, stoneMats[0], -0.02, 0.55, 0, { parent: g, seg: 7, scale: [1.05, 0.6, 0.95], rot: [0.05, 1.2, -0.05], cast: false });
      ctx.ico(0.13, m.coral, 0.01, 0.7, 0, { parent: g, seg: 6, scale: [1.1, 0.72, 1.0], cast: false });
      ctx.cyl(0.02, 0.02, 0.72, m.iron, 0.02, 0.96, 0, { parent: g, seg: 5 });
      const ribbon = ctx.box(0.34, 0.11, 0.02, life.mat(0xe2542e, { flat: false, roughness: 0.85, side: THREE.DoubleSide }), 0.18, 1.24, 0, { parent: g, cast: false });
      life.animate((t) => { ribbon.rotation.y = Math.sin(t * 1.5 + 1) * 0.3; });
      ctx.sphere(0.05, m.brass, 0.02, 1.33, 0, { parent: g, seg: 6, cast: false });
    }
    // 6e. Two lantern posts on the south strip.
    life.lantern(-9.2, 9.75, { y: SHORE, parent: shore, color: 0xffc27a, light: true, intensity: 1.2, distance: 7.0, height: 2.05, seed: 140 });
    life.lantern(12.6, 9.3, { y: SHORE, parent: shore, color: 0xffc27a, light: true, intensity: 1.2, distance: 7.0, height: 2.05, seed: 141 });
    // 6f. Fishing net hung between two posts by the mooring (east of the walk rect).
    {
      const g = ctx.group('Drying fishing net', 17.35, SHORE, 6.35, shore);
      const pa = [0, 0, -0.62], pb = [0.32, 0, 0.66];
      for (const [px, , pz] of [pa, pb]) {
        ctx.cyl(0.045, 0.06, 1.5, dark, px, 0.75, pz, { parent: g, seg: 6, rot: [0.05, 0, 0.06] });
        ctx.torus(0.06, 0.02, m.brass, px, 1.47, pz, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 8, cast: false });
      }
      const net = life.mat(0xc8b89a, { flat: false, roughness: 0.9 });
      for (const top of [1.38, 1.08, 0.78]) {
        ctx.beam([pa[0], top, pa[2]], [pb[0], top, pb[2]], 0.014, 0.014, net, { parent: g, seg: 4, cast: false });
      }
      for (let i = 0; i < 5; i += 1) {
        const t = (i + 0.5) / 5;
        const nx = pa[0] + (pb[0] - pa[0]) * t, nz = pa[2] + (pb[2] - pa[2]) * t;
        ctx.beam([nx, 1.38, nz], [nx + 0.04, 0.8, nz], 0.012, 0.012, net, { parent: g, seg: 4, cast: false });
      }
      for (const [fx, fy, fz] of [[0.1, 1.12, 0.12], [0.2, 1.0, -0.2], [0.16, 0.86, 0.3]]) {
        ctx.sphere(0.075, life.mat(0xe2542e, { flat: false, roughness: 0.7 }), fx, fy, fz, { parent: g, seg: 7, cast: false });
        ctx.torus(0.075, 0.02, m.clothCream, fx, fy, fz, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 9, cast: false });
      }
    }
    // 6g. Ice-block stack and a leaning pick on the west flank (x -17, z 4.6).
    {
      const g = ctx.group('Ice block stack', -17.1, SHORE, 4.6, shore);
      const iceBlock = life.mat(0xbfeee6, { opacity: 0.82, flat: true, roughness: 0.3, emissive: 0x1f5a54, emissiveIntensity: 0.3 });
      const snow = m.snow;
      const blocks = [[0, 0.22, 0, 0.56, 0.44, 0.5, 0.1], [0.6, 0.2, 0.06, 0.5, 0.4, 0.46, -0.2], [0.28, 0.62, 0.02, 0.48, 0.38, 0.44, 0.3], [-0.32, 0.18, 0.46, 0.42, 0.34, 0.4, 0.5]];
      for (const [bx, by, bz, bw, bh, bd, br] of blocks) {
        ctx.box(bw, bh, bd, iceBlock, bx, by, bz, { parent: g, rot: [0, br, 0.03], cast: false });
        ctx.box(bw * 0.92, 0.05, bd * 0.9, snow, bx, by + bh / 2 + 0.02, bz, { parent: g, rot: [0, br, 0.03], cast: false });
      }
      ctx.beam([0.95, 0.02, 0.5], [0.55, 1.12, 0.15], 0.026, 0.026, wood, { parent: g, seg: 5 });
      ctx.box(0.36, 0.09, 0.05, m.iron, 0.52, 1.14, 0.13, { parent: g, rot: [0, 0, 0.36] });
      for (let i = 0; i < 3; i += 1) ctx.torus(0.2 - i * 0.035, 0.04, m.clothCream, 1.0, 0.08 + i * 0.075, -0.2, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12 });
    }
    // 6h. Painted EMBER COAST sign on the south strip by the old path.
    signPost(life, { x: -1.0, z: 8.55, y: SHORE + 0.01, rotY: 0.05, text: 'EMBER COAST', sub: 'rookery path', w: 1.68, h: 0.7, postH: 1.52, parent: shore });

    // ---- 7. Low flowers, glows, seeds and mist ---------------------------------
    const blooms = [[0xff9a6a, 0xffd0a0, 0xfff0c8], [0xfff0d0, 0xffb8c8, 0xffd08a], [0xffc8a0, 0xfff4e0, 0xd8e8c0]];
    for (const [x, z, r, n, ci] of [[-8.8, 9.65, 0.7, 8, 0], [5.8, 9.85, 0.7, 8, 2], [14.6, 8.6, 0.6, 6, 1], [-17.0, -3.6, 0.6, 6, 0], [17.6, 2.2, 0.6, 6, 2], [-16.8, 0.6, 0.55, 5, 1]]) {
      bloomBed(life, x, z, r, { y: SHORE + 0.01, count: n, palette: blooms[ci], height: 0.2, size: 0.85, parent: shore });
    }
    glowMotes(life, -6.8, 0.8, { count: 6, color: 0x9ff2e6, rx: 1.6, rz: 0.9, y: SHORE + 0.15, height: 0.7, size: 0.035, opacity: 0.75, parent: root });
    glowMotes(life, 7.2, 7.0, { count: 6, color: 0xffb060, rx: 2.2, rz: 0.8, y: SHORE + 0.3, height: 1.2, size: 0.04, opacity: 0.8, parent: root });
    glowMotes(life, 13.4, 3.4, { count: 5, color: 0x9ff2e6, rx: 1.4, rz: 0.8, y: SHORE + 0.15, height: 0.7, size: 0.035, opacity: 0.7, parent: root });
    driftItems(life, { box: { minX: -14, maxX: 15, minZ: 7.6, maxZ: 10.6 }, count: 10, colors: [0xffe0c0, 0xd8f4f0, 0xffb07a], y: SHORE + 0.5, height: 2.6, size: 0.055, speed: 0.4, fall: 0.1, parent: root });
    steamPuffs(life, -13.0, SEA + 0.1, -5.4, { count: 4, color: 0xd6fff4, opacity: 0.12, height: 1.8, size: 0.5, spread: 1.4, life: 5.0, parent: root });

    // ---- 8. Creatures: a second stove diver, a crab and a limpet --------------
    const diver = createCreature('diver', { materials: m });
    diver.userData.noBlocker = true;   // actor: must never add a decor collider
    diver.position.set(-8.6, 0.5, 3.7);
    diver.scale.setScalar(0.68);
    ctx.addActor('southCoastDiverB', diver);
    const crab = createCreature('crab', { materials: m });
    crab.position.set(-4.6, SHORE + 0.02, -3.45);
    crab.scale.setScalar(0.62);
    shore.add(crab);
    const limpet = createCreature('limpet', { materials: m });
    limpet.position.set(4.2, SHORE + 0.02, -3.5);
    limpet.scale.setScalar(0.55);
    shore.add(limpet);
    const ph = rand() * TAU;
    life.animate((t) => {
      crab.userData.animate(t);
      crab.position.x = -4.6 + Math.sin(t * 0.28 + ph) * 0.9;
      crab.position.z = -3.45 + Math.cos(t * 0.2 + ph) * 0.4;
      limpet.userData.animate(t);
    });
  });
}
