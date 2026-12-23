import test from 'node:test';
import assert from 'node:assert/strict';
import { planWalkPath, stationLoopWrap, STATION_LOOP } from '../site/src/sim/walk-path.js';

// A small deterministic world: a 24 × 12 m deck with circular obstacles and an
// optional wall with a gap. Only isWalkable is needed by the planner.
function makeWorld({ obstacles = [], walls = [], islands = [], margin = 0.3 } = {}) {
  return {
    isWalkable(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      if (x < -12 || x > 12 || z < -6 || z > 6) return false;
      for (const w of walls) {
        if (x >= w.minX - margin && x <= w.maxX + margin && z >= w.minZ - margin && z <= w.maxZ + margin) return false;
      }
      for (const o of obstacles) {
        if (Math.hypot(x - o.x, z - o.z) < o.r + margin) return false;
      }
      for (const isl of islands) {
        if (x >= isl.minX && x <= isl.maxX && z >= isl.minZ && z <= isl.maxZ) return true;
      }
      return true;
    },
  };
}

function assertWalkablePath(world, start, path, goal, { tol = 0.06 } = {}) {
  let prev = start;
  for (const p of path) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), 'waypoint finite');
    const dist = Math.hypot(p.x - prev.x, p.z - prev.z);
    const steps = Math.max(1, Math.ceil(dist / 0.1));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      assert.equal(world.isWalkable(prev.x + (p.x - prev.x) * t, prev.z + (p.z - prev.z) * t), true,
        `leg ${prev.x.toFixed(2)},${prev.z.toFixed(2)} -> ${p.x.toFixed(2)},${p.z.toFixed(2)} must stay walkable`);
    }
    prev = p;
  }
  const last = path[path.length - 1] || start;
  const d = Math.hypot(last.x - goal.x, last.z - goal.z);
  assert.ok(d <= tol, `path ends at the goal (${d.toFixed(3)} m away)`);
}

test('open ground: a direct route to the clicked point', () => {
  const world = makeWorld();
  const start = { x: -5, z: 0 };
  const goal = { x: 5, z: 0 };
  const plan = planWalkPath(world, start, goal, {});
  assert.equal(plan.ok, true);
  assert.equal(plan.snapped, false);
  assert.ok(plan.path.length >= 1 && plan.path.length <= 3, `string-pulled route is short (got ${plan.path.length})`);
  assertWalkablePath(world, start, plan.path, goal);
  assert.deepEqual(plan.goal, { x: 5, z: 0 });
});

test('routes around an obstacle and through the gap in a wall', () => {
  // A wall across x = 0 from z = -6 to z = 2.5 leaves a 3.5 m gap at the top.
  const world = makeWorld({ walls: [{ minX: -0.35, maxX: 0.35, minZ: -6, maxZ: 2.5 }] });
  const start = { x: -4, z: -2 };
  const goal = { x: 4, z: -2 };
  const plan = planWalkPath(world, start, goal, {});
  assert.equal(plan.ok, true);
  assertWalkablePath(world, start, plan.path, goal);
  // The route must pass through the gap (z > 2.5) rather than crossing the wall.
  assert.ok(plan.path.some((p) => p.z > 2.6), 'route goes through the gap');
});

test('clicking an obstacle, plot or anchor centre walks up to its edge', () => {
  const plot = { x: 3, z: 1, r: 0.98 };
  const world = makeWorld({ obstacles: [plot] });
  const start = { x: -3, z: 1 };
  const plan = planWalkPath(world, start, { x: plot.x, z: plot.z }, {});
  assert.equal(plan.ok, true);
  assert.equal(plan.snapped, true);
  assertWalkablePath(world, start, plan.path, plan.goal, { tol: 0.01 });
  const d = Math.hypot(plan.goal.x - plot.x, plan.goal.z - plot.z);
  assert.ok(d >= plot.r && d <= plot.r + 1.6, `stops beside the obstacle (centre ${d.toFixed(2)} m away)`);
});

test('a click on the far side of a big obstacle still reaches it', () => {
  const block = { x: 0, z: 0, r: 2.4 };
  const world = makeWorld({ obstacles: [block] });
  const start = { x: -4.2, z: 0 };
  const goal = { x: 4.2, z: 0 };
  const plan = planWalkPath(world, start, goal, {});
  assert.equal(plan.ok, true);
  assert.equal(plan.snapped, false);
  assertWalkablePath(world, start, plan.path, goal);
  assert.ok(plan.path.some((p) => Math.abs(p.z) > 1.8), 'route swings around the obstacle');
});

