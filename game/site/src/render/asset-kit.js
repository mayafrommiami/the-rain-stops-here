import * as THREE from 'three';

/**
 * Original procedural visual kit for The Rain Stops Here.
 *
 * Everything is generated in code. No concept plate, screenshot, remote image,
 * font, or downloaded model is used as a texture or background.
 */

export const PALETTE = Object.freeze({
  ink: 0x20213b,
  shell: 0xf2dfbb,
  oxide: 0xad563e,
  wetLeaf: 0x36776b,
  fog: 0xa7babb,
  brass: 0xe2ac52,
  flag: 0xe64632,
  station: {
    lit: '#d99164',
    shade: '#464262',
    living: '#568064',
    air: '#b1beb0',
    glow: '#ffd286',
    accent: '#9c392e',
  },
  ward: {
    lit: '#61c9c4',
    shade: '#243854',
    living: '#198880',
    air: '#91c9c8',
    glow: '#fcb16c',
    accent: '#ee5128',
  },
  canopy: {
    lit: '#e3cf46',
    shade: '#532c75',
    living: '#a8b632',
    air: '#c2aa97',
    glow: '#ffed91',
    accent: '#853ca6',
  },
  lungworks: {
    lit: '#6a559d',
    shade: '#241e47',
    living: '#82994a',
    air: '#817294',
    glow: '#ffdd51',
    accent: '#f2ae31',
  },
  salt: {
    lit: '#f7dbce',
    shade: '#304766',
    living: '#669f99',
    air: '#e0c8c6',
    glow: '#fff1be',
    accent: '#15567a',
  },
  orchard: {
    lit: '#de5743',
    shade: '#64263d',
    living: '#54b184',
    air: '#ca887a',
    glow: '#ffdb82',
    accent: '#8ef3c6',
  },
  engine: {
    lit: '#394281',
    shade: '#11152f',
    living: '#417e86',
    air: '#635f98',
    glow: '#ffe5a2',
    accent: '#ff9a27',
  },
});

const TAU = Math.PI * 2;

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

function colorMix(a, b, t) {
  return new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  // Canvas expects sRGB bytes. Convert explicitly because THREE.Color stores
  // authored hex values in linear working space.
  const srgb = c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  return {
    r: Math.round(srgb.r * 255),
    g: Math.round(srgb.g * 255),
    b: Math.round(srgb.b * 255),
  };
}

function rgba(hex, alpha = 1) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function hasDocument() {
  return typeof document !== 'undefined' && !!document.createElement;
}

function canvasTexture(size, draw, opts = {}) {
  if (!hasDocument()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = opts.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.wrapS = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  texture.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  texture.anisotropy = opts.anisotropy ?? 4;
  texture.needsUpdate = true;
  return texture;
}

function brushCanvas(ctx, size, base, accent, seed, mode = 'daub') {
  const rand = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Broad overlapping pigment planes keep the surface painterly at play distance.
  // Three dabs per surface: the accent, a middle mix, and a warm (wood, tile,
  // moss, brass) or cool (stone, cloth, water, leaves) highlight so the brush
  // work carries the warm/cool shimmer of the plates instead of one flat tone.
  const daubs = mode === 'grain' ? 150 : 105;
  const warmTone = mode === 'tile' || mode === 'wood' || mode === 'moss' || mode === 'grain';
  const liftTone = warmTone ? 0xffd9a6 : 0x7fa7cf;
  for (let i = 0; i < daubs; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = size * (0.035 + rand() * 0.18);
    const h = size * (0.012 + rand() * 0.07);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rand() - 0.5) * (mode === 'grain' ? 0.18 : 1.2));
    const pick = rand();
    const tone = pick > 0.72 ? accent : pick > 0.44 ? colorMix(accent, base, 0.45) : colorMix(accent, liftTone, 0.5);
    ctx.fillStyle = rgba(tone, 0.05 + rand() * 0.16);
    ctx.beginPath();
    ctx.ellipse(0, 0, w, h, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  if (mode === 'tile') {
    ctx.strokeStyle = rgba(colorMix(base, 0x111122, 0.65), 0.24);
    ctx.lineWidth = Math.max(1, size * 0.014);
    for (let y = 0; y <= size; y += size / 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    for (let row = 0; row < 4; row++) {
      const off = row % 2 ? size / 8 : 0;
      for (let x = -size; x <= size * 2; x += size / 4) {
        ctx.beginPath();
        ctx.moveTo(x + off, row * size / 4);
        ctx.lineTo(x + off, (row + 1) * size / 4);
        ctx.stroke();
      }
    }
  } else if (mode === 'wood') {
    ctx.strokeStyle = rgba(colorMix(base, 0x22130c, 0.72), 0.3);
    for (let i = 0; i < 34; i++) {
      const y = rand() * size;
      ctx.lineWidth = 0.5 + rand() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + (rand() - 0.5) * 9, size * 0.62, y + (rand() - 0.5) * 9, size, y + (rand() - 0.5) * 5);
      ctx.stroke();
    }
  } else if (mode === 'moss') {
    for (let i = 0; i < 260; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.5 + rand() * 2.4;
      ctx.fillStyle = rgba(rand() > 0.4 ? accent : colorMix(accent, 0xf5d56c, 0.35), 0.11 + rand() * 0.25);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  } else if (mode === 'water') {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 26; i++) {
      const y = rand() * size;
      const x = rand() * size;
      ctx.lineWidth = 0.6 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x - size * 0.09, y);
      ctx.bezierCurveTo(x - size * 0.03, y - 3, x + size * 0.03, y + 3, x + size * 0.1, y);
      ctx.stroke();
    }
  } else if (mode === 'cloth') {
    ctx.strokeStyle = rgba(colorMix(base, 0xffffff, 0.35), 0.14);
    ctx.lineWidth = 1;
    for (let i = 0; i < size; i += 5) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }

  // Fine pigment grit.
  const grainCount = Math.round(size * size * 0.006);
  for (let i = 0; i < grainCount; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,235,205,.07)' : 'rgba(12,12,28,.08)';
    ctx.fillRect(x, y, 1, 1);
  }
}

// Flag cloth with two stitched cream blossoms, like the model plate's flag.
// The cloth is a 2.125 : 1 plane (0.68 x 0.32), so the canvas is drawn at the
// same aspect: the blossoms stay round instead of stretching across the cloth.
// Each blossom has five notched petals, a crease, a dashed stitch line and a
// golden centre with stamens. Painting them into the cloth (rather than
// floating stamped spheres in front of it) means they ripple with the waves
// and read the same in the live game and in the film stage.
const FLAG_TEX_W = 680;
const FLAG_TEX_H = 320;

