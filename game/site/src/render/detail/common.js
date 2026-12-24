// Shared small builders for the Wave-2 district detail modules
// (render/detail/orchard.js, engine.js, southCoast.js).
//
// Each detail module is a plain function of the region-life `life` object
// (see render/region-life.js makeLife). The integrator calls it once after
// the district's own life recipe:
//
//   import detailOrchard from './detail/orchard.js';
//   import detailEngine from './detail/engine.js';
//   import detailSouthCoast from './detail/southCoast.js';
//   const DETAIL_MODULES = { orchard: detailOrchard, engine: detailEngine, southCoast: detailSouthCoast };
//   // inside dressRegion(): recipe(life); DETAIL_MODULES[id]?.(life);
//
// Everything built here is visual set dressing. Tall props stand outside the
// district walk rects and the detail root is marked noBlocker, so nothing in
// these modules can silently fence a lane or move an anchor. Every module
// draws its random numbers from its own seeded stream (withScopedRand), so
// the recipes, creature life and company placement stay exactly as they were.
import * as THREE from 'three';

const TAU = Math.PI * 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Run `fn` with life.rand and ctx.rand pointing at a private seeded stream,
 * then restore both, so the district's own recipe, creature-life and
 * company.js keep the random sequence they had before this module existed.
 */
export function withScopedRand(life, seed, fn) {
  const ctx = life.ctx;
  const prevCtx = ctx.rand;
  const prevLife = life.rand;
  const rand = mulberry32(seed);
  ctx.rand = rand;
  life.rand = rand;
  try {
    return fn(rand);
  } finally {
    ctx.rand = prevCtx;
    life.rand = prevLife;
  }
}

/** Shared detail root group: one named, non-blocking group per district module. */
export function detailRoot(life, name) {
  const g = life.group(name, life.ctx.root);
  g.userData.noBlocker = true;
  return g;
}

/** Translucent flat paint material (ground stains, mist bands, snow melt). */
export function flatMat(life, color, opacity = 0.5, extra = {}) {
  return life.mat(color, {
    opacity, flat: false, roughness: 1, polygonOffset: true, depthWrite: false, ...extra,
  });
}

/** Flat painted decal disc lying on the ground. */
export function paintDisc(life, x, y, z, rx, rz, color, opacity, opts = {}) {
  const mat = opts.mat ?? flatMat(life, color, opacity, opts.matOpts);
  return life.disc(x, y, z, rx, rz, mat, {
    rot: opts.rot ?? 0, receive: false, renderOrder: opts.renderOrder ?? 1, seg: opts.seg ?? 18, parent: opts.parent,
  });
}

// ---- garlands: hanging pennants and strings of little bulbs ----------------

let _pennant = null;
export function pennantGeometry() {
  if (_pennant) return _pennant;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, -0.34, 0], 3));
  g.setIndex([0, 1, 2]);
  g.computeVertexNormals();
  _pennant = g;
  return g;
}

/**
 * A sagging cord from `from` to `to` ([x, y, z]) carrying either cloth
 * pennants (shape: 'pennant') or little glowing bulbs (shape: 'bulb').
 */
export function garland(life, parent, opts) {
  const { ctx } = life;
  const { from, to, sag = 0.45, count = 10, colors = [0xffd27a], shape = 'bulb', size = 1, sway = 0.1 } = opts;
  const [x0, y0, z0] = from;
  const [x1, y1, z1] = to;
  const at = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t];
  const pts = [];
  for (let i = 0; i <= 12; i += 1) pts.push(at(i / 12));
  const cordMat = life.mat(opts.cord ?? 0x3a2a22, { flat: false, roughness: 0.9 });
  ctx.tube(pts, opts.cordRadius ?? 0.012, cordMat, { parent, segments: 16, radial: 4, cast: false });
  const items = [];
  if (shape === 'pennant') {
    const geo = pennantGeometry();
    const mats = colors.map((c) => life.mat(c, { flat: false, roughness: 0.9, side: THREE.DoubleSide }));
    for (let i = 0; i < count; i += 1) {
      const [px, py, pz] = at((i + 0.5) / count);
      const g = new THREE.Group();
      g.position.set(px, py - 0.01, pz);
      g.scale.setScalar(size);
      const mesh = new THREE.Mesh(geo, mats[i % mats.length]);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      g.add(mesh);
      parent.add(g);
      items.push({ g, ph: i * 0.7 });
    }
    if (sway > 0) life.animate((t) => { for (const it of items) it.g.rotation.x = Math.sin(t * 1.6 + it.ph) * sway; });
  } else {
    const glow = opts.glow ?? 1.15;
    const mats = colors.map((c) => life.mat(c, { flat: false, roughness: 0.45, emissive: c, emissiveIntensity: glow }));
    for (let i = 0; i < count; i += 1) {
      const [px, py, pz] = at((i + 0.5) / count);
      const mesh = ctx.sphere((opts.bulb ?? 0.08) * size, mats[i % mats.length], px, py - 0.07 * size, pz, { parent, seg: 8, cast: false });
      mesh.receiveShadow = false;
      items.push({ g: mesh, bx: px, by: py - 0.07 * size, bz: pz, ph: i * 0.8 });
    }
    if (sway > 0) {
      life.animate((t) => {
        for (const it of items) {
          it.g.position.x = it.bx + Math.sin(t * 1.3 + it.ph) * 0.035;
          it.g.position.z = it.bz + Math.cos(t * 1.1 + it.ph) * 0.02;
        }
      });
    }
  }
  return items;
}