test('clicks across a thin wall walk to the near edge; far islands are refused', () => {
  // A thin barrier: clicking the far side walks up to the barrier edge.
  const thin = makeWorld({ walls: [{ minX: -0.5, maxX: 0.5, minZ: -6, maxZ: 6 }] });
  const across = planWalkPath(thin, { x: -4, z: 0 }, { x: 3, z: 0 }, {});
  assert.equal(across.ok, true);
  assert.equal(across.snapped, true);
  assert.ok(across.goal.x < -0.5, 'stops on the near side of the barrier');
  assertWalkablePath(thin, { x: -4, z: 0 }, across.path, across.goal, { tol: 0.01 });

  // A wide unwalkable strip with the goal beyond snapping range: refused.
  const world = makeWorld({ walls: [{ minX: -4, maxX: 4, minZ: -6, maxZ: 6 }] });
  const start = { x: -8, z: 0 };
  const unreachable = planWalkPath(world, start, { x: 8, z: 0 }, {});
  assert.equal(unreachable.ok, false);
  assert.equal(unreachable.reason, 'unreachable');
  assert.deepEqual(unreachable.path, []);

  const open = makeWorld();
  const far = planWalkPath(open, { x: -10, z: 0 }, { x: 100, z: 0 }, {}, { maxRange: 12 });
  assert.equal(far.ok, true);
  assert.ok(Math.hypot(far.goal.x - (-10), far.goal.z) <= 12.001, 'far clicks clamp to maxRange');
  assert.ok(far.path.length >= 1);

  assert.equal(planWalkPath(open, { x: NaN, z: 0 }, { x: 1, z: 1 }, {}).ok, false);
  assert.equal(planWalkPath({}, { x: 0, z: 0 }, { x: 1, z: 1 }, {}).ok, false);
  assert.equal(planWalkPath(null, { x: 0, z: 0 }, { x: 1, z: 1 }, {}).reason, 'invalid');

  // Start already at the destination: no walking needed.
  const here = planWalkPath(open, { x: 2, z: 2 }, { x: 2, z: 2 }, {});
  assert.equal(here.ok, true);
  assert.equal(here.path.length, 0);
});


test('the station tile loops: stepping off either end wraps to the other end', () => {
  assert.deepEqual({ ...STATION_LOOP }, { minX: -19, maxX: 24, minZ: -0.8, maxZ: 6.05, period: 43 });
  const free = () => false;
  const open = () => true;

  // East -> west and west -> east, at the same z, preserving the overshoot.
  const east = stationLoopWrap(23.98, 2.0, 24.02, 2.0, { walkable: open });
  assert.ok(east);
  assert.ok(Math.abs(east.x - (-18.98)) < 1e-9);
  assert.ok(Math.abs(east.dx - (-43)) < 1e-9);
  const west = stationLoopWrap(-18.98, 5.0, -19.02, 5.0, { walkable: open });
  assert.ok(west);
  assert.ok(Math.abs(west.x - 23.98) < 1e-9);
  assert.ok(Math.abs(west.dx - 43) < 1e-9);

  // Ordinary steps inside the tile never wrap.
  assert.equal(stationLoopWrap(10, 2, 10.1, 2, { walkable: open }), null);
  assert.equal(stationLoopWrap(23.5, 2, 23.9, 2, { walkable: open }), null);

  // Only the platform band (z -0.8..6.05) loops; the garden terrace and the
  // rows beyond it do not.
  assert.equal(stationLoopWrap(23.98, 8.0, 24.02, 8.0, { walkable: open }), null);
  assert.equal(stationLoopWrap(23.98, 2.0, 24.02, 7.0, { walkable: open }), null);

  // A player already outside the tile (on a connector road) never wraps.
  assert.equal(stationLoopWrap(-25, 2.0, -25.1, 2.0, { walkable: open }), null);
  assert.equal(stationLoopWrap(30, 2.0, 30.1, 2.0, { walkable: open }), null);

  // An open connector road at the crossing is a real exit, not the seam.
  assert.equal(stationLoopWrap(23.98, 4.2, 24.02, 4.2, { walkable: open, canExit: (x, z) => z > 2 && z < 6.3 && x > 24 }), null);
  assert.equal(stationLoopWrap(-18.98, 2.0, -19.02, 2.0, { walkable: open, canExit: (x, z) => x < -19 && z > -0.1 && z < 4.1 }), null);
  // ...and the same edge loops when that connector is closed.
  assert.ok(stationLoopWrap(23.98, 4.2, 24.02, 4.2, { walkable: open, canExit: free }));

  // A blocked landing spot falls back to an ordinary (blocked) move.
  assert.equal(stationLoopWrap(23.98, 2.0, 24.02, 2.0, { walkable: free }), null);

  // The helper honours a region origin offset.
  const moved = stationLoopWrap(103.98, 2.0, 104.02, 2.0, { layoutX: 80, walkable: open });
  assert.ok(moved && Math.abs(moved.x - 61.02) < 1e-9, 'wraps relative to the station origin');
});