function flagCanvasTexture(draw) {
  if (!hasDocument()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = FLAG_TEX_W;
  canvas.height = FLAG_TEX_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, FLAG_TEX_W, FLAG_TEX_H);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function drawFlagBlossom(ctx, cx, cy, R, rot) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  // A soft shadow lifts the blossom off the red cloth.
  ctx.shadowColor = 'rgba(44, 10, 12, 0.55)';
  ctx.shadowBlur = R * 0.24;
  ctx.shadowOffsetY = R * 0.1;
  for (let i = 0; i < 5; i += 1) {
    ctx.save();
    ctx.rotate((i / 5) * TAU);
    // One narrow petal with a notched tip: the five petals stay apart so the
    // blossom keeps a star-like silhouette even at film distance.
    ctx.beginPath();
    ctx.moveTo(R * 0.16, 0);
    ctx.bezierCurveTo(R * 0.3, -R * 0.36, R * 0.66, -R * 0.38, R * 0.98, -R * 0.21);
    ctx.lineTo(R * 0.8, 0);
    ctx.lineTo(R * 0.98, R * 0.21);
    ctx.bezierCurveTo(R * 0.66, R * 0.38, R * 0.3, R * 0.36, R * 0.16, 0);
    ctx.closePath();
    const grad = ctx.createRadialGradient(R * 0.26, 0, R * 0.04, R * 0.58, 0, R * 0.78);
    grad.addColorStop(0, '#fff8e6');
    grad.addColorStop(0.5, '#f9ebcd');
    grad.addColorStop(0.86, '#eed6a8');
    grad.addColorStop(1, '#d9b884');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineJoin = 'round';
    // A warm dark outline holds the cream against the red cloth.
    ctx.strokeStyle = 'rgba(104, 36, 26, 0.85)';
    ctx.lineWidth = Math.max(1.2, R * 0.055);
    ctx.stroke();
    // Crease down the middle of the petal and a dashed stitch inside the edge.
    ctx.strokeStyle = 'rgba(150, 104, 58, 0.55)';
    ctx.lineWidth = Math.max(1, R * 0.035);
    ctx.beginPath();
    ctx.moveTo(R * 0.24, 0);
    ctx.quadraticCurveTo(R * 0.52, -R * 0.02, R * 0.78, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(126, 82, 48, 0.7)';
    ctx.lineWidth = Math.max(1, R * 0.04);
    ctx.setLineDash([R * 0.12, R * 0.075]);
    ctx.beginPath();
    ctx.moveTo(R * 0.26, 0);
    ctx.bezierCurveTo(R * 0.34, -R * 0.28, R * 0.64, -R * 0.32, R * 0.86, -R * 0.18);
    ctx.moveTo(R * 0.26, 0);
    ctx.bezierCurveTo(R * 0.34, R * 0.28, R * 0.64, R * 0.32, R * 0.86, R * 0.18);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  // Golden heart with a ring of stamens.
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.26, 0, TAU);
  const core = ctx.createRadialGradient(-R * 0.07, -R * 0.08, R * 0.02, 0, 0, R * 0.26);
  core.addColorStop(0, '#ffeeaf');
  core.addColorStop(0.55, '#f1b657');
  core.addColorStop(1, '#b2742b');
  ctx.fillStyle = core;
  ctx.fill();
  ctx.strokeStyle = 'rgba(88, 52, 18, 0.78)';
  ctx.lineWidth = Math.max(1.1, R * 0.045);
  ctx.stroke();
  ctx.fillStyle = '#7c4a1c';
  for (let k = 0; k < 8; k += 1) {
    const a = k * (TAU / 8) + 0.22;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * R * 0.17, Math.sin(a) * R * 0.17, Math.max(0.9, R * 0.042), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function buildFlagTexture() {
  return flagCanvasTexture((ctx, W, H) => {
    const rand = mulberry32(71);
    ctx.fillStyle = '#b4342e';
    ctx.fillRect(0, 0, W, H);
    // Broad painterly pigment planes, as on the rest of the kit cloth.
    const tones = ['#e65a3c', '#d94a34', '#9c2a2b', '#c23d30', '#ef6a44'];
    for (let i = 0; i < 260; i += 1) {
      ctx.save();
      ctx.translate(rand() * W, rand() * H);
      ctx.rotate((rand() - 0.5) * 0.6);
      ctx.globalAlpha = 0.1 + rand() * 0.2;
      ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
      ctx.beginPath();
      ctx.ellipse(0, 0, 14 + rand() * 46, 5 + rand() * 16, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    // Woven threads.
    ctx.globalAlpha = 0.1;
    ctx.strokeStyle = '#3d1516';
    ctx.lineWidth = 1;
    for (let y = 2; y < H; y += 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    for (let x = 2; x < W; x += 5) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // Lit at the hoist, shaded toward the fly and the hem.
    const fold = ctx.createLinearGradient(0, 0, W, 0);
    fold.addColorStop(0, 'rgba(255, 226, 186, 0.16)');
    fold.addColorStop(0.4, 'rgba(255, 226, 186, 0)');
    fold.addColorStop(1, 'rgba(58, 12, 16, 0.24)');
    ctx.fillStyle = fold;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(52, 12, 14, 0.2)';
    ctx.fillRect(0, H - 8, W, 8);
    ctx.fillStyle = 'rgba(255, 236, 208, 0.1)';
    ctx.fillRect(0, 0, W, 4);

    ctx.save();
    // A warm stitched seam running from the hoist toward the fly.
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = '#efb46a';
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.moveTo(20, H * 0.72);
    ctx.bezierCurveTo(W * 0.26, H * 0.62, W * 0.42, H * 0.84, W * 0.62, H * 0.72);
    ctx.stroke();
    ctx.setLineDash([]);

    // Two cream blossoms: a large one near the hoist, a smaller one to its fly.
    drawFlagBlossom(ctx, W * 0.3, H * 0.44, H * 0.19, -0.16);
    drawFlagBlossom(ctx, W * 0.56, H * 0.63, H * 0.105, 0.36);

    // Two small mended punctures, sewn shut with bright thread.
    for (const [px, py, r] of [[W * 0.79, H * 0.3, 8], [W * 0.86, H * 0.7, 6]]) {
      ctx.fillStyle = 'rgba(43,24,33,.5)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#e9b985';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(px - r * 2.2, py);
      ctx.lineTo(px + r * 2.2, py);
      ctx.moveTo(px, py - r * 2.2);
      ctx.lineTo(px, py + r * 2.2);
      ctx.stroke();
    }
    ctx.restore();
  });
}

/**
 * Shared palette of painterly standard/physical materials.
 * Textures are canvas-generated at call time, so importing in Node is safe.
 */
// Near-white weave, leather and hair maps for the character: they multiply the
// material colour, so Purl keeps the model-plate palette while coat, petals,
// leather and skin carry painted grain instead of flat opaque fills.
function purlGrainTexture(seed, kind) {
  return canvasTexture(128, (c, s) => {
    const rand = mulberry32(seed);
    c.fillStyle = '#f5f1ea';
    c.fillRect(0, 0, s, s);
    if (kind === 'weave') {
      for (let i = 0; i < 90; i += 1) {
        const y = rand() * s;
        c.strokeStyle = i % 2 ? 'rgba(255, 255, 255, 0.28)' : 'rgba(62, 44, 30, 0.14)';
        c.lineWidth = 1 + rand() * 1.8;
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(s * 0.3, y + (rand() - 0.5) * 5, s * 0.7, y + (rand() - 0.5) * 5, s, y + (rand() - 0.5) * 3);
        c.stroke();
      }
    } else if (kind === 'hair') {
      for (let i = 0; i < 70; i += 1) {
        const x = rand() * s;
        c.strokeStyle = i % 2 ? 'rgba(255, 255, 255, 0.34)' : 'rgba(140, 96, 44, 0.16)';
        c.lineWidth = 1 + rand() * 1.4;
        c.beginPath();
        c.moveTo(x, -4);
        c.bezierCurveTo(x + (rand() - 0.5) * 14, s * 0.35, x + (rand() - 0.5) * 14, s * 0.7, x + (rand() - 0.5) * 8, s + 4);
        c.stroke();
      }
    } else {
      for (let i = 0; i < 90; i += 1) {
        c.fillStyle = i % 3 ? 'rgba(255, 246, 232, 0.22)' : 'rgba(112, 72, 40, 0.10)';
        c.beginPath();
        c.ellipse(rand() * s, rand() * s, 2 + rand() * 6, 1.5 + rand() * 4, rand() * 3, 0, TAU);
        c.fill();
      }
    }
    for (let i = 0; i < 70; i += 1) {                 // fine pore speckle everywhere
      c.fillStyle = 'rgba(90, 70, 50, 0.08)';
      c.beginPath();
      c.ellipse(rand() * s, rand() * s, 0.9 + rand() * 1.2, 0.8 + rand() * 1, rand() * 3, 0, TAU);
      c.fill();
    }
  });
}

export function createPainterlyMaterials(opts = {}) {
  const seed = opts.seed ?? 612;
  const detail = opts.detail ?? true;
  const tex = {
    tile: canvasTexture(256, (c, s) => brushCanvas(c, s, '#8f493e', '#dd7a56', seed + 1, 'tile')),
    stone: canvasTexture(256, (c, s) => brushCanvas(c, s, '#766f70', '#d89a78', seed + 2, 'daub')),
    brick: canvasTexture(256, (c, s) => brushCanvas(c, s, '#7d3e37', '#d8794f', seed + 3, 'tile')),
    moss: canvasTexture(256, (c, s) => brushCanvas(c, s, '#31594e', '#a2a84f', seed + 4, 'moss')),
    wood: canvasTexture(256, (c, s) => brushCanvas(c, s, '#644438', '#b17a54', seed + 5, 'wood')),
    cloth: canvasTexture(256, (c, s) => brushCanvas(c, s, '#b54135', '#ea6f4d', seed + 6, 'cloth')),
    leaf: canvasTexture(256, (c, s) => brushCanvas(c, s, '#2f6653', '#a6b54b', seed + 7, 'moss')),
    brass: canvasTexture(256, (c, s) => brushCanvas(c, s, '#96622c', '#f1c46e', seed + 8, 'grain')),
    soil: canvasTexture(256, (c, s) => brushCanvas(c, s, '#3f302d', '#855f45', seed + 9, 'moss')),
    water: canvasTexture(256, (c, s) => brushCanvas(c, s, '#1f6676', '#8ed7cf', seed + 10, 'water')),
    pearl: canvasTexture(256, (c, s) => brushCanvas(c, s, '#b9a6cc', '#f7e7d6', seed + 11, 'daub')),
    // Near-white mottles for the district palette colours that used to be flat
    // fills: the material colour still sets the hue, the canvas adds snow
    // drifts, coral pores, jade dapple and sulfur crust.
    snow: canvasTexture(256, (c, s) => brushCanvas(c, s, '#eef0f6', '#ffffff', seed + 12, 'daub')),
    coral: canvasTexture(256, (c, s) => brushCanvas(c, s, '#f4ece8', '#ffffff', seed + 13, 'daub')),
    jade: canvasTexture(256, (c, s) => brushCanvas(c, s, '#edf5ef', '#ffffff', seed + 14, 'moss')),
    sulfur: canvasTexture(256, (c, s) => brushCanvas(c, s, '#f6f0e2', '#fffbe8', seed + 15, 'daub')),
    flag: buildFlagTexture(),
  };
  if (!detail) {
    for (const key of ['tile', 'stone', 'brick', 'moss', 'wood', 'cloth', 'leaf', 'brass', 'soil', 'pearl', 'snow', 'coral', 'jade', 'sulfur']) tex[key] = null;
  }

  const std = (name, params) => {
    const m = new THREE.MeshStandardMaterial(params);
    m.name = name;
    if (params.map) {
      params.map.repeat.set(params.repeat?.[0] ?? 2, params.repeat?.[1] ?? 2);
    }
    return m;
  };

  const materials = {
    stoneWet: std('Painterly Wet Stone', {
      color: 0xffdfca, map: tex.tile, roughness: 0.34, metalness: 0.03, vertexColors: false,
    }),
    stoneDark: std('Painterly Dark Stone', {
      color: 0xb8b4ce, map: tex.stone, roughness: 0.72, metalness: 0.02,
    }),
    stonePale: std('Painterly Pale Stone', {
      color: 0xfff2e6, map: tex.stone, roughness: 0.62, metalness: 0.02,
    }),
    brick: std('Painterly Brick', {
      color: 0xffbd9c, map: tex.brick, roughness: 0.68,
    }),
    brickDark: std('Painterly Deep Brick', {
      color: 0xc18e98, map: tex.brick, roughness: 0.76,
    }),
    moss: std('Painterly Moss', {
      color: 0xd0e9a6, map: tex.moss, roughness: 0.95,
    }),
    ground: std('Painterly Earth', {
      color: 0xaaa8bd, map: tex.stone, roughness: 0.92,
    }),
    soil: std('Painterly Soil', {
      color: 0xdbb99d, map: tex.soil, roughness: 0.98,
    }),
    wood: std('Painterly Warm Wood', {
      color: 0xffd0a1, map: tex.wood, roughness: 0.72,
    }),
    woodDark: std('Painterly Dark Wood', {
      color: 0xb39189, map: tex.wood, roughness: 0.82,
    }),
    brass: std('Painterly Brass', {
      color: 0xffe6a3, map: tex.brass, roughness: 0.3, metalness: 0.72, emissive: 0x2b1605, emissiveIntensity: 0.12,
    }),
    copper: std('Oxidized Copper', {
      color: 0xeab493, map: tex.brass, roughness: 0.42, metalness: 0.58,
    }),
    iron: std('Blue-black Iron', {
      color: 0x2b3041, roughness: 0.52, metalness: 0.62,
    }),
    terracotta: std('Glazed Terracotta', {
      color: 0xffc9a8, map: tex.stone, roughness: 0.48, metalness: 0.04,
    }),
    ceramic: std('Warm Ceramic', {
      color: 0xf2dfbb, roughness: 0.46,
    }),
    shell: std('Pearl Shell', {
      color: 0xfff2dd, map: tex.pearl, roughness: 0.55,
    }),
    leaf: std('Wet Leaf', {
      color: 0xbce8c5, map: tex.leaf, roughness: 0.7, side: THREE.DoubleSide,
    }),
    leafGold: std('Saffron Leaf', {
      color: 0xffef96, map: tex.leaf, roughness: 0.68, side: THREE.DoubleSide,
    }),
    leafViolet: std('Violet Leaf', {
      color: 0xd0b1ef, map: tex.leaf, roughness: 0.72, side: THREE.DoubleSide,
    }),
    cloth: std('Woven Red Cloth', {
      color: 0xffc5b3, map: tex.cloth, roughness: 0.84, side: THREE.DoubleSide,
    }),
    clothCream: std('Woven Cream Cloth', {
      color: 0xfff4df, map: tex.cloth, roughness: 0.91, side: THREE.DoubleSide,
    }),
    flag: std('Purl Flag', {
      color: 0xffffff, map: tex.flag ?? tex.cloth, roughness: 0.8, side: THREE.DoubleSide,
    }),
    lamp: std('Warm Lantern Glass', {
      color: 0xffe2a1, emissive: 0xffad42, emissiveIntensity: 2.4, roughness: 0.24,
    }),
    lampCool: std('Cool Lantern Glass', {
      color: 0xc6f7ff, emissive: 0x45bdd7, emissiveIntensity: 2.2, roughness: 0.22,
    }),
    water: new THREE.MeshPhysicalMaterial({
      name: 'Painterly Water',
      color: 0x9be4e0, map: tex.water ?? null, roughness: 0.17, metalness: 0.08,
      transparent: true, opacity: 0.84, clearcoat: 0.65, clearcoatRoughness: 0.18,
      depthWrite: false, side: THREE.DoubleSide,
    }),
    waterDark: new THREE.MeshPhysicalMaterial({
      name: 'Deep Water',
      color: 0x6888c3, map: tex.water ?? null, roughness: 0.22, metalness: 0.1,
      transparent: true, opacity: 0.9, clearcoat: 0.55, depthWrite: false,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      // No `transmission`: any transmissive material makes three.js render the
      // whole scene a second time into a transmission buffer, which halved the
      // frame rate wherever greenhouse panes or glass rails were in view. A
      // clearcoated translucent sheet reads the same at this scale.
      name: 'Botanical Glass',
      color: 0xa6d2d5, roughness: 0.12, metalness: 0.02,
      transparent: true, opacity: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.18, depthWrite: false, side: THREE.DoubleSide,
    }),
    glassWarm: new THREE.MeshPhysicalMaterial({
      name: 'Amber Glass',
      color: 0xf6b062, roughness: 0.16, metalness: 0.02,
      transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide,
    }),
    glow: new THREE.MeshBasicMaterial({ name: 'Luminous Core', color: 0xffd36a }),
    glowCool: new THREE.MeshBasicMaterial({ name: 'Luminous Water', color: 0x7ce9da }),
    snow: std('Blue Snow', {
      color: 0xe4e8ff, map: tex.snow ?? null, roughness: 0.72, metalness: 0.02, emissive: 0x24264b, emissiveIntensity: 0.18,
    }),
    ice: new THREE.MeshPhysicalMaterial({
      name: 'Sea Ice', color: 0x9aabed, roughness: 0.2, transparent: true, opacity: 0.72,
      metalness: 0.02, clearcoat: 0.7, side: THREE.DoubleSide, depthWrite: false,
    }),
    salt: std('Salt Formations', {
      color: 0xffeae0, map: tex.stone, roughness: 0.58,
    }),
    coral: std('Coral Red', {
      color: 0xff9074, map: tex.coral ?? null, roughness: 0.64, emissive: 0x5a1710, emissiveIntensity: 0.32,
    }),
    jade: std('Orchard Jade', {
      color: 0x8aebbd, map: tex.jade ?? null, roughness: 0.58, emissive: 0x103a2e, emissiveIntensity: 0.16,
    }),
    violet: std('Violet Stone', {
      color: 0xb6a2ea, map: tex.stone, roughness: 0.64,
    }),
    sulfur: std('Sulfur Light', {
      color: 0xffdd63, map: tex.sulfur ?? null, emissive: 0xc78b1f, emissiveIntensity: 1.0, roughness: 0.44,
    }),
  };

  // Useful metadata without relying on non-standard properties.
  materials.userData = {
    owned: true,
    textures: Object.values(tex).filter(Boolean),
    updateWater(time) {
      for (const key of ['tile', 'water', 'moss', 'stone']) {
        const t = tex[key];
        if (!t) continue;
        if (key === 'water') {
          t.offset.x = (time * 0.011) % 1;
          t.offset.y = (Math.sin(time * 0.14) * 0.012) % 1;
        }
      }
    },
    dispose() {
      for (const v of Object.values(materials)) {
        if (v && v.isMaterial) v.dispose();
      }
      for (const t of Object.values(tex)) if (t) t.dispose();
    },
  };
  return materials;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

function makeCache() {
  return {
    geo: new Map(),
    cache(key, make) {
      if (!this.geo.has(key)) this.geo.set(key, make());
      return this.geo.get(key);
    },
  };
}

function addMesh(parent, geometry, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addGroup(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function markAnimate(root, fn) {
  root.userData.animate = fn;
  return root;
}

function createLeafGeometry() {
  // A pointed, slightly folded leaf with a central crease.
  const shape = new THREE.BufferGeometry();
  const pos = new Float32Array([
    0, 0, 0,
    -0.14, 0.26, 0.035,
    0, 0.72, 0,
    0.14, 0.26, 0.035,
    0, 0.38, -0.035,
  ]);
  const idx = [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4];
  shape.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  shape.setIndex(idx);
  shape.computeVertexNormals();
  return shape;
}

function createFanLeafGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.35, 0.12, -0.52, 0.56, -0.16, 0.74);
  shape.bezierCurveTo(-0.04, 0.78, 0.04, 0.78, 0.16, 0.74);
  shape.bezierCurveTo(0.52, 0.56, 0.35, 0.12, 0, 0);
  const g = new THREE.ShapeGeometry(shape, 9);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    p.setZ(i, Math.abs(x) * 0.28 + Math.sin(y * 5) * 0.018);
  }
  g.computeVertexNormals();
  return g;
}

function cylinderBetween(a, b, r0, r1, material, parent, radial = 8, shadow = true) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const delta = end.clone().sub(start);
  const length = delta.length();
  const geo = new THREE.CylinderGeometry(r1, r0, length, radial, 1);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function tubeFromPoints(points, radius, material, parent, tubularSegments = 20, radialSegments = 5) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  return addMesh(parent, geo, material);
}

function buildFlagMesh(materials) {
  const nx = 9;
  const ny = 5;
  const geo = new THREE.PlaneGeometry(0.68, 0.32, nx, ny);
  const pos = geo.attributes.position;
  const base = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    // PlaneGeometry is centered; move attachment edge to x=0 and shape the
    // trailing swallowtail without losing the simulation grid.
    let x = pos.getX(i) + 0.34;
    let y = pos.getY(i);
    const t = Math.max(0, (x - 0.43) / 0.25);
    if (t > 0) {
      y *= 1 - t * 0.52 * (1 - Math.min(1, Math.abs(y) / 0.16));
    }
    y -= x * 0.11;
    pos.setXYZ(i, x, y, 0);
    base[i * 3] = x;
    base[i * 3 + 1] = y;
    base[i * 3 + 2] = 0;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3).fill(1), 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, materials.flag);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.userData.flagBase = base;
  return mesh;
}

function animateFlag(mesh, time, wind = 1) {
  const pos = mesh.geometry.attributes.position;
  const base = mesh.userData.flagBase;
  for (let i = 0; i < pos.count; i++) {
    const x = base[i * 3];
    const y = base[i * 3 + 1];
    const k = Math.min(1, x / 0.68);
    const z = Math.sin(x * 11.5 - time * 4.4 * wind + y * 3.2) * 0.085 * k
      + Math.sin(x * 21 + time * 2.1) * 0.026 * k;
    const wy = y + Math.sin(time * 3.1 + x * 8) * 0.018 * k;
    pos.setXYZ(i, x, wy, z);
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

// ---------------------------------------------------------------------------
// Purl
// ---------------------------------------------------------------------------

export function createPurl(opts = {}) {
  const mat = opts.materials ?? createPainterlyMaterials({ seed: 901, detail: opts.detail !== false });
  const cache = makeCache();
  const root = new THREE.Group();
  root.name = 'Purl';
  const coatTex = purlGrainTexture(9311, 'weave');
  const hairTex = purlGrainTexture(9312, 'hair');
  const skinTex = purlGrainTexture(9313, 'grain');

  // Slightly lifted coat with a soft self-lit bounce so the small keeper stays
  // legible against dark gutters, wet brick and night air.
  const deepBlue = new THREE.MeshStandardMaterial({ color: 0x33476f, roughness: 0.84, emissive: 0x121c33, emissiveIntensity: 0.55, map: coatTex });
  const deepBlueLight = new THREE.MeshStandardMaterial({ color: 0x4a6096, roughness: 0.84, emissive: 0x16223e, emissiveIntensity: 0.5, map: coatTex });
  const skin = new THREE.MeshStandardMaterial({ color: 0xf8e2b4, roughness: 0.7, emissive: 0x6a4620, emissiveIntensity: 0.3, map: skinTex });
  const innerFold = new THREE.MeshStandardMaterial({
    color: 0xb9a6cc, roughness: 0.56, metalness: 0.05, emissive: 0x2c183c, emissiveIntensity: 0.18, map: coatTex,
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x16151e, roughness: 0.16, clearcoat: 0.8 });
  const catchMat = new THREE.MeshBasicMaterial({ color: 0xfff0c2 });
  const footMat = new THREE.MeshStandardMaterial({ color: 0xb9622f, roughness: 0.78, emissive: 0x2c1508, emissiveIntensity: 0.25, map: skinTex });
  const creamTip = new THREE.MeshStandardMaterial({ color: 0xffefc4, roughness: 0.62, emissive: 0x4b2b0e, emissiveIntensity: 0.16, map: hairTex });
  // Soft face inks: warm umber brows, a plum-rose smile and a faint blush so
  // the keeper reads as gentle rather than worried. There is deliberately no
  // dark silhouette outline shell any more: the coat and skin carry their own
  // emissive lift, so Purl stays legible without an inked border.
  const browMat = new THREE.MeshStandardMaterial({ color: 0x8d6a52, roughness: 0.92, emissive: 0x2a1a10, emissiveIntensity: 0.2 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x8a4a48, roughness: 0.85, emissive: 0x351414, emissiveIntensity: 0.25 });
  const blushMat = new THREE.MeshStandardMaterial({ color: 0xf0a48c, roughness: 0.95, emissive: 0x6a2f22, emissiveIntensity: 0.3 });
  // Leaf-bud bloom, worn leather and boot tones from the model plate: cream
  // petals with a warmer peach and a toasted inner shade, a brown belt/strap
  // leather, a lighter rolled boot cuff and a warm glass orb for the pack.
  const petalCream = new THREE.MeshStandardMaterial({ color: 0xfbe5ba, vertexColors: true, roughness: 0.62, emissive: 0x623e16, emissiveIntensity: 0.3, map: hairTex });
  const petalPeach = new THREE.MeshStandardMaterial({ color: 0xf5d2a0, vertexColors: true, roughness: 0.66, emissive: 0x54330f, emissiveIntensity: 0.28, map: hairTex });
  const petalShade = new THREE.MeshStandardMaterial({ color: 0xd9a777, vertexColors: true, roughness: 0.72, emissive: 0x2e1808, emissiveIntensity: 0.2, map: hairTex });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x7d4d28, roughness: 0.82, emissive: 0x24120a, emissiveIntensity: 0.22, map: skinTex });
  const bootCuff = new THREE.MeshStandardMaterial({ color: 0xc98146, roughness: 0.74, emissive: 0x301808, emissiveIntensity: 0.25, map: skinTex });
  const bootSole = new THREE.MeshStandardMaterial({ color: 0x6a3a1e, roughness: 0.9, emissive: 0x1c0c04, emissiveIntensity: 0.2, map: skinTex });
  const orbMat = new THREE.MeshStandardMaterial({ color: 0xffe6a8, roughness: 0.2, emissive: 0xffa94a, emissiveIntensity: 1.5 });
  const flagMat = mat.flag.clone();
  flagMat.color.set(0xffffff);
  flagMat.emissive = new THREE.Color(0x451109);
  flagMat.emissiveIntensity = 0.5;
  const localMats = [deepBlue, deepBlueLight, skin, innerFold, eyeMat, catchMat, footMat, creamTip, browMat, mouthMat, blushMat, flagMat, petalCream, petalPeach, petalShade, beltMat, bootCuff, bootSole, orbMat];

  const bodyRoot = addGroup(root);
  const bob = addGroup(bodyRoot);

  // Compact jacket-shaped body.
  const bodyProfile = [
    new THREE.Vector2(0.04, 0.09),
    new THREE.Vector2(0.17, 0.12),
    new THREE.Vector2(0.22, 0.25),
    new THREE.Vector2(0.20, 0.38),
    new THREE.Vector2(0.14, 0.47),
    new THREE.Vector2(0.07, 0.5),
  ];
  const bodyGeo = cache.cache('body', () => new THREE.LatheGeometry(bodyProfile, 16));
  addMesh(bob, bodyGeo, deepBlue);
  // Front seam, three brass buttons and the worn leather belt with its buckle.
  const seam = addMesh(bob, cache.cache('seam', () => new THREE.BoxGeometry(0.018, 0.2, 0.012)), deepBlueLight, 0, 0.36, 0.2, false);
  seam.rotation.x = -0.14;
  for (const [by, bz, br] of [[0.3, 0.22, 0.022], [0.385, 0.204, 0.021], [0.448, 0.162, 0.016]]) {
    addMesh(bob, cache.cache(`button:${br}`, () => new THREE.SphereGeometry(br, 8, 6)), mat.brass, 0.0, by, bz, false);
  }
  const belt = addMesh(bob, cache.cache('belt', () => new THREE.TorusGeometry(0.224, 0.021, 6, 20)), beltMat, 0, 0.24, 0, false);
  belt.rotation.x = Math.PI / 2;
  addMesh(bob, cache.cache('buckle', () => new THREE.BoxGeometry(0.078, 0.06, 0.026)), mat.brass, 0, 0.24, 0.236, false);
  addMesh(bob, cache.cache('bucklePin', () => new THREE.BoxGeometry(0.04, 0.028, 0.014)), beltMat, 0, 0.24, 0.251, false);
  // Fluffy coat trim: a fur collar around the neck and a hem of soft tufts.
  const fluffGeo = cache.cache('fluff', () => new THREE.SphereGeometry(1, 7, 5));
  const fluff = (x, y, z, r, material = deepBlueLight) => {
    const tuft = addMesh(bob, fluffGeo, material, x, y, z, false);
    tuft.scale.set(r, r * 0.86, r);
    return tuft;
  };
  const collar = addMesh(bob, cache.cache('collar', () => new THREE.TorusGeometry(0.135, 0.04, 7, 18)), deepBlue, 0, 0.48, 0, false);
  collar.rotation.x = Math.PI / 2;
  for (let i = 0; i < 13; i += 1) {
    const a = (i / 13) * TAU + 0.24;
    fluff(Math.sin(a) * 0.148, 0.484 + Math.sin(a * 3) * 0.008, Math.cos(a) * 0.148, 0.05 + (i % 3) * 0.006);
  }
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * TAU + 0.1;
    fluff(Math.sin(a) * 0.176, 0.118 + Math.sin(a * 2) * 0.008, Math.cos(a) * 0.176, 0.04 + (i % 2) * 0.008);
  }

  // Head: pear turned from a folded shell, widest just above the collar.
  const headPivot = addGroup(bob, 0, 0.46, 0.015);
  const head = addGroup(headPivot);
  const headProfile = [
    new THREE.Vector2(0.06, -0.04),
    new THREE.Vector2(0.24, 0.01),
    new THREE.Vector2(0.28, 0.1),
    new THREE.Vector2(0.262, 0.19),
    new THREE.Vector2(0.215, 0.275),
    new THREE.Vector2(0.135, 0.34),
    new THREE.Vector2(0.04, 0.385),
  ];
  const headGeo = cache.cache('head', () => new THREE.LatheGeometry(headProfile, 16));
  addMesh(head, headGeo, skin);
  // Soft leaf-bud head (plates 06/19): ONE warm cream bulb with six broad
  // petals wrapping it from the base up to a soft, slightly off-centre crown.
  // The petals share the bulb's warm cream/peach tones and carry baked shading
  // (darker root and cupped edges) so the head reads as a single bud first and
  // the petal layers appear second, at gameplay scale and in close-up.
  const petalGeo = (len, w, curl, bend) => cache.cache(`petal2:${len.toFixed(2)}:${w.toFixed(2)}:${curl.toFixed(2)}:${bend.toFixed(2)}`, () => {
    const segs = 8, cols = 6;
    const pos = [], col = [], idx = [];
    for (let i = 0; i <= segs; i += 1) {
      const v = i / segs;
      const hw = w * Math.pow(Math.sin(Math.PI * (0.2 + 0.8 * v)), 0.72);
      for (let j = 0; j <= cols; j += 1) {
        const u = (j / cols) * 2 - 1;
        pos.push(u * hw, v * len, -curl * (u * u) * hw - bend * v * v * len);
        // Baked soft shading: darker at the root and along the cupped edges
        // (the seam between petal layers), warm cream toward the tip.
        const edge = Math.pow(Math.abs(u), 2.4);
        const root = Math.pow(1 - v, 2.2);
        const k = Math.max(0.5, Math.min(1, 1 - 0.42 * edge - 0.4 * root + 0.06 * v));
        col.push(k, k * 0.97, k * 0.9);
      }
    }
    for (let i = 0; i < segs; i += 1) for (let j = 0; j < cols; j += 1) {
      const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  });
  const petals = [];
  const addPetal = (deg, r, y, len, w, tilt, curl, bend, material, name = 'petal') => {
    const a = (deg * Math.PI) / 180;
    const pivot = addGroup(head, Math.sin(a) * r, y, Math.cos(a) * r);
    pivot.rotation.y = a; // local +z points outward from the head axis
    const mesh = addMesh(pivot, petalGeo(len, w, curl, bend), material, 0, 0, 0);
    mesh.rotation.x = tilt;
    mesh.name = name;
    petals.push(mesh);
    return mesh;
  };
  // Two broad side petals wrap the bulb and end in soft side points.
  for (const [deg, mat] of [[-48, petalPeach], [48, petalCream]]) {
    addPetal(deg, 0.25, 0.0, 0.5, 0.28, 0.3, 1.0, 0.24, mat, 'petalSide');
  }
  // Two back petals rise a touch higher behind them.
  for (const [deg, mat] of [[-132, petalCream], [132, petalPeach]]) {
    addPetal(deg, 0.24, 0.0, 0.52, 0.29, 0.2, 1.0, 0.2, mat, 'petalBack');
  }
  // The front-centre petal is the main soft tip, a touch off-centre; the
  // back-centre petal is its twin just behind it.
  addPetal(5, 0.17, 0.1, 0.38, 0.24, 0.24, 0.7, 0.3, petalCream, 'petalCrown');
  addPetal(175, 0.15, 0.08, 0.42, 0.25, 0.2, 0.7, 0.25, petalPeach, 'petalCrownBack');
  // A small toasted inner fold tucked between the crown petals.
  addPetal(-16, 0.07, 0.25, 0.16, 0.08, 0.1, 0.3, 0.18, petalShade, 'petalTip');
  // Soft leaf veins / seams down the bulb: warm tan lines between the layers.
  const bulbR = (y) => {
    for (let i = 1; i < headProfile.length; i += 1) {
      if (y <= headProfile[i].y) {
        const a = headProfile[i - 1], b = headProfile[i];
        const t = Math.max(0, Math.min(1, (y - a.y) / Math.max(1e-5, b.y - a.y)));
        return a.x + (b.x - a.x) * t;
      }
    }
    return 0.04;
  };
  const veinMat = new THREE.MeshStandardMaterial({ color: 0xb07c4a, roughness: 0.85, emissive: 0x301c0a, emissiveIntensity: 0.24 });
  localMats.push(veinMat);
  for (const [azDeg, y0, y1] of [[-72, 0.37, 0.05], [72, 0.37, 0.05], [-32, 0.25, 0.03], [32, 0.25, 0.03]]) {
    const az = (azDeg * Math.PI) / 180;
    const pts = [];
    for (let i = 0; i <= 8; i += 1) {
      const y = y0 + (y1 - y0) * (i / 8);
      const r = bulbR(y) * 1.012 + 0.006;
      pts.push([Math.sin(az) * r, y, Math.cos(az) * r]);
    }
    const vein = tubeFromPoints(pts, 0.01, veinMat, head, 18, 5);
    vein.name = 'budVein';
    vein.castShadow = false;
  }

  // A soft, docile face: big round dark eyes with generous catchlights, low
  // relaxed arched brows, a tiny rose smile and a blush on each cheek. The old
  // inward-slanted dark brow bars read as angry and are gone.
  const eyeParts = [];
  for (const x of [-0.088, 0.088]) {
    const eye = addMesh(head, cache.cache('eye', () => new THREE.SphereGeometry(0.043, 12, 9)), eyeMat, x, 0.158, 0.243, false);
    eye.scale.set(0.92, 1.06, 0.5);
    const glint = addMesh(head, cache.cache('glint', () => new THREE.SphereGeometry(0.013, 7, 5)), catchMat, x - 0.012, 0.176, 0.262, false);
    glint.scale.set(1, 1, 0.55);
    glint.name = x < 0 ? 'eyeGlintL' : 'eyeGlintR';
    const glintSmall = addMesh(head, cache.cache('glintSmall', () => new THREE.SphereGeometry(0.006, 6, 5)), catchMat, x + 0.013, 0.142, 0.262, false);
    glintSmall.name = x < 0 ? 'eyeGlintSmL' : 'eyeGlintSmR';
    eyeParts.push({ eye, glint, glintSmall, eyeY: 1.06, glintZ: 0.55 });
  }
  // Relaxed arched brows, level over each eye: a calm, open expression.
  const browGeo = cache.cache('browArc', () => new THREE.TorusGeometry(0.036, 0.006, 6, 10, 1.35));
  for (const side of [-1, 1]) {
    const brow = addMesh(head, browGeo, browMat, side * 0.088, 0.186, 0.224, false);
    brow.rotation.set(-0.32, side * 0.12, Math.PI / 2 - 0.675);
    brow.name = side < 0 ? 'browL' : 'browR';
  }
  // Content little smile: the bottom arc of a circle with the corners lifted.
  const smile = addMesh(head, cache.cache('smileArc', () => new THREE.TorusGeometry(0.062, 0.0075, 6, 12, 1.0)), mouthMat, 0, 0.152, 0.279, false);
  smile.rotation.set(-0.12, 0, Math.PI * 1.5 - 0.5);
  smile.name = 'smile';
  // Blush: two soft rose ovals hugging the cheeks.
  const blushGeo = cache.cache('blush', () => new THREE.SphereGeometry(0.032, 10, 7));
  for (const side of [-1, 1]) {
    const blush = addMesh(head, blushGeo, blushMat, side * 0.155, 0.105, 0.237, false);
    blush.scale.set(1.05, 0.62, 0.25);
    blush.rotation.y = side * 0.59;
    blush.name = side < 0 ? 'blushL' : 'blushR';
  }

  // Two long dark-wire antennae arching up and out of the crown like the
  // model plate, each ending in a cream teardrop bud.
  // The wire is three overlapping sections with joint beads, seated with a
  // small base bead on the crown, so it reads as one continuous antenna from
  // the film camera as well as in close-up. A cream bead welds the wire to
  // its teardrop bud; the wire tone is warmed so it stays legible against
  // the grey film grade and dark foliage.
  const antennaMat = new THREE.MeshStandardMaterial({ color: 0x6a4a35, roughness: 0.62, emissive: 0x2a1a10, emissiveIntensity: 0.4 });
  localMats.push(antennaMat);
  // The base sits a touch forward on the crown so the antennae arch over the
  // brow and stay in front of the flag cloth that hangs behind the right shoulder.
  const feelerBase = { L: [-0.07, 0.38, 0.045], R: [0.07, 0.38, 0.045] };
  const feelerJointGeo = cache.cache('feelerJoint', () => new THREE.SphereGeometry(1, 7, 5));
  const feelers = {};
  for (const side of ['L', 'R']) {
    const dir = side === 'L' ? -1 : 1;
    const pivot = addGroup(head, ...feelerBase[side]);
    const seat = addMesh(pivot, feelerJointGeo, antennaMat, 0, 0.004, 0, false);
    seat.scale.setScalar(0.024);
    const seg1 = addGroup(pivot);
    cylinderBetween([0, 0, 0], [dir * 0.035, 0.15, 0.0], 0.022, 0.016, antennaMat, seg1, 6);
    const elbow1 = addMesh(seg1, feelerJointGeo, antennaMat, dir * 0.035, 0.15, 0, false);
    elbow1.scale.setScalar(0.0165);
    const seg2 = addGroup(seg1, dir * 0.035, 0.15, 0.0);
    cylinderBetween([0, 0, 0], [dir * 0.06, 0.115, 0.01], 0.016, 0.011, antennaMat, seg2, 6);
    const elbow2 = addMesh(seg2, feelerJointGeo, antennaMat, dir * 0.06, 0.115, 0.01, false);
    elbow2.scale.setScalar(0.0115);
    const seg3 = addGroup(seg2, dir * 0.06, 0.115, 0.01);
    cylinderBetween([0, 0, 0], [dir * 0.055, 0.075, 0.012], 0.011, 0.007, antennaMat, seg3, 6);
    const weld = addMesh(seg3, feelerJointGeo, creamTip, dir * 0.056, 0.077, 0.012, false);
    weld.scale.setScalar(0.0105);
    const leaf = addMesh(seg3, cache.cache('feelerTip', () => new THREE.SphereGeometry(0.036, 10, 7)), creamTip, dir * 0.058, 0.088, 0.014);
    leaf.scale.set(0.74, 1.58, 0.52);
    leaf.rotation.z = dir * -0.32;
    leaf.name = side === 'L' ? 'feelerBudL' : 'feelerBudR';
    feelers[side] = { pivot, seg1, seg2, seg3 };
  }

  // Arms and mittens.
  const arms = {};
  for (const side of ['L', 'R']) {
    const dir = side === 'L' ? -1 : 1;
    const pivot = addGroup(bob, dir * 0.205, 0.39, 0.015);
    const upper = addMesh(pivot, cache.cache('armUpper', () => new THREE.CapsuleGeometry(0.052, 0.13, 4, 8)), deepBlue, dir * 0.03, -0.09, 0.02);
    upper.rotation.z = dir * -0.25;
    const forearm = addGroup(pivot, dir * 0.055, -0.175, 0.04);
    const lower = addMesh(forearm, cache.cache('armLower', () => new THREE.CapsuleGeometry(0.045, 0.10, 4, 8)), deepBlueLight, 0, -0.06, 0);
    lower.rotation.z = dir * 0.18;
    const mitten = addMesh(forearm, cache.cache('mitten', () => new THREE.SphereGeometry(0.064, 10, 7)), deepBlue, dir * 0.02, -0.145, 0.025);
    mitten.scale.set(0.92, 1.05, 0.72);
    const thumb = addMesh(forearm, cache.cache('thumb', () => new THREE.SphereGeometry(0.032, 8, 6)), deepBlue, dir * -0.035, -0.125, 0.052);
    thumb.scale.set(0.8, 1.1, 0.75);
    const cuff = addMesh(forearm, cache.cache('armCuff', () => new THREE.TorusGeometry(0.05, 0.022, 6, 12)), deepBlueLight, 0, -0.086, 0.006, false);
    cuff.rotation.x = Math.PI / 2;
    arms[side] = { pivot, forearm, mitten };
  }

  // Short legs and broad orange-brown feet with a rear toe. The soles sit
  // ~2 cm below the root origin because the renderer stands Purl on
  // ground + 0.025 m, so the planted sole meets the paving exactly.
  const FOOT = { restY: 0.115, fy: -0.10, hy: 0.088 * 0.42, fz: 0.075, hz: 0.088 * 1.5 };
  const feet = {};
  for (const side of ['L', 'R']) {
    const dir = side === 'L' ? -1 : 1;
    const pivot = addGroup(bodyRoot, dir * 0.09, FOOT.restY, 0);
    const leg = addMesh(pivot, cache.cache('leg', () => new THREE.CylinderGeometry(0.044, 0.052, 0.13, 8)), mat.woodDark, 0, -0.04, 0);
    leg.castShadow = true;
    const foot = addMesh(pivot, cache.cache('foot', () => new THREE.SphereGeometry(0.088, 10, 7)), footMat, dir * 0.018, FOOT.fy, FOOT.fz);
    foot.scale.set(1.0, 0.42, 1.5);
    const toe = addMesh(pivot, cache.cache('toe', () => new THREE.SphereGeometry(0.035, 8, 6)), footMat, dir * 0.018, -0.098, -0.025);
    toe.scale.set(0.86, 0.7, 1.35);
    // Chunkier boot: shaft, rolled leather cuff and a dark sole. The sole sits
    // exactly on the old lowest point of the foot (FOOT.fy - FOOT.hy) so the
    // planted contact maths below is unchanged.
    const bootShaft = addMesh(pivot, cache.cache('bootShaft', () => new THREE.CylinderGeometry(0.056, 0.07, 0.085, 9)), footMat, 0, -0.058, 0.012);
    bootShaft.castShadow = true;
    const bootRoll = addMesh(pivot, cache.cache('bootRoll', () => new THREE.TorusGeometry(0.06, 0.026, 6, 12)), bootCuff, 0, -0.014, 0.012, false);
    bootRoll.rotation.x = Math.PI / 2;
    const soleMesh = addMesh(pivot, cache.cache('bootSoleGeo', () => new THREE.BoxGeometry(0.15, 0.018, 0.25)), bootSole, dir * 0.018, -0.128, 0.075, false);
    soleMesh.name = 'sole';
    feet[side] = { pivot, foot };
  }
  // Lowest point of the sole for a given ankle roll around x; used to keep
  // the planted foot's heel (toe-up) or toe (toe-down) on the ground.
  const soleLowest = (rot) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    const y0 = FOOT.fy - FOOT.hy;
    const front = y0 * c - (FOOT.fz + FOOT.hz) * s;
    const back = y0 * c - (FOOT.fz - FOOT.hz) * s;
    return Math.min(front, back);
  };
  const soleFlat = soleLowest(0);

  // Brass receiver and folding wings on Purl's back.
  const receiver = addGroup(bob, 0, 0.34, -0.19);
  const pack = addMesh(receiver, cache.cache('pack', () => new THREE.BoxGeometry(0.245, 0.30, 0.13)), mat.brass, 0, 0, 0);
  const packLid = addMesh(receiver, cache.cache('packLid', () => new THREE.CylinderGeometry(0.075, 0.11, 0.085, 8)), mat.terracotta, 0, 0.185, -0.02);
  const lens = addMesh(receiver, cache.cache('receiverLens', () => new THREE.SphereGeometry(0.055, 10, 7)), mat.lampCool, 0, 0.01, -0.082, false);
  lens.scale.set(1, 1, 0.45);
  const wingL = addGroup(receiver, -0.145, 0.03, -0.015);
  const wingR = addGroup(receiver, 0.145, 0.03, -0.015);
  const wingGeo = cache.cache('packWing', () => new THREE.BoxGeometry(0.13, 0.22, 0.025));
  addMesh(wingL, wingGeo, mat.brass, -0.055, 0, 0);
  addMesh(wingR, wingGeo, mat.brass, 0.055, 0, 0);
  wingL.rotation.z = 0.22;
  wingR.rotation.z = -0.22;
  for (let i = 0; i < 4; i++) {
    addMesh(receiver, cache.cache('rivet', () => new THREE.SphereGeometry(0.011, 6, 5)), mat.brass, i % 2 ? 0.085 : -0.085, -0.095 + Math.floor(i / 2) * 0.17, -0.074, false);
  }
  tubeFromPoints([[0.065, 0.20, 0], [0.085, 0.31, -0.01], [0.035, 0.39, -0.025]], 0.012, mat.brass, receiver, 10, 5);
  // A little glass lantern orb on top of the pack, cradled by a brass ring
  // and handle, plus two worn shoulder straps across the front.
  const packHandle = addMesh(receiver, cache.cache('packHandle', () => new THREE.TorusGeometry(0.055, 0.013, 5, 10, Math.PI)), mat.brass, 0, 0.232, -0.03, false);
  packHandle.name = 'packHandle';
  const orbHolder = addGroup(receiver, 0, 0.362, 0.0);
  addMesh(orbHolder, cache.cache('orbCup', () => new THREE.CylinderGeometry(0.04, 0.06, 0.036, 8)), mat.brass, 0, -0.095, 0, false);
  addMesh(orbHolder, cache.cache('orbRing', () => new THREE.TorusGeometry(0.07, 0.011, 5, 14)), mat.brass, 0, 0.002, 0, false).rotation.x = Math.PI / 2;
  const orb = addMesh(orbHolder, cache.cache('orb', () => new THREE.SphereGeometry(0.066, 12, 9)), orbMat, 0, 0, 0, false);
  orb.name = 'packOrb';
  addMesh(orbHolder, cache.cache('orbFinial', () => new THREE.SphereGeometry(0.02, 8, 6)), mat.brass, 0, 0.074, 0, false);
  for (const side of [-1, 1]) {
    tubeFromPoints([[side * 0.1, 0.43, -0.17], [side * 0.125, 0.475, -0.06], [side * 0.125, 0.425, 0.085], [side * 0.105, 0.345, 0.175]], 0.016, beltMat, bob, 16, 5);
    addMesh(bob, cache.cache('strapBuckle', () => new THREE.BoxGeometry(0.036, 0.03, 0.02)), mat.brass, side * 0.118, 0.4, 0.125, false);
  }

  // Flag pole in a small socket at Purl's own right shoulder, set behind the
  // shoulder and taller than before so the cloth hangs above and behind the
  // antennae rather than across them: the hem used to sit level with the
  // feeler tips and cover the left antenna from the three-quarter camera.
  const flagPivot = addGroup(bob, -0.245, 0.41, -0.075);
  const socket = addMesh(flagPivot, cache.cache('flagSocket', () => new THREE.TorusGeometry(0.037, 0.014, 6, 12)), mat.brass, 0.04, 0.02, 0);
  socket.rotation.x = Math.PI / 2;
  const pole = addMesh(flagPivot, cache.cache('flagPole', () => new THREE.CylinderGeometry(0.012, 0.016, 1.48, 7)), mat.brass, 0.0, 0.71, 0);
  pole.rotation.z = -0.055;
  const finial = addMesh(flagPivot, cache.cache('poleFinial', () => new THREE.SphereGeometry(0.038, 9, 7)), mat.brass, -0.041, 1.448, 0);
  const flag = buildFlagMesh({ flag: flagMat });
  flag.position.set(-0.03, 1.26, 0);
  flagPivot.add(flag);
  // The cream blossoms are painted into the flag cloth itself (buildFlagTexture)
  // so they ripple with the waves instead of floating as pale blobs in front.

  // Three iridescent stones in the brass receiver, modest glints on the silhouette.
  for (let i = 0; i < 3; i++) {
    addMesh(receiver, cache.cache('receiverStone', () => new THREE.IcosahedronGeometry(0.018, 0)), mat.lampCool, -0.06 + i * 0.06, -0.165, -0.06, false);
  }

  root.userData.rig = {
    root,
    body: bob,
    head: headPivot,
    armL: arms.L,
    armR: arms.R,
    footL: feet.L,
    footR: feet.R,
    feelerL: feelers.L,
    feelerR: feelers.R,
    flag,
    flagPivot,
    pole,
    finial,
    socket,
    receiver,
    pack,
    wingL,
    wingR,
    petals,
    orb,
    orbHolder,
  };
  root.userData.materials = { mat, localMats };
  root.userData.height = 1.25;
  root.userData.isPurl = true;
  root.userData.carrying = false;
  root.userData.flagVisible = true;
  root.userData.wet = false;
  root.userData.walkPhase = 0;
  root.userData.walkBlend = 0;
  root.userData.swimBlend = 0;
  root.userData.lastTime = null;

  const rest = {
    armLZ: arms.L.pivot.rotation.z,
    armRZ: arms.R.pivot.rotation.z,
    flagBaseY: flag.position.y,
    headBaseY: headPivot.position.y,
  };

  // --- Rare clumsy trip --------------------------------------------------
  // Purl walks a lot, then once in a while catches a toe, tips forward onto
  // the hands and face, wiggles for a moment and hops back up. The whole
  // thing is self-contained in animate(): it only needs the walked speed.
  const FALL = { stumble: 0.16, drop: 0.26, lie: 0.52, rise: 0.46, settle: 0.14 };
  const FALL_TOTAL = FALL.stumble + FALL.drop + FALL.lie + FALL.rise + FALL.settle;
  const FALL_PITCH = 1.2; // ~69 degrees forward: the big head rests on the ground
  const FALL_LIFT = 0.172; // body rises this much so the head (not the torso) rests on the paving
  const fall = { active: false, t: 0, side: 1, pitch: 0, weight: 0, hop: 0 };
  const rescheduleTrip = () => {
    root.userData.tripIn = 35 + Math.random() * 35; // moving seconds until the next stumble
  };
  rescheduleTrip();
  root.userData.fall = fall;
  root.userData.tripping = false;
  root.userData.movingFor = 0;
  // One-shot gestures any caller may trigger: a little hop and a flag wave.
  const gesture = { hopT: -1, waveT: -1 };
  root.userData.hop = () => { if (gesture.hopT < 0) gesture.hopT = 0; return true; };
  root.userData.wave = () => { gesture.waveT = 0; return true; };
  root.userData.trip = () => {
    if (fall.active) return false;
    fall.active = true;
    fall.t = 0;
    fall.side = Math.random() < 0.5 ? -1 : 1;
    root.userData.tripping = true;
    root.userData.movingFor = 0;
    rescheduleTrip();
    return true;
  };

  const stepFall = (t) => {
    // Returns { pitch, weight, hop } for trip time t in [0, FALL_TOTAL].
    const a = FALL.stumble, b = a + FALL.drop, c = b + FALL.lie, d = c + FALL.rise;
    if (t < a) {
      const u = t / a;
      return { pitch: 0.28 * u * u, weight: u * 0.5, hop: 0.045 * Math.sin(Math.PI * u) };
    }
    if (t < b) {
      const u = (t - a) / FALL.drop;
      return { pitch: 0.28 + (FALL_PITCH - 0.28) * u * u, weight: 0.5 + 0.5 * u, hop: 0.02 * Math.sin(Math.PI * u) };
    }
    if (t < c) {
      const u = (t - b) / FALL.lie;
      const thud = 0.06 * Math.exp(-u * 9) * Math.sin(u * 20); // a little bounce on landing
      return { pitch: FALL_PITCH + thud + 0.012 * Math.sin(u * Math.PI * 3), weight: 1, hop: 0.02 * Math.exp(-u * 10) };
    }
    if (t < d) {
      const u = (t - c) / FALL.rise;
      const e = u * u * (3 - 2 * u);
      return { pitch: FALL_PITCH * (1 - e), weight: 1 - e, hop: 0.085 * Math.sin(Math.PI * u) };
    }
    const u = Math.max(0, Math.min(1, (t - d) / FALL.settle));
    return { pitch: 0, weight: 0, hop: 0.03 * Math.sin(Math.PI * u) * (1 - u) };
  };

  root.userData.animate = (time, speed = 0, airborne = false, swimming = false) => {
    const dt = root.userData.lastTime === null ? 0 : Math.max(0, Math.min(0.1, time - root.userData.lastTime));
    root.userData.lastTime = time;
    const pace = Math.min(1, Math.max(0, speed / 4.55));
    // Run factor (0 at a walk, 1 at a full sprint) drives the skippy bounce,
    // bigger arm pump, swept feelers and flag streaming behind.
    const run = Math.max(0, Math.min(1, (pace - 0.72) / 0.28));
    // Swim blend: 1 while Purl is standing in water (the ferry walk, the
    // dragon pond), eased in and out so the walk pose melts into the stroke.
    const swimTarget = swimming && !airborne && !fall.active ? 1 : 0;
    const prevSwim = root.userData.swimBlend || 0;
    root.userData.swimBlend = prevSwim + (swimTarget - prevSwim) * (dt > 0 ? Math.min(1, dt * 5.5) : 1);
    const swim = root.userData.swimBlend;

    // Rare stumble timer: counts only time actually spent walking or running,
    // so standing still never trips Purl and the first spill comes after a
    // good while on the move. Nobody trips over their own boots while swimming.
    if (!fall.active && !airborne && !swimming && speed > 1.2) {
      root.userData.movingFor += dt;
      if (root.userData.movingFor >= root.userData.tripIn) root.userData.trip();
    }
    let fw = 0, pitch = 0, hop = 0;
    if (fall.active) {
      fall.t += dt;
      if (fall.t >= FALL_TOTAL) {
        fall.active = false;
        fall.t = 0;
        root.userData.tripping = false;
        fw = 0; pitch = 0; hop = 0;
      } else {
        const s = stepFall(fall.t);
        pitch = s.pitch; fw = s.weight; hop = s.hop;
      }
      fall.pitch = pitch; fall.weight = fw; fall.hop = hop;
    }

    // The stepping gait reads clearly already at walking speed (~2.4 m/s):
    // each foot lifts, swings forward and plants while the other stays down.
    const targetBlend = (airborne || fw > 0.4 || swimming) ? 0 : Math.min(1, pace * 1.75);
    const previousBlend = root.userData.walkBlend || 0;
    root.userData.walkBlend = previousBlend + (targetBlend - previousBlend) * (dt > 0 ? Math.min(1, dt * 14) : 1);
    const blend = root.userData.walkBlend;
    // Accumulate stride phase from the speed that was actually walked, so the
    // feet, the body bob and the step sound stay in step (and a blocked step
    // cannot march in place).
    if (blend > 0.02 && !fall.active) root.userData.walkPhase += dt * (5.8 + pace * 5.4);
    const phase = root.userData.walkPhase || 0;
    const swing = Math.sin(phase);            // > 0: left foot planted, right foot swinging forward
    const stride = swing * blend;
    const stride2 = Math.cos(phase) * blend;

    // Idle life: when Purl is standing still and not fallen or in the air the
    // body breathes, shifts weight, looks around and flicks its antennae.
    const idle = Math.max(0, Math.min(1, 1 - blend * 1.6)) * (airborne ? 0 : 1) * (fw > 0.02 ? 0 : 1);
    const breath = Math.sin(time * 1.9) * idle;
    const lookY = Math.sin(time * 0.52) * 0.2 + Math.sin(time * 0.21 + 1.7) * 0.08;
    const shift = Math.sin(time * 0.45) * idle;

    // Body: a real bounce over each planted step (with a lighter skippy
    // second bounce at a sprint), a forward lean, a side sway onto the
    // standing leg and a counter-twist through the shoulders.
    bob.position.y = Math.abs(swing) * 0.06 * blend + run * blend * 0.036 * Math.max(0, Math.sin(phase * 2 - 1.2)) + breath * 0.008 + (airborne ? 0 : Math.sin(time * 1.8) * 0.006);
    bob.position.x = swing * 0.02 * blend + shift * 0.012;
    bob.rotation.z = swing * 0.075 * blend + shift * 0.03;
    bob.rotation.x = (0.085 + 0.02 * Math.sin(phase * 2 + 0.4)) * blend + run * blend * 0.075;
    bob.rotation.y = -swing * 0.10 * blend;
    bob.scale.set(1 - breath * 0.012, 1 + breath * 0.024, 1 - breath * 0.012);

    // Alternating planted steps. Each foot rolls heel-to-toe (toe up at the
    // front, toe down pushing off at the back) and, while it is on the
    // ground, the ankle is raised only as much as the roll needs so the
    // lowest corner of the sole stays planted on the paving. Only the
    // swinging foot leaves the ground, and only by a modest step height.
    if (airborne) {
      // Tucked legs in the air: knees drawn up, one boot a little ahead.
      feet.L.pivot.rotation.x = -0.85;
      feet.R.pivot.rotation.x = -0.6;
      feet.L.pivot.position.y = FOOT.restY + 0.09;
      feet.R.pivot.position.y = FOOT.restY + 0.07;
      feet.L.pivot.position.z = 0.05;
      feet.R.pivot.position.z = -0.03;
    } else {
      for (const side of ['L', 'R']) {
        const phi = phase + (side === 'R' ? Math.PI : 0);
        const s = Math.sin(phi), c = Math.cos(phi);
        const air = Math.max(0, -s); // 1 mid-swing, 0 planted
        // A sprint digs the toe in a little deeper and kicks the boot back.
        const roll = (0.04 - (0.3 + 0.14 * run) * c) * blend;
        const f = feet[side];
        f.pivot.rotation.x = roll;
        f.pivot.position.z = c * (0.105 + 0.022 * run) * blend;
        const contact = Math.max(0, -(soleLowest(roll) - soleFlat));
        f.pivot.position.y = FOOT.restY + air * (0.085 + 0.03 * run) * blend + contact * (1 - air) * blend;
      }
    }

    if (root.userData.carrying) {
      arms.L.pivot.rotation.x = -1.02 + stride * 0.16;
      arms.R.pivot.rotation.x = -1.02 - stride * 0.16;
      arms.L.forearm.rotation.x = -0.68;
      arms.R.forearm.rotation.x = -0.68;
      arms.L.pivot.rotation.z = rest.armLZ - 0.28;
      arms.R.pivot.rotation.z = rest.armRZ + 0.28;
    } else {
      const pump = 0.95 + run * 0.22;
      arms.L.pivot.rotation.x = -stride * pump + (airborne ? -1.25 : 0) + idle * Math.sin(time * 1.4) * 0.03;
      arms.R.pivot.rotation.x = stride * pump + (airborne ? -1.25 : 0) + idle * Math.sin(time * 1.4 + 0.8) * 0.03;
      const flex = 0.2 + Math.abs(stride) * 0.32 + run * blend * 0.42 + (airborne ? 0.35 : 0);
      arms.L.forearm.rotation.x = flex;
      arms.R.forearm.rotation.x = flex;
      arms.L.pivot.rotation.z = rest.armLZ - Math.sin(time * 1.4) * 0.03 - 0.05 * blend + (airborne ? -0.45 : 0);
      arms.R.pivot.rotation.z = rest.armRZ + Math.sin(time * 1.4) * 0.03 + 0.05 * blend + (airborne ? 0.45 : 0);
    }

    headPivot.rotation.x = (-0.05 + 0.045 * Math.sin(phase * 2 - 0.6)) * blend + Math.sin(time * 1.7) * 0.012 * (0.4 + idle) + idle * Math.sin(time * 0.7 + 1.1) * 0.02 + (airborne ? -0.12 : 0);
    headPivot.rotation.y = swing * 0.06 * blend + idle * lookY;
    headPivot.rotation.z = -stride2 * 0.06 + idle * Math.sin(time * 0.37 + 0.5) * 0.05 + (airborne ? 0 : 0);
    headPivot.position.y = rest.headBaseY + Math.sin(time * 1.8) * 0.005 + Math.abs(swing) * 0.022 * blend + breath * 0.006;
    for (const side of ['L', 'R']) {
      const dir = side === 'L' ? -1 : 1;
      const f = feelers[side];
      // A slow idle flick (a sharp pulse now and then) plus a wind-swept lean
      // that grows with speed.
      const flick = Math.pow(Math.max(0, Math.sin(time * 1.25 + dir * 1.3)), 10) * idle;
      f.pivot.rotation.x = Math.sin(time * 1.65 + dir * 0.7) * 0.085 * (1 + run * 0.6) - blend * (0.04 + 0.05 * run) + 0.06 * Math.sin(phase * 2 + dir * 0.8) * blend + flick * 0.42 + (airborne ? 0.08 : 0);
      f.pivot.rotation.z = Math.sin(time * 1.35 + dir) * 0.12 + dir * 0.04 - flick * dir * 0.24;
      f.seg2.rotation.x = 0.06 + Math.sin(time * 2.1 + dir * 0.6) * 0.11 * (1 + run * 0.5) + flick * 0.2;
      f.seg3.rotation.z = Math.sin(time * 2.45 + dir) * 0.18 * (1 + run * 0.6);
    }
    wingL.rotation.y = -0.28 + Math.sin(time * 2.2) * 0.12 + blend * 0.2 + run * 0.2 + 0.08 * Math.sin(phase * 2) * blend + (airborne ? 0.5 : 0);
    wingR.rotation.y = 0.28 - Math.sin(time * 2.2) * 0.12 - blend * 0.2 - run * 0.2 - 0.08 * Math.sin(phase * 2) * blend - (airborne ? 0.5 : 0);
    flagPivot.rotation.z = 0.025 + Math.sin(time * 1.25) * 0.018 - blend * 0.05 + 0.04 * stride - run * 0.12;
    // The flag streams behind the shoulder as Purl walks or runs, instead of
    // leaning forward across the crown where the antennae rise.
    flagPivot.rotation.x = -0.05 + Math.sin(time * 1.65) * 0.014 - blend * (0.07 + 0.10 * run + 0.03 * Math.sin(phase * 2 + 0.6)) - idle * Math.sin(time * 0.9) * 0.014 + (airborne ? -0.12 : 0);
    flag.position.y = rest.flagBaseY + Math.sin(time * 1.4) * 0.005 + 0.012 * Math.abs(swing) * blend;

    // Pack bounce lag, the lantern orb's warm flicker and a soft blink.
    receiver.position.y = 0.34 - (0.012 + 0.012 * run) * blend * (0.5 - 0.5 * Math.cos(phase * 2 + 0.5)) + breath * 0.004;
    receiver.rotation.x = (0.05 * Math.sin(phase * 2 + 1.2) + 0.05 * run) * blend;
    orbMat.emissiveIntensity = 1.35 + 0.3 * Math.sin(time * 5.3) * Math.sin(time * 2.1 + 0.6) + blend * 0.45 + (gesture.waveT >= 0 ? 0.6 : 0);
    const blinkCycle = 4.1;
    const bp = (((time + 1.3) % blinkCycle) + blinkCycle) % blinkCycle;
    const blink = bp < 0.18 ? Math.sin((bp / 0.18) * Math.PI) : 0;
    for (const e of eyeParts) {
      e.eye.scale.y = e.eyeY * (1 - 0.92 * blink);
      e.glint.scale.y = e.glintZ * (1 - blink);
      e.glintSmall.visible = blink < 0.35;
    }

    // Clumsy trip overlay: tip the whole body forward about the feet (the
    // big head lands on the ground), brace with the arms, kick the feet up
    // behind and let the feelers flop. Everything is rebuilt from the walk
    // pose each frame, so nothing drifts when the trip ends.
    if (fw > 0) {
      const t = fall.t;
      const side = fall.side;
      bodyRoot.rotation.x = pitch;
      bodyRoot.rotation.z = side * 0.17 * fw;
      bodyRoot.position.y = FALL_LIFT * Math.min(1, pitch / FALL_PITCH) + hop;
      bodyRoot.position.z = 0.12 * fw;
      const wig = Math.max(0, Math.sin(t * 19));
      const wig2 = Math.max(0, Math.sin(t * 19 + 2.4));
      const reach = fw;
      arms.L.pivot.rotation.x = arms.L.pivot.rotation.x * (1 - reach) + (-1.5 - 0.08 * Math.sin(t * 13)) * reach;
      arms.R.pivot.rotation.x = arms.R.pivot.rotation.x * (1 - reach) + (-1.5 + 0.08 * Math.sin(t * 13 + 0.6)) * reach;
      arms.L.pivot.rotation.z = rest.armLZ * (1 - reach) + (rest.armLZ - 0.9) * reach;
      arms.R.pivot.rotation.z = rest.armRZ * (1 - reach) + (rest.armRZ + 0.9) * reach;
      arms.L.forearm.rotation.x = arms.L.forearm.rotation.x * (1 - reach) + 0.9 * reach;
      arms.R.forearm.rotation.x = arms.R.forearm.rotation.x * (1 - reach) + 0.9 * reach;
      arms.L.forearm.rotation.z = 0;
      arms.R.forearm.rotation.z = 0;
      feet.L.pivot.rotation.x = feet.L.pivot.rotation.x * (1 - reach) + (-0.8 + 0.3 * wig) * reach;
      feet.R.pivot.rotation.x = feet.R.pivot.rotation.x * (1 - reach) + (-0.8 + 0.3 * wig2) * reach;
      feet.L.pivot.position.y = feet.L.pivot.position.y * (1 - reach) + (FOOT.restY + 0.04 + 0.05 * wig) * reach;
      feet.R.pivot.position.y = feet.R.pivot.position.y * (1 - reach) + (FOOT.restY + 0.04 + 0.05 * wig2) * reach;
      feet.L.pivot.position.z = feet.L.pivot.position.z * (1 - reach) + (-0.02) * reach;
      feet.R.pivot.position.z = feet.R.pivot.position.z * (1 - reach) + (-0.02) * reach;
      headPivot.rotation.x = headPivot.rotation.x * (1 - reach) + (-0.22 + 0.04 * Math.sin(t * 7)) * reach;
      headPivot.rotation.z = headPivot.rotation.z * (1 - reach) + (side * 0.18) * reach;
      for (const s of ['L', 'R']) {
        const dir = s === 'L' ? -1 : 1;
        feelers[s].pivot.rotation.x += 0.55 * reach + 0.12 * Math.sin(t * 15 + dir) * reach;
      }
      flagPivot.rotation.x += 0.1 * reach;
    } else {
      bodyRoot.rotation.x = 0;
      bodyRoot.rotation.z = 0;
      bodyRoot.position.y = 0;
      bodyRoot.position.z = 0;
    }
    // Swim stroke (stacked on the walk pose so it can ease in and out): on
    // water Purl leans forward and sinks to the shoulders, keeps its head up,
    // paddles both arms in a breaststroke, scissor-kicks the boots behind and
    // bobs on the swell, feelers and flag trailing in the wake.
    if (swim > 0.001) {
      const sw = swim;
      const stroke = Math.sin(time * 3.6);
      const kick = Math.sin(time * 6.8);
      const swell = Math.sin(time * 2.3);
      bodyRoot.position.y += (-0.15 + swell * 0.028) * sw;
      bodyRoot.rotation.x += (0.62 + swell * 0.045) * sw;
      bob.rotation.x += (0.05 + stroke * 0.03) * sw;
      bob.rotation.z += Math.sin(time * 1.7) * 0.05 * sw;
      headPivot.rotation.x -= (0.58 + swell * 0.05) * sw;
      headPivot.rotation.z += Math.sin(time * 1.9) * 0.06 * sw;
      const reach = Math.max(0, stroke);
      arms.L.pivot.rotation.x = arms.L.pivot.rotation.x * (1 - sw) + (-1.35 - stroke * 0.55) * sw;
      arms.R.pivot.rotation.x = arms.R.pivot.rotation.x * (1 - sw) + (-1.35 - stroke * 0.55) * sw;
      arms.L.pivot.rotation.z = arms.L.pivot.rotation.z * (1 - sw) + (rest.armLZ - 0.55 - stroke * 0.45) * sw;
      arms.R.pivot.rotation.z = arms.R.pivot.rotation.z * (1 - sw) + (rest.armRZ + 0.55 + stroke * 0.45) * sw;
      arms.L.forearm.rotation.x = arms.L.forearm.rotation.x * (1 - sw) + (0.35 + reach * 0.7) * sw;
      arms.R.forearm.rotation.x = arms.R.forearm.rotation.x * (1 - sw) + (0.35 + reach * 0.7) * sw;
      feet.L.pivot.rotation.x = feet.L.pivot.rotation.x * (1 - sw) + (0.55 + kick * 0.45) * sw;
      feet.R.pivot.rotation.x = feet.R.pivot.rotation.x * (1 - sw) + (0.55 - kick * 0.45) * sw;
      feet.L.pivot.position.y = feet.L.pivot.position.y * (1 - sw) + (FOOT.restY + 0.02 + Math.max(0, kick) * 0.05) * sw;
      feet.R.pivot.position.y = feet.R.pivot.position.y * (1 - sw) + (FOOT.restY + 0.02 + Math.max(0, -kick) * 0.05) * sw;
      feet.L.pivot.position.z = feet.L.pivot.position.z * (1 - sw) + (-0.09) * sw;
      feet.R.pivot.position.z = feet.R.pivot.position.z * (1 - sw) + (-0.09) * sw;
      for (const side of ['L', 'R']) {
        const dir = side === 'L' ? -1 : 1;
        const f = feelers[side];
        f.pivot.rotation.x += (0.34 + Math.sin(time * 2.6 + dir) * 0.1) * sw;
        f.pivot.rotation.z += dir * 0.12 * sw;
      }
      flagPivot.rotation.x -= 0.22 * sw;
      wingL.rotation.y -= 0.12 * sw;
      wingR.rotation.y += 0.12 * sw;
    }
    // One-shot gestures: a small hop and a flag wave (stacked on the pose).
    if (gesture.hopT >= 0) {
      gesture.hopT += dt;
      const u = gesture.hopT / 0.36;
      if (u >= 1) gesture.hopT = -1;
      else {
        const h = Math.sin(Math.PI * u);
        bodyRoot.position.y += h * 0.2;
        arms.L.pivot.rotation.z -= h * 0.35;
        arms.R.pivot.rotation.z += h * 0.35;
      }
    }
    if (gesture.waveT >= 0) {
      gesture.waveT += dt;
      const u = gesture.waveT / 1.1;
      if (u >= 1) gesture.waveT = -1;
      else {
        const w = Math.sin(Math.PI * Math.min(1, u * 1.2));
        const sway = Math.sin(u * Math.PI * 6) * w;
        // A compact wave: a pitch and only a small side sway, so the cloth
        // dips and swings without ever crossing the crown or the antennae.
        flagPivot.rotation.x -= 0.20 * w;
        flagPivot.rotation.z += 0.09 * sway;
        arms.L.pivot.rotation.x -= 0.85 * w;
        arms.L.pivot.rotation.z -= 0.25 * w;
        headPivot.rotation.z += 0.1 * sway;
      }
    }
    if (flag.visible) animateFlag(flag, time, 1 + blend * 0.7 + run * 0.5);
  };

  root.userData.setCarrying = (carrying) => {
    root.userData.carrying = !!carrying;
  };
  root.userData.setFlagVisible = (visible) => {
    root.userData.flagVisible = !!visible;
    flag.visible = !!visible;
    pole.visible = !!visible;
    finial.visible = !!visible;
    socket.visible = true;
  };
  root.userData.setWet = (wet) => {
    root.userData.wet = !!wet;
    skin.color.set(wet ? 0xd2c4a6 : 0xf8e2b4);
    if (flagMat) flagMat.color.set(wet ? 0xc7c0c0 : 0xffffff);
  };
  root.userData.dispose = () => {
    const geometries = new Set();
    const materialsSet = new Set();
    root.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      if (Array.isArray(o.material)) o.material.forEach((x) => x && materialsSet.add(x));
      else if (o.material) materialsSet.add(o.material);
    });
    for (const g of geometries) g.dispose?.();
    for (const material of materialsSet) material.dispose?.();
    for (const local of localMats) local.dispose?.();
    mat.userData.dispose?.();
  };
  return root;
}

