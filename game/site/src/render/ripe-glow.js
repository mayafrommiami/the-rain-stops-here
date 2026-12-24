// Pure description of the "ready to harvest" luminescence that wraps a ripe
// garden crop. Nothing here touches the DOM or three.js so the balance and the
// per-crop tints can be asserted from Node; game-render.js turns the returned
// plan into sprites, a ground pool, a point light and an emissive lift.
//
// Rune Factory read: a ripe plant should look like it is quietly announcing
// itself from across the garden. Every tint leans golden dawn, then shifts a
// little toward what the crop is (bean gold, tomato rose, radish coral, ink
// cap teal, blossom pink, Last Bell white-gold).

export const RIPE_GLOW_TAU = Math.PI * 2;

// color: main halo / pool / point-light tint.
// secondary: bright core star bloom and the alternate sparkle tint.
// intensity: overall strength multiplier (0.9 quiet .. 1.08 radiant).
// sparkles: how many rising star motes orbit the plant (4..6).
export const RIPE_GLOW_PALETTE = {
  pocket_bean: { color: '#ffd166', secondary: '#fff3c4', intensity: 1.02, sparkles: 5 },
  small_carrot: { color: '#ffb45c', secondary: '#ffe6b8', intensity: 0.98, sparkles: 5 },
  glass_tomato: { color: '#ff8fa3', secondary: '#ffe0e2', intensity: 1.04, sparkles: 5 },
  tin_potato: { color: '#ffd98a', secondary: '#fff2cf', intensity: 0.94, sparkles: 4 },
  lantern_pear: { color: '#ffe07a', secondary: '#fff7d2', intensity: 1.06, sparkles: 6 },
  rain_radish: { color: '#ff8577', secondary: '#ffd3c4', intensity: 1.00, sparkles: 5 },
  loom_reed: { color: '#f0d489', secondary: '#fff5d6', intensity: 0.95, sparkles: 4 },
  ink_cap: { color: '#63dfd0', secondary: '#d8fff7', intensity: 1.00, sparkles: 5 },
  mirror_cress: { color: '#b6f2df', secondary: '#f4fffb', intensity: 0.96, sparkles: 4 },
  bell_pepper: { color: '#ff9d6c', secondary: '#ffe2c7', intensity: 1.00, sparkles: 5 },
  cloud_cotton: { color: '#fff3dd', secondary: '#ffffff', intensity: 1.00, sparkles: 5 },
  brine_plum: { color: '#a3abff', secondary: '#e4e8ff', intensity: 1.02, sparkles: 5 },
  storm_pea: { color: '#ffc470', secondary: '#fff1d2', intensity: 1.03, sparkles: 5 },
  lull_moss: { color: '#a5e8a6', secondary: '#e9ffe6', intensity: 0.92, sparkles: 4 },
  hinge_blossom: { color: '#ff9ec7', secondary: '#ffe2f0', intensity: 1.06, sparkles: 6 },
  last_bell: { color: '#fff0c2', secondary: '#ffffff', intensity: 1.08, sparkles: 6 },
};

export const RIPE_GLOW_DEFAULT = {
  color: '#ffd17a', secondary: '#fff3c9', intensity: 1, sparkles: 5,
};

// Growth at which a crop counts as ready to harvest (matches the farm's own
// `g >= 1` check in game-render.js and the agronomy rules).
export const RIPE_GROWTH = 1;

function phaseOf(cropId) {
  // Small FNV-1a hash folded into a stable starting phase in [0, TAU).
  const text = String(cropId ?? '');
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (((h >>> 0) % 1024) / 1024) * RIPE_GLOW_TAU;
}

/**
 * Describe the ripe luminescence for one crop. Pure and deterministic: the
 * same cropId and growth always return the same plan. Unripe crops return
 * `ripe: false` with every visual field zeroed so callers can gate on either.
 */
export function ripeGlowFor(cropId, growth) {
  const g = Number(growth);
  const ripe = Number.isFinite(g) && g >= RIPE_GROWTH;
  const id = cropId == null ? '' : String(cropId);
  const tint = RIPE_GLOW_PALETTE[id] || RIPE_GLOW_DEFAULT;
  if (!ripe) {
    return {
      ripe: false,
      cropId: id,
      color: tint.color,
      secondary: tint.secondary,
      intensity: 0,
      haloWidth: 0,
      haloHeight: 0,
      haloOpacity: 0,
      haloLift: 0,
      coreSize: 0,
      coreOpacity: 0,
      coreLift: 0,
      poolWidth: 0,
      poolDepth: 0,
      poolOpacity: 0,
      sparkleCount: 0,
      sparkleSize: 0,
      sparkleRadius: 0,
      sparkleRise: 0,
      lightIntensity: 0,
      pulseSpeed: 0,
      emissiveIntensity: 0,
      phase: phaseOf(id),
    };
  }
  const k = tint.intensity;
  return {
    ripe: true,
    cropId: id,
    color: tint.color,
    secondary: tint.secondary,
    intensity: k,
    // Soft halo: an upright oval so it never reads as a flat disc.
    haloWidth: 1.7 * k,
    haloHeight: 2.08 * k,
    haloOpacity: Math.min(0.8, 0.5 * k),
    haloLift: 0.47,
    // Star bloom sitting in the heart of the plant: kept translucent so the
    // crop's own colours still read through the rays.
    coreSize: 0.9 * k,
    coreOpacity: Math.min(0.62, 0.44 * k),
    coreLift: 0.46,
    // Ground pool + hand-drawn petal wreath: sized to sit on the 1.44 x 1.24 bed.
    poolWidth: 2.34,
    poolDepth: 1.96,
    poolOpacity: Math.min(0.86, 0.68 * k),
    sparkleCount: tint.sparkles,
    sparkleSize: 0.25,
    sparkleRadius: 0.46,
    sparkleRise: 1.05,
    lightIntensity: 1.05 * k,
    pulseSpeed: 1.1 + 0.14 * k,
    emissiveIntensity: 0.4 * k,
    phase: phaseOf(id),
  };
}

/** Stable, plot-specific phase offset so neighbouring crops breathe out of step. */
export function ripeGlowPhase(info, plotIndex = 0) {
  const base = Number.isFinite(info?.phase) ? info.phase : 0;
  const idx = Number.isFinite(plotIndex) ? plotIndex : 0;
  const a = (base + idx * 1.91) % RIPE_GLOW_TAU;
  return a < 0 ? a + RIPE_GLOW_TAU : a;
}

/**
 * Additive glow reads brighter against the dark, so ease it down at night to
 * keep it magical rather than blinding. Smooth across the clock: 1 at noon,
 * about 0.78 at 17:10, 0.72 through the night.
 */
export function ripeNightDim(minute) {
  const m = Number.isFinite(minute) ? ((minute % 1440) + 1440) % 1440 : 720;
  // 0 at 06:00 and 18:00, 1 at noon.
  const daylight = Math.max(0, Math.sin(Math.PI * (m - 360) / 720));
  return 1 - 0.28 * (1 - daylight);
}
