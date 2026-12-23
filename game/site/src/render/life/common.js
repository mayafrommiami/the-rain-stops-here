// Shared district dressing recipe. Each ./<region>.js calls commonLife with
// its own palette and rectangles, then adds its signature set pieces.
//
// A theme describes:
//   walkY        ground height of the playable deck / lane
//   groundY      ground height off the deck (meadow / shore / ice)
//   meadow       rects (outside the walk band) that get clumped grass
//   verge        rects on the deck edges that get a thin tuft line
//   flowers      [{ x, z, r, n, palette }] flower beds (off-lane or tucked at edges)
//   petals       [{ x, z, r, n, colors }]
//   puddles      [{ x, z, rx, rz, color }]
//   pebbles      [{ x, z, r, n, color }]
//   hedges       [{ x0, z0, x1, z1 }] bush/fern runs along the edge of the lane
//   fenceLines   [{ x0, z0, x1, z1, y0, y1, material }]
//   air          { butterflies:{box,n,colors,y}, drifters:{...}, birds:{...}, clouds:{...}, glows:[...] }
// Rectangles use region-local coordinates; everything is seeded.

export function commonLife(life, theme = {}) {
  const { rand, m } = life;
  const grassColors = theme.grass ?? [0x5f8f4a, 0x7fae55, 0x4c7a52];
  const groundY = theme.groundY ?? 0;
  const walkY = theme.walkY ?? life.surfaceY;
  const exclude = (x, z) => typeof theme.exclude === 'function' && theme.exclude(x, z);

  // 1. Ground paint first so everything else can sit on top of it.
  for (const p of theme.moss ?? []) {
    life.patch(p.x, p.z, p.rx ?? p.r, p.rz ?? p.r, {
      y: p.y ?? groundY, color: p.color ?? 0x5d7a3c, opacity: p.opacity ?? 0.5, blobs: p.blobs ?? 3,
    });
  }
  for (const p of theme.puddles ?? []) {
    life.puddle(p.x, p.z, p.rx, p.rz, { y: p.y ?? walkY, color: p.color ?? 0x8fd4d6, opacity: p.opacity ?? 0.5, ripples: p.ripples });
  }
  for (const p of theme.petals ?? []) {
    life.petals(p.x, p.z, p.r ?? 2, { y: (p.y ?? walkY) + 0.012, count: p.n ?? 18, colors: p.colors ?? theme.petalColors, size: p.size ?? 0.075, exclude: p.exclude });
  }

  // 2. Meadows outside the lane: clumped grass, not noise.
  for (const rect of theme.meadow ?? []) {
    life.grassField(rect, {
      y: rect.y ?? groundY, tufts: rect.tufts ?? 40, perTuft: rect.perTuft ?? 6, height: rect.height ?? 0.34,
      colors: rect.colors ?? grassColors, exclude: rect.exclude ?? exclude, sway: 0.012, phase: rand() * 6,
    });
  }
  // A thin fringe of tufts along the deck edges (tucked against the kerb).
  for (const rect of theme.verge ?? []) {
    life.grassField(rect, {
      y: rect.y ?? walkY, tufts: rect.tufts ?? 14, perTuft: rect.perTuft ?? 4, height: rect.height ?? 0.2,
      colors: rect.colors ?? grassColors, exclude: rect.exclude ?? exclude, tuftRadius: 0.16, sway: 0.008, phase: rand() * 6,
    });
  }

  // 3. Small scatters.
  for (const p of theme.pebbles ?? []) {
    life.pebbles(p.x, p.z, p.r ?? 1.2, { y: (p.y ?? walkY) + 0.01, count: p.n ?? 6, size: p.size ?? 0.08, color: p.color ?? 0x8b8f96, exclude: p.exclude });
  }
  for (const f of theme.flowers ?? []) {
    life.flowerBed(f.x, f.z, f.r ?? 1.1, { y: (f.y ?? walkY) + 0.01, count: f.n ?? 9, palette: f.palette ?? theme.flowerColors, height: f.height ?? 0.24, size: f.size ?? 0.85, exclude: f.exclude ?? exclude });
  }
  for (const b of theme.bushes ?? []) {
    life.bush(b.x, b.z, b.s ?? 1, { y: (b.y ?? groundY) + 0.01, berries: b.berries, materials: b.materials });
  }
  for (const f of theme.ferns ?? []) {
    life.fern(f.x, f.z, f.s ?? 1, { y: (f.y ?? groundY) + 0.01, materials: f.materials });
  }

  // 4. Verge hedges: low bush runs just outside the walkable lane.
  for (const h of theme.hedges ?? []) {
    const len = Math.hypot(h.x1 - h.x0, h.z1 - h.z0);
    const n = Math.max(2, Math.round(len / (h.every ?? 1.5)));
    for (let i = 0; i < n; i += 1) {
      const k = n === 1 ? 0.5 : i / (n - 1);
      const x = h.x0 + (h.x1 - h.x0) * k + (rand() - 0.5) * (h.jitter ?? 0.5);
      const z = h.z0 + (h.z1 - h.z0) * k + (rand() - 0.5) * (h.jitter ?? 0.5);
      const s = (h.s ?? 0.85) * (0.7 + rand() * 0.65);
      const kind = Math.floor(rand() * 4);
      if (kind === 0) life.fern(x, z, s * 1.05, { y: h.y ?? groundY });
      else life.bush(x, z, s, { y: h.y ?? groundY, berries: h.berries });
      if (rand() < (h.reeds ?? 0)) life.reed(x + 0.3, z, s, { y: h.y ?? groundY });
    }
  }

  // 5. Fences.
  for (const f of theme.fenceLines ?? []) {
    life.fence(f.x0, f.z0, f.x1, f.z1, { y0: f.y0 ?? groundY, y1: f.y1 ?? f.y0 ?? groundY, spacing: f.spacing ?? 1.35, height: f.height ?? 0.78, material: f.material, lean: f.lean ?? 0.06 });
  }

  // 6. Moving air.
  const air = theme.air ?? {};
  if (air.clouds) life.cloudShadows({ count: air.clouds.n ?? 3, opacity: air.clouds.opacity ?? 0.13, size: air.clouds.size ?? 7, speed: air.clouds.speed ?? 0.35, area: air.clouds.area ?? { minX: -26, maxX: 26, minZ: -8, maxZ: 14 }, y: air.clouds.y ?? (groundY + 0.05) });
  if (air.butterflies) life.butterflies({ box: air.butterflies.box, count: air.butterflies.n ?? 6, colors: air.butterflies.colors, y: air.butterflies.y ?? (walkY + 1.1), scale: air.butterflies.scale ?? 1, exclude: air.butterflies.exclude });
  if (air.drifters) life.drifters({ box: air.drifters.box, count: air.drifters.n ?? 18, colors: air.drifters.colors, y: air.drifters.y ?? (walkY + 0.3), height: air.drifters.h ?? 3.2, size: air.drifters.size ?? 0.07, speed: air.drifters.speed ?? 0.45, fall: air.drifters.fall ?? 0.22, kind: air.drifters.kind, wind: air.drifters.wind ?? 1, emissive: air.drifters.emissive, emissiveIntensity: air.drifters.emissiveIntensity });
  if (air.birds) life.birds({ count: air.birds.n ?? 3, z: air.birds.z ?? -12, y: air.birds.y ?? 6.5, color: air.birds.color, speed: air.birds.speed ?? 1.1, scale: air.birds.scale ?? 1, span: air.birds.span ?? 34 });
  for (const g of air.glows ?? []) {
    life.glows(g.x, g.z, { count: g.n ?? 10, color: g.color, rx: g.rx ?? 3, rz: g.rz ?? 2.2, y: g.y ?? (walkY + 0.6), height: g.h ?? 1.8, size: g.size ?? 0.05, opacity: g.opacity ?? 0.85 });
  }
  for (const s of air.steam ?? []) {
    life.steam(s.x, s.y ?? (walkY + 0.2), s.z, { count: s.n ?? 5, color: s.color ?? 0xffffff, opacity: s.opacity ?? 0.18, height: s.h ?? 2.4, size: s.size ?? 0.3, spread: s.spread ?? 0.5, life: s.life ?? 3.2 });
  }
}
