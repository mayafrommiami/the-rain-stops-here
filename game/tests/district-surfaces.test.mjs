// District surfaces: painted terrain, water, masonry, snow and bark textures
// plus the lettered waymarkers (named boards and arrow fingerposts) for the
// nine districts beyond the Last Platform.
//
// The painters only draw when a DOM canvas exists, so each build here runs
// inside a tiny recording 2D-context stub (the headless stand-in for an
// offscreen canvas) that is removed again in a finally block. Nothing in this
// file needs a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildRegion } from '../site/src/render/region-kit.js';
import { REGION_WALK_AREAS } from '../site/src/render/open-world.js';

const DISTRICTS = ['ward', 'canopy', 'lungworks', 'salt', 'orchard', 'engine', 'sound', 'northIce', 'southCoast'];

// Painted surface materials each district carries (names set by districtSurfaces).
const PAINTED = {
  ward: ['ward painted water', 'ward painted masonry'],
  canopy: ['canopy painted ground', 'canopy painted masonry', 'canopy painted bark', 'canopy painted violet bark'],
  lungworks: ['lungworks painted ground', 'lungworks painted masonry'],
  salt: ['salt painted ground', 'salt painted masonry'],
  orchard: ['orchard painted ground'],
  engine: ['engine painted ground', 'engine painted masonry'],
  sound: ['sound painted water'],
  northIce: ['northIce painted water', 'northIce painted snow'],
  southCoast: ['southCoast painted water', 'southCoast painted masonry'],
};

// Lettered name boards: six new signs plus the three district boards that were
// already painted before this pass. Every district also carries a fingerpost.
const SIGNS = {
  ward: 'DROWNED WARD',
  canopy: 'SAFFRON CANOPY',
  lungworks: 'LUNGWORKS',
  salt: 'SALT CATHEDRAL',
  orchard: 'RED ORCHARD',
  engine: 'WEATHER ENGINE',
  sound: 'OUTER SOUND',
  northIce: 'LANTERN PACK',
  southCoast: 'EMBER COAST',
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
function materialsOf(built) {
  const set = new Set();
  built.group.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) set.add(m);
  });
  return [...set];
}

function namedGroups(built, prefix) {
  const out = [];
  built.group.traverse((o) => { if (o.isGroup && o.name && o.name.startsWith(prefix)) out.push(o); });
  return out;
}

function insideWalk(id, x, z, pad = 0.02) {
  return REGION_WALK_AREAS[id].some((r) => x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad);
}

test('painted district surfaces: every district carries canvas-painted ground, water, masonry, snow or bark', () => {
  for (const id of DISTRICTS) {
    const { value: built } = buildPainting(id);
    const mats = materialsOf(built);
    const byName = new Map(mats.filter((m) => m.name && m.name.includes('painted')).map((m) => [m.name, m]));
    // Everything painted in a district belongs to that district.
    for (const name of byName.keys()) {
      assert.equal(name.split(' ')[0], id, `${id}: painted material "${name}" must belong to its own district`);
    }
    for (const name of PAINTED[id]) {
      const mat = byName.get(name);
      assert.ok(mat, `${id}: expected painted material "${name}"`);
      assert.ok(mat.map && mat.map.isCanvasTexture, `${id}: "${name}" carries a drawn canvas texture`);
      const img = mat.map.image;
      const minSide = name.includes('bark') ? 256 : 512;
      assert.ok(img && img.width >= minSide && img.height >= minSide, `${id}: "${name}" texture is at least ${minSide} px (got ${img && img.width}x${img && img.height})`);
      assert.equal(mat.map.wrapS, THREE.RepeatWrapping, `${id}: "${name}" tiles horizontally`);
      assert.equal(mat.map.wrapT, THREE.RepeatWrapping, `${id}: "${name}" tiles vertically`);
      assert.equal(mat.map.colorSpace, THREE.SRGBColorSpace, `${id}: "${name}" texture is sampled in sRGB`);
      // White tint, or a light warm multiplier (salt's ground is tinted to its palette)
      // so the painted colours still read through.
      assert.ok(mat.color && mat.color.r > 0.55 && mat.color.g > 0.55 && mat.color.b > 0.55, `${id}: "${name}" keeps the paint's own colours (light tint)`);
    }
  }
  // The orchard mirror pond is painted through the shared water painter too.
  const { value: orchard } = buildPainting('orchard');
  let pondPainted = false;
  orchard.group.traverse((o) => {
    if (!o.isMesh || !o.material || o.material.name) return;
    if (o.geometry?.type === 'CircleGeometry' && o.material.map && o.material.map.isCanvasTexture && o.material.transparent) pondPainted = true;
  });
  assert.ok(pondPainted, 'orchard: mirror pond surface carries a painted canvas map');
});

test('painted surfaces are distinct per district, non-empty and deterministic', () => {
  const uuids = new Set();
  let total = 0;
  for (const id of DISTRICTS) {
    const { value: built, record } = buildPainting(id);
    assert.ok(record.ops > 3000, `${id}: the painters draw a real amount of brushwork (ops ${record.ops})`);
    assert.ok(record.canvases >= 6, `${id}: several canvases are painted per district (${record.canvases})`);
    for (const m of materialsOf(built)) {
      if (!m.name || !m.name.includes('painted') || !m.map) continue;
      assert.ok(!uuids.has(m.map.uuid), `${id}: "${m.name}" does not share a texture with another district`);
      uuids.add(m.map.uuid);
      total += 1;
    }
  }
  assert.ok(total >= 16, `expected 16+ distinct painted surface textures, got ${total}`);
  // A second build paints the same amount again (no random drift between builds).
  const again = withCanvasDocument(() => buildRegion('canopy', { quality: 'low', walkAreas: REGION_WALK_AREAS.canopy }));
  assert.equal(again.record.ops, buildPainting('canopy').record.ops, 'canopy paints identically on a second build');
});

