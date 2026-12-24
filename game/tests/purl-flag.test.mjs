// Purl's flag: the cream blossoms on the red cloth.
//
// The model plate's flag carries two cream five-petal blossoms (one large near
// the hoist, one smaller toward the fly). They used to be ten tiny white
// spheres floating 4 cm in front of the waving cloth, so most of the time only
// a white blob or two showed through; they are now painted into the cloth
// texture itself at the flag's own 2.125 : 1 aspect, and no stamp meshes are
// left on the flag. The film stage draws Purl with the same createPurl(), so
// the same painted cloth serves both the live game and the film.
//
// The painter only draws when a DOM canvas exists, so the checks run inside a
// recording 2D-context stub that is removed again in a finally block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createPainterlyMaterials, createPurl } from '../site/src/render/asset-kit.js';

const HERE = dirname(fileURLToPath(import.meta.url));

// The cloth plane buildFlagMesh() shapes is 0.68 x 0.32 m.
const FLAG_W = 0.68;
const FLAG_H = 0.32;

function makeStubContext(rec) {
  const grad = { addColorStop() {} };
  const noop = () => {};
  const ctx = {};
  const methods = ['fillRect', 'strokeRect', 'clearRect', 'beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo',
    'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'closePath', 'stroke', 'save', 'restore', 'translate',
    'rotate', 'scale', 'setTransform', 'transform', 'resetTransform', 'setLineDash', 'clip', 'rect', 'roundRect',
    'drawImage', 'putImageData'];
  for (const m of methods) ctx[m] = (...a) => { rec[m] = (rec[m] || 0) + 1; if (m === 'bezierCurveTo') rec.beziers = (rec.beziers || 0) + 1; };
  ctx.fill = () => { rec.fill = (rec.fill || 0) + 1; rec.fills.push(String(ctx.fillStyle)); };
  ctx.stroke = () => { rec.stroke = (rec.stroke || 0) + 1; rec.strokes.push(String(ctx.strokeStyle)); };
  ctx.arc = (...a) => { rec.arc = (rec.arc || 0) + 1; };
  ctx.fillText = (t) => { rec.texts.push(String(t)); };
  ctx.measureText = (s) => ({ width: String(s).length * 7 });
  const makeGrad = () => ({ addColorStop(_t, c) { rec.stops.push(String(c)); } });
  ctx.createRadialGradient = makeGrad;
  ctx.createLinearGradient = makeGrad;
  ctx.createConicGradient = makeGrad;
  ctx.createPattern = () => null;
  ctx.getImageData = (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
  const state = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter', font: '', textAlign: 'left', textBaseline: 'alphabetic', shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, globalCompositeOperation: 'source-over', filter: 'none', lineDashOffset: 0, imageSmoothingEnabled: true };
  for (const k of Object.keys(state)) {
    let v = state[k];
    Object.defineProperty(ctx, k, { get() { return v; }, set(nv) { v = nv; } });
  }
  return ctx;
}

function withCanvasDocument(fn) {
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'document');
  const prev = globalThis.document;
  const canvases = [];
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') return {};
      const rec = { fills: [], strokes: [], stops: [], texts: [], width: 0, height: 0 };
      const canvas = {
        get width() { return rec.width; }, set width(v) { rec.width = v; },
        get height() { return rec.height; }, set height(v) { rec.height = v; },
        getContext: () => makeStubContext(rec),
        rec,
      };
      canvases.push(canvas);
      return canvas;
    },
  };
  try {
    return { value: fn(canvases), canvases };
  } finally {
    if (had) globalThis.document = prev; else delete globalThis.document;
  }
}

test('flag cloth: two cream blossoms are painted into a cloth-shaped canvas', () => {
  const { value: materials } = withCanvasDocument(() => createPainterlyMaterials({ seed: 901 }));
  const tex = materials.flag?.map;
  assert.ok(tex && tex.isCanvasTexture, 'Purl Flag material carries a canvas texture');
  const canvas = tex.image;
  assert.ok(canvas && canvas.rec, 'flag texture was drawn on a canvas');
  const { width, height, rec } = canvas;
  // The canvas must match the cloth plane, or round blossoms stretch sideways.
  assert.ok(width > 0 && height > 0, 'flag canvas has a real size');
  assert.ok(Math.abs(width / height - FLAG_W / FLAG_H) < 0.01,
    `flag canvas aspect ${width}x${height} matches the ${FLAG_W}x${FLAG_H} cloth plane`);
  // Blossom anatomy: golden hearts + stamens, cream petals with stitched edges,
  // creases and a seam. Count the drawing calls rather than any pixel.
  assert.ok(rec.arc >= 18, `two blossom hearts and their stamen dots are drawn (arc calls: ${rec.arc})`);
  assert.ok(rec.beziers >= 40, `petal outlines and stitches are curved, not plain circles (beziers: ${rec.beziers})`);
  assert.ok(rec.fill >= 30, `painterly fills ran (${rec.fill})`);
  const stops = rec.stops.join(' ');
  assert.match(stops, /#fff8e6|#f9ebcd|#fff7e4/i, 'petals are filled with warm cream');
  assert.match(stops, /#ffeeaf|#f1b657|#efb356|#ffe9ae/i, 'blossom hearts are golden');
  assert.match(rec.strokes.join(' '), /rgba\(104, 36, 26/i, 'petals get a warm dark outline');
  assert.deepEqual(rec.texts, [], 'no text is drawn on the flag cloth');
});

test('flag cloth: the blossoms are painted in the texture, not as floating stamp meshes', () => {
  const { value: purl } = withCanvasDocument(() => createPurl());
  const blooms = [];
  let flag = null;
  purl.traverse((o) => {
    if (o.name === 'flagBloom') blooms.push(o);
    if (o.isMesh && o.userData && o.userData.flagBase) flag = o;
  });
  assert.equal(blooms.length, 0, 'no white flagBloom stamp spheres remain on the flag');
  assert.ok(flag, 'Purl still carries the waving flag cloth');
  assert.equal(flag.children.length, 0, 'nothing floats in front of the cloth (all art is on the cloth)');
  assert.ok(flag.material.map && flag.material.map.isCanvasTexture, 'flag mesh uses the painted cloth map');
  const src = readFileSync(join(HERE, '..', 'site', 'src', 'film', 'film-stage.js'), 'utf8');
  assert.match(src, /createPurl\(/, 'the film stage builds Purl with the same createPurl() (same painted flag)');
  assert.match(src, /setFlagVisible\?\.\(true\)/, 'the film shows Purl\'s flag');
});