// ---- fungi ------------------------------------------------------------------

/** A toadstool with a domed cap and cream spots; returns nothing, adds to parent. */
export function toadstool(life, parent, x, y, z, s = 1, opts = {}) {
  const { ctx } = life;
  const capColor = opts.cap ?? 0xc9573f;
  const cap = life.mat(capColor, { roughness: 0.62, flat: false, emissive: capColor, emissiveIntensity: opts.glow ?? 0.1 });
  const stem = life.mat(opts.stem ?? 0xf1e2c4, { roughness: 0.8, flat: false });
  const spot = life.mat(0xfff4e0, { roughness: 0.6, flat: false });
  const h = (opts.h ?? 0.26) * s;
  const capR = (opts.r ?? 0.19) * s;
  ctx.cyl(0.045 * s, 0.07 * s, h, stem, x, y + h / 2, z, { parent, seg: 7, cast: false });
  ctx.sphere(capR, cap, x, y + h + capR * 0.16, z, { parent, scale: [1, 0.58, 1], seg: 10, cast: false });
  const n = opts.spots ?? 4;
  for (let i = 0; i < n; i += 1) {
    const a = i * 2.1 + s * 1.7;
    const rr = capR * (0.24 + (i % 2) * 0.34);
    const sy = y + h + capR * 0.16 + 0.58 * Math.sqrt(Math.max(0, capR * capR - rr * rr)) + 0.004;
    ctx.sphere(capR * 0.15, spot, x + Math.cos(a) * rr, sy, z + Math.sin(a) * rr * 0.85, { parent, seg: 6, cast: false, scale: [1, 0.4, 1] });
  }
}

/** A small family of toadstools around (x, z). */
export function toadstoolCluster(life, parent, x, y, z, s = 1, opts = {}) {
  const { rand } = life;
  const palette = opts.caps ?? [0xc9573f, 0xe08a3a, 0xb03a52, 0xd9743e];
  const n = opts.count ?? 3;
  for (let i = 0; i < n; i += 1) {
    const a = rand() * TAU, r = i === 0 ? 0 : (0.16 + rand() * 0.22) * s;
    const k = (0.62 + rand() * 0.5) * (i === 0 ? 1 : 0.68);
    toadstool(life, parent, x + Math.cos(a) * r, y, z + Math.sin(a) * r * 0.8, s * k, {
      cap: palette[(i + (opts.offset ?? 0)) % palette.length], spots: i === 0 ? 4 : 2, glow: opts.glow,
    });
  }
}

/** Bracket shelves of fungus growing off a trunk side at (x, y, z). */
export function shelfFungus(life, parent, x, y, z, s = 1, color = 0xd98a52, rotY = 0) {
  const { ctx } = life;
  const g = ctx.group('Shelf fungus', x, y, z, parent);
  g.rotation.y = rotY;
  const mat = life.mat(color, { roughness: 0.7 });
  const edge = life.mat(0xf2d8a8, { roughness: 0.6, flat: false });
  for (let i = 0; i < 2; i += 1) {
    const rr = (0.15 + i * 0.055) * s;
    ctx.sphere(rr, mat, 0, -i * 0.075 * s, rr * 0.42, { parent: g, scale: [1.25, 0.26, 0.9], seg: 9, cast: false });
    ctx.sphere(rr * 0.82, edge, 0, -i * 0.075 * s - rr * 0.02, rr * 0.6, { parent: g, scale: [1.1, 0.1, 0.55], seg: 8, cast: false });
  }
  return g;
}

// ---- painted signs -----------------------------------------------------------

function makeSignTexture(text, sub, { bg = '#f1dfb2', fg = '#26324e', edge = '#8e4028' } = {}) {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    if (!g) return null;
    const rand = mulberry32(0x5191);
    g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
    // paper grain and a few brush streaks
    for (let i = 0; i < 240; i += 1) {
      g.fillStyle = `rgba(96,62,32,${(0.025 + rand() * 0.05).toFixed(3)})`;
      g.fillRect(rand() * 512, rand() * 256, 6 + rand() * 34, 1 + rand() * 2);
    }
    for (let i = 0; i < 10; i += 1) {
      g.fillStyle = `rgba(255,250,235,${(0.05 + rand() * 0.06).toFixed(3)})`;
      g.fillRect(rand() * 512, rand() * 256, 40 + rand() * 90, 3 + rand() * 5);
    }
    // hand-inked border and corner tacks
    g.strokeStyle = edge; g.lineWidth = 10; g.strokeRect(14, 14, 484, 228);
    g.lineWidth = 4; g.strokeRect(28, 28, 456, 200);
    g.fillStyle = edge;
    for (const [dx, dy] of [[28, 28], [484, 28], [28, 228], [484, 228]]) { g.beginPath(); g.arc(dx, dy, 7, 0, Math.PI * 2); g.fill(); }
    // title: shrink until it fits the board
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = sub ? 84 : 96;
    do { g.font = `600 ${size}px "Shantell Sans", cursive, serif`; size -= 4; } while (g.measureText(text).width > 430 && size > 28);
    g.fillText(text, 256, sub ? 104 : 128);
    if (sub) {
      g.fillStyle = edge; g.font = '700 34px "Shantell Sans", cursive, serif';
      g.fillText(sub, 256, 180);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  } catch {
    return null;
  }
}

