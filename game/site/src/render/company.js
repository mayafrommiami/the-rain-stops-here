// Company: the odd neighbours who live in the districts. Not the animals
// (creature-life.js) and not the residents' story cameos (asset-kit.js) —
// this is a travelling company of small storybook characters drawn from the
// cast plate (18-Company.png): a brass kettle automaton with a lantern on a
// copper pipe arm, a tall leaf-mantled butler with a tea tray, a trio of wind
// kites circling a ringing orb, a shy beetle porter, three bug-ball porters
// hauling a windsock, glow-grass fountains, and little peeking fluffballs.
//
// populateCompany(ctx, id, spec) is called at the end of buildRegion. Each
// character:
//   * stands or travels wholly OUTSIDE the district's walk rectangles (>= 0.45
//     m clear) so its meshes never become decorBlockers inside the lane;
//   * is grounded by a downward raycast on the district that was just built,
//     so nothing floats or sinks;
//   * has a seeded idle/travel behaviour and a reaction to Purl (look, hop,
//     greet, bow, scatter, hide behind a leaf cloak, peek, peep and shuffle
//     away), using hysteresis for the shy ones;
//   * is driven by one allocation-free animated callback registered with
//     ctx.addAnimated(ctx.root, fn).
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const angDelta = (a, b) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  else if (d < -Math.PI) d += TAU;
  return d;
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (rng, a, b) => a + rng() * (b - a);

/** 1 = eye open, dips smoothly to ~0.12 for a moment every `period` seconds. */
function blinkK(t, phase, period = 4) {
  const k = (((t + phase) % period) + period) % period;
  const w = 0.14;
  if (k < period - w) return 1;
  const u = (k - (period - w)) / w;
  return 1 - 0.88 * Math.sin(Math.PI * u);
}

// ---------------------------------------------------------------------------
// Geometry and material kit (fresh per district so dispose() can free it all)
// ---------------------------------------------------------------------------

