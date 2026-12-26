import * as THREE from 'three';
import {
  createPainterlyMaterials,
  createCreature,
  createLamp,
  createTree,
  createPlant,
  createDustMotes,
  createRainCurtain,
} from './asset-kit.js';
import { dressRegion } from './region-life.js';
import { enlivenCreatures } from './creature-life.js';
import { populateCompany } from './company.js';
import { inDragonPond, dressStationWilds, WILD_TREES, STARTER_SQUARES } from './world-wilds.js';
import { signPost } from './detail/common.js';

const TAU = Math.PI * 2;
const QUALITY_SCALE = Object.freeze({ low: 0.44, medium: 0.7, high: 1, ultra: 1.18 });
// The Last Platform loop tile: world x -19..24, 43 m wide, repeated either
// side of the seam by OpenWorld.buildStationLoopEcho. Wide ground, embankment
// and wild pieces in the station must stay inside one tile width so the echo
// repeats them exactly; anything wider produced overlapping coplanar copies
// that z-fought and made the track-side and cemetery ground look like it was
// shifting underfoot as the camera moved.
const TILE = Object.freeze({ minX: -19, maxX: 24, width: 43, centerX: 2.5 });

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

function regionSeed(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createCtx(id, opts = {}) {
  const group = new THREE.Group();
  group.name = `Region:${id}`;
  const quality = opts.quality in QUALITY_SCALE ? opts.quality : 'medium';
  const q = QUALITY_SCALE[quality];
  const seed = regionSeed(id);
  const rand = mulberry32(seed);
  const materials = createPainterlyMaterials({ seed, detail: quality !== 'low' });
  const anchors = {};
  const animated = [];
  const actors = {};
  const geometryCache = new Map();

  const ctx = {
    id, root: group, quality, q, seed, rand, materials, anchors, animated, actors, walkAreas: opts.walkAreas || [],
    addAnchor(name, x, y, z, label = name, radius = 1.7) {
      const position = new THREE.Vector3(x, y, z);
      anchors[name] = { position, label, radius };
      return anchors[name];
    },
    addAnimated(object, fn) {
      if (fn) animated.push(fn);
      else if (object?.userData?.animate) animated.push(object.userData.animate);
      return object;
    },
    addActor(name, object, animation = null) {
      actors[name] = object;
      group.add(object);
      if (animation) animated.push(animation);
      else if (object.userData.animate) animated.push(object.userData.animate);
      return object;
    },
    group(name, x = 0, y = 0, z = 0, parent = group) {
      const g = new THREE.Group();
      g.name = name;
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    },
    mesh(geometry, material, x = 0, y = 0, z = 0, o = {}) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      if (o.rot) mesh.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
      if (o.scale) {
        if (Array.isArray(o.scale)) mesh.scale.set(o.scale[0], o.scale[1], o.scale[2]);
        else mesh.scale.setScalar(o.scale);
      }
      mesh.castShadow = o.cast !== false;
      mesh.receiveShadow = o.receive !== false;
      // Author opt-out: the auto-collider pass skips these meshes (and any
      // subtree under a noBlocker group). Used where a prop is walked under,
      // backed by an explicit obstacle, or set dressing inside a room.
      if (o.noBlocker) mesh.userData.noBlocker = true;
      (o.parent ?? group).add(mesh);
      return mesh;
    },
    box(w, h, d, material, x = 0, y = 0, z = 0, o = {}) {
      const key = `box:${w}:${h}:${d}`;
      if (!geometryCache.has(key)) geometryCache.set(key, new THREE.BoxGeometry(w, h, d));
      return this.mesh(geometryCache.get(key), material, x, y, z, o);
    },
    cyl(rt, rb, h, material, x = 0, y = 0, z = 0, o = {}) {
      const seg = o.seg ?? 10;
      const key = `cyl:${rt}:${rb}:${h}:${seg}`;
      if (!geometryCache.has(key)) geometryCache.set(key, new THREE.CylinderGeometry(rt, rb, h, seg));
      return this.mesh(geometryCache.get(key), material, x, y, z, o);
    },
    sphere(r, material, x = 0, y = 0, z = 0, o = {}) {
      const seg = o.seg ?? 10;
      const key = `sphere:${r}:${seg}`;
      if (!geometryCache.has(key)) geometryCache.set(key, new THREE.SphereGeometry(r, seg, Math.max(6, Math.floor(seg * 0.72))));
      return this.mesh(geometryCache.get(key), material, x, y, z, o);
    },
    ico(r, material, x = 0, y = 0, z = 0, o = {}) {
      const detail = o.detail ?? 1;
      const key = `ico:${r}:${detail}`;
      if (!geometryCache.has(key)) geometryCache.set(key, new THREE.IcosahedronGeometry(r, detail));
      return this.mesh(geometryCache.get(key), material, x, y, z, o);
    },
    cone(r, h, material, x = 0, y = 0, z = 0, o = {}) {
      const seg = o.seg ?? 7;
      const key = `cone:${r}:${h}:${seg}`;
      if (!geometryCache.has(key)) geometryCache.set(key, new THREE.ConeGeometry(r, h, seg));
      return this.mesh(geometryCache.get(key), material, x, y, z, o);
    },
    torus(r, tube, material, x = 0, y = 0, z = 0, o = {}) {
      const arc = o.arc ?? TAU;
      const key = `torus:${r}:${tube}:${arc}`;
      if (!geometryCache.has(key)) geometryCache.set(key, new THREE.TorusGeometry(r, tube, 8, 24, arc));
      return this.mesh(geometryCache.get(key), material, x, y, z, o);
    },
    plane(w, h, material, x = 0, y = 0, z = 0, o = {}) {
      const key = `plane:${w}:${h}:${o.sx ?? 1}:${o.sy ?? 1}`;
      if (!geometryCache.has(key)) geometryCache.set(key, new THREE.PlaneGeometry(w, h, o.sx ?? 1, o.sy ?? 1));
      return this.mesh(geometryCache.get(key), material, x, y, z, { ...o, cast: o.cast ?? false });
    },
    circle(r, material, x = 0, y = 0, z = 0, o = {}) {
      const seg = o.seg ?? 24;
      const key = `circle:${r}:${seg}`;
      if (!geometryCache.has(key)) geometryCache.set(key, new THREE.CircleGeometry(r, seg));
      return this.mesh(geometryCache.get(key), material, x, y, z, { ...o, cast: o.cast ?? false });
    },
    tube(points, radius, material, o = {}) {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const geo = new THREE.TubeGeometry(curve, o.segments ?? 20, radius, o.radial ?? 6, o.closed ?? false);
      return this.mesh(geo, material, o.x ?? 0, o.y ?? 0, o.z ?? 0, o);
    },
    beam(a, b, r0, r1, material, o = {}) {
      const start = new THREE.Vector3(a[0], a[1], a[2]);
      const end = new THREE.Vector3(b[0], b[1], b[2]);
      const delta = end.clone().sub(start);
      const length = delta.length();
      const geo = new THREE.CylinderGeometry(r1, r0, length, o.seg ?? 8);
      const mesh = this.mesh(geo, material, (start.x + end.x) / 2, (start.y + end.y) / 2, (start.z + end.z) / 2, o);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
      return mesh;
    },
    leaf(x, y, z, material, scale = 1, rot = [0, 0, 0], parent = group) {
      const key = 'leaf';
      if (!geometryCache.has(key)) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute([
          0, 0, 0, -0.14, 0.26, 0.035, 0, 0.72, 0,
          0.14, 0.26, 0.035, 0, 0.38, -0.035,
        ], 3));
        geo.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
        geo.computeVertexNormals();
        geometryCache.set(key, geo);
      }
      // Loose foliage is set dressing, never an implied collider: the
      // auto-collider pass skips these so leaves never wall off a lane.
      return this.mesh(geometryCache.get(key), material, x, y, z, { parent, scale, rot, noBlocker: true });
    },
    rock(x, z, s = 1, material = materials.stoneDark, y = 0) {
      const r = this.ico(s, material, x, y + s * 0.35, z, {
        scale: [1 + rand() * 0.55, 0.55 + rand() * 0.4, 0.8 + rand() * 0.5],
        rot: [rand() * 0.4, rand() * TAU, rand() * 0.3],
      });
      return r;
    },
    tree(x, z, o = {}) {
      const t = createTree({
        materials, style: o.style ?? 'round', scale: o.scale ?? 1,
        seed: o.seed ?? Math.floor(rand() * 100000),
        silhouette: o.silhouette, lean: o.lean, roots: o.roots,
      });
      // Optional painted bark: swap the plain trunk material for a textured one.
      if (o.bark) {
        t.traverse((node) => {
          if (!node.isMesh) return;
          if (node.material === materials.woodDark) node.material = o.bark;
          else if (node.material === materials.violet && o.barkViolet) node.material = o.barkViolet;
        });
      }
      t.position.set(x, o.y ?? 0, z);
      if (o.rotY) t.rotation.y = o.rotY;
      (o.parent ?? group).add(t);
      if (t.userData.animate) animated.push(t.userData.animate);
      return t;
    },
    plant(x, y, z, kind = 'bean', o = {}) {
      const p = createPlant(kind, {
        materials, growth: o.growth ?? 1, seed: o.seed ?? Math.floor(rand() * 10000),
      });
      p.position.set(x, y, z);
      if (o.scale) p.scale.setScalar(o.scale);
      if (o.rot) p.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
      // Decorative plants are walked through, never auto-colliders (an audit
      // found dozens of plant blockers fencing off the path behind the house).
      p.userData.noBlocker = true;
      (o.parent ?? group).add(p);
      if (p.userData.animate) animated.push(p.userData.animate);
      return p;
    },
    lamp(x, y, z, o = {}) {
      const lamp = createLamp({ materials, ...o });
      lamp.position.set(x, y, z);
      if (o.rot) lamp.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
      (o.parent ?? group).add(lamp);
      const update = lamp.userData.update;
      if (update) animated.push(update);
      return lamp;
    },
    scatterGrass(bounds, count, colors = [materials.moss, materials.leaf], o = {}) {
      // An InstancedMesh per palette keeps hundreds of blades cheap.
      const total = Math.max(4, Math.round(count * q));
      const bladeGeo = geometryCache.get('grassBlade') ?? new THREE.ConeGeometry(0.07, 0.52, 3);
      geometryCache.set('grassBlade', bladeGeo);
      for (let ci = 0; ci < colors.length; ci++) {
        const n = Math.ceil(total / colors.length);
        const inst = new THREE.InstancedMesh(bladeGeo, colors[ci], n);
        inst.castShadow = false;
        inst.receiveShadow = true;
        const dummy = new THREE.Object3D();
        let placed = 0;
        let guard = 0;
        while (placed < n && guard++ < n * 8) {
          const x = bounds.minX + rand() * (bounds.maxX - bounds.minX);
          const z = bounds.minZ + rand() * (bounds.maxZ - bounds.minZ);
          if (o.exclude && o.exclude(x, z)) continue;
          dummy.position.set(x, (o.y ?? 0) + 0.21, z);
          dummy.rotation.set((rand() - 0.5) * 0.12, rand() * TAU, (rand() - 0.5) * 0.2);
          const s = (o.minScale ?? 0.55) + rand() * ((o.maxScale ?? 1.2) - (o.minScale ?? 0.55));
          dummy.scale.set(s, s * (0.8 + rand() * 0.8), s);
          dummy.updateMatrix();
          inst.setMatrixAt(placed++, dummy.matrix);
        }
        inst.count = placed;
        inst.instanceMatrix.needsUpdate = true;
        inst.userData.noBlocker = true;
        (o.parent ?? group).add(inst);
      }
    },
    scatterFlowers(bounds, count, palette, o = {}) {
      const total = Math.max(3, Math.round(count * q));
      const stemGeo = geometryCache.get('flowerStem') ?? new THREE.CylinderGeometry(0.012, 0.018, 0.34, 4);
      geometryCache.set('flowerStem', stemGeo);
      const headGeo = geometryCache.get('flowerHead') ?? new THREE.IcosahedronGeometry(0.075, 0);
      geometryCache.set('flowerHead', headGeo);
      for (let pi = 0; pi < palette.length; pi++) {
        const n = Math.ceil(total / palette.length);
        const inst = new THREE.InstancedMesh(headGeo, palette[pi], n);
        inst.castShadow = false;
        const stemInst = new THREE.InstancedMesh(stemGeo, materials.moss, n);
        stemInst.castShadow = false;
        const dummy = new THREE.Object3D();
        let placed = 0;
        let guard = 0;
        while (placed < n && guard++ < n * 8) {
          const x = bounds.minX + rand() * (bounds.maxX - bounds.minX);
          const z = bounds.minZ + rand() * (bounds.maxZ - bounds.minZ);
          if (o.exclude && o.exclude(x, z)) continue;
          const h = (o.y ?? 0) + 0.24 + rand() * 0.24;
          dummy.position.set(x, h - 0.15, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          stemInst.setMatrixAt(placed, dummy.matrix);
          dummy.position.set(x, h, z);
          dummy.rotation.set(rand() * 0.5, rand() * TAU, rand() * 0.5);
          dummy.scale.setScalar(0.7 + rand() * 0.8);
          dummy.updateMatrix();
          inst.setMatrixAt(placed++, dummy.matrix);
        }
        inst.count = placed;
        inst.instanceMatrix.needsUpdate = true;
        stemInst.count = placed;
        stemInst.instanceMatrix.needsUpdate = true;
        inst.userData.noBlocker = true;
        stemInst.userData.noBlocker = true;
        (o.parent ?? group).add(stemInst);
        (o.parent ?? group).add(inst);
      }
    },
    fountainMotes(count = 45, o = {}) {
      const dust = createDustMotes(Math.round(count * q), { seed: seed + 17, ...o });
      if (o.x || o.y || o.z) dust.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
      group.add(dust);
      animated.push(dust.userData.animate);
      return dust;
    },
    rain(count = 130, o = {}) {
      const rain = createRainCurtain({
        count: Math.round(count * Math.min(1, q + 0.1)), seed: seed + 29,
        width: o.width ?? 46, depth: o.depth ?? 30, height: o.height ?? 9,
        color: o.color, opacity: o.opacity, length: o.length,
      });
      group.add(rain);
      animated.push(rain.userData.animate);
      return rain;
    },
  };
  return ctx;
}

function addAnchors(ctx, list) {
  for (const row of list) ctx.addAnchor(...row);
}

function worldGridPlane(ctx, material, width = 68, depth = 46, x = 0, y = 0, z = 0) {
  const geo = new THREE.PlaneGeometry(width, depth, 1, 1);
  const mesh = ctx.mesh(geo, material, x, y, z, { rot: [-Math.PI / 2, 0, 0], cast: false });
  return mesh;
}

function addBench(ctx, x, z, y = 0.46, rotY = 0) {
  const g = ctx.group('Station bench', x, y, z);
  g.rotation.y = rotY;
  for (let i = 0; i < 5; i++) {
    ctx.box(2.7, 0.11, 0.22, ctx.materials.wood, 0, 0.34 + i * 0.23, -0.18, { parent: g, rot: [-0.10, 0, 0] });
  }
  for (let i = 0; i < 4; i++) {
    ctx.box(2.72, 0.095, 0.22, i % 2 ? ctx.materials.wood : ctx.materials.woodDark, 0, 0.49, -0.31 + i * 0.27, { parent: g });
  }
  for (const sx of [-1.22, 1.22]) {
    ctx.box(0.14, 0.92, 0.18, ctx.materials.iron, sx, 0.43, 0.05, { parent: g });
    ctx.box(0.18, 0.14, 0.92, ctx.materials.iron, sx, 0.07, 0.0, { parent: g });
    ctx.torus(0.32, 0.055, ctx.materials.iron, sx, 0.5, 0.34, { parent: g, rot: [0, Math.PI / 2, 0], arc: Math.PI * 1.15 });
  }
  // Moss islands at damp joints.
  for (const sx of [-0.88, 0.25, 1.05]) {
    ctx.ico(0.18, ctx.materials.moss, sx, 0.7, -0.22, { parent: g, scale: [1.3, 0.34, 0.8] });
  }
  return g;
}

function addClock(ctx, x, z, y = 0.46, scale = 1) {
  // Station clock: a slim iron post on a stone foot, a brass collar, and a
  // shallow brass drum whose front cap carries the cream dial. Everything on
  // the dial sits a clear step in front of the cap (dial → ticks → hour hand
  // → minute hand → hub), so nothing z-fights or hides behind the bezel; the
  // drum is welded to the post collar so the ring never cuts into the post.
  const g = ctx.group('Station clock', x, y, z);
  g.scale.setScalar(scale);
  // Explicit 0.36 m circle obstacle lives in open-world.js (STATION_POST_OBSTACLES).
  g.userData.noBlocker = true;
  const cy = 5.1;
  // Footing + post + collar.
  ctx.cyl(0.30, 0.42, 0.20, ctx.materials.stoneDark, 0, 0.10, 0, { parent: g, seg: 12 });
  ctx.cyl(0.11, 0.20, 4.30, ctx.materials.iron, 0, 2.15, 0, { parent: g, seg: 10 });
  ctx.cyl(0.20, 0.30, 0.14, ctx.materials.brass, 0, 4.22, 0, { parent: g, seg: 12 });
  ctx.cyl(0.26, 0.16, 0.22, ctx.materials.brass, 0, 4.36, 0, { parent: g, seg: 12 });
  // Brass drum head (axis along z); its front cap is at z 0.14.
  ctx.cyl(0.84, 0.84, 0.24, ctx.materials.brass, 0, cy, 0.02, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 28 });
  // Cream dial, recessed a touch behind the bezel.
  ctx.circle(0.71, ctx.materials.ceramic, 0, cy, 0.146, { parent: g, seg: 28 });
  // Warm wooden bezel just outside the dial, slim brass rim on the drum edge.
  ctx.torus(0.745, 0.062, ctx.materials.woodDark, 0, cy, 0.168, { parent: g });
  ctx.torus(0.815, 0.045, ctx.materials.brass, 0, cy, 0.14, { parent: g });
  // Twelve bold hour marks (quarters heavier) and a thin inner chapter ring.
  ctx.torus(0.48, 0.012, ctx.materials.woodDark, 0, cy, 0.158, { parent: g });
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    const major = i % 3 === 0;
    const r = major ? 0.565 : 0.58;
    ctx.box(major ? 0.07 : 0.042, major ? 0.20 : 0.11, 0.024, ctx.materials.iron,
      Math.sin(a) * r, cy + Math.cos(a) * r, 0.166, { parent: g, rot: [0, 0, -a], cast: false });
  }
  // Hands: tapered iron blades pivoting on the dial centre, stacked in z.
  const handH = ctx.group('Clock hour hand', 0, cy, 0.195, g);
  ctx.box(0.085, 0.34, 0.03, ctx.materials.iron, 0, 0.11, 0, { parent: handH, cast: false });
  ctx.cone(0.085, 0.16, ctx.materials.iron, 0, 0.36, 0, { parent: handH, seg: 4, rot: [0, Math.PI / 4, 0], cast: false });
  const handM = ctx.group('Clock minute hand', 0, cy, 0.214, g);
  ctx.box(0.06, 0.50, 0.03, ctx.materials.iron, 0, 0.19, 0, { parent: handM, cast: false });
  ctx.cone(0.062, 0.15, ctx.materials.iron, 0, 0.515, 0, { parent: handM, seg: 4, rot: [0, Math.PI / 4, 0], cast: false });
  // Brass hub and cap screw in front of both hands.
  ctx.sphere(0.09, ctx.materials.brass, 0, cy, 0.238, { parent: g, seg: 12 });
  ctx.cyl(0.03, 0.03, 0.06, ctx.materials.iron, 0, cy, 0.30, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 8, cast: false });
  // Scroll brackets under the drum, one each side, tying it to the collar.
  for (const s of [-1, 1]) {
    ctx.tube([[s * 0.12, 4.40, 0.06], [s * 0.46, 4.28, 0.08], [s * 0.78, 4.40, 0.06], [s * 0.86, 4.72, 0.04]], 0.042, ctx.materials.brass, { parent: g, segments: 14, radial: 6 });
    ctx.torus(0.13, 0.036, ctx.materials.brass, s * 0.86, 4.84, 0.04, { parent: g, arc: Math.PI * 1.5, rot: [0, 0, s > 0 ? -0.6 : 0.6 + Math.PI] });
  }
  // The station dial is over-wound: its hands wheel round like a clock that
  // has lost its minute, never settling on a time. Every 3 to 4 seconds both
  // hands kick into the opposite direction at a fresh, slightly uneven pace,
  // so the face reads as a restless, hand-made thing instead of a fixed prop.
  // The schedule is a pure hash of the block index, so it is the same on
  // every load (no Math.random) while looking unplanned up close.
  const min0 = (13 / 60) * TAU;
  const hour0 = (5 + 13 / 60) * TAU / 12;
  const spinHash = (n) => {
    let x = Math.imul((n | 0) + 0x9e3779b9, 0x85ebca6b) ^ 0x5bd1e995;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  };
  let lastT = null;
  let angleM = min0;
  let angleH = hour0;
  let block = -1;
  let blockEnd = 0;
  let dirM = 1;
  let dirH = 1;
  let rateM = 1.5;
  let rateH = 0.55;
  ctx.addAnimated(g, (t) => {
    const dt = lastT === null ? 0 : Math.min(0.08, Math.max(0, t - lastT));
    lastT = t;
    if (t >= blockEnd) {
      block += 1;
      blockEnd = t + 3 + spinHash(block * 7 + 1) * 1.0; // 3 to 4 seconds per run
      dirM = block % 2 === 0 ? 1 : -1;
      dirH = dirM;
      rateM = 1.15 + spinHash(block * 13 + 5) * 1.05;
      rateH = rateM * (0.42 + spinHash(block * 17 + 3) * 0.22);
    }
    const wobble = 1 + 0.22 * Math.sin(t * 2.1 + block * 1.7);
    angleM += dirM * rateM * wobble * dt;
    angleH += dirH * rateH * wobble * dt;
    handM.rotation.z = -angleM;
    handH.rotation.z = -angleH;
  });
  return g;
}

function addWindow(ctx, x, y, z, w, h, o = {}) {
  const parent = o.parent ?? ctx.root;
  const g = ctx.group('Window', x, y, z, parent);
  if (o.rot) g.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
  const glow = o.cool ? ctx.materials.lampCool : ctx.materials.lamp;
  ctx.box(w, h, 0.06, glow, 0, 0, 0, { parent: g, cast: false });
  const frameMat = o.frameMaterial ?? ctx.materials.brass;
  ctx.box(w + 0.18, 0.09, 0.11, frameMat, 0, h / 2, 0.035, { parent: g });
  ctx.box(w + 0.18, 0.09, 0.11, frameMat, 0, -h / 2, 0.035, { parent: g });
  ctx.box(0.09, h + 0.18, 0.11, frameMat, -w / 2, 0, 0.035, { parent: g });
  ctx.box(0.09, h + 0.18, 0.11, frameMat, w / 2, 0, 0.035, { parent: g });
  ctx.box(0.055, h, 0.09, frameMat, 0, 0, 0.05, { parent: g });
  ctx.box(w, 0.055, 0.09, frameMat, 0, 0, 0.05, { parent: g });
  return g;
}

function addTextPlaque(ctx, text, x, y, z, w = 2.4, o = {}) {
  // Generated texture label; friendly readable diegetic signage. Painted like
  // a little station board: a warm parchment face with paper grain, an oxide
  // and gold double frame with corner rosettes, a sprout print either side of
  // the lettering and a gold underline flourish.
  const parent = o.parent ?? ctx.root;
  let map = null;
  if (typeof document !== 'undefined') {
    const W = 768, H = 240;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext('2d');
    const bg = o.bg ?? '#22283c';
    const edge = o.edge ?? '#e2ac52';
    const fg = o.fg ?? '#fff0c6';
    const mix = (hex, to, amt) => {
      const h = String(hex).replace('#', '');
      const n = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h.padEnd(6, '0').slice(0, 6);
      const t = String(to).replace('#', '');
      const tn = t.length === 3 ? t.split('').map((ch) => ch + ch).join('') : t.padEnd(6, '0').slice(0, 6);
      const ch = (i) => Math.round(parseInt(n.slice(i, i + 2), 16) * (1 - amt) + parseInt(tn.slice(i, i + 2), 16) * amt);
      return `rgb(${ch(0)},${ch(2)},${ch(4)})`;
    };
    const round = (rx, ry, rw, rh, r) => {
      c.beginPath();
      if (typeof c.roundRect === 'function') c.roundRect(rx, ry, rw, rh, r);
      else c.rect(rx, ry, rw, rh);
    };
    // Parchment face, lighter at the top, with a soft grain.
    const grad = c.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, mix(bg, '#ffffff', 0.16));
    grad.addColorStop(0.55, bg);
    grad.addColorStop(1, mix(bg, '#2a1c12', 0.14));
    c.fillStyle = grad;
    round(6, 6, W - 12, H - 12, 16);
    c.fill();
    for (let i = 0; i < 520; i += 1) {
      const gx = 12 + ctx.rand() * (W - 24), gy = 12 + ctx.rand() * (H - 24);
      c.fillStyle = ctx.rand() > 0.5 ? 'rgba(255,250,236,0.28)' : 'rgba(84,58,40,0.10)';
      c.fillRect(gx, gy, 1 + ctx.rand() * 2, 1 + ctx.rand() * 1.5);
    }
    // Painted frame: an oxide band outside, a gold rule inside, a hairline in.
    c.strokeStyle = edge;
    c.lineWidth = 7;
    round(12, 12, W - 24, H - 24, 12);
    c.stroke();
    c.strokeStyle = '#d8a445';
    c.lineWidth = 2.6;
    round(23, 23, W - 46, H - 46, 8);
    c.stroke();
    c.strokeStyle = 'rgba(70,44,28,0.32)';
    c.lineWidth = 1.2;
    round(30, 30, W - 60, H - 60, 6);
    c.stroke();
    // Corner rosettes: a gold bead with a darker heart and two little leaves.
    for (const [rx, ry] of [[44, 44], [W - 44, 44], [44, H - 44], [W - 44, H - 44]]) {
      c.fillStyle = '#d8a445';
      c.beginPath(); c.arc(rx, ry, 8.5, 0, TAU); c.fill();
      c.fillStyle = edge;
      c.beginPath(); c.arc(rx, ry, 3.4, 0, TAU); c.fill();
      c.fillStyle = 'rgba(216,164,69,0.75)';
      c.beginPath(); c.ellipse(rx + (rx < W / 2 ? 12 : -12), ry, 7, 2.6, rx < W / 2 ? -0.5 : 0.5, 0, TAU); c.fill();
    }
    // Twin-lobed sprout print either side of the lettering (the tile border motive).
    for (const sx of [92, W - 92]) {
      c.save();
      c.translate(sx, 118);
      c.fillStyle = '#c4503a';
      c.beginPath(); c.ellipse(-10, 2, 10.5, 12.5, -0.5, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(10, 2, 10.5, 12.5, 0.5, 0, TAU); c.fill();
      c.fillStyle = bg;
      c.beginPath(); c.arc(0, 3, 4.2, 0, TAU); c.fill();
      c.strokeStyle = '#6f8a45';
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 15); c.quadraticCurveTo(2, 26, 0, 36); c.stroke();
      c.fillStyle = '#6f8a45';
      c.beginPath(); c.ellipse(-8, 30, 7, 3, -0.5, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(8, 30, 7, 3, 0.5, 0, TAU); c.fill();
      c.restore();
    }
    // Lettering: chunky storybook face, a pale light edge then the ink.
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const face = o.font ?? '"Kalam", cursive';
    let size = o.fontSize ?? 92;
    if ('letterSpacing' in c) c.letterSpacing = '3px';
    c.font = `700 ${size}px ${face}`;
    // Shrink long labels instead of letting them run off the plaque.
    while (size > 18 && c.measureText(text).width > 520) {
      size -= 2;
      c.font = `700 ${size}px ${face}`;
    }
    c.fillStyle = 'rgba(255,250,236,0.72)';
    c.fillText(text, W / 2 + 2.5, 118 + 3.5);
    c.fillStyle = fg;
    c.fillText(text, W / 2, 118);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    // Gold underline flourish with a centre diamond.
    c.strokeStyle = '#c99437';
    c.lineWidth = 3.2;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(178, 176); c.quadraticCurveTo(W / 2, 194, W - 178, 176); c.stroke();
    for (const sx of [160, W - 160]) { c.beginPath(); c.arc(sx, 172, 3.6, 0, TAU); c.fillStyle = '#c99437'; c.fill(); }
    c.save();
    c.translate(W / 2, 184); c.rotate(Math.PI / 4); c.fillStyle = edge; c.fillRect(-4.5, -4.5, 9, 9);
    c.restore();
    map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  const mat = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : (o.bg ?? 0x22283c),
    map, roughness: 0.6, metalness: 0.05,
  });
  const mesh = ctx.plane(w, w * 0.3125, mat, x, y, z, { parent, cast: false });
  return mesh;
}

function addArch(ctx, x, y, z, w, h, o = {}) {
  const parent = o.parent ?? ctx.root;
  const g = ctx.group('Arch', x, y, z, parent);
  if (o.rot) g.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
  const mat = o.material ?? ctx.materials.brick;
  const thick = o.thick ?? 0.36;
  if (o.plinth) {
    // Stone footings reach down to the ground for an arch that stands just
    // outside a raised deck (the west seam of the station platform).
    for (const sx of [-w / 2, w / 2]) {
      ctx.box(thick + 0.26, o.plinth, thick * 1.15 + 0.26, ctx.materials.stoneDark, sx, -o.plinth / 2 + 0.02, 0, { parent: g });
    }
  }
  ctx.box(thick, h, thick * 1.15, mat, -w / 2, h / 2, 0, { parent: g });
  ctx.box(thick, h, thick * 1.15, mat, w / 2, h / 2, 0, { parent: g });
  ctx.torus(w / 2, thick * 0.54, mat, 0, h, 0, { parent: g, arc: Math.PI, rot: [0, 0, 0] });
  if (o.brassBand) {
    ctx.torus(w / 2 + 0.12, 0.075, ctx.materials.brass, 0, h, 0.02, { parent: g, arc: Math.PI });
  }
  return g;
}

// A brick canopy pillar: plinth, shaft, brass band, moss ring and a stepped
// stone capital capped by a low brass drum. Every cap piece is strictly wider
// than the piece below it and the drum is only 0.1 m tall, so the brass ribs
// that spring from the top seat cleanly in the drum instead of poking through
// the old 0.55 m brass stub and its stone slab (the "antlers through the
// pillar top" glitch). Returns the group; g.userData.topY is the local height
// of the brass drum's top face.
function addPillar(ctx, x, z, h, o = {}) {
  const parent = o.parent ?? ctx.root;
  const m = ctx.materials;
  const mat = o.material ?? m.brick;
  const g = ctx.group('Pillar', x, o.y ?? 0, z, parent);
  // The canopy pillars carry explicit rect obstacles in open-world.js so
  // their colliders hug the 0.96 m base exactly; opt out of the padded
  // auto-collider (which was 1.24 m wide and wedged against the bench).
  const nb = o.noBlocker !== false;
  ctx.box(0.98, 0.26, 0.98, mat, 0, 0.13, 0, { parent: g, noBlocker: nb });
  ctx.box(0.72, h, 0.72, mat, 0, 0.26 + h / 2, 0, { parent: g, noBlocker: nb });
  ctx.box(0.79, 0.09, 0.79, m.brass, 0, 0.26 + h * 0.52, 0, { parent: g, noBlocker: nb });
  ctx.torus(0.48, 0.07, m.moss, 0, 0.44, 0, { parent: g, rot: [Math.PI / 2, 0, 0], noBlocker: nb });
  const top = 0.26 + h;
  // Stepped capital: necking, abacus, brass drum. Each tier overlaps the one
  // below by a few centimetres so no seam can open or z-fight.
  ctx.box(0.80, 0.12, 0.80, m.stonePale, 0, top + 0.04, 0, { parent: g, noBlocker: nb });
  ctx.box(0.96, 0.14, 0.96, m.stoneDark, 0, top + 0.15, 0, { parent: g, noBlocker: nb });
  ctx.box(0.86, 0.05, 0.86, m.brass, 0, top + 0.235, 0, { parent: g, noBlocker: nb });
  ctx.cyl(0.24, 0.31, 0.11, m.brass, 0, top + 0.30, 0, { parent: g, seg: 12, noBlocker: nb });
  ctx.torus(0.29, 0.035, m.brass, 0, top + 0.255, 0, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 14, noBlocker: nb });
  g.userData.topY = top + 0.355;
  return g;
}

function addGableRoof(ctx, x, y, z, w, d, h, material, o = {}) {
  const parent = o.parent ?? ctx.root;
  const g = ctx.group('Roof', x, y, z, parent);
  const rotY = o.rotY ?? 0;
  g.rotation.y = rotY;
  ctx.box(w, 0.18, d, material, 0, 0, 0, { parent: g, rot: [0, 0, 0] });
  const left = ctx.box(w / 2 + 0.28, 0.16, d + 0.16, material, -w / 4, h / 2, 0, { parent: g });
  left.rotation.z = Math.atan2(h, w / 2);
  const right = ctx.box(w / 2 + 0.28, 0.16, d + 0.16, material, w / 4, h / 2, 0, { parent: g });
  right.rotation.z = -Math.atan2(h, w / 2);
  return g;
}

function addSimpleHouse(ctx, x, z, w, d, h, o = {}) {
  const g = o.parent
    ? ctx.group(o.name ?? 'Dwelling', x, o.y ?? 0, z, o.parent)
    : ctx.group(o.name ?? 'Dwelling', x, o.y ?? 0, z);
  const wall = o.wall ?? ctx.materials.brickDark;
  const roof = o.roof ?? ctx.materials.terracotta;
  if (o.shell) {
    // Walkable-safe walls: a house wider than the world's auto-collider limit
    // (6.5 m) would otherwise never block the player. The front face stays a
    // single slim plane behind the door and kitchen bay (the dooryard anchors
    // keep that side clear), while the back and both side walls are built as
    // separate slabs the collider pass can see, so Purl can never walk through
    // the walls or shelter inside the house.
    const tw = o.wallThickness ?? 0.8;
    // Deep back wall: its slab centre (not the outer face) sits far enough
    // from the pressure-hatch anchor apron that the collider pass keeps it.
    const bw = o.backThickness ?? 1.1;
    if (o.door) {
      // Real arched doorway: the front wall is one extruded slab with a
      // round-headed hole cut through it, so the room behind can actually be
      // walked into (the 7.6 m slab stays out of the auto-collider pass; the
      // side and back walls keep it sealed).
      const { x: dx, halfWidth: dr, spring: dsy, thick = 0.2 } = o.door;
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, h); shape.lineTo(-w / 2, h); shape.closePath();
      const hole = new THREE.Path();
      hole.moveTo(dx - dr, 0);
      hole.lineTo(dx - dr, dsy);
      hole.absarc(dx, dsy, dr, Math.PI, 0, true);
      hole.lineTo(dx + dr, 0);
      hole.closePath();
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 16 });
      geo.translate(0, 0, d / 2 - thick);
      ctx.mesh(geo, wall, 0, 0, 0, { parent: g });
    } else {
      ctx.box(w, h, 0.2, wall, 0, h / 2, d / 2 - 0.1, { parent: g });
    }
    for (const sx of [-1, 1]) {
      ctx.box(w / 2, h, bw, wall, sx * w / 4, h / 2, -d / 2 + bw / 2, { parent: g });
      ctx.box(tw, h, d, wall, sx * (w / 2 - tw / 2), h / 2, 0, { parent: g });
    }
  } else {
    ctx.box(w, h, d, wall, 0, h / 2, 0, { parent: g });
  }
  if (o.plinthRing) {
    // Stone footing as a rim around the walls: the interior stays clear at
    // deck height and the doorway gets no raised slab across it.
    const rim = 0.14, nh = 0.3;
    const from = -w / 2 - rim, to = w / 2 + rim;
    if (o.door) {
      const dl = o.door.x - o.door.halfWidth, dr2 = o.door.x + o.door.halfWidth;
      ctx.box(dl - from, nh, rim, ctx.materials.stoneDark, (from + dl) / 2, nh / 2, d / 2 + rim / 2, { parent: g });
      ctx.box(to - dr2, nh, rim, ctx.materials.stoneDark, (dr2 + to) / 2, nh / 2, d / 2 + rim / 2, { parent: g });
    } else {
      ctx.box(w + rim * 2, nh, rim, ctx.materials.stoneDark, 0, nh / 2, d / 2 + rim / 2, { parent: g });
    }
    ctx.box(w + rim * 2, nh, rim, ctx.materials.stoneDark, 0, nh / 2, -d / 2 - rim / 2, { parent: g });
    for (const sx of [-1, 1]) ctx.box(rim, nh, d, ctx.materials.stoneDark, sx * (w / 2 + rim / 2), nh / 2, 0, { parent: g });
  } else {
    ctx.box(w + 0.28, 0.3, d + 0.28, ctx.materials.stoneDark, 0, 0.15, 0, { parent: g });
  }
  addGableRoof(ctx, 0, h + 0.05, 0, w + 0.5, d + 0.45, o.roofHeight ?? 1.1, roof, { parent: g, rotY: o.rotY ?? 0 });
  if (o.windows !== false) {
    const n = o.windowCount ?? 2;
    for (let i = 0; i < n; i++) {
      const wx = -w * 0.28 + (i / Math.max(1, n - 1)) * w * 0.56;
      addWindow(ctx, wx, h * 0.58, d / 2 + 0.035, 0.62, 0.72, { parent: g, cool: o.coolWindow === i });
    }
  }
  if (o.chimney) {
    ctx.box(0.58, 1.5, 0.58, ctx.materials.brickDark, w * 0.28, h + 0.74, -d * 0.16, { parent: g });
    ctx.box(0.76, 0.16, 0.76, ctx.materials.stoneDark, w * 0.28, h + 1.54, -d * 0.16, { parent: g });
  }
  if (o.lamp) ctx.lamp(-w * 0.28, h * 0.65, d / 2 + 0.28, { parent: g, light: o.light, intensity: 1.25, distance: 5.5, seed: x + z });
  return g;
}

// The keeper's room behind the kettle-house door: pale plank floor at deck
// height (local y 0.08 = world 0.56), cream plaster above a light board
// wainscot, a lit iron stove with a copper kettle, a low bunk with a folded
// blanket, a shelf of jars and books, a side table and stool, a chest, a peg
// rail with a coat, warm/cool inner window glows, a wall sconce and a bright
// hanging lamp. Authored in the room group's local metres (interior x -3..3,
// z -0.6..1.2, clear height 3.2); the middle of the floor in front of the
// door is kept free of tall props so Purl stays easy to see. Set dressing
// only: the group is noBlocker and lives outside the fading house group, so
// the room stays solid and bright when Purl is inside and the roof ghosts.
function addKeeperRoom(ctx, parent) {
  const m = ctx.materials;
  const room = parent;
  room.userData.noBlocker = true;
  // ── Floor, threshold, mat ────────────────────────────────────────────
  ctx.box(6.0, 0.08, 1.9, m.wood, 0, 0.04, 0.33, { parent: room });
  for (let i = 0; i < 7; i++) ctx.box(0.024, 0.012, 1.84, m.woodDark, -2.55 + i * 0.85, 0.085, 0.33, { parent: room, cast: false });
  ctx.box(1.46, 0.1, 0.62, m.stoneDark, 1.1, 0.03, 1.34, { parent: room });
  ctx.box(1.34, 0.03, 0.44, m.woodDark, 1.1, 0.085, 1.32, { parent: room, cast: false });
  // Light-coloured rug with a slim warm border and two terracotta stripes,
  // laid just inside the door so the floor reads pale, not dark.
  ctx.box(1.48, 0.022, 0.68, m.terracotta, 0.62, 0.097, 0.74, { parent: room, cast: false, rot: [0, 0.04, 0] });
  ctx.box(1.38, 0.024, 0.58, m.clothCream, 0.62, 0.099, 0.74, { parent: room, cast: false, rot: [0, 0.04, 0] });
  for (const rx of [0.2, 1.04]) ctx.box(0.07, 0.025, 0.58, m.terracotta, rx, 0.1, 0.74 + (rx - 0.62) * 0.04, { parent: room, cast: false, rot: [0, 0.04, 0] });
  ctx.box(0.6, 0.026, 0.34, m.shell, 0.62, 0.101, 0.74, { parent: room, cast: false, rot: [0, 0.04, 0] });
  // ── Linings and ceiling: cream plaster over light boards ─────────────
  ctx.box(6.0, 0.95, 0.05, m.wood, 0, 0.555, -0.572, { parent: room });
  ctx.box(6.0, 2.14, 0.04, m.ceramic, 0, 2.11, -0.568, { parent: room });
  ctx.box(6.0, 0.07, 0.075, m.woodDark, 0, 1.04, -0.57, { parent: room });
  for (const sx of [-1, 1]) {
    ctx.box(0.05, 0.95, 1.86, m.wood, sx * 2.972, 0.555, 0.33, { parent: room });
    ctx.box(0.04, 2.14, 1.86, m.ceramic, sx * 2.968, 2.11, 0.33, { parent: room });
    ctx.box(0.075, 0.07, 1.86, m.woodDark, sx * 2.97, 1.04, 0.33, { parent: room });
  }
  ctx.box(6.0, 0.08, 1.9, m.wood, 0, 3.2, 0.33, { parent: room });
  for (let i = 0; i < 5; i++) ctx.box(0.1, 0.1, 1.88, m.woodDark, -2.4 + i * 1.2, 3.14, 0.33, { parent: room });
  // Inside faces of both front windows: a cool glow in the east window and a
  // warm one in the west, each with thin brass muntins.
  for (const [wx, ww, glowMat] of [[2.72, 0.58, m.lampCool], [-2.76, 0.48, m.lamp]]) {
    ctx.box(ww, 0.68, 0.04, glowMat, wx, 1.9, 1.182, { parent: room, cast: false });
    ctx.box(ww + 0.1, 0.07, 0.07, m.brass, wx, 2.26, 1.19, { parent: room });
    ctx.box(ww + 0.1, 0.07, 0.07, m.brass, wx, 1.54, 1.19, { parent: room });
    for (const ex of [-1, 1]) ctx.box(0.07, 0.74, 0.07, m.brass, wx + ex * (ww / 2 + 0.03), 1.9, 1.19, { parent: room });
    ctx.box(0.045, 0.68, 0.06, m.brass, wx, 1.9, 1.19, { parent: room });
    ctx.box(ww, 0.045, 0.06, m.brass, wx, 1.9, 1.19, { parent: room });
  }
  // A hand-drawn route chart pinned to the plaster above the bunk.
  ctx.box(0.64, 0.46, 0.035, m.woodDark, -1.55, 2.12, -0.543, { parent: room });
  ctx.box(0.54, 0.36, 0.025, m.shell, -1.55, 2.12, -0.526, { parent: room, cast: false });
  ctx.box(0.4, 0.03, 0.024, m.woodDark, -1.55, 2.17, -0.524, { parent: room, cast: false, rot: [0, 0, 0.14] });
  ctx.box(0.28, 0.026, 0.024, m.woodDark, -1.58, 2.06, -0.524, { parent: room, cast: false, rot: [0, 0, -0.09] });
  ctx.sphere(0.03, m.brass, -1.55, 2.33, -0.52, { parent: room, seg: 6 });
  // ── Iron stove with ember glow, flue and copper kettle (west back) ──
  const stove = ctx.group('Keeper stove', -2.32, 0.08, -0.2, room);
  ctx.box(0.98, 0.08, 0.7, m.stoneDark, 0, 0.04, 0, { parent: stove });
  for (const sx of [-0.4, 0.4]) for (const sz of [-0.26, 0.26]) ctx.box(0.09, 0.2, 0.09, m.iron, sx, 0.18, sz, { parent: stove });
  ctx.box(0.88, 0.8, 0.62, m.iron, 0, 0.63, 0, { parent: stove });
  ctx.box(0.94, 0.07, 0.68, m.iron, 0, 1.06, 0, { parent: stove });
  ctx.box(0.56, 0.36, 0.04, m.woodDark, 0, 0.6, 0.31, { parent: stove });
  ctx.box(0.38, 0.18, 0.035, m.lamp, 0, 0.62, 0.332, { parent: stove, cast: false });
  for (const gx of [-0.12, 0, 0.12]) ctx.box(0.03, 0.19, 0.03, m.iron, gx, 0.62, 0.348, { parent: stove, cast: false });
  ctx.sphere(0.05, m.brass, 0.21, 0.62, 0.35, { parent: stove, seg: 8 });
  ctx.cyl(0.09, 0.11, 2.02, m.iron, 0.24, 2.1, -0.14, { parent: stove, seg: 9 });
  ctx.cyl(0.14, 0.14, 0.06, m.brass, 0.24, 1.42, -0.14, { parent: stove, seg: 10 });
  ctx.cyl(0.3, 0.3, 0.05, m.iron, 0.24, 3.12, -0.14, { parent: stove, seg: 12 });
  ctx.sphere(0.2, m.copper, -0.1, 1.22, 0.0, { parent: stove, scale: [1.15, 0.86, 0.95], seg: 12 });
  ctx.cyl(0.1, 0.17, 0.06, m.copper, -0.1, 1.38, 0.0, { parent: stove, seg: 12 });
  ctx.sphere(0.045, m.brass, -0.1, 1.44, 0.0, { parent: stove, seg: 8 });
  ctx.tube([[-0.1, 1.27, 0.17], [-0.02, 1.37, 0.27], [0.1, 1.44, 0.21]], 0.032, m.copper, { parent: stove, segments: 8 });
  ctx.torus(0.155, 0.03, m.brass, -0.1, 1.47, 0, { parent: stove, arc: Math.PI });
  ctx.cyl(0.014, 0.014, 0.3, m.iron, 0.36, 1.28, 0.06, { parent: stove, seg: 5 });
  ctx.sphere(0.135, m.copper, 0.36, 1.06, 0.06, { parent: stove, scale: [1.1, 0.8, 1.1], seg: 10 });
  ctx.torus(0.1, 0.022, m.brass, 0.36, 1.15, 0.06, { parent: stove, arc: Math.PI, rot: [0, 0, 0] });
  // ── Low bunk with cream bedding and a small folded blanket ───────────
  const bed = ctx.group('Keeper bunk', -0.78, 0.08, -0.26, room);
  ctx.box(1.9, 0.12, 0.64, m.woodDark, 0, 0.32, 0, { parent: bed });
  for (const sx of [-0.86, 0.86]) for (const sz of [-0.26, 0.26]) ctx.box(0.09, 0.3, 0.09, m.woodDark, sx, 0.15, sz, { parent: bed });
  ctx.box(0.08, 0.66, 0.62, m.wood, -0.95, 0.57, 0, { parent: bed });
  ctx.box(0.08, 0.46, 0.62, m.wood, 0.95, 0.47, 0, { parent: bed });
  ctx.box(1.78, 0.16, 0.58, m.clothCream, 0, 0.46, 0, { parent: bed });
  ctx.box(0.44, 0.13, 0.42, m.shell, -0.6, 0.6, 0, { parent: bed, rot: [0, 0.09, 0.03] });
  ctx.box(0.58, 0.09, 0.54, m.terracotta, 0.5, 0.58, 0, { parent: bed });
  ctx.box(0.54, 0.07, 0.5, m.terracotta, 0.48, 0.66, 0, { parent: bed });
  ctx.box(0.6, 0.026, 0.56, m.clothCream, 0.5, 0.636, 0, { parent: bed, cast: false });
  // ── Shelf of jars, tins and books above the bunk ─────────────────────
  const shelf = ctx.group('Keeper shelf', -0.62, 0, -0.46, room);
  ctx.box(1.72, 0.06, 0.24, m.wood, 0, 1.82, 0, { parent: shelf });
  for (const sx of [-0.7, 0.7]) ctx.box(0.06, 0.22, 0.2, m.woodDark, sx, 1.69, -0.01, { parent: shelf });
  const jarCols = [m.ceramic, m.copper, m.brass, m.terracotta, m.shell];
  for (let i = 0; i < 5; i++) {
    const jx = -0.68 + i * 0.3;
    const jh = 0.19 + (i % 3) * 0.055;
    ctx.cyl(0.075, 0.085, jh, jarCols[i], jx, 1.85 + jh / 2, 0.0, { parent: shelf, seg: 9 });
    ctx.cyl(0.06, 0.06, 0.035, m.woodDark, jx, 1.85 + jh + 0.015, 0.0, { parent: shelf, seg: 9 });
  }
  for (let i = 0; i < 4; i++) {
    ctx.box(0.055, 0.27 - (i % 2) * 0.045, 0.2, i % 2 ? m.cloth : m.woodDark, 0.68 + i * 0.062, 1.97, 0.0, { parent: shelf, rot: [0, 0, i === 3 ? -0.24 : 0] });
  }
  // ── Side table with mug, tin plate, folded cloth; stool ──────────────
  const table = ctx.group('Keeper side table', -0.86, 0.08, 0.66, room);
  ctx.box(0.62, 0.055, 0.42, m.wood, 0, 0.58, 0, { parent: table });
  for (const sx of [-0.25, 0.25]) for (const sz of [-0.15, 0.15]) ctx.box(0.055, 0.56, 0.055, m.woodDark, sx, 0.28, sz, { parent: table });
  ctx.cyl(0.055, 0.065, 0.09, m.ceramic, -0.14, 0.655, 0.02, { parent: table, seg: 9 });
  ctx.torus(0.04, 0.014, m.ceramic, -0.075, 0.66, 0.02, { parent: table, arc: Math.PI * 1.4 });
  ctx.box(0.26, 0.035, 0.2, m.clothCream, 0.12, 0.625, -0.02, { parent: table, rot: [0, 0.2, 0] });
  ctx.sphere(0.075, m.brass, 0.14, 0.64, 0.02, { parent: table, scale: [1.25, 0.42, 1.05], seg: 8 });
  const stool = ctx.group('Keeper stool', -0.2, 0.08, 0.98, room);
  ctx.cyl(0.19, 0.21, 0.07, m.wood, 0, 0.42, 0, { parent: stool, seg: 12 });
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.4; ctx.cyl(0.028, 0.034, 0.42, m.woodDark, Math.cos(a) * 0.12, 0.21, Math.sin(a) * 0.12, { parent: stool, seg: 6 }); }
  // ── Chest, peg rail and coat against the east side wall ──────────────
  const chest = ctx.group('Keeper chest', 2.56, 0.08, 0.42, room);
  ctx.box(0.62, 0.5, 0.9, m.woodDark, 0, 0.25, 0, { parent: chest });
  ctx.box(0.68, 0.08, 0.96, m.wood, 0, 0.54, 0, { parent: chest });
  ctx.box(0.66, 0.07, 0.94, m.iron, 0, 0.38, 0, { parent: chest, cast: false });
  ctx.box(0.06, 0.12, 0.14, m.brass, -0.33, 0.44, 0, { parent: chest });
  ctx.box(0.05, 0.14, 0.92, m.wood, 2.94, 1.58, 0.5, { parent: room });
  for (let i = 0; i < 4; i++) ctx.cyl(0.02, 0.028, 0.14, m.woodDark, 2.88, 1.58, 0.16 + i * 0.23, { parent: room, rot: [0, 0, Math.PI / 2], seg: 7 });
  ctx.box(0.1, 0.52, 0.34, m.terracotta, 2.8, 1.3, 0.4, { parent: room, rot: [0, 0, 0.03] });
  ctx.box(0.14, 0.26, 0.3, m.woodDark, 2.8, 1.3, 0.86, { parent: room });
  ctx.box(0.04, 0.08, 0.12, m.brass, 2.72, 1.32, 0.86, { parent: room });
  // ── Little pendant over the shelf (emissive, plus a modest warm light) ─
  ctx.box(0.16, 0.24, 0.04, m.brass, -0.62, 2.9, -0.55, { parent: room });
  ctx.tube([[-0.62, 2.94, -0.54], [-0.62, 3.0, -0.42], [-0.62, 3.08, -0.28]], 0.022, m.brass, { parent: room, segments: 8, radial: 5 });
  ctx.lamp(-0.62, 2.56, -0.28, { parent: room, style: 'hanging', color: 0xffc873, light: true, intensity: 0.9, distance: 4.8, seed: 9 });
  // ── One bright swinging hanging lamp in the middle of the room ───────
  ctx.lamp(0.35, 2.62, 0.46, { parent: room, style: 'hanging', color: 0xffd28a, light: true, intensity: 2.6, distance: 8.5, seed: 5 });
  return room;
}

// The kettle-house door, clearly broken: a plank door hanging askew from its
// one remaining top hinge on the WEST jamb, swung wide out over the porch
// toward the kitchen bay (so the arch stays completely clear to walk
// through), leaning on its hinge, free edge drooping until the bottom corner
// drags on the terrace. One plank is snapped off half-way, the outer plank is
// split and dangling, the lower batten is broken in two, the lower hinge is
// torn off the jamb and the brass pull handle is bent. It faces the play
// camera, is set dressing (noBlocker) in the room group, and stays wholly
// west of the doorway (local x <= 0.40), so it never hides Purl inside.
function addBrokenDoor(ctx, parent) {
  const m = ctx.materials;
  const g = ctx.group('Broken kettle door', 0, 0, 0, parent);
  g.userData.noBlocker = true;
  // The torn-off lower hinge on the outer face of the west jamb: its strap
  // and empty knuckle still bolted to the brick, the leaf half bent out.
  ctx.box(0.13, 0.5, 0.05, m.iron, 0.26, 0.46, 1.625, { parent: g });
  ctx.torus(0.075, 0.03, m.iron, 0.32, 0.76, 1.64, { parent: g, rot: [Math.PI / 2, 0, 0] });
  ctx.box(0.3, 0.12, 0.035, m.iron, 0.44, 0.72, 1.62, { parent: g, rot: [0.2, -0.25, 0.55] });
  ctx.box(0.05, 0.05, 0.05, m.brass, 0.39, 0.68, 1.6, { parent: g });
  // Top hinge knuckle on the west jamb, with the leaf hanging from it.
  ctx.torus(0.06, 0.026, m.iron, 0.385, 2.16, 1.47, { parent: g, rot: [Math.PI / 2, 0, 0] });
  const hinge = ctx.group('Kettle door leaf', 0.385, 2.16, 1.46, g);
  // Swung ~137 degrees out from closed, leaning off the hinge, free edge
  // drooping so the bottom corner drags on the porch beside the kitchen bay.
  hinge.rotation.set(-0.12, -2.4, -0.085);
  const planks = [
    { x: 0.17, top: 0.02, bottom: -2.04, w: 0.33, mat: m.woodDark, rot: 0.0 },
    { x: 0.51, top: 0.02, bottom: -2.04, w: 0.33, mat: m.wood, rot: -0.015 },
    { x: 0.85, top: 0.02, bottom: -1.0, w: 0.33, mat: m.woodDark, rot: 0.02 },    // snapped off half-way
    { x: 1.19, top: 0.02, bottom: -1.84, w: 0.31, mat: m.wood, rot: -0.035 },    // split and short
  ];
  for (const pl of planks) {
    const h = Math.abs(pl.bottom - pl.top);
    ctx.box(pl.w, h, 0.075, pl.mat, pl.x, (pl.top + pl.bottom) / 2, 0, { parent: hinge, rot: [0, 0, pl.rot] });
  }
  // Jagged splinter at the snapped plank and a dangling splinter on the split.
  ctx.cone(0.115, 0.28, m.woodDark, 0.85, -1.14, 0, { parent: hinge, seg: 4, rot: [0, 0.6, Math.PI], cast: false });
  ctx.box(0.075, 0.26, 0.055, m.wood, 1.03, -1.97, -0.01, { parent: hinge, rot: [0, 0, -0.24], cast: false });
  // Battens: the upper one still spans the planks; the lower one is snapped
  // at the missing plank, its broken half hanging askew by one nail.
  ctx.box(1.28, 0.14, 0.125, m.woodDark, 0.66, -0.42, 0, { parent: hinge, rot: [0, 0, -0.012] });
  ctx.box(0.5, 0.14, 0.125, m.woodDark, 0.32, -1.78, 0, { parent: hinge, rot: [-0.05, 0, -0.03] });
  ctx.box(0.46, 0.13, 0.115, m.woodDark, 0.94, -1.9, -0.02, { parent: hinge, rot: [-0.18, -0.06, -0.48] });
  // Remaining top hinge strap with rivets, and a bent brass pull handle on
  // the face that greets the porch.
  ctx.box(0.44, 0.17, 0.12, m.iron, 0.2, -0.08, 0, { parent: hinge });
  for (const rx of [0.08, 0.2, 0.32]) {
    ctx.sphere(0.022, m.brass, rx, -0.08, 0.07, { parent: hinge, seg: 6 });
    ctx.sphere(0.022, m.brass, rx, -0.08, -0.07, { parent: hinge, seg: 6 });
  }
  ctx.box(0.2, 0.06, 0.05, m.brass, 1.08, -1.02, -0.068, { parent: hinge, rot: [0, 0, 0.45] });
  ctx.torus(0.085, 0.026, m.brass, 1.18, -1.15, -0.075, { parent: hinge, rot: [0.35, 0, -0.75] });
  return g;
}

function addHills(ctx, palette, o = {}) {
  const parent = o.parent ?? ctx.root;
  const count = Math.round((o.count ?? 11) * Math.min(1.1, ctx.q + 0.12));
  const colors = palette.map((hex) => new THREE.MeshStandardMaterial({
    color: hex, roughness: 1, flatShading: true,
  }));
  const x0 = o.x0 ?? -30, x1 = o.x1 ?? 30;
  for (let i = 0; i < count; i++) {
    const x = count > 1 ? x0 + (i / (count - 1)) * (x1 - x0) + (ctx.rand() - 0.5) * 2 : (x0 + x1) / 2;
    const z = (o.z ?? -13) - ctx.rand() * (o.depth ?? 7);
    const r = (o.radius ?? 4.6) * (0.7 + ctx.rand() * 0.65);
    const h = (o.height ?? 6.0) * (0.55 + ctx.rand() * 0.75);
    const mat = colors[i % colors.length];
    const mound = ctx.cone(r, h, mat, x, h * 0.42 + (o.y ?? -0.2), z, {
      parent, seg: 6, cast: false, rot: [0, ctx.rand() * TAU, 0], scale: [1.0, 1.0, 0.55],
    });
    // Break the cone silhouette with a secondary folded shoulder.
    ctx.sphere(r * 0.58, mat, x + r * 0.4, h * 0.45, z + 0.15, {
      parent, seg: 8, cast: false, scale: [1.2, 1.6, 0.55], rot: [0, 0, 0.3],
    });
  }
  return colors;
}

function addWaterfall(ctx, x, z, h = 7, o = {}) {
  const g = ctx.group('Waterfall', x, 0, z);
  const width = o.width ?? 1.4;
  const mat = new THREE.MeshBasicMaterial({
    color: o.color ?? 0xb7e2e0, transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const water = ctx.plane(width, h, mat, 0, h / 2 + 0.5, 0, { parent: g, cast: false, sx: 2, sy: 8 });
  const pos = water.geometry.attributes.position;
  const base = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) base.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
  ctx.addAnimated(water, (t) => {
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, Math.sin(t * 2.2 + base[i * 3 + 1] * 1.8) * 0.08 + Math.sin(t * 1.1 + base[i * 3]) * 0.05);
    }
    pos.needsUpdate = true;
  });
  ctx.box(width + 0.9, 0.25, 1.2, ctx.materials.stoneDark, 0, h + 0.18, -0.05, { parent: g, cast: false });
  return g;
}

function addPorchSteps(ctx, x, y, z, w, yaw = 0, material) {
  const g = ctx.group('Steps', x, y, z);
  g.rotation.y = yaw;
  const mat = material ?? ctx.materials.stoneDark;
  for (let i = 0; i < 3; i++) {
    ctx.box(w, 0.14, 0.48 + i * 0.28, mat, 0, 0.07 + i * 0.14, -i * 0.28, { parent: g });
  }
  return g;
}

function addPlanter(ctx, x, y, z, w, d, kind = 'fern', o = {}) {
  const g = o.parent
    ? ctx.group('Planter', x, y, z, o.parent)
    : ctx.group('Planter', x, y, z);
  ctx.box(w, 0.42, d, ctx.materials.terracotta, 0, 0.21, 0, { parent: g });
  ctx.box(w - 0.16, 0.08, d - 0.16, ctx.materials.soil, 0, 0.45, 0, { parent: g });
  const n = Math.max(2, Math.round(w * d * 1.7));
  for (let i = 0; i < n; i++) {
    const px = (ctx.rand() - 0.5) * (w - 0.35);
    const pz = (ctx.rand() - 0.5) * (d - 0.35);
    if (kind === 'reed') ctx.plant(px, 0.46, pz, 'reed', { parent: g, growth: 0.7 + ctx.rand() * 0.5 });
    else ctx.plant(px, 0.46, pz, kind, { parent: g, growth: 0.55 + ctx.rand() * 0.55 });
  }
  return g;
}

function addCrate(ctx, x, y, z, s = 0.62, mat = ctx.materials.wood) {
  const g = ctx.group('Crate', x, y, z);
  ctx.box(s, s, s, mat, 0, s / 2, 0, { parent: g });
  for (const sx of [-1, 1]) {
    ctx.box(0.07, s + 0.06, 0.07, ctx.materials.brass, sx * s * 0.42, s / 2, s * 0.52, { parent: g, cast: false });
  }
  ctx.box(s + 0.07, 0.075, 0.07, ctx.materials.brass, 0, s * 0.73, s * 0.52, { parent: g, cast: false });
  return g;
}

function addCup(ctx, x, y, z) {
  const g = ctx.group('Signal cup', x, y, z);
  // Cracked handled ceramic cup, generous interaction anchor at its base.
  ctx.cyl(0.16, 0.11, 0.27, ctx.materials.ceramic, 0, 0.135, 0);
  ctx.torus(0.155, 0.022, ctx.materials.ceramic, 0, 0.27, 0);
  ctx.cyl(0.125, 0.09, 0.025, ctx.materials.water, 0, 0.268, 0, { cast: false });
  ctx.torus(0.17, 0.035, ctx.materials.ceramic, 0.16, 0.165, 0, { rot: [0, 0, 0], arc: Math.PI * 1.5 });
  // A visible zig-zag fired crack.
  ctx.box(0.018, 0.12, 0.016, ctx.materials.woodDark, 0.04, 0.16, 0.156, { rot: [0, 0, 0.35], cast: false });
  ctx.box(0.018, 0.08, 0.016, ctx.materials.woodDark, 0.075, 0.09, 0.148, { rot: [0, 0, -0.42], cast: false });
  return g;
}

// Woven banner cloth: vertical ticking stripes, cross-weave and a faded top.
function makeBannerClothTexture(base, stripe, accent) {
  return stationCanvas(64, 64, (g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 16) {
      g.fillStyle = stripe; g.fillRect(x + 4, 0, 7, H);
      g.fillStyle = accent; g.fillRect(x + 4, 0, 1.8, H);
    }
    for (let y = 0; y < H; y += 3) { g.fillStyle = 'rgba(20,14,24,0.10)'; g.fillRect(0, y, W, 1); }
    g.fillStyle = 'rgba(255,240,220,0.12)'; g.fillRect(0, 0, W, 3);
    g.fillStyle = 'rgba(18,12,20,0.16)'; g.fillRect(0, H - 5, W, 5);
  }, { repeat: [1, 1], anisotropy: 4 });
}

// Worn canvas tarp cloth for the canopy roof: coarse uneven weave, sun-bleach
// and damp blotches, long soft creases, stitched seams, faded mended patches,
// rust-ringed eyelets, dust flecks and a darkened hem. Painted once per panel
// with its own seed so no two tarps share the same wear.
function makeTarpClothTexture(kind, seed) {
  const pal = kind === 'blue'
    ? { base: '#3d5374', light: '134,158,190', dark: '14,22,40', patch: '#4b6382', stitch: '214,206,190', stain: '26,20,30' }
    : { base: '#7c4a55', light: '196,130,128', dark: '38,20,26', patch: '#8d5b60', stitch: '238,206,176', stain: '44,26,22' };
  return stationCanvas(256, 256, (g, W, H) => {
    const r = mulberry32(seed);
    g.fillStyle = pal.base; g.fillRect(0, 0, W, H);
    // Coarse canvas weave: uneven threads both ways.
    for (let y = 0; y < H; y += 3) {
      g.fillStyle = `rgba(255,255,255,${(0.025 + r() * 0.03).toFixed(3)})`; g.fillRect(0, y, W, 1);
      g.fillStyle = `rgba(${pal.dark},${(0.05 + r() * 0.05).toFixed(3)})`; g.fillRect(0, y + 1, W, 1);
    }
    for (let x = 0; x < W; x += 4) {
      g.fillStyle = `rgba(${pal.light},${(0.05 + r() * 0.05).toFixed(3)})`; g.fillRect(x, 0, 1, H);
      g.fillStyle = `rgba(${pal.dark},${(0.04 + r() * 0.05).toFixed(3)})`; g.fillRect(x + 2, 0, 1, H);
    }
    // Broad sun-bleach and damp blotches.
    for (let i = 0; i < 7; i += 1) {
      const x = r() * W, y = r() * H, rad = 26 + r() * 54;
      const grad = g.createRadialGradient(x, y, 2, x, y, rad);
      const cl = r() < 0.5 ? pal.light : pal.dark;
      grad.addColorStop(0, `rgba(${cl},${(0.15 + r() * 0.12).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${cl},0)`);
      g.fillStyle = grad; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // Long soft creases where the tarp folded over the rafters.
    for (let i = 0; i < 4; i += 1) {
      const x0 = r() * W, y0 = r() * H, a = r() * Math.PI, len = 70 + r() * 110;
      const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
      g.strokeStyle = `rgba(${pal.dark},0.20)`; g.lineWidth = 5 + r() * 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = `rgba(${pal.light},0.16)`; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x0 + 3, y0 - 2); g.lineTo(x1 + 3, y1 - 2); g.stroke();
    }
    // Stitched seams: one long mend and two faded patches sewn back on.
    g.setLineDash([5, 4]); g.lineWidth = 1.5;
    const seamY = H * (0.28 + r() * 0.45);
    g.strokeStyle = `rgba(${pal.stitch},0.55)`;
    g.beginPath(); g.moveTo(8, seamY); g.bezierCurveTo(W * 0.3, seamY - 6, W * 0.7, seamY + 6, W - 8, seamY - 2); g.stroke();
    for (let i = 0; i < 2; i += 1) {
      const pw = 26 + r() * 30, ph = 22 + r() * 26, px = 20 + r() * (W - 60), py = 20 + r() * (H - 60);
      g.save(); g.translate(px + pw / 2, py + ph / 2); g.rotate((r() - 0.5) * 0.5);
      g.fillStyle = pal.patch; g.fillRect(-pw / 2, -ph / 2, pw, ph);
      g.strokeStyle = `rgba(${pal.stitch},0.6)`; g.strokeRect(-pw / 2 + 2, -ph / 2 + 2, pw - 4, ph - 4);
      g.restore();
    }
    g.setLineDash([]);
    // Brown stains and rust-ringed brass eyelets near the hems.
    for (let i = 0; i < 3; i += 1) {
      const x = r() * W, y = r() * H, rad = 12 + r() * 22;
      const grad = g.createRadialGradient(x, y, 1, x, y, rad);
      grad.addColorStop(0, `rgba(${pal.stain},0.28)`); grad.addColorStop(1, `rgba(${pal.stain},0)`);
      g.fillStyle = grad; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 4; i += 1) {
      const ex = i < 2 ? 12 + r() * 10 : W - 12 - r() * 10;
      const ey = i % 2 ? 14 + r() * 12 : H - 14 - r() * 12;
      g.strokeStyle = 'rgba(40,28,18,0.8)'; g.lineWidth = 2.4; g.beginPath(); g.arc(ex, ey, 4, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(226,172,82,0.55)'; g.lineWidth = 1; g.beginPath(); g.arc(ex, ey, 3, 0, Math.PI * 2); g.stroke();
    }
    // Dust flecks, then a shadowed hem on all four edges.
    for (let i = 0; i < 46; i += 1) {
      g.fillStyle = r() < 0.5 ? `rgba(${pal.light},0.20)` : `rgba(${pal.dark},0.22)`;
      g.fillRect(r() * W, r() * H, 1 + r() * 1.6, 1 + r() * 1.6);
    }
    const hemT = g.createLinearGradient(0, 0, 0, 14); hemT.addColorStop(0, `rgba(${pal.dark},0.32)`); hemT.addColorStop(1, `rgba(${pal.dark},0)`);
    g.fillStyle = hemT; g.fillRect(0, 0, W, 14);
    const hemB = g.createLinearGradient(0, H, 0, H - 14); hemB.addColorStop(0, `rgba(${pal.dark},0.34)`); hemB.addColorStop(1, `rgba(${pal.dark},0)`);
    g.fillStyle = hemB; g.fillRect(0, H - 14, W, 14);
    const hemL = g.createLinearGradient(0, 0, 12, 0); hemL.addColorStop(0, `rgba(${pal.dark},0.26)`); hemL.addColorStop(1, `rgba(${pal.dark},0)`);
    g.fillStyle = hemL; g.fillRect(0, 0, 12, H);
    const hemR = g.createLinearGradient(W, 0, W - 12, 0); hemR.addColorStop(0, `rgba(${pal.dark},0.26)`); hemR.addColorStop(1, `rgba(${pal.dark},0)`);
    g.fillStyle = hemR; g.fillRect(W - 12, 0, 12, H);
  });
}

// A single tarp sheet: a subdivided cloth mesh whose outline is ragged and
// torn (waving hems, clipped corners, V notches), sagging and pleated over
// the rafters, with ripped holes and drooping torn corners. Built in the same
// local XY frame the old flat roof planes used, and only ever inset inward,
// so the roof stays inside its old footprint and the clock-clearance test
// keeps its bounds.
function buildTarpGeometry(w, h, o = {}) {
  const seed = o.seed ?? 1;
  const step = o.step ?? 0.38;
  const cols = Math.max(6, Math.round(w / step));
  const rows = Math.max(6, Math.round(h / step));
  const cuts = o.cuts || {};
  const holes = o.holes || [];
  const notches = o.notches || [];
  // Always positive: hems only ever pull inward, never past the old panel edge.
  const edgeInset = (t, ph) => 0.055 + 0.035 * Math.sin(t * 9.3 + ph) + 0.02 * Math.sin(t * 21.7 + ph * 2.1);
  const notchAt = (edge, t) => {
    let d = 0;
    for (const n of notches) {
      if (n.edge !== edge) continue;
      const k = Math.abs(t - n.at) / n.half;
      if (k < 1) d = Math.max(d, n.depth * (1 - k));
    }
    return d;
  };
  const pos = [], uvs = [], idx = [];
  for (let row = 0; row <= rows; row += 1) {
    const v = row / rows;
    for (let col = 0; col <= cols; col += 1) {
      const u = col / cols;
      let lx = (u - 0.5) * w, ly = (v - 0.5) * h;
      if (col === 0) lx += w * (edgeInset(v, seed * 0.37 + 0.8) + notchAt('w', v));
      if (col === cols) lx -= w * (edgeInset(v, seed * 0.53 + 2.1) + notchAt('e', v));
      if (row === 0) ly += h * (edgeInset(u, seed * 0.29 + 3.4) + notchAt('s', u));
      if (row === rows) ly -= h * (edgeInset(u, seed * 0.61 + 4.2) + notchAt('n', u));
      // Torn-off corners: clip a diagonal across the corner (never a whole side).
      if (cuts.bl) { const k = Math.max(0, cuts.bl - (u + v)); if (k > 0) { lx += w * k * 0.5; ly += h * k * 0.5; } }
      if (cuts.br) { const k = Math.max(0, cuts.br - ((1 - u) + v)); if (k > 0) { lx -= w * k * 0.5; ly += h * k * 0.5; } }
      if (cuts.tr) { const k = Math.max(0, cuts.tr - ((1 - u) + (1 - v))); if (k > 0) { lx -= w * k * 0.5; ly -= h * k * 0.5; } }
      if (cuts.tl) { const k = Math.max(0, cuts.tl - (u + (1 - v))); if (k > 0) { lx += w * k * 0.5; ly -= h * k * 0.5; } }
      // Sag between the supports, pleats running down the slope, quiet rumples.
      let z = 0;
      z -= (o.sag ?? 0.11) * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
      z += (o.fold ?? 0.055) * Math.sin(u * Math.PI * (o.folds ?? 5) + seed * 1.31 + v * 1.7) * (0.4 + 0.6 * Math.sin(Math.PI * v));
      z += 0.022 * Math.sin(u * 27 + v * 19 + seed * 2.3);
      if (o.droop) {
        const k = Math.max(0, 1 - Math.hypot((u - o.droop.u) * 2, (v - o.droop.v) * 2) / 0.55);
        if (k > 0) z -= k * k * o.droop.z;
      }
      pos.push(lx, ly, z); uvs.push(u, v);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      let skip = false;
      for (const hl of holes) {
        if (col >= hl.c0 && col < hl.c0 + hl.cw && row >= hl.r0 && row < hl.r0 + hl.ch) { skip = true; break; }
      }
      if (skip) continue;
      const a = row * (cols + 1) + col, b = a + 1, c = a + cols + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.userData.tarpGrid = { cols, rows };
  return geo;
}

function addBrokenCanopy(ctx, o = {}) {
  const m = ctx.materials;
  const g = ctx.group('Broken botanical canopy', 0, o.y ?? 0.46, 0);
  const TRUSS_Y = 6.05, TRUSS_Z = 1.2, TRUSS_BOTTOM = TRUSS_Y - 0.14;
  const EAVE_Y = 5.82, EAVE_Z = 3.86;
  // Four massive brick pillars with clean stepped capitals; the brass ribs
  // spring from the centre of each capital drum and curve up to the underside
  // of the timber truss, ending in bolted brass collars. They stay below the
  // roof line the whole way instead of piercing the panels or floating as
  // antlers over the pillar caps.
  const pillars = [[-16, 0.4], [-7.5, 2.6], [3.5, 2.4], [15, 1.0]];
  const pillarTops = [];
  for (const [x, z] of pillars) {
    const pillar = addPillar(ctx, x, z, 4.16, { parent: g });
    const topY = pillar.userData.topY;
    pillarTops.push([x, topY, z]);
    for (const s of [-1, 1]) {
      const ex = Math.max(-15.9, Math.min(15.8, x + s * 1.55));
      if (Math.abs(ex - x) < 0.9) continue;                 // end pillars carry one inward rib
      const dx = ex - x, dz = TRUSS_Z - z;
      ctx.tube([
        [x + s * 0.04, topY - 0.05, z],
        [x + dx * 0.14, topY + 0.4, z + dz * 0.14],
        [x + dx * 0.5, topY + 0.84, z + dz * 0.52],
        [x + dx * 0.85, TRUSS_BOTTOM - 0.17, z + dz * 0.88],
        [ex, TRUSS_BOTTOM - 0.06, TRUSS_Z],
      ], 0.08, m.brass, { parent: g, segments: 22, radial: 7 });
      // Brass saddle collar wrapping the truss at each rib landing.
      ctx.box(0.26, 0.18, 0.36, m.brass, ex, TRUSS_BOTTOM + 0.07, TRUSS_Z, { parent: g });
      ctx.sphere(0.085, m.brass, ex, TRUSS_BOTTOM - 0.07, TRUSS_Z, { parent: g, seg: 8 });
    }
  }
  // Long main timber truss (level, so every rib collar seats on it exactly).
  ctx.box(34, 0.28, 0.27, m.woodDark, -0.5, TRUSS_Y, TRUSS_Z, { parent: g });
  // Secondary iron tie-beam slung under the truss on brass web struts.
  ctx.box(30.4, 0.15, 0.18, m.iron, 0.5, 5.56, 0.5, { parent: g });
  for (let i = 0; i < 12; i++) {
    const x = -14.7 + i * 2.6;
    ctx.tube([[x, 5.63, 0.5], [x + 0.6, 5.72, 0.84], [x + 1.2, TRUSS_BOTTOM + 0.03, TRUSS_Z - 0.03]], 0.05, m.brass, { parent: g, segments: 8, radial: 5 });
  }
  // Rafters run from the truss down to the eave rail that carries the banners.
  for (let i = 0; i < 13; i++) {
    const x = -16.2 + i * 2.52;
    ctx.beam([x, TRUSS_Y - 0.05, TRUSS_Z + 0.1], [x, EAVE_Y + 0.04, EAVE_Z], 0.055, 0.05, m.woodDark, { parent: g, seg: 6 });
  }
  ctx.box(31.8, 0.14, 0.14, m.woodDark, -1.05, EAVE_Y, EAVE_Z, { parent: g });
  for (const ex of [-16.95, 14.85]) ctx.sphere(0.1, m.brass, ex, EAVE_Y, EAVE_Z, { parent: g, seg: 8 });
  // ── Tattered canvas tarps stretched over the canopy ──
  // Five worn cloth sheets alternate rose and blue across the rafters, with
  // exposed gaps where the framing shows through. Each is a real cloth mesh
  // (see buildTarpGeometry): wavy ragged hems, clipped torn corners, V
  // notches, sag and pleats, ripped holes and a drooping corner. Each carries
  // its own painted wear (coarse weave, sun-bleach, creases, stitched mends,
  // stains, rust-ringed eyelets) and is lashed down to the eave rail through
  // brass eyelets. The materials keep the historical 'Canopy rose roof' /
  // 'Canopy blue roof' names so the clock-clearance test and inspection tools
  // still find them.
  const tarpKinds = ['rose', 'blue', 'rose', 'blue', 'rose'];
  const tarpMats = tarpKinds.map((kind, i) => {
    const tex = makeTarpClothTexture(kind, 211 + i * 37);
    return new THREE.MeshStandardMaterial({
      name: kind === 'blue' ? 'Canopy blue roof' : 'Canopy rose roof',
      color: tex ? 0xffffff : (kind === 'blue' ? 0x3d5374 : 0x7c4a55),
      map: tex ?? null,
      roughness: 0.93,
      side: THREE.DoubleSide,
      emissive: kind === 'blue' ? 0x0a1626 : 0x2b0c08,
      emissiveIntensity: kind === 'blue' ? 0.22 : 0.2,
    });
  });
  const panels = [
    { x: -13.8, y: 6.16, z: 1.0, w: 5.6, h: 5.6, rz: -0.03, seed: 11,
      cuts: { br: 0.2, tl: 0.11 }, notches: [{ edge: 's', at: 0.27, half: 0.1, depth: 0.12 }, { edge: 'n', at: 0.7, half: 0.08, depth: 0.1 }],
      holes: [{ u: 0.62, v: 0.66, cw: 2, ch: 1 }, { u: 0.3, v: 0.3, cw: 1, ch: 2 }], droop: { u: 0.92, v: 0.06, z: 0.3 } },
    { x: -7.9, y: 6.2, z: 0.95, w: 5.4, h: 5.72, rz: 0.02, seed: 23,
      cuts: { bl: 0.17 }, notches: [{ edge: 's', at: 0.7, half: 0.09, depth: 0.1 }, { edge: 'e', at: 0.42, half: 0.12, depth: 0.1 }],
      holes: [{ u: 0.4, v: 0.72, cw: 1, ch: 1 }, { u: 0.72, v: 0.32, cw: 2, ch: 2 }], droop: { u: 0.04, v: 0.04, z: 0.26 } },
    { x: -1.5, y: 6.16, z: 1.1, w: 4.6, h: 5.42, rz: -0.025, seed: 37,
      cuts: { tr: 0.18, bl: 0.1 }, notches: [{ edge: 'w', at: 0.55, half: 0.14, depth: 0.13 }],
      holes: [{ u: 0.55, v: 0.42, cw: 1, ch: 2 }], droop: { u: 0.9, v: 0.1, z: 0.24 } },
    { x: 5.8, y: 6.24, z: 1.05, w: 5.2, h: 5.5, rz: 0.03, seed: 41,
      cuts: { tl: 0.16, br: 0.12 }, notches: [{ edge: 's', at: 0.45, half: 0.12, depth: 0.14 }],
      holes: [{ u: 0.28, v: 0.64, cw: 2, ch: 1 }, { u: 0.74, v: 0.3, cw: 1, ch: 1 }], droop: { u: 0.08, v: 0.08, z: 0.28 } },
    { x: 11.8, y: 6.2, z: 1.0, w: 4.5, h: 5.62, rz: -0.02, seed: 53,
      cuts: { tr: 0.2 }, notches: [{ edge: 'e', at: 0.6, half: 0.13, depth: 0.12 }, { edge: 's', at: 0.3, half: 0.08, depth: 0.09 }],
      holes: [{ u: 0.42, v: 0.35, cw: 1, ch: 1 }], droop: { u: 0.93, v: 0.06, z: 0.25 } },
  ];
  const tarpStep = ctx.quality === 'low' ? 0.62 : 0.38;
  panels.forEach((p, pi) => {
    const cols = Math.max(6, Math.round(p.w / tarpStep));
    const rows = Math.max(6, Math.round(p.h / tarpStep));
    const holes = p.holes.map((hl) => ({
      c0: Math.max(1, Math.min(cols - 1 - hl.cw, Math.floor(hl.u * cols))),
      r0: Math.max(1, Math.min(rows - 1 - hl.ch, Math.floor(hl.v * rows))),
      cw: hl.cw, ch: hl.ch,
    }));
    const euler = new THREE.Euler(-Math.PI / 2 + 0.09, 0, p.rz);
    const geo = buildTarpGeometry(p.w, p.h, {
      seed: p.seed, step: tarpStep, cuts: p.cuts, notches: p.notches, holes, droop: p.droop,
      folds: 4 + (pi % 3), sag: 0.1 + (pi % 3) * 0.02,
    });
    const mesh = ctx.mesh(geo, tarpMats[pi], p.x, p.y, p.z, { parent: g, cast: true, rot: [euler.x, euler.y, euler.z] });
    mesh.name = `Canopy tarp ${pi + 1}`;
    // Tie-down cords through brass eyelets along the south hem, knotted on
    // the eave rail so the tarps read as lashed cloth rather than a roof slab.
    const pos = geo.attributes.position;
    const sNotches = p.notches.filter((n) => n.edge === 's');
    const anchors = [];
    for (const u of [0.14, 0.5, 0.86]) {
      let c = Math.max(1, Math.min(cols - 1, Math.round(u * cols)));
      for (let k = 0; k < 6 && sNotches.some((n) => Math.abs(c / cols - n.at) < n.half * 1.15); k += 1) {
        c = Math.max(1, Math.min(cols - 1, c + 2));
      }
      if (!anchors.includes(c)) anchors.push(c);
    }
    for (const c of anchors) {
      const local = new THREE.Vector3(pos.getX(c), pos.getY(c), pos.getZ(c)).applyEuler(euler).add(new THREE.Vector3(p.x, p.y, p.z));
      ctx.torus(0.06, 0.02, m.brass, local.x, local.y, local.z + 0.012, { parent: g, rot: [euler.x, 0, p.rz], seg: 10, cast: false });
      ctx.tube([
        [local.x, local.y - 0.02, local.z + 0.01],
        [local.x + 0.025, (local.y + EAVE_Y) / 2 - 0.01, (local.z + EAVE_Z) / 2 + 0.035],
        [local.x, EAVE_Y + 0.03, EAVE_Z + 0.02],
      ], 0.02, m.clothCream, { parent: g, segments: 8, radial: 5, cast: false });
      ctx.sphere(0.045, m.clothCream, local.x, EAVE_Y + 0.035, EAVE_Z + 0.02, { parent: g, seg: 7, cast: false });
    }
  });
  // ── Torn hand-sewn cloth banners tied along the eave rail ──
  // Each banner is a small 3-row mesh: its top hem rides over the rail, the
  // body folds down the front face and the lower hem is hand-cut ragged, with
  // notches only in the bottom row so each panel reads as a cloth rectangle
  // rather than a row of spikes. Colours alternate coral, blue and cream;
  // a couple of gaps show where the cloth has torn clean away.
  const coralTex = makeBannerClothTexture('#c9614f', '#e8856a', 'rgba(96,28,22,0.55)');
  const blueTex = makeBannerClothTexture('#3f6492', '#6d97c4', 'rgba(16,34,62,0.55)');
  const creamTex = makeBannerClothTexture('#e3cfa6', '#f4e6c8', 'rgba(120,86,48,0.45)');
  const clothMats = [
    new THREE.MeshStandardMaterial({ name: 'Canopy coral banner', color: coralTex ? 0xffffff : 0xc9614f, map: coralTex ?? null, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x2b0c08, emissiveIntensity: 0.22 }),
    new THREE.MeshStandardMaterial({ name: 'Canopy blue banner', color: blueTex ? 0xffffff : 0x3f6492, map: blueTex ?? null, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x0a1626, emissiveIntensity: 0.24 }),
    new THREE.MeshStandardMaterial({ name: 'Canopy cream banner', color: creamTex ? 0xffffff : 0xe3cfa6, map: creamTex ?? null, roughness: 0.92, side: THREE.DoubleSide, emissive: 0x2a2010, emissiveIntensity: 0.16 }),
  ];
  const bannerRuns = [
    [-16.6, -14.1, 0.72, 0], [-13.95, -11.3, 0.58, 1],
    [-10.4, -8.3, 0.8, 2], [-8.15, -5.6, 0.64, 0],
    [-4.6, -2.5, 0.74, 1], [-2.35, 0.45, 0.6, 2],
    [1.7, 4.15, 0.78, 0], [4.3, 6.85, 0.54, 1], [7.0, 8.95, 0.7, 1],
    [9.4, 11.65, 0.76, 0], [11.8, 13.95, 0.62, 2],
  ];
  bannerRuns.forEach(([x0, x1, drop, mi], bi) => {
    const span = x1 - x0;
    const cols = Math.max(4, Math.round(span / 0.3));
    const folds = [];
    for (let c = 0; c <= cols; c += 1) {
      const u = c / cols;
      folds.push(Math.sin(u * span * 2.7 + bi * 1.9) * 0.05);
    }
    const pos = [], uv = [], idx = [];
    for (let c = 0; c <= cols; c += 1) {
      const u = c / cols;
      const x = x0 + span * u;
      const edgeFray = (c === 0 || c === cols) ? 0.04 : 0;
      const notch = (c > 0 && c < cols && c % 2 === 1) ? 0.1 + ((c * 5 + bi * 3) % 4) * 0.03 : 0;
      const ragged = drop * (0.9 + 0.1 * Math.sin(u * 9.5 + bi * 1.3)) - edgeFray;
      pos.push(x, EAVE_Y + 0.075, EAVE_Z - 0.08);                              // top hem on the rail's crown
      uv.push(u, 1);
      pos.push(x, EAVE_Y - 0.085, EAVE_Z + 0.085 + folds[c] * 0.4);            // folded over the front face
      uv.push(u, 0.9);
      pos.push(x, EAVE_Y - 0.085 - ragged + notch, EAVE_Z + 0.1 + folds[c] * 1.6); // ragged lower hem
      uv.push(u, 0);
    }
    for (let c = 0; c < cols; c += 1) {
      const a = c * 3, b = a + 3;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
      idx.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    ctx.mesh(geo, clothMats[mi % 3], 0, 0, 0, { parent: g, cast: false });
    // Rope ties looping over the eave rail at both ends and the middle.
    for (const tx of [x0 + 0.1, (x0 + x1) / 2, x1 - 0.1]) {
      ctx.torus(0.105, 0.022, m.clothCream, tx, EAVE_Y, EAVE_Z, { parent: g, rot: [0, Math.PI / 2, 0], seg: 10, cast: false });
    }
  });
  // ── Bunting: sagging cords strung between neighbouring pillar capitals,
  //    hung with small triangular coral, blue and cream pennants that sway
  //    just above head height along the front of the canopy ──
  const pennantMats = [clothMats[0], clothMats[1], clothMats[2]];
  for (let pi = 0; pi < 3; pi += 1) {
    const [ax, ay, az] = pillarTops[pi];
    const [bx, by, bz] = pillarTops[pi + 1];
    const sx = ax, sz = az + 0.26, ex = bx, ez = bz + 0.26;
    const cord = [];
    for (let i = 0; i <= 12; i += 1) {
      const u = i / 12;
      const sag = Math.sin(u * Math.PI) * (0.55 + pi * 0.06);
      cord.push([sx + (ex - sx) * u, ay + 0.02 + (by - ay) * u - sag, sz + (ez - sz) * u]);
    }
    ctx.tube(cord, 0.028, m.clothCream, { parent: g, segments: 24, radial: 5, cast: false });
    for (const [kx, ky, kz] of [cord[0], cord[12]]) {
      ctx.torus(0.11, 0.03, m.clothCream, kx, ky - 0.02, kz, { parent: g, rot: [0, 0, 0], seg: 10, cast: false });
    }
    const n = 9;
    for (let i = 1; i < n; i += 1) {
      const f = (i / n) * 12;
      const i0 = Math.floor(f), i1 = Math.min(12, i0 + 1), t = f - i0;
      const p0 = cord[i0], p1 = cord[i1];
      const px = p0[0] + (p1[0] - p0[0]) * t, py = p0[1] + (p1[1] - p0[1]) * t, pz = p0[2] + (p1[2] - p0[2]) * t;
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      const dl = Math.hypot(dx, dy, dz) || 1;
      const hw = 0.17, drop = 0.34 + ((i + pi) % 3) * 0.04;
      const nx = dx / dl, ny = dy / dl, nz = dz / dl;
      const tri = new Float32Array([
        px - nx * hw, py - ny * hw, pz - nz * hw,
        px + nx * hw, py + ny * hw, pz + nz * hw,
        px + Math.sin(i * 1.9 + pi) * 0.06, py - drop, pz + 0.07,
      ]);
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(tri, 3));
      pg.computeVertexNormals();
      ctx.mesh(pg, pennantMats[(i + pi) % 3], 0, 0, 0, { parent: g, cast: false, noBlocker: true });
    }
  }
  // Stitched glass panels in the east bay.
  for (let i = 0; i < 4; i++) {
    const x = 8.7 + i * 1.45;
    const glass = ctx.plane(1.22, 3.1, ctx.materials.glass, x, 4.65, 0.1, { parent: g, cast: false, rot: [-0.22, 0, -0.03] });
    ctx.tube([[x - 0.65, 3.05, 0.2], [x - 0.2, 5.45, 0.55], [x + 0.64, 6.15, 0.3]], 0.055, ctx.materials.brass, { parent: g, segments: 10, radial: 5 });
  }
  // Hanging lanterns with actual pools of warm light near the kettle and greenhouse.
  for (const [x, z, color] of [[-12.4, 4.5, 0xffc66e], [-4.2, 4.8, 0xffc66e], [8.4, 6.0, 0xffd182], [15.0, 3.2, 0xffbf6d]]) {
    // Each lantern hangs from a slender brass arc-lamp: a post planted on the
    // deck curves over the lane and ends in a hook and chain above the lamp,
    // so nothing hangs in mid-air on its own.
    const bx = x + 0.62, bz = z + 0.18;
    // Thin poles get an explicit 0.22 m circle obstacle instead of the padded
    // auto-collider, so the lane between the bench and this post stays open.
    // The canopy group sits 0.46 m above the deck, so the shaft runs from the
    // deck top (local 0.10) up to the brass arc at local 5.26, with its foot
    // planted in a brass shoe instead of floating above the paving.
    ctx.cyl(0.045, 0.075, 5.16, ctx.materials.iron, bx, 2.68, bz, { parent: g, seg: 7, noBlocker: true });
    ctx.cyl(0.16, 0.22, 0.16, ctx.materials.brass, bx, 0.18, bz, { parent: g, seg: 9, noBlocker: true });
    addPostRust(ctx, g, bx, bz, 0.1, Math.abs(Math.round((x + z) * 10)) % 7);
    ctx.tube([[bx, 5.24, bz], [bx - 0.1, 5.82, bz - 0.04], [x + 0.22, 5.95, z], [x, 5.86, z]], 0.038, ctx.materials.brass, { parent: g, segments: 14, radial: 6 });
    ctx.sphere(0.06, ctx.materials.brass, x, 5.84, z, { parent: g, seg: 7 });
    ctx.cyl(0.018, 0.018, 0.5, ctx.materials.brass, x, 5.6, z, { parent: g, seg: 5 });
    ctx.lamp(x, 4.75, z, {
      parent: g, style: 'hanging', color, light: Math.abs(x) < 13, intensity: 1.25, distance: 7.5, seed: x,
    });
  }
  return g;
}


// ─────────────────────────────────────────────────────────────────────────────
// Station charm kit: tiled platform floor + little hand-built extras
// (wisteria arbors, hanging basket chair, bell kiosk, fairy lights, moss
// cushions with mushrooms, lavender clumps). All procedural, no assets.
// ─────────────────────────────────────────────────────────────────────────────
function roundRectPath(g, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  if (typeof g.roundRect === 'function') g.roundRect(x, y, w, h, rr);
  else g.rect(x, y, w, h);
}

function makeStationTileTexture() {
  if (typeof document === 'undefined') return null;
  try {
    const W = 2048, H = 328;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    if (!g) return null;
    const rand = mulberry32(4242);
    const px = W / 42.8;                       // canvas pixels per world metre
    const topBand = Math.round(0.16 * px) + 3; // slim cream edge by the tracks
    const botBand = Math.round(0.42 * px);     // patterned border on the near side
    // Cream grout base with fine speckle.
    g.fillStyle = '#e3d1ae';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1600; i += 1) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,246,224,0.4)' : 'rgba(150,118,92,0.2)';
      g.fillRect(rand() * W, rand() * H, 1 + rand() * 2, 1 + rand() * 2);
    }
    // Terracotta tiles: 7 hand-laid rows. Joint lines wander a little, every
    // column has its own width, and each tile has its own tone, sheen, wear,
    // chips and sometimes a crack — an old platform, not a printed grid.
    const innerTop = topBand;
    const innerH = H - topBand - botBand;
    const rows = 7;
    const vpitch = innerH / rows;
    const joint = 0.085 * px;
    const rowEdge = (r, x) => innerTop + r * vpitch + Math.sin(x * 0.011 + r * 1.7) * 3.0 + Math.sin(x * 0.031 + r * 0.6) * 1.5;
    const colEdges = [0];
    { let x = 0; let guard = 0; while (x < W && guard++ < 80) { x += 0.86 * px * (0.78 + rand() * 0.46); colEdges.push(Math.min(W + 30, x)); } }
    for (let r = 0; r < rows; r += 1) {
      for (let ci = 0; ci < colEdges.length - 1; ci += 1) {
        const x0 = colEdges[ci], x1 = colEdges[ci + 1];
        if (x0 >= W) break;
        const mid = (x0 + x1) / 2;
        // Every joint is its own width: some tiles sit tight, some have
        // drifted apart and lost a wedge of grout along the edge.
        const yTop = rowEdge(r, mid) + joint * (0.30 + rand() * 0.62);
        const yBot = rowEdge(r + 1, mid) - joint * (0.30 + rand() * 0.62);
        const xl = x0 + joint * (0.26 + rand() * 0.72), xr = x1 - joint * (0.26 + rand() * 0.72);
        const tw = Math.min(xr, W) - xl, th = yBot - yTop;
        if (tw < 6 || th < 6) continue;
        const roll = rand();
        let hue = 11 + rand() * 11, sat = 40 + rand() * 20, lit = 42 + rand() * 16;
        if (roll < 0.10) { hue = 27 + rand() * 10; sat = 34 + rand() * 14; lit = 49 + rand() * 10; }       // ochre replacement tile
        else if (roll < 0.20) { hue = 3 + rand() * 6; sat = 40 + rand() * 12; lit = 36 + rand() * 9; }      // old rose tile
        else if (roll < 0.36) { lit -= 6 + rand() * 9; sat += 4; }                                          // damp, darker tile
        else if (roll < 0.44) { sat -= 11 + rand() * 6; lit += 8 + rand() * 7; }                           // sun-bleached tile
        else if (roll < 0.50) { hue = 16 + rand() * 8; sat -= 8; lit -= 3; }                                // grey, worn tile
        g.save();
        g.translate(mid, (yTop + yBot) / 2);
        g.rotate((rand() - 0.5) * 0.05);
        g.translate(-mid, -(yTop + yBot) / 2);
        // A sliver of missing grout where a corner has broken clean off.
        if (rand() < 0.16) {
          const gc = Math.floor(rand() * 4);
          const gx = gc % 2 ? xr : xl, gy = gc < 2 ? yTop : yBot;
          g.fillStyle = 'rgba(206,186,150,0.9)';
          g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + (gc % 2 ? -1 : 1) * (6 + rand() * 9), gy); g.lineTo(gx + (gc % 2 ? -1 : 1) * (5 + rand() * 7), gy + (gc < 2 ? 1 : -1) * (4 + rand() * 6)); g.closePath(); g.fill();
        }
        g.fillStyle = `hsl(${hue.toFixed(1)} ${sat.toFixed(1)}% ${lit.toFixed(1)}%)`;
        roundRectPath(g, xl, yTop, tw, th, 5 + rand() * 3);
        g.fill();
        const sh = g.createLinearGradient(xl, yTop, xl + tw, yTop + th);
        sh.addColorStop(0, 'rgba(255,232,204,0.16)');
        sh.addColorStop(0.55, 'rgba(255,232,204,0)');
        sh.addColorStop(1, 'rgba(60,24,20,0.16)');
        g.fillStyle = sh; g.fill();
        g.lineWidth = 1.6;
        g.strokeStyle = 'rgba(255,226,196,0.3)';
        g.beginPath(); g.moveTo(xl + 5, yTop + 1.2); g.lineTo(xl + tw - 5, yTop + 1.2); g.stroke();
        g.strokeStyle = 'rgba(84,40,34,0.26)';
        g.beginPath(); g.moveTo(xl + 5, yTop + th - 1.2); g.lineTo(xl + tw - 5, yTop + th - 1.2); g.stroke();
        for (let k = 0; k < 6; k += 1) {
          g.fillStyle = rand() > 0.5 ? 'rgba(255,226,194,0.12)' : 'rgba(92,42,36,0.13)';
          g.beginPath();
          g.arc(xl + 4 + rand() * (tw - 8), yTop + 4 + rand() * (th - 8), 0.8 + rand() * 1.8, 0, TAU);
          g.fill();
        }
        if (rand() < 0.35) {
          const wx = xl + tw * (0.25 + rand() * 0.5), wy = yTop + th * (0.25 + rand() * 0.5);
          const wr = (0.12 + rand() * 0.18) * Math.min(tw, th);
          const wg = g.createRadialGradient(wx, wy, 1, wx, wy, wr);
          wg.addColorStop(0, 'rgba(244,214,180,0.24)'); wg.addColorStop(1, 'rgba(244,214,180,0)');
          g.fillStyle = wg; g.beginPath(); g.arc(wx, wy, wr, 0, TAU); g.fill();
        }
        if (rand() < 0.42) {
          const corner = Math.floor(rand() * 4);
          const cx2 = corner % 2 ? xl + tw : xl, cy2 = corner < 2 ? yTop : yTop + th;
          g.fillStyle = rand() < 0.5 ? 'rgba(222,204,172,0.85)' : 'rgba(196,176,142,0.8)';
          g.beginPath();
          g.moveTo(cx2, cy2);
          g.lineTo(cx2 + (corner % 2 ? -1 : 1) * (5 + rand() * 9), cy2);
          g.lineTo(cx2 + (corner % 2 ? -1 : 1) * (3 + rand() * 5), cy2 + (corner < 2 ? 1 : -1) * (5 + rand() * 8));
          g.lineTo(cx2, cy2 + (corner < 2 ? 1 : -1) * (4 + rand() * 6));
          g.closePath(); g.fill();
          if (rand() < 0.35) {
            const c2 = (corner + 1 + Math.floor(rand() * 3)) % 4;
            const dx2 = c2 % 2 ? xl + tw : xl, dy2 = c2 < 2 ? yTop : yTop + th;
            g.beginPath(); g.moveTo(dx2, dy2); g.lineTo(dx2 + (c2 % 2 ? -1 : 1) * (4 + rand() * 5), dy2); g.lineTo(dx2, dy2 + (c2 < 2 ? 1 : -1) * (3 + rand() * 4)); g.closePath(); g.fill();
          }
        }
        if (rand() < 0.22) {
          // A hairline crack wandering corner to corner, sometimes forking.
          g.strokeStyle = 'rgba(70,32,28,0.5)'; g.lineWidth = 1 + rand() * 0.6;
          let px0 = xl + rand() * tw, py0 = yTop;
          const forkAt = 2 + Math.floor(rand() * 2);
          g.beginPath(); g.moveTo(px0, py0);
          for (let sIdx = 1; sIdx <= 4; sIdx += 1) {
            const nx = px0 + (rand() - 0.5) * tw * 0.34;
            py0 = yTop + (th * sIdx) / 4; px0 = nx; g.lineTo(px0, py0);
            if (sIdx === forkAt && rand() < 0.6) { g.lineTo(px0 + (rand() - 0.5) * tw * 0.4, py0 + th * 0.16); g.moveTo(px0, py0); }
          }
          g.stroke();
        }
        // A patch of dirt or moss settled against one edge.
        if (rand() < 0.14) {
          const alongTop = rand() < 0.5;
          g.fillStyle = rand() < 0.5 ? 'rgba(88,116,70,0.42)' : 'rgba(58,44,38,0.34)';
          const mxp = xl + tw * (0.15 + rand() * 0.7), myp = alongTop ? yTop + 2 : yBot - 2;
          g.beginPath(); g.ellipse(mxp, myp, 6 + rand() * 12, 2 + rand() * 3, 0, 0, TAU); g.fill();
        }
        g.restore();
      }
    }
    // Soft damp stains and rain-darkened patches that ignore the tile seams.
    for (let i = 0; i < 26; i += 1) {
      const sx = rand() * W, sy = innerTop + rand() * innerH, sr = 26 + rand() * 70;
      const sg = g.createRadialGradient(sx, sy, 2, sx, sy, sr);
      const damp = rand() < 0.6;
      sg.addColorStop(0, damp ? 'rgba(46,34,36,0.26)' : 'rgba(232,206,168,0.16)');
      sg.addColorStop(1, 'rgba(46,34,36,0)');
      g.fillStyle = sg;
      g.beginPath(); g.ellipse(sx, sy, sr, sr * (0.35 + rand() * 0.3), rand() * 0.6, 0, TAU); g.fill();
    }
    // Missing tiles and broken half-tiles: gaps where the old mortar shows
    // through, with rubble, a little puddle or a weed inside.
    for (const [mx, mrow, frac] of [[0.24, 2, 1], [0.48, 5, 1], [0.71, 1, 0.55], [0.87, 4, 1], [0.08, 6, 1], [0.60, 3, 1], [0.35, 0, 0.5], [0.93, 2, 0.5], [0.55, 6, 1], [0.16, 4, 0.5]]) {
      const cx = mx * W + (rand() - 0.5) * 46;
      const r0 = rowEdge(mrow, cx) + joint * 0.4, r1 = rowEdge(mrow + 1, cx) - joint * 0.4;
      const cw = 0.86 * px * 0.94 * frac;
      g.fillStyle = '#c3ac84';
      roundRectPath(g, cx - cw / 2, r0, cw, r1 - r0, 5 + rand() * 4); g.fill();
      g.fillStyle = 'rgba(70,48,36,0.42)';
      g.beginPath(); g.ellipse(cx + (rand() - 0.5) * cw * 0.3, (r0 + r1) / 2, cw * 0.34, (r1 - r0) * 0.3, 0, 0, TAU); g.fill();
      if (rand() < 0.5) {
        // shallow puddle and a chip of broken tile inside
        g.fillStyle = 'rgba(150,196,206,0.42)';
        g.beginPath(); g.ellipse(cx + cw * 0.12, (r0 + r1) / 2 + 4, cw * 0.26, (r1 - r0) * 0.16, 0.2, 0, TAU); g.fill();
        g.fillStyle = 'rgba(206,124,90,0.9)';
        g.beginPath(); g.moveTo(cx - cw * 0.34, r0 + 8); g.lineTo(cx - cw * 0.14, r0 + 5); g.lineTo(cx - cw * 0.22, r0 + 20); g.closePath(); g.fill();
      }
      g.fillStyle = 'rgba(92,128,72,0.8)';
      for (let k = 0; k < 5; k += 1) { g.beginPath(); g.ellipse(cx - cw * 0.25 + rand() * cw * 0.5, (r0 + r1) / 2 - 5 + rand() * 10, 3 + rand() * 3.4, 1.6 + rand() * 1.6, rand() * 3, 0, TAU); g.fill(); }
    }
    // Moss creeping along the grout lines, thicker toward the damp edges.
    for (let r = 0; r <= rows; r += 1) {
      for (let x = rand() * 20; x < W; x += 10 + rand() * 34) {
        if (rand() < 0.42) continue;
        const gy = rowEdge(r, x) + (rand() - 0.5) * 3;
        const gn = 2 + Math.floor(rand() * 4);
        for (let k = 0; k < gn; k += 1) {
          g.fillStyle = rand() < 0.5 ? 'rgba(96,128,74,0.55)' : 'rgba(132,150,86,0.5)';
          g.beginPath(); g.ellipse(x + (rand() - 0.5) * 16, gy + (rand() - 0.5) * 4, 1.6 + rand() * 3.4, 1 + rand() * 1.8, rand() * 3, 0, TAU); g.fill();
        }
      }
    }
    for (let ci = 1; ci < colEdges.length - 1; ci += 1) {
      if (rand() < 0.45) continue;
      const gx0 = colEdges[ci];
      const y0 = innerTop + rand() * innerH * 0.8;
      for (let k = 0; k < 5; k += 1) {
        g.fillStyle = rand() < 0.5 ? 'rgba(88,120,70,0.5)' : 'rgba(124,142,82,0.46)';
        g.beginPath(); g.ellipse(gx0 + (rand() - 0.5) * 5, y0 + k * (5 + rand() * 7), 1.6 + rand() * 2.2, 2.4 + rand() * 3.2, 0.3, 0, TAU); g.fill();
      }
    }
    // Speckled moss spores in the joints and across worn patches.
    for (let i = 0; i < 420; i += 1) {
      const gx = rand() * W, gy = innerTop + rand() * innerH;
      g.fillStyle = rand() < 0.5 ? 'rgba(96,128,74,0.5)' : 'rgba(132,150,86,0.45)';
      g.beginPath(); g.ellipse(gx, gy, 1.2 + rand() * 2.6, 0.8 + rand() * 1.4, rand() * 3, 0, TAU); g.fill();
    }
    // Fallen leaves, petals and a few twigs on the paving.
    for (let i = 0; i < 104; i += 1) {
      const lx = rand() * W, ly = innerTop + rand() * (innerH - 30);
      g.save(); g.translate(lx, ly); g.rotate(rand() * TAU);
      g.fillStyle = ['rgba(214,120,84,0.58)', 'rgba(240,190,120,0.52)', 'rgba(150,160,80,0.52)', 'rgba(236,160,150,0.52)', 'rgba(120,86,60,0.5)'][Math.floor(rand() * 5)];
      g.beginPath(); g.ellipse(0, 0, 4 + rand() * 4.5, 1.8 + rand() * 1.8, 0, 0, TAU); g.fill();
      g.restore();
    }
    for (let i = 0; i < 18; i += 1) {
      const tx = rand() * W, ty = innerTop + 10 + rand() * (innerH - 30), ta = rand() * TAU, tl = 8 + rand() * 14;
      g.strokeStyle = 'rgba(82,52,36,0.55)'; g.lineWidth = 1.3 + rand() * 0.8; g.lineCap = 'round';
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + Math.cos(ta) * tl, ty + Math.sin(ta) * tl * 0.6); g.stroke();
    }
    // Shallow rain puddles catching the cool sky (irregular, not ellipses).
    for (const [cx, cy, rx, ry] of [[0.14, 0.56, 0.05, 0.2], [0.37, 0.34, 0.032, 0.16], [0.61, 0.62, 0.055, 0.2], [0.82, 0.4, 0.038, 0.15], [0.29, 0.72, 0.042, 0.15], [0.92, 0.66, 0.036, 0.16], [0.50, 0.86, 0.03, 0.11], [0.05, 0.3, 0.028, 0.14]]) {
      g.save();
      g.beginPath();
      g.ellipse(cx * W, cy * H, rx * W, ry * H, -0.16, 0, TAU);
      const grad = g.createRadialGradient(cx * W, cy * H, 2, cx * W, cy * H, rx * W);
      grad.addColorStop(0, 'rgba(158,212,220,0.42)');
      grad.addColorStop(0.72, 'rgba(122,180,192,0.3)');
      grad.addColorStop(1, 'rgba(196,230,232,0)');
      g.fillStyle = grad;
      g.fill();
      g.restore();
    }
    // Slim cream edge along the track side (top of the canvas).
    g.fillStyle = '#f0e4c8';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0);
    for (let x = W; x >= 0; x -= 16) g.lineTo(x, topBand - 2 + Math.sin(x * 0.02) * 2.4 + Math.sin(x * 0.053 + 1.1) * 1.4);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(122,94,76,0.32)'; g.lineWidth = 2;
    g.beginPath(); for (let x = 0; x <= W; x += 16) { const y = topBand - 1 + Math.sin(x * 0.02) * 2.4 + Math.sin(x * 0.053 + 1.1) * 1.4; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
    // Patterned border on the near (south) side: a cream band with little
    // twin-lobed sprout prints, teal dots and fine rules.
    const by = H - botBand;
    const bandWave = (x) => by + Math.sin(x * 0.017 + 0.6) * 2.6 + Math.sin(x * 0.047) * 1.5;
    g.fillStyle = '#f1e5c9';
    g.beginPath(); g.moveTo(0, H); g.lineTo(W, H);
    for (let x = W; x >= 0; x -= 16) g.lineTo(x, bandWave(x));
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,252,240,0.9)'; g.lineWidth = 2.4;
    g.beginPath(); for (let x = 0; x <= W; x += 16) { const y = bandWave(x) + 1.2; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
    g.strokeStyle = 'rgba(122,94,76,0.36)'; g.lineWidth = 1.4;
    g.beginPath(); for (let x = 0; x <= W; x += 16) { const y = bandWave(x) + 6; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
    g.fillStyle = 'rgba(122,94,76,0.36)';
    g.fillRect(0, H - 2.4, W, 2.4);
    const step = 0.74 * px;
    for (let x = 0; x < W; x += step) {
      const jit = (rand() - 0.5) * 3.2;
      const cx = x + step / 2 + jit;
      const cy = bandWave(cx) + 6 + (botBand - 8) * 0.5 + (rand() - 0.5) * 3;
      const k = 0.82 + rand() * 0.36, tilt = (rand() - 0.5) * 0.24;
      g.save(); g.translate(cx, cy); g.rotate(tilt);
      g.fillStyle = rand() < 0.12 ? '#b84a36' : '#cd5a40';
      g.beginPath(); g.ellipse(-5 * k, 0, 4.8 * k, 5.8 * k, -0.5, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(5 * k, 0, 4.8 * k, 5.8 * k, 0.5, 0, TAU); g.fill();
      g.fillStyle = '#f6e2bf';
      g.beginPath(); g.arc(0, 0.5, 1.9 * k, 0, TAU); g.fill();
      g.restore();
      if (rand() < 0.85) {
        g.fillStyle = rand() < 0.2 ? '#2f7a78' : '#3f8f8c';
        g.beginPath(); g.arc(cx + step / 2 + (rand() - 0.5) * 4, cy + (rand() - 0.5) * 4, 1.5 + rand() * 1.1, 0, TAU); g.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  } catch {
    return null;
  }
}

// Little hand-built extras along the track edge of the platform: two wisteria
// arbors with fairy lights, a hanging wicker basket chair, a bell kiosk,
// moss cushions with mushrooms and lavender clumps. They sit outside the main
// walking lane and are low enough (moss/flowers) or narrow enough that the
// platform stays easy to stroll.
// The station route board: a painted little "Valley Line" map on parchment,
// the same hand-drawn language as the travel atlas in the journal (soft land
// washes, hill line, sea band, bowed rails with sleepers, node emblems, a
// compass rose and a ribbon cartouche). 768×448 matches the board face.
// Painted 1-4 tile for the starter-bed corner stakes: a warm cream square
// with a hand-inked oxide border and one big brushy numeral, readable at the
// play camera's distance. Returns null without a DOM (node probes/tests).
function makeNumberTileTexture(digit) {
  if (typeof document === 'undefined') return null;
  try {
    const S = 160;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    if (!g) return null;
    const rand = mulberry32(7300 + digit * 31);
    // Warm sun-bleached plaque that reads at a glance across the terrace.
    const bg = g.createRadialGradient(S / 2, S * 0.46, 8, S / 2, S / 2, S * 0.72);
    bg.addColorStop(0, '#fff3cf'); bg.addColorStop(0.7, '#f4dfae'); bg.addColorStop(1, '#e4c68c');
    g.fillStyle = bg;
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 80; i += 1) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,250,236,0.5)' : 'rgba(110,74,48,0.13)';
      g.fillRect(rand() * S, rand() * S, 1 + rand() * 2.2, 1 + rand() * 2.2);
    }
    // Wobbly hand-inked borders (brush-drawn squares, never a ruler line).
    const wobblyFrame = (inset, line, col) => {
      g.strokeStyle = col; g.lineWidth = line; g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath();
      const n = 9, lo = inset, hi = S - inset;
      for (let i = 0; i <= n; i += 1) { const p = lo + (hi - lo) * (i / n); if (i === 0) g.moveTo(p + (rand() - 0.5) * 3, lo + (rand() - 0.5) * 3); else g.lineTo(p, lo + (rand() - 0.5) * 5); }
      for (let i = 1; i <= n; i += 1) { const p = lo + (hi - lo) * (i / n); g.lineTo(hi + (rand() - 0.5) * 5, p); }
      for (let i = 1; i <= n; i += 1) { const p = hi - (hi - lo) * (i / n); g.lineTo(p, hi + (rand() - 0.5) * 5); }
      for (let i = 1; i <= n; i += 1) { const p = hi - (hi - lo) * (i / n); g.lineTo(lo + (rand() - 0.5) * 5, p); }
      g.closePath(); g.stroke();
    };
    wobblyFrame(11, 11, '#8e4028');
    wobblyFrame(23, 3.4, '#d8a445');
    // One big brushy numeral, tilted like it was painted in a hurry.
    g.save();
    g.translate(S / 2, S / 2 - 2);
    g.rotate(-0.055 + (digit % 2 ? 0.03 : -0.02));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '600 118px "Kalam", cursive';
    g.fillStyle = 'rgba(255,248,228,0.9)';
    g.fillText(String(digit), 4, 8);
    g.fillStyle = '#243456';
    g.fillText(String(digit), 0, 2);
    g.restore();
    // Two tiny corner sprout dots tie the stakes to the garden.
    g.fillStyle = '#c4503a';
    for (const [dx, dy] of [[32, 32], [S - 32, S - 32]]) {
      g.beginPath(); g.ellipse(dx - 4, dy, 5.5, 4, -0.5, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(dx + 4, dy, 5.5, 4, 0.5, 0, TAU); g.fill();
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  } catch {
    return null;
  }
}

// Traces a lumpy hand-drawn disc so the painted route board carries no
// compass-perfect circle or oval (the stop discs, pin and compass rose).
function lumpyDisc(g, x, y, rx, ry, seed = 1) {
  const pts = [];
  for (let i = 0; i < 7; i += 1) {
    const a = (i * Math.PI * 2) / 7 + 0.35 * seed;
    const k = 1 + Math.sin(i * 2.3 + seed * 1.9) * 0.07;
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < 7; i += 1) {
    const p0 = pts[(i + 6) % 7];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % 7];
    const p3 = pts[(i + 2) % 7];
    g.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1],
    );
  }
  g.closePath();
}

function makeRouteBoardTexture() {
  if (typeof document === 'undefined') return null;
  try {
    const W = 768, H = 448;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    if (!g) return null;
    const rand = mulberry32(7719);
    const display = '"Kalam", cursive';
    const hand = '"Kalam", system-ui, sans-serif';

    // Warm parchment, paper grain and a soft edge vignette.
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f8eed7'); bg.addColorStop(0.6, '#f1e2c2'); bg.addColorStop(1, '#ead7b2');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i += 1) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,250,236,0.35)' : 'rgba(140,104,64,0.10)';
      g.fillRect(rand() * W, rand() * H, 1 + rand() * 2, 1 + rand() * 2);
    }
    const vg = g.createRadialGradient(W * 0.5, H * 0.46, H * 0.34, W * 0.5, H * 0.5, W * 0.62);
    vg.addColorStop(0, 'rgba(120,84,44,0)'); vg.addColorStop(1, 'rgba(120,84,44,0.2)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    // Soft land washes in the atlas palette.
    const wash = (cx, cy, rx, ry, col) => {
      g.save(); g.translate(cx, cy); g.scale(1, ry / rx);
      const rg = g.createRadialGradient(0, 0, 2, 0, 0, rx);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore();
    };
    wash(170, 150, 150, 92, 'rgba(170,148,210,0.46)');
    wash(110, 250, 110, 86, 'rgba(132,178,156,0.42)');
    wash(520, 140, 140, 78, 'rgba(222,170,78,0.46)');
    wash(650, 210, 100, 86, 'rgba(224,160,134,0.42)');
    wash(500, 310, 130, 80, 'rgba(160,128,206,0.42)');
    wash(650, 350, 120, 72, 'rgba(116,176,190,0.46)');
    wash(150, 320, 110, 84, 'rgba(116,160,196,0.42)');

    // A low hill line along the north edge and a band of sea along the south.
    g.fillStyle = 'rgba(141,138,104,0.30)';
    g.beginPath(); g.moveTo(0, 104);
    for (let x = 0; x <= W; x += 16) g.lineTo(x, 96 - Math.sin(x * 0.021 + 0.4) * 7 - Math.sin(x * 0.055) * 3.2);
    g.lineTo(W, 84); g.lineTo(0, 84); g.closePath(); g.fill();
    const sea = g.createLinearGradient(0, H - 66, 0, H - 10);
    sea.addColorStop(0, 'rgba(143,195,201,0)'); sea.addColorStop(0.25, 'rgba(143,195,201,0.42)'); sea.addColorStop(1, 'rgba(143,195,201,0.5)');
    g.fillStyle = sea; g.fillRect(0, H - 66, W, 56);
    g.strokeStyle = 'rgba(95,147,155,0.55)'; g.lineWidth = 2.6; g.lineCap = 'round';
    for (const [y0, x0, n] of [[H - 44, 40, 7], [H - 30, 200, 8], [H - 40, 470, 7], [H - 24, 90, 5]]) {
      g.beginPath();
      for (let i = 0; i < n; i += 1) { const x = x0 + i * 24; g.moveTo(x, y0); g.quadraticCurveTo(x + 6, y0 - 5, x + 12, y0); g.quadraticCurveTo(x + 18, y0 + 5, x + 24, y0); }
      g.stroke();
    }

    // Double ink frame with corner dots.
    g.strokeStyle = 'rgba(142,92,58,0.85)'; g.lineWidth = 5;
    roundRectPath(g, 9, 9, W - 18, H - 18, 10); g.stroke();
    g.strokeStyle = 'rgba(142,92,58,0.55)'; g.lineWidth = 2.2; g.setLineDash([3, 8]);
    roundRectPath(g, 17, 17, W - 34, H - 34, 7); g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(154,106,74,0.7)';
    for (const [dx, dy] of [[27, 27], [W - 27, 27], [27, H - 27], [W - 27, H - 27]]) { g.beginPath(); g.arc(dx, dy, 4.2, 0, TAU); g.fill(); }

    // Stops for the painted board: each disc carries a small name label right
    // underneath, so these sit a little differently from the atlas panel's
    // wider paper slips to keep every name clear of its neighbours' discs,
    // the "you are here" tag and the torn border.
    const NODE_POS = { station: [48, 55], ward: [22, 68], canopy: [29, 26], lungworks: [58, 21], salt: [82, 48], orchard: [88, 14], engine: [72, 75], sound: [14, 40], northIce: [15, 8], southCoast: [88, 88] };
    const NODE_LABEL = { station: 'Last Platform', ward: 'Drowned Ward', canopy: 'Saffron Canopy', lungworks: 'Lungworks', salt: 'Salt Cathedral', orchard: 'Red Orchard', engine: 'Weather Engine', sound: 'Outer Sound', northIce: 'Lantern Pack', southCoast: 'Ember Coast' };
    const OPEN_NODES = new Set(['station', 'ward', 'canopy', 'lungworks']);
    const AX0 = 46, AX1 = W - 46, AY0 = 110, AY1 = H - 70;
    const P = (id) => [AX0 + (NODE_POS[id][0] / 100) * (AX1 - AX0), AY0 + (NODE_POS[id][1] / 100) * (AY1 - AY0)];
    const LINKS = [
      ['station', 'ward'], ['station', 'canopy'], ['station', 'lungworks'],
      ['ward', 'canopy'], ['ward', 'lungworks'], ['ward', 'salt'],
      ['canopy', 'lungworks'], ['canopy', 'orchard'], ['lungworks', 'salt'],
      ['salt', 'orchard'], ['salt', 'engine'], ['orchard', 'engine'],
      ['ward', 'sound'], ['ward', 'northIce'], ['ward', 'southCoast'],
    ];
    const OPEN_LINKS = new Set(['station-ward', 'station-canopy', 'station-lungworks']);
    g.lineCap = 'round';
    LINKS.forEach(([a, b], i) => {
      const [x1, y1] = P(a), [x2, y2] = P(b);
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const bow = (i % 2 ? 1 : -1) * (14 + (i % 3) * 6);
      const mx = (x1 + x2) / 2 - (dy / len) * bow, my = (y1 + y2) / 2 + (dx / len) * bow;
      g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(mx, my, x2, y2);
      if (!OPEN_LINKS.has(`${a}-${b}`)) {
        g.strokeStyle = 'rgba(108,98,82,0.68)'; g.lineWidth = 4.6; g.setLineDash([0.5, 14]); g.stroke(); g.setLineDash([]);
        return;
      }
      g.strokeStyle = 'rgba(255,247,228,0.9)'; g.lineWidth = 17; g.setLineDash([]); g.stroke();   // casing
      g.strokeStyle = 'rgba(150,96,60,0.9)'; g.lineWidth = 10.5; g.setLineDash([2.6, 12]); g.stroke();  // sleepers
      g.strokeStyle = '#54271a'; g.lineWidth = 5; g.setLineDash([]); g.stroke();              // rail
    });

    // One small emblem per district, drawn with primitives.
    const emblem = (id, x, y, tint) => {
      g.save(); g.translate(x, y); g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
      if (id === 'station') {
        g.strokeStyle = '#6b3f2b'; g.beginPath(); g.moveTo(-6, 12); g.lineTo(-6, -12); g.stroke();
        g.fillStyle = '#e64632'; g.beginPath(); g.moveTo(-6, -12); g.lineTo(10, -6.5); g.lineTo(-6, 0.5); g.closePath(); g.fill();
        g.strokeStyle = '#8f3a24'; g.lineWidth = 1.6; g.stroke();
      } else if (id === 'ward') {
        g.strokeStyle = tint ? '#8fa3b5' : '#3f7fb0';
        for (const oy of [-5, 4]) { g.beginPath(); g.moveTo(-11, oy); g.quadraticCurveTo(-5.5, oy - 6, 0, oy); g.quadraticCurveTo(5.5, oy + 6, 11, oy); g.stroke(); }
      } else if (id === 'canopy') {
        g.save(); g.rotate(-0.7); g.fillStyle = tint ? '#a9b79a' : '#6aa84f'; g.beginPath(); g.ellipse(0, 0, 6.5, 11, 0, 0, TAU); g.fill();
        g.strokeStyle = '#3f6a2e'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, -10); g.lineTo(0, 11); g.stroke(); g.restore();
      } else if (id === 'lungworks') {
        g.strokeStyle = tint ? '#9a94ab' : '#6a58a0'; g.beginPath(); g.arc(0, 0, 8.5, 0, TAU); g.stroke();
        g.fillStyle = tint ? '#b5b0c4' : '#6a58a0'; g.beginPath(); g.arc(0, 0, 3, 0, TAU); g.fill();
      } else if (id === 'salt') {
        g.fillStyle = tint ? '#e8ddd0' : '#f3e2d2'; g.strokeStyle = '#b98a5a'; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(0, -12); g.lineTo(9.5, 0); g.lineTo(0, 12); g.lineTo(-9.5, 0); g.closePath(); g.fill(); g.stroke();
      } else if (id === 'orchard') {
        g.fillStyle = tint ? '#c2a9a2' : '#d9483a'; g.beginPath(); g.arc(0, 2.5, 9, 0, TAU); g.fill();
        g.strokeStyle = '#5d7a3c'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, -5); g.lineTo(2.5, -12); g.stroke();
        g.fillStyle = '#5d7a3c'; g.beginPath(); g.ellipse(6.5, -10, 4.5, 2.2, -0.5, 0, TAU); g.fill();
      } else if (id === 'engine') {
        g.strokeStyle = tint ? '#a59c8c' : '#8a6a2c'; g.beginPath(); g.arc(0, 0, 6.5, 0, TAU); g.stroke();
        g.lineWidth = 3.2; for (let k = 0; k < 8; k += 1) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * 7.5, Math.sin(a) * 7.5); g.lineTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5); g.stroke(); }
      } else if (id === 'sound') {
        g.strokeStyle = tint ? '#9fb0b8' : '#3d7a8a';
        g.beginPath(); g.moveTo(0, -11); g.lineTo(0, 9); g.stroke();
        g.beginPath(); g.moveTo(-7, -5); g.lineTo(7, -5); g.stroke();
        g.beginPath(); g.arc(0, 3, 7.5, 0.15, Math.PI - 0.15); g.stroke();
      } else if (id === 'northIce') {
        g.strokeStyle = tint ? '#a7b0c4' : '#5f86c0'; g.lineWidth = 3.2;
        for (let k = 0; k < 3; k += 1) { const a = k * Math.PI / 3; g.beginPath(); g.moveTo(-Math.cos(a) * 10, -Math.sin(a) * 10); g.lineTo(Math.cos(a) * 10, Math.sin(a) * 10); g.stroke(); }
        g.lineWidth = 2.4; for (let k = 0; k < 6; k += 1) { const a = k * Math.PI / 3 + Math.PI / 6; g.beginPath(); g.moveTo(Math.cos(a) * 6, Math.sin(a) * 6); g.lineTo(Math.cos(a) * 10, Math.sin(a) * 10); g.stroke(); }
      } else if (id === 'southCoast') {
        g.fillStyle = tint ? '#d9c2a8' : '#e89a3c'; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill();
        g.strokeStyle = tint ? '#c9b49a' : '#e89a3c'; g.lineWidth = 3;
        for (let k = 0; k < 8; k += 1) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * 8.5, Math.sin(a) * 8.5); g.lineTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5); g.stroke(); }
      }
      g.restore();
    };

    // Node discs, emblems (or a padlock when the route is still closed) and names.
    for (const id of Object.keys(NODE_POS)) {
      const [x, y] = P(id);
      const open = OPEN_NODES.has(id);
      const here = id === 'station';
      g.save();
      g.fillStyle = 'rgba(110,62,36,0.24)';
      lumpyDisc(g, x + 4, y + 5, 29, 23, 2); g.fill();
      g.fillStyle = open ? '#fffaf0' : '#e9dcc2';
      g.strokeStyle = here ? '#9c3f2a' : open ? '#a8792c' : 'rgba(108,92,74,0.75)';
      g.lineWidth = here ? 5 : 3.6;
      if (!open) g.setLineDash([6, 5]);
      lumpyDisc(g, x, y, 27, 21.5, 1); g.fill(); g.stroke();
      g.restore();
      if (open) emblem(id, x, y, false);
      else {
        g.save(); g.strokeStyle = '#8d8474'; g.fillStyle = '#a59c8c'; g.lineWidth = 3.2; g.lineCap = 'round';
        g.beginPath(); g.arc(x, y - 3, 6, Math.PI, 0); g.stroke();
        roundRectPath(g, x - 9, y - 3, 18, 13, 3); g.fill();
        g.restore();
      }
      g.font = `700 16px ${hand}`; g.textAlign = 'center'; g.textBaseline = 'top';
      // A palm of parchment behind the letters keeps each name legible where
      // a rail line or a neighbour's disc passes close by.
      g.lineJoin = 'round'; g.strokeStyle = 'rgba(248,238,215,0.92)'; g.lineWidth = 5;
      g.strokeText(NODE_LABEL[id], x, y + 24);
      g.fillStyle = open ? '#2c2016' : '#75695a';
      g.fillText(NODE_LABEL[id], x, y + 24);
    }

    // "You are here" pin and tag on the station node.
    {
      const [x, y] = P('station');
      g.save();
      g.fillStyle = '#ad563e'; g.strokeStyle = '#fff3d9'; g.lineWidth = 2.6;
      lumpyDisc(g, x + 38, y - 32, 12, 11, 3); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x + 31, y - 22); g.lineTo(x + 38, y - 9); g.lineTo(x + 45, y - 22); g.closePath(); g.fill();
      g.fillStyle = '#fff3d9'; lumpyDisc(g, x + 38, y - 32, 4.6, 4.4, 4); g.fill();
      g.fillStyle = '#fbf0d8'; g.strokeStyle = '#ad563e'; g.lineWidth = 2.6;
      roundRectPath(g, x + 53, y - 44, 136, 26, 8); g.fill(); g.stroke();
      g.fillStyle = '#7f321e'; g.font = `700 16px ${hand}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('YOU ARE HERE', x + 121, y - 30.5);
      g.restore();
    }

    // Compass rose in the south-west corner.
    {
      const cx = 76, cy = H - 84;
      g.save();
      g.fillStyle = 'rgba(251,241,218,0.8)'; g.strokeStyle = '#9a6a4a'; g.lineWidth = 3;
      lumpyDisc(g, cx, cy, 27, 26, 5); g.fill(); g.stroke();
      g.strokeStyle = '#c09056'; g.lineWidth = 1.6; g.setLineDash([3, 4]);
      lumpyDisc(g, cx, cy, 21, 20.5, 6); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#b5654a'; g.strokeStyle = '#7f4a33'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(cx, cy - 26); g.lineTo(cx + 6, cy); g.lineTo(cx, cy + 26); g.lineTo(cx - 6, cy); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#e9c987'; g.beginPath(); g.moveTo(cx - 24, cy); g.lineTo(cx, cy - 6); g.lineTo(cx + 24, cy); g.lineTo(cx, cy + 6); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#7f4a33'; g.beginPath(); g.moveTo(cx, cy - 26); g.lineTo(cx + 3.2, cy - 2); g.lineTo(cx - 3.2, cy - 2); g.closePath(); g.fill();
      g.fillStyle = '#6b3f2b'; g.font = `700 15px ${hand}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.fillText('N', cx, cy - 30);
      g.restore();
    }

    // Ribbon cartouche with the map's name.
    {
      const cx = W / 2;
      g.save();
      g.lineJoin = 'round';
      g.fillStyle = '#e6b565'; g.strokeStyle = '#8f5a3a'; g.lineWidth = 4;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + s * 250, 26); g.lineTo(cx + s * 300, 12); g.lineTo(cx + s * 300, 84); g.lineTo(cx + s * 250, 70); g.closePath(); g.fill(); g.stroke();
      }
      g.fillStyle = '#fbf0d8'; g.strokeStyle = '#8f5a3a'; g.lineWidth = 5;
      roundRectPath(g, cx - 256, 20, 512, 58, 6); g.fill(); g.stroke();
      g.strokeStyle = '#c09056'; g.lineWidth = 2; g.setLineDash([8, 6]);
      roundRectPath(g, cx - 244, 28, 488, 42, 4); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#6b3f2a'; g.textAlign = 'center'; g.textBaseline = 'middle';
      try { g.letterSpacing = '3px'; } catch { /* older canvas */ }
      g.font = `700 40px ${display}`;
      g.fillText('THE VALLEY LINE', cx, 50);
      try { g.letterSpacing = '0px'; } catch { /* older canvas */ }
      g.restore();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  } catch {
    return null;
  }
}

// A leaning, broken, overgrown post-and-rail fence along the terrace's south
// edge (just outside the walk rect, on the lower ground at y -0.05). Posts
// are crooked and uneven, some snapped short, rails missing or dropped, one
// fallen in the grass, with gaps where the cemetery path slips through.
// Everything is marked noBlocker so out-of-bounds scenery never becomes a
// corridor collider.
function addBrokenFence(ctx, x0, x1, z, o = {}) {
  const m = ctx.materials;
  const g = ctx.group('Broken terrace fence', 0, 0, 0);
  g.userData.noBlocker = true;
  const base = o.y ?? -0.05;
  const gaps = o.gaps ?? [];
  const inGap = (x) => gaps.some(([a, b]) => x >= a && x <= b);
  const posts = [];
  let x = x0;
  let i = 0;
  while (x <= x1) {
    const px = x + (ctx.rand() - 0.5) * 0.16;
    const pz = z + (ctx.rand() - 0.5) * 0.14;
    if (inGap(px)) {
      // A knocked-over post lying in the gap.
      if (i % 2 === 0) {
        ctx.cyl(0.06, 0.075, 1.0 + ctx.rand() * 0.22, i % 4 ? m.woodDark : m.wood, px + 0.1, base + 0.09, pz + 0.18, { parent: g, seg: 6, rot: [Math.PI / 2 - 0.08, ctx.rand() * 0.5, 0.06] });
      }
    } else {
      const broken = ctx.rand() < 0.22;
      const h = broken ? 0.42 + ctx.rand() * 0.22 : 1.05 + ctx.rand() * 0.3;
      const leanX = (ctx.rand() - 0.5) * 0.26;
      const leanZ = (ctx.rand() - 0.5) * 0.22;
      const mat = i % 3 === 0 ? m.wood : m.woodDark;
      ctx.cyl(0.065, 0.085, h, mat, px, base + h / 2, pz, { parent: g, seg: 6, rot: [leanX, ctx.rand() * 0.6, leanZ] });
      if (broken) {
        ctx.cone(0.065, 0.14, mat, px + leanZ * -h * 0.5, base + h + 0.04, pz + leanX * h * 0.5, { parent: g, seg: 5, rot: [Math.PI + leanX, 0, leanZ], cast: false });
      } else {
        ctx.cone(0.072, 0.15, mat, px + leanZ * -h * 0.5, base + h + 0.07, pz + leanX * h * 0.5, { parent: g, seg: 5, rot: [leanX, 0.3, leanZ] });
      }
      // Moss cuff at the foot of most posts.
      if (ctx.rand() < 0.7) ctx.sphere(0.17 + ctx.rand() * 0.08, m.moss, px + (ctx.rand() - 0.5) * 0.14, base + 0.07, pz + 0.06, { parent: g, scale: [1.25, 0.42, 1.0], seg: 8, cast: false });
      posts.push({ x: px, z: pz, top: base + h, broken });
    }
    x += 1.85 + ctx.rand() * 0.55;
    i += 1;
  }
  // Rails between neighbouring standing posts: two levels, many missing or
  // hanging by one end, one lying in the grass.
  const crossesGap = (xa, xb) => gaps.some(([ga, gb]) => xb > ga - 0.2 && xa < gb + 0.2);
  for (let k = 0; k < posts.length - 1; k += 1) {
    const a = posts[k], b = posts[k + 1];
    if (b.x - a.x > 2.75) continue;                       // a gap in the line
    // Never draw a rail, splinter or fallen stub across a gate gap: the two
    // standing posts flanking the opening are close enough that the distance
    // test alone would bridge it at torso height.
    if (crossesGap(a.x, b.x)) continue;
    if (a.broken && b.broken) continue;
    for (const [level, prob] of [[0.42, 0.78], [0.82, 0.58]]) {
      if (ctx.rand() > prob) continue;
      const ya = a.top - 0.06 - (level > 0.6 ? 0.0 : 0.12);
      const yb = b.top - 0.06 - (level > 0.6 ? 0.0 : 0.12);
      if (ya < base + 0.2 || yb < base + 0.2) continue;
      const drop = ctx.rand();
      const xa = a.x + 0.08, xb = b.x - 0.08;
      const za = a.z + (ctx.rand() - 0.5) * 0.05, zb = b.z + (ctx.rand() - 0.5) * 0.05;
      if (drop < 0.16) {
        // One end has fallen: a short broken rail angled into the grass.
        const xe = xa + (xb - xa) * (0.42 + ctx.rand() * 0.2);
        ctx.tube([[xa, ya, za], [(xa + xe) / 2, (ya + base + 0.24) / 2 - 0.04, (za + b.z) / 2], [xe, base + 0.22, b.z + 0.06]], 0.045, m.woodDark, { parent: g, segments: 8, radial: 5 });
      } else if (drop < 0.26) {
        // Missing: leave only the splintered stub at one post.
        ctx.box(0.3 + ctx.rand() * 0.2, 0.07, 0.06, m.woodDark, xa + 0.14, ya, za, { parent: g, rot: [0, (ctx.rand() - 0.5) * 0.2, (ctx.rand() - 0.5) * 0.2] });
      } else {
        // A sagging, slightly crooked rail.
        const sag = 0.04 + ctx.rand() * 0.07;
        ctx.tube([[xa, ya, za], [(xa + xb) / 2, (ya + yb) / 2 - sag, (za + zb) / 2 + (ctx.rand() - 0.5) * 0.06], [xb, yb, zb]], 0.048, k % 4 === 0 ? m.wood : m.woodDark, { parent: g, segments: 10, radial: 5 });
      }
    }
  }
  // One rail fallen flat in the grass at a gap, plus a few tall grass fans.
  for (const [gx, gz] of gaps) {
    const fx = (gx + gz) / 2;
    ctx.tube([[fx - 0.55, base + 0.07, z + 0.42], [fx, base + 0.11, z + 0.55], [fx + 0.6, base + 0.05, z + 0.38]], 0.05, m.woodDark, { parent: g, segments: 8, radial: 5 });
    ctx.sphere(0.2, m.moss, fx + 0.3, base + 0.08, z + 0.5, { parent: g, scale: [1.5, 0.4, 1.0], seg: 8, cast: false });
  }
  for (let n = 0; n < 14; n += 1) {
    const gx = x0 + ctx.rand() * (x1 - x0);
    if (inGap(gx)) continue;
    ctx.sphere(0.14 + ctx.rand() * 0.12, n % 3 ? m.moss : m.leaf, gx, base + 0.06, z + (ctx.rand() - 0.5) * 0.38, { parent: g, scale: [1.3 + ctx.rand() * 0.5, 0.38, 0.9 + ctx.rand() * 0.4], seg: 7, cast: false });
  }
  return g;
}

// A small, half-hidden keeper's cemetery beyond the broken fence: six
// leaning headstones with rounded or pointed tops, two tilting crosses, a
// little cairn, flat stepping stones leading in from the gap, moss cushions
// and a fallen lantern. Muted grey stone, all outside the walk rects.
function addKeeperCemetery(ctx, cx, cz) {
  const m = ctx.materials;
  const g = ctx.group('Keeper cemetery', 0, 0, 0);
  g.userData.noBlocker = true;
  const ground = -0.05;
  // Painted stone maps on the headstones (tinted cool grey) so the film close-ups of the
  // cemetery show mottled stone instead of flat pale slabs.
  const grey = new THREE.MeshStandardMaterial({ color: 0xd2cfdc, map: m.stonePale?.map ?? null, roughness: 0.9 });
  const greyDark = new THREE.MeshStandardMaterial({ color: 0xa3a1b4, map: m.stoneDark?.map ?? null, roughness: 0.93 });
  // Flat stepping stones: from the fence gap (≈ -11.72, 12.0) curving in.
  // Spaced so each stone clears the next one and the front row of headstones,
  // with a 6 mm rise on alternate stones so no two tops ever share a plane.
  // The old radii (0.4-0.6 m on centres 0.42-0.53 m apart) overlapped by up to
  // 0.75 m and shared one top plane, so the overlaps z-fought into hatched
  // stripes that shimmered frame to frame in the film, and the last stones
  // ran into the headstone bases.
  const path = [[-11.72, 12.0], [-12.04, 12.4], [-12.5, 12.62], [-12.97, 12.76], [-13.45, 12.82], [-13.93, 12.84]];
  path.forEach(([px, pz], i) => {
    ctx.cyl(0.22, 0.24, 0.09, i % 2 ? m.stoneDark : grey, px, ground + 0.03 + (i % 2) * 0.006, pz, { parent: g, seg: 9, scale: [0.92, 1, 0.72], rot: [0, i * 0.7, 0], cast: false });
  });
  // Headstones: [dx, dz, w, h, rounded, tiltZ, tiltX, material].
  const stones = [
    [-2.6, 0.6, 0.5, 0.86, true, 0.12, -0.06, grey],
    [-1.95, 1.15, 0.46, 0.74, false, -0.16, 0.05, greyDark],
    [-1.2, 0.5, 0.56, 1.0, true, 0.07, 0.08, grey],
    [-0.45, 1.05, 0.44, 0.7, false, -0.2, -0.04, greyDark],
    [0.3, 0.55, 0.52, 0.9, true, 0.1, 0.03, grey],
    [1.0, 1.1, 0.44, 0.74, false, -0.09, -0.07, greyDark],
    [1.7, 0.66, 0.5, 0.82, true, 0.14, 0.06, grey],
  ];
  // One clean stone: slab, cap and carved strip share a single frame. The old
  // build stacked a tilted box, a separate cylinder cap and a carved strip
  // that each carried their own yaw, so the cap and the strip cut through the
  // slab faces in jagged seams that shimmered as the camera moved around the
  // yard. Rounded stones are now one extruded slab (straight sides and the
  // semicircular head in a single geometry), pointed stones keep a box body
  // with the pyramid cap squared to it, and the carved strip stands 1.15 cm
  // proud of the face instead of lying flush on it.
  const addHeadstone = (x, y, z, w, h, rounded, tiltX, tiltZ, yaw, mat) => {
    const stone = ctx.group('Headstone', x, y, z, g);
    stone.rotation.set(tiltX, yaw, tiltZ);
    if (rounded) {
      const rad = w / 2;
      const shape = new THREE.Shape();
      shape.moveTo(-rad, -h / 2);
      shape.lineTo(rad, -h / 2);
      shape.lineTo(rad, h / 2);
      shape.absarc(0, h / 2, rad, 0, Math.PI, false);
      shape.lineTo(-rad, -h / 2);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false, curveSegments: 10 });
      geo.translate(0, 0, -0.07);
      ctx.mesh(geo, mat, 0, 0, 0, { parent: stone });
    } else {
      ctx.box(w, h, 0.14, mat, 0, 0, 0, { parent: stone });
      ctx.cone(w * 0.34, 0.26, mat, 0, h / 2 + 0.1, 0, { parent: stone, seg: 4, rot: [0, Math.PI / 4, 0] });
    }
    // The carved strip rides in the stone's own frame, just in front of the face.
    ctx.box(w * 0.5, 0.035, 0.02, greyDark, 0, -h / 2 + h * 0.62, 0.0815, { parent: stone, cast: false });
    return stone;
  };
  for (const [dx, dz, w, h, rounded, tz, tx, mat] of stones) {
    const sx = cx + dx, sz = cz + dz;
    const yaw = (ctx.rand() - 0.5) * 0.5;
    ctx.rand(); // keeps the stream position of the old carved strip's own yaw
    addHeadstone(sx, ground + h / 2, sz, w, h, rounded, tx, tz, yaw, mat);
    ctx.sphere(0.16, m.moss, sx + (ctx.rand() - 0.5) * 0.2, ground + 0.05, sz + 0.12, { parent: g, scale: [1.3, 0.4, 0.85], seg: 7, cast: false });
  }
  // Two leaning wooden crosses between the stones.
  for (const [dx, dz, h, tilt, mat] of [[-1.72, 0.42, 0.98, 0.22, m.woodDark], [0.68, 0.82, 0.9, -0.3, greyDark]]) {
    const sx = cx + dx, sz = cz + dz;
    ctx.box(0.11, h, 0.09, mat, sx, ground + h / 2, sz, { parent: g, rot: [0.05, 0.2, tilt] });
    ctx.box(0.5, 0.11, 0.09, mat, sx + Math.sin(tilt) * 0.18, ground + h * 0.72, sz, { parent: g, rot: [0.05, 0.2, tilt] });
  }
  // A little cairn by the path's end.
  for (let i = 0; i < 4; i += 1) {
    const r = 0.25 - i * 0.045;
    ctx.ico(r, i % 2 ? m.stoneDark : grey, cx - 0.2 + (ctx.rand() - 0.5) * 0.08, ground + 0.12 + i * 0.17, cz + 1.42, { parent: g, scale: [1.2, 0.62, 1.0], rot: [0, i * 0.9, 0], detail: 0 });
  }
  // A fallen lantern in the grass near the first headstone.
  const lantern = ctx.group('Fallen lantern', cx - 2.9, ground + 0.12, cz + 0.95);
  lantern.userData.noBlocker = true;
  lantern.rotation.set(0.12, 0.7, Math.PI / 2 - 0.2);
  ctx.cyl(0.1, 0.12, 0.07, m.iron, 0, 0.3, 0, { parent: lantern, seg: 8 });
  ctx.cyl(0.085, 0.1, 0.2, m.glassWarm, 0, 0.47, 0, { parent: lantern, seg: 8, cast: false });
  ctx.cone(0.13, 0.14, m.iron, 0, 0.64, 0, { parent: lantern, seg: 8 });
  ctx.torus(0.07, 0.016, m.brass, 0, 0.76, 0, { parent: lantern, arc: Math.PI });
  ctx.sphere(0.2, m.moss, cx - 2.86, ground + 0.06, cz + 1.0, { parent: g, scale: [1.4, 0.45, 1.0], seg: 8, cast: false });
  // Low moss cushions, tufts and a couple of pale wildflowers along the stones.
  for (let i = 0; i < 10; i += 1) {
    const px = cx - 3.0 + ctx.rand() * 5.2, pz = cz + 0.3 + ctx.rand() * 1.5;
    ctx.sphere(0.13 + ctx.rand() * 0.1, i % 3 ? m.moss : m.leaf, px, ground + 0.05, pz, { parent: g, scale: [1.4, 0.4, 0.95], seg: 7, cast: false });
  }
  for (const [px, pz, kind] of [[-2.3, 1.15, 'fern'], [-0.9, 0.42, 'bell'], [0.4, 1.3, 'reed'], [1.9, 1.1, 'fern']]) {
    ctx.plant(cx + px, ground, cz + pz, kind, { parent: g, growth: 0.8, scale: 0.85 });
  }
  // ── Overgrown extension of the plot: a second, older row of stones that
  // has slumped further, toppled slabs half sunk in the grass, ivy creeping
  // over the headstones and a crooked low iron fence behind them all. ──
  const oldStones = [
    [-2.95, 1.48, 0.44, 0.62, true, 0.34, 0.1, greyDark],
    [0.12, 1.74, 0.42, 0.6, true, 0.2, 0.08, grey],
    [1.42, 1.66, 0.48, 0.72, true, -0.38, -0.08, grey],
  ];
  for (const [dx, dz, w, h, rounded, tz, tx, mat] of oldStones) {
    const sx = cx + dx, sz = cz + dz;
    addHeadstone(sx, ground + h * 0.44, sz, w, h, rounded, tx, tz, (ctx.rand() - 0.5) * 0.7, mat);
    ctx.sphere(0.17, m.moss, sx + 0.2, ground + 0.06, sz + 0.14, { parent: g, scale: [1.4, 0.42, 0.95], seg: 7, cast: false });
    ctx.sphere(0.13, m.moss, sx - 0.12, ground + h * 0.28, sz + 0.1, { parent: g, scale: [1.0, 0.9, 0.42], seg: 7, cast: false });
  }
  // Two toppled slabs lying flat in the grass, edges sunk and mossed over.
  // Kept short enough to stop in front of the back fence line (z = cz + 2.3):
  // their far ends used to cross the fence so the posts rose through the slabs.
  for (const [dx, dz, w, h, yaw, mat] of [[-2.35, 1.84, 0.5, 0.68, 0.5, greyDark], [0.72, 1.9, 0.46, 0.62, -0.4, grey], [2.35, 1.32, 0.4, 0.6, 0.9, greyDark]]) {
    ctx.box(w, h, 0.13, mat, cx + dx, ground + 0.07, cz + dz, { parent: g, rot: [Math.PI / 2 - 0.08, yaw, 0.05] });
    ctx.sphere(0.2, m.moss, cx + dx + 0.18, ground + 0.11, cz + dz - 0.1, { parent: g, scale: [1.4, 0.34, 1.0], seg: 7, cast: false });
    // The carved strip floats 1.2 cm above the slab's top face so the two
    // never share a plane and fight in the depth buffer.
    ctx.box(w * 0.46, 0.03, 0.02, greyDark, cx + dx, ground + 0.157, cz + dz, { parent: g, rot: [Math.PI / 2 - 0.08, yaw, 0.05], cast: false });
  }
  // Ivy and pale flowers on the standing stones.
  for (const [dx, dz, hgt] of [[-2.6, 0.6, 0.86], [-0.45, 1.05, 0.7], [1.0, 1.1, 0.74], [1.42, 1.66, 0.72]]) {
    const sx = cx + dx, sz = cz + dz;
    ctx.tube([[sx - 0.16, ground + 0.04, sz + 0.09], [sx - 0.05, ground + hgt * 0.45, sz + 0.1], [sx + 0.1, ground + hgt * 0.82, sz + 0.09]], 0.02, m.moss, { parent: g, segments: 8, radial: 5, cast: false });
    for (let k = 0; k < 4; k += 1) {
      ctx.leaf(sx - 0.14 + k * 0.08, ground + 0.14 + k * hgt * 0.2, sz + 0.12, k % 2 ? m.leaf : m.leafViolet, 0.3, [0.1, k * 1.4, k % 2 ? 0.8 : -0.8], g);
    }
  }
  // Crooked low iron fence closing the back of the plot, posts leaning and
  // rails half fallen, with moss cuffs and a fern or two growing through it.
  {
    const fz = cz + 2.3;
    const posts = [];
    for (let i = 0; i < 8; i += 1) {
      const px = cx - 3.3 + i * 0.9 + (ctx.rand() - 0.5) * 0.14;
      const lean = (ctx.rand() - 0.5) * 0.34;
      const h = i === 3 ? 0.42 + ctx.rand() * 0.12 : 0.72 + ctx.rand() * 0.16;
      ctx.cyl(0.035, 0.045, h, m.iron, px, ground + h / 2, fz + (ctx.rand() - 0.5) * 0.12, { parent: g, seg: 6, rot: [(ctx.rand() - 0.5) * 0.22, 0, lean] });
      ctx.cone(0.055, 0.12, i % 2 ? m.brass : m.iron, px, ground + h + 0.03, fz, { parent: g, seg: 5, cast: false });
      ctx.sphere(0.13, m.moss, px + 0.04, ground + 0.05, fz + 0.04, { parent: g, scale: [1.25, 0.4, 0.9], seg: 7, cast: false });
      posts.push({ x: px, top: ground + h - 0.08 });
    }
    for (let i = 0; i < posts.length - 1; i += 1) {
      const a = posts[i], b = posts[i + 1];
      if (i === 2) continue;                                     // a missing bay: rails gone
      if (ctx.rand() < 0.25) continue;
      ctx.tube([[a.x, a.top, fz], [(a.x + b.x) / 2, (a.top + b.top) / 2 - 0.04, fz + 0.03], [b.x, b.top, fz]], 0.026, m.iron, { parent: g, segments: 6, radial: 5, cast: false });
      if (ctx.rand() < 0.7) ctx.tube([[a.x, a.top - 0.28, fz], [(a.x + b.x) / 2, (a.top + b.top) / 2 - 0.34, fz + 0.03], [b.x, b.top - 0.28, fz]], 0.024, m.iron, { parent: g, segments: 6, radial: 5, cast: false });
    }
    for (const [ix, iz, kind] of [[-1.5, 2.0, 'fern'], [0.9, 2.14, 'reed']]) ctx.plant(cx + ix, ground, cz + iz, kind, { parent: g, growth: 0.7, scale: 0.72 });
  }
  return g;
}

function addStationCharm(ctx) {
  const m = ctx.materials;
  const S = 0.56;
  const lilac = new THREE.MeshStandardMaterial({ color: 0xa78ee2, roughness: 0.72, emissive: 0x3b2a66, emissiveIntensity: 0.34 });
  const lilacPale = new THREE.MeshStandardMaterial({ color: 0xdcc8f5, roughness: 0.7, emissive: 0x4c3c76, emissiveIntensity: 0.26 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffb04a, emissiveIntensity: 2.2, roughness: 0.3 });
  const mushroomCapRed = new THREE.MeshStandardMaterial({ color: 0xc9533c, roughness: 0.6, emissive: 0x4a1508, emissiveIntensity: 0.3 });
  const blossomTex = makeBlossomDappleTexture(4411);
  const charmCapTex = makeCapSpotTexture(4423);
  lilac.map = blossomTex; lilacPale.map = blossomTex; mushroomCapRed.map = charmCapTex;

  const wisteriaStrand = (parent, x, y, z, len, n) => {
    ctx.cyl(0.018, 0.026, len, m.moss, x, y - len / 2, z, { parent, seg: 5, cast: false });
    for (let i = 0; i < n; i += 1) {
      const t = (i + 0.55) / n;
      const r = 0.095 - t * 0.04;
      ctx.sphere(r, i % 2 ? lilac : lilacPale, x + (i % 2 ? 0.05 : -0.045), y - t * len, z + 0.02, { parent, seg: 8, cast: false });
    }
    for (let i = 0; i < 3; i += 1) {
      ctx.leaf(x + (i ? 0.13 : -0.11), y - 0.05 - i * 0.12, z + 0.02, m.leaf, 0.44, [0.25, i * 1.3, i % 2 ? 0.9 : -0.8], parent);
    }
  };
  const fairyString = (parent, a, b, sag, count) => {
    const pts = [];
    for (let i = 0; i <= 10; i += 1) {
      const t = i / 10;
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * sag, a[2] + (b[2] - a[2]) * t]);
    }
    ctx.tube(pts, 0.013, m.iron, { parent, segments: 22, radial: 5 });
    for (let i = 1; i < count; i += 1) {
      const t = i / count;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * sag;
      const z = a[2] + (b[2] - a[2]) * t;
      ctx.cyl(0.008, 0.008, 0.08, m.iron, x, y - 0.04, z, { parent, seg: 4, cast: false });
      ctx.sphere(0.048, bulbMat, x, y - 0.115, z, { parent, seg: 8, cast: false });
    }
  };

  // ── Wisteria arbor (west end, along the track edge) ──
  {
    const g = ctx.group('Wisteria arbor west', -14.2, S, -0.25);
    for (const x of [-1.15, 1.15]) {
      ctx.box(0.14, 2.45, 0.14, m.wood, x, 1.225, 0, { parent: g });
      ctx.box(0.22, 0.12, 0.22, m.brass, x, 2.49, 0, { parent: g });
      ctx.box(0.3, 0.12, 0.3, m.stoneDark, x, 0.06, 0, { parent: g });
    }
    ctx.box(2.86, 0.14, 0.18, m.wood, 0, 2.5, 0, { parent: g });
    ctx.box(2.6, 0.08, 0.08, m.woodDark, 0, 2.32, -0.02, { parent: g });
    ctx.tube([[-1.3, 2.34, 0.02], [-0.6, 2.62, 0.06], [0.2, 2.58, 0.0], [0.9, 2.68, 0.05], [1.3, 2.36, 0.02]], 0.035, m.moss, { parent: g, segments: 18 });
    for (let i = 0; i < 7; i += 1) {
      const lx = -1.05 + i * 0.35;
      ctx.leaf(lx, 2.5, 0.03, i % 3 ? m.leaf : m.leafViolet, 0.5, [0.2, i * 0.9, i % 2 ? 0.7 : -0.6], g);
    }
    for (const [x, len, n] of [[-0.85, 1.15, 5], [-0.3, 0.85, 4], [0.35, 1.3, 6], [0.95, 0.75, 3]]) wisteriaStrand(g, x, 2.45, 0.0, len, n);
    fairyString(g, [-1.05, 2.36, 0.12], [1.05, 2.36, 0.12], 0.28, 8);
    // Bloom pot on the east side of the arbor so it clears the canopy pillar
    // footing that stands just west of the west post.
    ctx.cyl(0.17, 0.125, 0.27, m.terracotta, 1.72, 0.135, 0.34, { parent: g, seg: 10 });
    for (let i = 0; i < 7; i += 1) {
      ctx.sphere(0.05, i % 2 ? lilac : lilacPale, 1.72 + (i - 3) * 0.04, 0.36 + (i % 3) * 0.055, 0.34 + (i % 2 ? 0.035 : -0.03), { parent: g, seg: 7, cast: false });
    }
  }

  // ── Hanging wicker basket chair ──
  {
    const g = ctx.group('Hanging basket chair', -11.25, S, 0.02);
    for (const x of [-0.8, 0.8]) {
      ctx.box(0.12, 2.6, 0.12, m.wood, x, 1.3, 0, { parent: g });
      ctx.box(0.1, 0.1, 0.72, m.wood, x, 0.05, 0, { parent: g });
      ctx.box(0.32, 0.1, 0.32, m.stoneDark, x, 0.05, 0, { parent: g });
    }
    ctx.box(2.02, 0.13, 0.14, m.wood, 0, 2.62, 0, { parent: g });
    ctx.box(1.72, 0.07, 0.07, m.woodDark, 0, 2.44, 0, { parent: g });
    ctx.cyl(0.02, 0.02, 0.92, m.brass, 0, 1.95, 0, { parent: g, seg: 5 });
    ctx.sphere(0.36, m.wood, 0, 1.3, 0, { parent: g, scale: [1.0, 0.52, 1.0], seg: 12 });
    ctx.torus(0.37, 0.055, m.brass, 0, 1.42, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
    ctx.sphere(0.26, m.clothCream, 0, 1.44, 0.03, { parent: g, scale: [1.0, 0.34, 1.0], seg: 12 });
    ctx.torus(0.2, 0.045, m.woodDark, 0, 1.58, -0.2, { parent: g, rot: [1.15, 0, 0] });
  }

  // ── Little bell kiosk ──
  {
    const g = ctx.group('Little bell kiosk', -1.7, S, -0.2);
    ctx.box(1.14, 1.16, 0.52, m.ceramic, 0, 0.66, 0, { parent: g });
    ctx.box(1.3, 0.14, 0.66, m.woodDark, 0, 0.07, 0, { parent: g });
    ctx.box(0.72, 0.58, 0.05, m.woodDark, 0, 0.86, 0.255, { parent: g });
    ctx.box(0.8, 0.06, 0.18, m.wood, 0, 0.55, 0.3, { parent: g });
    ctx.cyl(0.012, 0.012, 0.18, m.brass, 0, 1.07, 0.31, { parent: g, seg: 5 });
    ctx.cyl(0.05, 0.1, 0.15, m.brass, 0, 0.92, 0.31, { parent: g, seg: 10 });
    ctx.sphere(0.035, m.copper, 0, 0.83, 0.31, { parent: g, seg: 7 });
    ctx.sphere(0.055, bulbMat, 0, 1.19, 0.31, { parent: g, seg: 8, cast: false });
    addGableRoof(ctx, 0, 1.24, 0, 1.5, 0.94, 0.42, m.terracotta, { parent: g });
    // two little enamel jugs on the side shelf
    ctx.cyl(0.055, 0.07, 0.16, m.clothCream, -0.28, 0.66, 0.31, { parent: g, seg: 8 });
    ctx.cyl(0.05, 0.062, 0.14, m.copper, 0.26, 0.65, 0.31, { parent: g, seg: 8 });
  }

  // ── East wisteria arbor with fairy lights ──
  {
    const g = ctx.group('Wisteria arbor east', 11.5, S, -0.3);
    for (const x of [-1.0, 1.0]) {
      ctx.box(0.13, 2.3, 0.13, m.wood, x, 1.15, 0, { parent: g });
      ctx.box(0.2, 0.1, 0.2, m.brass, x, 2.33, 0, { parent: g });
      ctx.box(0.28, 0.11, 0.28, m.stoneDark, x, 0.055, 0, { parent: g });
    }
    ctx.box(2.5, 0.13, 0.17, m.wood, 0, 2.34, 0, { parent: g });
    ctx.tube([[-1.12, 2.2, 0.02], [-0.5, 2.46, 0.04], [0.3, 2.42, 0.0], [1.1, 2.2, 0.02]], 0.032, m.moss, { parent: g, segments: 16 });
    for (const [x, len, n] of [[-0.7, 0.95, 4], [-0.05, 1.2, 5], [0.62, 0.85, 4]]) wisteriaStrand(g, x, 2.3, 0.0, len, n);
    fairyString(g, [-0.9, 2.22, 0.1], [0.9, 2.22, 0.1], 0.24, 7);
    ctx.cyl(0.16, 0.115, 0.26, m.terracotta, 0.6, 0.13, 0.34, { parent: g, seg: 10 });
    for (let i = 0; i < 7; i += 1) {
      ctx.sphere(0.045, i % 2 ? lilac : lilacPale, 0.6 + (i - 3) * 0.038, 0.35 + (i % 3) * 0.05, 0.34 + (i % 2 ? 0.03 : -0.03), { parent: g, seg: 7, cast: false });
    }
  }

  // ── Moss cushions with tiny mushrooms (low: never block walking) ──
  const cushionSpots = [[-17.9, -0.55, 0.95], [-12.9, -0.62, 0.85], [-9.75, -0.5, 0.9], [-6.3, -0.55, 0.8], [-4.1, -0.55, 1.0], [2.9, -0.5, 0.9], [4.9, -0.55, 0.85], [9.25, -0.55, 0.95], [13.6, -0.55, 0.9], [16.9, -0.55, 0.85], [19.25, -0.5, 0.9], [21.3, -0.45, 0.8]];
  for (const [x, z, s] of cushionSpots) {
    ctx.sphere(0.22 * s, m.moss, x, S + 0.045, z, { scale: [1.35, 0.42, 1.0], seg: 10, cast: false });
    ctx.sphere(0.14 * s, m.moss, x + 0.16 * s, S + 0.035, z + 0.1 * s, { scale: [1.2, 0.4, 0.95], seg: 8, cast: false });
    const count = 2 + Math.floor(ctx.rand() * 2);
    for (let i = 0; i < count; i += 1) {
      const mx = x + (ctx.rand() - 0.5) * 0.3 * s;
      const mz = z + (ctx.rand() - 0.5) * 0.16 * s;
      const mh = 0.1 + ctx.rand() * 0.06;
      ctx.cyl(0.018, 0.026, mh, m.ceramic, mx, S + 0.05 + mh / 2, mz, { seg: 6, cast: false });
      ctx.sphere(0.05 + ctx.rand() * 0.018, i % 3 === 0 ? m.ceramic : mushroomCapRed, mx, S + 0.05 + mh + 0.015, mz, { scale: [1.15, 0.62, 1.15], seg: 8, cast: false });
    }
  }

  // ── Lavender clumps along the edges and around the arbors ──
  const clumpSpots = [[-18.3, -0.4, 6], [-16.6, -0.62, 5], [-12.2, 0.32, 5], [-10.2, 0.42, 4], [-8.1, -0.6, 5], [-3.4, -0.58, 6], [-0.2, -0.6, 5], [3.6, -0.56, 6], [5.6, -0.42, 4], [8.65, -0.58, 5], [10.1, -0.52, 6], [13.1, -0.56, 5], [15.9, -0.55, 4], [18.1, -0.5, 6], [20.4, -0.56, 5], [22.2, 1.5, 4], [-17.4, 4.2, 4]];
  for (const [x, z, n] of clumpSpots) {
    for (let i = 0; i < n; i += 1) {
      const fx = x + (i - (n - 1) / 2) * 0.075 + (ctx.rand() - 0.5) * 0.05;
      const fz = z + (ctx.rand() - 0.5) * 0.16;
      const fh = 0.16 + ctx.rand() * 0.07;
      ctx.cyl(0.011, 0.015, fh, m.moss, fx, S + fh / 2, fz, { seg: 5, cast: false });
      ctx.sphere(0.036 + ctx.rand() * 0.014, i % 3 === 1 ? lilacPale : lilac, fx, S + fh + 0.02, fz, { scale: [0.9, 1.35, 0.9], seg: 7, cast: false });
    }
    for (let i = 0; i < 2; i += 1) {
      ctx.leaf(x + (i ? 0.1 : -0.12), S + 0.02, z + 0.02, i ? m.leaf : m.leafViolet, 0.36, [0.3, i * 1.7, i ? 0.8 : -0.7]);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Station visual polish kit: procedural canvas textures and hand-built set
// dressing for the Last Platform (mottled terrace earth, wild garden beyond
// the fence, shingled kettle-house roof + open kitchen bay, organic railway,
// planted tree bases, weathered lamp posts). Deterministic, cheap (shared and
// instanced geometry where it repeats) and visual only.
// ─────────────────────────────────────────────────────────────────────────────
function stationCanvas(w, h, draw, o = {}) {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (!g) return null;
    draw(g, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    // 8x anisotropic filtering keeps tiled ground and gravel crisp at the
    // grazing angles of the high 3/4 play camera instead of shimmering as the
    // player walks (three.js clamps this to the GPU maximum).
    tex.anisotropy = o.anisotropy ?? 8;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if (o.repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(o.repeat[0], o.repeat[1]); }
    else tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  } catch {
    return null;
  }
}

// ---- painted surfaces for the last flat-colour props -----------------------
// Each map is kept close to white so the material's own colour still sets the
// hue; the canvas adds grain, folds, rust and spots instead of an opaque fill.
function makeClothGrainTexture(seed) {
  return stationCanvas(256, 256, (g, W, H) => {
    const rand = mulberry32(seed);
    g.fillStyle = '#f6f1ea'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 44; i += 1) {                 // hanging folds
      const x = rand() * W;
      g.strokeStyle = i % 2 ? 'rgba(255, 246, 230, 0.30)' : 'rgba(66, 20, 8, 0.20)';
      g.lineWidth = 3 + rand() * 10;
      g.beginPath();
      g.moveTo(x, -8);
      g.bezierCurveTo(x + (rand() - 0.5) * 34, H * 0.35, x + (rand() - 0.5) * 34, H * 0.7, x + (rand() - 0.5) * 18, H + 8);
      g.stroke();
    }
    for (let i = 0; i < 22; i += 1) {                 // sun-faded patches and old mends
      g.fillStyle = i % 3 ? 'rgba(255, 238, 214, 0.14)' : 'rgba(70, 22, 10, 0.16)';
      g.beginPath();
      g.ellipse(rand() * W, rand() * H, 9 + rand() * 26, 6 + rand() * 13, rand() * 3, 0, TAU);
      g.fill();
    }
  }, { repeat: [1, 1], anisotropy: 4 });
}

function makeRustedIronTexture(seed) {
  return stationCanvas(256, 128, (g, W, H) => {
    const rand = mulberry32(seed);
    g.fillStyle = '#f2ece2'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 58; i += 1) {                 // streaks along the iron
      const y = rand() * H;
      g.strokeStyle = rand() > 0.45 ? 'rgba(92, 44, 20, 0.34)' : 'rgba(255, 230, 196, 0.34)';
      g.lineWidth = 1 + rand() * 5;
      g.beginPath();
      g.moveTo(-10, y);
      g.bezierCurveTo(W * 0.3, y + (rand() - 0.5) * 22, W * 0.7, y + (rand() - 0.5) * 22, W + 10, y + (rand() - 0.5) * 12);
      g.stroke();
    }
    for (let i = 0; i < 46; i += 1) {                 // rust blooms
      g.fillStyle = 'rgba(116, 52, 20, 0.30)';
      g.beginPath();
      g.ellipse(rand() * W, rand() * H, 2 + rand() * 8, 1.5 + rand() * 4, rand() * 3, 0, TAU);
      g.fill();
    }
  }, { repeat: [3, 1], anisotropy: 4 });
}

function makeBlossomDappleTexture(seed) {
  return stationCanvas(128, 128, (g, W, H) => {
    const rand = mulberry32(seed);
    g.fillStyle = '#f8f4ff'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i += 1) {                 // petal dapples
      g.fillStyle = i % 2 ? 'rgba(126, 96, 190, 0.34)' : 'rgba(255, 250, 255, 0.5)';
      g.beginPath();
      g.ellipse(rand() * W, rand() * H, 4 + rand() * 9, 3 + rand() * 7, rand() * 3, 0, TAU);
      g.fill();
    }
  }, { repeat: [1, 1] });
}

function makeCapSpotTexture(seed) {
  return stationCanvas(128, 128, (g, W, H) => {
    const rand = mulberry32(seed);
    g.fillStyle = '#fbf5ea'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 30; i += 1) {                 // pale warts and dark freckles
      g.fillStyle = 'rgba(255, 248, 228, 0.75)';
      g.beginPath();
      g.ellipse(rand() * W, rand() * H, 3 + rand() * 6, 2.5 + rand() * 5, rand() * 3, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(80, 28, 14, 0.16)';
      g.beginPath();
      g.ellipse(rand() * W, rand() * H, 2 + rand() * 3, 1.5 + rand() * 2, rand() * 3, 0, TAU);
      g.fill();
    }
  }, { repeat: [1, 1] });
}

function makeShingleTexture() {
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(9121);
    g.fillStyle = '#42282a'; g.fillRect(0, 0, W, H);
    const courses = 8, cw = W / courses;
    for (let c = 0; c < courses; c += 1) {
      const x0 = c * cw;
      // Deep shadow under the overlapping course above.
      g.fillStyle = 'rgba(20,10,12,0.58)';
      g.fillRect(x0, 0, 7, H);
      let y = -rand() * 44;
      while (y < H) {
        const tw = 30 + rand() * 16;
        const roll = rand();
        let hue = 11 + rand() * 10, sat = 32 + rand() * 16, lit = 29 + rand() * 12;
        if (roll < 0.10) { hue = 26 + rand() * 9; sat = 28 + rand() * 12; lit = 37 + rand() * 9; }        // ochre clay
        else if (roll < 0.18) { hue = 4 + rand() * 6; sat = 32 + rand() * 12; lit = 25 + rand() * 9; }     // old rose
        else if (roll < 0.32) { lit -= 5 + rand() * 6; }                                                   // damp, dark
        else if (roll < 0.38) { lit += 6 + rand() * 5; sat -= 8; }                                         // sun-bleached
        g.fillStyle = `hsl(${hue.toFixed(1)} ${Math.max(8, sat).toFixed(1)}% ${Math.max(14, lit).toFixed(1)}%)`;
        g.beginPath();
        g.moveTo(x0 + 2, y + 1.5);
        g.lineTo(x0 + cw - 3, y + 1.5);
        g.quadraticCurveTo(x0 + cw + 1.5, y + tw * 0.5, x0 + cw - 3, y + tw - 1.5);
        g.lineTo(x0 + 2, y + tw - 1.5);
        g.quadraticCurveTo(x0 - 2.5, y + tw * 0.5, x0 + 2, y + 1.5);
        g.closePath(); g.fill();
        // Thick lip highlight on the course below, shadow under the tab.
        g.fillStyle = 'rgba(255,216,172,0.15)'; g.fillRect(x0 + 3, y + 2, cw - 9, 2.2);
        g.fillStyle = 'rgba(18,9,10,0.42)'; g.fillRect(x0 + 2, y + tw - 4, cw - 5, 3.2);
        for (let k = 0; k < 2; k += 1) {
          g.fillStyle = rand() < 0.5 ? 'rgba(255,220,180,0.10)' : 'rgba(26,12,12,0.22)';
          g.fillRect(x0 + 6 + rand() * (cw - 16), y + 4 + rand() * Math.max(2, tw - 10), 1 + rand() * 1.6, 4 + rand() * 8);
        }
        y += tw;
      }
      // Moss packed into damp course seams and a rain streak down some.
      if (c === 1 || c === 4 || c === 6) {
        for (let k = 0; k < 26; k += 1) {
          g.fillStyle = rand() < 0.5 ? 'rgba(92,124,70,0.52)' : 'rgba(132,146,84,0.44)';
          g.beginPath(); g.ellipse(x0 + 2 + rand() * 10, rand() * H, 2 + rand() * 4, 1.2 + rand() * 2.4, rand() * 3, 0, TAU); g.fill();
        }
      }
      if (c % 3 === 0) {
        const sy = rand() * H;
        const gr = g.createLinearGradient(x0, sy, x0 + cw, sy + 24);
        gr.addColorStop(0, 'rgba(18,12,14,0)'); gr.addColorStop(0.5, 'rgba(18,12,14,0.28)'); gr.addColorStop(1, 'rgba(18,12,14,0)');
        g.fillStyle = gr; g.fillRect(x0, sy, cw, 26 + rand() * 44);
      }
    }
    // A few lichen freckles.
    for (let i = 0; i < 90; i += 1) {
      g.fillStyle = rand() < 0.5 ? 'rgba(196,188,150,0.28)' : 'rgba(96,110,74,0.3)';
      g.beginPath(); g.arc(rand() * W, rand() * H, 1 + rand() * 2.6, 0, TAU); g.fill();
    }
  }, { repeat: [2.3, 1] });
}

function makeGravelTexture() {
  return stationCanvas(512, 64, (g, W, H) => {
    const rand = mulberry32(5541);
    g.fillStyle = '#59545e'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 560; i += 1) {
      const x = rand() * W, y = rand() * H, r = 2 + rand() * 5.4, t = rand();
      g.fillStyle = t < 0.13 ? '#8c583a' : t < 0.25 ? '#77814e' : t < 0.64
        ? `hsl(${248 + rand() * 26}, ${5 + rand() * 9}%, ${28 + rand() * 20}%)`
        : `hsl(${18 + rand() * 18}, ${9 + rand() * 10}%, ${32 + rand() * 22}%)`;
      g.beginPath(); g.ellipse(x, y, r, r * (0.55 + rand() * 0.35), rand() * 3, 0, TAU); g.fill();
    }
    for (let i = 0; i < 170; i += 1) {
      g.fillStyle = rand() < 0.5 ? 'rgba(255,240,220,0.10)' : 'rgba(14,10,16,0.24)';
      g.beginPath(); g.arc(rand() * W, rand() * H, 1 + rand() * 2.4, 0, TAU); g.fill();
    }
  }, { repeat: [10, 1] });
}

function makeTerraceGroundTexture() {
  // 37.8 x 5.55 m of terrace earth: canvas top = platform side (north),
  // canvas bottom = the broken fence (south).
  return stationCanvas(1024, 256, (g, W, H) => {
    const rand = mulberry32(6161);
    g.fillStyle = '#5b5352'; g.fillRect(0, 0, W, H);
    const blot = (cx, cy, rx, ry, rgb, a) => {
      g.save(); g.translate(cx, cy); g.scale(1, ry / rx);
      const rg = g.createRadialGradient(0, 0, 1, 0, 0, rx);
      rg.addColorStop(0, `rgba(${rgb},${a})`);
      rg.addColorStop(0.55, `rgba(${rgb},${(a * 0.62).toFixed(3)})`);
      rg.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore();
    };
    const earth = ['64,54,48', '72,92,58', '52,58,68', '112,78,58', '150,132,108', '40,34,32', '86,104,72'];
    for (let i = 0; i < 130; i += 1) {
      const c = earth[Math.floor(rand() * earth.length)];
      blot(rand() * W, rand() * H, 18 + rand() * 86, 9 + rand() * 40, c, 0.2 + rand() * 0.26);
    }
    // Mossy damp strip under the fence and along the platform kerb.
    for (let x = 0; x < W; x += 22) {
      blot(x + rand() * 16, H - 4 - rand() * 9, 26 + rand() * 22, 10 + rand() * 8, '56,78,52', 0.3);
      if (rand() < 0.6) blot(x + rand() * 16, 4 + rand() * 6, 22 + rand() * 18, 7 + rand() * 6, '58,60,52', 0.24);
    }
    // Worn lighter trodden lane along the house front and a spur to the door.
    for (let x = 20; x < W; x += 34) {
      blot(x + rand() * 20, H * 0.82 + Math.sin(x * 0.013) * 12 + (rand() - 0.5) * 12, 34 + rand() * 26, 12 + rand() * 8, '162,140,112', 0.13);
    }
    for (let y = 152; y < 204; y += 12) blot(334 + (rand() - 0.5) * 22, y, 30 + rand() * 16, 10, '164,140,110', 0.14);
    // Fine gravel and grit speckle.
    for (let i = 0; i < 3400; i += 1) {
      g.fillStyle = rand() < 0.5 ? 'rgba(214,196,168,0.2)' : 'rgba(26,20,20,0.24)';
      const r = 0.7 + rand() * 1.6;
      g.beginPath(); g.arc(rand() * W, rand() * H, r, 0, TAU); g.fill();
    }
    // Rain puddles: cool glints in the low spots of the trodden lane.
    for (let i = 0; i < 26; i += 1) {
      const px = 30 + rand() * (W - 60), py = H * (0.64 + rand() * 0.3);
      const prx = 10 + rand() * 20, pry = 4 + rand() * 6;
      g.save(); g.translate(px, py); g.rotate((rand() - 0.5) * 0.4);
      const pg = g.createRadialGradient(0, 0, 1, 0, 0, prx);
      pg.addColorStop(0, 'rgba(152,190,204,0.4)'); pg.addColorStop(0.7, 'rgba(110,150,170,0.26)'); pg.addColorStop(1, 'rgba(110,150,170,0)');
      g.fillStyle = pg; g.beginPath(); g.ellipse(0, 0, prx, pry, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(28,32,40,0.28)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(0, 0, prx * 0.96, pry * 0.94, 0, 0, TAU); g.stroke();
      g.restore();
    }
    // Fallen leaves: heaviest under the west trees and along the fence.
    for (let i = 0; i < 170; i += 1) {
      const roll = rand();
      const lx = roll < 0.3 ? rand() * W * 0.17 : rand() * W;
      const ly = roll < 0.3 ? H * (0.25 + rand() * 0.7) : rand() < 0.55 ? H * (0.86 + rand() * 0.14) : rand() * H;
      g.save(); g.translate(lx, ly); g.rotate(rand() * TAU);
      g.fillStyle = ['rgba(196,112,78,0.5)', 'rgba(222,176,108,0.46)', 'rgba(138,148,78,0.48)', 'rgba(112,82,58,0.5)', 'rgba(176,104,86,0.4)'][Math.floor(rand() * 5)];
      g.beginPath(); g.ellipse(0, 0, 2.4 + rand() * 3.4, 1.1 + rand() * 1.5, 0, 0, TAU); g.fill();
      g.restore();
    }
    // Darken the very bottom edge so the terrace settles into the fence line.
    const edge = g.createLinearGradient(0, H - 26, 0, H);
    edge.addColorStop(0, 'rgba(24,20,22,0)'); edge.addColorStop(1, 'rgba(24,20,22,0.4)');
    g.fillStyle = edge; g.fillRect(0, H - 26, W, 26);
  });
}

// A seamless 512 px wild-floor tile: every blot, speck, leaf and pebble is
// stamped across the wrap edges so the texture repeats without a visible seam
// (the old 1024 x 160 strip was stretched over one finite plane, which read as
// a flat painted rectangle ending in a hard straight edge near the cemetery).
function makeWildFloorTexture(o = {}) {
  const seed = o.seed ?? 7741;
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(seed);
    const wrap = (fn) => {
      for (let ox = -W; ox <= W; ox += W) for (let oy = -H; oy <= H; oy += H) fn(ox, oy);
    };
    g.fillStyle = o.base ?? '#2b3430'; g.fillRect(0, 0, W, H);
    const blot = (cx, cy, rx, ry, rgb, a, rot = 0) => {
      wrap((ox, oy) => {
        if (cx + ox + rx < 0 || cx + ox - rx > W || cy + oy + rx < 0 || cy + oy - rx > H) return;
        g.save(); g.translate(cx + ox, cy + oy); g.rotate(rot); g.scale(1, ry / rx);
        const rg = g.createRadialGradient(0, 0, 1, 0, 0, rx);
        rg.addColorStop(0, `rgba(${rgb},${a})`);
        rg.addColorStop(0.6, `rgba(${rgb},${(a * 0.55).toFixed(3)})`);
        rg.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore();
      });
    };
    const earth = o.earth ?? ['34,58,46', '28,46,54', '50,40,36', '60,64,68', '66,80,48', '18,24,26', '44,68,58'];
    const blotCount = o.blots ?? 120;
    for (let i = 0; i < blotCount; i += 1) {
      const c = earth[Math.floor(rand() * earth.length)];
      blot(rand() * W, rand() * H, 14 + rand() * 52, 8 + rand() * 24, c, 0.22 + rand() * 0.26, (rand() - 0.5) * 0.9);
    }
    // Fine moss freckle and grit.
    for (let i = 0; i < 2200; i += 1) {
      const x = rand() * W, y = rand() * H, r = 0.7 + rand() * 1.8;
      g.fillStyle = rand() < 0.48 ? (o.speckLight ?? 'rgba(170,196,164,0.12)') : (o.speckDark ?? 'rgba(8,12,12,0.3)');
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    // Faint damp pools.
    for (let i = 0; i < 10; i += 1) {
      const px = rand() * W, py = rand() * H, prx = 14 + rand() * 26, pry = 6 + rand() * 9, rot = (rand() - 0.5) * 0.8;
      wrap((ox, oy) => {
        g.save(); g.translate(px + ox, py + oy); g.rotate(rot);
        const pg = g.createRadialGradient(0, 0, 1, 0, 0, prx);
        pg.addColorStop(0, o.pool ?? 'rgba(104,146,158,0.30)'); pg.addColorStop(1, 'rgba(80,120,136,0)');
        g.fillStyle = pg; g.beginPath(); g.ellipse(0, 0, prx, pry, 0, 0, TAU); g.fill(); g.restore();
      });
    }
    // Fallen leaves and tiny petals, all wrapped.
    const leafCols = o.leaves ?? ['rgba(150,92,64,0.46)', 'rgba(180,142,86,0.4)', 'rgba(100,118,68,0.46)', 'rgba(86,60,46,0.5)'];
    for (let i = 0; i < (o.leafCount ?? 190); i += 1) {
      const lx = rand() * W, ly = rand() * H, rot = rand() * TAU, rx = 2 + rand() * 3.2, ry = 1 + rand() * 1.4;
      g.fillStyle = leafCols[Math.floor(rand() * leafCols.length)];
      wrap((ox, oy) => {
        g.save(); g.translate(lx + ox, ly + oy); g.rotate(rot);
        g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill(); g.restore();
      });
    }
    if (Array.isArray(o.petals)) {
      for (let i = 0; i < 46; i += 1) {
        const lx = rand() * W, ly = rand() * H, r = 1.6 + rand() * 1.6;
        g.fillStyle = o.petals[i % o.petals.length];
        wrap((ox, oy) => { g.beginPath(); g.arc(lx + ox, ly + oy, r, 0, TAU); g.fill(); });
      }
    }
  }, { repeat: [1, 1], anisotropy: 8 });
}

// Seamless meadow turf for the railway embankment: replaces the old 62 x 5.2
// moss slab whose two-texture smear read as a glitching, sliding green plane.
function makeMeadowFloorTexture() {
  return makeWildFloorTexture({
    seed: 5533,
    base: '#38543f',
    earth: ['62,96,58', '48,84,62', '74,104,54', '44,66,52', '82,110,64', '36,54,46', '96,112,66', '58,76,52'],
    blots: 150,
    speckLight: 'rgba(178,206,128,0.16)',
    speckDark: 'rgba(10,20,16,0.28)',
    pool: 'rgba(96,140,150,0.22)',
    leaves: ['rgba(168,132,76,0.4)', 'rgba(118,134,72,0.42)', 'rgba(150,92,64,0.4)', 'rgba(190,168,98,0.34)'],
    leafCount: 120,
    petals: ['rgba(226,214,238,0.55)', 'rgba(246,224,150,0.5)', 'rgba(214,160,196,0.5)'],
  });
}

// Seamless far-forest floor for the north wilds and the base ground plane:
// deeper, cooler and lower contrast so distance fades into it under the fog.
function makeForestFloorTexture() {
  return makeWildFloorTexture({
    seed: 8821,
    base: '#232e2c',
    earth: ['26,44,40', '22,36,44', '40,34,32', '44,50,54', '44,60,44', '14,20,22', '34,52,48', '52,48,40'],
    blots: 130,
    speckLight: 'rgba(140,170,152,0.10)',
    speckDark: 'rgba(6,10,10,0.34)',
    pool: 'rgba(80,120,136,0.26)',
    leaves: ['rgba(118,76,56,0.42)', 'rgba(140,112,70,0.36)', 'rgba(78,94,58,0.42)', 'rgba(64,46,38,0.46)'],
    leafCount: 140,
  });
}

// ---------------------------------------------------------------------------
// Painted district surfaces: ground, water, masonry, snow and bark canvases
//
// The station's floors are hand-painted canvas textures (terrace earth, wild
// floor, meadow, gravel, tiles) while the districts beyond it only had the
// shared 256 px brush maps. These painters give each district its own painted
// terrain, water, masonry, snow and bark in the same brush language. Every
// stroke is stamped at the wrapped tile offsets too, so the 512 px canvases
// tile without seams across the 72 x 56 m planes. Headless Node builds have no
// canvas: the painters return null and the plain colour materials stay.
// ---------------------------------------------------------------------------

function paintWrapped(W, H, x, y, rx, ry, draw) {
  for (let ox = -W; ox <= W; ox += W) {
    for (let oy = -H; oy <= H; oy += H) {
      if (x + ox + rx < 0 || x + ox - rx > W || y + oy + ry < 0 || y + oy - ry > H) continue;
      draw(x + ox, y + oy);
    }
  }
}

function paintSurfaceDaubs(g, W, H, rand, colours, count, minR, maxR, alpha) {
  for (let i = 0; i < count; i += 1) {
    const x = rand() * W;
    const y = rand() * H;
    const rx = minR + rand() * (maxR - minR);
    const ry = rx * (0.28 + rand() * 0.5);
    const rot = (rand() - 0.5) * 1.4;
    const col = colours[Math.floor(rand() * colours.length)];
    const a = alpha * (0.45 + rand() * 0.75);
    paintWrapped(W, H, x, y, rx, ry, (px, py) => {
      g.save();
      g.translate(px, py);
      g.rotate(rot);
      g.globalAlpha = a;
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, TAU);
      g.fill();
      g.restore();
    });
  }
  g.globalAlpha = 1;
}

function paintSurfaceSpecks(g, W, H, rand, light, dark, count) {
  for (let i = 0; i < count; i += 1) {
    g.fillStyle = rand() < 0.5 ? light : dark;
    const r = 0.7 + rand() * 1.9;
    g.beginPath();
    g.arc(rand() * W, rand() * H, r, 0, TAU);
    g.fill();
  }
}

function paintSurfaceDashes(g, W, H, rand, colours, count, minL, maxL, width) {
  for (let i = 0; i < count; i += 1) {
    const x = rand() * W;
    const y = rand() * H;
    const len = minL + rand() * (maxL - minL);
    const rot = (rand() - 0.5) * 0.5;
    const bend = (rand() - 0.5) * 4;
    const col = colours[Math.floor(rand() * colours.length)];
    const lw = width * (0.6 + rand() * 0.9);
    paintWrapped(W, H, x, y, len, 8, (px, py) => {
      g.save();
      g.translate(px, py);
      g.rotate(rot);
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-len / 2, 0);
      g.quadraticCurveTo(0, bend, len / 2, 0);
      g.stroke();
      g.restore();
    });
  }
}

// --- terrain: canopy loam, lungworks violet rock, salt crust, orchard loam, engine plates
function makeDistrictTerrainTexture(id) {
  const cfg = {
    canopy: {
      seed: 811, base: '#3d4a31',
      daubs: ['#2f3d2a', '#4f5c38', '#5c4c34', '#33402e', '#6a5a3a', '#2a3628'],
      specks: ['rgba(150,170,100,0.14)', 'rgba(8,14,8,0.30)'],
      litter: ['rgba(214,170,84,0.46)', 'rgba(150,110,190,0.34)', 'rgba(176,124,72,0.44)', 'rgba(96,128,72,0.4)'],
      litterCount: 220,
      dashes: ['rgba(84,62,40,0.34)', 'rgba(132,104,70,0.28)', 'rgba(58,44,30,0.36)'],
      dashCount: 70,
    },
    lungworks: {
      seed: 823, base: '#3b3462',
      daubs: ['#2d2750', '#4a4078', '#544780', '#332c5c', '#5f5388', '#282348'],
      specks: ['rgba(200,170,250,0.12)', 'rgba(6,4,16,0.34)'],
      flecks: ['rgba(255,208,90,0.8)', 'rgba(190,235,255,0.55)'], fleckCount: 90,
      strata: 9,
    },
    salt: {
      seed: 829, base: '#e4d6c0',
      daubs: ['#f2e8d6', '#d8c8b0', '#efe2cc', '#d2c4ae', '#f6efe0'],
      specks: ['rgba(255,252,244,0.24)', 'rgba(110,96,80,0.22)'],
      flecks: ['rgba(255,255,255,0.8)', 'rgba(190,220,230,0.6)'], fleckCount: 70,
      cracks: 30,
    },
    orchard: {
      seed: 839, base: '#5a3a2c',
      daubs: ['#6a4432', '#4c3026', '#7a4a34', '#5e3a2e', '#8a5640', '#402a22'],
      specks: ['rgba(240,150,110,0.12)', 'rgba(16,8,6,0.30)'],
      litter: ['rgba(232,96,72,0.46)', 'rgba(255,160,110,0.36)', 'rgba(240,200,120,0.34)'],
      litterCount: 200,
      dashes: ['rgba(60,36,24,0.34)', 'rgba(128,74,52,0.26)'],
      dashCount: 50,
    },
    engine: {
      seed: 853, base: '#2c344f',
      daubs: ['#232a44', '#37405e', '#3c3c66', '#1e243c', '#444c6a'],
      specks: ['rgba(226,172,82,0.14)', 'rgba(6,8,18,0.34)'],
      flecks: ['rgba(226,172,82,0.7)', 'rgba(160,190,255,0.5)'], fleckCount: 60,
      plates: 4,
    },
  }[id];
  if (!cfg) return null;
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(cfg.seed);
    g.fillStyle = cfg.base;
    g.fillRect(0, 0, W, H);
    paintSurfaceDaubs(g, W, H, rand, cfg.daubs, 120, 18, 72, 0.44);
    if (cfg.strata) {
      // Wavy violet rock strata: long brush bands across the tile.
      for (let i = 0; i < cfg.strata; i += 1) {
        const y0 = (i + 0.5) * (H / cfg.strata) + (rand() - 0.5) * 18;
        const amp = 6 + rand() * 10;
        const col = i % 2 ? 'rgba(28,22,58,0.42)' : 'rgba(128,112,190,0.22)';
        const lw = 6 + rand() * 12;
        for (const ox of [-W, 0, W]) {
          g.save();
          g.strokeStyle = col;
          g.lineWidth = lw;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(ox, y0);
          g.bezierCurveTo(ox + W * 0.3, y0 - amp, ox + W * 0.62, y0 + amp, ox + W, y0);
          g.stroke();
          g.restore();
        }
      }
    }
    if (cfg.plates) {
      // Riveted deck plates, with a few brass rune arcs.
      const n = cfg.plates;
      const cw = W / n;
      g.lineCap = 'round';
      for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
          const x = c * cw;
          const y = r * cw;
          g.strokeStyle = 'rgba(8,10,20,0.62)';
          g.lineWidth = 3;
          g.strokeRect(x + 1.5, y + 1.5, cw - 3, cw - 3);
          g.strokeStyle = 'rgba(120,140,190,0.22)';
          g.lineWidth = 1.2;
          g.strokeRect(x + 5, y + 5, cw - 10, cw - 10);
          for (const [dx, dy] of [[12, 12], [cw - 12, 12], [12, cw - 12], [cw - 12, cw - 12]]) {
            g.fillStyle = 'rgba(226,172,82,0.55)';
            g.beginPath();
            g.arc(x + dx, y + dy, 3.2, 0, TAU);
            g.fill();
            g.fillStyle = 'rgba(10,12,22,0.6)';
            g.beginPath();
            g.arc(x + dx + 0.8, y + dy + 0.8, 1.4, 0, TAU);
            g.fill();
          }
        }
      }
      for (let i = 0; i < 6; i += 1) {
        const cx = 40 + rand() * (W - 80);
        const cy = 40 + rand() * (H - 80);
        const rr = 10 + rand() * 16;
        const a0 = rand() * TAU;
        const span = 1.2 + rand() * 1.6;
        g.strokeStyle = `rgba(232,190,110,${(0.28 + rand() * 0.2).toFixed(2)})`;
        g.lineWidth = 2.4;
        g.beginPath();
        g.arc(cx, cy, rr, a0, a0 + span);
        g.stroke();
      }
    }
    if (cfg.cracks) {
      // Salt crust: polygonal cracks with a pale up-light along one edge.
      const pts = [];
      for (let i = 0; i < cfg.cracks; i += 1) pts.push([rand() * W, rand() * H]);
      for (let i = 0; i < pts.length; i += 1) {
        const [x, y] = pts[i];
        const near = pts
          .map((p, j) => ({ j, d: Math.hypot(p[0] - x, p[1] - y) }))
          .filter((o) => o.j !== i && o.d < 130)
          .sort((a, b) => a.d - b.d)
          .slice(0, 3);
        for (const { j } of near) {
          const [nx, ny] = pts[j];
          for (const ox of [-W, 0, W]) {
            for (const oy of [-H, 0, H]) {
              g.strokeStyle = 'rgba(112,98,82,0.34)';
              g.lineWidth = 1.6;
              g.beginPath();
              g.moveTo(x + ox, y + oy);
              g.lineTo(nx + ox, ny + oy);
              g.stroke();
            }
          }
          g.strokeStyle = 'rgba(255,252,242,0.4)';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(x + 1, y + 1.4);
          g.lineTo(nx + 1, ny + 1.4);
          g.stroke();
        }
      }
    }
    if (cfg.litter) {
      for (let i = 0; i < cfg.litterCount; i += 1) {
        const x = rand() * W;
        const y = rand() * H;
        const rx = 2.4 + rand() * 4.4;
        const ry = rx * (0.32 + rand() * 0.3);
        const rot = rand() * TAU;
        const col = cfg.litter[Math.floor(rand() * cfg.litter.length)];
        paintWrapped(W, H, x, y, rx, ry, (px, py) => {
          g.save();
          g.translate(px, py);
          g.rotate(rot);
          g.fillStyle = col;
          g.beginPath();
          g.ellipse(0, 0, rx, ry, 0, 0, TAU);
          g.fill();
          g.restore();
        });
      }
    }
    if (cfg.dashes) paintSurfaceDashes(g, W, H, rand, cfg.dashes, cfg.dashCount, 14, 60, 3);
    if (cfg.flecks) {
      for (let i = 0; i < cfg.fleckCount; i += 1) {
        const x = rand() * W;
        const y = rand() * H;
        const r = 1.2 + rand() * 2.2;
        const rot = (rand() - 0.5) * 2.4;
        const col = cfg.flecks[Math.floor(rand() * cfg.flecks.length)];
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        g.fillStyle = col;
        g.beginPath();
        g.ellipse(0, 0, r, r * 0.5, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    }
    paintSurfaceSpecks(g, W, H, rand, cfg.specks[0], cfg.specks[1], 1600);
  }, { repeat: [1, 1], anisotropy: 8 });
}

// --- water: ward flood, orchard mirror, sound cobalt swells, northIce lead, southCoast green sea
function makeDistrictWaterTexture(id) {
  const cfg = {
    ward: {
      seed: 901, base: '#17434d',
      deep: 'rgba(10,36,44,0.6)', bands: ['rgba(30,88,98,0.5)', 'rgba(18,55,66,0.55)', 'rgba(34,98,106,0.45)'],
      glint: 'rgba(160,232,220,0.3)', foam: 'rgba(226,246,236,0.42)', arcs: 30, rings: 20,
    },
    orchard: {
      seed: 911, base: '#6a2830',
      deep: 'rgba(66,20,28,0.55)', bands: ['rgba(122,48,56,0.42)', 'rgba(90,33,41,0.5)', 'rgba(132,58,64,0.36)'],
      glint: 'rgba(250,196,176,0.22)', foam: 'rgba(255,216,196,0.3)', arcs: 18, rings: 14,
    },
    sound: {
      seed: 919, base: '#1b4fa8',
      deep: 'rgba(14,48,108,0.6)', bands: ['rgba(36,97,188,0.5)', 'rgba(23,67,143,0.55)', 'rgba(44,108,200,0.45)'],
      glint: 'rgba(160,205,255,0.3)', foam: 'rgba(236,246,255,0.5)', arcs: 42, rings: 10,
    },
    northIce: {
      seed: 929, base: '#3a3270',
      deep: 'rgba(30,24,70,0.6)', bands: ['rgba(70,62,134,0.45)', 'rgba(46,40,96,0.55)', 'rgba(80,70,148,0.4)'],
      glint: 'rgba(196,188,255,0.26)', foam: 'rgba(228,236,255,0.45)', arcs: 22, rings: 18,
    },
    southCoast: {
      seed: 937, base: '#15565f',
      deep: 'rgba(10,46,54,0.6)', bands: ['rgba(28,108,114,0.48)', 'rgba(15,67,76,0.55)', 'rgba(35,122,124,0.42)'],
      glint: 'rgba(176,238,228,0.26)', foam: 'rgba(230,250,242,0.44)', arcs: 34, rings: 12,
    },
  }[id];
  if (!cfg) return null;
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(cfg.seed);
    g.fillStyle = cfg.base;
    g.fillRect(0, 0, W, H);
    // Broad soft swells.
    for (let i = 0; i < 40; i += 1) {
      const x = rand() * W;
      const y = rand() * H;
      const rx = 40 + rand() * 92;
      const ry = rx * (0.2 + rand() * 0.25);
      const rot = (rand() - 0.5) * 0.4;
      const col = cfg.deep;
      paintWrapped(W, H, x, y, rx, rx, (px, py) => {
        g.save();
        g.translate(px, py);
        g.rotate(rot);
        g.scale(1, ry / rx);
        const rg = g.createRadialGradient(0, 0, 1, 0, 0, rx);
        rg.addColorStop(0, col);
        rg.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
        g.fillStyle = rg;
        g.beginPath();
        g.arc(0, 0, rx, 0, TAU);
        g.fill();
        g.restore();
      });
    }
    // Long wavy wave strokes.
    for (let i = 0; i < cfg.arcs; i += 1) {
      const x0 = rand() * W;
      const y0 = rand() * H;
      const len = 70 + rand() * 170;
      const amp = 4 + rand() * 8;
      const lw = 3 + rand() * 8;
      const col = cfg.bands[Math.floor(rand() * cfg.bands.length)];
      for (const ox of [-W, 0, W]) {
        for (const oy of [-H, 0, H]) {
          g.save();
          g.strokeStyle = col;
          g.lineWidth = lw;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(x0 + ox, y0 + oy);
          g.bezierCurveTo(x0 + ox + len * 0.3, y0 + oy - amp, x0 + ox + len * 0.65, y0 + oy + amp, x0 + ox + len, y0 + oy);
          g.stroke();
          g.restore();
        }
      }
    }
    // Ripple rings (flood caustics, frost rings on the lead).
    for (let i = 0; i < cfg.rings; i += 1) {
      const x = rand() * W;
      const y = rand() * H;
      const rr = 10 + rand() * 26;
      const squash = 0.32 + rand() * 0.2;
      const col = rand() < 0.6 ? cfg.glint : cfg.foam;
      const lw = 1.4 + rand() * 1.2;
      paintWrapped(W, H, x, y, rr, rr, (px, py) => {
        g.save();
        g.translate(px, py);
        g.scale(1, squash);
        g.strokeStyle = col;
        g.lineWidth = lw;
        g.beginPath();
        g.arc(0, 0, rr, 0.15, Math.PI * 1.05);
        g.stroke();
        g.restore();
      });
    }
    // Short glints and foam flecks.
    paintSurfaceDashes(g, W, H, rand, [cfg.glint, cfg.foam], 80, 8, 34, 1.8);
    paintSurfaceSpecks(g, W, H, rand, cfg.foam, 'rgba(6,20,40,0.25)', 500);
  }, { repeat: [1, 1], anisotropy: 8 });
}

// --- masonry: ward terracotta, canopy mossy stone, lungworks violet rock, salt blocks, engine plates,
// northIce ice courses, southCoast basalt columns
function makeDistrictMasonryTexture(id) {
  const cfg = {
    ward: {
      seed: 1001, base: '#7a4436', mortar: '#3a2824',
      bricks: ['#8a4e3c', '#744034', '#9a5a44', '#6a3a30', '#84503e'],
      moss: 'rgba(96,128,74,0.34)', rows: 8, cols: 4,
    },
    canopy: {
      seed: 1009, base: '#56525a', mortar: '#2b2f2c',
      bricks: ['#5e5962', '#4c4850', '#68636c', '#484450'],
      moss: 'rgba(100,136,78,0.52)', rows: 6, cols: 3,
    },
    orchard: {
      seed: 1019, base: '#7a3f36', mortar: '#3a2420',
      bricks: ['#8a4a3c', '#7a4034', '#9a5646', '#6e382e'],
      moss: 'rgba(200,90,60,0.3)', rows: 6, cols: 3,
    },
    lungworks: {
      seed: 1013, base: '#463d74', mortar: '#241f42',
      bricks: ['#4f4582', '#3f376a', '#5a4f8e', '#393162'],
      moss: 'rgba(255,208,90,0.28)', rows: 5, cols: 3,
    },
    salt: {
      seed: 1021, base: '#dbcab2', mortar: '#b2a48e',
      bricks: ['#e8dcc6', '#e0d3bb', '#f1e6d2', '#d6c8b0'],
      moss: 'rgba(255,255,255,0.3)', rows: 4, cols: 3,
    },
    engine: {
      seed: 1031, base: '#303853', mortar: '#1b2135',
      bricks: ['#353e5c', '#2b324c', '#3e4768', '#272d45'],
      moss: 'rgba(226,172,82,0.24)', rows: 4, cols: 4, rivets: true,
    },
    northIce: {
      seed: 1049, base: '#a2b9d8', mortar: '#6f86aa',
      bricks: ['#b8cbe4', '#9fb5d2', '#c8d9ee', '#a9bfdc'],
      moss: 'rgba(255,255,255,0.34)', rows: 4, cols: 3,
    },
    southCoast: {
      seed: 1057, base: '#3b3943', mortar: '#21202a',
      bricks: ['#44424c', '#35333d', '#4d4b55', '#2f2d37'],
      moss: 'rgba(130,140,150,0.2)', rows: 6, cols: 6, columns: true,
    },
  }[id];
  if (!cfg) return null;
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(cfg.seed);
    g.fillStyle = cfg.mortar;
    g.fillRect(0, 0, W, H);
    if (cfg.columns) {
      // Basalt columns: tall vertical joints with a chiselled highlight.
      const cw = W / cfg.cols;
      for (let c = 0; c < cfg.cols; c += 1) {
        const x = c * cw;
        g.fillStyle = cfg.bricks[c % cfg.bricks.length];
        g.fillRect(x + 2, 0, cw - 4, H);
        g.fillStyle = 'rgba(255,255,255,0.06)';
        g.fillRect(x + 4, 0, 4, H);
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.fillRect(x + cw - 6, 0, 4, H);
        for (let k = 0; k < 2; k += 1) {
          const y = (k + rand() * 0.7) * (H / 2) + 20;
          g.fillStyle = 'rgba(10,10,14,0.4)';
          g.fillRect(x + 2, y, cw - 4, 3);
        }
      }
    } else {
      const bh = H / cfg.rows;
      const bw = W / cfg.cols;
      for (let r = 0; r < cfg.rows; r += 1) {
        const off = r % 2 ? bw / 2 : 0;
        for (let c = -1; c < cfg.cols; c += 1) {
          const x = c * bw + off;
          const y = r * bh;
          const col = cfg.bricks[Math.floor(rand() * cfg.bricks.length)];
          const rad = 3 + rand() * 3;
          g.fillStyle = col;
          g.beginPath();
          if (typeof g.roundRect === 'function') g.roundRect(x + 2.5, y + 2.5, bw - 5, bh - 5, rad);
          else g.rect(x + 2.5, y + 2.5, bw - 5, bh - 5);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.07)';
          g.fillRect(x + 5, y + 4, bw - 12, 3);
          g.fillStyle = 'rgba(0,0,0,0.22)';
          g.fillRect(x + 5, y + bh - 7, bw - 12, 3);
          if (cfg.rivets) {
            for (const [dx, dy] of [[10, 10], [bw - 10, 10], [10, bh - 10], [bw - 10, bh - 10]]) {
              g.fillStyle = 'rgba(232,188,100,0.7)';
              g.beginPath();
              g.arc(x + dx, y + dy, 3, 0, TAU);
              g.fill();
            }
          }
        }
      }
    }
    // Broad brush variation over the stone.
    paintSurfaceDaubs(g, W, H, rand, [cfg.base, 'rgba(255,255,255,0.08)', 'rgba(0,0,0,0.18)'], 60, 20, 60, 0.3);
    // Moss and weather streaks in the joints.
    for (let i = 0; i < 26; i += 1) {
      const x = rand() * W;
      const y = rand() * H;
      const w = 8 + rand() * 42;
      const h = 3 + rand() * 8;
      const rot = (rand() - 0.5) * 0.2;
      paintWrapped(W, H, x, y, w, h, (px, py) => {
        g.save();
        g.translate(px, py);
        g.rotate(rot);
        g.fillStyle = cfg.moss;
        g.beginPath();
        g.ellipse(0, 0, w, h, 0, 0, TAU);
        g.fill();
        g.restore();
      });
    }
    paintSurfaceSpecks(g, W, H, rand, 'rgba(255,255,255,0.12)', 'rgba(0,0,0,0.26)', 900);
  }, { repeat: [1, 1], anisotropy: 8 });
}

// --- northIce snow: wind ripples, blue hollows and ice sparkles
function makeDistrictSnowTexture() {
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(1201);
    g.fillStyle = '#dfe4ff';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i += 1) {
      const x = rand() * W;
      const y = rand() * H;
      const rx = 36 + rand() * 86;
      const ry = rx * (0.22 + rand() * 0.2);
      const rot = (rand() - 0.5) * 0.5;
      paintWrapped(W, H, x, y, rx, rx, (px, py) => {
        g.save();
        g.translate(px, py);
        g.rotate(rot);
        g.scale(1, ry / rx);
        const rg = g.createRadialGradient(0, 0, 1, 0, 0, rx);
        rg.addColorStop(0, 'rgba(128,146,224,0.34)');
        rg.addColorStop(1, 'rgba(128,146,224,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(0, 0, rx, 0, TAU);
        g.fill();
        g.restore();
      });
    }
    // Wind ripples: paired pale crest and blue trough strokes.
    for (let i = 0; i < 30; i += 1) {
      const x0 = rand() * W;
      const y0 = rand() * H;
      const len = 80 + rand() * 180;
      const amp = 5 + rand() * 8;
      const lw = 4 + rand() * 6;
      for (const ox of [-W, 0, W]) {
        for (const oy of [-H, 0, H]) {
          g.save();
          g.lineCap = 'round';
          g.strokeStyle = 'rgba(126,142,216,0.3)';
          g.lineWidth = lw;
          g.beginPath();
          g.moveTo(x0 + ox, y0 + oy + 4);
          g.bezierCurveTo(x0 + ox + len * 0.3, y0 + oy + 4 - amp, x0 + ox + len * 0.65, y0 + oy + 4 + amp, x0 + ox + len, y0 + oy + 4);
          g.stroke();
          g.strokeStyle = 'rgba(255,255,255,0.55)';
          g.lineWidth = lw * 0.7;
          g.beginPath();
          g.moveTo(x0 + ox, y0 + oy);
          g.bezierCurveTo(x0 + ox + len * 0.3, y0 + oy - amp, x0 + ox + len * 0.65, y0 + oy + amp, x0 + ox + len, y0 + oy);
          g.stroke();
          g.restore();
        }
      }
    }
    paintSurfaceSpecks(g, W, H, rand, 'rgba(255,255,255,0.85)', 'rgba(110,126,196,0.3)', 900);
  }, { repeat: [1, 1], anisotropy: 8 });
}

// --- bark: warm umber or canopy violet, with ridges, knots and moss
const BARK_TONES = Object.freeze({
  warm: { seed: 1109, base: '#4c3a2e', groove: 'rgba(18,10,6,0.62)', ridge: 'rgba(186,146,100,0.34)', moss: 'rgba(112,140,84,0.34)' },
  violet: { seed: 1103, base: '#5b5170', groove: 'rgba(24,18,40,0.62)', ridge: 'rgba(178,164,214,0.34)', moss: 'rgba(126,156,104,0.32)' },
  moss: { seed: 1117, base: '#3f4a3c', groove: 'rgba(12,18,10,0.64)', ridge: 'rgba(128,150,96,0.36)', moss: 'rgba(106,142,82,0.46)' },
  red: { seed: 1123, base: '#5a3428', groove: 'rgba(24,10,6,0.64)', ridge: 'rgba(196,112,72,0.36)', moss: 'rgba(190,86,52,0.34)' },
  salt: { seed: 1129, base: '#b9a898', groove: 'rgba(92,78,68,0.52)', ridge: 'rgba(246,238,224,0.46)', moss: 'rgba(186,150,190,0.28)' },
  drift: { seed: 1153, base: '#8f897c', groove: 'rgba(46,42,36,0.56)', ridge: 'rgba(214,208,192,0.42)', moss: 'rgba(120,150,140,0.3)' },
  frost: { seed: 1163, base: '#59627c', groove: 'rgba(18,20,40,0.62)', ridge: 'rgba(190,200,240,0.44)', moss: 'rgba(230,236,255,0.4)' },
  ember: { seed: 1171, base: '#3a3532', groove: 'rgba(10,8,8,0.66)', ridge: 'rgba(150,120,100,0.32)', moss: 'rgba(194,90,46,0.36)' },
});

function makeBarkTexture(tone = 'warm') {
  const cfg = BARK_TONES[tone] ?? BARK_TONES.warm;
  return stationCanvas(256, 256, (g, W, H) => {
    const rand = mulberry32(cfg.seed);
    g.fillStyle = cfg.base;
    g.fillRect(0, 0, W, H);
    // Vertical ridges with a wobble, stamped at the left and right wrap.
    for (let i = 0; i < 36; i += 1) {
      const x0 = rand() * W;
      const w = 2 + rand() * 6;
      const col = rand() < 0.55 ? cfg.groove : cfg.ridge;
      const amp = 3 + rand() * 7;
      const endDx = (rand() - 0.5) * 5;
      for (const ox of [-W, 0, W]) {
        g.save();
        g.strokeStyle = col;
        g.lineWidth = w;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x0 + ox, -6);
        g.bezierCurveTo(x0 + ox + amp, H * 0.3, x0 + ox - amp, H * 0.65, x0 + ox + endDx, H + 6);
        g.stroke();
        g.restore();
      }
    }
    // Knots: a dark oval ring with a paler rim.
    for (let i = 0; i < 4; i += 1) {
      const x = 30 + rand() * (W - 60);
      const y = 30 + rand() * (H - 60);
      const rx = 7 + rand() * 9;
      const ry = rx * (1.2 + rand() * 0.5);
      g.save();
      g.translate(x, y);
      g.strokeStyle = cfg.ridge;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(0, 0, rx + 3, ry + 3, 0, 0, TAU);
      g.stroke();
      g.fillStyle = cfg.groove;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, TAU);
      g.fill();
      g.restore();
    }
    // Moss along one flank and a few lichen dots.
    for (let i = 0; i < 16; i += 1) {
      const x = rand() * W;
      const y = rand() * H;
      const w = 8 + rand() * 20;
      const h = 10 + rand() * 26;
      paintWrapped(W, H, x, y, w, h, (px, py) => {
        g.save();
        g.fillStyle = cfg.moss;
        g.beginPath();
        g.ellipse(px, py, w, h, 0, 0, TAU);
        g.fill();
        g.restore();
      });
    }
    paintSurfaceSpecks(g, W, H, rand, 'rgba(220,220,190,0.35)', 'rgba(0,0,0,0.34)', 240);
  }, { repeat: [1, 1], anisotropy: 8 });
}


// --- timber: weathered district planks for boardwalks, piers, docks, decks and crates
function makeDistrictTimberTexture(id) {
  const cfg = {
    ward: { seed: 1311, base: '#4d5a55', tones: ['#55645e', '#465350', '#5c6c64', '#3f4b48'], seam: '#1b2523', light: 'rgba(186,206,196,0.22)', dark: 'rgba(10,16,14,0.40)', nail: '#8a8f86', damp: 'rgba(34,60,44,0.5)', specks: ['rgba(170,200,170,0.14)', 'rgba(8,14,12,0.32)'] },
    canopy: { seed: 1319, base: '#7a5a3a', tones: ['#83613f', '#6f5233', '#8f6b45', '#644a2e'], seam: '#2a1b0e', light: 'rgba(236,196,130,0.24)', dark: 'rgba(36,20,8,0.40)', nail: '#c9a15a', damp: 'rgba(70,96,44,0.42)', specks: ['rgba(244,214,150,0.16)', 'rgba(28,14,6,0.34)'] },
    lungworks: { seed: 1321, base: '#4a3d5e', tones: ['#54456a', '#423659', '#5d4c76', '#382d4e'], seam: '#161020', light: 'rgba(190,160,240,0.2)', dark: 'rgba(8,4,18,0.44)', nail: '#b48a3c', damp: 'rgba(255,170,70,0.2)', specks: ['rgba(232,180,90,0.2)', 'rgba(6,4,14,0.36)'] },
    orchard: { seed: 1327, base: '#6e4131', tones: ['#774636', '#63392b', '#844e3a', '#573124'], seam: '#25120b', light: 'rgba(246,176,130,0.22)', dark: 'rgba(28,10,6,0.42)', nail: '#c47a3e', damp: 'rgba(200,70,52,0.22)', specks: ['rgba(250,180,130,0.16)', 'rgba(24,8,6,0.36)'] },
    engine: { seed: 1361, base: '#3e4a68', tones: ['#44516f', '#37425e', '#4d5a7c', '#2e3750'], seam: '#11162a', light: 'rgba(170,190,240,0.22)', dark: 'rgba(6,8,20,0.44)', nail: '#d8a84e', damp: 'rgba(226,172,82,0.16)', specks: ['rgba(232,190,110,0.22)', 'rgba(4,6,16,0.36)'] },
    sound: { seed: 1367, base: '#8a8272', tones: ['#948b79', '#7d7565', '#a19884', '#6f6858'], seam: '#332e24', light: 'rgba(250,244,226,0.26)', dark: 'rgba(40,34,26,0.36)', nail: '#59605e', damp: 'rgba(28,70,84,0.34)', specks: ['rgba(250,246,232,0.22)', 'rgba(30,28,22,0.3)'] },
    northIce: { seed: 1373, base: '#6f7890', tones: ['#78819b', '#656e86', '#848da8', '#59627a'], seam: '#262b3a', light: 'rgba(226,232,255,0.28)', dark: 'rgba(20,24,40,0.42)', nail: '#cfd8ee', damp: 'rgba(228,236,255,0.42)', specks: ['rgba(240,244,255,0.3)', 'rgba(22,26,44,0.32)'] },
    southCoast: { seed: 1379, base: '#4a423c', tones: ['#524942', '#413a34', '#5c5248', '#352f2a'], seam: '#15110e', light: 'rgba(210,170,130,0.2)', dark: 'rgba(8,6,6,0.48)', nail: '#b0562e', damp: 'rgba(194,90,46,0.26)', specks: ['rgba(210,140,90,0.18)', 'rgba(8,6,6,0.4)'] },
  }[id];
  if (!cfg) return null;
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(cfg.seed);
    g.fillStyle = cfg.seam;
    g.fillRect(0, 0, W, H);
    const rows = 6;
    const rh = H / rows;
    for (let r = 0; r < rows; r += 1) {
      const y = r * rh;
      const j = 2 + rand() * 2;
      g.fillStyle = cfg.tones[r % cfg.tones.length];
      g.beginPath();
      g.moveTo(-6, y + j + (rand() - 0.5) * 2);
      g.lineTo(W + 6, y + j + (rand() - 0.5) * 2);
      g.lineTo(W + 6, y + rh - j + (rand() - 0.5) * 2);
      g.lineTo(-6, y + rh - j + (rand() - 0.5) * 2);
      g.closePath();
      g.fill();
      // Long grain strokes along the plank.
      const grains = 10 + Math.floor(rand() * 6);
      for (let i = 0; i < grains; i += 1) {
        const gy = y + j + 5 + rand() * (rh - j * 2 - 10);
        const gx = rand() * W;
        const gl = 30 + rand() * 110;
        g.strokeStyle = rand() < 0.6 ? cfg.dark : cfg.light;
        g.lineWidth = 0.8 + rand() * 1.6;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(gx, gy);
        g.quadraticCurveTo(gx + gl * 0.5, gy + (rand() - 0.5) * 5, gx + gl, gy + (rand() - 0.5) * 3);
        g.stroke();
      }
      // A knot or two.
      const knots = 1 + Math.floor(rand() * 2);
      for (let i = 0; i < knots; i += 1) {
        const kx = 40 + rand() * (W - 80);
        const ky = y + rh * (0.3 + rand() * 0.4);
        const krx = 5 + rand() * 7;
        const kry = krx * (0.5 + rand() * 0.3);
        g.strokeStyle = cfg.dark;
        g.lineWidth = 1.6;
        g.beginPath(); g.ellipse(kx, ky, krx, kry, 0, 0, TAU); g.stroke();
        g.fillStyle = cfg.dark;
        g.beginPath(); g.ellipse(kx, ky, krx * 0.45, kry * 0.45, 0, 0, TAU); g.fill();
      }
      // Butt joints with a dark seam and nail heads either side.
      const joints = 1 + Math.floor(rand() * 2);
      for (let i = 0; i < joints; i += 1) {
        const jx = 30 + rand() * (W - 60);
        g.strokeStyle = cfg.seam;
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(jx, y + j + 1); g.lineTo(jx + (rand() - 0.5) * 3, y + rh - j - 1); g.stroke();
        for (const dx of [-9, 9]) {
          for (const dy of [rh * 0.28, rh * 0.72]) {
            g.fillStyle = cfg.nail;
            g.beginPath(); g.arc(jx + dx, y + dy, 2.6, 0, TAU); g.fill();
            g.fillStyle = 'rgba(0,0,0,0.35)';
            g.beginPath(); g.arc(jx + dx + 0.8, y + dy + 0.8, 1.1, 0, TAU); g.fill();
          }
        }
      }
      // Shadow under the plank above and a pale worn lip on the lower edge.
      g.fillStyle = cfg.dark;
      g.fillRect(0, y, W, 3);
      g.fillStyle = cfg.light;
      g.fillRect(0, y + rh - 4, W, 1.6);
    }
    // Damp and wear patches across the boards.
    paintSurfaceDaubs(g, W, H, rand, [cfg.damp, cfg.light, cfg.dark], 26, 24, 70, 0.5);
    paintSurfaceSpecks(g, W, H, rand, cfg.specks[0], cfg.specks[1], 700);
  }, { repeat: [1, 1], anisotropy: 8 });
}

// --- paving: hand-laid flagstones for the ward boardwalks and the lungworks decks
function makeDistrictPavingTexture(id) {
  const cfg = {
    ward: { seed: 1409, base: '#3d4a4c', tones: ['#485655', '#3c4a4c', '#526260', '#354241'], grout: '#1a2426', light: 'rgba(190,214,206,0.2)', moss: 'rgba(92,130,88,0.5)', wear: 'rgba(170,198,190,0.2)', specks: ['rgba(190,220,210,0.16)', 'rgba(6,12,14,0.36)'] },
    lungworks: { seed: 1423, base: '#3a3160', tones: ['#463c70', '#352c58', '#4f4480', '#2e2650'], grout: '#150f26', light: 'rgba(196,170,246,0.2)', moss: 'rgba(255,196,80,0.32)', wear: 'rgba(190,160,240,0.2)', specks: ['rgba(240,190,90,0.26)', 'rgba(6,4,16,0.38)'] },
  }[id];
  if (!cfg) return null;
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(cfg.seed);
    g.fillStyle = cfg.grout;
    g.fillRect(0, 0, W, H);
    const cols = 4, rows = 4;
    const cw = W / cols, rh = H / rows;
    const edge = (r, x) => r * rh + Math.sin(x * 0.021 + r * 1.3) * 4;
    for (let r = 0; r < rows; r += 1) {
      const off = r % 2 ? cw * 0.5 : 0;
      for (let c = -1; c <= cols; c += 1) {
        const x0 = c * cw + off, x1 = x0 + cw;
        const yt = edge(r, (x0 + x1) / 2) + 4 + rand() * 2;
        const yb = edge(r + 1, (x0 + x1) / 2) - 4 - rand() * 2;
        const xl = x0 + 4 + rand() * 2, xr = x1 - 4 - rand() * 2;
        g.fillStyle = cfg.tones[Math.floor(rand() * cfg.tones.length)];
        g.beginPath();
        if (typeof g.roundRect === 'function') g.roundRect(xl, yt, xr - xl, yb - yt, 6 + rand() * 5);
        else g.rect(xl, yt, xr - xl, yb - yt);
        g.fill();
        // Chiselled edge: pale lip on top, shade along the bottom.
        g.fillStyle = cfg.light;
        g.fillRect(xl + 4, yt + 2, xr - xl - 8, 2.4);
        g.fillStyle = 'rgba(0,0,0,0.24)';
        g.fillRect(xl + 4, yb - 4, xr - xl - 8, 3);
        // Worn centre.
        const wx = xl + (xr - xl) * (0.3 + rand() * 0.4), wy = yt + (yb - yt) * (0.3 + rand() * 0.4);
        const wg = g.createRadialGradient(wx, wy, 1, wx, wy, 46);
        wg.addColorStop(0, cfg.wear);
        wg.addColorStop(1, cfg.wear.replace(/[\d.]+\)$/, '0)'));
        g.fillStyle = wg;
        g.fillRect(xl, yt, xr - xl, yb - yt);
        // A wandering hairline crack on some slabs.
        if (rand() < 0.4) {
          g.strokeStyle = 'rgba(0,0,0,0.4)';
          g.lineWidth = 1 + rand() * 0.8;
          let px = xl + rand() * (xr - xl);
          let py = yt;
          g.beginPath(); g.moveTo(px, py);
          for (let k = 1; k <= 3; k += 1) { px += (rand() - 0.5) * 34; py = yt + ((yb - yt) * k) / 3; g.lineTo(px, py); }
          g.stroke();
        }
        // Moss or mineral bloom packed into a corner joint.
        if (rand() < 0.45) {
          const mx = rand() < 0.5 ? xl : xr, my = rand() < 0.5 ? yt : yb;
          g.fillStyle = cfg.moss;
          for (let k = 0; k < 4; k += 1) {
            g.beginPath();
            g.ellipse(mx + (rand() - 0.5) * 16, my + (rand() - 0.5) * 8, 3 + rand() * 5, 1.6 + rand() * 2.4, rand() * 3, 0, TAU);
            g.fill();
          }
        }
      }
    }
    paintSurfaceDaubs(g, W, H, rand, [cfg.wear, 'rgba(0,0,0,0.2)'], 18, 20, 54, 0.5);
    paintSurfaceSpecks(g, W, H, rand, cfg.specks[0], cfg.specks[1], 900);
  }, { repeat: [1, 1], anisotropy: 8 });
}

// --- ice: northIce floe tops and the Ember Coast glacier shelf
function makeDistrictIceTexture(id) {
  const cfg = {
    northIce: { seed: 1511, base: '#b8c2ec', tones: ['#c6cef6', '#a9b4e2', '#d4daf8', '#9aa6d8', '#bcc6f0'], crack: 'rgba(255,255,255,0.66)', deep: 'rgba(70,82,160,0.46)', frost: 'rgba(240,244,255,0.46)' },
    southCoast: { seed: 1523, base: '#8adccc', tones: ['#9be6d6', '#76ccc0', '#b0f0e2', '#63bcb2', '#86d8c8'], crack: 'rgba(236,255,248,0.62)', deep: 'rgba(20,82,86,0.42)', frost: 'rgba(232,250,242,0.42)' },
  }[id];
  if (!cfg) return null;
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(cfg.seed);
    g.fillStyle = cfg.base;
    g.fillRect(0, 0, W, H);
    // Faceted plates: irregular polygons in slightly different tones, wrapped.
    for (let i = 0; i < 46; i += 1) {
      const cx = rand() * W, cy = rand() * H;
      const r = 30 + rand() * 88;
      const n = 4 + Math.floor(rand() * 2);
      const a0 = rand() * TAU;
      const pts = [];
      for (let k = 0; k < n; k += 1) pts.push([cx + Math.cos(a0 + (k / n) * TAU) * r * (0.7 + rand() * 0.5), cy + Math.sin(a0 + (k / n) * TAU) * r * (0.55 + rand() * 0.4)]);
      const tone = cfg.tones[Math.floor(rand() * cfg.tones.length)];
      const alpha = 0.35 + rand() * 0.3;
      for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
        if (cx + ox + r < 0 || cx + ox - r > W || cy + oy + r < 0 || cy + oy - r > H) continue;
        g.globalAlpha = alpha;
        g.fillStyle = tone;
        g.beginPath();
        pts.forEach(([px, py], k) => { if (k === 0) g.moveTo(px + ox, py + oy); else g.lineTo(px + ox, py + oy); });
        g.closePath();
        g.fill();
        g.globalAlpha = alpha * 0.6;
        g.strokeStyle = cfg.crack;
        g.lineWidth = 1.2;
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    // Long fracture lines running across the tile: a deep groove with a bright lip.
    for (let i = 0; i < 16; i += 1) {
      const x0 = rand() * W, y0 = rand() * H, len = 90 + rand() * 200;
      const a = (rand() - 0.5) * 1.2 + (i % 2 ? 0 : Math.PI / 2);
      const jit = [];
      for (let k = 1; k <= 4; k += 1) jit.push([(rand() - 0.5) * 16, (rand() - 0.5) * 16]);
      for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
        for (const [dxx, dyy, col, lw] of [[0, 0, cfg.deep, 2.4 + rand() * 2.2], [1.4, 1.4, cfg.crack, 1.3]]) {
          g.strokeStyle = col;
          g.lineWidth = lw;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(x0 + ox + dxx, y0 + oy + dyy);
          for (let k = 1; k <= 4; k += 1) g.lineTo(x0 + ox + dxx + Math.cos(a) * len * (k / 4) + jit[k - 1][0], y0 + oy + dyy + Math.sin(a) * len * (k / 4) + jit[k - 1][1]);
          g.stroke();
        }
      }
    }
    // Trapped bubbles and frost dust.
    for (let i = 0; i < 70; i += 1) {
      const x = rand() * W, y = rand() * H, rr = 1.2 + rand() * 2.6;
      paintWrapped(W, H, x, y, rr * 2, rr * 2, (px, py) => {
        g.fillStyle = cfg.frost;
        g.beginPath(); g.arc(px, py, rr, 0, TAU); g.fill();
        g.fillStyle = cfg.deep;
        g.beginPath(); g.arc(px + 0.6, py + 0.6, rr * 0.45, 0, TAU); g.fill();
      });
    }
    paintSurfaceDaubs(g, W, H, rand, [cfg.frost, cfg.deep, cfg.tones[0]], 30, 26, 80, 0.34);
    paintSurfaceSpecks(g, W, H, rand, 'rgba(255,255,255,0.6)', cfg.deep, 700);
  }, { repeat: [1, 1], anisotropy: 8 });
}

// --- salt crystal: fluted halite for the cathedral columns and braziers
function makeSaltCrystalTexture() {
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(1601);
    g.fillStyle = '#eadccb';
    g.fillRect(0, 0, W, H);
    // Vertical crystal flutes: a lit face beside a shaded groove.
    const n = 12;
    const fw = W / n;
    for (let i = 0; i < n; i += 1) {
      const x = i * fw;
      const gr = g.createLinearGradient(x, 0, x + fw, 0);
      const lit = 0.55 + rand() * 0.45;
      gr.addColorStop(0, `rgba(120,96,84,${(0.28 * (1 - lit * 0.4)).toFixed(3)})`);
      gr.addColorStop(0.35, `rgba(255,250,240,${(0.5 * lit).toFixed(3)})`);
      gr.addColorStop(0.7, 'rgba(255,244,232,0.16)');
      gr.addColorStop(1, 'rgba(96,74,66,0.34)');
      g.fillStyle = gr;
      g.fillRect(x, 0, fw, H);
    }
    // Wavy growth bands.
    for (let i = 0; i < 12; i += 1) {
      const y = (i + 0.5) * (H / 12) + (rand() - 0.5) * 8;
      g.strokeStyle = i % 2 ? 'rgba(255,250,242,0.42)' : 'rgba(150,112,102,0.3)';
      g.lineWidth = 1.6 + rand() * 2.2;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 16; x <= W; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + i * 1.7) * 4 + (rand() - 0.5) * 2);
      g.stroke();
    }
    // Pink salt dust in the grooves and bright crystal glints (little four-point stars).
    paintSurfaceDaubs(g, W, H, rand, ['rgba(232,170,164,0.32)', 'rgba(190,150,190,0.24)', 'rgba(255,250,240,0.4)'], 40, 10, 34, 0.5);
    for (let i = 0; i < 90; i += 1) {
      const x = rand() * W, y = rand() * H, r = 0.8 + rand() * 2;
      g.strokeStyle = rand() < 0.6 ? 'rgba(255,255,252,0.85)' : 'rgba(255,226,220,0.7)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(x - r, y); g.lineTo(x + r, y);
      g.moveTo(x, y - r); g.lineTo(x, y + r);
      g.stroke();
    }
    paintSurfaceSpecks(g, W, H, rand, 'rgba(255,255,250,0.5)', 'rgba(120,90,80,0.26)', 500);
  }, { repeat: [1, 1], anisotropy: 8 });
}

// --- canopy canvas: the dyed gold tent cloth of the refuge, seamed and mended
function makeCanopyCanvasTexture() {
  return stationCanvas(512, 512, (g, W, H) => {
    const rand = mulberry32(1663);
    g.fillStyle = '#c9b54a';
    g.fillRect(0, 0, W, H);
    // Sun-faded panels (2 x 2) with slightly different dye loads.
    for (let py = 0; py < 2; py += 1) for (let px = 0; px < 2; px += 1) {
      g.fillStyle = rand() < 0.5 ? 'rgba(226,206,110,0.3)' : 'rgba(176,156,60,0.28)';
      g.fillRect(px * W / 2 + 3, py * H / 2 + 3, W / 2 - 6, H / 2 - 6);
    }
    // Coarse canvas weave.
    for (let y = 0; y < H; y += 3) { g.fillStyle = `rgba(60,46,14,${(0.04 + rand() * 0.05).toFixed(3)})`; g.fillRect(0, y, W, 1); }
    for (let x = 0; x < W; x += 4) { g.fillStyle = `rgba(255,244,200,${(0.04 + rand() * 0.05).toFixed(3)})`; g.fillRect(x, 0, 1, H); }
    // Stitched seams where the panels join, plus a couple of mended patches.
    g.strokeStyle = 'rgba(252,240,196,0.62)';
    g.lineWidth = 2;
    g.setLineDash([6, 5]);
    g.beginPath(); g.moveTo(W / 2, 6); g.lineTo(W / 2 + 3, H - 6); g.stroke();
    g.beginPath(); g.moveTo(6, H / 2); g.lineTo(W - 6, H / 2 - 2); g.stroke();
    g.setLineDash([]);
    for (let i = 0; i < 2; i += 1) {
      const pw = 54 + rand() * 46, ph = 42 + rand() * 38;
      const px = 30 + rand() * (W - 140), py = 30 + rand() * (H - 120);
      g.save();
      g.translate(px + pw / 2, py + ph / 2);
      g.rotate((rand() - 0.5) * 0.4);
      g.fillStyle = 'rgba(170,146,60,0.75)';
      g.fillRect(-pw / 2, -ph / 2, pw, ph);
      g.strokeStyle = 'rgba(252,240,196,0.7)';
      g.lineWidth = 1.6;
      g.setLineDash([4, 3]);
      g.strokeRect(-pw / 2 + 3, -ph / 2 + 3, pw - 6, ph - 6);
      g.setLineDash([]);
      g.restore();
    }
    // Leaf-dye stains, rain streaks running down the slope and shadowed hems.
    for (let i = 0; i < 7; i += 1) {
      const x = rand() * W, y = rand() * H, rad = 26 + rand() * 56;
      const rg = g.createRadialGradient(x, y, 2, x, y, rad);
      const tone = rand() < 0.5 ? '110,84,22' : '236,214,120';
      rg.addColorStop(0, `rgba(${tone},0.26)`);
      rg.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = rg;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 10; i += 1) {
      const x = rand() * W, y = rand() * H * 0.7, len = 40 + rand() * 130;
      const sg = g.createLinearGradient(0, y, 0, y + len);
      sg.addColorStop(0, 'rgba(84,64,16,0.22)');
      sg.addColorStop(1, 'rgba(84,64,16,0)');
      g.fillStyle = sg;
      g.fillRect(x, y, 3 + rand() * 5, len);
    }
    const hemT = g.createLinearGradient(0, 0, 0, 16);
    hemT.addColorStop(0, 'rgba(70,52,14,0.42)'); hemT.addColorStop(1, 'rgba(70,52,14,0)');
    g.fillStyle = hemT; g.fillRect(0, 0, W, 16);
    const hemB = g.createLinearGradient(0, H, 0, H - 16);
    hemB.addColorStop(0, 'rgba(70,52,14,0.44)'); hemB.addColorStop(1, 'rgba(70,52,14,0)');
    g.fillStyle = hemB; g.fillRect(0, H - 16, W, 16);
    paintSurfaceSpecks(g, W, H, rand, 'rgba(255,244,190,0.3)', 'rgba(60,44,10,0.3)', 400);
  }, { repeat: [1, 1], anisotropy: 8 });
}

// Builds the district's painted surface materials once per region build.
// Textures are null in headless Node builds, so callers fall back to the
// shared colour materials with `surfaces.terrain ?? m.ground` and friends.
function districtSurfaces(ctx, id) {
  if (!ctx._surfaces) ctx._surfaces = {};
  if (ctx._surfaces[id]) return ctx._surfaces[id];
  const out = {};
  const tTex = makeDistrictTerrainTexture(id);
  if (tTex) {
    tTex.repeat.set(9, 7);
    out.terrain = new THREE.MeshStandardMaterial({
      name: `${id} painted ground`, map: tTex, color: id === 'salt' ? 0xe2d9c8 : 0xffffff, roughness: 0.95, metalness: 0.02,
    });
  }
  const waterLook = {
    ward: { roughness: 0.22, metalness: 0.1, opacity: 0.9, clearcoat: 0.55, clearcoatRoughness: 0.18, emissive: 0x000000, emissiveIntensity: 0 },
    sound: { roughness: 0.42, metalness: 0.02, opacity: 0.94, clearcoat: 0.18, clearcoatRoughness: 0.5, emissive: 0x04142e, emissiveIntensity: 0.32 },
    northIce: { roughness: 0.18, metalness: 0.08, opacity: 0.92, clearcoat: 0.64, clearcoatRoughness: 0.16, emissive: 0x000000, emissiveIntensity: 0 },
    southCoast: { roughness: 0.2, metalness: 0.08, opacity: 0.92, clearcoat: 0.62, clearcoatRoughness: 0.17, emissive: 0x000000, emissiveIntensity: 0 },
  }[id];
  const wTex = waterLook ? makeDistrictWaterTexture(id) : null;
  if (wTex) {
    wTex.repeat.set(10, 8);
    out.water = new THREE.MeshPhysicalMaterial({
      name: `${id} painted water`, map: wTex, color: 0xffffff,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, ...waterLook,
    });
    ctx.addAnimated(null, (t) => {
      wTex.offset.x = (t * 0.012) % 1;
      wTex.offset.y = Math.sin(t * 0.13) * 0.012;
    });
  }
  const mTex = makeDistrictMasonryTexture(id);
  if (mTex) {
    mTex.repeat.set(3, 3);
    out.masonry = new THREE.MeshStandardMaterial({
      name: `${id} painted masonry`, map: mTex, color: 0xffffff, roughness: 0.88, metalness: 0.02,
    });
  }
  if (id === 'northIce') {
    const sTex = makeDistrictSnowTexture();
    if (sTex) {
      sTex.repeat.set(8, 6);
      out.snow = new THREE.MeshStandardMaterial({
        name: 'northIce painted snow', map: sTex, color: 0xffffff, roughness: 0.78, metalness: 0.02,
        emissive: 0x24264b, emissiveIntensity: 0.18,
      });
    }
  }
  if (id === 'canopy') {
    // Two bark tones: warm umber for gold/round trees, cool violet for the
    // violet canopies the forest is known for.
    const warm = makeBarkTexture('warm');
    if (warm) {
      warm.repeat.set(1, 2);
      out.bark = new THREE.MeshStandardMaterial({ name: 'canopy painted bark', map: warm, color: 0xffffff, roughness: 0.9 });
    }
    const violet = makeBarkTexture('violet');
    if (violet) {
      violet.repeat.set(1, 2);
      out.barkViolet = new THREE.MeshStandardMaterial({ name: 'canopy painted violet bark', map: violet, color: 0xffffff, roughness: 0.9 });
    }
  }
  // Timber, paving, ice, crystal, canvas and bark for the districts' props.
  const timberTex = makeDistrictTimberTexture(id);
  if (timberTex) {
    timberTex.repeat.set(4, 4);
    out.timber = new THREE.MeshStandardMaterial({ name: `${id} painted timber`, map: timberTex, color: 0xffffff, roughness: 0.86, metalness: 0.02 });
  }
  const pavingTex = makeDistrictPavingTexture(id);
  if (pavingTex) {
    pavingTex.repeat.set(5, 2);
    out.paving = new THREE.MeshStandardMaterial({ name: `${id} painted paving`, map: pavingTex, color: 0xffffff, roughness: 0.8, metalness: 0.02 });
  }
  const iceTex = makeDistrictIceTexture(id);
  if (iceTex) {
    iceTex.repeat.set(2, 2);
    out.ice = new THREE.MeshStandardMaterial({ name: `${id} painted ice`, map: iceTex, color: 0xffffff, roughness: 0.3, metalness: 0.04 });
  }
  if (id === 'salt') {
    const crystalTex = makeSaltCrystalTexture();
    if (crystalTex) {
      crystalTex.repeat.set(2, 2);
      out.crystal = new THREE.MeshStandardMaterial({ name: 'salt painted crystal', map: crystalTex, color: 0xffffff, roughness: 0.42, metalness: 0.04 });
    }
  }
  if (id === 'canopy') {
    const canvasTex = makeCanopyCanvasTexture();
    if (canvasTex) {
      canvasTex.repeat.set(2, 2);
      out.canvas = new THREE.MeshStandardMaterial({ name: 'canopy painted canvas', map: canvasTex, color: 0xffffff, roughness: 0.88, side: THREE.DoubleSide });
    }
  }
  const barkTone = { ward: 'moss', orchard: 'red', salt: 'salt', sound: 'drift', northIce: 'frost', southCoast: 'ember' }[id];
  if (barkTone) {
    const bTex = makeBarkTexture(barkTone);
    if (bTex) {
      bTex.repeat.set(1, 2);
      out.bark = new THREE.MeshStandardMaterial({ name: `${id} painted bark`, map: bTex, color: 0xffffff, roughness: 0.9 });
    }
  }
  ctx._surfaces[id] = out;
  return out;
}

function makeKitchenBayTexture() {
  return stationCanvas(512, 448, (g, W, H) => {
    const rand = mulberry32(8383);
    // Warm plaster: amber light at the top falling to sooty sienna behind the stove.
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#9a623c'); bg.addColorStop(0.42, '#7d4830'); bg.addColorStop(1, '#472720');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 700; i += 1) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,214,160,0.10)' : 'rgba(30,14,10,0.15)';
      g.fillRect(rand() * W, rand() * H, 2 + rand() * 5, 1 + rand() * 3);
    }
    // Painted tile backsplash: hand-laid cream, teal and ochre squares with
    // wandering joints, a few missing, soot-darkened toward the stove.
    const tileTop = 142, rows = 5, cols = 9, tw = W / cols, th = (H - tileTop - 6) / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (rand() < 0.055) continue;
        const x = c * tw + 3 + (rand() - 0.5) * 4, y = tileTop + r * th + 3 + (rand() - 0.5) * 4;
        const w = tw - 6 + (rand() - 0.5) * 3, h = th - 6 + (rand() - 0.5) * 3;
        const roll = rand();
        g.fillStyle = roll < 0.6 ? `hsl(${35 + rand() * 11}, ${42 + rand() * 16}%, ${60 + rand() * 13}%)`
          : roll < 0.85 ? `hsl(${176 + rand() * 16}, ${28 + rand() * 14}%, ${40 + rand() * 10}%)`
            : `hsl(${28 + rand() * 9}, ${50 + rand() * 12}%, ${48 + rand() * 9}%)`;
        roundRectPath(g, x, y, w, h, 5); g.fill();
        g.fillStyle = 'rgba(255,240,214,0.24)'; g.fillRect(x + 4, y + 3, w - 8, 2.4);
        g.fillStyle = 'rgba(40,20,16,0.24)'; g.fillRect(x + 3, y + h - 4, w - 6, 3);
        g.fillStyle = `rgba(36,20,14,${(0.07 + r * 0.055).toFixed(3)})`; g.fillRect(x, y, w, h);
        if (rand() < 0.3) { g.fillStyle = 'rgba(255,236,204,0.18)'; g.beginPath(); g.arc(x + 6 + rand() * (w - 12), y + 6 + rand() * (h - 12), 3 + rand() * 4, 0, TAU); g.fill(); }
      }
    }
    // Cream plaster band above the tiles with a copper pot rail shadow and
    // two painted herb sprigs.
    g.fillStyle = 'rgba(238,208,166,0.2)'; g.fillRect(0, 22, W, 98);
    const sprig = (sx, sy, dir) => {
      g.strokeStyle = 'rgba(78,112,72,0.85)'; g.lineWidth = 3.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(sx, sy + 22); g.quadraticCurveTo(sx + dir * 8, sy, sx + dir * 4, sy - 20); g.stroke();
      g.fillStyle = 'rgba(120,150,88,0.85)';
      for (let k = 0; k < 5; k += 1) {
        g.beginPath(); g.ellipse(sx + dir * (4 + k * 2) + (k % 2 ? 9 : -9), sy + 16 - k * 9, 8, 3.4, (k % 2 ? 0.6 : -0.6) + dir * 0.2, 0, TAU); g.fill();
      }
    };
    sprig(118, 68, 1); sprig(392, 64, -1);
    // Warm lamp wash spilling down from the hidden strip under the head beam.
    const wash = g.createRadialGradient(W * 0.5, 26, 10, W * 0.5, 70, W * 0.64);
    wash.addColorStop(0, 'rgba(255,198,112,0.56)'); wash.addColorStop(0.5, 'rgba(255,162,82,0.2)'); wash.addColorStop(1, 'rgba(255,150,70,0)');
    g.fillStyle = wash; g.fillRect(0, 0, W, H);
    const top = g.createLinearGradient(0, 0, 0, 32);
    top.addColorStop(0, 'rgba(18,9,8,0.8)'); top.addColorStop(1, 'rgba(18,9,8,0)');
    g.fillStyle = top; g.fillRect(0, 0, W, 32);
    const bot = g.createLinearGradient(0, H - 64, 0, H);
    bot.addColorStop(0, 'rgba(14,8,8,0)'); bot.addColorStop(1, 'rgba(14,8,8,0.62)');
    g.fillStyle = bot; g.fillRect(0, H - 64, W, 64);
  });
}

function makeGinghamTexture() {
  return stationCanvas(64, 64, (g, W, H) => {
    g.fillStyle = '#f2e2c0'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i += 1) {
      g.fillStyle = 'rgba(194,82,58,0.55)';
      g.fillRect(i * 16 + 2, 0, 7, H);
      g.fillRect(0, i * 16 + 2, W, 7);
      g.fillStyle = 'rgba(116,38,28,0.5)';
      g.fillRect(i * 16 + 2, 0, 2, H);
      g.fillRect(0, i * 16 + 2, W, 2);
    }
  }, { repeat: [2, 2] });
}

function makeBedSignTexture() {
  return stationCanvas(320, 128, (g, W, H) => {
    const rand = mulberry32(9911);
    g.fillStyle = '#d8a368'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 110; i += 1) {
      g.fillStyle = rand() < 0.5 ? 'rgba(255,226,178,0.22)' : 'rgba(84,46,28,0.18)';
      g.fillRect(rand() * W, rand() * H, 14 + rand() * 46, 1 + rand() * 1.6);
    }
    g.fillStyle = 'rgba(70,40,26,0.4)'; g.fillRect(0, H * 0.5 - 1.5, W, 3);
    g.strokeStyle = 'rgba(84,46,28,0.62)'; g.lineWidth = 6; g.lineJoin = 'round';
    roundRectPath(g, 6, 6, W - 12, H - 12, 12); g.stroke();
    // twin-lobed sprout at the left, then the words in a hand-lettered brush face
    g.fillStyle = '#c4503a';
    g.beginPath(); g.ellipse(40, H / 2, 11, 15, -0.5, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(60, H / 2, 11, 15, 0.5, 0, TAU); g.fill();
    g.fillStyle = '#f8ebc8'; g.beginPath(); g.arc(50, H / 2 + 1, 4.4, 0, TAU); g.fill();
    g.fillStyle = '#7a2e1c'; g.fillRect(50, H / 2 + 4, 4, 26);
    g.save();
    g.translate(W / 2 + 30, H / 2 + 2); g.rotate(-0.03);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 40px "Kalam", cursive';
    g.fillStyle = 'rgba(255,240,210,0.6)'; g.fillText('Starter beds', 3, 4);
    g.fillStyle = '#27314f'; g.fillText('Starter beds', 0, 0);
    g.restore();
  });
}

// Open kitchen bay on the kettle house front: dark timber surround, a warm
// tiled back wall (canvas, softly lamp-lit, never a blank slab), shelves of
// jars, tins and plates, a brass pot rail hung with copper ladle and pans, a
// dried herb bunch and a tied gingham curtain. The stove and copper kettle
// stay in front as before.
function addKitchenBay(ctx, kettle, face) {
  const m = ctx.materials;
  const g = ctx.group('Kitchen bay', 0, 0, 0, kettle);
  const cx = -1.55, x0 = -2.55, x1 = -0.55, y0 = 0.88, y1 = 2.72;
  // Dark timber surround: jambs, head beam, sill board and little knee braces.
  ctx.box(0.14, 1.96, 0.24, m.woodDark, x0 - 0.02, 1.82, face + 0.08, { parent: g });
  ctx.box(0.14, 1.96, 0.24, m.woodDark, x1 + 0.02, 1.82, face + 0.08, { parent: g });
  ctx.box(2.36, 0.16, 0.3, m.woodDark, cx, y1 + 0.08, face + 0.1, { parent: g });
  ctx.box(2.1, 0.09, 0.12, m.wood, cx, y1 + 0.185, face + 0.17, { parent: g });
  ctx.box(2.2, 0.08, 0.38, m.wood, cx, y0 - 0.04, face + 0.17, { parent: g });
  for (const sx of [-1, 1]) ctx.box(0.1, 0.36, 0.18, m.wood, cx + sx * 0.98, y1 - 0.2, face + 0.17, { parent: g, rot: [0, 0, sx * 0.55] });
  // Back wall: warm plaster, tiled backsplash and a soft lamp wash.
  const bayTex = makeKitchenBayTexture();
  const bayMat = new THREE.MeshStandardMaterial({
    name: 'Kitchen bay back wall', map: bayTex ?? null, color: bayTex ? 0xffffff : 0xb26c42,
    roughness: 0.88, metalness: 0, emissive: 0xff9a46, emissiveIntensity: bayTex ? 0.3 : 0.42, emissiveMap: bayTex ?? null,
  });
  ctx.plane(1.9, 1.72, bayMat, cx, 1.79, face + 0.035, { parent: g, cast: false, receive: false });
  // Hidden warm strip under the head beam.
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffd08a });
  ctx.box(1.78, 0.028, 0.04, stripMat, cx, y1 - 0.07, face + 0.2, { parent: g, cast: false });
  // Brass pot rail mounted just proud of the bay with two little brackets.
  // Everything hanging from it sits in front of the shelf board (z 1.65..)
  // so the copperware never intersects the jars behind it.
  ctx.cyl(0.016, 0.016, 1.76, m.brass, cx, 2.56, face + 0.26, { parent: g, rot: [0, 0, Math.PI / 2], seg: 5, cast: false });
  for (const hx of [-2.4, -0.7]) ctx.box(0.035, 0.035, 0.16, m.brass, hx, 2.56, face + 0.19, { parent: g, cast: false });
  for (const hx of [-2.36, -1.55, -0.74]) ctx.torus(0.03, 0.01, m.brass, hx, 2.545, face + 0.26, { parent: g, rot: [0, 0, Math.PI], arc: Math.PI, cast: false });
  // Hanging copperware: ladle, frying pan, herb bundle, small pan, skimmer.
  ctx.cyl(0.014, 0.014, 0.27, m.copper, -2.26, 2.42, face + 0.27, { parent: g, seg: 6, cast: false });
  ctx.sphere(0.078, m.copper, -2.26, 2.25, face + 0.29, { parent: g, scale: [1.0, 0.74, 0.86], seg: 9 });
  ctx.torus(0.03, 0.011, m.brass, -2.26, 2.55, face + 0.27, { parent: g, arc: Math.PI, cast: false });
  ctx.box(0.03, 0.17, 0.022, m.iron, -2.02, 2.48, face + 0.27, { parent: g, cast: false });
  ctx.cyl(0.108, 0.098, 0.034, m.copper, -2.02, 2.35, face + 0.28, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12 });
  ctx.cyl(0.05, 0.05, 0.02, m.brass, -2.02, 2.35, face + 0.3, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 8, cast: false });
  // Dried herbs: a paper-wrapped bunch hung upside down with twine.
  ctx.cyl(0.012, 0.012, 0.1, m.brass, -1.78, 2.52, face + 0.27, { parent: g, seg: 5, cast: false });
  ctx.cone(0.082, 0.26, m.leafGold, -1.78, 2.39, face + 0.27, { parent: g, seg: 6, rot: [Math.PI, 0, 0.05], cast: false });
  ctx.cyl(0.06, 0.044, 0.1, m.clothCream, -1.78, 2.48, face + 0.27, { parent: g, seg: 7, cast: false });
  for (const [lx2, drop] of [[-0.08, 0.08], [0.07, 0.1]]) ctx.leaf(-1.78 + lx2, 2.33 - drop, face + 0.28, m.leafGold, 0.3, [2.6, lx2 * 12, 0.4], g);
  // Second small copper pan and a skimmer, right of centre above the kettle.
  ctx.box(0.028, 0.16, 0.02, m.iron, -1.32, 2.48, face + 0.27, { parent: g, cast: false });
  ctx.cyl(0.092, 0.084, 0.03, m.copper, -1.32, 2.36, face + 0.28, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 12 });
  ctx.cyl(0.013, 0.013, 0.22, m.brass, -1.06, 2.46, face + 0.27, { parent: g, seg: 6, cast: false });
  ctx.torus(0.052, 0.014, m.brass, -1.06, 2.33, face + 0.28, { parent: g, rot: [0.3, 0, 0], arc: Math.PI * 1.3, seg: 10 });
  // Shelf board across the right three-quarters of the bay (clear of the
  // gingham curtain) on chunky brackets.
  ctx.box(1.4, 0.055, 0.24, m.wood, -1.4, 2.0, face + 0.16, { parent: g });
  for (const bx of [-2.0, -1.4, -0.78]) ctx.box(0.07, 0.16, 0.18, m.woodDark, bx, 1.92, face + 0.14, { parent: g });
  // Shelf dressing: jars, tins, a plate stack, a crock of spoons and a herb pot.
  const jar = (jx, h, mat, r = 0.065) => {
    ctx.cyl(r, r * 1.12, h, mat, jx, 2.03 + h / 2, face + 0.16, { parent: g, seg: 9 });
    ctx.cyl(r * 0.82, r * 0.82, 0.035, m.woodDark, jx, 2.03 + h + 0.015, face + 0.16, { parent: g, seg: 9, cast: false });
  };
  jar(-1.98, 0.19, m.ceramic, 0.06); jar(-1.83, 0.13, m.copper, 0.066); jar(-1.68, 0.18, m.terracotta, 0.056);
  ctx.cyl(0.055, 0.055, 0.16, m.brass, -1.53, 2.11, face + 0.16, { parent: g, seg: 10 });
  ctx.cyl(0.058, 0.058, 0.022, m.woodDark, -1.53, 2.2, face + 0.16, { parent: g, seg: 10, cast: false });
  for (let i = 0; i < 4; i += 1) ctx.cyl(0.105 - i * 0.008, 0.105 - i * 0.008, 0.02, i % 2 ? m.shell : m.ceramic, -1.31, 2.04 + i * 0.021, face + 0.16, { parent: g, seg: 12, cast: false });
  ctx.cyl(0.075, 0.066, 0.15, m.ceramic, -1.08, 2.105, face + 0.16, { parent: g, seg: 9 });
  ctx.cyl(0.012, 0.012, 0.18, m.wood, -1.04, 2.24, face + 0.17, { parent: g, rot: [0, 0, -0.35], seg: 5, cast: false });
  ctx.cyl(0.056, 0.056, 0.1, m.terracotta, -0.88, 2.08, face + 0.16, { parent: g, seg: 8 });
  for (let i = 0; i < 3; i += 1) ctx.leaf(-0.88 + (i - 1) * 0.05, 2.13 + i * 0.01, face + 0.17, i === 1 ? m.leafGold : m.leaf, 0.3, [0.4, i * 2.1, (i - 1) * 0.6], g);
  ctx.cyl(0.045, 0.056, 0.15, m.shell, -0.74, 2.105, face + 0.16, { parent: g, seg: 8 });
  // Tied-back gingham curtain on the left jamb, gathered with a cloth band.
  const ginghamTex = makeGinghamTexture();
  const ginghamMat = ginghamTex
    ? new THREE.MeshStandardMaterial({ name: 'Kitchen gingham', map: ginghamTex, roughness: 0.92, side: THREE.DoubleSide })
    : m.cloth;
  for (let i = 0; i < 4; i += 1) {
    ctx.box(0.085, 1.04 - (i % 2) * 0.05, 0.035, ginghamMat, -2.45 + i * 0.07, 2.1, face + 0.17 + (i % 2) * 0.012, { parent: g, rot: [0, 0.12 * (i - 1.5), 0.025 * (i - 1.5)], cast: false });
    ctx.box(0.08, 0.52, 0.035, ginghamMat, -2.42 + i * 0.085, 1.56, face + 0.19 + (i % 2) * 0.015, { parent: g, rot: [0, 0.16 * (i - 1.5), -0.16 * (i - 1.5)], cast: false });
  }
  ctx.box(0.3, 0.06, 0.09, m.cloth, -2.33, 1.84, face + 0.19, { parent: g, cast: false });
  // A folded tea towel over the sill's right end and a little crock beside it.
  ctx.box(0.28, 0.028, 0.24, ginghamMat, -0.78, 0.895, face + 0.22, { parent: g, rot: [0.02, 0.04, 0], cast: false });
  ctx.box(0.26, 0.17, 0.025, ginghamMat, -0.78, 0.8, face + 0.37, { parent: g, rot: [0.06, 0.04, 0], cast: false });
  ctx.cyl(0.085, 0.095, 0.17, m.copper, -2.38, 0.96, face + 0.2, { parent: g, seg: 10 });
  ctx.sphere(0.09, m.copper, -2.38, 1.045, face + 0.2, { parent: g, scale: [1.0, 0.42, 1.0], seg: 10 });
  return g;
}

// Window boxes hung on iron brackets clearly BELOW both kettle-house windows
// (authored in the kettle group, world x = local x - 8.2, world y = local y
// + 0.48). The rim tops out at world y 1.89, just under the stone sills at
// 1.895, so no planter ever overlaps a window frame or pane.
function addPlanterSillBoxes(ctx, windows, parent) {
  const m = ctx.materials;
  const g = ctx.group('Window boxes', 0, 0, 0, parent);
  for (const [wx, cool] of windows) {
    const wz = 1.6, wy = 1.19;
    ctx.box(1.46, 0.28, 0.44, m.terracotta, wx, wy, wz, { parent: g });
    ctx.box(1.34, 0.05, 0.34, m.soil, wx, wy + 0.14, wz, { parent: g, cast: false });
    for (const lz of [-0.2, 0.2]) ctx.box(1.52, 0.06, 0.07, m.woodDark, wx, wy + 0.19, wz + lz, { parent: g, cast: false });
    for (const lx of [-0.73, 0.73]) ctx.box(0.06, 0.06, 0.44, m.woodDark, wx + lx, wy + 0.19, wz, { parent: g, cast: false });
    // iron brackets: a wall strap and a diagonal strut under each end
    for (const lx of [-0.52, 0.52]) {
      ctx.box(0.07, 0.08, 0.36, m.iron, wx + lx, wy - 0.15, wz - 0.05, { parent: g, cast: false });
      ctx.box(0.055, 0.055, 0.44, m.iron, wx + lx, wy - 0.27, wz - 0.04, { parent: g, rot: [0.74, 0, 0], cast: false });
    }
    for (let i = 0; i < 5; i++) {
      ctx.plant(wx - 0.52 + i * 0.26, wy + 0.165, wz + 0.01, i % 2 ? 'hinge' : 'fern', { parent: g, growth: 0.36, scale: 0.56, seed: i + (cool ? 40 : 20) });
    }
  }
  return g;
}

// Kettle house exterior: shingled roof with clay ridge caps and barge boards,
// eaves gutters + downspouts, brick gable infill with an attic vent, corner
// quoins, stone sills and lintels, a finished chimney with clay pots, an eave
// shadow, moss cushions and climbing ivy. Everything lives in the 'Kettle
// room' group so it ghosts together with the house when it hides Purl.
function addKettleHouseDetails(ctx, kettle, face) {
  const m = ctx.materials;
  const dk = ctx.group('Kettle house detail', 0, 0, 0, kettle);
  const roofTrim = new THREE.MeshStandardMaterial({ name: 'Kettle roof trim', color: 0x9a5642, roughness: 0.86, metalness: 0.02, map: makeRustedIronTexture(3885) });
  const darkMat = new THREE.MeshStandardMaterial({ name: 'Kettle attic dark', color: 0x1c161c, roughness: 0.9 });
  // --- Roof: ridge caps, finials, gable barge boards, moss, weather marks ---
  for (let i = 0; i < 9; i += 1) {
    const z = -1.6 + i * 0.4;
    ctx.cyl(0.105 + (i % 2) * 0.012, 0.115, 0.37, roofTrim, 0.0, 4.8, z, { parent: dk, rot: [Math.PI / 2, 0, 0], seg: 8 });
  }
  for (const sz of [-1, 1]) {
    ctx.sphere(0.1, m.brass, 0, 4.87, sz * 1.77, { parent: dk, seg: 8 });
    ctx.cone(0.06, 0.2, m.brass, 0, 5.01, sz * 1.77, { parent: dk, seg: 6 });
  }
  // Barge boards along the front/back gable edges (the roof rises to x 0).
  const slope = Math.atan2(1.35, 4.05);
  for (const sz of [1.74, -1.74]) {
    for (const sx of [-1, 1]) {
      ctx.box(4.36, 0.125, 0.075, m.woodDark, sx * 2.04, 4.095, sz, { parent: dk, rot: [0, 0, sx * slope] });
    }
  }
  // Gable infill + round attic vent.
  {
    const shp = new THREE.Shape();
    shp.moveTo(-3.82, 3.28); shp.lineTo(3.82, 3.28); shp.lineTo(0, 4.62); shp.closePath();
    const geo = new THREE.ExtrudeGeometry(shp, { depth: 0.24, bevelEnabled: false });
    ctx.mesh(geo, m.brickDark, 0, 0, 1.16, { parent: dk });
    ctx.mesh(geo, m.brickDark, 0, 0, -1.4, { parent: dk });
  }
  ctx.torus(0.28, 0.06, m.wood, 0, 3.86, face + 0.02, { parent: dk, arc: TAU, seg: 16 });
  ctx.circle(0.25, darkMat, 0, 3.86, face + 0.03, { parent: dk, seg: 14 });
  ctx.box(0.5, 0.045, 0.06, m.wood, 0, 3.86, face + 0.05, { parent: dk, cast: false });
  ctx.box(0.045, 0.5, 0.06, m.wood, 0, 3.86, face + 0.05, { parent: dk, cast: false });
  // Thin moss pads hugging the damp lowest courses by the eaves.
  for (const [mx, mz, ms] of [[-3.82, 1.1, 0.2], [-4.02, -0.15, 0.24], [-3.55, -0.95, 0.18], [-4.05, 0.55, 0.17], [3.86, -1.0, 0.2], [4.02, 0.3, 0.17], [3.7, 1.25, 0.16]]) {
    const y = 4.785 - 0.3333 * Math.abs(mx);
    ctx.sphere(ms, m.moss, mx, y + 0.012, mz, { parent: dk, scale: [1.25, 0.2, 0.95], seg: 8, cast: false });
  }
  // --- Eaves: gutters, elbows and downspouts on both sides. The pipes hug
  // the wall corners (inside the padded front-wall keep-out) and are marked
  // noBlocker so they never add padded auto-collider boxes in the walk lane. ---
  for (const sx of [-1, 1]) {
    ctx.cyl(0.085, 0.085, 3.5, m.iron, sx * 4.14, 3.4, 0, { parent: dk, rot: [Math.PI / 2, 0, 0], seg: 8, noBlocker: true });
    for (const gz of [-1.2, 0, 1.2]) ctx.box(0.16, 0.06, 0.09, m.iron, sx * 4.04, 3.47, gz, { parent: dk, cast: false, noBlocker: true });
    ctx.sphere(0.088, m.iron, sx * 3.96, 3.33, 1.62, { parent: dk, seg: 8, noBlocker: true });
    ctx.cyl(0.05, 0.05, 3.26, m.iron, sx * 3.84, 1.69, 1.62, { parent: dk, seg: 7, noBlocker: true });
    for (const by of [0.9, 2.2]) ctx.box(0.17, 0.06, 0.15, m.iron, sx * 3.84, by, 1.62, { parent: dk, cast: false, noBlocker: true });
    ctx.box(0.09, 0.1, 0.22, m.iron, sx * 3.84, 0.075, 1.71, { parent: dk, rot: [0.35, 0, 0], noBlocker: true });
  }
  // --- Walls: quoins at both front corners, sills and lintels ---
  const quoinW = [0.44, 0.3, 0.42, 0.3, 0.44, 0.3, 0.42];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < quoinW.length; i += 1) {
      // The west window sits close to its corner, so that side's quoins stay
      // slim and never touch the frame; the east corner takes the full blocks.
      const qw = quoinW[i] * (sx < 0 ? 0.68 : 1);
      const qy = 0.38 + i * 0.38;
      ctx.box(qw, 0.31, 0.1, i % 3 === 1 ? m.stoneDark : m.stonePale, sx * (3.8 - qw / 2 + 0.035), qy, face + 0.045, { parent: dk, rot: [0, 0, (i % 2 ? 0.012 : -0.01)], noBlocker: true });
    }
  }
  for (const wx of [-3.15, 2.9]) {
    // stone sill with a little overhang and two corbels
    ctx.box(0.98, 0.08, 0.28, m.stonePale, wx, 1.455, face + 0.07, { parent: dk });
    for (const ex of [-0.34, 0.34]) ctx.box(0.09, 0.12, 0.16, m.stoneDark, wx + ex, 1.36, face + 0.06, { parent: dk });
    // brick lintel with a pale keystone
    ctx.box(0.92, 0.15, 0.13, m.brick, wx, 2.385, face + 0.045, { parent: dk });
    ctx.box(0.16, 0.2, 0.15, m.stonePale, wx, 2.39, face + 0.065, { parent: dk });
  }
  // Brick string course under the eaves + a soft damp shadow just below it.
  ctx.box(7.62, 0.09, 0.07, m.brick, 0, 3.02, face + 0.03, { parent: dk, cast: false });
  const dampMat = new THREE.MeshBasicMaterial({ color: 0x221822, transparent: true, opacity: 0.2, depthWrite: false });
  ctx.box(7.56, 0.26, 0.02, dampMat, 0, 3.19, face + 0.012, { parent: dk, cast: false });
  // --- Chimney: corbel, mortar courses, twin clay pots, moss ---
  ctx.box(0.7, 0.1, 0.7, m.stoneDark, 2.128, 4.74, -0.448, { parent: dk });
  for (const my of [3.72, 4.08, 4.44]) ctx.box(0.6, 0.028, 0.6, m.stoneDark, 2.128, my, -0.448, { parent: dk, cast: false });
  ctx.cyl(0.14, 0.185, 0.34, m.terracotta, 2.06, 5.09, -0.448, { parent: dk, seg: 9 });
  ctx.torus(0.15, 0.035, m.terracotta, 2.06, 5.27, -0.448, { parent: dk, rot: [Math.PI / 2, 0, 0], seg: 10 });
  ctx.cyl(0.09, 0.12, 0.25, m.terracotta, 2.27, 5.045, -0.39, { parent: dk, seg: 8 });
  ctx.sphere(0.15, m.moss, 2.34, 4.62, -0.2, { parent: dk, scale: [1.0, 0.4, 1.0], seg: 8, cast: false });
  // --- Climbing ivy on both front corners, with a few loose tendrils ---
  const vine = (pts, leaves) => {
    ctx.tube(pts, 0.028, m.moss, { parent: dk, segments: 16, radial: 5, cast: false, noBlocker: true });
    for (let i = 0; i < leaves; i += 1) {
      const t = 0.12 + (i / Math.max(1, leaves - 1)) * 0.82;
      const seg = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
      const lt = t * (pts.length - 1) - seg;
      const px2 = pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * lt + ((i % 2) ? 0.11 : -0.13);
      const py2 = pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * lt;
      ctx.leaf(px2, py2, face + 0.1, i % 3 === 0 ? m.leafViolet : m.leaf, 0.44 + (i % 3) * 0.07, [0.15, i * 1.3, (i % 2 ? 0.95 : -0.85)], dk);
    }
  };
  vine([[-3.72, 0.02, face + 0.07], [-3.56, 0.85, face + 0.09], [-3.69, 1.7, face + 0.08], [-3.5, 2.55, face + 0.09], [-3.63, 3.05, face + 0.07]], 10);
  vine([[3.7, 0.02, face + 0.07], [3.56, 0.78, face + 0.09], [3.68, 1.55, face + 0.08], [3.53, 2.4, face + 0.09], [3.62, 3.0, face + 0.07]], 9);
  vine([[-2.66, 0.02, face + 0.07], [-2.62, 0.6, face + 0.09], [-2.7, 1.2, face + 0.08]], 4);
  // Moss cushions along the foot of the front wall.
  for (const [mx, ms] of [[-3.35, 0.24], [-2.3, 0.2], [-0.2, 0.22], [2.2, 0.2], [3.3, 0.26]]) {
    ctx.sphere(ms, m.moss, mx, 0.05, face + 0.08, { parent: dk, scale: [1.4, 0.4, 0.9], seg: 8, cast: false });
  }
  return dk;
}

// Organic railway: a wandering gravel ballast ribbon (no ruler-straight
// strip), uneven hand-laid sleepers, gently waving rust-brown rails whose far
// ends wander off true, and weeds growing up between the timbers.
function addRailwayOrganic(ctx) {
  const m = ctx.materials;
  const g = ctx.group('Embankment and railway', 0, 0, 0);
  g.userData.noBlocker = true;
  // Embankment slab: exactly one loop tile wide (x -19..24) so the echo repeats
  // it seamlessly. Topped with a seamless meadow tile instead of the old
  // stretched moss box that shimmered under the rails.
  const meadowTex = makeMeadowFloorTexture();
  const meadowMat = meadowTex
    ? new THREE.MeshStandardMaterial({ name: 'Embankment meadow', map: meadowTex, roughness: 0.96, metalness: 0, color: 0xd8e2cc })
    : m.moss;
  if (meadowTex) meadowTex.repeat.set(7.2, 1.0);
  ctx.box(TILE.width, 0.48, 5.2, meadowMat, TILE.centerX, -0.08, -3.2, { parent: g });
  const halfWidth = (x) => 0.5 + 0.11 * Math.sin(x * 0.63 + 0.4) + 0.075 * Math.sin(x * 1.83 + 1.7) + 0.05 * Math.sin(x * 3.1 + 0.2);
  const centerZ = (x) => -3.1 + 0.075 * Math.sin(x * 0.47 + 0.9) + 0.04 * Math.sin(x * 1.21);
  // Wavy ballast ribbon, also one tile wide, floating a clear 8 cm over the
  // meadow with a polygon offset so the two never trade depth samples.
  const ballastGeo = new THREE.PlaneGeometry(TILE.width, 1, 56, 1);
  {
    const pos = ballastGeo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const X = pos.getX(i) + TILE.centerX;
      const side = Math.sign(pos.getY(i)) || 1;
      pos.setY(i, -(centerZ(X) + side * halfWidth(X)));
    }
    ballastGeo.computeVertexNormals();
  }
  const gravelTex = makeGravelTexture();
  if (gravelTex) gravelTex.repeat.set(7.1, 1);
  const gravelMat = gravelTex
    ? new THREE.MeshStandardMaterial({ name: 'Old track ballast', map: gravelTex, roughness: 0.96, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    : m.stoneDark;
  ctx.mesh(ballastGeo, gravelMat, TILE.centerX, 0.243, 0, { parent: g, rot: [-Math.PI / 2, 0, 0], cast: false });
  const tileX = (u) => TILE.minX + 0.4 + u * (TILE.width - 0.8);
  // Loose ballast stones along both ragged edges.
  {
    const n = 68;
    const stoneGeo = new THREE.IcosahedronGeometry(1, 0);
    const stoneMat = new THREE.MeshStandardMaterial({ name: 'Ballast edge stones', color: 0xffffff, roughness: 0.95, flatShading: true });
    const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, n);
    stones.castShadow = false; stones.receiveShadow = true;
    stones.userData.noBlocker = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < n; i += 1) {
      const x = tileX(i / (n - 1)) + (ctx.rand() - 0.5) * 0.5;
      const side = i % 2 ? 1 : -1;
      const z = centerZ(x) + side * (halfWidth(x) + 0.02 + ctx.rand() * 0.2);
      const s = 0.055 + ctx.rand() * 0.095;
      dummy.position.set(x, 0.2 + s * 0.35, z);
      dummy.rotation.set(ctx.rand() * 0.6, ctx.rand() * TAU, ctx.rand() * 0.5);
      dummy.scale.set(s * (1.1 + ctx.rand() * 0.5), s * (0.5 + ctx.rand() * 0.3), s * (0.9 + ctx.rand() * 0.4));
      dummy.updateMatrix();
      stones.setMatrixAt(i, dummy.matrix);
      const tone = ctx.rand();
      col.setHSL(tone < 0.22 ? 0.05 : tone < 0.4 ? 0.2 : 0.7, tone < 0.5 ? 0.26 : 0.08, 0.15 + ctx.rand() * 0.11);
      stones.setColorAt(i, col);
    }
    stones.instanceMatrix.needsUpdate = true;
    if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
    g.add(stones);
  }
  // Sleepers: uneven spacing, length, width, height and angle, four timber tones.
  const sleeperTones = [m.woodDark, m.wood, (() => { const c = m.woodDark.clone(); c.name = 'Mossy sleeper'; c.color.set(0x8aa07c); return c; })(), (() => { const c = m.wood.clone(); c.name = 'Greyed sleeper'; c.color.set(0xa8a2b4); return c; })()];
  {
    const buckets = [[], [], [], []];
    let sx = TILE.minX + 0.35;
    let guard = 0;
    while (sx < TILE.maxX - 0.3 && guard++ < 120) {
      const X = sx + (ctx.rand() - 0.5) * 0.14;
      const len = 2.02 + ctx.rand() * 0.48;
      const h = 0.07 + ctx.rand() * 0.035;
      const w = 0.15 + ctx.rand() * 0.08;
      const rotY = (ctx.rand() - 0.5) * 0.11 + Math.sin(X * 0.37) * 0.035;
      const zc = centerZ(X) + (ctx.rand() - 0.5) * 0.12;
      const roll = ctx.rand();
      buckets[roll < 0.16 ? 2 : roll < 0.36 ? 3 : roll < 0.68 ? 0 : 1].push({ X, zc, len, h, w, rotY, tilt: (ctx.rand() - 0.5) * 0.05 });
      sx += 1.18 + ctx.rand() * 0.36;
    }
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let bi = 0; bi < 4; bi += 1) {
      const list = buckets[bi];
      if (!list.length) continue;
      const inst = new THREE.InstancedMesh(boxGeo, sleeperTones[bi], list.length);
      inst.castShadow = false; inst.receiveShadow = true;
      inst.userData.noBlocker = true;
      const dummy = new THREE.Object3D();
      list.forEach((sp, i) => {
        dummy.position.set(sp.X, 0.245 + sp.h / 2, sp.zc);
        dummy.rotation.set(sp.tilt, sp.rotY, sp.tilt * 0.6);
        dummy.scale.set(sp.w, sp.h, sp.len);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      g.add(inst);
    }
  }
  // Rails: gently waving, rust-brown, with both far ends lifting and wandering.
  const railMat = new THREE.MeshStandardMaterial({ name: 'Rusty rail iron', color: 0x7c4c3a, roughness: 0.58, metalness: 0.46, map: makeRustedIronTexture(4085) });
  // The rails run exactly one loop tile (x -19..24) with the same waving
  // height at both ends, so the echo copy picks up where the last one stops
  // instead of bending apart at the seam.
  const railPath = (zOff, phase) => {
    const pts = [];
    for (let i = 0; i <= 26; i += 1) {
      const x = TILE.minX + (i / 26) * TILE.width;
      const z = centerZ(x) + zOff + Math.sin(x * 0.21 + phase) * 0.045 + Math.sin(x * 0.07 + phase * 2) * 0.05;
      pts.push([x, 0.354, z]);
    }
    return pts;
  };
  const bent = ctx.tube(railPath(0.72, 1.3), 0.044, railMat, { parent: g, segments: 72, radial: 6, cast: true });
  ctx.tube(railPath(-0.72, -0.6), 0.044, railMat, { parent: g, segments: 72, radial: 6, cast: true });
  // A few rust-bright worn caps along the rails catch the sky.
  const crownMat = new THREE.MeshStandardMaterial({ name: 'Rail worn crown', color: 0xb98a6a, roughness: 0.34, metalness: 0.7, map: makeRustedIronTexture(4101) });
  for (const [cx0, len, zOff, phase] of [[-17, 5, 0.72, 1.3], [-3, 6, 0.72, 1.3], [11, 5, 0.72, 1.3], [-11, 5, -0.72, -0.6], [6, 6, -0.72, -0.6], [18, 4, -0.72, -0.6]]) {
    const pts = [];
    for (let i = 0; i <= 4; i += 1) {
      const x = cx0 + (i / 4) * len;
      pts.push([x, 0.354 + 0.041 + Math.sin(x * 0.21 + phase) * 0.004, centerZ(x) + zOff + Math.sin(x * 0.21 + phase) * 0.045 + Math.sin(x * 0.07 + phase * 2) * 0.05]);
    }
    ctx.tube(pts, 0.014, crownMat, { parent: g, segments: 10, radial: 5, cast: false });
  }
  // Weeds and grass between the sleepers, with little moss cushions.
  ctx.scatterGrass({ minX: TILE.minX + 0.8, maxX: TILE.maxX - 0.8, minZ: -3.78, maxZ: -2.42 }, 130, [m.moss, m.leaf, m.leafGold], {
    parent: g, y: 0.252, minScale: 0.24, maxScale: 0.62,
  });
  for (let i = 0; i < 14; i += 1) {
    const x = TILE.minX + 1 + ctx.rand() * (TILE.width - 2);
    const z = centerZ(x) + (i % 2 ? 1 : -1) * (0.45 + ctx.rand() * 0.25);
    ctx.sphere(0.16 + ctx.rand() * 0.12, i % 3 ? m.moss : m.leaf, x, 0.255, z, { parent: g, scale: [1.4 + ctx.rand() * 0.5, 0.36, 0.9], seg: 7, cast: false });
  }
  return bent;
}

// Prairie fringe along the embankment: mossy clumps on the meadow side, low
// clumps and blades spilling OVER the pale kerb onto the platform edge, and
// tall reeds and dark bushes breaking the far (north) bank silhouette so
// neither side reads as a ruler line.
function addEmbankmentFringe(ctx) {
  const m = ctx.materials;
  const g = ctx.group('Embankment fringe', 0, 0, 0);
  g.userData.noBlocker = true;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const clumps = [];
  // Near side: meadow clumps creeping toward the track.
  for (let i = 0; i < 104; i += 1) {
    const x = TILE.minX + 0.4 + (i / 103) * (TILE.width - 0.8) + (ctx.rand() - 0.5) * 0.5;
    const reach = ctx.rand() * ctx.rand();
    const s = 0.3 + ctx.rand() * 0.42;
    clumps.push({ x, y: 0.15 + s * 0.12, z: -0.56 - reach * 1.12, sx: s * (1.15 + ctx.rand() * 0.9), sy: s * (0.42 + ctx.rand() * 0.34), sz: s * (0.85 + ctx.rand() * 0.7), h: 0.22 + ctx.rand() * 0.07, l: 0.22 + ctx.rand() * 0.1 });
  }
  // Spill-over clumps sitting on the kerb and draping onto the cream edge band.
  for (let i = 0; i < 88; i += 1) {
    const x = -18.6 + (i / 87) * 42.2 + (ctx.rand() - 0.5) * 0.5;
    if (Math.abs(x - 0.2) < 0.5 || Math.abs(x + 1.6) < 0.6) continue;   // keep the name-sign feet clear
    const over = ctx.rand() < 0.55;
    const z = over ? -0.95 + ctx.rand() * 0.14 : -0.84 + ctx.rand() * 0.2;
    const s = 0.16 + ctx.rand() * 0.26;
    clumps.push({ x, y: over ? 0.635 + ctx.rand() * 0.03 : 0.585 + ctx.rand() * 0.02, z, sx: s * (1.25 + ctx.rand() * 0.9), sy: s * (0.3 + ctx.rand() * 0.22), sz: s * (0.8 + ctx.rand() * 0.65), h: 0.24 + ctx.rand() * 0.06, l: 0.23 + ctx.rand() * 0.09 });
  }
  // Far bank: low dark clumps plus a few low bushes that break the skyline.
  for (let i = 0; i < 110; i += 1) {
    const x = TILE.minX + 0.4 + (i / 109) * (TILE.width - 0.8) + (ctx.rand() - 0.5) * 0.5;
    const bush = ctx.rand() < 0.15;
    const reach = ctx.rand();
    const z = -5.62 - reach * (bush ? 1.25 : 1.05);
    const s = bush ? 0.28 + ctx.rand() * 0.24 : 0.24 + ctx.rand() * 0.34;
    clumps.push({ x, y: (z > -5.8 ? 0.15 : 0.02) + s * 0.1, z, sx: s * (1.15 + ctx.rand() * 0.9), sy: s * (bush ? 0.62 + ctx.rand() * 0.32 : 0.38 + ctx.rand() * 0.28), sz: s * (0.85 + ctx.rand() * 0.7), h: bush ? 0.33 + ctx.rand() * 0.05 : 0.26 + ctx.rand() * 0.07, l: bush ? 0.07 + ctx.rand() * 0.05 : 0.17 + ctx.rand() * 0.08, dark: bush });
  }
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({ name: 'Embankment fringe clumps', color: 0xffffff, roughness: 0.95, flatShading: true });
  const inst = new THREE.InstancedMesh(geo, mat, clumps.length);
  inst.castShadow = false; inst.receiveShadow = false;
  inst.userData.noBlocker = true;
  clumps.forEach((c, i) => {
    dummy.position.set(c.x, c.y, c.z);
    dummy.rotation.set(0, (c.x * 1.7) % TAU, 0);
    dummy.scale.set(c.sx, c.sy, c.sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    // Authored in sRGB so the mossy greens stay deep and damp instead of
    // washing out to pale sage under the warm station light.
    col.setHSL(c.h, c.dark ? 0.34 + (i % 5) * 0.02 : 0.3 + (i % 4) * 0.035, c.l, THREE.SRGBColorSpace);
    inst.setColorAt(i, col);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  g.add(inst);
  // Blades: meadow fringe, kerb spill-over, and far-bank reeds.
  ctx.scatterGrass({ minX: TILE.minX + 0.6, maxX: TILE.maxX - 0.6, minZ: -1.5, maxZ: -0.95 }, 120, [m.moss, m.leaf, m.leafGold], {
    parent: g, y: 0.18, minScale: 0.32, maxScale: 0.86,
  });
  ctx.scatterGrass({ minX: TILE.minX + 0.6, maxX: TILE.maxX - 0.6, minZ: -1.06, maxZ: -0.6 }, 170, [m.moss, m.leaf, m.leafGold], {
    parent: g, y: 0.5, minScale: 0.24, maxScale: 0.62, exclude: (x) => Math.abs(x - 0.2) < 0.4 || Math.abs(x + 1.6) < 0.5,
  });
  ctx.scatterGrass({ minX: TILE.minX + 0.5, maxX: TILE.maxX - 0.5, minZ: -6.55, maxZ: -5.55 }, 190, [m.moss, m.leaf, m.leafGold], {
    parent: g, y: 0.12, minScale: 0.6, maxScale: 1.3,
  });
  return g;
}

// Mottled earth for the terrace garden: one painted ground plane over the
// slab with mossy blotches, gravel grit, puddles, a worn trodden lane and
// leaf litter (plus a few shallow 3D puddles and loose leaves on top).
function dressTerraceGround(ctx) {
  const m = ctx.materials;
  const g = ctx.group('Terrace earth', 0, 0, 0);
  g.userData.noBlocker = true;
  const tex = makeTerraceGroundTexture();
  const mat = tex
    ? new THREE.MeshStandardMaterial({ name: 'Kettle terrace earth', map: tex, roughness: 0.95, metalness: 0 })
    : m.ground;
  ctx.plane(37.8, 5.55, mat, -0.5, 0.4855, 8.82, { parent: g, rot: [-Math.PI / 2, 0, 0], receive: true, cast: false });
  // Shallow rain puddles pooled in the trodden lane: a muted slate film of
  // water with a faint sky glint, never bright cyan discs.
  const puddleMat = new THREE.MeshStandardMaterial({
    name: 'Terrace puddle', color: 0x6f8894, roughness: 0.16, metalness: 0.15,
    transparent: true, opacity: 0.42, depthWrite: false,
  });
  for (const [px, pz, pr, rot, sx, sz] of [[-9.7, 10.55, 0.36, 0.4, 1.55, 0.56], [-5.4, 10.3, 0.3, -0.3, 1.4, 0.52], [-14.2, 9.9, 0.27, 0.9, 1.25, 0.48], [2.9, 10.35, 0.34, 0.2, 1.55, 0.52], [11.9, 10.4, 0.3, -0.5, 1.4, 0.5], [-1.9, 7.4, 0.24, 0.5, 1.3, 0.46]]) {
    ctx.circle(pr, puddleMat, px, 0.493, pz, { parent: g, rot: [-Math.PI / 2, 0, rot], scale: [sx, sz, 1], seg: 16, cast: false });
    ctx.circle(pr * 0.5, puddleMat, px + 0.05, 0.4945, pz + 0.04, { parent: g, rot: [-Math.PI / 2, 0, rot + 0.5], scale: [sx * 0.5, sz * 0.5, 1], seg: 12, cast: false });
  }
  // Loose leaf litter: under the west trees, along the fence and by the eaves.
  for (let i = 0; i < 36; i += 1) {
    let lx, lz;
    if (i < 13) { lx = -18.9 + ctx.rand() * 3.4; lz = 7.8 + ctx.rand() * 2.9; }
    else if (i < 26) { lx = -18.6 + ctx.rand() * 36.4; lz = 11.02 + ctx.rand() * 0.42; }
    else { lx = -12.2 + ctx.rand() * 8.0; lz = 9.84 + ctx.rand() * 0.46; }
    ctx.leaf(lx, 0.505 + ctx.rand() * 0.02, lz, [m.leafGold, m.leaf, m.leafViolet][i % 3], 0.34 + ctx.rand() * 0.2,
      [-Math.PI / 2 + (ctx.rand() - 0.5) * 0.35, ctx.rand() * TAU, 0], g);
  }
  return g;
}

// Ground-hugging garden around a tree's foot: moss and soil ring, ferns and
// wild flowers, leaf litter and a little ring of toadstools. Visual only.
function dressTreeBase(ctx, x, z, s, gy, seed = 0) {
  const m = ctx.materials;
  const g = ctx.group('Tree base garden', x, gy, z);
  g.userData.noBlocker = true;
  ctx.sphere(0.58 * s, m.moss, 0.04, 0.028, 0.03, { parent: g, scale: [1.35, 0.16, 1.12], seg: 9, cast: false });
  ctx.sphere(0.42 * s, m.soil, -0.12, 0.032, 0.1, { parent: g, scale: [1.3, 0.16, 1.0], seg: 8, cast: false });
  const kinds = ['fern', 'bell', 'fern', 'hinge'];
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * TAU + 0.5 + ((seed + i * 7) % 10) * 0.08;
    const r = (0.48 + ((seed + i * 3) % 10) * 0.04) * s;
    ctx.plant(Math.cos(a) * r, 0.02, Math.sin(a) * r, kinds[i], {
      parent: g, growth: 0.58 + ((seed + i) % 4) * 0.08, scale: 0.66 + ((seed + i * 2) % 5) * 0.06, seed: i * 3 + seed,
    });
  }
  for (let i = 0; i < 6; i += 1) {
    const a = (i * 1.1 + seed) % TAU, r = (0.32 + ((i * 5 + seed) % 7) * 0.11) * s;
    ctx.leaf(Math.cos(a) * r, 0.045 + (i % 3) * 0.01, Math.sin(a) * r, i % 2 ? m.leafGold : m.leaf, 0.34 + (i % 3) * 0.08,
      [-Math.PI / 2 + ((i % 3) - 1) * 0.22, i * 1.3 + seed, 0], g);
  }
  for (let i = 0; i < 3; i += 1) {
    const a = 0.5 + i * 1.7 + (seed % 5) * 0.2, r = (0.48 + (i % 2) * 0.14) * s;
    const mx = Math.cos(a) * r, mz = Math.sin(a) * r, mh = 0.08 + (i % 2) * 0.04;
    ctx.cyl(0.016, 0.025, mh, m.ceramic, mx, 0.02 + mh / 2, mz, { parent: g, seg: 6, cast: false });
    ctx.sphere(0.05 + (i % 2) * 0.02, i === 0 ? m.coral : m.ceramic, mx, 0.02 + mh + 0.014, mz, { parent: g, scale: [1.18, 0.62, 1.18], seg: 8, cast: false });
  }
  return g;
}

// Hand-painted "Starter beds" stake sign in front of the numbered plots plus
// two low glowing corner beads, so the four squares read as one garden bed.
function addStarterBedDecor(ctx, beds) {
  const m = ctx.materials;
  // Set a little west of the beds so the sign board clears bed 3's front rim
  // from the default camera instead of covering its lower-left corner.
  const g = ctx.group('Starter beds sign', -2.35, 0, 2.15, beds);
  const signTex = makeBedSignTexture();
  for (const sx of [-0.42, 0.42]) {
    ctx.cyl(0.035, 0.05, 0.9, m.woodDark, sx, 0.45, 0, { parent: g, seg: 6, rot: [0.04, 0, sx * 0.03] });
    ctx.cyl(0.06, 0.075, 0.07, m.stoneDark, sx, 0.035, 0, { parent: g, seg: 7 });
  }
  ctx.box(1.14, 0.48, 0.06, m.woodDark, 0, 0.9, -0.025, { parent: g, rot: [0, 0, 0.028] });
  if (signTex) {
    const signMat = new THREE.MeshStandardMaterial({ name: 'Starter beds sign', map: signTex, roughness: 0.8, emissive: 0x3a2410, emissiveIntensity: 0.3 });
    ctx.plane(1.06, 0.42, signMat, 0, 0.9, 0.012, { parent: g, rot: [0, 0, 0.028], cast: false });
  } else {
    ctx.box(0.96, 0.34, 0.03, m.wood, 0, 0.9, 0.012, { parent: g, cast: false });
  }
  for (const sx of [-0.52, 0.52]) ctx.sphere(0.03, m.brass, sx, 1.1, 0.02, { parent: g, seg: 6 });
  // Small warm beads on the front bed corners (low, never a blocker).
  for (const [bx, bz] of [[-1.86, 1.62], [1.86, 1.62]]) {
    ctx.cyl(0.03, 0.04, 0.16, m.iron, bx, 0.63, bz, { parent: g, seg: 6 });
    ctx.sphere(0.055, m.glow, bx, 0.75, bz, { parent: g, seg: 8, cast: false });
    ctx.cone(0.075, 0.07, m.brass, bx, 0.81, bz, { parent: g, seg: 7, cast: false });
  }
  return g;
}

// Rust, verdigris, climbing ivy and a foot garden for one canopy lamp post.
// Authored in the canopy group's local space (deck top sits at local y 0.10).
function addPostRust(ctx, parent, bx, bz, y0 = 0.1, seed = 0) {
  const m = ctx.materials;
  const g = ctx.group('Post rust and ivy', bx, y0, bz, parent);
  g.userData.noBlocker = true;
  const rustMat = new THREE.MeshStandardMaterial({ name: 'Rust bloom', color: 0x9c4f2c, roughness: 0.94, metalness: 0.06 });
  const rustDark = new THREE.MeshStandardMaterial({ name: 'Old rust', color: 0x6a3626, roughness: 0.95 });
  // Rust collar and scabs running up the shaft, thickest near the damp foot.
  ctx.cyl(0.092, 0.118, 0.22, rustMat, 0, 0.13, 0, { parent: g, seg: 8, cast: false });
  for (let i = 0; i < 7; i += 1) {
    const a = i * 1.31 + seed;
    const h = 0.24 + (i % 3) * 0.46 + (i === 5 ? 1.2 : 0);
    const r = 0.078 - h * 0.0075;
    ctx.sphere(0.045 + (i % 2) * 0.02, i % 2 ? rustMat : rustDark, Math.cos(a) * r, h, Math.sin(a) * r, {
      parent: g, scale: [1.0, 1.9 + (i % 3) * 0.5, 0.5], rot: [0, -a, 0], seg: 7, cast: false,
    });
  }
  // Verdigris creeping over the brass foot.
  ctx.sphere(0.13, m.moss, 0.04, 0.05, 0.05, { parent: g, scale: [1.25, 0.3, 1.0], seg: 8, cast: false });
  ctx.sphere(0.08, m.moss, -0.08, 0.1, -0.06, { parent: g, scale: [0.9, 0.42, 0.8], seg: 7, cast: false });
  // Ivy spiralling up the post with a few loose leaves.
  const pts = [];
  for (let i = 0; i <= 6; i += 1) {
    const t = i / 6, a = seed + t * 5.4;
    const r = 0.088 + t * 0.028;
    pts.push([Math.cos(a) * r, 0.06 + t * 1.3, Math.sin(a) * r]);
  }
  ctx.tube(pts, 0.02, m.moss, { parent: g, segments: 14, radial: 5, cast: false });
  for (let i = 0; i < 8; i += 1) {
    const t = 0.1 + (i / 7) * 0.9, a = seed + t * 5.4 + (i % 2 ? 0.75 : -0.75);
    const r = 0.105 + t * 0.05;
    ctx.leaf(Math.cos(a) * r, 0.06 + t * 1.3, Math.sin(a) * r, i % 3 === 0 ? m.leafViolet : m.leaf, 0.36 + (i % 3) * 0.08,
      [0.3, a + 1.2, i % 2 ? 0.9 : -0.8], g);
  }
  // Foot garden: ferns and a wild bloom hugging the base (visual only).
  ctx.plant(0.22, 0.01, 0.1, 'fern', { parent: g, growth: 0.5, scale: 0.64, seed: 11 + seed });
  ctx.plant(-0.2, 0.01, 0.14, seed % 2 ? 'hinge' : 'bell', { parent: g, growth: 0.55, scale: 0.56, seed: 23 + seed });
  ctx.plant(0.04, 0.01, -0.22, 'fern', { parent: g, growth: 0.42, scale: 0.56, seed: 31 + seed });
  return g;
}

// A kicked-out soil mound with a dark mouth and a little noodle weasel that
// bobs up to peek and ducks back down (visual only, beyond the fence).
function addWeaselBurrow(ctx, parent, x, z, yaw = 0, seed = 0) {
  const m = ctx.materials;
  const g = ctx.group('Weasel burrow', x, -0.07, z, parent);
  g.rotation.y = yaw;
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x0f0d12 });
  const pale = new THREE.MeshStandardMaterial({ name: 'Weasel chest', color: 0xf0dcae, roughness: 0.85 });
  const fur = new THREE.MeshStandardMaterial({ name: 'Weasel fur', color: 0x8a5a3a, roughness: 0.88 });
  const dark = new THREE.MeshStandardMaterial({ name: 'Weasel eye', color: 0x14121a, roughness: 0.4 });
  ctx.sphere(0.42, m.soil, 0, 0.07, 0, { parent: g, scale: [1.25, 0.4, 1.0], seg: 9, cast: false });
  ctx.sphere(0.28, m.moss, 0.32, 0.05, 0.12, { parent: g, scale: [1.1, 0.32, 0.9], seg: 8, cast: false });
  ctx.circle(0.125, holeMat, 0, 0.16, 0.36, { parent: g, rot: [-0.7, 0, 0], seg: 12, cast: false });
  for (let i = 0; i < 5; i += 1) {
    ctx.sphere(0.045 + (i % 3) * 0.02, m.soil, -0.26 + i * 0.12 + ((i * 3 + seed) % 5) * 0.02, 0.03, 0.34 + (i % 2) * 0.14, { parent: g, scale: [1, 0.6, 1], seg: 6, cast: false });
  }
  const weasel = ctx.group('Burrowing weasel', 0, 0.1, 0.3, g);
  ctx.cyl(0.062, 0.09, 0.36, fur, 0, 0.17, 0, { parent: weasel, seg: 8, rot: [0.16, 0, 0] });
  ctx.cyl(0.062, 0.045, 0.16, pale, 0, 0.14, 0.07, { parent: weasel, seg: 8, rot: [0.16, 0, 0] });
  const head = ctx.group('Weasel head', 0, 0.37, 0.06, weasel);
  ctx.sphere(0.088, fur, 0, 0, 0.02, { parent: head, scale: [1.0, 0.86, 1.12], seg: 9 });
  ctx.sphere(0.052, pale, 0, -0.026, 0.086, { parent: head, scale: [0.95, 0.72, 0.9], seg: 7 });
  for (const ex of [-1, 1]) {
    ctx.sphere(0.036, fur, ex * 0.06, 0.074, -0.004, { parent: head, scale: [0.9, 1.0, 0.55], seg: 7 });
    ctx.sphere(0.022, dark, ex * 0.032, 0.03, 0.1, { parent: head, seg: 6, cast: false });
  }
  ctx.sphere(0.024, dark, 0, -0.006, 0.134, { parent: head, seg: 6, cast: false });
  ctx.addAnimated(g, (t) => {
    const peek = Math.max(0, Math.sin(t * 0.7 + seed * 1.7));
    weasel.position.y = 0.02 + peek * 0.15;
    weasel.rotation.y = Math.sin(t * 0.45 + seed) * 0.4;
    weasel.rotation.z = Math.sin(t * 1.3 + seed * 2) * 0.08;
    head.rotation.z = Math.sin(t * 1.9 + seed) * 0.14;
  });
  return g;
}

// The wild garden beyond the broken fence: dark mottled ground, tall grasses,
// reeds and dark bushes, brambles, ferns, toadstools, burrows with peeking
// weasels and low firefly swarms. All of it sits outside the walk rects
// (south of z 11.5) and every tall clump keeps clear of the gate gap and the
// stepping-stone path into the keeper's cemetery.
function addWildBeyondFence(ctx) {
  const m = ctx.materials;
  const g = ctx.group('Wild garden beyond the fence', 0, 0, 0);
  g.userData.noBlocker = true;
  // South wild floor: one loop tile wide (x -19..24) and 23 m deep (z 11.5..34.5)
  // with a seamless repeating floor tile, so the loop echo carries it on to
  // x -62..67 and no straight edge or level seam is ever in view from the
  // cemetery, terrace or platform. A negative polygon offset keeps it cleanly
  // in front of the far base plane it lies over.
  const wildTex = makeWildFloorTexture();
  if (wildTex) wildTex.repeat.set(5.4, 2.9);
  const wildMat = wildTex
    ? new THREE.MeshStandardMaterial({ name: 'Wild garden ground', map: wildTex, roughness: 0.97, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    : new THREE.MeshStandardMaterial({ color: 0x2e3a36, roughness: 0.97, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  ctx.plane(TILE.width, 23, wildMat, TILE.centerX, -0.075, 23.0, { parent: g, rot: [-Math.PI / 2, 0, 0], cast: false, receive: true, noBlocker: true });
  const gateClear = (x, z) => (x > -12.5 && x < -10.95 && z < 12.85) || (x > 2.2 && x < 3.86 && z < 12.85);
  const approachClear = (x, z) => z < 13.3 && x > -14.4 && x < -10.85;
  const inPlot = (x, z) => x > -16.7 && x < -11.4 && z > 12.95 && z < 14.5;
  // The dragon pond (built in world-wilds.js) keeps its water, banks and reeds clear.
  const inPond = (x, z, pad = 0.25) => inDragonPond(x, z, pad);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  // ── Tall meadow grass in loose clumps: dense by the fence, looser and
  //    taller toward the back where it closes the horizon under the fog ──
  {
    const blade = new THREE.ConeGeometry(0.05, 1, 4);
    blade.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ name: 'Wild tall grass', color: 0xffffff, roughness: 0.92, flatShading: true });
    const n = 620;
    const inst = new THREE.InstancedMesh(blade, mat, n);
    inst.castShadow = false; inst.receiveShadow = false;
    inst.userData.noBlocker = true;
    let placed = 0, guard = 0;
    while (placed < n && guard++ < n * 14) {
      const far = placed > n * 0.56;
      const x = TILE.minX + 0.5 + ctx.rand() * (TILE.width - 1.0);
      const z = far ? 17.0 + ctx.rand() * 17.0 : 12.02 + ctx.rand() * 5.0;
      if (gateClear(x, z) || approachClear(x, z)) continue;
      if (inPlot(x, z) && ctx.rand() < 0.86) continue;
      if (inPond(x, z)) continue;
      const h = (far ? 0.6 : 0.34) + ctx.rand() * (far ? 1.15 : 0.85), w = 0.62 + ctx.rand() * 0.72;
      dummy.position.set(x, -0.072, z);
      dummy.rotation.set((ctx.rand() - 0.5) * 0.32, ctx.rand() * TAU, (ctx.rand() - 0.5) * 0.32);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);
      col.setHSL(0.29 + (ctx.rand() - 0.5) * 0.08, 0.3 + ctx.rand() * 0.14, 0.075 + ctx.rand() * 0.085);
      inst.setColorAt(placed, col);
      placed += 1;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    g.add(inst);
  }
  // ── Reed plumes: tall thin stalks, some right behind the fence ──
  {
    const reed = new THREE.ConeGeometry(0.026, 1, 3);
    reed.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ name: 'Wild reeds', color: 0xffffff, roughness: 0.9, flatShading: true });
    const n = 210;
    const inst = new THREE.InstancedMesh(reed, mat, n);
    inst.castShadow = false; inst.receiveShadow = false;
    inst.userData.noBlocker = true;
    let placed = 0, guard = 0;
    while (placed < n && guard++ < n * 14) {
      const fenceRow = ctx.rand() < 0.34;
      const far = !fenceRow && ctx.rand() < 0.4;
      const x = TILE.minX + 0.5 + ctx.rand() * (TILE.width - 1.0);
      const z = fenceRow ? 12.02 + ctx.rand() * 0.34 : far ? 17.5 + ctx.rand() * 14.5 : 13.3 + ctx.rand() * 3.6;
      if (gateClear(x, z) || approachClear(x, z)) continue;
      if (inPlot(x, z) && ctx.rand() < 0.8) continue;
      if (inPond(x, z)) continue;
      const h = fenceRow ? 0.7 + ctx.rand() * 0.6 : far ? 1.1 + ctx.rand() * 1.1 : 1.0 + ctx.rand() * 0.85;
      dummy.position.set(x, -0.072, z);
      dummy.rotation.set((ctx.rand() - 0.5) * 0.22, ctx.rand() * TAU, (ctx.rand() - 0.5) * 0.22);
      dummy.scale.set(1.0, h, 1.0);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);
      col.setHSL(0.26 + (ctx.rand() - 0.5) * 0.07, 0.26 + ctx.rand() * 0.14, 0.1 + ctx.rand() * 0.08);
      inst.setColorAt(placed, col);
      placed += 1;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    g.add(inst);
  }
  // ── Low dark thickets breaking the far silhouette (kept small and deep
  //    forest-coloured so they read as shadowed shrubbery, not pale boulders) ──
  {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({ name: 'Wild thickets', color: 0xffffff, roughness: 0.95, flatShading: true });
    const n = 96;
    const inst = new THREE.InstancedMesh(geo, mat, n);
    inst.castShadow = false; inst.receiveShadow = true;
    inst.userData.noBlocker = true;
    let placed = 0, guard = 0;
    while (placed < n && guard++ < n * 12) {
      const deep = placed > n * 0.45;
      const x = TILE.minX + 0.7 + ctx.rand() * (TILE.width - 1.4);
      const z = deep ? 17.0 + ctx.rand() * 16.5 : 14.0 + ctx.rand() * 3.2;
      if (gateClear(x, z) || approachClear(x, z) || inPlot(x, z) || inPond(x, z, 0.6)) continue;
      const s = deep ? 0.42 + ctx.rand() * 0.62 : 0.26 + ctx.rand() * 0.3;
      dummy.position.set(x, -0.068 + s * 0.42, z);
      dummy.rotation.set(0, ctx.rand() * TAU, 0);
      dummy.scale.set(s * (1.2 + ctx.rand() * 0.8), s * (0.6 + ctx.rand() * 0.3), s * (0.95 + ctx.rand() * 0.5));
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);
      col.setHSL(0.33 + (ctx.rand() - 0.5) * 0.08, 0.28 + ctx.rand() * 0.12, 0.055 + ctx.rand() * 0.055);
      inst.setColorAt(placed, col);
      placed += 1;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    g.add(inst);
  }
  // ── Bramble thickets: arching canes hung with dark leaves ──
  const brambleAt = (x, z, s) => {
    for (let i = 0; i < 3; i += 1) {
      const a = i * 2.1 + ctx.rand() * 0.6, reach = (0.55 + ctx.rand() * 0.35) * s;
      ctx.tube([[x, -0.06, z], [x + Math.cos(a) * reach * 0.5, 0.3 * s, z + Math.sin(a) * reach * 0.5], [x + Math.cos(a) * reach, 0.06 * s, z + Math.sin(a) * reach]], 0.022, m.woodDark, { parent: g, segments: 8, radial: 5, cast: false });
      for (let k = 0; k < 3; k += 1) {
        const t = 0.36 + k * 0.24;
        ctx.leaf(x + Math.cos(a) * reach * t + (ctx.rand() - 0.5) * 0.14, 0.3 * s * Math.sin(t * Math.PI) + 0.02, z + Math.sin(a) * reach * t + (ctx.rand() - 0.5) * 0.14,
          k % 3 === 0 ? m.leafViolet : m.leaf, 0.42 * s, [-0.5 + ctx.rand(), ctx.rand() * TAU, (ctx.rand() - 0.5) * 1.1], g);
      }
    }
  };
  for (const [bx, bz, bs] of [[-18.4, 12.9, 1.0], [-13.2, 15.6, 1.1], [-9.0, 13.05, 0.95], [-3.6, 14.3, 1.05], [0.9, 13.6, 0.9], [6.3, 13.15, 1.0], [10.7, 13.95, 1.05], [14.6, 12.9, 0.95], [17.7, 13.8, 1.1], [-18.5, 15.9, 1.1], [-11.9, 21.6, 1.25], [20.6, 19.4, 1.2], [3.2, 20.2, 1.15]]) brambleAt(bx, bz, bs);
  // ── Ferns and wildflowers tucked around the fence and mounds ──
  const fernSpots = [[-17.5, 12.4, 'fern'], [-14.9, 12.35, 'reed'], [-10.2, 12.5, 'fern'], [-8.3, 12.75, 'bell'], [-5.9, 13.1, 'fern'], [-1.2, 12.6, 'reed'], [1.4, 13.2, 'fern'], [4.9, 12.55, 'fern'], [7.6, 12.4, 'reed'], [9.6, 12.7, 'fern'], [12.8, 12.5, 'bell'], [15.4, 13.1, 'fern'], [18.6, 12.6, 'reed'], [-18.8, 14.6, 'fern'], [-4.6, 15.2, 'reed'], [8.9, 15.1, 'fern'], [13.2, 15.4, 'bell'], [2.0, 15.6, 'fern'], [-12.6, 16.6, 'reed'], [-17.4, 15.5, 'fern'], [-13.4, 19.4, 'fern'], [-18.4, 21.9, 'bell'], [-8.2, 18.6, 'fern'], [-2.4, 19.2, 'reed'], [4.2, 18.1, 'fern'], [9.6, 20.6, 'bell'], [15.6, 18.8, 'fern'], [21.4, 17.4, 'reed'], [-15.8, 24.4, 'fern'], [-5.2, 25.2, 'reed'], [6.8, 24.6, 'fern'], [17.2, 24.2, 'bell'], [1.2, 28.4, 'fern'], [-10.8, 29.2, 'fern'], [12.4, 29.6, 'reed']];
  for (let i = 0; i < fernSpots.length; i += 1) {
    const [fx, fz, k] = fernSpots[i];
    ctx.plant(fx, -0.07, fz, k, { parent: g, growth: 0.72 + (i % 4) * 0.1, scale: 0.78 + (i % 3) * 0.14, seed: 50 + i });
  }
  // ── Toadstools: cream and red caps, a few glowing teal ones ──
  const capGlow = new THREE.MeshStandardMaterial({ name: 'Glow toadstool cap', color: 0x9fe6d4, emissive: 0x38bfa8, emissiveIntensity: 0.9, roughness: 0.5, map: makeCapSpotTexture(4505) });
  const capRed = new THREE.MeshStandardMaterial({ name: 'Toadstool cap', color: 0xc65a40, roughness: 0.6, emissive: 0x3a1208, emissiveIntensity: 0.25, map: makeCapSpotTexture(4506) });
  const toadSpots = [[-17.3, 12.55, 1], [-12.9, 14.85, 0], [-10.4, 14.1, 1], [-7.8, 14.05, 0], [-5.4, 12.7, 1], [-0.6, 13.15, 0], [4.5, 14.2, 1], [7.9, 12.75, 0], [12.4, 13.25, 1], [16.2, 14.7, 0], [19.4, 13.1, 1], [-18.6, 14.7, 0], [1.4, 15.3, 1], [9.4, 15.0, 0], [-3.2, 15.4, 1], [-16.9, 15.6, 0], [-7.2, 21.4, 1], [11.6, 22.6, 0], [20.2, 22.2, 1], [-1.2, 24.4, 0], [15.4, 27.2, 1]];
  for (let ti = 0; ti < toadSpots.length; ti += 1) {
    const [tx, tz, glow] = toadSpots[ti];
    const k = 2 + ((ti * 7) % 3);
    for (let i = 0; i < k; i += 1) {
      const mx = tx + ((ti + i * 3) % 5 - 2) * 0.11, mz = tz + ((ti * 2 + i) % 5 - 2) * 0.075;
      const mh = 0.09 + ((i + ti) % 3) * 0.035, mr = 0.055 + ((i * 2 + ti) % 4) * 0.012;
      ctx.cyl(0.016, 0.026, mh, m.ceramic, mx, -0.075 + mh / 2, mz, { parent: g, seg: 6, cast: false });
      ctx.sphere(mr, glow ? capGlow : (i === 0 ? capRed : m.ceramic), mx, -0.075 + mh + mr * 0.22, mz, { parent: g, scale: [1.22, 0.62, 1.22], seg: 8, cast: false });
    }
    ctx.sphere(0.12, m.moss, tx, -0.062, tz, { parent: g, scale: [1.25, 0.22, 0.9], seg: 7, cast: false });
  }
  // ── Burrows with peeking weasels ──
  for (const [wx, wz, wyaw, wseed] of [[-7.4, 13.65, 0.25, 1], [5.5, 14.5, -0.25, 2], [11.3, 13.45, 0.3, 3], [16.9, 14.65, -0.35, 4], [-18.4, 14.35, 0.4, 5], [-4.6, 23.7, 0.1, 6], [13.4, 21.2, -0.3, 7], [21.2, 25.8, 0.5, 8]]) {
    addWeaselBurrow(ctx, g, wx, wz, wyaw, wseed);
  }
  // ── Firefly and midge swarms hovering over the long grass ──
  ctx.fountainMotes(26, { x: -5.6, y: 0.35, z: 13.8, radiusX: 2.6, radiusZ: 1.3, height: 1.4, color: 0xd8f29a, size: 0.06, opacity: 0.9 });
  ctx.fountainMotes(22, { x: 8.6, y: 0.3, z: 14.0, radiusX: 2.4, radiusZ: 1.2, height: 1.5, color: 0xa8ecff, size: 0.055, opacity: 0.85 });
  ctx.fountainMotes(20, { x: -15.0, y: 0.4, z: 14.9, radiusX: 2.2, radiusZ: 1.2, height: 1.4, color: 0xffe08a, size: 0.06, opacity: 0.9 });
  ctx.fountainMotes(16, { x: 16.2, y: 0.35, z: 14.3, radiusX: 2.0, radiusZ: 1.1, height: 1.3, color: 0xd8f29a, size: 0.055, opacity: 0.85 });
  ctx.fountainMotes(30, { x: 4.0, y: 0.6, z: 22.8, radiusX: 8.0, radiusZ: 4.2, height: 2.4, color: 0xd8f29a, size: 0.065, opacity: 0.9 });
  ctx.fountainMotes(24, { x: -10.0, y: 0.5, z: 24.5, radiusX: 5.0, radiusZ: 3.0, height: 2.0, color: 0xa8ecff, size: 0.06, opacity: 0.85 });
  return g;
}

function stationBlock(ctx) {
  const m = ctx.materials;
  // Deep ground and distant mass establish three planes before detail.
  // The base floor is exactly one loop tile wide (x -19..24) and 80 m deep,
  // so the loop echo repeats it into the distance without overlapping copies
  // (the old 72 m plane overlapped its own echo and z-fought under the whole
  // platform, track and cemetery). A seamless dark forest-floor tile keeps the
  // far ground from reading as one flat brown sheet.
  {
    const farTex = makeForestFloorTexture();
    if (farTex) farTex.repeat.set(4.3, 8);
    const farMat = farTex
      ? new THREE.MeshStandardMaterial({ name: 'Far forest floor', map: farTex, roughness: 0.98, metalness: 0, color: 0xc9d2c8 })
      : m.ground;
    ctx.plane(TILE.width, 80, farMat, TILE.centerX, -0.09, 0, { rot: [-Math.PI / 2, 0, 0], cast: false, receive: true });
  }
  // Layered hill silhouettes: a near folded ridge behind the cutting, a taller
  // fog-softened range behind it, and a low southern bank to close the horizon
  // beyond the wilds.
  addHills(ctx, [0x2f4058, 0x394c63, 0x435870, 0x4e6376], { z: -19, depth: 5, height: 8.5, radius: 5.2, count: 11, x0: -21, x1: 26 });
  addHills(ctx, [0x293a52, 0x31445c, 0x3a4f68, 0x445a70], { z: -30, depth: 7, height: 14.5, radius: 8.0, count: 12, x0: -24, x1: 29 });
  addWaterfall(ctx, -8, -21.5, 8.5, { width: 1.4 });
  addWaterfall(ctx, 10, -22.5, 7.2, { width: 1.0 });
  // Far balcony and the architectural rim of the cutting.
  const far = ctx.group('Far answering balcony', 5.5, 1.0, -11.6);
  ctx.box(8.6, 0.42, 2.3, m.brickDark, 0, 0, 0, { parent: far });
  for (let i = 0; i < 3; i++) {
    addArch(ctx, -2.95 + i * 2.95, -2.4, 0, 2.3, 2.2, { parent: far, material: m.brickDark, thick: 0.31, brassBand: false });
  }
  for (let i = 0; i < 9; i++) {
    ctx.cyl(0.045, 0.045, 0.82, m.brass, -3.9 + i * 0.98, 0.6, 0.88, { parent: far, seg: 5 });
  }
  ctx.box(8.0, 0.08, 0.1, m.brass, 0, 1.02, 0.88, { parent: far });
  ctx.lamp(2.8, 1.15, 0.1, { parent: far, style: 'hanging', color: 0xffc66e, emissive: 1.2, seed: 4 });

  // Embankment, organic ballast, uneven sleepers and gently wandering rails,
  // plus a ragged fringe of moss and grass on both banks.
  addRailwayOrganic(ctx);
  addEmbankmentFringe(ctx);

  // Raised safe platform X[-19,24], Z[-1,6].
  const plaza = ctx.group('Raised station platform', 2.5, 0, 2.5);
  ctx.box(43, 0.92, 7.0, m.brickDark, 0, -0.02, 0, { parent: plaza });
  ctx.box(42.8, 0.14, 6.86, m.stoneWet, 0, 0.49, 0, { parent: plaza });
  // Painted terracotta tile floor with a cream grout grid and a patterned
  // border on the near edge (falls back to the stone top without a canvas).
  const tileFloorTex = makeStationTileTexture();
  if (tileFloorTex) {
    const tileFloorMat = new THREE.MeshStandardMaterial({ name: 'Station tile floor', map: tileFloorTex, roughness: 0.5, metalness: 0.02 });
    ctx.plane(42.8, 6.86, tileFloorMat, 0, 0.565, 0, { parent: plaza, rot: [-Math.PI / 2, 0, 0], receive: true });
  }
  ctx.box(43.0, 0.12, 0.22, m.stonePale, 0, 0.56, -3.42, { parent: plaza });
  // Loose leaves, twigs and a few weeds in the broken tiles on the paving
  // (visual only, never colliders) so the hand-laid floor has depth up close.
  {
    const litter = ctx.group('Platform litter', 0, 0, 0);
    litter.userData.noBlocker = true;
    const leafSpots = [[-16.4, 0.4], [-13.3, 3.1], [-10.2, 0.9], [-6.4, 4.2], [-3.4, 0.5], [0.8, 5.2], [3.3, 1.3], [6.4, 0.35], [9.2, 5.3], [12.2, 2.4], [15.1, 0.8], [17.9, 4.7], [20.8, 1.9], [-17.6, 4.5], [-8.6, 5.4], [4.4, 4.0]];
    leafSpots.forEach(([lx, lz], i) => {
      const n = 2 + (i % 2);
      for (let k = 0; k < n; k += 1) {
        ctx.leaf(lx + (k - 0.5) * 0.22 + (ctx.rand() - 0.5) * 0.12, 0.572 + k * 0.003, lz + (ctx.rand() - 0.5) * 0.24,
          [m.leafGold, m.leaf, m.leafViolet, m.cloth][(i + k) % 4], 0.3 + ctx.rand() * 0.16,
          [-Math.PI / 2 + (ctx.rand() - 0.5) * 0.22, ctx.rand() * TAU, 0], litter);
      }
    });
    // Small weeds and moss tufts taking hold at the missing tiles along the track edge.
    for (const [wx, wz] of [[-17.4, -0.58], [-12.6, -0.52], [2.5, -0.62], [9.9, -0.56], [12.9, -0.6], [19.6, -0.54], [22.7, -0.5]]) {
      ctx.sphere(0.16, m.moss, wx, 0.578, wz + 0.05, { parent: litter, scale: [1.3, 0.32, 0.85], seg: 7, cast: false });
      ctx.plant(wx + 0.05, 0.568, wz, 'fern', { parent: litter, growth: 0.28 + ((wx * 7) % 3) * 0.05, scale: 0.42, seed: Math.round(wx * 3) });
    }
  }
  // Garden terrace joins the shelter, beds, greenhouse and calibration apparatus
  // into one physically continuous play surface behind the platform.
  ctx.box(38.2, 0.58, 5.85, m.brickDark, -0.5, 0.10, 8.82);
  ctx.box(37.8, 0.11, 5.55, m.ground, -0.5, 0.425, 8.82);
  // Mottled earth over the flat slab: moss, grit, puddles, a trodden lane and
  // leaf litter around the house, greenhouse, beds and fence line.
  dressTerraceGround(ctx);
  for (let i = 0; i < 10; i++) {
    ctx.box(0.64, 0.075, 1.28, i % 2 ? m.stoneWet : m.stonePale, -11.5 + i * 2.6, 0.51, 6.92, { cast: false });
  }
  // Stone inlays and irregular wet patches (fallback when the painted tile
  // floor is unavailable; the random draws are kept so layout stays stable).
  for (let i = 0; i < 22; i++) {
    const x = -19.5 + i * 1.86 + (ctx.rand() - 0.5) * 0.5;
    const z = -2.2 + ctx.rand() * 5.6;
    const pw = 0.8 + ctx.rand() * 1.2;
    const pd = 0.55 + ctx.rand() * 0.8;
    const pr = (ctx.rand() - 0.5) * 0.3;
    if (!tileFloorTex) {
      ctx.plane(pw, pd, i % 4 === 0 ? m.water : m.stoneDark, x, 0.566, z, { parent: plaza, rot: [-Math.PI / 2, 0, pr], cast: false });
    }
  }
  // Low brick planters/bollards keep the walking lane open. (The old west
  // bollard at local x -18.2 stood in the Lantern Ice Road lane at world
  // x -15.7, so it is left out.)
  for (const x of [-2.7, 1.9, 15.6, 23.2]) {
    ctx.cyl(0.14, 0.18, 0.6, m.brass, x, 0.86, -2.92, { parent: plaza, seg: 8 });
    ctx.sphere(0.18, m.brass, x, 1.2, -2.92, { parent: plaza, seg: 9 });
  }
  // Gutter: a visible bright current running east from the cup and plant to
  // the starter beds. It now starts at x 0.9 (was -1.4) and sits at z 1.5
  // (was 2.2), so the wake-up spot (0.2, 2.25) and the safe spawn
  // (0.25, 2.45) — or the suggested alt spawn (0.25, 1.95) — stand on open
  // paving beside it rather than inside the channel.
  const gutter = ctx.group('Bright gutter', 3.9, 0.58, 1.5);
  ctx.box(6.0, 0.10, 0.42, m.stoneDark, 0, 0, 0, { parent: gutter });
  ctx.box(5.8, 0.055, 0.25, m.water, 0, 0.08, 0, { parent: gutter, cast: false });
  ctx.box(6.0, 0.13, 0.10, m.terracotta, 0, 0.04, -0.25, { parent: gutter });
  ctx.box(6.0, 0.13, 0.10, m.terracotta, 0, 0.04, 0.25, { parent: gutter });
  // Clog of painted leaves to be cleared by the player.
  for (let i = 0; i < 7; i++) {
    const leaf = ctx.leaf(0.2 + (ctx.rand() - 0.5) * 0.9, 0.13, (ctx.rand() - 0.5) * 0.13, i % 2 ? m.leafGold : m.moss, 0.45 + ctx.rand() * 0.25,
      [Math.PI / 2 + (ctx.rand() - 0.5) * 0.25, ctx.rand() * TAU, 0], gutter);
    leaf.name = 'gutterLeafClog';
  }

  // Hero bench, flag socket, cup, and rooted six-handed plant.
  addBench(ctx, -5.0, 2.35, 0.56, 0.08);
  const flagGroup = ctx.group('Flag socket', -2.05, 0.56, 2.35);
  ctx.cyl(0.15, 0.20, 0.16, m.brass, 0, 0.08, 0, { parent: flagGroup });
  ctx.torus(0.11, 0.032, m.brass, 0, 0.18, 0, { parent: flagGroup, rot: [Math.PI / 2, 0, 0] });
  // Carved worn seam where Purl's hands remember the pole.
  ctx.box(0.035, 0.17, 0.06, m.ceramic, 0.06, 0.17, 0.095, { parent: flagGroup, cast: false, rot: [0.1, 0, -0.3] });
  addCup(ctx, 0.25, 0.56, 3.42);
  const plant = ctx.group('Six-handed rooted plant', 1.84, 0.56, 3.42);
  ctx.cyl(0.22, 0.28, 0.12, m.soil, 0, 0.06, 0, { parent: plant });
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + 0.15;
    const stem = ctx.plant(0, 0.1, 0, 'goldbean', { parent: plant, growth: 0.72 + (i % 2) * 0.12, seed: i + 10 });
    stem.rotation.y = a;
    stem.position.x = Math.cos(a) * 0.08;
    stem.position.z = Math.sin(a) * 0.08;
  }
  ctx.sphere(0.095, m.glow, 0, 0.72, 0, { parent: plant, seg: 10, cast: false });
  plant.scale.y = 0.78;

  // Pressure hatch and shallow drawer by the east side of the bench.
  const hatch = ctx.group('Pressure hatch and drawer', -7.2, 0.56, 4.25);
  ctx.cyl(0.52, 0.56, 0.22, m.iron, 0, 0.11, 0, { parent: hatch, seg: 18 });
  ctx.torus(0.44, 0.07, m.brass, 0, 0.23, 0, { parent: hatch, rot: [Math.PI / 2, 0, 0] });
  ctx.box(0.68, 0.27, 0.48, m.woodDark, 0, 0.17, 0.53, { parent: hatch });
  ctx.box(0.54, 0.035, 0.06, m.brass, 0, 0.29, 0.79, { parent: hatch });
  ctx.sphere(0.11, m.brass, 0, 0.29, 0.0, { parent: hatch, seg: 10 });
  // A little gear nut waiting near the hatch.
  const nut = ctx.torus(0.085, 0.035, m.brass, -0.4, 0.66, 0.2, { parent: hatch, rot: [Math.PI / 2, 0, 0], seg: 6 });

  // Four starter beds, east of the cup and plant. Each square is a clear
  // planting plot: pale stone edging, light tilled soil with darker furrows
  // (laid a few centimetres over the live soil tiles game-render.js draws on
  // this same socket), a warm "sprout here" ring and glowing seed, two low
  // wooden seed markers, and a numbered corner stake 1-4 on the bed rim.
  // Same footprint (4.25 x 3.7 x 0.42) and the same fixed plot centres
  // (x 6.91 / 8.79, z 3.22 / 4.88). The brick core is a hair smaller than
  // the renderer's live slab so the two never z-fight but the loop echo,
  // which only copies region-kit geometry, still has a bed under it.
  const beds = ctx.group('Starter garden beds', 7.85, 0.56, 4.05);
  beds.userData.noBlocker = true;
  ctx.box(4.18, 0.40, 3.64, m.brick, 0, 0.2, 0, { parent: beds, cast: false });
  // Painted number tiles are shared between the rim stakes and the small round
  // number badges on each square's front edging.
  const numberTiles = [1, 2, 3, 4].map((n) => makeNumberTileTexture(n));
  const numberMat = (num) => (numberTiles[num - 1]
    ? new THREE.MeshStandardMaterial({ name: `Starter bed number ${num}`, map: numberTiles[num - 1], roughness: 0.55, metalness: 0.02, emissive: 0xffb65a, emissiveMap: numberTiles[num - 1], emissiveIntensity: 0.28 })
    : null);
  // Four squares, four different beds. Each plot has its own build: a
  // timber-framed bean row with a teepee, a pebble-kerbed pea plot under a
  // lean-to lattice, a round kerbed radish bed with a harvest basket, and a
  // dry-stone octagon holding a terraced tomato mound with a tripod cage.
  // All four share the same plot sockets and footprint, so gameplay and the
  // live tiles drawn by game-render.js are untouched. Purely visual.
  for (let ix = 0; ix < 2; ix++) for (let iz = 0; iz < 2; iz++) {
    const num = 1 + ix + iz * 2;                                 // 1 NW, 2 NE, 3 SW, 4 SE
    const spec = STARTER_SQUARES[num - 1];
    const bx = -0.94 + ix * 1.88;
    const bz = -0.83 + iz * 1.66;
    const tilledMat = new THREE.MeshStandardMaterial({ name: `Starter soil ${num}`, color: spec.soil, roughness: 0.95 });
    const furrowMat = new THREE.MeshStandardMaterial({ name: `Starter furrow ${num}`, color: spec.furrow, roughness: 0.97 });
    const accentMat = new THREE.MeshStandardMaterial({ name: `Starter accent ${num}`, color: spec.accent, roughness: 0.6, metalness: 0.15, emissive: spec.accent, emissiveIntensity: 0.16 });
    const accentGlow = new THREE.MeshBasicMaterial({ color: spec.accent, transparent: true, opacity: 0.9, depthWrite: false });
    const inkMat = new THREE.MeshStandardMaterial({ name: `Starter ink ${num}`, color: 0x3a2a22, roughness: 0.88 });

    if (spec.pattern === 'rows') {
      // ---- 1. Bean row: a carpenter's timber frame with three soil ridges
      //         and a bean teepee leaning over the back edge. ----
      ctx.box(1.36, 0.10, 1.14, inkMat, bx, 0.44, bz, { parent: beds, cast: false });
      ctx.box(1.30, 0.075, 1.10, tilledMat, bx, 0.505, bz, { parent: beds, cast: false });
      const py = 0.5;
      for (const sz of [-1, 1]) {
        ctx.box(1.50, 0.10, 0.11, m.wood, bx + 0.01 * sz, py, bz + sz * 0.66, { parent: beds, rot: [0, 0.015 * sz, 0] });
        ctx.box(1.50, 0.028, 0.035, m.woodDark, bx + 0.01 * sz, py + 0.062, bz + sz * 0.66, { parent: beds, cast: false });
      }
      for (const sx of [-1, 1]) ctx.box(0.11, 0.10, 1.22, m.wood, bx + sx * 0.70, py + 0.004, bz, { parent: beds, rot: [0, 0.02 * sx, 0] });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        ctx.box(0.145, 0.155, 0.145, m.woodDark, bx + sx * 0.70, 0.535, bz + sz * 0.66, { parent: beds });
        ctx.sphere(0.023, m.brass, bx + sx * 0.70, 0.617, bz + sz * 0.66, { parent: beds, seg: 6, cast: false });
      }
      // Three long ridged rows with dark furrow ditches between them.
      for (const fx of [-0.4, 0, 0.4]) ctx.cyl(0.075, 0.075, 1.0, furrowMat, bx + fx, 0.552, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], seg: 8, cast: false });
      for (const fx of [-0.2, 0.2]) ctx.box(0.07, 0.018, 1.0, inkMat, bx + fx, 0.548, bz, { parent: beds, cast: false });
      // sprout ring + glow seed + bean pods on the middle row
      ctx.torus(0.19, 0.024, accentGlow, bx, 0.567, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], cast: false });
      ctx.sphere(0.045, m.glow, bx, 0.58, bz, { parent: beds, seg: 8, cast: false });
      for (let k = 0; k < 3; k += 1) {
        const ga = k * 2.1 + 0.5;
        ctx.sphere(0.042, m.leafGold, bx + Math.cos(ga) * 0.13, 0.556, bz + Math.sin(ga) * 0.13, { parent: beds, scale: [1.35, 0.7, 0.95], rot: [0, ga, 0], seg: 7, cast: false });
      }
      // bean teepee on the back (north) edge
      const tip = [bx, 0.98, bz - 0.46];
      for (const [px, pz] of [[-0.34, -0.54], [0.32, -0.56], [0.02, -0.64]]) {
        ctx.beam([bx + px, 0.54, bz + pz], [tip[0] + px * 0.08, tip[1], tip[2] - 0.02], 0.024, 0.016, m.wood, { parent: beds, seg: 6 });
      }
      ctx.torus(0.065, 0.016, m.clothCream, tip[0], tip[1] - 0.015, tip[2] - 0.01, { parent: beds, rot: [Math.PI / 2, 0, 0], seg: 10, cast: false });
      for (const [ly, lz] of [[0.72, -0.52], [0.86, -0.5], [0.62, -0.46]]) {
        ctx.leaf(bx - 0.12, ly, bz + lz, m.leaf, 0.5, [0.3, 0.8 + ly, 0.2], beds);
        ctx.leaf(bx + 0.13, ly + 0.05, bz + lz + 0.03, m.leaf, 0.44, [-0.3, -0.7, -0.2], beds);
      }
      for (const [py2, pz2] of [[0.7, -0.5], [0.84, -0.49], [0.96, -0.47]]) ctx.sphere(0.03, m.leafGold, bx + 0.05, py2, bz + pz2, { parent: beds, scale: [0.8, 1.5, 0.8], seg: 6, cast: false });
      // twine ball + painted wooden label stake
      ctx.sphere(0.07, m.clothCream, bx + 0.5, 0.615, bz + 0.52, { parent: beds, seg: 9 });
      ctx.torus(0.074, 0.016, m.brass, bx + 0.5, 0.615, bz + 0.52, { parent: beds, rot: [0.3, 0.2, 0.1], seg: 10, cast: false });
      ctx.cyl(0.02, 0.026, 0.3, m.woodDark, bx - 0.48, 0.69, bz + 0.46, { parent: beds, seg: 6 });
      ctx.box(0.22, 0.13, 0.03, m.clothCream, bx - 0.48, 0.83, bz + 0.47, { parent: beds, rot: [0, 0.2, 0.05] });
      // young bean sprouts on the outer ridges (decorative, non-blocking)
      ctx.plant(bx - 0.4, 0.6, bz + 0.2, spec.crops[0], { parent: beds, growth: 0.45, seed: 20 + num });
      ctx.plant(bx + 0.42, 0.6, bz - 0.16, spec.crops[1], { parent: beds, growth: 0.38, seed: 40 + num });
    } else if (spec.pattern === 'criss') {
      // ---- 2. Pea lattice: a river-pebble kerb, diamond cross-ridges and a
      //         lean-to lattice of slats and twine at the back. ----
      ctx.box(1.44, 0.09, 1.24, inkMat, bx, 0.45, bz, { parent: beds, cast: false });
      ctx.box(1.38, 0.075, 1.18, tilledMat, bx, 0.5, bz, { parent: beds, cast: false });
      for (const off of [-0.2, 0.2]) {
        ctx.beam([bx - 0.56, 0.545, bz - 0.42 + off], [bx + 0.56, 0.545, bz + 0.42 + off], 0.036, 0.036, furrowMat, { parent: beds, seg: 6, cast: false });
        ctx.beam([bx - 0.56, 0.545, bz + 0.42 + off], [bx + 0.56, 0.545, bz - 0.42 + off], 0.036, 0.036, furrowMat, { parent: beds, seg: 6, cast: false });
      }
      // river-pebble kerb around all four sides
      const pebbleMats = [m.stonePale, m.ceramic, m.stoneWet, m.stonePale, m.stonePale];
      let pi = 0;
      const peb = (px, pz, s = 1) => {
        const mat = pebbleMats[pi % pebbleMats.length]; pi += 1;
        ctx.ico(0.055 * s, mat, px, 0.545, pz, { parent: beds, scale: [1.25, 0.62, 0.95], rot: [0, pi * 1.3, 0.1], detail: 0, cast: false });
      };
      for (let k = 0; k < 7; k += 1) {
        const px = bx - 0.67 + k * 0.223;
        peb(px, bz + 0.645, 0.9 + (k % 3) * 0.13);
        peb(px + 0.06, bz - 0.645, 0.85 + ((k + 1) % 3) * 0.14);
      }
      for (let k = 0; k < 5; k += 1) {
        const pz = bz - 0.47 + k * 0.235;
        peb(bx - 0.69, pz, 0.88 + (k % 2) * 0.18);
        peb(bx + 0.69, pz, 0.9 + ((k + 1) % 2) * 0.16);
      }
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.ico(0.1, pi % 2 ? m.stonePale : m.stoneWet, bx + sx * 0.7, 0.56, bz + sz * 0.655, { parent: beds, scale: [1.15, 0.66, 1.0], rot: [0.1, sx * 0.7, 0], detail: 0, cast: false });
      // sprout ring + glow seed + pebble glyph
      ctx.torus(0.19, 0.024, accentGlow, bx, 0.562, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], cast: false });
      ctx.sphere(0.045, m.glow, bx, 0.576, bz, { parent: beds, seg: 8, cast: false });
      for (let k = 0; k < 6; k += 1) {
        const ga = k * (TAU / 6) + 0.2;
        ctx.ico(0.04, k % 2 ? accentMat : m.ceramic, bx + Math.cos(ga) * 0.27, 0.556, bz + Math.sin(ga) * 0.27, { parent: beds, scale: [1.1, 0.62, 0.9], rot: [0, ga, 0], detail: 0, cast: false });
      }
      // lean-to pea lattice on the back edge
      for (const sx of [-1, 1]) ctx.beam([bx + sx * 0.58, 0.54, bz - 0.58], [bx + sx * 0.5, 1.16, bz - 0.66], 0.03, 0.024, m.wood, { parent: beds, seg: 6 });
      for (const h of [0.76, 0.9, 1.04, 1.16]) {
        const w = 0.56 - (h - 0.54) * 0.08;
        ctx.beam([bx - w, h, bz - 0.58 - (h - 0.54) * 0.13], [bx + w, h, bz - 0.58 - (h - 0.54) * 0.13], 0.016, 0.016, m.wood, { parent: beds, seg: 5, cast: false });
      }
      for (const dir of [-1, 1]) ctx.beam([bx + dir * 0.5, 0.6, bz - 0.58], [bx - dir * 0.44, 1.14, bz - 0.655], 0.014, 0.014, m.clothCream, { parent: beds, seg: 5, cast: false });
      for (const [lx, ly, lz] of [[-0.3, 0.82, -0.61], [0.24, 0.94, -0.62], [-0.1, 1.06, -0.63]]) {
        ctx.leaf(bx + lx, ly, bz + lz + 0.02, m.leaf, 0.46, [0.2, lx * 4, 0.25], beds);
        ctx.sphere(0.032, accentGlow, bx + lx + 0.08, ly + 0.06, bz + lz + 0.03, { parent: beds, seg: 6, cast: false });
      }
      // twine spool and a low painted label stake at the front corners
      ctx.cyl(0.055, 0.055, 0.09, m.wood, bx + 0.46, 0.6, bz + 0.52, { parent: beds, seg: 10 });
      ctx.cyl(0.042, 0.042, 0.08, m.clothCream, bx + 0.46, 0.6, bz + 0.52, { parent: beds, seg: 10, cast: false });
      ctx.cyl(0.018, 0.022, 0.26, m.wood, bx - 0.44, 0.67, bz + 0.5, { parent: beds, seg: 6 });
      ctx.box(0.16, 0.1, 0.025, accentMat, bx - 0.44, 0.8, bz + 0.5, { parent: beds, rot: [0, 0.25, 0.04] });
      ctx.plant(bx - 0.34, 0.55, bz - 0.28, spec.crops[0], { parent: beds, growth: 0.44, seed: 20 + num });
      ctx.plant(bx + 0.36, 0.55, bz + 0.26, spec.crops[1], { parent: beds, growth: 0.36, seed: 40 + num });
    } else if (spec.pattern === 'ring') {
      // ---- 3. Radish ring: a round raised disc inside a ring of kerb stones,
      //         concentric furrows, leaf marks and a basket of radishes. ----
      ctx.cyl(0.64, 0.70, 0.06, m.brickDark, bx, 0.45, bz, { parent: beds, seg: 24, cast: false });
      ctx.cyl(0.60, 0.65, 0.085, tilledMat, bx, 0.505, bz, { parent: beds, seg: 24, cast: false });
      ctx.torus(0.63, 0.045, furrowMat, bx, 0.548, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], seg: 26, cast: false });
      for (let k = 0; k < 14; k += 1) {
        const a = k * (TAU / 14) + 0.1;
        const r = 0.70 + (k % 3) * 0.015;
        ctx.ico(0.07 + (k % 2) * 0.016, k % 3 === 0 ? m.stoneWet : m.stonePale, bx + Math.cos(a) * r, 0.56, bz + Math.sin(a) * r, { parent: beds, scale: [1.3, 0.72, 0.95], rot: [0.1, -a, 0.08], detail: 0, cast: false });
      }
      ctx.torus(0.42, 0.045, furrowMat, bx, 0.552, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], seg: 24, cast: false });
      ctx.torus(0.25, 0.04, furrowMat, bx, 0.556, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], seg: 18, cast: false });
      for (let sp = 0; sp < 4; sp += 1) {
        const sa = sp * (Math.PI / 2) + 0.4;
        ctx.box(0.24, 0.024, 0.07, furrowMat, bx + Math.cos(sa) * 0.51, 0.55, bz + Math.sin(sa) * 0.51, { parent: beds, rot: [0, -sa, 0], cast: false });
      }
      ctx.torus(0.13, 0.022, accentGlow, bx, 0.566, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], cast: false });
      ctx.sphere(0.045, m.glow, bx, 0.578, bz, { parent: beds, seg: 8, cast: false });
      for (const s of [-1, 1]) ctx.leaf(bx + s * 0.04, 0.552, bz + 0.13, accentMat, 0.42, [-Math.PI / 2 + 0.12, 0.9 + s * 0.6, s * 0.5], beds);
      for (const s of [-1, 1]) ctx.leaf(bx + s * 0.16, 0.552, bz - 0.1, accentMat, 0.36, [-Math.PI / 2 + 0.1, -0.8 + s * 0.5, s * 0.4], beds);
      // harvest basket on the front-right rim with radishes peeking out
      const bk = ctx.group('Radish basket', bx + 0.42, 0.56, bz + 0.5, beds);
      bk.userData.noBlocker = true;
      ctx.cyl(0.16, 0.12, 0.12, m.wood, 0, 0.07, 0, { parent: bk, seg: 10 });
      ctx.torus(0.155, 0.018, m.woodDark, 0, 0.13, 0, { parent: bk, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
      ctx.torus(0.13, 0.014, m.woodDark, 0, 0.22, 0, { parent: bk, rot: [Math.PI / 2, 0, 0], arc: Math.PI, seg: 10, cast: false });
      for (const [rx, rz] of [[-0.05, 0.02], [0.05, 0.03], [0.0, -0.05]]) {
        ctx.sphere(0.055, m.coral, rx, 0.155, rz, { parent: bk, scale: [0.8, 1.0, 0.8], seg: 8, cast: false });
        ctx.cone(0.035, 0.09, m.leaf, rx, 0.24, rz, { parent: bk, seg: 6, cast: false });
      }
      // low leaf-marked bed marker
      ctx.cyl(0.02, 0.026, 0.24, m.woodDark, bx - 0.42, 0.66, bz + 0.48, { parent: beds, seg: 6 });
      ctx.leaf(bx - 0.42, 0.82, bz + 0.49, accentMat, 0.46, [0.2, 0.4, 0.35], beds);
      ctx.plant(bx - 0.26, 0.558, bz + 0.24, spec.crops[0], { parent: beds, growth: 0.42, seed: 20 + num });
      ctx.plant(bx + 0.26, 0.558, bz - 0.22, spec.crops[1], { parent: beds, growth: 0.36, seed: 40 + num });
    } else {
      // ---- 4. Tomato mound: a dry-stone octagon around a two-tier mound,
      //         spiral furrow terraces, a tripod wire cage and a sunk olla. ----
      const R = 0.62;
      for (let k = 0; k < 8; k += 1) {
        const a = k * (TAU / 8) + Math.PI / 8;
        const px = bx + Math.cos(a) * R, pz = bz + Math.sin(a) * R;
        const tall = k % 2 === 0 ? 0.17 : 0.13;
        ctx.box(0.34, tall, 0.11, k % 3 === 0 ? m.stoneWet : (k % 2 ? m.stoneDark : m.stonePale), px, 0.42 + tall / 2, pz, { parent: beds, rot: [0, -a + Math.PI / 2, 0.02 * (k % 2 ? 1 : -1)] });
      }
      for (let k = 0; k < 4; k += 1) {
        const a = k * (TAU / 4) + 0.3;
        ctx.sphere(0.07, m.stonePale, bx + Math.cos(a) * R, 0.6, bz + Math.sin(a) * R, { parent: beds, scale: [1.15, 0.7, 1.0], seg: 7, cast: false });
      }
      ctx.sphere(0.45, tilledMat, bx, 0.52, bz, { parent: beds, scale: [1.16, 0.32, 1.0], seg: 14, cast: false });
      ctx.sphere(0.27, tilledMat, bx, 0.62, bz, { parent: beds, scale: [1.2, 0.36, 1.05], seg: 12, cast: false });
      ctx.torus(0.45, 0.04, furrowMat, bx, 0.592, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], arc: Math.PI * 1.55, seg: 22, cast: false });
      ctx.torus(0.28, 0.035, furrowMat, bx, 0.668, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], arc: Math.PI * 1.35, seg: 18, cast: false });
      ctx.torus(0.14, 0.028, accentGlow, bx, 0.705, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], cast: false });
      ctx.sphere(0.045, m.glow, bx, 0.716, bz, { parent: beds, seg: 8, cast: false });
      for (let k = 0; k < 5; k += 1) {
        const ga = k * (TAU / 5) + 0.3;
        ctx.sphere(0.045, accentMat, bx + Math.cos(ga) * 0.2, 0.702, bz + Math.sin(ga) * 0.2, { parent: beds, scale: [1.1, 0.55, 0.84], rot: [0, -ga, 0], seg: 7, cast: false });
      }
      const apex = [bx, 1.12, bz];
      for (let k = 0; k < 3; k += 1) {
        const a = k * (TAU / 3) + 0.6;
        ctx.beam([bx + Math.cos(a) * 0.34, 0.63, bz + Math.sin(a) * 0.34], [apex[0] + Math.cos(a) * 0.05, apex[1], apex[2] + Math.sin(a) * 0.05], 0.016, 0.012, m.iron, { parent: beds, seg: 5 });
      }
      ctx.torus(0.1, 0.014, m.iron, bx, 1.1, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
      ctx.torus(0.22, 0.013, m.iron, bx, 0.86, bz, { parent: beds, rot: [Math.PI / 2, 0, 0], seg: 14, cast: false });
      // sunk terracotta olla at the front-left rim
      ctx.sphere(0.11, m.terracotta, bx - 0.46, 0.54, bz + 0.44, { parent: beds, scale: [1, 0.85, 1], seg: 10 });
      ctx.cyl(0.045, 0.06, 0.08, m.terracotta, bx - 0.46, 0.64, bz + 0.44, { parent: beds, seg: 8 });
      ctx.torus(0.05, 0.014, m.brass, bx - 0.46, 0.685, bz + 0.44, { parent: beds, rot: [Math.PI / 2, 0, 0], seg: 10, cast: false });
      for (const [fx, fz] of [[0.26, 0.2], [-0.24, 0.18], [0.1, -0.3]]) ctx.sphere(0.028, m.clothCream, bx + fx, 0.66, bz + fz, { parent: beds, seg: 6, cast: false });
      ctx.plant(bx - 0.26, 0.6, bz + 0.22, spec.crops[0], { parent: beds, growth: 0.42, seed: 20 + num });
      ctx.plant(bx + 0.26, 0.6, bz - 0.2, spec.crops[1], { parent: beds, growth: 0.36, seed: 40 + num });
    }
    // round numbered brass badge standing on the front edging, facing the camera
    ctx.cyl(0.118, 0.118, 0.035, m.brass, bx, 0.565, bz + 0.755, { parent: beds, rot: [Math.PI / 2, 0, 0], seg: 16, cast: false });
    const badgeMat = numberMat(num);
    if (badgeMat) ctx.plane(0.2, 0.2, badgeMat, bx, 0.565, bz + 0.775, { parent: beds, cast: false, receive: false });
    else ctx.sphere(0.05, accentMat, bx, 0.565, bz + 0.775, { parent: beds, seg: 8, cast: false });
  }
  // Numbered corner stakes 1-4 on the bed rim, each with a painted tile that
  // faces the platform camera (+z). 1/2 on the north row, 3/4 on the south.
  for (const [sx, sz, num] of [[-1, -1, 1], [1, -1, 2], [-1, 1, 3], [1, 1, 4]]) {
    const px = sx * 1.88, pz = sz * 1.58;
    const spec = STARTER_SQUARES[num - 1];
    ctx.cyl(0.04, 0.055, 0.72, m.woodDark, px, 0.8, pz, { parent: beds, seg: 7, rot: [0, 0, -sx * 0.04] });
    ctx.box(0.43, 0.43, 0.055, new THREE.MeshStandardMaterial({ name: `Starter stake rim ${num}`, color: spec.accent, roughness: 0.62 }), px, 1.24, pz, { parent: beds, rot: [0, 0, -sx * 0.04 + 0.05] });
    ctx.sphere(0.05, m.brass, px, 1.5, pz, { parent: beds, seg: 8 });
    const tileMat = numberMat(num);
    if (tileMat) {
      ctx.plane(0.37, 0.37, tileMat, px, 1.24, pz + 0.034, { parent: beds, rot: [0, 0, -sx * 0.04 + 0.05], cast: false, receive: false });
    } else {
      ctx.box(0.24, 0.24, 0.02, m.ceramic, px, 1.24, pz + 0.038, { parent: beds, cast: false });
    }
  }
  addStarterBedDecor(ctx, beds);

  // Greenhouse: iron-and-brass arched glass house crowded with wet leaves.
  // It now stands wholly on the terrace garden (z 6.7..10.0), just south of
  // the Canopy hand-tow road that leaves east along z = 4.5, so the platform
  // deck behind it stays clear for walking and looping.
  const gh = ctx.group('Greenhouse', 13.8, 0.48, 8.35);
  const ghD = 3.3, ghH = ghD / 2, ghPostZ = ghH - 0.27, ghGlassZ = ghH + 0.04;
  // The brick base is laid as three abutting slabs: a wide centre (hidden
  // from the auto-collider by the anchor apron) and two 0.7 m end kerbs whose
  // centres sit just outside that apron, so their colliders close the rim
  // and the player cannot stand inside the brickwork from the east or west.
  ctx.box(0.7, 0.72, ghD, m.brickDark, -3.25, 0.36, 0, { parent: gh });
  ctx.box(5.8, 0.72, ghD, m.brickDark, 0, 0.36, 0, { parent: gh });
  ctx.box(0.7, 0.72, ghD, m.brickDark, 3.25, 0.36, 0, { parent: gh });
  ctx.box(6.85, 0.13, ghD - 0.3, m.stoneWet, 0, 0.78, 0, { parent: gh });
  for (let i = 0; i < 5; i++) {
    const x = -3.0 + i * 1.5;
    ctx.box(0.11, 2.75, 0.12, m.brass, x, 2.15, ghPostZ, { parent: gh });
    ctx.box(0.11, 2.75, 0.12, m.brass, x, 2.15, -ghPostZ, { parent: gh });
    ctx.torus(1.42, 0.075, m.brass, x, 3.1, 0, { parent: gh, rot: [0, Math.PI / 2, 0], arc: Math.PI });
  }
  for (const y of [1.05, 2.05, 3.05]) {
    ctx.box(6.7, 0.075, 0.10, m.brass, 0, y, ghPostZ, { parent: gh });
    ctx.box(6.7, 0.075, 0.10, m.brass, 0, y, -ghPostZ, { parent: gh });
  }
  ctx.box(6.75, 0.09, 0.1, m.brass, 0, 3.92, 0, { parent: gh });
  // Curved roof glazing panels with a couple of missing panes.
  for (let i = 0; i < 8; i++) {
    for (let side = -1; side <= 1; side += 2) {
      if ((i === 2 && side === 1) || (i === 5 && side === -1)) continue;
      const a = side * 0.62 + 0.04;
      ctx.plane(1.42, 1.5, m.glass, -2.8 + i * 0.8, 3.60, side * 0.72,
        { parent: gh, rot: [-Math.PI / 2 + side * 0.86, 0, 0], cast: false });
    }
  }
  for (let i = 0; i < 5; i++) {
    // Front (south) and back (north) glass walls; the centre front pane is
    // missing (the doorway the pointer can see through) and one back pane too.
    if (i !== 2) ctx.plane(1.26, 2.72, m.glass, -2.8 + i * 1.4, 2.17, ghGlassZ, { parent: gh, cast: false });
    if (i !== 3) ctx.plane(1.26, 2.72, m.glass, -2.8 + i * 1.4, 2.17, -ghH + 0.02, { parent: gh, cast: false });
  }
  // Plants inside, including a warm hanging lamp.
  const greenhousePlantCount = Math.max(6, Math.round(13 * ctx.q));
  for (let i = 0; i < greenhousePlantCount; i++) {
    const px = -2.8 + ctx.rand() * 5.6;
    const pz = -1.1 + ctx.rand() * 2.2;
    if (i % 4 === 0) ctx.tree(px, pz, { parent: gh, y: 0.86, scale: 0.33, style: i % 2 ? 'gold' : 'round', seed: i + 30 });
    else ctx.plant(px, 0.86, pz, ['bell', 'reed', 'bean', 'hinge'][i % 4], { parent: gh, growth: 0.9 + ctx.rand() * 0.3, scale: 0.95 });
  }
  addPlanter(ctx, -1.6, 0.86, 1.0, 2.25, 0.58, 'fern', { parent: gh });
  ctx.lamp(0.8, 3.05, 0.3, { parent: gh, style: 'hanging', color: 0xffc465, light: true, intensity: 2.0, distance: 9, seed: 12 });

  // Kettle room, its noisy stove, the refuge door and warm window.
  // The house stands wholly on the terrace garden, south of the platform's
  // last paving row (z 6.05): its back wall is at z 6.7 and the roof overhang
  // (d + 0.45) stops at z 6.395, so nothing of it projects over the deck. It
  // is a long, shallow station house (7.6 x 2.8) whose door, kitchen bay and
  // stove still face the south walk strip at z 9.5, keeping the stove/door
  // anchors where the standing strip at z 11.3..11.5 can reach them. The
  // west side is kept east of the Lantern Ice Road lane (x = -15, clear
  // corridor -16.76..-13.24) so the road never runs through a wall.
  const kettle = ctx.group('Kettle room', -8.2, 0.48, 8.1);
  const face = 1.4; // local z of the front wall (world z 9.5)
  // Shingled roof: painted courses of clay tiles (canvas) instead of a flat slab.
  const shingleTex = makeShingleTexture();
  const shingleMat = shingleTex
    ? new THREE.MeshStandardMaterial({ name: 'Kettle shingle roof', map: shingleTex, roughness: 0.92, metalness: 0 })
    : m.terracotta;
  addSimpleHouse(ctx, 0, 0, 7.6, 2.8, 3.3, {
    parent: kettle, chimney: true, lamp: false, windows: false, roofHeight: 1.35, name: 'Kettle shelter', shell: true,
    backThickness: 0.8, door: { x: 1.1, halfWidth: 0.715, spring: 2.45 }, plinthRing: true, roof: shingleMat,
  });
  // Two windows on the clear wall strips: the warm one between the west
  // corner (local -3.8) and the kitchen bay (local -2.55), the cool one
  // between the arch (local 1.975) and the east corner (local 3.8). Neither
  // overlaps the bay, the door or a planter any more.
  addWindow(ctx, -3.15, 1.9, face + 0.035, 0.62, 0.72, { parent: kettle });
  addWindow(ctx, 2.9, 1.9, face + 0.035, 0.62, 0.72, { parent: kettle, cool: true });
  // Round-headed doorway: brick arch ring on brick jambs with stone feet,
  // timber liners and a stone threshold. The plank door stands swung open
  // into the room along the east side, so the keeper's room is enterable.
  ctx.torus(0.875, 0.16, m.brick, 1.1, 2.45, face + 0.10, { parent: kettle, arc: Math.PI });
  for (const sx of [-1, 1]) {
    ctx.box(0.24, 2.45, 0.30, m.brick, 1.1 + sx * 0.86, 1.225, face + 0.06, { parent: kettle });
    ctx.box(0.30, 0.18, 0.38, m.stoneDark, 1.1 + sx * 0.86, 0.09, face + 0.08, { parent: kettle });
    ctx.box(0.08, 2.40, 0.24, m.woodDark, 1.1 + sx * 0.755, 1.2, face + 0.12, { parent: kettle });
  }
  // Threshold and stoop, laid as abutting slabs that step down cleanly:
  // threshold top 0.10 (z 1.27..1.59, just proud of the room floor at 0.08),
  // landing top 0.085 (z 1.59..2.03), lower step top 0.05 (z 2.03..2.47),
  // then the terrace. Nothing reaches back into the room and no two tops are
  // coplanar, so the door-to-floor seam stays clean with no z-fighting.
  ctx.box(1.58, 0.1, 0.32, m.stoneDark, 1.1, 0.05, 1.43, { parent: kettle });
  ctx.box(1.46, 0.016, 0.27, m.stoneWet, 1.1, 0.108, 1.435, { parent: kettle, cast: false });
  ctx.box(2.1, 0.085, 0.44, m.stoneDark, 1.1, 0.0425, 1.81, { parent: kettle });
  ctx.box(1.84, 0.02, 0.34, m.stonePale, 1.1, 0.094, 1.81, { parent: kettle, cast: false });
  ctx.box(2.42, 0.05, 0.44, m.stoneDark, 1.1, 0.025, 2.25, { parent: kettle });
  ctx.box(2.16, 0.018, 0.34, m.stonePale, 1.1, 0.059, 2.25, { parent: kettle, cast: false });
  // Keeper's room and broken door: their own group at the same world spot
  // as the house (not a child of the fading 'Kettle room' group), so the
  // room stays solid, bright and readable when Purl walks inside and the
  // roof/walls ghost.
  const keeperRoom = ctx.group('Keeper room interior', -8.2, 0.48, 8.1);
  addKeeperRoom(ctx, keeperRoom);
  addBrokenDoor(ctx, keeperRoom);
  // Open kitchen bay (timber surround, tiled back wall, shelves, hanging
  // copperware, gingham curtain) with the stove and kettle in front of it.
  addKitchenBay(ctx, kettle, face);
  ctx.box(1.3, 0.66, 0.65, m.iron, -1.65, 0.95, face + 0.38, { parent: kettle });
  ctx.box(1.14, 0.05, 0.55, m.iron, -1.65, 1.3, face + 0.38, { parent: kettle });        // stove top plate
  ctx.box(0.5, 0.34, 0.04, m.iron, -1.65, 0.66, face + 0.71, { parent: kettle });          // firebox door
  ctx.sphere(0.035, m.brass, -1.44, 0.66, face + 0.74, { parent: kettle, seg: 7 });        // door knob
  for (const gx of [-0.17, 0, 0.17]) ctx.box(0.025, 0.05, 0.03, m.woodDark, -1.65 + gx, 0.44, face + 0.72, { parent: kettle, cast: false });
  ctx.sphere(0.24, m.copper, -1.65, 1.43, face + 0.38, { parent: kettle, scale: [1.12, 0.82, 0.9], seg: 12 });
  ctx.tube([[-1.65, 1.55, face + 0.38], [-1.55, 1.83, face + 0.38], [-1.38, 1.72, face + 0.48]], 0.035, m.brass, { parent: kettle, segments: 8 });
  ctx.torus(0.16, 0.035, m.brass, -1.65, 1.68, face + 0.38, { parent: kettle, rot: [0, 0, 0], arc: Math.PI });
  // Steam motivates the kettle anchor with soft translucent puffs.
  const puffs = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.18, depthWrite: false });
    const puff = ctx.sphere(0.13 + i * 0.03, mat, -1.4, 1.92 + i * 0.25, face + 0.48, { parent: kettle, cast: false, seg: 8 });
    puffs.push({ puff, baseY: puff.position.y, phase: i * 1.2 });
  }
  ctx.addAnimated(kettle, (t) => {
    puffs.forEach(({ puff, baseY, phase }) => {
      puff.position.y = baseY + ((t * 0.12 + phase * 0.15) % 0.3);
      puff.position.x = -1.4 + Math.sin(t * 0.8 + phase) * 0.1;
    });
  });
  addPlanter(ctx, 3.05, 0, face + 0.15, 1.65, 0.58, 'fern', { parent: kettle });
  // Roof, walls, gutters, quoin stones, sills and ivy for the kettle house.
  addKettleHouseDetails(ctx, kettle, face);
  // Warm window boxes hung on iron brackets BELOW both windows: the box rim
  // tops out at world y 1.86, a clear finger's width under the stone sills
  // (y 1.895..1.975), so no planter ever overlaps a window frame or pane.
  addPlanterSillBoxes(ctx, [[-3.15, false], [2.9, true]], kettle);

  // Clock, rain tank, signs and the open route board.
  // The clock stands forward of the canopy eave (z 4.55), in the open on the
  // platform south of the banners. The third-pass canopy roof is a full-depth
  // plane (z -1.9..3.8, y ~6.6), so at the old z 1.15 spot the roof hid the
  // dial from every platform camera; here the dial is clear of the roof and
  // reads from the platform and both approach lanes.
  addClock(ctx, -9.9, 4.55, 0.56, 0.92);
  // The rain tank now stands in the terrace garden beside the starter beds
  // (it used to sit at (15.5, 2.6) in the middle of the east platform lane,
  // where it only stayed out of sight because the connector carver hid it).
  const tank = ctx.group('Rain tank', 4.6, 0.48, 7.9);
  ctx.cyl(0.85, 0.92, 1.55, m.woodDark, 0, 0.78, 0, { parent: tank, seg: 14 });
  for (const y of [0.28, 0.78, 1.28]) ctx.torus(0.9, 0.055, m.brass, 0, y, 0, { parent: tank, rot: [Math.PI / 2, 0, 0] });
  ctx.cyl(0.73, 0.73, 0.06, m.water, 0, 1.58, 0, { parent: tank, cast: false });
  ctx.tube([[0.35, 1.6, 0], [0.5, 2.2, 0.1], [1.15, 2.3, 0.2], [1.5, 1.2, 0.25]], 0.11, m.copper, { parent: tank, segments: 18 });
  // Clear of the canopy pillars (-7.5 and 3.5), the clock post (-8.5) and
  // the hanging lanterns (-12.4 and -4.2).
  // The name board stands on two planted timber posts with a framed backing:
  // the plaque never floats in mid-air.
  const nameSign = ctx.group('Station name', 0, 0, 0);
  // The board hangs overhead and its two posts stand at the board's ends:
  // the left one hugs the bench's east keep-out and the right one sits in
  // the cup's, so the 0.8 m corridor between the left post and the flag
  // stays clear. The frame itself is walked under, never a corridor blocker.
  nameSign.userData.noBlocker = true;
  for (const sx of [-1.82, 1.82]) {
    ctx.box(0.16, 3.86, 0.16, m.woodDark, -1.6 + sx, 0.56 + 1.93, 2.72, { parent: nameSign });
    ctx.cyl(0.14, 0.18, 0.14, m.brass, -1.6 + sx, 0.56 + 0.07, 2.72, { parent: nameSign, seg: 8 });
    ctx.sphere(0.125, m.brass, -1.6 + sx, 0.56 + 3.94, 2.72, { parent: nameSign, seg: 8 });
    ctx.beam([-1.6 + sx, 3.06, 2.72], [-1.6 + sx, 3.28, 2.80], 0.045, 0.045, m.iron, { parent: nameSign, seg: 5 });
  }
  // The camera looks toward -z, so the plaque sits on the +z face of the frame.
  ctx.box(3.86, 1.42, 0.12, m.woodDark, -1.6, 3.68, 2.80, { parent: nameSign });
  ctx.box(3.66, 1.24, 0.05, m.wood, -1.6, 3.68, 2.875, { parent: nameSign, cast: false });
  for (const sx of [-1.87, 1.87]) for (const sy of [3.04, 4.32]) ctx.box(0.1, 0.1, 0.17, m.brass, -1.6 + sx, sy, 2.85, { parent: nameSign, cast: false });
  addTextPlaque(ctx, 'THE LAST PLATFORM', -1.6, 3.68, 2.905, 3.4, { parent: nameSign, bg: '#f1dfb2', edge: '#8e4028', fg: '#26324e', fontSize: 92 });
  // Route board on the west half of the platform, clear of the Lantern Ice
  // Road lane (x = -15 +- 1.76 when that route opens).
  const board = ctx.group('Route board', -11.6, 0.56, 3.25);
  ctx.box(2.15, 1.38, 0.14, m.woodDark, 0, 1.95, 0, { parent: board });
  // A warm timber lip around the map panel, brass corner caps and a little
  // sprout crest on the top rail.
  ctx.box(2.19, 0.10, 0.05, m.wood, 0, 2.615, 0.075, { parent: board });
  ctx.box(2.19, 0.10, 0.05, m.wood, 0, 1.285, 0.075, { parent: board });
  ctx.box(0.10, 1.44, 0.05, m.wood, -1.045, 1.95, 0.075, { parent: board });
  ctx.box(0.10, 1.44, 0.05, m.wood, 1.045, 1.95, 0.075, { parent: board });
  for (const sx of [-0.99, 0.99]) for (const sy of [1.34, 2.56]) ctx.box(0.13, 0.13, 0.07, m.brass, sx, sy, 0.085, { parent: board, cast: false });
  for (const s of [-1, 1]) ctx.leaf(s * 0.05, 2.66, 0.075, m.brass, 0.2, [0, 0, s * -0.55], board);
  ctx.sphere(0.045, m.brass, 0, 2.70, 0.08, { parent: board, seg: 8 });
  // The panel itself: a painted "Valley Line" map matching the travel atlas.
  const boardTex = makeRouteBoardTexture();
  if (boardTex) {
    const mapMat = new THREE.MeshStandardMaterial({
      name: 'Valley Line board map', map: boardTex, roughness: 0.72, metalness: 0.02,
      emissive: 0x3a2812, emissiveIntensity: 0.34,
    });
    ctx.plane(1.84, 1.073, mapMat, 0, 1.95, 0.074, { parent: board, cast: false, receive: false });
    // two brass tacks pinning the top corners of the sheet
    ctx.sphere(0.035, m.brass, -0.87, 2.44, 0.09, { parent: board, seg: 7, cast: false });
    ctx.sphere(0.035, m.brass, 0.87, 2.44, 0.09, { parent: board, seg: 7, cast: false });
  } else {
    ctx.box(1.84, 1.073, 0.03, m.ceramic, 0, 1.95, 0.08, { parent: board });
  }
  ctx.cyl(0.07, 0.09, 1.3, m.iron, -0.78, 0.65, 0, { parent: board, seg: 7 });
  ctx.cyl(0.07, 0.09, 1.3, m.iron, 0.78, 0.65, 0, { parent: board, seg: 7 });

  // Two-contact teaching bench: clearly separate near pole socket and far
  // pendulum contact, useful for the station-side inspection lesson. It now
  // stands on the open terrace garden behind the platform, between the
  // kettle house and the starter plots, so the west platform lane stays clear.
  const testBench = ctx.group('Two-contact test bench', -1.0, 0.48, 8.8);
  ctx.box(3.15, 0.22, 1.12, m.wood, 0, 0.95, 0, { parent: testBench });
  for (const x of [-1.18, 1.18]) for (const z of [-0.36, 0.36]) {
    ctx.cyl(0.075, 0.10, 0.88, m.iron, x, 0.46, z, { parent: testBench, seg: 7 });
  }
  for (const x of [-0.82, 0.82]) {
    ctx.cyl(0.17, 0.23, 0.18, m.brass, x, 1.14, 0.02, { parent: testBench, seg: 11 });
    ctx.torus(0.16, 0.04, m.iron, x, 1.26, 0.02, { parent: testBench, rot: [Math.PI / 2, 0, 0] });
  }
  ctx.tube([[-0.82, 1.25, 0.02], [-0.5, 2.05, 0.14], [0.8, 2.15, 0.1], [0.82, 1.25, 0.02]], 0.025, m.brass, { parent: testBench, segments: 18 });
  const pendulum = ctx.group('Teaching pendulum', 0.82, 2.02, 0.1, testBench);
  ctx.cyl(0.018, 0.018, 0.70, m.brass, 0, -0.35, 0, { parent: pendulum, seg: 5 });
  ctx.sphere(0.11, m.copper, 0, -0.72, 0, { parent: pendulum, seg: 9 });
  ctx.torus(0.14, 0.035, m.cloth, -0.82, 1.28, 0.02, { parent: testBench, rot: [Math.PI / 2, 0, 0] });
  ctx.addAnimated(testBench, (t) => { pendulum.rotation.z = Math.sin(t * 1.6) * 0.28; });

  // Calibration vane supports: two brass saddle marks sit just apart so their
  // tuning against the Invariant minute owns the filled calibration mark.
  // Moved to the west edge of the terrace garden, just west of the Lantern
  // Ice Road lane, so the vane no longer stands in the lane or on the deck.
  const calibration = ctx.group('Calibration vane supports', -17.8, 0.48, 7.7);
  for (const x of [-0.9, 0.9]) {
    ctx.cyl(0.18, 0.28, 0.24, m.stoneDark, x, 0.12, 0, { parent: calibration, seg: 10 });
    ctx.cyl(0.07, 0.10, 1.04, m.brass, x, 0.69, 0, { parent: calibration, seg: 8 });
    ctx.torus(0.19, 0.05, m.brass, x, 1.27, 0, { parent: calibration, rot: [Math.PI / 2, 0, 0] });
    ctx.sphere(0.12, m.copper, x, 1.53, 0, { parent: calibration, seg: 8 });
  }
  const vane = ctx.group('Borrowed calibration vane', 0, 1.72, 0, calibration);
  ctx.box(2.35, 0.085, 0.16, m.brass, 0, 0, 0, { parent: vane });
  ctx.cone(0.17, 0.46, m.ceramic, -1.36, 0, 0, { parent: vane, rot: [0, 0, Math.PI / 2], seg: 7 });
  ctx.box(0.14, 0.42, 0.08, m.cloth, 1.15, 0.05, 0, { parent: vane, rot: [0, 0, -0.4] });
  ctx.addAnimated(calibration, (t) => { vane.rotation.z = Math.sin(t * 0.8) * 0.055; });

  // Travel gates and the mail-skiff landing read clearly at either edge. Both
  // arches straddle their road (posts either side of the lane, opening along
  // it), and the west one stands just past the seam on stone footings so it
  // never blocks the platform loop at any z.
  addArch(ctx, -19.4, 0.56, 2.0, 2.5, 2.6, { material: m.brickDark, thick: 0.32, brassBand: true, rot: [0, Math.PI / 2, 0], plinth: 0.72 });
  addArch(ctx, 20.25, 0.56, 4.5, 2.35, 2.55, { material: m.woodDark, thick: 0.27, brassBand: true, rot: [0, Math.PI / 2 - 0.1, 0] });
  const landing = ctx.group('Mail-skiff landing', 18.25, 0.56, 1.45);
  ctx.cyl(0.10, 0.15, 1.55, m.brass, -0.75, 0.76, -0.15, { parent: landing, seg: 8 });
  ctx.sphere(0.16, m.brass, -0.75, 1.58, -0.15, { parent: landing, seg: 9 });
  ctx.torus(0.32, 0.065, m.clothCream, -0.42, 0.26, 0.05, { parent: landing, rot: [Math.PI / 2, 0, 0] });
  ctx.torus(0.25, 0.05, m.clothCream, -0.42, 0.36, 0.05, { parent: landing, rot: [Math.PI / 2, 0, 0] });
  ctx.box(1.28, 0.66, 0.78, m.clothCream, 0.55, 0.37, 0.05, { parent: landing, rot: [0, -0.18, 0] });
  ctx.tube([[0.05, 0.68, 0.05], [0.58, 0.92, 0.05], [1.15, 0.65, 0.05]], 0.033, m.brass, { parent: landing, segments: 12 });
  ctx.box(0.88, 0.48, 0.08, m.brass, -0.25, 1.85, -0.14, { parent: landing, rot: [0, 0.04, 0] });
  ctx.box(0.70, 0.30, 0.06, m.ceramic, -0.25, 1.85, -0.085, { parent: landing, rot: [0, 0.04, 0] });
  ctx.tube([[-0.53, 1.86, -0.04], [-0.25, 1.94, -0.04], [0.03, 1.83, -0.04]], 0.018, m.iron, { parent: landing, segments: 8 });

  // Vine fans and tool hooks make the rebuilt rooms lived-in.
  // (Anchored to the kettle room's front wall at z 9.5 and its west face at
  // x -12.0, and to the greenhouse's west face at x 10.2 / z 8.35.)
  for (const [x, y, z, len] of [[-12.05, 2.27, 9.42, 2.2], [-12.04, 3.97, 9.1, 1.6], [9.85, 2.62, 9.65, 1.9]]) {
    ctx.tube([[x, y, z], [x + 0.22, y - len * 0.38, z + 0.08], [x - 0.08, y - len * 0.72, z + 0.04], [x + 0.18, y - len, z]], 0.035, m.moss, { segments: 16 });
    for (let i = 0; i < 6; i++) ctx.leaf(x + (i % 2 ? 0.22 : -0.14), y - 0.25 - i * (len * 0.14), z + 0.08, m.leaf, 0.45, [0.2, i * 1.1, i % 2 ? 0.9 : -0.8]);
  }
  // Tool bench: a freestanding work table out on the terrace east of the
  // kettle door, wholly clear of the front wall (z 9.3..9.5), the doorway
  // (x -7.815..-6.385), the cool-window box and ground planter (x <= -4.33)
  // and the two-contact test bench (x >= -2.58, z <= 9.36). Tools stand on
  // the slab facing the play camera.
  ctx.box(2.15, 0.14, 0.58, m.wood, -3.2, 1.08, 9.9);
  for (const x of [-4.1, -2.3]) for (const z of [9.68, 10.12]) ctx.box(0.11, 1.14, 0.11, m.iron, x, 0.53, z);
  ctx.box(1.9, 0.08, 0.07, m.woodDark, -3.2, 0.97, 9.66, { cast: false });
  for (let i = 0; i < 4; i++) {
    ctx.cyl(0.035, 0.045, 0.62, i % 2 ? m.brass : m.copper, -3.75 + i * 0.38, 1.42, 9.78 + (i % 2) * 0.1, { seg: 6, rot: [0.1, 0, (i - 1.5) * 0.08] });
  }
  ctx.sphere(0.05, m.brass, -2.55, 1.2, 9.82, { seg: 7 });

  addStationCharm(ctx);

  // Wet foliage borders; instanced grass avoids draw-call bloat.
  const laneClear = (x, z) => (z > 1.1 && z < 6.2 && x > -17 && x < 22) || (z > -1.3 && z < 0.8);
  ctx.scatterGrass({ minX: -23, maxX: 23, minZ: -7.5, maxZ: 12.8 }, 330,
    [m.moss, m.leaf, m.leafGold], {
      exclude: (x, z) => laneClear(x, z)
        || (x > -18.8 && x < -14.1 && z > 3.6 && z < 9.0)
        || (x > 5.4 && x < 10.3 && z > 2.0 && z < 9.8)
        || (x > -12.4 && x < -4.0 && z > 6.3 && z < 9.9)
        || (x > 10.0 && x < 17.7 && z > 6.4 && z < 10.3),
      minScale: 0.35, maxScale: 0.95,
    });
  ctx.scatterFlowers({ minX: -22, maxX: 22, minZ: 1.4, maxZ: 13 }, 115,
    [m.cloth, m.lamp, m.leafViolet], {
      exclude: (x, z) => (x > 5.6 && x < 10.1 && z > 2.0 && z < 6.2) || (x > 9.8 && x < 17.7 && z > 6.5 && z < 10.3)
        || (x > -12.4 && x < -4.0 && z > 6.4 && z < 9.9)
        || (x > -18.7 && x < -14.8 && z > 6.4 && z < 9.2),
    });
  // Edge trees and potted fern clusters frame the platform without blocking its route.
  // (The east gold tree used to stand at (22, 2.8) on the platform deck itself,
  // blocking the east seam for z 1.3..4.1; it now frames the east end from
  // beyond the loop tile, clear of every walk rect.)
  // Each edge tree gets its own silhouette (broad umbrella, tall column,
  // gnarled leaner, weeping cascade), exposed roots and a planted foot garden:
  // ferns, wildflowers, leaf litter and toadstools (all visual only).
  for (const [x, z, style, scale, silhouette, sd, ty] of [
    [-21, 8.5, 'round', 1.1, 'broad', 311, 0.42], [-17.6, 10.45, 'gold', 0.84, 'tall', 337, 0.42],
    [20.4, 9.5, 'round', 1.18, 'gnarled', 347, 0.42], [25.6, 8.4, 'gold', 0.84, 'weeping', 359, 0.42],
    [-22, -6.4, 'round', 1.28, 'tall', 373, -0.04], [21, -7.2, 'round', 1.14, 'broad', 389, -0.04],
  ]) {
    ctx.tree(x, z, { style, scale, y: ty, seed: sd, silhouette });
    dressTreeBase(ctx, x, z, scale, ty > 0 ? 0.47 : -0.08, sd);
  }
  // (The old fern at (-18.8, 6.25) reached over the west end of the platform,
  // blocking the loop seam for z 5.3..6.05; it is left out rather than moved,
  // because its wide leaf box would close the calibration vane's south side.)
  for (const [x, z, k] of [[-8.9, 3.2, 'hinge'], [2.1, 7.3, 'bell'], [18.8, 6.9, 'reed']]) {
    ctx.plant(x, 0.56, z, k, { growth: 0.95, scale: 1.15 });
  }
  // Foreground framing masses: large dark leaves at lower corners of the play camera.
  // West leaves stay left of the kettle house front; east leaves start at
  // x 15.4 so the greenhouse's south standing strip (x 12.7..14.9) stays open.
  for (let i = 0; i < 20; i++) {
    const lx = -18.8 + ctx.rand() * 2.6;
    const rx = 15.4 + ctx.rand() * 3.5;
    ctx.leaf(lx, 0.54 + ctx.rand() * 0.78, 10.8 + ctx.rand() * 1.35,
      i % 3 ? m.leaf : m.leafViolet, 1.25 + ctx.rand() * 1.15, [-0.68 + ctx.rand() * 0.38, ctx.rand() * TAU, 0.2]);
    ctx.leaf(rx, 0.5 + ctx.rand() * 0.82, 10.7 + ctx.rand() * 1.4,
      i % 3 ? m.moss : m.leaf, 1.2 + ctx.rand() * 1.1, [-0.68 + ctx.rand() * 0.38, ctx.rand() * TAU, -0.2]);
  }
  for (const [x, z, s, kind] of [[-17.2, 10.9, 1.15, 'fern'], [-13.9, 11.1, 0.95, 'bell'], [15.8, 10.95, 1.12, 'fern'], [19.1, 10.7, 0.98, 'reed']]) {
    ctx.plant(x, 0.48, z, kind, { growth: 0.95, scale: s });
  }
  // The old violet retaining boulders along the terrace's south edge are
  // replaced by a leaning, broken, overgrown post-and-rail fence, with a
  // small half-hidden keeper's cemetery just beyond it (all outside the walk
  // rects, south of z 11.5, so nothing here is walkable or a blocker).
  // The west gap matches the walkable cemetery gate rect (x -12.45..-11.2):
  // posts clear of x -12.5..-11.15 and no rails bridged across it.
  addBrokenFence(ctx, -19.3, 18.4, 11.88, { gaps: [[-12.5, -11.15], [2.4, 3.65]] });
  addKeeperCemetery(ctx, -13.55, 12.75);
  addWildBeyondFence(ctx);
  // North bank beyond the cutting: one loop tile wide (x -19..24) and 28 m
  // deep, meeting the far kerb of the embankment with a seamless forest floor
  // so the view across the tracks is as rich as the south side and runs on
  // into the hills under the fog.
  {
    const northTex = makeForestFloorTexture();
    if (northTex) northTex.repeat.set(5.4, 3.6);
    const northMat = northTex
      ? new THREE.MeshStandardMaterial({ name: 'North wild floor', map: northTex, roughness: 0.97, metalness: 0, color: 0xdfe8da, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
      : new THREE.MeshStandardMaterial({ color: 0x24302c, roughness: 0.97, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    ctx.plane(TILE.width, 28.2, northMat, TILE.centerX, -0.082, -20.05, { rot: [-Math.PI / 2, 0, 0], cast: false, receive: true });
  }
  // Wild trees on both banks (south garden and north wilds), each with its own
  // silhouette, leaf tone, scale and planted base garden.
  for (const [tx, tz, style, sc, sil, sd, ty] of WILD_TREES) {
    ctx.tree(tx, tz, { style, scale: sc, y: ty, silhouette: sil, seed: sd });
    dressTreeBase(ctx, tx, tz, sc, ty > 0 ? ty - 0.005 : -0.075, sd);
  }
  // Roots, fungi, the dragon pond with its mini dragons and snakes, the bog
  // dragon and the north glider, plus the north bank's grass, reeds, boulders,
  // logs, pools and critters.
  dressStationWilds(ctx);
  {
    const northProps = ctx.group('North wild burrows', 0, 0, 0);
    northProps.userData.noBlocker = true;
    for (const [wx, wz, wyaw, wseed] of [[-12.6, -8.0, 0.2, 11], [2.6, -8.4, -0.3, 12], [10.8, -7.9, 0.35, 13], [18.2, -9.4, -0.2, 14]]) {
      addWeaselBurrow(ctx, northProps, wx, wz, wyaw, wseed);
    }
  }
  addBrokenCanopy(ctx);
  // A passing Sailback lives far across the cutting; its animate hook is exposed
  // so the opening sequence can cross the platform shadow.
  const sailback = createCreature('sailback', { materials: m });
  sailback.position.set(-12.5, 0.24, -9.0);
  sailback.scale.setScalar(0.82);
  ctx.addActor('sailback', sailback);
  // Small foreground creatures on the platform.
  const beetle = createCreature('beetle', { materials: m });
  beetle.position.set(-0.8, 0.57, 3.7);
  beetle.scale.setScalar(0.55);
  ctx.addActor('beetle', beetle);
  const crab = createCreature('crab', { materials: m });
  crab.position.set(18.2, 0.58, 2.7);
  crab.scale.setScalar(0.58);
  ctx.addActor('crab', crab);
  ctx.fountainMotes(55, { radiusX: 18, radiusZ: 10, height: 4.5, color: 0xffda9c, size: 0.06, opacity: 0.55 });
  ctx.rain(140, { width: 48, depth: 30, height: 9.5, opacity: 0.18 });

  addAnchors(ctx, [
    ['flag', -2.05, 0.72, 2.35, 'Raise the patched flag', 1.9],
    ['bench', -5.0, 0.78, 2.55, 'Broken waiting-room bench', 1.8],
    ['cup', 0.25, 0.72, 3.42, 'Cracked signal cup', 1.55],
    ['plant', 1.84, 0.72, 3.42, 'Six-handed plant', 1.55],
    ['gutter', 3.9, 0.74, 1.5, 'Bright gutter', 2.1],
    ['drawer', -7.2, 0.78, 4.95, 'Pressure hatch drawer', 1.65],
    ['beds', 7.85, 0.78, 4.05, 'Four starter beds', 2.4],
    ['kettle', -9.85, 1.28, 9.78, 'Kettle stove', 1.75],
    ['greenhouse', 13.8, 1.1, 8.45, 'Botanical greenhouse', 2.6],
    ['shelter', -7.1, 1.05, 9.86, 'Kettle-shelter door', 1.9],
    ['wardGate', -19.0, 0.85, 2.0, 'Way down to the Drowned Ward', 2.0],
    ['canopyGate', 20.2, 0.85, 4.5, 'Hand tow to the Saffron Canopy', 2.0],
    ['benchTest', -1.0, 0.9, 8.8, 'Two-contact test bench', 1.8],
    ['kitchenLamp', -9.75, 2.15, 11.3, 'Kitchen lantern', 1.75],
    ['calibration', -17.85, 1.0, 7.7, 'Calibration vane supports', 1.75],
    ['mapBoard', -11.6, 2.1, 3.42, 'Station route board', 1.8],
    ['ferry', 18.2, 0.85, 1.2, 'Mail-skiff landing', 2.0],
  ]);
}

function addBoardwalk(ctx, x, z, w, d, y, o = {}) {
  const g = ctx.group(o.name ?? 'Boardwalk', x, y, z);
  // Narrow crossings can opt out of the auto-collider pass: their slim rail
  // posts would otherwise become padded square blockers in the lane.
  if (o.noBlocker) g.userData.noBlocker = true;
  const mat = o.material ?? ctx.materials.wood;
  const deckHeight = 0.28 + (o.thickness ?? 0.16);
  // The walking surface is the top of the deck: keep it at y + 0.02 whatever
  // the deck thickness, so Purl never sinks into the boards.
  ctx.box(w, deckHeight, d, mat, 0, -deckHeight / 2 + 0.02, 0, { parent: g });
  ctx.box(w, 0.08, 0.14, ctx.materials.brass, 0, 0.05, -d / 2 + 0.08, { parent: g });
  ctx.box(w, 0.08, 0.14, ctx.materials.brass, 0, 0.05, d / 2 - 0.08, { parent: g });
  const posts = Math.max(2, Math.ceil(w / 4.2));
  for (let i = 0; i <= posts; i++) {
    const px = -w / 2 + (i / posts) * w;
    for (const side of [-1, 1]) {
      if (o.rails === false) continue;
      ctx.cyl(0.058, 0.08, 1.1, ctx.materials.iron, px, 0.48, side * (d / 2 - 0.08), { parent: g, seg: 6 });
    }
  }
  if (o.rails !== false) {
    for (const side of [-1, 1]) {
      ctx.tube([[-w / 2, 1.0, side * (d / 2 - 0.08)], [-w / 4, 0.96, side * (d / 2 - 0.08)], [0, 1.02, side * (d / 2 - 0.08)],
        [w / 4, 0.97, side * (d / 2 - 0.08)], [w / 2, 1.01, side * (d / 2 - 0.08)]], 0.038,
      side > 0 ? ctx.materials.brass : ctx.materials.copper, { parent: g, segments: 24, radial: 5 });
    }
  }
  return g;
}

function addSunkenBuilding(ctx, x, z, w, d, h, o = {}) {
  const g = ctx.group('Flooded dwelling', x, o.y ?? -0.15, z);
  const wall = o.material ?? ctx.materials.stoneDark;
  ctx.box(w, h, d, wall, 0, h / 2, 0, { parent: g });
  ctx.box(w + 0.25, 0.28, d + 0.25, ctx.materials.brickDark, 0, h + 0.08, 0, { parent: g });
  const rows = o.rows ?? 2;
  const cols = o.cols ?? 2;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const wx = -w * 0.28 + (c / Math.max(1, cols - 1)) * w * 0.56;
    const wy = 0.9 + r * 1.35;
    const lit = (r + c + x) % 4 === 0;
    const pane = lit ? ctx.materials.lamp : ctx.materials.glass;
    ctx.box(0.72, 0.74, 0.08, pane, wx, wy, d / 2 + 0.045, { parent: g, cast: false });
    ctx.box(0.88, 0.08, 0.13, ctx.materials.brass, wx, wy + 0.42, d / 2 + 0.06, { parent: g });
    ctx.box(0.88, 0.08, 0.13, ctx.materials.brass, wx, wy - 0.42, d / 2 + 0.06, { parent: g });
  }
  // Successor hammocks stretched between familiar human window frames.
  if (o.hammock) {
    ctx.tube([[-w * 0.46, 2.1, d / 2 + 0.15], [-w * 0.15, 1.72, d / 2 + 0.24], [w * 0.18, 1.72, d / 2 + 0.24], [w * 0.46, 2.1, d / 2 + 0.15]], 0.065,
      o.hammockMaterial ?? ctx.materials.clothCream, { parent: g, segments: 18, radial: 5 });
  }
  if (o.roofClutter) {
    for (let i = 0; i < 4; i++) ctx.ico(0.24 + ctx.rand() * 0.18, i % 2 ? ctx.materials.moss : ctx.materials.stoneDark, -w * 0.3 + i * w * 0.22, h + 0.35, -0.1 + ctx.rand() * 0.3, { parent: g, scale: [1.4, 0.6, 1] });
  }
  return g;
}

function wardBlock(ctx) {
  const m = ctx.materials;
  const surf = districtSurfaces(ctx, 'ward');
  worldGridPlane(ctx, surf.water ?? m.waterDark, 72, 54, 0, 0.02, 0);
  addHills(ctx, [0x23354f, 0x294763, 0x345d6b, 0x486e76], { z: -19, depth: 8, height: 8, radius: 5.7, count: 12 });
  // A maintenance bore at the far left, its comb of turquoise sky slats.
  const bore = ctx.group('Maintenance bore', -21.0, 0.0, -4.0);
  ctx.box(4.6, 7.6, 8.0, surf.masonry ?? m.stoneDark, 0, 3.6, 0, { parent: bore });
  for (let i = 0; i < 6; i++) {
    ctx.box(0.36, 1.36, 0.22, m.glass, -1.6 + i * 0.62, 5.9, 4.08, { parent: bore, cast: false });
  }
  ctx.box(3.2, 3.4, 0.15, m.stoneDark, 0, 2.1, 4.1, { parent: bore });
  ctx.torus(1.05, 0.42, m.iron, 0, 2.1, 4.18, { parent: bore, arc: Math.PI });

  // Three depth planes of drowned housing.
  addSunkenBuilding(ctx, -13.0, -10.8, 5.2, 3.4, 5.8, { material: surf.masonry ?? m.stoneDark, rows: 3, cols: 2, hammock: true, roofClutter: true });
  addSunkenBuilding(ctx, -5.8, -11.9, 6.4, 3.6, 6.8, { material: surf.masonry ?? m.brickDark, rows: 3, cols: 3, hammock: true, roofClutter: true });
  addSunkenBuilding(ctx, 3.8, -10.5, 5.8, 3.4, 5.2, { material: surf.masonry ?? m.stoneDark, rows: 2, cols: 2, hammock: true, roofClutter: true });
  addSunkenBuilding(ctx, 12.3, -9.6, 7.0, 3.8, 7.8, { material: surf.masonry ?? m.brickDark, rows: 4, cols: 3, hammock: false, roofClutter: true });
  // Mid-depth apartment shoulders and bridge arches.
  for (let i = 0; i < 8; i++) {
    const x = -16 + i * 4.4;
    addArch(ctx, x, 0.10, -5.0 - (i % 2) * 1.7, 3.0, 2.6 + (i % 3) * 0.4, {
      material: surf.masonry ?? (i % 2 ? m.brickDark : m.stoneDark), thick: 0.42, brassBand: i % 3 === 0,
    });
  }

  // Main elevated route from the left lift to the mail-skiff landing.
  addBoardwalk(ctx, -8.0, 5.0, 18.0, 2.55, 0.72, { name: 'Upper arcade', material: surf.paving ?? m.stoneWet, rails: true, thickness: 0.46 });
  addBoardwalk(ctx, 10.7, 5.0, 12.0, 2.55, 0.72, { name: 'Ward approach', material: surf.paving ?? m.stoneWet, rails: true, thickness: 0.46 });
  // A grounded floating roof bridges the central gap.
  const roofBridge = ctx.group('Grounded floating roof', 0.95, 0.72, 5.0);
  ctx.sphere(1.6, m.brickDark, 0, -0.16, 0, { parent: roofBridge, scale: [1.5, 0.26, 0.86], seg: 18 });
  for (let i = 0; i < 7; i++) {
    ctx.box(0.14, 0.12, 2.0, i % 2 ? m.brass : m.iron, -1.25 + i * 0.42, 0.22, 0, { parent: roofBridge });
  }
  ctx.torus(0.92, 0.11, m.brass, 0, 0.0, 0, { parent: roofBridge, rot: [Math.PI / 2, 0, 0] });
  // Broken upper arch / roof ribbon above the bridge.
  ctx.torus(1.9, 0.22, m.brickDark, 0.8, 2.0, 1.0, { rot: [0, 0, 0], arc: Math.PI * 1.1 });
  // Two broken piers carry the old arch up out of the flood so its ends do
  // not hang in the air (ends of the 1.1 pi arc sit at x 2.7 / -1.0).
  for (const [px, py] of [[2.7, 2.0], [-1.01, 1.41]]) {
    ctx.box(0.46, py - 0.02, 0.5, m.brickDark, px, 0.02 + (py - 0.02) / 2, 1.0);
    ctx.box(0.62, 0.14, 0.66, m.stoneDark, px, py + 0.02, 1.0);
  }
  ctx.box(0.5, 0.3, 0.85, m.stoneDark, -1.3, 1.92, 1.0);

  // Orange curtain over the flooded building — full of movement.
  const curtain = ctx.group('Orange curtain', 8.2, 2.3, -5.55);
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0xee5128, emissive: 0x621505, emissiveIntensity: 0.5, roughness: 0.76, side: THREE.DoubleSide, map: makeClothGrainTexture(5417) });
  const curtainMesh = ctx.plane(2.2, 3.0, curtainMat, 0, 0, 0, { parent: curtain, cast: true, sx: 7, sy: 10 });
  const cp = curtainMesh.geometry.attributes.position;
  const cbase = new Float32Array(cp.count * 3);
  for (let i = 0; i < cp.count; i++) cbase.set([cp.getX(i), cp.getY(i), cp.getZ(i)], i * 3);
  ctx.addAnimated(curtain, (t) => {
    for (let i = 0; i < cp.count; i++) {
      const x = cbase[i * 3], y = cbase[i * 3 + 1];
      cp.setZ(i, Math.sin(t * 2.0 + y * 3.2 + x * 1.8) * 0.18 * (0.35 + (0.6 - y) / 1.3));
    }
    cp.needsUpdate = true;
  });
  ctx.tube([[7.1, 3.82, -5.45], [8.2, 3.92, -5.45], [9.3, 3.78, -5.45]], 0.055, m.brass, { segments: 10 });

  // Hydraulic bell in a glass vessel on the route.
  const bell = ctx.group('Hydraulic bell', -5.2, 0.72, 4.7);
  ctx.cyl(0.52, 0.62, 0.18, m.stoneDark, 0, 0.09, 0, { parent: bell, seg: 14 });
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3;
    ctx.cyl(0.045, 0.055, 1.32, m.brass, Math.cos(a) * 0.38, 0.75, Math.sin(a) * 0.38, { parent: bell, seg: 6 });
  }
  ctx.torus(0.42, 0.055, m.brass, 0, 1.42, 0, { parent: bell, rot: [Math.PI / 2, 0, 0] });
  ctx.cyl(0.3, 0.43, 0.36, m.glass, 0, 0.82, 0, { parent: bell, cast: false });
  ctx.sphere(0.22, m.brass, 0, 1.03, 0, { parent: bell, scale: [1, 0.9, 1], seg: 12 });
  ctx.cyl(0.08, 0.13, 0.16, m.brass, 0, 0.77, 0, { parent: bell, seg: 8 });
  ctx.sphere(0.09, m.copper, 0, 0.62, 0, { parent: bell, seg: 8 });
  for (let i = 0; i < 3; i++) ctx.torus(0.45 + i * 0.31, 0.025, m.glassWarm, 0, 0.64, 0, { parent: bell, rot: [Math.PI / 2, 0, 0], cast: false });

  // Rope tray launch, its rope anchored to a leaning post.
  const tray = ctx.group('Rope tray', -2.9, 0.72, 5.35);
  ctx.box(2.25, 0.16, 1.25, surf.timber ?? m.wood, 0, 0.08, 0, { parent: tray });
  ctx.box(2.05, 0.08, 1.05, m.water, 0, 0.19, 0, { parent: tray, cast: false });
  for (const x of [-0.9, 0.9]) ctx.torus(0.42, 0.035, m.brass, x, 0.2, 0, { parent: tray, rot: [0, Math.PI / 2, 0], arc: Math.PI });
  ctx.tube([[-1.0, 0.18, 0.5], [-1.15, 0.62, 1.0], [-0.8, 1.8, 1.35], [-0.72, 2.5, 1.55]], 0.032, m.clothCream, { parent: tray, segments: 18 });
  ctx.cyl(0.075, 0.11, 2.5, m.iron, -0.72, 1.25, 1.55, { seg: 7 });
  ctx.sphere(0.13, m.brass, -0.72, 2.55, 1.55, { seg: 8 });

  // Fen's dry ledge with one stepping stone already waiting.
  const ledge = ctx.group('Dry ledge for Fen', 7.5, 0.72, 6.2);
  ctx.box(3.2, 0.32, 1.65, m.stonePale, 0, 0.16, 0, { parent: ledge });
  ctx.box(2.85, 0.13, 1.34, m.brick, 0, 0.36, 0, { parent: ledge });
  ctx.torus(0.76, 0.13, m.brass, 0, 0.18, -0.74, { parent: ledge, arc: Math.PI });
  ctx.tube([[-1.3, 0.48, 0.65], [-0.8, 0.55, 0.7], [0.1, 0.51, 0.7], [1.15, 0.53, 0.65]], 0.035, m.clothCream, { parent: ledge, segments: 14 });
  ctx.ico(0.2, m.iron, -0.62, 0.61, 0.22, { parent: ledge, scale: [0.9, 0.72, 1.1] });
  ctx.ico(0.16, m.iron, 1.0, 0.59, -0.25, { parent: ledge, scale: [1.1, 0.65, 0.86] });
  // Little pendant lamp marks the dry ledge.
  ctx.lamp(1.27, 2.35, -0.5, { parent: ledge, style: 'hanging', color: 0xfcb16c, light: true, intensity: 1.3, distance: 7, seed: 32 });
  ctx.cyl(0.04, 0.045, 1.8, m.brass, 1.27, 3.1, -0.5, { parent: ledge, seg: 6 });

  // Service lift and mismatched three-mark dial at the entry.
  const lift = ctx.group('Ward lift', -16.8, 0.72, 5.05);
  ctx.box(3.4, 4.6, 0.55, m.stoneDark, 0, 2.3, -0.65, { parent: lift });
  addArch(ctx, 0, 0, -0.3, 2.2, 2.3, { parent: lift, material: m.brass, thick: 0.19, brassBand: true });
  ctx.box(2.05, 0.18, 1.25, surf.timber ?? m.woodDark, 0, 0.1, 0.35, { parent: lift });
  for (const x of [-0.86, 0.86]) ctx.cyl(0.035, 0.035, 2.85, m.iron, x, 1.65, -0.3, { parent: lift, seg: 5 });
  ctx.circle(0.54, m.ceramic, 1.86, 1.45, -0.28, { parent: lift });
  ctx.torus(0.58, 0.075, m.brass, 1.86, 1.45, -0.25, { parent: lift });
  for (let i = 0; i < 3; i++) {
    const a = -0.9 + i * 2.0;
    ctx.box(0.08, 0.27, 0.055, i === 1 ? m.cloth : m.brass, 1.86 + Math.sin(a) * 0.28, 1.45 + Math.cos(a) * 0.28, -0.18, {
      parent: lift, rot: [0, 0, -a], cast: false,
    });
  }

  // Mail-skiff pier and water stairs at the east end.
  const pier = ctx.group('Mail-skiff pier', 17.6, 0.72, 4.55);
  ctx.box(3.0, 0.42, 4.2, surf.timber ?? m.woodDark, 0, 0.0, 0, { parent: pier });
  for (let i = 0; i < 5; i++) ctx.box(0.28, 0.09, 4.35, i % 2 ? (surf.timber ?? m.wood) : m.brass, -1.15 + i * 0.58, 0.26, 0, { parent: pier });
  for (const x of [-1.28, 1.28]) {
    ctx.cyl(0.09, 0.12, 1.5, m.brass, x, 0.9, -1.8, { parent: pier, seg: 8 });
    ctx.sphere(0.14, m.brass, x, 1.68, -1.8, { parent: pier, seg: 8 });
  }
  ctx.tube([[1.4, 0.42, 1.65], [1.8, 0.18, 2.4], [2.1, 0.16, 3.4]], 0.025, m.clothCream, { parent: pier, segments: 12 });

  // A second submerged pool tiled with divers and air bell in the back right.
  const pool = ctx.group('Tiled diver pool', 9.3, 0.0, -2.3);
  ctx.circle(2.3, m.stoneDark, 0, 0.12, 0, { parent: pool, rot: [-Math.PI / 2, 0, 0] });
  ctx.circle(1.85, m.water, 0, 0.14, 0, { parent: pool, rot: [-Math.PI / 2, 0, 0] });
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10;
    ctx.box(0.32, 0.04, 0.28, i % 2 ? m.brass : m.glass, Math.sin(a) * 1.45, 0.18, Math.cos(a) * 1.45, { parent: pool, cast: false });
  }
  ctx.torus(0.52, 0.08, m.glassWarm, 0, 1.15, 0, { parent: pool, rot: [Math.PI / 2, 0, 0], cast: false });
  ctx.sphere(0.42, m.glassWarm, 0, 1.12, 0, { parent: pool, scale: [1, 0.5, 1], cast: false });

  // Vegetation reclaims the walkway edges and underwater blocks.
  ctx.scatterGrass({ minX: 10, maxX: 22, minZ: -8, maxZ: 9 }, 120, [m.moss, m.leaf], {
    y: 0.46, exclude: (x, z) => z > 3.3 && z < 6.8, minScale: 0.35, maxScale: 0.85,
  });
  for (let i = 0; i < 20; i++) {
    const x = -19 + ctx.rand() * 9;
    const z = 7.0 + ctx.rand() * 5.0;
    ctx.plant(x, 0.42, z, i % 3 === 0 ? 'reed' : i % 3 === 1 ? 'moss' : 'fern', { growth: 0.8 + ctx.rand() * 0.5, scale: 1.1 });
  }
  for (const [x, z, style] of [[-20, 9.5, 'round'], [22, 9.7, 'violet'], [17.5, -9.3, 'round'], [-19.5, -9.0, 'violet']]) {
    ctx.tree(x, z, { style, scale: 1.05, y: 0.44, bark: surf.bark });
  }
  // Water ripples as real geometry, cheap and legible.
  const ripples = [];
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x9be8df, transparent: true, opacity: 0.23, depthWrite: false, side: THREE.DoubleSide });
    const ring = ctx.torus(0.32, 0.022, mat, -18 + ctx.rand() * 36, 0.18, -7 + ctx.rand() * 17,
      { rot: [Math.PI / 2, 0, 0], cast: false });
    ripples.push({ ring, phase: ctx.rand() * 8 });
  }
  ctx.addAnimated(ctx.root, (t) => {
    ripples.forEach(({ ring, phase }) => {
      const k = 0.72 + ((t * 0.2 + phase) % 1) * 0.9;
      ring.scale.set(k, k, 1);
      ring.material.opacity = 0.25 * (1 - ((t * 0.2 + phase) % 1));
    });
  });
  const keelback = createCreature('keelback', { materials: m });
  keelback.position.set(-3.2, 0.04, -3.3);
  keelback.scale.setScalar(0.72);
  keelback.rotation.y = 0.1;
  ctx.addActor('keelback', keelback, (t) => {
    keelback.userData.animate(t);
    keelback.position.x = -3.2 + Math.sin(t * 0.16) * 1.8;
    keelback.rotation.y = 0.1 + Math.cos(t * 0.16) * 0.1;
  });
  const diver = createCreature('diver', { materials: m });
  diver.position.set(9.2, 0.22, -2.25);
  ctx.addActor('diver', diver);
  ctx.fountainMotes(38, { radiusX: 18, radiusZ: 12, height: 4.2, color: 0x9cf5ee, size: 0.055, opacity: 0.5 });
  ctx.rain(160, { width: 48, depth: 30, height: 9.5, color: 0x9be6e6, opacity: 0.21 });

  addAnchors(ctx, [
    ['bell', -5.2, 1.12, 4.7, 'Hydraulic bell in its glass vessel', 1.8],
    ['tray', -2.9, 1.05, 5.35, 'Rope tray launch', 1.8],
    ['fen', 6.8, 1.25, 6.0, 'Dry ledge above the water', 2.0],
    ['ledge', 7.5, 1.22, 6.2, 'Fen landing', 1.9],
    ['ferry', 17.6, 1.22, 4.55, 'Mail-skiff pier', 2.0],
    ['stones', 9.8, 1.25, 5.8, 'Wet stone-counting ledge', 1.7],
    ['liftDial', -14.95, 2.18, 4.75, 'Three-mark lift dial', 1.8],
  ]);
}

function addRefugeTent(ctx, x, y, z, colorMat, o = {}) {
  const g = ctx.group('Refuge', x, y, z);
  const m = ctx.materials;
  const w = o.w ?? 4.8, d = o.d ?? 3.6, h = o.h ?? 2.6;
  // Curved arch ribs. The west rib still holds its curve; the east rib has
  // buckled at the shoulder, its crown dipped and its foot kicked out, so the
  // refuge reads as a shelter the valley has quietly begun taking back.
  ctx.tube([[-w * 0.38, 0, -d / 2], [-w * 0.38, h * 0.72, -d * 0.32], [-w * 0.38, h, 0], [-w * 0.38, h * 0.72, d * 0.25], [-w * 0.38, 0, d / 2]], 0.075, m.brass, { parent: g, segments: 18 });
  const buckled = ctx.group('Buckled east rib', 0, 0, 0, g);
  buckled.userData.noBlocker = true;
  ctx.tube([[w * 0.38, 0, -d / 2], [w * 0.38 + 0.09, h * 0.6, -d * 0.32], [w * 0.38 - 0.16, h * 0.88, -0.05], [w * 0.38 - 0.05, h * 0.68, d * 0.3], [w * 0.38 + 0.14, 0, d / 2 + 0.1]], 0.075, m.brass, { parent: buckled, segments: 18 });
  // Two sagging canvas slopes meeting at a ridge beam (no flat sheet roof):
  // the eaves sit where the arch ribs end, so the tent reads as a tent. The
  // roof has sagged unevenly: the south slope hangs lower and steeper than
  // the north, and the ridge tilts toward the buckled rib.
  const ridgeY = h + 0.14, eaveY = h * 0.72;
  const run = d / 2 + 0.25, drop = ridgeY - eaveY;
  const slope = Math.atan2(drop, run);
  const slopeLen = Math.hypot(run, drop) + 0.16;
  for (const sd of [1, -1]) {
    const sag = sd > 0 ? 0.11 : 0.02;
    ctx.plane(w + 0.3, slopeLen, colorMat, 0, (ridgeY + eaveY) / 2 - sag, sd * run / 2, {
      parent: g, rot: [-Math.PI / 2 + sd * (slope + (sd > 0 ? 0.05 : -0.02)), 0, 0], cast: true, sx: 4, sy: 4,
    });
  }
  // Ridge beam: a little crooked now, furred with moss.
  ctx.box(w + 0.42, 0.12, 0.14, m.woodDark, 0, ridgeY + 0.03, 0, { parent: g, rot: [0, 0, 0.05] });
  for (const sx of [-w * 0.38, w * 0.38]) ctx.sphere(0.1, m.brass, sx - 0.02, ridgeY + 0.13 - Math.abs(sx) * 0.045, 0, { parent: g, seg: 7 });

  // Decay set dressing: the canvas has gone rotten along the seams and lower
  // edges. Everything here is noBlocker roof wear: stitched patches in odd
  // cloth, dark tears and holes, strips hanging off the south eave, moss
  // spreading down from the ridge, a snapped rib stub and a fallen slat.
  const wear = ctx.group('Refuge roof wear', 0, 0, 0, g);
  wear.userData.noBlocker = true;
  // Point on a slope: u across the roof (-0.5..0.5), f down the slope from
  // the ridge (0) to the eave (1), lifted a hair off the real cloth plane.
  const slopeAngle = (sd) => slope + (sd > 0 ? 0.05 : -0.02);
  const onSlope = (sd, u, f, lift) => {
    const a = slopeAngle(sd);
    const cy = (ridgeY + eaveY) / 2 - (sd > 0 ? 0.11 : 0.02);
    const py = (0.5 - f) * slopeLen;
    return [
      u * (w + 0.3),
      cy + py * sd * Math.sin(a) + Math.cos(a) * lift,
      sd * (run / 2 - py * Math.cos(a) + Math.sin(a) * lift),
    ];
  };
  const cloth = (sd, mat, pw, pl, u, f, rotZ = 0, lift = 0.035) => {
    const [px, py, pz] = onSlope(sd, u, f, lift);
    return ctx.plane(pw, pl, mat, px, py, pz, { parent: wear, rot: [-Math.PI / 2 + sd * slopeAngle(sd), 0, rotZ], cast: false });
  };
  // North slope: moss-edged seam, two odd patches, a brown rot stain.
  cloth(-1, m.moss, 1.25, 0.5, -0.2, 0.82, 0.04);
  cloth(-1, m.woodDark, 0.62, 0.5, 0.26, 0.36, -0.1);
  cloth(-1, m.leafViolet, 0.5, 0.42, -0.34, 0.42, 0.16, 0.04);
  cloth(-1, m.terracotta, 0.46, 0.36, 0.04, 0.68, 0.05, 0.04);
  // South slope (the sagging one): a big tear, a smaller rip, patches over
  // both, and a pale stitched square near the buckled rib.
  cloth(1, m.woodDark, 0.92, 0.62, -0.14, 0.34, 0.12, 0.045);
  cloth(1, m.woodDark, 0.1, 0.3, -0.02, 0.34, -0.08, 0.05);
  cloth(1, m.clothCream, 0.56, 0.46, -0.3, 0.62, -0.14, 0.04);
  cloth(1, m.woodDark, 0.44, 0.36, 0.3, 0.56, 0.2, 0.04);
  cloth(1, m.moss, 1.5, 0.4, 0.06, 0.92, -0.02, 0.04);
  cloth(1, m.leafViolet, 0.36, 0.3, 0.12, 0.2, 0.1, 0.045);
  // Strips of rotten canvas hanging off the south eave and the north corner.
  for (const [u, len, rz, mat] of [[-0.34, 0.62, 0.12, m.moss], [-0.06, 0.9, -0.08, m.woodDark], [0.22, 0.48, 0.16, m.clothCream], [0.4, 0.74, 0.05, m.moss]]) {
    const ex = u * (w + 0.3);
    const strip = ctx.plane(0.3, len, mat, ex, eaveY - 0.2 + 0.08 - len / 2, run - 0.02, { parent: wear, rot: [0.16, 0, rz], cast: false });
    strip.name = 'Torn eave strip';
  }
  for (const [u, len, rz, mat] of [[0.3, 0.55, -0.2, m.woodDark], [-0.2, 0.4, 0.1, m.moss]]) {
    ctx.plane(0.28, len, mat, u * (w + 0.3), eaveY + 0.02 - len / 2, -run + 0.02, { parent: wear, rot: [-0.12, Math.PI, rz], cast: false });
  }
  // Moss cushions along the ridge, thicker toward the buckled rib.
  for (const [mx, mr, ms] of [[-1.7, 0.2, 1.5], [-0.5, 0.16, 1.2], [0.45, 0.24, 1.7], [1.35, 0.2, 1.4], [2.0, 0.15, 1.1]]) {
    ctx.sphere(mr, m.moss, mx, ridgeY + 0.07 - Math.abs(mx) * 0.045, 0.02, { parent: wear, scale: [ms, 0.48, 0.9], seg: 8, cast: false });
  }
  // A snapped rib stub leaning where it fell, and a board hanging by one nail.
  ctx.tube([[w * 0.38 + 0.34, 0, d * 0.26], [w * 0.38 + 0.28, 0.86, d * 0.33], [w * 0.38 + 0.42, 1.42, d * 0.24]], 0.07, m.brass, { parent: wear, segments: 12 });
  ctx.box(1.15, 0.2, 0.12, m.woodDark, w * 0.22, 0.84, -d / 2 + 0.08, { parent: wear, rot: [0, 0, -0.22] });
  ctx.box(0.9, 0.16, 0.11, m.woodDark, -w * 0.3, 0.52, -d / 2 + 0.06, { parent: wear, rot: [0.1, 0.08, 0.3] });

  // Above the bench itself the roof has given up the most: wide ragged tears
  // straight over the seat, bare snapped lath showing through them, a flap of
  // rotten canvas hanging down over the slats, stitched patches in odd cloth
  // and moss sliding off the ridge onto the buckled side.
  cloth(1, m.woodDark, 1.2, 0.6, 0.14, 0.4, 0.06, 0.052);
  cloth(1, m.woodDark, 0.46, 0.38, 0.3, 0.58, -0.14, 0.056);
  cloth(1, m.woodDark, 0.38, 0.26, -0.06, 0.42, 0.22, 0.05);
  cloth(-1, m.woodDark, 0.72, 0.46, 0.12, 0.44, -0.07, 0.05);
  for (let i = 0; i < 4; i += 1) {
    // Bare lath across the hole, snapped and drooping at one end.
    const [lx, ly, lz] = onSlope(1, 0.14, 0.3 + i * 0.07, 0.03);
    ctx.box(1.02 - i * 0.12, 0.045, 0.05, m.woodDark, lx, ly, lz, {
      parent: wear, rot: [-Math.PI / 2 + slopeAngle(1) + 0.02, 0, 0.08 * (i % 2 ? 1 : -1)], cast: false,
    });
  }
  // A flap of the torn south canvas hangs down over the bench slats, with a
  // second strip peeled back beside it.
  const [flx, fly, flz] = onSlope(1, 0.18, 0.6, 0.03);
  const benchFlap = ctx.plane(0.98, 0.84, m.moss, flx, fly - 0.36, flz + 0.05, { parent: wear, rot: [-0.14, 0.05, -0.05], cast: false });
  benchFlap.name = 'Hanging canvas flap over the bench';
  const flapStrip = ctx.plane(0.34, 0.62, m.woodDark, flx - 0.44, fly - 0.24, flz + 0.03, { parent: wear, rot: [0.08, -0.1, 0.2], cast: false });
  flapStrip.name = 'Torn canvas flap';
  // Stained, stitched patches over the bench in odd cloth.
  cloth(1, m.clothCream, 0.72, 0.5, -0.16, 0.66, 0.1, 0.045);
  cloth(1, m.terracotta, 0.5, 0.4, 0.34, 0.34, -0.18, 0.047);
  cloth(-1, m.moss, 0.9, 0.44, 0.18, 0.74, 0.05, 0.044);
  for (const [mx, mr, ms] of [[-0.9, 0.18, 1.3], [0.1, 0.2, 1.5], [0.9, 0.26, 1.6], [1.7, 0.22, 1.4]]) {
    ctx.sphere(mr, m.moss, mx, ridgeY + 0.05 - Math.abs(mx) * 0.045, 0.26, { parent: wear, scale: [ms, 0.5, 1.1], seg: 8, cast: false });
  }

  ctx.box(w * 0.86, 0.25, 0.15, m.wood, 0, 1.0, -d / 2, { parent: g });
  ctx.lamp(0, h - 0.34, 0, { parent: g, style: 'hanging', color: o.color ?? 0xffcf70, light: o.light, intensity: 1.25, distance: 6.5, seed: x + z });
  // Bench slats: one has sagged and twisted off its rail.
  for (let i = 0; i < 3; i++) ctx.box(2.2, 0.10, 0.26, m.wood, 0, i === 2 ? 0.455 : 0.48, 0.12 + i * 0.26, { parent: g, rot: i === 2 ? [0, 0.02, 0.045] : undefined });
  for (const sx of [-0.95, 0.95]) ctx.box(0.12, 0.55, 0.75, m.iron, sx, 0.28, 0.44, { parent: g });
  return g;
}

function canopyBlock(ctx) {
  const m = ctx.materials;
  const surf = districtSurfaces(ctx, 'canopy');
  worldGridPlane(ctx, surf.terrain ?? m.ground, 72, 56, 0, -0.08, 0);
  addHills(ctx, [0x4b3567, 0x573f73, 0x705c77, 0x6e7660], { z: -19, depth: 9, height: 10, radius: 5.8, count: 12 });
  // Mossy embankment with root ridges both sides of the route.
  for (let i = 0; i < 12; i++) {
    const x = -28 + i * 5.2;
    ctx.sphere(3.4 + (i % 3) * 0.8, i % 2 ? m.moss : m.ground, x, 0.2, -9.5 - (i % 2) * 2.2,
      { scale: [1.6, 0.38, 0.82], rot: [0, 0, 0] });
  }
  ctx.tube([[-27, 0.5, -5.8], [-15, 0.26, -3.8], [-5, 0.55, -4.8], [8, 0.3, -4.0], [27, 0.42, -6.0]], 0.32, surf.bark ?? m.woodDark, { segments: 66, radial: 8 });
  ctx.tube([[-26, 0.32, -7.0], [-10, 0.5, -6.3], [4, 0.18, -6.0], [16, 0.52, -5.4], [26, 0.3, -7.5]], 0.24, m.moss, { segments: 54, radial: 7 });

  // Elevated broken viaduct: the deck top stands at 2.2; the Bridle spans the
  // gap between the two broken ends (resting hump 2.94, bent down to 2.20 when
  // the keeper nears either gap end), and the east deck's stair (x 6.2) climbs
  // from the golden path. Walkable links: open-world.js LOCAL_LINK_DEFS.
  const viaduct = ctx.group('Broken elevated viaduct', 0, 1.82, -0.9);
  // The east span's south parapet opens at the bridle descent stair (x 6.2).
  const DESCENT_X = 6.2;
  for (const [x, w, mouth] of [[-10.9, 14.8, null], [10.45, 14.5, DESCENT_X]]) {
    const x0 = x - w / 2, x1 = x + w / 2;
    ctx.box(w, 0.48, 2.5, surf.masonry ?? m.stoneDark, x, 0, 0, { parent: viaduct });
    ctx.box(w + 0.15, 0.16, 2.7, m.brickDark, x, 0.30, 0, { parent: viaduct });
    // Arch crowns tuck under the deck slab (top 2.12) so a walk along the deck passes no brick ring.
    for (let i = -1; i <= 1; i++) addArch(ctx, x + i * 3.2, -3.2, 0.05, 2.1, 2.3, { parent: viaduct, material: m.brickDark, thick: 0.28 });
    // North parapet runs the full span; the south parapet splits at the stair
    // mouth so the east deck leads back down to the golden path.
    ctx.box(w, 0.88, 0.13, m.brass, x, 0.78, -1.25, { parent: viaduct });
    if (mouth === null) {
      ctx.box(w, 0.88, 0.13, m.brass, x, 0.78, 1.25, { parent: viaduct });
    } else {
      const g0 = mouth - 1.3, g1 = mouth + 1.3;
      ctx.box(g0 - x0, 0.88, 0.13, m.brass, (x0 + g0) / 2, 0.78, 1.25, { parent: viaduct });
      ctx.box(x1 - g1, 0.88, 0.13, m.brass, (g1 + x1) / 2, 0.78, 1.25, { parent: viaduct });
      for (const px of [g0, g1]) {
        ctx.cyl(0.085, 0.105, 1.0, m.brass, px, 0.84, 1.25, { parent: viaduct, seg: 8 });
        ctx.sphere(0.12, m.brass, px, 1.4, 1.25, { parent: viaduct, seg: 8 });
      }
    }
  }
  // Brass handrails down the bridle descent stair, matching the parapets.
  {
    const rails = ctx.group('Bridle descent rails');
    rails.userData.noBlocker = true;
    const footZ = 3.9, headZ = -0.5, footY = 0.25, headY = 2.2;
    const at = (z) => footY + (headY - footY) * ((footZ - z) / (footZ - headZ));
    for (const side of [-1, 1]) {
      const rx = DESCENT_X - 0.05 + side * 1.14;
      for (const z of [3.6, 2.4, 1.2, 0.0]) {
        ctx.cyl(0.055, 0.075, 0.95, m.brass, rx, at(z) + 0.45, z, { parent: rails, seg: 6, cast: false });
        ctx.sphere(0.085, m.brass, rx, at(z) + 0.98, z, { parent: rails, seg: 7, cast: false });
      }
      ctx.tube([[rx, at(3.6) + 0.86, 3.6], [rx, at(2.4) + 0.86, 2.4], [rx, at(1.2) + 0.86, 1.2], [rx, at(0) + 0.86, 0]], 0.045, m.brass, { parent: rails, segments: 16, radial: 6, cast: false });
    }
  }
  // Jagged broken edge pieces at the two gap mouths (x -3.5 and 3.2).
  for (const sx of [-3.78, 3.48]) {
    ctx.box(0.75, 0.34, 1.0, surf.masonry ?? m.stoneDark, sx, 0.1, 0.25, { parent: viaduct, rot: [0, 0.25, 0.22] });
  }
  // Exposed roots climb the two broken faces up to the raised deck.
  ctx.tube([[-4.6, -0.1, 0.85], [-4.35, 1.1, 0.8], [-4.15, 2.12, 0.8]], 0.19, surf.bark ?? m.woodDark, { segments: 18, radial: 7 });
  ctx.tube([[4.1, -0.1, 0.75], [3.9, 1.1, 0.7], [3.75, 2.1, 0.72]], 0.17, surf.bark ?? m.woodDark, { segments: 18, radial: 7 });
  ctx.box(11.2, 0.25, 1.45, m.moss, -11.7, -0.55, 3.7, { rot: [0, 0, 0] });
  ctx.box(11.1, 0.25, 1.45, m.moss, 11.2, -0.55, 3.7);

  // Forest-clearing path itself, warm and readable.
  ctx.box(38, 0.20, 4.0, m.leafGold, 0, 0.05, 5.25, { rot: [0, 0, 0] });
  ctx.box(37.5, 0.06, 1.6, m.stonePale, 0, 0.18, 5.35);
  for (let i = 0; i < 16; i++) {
    ctx.sphere(0.8 + (i % 3) * 0.3, i % 2 ? m.leafGold : m.moss, -18 + i * 2.5, 0.11, 5.2 + (ctx.rand() - 0.5) * 1.3,
      { scale: [1.35, 0.12, 0.5], rot: [0, 0, 0] });
  }

  // Massive iconic trees, with violet spoon-leaf ceiling and trunk arches.
  const bigTrees = [[-18.5, 9.0, 1.6], [-14.2, -6.5, 1.8], [-10.5, 11.4, 1.45], [-4.5, -8.3, 1.75], [5.8, -8.3, 1.8],
    [11.5, 11.8, 1.6], [17.2, -6.9, 1.85], [20.2, 9.5, 1.5]];
  for (const [x, z, s] of bigTrees) {
    ctx.tree(x, z, { style: z < -3 ? 'violet' : 'gold', scale: s, y: 0.15, seed: Math.round(x * 20), bark: surf.bark, barkViolet: surf.barkViolet });
  }
  // A great trunk leaning over the viaduct and holding the canopy ceiling.
  const great = ctx.group('Great canopy trunk', -16.1, 0.04, -1.7);
  ctx.tube([[0, 0, 0], [-0.4, 2.3, -0.2], [1.2, 4.8, -0.3], [3.0, 6.6, -0.5], [4.1, 8.0, -0.1]], 0.72, surf.bark ?? m.woodDark, { parent: great, segments: 32, radial: 10 });
  ctx.tube([[2.6, 6.0, -0.4], [5.0, 6.8, 0.6], [8.0, 6.6, 0.9]], 0.34, surf.bark ?? m.woodDark, { parent: great, segments: 24, radial: 8 });
  ctx.tube([[2.1, 5.4, -0.3], [1.0, 7.1, -1.8], [-1.0, 7.6, -2.8]], 0.29, surf.bark ?? m.woodDark, { parent: great, segments: 22, radial: 8 });
  // Overlapping violet leaf-back ceiling, open above the path center.
  for (let i = 0; i < 44; i++) {
    const x = -22 + ctx.rand() * 37;
    const z = -6.9 + ctx.rand() * 6.5;
    const y = 7.2 + ctx.rand() * 2.2;
    const leaf = ctx.leaf(x, y, z, i % 3 === 0 ? m.leafGold : i % 3 === 1 ? m.leafViolet : m.leaf,
      1.15 + ctx.rand() * 1.2, [-Math.PI / 2 + (ctx.rand() - 0.5) * 0.45, ctx.rand() * TAU, (ctx.rand() - 0.5) * 0.32]);
    leaf.scale.x *= 1.35;
  }
  // Interlocked purple spoons: a recognizable repeated canopy motif.
  for (let i = 0; i < 28; i++) {
    const x = -14 + (i % 7) * 3.0 + (ctx.rand() - 0.5) * 0.8;
    const z = -7.8 + Math.floor(i / 7) * 1.75;
    ctx.sphere(0.55, i % 4 === 0 ? m.leafGold : m.leafViolet, x, 7.8 + (i % 3) * 0.3, z, {
      scale: [1.5, 0.22, 0.7], rot: [ctx.rand() * 0.4, ctx.rand() * TAU, (ctx.rand() - 0.5) * 0.5],
    });
    ctx.cyl(0.035, 0.05, 0.82, m.brass, x - 0.86, 7.72, z, { rot: [0, 0, Math.PI / 2 - 0.18], seg: 5 });
  }

  // Living bridge: the Bridle sleeps across the gap between the two broken
  // spans, its back humped to 2.94. When the keeper nears either end of the
  // gap it bends down: the body presses flat until the crown of its back sits
  // at deck height (2.20) and its back becomes the crossing the walk links in
  // open-world.js follow (canopy-bridle-* at z -0.8). open-world.js sets
  // bridle.userData.bendTarget from the gap edges, the same distance from the
  // west span as from the east span, so the bend works in both directions.
  // With nobody near, it rests as a hump again.
  const bridle = createCreature('bridle', { materials: m });
  bridle.position.set(-0.15, 1.02, -0.8);
  bridle.scale.setScalar(1.05);
  bridle.rotation.y = Math.PI;
  // createBridle's body group sits at local (0, 0.95, 0) on the root; the head
  // is its sibling, so flattening this group bends the body and its fronds
  // without squashing the head.
  const bridleBody = bridle.children.find((c) => c.isGroup && Math.abs(c.position.y - 0.95) < 0.001) || bridle.children[0];
  bridle.userData.bend = 0;
  bridle.userData.bendTarget = 0;
  ctx.addActor('bridle', bridle, (t) => {
    bridle.userData.animate(t);
    const target = Math.max(0, Math.min(1, Number(bridle.userData.bendTarget) || 0));
    const cur = Number(bridle.userData.bend) || 0;
    const next = cur + (target - cur) * 0.085;
    bridle.userData.bend = next < 0.0005 && target === 0 ? 0 : next;
    const b = bridle.userData.bend;
    const e = b * b * (3 - 2 * b);
    bridle.position.y = 1.02 + Math.sin(t * 0.55 + 0.4) * 0.035 * (1 - e);
    if (bridleBody) {
      // Bent: body scale.y 1 -> 0.15 and body position.y 0.95 -> 0.9918 put the
      // top of the back at 2.20 (crown) and 2.10 at the gap rims, matching the
      // bend-down heights of the canopy-bridle-* walk links.
      bridleBody.scale.y = 1 - 0.85 * e;
      bridleBody.position.y = 0.95 + 0.0418 * e + Math.sin(t * 0.72) * 0.04 * (1 - e);
    }
  });
  // Painted board beside the golden path: names the living bridge. There is no
  // ramp any more: the creature itself bends down to carry the keeper across.
  const bridgeSign = signPost({ ctx, m }, { x: -2.05, z: 4.75, y: 0.2, rotY: 0.06, text: 'LIVING BRIDGE', sub: 'it bends down for you', w: 1.72, h: 0.72, postH: 1.58 });
  // The name-board test counts one "Painted sign:" per district; this is a local notice, so it carries its own name.
  bridgeSign.name = 'Living bridge sign';
  // Fallen pod offering near the prints.
  ctx.sphere(0.46, m.leafGold, -8.6, 0.72, 4.0, { scale: [1.4, 0.75, 0.88], rot: [0.12, 0.3, 0.08], seg: 12 });
  ctx.torus(0.36, 0.055, m.brass, -8.15, 0.72, 4.0, { rot: [Math.PI / 2, 0, 0] });

  // Compressed moss impressions at the print anchor.
  for (let i = 0; i < 6; i++) {
    const x = -13.2 + i * 0.72;
    const z = 3.4 + (i % 2) * 0.42;
    ctx.box(0.42, 0.04, 0.27, m.leafGold, x, 0.22, z, { rot: [0, i * 0.12, 0], cast: false });
    ctx.box(0.18, 0.045, 0.35, m.woodDark, x + 0.12, 0.225, z + 0.04, { rot: [0, i * 0.12, 0], cast: false });
  }
  // Leaf-boat testing trough near the fence.
  const fence = ctx.group('Old boundary fence', 2.7, 0.16, 5.95);
  for (let i = 0; i < 7; i++) {
    ctx.cyl(0.055, 0.075, 1.35, i % 3 === 0 ? m.brass : m.woodDark, -2.0 + i * 0.67, 0.68, 0, { parent: fence, seg: 6 });
  }
  ctx.tube([[-2.2, 0.9, 0], [-0.7, 0.64, 0], [0.8, 0.82, 0], [2.2, 0.72, 0]], 0.045, m.brass, { parent: fence, segments: 16 });
  // One panel visibly tipped open.
  const loosePanel = ctx.box(0.82, 0.95, 0.07, m.wood, -0.7, 0.65, 0.22, { parent: fence, rot: [0.4, 0.3, 0.2] });
  ctx.box(1.7, 0.10, 1.2, m.stoneDark, -2.95, 0.62, 0.14, { parent: fence });
  ctx.box(1.46, 0.07, 0.98, m.water, -2.95, 0.69, 0.14, { parent: fence, cast: false });
  ctx.leaf(-2.91, 0.74, 0.13, m.leafGold, 0.55, [-Math.PI / 2, 0.15, 0], fence);

  // Winch/girder mechanism and pawl at the edge of the span.
  const winch = ctx.group('East span winch', 8.7, 0.2, 4.45);
  ctx.box(2.5, 0.45, 2.25, m.stoneDark, 0, 0.22, 0, { parent: winch });
  ctx.cyl(0.55, 0.55, 0.34, m.brass, -0.55, 0.9, 0, { parent: winch, rot: [Math.PI / 2, 0, 0], seg: 14 });
  const crank = ctx.group('Winch crank', -0.55, 0.9, 0.25, winch);
  ctx.beam([0, 0, 0], [0.68, 0.26, 0], 0.045, 0.045, m.iron, { parent: crank, seg: 7 });
  ctx.sphere(0.11, m.copper, 0.68, 0.26, 0, { parent: crank, seg: 8 });
  ctx.tube([[-0.55, 0.9, 0], [-1.5, 1.65, -0.2], [-3.4, 1.85, -0.5]], 0.032, m.clothCream, { parent: winch, segments: 14 });
  ctx.box(3.1, 0.16, 0.30, m.iron, 0.45, 1.45, -0.45, { parent: winch, rot: [0, 0, -0.09] });
  for (const x of [-0.85, 1.45]) ctx.cyl(0.08, 0.12, 1.7, surf.timber ?? m.woodDark, x, 0.85, 0.3, { parent: winch, seg: 7 });
  ctx.addAnimated(winch, (t) => { crank.rotation.z = Math.sin(t * 0.35) * 0.4; });

  // Refuge beneath the canopy, its roof painted in the same gold as the path.
  const refugeMat = surf.canvas ?? new THREE.MeshStandardMaterial({ color: 0xc9b54a, roughness: 0.85, side: THREE.DoubleSide });
  addRefugeTent(ctx, 3.95, 0.22, 9.55, refugeMat, { w: 5.1, d: 3.5, h: 2.65, light: true, color: 0xffe28b });
  // Rill's wind organ: hollow seedpods with a visible note stream.
  const report = ctx.group('Visitors book and wind organ', 12.1, 0.18, 3.7);
  ctx.box(2.6, 0.55, 0.85, surf.timber ?? m.woodDark, 0, 0.28, 0, { parent: report });
  ctx.box(2.35, 0.07, 0.64, m.ceramic, 0, 0.59, 0.02, { parent: report });
  for (let i = 0; i < 7; i++) {
    const h = 0.9 + (i % 3) * 0.34;
    ctx.cyl(0.11, 0.15, h, i % 2 ? m.leafGold : m.terracotta, -0.95 + i * 0.31, h / 2 + 0.62, -0.05, { parent: report, seg: 8 });
    ctx.torus(0.12, 0.03, m.brass, -0.95 + i * 0.31, h + 0.63, -0.05, { parent: report, rot: [Math.PI / 2, 0, 0] });
  }
  ctx.tube([[-1.15, 0.68, 0.5], [-0.5, 1.1, 0.55], [0.35, 1.3, 0.5], [1.25, 1.02, 0.48]], 0.033, m.brass, { parent: report, segments: 18 });
  // Moonlit egg nursery under milky leaves in a side clearing.
  const eggs = ctx.group('Milky-leaf hatchery', -7.2, 0.14, 8.5);
  ctx.circle(1.7, m.stoneDark, 0, 0.04, 0, { parent: eggs, rot: [-Math.PI / 2, 0, 0] });
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const r = 0.25 + (i % 4) * 0.35;
    ctx.sphere(0.21 + (i % 3) * 0.03, m.lampCool, Math.sin(a) * r, 0.29, Math.cos(a) * r, { parent: eggs, scale: [0.8, 1.2, 0.8], seg: 9 });
    ctx.ico(0.33, m.ceramic, Math.sin(a + 0.5) * (r + 0.25), 0.15, Math.cos(a + 0.5) * (r + 0.25), {
      parent: eggs, scale: [1.2, 0.18, 0.78], rot: [0, a, 0],
    });
  }
  // Fungal shelves marking rail sleepers and dense edge foliage.
  for (let i = 0; i < 15; i++) {
    const x = -20 + ctx.rand() * 40;
    const z = i % 2 ? 8.7 + ctx.rand() * 4.5 : -5.8 + ctx.rand() * 2.0;
    ctx.sphere(0.24 + ctx.rand() * 0.15, i % 3 ? m.terracotta : m.leafViolet, x, 0.12, z, {
      scale: [1.8, 0.22, 0.82], rot: [0, ctx.rand() * TAU, 0],
    });
  }
  ctx.scatterGrass({ minX: -23, maxX: 23, minZ: 0, maxZ: 13.5 }, 380, [m.leafGold, m.leaf, m.moss], {
    y: 0.17, exclude: (x, z) => z > 3.8 && z < 6.6 && x > -19 && x < 20, minScale: 0.45, maxScale: 1.05,
  });
  ctx.scatterFlowers({ minX: -22, maxX: 22, minZ: 3.8, maxZ: 13 }, 105, [m.leafViolet, m.lamp, m.cloth], {
    y: 0.17, exclude: (x, z) => z > 4.25 && z < 6.25 && x > -19 && x < 19,
  });
  // Predator silhouette in the undergrowth — a quiet, stable tell.
  const awl = createCreature('awl', { materials: m });
  awl.position.set(15.8, 0.25, 9.3);
  awl.scale.setScalar(0.78);
  awl.rotation.y = -0.45;
  ctx.addActor('awl', awl);
  const moth = createCreature('moth', { materials: m });
  moth.position.set(-9.4, 2.2, 7.2);
  ctx.addActor('moth', moth);
  ctx.fountainMotes(64, { radiusX: 19, radiusZ: 11, height: 6.5, color: 0xffed91, size: 0.075, opacity: 0.66 });
  ctx.rain(70, { width: 48, depth: 30, height: 10, color: 0xdfe7b6, opacity: 0.1 });

  addAnchors(ctx, [
    ['prints', -10.5, 0.72, 4.2, 'Compressed moss impressions', 1.9],
    ['bridle', -0.2, 1.35, 0.8, 'The living bridge', 3.3],
    ['refuge', 4.0, 1.05, 9.55, 'Canopy refuge', 2.0],
    ['fence', 2.7, 1.05, 5.95, 'Old boundary fence', 1.85],
    ['winch', 8.7, 1.2, 4.45, 'East span winch', 1.9],
    ['shelter', 1.25, 1.18, 9.55, 'Shelter beside the fence', 1.8],
    ['report', 12.1, 1.15, 3.7, 'Visitors’ book and wind organ', 1.9],
    ['rill', 14.3, 1.25, 5.3, 'Rill’s likely lookout', 1.8],
  ]);
}

function addGiantPipe(ctx, x, z, h, r, o = {}) {
  const g = ctx.group('Immense pipe', x, o.y ?? 0, z);
  const mat = o.material ?? ctx.materials.copper;
  ctx.cyl(r * 0.88, r, h, mat, 0, h / 2, 0, { parent: g, seg: 12 });
  for (let i = 0; i < Math.floor(h / 1.8) + 1; i++) {
    ctx.torus(r * 1.03, r * 0.13, ctx.materials.brass, 0, Math.min(h - 0.2, 0.5 + i * 1.8), 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
  }
  if (o.elbow) {
    ctx.torus(r * 1.9, r, mat, r * 1.6, h, 0, { parent: g, rot: [0, 0, Math.PI / 2], arc: Math.PI / 2 });
    ctx.cyl(r * 0.78, r * 0.9, 4.5, mat, r * 3.45, h + r * 1.72, 0, { parent: g, rot: [0, 0, Math.PI / 2], seg: 12 });
  }
  if (o.sleeve) {
    ctx.torus(r * 1.16, r * 0.22, ctx.materials.sulfur, 0, h * 0.74, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
  }
  return g;
}

function lungworksBlock(ctx) {
  const m = ctx.materials;
  const surf = districtSurfaces(ctx, 'lungworks');
  worldGridPlane(ctx, surf.terrain ?? m.violet, 72, 56, 0, -0.08, 0);
  addHills(ctx, [0x211c43, 0x2b2552, 0x383160, 0x4c3e70], { z: -19, depth: 8, height: 11, radius: 5.8, count: 12 });
  // Retaining wall and mine mouth cut deep into the violet face.
  const mine = ctx.group('Pressure mine mouth', -11.2, 0, -5.2);
  ctx.box(8.6, 7.8, 4.8, surf.masonry ?? m.stoneDark, 0, 3.7, 0, { parent: mine });
  ctx.torus(3.1, 0.9, m.violet, 0, 2.6, 2.45, { parent: mine, arc: Math.PI });
  ctx.box(4.7, 4.2, 0.15, m.iron, 0, 2.1, 2.48, { parent: mine });
  // One pale stripe across the mine floor so the drop reads clearly.
  ctx.box(4.4, 0.08, 0.32, m.ceramic, 0, 0.31, 3.95, { parent: mine, cast: false });
  // Rails emerging from the mine along X.
  for (const z of [0.52, 1.25]) {
    ctx.box(30, 0.11, 0.13, m.iron, 2.5, 0.37, z, { parent: mine });
    ctx.box(30, 0.035, 0.05, m.brass, 2.5, 0.45, z, { parent: mine, cast: false });
  }
  for (let i = 0; i < 19; i++) ctx.box(0.22, 0.09, 1.55, i % 2 ? m.wood : m.woodDark, -10.5 + i * 1.56, 0.25, 0.88, { parent: mine, cast: false });
  // Ore veins in the face: hexagonal fracture silhouettes glowing sulfur.
  const crystals = [];
  for (let i = 0; i < 14; i++) {
    const x = -2.6 + (i % 5) * 1.15 + (ctx.rand() - 0.5) * 0.35;
    const y = 0.75 + Math.floor(i / 5) * 1.05 + ctx.rand() * 0.25;
    const c = ctx.ico(0.24 + ctx.rand() * 0.18, i % 3 === 0 ? m.sulfur : i % 3 === 1 ? m.lampCool : m.brass, x, y, 2.62, {
      parent: mine, scale: [0.65, 1.45, 0.35], rot: [0, 0.2, (ctx.rand() - 0.5) * 0.7],
    });
    crystals.push({ c, phase: ctx.rand() * TAU });
  }
  // Mining crane / pulley wheel over the mouth.
  ctx.torus(1.18, 0.13, m.iron, 0, 5.7, 2.8, { parent: mine });
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    ctx.beam([Math.sin(a) * 0.28, 5.7 + Math.cos(a) * 0.28, 2.8], [Math.sin(a) * 1.12, 5.7 + Math.cos(a) * 1.12, 2.8], 0.035, 0.035, m.brass, { parent: mine, seg: 6 });
  }
  ctx.tube([[0, 5.7, 2.82], [0.5, 7.4, 2.3], [4.7, 7.1, 1.7]], 0.12, m.iron, { parent: mine, segments: 16 });
  ctx.addAnimated(mine, (t) => {
    crystals.forEach(({ c, phase }) => { c.scale.y = 1.45 + Math.sin(t * 1.3 + phase) * 0.10; });
  });

  // Four monumental vertical pipes form the ceiling/background rhythm.
  addGiantPipe(ctx, -20.2, -8.0, 11.2, 0.74, { elbow: true, sleeve: true });
  addGiantPipe(ctx, -14.0, -10.3, 12.0, 0.52, { elbow: false, sleeve: true });
  addGiantPipe(ctx, 1.4, -10.0, 12.6, 0.86, { elbow: true, sleeve: true });
  addGiantPipe(ctx, 15.4, -10.5, 11.5, 0.64, { elbow: false, sleeve: true });
  addGiantPipe(ctx, 20.2, -9.0, 9.6, 0.46, { elbow: true });
  // Horizontal pressure manifold and connecting sleeves.
  ctx.tube([[-22, 7.6, -7.2], [-12, 8.1, -6.7], [-2, 7.2, -6.9], [8, 8.0, -6.5], [20, 7.3, -7.1]], 0.38, m.copper, { segments: 48, radial: 9 });
  for (const x of [-17, -7, 3, 12]) ctx.torus(0.52, 0.09, m.brass, x, 7.65, -6.8, { rot: [0, 0, Math.PI / 2] });

  // Walkable decks and rails.
  ctx.box(38, 0.28, 4.3, surf.paving ?? m.stoneDark, 0, 0.2, 5.2);
  ctx.box(36, 0.08, 1.4, surf.masonry ?? m.violet, 0, 0.4, 5.25);
  for (let i = 0; i < 18; i++) {
    const x = -17.2 + i * 2.0;
    ctx.box(0.62, 0.08, 2.8, i % 2 ? m.stoneDark : m.brass, x, 0.42, 5.2, { cast: false });
    ctx.box(0.18, 0.10, 0.18, m.sulfur, x, 0.48, 3.54, { cast: false });
    ctx.box(0.18, 0.10, 0.18, m.sulfur, x, 0.48, 6.86, { cast: false });
  }
  // Warm slag bath below the lip on the left.
  const slag = ctx.group('Warm slag bath', -17.6, 0.35, 2.0);
  ctx.cyl(2.1, 2.45, 0.4, m.iron, 0, -0.18, 0, { parent: slag, seg: 16 });
  ctx.circle(1.78, m.lamp, 0, 0.05, 0, { parent: slag, rot: [-Math.PI / 2, 0, 0], cast: false });
  const slagMat = new THREE.MeshBasicMaterial({ color: 0xffa536, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 5; i++) {
    const glow = ctx.sphere(0.38 + i * 0.09, slagMat, -1.2 + i * 0.6, 0.15 + (i % 2) * 0.16, -0.4 + (i % 3) * 0.4, { parent: slag, scale: [1.2, 0.22, 0.8], cast: false });
  }
  ctx.lamp(-17.6, 1.4, 2.1, { color: 0xffb13b, light: true, intensity: 2.0, distance: 8, emissive: 2.0, seed: 44 });

  // Three breath gates: hinged frames and brass vanes, shivering in a 22s cycle.
  const vent = ctx.group('Three breath gates', -2.2, 0.42, 4.2);
  for (let i = 0; i < 3; i++) {
    const gx = -2.5 + i * 2.45;
    const gate = ctx.group(`Breath gate ${i + 1}`, gx, 0, 0, vent);
    ctx.cyl(0.12, 0.16, 2.5, m.iron, -0.72, 1.25, 0, { parent: gate, seg: 8 });
    ctx.cyl(0.12, 0.16, 2.5, m.iron, 0.72, 1.25, 0, { parent: gate, seg: 8 });
    ctx.box(1.65, 0.22, 0.36, m.brass, 0, 2.5, 0, { parent: gate });
    for (let v = 0; v < 3; v++) {
      const vane = ctx.group(`Vane ${v + 1}`, 0, 1.35 + v * 0.35, 0.22, gate);
      ctx.box(1.16, 0.16, 0.06, v === 0 ? m.sulfur : m.ceramic, 0, 0, 0, { parent: vane });
      vane.rotation.z = (v - 1) * 0.26;
    }
    gate.userData.phase = i * 0.55;
  }
  const ventGates = vent.children.filter((c) => c.isGroup);
  ctx.addAnimated(vent, (t) => {
    const cycle = (t % 22) / 22;
    const inhale = cycle < 7 / 22 || cycle > 15 / 22 ? Math.sin(t * 0.9) * 0.18 : 0;
    ventGates.forEach((gate, i) => {
      gate.scale.y = 1 + inhale * 0.45;
      gate.children.forEach((ch, j) => {
        if (ch.isMesh && j > 2) ch.rotation.z = Math.sin(t * 2.6 + i * 0.6 + j) * 0.08;
      });
    });
  });
  // Pressure gauge totem showing intake/warning/gust/settle as four cut-outs.
  const gauge = ctx.group('Breath cycle gauge', 1.9, 0.42, 3.42);
  ctx.box(2.4, 0.96, 0.2, m.iron, 0, 1.2, 0, { parent: gauge });
  ctx.box(2.08, 0.72, 0.14, m.ceramic, 0, 1.2, 0.14, { parent: gauge });
  for (let i = 0; i < 4; i++) {
    const p = ctx.cyl(0.09, 0.09, 0.11, i === 2 ? m.sulfur : m.brass, -0.72 + i * 0.48, 1.2 + (i % 2) * 0.13, 0.25, { parent: gauge, rot: [Math.PI / 2, 0, 0], seg: 8 });
  }
  ctx.cyl(0.07, 0.1, 1.15, m.iron, 0, 0.58, 0, { parent: gauge, seg: 7 });

  // Hanging kitchen platform, pulley stamp and lens grinder.
  const kitchen = ctx.group('Hanging kitchen', 7.8, 3.2, -1.9);
  ctx.box(4.5, 0.28, 2.15, surf.timber ?? m.woodDark, 0, 0, 0, { parent: kitchen });
  for (const x of [-1.8, 1.8]) ctx.tube([[x, 0.08, 0], [x * 0.72, 2.6, 0.2], [x * 0.35, 4.1, 0.5]], 0.05, m.brass, { parent: kitchen, segments: 10 });
  ctx.box(2.3, 0.65, 0.75, m.iron, 0.4, 0.65, 0, { parent: kitchen });
  ctx.sphere(0.32, m.copper, 0.4, 1.17, 0, { parent: kitchen, scale: [1.25, 0.85, 0.9] });
  for (let i = 0; i < 4; i++) ctx.cyl(0.12, 0.09, 0.18, i % 2 ? m.ceramic : m.terracotta, -1.3 + i * 0.42, 0.38, 0.5, { parent: kitchen, seg: 8 });
  ctx.lamp(0.0, 2.4, 0.05, { parent: kitchen, style: 'hanging', color: 0xffdd51, light: true, intensity: 1.5, distance: 7, seed: 51 });
  // Stamp press beside the hanging kitchen.
  const stamp = ctx.group('Pulley-driven stamp', 12.0, 0.42, 6.4);
  ctx.box(2.4, 0.5, 2.0, m.stoneDark, 0, 0.25, 0, { parent: stamp });
  ctx.cyl(0.72, 0.72, 0.38, m.iron, 0, 2.55, 0, { parent: stamp, rot: [Math.PI / 2, 0, 0], seg: 13 });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    ctx.beam([0, 2.55, 0], [Math.cos(a) * 0.62, 2.55 + Math.sin(a) * 0.62, 0], 0.05, 0.05, m.brass, { parent: stamp, seg: 6 });
  }
  const ram = ctx.box(0.36, 1.65, 0.36, m.iron, 0, 1.35, 0, { parent: stamp });
  ctx.box(1.4, 0.54, 0.95, m.brass, 0, 0.6, 0, { parent: stamp });
  ctx.tube([[0.62, 2.58, 0], [2.2, 2.25, -0.2], [3.0, 1.2, -0.4]], 0.04, m.clothCream, { parent: stamp, segments: 14 });
  ctx.addAnimated(stamp, (t) => { ram.position.y = 1.35 + Math.sin(t * 1.2) * 0.25; });
  // Lens grinder.
  const grinder = ctx.group('Lens grinder', 15.0, 0.42, 6.9);
  ctx.cyl(0.42, 0.62, 1.35, m.woodDark, 0, 0.67, 0, { parent: grinder, seg: 10 });
  ctx.cyl(0.72, 0.72, 0.13, m.brass, 0, 1.46, 0, { parent: grinder, rot: [Math.PI / 2, 0, 0], seg: 20 });
  ctx.circle(0.59, m.glassWarm, 0, 1.46, 0.08, { parent: grinder, cast: false });
  const wheelG = ctx.group('Lens wheel', 0, 1.46, 0.11, grinder);
  ctx.torus(0.68, 0.055, m.iron, 0, 0, 0, { parent: wheelG });
  ctx.beam([0, 0, 0], [0.62, 0, 0], 0.045, 0.045, m.brass, { parent: wheelG, seg: 6 });
  ctx.addAnimated(grinder, (t) => { wheelG.rotation.z = t * 0.32; });

  // Hollow chimney: a tiny coin of sky at the top.
  const chimney = ctx.group('Hollow chimney', 19.0, 0.42, 2.2);
  ctx.cyl(1.8, 2.35, 8.4, m.stoneDark, 0, 4.2, 0, { parent: chimney, seg: 18 });
  ctx.torus(1.82, 0.24, m.brass, 0, 8.36, 0, { parent: chimney, rot: [Math.PI / 2, 0, 0] });
  ctx.circle(1.42, m.glass, 0, 8.42, 0, { parent: chimney, rot: [-Math.PI / 2, 0, 0], cast: false });
  ctx.circle(0.56, m.lampCool, 0.24, 8.45, 0.2, { parent: chimney, rot: [-Math.PI / 2, 0, 0], cast: false });
  // Service niches with luminous strips every eight metres.
  for (const x of [-13.5, -3.5, 6.5, 15]) {
    ctx.torus(0.64, 0.24, m.brass, x, 1.3, 7.0, { rot: [0, 0, 0], arc: Math.PI });
    ctx.box(1.0, 0.12, 0.65, m.stoneDark, x, 1.27, 7.0);
    ctx.sphere(0.15, m.sulfur, x, 1.73, 7.0, { cast: false });
  }
  // Survey drum / assembly / work table anchors in the east yard.
  const table = ctx.group('Assembly worktable', 9.7, 0.42, 8.7);
  ctx.box(3.25, 0.18, 1.5, surf.timber ?? m.wood, 0, 1.05, 0, { parent: table });
  for (const x of [-1.25, 1.25]) for (const z of [-0.48, 0.48]) ctx.cyl(0.085, 0.11, 1.05, m.iron, x, 0.52, z, { parent: table, seg: 7 });
  ctx.box(1.25, 0.08, 0.8, m.ceramic, -0.72, 1.19, 0, { parent: table });
  for (let i = 0; i < 4; i++) ctx.box(0.16, 0.34, 0.62, i % 2 ? m.woodDark : m.brass, 0.1 + i * 0.2, 1.31, 0, { parent: table, rot: [0, 0, i % 2 ? 0.15 : -0.12] });
  ctx.tube([[1.1, 1.2, 0.5], [1.25, 1.55, 0.4], [1.0, 1.75, 0.1]], 0.04, m.clothCream, { parent: table, segments: 10 });
  // Survey drum in the service niche.
  const drum = ctx.group('Survey drum', 14.1, 0.42, 8.1);
  ctx.cyl(0.68, 0.68, 1.25, m.brass, 0, 0.66, 0, { parent: drum, rot: [Math.PI / 2, 0, 0], seg: 16 });
  ctx.cyl(0.5, 0.5, 1.32, m.ceramic, 0, 0.66, 0, { parent: drum, rot: [Math.PI / 2, 0, 0], seg: 16 });
  for (let i = 0; i < 5; i++) ctx.torus(0.72, 0.045, m.copper, 0, 0.66, -0.48 + i * 0.24, { parent: drum, seg: 16 });
  // Bypass vanes and the three-way heat circuit.
  const bypass = ctx.group('Heat circuit bypass', 2.2, 0.42, 7.55);
  for (let i = 0; i < 3; i++) {
    const a = -0.7 + i * 0.7;
    const stem = ctx.group('Bypass vane', -1.15 + i * 1.15, 1.3, 0, bypass);
    ctx.cyl(0.055, 0.075, 1.7, m.brass, 0, 0.25, 0, { parent: stem, seg: 6 });
    ctx.cyl(0.32, 0.32, 0.07, i === 1 ? m.sulfur : m.ceramic, 0, 1.12, 0, { parent: stem, rot: [Math.PI / 2, 0, a], seg: 8 });
    ctx.torus(0.34, 0.055, m.iron, 0, 1.12, 0, { parent: stem, rot: [Math.PI / 2, 0, 0] });
  }
  ctx.tube([[-3.8, 0.35, 0.2], [-1.8, 0.72, 0.1], [0, 0.6, 0], [1.8, 0.72, -0.1], [3.8, 0.38, -0.2]], 0.18, m.copper, { parent: bypass, segments: 26, radial: 8 });
  for (let i = 0; i < 7; i++) ctx.box(0.2, 0.16, 0.55, i % 2 ? m.sulfur : m.lamp, -3 + i, 0.58 + (i % 2) * 0.07, 0, { parent: bypass, cast: false });

  // Edge rails, grates, ore dust and molten splashes.
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    ctx.box(0.18, 0.12, 3.8, m.iron, -18 + i * 2.8, 0.38, 8.1 + side * 0.6, { cast: false });
  }
  ctx.fountainMotes(78, { radiusX: 19, radiusZ: 11, height: 6.3, color: 0xffdd51, size: 0.065, opacity: 0.58 });
  // Sparse sulfur leakage at edges, not across the lane.
  const hazeMat = new THREE.MeshBasicMaterial({ color: 0xffc844, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 6; i++) {
    const cone = ctx.cone(0.75 + ctx.rand() * 0.45, 4.2, hazeMat, -19 + i * 7.2, 2.2, -7.4 - (i % 2) * 1.5, { seg: 12, cast: false, rot: [0.4, 0, 0] });
  }
  const limpet = createCreature('limpet', { materials: m });
  limpet.position.set(-4.1, 0.42, 3.7);
  limpet.scale.setScalar(0.72);
  ctx.addActor('limpet', limpet);
  ctx.rain(55, { width: 48, depth: 30, height: 9, color: 0xc7b7ff, opacity: 0.09, length: 0.55 });

  // ---- Dread: the district should feel like something that is breathing ----
  // Three quiet additions off the lane: violet mist sheets that creep across
  // the back pipes, a pair of sulfur eyes that open in the mine mouth and
  // shut again, and a cold shadow that swells under the breath gates in step
  // with their 22 second cycle. None of them touches the deck, the anchors
  // or the path.
  const mist = ctx.group('Lungworks drifting mist', 0, 0, -4.4);
  mist.userData.noBlocker = true;
  const mistMat = new THREE.MeshBasicMaterial({ color: 0x8b7ec4, transparent: true, opacity: 0.09, depthWrite: false });
  const mistSheets = [];
  for (let i = 0; i < 7; i++) {
    const sheet = ctx.sphere(2.7 + (i % 3) * 0.75, mistMat, -18 + i * 6.1, 1.0 + (i % 2) * 0.75, -3.0 - (i % 3) * 1.2, {
      parent: mist, scale: [2.5, 0.3, 1.0], seg: 14, cast: false,
    });
    sheet.rotation.y = (i % 2 ? 1 : -1) * 0.32;
    mistSheets.push({ sheet, baseX: sheet.position.x, baseY: sheet.position.y, speed: 0.15 + (i % 4) * 0.05, phase: i * 1.37 });
  }
  ctx.addAnimated(mist, (t) => {
    for (const mSheet of mistSheets) {
      mSheet.sheet.position.x = mSheet.baseX + Math.sin(t * mSheet.speed + mSheet.phase) * 1.9;
      mSheet.sheet.position.y = mSheet.baseY + Math.sin(t * 0.32 + mSheet.phase) * 0.16;
    }
  });

  // Eyes in the mine mouth: two hot slits over the iron shutter that wake for
  // a breath, slide sideways, and close. A dim amber light follows them so
  // the mouth glows when they are open.
  const eyes = ctx.group('Lungworks eyes in the dark', -11.2, 2.62, -2.52);
  eyes.userData.noBlocker = true;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const eyeParts = [-1, 1].map((side) => ctx.sphere(0.11, eyeMat, side * 0.4, 0, 0, { parent: eyes, scale: [1.35, 0.6, 0.45], seg: 8, cast: false }));
  const eyeLight = new THREE.PointLight(0xffc247, 0, 5.5, 2);
  eyeLight.position.set(0, 0.1, 0.35);
  eyes.add(eyeLight);
  ctx.addAnimated(eyes, (t) => {
    const cycle = (t + 2.4) % 9.5;
    // Open between 0 and 2.6 s of the cycle: a fast lift, a slow lid, a slide.
    let open = 0;
    if (cycle < 0.45) open = cycle / 0.45;
    else if (cycle < 1.9) open = 1;
    else if (cycle < 2.6) open = 1 - (cycle - 1.9) / 0.7;
    const slide = Math.sin(t * 0.42) * 0.34 * open;
    eyes.position.x = -11.2 + slide;
    eyes.position.y = 2.62 + Math.sin(t * 0.9) * 0.05 * open;
    eyeMat.opacity = open * (0.72 + 0.22 * Math.sin(t * 11));
    for (const part of eyeParts) part.scale.y = 0.6 * (0.25 + 0.75 * open);
    eyeLight.intensity = open * (1.5 + 0.35 * Math.sin(t * 13));
  });

  // The breath gates pull a cold shadow across the deck as they inhale; it
  // deepens and widens in step with their 22 s cycle.
  const shade = ctx.group('Lungworks breathing shadow', -2.2, 0.475, 4.9);
  shade.userData.noBlocker = true;
  const shadeMat = new THREE.MeshBasicMaterial({ color: 0x07031a, transparent: true, opacity: 0.06, depthWrite: false });
  const shadeDisc = ctx.circle(1, shadeMat, 0, 0, 0, { parent: shade, rot: [-Math.PI / 2, 0, 0], cast: false, seg: 20 });
  shadeDisc.scale.set(4.6, 1.9, 1);
  ctx.addAnimated(shade, (t) => {
    const breath = 0.5 - 0.5 * Math.cos((t % 22) / 22 * TAU); // 0 exhaled, 1 inhaled
    shadeMat.opacity = 0.05 + breath * 0.24;
    shadeDisc.scale.set(4.2 + breath * 1.0, 1.65 + breath * 0.55, 1);
  });

  // Furnace flicker from the slag bath and a low drift of rising embers.
  const forgeLight = new THREE.PointLight(0xff8f33, 1.9, 9.5, 2);
  forgeLight.position.set(-17.4, 1.15, 2.1);
  ctx.root.add(forgeLight);
  ctx.addAnimated(ctx.root, (t) => {
    forgeLight.intensity = 1.75 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 2.9 + 0.7) + 0.22 * Math.sin(t * 17);
  });
  ctx.fountainMotes(34, { x: -6, y: 0.45, z: 3.4, radiusX: 13, radiusZ: 2.2, height: 5.2, color: 0xffa53c, size: 0.05, opacity: 0.72 });

  // ---- More dread: the things that move when nobody is looking ----
  // Hooks and an empty chain cage sway from the vault over the lane, a long
  // dark back rises behind the back pipes and crawls the whole length of the
  // district, a sulfur-green lamp over the path cannot hold its light, cold
  // breath steams off the gates and glowing cracks pulse in the far rock.
  // All of it is noBlocker dressing, clear of the deck, the anchors and the path.
  const hooks = ctx.group('Lungworks swaying chains', 0, 6.3, 1.0);
  hooks.userData.noBlocker = true;
  const chainSways = [];
  for (const [hx, hz, len] of [[-6.8, -1.2, 3.6], [3.6, -1.8, 4.2], [13.2, -1.0, 3.4]]) {
    const swing = ctx.group('Swaying chain', hx, 0, hz, hooks);
    ctx.cyl(0.035, 0.05, len, m.iron, 0, -len / 2, 0, { parent: swing, seg: 6, cast: false });
    for (let k = 0; k < 4; k += 1) ctx.torus(0.085, 0.028, m.iron, 0, -0.35 - k * 0.62, 0, { parent: swing, seg: 8, cast: false });
    ctx.torus(0.22, 0.035, m.iron, 0, -len, 0, { parent: swing, arc: Math.PI * 1.4, rot: [0.3, 0, 0], seg: 10, cast: false });
    ctx.torus(0.3, 0.04, m.brass, 0.34, -len - 0.5, 0, { parent: swing, seg: 10, cast: false });
    chainSways.push({ swing, phase: hx * 0.7, speed: 0.55 + (Math.abs(Math.round(hx)) % 3) * 0.07 });
  }
  ctx.addAnimated(hooks, (t) => {
    for (const c of chainSways) {
      c.swing.rotation.z = Math.sin(t * c.speed + c.phase) * 0.11 + Math.sin(t * c.speed * 2.3 + c.phase) * 0.025;
      c.swing.rotation.x = Math.sin(t * c.speed * 0.7 + c.phase * 1.3) * 0.06;
    }
  });

  const crawler = ctx.group('Lungworks long shadow', 0, 0, -7.6);
  crawler.userData.noBlocker = true;
  const crawlMat = new THREE.MeshBasicMaterial({ color: 0x06030f, transparent: true, opacity: 0.82, depthWrite: false });
  const crawlSegs = [];
  for (let i = 0; i < 9; i += 1) {
    const seg = ctx.sphere(1.1 - i * 0.07, crawlMat, 0, 0, 0, { parent: crawler, scale: [1.5, 0.8, 0.9], seg: 10, cast: false });
    seg.visible = false;
    crawlSegs.push(seg);
  }
  ctx.addAnimated(crawler, (t) => {
    const cycle = 19;
    const u = (((t % cycle) + cycle) % cycle) / cycle;
    for (let i = 0; i < crawlSegs.length; i += 1) {
      const s = u * 1.25 - 0.06 - i * 0.055;
      const hump = Math.sin(Math.PI * Math.min(1, Math.max(0, s)));
      crawlSegs[i].visible = s > 0.02 && s < 0.98;
      if (!crawlSegs[i].visible) continue;
      crawlSegs[i].position.set(-24 + s * 48, -0.5 + hump ** 0.6 * (2.4 + Math.sin(t * 3.1 + i * 0.7) * 0.25), Math.sin(t * 1.7 + i * 0.6) * 0.4);
    }
  });

  const sickBulb = ctx.group('Lungworks sick lamp', 4.6, 4.3, 2.4);
  sickBulb.userData.noBlocker = true;
  ctx.cyl(0.02, 0.02, 2.6, m.iron, 0, 0.95, 0, { parent: sickBulb, seg: 5, cast: false });
  ctx.sphere(0.11, m.sulfur, 0, 0, 0, { parent: sickBulb, seg: 8, cast: false });
  const sick = new THREE.PointLight(0xb7f06a, 0.9, 7.5, 2);
  sick.position.set(0, -0.1, 0.2);
  sickBulb.add(sick);
  ctx.addAnimated(sickBulb, (t) => {
    const dip = Math.max(0, Math.sin(t * 0.7 + 1.1)) > 0.93 ? 0.15 : 1;
    sick.intensity = dip * (0.75 + 0.3 * Math.sin(t * 9.7) * Math.sin(t * 3.1)) + 0.12;
    sickBulb.rotation.z = Math.sin(t * 0.9) * 0.12;
  });

  ctx.fountainMotes(26, { x: -2.2, y: 0.45, z: 3.4, radiusX: 4.2, radiusZ: 0.9, height: 3.6, color: 0xcdb9ff, size: 0.07, opacity: 0.45 });

  const cracks = ctx.group('Lungworks sulfur cracks', 0, 0, 0);
  cracks.userData.noBlocker = true;
  const crackMat = new THREE.MeshBasicMaterial({ color: 0xd9ff6a, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
  for (const [cx, cy, cw, rot] of [[-17.2, 3.4, 0.14, 0.5], [-16.4, 2.2, 0.09, -0.8], [16.7, 4.0, 0.16, -0.4], [15.8, 1.9, 0.08, 0.9], [7.4, 5.2, 0.1, 0.3], [-6.2, 5.6, 0.11, -0.6]]) {
    ctx.box(cw, 1.6 + Math.abs(rot), 0.05, crackMat, cx, cy, -6.4, { parent: cracks, rot: [0, 0, rot], cast: false });
  }
  ctx.addAnimated(cracks, (t) => {
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.3);
    crackMat.opacity = 0.34 + 0.24 * pulse * pulse * pulse;
  });

  addAnchors(ctx, [
    ['mine', -11.2, 1.05, 1.6, 'Pressure mine and ore seam', 2.4],
    ['vent', -2.2, 1.05, 4.2, 'Three breath gates', 2.2],
    ['rubbing', -9.8, 1.12, 3.5, 'Marked fracture beside the first ore', 1.9],
    ['heat', 6.2, 1.15, 5.2, 'Mine heat circuit', 1.9],
    ['drum', 14.1, 1.2, 8.1, 'Survey drum in the service niche', 1.8],
    ['table', 9.7, 1.72, 8.7, 'Assembly worktable', 2.1],
    ['assembly', 12.2, 1.25, 6.4, 'Public assembly terrace', 2.1],
    ['bypass', 2.2, 1.28, 7.55, 'Three bypass vanes', 1.9],
  ]);
}

function addSaltColumn(ctx, x, z, h, r, o = {}) {
  const g = ctx.group('Fluted salt column', x, 0, z);
  const mat = o.material ?? ctx.materials.salt;
  const accent = o.accent ?? ctx.materials.ceramic;
  // Bundle of tapered flutes gives the cathedral an unmistakable silhouette.
  ctx.cyl(r * 0.62, r, h, mat, 0, h / 2, 0, { parent: g, seg: 14 });
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    ctx.cyl(r * 0.18, r * 0.36, h * 0.86, i % 2 ? mat : accent, Math.cos(a) * r * 0.66, h * 0.45, Math.sin(a) * r * 0.66, { parent: g, seg: 7 });
  }
  ctx.cyl(r * 0.88, r * 0.7, 0.58, ctx.materials.salt, 0, h + 0.05, 0, { parent: g, seg: 12 });
  ctx.torus(r * 0.76, r * 0.11, ctx.materials.brass, 0, h * 0.56, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
  return g;
}

function addSaltFan(ctx, x, y, z, s = 1, material = null) {
  const g = ctx.group('Inverted pink fan', x, y, z);
  const mat = material ?? new THREE.MeshStandardMaterial({ color: 0xe9a8b6, roughness: 0.48, side: THREE.DoubleSide, emissive: 0x55213a, emissiveIntensity: 0.22 });
  ctx.cyl(0.045, 0.08, 1.65 * s, ctx.materials.brass, 0, -0.5 * s, 0, { parent: g, seg: 6 });
  for (let i = 0; i < 7; i++) {
    const a = -1.2 + i * 0.4;
    const petal = ctx.cone(0.22 * s, 1.56 * s, mat, Math.sin(a) * 0.58 * s, -1.02 * s, Math.cos(a) * 0.38 * s, {
      parent: g, scale: [1, 1, 0.24], rot: [Math.PI, 0, a * 0.7], seg: 7, cast: false,
    });
  }
  ctx.torus(0.28 * s, 0.065 * s, ctx.materials.brass, 0, 0.38 * s, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
  return g;
}

function saltBlock(ctx) {
  const m = ctx.materials;
  const surf = districtSurfaces(ctx, 'salt');
  worldGridPlane(ctx, surf.terrain ?? m.salt, 72, 56, 0, -0.08, 0);
  addHills(ctx, [0x4c6275, 0x667c86, 0x8c9b9c, 0xc6b6ae], { z: -19, depth: 8, height: 9, radius: 5.8, count: 12 });
  // Dry municipal pool, a sunken tiled basin occupying the middle background.
  const pool = ctx.group('Dry municipal pool', -2.5, 0.08, -2.1);
  ctx.box(15.0, 0.6, 8.2, surf.masonry ?? m.stonePale, 0, -0.15, 0, { parent: pool });
  ctx.box(13.9, 0.10, 7.1, m.violet, 0, 0.18, 0, { parent: pool, cast: false });
  // Three basin depths: shallow west, middle center, deep east.
  for (let i = 0; i < 3; i++) {
    const bx = -4.35 + i * 4.35;
    ctx.box(3.75, 0.08, 6.3, i === 0 ? m.stonePale : i === 1 ? m.stoneDark : m.violet, bx, 0.23 - i * 0.035, 0, { parent: pool, cast: false });
    // Pool lane lines.
    ctx.box(3.55, 0.025, 0.13, i % 2 ? m.ceramic : m.brass, bx, 0.29 - i * 0.035, -2.25, { parent: pool, cast: false });
    ctx.box(3.55, 0.025, 0.13, i % 2 ? m.ceramic : m.brass, bx, 0.29 - i * 0.035, 2.25, { parent: pool, cast: false });
  }
  // Partial swimmer mosaic, made of fired tiles seen from above.
  const mosaic = ctx.group('Swimmer mosaic', -11.6, 0.22, 3.0);
  const tileMats = [m.ceramic, m.brass, m.glassWarm, m.coral, m.violet, m.iron];
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 12; col++) {
      // Deliberately incomplete silhouette: head, torso, one arm, one leg.
      const inBody = (row >= 2 && row <= 4 && col >= 3 && col <= 8) || (row >= 1 && row <= 5 && col === 9) || (row === 3 && col >= 1 && col <= 2) || (row >= 1 && row <= 2 && col >= 6 && col <= 8);
      if (!inBody || (row === 1 && col === 7)) continue;
      const color = (row === 2 && col === 8) || (row === 4 && col === 6) ? m.iron : tileMats[(row + col) % 5];
      ctx.box(0.36, 0.048, 0.36, color, -2.0 + col * 0.39, 0.03, -1.2 + row * 0.39, { parent: mosaic, rot: [0, 0, ((row * 3 + col) % 5 - 2) * 0.03], cast: false });
    }
  }
  ctx.torus(0.56, 0.11, m.salt, 0, 0.04, 0.54, { parent: mosaic, rot: [Math.PI / 2, 0, 0] });
  ctx.torus(0.56, 0.11, m.salt, -5.85, 0.04, 0.54, { parent: mosaic, rot: [Math.PI / 2, 0, 0] });
  // Curved familiar ladder with one rung deliberately too high.
  const ladder = ctx.group('Mismatched curved ladder', -7.7, -1.9, -3.2);
  for (const sx of [-0.55, 0.55]) ctx.tube([[sx, 0, 0], [sx, 1.25, 0.06], [sx, 2.5, -0.15], [sx, 3.7, -0.55]], 0.065, m.brass, { parent: ladder, segments: 18 });
  for (let i = 0; i < 7; i++) ctx.beam([-0.55, 0.35 + i * 0.47, 0.02 + Math.max(0, i - 3) * 0.12], [0.55, 0.35 + i * 0.47, 0.02 + Math.max(0, i - 3) * 0.12], 0.04, 0.04, i === 6 ? m.coral : m.ceramic, { parent: ladder, seg: 6 });
  // Tall fluted salt columns and the diagonal morning shade.
  const colMat = { material: surf.crystal ?? m.salt };
  addSaltColumn(ctx, -20.2, -6.0, 11.5, 1.05, colMat);
  addSaltColumn(ctx, -13.0, -11.0, 12.8, 0.82, colMat);
  addSaltColumn(ctx, -5.6, -10.2, 10.4, 0.76, colMat);
  addSaltColumn(ctx, 2.8, -11.1, 12.0, 0.9, colMat);
  addSaltColumn(ctx, 10.8, -10.0, 11.2, 0.8, colMat);
  addSaltColumn(ctx, 18.8, -7.6, 9.5, 0.92, colMat);
  ctx.tube([[-22, 9.5, -9.4], [-10, 10.4, -8.7], [4, 10.0, -8.8], [19, 9.6, -8.3]], 0.48, m.salt, { segments: 46, radial: 10 });
  // Gargantuan diagonal shade cuts the pale space.
  const shadeMat = new THREE.MeshBasicMaterial({ color: 0x1d3458, transparent: true, opacity: 0.20, depthWrite: false });
  ctx.plane(18, 5.2, shadeMat, -4.4, 0.62, -5.4, { rot: [-Math.PI / 2, 0, -0.46], cast: false, sx: 5, sy: 2 });

  // Three echo arches around the middle basin; hanging shells provide the visual equivalent.
  const echo = ctx.group('Three echo arches', -3.6, 0.35, 4.7);
  for (let i = 0; i < 3; i++) {
    const ax = -4.6 + i * 4.6;
    addArch(ctx, ax, 0, -0.3, 2.8, 2.8, { parent: echo, material: i === 1 ? m.salt : m.stonePale, thick: 0.38, brassBand: true });
    ctx.cyl(0.03, 0.035, 1.0, m.brass, ax, 3.35, 0, { parent: echo, seg: 5 });
    const shell = ctx.sphere(0.28, i === 1 ? m.glassWarm : m.ceramic, ax, 2.78, 0.04, { parent: echo, scale: [1.15, 0.55, 0.7], seg: 11 });
    // Visible filaments show which arch returns latest, independent of sound.
    const filament = ctx.tube([[ax, 3.8, 0], [ax + 0.45, 4.0, 0.08], [ax + 0.86, 3.68, 0.12]], 0.022, i === 1 ? m.lamp : m.lampCool, { parent: echo, segments: 10 });
    filament.name = `echoFilament${i + 1}`;
  }
  // Little basin markers.
  for (let i = 0; i < 3; i++) {
    ctx.box(2.5, 0.13, 0.55, i === 1 ? m.coral : m.stonePale, -8.2 + i * 4.4, 0.15, 4.0);
    ctx.circle(0.22, i === 1 ? m.lamp : m.stoneDark, -8.2 + i * 4.4, 0.23, 4.0, { rot: [-Math.PI / 2, 0, 0] });
  }
  // Glass negative developing stand.
  const negative = ctx.group('Glass negative stand', 5.5, 0.34, 4.1);
  ctx.box(2.35, 1.65, 0.22, m.woodDark, 0, 1.12, 0, { parent: negative, rot: [-0.08, 0, 0] });
  ctx.box(1.88, 1.24, 0.08, m.glassWarm, 0, 1.12, 0.13, { parent: negative, rot: [-0.08, 0, 0], cast: false });
  ctx.box(0.96, 0.34, 0.045, m.iron, -0.28, 1.18, 0.19, { parent: negative, cast: false });
  ctx.box(0.19, 0.68, 0.045, m.iron, 0.55, 1.08, 0.19, { parent: negative, cast: false });
  ctx.sphere(0.12, m.lamp, 0.34, 1.5, 0.22, { parent: negative, scale: [1, 1.2, 0.35], cast: false });
  // Shell catching brine below.
  ctx.sphere(0.48, m.ceramic, 0, 0.47, 0.62, { parent: negative, scale: [1.25, 0.35, 0.8], seg: 12 });
  ctx.tube([[-0.85, 0.2, 0], [-0.85, 0.62, 0], [-0.85, 0.9, 0.04]], 0.06, m.brass, { parent: negative, segments: 8 });
  ctx.tube([[0.85, 0.2, 0], [0.85, 0.62, 0], [0.85, 0.9, 0.04]], 0.06, m.brass, { parent: negative, segments: 8 });
  // Two-contact bench, cast and gallery ladder in the east.
  const bench = ctx.group('Two-contact salt bench', 9.6, 0.2, 5.1);
  ctx.box(3.4, 0.22, 1.1, m.salt, 0, 0.78, 0, { parent: bench });
  for (const x of [-1.25, 1.25]) for (const z of [-0.34, 0.34]) ctx.cyl(0.06, 0.08, 0.74, m.brass, x, 0.37, z, { parent: bench, seg: 6 });
  for (const x of [-0.68, 0.68]) {
    ctx.torus(0.2, 0.045, m.iron, x, 0.96, 0, { parent: bench, rot: [Math.PI / 2, 0, 0] });
    ctx.box(0.26, 0.04, 0.28, m.iron, x, 0.91, 0.02, { parent: bench });
  }
  // Dark salt cast and magnifying lens.
  const cast = ctx.group('Closed-gate cast', 12.8, 0.42, 3.1);
  ctx.box(2.3, 2.4, 0.34, m.stoneDark, 0, 1.45, 0, { parent: cast });
  ctx.torus(0.82, 0.18, m.brass, 0, 1.6, 0.24, { parent: cast, arc: Math.PI });
  ctx.box(1.35, 1.72, 0.16, m.woodDark, 0, 1.05, 0.26, { parent: cast });
  ctx.torus(0.31, 0.045, m.brass, 0.45, 1.32, 0.39, { parent: cast });
  ctx.cyl(0.24, 0.24, 0.055, m.glassWarm, 0.45, 1.32, 0.4, { parent: cast, rot: [Math.PI / 2, 0, 0], cast: false });
  ctx.tube([[0.69, 1.15, 0.4], [0.9, 0.88, 0.44]], 0.038, m.brass, { parent: cast, segments: 8 });
  // Listening gallery and chair high in the salt.
  const gallery = ctx.group('Salt listening gallery', 2.5, 2.1, -5.9);
  ctx.box(7.5, 0.45, 2.0, m.salt, 0, -0.22, 0, { parent: gallery });
  for (let i = 0; i < 8; i++) ctx.cyl(0.045, 0.055, 0.95, m.brass, -3.25 + i * 0.92, 0.46, 0.86, { parent: gallery, seg: 5 });
  ctx.box(7.2, 0.08, 0.08, m.brass, 0, 0.95, 0.86, { parent: gallery });
  styleSaltChair(ctx, -1.0, 0.34, 0.0, gallery, 1.18);
  // Raised maintenance lift ladder in the far east.
  for (const x of [16.4, 17.25]) ctx.tube([[x, 0, -4.6], [x, 1.3, -4.8], [x, 4.1, -5.1]], 0.07, m.brass, { segments: 18 });
  for (let i = 0; i < 9; i++) ctx.beam([16.4, 0.36 + i * 0.43, -4.65 - i * 0.02], [17.25, 0.36 + i * 0.43, -4.65 - i * 0.02], 0.038, 0.038, m.ceramic, { seg: 6 });

  // Inverted fans, salt pillars, sparse teal pool plants, crystalline ruins.
  for (const [x, y, z, s] of [[-15.3, 6.2, -4.0, 1.0], [-8.2, 5.7, -5.0, 0.8], [0.2, 6.4, -5.8, 1.0], [8.7, 5.9, -4.6, 0.92], [15.6, 6.0, -4.4, 0.82]]) {
    addSaltFan(ctx, x, y, z, s);
  }
  for (let i = 0; i < 22; i++) {
    const x = -21 + ctx.rand() * 42;
    const z = i % 2 ? 8.5 + ctx.rand() * 4.1 : -6.3 + ctx.rand() * 2.0;
    ctx.cone(0.18 + ctx.rand() * 0.36, 0.5 + ctx.rand() * 1.5, i % 3 ? m.salt : m.ceramic, x, 0.45, z, {
      seg: 5, rot: [(ctx.rand() - 0.5) * 0.18, ctx.rand() * TAU, (ctx.rand() - 0.5) * 0.23],
    });
  }
  for (let i = 0; i < 10; i++) {
    const x = -20 + ctx.rand() * 40;
    const z = 7.7 + ctx.rand() * 3.5;
    if (Math.abs(x - 9.6) > 2.7) ctx.plant(x, 0.15, z, i % 2 ? 'fern' : 'moss', { growth: 0.75 + ctx.rand() * 0.35 });
  }
  // Sound/visible ripples from the pool and a ceramic bird-shaped wick outside.
  for (let i = 0; i < 6; i++) {
    const ring = ctx.torus(0.55 + i * 0.65, 0.026, m.brass, -2.5, 0.32, 5.0 + (i % 2) * 0.3, { rot: [Math.PI / 2, 0, 0], cast: false });
    ring.material = ring.material.clone();
    ring.material.transparent = true;
    ring.material.opacity = 0.22;
  }
  const kite = createCreature('moth', { materials: m });
  kite.position.set(8.2, 2.6, 3.9);
  kite.scale.setScalar(0.68);
  ctx.addActor('glasswing', kite);
  ctx.fountainMotes(42, { radiusX: 19, radiusZ: 11, height: 5.5, color: 0xfff1be, size: 0.06, opacity: 0.55 });
  ctx.rain(32, { width: 48, depth: 30, height: 9, color: 0xffebe0, opacity: 0.07 });

  addAnchors(ctx, [
    ['mosaic', -11.55, 0.65, 3.0, 'Incomplete swimmer mosaic', 2.1],
    ['echo', -3.6, 1.05, 4.7, 'Three-basin echo arches', 2.2],
    ['negative', 5.5, 1.1, 4.1, 'Glass negative stand', 1.85],
    ['bench', 9.6, 1.2, 5.1, 'Two-contact bench', 1.9],
    ['cast', 12.8, 1.22, 3.1, 'Closed-gate cast and lens', 1.9],
    ['gallery', 1.5, 2.45, -5.2, 'Salt listening gallery', 1.9],
    ['chair', 1.5, 2.6, -5.7, 'Keeper’s listening chair', 1.8],
  ]);
}

function styleSaltChair(ctx, x, y, z, parent, s = 1) {
  const g = ctx.group('Mineral chair', x, y, z, parent);
  g.scale.setScalar(s);
  ctx.box(0.86, 0.14, 0.82, ctx.materials.salt, 0, 0.42, 0, { parent: g });
  ctx.box(0.86, 0.96, 0.13, ctx.materials.salt, 0, 0.88, -0.36, { parent: g, rot: [-0.08, 0, 0] });
  for (const x1 of [-0.34, 0.34]) for (const z1 of [-0.30, 0.30]) ctx.cyl(0.05, 0.065, 0.46, ctx.materials.brass, x1, 0.23, z1, { parent: g, seg: 6 });
  ctx.torus(0.45, 0.065, ctx.materials.brass, 0, 0.53, 0.43, { parent: g, arc: Math.PI, rot: [0, 0, 0] });
  // One polished arm is newly clean.
  ctx.box(0.89, 0.10, 0.1, ctx.materials.ceramic, 0, 0.66, 0.34, { parent: g });
  return g;
}

function addUpsideDownTree(ctx, x, z, s = 1, o = {}) {
  const g = ctx.group('Upside-down orchard tree', x, o.y ?? 0, z);
  g.scale.setScalar(s);
  const barkMat = o.bark ?? ctx.materials.woodDark;
  // Trestle holds the old roots above the red pond.
  for (const sx of [-1.2, 1.2]) {
    ctx.beam([sx, 0, -0.65], [sx * 0.72, 2.5, 0], 0.13, 0.09, ctx.materials.iron, { parent: g, seg: 7 });
    ctx.beam([sx, 0, 0.65], [sx * 0.72, 2.5, 0], 0.13, 0.09, ctx.materials.iron, { parent: g, seg: 7 });
  }
  ctx.box(3.3, 0.2, 1.15, ctx.materials.woodDark, 0, 2.52, 0, { parent: g });
  // Trunk reaches up into root crown, with fine white roots drifting down.
  ctx.tube([[0, 2.6, 0], [-0.18, 4.1, 0.08], [0.22, 5.7, 0], [0.02, 7.0, 0.06]], 0.36, barkMat, { parent: g, segments: 22, radial: 8 });
  const crown = ctx.group('Root crown', 0.02, 6.9, 0.06, g);
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10 + ctx.rand() * 0.35;
    const len = 1.3 + ctx.rand() * 1.5;
    const end = [Math.cos(a) * len, 0.25 + ctx.rand() * 0.8, Math.sin(a) * len];
    ctx.tube([[0, 0, 0], [end[0] * 0.55, end[1] * 0.3 + 0.3, end[2] * 0.55], end], 0.13, ctx.materials.wood, { parent: crown, segments: 14, radial: 6 });
    // Hanging white root hairs.
    ctx.tube([end, [end[0] + Math.sin(a) * 0.3, end[1] - 0.92, end[2] + Math.cos(a) * 0.25], [end[0] + Math.sin(a) * 0.6, end[1] - 1.75 - ctx.rand() * 0.7, end[2]]],
      0.025, ctx.materials.ceramic, { parent: crown, segments: 10, radial: 4, cast: false });
    const leaves = 4 + (i % 3);
    for (let j = 0; j < leaves; j++) {
      ctx.leaf(end[0] + (ctx.rand() - 0.5) * 0.8, end[1] - 0.2 - ctx.rand() * 0.9, end[2] + (ctx.rand() - 0.5) * 0.8,
        i % 4 === 0 ? ctx.materials.coral : i % 3 === 0 ? ctx.materials.jade : ctx.materials.leaf,
        0.65 + ctx.rand() * 0.5, [(ctx.rand() - 0.5) * 0.8, ctx.rand() * TAU, (ctx.rand() - 0.5) * 0.8], crown);
    }
  }
  // Glowing fruit hanging below the canopy.
  const fruit = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.8;
    const f = ctx.sphere(0.17, i % 2 ? ctx.materials.lamp : ctx.materials.coral, Math.cos(a) * (0.6 + i * 0.22), 4.25 - (i % 3) * 0.38, Math.sin(a) * 0.55, {
      parent: g, scale: [0.86, 1.1, 0.86], seg: 9, cast: false,
    });
    ctx.cyl(0.018, 0.025, 1.2, ctx.materials.jade, f.position.x, f.position.y + 0.65, f.position.z, { parent: g, seg: 5 });
    fruit.push({ f, phase: i * 1.3 });
  }
  ctx.addAnimated(g, (t) => {
    crown.rotation.z = Math.sin(t * 0.4 + x) * 0.025;
    fruit.forEach(({ f, phase }) => { f.scale.y = 1.1 + Math.sin(t * 1.2 + phase) * 0.08; });
  });
  return g;
}

function orchardBlock(ctx) {
  const m = ctx.materials;
  const surf = districtSurfaces(ctx, 'orchard');
  worldGridPlane(ctx, surf.terrain ?? m.ground, 72, 56, 0, -0.08, 0);
  addHills(ctx, [0x39283f, 0x5a3047, 0x6d4350, 0x7e5c5a], { z: -19, depth: 8, height: 9.5, radius: 5.8, count: 12 });
  // Shallow red mirror pond occupying the center background. A deeper wine
  // red so it reads as still water rather than a bright red plate.
  const pondTex = makeDistrictWaterTexture('orchard');
  if (pondTex) pondTex.repeat.set(4, 4);
  const pondMat = new THREE.MeshPhysicalMaterial({
    color: pondTex ? 0xffffff : 0x8c3337, map: pondTex ?? null, roughness: 0.14, metalness: 0.08, transparent: true, opacity: 0.86,
    clearcoat: 0.72, clearcoatRoughness: 0.16, depthWrite: false, side: THREE.DoubleSide,
  });
  ctx.circle(7.3, pondMat, -1.6, 0.06, -1.6, { rot: [-Math.PI / 2, 0, 0], cast: false });
  ctx.torus(7.35, 0.22, m.stoneDark, -1.6, 0.07, -1.6, { rot: [Math.PI / 2, 0, 0], cast: false });
  // Sky reflection panels sit on the pond surface, broken by ripples.
  for (let i = 0; i < 8; i++) {
    ctx.sphere(1.2 + (i % 3) * 0.6, i % 2 ? m.ceramic : m.coral, -6.4 + i * 1.55, 0.10, -1.8 + (i % 2) * 1.1,
      { scale: [1.25, 0.025, 0.22], rot: [0, (ctx.rand() - 0.5) * 0.3, 0], cast: false });
  }
  // Coral ground path and roots.
  ctx.box(38, 0.18, 4.0, m.coral, 0, 0.04, 5.3);
  ctx.box(36.5, 0.06, 1.5, m.ceramic, 0, 0.17, 5.35);
  for (let i = 0; i < 12; i++) {
    ctx.sphere(0.8 + (i % 3) * 0.25, i % 2 ? m.jade : m.coral, -17 + i * 3.1, 0.10, 5.1 + (ctx.rand() - 0.5) * 1.4,
      { scale: [1.5, 0.12, 0.46], rot: [0, 0, 0] });
  }
  // Upside-down orchard trees on trestles.
  addUpsideDownTree(ctx, -16.8, -2.0, 1.0, { bark: surf.bark });
  addUpsideDownTree(ctx, -10.5, -5.1, 0.92, { bark: surf.bark });
  addUpsideDownTree(ctx, -5.2, 8.9, 0.82, { bark: surf.bark });
  addUpsideDownTree(ctx, 12.8, -6.7, 1.03, { bark: surf.bark });
  addUpsideDownTree(ctx, 18.1, 8.2, 0.84, { bark: surf.bark });
  // Oldest tree grows through two closed train doors.
  const oldTree = ctx.group('Oldest tree and closed train doors', -19.2, 0.04, 3.4);
  ctx.box(0.32, 3.6, 2.55, m.iron, 0.0, 1.8, 0, { parent: oldTree });
  ctx.box(0.32, 3.6, 2.55, m.iron, 0.33, 1.8, 0, { parent: oldTree });
  for (const z of [-0.64, 0.64]) {
    ctx.box(0.12, 2.65, 1.18, m.woodDark, 0.23, 1.64, z, { parent: oldTree });
    ctx.box(0.13, 0.83, 0.76, m.glassWarm, 0.31, 2.15, z, { parent: oldTree, cast: false });
    ctx.torus(0.15, 0.035, m.brass, 0.43, 1.42, z, { parent: oldTree, rot: [0, Math.PI / 2, 0] });
  }
  ctx.tube([[0.42, 0, 0], [0.65, 1.4, 0.12], [0.28, 3.4, 0], [0.8, 5.4, -0.2], [1.8, 6.6, 0]], 0.42, surf.bark ?? m.woodDark, { parent: oldTree, segments: 28, radial: 9 });
  for (let i = 0; i < 8; i++) {
    const a = i * 1.6;
    ctx.leaf(0.8 + Math.cos(a) * 1.15, 5.45 + Math.sin(a) * 0.6, Math.sin(a) * 1.0, i % 2 ? m.jade : m.coral,
      0.95, [(ctx.rand() - 0.5) * 0.6, ctx.rand() * TAU, (ctx.rand() - 0.5) * 0.8], oldTree);
  }

  // Circular archive: cups in rows, ceramic casts and drawers, long low eaves.
  const archive = ctx.group('Seed archive', 7.3, 0.0, -1.7);
  ctx.cyl(4.6, 4.9, 0.62, surf.masonry ?? m.brickDark, 0, 0.31, 0, { parent: archive, seg: 20 });
  ctx.cyl(4.25, 4.25, 0.12, m.ceramic, 0, 0.62, 0, { parent: archive, seg: 20 });
  ctx.torus(4.45, 0.26, m.brass, 0, 3.15, 0, { parent: archive, rot: [Math.PI / 2, 0, 0] });
  ctx.cyl(4.55, 4.8, 0.5, m.coral, 0, 3.32, 0, { parent: archive, seg: 20 });
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    ctx.cyl(0.11, 0.16, 2.58, m.brass, Math.cos(a) * 4.15, 1.84, Math.sin(a) * 4.15, { parent: archive, seg: 7 });
    addArch(ctx, Math.cos(a + 0.39) * 4.1, 2.7, Math.sin(a + 0.39) * 4.1, 2.9, 1.1, {
      parent: archive, material: m.coral, thick: 0.14, brassBand: false, rot: [0, -a, 0],
    });
  }
  // Archive masonry face facing the play camera (+z): mouth-shaped ceramic trays.
  const mouthTraces = [[-1.45, 1.42, 0.34, 0.2], [-0.45, 1.42, 0.19, 0.13], [0.55, 1.42, 0.29, 0.18], [1.48, 1.42, 0.13, 0.10]];
  for (let i = 0; i < mouthTraces.length; i++) {
    const [x, y, w, h] = mouthTraces[i];
    ctx.box(w * 1.8, h * 2.0, 0.18, m.ceramic, x, y, 4.15, { parent: archive });
    ctx.torus(h * 0.75, 0.045, i === 1 ? m.glassWarm : m.brass, x, y, 4.27, { parent: archive, arc: Math.PI * 1.5 });
    ctx.box(w * 0.72, 0.035, 0.06, m.woodDark, x, y, 4.28, { parent: archive, rot: [0, 0, i === 2 ? -0.18 : 0.05], cast: false });
    // Empty hook where a visitor should hang.
    ctx.torus(0.075, 0.022, m.iron, x, y - 0.45, 4.22, { parent: archive, arc: Math.PI * 1.65, rot: [0, 0, -0.5] });
  }
  // Doorway/ellipse and warm interior light.
  ctx.box(2.1, 2.55, 0.25, m.woodDark, 0.2, 1.9, 4.22, { parent: archive });
  ctx.torus(1.05, 0.22, m.brass, 0.2, 3.16, 4.3, { parent: archive, arc: Math.PI });
  ctx.box(1.5, 1.8, 0.1, m.lamp, 0.2, 1.82, 4.37, { parent: archive, cast: false });
  ctx.lamp(-1.8, 3.05, 4.45, { parent: archive, color: 0xffdb82, light: true, intensity: 1.5, distance: 7, seed: 66 });
  // Drawer honeycomb on the archive side near the drawers anchor.
  const drawers = ctx.group('Spare archive drawers', 11.9, 0.52, 1.6);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
    const x = (c - 2) * 0.48;
    const y = 0.27 + r * 0.42;
    ctx.box(0.37, 0.30, 0.15, (r + c) % 7 === 0 ? m.woodDark : m.ceramic, x, y, 0, { parent: drawers });
    ctx.cyl(0.035, 0.035, 0.07, m.brass, x, y, 0.11, { parent: drawers, rot: [Math.PI / 2, 0, 0], seg: 7 });
  }
  ctx.box(2.7, 0.18, 0.65, surf.timber ?? m.woodDark, 0, 0.08, 0, { parent: drawers });
  // Last Bell bloom on its ceramic stand.
  const stand = ctx.group('Last Bell stand', 4.4, 0.22, 4.7);
  ctx.cyl(0.58, 0.74, 0.82, m.ceramic, 0, 0.41, 0, { parent: stand, seg: 14 });
  ctx.torus(0.67, 0.08, m.brass, 0, 0.79, 0, { parent: stand, rot: [Math.PI / 2, 0, 0] });
  ctx.cyl(0.48, 0.48, 0.06, m.soil, 0, 0.82, 0, { parent: stand, cast: false });
  const bloom = ctx.plant(0, 0.82, 0, 'lastbell', { parent: stand, growth: 1.22, scale: 1.15 });
  // Bloom's long white tongue and jade stamen, emphasizing unusual scale.
  ctx.tube([[0.02, 1.74, 0.03], [0.5, 1.98, 0.16], [1.15, 1.88, 0.12], [1.55, 2.12, 0.05]], 0.055, m.ceramic, { parent: stand, segments: 20 });
  ctx.sphere(0.085, m.jade, 0.25, 1.92, 0.16, { parent: stand, seg: 9 });
  // Graft and tuning bench, archive tools, empty mesh sleeves with watered soil.
  const bench = ctx.group('Field bench', -2.6, 0.22, 6.2);
  ctx.box(3.8, 0.2, 1.25, surf.timber ?? m.wood, 0, 1.0, 0, { parent: bench });
  for (const x of [-1.45, 1.45]) for (const z of [-0.42, 0.42]) ctx.cyl(0.07, 0.1, 0.98, m.iron, x, 0.49, z, { parent: bench, seg: 7 });
  ctx.box(1.1, 0.09, 0.72, m.ceramic, -1.1, 1.14, 0, { parent: bench });
  ctx.box(0.62, 0.08, 0.72, m.soil, -1.15, 1.20, 0, { parent: bench });
  ctx.plant(-1.15, 1.21, 0, 'lastbell', { parent: bench, growth: 0.9, scale: 0.9 });
  ctx.cyl(0.34, 0.34, 0.08, m.brass, 0.95, 1.16, 0, { parent: bench, rot: [Math.PI / 2, 0, 0], seg: 16 });
  ctx.circle(0.26, m.glassWarm, 0.95, 1.16, 0.06, { parent: bench, cast: false });
  for (let i = 0; i < 3; i++) ctx.tube([[0.22 + i * 0.16, 1.15, 0.3], [0.38 + i * 0.16, 1.28, 0.46], [0.52 + i * 0.16, 1.24, 0.61]], 0.025, m.brass, { parent: bench, segments: 8 });
  // Tuning bellows with ceramic damper, filter jar and shutter.
  const tuner = ctx.group('Bloom tuner', -6.1, 0.22, 6.1);
  ctx.box(2.5, 0.52, 0.88, surf.timber ?? m.woodDark, 0, 0.26, 0, { parent: tuner });
  ctx.cyl(0.42, 0.5, 0.74, m.terracotta, 0, 0.75, 0, { parent: tuner, seg: 12 });
  ctx.cyl(0.48, 0.48, 0.08, m.brass, 0, 1.15, 0, { parent: tuner, seg: 12 });
  ctx.torus(0.44, 0.055, m.brass, 0, 1.15, 0, { parent: tuner, rot: [Math.PI / 2, 0, 0] });
  ctx.tube([[0.38, 0.8, 0], [0.9, 1.1, 0.15], [1.35, 0.88, 0.15]], 0.095, m.copper, { parent: tuner, segments: 14 });
  ctx.cyl(0.26, 0.3, 0.72, m.glass, 0.75, 0.9, -0.28, { parent: tuner, seg: 11 });
  ctx.cyl(0.22, 0.22, 0.18, m.water, 0.75, 0.74, -0.28, { parent: tuner, seg: 11, cast: false });
  ctx.box(0.78, 0.82, 0.13, m.woodDark, -0.1, 1.7, -0.48, { parent: tuner });
  ctx.box(0.64, 0.68, 0.08, m.glassWarm, -0.1, 1.7, -0.39, { parent: tuner, cast: false });
  // Long rows of empty mesh sleeves over watered soil.
  const sleeves = ctx.group('Empty mesh sleeves', -11.2, 0.2, 8.3);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) {
    const x = col * 0.86;
    const z = row * 0.78;
    ctx.box(0.62, 0.08, 0.46, m.soil, x, 0.12, z, { parent: sleeves, cast: false });
    ctx.cyl(0.20, 0.25, 0.88, m.glass, x, 0.56, z, { parent: sleeves, seg: 8, cast: false });
    ctx.torus(0.24, 0.025, m.brass, x, 1.02, z, { parent: sleeves, rot: [Math.PI / 2, 0, 0] });
    ctx.cyl(0.014, 0.018, 1.8, m.brass, x, 0.95, z, { parent: sleeves, seg: 5 });
  }
  // Huge room-sized inspection wheel in the back right.
  const wheel = ctx.group('Inspection wheel the size of a room', 16.9, 3.5, -1.2);
  ctx.torus(3.45, 0.28, m.brass, 0, 0, 0, { parent: wheel, rot: [0, 0, 0], seg: 24 });
  ctx.torus(2.95, 0.12, m.coral, 0, 0, 0.08, { parent: wheel });
  ctx.cyl(0.45, 0.45, 0.45, m.iron, 0, 0, 0.06, { parent: wheel, rot: [Math.PI / 2, 0, 0], seg: 12 });
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    ctx.beam([Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], [Math.cos(a) * 3.16, Math.sin(a) * 3.16, 0], 0.065, 0.065, m.copper, { parent: wheel, seg: 6 });
    ctx.sphere(0.19, i % 3 ? m.ceramic : m.lamp, Math.cos(a) * 2.7, Math.sin(a) * 2.7, 0.17, { parent: wheel, seg: 8 });
  }
  ctx.addAnimated(wheel, (t) => { wheel.rotation.z = t * 0.06; });
  // White inspection hooks / tiny blooms around the gallery.
  for (let i = 0; i < 9; i++) {
    const x = 13.0 + (i % 3) * 1.0;
    const y = 5.1 + Math.floor(i / 3) * 0.58;
    ctx.sphere(0.18, m.ceramic, x, y, -3.6, { scale: [1.1, 0.55, 0.8], seg: 9 });
    ctx.cyl(0.018, 0.02, 0.72, m.brass, x, y + 0.37, -3.6, { seg: 5 });
  }
  // Red foliage, jade plants and cool fruit glow.
  ctx.scatterGrass({ minX: -22, maxX: 22, minZ: 0, maxZ: 13.5 }, 320, [m.jade, m.coral, m.leaf], {
    y: 0.12, exclude: (x, z) => z > 3.75 && z < 6.85 && x > -19 && x < 19, minScale: 0.36, maxScale: 0.9,
  });
  ctx.scatterFlowers({ minX: -22, maxX: 22, minZ: 4, maxZ: 13 }, 88, [m.ceramic, m.lamp, m.jade], { y: 0.12 });
  for (const [x, z, k] of [[-6.9, 7.8, 'fern'], [1.5, 8.0, 'hinge'], [7.8, 8.7, 'bell'], [17.4, 8.1, 'reed']]) ctx.plant(x, 0.18, z, k, { growth: 0.95, scale: 1.1 });
  const snail = createCreature('snail', { materials: m });
  snail.position.set(-8.2, 0.28, 6.8);
  snail.scale.setScalar(0.74);
  ctx.addActor('snail', snail, (t) => {
    snail.userData.animate(t);
    snail.position.x = -8.2 + Math.sin(t * 0.13) * 1.9;
  });
  ctx.fountainMotes(56, { radiusX: 19, radiusZ: 11, height: 6.0, color: 0xffdb82, size: 0.07, opacity: 0.62 });
  ctx.rain(45, { width: 48, depth: 30, height: 9.5, color: 0xffc8b3, opacity: 0.08 });

  addAnchors(ctx, [
    ['casts', 6.3, 1.05, 2.55, 'Three ceramic mouth casts', 2.1],
    ['tuner', -6.1, 1.2, 6.1, 'Bloom tuner and archive kit', 1.9],
    ['bench', -2.6, 1.35, 6.2, 'Field bench', 2.0],
    ['bloom', 4.4, 1.55, 4.7, 'Last Bell stand', 1.85],
    ['drawers', 11.9, 1.22, 1.72, 'Spare archive drawers', 1.85],
    ['stand', 4.4, 1.25, 4.0, 'Living stand and pressed record', 1.8],
    ['sedgespot', 9.5, 1.25, 4.9, 'Sedge’s quiet archive path', 1.8],
  ]);
}

function addWeatherBasin(ctx, x, z, labelColorMat, s = 1) {
  const g = ctx.group('Water budget basin', x, 0.3, z);
  g.scale.setScalar(s);
  ctx.cyl(1.3, 1.55, 0.62, ctx.materials.iron, 0, 0.31, 0, { parent: g, seg: 16 });
  ctx.torus(1.36, 0.11, ctx.materials.brass, 0, 0.64, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
  ctx.cyl(1.12, 1.12, 0.12, labelColorMat, 0, 0.69, 0, { parent: g, cast: false });
  for (let i = 0; i < 5; i++) ctx.torus(0.25 + i * 0.17, 0.025, ctx.materials.ceramic, 0, 0.76, 0, { parent: g, rot: [Math.PI / 2, 0, 0], cast: false });
  return g;
}

function engineBlock(ctx) {
  const m = ctx.materials;
  const surf = districtSurfaces(ctx, 'engine');
  worldGridPlane(ctx, surf.terrain ?? m.ground, 72, 56, 0, -0.08, 0);
  addHills(ctx, [0x161b3b, 0x20264c, 0x303964, 0x464b79], { z: -20, depth: 8, height: 11, radius: 5.8, count: 12 });
  // Cloud deck planes give the hydraulic station a true altitude.
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0x8c86b8, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 8; i++) {
    ctx.sphere(3.2 + (i % 3) * 1.1, cloudMat, -25 + i * 7.2, 2.3 + (i % 2) * 1.8, -12.5 - (i % 3) * 1.4, {
      scale: [1.8, 0.2, 0.8], cast: false, seg: 18,
    });
  }
  // Hydraulic deck itself, high above the cloud layer.
  const deck = ctx.group('Hydraulic weather deck', 0, 0.25, 0);
  ctx.box(46, 0.42, 24, surf.masonry ?? m.stoneDark, 0, -0.21, -0.5, { parent: deck });
  ctx.box(42, 0.12, 18.5, m.violet, 0, 0.05, 0.2, { parent: deck });
  ctx.box(37, 0.10, 3.7, surf.timber ?? m.stonePale, 0, 0.12, 5.25, { parent: deck });
  for (let i = 0; i < 20; i++) ctx.box(0.38, 0.11, 4.0, i % 2 ? m.iron : m.brass, -18.2 + i * 1.92, 0.17, 5.2, { parent: deck, cast: false });
  // Massive hydraulic ring, resting on a low plinth on the plate. Its old
  // centre at y 5.8 carried the bottom of the stone torus 0.6 under the deck,
  // so the ring read as though it were sunk through the floor.
  ctx.box(2.9, 0.06, 2.2, m.brass, 8.0, 0.15, -4.5, { parent: deck, cast: false });
  ctx.box(2.6, 0.22, 1.9, surf.masonry ?? m.stoneDark, 8.0, 0.29, -4.5, { parent: deck });
  const ring = ctx.group('District-sized ascent ring', 8.0, 7.06, -4.5);
  ctx.torus(5.75, 0.66, m.stoneDark, 0, 0, 0, { parent: ring, seg: 30 });
  ctx.torus(5.55, 0.16, m.brass, 0, 0, 0.45, { parent: ring, seg: 30 });
  ctx.torus(4.9, 0.12, m.coral, 0, 0, 0.35, { parent: ring, seg: 30 });
  for (let i = 0; i < 18; i++) {
    const a = i * TAU / 18;
    ctx.box(0.68, 0.32, 0.6, i % 4 === 0 ? m.lamp : m.brass, Math.cos(a) * 5.55, Math.sin(a) * 5.55, 0.6, { parent: ring, rot: [0, 0, a], cast: false });
  }
  ctx.addAnimated(ring, (t) => { ring.rotation.z = Math.sin(t * 0.2) * 0.035; });

  // Left approach and miniature station, matching the real framework.
  const approach = ctx.group('Invariant calibration approach', -17.3, 0.45, 5.2);
  ctx.box(7.2, 0.3, 2.4, surf.masonry ?? m.stoneDark, 0, 0.03, 0, { parent: approach });
  // Rail lines sunk into the deck as low inlays (iron 1.5 cm, brass 3.5 cm
  // proud of the deck top at local y 0.18). They used to stand up to 0.15 m
  // high, shin-high bars across the approach the keeper walked straight through.
  for (const z of [-0.65, 0.65]) {
    ctx.box(7.0, 0.06, 0.11, m.iron, 0, 0.165, z, { parent: approach });
    ctx.box(7.0, 0.03, 0.045, m.brass, 0, 0.2, z, { parent: approach, cast: false });
  }
  ctx.tube([[-3.35, 0.14, -0.65], [-3.7, 0.9, -0.65], [-3.4, 1.8, -0.65]], 0.065, m.iron, { parent: approach, segments: 12 });
  ctx.tube([[-3.35, 0.14, 0.65], [-3.7, 0.9, 0.65], [-3.4, 1.8, 0.65]], 0.065, m.iron, { parent: approach, segments: 12 });
  // The Invariant gate: an open brass portal across the deck instead of the old
  // solid 0.7 x 1.65 x 1.55 m block that filled the anchor on the walking ground.
  // Two jambs on stone feet and a lintel leave a 1.02 m wide, 1.45 m high doorway
  // (z -0.51..0.51, local y 0.18..1.63) centred on the invariantApproach anchor,
  // under the coral arch turned to span the road, so Purl can stand in the
  // doorway and walk through it to "Follow the rail interval".
  for (const sz of [-1, 1]) {
    ctx.box(0.5, 0.08, 0.33, m.stoneDark, 0, 0.22, sz * 0.645, { parent: approach, cast: false });
    ctx.box(0.4, 1.45, 0.27, m.brass, 0, 0.18 + 0.725, sz * 0.645, { parent: approach });
  }
  ctx.box(0.4, 0.24, 1.56, m.brass, 0, 1.75, 0, { parent: approach });
  ctx.torus(0.48, 0.09, m.coral, 0, 1.87, 0, { parent: approach, arc: Math.PI, rot: [0, Math.PI / 2, 0] });
  // Little station miniature: its lamps light with actual inhabited houses.
  const miniature = ctx.group('Station miniature', 2.3, 0.24, 0);
  ctx.box(2.8, 0.16, 1.5, m.brickDark, 0, 0.08, 0, { parent: miniature });
  const miniHouses = [];
  for (let i = 0; i < 5; i++) {
    const h = ctx.box(0.36, 0.28 + (i % 2) * 0.12, 0.38, i % 2 ? m.terracotta : m.woodDark, -1.0 + i * 0.5, 0.32 + (i % 2) * 0.06, -0.15, { parent: miniature });
    const light = ctx.sphere(0.07, m.lamp, -1.0 + i * 0.5, 0.36 + (i % 2) * 0.08, 0.07, { parent: miniature, cast: false, seg: 7 });
    miniHouses.push(light);
  }
  ctx.cyl(0.035, 0.055, 1.55, m.iron, -1.2, 0.9, -0.45, { parent: miniature, seg: 6 });
  ctx.torus(0.22, 0.045, m.brass, -1.2, 1.64, -0.45, { parent: miniature });
  ctx.box(2.7, 0.06, 0.11, m.iron, 0, 0.28, 0.44, { parent: miniature });
  // Water-budget channels: slim inlaid threads on the plate, arriving from the
  // Ward side, running along the north edge of the lane and branching to the
  // three basins. (They used to be thick floating tubes that crossed the lane
  // at chest height, right across the view of the levers.)
  const waterA = new THREE.MeshBasicMaterial({ color: 0x58c9c8, transparent: true, opacity: 0.9 });
  const waterB = new THREE.MeshBasicMaterial({ color: 0xf0c35a, transparent: true, opacity: 0.9 });
  const waterC = new THREE.MeshBasicMaterial({ color: 0x8fd79f, transparent: true, opacity: 0.9 });
  const channels = ctx.group('Water budget channels', 0, 0, 0);
  const CH = 0.405;   // plate top 0.36 plus half the thread
  ctx.tube([[-22.6, 0.30, 0.5], [-20.6, 0.39, 1.6], [-16.4, CH, 2.55], [-11.0, CH, 2.75], [-4.4, CH, 2.75]], 0.048, waterA, { parent: channels, segments: 36, radial: 5, cast: false });
  ctx.tube([[-9.4, CH, 2.75], [-9.4, CH, 3.3], [-9.4, 0.56, 3.56], [-9.4, 0.84, 3.82]], 0.04, waterC, { parent: channels, segments: 18, radial: 5, cast: false });
  ctx.tube([[-4.4, CH, 2.75], [-4.4, CH, 3.3], [-4.4, 0.56, 3.56], [-4.4, 0.84, 3.82]], 0.04, waterB, { parent: channels, segments: 18, radial: 5, cast: false });
  ctx.tube([[-4.4, CH, 2.75], [0.6, CH, 2.72], [3.4, CH, 2.75], [3.4, CH, 3.3], [3.4, 0.56, 3.56], [3.4, 0.84, 3.82]], 0.04, waterA, { parent: channels, segments: 26, radial: 5, cast: false });
  for (const cx of [-9.4, -4.4]) ctx.cyl(0.11, 0.11, 0.05, m.brass, cx, CH + 0.03, 2.75, { parent: channels, seg: 10, cast: false });
  for (const bx of [-9.4, -4.4, 3.4]) ctx.torus(0.08, 0.03, m.brass, bx, 0.855, 3.84, { parent: channels, seg: 10, cast: false, rot: [Math.PI / 2 - 0.9, 0, 0] });
  // Three hydraulic model basins.
  addWeatherBasin(ctx, -9.4, 4.9, waterC, 0.8);
  addWeatherBasin(ctx, -4.4, 4.9, waterB, 0.8);
  addWeatherBasin(ctx, 3.4, 4.9, waterA, 0.8);
  // Giant divider wheel / inaccessible levers too far apart for Purl's arms.
  const levers = ctx.group('Inaccessible final levers', -0.5, 0.38, 6.0);
  ctx.box(4.8, 0.74, 1.35, m.iron, 0, 0.37, 0, { parent: levers });
  const leverL = ctx.group('Left final lever', -1.8, 0.74, 0, levers);
  ctx.cyl(0.06, 0.08, 1.75, m.brass, 0, 0.86, 0, { parent: leverL, seg: 7 });
  ctx.sphere(0.19, m.coral, 0, 1.78, 0, { parent: leverL, seg: 10 });
  const leverR = ctx.group('Right final lever', 1.8, 0.74, 0, levers);
  ctx.cyl(0.06, 0.08, 1.75, m.brass, 0, 0.86, 0, { parent: leverR, seg: 7 });
  ctx.sphere(0.19, m.coral, 0, 1.78, 0, { parent: leverR, seg: 10 });
  for (const x of [-1.8, 1.8]) ctx.torus(0.47, 0.11, m.brass, x, 0.77, 0, { parent: levers });
  const divider = ctx.group('Large distribution wheel', 0, 1.45, -0.1, levers);
  ctx.torus(1.02, 0.16, m.brass, 0, 0, 0, { parent: divider });
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    ctx.beam([0, 0, 0], [Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0], 0.065, 0.065, m.iron, { parent: divider, seg: 6 });
  }
  ctx.cyl(0.23, 0.23, 0.33, m.coral, 0, 0, 0.12, { parent: divider, rot: [Math.PI / 2, 0, 0], seg: 10 });
  // Summit platform (where final questions are answered).
  const summit = ctx.group('Summit inspection point', 5.0, 0.46, 7.4);
  ctx.box(5.2, 0.42, 2.6, m.stonePale, 0, 0.15, 0, { parent: summit });
  for (let i = 0; i < 6; i++) {
    ctx.cyl(0.06, 0.075, 1.1, m.brass, -2.2 + i * 0.88, 0.9, -1.1, { parent: summit, seg: 5 });
  }
  ctx.box(4.8, 0.10, 0.12, m.brass, 0, 1.42, -1.1, { parent: summit });
  // The single instrument projecting its red shadow at an impossible angle.
  ctx.cyl(0.14, 0.22, 2.85, m.iron, -1.4, 1.78, -0.5, { parent: summit, seg: 9 });
  ctx.cone(0.42, 0.72, m.coral, -1.1, 3.36, -0.55, { parent: summit, rot: [0, 0, -1.1], seg: 10 });
  const shadow = ctx.box(2.1, 0.035, 0.22, m.iron, 0.3, 0.41, 0.55, { parent: summit, rot: [0, 0.25, 0], cast: false });
  shadow.material = new THREE.MeshBasicMaterial({ color: 0x64152f, transparent: true, opacity: 0.65, depthWrite: false });

  // Far gallery across the river: lens, shutter, Oru's place, counterweighted lift.
  const gallery = ctx.group('Far gallery across the river', 14.2, 0.42, 4.9);
  ctx.box(9.8, 0.48, 3.5, surf.masonry ?? m.brickDark, 0, 0.13, 0, { parent: gallery });
  ctx.box(9.2, 0.11, 2.9, m.stonePale, 0, 0.42, 0, { parent: gallery });
  for (let i = 0; i < 10; i++) ctx.cyl(0.05, 0.065, 1.0, m.brass, -4.0 + i * 0.88, 0.92, -1.35, { parent: gallery, seg: 5 });
  ctx.box(8.4, 0.09, 0.1, m.brass, 0, 1.43, -1.35, { parent: gallery });
  // Far lens on a tripod.
  const lens = ctx.group('Far signal lens', -2.1, 0.42, 0.35, gallery);
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3;
    ctx.beam([Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], [0, 1.12, 0], 0.045, 0.035, m.brass, { parent: lens, seg: 6 });
  }
  ctx.cyl(0.52, 0.56, 0.36, m.brass, 0, 1.38, 0, { parent: lens, rot: [Math.PI / 2, 0, 0], seg: 18 });
  ctx.cyl(0.43, 0.43, 0.08, m.glassWarm, 0, 1.38, -0.21, { parent: lens, rot: [Math.PI / 2, 0, 0], seg: 18, cast: false });
  ctx.cyl(0.16, 0.16, 0.12, m.lamp, 0, 1.38, -0.28, { parent: lens, rot: [Math.PI / 2, 0, 0], seg: 12, cast: false });
  // Side shutter and irrigation gauge.
  const shutter = ctx.group('Gallery side screen and irrigation gauge', 1.0, 0.42, -0.15, gallery);
  ctx.box(2.6, 2.45, 0.24, m.woodDark, 0, 1.25, 0, { parent: shutter });
  const slat1 = ctx.box(2.35, 1.2, 0.12, m.glassWarm, 0, 1.78, 0.17, { parent: shutter, rot: [0.05, 0, 0], cast: false });
  const slat2 = ctx.box(2.35, 1.15, 0.12, m.glass, 0, 0.68, 0.17, { parent: shutter, rot: [-0.05, 0, 0], cast: false });
  ctx.tube([[-1.15, 0.42, 0.34], [0, 0.56, 0.38], [1.15, 0.44, 0.34]], 0.04, m.brass, { parent: shutter, segments: 12 });
  // Clean-armed chair facing the near station.
  styleSaltChair(ctx, 2.45, 0.42, 0.25, gallery, 0.95);
  // Counterweight lift chain and platform.
  ctx.tube([[3.7, 0.42, -0.8], [3.9, 2.7, -1.45], [4.55, 4.95, -1.6]], 0.055, m.brass, { parent: gallery, segments: 22 });
  ctx.box(1.55, 0.25, 1.35, m.woodDark, 4.55, 4.85, -1.6, { parent: gallery });
  ctx.cyl(0.56, 0.56, 0.34, m.iron, 3.65, 2.35, -1.3, { parent: gallery, rot: [Math.PI / 2, 0, 0], seg: 14 });
  // Oru's filaments already grow on the far bank, but no face or humanoid mime.
  const oruGround = ctx.group('Oru far-bank colony', 3.65, 0.48, 0.8, gallery);
  for (let i = 0; i < 17; i++) {
    const a = ctx.rand() * TAU;
    const r = 0.2 + ctx.rand() * 0.95;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = 0.5 + ctx.rand() * 0.9;
    ctx.tube([[x, 0, z], [x + Math.cos(a + 1) * 0.16, h * 0.52, z + Math.sin(a + 1) * 0.16], [x + Math.cos(a) * 0.2, h, z + Math.sin(a) * 0.2]],
      0.022, i % 4 === 0 ? m.lamp : m.glassWarm, { parent: oruGround, segments: 10, radial: 4 });
    ctx.sphere(0.065, i % 3 === 0 ? m.glassWarm : m.lampCool, x + Math.cos(a) * 0.2, h, z + Math.sin(a) * 0.2, { parent: oruGround, seg: 7, cast: false });
  }
  ctx.torus(0.38, 0.035, m.lamp, 0, 0.38, 0, { parent: oruGround, rot: [Math.PI / 2, 0, 0], cast: false });
  // Thin raised bridge across the gap between the summit's east edge (x 7.6)
  // and the far gallery's base (x 9.3). It used to run 7.2 m from x 7.2 to
  // 14.4, so its eastern 5 m lay inside the raised gallery and its rail posts
  // and rails poked up through the gallery slab; the bridge now spans only
  // the gap. Its deck top (group y 0.80 + 0.02) sits level with the summit
  // deck (0.82) and a hair above the gallery base (0.79), so the crossing is
  // one continuous raised walk; its rails rise to ~1.86, matching the
  // parapets on both decks. noBlocker keeps its slim rail posts from adding
  // padded auto-collider boxes in the crossing. The matching floor height is
  // the "Gallery bridge" entry in ENGINE_PLATFORMS (render/open-world.js).
  addBoardwalk(ctx, 8.45, 6.2, 1.7, 1.75, 0.80, { material: surf.masonry ?? m.stoneDark, rails: true, thickness: 0.25, name: 'Gallery bridge', noBlocker: true });
  // Giant hydraulic pistons and pressure vessels along edges.
  for (const x of [-22, 20.5]) {
    ctx.cyl(0.85, 1.0, 6.4, m.copper, x, 3.2, -5.7, { seg: 14 });
    ctx.cyl(0.35, 0.35, 7.6, m.iron, x, 3.8, -4.85, { seg: 10 });
    for (let j = 0; j < 3; j++) ctx.torus(1.02, 0.12, m.brass, x, 1.1 + j * 1.75, -5.7, { rot: [Math.PI / 2, 0, 0] });
  }
  // Atmospheric rain climbing / separating into threads, as slanted luminous lines.
  const threadMat = new THREE.MeshBasicMaterial({ color: 0x8be3df, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false });
  const rainThreads = [];
  for (let i = 0; i < 18; i++) {
    const x = -20 + ctx.rand() * 39;
    const z = -7.0 + ctx.rand() * 2.0;
    const mesh = ctx.cyl(0.022, 0.022, 2.6 + ctx.rand() * 2.6, threadMat, x, 4.2 + (i % 3), z, { rot: [0.22, 0, 0.32 + (ctx.rand() - 0.5) * 0.5], cast: false, seg: 4 });
    rainThreads.push({ mesh, baseY: mesh.position.y, phase: ctx.rand() * TAU });
  }
  ctx.addAnimated(deck, (t) => {
    rainThreads.forEach(({ mesh, baseY, phase }) => { mesh.position.y = baseY + Math.sin(t * 0.65 + phase) * 0.18; });
  });
  ctx.lamp(0, 4.0, 5.8, { style: 'hanging', color: 0xffe5a2, light: true, intensity: 1.8, distance: 9, seed: 80 });
  ctx.lamp(16.6, 4.0, 5.0, { style: 'hanging', color: 0xffe5a2, light: true, intensity: 1.4, distance: 8, seed: 81 });
  const kite = createCreature('kite', { materials: m });
  kite.position.set(-19.8, 3.4, 8.0);
  ctx.addActor('kite', kite);
  ctx.fountainMotes(80, { radiusX: 20, radiusZ: 12, height: 7.2, color: 0xffe5a2, size: 0.065, opacity: 0.55 });
  ctx.rain(120, { width: 48, depth: 30, height: 11, color: 0xbfe8ff, opacity: 0.16, length: 0.8 });

  addAnchors(ctx, [
    ['model', -3.5, 1.2, 4.9, 'Three-basin hydraulic model', 2.1],
    ['levers', -0.5, 1.35, 6.0, 'Inaccessible final levers', 2.1],
    ['summit', 5.0, 1.25, 7.4, 'Summit inspection point', 2.2],
    ['gallery', 16.3, 1.2, 5.2, 'Far gallery chair', 2.1],
    ['oru', 17.85, 1.15, 5.7, 'Oru’s far-bank filaments', 2.0],
    ['lens', 12.1, 2.25, 5.25, 'Far signal lens', 1.9],
    ['shutter', 15.2, 2.05, 4.75, 'Side screen and irrigation gauge', 1.9],
    ['invariantApproach', -17.3, 1.1, 5.2, 'Calibration approach', 2.0],
  ]);
}

function soundBlock(ctx) {
  const m = ctx.materials;
  // Cobalt open water and layered distant swells.
  // A matte-satin cobalt: heavy clearcoat gloss under the warm key light was
  // reflecting amber over the blue and reading olive, so keep the sheen mild.
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b5cc4, roughness: 0.42, metalness: 0.02, transparent: true, opacity: 0.94,
    clearcoat: 0.18, clearcoatRoughness: 0.5, depthWrite: false, side: THREE.DoubleSide,
    emissive: 0x06204a, emissiveIntensity: 0.55,
  });
  const soundSurf = districtSurfaces(ctx, 'sound');
  const surf = soundSurf;
  worldGridPlane(ctx, soundSurf.water ?? oceanMat, 76, 58, 0, 0.02, 0);
  const deepMat = new THREE.MeshBasicMaterial({ color: 0x102950, transparent: true, opacity: 0.5, depthWrite: false });
  for (let i = 0; i < 14; i++) {
    ctx.sphere(4.8 + (i % 3) * 1.2, deepMat, -27 + i * 4.2, 0.06, -15 + (i % 2) * 2.2, {
      scale: [1.7, 0.026, 0.52], rot: [0, (ctx.rand() - 0.5) * 0.3, 0], cast: false, seg: 18,
    });
  }
  // Sun path touching the water.
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffda91, transparent: true, opacity: 0.7, depthWrite: false });
  for (let i = 0; i < 11; i++) {
    ctx.circle(1.5 - i * 0.09, sunMat, -1.8, 0.075, -6.0 + i * 1.1, {
      rot: [-Math.PI / 2, 0, 0], scale: [1.7, 0.16, 1], cast: false,
    });
  }
  // Distant basalt shore and protected lookout.
  const shore = ctx.group('Outer Sound shore', 0, 0, 0);
  for (let i = 0; i < 13; i++) {
    const x = -25 + i * 4.2;
    ctx.rock(x, -12.5 - (i % 3) * 1.4, 1.5 + (i % 4) * 0.45, i % 2 ? m.stoneDark : m.violet, 0.05);
  }
  // Drying kelp line crossing the mid-water with orange bladder floats.
  const kelpLine = ctx.group('Drying kelp line', 0, 0.26, -5.9);
  ctx.tube([[-25, 0.12, 0], [-14, 0.38, 0.25], [-3, 0.1, -0.15], [8, 0.42, 0.2], [19, 0.13, 0], [25, 0.34, -0.2]], 0.055, m.clothCream, { segments: 48, radial: 5 });
  const kelps = [];
  for (let i = 0; i < 22; i++) {
    const x = -23 + i * 2.1 + (ctx.rand() - 0.5) * 0.5;
    const h = 0.55 + ctx.rand() * 1.2;
    const g = ctx.group('Kelp ribbon', x, 0.12, (ctx.rand() - 0.5) * 0.35, kelpLine);
    ctx.tube([[0, 0, 0], [0.12, -h * 0.5, 0.06], [-0.08, -h, -0.03]], 0.045, i % 4 === 0 ? m.leafGold : m.moss, { parent: g, segments: 10, radial: 5, cast: false });
    for (let j = 0; j < 3; j++) {
      ctx.sphere(0.075, i % 3 === 0 ? m.coral : m.lamp, Math.sin(j * 2) * 0.13, -0.2 - j * h * 0.28, 0.04 + j * 0.045, { parent: g, seg: 7, cast: false });
    }
    kelps.push({ g, phase: ctx.rand() * TAU });
  }
  ctx.addAnimated(kelpLine, (t) => {
    kelps.forEach(({ g, phase }) => { g.rotation.z = Math.sin(t * 0.85 + phase) * 0.09; });
  });
  // Main mooring landing and glass-floor skiff.
  const dock = ctx.group('Borrowed mail-skiff landing', -10.2, 0.52, 5.25);
  ctx.box(7.6, 0.44, 3.1, surf.timber ?? m.woodDark, 0, -0.02, 0, { parent: dock });
  for (let i = 0; i < 12; i++) ctx.box(0.42, 0.10, 3.25, i % 2 ? (surf.timber ?? m.wood) : m.brass, -3.35 + i * 0.61, 0.29, 0, { parent: dock });
  for (const x of [-3.45, 3.45]) for (const z of [-1.4, 1.4]) {
    ctx.cyl(0.10, 0.14, 1.72, m.brass, x, 0.86, z, { parent: dock, seg: 8 });
    ctx.sphere(0.16, m.brass, x, 1.77, z, { parent: dock, seg: 9 });
  }
  // Glass observation well in the deck.
  ctx.torus(1.18, 0.14, m.brass, 1.2, 0.34, 0, { parent: dock, rot: [Math.PI / 2, 0, 0] });
  ctx.circle(1.02, m.glass, 1.2, 0.35, 0, { parent: dock, rot: [-Math.PI / 2, 0, 0], cast: false });
  // Skiff hull with window frame and rope tie.
  const skiff = ctx.group('Three-fan window skiff', -1.0, 0.67, 5.2);
  ctx.sphere(2.65, surf.timber ?? m.woodDark, 0, 0, 0, { parent: skiff, scale: [1.85, 0.34, 0.75], seg: 20 });
  ctx.sphere(2.25, m.wood, 0, 0.08, 0.25, { parent: skiff, scale: [1.78, 0.25, 0.64], seg: 18 });
  ctx.torus(1.65, 0.16, m.brass, 0, 0.31, 0, { parent: skiff, rot: [Math.PI / 2, 0, 0], seg: 22 });
  // Arched viewing window rising from the bow.
  for (const x of [-0.9, 0.9]) ctx.tube([[x, 0.28, -0.55], [x, 1.55, -0.72], [x, 2.05, -0.4], [x, 1.6, 0.05], [x, 0.28, 0.25]], 0.06, m.brass, { parent: skiff, segments: 22 });
  ctx.plane(1.7, 1.3, m.glass, 0, 1.2, -0.65, { parent: skiff, rot: [-0.1, 0, 0], cast: false });
  ctx.box(1.58, 0.08, 0.10, m.brass, 0, 1.86, -0.49, { parent: skiff });
  ctx.tube([[0.6, 0.34, -0.1], [1.45, 0.2, 0.55], [2.8, 0.05, 0.75]], 0.028, m.clothCream, { parent: skiff, segments: 14 });
  // Oars tucked along the gunwale.
  ctx.beam([-1.8, 0.28, 0.65], [1.65, 0.28, 0.75], 0.035, 0.035, m.wood, { parent: skiff, seg: 6 });
  ctx.sphere(0.28, m.wood, -1.9, 0.28, 0.65, { parent: skiff, scale: [1.3, 0.2, 0.72], seg: 9 });
  // Second protected mooring.
  const mooring2 = ctx.group('Eastern protected mooring', 14.2, 0.36, 5.5);
  ctx.cyl(0.92, 1.15, 0.55, surf.timber ?? m.woodDark, 0, 0.1, 0, { parent: mooring2, seg: 14 });
  ctx.torus(0.86, 0.10, m.brass, 0, 0.42, 0, { parent: mooring2, rot: [Math.PI / 2, 0, 0] });
  ctx.cyl(0.11, 0.16, 1.85, m.brass, 0, 1.18, 0, { parent: mooring2, seg: 8 });
  ctx.sphere(0.17, m.brass, 0, 2.16, 0, { parent: mooring2, seg: 9 });
  ctx.torus(0.28, 0.065, m.clothCream, 0.25, 1.55, 0, { parent: mooring2, arc: Math.PI * 1.4 });
  // Glassy silver leaf-fish shoals.
  const shoalMat = new THREE.MeshPhysicalMaterial({
    color: 0xdce8ea, metalness: 0.58, roughness: 0.18, emissive: 0x284b62,
    emissiveIntensity: 0.35, transparent: true, opacity: 0.74,
  });
  const fishGeo = new THREE.SphereGeometry(0.17, 7, 5);
  const tailGeo = new THREE.ConeGeometry(0.13, 0.3, 4);
  const fish = [];
  const fishCount = Math.round(44 * ctx.q);
  for (let i = 0; i < fishCount; i++) {
    const f = ctx.group('Leaf fish', 2.5 + (ctx.rand() - 0.5) * 7.8, 0.18 + ctx.rand() * 0.26, -1.2 + (ctx.rand() - 0.5) * 5.0);
    ctx.mesh(fishGeo, shoalMat, 0, 0, 0, { parent: f, scale: [1.35, 0.55, 0.76], seg: 7, cast: false });
    ctx.mesh(tailGeo, shoalMat, -0.32, 0, 0, { parent: f, rot: [0, 0, Math.PI / 2], scale: [0.85, 0.62, 0.3], cast: false });
    f.rotation.y = ctx.rand() * TAU;
    fish.push({ f, phase: ctx.rand() * TAU, rx: 1.4 + ctx.rand() * 3.0, rz: 1.0 + ctx.rand() * 2.3, cx: 2.5, cz: -1.2 });
  }
  ctx.addAnimated(ctx.root, (t) => {
    fish.forEach(({ f, phase, rx, rz, cx, cz }) => {
      f.position.x = cx + Math.cos(t * 0.19 + phase) * rx;
      f.position.z = cz + Math.sin(t * 0.17 + phase * 0.7) * rz;
      const dx = -Math.sin(t * 0.19 + phase) * rx;
      const dz = Math.cos(t * 0.17 + phase * 0.7) * rz * 0.7;
      f.rotation.y = Math.atan2(dx, dz);
      f.position.y = 0.2 + Math.sin(t * 1.1 + phase) * 0.045;
    });
  });
  // The great three-fan filter feeder, each orange curtain opening in order.
  const feeder = ctx.group('Three-fan filter feeder', 5.1, 0.45, -4.3);
  ctx.sphere(3.6, m.stoneDark, 0, 0.58, 0, { parent: feeder, scale: [1.45, 0.58, 0.72], seg: 20 });
  ctx.sphere(2.7, m.ceramic, -0.1, 0.88, 0.2, { parent: feeder, scale: [1.35, 0.48, 0.72], seg: 18 });
  ctx.sphere(0.55, m.jade, 3.9, 0.67, 0.12, { parent: feeder, scale: [1.15, 0.88, 0.82], seg: 12 });
  for (let i = 0; i < 5; i++) ctx.tube([[2.8 + i * 0.18, 0.82, 0.12], [3.4 + i * 0.16, 1.25, 0.1 + (i - 2) * 0.16], [3.92, 0.88, 0.14 + (i - 2) * 0.2]], 0.035, m.coral, { parent: feeder, segments: 10 });
  const fans = [];
  const fanMats = [0xf07c35, 0xff9547, 0xffae5a];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: fanMats[i], emissive: 0x742508, emissiveIntensity: 0.32, roughness: 0.62,
      transparent: true, opacity: 0.88, side: THREE.DoubleSide,
    });
    const pivot = ctx.group(`Pleated fan ${i + 1}`, -1.9 + i * 1.5, 1.02, -0.24, feeder);
    const fan = ctx.plane(1.55, 2.5, mat, 0, 1.15, 0, { parent: pivot, cast: true, sx: 8, sy: 12 });
    const fanGeoPos = fan.geometry.attributes.position;
    const fanBase = new Float32Array(fanGeoPos.count * 3);
    for (let j = 0; j < fanGeoPos.count; j++) fanBase.set([fanGeoPos.getX(j), fanGeoPos.getY(j), fanGeoPos.getZ(j)], j * 3);
    for (let j = 0; j < 5; j++) {
      ctx.cyl(0.025, 0.035, 2.48, m.brass, -0.62 + j * 0.31, 1.15, 0.04, { parent: pivot, seg: 5 });
    }
    fans.push({ pivot, fan, mat, fanGeoPos, fanBase, index: i });
  }
  ctx.addAnimated(feeder, (t) => {
    const phase = (t % 18) / 18;
    fans.forEach(({ pivot, mat, fanGeoPos, fanBase, index }) => {
      const opening = Math.max(0, Math.min(1, (phase - index * 0.13) / 0.32));
      pivot.rotation.x = -0.92 + opening * 0.88;
      mat.opacity = 0.5 + opening * 0.42;
      for (let j = 0; j < fanGeoPos.count; j++) {
        const x = fanBase[j * 3];
        const y = fanBase[j * 3 + 1];
        fanGeoPos.setZ(j, Math.sin(t * 1.4 + y * 3.1 + x * 2.2 + index) * 0.10 * (0.35 + opening));
      }
      fanGeoPos.needsUpdate = true;
    });
  });
  // Quiet fish sheltering behind the last fan (revealed as it opens).
  for (let i = 0; i < 9; i++) {
    const f = ctx.sphere(0.17, shoalMat, -3.7 + (i % 3) * 0.38, 0.74 + (i % 2) * 0.14, -0.42, { parent: feeder, scale: [1.2, 0.5, 0.75], seg: 7, cast: false });
    ctx.cone(0.11, 0.23, shoalMat, f.position.x - 0.27, f.position.y, f.position.z, { parent: feeder, rot: [0, 0, -Math.PI / 2], cast: false });
  }
  // A glassy sounding ripple and floating orange bladders.
  for (let i = 0; i < 18; i++) {
    const x = -19 + ctx.rand() * 38;
    const z = -2.7 + ctx.rand() * 9.1;
    ctx.sphere(0.11 + ctx.rand() * 0.08, m.coral, x, 0.16, z, { scale: [1.1, 0.65, 1.1], seg: 8, cast: false });
  }
  const diver = createCreature('diver', { materials: m });
  diver.position.set(11.5, 0.4, -2.0);
  diver.scale.setScalar(0.95);
  diver.rotation.y = 0.5;
  ctx.addActor('diver', diver);
  const kite = createCreature('kite', { materials: m });
  kite.position.set(-15.8, 2.9, 8.0);
  kite.scale.setScalar(0.75);
  ctx.addActor('kite', kite);
  ctx.fountainMotes(44, { radiusX: 21, radiusZ: 12, height: 5.5, color: 0xffda91, size: 0.065, opacity: 0.5 });
  ctx.rain(55, { width: 50, depth: 30, height: 10, color: 0xb7f1f6, opacity: 0.11 });

  addAnchors(ctx, [
    ['mooring', -10.2, 1.28, 5.25, 'Glass-floor skiff landing', 2.2],
    ['feeding', 5.1, 1.45, 2.25, 'Three-fan feeding edge', 2.3],
    ['lead', 14.2, 1.3, 5.5, 'Eastern protected mooring', 2.1],
    ['panel', -1.0, 1.25, 5.2, 'Borrowed mail skiff', 2.0],
  ]);
}

function addIceFloe(ctx, x, z, rx, rz, o = {}) {
  const g = ctx.group('Moving ice floe', x, o.y ?? 0.12, z);
  const mat = o.material ?? ctx.materials.ice;
  const top = ctx.cyl(1, 1.1, o.h ?? 0.34, mat, 0, 0, 0, { parent: g, scale: [rx, 1, rz], seg: 11 });
  top.rotation.y = ctx.rand() * TAU;
  ctx.sphere(rx * 0.72, o.lip ?? ctx.materials.snow, 0, 0.22, 0, { parent: g, scale: [1, 0.14, rz / rx * 0.78], rot: [0, top.rotation.y, 0], seg: 12 });
  // Pressure ridges and fine blue cracks.
  for (let i = 0; i < 3; i++) {
    const a = ctx.rand() * TAU;
    const p = ctx.tube([[Math.cos(a) * rx * 0.3, 0.29, Math.sin(a) * rz * 0.3],
      [Math.cos(a + 0.22) * rx * 0.62, 0.31, Math.sin(a + 0.22) * rz * 0.62],
      [Math.cos(a + 0.1) * rx * 0.84, 0.29, Math.sin(a + 0.1) * rz * 0.84]], 0.024, ctx.materials.brass, {
      parent: g, segments: 9, radial: 4, cast: false,
    });
    p.material = p.material;
  }
  return g;
}

function northIceBlock(ctx) {
  const m = ctx.materials;
  // Violet lead water under glassy sea-ice plates.
  const leadMat = new THREE.MeshPhysicalMaterial({
    color: 0x403978, roughness: 0.18, metalness: 0.08, transparent: true, opacity: 0.92,
    clearcoat: 0.64, depthWrite: false, side: THREE.DoubleSide,
  });
  const iceSurf = districtSurfaces(ctx, 'northIce');
  const surf = iceSurf;
  worldGridPlane(ctx, iceSurf.water ?? leadMat, 76, 58, 0, 0.02, 0);
  addHills(ctx, [0x302b68, 0x45407d, 0x65619a, 0x8f8bbb], { z: -20, depth: 8, height: 9.5, radius: 5.1, count: 11 });
  // Aurora-like translucent ribbons behind the ridge.
  const ribbonMat = new THREE.MeshBasicMaterial({ color: 0x8be9d6, transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const ribbon = ctx.plane(12 + i * 2, 1.25, ribbonMat, -17 + i * 8.5, 9.6 + (i % 2) * 0.9, -19.5 - i * 0.2, {
      rot: [0, 0, -0.18 + i * 0.09], cast: false, sx: 8, sy: 2,
    });
  }
  // Large irregular plates with safe snow bridges.
  const floes = [
    [-16.5, 5.2, 5.4, 2.6, 0.04], [-7.6, 5.7, 5.0, 2.3, 0.4], [2.5, 5.4, 5.5, 2.55, 0.1], [12.4, 5.2, 5.2, 2.5, 0.14], [19.0, 7.8, 3.7, 3.0, 0.05],
    [-12.0, 1.0, 4.2, 2.0, 1.0], [-2.0, 1.1, 4.3, 2.1, 0.5], [8.2, 0.8, 4.1, 2.0, 0.9], [16.2, 1.2, 3.7, 1.85, 0.3],
    [-3.6, -3.3, 4.1, 1.75, 0.7], [5.8, -3.1, 3.9, 1.85, 0.4], [14.0, -3.1, 3.5, 1.65, 0.6],
  ];
  const movingFloes = [];
  floes.forEach(([x, z, rx, rz, ph], i) => {
    const g = addIceFloe(ctx, x, z, rx, rz, {
      material: i % 3 === 0 ? (surf.snow ?? m.snow) : (surf.ice ?? m.ice),
      lip: i % 2 ? (surf.ice ?? m.ice) : (surf.snow ?? m.snow),
    });
    movingFloes.push({ g, x, z, ph, drift: 0.13 + (i % 3) * 0.025 });
  });
  // Snow bridge tracks connecting floes: a slightly raised, readable pale lane.
  ctx.box(30.0, 0.08, 1.3, iceSurf.snow ?? m.snow, 0, 0.34, 5.25);
  for (let i = 0; i < 6; i++) {
    ctx.box(0.8, 0.06, 2.25, iceSurf.snow ?? m.snow, -18.0 + i * 7.1, 0.34, 2.3, { rot: [0, i % 2 ? -0.25 : 0.25, 0] });
  }
  // Dark navigable lanes through the plates, defined by slender brass posts.
  for (const [x, z] of [[-19.5, 3.4], [-14, 3.1], [-8.5, 3.5], [-2.7, 3.2], [3.5, 3.4], [9.4, 3.1], [15.4, 3.5], [20.0, 3.3]]) {
    ctx.cyl(0.035, 0.055, 0.74, m.brass, x, 0.52, z, { seg: 6 });
    ctx.sphere(0.07, m.lamp, x, 0.92, z, { seg: 7, cast: false });
  }
  // Fixed survey mast on the steady foreground island.
  const mast = ctx.group('Fixed survey mast', -11.5, 0.35, 6.65);
  ctx.cyl(0.18, 0.27, 5.8, m.iron, 0, 2.9, 0, { parent: mast, seg: 9 });
  ctx.box(3.7, 0.22, 0.23, m.brass, 0, 4.75, 0, { parent: mast });
  ctx.box(2.5, 0.16, 0.2, m.copper, 0, 3.62, 0, { parent: mast });
  ctx.sphere(0.23, m.lamp, 0, 5.94, 0, { parent: mast, scale: [0.8, 1.3, 0.8], seg: 10 });
  const mastSock = ctx.group('Survey windsock', 1.25, 4.78, 0, mast);
  for (let i = 0; i < 4; i++) {
    const seg = ctx.cyl(0.22 - i * 0.03, 0.2 - i * 0.03, 0.48, i % 2 ? m.ceramic : m.coral, 0.25 + i * 0.2, 0, 0, {
      parent: mastSock, rot: [0, 0, -Math.PI / 2], seg: 10, cast: false,
    });
  }
  ctx.addAnimated(mast, (t) => { mastSock.rotation.y = Math.sin(t * 1.4) * 0.28; });
  // Brassy survey elements and a rope marker.
  ctx.tube([[-12.05, 1.1, 0.2], [-12.25, 2.5, 0.25], [-12.0, 4.0, 0.2]], 0.055, m.copper, { parent: mast, segments: 12 });
  ctx.torus(0.56, 0.055, m.brass, -12.3, 1.8, 0.25, { parent: mast, rot: [Math.PI / 2, 0, 0] });
  // Three breathing leads, each ringed with wetted graduation marks.
  const leads = ctx.group('Breathing leads', 0.5, 0.12, 0.45);
  const leadData = [[-4.8, 0, 1.15], [0.2, 0.2, 1.35], [4.9, -0.15, 1.05]];
  const leadRings = [];
  leadData.forEach(([x, z, r], i) => {
    ctx.circle(r, m.waterDark, x, 0.28, z, { parent: leads, rot: [-Math.PI / 2, 0, 0], cast: false });
    ctx.torus(r, 0.095, m.snow, x, 0.30, z, { parent: leads, rot: [Math.PI / 2, 0, 0] });
    ctx.torus(r * 0.76, 0.055, m.brass, x, 0.31, z, { parent: leads, rot: [Math.PI / 2, 0, 0] });
    for (let j = 0; j < 6; j++) {
      const a = j * TAU / 6;
      ctx.box(0.10, 0.035, 0.34, m.ceramic, x + Math.cos(a) * (r + 0.28), 0.31, z + Math.sin(a) * (r + 0.28), {
        parent: leads, rot: [0, -a, 0], cast: false,
      });
    }
    for (let j = 0; j < 4; j++) {
      const bubble = ctx.torus(0.16 + j * 0.15, 0.02, m.lampCool, x, 0.33, z, { parent: leads, rot: [Math.PI / 2, 0, 0], cast: false });
      bubble.material = bubble.material.clone();
      bubble.material.transparent = true;
      leadRings.push({ bubble, phase: j * 0.25 + i * 0.3 });
    }
  });
  ctx.addAnimated(leads, (t) => {
    leadRings.forEach(({ bubble, phase }) => {
      const k = 0.72 + ((t * 0.32 + phase) % 1) * 0.65;
      bubble.scale.set(k, k, 1);
      bubble.material.opacity = 0.75 * (1 - ((t * 0.32 + phase) % 1));
    });
  });
  // Two hollow posts for the sequence of knocks; their bands make the order visible.
  const posts = ctx.group('Paired hollow signal posts', 5.4, 0.38, 4.0);
  for (let i = 0; i < 2; i++) {
    const g = ctx.group(`Signal post ${i + 1}`, i * 2.35, 0, i * 0.2, posts);
    ctx.cyl(0.19, 0.25, 1.45, surf.timber ?? m.woodDark, 0, 0.72, 0, { parent: g, seg: 9 });
    ctx.torus(0.21, 0.05, m.brass, 0, 1.08, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
    ctx.torus(0.21, 0.05, i ? m.sulfur : m.ceramic, 0, 0.72, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
    ctx.sphere(0.11, i ? m.sulfur : m.ceramic, 0, 1.52, 0, { parent: g, seg: 8 });
  }
  ctx.tube([[0.3, 0.8, 0], [1.2, 1.0, 0.1], [2.1, 0.8, 0.2]], 0.035, m.clothCream, { parent: posts, segments: 10 });
  // Marked old survey panel and hoist hooks.
  const panel = ctx.group('Lead marker panel', 12.2, 0.36, 6.1);
  ctx.box(2.7, 1.55, 0.25, surf.timber ?? m.woodDark, 0, 1.15, 0, { parent: panel });
  ctx.box(2.35, 1.2, 0.12, m.ceramic, 0, 1.15, 0.19, { parent: panel });
  ctx.tube([[-0.85, 0.8, 0.27], [-0.3, 1.45, 0.27], [0.3, 0.84, 0.27], [0.9, 1.42, 0.27]], 0.05, m.coral, { parent: panel, segments: 12 });
  ctx.box(0.65, 0.18, 0.55, m.brass, 0, 0.15, 0, { parent: panel });
  const northMooring = ctx.group('Northern survey mooring post', 18.3, 0.36, 6.8);
  ctx.cyl(0.52, 0.68, 0.32, surf.timber ?? m.woodDark, 0, 0.14, 0, { parent: northMooring, seg: 12 });
  ctx.torus(0.5, 0.065, m.brass, 0, 0.34, 0, { parent: northMooring, rot: [Math.PI / 2, 0, 0] });
  ctx.cyl(0.09, 0.13, 1.65, m.brass, 0, 1.06, 0, { parent: northMooring, seg: 8 });
  ctx.sphere(0.15, m.brass, 0, 1.94, 0, { parent: northMooring, seg: 9 });
  ctx.torus(0.26, 0.055, m.clothCream, 0.22, 1.36, 0, { parent: northMooring, arc: Math.PI * 1.4 });
  // Pairs of fan-eared divers and a ribbon hunter silhouette.
  const diverA = createCreature('diver', { materials: m });
  diverA.position.set(-0.8, 0.34, 1.7);
  diverA.scale.setScalar(0.72);
  ctx.addActor('diverA', diverA, (t) => {
    diverA.userData.animate(t);
    diverA.position.x = -0.8 + Math.sin(t * 0.3) * 0.65;
  });
  const diverB = createCreature('diver', { materials: m });
  diverB.position.set(1.4, 0.35, 1.2);
  diverB.scale.setScalar(0.68);
  diverB.rotation.y = 0.7;
  ctx.addActor('diverB', diverB, (t) => {
    diverB.userData.animate(t + 1.2);
    diverB.position.x = 1.4 + Math.sin(t * 0.3 + 1.0) * 0.65;
  });
  const kite = createCreature('kite', { materials: m });
  kite.position.set(-17.4, 2.9, 8.0);
  kite.scale.setScalar(0.66);
  ctx.addActor('kite', kite);
  // Ice crystals and sparse snow grasses.
  for (let i = 0; i < 26; i++) {
    const x = -22 + ctx.rand() * 44;
    const z = i % 2 ? 7.8 + ctx.rand() * 4.1 : -6.3 + ctx.rand() * 2.4;
    ctx.cone(0.16 + ctx.rand() * 0.35, 0.55 + ctx.rand() * 1.7, i % 4 === 0 ? m.ceramic : m.ice, x, 0.48, z, {
      seg: 5, rot: [(ctx.rand() - 0.5) * 0.2, ctx.rand() * TAU, (ctx.rand() - 0.5) * 0.22], cast: false,
    });
  }
  ctx.scatterGrass({ minX: -22, maxX: 22, minZ: 6.8, maxZ: 11.5 }, 100, [m.snow, m.ice], {
    y: 0.32, exclude: (x, z) => z > 4.3 && z < 6.5, minScale: 0.3, maxScale: 0.68,
  });
  ctx.addAnimated(ctx.root, (t) => {
    movingFloes.forEach(({ g, x, z, ph, drift }) => {
      g.position.x = x + Math.sin(t * drift + ph) * 0.13;
      g.position.z = z + Math.cos(t * drift * 0.8 + ph) * 0.06;
      g.rotation.y = Math.sin(t * drift * 0.5 + ph) * 0.018;
    });
  });
  ctx.fountainMotes(48, { radiusX: 21, radiusZ: 12, height: 6.0, color: 0xd9ddff, size: 0.07, opacity: 0.62 });
  ctx.rain(75, { width: 50, depth: 30, height: 10.5, color: 0xe4e3ff, opacity: 0.18, length: 0.55 });

  addAnchors(ctx, [
    ['mast', -11.5, 1.25, 6.65, 'Fixed survey mast', 2.1],
    ['lead', 0.5, 0.9, 0.65, 'Breathing leads and hollow posts', 2.2],
    ['panel', 12.2, 1.7, 6.1, 'Lead marker panel', 2.0],
    ['mooring', 18.3, 1.15, 6.8, 'Northern survey mooring', 2.0],
  ]);
}

function addCoastBird(ctx, x, z, s = 1, parent, o = {}) {
  const g = ctx.group('Ember coast diver', x, 0.22, z, parent);
  g.scale.setScalar(s);
  ctx.sphere(0.24, ctx.materials.stoneDark, 0, 0.48, 0, { parent: g, scale: [0.82, 1.55, 0.76], seg: 9 });
  ctx.sphere(0.19, ctx.materials.ceramic, 0, 0.39, 0.11, { parent: g, scale: [0.76, 1.2, 0.6], seg: 8 });
  ctx.sphere(0.18, ctx.materials.stoneDark, 0, 0.89, 0.03, { parent: g, scale: [0.92, 0.95, 0.92], seg: 9 });
  ctx.cone(0.095, 0.22, o.crest ?? ctx.materials.coral, 0, 1.09, -0.01, { parent: g, rot: [0.2, 0, 0], seg: 6 });
  ctx.cone(0.065, 0.19, ctx.materials.brass, 0, 0.86, 0.23, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 6 });
  for (const sx of [-0.15, 0.15]) {
    ctx.sphere(0.04, ctx.materials.iron, sx, 0.93, 0.15, { parent: g, seg: 6 });
    ctx.sphere(0.16, ctx.materials.stoneDark, sx * 1.55, 0.5, 0, { parent: g, scale: [0.38, 1.15, 0.78], seg: 7 });
    ctx.box(0.07, 0.17, 0.20, ctx.materials.coral, sx * 1.32, 0.09, 0.06, { parent: g });
  }
  return g;
}

function southCoastBlock(ctx) {
  const m = ctx.materials;
  const greenSea = new THREE.MeshPhysicalMaterial({
    color: 0x175b66, roughness: 0.2, metalness: 0.08, transparent: true, opacity: 0.92,
    clearcoat: 0.62, clearcoatRoughness: 0.17, depthWrite: false, side: THREE.DoubleSide,
  });
  const coastSurf = districtSurfaces(ctx, 'southCoast');
  const surf = coastSurf;
  worldGridPlane(ctx, coastSurf.water ?? greenSea, 76, 58, 0, 0.02, 0);
  addHills(ctx, [0x112630, 0x17333b, 0x24474a, 0x3d5f5c], { z: -20, depth: 8, height: 10, radius: 5.4, count: 11 });
  // Grounded glacier shelf projects over the green ocean like pale glass.
  const shelfMat = new THREE.MeshPhysicalMaterial({
    color: 0xb8f4dd, roughness: 0.16, metalness: 0.02, transparent: true, opacity: 0.7,
    clearcoat: 0.8, depthWrite: false, side: THREE.DoubleSide,
  });
  const glacier = ctx.group('Grounded glacier shelf', -2.5, 0.2, -7.1);
  ctx.sphere(6.5, shelfMat, 0, 0.6, 0, { parent: glacier, scale: [2.3, 0.38, 0.64], seg: 22, cast: false });
  ctx.sphere(5.0, m.snow, -2.2, 1.55, -1.2, { parent: glacier, scale: [1.8, 0.8, 0.6], seg: 20 });
  ctx.sphere(4.3, m.ice, 3.4, 1.28, -1.0, { parent: glacier, scale: [1.7, 0.72, 0.55], seg: 18 });
  for (let i = 0; i < 9; i++) {
    const x = -13 + i * 3.2;
    ctx.cone(0.65 + (i % 3) * 0.27, 2.0 + (i % 4) * 0.72, i % 2 ? (surf.ice ?? m.ice) : (surf.snow ?? m.snow), x, 1.45 + (i % 2) * 0.35, -10.0 - (i % 3) * 0.8, {
      parent: glacier, seg: 5, rot: [0.1, i * 0.5, 0.06], cast: false,
    });
  }
  // Basalt ground mass under the colony with an irregular shoreline.
  const ground = ctx.group('Basalt colony shore', 0, 0.06, 2.6);
  ctx.box(48, 0.42, 16.5, coastSurf.masonry ?? m.stoneDark, 0, 0.12, 0, { parent: ground });
  for (let i = 0; i < 15; i++) {
    ctx.rock(-23 + i * 3.3, -8.1 + (i % 3) * 0.55, 1.1 + (i % 3) * 0.37, i % 2 ? m.stoneDark : m.iron, 0.15, );
  }
  // Shape the facing edge with basalt boulders so it is not a rectangle.
  for (let i = 0; i < 18; i++) {
    ctx.rock(-23 + i * 2.7, 8.35 + (i % 2) * 0.32, 0.75 + (i % 4) * 0.22, i % 3 ? m.iron : m.stoneDark, 0.1);
  }
  // Make the boulders belong to the ground in y: no need for reparenting at play distance.
  // Slick channel cutting between the two standing groups.
  const channel = ctx.group('Slick colony channel', -1.4, 0.39, -1.9);
  ctx.box(3.4, 0.08, 6.0, m.ice, 0, 0, 0, { parent: channel, cast: false });
  ctx.box(2.35, 0.13, 5.9, greenSea, 0, 0.02, 0, { parent: channel, cast: false });
  for (let i = 0; i < 5; i++) {
    ctx.torus(0.64 + i * 0.13, 0.035, m.ice, 0, 0.11, -2.2 + i * 1.0, { parent: channel, rot: [Math.PI / 2, 0, 0], cast: false });
  }
  // Two huddles of red-crested birds flanking an empty path that will fill again.
  const leftHuddle = ctx.group('Western huddle', -9.6, 0.34, -1.2);
  const rightHuddle = ctx.group('Eastern huddle', 6.6, 0.34, -1.2);
  const birds = [];
  for (let i = 0; i < 16; i++) {
    const a = i * 2.399;
    const r = 0.28 + (i % 5) * 0.33;
    const b = addCoastBird(ctx, Math.cos(a) * r, Math.sin(a) * r * 0.75, 0.64 + (i % 3) * 0.07, leftHuddle);
    b.rotation.y = -0.6 + (i % 3) * 0.45;
    birds.push({ b, phase: i * 0.73 });
  }
  for (let i = 0; i < 15; i++) {
    const a = i * 2.399 + 0.5;
    const r = 0.28 + (i % 5) * 0.32;
    const b = addCoastBird(ctx, Math.cos(a) * r, Math.sin(a) * r * 0.75, 0.62 + (i % 4) * 0.06, rightHuddle);
    b.rotation.y = 0.5 + (i % 3) * 0.45;
    birds.push({ b, phase: i * 0.67 + 2.1 });
  }
  // A handful of chicks and one returning parent in the empty middle.
  for (let i = 0; i < 4; i++) {
    const chick = addCoastBird(ctx, -0.57 + (i % 2) * 1.4, -1.9 + Math.floor(i / 2) * 1.3, 0.36, ctx.root, { crest: m.ceramic });
    chick.rotation.y = -0.2 + i * 0.3;
    birds.push({ b: chick, phase: i * 1.1, chick: true });
  }
  const parentBird = addCoastBird(ctx, 1.55, 1.4, 0.69, ctx.root);
  parentBird.rotation.y = -0.9;
  birds.push({ b: parentBird, phase: 4 });
  ctx.addAnimated(ctx.root, (t) => {
    birds.forEach(({ b, phase, chick }) => {
      if (!chick) b.rotation.z = Math.sin(t * 0.9 + phase) * 0.025;
      b.position.y = 0.22 + Math.sin(t * 1.1 + phase) * 0.006;
    });
    parentBird.position.x = 1.55 + Math.sin(t * 0.16) * 0.32;
    parentBird.position.z = 1.4 + Math.cos(t * 0.13) * 0.2;
  });
  // Wind-torn panel: outside the rookery, a pivot swings into a windbreak.
  const panel = ctx.group('Wind-torn colony panel', 9.8, 0.44, 5.75);
  ctx.cyl(0.15, 0.22, 2.9, m.iron, 0, 1.45, 0, { parent: panel, seg: 8 });
  const pivot = ctx.group('Panel pivot', 0, 1.95, 0, panel);
  ctx.box(3.7, 2.05, 0.20, surf.timber ?? m.woodDark, 1.7, 0, 0, { parent: pivot });
  for (let i = 0; i < 4; i++) ctx.box(0.86, 1.65, 0.14, i % 2 ? m.glass : m.ceramic, 0.46 + i * 0.85, 0, 0.14, { parent: pivot, cast: false });
  ctx.tube([[0, 0, 0.2], [1.7, 0.35, 0.5], [3.45, -0.18, 0.25]], 0.045, m.brass, { parent: pivot, segments: 16 });
  ctx.addAnimated(panel, (t) => {
    pivot.rotation.y = -0.36 + Math.sin(t * 0.66) * 0.24;
    pivot.rotation.z = Math.sin(t * 1.15) * 0.035;
  });
  // Old low service tunnel through basalt.
  const tunnel = ctx.group('Old low service tunnel', -5.9, 0.44, 6.65);
  ctx.box(4.1, 1.7, 2.7, surf.masonry ?? m.stoneDark, 0, 0.85, 0, { parent: tunnel });
  ctx.torus(0.94, 0.28, m.iron, 0, 0.83, 1.38, { parent: tunnel, arc: Math.PI });
  ctx.box(1.4, 1.1, 0.16, m.iron, 0, 0.55, 1.38, { parent: tunnel });
  ctx.cyl(0.08, 0.1, 1.35, m.brass, -0.75, 0.85, 1.5, { parent: tunnel, seg: 7 });
  ctx.cyl(0.08, 0.1, 1.35, m.brass, 0.75, 0.85, 1.5, { parent: tunnel, seg: 7 });
  for (let i = 0; i < 4; i++) ctx.box(1.42, 0.09, 0.12, m.ceramic, 0, 0.3 + i * 0.28, 1.5, { parent: tunnel });
  // Low lamp outside the tunnel.
  ctx.lamp(2.0, 1.6, 1.25, { parent: tunnel, style: 'hanging', color: 0x8ff0d1, emissive: 1.35, seed: 94 });
  // Snow/ice shelf path back to glacier and protected mooring at right.
  ctx.box(28, 0.10, 1.55, m.ice, 1.5, 0.43, -5.3, { cast: false });
  const mooring = ctx.group('Southern survey mooring', 15.8, 0.44, 5.45);
  ctx.cyl(0.9, 1.12, 0.44, surf.masonry ?? m.stoneDark, 0, 0.12, 0, { parent: mooring, seg: 13 });
  ctx.torus(0.82, 0.10, m.brass, 0, 0.39, 0, { parent: mooring, rot: [Math.PI / 2, 0, 0] });
  ctx.cyl(0.10, 0.15, 1.8, m.brass, 0, 1.15, 0, { parent: mooring, seg: 8 });
  ctx.sphere(0.16, m.brass, 0, 2.1, 0, { parent: mooring, seg: 9 });
  // Shrimp lanterns pulses in the water.
  const shrimpMat = new THREE.MeshBasicMaterial({ color: 0x91ffe0, transparent: true, opacity: 0.72, depthWrite: false });
  const shrimp = [];
  for (let i = 0; i < 20; i++) {
    const s = ctx.sphere(0.047, shrimpMat, -18 + ctx.rand() * 36, 0.13, -7.4 + ctx.rand() * 3.1, { seg: 6, cast: false });
    shrimp.push({ s, phase: ctx.rand() * TAU });
  }
  ctx.addAnimated(ctx.root, (t) => {
    shrimp.forEach(({ s, phase }) => { s.scale.setScalar(0.72 + Math.sin(t * 2.0 + phase) * 0.32); });
  });
  // Lichen patches and wet basalt shards frame the land.
  for (let i = 0; i < 45; i++) {
    const x = -22 + ctx.rand() * 44;
    const z = 3.4 + ctx.rand() * 6.5;
    ctx.sphere(0.16 + ctx.rand() * 0.3, i % 3 ? m.moss : m.leafGold, x, 0.48, z, {
      scale: [1.4, 0.15, 0.78], rot: [0, ctx.rand() * TAU, 0], cast: false,
    });
  }
  const diver = createCreature('diver', { materials: m });
  diver.position.set(12.0, 0.52, 2.1);
  diver.scale.setScalar(0.72);
  ctx.addActor('diver', diver);
  ctx.fountainMotes(42, { radiusX: 21, radiusZ: 12, height: 5.5, color: 0xb8f4dd, size: 0.065, opacity: 0.56 });
  ctx.rain(48, { width: 50, depth: 30, height: 10, color: 0xd6fff4, opacity: 0.10 });

  addAnchors(ctx, [
    ['rookery', -1.4, 0.92, 0.2, 'Colony channel and huddles', 2.3],
    ['panel', 9.8, 1.65, 5.75, 'Wind-torn panel', 2.0],
    ['tunnel', -5.9, 1.3, 6.65, 'Old low service tunnel', 2.0],
    ['mooring', 15.8, 1.25, 5.45, 'Southern survey mooring', 2.0],
  ]);
}

const REGION_SPECS = Object.freeze({
  station: {
    build: stationBlock,
    bounds: { minX: -20.5, maxX: 22.4, minZ: -0.2, maxZ: 11.7 },
    camera: { center: [0, 0.9, 3.1], span: 10.1 },
    vista: { center: [0.0, 1.2, 0.6], span: 23.8 },
    environment: { background: 0x4e5e7b, fogColor: 0xa7babb, fogDensity: 0.0055, exposure: 1.12, sun: 0xffd09a, hemiSky: 0xc6dce4, hemiGround: 0x4b3952 },
    surfaceY: 0.56,
  },
  ward: {
    build: wardBlock,
    bounds: { minX: -17.5, maxX: 19.0, minZ: 3.4, maxZ: 7.0 },
    camera: { center: [0, 1.15, 5.0], span: 13.3 },
    vista: { center: [0.4, 1.6, 0.9], span: 23.5 },
    environment: { background: 0x1f3858, fogColor: 0x8ec8ca, fogDensity: 0.008, exposure: 1.12, sun: 0xc1f3ec, hemiSky: 0x9bd9e2, hemiGround: 0x1c3142 },
    surfaceY: 0.74,
  },
  canopy: {
    build: canopyBlock,
    bounds: { minX: -18.0, maxX: 19.2, minZ: 3.7, maxZ: 10.2 },
    camera: { center: [0, 2.0, 5.4], span: 13.3 },
    vista: { center: [0.2, 2.6, 1.2], span: 23.6 },
    environment: { background: 0x442f66, fogColor: 0xc2aa97, fogDensity: 0.008, exposure: 1.12, sun: 0xffe786, hemiSky: 0xd2b9d7, hemiGround: 0x403152 },
    surfaceY: 0.25,
  },
  lungworks: {
    build: lungworksBlock,
    bounds: { minX: -17.2, maxX: 17.4, minZ: 3.5, maxZ: 8.1 },
    camera: { center: [0, 1.8, 4.8], span: 13.3 },
    vista: { center: [0.0, 2.5, 1.0], span: 23.0 },
    // Dread lighting: a deeper indigo vault, violet fog that closes in faster,
    // a dimmer exposure for the gloom and a hotter sulfur sun so the purple
    // rock, ore and breath gates stand out against the dark with a menace.
    environment: { background: 0x0f0a24, fogColor: 0x3d3168, fogDensity: 0.015, exposure: 0.93, sun: 0xffb83a, hemiSky: 0x6552a8, hemiGround: 0x100b20 },
    surfaceY: 0.44,
  },
  salt: {
    build: saltBlock,
    bounds: { minX: -17.8, maxX: 17.3, minZ: 2.6, maxZ: 8.3 },
    camera: { center: [-1.0, 1.4, 4.5], span: 13.3 },
    vista: { center: [-1.0, 2.0, 0.7], span: 23.5 },
    environment: { background: 0x526b7e, fogColor: 0xe0c8c6, fogDensity: 0.005, exposure: 1.12, sun: 0xffedc4, hemiSky: 0xf0e9e2, hemiGround: 0x718391 },
    surfaceY: 0.42,
  },
  orchard: {
    build: orchardBlock,
    bounds: { minX: -18.0, maxX: 18.1, minZ: 3.6, maxZ: 10.5 },
    camera: { center: [0, 1.65, 4.8], span: 13.3 },
    vista: { center: [0.0, 2.2, 1.2], span: 23.5 },
    environment: { background: 0x4c2d44, fogColor: 0xca887a, fogDensity: 0.008, exposure: 1.13, sun: 0xffd096, hemiSky: 0xf0baac, hemiGround: 0x54313e },
    surfaceY: 0.22,
  },
  engine: {
    build: engineBlock,
    bounds: { minX: -18.4, maxX: 18.6, minZ: 3.0, maxZ: 8.3 },
    camera: { center: [2.0, 2.3, 4.9], span: 18.0 },
    vista: { center: [1.0, 3.1, 0.9], span: 26.5 },
    environment: { background: 0x14183b, fogColor: 0x635f98, fogDensity: 0.006, exposure: 1.14, sun: 0xffcc7c, hemiSky: 0x8d97df, hemiGround: 0x242143 },
    surfaceY: 0.44,
  },
  sound: {
    build: soundBlock,
    bounds: { minX: -13.6, maxX: 14.6, minZ: 4.0, maxZ: 6.3 },
    camera: { center: [-1.0, 1.4, 5.0], span: 13.3 },
    vista: { center: [0, 2.1, 0.6], span: 24.8 },
    environment: { background: 0x12366f, fogColor: 0xa7c8dd, fogDensity: 0.0055, exposure: 1.1, sun: 0xffe0a3, hemiSky: 0xaad5f1, hemiGround: 0x173750 },
    surfaceY: 0.72,
  },
  northIce: {
    build: northIceBlock,
    bounds: { minX: -17.5, maxX: 18.0, minZ: 3.5, maxZ: 7.6 },
    camera: { center: [0, 1.25, 4.8], span: 13.3 },
    vista: { center: [0, 2.1, 0.8], span: 24.0 },
    environment: { background: 0x28255c, fogColor: 0xb2afd9, fogDensity: 0.006, exposure: 1.12, sun: 0xffc092, hemiSky: 0xc8c5f4, hemiGround: 0x413a73 },
    surfaceY: 0.39,
  },
  southCoast: {
    build: southCoastBlock,
    bounds: { minX: -14.5, maxX: 15.0, minZ: 0.2, maxZ: 7.2 },
    camera: { center: [-1.0, 1.25, 2.9], span: 13.3 },
    vista: { center: [0, 2.1, 0.5], span: 24.0 },
    environment: { background: 0x143238, fogColor: 0xc1d7cf, fogDensity: 0.006, exposure: 1.1, sun: 0xffe3bd, hemiSky: 0xb3dddc, hemiGround: 0x223d42 },
    surfaceY: 0.41,
  },
});

function environmentObject(spec) {
  const e = spec.environment;
  return {
    ...e,
    background: new THREE.Color(e.background),
    fogColor: new THREE.Color(e.fogColor),
    sunColor: new THREE.Color(e.sun),
    hemiSky: new THREE.Color(e.hemiSky),
    hemiGround: new THREE.Color(e.hemiGround),
  };
}

/**
 * Build one complete playable district miniature.
 *
 * The returned anchors are in region-local world coordinates. Callers move the
 * group at their chosen origin and compare actor positions to these points.
 */
export function buildRegion(id, opts = {}) {
  const spec = REGION_SPECS[id];
  if (!spec) {
    throw new Error(`Unknown region id "${id}". Known regions: ${Object.keys(REGION_SPECS).join(', ')}`);
  }
  const ctx = createCtx(id, opts);
  spec.build(ctx);
  dressRegion(ctx, id, spec);
  enlivenCreatures(ctx, id, spec);
  populateCompany(ctx, id, spec);
  const center = new THREE.Vector3(...spec.camera.center);
  const vista = new THREE.Vector3(...spec.vista.center);
  const bounds = { ...spec.bounds };
  const camera = { center, span: spec.camera.span };
  const environment = environmentObject(spec);

  let disposed = false;
  const update = (time = 0, dt = 0, state = null) => {
    if (disposed) return;
    ctx.materials.userData.updateWater(time);
    for (const fn of ctx.animated) {
      try { fn(time, dt, state); } catch (err) { console.warn(`Region ${id} animation skipped`, err); }
    }
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    const geometries = new Set();
    const mats = new Set();
    const textures = new Set();
    ctx.root.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      const m = o.material;
      if (Array.isArray(m)) m.forEach((x) => x && mats.add(x));
      else if (m) mats.add(m);
      if (m) {
        for (const key of ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap']) {
          if (m[key]) textures.add(m[key]);
        }
      }
    });
    for (const g of geometries) g?.dispose?.();
    for (const m of mats) m?.dispose?.();
    for (const t of textures) t?.dispose?.();
    ctx.materials.userData.dispose();
    ctx.root.clear();
    ctx.anchors = {};
  };

  ctx.root.userData.regionId = id;
  ctx.root.userData.anchors = ctx.anchors;
  ctx.root.userData.bounds = bounds;
  ctx.root.userData.camera = camera;
  ctx.root.userData.environment = environment;
  ctx.root.userData.surfaceY = spec.surfaceY;
  ctx.root.userData.actors = ctx.actors;
  ctx.root.userData.update = update;
  ctx.root.userData.dispose = dispose;

  return {
    id,
    group: ctx.root,
    anchors: ctx.anchors,
    bounds,
    camera,
    vistaCamera: { center: vista, span: spec.vista.span },
    environment,
    surfaceY: spec.surfaceY,
    actors: ctx.actors,
    update,
    dispose,
    quality: ctx.quality,
  };
}

export const REGION_IDS = Object.freeze(Object.keys(REGION_SPECS));
