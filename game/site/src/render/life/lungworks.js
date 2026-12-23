// The Lungworks: a glowing cavern grove around the pressure mine.
// Layered depth (flanking purple boulders, stalagmites, hanging stalactites,
// a far warm glow), golden ore crystals and fungus shelves rooting the deck
// edges, a slatted iron catwalk over the south grate strip with light pooling
// underneath, hanging bulb garlands, ginkgo litter and drifting spores.
import { commonLife } from './common.js';

export default function dress(life) {
  const { m, rand, THREE } = life;
  const ctx = life.ctx;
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
  const goldA = life.mat(0xffc94a, { roughness: 0.22, metalness: 0.05, emissive: 0xff9a1a, emissiveIntensity: 0.75, opacity: 0.94 });
  const goldB = life.mat(0xffe07a, { roughness: 0.22, metalness: 0.05, emissive: 0xffb030, emissiveIntensity: 0.6, opacity: 0.92 });
  const lilac = life.mat(0xc89aff, { roughness: 0.25, metalness: 0.05, emissive: 0x7a3fd0, emissiveIntensity: 0.55, opacity: 0.92 });
  const crystalMats = [goldA, goldB, lilac];
  const rockMats = [
    life.mat(0x4b3588, { roughness: 0.95, emissive: 0x1c1038, emissiveIntensity: 0.35 }),
    life.mat(0x5e44a0, { roughness: 0.95, emissive: 0x221446, emissiveIntensity: 0.32 }),
    life.mat(0x3c2c70, { roughness: 0.95, emissive: 0x150c2c, emissiveIntensity: 0.35 }),
  ];
  const mossMat = life.mat(0x3f7a6a, { roughness: 0.95, emissive: 0x103028, emissiveIntensity: 0.3 });
  const warmPool = life.mat(0xffb84a, { opacity: 0.32, flat: false, roughness: 1, polygonOffset: true, depthWrite: false, emissive: 0xff9a30, emissiveIntensity: 0.5 });
  const coolPool = life.mat(0x7fe6ff, { opacity: 0.26, flat: false, roughness: 1, polygonOffset: true, depthWrite: false, emissive: 0x3fb6d8, emissiveIntensity: 0.45 });

  // ---------------------------------------------------------------------
  // 1. South catwalk: thin iron slats at the player's 0.44 footing, with
  //    glow-caps peeking through the seams. Low meshes only (no blockers).
  // ---------------------------------------------------------------------
  const catwalk = ctx.group('South catwalk');
  {
    const cols = [-16.6, -13.8, -11.0, -8.2, -5.4, -2.6, 0.2, 3.0, 5.8, 8.6, 11.4, 14.2, 17.0];
    const rows = [7.42, 7.68, 7.94, 8.20, 8.46, 8.72, 8.98, 9.22];
    const slatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.15, flatShading: true });
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.52, 0.055, 0.2), slatMat, cols.length * rows.length);
    inst.name = 'Catwalk slats';
    inst.castShadow = false; inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const tones = [0x3d3858, 0x474066, 0x34304c, 0x5a4a3a];
    let n = 0;
    for (const x of cols) {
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
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
    inst.position.set(0, 0, 0);
    catwalk.add(inst);

    // Thin side rail posts along the catwalk's south lip (outside the band).
    const postMat = life.mat(0x4a3f5e, { roughness: 0.7, metalness: 0.2 });
    for (let x = -16.6; x <= 17.0; x += 2.8) {
      ctx.cyl(0.05, 0.06, 0.62, postMat, x, 0.72, 9.64, { seg: 6 });
      ctx.sphere(0.07, goldB, x, 1.06, 9.64, { seg: 6, cast: false });
    }
    ctx.beam([-17.0, 0.96, 9.64], [17.4, 0.96, 9.64], 0.03, 0.03, postMat, { seg: 5 });
    // Soft bulb glows strung under the rail.
    life.glows(0, 9.3, { count: 9, color: 0xffd27a, rx: 15, rz: 0.06, y: 0.86, height: 0.06, size: 0.055, opacity: 0.75 });
  }

  // Glow-caps under the slats, visible through the seams.
  {
    const capGeo = new THREE.IcosahedronGeometry(0.09, 0);
    const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const inst = new THREE.InstancedMesh(capGeo, capMat, 34);
    inst.frustumCulled = false; inst.castShadow = false; inst.receiveShadow = false;
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    const palette = [0x8fe6ff, 0x9ff0c0, 0xd9a6ff, 0xffe08a];
    for (let i = 0; i < 34; i += 1) {
      const x = -17.2 + rand() * 34.4, z = 7.48 + rand() * 1.84;
      dummy.position.set(x, 0.24 + rand() * 0.06, z);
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

  // ---------------------------------------------------------------------
  // 2. Glow-fungus shelves (instanced): clustered along the deck's north
  //    foot, the rail bed, and the south cavern floor.
  // ---------------------------------------------------------------------
  {
    const capGeo = new THREE.IcosahedronGeometry(0.12, 0);
    const stemGeo = new THREE.CylinderGeometry(0.022, 0.03, 1, 5).translate(0, 0.5, 0);
    const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x8a80b4, roughness: 0.85, emissive: 0x2a2450, emissiveIntensity: 0.4 });
    const palette = [0x8fe6ff, 0x9ff0c0, 0xd9a6ff, 0xffe08a];
    const clusters = [];
    // deck foot (north lip) — narrow strip just outside the walk band
    for (let i = 0; i < 15; i += 1) {
      const x = -16.4 + i * 2.3 + (rand() - 0.5) * 0.8;
      clusters.push({ x, z: 2.84 + rand() * 0.12, y: 0.3, s: 0.8 + rand() * 0.45 });
    }
    // rail bed & north strip
    for (let i = 0; i < 10; i += 1) {
      const x = -15 + rand() * 31, z = 1.5 + rand() * 1.15;
      if (nearAnchor(x, z, 0.6)) continue;
      clusters.push({ x, z, y: groundY, s: 0.9 + rand() * 0.6 });
    }
    // south cavern floor beyond the catwalk
    for (let i = 0; i < 16; i += 1) {
      const x = -18.6 + rand() * 37.2, z = 9.75 + rand() * 2.3;
      clusters.push({ x, z, y: groundY, s: 1.0 + rand() * 0.7 });
    }
    const per = 3;
    const total = clusters.length * per;
    const caps = new THREE.InstancedMesh(capGeo, capMat, total);
    const stems = new THREE.InstancedMesh(stemGeo, stemMat, total);
    caps.frustumCulled = false; stems.frustumCulled = false;
    caps.castShadow = false; stems.castShadow = false;
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    let n = 0;
    for (const c of clusters) {
      const hue = palette[Math.floor(rand() * palette.length)];
      for (let j = 0; j < per; j += 1) {
        const a = rand() * 6.283, r = j === 0 ? 0 : 0.16 + rand() * 0.26;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r * 0.8;
        const h = c.s * (0.16 + rand() * 0.2) * (j === 0 ? 1.3 : 0.8);
        dummy.position.set(x, c.y, z); dummy.rotation.set(0, rand() * 6, 0); dummy.scale.set(1, h, 1); dummy.updateMatrix();
        stems.setMatrixAt(n, dummy.matrix);
        const rs = c.s * (j === 0 ? 1.0 : 0.62) * (0.7 + rand() * 0.5);
        dummy.position.set(x, c.y + h + 0.02, z);
        dummy.rotation.set(rand() * 2, rand() * 6, rand() * 2);
        dummy.scale.set(rs * 1.15, rs * 0.68, rs * 1.15);
        dummy.updateMatrix();
        caps.setMatrixAt(n, dummy.matrix);
        caps.setColorAt(n, col.setHex(hue).offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.1));
        n += 1;
      }
    }
    caps.count = n; stems.count = n;
    caps.instanceMatrix.needsUpdate = true; stems.instanceMatrix.needsUpdate = true;
    caps.instanceColor.needsUpdate = true;
    const fg = ctx.group('Glow fungus');
    fg.add(stems); fg.add(caps);
  }

  // ---------------------------------------------------------------------
  // 3. Golden ore crystals and purple boulders outside the walk band.
  // ---------------------------------------------------------------------
  const crystalCluster = (x, z, s, y = groundY) => {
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
    // warm pool of ore light on the cave floor
    life.disc(x, y + 0.03, z, 0.95 * s, 0.62 * s, warmPool, { receive: false });
    return g;
  };

  const boulderCluster = (x, z, s, y = groundY, mossy = true) => {
    const g = ctx.group('Cave boulder', x, y, z);
    const n = 3 + Math.floor(rand() * 2);
    for (let i = 0; i < n; i += 1) {
      const a = rand() * 6.283, r = (i === 0 ? 0 : 0.42 + rand() * 0.6) * s;
      const rr = (i === 0 ? 0.62 : 0.34 + rand() * 0.3) * s;
      ctx.ico(rr, rockMats[(i + Math.floor(x)) % 3 < 0 ? 0 : (i + Math.abs(Math.floor(x))) % 3], x + Math.cos(a) * r, y + rr * 0.5, z + Math.sin(a) * r * 0.8, {
        parent: g, scale: [1 + rand() * 0.35, 0.72 + rand() * 0.4, 0.82 + rand() * 0.3], rot: [rand() * 0.4, rand() * 6.283, rand() * 0.3], seg: 6,
      });
    }
    if (mossy) {
      for (let i = 0; i < 2; i += 1) {
        const a = rand() * 6.283, r = rand() * 0.5 * s;
        ctx.sphere(0.3 * s, mossMat, x + Math.cos(a) * r, y + 0.5 * s + rand() * 0.2 * s, z + Math.sin(a) * r * 0.7, { parent: g, scale: [1.3, 0.24, 0.9], rot: [0, rand() * 3, 0], seg: 7, cast: false });
      }
    }
    return g;
  };

  // Ore crystal outcrops: north strip (in front of the rails), south floor,
  // and the far corners.
  for (const [x, z, s] of [[-15.4, 2.25, 1.05], [-6.6, 2.5, 0.85], [0.9, 2.55, 1.0], [8.6, 2.45, 0.9], [15.2, 2.3, 1.1], [-15.2, 10.1, 1.15], [-7.8, 10.5, 0.9], [4.6, 10.3, 1.05], [11.0, 10.9, 0.85], [17.2, 10.2, 1.05]]) {
    if (!free(x, z, 0.5)) continue;
    crystalCluster(x, z, s);
  }

  // Purple boulders frame the lane like the cavern walls of the plate.
  for (const [x, z, s, y] of [[-20.6, 5.0, 1.7, groundY], [-21.2, 7.6, 2.1, groundY], [-19.8, 9.6, 1.5, groundY], [20.6, 5.6, 1.6, groundY], [21.2, 8.2, 2.2, groundY], [19.8, 9.9, 1.5, groundY], [-19.6, 1.2, 1.4, groundY], [21.0, 2.6, 1.5, groundY], [-9.6, 11.4, 1.3, groundY], [7.2, 11.6, 1.4, groundY], [14.4, 11.8, 1.25, groundY]]) {
    if (!free(x, z, 0.5)) continue;
    boulderCluster(x, z, s, y, true);
  }
  // Ore veins glowing in two of the big flanking boulders.
  for (const [x, z, s] of [[-20.6, 5.0, 1.7], [21.2, 8.2, 2.2], [-19.8, 9.6, 1.5]]) {
    ctx.tube([[x - 0.5 * s, 0.35, z + 0.62 * s], [x - 0.1 * s, 1.05 * s, z + 0.68 * s], [x + 0.35 * s, 1.5 * s, z + 0.5 * s], [x + 0.55 * s, 0.7, z + 0.72 * s]], 0.045 * s, goldA, { segments: 14, radial: 5, cast: false });
  }

  // Mid-layer: stalagmite spires and stalactites between the pipes and the
  // hill ridge, giving the dark middle distance some depth.
  for (let i = 0; i < 11; i += 1) {
    const x = -24 + i * 4.6 + (rand() - 0.5) * 1.6;
    const z = -12.6 - rand() * 2.4;
    const h = 3.0 + rand() * 4.2;
    const r = 0.9 + rand() * 1.3;
    ctx.cone(r, h, rockMats[i % 3], x, groundY + h * 0.42, z, { seg: 6, rot: [(rand() - 0.5) * 0.16, rand() * 6, (rand() - 0.5) * 0.18], cast: false });
    if (i % 3 === 0) life.disc(x, 0.06, z + r * 0.7, 1.5, 0.5, warmPool, { receive: false });
  }
  // Stalactites hanging from the dark ceiling.
  for (let i = 0; i < 9; i += 1) {
    const x = -22 + i * 5.2 + (rand() - 0.5) * 1.8;
    const z = -13.2 - rand() * 2.2;
    const h = 2.6 + rand() * 3.2;
    ctx.cone(0.75 + rand() * 0.7, h, rockMats[(i + 1) % 3], x, 10.2 - h * 0.5, z, { seg: 6, rot: [Math.PI, rand() * 6, 0], cast: false });
  }
  // Far warm glow behind the pipes (the plate's sunlit cavern mouth).
  life.disc(-2.0, 4.2, -15.8, 8.5, 3.6, life.mat(0xffb84a, { opacity: 0.24, flat: false, roughness: 1, depthWrite: false, emissive: 0xff9a30, emissiveIntensity: 0.7 }), { receive: false, renderOrder: -1 });
  life.disc(10.5, 3.2, -15.4, 4.4, 2.2, life.mat(0x9a6aff, { opacity: 0.2, flat: false, roughness: 1, depthWrite: false, emissive: 0x6a3fd0, emissiveIntensity: 0.6 }), { receive: false, renderOrder: -1 });

  // ---------------------------------------------------------------------
  // 4. Ground pools, moss carpets and ginkgo litter.
  // ---------------------------------------------------------------------
  for (const [x, z, rx, rz, c, o] of [
    [-14.6, 10.6, 1.4, 0.6, 0xffb84a, 0.34], [0.6, 10.9, 1.6, 0.55, 0xffb84a, 0.3], [9.6, 11.3, 1.2, 0.45, 0x7fe6ff, 0.28], [-16.2, 1.0, 1.2, 0.5, 0x7fe6ff, 0.26], [12.8, 1.9, 1.0, 0.4, 0xffb84a, 0.3],
  ]) {
    if (nearAnchor(x, z, 0.2)) continue;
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
  // Ginkgo gold litter along the lane edges (undulating edges, not the middle).
  const goldLeaf = [0xffc94a, 0xffe07a, 0xf0a830, 0xe8892a];
  for (const [x, z, r, n] of [[-12.5, 4.0, 1.6, 14], [-4.2, 6.5, 1.5, 12], [4.2, 4.0, 1.5, 12], [12.8, 6.3, 1.5, 12], [-14.6, 8.6, 1.6, 12], [8.0, 8.6, 1.8, 14], [-0.5, 8.6, 1.4, 10], [14.2, 8.9, 1.4, 9]]) {
    life.petals(x, z, r, { y: laneY + 0.008, count: n, colors: goldLeaf, size: 0.1, exclude: (px, pz) => nearAnchor(px, pz, 0.1) });
  }
  life.petals(-7.0, 1.8, 2.4, { y: groundY + 0.03, count: 14, colors: goldLeaf, size: 0.1 });
  life.petals(7.0, 1.8, 2.2, { y: groundY + 0.03, count: 12, colors: goldLeaf, size: 0.1 });

  // ---------------------------------------------------------------------
  // 5. Hanging bulb garlands on slim posts along the deck's north lip.
  // ---------------------------------------------------------------------
  const postMat = life.mat(0x4a3550, { flat: false, roughness: 0.6, metalness: 0.35 });
  const garland = (x0, x1, z, y0, y1, sag, count) => {
    const g = ctx.group('Bulb garland');
    for (const x of [x0, x1]) {
      ctx.cyl(0.045, 0.06, y0 + 0.12, postMat, x, (y0 + 0.12) / 2, z, { parent: g, seg: 6 });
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
    // faint warm dust under each garland
    life.glows((x0 + x1) / 2, z + 0.1, { count: 5, color: 0xffd27a, rx: Math.abs(x1 - x0) * 0.42, rz: 0.18, y: y0 - sag * 0.5, height: 0.5, size: 0.04, opacity: 0.6, parent: g });
    return g;
  };
  garland(-6.6, 5.2, 2.78, 3.05, 3.1, 0.55, 26);
  garland(9.6, 15.6, 2.8, 3.0, 2.95, 0.45, 16);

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
  // 6. Shared ground cover and moving air.
  // ---------------------------------------------------------------------
  commonLife(life, {
    walkY: laneY, groundY,
    grass: [0x3f6a5c, 0x527c6a, 0x3a5a6a, 0x5f8a70],
    flowerColors: [0x8fe6ff, 0xb6f5a0, 0xd9a6ff, 0xffe08a],
    petalColors: [0xffc94a, 0xffe07a, 0xf0a830],
    meadow: [
      { minX: -18, maxX: 18, minZ: -2.6, maxZ: 2.55, y: groundY, tufts: 36, height: 0.3, exclude: (x, z) => nearAnchor(x, z, 0.2) },
      { minX: -19, maxX: 19, minZ: 10.0, maxZ: 11.9, y: groundY, tufts: 30, height: 0.3, exclude: (x, z) => nearAnchor(x, z, 0.2) },
    ],
    flowers: [
      { x: -10.4, z: 10.4, r: 0.9, n: 6, y: groundY, height: 0.2, palette: [0x8fe6ff, 0xb6f5a0] },
      { x: -2.6, z: 2.1, r: 0.8, n: 5, y: groundY, height: 0.18, palette: [0xd9a6ff, 0xffe08a] },
      { x: 13.4, z: 2.1, r: 0.9, n: 6, y: groundY, height: 0.18, palette: [0x8fe6ff, 0xb6f5a0] },
      { x: 9.0, z: 10.2, r: 0.8, n: 5, y: groundY, height: 0.2, palette: [0xd9a6ff, 0xffe08a] },
    ],
    pebbles: [
      { x: -5.0, z: 10.4, r: 1.2, n: 6, y: groundY, color: 0x4c3a78 }, { x: 2.2, z: 2.4, r: 1.0, n: 5, y: groundY, color: 0x4c3a78 }, { x: 12.4, z: 10.6, r: 1.0, n: 5, y: groundY, color: 0x4c3a78 },
    ],
    air: {
      clouds: { n: 3, opacity: 0.16, size: 8, speed: 0.22, color: 0x0c0a20, area: { minX: -24, maxX: 24, minZ: -6, maxZ: 12 }, y: groundY + 0.05 },
      butterflies: { box: { minX: -14, maxX: 14, minZ: 3.6, maxZ: 8.9 }, n: 6, colors: [0x8fe6ff, 0xb6f5a0, 0xd9a6ff, 0xffe08a], y: laneY + 0.8, scale: 0.9 },
      drifters: { box: { minX: -19, maxX: 19, minZ: 0.5, maxZ: 11 }, n: 22, colors: [0xffc94a, 0xffe07a, 0xf0a830], y: laneY + 0.3, h: 3.6, size: 0.09, speed: 0.45, fall: 0.2, wind: 1.1 },
      birds: { n: 2, z: -12.5, y: 8.2, color: 0x14122a, speed: 0.85, scale: 1.1 },
      glows: [
        { x: -11, z: 1.8, n: 14, color: 0x8fe6ff, rx: 5, rz: 0.9, y: 0.5, h: 1.6, size: 0.05 },
        { x: 10.5, z: 0.2, n: 12, color: 0xb6f5a0, rx: 5, rz: 0.9, y: 0.5, h: 1.6, size: 0.05 },
        { x: 0, z: 6.0, n: 8, color: 0xd9a6ff, rx: 7, rz: 2.4, y: laneY + 0.5, h: 1.2, size: 0.04, opacity: 0.6 },
      ],
    },
  });
}
