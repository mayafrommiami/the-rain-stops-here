import * as THREE from 'three';
import { buildRegion } from '../render/region-kit.js';
import { REGION_WALK_AREAS } from '../render/open-world.js';
import {
  createPurl, createResident, createPainterlyMaterials, createPlant,
} from '../render/asset-kit.js';
import { FRAME_RATE } from '../content/world.js';
import { invariantAt } from '../sim/invariant.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------------------
// Film look: the valley's grey last light, not a bright studio lamp.
//
// The live world lights its districts through render/lighting.js: a rainy,
// cool-grey key, fuller mist, and a soft vignette/tint grade over the canvas.
// The film stage used to light its sets on its own with plain warm lamps, half
// the fog, and no grade at all, so every shot came out brighter and far more
// saturated than the game the film is cut from, and the edges of the frame
// stayed as bright as the middle. These values bring that look back inside
// the film renderer. The grade runs as a full-screen pass over a render
// target, so snapshots, the poster, the thumbnail and the real-time WebM
// capture all carry the same grey wash and vignette.
// ---------------------------------------------------------------------------
export const FILM_GRADE = Object.freeze({
  exposureScale: 0.98,        // day: a touch under the region's own exposure
  duskExposureScale: 0.82,    // dusk shots already dim; keep them moody
  fogScale: 0.86,             // fraction of the region's fog density (was half)
  duskFogScale: 1.0,
  hemi: 1.16,                 // damped from 1.5: the sets were over-lit
  duskHemi: 0.92,
  key: 2.15,                  // damped from 2.8
  duskKey: 1.62,
  rim: 0.95,                  // damped from 1.05
  duskRim: 1.2,
  ambient: 0.26,
  saturation: 0.84,           // day: pull the warm oversaturation back toward grey
  duskSaturation: 0.78,
  insertSaturation: 0.88,
  invariantSaturation: 0.88,
  tint: [0.96, 0.985, 1.02],  // cool grey wash the film sits in
  duskTint: [1.02, 0.99, 0.96],
  tintMix: 0.2,               // how far the remaining colour leans to that grey
  duskTintMix: 0.2,
  lift: 0.012,                // lifted blacks, like mist in the shadows
  vignette: 0.36,             // soft dark edge (the live canvas vignette)
  duskVignette: 0.42,
  insertVignette: 0.3,
  invariantVignette: 0.26,
});

/** Pure look-up of the light values the film uses for a region plan. */
export function filmEnvironment(env, plan = {}) {
  const g = FILM_GRADE;
  const dusk = plan?.light === 'dusk';
  return {
    exposure: (env?.exposure ?? 1.08) * (dusk ? g.duskExposureScale : g.exposureScale),
    fogDensity: Math.max(0.0035, (env?.fogDensity ?? 0.01) * (dusk ? g.duskFogScale : g.fogScale)),
    hemi: dusk ? g.duskHemi : g.hemi,
    key: dusk ? g.duskKey : g.key,
    rim: dusk ? g.duskRim : g.rim,
    ambient: g.ambient,
  };
}

/** Pure look-up of the grade uniforms for a plan. */
export function filmGradeFor(plan = {}) {
  const g = FILM_GRADE;
  const dusk = plan?.light === 'dusk';
  if (plan?.kind === 'invariant') {
    return { saturation: g.invariantSaturation, tint: g.tint, tintMix: g.tintMix, vignette: g.invariantVignette, lift: g.lift };
  }
  if (plan?.kind === 'insert') {
    return { saturation: g.insertSaturation, tint: g.tint, tintMix: g.tintMix, vignette: g.insertVignette, lift: g.lift };
  }
  return {
    saturation: dusk ? g.duskSaturation : g.saturation,
    tint: dusk ? g.duskTint : g.tint,
    tintMix: dusk ? g.duskTintMix : g.tintMix,
    vignette: dusk ? g.duskVignette : g.vignette,
    lift: g.lift,
  };
}

