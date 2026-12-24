// District prop surfaces: painted timber, paving, ice, crystal, canvas and bark
// for the props beyond the Last Platform (boardwalks, piers, docks, decks, tree
// trunks, ice floes, salt columns and the canopy refuge tent).
//
// The painters only draw when a DOM canvas exists, so each build here runs
// inside the same tiny recording 2D-context stub district-surfaces.test.mjs
// uses. Nothing in this file needs a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildRegion } from '../site/src/render/region-kit.js';
import { REGION_WALK_AREAS } from '../site/src/render/open-world.js';

const DISTRICTS = ['ward', 'canopy', 'lungworks', 'salt', 'orchard', 'engine', 'sound', 'northIce', 'southCoast'];

// Prop surfaces each district must carry on real meshes (names set by districtSurfaces).
const PROP_SURFACES = {
  ward: ['ward painted timber', 'ward painted paving', 'ward painted bark'],
  canopy: ['canopy painted timber', 'canopy painted canvas'],
  lungworks: ['lungworks painted timber', 'lungworks painted paving'],
  salt: ['salt painted crystal', 'salt painted bark'],
  orchard: ['orchard painted timber', 'orchard painted masonry', 'orchard painted bark'],
  engine: ['engine painted timber'],
  sound: ['sound painted timber', 'sound painted bark'],
  northIce: ['northIce painted ice', 'northIce painted timber', 'northIce painted bark'],
  southCoast: ['southCoast painted ice', 'southCoast painted timber', 'southCoast painted bark'],
};

// Painted meshes per district after this pass (measured on the passing build;
// the thresholds sit a little under each count so small art tweaks do not fail).
const MIN_PAINTED_MESHES = {
  ward: 60, canopy: 100, lungworks: 12, salt: 60, orchard: 100, engine: 15, sound: 28, northIce: 70, southCoast: 15,
};

function makeStubContext(record) {
  const grad = { addColorStop() {} };
  const state = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter',
    font: '', textAlign: 'left', textBaseline: 'alphabetic', shadowColor: '', shadowBlur: 0,
    globalCompositeOperation: 'source-over', filter: 'none', lineDashOffset: 0, imageSmoothingEnabled: true,
  };
  const ctx = {};
  const methods = ['fillRect', 'strokeRect', 'clearRect', 'beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo',
    'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'closePath', 'fill', 'stroke', 'save', 'restore', 'translate',
    'rotate', 'scale', 'setTransform', 'transform', 'resetTransform', 'setLineDash', 'clip', 'rect', 'roundRect',
    'strokeText', 'drawImage', 'putImageData'];
  for (const m of methods) ctx[m] = () => { record.ops += 1; };
  ctx.fillText = (text) => { record.ops += 1; record.texts.push(String(text)); };
  ctx.measureText = (s) => ({ width: String(s).length * 7 });
  ctx.createRadialGradient = () => grad;
  ctx.createLinearGradient = () => grad;
  ctx.createConicGradient = () => grad;
  ctx.createPattern = () => null;
  ctx.getImageData = (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
  for (const k of Object.keys(state)) {
    let v = state[k];
    Object.defineProperty(ctx, k, { get() { return v; }, set(nv) { v = nv; } });
  }
  return ctx;
}

/** Run `fn` with a temporary canvas-capable document, then restore globalThis. */
function withCanvasDocument(fn) {
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'document');
  const prev = globalThis.document;
  const record = { ops: 0, texts: [], canvases: 0 };
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') return {};
      record.canvases += 1;
      return { width: 0, height: 0, getContext: () => makeStubContext(record) };
    },
  };
  try {
    return { value: fn(record), record };
  } finally {
    if (had) globalThis.document = prev; else delete globalThis.document;
  }
}

const builtWithCanvas = new Map();
function buildPainting(id) {
  if (!builtWithCanvas.has(id)) {
    builtWithCanvas.set(id, withCanvasDocument(() => buildRegion(id, { quality: 'low', walkAreas: REGION_WALK_AREAS[id] })));
  }
  return builtWithCanvas.get(id);
}

/** Every material on a mesh, whether single or array. */
function materialsOf(root) {
  const set = new Set();
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) set.add(m);
  });
  return [...set];
}

function paintedNamesOn(root) {
  const names = new Set();
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m && m.name && m.name.includes('painted')) names.add(m.name);
    }
  });
  return names;
}

function groupNamed(root, name) {
  let found = null;
  root.traverse((o) => { if (!found && o.isGroup && o.name === name) found = o; });
  return found;
}