// ---------------------------------------------------------------------------
// Residents
// ---------------------------------------------------------------------------

function polyLeg(parent, x, z, lean, material, footMat, height = 0.5) {
  const g = addGroup(parent, x, 0, z);
  cylinderBetween([0, height, 0], [lean * 0.35, height * 0.48, 0.02], 0.05, 0.038, material, g, 7);
  cylinderBetween([lean * 0.35, height * 0.48, 0.02], [lean, 0.07, 0.05], 0.038, 0.03, material, g, 7);
  const foot = addMesh(g, new THREE.SphereGeometry(0.085, 8, 6), footMat, lean, 0.055, 0.085);
  foot.scale.set(1.15, 0.44, 1.35);
  return g;
}

function createIlex(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 311 });
  const root = new THREE.Group();
  root.name = 'Ilex';
  const g = addGroup(root);
  // Three-legged ceramic pressure-gauge belly.
  const belly = addMesh(g, new THREE.SphereGeometry(0.48, 18, 13), m.terracotta, 0, 0.68, 0);
  belly.scale.set(1.0, 0.92, 0.92);
  const glazeBand = addMesh(g, new THREE.TorusGeometry(0.39, 0.055, 7, 20), m.ceramic, 0, 0.71, 0);
  glazeBand.rotation.x = Math.PI / 2;
  addMesh(g, new THREE.CylinderGeometry(0.16, 0.22, 0.20, 12), m.brass, 0, 1.14, 0);
  addMesh(g, new THREE.CylinderGeometry(0.21, 0.21, 0.055, 12), m.brass, 0, 1.26, 0);
  addMesh(g, new THREE.TorusGeometry(0.09, 0.024, 6, 14), m.brass, 0, 1.35, 0).rotation.x = Math.PI / 2;
  polyLeg(g, -0.28, -0.08, -0.08, m.copper, m.brass, 0.48);
  polyLeg(g, 0.28, -0.08, 0.08, m.copper, m.brass, 0.48);
  polyLeg(g, 0, 0.28, 0.04, m.brass, m.brass, 0.46);
  // Warm tile tucked into a little shelf on the side.
  addMesh(g, new THREE.BoxGeometry(0.22, 0.045, 0.17), m.lamp, 0.45, 0.58, 0.12);
  addMesh(g, new THREE.BoxGeometry(0.26, 0.045, 0.20), m.brass, 0.45, 0.53, 0.12);
  // Inset gauge face with pale tick marks.
  const face = addMesh(g, new THREE.CircleGeometry(0.18, 20), m.ceramic, 0.02, 0.76, 0.44);
  addMesh(g, new THREE.TorusGeometry(0.19, 0.025, 6, 20), m.brass, 0.02, 0.76, 0.45).rotation.y = 0;
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    const tick = addMesh(g, new THREE.BoxGeometry(0.018, 0.05, 0.008), m.woodDark, 0.02 + Math.sin(a) * 0.135, 0.76 + Math.cos(a) * 0.135, 0.462, false);
    tick.rotation.z = -a;
  }
  const needle = addGroup(g, 0.02, 0.76, 0.47);
  addMesh(needle, new THREE.BoxGeometry(0.018, 0.13, 0.012), m.copper, 0, 0.055, 0);
  addMesh(needle, new THREE.SphereGeometry(0.026, 8, 6), m.brass, 0, 0, 0.006, false);

  // Long winding arm carrying a tiny kettle/lamp.
  const arm = addGroup(g, -0.3, 0.88, 0);
  tubeFromPoints([[0, 0, 0], [-0.35, 0.49, 0.02], [-0.48, 0.96, 0.08], [-0.14, 1.22, 0.12], [0.18, 1.10, 0.10]], 0.052, m.copper, arm, 28, 7);
  const armMesh = arm.children[arm.children.length - 1];
  armMesh.material = m.copper;
  addMesh(arm, new THREE.SphereGeometry(0.12, 10, 8), m.brass, 0.22, 1.04, 0.11);
  addMesh(arm, new THREE.CylinderGeometry(0.055, 0.10, 0.17, 10), m.terracotta, 0.22, 0.91, 0.11);
  addMesh(arm, new THREE.TorusGeometry(0.07, 0.025, 6, 12), m.brass, 0.22, 1.16, 0.11).rotation.x = Math.PI / 2;
  // A little side handle/crank.
  addMesh(g, new THREE.TorusGeometry(0.11, 0.025, 6, 14), m.brass, 0.48, 0.82, 0).rotation.x = Math.PI / 2;
  const crank = addGroup(g, 0.50, 0.88, 0);
  cylinderBetween([0, 0, 0], [0.15, 0.13, 0], 0.022, 0.018, m.brass, crank, 6);
  addMesh(crank, new THREE.SphereGeometry(0.05, 8, 6), m.copper, 0.15, 0.13, 0);
  root.userData.animate = (t) => {
    crank.rotation.z = Math.sin(t * 1.65) * 0.42;
    needle.rotation.z = Math.sin(t * 0.6) * 0.8 - 0.25;
    arm.rotation.z = Math.sin(t * 0.8) * 0.025;
    belly.scale.y = 0.92 + Math.sin(t * 1.2) * 0.012;
  };
  root.userData.kind = 'resident';
  root.userData.id = 'ilex';
  root.userData.height = 2.1;
  return root;
}

