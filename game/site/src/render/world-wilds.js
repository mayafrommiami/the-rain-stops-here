// world-wilds.js
// Wild-life dressing for the Last Platform's two wild strips: the north bank
// beyond the railway cutting and the south garden beyond the broken fence.
// Everything here is authored inside one station loop tile (world x -19..24)
// so OpenWorld.buildStationLoopEcho repeats it cleanly either side of the
// seam, and everything is visual only (noBlocker) or sits well outside the
// walk rects. Pure Three.js + ctx helpers: no DOM, safe in Node for the film
// stage and the test runner.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// One station loop tile (must match TILE in region-kit.js / STATION_LOOP).
export const TILE = Object.freeze({ minX: -19, maxX: 24, width: 43, centerX: 2.5 });

// The dragon pond sits south-west of the keeper's cemetery yard, outside every
// walk rect, where the play camera frames it beside the headstones.
export const DRAGON_POND = Object.freeze({ x: -15.7, z: 19.1, rx: 2.0, rz: 1.55, y: -0.035 });

// Normalised squared distance to the pond (1 on the water's edge).
export function pondMetric(x, z, pad = 0) {
  const rx = DRAGON_POND.rx + pad, rz = DRAGON_POND.rz + pad;
  return ((x - DRAGON_POND.x) ** 2) / (rx * rx) + ((z - DRAGON_POND.z) ** 2) / (rz * rz);
}
export function inDragonPond(x, z, pad = 0) {
  return pondMetric(x, z, pad) < 1;
}

// The four starter squares share a footprint but each has its own soil tint,
// furrow pattern, accent colour, seed glyph and crop pair so they never read
// as four identical copies.
export const STARTER_SQUARES = Object.freeze([
  { num: 1, name: 'bean row', soil: 0xc88e62, furrow: 0x9a6444, accent: 0xf0b85a, pattern: 'rows', glyph: 'beans', crops: ['bean', 'bean'] },
  { num: 2, name: 'pea lattice', soil: 0xb07a54, furrow: 0x85563a, accent: 0x62b3a8, pattern: 'criss', glyph: 'pebbles', crops: ['bell', 'bean'] },
  { num: 3, name: 'radish ring', soil: 0xcb9a6c, furrow: 0xa66c4a, accent: 0xe07a60, pattern: 'ring', glyph: 'leaf', crops: ['hinge', 'bean'] },
  { num: 4, name: 'tomato mound', soil: 0xa8724f, furrow: 0x7d4f36, accent: 0xa48fe0, pattern: 'mound', glyph: 'flower', crops: ['reed', 'bean'] },
]);

export function starterSquare(num) {
  return STARTER_SQUARES[Math.max(0, Math.min(3, (num | 0) - 1))];
}

