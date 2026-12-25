// Region life: the shared set-dressing kit that gives every district its
// ground cover, scattered bloom, moving air and layered backdrop. Each
// district has its own recipe in ./life/<id>.js and receives the same small
// vocabulary of builders (all of which sit on the ground they are given).
//
// Everything here is local, deterministic (seeded per region) and cheap:
// instanced blades and blossoms for density, a handful of animated meshes
// for motion. Nothing added here is taller than 0.28 m inside a walk rect
// unless the district recipe asks for it explicitly, so the walking lanes
// stay clear and decorBlockers does not grow.
import * as THREE from 'three';
import { createDustMotes } from './asset-kit.js';
import lifeWard from './life/ward.js';
import lifeCanopy from './life/canopy.js';
import lifeLungworks from './life/lungworks.js';
import lifeSalt from './life/salt.js';
import lifeOrchard from './life/orchard.js';
import lifeEngine from './life/engine.js';
import lifeSound from './life/sound.js';
import lifeNorthIce from './life/northIce.js';
import lifeSouthCoast from './life/southCoast.js';
import { dressDistrictDetail } from './detail/districts.js';
import dressOrchardDetail from './detail/orchard.js';
import dressEngineDetail from './detail/engine.js';
import dressSouthCoastDetail from './detail/southCoast.js';

const TAU = Math.PI * 2;
const LIFE_MODULES = {
  ward: lifeWard, canopy: lifeCanopy, lungworks: lifeLungworks, salt: lifeSalt,
  orchard: lifeOrchard, engine: lifeEngine, sound: lifeSound, northIce: lifeNorthIce,
  southCoast: lifeSouthCoast,
};
// The three biggest wave-2 detail modules (render/detail/{orchard,engine,southCoast}.js)
// run after their district's own recipe and the shared hero piece.
const DETAIL_EXTRA = { orchard: dressOrchardDetail, engine: dressEngineDetail, southCoast: dressSouthCoastDetail };

let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  const blade = new THREE.ConeGeometry(0.055, 1, 3);
  blade.translate(0, 0.5, 0);
  const bladeTall = new THREE.ConeGeometry(0.04, 1, 3);
  bladeTall.translate(0, 0.5, 0);
  const blossom = new THREE.IcosahedronGeometry(0.075, 0);
  const leafFlat = new THREE.CircleGeometry(1, 6);
  const wingL = new THREE.PlaneGeometry(1, 1);
  const puff = new THREE.SphereGeometry(1, 8, 6);
  const ring = new THREE.TorusGeometry(1, 0.035, 5, 22);
  SHARED = { blade, bladeTall, blossom, leafFlat, wingL, puff, ring };
  return SHARED;
}

// One tiny soft round sprite shared by every district's light dust. Without a
// DOM (headless builds and tests) there is no texture and the points fall
// back to plain additive dots.
let DUST_TEX = null;
let DUST_TEX_DONE = false;
function dustTexture() {
  if (DUST_TEX_DONE) return DUST_TEX;
  DUST_TEX_DONE = true;
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    const grad = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.32, 'rgba(255,250,235,0.62)');
    grad.addColorStop(0.68, 'rgba(255,245,220,0.16)');
    grad.addColorStop(1, 'rgba(255,245,220,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    DUST_TEX = tex;
  } catch {
    DUST_TEX = null;
  }
  return DUST_TEX;
}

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

function hype(hex, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: hex, roughness: opts.roughness ?? 0.92, metalness: opts.metalness ?? 0,
    flatShading: opts.flat !== false, transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1,
    emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.FrontSide,
    polygonOffset: opts.polygonOffset ?? false, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    depthWrite: opts.depthWrite ?? true,
  });
}

/**
 * Build the life vocabulary for one district. `ctx` is the region kit context
 * (materials, rand, root, animated, actors). Returns a plain object of
 * builders; every builder returns the object it created.
 */
