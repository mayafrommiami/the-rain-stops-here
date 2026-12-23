// The Lantern Ice Road (Northern Pack): lead-coloured ice, snow ribbons, frost
// tufts, ice shards and slow snow drifting across the floes.
import { commonLife } from './common.js';

export default function dress(life) {
  const { m, rand } = life;
  const iceY = 0.03;
  const floeY = 0.38;

  // Signature: ice shard clusters on the floes and in the cracks.
  const iceA = life.mat(0xdfe8ff, { roughness: 0.2, metalness: 0.05, emissive: 0x4a5a9a, emissiveIntensity: 0.25, opacity: 0.92, flat: false });
  const iceB = life.mat(0xb8c8f8, { roughness: 0.22, metalness: 0.05, emissive: 0x3a4a8a, emissiveIntensity: 0.22, opacity: 0.9, flat: false });
  for (const [x, z, y, s] of [[-15.6, 1.4, iceY, 1.0], [-7.4, 2.4, 0.32, 0.85], [3.6, 7.6, 0.32, 0.95], [12.4, 1.2, 0.32, 1.05], [16.6, 7.0, iceY, 0.9], [-12.6, 7.4, 0.32, 0.9], [0.4, 0.6, iceY, 0.8]]) {
    for (let i = 0; i < 4; i += 1) {
      const a = rand() * 6.283, r = rand() * 0.5;
      const h = (0.4 + rand() * 0.6) * s;
      life.ctx.cone(0.1 * s + rand() * 0.05, h, i % 2 ? iceA : iceB, x + Math.cos(a) * r, y + h * 0.4, z + Math.sin(a) * r, { seg: 5, rot: [(rand() - 0.5) * 0.45, rand() * 6, (rand() - 0.5) * 0.45], cast: false });
    }
  }
  // Snow drifts (soft low domes) on the open ice outside the lane.
  for (let i = 0; i < 14; i += 1) {
    const x = -18 + rand() * 36;
    const z = rand() < 0.5 ? -1.5 + rand() * 1.6 : 8.2 + rand() * 2.6;
    life.disc(x, iceY + 0.02, z, 0.9 + rand() * 1.2, 0.5 + rand() * 0.6, life.mat(0xe9ecff, { roughness: 0.8, flat: false, opacity: 0.55, polygonOffset: true, depthWrite: false }), { rot: rand() * 3, receive: false });
  }
  // Aurora lantern posts along the ice road (cool green glow).
  for (const [x, z] of [[-14.2, 0.1], [5.4, 8.2], [14.6, 8.1]]) {
    life.lantern(x, z, { y: 0.3, color: 0x9ff0c8, intensity: 1.1, distance: 7, height: 2.2 });
  }

  commonLife(life, {
    walkY: floeY, groundY: iceY,
    grass: [0x9fb6d8, 0xb8c8e8, 0x8aa6c8, 0xd8e2f8],
    flowerColors: [0xd8e6ff, 0xbfe0ff, 0xe8d8ff],
    petalColors: [0xffffff, 0xdfe8ff, 0xc8d8ff],
    moss: [
      { x: -6, z: -0.6, rx: 4.2, rz: 1.0, color: 0x6a78b0, opacity: 0.28 },
      { x: 8, z: -0.4, rx: 4.4, rz: 1.0, color: 0x6a78b0, opacity: 0.28 },
      { x: 0, z: 9.4, rx: 5.0, rz: 1.0, color: 0x6a78b0, opacity: 0.26 },
    ],
    meadow: [
      { minX: -19, maxX: 19, minZ: -2.6, maxZ: -0.5, y: iceY, tufts: 40, height: 0.3 },
      { minX: -19, maxX: 19, minZ: 8.6, maxZ: 10.8, y: iceY, tufts: 36, height: 0.3 },
    ],
    verge: [
      { minX: -16, maxX: 16, minZ: 7.55, maxZ: 7.8, y: floeY, tufts: 10, height: 0.15 },
    ],
    flowers: [
      { x: -12, z: -1.4, r: 1.4, n: 10, y: iceY, height: 0.24, palette: [0xd8e6ff, 0xe8d8ff] },
      { x: 6, z: -1.3, r: 1.5, n: 11, y: iceY, height: 0.24, palette: [0xd8e6ff, 0xbfe0ff] },
      { x: 15, z: -1.4, r: 1.2, n: 9, y: iceY, height: 0.24, palette: [0xd8e6ff, 0xe8d8ff] },
      { x: -10, z: 9.3, r: 1.3, n: 10, y: iceY, height: 0.24 },
      { x: 2, z: 9.4, r: 1.2, n: 9, y: iceY, height: 0.24 },
      { x: 12, z: 9.3, r: 1.3, n: 10, y: iceY, height: 0.24 },
    ],
    pebbles: [{ x: -4, z: -1.4, r: 1.2, n: 6, y: iceY, color: 0xc8d4f0 }, { x: 11, z: 9.4, r: 1.2, n: 6, y: iceY, color: 0xc8d4f0 }],
    air: {
      clouds: { n: 3, opacity: 0.14, size: 9, speed: 0.35, color: 0x10103a, y: iceY + 0.05, area: { minX: -26, maxX: 26, minZ: -5, maxZ: 13 } },
      butterflies: { box: { minX: -12, maxX: 12, minZ: 3.0, maxZ: 7.2 }, n: 4, colors: [0xd8e6ff, 0xbfe0ff], y: floeY + 0.8, scale: 0.85 },
      drifters: { box: { minX: -19, maxX: 19, minZ: -4, maxZ: 11 }, n: 26, colors: [0xffffff, 0xdfe8ff, 0xc8d8ff, 0xe8d8ff], y: floeY + 0.4, h: 4.4, size: 0.06, speed: 0.35, fall: 0.5, kind: 'seed', wind: 0.7 },
      birds: { n: 1, z: -13, y: 8.2, color: 0x2a2a5a, speed: 0.8, scale: 1.1 },
      glows: [
        { x: -8, z: -0.8, n: 12, color: 0x9ff0e0, rx: 5, rz: 1.0, y: iceY + 0.2, h: 1.6, size: 0.05 },
        { x: 9, z: 9.3, n: 12, color: 0xb8c8ff, rx: 5, rz: 0.9, y: iceY + 0.2, h: 1.6, size: 0.05 },
      ],
    },
  });
}
