// The Saffron Canopy: a golden forest path through a violet twilight jungle.
// The understory band between the viaduct and the path gets fern rosettes,
// clover carpets, giant gold leaves, glowing parasol cups and fungus logs;
// the walkable strip keeps only flat cover and knee-high blooms; lanterns,
// petals, fireflies and mist keep the air alive.
//
// Every blade scatter is bucketed into small InstancedMesh cells (about 3 m)
// so the world's connector-swath carve (which hides meshes whose bounding box
// centre sits on an exit road) only clears the road mouths and not the whole
// field.
import { commonLife } from './common.js';
import { createCreature } from '../asset-kit.js';

const TAU = Math.PI * 2;

function free(life, x, z, pad = 0.4) {
  for (const a of Object.values(life.ctx.anchors || {})) {
    const r = (a.radius || 1.7) + pad;
    if (Math.hypot(x - a.position.x, z - a.position.z) < r) return false;
  }
  return true;
}

// A small leaf blade: base at the origin, tip at +Y, 0.8 long.
function bladeGeometry(life) {
  if (life._blade) return life._blade;
  const { THREE } = life;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, -0.17, 0.3, 0.035, 0, 0.8, 0, 0.17, 0.3, 0.035, 0, 0.42, -0.045,
  ], 3));
  geo.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
  geo.computeVertexNormals();
  life._blade = geo;
  return geo;
}

// Bucketed instanced leaf field. `add(x, y, z, s, tilt, a, color, roll, slim)`
// places one blade: tilt is the lean away from vertical (0 = upright), a is
// the horizontal compass direction it leans toward, slim narrows the blade
// (grass uses ~0.3).
function bladeField(life, opts = {}) {
  const { THREE, ctx } = life;
  const cell = opts.cell ?? 3.0;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: opts.roughness ?? 0.84, flatShading: true, side: THREE.DoubleSide });
  const buckets = new Map();
  const dummy = new THREE.Object3D();
  let total = 0;
  const api = {
    add(x, y, z, s, tilt, a, color, roll = 0, slim = 1) {
      const key = `${Math.floor(x / cell)}:${Math.floor(z / cell)}`;
      let b = buckets.get(key);
      if (!b) { b = []; buckets.set(key, b); }
      dummy.position.set(x, y, z);
      dummy.rotation.set(tilt, Math.PI / 2 - a, roll, 'YXZ');
      dummy.scale.set(s * slim, s, s * slim);
      dummy.updateMatrix();
      b.push(dummy.matrix.clone(), color);
      total += 1;
      return true;
    },
    get count() { return total; },
    done(parent = ctx.root) {
      const col = new THREE.Color();
      let made = 0;
      for (const list of buckets.values()) {
        const n = list.length / 2;
        const inst = new THREE.InstancedMesh(bladeGeometry(life), mat, n);
        inst.castShadow = false;
        inst.receiveShadow = false;
        inst.frustumCulled = false;
        for (let i = 0; i < n; i += 1) {
          inst.setMatrixAt(i, list[i * 2]);
          col.set(list[i * 2 + 1]);
          inst.setColorAt(i, col);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        parent.add(inst);
        made += 1;
      }
      return made;
    },
  };
  return api;
}

// A rough clover / creeper blob lying flat on the ground.
function cloverBlob(api, life, x, y, z, r, count, colors) {
  const { rand } = life;
  for (let i = 0; i < count; i += 1) {
    const a = rand() * TAU, rr = Math.sqrt(rand()) * r;
    api.add(x + Math.cos(a) * rr, y + 0.014 + rand() * 0.012, z + Math.sin(a) * rr * 0.85,
      0.26 + rand() * 0.22, 1.28 + rand() * 0.2, rand() * TAU, colors[Math.floor(rand() * colors.length)], 0, 1);
  }
}

// A rosette of fronds fanning outward from one crown.
function rosette(api, life, x, y, z, s, n, colors, lean = 0.86) {
  const { rand } = life;
  const a0 = rand() * TAU;
  for (let j = 0; j < n; j += 1) {
    const a = a0 + (j / n) * TAU + (rand() - 0.5) * 0.5;
    const rr = (0.03 + rand() * 0.06) * s;
    api.add(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, s * (0.62 + rand() * 0.5),
      lean + (rand() - 0.5) * 0.45, a, colors[Math.floor(rand() * colors.length)], (rand() - 0.5) * 0.5, 1);
  }
}

// A clump of slim grass blades.
function tuft(api, life, x, y, z, r, count, colors, h = 0.34, slim = 0.3) {
  const { rand } = life;
  const a0 = rand() * TAU;
  for (let i = 0; i < count; i += 1) {
    const a = a0 + (i / count) * TAU + (rand() - 0.5) * 0.9;
    const rr = Math.sqrt(rand()) * r;
    api.add(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr * 0.85, h * (0.55 + rand() * 0.75),
      0.06 + rand() * 0.42, a + (rand() - 0.5) * 0.6, colors[Math.floor(rand() * colors.length)], (rand() - 0.5) * 0.4, slim);
  }
}

// Glowing parasol bloom: tall stalk, wide violet cup and three lit stamens.
function glowCup(life, x, z, s = 1, opts = {}) {
  const { ctx, THREE } = life;
  const y = opts.y ?? -0.06;
  const stemMat = life.mat(opts.stem ?? 0x557f52, { flat: false, roughness: 0.7 });
  const cupHex = opts.cup ?? 0x7f5fc0;
  const cupMat = life.mat(cupHex, { flat: false, roughness: 0.4, emissive: opts.glow ?? 0xc9a6ff, emissiveIntensity: opts.glowI ?? 0.5, side: THREE.DoubleSide, opacity: 0.96 });
  const glowMat = new THREE.MeshBasicMaterial({ color: opts.glow ?? 0xe6d0ff, transparent: true, opacity: 0.96, fog: false });
  const h = 1.22 * s;
  ctx.cyl(0.05 * s, 0.085 * s, h, stemMat, x, y + h / 2, z, { seg: 6, rot: [0.05, 0, -0.045] });
  // Two broad stem leaves.
  const l1 = ctx.leaf(x - 0.02 * s, y + h * 0.32, z, life.m.leafGold ?? life.m.leaf, 0.66 * s, [0, 0, 0]);
  l1.rotation.set(0.85, 0.6, 0.15, 'YXZ');
  l1.scale.x *= 1.5;
  const l2 = ctx.leaf(x + 0.02 * s, y + h * 0.5, z, life.m.leaf, 0.58 * s, [0, 0, 0]);
  l2.rotation.set(0.9, 3.5, -0.15, 'YXZ');
  l2.scale.x *= 1.5;
  const cy = y + h;
  // Cup: wide-mouthed bowl with a darker inner throat.
  ctx.cyl(0.64 * s, 0.13 * s, 0.44 * s, cupMat, x, cy + 0.2 * s, z, { seg: 14, cast: false });
  ctx.cyl(0.5 * s, 0.1 * s, 0.07 * s, life.mat(0x3f2b72, { flat: false, roughness: 0.6 }), x, cy + 0.38 * s, z, { seg: 12, cast: false });
  // Lit heart (a single bright dome; the rim petals carry the glow).
  ctx.sphere(0.22 * s, glowMat, x, cy + 0.43 * s, z, { seg: 8, scale: [1, 0.55, 1], cast: false });
  ctx.sphere(0.1 * s, glowMat, x, cy + 0.54 * s, z, { seg: 6, cast: false });
  // Five broad rim petals splayed over the lip.
  for (let i = 0; i < 5; i += 1) {
    const a = i * 1.2566 + 0.4 + (opts.seed ?? 0);
    const petal = ctx.leaf(x + Math.cos(a) * 0.46 * s, cy + 0.27 * s, z + Math.sin(a) * 0.46 * s, cupMat, 0.8 * s, [0, 0, 0]);
    petal.rotation.set(1.08, Math.PI / 2 - a, 0, 'YXZ');
    petal.scale.x *= 1.9;
  }
}

