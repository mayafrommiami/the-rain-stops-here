// The Salt Cathedral: a sun-bleached basin close. Pale flats with wind
// ripples and chalk paths, lavender beds, mirror-brine pans, crystal gardens,
// processional salt braziers, gold bead swags between the echo arches, warm
// skylight pools and long blue shadows. Everything sits on the real salt
// plane (y -0.08).
import { commonLife } from './common.js';

const TAU = Math.PI * 2;

export default function dress(life) {
  const { m, rand, ctx, THREE } = life;
  const G = -0.08;                 // salt flats ground plane
  const anchors = Object.values(ctx.anchors || {});
  const anchorClear = (x, z, pad = 0.4) => anchors.every((a) => {
    const p = a.position;
    const r = (a.radius ?? 1.7) + pad;
    return (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z) >= r * r;
  });
  const solidOk = (x, z) => !life.inWalk(x, z, 0.3) && anchorClear(x, z, 0.4);
  const inPool = (x, z) => x > -10.3 && x < 5.3 && z > -6.4 && z < 2.1;

  // ---- local builders -----------------------------------------------------

  // Flat ring / arc lying on the ground (torus rotated into the XZ plane).
  const arcMat = (hex, opacity, opts = {}) => life.mat(hex, { opacity, flat: false, roughness: 0.55, polygonOffset: true, depthWrite: false, ...opts });
  const flatArc = (x, y, z, r, tube, arc, rotY, material, seg = 30, parent = ctx.root) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 5, seg, arc), material);
    mesh.position.set(x, y, z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = rotY || 0;
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = false; mesh.receiveShadow = false; mesh.renderOrder = 1;
    parent.add(mesh);
    return mesh;
  };

  // Wind ripples: thin cream arcs combed across the flats.
  const rippleMat = arcMat(0xfff6e6, 0.55);
  const rippleSpots = [
    [-15.6, 10.2, 0.9, 0.4], [-12.4, 10.9, 0.7, 2.4], [-8.6, 11.1, 1.0, 1.2], [-5.0, 9.6, 0.8, 0.2], [-0.8, 10.9, 0.95, 2.8],
    [3.4, 9.9, 0.8, 1.7], [7.0, 10.6, 1.05, 0.5], [10.2, 9.8, 0.7, 2.2], [13.6, 10.7, 0.95, 1.1], [16.6, 9.8, 0.8, 2.6],
    [-15.0, 1.2, 0.9, 0.9], [-7.6, 1.3, 0.8, 2.0], [8.0, 1.3, 1.0, 1.4], [14.2, 1.1, 0.85, 0.4], [18.6, 8.8, 0.8, 2.7],
    [-18.6, 7.6, 0.9, 1.6], [-13.4, 8.0, 0.55, 0.7], [2.0, 8.25, 0.5, 2.5], [12.0, 8.1, 0.5, 1.2],
  ];
  for (const [x, z, r, rot] of rippleSpots) {
    flatArc(x, G + 0.012, z, r, 0.022, 1.25 + rand() * 0.9, rot, rippleMat, 22);
    if (rand() < 0.6) flatArc(x + Math.cos(rot) * 0.34, G + 0.012, z + Math.sin(rot) * 0.2, r * 0.72, 0.018, 1.1 + rand() * 0.8, rot, rippleMat, 20);
  }

  // Warm skylight pools and long blue shadow wedges (painted, no shadow cost).
  for (const [x, z, rx, rz, rot] of [[-12.6, 6.5, 3.0, 1.25, -0.5], [2.4, 6.7, 3.4, 1.3, -0.5], [13.4, 7.5, 2.4, 1.1, -0.5], [-5.6, 10.1, 2.8, 0.95, -0.5], [8.8, 10.0, 2.6, 0.9, -0.5], [-13.6, 1.1, 2.6, 0.9, -0.5], [11.4, 1.0, 2.8, 0.9, -0.5]]) {
    life.patch(x, z, rx, rz, { y: G, color: 0xffe4b4, opacity: 0.15, blobs: 0, rot, lift: 0.016 });
  }
  for (const [x, z, rx, rz] of [[-13.2, 7.7, 3.8, 0.34], [-2.2, 8.3, 4.4, 0.4], [8.4, 8.2, 3.4, 0.34], [15.2, 6.4, 2.8, 0.3], [-8.0, 10.6, 3.2, 0.4], [6.2, 10.8, 2.8, 0.36]]) {
    life.patch(x, z, rx, rz, { y: G, color: 0x4a4090, opacity: 0.11, blobs: 0, rot: -0.5, lift: 0.014 });
  }
  // A chalk walk between the arches and the south rim.
  life.patch(0.2, 9.6, 2.6, 0.95, { y: G, color: 0xfff3de, opacity: 0.3, blobs: 2, rot: 0 });
  life.patch(-15.6, 5.2, 0.8, 1.6, { y: G, color: 0xfff3de, opacity: 0.22, blobs: 1 });

  // ---- mirror-brine pans ---------------------------------------------------
  const pans = [
    [-15.2, 6.9, 0.8, 0.36], [0.4, 8.15, 0.62, 0.3], [7.2, 8.2, 0.86, 0.38], [16.1, 7.3, 0.6, 0.3], [-7.4, 8.05, 0.55, 0.26],
    [-9.4, 6.2, 0.5, 0.24], [4.4, 6.0, 0.46, 0.22], [13.6, 6.0, 0.5, 0.24], [-0.6, 4.1, 0.42, 0.2],
    [-3.0, 10.35, 1.25, 0.5], [11.6, 10.3, 1.05, 0.42], [-15.8, 9.7, 0.8, 0.36],
  ];
  for (const [x, z, rx, rz] of pans) life.puddle(x, z, rx, rz, { y: G, color: 0xcfeff6, opacity: 0.55 });
  // Sparkles over the two biggest pans.
  life.glows(-3.0, 10.35, { count: 6, color: 0xfff6d8, rx: 0.9, rz: 0.35, y: G + 0.08, height: 0.16, size: 0.035, opacity: 0.85 });
  life.glows(11.6, 10.3, { count: 5, color: 0xfff6d8, rx: 0.8, rz: 0.3, y: G + 0.08, height: 0.16, size: 0.035, opacity: 0.85 });

  // ---- crystal gardens (outside the walking band) --------------------------
  const ivory = life.mat(0xfbf4e6, { roughness: 0.3, emissive: 0x6a5f80, emissiveIntensity: 0.2, flat: false });
  const blush = life.mat(0xf5d9e4, { roughness: 0.3, emissive: 0x6a4a66, emissiveIntensity: 0.18, flat: false });
  const glassy = life.mat(0xdfe4ff, { roughness: 0.22, emissive: 0x4a50a0, emissiveIntensity: 0.22, flat: false, opacity: 0.92 });
  const crystalGarden = (x, z, s) => {
    if (!solidOk(x, z)) return;
    const g = life.group('Salt crystal garden', ctx.root);
    // crust shelf the crystals grow out of
    ctx.ico(0.55 * s, life.mat(0xf3e6d4, { roughness: 0.85 }), x, G + 0.05 * s, z, { parent: g, scale: [1.5, 0.14, 1.0], rot: [0, rand() * TAU, 0], seg: 9, cast: false });
    ctx.ico(0.36 * s, life.mat(0xe8d8c8, { roughness: 0.85 }), x + 0.4 * s, G + 0.04 * s, z - 0.25 * s, { parent: g, scale: [1.3, 0.16, 0.9], rot: [0, rand() * TAU, 0], seg: 8, cast: false });
    const n = 7 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i += 1) {
      const a = rand() * TAU, r = rand() * 0.42 * s;
      const h = (0.36 + rand() * 0.86) * s;
      const mat = i % 3 === 0 ? glassy : i % 3 === 1 ? ivory : blush;
      ctx.cone(0.085 * s + rand() * 0.07 * s, h, mat, x + Math.cos(a) * r, G + h * 0.42, z + Math.sin(a) * r * 0.8, {
        parent: g, seg: 5, rot: [(rand() - 0.5) * 0.7, rand() * TAU, (rand() - 0.5) * 0.7], cast: false,
      });
    }
  };
  for (const [x, z, s] of [[-16.4, 10.9, 1.2], [-7.4, 11.2, 1.0], [0.8, 11.25, 1.25], [7.4, 11.1, 0.95], [13.6, 11.2, 1.1], [-19.2, 8.7, 1.0], [18.9, 7.6, 1.05], [-18.9, 3.2, 0.9], [18.7, 1.5, 1.0], [-12.2, 0.8, 0.85], [15.6, 0.5, 0.95], [-18.3, 10.9, 1.1]]) {
    crystalGarden(x, z, s);
  }

  // Salt-crust plates: thin pale hexagonal shelves breaking up the open flats.
  const crustMat = life.mat(0xf6ead6, { roughness: 0.9, flat: false, opacity: 0.75 });
  const crustMat2 = life.mat(0xe9d9c4, { roughness: 0.9, flat: false, opacity: 0.7 });
  for (const [x, z, s] of [[-15.8, 10.3, 0.9], [-10.6, 10.9, 0.75], [-3.2, 9.35, 0.7], [2.6, 10.1, 0.8], [10.0, 10.9, 0.9], [15.4, 10.2, 0.75], [-15.2, 2.4, 0.7], [11.0, 2.3, 0.8], [-19.6, 6.4, 0.85], [19.4, 4.6, 0.8], [17.6, 10.8, 0.7], [-17.4, 9.9, 0.65]]) {
    if (!solidOk(x, z)) continue;
    ctx.ico(0.5 * s, rand() < 0.5 ? crustMat : crustMat2, x, G + 0.03, z, { scale: [1.5, 0.08, 1.0], rot: [0, rand() * TAU, 0], seg: 6, cast: false });
    if (rand() < 0.7) ctx.ico(0.3 * s, crustMat2, x + 0.5 * s, G + 0.025, z + 0.3 * s, { scale: [1.3, 0.09, 0.9], rot: [0, rand() * TAU, 0], seg: 6, cast: false });
  }

  // Little clay pots of lavender set beside the braziers.
  const potMat = life.mat(0xd08a5a, { roughness: 0.8, flat: false });
  for (const [x, z] of [[-12.5, 9.4], [-8.3, 9.4], [5.9, 9.4], [9.9, 9.4], [14.3, 9.4], [-2.0, 11.05], [10.2, 11.05]]) {
    if (!solidOk(x, z)) continue;
    ctx.cyl(0.16, 0.11, 0.26, potMat, x, G + 0.13, z, { seg: 9 });
    ctx.cyl(0.18, 0.18, 0.05, potMat, x, G + 0.27, z, { seg: 9, cast: false });
    life.flowerBed(x, z, 0.12, { y: G + 0.26, count: 7, palette: [0x8f6ee0, 0xa98ae8, 0xc4a8f5], height: 0.34, size: 0.7 });
  }

  // ---- processional salt braziers ------------------------------------------
  const brazier = (x, z, lit = false) => {
    if (!solidOk(x, z)) return;
    const g = life.group('Salt brazier', ctx.root);
    ctx.box(0.38, 0.24, 0.38, m.salt, x, G + 0.12, z, { parent: g });
    ctx.box(0.28, 0.08, 0.28, m.stonePale, x, G + 0.28, z, { parent: g, cast: false });
    ctx.cyl(0.1, 0.155, 0.74, m.salt, x, G + 0.69, z, { parent: g, seg: 8 });
    ctx.cyl(0.13, 0.15, 0.09, m.brass, x, G + 1.1, z, { parent: g, seg: 10 });
    ctx.torus(0.2, 0.05, m.brass, x, G + 1.18, z, { parent: g, rot: [Math.PI / 2, 0, 0] });
    ctx.sphere(0.13, m.lamp, x, G + 1.2, z, { parent: g, scale: [1, 0.62, 1], seg: 9, cast: false });
    if (lit) {
      const pl = new THREE.PointLight(0xffd7a0, 1.05, 5.5, 2);
      pl.position.set(x, G + 1.42, z);
      g.add(pl);
    }
  };
  for (const [x, z, lit] of [[-13.6, 9.42, true], [-9.4, 9.42, false], [9.0, 9.42, false], [13.4, 9.42, true], [-2.6, 11.0, false]]) brazier(x, z, lit);

  // ---- gold bead swags between the echo arches -----------------------------
  const swagMat = life.mat(0xf2c36a, { roughness: 0.35, metalness: 0.55, emissive: 0x8a5a14, emissiveIntensity: 0.35, flat: false });
  const beadMats = [m.brass, swagMat, m.lamp];
  const swags = [[-8.2, 4.32, -3.6, 4.32], [-3.6, 4.32, 1.0, 4.32]];
  for (const [x0, y0, x1, y1] of swags) {
    const pts = [];
    for (let i = 0; i <= 6; i += 1) {
      const k = i / 6;
      pts.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - Math.sin(Math.PI * k) * 0.48, 4.42]);
    }
    ctx.tube(pts, 0.02, swagMat, { segments: 22, radial: 5, cast: false });
    for (let i = 1; i < 9; i += 1) {
      const k = i / 9;
      ctx.sphere(0.05 + (i % 2) * 0.012, beadMats[i % 3], x0 + (x1 - x0) * k, y0 - Math.sin(Math.PI * k) * 0.48 - 0.05, 4.43, { seg: 7, cast: false });
    }
    // one short drop bead at the centre of each swag
    ctx.cyl(0.012, 0.012, 0.26, m.brass, (x0 + x1) / 2, 3.72, 4.44, { seg: 5, cast: false });
    ctx.sphere(0.075, m.lamp, (x0 + x1) / 2, 3.58, 4.44, { seg: 8, cast: false, scale: [0.85, 1.15, 0.85] });
  }

  // ---- far arch silhouettes behind the pool --------------------------------
  const farMat = life.mat(0xc9b8b2, { roughness: 1, flat: false });
  const farMat2 = life.mat(0xb7a6a8, { roughness: 1, flat: false });
  for (const [x, z, w, h, mat] of [[-15.5, -13.4, 5.8, 5.2, farMat], [9.8, -14.2, 6.4, 5.8, farMat2], [22.0, -12.8, 5.0, 4.6, farMat]]) {
    const g = life.group('Far salt arch', ctx.root);
    ctx.box(0.7, h, 0.9, mat, x - w / 2, G + h / 2, z, { parent: g, cast: false });
    ctx.box(0.7, h, 0.9, mat, x + w / 2, G + h / 2, z, { parent: g, cast: false });
    ctx.torus(w / 2, 0.36, mat, x, G + h, z, { parent: g, arc: Math.PI, cast: false, seg: 22 });
    ctx.box(1.3, 0.34, 1.1, mat, x - w / 2, G + 0.17, z, { parent: g, cast: false });
    ctx.box(1.3, 0.34, 1.1, mat, x + w / 2, G + 0.17, z, { parent: g, cast: false });
  }

  // ---- pale flowering shrubs and tufts -------------------------------------
  const paleBush = life.mat(0xd9d4b8, { roughness: 0.9, flat: false });
  const paleBush2 = life.mat(0xb9c0a0, { roughness: 0.9, flat: false });
  for (const [x, z, s] of [[-17.2, 11.3, 0.8], [-5.4, 11.4, 0.7], [4.0, 11.45, 0.75], [15.6, 11.4, 0.8], [17.9, 9.6, 0.7], [-17.6, 9.3, 0.65], [19.3, 5.0, 0.7], [-19.0, 5.6, 0.65]]) {
    if (solidOk(x, z)) life.bush(x, z, s, { y: G, materials: [paleBush, paleBush2, m.salt], blobs: 3, leaves: 2 });
  }

  commonLife(life, {
    walkY: G, groundY: G,
    exclude: (x, z) => inPool(x, z),
    grass: [0xd9c48a, 0xe6d59c, 0xc0ad78, 0xefe2b8],
    flowerColors: [0x9a7ae0, 0xb79ae6, 0xd9c4ff, 0xfff1c8, 0xffd0e0, 0xffffff],
    petalColors: [0xb79ae6, 0xf0e2ff, 0xfff1c8, 0xffd9e6],
    moss: [
      { x: -13.5, z: 10.6, rx: 2.6, rz: 0.8, color: 0xe9dcc0, opacity: 0.4 },
      { x: 6.0, z: 10.7, rx: 3.0, rz: 0.8, color: 0xe9dcc0, opacity: 0.4 },
      { x: -13.8, z: 1.2, rx: 2.8, rz: 0.9, color: 0xdcd2c0, opacity: 0.34 },
      { x: 11.5, z: 0.9, rx: 3.2, rz: 0.9, color: 0xdcd2c0, opacity: 0.34 },
    ],
    meadow: [
      { minX: -19, maxX: 19, minZ: 9.0, maxZ: 11.5, y: G, tufts: 56, height: 0.3 },
      { minX: -19, maxX: -10.8, minZ: -2.4, maxZ: 2.05, y: G, tufts: 26, height: 0.28 },
      { minX: 5.6, maxX: 19, minZ: -2.0, maxZ: 2.05, y: G, tufts: 30, height: 0.28 },
    ],
    verge: [
      { minX: -17.3, maxX: 16.8, minZ: 8.6, maxZ: 8.86, y: G, tufts: 16, height: 0.17 },
      { minX: -17.3, maxX: 16.8, minZ: 1.9, maxZ: 2.2, y: G, tufts: 10, height: 0.15, exclude: (x, z) => x > -10.3 && x < 5.3 },
    ],
    flowers: [
      // lavender beds on the south rim (outside the lane)
      { x: -14.6, z: 10.0, r: 1.25, n: 34, y: G, height: 0.44, size: 1.0, palette: [0x8f6ee0, 0xa98ae8, 0xc4a8f5, 0x7a5cd0] },
      { x: -10.2, z: 10.8, r: 1.05, n: 28, y: G, height: 0.42, size: 0.95, palette: [0x9a7ae0, 0xc4a8f5, 0xfff1c8, 0xd9c4ff] },
      { x: -5.4, z: 9.75, r: 1.2, n: 32, y: G, height: 0.44, size: 1.0, palette: [0x8f6ee0, 0xa98ae8, 0xffd0e0, 0x7a5cd0] },
      { x: 1.8, z: 10.75, r: 1.2, n: 32, y: G, height: 0.44, size: 1.0, palette: [0x9a7ae0, 0xc4a8f5, 0xffffff, 0xb79ae6] },
      { x: 6.2, z: 9.75, r: 1.05, n: 28, y: G, height: 0.42, size: 0.95, palette: [0x8f6ee0, 0xa98ae8, 0xfff1c8, 0xd9c4ff] },
      { x: 9.6, z: 10.75, r: 1.2, n: 32, y: G, height: 0.44, size: 1.0, palette: [0x9a7ae0, 0xc4a8f5, 0xffd0e0, 0x7a5cd0] },
      { x: 14.9, z: 9.8, r: 1.1, n: 30, y: G, height: 0.44, size: 1.0, palette: [0x8f6ee0, 0xa98ae8, 0xffffff, 0x7a5cd0] },
      { x: 17.4, z: 8.9, r: 0.9, n: 22, y: G, height: 0.4, size: 0.95, palette: [0x9a7ae0, 0xc4a8f5, 0xfff1c8] },
      // north-side beds
      { x: -13.0, z: 1.2, r: 1.2, n: 28, y: G, height: 0.4, size: 0.95, palette: [0x8f6ee0, 0xa98ae8, 0xfff1c8, 0xd9c4ff] },
      { x: 8.4, z: 1.1, r: 1.2, n: 28, y: G, height: 0.4, size: 0.95, palette: [0x9a7ae0, 0xc4a8f5, 0xffffff, 0x7a5cd0] },
      { x: 13.6, z: 0.6, r: 1.25, n: 30, y: G, height: 0.42, size: 1.0, palette: [0x8f6ee0, 0xa98ae8, 0xffd0e0, 0xd9c4ff] },
      { x: -18.8, z: 5.6, r: 0.85, n: 22, y: G, height: 0.42, size: 0.95, palette: [0x9a7ae0, 0xc4a8f5, 0xfff1c8] },
      { x: 18.8, z: 5.0, r: 0.85, n: 22, y: G, height: 0.42, size: 0.95, palette: [0x8f6ee0, 0xa98ae8, 0xffd0e0] },
      // low cushions of bloom inside the lane, clear of every anchor
      { x: -15.6, z: 7.75, r: 0.8, n: 20, y: G, height: 0.16, size: 0.78 },
      { x: -15.4, z: 4.2, r: 0.75, n: 18, y: G, height: 0.16, size: 0.78 },
      { x: -14.6, z: 3.05, r: 0.65, n: 15, y: G, height: 0.15, size: 0.72 },
      { x: -8.6, z: 8.2, r: 0.75, n: 18, y: G, height: 0.16, size: 0.78 },
      { x: -1.2, z: 7.95, r: 0.75, n: 18, y: G, height: 0.16, size: 0.78 },
      { x: 1.7, z: 8.3, r: 0.75, n: 18, y: G, height: 0.16, size: 0.78 },
      { x: 7.4, z: 7.9, r: 0.75, n: 18, y: G, height: 0.16, size: 0.78 },
      { x: 16.0, z: 8.3, r: 0.8, n: 20, y: G, height: 0.16, size: 0.78 },
      { x: -12.2, z: 6.6, r: 0.7, n: 16, y: G, height: 0.16, size: 0.76 },
      { x: -3.6, z: 8.25, r: 0.7, n: 16, y: G, height: 0.16, size: 0.76 },
      { x: 11.2, z: 7.5, r: 0.7, n: 16, y: G, height: 0.16, size: 0.76 },
    ],
    petals: [
      { x: -10.5, z: 6.2, r: 3.0, n: 18, y: G, size: 0.075 },
      { x: 3.5, z: 7.2, r: 3.2, n: 18, y: G, size: 0.075 },
      { x: 13.5, z: 7.2, r: 2.4, n: 12, y: G, size: 0.075 },
      { x: -6.0, z: 10.3, r: 2.6, n: 14, y: G, size: 0.075 },
      { x: 8.0, z: 10.4, r: 2.6, n: 14, y: G, size: 0.075 },
    ],
    pebbles: [
      { x: -16.0, z: 9.1, r: 1.0, n: 5, y: G, color: 0xe6dcc4 },
      { x: 12.2, z: 9.0, r: 1.0, n: 5, y: G, color: 0xe6dcc4 },
      { x: -8.0, z: 1.1, r: 1.0, n: 5, y: G, color: 0xe6dcc4 },
      { x: 15.4, z: 1.4, r: 0.9, n: 4, y: G, color: 0xe6dcc4 },
    ],
    hedges: [
      { x0: -18.4, z0: 11.45, x1: -8.0, z1: 11.5, y: G, s: 0.72, every: 3.4, materials: [paleBush, paleBush2] },
      { x0: 8.6, z0: 11.5, x1: 18.6, z1: 11.45, y: G, s: 0.72, every: 3.4, materials: [paleBush, paleBush2] },
    ],
    air: {

      butterflies: { box: { minX: -15, maxX: 15, minZ: 3.0, maxZ: 9.6 }, n: 7, colors: [0xfff1c8, 0xd9c4ff, 0xffe0f0, 0xffb8d0], y: G + 1.0, scale: 0.95 },
      drifters: { box: { minX: -19, maxX: 19, minZ: 0.5, maxZ: 11.2 }, n: 24, colors: [0xfff6e0, 0xe6d8ff, 0xffe9c8], y: G + 0.5, h: 4.0, size: 0.05, speed: 0.55, fall: 0.08, kind: 'seed', emissive: 0xfff1d0, emissiveIntensity: 0.35 },
      birds: { n: 2, z: -13, y: 7.8, color: 0x4a4460, speed: 0.85, scale: 1.05 },
      glows: [
        { x: -8, z: 9.6, n: 10, color: 0xfff1c8, rx: 5, rz: 1.0, y: G + 0.35, h: 1.6, size: 0.045, opacity: 0.7 },
        { x: 8, z: 1.2, n: 10, color: 0xd9c4ff, rx: 5, rz: 1.1, y: G + 0.35, h: 1.6, size: 0.045, opacity: 0.7 },
      ],
      steam: [{ x: -18.9, y: G + 0.3, z: 10.9, n: 4, color: 0xfff6e6, opacity: 0.16, height: 2.8, size: 0.34 }],
    },
  });
}
