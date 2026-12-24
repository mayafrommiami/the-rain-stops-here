import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RIPE_GLOW_PALETTE, RIPE_GLOW_DEFAULT, RIPE_GROWTH, RIPE_GLOW_TAU,
  ripeGlowFor, ripeGlowPhase, ripeNightDim,
} from '../site/src/render/ripe-glow.js';
import { CROPS } from '../site/src/content/world.js';

const hexToRgb = (hex) => {
  assert.match(hex, /^#[0-9a-f]{6}$/i, `expected #rrggbb, got ${hex}`);
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
};

test('ripe crops are exactly growth >= 1; everything unripe is fully zeroed', () => {
  const bean = RIPE_GLOW_PALETTE.pocket_bean;
  for (const g of [0, 0.28, 0.5, 0.99, RIPE_GROWTH - 0.0001]) {
    const info = ripeGlowFor('pocket_bean', g);
    assert.equal(info.ripe, false, `growth ${g} must not glow`);
    assert.equal(info.color, bean.color, 'unripe still reports its tint for stable shape');
    for (const key of ['intensity', 'haloWidth', 'haloHeight', 'haloOpacity', 'coreSize', 'coreOpacity',
      'poolWidth', 'poolDepth', 'poolOpacity', 'sparkleCount', 'sparkleSize', 'sparkleRadius',
      'sparkleRise', 'lightIntensity', 'pulseSpeed', 'emissiveIntensity']) {
      assert.equal(info[key], 0, `${key} should be 0 when unripe`);
    }
  }
  for (const bad of [undefined, null, NaN, 'nope', -1]) {
    assert.equal(ripeGlowFor('pocket_bean', bad).ripe, false);
  }
  for (const g of [1, 1.0001, 1.1, 1.25]) {
    const info = ripeGlowFor('pocket_bean', g);
    assert.equal(info.ripe, true, `growth ${g} should glow`);
    assert.ok(info.intensity > 0.8);
    assert.ok(info.haloOpacity > 0.3 && info.haloOpacity <= 0.8);
    assert.ok(info.poolOpacity > 0.3 && info.poolOpacity <= 0.86);
    assert.ok(info.lightIntensity > 0.5 && info.lightIntensity < 2, 'no blinding point light');
    assert.ok(info.emissiveIntensity > 0.2 && info.emissiveIntensity < 0.7);
    assert.ok(info.sparkleCount >= 4 && info.sparkleCount <= 6 && Number.isInteger(info.sparkleCount));
    assert.ok(info.haloHeight > info.haloWidth, 'halo is an upright oval, not a circle');
    assert.ok(info.poolWidth >= 2.2 && info.poolDepth <= 2.0, 'pool is fitted to the garden bed');
  }
});

test('ripe glow is deterministic for a crop and varies per crop', () => {
  assert.deepEqual(ripeGlowFor('glass_tomato', 1.1), ripeGlowFor('glass_tomato', 1.1));
  assert.deepEqual(ripeGlowFor('last_bell', 1), ripeGlowFor('last_bell', 1.25));
  const colors = new Set(Object.values(RIPE_GLOW_PALETTE).map((p) => p.color));
  assert.ok(colors.size >= 14, 'most crops get their own tint');
  assert.equal(ripeGlowFor('pocket_bean', 1).color, RIPE_GLOW_PALETTE.pocket_bean.color);
  assert.notEqual(ripeGlowFor('pocket_bean', 1).color, ripeGlowFor('glass_tomato', 1).color);
});

test('the six signature tints read as intended (gold, rose, coral, teal, pink, white-gold)', () => {
  const bean = hexToRgb(ripeGlowFor('pocket_bean', 1).color);
  assert.ok(bean.r > 230 && bean.g > 180 && bean.g < 230 && bean.b < 130, 'bean is gold');

  const tomato = hexToRgb(ripeGlowFor('glass_tomato', 1).color);
  assert.ok(tomato.r > 230 && tomato.b > tomato.g && tomato.g > 110, 'tomato is rose');

  const radish = hexToRgb(ripeGlowFor('rain_radish', 1).color);
  assert.ok(radish.r > 230 && radish.g > radish.b && radish.g > 100 && radish.b > 90, 'radish is warm coral');

  const ink = hexToRgb(ripeGlowFor('ink_cap', 1).color);
  assert.ok(ink.g > 190 && ink.b > 180 && ink.r < 140, 'ink cap is mushroom teal');

  const blossom = hexToRgb(ripeGlowFor('hinge_blossom', 1).color);
  assert.ok(blossom.r > 230 && blossom.b > blossom.g && blossom.g > 130, 'blossom is pink');

  const bell = hexToRgb(ripeGlowFor('last_bell', 1).color);
  assert.ok(bell.r > 235 && bell.g > 225 && bell.b > 170 && bell.r >= bell.g && bell.g > bell.b, 'Last Bell is white-gold');

  for (const [id, entry] of Object.entries(RIPE_GLOW_PALETTE)) {
    hexToRgb(entry.color);
    hexToRgb(entry.secondary);
    assert.ok(entry.intensity >= 0.85 && entry.intensity <= 1.15, `${id} intensity in range`);
    assert.ok(entry.sparkles >= 4 && entry.sparkles <= 6, `${id} sparkle count in range`);
  }
});

test('every crop in the world has a palette tint; unknown crops fall back to dawn gold', () => {
  const cropIds = Object.keys(CROPS);
  assert.equal(cropIds.length, 16);
  for (const id of cropIds) {
    assert.ok(RIPE_GLOW_PALETTE[id], `${id} has a ripe glow tint`);
    const info = ripeGlowFor(id, 1);
    assert.equal(info.ripe, true);
    assert.equal(info.color, RIPE_GLOW_PALETTE[id].color);
  }
  const unknown = ripeGlowFor('mystery_sprout', 1);
  assert.equal(unknown.ripe, true);
  assert.equal(unknown.color, RIPE_GLOW_DEFAULT.color);
  assert.equal(unknown.secondary, RIPE_GLOW_DEFAULT.secondary);
  assert.ok(unknown.sparkleCount >= 4);
});

test('plot phases are deterministic, out of step between neighbouring beds, and wrap into one turn', () => {
  const info = ripeGlowFor('pocket_bean', 1);
  const phases = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ripeGlowPhase(info, i));
  for (const p of phases) assert.ok(p >= 0 && p < RIPE_GLOW_TAU, `phase ${p} within [0, TAU)`);
  assert.equal(new Set(phases.map((p) => p.toFixed(4))).size, 8, 'all eight beds breathe out of step');
  assert.equal(ripeGlowPhase(info, 3), phases[3], 'deterministic per plot');
  assert.equal(ripeGlowPhase(undefined, 2), ripeGlowPhase({ phase: 0 }, 2));
  assert.equal(ripeGlowPhase(info, -1000) >= 0, true);
});

test('night dimming keeps the glow readable in daylight and gentler after dark', () => {
  assert.equal(ripeNightDim(720), 1, 'noon is full strength');
  const dusk = ripeNightDim(17 * 60 + 10);
  assert.ok(dusk > 0.72 && dusk < 0.9, `17:10 eases off a little (${dusk})`);
  for (const m of [0, 120, 20 * 60, 23 * 60 + 59]) {
    const v = ripeNightDim(m);
    assert.ok(v >= 0.7 && v < dusk, `night ${m} dims smoothly (${v})`);
  }
  assert.equal(ripeNightDim(6 * 60), ripeNightDim(18 * 60), 'dawn and dusk seams match');
  assert.equal(ripeNightDim(NaN), 1, 'missing clock falls back to daylight strength');
  assert.ok(Math.abs(ripeNightDim(720 + 1440) - ripeNightDim(720)) < 1e-9, 'wraps by day');
});