function createFen(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 312 });
  const root = new THREE.Group();
  root.name = 'Fen';
  const hover = addGroup(root, 0, 0.9, 0);
  const ear = addMesh(hover, new THREE.SphereGeometry(0.24, 18, 12), new THREE.MeshStandardMaterial({
    color: 0xfce6b3, emissive: 0xffb14d, emissiveIntensity: 0.75, roughness: 0.5,
  }));
  ear.scale.set(1.05, 1.18, 0.5);
  addMesh(hover, new THREE.TorusGeometry(0.25, 0.055, 8, 26), m.brass, 0, 0, 0);
  const earLayers = [];
  for (let i = 0; i < 3; i++) {
    const r = 0.09 + i * 0.045;
    const ring = addMesh(hover, new THREE.TorusGeometry(r, 0.012, 6, 20), i === 1 ? m.glow : m.brass, 0, 0, 0.108 + i * 0.004, false);
    ring.scale.y = 1.22;
    earLayers.push(ring);
  }
  const kiteMat = new THREE.MeshStandardMaterial({
    color: 0x67c8c4, emissive: 0x163c4b, emissiveIntensity: 0.35, roughness: 0.5,
    transparent: true, opacity: 0.88, side: THREE.DoubleSide,
  });
  const kiteMatWarm = new THREE.MeshStandardMaterial({
    color: 0xf0a55e, emissive: 0x642610, emissiveIntensity: 0.3, roughness: 0.58,
    transparent: true, opacity: 0.9, side: THREE.DoubleSide,
  });
  const kiteShape = new THREE.BufferGeometry();
  kiteShape.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0.26, 0, 0.42, 0.02, 0.04, 0.08, -0.30, 0, -0.25, -0.04, 0.03,
  ], 3));
  kiteShape.setIndex([0, 1, 3, 1, 2, 3, 0, 3, 2]);
  kiteShape.computeVertexNormals();
  const kites = [];
  const centers = [[-0.7, 0.16, -0.06], [0.68, 0.12, 0.02], [0.08, -0.28, 0.45]];
  centers.forEach((c, i) => {
    const pivot = addGroup(hover, ...c);
    const mesh = addMesh(pivot, kiteShape, i === 1 ? kiteMatWarm : kiteMat);
    mesh.scale.setScalar(0.95);
    addMesh(pivot, new THREE.SphereGeometry(0.04, 8, 6), m.brass, 0, 0.12, 0.02);
    tubeFromPoints([[0, 0.16, 0], [-c[0] * 0.45, -c[1] * 0.35 + 0.2, -c[2] * 0.4], [-c[0], -c[1], -c[2]]], 0.009, m.brass, pivot, 10, 4);
    kites.push({ pivot, mesh });
  });
  root.userData.animate = (t) => {
    hover.position.y = 0.9 + Math.sin(t * 1.25) * 0.055;
    hover.rotation.y = Math.sin(t * 0.42) * 0.22;
    kites.forEach((k, i) => {
      k.pivot.rotation.z = Math.sin(t * (1.1 + i * 0.13) + i * 2.1) * 0.17;
      k.pivot.rotation.y = Math.sin(t * 0.8 + i) * 0.3;
      k.mesh.scale.y = 1 + Math.sin(t * 2.2 + i) * 0.09;
    });
    earLayers.forEach((r, i) => { r.scale.setScalar(1 + Math.sin(t * 2.0 - i * 0.7) * 0.07); });
  };
  root.userData.kind = 'resident';
  root.userData.id = 'fen';
  root.userData.height = 1.45;
  return root;
}

