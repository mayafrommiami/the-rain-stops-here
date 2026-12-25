// No perfect shapes: every UI graphic and the last flat-colour props.
//
// The icon set used circles, ovals and rectangles straight from a compass and
// set square, and the field book showed them everywhere (crops, recipes, tabs,
// state marks). icons.js now swaps every circle, ellipse and rect for a lumpy
// hand-drawn path before inking; the film cards' stitched flower is drawn with
// uneven curves; the blobby buttons use clearly asymmetric corner radii; and
// the last opaque flat-colour props (ward curtain, rails, wisteria, toadstool
// caps, kettle roof trim, Purl's coat, petals, leather and skin) carry painted
// canvas maps instead of solid fills.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { icon, contentIcon } from '../site/src/ui/icons.js';
import { buildRegion } from '../site/src/render/region-kit.js';
import { createPurl, createPainterlyMaterials } from '../site/src/render/asset-kit.js';
import { REGION_WALK_AREAS } from '../site/src/render/open-world.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const GAME = resolve(HERE, '..');
const read = (rel) => readFileSync(join(GAME, rel), 'utf8');

test('icons: every line icon and content icon renders without a circle, ellipse or rect', () => {
  const src = read('site/src/ui/icons.js');
  const pathsSrc = src.slice(src.indexOf('const PATHS = {'), src.indexOf('// One shared filter'));
  const names = [...pathsSrc.matchAll(/^\s{2}([a-zA-Z]+):\s*'/gm)].map((m) => m[1]);
  assert.ok(names.length >= 25, `line icons found (${names.length})`);
  for (const name of names) {
    const out = icon(name);
    assert.doesNotMatch(out, /<circle|<ellipse|<rect/, `${name}: no perfect shape element`);
    assert.doesNotMatch(out, /\bNaN\b/, `${name}: no NaN coordinates`);
    assert.match(out, /<path d="M/, `${name}: paths drawn`);
  }
  const ciSrc = src.slice(src.indexOf('const CI = {'), src.indexOf('function monoize'));
  const keys = [...ciSrc.matchAll(/'([a-z]+:[a-zA-Z_]+)':\s*`/g)].map((m) => m[1]);
  assert.ok(keys.length >= 140, `content icons found (${keys.length})`);
  // The source is already baked to hand-drawn loops (no circle/ellipse/rect
  // literals remain), and the runtime sweep in handDrawn() catches any that
  // are added later. Count the cubic curve segments as the sanity check.
  assert.equal((ciSrc.match(/<(circle|ellipse|rect)\b/g) || []).length, 0, 'no perfect shape literals left in the content icons');
  const curveSegments = (ciSrc.match(/C[-\d.]+ [-\d.]+ [-\d.]+ [-\d.]+/g) || []).length;
  assert.ok(curveSegments >= 90, `hand-drawn loops baked into the content icons (${curveSegments} curve segments)`);
  for (const key of keys) {
    const [kind, id] = key.split(':');
    for (const mono of [false, true]) {
      const out = contentIcon(kind, id, 'ui-icon ci', mono ? { mono: true } : {});
      assert.doesNotMatch(out, /<circle|<ellipse|<rect/, `${key}${mono ? ' (mono)' : ''}: no perfect shape element`);
      assert.doesNotMatch(out, /\bNaN\b/, `${key}: no NaN coordinates`);
      assert.ok(out.includes('<path d="M'), `${key}: paths drawn`);
    }
  }
  // Every replaced shape is a closed lumpy loop, never a compass arc.
  const sample = contentIcon('crop', 'glass_tomato');
  const blob = /<path d="M([^"]+)"/.exec(sample)?.[1] || '';
  assert.match(blob, /Z\s*$/, 'a replaced circle closes its loop');
  assert.match(blob, /C[-\d.]+ [-\d.]+ [-\d.]+ [-\d.]+/, 'the loop is built from cubic curves');
});

test('film cards: the stitched flower is drawn with uneven curves, not arcs or ellipses', () => {
  const src = read('site/src/film/film-stage.js');
  assert.ok(src.includes('function traceLumpyOval('), 'the lumpy oval tracer exists');
  const flower = src.slice(src.indexOf('function drawStitchedFlower('), src.indexOf('function drawStitchedFlower(') + 2400);
  assert.ok(!/ctx\.ellipse\(/.test(flower), 'no perfect ellipse petals or gap');
  assert.ok(!/ctx\.arc\(/.test(flower), 'no compass arc centre');
  assert.ok(/traceLumpyOval\(ctx, s \* \.12, s \* \.115/.test(flower), 'the flower centre uses the lumpy loop');
  assert.ok(/ctx\.bezierCurveTo\(-w \* 1\.16/.test(flower), 'petals are bezier curves');
  assert.ok(!/ctx\.arc\(/.test(src), 'no ctx.arc anywhere in the film stage');
});

test('CSS buttons and chips never fall back to a perfect circle', () => {
  const css = read('site/src/styles.css');
  assert.ok(!/border-radius:\s*50%/.test(css), 'no literal 50% radius');
  const grab = (sel) => {
    const i = css.indexOf(sel);
    assert.ok(i >= 0, `missing ${sel}`);
    const m = /border-radius:\s*([^;]+);/.exec(css.slice(i, i + 260));
    assert.ok(m, `no radius in ${sel}`);
    return m[1].trim();
  };
  for (const sel of ['.icon-btn { border-radius:', '.context-more { border-radius:', '.action-btn { border-radius:']) {
    const rule = grab(sel);
    const nums = [...rule.matchAll(/(\d+(?:\.\d+)?)%/g)].map((m) => parseFloat(m[1]));
    assert.ok(nums.length >= 4, `${sel} has percent radii`);
    assert.ok(Math.max(...nums) - Math.min(...nums) >= 10, `${sel} is visibly uneven (${rule})`);
  }
  for (const sel of ['.tile-art.round, .plot-swatch, .h-ic { border-radius:', '.map-node-icon, .tile-art.round, .lead-done, .plot-swatch, .pulse-readout i { border-radius:']) {
    const rule = grab(sel);
    const nums = [...rule.matchAll(/(\d+(?:\.\d+)?)%/g)].map((m) => parseFloat(m[1]));
    assert.ok(Math.max(...nums) - Math.min(...nums) >= 10, `${sel} is visibly uneven (${rule})`);
  }
});

// ---- headless canvas stub (same shape as district-prop-textures.test.mjs) ----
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
  ctx.fillText = (text) => { record.ops += 1; };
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

function withCanvasDocument(fn) {
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'document');
  const prev = globalThis.document;
  const record = { ops: 0, canvases: 0 };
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

test('flat-colour props now carry painted maps: curtain, rails, wisteria, caps and roof trim', () => {
  const { value: built } = withCanvasDocument(() => ({
    ward: buildRegion('ward', { quality: 'high', walkAreas: REGION_WALK_AREAS.ward }),
    station: buildRegion('station', { quality: 'high', walkAreas: REGION_WALK_AREAS.station }),
  }));
  let curtainMapped = false;
  built.ward.group.traverse((o) => {
    if (o.name === 'Orange curtain') o.traverse((m) => { if (m.isMesh && m.material?.map) curtainMapped = true; });
  });
  assert.ok(curtainMapped, 'the ward curtain has a cloth map');
  const named = new Map();
  for (const region of [built.ward, built.station]) {
    region.group.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m?.name && ['Rusty rail iron', 'Rail worn crown', 'Toadstool cap', 'Glow toadstool cap', 'Kettle roof trim'].includes(m.name)) {
          named.set(m.name, Boolean(m.map));
        }
      }
    });
  }
  for (const name of ['Rusty rail iron', 'Rail worn crown', 'Toadstool cap', 'Glow toadstool cap', 'Kettle roof trim']) {
    assert.equal(named.get(name), true, `${name} carries a painted map`);
  }
  const charmMapped = new Set();
  built.station.group.traverse((o) => {
    if (!o.isMesh || !o.material?.map) return;
    const hex = o.material.color?.getHexString?.();
    if (['a78ee2', 'dcc8f5', 'c9533c'].includes(hex)) charmMapped.add(hex);
  });
  assert.equal(charmMapped.size, 3, 'wisteria and charm caps carry painted maps');
});

test('Purl is textured: coat, petals, leather and skin all carry grain maps', () => {
  const { value: purl } = withCanvasDocument(() => createPurl({}));
  const has = new Map();
  purl.traverse((o) => {
    if (!o.isMesh || !o.material?.color) return;
    const hex = o.material.color.getHexString();
    if (!has.has(hex)) has.set(hex, Boolean(o.material.map));
  });
  for (const hex of ['33476f', '4a6096', 'f8e2b4', 'fbe5ba', 'f5d2a0', 'd9a777', '7d4d28', 'c98146', '6a3a1e', 'b9622f', 'ffefc4']) {
    assert.equal(has.get(hex), true, `Purl material #${hex} is textured`);
  }
});

test('palette colours that were flat fills carry painted maps (snow, coral, jade, sulfur)', () => {
  const { value: mats } = withCanvasDocument(() => createPainterlyMaterials({ seed: 612 }));
  for (const key of ['snow', 'coral', 'jade', 'sulfur']) {
    assert.ok(mats[key].map, `${key} has a painted map`);
  }
  const { value: low } = withCanvasDocument(() => createPainterlyMaterials({ seed: 612, detail: false }));
  for (const key of ['snow', 'coral', 'jade', 'sulfur']) {
    assert.equal(low[key].map, null, `${key} drops its map in low detail`);
  }
});

test('the painted route board draws lumpy stop discs, pin and compass instead of compass circles', () => {
  const src = read('site/src/render/region-kit.js');
  assert.ok(src.includes('function lumpyDisc('), 'the lumpy disc tracer exists');
  const board = src.slice(src.indexOf('function makeRouteBoardTexture()'), src.indexOf('function makeRouteBoardTexture()') + 18000);
  assert.ok(/lumpyDisc\(g, x \+ 4, y \+ 5, 29, 23, 2\)/.test(board), 'node shadow is a lumpy disc');
  assert.ok(/lumpyDisc\(g, x, y, 27, 21\.5, 1\); g\.fill\(\); g\.stroke\(\);/.test(board), 'node disc is a lumpy disc');
  assert.ok(/lumpyDisc\(g, x \+ 38, y - 32, 12, 11, 3\)/.test(board), 'you-are-here pin is a lumpy disc');
  assert.ok(/lumpyDisc\(g, cx, cy, 27, 26, 5\)/.test(board), 'compass rose rim is a lumpy disc');
  assert.ok(!/g\.ellipse\(x, y, 27, 21\.5/.test(board), 'no perfect node ellipse remains');
});

test('the frontier survey board is never a perfect square', () => {
  const css = read('site/src/styles.css');
  assert.ok(!/aspect-ratio:\s*1\s*;/.test(css), 'no square aspect-ratio remains in the stylesheet');
  const i = css.indexOf('.frontier-board {\n    display: block;');
  assert.ok(i >= 0, 'narrow frontier board rule exists');
  const block = css.slice(i, i + 220);
  const m = /aspect-ratio:\s*([^;]+);/.exec(block);
  assert.ok(m, 'frontier board sets an aspect ratio');
  assert.notEqual(m[1].trim(), '1', 'the narrow frontier board is not square');
  const [w, h] = m[1].split('/').map((v) => parseFloat(v));
  assert.ok(Number.isFinite(w) && Number.isFinite(h) && w !== h, `irregular ratio ${m[1]}`);
  const panels = read('site/src/ui/panels.js');
  const j = panels.indexOf('class="map-board frontier-board"');
  assert.ok(j >= 0, 'frontier board markup exists');
  assert.match(panels.slice(j, j + 300), /preserveAspectRatio="none"/, 'the schematic stretches to the irregular board instead of letterboxing');
});
