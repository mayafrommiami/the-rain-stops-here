// The Lungworks: a glowing cavern grove around the pressure mine.
// Layered depth (flanking purple boulders, stalagmites, hanging stalactites,
// a far warm glow), golden ore crystals and fungus shelves rooting the deck
// edges, a slatted iron catwalk over the south grate strip with light pooling
// underneath, hanging bulb garlands, ginkgo litter and drifting spores.
//
// NOTE: open-world's carveConnectorSwaths() hides meshes whose bounding-box
// centre lies outside the play rect (+1.6 m) and inside a connection ribbon's
// swath (the Warm Pipe Walk runs along x = -4 from the north; the Salt Stair
// leaves east along z ~5.5). Everything here is tested with carveSafe().
import { commonLife } from './common.js';
import { createCreature } from '../asset-kit.js';

const TAU = Math.PI * 2;
const CARVE = [
  { pts: [[-4, -20], [-4, 7.4]], w: 2.2 },                                    // canopy-lungworks
  { pts: [[13, 5.5], [14.1, 5.5], [16.2, 5.5], [22.7, 6.1], [40, 7.4]], w: 2.25 }, // lungworks-salt
];
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
// The play rect for lungworks is x -17.1..17.3, z 3.15..9.25 (expanded 1.6 m by
// the carve rule, so its centre is safe); only things outside that fall inside
// a corridor swath are hidden.
function carveSafe(cx, cz, sx, sz, margin = 0.15) {
  if (cx >= -18.7 && cx <= 18.9 && cz >= 1.55 && cz <= 10.85) return true;
  return CARVE.every((c) => {
    for (let i = 0; i < c.pts.length - 1; i += 1) {
      if (segDist(cx, cz, c.pts[i][0], c.pts[i][1], c.pts[i + 1][0], c.pts[i + 1][1]) <= c.w + margin) return false;
    }
    return true;
  });
}