function createSedge(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 313 });
  const root = new THREE.Group();
  root.name = 'Sedge';
  const wire = new THREE.MeshStandardMaterial({ color: 0x79614e, roughness: 0.78 });
  const hood = new THREE.MeshPhysicalMaterial({
    color: 0x9fc9a3, roughness: 0.28, transparent: true, opacity: 0.68,
    clearcoat: 0.4, clearcoatRoughness: 0.3, side: THREE.DoubleSide, depthWrite: false,
  });
  const spine = addGroup(root, 0, 1.12, 0);
  addMesh(spine, new THREE.CapsuleGeometry(0.075, 0.78, 5, 8), wire, 0, 0, 0);
  addMesh(spine, new THREE.SphereGeometry(0.18, 12, 8), m.terracotta, 0, 0.47, 0.01).scale.set(0.82, 1.15, 0.72);
  // Fine face: narrow eyes and a leaf-like snout.
  for (const x of [-0.065, 0.065]) {
    addMesh(spine, new THREE.SphereGeometry(0.024, 8, 6), m.iron, x, 0.53, 0.13);
  }
  addMesh(spine, new THREE.ConeGeometry(0.06, 0.23, 6), m.wood, 0, 0.42, 0.15).rotation.x = 0.8;
  // Long thin legs.
  for (const side of [-1, 1]) {
    cylinderBetween([side * 0.09, 1.0, 0], [side * 0.14, 0.48, 0.02], 0.035, 0.028, wire, root, 7);
    cylinderBetween([side * 0.14, 0.48, 0.02], [side * 0.16, 0.05, 0.06], 0.028, 0.02, wire, root, 7);
    addMesh(root, new THREE.SphereGeometry(0.07, 8, 6), m.brass, side * 0.16, 0.045, 0.12).scale.set(0.85, 0.38, 1.55);
  }
  // Rain hood grown from shoulders: overlapping transparent leaf panels.
  const hoodParts = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = addMesh(root, createLeafGeometry(), hood, Math.sin(a) * 0.16, 1.45, Math.cos(a) * 0.12);
    leaf.scale.set(0.84, 1.22, 0.74);
    leaf.rotation.set(-0.5 + Math.cos(a) * 0.4, a, -Math.sin(a) * 0.52);
    leaf.userData.baseRotY = leaf.rotation.y;
    hoodParts.push(leaf);
  }
  // Six forearms carrying a tray and a stack of pots.
  const arms = [];
  for (let pair = 0; pair < 3; pair++) {
    for (const side of [-1, 1]) {
      const arm = addGroup(spine, side * 0.1, 0.17 - pair * 0.18, 0.02);
      cylinderBetween([0, 0, 0], [side * 0.23, -0.07, 0.13], 0.022, 0.016, wire, arm, 6);
      cylinderBetween([side * 0.23, -0.07, 0.13], [side * 0.17, -0.12, 0.30], 0.016, 0.011, wire, arm, 6);
      addMesh(arm, new THREE.SphereGeometry(0.03, 7, 5), m.brass, side * 0.17, -0.12, 0.30);
      arms.push(arm);
    }
  }
  const tray = addGroup(root, 0, 1.42, 0.27);
  addMesh(tray, new THREE.BoxGeometry(0.62, 0.035, 0.34), m.wood, 0, 0, 0);
  addMesh(tray, new THREE.BoxGeometry(0.68, 0.022, 0.38), m.brass, 0, 0.028, 0);
  for (let i = 0; i < 3; i++) {
    addMesh(tray, new THREE.CylinderGeometry(0.065, 0.045, 0.11, 9), m.terracotta, -0.2 + i * 0.2, 0.085, 0.01);
    addMesh(tray, new THREE.SphereGeometry(0.045, 8, 6), m.leaf, -0.2 + i * 0.2, 0.155, 0.01).scale.set(1, 0.65, 1);
  }
  root.userData.animate = (t) => {
    spine.rotation.z = Math.sin(t * 0.72) * 0.018;
    arms.forEach((a, i) => { a.rotation.x = Math.sin(t * 1.15 + i * 0.9) * 0.045; });
    hoodParts.forEach((h, i) => { h.rotation.y = h.userData.baseRotY + Math.sin(t * 1.2 + i) * 0.035; });
    tray.position.y = 1.42 + Math.sin(t * 1.1) * 0.012;
  };
  root.userData.kind = 'resident';
  root.userData.id = 'sedge';
  root.userData.height = 2.45;
  return root;
}

function createSpindle(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 314 });
  const root = new THREE.Group();
  root.name = 'Spindle';
  const g = addGroup(root, 0, 0.31, 0);
  addMesh(g, new THREE.SphereGeometry(0.22, 14, 10), m.terracotta, 0, 0.12, 0).scale.set(0.9, 1.1, 0.84);
  addMesh(g, new THREE.SphereGeometry(0.17, 14, 10), m.ceramic, 0, 0.39, 0.015).scale.set(1.04, 1.0, 0.9);
  for (const x of [-0.065, 0.065]) addMesh(g, new THREE.SphereGeometry(0.026, 8, 6), m.iron, x, 0.42, 0.145);
  // Antennae and courier scarf.
  for (const side of [-1, 1]) {
    tubeFromPoints([[side * 0.05, 0.52, 0], [side * 0.11, 0.72, 0.03], [side * 0.21, 0.72, 0.08]], 0.012, m.brass, g, 10, 4);
    addMesh(g, new THREE.SphereGeometry(0.032, 8, 6), m.lamp, side * 0.21, 0.72, 0.08);
  }
  addMesh(g, new THREE.TorusGeometry(0.135, 0.035, 6, 14), m.cloth, 0, 0.25, 0).rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    cylinderBetween([side * 0.1, 0.1, 0], [side * 0.13, -0.25, 0.0], 0.035, 0.026, m.copper, g, 6);
    addMesh(g, new THREE.SphereGeometry(0.065, 8, 6), m.brass, side * 0.13, -0.28, 0.07).scale.set(0.85, 0.42, 1.5);
  }
  // Stiff green feather fan, leaning back and to one side.
  const fan = addGroup(g, 0, 0.15, -0.16);
  const feathers = [];
  for (let i = 0; i < 9; i++) {
    const f = addMesh(fan, createLeafGeometry(), i % 2 ? m.leaf : m.leafGold, 0, 0, 0);
    f.scale.set(0.62, 0.85 + (i % 3) * 0.13, 0.3);
    const a = -0.95 + i * 0.24;
    f.rotation.set(-1.05, 0, a);
    f.position.set(Math.sin(a) * 0.12, Math.cos(a) * 0.04, -Math.abs(a) * 0.06);
    f.userData.baseRotZ = f.rotation.z;
    feathers.push(f);
  }
  // Courier bag and copied keys.
  addMesh(g, new THREE.BoxGeometry(0.24, 0.20, 0.12), m.wood, 0.22, 0.06, 0.02).rotation.z = -0.22;
  for (let i = 0; i < 3; i++) {
    const ring = addMesh(g, new THREE.TorusGeometry(0.035, 0.01, 5, 10), m.brass, 0.32 + i * 0.035, -0.08 - i * 0.025, 0.09);
  }
  root.userData.animate = (t) => {
    g.rotation.x = Math.sin(t * 1.2) * 0.028;
    fan.rotation.z = Math.sin(t * 1.5) * 0.085;
    feathers.forEach((f, i) => { f.rotation.z = f.userData.baseRotZ + Math.sin(t * 1.3 + i) * 0.03; });
    g.position.y = 0.31 + Math.abs(Math.sin(t * 1.3)) * 0.012;
  };
  root.userData.kind = 'resident';
  root.userData.id = 'spindle';
  root.userData.height = 1.26;
  return root;
}

