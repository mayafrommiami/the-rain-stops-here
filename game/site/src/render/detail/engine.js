// Weather Engine: Wave-2 detail pass.
//
// The engine deck had the big machines (ascent ring, basins, levers, summit,
// far gallery) but almost no dressing of its own: no planting, no wisteria,
// no small brass work, no clockwork. This module adds, on top of the engine
// life recipe:
//   - wisteria garlands hanging from the ascent ring's ribs;
//   - brass hydrangea tubs, lantern posts, a pipe manifold, steam vents and
//     puddles across the north band and plate;
//   - a great brass sundial clock on the right back (the engine's answer to
//     the station clock), with sun face, rays, hour marks and a gnomon hand;
//   - the rainmaking flume: a curved brass aqueduct on the back-left with a
//     flowing water channel and a waterfall into the cloud deck;
//   - sky lanterns drifting over the cloud sea;
//   - a brass bunting line along the south balustrade, barrel and coil stacks,
//     a keeper's tool rack, a painted WEATHER ENGINE plaque;
//   - moths, a beetle and a limpet on the plate.
//
// Called by dressRegion() after the engine life recipe; see detail/common.js.
// Tall props stand outside the engine walk rect (x -18.3..18.6, z 2.85..8.75).
import * as THREE from 'three';
import { createCreature } from '../asset-kit.js';
import {
  detailRoot, withScopedRand, garland, signPost, paintDisc, TAU,
  steamPuffs, bloomBed, ripplePuddle, glowMotes, driftItems,
} from './common.js';

const DECK = 0.25;   // bare hydraulic stone deck
const PLATE = 0.36;  // violet rune plate on top of the deck
const LANE = 0.48;   // alternating plank lane top

function wisteriaStrand(life, parent, x, y, z, len, s, rand) {
  const { ctx, m } = life;
  const g = ctx.group('Wisteria strand', x, y, z, parent);
  ctx.tube([[0, 0, 0], [0.06, -len * 0.35, 0.04], [-0.05, -len * 0.72, 0.07], [0.03, -len, 0.09]], 0.028, life.mat(0x5a4a3a, { flat: false, roughness: 0.9 }), { parent: g, segments: 12, radial: 5, cast: false });
  const cols = [0x9a7ae0, 0xc4a8f5, 0xe4d4ff, 0x8a6ad8];
  for (let k = 0; k < 3; k += 1) {
    const t = 0.32 + k * 0.3;
    const cx = 0.02 + (k % 2 ? 0.09 : -0.06);
    const cy = -len * t;
    const cz = 0.07;
    const col = cols[(k + 1) % cols.length];
    const bm = life.mat(col, { flat: false, roughness: 0.7, emissive: col, emissiveIntensity: 0.22 });
    ctx.cone(0.17 * s * (1 - k * 0.12), 0.56 * s, bm, cx, cy - 0.22 * s, cz, { parent: g, seg: 7, rot: [Math.PI, 0, 0], cast: false });
    for (let j = 0; j < 2; j += 1) {
      const a = rand() * TAU;
      ctx.sphere(0.065 * s, bm, cx + Math.cos(a) * 0.14 * s, cy - 0.04 + rand() * 0.12, cz + Math.sin(a) * 0.1, { parent: g, seg: 6, cast: false });
    }
  }
  for (let j = 0; j < 2; j += 1) {
    const a = rand() * TAU;
    const lf = ctx.leaf(Math.cos(a) * 0.12, -0.18 + j * 0.1, 0.06 + Math.sin(a) * 0.1, j ? m.leaf : m.leafViolet, 0.5 * s, [0.9 + rand(), a, (rand() - 0.5) * 0.6], g);
    lf.castShadow = false;
  }
  return g;
}