/** Two-post painted board, facing +z before rotY. `y` is the foot height. */
export function signPost(life, opts) {
  const { ctx, m } = life;
  const { x, z, y = 0, rotY = 0, text, sub = '', w = 1.6, h = 0.72, postH = 1.62, parent } = opts;
  const g = ctx.group(`Painted sign: ${text}`, x, y, z, parent ?? ctx.root);
  g.userData.noBlocker = true;
  g.rotation.y = rotY;
  const post = opts.postMat ?? m.woodDark;
  for (const sx of [-w * 0.42, w * 0.42]) {
    ctx.box(0.11, postH, 0.11, post, sx, postH / 2, 0, { parent: g });
    ctx.cyl(0.09, 0.12, 0.09, post, sx, 0.045, 0, { parent: g, seg: 7 });
  }
  const cy = postH - h * 0.18;
  ctx.box(w + 0.14, h + 0.12, 0.09, m.woodDark, 0, cy, 0.03, { parent: g });
  ctx.box(w, h, 0.05, m.wood, 0, cy, 0.085, { parent: g, cast: false });
  const tex = makeSignTexture(text, sub, opts);
  if (tex) {
    const mat = new THREE.MeshStandardMaterial({
      name: 'Painted sign face', map: tex, roughness: 0.72, metalness: 0.02,
      emissive: 0x3a2812, emissiveIntensity: 0.22,
    });
    ctx.plane(w * 0.9, h * 0.78, mat, 0, cy, 0.115, { parent: g, cast: false });
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    ctx.sphere(0.03, m.brass, sx * (w / 2 - 0.06), cy + sy * (h / 2 - 0.05), 0.12, { parent: g, seg: 6, cast: false });
  }
  return g;
}

// ---- fingerposts: arrow-shaped trail boards on one post -------------------

function makeFingerTexture(text, { bg = '#ecd7a6', fg = '#26324e', edge = '#8e4028' } = {}) {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    if (!g) return null;
    const rand = mulberry32(0x7a11);
    g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 90; i += 1) {
      g.fillStyle = `rgba(96,62,32,${(0.03 + rand() * 0.05).toFixed(3)})`;
      g.fillRect(rand() * 512, rand() * 128, 8 + rand() * 40, 1 + rand() * 2);
    }
    for (let i = 0; i < 5; i += 1) {
      g.fillStyle = `rgba(255,250,235,${(0.05 + rand() * 0.06).toFixed(3)})`;
      g.fillRect(rand() * 512, rand() * 128, 50 + rand() * 80, 2 + rand() * 3);
    }
    g.strokeStyle = edge; g.lineWidth = 6; g.strokeRect(9, 9, 494, 110);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 58;
    do { g.font = `600 ${size}px "Shantell Sans", cursive, serif`; size -= 3; } while (g.measureText(text).width > 430 && size > 22);
    g.fillText(text, 256, 67);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  } catch {
    return null;
  }
}

/**
 * One post carrying painted arrow boards. `boards` is a list of
 * { text, dir, len?, h?, yaw?, tilt? }; `dir` is the side the arrow tip
 * points (1 right, -1 left). The board faces look toward +z before `rotY`,
 * the same convention as signPost. `y` is the foot height.
 */
