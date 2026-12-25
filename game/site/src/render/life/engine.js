// The Weather Engine: a brass-and-violet machine deck above a lavender cloud
// sea. The deck is real stone (y 0.25) with a violet rune plate (0.36) and a
// pale plank lane (0.42 / 0.475). This recipe adds the cloud bank lapping the
// deck edges, a brass balustrade, flower troughs, thin brass rune rings set
// into the plate, glowing rivet dashes along the lane, gauge posts, crates
// and hoses on the south rim, steam vents, distant spires and a pale moon.
import { commonLife } from './common.js';

const TAU = Math.PI * 2;

export default function dress(life) {
  const { m, rand, ctx, THREE } = life;
  const surf = (ctx._surfaces && ctx._surfaces[life.id]) || {};
  const deckY = 0.25;    // bare hydraulic stone deck
  const plateY = 0.36;   // violet rune plate on top of the deck
  const laneY = 0.48;    // top of the alternating plank treads
  const anchors = Object.values(ctx.anchors || {});
  const anchorClear = (x, z, pad = 0.4) => anchors.every((a) => {
    const p = a.position;
    const r = (a.radius ?? 1.7) + pad;
    return (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z) >= r * r;
  });
  const solidOk = (x, z) => !life.inWalk(x, z, 0.3) && anchorClear(x, z, 0.4);
  const brass = m.brass;
  const dimBrass = life.mat(0xc9963f, { roughness: 0.42, metalness: 0.55, emissive: 0x4a2c08, emissiveIntensity: 0.25, flat: false });

  // Flat ring / arc lying on the ground.
  const flatArc = (x, y, z, r, tube, arc, rotY, material, seg = 36, parent = ctx.root) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 5, seg, arc), material);
    mesh.position.set(x, y, z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = rotY || 0;
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = false; mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  };

  // ---- 1. cloud sea lapping the deck edges --------------------------------
  const cloudLow = new THREE.MeshBasicMaterial({ color: 0xc9bfe8, transparent: true, opacity: 0.3, depthWrite: false });
  const cloudMid = new THREE.MeshBasicMaterial({ color: 0xddd3f4, transparent: true, opacity: 0.25, depthWrite: false });
  const cloudHigh = new THREE.MeshBasicMaterial({ color: 0xf0e9fb, transparent: true, opacity: 0.18, depthWrite: false });
  const cloudGroup = life.group('Cloud bank', ctx.root);
  const puffs = [];
  const puff = (x, y, z, sx, sy, sz, mat = cloudLow) => {
    const mesh = ctx.sphere(1, mat, x, y, z, { parent: cloudGroup, scale: [sx, sy, sz], seg: 12, cast: false });
    mesh.receiveShadow = false;
    mesh.renderOrder = 3;
    puffs.push({ mesh, x, ph: rand() * TAU });
  };
  // billowy cumulus clusters: wide base, rounded shoulder, pale crown. Rows
  // start beyond the balustrade's sightline (z 15.6+) so the sea reads as a
  // cloud bank beyond the deck, not as pale blobs washed over the rail and
  // the front corner of the deck.
  const cluster = (x, z, s, mat = cloudLow, base = -0.07) => {
    puff(x, base + 0.05 + rand() * 0.08, z, 2.3 * s + rand() * 0.6, 0.5 * s, 1.1 * s, mat);
    puff(x - 1.1 * s, base + 0.2 * s, z + 0.1, 1.5 * s, 0.62 * s, 0.9 * s, mat);
    puff(x + 1.0 * s + rand() * 0.5, base + 0.24 * s, z + 0.05, 1.6 * s, 0.7 * s, 0.9 * s, mat);
    if (rand() < 0.45) puff(x + 0.2 * s, base + 0.52 * s, z - 0.1, 1.15 * s, 0.56 * s, 0.7 * s, mat === cloudLow ? cloudMid : cloudHigh);
  };
  for (let i = 0; i < 9; i += 1) {
    const x = -25 + i * 6.0;
    cluster(x + (rand() - 0.5) * 1.8, 15.7 + rand() * 1.2, 0.9 + rand() * 0.35, cloudLow, -0.07);
    if (i % 3 === 0) cluster(x - 1.2 + rand() * 2, 18.6 + rand() * 1.3, 1.15 + rand() * 0.35, cloudMid, -0.07);
  }
  for (let i = 0; i < 4; i += 1) {
    const z = -8 + i * 5.2;
    cluster(-25.6 - rand() * 1.0, z + (rand() - 0.5), 0.85 + rand() * 0.3, cloudLow, -0.07);
    cluster(25.6 + rand() * 1.0, z + (rand() - 0.5), 0.85 + rand() * 0.3, cloudLow, -0.07);
  }
  life.animate((t) => {
    for (const p of puffs) {
      p.mesh.position.x = p.x + Math.sin(t * 0.09 + p.ph) * 0.7;
    }
  });

  // ---- 2. brass balustrade along the south deck edge ----------------------
  const railZ = 11.05;
  const postXs = [];
  for (let x = -22; x <= 22.01; x += 2.75) postXs.push(x);
  for (const x of postXs) {
    ctx.cyl(0.05, 0.07, 0.92, brass, x, deckY + 0.46, railZ, { seg: 7 });
    ctx.sphere(0.085, brass, x, deckY + 0.95, railZ, { seg: 8 });
    ctx.cyl(0.085, 0.11, 0.07, brass, x, deckY + 0.035, railZ, { seg: 7 });
  }
  for (let i = 0; i < postXs.length - 1; i += 1) {
    ctx.beam([postXs[i], deckY + 0.9, railZ], [postXs[i + 1], deckY + 0.9, railZ], 0.032, 0.032, brass, { seg: 6 });
    ctx.beam([postXs[i], deckY + 0.56, railZ], [postXs[i + 1], deckY + 0.56, railZ], 0.022, 0.022, brass, { seg: 6 });
  }
  // vine sprays trailing over the rail
  for (const [x, s] of [[-13.6, 0.7], [-5.4, 0.62], [9.2, 0.7], [17.8, 0.64]]) {
    for (let i = 0; i < 4; i += 1) {
      ctx.leaf(x + (i - 1.5) * 0.36, deckY + 0.96, railZ + 0.03, i % 2 ? m.leaf : m.moss, s * (0.8 + rand() * 0.35), [2.35 + rand() * 0.3, rand() * 0.8, (rand() - 0.5) * 0.8]);
    }
    ctx.sphere(0.07, m.coral, x + 0.2, deckY + 0.86, railZ + 0.1, { seg: 6, cast: false });
    ctx.sphere(0.06, m.lamp, x - 0.3, deckY + 0.9, railZ + 0.1, { seg: 6, cast: false });
  }

  // ---- 3. flower troughs on the south rim (outside the lane) --------------
  const troughMat = surf.timber ?? life.mat(0x5a3a2e, { roughness: 0.8, flat: false });
  const troughs = [[-17.2, 10.35], [-10.8, 10.5], [-6.2, 10.5], [13.2, 10.45], [19.4, 10.3]];
  for (const [x, z] of troughs) {
    if (!solidOk(x, z)) continue;
    const g = life.group('Flower trough', ctx.root);
    ctx.box(2.3, 0.4, 0.62, troughMat, x, deckY + 0.2, z, { parent: g });
    ctx.box(2.42, 0.07, 0.74, brass, x, deckY + 0.42, z, { parent: g, cast: false });
    ctx.box(2.1, 0.05, 0.46, m.soil, x, deckY + 0.45, z, { parent: g, cast: false });
    life.flowerBed(x, z, 0.95, { y: deckY + 0.46, count: 20, palette: [0x9a7ae0, 0xc4a8f5, 0xfff1c8, 0xffd0e0, 0xffffff], height: 0.34, size: 0.9, squash: 0.26 });
    for (let i = 0; i < 4; i += 1) {
      ctx.leaf(x - 1.05 + i * 0.7, deckY + 0.44, z + (i % 2 ? 0.34 : -0.33), i % 2 ? m.leaf : m.moss, 0.5, [1.9 + rand() * 0.5, rand() * 1.2 - 0.6, (i % 2 ? 0.5 : -0.5)]);
    }
  }

  // ---- 4. thin brass rune rings set into the violet plate -----------------
  const runeRing = (cx, cz, r0, r1) => {
    flatArc(cx, plateY + 0.012, cz, r0, 0.03, TAU, 0, dimBrass, 44);
    flatArc(cx, plateY + 0.012, cz, r1, 0.022, TAU, 0, dimBrass, 44);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU;
      const rm = (r0 + r1) / 2;
      const mx = cx + Math.cos(a) * rm, mz = cz - Math.sin(a) * rm;
      ctx.box(i % 2 ? 0.34 : 0.2, 0.02, 0.05, i % 2 ? dimBrass : m.lamp, mx, plateY + 0.014, mz, { rot: [0, -a, 0], cast: false, receive: false });
    }
    ctx.sphere(0.13, dimBrass, cx, plateY + 0.03, cz, { seg: 10, cast: false, scale: [1, 0.35, 1] });
    ctx.sphere(0.06, m.lamp, cx, plateY + 0.05, cz, { seg: 8, cast: false });
  };
  runeRing(0.2, 1.65, 1.35, 1.85);
  runeRing(11.2, 1.55, 1.15, 1.6);
  runeRing(-11.4, 1.6, 1.3, 1.75);

  // ---- 5. glowing rivet dashes along the lane borders ---------------------
  for (const z of [3.3, 7.2]) {
    for (let x = -18.4; x <= 18.41; x += 1.6) {
      if (z > 5 && x > 2.2 && x < 7.8) continue;   // summit rail sits here
      if (z < 5 && x > -11 && x < -8) continue;     // model basin edge
      ctx.box(0.44, 0.022, 0.045, (Math.round(x * 10) % 3 === 0) ? m.lamp : dimBrass, x, plateY + 0.014, z, { cast: false, receive: false });
    }
  }
  // brass seam straps every 3.6 m across the plate (north of the lane)
  for (let x = -19.8; x <= 19.81; x += 3.6) {
    ctx.box(0.07, 0.02, 5.4, dimBrass, x, plateY + 0.012, 0.05 - 0.2, { cast: false, receive: false });
  }

  // ---- 6. gauge posts on the south rim ------------------------------------
  const gaugeFace = life.mat(0xf1e4c6, { roughness: 0.6, flat: false });
  const gaugePost = (x, z, needle) => {
    if (!solidOk(x, z)) return;
    const g = life.group('Pressure gauge', ctx.root);
    ctx.cyl(0.2, 0.27, 0.14, m.stoneDark, x, deckY + 0.07, z, { parent: g, seg: 9 });
    ctx.cyl(0.055, 0.08, 0.92, brass, x, deckY + 0.6, z, { parent: g, seg: 7 });
    ctx.cyl(0.31, 0.31, 0.09, brass, x, deckY + 1.14, z + 0.03, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 18 });
    ctx.cyl(0.25, 0.25, 0.03, gaugeFace, x, deckY + 1.14, z + 0.085, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 16, cast: false });
    ctx.torus(0.31, 0.045, brass, x, deckY + 1.14, z + 0.09, { parent: g, seg: 18, cast: false });
    ctx.box(0.03, 0.2, 0.025, m.coral, x + Math.sin(needle) * 0.08, deckY + 1.14 + Math.cos(needle) * 0.08, z + 0.11, { parent: g, rot: [0, 0, -needle], cast: false });
    ctx.sphere(0.045, m.iron, x, deckY + 1.14, z + 0.115, { parent: g, seg: 7, cast: false });
  };
  gaugePost(-19.4, 9.55, 0.7);
  gaugePost(-8.4, 9.6, -0.5);
  gaugePost(10.0, 9.75, 1.9);
  gaugePost(20.3, 9.55, -1.1);

  // ---- 7. crates, copper coils and hoses on the south rim -----------------
  const crate = (x, z, s, rot, mat) => {
    ctx.box(0.72 * s, 0.62 * s, 0.72 * s, mat ?? surf.timber ?? m.wood, x, deckY + 0.31 * s, z, { rot: [0, rot, 0] });
    ctx.box(0.76 * s, 0.07 * s, 0.76 * s, brass, x, deckY + 0.58 * s, z, { rot: [0, rot, 0], cast: false });
    ctx.box(0.1 * s, 0.64 * s, 0.74 * s, surf.timber ?? m.woodDark, x, deckY + 0.31 * s, z, { rot: [0, rot, 0], cast: false });
  };
  crate(-20.9, 10.7, 1.0, 0.2);
  ctx.box(0.52, 0.44, 0.52, surf.timber ?? m.wood, -20.55, deckY + 0.62 + 0.22, 10.55, { rot: [0, 0.5, 0] });
  crate(18.3, 10.85, 0.9, -0.25);
  crate(17.55, 10.6, 0.62, 0.45, m.woodDark);
  // copper coils lying flat
  for (const [x, z, k] of [[-3.6, 10.75, 3], [15.6, 10.0, 2], [-13.9, 10.9, 2]]) {
    if (!solidOk(x, z)) continue;
    for (let i = 0; i < k; i += 1) ctx.torus(0.34 - i * 0.03, 0.075, m.copper, x, deckY + 0.08 + i * 0.13, z, { rot: [Math.PI / 2, 0, 0], seg: 16 });
  }
  // hoses snaking along the rim
  ctx.tube([[-19.4, deckY + 0.05, 10.1], [-16.6, deckY + 0.05, 10.95], [-13.2, deckY + 0.05, 10.5], [-11.0, deckY + 0.05, 9.9], [-8.6, deckY + 0.05, 9.95]], 0.045, m.iron, { segments: 30, radial: 6, cast: false });
  ctx.tube([[8.4, deckY + 0.05, 9.95], [11.0, deckY + 0.05, 10.7], [14.6, deckY + 0.05, 10.4], [16.9, deckY + 0.05, 10.1]], 0.04, m.brass, { segments: 26, radial: 6, cast: false });

  // ---- 8. steam vents ------------------------------------------------------
  for (const [x, z, y] of [[-12.6, 9.85, deckY], [7.9, 9.9, deckY], [20.9, 9.9, deckY], [-21.4, 5.0, plateY], [21.4, 2.2, plateY]]) {
    if (!solidOk(x, z)) continue;
    ctx.cyl(0.4, 0.46, 0.09, m.iron, x, y + 0.045, z, { seg: 10 });
    ctx.cyl(0.3, 0.3, 0.03, m.stoneDark, x, y + 0.1, z, { seg: 10, cast: false });
    life.steam(x, y + 0.14, z, { count: 4, color: 0xe0d4f2, opacity: 0.2, height: 2.6, size: 0.34, spread: 0.5, life: 3.4 });
  }

  // ---- 9. moon halo and far spires ------------------------------------------
  life.halo(-7.5, 8.4, -18.2, 4.8, { color: 0xffe2b0, opacity: 0.14, glow: 0.45 });
  life.halo(-7.5, 8.4, -18.1, 1.9, { color: 0xfff2d2, opacity: 0.42, glow: 0.6 });
  const spire = life.mat(0x2b2752, { roughness: 1, flat: false });
  const spireLit = life.mat(0xffc873, { emissive: 0xff9a3a, emissiveIntensity: 1.2, opacity: 0.9, flat: false });
  for (const [x, z, h, r] of [[-17.5, -16.4, 8.4, 0.75], [-2.5, -17.6, 10.2, 0.85], [13.5, -16.8, 7.6, 0.7], [22.5, -15.2, 6.2, 0.62]]) {
    const g = life.group('Far spire', ctx.root);
    ctx.cyl(r * 0.72, r, h, spire, x, h / 2 - 0.5, z, { parent: g, seg: 8, cast: false });
    ctx.cone(r * 1.25, h * 0.3, spire, x, h + h * 0.14 - 0.5, z, { parent: g, seg: 8, cast: false });
    ctx.torus(r * 1.02, 0.08, spire, x, h * 0.62, z, { parent: g, rot: [Math.PI / 2, 0, 0], cast: false });
    ctx.sphere(0.16, spireLit, x, h + h * 0.32 - 0.5, z, { parent: g, seg: 7, cast: false });
  }

  // ---- 10. lanterns (2 lit) and warm light pools ----------------------------
  life.lantern(-21.3, 10.3, { y: deckY, color: 0xffc27a, light: true, intensity: 1.25, distance: 7.5, height: 2.1 });
  life.lantern(21.3, 10.3, { y: deckY, color: 0xffc27a, light: true, intensity: 1.25, distance: 7.5, height: 2.1 });
  life.lantern(-20.4, 1.9, { y: deckY, color: 0xffc27a, light: false, height: 1.9 });
  life.lantern(20.6, 1.6, { y: deckY, color: 0xffc27a, light: false, height: 1.9 });
  const warmPool = life.mat(0xffcf8a, { opacity: 0.14, flat: false, polygonOffset: true, depthWrite: false, emissive: 0xffa850, emissiveIntensity: 0.3 });
  life.disc(0.0, 0.486, 5.8, 3.0, 1.6, warmPool, { receive: false });
  life.disc(16.6, 0.486, 5.0, 2.2, 1.2, warmPool, { receive: false });
  life.disc(-21.3, deckY + 0.012, 10.0, 1.4, 0.8, warmPool, { receive: false });
  life.disc(21.3, deckY + 0.012, 10.0, 1.4, 0.8, warmPool, { receive: false });

  // ---- 11. seams and ground dressing ----------------------------------------
  commonLife(life, {
    walkY: plateY, groundY: deckY,
    grass: [0x5f7a52, 0x6f8a4a, 0x4a6a5a, 0x8a8a4a],
    flowerColors: [0xffc66a, 0xc8a6ff, 0xff9a5a, 0x9ad8ff],
    petalColors: [0xffc66a, 0xc8a6ff, 0xffe0a8],
    moss: [
      { x: -11.0, z: 10.5, rx: 3.0, rz: 0.7, y: deckY, color: 0x33302c, opacity: 0.35 },
      { x: 8.0, z: 10.5, rx: 3.4, rz: 0.7, y: deckY, color: 0x33302c, opacity: 0.35 },
      { x: -17.0, z: 1.2, rx: 2.4, rz: 0.8, y: plateY, color: 0x2a2850, opacity: 0.35 },
      { x: 15.5, z: 1.0, rx: 2.6, rz: 0.8, y: plateY, color: 0x2a2850, opacity: 0.35 },
    ],
    verge: [
      { minX: -21, maxX: 21, minZ: 9.55, maxZ: 9.95, y: deckY, tufts: 20, height: 0.17, colors: [0x6a7a52, 0x7f8a4a, 0x5a6a5a] },
      { minX: -21, maxX: 21, minZ: 10.95, maxZ: 11.35, y: deckY, tufts: 16, height: 0.15, colors: [0x6a7a52, 0x7f8a4a] },
      { minX: -20.4, maxX: -18.9, minZ: 0.2, maxZ: 8.2, y: plateY, tufts: 10, height: 0.14, colors: [0x5a6a5a, 0x6a7a52] },
      { minX: 18.9, maxX: 20.4, minZ: 0.2, maxZ: 8.2, y: plateY, tufts: 10, height: 0.14, colors: [0x5a6a5a, 0x6a7a52] },
    ],
    flowers: [
      { x: -5.0, z: 10.2, r: 0.55, n: 9, y: deckY, height: 0.24, size: 0.8, palette: [0xffc66a, 0xff9a5a, 0xfff1c8] },
      { x: 1.2, z: 10.35, r: 0.5, n: 8, y: deckY, height: 0.24, size: 0.8, palette: [0xc8a6ff, 0x9ad8ff, 0xffffff] },
      { x: 10.4, z: 10.5, r: 0.55, n: 9, y: deckY, height: 0.24, size: 0.8, palette: [0xffc66a, 0xff9a5a, 0xfff1c8] },
      { x: -13.9, z: 1.2, r: 0.7, n: 11, y: plateY, height: 0.22, size: 0.8, palette: [0xc8a6ff, 0xffc66a, 0xffffff] },
      { x: 16.4, z: 1.1, r: 0.7, n: 11, y: plateY, height: 0.22, size: 0.8, palette: [0xffc66a, 0x9ad8ff, 0xfff1c8] },
    ],
    petals: [
      { x: 0, z: 5.2, r: 5.0, n: 18, y: laneY, size: 0.07 },
      { x: -10, z: 10.4, r: 2.4, n: 10, y: deckY, size: 0.07 },
      { x: 10, z: 10.4, r: 2.4, n: 10, y: deckY, size: 0.07 },
      { x: 0, z: 1.4, r: 3.0, n: 10, y: plateY, size: 0.065 },
    ],
    puddles: [
      { x: -6.2, z: 4.3, rx: 0.6, rz: 0.28, y: laneY, color: 0xb8a8e8, opacity: 0.42 },
      { x: 8.4, z: 6.7, rx: 0.55, rz: 0.26, y: laneY, color: 0xb8a8e8, opacity: 0.42 },
    ],
    pebbles: [{ x: -10.0, z: 10.6, r: 1.2, n: 5, y: deckY, color: 0x6a6480 }, { x: 10.0, z: 10.6, r: 1.2, n: 5, y: deckY, color: 0x6a6480 }],
    air: {
      clouds: { n: 2, opacity: 0.07, size: 5, speed: 0.3, color: 0x0a0c20, y: deckY + 0.04, area: { minX: -24, maxX: 24, minZ: 1, maxZ: 12 } },
      butterflies: { box: { minX: -14, maxX: 14, minZ: 3.6, maxZ: 8.3 }, n: 4, colors: [0xffc66a, 0x9ad8ff, 0xc8a6ff], y: 1.05, scale: 0.85 },
      drifters: { box: { minX: -20, maxX: 20, minZ: 1.0, maxZ: 11 }, n: 20, colors: [0xffc66a, 0xff9a5a, 0xffe6b0], y: laneY + 0.3, h: 3.6, size: 0.05, speed: 0.5, fall: -0.1, kind: 'seed', emissive: 0xff8a3a, emissiveIntensity: 0.6 },
      birds: { n: 2, z: -13, y: 8.4, color: 0x1a1c3a, speed: 0.9, scale: 1.15 },
      glows: [
        { x: -8, z: 10.3, n: 12, color: 0xffc66a, rx: 5, rz: 0.6, y: deckY + 0.3, h: 1.6, size: 0.05 },
        { x: 8, z: 10.3, n: 12, color: 0xffc66a, rx: 5, rz: 0.6, y: deckY + 0.3, h: 1.6, size: 0.05 },
        { x: -13, z: 1.2, n: 8, color: 0xc8a6ff, rx: 3.5, rz: 0.8, y: plateY + 0.5, h: 1.4, size: 0.045, opacity: 0.7 },
        { x: 15, z: 1.1, n: 8, color: 0xffc66a, rx: 3.5, rz: 0.8, y: plateY + 0.5, h: 1.4, size: 0.045, opacity: 0.7 },
      ],
    },
  });
}