function hydrangeaTub(life, parent, x, y, z, s, rand) {
  const { ctx, m } = life;
  const g = ctx.group('Brass hydrangea tub', x, y, z, parent);
  g.scale.setScalar(s);
  ctx.cyl(0.62, 0.48, 0.58, m.brass, 0, 0.29, 0, { parent: g, seg: 16 });
  ctx.torus(0.62, 0.065, m.brass, 0, 0.58, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 18 });
  for (const yy of [0.16, 0.42]) ctx.torus(0.52 + yy * 0.1, 0.035, m.brass, 0, yy, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 16, cast: false });
  life.disc(0, 0.6, 0, 0.52, 0.52, m.soil, { parent: g, seg: 14, receive: false });
  for (let i = 0; i < 4; i += 1) {
    const a = i * 1.6 + rand() * 0.5;
    ctx.sphere(0.34 + rand() * 0.12, i % 2 ? m.leaf : m.moss, Math.cos(a) * 0.22, 0.84 + rand() * 0.1, Math.sin(a) * 0.2, { parent: g, scale: [1.15, 0.8, 1.1], seg: 8 });
  }
  const HYDR = [0x6f8be0, 0x9a7ae0, 0xd8a0d0, 0xf2f0ff, 0x8f7ae8];
  for (let i = 0; i < 8; i += 1) {
    const a = i * 2.399 + rand() * 0.4;
    const rr = 0.14 + (i % 3) * 0.14 + rand() * 0.08;
    const col = HYDR[i % HYDR.length];
    ctx.sphere(0.16 + rand() * 0.07, life.mat(col, { flat: false, roughness: 0.65, emissive: col, emissiveIntensity: 0.1 }), Math.cos(a) * rr, 1.03 + (i % 2) * 0.12 + rand() * 0.1, Math.sin(a) * rr * 0.85, { parent: g, seg: 9 });
  }
  for (let i = 0; i < 5; i += 1) {
    const a = i * 1.26 + rand() * 0.4;
    const lf = ctx.leaf(Math.cos(a) * 0.42, 0.78 + rand() * 0.16, Math.sin(a) * 0.38, i % 2 ? m.leaf : m.moss, 0.62, [1.0 + rand() * 0.3, a, (rand() - 0.5) * 0.8], g);
    lf.castShadow = false;
  }
  return g;
}

function barrel(life, parent, x, y, z, s = 1, rot = 0) {
  const { ctx, m } = life;
  const g = ctx.group('Brass-bound barrel', x, y, z, parent);
  g.rotation.y = rot;
  ctx.cyl(0.28 * s, 0.32 * s, 0.66 * s, m.wood, 0, 0.33 * s, 0, { parent: g, seg: 12 });
  ctx.cyl(0.33 * s, 0.33 * s, 0.05 * s, m.woodDark, 0, 0.66 * s, 0, { parent: g, seg: 12, cast: false });
  for (const yy of [0.12, 0.34, 0.56]) ctx.torus(0.3 * s, 0.028 * s, m.brass, 0, yy * s, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 14, cast: false });
  ctx.cyl(0.06 * s, 0.07 * s, 0.08 * s, m.woodDark, 0.16 * s, 0.69 * s, 0.06 * s, { parent: g, seg: 7, cast: false });
  return g;
}

