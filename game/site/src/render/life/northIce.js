// The Lantern Ice Road (Northern Pack): a luminous polar night on violet lead
// water. Layers, far to near: a rose sunset halo and snow ridges, pale ice
// arches on the far floes, glowing warm channels and sunset pools between the
// plates, drifting ice slabs and snow-laden pines on the fringes, fishing
// holes and frost flowers on the snow lane, warm lantern posts with a string
// of bulbs, ice shards, drifting snow and ember sparks.
//
// Heights (region-local): lead water y = 0.02, floe tops y = 0.29 (snow lip
// above that), snow lane top y = 0.38, bridge planks y = 0.37, walk rect
// x -17.4..18.55, z 0.25..7.8. Everything solid taller than 0.28 m sits
// outside that rect by >= 0.3 m and clear of the four anchors.
import { commonLife } from './common.js';

const TAU = Math.PI * 2;
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

export default function dress(life) {
  const { m, rand, ctx, THREE } = life;
  const surf = (ctx._surfaces && ctx._surfaces[life.id]) || {};
  const LEAD = 0.02;      // lead water surface
  const FLOE = 0.29;      // bare floe top
  const LANE = 0.38;      // snow lane top

  const anchors = Object.values(ctx.anchors || {});
  const nearAnchor = (x, z, pad = 0.4) => anchors.some((a) => {
    const p = a.position || a;
    return Math.hypot(x - p.x, z - p.z) < ((a.radius ?? 1.7) + pad);
  });
  // Solid props: outside the walk band (+0.3 m) and clear of anchors.
  const solid = (x, z, pad = 0.3) => !life.inWalk(x, z, pad) && !nearAnchor(x, z, 0.4);
  // Mirror of open-world's carve rule: centres inside the play rect (+1.6 m)
  // never carve; outside it only the station-northIce swath (x = -15) bites.
  const carveSafe = (x, z) => (x >= -19.0 && x <= 20.15 && z >= -1.35 && z <= 9.4)
    || segDist(x, z, -15, 4, -15, 92) > 2.35;

  const snowMat = life.mat(0xe8eaff, { roughness: 0.82, emissive: 0x3a3a78, emissiveIntensity: 0.22 });
  const iceA = life.mat(0xdfe6ff, { roughness: 0.2, metalness: 0.05, emissive: 0x4a5a9a, emissiveIntensity: 0.28, opacity: 0.94 });
  const iceB = life.mat(0xb2c2f8, { roughness: 0.22, metalness: 0.05, emissive: 0x3a4a8a, emissiveIntensity: 0.24, opacity: 0.92 });
  const iceDeep = life.mat(0x8a9ae8, { roughness: 0.3, metalness: 0.05, emissive: 0x2a3470, emissiveIntensity: 0.25, opacity: 0.95 });
  const pineDark = life.mat(0x24405a, { roughness: 0.9, emissive: 0x0c1c2c, emissiveIntensity: 0.35 });
  const pineMid = life.mat(0x2f5068, { roughness: 0.9, emissive: 0x10263a, emissiveIntensity: 0.32 });
  const warmGlow = life.mat(0xffc490, { opacity: 0.42, flat: false, roughness: 1, polygonOffset: true, depthWrite: false, emissive: 0xff9a56, emissiveIntensity: 1.0 });
  const coolGlow = life.mat(0x9fd8ff, { opacity: 0.3, flat: false, roughness: 1, polygonOffset: true, depthWrite: false, emissive: 0x4fa6d8, emissiveIntensity: 0.5 });
  const darkWater = life.mat(0x16163e, { opacity: 0.86, flat: false, roughness: 0.3, polygonOffset: true, depthWrite: false });
  const flatMat = (color, opacity, extra = {}) => life.mat(color, { opacity, flat: false, roughness: 1, polygonOffset: true, depthWrite: false, ...extra });

  // ---------------------------------------------------------------------
  // 1. Horizon: sunset halo, low snow ridges, distant pines, ice arches.
  // ---------------------------------------------------------------------
  life.halo(-11.6, 2.9, -6.9, 3.2, { color: 0xffa868, opacity: 0.3, glow: 0.8, emissive: 0xff9a50 });
  life.halo(-11.6, 2.9, -6.7, 1.6, { color: 0xffe0b0, opacity: 0.5, glow: 1.0, emissive: 0xffc070 });
  life.halo(10.6, 2.6, -6.9, 2.3, { color: 0xff9fb4, opacity: 0.24, glow: 0.6, emissive: 0xff8aa0 });
  life.halo(19.6, 2.3, -6.8, 1.5, { color: 0x9aa8ff, opacity: 0.22, glow: 0.55, emissive: 0x7a8aff });
  life.halo(-0.6, 2.2, -6.8, 1.7, { color: 0xffc090, opacity: 0.26, glow: 0.65, emissive: 0xffa070 });

  // Soft snow ridge mounds in front of the hills (mid layer).
  for (const [x, z, rx, h] of [[-19, -8.2, 1.7, 0.95], [-10.5, -8.6, 2.1, 1.15], [-1.0, -8.0, 1.9, 1.0], [8.0, -8.5, 2.2, 1.2], [16.5, -8.2, 1.8, 1.0], [22.5, -7.6, 1.5, 0.85]]) {
    ctx.sphere(1, life.mat(0xb8b4f2, { roughness: 0.95, emissive: 0x3a3680, emissiveIntensity: 0.3 }), x, LEAD + 0.1, z, { scale: [rx, h, rx * 0.42], seg: 12, cast: false, rot: [0, rand() * 0.5, 0] });
    ctx.sphere(1, snowMat, x + rx * 0.2, LEAD + 0.1 + h * 0.42, z + 0.1, { scale: [rx * 0.72, h * 0.62, rx * 0.32], seg: 10, cast: false });
  }
  // Far pine silhouette on the ridge.
  for (let i = 0; i < 12; i += 1) {
    const x = -22 + i * 4.0 + (rand() - 0.5) * 1.6;
    const z = -8.0 - rand() * 1.3;
    const h = 1.4 + rand() * 1.4;
    ctx.cone(0.42 + rand() * 0.2, h, i % 2 ? pineDark : pineMid, x, LEAD + 0.4 + h * 0.5, z, { seg: 6, cast: false });
    ctx.cone(0.28 + rand() * 0.12, h * 0.5, snowMat, x, LEAD + 0.42 + h * 0.9, z, { seg: 6, cast: false });
  }
  // Pale ice arches (the plate's frozen gateways) standing on the far floes.
  const archMat = life.mat(0xc4c8ff, { roughness: 0.35, emissive: 0x4a4f9a, emissiveIntensity: 0.35, opacity: 0.95 });
  const archTop = life.mat(0xe6e9ff, { roughness: 0.4, emissive: 0x5a5f9a, emissiveIntensity: 0.3 });
  const iceArch = (x, z, w, h, thick) => {
    const g = ctx.group('Ice arch', x, LEAD, z);
    for (const s of [-1, 1]) {
      ctx.cyl(thick * 0.72, thick * 1.25, h, archMat, s * w * 0.5, h * 0.5, 0, { parent: g, seg: 7, rot: [0, rand() * 3, s * 0.05], cast: false });
      ctx.sphere(thick * 1.25, snowMat, s * w * 0.5, h + 0.05, 0, { parent: g, scale: [1.1, 0.4, 1.0], seg: 8, cast: false });
    }
    ctx.torus(w * 0.5, thick, archMat, 0, h, 0, { parent: g, arc: Math.PI, seg: 18, cast: false });
    ctx.torus(w * 0.5, thick * 0.42, archTop, 0, h + thick * 0.78, 0, { parent: g, arc: Math.PI, seg: 16, cast: false });
    return g;
  };
  iceArch(-11.6, -4.5, 6.4, 1.9, 0.42);
  iceArch(10.2, -4.6, 5.4, 2.2, 0.45);
  iceArch(19.2, -4.4, 4.2, 1.6, 0.36);
  // Broken piers beside the smallest arch.
  ctx.cyl(0.3, 0.44, 1.0, archMat, 21.8, LEAD + 0.5, -4.4, { seg: 6, rot: [0.12, 0, -0.1], cast: false });
  ctx.cyl(0.26, 0.4, 0.6, archMat, 6.9, LEAD + 0.3, -4.3, { seg: 6, rot: [-0.1, 0, 0.14], cast: false });

  // ---------------------------------------------------------------------
  // 2. Glowing water: warm sunset pools on the open lead and in the gaps
  //    between plates, with thin broken-ice cracks.
  // ---------------------------------------------------------------------
  const warmPools = [
    [-13.6, 8.9, 2.0, 0.42], [-2.8, 8.35, 2.2, 0.36], [6.6, 9.0, 1.9, 0.4], [12.9, 8.5, 1.6, 0.34],
    [-19.2, 10.6, 1.3, 0.4], [1.6, 11.0, 1.5, 0.36], [10.2, 11.2, 1.3, 0.34],
    [-6.05, 1.25, 0.42, 1.55], [3.35, 0.95, 0.42, 1.45], [12.4, 0.9, 0.3, 1.1],
    [-6.4, -6.1, 3.0, 0.5], [4.0, -5.8, 2.6, 0.45], [13.0, -6.0, 2.2, 0.42], [-14.0, -5.9, 1.8, 0.36],
  ];
  for (const [x, z, rx, rz] of warmPools) {
    if (!carveSafe(x, z) || nearAnchor(x, z, 0.1)) continue;
    life.puddle(x, z, rx, rz, { y: LEAD + 0.012, color: 0xff9a6c, opacity: 0.55, ripples: rx > 0.5 });
    life.disc(x, LEAD + 0.03, z, rx * 0.74, rz * 0.56, flatMat(0xffc088, 0.5, { emissive: 0xff8a4c, emissiveIntensity: 1.15 }), { receive: false });
    life.disc(x, LEAD + 0.034, z, rx * 0.38, rz * 0.26, flatMat(0xffeacc, 0.55, { emissive: 0xffb46c, emissiveIntensity: 1.3 }), { receive: false });
  }
  // Broken-ice cracks on the water (thin pale slivers).
  const crackMat = flatMat(0xbcd4ff, 0.5, { emissive: 0x6a90e0, emissiveIntensity: 0.5 });
  for (const [x, z, len, rot] of [[-11.0, 9.9, 1.7, 0.25], [-6.2, 8.9, 1.2, -0.4], [2.0, 9.8, 1.6, 0.5], [8.6, 8.8, 1.1, -0.2], [15.4, 9.7, 1.4, 0.35], [-16.4, 11.0, 1.0, -0.5], [5.6, 11.1, 1.3, 0.15], [-9.4, -6.7, 1.5, 0.3], [8.8, -6.6, 1.4, -0.25], [17.0, -5.8, 1.1, 0.45]]) {
    if (!carveSafe(x, z)) continue;
    life.disc(x, LEAD + 0.034, z, len, 0.035, crackMat, { rot, seg: 8, receive: false });
    life.disc(x + len * 0.42, LEAD + 0.034, z + len * 0.28, len * 0.42, 0.028, crackMat, { rot: rot + 0.7, seg: 6, receive: false });
  }
  // Snow skim / frost drifts on the open lead around the plates.
  for (const [x, z, rx, rz] of [[-16.2, 11.3, 1.8, 0.5], [-3.6, 10.3, 1.6, 0.45], [6.4, 11.6, 1.8, 0.45], [15.6, 11.2, 1.5, 0.4], [-11.4, -6.6, 1.8, 0.4], [1.0, -7.0, 1.6, 0.4], [10.4, -6.5, 1.6, 0.36]]) {
    if (!carveSafe(x, z)) continue;
    life.patch(x, z, rx, rz, { y: LEAD + 0.012, color: 0xc4c8ff, opacity: 0.3, blobs: 2, lift: 0.008 });
  }

  // ---------------------------------------------------------------------
  // 3. Drifting ice slabs + ice shards on the fringes (south and north).
  // ---------------------------------------------------------------------
  const slab = (x, z, w, d, rot, top = 0.13) => {
    if (!carveSafe(x, z) || nearAnchor(x, z, 0.3)) return;
    const g = ctx.group('Drifting ice slab', x, LEAD, z);
    ctx.box(w, top, d, surf.ice ?? iceDeep, 0, top / 2, 0, { parent: g, rot: [0, rot, 0], cast: false });
    ctx.box(w * 0.62, 0.04, d * 0.5, snowMat, w * 0.1, top + 0.018, -d * 0.08, { parent: g, rot: [0, rot, 0], cast: false });
    ctx.box(w * 0.3, 0.035, d * 0.34, iceA, -w * 0.26, top + 0.016, d * 0.16, { parent: g, rot: [0, rot, 0], cast: false });
  };
  let i2 = 0;
  for (const [x, z, w, d, rot] of [[-15.4, 9.6, 3.2, 1.3, 0.2], [-5.4, 10.7, 2.6, 1.1, -0.3], [3.0, 9.6, 2.2, 0.95, 0.4], [9.6, 10.7, 2.8, 1.1, -0.2], [17.4, 10.6, 2.2, 1.0, 0.3], [-18.6, 12.0, 1.8, 0.9, -0.4], [13.0, 12.0, 1.9, 0.85, 0.5], [-10.6, -6.4, 2.4, 1.0, 0.3], [6.6, -6.6, 2.2, 0.95, -0.25], [15.4, -6.2, 1.9, 0.9, 0.2], [-2.2, -7.6, 1.8, 0.8, -0.35]]) {
    slab(x, z, w, d, rot); i2 += 1;
  }

  const shardCluster = (x, z, y, s) => {
    if (!carveSafe(x, z) || nearAnchor(x, z, 0.25)) return;
    // snow skerry under the shards
    life.disc(x, y + 0.03, z, 0.62 * s, 0.46 * s, snowMat, { seg: 12, receive: false });
    for (let i = 0; i < 4; i += 1) {
      const a = rand() * TAU, r = rand() * 0.36 * s;
      const h = (0.45 + rand() * 0.8) * s;
      ctx.cone(0.1 * s + rand() * 0.05, h, [iceA, iceB, iceDeep][i % 3], x + Math.cos(a) * r, y + h * 0.42, z + Math.sin(a) * r, { seg: 5, rot: [(rand() - 0.5) * 0.5, rand() * 6, (rand() - 0.5) * 0.5], cast: false });
    }
  };
  for (const [x, z, y, s] of [[-17.8, 8.7, LEAD, 1.0], [-9.6, 9.1, LEAD, 0.85], [-2.8, 11.5, LEAD, 0.95], [6.2, 11.7, LEAD, 1.05], [11.2, 11.8, LEAD, 0.9], [16.2, 11.4, LEAD, 1.0], [20.9, 9.8, LEAD, 0.9], [-20.8, 9.4, LEAD, 0.95], [-19.6, -3.0, LEAD, 0.95], [-4.8, -7.3, LEAD, 0.9], [4.2, -7.5, LEAD, 1.0], [11.4, -7.2, LEAD, 0.9], [19.6, -6.2, LEAD, 1.0], [21.0, 0.6, LEAD, 0.85]]) {
    shardCluster(x, z, y, s);
  }

  // ---------------------------------------------------------------------
  // 4. Snow-laden pines and frost flowers on the fringes.
  // ---------------------------------------------------------------------
  const pine = (x, z, y, s) => {
    if (!carveSafe(x, z) || nearAnchor(x, z, 0.4)) return;
    const g = ctx.group('Snow pine', x, y, z);
    ctx.cyl(0.09 * s, 0.13 * s, 0.5 * s, surf.bark ?? m.woodDark, 0, 0.25 * s, 0, { parent: g, seg: 6, cast: false });
    const tiers = [[0.52, 0.72, 0.62], [0.42, 0.62, 1.02], [0.3, 0.56, 1.42]];
    tiers.forEach(([r, h, cy], i) => {
      ctx.cone(r * s, h * s, i % 2 ? pineMid : pineDark, 0, cy * s, 0, { parent: g, seg: 7, rot: [0, rand() * 3, 0], cast: false });
      ctx.cone(r * s * 0.66, h * s * 0.5, snowMat, 0, (cy + h * 0.32) * s, 0, { parent: g, seg: 7, rot: [0, rand() * 3, 0], cast: false });
    });
    return g;
  };
  for (const [x, z, s] of [[-19.6, 3.6, 1.05], [-19.0, 7.0, 0.9], [-17.6, 12.0, 1.15], [-12.4, 11.6, 0.95], [-7.8, 9.6, 1.05], [-0.6, 11.9, 1.0], [4.6, 10.3, 0.85], [8.4, 11.9, 1.1], [13.8, 10.4, 0.95], [19.2, 11.4, 1.05], [21.2, 6.4, 0.95], [-18.8, -2.2, 1.05], [-9.4, -7.8, 1.1], [0.2, -7.9, 0.95], [7.6, -8.0, 1.05], [16.4, -7.6, 0.95], [21.4, -3.4, 1.0]]) {
    pine(x, z, LEAD, s);
  }
  const frostBed = (x, z, y, r, n) => {
    if (!carveSafe(x, z) || nearAnchor(x, z, 0.15)) return;
    life.disc(x, y + 0.026, z, r * 1.25, r * 0.85, life.mat(0xc4ccff, { opacity: 0.42, flat: false, roughness: 0.9, polygonOffset: true, depthWrite: false }), { seg: 12, receive: false });
    life.flowerBed(x, z, r, { y: y + 0.03, count: n, palette: [0xd8e6ff, 0xbfe0ff, 0xffffff, 0xe8d8ff], height: 0.22, size: 0.8 });
  };
  for (const [x, z, y, r, n] of [[-14.6, 10.7, LEAD, 0.9, 8], [-5.8, 9.8, LEAD, 0.8, 7], [2.6, 10.5, LEAD, 0.9, 8], [9.0, 9.6, LEAD, 0.8, 7], [14.8, 10.2, LEAD, 0.8, 7], [-10.6, -5.9, LEAD, 0.9, 8], [-1.0, -6.7, LEAD, 0.8, 7], [9.2, -5.8, LEAD, 0.8, 7]]) {
    frostBed(x, z, y, r, n);
  }

  // ---------------------------------------------------------------------
  // 5. Snow lane: fishing holes, pressure cracks, frost tufts, lantern posts
  //    with a string of warm bulbs along the south lip.
  // ---------------------------------------------------------------------
  const holes = [];
  for (const [x, z, r] of [[-13.2, 5.25, 0.34], [-3.5, 5.15, 0.3], [5.1, 5.3, 0.36], [10.9, 5.2, 0.3]]) {
    life.disc(x, LANE + 0.012, z, r * 1.34, r * 1.22, flatMat(0xe4eaff, 0.8), { seg: 16, receive: false });
    life.disc(x, LANE + 0.016, z, r, r * 0.88, darkWater, { seg: 16, receive: false });
    life.disc(x, LANE + 0.02, z, r * 0.62, r * 0.5, flatMat(0x8fd8ff, 0.4, { emissive: 0x4fa6e0, emissiveIntensity: 0.7 }), { seg: 14, receive: false });
    holes.push({ x, z, r });
  }
  // ripples inside the holes
  {
    const rings = [];
    for (const h of holes) {
      for (let i = 0; i < 2; i += 1) {
        const rm = new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0, depthWrite: false });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 4, 18), rm);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(h.x, LANE + 0.026, h.z);
        ctx.root.add(ring);
        rings.push({ ring, h, ph: i * 0.5 + rand() * 0.4 });
      }
    }
    life.animate((t) => {
      for (const { ring, h, ph } of rings) {
        const k = (t * 0.35 + ph) % 1;
        const s = h.r * (0.25 + k * 0.75);
        ring.scale.set(s, s * 0.88, 1);
        ring.material.opacity = 0.55 * (1 - k) * Math.min(1, k * 6);
      }
    });
    for (const h of holes) life.glows(h.x, h.z, { count: 4, color: 0xbfe8ff, rx: h.r * 0.8, rz: h.r * 0.5, y: LANE + 0.06, height: 0.45, size: 0.035, opacity: 0.8 });
  }
  // Pressure cracks across the snow lane.
  for (const [x, rot, len] of [[-9.2, 0.25, 0.75], [0.8, -0.2, 0.9], [8.0, 0.35, 0.7], [-15.6, -0.3, 0.5], [15.6, 0.2, 0.45]]) {
    life.disc(x, LANE + 0.012, 5.25 + (rand() - 0.5) * 0.4, len, 0.028, flatMat(0x9ab4ea, 0.42), { rot, seg: 8, receive: false });
  }
  // Thin frost tufts hugging the lane's own edges (short; on the 0.38 snow).
  life.grassField({ minX: -14.6, maxX: 14.6, minZ: 4.64, maxZ: 4.78 }, { y: LANE - 0.01, tufts: 22, perTuft: 4, height: 0.15, colors: [0xc8d6ff, 0xa8c0f0, 0xe6ecff], tuftRadius: 0.14, sway: 0.006, phase: 1.3 });
  life.grassField({ minX: -14.6, maxX: 14.6, minZ: 5.72, maxZ: 5.87 }, { y: LANE - 0.01, tufts: 22, perTuft: 4, height: 0.15, colors: [0xc8d6ff, 0xa8c0f0, 0xe6ecff], tuftRadius: 0.14, sway: 0.006, phase: 2.1 });
  // Small drifts against the lane lip.
  for (const [x, rx] of [[-10.2, 0.9], [-1.8, 0.8], [2.8, 0.7], [8.6, 0.9], [12.4, 0.7]]) {
    life.disc(x, LANE + 0.014, 5.94, rx, 0.16, flatMat(0xf2f4ff, 0.62), { seg: 12, receive: false });
    life.disc(x, LANE + 0.014, 4.56, rx * 0.85, 0.13, flatMat(0xf2f4ff, 0.5), { seg: 12, receive: false });
  }

  // Lantern posts on the south fringe + a string of warm bulbs between them.
  life.lantern(-13.4, 8.6, { y: LEAD, color: 0xffb070, intensity: 1.3, distance: 8.5, height: 2.6, emissive: 2.3 });
  life.lantern(13.6, 8.7, { y: LEAD, color: 0xffb070, intensity: 1.3, distance: 8.5, height: 2.6, emissive: 2.3 });
  life.lantern(0.0, 8.6, { y: LEAD, color: 0xffc890, light: false, height: 2.4, emissive: 2.0 });
  {
    const x0 = -13.4, x1 = 13.6, z0 = 8.6, z1 = 8.7, y = 2.62, sag = 0.62;
    const pts = [];
    for (let i = 0; i <= 12; i += 1) {
      const k = i / 12;
      pts.push([x0 + (x1 - x0) * k, y - Math.sin(k * Math.PI) * sag, z0 + (z1 - z0) * k]);
    }
    const g = ctx.group('Lantern string');
    ctx.tube(pts, 0.016, m.brass, { parent: g, segments: 30, radial: 4, cast: false });
    const count = 30;
    const inst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), count);
    inst.frustumCulled = false; inst.castShadow = false;
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    const warm = [0xffc078, 0xffa860, 0xffdca0, 0xfff0c8];
    for (let i = 0; i < count; i += 1) {
      const k = (i + 0.5) / count;
      dummy.position.set(x0 + (x1 - x0) * k, y - Math.sin(k * Math.PI) * sag - 0.1, z0 + (z1 - z0) * k);
      dummy.scale.setScalar(0.72 + rand() * 0.55);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, col.setHex(warm[Math.floor(rand() * warm.length)]));
    }
    inst.instanceMatrix.needsUpdate = true; inst.instanceColor.needsUpdate = true;
    g.add(inst);
  }
  // Warm pools of lantern light on the water under the two lit posts.
  life.disc(-13.4, LEAD + 0.036, 8.6, 1.5, 0.7, warmGlow, { receive: false });
  life.disc(13.6, LEAD + 0.036, 8.7, 1.5, 0.7, warmGlow, { receive: false });

  // Small warm ember-lamps standing on the fringes (emissive, no lights).
  const emberMat = life.mat(0xffc078, { emissive: 0xff8a3a, emissiveIntensity: 1.9, roughness: 0.5, flat: false });
  for (const [x, z, y] of [[-7.4, 8.4, LEAD], [7.0, 8.45, LEAD], [-19.2, 5.2, LEAD], [21.2, 4.0, LEAD], [-16.4, -0.4, LEAD], [18.8, -0.6, LEAD]]) {
    if (!carveSafe(x, z)) continue;
    ctx.cyl(0.06, 0.09, 0.34, m.brass, x, y + 0.17, z, { seg: 6, cast: false });
    ctx.sphere(0.1, emberMat, x, y + 0.42, z, { seg: 8, scale: [1, 1.2, 1], cast: false });
    life.disc(x, y + 0.045, z, 0.5, 0.34, warmGlow, { receive: false });
  }

  // ---------------------------------------------------------------------
  // 6. Shared ground cover and moving air.
  // ---------------------------------------------------------------------
  const snowGrass = [0xb8c8f0, 0xd0dcff, 0x9ab4e8, 0xe6ecff];
  for (const [x0, x1, z0, z1, tufts] of [[-19.4, -12.0, 8.2, 9.6, 7], [-9.0, 1.0, 8.8, 9.7, 7], [2.0, 9.0, 8.2, 9.3, 7], [10.0, 19.6, 8.6, 9.7, 8], [-20.0, -8.0, 11.6, 12.6, 7], [-4.0, 8.0, 11.9, 12.7, 7], [10.0, 20.4, 11.8, 12.6, 6], [-20.4, -16.0, -5.4, -1.4, 5], [-8.0, 0.8, -7.6, -6.2, 6], [4.0, 13.0, -7.8, -6.2, 7], [15.0, 20.6, -7.2, -5.4, 5]]) {
    if (!carveSafe((x0 + x1) / 2, (z0 + z1) / 2)) continue;
    life.grassField({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }, { y: LEAD, tufts, perTuft: 5, height: 0.34, colors: snowGrass, tuftRadius: 0.36, exclude: (x, z) => nearAnchor(x, z, 0.25), phase: rand() * 6 });
  }

  // ---------------------------------------------------------------------
  // 7. Fourth-pass polar dressing: ice hares at the warm leads, aurora
  //    curtains and sunset streaks, icicles and snow caps, a wrecked sledge
  //    camp, far ice ruins, more pines and drifting lanterns. All groups are
  //    visual only (noBlocker) and sit off the snow lane or above the air.
  // ---------------------------------------------------------------------
  // 7a. Big-eared ice hares surfacing in the warm pools with breath and ripples.
  {
    const hares = ctx.group('Ice hares');
    hares.userData.noBlocker = true;
    // Same coat as the two surfacing hares in detail/districts.js so the
    // whole pack reads as one family: slate-blue fur, pale belly, rust ruff.
    const hareFur = life.mat(0x3d4a78, { flat: false, roughness: 0.8, emissive: 0x151a34, emissiveIntensity: 0.35 });
    const harePale = life.mat(0xd8d4ee, { flat: false, roughness: 0.85 });
    const hareInner = life.mat(0xf0c8c8, { flat: false, roughness: 0.8 });
    const hareRuff = life.mat(0xf08a4a, { flat: false, roughness: 0.7, emissive: 0x6a2a10, emissiveIntensity: 0.35 });
    const eyeMat = life.mat(0x16163a, { flat: false, roughness: 0.25 });
    const ringMatBase = new THREE.MeshBasicMaterial({ color: 0xe6ecff, transparent: true, opacity: 0.5, depthWrite: false });
    const hareList = [];
    const iceHare = (x, z, y, s, rotY, phase) => {
      const g = ctx.group('Ice hare', x, y, z, hares);
      g.rotation.y = rotY;
      g.scale.setScalar(s);
      ctx.sphere(0.36, hareFur, 0, 0.3, 0, { parent: g, scale: [0.9, 1.25, 0.9], seg: 12 });
      ctx.sphere(0.28, hareFur, 0, 0.74, 0.06, { parent: g, scale: [0.94, 0.94, 1.04], seg: 12 });
      ctx.sphere(0.16, harePale, 0, 0.67, 0.28, { parent: g, scale: [0.86, 0.72, 0.95], seg: 10 });
      ctx.sphere(0.05, eyeMat, 0, 0.72, 0.42, { parent: g, seg: 7 });
      for (const sx of [-0.16, 0.16]) ctx.sphere(0.038, eyeMat, sx, 0.83, 0.23, { parent: g, seg: 7 });
      ctx.torus(0.3, 0.1, hareRuff, 0, 0.52, 0.06, { parent: g, rot: [Math.PI / 2 - 0.35, 0, 0], seg: 16, cast: false });
      const ears = [];
      for (const sx of [-1, 1]) {
        const ear = ctx.group('Hare ear', sx * 0.16, 1.0, -0.04, g);
        ctx.cone(0.135, 0.78, hareFur, 0, 0.34, 0, { parent: ear, scale: [1, 1, 0.36], rot: [0.12, 0, sx * -0.2], seg: 8 });
        ctx.cone(0.085, 0.56, hareInner, 0, 0.32, 0.035, { parent: ear, scale: [1, 1, 0.3], rot: [0.12, 0, sx * -0.2], seg: 7 });
        ears.push({ ear, sx });
      }
      for (const sx of [-0.26, 0.26]) ctx.sphere(0.12, harePale, sx, 0.14, 0.16, { parent: g, scale: [0.9, 0.7, 1.3], seg: 8 });
      const rings = [];
      for (let i = 0; i < 3; i += 1) {
        const rm = ringMatBase.clone();
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 4, 20), rm);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, 0.02, 0);
        g.add(ring);
        rings.push({ ring, ph: i / 3 });
      }
      hareList.push({ g, ears, rings, baseY: y, ph: phase });
    };
    iceHare(-2.8, 8.5, LEAD, 1.28, 0.25, 0.4);
    iceHare(6.6, 9.05, LEAD, 1.05, -0.3, 1.9);
    iceHare(12.9, 8.6, LEAD, 0.95, 0.15, 3.1);
    iceHare(-6.4, -5.6, LEAD, 1.5, 0.1, 4.4);
    iceHare(13.0, -5.5, LEAD, 1.2, -0.2, 5.2);
    life.animate((t) => {
      for (const h of hareList) {
        h.g.position.y = h.baseY + Math.sin(t * 0.55 + h.ph) * 0.035;
        for (const { ear, sx } of h.ears) ear.rotation.z = sx * (0.06 + Math.sin(t * 0.9 + h.ph + sx) * 0.09);
        for (const { ring, ph } of h.rings) {
          const k = ((t * 0.22 + ph + h.ph * 0.1) % 1 + 1) % 1;
          const sc = 0.6 + k * 1.5;
          ring.scale.set(sc, sc * 0.82, 1);
          ring.material.opacity = 0.5 * (1 - k) * Math.min(1, k * 5);
        }
      }
    });
    for (const [x, y, z] of [[-2.8, LEAD + 1.25, 8.95], [6.6, LEAD + 1.05, 9.45], [12.9, LEAD + 0.95, 9.05]]) {
      life.steam(x, y, z, { count: 3, color: 0xf2f4ff, opacity: 0.2, height: 0.9, size: 0.16, spread: 0.16, life: 2.2 });
    }
    // Little snow pups that hop on the floe edges.
    const pups = [[-15.4, 4.4, 0.4], [2.2, 6.1, 2.0], [9.8, 2.6, 3.3], [14.6, 4.2, 1.1], [-8.8, 2.4, 4.2]];
    const pupList = [];
    for (const [x, z, ph] of pups) {
      const g = ctx.group('Snow pup', x, LEAD + 0.26, z, hares);
      g.scale.setScalar(0.42);
      ctx.sphere(0.24, harePale, 0, 0.2, 0, { parent: g, scale: [1, 0.9, 1.2], seg: 10 });
      ctx.sphere(0.18, harePale, 0, 0.44, 0.18, { parent: g, scale: [0.95, 0.95, 1.0], seg: 10 });
      for (const sx of [-0.1, 0.1]) {
        ctx.cone(0.075, 0.42, hareFur, sx, 0.68, 0.14, { parent: g, scale: [1, 1, 0.4], rot: [0.14, 0, sx * -0.22], seg: 7 });
        ctx.sphere(0.026, eyeMat, sx * 0.9, 0.48, 0.31, { parent: g, seg: 6 });
      }
      ctx.sphere(0.04, hareInner, 0, 0.4, 0.33, { parent: g, seg: 6 });
      pupList.push({ g, baseY: LEAD + 0.26, ph });
    }
    life.animate((t) => {
      for (const p of pupList) {
        const hop = Math.abs(Math.sin(t * 1.6 + p.ph));
        p.g.position.y = p.baseY + hop * 0.16;
        p.g.rotation.x = -hop * 0.12;
      }
    });
  }

  // 7b. Aurora curtains and long sunset streaks over the ridge.
  {
    const sky = ctx.group('Aurora curtains');
    sky.userData.noBlocker = true;
    const cols = [0x8be9d6, 0x9fb8ff, 0xc89cff, 0xff9fc8, 0x9ff0d0];
    const curtains = [];
    for (let i = 0; i < 6; i += 1) {
      const mm = new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true, opacity: 0.07 + (i % 3) * 0.015, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
      const w = 13 + (i % 3) * 4;
      const mesh = ctx.plane(w, 4.6 + (i % 2) * 1.4, mm, -21 + i * 8.2, 10.6 + (i % 2) * 1.1, -18.4 - i * 0.25, { parent: sky, rot: [0, 0, -0.16 + i * 0.07], cast: false, sx: 10, sy: 2 });
      mesh.renderOrder = 1;
      curtains.push({ mm, mesh, base: mm.opacity, ph: i * 1.3 });
    }
    life.animate((t) => {
      for (const c of curtains) {
        c.mm.opacity = c.base * (0.7 + 0.3 * Math.sin(t * 0.19 + c.ph));
        c.mesh.position.x += Math.sin(t * 0.08 + c.ph) * 0.004;
      }
    });
    const streakCols = [0xff9a6c, 0xffb48a, 0xd88ac8, 0x8a7ad8];
    for (let i = 0; i < 7; i += 1) {
      const mm = new THREE.MeshBasicMaterial({ color: streakCols[i % 4], transparent: true, opacity: 0.13 + (i % 2) * 0.05, depthWrite: false, fog: false });
      const mesh = ctx.plane(9 + (i % 3) * 3, 0.9 + (i % 2) * 0.35, mm, -24 + i * 8, 5.6 + (i % 3) * 0.9, -17.2 - (i % 2) * 0.6, { parent: sky, rot: [0.05, 0, -0.06 + (i % 2) * 0.12], cast: false });
      mesh.renderOrder = 0;
    }
  }

  // 7c. Icicles and snow caps on the arches, the survey mast and the floe lips.
  {
    const trim = ctx.group('Ice trimmings');
    trim.userData.noBlocker = true;
    const iceMat = life.mat(0xcfe4ff, { flat: false, roughness: 0.25, metalness: 0.05, emissive: 0x5a7ad0, emissiveIntensity: 0.3, opacity: 0.92 });
    const arches = [[-11.6, -4.5, 6.4, 1.9], [10.2, -4.6, 5.4, 2.2], [19.2, -4.4, 4.2, 1.6]];
    const icicleSpots = [];
    const capList = [];
    for (const [cx, cz, w, h] of arches) {
      const r = w * 0.5;
      for (let i = 0; i < 9; i += 1) {
        const a = 0.16 + (i / 8) * (Math.PI - 0.32);
        icicleSpots.push([cx + Math.cos(a) * r, LEAD + h + Math.sin(a) * r - 0.1, cz + 0.28, 0.3 + rand() * 0.42]);
      }
      for (let i = 0; i < 5; i += 1) {
        const a = 0.55 + (i / 4) * (Math.PI - 1.1);
        capList.push([cx + Math.cos(a) * r, LEAD + h + Math.sin(a) * r + 0.16, cz, 0.68 + (i % 2) * 0.14]);
      }
    }
    for (let i = 0; i < 7; i += 1) icicleSpots.push([-13.2 + i * 0.56, 0.35 + 4.75 - 0.15, 6.65 + (rand() - 0.5) * 0.2, 0.26 + rand() * 0.36]);
    for (let i = 0; i < 5; i += 1) icicleSpots.push([-12.6 + i * 0.52, 0.35 + 3.62 - 0.14, 6.65 + (rand() - 0.5) * 0.18, 0.22 + rand() * 0.3]);
    for (let i = 0; i < 14; i += 1) icicleSpots.push([-16.8 + i * 2.5 + (rand() - 0.5) * 0.7, 0.32, 7.9 + rand() * 0.5, 0.14 + rand() * 0.14]);
    for (const [mx, my, mw] of [[-11.5, 0.35 + 4.75, 3.7], [-11.5, 0.35 + 3.62, 2.5]]) {
      for (let i = 0; i < 4; i += 1) capList.push([mx - mw * 0.36 + i * mw * 0.24, my + 0.15, 6.65, 0.42]);
    }
    capList.push([-11.5, 0.35 + 6.15, 6.65, 0.38]);
    capList.push([-11.5, LEAD + 0.1, 6.65, 1.05]);
    const icGeo = new THREE.ConeGeometry(0.055, 1, 5);
    const ics = new THREE.InstancedMesh(icGeo, iceMat, icicleSpots.length);
    ics.name = 'Icicles';
    ics.castShadow = false;
    const dummy = new THREE.Object3D();
    icicleSpots.forEach(([px, py, pz, len], i) => {
      dummy.position.set(px, py - len * 0.5, pz);
      dummy.rotation.set(Math.PI, rand() * TAU, 0);
      dummy.scale.set(len * 1.35, len, len * 1.35);
      dummy.updateMatrix();
      ics.setMatrixAt(i, dummy.matrix);
    });
    ics.instanceMatrix.needsUpdate = true;
    trim.add(ics);
    const capGeo = new THREE.SphereGeometry(1, 8, 6);
    const caps = new THREE.InstancedMesh(capGeo, snowMat, capList.length);
    caps.name = 'Snow caps';
    caps.castShadow = false;
    capList.forEach(([px, py, pz, s2], i) => {
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, rand() * TAU, 0);
      dummy.scale.set(s2, s2 * 0.32, s2);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    });
    caps.instanceMatrix.needsUpdate = true;
    trim.add(caps);
  }

  // 7d. The wrecked sledge camp: sledge, ice-block cairns, a frozen letter,
  //     a stool and pail, and a trail of footprints in the snow.
  {
    const camp = ctx.group('Ice camp');
    camp.userData.noBlocker = true;
    const sled = ctx.group('Wrecked sledge', -9.6, LEAD + 0.2, 9.0, camp);
    sled.rotation.y = 0.35; sled.rotation.z = 0.06;
    for (const sz of [-0.42, 0.42]) ctx.tube([[-1.35, 0.06, sz], [-1.3, 0.16, sz], [1.2, 0.16, sz], [1.5, 0.3, sz]], 0.055, m.woodDark, { parent: sled, segments: 14, radial: 6 });
    for (let i = 0; i < 5; i += 1) ctx.box(0.36, 0.05, 0.9, surf.timber ?? (i % 2 ? m.wood : m.woodDark), -0.95 + i * 0.44, 0.22, 0, { parent: sled, rot: [0, 0, (i - 2) * 0.01] });
    ctx.box(0.62, 0.52, 0.62, surf.timber ?? m.wood, -0.5, 0.52, 0.02, { parent: sled, rot: [0, 0.2, 0] });
    ctx.box(0.64, 0.07, 0.64, m.brass, -0.5, 0.79, 0.02, { parent: sled, rot: [0, 0.2, 0], cast: false });
    ctx.cyl(0.2, 0.2, 0.86, m.coral, 0.62, 0.33, -0.12, { parent: sled, rot: [0, 0.1, Math.PI / 2], seg: 10 });
    ctx.torus(0.2, 0.03, m.clothCream, 0.62, 0.33, 0.14, { parent: sled, rot: [0, 0.1, 0], seg: 10, cast: false });
    ctx.torus(0.2, 0.03, m.clothCream, 0.62, 0.33, -0.38, { parent: sled, rot: [0, 0.1, 0], seg: 10, cast: false });
    ctx.tube([[1.5, 0.3, 0.42], [1.75, 0.25, 0.2], [1.9, 0.05, 0]], 0.024, m.clothCream, { parent: sled, segments: 8, cast: false });
    ctx.sphere(0.1, emberMat, 0.95, 0.62, 0.12, { parent: sled, seg: 8, cast: false });
    life.disc(-9.6, LEAD + 0.045, 9.0, 1.0, 0.6, warmGlow, { receive: false });

    const cairn = ctx.group('Ice-block cairn', 15.6, LEAD + 0.05, 9.4, camp);
    const bits = [[0, 0.24, 0, 0.62, 0.44, 0.5, 0.2], [-0.12, 0.64, 0.06, 0.5, 0.36, 0.42, -0.3], [0.14, 0.96, 0.0, 0.38, 0.3, 0.34, 0.15], [-0.02, 1.24, 0.05, 0.26, 0.24, 0.24, 0.4]];
    for (const [bx, by, bz, sx, sy, sz, ry] of bits) ctx.box(sx, sy, sz, iceA, bx, by, bz, { parent: cairn, rot: [0.05, ry, 0.04] });
    ctx.tube([[0, 1.3, 0], [0.1, 1.7, 0.04], [0.24, 1.86, 0.02]], 0.02, m.brass, { parent: cairn, segments: 8, cast: false });
    ctx.box(0.34, 0.2, 0.02, m.coral, 0.36, 1.82, 0.02, { parent: cairn, rot: [0, 0, -0.2] });

    const note = ctx.group('Frozen letter', 9.4, LEAD + 0.05, 9.6, camp);
    note.rotation.y = -0.3;
    ctx.plane(0.56, 0.38, life.mat(0xfff4dc, { flat: false, roughness: 0.8, emissive: 0x8a6a40, emissiveIntensity: 0.3 }), 0, 0.05, 0, { parent: note, rot: [-Math.PI / 2 - 0.06, 0, 0] });
    ctx.sphere(0.07, life.mat(0xd85a4a, { flat: false, roughness: 0.6, emissive: 0x7a2a20, emissiveIntensity: 0.35 }), 0.22, 0.075, 0.12, { parent: note, seg: 8, cast: false });
    life.disc(9.4, LEAD + 0.03, 9.6, 0.95, 0.6, coolGlow, { receive: false });

    const stool = ctx.group('Fishing stool and pail', -13.6, LEAD + 0.02, 8.45, camp);
    ctx.cyl(0.26, 0.3, 0.07, surf.timber ?? m.wood, 0, 0.36, 0, { parent: stool, seg: 11 });
    for (let i = 0; i < 3; i += 1) {
      const a = i * TAU / 3 + 0.4;
      ctx.beam([Math.cos(a) * 0.2, 0.33, Math.sin(a) * 0.2], [Math.cos(a) * 0.3, 0.0, Math.sin(a) * 0.3], 0.028, 0.024, m.woodDark, { parent: stool, seg: 5 });
    }
    ctx.cyl(0.17, 0.14, 0.3, m.iron, 0.5, 0.16, 0.12, { parent: stool, seg: 10 });
    ctx.torus(0.17, 0.022, m.brass, 0.5, 0.31, 0.12, { parent: stool, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
    ctx.tube([[0.5, 0.31, 0.12], [0.38, 0.52, 0.12], [0.5, 0.6, 0.12], [0.62, 0.52, 0.12], [0.5, 0.31, 0.12]], 0.014, m.brass, { parent: stool, segments: 12, radial: 4, cast: false });
    ctx.beam([-0.5, 0.1, 0.3], [-0.05, 1.2, 1.4], 0.018, 0.012, m.woodDark, { parent: stool, seg: 5 });
    ctx.tube([[-0.05, 1.2, 1.4], [-0.02, 1.26, 1.55], [0.04, 1.1, 1.74]], 0.012, m.clothCream, { parent: stool, segments: 8, radial: 4, cast: false });

    // Trail of footprints from the lane edge to the sledge.
    const prints = [];
    for (let i = 0; i < 12; i += 1) {
      const k = i / 11;
      prints.push([-9.4 + k * 1.5 + (i % 2 ? 0.12 : -0.12), 8.05 + k * 0.85 + (i % 2 ? 0.05 : -0.05), i % 2 ? 0.14 : 0.12]);
    }
    const pinst = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10), new THREE.MeshBasicMaterial({ color: 0x9aa8e0, transparent: true, opacity: 0.36, depthWrite: false }), prints.length);
    pinst.name = 'Snow footprints';
    const dummy = new THREE.Object3D();
    prints.forEach(([px, pz, s2], i) => {
      dummy.position.set(px, LEAD + 0.028, pz);
      dummy.rotation.set(-Math.PI / 2, 0, i % 2 ? 0.3 : -0.2);
      dummy.scale.set(s2 * 0.7, s2, 1);
      dummy.updateMatrix();
      pinst.setMatrixAt(i, dummy.matrix);
    });
    pinst.instanceMatrix.needsUpdate = true;
    camp.add(pinst);
  }

  // 7e. Far ice ruins: two distant arches and broken snowy piers.
  {
    const ruins = ctx.group('Far ice ruins');
    ruins.userData.noBlocker = true;
    for (const [x, z, w, h, thick] of [[-19.8, -9.4, 4.6, 1.5, 0.34], [15.6, -9.2, 5.0, 1.7, 0.36], [-1.0, -10.2, 3.8, 1.3, 0.3]]) {
      if (carveSafe(x, z)) iceArch(x, z, w, h, thick);
    }
    for (const [x, z, h] of [[-15.2, -8.6, 0.9], [-16.4, -8.2, 0.55], [11.4, -8.8, 0.8], [20.4, -8.4, 0.7], [5.2, -9.2, 0.65]]) {
      if (!carveSafe(x, z)) continue;
      ctx.cyl(0.24, 0.38, h, iceB, x, LEAD + h * 0.5, z, { parent: ruins, seg: 6, rot: [(rand() - 0.5) * 0.2, rand() * 3, (rand() - 0.5) * 0.2], cast: false });
      ctx.sphere(0.3, snowMat, x, LEAD + h + 0.02, z, { parent: ruins, scale: [1, 0.32, 1], seg: 8, cast: false });
    }
  }

  // 7f. More snow pines, ember lantern stones and drifting lanterns on the lead.
  for (const [x, z, s2] of [[-20.6, 0.6, 1.0], [20.2, 0.2, 1.0], [-11.4, 12.7, 1.05], [2.6, 12.8, 0.95], [11.2, 12.6, 1.0], [-2.4, 12.9, 0.85], [17.8, 12.5, 0.9]]) {
    pine(x, z, LEAD, s2);
  }
  for (const [x, z] of [[-18.4, 1.8], [17.0, 1.2], [-8.6, 9.1], [8.2, 9.3], [-16.2, 11.4], [15.4, 11.4]]) {
    if (!carveSafe(x, z) || nearAnchor(x, z, 0.3)) continue;
    ctx.cyl(0.06, 0.09, 0.34, m.brass, x, LEAD + 0.17, z, { seg: 6, cast: false });
    ctx.sphere(0.1, emberMat, x, LEAD + 0.42, z, { seg: 8, scale: [1, 1.2, 1], cast: false });
    life.disc(x, LEAD + 0.045, z, 0.55, 0.36, warmGlow, { receive: false });
  }
  {
    const drift = ctx.group('Drifting lanterns');
    drift.userData.noBlocker = true;
    const lampMesh = life.mat(0xffd08a, { flat: false, roughness: 0.4, emissive: 0xff9a4a, emissiveIntensity: 1.7 });
    const list = [];
    for (const [x, z, ph] of [[-10.4, 10.2, 0.3], [-1.2, 10.8, 1.4], [7.8, 10.6, 2.6], [14.2, 10.4, 3.5], [-16.4, -5.2, 4.1], [8.6, -5.4, 5.4]]) {
      if (!carveSafe(x, z)) continue;
      const g = ctx.group('Lead lantern', x, LEAD + 0.06, z, drift);
      ctx.cyl(0.1, 0.14, 0.09, m.brass, 0, 0.05, 0, { parent: g, seg: 9 });
      ctx.sphere(0.09, lampMesh, 0, 0.16, 0, { parent: g, seg: 8, scale: [1, 1.25, 1], cast: false });
      ctx.torus(0.1, 0.02, m.iron, 0, 0.27, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 10, cast: false });
      life.disc(x, LEAD + 0.05, z, 0.75, 0.45, warmGlow, { parent: g, receive: false });
      list.push({ g, x, z, ph });
    }
    life.animate((t) => {
      for (const l of list) {
        l.g.position.x = l.x + Math.sin(t * 0.17 + l.ph) * 0.9;
        l.g.position.z = l.z + Math.cos(t * 0.13 + l.ph) * 0.35;
        l.g.position.y = LEAD + 0.06 + Math.sin(t * 0.7 + l.ph) * 0.035;
        l.g.rotation.z = Math.sin(t * 0.5 + l.ph) * 0.08;
      }
    });
  }

  commonLife(life, {
    walkY: LANE, groundY: LEAD,
    grass: snowGrass,
    flowerColors: [0xd8e6ff, 0xbfe0ff, 0xe8d8ff, 0xffe6c8],
    petalColors: [0xffffff, 0xdfe8ff, 0xffe0d0],
    air: {
      clouds: { n: 3, opacity: 0.14, size: 9, speed: 0.38, color: 0x1a1244, area: { minX: -26, maxX: 26, minZ: -6, maxZ: 13 }, y: LEAD + 0.05 },
      butterflies: { box: { minX: -12, maxX: 12, minZ: 3.6, maxZ: 7.2 }, n: 4, colors: [0xd8e6ff, 0xffe0c8, 0xbfe0ff], y: LANE + 0.85, scale: 0.85 },
      drifters: { box: { minX: -19.5, maxX: 19.5, minZ: -5.5, maxZ: 11.5 }, n: 36, colors: [0xffffff, 0xdfe8ff, 0xc8d8ff, 0xffe6e0], y: LANE + 0.2, h: 4.6, size: 0.065, speed: 0.35, fall: 0.5, kind: 'seed', wind: 0.7 },
      birds: { n: 2, z: -13, y: 8.4, color: 0x2a2a5a, speed: 0.8, scale: 1.15 },
      glows: [
        { x: -12.6, z: 8.6, n: 10, color: 0xffc078, rx: 4, rz: 0.9, y: 0.6, h: 1.8, size: 0.05, opacity: 0.85 },
        { x: 12.8, z: 8.7, n: 10, color: 0xffc078, rx: 4, rz: 0.9, y: 0.6, h: 1.8, size: 0.05, opacity: 0.85 },
        { x: -8, z: 0.6, n: 10, color: 0x9fd8ff, rx: 4, rz: 1.4, y: 0.3, h: 1.2, size: 0.045, opacity: 0.7 },
        { x: 8, z: 9.4, n: 10, color: 0xbfe0ff, rx: 4, rz: 0.9, y: 0.3, h: 1.4, size: 0.045, opacity: 0.7 },
      ],
      steam: [
        { x: -6.05, y: LEAD + 0.05, z: 1.25, n: 6, color: 0xffd8e0, opacity: 0.2, height: 2.6, size: 0.32, spread: 0.45, life: 3.6 },
        { x: 3.35, y: LEAD + 0.05, z: 0.95, n: 6, color: 0xe0e8ff, opacity: 0.2, height: 2.6, size: 0.32, spread: 0.45, life: 3.6 },
        { x: -6.4, y: LEAD + 0.05, z: -6.1, n: 5, color: 0xffd0c0, opacity: 0.18, height: 2.8, size: 0.34, spread: 0.5, life: 3.8 },
        { x: 4.0, y: LEAD + 0.05, z: -5.8, n: 5, color: 0xe0e8ff, opacity: 0.18, height: 2.8, size: 0.34, spread: 0.5, life: 3.8 },
      ],
    },
  });
}