// Springy grow-in curve for a newly planted crop: 0 at p=0, overshoots just
// past 1 around p ~ 0.4 and settles on 1. Pure, so the renderer's grow-in can
// be unit tested.
export function growInSpring(p) {
  const t = clamp01(p);
  return 1 - Math.exp(-6.2 * t) * Math.cos(9.6 * t);
}
// Gentler tween used when watering bumps an existing crop up a growth step:
// starts at 0, eases out with a small overshoot.
export function growthTween(p) {
  const t = clamp01(p);
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

// ── Wild tree roster (placed by region-kit so every tree gets its planted
//    base garden): [x, z, style, scale, silhouette, seed, y]. Every x stays
//    inside the loop tile; the echo repeats the grove into the distance. ──
export const WILD_TREES = Object.freeze([
  // South garden: by the fence, around the pond and stepping back into the meadow.
  [-18.3, 15.1, 'round', 1.05, 'gnarled', 41, 0],
  [-10.4, 16.4, 'deep', 0.95, 'weeping', 44, 0],
  [7.7, 15.9, 'round', 1.12, 'tall', 42, 0],
  [16.2, 15.8, 'gold', 0.95, 'weeping', 43, 0],
  [-11.9, 23.4, 'jade', 1.14, 'umbrella', 61, 0.28],
  [3.6, 26.0, 'deep', 1.25, 'crooked', 52, 0.42],
  [-16.8, 27.0, 'gold', 1.18, 'broad', 51, 0.4],
  [-7.6, 28.0, 'round', 1.34, 'twin', 53, 0.42],
  [15.8, 27.0, 'amber', 1.34, 'umbrella', 54, 0.3],
  [21.6, 21.6, 'violet', 1.1, 'column', 55, 0.3],
  [-17.6, 31.6, 'round', 1.45, 'column', 56, 0.55],
  [-2.4, 31.8, 'gold', 1.3, 'gnarled', 57, 0.5],
  [9.6, 32.0, 'jade', 1.42, 'broad', 58, 0.55],
  [20.4, 31.4, 'deep', 1.32, 'weeping', 59, 0.5],
  // North bank beyond the cutting: the same richness as the south side.
  [-17.2, -9.6, 'gold', 1.1, 'gnarled', 71, 0],
  [-11.0, -11.8, 'deep', 1.24, 'broad', 72, 0],
  [-3.4, -9.4, 'round', 1.0, 'umbrella', 73, 0],
  [4.8, -11.2, 'jade', 1.28, 'twin', 74, 0],
  [12.4, -9.2, 'amber', 1.06, 'crooked', 75, 0],
  [19.2, -11.6, 'round', 1.2, 'column', 76, 0],
  [-7.6, -17.4, 'deep', 1.4, 'weeping', 77, 0.3],
  [0.6, -19.2, 'violet', 1.16, 'crooked', 78, 0.25],
  [8.2, -18.0, 'gold', 1.32, 'gnarled', 79, 0.3],
  [16.0, -19.6, 'jade', 1.42, 'broad', 80, 0.35],
  [-15.6, -22.0, 'round', 1.5, 'column', 81, 0.45],
  [-2.8, -26.0, 'deep', 1.52, 'umbrella', 82, 0.45],
  [11.4, -26.4, 'round', 1.5, 'twin', 83, 0.5],
  [21.2, -25.4, 'gold', 1.4, 'weeping', 84, 0.45],
]);

export function dressStationWilds(ctx) {
  const m = ctx.materials;
  const q = ctx.q;
  const g = ctx.group('Wilds: roots, fungi, pond and dragons', 0, 0, 0);
  g.userData.noBlocker = true;
  const rand = ctx.rand;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // ── Shared wild materials (one set per region build) ──
  const mat = (name, color, o = {}) => new THREE.MeshStandardMaterial({ name, color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 0, flatShading: o.flat ?? false, side: o.side ?? THREE.FrontSide, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, depthWrite: o.depthWrite ?? true });
  const rootMat = mat('Old wild root', 0x5a3f2f, { rough: 0.94 });
  const rootPale = mat('Pale root tip', 0x8a6a4c, { rough: 0.9 });
  const mossCap = mat('Root moss', 0x4f8a5c, { rough: 0.95 });
  const rockMat = mat('Wild boulder', 0x666a72, { rough: 0.95, flat: true });
  const rockMoss = mat('Mossy boulder', 0x55645a, { rough: 0.96, flat: true });
  const stemMat = mat('Fungus stem', 0xe6d8bc, { rough: 0.82 });
  const gillTeal = mat('Teal gills', 0x9ff2e0, { emissive: 0x35c4ae, ei: 1.5, rough: 0.6, side: THREE.DoubleSide });
  const gillAmber = mat('Amber gills', 0xffd28a, { emissive: 0xd98a2a, ei: 1.4, rough: 0.6, side: THREE.DoubleSide });
  const gillMagenta = mat('Magenta gills', 0xffb0e0, { emissive: 0xc0428f, ei: 1.35, rough: 0.6, side: THREE.DoubleSide });
  const gillCream = mat('Cream gills', 0xfff0cc, { emissive: 0xb89a58, ei: 0.7, rough: 0.7, side: THREE.DoubleSide });
  const capTeal = mat('Teal cap', 0x3fa899, { emissive: 0x114a44, ei: 0.5, rough: 0.55 });
  const capAmber = mat('Amber cap', 0xd98f3e, { emissive: 0x4a2408, ei: 0.42, rough: 0.55 });
  const capMagenta = mat('Magenta cap', 0xb44c8c, { emissive: 0x3c1030, ei: 0.45, rough: 0.55 });
  const capCream = mat('Cream cap', 0xe9d9b2, { emissive: 0x352a14, ei: 0.2, rough: 0.7 });
  const capRed = mat('Red cap', 0xc4523c, { emissive: 0x3a1108, ei: 0.3, rough: 0.6 });
  const capViolet = mat('Violet cap', 0x8c74d6, { emissive: 0x24164e, ei: 0.45, rough: 0.55 });
  const spotMat = mat('Cap spots', 0xfff3d6, { rough: 0.7 });
  const FUNGI = {
    teal: { cap: capTeal, gill: gillTeal },
    amber: { cap: capAmber, gill: gillAmber },
    magenta: { cap: capMagenta, gill: gillMagenta },
    cream: { cap: capCream, gill: gillCream },
    red: { cap: capRed, gill: gillCream },
    violet: { cap: capViolet, gill: gillMagenta },
  };
  // Deep, still water: a darker teal with a quieter glint so the pond sits
  // into the mossy bank instead of reading as a bright pool. The bed and the
  // mud bank deepen with it; the ripples and glints drop in opacity to match.
  const waterMat = new THREE.MeshPhysicalMaterial({
    name: 'Dragon pond water', color: 0x1a4553, roughness: 0.16, metalness: 0.1,
    transparent: true, opacity: 0.94, clearcoat: 0.55, clearcoatRoughness: 0.14,
    emissive: 0x071e27, emissiveIntensity: 0.28, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const waterDeep = new THREE.MeshBasicMaterial({ name: 'Pond depth', color: 0x0c2933, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const waterGlint = new THREE.MeshBasicMaterial({ name: 'Pond glint', color: 0x9cc9cb, transparent: true, opacity: 0.3, depthWrite: false });
  const mudMat = mat('Pond bank mud', 0x20241f, { rough: 0.97 });
  const reedMat = mat('Pond reed', 0x5f7d4a, { rough: 0.9 });
  const reedHead = mat('Cattail', 0x6b4a30, { rough: 0.9 });
  const padMat = mat('Lily pad', 0x3f7249, { rough: 0.7, emissive: 0x0b1f11, ei: 0.25, side: THREE.DoubleSide });
  const lotusMat = mat('Lotus petal', 0xf3b6cf, { rough: 0.6, emissive: 0x4a1e30, ei: 0.3 });
  const lotusCore = mat('Lotus heart', 0xffe07a, { emissive: 0xd99a2a, ei: 1.1, rough: 0.5 });

  // ── 1. Long sculptural roots snaking over both wild strips ──
  // A root is a tapering tube that wanders 2-4 m, lifts into one or two mossy
  // arches, throws off two or three rootlets and leaves knuckles where it
  // surfaces. Visual only.
  const snakeRoot = (x, z, angle, length, thick, seed, o = {}) => {
    const pts = [];
    let px = x, pz = z, heading = angle;
    const n = 5;
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      heading += Math.sin(t * 5.2 + seed * 1.7) * 0.62 + (o.curl ?? 0) * 0.5;
      const step = length / n;
      px += Math.cos(heading) * step; pz += Math.sin(heading) * step;
      const lift = i === 0 || i === n ? 0.02 : Math.sin(t * Math.PI * (o.arches ?? 1.6) + seed) * (o.lift ?? 0.16) + 0.06;
      pts.push([px, (o.y ?? -0.07) + Math.max(0.015, Math.abs(lift)), pz]);
    }
    // Taper: build two tubes (fat base, thin tip) so the root narrows naturally.
    const r0 = (i) => Math.max(0.018, thick * (1 - i * 0.2));
    const mid = 2;
    ctx.tube(pts.slice(0, mid + 1), thick, rootMat, { parent: o.parent ?? g, segments: 12, radial: 7 });
    ctx.tube([[pts[mid][0], pts[mid][1], pts[mid][2]], ...pts.slice(mid + 1)], r0(2) * 0.85, rootMat, { parent: o.parent ?? g, segments: 12, radial: 6 });
    // Rootlets branching off at the middle nodes.
    for (let i = 1; i < n; i += 1) {
      if ((i + seed) % 2 === 0) continue;
      const [bx, by, bz] = pts[i];
      const a2 = heading + (i % 2 ? 1.15 : -1.0) + Math.sin(seed + i) * 0.4;
      const l2 = length * (0.22 + ((seed + i * 3) % 4) * 0.05);
      ctx.tube([
        [bx, by, bz],
        [bx + Math.cos(a2) * l2 * 0.55, (o.y ?? -0.07) + 0.09 + (i % 2) * 0.05, bz + Math.sin(a2) * l2 * 0.55],
        [bx + Math.cos(a2 + 0.5) * l2, (o.y ?? -0.07) + 0.02, bz + Math.sin(a2 + 0.5) * l2],
      ], Math.max(0.016, thick * 0.5), i % 3 === 0 ? rootPale : rootMat, { parent: o.parent ?? g, segments: 8, radial: 5, cast: false });
    }
    // Mossy knuckle on the biggest arch and a pale growing tip.
    const [kx, ky, kz] = pts[2];
    ctx.sphere(thick * 1.55, mossCap, kx, ky + thick * 0.35, kz, { parent: o.parent ?? g, scale: [1.45, 0.72, 1.2], seg: 8, cast: false, rot: [0, heading, 0] });
    const [tx, ty, tz] = pts[n];
    ctx.sphere(thick * 0.62, rootPale, tx, ty + thick * 0.15, tz, { parent: o.parent ?? g, seg: 7, cast: false });
    return pts;
  };
  // South roots: between the trees, around the cemetery rim and past the fence.
  const southRoots = [
    [-17.4, 15.4, 0.5, 3.0, 0.17, 1], [-12.2, 16.4, 2.2, 3.4, 0.15, 2], [-6.2, 16.0, 0.2, 3.2, 0.16, 3],
    [0.8, 16.6, -0.4, 3.6, 0.18, 4], [7.0, 16.4, 2.6, 3.0, 0.15, 5], [16.4, 16.6, 0.9, 3.4, 0.17, 6],
    [-13.8, 24.2, 1.9, 3.8, 0.2, 7], [1.2, 24.8, 0.6, 3.6, 0.19, 8], [12.2, 23.4, 2.4, 3.2, 0.17, 9],
    [-5.4, 21.2, -0.6, 2.8, 0.15, 10], [19.6, 20.2, 1.2, 2.9, 0.16, 11],
  ];
  for (const [rx, rz, ra, rl, rt, rs] of southRoots) {
    snakeRoot(rx, rz, ra, rl, rt * (0.85 + rand() * 0.3), rs, { arches: 1.4 + (rs % 3) * 0.5, lift: 0.16 + (rs % 2) * 0.06 });
  }
  // North roots: long, weird, arching between the boulders and trees.
  const northRoots = [
    [-16.4, -8.2, 0.3, 3.4, 0.18, 21], [-9.8, -9.0, 2.5, 3.8, 0.2, 22], [-1.6, -8.2, -0.3, 3.2, 0.17, 23],
    [6.6, -9.2, 2.9, 3.6, 0.19, 24], [14.6, -8.4, 0.7, 3.4, 0.18, 25], [-13.4, -14.8, 1.0, 4.2, 0.22, 26],
    [2.4, -14.6, 2.2, 4.0, 0.21, 27], [10.4, -14.2, 0.2, 3.8, 0.2, 28], [-5.0, -24.0, 1.4, 4.4, 0.24, 29],
    [16.4, -23.6, 2.0, 4.0, 0.22, 30],
  ];
  for (const [rx, rz, ra, rl, rt, rs] of northRoots) {
    snakeRoot(rx, rz, ra, rl, rt * (0.85 + rand() * 0.3), rs, { arches: 1.2 + (rs % 3) * 0.6, lift: 0.18 + (rs % 2) * 0.08 });
  }

  // ── 2. Fungus builders ──
  const addShroom = (parent, x, y, z, r, h, tint, o = {}) => {
    const f = FUNGI[tint] ?? FUNGI.cream;
    const lean = o.lean ?? 0;
    const grp = ctx.group('Fungus', x, y, z, parent);
    grp.rotation.set(lean * 0.6, o.yaw ?? 0, lean);
    ctx.cyl(r * 0.24, r * 0.36, h, o.stemMat ?? stemMat, 0, h / 2, 0, { parent: grp, seg: 8, cast: o.cast !== false });
    // Skirt ring on taller stems.
    if (h > 0.3) ctx.cyl(r * 0.46, r * 0.3, h * 0.09, stemMat, 0, h * 0.74, 0, { parent: grp, seg: 9, cast: false });
    // Gills: a gently domed disc under the cap that glows in its colour.
    const gill = ctx.circle(r * 0.94, f.gill, 0, h - 0.01, 0, { parent: grp, rot: [Math.PI / 2, 0, 0], seg: o.low ? 10 : 16, cast: false });
    gill.userData.kind = 'gills';
    // Cap: a squashed dome with a rounded rim.
    const dome = ctx.sphere(r, f.cap, 0, h + r * 0.12, 0, { parent: grp, scale: [1, o.tall ? 0.82 : 0.58, 1], seg: o.low ? 8 : 12 });
    dome.castShadow = o.cast !== false;
    if (r > 0.14) {
      const nSpots = 3 + Math.round(r * 3);
      for (let s = 0; s < nSpots; s += 1) {
        const a = s * 2.4 + x * 3.1 + z;
        const rad = r * (0.25 + ((s * 7 + Math.round(x * 10)) % 5) * 0.13);
        ctx.sphere(r * 0.14, spotMat, Math.cos(a) * rad, h + r * (o.tall ? 0.82 : 0.58) * 0.86 - rad * 0.2, Math.sin(a) * rad, { parent: grp, scale: [1, 0.45, 1], seg: 6, cast: false });
      }
    }
    return grp;
  };
  // Oversized mushroom cluster: one giant cap on a thick stem, a smaller
  // sibling, and a ring of small caps in mixed colours at its foot.
  const addGiantShrooms = (x, z, o = {}) => {
    const s = o.scale ?? 1;
    const y = o.y ?? -0.07;
    const grp = ctx.group('Giant mushroom cluster', x, y, z, g);
    const tint = o.tint ?? 'teal';
    const alt = o.alt ?? ['cream', 'amber', 'violet'];
    addShroom(grp, 0, 0, 0, 0.72 * s, 1.42 * s, tint, { lean: 0.14, tall: true, yaw: o.yaw ?? 0.3 });
    addShroom(grp, 0.62 * s, 0, 0.3 * s, 0.4 * s, 0.74 * s, alt[0], { lean: -0.2, yaw: 1.2 });
    addShroom(grp, -0.5 * s, 0, 0.36 * s, 0.28 * s, 0.46 * s, alt[1] ?? 'cream', { lean: 0.24, yaw: 2.1, low: true });
    for (let i = 0; i < 7; i += 1) {
      const a = i * 0.95 + 0.4, r = (0.62 + (i % 3) * 0.24) * s;
      const tx = Math.cos(a) * r, tz = Math.sin(a) * r * 0.8 + 0.2 * s;
      addShroom(grp, tx, 0, tz, (0.075 + (i % 3) * 0.035) * s, (0.1 + (i % 4) * 0.05) * s, [tint, alt[0], alt[1] ?? 'cream', 'violet'][i % 4], { low: true, cast: false });
    }
    // Mossy mound under the cluster and two glowing spores of light.
    ctx.sphere(0.85 * s, mossCap, 0, 0.03, 0.05, { parent: grp, scale: [1.25, 0.16, 1.0], seg: 10, cast: false });
    ctx.sphere(0.16 * s, mossCap, 0.5 * s, 0.05, -0.25 * s, { parent: grp, scale: [1.2, 0.3, 0.9], seg: 8, cast: false });
    // Tiny creatures sheltering under the big cap: two beetles and a snail.
    addBeetle(grp, 0.34 * s, 0.02, -0.36 * s, 0.55 * s, 0x3a7f86);
    addBeetle(grp, -0.28 * s, 0.02, -0.22 * s, 0.42 * s, 0xa85a3a);
    addSnail(grp, -0.42 * s, 0.02, 0.06 * s, 0.9 * s, 0xe0b45e, 0x7a4a34);
    return grp;
  };

  // Small critters living around the roots and fungi.
  const bugMatCache = new Map();
  const bugMat = (hex) => {
    if (!bugMatCache.has(hex)) bugMatCache.set(hex, mat(`Bug shell ${hex.toString(16)}`, hex, { rough: 0.42, emissive: hex, ei: 0.08 }));
    return bugMatCache.get(hex);
  };
  const legMat = mat('Bug legs', 0x1c1a22, { rough: 0.6 });
  const eyeGlow = new THREE.MeshBasicMaterial({ name: 'Bug eye glint', color: 0xffe9a8 });
  function addBeetle(parent, x, y, z, s = 1, hex = 0x3a7f86) {
    const bg = ctx.group('Beetle', x, y, z, parent);
    bg.rotation.y = x * 2.3 + z;
    ctx.sphere(0.075 * s, bugMat(hex), 0, 0.05 * s, 0, { parent: bg, scale: [0.8, 0.62, 1.15], seg: 8 });
    ctx.sphere(0.045 * s, bugMat(0x1f2430), 0, 0.05 * s, 0.085 * s, { parent: bg, seg: 7 });
    ctx.sphere(0.014 * s, eyeGlow, 0.025 * s, 0.062 * s, 0.115 * s, { parent: bg, seg: 5, cast: false });
    ctx.sphere(0.014 * s, eyeGlow, -0.025 * s, 0.062 * s, 0.115 * s, { parent: bg, seg: 5, cast: false });
    for (const sx of [-1, 1]) for (const sz of [-0.04, 0.03]) {
      ctx.cyl(0.008 * s, 0.008 * s, 0.07 * s, legMat, sx * 0.07 * s, 0.03 * s, sz * s, { parent: bg, rot: [0, 0, sx * 0.9], seg: 4, cast: false });
    }
    return bg;
  }
  function addSnail(parent, x, y, z, s = 1, shellHex = 0xe0b45e, bodyHex = 0x7a4a34) {
    const sg = ctx.group('Snail', x, y, z, parent);
    sg.rotation.y = z * 1.9 + x;
    const body = ctx.sphere(0.06 * s, mat(`Snail body ${bodyHex.toString(16)}`, bodyHex, { rough: 0.8 }), 0, 0.03 * s, 0.02 * s, { parent: sg, scale: [0.72, 0.5, 1.5], seg: 8 });
    void body;
    // Stalk eyes.
    for (const sx of [-1, 1]) ctx.cyl(0.006 * s, 0.006 * s, 0.07 * s, legMat, sx * 0.02 * s, 0.085 * s, 0.09 * s, { parent: sg, rot: [0.5, 0, sx * 0.2], seg: 4, cast: false });
    // Shell: a flat spiral torus plus a dome so it reads as a coiled shell.
    const shellMat = mat(`Snail shell ${shellHex.toString(16)}`, shellHex, { rough: 0.5, emissive: shellHex, ei: 0.1 });
    ctx.sphere(0.07 * s, shellMat, 0, 0.095 * s, -0.02 * s, { parent: sg, scale: [0.95, 1.0, 0.82], seg: 9 });
    ctx.torus(0.05 * s, 0.018 * s, mat(`Snail shell band ${shellHex.toString(16)}`, 0x8a5a2c, { rough: 0.6 }), 0, 0.095 * s, -0.02 * s, { parent: sg, rot: [0, Math.PI / 2, 0.4], seg: 10, cast: false });
    return sg;
  }
  // A little parade of bugs, snails and fireflies around each giant cluster.
  const critterSpot = (x, z, n, seed) => {
    for (let i = 0; i < n; i += 1) {
      const a = i * 2.1 + seed, r = 0.5 + ((i * 3 + seed) % 5) * 0.16;
      const cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r * 0.8;
      if (i % 3 === 0) addSnail(g, cx, -0.06, cz, 0.9 + (i % 2) * 0.3, i % 2 ? 0xe0b45e : 0xd08a5a, 0x7a4a34);
      else addBeetle(g, cx, -0.06, cz, 0.8 + ((i + seed) % 3) * 0.25, [0x3a7f86, 0xa85a3a, 0x6a5fc0, 0x4f8a58][(i + seed) % 4]);
    }
    ctx.fountainMotes(10, { x, y: 0.5, z, radiusX: 1.3, radiusZ: 0.9, height: 1.1, color: 0xd8f29a, size: 0.055, opacity: 0.85 });
  };

  // Giant mushroom clusters: two big ones flanking the cemetery yard, one
  // beside the pond, and three across the tracks.
  addGiantShrooms(-17.85, 15.6, { tint: 'teal', scale: 1.18, alt: ['cream', 'amber'], yaw: 0.2 });
  addGiantShrooms(-9.25, 16.1, { tint: 'amber', scale: 0.98, alt: ['violet', 'cream'], yaw: 1.1 });
  addGiantShrooms(-5.2, 17.4, { tint: 'magenta', scale: 0.92, alt: ['cream', 'teal'], yaw: 2.0 });
  addGiantShrooms(-11.6, -9.3, { tint: 'amber', scale: 1.12, alt: ['teal', 'cream'], yaw: 0.6 });
  addGiantShrooms(6.9, -10.2, { tint: 'teal', scale: 1.05, alt: ['magenta', 'cream'], yaw: 1.6 });
  addGiantShrooms(17.2, -12.2, { tint: 'magenta', scale: 1.0, alt: ['amber', 'cream'], yaw: 2.4 });
  addGiantShrooms(-1.8, -16.6, { tint: 'violet', scale: 1.22, alt: ['teal', 'cream'], yaw: 0.9, y: -0.06 });
  critterSpot(-16.9, 16.6, 5, 1);
  critterSpot(-8.6, 17.0, 5, 2);
  critterSpot(-4.6, 18.4, 4, 3);
  critterSpot(-10.6, -9.8, 5, 4);
  critterSpot(7.6, -10.8, 5, 5);
  critterSpot(16.4, -12.6, 4, 6);

  // Extra coloured fungus rings scattered around the roots on both banks.
  const fungusRings = [
    [-15.8, 14.9, 'magenta'], [-14.0, 16.9, 'teal'], [-12.4, 20.6, 'amber'], [-10.6, 22.4, 'teal'],
    [-7.4, 19.6, 'cream'], [-3.0, 20.8, 'teal'], [1.8, 18.9, 'amber'], [5.4, 21.6, 'magenta'],
    [9.8, 18.2, 'teal'], [13.6, 20.4, 'cream'], [18.4, 17.8, 'amber'], [20.6, 23.6, 'magenta'],
    [-15.4, -8.6, 'teal'], [-8.2, -10.6, 'magenta'], [-1.0, -11.4, 'amber'], [3.2, -12.8, 'cream'],
    [10.2, -8.8, 'violet'], [15.4, -10.4, 'teal'], [-12.6, -16.6, 'amber'], [-4.4, -15.2, 'magenta'],
    [4.2, -16.8, 'teal'], [12.6, -17.4, 'cream'], [-16.6, -18.6, 'violet'], [19.6, -18.2, 'amber'],
  ];
  for (let fi = 0; fi < fungusRings.length; fi += 1) {
    const [fx, fz, tint] = fungusRings[fi];
    if (pondMetric(fx, fz, 0.25) < 1) continue;
    const k = 3 + (fi % 3);
    for (let i = 0; i < k; i += 1) {
      const a = i * 2.1 + fi, r = 0.12 + ((i + fi) % 3) * 0.1;
      addShroom(g, fx + Math.cos(a) * r, -0.07, fz + Math.sin(a) * r * 0.8, (0.085 + ((i * 2 + fi) % 4) * 0.045) * (i === 0 ? 1.9 : 1), (0.11 + ((i + fi) % 4) * 0.07) * (i === 0 ? 1.7 : 1), i === 0 ? tint : [tint, 'cream', 'amber', 'violet'][(i + fi) % 4], { low: true, lean: (i - 1) * 0.16, cast: false });
    }
    ctx.sphere(0.15, mossCap, fx, -0.056, fz, { parent: g, scale: [1.25, 0.22, 0.95], seg: 7, cast: false });
  }

  // ── 3. Wild grass, reeds, ferns, boulders, logs and pools on the NORTH bank ──
  {
    // Tall grass: dense near the far kerb and taller toward the hills.
    const blade = new THREE.ConeGeometry(0.05, 1, 4);
    blade.translate(0, 0.5, 0);
    const gm = new THREE.MeshStandardMaterial({ name: 'North wild grass', color: 0xffffff, roughness: 0.92, flatShading: true });
    const n = Math.round(560 * Math.min(1, q + 0.12));
    const inst = new THREE.InstancedMesh(blade, gm, n);
    inst.castShadow = false; inst.receiveShadow = false;
    inst.userData.noBlocker = true;
    let placed = 0, guard = 0;
    while (placed < n && guard++ < n * 12) {
      const far = placed > n * 0.55;
      const x = TILE.minX + 0.5 + rand() * (TILE.width - 1.0);
      const z = far ? -12.5 - rand() * 20.0 : -6.4 - rand() * 6.4;
      const h = (far ? 0.55 : 0.34) + rand() * (far ? 1.05 : 0.8), w = 0.6 + rand() * 0.7;
      dummy.position.set(x, -0.074, z);
      dummy.rotation.set((rand() - 0.5) * 0.3, rand() * TAU, (rand() - 0.5) * 0.3);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);
      col.setHSL(0.3 + (rand() - 0.5) * 0.09, 0.28 + rand() * 0.14, 0.07 + rand() * 0.085);
      inst.setColorAt(placed, col);
      placed += 1;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    g.add(inst);
    // Reeds along the far kerb of the cutting.
    const reed = new THREE.ConeGeometry(0.026, 1, 3);
    reed.translate(0, 0.5, 0);
    const rm = new THREE.MeshStandardMaterial({ name: 'North bank reeds', color: 0xffffff, roughness: 0.9, flatShading: true });
    const rn = Math.round(150 * Math.min(1, q + 0.12));
    const rinst = new THREE.InstancedMesh(reed, rm, rn);
    rinst.castShadow = false; rinst.userData.noBlocker = true;
    let rp = 0, rg = 0;
    while (rp < rn && rg++ < rn * 12) {
      const x = TILE.minX + 0.5 + rand() * (TILE.width - 1.0);
      const z = -6.35 - rand() * 1.25;
      dummy.position.set(x, -0.075, z);
      dummy.rotation.set((rand() - 0.5) * 0.2, rand() * TAU, (rand() - 0.5) * 0.2);
      const h = 0.8 + rand() * 0.9;
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      rinst.setMatrixAt(rp, dummy.matrix);
      col.setHSL(0.26 + (rand() - 0.5) * 0.07, 0.26 + rand() * 0.14, 0.1 + rand() * 0.08);
      rinst.setColorAt(rp, col);
      rp += 1;
    }
    rinst.count = rp;
    rinst.instanceMatrix.needsUpdate = true;
    if (rinst.instanceColor) rinst.instanceColor.needsUpdate = true;
    g.add(rinst);
    // Ferns, bells and reeds dotted across the north bank.
    const northFlora = [
      [-17.6, -7.6, 'fern'], [-15.0, -10.6, 'bell'], [-12.4, -8.8, 'reed'], [-9.4, -12.6, 'fern'], [-6.0, -8.4, 'fern'],
      [-3.6, -13.2, 'bell'], [0.4, -9.2, 'reed'], [2.8, -13.6, 'fern'], [6.2, -8.8, 'bell'], [9.0, -12.2, 'fern'],
      [13.4, -9.6, 'reed'], [16.4, -13.4, 'fern'], [20.0, -8.8, 'bell'], [-17.8, -15.4, 'fern'], [-10.6, -18.4, 'reed'],
      [-4.4, -17.6, 'fern'], [3.2, -19.8, 'bell'], [11.6, -17.4, 'fern'], [18.4, -17.2, 'reed'], [-14.2, -25.2, 'fern'],
      [-1.4, -23.4, 'fern'], [7.4, -24.6, 'reed'], [15.4, -24.2, 'bell'], [-8.6, -28.8, 'fern'], [2.2, -29.2, 'reed'],
    ];
    northFlora.forEach(([fx, fz, k], i) => ctx.plant(fx, -0.07, fz, k, { parent: g, growth: 0.74 + (i % 4) * 0.1, scale: 0.82 + (i % 3) * 0.16, seed: 120 + i }));
    // Boulders and mossy boulders.
    const rocks = [
      [-16.0, -12.8, 0.55, true], [-8.0, -7.8, 0.42, false], [1.4, -11.4, 0.6, true], [10.6, -14.8, 0.66, false],
      [18.2, -15.2, 0.52, true], [-13.2, -20.4, 0.78, true], [-3.2, -22.8, 0.7, false], [6.2, -22.2, 0.6, true],
      [14.4, -28.6, 0.84, true], [-9.2, -29.8, 0.9, false], [21.0, -21.4, 0.58, false], [-17.4, -27.6, 0.74, true],
      // A few south-side boulders by the pond and meadow.
      [-13.4, 18.2, 0.4, true], [-18.4, 20.8, 0.5, true], [-14.3, 21.2, 0.36, false], [2.0, 22.6, 0.58, true], [18.2, 19.0, 0.5, false],
    ];
    for (const [bx, bz, bs, mossy] of rocks) {
      const rk = ctx.ico(bs, mossy ? rockMoss : rockMat, bx, -0.06 + bs * 0.34, bz, {
        parent: g, detail: 1, scale: [1.1 + rand() * 0.5, 0.62 + rand() * 0.3, 0.85 + rand() * 0.45], rot: [rand() * 0.3, rand() * TAU, rand() * 0.25], noBlocker: true,
      });
      void rk;
      if (mossy) ctx.sphere(bs * 0.72, mossCap, bx + 0.06, -0.05 + bs * 0.66, bz - 0.04, { parent: g, scale: [1.25, 0.3, 1.05], seg: 8, cast: false });
    }
    // Fallen logs: mossy trunks with shelf fungi and dark hollow ends.
    const log = (x, z, yaw, len, r, seed) => {
      const lg = ctx.group('Fallen log', x, -0.06 + r * 0.82, z, g);
      lg.rotation.set(0, yaw, 0.03 * Math.sin(seed));
      const bark = mat(`Log bark ${seed}`, seed % 2 ? 0x5c4636 : 0x4c4a44, { rough: 0.95 });
      ctx.cyl(r * 0.86, r, len, bark, 0, 0, 0, { parent: lg, seg: 9, rot: [0, 0, Math.PI / 2] });
      ctx.cyl(r * 0.7, r * 0.7, 0.04, mat(`Log end ${seed}`, 0xc9a678, { rough: 0.85 }), len / 2 + 0.01, 0, 0, { parent: lg, seg: 10, rot: [0, 0, Math.PI / 2], cast: false });
      ctx.cyl(r * 0.3, r * 0.3, 0.05, mat(`Log heart ${seed}`, 0x6b4a30, { rough: 0.9 }), len / 2 + 0.02, 0, 0, { parent: lg, seg: 8, rot: [0, 0, Math.PI / 2], cast: false });
      ctx.sphere(r * 0.95, mossCap, -len * 0.1, r * 0.7, 0.02, { parent: lg, scale: [1.9, 0.36, 0.95], seg: 9, cast: false });
      // Shelf fungi stepping up the bark.
      for (let i = 0; i < 4; i += 1) {
        const fx = -len * 0.3 + i * len * 0.2, a = i * 1.7 + seed;
        ctx.cyl(r * 0.42, r * 0.42, 0.05, i % 2 ? capAmber : capCream, fx, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, { parent: lg, rot: [Math.PI / 2 - 0.2, 0, a], seg: 9, cast: false });
      }
      // A twig stub and a stump knot.
      ctx.cyl(0.04, 0.06, 0.36, bark, -len * 0.18, r * 0.8, 0, { parent: lg, rot: [0.3, 0, 0.8], seg: 6, cast: false });
      addBeetle(lg, len * 0.2, r * 0.95, 0.02, 0.7, 0x3a7f86);
      addSnail(lg, -len * 0.05, r * 0.9, 0.05, 0.8, 0xe0b45e, 0x7a4a34);
      return lg;
    };
    log(-12.6, -13.6, 0.5, 3.2, 0.28, 1);
    log(8.8, -21.2, -0.4, 3.6, 0.3, 2);
    log(-15.8, 22.6, 1.1, 2.8, 0.24, 3);
    log(5.2, 23.4, -0.8, 2.6, 0.22, 4);
    // Small rain pools on the north bank: dark water, mud rim, reeds and a glint.
    const pool = (x, z, prx, prz) => {
      ctx.circle(1, mudMat, x, -0.068, z, { parent: g, rot: [-Math.PI / 2, 0, 0.3], scale: [prx * 1.32, prz * 1.32, 1], seg: 18, cast: false });
      ctx.circle(1, waterDeep, x, -0.058, z, { parent: g, rot: [-Math.PI / 2, 0, 0.3], scale: [prx, prz, 1], seg: 18, cast: false });
      ctx.circle(1, waterGlint, x - prx * 0.25, -0.055, z - prz * 0.2, { parent: g, rot: [-Math.PI / 2, 0, 0.5], scale: [prx * 0.28, prz * 0.12, 1], seg: 10, cast: false });
      for (let i = 0; i < 5; i += 1) {
        const a = i * 1.25 + x;
        ctx.cyl(0.014, 0.02, 0.6 + (i % 3) * 0.2, reedMat, x + Math.cos(a) * prx * 1.08, 0.18, z + Math.sin(a) * prz * 1.08, { parent: g, seg: 5, rot: [Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16], cast: false });
        ctx.sphere(0.07 + (i % 2) * 0.05, mudMat, x + Math.cos(a) * prx * 1.2, -0.05, z + Math.sin(a) * prz * 1.2, { parent: g, scale: [1.2, 0.4, 0.9], seg: 7, cast: false });
      }
    };
    pool(-7.2, -20.4, 1.25, 0.72);
    pool(12.8, -15.4, 1.05, 0.6);
    pool(14.6, 22.6, 0.95, 0.6);
  }

  // ── 4. The dragon pond near the cemetery ──
  buildDragonPond(ctx, g, { mat, waterMat, waterDeep, waterGlint, mudMat, reedMat, reedHead, padMat, lotusMat, lotusCore, rockMat, rockMoss, mossCap, stemMat });

  // ── 5. Guardian dragons: a perched bog dragon by the pond and a big
  //    glider circling over the north wilds ──
  buildBogDragon(ctx, g, -8.3, 19.0, 2.35, rockMat, mossCap);
  buildNorthGlider(ctx, g, -2.5, 5.6, -15.5, 7.4);

  return g;
}

// ── Dragon pond: water, banks, reeds, lily pads, ripples, glints, and the
//    mini dragons and snakes that surface, loop and dive back in ──
function buildDragonPond(ctx, g, M) {
  const P = DRAGON_POND;
  const grp = ctx.group('Dragon pond', 0, 0, 0, g);
  grp.userData.noBlocker = true;
  const { x, z, rx, rz, y } = P;
  const waterY = y;
  const rand = ctx.rand;
  // Bank: layered mud and moss ellipses tucked under the water disc.
  ctx.circle(1, M.mudMat, x, -0.064, z, { parent: grp, rot: [-Math.PI / 2, 0, 0.08], scale: [rx + 0.5, rz + 0.42, 1], seg: 30, cast: false });
  ctx.circle(1, M.mossCap, x + 0.1, -0.062, z - 0.05, { parent: grp, rot: [-Math.PI / 2, 0, -0.25], scale: [rx + 0.72, rz + 0.5, 1], seg: 24, cast: false });
  // Water: deep centre film, main clear coat surface and two bright glints.
  ctx.circle(1, M.waterMat, x, waterY, z, { parent: grp, rot: [-Math.PI / 2, 0, 0.05], scale: [rx, rz, 1], seg: 36, cast: false });
  ctx.circle(1, M.waterDeep, x + 0.1, waterY + 0.004, z + 0.05, { parent: grp, rot: [-Math.PI / 2, 0, 0.3], scale: [rx * 0.62, rz * 0.56, 1], seg: 24, cast: false });
  const glintMat = new THREE.MeshBasicMaterial({ name: 'Pond glint strip', color: 0xa2cfd1, transparent: true, opacity: 0.26, depthWrite: false });
  ctx.circle(1, glintMat, x - 0.5, waterY + 0.007, z - 0.22, { parent: grp, rot: [-Math.PI / 2, 0, 0.45], scale: [0.7, 0.12, 1], seg: 12, cast: false });
  ctx.circle(1, glintMat, x + 0.35, waterY + 0.007, z + 0.3, { parent: grp, rot: [-Math.PI / 2, 0, -0.2], scale: [0.46, 0.09, 1], seg: 12, cast: false });
  // Rim stones around the bank.
  for (let i = 0; i < 16; i += 1) {
    const a = i * (TAU / 16) + 0.2;
    if (i === 1 || i === 2 || i === 15) continue;              // stepping gap toward the cemetery
    const r = 0.75 + rand() * 0.45;
    ctx.ico(0.16 + rand() * 0.16, i % 3 === 0 ? M.rockMoss : M.rockMat, x + Math.cos(a) * (rx + 0.28) * r + 0.1, -0.05 + 0.08, z + Math.sin(a) * (rz + 0.28) * r, { parent: grp, scale: [1.2 + rand() * 0.5, 0.62 + rand() * 0.3, 0.9 + rand() * 0.4], rot: [0, rand() * TAU, 0], detail: 0, cast: false });
  }
  // Reeds: dense on the far and west arcs, sparse on the side facing the yard.
  const reedStems = [];
  for (let i = 0; i < 46; i += 1) {
    const a = -0.3 + (i / 46) * TAU;                             // starts east, runs round the south/west rim
    const edge = 1.02 + rand() * 0.24;
    const px = x + Math.cos(a) * rx * edge, pz = z + Math.sin(a) * rz * edge;
    const h = 0.55 + rand() * 0.85;
    const stem = ctx.cyl(0.012, 0.02, h, M.reedMat, px, -0.06 + h / 2, pz, { parent: grp, seg: 5, rot: [(rand() - 0.5) * 0.2, 0, (rand() - 0.5) * 0.26], cast: false, noBlocker: true });
    reedStems.push({ stem, base: -0.06 + h / 2, phase: rand() * TAU });
    if (i % 2 === 0) ctx.cyl(0.03, 0.034, 0.17, M.reedHead, px, -0.06 + h + 0.04, pz, { parent: grp, seg: 6, cast: false, noBlocker: true });
    if (i % 5 === 0) ctx.plant(px + 0.1, -0.07, pz + 0.05, 'fern', { parent: grp, growth: 0.7, scale: 0.8, seed: 200 + i });
  }
  // Lily pads (notched discs) and three lotus blooms.
  const padSpots = [[-0.9, 0.35, 0.2, 0], [0.75, -0.4, 0.17, 1], [0.2, 0.62, 0.15, 2], [-0.35, -0.72, 0.19, 3], [1.2, 0.42, 0.14, 4], [-1.25, -0.2, 0.16, 5], [0.45, 0.1, 0.13, 6]];
  const padGeo = new THREE.CircleGeometry(1, 14, 0.4, TAU - 0.8);
  padSpots.forEach(([dx, dz, r, i]) => {
    const pad = ctx.mesh(padGeo, M.padMat, x + dx, waterY + 0.012 + i * 0.0006, z + dz, { parent: grp, rot: [-Math.PI / 2, 0, i * 1.7], scale: [r, r * 0.92, 1], cast: false, noBlocker: true });
    pad.userData.noBlocker = true;
  });
  for (const [dx, dz, s] of [[0.2, 0.62, 1], [-0.42, -0.7, 0.85], [0.95, -0.15, 0.9]]) {
    const lg = ctx.group('Lotus', x + dx, waterY + 0.03, z + dz, grp);
    for (let p = 0; p < 5; p += 1) {
      const pa = p * (TAU / 5);
      ctx.sphere(0.075 * s, M.lotusMat, Math.cos(pa) * 0.06 * s, 0.02 * s, Math.sin(pa) * 0.06 * s, { parent: lg, scale: [0.62, 0.5, 1.15], rot: [0, -pa, 0.5], seg: 7, cast: false });
    }
    ctx.sphere(0.045 * s, M.lotusCore, 0, 0.05 * s, 0, { parent: lg, seg: 7, cast: false });
  }
  // Ripple rings: each scales up and fades on its own loop; a shared clock.
  const ripples = [];
  const rippleSpots = [[-0.5, 0.1, 0], [0.55, 0.35, 0.35], [0.1, -0.45, 0.6], [-0.95, -0.3, 0.2], [0.9, -0.25, 0.8], [-0.15, 0.5, 0.5]];
  for (const [dx, dz, phase] of rippleSpots) {
    const rm = new THREE.MeshBasicMaterial({ name: 'Pond ripple', color: 0xaed6d8, transparent: true, opacity: 0.32, depthWrite: false });
    const ring = ctx.mesh(new THREE.TorusGeometry(1, 0.035, 5, 22), rm, x + dx, waterY + 0.016, z + dz, { parent: grp, rot: [Math.PI / 2, 0, 0], seg: 20, cast: false, noBlocker: true });
    ring.userData.noBlocker = true;
    ripples.push({ ring, mat: rm, phase });
  }
  // ── Mini dragons: little winged serpentine creatures that rise out of the
  //    pond, loop once over the water and dip back under with a splash ──
  const miniSpecs = [
    { home: [-0.35, 0.15], color: 0x4fc4ad, fin: 0xe27a62, size: 1.0, speed: 0.11, phase: 0.0, loopR: 0.85, loopDir: 1 },
    { home: [0.55, -0.2], color: 0x6f9fe0, fin: 0xf0b05a, size: 0.78, speed: 0.13, phase: 0.42, loopR: 0.62, loopDir: -1 },
    { home: [-0.75, -0.35], color: 0xc884d8, fin: 0x8fe3d2, size: 0.66, speed: 0.15, phase: 0.71, loopR: 0.52, loopDir: 1 },
  ];
  for (const sp of miniSpecs) {
    const dr = buildMiniDragon(ctx, grp, sp, P, waterY);
    ctx.addAnimated(grp, (t) => dr.animate(t));
  }
  // Two water snakes: slim, finless serpents that swim a figure-eight on the
  // surface, lift their heads to taste the air and slip under for a spell.
  const snakeSpecs = [
    { home: [0.3, 0.25], color: 0x86a85a, belly: 0xe6d490, size: 1.0, speed: 0.085, phase: 0.15, amp: 0.78 },
    { home: [-0.5, -0.25], color: 0xc98a4a, belly: 0xf1dca4, size: 0.82, speed: 0.1, phase: 0.55, amp: 0.62 },
  ];
  for (const sp of snakeSpecs) {
    const sn = buildPondSnake(ctx, grp, sp, P, waterY);
    ctx.addAnimated(grp, (t) => sn.animate(t));
  }
  // Slow reed sway and ripple animation in one shared update.
  ctx.addAnimated(grp, (t) => {
    for (const r of ripples) {
      const u = ((t * 0.16 + r.phase) % 1 + 1) % 1;
      const s = 0.16 + u * 0.62;
      r.ring.scale.set(s, s * 0.72, 1);
      r.mat.opacity = 0.52 * (1 - u) * Math.min(1, u * 6);
    }
    for (let i = 0; i < reedStems.length; i += 1) {
      const r = reedStems[i];
      r.stem.rotation.z = Math.sin(t * 0.9 + r.phase) * 0.045;
    }
  });
  ctx.fountainMotes(18, { x, y: 0.35, z, radiusX: 2.4, radiusZ: 1.8, height: 1.4, color: 0xb8f2e4, size: 0.06, opacity: 0.9 });
  return grp;
}

// Builds one mini dragon: a chain of nested groups (head first, tail last) so
// each segment can undulate, two membrane wings on the shoulders, horns and
// glowing eyes, plus a private splash ripple that fires as it surfaces.
function buildMiniDragon(ctx, parent, sp, P, waterY) {
  const segs = [];
  const segLen = 0.15 * sp.size;
  const n = 8;
  const bodyMat = new THREE.MeshStandardMaterial({ name: 'Mini dragon hide', color: sp.color, roughness: 0.55, emissive: sp.color, emissiveIntensity: 0.22 });
  const bellyMat = new THREE.MeshStandardMaterial({ name: 'Mini dragon belly', color: 0xf3e2b8, roughness: 0.7 });
  const finMat = new THREE.MeshStandardMaterial({ name: 'Mini dragon wing', color: sp.fin, roughness: 0.7, side: THREE.DoubleSide, emissive: sp.fin, emissiveIntensity: 0.2 });
  const hornMat = new THREE.MeshStandardMaterial({ name: 'Mini dragon horn', color: 0xf5e6c2, roughness: 0.5 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff0a8 });
  const root = new THREE.Group();
  parent.add(root);
  let cur = root;
  for (let i = 0; i < n; i += 1) {
    const sg = i === 0 ? root : new THREE.Group();
    if (i > 0) { sg.position.x = -segLen; cur.add(sg); }
    const r = 0.085 * sp.size * (1 - (i / n) * 0.74);
    ctx.sphere(r, bodyMat, 0, 0, 0, { parent: sg, scale: [segLen / r * 0.86, 0.9, 0.92], seg: 8, cast: true, noBlocker: true });
    if (i < n - 2) ctx.sphere(r * 0.72, bellyMat, -segLen * 0.06, -r * 0.42, 0, { parent: sg, scale: [1.2, 0.55, 0.85], seg: 7, cast: false, noBlocker: true });
    if (i % 2 === 1 && i < n - 1) {
      // Dorsal spine fin.
      const spMesh = ctx.cone(r * 0.62, r * 1.65, finMat, -segLen * 0.1, r * 0.86, 0, { parent: sg, rot: [0, 0, 0.55], seg: 4, cast: false, noBlocker: true });
      spMesh.userData.noBlocker = true;
    }
    if (i === n - 1) {
      // Tail spade.
      const tail = ctx.cone(r * 1.25, r * 3.0, finMat, -segLen * 0.9, 0.005, 0, { parent: sg, rot: [0, 0, Math.PI / 2], seg: 4, cast: false, noBlocker: true });
      tail.scale.set(1, 1, 0.32);
    }
    segs.push(sg);
    cur = sg;
  }
  // Head on segment 0: snout, brow ridges, swept-back horns and bright eyes.
  const head = ctx.group('Mini dragon head', 0.05 * sp.size, 0.02 * sp.size, 0, segs[0]);
  ctx.sphere(0.085 * sp.size, bodyMat, 0.02 * sp.size, 0, 0, { parent: head, scale: [1.15, 0.85, 0.92], seg: 9, noBlocker: true });
  ctx.sphere(0.055 * sp.size, bodyMat, 0.1 * sp.size, -0.012 * sp.size, 0, { parent: head, scale: [1.25, 0.66, 0.78], seg: 8, noBlocker: true });
  ctx.sphere(0.036 * sp.size, finMat, 0.13 * sp.size, -0.022 * sp.size, 0, { parent: head, scale: [1.05, 0.42, 0.8], seg: 6, cast: false, noBlocker: true });
  for (const s of [-1, 1]) {
    ctx.sphere(0.016 * sp.size, eyeMat, 0.066 * sp.size, 0.034 * sp.size, s * 0.056 * sp.size, { parent: head, seg: 6, cast: false, noBlocker: true });
    ctx.cone(0.02 * sp.size, 0.12 * sp.size, hornMat, -0.02 * sp.size, 0.085 * sp.size, s * 0.048 * sp.size, { parent: head, rot: [-s * 0.32, 0, 0.85], seg: 5, noBlocker: true });
    // Cheek frill.
    const frill = ctx.cone(0.032 * sp.size, 0.09 * sp.size, finMat, -0.04 * sp.size, -0.01 * sp.size, s * 0.07 * sp.size, { parent: head, rot: [s * 1.25, 0, 0.4], seg: 4, cast: false, noBlocker: true });
    frill.scale.set(1, 1, 0.35);
  }
  // A little glowing lure on a stalk like a deep-sea angler.
  ctx.tube([[0.03 * sp.size, 0.075 * sp.size, 0], [0.09 * sp.size, 0.17 * sp.size, 0], [0.16 * sp.size, 0.15 * sp.size, 0]], 0.008 * sp.size, hornMat, { parent: head, segments: 6, radial: 4, cast: false, noBlocker: true });
  ctx.sphere(0.024 * sp.size, eyeMat, 0.165 * sp.size, 0.145 * sp.size, 0, { parent: head, seg: 6, cast: false, noBlocker: true });
  // Wings on the first body segment: a shoulder strut and a three-point membrane.
  const wings = [];
  for (const s of [-1, 1]) {
    const wg = ctx.group('Mini dragon wing', 0, 0.04 * sp.size, s * 0.05 * sp.size, segs[1]);
    const span = 0.42 * sp.size;
    const mem = new THREE.BufferGeometry();
    mem.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0,
      -0.16 * sp.size, 0.16 * sp.size, s * span * 0.55,
      -0.2 * sp.size, 0.02 * sp.size, s * span,
      -0.3 * sp.size, -0.08 * sp.size, s * span * 0.72,
      -0.22 * sp.size, -0.06 * sp.size, 0,
    ], 3));
    mem.setIndex([0, 1, 2, 0, 2, 4, 2, 3, 4]);
    mem.computeVertexNormals();
    const wm = ctx.mesh(mem, finMat, 0, 0, 0, { parent: wg, cast: true, noBlocker: true });
    wm.userData.noBlocker = true;
    ctx.tube([[0, 0, 0], [-0.16 * sp.size, 0.16 * sp.size, s * span * 0.55], [-0.2 * sp.size, 0.02 * sp.size, s * span]], 0.016 * sp.size, bodyMat, { parent: wg, segments: 8, radial: 4, noBlocker: true });
    wings.push({ wg, s });
  }
  // Splash ripple that pulses when the dragon breaks or hits the water.
  const splashMat = new THREE.MeshBasicMaterial({ name: 'Dragon splash', color: 0xe2faf5, transparent: true, opacity: 0, depthWrite: false });
  const splash = ctx.mesh(new THREE.TorusGeometry(1, 0.06, 5, 20), splashMat, P.x + sp.home[0] * P.rx, waterY + 0.02, P.z + sp.home[1] * P.rz, { parent, rot: [Math.PI / 2, 0, 0], cast: false, noBlocker: true });
  const hx = P.x + sp.home[0] * P.rx, hz = P.z + sp.home[1] * P.rz;
  const ring = sp.loopR;
  const animate = (t) => {
    const u = ((t * sp.speed + sp.phase) % 1 + 1) % 1;
    const emerge = smooth(0.0, 0.16, u);
    const dive = 1 - smooth(0.8, 0.97, u);
    const env = Math.min(emerge, dive);
    const hidden = env < 0.02;
    root.visible = !hidden;
    // Loop path: an ellipse over the water around the home spot that widens
    // as the dragon climbs, always staying inside the pond's own ellipse.
    const theta = u * TAU * 1.0 * sp.loopDir + sp.phase * TAU;
    const rad = ring * (0.35 + 0.65 * env) * 0.56;
    const px = P.x + (sp.home[0] * 0.5 + Math.cos(theta) * rad) * P.rx;
    const pz = P.z + (sp.home[1] * 0.5 + Math.sin(theta) * rad) * P.rz * 0.9;
    const climb = Math.sin(clamp01((u - 0.08) / 0.84) * Math.PI);
    const py = waterY + 0.02 + env * (0.55 + climb * 1.05) * sp.size;
    root.position.set(px, py, pz);
    // Heading along the tangent, banked into the turn.
    const tx = -Math.sin(theta) * P.rx * sp.loopDir, tz = Math.cos(theta) * P.rz * 0.9 * sp.loopDir;
    root.rotation.set(0, Math.atan2(-tz, tx), 0);
    root.rotation.z = Math.sin(u * TAU * 2 + sp.phase * 9) * 0.28 * env + 0.18 * env;
    root.rotation.x = Math.cos(theta) * 0.22 * env;
    root.scale.setScalar(0.55 + 0.45 * env);
    // Undulate every segment; flap the wings faster near the top of the loop.
    for (let i = 0; i < segs.length; i += 1) {
      if (i === 0) continue;
      segs[i].rotation.y = Math.sin(t * 6.4 - i * 0.78 + sp.phase * 20) * (0.24 + 0.14 * env);
    }
    head.rotation.y = Math.sin(t * 2.3 + sp.phase * 12) * 0.25;
    const flap = Math.sin(t * 12.5 + sp.phase * 30) * 0.62 + 0.18;
    for (const w of wings) w.wg.rotation.x = w.s * flap * (0.45 + 0.75 * env);
    // Splash pulses at surfacing (u ~ 0.02) and diving (u ~ 0.9).
    const sp1 = clamp01(1 - Math.abs(u - 0.04) / 0.07);
    const sp2 = clamp01(1 - Math.abs(u - 0.9) / 0.07);
    const sv = Math.max(sp1, sp2);
    splash.position.set(hx, waterY + 0.02, hz);
    splash.scale.set(0.2 + sv * 0.8, 0.2 + sv * 0.8, 1);
    splashMat.opacity = sv * 0.65;
    void hidden;
  };
  animate(0);
  return { root, animate };
}

// A slim pond snake: 9 segment chain, no wings, head with bright eyes and a
// forked tongue. Swims a figure-eight, lifts its head periodically, dips.
function buildPondSnake(ctx, parent, sp, P, waterY) {
  const segs = [];
  const segLen = 0.14 * sp.size;
  const n = 9;
  const bodyMat = new THREE.MeshStandardMaterial({ name: 'Pond snake scale', color: sp.color, roughness: 0.42, metalness: 0.1, emissive: sp.color, emissiveIntensity: 0.12 });
  const bellyMat = new THREE.MeshStandardMaterial({ name: 'Pond snake belly', color: sp.belly, roughness: 0.6 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe27a });
  const tongueMat = new THREE.MeshBasicMaterial({ color: 0xe0506a });
  const root = new THREE.Group();
  parent.add(root);
  let cur = root;
  for (let i = 0; i < n; i += 1) {
    const sg = i === 0 ? root : new THREE.Group();
    if (i > 0) { sg.position.x = -segLen; cur.add(sg); }
    const r = 0.062 * sp.size * (1 - (i / n) * 0.8);
    ctx.sphere(r, bodyMat, 0, 0, 0, { parent: sg, scale: [segLen / r * 0.92, 0.82, 0.9], seg: 8, cast: false, noBlocker: true });
    if (i % 2 === 0 && i < n - 1) ctx.sphere(r * 0.62, bellyMat, 0, -r * 0.4, 0, { parent: sg, scale: [1.35, 0.5, 0.82], seg: 6, cast: false, noBlocker: true });
    segs.push(sg);
    cur = sg;
  }
  const head = ctx.group('Pond snake head', 0.055 * sp.size, 0.015 * sp.size, 0, segs[0]);
  ctx.sphere(0.07 * sp.size, bodyMat, 0.03 * sp.size, 0, 0, { parent: head, scale: [1.35, 0.72, 0.92], seg: 9, noBlocker: true });
  ctx.sphere(0.05 * sp.size, bellyMat, 0.075 * sp.size, -0.02 * sp.size, 0, { parent: head, scale: [1.15, 0.5, 0.85], seg: 7, cast: false, noBlocker: true });
  for (const s of [-1, 1]) ctx.sphere(0.016 * sp.size, eyeMat, 0.055 * sp.size, 0.03 * sp.size, s * 0.046 * sp.size, { parent: head, seg: 6, cast: false, noBlocker: true });
  const tongue = ctx.group('Snake tongue', 0.105 * sp.size, -0.012 * sp.size, 0, head);
  ctx.box(0.07 * sp.size, 0.008 * sp.size, 0.008 * sp.size, tongueMat, 0.03 * sp.size, 0, 0, { parent: tongue, cast: false, noBlocker: true });
  ctx.box(0.03 * sp.size, 0.008 * sp.size, 0.008 * sp.size, tongueMat, 0.07 * sp.size, 0, 0.014 * sp.size, { parent: tongue, rot: [0, 0.5, 0], cast: false, noBlocker: true });
  ctx.box(0.03 * sp.size, 0.008 * sp.size, 0.008 * sp.size, tongueMat, 0.07 * sp.size, 0, -0.014 * sp.size, { parent: tongue, rot: [0, -0.5, 0], cast: false, noBlocker: true });
  const animate = (t) => {
    const u = ((t * sp.speed + sp.phase) % 1 + 1) % 1;
    // Underwater stretch at the end of each loop; tail end vanishes first.
    const out = smooth(0.0, 0.1, u) * (1 - smooth(0.88, 0.99, u));
    const lift = smooth(0.2, 0.34, u) * clamp01(1 - Math.abs(u - 0.42) / 0.1) + smooth(0.62, 0.72, u) * clamp01(1 - Math.abs(u - 0.76) / 0.08) * 0.7;
    root.visible = out > 0.02;
    // Figure-eight: x = A sin, z = B sin(2*theta).
    const th = u * TAU + sp.phase * TAU;
    const px = P.x + Math.sin(th) * P.rx * 0.58 * sp.amp;
    const pz = P.z + Math.sin(th * 2) * P.rz * 0.42 * sp.amp + 0.12 * sp.size;
    const py = waterY + 0.035 + out * 0.03 + lift * 0.34 * sp.size;
    root.position.set(px, py, pz);
    const dx = Math.cos(th) * P.rx * 0.58 * sp.amp, dz = Math.cos(th * 2) * 2 * P.rz * 0.42 * sp.amp;
    root.rotation.set(0, Math.atan2(-dz, dx), lift * 0.55);
    root.scale.setScalar(0.5 + 0.5 * out);
    for (let i = 0; i < segs.length; i += 1) {
      if (i === 0) continue;
      // Body rides the water for the first segments, the tail dips under last.
      const sub = clamp01((i / segs.length - out * 1.05) * 3.2);
      segs[i].position.y = -sub * 0.2 + Math.sin(t * 4.6 - i * 0.85 + sp.phase * 10) * 0.03 * (1 - sub);
      segs[i].rotation.y = Math.sin(t * 4.8 - i * 0.82 + sp.phase * 10) * (0.34 + 0.1 * lift);
      segs[i].rotation.z = -lift * 0.1;
    }
    head.rotation.y = Math.sin(t * 5.2 + sp.phase * 10) * 0.3;
    tongue.visible = ((t * 0.9 + sp.phase * 5) % 1) < 0.3;
    tongue.scale.x = 0.6 + 0.5 * Math.abs(Math.sin(t * 9));
  };
  animate(0);
  return { root, animate };
}

// A larger, hand-drawn bog dragon: a moss-backed quadruped with a long
// horned neck, folded bat wings, plated belly, curling spade tail and glowing
// eyes. It sits on a boulder beside the pond, breathing, turning its head and
// shifting its wings. Returns the group.
function buildBogDragon(ctx, parent, x, z, yaw, rockMat, mossCap) {
  const m = ctx.materials;
  const hide = new THREE.MeshStandardMaterial({ name: 'Bog dragon hide', color: 0x5c7a52, roughness: 0.72, emissive: 0x16220f, emissiveIntensity: 0.25 });
  const hideDark = new THREE.MeshStandardMaterial({ name: 'Bog dragon back', color: 0x3c5642, roughness: 0.8 });
  const belly = new THREE.MeshStandardMaterial({ name: 'Bog dragon belly', color: 0xd0a860, roughness: 0.7 });
  const spine = new THREE.MeshStandardMaterial({ name: 'Bog dragon spines', color: 0x9a5a86, roughness: 0.6, emissive: 0x3a1630, emissiveIntensity: 0.35 });
  const wingMat = new THREE.MeshStandardMaterial({ name: 'Bog dragon wing', color: 0x35566a, roughness: 0.75, side: THREE.DoubleSide, emissive: 0x0e2434, emissiveIntensity: 0.3 });
  const horn = new THREE.MeshStandardMaterial({ name: 'Bog dragon horn', color: 0xe9d8ae, roughness: 0.5 });
  const eye = new THREE.MeshBasicMaterial({ color: 0xffd45e });
  const g = ctx.group('Bog dragon perch', x, -0.05, z, parent);
  g.rotation.y = yaw;
  g.userData.noBlocker = true;
  // Perch boulder with a mossy cap.
  ctx.ico(0.72, rockMat, 0, 0.3, 0, { parent: g, scale: [1.25, 0.62, 1.05], rot: [0.1, 0.7, 0.05], detail: 1, noBlocker: true });
  ctx.sphere(0.6, mossCap, 0.04, 0.66, -0.04, { parent: g, scale: [1.2, 0.22, 1.0], seg: 10, cast: false });
  const dragon = ctx.group('Bog dragon', 0, 0.68, 0, g);
  // Torso: a heavy barrel with a paler plated belly and moss on the back.
  const torso = ctx.group('Bog dragon torso', 0, 0.28, 0, dragon);
  ctx.sphere(0.36, hide, 0, 0, 0, { parent: torso, scale: [1.55, 0.86, 0.9], seg: 12 });
  ctx.sphere(0.3, belly, 0.02, -0.12, 0.02, { parent: torso, scale: [1.45, 0.55, 0.86], seg: 10, cast: false });
  for (let i = 0; i < 4; i += 1) ctx.box(0.34, 0.03, 0.42 - i * 0.03, hideDark, -0.18 + i * 0.14, -0.24 + i * 0.012, 0, { parent: torso, rot: [0, 0, 0.06], cast: false });
  ctx.sphere(0.26, mossCap, -0.08, 0.2, 0.02, { parent: torso, scale: [1.4, 0.3, 0.9], seg: 9, cast: false });
  // Back spines along the spine.
  for (let i = 0; i < 6; i += 1) {
    const sx = -0.46 + i * 0.17;
    ctx.cone(0.06 - i * 0.004, 0.24 + Math.sin(i * 1.3) * 0.08, spine, sx, 0.3 + Math.sin(i * 0.6) * 0.02, 0, { parent: torso, rot: [0, 0, -0.3 - i * 0.05], seg: 5 });
  }
  // Legs: front pair planted on the rock, hind pair tucked.
  for (const [lx, lz, s] of [[0.34, 0.24, 1], [0.34, -0.24, 1], [-0.34, 0.26, 0.9], [-0.34, -0.26, 0.9]]) {
    ctx.cyl(0.085 * s, 0.115 * s, 0.34, hide, lx, -0.3, lz, { parent: torso, seg: 8, rot: [lz * 0.5, 0, -0.12] });
    for (let c = 0; c < 3; c += 1) ctx.cone(0.032, 0.09, horn, lx + 0.07 + c * 0.0, -0.46, lz + (c - 1) * 0.07, { parent: torso, rot: [0.2 * (c - 1), 0, -Math.PI / 2], seg: 5, cast: false });
  }
  // Tail: three curling segments ending in a spade.
  const tailA = ctx.group('Dragon tail a', -0.5, 0.02, 0, torso);
  tailA.rotation.z = -0.28;
  ctx.sphere(0.16, hide, -0.18, 0, 0, { parent: tailA, scale: [1.5, 0.8, 0.82], seg: 9 });
  const tailB = ctx.group('Dragon tail b', -0.4, -0.02, 0, tailA);
  tailB.rotation.z = -0.42; tailB.rotation.y = 0.35;
  ctx.sphere(0.11, hide, -0.16, 0, 0, { parent: tailB, scale: [1.7, 0.8, 0.8], seg: 8 });
  const tailC = ctx.group('Dragon tail c', -0.36, 0, 0, tailB);
  tailC.rotation.z = -0.5;
  ctx.sphere(0.07, hideDark, -0.14, 0, 0, { parent: tailC, scale: [2.0, 0.75, 0.8], seg: 7 });
  const spade = ctx.cone(0.14, 0.28, spine, -0.36, 0, 0, { parent: tailC, rot: [0, 0, Math.PI / 2], seg: 4, cast: false });
  spade.scale.set(1, 1, 0.34);
  // Neck: three lifting segments, then the head.
  const neckA = ctx.group('Dragon neck a', 0.46, 0.12, 0, torso);
  neckA.rotation.z = -0.55;
  ctx.sphere(0.19, hide, 0.14, 0, 0, { parent: neckA, scale: [1.5, 0.85, 0.82], seg: 9 });
  const neckB = ctx.group('Dragon neck b', 0.3, 0.02, 0, neckA);
  neckB.rotation.z = 0.34;
  ctx.sphere(0.155, hide, 0.13, 0, 0, { parent: neckB, scale: [1.5, 0.84, 0.8], seg: 9 });
  ctx.sphere(0.1, belly, 0.14, -0.06, 0.02, { parent: neckB, scale: [1.6, 0.5, 0.78], seg: 8, cast: false });
  const head = ctx.group('Dragon head', 0.28, 0.02, 0, neckB);
  ctx.sphere(0.17, hide, 0.06, 0, 0, { parent: head, scale: [1.2, 0.86, 0.86], seg: 10 });
  ctx.sphere(0.12, hideDark, 0.22, -0.02, 0, { parent: head, scale: [1.45, 0.62, 0.74], seg: 9 });
  ctx.sphere(0.09, belly, 0.24, -0.075, 0, { parent: head, scale: [1.3, 0.4, 0.7], seg: 8, cast: false });
  for (const sx of [-1, 1]) {
    ctx.sphere(0.03, eye, 0.12, 0.06, sx * 0.105, { parent: head, seg: 7, cast: false });
    ctx.sphere(0.045, hideDark, 0.1, 0.105, sx * 0.095, { parent: head, scale: [1.25, 0.5, 0.8], seg: 7, cast: false });
    // Swept horns: two curving segments each.
    const h1 = ctx.tube([[0.0, 0.1, sx * 0.09], [-0.12, 0.2, sx * 0.17], [-0.32, 0.24, sx * 0.24]], 0.042, horn, { parent: head, segments: 10, radial: 6 });
    void h1;
    ctx.tube([[-0.3, 0.235, sx * 0.23], [-0.46, 0.19, sx * 0.28], [-0.56, 0.1, sx * 0.26]], 0.026, horn, { parent: head, segments: 8, radial: 5 });
    // Whisker barbels.
    ctx.tube([[0.26, -0.06, sx * 0.07], [0.36, -0.14, sx * 0.16], [0.44, -0.06, sx * 0.22]], 0.014, spine, { parent: head, segments: 8, radial: 4, cast: false });
    // Brow spike.
    ctx.cone(0.03, 0.1, spine, 0.15, 0.15, sx * 0.08, { parent: head, rot: [sx * 0.3, 0, -0.5], seg: 4, cast: false });
  }
  // A soft ember glow at the nostrils that pulses as it breathes.
  const nostrilMat = new THREE.MeshBasicMaterial({ name: 'Dragon ember breath', color: 0xffb45a, transparent: true, opacity: 0.0, depthWrite: false });
  const breath = ctx.sphere(0.09, nostrilMat, 0.36, -0.04, 0, { parent: head, scale: [1.6, 0.8, 0.9], seg: 8, cast: false });
  breath.userData.noBlocker = true;
  // Folded wings: shoulder, arm strut and a three-lobed membrane on each side.
  const wings = [];
  for (const sx of [-1, 1]) {
    const wg = ctx.group('Bog dragon wing', 0.12, 0.26, sx * 0.26, torso);
    const pts = [
      0.1, 0, 0,
      -0.18, 0.42, sx * 0.3,
      -0.44, 0.38, sx * 0.5,
      -0.62, 0.1, sx * 0.44,
      -0.46, -0.14, sx * 0.3,
      -0.2, -0.08, sx * 0.12,
    ];
    const wgeo = new THREE.BufferGeometry();
    wgeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    wgeo.setIndex([0, 1, 5, 1, 2, 5, 2, 4, 5, 2, 3, 4]);
    wgeo.computeVertexNormals();
    const wm = ctx.mesh(wgeo, wingMat, 0, 0, 0, { parent: wg, cast: true, noBlocker: true });
    wm.userData.noBlocker = true;
    ctx.tube([[0.1, 0, 0], [-0.18, 0.42, sx * 0.3], [-0.44, 0.38, sx * 0.5], [-0.62, 0.1, sx * 0.44]], 0.032, hideDark, { parent: wg, segments: 12, radial: 5 });
    wings.push({ wg, sx });
  }
  ctx.addAnimated(g, (t) => {
    // Breathing: slow swell of torso and belly, head lifts and looks around.
    const breath2 = Math.sin(t * 1.1);
    torso.scale.set(1 + breath2 * 0.022, 1 + breath2 * 0.035, 1 + breath2 * 0.03);
    neckA.rotation.y = Math.sin(t * 0.4) * 0.28;
    neckB.rotation.y = Math.sin(t * 0.4 - 0.5) * 0.22;
    head.rotation.y = Math.sin(t * 0.55 + 1.1) * 0.34;
    head.rotation.z = Math.sin(t * 0.7) * 0.06 - 0.05;
    neckA.rotation.z = -0.55 + Math.sin(t * 0.6) * 0.05;
    tailA.rotation.y = Math.sin(t * 0.8) * 0.16;
    tailB.rotation.y = Math.sin(t * 0.8 - 0.7) * 0.3 + 0.35;
    tailC.rotation.y = Math.sin(t * 0.8 - 1.4) * 0.4;
    for (const w of wings) w.wg.rotation.x = w.sx * (0.06 + Math.max(0, Math.sin(t * 0.45 + w.sx)) * 0.12);
    const glow = Math.max(0, Math.sin(t * 0.9)) ** 3;
    nostrilMat.opacity = glow * 0.55;
    breath.scale.set(0.5 + glow * 1.5, 0.5 + glow * 0.8, 0.9);
  });
  return g;
}

// A big distant glider circling above the north wilds: dark teal silhouette
// with slowly beating membrane wings, banked into a wide loop.
function buildNorthGlider(ctx, parent, cx, cy, cz, radius) {
  const wingMat = new THREE.MeshStandardMaterial({ name: 'Glider wing', color: 0x3c6478, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x102a3a, emissiveIntensity: 0.4 });
  const bodyMat = new THREE.MeshStandardMaterial({ name: 'Glider body', color: 0x2f4e60, roughness: 0.75, emissive: 0x0c1f2c, emissiveIntensity: 0.35 });
  const crestMat = new THREE.MeshStandardMaterial({ name: 'Glider crest', color: 0xc9806a, roughness: 0.7, emissive: 0x3a1810, emissiveIntensity: 0.3 });
  const g = ctx.group('North gliding dragon', cx, cy, cz, parent);
  g.userData.noBlocker = true;
  ctx.sphere(0.34, bodyMat, 0, 0, 0, { parent: g, scale: [2.3, 0.62, 0.62], seg: 10, noBlocker: true });
  ctx.sphere(0.2, bodyMat, 0.72, 0.04, 0, { parent: g, scale: [1.35, 0.72, 0.72], seg: 8, noBlocker: true });
  ctx.tube([[0.8, 0.06, 0], [1.15, 0.1, 0], [1.42, 0.02, 0]], 0.075, bodyMat, { parent: g, segments: 8, radial: 6, noBlocker: true });
  ctx.cone(0.16, 0.42, crestMat, 0.42, 0.16, 0, { parent: g, rot: [0, 0, -1.05], seg: 4, noBlocker: true });
  ctx.tube([[-0.7, 0.02, 0], [-1.4, 0.06, 0], [-2.1, -0.04, 0]], 0.065, bodyMat, { parent: g, segments: 10, radial: 6, noBlocker: true });
  const spade = ctx.cone(0.2, 0.44, crestMat, -2.3, -0.05, 0, { parent: g, rot: [0, 0, Math.PI / 2], seg: 4, noBlocker: true });
  spade.scale.set(1, 1, 0.3);
  const wings = [];
  for (const sx of [-1, 1]) {
    const wg = ctx.group('Glider wing', 0.1, 0.08, sx * 0.12, g);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      0.34, 0, 0,
      0.05, 0.04, sx * 0.9,
      -0.34, 0.0, sx * 1.75,
      -0.62, -0.06, sx * 1.15,
      -0.4, -0.05, sx * 0.25,
    ], 3));
    geo.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4]);
    geo.computeVertexNormals();
    const wm = ctx.mesh(geo, wingMat, 0, 0, 0, { parent: wg, cast: false, noBlocker: true });
    wm.userData.noBlocker = true;
    ctx.tube([[0.34, 0, 0], [0.05, 0.04, sx * 0.9], [-0.34, 0, sx * 1.75]], 0.05, bodyMat, { parent: wg, segments: 10, radial: 5, cast: false });
    wings.push({ wg, sx });
  }
  ctx.addAnimated(g, (t) => {
    const th = t * 0.09;
    g.position.set(cx + Math.cos(th) * radius, cy + Math.sin(th * 2.1) * 0.55, cz + Math.sin(th) * radius * 0.55);
    g.rotation.set(Math.cos(th) * 0.18, Math.atan2(-Math.cos(th) * radius * 0.55, -Math.sin(th) * radius), Math.sin(th) * 0.26);
    const flap = Math.sin(t * 1.9) * 0.24 + 0.06;
    for (const w of wings) w.wg.rotation.x = w.sx * flap;
  });
  return g;
}
