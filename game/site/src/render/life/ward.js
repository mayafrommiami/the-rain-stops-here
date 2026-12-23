// The Drowned Ward: rain on a flooded viaduct.
// Layers, back to front: drowned ruin silhouettes and mist bands behind the
// arches; lily-pad rafts with lotus, floating teacups, cattail beds, ripple
// rings and fish schools on the flood; garland lanterns, hanging creepers,
// ivy and wisteria on the arcade and its pillars; wet puddles on the boards.
import { commonLife } from './common.js';

export default function dress(life) {
  const { m, rand, ctx, THREE } = life;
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

  // ---- 1. Water paint: depth, shallows, mist, glow pools -------------------
  // Big soft depth shapes read as deeper channel shelves under the flood.
  paint(-11.5, -2.6, 7.5, 2.3, 0x0c2b36, 0.34, { lift: 0.002 });
  paint(6.5, -3.0, 8.0, 2.4, 0x0c2b36, 0.32, { lift: 0.002 });
  paint(-8.0, 8.9, 6.0, 1.5, 0x0c2b36, 0.3, { lift: 0.002 });
  paint(7.0, 8.9, 5.5, 1.5, 0x0c2b36, 0.3, { lift: 0.002 });
  // Luminous turquoise shallows near the rafts and piers.
  for (const [x, z, rx, rz] of [[-13.6, 1.4, 3.2, 1.1], [-2.0, 1.0, 3.0, 1.0], [3.8, 2.0, 2.8, 0.9], [13.0, 1.9, 3.0, 1.0], [10.6, 8.6, 3.4, 0.9], [-11.6, 8.8, 3.0, 0.9]]) {
    paint(x, z, rx, rz, 0x4fa8a4, 0.22, { lift: 0.005 });
    paint(x, z, rx * 0.55, rz * 0.55, 0x7fd0c4, 0.16, { lift: 0.006 });
  }
  // Fog banks lying on the water (Rain World depth layers).
  for (const [x, z, rx, rz, c, o] of [[-2, -5.6, 19, 2.4, 0xd4ece6, 0.09], [-10, -1.4, 9, 2.0, 0xcfe9e4, 0.08], [9, -0.6, 10, 2.2, 0xcfe9e4, 0.08], [-3, 8.4, 9, 1.5, 0xb8ded9, 0.07], [10, 9.6, 7, 1.3, 0xb8ded9, 0.07]]) {
    paint(x, z, rx, rz, c, o, { lift: 0.008 });
  }
  // Warm light pools cast by the garland lanterns (flat, under the lamps).
  const garlandNorth = [-15.3, -9.7, -4.1, 1.5, 7.1, 12.7];
  const garlandSouth = [[-12.6, -7.4], [11.0, 16.2]];
  for (let i = 0; i < garlandNorth.length - 1; i += 1) {
    paint((garlandNorth[i] + garlandNorth[i + 1]) / 2, 2.95, 1.9, 0.95, 0xffb670, 0.16, { lift: 0.009 });
  }
  for (const [a, b] of garlandSouth) paint((a + b) / 2, 7.3, 1.9, 1.0, 0xffb670, 0.14, { lift: 0.009 });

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
    // Two or three soft lit windows deep in the flood.
    for (let i = 0; i < 3; i += 1) {
      if (rand() < 0.72) ctx.box(0.3, 0.44, 0.06, warmDot, -w * 0.28 + i * w * 0.28, h * 0.52, 0.29, { parent: g, cast: false, receive: false });
    }
    // A little creeper spilling over the roof edge.
    for (let i = 0; i < 3; i += 1) {
      ctx.leaf(x - w * 0.3 + i * w * 0.3 + (rand() - 0.5) * 0.3, h + cw * 0.55, z + 0.5, i % 2 ? m.leaf : m.moss, 0.5 + rand() * 0.25, [1.1 + rand() * 0.5, rand() * TAU, 0.3], g);
    }
  }

  // ---- 3. Fish schools (tiny silver swirls under the surface) --------------
  const fishMats = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, depthWrite: false, fog: false });
  const fishGeo = new THREE.IcosahedronGeometry(1, 0);
  const schools = [];
  for (const [cx, cz, n, R, dir] of [[-12.6, -2.3, 22, 1.35, 1], [13.4, -2.8, 20, 1.2, -1]]) {
    const inst = new THREE.InstancedMesh(fishGeo, fishMats, n);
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
  const pads = [];
  const blossoms = [];
  const rafts = [
    [-13.9, 1.25, 6], [-8.6, 2.05, 5], [-2.2, 0.9, 6], [3.6, 2.05, 5], [8.4, 1.0, 5], [13.2, 1.9, 6], [-16.6, 2.3, 4],
    [0.7, -1.15, 5], [-4.8, 8.7, 6], [2.8, 8.8, 5], [11.2, 8.75, 6], [14.6, 8.1, 4], [-13.4, 8.85, 5], [18.6, 8.3, 4], [-17.2, 9.5, 4],
  ];
  for (const [cx, cz, n] of rafts) {
    paint(cx, cz, 1.05, 0.68, 0x08222c, 0.38, { lift: 0.003 });
    for (let i = 0; i < n; i += 1) {
      const a = rand() * 6.283, r = Math.sqrt(rand()) * 0.64;
      pads.push({ x: cx + Math.cos(a) * r * 1.3, z: cz + Math.sin(a) * r * 0.7, r: 0.16 + rand() * 0.15, rot: rand() * 6.283, color: rand() < 0.45 ? 0x4f8a4f : rand() < 0.5 ? 0x6fa25a : 0x3f7a52 });
    }
    blossoms.push({ x: cx + (rand() - 0.5) * 0.5, z: cz + (rand() - 0.5) * 0.28, s: 0.85 + rand() * 0.45, open: rand() < 0.78 });
  }
  // A few stragglers between rafts.
  for (let i = 0; i < 10; i += 1) {
    const x = -17 + rand() * 34;
    const z = rand() < 0.62 ? 0.4 + rand() * 2.2 : 7.7 + rand() * 1.2;
    if (x > 15.9 && z > 6.4) continue;
    pads.push({ x, z, r: 0.13 + rand() * 0.1, rot: rand() * 6.283, color: 0x5a9455 });
  }
  // Instanced pads.
  const padGeo = new THREE.CircleGeometry(1, 14);
  const padMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, flatShading: false });
  const padInst = new THREE.InstancedMesh(padGeo, padMat, pads.length);
  padInst.castShadow = false; padInst.receiveShadow = false; padInst.frustumCulled = false;
  const d0 = new THREE.Object3D();
  const c0 = new THREE.Color();
  pads.forEach((p, i) => {
    d0.position.set(p.x, WATER_Y + 0.006, p.z);
    d0.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.05, 0, p.rot);
    d0.scale.set(p.r, p.r * 0.86, 1);
    d0.updateMatrix();
    padInst.setMatrixAt(i, d0.matrix);
    padInst.setColorAt(i, c0.setHex(p.color).offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.05));
  });
  padInst.instanceColor.needsUpdate = true;
  ctx.root.add(padInst);

  // Instanced lotus: outer petals, inner petals, seed heart, buds.
  const open = blossoms.filter((b) => b.open);
  const buds = blossoms.filter((b) => !b.open);
  const petalGeo = new THREE.IcosahedronGeometry(1, 1);
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, flatShading: true, emissive: 0x2a1420, emissiveIntensity: 0.25 });
  const outer = new THREE.InstancedMesh(petalGeo, petalMat, open.length * 6);
  const inner = new THREE.InstancedMesh(petalGeo, petalMat, open.length * 5);
  const hearts = new THREE.InstancedMesh(petalGeo, petalMat, open.length);
  const budInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6), petalMat, Math.max(1, buds.length));
  for (const inst of [outer, inner, hearts, budInst]) { inst.castShadow = false; inst.receiveShadow = false; inst.frustumCulled = false; ctx.root.add(inst); }
  let oi = 0, ii = 0, hi = 0, bi = 0;
  open.forEach((b) => {
    const rad = 0.13 * b.s;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + rand() * 0.2;
      d0.position.set(b.x + Math.cos(a) * rad * 0.72, WATER_Y + 0.04, b.z + Math.sin(a) * rad * 0.72);
      d0.rotation.set(0.32, -a, 0);
      d0.scale.set(0.05 * b.s, 0.02 * b.s, 0.115 * b.s);
      d0.updateMatrix(); outer.setMatrixAt(oi, d0.matrix);
      outer.setColorAt(oi, c0.setHex(i % 2 ? 0xffc6d8 : 0xffe0e8));
      oi += 1;
    }
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      d0.position.set(b.x + Math.cos(a) * rad * 0.42, WATER_Y + 0.06, b.z + Math.sin(a) * rad * 0.42);
      d0.rotation.set(0.6, -a, 0);
      d0.scale.set(0.04 * b.s, 0.022 * b.s, 0.09 * b.s);
      d0.updateMatrix(); inner.setMatrixAt(ii, d0.matrix);
      inner.setColorAt(ii, c0.setHex(0xfff0c8));
      ii += 1;
    }
    d0.position.set(b.x, WATER_Y + 0.075, b.z);
    d0.rotation.set(0, 0, 0);
    d0.scale.set(0.045 * b.s, 0.035 * b.s, 0.045 * b.s);
    d0.updateMatrix(); hearts.setMatrixAt(hi, d0.matrix);
    hearts.setColorAt(hi, c0.setHex(0xffcf60));
    hi += 1;
  });
  buds.forEach((b) => {
    d0.position.set(b.x, WATER_Y + 0.07, b.z);
    d0.rotation.set(0.12, rand() * 3, 0.08);
    d0.scale.set(0.06 * b.s, 0.2 * b.s, 0.06 * b.s);
    d0.updateMatrix(); budInst.setMatrixAt(bi, d0.matrix);
    budInst.setColorAt(bi, c0.setHex(0xffb6cc));
    bi += 1;
  });
  budInst.count = bi;
  for (const inst of [outer, inner, hearts, budInst]) { inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; }

  // Floating teacups (a wink at the drowned cafe tables).
  const floaters = [];
  const cupCream = life.mat(0xf2e4c8, { roughness: 0.5, flat: false });
  const teaMat = life.mat(0xb9702e, { roughness: 0.3, flat: false, emissive: 0x3a1c06, emissiveIntensity: 0.3 });
  const cupSpots = [
    [-12.3, 0.75, 0xd08a78], [-9.4, 1.5, 0x9ac8c0], [2.1, 1.2, 0xf2e4c8], [10.4, 0.5, 0xd08a78], [5.4, 8.15, 0x9ac8c0], [12.4, 8.35, 0xf2e4c8], [-5.8, 8.15, 0xd08a78],
  ];
  for (const [x, z, col] of cupSpots) {
    const g = ctx.group('Floating teacup', x, WATER_Y + 0.004, z);
    const cupMat = life.mat(col, { roughness: 0.45, flat: false });
    const saucer = ctx.cyl(0.15, 0.165, 0.022, cupMat, 0, 0.011, 0, { parent: g, seg: 12, cast: false });
    ctx.cyl(0.085, 0.06, 0.095, cupMat, 0, 0.07, 0, { parent: g, seg: 10, cast: false });
    ctx.circle(0.068, teaMat, 0, 0.121, 0, { parent: g, rot: [-Math.PI / 2, 0, 0], seg: 10 });
    ctx.torus(0.036, 0.012, cupMat, 0.095, 0.076, 0, { parent: g, rot: [0, 0, 0], seg: 8 });
    saucer.castShadow = false;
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
  const stalks = [];
  const bedAt = (x, z) => {
    if (!tallOK(x, z)) return;
    if (x > 15.9 && z > 2.0 && z < 6.9) return; // mail-skiff pier
    if (x < -15.0 && z > 3.6 && z < 6.5) return; // lift
    const n = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i += 1) {
      const a = rand() * 6.283, r = rand() * 0.26;
      stalks.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.6, h: 0.85 + rand() * 0.75, lx: (rand() - 0.5) * 0.2, lz: (rand() - 0.5) * 0.14, head: rand() < 0.72, blade: rand() < 0.6 });
    }
  };
  for (let x = -16.4; x <= 15.6; x += 1.55) bedAt(x + (rand() - 0.5) * 0.5, 2.42 + rand() * 0.24);
  for (let x = -12.8; x <= 4.4; x += 1.7) bedAt(x + (rand() - 0.5) * 0.5, 7.6 + rand() * 0.2);
  for (let x = 9.5; x <= 15.6; x += 1.9) bedAt(x + (rand() - 0.5) * 0.4, 7.6 + rand() * 0.2);
  bedAt(-16.2, 1.1); bedAt(16.6, 1.0); bedAt(-15.6, 2.7); bedAt(15.4, 2.65);
  if (stalks.length) {
    const stemMat = life.mat(0x5f8448, { roughness: 0.85, flat: false });
    const headMat = life.mat(0x7a4a30, { roughness: 0.8, flat: false });
    const leafMat = life.mat(0x6a9a55, { roughness: 0.85, flat: false });
    const stemGeo = new THREE.CylinderGeometry(0.016, 0.024, 1, 5);
    stemGeo.translate(0, 0.5, 0);
    const headGeo = new THREE.CylinderGeometry(0.04, 0.046, 0.22, 6);
    const bladeGeo = new THREE.ConeGeometry(0.05, 1, 3);
    bladeGeo.translate(0, 0.5, 0);
    const stems = new THREE.InstancedMesh(stemGeo, stemMat, stalks.length);
    const heads = new THREE.InstancedMesh(headGeo, headMat, stalks.length);
    const blades = new THREE.InstancedMesh(bladeGeo, leafMat, stalks.length);
    for (const inst of [stems, heads, blades]) { inst.castShadow = false; inst.frustumCulled = false; ctx.root.add(inst); }
    let hi = 0, bi = 0;
    stalks.forEach((s, i) => {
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
    for (const inst of [stems, heads, blades]) inst.instanceMatrix.needsUpdate = true;
  }

  // ---- 6. Ripple rings on water and deck puddles (one instanced mesh) ------
  const ripples = [];
  for (let i = 0; i < 34; i += 1) {
    const x = -19 + rand() * 38;
    const z = rand() < 0.62 ? (-4.4 + rand() * 7.0) : (7.58 + rand() * 2.8);
    if (x > 15.9 && z > 2.0 && z < 7.0) continue;
    ripples.push({ x, y: 0.052, z, r: 0.34 + rand() * 0.5, ph: rand(), sp: 0.32 + rand() * 0.28 });
  }
  const deckPuddles = [[-12.4, 4.2, 0.62, 0.32], [-8.6, 5.9, 0.55, 0.28], [-7.0, 3.98, 0.6, 0.3], [8.7, 4.0, 0.62, 0.3], [10.8, 5.9, 0.5, 0.26], [13.8, 4.3, 0.58, 0.3], [17.7, 5.65, 0.5, 0.3]];
  for (const [x, z, rx, rz] of deckPuddles) {
    paint(x, z, rx, rz, 0x11333d, 0.42, { y: DECK_Y, lift: 0.012 });
    paint(x, z, rx * 0.72, rz * 0.66, 0x4f9a98, 0.28, { y: DECK_Y, lift: 0.014 });
    ripples.push({ x, y: DECK_Y + 0.02, z, r: 0.3 + rand() * 0.12, ph: rand(), sp: 0.24 + rand() * 0.1 });
    ripples.push({ x: x + (rand() - 0.5) * 0.3, y: DECK_Y + 0.02, z: z + (rand() - 0.5) * 0.12, r: 0.2 + rand() * 0.08, ph: rand(), sp: 0.2 + rand() * 0.1 });
  }
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const rippleGeo = new THREE.TorusGeometry(1, 0.028, 4, 20);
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
      rippleInst.setColorAt(i, rcol.setRGB(0.58 * a, 0.9 * a, 0.86 * a));
    }
    rippleInst.instanceMatrix.needsUpdate = true;
    rippleInst.instanceColor.needsUpdate = true;
  });

  // Thin foam arcs hugging the arcade's water line.
  const foamMat = new THREE.MeshBasicMaterial({ color: 0xcfece6, transparent: true, opacity: 0.3, depthWrite: false });
  const foamGeo = new THREE.TorusGeometry(1, 0.035, 4, 14, Math.PI);
  const foamSpots = [];
  for (let x = -16.6; x <= -0.6; x += 1.55) foamSpots.push([x + (rand() - 0.5) * 0.4, 3.69, 0.45 + rand() * 0.22, 0]);
  for (let x = 5.4; x <= 16.0; x += 1.55) foamSpots.push([x + (rand() - 0.5) * 0.4, 3.69, 0.42 + rand() * 0.2, 0]);
  for (let x = -16.6; x <= -0.6; x += 1.7) foamSpots.push([x + (rand() - 0.5) * 0.4, 6.32, 0.42 + rand() * 0.2, Math.PI]);
  for (let x = 5.4; x <= 16.0; x += 1.7) foamSpots.push([x + (rand() - 0.5) * 0.4, 6.32, 0.42 + rand() * 0.2, Math.PI]);
  const foamInst = new THREE.InstancedMesh(foamGeo, foamMat, foamSpots.length);
  foamInst.castShadow = false; foamInst.receiveShadow = false; foamInst.frustumCulled = false;
  foamSpots.forEach(([x, z, s, rot], i) => {
    d0.position.set(x, WATER_Y + 0.006, z);
    d0.rotation.set(-Math.PI / 2, 0, rot);
    d0.scale.set(s * 1.3, s * 0.42, 1);
    d0.updateMatrix();
    foamInst.setMatrixAt(i, d0.matrix);
  });
  foamInst.instanceMatrix.needsUpdate = true;
  ctx.root.add(foamInst);

  // ---- 7. Lantern garlands over the water ----------------------------------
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
  for (const x of garlandNorth) postAt(x, 2.5);
  for (let i = 0; i < garlandNorth.length - 1; i += 1) {
    spanGarland(garlandNorth[i], garlandNorth[i + 1], 2.5, 2.72, 0.3, i === 1 || i === 3, i % 2 ? 0xffc884 : 0xffb670);
  }
  for (const [a, b] of garlandSouth) {
    postAt(a, 7.62); postAt(b, 7.62);
    spanGarland(a, b, 7.62, 2.72, 0.3, a < 0, 0xffbe78);
  }

  // ---- 8. Creepers hanging from the arcade edges ---------------------------
  const creeperX = [-15.2, -12.6, -10.4, -6.4, -0.9, 0.4, 5.6, 11.2, 13.9, 15.6, -14.0, 9.6, 12.2, 2.4];
  creeperX.forEach((x, idx) => {
    const sideZ = idx % 2 === 0 ? 3.735 : 6.265;
    const hang = 0.34 + rand() * 0.26;
    ctx.cyl(0.012, 0.012, hang, life.mat(0x3f6a44, { roughness: 0.9, flat: false }), x, DECK_Y - hang / 2 + 0.01, sideZ, { seg: 4, cast: false });
    const n = 3 + Math.floor(rand() * 2);
    for (let k = 0; k < n; k += 1) {
      const yy = DECK_Y - 0.04 - (k / n) * hang;
      ctx.leaf(x + (rand() - 0.5) * 0.12, yy, sideZ + (sideZ < 5 ? -0.05 : 0.05), k % 2 ? m.leaf : m.moss, 0.3 + rand() * 0.16, [Math.PI * 0.82 + rand() * 0.3, rand() * 0.8 - 0.4, (rand() - 0.5) * 0.6]);
    }
    if (rand() < 0.5) {
      // little lilac bells hanging with the creeper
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

  // ---- 10. Sparse ivy tufts on the pier posts and lift foot -----------------
  for (const [x, z] of [[16.3, 2.7], [18.9, 2.7], [16.3, 6.4], [18.9, 6.4], [-15.25, 4.15]]) {
    ctx.leaf(x + (rand() - 0.5) * 0.2, DECK_Y + 0.02, z + (rand() - 0.5) * 0.2, m.moss, 0.26 + rand() * 0.1, [0.9, rand() * 6.283, 0.5]);
  }

  // ---- 11. Shared ground-cover + air pass ----------------------------------
  commonLife(life, {
    walkY: DECK_Y, groundY: WATER_Y,
    petals: [
      { x: -12.5, z: 0.9, r: 1.8, n: 12, colors: [0xffd6e2, 0xfff0d0, 0xf6b8cc], y: WATER_Y, size: 0.06, exclude: (x, z) => false },
      { x: 2.5, z: 1.2, r: 1.9, n: 12, colors: [0xffd6e2, 0xfff0d0], y: WATER_Y, size: 0.06, exclude: (x, z) => false },
      { x: 11.0, z: 8.6, r: 1.8, n: 10, colors: [0xffd6e2, 0xfff0d0], y: WATER_Y, size: 0.06, exclude: (x, z) => false },
      { x: -7.0, z: 8.7, r: 1.6, n: 9, colors: [0xffd6e2, 0xfff0d0], y: WATER_Y, size: 0.06, exclude: (x, z) => false },
      { x: -9.0, z: 4.9, r: 3.0, n: 8, colors: [0xffe3ee, 0xd9f0e4], y: DECK_Y, size: 0.055, exclude: (x, z) => life.inWalk(x, z, -0.3) },
      { x: 10.0, z: 5.0, r: 3.2, n: 8, colors: [0xffe3ee, 0xd9f0e4], y: DECK_Y, size: 0.055, exclude: (x, z) => life.inWalk(x, z, -0.3) },
    ],
    pebbles: [{ x: -14.8, z: 5.6, r: 0.6, n: 3, y: DECK_Y, color: 0x7a8f8c }],
    air: {
      clouds: { n: 4, opacity: 0.15, size: 8.5, speed: 0.5, y: WATER_Y + 0.03, area: { minX: -26, maxX: 26, minZ: -9, maxZ: 14 } },
      butterflies: { box: { minX: -15, maxX: 15, minZ: 0.5, maxZ: 9.2 }, n: 6, colors: [0xb9f3ff, 0xd9ffe6, 0xffe9b0], y: 1.15, scale: 0.9 },
      drifters: { box: { minX: -20, maxX: 20, minZ: -4, maxZ: 11 }, n: 18, colors: [0xa8e6e0, 0xffe3c8, 0xcfe9ff, 0xffd0dc], y: WATER_Y + 0.4, h: 3.8, size: 0.07, speed: 0.7, fall: 0.16, wind: 1.4 },
      birds: { n: 2, z: -11.5, y: 8.2, color: 0x162433, speed: 0.9, scale: 1.2, span: 30 },
      glows: [
        { x: -6.9, z: 2.6, n: 12, color: 0x9cf5ee, rx: 5, rz: 0.9, y: 0.3, h: 1.2, size: 0.045 },
        { x: 9.5, z: 2.7, n: 10, color: 0xffd08a, rx: 4, rz: 0.8, y: 1.2, h: 1.4, size: 0.045, opacity: 0.75 },
        { x: 2.0, z: 8.9, n: 10, color: 0x9cf5ee, rx: 5, rz: 0.9, y: 0.3, h: 1.2, size: 0.045 },
        { x: -10.0, z: 7.9, n: 10, color: 0xffd08a, rx: 3, rz: 0.8, y: 1.3, h: 1.3, size: 0.045, opacity: 0.75 },
      ],
    },
  });
}