const GRADE_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// The scene is rendered into a linear render target (ACES tone-mapped). This
// pass decodes to sRGB, pulls saturation toward a cool grey, lifts the blacks
// a hair and sinks the corners into a soft vignette, then writes sRGB out.
const GRADE_FRAGMENT = `
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform float uSat;
uniform vec3 uTint;
uniform float uTintMix;
uniform float uVig;
uniform float uLift;
vec3 toSRGB(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
void main() {
  vec3 c = toSRGB(texture2D(tDiffuse, vUv).rgb);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = mix(c, vec3(l) * uTint, uTintMix);
  c = uLift + c * (1.0 - uLift);
  vec2 q = (vUv - vec2(0.5, 0.47)) * vec2(1.06, 1.0);
  float r = length(q);
  float v = smoothstep(0.34, 0.86, r);
  c *= 1.0 - uVig * v * v;
  c *= 1.0 - 0.1 * smoothstep(0.62, 1.0, abs(vUv.y - 0.5) * 2.0);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;

// The keeper cemetery's round-topped headstones were assembled from a tilted
// box and a separate cylinder cap whose yaw did not match the slab, with the
// carved line sitting flush against the face. Up close (the pipe and kettle
// shots put the cemetery right in the foreground) the two surfaces crossed in
// a jagged seam that shimmered as the camera drifted. The film stage repairs
// its own station instance after the build: each such stone becomes one clean
// extruded slab, the pointed caps are squared to their stone, and the carved
// lines are lifted off the face so nothing is coplanar. Matching is by
// geometry, so this is a no-op once the region kit builds clean stones.
export function repairKeeperCemetery(root) {
  if (!root) return 0;
  let group = null;
  root.traverse((o) => { if (!group && o.name === 'Keeper cemetery') group = o; });
  if (!group) return 0;
  const kids = [...group.children];
  const params = (o) => o?.geometry?.parameters || {};
  const isCap = (o) => o.isMesh && o.geometry?.type === 'CylinderGeometry'
    && Math.abs((params(o).height ?? 0) - 0.14) < 1e-4 && params(o).radialSegments === 12;
  const isStoneBox = (o) => o.isMesh && o.geometry?.type === 'BoxGeometry'
    && Math.abs((params(o).depth ?? 0) - 0.14) < 1e-4 && (params(o).height ?? 0) >= 0.55;
  const isCarvedLine = (o) => o.isMesh && o.geometry?.type === 'BoxGeometry'
    && Math.abs((params(o).height ?? 0) - 0.035) < 1e-4 && Math.abs((params(o).depth ?? 0) - 0.02) < 1e-4;
  const isConeCap = (o) => o.isMesh && o.geometry?.type === 'ConeGeometry'
    && params(o).radialSegments === 4 && Math.abs((params(o).height ?? 0) - 0.26) < 1e-4;
  const isToppledLine = (o) => o.isMesh && o.geometry?.type === 'BoxGeometry'
    && Math.abs((params(o).height ?? 0) - 0.03) < 1e-4 && Math.abs((params(o).depth ?? 0) - 0.02) < 1e-4;
  const used = new Set();
  const nearest = (from, test) => {
    let best = null; let bestD = 0.75;
    for (const o of kids) {
      if (used.has(o) || !test(o)) continue;
      const d = Math.hypot(o.position.x - from.position.x, o.position.z - from.position.z);
      if (d < bestD) { best = o; bestD = d; }
    }
    return best;
  };
  let rebuilt = 0;
  for (const cap of kids.filter(isCap)) {
    if (used.has(cap)) continue;
    const r = params(cap).radiusTop ?? params(cap).radiusBottom ?? 0.25;
    const box = nearest(cap, (o) => isStoneBox(o) && Math.abs(params(o).width - 2 * r) < 0.03);
    if (!box) continue;
    used.add(cap); used.add(box);
    const w = params(box).width; const h = params(box).height; const rad = w / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-rad, 0);
    shape.lineTo(rad, 0);
    shape.lineTo(rad, h);
    shape.absarc(0, h, rad, 0, Math.PI, false);
    shape.lineTo(-rad, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false, curveSegments: 10 });
    geo.translate(0, -h / 2, -0.07);
    const slab = new THREE.Mesh(geo, box.material);
    slab.name = 'Headstone slab';
    slab.position.copy(box.position);
    slab.quaternion.copy(box.quaternion);
    slab.scale.copy(box.scale);
    slab.castShadow = box.castShadow;
    slab.receiveShadow = box.receiveShadow;
    group.add(slab);
    const line = nearest(box, isCarvedLine);
    if (line) {
      used.add(line);
      const carved = new THREE.Mesh(line.geometry, line.material);
      carved.name = 'Carved line';
      carved.position.set(0, -h / 2 + h * 0.62, 0.07 + 0.0115);
      carved.castShadow = false;
      slab.add(carved);
      group.remove(line);
    }
    group.remove(box);
    group.remove(cap);
    rebuilt += 1;
  }
  // Pointed stones: square the pyramid cap to its slab instead of letting it
  // sit at a fixed 45° world yaw across a randomly turned stone.
  for (const cone of kids.filter(isConeCap)) {
    if (used.has(cone)) continue;
    const r = params(cone).radiusTop ?? params(cone).radiusBottom ?? 0.2;
    const box = nearest(cone, (o) => isStoneBox(o) && !used.has(o) && Math.abs(params(o).width * 0.34 - r) < 0.02);
    if (!box) continue;
    used.add(box);
    const h = params(box).height;
    cone.position.copy(box.position).add(new THREE.Vector3(0, h / 2 + 0.1, 0).applyQuaternion(box.quaternion));
    cone.quaternion.copy(box.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)));
  }
  // Pointed stones keep their slab; pull each carved strip square to its
  // stone and proud of the face, like the rebuilt ones.
  for (const line of kids.filter(isCarvedLine)) {
    if (used.has(line)) continue;
    const box = nearest(line, (o) => isStoneBox(o) && !used.has(o));
    if (!box) continue;
    used.add(box);
    const h = params(box).height;
    line.position.copy(box.position).add(new THREE.Vector3(0, h * 0.62 - h / 2, 0.0815).applyQuaternion(box.quaternion));
    line.quaternion.copy(box.quaternion);
  }
  // Toppled slabs: the thin carved strip sat exactly on the slab's top face.
  for (const line of kids.filter(isToppledLine)) {
    if (used.has(line)) continue;
    line.position.y += 0.012;
  }
  return rebuilt;
}

const SHOT_DEFAULTS = {
  wide: { cam: [11, 8.2, 17], look: [0, 1.2, 0], fov: 34 },
  medium: { cam: [5.0, 3.8, 7.6], look: [0, 0.95, 0], fov: 36 },
  close: { cam: [2.25, 1.85, 3.45], look: [0, 0.63, 0], fov: 39 },
  low: { cam: [-4.6, 2.7, 6.7], look: [0, 0.95, 0], fov: 35 },
  high: { cam: [7.2, 6.4, 11.5], look: [0, 0.9, 0], fov: 34 },
  reverse: { cam: [-5.3, 3.7, 7.9], look: [0.15, 0.9, 0], fov: 36 },
};

// One authored plan per film act. Every slot gets its own anchor, camera side,
// lens and performer staging; no act falls back to a previous motif by mistake.
const PLANS = {
  'cold-seam': { kind: 'insert', insert: 'seam', cam: [0, 0.06, 4.8], look: [0, -0.02, 0], fov: 31, drift: [0.14, -0.03, -0.42] },
  'bench-hand': {
    // Three-quarter view from the east: the kettle house now stands behind
    // the bench, so the old south-west camera was inside its walls.
    region: 'station', anchor: 'bench', cam: [-1.4, 2.35, 4.1], look: [0.6, 0.35, 0.1], fov: 35,
    purl: { at: [-3.55, 2.55], yaw: -1.25 }, drift: [-0.55, -0.1, -0.45],
  },
  'first-salute': {
    region: 'station', anchor: 'flag', cam: [4.4, 4.4, 8.7], look: [0.1, 0.68, 0], fov: 35,
    purl: { at: [-2.85, 2.72], yaw: 0.86 }, drift: [-0.8, -0.12, -1.0],
  },
  'eyes-rain': {
    region: 'station', anchor: 'flag', cam: [2.55, 2.05, 3.75], look: [-0.18, 0.55, 0], fov: 39,
    purl: { at: [-2.25, 2.55], yaw: 0.92 }, drift: [-0.18, -0.04, -0.34],
  },
  title: { kind: 'card', card: 'title' },
  'first-water': {
    region: 'station', anchor: 'plant', cam: [-0.85, 2.55, 4.25], look: [-0.25, 0.36, 0], fov: 35,
    purl: { at: [0.55, 4.02], yaw: -0.82, carrying: true }, drift: [0.28, -0.08, -0.36],
  },
  'pipe-weight': {
    region: 'station', anchor: 'kettle', cam: [-2.0, 6.8, 8.5], look: [-0.82, 0.46, 1.86], fov: 38,
    purl: { anchor: 'kettle', offset: [-2.55, 2.55], yaw: 0.5 },
    residents: [{ id: 'ilex', anchor: 'kettle', offset: [0.9, 1.2] }], drift: [0.6, -0.08, -0.45],
  },
  'kettle-bowl': {
    region: 'station', anchor: 'kettle', cam: [1.4, 5.6, 8.2], look: [-0.72, 0.42, 1.78], fov: 38,
    purl: { anchor: 'kettle', offset: [-2.15, 2.2], yaw: 0.45 },
    residents: [{ id: 'ilex', anchor: 'kettle', offset: [0.65, 1.45] }], drift: [-0.35, -0.05, -0.25],
  },
  'bell-room': {
    region: 'ward', anchor: 'bell', cam: [0.2, 5.5, 7.4], look: [1.15, 0.38, 0.55], fov: 39,
    purl: { anchor: 'bell', offset: [2.5, 1.05], yaw: -0.75 }, drift: [0.45, -0.06, -0.4],
  },
  'fen-stone': {
    region: 'ward', anchor: 'stones', cam: [-3.1, 2.9, 5.7], look: [0.1, 0.35, 0], fov: 37,
    purl: { anchor: 'stones', offset: [-1.55, 1.1], yaw: 0.6 },
    residents: [{ id: 'fen', anchor: 'stones', offset: [1.65, 0.55] }], drift: [0.45, -0.08, -0.4],
  },
  'home-accrues': {
    // High from the south-east over the terrace, clear of the kettle-house roof
    // and the lamp arm that used to cover half of this shot.
    region: 'station', lookAt: [0.6, 1.0, 3.9], cam: [5.2, 9.2, 14.2], fov: 34,
    purl: { at: [2.6, 4.1], yaw: 0.25 },
    residents: [
      // Fen and Rill stand on the terrace beside Purl; their old spots deep in
      // the starter beds fell off the right edge once the camera moved east.
      { id: 'ilex', at: [-5.2, 5.3] }, { id: 'fen', at: [3.6, 5.6] }, { id: 'rill', at: [4.7, 6.3] },
    ],
    drift: [1.0, -0.22, -1.2],
  },
  'herd-prints': {
    region: 'canopy', anchor: 'prints', cam: [-3.7, 3.3, 6.3], look: [0.25, 0.22, 0], fov: 37,
    purl: { anchor: 'prints', offset: [1.1, 1.55], yaw: -1.0 },
    residents: [{ id: 'rill', anchor: 'prints', offset: [-1.6, 1.65] }], drift: [0.4, -0.08, -0.45],
  },
  girder: {
    // North of the Refuge tent: the old camera sat beside its canvas roof,
    // which filled the lower-left corner of the frame.
    region: 'canopy', anchor: 'winch', cam: [-1.0, 7.2, 3.6], look: [0.15, 0.3, 0.9], fov: 38,
    purl: { anchor: 'winch', offset: [-1.2, 1.55], yaw: 0.75 },
    residents: [{ id: 'rill', anchor: 'winch', offset: [1.25, 1.25] }], drift: [0.7, -0.1, -0.55],
  },
  'migration-work': {
    region: 'canopy', anchor: 'winch', cam: [0.8, 7.6, 3.2], look: [-0.15, 0.25, 0.9], fov: 38,
    purl: { anchor: 'winch', offset: [1.1, 1.9], yaw: -0.65 },
    residents: [{ id: 'rill', anchor: 'winch', offset: [-1.55, 1.1] }], drift: [-0.85, -0.12, -0.65],
  },
  procession: {
    region: 'canopy', anchor: 'bridle', cam: [10.2, 7.0, 13.6], look: [0.2, 0.26, 0.7], fov: 35,
    purl: { anchor: 'bridle', offset: [2.8, 2.75], yaw: -0.55 },
    residents: [{ id: 'rill', anchor: 'bridle', offset: [4.4, 2.1] }], drift: [-1.1, -0.2, -1.4],
  },
  'flower-cutaway': {
    region: 'orchard', anchor: 'bloom', cam: [1.2, 4.6, 7.2], look: [1.2, 0.24, 0.55], fov: 38,
    residents: [{ id: 'sedge', anchor: 'bloom', offset: [2.35, 0.45] }], drift: [-0.22, -0.04, -0.3],
  },
  'flower-tests': {
    region: 'orchard', anchor: 'bench', cam: [1.0, 5.6, 6.2], look: [0.1, 0.7, 0.2], fov: 36,
    purl: { anchor: 'bench', offset: [-1.6, 0.6], yaw: 1.2 },
    residents: [{ id: 'sedge', anchor: 'bench', offset: [1.85, 0.55] }], drift: [0.45, -0.06, -0.38],
  },
  drawers: {
    region: 'orchard', anchor: 'drawers', cam: [-2.2, 4.6, 6.4], look: [-0.85, 0.28, 1.12], fov: 39,
    residents: [{ id: 'sedge', anchor: 'drawers', offset: [-1.55, 1.25] }], drift: [0.2, -0.05, -0.3],
  },
  'last-bell': {
    region: 'orchard', anchor: 'stand', cam: [0.5, 7.0, 8.2], look: [0.05, 0.12, 0.95], fov: 39,
    purl: { anchor: 'stand', offset: [-2.05, 1.3], yaw: 0.78 },
    residents: [{ id: 'sedge', anchor: 'stand', offset: [2.2, 0.6] }], drift: [-0.35, -0.05, -0.32],
  },
  'invariant-bird': { kind: 'invariant', excerpt: 'bird' },
  'invariant-laugh': { kind: 'invariant', excerpt: 'laugh' },
  'two-contact': {
    // From the open south-east side of the test bench, low enough to read the
    // two contacts on the bench top and both faces. Purl and Ilex stand side
    // by side in the clear; the old spot behind the kettle-house side put
    // Ilex into the wall shadow and left Purl alone in a top-down frame.
    region: 'station', anchor: 'benchTest', cam: [1.3, 4.4, 4.2], look: [-0.15, 0.35, 1.5], fov: 38,
    purl: { anchor: 'benchTest', offset: [0.5, 1.62], yaw: 1.0 },
    residents: [{ id: 'ilex', anchor: 'benchTest', offset: [1.9, 1.62], yaw: -0.9 }], drift: [0.42, -0.28, -0.28],
  },
  'far-shape': {
    // Close on the two far-gallery residents at Oru's colony, east of the
    // gallery's side screen. The old camera looked straight across the plain
    // screen panel, which filled the left of the frame; the pair now stands on
    // the open east half of the gallery with the camera east of the screen, so
    // the panel falls outside the lens (screen right edge at NDC x -1.07, even
    // at the widest drift and arc) and Oru's filaments hold the left half.
    region: 'engine', anchor: 'gallery', cam: [0.8, 1.6, 5.0], look: [2.6, -0.1, 0.7], fov: 30,
    residents: [{ id: 'oru', anchor: 'gallery', offset: [1.6, 0.9] }, { id: 'spindle', anchor: 'gallery', offset: [2.4, 1.0] }],
    drift: [-0.22, -0.03, -0.32],
  },
  'water-model': {
    region: 'engine', anchor: 'model', cam: [-2.0, 4.8, 7.5], look: [-0.9, 0.22, 1.05], fov: 38,
    purl: { anchor: 'model', offset: [-1.75, 1.65], yaw: 0.85 }, drift: [0.4, -0.06, -0.35],
  },
  levers: {
    region: 'engine', anchor: 'levers', cam: [2.2, 4.8, 8.0], look: [0.8, 0.30, 1.0], fov: 38,
    purl: { anchor: 'levers', offset: [1.5, 1.65], yaw: -0.72 }, drift: [-0.62, -0.08, -0.55],
  },
  wave: {
    // Wide enough to hold Purl at the basin and Oru and Spindle at the far
    // gallery together, which the old 34 degree lens cut off the right edge.
    // Purl stands a step north of the summit rail (at 5.8 the rail crossed her
    // body from this camera), and Oru stands in front of the side screen
    // instead of inside the far-gallery chair.
    region: 'engine', lookAt: [8.6, 1.2, 5.5], cam: [8.0, 9.6, 17.5], fov: 40,
    purl: { at: [5.9, 3.9], yaw: 0.4 },
    residents: [{ id: 'oru', at: [15.3, 6.15] }, { id: 'spindle', at: [14.4, 5.25] }],
    drift: [-1.3, -0.2, -1.45],
  },
  'wide-route': {
    // Same fix as home-accrues: from the south-east so no roof or lamp arm
    // covers the platform, with Purl in the open east of the station sign.
    region: 'station', lookAt: [0.2, 1.1, 3.8], cam: [6.5, 9.2, 15.8], fov: 34,
    purl: { at: [2.0, 3.9], yaw: 0.55 },
    residents: [{ id: 'ilex', at: [-5.2, 5.3] }, { id: 'spindle', at: [-3.5, 3.7] }],
    drift: [0.95, -0.18, -1.1],
  },
  'last-light': {
    region: 'station', lookAt: [-0.7, 1.35, 3.2], cam: [7.8, 5.9, 13.2], fov: 35, light: 'dusk',
    purl: { at: [-2.6, 2.9], yaw: 0.78 },
    // Fen stood at x 8.5, past the right edge of the lens; now on the platform
    // tiles between Purl and the starter beds, in clear view.
    residents: [{ id: 'ilex', at: [-5.2, 5.3] }, { id: 'fen', at: [1.0, 4.6] }],
    drift: [-0.85, -0.12, -1.0],
  },
  'last-gesture': {
    region: 'station', anchor: 'flag', cam: [3.4, 3.4, 7.6], look: [0.15, 0.55, -0.25], fov: 36, light: 'dusk',
    purl: { at: [-2.8, 2.78], yaw: 0.9 }, drift: [-0.68, -0.1, -0.8],
  },
  reply: {
    region: 'station', anchor: 'flag', cam: [-1.0, 3.8, 8.4], look: [0.65, 0.45, -0.8], fov: 35, light: 'dusk',
    purl: { at: [-2.8, 2.78], yaw: 0.9 }, drift: [0.85, -0.1, -0.9],
  },
  latch: {
    region: 'station', anchor: 'flag', cam: [2.45, 1.8, 3.35], look: [-0.1, 0.25, 0], fov: 39, light: 'dusk',
    purl: { at: [-2.72, 2.76], yaw: 0.9 }, drift: [-0.16, -0.03, -0.28],
  },
  home: {
    region: 'station', anchor: 'plant', cam: [-2.35, 2.45, 4.15], look: [0.2, 0.32, 0], fov: 36,
    purl: { at: [0.45, 4.05], yaw: -0.72 }, drift: [0.28, -0.05, -0.32],
  },
  credit: { kind: 'card', card: 'credit' },
  maker: { kind: 'card', card: 'maker' },
  subtitle: { kind: 'card', card: 'subtitle' },
  coda: { kind: 'dynamic' },
};

// Exposed for the film-stage tests: one authored plan per film act.
export const FILM_PLANS = PLANS;

function canvasTexture(draw, width = 1200, height = 675) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  draw(c.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function brushBackground(ctx, w, h, top = '#15223e', bottom = '#243955') {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  let seed = 4172;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = 0.03 + rnd() * 0.06;
    ctx.strokeStyle = ['#e64632', '#e2ac52', '#8fe0c0', '#f2dfbb'][i % 4];
    ctx.lineWidth = 2 + rnd() * 14;
    const x = rnd() * w, y = rnd() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + w * .12, y - 40 * rnd(), x + w * .26, y + 42 * rnd(), x + w * .42, y - 16 * rnd());
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const rgba = ctx.createRadialGradient(w * .42, h * .42, 30, w * .42, h * .42, w * .72);
  rgba.addColorStop(0, 'rgba(255,218,160,.10)'); rgba.addColorStop(1, 'rgba(3,8,20,.52)');
  ctx.fillStyle = rgba; ctx.fillRect(0, 0, w, h);
}

// Traces an uneven closed loop where an oval would be, so the painted flowers
// and their gaps never show compass-perfect circles. Seeded by `seed`.
function traceLumpyOval(ctx, rx, ry, seed = 1) {
  const n = 7;
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i * Math.PI * 2) / n + 0.4 * seed;
    const k = 1 + Math.sin(i * 2.3 + seed * 1.7) * 0.09;
    pts.push([Math.cos(a) * rx * k, Math.sin(a) * ry * k]);
  }
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1],
    );
  }
  ctx.closePath();
}

function drawStitchedFlower(ctx, x, y, s, missing = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#f0c56e';
  ctx.lineWidth = Math.max(1.5, s * .025);
  for (let i = 0; i < 6; i++) {
    if (missing && i === 4) continue;
    ctx.save(); ctx.rotate(i * Math.PI / 3);
    // A petal is two uneven curves from base to tip, not a turned oval.
    const w = s * (.18 + ((i * 37) % 5 - 2) * .011);
    ctx.beginPath();
    ctx.moveTo(0, -s * .10);
    ctx.bezierCurveTo(-w * 1.16, -s * .30, -w * 1.02, -s * .70, (i % 2 ? w * .12 : -w * .10), -s * .86);
    ctx.bezierCurveTo(w * 1.06, -s * .66, w * 1.18, -s * .28, 0, -s * .10);
    ctx.stroke();
    ctx.restore();
  }
  traceLumpyOval(ctx, s * .12, s * .115, 3);
  ctx.fillStyle = '#e64632'; ctx.fill(); ctx.stroke();
  if (missing) {
    ctx.fillStyle = 'rgba(12,18,35,.82)';
    ctx.save(); ctx.translate(s * .56, -s * .28); ctx.rotate(.5);
    traceLumpyOval(ctx, s * .12, s * .2, 5); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#e9bd63'; ctx.beginPath();
    ctx.moveTo(s * .72, s * .15); ctx.quadraticCurveTo(s * .98, s * .45, s * .83, s * .8); ctx.stroke();
  }
  ctx.restore();
}

function makeSeamTexture() {
  return canvasTexture((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#b8382c'); g.addColorStop(.55, '#dc4d3c'); g.addColorStop(1, '#8f2f2c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    let seed = 812;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 900; i++) {
      ctx.globalAlpha = .05 + rnd() * .1; ctx.fillStyle = i % 2 ? '#ffd19a' : '#541b26';
      ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 18, 1 + rnd() * 3);
    }
    ctx.globalAlpha = .34; ctx.strokeStyle = '#4e1822'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(0, h * .23); ctx.bezierCurveTo(w * .28, h * .34, w * .67, h * .15, w, h * .26); ctx.stroke();
    ctx.strokeStyle = '#f8d18a'; ctx.lineWidth = 4; ctx.setLineDash([10, 12]);
    ctx.beginPath(); ctx.moveTo(0, h * .23); ctx.bezierCurveTo(w * .28, h * .34, w * .67, h * .15, w, h * .26); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    drawStitchedFlower(ctx, w * .68, h * .58, Math.min(w, h) * .22, true);
  }, 1400, 788);
}

function makeTextCardTexture(kind, edit) {
  return canvasTexture((ctx, w, h) => {
    brushBackground(ctx, w, h, kind === 'title' ? '#14213d' : '#16233e', '#243752');
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e2ac52';
    ctx.font = '700 26px "Kalam", system-ui, sans-serif';
    ctx.letterSpacing = '6px';
    if (kind === 'title') {
      ctx.fillText('A LIVING FILM • THIRTY-SIX FIXED BREATHS', 96, 126);
      ctx.letterSpacing = '0px';
      ctx.fillStyle = '#f5e6c5';
      ctx.font = '400 192px \"Trattatello\", \"Palatino Linotype\", Georgia, serif';
      ctx.fillText('The Rain', 90, h - 264);
      ctx.fillText('Stops Here', 132, h - 106);
      ctx.fillStyle = '#e64632'; ctx.fillRect(104, h - 86, 430, 12);
      drawStitchedFlower(ctx, w - 170, 170, 96, true);
    } else if (kind === 'credit') {
      ctx.fillText('CREDIT', 96, 126);
      ctx.letterSpacing = '0px';
      ctx.fillStyle = '#f5e6c5';
      ctx.font = '400 94px \"Trattatello\", \"Palatino Linotype\", Georgia, serif';
      const line = edit.credit || 'An anonymous expedition.';
      wrapCanvasText(ctx, line, 96, 310, w - 192, 96);
      ctx.fillStyle = '#e2ac52'; ctx.fillRect(96, 515, 250, 8);
    } else if (kind === 'maker') {
      ctx.fillText('GAME & MAKER CREDIT', 96, 126);
      ctx.letterSpacing = '0px';
      ctx.fillStyle = '#f5e6c5';
      ctx.font = '400 108px \"Trattatello\", \"Palatino Linotype\", Georgia, serif';
      ctx.fillText('The Rain Stops Here', 92, 292);
      // 28px: the bundled hand-lettered face runs wider than the old sans and
      // wrapped the final word onto a line of its own.
      ctx.font = '500 28px "Kalam", system-ui, sans-serif';
      ctx.fillStyle = '#d5ded6';
      wrapCanvasText(ctx, 'Original procedural world, character, film imagery and score', 98, 370, w - 196, 40);
      ctx.fillText('Three.js 0.180.0 • MIT', 98, 456);
      ctx.fillText('Built with Star by FrontierRL', 98, 506);
      ctx.fillStyle = '#8fe0c0'; ctx.fillRect(98, 558, 210, 8);
    } else {
      ctx.fillText('ONE LOCAL EXPEDITION', 96, 126);
      ctx.letterSpacing = '0px';
      ctx.fillStyle = '#f5e6c5';
      ctx.font = '400 118px \"Trattatello\", \"Palatino Linotype\", Georgia, serif';
      ctx.fillText(edit.subtitle || 'What We Watered', 94, 304);
      ctx.fillStyle = '#e2ac52';
      ctx.fillRect(96, 350, 420, 8);
      ctx.font = '600 28px "Kalam", system-ui, sans-serif';
      ctx.fillText('THE LAST PLATFORM • 18:12', 98, 418);
      drawStitchedFlower(ctx, w - 148, h - 140, 68, true);
    }
    ctx.strokeStyle = 'rgba(242,223,187,.22)'; ctx.lineWidth = 2; ctx.strokeRect(36, 36, w - 72, h - 72);
  }, 1440, 810);
}

function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(/\s+/);
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y); y += lineHeight; line = word;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y);
  return y;
}

// Floor height for a film actor. A downward probe against the set finds the
// platform the actor really stands on: the Weather Engine's far gallery sits
// 0.45 m above its nominal surface and the summit platform 0.38 m above it,
// so actors placed at the flat surfaceY sank into those platforms. Transparent
// overlays (glows, puddles) are ignored and a platform only counts if it is
// within half a metre of the set's own surface.
let filmFloorRay = null;
export function filmFloorYAt(set, x, z, fallback = 0.2) {
  const group = set?.group;
  if (!group) return fallback;
  const ray = filmFloorRay || (filmFloorRay = new THREE.Raycaster());
  ray.near = 0;
  ray.far = Infinity;
  ray.set(new THREE.Vector3(x, fallback + 3.0, z), new THREE.Vector3(0, -1, 0));
  const cap = fallback + 0.55;
  let floor = null;
  for (const hit of ray.intersectObject(group, true)) {
    if (!hit.object.isMesh || !hit.object.material) continue;
    const mats = Array.isArray(hit.object.material) ? hit.object.material : [hit.object.material];
    if (mats.every((m) => m && m.transparent)) continue;
    if (hit.point.y > cap || hit.point.y < fallback - 0.5) continue;
    floor = floor === null ? hit.point.y : Math.max(floor, hit.point.y);
  }
  return floor === null ? fallback : floor;
}

export class FilmStage {
  constructor(canvas, edit, state, options = {}) {
    this.canvas = canvas;
    this.edit = edit;
    this.state = state;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1b2b49');
    this.scene.fog = new THREE.FogExp2('#758b90', 0.008);
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.06, 120);
    this.hemi = new THREE.HemisphereLight('#b5d2df', '#493a52', 1.6);
    this.key = new THREE.DirectionalLight('#ffd09b', 3.0);
    this.key.position.set(-7, 12, 8);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.camera.left = -20; this.key.shadow.camera.right = 20;
    this.key.shadow.camera.top = 18; this.key.shadow.camera.bottom = -12;
    this.key.shadow.camera.near = 1; this.key.shadow.camera.far = 55;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.04;
    this.key.target.position.set(0, 0, 2);
    this.scene.add(this.hemi, this.key, this.key.target);
    this.rim = new THREE.DirectionalLight('#79cadb', 1.15);
    this.rim.position.set(9, 7, -9);
    this.scene.add(this.rim);
    this.ambient = new THREE.AmbientLight('#8a7389', 0.3);
    this.scene.add(this.ambient);

    this.materials = createPainterlyMaterials({ seed: 441 });
    this.regionSets = new Map();
    for (const id of ['station', 'ward', 'canopy', 'orchard', 'engine']) {
      // Walk areas matter: the district life recipes keep tall props off the
      // lanes through life.inWalk(). Built without them the film sets kept
      // lane-blocking dressing the live world drops, which put foliage and
      // posts across the film cameras.
      const set = buildRegion(id, { quality: 'high', walkAreas: REGION_WALK_AREAS[id] });
      repairKeeperCemetery(set.group);
      set.group.visible = false;
      set.group.position.set(0, 0, 0);
      this.scene.add(set.group);
      this.regionSets.set(id, set);
    }

    // Grade pass (see FILM_GRADE): scene → linear render target → grey-wash
    // and vignette quad → canvas.
    this.gradeScene = null;
    this.gradeCamera = null;
    this.gradeMaterial = null;
    this.gradeUniforms = null;
    this.gradeTarget = null;

    this.cardRoot = new THREE.Group();
    this.cardRoot.visible = false;
    this.cardMaterial = new THREE.MeshBasicMaterial({ toneMapped: false });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 5.00625), this.cardMaterial);
    this.cardMesh = card;
    this.cardRoot.add(card);
    this.scene.add(this.cardRoot);

    this.insertRoot = new THREE.Group();
    this.insertRoot.visible = false;
    this.scene.add(this.insertRoot);
    const seamMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 2.48, 24, 10),
      new THREE.MeshStandardMaterial({
        map: makeSeamTexture(), roughness: .9, side: THREE.DoubleSide,
      }),
    );
    seamMesh.position.set(0, 0, 0);
    seamMesh.name = 'Red stitched flag seam';
    const baseSeam = seamMesh.geometry.attributes.position.array.slice();
    seamMesh.userData.base = baseSeam;
    this.insertRoot.add(seamMesh);
    this.seamMesh = seamMesh;
    const seamBack = new THREE.Mesh(new THREE.PlaneGeometry(12, 7), new THREE.MeshBasicMaterial({ color: '#1a263a' }));
    seamBack.position.z = -0.4;
    this.insertRoot.add(seamBack);

    this.invariantRoot = this.buildInvariantSet();
    this.invariantRoot.visible = false;
    this.scene.add(this.invariantRoot);

    this.purl = createPurl();
    this.purl.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.scene.add(this.purl);
    this.residents = new Map();
    for (const id of ['ilex', 'fen', 'sedge', 'spindle', 'rill', 'oru']) {
      const resident = createResident(id);
      resident.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      resident.visible = false;
      this.scene.add(resident);
      this.residents.set(id, resident);
    }
    this.activeKey = null;
    this.activePlan = null;
    this.activeSet = null;
    this.currentSlot = null;
    this.width = 1280;
    this.height = 720;
  }

  buildInvariantSet() {
    const root = new THREE.Group();
    const ivory = new THREE.MeshStandardMaterial({ color: '#e4dcc4', roughness: 0.82 });
    const celery = new THREE.MeshStandardMaterial({ color: '#9eaa82', roughness: 0.88 });
    const floorMat = new THREE.MeshStandardMaterial({ color: '#89827a', roughness: 0.75 });
    const wood = new THREE.MeshStandardMaterial({ color: '#684b3a', roughness: 0.82 });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#48342d', roughness: 0.86 });
    const add = (geo, mat, x, y, z, parent = root) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
      m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    add(new THREE.BoxGeometry(8.4, 0.18, 5.8), floorMat, 0, -0.09, 0);
    add(new THREE.BoxGeometry(8.4, 2.15, 0.16), celery, 0, 1.075, -2.9);
    add(new THREE.BoxGeometry(8.4, 2.15, 0.16), ivory, 0, 1.075, 2.9);
    add(new THREE.BoxGeometry(0.16, 2.15, 5.8), celery, -4.2, 1.075, 0);
    add(new THREE.BoxGeometry(0.16, 2.15, 5.8), celery, 4.2, 1.075, 0);
    add(new THREE.BoxGeometry(8.3, 1.02, 0.05), ivory, 0, 0.52, -2.79);
    add(new THREE.BoxGeometry(8.35, 0.045, 0.06), new THREE.MeshStandardMaterial({ color: '#6f4d38', roughness: 0.7 }), 0, 1.13, -2.78);
    add(new THREE.PlaneGeometry(5.8, 1.55), new THREE.MeshPhysicalMaterial({ color: '#b9dbe0', transparent: true, opacity: 0.16, roughness: 0.04, transmission: 0.3, depthWrite: false }), 0.2, 1.56, -2.72);
    for (const x of [-2.65, -1.2, 0.25, 1.7, 3.05]) add(new THREE.BoxGeometry(0.055, 1.65, 0.08), ivory, x, 1.58, -2.75);
    add(new THREE.BoxGeometry(5.9, 0.12, 0.46), ivory, 0.2, 0.82, -2.57);
    add(new THREE.CylinderGeometry(0.09, 0.068, 0.18, 18), new THREE.MeshStandardMaterial({ color: '#d5c09a', roughness: 0.88 }), 0.68, 0.97, -2.48);
    // City beyond the north glass.
    const cityGroup = new THREE.Group();
    for (let b = 0; b < 4; b++) {
      const bx = -3.35 + b * 2.15;
      for (let f = 0; f < 3; f++) {
        add(new THREE.BoxGeometry(1.65, 0.48, 0.08), new THREE.MeshStandardMaterial({ color: '#c9c1aa', roughness: 0.9 }), bx, 1.2 + f * 0.53, -4.0 - b * 0.12, cityGroup);
        for (let w = 0; w < 3; w++) add(new THREE.BoxGeometry(0.21, 0.2, 0.02), new THREE.MeshBasicMaterial({ color: '#f1ca78' }), bx - 0.5 + w * 0.5, 1.26 + f * 0.53, -3.94 - b * 0.12, cityGroup);
      }
    }
    add(new THREE.PlaneGeometry(18, 9), new THREE.MeshBasicMaterial({ color: '#a8c4cd' }), 0, 2.8, -6.2, cityGroup);
    const bus = new THREE.Group();
    add(new THREE.BoxGeometry(2.3, 0.5, 0.18), new THREE.MeshStandardMaterial({ color: '#4e8a5d', roughness: 0.6 }), 0, 0, 0, bus);
    add(new THREE.BoxGeometry(2.18, 0.24, 0.19), new THREE.MeshStandardMaterial({ color: '#d2a45f', roughness: 0.6 }), 0, 0.36, 0, bus);
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.28, 0.19, 0.02), new THREE.MeshBasicMaterial({ color: '#344951' }), -0.8 + i * 0.4, 0.33, 0.11, bus);
    bus.position.set(-7, 0.98, -3.25);
    cityGroup.add(bus);
    root.add(cityGroup);
    // Eleven chairs.
    const chair = (x, z, fallen = false) => {
      const c = new THREE.Group();
      add(new THREE.BoxGeometry(0.6, 0.08, 0.52), wood, 0, 0.45, 0, c);
      add(new THREE.BoxGeometry(0.6, 0.68, 0.07), fallen ? darkWood : wood, 0, 0.79, 0.26, c);
      for (const [lx, lz] of [[-0.24, -0.19], [0.24, -0.19], [-0.24, 0.2], [0.24, 0.2]]) add(new THREE.BoxGeometry(0.055, 0.45, 0.055), darkWood, lx, 0.225, lz, c);
      c.position.set(x, 0, z);
      if (fallen) { c.rotation.z = Math.PI / 2; c.rotation.y = 0.35; c.position.set(-2.4, 0.38, -0.42); }
      root.add(c);
      return c;
    };
    [-2.9, -1.8, -0.7, 0.4, 1.5, 2.6].forEach((x) => chair(x, 1.45));
    [0.2, 1.1, 2.0, 2.9].forEach((x) => chair(x, -0.68));
    chair(0, 0, true);
    // Yellow raincoat, clock, window display, bird, bus, dust and drop.
    const coat = new THREE.MeshStandardMaterial({ color: '#d9bd51', roughness: 0.82, side: THREE.DoubleSide });
    add(new THREE.BoxGeometry(0.48, 0.65, 0.22), coat, 0.4, 0.9, 1.63);
    const sleeve = add(new THREE.BoxGeometry(0.18, 0.44, 0.14), coat, 0.69, 0.84, 1.58);
    add(new THREE.CircleGeometry(0.38, 36), new THREE.MeshStandardMaterial({ color: '#f1e6c9', roughness: 0.76 }), 4.07, 1.62, -0.6).rotation.y = Math.PI / 2;
    add(new THREE.TorusGeometry(0.39, 0.04, 8, 36), darkWood, 4.08, 1.62, -0.6).rotation.y = Math.PI / 2;
    const secondHand = add(new THREE.BoxGeometry(0.025, 0.33, 0.02), new THREE.MeshBasicMaterial({ color: '#9f3e34' }), 4.02, 1.62, -0.6);
    secondHand.geometry.translate(0, 0.15, 0);
    const minuteHand = add(new THREE.BoxGeometry(0.03, 0.26, 0.025), new THREE.MeshBasicMaterial({ color: '#27353d' }), 4.0, 1.62, -0.6);
    minuteHand.geometry.translate(0, 0.1, 0);
    const bird = new THREE.Group();
    const brown = new THREE.MeshStandardMaterial({ color: '#77523d', roughness: 0.85 });
    add(new THREE.SphereGeometry(0.11, 14, 10), brown, 0, 0, 0, bird).scale.set(1.35, 0.95, 0.8);
    add(new THREE.SphereGeometry(0.075, 12, 9), brown, 0.13, 0.08, 0, bird);
    const beak = add(new THREE.ConeGeometry(0.025, 0.09, 7), new THREE.MeshStandardMaterial({ color: '#c49b56' }), 0.23, 0.08, 0, bird); beak.rotation.z = -Math.PI / 2;
    add(new THREE.BoxGeometry(0.18, 0.035, 0.06), brown, -0.17, 0.01, 0, bird);
    bird.position.set(1.05, 0.92, -2.46);
    root.add(bird);
    const drop = add(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshPhysicalMaterial({ color: '#cde8ed', roughness: 0.04, transparent: true, opacity: 0.82 }), -1.45, 0.95, -2.48);
    const dust = new THREE.Group();
    for (let i = 0; i < 20; i++) add(new THREE.SphereGeometry(0.012, 5, 4), new THREE.MeshBasicMaterial({ color: '#ffe8b0', transparent: true, opacity: 0.7 }), 0.4 + Math.sin(i * 2.4) * 0.7, 1.15 + (i % 7) * 0.1, -1.1 + Math.cos(i * 1.7) * 0.55, dust);
    root.add(dust);
    const sun = new THREE.DirectionalLight('#ffe0a3', 1.85);
    sun.position.set(-5, 6, -4); sun.target.position.set(0.8, 0.6, 0.3);
    root.add(sun, sun.target);
    root.add(new THREE.HemisphereLight('#d6ddc4', '#6c6863', 1.05));
    root.userData.parts = { bird, bus, secondHand, minuteHand, drop, sleeve, dust, cityGroup };
    return root;
  }

  resize(width = window.innerWidth, height = window.innerHeight) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    if (this.activePlan?.kind === 'card') this.frameCardView();
  }

  // Fit the whole 1440x810 title / credit / maker card inside any frame.
  // The old fixed 8.25 m camera with a 32 degree lens cropped the left and
  // right of every card (and a sliver of the top and bottom) at 16:10 and
  // 16:9, cutting the first letters off the title. Fit by width and height
  // with a small breathing margin; portrait frames shrink the card to fit.
  frameCardView() {
    const aspect = Math.max(0.25, this.camera.aspect || 16 / 9);
    const fov = 36;
    const half = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const planeW = 8.9;
    const planeH = 5.00625;
    const dist = Math.max((planeH / 2) / half, (planeW / 2) / (half * aspect)) + 0.6;
    this.camera.fov = fov;
    this.camera.position.set(0, 0, dist);
    this.camera.near = 0.06;
    this.camera.far = Math.max(120, dist + 12);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.camera.userData.fixed = true;
  }

  slotAt(time) {
    return this.edit.slots.find((s) => time >= s.start && time < s.end) || this.edit.slots[this.edit.slots.length - 1];
  }

  resolvePlan(slot) {
    const act = slot.act;
    if (act === 'coda') {
      const coda = slot.evidence?.coda || 'plant';
      if (coda === 'answered') {
        return {
          region: 'engine', anchor: 'gallery', shot: 'medium', cam: [-3.0, 3.1, 6.2], look: [0.35, 0.34, 0],
          fov: 36, residents: [{ id: 'oru', anchor: 'gallery', offset: [-0.85, 0.85] }], drift: [0.45, -0.08, -0.5],
        };
      }
      if (coda === 'company') {
        return {
          region: 'station', lookAt: [0.2, 1.1, 4.0], cam: [4.6, 8.8, 14.6], fov: 34, light: 'dusk',
          purl: { at: [-3.2, 3.0], yaw: 0.7 },
          residents: [{ id: 'ilex', at: [-5.2, 5.3] }, { id: 'fen', at: [7.2, 4.9] }], drift: [0.8, -0.14, -0.9],
        };
      }
      return {
        region: 'station', anchor: 'plant', cam: [-2.1, 2.35, 4.2], look: [0.15, 0.3, 0], fov: 36,
        drift: [0.3, -0.06, -0.4],
      };
    }
    return PLANS[act] || {
      region: 'station', anchor: 'flag', shot: 'medium', purl: { at: [-2.8, 2.7], yaw: 0.8 },
    };
  }

  regionAnchor(set, name, fallback = [0, 1, 4]) {
    const a = set.anchors?.[name];
    return a?.position ? a.position.clone() : new THREE.Vector3(...fallback);
  }

  applyEnvironment(set, plan) {
    const env = set.environment;
    const dusk = plan.light === 'dusk';
    const look = filmEnvironment(env, plan);
    this.scene.background.set(dusk ? '#18243f' : env.background);
    this.scene.fog.color.set(dusk ? '#52667f' : env.fogColor);
    this.scene.fog.density = look.fogDensity;
    this.renderer.toneMappingExposure = look.exposure;
    this.hemi.color.set(dusk ? '#91a3cf' : env.hemiSky);
    this.hemi.groundColor.set(dusk ? '#37293f' : env.hemiGround);
    this.hemi.intensity = look.hemi;
    this.key.color.set(dusk ? '#ffb877' : env.sunColor);
    this.key.intensity = look.key;
    this.rim.color.set(dusk ? '#7e8fd2' : '#7acbd8');
    this.rim.intensity = look.rim;
    this.ambient.intensity = look.ambient;
    this.setGrade(plan);
  }

  // ---- in-engine grade pass ------------------------------------------------

  ensureGrade() {
    if (this.gradeScene) return;
    this.gradeScene = new THREE.Scene();
    this.gradeCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.gradeUniforms = {
      tDiffuse: { value: null },
      uSat: { value: FILM_GRADE.saturation },
      uTint: { value: new THREE.Vector3(...FILM_GRADE.tint) },
      uTintMix: { value: FILM_GRADE.tintMix },
      uVig: { value: FILM_GRADE.vignette },
      uLift: { value: FILM_GRADE.lift },
    };
    this.gradeMaterial = new THREE.ShaderMaterial({
      uniforms: this.gradeUniforms,
      vertexShader: GRADE_VERTEX,
      fragmentShader: GRADE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.gradeMaterial.toneMapped = false;
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.gradeMaterial);
    quad.frustumCulled = false;
    this.gradeScene.add(quad);
  }

  setGrade(plan) {
    this.ensureGrade();
    const look = filmGradeFor(plan);
    const u = this.gradeUniforms;
    u.uSat.value = look.saturation;
    u.uTint.value.set(...look.tint);
    u.uTintMix.value = look.tintMix;
    u.uVig.value = look.vignette;
    u.uLift.value = look.lift;
  }

  gradeRenderTarget() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(1, Math.floor(size.x));
    const h = Math.max(1, Math.floor(size.y));
    if (!this.gradeTarget) {
      this.gradeTarget = new THREE.WebGLRenderTarget(w, h, { samples: 4, depthBuffer: true, stencilBuffer: false });
      this.gradeTarget.texture.minFilter = THREE.LinearFilter;
      this.gradeTarget.texture.magFilter = THREE.LinearFilter;
    } else if (this.gradeTarget.width !== w || this.gradeTarget.height !== h) {
      this.gradeTarget.setSize(w, h);
    }
    return this.gradeTarget;
  }

  /** Draw one frame: cards go straight to the canvas, every 3D shot is
   *  rendered into the grade target and finished by the grey-wash quad. */
  renderPlan(plan) {
    if (plan?.kind === 'card') {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const target = this.gradeRenderTarget();
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.gradeUniforms.tDiffuse.value = target.texture;
    this.renderer.render(this.gradeScene, this.gradeCamera);
  }

  floorYAt(set, x, z) {
    const key = `${set?.group?.name || ''}:${x.toFixed(2)}:${z.toFixed(2)}`;
    const cache = this._floorCache || (this._floorCache = new Map());
    if (!cache.has(key)) cache.set(key, filmFloorYAt(set, x, z, set?.surfaceY ?? 0.2));
    return cache.get(key);
  }

  actorPosition(set, target, probeFloor = false) {
    if (!target) return new THREE.Vector3(0, set.surfaceY ?? 0, 4);
    let x, z;
    if (target.at) { [x, z] = target.at; }
    else {
      const base = this.regionAnchor(set, target.anchor || 'flag');
      const off = target.offset || [0, 0];
      x = base.x + off[0]; z = base.z + off[1];
    }
    const floor = probeFloor ? this.floorYAt(set, x, z) : (set.surfaceY ?? 0.2);
    return new THREE.Vector3(x, floor + 0.025, z);
  }

  placeActors(set, plan) {
    for (const resident of this.residents.values()) resident.visible = false;
    // Raised platforms (the Weather Engine's far gallery and summit) need the
    // real floor under each actor, not the set's flat nominal surface.
    const probeFloor = plan.region === 'engine';
    if (plan.purl) {
      const p = this.actorPosition(set, plan.purl, probeFloor);
      this.purl.visible = true;
      this.purl.position.copy(p);
      this.purl.rotation.y = plan.purl.yaw || 0;
      this.purl.userData.setCarrying?.(Boolean(plan.purl.carrying));
      this.purl.userData.setFlagVisible?.(true);
      this.purl.userData.animate?.(0, 0, false);
    } else this.purl.visible = false;
    for (const item of plan.residents || []) {
      const resident = this.residents.get(item.id);
      if (!resident) continue;
      resident.visible = true;
      resident.position.copy(this.actorPosition(set, item, probeFloor));
      resident.rotation.y = item.yaw ?? 0.3;
      resident.userData.animate?.(0);
    }
  }

  activate(slot) {
    const plan = this.resolvePlan(slot);
    const key = `${slot.id}:${plan.kind || 'region'}:${plan.region || ''}:${plan.anchor || ''}:${plan.card || ''}:${plan.insert || ''}:${plan.excerpt || ''}:${plan.light || ''}`;
    if (key === this.activeKey) return { plan, key };
    this.activeKey = key;
    this.activePlan = plan;
    for (const set of this.regionSets.values()) set.group.visible = false;
    for (const resident of this.residents.values()) resident.visible = false;
    this.purl.visible = false;
    this.cardRoot.visible = false;
    this.insertRoot.visible = false;
    this.invariantRoot.visible = false;
    if (plan.kind === 'card') {
      this.cardRoot.visible = true;
      const tex = makeTextCardTexture(plan.card, this.edit);
      if (this.cardMaterial.map) this.cardMaterial.map.dispose();
      this.cardMaterial.map = tex;
      this.cardMaterial.needsUpdate = true;
      this.scene.background.set('#14213d');
      this.scene.fog.density = 0.002;
      this.frameCardView();
    } else if (plan.kind === 'insert') {
      this.insertRoot.visible = true;
      this.seamMesh.visible = plan.insert === 'seam';
      this.scene.background.set('#172033');
      this.scene.fog.density = 0.003;
      this.renderer.toneMappingExposure = 0.96;
      this.hemi.color.set('#b9c6d7'); this.hemi.groundColor.set('#302a3b'); this.hemi.intensity = 1.15;
      this.key.color.set('#ffd3a0'); this.key.intensity = 2.1;
      this.rim.intensity = 0.5; this.ambient.intensity = 0.2;
      // Every slot sets all its own colours so an insert never inherits a district tint.
      this.scene.fog.color.set('#758b90');
      this.rim.color.set('#79cadb');
      this.ambient.color.set('#8a7389');
      this.camera.userData.fixed = false;
      this.setGrade(plan);
    } else if (plan.kind === 'invariant') {
      this.invariantRoot.visible = true;
      this.scene.background.set('#9b9f91');
      this.scene.fog.density = 0.004;
      this.renderer.toneMappingExposure = 1.0;
      this.camera.userData.fixed = false;
      this.key.intensity = 0.4; this.hemi.intensity = 0.75; this.rim.intensity = 0.2; this.ambient.intensity = 0.24;
      // Neutral side-room colours (the set's own sun and hemisphere), never the previous shot's.
      this.scene.fog.color.set('#9b9f91');
      this.hemi.color.set('#d6ddc4'); this.hemi.groundColor.set('#6c6863');
      this.key.color.set('#ffe0a3');
      this.rim.color.set('#79cadb');
      this.ambient.color.set('#8a7389');
      this.setGrade(plan);
    } else {
      const set = this.regionSets.get(plan.region) || this.regionSets.get('station');
      this.activeSet = set;
      set.group.visible = true;
      this.applyEnvironment(set, plan);
      this.placeActors(set, plan);
      this.camera.userData.fixed = false;
    }
    return { plan, key };
  }

  setCameraForPlan(plan, set, time, u) {
    if (plan.kind === 'card') return;
    if (plan.kind === 'invariant') {
      const k = smooth(0, 1, u);
      const bird = plan.excerpt === 'bird';
      // Stay inside the open dollhouse. An exterior high camera puts the
      // near wall across the lower half of the frame and buries the small
      // bird, cup and clock movements that these two excerpts exist to show.
      // Close on the windowsill: the bird lands beside the paper cup at 26.4s
      // and hops at 31s; at 37.8s it tilts its head to listen. The old wide
      // lens was mostly blank plaster wall with a thumbnail-sized bird.
      const p0 = bird ? [0.62, 1.3, -0.95] : [0.12, 1.24, -1.05];
      const p1 = bird ? [0.88, 1.24, -1.22] : [0.32, 1.18, -1.24];
      const l0 = bird ? [0.92, 0.97, -2.46] : [0.96, 0.955, -2.46];
      const l1 = bird ? [0.8, 0.97, -2.46] : [0.98, 0.955, -2.46];
      this.camera.position.set(lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k), lerp(p0[2], p1[2], k));
      this.camera.lookAt(lerp(l0[0], l1[0], k), lerp(l0[1], l1[1], k), lerp(l0[2], l1[2], k));
      this.camera.fov = 36;
      this.camera.updateProjectionMatrix();
      this.resetShadowFrustum();
      return;
    }
    const anchor = set ? this.regionAnchor(set, plan.anchor || 'flag', plan.lookAt || [0, 1, 4]) : new THREE.Vector3(0, 0, 0);
    const baseLook = plan.kind === 'insert'
      ? new THREE.Vector3(...(plan.look || [0, 0, 0]))
      : plan.anchor
        ? anchor.clone().add(new THREE.Vector3(...(plan.look || SHOT_DEFAULTS[plan.shot || 'medium'].look)))
        : new THREE.Vector3(...(plan.lookAt || [0, 1, 2]));
    const baseCam = plan.kind === 'insert'
      ? new THREE.Vector3(...(plan.cam || [0, 0, 5]))
      : plan.anchor
        ? anchor.clone().add(new THREE.Vector3(...(plan.cam || SHOT_DEFAULTS[plan.shot || 'medium'].cam)))
        : new THREE.Vector3(...(plan.cam || [5, 4, 8]));
    const drift = plan.drift || (plan.kind === 'insert' ? [0.15, -0.02, -0.35] : [0.45, -0.08, -0.45]);
    const k = smooth(0, 1, u);
    const arc = Math.sin(time * 0.14) * (this.state.settings.reducedMotion ? 0.03 : 0.16);
    this.camera.position.set(
      baseCam.x + drift[0] * k + arc,
      baseCam.y + drift[1] * k,
      baseCam.z + drift[2] * k,
    );
    this.camera.lookAt(baseLook.x, baseLook.y, baseLook.z);
    this.camera.fov = plan.fov || SHOT_DEFAULTS[plan.shot || 'medium'].fov || 36;
    this.camera.updateProjectionMatrix();
    if (plan.kind === 'insert') this.resetShadowFrustum();
    else this.frameShadowForCamera(baseLook);
  }

  // The live rig moves the key light's shadow target along with the keeper.
  // The film camera roams the whole station instead, and the constructor's
  // fixed 40 x 30 m shadow box around the middle of the platform stopped
  // short of the keeper cemetery: the stepping stones by the gate sat right
  // on the shadow map's bottom clip edge (acne stripes across their tops)
  // and the headstones, fence and bushes out there cast no shadows at all.
  // Fit the shadow frustum to the ground footprint of the current camera, in
  // the light's own basis, so every framed area gets full shadows the way
  // the live game does.
  frameShadowForCamera(lookPoint) {
    const cam = this.camera;
    const key = this.key;
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    const groundY = 0.3;
    const pts = [];
    const p = new THREE.Vector3();
    for (const [nx, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 0.6]]) {
      p.set(nx, ny, 0.999).unproject(cam);
      const dir = p.sub(cam.position);
      if (dir.y >= -0.03) continue;
      const t = (groundY - cam.position.y) / dir.y;
      if (t > 0 && t < 160) pts.push(cam.position.clone().addScaledVector(dir, t));
    }
    if (pts.length < 3) { this.resetShadowFrustum(); return; }
    // A grazing camera can see scores of metres of ground (the top rays of a
    // low shot run out to the horizon). Cap the footprint at 44 m square
    // around the point the shot is actually looking at, so the box follows
    // the subject instead of being dragged off by far horizon samples.
    const cap = 44;
    const centre = lookPoint ? { x: lookPoint.x, z: lookPoint.z } : null;
    if (!centre) {
      centre.x = 0; centre.z = 0;
      for (const q of pts) { centre.x += q.x; centre.z += q.z; }
      centre.x /= pts.length; centre.z /= pts.length;
    }
    const fit = pts.map((q) => new THREE.Vector3(
      clamp(q.x, centre.x - cap / 2, centre.x + cap / 2), q.y, clamp(q.z, centre.z - cap / 2, centre.z + cap / 2),
    ));
    // Fit to the bounding box of the (capped) ground footprint.
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const q of fit) {
      minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
      minZ = Math.min(minZ, q.z); maxZ = Math.max(maxZ, q.z);
    }
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const offset = new THREE.Vector3(-7, 12, 6); // target up to light: the constructor's direction
    key.target.position.set(cx, 0, cz);
    key.position.copy(key.target.position).add(offset);
    key.target.updateMatrixWorld();
    key.updateMatrixWorld(true);
    const look = new THREE.Matrix4().lookAt(key.position, key.target.position, new THREE.Vector3(0, 1, 0));
    const inv = look.clone().invert();
    let lx0 = Infinity, lx1 = -Infinity, ly0 = Infinity, ly1 = -Infinity;
    const v = new THREE.Vector3();
    for (const q of fit) {
      v.copy(q).sub(key.position).applyMatrix4(inv);
      lx0 = Math.min(lx0, v.x); lx1 = Math.max(lx1, v.x);
      ly0 = Math.min(ly0, v.y); ly1 = Math.max(ly1, v.y);
    }
    // Slide the light (and its target) so the footprint is centred on the
    // shadow camera's axis, in the light's right/up basis.
    const right = new THREE.Vector3().setFromMatrixColumn(look, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(look, 1);
    key.target.position.addScaledVector(right, (lx0 + lx1) / 2).addScaledVector(up, (ly0 + ly1) / 2);
    key.position.copy(key.target.position).add(offset);
    key.target.updateMatrixWorld();
    key.updateMatrixWorld(true);
    const halfX = Math.max(9, (lx1 - lx0) / 2 + 2.5);
    const halfY = Math.max(9, (ly1 - ly0) / 2 + 2.5);
    const sc = key.shadow.camera;
    sc.left = -halfX; sc.right = halfX; sc.top = halfY; sc.bottom = -halfY;
    sc.near = 1; sc.far = 70;
    sc.updateProjectionMatrix();
  }

  // The constructor's original shadow box, used for the invariant dollhouse
  // and the insert shots (and as the fallback when a view has no ground).
  resetShadowFrustum() {
    const key = this.key;
    key.position.set(-7, 12, 8);
    key.target.position.set(0, 0, 2);
    key.target.updateMatrixWorld();
    key.updateMatrixWorld(true);
    const sc = key.shadow.camera;
    sc.left = -20; sc.right = 20; sc.top = 18; sc.bottom = -12; sc.near = 1; sc.far = 55;
    sc.updateProjectionMatrix();
  }

  animateSet(set, time, dt, u) {
    if (!set) return;
    set.update(time, dt, this.state);
    if (this.purl.visible) this.purl.userData.animate?.(time, 0.2, false);
    for (const resident of this.residents.values()) if (resident.visible) resident.userData.animate?.(time);
  }

  animateInsert(slot, time, u) {
    const mesh = this.seamMesh;
    const pos = mesh.geometry.attributes.position;
    const base = mesh.userData.base;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      pos.setZ(i, Math.sin(x * 2.1 + time * .9) * .035 + Math.sin(y * 3.3 + time * .55 + x) * .022);
    }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.rotation.z = Math.sin(time * .21) * .008;
  }

  animateInvariant(slot, time) {
    const p = this.invariantRoot.userData.parts;
    let clip;
    if (slot.act === 'invariant-bird') clip = 26.4 + ((time - 176) % 6.4);
    else clip = 36.0 + ((time - 188) % 4.0);
    clip = clamp(clip, 0, 59.98);
    const inv = invariantAt(Math.round(clip * 60));
    p.bird.visible = inv.birdVisible;
    p.bird.position.x = 1.05 + inv.birdHop * .16 - inv.birdOff * .65;
    p.bird.position.y = .94 + inv.birdHop * .08;
    p.bird.rotation.z = inv.birdTilt * .36;
    p.bird.rotation.y = inv.birdOff * .65;
    p.bus.visible = inv.busVisible;
    p.bus.position.x = -7 + (inv.busProgress + 1) * 6.3;
    p.secondHand.rotation.x = inv.secondHandAngle;
    p.minuteHand.rotation.x = inv.minuteHandAngle;
    p.drop.position.y = .97 - inv.dropY * .085;
    p.sleeve.position.y = .6 - inv.sleeve * .08;
    p.dust.visible = clip >= 7.3 && clip < 14;
    p.dust.rotation.y = clip * .025;
  }

  renderAt(time) {
    time = clamp(time, 0, this.edit.duration - 1 / FRAME_RATE);
    const slot = this.slotAt(time);
    this.currentSlot = slot;
    const { plan } = this.activate(slot);
    const u = clamp((time - slot.start) / (slot.end - slot.start), 0, 1);
    if (plan.kind === 'card') {
      this.renderPlan(plan);
      return;
    }
    if (plan.kind === 'insert') {
      this.setCameraForPlan(plan, null, time, u);
      this.animateInsert(slot, time, u);
    } else if (plan.kind === 'invariant') {
      this.setCameraForPlan(plan, null, time, u);
      this.animateInvariant(slot, time);
    } else {
      const set = this.regionSets.get(plan.region) || this.regionSets.get('station');
      this.setCameraForPlan(plan, set, time, u);
      this.animateSet(set, time, 0, u);
    }
    this.renderPlan(plan);
  }

  snapshot(time, width = 1280, height = 720) {
    const oldW = this.width, oldH = this.height;
    this.resize(width, height);
    this.renderAt(time);
    const data = this.canvas.toDataURL('image/png');
    this.resize(oldW, oldH);
    this.renderAt(time);
    return data;
  }

  async imageFromDataUrl(url) {
    const img = new Image();
    const ready = new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; });
    img.src = url;
    if (img.decode) { try { await img.decode(); return img; } catch {} }
    await ready;
    return img;
  }

  async posterDataUrl(time = 14, treatment = 'empty-third') {
    const base = this.snapshot(time, 1200, 1800);
    const image = await this.imageFromDataUrl(base);
    const c = document.createElement('canvas');
    c.width = 2400; c.height = 3600;
    const ctx = c.getContext('2d');
    ctx.drawImage(image, 0, 0, c.width, c.height);
    ctx.save(); ctx.scale(1.5, 1.5);
    const grad = ctx.createLinearGradient(0, 0, 1600, 0);
    grad.addColorStop(0, 'rgba(9,16,35,.88)'); grad.addColorStop(.58, 'rgba(9,16,35,.2)'); grad.addColorStop(1, 'rgba(9,16,35,.04)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1600, 2400);
    ctx.fillStyle = '#f2dfbb'; ctx.font = '700 38px "Kalam", system-ui, sans-serif'; ctx.letterSpacing = '6px';
    ctx.fillText(treatment === 'someone-home' ? 'SOMEONE IS HOME' : treatment === 'last-bloom' ? 'THE LAST BLOOM' : 'STILL ON DUTY', 112, 240);
    ctx.letterSpacing = '0px';
    ctx.font = '400 208px \"Trattatello\", \"Palatino Linotype\", Georgia, serif'; ctx.fillStyle = '#f7e8c8';
    ctx.fillText('The Rain', 100, 1690); ctx.fillText('Stops Here', 150, 1858);
    ctx.fillStyle = '#e64632'; ctx.fillRect(118, 1900, 520, 18);
    ctx.font = '600 40px "Kalam", system-ui, sans-serif'; ctx.fillStyle = '#e2ac52'; ctx.fillText(this.edit.subtitle, 116, 2030);
    ctx.font = '400 38px \"Trattatello\", \"Palatino Linotype\", Georgia, serif'; ctx.fillStyle = '#d8e0d8'; ctx.fillText(this.edit.credit, 116, 2255);
    ctx.restore();
    return c.toDataURL('image/png');
  }

  async thumbnailDataUrl(time = 14) {
    const base = this.snapshot(time, 1280, 720);
    const image = await this.imageFromDataUrl(base);
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0);
    const grad = ctx.createLinearGradient(0, 0, 1280, 0);
    grad.addColorStop(0, 'rgba(8,15,33,.86)'); grad.addColorStop(.7, 'rgba(8,15,33,.1)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#f7e8c8'; ctx.font = '400 110px \"Trattatello\", \"Palatino Linotype\", Georgia, serif';
    ctx.fillText('The Rain', 64, 460); ctx.fillText('Stops Here', 82, 550);
    ctx.fillStyle = '#e64632'; ctx.fillRect(70, 574, 310, 10);
    ctx.font = '700 22px "Kalam", system-ui, sans-serif'; ctx.fillStyle = '#e2ac52'; ctx.fillText('AN ANIMATED SHORT FILM', 64, 102);
    return c.toDataURL('image/png');
  }

  dispose() {
    for (const set of this.regionSets.values()) set.dispose?.();
    this.regionSets.clear();
    if (this.gradeTarget) { this.gradeTarget.dispose(); this.gradeTarget = null; }
    if (this.gradeMaterial) { this.gradeMaterial.dispose(); this.gradeMaterial = null; }
    this.gradeScene = null;
    this.cardMaterial.map?.dispose();
    this.cardMaterial.dispose();
    this.cardMesh?.geometry?.dispose();
    this.seamMesh?.geometry?.dispose();
    this.seamMesh?.material?.dispose?.();
    this.renderer.dispose();
  }
}

function lerp(a, b, t) { return a + (b - a) * t; }