export default function dressEngineDetail(life) {
  if (life.__engineDetail) return;
  life.__engineDetail = true;
  const { ctx, m } = life;
  withScopedRand(life, 0x0e6c1e, (rand) => {
    const root = detailRoot(life, 'Engine detail: wisteria, sundial, flume and brasswork');
    const brass = m.brass;
    const dimBrass = life.mat(0xc9963f, { roughness: 0.42, metalness: 0.55, emissive: 0x4a2c08, emissiveIntensity: 0.25, flat: false });
    const copper = m.copper;

    // ---- 1. Wisteria hanging from the ascent ring ----------------------------
    const ring = ctx.group('Engine wisteria on the ascent ring', 0, 0, 0, root);
    const RC = [8.0, 7.06, -4.5];
    // (angle in degrees around the ring, strand length, scale); low arcs and
    // the crown, all on the ring's camera-facing side.
    const strands = [[205, 1.5, 1.0], [224, 1.15, 0.9], [314, 1.15, 0.9], [336, 1.5, 1.0], [58, 1.6, 1.05], [74, 1.95, 1.12], [92, 1.75, 1.02], [110, 1.9, 1.08], [128, 1.55, 1.0]];
    for (const [deg, len, s] of strands) {
      const a = (deg * Math.PI) / 180;
      wisteriaStrand(life, ring, RC[0] + Math.cos(a) * 5.75, RC[1] + Math.sin(a) * 5.75, RC[2] + 0.62, len, s, rand);
    }

    // ---- 2. Brass hydrangea tubs and north lantern posts ---------------------
    const north = ctx.group('Engine north band planting and lamps', 0, 0, 0, root);
    for (const [x, z, s] of [[-16.0, 1.0, 1.05], [-8.2, 1.9, 0.95], [7.6, 1.9, 0.95], [16.6, 1.0, 1.05]]) {
      hydrangeaTub(life, north, x, PLATE, z, s, rand);
    }
    const lampXs = [-14.6, -5.4, 6.2, 14.8];
    lampXs.forEach((x, i) => {
      life.lantern(x, 2.42 + (i % 2) * 0.06, { y: PLATE, parent: north, color: 0xffc27a, light: i === 1 || i === 2, intensity: 1.15, distance: 7.2, height: 2.35, seed: 120 + i });
    });

    // ---- 3. The great brass sundial on the right back -----------------------
    {
      const g = ctx.group('Engine sundial clock', 17.6, PLATE, -1.8, root);
      const faceMat = life.mat(0xf1e4c6, { roughness: 0.6, flat: false });
      const sunMat = life.mat(0xffd27a, { flat: false, roughness: 0.45, emissive: 0xffb040, emissiveIntensity: 1.1 });
      for (const sx of [-1.35, 1.35]) {
        ctx.cyl(0.22, 0.3, 0.18, brass, sx, 0.09, 0, { parent: g, seg: 10 });
        ctx.cyl(0.08, 0.12, 2.45, brass, sx, 1.4, 0, { parent: g, seg: 8 });
        for (const yy of [0.42, 2.52]) ctx.torus(0.15, 0.045, brass, sx, yy, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
      }
      ctx.beam([-1.35, 2.6, 0], [1.35, 2.6, 0], 0.07, 0.07, brass, { parent: g, seg: 8 });
      // dial drum, face, rims
      ctx.cyl(2.2, 2.2, 0.16, brass, 0, 4.38, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 28 });
      ctx.circle(2.02, faceMat, 0, 4.38, 0.095, { parent: g, seg: 28, cast: false });
      ctx.torus(2.1, 0.1, brass, 0, 4.38, 0.1, { parent: g, seg: 28, cast: false });
      ctx.torus(1.56, 0.035, dimBrass, 0, 4.38, 0.112, { parent: g, seg: 28, cast: false });
      // hour marks
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * TAU;
        const major = i % 3 === 0;
        const r = major ? 1.86 : 1.88;
        ctx.box(major ? 0.11 : 0.06, major ? 0.32 : 0.18, 0.03, major ? brass : dimBrass, Math.sin(a) * r, 4.38 + Math.cos(a) * r, 0.13, { parent: g, rot: [0, 0, -a], cast: false });
      }
      // sun face with rays
      ctx.sphere(0.46, sunMat, 0, 4.98, 0.14, { parent: g, scale: [1, 1, 0.32], seg: 14, cast: false });
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * TAU;
        ctx.box(0.08, i % 2 ? 0.26 : 0.4, 0.035, sunMat, Math.sin(a) * 0.74, 4.98 + Math.cos(a) * 0.74, 0.15, { parent: g, rot: [0, 0, -a], cast: false });
      }
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU + 0.2;
        ctx.box(0.05, 0.36, 0.03, dimBrass, Math.sin(a) * 1.2, 4.98 + Math.cos(a) * 1.2, 0.13, { parent: g, rot: [0, 0, -a], cast: false });
      }
      // gnomon hand and a short hour hand on the face hub
      ctx.beam([0, 4.38, 0.19], [0.42, 5.22, 0.19], 0.045, 0.02, m.iron, { parent: g, seg: 6 });
      ctx.beam([0, 4.38, 0.2], [-0.62, 4.78, 0.2], 0.035, 0.015, m.iron, { parent: g, seg: 6 });
      ctx.sphere(0.1, brass, 0, 4.38, 0.213, { parent: g, seg: 9, cast: false });
      ctx.box(1.1, 0.26, 0.06, brass, 0, 3.05, 0.07, { parent: g });
      for (const sx of [-0.44, 0.44]) ctx.sphere(0.035, m.iron, sx, 3.05, 0.11, { parent: g, seg: 6, cast: false });
      life.halo(0, 4.98, 0.32, 0.95, { color: 0xffd27a, opacity: 0.2, glow: 0.7, parent: g });
    }

    // ---- 4. The rainmaking flume on the back-left ----------------------------
    {
      const g = ctx.group('Rainmaking flume', 0, 0, 0, root);
      const path = [[-20.7, 6.6, -4.7], [-16.2, 6.15, -5.6], [-11.6, 6.5, -5.2], [-8.2, 6.15, -4.5]];
      ctx.tube(path, 0.36, brass, { parent: g, segments: 26, radial: 8 });
      const waterMat = life.mat(0x7ad8ff, { opacity: 0.82, flat: false, roughness: 0.18, emissive: 0x2a7a9a, emissiveIntensity: 0.55 });
      const wet = path.map(([x, y, z]) => [x, y + 0.14, z + 0.02]);
      ctx.tube(wet, 0.24, waterMat, { parent: g, segments: 26, radial: 7, cast: false });
      // collars along the run
      for (const [x, y, z] of [[-18.4, 6.36, -5.16], [-13.9, 6.34, -5.42], [-9.9, 6.32, -4.84]]) {
        ctx.torus(0.42, 0.08, dimBrass, x, y, z, { parent: g, rot: [0, 0.4, 0], seg: 14 });
      }
      // supports down to the plate
      for (const [x, z, top] of [[-19.3, -4.7, 6.3], [-12.4, -5.4, 6.2]]) {
        ctx.cyl(0.26, 0.34, 0.2, m.stoneDark, x, PLATE + 0.1, z, { parent: g, seg: 9 });
        ctx.cyl(0.12, 0.17, top - PLATE - 0.2, m.iron, x, PLATE + 0.2 + (top - PLATE - 0.2) / 2, z, { parent: g, seg: 8 });
        ctx.torus(0.19, 0.05, brass, x, top - 0.5, z, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12 });
        ctx.tube([[x - 0.5, PLATE + 0.05, z + 0.1], [x - 0.15, top - 0.9, z], [x, top - 0.35, z]], 0.045, dimBrass, { parent: g, segments: 12, radial: 5, cast: false });
      }
      // the fall at the spout
      ctx.tube([[-8.2, 6.15, -4.5], [-8.45, 4.5, -4.35], [-8.4, 2.6, -4.25], [-8.25, 0.95, -4.2]], 0.21, waterMat, { parent: g, segments: 16, radial: 7, cast: false });
      ctx.sphere(0.42, life.mat(0xdfe8f4, { opacity: 0.5, flat: false, roughness: 0.9, depthWrite: false }), -8.25, 0.55, -4.2, { parent: g, scale: [1.5, 0.4, 1.2], seg: 10, cast: false });
      steamPuffs(life, -8.25, 0.7, -4.2, { count: 6, color: 0xd8e4f4, opacity: 0.22, height: 2.6, size: 0.46, spread: 1.0, life: 3.8, parent: g });
      // valve wheel on the run
      ctx.torus(0.3, 0.07, brass, -15.4, 6.2, -5.2, { parent: g, seg: 14 });
      for (let i = 0; i < 4; i += 1) ctx.beam([-15.4 + Math.cos(i * 1.57) * 0.28, 6.2 + Math.sin(i * 1.57) * 0.28, -5.2], [-15.4 - Math.cos(i * 1.57) * 0.28, 6.2 - Math.sin(i * 1.57) * 0.28, -5.2], 0.025, 0.025, dimBrass, { parent: g, seg: 5, cast: false });
      ctx.sphere(0.08, brass, -15.4, 6.2, -5.2, { parent: g, seg: 7, cast: false });
    }

    // ---- 5. Pipe manifold and pressure station on the back plate edge --------
    // Sits at the far left of the north band (x -20.5..-18.4), clear of the
    // unlit lantern post at (-20.4, 1.9) and the rune rings to the east.
    {
      const g = ctx.group('Engine pipe manifold', -19.4, PLATE, 0.9, root);
      ctx.box(2.0, 0.14, 1.7, m.stoneDark, -0.2, 0.07, -0.15, { parent: g });
      const tanks = [[-0.65, -0.45, 0.62], [-0.3, 0.2, 0.74]];
      for (const [tx, tz, th] of tanks) {
        ctx.cyl(0.32, 0.36, th, copper, tx, 0.14 + th / 2, tz, { parent: g, seg: 12 });
        ctx.sphere(0.3, copper, tx, 0.14 + th + 0.12, tz, { parent: g, scale: [1, 0.62, 1], seg: 12 });
        for (const yy of [0.32, 0.6, 0.88]) ctx.torus(0.345, 0.03, brass, tx, 0.14 + yy * (th / 0.9), tz, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
      }
      // riser pipes and elbow, with a gauge and a valve wheel facing the lane
      ctx.tube([[-1.3, 0.14, -0.45], [-1.3, 1.5, -0.45], [-1.05, 2.25, -0.5], [-0.6, 2.32, -0.62]], 0.075, dimBrass, { parent: g, segments: 16, radial: 6 });
      ctx.tube([[-0.65, 1.4, 0.3], [-0.1, 1.7, 0.36], [0.3, 1.66, 0.0], [0.3, 0.95, -0.3]], 0.065, dimBrass, { parent: g, segments: 14, radial: 6 });
      ctx.cyl(0.22, 0.22, 0.08, brass, 0.3, 1.42, -0.38, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 16 });
      ctx.circle(0.18, life.mat(0xf1e4c6, { roughness: 0.6, flat: false }), 0.3, 1.42, -0.335, { parent: g, seg: 14, cast: false });
      ctx.box(0.03, 0.14, 0.025, m.coral, 0.35, 1.47, -0.32, { parent: g, rot: [0, 0, -0.7], cast: false });
      ctx.torus(0.24, 0.055, brass, -1.3, 1.0, -0.4, { parent: g, seg: 14 });
      for (let i = 0; i < 3; i += 1) ctx.beam([-1.3 + Math.cos(i * 2.09) * 0.22, 1.0 + Math.sin(i * 2.09) * 0.22, -0.4], [-1.3 - Math.cos(i * 2.09) * 0.22, 1.0 - Math.sin(i * 2.09) * 0.22, -0.4], 0.022, 0.022, dimBrass, { parent: g, seg: 5, cast: false });
      steamPuffs(life, -1.3, 2.42, -0.5, { count: 4, color: 0xe0d4f2, opacity: 0.2, height: 2.0, size: 0.28, spread: 0.4, life: 3.2, parent: g });
    }

    // ---- 6. Sky lanterns drifting over the cloud sea -------------------------
    {
      const sky = ctx.group('Engine sky lanterns', 0, 0, 0, root);
      const paper = life.mat(0xffd9a0, { flat: false, roughness: 0.6, emissive: 0xffb050, emissiveIntensity: 1.2 });
      const lanterns = [[-16.0, 8.4, -6.6, 0.42], [16.4, 8.8, -6.2, 0.36], [0.6, 9.2, -7.0, 0.4]];
      for (let i = 0; i < lanterns.length; i += 1) {
        const [lx, ly, lz, s] = lanterns[i];
        const g = ctx.group('Sky lantern', lx, ly, lz, sky);
        ctx.box(0.4 * s * 2, 0.5 * s * 2, 0.4 * s * 2, paper, 0, 0, 0, { parent: g, cast: false });
        ctx.cone(0.44 * s * 2, 0.22 * s * 2, brass, 0, 0.6 * s, 0, { parent: g, seg: 8, cast: false });
        ctx.box(0.46 * s * 2, 0.05 * s * 2, 0.46 * s * 2, m.woodDark, 0, -0.5 * s, 0, { parent: g, cast: false });
        ctx.sphere(0.11 * s, life.mat(0xfff2c8, { flat: false, emissive: 0xffe0a0, emissiveIntensity: 1.6 }), 0, -0.36 * s, 0, { parent: g, seg: 7, cast: false });
        life.halo(0, 0, 0.6, 1.1 * s * 2.2, { color: 0xffc27a, opacity: 0.16, glow: 0.6, parent: g });
        const ph = i * 2.1;
        life.animate((t) => {
          g.position.y = ly + Math.sin(t * 0.42 + ph) * 0.24;
          g.position.x = lx + Math.sin(t * 0.21 + ph) * 0.45;
        });
      }
    }

    // ---- 7. South rim: bunting, barrels, coils and the keeper's tool rack ----
    const rim = ctx.group('Engine south rim brasswork', 0, 0, 0, root);
    for (let i = 4; i < 12; i += 1) {
      const x0 = -22 + i * 2.75;
      garland(life, rim, { from: [x0, DECK + 1.12, 11.05], to: [x0 + 2.75, DECK + 1.12, 11.05], sag: 0.24, count: 4, colors: [0xc4a8f5, 0xffd27a, 0xe4d4ff, 0xffe9c0], shape: 'pennant', size: 0.9, sway: 0.14, cord: 0x4a3324 });
    }
    barrel(life, rim, 1.35, DECK, 10.9, 1.0, 0.2);
    barrel(life, rim, 2.02, DECK, 10.74, 0.86, -0.4);
    barrel(life, rim, 20.75, DECK, 9.0, 0.9, 0.5);
    ctx.box(0.62, 0.54, 0.62, m.wood, 0.25, DECK + 0.78, 10.88, { parent: rim, rot: [0, 0.3, 0] });
    ctx.box(0.66, 0.06, 0.66, brass, 0.25, DECK + 1.07, 10.88, { parent: rim, rot: [0, 0.3, 0], cast: false });
    // rope coil
    for (let i = 0; i < 3; i += 1) ctx.torus(0.3 - i * 0.03, 0.055, m.clothCream, 2.78, DECK + 0.07 + i * 0.09, 10.82, { parent: rim, rot: [Math.PI / 2, 0, 0], seg: 16 });
    // keeper's tool rack at x 4.6 on the south rim
    {
      const g = ctx.group('Keeper tool rack', 4.6, DECK, 10.86, rim);
      ctx.box(1.72, 0.09, 0.52, m.wood, 0, 0.62, 0, { parent: g });
      for (const sx of [-0.72, 0.72]) for (const sz of [-0.18, 0.18]) ctx.cyl(0.045, 0.055, 0.58, m.iron, sx, 0.29, sz, { parent: g, seg: 6 });
      // brass bell on a little post
      ctx.cyl(0.035, 0.05, 0.36, brass, -0.58, 0.84, -0.08, { parent: g, seg: 6 });
      ctx.cone(0.13, 0.2, brass, -0.58, 1.06, -0.08, { parent: g, seg: 10, cast: false });
      ctx.sphere(0.035, brass, -0.58, 1.18, -0.08, { parent: g, seg: 6, cast: false });
      ctx.cyl(0.028, 0.028, 0.1, m.iron, -0.58, 0.93, -0.02, { parent: g, seg: 5, cast: false });
      // bucket, mallet, wrench, oil can
      ctx.cyl(0.17, 0.13, 0.24, dimBrass, 0.5, 0.79, 0.02, { parent: g, seg: 11 });
      ctx.torus(0.17, 0.018, m.iron, 0.5, 0.91, 0.02, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
      ctx.torus(0.15, 0.015, m.iron, 0.5, 0.96, 0.02, { parent: g, arc: Math.PI, seg: 10, rot: [0, 0, 0], cast: false });
      ctx.beam([-0.2, 0.66, 0.12], [0.16, 0.72, 0.14], 0.028, 0.028, m.woodDark, { parent: g, seg: 6 });
      ctx.cyl(0.075, 0.075, 0.24, m.wood, 0.16, 0.77, 0.14, { parent: g, seg: 8, rot: [0, 0, Math.PI / 2] });
      ctx.box(0.34, 0.07, 0.035, m.iron, -0.08, 0.68, -0.14, { parent: g, rot: [0, 0, 0.2] });
      ctx.torus(0.075, 0.02, m.iron, 0.1, 0.71, -0.14, { parent: g, seg: 10, cast: false });
      ctx.cyl(0.09, 0.11, 0.16, copper, 0.18, 0.75, 0.05, { parent: g, seg: 9 });
      ctx.cone(0.03, 0.16, copper, 0.3, 0.86, 0.05, { parent: g, seg: 5, rot: [0, 0, -0.9], cast: false });
      // potted violet
      ctx.cyl(0.13, 0.1, 0.18, m.terracotta, -0.25, 0.76, 0.12, { parent: g, seg: 9 });
      bloomBed(life, -0.25, 0.12, 0.16, { y: DECK + 0.8, count: 7, palette: [0xc4a8f5, 0xfff1c8, 0xffd0e0], height: 0.2, size: 0.7, parent: g });
    }
    // oil cans and a wrench by the east vent
    ctx.cyl(0.1, 0.13, 0.2, copper, 8.9, DECK + 0.1, 10.72, { parent: rim, seg: 9 });
    ctx.cone(0.03, 0.18, copper, 9.04, DECK + 0.24, 10.72, { parent: rim, seg: 5, rot: [0, 0, -1.0], cast: false });
    ctx.box(0.42, 0.06, 0.035, m.iron, 8.3, DECK + 0.05, 10.9, { parent: rim, rot: [0, 0.5, 0] });
    // extra steam vents on the back plate
    for (const [x, z, y] of [[-17.2, 0.5, PLATE], [5.2, 0.7, PLATE]]) {
      ctx.cyl(0.4, 0.46, 0.09, m.iron, x, y + 0.045, z, { parent: rim, seg: 10 });
      ctx.cyl(0.3, 0.3, 0.03, m.stoneDark, x, y + 0.1, z, { parent: rim, seg: 10, cast: false });
      steamPuffs(life, x, y + 0.14, z, { count: 4, color: 0xe0d4f2, opacity: 0.2, height: 2.5, size: 0.33, spread: 0.5, life: 3.4, parent: rim });
    }
    // painted plaque in the north band, standing beside the model basins clear
    // of the aqueduct approach swath (at x -2.6 the approach corridor made the
    // post's spot walkable and the keeper could stroll through it)
    signPost(life, { x: 4.5, z: 2.3, y: PLATE, rotY: 0.03, text: 'WEATHER ENGINE', sub: 'mind the pressure', w: 1.72, h: 0.7, postH: 1.52, parent: north });

    // ---- 8. Puddles, glows and drifting seeds --------------------------------
    ripplePuddle(life, -12.4, 6.4, 0.62, 0.3, { y: LANE + 0.004, color: 0xb8a8e8, opacity: 0.42, ripples: true });
    ripplePuddle(life, -2.4, 6.9, 0.5, 0.26, { y: LANE + 0.004, color: 0xb8a8e8, opacity: 0.4, ripples: true });
    ripplePuddle(life, 5.4, 3.7, 0.56, 0.28, { y: LANE + 0.004, color: 0xb8a8e8, opacity: 0.4, ripples: true });
    ripplePuddle(life, -17.0, 2.0, 0.5, 0.26, { y: PLATE + 0.004, color: 0xb8a8e8, opacity: 0.4 });
    glowMotes(life, -16.0, 1.2, { count: 8, color: 0xc4a8f5, rx: 1.4, rz: 1.0, y: PLATE + 0.8, height: 1.2, size: 0.045, opacity: 0.75, parent: root });
    glowMotes(life, 7.6, 1.9, { count: 8, color: 0x9ad8ff, rx: 1.4, rz: 1.0, y: PLATE + 0.8, height: 1.2, size: 0.045, opacity: 0.75, parent: root });
    glowMotes(life, -8.25, -4.2, { count: 10, color: 0x9ad8ff, rx: 2.2, rz: 1.2, y: 0.8, height: 2.2, size: 0.05, opacity: 0.8, parent: root });
    glowMotes(life, 0, 10.6, { count: 8, color: 0xffc66a, rx: 9, rz: 0.5, y: DECK + 0.6, height: 1.3, size: 0.045, opacity: 0.75, parent: root });
    driftItems(life, { box: { minX: -19, maxX: 19, minZ: -6, maxZ: 2.4 }, count: 14, colors: [0xc4a8f5, 0xffd27a, 0xe4d4ff], y: PLATE + 0.6, height: 4.2, size: 0.06, speed: 0.4, fall: -0.05, parent: root });
    paintDisc(life, -15.6, DECK + 0.014, 10.2, 1.8, 0.7, 0x2a2840, 0.3, { parent: rim });
    paintDisc(life, 11.4, DECK + 0.014, 10.3, 1.9, 0.7, 0x2a2840, 0.28, { parent: rim });

    // ---- 9. Creatures: moths, a beetle and a limpet ----------------------------
    const moths = [[-11.0, 1.9, 0.9, 0.9], [8.8, 1.1, 1.4, 0.82]];
    for (let i = 0; i < moths.length; i += 1) {
      const [hx, hz, hy, sc] = moths[i];
      const moth = createCreature('moth', { materials: m });
      moth.userData.noBlocker = true;
      moth.scale.setScalar(sc);
      moth.position.set(hx, PLATE + hy, hz);
      ctx.addActor(`engineMoth${i}`, moth);
    }
    const beetle = createCreature('beetle', { materials: m });
    beetle.userData.noBlocker = true;
    beetle.scale.setScalar(0.72);
    beetle.position.set(9.2, PLATE + 0.02, 9.4);
    ctx.addActor('engineBeetle', beetle);
    const limpet = createCreature('limpet', { materials: m });
    limpet.userData.noBlocker = true;
    limpet.scale.setScalar(0.6);
    limpet.position.set(-12.8, PLATE + 0.02, 2.3);
    ctx.addActor('engineLimpet', limpet);
  });
}
