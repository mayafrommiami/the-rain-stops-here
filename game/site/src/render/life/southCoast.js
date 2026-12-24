// Ember Coast: a basalt rookery under a green sea.
// Layers: warm sun halos and teal ice cliffs on the horizon; sea stacks, kelp
// beds, sun-glitter, foam arcs and a striped beacon offshore; a shore washed
// with rust lichen, tide pools with glowing rims, driftwood, vent steam and
// embers; wind-swept shore grass and two rows of crest-coloured little
// gulls flanking the landing lane.
//
// Placement note: open-world carves a swath around each connection line and
// hides any mesh whose bounding-box centre falls inside it. Here the Ember
// Coast Descent runs along local x = 0 (z -71..4.2, half-width 2.3) and the
// Old Shore Path joins at local z = 2.0, x -14.4..-10.6 (half-width 2.2), so
// every batch and prop below is tested against those two lanes (carved()).
import { commonLife } from './common.js';

const TAU = Math.PI * 2;

export default function dress(life) {
  const { m, rand, ctx, THREE } = life;
  const surf = (ctx._surfaces && ctx._surfaces[life.id]) || {};
  const SEA_Y = 0.04;      // decal level over the sea plane (y 0.02)
  const SHORE_Y = 0.39;    // top of the basalt shore
  const anchors = Object.values(ctx.anchors || {});
  const nearAnchor = (x, z, pad = 0.3) => anchors.some((a) => Math.hypot(x - a.position.x, z - a.position.z) < (a.radius ?? 1.7) + pad);
  const tallOK = (x, z, pad = 0.35) => !life.inWalk(x, z, pad) && !nearAnchor(x, z);

  // Mirror of open-world carveConnectorSwaths for this district.
  const CORR = [
    { ax: 0, az: -71, bx: 0, bz: 4.2, half: 2.3 },
    { ax: -14.4, az: 2.0, bx: -10.6, bz: 2.0, half: 2.2 },
  ];
  const segDist = (px, pz, c) => {
    const vx = c.bx - c.ax, vz = c.bz - c.az;
    const t = Math.max(0, Math.min(1, ((px - c.ax) * vx + (pz - c.az) * vz) / (vx * vx + vz * vz || 1)));
    return Math.hypot(px - (c.ax + vx * t), pz - (c.az + vz * t));
  };
  const carved = (cx, cz, sx, sz) => CORR.some((c) => segDist(cx, cz, c) <= c.half + Math.min(4, Math.max(sx, sz) * 0.43));
  const clearOfCarve = (x, z, r) => !carved(x, z, r * 2, r * 2);
  const rootAdd = (mesh) => { ctx.root.add(mesh); return mesh; };
  const flatMat = (color, opacity, extra = {}) => life.mat(color, {
    opacity, flat: false, roughness: 1, polygonOffset: true, depthWrite: false, ...extra,
  });
  const paint = (x, z, rx, rz, color, opacity, opts = {}) => life.disc(
    x, (opts.y ?? SHORE_Y) + (opts.lift ?? 0.012), z, rx, rz, flatMat(color, opacity, opts.mat ?? {}),
    { rot: opts.rot ?? 0, receive: false, renderOrder: 1 },
  );

  // ---- 1. Horizon: sun halos, ice cliffs, mist ------------------------------
  // The coast camera looks down at the shore, so only a narrow band of sea
  // shows above it: keep the horizon pieces at z -8..-11 where they peek over
  // the glacier shelf and the shore lip.
  life.halo(-7.6, 2.6, -10.9, 3.4, { color: 0xffb27a, opacity: 0.32, glow: 0.75 });
  life.halo(-7.6, 2.6, -10.8, 1.7, { color: 0xffd9a8, opacity: 0.4, glow: 0.95 });
  life.halo(8.8, 2.5, -11.2, 2.8, { color: 0xff9fb8, opacity: 0.22, glow: 0.55 });
  const cliffMat = life.mat(0x74c6b8, { roughness: 0.5, flat: true, emissive: 0x1a4a48, emissiveIntensity: 0.5 });
  const cliffTop = life.mat(0xc8f2e6, { roughness: 0.5, flat: true, emissive: 0x2a5a56, emissiveIntensity: 0.45 });
  const iceCliffs = [[-21.2, -8.6, 6.5, 2.4], [18.6, -8.8, 7.0, 2.8], [24.4, -9.4, 6.0, 3.0], [-13.0, -11.0, 9.0, 3.2], [12.6, -11.4, 10.0, 3.4]];
  for (const [x, z, w, h] of iceCliffs) {
    const g = ctx.group('Ice cliff backdrop', x, 0.02, z);
    ctx.box(w, h, 2.4, cliffMat, 0, h / 2, 0, { parent: g, cast: false, receive: false });
    ctx.box(w * 0.94, 0.22, 2.1, cliffTop, 0, h + 0.06, 0, { parent: g, cast: false, receive: false });
    for (let i = 0; i < 4; i += 1) {
      const sx = -w * 0.36 + i * w * 0.24 + (rand() - 0.5) * 0.4;
      ctx.cone(0.5 + rand() * 0.36, 1.1 + rand() * 1.0, i % 2 ? cliffMat : cliffTop, sx, h + 0.55 + (i % 2) * 0.2, (rand() - 0.5) * 0.5, { parent: g, seg: 5, rot: [(rand() - 0.5) * 0.16, rand() * TAU, (rand() - 0.5) * 0.16], cast: false });
    }
    for (let i = 0; i < 2; i += 1) ctx.box(w * 0.5, 0.1, 0.08, cliffTop, (rand() - 0.5) * w * 0.5, h * (0.45 + rand() * 0.35), 1.22, { parent: g, cast: false, receive: false });
  }
  // Stripe-banded coast beacon on the east headland (just outside the walk band).
  {
    const g = ctx.group('Coast beacon', 18.9, SHORE_Y - 0.02, -1.15);
    const white = life.mat(0xf0e6d4, { roughness: 0.75, flat: false });
    const band = life.mat(0xc85a3e, { roughness: 0.75, flat: false });
    ctx.cyl(0.36, 0.68, 3.0, white, 0, 1.5, 0, { parent: g, seg: 10 });
    for (const y of [0.6, 1.65, 2.55]) ctx.cyl(0.43 - y * 0.05, 0.5 - y * 0.05, 0.28, band, 0, y, 0, { parent: g, seg: 10, cast: false });
    ctx.cyl(0.56, 0.56, 0.1, m.iron, 0, 3.06, 0, { parent: g, seg: 10 });
    ctx.sphere(0.27, life.mat(0xffe2a8, { emissive: 0xffc870, emissiveIntensity: 1.8, flat: false }), 0, 3.38, 0, { parent: g, seg: 10, cast: false });
    ctx.cone(0.32, 0.46, band, 0, 3.8, 0, { parent: g, seg: 8, cast: false });
    life.halo(18.9, 3.5, -1.05, 0.95, { color: 0xffe0a8, opacity: 0.5, glow: 1.2 });
  }
  // Soft mist banks lying on the sea.
  for (const [x, z, rx, rz, c, o] of [[-12, -6.4, 10, 0.7, 0xcfe8e0, 0.14], [12, -6.6, 10, 0.7, 0xcfe8e0, 0.12], [-9.0, -9.4, 12, 1.0, 0xcfe8e0, 0.1], [10.0, -9.6, 12, 1.0, 0xcfe8e0, 0.1]]) {
    life.disc(x, SEA_Y + 0.012, z, rx, rz, flatMat(c, o), { receive: false, renderOrder: 1 });
  }

  // ---- 2. Sea stacks with foam skirts ---------------------------------------
  const basalt = life.mat(0x26343a, { roughness: 1, flat: true });
  const basaltLit = life.mat(0x3c4a4c, { roughness: 1, flat: true });
  const rust = life.mat(0xc25a2e, { roughness: 0.9, flat: true });
  const foamMat = life.mat(0xe8f6f2, { opacity: 0.5, flat: false, polygonOffset: true, depthWrite: false });
  const stacks = [[-19.6, -6.8, 1.15, 3.0], [-16.4, -7.4, 1.25, 3.8], [17.0, -7.0, 1.1, 3.2], [20.9, -6.4, 0.9, 2.6], [24.0, -7.9, 1.45, 4.2], [-23.2, -7.5, 0.92, 2.4]];
  for (const [x, z, r, h] of stacks) {
    const g = ctx.group('Sea stack', x, 0.02, z);
    ctx.cyl(r * 0.66, r * 1.22, h, basalt, 0, h / 2, 0, { parent: g, seg: 8, rot: [(rand() - 0.5) * 0.08, rand() * 6, (rand() - 0.5) * 0.08] });
    ctx.cyl(r * 0.5, r * 0.72, 0.5, basaltLit, 0.05, h + 0.2, 0, { parent: g, seg: 8, rot: [0, rand() * 6, 0.06] });
    ctx.sphere(r * 0.45, rust, -r * 0.2, h * 0.8, r * 0.6, { parent: g, seg: 6, scale: [1.3, 0.35, 0.8], cast: false });
    ctx.sphere(r * 0.3, m.moss, r * 0.4, h * 0.55, r * 0.7, { parent: g, seg: 6, scale: [1.2, 0.4, 0.9], cast: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 4, 22), foamMat);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.set(r * 1.42, r * 1.3, 1);
    ring.position.set(x, SEA_Y + 0.014, z);
    rootAdd(ring);
  }

  // ---- 3. Kelp beds in the shallows (two instanced batches) -----------------
  const kelpGeo = new THREE.ConeGeometry(0.085, 1, 4);
  kelpGeo.translate(0, 0.5, 0);
  const kelpMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, flatShading: true, emissive: 0x0a2a24, emissiveIntensity: 0.45 });
  const kelpCols = [0x1e5a52, 0x2f7a5a, 0x3f8a62, 0x6aa860, 0x1a4a4c];
  const kelpBatches = [];
  for (const [x0, x1, z0, z1, clumps] of [[-21.5, -4.6, -8.6, -6.0, 9], [4.6, 21.5, -8.8, -6.0, 9]]) {
    const items = [];
    for (let c = 0; c < clumps; c += 1) {
      const cx = x0 + rand() * (x1 - x0), cz = z0 + rand() * (z1 - z0);
      const n = 3 + Math.floor(rand() * 3);
      for (let i = 0; i < n; i += 1) {
        const a = rand() * TAU, r = rand() * 0.4;
        items.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r * 0.6, h: 0.7 + rand() * 0.95, s: 0.75 + rand() * 0.5, rot: rand() * TAU, lx: (rand() - 0.5) * 0.24, lz: (rand() - 0.5) * 0.2, col: kelpCols[Math.floor(rand() * kelpCols.length)] });
      }
    }
    kelpBatches.push(items);
  }
  const kd = new THREE.Object3D();
  const kc = new THREE.Color();
  const kelpMeshes = [];
  for (const items of kelpBatches) {
    const inst = new THREE.InstancedMesh(kelpGeo, kelpMat, items.length);
    inst.castShadow = false; inst.frustumCulled = false;
    items.forEach((it, i) => {
      kd.position.set(it.x, 0.02, it.z);
      kd.rotation.set(it.lz, it.rot, it.lx);
      kd.scale.set(it.s, it.h, it.s);
      kd.updateMatrix();
      inst.setMatrixAt(i, kd.matrix);
      inst.setColorAt(i, kc.setHex(it.col));
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
    rootAdd(inst);
    kelpMeshes.push({ inst, ph: rand() * 6 });
  }
  life.animate((t) => { for (const k of kelpMeshes) k.inst.rotation.x = Math.sin(t * 0.7 + k.ph) * 0.012; });

  // ---- 4. Tide-line foam arcs (four small batches) --------------------------
  const arcGeo = new THREE.TorusGeometry(1, 0.05, 4, 12, Math.PI);
  const foamSpots = [[], [], [], []];
  for (let x = -22; x <= -4.8; x += 1.9) foamSpots[0].push([x + (rand() - 0.5) * 0.6, -5.72, 0.5 + rand() * 0.35, 0]);
  for (let x = 4.8; x <= 22; x += 1.9) foamSpots[1].push([x + (rand() - 0.5) * 0.6, -5.72, 0.5 + rand() * 0.35, 0]);
  for (let x = -22; x <= -4.8; x += 2.1) foamSpots[2].push([x + (rand() - 0.5) * 0.6, 10.9, 0.5 + rand() * 0.3, Math.PI]);
  for (let x = 4.8; x <= 22; x += 2.1) foamSpots[3].push([x + (rand() - 0.5) * 0.6, 10.9, 0.5 + rand() * 0.3, Math.PI]);
  for (const spots of foamSpots) {
    const inst = new THREE.InstancedMesh(arcGeo, foamMat, spots.length);
    inst.castShadow = false; inst.receiveShadow = false; inst.frustumCulled = false;
    spots.forEach(([x, z, s, rot], i) => {
      kd.position.set(x, SEA_Y + 0.016, z);
      kd.rotation.set(-Math.PI / 2, 0, rot);
      kd.scale.set(s * 1.5, s * 0.42, 1);
      kd.updateMatrix();
      inst.setMatrixAt(i, kd.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    rootAdd(inst);
  }

  // ---- 5. Sun glitter path on the water -------------------------------------
  paint(7.4, -7.6, 1.5, 2.5, 0xffc890, 0.16, { y: SEA_Y, lift: 0.006 });
  const glitterItems = [];
  for (let i = 0; i < 20; i += 1) {
    glitterItems.push({ x: 6.2 + rand() * 2.6, z: -9.3 + rand() * 3.1, rx: 0.18 + rand() * 0.3, rz: 0.03 + rand() * 0.03, ph: rand() * 6.28, sp: 0.8 + rand() * 1.2 });
  }
  const glitterMat = new THREE.MeshBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const glitterInst = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 8), glitterMat, glitterItems.length);
  glitterInst.frustumCulled = false; glitterInst.castShadow = false;
  rootAdd(glitterInst);
  const writeGlitter = (t) => {
    glitterItems.forEach((g, i) => {
      const k = 0.55 + 0.45 * Math.sin(t * g.sp + g.ph);
      kd.position.set(g.x, SEA_Y + 0.02, g.z);
      kd.rotation.set(-Math.PI / 2, 0, 0.4);
      kd.scale.set(g.rx * k, g.rz * (0.6 + k * 0.6), 1);
      kd.updateMatrix();
      glitterInst.setMatrixAt(i, kd.matrix);
    });
    glitterInst.instanceMatrix.needsUpdate = true;
  };
  writeGlitter(0);
  life.animate(writeGlitter);

  // ---- 6. Shore paint: rust lichen, wet basalt, gravel trail ----------------
  const lichenCols = [0xa8452a, 0xb85a30, 0x8f4a2a, 0xc0663a, 0x9a5230];
  // Lichen is batched: one instanced mesh per side for the shore (west/east)
  // and two for the far tide lip, so ~75 patches x 3 flecks cost 4 draw calls
  // instead of ~220 separate discs.
  const lichenGeo = new THREE.CircleGeometry(1, 10);
  const lichenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: false, transparent: true, opacity: 0.42, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  const lichenItems = { w: [], e: [], tw: [], te: [] };
  const lichen = (x, z, r) => {
    if (!clearOfCarve(x, z, r * 1.3)) return;
    const bucket = z < -2.5 ? (x < 0 ? lichenItems.tw : lichenItems.te) : (x < 0 ? lichenItems.w : lichenItems.e);
    const put = (px, pz, rx, rz, op) => bucket.push({ x: px, z: pz, rx, rz, rot: rand() * 3.2, col: lichenCols[Math.floor(rand() * lichenCols.length)], op });
    put(x, z, r, r * (0.5 + rand() * 0.5), 0.3 + rand() * 0.2);
    // a couple of satellite flecks so the patch reads as growth, not a dot
    for (let i = 0; i < 2; i += 1) {
      const a = rand() * TAU, d = r * (0.9 + rand() * 0.8);
      put(x + Math.cos(a) * d, z + Math.sin(a) * d * 0.8, r * (0.3 + rand() * 0.3), r * (0.22 + rand() * 0.25), 0.26 + rand() * 0.16);
    }
  };
  // lichen along the north lip, the south lip and scattered over the open floor
  for (let i = 0; i < 18; i += 1) lichen(-17 + rand() * 34, -1.35 + rand() * 0.9, 0.24 + rand() * 0.4);
  for (let i = 0; i < 20; i += 1) lichen(-17 + rand() * 34, 6.9 + rand() * 1.6, 0.24 + rand() * 0.42);
  for (let i = 0; i < 22; i += 1) lichen((i % 2 ? 1 : -1) * (3.6 + rand() * 11.0), 0.4 + rand() * 6.2, 0.2 + rand() * 0.42);
  for (let i = 0; i < 14; i += 1) lichen(-20 + rand() * 40, -5.3 + rand() * 1.2, 0.22 + rand() * 0.34);
  for (const items of Object.values(lichenItems)) {
    if (!items.length) continue;
    const inst = new THREE.InstancedMesh(lichenGeo, lichenMat, items.length);
    inst.castShadow = false; inst.receiveShadow = false; inst.frustumCulled = false;
    inst.renderOrder = 1;
    items.forEach((it, i) => {
      kd.position.set(it.x, SHORE_Y + 0.0125 + (it.op - 0.36) * 0.003, it.z);
      kd.rotation.set(-Math.PI / 2, 0, it.rot);
      kd.scale.set(it.rx, it.rz, 1);
      kd.updateMatrix();
      inst.setMatrixAt(i, kd.matrix);
      inst.setColorAt(i, kc.setHex(it.col).offsetHSL(0, 0, (it.op - 0.36) * 0.5));
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
    rootAdd(inst);
  }
  // damp basalt stains
  for (let i = 0; i < 12; i += 1) {
    const x = (i % 2 ? 1 : -1) * (4.0 + rand() * 11.0), z = -0.5 + rand() * 8.0;
    if (clearOfCarve(x, z, 1.6)) paint(x, z, 0.8 + rand() * 0.8, 0.5 + rand() * 0.5, 0x161f22, 0.3, { lift: 0.009 });
  }
  // pale cinder trail from the tunnel mouth to the channel lip (stays west of the descent lane)
  for (const [x, z, rx] of [[-5.3, 6.5, 0.75], [-4.6, 5.6, 0.7], [-4.0, 4.6, 0.65], [-3.7, 3.5, 0.62], [-3.6, 2.4, 0.6], [-3.6, 1.3, 0.56], [-3.8, 0.35, 0.52]]) {
    if (clearOfCarve(x, z, rx * 1.2)) paint(x, z, rx, rx * 0.72, 0x9a917a, 0.32, { lift: 0.011, rot: rand() * 0.5 });
  }

  // ---- 7. Tide pools ---------------------------------------------------------
  const poolRim = flatMat(0xd6cfb8, 0.6);
  const poolWater = flatMat(0x1e6a70, 0.85, { roughness: 0.25 });
  const poolInner = flatMat(0x5fb8b0, 0.42, { roughness: 0.3 });
  const poolRingMat = new THREE.MeshBasicMaterial({ color: 0xbff6ea, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
  const poolShells = [life.mat(0xffe6d0, { roughness: 0.5, flat: true }), life.mat(0xf0b8a0, { roughness: 0.5, flat: true }), life.mat(0xe8dcc8, { roughness: 0.6, flat: true })];
  const poolRipples = [];
  const tidePool = (x, z, rx, rz) => {
    if (carved(x, z, rx * 2.6, rx * 2.6)) return;
    life.disc(x, SHORE_Y + 0.012, z, rx * 1.26, rz * 1.32, poolRim, { receive: false });
    life.disc(x, SHORE_Y + 0.016, z, rx, rz, poolWater, { receive: false });
    life.disc(x, SHORE_Y + 0.018, z, rx * 0.58, rz * 0.56, poolInner, { receive: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 4, 22), poolRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.set(rx * 0.98, rz * 0.98, 1);
    ring.position.set(x, SHORE_Y + 0.026, z);
    rootAdd(ring);
    // a slow expanding ripple in the middle
    const rm = new THREE.MeshBasicMaterial({ color: 0xd8fff6, transparent: true, opacity: 0, depthWrite: false });
    const rr = new THREE.Mesh(new THREE.TorusGeometry(1, 0.028, 4, 18), rm);
    rr.rotation.x = -Math.PI / 2; rr.position.set(x, SHORE_Y + 0.03, z);
    rootAdd(rr);
    poolRipples.push({ rr, rx, rz, ph: rand() });
    // bubbles + shells on the rim
    for (let i = 0; i < 3; i += 1) {
      const a = rand() * TAU, d = Math.sqrt(rand()) * 0.6;
      ctx.sphere(0.03 + rand() * 0.025, life.mat(0xe8fbf6, { roughness: 0.3, flat: false }), x + Math.cos(a) * rx * d, SHORE_Y + 0.035, z + Math.sin(a) * rz * d, { seg: 6, scale: [1, 0.45, 1], cast: false });
    }
    for (let i = 0; i < 3; i += 1) {
      const a = rand() * TAU;
      ctx.sphere(0.055 + rand() * 0.03, poolShells[i % 3], x + Math.cos(a) * rx * 1.16, SHORE_Y + 0.035, z + Math.sin(a) * rz * 1.2, { seg: 7, scale: [1.25, 0.42, 1], rot: [0, rand() * TAU, 0], cast: false });
    }
    // a tuft of glowing algae at one side
    life.glows(x - rx * 0.6, z, { count: 3, color: 0x9ff2e6, rx: rx * 0.3, rz: rz * 0.4, y: SHORE_Y + 0.06, height: 0.12, size: 0.035, opacity: 0.7 });
  };
  for (const [x, z, rx, rz] of [[-6.8, 0.45, 1.0, 0.55], [5.2, 0.8, 1.05, 0.55], [12.0, 0.55, 0.9, 0.5], [-10.6, 6.9, 1.0, 0.55], [7.2, 7.05, 1.0, 0.55], [13.4, 3.4, 0.8, 0.48], [-13.8, -2.8, 0.9, 0.5]]) tidePool(x, z, rx, rz);
  life.animate((t) => {
    for (const p of poolRipples) {
      const k = ((t * 0.3 + p.ph) % 1 + 1) % 1;
      const s = 0.2 + k * 0.7;
      p.rr.scale.set(p.rx * s, p.rz * s, 1);
      p.rr.material.opacity = 0.5 * (1 - k) * Math.min(1, k * 6);
    }
  });

  // ---- 8. Vents, glow pools, steam and embers -------------------------------
  const ventSpots = [[-13.4, -0.86], [12.6, -0.86], [-14.0, 7.95], [12.4, 7.95]];
  for (const [x, z] of ventSpots) {
    if (!tallOK(x, z) || carved(x, z, 0.9, 0.9)) continue;
    const y = SHORE_Y;
    ctx.cyl(0.26, 0.36, 0.14, basalt, x, y + 0.06, z, { seg: 9 });
    const emberMat = life.mat(0xff8a3a, { emissive: 0xff6a20, emissiveIntensity: 1.5, flat: true });
    ctx.circle(0.17, emberMat, x, y + 0.135, z, { rot: [-Math.PI / 2, 0, 0], seg: 9 });
    for (let i = 0; i < 3; i += 1) {
      const a = rand() * TAU;
      ctx.ico(0.09 + rand() * 0.05, basaltLit, x + Math.cos(a) * 0.42, y + 0.06, z + Math.sin(a) * 0.42, { seg: 6, scale: [1.1, 0.7, 0.9], rot: [0, a, 0], cast: false });
    }
    paint(x, z, 1.15, 0.7, 0xff8a4a, 0.2, { lift: 0.013 });
    life.steam(x, y + 0.18, z, { count: 6, color: 0xffe0c0, opacity: 0.15, height: 2.0, size: 0.19, spread: 0.4, life: 3.6 });
    life.glows(x, z, { count: 8, color: 0xffb060, rx: 0.9, rz: 0.5, y: y + 0.25, height: 1.2, size: 0.045, opacity: 0.85 });
  }

  // ---- 9. Rocks, driftwood, shore tufts -------------------------------------
  const rockShades = [0x2c3338, 0x3a4044, 0x33403e];
  const rock = (x, z, s) => {
    if (!tallOK(x, z) || !clearOfCarve(x, z, s)) return;
    const mat = life.mat(rockShades[Math.floor(rand() * 3)], { roughness: 1, flat: true });
    ctx.ico(s, mat, x, SHORE_Y + s * 0.3, z, { seg: 7, scale: [1.0 + rand() * 0.5, 0.55 + rand() * 0.35, 0.8 + rand() * 0.4], rot: [rand() * 0.3, rand() * TAU, rand() * 0.2] });
    ctx.ico(s * 0.5, rockShades[1] === mat.color.getHex() ? basalt : mat, x + s * 0.7, SHORE_Y + s * 0.16, z + s * 0.3, { seg: 6, scale: [1.2, 0.6, 0.9], rot: [0, rand() * 6, 0], cast: false });
    ctx.sphere(s * 0.42, rust, x - s * 0.25, SHORE_Y + s * 0.58, z + s * 0.1, { seg: 6, scale: [1.4, 0.3, 1.0], cast: false });
    ctx.sphere(s * 0.3, m.moss, x + s * 0.3, SHORE_Y + s * 0.4, z - s * 0.35, { seg: 6, scale: [1.3, 0.32, 0.9], cast: false });
  };
  for (const [x, z, s] of [[-14.0, -0.78, 0.5], [-12.6, -0.94, 0.42], [-5.2, -0.74, 0.48], [-4.3, -0.92, 0.36], [3.5, -0.8, 0.46], [4.4, -0.96, 0.38], [8.8, -0.82, 0.5], [10.4, -0.94, 0.4], [12.4, -0.78, 0.52], [13.6, -0.96, 0.42], [14.7, -0.82, 0.38], [-12.4, 7.8, 0.5], [-8.0, 7.95, 0.44], [-3.4, 7.85, 0.46], [1.8, 7.95, 0.4], [5.2, 7.8, 0.5], [9.6, 7.9, 0.44], [13.0, 7.85, 0.48]]) rock(x, z, s);

  const driftMat = surf.bark ?? life.mat(0xa89a84, { roughness: 0.9, flat: true });
  const driftDark = life.mat(0x7a6c5a, { roughness: 0.9, flat: true });
  const driftwood = (x, z, len, rot) => {
    if (!tallOK(x, z) || !clearOfCarve(x, z, len * 0.5)) return;
    const g = ctx.group('Driftwood', x, SHORE_Y + 0.11, z);
    g.rotation.y = rot;
    ctx.cyl(0.1, 0.13, len, driftMat, 0, 0, 0, { parent: g, seg: 7, rot: [0, 0, Math.PI / 2], cast: true });
    ctx.cyl(0.11, 0.125, 0.08, driftDark, len * 0.5, 0, 0, { parent: g, seg: 7, rot: [0, 0, Math.PI / 2] });
    ctx.cyl(0.045, 0.06, 0.5, driftMat, len * 0.18, 0.2, 0.12, { parent: g, seg: 5, rot: [0.5, 0, 0.9] });
    ctx.cyl(0.035, 0.05, 0.36, driftDark, -len * 0.22, 0.16, -0.1, { parent: g, seg: 5, rot: [-0.6, 0, -0.8] });
  };
  driftwood(-8.4, -0.7, 1.4, 0.35); driftwood(11.4, -0.74, 1.2, -0.3); driftwood(-12.6, 7.95, 1.5, 1.15); driftwood(6.4, 7.95, 1.1, 0.2);

  // ---- 10. Little gulls: more crest colours and sizes along the shore -------
  const birdBody = [0x27324e, 0x34405e, 0x3f3a44, 0x2c3a52];
  const birdCrest = [0xe64632, 0xf07a5a, 0xf2e2c4, 0xd8563a];
  const birdBelly = life.mat(0xf2e6cc, { roughness: 0.7, flat: false });
  const littleBird = (x, z, s, rot, i) => {
    if (!tallOK(x, z) || !clearOfCarve(x, z, 0.45 * s)) return;
    const body = life.mat(birdBody[i % birdBody.length], { roughness: 0.8, flat: false, emissive: 0x0a0c14, emissiveIntensity: 0.3 });
    const crest = life.mat(birdCrest[(i * 3 + 1) % birdCrest.length], { roughness: 0.7, flat: true });
    const g = ctx.group('Shore gull', x, SHORE_Y + 0.02, z);
    g.rotation.y = rot;
    ctx.sphere(0.2, body, 0, 0.31, 0, { parent: g, scale: [0.82, 1.45, 0.78], seg: 8 });
    ctx.sphere(0.15, birdBelly, 0, 0.26, 0.11, { parent: g, scale: [0.72, 1.1, 0.55], seg: 7, cast: false });
    ctx.sphere(0.15, body, 0, 0.6, 0.03, { parent: g, scale: [0.94, 0.95, 0.94], seg: 8 });
    ctx.cone(0.08, 0.2, crest, 0, 0.78, -0.01, { parent: g, rot: [0.22, 0, 0], seg: 6 });
    ctx.cone(0.055, 0.17, m.brass, 0, 0.58, 0.2, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 6 });
    for (const sx of [-0.09, 0.09]) ctx.box(0.055, 0.1, 0.15, crest, sx, 0.05, 0.05, { parent: g, cast: false });
    g.scale.setScalar(s);
  };
  const gulls = [[-13.5, -0.8, 0.66, 0.5], [-11.7, -0.76, 0.6, -0.4], [-5.4, -0.8, 0.62, 0.9], [-4.5, -0.94, 0.52, 0.3], [3.6, -0.82, 0.56, -0.5], [4.5, -0.97, 0.68, -0.2], [5.4, -0.76, 0.5, 0.6], [8.9, -0.84, 0.62, 0.4], [10.8, -0.78, 0.68, 0.25], [12.9, -0.8, 0.64, 0.15], [14.2, -0.92, 0.58, -0.25], [-11.4, 7.88, 0.66, 0.4], [2.6, 8.0, 0.6, -0.5], [11.2, 7.86, 0.68, 0.3]];
  gulls.forEach(([x, z, s, rot], i) => littleBird(x, z, s, rot, i));

  // ---- 11. Shore grass + flowers in carve-safe zones ------------------------
  const grassCols = [0x6a7a3a, 0x8a8a44, 0x55683a, 0xa89a50];
  const grassZones = [
    { minX: -8.2, maxX: -4.6, minZ: -1.1, maxZ: -0.55, tufts: 8, height: 0.3 },
    { minX: 4.8, maxX: 14.6, minZ: -1.15, maxZ: -0.55, tufts: 26, height: 0.32 },
    { minX: -17.6, maxX: -15.4, minZ: -1.3, maxZ: -0.55, tufts: 7, height: 0.3 },
    { minX: -17.6, maxX: -15.3, minZ: 4.8, maxZ: 7.2, tufts: 12, height: 0.32 },
    { minX: 16.6, maxX: 20.5, minZ: 0.8, maxZ: 7.0, tufts: 18, height: 0.32 },
    { minX: -13.2, maxX: -5.4, minZ: 7.62, maxZ: 8.15, tufts: 16, height: 0.28 },
    { minX: 4.8, maxX: 14.2, minZ: 7.62, maxZ: 8.15, tufts: 16, height: 0.28 },
    { minX: -14, maxX: -4.8, minZ: 8.7, maxZ: 10.4, tufts: 20, height: 0.36 },
    { minX: 4.8, maxX: 14.2, minZ: 8.7, maxZ: 10.4, tufts: 20, height: 0.36 },
  ];
  for (const zn of grassZones) {
    const cx = (zn.minX + zn.maxX) / 2, cz = (zn.minZ + zn.maxZ) / 2;
    if (carved(cx, cz, zn.maxX - zn.minX, zn.maxZ - zn.minZ)) continue;
    life.grassField({ minX: zn.minX, maxX: zn.maxX, minZ: zn.minZ, maxZ: zn.maxZ }, { y: SHORE_Y + 0.005, tufts: zn.tufts, perTuft: 5, height: zn.height, colors: grassCols, tuftRadius: 0.3, exclude: (x, z) => life.inWalk(x, z, 0.05) && false });
  }
  const shoreFlowers = [[0xff9a6a, 0xffd0a0, 0xfff0c8], [0xfff0d0, 0xffb8c8, 0xffd08a], [0xffc8a0, 0xfff4e0, 0xd8e8c0]];
  for (const [x, z, r, n, ci] of [[-13.9, -0.95, 0.5, 5, 0], [-6.1, -0.82, 0.45, 5, 1], [10.6, -0.95, 0.55, 6, 2], [-11.5, 8.02, 0.6, 6, 0], [4.2, 8.08, 0.55, 5, 1], [12.0, 7.98, 0.6, 6, 2], [-16.4, 6.0, 0.6, 6, 1], [18.4, 3.6, 0.6, 6, 0]]) {
    if (carved(x, z, r * 2.4, r * 2.4)) continue;
    life.flowerBed(x, z, r, { y: SHORE_Y + 0.01, count: n, palette: shoreFlowers[ci], height: 0.2, size: 0.85 });
  }
  // Low shore shrubs (outside the lane, beside the outer rocks).
  for (const [x, z, s] of [[-15.0, -1.0, 0.6], [15.6, -1.0, 0.62], [-15.2, 7.85, 0.6], [15.0, 7.9, 0.64], [18.2, 6.2, 0.6]]) {
    if (!tallOK(x, z) || carved(x, z, 0.7, 0.7)) continue;
    life.bush(x, z, s, { y: SHORE_Y + 0.01, materials: [m.moss, m.leaf, m.leafGold ?? m.leaf], berries: 0xff9a6a });
  }

  // ---- 12. Shared ground cover + air pass -----------------------------------
  commonLife(life, {
    walkY: SHORE_Y, groundY: SEA_Y,
    petals: [
      { x: -8.5, z: 8.9, r: 2.3, n: 12, colors: [0xffb07a, 0xffe0c0, 0xf0e8d0], y: SHORE_Y, size: 0.07, exclude: (x, z) => life.inWalk(x, z, 0.2) && false },
      { x: 9.2, z: 8.95, r: 2.4, n: 12, colors: [0xffb07a, 0xffe0c0, 0xf0e8d0], y: SHORE_Y, size: 0.07, exclude: (x, z) => life.inWalk(x, z, 0.2) && false },
      { x: 9.0, z: 2.6, r: 2.2, n: 8, colors: [0xffb07a, 0xffe0c0], y: SHORE_Y, size: 0.065 },
      { x: -7.6, z: 4.4, r: 2.0, n: 7, colors: [0xffb07a, 0xf0e8d0], y: SHORE_Y, size: 0.065 },
    ],
    pebbles: [{ x: -9.4, z: 8.4, r: 1.2, n: 5, y: SHORE_Y + 0.01, color: 0x4a4a52 }, { x: 10.8, z: 8.5, r: 1.2, n: 5, y: SHORE_Y + 0.01, color: 0x4a4a52 }, { x: 11.6, z: 1.9, r: 1.0, n: 4, y: SHORE_Y + 0.01, color: 0x54565e }, { x: -12.2, z: -5.25, r: 1.4, n: 6, y: SHORE_Y + 0.01, color: 0xe8dcc8, size: 0.07 }, { x: 6.4, z: -5.2, r: 1.5, n: 6, y: SHORE_Y + 0.01, color: 0xf0d8c8, size: 0.07 }, { x: 14.6, z: -5.25, r: 1.3, n: 5, y: SHORE_Y + 0.01, color: 0xe8dcc8, size: 0.07 }],
    air: {
      clouds: { n: 4, opacity: 0.14, size: 9, speed: 0.4, color: 0x0a1c1c, y: SEA_Y + 0.02, area: { minX: -15.5, maxX: 24, minZ: -6, maxZ: 13 } },
      birds: { n: 3, z: -12.5, y: 7.0, color: 0x14262c, speed: 1.1, scale: 1.25, span: 36 },
    },
  });
  life.butterflies({ box: { minX: -15, maxX: -4.4, minZ: 0.6, maxZ: 9.0 }, count: 4, colors: [0xffd0a0, 0xfff0c8, 0xff9a6a], y: SHORE_Y + 0.8, scale: 0.95, exclude: (x, z) => carved(x, z, 1.2, 1.2) });
  life.butterflies({ box: { minX: 4.6, maxX: 13.6, minZ: 0.6, maxZ: 7.0 }, count: 4, colors: [0xffd0a0, 0xff9a6a, 0xffe8d8], y: SHORE_Y + 0.8, scale: 0.95, exclude: (x, z) => carved(x, z, 1.2, 1.2) });
  // Ember sparks drifting over the shore: south-west + east lanes only (clear of the carved paths).
  life.drifters({ box: { minX: -16, maxX: -4, minZ: 8.3, maxZ: 11 }, count: 9, colors: [0xffb060, 0xffe0b0, 0xff8a4a], y: SHORE_Y + 0.4, height: 3.0, size: 0.05, speed: 0.45, fall: -0.15, kind: 'seed', emissive: 0xff7a3a, emissiveIntensity: 0.55 });
  life.drifters({ box: { minX: 5.5, maxX: 15, minZ: -3, maxZ: 9 }, count: 9, colors: [0xffb060, 0xffe0b0, 0xff8a4a], y: SHORE_Y + 0.4, height: 3.2, size: 0.05, speed: 0.45, fall: -0.15, kind: 'seed', emissive: 0xff7a3a, emissiveIntensity: 0.55 });
}