export function fingerPost(life, opts) {
  const { ctx, m } = life;
  const { x, z, y = 0, rotY = 0, postH = 2.05, boards = [], parent } = opts;
  const label = boards.map((b) => b.text).join(' / ');
  const g = ctx.group(opts.name ?? `Trail post: ${label}`, x, y, z, parent ?? ctx.root);
  g.userData.noBlocker = true;
  g.rotation.y = rotY;
  const post = opts.postMat ?? m.woodDark;
  ctx.cyl(0.085, 0.11, postH, post, 0, postH / 2, 0, { parent: g, seg: 7 });
  ctx.sphere(0.115, m.brass, 0, postH + 0.03, 0, { parent: g, seg: 8, scale: [1, 0.7, 1] });
  ctx.cyl(0.17, 0.22, 0.09, m.stoneDark, 0, 0.045, 0, { parent: g, seg: 8 });
  boards.forEach((b, i) => {
    const len = b.len ?? 1.36, h = b.h ?? 0.28;
    const dir = b.dir === -1 ? -1 : 1;
    const cy = postH - 0.3 - i * 0.37;
    const bg = ctx.group('Arrow board', 0, cy, 0, g);
    bg.rotation.y = b.yaw ?? dir * 0.07;
    bg.rotation.z = b.tilt ?? (i % 2 ? -0.018 : 0.016);
    const tip = 0.24;
    const bodyEnd = dir * (len - tip);
    const shape = new THREE.Shape();
    shape.moveTo(0, -h / 2);
    shape.lineTo(bodyEnd, -h / 2);
    shape.lineTo(dir * len, 0);
    shape.lineTo(bodyEnd, h / 2);
    shape.lineTo(0, h / 2);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.055, bevelEnabled: false, curveSegments: 1 });
    const board = ctx.mesh(geo, m.wood, 0, 0, -0.028, { parent: bg });
    board.name = 'Arrow board plank';
    // Painted face on the plank only, stopping short of the arrow tip.
    const faceW = (len - tip) * 0.94;
    const tex = makeFingerTexture(b.text, b);
    if (tex) {
      const mat = new THREE.MeshStandardMaterial({
        name: 'Finger post face', map: tex, roughness: 0.75, metalness: 0.02,
        emissive: 0x3a2812, emissiveIntensity: 0.2,
      });
      ctx.plane(faceW, h * 0.78, mat, dir * (0.02 + faceW / 2), 0, 0.03, { parent: bg, cast: false });
    }
  });
  return g;
}

// ---- coast / ice helpers -----------------------------------------------------

/** A red-crested little penguin (body, belly, head, crest, beak, eyes, feet, flippers). */
export function penguin(life, parent, x, y, z, s = 1, rot = 0, opts = {}) {
  const { ctx, m } = life;
  const bodyMat = life.mat(opts.body ?? 0x27324e, { roughness: 0.8, flat: false, emissive: 0x0a0c14, emissiveIntensity: 0.3 });
  const belly = life.mat(opts.belly ?? 0xf2e6cc, { roughness: 0.7, flat: false });
  const crest = life.mat(opts.crest ?? 0xe64632, { roughness: 0.7, flat: true });
  const g = ctx.group(opts.name ?? 'Shore penguin', x, y, z, parent);
  g.rotation.y = rot;
  g.scale.setScalar(s);
  ctx.sphere(0.22, bodyMat, 0, 0.34, 0, { parent: g, scale: [0.82, 1.42, 0.78], seg: 9 });
  ctx.sphere(0.16, belly, 0, 0.28, 0.12, { parent: g, scale: [0.72, 1.08, 0.55], seg: 8, cast: false });
  ctx.sphere(0.155, bodyMat, 0, 0.63, 0.03, { parent: g, scale: [0.95, 0.95, 0.95], seg: 9 });
  ctx.cone(0.085, 0.22, crest, 0, 0.82, -0.02, { parent: g, rot: [0.24, 0, 0], seg: 6 });
  if (opts.crest2 !== false) ctx.cone(0.06, 0.16, crest, 0.06, 0.78, -0.05, { parent: g, rot: [0.2, 0, 0.25], seg: 6 });
  ctx.cone(0.055, 0.18, m.brass, 0, 0.6, 0.21, { parent: g, rot: [Math.PI / 2, 0, 0], seg: 6 });
  for (const sx of [-0.065, 0.065]) ctx.sphere(0.022, m.iron, sx, 0.68, 0.16, { parent: g, seg: 6, cast: false });
  for (const sx of [-0.09, 0.09]) ctx.box(0.08, 0.05, 0.14, crest, sx, 0.025, 0.08, { parent: g, cast: false });
  for (const sx of [-0.23, 0.23]) ctx.sphere(0.08, bodyMat, sx, 0.36, 0.02, { parent: g, scale: [0.4, 1.15, 0.7], seg: 7, cast: false });
  return g;
}

/** Five-armed starfish lying flat on the shore. */
export function starfish(life, parent, x, y, z, s = 1, color = 0xe06a4a, rot = 0) {
  const { ctx } = life;
  const mat = life.mat(color, { roughness: 0.7 });
  const dot = life.mat(0xffe4c0, { roughness: 0.6, flat: false });
  const g = ctx.group('Starfish', x, y, z, parent);
  g.rotation.y = rot;
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * TAU;
    ctx.box(0.07 * s, 0.035 * s, 0.34 * s, mat, Math.cos(a) * 0.14 * s, 0.02 * s, Math.sin(a) * 0.14 * s, { parent: g, rot: [0, -a + Math.PI / 2, 0], cast: false });
  }
  ctx.sphere(0.1 * s, mat, 0, 0.035 * s, 0, { parent: g, scale: [1, 0.35, 1], seg: 8, cast: false });
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * TAU + 0.3;
    ctx.sphere(0.022 * s, dot, Math.cos(a) * 0.1 * s, 0.06 * s, Math.sin(a) * 0.1 * s, { parent: g, seg: 5, cast: false });
  }
  return g;
}