test('painted water drifts while ground and masonry stay still', () => {
  const water = ['ward', 'sound', 'northIce', 'southCoast'];
  for (const id of water) {
    const { value: built } = buildPainting(id);
    const mat = materialsOf(built).find((m) => m.name === `${id} painted water`);
    assert.ok(mat && mat.map, `${id}: painted water material exists`);
    const before = mat.map.offset.x;
    built.update(2.5, 0.016, null);
    const after = mat.map.offset.x;
    assert.notEqual(after, before, `${id}: painted water walks with the swell`);
    assert.ok(after >= 0 && after < 1, `${id}: bounded drift offset (${after})`);
  }
  const { value: canopy } = buildPainting('canopy');
  const ground = materialsOf(canopy).find((m) => m.name === 'canopy painted ground');
  assert.ok(ground && ground.map, 'canopy painted ground exists');
  const ox = ground.map.offset.x, oy = ground.map.offset.y;
  canopy.update(3.1, 0.016, null);
  assert.equal(ground.map.offset.x, ox, 'painted ground does not slide');
  assert.equal(ground.map.offset.y, oy, 'painted ground does not slide');
});

test('without a DOM the districts still build on their plain materials', () => {
  assert.equal(typeof globalThis.document, 'undefined', 'the canvas stub is cleaned up after each build');
  for (const id of ['ward', 'canopy', 'sound']) {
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

test('every district has a lettered name board on its border', () => {
  for (const id of DISTRICTS) {
    const { value: built, record } = buildPainting(id);
    const signs = namedGroups(built, 'Painted sign:');
    assert.equal(signs.length, 1, `${id}: exactly one named board (found ${signs.map((s) => s.name).join(', ') || 'none'})`);
    const sign = signs[0];
    const text = sign.name.replace('Painted sign: ', '');
    assert.equal(text, SIGNS[id], `${id}: the board reads "${SIGNS[id]}"`);
    assert.equal(sign.userData.noBlocker, true, `${id}: the board never blocks a lane`);
    let faces = 0;
    sign.traverse((o) => {
      if (o.isMesh && o.material && o.material.name === 'Painted sign face' && o.material.map && o.material.map.isCanvasTexture) faces += 1;
    });
    assert.equal(faces, 1, `${id}: the board face carries its painted lettering`);
    assert.ok(record.texts.includes(SIGNS[id]), `${id}: the lettering "${SIGNS[id]}" is actually drawn on the canvas`);
    assert.ok(!insideWalk(id, sign.position.x, sign.position.z), `${id}: the board stands outside the walk band`);
    assert.ok(Math.abs(sign.position.x) < 22 && Math.abs(sign.position.z) < 16, `${id}: the board stands inside the district`);
  }
});

test('every district has a fingerpost of arrow boards pointing on to its neighbours', () => {
  for (const id of DISTRICTS) {
    const { value: built, record } = buildPainting(id);
    const posts = namedGroups(built, `Trail post: ${id}`);
    assert.equal(posts.length, 1, `${id}: one trail post`);
    const post = posts[0];
    assert.equal(post.userData.noBlocker, true, `${id}: the trail post never blocks a lane`);
    const boards = [];
    post.traverse((o) => { if (o.isGroup && o.name === 'Arrow board') boards.push(o); });
    const expected = id === 'engine' ? 3 : 2;
    assert.equal(boards.length, expected, `${id}: ${expected} arrow boards on the post`);
    for (const board of boards) {
      let face = null;
      board.traverse((o) => {
        if (o.isMesh && o.material && o.material.name === 'Finger post face' && o.material.map && o.material.map.isCanvasTexture) face = o;
      });
      assert.ok(face, `${id}: every arrow board carries a painted canvas face`);
      assert.ok(face.geometry?.type === 'PlaneGeometry', `${id}: the face is a flat painted plane on the plank`);
    }
    assert.ok(!insideWalk(id, post.position.x, post.position.z), `${id}: the trail post stands outside the walk band`);
    assert.ok(Math.abs(post.position.x) < 22 && Math.abs(post.position.z) < 16, `${id}: the trail post stands inside the district`);
    // The lettering on the arrow boards is drawn as real words (the boards are
    // not blank wood): at least two destination names appear among the texts.
    const destinations = record.texts.filter((t) => /^[A-Z][A-Z /-]{3,}$/.test(t) && t !== SIGNS[id]);
    assert.ok(destinations.length >= 2, `${id}: arrow boards carry painted destination words (found ${destinations.length})`);
  }
});

test('waymarker lettering stays on the district surfaces, never on the station', () => {
  const station = withCanvasDocument(() => buildRegion('station', { quality: 'low', walkAreas: REGION_WALK_AREAS.station }));
  // The station has its own boards (name sign, route board) but no district
  // trail post; the district waymarkers are for the nine outer districts only.
  assert.equal(namedGroups(station.value, 'Trail post:').length, 0, 'no trail post is placed on the Last Platform');
  for (const id of DISTRICTS) {
    const { value: built } = buildPainting(id);
    for (const g of [...namedGroups(built, 'Painted sign:'), ...namedGroups(built, 'Trail post:')]) {
      assert.ok(g.userData.noBlocker === true, `${id}: ${g.name} opts out of blockers`);
    }
  }
});
