import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planWalkPath, stationLoopWrap, STATION_LOOP, planStationLoop, resolveStep, STATION_LOOP_EDGE,
} from '../site/src/sim/walk-path.js';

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

// ---------------------------------------------------------------------------
// Loop click-to-move: a click near either end of the Last Platform plans a
// route to the seam, over the edge and on to the mirrored spot at the far end.

// A fake station tile: local x -19..24, z -0.5..5.5, with optional rectangular
// obstacles and an optional open connector road past an edge.
function makeLoopWorld({ walls = [], canExit = null } = {}) {
  const band = STATION_LOOP;
  const world = {
    isWalkable(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      if (x < band.minX || x > band.maxX || z < -0.5 || z > 5.5) return false;
      for (const w of walls) if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) return false;
      return true;
    },
    wrapStationMove(prevX, prevZ, nextX, nextZ) {
      return stationLoopWrap(prevX, prevZ, nextX, nextZ, {
        walkable: (x, z) => world.isWalkable(x, z),
        canExit: canExit || undefined,
      });
    },
  };
  return world;
}

// Walk a returned loop path by simulation: pre-wrap waypoints are walked on
// the tile as-is; when the portal is reached the seam wraps and every
// remaining pre-wrap waypoint is shifted by wrapDx (as main.js does), while
// afterWrap waypoints stay put. Returns the positions visited.
function walkLoopPlan(world, start, plan, { step = 0.05 } = {}) {
  const pts = plan.path.map((p) => ({ ...p }));
  const pos = { x: start.x, z: start.z };
  const seen = [{ ...pos }];
  let wrapped = false;
  let guard = 0;
  let portalSeen = false;
  while (pts.length && guard < 6000) {
    guard += 1;
    const wp = pts[0];
    const dx = wp.x - pos.x, dz = wp.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < step) {
      if (wp.portal) portalSeen = true;
      pts.shift();
      continue;
    }
    const k = Math.min(1, step / dist);
    const nx = pos.x + dx * k, nz = pos.z + dz * k;
    // Walking toward the portal (or its shifted landing spot) can cross the
    // seam mid-leg: the world wraps the step, then every remaining pre-wrap
    // waypoint is shifted by the same delta, exactly like onStationWrap.
    const wrap = !wrapped && world.wrapStationMove(pos.x, pos.z, nx, nz);
    if (wrap) {
      assert.equal(wrap.dx, plan.wrapDx);
      pos.x = wrap.x; pos.z = nz;
      for (const p of pts) if (!p.afterWrap) p.x += wrap.dx;
      wrapped = true;
    } else {
      if (!portalSeen) assert.equal(world.isWalkable(nx, nz), true, `walkable leg to ${nx.toFixed(2)},${nz.toFixed(2)}`);
      pos.x = nx; pos.z = nz;
    }
    seen.push({ ...pos });
  }
  assert.equal(portalSeen, true, 'the route passes through its portal waypoint');
  return { end: pos, wrapped, remaining: pts.length, seen };
}

test('loop click east: walks to the seam, wraps, and stops just inside the west end', () => {
  const world = makeLoopWorld();
  const start = { x: 16, z: 2.8 };
  const plan = planStationLoop(world, start, { x: 23.6, z: 2.8 }, {});
  assert.equal(plan.ok, true);
  assert.equal(plan.loop, true);
  assert.equal(plan.dir, 1);
  assert.equal(plan.wrapDx, -43);
  // 0.4 m in from the east edge -> mirrored 0.4 m in from the west edge.
  assert.deepEqual(plan.goal, { x: -18.6, z: 2.8 });
  const portal = plan.path[plan.portalIndex];
  assert.equal(portal.portal, true);
  assert.ok(portal.x > STATION_LOOP.maxX, 'portal waypoint sits just past the east edge');
  assert.ok(plan.path.slice(0, plan.portalIndex).every((p) => p.x <= STATION_LOOP.maxX && !p.afterWrap));
  assert.ok(plan.path.slice(plan.portalIndex + 1).every((p) => p.afterWrap && !p.portal));
  assert.ok(plan.path.slice(plan.portalIndex + 1).every((p) => p.x >= STATION_LOOP.minX && p.x <= STATION_LOOP.maxX));

  const run = walkLoopPlan(world, start, plan);
  assert.equal(run.wrapped, true);
  assert.equal(run.remaining, 0);
  assert.ok(Math.hypot(run.end.x - plan.goal.x, run.end.z - plan.goal.z) < 0.12, 'ends at the wrapped goal');
});