function createRill(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 315 });
  const root = new THREE.Group();
  root.name = 'Rill';
  const bodies = [];
  const spots = [[-0.42, 0.34, 0], [0, 0.38, 0.08], [0.43, 0.32, -0.02]];
  spots.forEach((s, i) => {
    const b = addGroup(root, ...s);
    b.userData.baseY = s[1];
    addMesh(b, new THREE.SphereGeometry(0.25, 14, 10), i === 1 ? m.terracotta : m.ceramic, 0, 0, 0).scale.set(1.05, 0.84, 0.92);
    addMesh(b, new THREE.TorusGeometry(0.16, 0.025, 6, 14), m.moss, 0, 0.06, 0.05).rotation.x = Math.PI / 2;
    // Two little feet and curled antennae.
    for (const x of [-0.11, 0.11]) {
      cylinderBetween([x, -0.12, 0], [x * 1.15, -0.31, 0.03], 0.04, 0.028, m.copper, b, 6);
      addMesh(b, new THREE.SphereGeometry(0.055, 7, 5), m.brass, x * 1.15, -0.33, 0.07).scale.set(0.8, 0.4, 1.5);
    }
    for (const x of [-0.07, 0.07]) {
      tubeFromPoints([[x, 0.18, 0], [x * 1.3, 0.36, 0.01], [x * 1.75, 0.31, 0.06]], 0.012, m.brass, b, 8, 4);
      addMesh(b, new THREE.SphereGeometry(0.03, 7, 5), m.lamp, x * 1.75, 0.31, 0.06);
    }
    bodies.push(b);
  });
  // A tall pole and striped windsock carried as one person.
  const pole = addGroup(root, 0.12, 0.5, -0.08);
  addMesh(pole, new THREE.CylinderGeometry(0.022, 0.03, 1.55, 8), m.brass, 0, 0.52, 0);
  const sockPivot = addGroup(pole, 0, 1.22, 0);
  const stripes = [m.cloth, m.ceramic, m.terracotta, m.ceramic];
  const sock = [];
  for (let i = 0; i < 4; i++) {
    const seg = addMesh(sockPivot, new THREE.CylinderGeometry(0.15 - i * 0.02, 0.13 - i * 0.02, 0.24, 12, 2, true), stripes[i], 0.18 + i * 0.22, 0, 0, false);
    seg.rotation.z = -Math.PI / 2;
    sock.push(seg);
  }
  for (let i = 0; i < 3; i++) {
    const tail = addMesh(sockPivot, new THREE.ConeGeometry(0.055, 0.30, 6), m.cloth, 1.1, 0, 0, false);
    tail.rotation.z = -Math.PI / 2;
    tail.position.y = (i - 1) * 0.075;
    sock.push(tail);
  }
  root.userData.animate = (t) => {
    bodies.forEach((b, i) => {
      b.position.y = b.userData.baseY + Math.sin(t * 1.65 + i * 1.5) * 0.018;
      b.rotation.z = Math.sin(t * 0.95 + i * 0.8) * 0.025;
    });
    sockPivot.rotation.y = Math.sin(t * 1.35) * 0.16;
    sockPivot.rotation.z = Math.sin(t * 2.2) * 0.055;
    sock.forEach((s, i) => { s.scale.y = 1 + Math.sin(t * 2.7 + i * 0.8) * 0.035; });
  };
  root.userData.kind = 'resident';
  root.userData.id = 'rill';
  root.userData.height = 2.2;
  return root;
}

function createOru(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 316 });
  const root = new THREE.Group();
  root.name = 'Oru';
  const glowA = new THREE.MeshBasicMaterial({ color: 0x9bf8de });
  const glowB = new THREE.MeshBasicMaterial({ color: 0xffd779 });
  const glowC = new THREE.MeshBasicMaterial({ color: 0xa9a0ff });
  const stems = [];
  const rand = mulberry32(881);
  for (let i = 0; i < 25; i++) {
    const a = rand() * TAU;
    const r = 0.16 + rand() * 0.72;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = 0.38 + rand() * 0.75;
    const bend = (rand() - 0.5) * 0.6;
    const g = addGroup(root, x, 0.03, z);
    const mat = i % 5 === 0 ? glowB : i % 7 === 0 ? glowC : glowA;
    tubeFromPoints([[0, 0, 0], [bend * 0.25, h * 0.42, 0.05], [bend * 0.7, h * 0.78, -0.04], [bend, h, 0.07]], 0.017, m.jade, g, 12, 4);
    addMesh(g, new THREE.SphereGeometry(0.055, 8, 6), mat, bend, h, 0.07, false);
    if (i % 4 === 0) {
      const loop = addMesh(g, new THREE.TorusGeometry(0.16, 0.012, 5, 20), mat, bend * 0.7, h * 0.76, 0, false);
      loop.rotation.set(0.25 + rand() * 0.5, rand() * 2, rand() * 0.7);
    }
    stems.push({ g, phase: rand() * TAU, amt: 0.04 + rand() * 0.07 });
  }
  // Low mossy islands anchor the colony.
  for (let i = 0; i < 8; i++) {
    const a = rand() * TAU;
    addMesh(root, new THREE.IcosahedronGeometry(0.16 + rand() * 0.12, 1), m.moss, Math.cos(a) * (0.3 + rand() * 0.5), 0.025, Math.sin(a) * (0.3 + rand() * 0.5)).scale.y = 0.28;
  }
  root.userData.animate = (t) => {
    stems.forEach(({ g, phase, amt }) => {
      g.rotation.z = Math.sin(t * 0.9 + phase) * amt;
      g.rotation.x = Math.cos(t * 0.7 + phase * 0.7) * amt * 0.75;
    });
  };
  root.userData.kind = 'resident';
  root.userData.id = 'oru';
  root.userData.height = 1.45;
  return root;
}

export function createResident(id, opts = {}) {
  switch (id) {
    case 'ilex': return createIlex(opts);
    case 'fen': return createFen(opts);
    case 'sedge': return createSedge(opts);
    case 'spindle': return createSpindle(opts);
    case 'rill': return createRill(opts);
    case 'oru': return createOru(opts);
    default:
      throw new Error(`Unknown resident id: ${id}`);
  }
}

// ---------------------------------------------------------------------------
// Creatures
// ---------------------------------------------------------------------------

function createSailback(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 501 });
  const root = new THREE.Group();
  root.name = 'Sailback';
  const body = addGroup(root, 0, 1.05, 0);
  const torso = addMesh(body, new THREE.SphereGeometry(1, 22, 14), m.terracotta, 0, 0.18, 0);
  torso.scale.set(3.1, 0.9, 1.18);
  const belly = addMesh(body, new THREE.SphereGeometry(0.88, 18, 12), m.ceramic, 0.3, -0.12, 0.37);
  belly.scale.set(2.25, 0.72, 0.76);
  // Neck, long folded head and gentle eye.
  const neck = addGroup(root, 2.42, 1.05, 0);
  tubeFromPoints([[0, 0, 0], [0.48, 0.25, 0], [0.8, 0.04, 0.05], [1.18, -0.12, 0.08]], 0.36, m.terracotta, neck, 20, 9);
  addMesh(neck, new THREE.SphereGeometry(0.35, 14, 10), m.ceramic, 1.42, -0.14, 0.09).scale.set(1.45, 0.7, 0.78);
  addMesh(neck, new THREE.SphereGeometry(0.055, 8, 6), m.iron, 1.47, -0.02, 0.37);
  addMesh(neck, new THREE.ConeGeometry(0.11, 0.45, 6), m.wood, 1.86, -0.06, 0.06).rotation.z = -0.65;
  // Six knees in three pairs, moving as a slow weight redistribution.
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const z = i % 2 ? -0.71 : 0.71;
    const x = -1.65 + Math.floor(i / 2) * 1.48;
    const leg = addGroup(body, x, -0.12, z);
    cylinderBetween([0, 0, 0], [0.08, -0.58, z > 0 ? 0.22 : -0.22], 0.24, 0.16, m.terracotta, leg, 8);
    cylinderBetween([0.08, -0.58, z > 0 ? 0.22 : -0.22], [-0.06, -0.92, z > 0 ? 0.30 : -0.30], 0.16, 0.12, m.copper, leg, 8);
    addMesh(leg, new THREE.SphereGeometry(0.23, 9, 7), m.ceramic, -0.06, -0.94, z > 0 ? 0.33 : -0.33).scale.set(1.2, 0.42, 1.2);
    legs.push(leg);
  }
  // Raft of waterlogged plants, herbs and a teacup-like crown growth.
  const raft = addGroup(body, 0, 0.92, 0);
  addMesh(raft, new THREE.SphereGeometry(0.7, 16, 9), m.moss, 0, 0, 0).scale.set(2.75, 0.26, 0.9);
  const stems = [];
  const rand = mulberry32(502);
  for (let i = 0; i < 46; i++) {
    const x = (rand() - 0.5) * 4.5;
    const z = (rand() - 0.5) * 0.95;
    const y = 0.11 + Math.cos(x * 0.7) * 0.07;
    const leaf = addMesh(raft, createLeafGeometry(), i % 4 === 0 ? m.leafGold : m.leaf, x, y, z);
    leaf.scale.setScalar(0.32 + rand() * 0.44);
    leaf.rotation.set((rand() - 0.5) * 0.7, rand() * TAU, (rand() - 0.5) * 0.65);
    stems.push({ leaf, phase: rand() * TAU, baseRotZ: leaf.rotation.z });
  }
  // Tail sweep.
  const tail = addGroup(root, -2.9, 1.15, 0);
  tubeFromPoints([[0, 0, 0], [-0.8, 0.03, 0.1], [-1.45, 0.34, 0.46], [-1.95, 0.19, 0.82]], 0.34, m.terracotta, tail, 20, 8);
  addMesh(tail, new THREE.SphereGeometry(0.22, 10, 7), m.leaf, -1.98, 0.2, 0.84).scale.set(1.25, 0.55, 1.25);
  root.userData.animate = (t) => {
    body.position.y = 1.05 + Math.sin(t * 0.55) * 0.045;
    body.rotation.z = Math.sin(t * 0.34) * 0.012;
    legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 0.8 + i * 1.08) * 0.23; });
    neck.rotation.z = Math.sin(t * 0.62) * 0.055;
    tail.rotation.y = Math.sin(t * 0.7) * 0.15;
    stems.forEach(({ leaf, phase, baseRotZ }) => { leaf.rotation.z = baseRotZ + Math.sin(t * 1.1 + phase) * 0.025; });
  };
  root.userData.species = 'sailback';
  root.userData.height = 2.35;
  root.userData.length = 7.2;
  return root;
}

function createKeelback(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 503 });
  const root = new THREE.Group();
  root.name = 'Keelback';
  const body = addGroup(root, 0, 0.72, 0);
  const torso = addMesh(body, new THREE.SphereGeometry(1, 22, 14), m.stonePale, 0, 0, 0);
  torso.scale.set(3.0, 0.72, 0.86);
  // A roof of little eyes in three lines.
  for (let i = 0; i < 18; i++) {
    const x = -2.25 + i * 0.26;
    for (const z of [-0.26, 0, 0.26]) {
      addMesh(body, new THREE.SphereGeometry(0.075, 7, 5), i % 3 ? m.glassWarm : m.lampCool, x, 0.62 - Math.abs(z) * 0.15, z);
      addMesh(body, new THREE.SphereGeometry(0.032, 6, 5), m.iron, x + 0.02, 0.668 - Math.abs(z) * 0.15, z + 0.03);
    }
  }
  // Long graceful head.
  const neck = addGroup(root, 2.35, 0.74, 0);
  tubeFromPoints([[0, 0, 0], [0.7, 0.12, 0.06], [1.3, 0.4, 0.02], [1.65, 0.32, 0]], 0.31, m.stonePale, neck, 18, 8);
  addMesh(neck, new THREE.SphereGeometry(0.34, 12, 8), m.coral, 1.72, 0.32, 0).scale.set(1.25, 0.68, 0.72);
  // Paper-fan side fins that open slowly.
  const fins = [];
  for (const side of [-1, 1]) {
    const fan = addGroup(body, 1.5, -0.02, side * 0.52);
    const fanGeo = new THREE.CylinderGeometry(0.04, 0.82, 0.025, 12, 1, false, 0, Math.PI);
    const mesh = addMesh(fan, fanGeo, side > 0 ? m.glass : m.glassWarm, 0, 0.08, 0);
    mesh.rotation.set(Math.PI / 2, 0.3 * side, side * 0.2);
    fins.push(fan);
  }
  for (let i = 0; i < 9; i++) {
    const x = -0.9 + i * 0.23;
    addMesh(body, new THREE.ConeGeometry(0.09, 0.26, 5), m.jade, x, 0.43, 0).rotation.z = 0.1;
  }
  root.userData.animate = (t) => {
    body.position.y = 0.72 + Math.sin(t * 0.7) * 0.04;
    neck.rotation.z = Math.sin(t * 0.48) * 0.05;
    fins.forEach((f, i) => { f.rotation.x = Math.sin(t * 0.72 + i * Math.PI) * 0.25; });
  };
  root.userData.species = 'keelback';
  root.userData.height = 1.35;
  root.userData.length = 6.5;
  return root;
}

function createAwl(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 504 });
  const root = new THREE.Group();
  root.name = 'Velvet awl';
  const g = addGroup(root, 0, 0.47, 0);
  addMesh(g, new THREE.SphereGeometry(0.38, 13, 9), m.violet, 0, 0, 0).scale.set(1.35, 0.68, 0.72);
  // Folded seed-shaped head, slit eyes, slender hinge limbs.
  const head = addGroup(g, 0.55, 0.11, 0);
  addMesh(head, new THREE.ConeGeometry(0.25, 0.62, 6), m.iron, 0, 0, 0).rotation.z = -Math.PI / 2;
  addMesh(head, new THREE.ConeGeometry(0.12, 0.41, 5), m.coral, 0.13, 0.02, 0.12).rotation.z = -Math.PI / 2;
  for (const z of [-0.18, 0.18]) {
    addMesh(head, new THREE.SphereGeometry(0.045, 8, 6), m.lamp, 0.39, 0.07, z);
    addMesh(head, new THREE.SphereGeometry(0.021, 7, 5), m.iron, 0.425, 0.076, z * 1.08);
  }
  const limbs = [];
  for (let i = 0; i < 4; i++) {
    const z = i % 2 ? -0.35 : 0.35;
    const x = i < 2 ? 0.22 : -0.25;
    const l = addGroup(root, x, 0.55, z);
    cylinderBetween([0, 0, 0], [0.16, 0.15, z > 0 ? 0.38 : -0.38], 0.07, 0.05, m.violet, l, 6);
    cylinderBetween([0.16, 0.15, z > 0 ? 0.38 : -0.38], [0.3, -0.52, z > 0 ? 0.46 : -0.46], 0.05, 0.035, m.copper, l, 6);
    addMesh(l, new THREE.ConeGeometry(0.06, 0.24, 5), m.brass, 0.35, -0.6, z > 0 ? 0.49 : -0.49).rotation.z = -1.0;
    limbs.push(l);
  }
  const wheel = addMesh(root, new THREE.TorusGeometry(0.28, 0.085, 8, 18), m.coral, -0.63, 0.31, 0);
  wheel.rotation.y = Math.PI / 2;
  root.userData.animate = (t) => {
    g.position.y = 0.47 + Math.sin(t * 1.7) * 0.025;
    head.rotation.y = Math.sin(t * 0.62) * 0.15;
    limbs.forEach((l, i) => { l.rotation.x = Math.sin(t * 1.1 + i * 0.8) * 0.035; });
    wheel.rotation.x = t * 0.22;
  };
  root.userData.species = 'awl';
  root.userData.height = 1.15;
  return root;
}

function createCrab(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 505 });
  const root = new THREE.Group();
  root.name = 'Tile crab';
  const g = addGroup(root, 0, 0.25, 0);
  addMesh(g, new THREE.SphereGeometry(0.22, 11, 8), m.coral, 0, 0, 0).scale.set(1.1, 0.54, 0.95);
  // Mosaic tile carried as a roof.
  const tileMats = [m.ceramic, m.glass, m.salt, m.terracotta, m.jade];
  for (let i = 0; i < 9; i++) {
    const a = i * TAU / 9;
    const tile = addMesh(g, new THREE.BoxGeometry(0.16, 0.045, 0.14), tileMats[i % tileMats.length], Math.cos(a) * 0.18, 0.21, Math.sin(a) * 0.16);
    tile.rotation.set((i % 3 - 1) * 0.13, a, (i % 2 - 0.5) * 0.18);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      cylinderBetween([side * 0.13, -0.03, -0.09 + i * 0.1], [side * 0.4, -0.22, -0.16 + i * 0.14], 0.022, 0.014, m.coral, g, 5);
    }
    const claw = addGroup(g, side * 0.32, 0.02, 0.22);
    tubeFromPoints([[0, 0, 0], [side * 0.15, 0.09, 0.12], [side * 0.2, 0.25, 0.20]], 0.034, m.coral, claw, 10, 5);
    addMesh(claw, new THREE.SphereGeometry(0.085, 8, 6), m.ceramic, side * 0.2, 0.28, 0.21).scale.set(0.7, 1.1, 0.75);
  }
  root.userData.animate = (t) => {
    g.rotation.z = Math.sin(t * 2.2) * 0.035;
    g.position.y = 0.25 + Math.abs(Math.sin(t * 2.2)) * 0.018;
  };
  root.userData.species = 'crab';
  root.userData.height = 0.55;
  return root;
}

function createMoth(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 506 });
  const root = new THREE.Group();
  root.name = 'Mirror moth';
  const g = addGroup(root, 0, 0.55, 0);
  const wingMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbd4e0, roughness: 0.22, metalness: 0.48, emissive: 0x3e4e6b,
    emissiveIntensity: 0.45, transparent: true, opacity: 0.86, side: THREE.DoubleSide,
  });
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(0.56, 0.30);
  wingShape.lineTo(0.45, -0.03);
  wingShape.lineTo(0.62, -0.31);
  wingShape.lineTo(0.05, -0.2);
  const wingGeo = new THREE.ShapeGeometry(wingShape);
  const left = addGroup(g, -0.03, 0, 0);
  const right = addGroup(g, 0.03, 0, 0);
  const lwm = addMesh(left, wingGeo, wingMat);
  lwm.scale.x = -1;
  addMesh(right, wingGeo, wingMat);
  addMesh(g, new THREE.CapsuleGeometry(0.045, 0.25, 4, 7), m.iron, 0, 0, 0).rotation.z = Math.PI / 2;
  for (const x of [-0.16, 0.16]) {
    addMesh(g, new THREE.SphereGeometry(0.06, 8, 6), m.ceramic, x, 0.04, 0.05);
    addMesh(g, new THREE.SphereGeometry(0.028, 7, 5), m.iron, x, 0.07, 0.09);
    tubeFromPoints([[x, 0.08, 0], [x * 1.45, 0.25, 0.02], [x * 1.7, 0.33, 0.08]], 0.009, m.brass, g, 8, 4);
  }
  root.userData.animate = (t) => {
    g.position.y = 0.55 + Math.sin(t * 1.8) * 0.035;
    left.rotation.z = Math.sin(t * 4.0) * 0.38 + 0.15;
    right.rotation.z = -Math.sin(t * 4.0) * 0.38 - 0.15;
  };
  root.userData.species = 'moth';
  root.userData.height = 0.78;
  return root;
}

