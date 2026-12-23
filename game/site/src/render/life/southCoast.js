// Ember Coast: dark basalt shore under a green sea. Ember sparks, warm tide
// pools, shells, shore grass and steam off sun-hot rocks.
import { commonLife } from './common.js';

export default function dress(life) {
  const { m, rand } = life;
  const seaY = 0.03;
  const shoreY = 0.42;

  // Signature: warm tide pools set into the basalt, ringed with pale salt.
  const rims = [0xffb07a, 0xffd0a0];
  for (const [x, z, rx, rz] of [[-11.2, 0.1, 1.1, 0.5], [4.4, 0.2, 1.3, 0.55], [12.6, 0.1, 1.0, 0.45], [-4.5, 7.9, 1.2, 0.5], [8.8, 7.9, 1.1, 0.5]]) {
    life.disc(x, shoreY + 0.008, z, rx * 1.18, rz * 1.22, life.mat(rims[Math.floor(rand() * 2)], { roughness: 0.9, opacity: 0.5, flat: false, polygonOffset: true, depthWrite: false }), { receive: false });
    life.puddle(x, z, rx, rz, { y: shoreY, color: 0x9ff2e6, opacity: 0.5 });
  }
  // Shells and pebbles scattered on the shore lip.
  for (let i = 0; i < 16; i += 1) {
    const x = -13 + rand() * 28;
    const z = rand() < 0.5 ? -0.5 + rand() * 1.0 : 7.3 + rand() * 0.9;
    if (life.inWalk(x, z, 0.1)) continue;
    const shellMat = i % 3 === 0 ? life.mat(0xffe6d0, { roughness: 0.5 }) : i % 3 === 1 ? life.mat(0xf0b8a0, { roughness: 0.5 }) : life.mat(0xd8c8b0, { roughness: 0.6 });
    life.ctx.sphere(0.07 + rand() * 0.05, shellMat, x, shoreY + 0.03, z, { scale: [1.2, 0.45, 1], rot: [0, rand() * 6, 0], seg: 7, cast: false });
  }
  // Hot-rock steam vents near the shelf.
  for (const [x, z] of [[-13.4, 6.9], [10.4, 7.0], [15.0, 1.2]]) {
    life.steam(x, shoreY + 0.1, z, { count: 5, color: 0xffe0c0, opacity: 0.2, height: 2.4, size: 0.32, spread: 0.5 });
  }
  // Ember drift: tiny warm sparks lifting over the basalt.
  for (const [x, z] of [[-8, 1.2], [6.8, 6.6], [13.0, 2.0]]) {
    life.glows(x, z, { count: 12, color: 0xffb060, rx: 4, rz: 1.6, y: shoreY + 0.2, height: 1.8, size: 0.05, opacity: 0.85 });
  }
  life.lantern(-13.0, 6.8, { y: shoreY, color: 0xffb070, intensity: 1.1, distance: 6.5, height: 2.0 });

  commonLife(life, {
    walkY: shoreY, groundY: seaY,
    grass: [0x6a7a3a, 0x8a8a44, 0x55683a, 0xa89a50],
    flowerColors: [0xffd0a0, 0xffe9c8, 0xff9a6a, 0xf0f0d8],
    petalColors: [0xffb07a, 0xffe0c0, 0xf0e8d0],
    moss: [
      { x: -10, z: 0.0, rx: 3.6, rz: 0.9, color: 0x3f4a2f, opacity: 0.45 },
      { x: 8, z: 7.8, rx: 4.0, rz: 0.9, color: 0x3f4a2f, opacity: 0.45 },
    ],
    meadow: [
      { minX: -15, maxX: 16, minZ: -3.2, maxZ: -0.35, y: seaY, tufts: 40, height: 0.32 },
      { minX: -15, maxX: 16, minZ: 8.4, maxZ: 10.6, y: seaY, tufts: 36, height: 0.32 },
    ],
    verge: [
      { minX: -13, maxX: 15, minZ: 7.25, maxZ: 7.5, y: shoreY + 0.01, tufts: 12, height: 0.18 },
      { minX: -13, maxX: 15, minZ: -0.15, maxZ: 0.25, y: shoreY + 0.01, tufts: 12, height: 0.18 },
    ],
    flowers: [
      { x: -11, z: 9.2, r: 1.4, n: 11, y: seaY, height: 0.26 },
      { x: 0, z: 9.3, r: 1.3, n: 10, y: seaY, height: 0.26 },
      { x: 10, z: 9.2, r: 1.4, n: 11, y: seaY, height: 0.26 },
      { x: -6, z: -1.6, r: 1.4, n: 11, y: seaY, height: 0.26 },
      { x: 6, z: -1.6, r: 1.4, n: 11, y: seaY, height: 0.26 },
    ],
    pebbles: [{ x: -9.5, z: 8.6, r: 1.4, n: 7, y: seaY, color: 0x4a4a52 }, { x: 7.5, z: -1.2, r: 1.3, n: 6, y: seaY, color: 0x4a4a52 }],
    hedges: [
      { x0: -14.5, z0: 0.2, x1: -6.0, z1: 0.15, y: seaY, s: 0.8, every: 2.0 },
      { x0: 6.5, z0: 0.15, x1: 15.5, z1: 0.2, y: seaY, s: 0.8, every: 2.0 },
    ],
    air: {
      clouds: { n: 4, opacity: 0.14, size: 9, speed: 0.4, color: 0x0a1c1c, y: seaY + 0.04, area: { minX: -24, maxX: 24, minZ: -6, maxZ: 13 } },
      butterflies: { box: { minX: -12, maxX: 14, minZ: 0.8, maxZ: 6.8 }, n: 5, colors: [0xffd0a0, 0xfff0c8, 0xff9a6a], y: shoreY + 0.8, scale: 0.95 },
      drifters: { box: { minX: -16, maxX: 16, minZ: -2, maxZ: 10 }, n: 18, colors: [0xffb060, 0xffe0b0, 0xff8a4a], y: shoreY + 0.4, h: 3.2, size: 0.05, speed: 0.45, fall: -0.15, kind: 'seed', emissive: 0xff7a3a, emissiveIntensity: 0.55 },
      birds: { n: 3, z: -12, y: 6.8, color: 0x16282e, speed: 1.1, scale: 1.2 },
    },
  });
}