test('loop click west: mirrors east, and the threshold is exactly the edge zone', () => {
  const world = makeLoopWorld();
  const start = { x: -10, z: 2.8 };
  const plan = planStationLoop(world, start, { x: -18.5, z: 2.8 }, {});
  assert.equal(plan.ok, true);
  assert.equal(plan.dir, -1);
  assert.equal(plan.wrapDx, 43);
  assert.deepEqual(plan.goal, { x: 23.5, z: 2.8 });
  assert.ok(plan.path[plan.portalIndex].portal && plan.path[plan.portalIndex].x < STATION_LOOP.minX);
  const run = walkLoopPlan(world, start, plan);
  assert.equal(run.wrapped, true);
  assert.ok(Math.hypot(run.end.x - plan.goal.x, run.end.z - plan.goal.z) < 0.12);

  // Just inside the threshold loops; a metre further in is an ordinary walk.
  assert.equal(planStationLoop(world, start, { x: STATION_LOOP.maxX - STATION_LOOP_EDGE + 0.05, z: 2.8 }, {}).ok, true);
  const inside = planStationLoop(world, start, { x: STATION_LOOP.maxX - STATION_LOOP_EDGE - 0.2, z: 2.8 }, {});
  assert.equal(inside.ok, false);
  assert.equal(inside.reason, 'inside');
  assert.equal(planStationLoop(world, start, { x: 10, z: 2.8 }, {}).reason, 'inside');
});

test('loop clicks from far away work; clicks off the band, or on an open exit, do not', () => {
  const world = makeLoopWorld();
  // 41 m away: beyond the ordinary 26 m click range, the loop still plans.
  const far = planStationLoop(world, { x: -16, z: 2.8 }, { x: 23.6, z: 2.8 }, {});
  assert.equal(far.ok, true);
  assert.equal(walkLoopPlan(world, { x: -16, z: 2.8 }, far).wrapped, true);
  // A click just past the edge clamps the wrapped goal inside the tile.
  const past = planStationLoop(world, { x: 16, z: 2.8 }, { x: 23.99, z: 2.8 }, {});
  assert.deepEqual(past.goal, { x: -18.85, z: 2.8 });
  // A deeper click mirrors the same distance from the far edge.
  const deeper = planStationLoop(world, { x: 0, z: 2.8 }, { x: 22.6, z: 2.8 }, {});
  assert.deepEqual(deeper.goal, { x: -17.6, z: 2.8 });
  // Off the platform band (the garden terrace is not part of the loop).
  assert.equal(planStationLoop(world, { x: 16, z: 2.8 }, { x: 23.6, z: 7.2 }, {}).reason, 'outside-band');
  assert.equal(planStationLoop(world, { x: 16, z: 8.0 }, { x: 23.6, z: 2.8 }, {}).reason, 'outside-band');
  // An open connector road past the edge is a real exit, not the loop.
  const exitEast = makeLoopWorld({ canExit: (x, z) => x > STATION_LOOP.maxX && z > 3.5 && z < 5.2 });
  assert.equal(planStationLoop(exitEast, { x: 16, z: 4.3 }, { x: 23.6, z: 4.3 }, {}).reason, 'no-wrap');
  assert.equal(planStationLoop(exitEast, { x: 16, z: 2.8 }, { x: 23.6, z: 2.8 }, {}).ok, true, 'the same edge loops away from the exit');
  // A blocked landing spot refuses the loop (the click falls back to a plain walk).
  const blockedLanding = makeLoopWorld({ walls: [{ minX: -18.99, maxX: -18.7, minZ: 1, maxZ: 4 }] });
  const refused = planStationLoop(blockedLanding, { x: 16, z: 2.8 }, { x: 23.6, z: 2.8 }, {});
  assert.equal(refused.ok, false);
  assert.equal(refused.loop, false);
});

