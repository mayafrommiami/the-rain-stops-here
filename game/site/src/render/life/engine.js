// The Weather Engine: a brass-and-violet machine deck adrift above the cloud
// line. Steam, ember sparks, rune glows and lit seams on the stone.
import { commonLife } from './common.js';

export default function dress(life) {
  const { m, rand } = life;
  const deckY = 0.25;      // bare hydraulic stone deck
  const plateY = 0.36;     // violet rune plate on top of the deck
  const laneY = 0.42;      // stone-pale lane

  // Signature: glowing rune seams in the violet plate flanking the lane.
  const seamMat = life.mat(0xd88a3a, { emissive: 0xd8742a, emissiveIntensity: 0.7, roughness: 0.6, opacity: 0.55, flat: false, polygonOffset: true, depthWrite: false });
  for (const z of [2.62, 9.28]) {
    for (let x = -19; x <= 19; x += 2.0) {
      life.disc(x, plateY + 0.008, z, 0.86, 0.032, seamMat, { rot: 0, receive: false });
    }
  }
  // Signature: warm exhaust drafts from grates at the deck corners.
  for (const [x, z] of [[-15.5, 10.2], [13.5, 10.3], [-12.5, 2.3], [14.5, 2.4]]) {
    life.ctx.cyl(0.42, 0.48, 0.08, m.iron, x, (z > 9.5 ? deckY : plateY) + 0.04, z, { seg: 10 });
    life.steam(x, (z > 9.5 ? deckY : plateY) + 0.12, z, { count: 5, color: 0xd6c8e8, opacity: 0.22, height: 2.6, size: 0.36, spread: 0.5, life: 3.4 });
  }
  // Small indicator lamps on short posts (outside the lane) with a warm pool.
  for (const [x, z] of [[-18.6, 9.8], [18.4, 9.9], [-17.8, 2.2]]) {
    life.lantern(x, z, { y: z > 9.4 ? deckY : plateY, color: 0xffb86a, intensity: 1.2, distance: 7, height: 2.0 });
  }
  // Bolts and rivet studs along the lane edges.
  for (let x = -16; x <= 16; x += 2.0) {
    for (const z of [3.35, 7.15]) {
      life.ctx.cyl(0.07, 0.09, 0.06, (Math.round(x) % 4 === 0) ? m.brass : m.iron, x + (rand() - 0.5) * 0.3, laneY + 0.01, z, { seg: 6, cast: false });
    }
  }

  commonLife(life, {
    walkY: laneY, groundY: deckY,
    grass: [0x5a7a52, 0x6f8a4a, 0x4a6a5a, 0x8a8a4a],
    flowerColors: [0xffc66a, 0xc8a6ff, 0xff9a5a, 0x9ad8ff],
    petalColors: [0xffc66a, 0xc8a6ff, 0xffe0a8],
    moss: [
      { x: -12.0, z: 10.4, rx: 3.2, rz: 0.8, color: 0x3f4a3a, opacity: 0.5, y: deckY },
      { x: 8.0, z: 10.4, rx: 3.4, rz: 0.8, color: 0x3f4a3a, opacity: 0.5, y: deckY },
      { x: 0.0, z: -6.5, rx: 5.0, rz: 1.2, color: 0x3a3a5a, opacity: 0.42, y: plateY },
    ],
    meadow: [
      { minX: -20, maxX: 20, minZ: 9.7, maxZ: 11.3, y: deckY + 0.01, tufts: 34, height: 0.26 },
      { minX: -22, maxX: -19.2, minZ: -4, maxZ: 9.0, y: plateY, tufts: 20, height: 0.28 },
      { minX: 19.2, maxX: 22, minZ: -4, maxZ: 9.0, y: plateY, tufts: 20, height: 0.28 },
    ],
    verge: [
      { minX: -17, maxX: 17, minZ: 9.42, maxZ: 9.62, y: plateY, tufts: 12, height: 0.16 },
    ],
    flowers: [
      { x: -15, z: 10.7, r: 1.2, n: 8, y: deckY + 0.01, height: 0.22, palette: [0xffc66a, 0xff9a5a] },
      { x: -4, z: 10.75, r: 1.0, n: 7, y: deckY + 0.01, height: 0.22, palette: [0xc8a6ff, 0x9ad8ff] },
      { x: 6, z: 10.7, r: 1.2, n: 8, y: deckY + 0.01, height: 0.22, palette: [0xffc66a, 0xff9a5a] },
      { x: 16, z: 10.7, r: 1.0, n: 7, y: deckY + 0.01, height: 0.22, palette: [0xc8a6ff, 0x9ad8ff] },
      { x: -20.6, z: 5.0, r: 0.8, n: 6, y: plateY, height: 0.2 },
      { x: 20.6, z: 5.0, r: 0.8, n: 6, y: plateY, height: 0.2 },
    ],
    petals: [
      { x: 0, z: 5.2, r: 5.0, n: 18, y: laneY, size: 0.07 },
      { x: -8, z: 10.6, r: 2.4, n: 10, y: deckY, size: 0.07 },
    ],
    puddles: [
      { x: -6.0, z: 4.6, rx: 0.6, rz: 0.28, y: laneY, color: 0xb8a8e8, opacity: 0.38 },
      { x: 8.5, z: 6.2, rx: 0.55, rz: 0.26, y: laneY, color: 0xb8a8e8, opacity: 0.38 },
    ],
    pebbles: [{ x: -10.0, z: 10.5, r: 1.4, n: 6, y: deckY, color: 0x6a6480 }, { x: 10.0, z: 10.5, r: 1.4, n: 6, y: deckY, color: 0x6a6480 }],
    hedges: [
      { x0: -19.5, z0: 10.9, x1: -5.5, z1: 10.95, y: deckY, s: 0.7, every: 2.2 },
      { x0: 5.5, z0: 10.95, x1: 19.5, z1: 10.9, y: deckY, s: 0.7, every: 2.2, berries: 0xffc66a },
    ],
    air: {
      clouds: { n: 4, opacity: 0.14, size: 9, speed: 0.5, color: 0x0a0c20, y: deckY + 0.04, area: { minX: -28, maxX: 28, minZ: -7, maxZ: 14 } },
      butterflies: { box: { minX: -14, maxX: 14, minZ: 3.4, maxZ: 8.4 }, n: 5, colors: [0xffc66a, 0x9ad8ff, 0xc8a6ff], y: laneY + 0.9, scale: 0.9 },
      drifters: { box: { minX: -20, maxX: 20, minZ: 1.0, maxZ: 11 }, n: 20, colors: [0xffc66a, 0xff9a5a, 0xffe6b0], y: laneY + 0.3, h: 3.6, size: 0.05, speed: 0.5, fall: -0.1, kind: 'seed', emissive: 0xff8a3a, emissiveIntensity: 0.6 },
      birds: { n: 2, z: -13, y: 8.0, color: 0x1a1c3a, speed: 0.9, scale: 1.15 },
      glows: [
        { x: -8, z: 10.3, n: 12, color: 0xffc66a, rx: 5, rz: 0.7, y: deckY + 0.3, h: 1.6, size: 0.05 },
        { x: 8, z: 10.3, n: 12, color: 0xffc66a, rx: 5, rz: 0.7, y: deckY + 0.3, h: 1.6, size: 0.05 },
        { x: 0, z: -5.0, n: 12, color: 0x9ad8ff, rx: 8, rz: 2.0, y: plateY + 0.4, h: 1.8, size: 0.05, opacity: 0.6 },
      ],
    },
  });
}