/** A little sea anemone: a fleshy base ring and a crown of swaying tentacles. */
export function anemone(life, parent, x, y, z, s = 1, color = 0xd86a8a, tip = 0xffe0c8) {
  const { ctx } = life;
  const base = life.mat(color, { roughness: 0.7, flat: false });
  const tipMat = life.mat(tip, { roughness: 0.5, flat: false, emissive: tip, emissiveIntensity: 0.25 });
  const g = ctx.group('Anemone', x, y, z, parent);
  ctx.cyl(0.13 * s, 0.16 * s, 0.12 * s, base, 0, 0.06 * s, 0, { parent: g, seg: 9, cast: false });
  const arms = [];
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * TAU;
    const arm = ctx.group('Anemone arm', Math.cos(a) * 0.09 * s, 0.1 * s, Math.sin(a) * 0.09 * s, g);
    ctx.cyl(0.018 * s, 0.028 * s, 0.26 * s, base, 0, 0.13 * s, 0, { parent: arm, seg: 5, cast: false, rot: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35] });
    ctx.sphere(0.035 * s, tipMat, Math.cos(a) * 0.06 * s, 0.28 * s, Math.sin(a) * 0.06 * s, { parent: arm, seg: 6, cast: false });
    arms.push({ arm, ph: i * 0.9 });
  }
  life.animate((t) => { for (const it of arms) it.arm.rotation.z = Math.sin(t * 1.3 + it.ph) * 0.12; });
  return g;
}

/** A translucent ice crystal shard cluster. */
export function iceShard(life, parent, x, y, z, s = 1, rotY = 0, color = 0xb8f4dd) {
  const { ctx, m } = life;
  const mat = life.mat(color, { opacity: 0.78, flat: true, roughness: 0.25, emissive: 0x1a5a52, emissiveIntensity: 0.35 });
  const g = ctx.group('Ice shard', x, y, z, parent);
  g.rotation.y = rotY;
  ctx.cone(0.2 * s, 1.1 * s, mat, 0, 0.52 * s, 0, { parent: g, seg: 5, rot: [0.06, 0, 0.08], cast: false });
  ctx.cone(0.13 * s, 0.7 * s, mat, 0.2 * s, 0.32 * s, 0.05 * s, { parent: g, seg: 5, rot: [0.1, 0.6, 0.32], cast: false });
  ctx.cone(0.1 * s, 0.52 * s, m.snow, -0.16 * s, 0.24 * s, -0.04 * s, { parent: g, seg: 5, rot: [-0.06, 1.2, -0.32], cast: false });
  return g;
}

export { TAU };

// ---- local dressing builders ------------------------------------------------
// These mirror the small region-life helpers (glows, steam, flower beds,
// petal scatters, pebbles, drifters, butterflies, birds, reeds, puddles,
// grass fields) but take every random draw from `life.rand` at call time.
// The originals capture `ctx.rand` inside makeLife(), so calling them here
// would advance the district's shared random stream and shift company.js
// placement; these keep the rest of the build byte-identical.

let _blossomGeo = null;
function blossomGeo() {
  if (!_blossomGeo) _blossomGeo = new THREE.IcosahedronGeometry(0.075, 0);
  return _blossomGeo;
}