test('loop routes detour around a middle obstacle and snap a blocked landing-side goal', () => {
  // A bench-like block in the middle of the platform with free space both sides.
  const world = makeLoopWorld({ walls: [{ minX: 5, maxX: 6.5, minZ: 1.5, maxZ: 4 }] });
  const start = { x: 0, z: 2.8 };
  const plan = planStationLoop(world, start, { x: 22.6, z: 2.8 }, {});
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.goal, { x: -17.6, z: 2.8 });
  const run = walkLoopPlan(world, start, plan);
  assert.equal(run.wrapped, true);
  assert.ok(run.seen.some((p) => p.z < 1.5 || p.z > 4), 'leg one goes around the block');
  assert.ok(Math.hypot(run.end.x - plan.goal.x, run.end.z - plan.goal.z) < 0.12);
  // A prop sitting on the wrapped goal: leg two routes to the nearest free spot.
  const landingSide = makeLoopWorld({ walls: [{ minX: -17.8, maxX: -17.4, minZ: 2.4, maxZ: 3.2 }] });
  const snapped = planStationLoop(landingSide, { x: 16, z: 2.8 }, { x: 22.6, z: 2.8 }, {});
  assert.equal(snapped.ok, true);
  assert.notDeepEqual(snapped.goal, { x: -17.6, z: 2.8 });
  assert.equal(landingSide.isWalkable(snapped.goal.x, snapped.goal.z), true);
  assert.ok(snapped.path.slice(snapped.portalIndex + 1).length >= 1, 'leg two has its own waypoints');
  assert.ok(Math.hypot(snapped.path[snapped.path.length - 1].x - snapped.goal.x, snapped.path[snapped.path.length - 1].z - snapped.goal.z) < 0.06, 'the route ends at the snapped goal');
  const run2 = walkLoopPlan(landingSide, { x: 16, z: 2.8 }, snapped);
  assert.equal(run2.wrapped, true);
  assert.ok(Math.hypot(run2.end.x - snapped.goal.x, run2.end.z - snapped.goal.z) < 0.12);
  // A click on the player's own side but inside the tile never loops.
  assert.equal(planStationLoop(world, { x: 0, z: 2.8 }, { x: 23.6, z: 2.8 }, {}).ok, true);
  // Bad input.
  assert.equal(planStationLoop(null, { x: 0, z: 0 }, { x: 23.6, z: 0 }, {}).ok, false);
  assert.equal(planStationLoop(world, { x: NaN, z: 0 }, { x: 23.6, z: 0 }, {}).ok, false);
});

// ---------------------------------------------------------------------------
// resolveStep: one collision-resolved movement step.

// Flat world with rectangular obstacles; optional station wrap.
function makeStepWorld({ walls = [], loop = false, extraAreas = [] } = {}) {
  const band = { minX: -19, maxX: 24, minZ: -0.5, maxZ: 5.5, period: 43 };
  const world = {
    isWalkable(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      if (extraAreas.some((a) => x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ)) {
        for (const w of walls) if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) return false;
        return true;
      }
      if (loop) { if (x < band.minX || x > band.maxX || z < band.minZ || z > band.maxZ) return false; }
      else if (Math.abs(x) > 50 || Math.abs(z) > 50) return false;
      for (const w of walls) if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) return false;
      return true;
    },
  };
  if (loop) world.wrapStationMove = (a, b, c, d) => stationLoopWrap(a, b, c, d, { band, walkable: (x, z) => world.isWalkable(x, z) });
  return world;
}

