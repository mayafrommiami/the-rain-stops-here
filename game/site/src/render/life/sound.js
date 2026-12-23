// The Outer Sound: cobalt water, a weathered landing. Kelp heads, tide-pool
// glints, gulls, drifting foam seeds and cold lantern light.
import { commonLife } from './common.js';

export default function dress(life) {
  const { m, rand } = life;
  const waterY = 0.03;
  const dockY = 0.72;

  // Signature: kelp heads bobbing in the water off the landing, in loose rafts.
  const kelpMat = life.mat(0x3f7a54, { roughness: 0.7, flat: false });
  const kelpTip = life.mat(0xa8c85a, { roughness: 0.7, flat: false });
  const kelps = [];
  for (let i = 0; i < 26; i += 1) {
    const x = -14 + rand() * 28;
    const z = rand() < 0.5 ? -2.5 + rand() * 4.0 : 7.2 + rand() * 2.6;
    if (life.inWalk(x, z, 0.2)) continue;
    const g = life.ctx.group('Kelp head', x, waterY, z);
    const h = 0.5 + rand() * 0.55;
    life.ctx.cyl(0.03, 0.04, h, kelpMat, 0, h / 2, 0, { parent: g, seg: 5, cast: false });
    life.ctx.sphere(0.13 + rand() * 0.06, i % 3 ? kelpMat : kelpTip, 0, h + 0.06, 0, { parent: g, seg: 7, scale: [1, 1.25, 1], cast: false });
    kelps.push({ g, ph: rand() * 6.28, h });
  }
  life.animate((t) => { for (const k of kelps) { k.g.rotation.z = Math.sin(t * 0.9 + k.ph) * 0.16; k.g.position.y = waterY + Math.sin(t * 1.1 + k.ph) * 0.03; } });

  // Signature: shoreline reeds and foam rings around the pier posts.
  for (let i = 0; i < 10; i += 1) {
    const x = -13.5 + rand() * 27;
    const z = rand() < 0.5 ? 1.55 + rand() * 0.25 : 6.75 + rand() * 0.4;
    life.reed(x, z, 0.7 + rand() * 0.4, { y: waterY, count: 3 + Math.floor(rand() * 3), stemColor: 0x7f8a4a, headColor: 0x6a4a2a });
  }
  for (const [x, z] of [[-14.0, 5.9], [-6.4, 6.75], [-13.6, 4.4]]) {
    life.puddle(x, z, 0.8, 0.5, { y: waterY, color: 0xe8f6f2, opacity: 0.3 });
  }
  // A cold lamp at the head of the landing.
  life.lantern(-14.2, 6.4, { y: 0.34, color: 0xbfe2ff, intensity: 1.1, distance: 6.5, height: 2.1 });

  commonLife(life, {
    walkY: dockY, groundY: waterY,
    grass: [0x5a7a52, 0x7a8a52, 0x4a6a5a],
    flowerColors: [0xdff2ff, 0xffe9c0, 0xbfe2ff],
    petalColors: [0xf0f8f4, 0xd8eef0, 0xfff0d8],
    petals: [
      { x: -10.0, z: 5.3, r: 1.6, n: 8, y: dockY, size: 0.06, colors: [0xf0f8f4, 0xfff0d8] },
    ],
    puddles: [
      { x: 1.5, z: 4.6, rx: 0.6, rz: 0.3, y: 0.3, color: 0xbfe6ee, opacity: 0.36 },
      { x: 10.0, z: 4.0, rx: 0.7, rz: 0.34, y: 0.3, color: 0xbfe6ee, opacity: 0.36 },
    ],
    pebbles: [
      { x: -6.0, z: 2.6, r: 1.2, n: 6, y: 0.3, color: 0x9a9488 },
      { x: 8.0, z: 1.2, r: 1.0, n: 5, y: 0.2, color: 0xb0a898 },
    ],
    air: {
      clouds: { n: 5, opacity: 0.14, size: 9, speed: 0.55, color: 0x0c2230, y: waterY + 0.03, area: { minX: -26, maxX: 26, minZ: -6, maxZ: 14 } },
      butterflies: { box: { minX: -12, maxX: 13, minZ: 2.2, maxZ: 6.4 }, n: 4, colors: [0xdff2ff, 0xfff0c8], y: 0.9, scale: 0.9 },
      drifters: { box: { minX: -16, maxX: 16, minZ: 0.5, maxZ: 9 }, n: 16, colors: [0xf0f8f4, 0xd8eef0, 0xbfe2ff], y: waterY + 0.4, h: 3.6, size: 0.06, speed: 0.8, fall: 0.1, kind: 'seed', wind: 1.3 },
      birds: { n: 4, z: -12, y: 6.8, color: 0xe8eef2, speed: 1.2, scale: 1.3, opacity: 0.85 },
      glows: [
        { x: -4, z: 7.8, n: 12, color: 0x9ff2e6, rx: 6, rz: 1.2, y: waterY + 0.2, h: 1.2, size: 0.05 },
        { x: 8, z: -0.4, n: 10, color: 0x9ff2e6, rx: 5, rz: 1.2, y: waterY + 0.2, h: 1.2, size: 0.05 },
      ],
    },
  });
}