/** Blinking additive spores / fireflies around (x, z). */
export function glowMotes(life, x, z, opts = {}) {
  const { ctx } = life;
  const rand = life.rand;
  const count = Math.max(2, opts.count ?? 10);
  const parent = opts.parent ?? ctx.root;
  const material = new THREE.MeshBasicMaterial({ color: opts.color ?? 0xffe6a0, transparent: true, opacity: opts.opacity ?? 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const rx = opts.rx ?? 3, rz = opts.rz ?? 2.4, y0 = opts.y ?? 0.6, height = opts.height ?? 1.8;
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const s = (opts.size ?? 0.05) * (0.6 + rand() * 0.9);
    const mesh = new THREE.Mesh(blossomGeo(), material);
    mesh.scale.setScalar(s);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    list.push({ mesh, bx: x + (rand() - 0.5) * rx * 2, bz: z + (rand() - 0.5) * rz * 2, by: y0 + rand() * height, ph: rand() * TAU, sp: 0.25 + rand() * 0.5, s });
  }
  const step = (t) => {
    for (const p of list) {
      p.mesh.position.set(p.bx + Math.sin(t * p.sp + p.ph) * 0.55, p.by + Math.sin(t * p.sp * 1.7 + p.ph * 2) * 0.32, p.bz + Math.cos(t * p.sp * 0.8 + p.ph) * 0.5);
      const blink = 0.35 + 0.65 * Math.max(0, Math.sin(t * (0.9 + p.sp) + p.ph * 3));
      p.mesh.scale.setScalar(p.s * (0.6 + blink * 0.6));
    }
  };
  step(0);
  life.animate(step);
  return list;
}

/** Soft rising steam / mist puffs. */
export function steamPuffs(life, x, y, z, opts = {}) {
  const { ctx } = life;
  const rand = life.rand;
  const count = Math.max(1, opts.count ?? 5);
  const parent = opts.parent ?? ctx.root;
  const geo = new THREE.SphereGeometry(1, 8, 6);
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const pm = new THREE.MeshBasicMaterial({ color: opts.color ?? 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const mesh = new THREE.Mesh(geo, pm);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    list.push({ mesh, ph: i / count + rand() * 0.2, dx: (rand() - 0.5) * (opts.spread ?? 0.5), dz: (rand() - 0.5) * (opts.spread ?? 0.5), s: (opts.size ?? 0.3) * (0.7 + rand() * 0.6) });
  }
  const life0 = opts.life ?? 3.2, height = opts.height ?? 2.4;
  const step = (t) => {
    for (const p of list) {
      const k = ((t / life0 + p.ph) % 1 + 1) % 1;
      p.mesh.position.set(x + p.dx * k + Math.sin(t * 0.8 + p.ph * 9) * 0.12, y + k * height, z + p.dz * k);
      const s = p.s * (0.45 + k * 1.3);
      p.mesh.scale.set(s, s * 0.85, s);
      p.mesh.material.opacity = (opts.opacity ?? 0.2) * Math.sin(Math.PI * k);
    }
  };
  step(0);
  life.animate(step);
  return list;
}

/** A clustered flower bed (instanced stems + coloured blossom heads). */
export function bloomBed(life, x, z, radius, opts = {}) {
  const { ctx } = life;
  const rand = life.rand;
  const palette = (opts.palette ?? [0xffd9e2, 0xfff1a8, 0xffffff, 0xc8a6ff]).map((h) => new THREE.Color(h));
  const count = Math.max(2, opts.count ?? 10);
  const stemMat = life.mat(opts.stemColor ?? 0x4f7a44, { flat: false });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true, emissive: 0x1a1206, emissiveIntensity: 0.3 });
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.016, 1, 4).translate(0, 0.5, 0), stemMat, count);
  const heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), headMat, count);
  stems.castShadow = false;
  heads.castShadow = false;
  const dummy = new THREE.Object3D();
  const y0 = opts.y ?? 0;
  let n = 0;
  for (let i = 0; i < count; i += 1) {
    const a = rand() * TAU, r = Math.sqrt(rand()) * radius;
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * (opts.squash ?? 0.8);
    if (opts.exclude && opts.exclude(px, pz)) continue;
    const h = (opts.height ?? 0.26) * (0.65 + rand() * 0.7);
    dummy.position.set(px, y0, pz);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * TAU, (rand() - 0.5) * 0.3);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    stems.setMatrixAt(n, dummy.matrix);
    dummy.position.set(px, y0 + h + 0.02, pz);
    dummy.rotation.set(rand() * 2, rand() * TAU, rand() * 2);
    const hs = (opts.size ?? 0.9) * (0.7 + rand() * 0.7);
    dummy.scale.set(hs, hs * 0.7, hs);
    dummy.updateMatrix();
    heads.setMatrixAt(n, dummy.matrix);
    heads.setColorAt(n, palette[Math.floor(rand() * palette.length)]);
    n += 1;
  }
  stems.count = n;
  heads.count = n;
  stems.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  const g = opts.parent ?? ctx.root;
  g.add(stems);
  g.add(heads);
  return heads;
}

/** Flat fallen petals / leaves scattered around (x, z). */
export function leafLitter(life, x, z, radius, opts = {}) {
  const { ctx } = life;
  const rand = life.rand;
  const colors = (opts.colors ?? [0xf6b8c8, 0xffe0ea, 0xd98aa0]).map((h) => new THREE.Color(h));
  const count = Math.max(2, opts.count ?? 18);
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const inst = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 6), material, count);
  inst.castShadow = false;
  inst.receiveShadow = false;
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
  inst.count = n;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  (opts.parent ?? ctx.root).add(inst);
  return inst;
}

/** Little half-sunk pebbles. */
export function pebbleScatter(life, x, z, radius, opts = {}) {
  const { ctx } = life;
  const rand = life.rand;
  const count = opts.count ?? 6;
  const material = life.mat(opts.color ?? 0x8b8f96, { flat: true, roughness: 0.95 });
  const parent = opts.parent ?? ctx.root;
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const a = rand() * TAU, r = Math.sqrt(rand()) * radius;
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (opts.exclude && opts.exclude(px, pz)) continue;
    const s = (opts.size ?? 0.09) * (0.55 + rand() * 0.9);
    out.push(ctx.ico(s, material, px, (opts.y ?? 0) + s * 0.35, pz, { parent, scale: [1 + rand() * 0.5, 0.55 + rand() * 0.35, 0.8 + rand() * 0.4], rot: [rand() * 0.3, rand() * TAU, rand() * 0.3], cast: false }));
  }
  return out;
}

