// The Red Orchard: coral path, warm grass at the edges, fallen fruit and
// petals under the trees, embers of colour in the air.
import { commonLife } from './common.js';

export default function dress(life) {
  const { rand } = life;
  const pathY = 0.15;
  const groundY = -0.05;

  // Fallen fruit dropped in little clusters under where the orchard trees stand.
  const fruits = [life.mat(0xd8452f, { roughness: 0.55, emissive: 0x3a0d08, emissiveIntensity: 0.25 }), life.mat(0xf0a23a, { roughness: 0.55, emissive: 0x3a2408, emissiveIntensity: 0.22 }), life.mat(0xb8324a, { roughness: 0.55 })];
  for (const [cx, cz] of [[-14.5, 9.0], [-6.5, 9.4], [3.0, 9.2], [10.5, 9.3], [16.0, 8.9], [-12, 1.4], [2, 1.2], [12, 1.3]]) {
    for (let i = 0; i < 5; i += 1) {
      const a = rand() * 6.283, r = rand() * 0.9;
      const s = 0.075 + rand() * 0.04;
      life.ctx.sphere(s, fruits[i % 3], cx + Math.cos(a) * r, groundY + 0.06 + 0.02, cz + Math.sin(a) * r * 0.8, { seg: 7, scale: [1, 0.9, 1], cast: false });
    }
  }
  // Two weathered crates at the edge of the path, tipped over and spilling fruit.
  for (const [x, z, rot] of [[-10.6, 7.55, 0.3], [12.6, 7.6, -0.4]]) {
    life.ctx.box(0.62, 0.42, 0.5, life.m.wood, x, groundY + 0.21, z, { rot: [0, rot, 0] });
    life.ctx.box(0.52, 0.05, 0.4, life.m.woodDark, x, groundY + 0.4, z, { rot: [0, rot, 0], cast: false });
  }
  // Low orchard lamps at the path corners.
  for (const [x, z] of [[-16.8, 7.55], [15.6, 7.5]]) {
    life.lantern(x, z, { y: 0.0, color: 0xffb06a, intensity: 1.15, distance: 6.5, height: 1.9 });
  }

  commonLife(life, {
    walkY: pathY, groundY,
    grass: [0x7a9a44, 0x9cae4e, 0x5f8a48, 0xc0a24a],
    flowerColors: [0xffd166, 0xff8a6a, 0xffe9c0, 0xf05a4a, 0xffc2d0],
    petalColors: [0xf05a4a, 0xffb07a, 0xffd8a0, 0xd8452f],
    moss: [
      { x: -9.5, z: 8.9, rx: 3.0, rz: 1.2, color: 0x6a6a34, opacity: 0.4 },
      { x: 8.5, z: 8.8, rx: 3.2, rz: 1.2, color: 0x6a6a34, opacity: 0.4 },
      { x: 0, z: 1.2, rx: 3.6, rz: 1.0, color: 0x5f6a3c, opacity: 0.36 },
    ],
    meadow: [
      { minX: -20, maxX: 20, minZ: 7.55, maxZ: 10.9, y: 0.0, tufts: 62, height: 0.4 },
      { minX: -20, maxX: 20, minZ: 0.1, maxZ: 3.05, y: 0.0, tufts: 40, height: 0.36 },
    ],
    verge: [
      { minX: -18, maxX: 18, minZ: 3.15, maxZ: 3.4, y: 0.1, tufts: 14, height: 0.17 },
      { minX: -18, maxX: 18, minZ: 7.1, maxZ: 7.34, y: 0.1, tufts: 14, height: 0.18 },
    ],
    flowers: [
      { x: -13.5, z: 8.7, r: 1.5, n: 14, y: 0.0, height: 0.3 },
      { x: -4.0, z: 9.0, r: 1.3, n: 12, y: 0.0, height: 0.28 },
      { x: 6.0, z: 8.8, r: 1.5, n: 14, y: 0.0, height: 0.3 },
      { x: 14.5, z: 9.2, r: 1.2, n: 11, y: 0.0, height: 0.28 },
      { x: -8.5, z: 1.1, r: 1.4, n: 12, y: 0.0, height: 0.3 },
      { x: 8.0, z: 1.0, r: 1.4, n: 12, y: 0.0, height: 0.3 },
      { x: -15.2, z: 4.6, r: 0.55, n: 5, y: pathY - 0.02, height: 0.16 },
      { x: 13.4, z: 5.6, r: 0.5, n: 5, y: pathY - 0.02, height: 0.16 },
    ],
    petals: [
      { x: -7, z: 5.4, r: 3.0, n: 20, y: pathY, size: 0.08 },
      { x: 5, z: 5.2, r: 3.2, n: 22, y: pathY, size: 0.08 },
      { x: 14, z: 5.5, r: 2.0, n: 12, y: pathY, size: 0.08 },
    ],
    puddles: [
      { x: -11.0, z: 6.6, rx: 0.6, rz: 0.3, y: pathY, color: 0xffc0a0, opacity: 0.42 },
      { x: 1.5, z: 4.0, rx: 0.55, rz: 0.28, y: pathY, color: 0xffc0a0, opacity: 0.42 },
    ],
    pebbles: [{ x: -15.0, z: 8.6, r: 1.2, n: 6, y: 0.0, color: 0xb09080 }, { x: 10.0, z: 1.0, r: 1.0, n: 5, y: 0.0, color: 0xb09080 }],
    hedges: [
      { x0: -19, z0: 7.6, x1: -11.5, z1: 7.7, y: 0.0, s: 0.85, every: 1.8, berries: 0xd8452f },
      { x0: -2.5, z0: 7.62, x1: 9.5, z1: 7.66, y: 0.0, s: 0.82, every: 1.9 },
      { x0: 10.5, z0: 7.66, x1: 19, z1: 7.6, y: 0.0, s: 0.9, every: 1.8, berries: 0xf0a23a },
      { x0: -19, z0: 3.02, x1: -5.0, z1: 3.0, y: 0.0, s: 0.78, every: 2.0 },
      { x0: 5.5, z0: 3.0, x1: 19, z1: 3.02, y: 0.0, s: 0.8, every: 2.0, berries: 0xd8452f },
    ],
    air: {
      clouds: { n: 3, opacity: 0.12, size: 8, speed: 0.3, color: 0x2a1414 },
      butterflies: { box: { minX: -15, maxX: 15, minZ: 3.4, maxZ: 9.8 }, n: 8, colors: [0xff8a5a, 0xffd166, 0xfff0c8, 0xf05a4a], y: 1.0, scale: 1.0 },
      drifters: { box: { minX: -19, maxX: 19, minZ: 0.5, maxZ: 10.6 }, n: 22, colors: [0xf05a4a, 0xffb07a, 0xffd8a0], y: 0.4, h: 3.4, size: 0.08, speed: 0.45, fall: 0.25 },
      birds: { n: 3, z: -13, y: 7.4, color: 0x2a1c16, speed: 1.05, scale: 1.0 },
      glows: [
        { x: -9, z: 8.9, n: 10, color: 0xffb07a, rx: 4, rz: 1.1, y: 0.5, h: 1.6, size: 0.05 },
        { x: 10, z: 8.8, n: 10, color: 0xffd166, rx: 4, rz: 1.1, y: 0.5, h: 1.6, size: 0.05 },
      ],
    },
  });
}