test('resolveStep: free steps pass straight through', () => {
  const world = makeStepWorld();
  const r = resolveStep(world, { x: 0, z: 0 }, { x: 0.04, z: 0.02 }, {});
  assert.deepEqual({ x: r.x, z: r.z, wrapDx: r.wrapDx, blocked: r.blocked, wrapped: r.wrapped }, { x: 0.04, z: 0.02, wrapDx: 0, blocked: false, wrapped: false });
  assert.ok(Math.abs(r.moved - Math.hypot(0.04, 0.02)) < 1e-9);
});

test('resolveStep: slides along walls and edges sideways instead of stopping dead', () => {
  // A long wall along the +x side: walking diagonally into it glides along z.
  const wall = makeStepWorld({ walls: [{ minX: 1, maxX: 4, minZ: -10, maxZ: 10 }] });
  const diag = resolveStep(wall, { x: 0.96, z: 0.0 }, { x: 1.0, z: 0.04 }, {});
  assert.equal(diag.x, 0.96, 'blocked x component is dropped');
  assert.ok(Math.abs(diag.z - 0.04) < 1e-9, 'free z component is kept');
  assert.equal(diag.slid, true);
  assert.equal(wall.isWalkable(diag.x, diag.z), true);

  // Pressing straight into the wall (no z component) still edges sideways
  // along its face rather than grinding to a halt.
  const headOn = resolveStep(wall, { x: 0.96, z: 0.0 }, { x: 1.0, z: 0.0 }, {});
  assert.equal(headOn.x, 0.96);
  assert.ok(Math.abs(headOn.z) > 0.03, 'slips sideways along the wall');
  assert.equal(headOn.slid, true);
  assert.equal(wall.isWalkable(headOn.x, headOn.z), true);

  // The same press along z against a wall in +z.
  const wallZ = makeStepWorld({ walls: [{ minX: -10, maxX: 10, minZ: 1, maxZ: 4 }] });
  const north = resolveStep(wallZ, { x: 2.0, z: 0.96 }, { x: 2.0, z: 1.0 }, {});
  assert.equal(north.z, 0.96);
  assert.ok(Math.abs(north.x - 2.0) > 0.03, 'slips sideways along the face');
  assert.equal(wallZ.isWalkable(north.x, north.z), true);

  // Repeated pushes into a corner can never leave the walkable area, and
  // backing away always works.
  let p = { x: 0.9, z: 0.9 };
  const corner = makeStepWorld({ walls: [{ minX: 1, maxX: 6, minZ: -5, maxZ: 6 }, { minX: -5, maxX: 6, minZ: 1, maxZ: 6 }] });
  for (let i = 0; i < 120; i += 1) {
    const r = resolveStep(corner, p, { x: p.x + 0.04, z: p.z + 0.04 }, {});
    assert.equal(corner.isWalkable(r.x, r.z), true, 'never ends inside a blocker');
    p = { x: r.x, z: r.z };
  }
  let out = p;
  for (let i = 0; i < 60; i += 1) { const r = resolveStep(corner, out, { x: out.x - 0.04, z: out.z - 0.04 }, {}); out = { x: r.x, z: r.z }; }
  assert.ok(out.x < 0.5 && out.z < 0.5, 'can always walk back out of the corner');
});

test('resolveStep: holding a direction walks around a wide pillar instead of wedging in a corner pocket', () => {
  // A pillar (x -3..-1, z -1..1) with a low blocker under its south side — like
  // the first canopy pillar and the wisteria arbour beside it on the platform.
  // Pressing straight west used to slip south into the pocket, bounce between
  // the pillar and the low blocker, and never get past.
  const world = makeStepWorld({ walls: [{ minX: -3, maxX: -1, minZ: -1, maxZ: 1 }, { minX: -6, maxX: -0.9, minZ: -1.6, maxZ: -0.5 }] });
  let p = { x: -0.96, z: 0.0 };
  let firstSlid = false;
  for (let i = 0; i < 260; i += 1) {
    const r = resolveStep(world, p, { x: p.x - 0.04, z: p.z }, {});
    assert.equal(world.isWalkable(r.x, r.z), true, 'never ends inside a blocker');
    if (i === 0) firstSlid = r.slid === true;
    p = { x: r.x, z: r.z };
  }
  assert.equal(firstSlid, true, 'the blocked step slides sideways');
  assert.ok(p.x < -3.2, `walks around the pillar and keeps going west (x=${p.x.toFixed(2)}, z=${p.z.toFixed(2)})`);
});

