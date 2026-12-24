// The Red Orchard: a coral path between a red mirror pond and a maple-lit
// meadow. Lily pads and lotus on the pond, fallen fruit and baskets under the
// trees, red canopy trees framing the south border and the far shore of the
// pond, warm lanterns, drifting petals and embers.
//
// Every blade scatter is bucketed into small InstancedMesh cells (about 3 m)
// so the world's connector-swath carve only clears the road mouths at the
// west and east ends of the path and not the whole field.
import { commonLife } from './common.js';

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

// Bucketed instanced leaf field (see canopy.js for the same helper).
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

function cloverBlob(api, life, x, y, z, r, count, colors) {
  const { rand } = life;
  for (let i = 0; i < count; i += 1) {
    const a = rand() * TAU, rr = Math.sqrt(rand()) * r;
    api.add(x + Math.cos(a) * rr, y + 0.014 + rand() * 0.012, z + Math.sin(a) * rr * 0.85,
      0.24 + rand() * 0.22, 1.28 + rand() * 0.2, rand() * TAU, colors[Math.floor(rand() * colors.length)], 0, 1);
  }
}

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

// Lily pad + optional lotus on the red pond.
function lilyPad(life, x, z, r, opts = {}) {
  const { rand } = life;
  const y = opts.y ?? 0.078;
  const mat = opts.mat ?? life.mat(rand() < 0.5 ? 0x4f8a4a : 0x6fa25a, { flat: false, roughness: 0.8 });
  const pad = life.disc(x, y + rand() * 0.004, z, r, r * (0.78 + rand() * 0.22), mat, { rot: rand() * 6, seg: 12, receive: false });
  if (opts.lotus) {
    const petalMat = life.mat(opts.lotus === 2 ? 0xffd9e2 : 0xfff1d0, { flat: false, roughness: 0.6, emissive: 0x4a2a20, emissiveIntensity: 0.25 });
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU + rand() * 0.3;
      const lf = life.ctx.leaf(x + Math.cos(a) * 0.06, y + 0.03, z + Math.sin(a) * 0.06, petalMat, 0.26 + rand() * 0.06, [0, 0, 0]);
      lf.rotation.set(0.55, Math.PI / 2 - a, 0, 'YXZ');
      lf.castShadow = false;
    }
    life.ctx.sphere(0.045, life.mat(0xffe28a, { emissive: 0xffc85a, emissiveIntensity: 0.6 }), x, y + 0.05, z, { seg: 6, cast: false });
  }
  return pad;
}

// A red maple-orchard tree: sturdy trunk, two boughs, a low spreading crown of
// broad red-orange leaves (kept above y 3 so it never becomes a lane blocker).
function redTree(life, canopy, x, z, s = 1.2, opts = {}) {
  const { ctx, m, rand } = life;
  const bark = (ctx._surfaces && ctx._surfaces.orchard && ctx._surfaces.orchard.bark) || m.woodDark;
  const y = opts.y ?? -0.06;
  const g = ctx.group('Red orchard tree', x, y, z);
  const trunkH = 2.35 * s;
  ctx.cyl(0.26 * s, 0.4 * s, trunkH, bark, 0, trunkH / 2, 0, { parent: g, seg: 8, rot: [(rand() - 0.5) * 0.08, 0, (rand() - 0.5) * 0.1] });
  // Root flare.
  for (let i = 0; i < 2; i += 1) {
    const a = i * Math.PI + rand() * 0.6;
    ctx.cyl(0.13 * s, 0.2 * s, 0.36 * s, bark, Math.cos(a) * 0.34 * s, 0.1 * s, Math.sin(a) * 0.34 * s, { parent: g, seg: 6, rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] });
  }
  const top = trunkH - 0.1 * s;
  for (let i = 0; i < 3; i += 1) {
    const a = i * 2.094 + 0.5 + (rand() - 0.5) * 0.5;
    ctx.tube([[0, top - 0.15 * s, 0], [Math.cos(a) * 0.55 * s, top + 0.4 * s, Math.sin(a) * 0.55 * s], [Math.cos(a) * 1.05 * s, top + 0.8 * s, Math.sin(a) * 1.05 * s]], 0.1 * s, bark, { parent: g, segments: 10, radial: 6 });
  }
  const LEAF = opts.leaves ?? [0xd84a34, 0xe8643c, 0xf08a4a, 0xc23a32, 0xe2552e, 0xf2b04a];
  const n = Math.round((opts.n ?? 44) * (0.7 + life.q * 0.3));
  const cx = x, cz = z;
  for (let i = 0; i < n; i += 1) {
    const a = rand() * TAU, rr = Math.sqrt(rand()) * 1.4 * s;
    const ly = top + 0.42 * s + rand() * 0.85 * s - rr * 0.16;
    canopy.add(cx + Math.cos(a) * rr, Math.max(3.05, y + ly), cz + Math.sin(a) * rr * 0.9,
      (0.8 + rand() * 0.6) * s, 0.9 + rand() * 0.65, a + (rand() - 0.5) * 0.8, LEAF[Math.floor(rand() * LEAF.length)], (rand() - 0.5) * 0.6);
  }
  // A few fallen petals under the tree.
  life.petals(x, z, 1.5 * s, { y: y + 0.01, count: 12, colors: [0xe8543a, 0xf0854a, 0xf2b04a], size: 0.085 });
  return g;
}