test('prop surfaces: every district paints its timber, paving, ice, crystal, canvas and bark props', () => {
  let totalPaintedMeshes = 0;
  for (const id of DISTRICTS) {
    const { value: built } = buildPainting(id);
    const onMeshes = paintedNamesOn(built.group);
    for (const name of PROP_SURFACES[id]) {
      assert.ok(onMeshes.has(name), `${id}: expected painted prop surface "${name}" on a mesh (got ${[...onMeshes].join(', ')})`);
    }
    const mats = materialsOf(built.group).filter((m) => PROP_SURFACES[id].includes(m.name));
    for (const mat of mats) {
      assert.ok(mat.map && mat.map.isCanvasTexture, `${id}: "${mat.name}" carries a drawn canvas texture`);
      const img = mat.map.image;
      const minSide = mat.name.includes('bark') ? 256 : 512;
      assert.ok(img && img.width >= minSide && img.height >= minSide, `${id}: "${mat.name}" texture is at least ${minSide} px (got ${img && img.width}x${img && img.height})`);
      assert.equal(mat.map.wrapS, THREE.RepeatWrapping, `${id}: "${mat.name}" tiles horizontally`);
      assert.equal(mat.map.wrapT, THREE.RepeatWrapping, `${id}: "${mat.name}" tiles vertically`);
      assert.equal(mat.map.colorSpace, THREE.SRGBColorSpace, `${id}: "${mat.name}" texture is sampled in sRGB`);
      assert.ok(mat.color && mat.color.r > 0.55 && mat.color.g > 0.55 && mat.color.b > 0.55, `${id}: "${mat.name}" keeps the paint's own colours (light tint)`);
    }
    let paintedMeshes = 0;
    built.group.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.some((m) => m && m.name && m.name.includes('painted'))) paintedMeshes += 1;
    });
    assert.ok(paintedMeshes >= MIN_PAINTED_MESHES[id], `${id}: at least ${MIN_PAINTED_MESHES[id]} painted meshes (got ${paintedMeshes})`);
    totalPaintedMeshes += paintedMeshes;
  }
  assert.ok(totalPaintedMeshes >= 480, `expected 480+ painted meshes across the districts, got ${totalPaintedMeshes}`);
});

test('painted prop surfaces sit on the named set pieces, not only on the ground planes', () => {
  const expectIn = (id, groupName, materialName) => {
    const { value: built } = buildPainting(id);
    const hits = [];
    built.group.traverse((o) => { if (o.isGroup && o.name === groupName) hits.push(o); });
    assert.ok(hits.length > 0, `${id}: group "${groupName}" exists`);
    const ok = hits.some((g) => paintedNamesOn(g).has(materialName));
    const seen = [...new Set(hits.flatMap((g) => [...paintedNamesOn(g)]))];
    assert.ok(ok, `${id}: "${groupName}" carries "${materialName}" (got ${seen.join(', ') || 'none'})`);
  };
  // Ward: the boardwalk is flagstone-paved and the drowned cafe table is planked.
  expectIn('ward', 'Upper arcade', 'ward painted paving');
  expectIn('ward', 'Drowned cafe table', 'ward painted timber');
  // Canopy: the refuge tent is dyed, seamed canvas.
  expectIn('canopy', 'Refuge', 'canopy painted canvas');
  // Lungworks: the worktable and the rail buffer tool crate are timber.
  expectIn('lungworks', 'Assembly worktable', 'lungworks painted timber');
  expectIn('lungworks', 'Rail buffer and tool crate', 'lungworks painted timber');
  // Salt: the fluted columns are halite crystal.
  expectIn('salt', 'Fluted salt column', 'salt painted crystal');
  // Orchard: the red trees have orchard bark and the fruit crates are timber.
  expectIn('orchard', 'Red orchard tree', 'orchard painted bark');
  expectIn('orchard', 'Fruit crate', 'orchard painted timber');
  // Engine: the flower troughs are dark deck timber.
  expectIn('engine', 'Flower trough', 'engine painted timber');
  // Sound: the landing deck is bleached dock timber, the tide-line logs are driftwood bark.
  expectIn('sound', 'Borrowed mail-skiff landing', 'sound painted timber');
  expectIn('sound', 'Sound tide line', 'sound painted bark');
  // NorthIce: the drifting floes carry the painted polar ice.
  expectIn('northIce', 'Moving ice floe', 'northIce painted ice');
  // SouthCoast: the service tunnel is basalt masonry, the colony panel is charred timber.
  expectIn('southCoast', 'Old low service tunnel', 'southCoast painted masonry');
  expectIn('southCoast', 'Wind-torn colony panel', 'southCoast painted timber');
});

test('prop surface textures are unique per district and painted deterministically', () => {
  const uuids = new Set();
  let count = 0;
  for (const id of DISTRICTS) {
    const { value: built } = buildPainting(id);
    for (const mat of materialsOf(built.group)) {
      if (!mat.name || !PROP_SURFACES[id].includes(mat.name) || !mat.map) continue;
      assert.ok(!uuids.has(mat.map.uuid), `${id}: "${mat.name}" has its own texture (not shared with another material)`);
      uuids.add(mat.map.uuid);
      count += 1;
    }
  }
  assert.ok(count >= 20, `expected 20+ distinct painted prop textures, got ${count}`);
  // A second canopy build paints exactly the same amount again (no random drift).
  const again = withCanvasDocument(() => buildRegion('canopy', { quality: 'low', walkAreas: REGION_WALK_AREAS.canopy }));
  assert.equal(again.record.ops, buildPainting('canopy').record.ops, 'canopy paints identically on a second build');
});

test('without a DOM the prop painters stay dark and the districts still build', () => {
  assert.equal(typeof globalThis.document, 'undefined', 'the canvas stub is cleaned up after each build');
  for (const id of ['ward', 'orchard', 'northIce']) {
    const built = buildRegion(id, { quality: 'low', walkAreas: REGION_WALK_AREAS[id] });
    let meshes = 0;
    let painted = 0;
    built.group.traverse((o) => {
      if (!o.isMesh) return;
      meshes += 1;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.name && m.name.includes('painted')) painted += 1;
    });
    assert.ok(meshes > 200, `${id}: builds its geometry headless (${meshes} meshes)`);
    assert.equal(painted, 0, `${id}: no painted materials without a canvas`);
  }
});