/** Slow wind-blown petals / seeds looping through a box. */
export function driftItems(life, opts = {}) {
  const { ctx } = life;
  const rand = life.rand;
  const box = opts.box ?? { minX: -18, maxX: 18, minZ: -2, maxZ: 11 };
  const count = Math.max(1, opts.count ?? 20);
  const colors = (opts.colors ?? [0xffd0dc, 0xfff0d0]).map((h) => new THREE.Color(h));
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, flatShading: true, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 0 });
  const geo = opts.kind === 'seed' ? new THREE.IcosahedronGeometry(0.075, 0) : new THREE.CircleGeometry(1, 6);
  const inst = new THREE.InstancedMesh(geo, material, count);
  inst.frustumCulled = false;
  inst.castShadow = false;
  const parts = [];
  for (let i = 0; i < count; i += 1) {
    const c = colors[Math.floor(rand() * colors.length)].clone();
    c.offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.1);
    inst.setColorAt(i, c);
    parts.push({ x: box.minX + rand() * (box.maxX - box.minX), z: box.minZ + rand() * (box.maxZ - box.minZ), y: (opts.y ?? 0.4) + rand() * (opts.height ?? 3.4), s: (opts.size ?? 0.07) * (0.6 + rand() * 0.9), sp: (opts.speed ?? 0.45) * (0.6 + rand() * 0.9), ph: rand() * TAU, rate: 0.5 + rand() * 0.9 });
  }
  inst.instanceColor.needsUpdate = true;
  (opts.parent ?? ctx.root).add(inst);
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
}

/** Two-winged flutterers that wander and shy away from Purl. */
export function flutter(life, opts = {}) {
  const { ctx } = life;
  const rand = life.rand;
  const box = opts.box ?? { minX: -12, maxX: 12, minZ: 2, maxZ: 9 };
  const count = Math.max(1, opts.count ?? 6);
  const y0 = opts.y ?? 1.1;
  const colors = opts.colors ?? [0xffd6e6, 0xfff0a0, 0xb9e6ff, 0xd3b4ff];
  const parent = opts.parent ?? ctx.root;
  const wingGeo = new THREE.PlaneGeometry(1, 1);
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const home = { x: box.minX + rand() * (box.maxX - box.minX), z: box.minZ + rand() * (box.maxZ - box.minZ) };
    const wingMat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: opts.opacity ?? 0.92, side: THREE.DoubleSide, depthWrite: false });
    const g = new THREE.Group();
    const s = (opts.scale ?? 1) * (0.7 + rand() * 0.6);
    const wl = new THREE.Mesh(wingGeo, wingMat); wl.scale.set(0.11 * s, 0.085 * s, 1);
    const wr = new THREE.Mesh(wingGeo, wingMat); wr.scale.set(0.11 * s, 0.085 * s, 1);
    const wlP = new THREE.Group(); wlP.add(wl); wl.position.x = -0.055 * s;
    const wrP = new THREE.Group(); wrP.add(wr); wr.position.x = 0.055 * s;
    g.add(wlP, wrP);
    g.position.set(home.x, y0 + rand() * 0.7, home.z);
    parent.add(g);
    list.push({ g, wlP, wrP, home, phase: rand() * TAU, sp: 0.35 + rand() * 0.4, rad: (opts.radius ?? 1.2) * (0.5 + rand() * 0.8), flap: 14 + rand() * 8 });
  }
  const root = ctx.root;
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
      if (d2 < 6.5) { const d = Math.sqrt(d2) || 1; tx = b.home.x + (dx / d) * 1.8; tz = b.home.z + (dz / d) * 1.8; lift = 0.9 * (1 - d / 2.6); }
      const prev = b.g.position;
      const nx = prev.x + (tx - prev.x) * Math.min(1, dt * 2.2 || 0.04);
      const nz = prev.z + (tz - prev.z) * Math.min(1, dt * 2.2 || 0.04);
      const ny = y0 + 0.32 + Math.sin(k * 2.1) * 0.22 + lift;
      if (Math.abs(nx - prev.x) + Math.abs(nz - prev.z) > 1e-5) b.g.rotation.y = Math.atan2(nx - prev.x, nz - prev.z);
      prev.set(nx, ny, nz);
      const flap = Math.sin(t * b.flap + b.phase) * 0.9 + 0.35;
      b.wlP.rotation.y = flap;
      b.wrP.rotation.y = -flap;
    }
  });
  return list;
}

/** Distant V-silhouette birds gliding across the backdrop. */
export function skyBirds(life, opts = {}) {
  const { ctx } = life;
  const rand = life.rand;
  const count = Math.max(1, opts.count ?? 3);
  const z = opts.z ?? -12;
  const y = opts.y ?? 6.5;
  const span = opts.span ?? 34;
  const matB = new THREE.MeshBasicMaterial({ color: opts.color ?? 0x1c2230, transparent: true, opacity: opts.opacity ?? 0.8, side: THREE.DoubleSide, depthWrite: false, fog: opts.fog ?? true });
  const parent = opts.parent ?? ctx.root;
  const wingGeo = new THREE.PlaneGeometry(1, 1);
  const birds = [];
  for (let i = 0; i < count; i += 1) {
    const g = new THREE.Group();
    const s = (opts.scale ?? 1) * (0.7 + rand() * 0.6);
    const wl = new THREE.Mesh(wingGeo, matB); wl.scale.set(0.34 * s, 0.09 * s, 1);
    const wr = new THREE.Mesh(wingGeo, matB); wr.scale.set(0.34 * s, 0.09 * s, 1);
    const lp = new THREE.Group(); lp.add(wl); wl.position.x = -0.17 * s;
    const rp = new THREE.Group(); rp.add(wr); wr.position.x = 0.17 * s;
    g.add(lp, rp);
    parent.add(g);
    birds.push({ g, lp, rp, ph: rand() * TAU, sp: (opts.speed ?? 1.1) * (0.7 + rand() * 0.6), x0: -span + rand() * span * 2, z: z + rand() * (opts.depth ?? 4), y: y + rand() * (opts.vary ?? 1.8), dir: rand() < 0.5 ? 1 : -1, flap: 5 + rand() * 3 });
  }
  life.animate((t) => {
    for (const b of birds) {
      const travel = (((t * b.sp * b.dir + b.x0 + span * 3) % (span * 2)) + span * 2) % (span * 2) - span;
      b.g.position.set(travel, b.y + Math.sin(t * 0.5 + b.ph) * 0.35, b.z);
      b.g.rotation.y = b.dir > 0 ? 0 : Math.PI;
      const f = Math.sin(t * b.flap + b.ph) * 0.55 + 0.15;
      b.lp.rotation.z = f;
      b.rp.rotation.z = -f;
    }
  });
  return birds;
}