// A tipped wooden crate with a couple of fruits tumbling out.
function crate(life, x, z, rot = 0, opts = {}) {
  const { ctx, m, rand } = life;
  const timber = (ctx._surfaces && ctx._surfaces.orchard && ctx._surfaces.orchard.timber) || m.wood;
  const y = opts.y ?? -0.06;
  const g = ctx.group('Fruit crate', x, y, z);
  g.rotation.y = rot;
  ctx.box(0.78, 0.44, 0.56, timber, 0, 0.22, 0, { parent: g });
  ctx.box(0.84, 0.06, 0.6, m.woodDark, 0, 0.46, 0, { parent: g, cast: false });
  ctx.box(0.06, 0.46, 0.6, m.woodDark, -0.4, 0.23, 0, { parent: g, cast: false });
  ctx.box(0.06, 0.46, 0.6, m.woodDark, 0.4, 0.23, 0, { parent: g, cast: false });
  const FRUIT = [life.mat(0xd8452f, { roughness: 0.55, emissive: 0x3a0d08, emissiveIntensity: 0.25 }), life.mat(0xf0a23a, { roughness: 0.55, emissive: 0x3a2408, emissiveIntensity: 0.22 }), life.mat(0xb8324a, { roughness: 0.55 })];
  for (let i = 0; i < 4; i += 1) {
    ctx.sphere(0.095, FRUIT[i % 3], -0.2 + i * 0.13, 0.5 + (i % 2) * 0.02, (rand() - 0.5) * 0.24, { parent: g, seg: 7, cast: false });
  }
  for (let i = 0; i < 3; i += 1) {
    ctx.sphere(0.085, FRUIT[(i + 1) % 3], 0.55 + i * 0.16, 0.075, 0.22 + (rand() - 0.5) * 0.2, { parent: g, seg: 7, cast: false });
  }
  return g;
}

// A woven basket of windfall fruit.
function basket(life, x, z, s = 1, opts = {}) {
  const { ctx, m, rand } = life;
  const timber = (ctx._surfaces && ctx._surfaces.orchard && ctx._surfaces.orchard.timber) || m.wood;
  const y = opts.y ?? -0.06;
  const g = ctx.group('Windfall basket', x, y, z);
  ctx.cyl(0.3 * s, 0.22 * s, 0.34 * s, timber, 0, 0.17 * s, 0, { parent: g, seg: 10 });
  ctx.torus(0.3 * s, 0.035 * s, m.brass, 0, 0.34 * s, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 14, cast: false });
  ctx.torus(0.24 * s, 0.022 * s, m.woodDark, 0, 0.4 * s, 0, { parent: g, rot: [Math.PI / 2, 0, 0], arc: Math.PI, seg: 12, cast: false });
  const FRUIT = [life.mat(0xd8452f, { roughness: 0.55, emissive: 0x3a0d08, emissiveIntensity: 0.25 }), life.mat(0xf0a23a, { roughness: 0.55, emissive: 0x3a2408, emissiveIntensity: 0.22 }), life.mat(0xb8324a, { roughness: 0.55 })];
  for (let i = 0; i < 4; i += 1) {
    const a = i * 1.57 + rand() * 0.4;
    ctx.sphere(0.085 * s, FRUIT[i % 3], Math.cos(a) * 0.11 * s, 0.36 * s, Math.sin(a) * 0.11 * s, { parent: g, seg: 7, cast: false });
  }
  // One or two fruits rolled onto the grass.
  for (let i = 0; i < 2; i += 1) {
    ctx.sphere(0.082 * s, FRUIT[(i + 2) % 3], 0.36 * s + i * 0.16 * s, 0.075, (rand() - 0.5) * 0.3 * s, { parent: g, seg: 7, cast: false });
  }
  return g;
}