function makeGeo() {
  const cache = new Map();
  const get = (key, make) => {
    let g = cache.get(key);
    if (!g) { g = make(); cache.set(key, g); }
    return g;
  };
  return {
    box: (w, h, d) => get(`box:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d)),
    cyl: (rt, rb, h, seg = 10, open = false) => get(`cyl:${rt}:${rb}:${h}:${seg}:${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)),
    sph: (r, seg = 10) => get(`sph:${r}:${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.72)))),
    ico: (r, detail = 1) => get(`ico:${r}:${detail}`, () => new THREE.IcosahedronGeometry(r, detail)),
    cone: (r, h, seg = 7) => get(`cone:${r}:${h}:${seg}`, () => new THREE.ConeGeometry(r, h, seg)),
    torus: (r, tube, radial = 6, seg = 18, arc = TAU) => get(`tor:${r}:${tube}:${radial}:${seg}:${arc}`, () => new THREE.TorusGeometry(r, tube, radial, seg, arc)),
    circle: (r, seg = 20) => get(`cir:${r}:${seg}`, () => new THREE.CircleGeometry(r, seg)),
    leaf: () => get('leaf', () => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 0, -0.14, 0.26, 0.035, 0, 0.72, 0,
        0.14, 0.26, 0.035, 0, 0.38, -0.035,
      ], 3));
      geo.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
      geo.computeVertexNormals();
      return geo;
    }),
  };
}

function makeMats(ctx) {
  const m = ctx.materials || {};
  const cache = new Map();
  const std = (hex, o = {}) => {
    const key = `s:${hex}:${o.rough ?? ''}:${o.metal ?? ''}:${o.emissive ?? ''}:${o.ei ?? ''}:${o.flat ? 1 : 0}:${o.opacity ?? ''}:${o.side ?? ''}:${o.depthWrite ?? ''}`;
    if (!cache.has(key)) {
      cache.set(key, new THREE.MeshStandardMaterial({
        color: hex, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0,
        emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 0,
        flatShading: !!o.flat,
        transparent: o.opacity !== undefined, opacity: o.opacity ?? 1,
        side: o.side ?? THREE.FrontSide, depthWrite: o.depthWrite !== false,
      }));
    }
    return cache.get(key);
  };
  const basic = (hex, o = {}) => {
    const key = `b:${hex}:${o.opacity ?? ''}:${o.depthWrite ?? ''}:${o.side ?? ''}:${o.additive ? 1 : 0}`;
    if (!cache.has(key)) {
      cache.set(key, new THREE.MeshBasicMaterial({
        color: hex, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1,
        depthWrite: o.depthWrite !== false, side: o.side ?? THREE.FrontSide,
        blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
    }
    return cache.get(key);
  };
  const phys = (hex, o = {}) => {
    const key = `p:${hex}:${o.rough ?? ''}:${o.clearcoat ?? ''}`;
    if (!cache.has(key)) cache.set(key, new THREE.MeshPhysicalMaterial({ color: hex, roughness: o.rough ?? 0.15, metalness: 0, clearcoat: o.clearcoat ?? 0.9, clearcoatRoughness: 0.15 }));
    return cache.get(key);
  };
  return {
    m, std, basic, phys,
    copper: std(0xb56b3c, { rough: 0.34, metal: 0.7 }),
    brass: m.brass ?? std(0xd9a64a, { rough: 0.35, metal: 0.6 }),
    terracotta: m.terracotta ?? std(0xb5502e, { rough: 0.72 }),
    bark: std(0x6b5a44, { rough: 0.9 }),
    barkDark: std(0x463a2c, { rough: 0.9 }),
    leafMid: m.leaf ?? std(0x5f9a4a, { rough: 0.8, flat: true }),
    leafGold: m.leafGold ?? std(0xc9a94a, { rough: 0.8, flat: true }),
    leafViolet: m.leafViolet ?? std(0x8f7ad0, { rough: 0.8, flat: true }),
    leafPale: std(0xcfe6a8, { rough: 0.78, flat: true }),
    leafTeal: std(0x4f9482, { rough: 0.8, flat: true }),
    leafDeep: std(0x2c6a50, { rough: 0.82, flat: true }),
    cream: std(0xf3e6c8, { rough: 0.7 }),
    clothCream: m.clothCream ?? std(0xefe0c2, { rough: 0.85 }),
    cobalt: std(0x3d4c82, { rough: 0.86 }),
    flag: m.flag ?? std(0xc8553a, { rough: 0.8 }),
    sockRed: std(0xc4563a, { rough: 0.8, side: THREE.DoubleSide }),
    sockCream: std(0xf2e2c4, { rough: 0.85, side: THREE.DoubleSide }),
    moss: m.moss ?? std(0x6a8a4a, { rough: 0.95, flat: true }),
    stone: m.stoneDark ?? std(0x6a6a70, { rough: 0.95, flat: true }),
    iron: m.iron ?? std(0x3a3d48, { rough: 0.6, metal: 0.4 }),
    wood: m.wood ?? std(0x9a6a3a, { rough: 0.85 }),
    woodDark: m.woodDark ?? std(0x5a3a22, { rough: 0.85 }),
    shellBrown: std(0x9a6238, { rough: 0.75 }),
    shellDark: std(0x55362a, { rough: 0.8 }),
    peach: std(0xe9bd8e, { rough: 0.78 }),
    satchel: std(0xb3814f, { rough: 0.72 }),
    eye: phys(0x15141c, { rough: 0.1, clearcoat: 1 }),
    glint: basic(0xfff6dc),
    mouth: std(0x4a2a34, { rough: 0.7 }),
    blush: basic(0xf29a86, { opacity: 0.55, depthWrite: false }),
    pink: basic(0xf7b8b0, { opacity: 0.9 }),
    /** Fresh per-instance materials for things whose glow is animated. */
    glowWarm: () => new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb24a, emissiveIntensity: 2.2, roughness: 0.4 }),
    puffMat: () => new THREE.MeshBasicMaterial({ color: 0xf6efe2, transparent: true, opacity: 0, depthWrite: false }),
  };
}

function add(parent, geometry, material, x = 0, y = 0, z = 0, o = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (o.rot) mesh.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
  if (o.scale) {
    if (Array.isArray(o.scale)) mesh.scale.set(o.scale[0], o.scale[1], o.scale[2]);
    else mesh.scale.setScalar(o.scale);
  }
  mesh.castShadow = o.cast !== false;
  mesh.receiveShadow = o.receive !== false;
  parent.add(mesh);
  return mesh;
}

function makeTree(ctx) {
  const root = ctx.root;
  return {
    add,
    box: (p, w, h, d, mat, x, y, z, o) => add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z, o),
    cyl: (p, rt, rb, h, mat, x, y, z, o = {}) => add(p, new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 10), mat, x, y, z, o),
    sph: (p, r, mat, x, y, z, o = {}) => add(p, new THREE.SphereGeometry(r, o.seg ?? 10, Math.max(6, Math.round((o.seg ?? 10) * 0.72))), mat, x, y, z, o),
    ico: (p, r, detail, mat, x, y, z, o) => add(p, new THREE.IcosahedronGeometry(r, detail), mat, x, y, z, o),
    cone: (p, r, h, mat, x, y, z, o = {}) => add(p, new THREE.ConeGeometry(r, h, o.seg ?? 7), mat, x, y, z, o),
    torus: (p, r, tube, mat, x, y, z, o = {}) => add(p, new THREE.TorusGeometry(r, tube, o.rad ?? 6, o.seg ?? 18, o.arc ?? TAU), mat, x, y, z, o),
    tube(p, pts, radius, mat, o = {}) {
      const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])));
      return add(p, new THREE.TubeGeometry(curve, o.seg ?? 14, radius, o.rad ?? 5, false), mat, 0, 0, 0, { cast: o.cast });
    },
    /** Cylinder between two points (thicker at a, thinner at b). */
    stick(p, a, b, r0, r1, mat, seg = 6, o = {}) {
      const start = new THREE.Vector3(a[0], a[1], a[2]);
      const end = new THREE.Vector3(b[0], b[1], b[2]);
      const delta = end.clone().sub(start);
      const len = delta.length();
      const mesh = add(p, new THREE.CylinderGeometry(r1, r0, len, seg), mat, 0, 0, 0, o);
      mesh.position.copy(start).addScaledVector(delta, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
      return mesh;
    },
    /** A leaf hanging from a shoulder ring at yaw around +y, tilted out by `droop`. */
    hangLeaf(p, geo, mat, yaw, r, y, droop, scale) {
      const g = new THREE.Group();
      g.position.set(Math.sin(yaw) * r, y, Math.cos(yaw) * r);
      g.rotation.y = yaw;
      p.add(g);
      return add(g, geo.leaf(), mat, 0, 0, 0, { rot: [Math.PI - droop, 0, 0], scale, cast: false, receive: false });
    },
    /** Two glossy eyes plus catchlights in one little pivot group (for blinking). */
    eye(p, k, geo, r, x, y, z, out, sc = [1, 1.2, 0.62]) {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      p.add(g);
      add(g, geo.sph(r, 12), k.eye, 0, 0, 0, { scale: sc, cast: false, receive: false });
      add(g, geo.sph(r * 0.34, 6), k.glint, -r * 0.26, r * 0.32, r * 0.45, { cast: false, receive: false });
      add(g, geo.sph(r * 0.15, 5), k.glint, r * 0.3, -r * 0.22, r * 0.5, { cast: false, receive: false });
      if (out) out.push({ g, base: 1 });
      return g;
    },
  };
}

// ---------------------------------------------------------------------------
// Placement helpers
// ---------------------------------------------------------------------------

/** True when (x, z) is at least `pad` metres outside every walk rectangle. */
function safeSpot(ctx, x, z, pad = 0.45) {
  const rects = ctx.walkAreas || [];
  for (const r of rects) {
    if (x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad) return false;
  }
  return true;
}

function routeSafe(ctx, x0, x1, z, pad = 0.45) {
  const n = Math.max(2, Math.ceil(Math.abs(x1 - x0) / 0.5));
  for (let i = 0; i <= n; i += 1) {
    const x = x0 + (x1 - x0) * (i / n);
    if (!safeSpot(ctx, x, z, pad)) return false;
  }
  return true;
}

/** Downward raycast over the district that was just built (real surface heights). */
function makeGround(ctx) {
  const rc = new THREE.Raycaster();
  rc.far = 40;
  const down = new THREE.Vector3(0, -1, 0);
  const origin = new THREE.Vector3();
  let ready = false;
  const shown = (o) => {
    let p = o;
    while (p && p !== ctx.root) {
      if (p.visible === false) return false;
      p = p.parent;
    }
    return true;
  };
  return (x, z, fallback = 0, maxY = 2.4) => {
    if (!ready) { ctx.root.updateMatrixWorld(true); ready = true; }
    origin.set(x, 16, z);
    rc.set(origin, down);
    let hits;
    try { hits = rc.intersectObject(ctx.root, true); } catch (err) { return fallback; }
    for (const h of hits) {
      const o = h.object;
      if (!o || !o.isMesh || o.isInstancedMesh) continue;
      if (!shown(o)) continue;
      const mt = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mt) continue;
      if (mt.transparent && (mt.opacity ?? 1) < 0.6) continue;
      if (h.point.y > maxY || h.point.y < -0.6) continue;
      return h.point.y;
    }
    return fallback;
  };
}

/** Purl's position in district-local coordinates, or null when she is elsewhere. */
function localPlayer(ctx, state) {
  const p = state && state.player;
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
  if (p.region && ctx.id && p.region !== ctx.id) return null;
  const r = ctx.root.position;
  return { x: p.x - r.x, z: p.z - r.z };
}

// ---------------------------------------------------------------------------
// 1. Old Kettle — the brass kettle automaton with a lantern on a pipe arm
// ---------------------------------------------------------------------------

function buildKettle(ctx, k, geo, ground, o) {
  const x = o.x, z = o.z, half = o.half ?? 0.95;
  if (!routeSafe(ctx, x - half, x + half, z)) { console.warn('Company: kettle spot is inside a walk area', x, z); return false; }
  const y = ground(x, z, o.fallbackY ?? 0.16, 0.8);
  const rand = ctx.rand;
  const g = ctx.group('Old Kettle automaton', x, y, z, ctx.root);

  // four stubby legs with brass shoes (planted; the body rocks above them)
  for (const [lx, lz] of [[-0.25, -0.16], [0.25, -0.16], [-0.25, 0.16], [0.25, 0.16]]) {
    k.cyl(g, 0.045, 0.06, 0.26, k.iron, lx, 0.16, lz, { seg: 8, rot: [0, 0, lx > 0 ? -0.08 : 0.08] });
    k.sph(g, 0.085, k.brass, lx * 1.06, 0.05, lz, { scale: [1.15, 0.55, 1.25], seg: 8 });
  }

  const rocker = ctx.group('kettle rocker', 0, 0, 0, g);
  // pot-belly in glazed terracotta with brass bands
  k.sph(rocker, 0.5, k.terracotta, 0, 0.74, 0, { scale: [0.98, 1.02, 0.94], seg: 18 });
  k.torus(rocker, 0.47, 0.032, k.brass, 0, 0.74, 0, { rot: [Math.PI / 2, 0, 0], scale: [0.99, 0.95, 1], seg: 24 });
  k.torus(rocker, 0.5, 0.026, k.brass, 0, 0.74, 0, { scale: [0.97, 1.0, 0.94], seg: 22 });
  // painted cream-and-brass studs
  for (const [sx, sy, sz] of [[-0.2, 0.6, 0.43], [0.21, 0.57, 0.42], [0.02, 0.95, 0.46], [-0.3, 0.86, 0.34]]) {
    k.sph(rocker, 0.055, k.cream, sx, sy, sz, { scale: [1.15, 1.15, 0.4], seg: 8, cast: false });
    k.sph(rocker, 0.03, k.brass, sx, sy, sz + 0.012, { scale: [1, 1, 0.5], seg: 6, cast: false });
  }
  // pressure gauge on the front-left
  const dial = ctx.group('kettle gauge', -0.25, 0.95, 0.39, rocker);
  k.cyl(dial, 0.125, 0.125, 0.03, k.cream, 0, 0, 0, { rot: [Math.PI / 2, 0, 0], seg: 16, cast: false });
  k.torus(dial, 0.13, 0.022, k.brass, 0, 0, 0.012, { seg: 20 });
  const needlePivot = ctx.group('kettle needle', 0, 0, 0.022, dial);
  k.box(needlePivot, 0.022, 0.1, 0.012, k.sockRed, 0, 0.035, 0, { cast: false });
  k.sph(needlePivot, 0.02, k.brass, 0, 0, 0.004, { seg: 6, cast: false });
  // docile glass eyes
  const eyes = [];
  for (const ex of [-0.15, 0.15]) k.eye(rocker, k, geo, 0.052, ex, 1.03, 0.385, eyes, [1, 1.1, 0.55]);
  // collar, lid, crown, spire and a little pennant
  k.cyl(rocker, 0.24, 0.31, 0.11, k.brass, 0, 1.235, 0, { seg: 14 });
  k.sph(rocker, 0.3, k.terracotta, 0, 1.34, 0, { scale: [1, 0.56, 1], seg: 14 });
  k.torus(rocker, 0.19, 0.03, k.brass, 0, 1.45, 0, { rot: [Math.PI / 2, 0, 0], seg: 18 });
  k.cyl(rocker, 0.03, 0.05, 0.2, k.brass, 0, 1.6, 0, { seg: 8 });
  k.sph(rocker, 0.055, k.brass, 0, 1.72, 0, { seg: 8 });
  k.box(rocker, 0.17, 0.1, 0.012, k.flag, 0.1, 1.66, 0, { cast: false });
  // little vent spout at the back-right (steam)
  k.tube(rocker, [[0.2, 1.2, 0.04], [0.34, 1.4, 0.02], [0.42, 1.58, 0]], 0.05, k.brass, { seg: 10, rad: 6 });

  // the long copper pipe arm, pivoting at the shoulder
  const armPivot = ctx.group('kettle pipe arm', 0.34, 1.12, 0, rocker);
  k.tube(armPivot, [[0, 0, 0], [0.16, 0.42, 0], [0.12, 0.86, 0], [-0.2, 1.14, 0], [-0.62, 1.12, 0], [-0.92, 0.9, 0]], 0.055, k.copper, { seg: 26, rad: 6 });
  for (const [cx, cy, cr] of [[0.13, 0.3, 0.2], [0.13, 0.72, 0.05], [-0.34, 1.125, 0.0]]) k.torus(armPivot, 0.062, 0.018, k.brass, cx, cy, 0, { rot: [0, 0, cr], seg: 12, rad: 5 });
  // the hanging lantern
  const lanternPivot = ctx.group('kettle lantern', -0.92, 0.87, 0, armPivot);
  k.cyl(lanternPivot, 0.012, 0.012, 0.2, k.brass, 0, -0.1, 0, { seg: 5 });
  k.cone(lanternPivot, 0.14, 0.1, k.brass, 0, -0.22, 0, { seg: 10 });
  const bulbMat = k.glowWarm();
  k.sph(lanternPivot, 0.105, bulbMat, 0, -0.32, 0, { seg: 10, cast: false });
  k.torus(lanternPivot, 0.075, 0.02, k.brass, 0, -0.41, 0, { rot: [Math.PI / 2, 0, 0], seg: 12 });
  k.sph(lanternPivot, 0.028, k.brass, 0, -0.435, 0, { seg: 6 });
  const light = new THREE.PointLight(0xffc27a, 0.9, 4.4, 2);
  light.position.set(0, -0.32, 0);
  lanternPivot.add(light);
  // steam puffs from the vent
  const puffs = [];
  for (let i = 0; i < 3; i += 1) {
    const pm = k.puffMat();
    const mesh = k.sph(rocker, 0.09, pm, 0.42, 1.6, 0, { seg: 7, cast: false, receive: false });
    puffs.push({ mesh, pm, ph: i / 3 });
  }

  let px = 0, dir = 1, mode = 'pause', modeT = 1.1 + rand() * 1.5, phase = 0, hop = 0, wasNear = false, steam = 0;
  const rest = 1.6 + rand() * 1.2;
  ctx.addAnimated(ctx.root, (t, dt, state) => {
    const d = Math.min(0.1, Math.max(0, dt || 0));
    const p = localPlayer(ctx, state);
    const dist = p ? Math.hypot(p.x - g.position.x, p.z - g.position.z) : 1e9;
    const near = dist < 4.6;
    if (near && !wasNear) { hop = 0.11; steam = 1; }
    wasNear = near;
    if (!near) {
      if (mode === 'pause') { modeT -= d; if (modeT <= 0) mode = 'shuffle'; }
      else {
        px += dir * 0.3 * d;
        if (px > half) { px = half; dir = -1; mode = 'pause'; modeT = rest; }
        else if (px < -half) { px = -half; dir = 1; mode = 'pause'; modeT = rest; }
      }
    }
    hop = Math.max(0, hop - 2.6 * d);
    g.position.x = x + px;
    g.position.y = y + hop;
    const walking = mode === 'shuffle' && !near;
    const wantYaw = near && p ? Math.atan2(p.x - g.position.x, p.z - g.position.z) : (walking ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : g.rotation.y);
    g.rotation.y += angDelta(wantYaw, g.rotation.y) * Math.min(1, d * 6);
    if (walking) phase += d * 7.2;
    rocker.rotation.z = Math.sin(phase) * 0.07 * (walking ? 1 : 0) + Math.sin(t * 1.3) * 0.012;
    rocker.position.y = walking ? Math.abs(Math.sin(phase)) * 0.045 : 0;
    rocker.rotation.x = near ? 0.1 + Math.sin(t * 8) * 0.02 : (walking ? 0.05 : 0.02);
    armPivot.rotation.z = Math.sin(t * 1.25) * 0.05 - (near ? 0.16 + Math.sin(t * 4.6) * 0.08 : 0);
    armPivot.rotation.x = Math.sin(t * 0.9) * 0.03;
    lanternPivot.rotation.z = -armPivot.rotation.z * 0.85 + Math.sin(t * 2.1 + 0.6) * 0.08;
    lanternPivot.rotation.x = Math.sin(t * 1.7) * 0.06 + (near ? 0.08 : 0);
    const glow = 0.25 * Math.sin(t * 5.3);
    bulbMat.emissiveIntensity = 2.0 + glow + (near ? 0.9 : 0);
    light.intensity = 0.85 + glow * 0.3 + (near ? 0.45 : 0);
    needlePivot.rotation.z = 0.5 + Math.sin(t * 2.6) * 0.2 + (near ? 0.35 : 0);
    for (let i = 0; i < eyes.length; i += 1) eyes[i].g.scale.y = blinkK(t, 0.4 + i * 0.05, 4.1);
    steam = Math.max(0, steam - d * 1.3);
    for (let i = 0; i < puffs.length; i += 1) {
      const pf = puffs[i];
      const kk = (((t / (1.9 - steam * 0.7) + pf.ph) % 1) + 1) % 1;
      pf.mesh.position.set(0.42 + kk * 0.16 + Math.sin(t * 2 + i) * 0.04, 1.6 + kk * (0.5 + steam * 0.45), 0.02 + kk * 0.06);
      const sc = 0.7 + kk * 1.5 + steam * 0.5;
      pf.mesh.scale.set(sc, sc * 0.85, sc);
      pf.pm.opacity = (0.2 + steam * 0.28) * Math.sin(Math.PI * kk) * Math.min(1, kk * 5);
    }
  });
  return true;
}

// ---------------------------------------------------------------------------
// 2. Shy peekers — little fluffballs peeking over a stone; duck when close
// ---------------------------------------------------------------------------

function buildPeeker(ctx, k, geo, ground, o) {
  const x = o.x, z = o.z, pad = o.pad ?? 0.45;
  if (!safeSpot(ctx, x, z, pad) || !safeSpot(ctx, x + 0.35, z, pad) || !safeSpot(ctx, x - 0.35, z, pad)) {
    console.warn('Company: peeker spot is inside a walk area', x, z);
    return false;
  }
  const y = ground(x, z, o.fallbackY ?? 0, o.maxY ?? 1.2);
  const rand = ctx.rand;
  const g = ctx.group('Shy peeker', x, y, z, ctx.root);
  const fur = k.std(o.fur ?? 0xf0d2a8, { rough: 0.92 });
  const furD = k.std(o.furDark ?? 0xb98d5e, { rough: 0.92 });
  const bellyM = k.std(o.belly ?? 0xfbf0dc, { rough: 0.85 });
  const rockM = o.rock === 'ice' ? k.std(0xd7e4ff, { rough: 0.3, metal: 0.05, emissive: 0x33406a, ei: 0.25 })
    : o.rock === 'iron' ? k.iron
      : o.rock === 'moss' ? k.moss : k.stone;

  // on open water it sits on a floating lily pad with a second pad beside it
  if (o.lily) {
    const padM = k.std(0x4f8a4f, { rough: 0.8, flat: false });
    const padM2 = k.std(0x6fa25a, { rough: 0.8, flat: false });
    k.sph(g, 0.36, padM, 0.0, 0.02, -0.12, { scale: [1, 0.06, 0.9], seg: 16, cast: false });
    k.sph(g, 0.3, padM2, -0.42, 0.02, 0.08, { scale: [1, 0.06, 0.85], seg: 14, cast: false });
  }
  // the stone it hides behind (camera side)
  k.ico(g, 0.27, 1, rockM, 0.02, 0.15, 0.22, { scale: [1.2, 0.72, 0.9], rot: [0.1, 0.5, 0.06] });
  if (o.rock === 'ice') k.sph(g, 0.14, k.std(0xf2f6ff, { rough: 0.25 }), -0.16, 0.22, 0.16, { scale: [0.9, 0.4, 0.8], seg: 8, cast: false });
  else k.sph(g, 0.2, k.moss, -0.2, 0.2, 0.12, { scale: [0.9, 0.35, 0.8], seg: 8, cast: false });
  // leaf tufts either side
  add(g, geo.leaf(), k.leafMid, -0.3, 0.0, 0.02, { scale: 0.34, rot: [0.1, 0.6, 0.3], cast: false });
  add(g, geo.leaf(), k.leafPale, 0.3, 0.0, -0.02, { scale: 0.3, rot: [0.15, -0.6, -0.35], cast: false });
  if (o.rock === 'ice') {
    add(g, geo.leaf(), k.std(0xdfe8ff, { rough: 0.3 }), -0.24, 0.14, 0.3, { scale: 0.26, rot: [0.3, 0.9, 0.5], cast: false });
  }

  // the critter, tucked behind the stone
  const critter = ctx.group('peeker body', 0, 0, -0.14, g);
  add(critter, geo.circle(0.2, 16), k.basic(0x0c0c14, { opacity: 0.22, depthWrite: false }), 0, 0.012, 0.02, { rot: [-Math.PI / 2, 0, 0], scale: [1, 0.9, 1], cast: false, receive: false });
  for (const fx of [-0.07, 0.07]) k.sph(critter, 0.055, furD, fx, 0.05, 0.06, { scale: [1, 0.7, 1.35], seg: 8 });
  k.sph(critter, 0.185, fur, 0, 0.21, 0, { scale: [1, 0.96, 0.92], seg: 14 });
  k.sph(critter, 0.13, bellyM, 0, 0.18, 0.115, { scale: [0.86, 0.86, 0.5], seg: 10, cast: false });
  k.sph(critter, 0.075, furD, 0, 0.17, -0.185, { scale: [1, 0.9, 0.8], seg: 8 }); // tail puff
  const earL = ctx.group('peeker ear L', -0.085, 0.345, -0.01, critter);
  k.cone(earL, 0.055, 0.17, furD, 0, 0.08, 0, { rot: [0.1, 0, 0.3], seg: 6 });
  k.cone(earL, 0.03, 0.1, k.pink, -0.005, 0.07, 0.025, { rot: [0.1, 0, 0.3], seg: 5, cast: false });
  const earR = ctx.group('peeker ear R', 0.085, 0.345, -0.01, critter);
  k.cone(earR, 0.055, 0.17, furD, 0, 0.08, 0, { rot: [0.1, 0, -0.3], seg: 6 });
  k.cone(earR, 0.03, 0.1, k.pink, 0.005, 0.07, 0.025, { rot: [0.1, 0, -0.3], seg: 5, cast: false });
  const eyes = [];
  for (const ex of [-0.078, 0.078]) k.eye(critter, k, geo, 0.06, ex, 0.235, 0.15, eyes, [1, 1.15, 0.62]);
  for (const cx of [-0.14, 0.14]) k.sph(critter, 0.04, k.blush, cx, 0.17, 0.125, { scale: [1, 0.6, 0.3], seg: 6, cast: false, receive: false });
  k.sph(critter, 0.016, k.mouth, 0, 0.155, 0.172, { scale: [1, 1.2, 0.5], seg: 6, cast: false });

  const ph = rand() * 6.28;
  let hideK = 0, hidden = false, tell = 0;
  ctx.addAnimated(ctx.root, (t, dt, state) => {
    const d = Math.min(0.1, Math.max(0, dt || 0));
    const p = localPlayer(ctx, state);
    const dist = p ? Math.hypot(p.x - x, p.z - z) : 1e9;
    if (!hidden && dist < 1.8) { hidden = true; tell = 0.3; }
    else if (hidden && dist > 3.0) hidden = false;
    hideK = damp(hideK, hidden ? 1 : 0, hidden ? 11 : 2.2, d);
    tell = Math.max(0, tell - d);
    // while hidden, pop up briefly every ~1.7 s to peek again
    const s = Math.sin((t * TAU) / 1.7 + ph);
    const pulse = hidden ? clamp((s - 0.55) / 0.45, 0, 1) : 0;
    const pep = 1 - hideK;
    const alert = tell > 0 ? Math.sin((tell / 0.3) * Math.PI) : 0;
    const breathe = Math.sin(t * 2.1 + ph) * 0.006;
    critter.position.y = lerp(-0.13, 0.03 + alert * 0.05, pep) + breathe + pulse * 0.07 * hideK;
    critter.scale.y = lerp(0.84, 1, pep) + alert * 0.06;
    const squash = 1 + hideK * 0.1;
    critter.scale.x = squash;
    critter.scale.z = squash;
    const look = p && pep > 0.35 ? clamp(angDelta(Math.atan2(p.x - x, p.z - z), g.rotation.y), -0.75, 0.75) : Math.sin(t * 0.5 + ph) * 0.3;
    critter.rotation.y = look * 0.8 * pep;
    critter.rotation.z = Math.sin(t * 0.9 + ph) * 0.055 * pep;
    const earFold = lerp(1.1, 0, pep);
    const twitch = Math.sin(t * 2.6 + ph) * 0.12 * pep + alert * 0.35;
    earL.rotation.z = earFold + twitch;
    earR.rotation.z = -earFold - twitch;
    const squint = lerp(0.45, 1, pep) * (1 + alert * 0.25);
    const period = hidden ? 4.8 : 3.3;
    for (let i = 0; i < eyes.length; i += 1) eyes[i].g.scale.y = squint * blinkK(t, ph + i * 0.06, period);
  });
  return true;
}

// ---------------------------------------------------------------------------
// 3. Leaf-mantled butler — tall stilt-walker with a teapot tray
// ---------------------------------------------------------------------------

function buildButler(ctx, k, geo, ground, o) {
  const x = o.x, z = o.z, half = o.half ?? 1.5;
  if (!routeSafe(ctx, x - half, x + half, z)) { console.warn('Company: butler route is inside a walk area', x, z); return false; }
  const y = ground(x, z, o.fallbackY ?? -0.08, 0.5);
  const rand = ctx.rand;
  const g = ctx.group('Leaf-mantled butler', x, y, z, ctx.root);

  // four thin stilt legs
  const legs = [];
  for (const [lx, lz, off] of [[-0.15, 0.1, 0], [0.15, 0.1, Math.PI], [-0.15, -0.1, Math.PI], [0.15, -0.1, 0]]) {
    const piv = ctx.group('butler leg', lx, 1.32, lz, g);
    k.cyl(piv, 0.026, 0.034, 0.64, k.bark, 0, -0.32, 0, { seg: 6 });
    k.sph(piv, 0.045, k.brass, 0, -0.65, 0, { seg: 7 });
    k.cyl(piv, 0.02, 0.028, 0.62, k.bark, 0.012, -0.96, 0.012, { seg: 6 });
    k.sph(piv, 0.06, k.brass, 0.022, -1.29, 0.03, { scale: [1.1, 0.5, 1.6], seg: 7 });
    legs.push({ piv, off });
  }

  // upper body, pivoting at the hips
  const upper = ctx.group('butler upper', 0, 1.3, 0, g);
  k.sph(upper, 0.2, k.bark, 0, 0.14, 0, { scale: [0.85, 1.25, 0.8], seg: 12 });
  k.sph(upper, 0.17, k.bark, 0, 0.46, 0, { scale: [0.95, 1.25, 0.82], seg: 12 });
  k.sph(upper, 0.02, k.brass, 0, 0.52, 0.135, { seg: 6 });
  k.sph(upper, 0.02, k.brass, 0, 0.38, 0.14, { seg: 6 });
  k.sph(upper, 0.26, k.leafMid, 0, 0.72, -0.02, { scale: [1.02, 0.5, 0.85], seg: 12 });
  k.cyl(upper, 0.045, 0.06, 0.28, k.bark, 0, 0.9, 0.01, { seg: 8 });

  const headPivot = ctx.group('butler head', 0, 1.06, 0.02, upper);
  k.sph(headPivot, 0.15, k.leafPale, 0, 0.07, 0, { scale: [0.82, 1.15, 0.88], seg: 12 });
  k.sph(headPivot, 0.105, k.cream, 0, 0.045, 0.07, { scale: [0.8, 0.9, 0.6], seg: 10 });
  k.cone(headPivot, 0.07, 0.2, k.leafMid, 0, 0.22, -0.04, { rot: [-0.35, 0, 0], seg: 6 });
  const eyes = [];
  for (const ex of [-0.06, 0.06]) k.eye(headPivot, k, geo, 0.036, ex, 0.085, 0.135, eyes, [1, 1.2, 0.62]);
  k.box(headPivot, 0.045, 0.008, 0.012, k.mouth, 0, 0.03, 0.155, { cast: false });
  const antennae = [];
  for (const side of [-1, 1]) {
    const ap = ctx.group('butler antenna', side * 0.05, 0.17, 0, headPivot);
    k.tube(ap, [[0, 0, 0], [side * 0.05, 0.2, 0.02], [side * 0.09, 0.38, 0.1], [side * 0.07, 0.5, 0.22]], 0.011, k.bark, { seg: 14, rad: 5, cast: false });
    k.sph(ap, 0.032, k.leafGold, side * 0.07, 0.5, 0.22, { seg: 7, cast: false });
    antennae.push({ ap, side });
  }

  // layered leaf cloak hanging from the shoulders (open at the front)
  const cloak = ctx.group('butler cloak', 0, 0.72, -0.02, upper);
  const cloakMats = [k.leafMid, k.leafPale, k.leafGold, k.leafTeal, k.leafPale, k.leafViolet];
  const rows = [[0.2, 0.02, 0.55, 0.8, 9], [0.25, -0.24, 0.42, 0.86, 10], [0.3, -0.56, 0.3, 0.92, 11], [0.3, -0.88, 0.2, 0.82, 9]];
  rows.forEach(([r, yy, droop, sc, n], ri) => {
    for (let i = 0; i < n; i += 1) {
      const yaw = 0.72 + (i / (n - 1)) * (TAU - 1.44) + (rand() - 0.5) * 0.12;
      k.hangLeaf(cloak, geo, cloakMats[(i + ri) % cloakMats.length], yaw, r * (0.9 + rand() * 0.25), yy + (rand() - 0.5) * 0.05, droop + (rand() - 0.5) * 0.15, sc * (0.9 + rand() * 0.22));
    }
  });
  // wisteria strands down the back
  for (const [wx, wl] of [[-0.16, 0.72], [0.02, 0.86], [0.2, 0.68]]) {
    k.tube(cloak, [[wx, 0.02, -0.24], [wx * 1.1, -wl * 0.5, -0.3], [wx * 0.9, -wl, -0.24]], 0.018, k.leafViolet, { seg: 10, rad: 5, cast: false });
    for (let j = 0; j < 4; j += 1) k.sph(cloak, 0.035, k.leafViolet, wx * (1.02 + 0.04 * j), -wl * (0.35 + 0.2 * j), -0.285 - 0.01 * j, { scale: [0.8, 1.25, 0.8], seg: 6, cast: false });
  }

  // tray, teapot and cup held out in front
  const trayPivot = ctx.group('butler tray', 0, 0.6, 0.14, upper);
  k.stick(trayPivot, [-0.2, 0.06, -0.12], [-0.2, 0.2, 0.2], 0.03, 0.026, k.bark, 6);
  k.stick(trayPivot, [0.2, 0.06, -0.12], [0.2, 0.2, 0.2], 0.03, 0.026, k.bark, 6);
  k.cyl(trayPivot, 0.28, 0.28, 0.028, k.brass, 0, 0.2, 0.24, { seg: 18 });
  k.torus(trayPivot, 0.28, 0.016, k.brass, 0, 0.2, 0.24, { rot: [Math.PI / 2, 0, 0], seg: 18 });
  const potMat = k.std(0x8f86c8, { rough: 0.4 });
  k.sph(trayPivot, 0.085, potMat, 0.08, 0.3, 0.24, { scale: [1, 0.86, 1], seg: 10 });
  k.stick(trayPivot, [0.13, 0.3, 0.24], [0.22, 0.36, 0.25], 0.024, 0.016, potMat, 6);
  k.sph(trayPivot, 0.025, k.brass, 0.08, 0.375, 0.24, { seg: 6 });
  k.torus(trayPivot, 0.055, 0.014, k.brass, 0.0, 0.31, 0.24, { rot: [0, 0, Math.PI / 2], arc: Math.PI, seg: 10, rad: 5 });
  k.cyl(trayPivot, 0.075, 0.075, 0.012, k.cream, -0.13, 0.22, 0.3, { seg: 12 });
  k.cyl(trayPivot, 0.05, 0.038, 0.06, k.cream, -0.13, 0.255, 0.3, { seg: 10 });
  const puffs = [];
  for (let i = 0; i < 3; i += 1) {
    const pm = k.puffMat();
    const mesh = k.sph(trayPivot, 0.05, pm, 0.22, 0.37, 0.25, { seg: 6, cast: false, receive: false });
    puffs.push({ mesh, pm, ph: i / 3 });
  }

  let px = 0, dir = 1, mode = 'pause', modeT = 1.5 + rand() * 2, phase = 0, walkK = 0, bowK = 0, tipK = 0, wasTip = false;
  const rest = 2.2 + rand() * 2;
  ctx.addAnimated(ctx.root, (t, dt, state) => {
    const d = Math.min(0.1, Math.max(0, dt || 0));
    const p = localPlayer(ctx, state);
    const dist = p ? Math.hypot(p.x - g.position.x, p.z - g.position.z) : 1e9;
    const noticed = dist < 5.4;
    if (!noticed) {
      if (mode === 'pause') { modeT -= d; if (modeT <= 0) mode = 'walk'; }
      else {
        px += dir * 0.24 * d;
        if (px > half) { px = half; dir = -1; mode = 'pause'; modeT = rest; }
        else if (px < -half) { px = -half; dir = 1; mode = 'pause'; modeT = rest; }
      }
    }
    const walking = mode === 'walk' && !noticed;
    walkK = damp(walkK, walking ? 1 : 0, 7, d);
    const wantBow = dist < 3.0 ? 1 : 0;
    const wantTip = dist < 1.5 ? 1 : 0;
    bowK = damp(bowK, wantBow, wantBow ? 4 : 2.5, d);
    tipK = damp(tipK, wantTip, 3, d);
    if (wantTip && !wasTip) tipK = Math.max(tipK, 0.45);
    wasTip = wantTip;
    g.position.x = x + px;
    const wantYaw = noticed && p ? Math.atan2(p.x - g.position.x, p.z - g.position.z) : (walking ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : g.rotation.y);
    g.rotation.y += angDelta(wantYaw, g.rotation.y) * Math.min(1, d * 5);
    if (walkK > 0.02) phase += d * 5.2;
    for (const leg of legs) leg.piv.rotation.x = Math.sin(phase + leg.off) * 0.22 * walkK;
    upper.position.y = 1.3 + Math.abs(Math.sin(phase)) * 0.035 * walkK + Math.sin(t * 1.3) * 0.008;
    const bow = bowK * 0.36 + tipK * 0.14;
    upper.rotation.x = 0.04 * walkK + bow;
    upper.rotation.z = Math.sin(phase) * 0.03 * walkK + Math.sin(t * 0.8) * 0.012;
    headPivot.rotation.x = -0.05 * walkK + bow * 0.25 + Math.sin(t * 1.1) * 0.02;
    headPivot.rotation.y = Math.sin(t * 0.7) * 0.06;
    trayPivot.rotation.x = -bow * 0.82 + tipK * 0.18;
    trayPivot.position.z = 0.14 + bowK * 0.16;
    trayPivot.position.y = 0.6 + bowK * 0.06;
    cloak.rotation.x = Math.sin(t * 1.05) * 0.03 + bow * 0.35 + Math.sin(phase * 0.5) * 0.02 * walkK;
    cloak.rotation.z = Math.sin(t * 0.75 + 1.2) * 0.025;
    for (const a of antennae) {
      a.ap.rotation.x = Math.sin(t * 1.5 + a.side) * 0.07 + bow * 0.3;
      a.ap.rotation.z = Math.sin(t * 1.1 + a.side * 2) * 0.05;
    }
    for (let i = 0; i < eyes.length; i += 1) eyes[i].g.scale.y = blinkK(t, 0.7 + i * 0.05, 4.6) * (1 - bowK * 0.45);
    for (let i = 0; i < puffs.length; i += 1) {
      const pf = puffs[i];
      const kk = (((t / 1.8 + pf.ph) % 1) + 1) % 1;
      pf.mesh.position.set(0.23 + kk * 0.08 + Math.sin(t * 2 + i) * 0.02, 0.37 + kk * 0.38, 0.25);
      const sc = (0.6 + kk * 1.6) * 0.6;
      pf.mesh.scale.setScalar(sc);
      pf.pm.opacity = (0.1 + tipK * 0.4) * Math.sin(Math.PI * kk);
    }
  });
  return true;
}

// ---------------------------------------------------------------------------
// 4. Beetle porter — round, satchel, leaf cloak; curious, hides when close
// ---------------------------------------------------------------------------

function buildBeetlePorter(ctx, k, geo, ground, o) {
  const x = o.x, z = o.z, half = o.half ?? 2.0;
  if (!routeSafe(ctx, x - half, x + half, z)) { console.warn('Company: beetle porter route is inside a walk area', x, z); return false; }
  const y = ground(x, z, o.fallbackY ?? -0.08, 0.5);
  const rand = ctx.rand;
  const g = ctx.group('Beetle porter', x, y, z, ctx.root);

  const legs = [];
  for (const [lx, lz, off] of [[-0.15, 0.1, 0], [0.15, 0.1, Math.PI], [-0.15, -0.1, Math.PI], [0.15, -0.1, 0]]) {
    const piv = ctx.group('porter leg', lx, 0.16, lz, g);
    k.cyl(piv, 0.03, 0.038, 0.14, k.shellDark, 0, -0.07, 0, { seg: 6 });
    k.sph(piv, 0.045, k.barkDark, 0.012, -0.145, 0.03, { scale: [1, 0.6, 1.4], seg: 6 });
    legs.push({ piv, off });
  }
  const body = ctx.group('porter body', 0, 0, 0, g);
  k.sph(body, 0.26, k.shellBrown, 0, 0.42, 0, { scale: [1, 0.9, 1.05], seg: 14 });
  k.sph(body, 0.2, k.cream, 0, 0.38, 0.165, { scale: [0.86, 0.8, 0.56], seg: 10 });
  k.sph(body, 0.275, k.shellDark, 0, 0.5, -0.02, { scale: [1, 0.62, 1.02], seg: 14 });
  k.torus(body, 0.272, 0.018, k.brass, 0, 0.5, 0, { rot: [0.25, 0, 0], seg: 20, rad: 5 });
  // satchel and strap
  const sat = ctx.group('porter satchel', 0.24, 0.44, 0.02, body);
  sat.rotation.y = 0.35;
  k.box(sat, 0.2, 0.18, 0.1, k.satchel, 0, 0, 0);
  k.box(sat, 0.2, 0.08, 0.11, k.shellDark, 0, 0.05, 0.002);
  k.sph(sat, 0.024, k.brass, 0, 0.0, 0.06, { seg: 6 });
  k.torus(body, 0.285, 0.02, k.satchel, 0, 0.44, 0, { rot: [0, 0.35, 0.5], scale: [1, 0.95, 1], seg: 20, rad: 5 });
  // head
  const head = ctx.group('porter head', 0, 0.68, 0.15, body);
  k.sph(head, 0.16, k.peach, 0, 0.02, 0.05, { scale: [1, 0.92, 0.96], seg: 12 });
  const eyes = [];
  for (const ex of [-0.07, 0.07]) k.eye(head, k, geo, 0.05, ex, 0.045, 0.17, eyes, [1, 1.15, 0.62]);
  for (const cx of [-0.125, 0.125]) k.sph(head, 0.035, k.blush, cx, -0.01, 0.145, { scale: [1, 0.6, 0.3], seg: 6, cast: false, receive: false });
  k.sph(head, 0.016, k.mouth, 0, -0.035, 0.195, { scale: [1.2, 1, 0.5], seg: 6, cast: false });
  const antennae = [];
  for (const side of [-1, 1]) {
    const ap = ctx.group('porter antenna', side * 0.05, 0.15, 0.08, head);
    k.tube(ap, [[0, 0, 0], [side * 0.02, 0.12, 0.04], [side * 0.05, 0.22, 0.12], [side * 0.07, 0.27, 0.2]], 0.011, k.barkDark, { seg: 12, rad: 5, cast: false });
    k.sph(ap, 0.03, k.leafGold, side * 0.07, 0.27, 0.2, { seg: 6, cast: false });
    antennae.push({ ap, side });
  }
  // leaf cloak over the back
  const cloak = ctx.group('porter cloak', 0, 0.6, -0.02, body);
  const cMats = [k.leafDeep, k.leafMid, k.leafTeal, k.leafMid];
  let li = 0;
  for (const [r, yy, droop, sc, n] of [[0.2, 0.02, 0.5, 0.62, 6], [0.25, -0.15, 0.32, 0.7, 7], [0.24, -0.34, 0.2, 0.62, 5]]) {
    for (let i = 0; i < n; i += 1) {
      const yaw = 1.25 + (i / (n - 1)) * (TAU - 2.5) + (rand() - 0.5) * 0.1;
      k.hangLeaf(cloak, geo, cMats[li++ % cMats.length], yaw, r * (0.9 + rand() * 0.2), yy + (rand() - 0.5) * 0.04, droop + (rand() - 0.5) * 0.12, sc * (0.92 + rand() * 0.18));
    }
  }

  let px = 0, dir = 1, mode = 'pause', modeT = 1.2 + rand() * 1.4, phase = 0, walkK = 0, hideK = 0, hidden = false, watchK = 0, prevPx = 0;
  const rest = 1.8 + rand() * 1.8;
  ctx.addAnimated(ctx.root, (t, dt, state) => {
    const d = Math.min(0.1, Math.max(0, dt || 0));
    const p = localPlayer(ctx, state);
    const dist = p ? Math.hypot(p.x - g.position.x, p.z - g.position.z) : 1e9;
    if (!hidden && dist < 1.5) hidden = true;
    else if (hidden && dist > 2.2) hidden = false;
    hideK = damp(hideK, hidden ? 1 : 0, hidden ? 10 : 2.6, d);
    const watching = !hidden && dist < 4.8;
    watchK = damp(watchK, watching ? 1 : 0, 6, d);
    let moving = false;
    if (!watching && !hidden) {
      if (mode === 'pause') { modeT -= d; if (modeT <= 0) mode = 'walk'; }
      else {
        px += dir * 0.3 * d;
        moving = true;
        if (px > half) { px = half; dir = -1; mode = 'pause'; modeT = rest; }
        else if (px < -half) { px = -half; dir = 1; mode = 'pause'; modeT = rest; }
      }
    } else if (watching && p) {
      // creep along the edge toward Purl, staying on its own stretch
      const tx = clamp(p.x, x - half, x + half);
      const want = tx - (x + px);
      if (Math.abs(want) > 0.45) { px += Math.sign(want) * 0.34 * d; moving = true; }
    }
    walkK = damp(walkK, moving ? 1 : 0, 8, d);
    const vx = px - prevPx;
    prevPx = px;
    g.position.x = x + px;
    let wantYaw = g.rotation.y;
    if (watching && p) wantYaw = Math.atan2(p.x - g.position.x, p.z - g.position.z);
    else if (Math.abs(vx) > 1e-5) wantYaw = vx > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.rotation.y += angDelta(wantYaw, g.rotation.y) * Math.min(1, d * 6);
    if (walkK > 0.02) phase += d * 9;
    for (const leg of legs) leg.piv.rotation.x = Math.sin(phase + leg.off) * 0.5 * walkK;
    const curiousHop = watching ? Math.max(0, Math.sin(t * 1.6 + 0.3)) ** 6 * 0.06 : 0;
    body.position.y = Math.abs(Math.sin(phase)) * 0.03 * walkK + Math.sin(t * 2.0) * 0.006 + curiousHop;
    body.rotation.z = Math.sin(phase) * 0.06 * walkK;
    body.rotation.x = 0.04 * walkK + hideK * 0.18 + Math.sin(t * 1.7) * 0.01;
    head.rotation.x = -0.06 * walkK + Math.sin(phase * 0.5) * 0.04 * walkK + hideK * 0.35 + (watching ? Math.sin(t * 2.4) * 0.05 : 0);
    head.rotation.y = hideK * (0.35 + Math.sin(t * 1.3 + 0.4) * 0.55) + Math.sin(t * 0.6 + 1.1) * 0.12 * (1 - watchK) * (1 - hideK);
    cloak.rotation.x = Math.sin(t * 1.1) * 0.02 - hideK * 1.2 + walkK * 0.08 + (watching ? Math.sin(t * 2.2) * 0.03 : 0);
    cloak.rotation.z = Math.sin(t * 0.8) * 0.02;
    for (const a of antennae) {
      const swivel = watching ? Math.sin(t * 3.1 + a.side) * 0.2 : Math.sin(t * 1.8 + a.side * 1.3) * 0.08;
      a.ap.rotation.x = -0.15 + swivel - hideK * 0.9;
      a.ap.rotation.z = a.side * (0.12 + hideK * 0.5) + Math.sin(t * 2.3 + a.side) * 0.06;
    }
    const period = hidden ? 5.5 : 3.4;
    for (let i = 0; i < eyes.length; i += 1) eyes[i].g.scale.y = blinkK(t, 0.3 + i * 0.06, period) * (1 - hideK * 0.35);
  });
  return true;
}

// ---------------------------------------------------------------------------
// 5. Bug-ball porters + windsock — a three-ball parade on a teak raft
// ---------------------------------------------------------------------------

function buildPorterTrain(ctx, k, geo, ground, o) {
  const x = o.x, z = o.z;
  const halfW = 3.9, halfD = 0.82;
  // The whole raft footprint (with a small margin) must stay outside the walk rects.
  for (const [dx, dz] of [[-halfW, -halfD], [halfW, -halfD], [-halfW, halfD], [halfW, halfD], [0, 0], [-halfW, 0], [halfW, 0]]) {
    if (!safeSpot(ctx, x + dx, z + dz, 0.45)) { console.warn('Company: porter raft is inside a walk area', x, z); return false; }
  }
  const y = 0; // the raft floats on the water plane
  const rand = ctx.rand;
  const raft = ctx.group('Porter raft', x, y, z, ctx.root);
  // twin float logs with rounded ends
  for (const fz of [-0.5, 0.5]) {
    k.cyl(raft, 0.19, 0.19, 7.5, k.woodDark, 0, 0.04, fz, { rot: [0, 0, Math.PI / 2], seg: 12 });
    for (const ex of [-3.78, 3.78]) k.sph(raft, 0.19, k.woodDark, ex, 0.04, fz, { scale: [0.45, 1, 1], seg: 10 });
  }
  // deck planks
  k.box(raft, 7.3, 0.09, 1.42, k.wood, 0, 0.215, 0);
  for (let i = 0; i < 6; i += 1) k.box(raft, 0.06, 0.02, 1.44, k.woodDark, -3.05 + i * 1.22, 0.262, 0, { cast: false });
  // corner posts with brass knobs
  for (const px2 of [-3.45, 3.45]) for (const pz2 of [-0.64, 0.64]) {
    k.cyl(raft, 0.035, 0.045, 0.34, k.brass, px2, 0.36, pz2, { seg: 7 });
    k.sph(raft, 0.055, k.brass, px2, 0.54, pz2, { seg: 7 });
  }

  const train = ctx.group('porter train', 0, 0, 0, raft);
  const deckTop = 0.26;
  const ballMat = [k.std(0xc0703f, { rough: 0.7 }), k.std(0xe6d2a8, { rough: 0.7 }), k.std(0x9a9a5a, { rough: 0.7 })];
  const xs = [-1.25, 0.0, 1.25];
  const balls = [];
  xs.forEach((bx, i) => {
    const b = ctx.group(`bug-ball ${i + 1}`, bx, deckTop, 0, train);
    k.sph(b, 0.34, ballMat[i], 0, 0.31, 0, { scale: [1, 0.95, 1], seg: 14 });
    k.sph(b, 0.25, k.moss, 0.02, 0.6, -0.02, { scale: [1, 0.34, 1], rot: [0, i * 0.7, 0], seg: 10, cast: false });
    k.torus(b, 0.345, 0.02, k.brass, 0, 0.31, 0, { rot: [0, Math.PI / 2, 0], seg: 20, rad: 5 });
    k.torus(b, 0.345, 0.02, k.woodDark, 0, 0.31, 0, { rot: [-0.25, 0, 0], seg: 20, rad: 5 });
    k.torus(b, 0.335, 0.024, k.clothCream, 0, 0.28, 0, { rot: [Math.PI / 2, 0, 0], scale: [0.99, 0.99, 1], seg: 20, rad: 5 });
    // sprout on top
    k.cyl(b, 0.02, 0.028, 0.12, k.leafDeep, 0.04, 0.7, -0.03, { seg: 6 });
    add(b, geo.leaf(), k.leafMid, 0.04, 0.74, -0.03, { scale: 0.2, rot: [0.2, 0.4, 0.5], cast: false });
    add(b, geo.leaf(), k.leafPale, 0.04, 0.74, -0.03, { scale: 0.17, rot: [0.1, -1.2, -0.6], cast: false });
    // face
    const eyes = [];
    for (const ex of [-0.1, 0.1]) k.eye(b, k, geo, 0.055, ex, 0.38, 0.305, eyes, [1, 1.15, 0.62]);
    k.sph(b, 0.02, k.mouth, 0, 0.3, 0.345, { scale: [1.4, 1, 0.5], seg: 6, cast: false });
    for (const cx of [-0.21, 0.21]) k.sph(b, 0.045, k.blush, cx, 0.34, 0.245, { scale: [0.9, 0.6, 0.3], rot: [0, cx > 0 ? 0.6 : -0.6, 0], seg: 6, cast: false, receive: false });
    // antennae
    const ants = [];
    for (const side of [-1, 1]) {
      const ap = ctx.group('bug antenna', side * 0.09, 0.55, 0.2, b);
      k.tube(ap, [[0, 0, 0], [side * 0.03, 0.1, 0.05], [side * 0.07, 0.2, 0.1], [side * 0.08, 0.26, 0.16]], 0.013, k.barkDark, { seg: 10, rad: 5, cast: false });
      k.sph(ap, 0.032, k.brass, side * 0.08, 0.26, 0.16, { seg: 6, cast: false });
      ants.push({ ap, side });
    }
    // feet
    const feet = [];
    for (const [fx, fz, off] of [[-0.18, 0.12, 0], [0.18, 0.12, Math.PI], [-0.18, -0.12, Math.PI], [0.18, -0.12, 0]]) {
      const fp = ctx.group('bug foot', fx, 0.07, fz, b);
      k.cyl(fp, 0.04, 0.05, 0.1, k.shellDark, 0, -0.02, 0, { seg: 6 });
      k.sph(fp, 0.05, k.shellDark, 0.01, -0.07, 0.03, { scale: [1, 0.55, 1.3], seg: 6 });
      feet.push({ fp, off });
    }
    balls.push({ b, eyes, ants, feet, bx });
  });
  // tow ropes between the balls and up to the lead pole
  for (let i = 0; i < xs.length - 1; i += 1) k.stick(train, [xs[i] + 0.34, deckTop + 0.34, 0], [xs[i + 1] - 0.34, deckTop + 0.34, 0], 0.014, 0.014, k.clothCream, 5);
  const poleX = xs[0] - 0.74;
  k.cyl(train, 0.028, 0.04, 1.78, k.brass, poleX, deckTop + 0.89, 0, { seg: 8 });
  k.sph(train, 0.055, k.brass, poleX, deckTop + 1.81, 0, { seg: 8 });
  k.stick(train, [poleX + 0.05, deckTop + 0.36, 0], [xs[0] - 0.34, deckTop + 0.34, 0], 0.014, 0.014, k.clothCream, 5);
  // the striped windsock, a chain of nested segments streaming toward -x
  const sockRoot = ctx.group('windsock', poleX + 0.02, deckTop + 1.72, 0, train);
  k.torus(sockRoot, 0.165, 0.022, k.brass, 0, 0, 0, { rot: [0, Math.PI / 2, 0], seg: 14, rad: 5 });
  const sock = [];
  let parent = sockRoot;
  for (let i = 0; i < 6; i += 1) {
    const seg = ctx.group(`sock seg ${i}`, i === 0 ? 0 : -0.2, 0, 0, parent);
    const r0 = 0.155 - i * 0.016, r1 = Math.max(0.04, 0.155 - (i + 1) * 0.016);
    add(seg, geo.cyl(r1, r0, 0.2, 10, true), i % 2 ? k.sockRed : k.sockCream, -0.1, 0, 0, { rot: [0, 0, Math.PI / 2], cast: false, receive: false });
    sock.push(seg);
    parent = seg;
  }

  let px = -0.2, dir = 1, mode = 'pause', modeT = 1.5 + rand() * 1.5, phase = 0, walkK = 0, peep = 0, peepT = 0;
  const rest = 1.4 + rand() * 1.6, range = 1.15;
  ctx.addAnimated(ctx.root, (t, dt, state) => {
    const d = Math.min(0.1, Math.max(0, dt || 0));
    const p = localPlayer(ctx, state);
    const gx = x + px;
    const dist = p ? Math.hypot(p.x - gx, p.z - z) : 1e9;
    const near = dist < 4.4;
    peep = damp(peep, near ? 1 : 0, near ? 6 : 1.8, d);
    if (near) {
      peepT += d;
      if (peepT > 1.5 && p) { dir = p.x < gx ? 1 : -1; peepT = -1.6; mode = 'walk'; }
    } else peepT = damp(peepT, 0, 1.2, d);
    let moving = false;
    if (mode === 'pause') { modeT -= d * (near ? 4 : 1); if (modeT <= 0) mode = 'walk'; }
    else {
      px += dir * (near ? 0.42 : 0.3) * d;
      moving = true;
      if (px > range) { px = range; dir = -1; mode = 'pause'; modeT = rest; }
      else if (px < -range) { px = -range; dir = 1; mode = 'pause'; modeT = rest; }
    }
    walkK = damp(walkK, moving ? 1 : 0, 8, d);
    train.position.x = px;
    if (walkK > 0.02) phase += d * 8;
    raft.position.y = Math.sin(t * 0.85) * 0.014;
    raft.rotation.z = Math.sin(t * 0.7 + 1) * 0.012;
    raft.rotation.x = Math.sin(t * 0.6) * 0.01;
    balls.forEach((ball, i) => {
      const bob = Math.abs(Math.sin(phase + i * 0.9)) * 0.05 * walkK + Math.sin(t * 1.9 + i) * 0.006;
      const peepHop = peep * Math.abs(Math.sin(t * 13 - i * 0.6)) * (i === 0 ? 0.05 : 0.028);
      ball.b.position.y = deckTop + bob + peepHop;
      ball.b.rotation.z = Math.sin(phase + i * 0.8) * 0.07 * walkK;
      ball.b.rotation.x = (i === 0 ? peep * 0.22 : peep * 0.05) + Math.sin(t * 1.4 + i * 1.7) * 0.015;
      for (const ft of ball.feet) ft.fp.rotation.x = Math.sin(phase + ft.off + i) * 0.5 * walkK;
      for (const a of ball.ants) a.ap.rotation.x = -0.1 + Math.sin(t * 2.3 + a.side + i) * 0.08 + peep * 0.35 - peep * Math.abs(Math.sin(t * 13 - i * 0.6)) * 0.3;
      for (let e = 0; e < ball.eyes.length; e += 1) ball.eyes[e].g.scale.y = blinkK(t, i * 0.3 + e * 0.06, 3.6 + i * 0.4) * (1 - peep * 0.15);
    });
    for (let i = 0; i < sock.length; i += 1) {
      sock[i].rotation.y = Math.sin(t * (3.2 + peep * 2.4) - i * 0.7) * (0.08 + 0.11 * peep);
      sock[i].rotation.z = Math.sin(t * 2.6 - i * 0.5) * (0.04 + 0.05 * peep) - 0.012;
    }
  });
  return true;
}

// ---------------------------------------------------------------------------
// 6. Wind-kite trio — two paper kites circling a ringing orb over a pool of light
// ---------------------------------------------------------------------------

function buildKiteTrio(ctx, k, geo, ground, o) {
  const x = o.x, z = o.z, pad = o.pad ?? 0.45;
  for (const [dx, dz] of [[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]]) {
    if (!safeSpot(ctx, x + dx, z + dz, pad)) { console.warn('Company: kite trio is inside a walk area', x, z); return false; }
  }
  const y = ground(x, z, o.fallbackY ?? 0.3, 0.8);
  const rand = ctx.rand;
  const g = ctx.group('Wind-kite trio', x, y, z, ctx.root);
  // pool of light on the ground
  const poolMat = new THREE.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0.42, depthWrite: false });
  add(g, geo.circle(1.0, 26), poolMat, 0, 0.03, 0, { rot: [-Math.PI / 2, 0, 0], scale: [1.05, 0.66, 1], cast: false, receive: false });
  add(g, geo.circle(0.62, 22), k.basic(0xfff6d8, { opacity: 0.35, depthWrite: false }), 0, 0.036, 0, { rot: [-Math.PI / 2, 0, 0], scale: [1.05, 0.66, 1], cast: false, receive: false });
  const rims = [];
  for (let i = 0; i < 3; i += 1) {
    const rm = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0, depthWrite: false });
    const mesh = add(g, geo.torus(1, 0.03, 5, 26), rm, 0, 0.045 + i * 0.003, 0, { rot: [-Math.PI / 2, 0, 0], cast: false, receive: false });
    rims.push({ mesh, rm, ph: i / 3 });
  }
  // the ringing orb with slowly turning halos
  const orbG = ctx.group('ringing orb', 0, 0.95, 0, g);
  const orbMat = new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffc66a, emissiveIntensity: 2.4, roughness: 0.35 });
  add(orbG, geo.sph(0.13, 12), orbMat, 0, 0, 0, { cast: false });
  const halos = [];
  for (const [hr, rot] of [[0.22, [1.15, 0.2, 0]], [0.32, [0.5, 0.9, 0.3]], [0.44, [1.4, 0.6, 0.9]]]) {
    const hm = new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending });
    halos.push(add(orbG, geo.torus(hr, 0.012, 5, 26), hm, 0, 0, 0, { rot, cast: false, receive: false }));
  }
  const light = new THREE.PointLight(0xffd890, 0.8, 4.6, 2);
  orbG.add(light);
  // two pastel paper kites with bead tails
  const kites = [];
  const kiteCols = [[0xa6d6e8, 0xe6f4fa], [0xf2d6a0, 0xfbf0d0]];
  for (let i = 0; i < 2; i += 1) {
    const kg = ctx.group(`paper kite ${i + 1}`, 0, 0.95, 0, g);
    const sailM = new THREE.MeshStandardMaterial({ color: kiteCols[i][0], roughness: 0.85, side: THREE.DoubleSide, emissive: kiteCols[i][1], emissiveIntensity: 0.25 });
    add(kg, geo.circle(0.27, 4), sailM, 0, 0, 0, { scale: [1, 1.22, 1], cast: false, receive: false });
    add(kg, geo.box(0.018, 0.62, 0.018), k.woodDark, 0, 0, 0.004, { cast: false });
    add(kg, geo.box(0.5, 0.018, 0.018), k.woodDark, 0, 0.02, 0.004, { cast: false });
    k.tube(kg, [[0, -0.33, 0], [0.04, -0.52, 0.02], [0.02, -0.72, 0.03], [0.07, -0.9, 0.02]], 0.01, k.clothCream, { seg: 10, rad: 4, cast: false });
    k.sph(kg, 0.035, k.leafGold, 0.04, -0.52, 0.02, { seg: 6, cast: false });
    k.sph(kg, 0.03, k.std(0xa6d6e8, { rough: 0.3 }), 0.02, -0.72, 0.03, { seg: 6, cast: false });
    k.sph(kg, 0.04, k.std(0xbfe6f2, { rough: 0.2, opacity: 0.85 }), 0.07, -0.9, 0.02, { scale: [0.8, 1.2, 0.8], seg: 6, cast: false });
    kites.push({ kg, sailM, s: i === 0 ? 1 : 0.86, ph: rand() * 6.28 });
  }

  let scare = 0;
  ctx.addAnimated(ctx.root, (t, dt, state) => {
    const d = Math.min(0.1, Math.max(0, dt || 0));
    const p = localPlayer(ctx, state);
    const dist = p ? Math.hypot(p.x - x, p.z - z) : 1e9;
    const want = dist < 2.4 ? 1 : (dist > 3.5 ? 0 : scare);
    scare = damp(scare, want, want > scare ? 5 : 1.6, d);
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.1);
    orbG.position.y = 0.95 + Math.sin(t * 1.6) * 0.07 + scare * 0.12;
    orbG.scale.setScalar(1 + pulse * 0.07 + scare * 0.05);
    orbMat.emissiveIntensity = 2.0 + pulse * 0.7 + scare * 0.5;
    light.intensity = 0.7 + pulse * 0.2 + scare * 0.25;
    poolMat.opacity = 0.36 + 0.1 * pulse;
    for (let i = 0; i < halos.length; i += 1) {
      const h = halos[i];
      h.rotation.z += d * (0.5 + i * 0.3) * (1 + scare * 2);
      h.rotation.x += d * 0.25 * (i % 2 ? -1 : 1);
      h.material.opacity = 0.3 + 0.2 * Math.sin(t * 2.6 + i);
    }
    for (const r of rims) {
      const kk = (((t * 0.42 + r.ph) % 1) + 1) % 1;
      const sc = 0.25 + kk * 0.85;
      r.mesh.scale.set(sc * 1.05, sc * 0.66, 1);
      r.rm.opacity = 0.5 * (1 - kk) * Math.min(1, kk * 6);
    }
    const radius = 0.62 + scare * 0.72;
    for (let i = 0; i < kites.length; i += 1) {
      const kt = kites[i];
      const dirS = i === 0 ? 1 : -1;
      const a = t * (0.9 + scare * 1.1) * dirS + i * Math.PI + kt.ph * 0.2;
      kt.kg.position.set(Math.cos(a) * radius, 0.98 + Math.sin(t * 2.1 + i * 2.1) * 0.1 + scare * (0.5 + i * 0.18), Math.sin(a) * radius * 0.7);
      kt.kg.rotation.y = Math.PI / 2 - a;
      kt.kg.rotation.z = 0.32 * Math.sin(t * 2.4 + i * 1.3) + 0.15 * dirS * scare;
      kt.kg.rotation.x = 0.2 * Math.sin(t * 1.7 + i);
      kt.kg.scale.setScalar(kt.s * (1 + scare * 0.08));
      kt.sailM.emissiveIntensity = 0.25 + 0.15 * pulse + scare * 0.2;
    }
  });
  return true;
}

// ---------------------------------------------------------------------------
// 7. Glow-grass fountain — luminous stalks and rising droplets in a puddle
// ---------------------------------------------------------------------------

function buildGlowFountain(ctx, k, geo, ground, o) {
  const x = o.x, z = o.z, pad = o.pad ?? 0.45, rad = o.radius ?? 1.0;
  for (const [dx, dz] of [[-rad, -rad], [rad, -rad], [-rad, rad], [rad, rad], [0, -rad], [0, rad], [-rad, 0], [rad, 0]]) {
    if (!safeSpot(ctx, x + dx, z + dz, pad)) { console.warn('Company: glow fountain is inside a walk area', x, z); return false; }
  }
  const y = ground(x, z, o.fallbackY ?? 0, 0.9);
  const rand = ctx.rand;
  const sea = o.palette === 'sea';
  const g = ctx.group('Glow-grass fountain', x, y, z, ctx.root);
  const poolMat = new THREE.MeshBasicMaterial({ color: sea ? 0xbfeee0 : 0xffefb0, transparent: true, opacity: 0.42, depthWrite: false });
  add(g, geo.circle(0.86, 24), poolMat, 0, 0.025, 0, { rot: [-Math.PI / 2, 0, 0], scale: [1.15, 0.8, 1], cast: false, receive: false });
  const rimM = new THREE.MeshBasicMaterial({ color: sea ? 0xdff8ec : 0xfff4cc, transparent: true, opacity: 0.4, depthWrite: false });
  add(g, geo.torus(0.86, 0.028, 5, 24), rimM, 0, 0.03, 0, { rot: [-Math.PI / 2, 0, 0], scale: [1.15, 0.8, 1], cast: false, receive: false });
  for (let i = 0; i < 5; i += 1) {
    const a = i * 1.26 + rand() * 0.4;
    k.ico(g, 0.075 + rand() * 0.04, 0, k.stone, Math.cos(a) * 0.86 * 1.08, 0.03, Math.sin(a) * 0.86 * 0.78, { scale: [1.2, 0.6, 0.9], rot: [0, rand() * 6, 0], cast: false });
  }
  // glowing stalks fanning out like a fountain (in a sway pivot)
  const sway = ctx.group('glow grass', 0, 0, 0, g);
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0xf0d987, emissive: 0xc79a3a, emissiveIntensity: 0.95, roughness: 0.5 });
  const tipMat = new THREE.MeshBasicMaterial({ color: 0xfff3c0, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  const n = o.stalks ?? 16;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU + (rand() - 0.5) * 0.35;
    const reach = 0.42 + rand() * 0.5, h = 0.72 + rand() * 0.55;
    const ca = Math.cos(a), sa = Math.sin(a);
    k.tube(sway, [[ca * 0.07, 0.02, sa * 0.07], [ca * 0.2, h * 0.62, sa * 0.2], [ca * (reach * 0.72), h, sa * (reach * 0.72)], [ca * reach, h * 0.68, sa * reach]], 0.016, stalkMat, { seg: 12, rad: 5, cast: false });
    k.sph(sway, 0.032, tipMat, ca * reach, h * 0.68, sa * reach, { seg: 6, cast: false, receive: false });
  }
  // rising droplets
  const drops = [];
  for (let i = 0; i < 9; i += 1) {
    const dm = new THREE.MeshBasicMaterial({ color: 0xfff6d0, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = k.sph(g, 0.03, dm, 0, 0.2, 0, { seg: 6, cast: false, receive: false });
    drops.push({ mesh, dm, ph: i / 9 + rand() * 0.05, a: rand() * TAU, r: 0.2 + rand() * 0.55, h: 0.8 + rand() * 0.5 });
  }
  const light = new THREE.PointLight(sea ? 0xbff2e0 : 0xffe6a0, 0.8, 4.8, 2);
  light.position.set(0, 0.85, 0);
  g.add(light);
  let react = 0;
  ctx.addAnimated(ctx.root, (t, dt, state) => {
    const d = Math.min(0.1, Math.max(0, dt || 0));
    const p = localPlayer(ctx, state);
    const dist = p ? Math.hypot(p.x - x, p.z - z) : 1e9;
    react = damp(react, dist < 3.4 ? 1 : 0, 2.2, d);
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);
    stalkMat.emissiveIntensity = 0.85 + pulse * 0.35 + react * 0.55;
    tipMat.opacity = 0.7 + 0.2 * pulse + react * 0.2;
    poolMat.opacity = 0.36 + 0.1 * pulse + react * 0.08;
    light.intensity = 0.68 + 0.16 * pulse + react * 0.4;
    sway.rotation.z = Math.sin(t * 0.8) * 0.035 + react * Math.sin(t * 4.2) * 0.02;
    sway.rotation.x = Math.sin(t * 0.65 + 1) * 0.028;
    for (const dr of drops) {
      const kk = ((((t * (1 + react * 0.7)) / 2.6 + dr.ph) % 1) + 1) % 1;
      const rr = 0.12 + kk * dr.r;
      dr.mesh.position.set(Math.cos(dr.a) * rr, 0.06 + Math.sin(Math.PI * kk) * dr.h + kk * 0.1, Math.sin(dr.a) * rr * 0.9);
      dr.mesh.scale.setScalar(0.55 + Math.sin(Math.PI * kk) * 0.75);
      dr.dm.opacity = 0.85 * Math.sin(Math.PI * kk);
    }
  });
  return true;
}

// ---------------------------------------------------------------------------
// The cast, district by district (region-local coordinates)
// ---------------------------------------------------------------------------

const CAST = {
  station: [
    // Old Kettle shuffles along the track bed north of the platform (always in view from the lane).
    (ctx, k, geo, ground) => buildKettle(ctx, k, geo, ground, { x: -11.4, z: -2.05, fallbackY: 0.16, half: 0.95 }),
    // A peeker between the sleepers, west of the bench.
    (ctx, k, geo, ground) => buildPeeker(ctx, k, geo, ground, { x: -4.35, z: -2.3, fallbackY: 0.16, fur: 0xf0d2a8, furDark: 0xc79a68, belly: 0xfbf0dc, rock: 'moss' }),
  ],
  ward: [
    // The bug-ball parade on a teak raft in the flood just north of the arcade; the
    // ward-sound ferry walk (local x = 0, z >= 3.8) stays clear of it.
    (ctx, k, geo, ground) => buildPorterTrain(ctx, k, geo, ground, { x: 2.0, z: 1.75 }),
  ],
  canopy: [
    // The leaf-mantled butler paces the flower bank north of the golden path, tea tray in hand.
    (ctx, k, geo, ground) => buildButler(ctx, k, geo, ground, { x: 9.9, z: 1.8, fallbackY: -0.08, half: 1.1 }),
    // A mint peeker on the north side of the golden path, west of the butler.
    (ctx, k, geo, ground) => buildPeeker(ctx, k, geo, ground, { x: 5.2, z: 1.6, fallbackY: -0.08, fur: 0xd9e8c0, furDark: 0x9fb87a, belly: 0xf6f2d8, rock: 'moss' }),
  ],
  lungworks: [
    // A violet peeker on the mine's north lip.
    (ctx, k, geo, ground) => buildPeeker(ctx, k, geo, ground, { x: -8.0, z: 1.45, fallbackY: -0.08, fur: 0xc8d8f0, furDark: 0x6e84b8, belly: 0xeef4ff, rock: 'stone' }),
  ],
  salt: [
    // The wind-kite trio circling above the old dry pool.
    (ctx, k, geo, ground) => buildKiteTrio(ctx, k, geo, ground, { x: -2.2, z: 1.1, fallbackY: 0.3 }),
  ],
  orchard: [
    // A beetle porter trundling the north orchard bank west of the mirror pond, satchel on its side.
    (ctx, k, geo, ground) => buildBeetlePorter(ctx, k, geo, ground, { x: -11.2, z: 0.35, fallbackY: -0.08, half: 1.6 }),
    // A peach peeker on the north-east bank, clear of the seed archive and the pond.
    (ctx, k, geo, ground) => buildPeeker(ctx, k, geo, ground, { x: 13.2, z: -0.3, fallbackY: -0.08, fur: 0xf2c9a0, furDark: 0xc08050, belly: 0xfbe9d0, rock: 'stone' }),
  ],
  engine: [
    // A lilac peeker on the violet deck plate north of the lane.
    (ctx, k, geo, ground) => buildPeeker(ctx, k, geo, ground, { x: 4.5, z: 2.25, fallbackY: 0.36, fur: 0xd6c2e8, furDark: 0x9a82b8, belly: 0xf2e8fb, rock: 'iron' }),
  ],
  sound: [
    // A glow-grass fountain growing out of the cobalt water north of the dock.
    (ctx, k, geo, ground) => buildGlowFountain(ctx, k, geo, ground, { x: 10.5, z: 0.35, fallbackY: 0.02, palette: 'sea' }),
    // A sea-green peeker on a lily pad in the water further west, peeking over a wet stone.
    (ctx, k, geo, ground) => buildPeeker(ctx, k, geo, ground, { x: -4.5, z: 0.9, fallbackY: 0.02, fur: 0xcfe6d0, furDark: 0x7fa890, belly: 0xf0f8ec, rock: 'stone', lily: true }),
  ],
  northIce: [
    // A glow-grass fountain glowing up out of a breathing lead north of the ice lane.
    (ctx, k, geo, ground) => buildGlowFountain(ctx, k, geo, ground, { x: 6.0, z: -1.35, fallbackY: 0.5, palette: 'ice' }),
    // A snow-white peeker on the drift floe that edges the north side of the lane.
    (ctx, k, geo, ground) => buildPeeker(ctx, k, geo, ground, { x: -1.5, z: -1.2, fallbackY: 0.08, fur: 0xeaf0ff, furDark: 0xa8b6e0, belly: 0xffffff, rock: 'ice' }),
  ],
  southCoast: [
    // Two shore peekers on the basalt north of the colony lane (west and east of the descent).
    (ctx, k, geo, ground) => buildPeeker(ctx, k, geo, ground, { x: 7.0, z: -1.05, fallbackY: 0.39, fur: 0xf0cfa4, furDark: 0xb08050, belly: 0xfbeedc, rock: 'stone' }),
    (ctx, k, geo, ground) => buildPeeker(ctx, k, geo, ground, { x: -5.6, z: -1.3, fallbackY: 0.39, fur: 0xcfd8c0, furDark: 0x8a9a78, belly: 0xf2f2e2, rock: 'moss' }),
  ],
};

/**
 * Add the district's company of characters. Returns the number created (0 on
 * an unknown district or when every builder refused). Each character is
 * built inside its own try/catch so one failure never takes the district
 * (or the rest of the cast) down.
 */
export function populateCompany(ctx, id, spec) {
  const cast = CAST[id];
  if (!cast || !ctx || !ctx.root || typeof ctx.group !== 'function') return 0;
  let n = 0;
  try {
    const k = Object.assign(makeMats(ctx), makeTree(ctx));
    const geo = makeGeo();
    const ground = makeGround(ctx);
    for (const make of cast) {
      try {
        if (make(ctx, k, geo, ground, spec) !== false) n += 1;
      } catch (err) {
        console.warn(`Company: a character in ${id} was skipped:`, err);
      }
    }
  } catch (err) {
    console.warn(`Region company for ${id} skipped:`, err);
    return 0;
  }
  return n;
}
