// The Drowned Ward: rain on a flooded viaduct.
// Layers, back to front: drowned ruin silhouettes and fog banks behind the
// arches; lily-pad rafts with lotus, floating teacups, cattail beds, ripple
// rings and fish schools on the flood; garland lanterns, hanging creepers,
// ivy and wisteria on the arcade and its pillars; wet puddles on the boards.
//
// Placement note: the open-world carves a swath around each connection line
// and hides any mesh whose bounding-box centre falls inside it. In this
// district the ferry walk runs along local x = 0 (z >= 3.8) and the viaduct
// joins at local x 15..19, z ~6.5, so every instanced batch here is kept in
// small clusters well clear of those lanes (x <= -4 or x >= 4), and nothing
// is placed in the ferry corridor itself.
import { commonLife } from './common.js';

export default function dress(life) {
  const { m, rand, ctx, THREE } = life;
  const surf = (ctx._surfaces && ctx._surfaces[life.id]) || {};
  const TAU = Math.PI * 2;
  const WATER_Y = 0.045;   // water plane sits at y 0.02
  const DECK_Y = 0.74;     // boardwalk walking surface
  const anchors = Object.values(ctx.anchors || {});
  const nearAnchor = (x, z, pad = 0.3) => anchors.some((a) => Math.hypot(x - a.position.x, z - a.position.z) < (a.radius ?? 1.7) + pad);
  // Anything that reaches body height stays off the walk band and clear of interaction anchors.
  const tallOK = (x, z, pad = 0.35) => !life.inWalk(x, z, pad) && !nearAnchor(x, z);

  const flat = (color, opacity, extra = {}) => life.mat(color, {
    opacity, flat: false, roughness: 1, polygonOffset: true, depthWrite: false, ...extra,
  });
  const paint = (x, z, rx, rz, color, opacity, opts = {}) => life.disc(
    x, (opts.y ?? WATER_Y) + (opts.lift ?? 0.004), z, rx, rz, flat(color, opacity, opts.mat ?? {}),
    { rot: opts.rot ?? 0, receive: false, renderOrder: 1 },
  );

  // ---- 1. Water paint: depth, shallows, fog banks, glow pools --------------
  paint(-11.5, -2.6, 7.5, 2.3, 0x0c2b36, 0.34, { lift: 0.002 });
  paint(6.5, -3.0, 8.0, 2.4, 0x0c2b36, 0.32, { lift: 0.002 });
  paint(-8.0, 8.9, 6.0, 1.5, 0x0c2b36, 0.3, { lift: 0.002 });
  paint(7.0, 8.9, 5.5, 1.5, 0x0c2b36, 0.3, { lift: 0.002 });
  // Luminous turquoise shallows near the rafts and piers.
  for (const [x, z, rx, rz] of [[-13.6, 1.4, 3.2, 1.1], [-3.6, 0.8, 2.4, 0.9], [3.8, 2.0, 2.8, 0.9], [13.0, 1.9, 3.0, 1.0], [10.6, 8.6, 3.4, 0.9], [-11.6, 8.8, 3.0, 0.9]]) {
    paint(x, z, rx, rz, 0x4fa8a4, 0.22, { lift: 0.005 });
    paint(x, z, rx * 0.55, rz * 0.55, 0x7fd0c4, 0.16, { lift: 0.006 });
  }
  // Fog banks lying on the water (Rain World depth layers).
  for (const [x, z, rx, rz, c, o] of [[-2, -5.6, 19, 2.4, 0xd4ece6, 0.09], [-10, -1.4, 9, 2.0, 0xcfe9e4, 0.08], [9, -0.6, 10, 2.2, 0xcfe9e4, 0.08], [-7.8, 8.6, 5.6, 1.5, 0xb8ded9, 0.07], [10, 9.6, 7, 1.3, 0xb8ded9, 0.07]]) {
    paint(x, z, rx, rz, c, o, { lift: 0.008 });
  }
  // Warm light pools cast by the garland lanterns.
  const garlandNorth = [[-15.4, -9.9], [-9.9, -4.6], [4.6, 10.0], [10.0, 13.9]];
  const garlandSouth = [[-12.8, -8.4], [-8.4, -4.2]];
  for (const [a, b] of garlandNorth) paint((a + b) / 2, 2.95, 1.6, 0.8, 0xffb670, 0.16, { lift: 0.009 });
  for (const [a, b] of garlandSouth) paint((a + b) / 2, 7.25, 1.6, 0.85, 0xffb670, 0.14, { lift: 0.009 });

  // ---- 2. Drowned ruin silhouettes behind the arches -----------------------
  const silMat = life.mat(0x16323e, { roughness: 1, flat: true });
  const silRoof = life.mat(0x1f414c, { roughness: 1, flat: true });
  const warmDot = life.mat(0xffc070, { emissive: 0xffb060, emissiveIntensity: 1.5, flat: true });
  const silhouettes = [[-16.4, -7.9, 4.4, 2.2], [-9.2, -8.5, 5.4, 2.9], [-2.0, -8.0, 4.2, 2.0], [5.4, -8.6, 5.0, 2.6], [12.4, -8.1, 4.6, 2.3], [19.0, -8.3, 4.0, 1.9]];
  for (const [x, z, w, h] of silhouettes) {
    const g = ctx.group('Drowned ruin silhouette', x, 0.03, z);
    const cw = 0.52;
    for (const sx of [-w / 2, w / 2]) ctx.box(cw, h, cw, silMat, sx, h / 2, 0, { parent: g, cast: false, receive: false });
    ctx.torus(w / 2 + cw * 0.5, cw * 0.5, silMat, 0, h, 0, { parent: g, arc: Math.PI, cast: false, receive: false });
    ctx.box(w + 1.3, 0.24, 0.95, silRoof, 0, h + cw * 0.55, 0, { parent: g, cast: false, receive: false });
    for (let i = 0; i < 3; i += 1) {
      if (rand() < 0.72) ctx.box(0.3, 0.44, 0.06, warmDot, -w * 0.28 + i * w * 0.28, h * 0.52, 0.29, { parent: g, cast: false, receive: false });
    }
    for (let i = 0; i < 3; i += 1) {
      ctx.leaf(x - w * 0.3 + i * w * 0.3 + (rand() - 0.5) * 0.3, h + cw * 0.55, z + 0.5, i % 2 ? m.leaf : m.moss, 0.5 + rand() * 0.25, [1.1 + rand() * 0.5, rand() * TAU, 0.3], g);
    }
  }

  // ---- 3. Fish schools (tiny silver swirls under the surface) --------------
  const fishMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, depthWrite: false, fog: false });
  const fishGeo = new THREE.IcosahedronGeometry(1, 0);
  const schools = [];
  for (const [cx, cz, n, R, dir] of [[-12.6, -2.3, 22, 1.35, 1], [13.4, -2.8, 20, 1.2, -1]]) {
    const inst = new THREE.InstancedMesh(fishGeo, fishMat, n);
    inst.frustumCulled = false;
    inst.castShadow = false;
    const col = new THREE.Color();
    for (let i = 0; i < n; i += 1) {
      col.setHex(i % 3 === 0 ? 0xe8f6f0 : i % 3 === 1 ? 0xa8d8d0 : 0x8fc8e0);
      inst.setColorAt(i, col);
    }
    inst.instanceColor.needsUpdate = true;
    ctx.root.add(inst);
    schools.push({ inst, cx, cz, n, R, dir, ph: rand() * 6 });
  }
  const fishDummy = new THREE.Object3D();
  life.animate((t) => {
    for (const s of schools) {
      for (let i = 0; i < s.n; i += 1) {
        const k = i / s.n;
        const ang = t * 0.42 * s.dir + k * Math.PI * 2 + s.ph;
        const rr = s.R * (0.72 + 0.28 * Math.sin(t * 0.6 + i * 0.9));
        fishDummy.position.set(s.cx + Math.cos(ang) * rr, 0.07 + Math.sin(t * 1.3 + i) * 0.012, s.cz + Math.sin(ang) * rr * 0.72);
        fishDummy.rotation.set(0, -ang + (s.dir > 0 ? 0 : Math.PI), 0);
        fishDummy.scale.set(0.15, 0.035, 0.05);
        fishDummy.updateMatrix();
        s.inst.setMatrixAt(i, fishDummy.matrix);
      }
      s.inst.instanceMatrix.needsUpdate = true;
    }
  });

  // ---- 4. Lily-pad rafts, lotus and floating teacups -----------------------
  // Each raft is its own tiny batch so the carved ferry swath never swallows
  // a map-wide instance list, and every raft sits outside it by construction.
  const rafts = [
    [-13.9, 1.25, 6], [-8.6, 2.05, 5], [-2.2, 0.9, 6], [3.2, 1.6, 5], [8.4, 1.0, 5], [13.2, 1.9, 6],
    [0.8, -1.2, 5], [-4.8, 8.7, 6], [3.4, 8.8, 5], [11.2, 8.75, 6], [12.4, 8.55, 4], [17.3, 9.7, 4],
    [-13.4, 8.85, 5], [-17.2, 9.5, 4], [-16.6, 2.3, 4],
  ];
  const d0 = new THREE.Object3D();
  const c0 = new THREE.Color();
  const padGeo = new THREE.CircleGeometry(1, 14);
  const padMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, flatShading: false });
  const petalGeo = new THREE.IcosahedronGeometry(1, 1);
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, flatShading: true, emissive: 0x2a1420, emissiveIntensity: 0.25 });
  const budGeo = new THREE.ConeGeometry(1, 1, 6);
  const heartGeo = new THREE.IcosahedronGeometry(0.045, 1);
  const heartMat = life.mat(0xffcf60, { roughness: 0.6, flat: true, emissive: 0x6a4a10, emissiveIntensity: 0.45 });
  for (const [cx, cz, n] of rafts) {
    paint(cx, cz, 1.05, 0.68, 0x08222c, 0.38, { lift: 0.003 });
    // pads
    const padInst = new THREE.InstancedMesh(padGeo, padMat, n);
    padInst.castShadow = false; padInst.receiveShadow = false; padInst.frustumCulled = false;
    for (let i = 0; i < n; i += 1) {
      const a = rand() * TAU, r = Math.sqrt(rand()) * 0.64;
      const px = cx + Math.cos(a) * r * 1.3, pz = cz + Math.sin(a) * r * 0.7;
      const pr = 0.16 + rand() * 0.15;
      d0.position.set(px, WATER_Y + 0.006, pz);
      d0.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.05, 0, rand() * TAU);
      d0.scale.set(pr, pr * 0.86, 1);
      d0.updateMatrix();
      padInst.setMatrixAt(i, d0.matrix);
      padInst.setColorAt(i, c0.setHex(rand() < 0.45 ? 0x4f8a4f : rand() < 0.5 ? 0x6fa25a : 0x3f7a52).offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.05));
    }
    padInst.instanceMatrix.needsUpdate = true;
    padInst.instanceColor.needsUpdate = true;
    ctx.root.add(padInst);
    // lotus or bud
    const bx = cx + (rand() - 0.5) * 0.4, bz = cz + (rand() - 0.5) * 0.25;
    const s = 0.85 + rand() * 0.45;
    if (rand() < 0.78) {
      const petalInst = new THREE.InstancedMesh(petalGeo, petalMat, 11);
      petalInst.castShadow = false; petalInst.receiveShadow = false; petalInst.frustumCulled = false;
      const rad = 0.13 * s;
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TAU + rand() * 0.2;
        d0.position.set(bx + Math.cos(a) * rad * 0.72, WATER_Y + 0.04, bz + Math.sin(a) * rad * 0.72);
        d0.rotation.set(0.32, -a, 0);
        d0.scale.set(0.05 * s, 0.02 * s, 0.115 * s);
        d0.updateMatrix(); petalInst.setMatrixAt(i, d0.matrix);
        petalInst.setColorAt(i, c0.setHex(i % 2 ? 0xff9ec0 : 0xffc8da));
      }
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * TAU + 0.3;
        d0.position.set(bx + Math.cos(a) * rad * 0.42, WATER_Y + 0.06, bz + Math.sin(a) * rad * 0.42);
        d0.rotation.set(0.6, -a, 0);
        d0.scale.set(0.04 * s, 0.022 * s, 0.09 * s);
        d0.updateMatrix(); petalInst.setMatrixAt(6 + i, d0.matrix);
        petalInst.setColorAt(6 + i, c0.setHex(0xfff2cf));
      }
      petalInst.instanceMatrix.needsUpdate = true;
      petalInst.instanceColor.needsUpdate = true;
      ctx.root.add(petalInst);
      ctx.mesh(heartGeo, heartMat, bx, WATER_Y + 0.075, bz, { scale: [s, 0.8 * s, s], cast: false, receive: false });
    } else {
      const bud = new THREE.Mesh(budGeo, petalMat);
      bud.position.set(bx, WATER_Y + 0.07, bz);
      bud.rotation.set(0.12, rand() * 3, 0.08);
      bud.scale.set(0.06 * s, 0.2 * s, 0.06 * s);
      bud.castShadow = false; bud.receiveShadow = false;
      ctx.root.add(bud);
    }
  }

  // A few straggler pads floating loose (individual discs, kept off the ferry lane).
  for (let i = 0; i < 10; i += 1) {
    const x = (i % 2 ? 1 : -1) * (4.2 + rand() * 11.5);
    const z = rand() < 0.62 ? 0.2 + rand() * 2.4 : 7.7 + rand() * 1.5;
    const pr = 0.13 + rand() * 0.1;
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, WATER_Y + 0.006, z);
    pad.rotation.set(-Math.PI / 2, 0, rand() * TAU);
    pad.scale.set(pr, pr * 0.86, 1);
    pad.castShadow = false; pad.receiveShadow = false;
    ctx.root.add(pad);
  }

  // Floating teacups (a wink at the drowned cafe tables).
  const floaters = [];
  const teaMat = life.mat(0xb9702e, { roughness: 0.3, flat: false, emissive: 0x3a1c06, emissiveIntensity: 0.3 });
  const cupSpots = [
    [-12.3, 0.75, 0xd08a78], [-9.4, 1.5, 0x9ac8c0], [2.1, 1.2, 0xf2e4c8], [10.4, 0.5, 0xd08a78], [5.6, 8.15, 0x9ac8c0], [12.4, 8.35, 0xf2e4c8], [-5.8, 8.15, 0xd08a78],
  ];
  for (const [x, z, col] of cupSpots) {
    const g = ctx.group('Floating teacup', x, WATER_Y + 0.004, z);
    const cupMat = life.mat(col, { roughness: 0.45, flat: false });
    ctx.cyl(0.15, 0.165, 0.022, cupMat, 0, 0.011, 0, { parent: g, seg: 12, cast: false });
    ctx.cyl(0.085, 0.06, 0.095, cupMat, 0, 0.07, 0, { parent: g, seg: 10, cast: false });
    ctx.circle(0.068, teaMat, 0, 0.121, 0, { parent: g, rot: [-Math.PI / 2, 0, 0], seg: 10 });
    ctx.torus(0.036, 0.012, cupMat, 0.095, 0.076, 0, { parent: g, rot: [0, 0, 0], seg: 8 });
    g.rotation.y = rand() * 6.283;
    floaters.push({ g, y0: WATER_Y + 0.004, ph: rand() * 6.283, amp: 0.012 + rand() * 0.012 });
  }
  life.animate((t) => {
    for (const f of floaters) {
      f.g.position.y = f.y0 + Math.sin(t * 1.3 + f.ph) * f.amp;
      f.g.rotation.z = Math.sin(t * 0.9 + f.ph) * 0.05;
      f.g.rotation.x = Math.cos(t * 1.1 + f.ph) * 0.05;
    }
  });

  // ---- 5. Cattail beds along the water lines -------------------------------
  // Collected in four batches (west / east-north / west-south / mid-south) so
  // each batch's centre stays well outside the carved ferry and viaduct swaths.
  const bedBatches = { west: [], east: [], southW: [], southM: [] };
  const addStalk = (batch, x, z) => {
    const n = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i += 1) {
      const a = rand() * 6.283, r = rand() * 0.26;
      batch.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.6, h: 0.85 + rand() * 0.75, lx: (rand() - 0.5) * 0.2, lz: (rand() - 0.5) * 0.14, head: rand() < 0.72, blade: rand() < 0.6 });
    }
  };
  for (let x = -16.4; x <= -4.8; x += 1.55) { const bx = x + (rand() - 0.5) * 0.5, bz = 2.42 + rand() * 0.24; if (tallOK(bx, bz)) addStalk(bedBatches.west, bx, bz); }
  for (let x = 4.8; x <= 13.4; x += 1.5) { const bx = x + (rand() - 0.5) * 0.5, bz = 2.42 + rand() * 0.24; if (tallOK(bx, bz)) addStalk(bedBatches.east, bx, bz); }
  for (let x = -12.8; x <= -4.4; x += 1.7) { const bx = x + (rand() - 0.5) * 0.5, bz = 7.73 + rand() * 0.16; if (tallOK(bx, bz)) addStalk(bedBatches.southW, bx, bz); }
  for (let x = 4.4; x <= 12.0; x += 1.9) { const bx = x + (rand() - 0.5) * 0.4, bz = 7.73 + rand() * 0.16; if (tallOK(bx, bz)) addStalk(bedBatches.southM, bx, bz); }
  for (const [bx, bz, batch] of [[-16.2, 1.1, bedBatches.west], [13.6, 1.0, bedBatches.east], [-15.6, 2.7, bedBatches.west], [-13.2, 1.2, bedBatches.west], [5.2, 1.2, bedBatches.east]]) {
    if (tallOK(bx, bz)) addStalk(batch, bx, bz);
  }
  {
    const stemMat = life.mat(0x5f8448, { roughness: 0.85, flat: false });
    const headMat = life.mat(0x7a4a30, { roughness: 0.8, flat: false });
    const leafMat = life.mat(0x6a9a55, { roughness: 0.85, flat: false });
    const stemGeo = new THREE.CylinderGeometry(0.016, 0.024, 1, 5);
    stemGeo.translate(0, 0.5, 0);
    const headGeo = new THREE.CylinderGeometry(0.04, 0.046, 0.22, 6);
    const bladeGeo = new THREE.ConeGeometry(0.05, 1, 3);
    bladeGeo.translate(0, 0.5, 0);
    for (const batch of Object.values(bedBatches)) {
      if (!batch.length) continue;
      const stems = new THREE.InstancedMesh(stemGeo, stemMat, batch.length);
      const heads = new THREE.InstancedMesh(headGeo, headMat, batch.length);
      const blades = new THREE.InstancedMesh(bladeGeo, leafMat, batch.length);
      for (const inst of [stems, heads, blades]) { inst.castShadow = false; inst.frustumCulled = false; ctx.root.add(inst); }
      let hi = 0, bi = 0;
      batch.forEach((s, i) => {
        d0.position.set(s.x, WATER_Y - 0.04, s.z);
        d0.rotation.set(s.lz, 0, -s.lx);
        d0.scale.set(1, s.h, 1);
        d0.updateMatrix(); stems.setMatrixAt(i, d0.matrix);
        if (s.head) {
          d0.position.set(s.x + s.lx * s.h * 0.9, WATER_Y - 0.04 + s.h * 0.93, s.z - s.lz * s.h * 0.9);
          d0.rotation.set(s.lz, 0, -s.lx);
          d0.scale.set(1, 1, 1);
          d0.updateMatrix(); heads.setMatrixAt(hi, d0.matrix);
          hi += 1;
        }
        if (s.blade) {
          d0.position.set(s.x + 0.05, WATER_Y - 0.03, s.z);
          d0.rotation.set(s.lz * 1.5, rand() * 6.283, 0.3 + rand() * 0.3);
          d0.scale.set(1, s.h * 0.82, 1);
          d0.updateMatrix(); blades.setMatrixAt(bi, d0.matrix);
          bi += 1;
        }
      });
      heads.count = hi; blades.count = bi;
      for (const inst of [stems, heads, blades]) { inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; }
    }
  }

  // ---- 6. Ripple rings on water and deck puddles (one animated batch) ------
  // Instance matrices are written on the first animate tick, so the build-time
  // carve pass never sees this batch near a connector.
  const ripples = [];
  for (let i = 0; i < 26; i += 1) {
    const side = i % 2 ? 1 : -1;
    const x = side * (3.4 + rand() * 14.5);
    const z = rand() < 0.62 ? (-4.4 + rand() * 6.9) : (7.6 + rand() * 2.8);
    if (x > 13.4 && z > 1.8 && z < 7.0) continue;
    ripples.push({ x, y: 0.052, z, r: 0.26 + rand() * 0.36, ph: rand(), sp: 0.26 + rand() * 0.22 });
  }
  const deckPuddles = [[-12.4, 4.2, 0.62, 0.32], [-8.6, 5.9, 0.55, 0.28], [-7.0, 3.98, 0.6, 0.3], [8.7, 4.0, 0.62, 0.3], [10.6, 5.9, 0.5, 0.26], [12.6, 4.3, 0.58, 0.3], [16.9, 3.4, 0.42, 0.26], [-14.6, 5.8, 0.5, 0.26]];
  for (const [x, z, rx, rz] of deckPuddles) {
    paint(x, z, rx, rz, 0x11333d, 0.42, { y: DECK_Y, lift: 0.012 });
    paint(x, z, rx * 0.72, rz * 0.66, 0x4f9a98, 0.28, { y: DECK_Y, lift: 0.014 });
    ripples.push({ x, y: DECK_Y + 0.02, z, r: 0.28 + rand() * 0.12, ph: rand(), sp: 0.24 + rand() * 0.1 });
    ripples.push({ x: x + (rand() - 0.5) * 0.3, y: DECK_Y + 0.02, z: z + (rand() - 0.5) * 0.12, r: 0.18 + rand() * 0.08, ph: rand(), sp: 0.2 + rand() * 0.1 });
  }
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const rippleGeo = new THREE.TorusGeometry(1, 0.024, 4, 20);
  const rippleInst = new THREE.InstancedMesh(rippleGeo, rippleMat, ripples.length);
  rippleInst.frustumCulled = false; rippleInst.castShadow = false; rippleInst.receiveShadow = false;
  ctx.root.add(rippleInst);
  const rcol = new THREE.Color();
  for (let i = 0; i < ripples.length; i += 1) rippleInst.setColorAt(i, rcol.setRGB(0.6, 0.9, 0.86));
  rippleInst.instanceColor.needsUpdate = true;
  life.animate((t) => {
    for (let i = 0; i < ripples.length; i += 1) {
      const r = ripples[i];
      const k = ((t * r.sp + r.ph) % 1 + 1) % 1;
      const s = r.r * (0.12 + k * 0.9);
      d0.position.set(r.x, r.y, r.z);
      d0.rotation.set(-Math.PI / 2, 0, 0);
      d0.scale.set(s, s, 1);
      d0.updateMatrix();
      rippleInst.setMatrixAt(i, d0.matrix);
      const a = (1 - k) * Math.min(1, k * 6);
      rippleInst.setColorAt(i, rcol.setRGB(0.56 * a, 0.88 * a, 0.84 * a));
    }
    rippleInst.instanceMatrix.needsUpdate = true;
    rippleInst.instanceColor.needsUpdate = true;
  });

  // Thin foam arcs hugging the arcade's water line, in four small batches.
  const foamMat = new THREE.MeshBasicMaterial({ color: 0xcfece6, transparent: true, opacity: 0.3, depthWrite: false });
  const foamGeo = new THREE.TorusGeometry(1, 0.035, 4, 14, Math.PI);
  const foamBatches = [[], [], [], []];
  for (let x = -16.6; x <= -5.2; x += 1.55) foamBatches[0].push([x + (rand() - 0.5) * 0.4, 3.69, 0.45 + rand() * 0.22, 0]);
  for (let x = 5.0; x <= 13.0; x += 1.55) foamBatches[1].push([x + (rand() - 0.5) * 0.4, 3.69, 0.42 + rand() * 0.2, 0]);
  for (let x = -16.6; x <= -5.2; x += 1.7) foamBatches[2].push([x + (rand() - 0.5) * 0.4, 6.32, 0.42 + rand() * 0.2, Math.PI]);
  for (let x = 5.0; x <= 12.0; x += 1.7) foamBatches[3].push([x + (rand() - 0.5) * 0.4, 6.32, 0.42 + rand() * 0.2, Math.PI]);
  for (const spots of foamBatches) {
    if (!spots.length) continue;
    const foamInst = new THREE.InstancedMesh(foamGeo, foamMat, spots.length);
    foamInst.castShadow = false; foamInst.receiveShadow = false; foamInst.frustumCulled = false;
    spots.forEach(([x, z, s, rot], i) => {
      d0.position.set(x, WATER_Y + 0.006, z);
      d0.rotation.set(-Math.PI / 2, 0, rot);
      d0.scale.set(s * 1.3, s * 0.42, 1);
      d0.updateMatrix();
      foamInst.setMatrixAt(i, d0.matrix);
    });
    foamInst.instanceMatrix.needsUpdate = true;
    ctx.root.add(foamInst);
  }

  // ---- 7. Lantern garlands over the water (west and east spans, leaving the ferry lane open) --
  const ropeMat = life.mat(0xd8c8a4, { roughness: 0.8, flat: false });
  const postMat = life.mat(0x2b3041, { roughness: 0.6, flat: false });
  const finialMat = life.mat(0xc8924a, { roughness: 0.45, flat: false, metalness: 0.4 });
  const postAt = (x, z, h = 2.78) => {
    ctx.cyl(0.04, 0.062, h, postMat, x, 0.02 + h / 2, z, { seg: 7 });
    ctx.sphere(0.075, finialMat, x, 0.02 + h + 0.05, z, { seg: 8, cast: false });
    ctx.torus(0.2, 0.035, postMat, x, 0.055, z, { rot: [Math.PI / 2, 0, 0], seg: 10, cast: false });
  };
  const spanGarland = (x0, x1, z, topY, sag, lit, color = 0xffbe78) => {
    const mid = (x0 + x1) / 2;
    const ropeY = topY - sag;
    ctx.tube([[x0, topY, z], [x0 + (mid - x0) * 0.5, topY - sag * 0.72, z], [mid, ropeY, z], [x1 - (x1 - mid) * 0.5, topY - sag * 0.72, z], [x1, topY, z]], 0.02, ropeMat, { segments: 14, radial: 5, cast: false });
    life.lantern(mid, z, { y: ropeY - 0.58, style: 'hanging', color, light: !!lit, intensity: 1.15, distance: 6.5, base: false, seed: Math.round(mid * 7) });
  };
  const northPosts = [-15.4, -9.9, -4.6, 4.6, 10.0, 13.9];
  for (const x of northPosts) postAt(x, 2.5);
  spanGarland(-15.4, -9.9, 2.5, 2.72, 0.3, true, 0xffb670);
  spanGarland(-9.9, -4.6, 2.5, 2.72, 0.3, false, 0xffc884);
  spanGarland(4.6, 10.0, 2.5, 2.72, 0.3, true, 0xffc884);
  spanGarland(10.0, 13.9, 2.5, 2.72, 0.3, false, 0xffb670);
  const southPosts = [-12.8, -8.4, -4.2];
  for (const x of southPosts) postAt(x, 7.62);
  spanGarland(-12.8, -8.4, 7.62, 2.72, 0.3, false, 0xffbe78);
  spanGarland(-8.4, -4.2, 7.62, 2.72, 0.3, false, 0xffc884);

  // ---- 8. Creepers hanging from the arcade edges ---------------------------
  const creeperSpots = [[-15.2, 3.735], [-12.6, 6.265], [-10.4, 3.735], [-6.4, 6.265], [-4.2, 3.735], [4.4, 6.265], [5.8, 3.735], [8.2, 6.265], [9.6, 3.735], [11.4, 6.265], [12.2, 3.735], [-14.0, 6.265], [-9.0, 3.735], [6.6, 6.265]];
  creeperSpots.forEach(([x, sideZ], idx) => {
    const hang = 0.34 + rand() * 0.26;
    ctx.cyl(0.012, 0.012, hang, life.mat(0x3f6a44, { roughness: 0.9, flat: false }), x, DECK_Y - hang / 2 + 0.01, sideZ, { seg: 4, cast: false });
    const n = 3 + Math.floor(rand() * 2);
    for (let k = 0; k < n; k += 1) {
      const yy = DECK_Y - 0.04 - (k / n) * hang;
      ctx.leaf(x + (rand() - 0.5) * 0.12, yy, sideZ + (sideZ < 5 ? -0.05 : 0.05), k % 2 ? m.leaf : m.moss, 0.3 + rand() * 0.16, [Math.PI * 0.82 + rand() * 0.3, rand() * 0.8 - 0.4, (rand() - 0.5) * 0.6]);
    }
    if (rand() < 0.5) {
      ctx.sphere(0.07 + rand() * 0.04, life.mat(idx % 2 ? 0xa78ee2 : 0xdcc8f5, { roughness: 0.6, flat: true, emissive: 0x2a1a40, emissiveIntensity: 0.3 }), x + 0.08, DECK_Y - hang * 0.8, sideZ + (sideZ < 5 ? -0.08 : 0.08), { seg: 6, scale: [0.8, 1.5, 0.8], cast: false });
    }
  });

  // ---- 9. Ivy and wisteria on the arches nearest the view ------------------
  const ivyMats = [m.leaf, m.leafViolet, m.moss];
  const lilac = [life.mat(0xa78ee2, { roughness: 0.6, flat: true, emissive: 0x2a1a40, emissiveIntensity: 0.28 }), life.mat(0xdcc8f5, { roughness: 0.6, flat: true, emissive: 0x2c2438, emissiveIntensity: 0.2 })];
  const archXs = [-11.6, -7.2, -2.8, 1.6, 6.0, 10.4];
  archXs.forEach((ax, idx) => {
    const i = idx + 1; // matches the build order of the eight arches
    const az = -5.0 - (i % 2) * 1.7;
    const ah = 2.6 + (i % 3) * 0.4;
    for (const sx of [-1.5, 1.5]) {
      const px = ax + sx;
      const climb = Math.min(ah - 0.2, 1.2 + rand() * 0.9);
      for (let k = 0; k < 5; k += 1) {
        const t = k / 4;
        ctx.leaf(px + (rand() - 0.5) * 0.55, 0.12 + t * climb, az + 0.28 + rand() * 0.06, ivyMats[(k + idx) % 3], 0.34 + rand() * 0.2, [0.25 + rand() * 0.6, rand() * 6.283, (rand() - 0.5) * 0.7]);
      }
      if (sx > 0) {
        for (let k = 0; k < 4; k += 1) {
          ctx.sphere(0.09 + rand() * 0.07, lilac[k % 2], px - 0.15 + k * 0.14, ah - 0.15 + Math.sin(k * 1.3) * 0.14, az + 0.32, { seg: 6, scale: [0.8, 1.7, 0.8], cast: false });
        }
      }
    }
  });
  // Sparse ivy tufts on the pier posts and the lift foot.
  for (const [x, z] of [[16.4, 2.8], [18.8, 2.8], [15.35, 4.15]]) {
    ctx.leaf(x + (rand() - 0.5) * 0.2, DECK_Y + 0.02, z + (rand() - 0.5) * 0.2, m.moss, 0.26 + rand() * 0.1, [0.9, rand() * 6.283, 0.5]);
  }

  // ---- 10. Shared ground-cover + air pass ----------------------------------
  commonLife(life, {
    walkY: DECK_Y, groundY: WATER_Y,
    petals: [
      { x: -12.5, z: 0.9, r: 1.8, n: 12, colors: [0xffd6e2, 0xfff0d0, 0xf6b8cc], y: WATER_Y, size: 0.06, exclude: () => false },
      { x: -8.2, z: 8.7, r: 1.7, n: 10, colors: [0xffd6e2, 0xfff0d0], y: WATER_Y, size: 0.06, exclude: () => false },
      { x: 10.6, z: 8.9, r: 1.8, n: 10, colors: [0xffd6e2, 0xfff0d0], y: WATER_Y, size: 0.06, exclude: () => false },
      { x: 8.6, z: 0.9, r: 1.6, n: 9, colors: [0xffd6e2, 0xfff0d0, 0xf6b8cc], y: WATER_Y, size: 0.06, exclude: () => false },
      { x: -9.0, z: 4.9, r: 2.6, n: 8, colors: [0xffe3ee, 0xd9f0e4], y: DECK_Y, size: 0.055, exclude: (x, z) => !life.inWalk(x, z, -0.25) },
      { x: 8.6, z: 4.6, r: 2.4, n: 8, colors: [0xffe3ee, 0xd9f0e4], y: DECK_Y, size: 0.055, exclude: (x, z) => !life.inWalk(x, z, -0.25) },
    ],
    pebbles: [{ x: -14.8, z: 5.6, r: 0.6, n: 3, y: DECK_Y, color: 0x7a8f8c }],
    air: {
      clouds: { n: 4, opacity: 0.15, size: 8.5, speed: 0.5, y: WATER_Y + 0.03, area: { minX: -26, maxX: 26, minZ: -9, maxZ: 14 } },
      birds: { n: 2, z: -11.5, y: 8.2, color: 0x162433, speed: 0.9, scale: 1.2, span: 30 },
      glows: [
        { x: -6.9, z: 2.6, n: 12, color: 0x9cf5ee, rx: 4.5, rz: 0.8, y: 0.3, h: 1.2, size: 0.045 },
        { x: 9.5, z: 2.7, n: 10, color: 0xffd08a, rx: 4, rz: 0.8, y: 1.2, h: 1.4, size: 0.045, opacity: 0.75 },
        { x: -4.8, z: 8.9, n: 10, color: 0x9cf5ee, rx: 3, rz: 0.8, y: 0.3, h: 1.2, size: 0.045 },
        { x: -10.0, z: 7.9, n: 10, color: 0xffd08a, rx: 2.4, rz: 0.6, y: 1.3, h: 1.3, size: 0.045, opacity: 0.75 },
      ],
    },
  });
  // Butterflies and drifting petals in two safe lanes either side of the ferry swath.
  life.butterflies({ box: { minX: -15, maxX: -3.6, minZ: 0.2, maxZ: 9.2 }, count: 4, colors: [0xb9f3ff, 0xd9ffe6, 0xffe9b0], y: 1.15, scale: 0.9 });
  life.butterflies({ box: { minX: 4.2, maxX: 12.6, minZ: 0.2, maxZ: 9.0 }, count: 4, colors: [0xb9f3ff, 0xffe9b0, 0xffd0dc], y: 1.15, scale: 0.9 });
  life.drifters({ box: { minX: -20, maxX: -3.6, minZ: -4, maxZ: 11 }, count: 10, colors: [0xa8e6e0, 0xffe3c8, 0xcfe9ff, 0xffd0dc], y: WATER_Y + 0.4, height: 3.8, size: 0.07, speed: 0.7, fall: 0.16, wind: 1.4 });
  life.drifters({ box: { minX: 4.2, maxX: 10.6, minZ: -4, maxZ: 8.5 }, count: 8, colors: [0xa8e6e0, 0xffe3c8, 0xcfe9ff, 0xffd0dc], y: WATER_Y + 0.4, height: 3.8, size: 0.07, speed: 0.7, fall: 0.16, wind: 1.4 });


  // ---- 11. Reference pass: wisteria drapes and hanging baskets over the
  //         arcade, the drowned cafe table, herons, a moored pontoon and
  //         skiff, a duck family, dragonflies and rising bubbles -------------

  // Wisteria racemes dripping from the garland wires over the flood.
  {
    const g = life.group('Ward wisteria drapes', ctx.root);
    g.userData.noBlocker = true;
    const vineMat = life.mat(0x4c5a45, { roughness: 0.86, flat: false });
    const bloomGeo = new THREE.SphereGeometry(1, 6, 5);
    const bloomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, flatShading: true, emissive: 0x1e1436, emissiveIntensity: 0.35 });
    const bloomSpots = [];
    const tone = [0xc9aef2, 0xa587e6, 0xe3d2fa, 0xb79ae8];
    const clusters = [
      [-14.8, 2.5, 2.68], [-13.4, 2.5, 2.7], [-11.6, 2.5, 2.66], [-10.6, 2.5, 2.7],
      [-8.9, 2.5, 2.66], [-6.2, 2.5, 2.7], [-5.2, 2.5, 2.66], [5.3, 2.5, 2.7],
      [6.2, 2.5, 2.66], [8.4, 2.5, 2.7], [9.3, 2.5, 2.66], [10.6, 2.5, 2.7],
      [12.8, 2.5, 2.66], [-12.4, 7.62, 2.66], [-11.2, 7.62, 2.7],
    ];
    clusters.forEach(([x, z, top], i) => {
      const lean = (rand() - 0.5) * 0.5;
      const drop = 1.05 + rand() * 0.65;
      ctx.tube([[x, top, z], [x + lean * 0.16, top - 0.1, z + 0.02], [x + lean * 0.4, top - 0.22, z + 0.05]], 0.022, vineMat, { parent: g, segments: 8, radial: 4, cast: false });
      const n = 12 + Math.floor(rand() * 5);
      for (let k = 0; k < n; k += 1) {
        const t = k / (n - 1);
        const s = (0.105 - t * 0.058) * (0.85 + rand() * 0.3);
        bloomSpots.push({ x: x + lean * (0.2 + t * 0.55) + Math.sin(t * 5 + i * 1.3) * 0.055, y: top - 0.16 - t * drop, z: z + 0.04 + t * 0.12 + Math.cos(t * 3.2 + i) * 0.03, sx: s, sy: s * 0.82, hex: tone[(k + i) % tone.length] });
      }
      for (let k = 0; k < 2; k += 1) {
        ctx.leaf(x + (rand() - 0.5) * 0.4, top - 0.05 - k * 0.07, z + (rand() - 0.5) * 0.14, k % 2 ? m.leaf : m.moss, 0.3 + rand() * 0.12, [1.0 + rand() * 0.4, rand() * TAU, 0.2], g);
      }
    });
    const inst = new THREE.InstancedMesh(bloomGeo, bloomMat, bloomSpots.length);
    inst.castShadow = false; inst.receiveShadow = false; inst.frustumCulled = false; inst.userData.noBlocker = true;
    const dTmp = new THREE.Object3D(), cTmp = new THREE.Color();
    bloomSpots.forEach((b, i) => {
      dTmp.position.set(b.x, b.y, b.z);
      dTmp.rotation.set(0, i * 0.7, 0);
      dTmp.scale.set(b.sx, b.sy, b.sx);
      dTmp.updateMatrix();
      inst.setMatrixAt(i, dTmp.matrix);
      inst.setColorAt(i, cTmp.setHex(b.hex));
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
    g.add(inst);
  }

  // Hanging flower baskets on the garland posts.
  {
    const g = life.group('Ward hanging baskets', ctx.root);
    g.userData.noBlocker = true;
    const basketMat = life.mat(0x4a5a44, { roughness: 0.9, flat: false });
    const bloomGeo = new THREE.SphereGeometry(1, 6, 5);
    const bloomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, flatShading: true });
    const spots = [];
    const tones = [0xffd98a, 0xffb0c2, 0xfff2dc, 0xf09a6a, 0xd9c4ff];
    for (const [x, z] of [[-15.4, 2.36], [-4.6, 2.36], [4.6, 2.36], [10.0, 2.36], [-12.8, 7.48], [-4.2, 7.48]]) {
      ctx.cyl(0.2, 0.13, 0.2, basketMat, x, 2.22, z, { parent: g, seg: 9 });
      ctx.torus(0.17, 0.022, m.brass, x, 2.33, z, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 10, cast: false });
      ctx.cyl(0.012, 0.012, 0.34, basketMat, x, 2.5, z, { parent: g, seg: 4, cast: false });
      for (let k = 0; k < 3; k += 1) {
        const a = k * 2.1 + rand();
        ctx.leaf(x + Math.cos(a) * 0.14, 2.1, z + Math.sin(a) * 0.14, k % 2 ? m.leaf : m.moss, 0.34 + rand() * 0.14, [2.3 + rand() * 0.5, a, 0.2], g);
      }
      for (let k = 0; k < 8; k += 1) {
        const a = rand() * TAU, r = 0.05 + rand() * 0.2;
        spots.push({ x: x + Math.cos(a) * r, y: 2.3 + rand() * 0.16, z: z + Math.sin(a) * r, sx: 0.06 + rand() * 0.03, hex: tones[(k + Math.round(x)) % tones.length] });
      }
      for (let k = 0; k < 3; k += 1) {
        const a = k * 2.2 + 0.4;
        spots.push({ x: x + Math.cos(a) * 0.24, y: 2.04 - k * 0.06, z: z + Math.sin(a) * 0.24, sx: 0.05, hex: tones[(k + 1) % tones.length] });
      }
    }
    const inst = new THREE.InstancedMesh(bloomGeo, bloomMat, spots.length);
    inst.castShadow = false; inst.receiveShadow = false; inst.frustumCulled = false; inst.userData.noBlocker = true;
    const dTmp = new THREE.Object3D(), cTmp = new THREE.Color();
    spots.forEach((b, i) => {
      dTmp.position.set(b.x, b.y, b.z);
      dTmp.rotation.set(0, i, 0);
      dTmp.scale.setScalar(b.sx);
      dTmp.updateMatrix();
      inst.setMatrixAt(i, dTmp.matrix);
      inst.setColorAt(i, cTmp.setHex(b.hex));
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
    g.add(inst);
  }

  // (b) A drowned cafe table: half-sunk table, cloth, tea set and bent chairs.
  {
    const g = life.group('Drowned cafe table', ctx.root);
    g.position.set(11.8, WATER_Y, 0.15);
    g.userData.noBlocker = true;
    ctx.cyl(0.72, 0.72, 0.06, surf.timber ?? m.woodDark, 0, 0.34, 0, { parent: g, seg: 18 });
    ctx.cyl(0.8, 0.84, 0.045, m.clothCream, 0, 0.355, 0, { parent: g, seg: 18, cast: false });
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU;
      ctx.leaf(Math.cos(a) * 0.82, 0.33 + Math.sin(i * 2.3) * 0.02, Math.sin(a) * 0.82, m.clothCream, 0.34, [Math.PI * 0.55 + 0.12 * Math.sin(i), -a + Math.PI / 2, 0], g);
    }
    ctx.cyl(0.08, 0.11, 0.5, surf.timber ?? m.woodDark, 0, 0.08, 0, { parent: g, seg: 8 });
    // Teapot with spout, handle and lid knob.
    ctx.sphere(0.17, m.ceramic, 0.14, 0.52, -0.06, { parent: g, seg: 10, scale: [1.1, 0.9, 1] });
    ctx.tube([[0.28, 0.52, -0.06], [0.4, 0.57, -0.06], [0.45, 0.66, -0.06]], 0.028, m.ceramic, { parent: g, segments: 8, radial: 5, cast: false });
    ctx.torus(0.1, 0.022, m.ceramic, 0.02, 0.55, -0.06, { parent: g, arc: Math.PI * 1.3, rot: [0, 0, 0.4], seg: 10, cast: false });
    ctx.sphere(0.05, m.brass, 0.14, 0.69, -0.06, { parent: g, seg: 6, cast: false });
    // Three cups and saucers, one tipped into the flood.
    const cups = [[-0.28, 0.42, 0.18, 0.5], [-0.05, 0.42, 0.34, -0.3], [0.3, 0.42, 0.3, 1.1]];
    for (const [cx, cy, cz, rot] of cups) {
      ctx.cyl(0.13, 0.13, 0.02, m.ceramic, cx, cy - 0.02, cz, { parent: g, seg: 10, cast: false });
      ctx.cyl(0.06, 0.045, 0.07, m.ceramic, cx, cy + 0.03, cz, { parent: g, seg: 8, rot: [0, rot, 0] });
      ctx.circle(0.05, teaMat, cx, cy + 0.067, cz, { parent: g, rot: [-Math.PI / 2, 0, 0], seg: 8 });
    }
    const tip = ctx.group('Tipped cup', 0.92, 0.02, 0.62, g);
    tip.rotation.set(0.9, 0.4, 0.5);
    ctx.cyl(0.06, 0.05, 0.075, m.ceramic, 0, 0, 0, { parent: tip, seg: 8 });
    ctx.circle(0.05, teaMat, 0, 0.038, 0, { parent: tip, rot: [-Math.PI / 2, 0, 0], seg: 8 });
    // Cake stand with a little iced cake.
    ctx.cyl(0.15, 0.17, 0.025, m.brass, -0.22, 0.43, -0.28, { parent: g, seg: 12, cast: false });
    ctx.cyl(0.03, 0.04, 0.07, m.brass, -0.22, 0.39, -0.28, { parent: g, seg: 6, cast: false });
    ctx.cyl(0.12, 0.12, 0.09, m.clothCream, -0.22, 0.47, -0.28, { parent: g, seg: 12 });
    ctx.sphere(0.03, m.coral, -0.22, 0.53, -0.28, { parent: g, seg: 6, cast: false });
    // Bent cafe chairs, one on the far side, one half under the water.
    const chair = (cx, cy, cz, ry, tilt) => {
      const c = ctx.group('Drowned cafe chair', cx, cy, cz, g);
      c.rotation.set(tilt, ry, 0.1);
      for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) ctx.cyl(0.022, 0.028, 0.46, m.iron, lx, 0.23, lz, { parent: c, seg: 6 });
      ctx.cyl(0.26, 0.26, 0.045, m.wood, 0, 0.48, 0, { parent: c, seg: 10 });
      for (const lx of [-0.17, 0, 0.17]) ctx.cyl(0.02, 0.02, 0.42, m.iron, lx, 0.7, -0.22, { parent: c, seg: 5 });
      ctx.box(0.42, 0.07, 0.04, m.wood, 0, 0.82, -0.22, { parent: c });
      ctx.box(0.42, 0.07, 0.04, m.wood, 0, 0.65, -0.22, { parent: c });
    };
    chair(-0.95, -0.18, 0.16, 0.9, 0.26);
    chair(0.5, -0.22, -0.92, -0.6, -0.34);
    // Candle lantern on the table.
    ctx.cyl(0.055, 0.07, 0.12, m.glassWarm, -0.42, 0.46, 0.02, { parent: g, seg: 8, cast: false });
    ctx.sphere(0.032, m.lamp, -0.42, 0.45, 0.02, { parent: g, seg: 6, cast: false });
    paint(11.8, 0.15, 1.5, 1.1, 0xffb670, 0.16, { lift: 0.0095 });
    life.animate((t) => {
      g.position.y = WATER_Y + Math.sin(t * 1.05) * 0.018;
      g.rotation.z = Math.sin(t * 0.85) * 0.028;
      g.rotation.x = Math.cos(t * 0.7) * 0.022;
    });
  }

  // Herons standing in the shallows at the raft edges.
  {
    const g = life.group('Ward herons', ctx.root);
    g.userData.noBlocker = true;
    const feather = life.mat(0x9aa8b8, { roughness: 0.8, flat: false });
    const feather2 = life.mat(0xdde6ee, { roughness: 0.8, flat: false });
    const legMat = life.mat(0xc98a4a, { roughness: 0.6, flat: false });
    const heron = (x, z, ry, s, ph) => {
      const h = ctx.group('Heron', x, WATER_Y, z, g);
      h.rotation.y = ry;
      h.scale.setScalar(s);
      for (const sx of [-0.07, 0.07]) {
        ctx.cyl(0.018, 0.024, 0.62, legMat, sx, 0.31, 0, { parent: h, seg: 5, cast: false });
        ctx.sphere(0.04, legMat, sx, 0.01, 0.05, { parent: h, seg: 5, cast: false, scale: [1.4, 0.3, 1.6] });
      }
      ctx.sphere(0.24, feather, 0, 0.7, 0, { parent: h, seg: 12, scale: [1.35, 1.0, 0.78] });
      ctx.sphere(0.16, feather2, 0.1, 0.66, 0.06, { parent: h, seg: 10, scale: [1.5, 0.7, 0.72] });
      ctx.tube([[0.16, 0.82, 0], [0.3, 1.02, 0], [0.22, 1.2, 0], [0.3, 1.34, 0]], 0.045, feather2, { parent: h, segments: 14, radial: 6 });
      ctx.sphere(0.09, feather2, 0.33, 1.37, 0, { parent: h, seg: 8, scale: [1.2, 0.95, 0.85] });
      ctx.cone(0.03, 0.34, legMat, 0.53, 1.35, 0, { parent: h, seg: 5, rot: [0, 0, -Math.PI / 2] });
      ctx.sphere(0.02, m.iron, 0.38, 1.4, 0.06, { parent: h, seg: 5 });
      ctx.tube([[-0.2, 0.72, 0], [-0.42, 0.62, 0.05], [-0.56, 0.48, 0.02]], 0.06, feather, { parent: h, segments: 8, radial: 5, cast: false });
      return { h, x, z, ph };
    };
    const herons = [heron(-10.9, 1.9, -0.3, 1.0, 0.3), heron(-15.2, 7.8, 2.6, 0.9, 1.4)];
    life.animate((t) => {
      for (const k of herons) {
        k.h.rotation.z = Math.sin(t * 0.5 + k.ph) * 0.03;
        k.h.position.y = WATER_Y + 0.01 + Math.sin(t * 0.7 + k.ph) * 0.008;
      }
    });
  }

  // A moored maintenance pontoon with barrels, a crate, a stove pipe and a lamp.
  {
    const g = life.group('Ward moored pontoon', ctx.root);
    g.position.set(4.2, 0.0, -1.6);
    g.userData.noBlocker = true;
    const deck = ctx.group('Pontoon deck', 0, 0, 0, g);
    for (let i = 0; i < 7; i += 1) ctx.box(0.32, 0.09, 1.42, surf.timber ?? (i % 3 === 0 ? m.woodDark : m.wood), -0.96 + i * 0.32, 0.16, 0, { parent: deck, rot: [0, 0, (i % 2 ? 0.02 : -0.015)] });
    ctx.box(2.34, 0.09, 0.12, m.woodDark, 0, 0.19, -0.68, { parent: deck });
    ctx.box(2.34, 0.09, 0.12, m.woodDark, 0, 0.19, 0.68, { parent: deck });
    for (const [bx, bz] of [[-0.72, -0.5], [0.68, 0.48]]) {
      ctx.cyl(0.26, 0.26, 0.72, m.woodDark, bx, 0.07, bz, { parent: deck, rot: [0, 0, Math.PI / 2], seg: 12 });
      ctx.torus(0.27, 0.035, m.brass, bx, 0.07, bz, { parent: deck, rot: [0, 0, Math.PI / 2], seg: 12 });
    }
    ctx.box(0.5, 0.42, 0.5, m.brickDark, 0.52, 0.4, -0.32, { parent: deck });
    ctx.cyl(0.11, 0.13, 0.62, m.iron, 0.52, 0.9, -0.32, { parent: deck, seg: 8 });
    ctx.torus(0.15, 0.035, m.iron, 0.52, 1.2, -0.32, { parent: deck, rot: [Math.PI / 2, 0, 0], seg: 10 });
    ctx.box(0.46, 0.34, 0.4, surf.timber ?? m.wood, -0.56, 0.37, 0.34, { parent: deck, rot: [0, 0.25, 0] });
    ctx.box(0.48, 0.05, 0.1, m.brass, -0.56, 0.42, 0.34, { parent: deck, rot: [0, 0.25, 0], cast: false });
    ctx.torus(0.2, 0.055, m.clothCream, -0.22, 0.25, -0.42, { parent: deck, rot: [Math.PI / 2, 0, 0.2], seg: 12 });
    ctx.torus(0.13, 0.05, m.clothCream, -0.22, 0.31, -0.42, { parent: deck, rot: [Math.PI / 2, 0, -0.1], seg: 12 });
    ctx.box(0.62, 0.06, 0.46, m.cloth, -0.1, 0.245, 0.56, { parent: deck, rot: [0, -0.2, 0] });
    ctx.cyl(0.035, 0.045, 1.2, m.iron, 0.96, 0.8, 0.5, { parent: deck, seg: 6 });
    ctx.sphere(0.1, m.lamp, 0.96, 1.46, 0.5, { parent: deck, seg: 8, cast: false });
    ctx.cyl(0.12, 0.05, 0.08, m.iron, 0.96, 1.57, 0.5, { parent: deck, seg: 8, cast: false });
    paint(4.2, -1.6, 1.35, 1.0, 0xffbe76, 0.14, { lift: 0.0095 });
    life.steam(4.72, 1.35, -1.92, { count: 4, color: 0xdcf1ee, opacity: 0.14, height: 1.8, size: 0.22, spread: 0.3, life: 3.4 });
    life.animate((t) => {
      deck.position.y = Math.sin(t * 0.95) * 0.025;
      deck.rotation.z = Math.sin(t * 0.8) * 0.026;
      deck.rotation.x = Math.cos(t * 0.66) * 0.018;
    });
  }

  // A moored skiff beside the west boardwalk, rope to a bollard.
  {
    const g = life.group('Ward moored skiff', ctx.root);
    g.position.set(-12.2, 0.03, 2.35);
    g.userData.noBlocker = true;
    ctx.sphere(0.9, surf.timber ?? m.woodDark, 0, 0.12, 0, { parent: g, scale: [1.75, 0.34, 0.62], seg: 16 });
    ctx.sphere(0.72, m.wood, 0, 0.2, 0.04, { parent: g, scale: [1.66, 0.22, 0.5], seg: 14 });
    ctx.torus(0.62, 0.07, m.brass, 0, 0.2, 0, { parent: g, rot: [Math.PI / 2, 0, 0], scale: [1.5, 1, 0.6], seg: 16, cast: false });
    ctx.box(1.25, 0.06, 0.42, surf.timber ?? m.wood, -0.05, 0.28, 0, { parent: g });
    ctx.tube([[0.55, 0.24, -0.2], [1.25, 0.34, -0.32], [1.72, 0.5, -0.34], [1.88, 0.74, -0.3], [1.7, 0.92, -0.26]], 0.055, m.woodDark, { parent: g, segments: 18 });
    ctx.beam([-0.7, 0.36, 0.34], [0.9, 0.38, 0.28], 0.03, 0.03, m.wood, { parent: g, seg: 6 });
    ctx.sphere(0.19, m.wood, -0.82, 0.36, 0.34, { parent: g, scale: [1.2, 0.24, 0.7], seg: 8 });
    ctx.tube([[0.9, 0.28, -0.2], [1.35, 0.4, -0.5], [2.0, 0.62, -0.82]], 0.022, m.clothCream, { parent: g, segments: 12 });
    ctx.cyl(0.05, 0.07, 0.9, m.iron, 2.0, 0.45, -0.82, { parent: g, seg: 6 });
    ctx.sphere(0.08, m.brass, 2.0, 0.92, -0.82, { parent: g, seg: 6 });
    ctx.cyl(0.025, 0.03, 0.55, m.iron, -0.72, 0.56, -0.2, { parent: g, seg: 5 });
    ctx.sphere(0.085, m.lamp, -0.72, 0.86, -0.2, { parent: g, seg: 7, cast: false });
    ctx.cyl(0.1, 0.035, 0.06, m.iron, -0.72, 0.95, -0.2, { parent: g, seg: 7, cast: false });
    paint(-12.2, 2.35, 1.15, 0.85, 0xffbe76, 0.13, { lift: 0.0095 });
    life.animate((t) => {
      g.position.y = 0.03 + Math.sin(t * 1.15) * 0.02;
      g.rotation.z = Math.sin(t * 0.9) * 0.035;
      g.rotation.x = Math.cos(t * 0.78) * 0.025;
    });
  }

  // A duck family paddling the south gutter between the lotus rafts.
  {
    const g = life.group('Ward duck family', ctx.root);
    g.userData.noBlocker = true;
    const bodyMat = life.mat(0x8a6a4a, { roughness: 0.8, flat: false });
    const headMat = life.mat(0x3f6e58, { roughness: 0.6, flat: false, metalness: 0.2 });
    const beakMat = life.mat(0xf2a23c, { roughness: 0.5, flat: false });
    const duck = (x, z, s, drake, ph) => {
      const d = ctx.group('Duck', x, WATER_Y + 0.01, z, g);
      d.scale.setScalar(s);
      ctx.sphere(0.22, bodyMat, 0, 0.1, 0, { parent: d, seg: 10, scale: [1.35, 0.72, 0.82] });
      ctx.sphere(0.13, drake ? headMat : bodyMat, 0.26, 0.27, 0, { parent: d, seg: 9, scale: [1, 1.05, 0.9] });
      ctx.cone(0.05, 0.14, beakMat, 0.4, 0.25, 0, { parent: d, seg: 6, rot: [0, 0, -Math.PI / 2] });
      ctx.cone(0.1, 0.28, bodyMat, -0.34, 0.17, 0, { parent: d, seg: 6, rot: [0, 0, Math.PI / 2 + 0.5] });
      ctx.sphere(0.026, m.iron, 0.32, 0.31, 0.09, { parent: d, seg: 6 });
      ctx.sphere(0.026, m.iron, 0.32, 0.31, -0.09, { parent: d, seg: 6 });
      return { d, x, z, ph };
    };
    const ducks = [duck(6.7, 8.05, 1.0, true, 0.2), duck(7.35, 8.24, 0.72, false, 1.4), duck(7.86, 8.02, 0.68, false, 2.6)];
    life.animate((t) => {
      for (const k of ducks) {
        k.d.position.x = k.x + Math.sin(t * 0.28 + k.ph) * 0.45;
        k.d.position.z = k.z + Math.cos(t * 0.22 + k.ph) * 0.16;
        k.d.position.y = WATER_Y + 0.012 + Math.sin(t * 1.7 + k.ph) * 0.014;
        k.d.rotation.z = Math.sin(t * 1.25 + k.ph) * 0.05;
        k.d.rotation.y = Math.cos(t * 0.28 + k.ph) * 0.25;
      }
    });
  }

  // Rising bubbles over the cafe, the pontoon and the nearest rafts.
  {
    const bubbleGeo = new THREE.SphereGeometry(1, 6, 4);
    const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xd6f4f0, transparent: true, opacity: 0.62, depthWrite: false });
    const spots = [];
    const cols = [[11.8, 0.15, 1.4, 0.9], [4.2, -1.6, 1.5, 1.0], [-13.8, 1.2, 1.1, 0.7], [13.0, 1.9, 1.2, 0.7], [-8.4, 2.0, 1.0, 0.6]];
    for (const [cx, cz, rx, rz] of cols) for (let i = 0; i < 7; i += 1) {
      spots.push({ cx: cx + (rand() - 0.5) * rx * 2, cz: cz + (rand() - 0.5) * rz * 2, r: 0.028 + rand() * 0.045, sp: 0.14 + rand() * 0.16, ph: rand(), wob: rand() * TAU });
    }
    const inst = new THREE.InstancedMesh(bubbleGeo, bubbleMat, spots.length);
    inst.frustumCulled = false; inst.castShadow = false; inst.receiveShadow = false; inst.renderOrder = 2;
    inst.userData.noBlocker = true;
    ctx.root.add(inst);
    const bd = new THREE.Object3D();
    life.animate((t) => {
      spots.forEach((b, i) => {
        const k = ((t * b.sp + b.ph) % 1 + 1) % 1;
        bd.position.set(b.cx + Math.sin(t * 1.3 + b.wob) * 0.07 * k, WATER_Y + 0.02 + k * 0.55, b.cz + Math.cos(t * 1.1 + b.wob) * 0.05 * k);
        const s = b.r * (0.5 + k * 0.9) * (k > 0.9 ? (1 - k) * 10 : 1);
        bd.scale.setScalar(Math.max(0.001, s));
        bd.updateMatrix();
        inst.setMatrixAt(i, bd.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
    });
  }

  // Dragonflies skimming the open water.
  life.butterflies({ box: { minX: -15, maxX: 14, minZ: -1.4, maxZ: 2.2 }, count: 7, colors: [0x9be8df, 0x6fd0d8, 0xffd98a], y: 0.78, scale: 0.62, radius: 1.7, exclude: (x, z) => Math.hypot(x - 11.8, z - 0.15) < 0.9 });
  life.glows(11.8, 0.2, { count: 8, color: 0xffd08a, rx: 2.4, rz: 1.6, y: 0.5, h: 1.4, size: 0.045, opacity: 0.7 });
  life.glows(4.2, -1.6, { count: 8, color: 0x9cf5ee, rx: 2.6, rz: 1.6, y: 0.4, h: 1.5, size: 0.045, opacity: 0.7 });
}