// A pile of windfall apples/pears at the foot of a tree.
function fruitPile(life, x, z, n = 6, opts = {}) {
  const { ctx, rand } = life;
  const y = opts.y ?? -0.06;
  const FRUIT = [life.mat(0xd8452f, { roughness: 0.55, emissive: 0x3a0d08, emissiveIntensity: 0.25 }), life.mat(0xf0a23a, { roughness: 0.55, emissive: 0x3a2408, emissiveIntensity: 0.22 }), life.mat(0xb8324a, { roughness: 0.55 }), life.mat(0xe8c25a, { roughness: 0.55 })];
  for (let i = 0; i < n; i += 1) {
    const a = rand() * TAU, r = Math.sqrt(rand()) * (opts.r ?? 0.55);
    const s = 0.075 + rand() * 0.045;
    ctx.sphere(s, FRUIT[i % 4], x + Math.cos(a) * r, y + s * 0.85, z + Math.sin(a) * r * 0.8, { seg: 7, scale: [1, 0.9, 1], rot: [0, rand() * 6, 0], cast: false });
  }
}

export default function dress(life) {
  const { ctx, m, rand } = life;
  const surf = (ctx._surfaces && ctx._surfaces[life.id]) || {};
  const pathY = 0.13;      // coral band top
  const stripY = 0.20;     // ceramic strip top
  const groundY = -0.06;
  const pondY = 0.08;

  // Palette: warm olive meadow greens, coral/red maple leaves, gold blooms.
  const CLOVER = [0x5f8a4a, 0x7a9a4c, 0x4a7a42, 0x9aa44e, 0x8a8a46];
  const TUFTS = [0x7a9a44, 0x9cae4e, 0x5f8a48, 0xc0a24a, 0x8a8a46];
  const FERNS = [0x5f8a4a, 0x7a9a4c, 0x4c7a3c, 0x9aa84a, 0xc9884a, 0xd8745a];

  // ---- 1. Pond: lily pads, lotus, reeds and drifting petals ---------------
  const padMatA = life.mat(0x4f8a4a, { flat: false, roughness: 0.8 });
  const padMatB = life.mat(0x6fa25a, { flat: false, roughness: 0.8 });
  const pads = [
    [-7.8, 0.9, 0.26, 1], [-6.9, 2.0, 0.3, 0], [-5.8, 2.65, 0.24, 2], [-4.6, 2.9, 0.3, 0], [-3.2, 2.75, 0.22, 1],
    [-1.8, 2.85, 0.28, 0], [-0.2, 2.8, 0.24, 2], [1.4, 2.7, 0.3, 0], [2.8, 2.45, 0.26, 1], [-7.3, 1.1, 0.2, 0],
    [-6.2, 1.55, 0.24, 0], [0.6, 1.5, 0.26, 0], [-2.6, 1.5, 0.22, 1], [-4.2, 1.9, 0.2, 0], [1.9, 1.7, 0.22, 0],
    [-0.9, 0.75, 0.24, 0], [-5.3, 0.3, 0.22, 0], [0.3, 0.1, 0.2, 0], [-3.6, 0.0, 0.2, 0], [-6.0, -0.8, 0.24, 0],
  ];
  for (const [x, z, r, lotus] of pads) lilyPad(life, x, z, r, { lotus, y: pondY, mat: rand() < 0.5 ? padMatA : padMatB });
  // Reeds and cattails on the pond's west shore.
  for (const [x, z, s] of [[-8.9, 0.35, 0.9], [-9.4, 0.1, 0.85], [-9.7, -1.2, 1.05], [-9.1, -2.6, 0.95], [-9.6, -4.0, 0.9]]) {
    life.reed(x, z, s, { y: groundY, count: 5, headColor: 0x8a5a3a, stemColor: 0x7f8a4a });
  }
  // Pebble rim along the pond's south-west arc.
  for (let i = 0; i < 9; i += 1) {
    const a = 2.55 + i * 0.13;
    const x = -1.6 + Math.cos(a) * 7.72, z = -1.6 + Math.sin(a) * 7.72;
    if (z > 0.85) continue;
    life.pebbles(x, z, 0.35, { y: groundY + 0.01, count: 3, size: 0.11, color: 0xa89080 });
  }
  // Floating petals on the red mirror.
  life.petals(-4.0, 1.2, 2.6, { y: pondY + 0.004, count: 22, colors: [0xf05a4a, 0xffb07a, 0xffd8a0], size: 0.085 });
  life.petals(-6.4, 0.0, 1.6, { y: pondY + 0.004, count: 12, colors: [0xf05a4a, 0xffb07a], size: 0.08 });

  // ---- 2. Red canopy trees: south border + far shore of the pond ----------
  const canopy = bladeField(life, { roughness: 0.86, cell: 3.4 });
  const southTrees = [[-16.0, 13.35, 1.0], [-9.6, 13.6, 1.08], [-2.0, 13.75, 1.05], [5.2, 13.65, 1.1], [11.9, 13.5, 1.05], [16.8, 13.3, 1.0]];
  for (const [x, z, s] of southTrees) redTree(life, canopy, x, z, s, { n: 46 });
  // Red trees on the pond's west bank and the far shore, framing the mirror.
  const shoreTrees = [[-9.9, -1.1, 1.0], [-14.8, -3.0, 1.1], [3.6, -8.9, 1.2], [12.4, -8.6, 1.2], [-4.6, -9.8, 1.15], [-11.0, -8.8, 1.1]];
  for (const [x, z, s] of shoreTrees) redTree(life, canopy, x, z, s, { n: 40 });
  // Two smaller red-leafed trees on the outer west and east flanks.
  redTree(life, canopy, -19.6, 9.3, 0.9, { n: 26 });
  redTree(life, canopy, 20.2, 7.6, 0.9, { n: 26 });
  canopy.done();

  // ---- 3. Clover carpets + grass: meadow border, path lips, walk strip -----
  const clover = bladeField(life, { roughness: 0.9, cell: 2.6 });
  // South border under the red trees.
  for (let i = 0; i < 16; i += 1) {
    const x = -19.5 + rand() * 39;
    const z = 10.8 + rand() * 1.7;
    cloverBlob(clover, life, x, groundY, z, 0.65 + rand() * 0.7, 13, CLOVER);
  }
  // Walkable south strip (flat cover only).
  for (const [x, z, r] of [[-16.2, 7.9, 0.75], [-13.2, 9.3, 0.85], [-10.0, 8.1, 0.7], [-7.6, 9.8, 0.75], [-2.6, 8.9, 0.7], [-0.4, 7.7, 0.6], [2.0, 8.4, 0.7], [8.6, 8.3, 0.75], [11.2, 9.6, 0.7], [13.4, 8.0, 0.7], [16.6, 8.8, 0.65], [6.8, 10.0, 0.65], [12.2, 10.1, 0.6], [-17.2, 10.0, 0.55], [15.6, 10.1, 0.55],
    [-8.9, 9.1, 0.7], [-6.8, 10.2, 0.6], [-3.9, 8.1, 0.55], [-1.2, 9.9, 0.6], [-9.0, 7.55, 0.55], [3.9, 9.6, 0.55], [17.0, 7.5, 0.5]]) {
    if (!free(life, x, z, 0.25)) continue;
    cloverBlob(clover, life, x, groundY, z, r, 14, CLOVER);
  }
  // Spilling over the path edges (north lip and south lip).
  for (const [x, z] of [[-12.4, 3.42], [-8.8, 3.38], [-3.4, 3.5], [0.9, 3.4], [5.6, 3.45], [10.4, 3.4], [14.2, 3.42], [-14.6, 7.2], [-7.8, 7.16], [1.2, 7.22], [6.9, 7.18], [12.6, 7.2], [15.6, 7.1]]) {
    if (!free(life, x, z, 0.1)) continue;
    cloverBlob(clover, life, x, pathY - 0.01, z, 0.4, 9, CLOVER);
  }
  // North-west land strip (between the pond's west shore and the old tree).
  for (const [x, z, r] of [[-16.8, 1.6, 0.7], [-14.6, 1.4, 0.65], [-12.4, 1.7, 0.7], [-10.6, 1.5, 0.6], [-15.6, 2.6, 0.65], [-11.6, 2.6, 0.6], [-16.4, 0.5, 0.6], [-13.2, 0.6, 0.6], [-10.9, 0.55, 0.55]]) {
    if (!free(life, x, z, 0.25)) continue;
    cloverBlob(clover, life, x, groundY, z, r, 13, CLOVER);
  }
  // East land strip (between the archive drawers and the wheel).
  for (const [x, z, r] of [[13.4, 1.4, 0.55], [15.4, 1.6, 0.6], [17.2, 2.6, 0.6], [13.2, 2.7, 0.55], [15.8, 0.55, 0.55], [17.8, 0.6, 0.5]]) {
    if (!free(life, x, z, 0.25)) continue;
    cloverBlob(clover, life, x, groundY, z, r, 12, CLOVER);
  }
  // Far bank under the shore trees.
  for (let i = 0; i < 10; i += 1) {
    const x = -19 + rand() * 38;
    const z = -9.0 + rand() * 1.6;
    cloverBlob(clover, life, x, groundY, z, 0.6 + rand() * 0.6, 10, CLOVER);
  }
  clover.done();

  // Fern rosettes along the borders (out of the lane).
  const ferns = bladeField(life, { roughness: 0.86 });
  for (const [x, z, s] of [[-18.6, 11.2, 1.3], [-12.8, 11.2, 1.1], [-5.8, 11.2, 1.25], [1.6, 11.25, 1.15], [8.6, 11.25, 1.2], [14.4, 11.15, 1.1], [19.2, 10.9, 1.2], [-18.9, 0.6, 1.1], [-12.0, 0.35, 1.0], [14.6, 0.4, 1.05], [18.6, 0.45, 1.0], [-15.6, -8.3, 1.2], [3.2, -8.6, 1.15], [11.6, -8.4, 1.2]]) {
    if (life.inWalk(x, z, 0.45) || !free(life, x, z, 0.45)) continue;
    rosette(ferns, life, x, groundY, z, s * 1.1, 8, FERNS, 0.84);
    if (rand() < 0.7) rosette(ferns, life, x + (rand() - 0.5) * 1.0, groundY, z + (rand() - 0.5) * 0.7, s * 0.75, 6, FERNS, 0.92);
  }
  ferns.done();

  // Grass tufts: long in the border and meadow edges, short on the walk strip.
  // Tall border and far-bank tufts live in their own field (cells 1.8 m, all
  // at z >= 11.25 or z <= -8) so no tall chunk straddles the walk edge.
  const tallTufts = bladeField(life, { roughness: 0.95, cell: 1.8 });
  for (let i = 0; i < 60; i += 1) {
    const x = -20 + rand() * 40;
    const z = 11.25 + rand() * 1.4;
    tuft(tallTufts, life, x, groundY, z, 0.3 + rand() * 0.25, 6, TUFTS, 0.42 + rand() * 0.18);
  }
  for (let i = 0; i < 26; i += 1) {
    const x = -19 + rand() * 38;
    const z = -9.4 + rand() * 1.4;
    tuft(tallTufts, life, x, groundY, z, 0.3 + rand() * 0.25, 6, TUFTS, 0.42 + rand() * 0.18);
  }
  tallTufts.done();
  const tufts = bladeField(life, { roughness: 0.95, cell: 2.4 });
  // Walkable south strip: short tufts in loose patches (kept under 0.28 m).
  for (const [x, z, r, n] of [[-15.4, 7.7, 0.65, 10], [-12.0, 8.2, 0.6, 9], [-9.4, 9.6, 0.7, 10], [-6.4, 8.2, 0.6, 9], [-3.6, 9.7, 0.65, 10], [0.2, 8.6, 0.6, 9], [8.0, 9.2, 0.65, 10], [10.4, 8.4, 0.6, 9], [13.8, 9.4, 0.65, 10], [15.8, 8.0, 0.6, 9], [17.0, 9.9, 0.55, 8], [-17.2, 9.2, 0.55, 8], [7.0, 8.1, 0.5, 8], [11.8, 10.2, 0.5, 8], [-11.8, 10.1, 0.5, 8],
    [-8.2, 8.6, 0.6, 9], [-5.6, 10.2, 0.55, 8], [-2.4, 10.4, 0.55, 8], [3.0, 9.1, 0.55, 8], [-7.2, 7.6, 0.5, 8], [18.2, 9.0, 0.45, 7], [-18.2, 8.3, 0.45, 7]]) {
    if (!free(life, x, z, 0.25)) continue;
    tuft(tufts, life, x, groundY, z, r, n, TUFTS, 0.17 + rand() * 0.035);
  }
  // North-west and east land strips: short tufts.
  for (const [x, z, r, n] of [[-16.2, 1.3, 0.6, 9], [-13.4, 2.2, 0.6, 9], [-11.2, 1.2, 0.55, 8], [-14.8, 2.8, 0.55, 8], [-16.6, 0.5, 0.55, 8], [-12.2, 0.5, 0.5, 8], [14.4, 1.2, 0.55, 8], [16.2, 2.2, 0.55, 8], [17.6, 1.2, 0.5, 8], [14.2, 2.8, 0.5, 8]]) {
    if (!free(life, x, z, 0.25)) continue;
    tuft(tufts, life, x, groundY, z, r, n, TUFTS, 0.18 + rand() * 0.03);
  }
  // Path lips: thin golden fringes poking through the coral edge.
  for (let i = 0; i < 26; i += 1) {
    const x = -16 + rand() * 32;
    const z = rand() < 0.5 ? 3.36 + rand() * 0.42 : 7.02 + rand() * 0.24;
    if (Math.hypot(x - 6.3, z - 2.55) < 2.2 || Math.hypot(x + 6.1, z - 6.1) < 2.1 || Math.hypot(x + 2.6, z - 6.2) < 2.1 || Math.hypot(x - 4.4, z - 4.7) < 1.9 || Math.hypot(x - 11.9, z - 1.72) < 2.0 || Math.hypot(x - 9.5, z - 4.9) < 1.8) continue;
    tuft(tufts, life, x, pathY - 0.01, z, 0.15, 5, TUFTS, 0.1 + rand() * 0.04);
  }
  tufts.done();

  // ---- 4. Fallen fruit, baskets and crates --------------------------------
  for (const [x, z, n, r] of [[-8.4, 8.3, 7, 0.6], [-2.9, 10.15, 6, 0.55], [16.0, 10.0, 6, 0.5], [-12.2, 0.55, 5, 0.45], [14.6, 0.55, 5, 0.45], [-14.6, 11.2, 6, 0.5], [9.2, 11.2, 6, 0.5], [1.6, 11.2, 5, 0.45], [-7.6, -8.6, 6, 0.5], [4.6, -8.7, 5, 0.45]]) {
    fruitPile(life, x, z, n, { r, y: groundY });
  }
  for (const [x, z, s] of [[-17.2, 11.25, 1.0], [8.4, 11.25, 1.05], [-13.6, 0.5, 0.95], [15.6, 0.5, 0.95], [19.4, 9.6, 1.0]]) {
    if (life.inWalk(x, z, 0.5) || !free(life, x, z, 0.5)) continue;
    basket(life, x, z, s, { y: groundY });
  }
  crate(life, -10.5, 11.25, 0.28, { y: groundY });
  crate(life, 13.6, 11.2, -0.32, { y: groundY });
  crate(life, -18.8, 1.9, 0.6, { y: groundY });
  crate(life, 13.0, 0.55, -0.15, { y: groundY });

  // ---- 5. Lantern posts (two lit, two unlit) ------------------------------
  for (const [x, z, lit, h] of [[-12.6, 11.22, true, 2.1], [9.4, 11.22, true, 2.1], [1.3, 11.3, false, 1.95], [17.2, 11.24, false, 1.9], [-11.3, 0.5, false, 1.9]]) {
    if (life.inWalk(x, z, 0.4) || !free(life, x, z, 0.5)) continue;
    ctx.cyl(0.06, 0.1, h, surf.timber ?? m.woodDark, x, groundY + h / 2, z, { seg: 6, rot: [0.04, 0, 0.05] });
    ctx.cyl(0.09, 0.13, 0.12, m.stoneDark, x, groundY + 0.06, z, { seg: 7 });
    life.lantern(x, z, { y: groundY + h - 0.05, color: 0xffb06a, light: lit, intensity: 1.2, distance: 7.5, height: 0.0, base: false });
  }

  // ---- 6. Shrubs and ferns framing the outer border ------------------------
  for (const [x, z, s, berries] of [[-18.4, 11.5, 0.95, 0xd8452f], [-13.4, 11.85, 0.9, null], [-3.6, 11.9, 1.0, 0xf0a23a], [3.4, 11.85, 0.9, null], [8.8, 11.9, 0.95, 0xd8452f], [15.6, 11.75, 0.9, null], [19.4, 11.2, 0.9, 0xf0a23a], [-19.6, 10.6, 0.85, null], [-17.0, 0.45, 0.75, null], [12.8, 0.45, 0.75, 0xf0a23a], [19.6, 0.5, 0.75, null], [-10.2, -8.6, 0.85, 0xd8452f], [6.6, -8.7, 0.8, null]]) {
    if (life.inWalk(x, z, 0.7) || !free(life, x, z, 0.6)) continue;
    life.bush(x, z, s, { y: groundY, berries, blobs: 3, leaves: 2, materials: [m.leaf, m.moss, m.leafGold ?? m.leaf] });
  }

  // ---- 7. Base recipe: flat ground paint, blooms, petals, puddles, air -----
  commonLife(life, {
    walkY: pathY, groundY,
    grass: TUFTS,
    flowerColors: [0xffd166, 0xff8a6a, 0xffe9c0, 0xf05a4a, 0xffc2d0, 0xf2a03a],
    petalColors: [0xf05a4a, 0xffb07a, 0xffd8a0, 0xd8452f, 0xf2c04a],
    moss: [
      { x: -9.5, z: 8.9, rx: 2.8, rz: 1.1, color: 0x6a6a34, opacity: 0.36 },
      { x: 8.5, z: 8.8, rx: 3.0, rz: 1.1, color: 0x6a6a34, opacity: 0.36 },
      { x: -13.6, z: 1.9, rx: 2.4, rz: 0.9, color: 0x6a6a34, opacity: 0.36 },
      { x: 15.6, z: 1.8, rx: 1.8, rz: 0.8, color: 0x6a6a34, opacity: 0.34 },
      { x: -6.0, z: 11.4, rx: 3.0, rz: 0.8, color: 0x6a6a34, opacity: 0.36 },
      { x: 8.0, z: 11.6, rx: 3.0, rz: 0.8, color: 0x6a6a34, opacity: 0.36 },
    ],
    flowers: [
      // Walkable strip: knee-high blooms only.
      { x: -13.9, z: 8.3, r: 1.15, n: 13, y: groundY, height: 0.19 },
      { x: -10.2, z: 9.9, r: 1.0, n: 10, y: groundY, height: 0.18 },
      { x: -3.2, z: 8.1, r: 1.1, n: 12, y: groundY, height: 0.19, exclude: (x, z) => Math.hypot(x - 2.6, z - 6.2) < 1.2 },
      { x: 0.4, z: 9.5, r: 0.9, n: 9, y: groundY, height: 0.18 },
      { x: 9.4, z: 8.3, r: 1.1, n: 12, y: groundY, height: 0.19 },
      { x: 13.2, z: 9.5, r: 0.95, n: 10, y: groundY, height: 0.18 },
      { x: 16.8, z: 8.4, r: 0.9, n: 9, y: groundY, height: 0.18 },
      { x: 6.9, z: 9.3, r: 0.85, n: 9, y: groundY, height: 0.18 },
      { x: -8.3, z: 9.3, r: 0.95, n: 10, y: groundY, height: 0.18, exclude: (x, z) => Math.hypot(x + 5.2, z - 8.9) < 1.9 },
      { x: -1.6, z: 9.2, r: 0.85, n: 9, y: groundY, height: 0.18 },
      { x: 3.6, z: 10.0, r: 0.8, n: 8, y: groundY, height: 0.18 },
      // North-west and east strips.
      { x: -14.4, z: 1.5, r: 0.9, n: 9, y: groundY, height: 0.19 },
      { x: -16.6, z: 2.7, r: 0.8, n: 8, y: groundY, height: 0.18 },
      { x: -11.6, z: 2.75, r: 0.8, n: 8, y: groundY, height: 0.18 },
      { x: 15.6, z: 2.2, r: 0.75, n: 8, y: groundY, height: 0.18 },
      // Path edges.
      { x: -15.2, z: 4.6, r: 0.5, n: 5, y: pathY - 0.01, height: 0.14 },
      { x: 13.4, z: 5.6, r: 0.5, n: 5, y: pathY - 0.01, height: 0.14 },
      // Outer border banks.
      { x: -11.2, z: 11.4, r: 1.3, n: 13, y: groundY, height: 0.3 },
      { x: -5.8, z: 11.55, r: 1.1, n: 11, y: groundY, height: 0.3 },
      { x: 2.4, z: 11.45, r: 1.2, n: 12, y: groundY, height: 0.3 },
      { x: 10.2, z: 11.45, r: 1.2, n: 12, y: groundY, height: 0.3 },
      { x: 16.2, z: 11.3, r: 1.0, n: 10, y: groundY, height: 0.3 },
      { x: -18.1, z: 11.1, r: 0.95, n: 9, y: groundY, height: 0.3 },
    ],
    petals: [
      { x: -7, z: 5.4, r: 3.0, n: 22, y: pathY, size: 0.08 },
      { x: 5, z: 5.2, r: 3.2, n: 24, y: pathY, size: 0.08 },
      { x: 14, z: 5.5, r: 2.0, n: 13, y: pathY, size: 0.08 },
      { x: -13.6, z: 5.3, r: 2.0, n: 12, y: pathY, size: 0.08 },
      { x: -10.8, z: 8.6, r: 2.2, n: 17, y: groundY, size: 0.08 },
      { x: 10.6, z: 8.7, r: 2.2, n: 17, y: groundY, size: 0.08 },
      { x: -9.4, z: 5.35, r: 2.0, n: 12, y: stripY, size: 0.06 },
      { x: 9.0, z: 5.35, r: 2.2, n: 14, y: stripY, size: 0.06 },
      { x: -14.0, z: 1.6, r: 1.8, n: 12, y: groundY, size: 0.08 },
      { x: 15.0, z: 1.8, r: 1.4, n: 10, y: groundY, size: 0.08 },
    ],
    puddles: [
      { x: -11.0, z: 6.6, rx: 0.6, rz: 0.3, y: pathY, color: 0xffc0a0, opacity: 0.42 },
      { x: 1.5, z: 4.0, rx: 0.55, rz: 0.28, y: pathY, color: 0xffc0a0, opacity: 0.42 },
      { x: 10.6, z: 4.3, rx: 0.5, rz: 0.26, y: pathY, color: 0xffc0a0, opacity: 0.4 },
    ],
    pebbles: [{ x: -15.0, z: 8.6, r: 1.2, n: 6, y: groundY, color: 0xb09080 }, { x: 10.0, z: 10.0, r: 1.0, n: 5, y: groundY, color: 0xb09080 }, { x: -14.8, z: 2.4, r: 0.9, n: 5, y: groundY, color: 0xb09080 }],
    air: {
      clouds: { n: 4, opacity: 0.12, size: 8, speed: 0.3, color: 0x2a1414 },
      butterflies: { box: { minX: -15, maxX: 15, minZ: 3.4, maxZ: 10.2 }, n: 10, colors: [0xff8a5a, 0xffd166, 0xfff0c8, 0xf05a4a, 0xf2a03a], y: 0.95, scale: 1.05 },
      drifters: { box: { minX: -19, maxX: 19, minZ: 0.3, maxZ: 11.6 }, n: 30, colors: [0xf05a4a, 0xffb07a, 0xffd8a0, 0xf2c04a], y: groundY + 0.5, h: 3.6, size: 0.085, speed: 0.45, fall: 0.26 },
      birds: { n: 3, z: -13, y: 7.4, color: 0x2a1c16, speed: 1.05, scale: 1.05 },
      glows: [
        { x: -9, z: 9.0, n: 12, color: 0xffb07a, rx: 4, rz: 1.1, y: groundY + 0.5, h: 1.6, size: 0.05 },
        { x: 10, z: 8.9, n: 12, color: 0xffd166, rx: 4, rz: 1.1, y: groundY + 0.5, h: 1.6, size: 0.05 },
        { x: -3.0, z: 1.4, n: 10, color: 0xffc88a, rx: 4, rz: 1.0, y: pondY + 0.25, h: 1.3, size: 0.045, opacity: 0.7 },
      ],
    },
  });
}