test('resolveStep: a point inside a blocker walks out to the nearest free spot', () => {
  const world = makeStepWorld({ walls: [{ minX: 1, maxX: 3, minZ: -2, maxZ: 2 }] });
  let p = { x: 1.4, z: 0.1 }; // inside the wall
  assert.equal(world.isWalkable(p.x, p.z), false);
  const first = resolveStep(world, p, { x: p.x + 0.04, z: p.z }, {});
  assert.equal(first.depenetrated, true);
  assert.ok(first.x < p.x, 'moves toward the near edge');
  for (let i = 0; i < 20; i += 1) {
    const r = resolveStep(world, p, { x: p.x + 0.04, z: p.z }, {});
    p = { x: r.x, z: r.z };
    if (world.isWalkable(p.x, p.z)) break;
  }
  assert.equal(world.isWalkable(p.x, p.z), true, 'escapes the blocker');
  // Deep inside with every exit farther than the search radius: hold still.
  const boxed = makeStepWorld({ walls: [{ minX: -5, maxX: 5, minZ: -5, maxZ: 5 }] });
  const stuck = resolveStep(boxed, { x: 0, z: 0 }, { x: 0.04, z: 0 }, {}, { depenetrateRadius: 1 });
  assert.equal(stuck.x, 0);
  assert.equal(stuck.z, 0);
  assert.equal(stuck.blocked, true);
});

test('resolveStep: the station seam wraps, and a blocked landing does not', () => {
  const world = makeStepWorld({ loop: true });
  const wrap = resolveStep(world, { x: 23.99, z: 2.0 }, { x: 24.03, z: 2.0 }, {});
  assert.equal(wrap.wrapped, true);
  assert.equal(wrap.wrapDx, -43);
  assert.ok(Math.abs(wrap.x - (-18.97)) < 1e-9);
  assert.ok(Math.abs(wrap.moved - 0.04) < 1e-9);
  const west = resolveStep(world, { x: -18.99, z: 2.0 }, { x: -19.03, z: 2.0 }, {});
  assert.equal(west.wrapped, true);
  assert.equal(west.wrapDx, 43);
  assert.ok(Math.abs(west.x - 23.97) < 1e-9);
  // A blocked landing spot (a prop on the far end) refuses the wrap and the
  // step slides along the edge instead of teleporting Purl onto the prop.
  const blocked = makeStepWorld({ loop: true, walls: [{ minX: -19, maxX: -18.7, minZ: -0.5, maxZ: 5.5 }] });
  const edge = resolveStep(blocked, { x: 23.99, z: 2.0 }, { x: 24.03, z: 2.0 }, {});
  assert.equal(edge.wrapped, false);
  assert.equal(edge.wrapDx, 0);
  assert.equal(blocked.isWalkable(edge.x, edge.z), true);
  // Off the band (the terrace side of the edge): no wrap either.
  const terraceWorld = makeStepWorld({ loop: true, extraAreas: [{ minX: -19.4, maxX: 24.5, minZ: 5.6, maxZ: 9 }] });
  const terrace = resolveStep(terraceWorld, { x: 23.99, z: 7.0 }, { x: 24.03, z: 7.0 }, {});
  assert.equal(terrace.wrapped, false);
  assert.equal(terrace.wrapDx, 0);
  assert.equal(terrace.x, 24.03);
  assert.equal(terraceWorld.isWalkable(terrace.x, terrace.z), true);
});