export function makeLife(ctx, spec, id) {
  const m = ctx.materials;
  const rand = ctx.rand;
  const root = ctx.root;
  const q = Math.max(0.35, ctx.q ?? 0.7);
  const G = shared();
  const matCache = new Map();

  const mat = (hex, opts = {}) => {
    const key = `${hex}:${JSON.stringify(opts)}`;
    if (!matCache.has(key)) matCache.set(key, hype(hex, opts));
    return matCache.get(key);
  };
  const tinted = (base, hex) => {
    const key = `tint:${base?.uuid}:${hex}`;
    if (!matCache.has(key)) {
      const mm = base.clone();
      mm.color = new THREE.Color(hex);
      matCache.set(key, mm);
    }
    return matCache.get(key);
  };

  const life = {
    ctx, m, THREE, rand, q, id,
    surfaceY: spec?.surfaceY ?? 0.4,
    walkRects: ctx.walkAreas || [],
    bounds: spec?.bounds || { minX: -18, maxX: 18, minZ: 2, maxZ: 10 },
    mat, tinted, rng: (seed) => mulberry32(seed),
    /** True when (x, z) sits inside one of the district's walkable rectangles. */
    inWalk(x, z, pad = 0) {
      return life.walkRects.some((r) => x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad);
    },
    group(name = 'Region life', parent = root) {
      const g = new THREE.Group();
      g.name = name;
      parent.add(g);
      return g;
    },
    animate(fn) { ctx.addAnimated(root, fn); return fn; },
    _dustTexture: dustTexture,
    /** Deterministic random point in a rect, rejected when dfn(x,z) is true. */
    pick(rect, accept) {
      for (let i = 0; i < 24; i += 1) {
        const x = rect.minX + rand() * (rect.maxX - rect.minX);
        const z = rect.minZ + rand() * (rect.maxZ - rect.minZ);
        if (!accept || accept(x, z)) return { x, z };
      }
      return null;
    },
  };

  // ---- ground paint -------------------------------------------------------

  /** Flat painted disc (moss, mud, lichen, shadow stain, spilled light). */
  life.disc = (x, y, z, rx, rz, material, opts = {}) => {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, opts.seg ?? 22), material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(-Math.PI / 2, 0, opts.rot ?? 0);
    mesh.scale.set(rx, rz, 1);
    mesh.castShadow = false;
    mesh.receiveShadow = opts.receive !== false;
    mesh.renderOrder = opts.renderOrder ?? 0;
    (opts.parent ?? root).add(mesh);
    return mesh;
  };

  /** Soft moss/mud/earth patch: tinted, uneven, sits a hair above the ground. */
  life.patch = (x, z, rx, rz, opts = {}) => {
    const y = (opts.y ?? 0) + (opts.lift ?? 0.018);
    const material = opts.material ?? mat(opts.color ?? 0x5d7a3c, {
      opacity: opts.opacity ?? 0.62, flat: false, polygonOffset: true, depthWrite: false, roughness: 1,
    });
    const a = life.disc(x, y, z, rx, rz, material, opts);
    if (opts.blobs !== 0) {
      const n = opts.blobs ?? 3;
      for (let i = 0; i < n; i += 1) {
        const ang = rand() * TAU;
        const rr = 0.45 + rand() * 0.4;
        life.disc(x + Math.cos(ang) * rx * rr, y - 0.004, z + Math.sin(ang) * rz * rr, rx * (0.4 + rand() * 0.35), rz * (0.4 + rand() * 0.35), material, { ...opts, blobs: 0, parent: opts.parent });
      }
    }
    return a;
  };

  /** Shallow puddle: tinted water disc, a glint rim and two expanding rings. */
  life.puddle = (x, z, rx, rz, opts = {}) => {
    const y = (opts.y ?? 0) + 0.02;
    const color = opts.color ?? 0x8fd4d6;
    const parent = opts.parent ?? root;
    const water = mat(color, { opacity: opts.opacity ?? 0.55, flat: false, roughness: 0.18, metalness: 0.05, polygonOffset: true, depthWrite: false });
    const disc = life.disc(x, y, z, rx, rz, water, { parent });
    const rimMat = mat(0xdff6f0, { opacity: 0.36, flat: false, polygonOffset: true, depthWrite: false });
    const rim = new THREE.Mesh(G.ring, rimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.scale.set(rx * 0.94, rz * 0.94, 1);
    rim.position.set(x, y + 0.004, z);
    rim.castShadow = false; rim.receiveShadow = false;
    parent.add(rim);
    if (opts.ripples !== false) {
      const rings = [];
      for (let i = 0; i < 2; i += 1) {
        const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false });
        const ring = new THREE.Mesh(G.ring, rm);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x + (rand() - 0.5) * rx * 0.5, y + 0.008, z + (rand() - 0.5) * rz * 0.5);
        ring.castShadow = false;
        parent.add(ring);
        rings.push({ ring, phase: i * 0.5 + rand() * 0.3 });
      }
      life.animate((t) => {
        for (const { ring, phase } of rings) {
          const k = (t * 0.28 + phase) % 1;
          const s = 0.15 + k * 0.75;
          ring.scale.set(rx * s, rz * s, 1);
          ring.material.opacity = 0.4 * (1 - k) * Math.min(1, k * 6);
        }
      });
    }
    return disc;
  };

  // ---- plants -------------------------------------------------------------

  /** Clumped grass field: blades gather in tufts so it reads as meadows, not noise. */
  life.grassField = (rect, opts = {}) => {
    const colors = (opts.colors ?? [0x5f8f4a, 0x7fae55, 0x4c7a52]).map((h) => new THREE.Color(h));
    const tufts = Math.max(1, Math.round((opts.tufts ?? 26) * q));
    const per = Math.max(2, Math.round((opts.perTuft ?? 6) * (0.6 + q * 0.4)));
    const total = tufts * per;
    const geo = opts.tall ? G.bladeTall : G.blade;
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    const inst = new THREE.InstancedMesh(geo, material, total);
    inst.castShadow = false;
    inst.receiveShadow = false;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let n = 0;
    const tuftR = opts.tuftRadius ?? 0.42;
    // Grass does not grow in rectangles: every tuft is sampled from a rect
    // that is grown by the feather width and kept with a probability that
    // fades from thin at the rim to full inside, with a slow patchiness so
    // meadows breathe instead of ending on a straight line.
    const feather = opts.feather ?? 0.7;
    const grown = { minX: rect.minX - feather, maxX: rect.maxX + feather, minZ: rect.minZ - feather, maxZ: rect.maxZ + feather };
    const phaseA = rand() * TAU, phaseB = rand() * TAU;
    const edgeKeep = (x, z) => {
      const dx = Math.min(x - rect.minX, rect.maxX - x);
      const dz = Math.min(z - rect.minZ, rect.maxZ - z);
      const d = Math.min(dx, dz);
      const fade = Math.max(0, Math.min(1, 0.5 + d / feather));
      const drift = 0.72 + 0.28 * Math.sin(x * 0.45 + phaseA) * Math.cos(z * 0.38 + phaseB);
      return rand() < fade * drift;
    };
    for (let i = 0; i < tufts; i += 1) {
      let c = null;
      for (let tries = 0; tries < 14 && !c; tries += 1) {
        const p = life.pick(grown, opts.exclude);
        if (p && edgeKeep(p.x, p.z)) c = p;
      }
      if (!c) continue;
      const th = (opts.height ?? 0.34) * (0.7 + rand() * 0.7) * (opts.tall ? 1.6 : 1);
      for (let j = 0; j < per; j += 1) {
        const a = rand() * TAU, r = Math.sqrt(rand()) * tuftR;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        const y = (opts.y ?? 0) + (opts.yAt ? opts.yAt(x, z) : 0);
        dummy.position.set(x, y, z);
        dummy.rotation.set((rand() - 0.5) * 0.3, rand() * TAU, (rand() - 0.5) * 0.34);
        const s = 0.45 + rand() * 0.6;
        dummy.scale.set(0.8 + rand() * 0.5, th * s, 0.8 + rand() * 0.5);
        dummy.updateMatrix();
        inst.setMatrixAt(n, dummy.matrix);
        col.copy(colors[Math.floor(rand() * colors.length)]).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.08);
        inst.setColorAt(n, col);
        n += 1;
      }
    }
    inst.count = n;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    (opts.parent ?? root).add(inst);
    // No field-level sway: the tufts live at absolute region coordinates, so
    // rotating the InstancedMesh about the origin swung far-off blades across
    // the ground and made grass flash and pop while walking. Static tufts are
    // stable and cheap; the meadow's life comes from its clumps and colours.
    return inst;
  };

  /** A round flower bed: stems plus coloured blossoms, clustered in a radius. */
  life.flowerBed = (x, z, radius, opts = {}) => {
    const palette = (opts.palette ?? [0xffd9e2, 0xfff1a8, 0xffffff, 0xc8a6ff]).map((h) => new THREE.Color(h));
    const count = Math.max(2, Math.round((opts.count ?? 10) * (0.5 + q * 0.5)));
    const stemMat = mat(opts.stemColor ?? 0x4f7a44, { flat: false });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true, emissive: 0x1a1206, emissiveIntensity: 0.3 });
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.016, 1, 4).translate(0, 0.5, 0), stemMat, count);
    const heads = new THREE.InstancedMesh(G.blossom, headMat, count);
    stems.castShadow = false; heads.castShadow = false;
    const dummy = new THREE.Object3D();
    const y0 = opts.y ?? 0;
    let n = 0;
    for (let i = 0; i < count; i += 1) {
      const a = rand() * TAU, r = Math.sqrt(rand()) * radius;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * (opts.squash ?? 0.8);
      if (opts.exclude && opts.exclude(px, pz)) continue;
      const h = (opts.height ?? 0.26) * (0.65 + rand() * 0.7);
      dummy.position.set(px, y0, pz); dummy.rotation.set((rand() - 0.5) * 0.25, rand() * TAU, (rand() - 0.5) * 0.3); dummy.scale.set(1, h, 1); dummy.updateMatrix();
      stems.setMatrixAt(n, dummy.matrix);
      dummy.position.set(px, y0 + h + 0.02, pz); dummy.rotation.set(rand() * 2, rand() * TAU, rand() * 2);
      const hs = (opts.size ?? 0.9) * (0.7 + rand() * 0.7);
      dummy.scale.set(hs, hs * 0.7, hs); dummy.updateMatrix();
      heads.setMatrixAt(n, dummy.matrix);
      heads.setColorAt(n, palette[Math.floor(rand() * palette.length)]);
      n += 1;
    }
    stems.count = n; heads.count = n;
    stems.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true;
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
    const g = opts.parent ?? root;
    g.add(stems); g.add(heads);
    return heads;
  };

  /** Flat fallen petals / leaves scattered around (x, z). */
  life.petals = (x, z, radius, opts = {}) => {
    const colors = (opts.colors ?? [0xf6b8c8, 0xffe0ea, 0xd98aa0]).map((h) => new THREE.Color(h));
    const count = Math.max(2, Math.round((opts.count ?? 18) * (0.5 + q * 0.5)));
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const inst = new THREE.InstancedMesh(G.leafFlat, material, count);
    inst.castShadow = false; inst.receiveShadow = false;
    const dummy = new THREE.Object3D();
    let n = 0;
    for (let i = 0; i < count; i += 1) {
      const a = rand() * TAU, r = Math.sqrt(rand()) * radius;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * (opts.squash ?? 0.85);
      if (opts.exclude && opts.exclude(px, pz)) continue;
      dummy.position.set(px, (opts.y ?? 0) + 0.022 + rand() * 0.01, pz);
      dummy.rotation.set(-Math.PI / 2, 0, rand() * TAU);
      const s = (opts.size ?? 0.07) * (0.6 + rand() * 0.9);
      dummy.scale.set(s, s * (0.5 + rand() * 0.5), 1);
      dummy.updateMatrix();
      inst.setMatrixAt(n, dummy.matrix);
      inst.setColorAt(n, colors[Math.floor(rand() * colors.length)]);
      n += 1;
    }
    inst.count = n; inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    (opts.parent ?? root).add(inst);
    return inst;
  };

  /** Little pebbles, half-sunk. */
  life.pebbles = (x, z, radius, opts = {}) => {
    const count = Math.max(1, Math.round((opts.count ?? 6) * (0.5 + q * 0.5)));
    const color = opts.color ?? 0x8b8f96;
    const material = mat(color, { flat: true, roughness: 0.95 });
    const parent = opts.parent ?? root;
    const out = [];
    for (let i = 0; i < count; i += 1) {
      const a = rand() * TAU, r = Math.sqrt(rand()) * radius;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (opts.exclude && opts.exclude(px, pz)) continue;
      const s = (opts.size ?? 0.09) * (0.55 + rand() * 0.9);
      const mesh = ctx.ico(s, material, px, (opts.y ?? 0) + s * 0.35, pz, { parent, scale: [1 + rand() * 0.5, 0.55 + rand() * 0.35, 0.8 + rand() * 0.4], rot: [rand() * 0.3, rand() * TAU, rand() * 0.3], cast: false });
      out.push(mesh);
    }
    return out;
  };

  /** Rounded shrub: a few overlapping leaf blobs plus a spray of leaf plates. */
  life.bush = (x, z, s = 1, opts = {}) => {
    const y = opts.y ?? 0;
    const parent = opts.parent ?? root;
    const g = ctx.group('Shrub', x, y, z, parent);
    const mats = opts.materials ?? [m.leaf, m.moss, m.leafGold ?? m.leaf];
    const blobs = opts.blobs ?? 4;
    for (let i = 0; i < blobs; i += 1) {
      const a = rand() * TAU, r = i === 0 ? 0 : (0.22 + rand() * 0.34) * s;
      const rr = (i === 0 ? 0.42 : 0.26 + rand() * 0.22) * s;
      ctx.sphere(rr, mats[i % mats.length], Math.cos(a) * r, rr * 0.72 + (i === 0 ? 0.06 * s : 0), Math.sin(a) * r * 0.85, { parent: g, scale: [1.05, 0.82 + rand() * 0.25, 1], rot: [0, rand() * TAU, 0], seg: 8 });
    }
    const leaves = opts.leaves ?? 5;
    for (let i = 0; i < leaves; i += 1) {
      const a = rand() * TAU;
      ctx.leaf(Math.cos(a) * 0.34 * s, 0.36 * s, Math.sin(a) * 0.34 * s, mats[(i + 1) % mats.length], 0.55 * s, [0.9 + rand() * 0.5, a, (rand() - 0.5) * 0.7], g);
    }
    if (opts.berries) {
      const bm = mat(opts.berries, { emissive: opts.berries, emissiveIntensity: 0.35, roughness: 0.6 });
      for (let i = 0; i < 4; i += 1) {
        const a = rand() * TAU;
        ctx.sphere(0.045 * s, bm, Math.cos(a) * 0.36 * s, 0.42 * s + rand() * 0.18 * s, Math.sin(a) * 0.36 * s, { parent: g, seg: 5, cast: false });
      }
    }
    return g;
  };

  /** Splayed fern: fronds laid outward from a crown. */
  life.fern = (x, z, s = 1, opts = {}) => {
    const y = opts.y ?? 0;
    const parent = opts.parent ?? root;
    const g = ctx.group('Fern', x, y, z, parent);
    const mats = opts.materials ?? [m.leaf, m.moss];
    const n = Math.round((opts.fronds ?? 7) * (0.7 + q * 0.3));
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU + rand() * 0.4;
      ctx.leaf(Math.cos(a) * 0.06 * s, 0.02, Math.sin(a) * 0.06 * s, mats[i % mats.length], (0.62 + rand() * 0.35) * s, [1.02 + rand() * 0.35, -a + Math.PI / 2, (rand() - 0.5) * 0.3], g);
    }
    return g;
  };

  /** Reed / cattail clump (wets the edges of water). */
  life.reed = (x, z, s = 1, opts = {}) => {
    const y = opts.y ?? 0;
    const parent = opts.parent ?? root;
    const g = ctx.group('Reeds', x, y, z, parent);
    const count = Math.round((opts.count ?? 5) * (0.6 + q * 0.4));
    const stemMat = mat(opts.stemColor ?? 0x6f8d4a, { flat: false });
    const headMat = mat(opts.headColor ?? 0x8a5a3a, { flat: false });
    const leafMats = opts.materials ?? [m.leaf, m.leafGold ?? m.leaf];
    for (let i = 0; i < count; i += 1) {
      const a = rand() * TAU, r = rand() * 0.3 * s;
      const h = (0.9 + rand() * 0.8) * s * (opts.tall ?? 1);
      const px = Math.cos(a) * r, pz = Math.sin(a) * r;
      const stem = ctx.cyl(0.012 * s, 0.02 * s, h, stemMat, px, h / 2, pz, { parent: g, seg: 5, rot: [(rand() - 0.5) * 0.14, 0, (rand() - 0.5) * 0.14] });
      stem.castShadow = false;
      if (opts.heads !== false && i % 2 === 0) ctx.cyl(0.04 * s, 0.045 * s, 0.2 * s, headMat, px + (rand() - 0.5) * 0.06, h * 0.9, pz + (rand() - 0.5) * 0.06, { parent: g, seg: 6, cast: false });
      if (i % 2 === 1) ctx.leaf(px, h * 0.25, pz, leafMats[i % leafMats.length], 0.6 * s, [0.35 + rand() * 0.3, a, (rand() - 0.5) * 0.4], g);
    }
    return g;
  };

  /** A little family of mushrooms. */
  life.mushroom = (x, z, s = 1, opts = {}) => {
    const y = opts.y ?? 0;
    const parent = opts.parent ?? root;
    const g = ctx.group('Mushrooms', x, y, z, parent);
    const capMat = mat(opts.cap ?? 0xc9573f, { roughness: 0.7 });
    const stemMat = mat(opts.stem ?? 0xf1e2c4, { roughness: 0.8, flat: false });
    const n = Math.max(1, opts.count ?? 1);
    for (let i = 0; i < n; i += 1) {
      const a = rand() * TAU, r = i === 0 ? 0 : (0.12 + rand() * 0.2) * s;
      const hs = (0.8 + rand() * 0.5) * s * (i === 0 ? 1 : 0.62);
      const px = Math.cos(a) * r, pz = Math.sin(a) * r;
      ctx.cyl(0.03 * hs, 0.045 * hs, 0.16 * hs, stemMat, px, 0.08 * hs, pz, { parent: g, seg: 6, cast: false });
      ctx.sphere(0.1 * hs, capMat, px, 0.17 * hs, pz, { parent: g, scale: [1, 0.6, 1], seg: 8, cast: false });
    }
    return g;
  };

  // ---- structures ---------------------------------------------------------

  /** Post-and-rail fence from (x0,z0) to (x1,z1). */
  life.fence = (x0, z0, x1, z1, opts = {}) => {
    const y0 = opts.y0 ?? opts.y ?? 0;
    const y1 = opts.y1 ?? y0;
    const parent = opts.parent ?? root;
    const g = ctx.group(opts.name ?? 'Fence', 0, 0, 0, parent);
    const material = opts.material ?? m.woodDark;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const posts = Math.max(2, Math.round(len / (opts.spacing ?? 1.35)) + 1);
    const h = opts.height ?? 0.82;
    const tops = [];
    for (let i = 0; i < posts; i += 1) {
      const k = i / (posts - 1);
      const px = x0 + (x1 - x0) * k, pz = z0 + (z1 - z0) * k, py = y0 + (y1 - y0) * k;
      const lean = (rand() - 0.5) * (opts.lean ?? 0.06);
      ctx.box(opts.postW ?? 0.09, h, opts.postW ?? 0.09, material, px, py + h / 2, pz, { parent: g, rot: [(rand() - 0.5) * 0.05, rand() * 0.3, lean] });
      tops.push([px, py, pz]);
    }
    if (opts.rails !== false) {
      const railMat = opts.railMaterial ?? material;
      for (const frac of opts.railAt ?? [0.42, 0.82]) {
        for (let i = 0; i < tops.length - 1; i += 1) {
          const a = tops[i], b = tops[i + 1];
          ctx.beam([a[0], a[1] + h * frac, a[2]], [b[0], b[1] + h * frac, b[2]], 0.028, 0.028, railMat, { parent: g, seg: 5 });
        }
      }
    }
    return g;
  };

  /** Post lantern with a warm pool of light. */
  life.lantern = (x, z, opts = {}) => {
    const y = opts.y ?? 0;
    const parent = opts.parent ?? root;
    const lamp = ctx.lamp(x, y, z, {
      parent, style: opts.style ?? 'post', color: opts.color ?? 0xffcf8a,
      light: opts.light !== false, intensity: opts.intensity ?? 1.15, distance: opts.distance ?? 6.5,
      height: opts.height ?? 2.2, emissive: opts.emissive ?? 2.1, seed: opts.seed ?? Math.floor(rand() * 1000),
    });
    if (opts.base !== false) ctx.cyl(0.16, 0.22, 0.14, opts.baseMaterial ?? m.stoneDark, x, y + 0.07, z, { parent, seg: 8 });
    return lamp;
  };

  /** Grounded tree cluster (wraps the kit's createTree). Painted bark comes
   *  from the district's surface set when the region kit made one. */
  life.tree = (x, z, opts = {}) => {
    const surf = ctx._surfaces?.[id] || null;
    return ctx.tree(x, z, {
      style: opts.style ?? 'round', scale: opts.scale ?? 1, y: opts.y ?? 0, seed: opts.seed, parent: opts.parent,
      bark: opts.bark ?? surf?.bark ?? null, barkViolet: opts.barkViolet ?? surf?.barkViolet ?? null,
    });
  };
  /** Painted bark material for this district (null in headless builds). */
  life.bark = ctx._surfaces?.[id]?.bark ?? null;

  /** Flat upright disc used for suns, moons, halos and valve faces. */
  life.halo = (x, y, z, r, opts = {}) => {
    const material = mat(opts.color ?? 0xffe2a8, { opacity: opts.opacity ?? 0.24, flat: false, depthWrite: false, side: THREE.DoubleSide, emissive: opts.emissive ?? opts.color ?? 0xffe2a8, emissiveIntensity: opts.glow ?? 0.5 });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, Math.max(12, opts.seg ?? 28)), material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(0, 0, 0);
    mesh.scale.set(r, r, 1);
    mesh.castShadow = false; mesh.receiveShadow = false; mesh.renderOrder = opts.renderOrder ?? -1;
    (opts.parent ?? root).add(mesh);
    return mesh;
  };

  // ---- moving air ---------------------------------------------------------

  /** Butterflies / moths: two flapping wings each, wandering on gentle orbits. */
  life.butterflies = (opts = {}) => {
    const box = opts.box ?? { minX: -12, maxX: 12, minZ: 2, maxZ: 9 };
    const count = Math.max(1, Math.round((opts.count ?? 6) * (0.5 + q * 0.5)));
    const y0 = opts.y ?? 1.1;
    const colors = opts.colors ?? [0xffd6e6, 0xfff0a0, 0xb9e6ff, 0xd3b4ff];
    const parent = opts.parent ?? root;
    const list = [];
    for (let i = 0; i < count; i += 1) {
      const home = { x: box.minX + rand() * (box.maxX - box.minX), z: box.minZ + rand() * (box.maxZ - box.minZ) };
      if (opts.exclude && opts.exclude(home.x, home.z)) continue;
      const color = colors[i % colors.length];
      const wingMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opts.opacity ?? 0.92, side: THREE.DoubleSide, depthWrite: false });
      const g = new THREE.Group();
      const s = (opts.scale ?? 1) * (0.7 + rand() * 0.6);
      const wl = new THREE.Mesh(G.wingL, wingMat); wl.scale.set(0.11 * s, 0.085 * s, 1); wl.position.x = -0.055 * s;
      const wr = new THREE.Mesh(G.wingL, wingMat); wr.scale.set(0.11 * s, 0.085 * s, 1); wr.position.x = 0.055 * s;
      const wlP = new THREE.Group(); wlP.add(wl); wlP.position.x = 0;
      const wrP = new THREE.Group(); wrP.add(wr);
      wl.position.x = -0.055 * s; wr.position.x = 0.055 * s;
      g.add(wlP, wrP);
      g.position.set(home.x, y0 + rand() * 0.7, home.z);
      parent.add(g);
      list.push({ g, wlP, wrP, home, phase: rand() * TAU, sp: 0.35 + rand() * 0.4, rad: (opts.radius ?? 1.2) * (0.5 + rand() * 0.8), flap: 14 + rand() * 8, s });
    }
    const ox = opts.ox ?? 0, oz = opts.oz ?? 0;
    const flee = opts.flee !== false;
    life.animate((t, dt, state) => {
      const px = state?.player ? state.player.x - root.position.x : 1e9;
      const pz = state?.player ? state.player.z - root.position.z : 1e9;
      for (const b of list) {
        const k = t * b.sp + b.phase;
        let tx = b.home.x + Math.cos(k) * b.rad + Math.sin(k * 2.3) * 0.4;
        let tz = b.home.z + Math.sin(k * 1.3) * b.rad * 0.8;
        const dx = tx - px, dz = tz - pz;
        const d2 = dx * dx + dz * dz;
        let lift = 0;
        if (flee && d2 < 6.5) { const d = Math.sqrt(d2) || 1; tx = b.home.x + (dx / d) * 1.8; tz = b.home.z + (dz / d) * 1.8; lift = 0.9 * (1 - d / 2.6); }
        const prev = b.g.position;
        const nx = prev.x + (tx - prev.x) * Math.min(1, dt * 2.2 || 0.04);
        const nz = prev.z + (tz - prev.z) * Math.min(1, dt * 2.2 || 0.04);
        const ny = y0 + 0.32 + Math.sin(k * 2.1) * 0.22 + lift + (b.home.y || 0);
        if (Math.abs(nx - prev.x) + Math.abs(nz - prev.z) > 1e-5) b.g.rotation.y = Math.atan2(nx - prev.x, nz - prev.z);
        prev.set(nx, ny, nz);
        const flap = Math.sin(t * b.flap + b.phase) * 0.9 + 0.35;
        b.wlP.rotation.y = flap; b.wrP.rotation.y = -flap;
      }
    });
    return list;
  };

  /** Drifting petals / leaves / seeds / snow: slow wind-blown loops. */
  life.drifters = (opts = {}) => {
    const box = opts.box ?? { minX: -18, maxX: 18, minZ: -2, maxZ: 11 };
    const count = Math.max(1, Math.round((opts.count ?? 20) * (0.45 + q * 0.55)));
    const colors = (opts.colors ?? [0xffd0dc, 0xfff0d0]).map((h) => new THREE.Color(h));
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, flatShading: true, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 0 });
    const geo = opts.geo ?? (opts.kind === 'seed' ? G.blossom : G.leafFlat);
    const inst = new THREE.InstancedMesh(geo, material, count);
    inst.frustumCulled = false;
    inst.castShadow = false;
    const parts = [];
    for (let i = 0; i < count; i += 1) {
      const c = colors[Math.floor(rand() * colors.length)].clone();
      c.offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.1);
      inst.setColorAt(i, c);
      parts.push({
        x: box.minX + rand() * (box.maxX - box.minX),
        z: box.minZ + rand() * (box.maxZ - box.minZ),
        y: (opts.y ?? 0.4) + rand() * (opts.height ?? 3.4),
        s: (opts.size ?? 0.07) * (0.6 + rand() * 0.9),
        sp: (opts.speed ?? 0.45) * (0.6 + rand() * 0.9),
        ph: rand() * TAU, rate: 0.5 + rand() * 0.9,
      });
    }
    inst.instanceColor.needsUpdate = true;
    (opts.parent ?? root).add(inst);
    const dummy = new THREE.Object3D();
    const wind = opts.wind ?? 1;
    const width = box.maxX - box.minX, depth = box.maxZ - box.minZ;
    const fall = opts.fall ?? 0.22;
    const write = (t, dt) => {
      const d = dt > 0 ? Math.min(0.1, dt) : 0.016;
      for (let i = 0; i < parts.length; i += 1) {
        const p = parts[i];
        p.x += (p.sp * wind + Math.sin(t * 0.6 + p.ph) * 0.35) * d;
        p.z += Math.cos(t * 0.43 + p.ph * 1.7) * 0.28 * d;
        p.y -= fall * p.sp * d;
        if (p.x > box.maxX) p.x -= width; else if (p.x < box.minX) p.x += width;
        if (p.z > box.maxZ) p.z -= depth; else if (p.z < box.minZ) p.z += depth;
        if (p.y < (opts.y ?? 0.2)) p.y += (opts.height ?? 3.4);
        dummy.position.set(p.x, p.y, p.z);
        if (opts.kind === 'seed') { dummy.rotation.set(t * 0.7 + p.ph, t * 0.5 + p.ph, 0); dummy.scale.setScalar(p.s); }
        else { dummy.rotation.set(-Math.PI / 2 + Math.sin(t * p.rate + p.ph) * 0.9, 0, t * p.rate * 0.8 + p.ph); dummy.scale.set(p.s, p.s * 0.6, 1); }
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
    write(0, 0);
    life.animate(write);
    return inst;
  };

  /** Distant birds: simple V silhouettes gliding across the backdrop. */
  life.birds = (opts = {}) => {
    const count = Math.max(1, Math.round((opts.count ?? 3) * (0.5 + q * 0.5)));
    const z = opts.z ?? -12;
    const y = opts.y ?? 6.5;
    const span = opts.span ?? 34;
    const color = opts.color ?? 0x1c2230;
    const matB = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opts.opacity ?? 0.8, side: THREE.DoubleSide, depthWrite: false, fog: opts.fog ?? true });
    const parent = opts.parent ?? root;
    const birds = [];
    for (let i = 0; i < count; i += 1) {
      const g = new THREE.Group();
      const s = (opts.scale ?? 1) * (0.7 + rand() * 0.6);
      const wl = new THREE.Mesh(G.wingL, matB); wl.scale.set(0.34 * s, 0.09 * s, 1);
      const wr = new THREE.Mesh(G.wingL, matB); wr.scale.set(0.34 * s, 0.09 * s, 1);
      const lp = new THREE.Group(); lp.add(wl); wl.position.x = -0.17 * s;
      const rp = new THREE.Group(); rp.add(wr); wr.position.x = 0.17 * s;
      g.add(lp, rp);
      parent.add(g);
      birds.push({ g, lp, rp, ph: rand() * TAU, sp: (opts.speed ?? 1.1) * (0.7 + rand() * 0.6), x0: -span + rand() * span * 2, z: z + rand() * (opts.depth ?? 4), y: y + rand() * (opts.vary ?? 1.8), dir: rand() < 0.5 ? 1 : -1, flap: 5 + rand() * 3 });
    }
    life.animate((t) => {
      for (const b of birds) {
        const travel = ((t * b.sp * b.dir + b.x0 + span * 3) % (span * 2)) - span;
        b.g.position.set(travel, b.y + Math.sin(t * 0.5 + b.ph) * 0.35, b.z);
        b.g.rotation.y = b.dir > 0 ? 0 : Math.PI;
        const f = Math.sin(t * b.flap + b.ph) * 0.55 + 0.15;
        b.lp.rotation.z = f; b.rp.rotation.z = -f;
      }
    });
    return birds;
  };

  /** Slow cloud shadows sliding across the ground. */
  life.cloudShadows = (opts = {}) => {
    const count = Math.max(1, opts.count ?? 3);
    const area = opts.area ?? { minX: -26, maxX: 26, minZ: -8, maxZ: 14 };
    const color = opts.color ?? 0x0b1018;
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opts.opacity ?? 0.14, depthWrite: false, fog: false });
    const parent = opts.parent ?? root;
    const list = [];
    for (let i = 0; i < count; i += 1) {
      const m2 = material.clone();
      m2.opacity = (opts.opacity ?? 0.14) * (0.6 + rand() * 0.7);
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 20), m2);
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.set((opts.size ?? 7) * (0.7 + rand() * 0.7), (opts.size ?? 7) * (0.38 + rand() * 0.3), 1);
      mesh.position.set(area.minX + rand() * (area.maxX - area.minX), (opts.y ?? 0.06) + i * 0.002, area.minZ + rand() * (area.maxZ - area.minZ));
      mesh.castShadow = false; mesh.receiveShadow = false; mesh.renderOrder = 2;
      parent.add(mesh);
      list.push({ mesh, sp: (opts.speed ?? 0.35) * (0.6 + rand() * 0.8), ph: rand() * TAU });
    }
    const width = area.maxX - area.minX;
    life.animate((t, dt) => {
      for (const c of list) {
        c.mesh.position.x += c.sp * (dt > 0 ? Math.min(0.1, dt) : 0.016);
        if (c.mesh.position.x > area.maxX + 9) c.mesh.position.x = area.minX - 9;
        c.mesh.position.z += Math.sin(t * 0.2 + c.ph) * 0.004;
      }
    });
    return list;
  };

  /** Soft steam / mist puffs rising from a vent or pool. */
  life.steam = (x, y, z, opts = {}) => {
    const count = Math.max(1, Math.round((opts.count ?? 5) * (0.5 + q * 0.5)));
    const parent = opts.parent ?? root;
    const color = opts.color ?? 0xffffff;
    const list = [];
    for (let i = 0; i < count; i += 1) {
      const pm = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.0, depthWrite: false, fog: false });
      const mesh = new THREE.Mesh(G.puff, pm);
      mesh.castShadow = false; mesh.receiveShadow = false;
      parent.add(mesh);
      list.push({ mesh, ph: i / count + rand() * 0.2, dx: (rand() - 0.5) * (opts.spread ?? 0.5), dz: (rand() - 0.5) * (opts.spread ?? 0.5), s: (opts.size ?? 0.3) * (0.7 + rand() * 0.6) });
    }
    const life0 = opts.life ?? 3.2, height = opts.height ?? 2.4;
    life.animate((t) => {
      for (const p of list) {
        const k = ((t / life0 + p.ph) % 1 + 1) % 1;
        p.mesh.position.set(x + p.dx * k + Math.sin(t * 0.8 + p.ph * 9) * 0.12, y + k * height, z + p.dz * k);
        const s = p.s * (0.45 + k * 1.3);
        p.mesh.scale.set(s, s * 0.85, s);
        p.mesh.material.opacity = (opts.opacity ?? 0.2) * Math.sin(Math.PI * k);
      }
    });
    return list;
  };

  /** Glowing spores / fireflies: tiny additive dots that blink and wander. */
  life.glows = (x, z, opts = {}) => {
    const count = Math.max(2, Math.round((opts.count ?? 10) * (0.5 + q * 0.5)));
    const parent = opts.parent ?? root;
    const color = opts.color ?? 0xffe6a0;
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opts.opacity ?? 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const rx = opts.rx ?? 3, rz = opts.rz ?? 2.4, y0 = opts.y ?? 0.6, height = opts.height ?? 1.8;
    const list = [];
    for (let i = 0; i < count; i += 1) {
      const s = (opts.size ?? 0.05) * (0.6 + rand() * 0.9);
      const mesh = new THREE.Mesh(G.blossom, material);
      mesh.scale.setScalar(s);
      mesh.castShadow = false;
      parent.add(mesh);
      list.push({ mesh, bx: x + (rand() - 0.5) * rx * 2, bz: z + (rand() - 0.5) * rz * 2, by: y0 + rand() * height, ph: rand() * TAU, sp: 0.25 + rand() * 0.5, s });
    }
    life.animate((t) => {
      for (const p of list) {
        p.mesh.position.set(p.bx + Math.sin(t * p.sp + p.ph) * 0.55, p.by + Math.sin(t * p.sp * 1.7 + p.ph * 2) * 0.32, p.bz + Math.cos(t * p.sp * 0.8 + p.ph) * 0.5);
        const blink = 0.35 + 0.65 * Math.max(0, Math.sin(t * (0.9 + p.sp) + p.ph * 3));
        p.mesh.scale.setScalar(p.s * (0.6 + blink * 0.6));
      }
    });
    return list;
  };

  /** Wrapper for the kit's existing drifting motes. */
  life.motes = (count, opts = {}) => ctx.fountainMotes(count, opts);

  /**
   * Floating light dust: a drifting cloud of soft glowing motes (golden
   * pollen by day, lantern spores at dusk) above the district lane. Each mote
   * wanders on its own slow sine path; reduced motion pins them still.
   */
  life.sparkleDust = (opts = {}) => {
    const count = Math.max(4, Math.round((opts.count ?? 24) * (0.45 + q * 0.55)));
    const parent = opts.parent ?? root;
    const b = life.bounds || { minX: -18, maxX: 18, minZ: 2, maxZ: 10 };
    const box = opts.box ?? {
      minX: b.minX + 1.5, maxX: b.maxX - 1.5,
      minZ: b.minZ + 0.6, maxZ: Math.min(b.maxZ + 2.2, b.minZ + 7.6),
    };
    const y0 = (opts.y ?? life.surfaceY ?? 0.4) + 0.35;
    const height = opts.height ?? 3.1;
    const colors = (opts.colors ?? [0xffe6a8, 0xfff3cf, 0xffd27a, 0xd8f2ff]).map((h) => new THREE.Color(h));
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const seeds = [];
    for (let i = 0; i < count; i += 1) {
      const x = box.minX + rand() * (box.maxX - box.minX);
      const z = box.minZ + rand() * (box.maxZ - box.minZ);
      const y = y0 + rand() * height;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const c = colors[Math.floor(rand() * colors.length)];
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      seeds.push({ x, y, z, ph: rand() * TAU, sp: 0.25 + rand() * 0.5, amp: 0.3 + rand() * 0.5 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff, size: opts.size ?? 0.085, sizeAttenuation: true, transparent: true,
      opacity: opts.opacity ?? 0.62, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexColors: true, toneMapped: false, fog: false,
    });
    const map = dustTexture();
    if (map) { mat.map = map; mat.alphaTest = 0.01; mat.needsUpdate = true; }
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 8;
    parent.add(points);
    life.animate((t, dt, state) => {
      const still = Boolean(state?.settings?.reducedMotion);
      const arr = geo.attributes.position;
      for (let i = 0; i < seeds.length; i += 1) {
        const sd = seeds[i];
        if (still) { arr.setXYZ(i, sd.x, sd.y, sd.z); continue; }
        arr.setXYZ(
          i,
          sd.x + Math.sin(t * sd.sp + sd.ph) * sd.amp,
          sd.y + Math.sin(t * sd.sp * 0.7 + sd.ph * 2.1) * 0.28 + Math.sin(t * 0.23 + sd.ph) * 0.12,
          sd.z + Math.cos(t * sd.sp * 0.8 + sd.ph * 1.3) * sd.amp * 0.8,
        );
      }
      arr.needsUpdate = true;
    });
    return points;
  };

  return life;
}