export default function dress(life) {
  const { m, rand, THREE } = life;
  const ctx = life.ctx;
  const surf = (ctx._surfaces && ctx._surfaces[life.id]) || {};
  const groundY = -0.08;   // violet cavern floor
  const laneY = 0.44;      // violet lane / player footing

  // Keep solids off the walk band and every anchor's apron.
  const anchors = Object.values(ctx.anchors || {});
  const nearAnchor = (x, z, pad = 0.4) => anchors.some((a) => {
    const p = a.position || a;
    return Math.hypot(x - p.x, z - p.z) < ((a.radius ?? 1.7) + pad);
  });
  const free = (x, z, pad = 0.4) => (z <= 2.84 || z >= 9.56 || Math.abs(x) >= 17.9) && !nearAnchor(x, z, pad);

  // ---------------------------------------------------------------------
  // Palette: glowing amber ore, lilac rock, teal lichen.
  // ---------------------------------------------------------------------
  const goldA = life.mat(0xffb938, { roughness: 0.24, metalness: 0.05, emissive: 0xff8a12, emissiveIntensity: 0.62, opacity: 0.96 });
  const goldB = life.mat(0xffd65e, { roughness: 0.24, metalness: 0.05, emissive: 0xffa426, emissiveIntensity: 0.5, opacity: 0.94 });
  const lilac = life.mat(0xc89aff, { roughness: 0.25, metalness: 0.05, emissive: 0x7a3fd0, emissiveIntensity: 0.55, opacity: 0.92 });
  const crystalMats = [goldA, goldB, lilac];
  const rockMats = [
    life.mat(0x4b3588, { roughness: 0.95, emissive: 0x1c1038, emissiveIntensity: 0.35 }),
    life.mat(0x5e44a0, { roughness: 0.95, emissive: 0x221446, emissiveIntensity: 0.32 }),
    life.mat(0x3c2c70, { roughness: 0.95, emissive: 0x150c2c, emissiveIntensity: 0.35 }),
  ];
  const mossMat = life.mat(0x3f7a6a, { roughness: 0.95, emissive: 0x103028, emissiveIntensity: 0.3 });
  const warmPool = life.mat(0xffb84a, { opacity: 0.32, flat: false, roughness: 1, polygonOffset: true, depthWrite: false, emissive: 0xff9a30, emissiveIntensity: 0.5 });
  const glowPool = life.mat(0x7fe6ff, { opacity: 0.26, flat: false, roughness: 1, polygonOffset: true, depthWrite: false, emissive: 0x3fb6d8, emissiveIntensity: 0.45 });

  // ---------------------------------------------------------------------
  // 2. South catwalk: thin iron slats at the player's 0.44 footing, with
  //    glow-caps peeking through the seams. Two instanced runs (west and
  //    middle) + a few single slats at the far east, all carve-safe.
  // ---------------------------------------------------------------------
  const catwalk = ctx.group('South catwalk');
  {
    const rows = [7.42, 7.68, 7.94, 8.20, 8.46, 8.72, 8.98, 9.22];
    const runs = [
      { cols: [-16.6, -13.8, -11.0, -8.2], name: 'Catwalk slats west' },
      { cols: [0.2, 3.0, 5.8, 8.6], name: 'Catwalk slats mid' },
    ];
    const slatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.15, flatShading: true });
    const tones = [0x3d3858, 0x474066, 0x34304c, 0x5a4636];
    for (const run of runs) {
      const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.52, 0.055, 0.2), slatMat, run.cols.length * rows.length);
      inst.name = run.name;
      inst.castShadow = false; inst.receiveShadow = true;
      const dummy = new THREE.Object3D(); const col = new THREE.Color();
      let n = 0;
      for (const x of run.cols) {
        for (const z of rows) {
          dummy.position.set(x + (rand() - 0.5) * 0.05, 0.4125, z + (rand() - 0.5) * 0.03);
          dummy.rotation.set(0, (rand() - 0.5) * 0.05, 0);
          dummy.scale.set(1, 1, 0.9 + rand() * 0.2);
          dummy.updateMatrix();
          inst.setMatrixAt(n, dummy.matrix);
          col.setHex(tones[rand() < 0.08 ? 3 : Math.floor(rand() * 3)]).offsetHSL(0, 0, (rand() - 0.5) * 0.05);
          inst.setColorAt(n, col);
          n += 1;
        }
      }
      inst.instanceMatrix.needsUpdate = true; inst.instanceColor.needsUpdate = true;
      catwalk.add(inst);
    }
    // Far east: single half-slats that each stay clear of the salt-stair swath.
    for (const x of [11.2, 12.4, 13.6, 14.8, 16.0, 17.1]) {
      for (const z of rows) {
        const hx = x + (rand() - 0.5) * 0.05;
        if (!carveSafe(hx, z, 1.15, 0.2)) continue;
        ctx.box(1.12, 0.055, 0.2, slatMat, hx, 0.4125, z, { parent: catwalk, cast: false, rot: [0, (rand() - 0.5) * 0.04, 0] });
      }
    }

    // Thin side rail posts along the catwalk's south lip (outside the band).
    const postMat = life.mat(0x4a3f5e, { roughness: 0.7, metalness: 0.2 });
    const railSpots = [];
    for (let x = -16.6; x <= 17.0; x += 2.8) {
      if (!carveSafe(x, 9.64, 0.14, 0.14, 0.05)) continue;
      ctx.cyl(0.05, 0.06, 0.62, postMat, x, 0.72, 9.64, { parent: catwalk, seg: 6 });
      ctx.sphere(0.07, goldB, x, 1.06, 9.64, { parent: catwalk, seg: 6, cast: false });
      railSpots.push(x);
    }
    for (let i = 0; i < railSpots.length - 1; i += 1) {
      if (railSpots[i + 1] - railSpots[i] > 3.6) continue;
      ctx.beam([railSpots[i], 0.96, 9.64], [railSpots[i + 1], 0.96, 9.64], 0.03, 0.03, postMat, { parent: catwalk, seg: 5 });
    }
    if (railSpots.length) life.glows((railSpots[0] + railSpots[railSpots.length - 1]) / 2, 9.5, { count: 8, color: 0xffd27a, rx: 11, rz: 0.05, y: 0.86, height: 0.05, size: 0.055, opacity: 0.75 });
  }

  // Glow-caps under the slats, visible through the seams (two carve-safe runs).
  {
    const capGeo = new THREE.IcosahedronGeometry(0.09, 0);
    const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const palette = [0x8fe6ff, 0x9ff0c0, 0xd9a6ff, 0xffe08a];
    for (const [x0, x1, count] of [[-17.0, -5.6, 16], [-0.9, 9.3, 16]]) {
      const inst = new THREE.InstancedMesh(capGeo, capMat, count);
      inst.frustumCulled = false; inst.castShadow = false; inst.receiveShadow = false;
      const dummy = new THREE.Object3D(); const col = new THREE.Color();
      for (let i = 0; i < count; i += 1) {
        dummy.position.set(x0 + rand() * (x1 - x0), 0.24 + rand() * 0.06, 7.48 + rand() * 1.84);
        const s = 0.55 + rand() * 0.9;
        dummy.scale.set(s, s * 0.8, s);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, col.setHex(palette[Math.floor(rand() * palette.length)]));
      }
      inst.instanceMatrix.needsUpdate = true; inst.instanceColor.needsUpdate = true;
      inst.name = 'Catwalk glow caps';
      catwalk.add(inst);
    }
  }

  // ---------------------------------------------------------------------
  // 3. Glow-fungus shelves (instanced clusters). Each cluster is its own
  //    tiny batch so the connector carve never swallows a whole zone.
  // ---------------------------------------------------------------------
  {
    const capGeo = new THREE.IcosahedronGeometry(0.12, 0);
    const stemGeo = new THREE.CylinderGeometry(0.022, 0.03, 1, 5).translate(0, 0.5, 0);
    const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x8a80b4, roughness: 0.85, emissive: 0x2a2450, emissiveIntensity: 0.4 });
    const palette = [0x58d0ff, 0x62e08a, 0xa678ff, 0xffbe3a];
    const clusters = [];
    // deck foot (north lip): narrow strip just outside the walk band
    for (let i = 0; i < 15; i += 1) {
      const x = -16.2 + i * 2.3 + (rand() - 0.5) * 0.8;
      clusters.push({ x, z: 2.84 + rand() * 0.12, y: 0.3, s: 0.8 + rand() * 0.45 });
    }
    // rail bed & north strip
    for (let i = 0; i < 14; i += 1) {
      const x = -15.4 + rand() * 32.4, z = 1.45 + rand() * 1.2;
      clusters.push({ x, z, y: groundY, s: 0.9 + rand() * 0.6 });
    }
    // south cavern floor beyond the catwalk
    for (let i = 0; i < 22; i += 1) {
      const x = -18.6 + rand() * 37.2, z = 9.75 + rand() * 2.1;
      clusters.push({ x, z, y: groundY, s: 1.0 + rand() * 0.7 });
    }
    const fg = ctx.group('Glow fungus');
    const per = 3;
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    for (const c of clusters) {
      if (!carveSafe(c.x, c.z, 0.9, 0.7, 0.1) || nearAnchor(c.x, c.z, 0.2)) continue;
      const caps = new THREE.InstancedMesh(capGeo, capMat, per);
      const stems = new THREE.InstancedMesh(stemGeo, stemMat, per);
      caps.frustumCulled = false; stems.frustumCulled = false;
      caps.castShadow = false; stems.castShadow = false;
      const hue = palette[Math.floor(rand() * palette.length)];
      for (let j = 0; j < per; j += 1) {
        const a = rand() * 6.283, r = j === 0 ? 0 : 0.16 + rand() * 0.26;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r * 0.8;
        const h = c.s * (0.16 + rand() * 0.2) * (j === 0 ? 1.3 : 0.8);
        dummy.position.set(x, c.y, z); dummy.rotation.set(0, rand() * 6, 0); dummy.scale.set(1, h, 1); dummy.updateMatrix();
        stems.setMatrixAt(j, dummy.matrix);
        const rs = c.s * (j === 0 ? 1.0 : 0.62) * (0.7 + rand() * 0.5);
        dummy.position.set(x, c.y + h + 0.02, z);
        dummy.rotation.set(rand() * 2, rand() * 6, rand() * 2);
        dummy.scale.set(rs * 1.15, rs * 0.68, rs * 1.15);
        dummy.updateMatrix();
        caps.setMatrixAt(j, dummy.matrix);
        caps.setColorAt(j, col.setHex(hue).offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.1));
      }
      caps.instanceMatrix.needsUpdate = true; stems.instanceMatrix.needsUpdate = true;
      caps.instanceColor.needsUpdate = true;
      fg.add(stems); fg.add(caps);
    }
  }

  // ---------------------------------------------------------------------
  // 4. Golden ore crystals and purple boulders outside the walk band.
  // ---------------------------------------------------------------------
  const crystalCluster = (x, z, s, y = groundY) => {
    if (!carveSafe(x, z, 1.2 * s, 1.2 * s, 0.1)) return null;
    const g = ctx.group('Ore crystals', x, y, z);
    const n = 4 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i += 1) {
      const a = rand() * 6.283, r = (i === 0 ? 0 : 0.24 + rand() * 0.42) * s;
      const h = (0.55 + rand() * 0.85) * s * (i === 0 ? 1.3 : 0.72);
      const w = (0.09 + rand() * 0.07) * s;
      ctx.cyl(w * 0.5, w, h, crystalMats[i % 3], Math.cos(a) * r, h * 0.5 - 0.05, Math.sin(a) * r, {
        parent: g, seg: 5, rot: [(rand() - 0.5) * 0.55, rand() * 3, (rand() - 0.5) * 0.55], cast: false,
      });
    }
    life.disc(x, y + 0.03, z, 0.95 * s, 0.62 * s, warmPool, { receive: false });
    return g;
  };

  const boulderCluster = (x, z, s, y = groundY, mossy = true) => {
    if (!carveSafe(x, z, 1.9 * s, 1.7 * s, 0.1)) return null;
    const g = ctx.group('Cave boulder', x, y, z);
    const n = 3 + Math.floor(rand() * 2);
    for (let i = 0; i < n; i += 1) {
      const a = rand() * 6.283, r = (i === 0 ? 0 : 0.42 + rand() * 0.6) * s;
      const rr = (i === 0 ? 0.62 : 0.34 + rand() * 0.3) * s;
      ctx.ico(rr, rockMats[(i + Math.abs(Math.floor(x))) % 3], Math.cos(a) * r, rr * 0.5, Math.sin(a) * r * 0.8, {
        parent: g, scale: [1 + rand() * 0.35, 0.72 + rand() * 0.4, 0.82 + rand() * 0.3], rot: [rand() * 0.4, rand() * 6.283, rand() * 0.3], seg: 6,
      });
    }
    if (mossy) {
      for (let i = 0; i < 2; i += 1) {
        const a = rand() * 6.283, r = rand() * 0.5 * s;
        ctx.sphere(0.3 * s, mossMat, Math.cos(a) * r, 0.5 * s + rand() * 0.2 * s, Math.sin(a) * r * 0.7, { parent: g, scale: [1.3, 0.24, 0.9], rot: [0, rand() * 3, 0], seg: 7, cast: false });
      }
    }
    return g;
  };

  // Ore crystal outcrops: north strip (in front of the rails) and south floor.
  for (const [x, z, s] of [[-15.4, 2.25, 1.05], [-6.9, 2.5, 0.85], [0.9, 2.55, 1.0], [8.6, 2.45, 0.9], [15.2, 2.3, 1.1], [-15.2, 10.1, 1.15], [-7.8, 10.5, 0.9], [4.6, 10.3, 1.05], [11.0, 10.9, 0.85], [17.2, 10.2, 1.05]]) {
    if (!free(x, z, 0.5)) continue;
    crystalCluster(x, z, s);
  }

  // Purple boulders frame the lane like the cavern walls of the plate.
  for (const [x, z, s] of [[-20.6, 5.0, 1.7], [-21.2, 7.6, 2.1], [-19.8, 9.6, 1.5], [20.6, 5.6, 1.6], [21.2, 8.2, 2.2], [19.8, 9.9, 1.5], [-19.6, 1.2, 1.4], [21.0, 2.6, 1.5], [-9.6, 11.4, 1.3], [7.2, 11.6, 1.4], [14.4, 11.8, 1.25]]) {
    if (!free(x, z, 0.5)) continue;
    boulderCluster(x, z, s, groundY, true);
  }
  // Ore veins glowing in three of the flanking boulders.
  for (const [x, z, s] of [[-20.6, 5.0, 1.7], [21.2, 8.2, 2.2], [-19.8, 9.6, 1.5]]) {
    if (!carveSafe(x, z, 1.5, 1.5, 0.1)) continue;
    ctx.tube([[x - 0.5 * s, 0.35, z + 0.62 * s], [x - 0.1 * s, 1.05 * s, z + 0.68 * s], [x + 0.35 * s, 1.5 * s, z + 0.5 * s], [x + 0.55 * s, 0.7, z + 0.72 * s]], 0.045 * s, goldA, { segments: 14, radial: 5, cast: false });
  }

  // Mid-layer: stalagmite spires and stalactites between the pipes and the
  // hill ridge, giving the dark middle distance some depth.
  for (let i = 0; i < 11; i += 1) {
    const x = -24 + i * 4.6 + (rand() - 0.5) * 1.6;
    const z = -7.2 - rand() * 2.3;
    const h = 2.4 + rand() * 3.6;
    const r = 0.9 + rand() * 1.3;
    ctx.cone(r, h, rockMats[i % 3], x, groundY + h * 0.42, z, { seg: 6, rot: [(rand() - 0.5) * 0.16, rand() * 6, (rand() - 0.5) * 0.18], cast: false });
  }
  for (let i = 0; i < 9; i += 1) {
    const x = -22 + i * 5.2 + (rand() - 0.5) * 1.8;
    const z = -7.6 - rand() * 2.0;
    const h = 2.4 + rand() * 2.8;
    ctx.cone(0.75 + rand() * 0.7, h, rockMats[(i + 1) % 3], x, 9.6 - h * 0.5, z, { seg: 6, rot: [Math.PI, rand() * 6, 0], cast: false });
  }
  // Far warm glow behind the pipes (the plate's sunlit cavern mouth): drawn
  // as small discs so the connector carve leaves them alone.
  for (const [x, y, z, rx, ry, c, em] of [[-9.5, 3.0, -9.0, 2.0, 1.8, 0xffb84a, 0xff9a30], [-5.2, 2.6, -9.3, 1.8, 1.6, 0xffc060, 0xff9a30], [4.4, 2.8, -9.2, 2.2, 1.7, 0xffb04a, 0xff8a30], [7.8, 3.4, -9.4, 1.7, 1.4, 0xd08a4a, 0xff8a30], [11.0, 2.6, -9.0, 1.6, 1.2, 0x9a6aff, 0x6a3fd0], [-12.6, 2.4, -8.8, 1.5, 1.1, 0x7a6aff, 0x4a3fd0]]) {
    ctx.circle(1, life.mat(c, { opacity: 0.2, flat: false, roughness: 1, depthWrite: false, emissive: em, emissiveIntensity: 0.7 }), x, y, z, { rot: [0, 0, 0], scale: [rx, ry, 1], cast: false, receive: false });
  }

  // ---------------------------------------------------------------------
  // 5. Ground pools, moss carpets and ginkgo litter.
  // ---------------------------------------------------------------------
  for (const [x, z, rx, rz, c, o] of [
    [-14.6, 10.6, 1.4, 0.6, 0xffb84a, 0.34], [0.6, 10.9, 1.6, 0.55, 0xffb84a, 0.3], [9.6, 11.3, 1.2, 0.45, 0x7fe6ff, 0.28], [-16.2, 1.0, 1.2, 0.5, 0x7fe6ff, 0.26], [12.8, 1.9, 1.0, 0.4, 0xffb84a, 0.3],
  ]) {
    if (nearAnchor(x, z, 0.2) || !carveSafe(x, z, rx * 2, rz * 2, 0.1)) continue;
    life.puddle(x, z, rx, rz, { y: groundY + 0.015, color: c, opacity: o });
  }
  // Luminous seeps on the lane (flat, so nothing blocks).
  for (const [x, z, rx, rz, c] of [[-13.0, 5.35, 0.5, 0.24, 0x9ad8ff], [-6.4, 4.3, 0.45, 0.22, 0xd9a6ff], [3.7, 6.2, 0.4, 0.2, 0xffd27a], [10.1, 4.25, 0.5, 0.22, 0x9ff0c0], [15.1, 5.5, 0.42, 0.2, 0x9ad8ff]]) {
    life.puddle(x, z, rx, rz, { y: laneY + 0.005, color: c, opacity: 0.5, ripples: true });
  }
  // Moss / lichen carpets on the cavern floor.
  for (const [x, z, rx, rz, c] of [[-12.4, 1.7, 2.6, 0.9, 0x2f6a5e], [-2.4, 1.5, 2.8, 0.8, 0x3a6a4e], [9.4, 1.7, 2.6, 0.9, 0x2f5e6a], [16.2, 1.4, 1.8, 0.7, 0x2f6a5e], [-13.6, 9.9, 3.2, 0.8, 0x2f6a5e], [-1.0, 10.6, 3.4, 0.8, 0x3a6a4e], [12.6, 10.3, 3.0, 0.8, 0x2f5e6a]]) {
    life.patch(x, z, rx, rz, { y: groundY + 0.012, color: c, opacity: 0.5, blobs: 3 });
  }
  // Ginkgo gold litter along the lane edges (not the middle), in carve-safe patches.
  const goldLeaf = [0xffc94a, 0xffe07a, 0xf0a830, 0xe8892a];
  for (const [x, z, r, n] of [[-12.5, 4.1, 1.6, 14], [-4.2, 6.6, 1.0, 7], [4.2, 4.1, 1.5, 12], [12.8, 6.3, 1.3, 9], [-14.6, 8.6, 1.6, 12], [8.0, 8.6, 1.8, 14], [-0.5, 8.6, 1.2, 8], [14.4, 9.0, 1.2, 7]]) {
    life.petals(x, z, r, { y: laneY + 0.008, count: n, colors: goldLeaf, size: 0.1, exclude: (px, pz) => nearAnchor(px, pz, 0.1) });
  }
  life.petals(-9.5, 1.8, 2.2, { y: groundY + 0.03, count: 14, colors: goldLeaf, size: 0.1 });
  life.petals(7.0, 2.2, 2.0, { y: groundY + 0.03, count: 12, colors: goldLeaf, size: 0.1 });

  // ---------------------------------------------------------------------
  // 6. Hanging bulb garlands on slim posts along the deck's north lip,
  //    placed where the whole strand stays clear of the pipe-walk swath.
  // ---------------------------------------------------------------------
  const postMat = life.mat(0x4a3550, { flat: false, roughness: 0.6, metalness: 0.35 });
  const garland = (x0, x1, z, y0, y1, sag, count) => {
    if (!carveSafe((x0 + x1) / 2, z, x1 - x0, 0.4, 0.1)) return null;
    const g = ctx.group('Bulb garland');
    for (const x of [x0, x1]) {
      // The slim posts stand on the cavern floor in front of the deck face
      // (groundY), not at y 0: starting them at 0 left their brown feet
      // hovering 8 cm above the floor with the deck's dark face behind them.
      // A small stone shoe now seats each one.
      const foot = groundY;
      const postH = y0 + 0.12 - foot;
      ctx.cyl(0.045, 0.06, postH, postMat, x, foot + postH / 2, z, { parent: g, seg: 6 });
      ctx.cyl(0.1, 0.14, 0.12, m.stoneDark, x, foot + 0.06, z, { parent: g, seg: 7 });
      ctx.sphere(0.06, goldB, x, y0 + 0.16, z, { parent: g, seg: 6, cast: false });
    }
    const pts = [];
    for (let i = 0; i <= 8; i += 1) {
      const k = i / 8;
      pts.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * sag, z]);
    }
    ctx.tube(pts, 0.014, m.brass, { parent: g, segments: 18, radial: 4, cast: false });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const inst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 0), bulbMat, count);
    inst.frustumCulled = false; inst.castShadow = false;
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    const warm = [0xffd27a, 0xffb84a, 0xffe9a8, 0xfff2c4];
    for (let i = 0; i < count; i += 1) {
      const k = (i + 0.5) / count;
      const y = y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * sag - 0.08;
      dummy.position.set(x0 + (x1 - x0) * k, y, z);
      const s = 0.72 + rand() * 0.55;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, col.setHex(warm[Math.floor(rand() * warm.length)]));
    }
    inst.instanceMatrix.needsUpdate = true; inst.instanceColor.needsUpdate = true;
    g.add(inst);
    life.glows((x0 + x1) / 2, z + 0.1, { count: 5, color: 0xffd27a, rx: Math.abs(x1 - x0) * 0.42, rz: 0.18, y: y0 - sag * 0.5, height: 0.5, size: 0.04, opacity: 0.6, parent: g });
    return g;
  };
  garland(-16.6, -10.2, 2.8, 3.05, 3.1, 0.5, 18);
  garland(2.6, 7.6, 2.8, 3.05, 3.05, 0.42, 14);
  garland(11.8, 13.2, 2.82, 3.0, 3.0, 0.16, 5);   // short strand at the east end of the lip

  // Two warm lantern posts on the south floor (they carry the only new lights)
  // plus one unlit twin.
  life.lantern(-15.6, 9.86, { y: groundY, color: 0xffc36a, intensity: 1.35, distance: 8, height: 2.5, emissive: 2.2 });
  life.lantern(16.0, 10.0, { y: groundY, color: 0xffc36a, intensity: 1.35, distance: 8, height: 2.5, emissive: 2.2 });
  life.lantern(0.8, 9.9, { y: groundY, color: 0xffd27a, light: false, height: 2.3, emissive: 2.0 });

  // Steam rising from warm vents in the rail bed and the south floor.
  for (const [x, y, z, c, n] of [[-14.2, 0.1, 2.4, 0xe8d8ff, 5], [11.6, 0.1, 2.35, 0xffe2b8, 5], [6.6, 0.0, 10.9, 0xe8d8ff, 4]]) {
    life.steam(x, y, z, { count: n, color: c, opacity: 0.17, height: 2.6, size: 0.34, spread: 0.55 });
  }

  // ---------------------------------------------------------------------
  // 7. Shared ground cover and moving air.
  // ---------------------------------------------------------------------
  // Clumped grass in carve-safe strips on the cavern floor (a wide single
  // instanced meadow would be swallowed by the connector carve).
  const grassColors = [0x3f6a5c, 0x527c6a, 0x3a5a6a, 0x5f8a70];
  for (const [x0, x1, z0, z1, tufts] of [[-18, -8.6, -0.2, 2.2, 12], [0.4, 8.6, 0.2, 2.3, 9], [8.8, 13.2, 0.2, 2.3, 5], [13.5, 18, 0.2, 2.3, 5], [-19, -8.6, 10.1, 11.85, 12], [9.2, 13.8, 9.6, 11.85, 6], [14.2, 19, 9.6, 11.85, 6]]) {
    if (!carveSafe((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0.1)) continue;
    life.grassField({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }, { y: groundY, tufts, perTuft: 6, height: 0.3, colors: grassColors, tuftRadius: 0.4, exclude: (x, z) => nearAnchor(x, z, 0.2), phase: rand() * 6 });
  }
  // Golden ginkgo leaves drifting through the lane, in carve-safe pockets.
  for (const [bx0, bx1, bz0, bz1, n] of [[-19, -8.6, 0.5, 11.4, 10], [0.5, 8.8, 0.5, 11.4, 8], [9.3, 13.6, 9.3, 11.6, 3], [13.9, 19, 9.3, 11.6, 3]]) {
    if (!carveSafe((bx0 + bx1) / 2, (bz0 + bz1) / 2, bx1 - bx0, bz1 - bz0, 0.1)) continue;
    life.drifters({ box: { minX: bx0, maxX: bx1, minZ: bz0, maxZ: bz1 }, count: n, colors: [0xffc94a, 0xffe07a, 0xf0a830], y: laneY + 0.3, h: 3.6, size: 0.09, speed: 0.45, fall: 0.2, wind: 1.1 });
  }

  // ---------------------------------------------------------------------
  // 8. Fourth-pass lungworks dressing: great breathing bellows, cage lantern,
  //    hazard boards, hanging boughs, a lantern grotto, gold nuggets, steam
  //    plumes, an ore tub on the rails and a survey tripod. All groups are
  //    visual only (noBlocker); solids sit off the walk band or carve-safe.
  // ---------------------------------------------------------------------
  // 8a. The great breathing bellows behind the deck: ribbed lungs banded in brass.
  {
    const lungs = ctx.group('Great breathing bellows');
    lungs.userData.noBlocker = true;
    const lungMat = life.mat(0x6a4ea8, { flat: false, roughness: 0.72, emissive: 0x2a1a55, emissiveIntensity: 0.4 });
    const lungMat2 = life.mat(0x8262c0, { flat: false, roughness: 0.7, emissive: 0x33206a, emissiveIntensity: 0.42 });
    const ribMat = life.mat(0x3a2a66, { flat: false, roughness: 0.66, emissive: 0x1a1038, emissiveIntensity: 0.4 });
    const lungsList = [];
    const bellows = (x, y, z, len, r, rotY, phase) => {
      if (!carveSafe(x, z, len, r * 2.4, 0.1)) return;
      const g = ctx.group('Bellows lung', x, y, z, lungs);
      g.rotation.y = rotY;
      const body = ctx.group('Lung body', 0, 0, 0, g);
      ctx.cyl(r * 0.86, r * 0.86, len, lungMat, 0, 0, 0, { parent: body, rot: [0, 0, Math.PI / 2], seg: 16 });
      const ribs = 7;
      for (let i = 0; i < ribs; i += 1) {
        const k = i / (ribs - 1);
        const rr = r * (0.9 + 0.16 * Math.sin(k * Math.PI));
        ctx.torus(rr, 0.085 + r * 0.03, i % 2 ? ribMat : lungMat2, -len / 2 + 0.5 + k * (len - 1.0), 0, 0, { parent: body, rot: [0, Math.PI / 2, 0], seg: 18 });
      }
      for (const sgn of [-1, 1]) {
        ctx.cyl(r * 0.99, r * 0.99, 0.26, m.brass, sgn * (len / 2 - 0.02), 0, 0, { parent: body, rot: [0, 0, Math.PI / 2], seg: 16 });
        ctx.cyl(r * 0.7, r * 0.82, 0.5, m.copper, sgn * (len / 2 + 0.24), 0, 0, { parent: body, rot: [0, 0, Math.PI / 2], seg: 14 });
      }
      // A brass valve wheel on the camera-facing flank.
      ctx.torus(r * 0.34, 0.06, m.brass, 0, 0, r * 0.88, { parent: body, seg: 14 });
      for (let i = 0; i < 4; i += 1) {
        const a = i * Math.PI / 4;
        ctx.beam([-Math.cos(a) * r * 0.3, -Math.sin(a) * r * 0.3, r * 0.9], [Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, r * 0.9], 0.03, 0.03, m.brass, { parent: body, seg: 5 });
      }
      // Top intake neck linking the lung to the manifold above.
      ctx.cyl(r * 0.22, r * 0.28, 1.7, m.copper, 0.12 * len, r + 0.75, 0, { parent: body, seg: 9 });
      ctx.torus(r * 0.3, 0.06, m.brass, 0.12 * len, r + 1.55, 0, { parent: body, rot: [Math.PI / 2, 0, 0], seg: 10 });
      lungsList.push({ g, body, ph: phase });
    };
    bellows(-19.8, 3.2, -6.5, 6.0, 1.45, 0.10, 0.0);
    bellows(2.8, 3.2, -6.7, 5.6, 1.70, -0.06, 1.3);
    bellows(8.6, 3.7, -5.9, 5.6, 1.85, 0.09, 2.4);
    bellows(14.2, 3.1, -6.9, 5.4, 1.55, -0.12, 3.3);
    bellows(21.4, 3.4, -6.3, 5.2, 1.40, 0.14, 4.1);
    life.animate((t) => {
      for (const b of lungsList) {
        const br = 1 + Math.sin(t * 0.46 + b.ph) * 0.045;
        b.body.scale.set(1, br, br);
      }
    });
  }

  // 8b. A wrought cage lantern swinging over the mine mouth on a chain.
  {
    const cage = ctx.group('Mine cage lantern', -6.7, 6.05, -3.3);
    cage.userData.noBlocker = true;
    ctx.tube([[0, 0.86, 0], [0.08, 1.0, -0.1], [0.2, 1.05, -0.2]], 0.022, m.iron, { parent: cage, segments: 10, radial: 4, cast: false });
    ctx.torus(0.33, 0.035, m.brass, 0, 0, 0, { parent: cage, rot: [Math.PI / 2, 0, 0], seg: 16 });
    ctx.torus(0.36, 0.035, m.brass, 0, -0.78, 0, { parent: cage, rot: [Math.PI / 2, 0, 0], seg: 16 });
    ctx.cyl(0.3, 0.14, 0.25, m.brass, 0, 0.16, 0, { parent: cage, seg: 10 });
    ctx.sphere(0.12, m.brass, 0, 0.36, 0, { parent: cage, seg: 8 });
    for (let i = 0; i < 8; i += 1) {
      const a = i * TAU / 8;
      ctx.cyl(0.018, 0.018, 0.82, m.iron, Math.cos(a) * 0.35, -0.39, Math.sin(a) * 0.35, { parent: cage, seg: 5, cast: false });
    }
    ctx.sphere(0.17, life.mat(0xffd27a, { flat: false, roughness: 0.4, emissive: 0xffb040, emissiveIntensity: 1.6 }), 0, -0.4, 0, { parent: cage, seg: 10, cast: false });
    ctx.addAnimated(cage, (t) => { cage.rotation.z = Math.sin(t * 0.42) * 0.055; cage.rotation.x = Math.cos(t * 0.31) * 0.03; });
    life.halo(-6.7, 5.65, -3.22, 0.95, { color: 0xffc060, opacity: 0.22, emissive: 0xff9a30 });
    life.glows(-6.7, -3.2, { count: 5, color: 0xffd27a, rx: 0.7, rz: 0.4, y: 5.4, height: 0.8, size: 0.035, opacity: 0.7 });
  }

  // 8c. Yellow chevron hazard boards on slim posts along the deck lips.
  {
    const hazard = ctx.group('Hazard markers');
    hazard.userData.noBlocker = true;
    const stripe = life.mat(0xffc83a, { flat: false, roughness: 0.6, emissive: 0x8a5a10, emissiveIntensity: 0.26 });
    const spots = [[-15.6, 3.5, 0.2], [-7.4, 3.45, -0.15], [4.4, 3.45, 0.1], [7.9, 3.45, -0.2], [13.4, 3.45, 0.15], [17.0, 3.65, -0.1], [-14.2, 7.15, 0.25], [-0.4, 7.05, -0.1], [16.9, 7.3, 0.2]];
    for (const [x, z, ry] of spots) {
      if (nearAnchor(x, z, 0.8)) continue;
      ctx.cyl(0.045, 0.06, 0.95, m.iron, x, 0.36 + 0.46, z, { parent: hazard, seg: 6, rot: [0.03, 0, (rand() - 0.5) * 0.08] });
      const board = ctx.group('Hazard board', x, 0.36 + 1.0, z, hazard);
      board.rotation.y = ry;
      ctx.box(0.66, 0.28, 0.045, m.iron, 0, 0, 0, { parent: board });
      for (let i = 0; i < 3; i += 1) ctx.box(0.12, 0.2, 0.05, stripe, -0.2 + i * 0.2, 0, 0.008, { parent: board, rot: [0, 0, -0.6], cast: false });
      ctx.sphere(0.05, m.brass, 0, 0.2, 0, { parent: board, seg: 6, cast: false });
    }
  }

  // 8d. Wisteria strands and ginkgo boughs drooping from the cavern roof.
  {
    const boughs = ctx.group('Hanging boughs');
    boughs.userData.noBlocker = true;
    const wisMat = life.mat(0x9a7ae0, { flat: false, roughness: 0.6, emissive: 0x3a2a80, emissiveIntensity: 0.3 });
    const wisMat2 = life.mat(0xc0a0ff, { flat: false, roughness: 0.58, emissive: 0x4a36a0, emissiveIntensity: 0.32 });
    const ginkgoMat = life.mat(0xffd260, { flat: false, roughness: 0.66, emissive: 0x8a5a10, emissiveIntensity: 0.3 });
    // Wisteria: eight strands, each with a cascade of little blossoms.
    const blossomGeo = new THREE.IcosahedronGeometry(0.085, 0);
    const blossomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, emissive: 0x4a36a0, emissiveIntensity: 0.32 });
    const blossomSpots = [];
    const strands = [[-19.2, -0.8, 2.8], [-17.4, 0.4, 2.3], [-15.6, -0.6, 2.6], [-13.4, 0.6, 2.1], [-11.8, -0.4, 2.4], [11.6, -0.6, 2.2], [13.8, 0.5, 2.6], [16.2, -0.4, 2.0], [18.8, 0.6, 2.4], [20.4, -0.6, 2.1]];
    for (const [x, z, len] of strands) {
      const top = 8.7;
      const sway = (rand() - 0.5) * 0.4;
      ctx.tube([[x, top, z], [x + sway * 0.4, top - len * 0.5, z + 0.05], [x + sway, top - len, z]], 0.03, m.woodDark, { parent: boughs, segments: 10, radial: 4, cast: false });
      const n = 9;
      for (let j = 0; j < n; j += 1) {
        const k = 0.2 + (j / (n - 1)) * 0.8;
        blossomSpots.push([x + sway * k + (rand() - 0.5) * 0.16, top - len * k, z + (rand() - 0.5) * 0.16, 0.7 + rand() * 0.6]);
      }
    }
    const blos = new THREE.InstancedMesh(blossomGeo, blossomMat, blossomSpots.length);
    blos.name = 'Wisteria blossoms';
    blos.castShadow = false;
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    blossomSpots.forEach(([x, y, z, s2], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(rand() * 2, rand() * TAU, rand() * 2);
      dummy.scale.set(s2, s2 * 1.25, s2);
      dummy.updateMatrix();
      blos.setMatrixAt(i, dummy.matrix);
      blos.setColorAt(i, col.setHex(i % 2 ? 0x9a7ae0 : 0xc0a0ff).offsetHSL(0, 0, (rand() - 0.5) * 0.08));
    });
    blos.instanceMatrix.needsUpdate = true; if (blos.instanceColor) blos.instanceColor.needsUpdate = true;
    boughs.add(blos);
    // Ginkgo boughs with golden fan leaves.
    for (const [x, z, ry] of [[-19.6, 0.6, 0.2], [-11.4, 1.0, -0.15], [12.4, 0.8, 0.25], [19.8, -0.4, -0.2]]) {
      const top = 8.2;
      const bx = x + Math.cos(ry) * 2.6, bz = z + Math.sin(ry) * 1.2;
      ctx.tube([[x, top, z], [x + (bx - x) * 0.5, top - 0.5, z + (bz - z) * 0.5], [bx, top - 1.1, bz]], 0.085, m.woodDark, { parent: boughs, segments: 12, radial: 6, cast: false });
      for (let j = 0; j < 9; j += 1) {
        const k = 0.2 + rand() * 0.8;
        const lx = x + (bx - x) * k + (rand() - 0.5) * 0.7, ly = top - 0.1 - k * 1.1 - rand() * 0.3, lz = z + (bz - z) * k + (rand() - 0.5) * 0.7;
        const lf = ctx.leaf(lx, ly, lz, j % 3 === 0 ? m.leafGold ?? ginkgoMat : ginkgoMat, 0.62 + rand() * 0.32, [0, 0, 0], boughs);
        lf.rotation.set(Math.PI * 0.5 + (rand() - 0.5) * 0.8, rand() * TAU, (rand() - 0.5) * 0.8);
      }
    }
  }

  // 8e. A lantern grotto tucked behind the west end of the deck.
  {
    const grotto = ctx.group('Lantern grotto', -18.8, groundY, -2.2);
    grotto.userData.noBlocker = true;
    ctx.ico(1.5, rockMats[0], -1.25, 1.15, 0, { parent: grotto, scale: [1.0, 1.55, 0.95], rot: [0.2, 0.4, 0.1], seg: 7 });
    ctx.ico(1.5, rockMats[1], 1.25, 1.15, 0, { parent: grotto, scale: [1.0, 1.55, 0.95], rot: [0.1, 1.1, 0.2], seg: 7 });
    ctx.ico(1.7, rockMats[2], 0, 2.95, -0.25, { parent: grotto, scale: [1.55, 0.7, 0.95], rot: [0, 0.3, 0], seg: 7 });
    ctx.torus(1.28, 0.22, m.stoneDark, 0, 1.95, 0.2, { parent: grotto, arc: Math.PI, seg: 16 });
    ctx.box(1.6, 0.14, 0.56, surf.timber ?? m.wood, 0.05, 0.62, 0.28, { parent: grotto });
    for (const sx of [-0.62, 0.72]) ctx.box(0.12, 0.56, 0.5, surf.timber ?? m.woodDark, sx, 0.3, 0.28, { parent: grotto });
    ctx.cyl(0.2, 0.24, 0.26, m.copper, -0.78, 0.16, 0.62, { parent: grotto, seg: 9 });
    ctx.torus(0.2, 0.03, m.brass, -0.78, 0.3, 0.62, { parent: grotto, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
    ctx.sphere(0.14, m.lampCool, 0.54, 0.78, 0.36, { parent: grotto, seg: 8, cast: false });
    life.lantern(-18.75, -2.92, { y: 0.42, color: 0xffc36a, intensity: 1.3, distance: 7.5, height: 2.35, emissive: 2.2 });
    life.halo(-18.75, 2.52, -2.8, 0.7, { color: 0xffc870, opacity: 0.26, emissive: 0xffa040 });
  }

  // 8f. Corner geodes and gold nuggets along the deck edge.
  for (const [x, z, s2] of [[-20.8, 0.4, 1.35], [20.8, 0.6, 1.3], [-18.6, 10.9, 1.25], [18.4, 10.8, 1.2]]) {
    crystalCluster(x, z, s2);
  }
  {
    const nuggets = ctx.group('Lungworks gold nuggets');
    nuggets.userData.noBlocker = true;
    const nuggetGeo = new THREE.IcosahedronGeometry(0.075, 0);
    const nuggetMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.15, emissive: 0x8a5a10, emissiveIntensity: 0.55 });
    const spots = [];
    for (let i = 0; i < 54; i += 1) {
      const north = i % 2 === 0;
      const x = -17 + rand() * 34;
      const z = north ? 3.3 + rand() * 0.42 : 6.92 + rand() * 0.38;
      if (nearAnchor(x, z, 0.5)) continue;
      spots.push([x, z, 0.65 + rand() * 0.8]);
    }
    const nug = new THREE.InstancedMesh(nuggetGeo, nuggetMat, spots.length);
    nug.name = 'Gold nuggets';
    nug.castShadow = false;
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    const tones = [0xffc83a, 0xffe07a, 0xf0a830];
    spots.forEach(([x, z, s2], i) => {
      dummy.position.set(x, 0.37 + 0.035, z);
      dummy.rotation.set(rand() * 0.6, rand() * TAU, rand() * 0.6);
      dummy.scale.set(s2 * 1.1, s2 * 0.62, s2 * 0.9);
      dummy.updateMatrix();
      nug.setMatrixAt(i, dummy.matrix);
      nug.setColorAt(i, col.setHex(tones[i % 3]));
    });
    nug.instanceMatrix.needsUpdate = true; if (nug.instanceColor) nug.instanceColor.needsUpdate = true;
    nuggets.add(nug);
  }

  // 8g. Steam plumes rising from the pipe elbows and vents.
  for (const [x, y, z, c, n, h, sz, sp] of [[20.2, 7.6, -8.4, 0xfff0d4, 6, 3.2, 0.6, 0.9], [1.4, 7.2, -9.6, 0xffe2b8, 5, 3.0, 0.5, 0.7], [-20.2, 6.8, -7.6, 0xe8d8ff, 4, 2.8, 0.5, 0.6], [14.2, 5.6, -6.8, 0xffe2b8, 3, 1.8, 0.35, 0.4]]) {
    if (carveSafe(x, z, 1.2, 1.2, 0.1)) life.steam(x, y, z, { count: n, color: c, opacity: 0.2, height: h, size: sz, spread: sp, life: 4.2 });
  }

  // 8h. A rail buffer stop with a tool crate at the east end of the mine
  //     rails (the ore cart itself lives in detail/districts.js), and a
  //     survey tripod on the east rim.
  {
    const buffer = ctx.group('Rail buffer and tool crate', 5.5, 0.42, -4.3);
    buffer.userData.noBlocker = true;
    for (const sz of [-0.36, 0.36]) {
      ctx.beam([0, 0.02, sz], [-0.46, 0.78, sz], 0.07, 0.06, m.woodDark, { parent: buffer, seg: 6 });
      ctx.beam([-0.62, 0.06, sz], [0.36, 0.06, sz], 0.055, 0.055, m.iron, { parent: buffer, seg: 6 });
    }
    ctx.box(0.26, 0.3, 1.05, m.brass, -0.46, 0.84, 0, { parent: buffer });
    for (const sy of [0.72, 0.96]) ctx.box(0.3, 0.06, 1.12, m.iron, -0.46, sy, 0, { parent: buffer, cast: false });
    ctx.sphere(0.09, goldB, -0.46, 1.08, 0, { parent: buffer, seg: 7, cast: false });
    ctx.box(0.72, 0.5, 0.56, surf.timber ?? m.woodDark, -1.25, 0.25, 0.72, { parent: buffer, rot: [0, 0.25, 0] });
    ctx.box(0.78, 0.08, 0.60, surf.timber ?? m.wood, -1.25, 0.54, 0.72, { parent: buffer, rot: [0, 0.25, 0] });
    ctx.tube([[-1.4, 0.5, 0.5], [-1.25, 0.66, 0.56], [-1.1, 0.5, 0.62]], 0.028, m.brass, { parent: buffer, segments: 10, cast: false });
    ctx.cyl(0.05, 0.07, 0.46, m.wood, -1.28, 0.7, 0.95, { parent: buffer, rot: [0.3, 0, 0.5], seg: 6 });
    ctx.cyl(0.03, 0.03, 0.34, m.iron, -1.47, 0.84, 1.04, { parent: buffer, rot: [0.3, 0, Math.PI / 2 + 0.5], seg: 6 });
    life.disc(4.6, 0.3, -4.3, 1.4, 0.8, warmPool, { receive: false });

    const trip = ctx.group('Survey tripod', 18.1, 0.36, 3.3);
    trip.userData.noBlocker = true;
    for (let i = 0; i < 3; i += 1) {
      const a = i * TAU / 3 + 0.4;
      ctx.beam([Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62], [0, 1.36, 0], 0.045, 0.03, surf.timber ?? m.woodDark, { parent: trip, seg: 6 });
    }
    ctx.cyl(0.12, 0.16, 0.18, m.brass, 0, 1.42, 0, { parent: trip, seg: 10 });
    ctx.box(0.62, 0.12, 0.14, m.brass, 0.1, 1.62, 0, { parent: trip, rot: [0, 0, 0.12] });
    ctx.cyl(0.05, 0.07, 0.5, m.copper, 0.3, 1.66, 0, { parent: trip, rot: [0, 0, Math.PI / 2 - 0.12], seg: 8 });
    ctx.sphere(0.06, m.lampCool, 0.56, 1.7, 0, { parent: trip, seg: 7, cast: false });
    ctx.tube([[0, 1.36, 0], [0.05, 0.9, 0.02], [0, 0.42, 0.06]], 0.012, m.clothCream, { parent: trip, segments: 8, radial: 4, cast: false });
    ctx.sphere(0.07, m.brass, 0, 0.38, 0.06, { parent: trip, seg: 7, cast: false });
  }

  // 8i. More small residents: a beetle pair, a moth pair and a floor limpet.
  for (const [x, z, id] of [[-15.9, 6.1, 'beetleA'], [11.8, 4.4, 'beetleB']]) {
    const c = createCreature('beetle', { materials: m });
    c.position.set(x, 0.45, z);
    c.scale.setScalar(0.6);
    c.userData.noBlocker = true;
    ctx.addActor(id, c);
  }
  for (const [x, y, z, id] of [[-9.4, 2.6, 2.2, 'mothA'], [6.6, 2.4, 2.6, 'mothB']]) {
    const c = createCreature('moth', { materials: m });
    c.position.set(x, y, z);
    c.userData.noBlocker = true;
    ctx.addActor(id, c);
  }
  {
    const c = createCreature('limpet', { materials: m });
    c.position.set(-15.4, 0.42, 9.0);
    c.scale.setScalar(0.66);
    c.userData.noBlocker = true;
    ctx.addActor('limpetB', c);
  }
  life.glows(-17.4, -1.8, { count: 8, color: 0xffd27a, rx: 1.6, rz: 1.2, y: 1.6, height: 1.4, size: 0.04, opacity: 0.7 });
  life.glows(17.8, 3.4, { count: 8, color: 0xffe08a, rx: 1.4, rz: 1.2, y: 1.4, height: 1.6, size: 0.04, opacity: 0.65 });

  commonLife(life, {
    walkY: laneY, groundY,
    grass: [0x3f6a5c, 0x527c6a, 0x3a5a6a, 0x5f8a70],
    flowerColors: [0x8fe6ff, 0xb6f5a0, 0xd9a6ff, 0xffe08a],
    petalColors: [0xffc94a, 0xffe07a, 0xf0a830],
    flowers: [
      { x: -10.4, z: 10.4, r: 0.9, n: 6, y: groundY, height: 0.2, palette: [0x8fe6ff, 0xb6f5a0] },
      { x: 13.4, z: 1.6, r: 0.9, n: 6, y: groundY, height: 0.18, palette: [0x8fe6ff, 0xb6f5a0] },
      { x: 9.0, z: 10.2, r: 0.8, n: 5, y: groundY, height: 0.2, palette: [0xd9a6ff, 0xffe08a] },
    ],
    pebbles: [
      { x: -5.0, z: 10.6, r: 1.2, n: 6, y: groundY, color: 0x4c3a78 }, { x: 2.2, z: 1.4, r: 1.0, n: 5, y: groundY, color: 0x4c3a78 }, { x: 12.4, z: 10.9, r: 1.0, n: 5, y: groundY, color: 0x4c3a78 },
    ],
    air: {
      clouds: { n: 2, opacity: 0.1, size: 7, speed: 0.22, color: 0x0c0a20, area: { minX: -24, maxX: 24, minZ: -6, maxZ: 12 }, y: laneY + 0.06 },
      butterflies: { box: { minX: -14, maxX: 14, minZ: 3.6, maxZ: 8.9 }, n: 6, colors: [0x8fe6ff, 0xb6f5a0, 0xd9a6ff, 0xffe08a], y: laneY + 0.8, scale: 0.9 },
      birds: { n: 2, z: -12.5, y: 8.2, color: 0x14122a, speed: 0.85, scale: 1.1 },
      glows: [
        { x: -11, z: 1.4, n: 14, color: 0x8fe6ff, rx: 5, rz: 0.8, y: 0.5, h: 1.6, size: 0.05 },
        { x: 10.5, z: 0.4, n: 12, color: 0xb6f5a0, rx: 5, rz: 0.8, y: 0.5, h: 1.6, size: 0.05 },
        { x: 0, z: 6.0, n: 8, color: 0xd9a6ff, rx: 7, rz: 2.4, y: laneY + 0.5, h: 1.2, size: 0.04, opacity: 0.6 },
      ],
    },
  });
}