/** Cattail / reed clump. */
export function reedClump(life, x, z, s = 1, opts = {}) {
  const { ctx, m } = life;
  const rand = life.rand;
  const y = opts.y ?? 0;
  const parent = opts.parent ?? ctx.root;
  const g = ctx.group('Reeds', x, y, z, parent);
  const count = opts.count ?? 5;
  const stemMat = life.mat(opts.stemColor ?? 0x6f8d4a, { flat: false });
  const headMat = life.mat(opts.headColor ?? 0x8a5a3a, { flat: false });
  const leafMats = [m.leaf, m.leafGold ?? m.leaf];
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
}

/** Shallow puddle: tinted water disc, glint rim and two expanding ripple rings. */
export function ripplePuddle(life, x, z, rx, rz, opts = {}) {
  const { ctx } = life;
  const rand = life.rand;
  const y = (opts.y ?? 0) + 0.02;
  const parent = opts.parent ?? ctx.root;
  const water = life.mat(opts.color ?? 0x8fd4d6, { opacity: opts.opacity ?? 0.55, flat: false, roughness: 0.18, metalness: 0.05, polygonOffset: true, depthWrite: false });
  const disc = life.disc(x, y, z, rx, rz, water, { parent });
  const rimMat = life.mat(0xdff6f0, { opacity: 0.36, flat: false, polygonOffset: true, depthWrite: false });
  const ringGeo = new THREE.TorusGeometry(1, 0.035, 5, 22);
  const rim = new THREE.Mesh(ringGeo, rimMat);
  rim.rotation.x = -Math.PI / 2;
  rim.scale.set(rx * 0.94, rz * 0.94, 1);
  rim.position.set(x, y + 0.004, z);
  rim.castShadow = false;
  rim.receiveShadow = false;
  parent.add(rim);
  if (opts.ripples !== false) {
    const rings = [];
    for (let i = 0; i < 2; i += 1) {
      const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, rm);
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
}

/** Clumped, feathered grass tufts (instanced) inside a rect. */
export function tuftField(life, rect, opts = {}) {
  const { ctx } = life;
  const rand = life.rand;
  const colors = (opts.colors ?? [0x5f8f4a, 0x7fae55, 0x4c7a52]).map((h) => new THREE.Color(h));
  const tufts = Math.max(1, opts.tufts ?? 26);
  const per = Math.max(2, opts.perTuft ?? 6);
  const total = tufts * per;
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const inst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.055, 1, 3).translate(0, 0.5, 0), material, total);
  inst.castShadow = false;
  inst.receiveShadow = false;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  let n = 0;
  const tuftR = opts.tuftRadius ?? 0.42;
  const feather = opts.feather ?? 0.7;
  const grown = { minX: rect.minX - feather, maxX: rect.maxX + feather, minZ: rect.minZ - feather, maxZ: rect.maxZ + feather };
  const edgeKeep = (x, z) => {
    const d = Math.min(x - rect.minX, rect.maxX - x, z - rect.minZ, rect.maxZ - z);
    return rand() < Math.max(0, Math.min(1, 0.5 + d / feather));
  };
  for (let i = 0; i < tufts; i += 1) {
    let c = null;
    for (let tries = 0; tries < 14 && !c; tries += 1) {
      const x = grown.minX + rand() * (grown.maxX - grown.minX);
      const z = grown.minZ + rand() * (grown.maxZ - grown.minZ);
      if (edgeKeep(x, z)) c = { x, z };
    }
    if (!c) continue;
    const th = (opts.height ?? 0.34) * (0.7 + rand() * 0.7);
    for (let j = 0; j < per && n < total; j += 1) {
      const a = rand() * TAU, r = Math.sqrt(rand()) * tuftR;
      dummy.position.set(c.x + Math.cos(a) * r, opts.y ?? 0, c.z + Math.sin(a) * r);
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
  (opts.parent ?? ctx.root).add(inst);
  return inst;
}