// Fallen mossy log with bracket fungi.
function mossLog(life, x, z, len, r, rotY, opts = {}) {
  const { ctx, m, rand } = life;
  const y = opts.y ?? -0.06;
  const g = ctx.group('Mossy log', x, y + r * 0.9, z);
  g.rotation.y = rotY;
  ctx.cyl(r * 0.92, r * 1.02, len, life.bark ?? m.woodDark, 0, 0, 0, { parent: g, rot: [0, 0, Math.PI / 2], seg: 9 });
  // Broken end cap.
  ctx.cyl(r * 0.7, r * 0.78, 0.06, m.wood, len / 2 + 0.01, 0, 0, { parent: g, rot: [0, 0, Math.PI / 2], seg: 9, cast: false });
  // Moss blanket and a sprig or two.
  ctx.sphere(1, m.moss, 0, r * 0.45, 0, { parent: g, scale: [len * 0.36, r * 0.42, r * 0.86], seg: 9 });
  ctx.sphere(1, m.leaf, len * 0.22, r * 0.55, r * 0.18, { parent: g, scale: [len * 0.16, r * 0.3, r * 0.5], seg: 8 });
  // Bracket fungi on the near side.
  const shelf = [m.terracotta, m.leafGold ?? m.terracotta];
  for (let i = 0; i < 3; i += 1) {
    const sx = (i - 1) * len * 0.26 + (rand() - 0.5) * 0.1;
    ctx.sphere(r * 0.5, shelf[i % 2], sx, r * 0.15 - i * 0.04, r * 0.78, { parent: g, scale: [1.5, 0.26, 0.8], rot: [0, (rand() - 0.5) * 0.4, 0], seg: 8, cast: false });
  }
  if (opts.cap) {
    life.mushroom(x + Math.cos(rotY) * (len * 0.5 + 0.25) + 0.3, z - Math.sin(rotY) * (len * 0.5 + 0.25), 1.05 + rand() * 0.3, { y, cap: opts.cap, count: 3 });
  }
  return g;
}

