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

const TAU = Math.PI * 2;
const QUALITY_SCALE = Object.freeze({ low: 0.44, medium: 0.7, high: 1, ultra: 1.18 });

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
      return this.mesh(geometryCache.get(key), material, x, y, z, { parent, scale, rot });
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
      });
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
  const g = ctx.group('Station clock', x, y, z);
  g.scale.setScalar(scale);
  ctx.cyl(0.12, 0.22, 4.9, ctx.materials.iron, 0, 2.45, 0, { parent: g, seg: 9 });
  ctx.cyl(0.28, 0.22, 0.27, ctx.materials.brass, 0, 4.94, 0, { parent: g });
  ctx.torus(0.82, 0.14, ctx.materials.brass, 0, 5.1, 0.02, { parent: g });
  ctx.circle(0.70, ctx.materials.ceramic, 0, 5.1, 0.15, { parent: g });
  ctx.torus(0.72, 0.055, ctx.materials.woodDark, 0, 5.1, 0.19, { parent: g });
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    ctx.box(0.045, i % 3 === 0 ? 0.17 : 0.10, 0.018, ctx.materials.woodDark,
      Math.sin(a) * 0.57, 5.1 + Math.cos(a) * 0.57, 0.19, { parent: g, rot: [0, 0, -a], cast: false });
  }
  const handH = ctx.group('Clock hour hand', 0, 5.1, 0.22, g);
  ctx.box(0.06, 0.42, 0.026, ctx.materials.iron, 0, 0.16, 0, { parent: handH, cast: false });
  const handM = ctx.group('Clock minute hand', 0, 5.1, 0.24, g);
  ctx.box(0.035, 0.58, 0.026, ctx.materials.iron, 0, 0.24, 0, { parent: handM, cast: false });
  ctx.sphere(0.085, ctx.materials.brass, 0, 5.1, 0.26, { parent: g, seg: 10 });
  // Curling bracket and little hook, echoed throughout the station.
  ctx.torus(0.38, 0.038, ctx.materials.brass, -0.57, 4.65, 0.02, { parent: g, arc: Math.PI * 1.4, rot: [0, 0, 0.7] });
  ctx.addAnimated(g, (t) => {
    handM.rotation.z = -t * 0.18;
    handH.rotation.z = -t * 0.015;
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
    const face = o.font ?? '"Chewy", "Fredoka", "DM Sans", Georgia, cursive';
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

function addPillar(ctx, x, z, h, o = {}) {
  const parent = o.parent ?? ctx.root;
  const mat = o.material ?? ctx.materials.brick;
  const g = ctx.group('Pillar', x, o.y ?? 0, z, parent);
  ctx.box(0.72, h, 0.72, mat, 0, h / 2, 0, { parent: g });
  ctx.box(0.96, 0.25, 0.96, mat, 0, 0.125, 0, { parent: g });
  ctx.box(0.94, 0.20, 0.94, ctx.materials.stoneDark, 0, h - 0.1, 0, { parent: g });
  ctx.box(0.82, 0.10, 0.82, ctx.materials.brass, 0, h * 0.55, 0, { parent: g });
  ctx.torus(0.48, 0.07, ctx.materials.moss, 0, 0.42, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
  if (o.height !== false) ctx.cyl(0.15, 0.21, 0.55, ctx.materials.brass, 0, h + 0.27, 0, { parent: g, seg: 7 });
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
    ctx.box(w, h, 0.2, wall, 0, h / 2, d / 2 - 0.1, { parent: g });
    for (const sx of [-1, 1]) {
      ctx.box(w / 2, h, bw, wall, sx * w / 4, h / 2, -d / 2 + bw / 2, { parent: g });
      ctx.box(tw, h, d, wall, sx * (w / 2 - tw / 2), h / 2, 0, { parent: g });
    }
  } else {
    ctx.box(w, h, d, wall, 0, h / 2, 0, { parent: g });
  }
  ctx.box(w + 0.28, 0.3, d + 0.28, ctx.materials.stoneDark, 0, 0.15, 0, { parent: g });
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

function addHills(ctx, palette, o = {}) {
  const parent = o.parent ?? ctx.root;
  const count = Math.round((o.count ?? 11) * Math.min(1.1, ctx.q + 0.12));
  const colors = palette.map((hex) => new THREE.MeshStandardMaterial({
    color: hex, roughness: 1, flatShading: true,
  }));
  for (let i = 0; i < count; i++) {
    const x = -30 + (i / (count - 1)) * 60 + (ctx.rand() - 0.5) * 2;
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

function addBrokenCanopy(ctx, o = {}) {
  const g = ctx.group('Broken botanical canopy', 0, o.y ?? 0.46, 0);
  // Four massive pillars and far-curving tiered ribs.
  const pillars = [[-16, 0.4], [-7.5, 2.6], [3.5, 2.4], [15, 1.0]];
  for (const [x, z] of pillars) {
    addPillar(ctx, x, z, 4.7, { parent: g });
    for (const s of [-1, 1]) {
      ctx.tube([[x, 4.8, z], [x + s * 0.8, 5.7, z - 0.4], [x + s * 2.0, 6.2, z - 0.8]], 0.12, ctx.materials.brass, { parent: g, segments: 12 });
    }
  }
  // Long main truss, deliberately asymmetric.
  ctx.box(34, 0.28, 0.27, ctx.materials.woodDark, -0.5, 6.05, 1.2, { parent: g, rot: [0, 0, -0.025] });
  ctx.box(30, 0.2, 0.20, ctx.materials.iron, 0.5, 5.65, -0.25, { parent: g, rot: [0, 0, 0.022] });
  for (let i = 0; i < 14; i++) {
    const x = -16 + i * 2.3;
    ctx.tube([[x, 5.2, 0.6], [x + 1.1, 6.03, 1.0], [x + 2.1, 5.2, 0.4]], 0.065, ctx.materials.brass, { parent: g, segments: 8, radial: 5 });
  }
  // Broad torn roof planes alternate coral and blue with exposed gaps.
  const roofA = new THREE.MeshStandardMaterial({ color: 0x794957, roughness: 0.88, side: THREE.DoubleSide });
  const roofB = new THREE.MeshStandardMaterial({ color: 0x3f5270, roughness: 0.85, side: THREE.DoubleSide });
  const panels = [
    [-13.8, 6.15, 1.0, 5.6, 0.85, roofA, -0.12],
    [-7.9, 6.22, 0.95, 5.4, 0.64, roofB, 0.04],
    [-1.5, 6.12, 1.15, 4.6, 0.72, roofA, -0.08],
    [5.8, 6.22, 1.05, 5.2, 0.50, roofB, 0.07],
    [11.8, 6.18, 1.0, 4.5, 0.74, roofA, -0.05],
  ];
  for (const [x, y, z, w, h, mat, rz] of panels) {
    const panel = ctx.plane(w, h, mat, x, y, z, { parent: g, cast: true, rot: [-Math.PI / 2 + 0.09, 0, rz] });
    // Ragged lower edge through a handful of pointed cloth tongues.
    for (let i = 0; i < 4; i++) {
      const tx = x - w * 0.42 + i * w * 0.27 + (ctx.rand() - 0.5) * 0.3;
      const tip = ctx.cone(0.18 + ctx.rand() * 0.16, 0.65 + ctx.rand() * 0.7, mat, tx, y - 0.15, z + h * 0.44, {
        parent: g, scale: [1.0, 1.0, 0.15], rot: [Math.PI, 0, (ctx.rand() - 0.5) * 0.35], cast: false,
      });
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
    ctx.cyl(0.045, 0.075, 4.7, ctx.materials.iron, bx, 0.56 + 2.35, bz, { parent: g, seg: 7 });
    ctx.cyl(0.16, 0.22, 0.16, ctx.materials.brass, bx, 0.56 + 0.08, bz, { parent: g, seg: 9 });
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
    const joint = 0.10 * px;
    const rowEdge = (r, x) => innerTop + r * vpitch + Math.sin(x * 0.011 + r * 1.7) * 2.2 + Math.sin(x * 0.031 + r * 0.6) * 1.1;
    const colEdges = [0];
    { let x = 0; let guard = 0; while (x < W && guard++ < 80) { x += 0.86 * px * (0.84 + rand() * 0.32); colEdges.push(Math.min(W + 30, x)); } }
    for (let r = 0; r < rows; r += 1) {
      for (let ci = 0; ci < colEdges.length - 1; ci += 1) {
        const x0 = colEdges[ci], x1 = colEdges[ci + 1];
        if (x0 >= W) break;
        const mid = (x0 + x1) / 2;
        const yTop = rowEdge(r, mid) + joint / 2;
        const yBot = rowEdge(r + 1, mid) - joint / 2;
        const xl = x0 + joint / 2, xr = x1 - joint / 2, tw = Math.min(xr, W) - xl, th = yBot - yTop;
        if (tw < 6 || th < 6) continue;
        const roll = rand();
        let hue = 12 + rand() * 9, sat = 44 + rand() * 16, lit = 45 + rand() * 13;
        if (roll < 0.06) { hue = 28 + rand() * 8; sat = 38 + rand() * 10; lit = 50 + rand() * 8; }        // ochre replacement tile
        else if (roll < 0.12) { hue = 4 + rand() * 5; sat = 42 + rand() * 10; lit = 39 + rand() * 8; }     // old rose tile
        else if (roll < 0.22) { lit -= 7 + rand() * 7; sat += 4; }                                         // damp, darker tile
        g.save();
        g.translate(mid, (yTop + yBot) / 2);
        g.rotate((rand() - 0.5) * 0.024);
        g.translate(-mid, -(yTop + yBot) / 2);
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
        if (rand() < 0.22) {
          const corner = Math.floor(rand() * 4);
          const cx2 = corner % 2 ? xl + tw : xl, cy2 = corner < 2 ? yTop : yTop + th;
          g.fillStyle = 'rgba(222,204,172,0.85)';
          g.beginPath();
          g.moveTo(cx2, cy2);
          g.lineTo(cx2 + (corner % 2 ? -1 : 1) * (5 + rand() * 7), cy2);
          g.lineTo(cx2, cy2 + (corner < 2 ? 1 : -1) * (4 + rand() * 6));
          g.closePath(); g.fill();
        }
        if (rand() < 0.10) {
          g.strokeStyle = 'rgba(70,32,28,0.5)'; g.lineWidth = 1.1;
          let px0 = xl + rand() * tw, py0 = yTop;
          g.beginPath(); g.moveTo(px0, py0);
          for (let sIdx = 1; sIdx <= 4; sIdx += 1) { px0 += (rand() - 0.5) * tw * 0.28; py0 = yTop + (th * sIdx) / 4; g.lineTo(px0, py0); }
          g.stroke();
        }
        g.restore();
      }
    }
    // Missing tiles: a few gaps where the old mortar shows through, with a
    // little weed or rubble inside.
    for (const [mx, mrow] of [[0.24, 2], [0.48, 5], [0.71, 1], [0.87, 4], [0.08, 6], [0.60, 3]]) {
      const cx = mx * W + (rand() - 0.5) * 60;
      const r0 = rowEdge(mrow, cx) + joint / 2, r1 = rowEdge(mrow + 1, cx) - joint / 2;
      const cw = 0.86 * px * 0.92;
      g.fillStyle = '#c9b58f';
      roundRectPath(g, cx - cw / 2, r0, cw, r1 - r0, 6); g.fill();
      g.fillStyle = 'rgba(84,58,40,0.35)';
      g.beginPath(); g.ellipse(cx, (r0 + r1) / 2, cw * 0.32, (r1 - r0) * 0.26, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(92,128,72,0.75)';
      for (let k = 0; k < 4; k += 1) { g.beginPath(); g.ellipse(cx - cw * 0.2 + rand() * cw * 0.4, (r0 + r1) / 2 - 4 + rand() * 8, 3 + rand() * 3, 1.6 + rand() * 1.5, rand() * 3, 0, TAU); g.fill(); }
    }
    // Moss threads creeping out of the joints.
    for (let i = 0; i < 220; i += 1) {
      const gx = rand() * W, gy = innerTop + rand() * innerH;
      g.fillStyle = rand() < 0.5 ? 'rgba(96,128,74,0.5)' : 'rgba(132,150,86,0.45)';
      g.beginPath(); g.ellipse(gx, gy, 1.2 + rand() * 2.6, 0.8 + rand() * 1.4, rand() * 3, 0, TAU); g.fill();
    }
    // Fallen leaves and petals on the paving.
    for (let i = 0; i < 46; i += 1) {
      const lx = rand() * W, ly = innerTop + rand() * (innerH - 30);
      g.save(); g.translate(lx, ly); g.rotate(rand() * TAU);
      g.fillStyle = ['rgba(214,120,84,0.55)', 'rgba(240,190,120,0.5)', 'rgba(150,160,80,0.5)', 'rgba(236,160,150,0.5)'][Math.floor(rand() * 4)];
      g.beginPath(); g.ellipse(0, 0, 4 + rand() * 4, 1.8 + rand() * 1.6, 0, 0, TAU); g.fill();
      g.restore();
    }
    // Shallow rain puddles catching the cool sky.
    for (const [cx, cy, rx, ry] of [[0.14, 0.56, 0.05, 0.2], [0.37, 0.34, 0.032, 0.16], [0.61, 0.62, 0.055, 0.2], [0.82, 0.4, 0.038, 0.15], [0.29, 0.72, 0.042, 0.15], [0.92, 0.66, 0.036, 0.16]]) {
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
function makeRouteBoardTexture() {
  if (typeof document === 'undefined') return null;
  try {
    const W = 768, H = 448;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    if (!g) return null;
    const rand = mulberry32(7719);
    const display = '"Chewy", "Fredoka", Georgia, cursive';
    const hand = '"DM Sans", "Fredoka", sans-serif';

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

    // Nodes share the atlas layout percentages.
    const NODE_POS = { station: [48, 55], ward: [22, 68], canopy: [29, 26], lungworks: [58, 21], salt: [78, 39], orchard: [84, 21], engine: [72, 72], sound: [14, 44], northIce: [17, 8], southCoast: [85, 84] };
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
      g.beginPath(); g.ellipse(x + 4, y + 5, 29, 23, 0, 0, TAU); g.fill();
      g.fillStyle = open ? '#fffaf0' : '#e9dcc2';
      g.strokeStyle = here ? '#9c3f2a' : open ? '#a8792c' : 'rgba(108,92,74,0.75)';
      g.lineWidth = here ? 5 : 3.6;
      if (!open) g.setLineDash([6, 5]);
      g.beginPath(); g.ellipse(x, y, 27, 21.5, 0, 0, TAU); g.fill(); g.stroke();
      g.restore();
      if (open) emblem(id, x, y, false);
      else {
        g.save(); g.strokeStyle = '#8d8474'; g.fillStyle = '#a59c8c'; g.lineWidth = 3.2; g.lineCap = 'round';
        g.beginPath(); g.arc(x, y - 3, 6, Math.PI, 0); g.stroke();
        roundRectPath(g, x - 9, y - 3, 18, 13, 3); g.fill();
        g.restore();
      }
      g.font = `700 16px ${hand}`; g.textAlign = 'center'; g.textBaseline = 'top';
      g.fillStyle = open ? '#2c2016' : '#75695a';
      g.fillText(NODE_LABEL[id], x, y + 24);
    }

    // "You are here" pin and tag on the station node.
    {
      const [x, y] = P('station');
      g.save();
      g.fillStyle = '#ad563e'; g.strokeStyle = '#fff3d9'; g.lineWidth = 2.6;
      g.beginPath(); g.arc(x + 38, y - 32, 12, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x + 31, y - 22); g.lineTo(x + 38, y - 9); g.lineTo(x + 45, y - 22); g.closePath(); g.fill();
      g.fillStyle = '#fff3d9'; g.beginPath(); g.arc(x + 38, y - 32, 4.6, 0, TAU); g.fill();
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
      g.beginPath(); g.arc(cx, cy, 27, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = '#c09056'; g.lineWidth = 1.6; g.setLineDash([3, 4]);
      g.beginPath(); g.arc(cx, cy, 21, 0, TAU); g.stroke(); g.setLineDash([]);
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

function addStationCharm(ctx) {
  const m = ctx.materials;
  const S = 0.56;
  const lilac = new THREE.MeshStandardMaterial({ color: 0xa78ee2, roughness: 0.72, emissive: 0x3b2a66, emissiveIntensity: 0.34 });
  const lilacPale = new THREE.MeshStandardMaterial({ color: 0xdcc8f5, roughness: 0.7, emissive: 0x4c3c76, emissiveIntensity: 0.26 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffb04a, emissiveIntensity: 2.2, roughness: 0.3 });
  const mushroomCapRed = new THREE.MeshStandardMaterial({ color: 0xc9533c, roughness: 0.6, emissive: 0x4a1508, emissiveIntensity: 0.3 });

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

function stationBlock(ctx) {
  const m = ctx.materials;
  // Deep ground and distant mass establish three planes before detail.
  worldGridPlane(ctx, m.ground, 72, 52, 0, -0.09, 0);
  addHills(ctx, [0x3d4c5e, 0x4c5c67, 0x586b6d, 0x6c706a], { z: -18, depth: 8, height: 8.5, radius: 5.4, count: 12 });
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

  // Embankment, tracks and sleepers across the full scene.
  ctx.box(62, 0.48, 5.2, m.moss, 0, -0.08, -3.2, { rot: [0, 0, 0] });
  ctx.box(60, 0.14, 1.22, m.stoneDark, 0, 0.18, -3.1);
  for (let i = -28; i <= 28; i += 1.05) {
    ctx.box(0.22, 0.10, 2.55, i % 2 ? m.woodDark : m.wood, i, 0.27, -3.1, { cast: false });
  }
  for (const z of [-3.82, -2.38]) {
    ctx.box(61, 0.065, 0.095, m.iron, 0, 0.39, z);
    ctx.box(61, 0.025, 0.042, m.brass, 0, 0.435, z, { cast: false });
  }
  // Broken bent rail on the far end — the empty third remains open.
  const bent = ctx.tube([[21, 0.44, -2.38], [23.2, 0.62, -2.2], [24.4, 1.13, -1.8], [24.8, 1.75, -1.1]], 0.06, m.iron, { segments: 18 });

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
  // Garden terrace joins the shelter, beds, greenhouse and calibration apparatus
  // into one physically continuous play surface behind the platform.
  ctx.box(38.2, 0.58, 5.85, m.brickDark, -0.5, 0.10, 8.82);
  ctx.box(37.8, 0.11, 5.55, m.ground, -0.5, 0.425, 8.82);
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

  // Four starter beds, east of the cup and plant.
  const beds = ctx.group('Starter garden beds', 7.85, 0.56, 4.05);
  ctx.box(4.25, 0.42, 3.7, m.brick, 0, 0.21, 0, { parent: beds });
  for (let ix = 0; ix < 2; ix++) for (let iz = 0; iz < 2; iz++) {
    const bx = -0.94 + ix * 1.88;
    const bz = -0.83 + iz * 1.66;
    ctx.box(1.62, 0.10, 1.42, m.soil, bx, 0.47, bz, { parent: beds });
    ctx.box(1.46, 0.025, 1.25, m.water, bx, 0.535, bz, { parent: beds, cast: false });
    ctx.plant(bx - 0.28, 0.55, bz, 'bean', { parent: beds, growth: 0.38 });
    ctx.plant(bx + 0.30, 0.55, bz + 0.12, 'bean', { parent: beds, growth: 0.30 });
  }
  for (const [x, z] of [[-2.1, -1.82], [2.1, -1.82], [-2.1, 1.82], [2.1, 1.82]]) {
    ctx.cyl(0.08, 0.1, 0.72, m.brass, x, 0.36, z, { parent: beds, seg: 8 });
    ctx.sphere(0.11, m.brass, x, 0.79, z, { parent: beds, seg: 8 });
  }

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
  addSimpleHouse(ctx, 0, 0, 7.6, 2.8, 3.3, {
    parent: kettle, chimney: true, lamp: false, windowCount: 2, coolWindow: 1, roofHeight: 1.35, name: 'Kettle shelter', shell: true,
  });
  // Big arched door and layered porch.
  ctx.box(1.75, 2.45, 0.18, m.woodDark, 1.1, 1.23, face + 0.08, { parent: kettle });
  ctx.torus(0.875, 0.16, m.brick, 1.1, 2.45, face + 0.10, { parent: kettle, arc: Math.PI });
  ctx.box(0.09, 1.6, 0.16, m.brass, 1.1, 1.15, face + 0.19, { parent: kettle });
  ctx.sphere(0.09, m.brass, 0.86, 1.2, face + 0.23, { parent: kettle, seg: 8 });
  addPorchSteps(ctx, 1.1, -0.32, face + 0.65, 2.3, 0, m.stoneDark);
  // Open kitchen bay: glowing wall, stove and kettle silhouette.
  ctx.box(2.0, 1.8, 0.13, m.lamp, -1.55, 1.78, face + 0.08, { parent: kettle, cast: false });
  ctx.box(2.3, 0.18, 0.26, m.brass, -1.55, 2.7, face + 0.18, { parent: kettle });
  ctx.box(1.3, 0.66, 0.65, m.iron, -1.65, 0.95, face + 0.38, { parent: kettle });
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

  // Clock, rain tank, signs and the open route board.
  addClock(ctx, -8.5, 0.56, 1.15, 0.92);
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
  for (const sx of [-1.42, 1.42]) {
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

  // Warm window boxes, vine fans and tool hooks make the rebuilt rooms lived-in.
  // (Anchored to the kettle room's front wall at z 9.5 and its west face at
  // x -12.0, and to the greenhouse's west face at x 10.2 / z 8.35.)
  for (const [x, z, y] of [[-10.65, 9.62, 2.57], [-5.9, 9.62, 2.57]]) {
    ctx.box(1.58, 0.30, 0.48, m.terracotta, x, y, z);
    for (let i = 0; i < 5; i++) ctx.plant(x - 0.56 + i * 0.28, y + 0.15, z + 0.02, i % 2 ? 'hinge' : 'fern', { growth: 0.42, scale: 0.68 });
  }
  for (const [x, y, z, len] of [[-12.05, 2.27, 9.42, 2.2], [-12.04, 3.97, 9.1, 1.6], [9.85, 2.62, 9.65, 1.9]]) {
    ctx.tube([[x, y, z], [x + 0.22, y - len * 0.38, z + 0.08], [x - 0.08, y - len * 0.72, z + 0.04], [x + 0.18, y - len, z]], 0.035, m.moss, { segments: 16 });
    for (let i = 0; i < 6; i++) ctx.leaf(x + (i % 2 ? 0.22 : -0.14), y - 0.25 - i * (len * 0.14), z + 0.08, m.leaf, 0.45, [0.2, i * 1.1, i % 2 ? 0.9 : -0.8]);
  }
  // Tool bench outside the kettle door (door is at x -7.1; the bench sits
  // against the front wall just east of it).
  ctx.box(2.15, 0.14, 0.58, m.wood, -5.5, 1.37, 9.35);
  for (const x of [-6.4, -4.6]) ctx.box(0.11, 1.42, 0.11, m.iron, x, 0.66, 9.35);
  for (let i = 0; i < 4; i++) {
    ctx.cyl(0.035, 0.045, 0.65, i % 2 ? m.brass : m.copper, -6.05 + i * 0.38, 1.7, 9.2 + (i % 2) * 0.12, { seg: 6, rot: [0.1, 0, (i - 1.5) * 0.08] });
  }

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
  for (const [x, z, style, scale] of [[-21, 8.5, 'round', 1.15], [-17.6, 10.5, 'gold', 0.88], [20.4, 9.5, 'round', 1.22], [25.6, 8.4, 'gold', 0.86], [-22, -6.2, 'round', 1.3], [21, -7.4, 'round', 1.18]]) {
    ctx.tree(x, z, { style, scale, y: 0.42, seed: Math.round(x * 13) });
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
  // Low, irregular retaining stones anchor the terrace edges without closing the view.
  for (let i = 0; i < 16; i++) {
    const x = -19 + i * 2.5;
    if (i > 4 && i < 10) continue;
    ctx.rock(x, 11.72 + (i % 2) * 0.16, 0.44 + (i % 3) * 0.13, i % 2 ? m.stoneDark : m.violet, 0.26);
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
  worldGridPlane(ctx, m.waterDark, 72, 54, 0, 0.02, 0);
  addHills(ctx, [0x23354f, 0x294763, 0x345d6b, 0x486e76], { z: -19, depth: 8, height: 8, radius: 5.7, count: 12 });
  // A maintenance bore at the far left, its comb of turquoise sky slats.
  const bore = ctx.group('Maintenance bore', -21.0, 0.0, -4.0);
  ctx.box(4.6, 7.6, 8.0, m.stoneDark, 0, 3.6, 0, { parent: bore });
  for (let i = 0; i < 6; i++) {
    ctx.box(0.36, 1.36, 0.22, m.glass, -1.6 + i * 0.62, 5.9, 4.08, { parent: bore, cast: false });
  }
  ctx.box(3.2, 3.4, 0.15, m.stoneDark, 0, 2.1, 4.1, { parent: bore });
  ctx.torus(1.05, 0.42, m.iron, 0, 2.1, 4.18, { parent: bore, arc: Math.PI });

  // Three depth planes of drowned housing.
  addSunkenBuilding(ctx, -13.0, -10.8, 5.2, 3.4, 5.8, { material: m.stoneDark, rows: 3, cols: 2, hammock: true, roofClutter: true });
  addSunkenBuilding(ctx, -5.8, -11.9, 6.4, 3.6, 6.8, { material: m.brickDark, rows: 3, cols: 3, hammock: true, roofClutter: true });
  addSunkenBuilding(ctx, 3.8, -10.5, 5.8, 3.4, 5.2, { material: m.stoneDark, rows: 2, cols: 2, hammock: true, roofClutter: true });
  addSunkenBuilding(ctx, 12.3, -9.6, 7.0, 3.8, 7.8, { material: m.brickDark, rows: 4, cols: 3, hammock: false, roofClutter: true });
  // Mid-depth apartment shoulders and bridge arches.
  for (let i = 0; i < 8; i++) {
    const x = -16 + i * 4.4;
    addArch(ctx, x, 0.10, -5.0 - (i % 2) * 1.7, 3.0, 2.6 + (i % 3) * 0.4, {
      material: i % 2 ? m.brickDark : m.stoneDark, thick: 0.42, brassBand: i % 3 === 0,
    });
  }

  // Main elevated route from the left lift to the mail-skiff landing.
  addBoardwalk(ctx, -8.0, 5.0, 18.0, 2.55, 0.72, { name: 'Upper arcade', material: m.stoneWet, rails: true, thickness: 0.46 });
  addBoardwalk(ctx, 10.7, 5.0, 12.0, 2.55, 0.72, { name: 'Ward approach', material: m.stoneWet, rails: true, thickness: 0.46 });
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
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0xee5128, emissive: 0x621505, emissiveIntensity: 0.5, roughness: 0.76, side: THREE.DoubleSide });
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
  ctx.box(2.25, 0.16, 1.25, m.wood, 0, 0.08, 0, { parent: tray });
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
  ctx.box(2.05, 0.18, 1.25, m.woodDark, 0, 0.1, 0.35, { parent: lift });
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
  ctx.box(3.0, 0.42, 4.2, m.woodDark, 0, 0.0, 0, { parent: pier });
  for (let i = 0; i < 5; i++) ctx.box(0.28, 0.09, 4.35, i % 2 ? m.wood : m.brass, -1.15 + i * 0.58, 0.26, 0, { parent: pier });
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
    ctx.tree(x, z, { style, scale: 1.05, y: 0.44 });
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
  const w = o.w ?? 4.8, d = o.d ?? 3.6, h = o.h ?? 2.6;
  // Curved arch ribs and taut leaf-canvas roof.
  for (const sx of [-w * 0.38, w * 0.38]) {
    ctx.tube([[sx, 0, -d / 2], [sx, h * 0.72, -d * 0.32], [sx, h, 0], [sx, h * 0.72, d * 0.25], [sx, 0, d / 2]], 0.075, ctx.materials.brass, { parent: g, segments: 18 });
  }
  // Two sagging canvas slopes meeting at a ridge beam (no flat sheet roof):
  // the eaves sit where the arch ribs end, so the tent reads as a tent.
  const ridgeY = h + 0.14, eaveY = h * 0.72;
  const run = d / 2 + 0.25, drop = ridgeY - eaveY;
  const slope = Math.atan2(drop, run);
  const slopeLen = Math.hypot(run, drop) + 0.16;
  for (const sd of [1, -1]) {
    ctx.plane(w + 0.3, slopeLen, colorMat, 0, (ridgeY + eaveY) / 2, sd * run / 2, { parent: g, rot: [-Math.PI / 2 + sd * slope, 0, 0], cast: true, sx: 4, sy: 4 });
  }
  ctx.box(w + 0.42, 0.12, 0.14, ctx.materials.woodDark, 0, ridgeY + 0.03, 0, { parent: g });
  for (const sx of [-w * 0.38, w * 0.38]) ctx.sphere(0.1, ctx.materials.brass, sx, ridgeY + 0.14, 0, { parent: g, seg: 7 });
  ctx.box(w * 0.86, 0.25, 0.15, ctx.materials.wood, 0, 1.0, -d / 2, { parent: g });
  ctx.lamp(0, h - 0.34, 0, { parent: g, style: 'hanging', color: o.color ?? 0xffcf70, light: o.light, intensity: 1.25, distance: 6.5, seed: x + z });
  for (let i = 0; i < 3; i++) ctx.box(2.2, 0.10, 0.26, ctx.materials.wood, 0, 0.48, 0.12 + i * 0.26, { parent: g });
  for (const sx of [-0.95, 0.95]) ctx.box(0.12, 0.55, 0.75, ctx.materials.iron, sx, 0.28, 0.44, { parent: g });
  return g;
}

function canopyBlock(ctx) {
  const m = ctx.materials;
  worldGridPlane(ctx, m.ground, 72, 56, 0, -0.08, 0);
  addHills(ctx, [0x4b3567, 0x573f73, 0x705c77, 0x6e7660], { z: -19, depth: 9, height: 10, radius: 5.8, count: 12 });
  // Mossy embankment with root ridges both sides of the route.
  for (let i = 0; i < 12; i++) {
    const x = -28 + i * 5.2;
    ctx.sphere(3.4 + (i % 3) * 0.8, i % 2 ? m.moss : m.ground, x, 0.2, -9.5 - (i % 2) * 2.2,
      { scale: [1.6, 0.38, 0.82], rot: [0, 0, 0] });
  }
  ctx.tube([[-27, 0.5, -5.8], [-15, 0.26, -3.8], [-5, 0.55, -4.8], [8, 0.3, -4.0], [27, 0.42, -6.0]], 0.32, m.woodDark, { segments: 66, radial: 8 });
  ctx.tube([[-26, 0.32, -7.0], [-10, 0.5, -6.3], [4, 0.18, -6.0], [16, 0.52, -5.4], [26, 0.3, -7.5]], 0.24, m.moss, { segments: 54, radial: 7 });

  // Elevated broken viaduct: one clear gap and the living bridge occupying it.
  const viaduct = ctx.group('Broken elevated viaduct', 0, 0.62, -0.9);
  for (const [x, w] of [[-12.7, 11.2], [11.8, 11.8]]) {
    ctx.box(w, 0.48, 2.5, m.stoneDark, x, 0, 0, { parent: viaduct });
    ctx.box(w + 0.15, 0.16, 2.7, m.brickDark, x, 0.30, 0, { parent: viaduct });
    for (let i = -1; i <= 1; i++) addArch(ctx, x + i * 3.2, -2.9, 0.05, 2.1, 2.3, { parent: viaduct, material: m.brickDark, thick: 0.28 });
    for (let s = -1; s <= 1; s += 2) ctx.box(w, 0.88, 0.13, m.brass, x, 0.78, s * 1.25, { parent: viaduct });
  }
  // Jagged broken edge pieces.
  for (const sx of [-6.8, 6.6]) {
    ctx.box(0.75, 0.34, 1.0, m.stoneDark, sx, 0.1, 0.25, { parent: viaduct, rot: [0, 0.25, 0.22] });
  }
  // Exposed roots climb from the viaduct and become alternate lower path markers.
  ctx.tube([[-6.5, -2.1, 0.6], [-5.6, -0.4, 0.8], [-6.3, 0.8, 1.25]], 0.19, m.woodDark, { segments: 18, radial: 7 });
  ctx.tube([[6.6, -2.2, -0.4], [5.8, -0.2, 0.8], [6.4, 1.0, 1.1]], 0.17, m.woodDark, { segments: 18, radial: 7 });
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
    ctx.tree(x, z, { style: z < -3 ? 'violet' : 'gold', scale: s, y: 0.15, seed: Math.round(x * 20) });
  }
  // A great trunk leaning over the viaduct and holding the canopy ceiling.
  const great = ctx.group('Great canopy trunk', -16.1, 0.04, -1.7);
  ctx.tube([[0, 0, 0], [-0.4, 2.3, -0.2], [1.2, 4.8, -0.3], [3.0, 6.6, -0.5], [4.1, 8.0, -0.1]], 0.72, m.woodDark, { parent: great, segments: 32, radial: 10 });
  ctx.tube([[2.6, 6.0, -0.4], [5.0, 6.8, 0.6], [8.0, 6.6, 0.9]], 0.34, m.woodDark, { parent: great, segments: 24, radial: 8 });
  ctx.tube([[2.1, 5.4, -0.3], [1.0, 7.1, -1.8], [-1.0, 7.6, -2.8]], 0.29, m.woodDark, { parent: great, segments: 22, radial: 8 });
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

  // Living bridge: Bridle sleeps across the gap; its fronds leave a soft landing strip below.
  const bridle = createCreature('bridle', { materials: m });
  bridle.position.set(-0.15, 1.02, -0.8);
  bridle.scale.setScalar(1.05);
  bridle.rotation.y = Math.PI;
  ctx.addActor('bridle', bridle, (t) => {
    bridle.userData.animate(t);
    bridle.position.y = 1.02 + Math.sin(t * 0.55 + 0.4) * 0.035;
  });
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
  for (const x of [-0.85, 1.45]) ctx.cyl(0.08, 0.12, 1.7, m.woodDark, x, 0.85, 0.3, { parent: winch, seg: 7 });
  ctx.addAnimated(winch, (t) => { crank.rotation.z = Math.sin(t * 0.35) * 0.4; });

  // Refuge beneath the canopy, its roof painted in the same gold as the path.
  const refugeMat = new THREE.MeshStandardMaterial({ color: 0xc9b54a, roughness: 0.85, side: THREE.DoubleSide });
  addRefugeTent(ctx, 3.95, 0.22, 9.55, refugeMat, { w: 5.1, d: 3.5, h: 2.65, light: true, color: 0xffe28b });
  // Rill's wind organ: hollow seedpods with a visible note stream.
  const report = ctx.group('Visitors book and wind organ', 12.1, 0.18, 3.7);
  ctx.box(2.6, 0.55, 0.85, m.woodDark, 0, 0.28, 0, { parent: report });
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
    ['bridle', -0.2, 1.35, 0.8, 'Bridle across the viaduct', 2.4],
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
  worldGridPlane(ctx, m.violet, 72, 56, 0, -0.08, 0);
  addHills(ctx, [0x211c43, 0x2b2552, 0x383160, 0x4c3e70], { z: -19, depth: 8, height: 11, radius: 5.8, count: 12 });
  // Retaining wall and mine mouth cut deep into the violet face.
  const mine = ctx.group('Pressure mine mouth', -11.2, 0, -5.2);
  ctx.box(8.6, 7.8, 4.8, m.stoneDark, 0, 3.7, 0, { parent: mine });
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
  ctx.box(38, 0.28, 4.3, m.stoneDark, 0, 0.2, 5.2);
  ctx.box(36, 0.08, 1.4, m.violet, 0, 0.4, 5.25);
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
  ctx.box(4.5, 0.28, 2.15, m.woodDark, 0, 0, 0, { parent: kitchen });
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
  ctx.box(3.25, 0.18, 1.5, m.wood, 0, 1.05, 0, { parent: table });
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
  // Bundle of tapered flutes gives the cathedral an unmistakable silhouette.
  ctx.cyl(r * 0.62, r, h, mat, 0, h / 2, 0, { parent: g, seg: 14 });
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    ctx.cyl(r * 0.18, r * 0.36, h * 0.86, i % 2 ? mat : ctx.materials.ceramic, Math.cos(a) * r * 0.66, h * 0.45, Math.sin(a) * r * 0.66, { parent: g, seg: 7 });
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
  worldGridPlane(ctx, m.salt, 72, 56, 0, -0.08, 0);
  addHills(ctx, [0x4c6275, 0x667c86, 0x8c9b9c, 0xc6b6ae], { z: -19, depth: 8, height: 9, radius: 5.8, count: 12 });
  // Dry municipal pool, a sunken tiled basin occupying the middle background.
  const pool = ctx.group('Dry municipal pool', -2.5, 0.08, -2.1);
  ctx.box(15.0, 0.6, 8.2, m.stonePale, 0, -0.15, 0, { parent: pool });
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
  addSaltColumn(ctx, -20.2, -6.0, 11.5, 1.05);
  addSaltColumn(ctx, -13.0, -11.0, 12.8, 0.82);
  addSaltColumn(ctx, -5.6, -10.2, 10.4, 0.76);
  addSaltColumn(ctx, 2.8, -11.1, 12.0, 0.9);
  addSaltColumn(ctx, 10.8, -10.0, 11.2, 0.8);
  addSaltColumn(ctx, 18.8, -7.6, 9.5, 0.92);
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
  // Trestle holds the old roots above the red pond.
  for (const sx of [-1.2, 1.2]) {
    ctx.beam([sx, 0, -0.65], [sx * 0.72, 2.5, 0], 0.13, 0.09, ctx.materials.iron, { parent: g, seg: 7 });
    ctx.beam([sx, 0, 0.65], [sx * 0.72, 2.5, 0], 0.13, 0.09, ctx.materials.iron, { parent: g, seg: 7 });
  }
  ctx.box(3.3, 0.2, 1.15, ctx.materials.woodDark, 0, 2.52, 0, { parent: g });
  // Trunk reaches up into root crown, with fine white roots drifting down.
  ctx.tube([[0, 2.6, 0], [-0.18, 4.1, 0.08], [0.22, 5.7, 0], [0.02, 7.0, 0.06]], 0.36, ctx.materials.woodDark, { parent: g, segments: 22, radial: 8 });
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
  worldGridPlane(ctx, m.ground, 72, 56, 0, -0.08, 0);
  addHills(ctx, [0x39283f, 0x5a3047, 0x6d4350, 0x7e5c5a], { z: -19, depth: 8, height: 9.5, radius: 5.8, count: 12 });
  // Shallow red mirror pond occupying the center background.
  const pondMat = new THREE.MeshPhysicalMaterial({
    color: 0xb64743, roughness: 0.12, metalness: 0.08, transparent: true, opacity: 0.82,
    clearcoat: 0.8, clearcoatRoughness: 0.14, depthWrite: false, side: THREE.DoubleSide,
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
  addUpsideDownTree(ctx, -16.8, -2.0, 1.0);
  addUpsideDownTree(ctx, -10.5, -5.1, 0.92);
  addUpsideDownTree(ctx, -5.2, 8.9, 0.82);
  addUpsideDownTree(ctx, 12.8, -6.7, 1.03);
  addUpsideDownTree(ctx, 18.1, 8.2, 0.84);
  // Oldest tree grows through two closed train doors.
  const oldTree = ctx.group('Oldest tree and closed train doors', -19.2, 0.04, 3.4);
  ctx.box(0.32, 3.6, 2.55, m.iron, 0.0, 1.8, 0, { parent: oldTree });
  ctx.box(0.32, 3.6, 2.55, m.iron, 0.33, 1.8, 0, { parent: oldTree });
  for (const z of [-0.64, 0.64]) {
    ctx.box(0.12, 2.65, 1.18, m.woodDark, 0.23, 1.64, z, { parent: oldTree });
    ctx.box(0.13, 0.83, 0.76, m.glassWarm, 0.31, 2.15, z, { parent: oldTree, cast: false });
    ctx.torus(0.15, 0.035, m.brass, 0.43, 1.42, z, { parent: oldTree, rot: [0, Math.PI / 2, 0] });
  }
  ctx.tube([[0.42, 0, 0], [0.65, 1.4, 0.12], [0.28, 3.4, 0], [0.8, 5.4, -0.2], [1.8, 6.6, 0]], 0.42, m.woodDark, { parent: oldTree, segments: 28, radial: 9 });
  for (let i = 0; i < 8; i++) {
    const a = i * 1.6;
    ctx.leaf(0.8 + Math.cos(a) * 1.15, 5.45 + Math.sin(a) * 0.6, Math.sin(a) * 1.0, i % 2 ? m.jade : m.coral,
      0.95, [(ctx.rand() - 0.5) * 0.6, ctx.rand() * TAU, (ctx.rand() - 0.5) * 0.8], oldTree);
  }

  // Circular archive: cups in rows, ceramic casts and drawers, long low eaves.
  const archive = ctx.group('Seed archive', 7.3, 0.0, -1.7);
  ctx.cyl(4.6, 4.9, 0.62, m.brickDark, 0, 0.31, 0, { parent: archive, seg: 20 });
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
  ctx.box(2.7, 0.18, 0.65, m.woodDark, 0, 0.08, 0, { parent: drawers });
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
  ctx.box(3.8, 0.2, 1.25, m.wood, 0, 1.0, 0, { parent: bench });
  for (const x of [-1.45, 1.45]) for (const z of [-0.42, 0.42]) ctx.cyl(0.07, 0.1, 0.98, m.iron, x, 0.49, z, { parent: bench, seg: 7 });
  ctx.box(1.1, 0.09, 0.72, m.ceramic, -1.1, 1.14, 0, { parent: bench });
  ctx.box(0.62, 0.08, 0.72, m.soil, -1.15, 1.20, 0, { parent: bench });
  ctx.plant(-1.15, 1.21, 0, 'lastbell', { parent: bench, growth: 0.9, scale: 0.9 });
  ctx.cyl(0.34, 0.34, 0.08, m.brass, 0.95, 1.16, 0, { parent: bench, rot: [Math.PI / 2, 0, 0], seg: 16 });
  ctx.circle(0.26, m.glassWarm, 0.95, 1.16, 0.06, { parent: bench, cast: false });
  for (let i = 0; i < 3; i++) ctx.tube([[0.22 + i * 0.16, 1.15, 0.3], [0.38 + i * 0.16, 1.28, 0.46], [0.52 + i * 0.16, 1.24, 0.61]], 0.025, m.brass, { parent: bench, segments: 8 });
  // Tuning bellows with ceramic damper, filter jar and shutter.
  const tuner = ctx.group('Bloom tuner', -6.1, 0.22, 6.1);
  ctx.box(2.5, 0.52, 0.88, m.woodDark, 0, 0.26, 0, { parent: tuner });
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
  worldGridPlane(ctx, m.ground, 72, 56, 0, -0.08, 0);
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
  ctx.box(46, 0.42, 24, m.stoneDark, 0, -0.21, -0.5, { parent: deck });
  ctx.box(42, 0.12, 18.5, m.violet, 0, 0.05, 0.2, { parent: deck });
  ctx.box(37, 0.10, 3.7, m.stonePale, 0, 0.12, 5.25, { parent: deck });
  for (let i = 0; i < 20; i++) ctx.box(0.38, 0.11, 4.0, i % 2 ? m.iron : m.brass, -18.2 + i * 1.92, 0.17, 5.2, { parent: deck, cast: false });
  // Massive hydraulic ring.
  const ring = ctx.group('District-sized ascent ring', 8.0, 5.8, -4.5);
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
  ctx.box(7.2, 0.3, 2.4, m.stoneDark, 0, 0.03, 0, { parent: approach });
  for (const z of [-0.65, 0.65]) {
    ctx.box(7.0, 0.08, 0.11, m.iron, 0, 0.27, z, { parent: approach });
    ctx.box(7.0, 0.025, 0.045, m.brass, 0, 0.32, z, { parent: approach, cast: false });
  }
  ctx.tube([[-3.35, 0.14, -0.65], [-3.7, 0.9, -0.65], [-3.4, 1.8, -0.65]], 0.065, m.iron, { parent: approach, segments: 12 });
  ctx.tube([[-3.35, 0.14, 0.65], [-3.7, 0.9, 0.65], [-3.4, 1.8, 0.65]], 0.065, m.iron, { parent: approach, segments: 12 });
  ctx.box(0.7, 1.65, 1.55, m.brass, 0.0, 0.95, 0, { parent: approach });
  ctx.torus(0.48, 0.09, m.coral, 0, 1.66, 0, { parent: approach, arc: Math.PI });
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
  // Water-budget ribbon arriving from the Ward and splitting three ways.
  const waterA = new THREE.MeshBasicMaterial({ color: 0x58c9c8, transparent: true, opacity: 0.72, depthWrite: false });
  const waterB = new THREE.MeshBasicMaterial({ color: 0xf0c35a, transparent: true, opacity: 0.72, depthWrite: false });
  const waterC = new THREE.MeshBasicMaterial({ color: 0x8fd79f, transparent: true, opacity: 0.72, depthWrite: false });
  ctx.tube([[-23, 0.78, -2.0], [-17, 0.84, -1.0], [-11, 0.82, 0.4], [-4, 0.62, 0.3]], 0.22, waterA, { segments: 38, radial: 7, cast: false });
  ctx.tube([[-4, 0.62, 0.3], [1.0, 0.58, -1.8], [5.0, 0.72, -3.2], [9.5, 0.84, -3.7]], 0.20, waterB, { segments: 24, radial: 7, cast: false });
  ctx.tube([[-4, 0.62, 0.3], [-0.5, 0.52, 2.1], [3.0, 0.68, 3.4], [8.0, 0.78, 4.3]], 0.18, waterC, { segments: 24, radial: 7, cast: false });
  ctx.tube([[-4, 0.62, 0.3], [-7.0, 0.56, 3.0], [-11, 0.62, 4.7]], 0.14, m.water, { segments: 20, radial: 6, cast: false });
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
  shadow.material = new THREE.MeshBasicMaterial({ color: 0x64152f, transparent: true, opacity: 0.65 });

  // Far gallery across the river: lens, shutter, Oru's place, counterweighted lift.
  const gallery = ctx.group('Far gallery across the river', 14.2, 0.42, 4.9);
  ctx.box(9.8, 0.48, 3.5, m.brickDark, 0, 0.13, 0, { parent: gallery });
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
  // Thin bridge connecting near and far galleries.
  addBoardwalk(ctx, 10.8, 6.2, 7.2, 1.75, 0.42, { material: m.stoneDark, rails: true, thickness: 0.25, name: 'Gallery bridge' });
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
  worldGridPlane(ctx, oceanMat, 76, 58, 0, 0.02, 0);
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
  ctx.box(7.6, 0.44, 3.1, m.woodDark, 0, -0.02, 0, { parent: dock });
  for (let i = 0; i < 12; i++) ctx.box(0.42, 0.10, 3.25, i % 2 ? m.wood : m.brass, -3.35 + i * 0.61, 0.29, 0, { parent: dock });
  for (const x of [-3.45, 3.45]) for (const z of [-1.4, 1.4]) {
    ctx.cyl(0.10, 0.14, 1.72, m.brass, x, 0.86, z, { parent: dock, seg: 8 });
    ctx.sphere(0.16, m.brass, x, 1.77, z, { parent: dock, seg: 9 });
  }
  // Glass observation well in the deck.
  ctx.torus(1.18, 0.14, m.brass, 1.2, 0.34, 0, { parent: dock, rot: [Math.PI / 2, 0, 0] });
  ctx.circle(1.02, m.glass, 1.2, 0.35, 0, { parent: dock, rot: [-Math.PI / 2, 0, 0], cast: false });
  // Skiff hull with window frame and rope tie.
  const skiff = ctx.group('Three-fan window skiff', -1.0, 0.67, 5.2);
  ctx.sphere(2.65, m.woodDark, 0, 0, 0, { parent: skiff, scale: [1.85, 0.34, 0.75], seg: 20 });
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
  ctx.cyl(0.92, 1.15, 0.55, m.woodDark, 0, 0.1, 0, { parent: mooring2, seg: 14 });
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
  worldGridPlane(ctx, leadMat, 76, 58, 0, 0.02, 0);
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
      material: i % 3 === 0 ? m.snow : m.ice,
      lip: i % 2 ? m.ice : m.snow,
    });
    movingFloes.push({ g, x, z, ph, drift: 0.13 + (i % 3) * 0.025 });
  });
  // Snow bridge tracks connecting floes: a slightly raised, readable pale lane.
  ctx.box(30.0, 0.08, 1.3, m.snow, 0, 0.34, 5.25);
  for (let i = 0; i < 6; i++) {
    ctx.box(0.8, 0.06, 2.25, m.snow, -18.0 + i * 7.1, 0.34, 2.3, { rot: [0, i % 2 ? -0.25 : 0.25, 0] });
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
    ctx.cyl(0.19, 0.25, 1.45, m.woodDark, 0, 0.72, 0, { parent: g, seg: 9 });
    ctx.torus(0.21, 0.05, m.brass, 0, 1.08, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
    ctx.torus(0.21, 0.05, i ? m.sulfur : m.ceramic, 0, 0.72, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
    ctx.sphere(0.11, i ? m.sulfur : m.ceramic, 0, 1.52, 0, { parent: g, seg: 8 });
  }
  ctx.tube([[0.3, 0.8, 0], [1.2, 1.0, 0.1], [2.1, 0.8, 0.2]], 0.035, m.clothCream, { parent: posts, segments: 10 });
  // Marked old survey panel and hoist hooks.
  const panel = ctx.group('Lead marker panel', 12.2, 0.36, 6.1);
  ctx.box(2.7, 1.55, 0.25, m.woodDark, 0, 1.15, 0, { parent: panel });
  ctx.box(2.35, 1.2, 0.12, m.ceramic, 0, 1.15, 0.19, { parent: panel });
  ctx.tube([[-0.85, 0.8, 0.27], [-0.3, 1.45, 0.27], [0.3, 0.84, 0.27], [0.9, 1.42, 0.27]], 0.05, m.coral, { parent: panel, segments: 12 });
  ctx.box(0.65, 0.18, 0.55, m.brass, 0, 0.15, 0, { parent: panel });
  const northMooring = ctx.group('Northern survey mooring post', 18.3, 0.36, 6.8);
  ctx.cyl(0.52, 0.68, 0.32, m.woodDark, 0, 0.14, 0, { parent: northMooring, seg: 12 });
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
  worldGridPlane(ctx, greenSea, 76, 58, 0, 0.02, 0);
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
    ctx.cone(0.65 + (i % 3) * 0.27, 2.0 + (i % 4) * 0.72, i % 2 ? m.ice : m.snow, x, 1.45 + (i % 2) * 0.35, -10.0 - (i % 3) * 0.8, {
      parent: glacier, seg: 5, rot: [0.1, i * 0.5, 0.06], cast: false,
    });
  }
  // Basalt ground mass under the colony with an irregular shoreline.
  const ground = ctx.group('Basalt colony shore', 0, 0.06, 2.6);
  ctx.box(48, 0.42, 16.5, m.stoneDark, 0, 0.12, 0, { parent: ground });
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
  ctx.box(3.7, 2.05, 0.20, m.woodDark, 1.7, 0, 0, { parent: pivot });
  for (let i = 0; i < 4; i++) ctx.box(0.86, 1.65, 0.14, i % 2 ? m.glass : m.ceramic, 0.46 + i * 0.85, 0, 0.14, { parent: pivot, cast: false });
  ctx.tube([[0, 0, 0.2], [1.7, 0.35, 0.5], [3.45, -0.18, 0.25]], 0.045, m.brass, { parent: pivot, segments: 16 });
  ctx.addAnimated(panel, (t) => {
    pivot.rotation.y = -0.36 + Math.sin(t * 0.66) * 0.24;
    pivot.rotation.z = Math.sin(t * 1.15) * 0.035;
  });
  // Old low service tunnel through basalt.
  const tunnel = ctx.group('Old low service tunnel', -5.9, 0.44, 6.65);
  ctx.box(4.1, 1.7, 2.7, m.stoneDark, 0, 0.85, 0, { parent: tunnel });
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
  ctx.cyl(0.9, 1.12, 0.44, m.stoneDark, 0, 0.12, 0, { parent: mooring, seg: 13 });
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
    environment: { background: 0x211a45, fogColor: 0x817294, fogDensity: 0.008, exposure: 1.12, sun: 0xffdd68, hemiSky: 0xa08bd0, hemiGround: 0x251d39 },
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