/**
 * Called at the end of every district build. Runs the district's own recipe
 * (./life/<id>.js) and never lets a recipe failure take the district down.
 */
export function dressRegion(ctx, id, spec) {
  const recipe = LIFE_MODULES[id];
  if (!recipe) return false;
  const life = makeLife(ctx, spec, id);
  try {
    recipe(life);
    // One signature plate-inspired set piece where the district recipe does
    // not already cover it (ward carp, lungworks ore cart, salt spires,
    // orchard apiary, engine tether balloons, sound kelp fronds, northIce
    // hares). Canopy and the Ember Coast have their own detail below.
    try {
      dressDistrictDetail(life, id);
    } catch (err) {
      console.warn(`District detail for ${id} skipped:`, err);
    }
    const extra = DETAIL_EXTRA[id];
    if (extra) {
      try {
        extra(life);
      } catch (err) {
        console.warn(`District detail for ${id} (extra) skipped:`, err);
      }
    }
    // A little drifting light dust above every district lane: the plates'
    // floating pollen and lantern motes. Each district keeps its own glow
    // palette so it never reads as the same sparkle in another place.
    try {
      const palette = {
        ward: [0xd8fbff, 0xffe2b0, 0xbff1e6], canopy: [0xfff0b0, 0xffe08a, 0xf5c2ff],
        lungworks: [0xffe08a, 0xffc86e, 0xd9c2ff], salt: [0xfff6dc, 0xcfeaff, 0xffe3c8],
        orchard: [0xffd6a0, 0xfff0c8, 0xffb896], engine: [0xffe6a8, 0xbfd0ff, 0xffc278],
        sound: [0xdff6ff, 0xffe0a8, 0xc6f4ff], northIce: [0xe6ecff, 0xcfe4ff, 0xffe6c8],
        southCoast: [0xd9fff2, 0xffe2b0, 0xbff1e6],
      };
      life.sparkleDust({ colors: palette[id], count: 24 });
    } catch (err) {
      console.warn(`Dust for ${id} skipped:`, err);
    }
    return true;
  } catch (err) {
    console.warn(`Region life for ${id} skipped:`, err);
    return false;
  }
}
