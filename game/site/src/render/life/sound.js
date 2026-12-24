// The Outer Sound: a cobalt harbour. Kelp rafts and floating pads, bobbing
// buoys, foam arcs, rain rings, a second jetty with a tied dinghy, a warm
// lighthouse and keeper's hut on the shore, tripod weather masts on the
// horizon, starfish and shells on the landing. The dock is at y 0.72; the sea
// is at 0.02.
import { commonLife } from './common.js';

const TAU = Math.PI * 2;

export default function dress(life) {
  const { m, rand, ctx, THREE } = life;
  const surf = (ctx._surfaces && ctx._surfaces[life.id]) || {};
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
  ctx.box(4.2, 0.12, 0.95, surf.timber ?? m.woodDark, jx, 0.42, jz, { parent: jetty });
  for (let i = 0; i < 7; i += 1) ctx.box(0.5, 0.05, 1.0, i % 2 ? (surf.timber ?? m.wood) : m.brass, jx - 1.8 + i * 0.6, 0.5, jz, { parent: jetty, cast: false });
  for (const px of [jx - 1.95, jx + 1.95]) for (const pz of [jz - 0.42, jz + 0.42]) {
    ctx.cyl(0.085, 0.12, 1.15, surf.timber ?? m.woodDark, px, 0.36, pz, { parent: jetty, seg: 7 });
    ctx.sphere(0.1, m.brass, px, 0.95, pz, { parent: jetty, seg: 7, cast: false });
  }
  ctx.torus(0.2, 0.06, m.clothCream, jx + 1.95, 0.6, jz, { parent: jetty, seg: 12, cast: false });
  // dinghy tied at the jetty
  const dinghy = ctx.group('Tied dinghy', jx + 0.6, 0.06, jz + 1.45, jetty);
  ctx.sphere(1.0, surf.timber ?? m.wood, 0, 0.12, 0, { parent: dinghy, scale: [1.5, 0.3, 0.62], seg: 16 });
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


  // ---- reference pass: manta rays, sea stacks, seals, wave crests, jetty
  //      cargo and bunting, a sweeping lighthouse beam, an anemometer mast, a
  //      mooring float line and the tide-line driftwood ------------------------

  // Two great manta rays gliding over the cobalt water.
  {
    const rayTop = life.mat(0x34488f, { roughness: 0.55, flat: true, emissive: 0x121c48, emissiveIntensity: 0.4, side: THREE.DoubleSide });
    const rayBelly = life.mat(0xf2a85a, { roughness: 0.55, flat: true, emissive: 0x6a3410, emissiveIntensity: 0.45, side: THREE.DoubleSide });
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.55, 1.9, 0, -0.12, 1.48, 0, 0.3, 0.58, 0, 0.62, 0, 0, 0.5], 3));
    wingGeo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4]);
    wingGeo.computeVertexNormals();
    const rays = [];
    const ray = (cx, cz, y0, scale, phase, dir) => {
      const g = life.group('Sound manta ray', ctx.root);
      g.position.set(cx, y0, cz);
      g.userData.noBlocker = true;
      g.scale.setScalar(scale);
      ctx.sphere(0.62, rayTop, 0, 0, 0, { parent: g, seg: 14, scale: [1.7, 0.28, 1.0], cast: false });
      ctx.sphere(0.5, rayBelly, 0, -0.07, 0.02, { parent: g, seg: 12, scale: [1.55, 0.2, 0.88], cast: false });
      for (const s of [-1, 1]) {
        ctx.tube([[0.94, -0.02, s * 0.3], [1.22, -0.05, s * 0.36], [1.36, -0.08, s * 0.3]], 0.04, rayTop, { parent: g, segments: 8, radial: 5, cast: false });
        ctx.sphere(0.045, m.iron, 0.86, 0.03, s * 0.36, { parent: g, seg: 6, cast: false });
      }
      ctx.tube([[-0.9, -0.02, 0], [-1.8, -0.1, 0.04], [-2.7, -0.06, -0.05], [-3.4, 0.02, 0.06]], 0.035, rayTop, { parent: g, segments: 18, radial: 5, cast: false });
      const wings = [];
      for (const s of [-1, 1]) {
        const w = ctx.group('Ray wing', 0.32, 0, 0, g);
        w.scale.x = s;
        ctx.mesh(wingGeo, rayTop, 0, 0.02, 0, { parent: w, cast: false });
        ctx.mesh(wingGeo, rayBelly, 0, -0.03, 0, { parent: w, cast: false });
        wings.push(w);
      }
      rays.push({ g, cx, cz, y0, phase, dir, wings });
    };
    ray(-5.5, -6.2, 3.5, 1.25, 0.3, 1);
    ray(6.0, -8.2, 4.7, 1.05, 2.1, -1);
    life.animate((t) => {
      for (const r of rays) {
        const k = t * 0.085 * r.dir + r.phase;
        const x = r.cx + Math.cos(k) * 6.4;
        const z = r.cz + Math.sin(k * 1.4) * 1.5;
        const dx = -Math.sin(k) * 6.4 * r.dir;
        const dz = Math.cos(k * 1.4) * 1.5 * 1.4 * r.dir;
        r.g.position.set(x, r.y0 + Math.sin(t * 0.7 + r.phase) * 0.24, z);
        r.g.rotation.y = Math.atan2(-dz, dx);
        r.g.rotation.z = Math.sin(t * 0.5 + r.phase) * 0.1;
        const flap = Math.sin(t * 1.1 + r.phase * 3) * 0.36;
        r.wings[0].rotation.z = -flap;
        r.wings[1].rotation.z = flap;
      }
    });
  }

  // Jutting sea stacks with foam collars and a perched gull.
  {
    const g = life.group('Sound sea stacks', ctx.root);
    g.userData.noBlocker = true;
    const rockA = life.mat(0x3f4c68, { roughness: 0.92, flat: true });
    const rockB = life.mat(0x62708a, { roughness: 0.9, flat: true });
    const foam = life.mat(0xeaf6fa, { opacity: 0.5, flat: false, polygonOffset: true, depthWrite: false });
    const stack = (x, z, s, sd) => {
      const r = life.rng(sd);
      ctx.ico(1.0 * s, rockA, x, seaY + 0.55 * s, z, { parent: g, seg: 8, scale: [1.1 + r() * 0.3, 1.35 + r() * 0.4, 0.9 + r() * 0.25], rot: [r() * 0.3, r() * TAU, r() * 0.2] });
      ctx.ico(0.66 * s, rockB, x + 0.5 * s, seaY + 0.3 * s, z + 0.18 * s, { parent: g, seg: 7, scale: [0.9, 0.9, 0.8], rot: [0.2, r() * TAU, 0.1] });
      ctx.ico(0.55 * s, rockA, x - 0.45 * s, seaY + 0.2 * s, z - 0.2 * s, { parent: g, seg: 7, scale: [1.1, 0.8, 0.9], rot: [0, r() * TAU, 0.2] });
      ctx.sphere(0.52 * s, m.moss, x + 0.1 * s, seaY + 2.02 * s, z - 0.05 * s, { parent: g, seg: 8, scale: [1.0, 0.3, 0.7] });
      flatArc(x, seaY + 0.022, z, 1.35 * s, 0.05, TAU, 0, foam, 20);
      flatArc(x + 0.2, seaY + 0.02, z + 0.1, 0.95 * s, 0.035, 1.9, 1.2, foam, 14);
    };
    stack(-9.6, -3.9, 1.15, 41);
    stack(13.9, -5.6, 0.9, 43);
    stack(15.4, -3.2, 0.62, 47);
    // A gull perched on the tall stack.
    const gull = ctx.group('Perched gull', -9.46, seaY + 2.62, -3.95, g);
    ctx.sphere(0.11, m.ceramic, 0, 0, 0, { parent: gull, seg: 8, scale: [1.5, 0.9, 0.85] });
    ctx.sphere(0.06, m.ceramic, 0.14, 0.08, 0, { parent: gull, seg: 7 });
    ctx.cone(0.022, 0.1, m.brass, 0.23, 0.075, 0, { parent: gull, seg: 5, rot: [0, 0, -Math.PI / 2] });
    ctx.cone(0.09, 0.32, m.iron, -0.16, 0.02, 0, { parent: gull, seg: 5, rot: [0, 0, Math.PI / 2 + 0.35], scale: [1, 0.5, 0.4] });
  }

  // Two harbour seals bobbing beside the moored skiff.
  {
    const g = life.group('Sound harbour seals', ctx.root);
    g.userData.noBlocker = true;
    const sealDark = life.mat(0x3a465e, { roughness: 0.42, flat: false, metalness: 0.12 });
    const sealMid = life.mat(0x5a6884, { roughness: 0.42, flat: false });
    const foam = life.mat(0xffffff, { opacity: 0.35, flat: false, polygonOffset: true, depthWrite: false });
    const seals = [];
    const seal = (x, z, s, ph) => {
      const sg = ctx.group('Seal', x, seaY, z, g);
      sg.scale.setScalar(s);
      ctx.sphere(0.34, sealDark, 0, 0.05, 0, { parent: sg, seg: 12, scale: [1.55, 0.4, 0.72] });
      ctx.sphere(0.17, sealDark, 0.42, 0.24, 0, { parent: sg, seg: 10, scale: [1.05, 0.95, 0.92] });
      ctx.sphere(0.075, sealMid, 0.56, 0.2, 0, { parent: sg, seg: 7, scale: [1.1, 0.8, 0.9] });
      ctx.sphere(0.035, m.iron, 0.63, 0.23, 0, { parent: sg, seg: 6 });
      for (const sd of [-1, 1]) {
        ctx.sphere(0.028, m.iron, 0.49, 0.28, sd * 0.1, { parent: sg, seg: 6 });
        ctx.beam([0.56, 0.18, sd * 0.05], [0.76, 0.15, sd * 0.12], 0.006, 0.004, m.clothCream, { parent: sg, seg: 4, cast: false });
      }
      flatArc(x, seaY + 0.022, z + 0.06, 0.52 * s, 0.03, TAU, 0, foam, 16);
      return { sg, x, z, ph };
    };
    seals.push(seal(-3.9, 1.25, 1.0, 0.2));
    seals.push(seal(-2.6, 1.62, 0.82, 1.9));
    life.animate((t) => {
      for (const k of seals) {
        k.sg.position.y = seaY + Math.sin(t * 0.9 + k.ph) * 0.05;
        k.sg.position.x = k.x + Math.sin(t * 0.22 + k.ph) * 0.14;
        k.sg.rotation.z = Math.sin(t * 0.6 + k.ph) * 0.08;
        k.sg.rotation.y = Math.sin(t * 0.32 + k.ph) * 0.32;
      }
    });
  }

  // Rolling whitecaps crossing the open sea.
  {
    const crestGeo = new THREE.TorusGeometry(1, 0.035, 4, 16, Math.PI * 0.62);
    const crestMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const N = 16;
    const inst = new THREE.InstancedMesh(crestGeo, crestMat, N);
    inst.frustumCulled = false; inst.castShadow = false; inst.receiveShadow = false; inst.renderOrder = 1; inst.userData.noBlocker = true;
    ctx.root.add(inst);
    const sw = [];
    for (let i = 0; i < N; i += 1) {
      sw.push({ x0: -24 + rand() * 48, z: -9 + (i % 5) * 4.1 + (rand() - 0.5) * 1.6, w: 0.9 + rand() * 1.3, sp: 0.5 + rand() * 0.6, ph: rand(), ph2: rand() * 6 });
    }
    const cC = new THREE.Color();
    const dW = new THREE.Object3D();
    life.animate((t) => {
      for (let i = 0; i < N; i += 1) {
        const w = sw[i];
        const x = ((w.x0 + t * w.sp + 24) % 48 + 48) % 48 - 24;
        const k = ((t * 0.35 + w.ph) % 1 + 1) % 1;
        const fade = Math.sin(Math.PI * k);
        dW.position.set(x, seaY + 0.03, w.z);
        dW.rotation.set(-Math.PI / 2, 0, 0.1 * Math.sin(t * 0.6 + w.ph2));
        dW.scale.set(w.w, w.w * 0.4, 1);
        dW.updateMatrix();
        inst.setMatrixAt(i, dW.matrix);
        inst.setColorAt(i, cC.setRGB(0.62 * fade, 0.82 * fade, 0.92 * fade));
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.instanceColor.needsUpdate = true;
    });
  }

  // Cargo, rope and bunting on the eastern weather jetty.
  {
    const g = life.group('Sound jetty cargo', ctx.root);
    g.userData.noBlocker = true;
    ctx.box(0.55, 0.5, 0.55, surf.timber ?? m.wood, 16.1, 0.775, 2.2, { parent: g, rot: [0, 0.25, 0] });
    ctx.box(0.58, 0.06, 0.1, m.brass, 16.1, 0.86, 2.2, { parent: g, rot: [0, 0.25, 0], cast: false });
    ctx.box(0.42, 0.36, 0.44, surf.timber ?? m.woodDark, 16.2, 1.205, 2.14, { parent: g, rot: [0, -0.15, 0] });
    ctx.box(0.5, 0.42, 0.46, surf.timber ?? m.wood, 18.9, 0.735, 2.1, { parent: g, rot: [0, 0.5, 0] });
    ctx.cyl(0.26, 0.3, 0.7, surf.timber ?? m.woodDark, 17.2, 0.875, 2.86, { parent: g, seg: 12 });
    for (const y of [0.64, 0.86, 1.08]) ctx.torus(0.27, 0.022, m.brass, 17.2, y, 2.86, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
    ctx.torus(0.22, 0.06, m.clothCream, 18.3, 0.585, 2.9, { parent: g, rot: [Math.PI / 2, 0, 0.2], seg: 12 });
    ctx.beam([16.6, 0.585, 2.05], [19.2, 0.56, 1.95], 0.035, 0.035, m.wood, { parent: g, seg: 6 });
    ctx.sphere(0.16, m.wood, 19.3, 0.56, 1.95, { parent: g, scale: [1.25, 0.2, 0.7], seg: 8 });
    ctx.cyl(0.12, 0.1, 0.26, m.copper, 17.25, 0.655, 2.02, { parent: g, seg: 10 });
    // Bunting strung between the two jetty lantern posts.
    const cord = [];
    for (let i = 0; i <= 8; i += 1) {
      const k = i / 8;
      cord.push([15.65 + 3.9 * k, 1.02 - Math.sin(Math.PI * k) * 0.22, 2.03 + Math.sin(k * 3.1) * 0.04]);
    }
    ctx.tube(cord, 0.012, m.clothCream, { parent: g, segments: 20, radial: 4, cast: false });
    for (let i = 1; i < 8; i += 1) {
      const k = i / 8;
      const fx = 15.65 + 3.9 * k, fy = 1.02 - Math.sin(Math.PI * k) * 0.22, fz = 2.03;
      const mat = i % 3 === 0 ? m.cloth : i % 3 === 1 ? m.lamp : m.clothCream;
      ctx.cone(0.11, 0.26, mat, fx, fy - 0.13, fz, { parent: g, seg: 3, rot: [Math.PI, 0, 0], cast: false, scale: [1, 1, 0.35] });
    }
  }

  // Sweeping lighthouse beam and a spinning anemometer mast on the far shore.
  {
    const bg = life.group('Sound lighthouse beam', ctx.root);
    bg.position.set(22.6, 5.6, -12.9);
    bg.userData.noBlocker = true;
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (const s of [0, 1]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.3, 0, 13, -1.6, 0, 13, 1.6, 0, 0, 0.3, 0], 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, beamMat);
      mesh.rotation.y = s * Math.PI + 0.3;
      mesh.renderOrder = 3;
      mesh.castShadow = false;
      bg.add(mesh);
    }
    life.animate((t) => { bg.rotation.y = t * 0.28; });

    const g = life.group('Sound anemometer mast', ctx.root);
    g.userData.noBlocker = true;
    const steel = life.mat(0x7c86a0, { roughness: 0.7, flat: false });
    const mx = 15.2, mz = -15.6, mh = 4.3;
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * TAU + 0.4;
      ctx.beam([mx + Math.cos(a) * 1.0, 0.12, mz + Math.sin(a) * 0.4], [mx, mh, mz], 0.04, 0.032, steel, { parent: g, seg: 5, cast: false });
    }
    ctx.beam([mx - 0.6, mh * 0.8, mz], [mx + 0.6, mh * 0.8, mz], 0.032, 0.032, steel, { parent: g, seg: 5, cast: false });
    ctx.cone(0.16, 0.42, m.coral, mx + 0.72, mh * 0.8 - 0.08, mz, { parent: g, seg: 3, rot: [0, 0, Math.PI / 2 + 0.15], cast: false, scale: [1, 1, 0.3] });
    const rotor = ctx.group('Anemometer cups', 0, 0, 0, g);
    rotor.position.set(mx, mh + 0.22, mz);
    ctx.cyl(0.025, 0.03, 0.5, steel, 0, -0.25, 0, { parent: rotor, seg: 6 });
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * TAU;
      ctx.beam([0, 0, 0], [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], 0.014, 0.012, steel, { parent: rotor, seg: 4, cast: false });
      ctx.sphere(0.075, m.brass, Math.cos(a) * 0.46, 0.01, Math.sin(a) * 0.46, { parent: rotor, seg: 7, cast: false, scale: [1, 0.7, 1] });
    }
    ctx.sphere(0.07, m.lamp, mx, mh + 0.5, mz, { parent: g, seg: 6, cast: false });
    life.animate((t) => { rotor.rotation.y = t * 2.6; });
  }

  // Tide-line driftwood, loose planks and a drifting bottle in the south gutter.
  {
    const g = life.group('Sound tide line', ctx.root);
    g.userData.noBlocker = true;
    const logMat = surf.bark ?? life.mat(0x7c6a5e, { roughness: 0.9, flat: false });
    const logMat2 = life.mat(0x988676, { roughness: 0.9, flat: false });
    const logs = [[-8.6, 7.6, 1.5, 0.1], [-2.6, 7.9, 1.1, -0.2], [4.4, 7.7, 1.4, 0.16], [10.8, 7.85, 1.2, -0.1], [13.6, 7.4, 0.9, 0.3]];
    for (const [x, z, len, ry] of logs) {
      const dx = Math.cos(ry) * len * 0.5, dz = Math.sin(ry) * len * 0.5;
      ctx.beam([x - dx, seaY + 0.055, z - dz], [x + dx, seaY + 0.055, z + dz], 0.09, 0.07, logMat, { parent: g, seg: 8 });
      ctx.beam([x + dx, seaY + 0.055, z + dz], [x + dx + Math.cos(ry + 0.5) * 0.3, seaY + 0.07, z + dz + Math.sin(ry + 0.5) * 0.3], 0.06, 0.02, logMat2, { parent: g, seg: 6, cast: false });
    }
    for (const [x, z, ry, len] of [[-4.8, 8.3, 0.4, 0.75], [6.8, 8.45, -0.3, 0.62], [12.4, 8.1, 0.8, 0.7]]) {
      ctx.box(len, 0.05, 0.16, surf.timber ?? m.wood, x, seaY + 0.045, z, { parent: g, rot: [0, -ry, 0.04], cast: false });
    }
    ctx.sphere(0.12, m.coral, 1.8, seaY + 0.06, 8.15, { parent: g, seg: 7, cast: false, scale: [1, 0.8, 1] });
    ctx.cyl(0.035, 0.05, 0.24, m.glassWarm, 8.9, seaY + 0.06, 7.6, { parent: g, seg: 7, rot: [Math.PI / 2, 0, 0.5], cast: false });
    ctx.cyl(0.022, 0.03, 0.07, m.wood, 9.02, seaY + 0.065, 7.66, { parent: g, seg: 6, rot: [Math.PI / 2, 0, 0.5], cast: false });
    const fleck = life.mat(0xeaf6fa, { opacity: 0.42, flat: false, polygonOffset: true, depthWrite: false });
    for (let i = 0; i < 10; i += 1) {
      const x = -12 + i * 2.6 + (rand() - 0.5) * 0.9, z = 7.5 + rand() * 1.2;
      life.disc(x, seaY + 0.018, z, 0.24 + rand() * 0.22, 0.04 + rand() * 0.03, fleck, { rot: rand() * TAU, seg: 8, receive: false, parent: g });
    }
  }

  // A rope of mooring floats curving off the dock's west corner.
  {
    const g = life.group('Sound mooring floats', ctx.root);
    g.userData.noBlocker = true;
    const floatMat = life.mat(0xe2503a, { roughness: 0.55, emissive: 0x3a0d08, emissiveIntensity: 0.25 });
    const floatMat2 = life.mat(0xf2e6cc, { roughness: 0.6 });
    const pts = [[-14.3, 7.1], [-15.0, 6.0], [-15.4, 4.8], [-14.9, 3.5], [-14.0, 2.4]];
    const cord = [];
    const bob = [];
    pts.forEach(([x, z], i) => {
      cord.push([x, seaY + 0.07, z]);
      const mesh = ctx.sphere(0.15, floatMat, x, seaY + 0.05, z, { parent: g, seg: 8, cast: false, scale: [1, 0.75, 1] });
      ctx.cyl(0.02, 0.025, 0.16, floatMat2, x, seaY + 0.15, z, { parent: g, seg: 5, cast: false });
      bob.push({ mesh, y: seaY + 0.05, ph: i * 1.1 });
    });
    ctx.tube(cord, 0.02, m.clothCream, { parent: g, segments: 20, radial: 4, cast: false });
    life.animate((t) => {
      for (const b of bob) b.mesh.position.y = b.y + Math.sin(t * 1.2 + b.ph) * 0.03;
    });
  }
}
