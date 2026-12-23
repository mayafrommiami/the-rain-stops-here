// The Outer Sound: a cobalt harbour. Kelp rafts and floating pads, bobbing
// buoys, foam arcs, rain rings, a second jetty with a tied dinghy, a warm
// lighthouse and keeper's hut on the shore, tripod weather masts on the
// horizon, starfish and shells on the landing. The dock is at y 0.72; the sea
// is at 0.02.
import { commonLife } from './common.js';

const TAU = Math.PI * 2;

export default function dress(life) {
  const { m, rand, ctx, THREE } = life;
  const seaY = 0.03;
  const dockY = 0.72;
  const plankY = 0.868;                       // top of the landing's plank treads
  const plankX = (k) => -13.34 + 0.61 * k;    // centres of the twelve treads (dock-local)
  const anchors = Object.values(ctx.anchors || {});
  const anchorClear = (x, z, pad = 0.4) => anchors.every((a) => {
    const p = a.position;
    const r = (a.radius ?? 1.7) + pad;
    return (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z) >= r * r;
  });
  const solidOk = (x, z) => !life.inWalk(x, z, 0.3) && anchorClear(x, z, 0.4);

  // Flat ring / arc lying on the water.
  const flatArc = (x, y, z, r, tube, arc, rotY, material, seg = 24, parent = ctx.root) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 4, seg, arc), material);
    mesh.position.set(x, y, z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = rotY || 0;
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = false; mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  };

  // ---- sun glitter on the water -------------------------------------------
  life.patch(-1.6, -1.4, 2.3, 5.4, { y: seaY, color: 0xffd890, opacity: 0.13, blobs: 0, lift: 0.012 });
  life.glows(-1.8, -2.6, { count: 16, color: 0xffe2a0, rx: 1.7, rz: 3.2, y: seaY + 0.06, height: 0.22, size: 0.055, opacity: 0.85 });
  life.glows(0.4, 1.4, { count: 10, color: 0xfff0c8, rx: 1.8, rz: 1.6, y: seaY + 0.06, height: 0.2, size: 0.045, opacity: 0.8 });

  // ---- kelp rafts: bobbing heads with pads and orange bladders ------------
  const kelpMat = life.mat(0x3f7a54, { roughness: 0.7, flat: false });
  const kelpTip = life.mat(0xa8c85a, { roughness: 0.7, flat: false });
  const padMat = life.mat(0x4a8a5a, { roughness: 0.8, flat: false, opacity: 0.9 });
  const rafts = [];
  const raftSpots = [[-15.6, 3.6], [-15.2, 7.8], [-4.0, -0.4], [1.0, -0.8], [8.6, 0.2], [12.6, -0.6], [16.4, 4.0], [17.2, 7.4], [7.4, 8.2], [-6.6, 8.0]];
  for (const [rx, rz] of raftSpots) {
    if (life.inWalk(rx, rz, 0.35)) continue;
    const heads = 2 + Math.floor(rand() * 2);
    for (let i = 0; i < heads; i += 1) {
      const x = rx + (rand() - 0.5) * 1.1, z = rz + (rand() - 0.5) * 0.8;
      const g = ctx.group('Kelp head', x, seaY, z);
      const h = 0.42 + rand() * 0.5;
      ctx.cyl(0.03, 0.045, h, kelpMat, 0, h / 2, 0, { parent: g, seg: 5, cast: false, rot: [(rand() - 0.5) * 0.2, 0, (rand() - 0.5) * 0.25] });
      ctx.sphere(0.13 + rand() * 0.06, i % 3 ? kelpMat : kelpTip, 0, h + 0.05, 0, { parent: g, seg: 7, scale: [1, 1.25, 1], cast: false });
      ctx.sphere(0.062, m.coral, 0.12, h * 0.55, 0.06, { parent: g, seg: 6, cast: false });
      ctx.leaf(0.02, h * 0.3, 0.01, i % 2 ? m.leaf : kelpMat, 0.42, [0.7 + rand() * 0.4, rand() * TAU, 0.3], g);
      rafts.push({ g, ph: rand() * TAU, baseY: seaY });
    }
    // a floating pad or two alongside
    for (let i = 0; i < 2; i += 1) {
      const px = rx + (rand() - 0.5) * 1.5, pz = rz + (rand() - 0.5) * 1.0;
      life.disc(px, seaY + 0.012, pz, 0.16 + rand() * 0.14, 0.13 + rand() * 0.1, padMat, { rot: rand() * 6, seg: 12, receive: false });
    }
  }
  life.animate((t) => {
    for (const k of rafts) {
      k.g.rotation.z = Math.sin(t * 0.95 + k.ph) * 0.17;
      k.g.position.y = k.baseY + Math.sin(t * 1.1 + k.ph) * 0.035;
    }
  });

  // ---- buoys, bobbing ------------------------------------------------------
  const buoyMats = [life.mat(0xe6503a, { roughness: 0.55, emissive: 0x3a0d08, emissiveIntensity: 0.25 }), life.mat(0xf2e6cc, { roughness: 0.6 })];
  const buoys = [];
  for (const [x, z, k] of [[-16.4, 5.4, 0], [6.6, -1.2, 1], [14.0, 1.4, 0], [18.2, 7.6, 1], [9.6, 8.2, 0], [-5.0, 1.0, 0]]) {
    if (life.inWalk(x, z, 0.3)) continue;
    const g = ctx.group('Buoy', x, seaY, z);
    ctx.sphere(0.24, buoyMats[k], 0, 0.1, 0, { parent: g, seg: 10, scale: [1, 0.8, 1] });
    ctx.cyl(0.03, 0.05, 0.34, buoyMats[1 - k], 0, 0.36, 0, { parent: g, seg: 6 });
    ctx.sphere(0.07, m.lamp, 0, 0.56, 0, { parent: g, seg: 7, cast: false });
    flatArc(x, seaY + 0.016, z, 0.36, 0.022, TAU, 0, life.mat(0xffffff, { opacity: 0.4, flat: false, polygonOffset: true, depthWrite: false }), 18);
    buoys.push({ g, ph: rand() * TAU, x, z });
  }
  life.animate((t) => {
    for (const b of buoys) {
      b.g.position.y = seaY + Math.sin(t * 1.25 + b.ph) * 0.045;
      b.g.rotation.z = Math.sin(t * 1.05 + b.ph) * 0.14;
      b.g.rotation.x = Math.cos(t * 0.9 + b.ph) * 0.1;
    }
  });

  // ---- foam arcs around posts and the moored skiff ------------------------
  const foamMat = life.mat(0xf4fbff, { opacity: 0.5, flat: false, polygonOffset: true, depthWrite: false });
  for (const [x, z, r, rot] of [[-13.6, 3.85, 0.5, 0.4], [-6.8, 3.85, 0.5, -0.5], [-13.6, 6.65, 0.5, 2.2], [-6.8, 6.65, 0.5, 1.0], [-5.8, 5.2, 0.95, 1.4], [3.7, 5.1, 0.95, -0.2], [15.4, 5.5, 0.8, 0.3], [16.6, 2.9, 0.7, 1.2]]) {
    flatArc(x, seaY + 0.02, z, r, 0.03, 1.7, rot, foamMat, 16);
  }
  // drifting foam flecks
  const fleckMat = life.mat(0xeaf6fa, { opacity: 0.45, flat: false, polygonOffset: true, depthWrite: false });
  for (let i = 0; i < 14; i += 1) {
    const x = -18 + rand() * 36, z = -3 + rand() * 11;
    if (life.inWalk(x, z, 0.4)) continue;
    life.disc(x, seaY + 0.014, z, 0.14 + rand() * 0.2, 0.03 + rand() * 0.03, fleckMat, { rot: rand() * TAU, seg: 8, receive: false });
  }

  // ---- rain rings on the water ---------------------------------------------
  const rainRings = [];
  for (let i = 0; i < 14; i += 1) {
    const x = -17 + rand() * 34, z = -4.5 + rand() * 13;
    if (life.inWalk(x, z, 0.5) && rand() < 0.6) continue;
    const mat = new THREE.MeshBasicMaterial({ color: 0xd8f2ff, transparent: true, opacity: 0, depthWrite: false });
    const ring = flatArc(x, seaY + 0.022, z, 0.3, 0.02, TAU, 0, mat, 18);
    rainRings.push({ ring, ph: rand(), speed: 0.42 + rand() * 0.3, size: 0.5 + rand() * 0.5 });
  }
  life.animate((t) => {
    for (const r of rainRings) {
      const k = ((t * r.speed + r.ph) % 1 + 1) % 1;
      const s = 0.18 + k * r.size;
      r.ring.scale.setScalar(s);
      r.ring.material.opacity = 0.5 * (1 - k) * Math.min(1, k * 7);
    }
  });

  // ---- a second small jetty on the east -------------------------------------
  const jx = 17.6, jz = 2.45;
  const jetty = life.group('Eastern weather jetty', ctx.root);
  ctx.box(4.2, 0.12, 0.95, m.woodDark, jx, 0.42, jz, { parent: jetty });
  for (let i = 0; i < 7; i += 1) ctx.box(0.5, 0.05, 1.0, i % 2 ? m.wood : m.brass, jx - 1.8 + i * 0.6, 0.5, jz, { parent: jetty, cast: false });
  for (const px of [jx - 1.95, jx + 1.95]) for (const pz of [jz - 0.42, jz + 0.42]) {
    ctx.cyl(0.085, 0.12, 1.15, m.woodDark, px, 0.36, pz, { parent: jetty, seg: 7 });
    ctx.sphere(0.1, m.brass, px, 0.95, pz, { parent: jetty, seg: 7, cast: false });
  }
  ctx.torus(0.2, 0.06, m.clothCream, jx + 1.95, 0.6, jz, { parent: jetty, seg: 12, cast: false });
  // dinghy tied at the jetty
  const dinghy = ctx.group('Tied dinghy', jx + 0.6, 0.06, jz + 1.45, jetty);
  ctx.sphere(1.0, m.wood, 0, 0.12, 0, { parent: dinghy, scale: [1.5, 0.3, 0.62], seg: 16 });
  ctx.sphere(0.82, m.woodDark, 0, 0.16, 0, { parent: dinghy, scale: [1.45, 0.22, 0.56], seg: 14 });
  ctx.torus(0.6, 0.06, m.brass, 0, 0.24, 0, { parent: dinghy, rot: [Math.PI / 2, 0, 0], scale: [1.4, 1, 0.62], seg: 16, cast: false });
  ctx.beam([-0.9, 0.27, 0.1], [0.95, 0.27, 0.05], 0.03, 0.03, m.wood, { parent: dinghy, seg: 6 });
  ctx.tube([[1.2, 0.24, 0.2], [1.5, 0.5, 0.7], [1.75, 0.62, 1.05]], 0.026, m.clothCream, { parent: dinghy, segments: 12, cast: false });
  // jetty lantern (lit)
  life.lantern(jx + 1.95, jz - 0.42, { y: 0.52, color: 0xffd49a, light: true, intensity: 1.1, distance: 6.5, height: 1.75, base: false });
  // reeds around the jetty pilings
  for (const [x, z, s] of [[15.2, 2.9, 0.7], [15.4, 2.0, 0.6], [19.9, 2.9, 0.75], [20.0, 1.9, 0.6]]) life.reed(x, z, s, { y: seaY, count: 4, stemColor: 0x7f8a4a, headColor: 0x6a4a2a });

  // ---- lighthouse, keeper's hut and weather masts on the far shore --------
  const farStone = life.mat(0xd4cfc6, { roughness: 0.9, flat: false });
  const farStone2 = life.mat(0xa8a4b4, { roughness: 0.9, flat: false });
  const lh = life.group('Sound lighthouse', ctx.root);
  ctx.cyl(0.95, 1.35, 4.8, farStone, 22.6, 2.2, -12.9, { parent: lh, seg: 12 });
  ctx.cyl(1.2, 1.2, 0.3, farStone2, 22.6, 4.75, -12.9, { parent: lh, seg: 12 });
  ctx.torus(1.22, 0.08, m.brass, 22.6, 5.0, -12.9, { parent: lh, rot: [Math.PI / 2, 0, 0], seg: 16, cast: false });
  ctx.cyl(0.62, 0.62, 0.9, m.glassWarm, 22.6, 5.5, -12.9, { parent: lh, seg: 12, cast: false });
  ctx.cone(0.85, 0.95, m.coral, 22.6, 6.4, -12.9, { parent: lh, seg: 12 });
  ctx.sphere(0.3, m.lamp, 22.6, 5.55, -12.9, { parent: lh, seg: 10, cast: false });
  life.halo(22.6, 5.55, -12.3, 1.9, { color: 0xffe2a8, opacity: 0.22, glow: 0.6 });
  life.halo(22.6, 5.55, -12.2, 0.72, { color: 0xfff4d8, opacity: 0.55, glow: 0.8 });
  // keeper's hut with a warm window
  const hut = life.group("Keeper's hut", ctx.root);
  ctx.box(2.4, 1.7, 1.9, farStone2, 19.9, 0.7, -12.6, { parent: hut });
  ctx.box(2.7, 0.22, 2.2, m.terracotta, 19.9, 1.66, -12.6, { parent: hut, rot: [0.0, 0, 0.0] });
  ctx.box(2.8, 0.3, 1.3, m.terracotta, 19.9, 1.86, -12.6, { parent: hut });
  ctx.box(0.62, 0.62, 0.08, m.glassWarm, 19.4, 0.95, -11.62, { parent: hut, cast: false });
  ctx.box(0.56, 0.6, 0.06, m.lamp, 19.4, 0.95, -11.65, { parent: hut, cast: false });
  ctx.box(0.46, 0.95, 0.07, m.woodDark, 20.5, 0.54, -11.62, { parent: hut });
  // tripod weather masts
  const steel = life.mat(0x7c86a0, { roughness: 0.7, flat: false });
  for (const [x, z, h] of [[-17.0, -14.6, 3.3], [-7.4, -15.6, 3.8], [6.4, -15.3, 3.6]]) {
    const g = life.group('Weather mast', ctx.root);
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * TAU + 0.5;
      ctx.beam([x + Math.cos(a) * 0.9, 0.12, z + Math.sin(a) * 0.36], [x, h, z], 0.035, 0.03, steel, { parent: g, seg: 5, cast: false });
    }
    ctx.beam([x - 0.55, h * 0.82, z], [x + 0.55, h * 0.82, z], 0.03, 0.03, steel, { parent: g, seg: 5, cast: false });
    ctx.box(0.34, 0.2, 0.03, m.coral, x + 0.72, h * 0.82, z, { parent: g, cast: false });
    ctx.torus(0.24, 0.035, m.brass, x - 0.05, h * 0.9, z + 0.04, { parent: g, seg: 12, cast: false });
    ctx.sphere(0.07, m.lamp, x, h + 0.08, z, { parent: g, seg: 6, cast: false });
  }

  // ---- starfish and shells on the landing --------------------------------
  const starMats = [life.mat(0xe65a3a, { roughness: 0.7 }), life.mat(0xf0a04a, { roughness: 0.7 }), life.mat(0xd8607a, { roughness: 0.7 })];
  const star = (x, z, s, k) => ctx.ico(0.085 * s, starMats[k % 3], x, plankY + 0.01, z, { scale: [1.9, 0.22, 1.9], rot: [0, rand() * TAU, 0], seg: 5, cast: false, detail: 0 });
  for (const [k, z, s, c] of [[0, 4.35, 1.0, 0], [2, 6.15, 0.8, 1], [4, 4.2, 0.9, 2], [5, 6.25, 0.75, 0], [7, 4.5, 0.85, 1], [9, 6.1, 0.8, 2], [10, 5.0, 0.7, 0], [1, 5.3, 0.72, 2]]) star(plankX(k), z, s, c);
  for (const [x, z, y] of [[plankX(3), 5.6, plankY], [plankX(6), 6.4, plankY], [plankX(8), 4.1, plankY], [plankX(11), 5.6, plankY], [13.8, 6.3, 0.735], [14.6, 5.0, 0.735], [17.4, 2.2, 0.52], [18.2, 2.7, 0.52]]) {
    life.pebbles(x, z, 0.08, { y: y + 0.006, count: 1, size: 0.075, color: 0xf0e2cc });
  }
  // kelp strands drying on the dock's west corner tread
  for (let i = 0; i < 4; i += 1) ctx.leaf(plankX(0) - 0.12 + i * 0.1, plankY + 0.03, 5.6 + i * 0.24, i % 2 ? m.moss : m.leafGold, 0.48, [1.35, 0.3 + i * 0.4, 0.2]);

  // ---- a lantern on the landing's west corner (in the water) --------------
  life.lantern(-14.3, 6.7, { y: 0.05, color: 0xffd49a, light: true, intensity: 1.1, distance: 6.5, height: 2.15 });
  life.lantern(-14.4, 3.7, { y: 0.05, color: 0xffd49a, light: false, height: 1.9 });

  // ---- reeds at the margins ------------------------------------------------
  for (const [x, z, s] of [[-14.6, 7.5, 0.8], [-5.4, 7.6, 0.7], [5.2, 8.3, 0.8], [11.4, 8.1, 0.75]]) {
    if (solidOk(x, z)) life.reed(x, z, s, { y: seaY, count: 4 + Math.floor(rand() * 3), stemColor: 0x7f8a4a, headColor: 0x6a4a2a });
  }

  commonLife(life, {
    walkY: dockY, groundY: seaY,
    grass: [0x5a7a52, 0x7a8a52, 0x4a6a5a],
    flowerColors: [0xdff2ff, 0xffe9c0, 0xbfe2ff],
    petalColors: [0xf0f8f4, 0xd8eef0, 0xfff0d8],
    petals: [
      { x: -10.2, z: 4.4, r: 1.5, n: 8, y: plankY, size: 0.06, colors: [0xf0f8f4, 0xfff0d8] },
      { x: 13.9, z: 5.5, r: 0.7, n: 5, y: 0.74, size: 0.055, colors: [0xf0f8f4, 0xfff0d8] },
    ],
    puddles: [
      { x: plankX(1), z: 4.9, rx: 0.17, rz: 0.24, y: plankY, color: 0xbfe6ee, opacity: 0.45 },
      { x: plankX(9), z: 5.5, rx: 0.16, rz: 0.2, y: plankY, color: 0xbfe6ee, opacity: 0.45 },
    ],
    air: {
      clouds: { n: 2, opacity: 0.08, size: 5, speed: 0.45, color: 0x0c2230, y: seaY + 0.04, area: { minX: -22, maxX: 22, minZ: -2, maxZ: 12 } },
      butterflies: { box: { minX: -12, maxX: 13, minZ: 2.4, maxZ: 6.4 }, n: 3, colors: [0xdff2ff, 0xfff0c8], y: 1.0, scale: 0.85 },
      drifters: { box: { minX: -17, maxX: 19, minZ: -3, maxZ: 10 }, n: 16, colors: [0xf0f8f4, 0xd8eef0, 0xbfe2ff], y: seaY + 0.3, h: 3.6, size: 0.06, speed: 0.8, fall: 0.1, kind: 'seed', wind: 1.3 },
      birds: { n: 4, z: -12, y: 6.8, color: 0xeef3f6, speed: 1.2, scale: 1.3, opacity: 0.85 },
      glows: [
        { x: -4, z: 8.4, n: 10, color: 0x9ff2e6, rx: 6, rz: 0.9, y: seaY + 0.15, h: 1.0, size: 0.05 },
        { x: 8, z: -0.8, n: 10, color: 0x9ff2e6, rx: 5, rz: 1.2, y: seaY + 0.15, h: 1.0, size: 0.05 },
      ],
    },
  });
}