export default function dress(life) {
  const { ctx, m, rand } = life;
  const surf = (ctx._surfaces && ctx._surfaces[life.id]) || {};
  const pathY = 0.17;
  const groundY = -0.06;
  // The Bridle ramp climbs from the golden path at (0.2, 4.5) to the living
  // bridge's shoulder at (-0.15, -0.2). Its stone ribbon covers the
  // understory, so nothing tall grows on the tread.
  const rampX = (z) => 0.2 - 0.35 * (4.5 - z) / 4.7;
  const onBridleRamp = (x, z, pad = 0.35) => z <= 4.7 && z >= -0.4 && Math.abs(x - rampX(z)) < 1.4 + pad;
  // The bridle descent stair drops from the east deck (6.2, -0.5) to the path
  // at (6.1, 3.9) (open-world.js canopy-bridle-east-stair): nothing tall grows
  // on its tread either.
  const descentX = (z) => 6.1 + 0.1 * (3.9 - z) / 4.4;
  const onBridleDescent = (x, z, pad = 0.35) => z <= 4.2 && z >= -0.8 && Math.abs(x - descentX(z)) < 1.4 + pad;
  const onAnyBridleStair = (x, z, pad = 0.35) => onBridleRamp(x, z, pad) || onBridleDescent(x, z, pad);

  // Palette: deep jungle greens, gold path-leaf tones and the violet twilight.
  const FERNS = [0x3f7a4a, 0x5f9a52, 0x2f5f44, 0x6f9a4a, 0x7a5ea8, 0x8aa84e];
  const BIGLEAF = [0xc9b54a, 0xd9c25a, 0x7fae55, 0x9a7ac8, 0x8a7ac0, 0xb8a84e];
  const CLOVER = [0x4f8a52, 0x6aa35c, 0x3f6f4a, 0x8fae4e, 0x9a9a4e, 0x5a8a6a];
  const TUFTS = [0x6a9a4a, 0x8db254, 0x557f4a, 0xa5a84e, 0x7fae55];

  // ---- 1. Understory band (between the viaduct and the path) -------------
  // 1a. Fern rosettes hugging the ground, with a few tall arc fronds.
  const ferns = bladeField(life, { roughness: 0.86 });
  const fernSpots = [
    [-19.6, 1.6], [-18.3, 2.7], [-17.4, 2.55], [-15.2, 1.05], [-14.3, 2.6], [-13.5, 2.3], [-11.9, 1.75], [-11.2, 1.15],
    [-9.4, 2.5], [-7.2, 1.35], [-6.1, 2.25], [-5.3, 2.4], [-3.2, 1.45], [-1.5, 2.65], [0.7, 1.5], [2.5, 2.55],
    [4.7, 1.2], [5.9, 2.15], [6.5, 2.45], [8.5, 1.4], [10.6, 2.35], [12.7, 1.2], [13.9, 2.15], [14.9, 2.45],
    [16.9, 1.3], [18.8, 2.35], [19.7, 1.2], [20.6, 1.55],
    // south out-of-rect border
    [-19.7, 11.1], [-16.7, 11.85], [-13.9, 11.05], [-7.9, 11.6], [-5.3, 12.05], [-1.9, 12.15], [8.7, 11.5],
    [14.2, 11.35], [17.6, 11.0], [20.4, 11.5],
    // west / east flanks
    [-19.9, 5.2], [-20.0, 8.6], [20.3, 5.0], [20.2, 8.4],
  ];
  for (const [x, z0] of fernSpots) {
    // Fronds reach ~1.2 m, so north-band crowns stay at z <= 2.05 and the
    // border crowns at z >= 10.9; nothing solid crosses the walk edge.
    const z = z0 < 3.3 ? Math.min(z0, 2.05) : Math.max(z0, 10.9);
    if (life.inWalk(x, z, 0.5)) continue;
    if (onAnyBridleStair(x, z)) continue;
    if (!free(life, x, z, 0.5)) continue;
    const s = 0.9 + rand() * 0.6;
    rosette(ferns, life, x, groundY, z, s * 1.15, 8 + Math.floor(rand() * 4), FERNS, 0.82);
    if (rand() < 0.8) rosette(ferns, life, x + (rand() - 0.5) * 1.2, groundY, z + (rand() - 0.5) * 0.5, s * 0.78, 6, FERNS, 0.9);
    if (rand() < 0.45) rosette(ferns, life, x + (rand() - 0.5) * 1.6, groundY, z + (rand() - 0.5) * 0.35, s * 0.6, 6, FERNS, 0.98);
  }
  // Taller upright fronds rising behind the rosettes in the north band.
  for (let i = 0; i < 16; i += 1) {
    const x = -20 + i * 2.6 + (rand() - 0.5) * 1.2;
    const z = 0.65 + rand() * 0.9;
    if (Math.abs(x + 0.2) < 2.9) continue;
    rosette(ferns, life, x, groundY, z, 1.25 + rand() * 0.5, 5, [0x3f7a4a, 0x5f9a52, 0x7a5ea8, 0x2f5f44], 0.42);
  }
  ferns.done();

  // 1b. Clover and creeper carpets: the north band, the path's north lip,
  // the walkable south strip and the outer south border.
  const clover = bladeField(life, { roughness: 0.9, cell: 2.6 });
  for (let i = 0; i < 44; i += 1) {
    const x = -20.5 + rand() * 41;
    const z = 0.6 + rand() * 2.45;
    if (Math.abs(x + 0.2) < 1.6 && z < 1.9) continue;
    cloverBlob(clover, life, x, groundY, z, 0.6 + rand() * 0.75, 14, CLOVER);
  }
  // Spilling over the leaf-gold path edge.
  for (const [x, z] of [[-15.4, 3.42], [-9.6, 3.36], [-4.2, 3.45], [1.4, 3.38], [6.8, 3.44], [12.4, 3.36], [16.8, 3.42]]) {
    if (!free(life, x, z, 0.2)) continue;
    cloverBlob(clover, life, x, pathY - 0.02, z, 0.42, 8, CLOVER);
  }
  // Walkable south strip (short, flat cover only).
  for (const [x, z, r] of [[-16.6, 7.9, 0.8], [-13.4, 9.6, 0.9], [-10.2, 8.0, 0.7], [-4.6, 8.9, 0.8], [-1.9, 7.7, 0.7], [0.4, 9.8, 0.8], [8.4, 8.6, 0.8], [11.0, 9.9, 0.7], [13.9, 8.1, 0.8], [17.2, 9.0, 0.7], [6.9, 10.1, 0.6]]) {
    if (!free(life, x, z, 0.3)) continue;
    cloverBlob(clover, life, x, groundY, z, r, 15, CLOVER);
  }
  for (const [x, z, r] of [[-14.8, 7.5, 0.55], [-9.0, 7.55, 0.5], [-6.2, 8.3, 0.6], [-2.6, 8.6, 0.5], [1.9, 8.7, 0.55], [5.8, 8.8, 0.5], [8.0, 7.8, 0.55], [12.2, 8.7, 0.55], [14.6, 9.0, 0.5], [17.6, 8.2, 0.5], [-16.8, 9.6, 0.55],
    [-11.4, 7.6, 0.6], [-9.7, 8.9, 0.7], [-15.4, 9.15, 0.6], [-12.0, 10.05, 0.55], [3.3, 7.65, 0.5], [7.5, 7.6, 0.5], [11.8, 7.5, 0.5], [14.8, 7.65, 0.55], [16.4, 9.25, 0.5], [9.6, 9.95, 0.55], [7.3, 9.75, 0.5], [-17.2, 10.05, 0.5]]) {
    if (!free(life, x, z, 0.3)) continue;
    cloverBlob(clover, life, x, groundY, z, r, 13, CLOVER);
  }
  // Outer south border beneath the big trees.
  for (let i = 0; i < 12; i += 1) {
    const x = -20 + i * 3.6 + (rand() - 0.5) * 1.4;
    const z = 10.85 + rand() * 1.3;
    cloverBlob(clover, life, x, groundY, z, 0.65 + rand() * 0.65, 13, CLOVER);
  }
  clover.done();

  // 1c. Giant leaves: the iconic saffron/violet plates standing over the band.
  const bigLeaf = bladeField(life, { roughness: 0.8, cell: 3.4 });
  const giant = [
    [-19.4, 0.95, 1.9], [-15.6, 1.3, 2.2], [-12.0, 0.8, 1.7], [-8.6, 1.15, 2.1], [-5.6, 0.9, 1.8], [-3.2, 1.05, 1.6], [3.6, 1.0, 1.9],
    [6.4, 0.85, 1.7], [10.2, 1.15, 2.2], [13.2, 0.9, 1.8], [16.4, 1.25, 2.1], [19.6, 0.9, 1.9], [21.0, 1.5, 1.7],
    [-17.6, 11.2, 1.9], [-14.6, 11.7, 1.6], [-3.0, 11.4, 1.8], [8.4, 11.9, 1.9], [12.6, 11.9, 1.5], [15.8, 11.7, 1.9], [19.8, 11.3, 1.7],
  ];
  for (const [x, z, s] of giant) {
    if (onAnyBridleStair(x, z)) continue;
    const a = rand() * TAU;
    bigLeaf.add(x, groundY, z, s, 0.5 + rand() * 0.45, a, BIGLEAF[Math.floor(rand() * BIGLEAF.length)], (rand() - 0.5) * 0.4);
    if (rand() < 0.7) bigLeaf.add(x + (rand() - 0.5) * 0.5, groundY, z + (rand() - 0.5) * 0.4, s * 0.75, 0.75 + rand() * 0.4, a + 1.2 + rand() * 1.4, BIGLEAF[Math.floor(rand() * BIGLEAF.length)], (rand() - 0.5) * 0.5);
  }
  bigLeaf.done();

  // 1d. Grass tufts: tall in the north band and outer south border, short on
  // the walkable strip and along the path lips.
  // Tall tufts live in their own field (cells 1.8 m) so a chunk never mixes
  // tall blades with the short lane tufts and straddles the walk edge.
  const tallTufts = bladeField(life, { roughness: 0.95, cell: 1.8 });
  for (let i = 0; i < 74; i += 1) {
    const x = -20.4 + rand() * 40.8;
    const z = 0.55 + rand() * 2.2;
    if (Math.abs(x + 0.2) < 2.4 && z < 1.8) continue;
    tuft(tallTufts, life, x, groundY, z, 0.3 + rand() * 0.25, 6, TUFTS, 0.4 + rand() * 0.16);
  }
  for (let i = 0; i < 24; i += 1) {
    const x = -20 + rand() * 40;
    const z = 11.05 + rand() * 1.4;
    tuft(tallTufts, life, x, groundY, z, 0.3 + rand() * 0.25, 6, TUFTS, 0.4 + rand() * 0.16);
  }
  tallTufts.done();
  const tufts = bladeField(life, { roughness: 0.95, cell: 2.4 });
  // Walkable south strip: short tufts in loose patches (kept well under 0.28 m).
  for (const [x, z, r, n] of [[-15.8, 8.4, 0.7, 9], [-12.6, 7.7, 0.6, 8], [-8.6, 9.4, 0.7, 9], [-5.6, 7.8, 0.6, 8], [-2.8, 9.6, 0.7, 9], [0.9, 7.6, 0.6, 8], [7.2, 9.2, 0.7, 9], [10.6, 7.9, 0.6, 8], [13.2, 9.3, 0.7, 9], [16.2, 8.0, 0.6, 8], [15.0, 10.0, 0.5, 7], [-0.6, 8.4, 0.5, 7]]) {
    if (!free(life, x, z, 0.25)) continue;
    if (x > 1.0 && x < 6.9 && z > 7.5) continue;
    if (Math.hypot(x + 7.2, z - 8.5) < 2.0 || Math.hypot(x - 15.8, z - 9.3) < 1.15) continue;
    tuft(tufts, life, x, groundY, z, r, n + 4, TUFTS, 0.18 + rand() * 0.035);
  }
  // Path lips: a thin fringe on the leaf-gold band.
  for (let i = 0; i < 30; i += 1) {
    const x = -17 + rand() * 34;
    const z = rand() < 0.5 ? 3.45 + rand() * 0.45 : 6.95 + rand() * 0.3;
    if (Math.hypot(x + 10.5, z - 4.2) < 2.0 || Math.hypot(x + 0.2, z - 0.8) < 2.6 || Math.hypot(x - 2.7, z - 5.95) < 1.8 || Math.hypot(x - 12.1, z - 3.7) < 1.8) continue;
    tuft(tufts, life, x, pathY - 0.02, z, 0.16, 5, TUFTS, 0.11 + rand() * 0.04);
  }
  tufts.done();

  // 1e. Glowing parasol cups (violet with lit hearts, like the plate's lantern flowers).
  const cups = [
    [-18.2, 1.3, 1.0], [-12.4, 2.05, 0.85], [-8.4, 2.15, 1.05], [-4.6, 1.15, 0.8], [-2.7, 2.35, 0.95],
    [3.4, 1.15, 0.9], [7.6, 2.25, 1.05], [13.7, 1.3, 0.95], [17.8, 2.15, 1.0], [20.7, 1.15, 0.85],
    [-12.7, 11.65, 1.0], [-2.2, 11.9, 0.9], [9.6, 11.7, 1.05], [16.3, 11.3, 0.95], [21.0, 10.9, 0.85],
  ];
  let seed = 0.3;
  for (const [x, z, s] of cups) {
    if (life.inWalk(x, z, 0.6) || onAnyBridleStair(x, z)) continue;
    if (!free(life, x, z, 0.5)) continue;
    glowCup(life, x, z, s, { seed: (seed += 1.7), cup: rand() < 0.5 ? 0x7f5fc0 : 0x6a4ea8 });
  }

  // 1f. Mushroom families: rings in the band and border, tiny ones on the strip.
  for (const [x, z, cap, n, s] of [[-17.0, 2.35, 0xc9573f, 4, 1.0], [-9.9, 2.85, 0xe2b04a, 3, 0.95], [5.0, 2.8, 0xc9573f, 4, 1.0], [15.6, 2.3, 0xb85c8f, 3, 0.95], [-13.4, 11.25, 0xd9814a, 4, 1.05], [7.8, 11.35, 0xc9573f, 3, 1.0], [17.6, 11.05, 0xe2b04a, 3, 0.95]]) {
    if (onAnyBridleStair(x, z) || !free(life, x, z, 0.5)) continue;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU + rand() * 0.4;
      life.mushroom(x + Math.cos(a) * 0.42, z + Math.sin(a) * 0.3, s * (0.9 + rand() * 0.35), { y: groundY, cap, count: 1 });
    }
  }
  for (const [x, z, cap] of [[-11.6, 9.9, 0xe2b04a], [8.8, 9.75, 0xd9814a], [-15.0, 8.6, 0xd9814a], [17.2, 10.05, 0xb85c8f]]) {
    if (!free(life, x, z, 0.4)) continue;
    life.mushroom(x, z, 0.72, { y: groundY, cap, count: 2 });
  }

  // 1g. Mossy logs with bracket fungi.
  mossLog(life, -15.4, 2.05, 2.0, 0.24, 0.22, { cap: 0xc9573f });
  mossLog(life, 9.7, 2.0, 1.75, 0.21, -0.3, { cap: 0xe2b04a });
  mossLog(life, -5.0, 11.35, 1.9, 0.22, 0.12, { cap: 0xb85c8f });

  // 1h. Two warm lanterns on crooked posts; one more unlit for rhythm.
  for (const [x, z, lit, h] of [[-14.6, 2.85, true, 2.05], [4.2, 2.85, true, 2.0], [16.0, 2.75, false, 1.95], [-6.6, 11.9, false, 1.85]]) {
    if (life.inWalk(x, z, 0.4) || onAnyBridleStair(x, z) || !free(life, x, z, 0.5)) continue;
    ctx.cyl(0.06, 0.1, h, surf.timber ?? m.woodDark, x, groundY + h / 2, z, { seg: 6, rot: [0.04, 0, 0.05] });
    ctx.cyl(0.09, 0.13, 0.12, m.stoneDark, x, groundY + 0.06, z, { seg: 7 });
    life.lantern(x, z, { y: groundY + h - 0.05, color: 0xffd27a, light: lit, intensity: 1.25, distance: 7.5, height: 0.0, base: false });
  }

  // ---- 2. Low shrub line along the north lip of the path -----------------
  for (const [x, z, s, berries] of [[-19.2, 2.45, 0.7, null], [-16.2, 2.5, 0.6, 0xffc94a], [-12.6, 2.45, 0.62, null], [-6.9, 2.5, 0.68, 0xff9a7a], [-2.9, 2.5, 0.6, null], [0.9, 2.45, 0.64, 0xffc94a], [4.4, 2.5, 0.62, null], [8.9, 2.5, 0.68, 0xffc94a], [12.2, 2.45, 0.6, null], [15.4, 2.5, 0.66, 0xff9a7a], [18.4, 2.45, 0.62, null], [21.0, 2.4, 0.6, 0xffc94a]]) {
    if (life.inWalk(x, z, 0.95) || onAnyBridleStair(x, z) || !free(life, x, z, 0.5)) continue;
    life.bush(x, z, s, { y: groundY, berries, materials: [m.leaf, m.moss, m.leafGold ?? m.leaf] });
  }
  // Creeping vines spilling off the south edge of the raised viaduct (deck top
  // 2.2) down into the band, ending near the rill.
  for (const [x, len] of [[-16.6, 2.3], [-13.2, 2.0], [-9.6, 2.45], [7.4, 2.15], [10.8, 2.5], [14.4, 2.05], [16.8, 2.35]]) {
    if (Math.abs(x + 0.2) < 2.2) continue;
    const top = [x, 2.26, 0.42];
    const mid = [x + 0.18, 2.26 - len * 0.5, 0.55 + len * 0.2];
    const low = [x + 0.3, 2.26 - len, 0.64 + len * 0.32];
    ctx.tube([top, mid, low], 0.028, m.moss, { segments: 10, radial: 5, cast: false });
    for (let j = 0; j < 4; j += 1) {
      const k = 0.25 + j * 0.22;
      const lx = x + 0.1 + k * 0.22, ly = 2.24 - k * len, lz = 0.5 + k * len * 0.28;
      const lf = ctx.leaf(lx, ly, lz, j % 2 ? m.leaf : (m.leafGold ?? m.leaf), 0.42 + rand() * 0.2, [0, 0, 0]);
      lf.rotation.set(0.5 + (rand() - 0.5) * 0.5, (j % 2 ? 0.5 : -0.7) + rand() * 0.5, 0.5, 'YXZ');
    }
  }

  // Low shrub hedge along the south border (lean blobs: 3 spheres + 2 leaves each).
  for (const [x0, x1, z, berries] of [[-18.6, -7.6, 11.12, 0xffc94a], [-2.6, 8.4, 11.22, null], [8.9, 18.6, 11.12, 0xff9a7a]]) {
    const n = Math.max(2, Math.round((x1 - x0) / 1.9));
    for (let i = 0; i < n; i += 1) {
      const x = x0 + (x1 - x0) * (i / (n - 1)) + (rand() - 0.5) * 0.3;
      const zz = z + (rand() - 0.5) * 0.2;
      if (life.inWalk(x, zz, 0.9) || !free(life, x, zz, 0.4)) continue;
      life.bush(x, zz, 0.68 + rand() * 0.14, { y: groundY, berries: berries ?? [0xff9a7a, 0xffc94a][i % 2], blobs: 3, leaves: 2 });
    }
  }

  // ---- 2b. Big rounded shrubs and ferns framing the outer border ----------
  for (const [x, z, s, berries] of [[-18.8, 11.55, 1.0, 0xffc94a], [-10.4, 11.95, 1.1, null], [-7.2, 11.2, 0.85, 0xff9a7a], [9.2, 11.95, 1.05, null], [13.9, 11.7, 0.95, 0xffc94a], [16.9, 11.55, 0.85, null], [20.6, 11.3, 1.0, 0xffc94a], [-20.6, 2.6, 0.95, null], [20.9, 2.5, 1.0, 0xff9a7a]]) {
    if (life.inWalk(x, z, 0.7) || !free(life, x, z, 0.6)) continue;
    life.bush(x, z, s, { y: groundY, berries, materials: [m.leaf, m.moss, m.leafGold ?? m.leaf] });
    if (rand() < 0.7) life.fern(x + (rand() - 0.5) * 1.2, z + (rand() - 0.5) * 0.5, 1.3 + rand() * 0.6, { y: groundY, materials: [m.leaf, m.moss] });
  }

  // Worn earth: soft trails pressed through the south strip to the refuge and the undergrowth.
  for (const [x, z, rx, rz] of [[0.1, 7.95, 0.75, 0.5], [1.3, 8.65, 0.8, 0.55], [2.3, 9.25, 0.75, 0.5], [12.4, 7.9, 0.7, 0.5], [13.6, 8.45, 0.75, 0.5], [14.7, 8.95, 0.65, 0.45], [-8.4, 7.8, 0.7, 0.45], [-7.5, 8.3, 0.65, 0.45]]) {
    life.patch(x, z, rx, rz, { y: groundY, color: 0xc2a468, opacity: 0.34, blobs: 2 });
  }

  // ---- 2c. Fourth-pass canopy dressing -----------------------------------
  // Hanging liana curtains with glow bells, a giant background parasol grove,
  // a glowwater rill in the north understory, tall glowcap mushrooms, shelf
  // fungi on the great trunk, slanted sun shafts and a few more residents.
  // Every group is visual only (noBlocker) and hangs clear of the walk lanes.
  const { THREE } = life;

  // 2c-i. Hanging lianas: vines drop from the leaf ceiling and carry bells.
  {
    const lianas = ctx.group('Canopy hanging lianas');
    lianas.userData.noBlocker = true;
    const vines = [
      [-18.6, 0.6, 8.3, 4.5, 0], [-15.2, 1.4, 7.7, 3.3, 1], [-11.8, 0.3, 8.5, 4.8, 2], [-7.9, 1.1, 8.0, 3.7, 0],
      [-3.6, 0.5, 8.6, 4.3, 1], [1.6, 0.9, 8.2, 3.9, 0], [6.4, 0.4, 7.9, 4.5, 2], [10.7, 1.2, 8.6, 4.1, 1],
      [14.5, 0.5, 8.0, 3.5, 0], [18.9, 0.9, 8.4, 4.7, 2], [-12.6, 10.9, 7.9, 3.2, 1], [-5.9, 11.7, 8.2, 4.0, 0],
      [3.4, 10.8, 8.4, 4.2, 2], [10.6, 11.3, 8.0, 3.4, 1], [16.2, 11.7, 8.3, 4.1, 0], [20.4, 10.7, 7.7, 3.1, 2],
    ];
    const vineMats = [m.moss, m.leafViolet, m.leafGold ?? m.leaf];
    const hangLeaves = bladeField(life, { roughness: 0.86, cell: 4.0 });
    const bellMats = [
      life.mat(0xb48cff, { flat: false, roughness: 0.5, emissive: 0x6a3fd0, emissiveIntensity: 0.6, side: THREE.DoubleSide }),
      life.mat(0xffc978, { flat: false, roughness: 0.5, emissive: 0xc08422, emissiveIntensity: 0.55, side: THREE.DoubleSide }),
      life.mat(0xffa8d0, { flat: false, roughness: 0.5, emissive: 0xc05a8a, emissiveIntensity: 0.55, side: THREE.DoubleSide }),
    ];
    const beadMats = [0xffe2a0, 0xd8b8ff, 0xffc978].map((c) => new THREE.MeshBasicMaterial({ color: c }));
    const swings = [];
    let bi = 0;
    for (const [x, z, topY, len, kind] of vines) {
      const g = ctx.group('Hanging liana', x, topY, z, lianas);
      const sway = (rand() - 0.5) * 0.7;
      ctx.tube([[0, 0.25, 0], [sway * 0.25, -len * 0.32, 0.08], [sway * 0.7, -len * 0.66, -0.06], [sway, -len, 0.04]],
        0.034 + rand() * 0.02, vineMats[kind], { parent: g, segments: 14, radial: 5, cast: false });
      for (let j = 0; j < 4; j += 1) {
        const k = 0.25 + j * 0.21;
        hangLeaves.add(x + sway * k + (rand() - 0.5) * 0.24, topY - len * k, z + (rand() - 0.5) * 0.2, 0.5 + rand() * 0.25,
          Math.PI - 0.35 + rand() * 0.5, rand() * TAU, BIGLEAF[Math.floor(rand() * BIGLEAF.length)], (rand() - 0.5) * 0.5, 1);
      }
      const nb = 2 + Math.floor(rand() * 2);
      for (let j = 0; j < nb; j += 1) {
        const k = 0.36 + (j / Math.max(1, nb - 1)) * 0.56;
        const bx = sway * k + (rand() - 0.5) * 0.08, by = -len * k - 0.05, bz = (rand() - 0.5) * 0.08;
        const bs = 0.85 + rand() * 0.4;
        ctx.cone(0.1 * bs, 0.24 * bs, bellMats[bi % 3], bx, by, bz, { parent: g, seg: 7, cast: false });
        ctx.sphere(0.05 * bs, beadMats[bi % 3], bx, by - 0.15 * bs, bz, { parent: g, seg: 6, cast: false });
        bi += 1;
      }
      swings.push({ g, ph: rand() * TAU, amp: 0.022 + rand() * 0.02 });
    }
    hangLeaves.done(lianas);
    life.animate((t) => {
      for (const s2 of swings) {
        s2.g.rotation.z = Math.sin(t * 0.42 + s2.ph) * s2.amp;
        s2.g.rotation.x = Math.cos(t * 0.31 + s2.ph * 1.3) * s2.amp * 0.7;
      }
    });
  }

  // 2c-ii. Giant violet parasol lilies rising behind the viaduct and fence.
  {
    const grove = ctx.group('Canopy parasol grove');
    grove.userData.noBlocker = true;
    const stemMat = life.mat(0x4f7a4e, { flat: false, roughness: 0.72 });
    const capViolet = life.mat(0x7a58c4, { flat: false, roughness: 0.5, emissive: 0x5a36b0, emissiveIntensity: 0.34, side: THREE.DoubleSide, opacity: 0.96 });
    const capPale = life.mat(0xa88ae0, { flat: false, roughness: 0.48, emissive: 0x6a4ac0, emissiveIntensity: 0.38, side: THREE.DoubleSide, opacity: 0.95 });
    const capGold = life.mat(0xd9b24a, { flat: false, roughness: 0.5, emissive: 0x9a6a12, emissiveIntensity: 0.3, side: THREE.DoubleSide, opacity: 0.96 });
    const heartMat = new THREE.MeshBasicMaterial({ color: 0xf2e2ff });
    const swayers = [];
    const parasol = (x, z, s, capMat, gold) => {
      const g = ctx.group('Giant parasol', x, groundY, z, grove);
      const h = (4.1 + rand() * 0.9) * s;
      ctx.tube([[0, 0, 0], [0.16 * s, h * 0.36, 0.1 * s], [-0.12 * s, h * 0.72, 0.2 * s], [0.04 * s, h, 0.05 * s]], 0.13 * s, stemMat,
        { parent: g, segments: 16, radial: 7, cast: false });
      const head = ctx.group('Parasol head', 0, h, 0, g);
      ctx.sphere(1, capMat, 0, 0.1 * s, 0, { parent: head, scale: [1.95 * s, 0.72 * s, 1.95 * s], seg: 14 });
      ctx.cyl(1.5 * s, 0.32 * s, 0.3 * s, capMat, 0, -0.06 * s, 0, { parent: head, seg: 14, cast: false });
      for (let i = 0; i < 6; i += 1) {
        const a = i * TAU / 6 + 0.35;
        const petal = ctx.leaf(0, 0, 0, capMat, 1.35 * s, [0, 0, 0], head);
        petal.position.set(Math.cos(a) * 1.2 * s, -0.1 * s, Math.sin(a) * 1.2 * s);
        petal.rotation.set(1.22 + (rand() - 0.5) * 0.2, Math.PI / 2 - a, 0, 'YXZ');
        petal.scale.x *= 2.2;
      }
      for (let i = 0; i < 4; i += 1) {
        const a = i * TAU / 4 + 0.5;
        ctx.sphere(0.14 * s, heartMat, Math.cos(a) * 0.62 * s, -0.2 * s, Math.sin(a) * 0.62 * s, { parent: head, seg: 8, cast: false });
        ctx.sphere(0.07 * s, gold ? capGold : capPale, Math.cos(a) * 0.62 * s, -0.44 * s + (i % 2) * 0.12 * s, Math.sin(a) * 0.62 * s,
          { parent: head, seg: 6, cast: false, scale: [1, 1.5, 1] });
      }
      ctx.torus(0.34 * s, 0.06 * s, m.brass, 0, 0.02 * s, 0, { parent: head, rot: [Math.PI / 2, 0, 0], cast: false });
      // Top ridges, rim frill and a pale boss so the dome reads as a ribbed
      // flower from the high camera instead of a plain cap.
      const ridge = gold ? life.mat(0xf2d98a, { flat: false, roughness: 0.5, emissive: 0xa07a28, emissiveIntensity: 0.34 }) : capPale;
      for (let i = 0; i < 6; i += 1) {
        const a = i * TAU / 6 + 0.35;
        ctx.sphere(1, ridge, Math.cos(a) * 0.86 * s, 0.64 * s, Math.sin(a) * 0.86 * s, { parent: head, scale: [1.02 * s, 0.16 * s, 0.42 * s], rot: [0.18, -a, 0], seg: 9, cast: false });
      }
      ctx.sphere(0.32 * s, ridge, 0, 0.8 * s, 0, { parent: head, scale: [1, 0.5, 1], seg: 10, cast: false });
      ctx.torus(1.93 * s, 0.07 * s, capMat, 0, 0.08 * s, 0, { parent: head, rot: [Math.PI / 2, 0, 0], seg: 18, cast: false });
      swayers.push({ head, ph: rand() * TAU, amp: 0.03 + rand() * 0.02 });
      return g;
    };
    // Background only: grown in the north understory behind the path (z < 2.6,
    // outside the walk band), with two taller ones back behind the viaduct for
    // depth. Never between the camera and the path.
    // The four parasols that stood in front of the gap and the east deck step
    // back behind the raised viaduct (for depth) so the bridle, its broken
    // ends and the keeper walking the east deck read from the golden path.
    for (const [x, z, s, gold] of [[-16.4, 0.5, 1.12, false], [-11.2, 1.1, 1.2, false], [-7.2, 0.35, 1.16, true], [8.8, -4.4, 1.22, false], [15.2, -4.8, 1.18, false], [19.4, 2.4, 1.12, false], [-14.6, -3.8, 1.34, false], [7.4, -4.0, 1.38, true]]) {
      parasol(x, z, s, gold ? capGold : (rand() < 0.55 ? capViolet : capPale), gold);
    }
    life.animate((t) => {
      for (const s2 of swayers) {
        s2.head.rotation.z = Math.sin(t * 0.26 + s2.ph) * s2.amp;
        s2.head.rotation.x = Math.cos(t * 0.21 + s2.ph) * s2.amp * 0.7;
      }
    });
  }

  // 2c-iii. Glowwater rill winding through the north understory, with lily pads.
  {
    const rill = ctx.group('Canopy glowwater rill');
    rill.userData.noBlocker = true;
    const rillMat = life.mat(0x7fd0e8, { opacity: 0.6, flat: false, roughness: 0.14, metalness: 0.05, polygonOffset: true, depthWrite: false, emissive: 0x3f9ecc, emissiveIntensity: 0.6 });
    const rillCore = life.mat(0xd8f6ff, { opacity: 0.5, flat: false, roughness: 0.12, polygonOffset: true, depthWrite: false, emissive: 0x9ae6ff, emissiveIntensity: 0.8 });
    const streamZ = (x) => 1.42 + Math.sin(x * 0.33 + 0.5) * 0.38;
    const damp = [];
    for (let x = -19.2; x <= 19.8; x += 2.2) {
      const z = streamZ(x);
      if (!free(life, x, z, 0.3)) continue;
      life.disc(x, groundY + 0.03, z, 1.45, 0.42, rillMat, { parent: rill, seg: 14 });
      life.disc(x + 0.25, groundY + 0.036, z + 0.03, 0.86, 0.2, rillCore, { parent: rill, seg: 12 });
      damp.push(x);
    }
    // Bank stones.
    const stoneGeo = new THREE.IcosahedronGeometry(0.12, 0);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true });
    const stoneSpots = [];
    for (let x = -19; x <= 19.5; x += 1.3) {
      const z = streamZ(x);
      if (!free(life, x, z, 0.2)) continue;
      stoneSpots.push([x + (rand() - 0.5) * 0.4, z - 0.5 - rand() * 0.18, 0.6 + rand() * 0.7]);
      stoneSpots.push([x + (rand() - 0.5) * 0.4, z + 0.5 + rand() * 0.18, 0.55 + rand() * 0.65]);
    }
    const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneSpots.length);
    stones.name = 'Rill bank stones';
    stones.castShadow = false;
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    const stoneTones = [0x6d7a6a, 0x8a9484, 0x5f7a72, 0x7a8468];
    stoneSpots.forEach(([sx, sz, ss], i) => {
      dummy.position.set(sx, groundY + 0.1 * ss, sz);
      dummy.rotation.set(rand() * 0.4, rand() * TAU, rand() * 0.3);
      dummy.scale.set(ss * (1 + rand() * 0.4), ss * 0.62, ss * 0.9);
      dummy.updateMatrix();
      stones.setMatrixAt(i, dummy.matrix);
      stones.setColorAt(i, col.setHex(stoneTones[i % 4]).offsetHSL(0, 0, (rand() - 0.5) * 0.06));
    });
    stones.instanceMatrix.needsUpdate = true; if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
    rill.add(stones);
    // Lily pads and glowing buds.
    const padGeo = new THREE.CircleGeometry(1, 10);
    const padMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const padSpots = [];
    for (let i = 0; i < 26; i += 1) {
      const x = -18 + rand() * 37.5, z = streamZ(x) + (rand() - 0.5) * 0.44;
      if (!free(life, x, z, 0.15)) continue;
      padSpots.push([x, z, 0.16 + rand() * 0.1, rand() * TAU, rand() < 0.38]);
    }
    const pads = new THREE.InstancedMesh(padGeo, padMat, padSpots.length);
    pads.name = 'Rill lily pads';
    pads.castShadow = false;
    const padTones = [0x4f9a6a, 0x6ab07a, 0x3f7f66, 0x7aa86a];
    let buds = 0;
    padSpots.forEach(([px, pz, s2, rot, hasBud], i) => {
      dummy.position.set(px, groundY + 0.05, pz);
      dummy.rotation.set(-Math.PI / 2, 0, rot);
      dummy.scale.set(s2, s2 * 0.86, 1);
      dummy.updateMatrix();
      pads.setMatrixAt(i, dummy.matrix);
      pads.setColorAt(i, col.setHex(padTones[i % 4]).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.06));
      if (hasBud) buds += 1;
    });
    pads.instanceMatrix.needsUpdate = true; if (pads.instanceColor) pads.instanceColor.needsUpdate = true;
    rill.add(pads);
    const budMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const budGeo = new THREE.IcosahedronGeometry(0.07, 0);
    const budsMesh = new THREE.InstancedMesh(budGeo, budMat, Math.max(1, buds));
    budsMesh.name = 'Rill lily buds';
    let bIdx = 0;
    const budCols = [0xffd6f0, 0xd8b8ff, 0xffe6a8];
    padSpots.forEach(([px, pz, s2, rot, hasBud]) => {
      if (!hasBud || bIdx >= budsMesh.count) return;
      dummy.position.set(px + 0.04, groundY + 0.08, pz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(0.75 + rand() * 0.5);
      dummy.updateMatrix();
      budsMesh.setMatrixAt(bIdx, dummy.matrix);
      budsMesh.setColorAt(bIdx, col.setHex(budCols[bIdx % 3]));
      bIdx += 1;
    });
    budsMesh.count = bIdx;
    budsMesh.instanceMatrix.needsUpdate = true; if (budsMesh.instanceColor) budsMesh.instanceColor.needsUpdate = true;
    rill.add(budsMesh);
    // Reeds at the banks.
    for (const x of [-16.8, -12.4, -6.6, 3.2, 8.8, 13.6, 18.4]) {
      const z = streamZ(x) + 0.62;
      if (!free(life, x, z, 0.2)) continue;
      life.reed(x, z, 0.55, { y: groundY, parent: rill, materials: [m.leaf, m.leafGold ?? m.leaf] });
    }
    // Slow ripple rings drifting down the rill.
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0, depthWrite: false });
    const rings = [];
    for (const x of damp) {
      for (let i = 0; i < 1; i += 1) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 4, 18), ringMat.clone());
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x + (rand() - 0.5) * 0.8, groundY + 0.04, streamZ(x) + (rand() - 0.5) * 0.2);
        rill.add(ring);
        rings.push({ ring, ph: rand() });
      }
    }
    life.animate((t) => {
      for (const { ring, ph } of rings) {
        const k = ((t * 0.26 + ph) % 1 + 1) % 1;
        const s2 = 0.16 + k * 0.5;
        ring.scale.set(s2, s2 * 0.5, 1);
        ring.material.opacity = 0.5 * (1 - k) * Math.min(1, k * 6);
      }
    });
  }

  // 2c-iv. Tall glowcap mushrooms, lamp-bright in the understory and border.
  {
    const caps = ctx.group('Canopy glowcap grove');
    caps.userData.noBlocker = true;
    const capMats = [
      life.mat(0x6fe6d8, { flat: false, roughness: 0.42, emissive: 0x2fb8a8, emissiveIntensity: 0.8, opacity: 0.95 }),
      life.mat(0xb48cff, { flat: false, roughness: 0.42, emissive: 0x6a3fd0, emissiveIntensity: 0.75, opacity: 0.95 }),
      life.mat(0xffd27a, { flat: false, roughness: 0.42, emissive: 0xd08a20, emissiveIntensity: 0.75, opacity: 0.95 }),
    ];
    const stalkMat = life.mat(0xe9e2d0, { flat: false, roughness: 0.8 });
    const poolMat = life.mat(0x9ff0e0, { opacity: 0.18, flat: false, depthWrite: false, emissive: 0x5fd6c8, emissiveIntensity: 0.6, polygonOffset: true });
    const spots = [
      [-18.2, 1.8, 1.5], [-13.0, 0.6, 1.2], [-8.6, 0.7, 1.7], [-3.9, 2.15, 1.15], [2.6, 0.5, 1.45],
      [8.9, 2.1, 1.6], [12.8, 0.6, 1.25], [17.6, 2.0, 1.55], [20.4, 0.8, 1.2],
      [-15.8, 11.7, 1.3], [-6.4, 11.9, 1.45], [0.8, 12.1, 1.2], [6.9, 11.8, 1.5], [14.6, 12.0, 1.3], [20.0, 11.6, 1.35],
    ];
    let ci = 0;
    for (const [x, z, s2] of spots) {
      if (onAnyBridleStair(x, z)) continue;
      if (!free(life, x, z, 0.5)) continue;
      const capMat = capMats[ci % 3]; ci += 1;
      const h = 0.8 * s2 + rand() * 0.4 * s2;
      ctx.cyl(0.05 * s2, 0.09 * s2, h, stalkMat, x, groundY + h / 2, z, { parent: caps, seg: 6, rot: [(rand() - 0.5) * 0.16, 0, (rand() - 0.5) * 0.16], cast: false });
      ctx.sphere(0.36 * s2, capMat, x, groundY + h + 0.04 * s2, z, { parent: caps, scale: [1, 0.55, 1], seg: 10, cast: false });
      ctx.torus(0.28 * s2, 0.03 * s2, capMat, x, groundY + h - 0.02 * s2, z, { parent: caps, rot: [Math.PI / 2, 0, 0], cast: false });
      life.disc(x, groundY + 0.02, z, 0.8 * s2, 0.55 * s2, poolMat, { parent: caps, receive: false });
    }
  }

  // 2c-v. Shelf fungi climbing the great trunk by the viaduct.
  {
    const shelf = ctx.group('Canopy trunk fungi');
    shelf.userData.noBlocker = true;
    const shelfMats = [m.terracotta, life.mat(0xffc85e, { flat: false, roughness: 0.62, emissive: 0x8a5a12, emissiveIntensity: 0.35 }), life.mat(0xb48cff, { flat: false, roughness: 0.62, emissive: 0x5a3ac0, emissiveIntensity: 0.35 })];
    const fungi = [[-16.2, 1.1, -1.15], [-16.35, 1.65, -1.22], [-16.3, 2.2, -1.25], [-16.05, 2.8, -1.25], [-15.6, 3.35, -1.3], [-15.0, 3.9, -1.35], [-14.3, 4.45, -1.4], [-13.6, 5.2, -1.45]];
    fungi.forEach(([x, y, z], i) => {
      ctx.sphere(0.24 + (i % 3) * 0.05, shelfMats[i % 3], x, y, z, { parent: shelf, scale: [1.9, 0.26, 0.9], rot: [0, 0.35 + (i % 2) * 0.4, (rand() - 0.5) * 0.2], seg: 9, cast: false });
      if (i % 3 === 0) ctx.sphere(0.06, life.mat(0xffe6a8, { flat: false, emissive: 0xffc060, emissiveIntensity: 1.4 }), x + 0.2, y + 0.12, z + 0.1, { parent: shelf, seg: 6, cast: false });
    });
  }

  // 2c-vi. Slanted golden sun shafts falling through the leaf ceiling.
  {
    const shafts = ctx.group('Canopy sun shafts');
    shafts.userData.noBlocker = true;
    const shaftMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const beams = [];
    for (const [x, z, w, ph] of [[-15.2, 1.4, 2.4, 0.4], [-9.4, 0.6, 2.8, 1.9], [-2.6, 1.8, 2.2, 3.1], [4.2, 0.9, 2.6, 4.4], [10.8, 1.7, 2.4, 5.2], [16.4, 0.7, 2.2, 0.9], [0.4, 9.8, 2.0, 2.6], [12.4, 10.6, 2.0, 3.9]]) {
      const mm = shaftMat.clone();
      const mesh = ctx.plane(w, 10.5, mm, x, 5.0, z, { parent: shafts, rot: [-0.34, 0, 0.38], cast: false, receive: false });
      mesh.renderOrder = 3;
      beams.push({ mesh, mm, base: 0.055 + rand() * 0.035, ph });
    }
    life.animate((t) => {
      for (const b of beams) b.mm.opacity = b.base * (0.74 + 0.26 * Math.sin(t * 0.24 + b.ph));
    });
  }

  // 2c-vii. More residents: leaf-turners, extra moths and beetles.
  for (const [x, y, z, range, ph, id] of [[-13.2, 2.7, 5.0, 1.5, 0.4, 'turnleafA'], [2.6, 3.1, 7.0, 1.9, 1.7, 'turnleafB'], [12.4, 2.9, 8.8, 1.5, 3.2, 'turnleafC']]) {
    const c = createCreature('turnleaf', { materials: m });
    c.position.set(x, y, z);
    c.scale.setScalar(0.85);
    c.userData.noBlocker = true;
    ctx.addActor(id, c, (t) => {
      c.userData.animate(t);
      c.position.x = x + Math.sin(t * 0.36 + ph) * range;
      c.position.y = y + Math.sin(t * 0.7 + ph * 1.7) * 0.32;
      c.position.z = z + Math.cos(t * 0.29 + ph) * 0.7;
    });
  }
  for (const [x, y, z, id] of [[8.4, 2.7, 4.4, 'mothB'], [-4.6, 2.3, 10.4, 'mothC']]) {
    const c = createCreature('moth', { materials: m });
    c.position.set(x, y, z);
    // Moths hover low enough to trip the decor-collider height test; they are
    // airborne set dressing, never an obstacle.
    c.userData.noBlocker = true;
    ctx.addActor(id, c);
  }
  for (const [x, z, id] of [[-12.6, 3.72, 'beetleB'], [14.9, 4.1, 'beetleC']]) {
    const c = createCreature('beetle', { materials: m });
    c.position.set(x, 0.2, z);
    c.scale.setScalar(0.62);
    c.userData.noBlocker = true;
    ctx.addActor(id, c);
  }

  // 2c-viii. Little painted leaf markers on stakes dress the path lips.
  {
    const marks = ctx.group('Canopy trail markers');
    marks.userData.noBlocker = true;
    const paint = life.mat(0xf2d98a, { flat: false, roughness: 0.7, emissive: 0x8a6a20, emissiveIntensity: 0.22 });
    for (const [x, z, ry] of [[-16.0, 3.52, 0.2], [-2.25, 3.56, -0.15], [8.6, 3.55, 0.1], [18.2, 3.55, -0.25], [5.2, 6.98, 0.3]]) {
      if (!free(life, x, z, 0.25)) continue;
      ctx.cyl(0.045, 0.06, 0.86, surf.timber ?? m.woodDark, x, 0.15 + 0.43, z, { parent: marks, seg: 6, rot: [0.04, 0, (rand() - 0.5) * 0.1] });
      ctx.box(0.34, 0.22, 0.05, surf.timber ?? m.wood, x + 0.1, 0.15 + 0.78, z, { parent: marks, rot: [0, ry, -0.12] });
      ctx.leaf(x + 0.1, 0.15 + 0.75, z + 0.035, paint, 0.42, [0, 0, 0], marks);
    }
  }

  // ---- 3. Base recipe: flat ground paint, blooms, petals, puddles, air ----
  commonLife(life, {
    walkY: pathY, groundY,
    grass: TUFTS,
    flowerColors: [0xffd166, 0xffe9a8, 0xffb7c8, 0xf08a5a, 0xfff4d0],
    petalColors: [0xffc94a, 0xffdf8a, 0xf0a84a, 0xffe6b0],
    moss: [
      { x: -13.5, z: 1.9, rx: 2.4, rz: 0.9, color: 0x4e7a3a, opacity: 0.42 },
      { x: 1.5, z: 2.3, rx: 2.2, rz: 0.8, color: 0x4e7a3a, opacity: 0.4 },
      { x: 11.0, z: 1.8, rx: 2.6, rz: 0.9, color: 0x4e7a3a, opacity: 0.42 },
      { x: -12.5, z: 8.6, rx: 2.6, rz: 1.1, color: 0x4e7a3a, opacity: 0.42 },
      { x: -1.0, z: 8.9, rx: 2.4, rz: 1.0, color: 0x4e7a3a, opacity: 0.38 },
      { x: 9.8, z: 8.9, rx: 2.6, rz: 1.0, color: 0x4e7a3a, opacity: 0.42 },
      { x: 15.6, z: 7.4, rx: 1.8, rz: 0.8, color: 0x4e7a3a, opacity: 0.4 },
      { x: -8.0, z: 11.3, rx: 3.0, rz: 0.8, color: 0x4e7a3a, opacity: 0.42 },
      { x: 4.0, z: 11.8, rx: 2.6, rz: 0.7, color: 0x4e7a3a, opacity: 0.4 },
    ],
    flowers: [
      // Walkable strip: knee-high blooms only.
      { x: -13.8, z: 8.25, r: 1.25, n: 14, y: groundY, height: 0.19 },
      { x: -10.6, z: 9.9, r: 1.0, n: 10, y: groundY, height: 0.18 },
      { x: -3.4, z: 8.2, r: 1.15, n: 12, y: groundY, height: 0.19 },
      { x: 0.6, z: 9.35, r: 1.0, n: 10, y: groundY, height: 0.18 },
      { x: 9.6, z: 8.4, r: 1.2, n: 13, y: groundY, height: 0.19 },
      { x: 12.9, z: 9.55, r: 1.0, n: 10, y: groundY, height: 0.18 },
      { x: 16.9, z: 8.15, r: 0.95, n: 9, y: groundY, height: 0.18, exclude: (x, z) => Math.hypot(x - 15.8, z - 9.3) < 1.15 },
      { x: -15.6, z: 5.0, r: 0.5, n: 5, y: pathY - 0.02, height: 0.14 },
      { x: 13.8, z: 4.2, r: 0.5, n: 5, y: pathY - 0.02, height: 0.14 },
      // Outer border banks.
      { x: -11.6, z: 11.45, r: 1.4, n: 15, y: groundY, height: 0.3 },
      { x: -4.6, z: 11.95, r: 1.2, n: 12, y: groundY, height: 0.3 },
      { x: 10.6, z: 11.6, r: 1.35, n: 14, y: groundY, height: 0.3 },
      { x: 15.6, z: 11.3, r: 1.1, n: 11, y: groundY, height: 0.3 },
      { x: -17.2, z: 1.9, r: 1.1, n: 10, y: groundY, height: 0.28 },
      { x: 9.0, z: 2.35, r: 0.9, n: 9, y: groundY, height: 0.26 },
      { x: -9.3, z: 8.2, r: 0.9, n: 9, y: groundY, height: 0.18 },
      { x: 11.8, z: 8.3, r: 0.9, n: 10, y: groundY, height: 0.18 },
      { x: 16.7, z: 9.9, r: 0.7, n: 8, y: groundY, height: 0.17, exclude: (x, z) => Math.hypot(x - 15.8, z - 9.3) < 1.15 },
      { x: -15.8, z: 9.9, r: 0.85, n: 9, y: groundY, height: 0.18 },
    ],
    petals: [
      { x: -8, z: 5.3, r: 3.2, n: 24, y: pathY, size: 0.085 },
      { x: 6, z: 5.1, r: 3.0, n: 22, y: pathY, size: 0.085 },
      { x: 15, z: 5.6, r: 2.0, n: 12, y: pathY, size: 0.085 },
      { x: -11.5, z: 8.9, r: 2.2, n: 16, y: groundY, size: 0.08 },
      { x: 11.5, z: 8.8, r: 2.2, n: 16, y: groundY, size: 0.08 },
      { x: 2.0, z: 2.2, r: 2.6, n: 18, y: groundY, size: 0.085 },
      { x: -13.0, z: 2.2, r: 2.4, n: 16, y: groundY, size: 0.085 },
    ],
    puddles: [
      { x: -4.5, z: 4.0, rx: 0.6, rz: 0.3, y: pathY, color: 0xb9e2c8, opacity: 0.42 },
      { x: 8.2, z: 6.4, rx: 0.55, rz: 0.28, y: pathY, color: 0xb9e2c8, opacity: 0.42 },
      { x: -13.2, z: 6.3, rx: 0.5, rz: 0.26, y: pathY, color: 0xd9d28a, opacity: 0.42 },
      { x: 14.6, z: 5.2, rx: 0.5, rz: 0.24, y: pathY, color: 0xd9d28a, opacity: 0.4 },
    ],
    pebbles: [{ x: -14.2, z: 8.6, r: 1.2, n: 6, y: groundY, color: 0x9a9384 }, { x: 12.0, z: 1.6, r: 1.0, n: 5, y: groundY, color: 0x9a9384 }, { x: 4.6, z: 10.0, r: 0.9, n: 5, y: groundY, color: 0x9a9384 }],
    air: {
      clouds: { n: 4, opacity: 0.12, size: 8, speed: 0.3, color: 0x1c2a14 },
      butterflies: { box: { minX: -15, maxX: 15, minZ: 3.5, maxZ: 10.0 }, n: 11, colors: [0xffd166, 0xff9fb8, 0xfff0b8, 0xf08a5a, 0xc8a6ff], y: 0.95, scale: 1.05 },
      drifters: { box: { minX: -19, maxX: 19, minZ: 0.5, maxZ: 11.5 }, n: 30, colors: [0xffc94a, 0xffdf8a, 0xf0a84a, 0xffe6b0, 0xd9a8ff], y: groundY + 0.5, h: 3.8, size: 0.085, speed: 0.42, fall: 0.26 },
      birds: { n: 3, z: -13, y: 7.6, color: 0x3a3320, speed: 1.0, scale: 1.05 },
      glows: [
        { x: -12, z: 1.9, n: 14, color: 0xffe08a, rx: 4.5, rz: 1.1, y: groundY + 0.5, h: 1.8, size: 0.05 },
        { x: 6, z: 1.7, n: 14, color: 0xffe08a, rx: 4.5, rz: 1.1, y: groundY + 0.5, h: 1.8, size: 0.05 },
        { x: -8, z: 11.1, n: 12, color: 0xd9b4ff, rx: 4.5, rz: 0.9, y: groundY + 0.5, h: 1.8, size: 0.05 },
        { x: 12, z: 11.0, n: 12, color: 0xd9b4ff, rx: 4.5, rz: 0.9, y: groundY + 0.5, h: 1.8, size: 0.05 },
      ],
      steam: [
        { x: -11.0, y: groundY + 0.25, z: 1.5, n: 5, color: 0xfff4d8, opacity: 0.12, height: 1.6, size: 0.55, spread: 1.8, life: 4.5 },
        { x: 9.0, y: groundY + 0.25, z: 1.6, n: 5, color: 0xfff4d8, opacity: 0.12, height: 1.6, size: 0.55, spread: 1.8, life: 4.5 },
      ],
    },
  });
}