function createBeetle(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 507 });
  const root = new THREE.Group();
  root.name = 'Cuff beetle';
  const pink = new THREE.MeshStandardMaterial({ color: 0xf08f93, roughness: 0.62 });
  const segs = [];
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7;
    const s = addMesh(root, new THREE.SphereGeometry(0.115, 9, 7), i === 0 ? m.ceramic : pink, Math.cos(a) * 0.18, 0.08, Math.sin(a) * 0.18);
    s.scale.set(1.0, 0.74, 1.12);
    segs.push(s);
  }
  addMesh(root, new THREE.SphereGeometry(0.13, 10, 7), pink, 0.27, 0.10, 0).scale.set(1.1, 0.9, 0.92);
  for (const x of [0.21, 0.31]) addMesh(root, new THREE.SphereGeometry(0.025, 7, 5), m.iron, x, 0.15, 0.10);
  for (const side of [-1, 1]) tubeFromPoints([[0.28, 0.15, side * 0.05], [0.48, 0.28, side * 0.13], [0.56, 0.26, side * 0.20]], 0.012, m.brass, root, 8, 4);
  root.userData.animate = (t) => {
    root.rotation.y = Math.sin(t * 1.8) * 0.35;
    segs.forEach((s, i) => { s.scale.y = 0.74 + Math.sin(t * 3 + i * 0.8) * 0.09; });
  };
  root.userData.species = 'beetle';
  root.userData.height = 0.35;
  return root;
}

function createDiver(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 508 });
  const root = new THREE.Group();
  root.name = 'Stove diver';
  const g = addGroup(root, 0, 0.28, 0);
  addMesh(g, new THREE.SphereGeometry(0.32, 13, 9), m.ceramic, 0, 0, 0).scale.set(1.5, 0.46, 0.84);
  addMesh(g, new THREE.SphereGeometry(0.23, 12, 8), m.lamp, 0.02, -0.09, 0.10).scale.set(1.1, 0.48, 0.72);
  for (const x of [-0.26, 0.26]) addMesh(g, new THREE.SphereGeometry(0.038, 7, 5), m.iron, x, 0.11, 0.23);
  const fins = [];
  for (const [x, z] of [[0.42, 0.05], [-0.43, 0.06], [0.05, -0.18]]) {
    const f = addMesh(g, new THREE.ConeGeometry(0.17, 0.42, 5), m.coral, x, 0.02, z);
    f.rotation.z = x > 0 ? -1.05 : x < 0 ? 1.05 : 0;
    f.rotation.x = z < 0 ? -0.8 : 0.2;
    fins.push({ f, baseRotX: f.rotation.x });
  }
  tubeFromPoints([[0.22, 0.13, 0], [0.42, 0.29, 0.04], [0.52, 0.41, -0.05]], 0.018, m.brass, g, 8, 4);
  addMesh(g, new THREE.SphereGeometry(0.035, 8, 6), m.glow, 0.52, 0.41, -0.05);
  root.userData.animate = (t) => {
    g.position.y = 0.28 + Math.sin(t * 1.7) * 0.045;
    g.rotation.y = Math.sin(t * 0.9) * 0.18;
    fins.forEach(({ f, baseRotX }, i) => { f.rotation.x = baseRotX + Math.sin(t * 2.2 + i) * 0.14; });
  };
  root.userData.species = 'diver';
  root.userData.height = 0.62;
  return root;
}

function createLimpet(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 509 });
  const root = new THREE.Group();
  root.name = 'Piston limpet';
  const g = addGroup(root, 0, 0.22, 0);
  addMesh(g, new THREE.CylinderGeometry(0.2, 0.37, 0.36, 14, 2), m.stoneDark, 0, 0, 0);
  addMesh(g, new THREE.TorusGeometry(0.22, 0.075, 8, 20), m.ceramic, 0, 0.17, 0).rotation.x = Math.PI / 2;
  addMesh(g, new THREE.CylinderGeometry(0.14, 0.14, 0.05, 16), m.moss, 0, 0.205, 0);
  const feelers = [];
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10;
    const f = addGroup(g, Math.cos(a) * 0.14, 0.22, Math.sin(a) * 0.14);
    tubeFromPoints([[0, 0, 0], [Math.cos(a) * 0.13, 0.16, Math.sin(a) * 0.13], [Math.cos(a + 0.25) * 0.26, 0.28, Math.sin(a + 0.25) * 0.26]], 0.018, m.copper, f, 8, 4);
    addMesh(f, new THREE.SphereGeometry(0.03, 7, 5), i % 2 ? m.sulfur : m.lampCool, Math.cos(a + 0.25) * 0.26, 0.28, Math.sin(a + 0.25) * 0.26);
    feelers.push(f);
  }
  root.userData.animate = (t) => {
    g.scale.y = 1 + Math.sin(t * 0.9) * 0.025;
    feelers.forEach((f, i) => { f.rotation.y = Math.sin(t * 1.15 + i * 0.7) * 0.14; });
  };
  root.userData.species = 'limpet';
  root.userData.height = 0.68;
  return root;
}

function createTurnleaf(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 510 });
  const root = new THREE.Group();
  root.name = 'Turnleaf';
  const center = addGroup(root, 0, 0.95, 0);
  const left = addGroup(center, -0.06, 0, 0);
  const right = addGroup(center, 0.06, 0, 0);
  const l1 = addMesh(left, createLeafGeometry(), m.leafGold, 0, 0, 0);
  l1.scale.set(1.25, 1.1, 0.45);
  l1.rotation.z = 0.68;
  const l2 = addMesh(right, createLeafGeometry(), m.leafViolet, 0, 0, 0);
  l2.scale.set(1.25, 1.1, 0.45);
  l2.rotation.z = -0.68;
  addMesh(center, new THREE.CapsuleGeometry(0.045, 0.42, 4, 7), m.brass, 0, 0, 0).rotation.z = Math.PI / 2;
  tubeFromPoints([[0, 0, 0], [0.03, -0.4, 0.04], [-0.04, -0.76, 0.08]], 0.018, m.moss, center, 12, 4);
  addMesh(center, new THREE.SphereGeometry(0.055, 8, 6), m.glow, 0, 0.02, 0.13);
  root.userData.animate = (t) => {
    center.position.y = 0.95 + Math.sin(t * 1.2) * 0.06;
    left.rotation.z = Math.sin(t * 1.85) * 0.20;
    right.rotation.z = -Math.sin(t * 1.85) * 0.20;
  };
  root.userData.species = 'turnleaf';
  root.userData.height = 2.0;
  return root;
}

function createKite(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 511 });
  const root = new THREE.Group();
  root.name = 'Milk kite';
  const g = addGroup(root, 0, 1.45, 0);
  const veil = new THREE.MeshPhysicalMaterial({
    color: 0xd7f1df, emissive: 0x326f79, emissiveIntensity: 0.35,
    transparent: true, opacity: 0.6, roughness: 0.28, side: THREE.DoubleSide, depthWrite: false,
  });
  addMesh(g, new THREE.SphereGeometry(0.32, 15, 10), veil, 0, 0, 0).scale.set(0.72, 1.2, 0.66);
  addMesh(g, new THREE.TorusGeometry(0.23, 0.035, 6, 18), m.brass, 0, 0.32, 0).rotation.x = Math.PI / 2;
  const bladders = [];
  for (const [x, y, z] of [[-0.42, 0.16, 0.04], [0.39, -0.02, 0.08], [0.08, -0.51, -0.03]]) {
    const b = addMesh(g, new THREE.SphereGeometry(0.13, 10, 7), veil, x, y, z);
    b.scale.set(0.8, 1.12, 0.8);
    tubeFromPoints([[0, 0, 0], [x * 0.4, y * 0.5 + 0.12, z * 0.4], [x, y, z]], 0.011, m.brass, g, 9, 4);
    bladders.push(b);
  }
  for (let i = 0; i < 4; i++) {
    tubeFromPoints([[0, -0.32, 0], [0.1 * Math.sin(i * 2), -0.72, 0.06 * i], [0.2 * Math.cos(i * 1.4), -1.15, 0.04]], 0.012, m.clothCream, g, 11, 4);
  }
  root.userData.animate = (t) => {
    g.position.y = 1.45 + Math.sin(t * 1.1) * 0.09;
    g.rotation.y = Math.sin(t * 0.55) * 0.28;
    bladders.forEach((b, i) => { b.scale.y = 1.12 + Math.sin(t * 1.7 + i * 1.7) * 0.09; });
  };
  root.userData.species = 'kite';
  root.userData.height = 2.7;
  return root;
}

function createSnail(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 512 });
  const root = new THREE.Group();
  root.name = 'Cartographer snail';
  const g = addGroup(root, 0, 0.28, 0);
  // Flat punched-ticket shell like a spool.
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.42, 0.26, 18), m.salt, 0, 0.2, 0).rotation.z = Math.PI / 2;
  addMesh(g, new THREE.TorusGeometry(0.22, 0.045, 6, 18), m.brass, 0, 0.2, 0).rotation.y = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    addMesh(g, new THREE.CylinderGeometry(0.038, 0.038, 0.03, 7), m.iron, 0.15, 0.2 + Math.cos(a) * 0.28, Math.sin(a) * 0.28).rotation.z = Math.PI / 2;
  }
  // Soft body and pollen line across shell.
  addMesh(g, new THREE.SphereGeometry(0.26, 13, 8), m.ceramic, 0.14, 0.02, 0).scale.set(1.45, 0.44, 0.8);
  for (const z of [-0.11, 0.11]) {
    tubeFromPoints([[0.34, 0.08, z], [0.52, 0.32, z * 1.35], [0.68, 0.39, z * 1.55]], 0.024, m.ceramic, g, 9, 5);
    addMesh(g, new THREE.SphereGeometry(0.04, 7, 5), m.iron, 0.68, 0.39, z * 1.55);
  }
  tubeFromPoints([[-0.38, 0.35, 0.01], [-0.08, 0.41, 0.02], [0.19, 0.36, 0.015]], 0.028, m.leafGold, g, 10, 5);
  root.userData.animate = (t) => {
    g.position.y = 0.28 + Math.abs(Math.sin(t * 0.9)) * 0.012;
    g.rotation.z = Math.sin(t * 0.7) * 0.025;
  };
  root.userData.species = 'snail';
  root.userData.height = 0.85;
  return root;
}

function createBridle(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 513 });
  const root = new THREE.Group();
  root.name = 'Bridle';
  const g = addGroup(root, 0, 0.95, 0);
  const body = addMesh(g, new THREE.SphereGeometry(1, 22, 14), m.leaf, 0, 0.2, 0);
  body.scale.set(3.2, 0.68, 0.84);
  // Ferns hanging as false feet, tapping before motion.
  const fronds = [];
  for (let i = 0; i < 14; i++) {
    const x = -2.45 + i * 0.37;
    for (const side of [-1, 1]) {
      const f = addGroup(g, x, 0.12, side * 0.45);
      cylinderBetween([0, 0, 0], [0.06, -0.62, side * 0.18], 0.07, 0.04, m.moss, f, 6);
      for (let j = 0; j < 4; j++) {
        const leaf = addMesh(f, createLeafGeometry(), j % 2 ? m.leafGold : m.leafViolet, 0.06, -0.18 - j * 0.12, side * (0.06 + j * 0.045));
        leaf.scale.set(0.42, 0.56, 0.3);
        leaf.rotation.set(side * 0.7, j * 1.5, side * (0.65 + j * 0.25));
      }
      fronds.push(f);
    }
  }
  // Head with mouth under the fifth arch and leafy false antlers.
  const head = addGroup(root, 2.55, 1.12, 0);
  tubeFromPoints([[0, 0, 0], [0.45, 0.38, 0], [0.93, 0.3, 0.04], [1.26, 0.05, 0.04]], 0.29, m.leaf, head, 20, 8);
  addMesh(head, new THREE.SphereGeometry(0.31, 12, 9), m.leafViolet, 1.34, 0.02, 0.05).scale.set(1.2, 0.68, 0.8);
  addMesh(head, new THREE.TorusGeometry(0.15, 0.055, 6, 16, Math.PI * 1.25), m.brass, 1.33, -0.14, 0.19).rotation.set(0.1, 0, 0.7);
  for (const [z, tilt] of [[-0.25, -0.45], [0.25, 0.45]]) {
    const stem = addGroup(head, 0.7, 0.43, z);
    cylinderBetween([0, 0, 0], [-0.15, 0.55, z * 0.3], 0.035, 0.02, m.moss, stem, 6);
    for (let j = 0; j < 3; j++) {
      const leaf = addMesh(stem, createLeafGeometry(), j % 2 ? m.leafGold : m.leaf, -0.15, 0.34 + j * 0.01, z * 0.3);
      leaf.scale.set(0.5, 0.72, 0.35);
      leaf.rotation.set(z * 0.8, j * 0.8, tilt + j * 0.45);
    }
  }
  root.userData.animate = (t) => {
    g.position.y = 0.95 + Math.sin(t * 0.72) * 0.04;
    fronds.forEach((f, i) => { f.rotation.x = Math.sin(t * 0.9 + i * 0.6) * 0.095; });
    head.rotation.z = Math.sin(t * 0.58) * 0.035;
  };
  root.userData.species = 'bridle';
  root.userData.height = 2.0;
  root.userData.length = 7.2;
  return root;
}

export function createCreature(species, opts = {}) {
  switch (species) {
    case 'sailback': return createSailback(opts);
    case 'keelback': return createKeelback(opts);
    case 'awl': return createAwl(opts);
    case 'crab': return createCrab(opts);
    case 'moth': return createMoth(opts);
    case 'beetle': return createBeetle(opts);
    case 'diver': return createDiver(opts);
    case 'limpet': return createLimpet(opts);
    case 'turnleaf': return createTurnleaf(opts);
    case 'kite': return createKite(opts);
    case 'snail': return createSnail(opts);
    case 'bridle': return createBridle(opts);
    default:
      throw new Error(`Unknown creature species: ${species}`);
  }
}

// ---------------------------------------------------------------------------
// Reusable environmental props
// ---------------------------------------------------------------------------

export function createLamp(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 701 });
  const color = opts.color ?? 0xffd286;
  const style = opts.style ?? 'post';
  const g = new THREE.Group();
  const glass = m.lamp.clone();
  glass.color.set(color);
  glass.emissive.set(color);
  const height = opts.height ?? (style === 'hanging' ? 1.1 : 2.6);
  if (style === 'hanging') {
    addMesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.52, 6), m.brass, 0, 0.36, 0);
    addMesh(g, new THREE.CylinderGeometry(0.12, 0.2, 0.11, 8), m.brass, 0, 0.1, 0);
    addMesh(g, new THREE.SphereGeometry(0.17, 12, 9), glass, 0, -0.09, 0).scale.set(0.75, 1.1, 0.75);
    addMesh(g, new THREE.CylinderGeometry(0.11, 0.12, 0.06, 8), m.brass, 0, -0.28, 0);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      cylinderBetween([Math.cos(a) * 0.13, 0.03, Math.sin(a) * 0.13], [Math.cos(a) * 0.12, -0.26, Math.sin(a) * 0.12], 0.011, 0.011, m.brass, g, 5, false);
    }
  } else {
    addMesh(g, new THREE.CylinderGeometry(0.055, 0.10, height, 8), m.iron, 0, height / 2, 0);
    addMesh(g, new THREE.CylinderGeometry(0.13, 0.18, 0.12, 8), m.brass, 0, height + 0.02, 0);
    addMesh(g, new THREE.SphereGeometry(0.18, 12, 9), glass, 0, height + 0.22, 0).scale.set(0.78, 1.12, 0.78);
    addMesh(g, new THREE.CylinderGeometry(0.12, 0.22, 0.1, 8), m.brass, 0, height + 0.43, 0);
    const finial = addMesh(g, new THREE.SphereGeometry(0.055, 8, 6), m.brass, 0, height + 0.52, 0);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      cylinderBetween([Math.cos(a) * 0.14, height + 0.07, Math.sin(a) * 0.14], [Math.cos(a) * 0.13, height + 0.38, Math.sin(a) * 0.13], 0.012, 0.012, m.brass, g, 5, false);
    }
  }
  if (opts.light) {
    const light = new THREE.PointLight(color, opts.intensity ?? 1.5, opts.distance ?? 8, 2);
    light.position.set(0, style === 'hanging' ? -0.12 : height + 0.2, 0);
    light.userData.baseIntensity = light.intensity;
    g.add(light);
    g.userData.light = light;
  }
  g.userData.kind = 'lamp';
  g.userData.glass = glass;
  g.userData.update = (time) => {
    const flicker = 0.93 + Math.sin(time * 7.1 + (opts.seed ?? 1)) * 0.035 + Math.sin(time * 12.8) * 0.02;
    glass.emissiveIntensity = (opts.emissive ?? 2.4) * flicker;
    if (g.userData.light) g.userData.light.intensity = g.userData.light.userData.baseIntensity * flicker;
  };
  return g;
}

// Tree silhouettes: each one changes trunk height and girth, crown spread,
// lean, bough count, hanging strands and how many roots grip the soil, so a
// row of valley trees no longer reads as one shape stamped six times.
const TREE_SHAPES = {
  round: { trunk: [1.5, 2.9], thick: 0.18, forkY: 0.88, boughs: 3, bough: [0.9, 1.6], rise: [0.55, 0.95], blob: [0.52, 0.34, 0.46], spread: [0.75, 0.56], lean: 0.12, roots: 4, droop: 0 },
  broad: { trunk: [1.1, 1.5], thick: 0.23, forkY: 0.8, boughs: 4, bough: [1.12, 1.72], rise: [0.4, 0.72], blob: [0.58, 0.3, 0.5], spread: [0.95, 0.46], lean: 0.2, roots: 6, droop: 2 },
  tall: { trunk: [2.1, 2.75], thick: 0.16, forkY: 0.86, boughs: 3, bough: [0.58, 0.95], rise: [0.75, 1.25], blob: [0.4, 0.4, 0.38], spread: [0.4, 0.5], lean: 0.08, roots: 4, droop: 0 },
  weeping: { trunk: [1.85, 2.3], thick: 0.17, forkY: 0.9, boughs: 3, bough: [0.78, 1.12], rise: [0.5, 0.85], blob: [0.42, 0.3, 0.4], spread: [0.6, 0.36], lean: 0.32, roots: 5, droop: 8 },
  gnarled: { trunk: [1.25, 1.75], thick: 0.25, forkY: 0.72, boughs: 4, bough: [0.95, 1.5], rise: [0.5, 0.9], blob: [0.54, 0.34, 0.46], spread: [0.85, 0.52], lean: 0.4, roots: 7, droop: 2, gnarl: 0.5 },
  // Wide, flat-topped parasol crown on a stout bough.
  umbrella: { trunk: [2.0, 2.7], thick: 0.21, forkY: 0.86, boughs: 5, bough: [1.4, 2.05], rise: [0.2, 0.46], blob: [0.64, 0.24, 0.6], spread: [1.1, 0.28], lean: 0.18, roots: 5, droop: 1 },
  // Narrow poplar-like spire: short boughs stacked into a tall column.
  column: { trunk: [2.5, 3.2], thick: 0.15, forkY: 0.36, boughs: 5, bough: [0.4, 0.68], rise: [0.85, 1.35], blob: [0.34, 0.54, 0.34], spread: [0.24, 0.52], lean: 0.05, roots: 3, droop: 0 },
  // Twin-trunk coppice: two stems fork from one root plate, each with its own crown.
  twin: { trunk: [1.5, 2.0], thick: 0.2, forkY: 0.84, boughs: 3, bough: [0.85, 1.3], rise: [0.55, 0.9], blob: [0.5, 0.34, 0.44], spread: [0.72, 0.5], lean: 0.35, roots: 7, droop: 1, twin: true },
  // Crooked orchard tree: a kinked, heavily leaning trunk with low fat boughs.
  crooked: { trunk: [1.3, 1.9], thick: 0.23, forkY: 0.78, boughs: 4, bough: [0.95, 1.45], rise: [0.45, 0.85], blob: [0.5, 0.32, 0.44], spread: [0.88, 0.46], lean: 0.62, roots: 7, droop: 2, gnarl: 0.9 },
};

export function createTree(opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 702 });
  const style = opts.style ?? 'round';
  const silhouette = opts.silhouette && TREE_SHAPES[opts.silhouette] ? opts.silhouette : 'round';
  const shape = TREE_SHAPES[silhouette];
  const scale = opts.scale ?? 1;
  const seed = opts.seed ?? 100;
  const rand = mulberry32(seed);
  const root = new THREE.Group();
  const trunkMat = style === 'violet' ? m.violet : style === 'gold' ? m.woodDark : m.woodDark;
  // Leaf palettes per tint: deep jade, sunlit gold-green, amber, violet and the
  // classic mixed green. They all reuse the shared painterly materials, so the
  // extra variety costs no new textures.
  const leafMats = style === 'violet' ? [m.leafViolet, m.leaf]
    : style === 'gold' ? [m.leafGold, m.leaf]
      : style === 'deep' ? [m.leaf, m.leafViolet]
        : style === 'amber' ? [m.leafGold, m.leafViolet]
          : style === 'jade' ? [m.leaf, m.leaf]
            : [m.leaf, m.leafGold];
  const trunkH = (shape.trunk[0] + rand() * (shape.trunk[1] - shape.trunk[0])) * scale;
  const leafGeo = createLeafGeometry();
  const crownBlobGeo = new THREE.IcosahedronGeometry(1, 1);
  const crowns = [];
  // Forking, leaning trunk: every tree bends its own way, and crooked / gnarled
  // shapes add a kinked elbow so no two trunks trace the same curve.
  const fork = addGroup(root);
  const lean = (opts.lean ?? 1) * shape.lean * trunkH * 0.55;
  const lx = (rand() - 0.5) * 2 * lean;
  const lz = (rand() - 0.5) * 1.6 * lean;
  const gnarl = shape.gnarl ?? 0.15;
  const midX = lx * 0.34 + (rand() - 0.5) * 0.14 * scale + (rand() - 0.5) * gnarl * 0.34 * scale;
  const midZ = lz * 0.34 + (rand() - 0.5) * 0.12 * scale + (rand() - 0.5) * gnarl * 0.3 * scale;
  const elbowX = midX + lx * 0.34 + (rand() - 0.5) * gnarl * 0.26 * scale;
  const elbowZ = midZ + lz * 0.34 + (rand() - 0.5) * gnarl * 0.22 * scale;
  const trunkPts = [
    [0, -0.05 * scale, 0], [midX * 0.55, trunkH * 0.3, midZ * 0.55],
    [elbowX, trunkH * 0.66, elbowZ], [lx, trunkH, lz],
  ];
  tubeFromPoints(trunkPts, shape.thick * scale, trunkMat, fork, 16, 7);
  // Buttress flare at the foot and exposed roots that arch out and grip the
  // soil (visual only: they sit on the ground around the trunk).
  const flare = addMesh(fork, new THREE.CylinderGeometry(shape.thick * 0.85 * scale, shape.thick * 2.05 * scale, 0.4 * scale, 8), trunkMat, 0, 0.14 * scale, 0);
  flare.rotation.y = rand() * TAU;
  // Roots and the buttress flare are walked over, never walls: only the
  // upright trunk should ever become an implicit collider.
  flare.userData.noBlocker = true;
  if (opts.roots !== false) {
    // Root styles: some trees spread long snake-like surface roots that lift
    // in an arch and dip again, others dig in shorter with knuckled knees.
    const arching = silhouette === 'gnarled' || silhouette === 'crooked' || silhouette === 'twin' || rand() < 0.3;
    const rootCount = Math.max(3, shape.roots + (rand() < 0.4 ? 1 : 0));
    const rootBase = rand() * TAU;
    for (let r = 0; r < rootCount; r++) {
      const a = rootBase + r * TAU / rootCount + (rand() - 0.5) * 0.6;
      const long = arching && r % 3 === 0;
      const reach = (long ? 1.0 + rand() * 0.55 : 0.62 + rand() * 0.55) * scale;
      const ca = Math.cos(a), sa = Math.sin(a);
      const bend = (rand() - 0.5) * 0.75;
      const thick = (0.062 + rand() * 0.036) * scale * (long ? 1.25 : 1);
      const lift = (long ? 0.2 + rand() * 0.12 : 0.1 + rand() * 0.05) * scale;
      const rootMesh = tubeFromPoints([
        [ca * 0.1 * scale, 0.3 * scale, sa * 0.1 * scale],
        [ca * reach * 0.3 - sa * bend * 0.26, lift + 0.06 * scale, sa * reach * 0.3 + ca * bend * 0.26],
        [ca * reach * 0.56 + sa * bend * 0.14, 0.05 * scale, sa * reach * 0.56 - ca * bend * 0.14],
        [ca * reach * 0.8 - sa * bend * 0.32, lift * 0.72, sa * reach * 0.8 + ca * bend * 0.32],
        [ca * reach, -0.03 * scale, sa * reach],
      ], thick, trunkMat, fork, 12, 6);
      rootMesh.userData.noBlocker = true;
      if (arching && r % 2 === 0) {
        // A knuckled knee where the root surfaces.
        const kn = addMesh(fork, new THREE.IcosahedronGeometry(thick * 1.7, 0), trunkMat,
          ca * reach * 0.56 + sa * bend * 0.14, 0.05 * scale, sa * reach * 0.56 - ca * bend * 0.14);
        kn.scale.set(1.3, 0.8, 1.1);
        kn.rotation.y = a;
        kn.userData.noBlocker = true;
      }
    }
  }
  // The canopy (boughs, blobs, hanging strands) never becomes a collider;
  // before this, high branches cast invisible head-height blockers far wider
  // than the trunk and fenced off lanes near edge trees.
  const growCrown = (cx, cy, cz, boughBias = 0, countScale = 1) => {
    const crown = new THREE.Group();
    crown.position.set(cx, cy, cz);
    crown.userData.noBlocker = true;
    root.add(crown);
    crowns.push(crown);
    const boughR = 0.09 * scale * (shape.thick / 0.18);
    const boughs = Math.max(2, Math.round(shape.boughs * countScale));
    for (let b = 0; b < boughs; b++) {
      const a = b * TAU / boughs + rand() * 0.7 + boughBias;
      const len = (shape.bough[0] + rand() * (shape.bough[1] - shape.bough[0])) * scale;
      const rise = (shape.rise[0] + rand() * (shape.rise[1] - shape.rise[0])) * scale;
      const start = [0, 0, 0];
      const end = [Math.cos(a) * len, rise, Math.sin(a) * len];
      tubeFromPoints([start, [end[0] * 0.58, end[1] * 0.75, end[2] * 0.58 + (rand() - 0.5) * 0.12 * scale], end], boughR, trunkMat, crown, 10, 6);
      const clusters = 2 + ((b + boughBias * 10) % 3 < 1 ? 1 : 0) + (b % 2);
      for (let c = 0; c < clusters; c++) {
        const cl = new THREE.Group();
        cl.position.set(
          end[0] + (rand() - 0.5) * shape.spread[0] * scale,
          end[1] + (rand() - 0.5) * shape.spread[1] * scale,
          end[2] + (rand() - 0.5) * shape.spread[0] * scale,
        );
        const blob = new THREE.Mesh(crownBlobGeo, leafMats[(c + b) % leafMats.length]);
        const bs = 0.8 + rand() * 0.42;
        blob.scale.set(shape.blob[0] * bs * scale, shape.blob[1] * bs * scale, shape.blob[2] * bs * scale);
        blob.rotation.set(rand() * 0.5, rand() * TAU, rand() * 0.4);
        blob.castShadow = true;
        blob.receiveShadow = true;
        cl.add(blob);
        // Layered broadleaf star, pointed and visibly authored.
        for (let l = 0; l < 2; l++) {
          const leaf = new THREE.Mesh(leafGeo, leafMats[(c + l + b) % leafMats.length]);
          leaf.scale.setScalar((0.74 + rand() * 0.42) * scale * (silhouette === 'tall' || silhouette === 'column' ? 0.86 : 1));
          leaf.rotation.set((rand() - 0.5) * 1.05, rand() * TAU, (rand() - 0.5) * 0.9 + l * 1.7);
          leaf.castShadow = true;
          cl.add(leaf);
        }
        crown.add(cl);
      }
      // Weeping / gnarled crowns trail thin shoots hung with leaves.
      for (let d = 0; d < shape.droop; d++) {
        const drop = (0.5 + rand() * 0.75) * scale;
        const dx = end[0] + (rand() - 0.5) * 0.9 * scale, dz = end[2] + (rand() - 0.5) * 0.9 * scale;
        const topY = end[1] - 0.04 * scale;
        tubeFromPoints([
          [dx, topY, dz],
          [dx + (rand() - 0.5) * 0.16 * scale, topY - drop * 0.5, dz + (rand() - 0.5) * 0.16 * scale],
          [dx + (rand() - 0.5) * 0.22 * scale, topY - drop, dz + (rand() - 0.5) * 0.22 * scale],
        ], 0.02 * scale, trunkMat, crown, 8, 4);
        for (let k = 0; k < 2; k++) {
          const leaf = new THREE.Mesh(leafGeo, leafMats[(d + k + b) % leafMats.length]);
          leaf.scale.setScalar((0.42 + rand() * 0.24) * scale);
          leaf.position.set(dx + (rand() - 0.5) * 0.12 * scale, topY - drop * (0.35 + k * 0.4), dz + (rand() - 0.5) * 0.12 * scale);
          leaf.rotation.set(Math.PI - 0.3 + rand() * 0.5, rand() * TAU, (rand() - 0.5) * 0.6);
          leaf.castShadow = false;
          crown.add(leaf);
        }
      }
    }
    return crown;
  };
  growCrown(lx, trunkH * shape.forkY, lz);
  // Twin-trunk coppice: a second, thinner stem leans the opposite way out of
  // the same root plate and carries its own smaller crown.
  if (shape.twin) {
    const side = rand() < 0.5 ? -1 : 1;
    const t2h = trunkH * (0.74 + rand() * 0.16);
    const lx2 = -side * (0.55 + rand() * 0.35) * trunkH * 0.42;
    const lz2 = side * (rand() - 0.5) * 0.5 * trunkH * 0.3;
    tubeFromPoints([
      [0, -0.04 * scale, 0], [lx2 * 0.25, t2h * 0.34, lz2 * 0.25],
      [lx2 * 0.66 + side * 0.1 * scale, t2h * 0.68, lz2 * 0.66], [lx2, t2h, lz2],
    ], shape.thick * 0.82 * scale, trunkMat, fork, 14, 7);
    const flare2 = addMesh(fork, new THREE.CylinderGeometry(shape.thick * 0.72 * scale, shape.thick * 1.5 * scale, 0.34 * scale, 8), trunkMat, lx2 * 0.04, 0.12 * scale, lz2 * 0.04);
    flare2.userData.noBlocker = true;
    growCrown(lx2, t2h * (shape.forkY + 0.02), lz2, 1.3, 0.75);
  }
  root.userData.animate = (t) => {
    crowns.forEach((crown, ci) => {
      crown.rotation.z = Math.sin(t * 0.55 + seed + ci * 1.7) * 0.018;
      crown.children.forEach((c, i) => {
        if (i % 4 === 0) c.rotation.y = Math.sin(t * 0.72 + i + seed) * 0.038;
      });
    });
  };
  root.userData.kind = 'tree';
  root.userData.silhouette = silhouette;
  return root;
}

export function createPlant(kind = 'bean', opts = {}) {
  const m = opts.materials ?? createPainterlyMaterials({ seed: 703 });
  const growth = Math.min(1.25, Math.max(0.05, opts.growth ?? 1));
  const root = new THREE.Group();
  const stemMat = m.moss;
  const leafMat = kind.includes('violet') ? m.leafViolet : kind.includes('gold') ? m.leafGold : m.leaf;
  const stemH = (kind === 'bell' ? 0.72 : kind === 'reed' ? 0.95 : kind === 'moss' ? 0.18 : 0.46) * growth;
  if (kind === 'moss') {
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      const blob = addMesh(root, new THREE.IcosahedronGeometry(0.10 + (i % 3) * 0.035, 1), i % 2 ? m.moss : m.leaf, Math.cos(a) * 0.2, 0.08, Math.sin(a) * 0.2);
      blob.scale.y = 0.55;
    }
    root.userData.height = 0.25 * growth;
  } else {
    tubeFromPoints([[0, 0, 0], [0.04, stemH * 0.42, 0.04], [-0.05, stemH * 0.78, 0], [0.02, stemH, 0.02]], 0.026, stemMat, root, 10, 5);
    const leafCount = kind === 'reed' ? 7 : kind === 'bean' ? 5 : 6;
    for (let i = 0; i < leafCount; i++) {
      const t = 0.22 + i * (0.65 / leafCount);
      const leaf = addMesh(root, createLeafGeometry(), leafMat, 0, stemH * t, 0);
      const size = (kind === 'bell' ? 0.55 : 0.68) * growth * (0.72 + (i % 3) * 0.13);
      leaf.scale.set(size * (i % 2 ? 1 : -1), size, size * 0.5);
      leaf.rotation.set(0.12 * (i % 3), i * 2.1, (i % 2 ? 1 : -1) * (0.8 + i * 0.07));
    }
    if (['bean', 'bell', 'tomato', 'pear', 'plum', 'pea', 'radish', 'carrot'].includes(kind)) {
      const fruitMat = kind === 'bell' ? m.coral : kind === 'pear' || kind === 'tomato' ? m.sulfur : kind === 'plum' ? m.violet : kind === 'radish' ? m.coral : m.leafGold;
      const fruit = addMesh(root, kind === 'bell' ? new THREE.ConeGeometry(0.11 * growth, 0.28 * growth, 7) : new THREE.SphereGeometry(0.10 * growth, 9, 7), fruitMat, 0.02, stemH * 0.82, 0.12);
      fruit.scale.y = kind === 'bell' ? 1.0 : 1.18;
      if (kind === 'bell') fruit.rotation.z = 0.3;
    }
    if (kind === 'hinge' || kind === 'lastbell') {
      for (let i = 0; i < 5; i++) {
        const a = i * TAU / 5;
        const petal = addMesh(root, createLeafGeometry(), m.ceramic, Math.cos(a) * 0.08, stemH, Math.sin(a) * 0.08);
        petal.scale.set(0.25 * growth, 0.36 * growth, 0.25);
        petal.rotation.set(0.4, a, a + 1.5);
      }
      addMesh(root, new THREE.SphereGeometry(0.055 * growth, 8, 6), m.glow, 0, stemH + 0.035, 0);
    }
    root.userData.height = stemH + 0.2;
  }
  root.userData.animate = (t) => {
    root.rotation.z = Math.sin(t * 1.25 + (opts.seed ?? 0)) * 0.035;
  };
  root.userData.kind = 'plant';
  return root;
}

export function createDustMotes(count = 80, opts = {}) {
  // Points are deliberately cheap and deterministic; region kit can reuse one
  // cloud for each atmosphere instead of drawing many alpha sprites.
  const rand = mulberry32(opts.seed ?? 600);
  const n = Math.max(0, count | 0);
  const positions = new Float32Array(n * 3);
  const base = new Float32Array(n * 3);
  const phases = new Float32Array(n);
  const radiusX = opts.radiusX ?? 16;
  const radiusZ = opts.radiusZ ?? 12;
  const height = opts.height ?? 5;
  for (let i = 0; i < n; i++) {
    const x = (rand() - 0.5) * radiusX * 2;
    const y = 0.15 + rand() * height;
    const z = (rand() - 0.5) * radiusZ * 2;
    positions.set([x, y, z], i * 3);
    base.set([x, y, z], i * 3);
    phases[i] = rand() * TAU;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: opts.color ?? 0xffe0a5,
    size: opts.size ?? 0.065,
    transparent: true,
    opacity: opts.opacity ?? 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.userData.animate = (t) => {
    const p = geo.attributes.position;
    for (let i = 0; i < n; i++) {
      const ph = phases[i];
      p.setXYZ(
        i,
        base[i * 3] + Math.sin(t * 0.22 + ph) * 0.22,
        base[i * 3 + 1] + Math.sin(t * 0.47 + ph * 1.3) * 0.18,
        base[i * 3 + 2] + Math.cos(t * 0.19 + ph * 0.7) * 0.2,
      );
    }
    p.needsUpdate = true;
  };
  points.userData.kind = 'particles';
  return points;
}

export function createRainCurtain(opts = {}) {
  const count = Math.max(0, opts.count ?? 180);
  const width = opts.width ?? 28;
  const depth = opts.depth ?? 18;
  const height = opts.height ?? 8;
  const length = opts.length ?? 0.75;
  const rand = mulberry32(opts.seed ?? 720);
  const positions = new Float32Array(count * 6);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = (rand() - 0.5) * width;
    const y = rand() * height;
    const z = (rand() - 0.5) * depth;
    positions.set([x, y, z, x - 0.12, y + length, z + 0.05], i * 6);
    phases[i] = rand();
    speeds[i] = 0.8 + rand() * 0.7;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: opts.color ?? 0xbce5e8,
    transparent: true,
    opacity: opts.opacity ?? 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.userData.animate = (t) => {
    const p = geo.attributes.position;
    for (let i = 0; i < count; i++) {
      const fall = ((t * speeds[i] * 2.6 + phases[i] * height) % height);
      const x = positions[i * 6];
      const z = positions[i * 6 + 2];
      const y = height - fall;
      p.setXYZ(i * 2, x - fall * 0.05, y, z);
      p.setXYZ(i * 2 + 1, x - fall * 0.05 - 0.10, y + length, z + 0.04);
    }
    p.needsUpdate = true;
  };
  lines.userData.kind = 'rain';
  return lines;
}

