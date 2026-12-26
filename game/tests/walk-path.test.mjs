import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planWalkPath, stationLoopWrap, STATION_LOOP, planStationLoop, resolveStep, STATION_LOOP_EDGE,
  STATION_LOOP_EDGE_EAST, stationLoopThreshold,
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

  // Open connector roads at the crossing are NOT an exit: the band wraps
  // unconditionally at both ends, independent of Ward/Canopy being open.
  const eastWardOpen = stationLoopWrap(23.98, 4.2, 24.02, 4.2, { walkable: open, canExit: (x, z) => z > 2 && z < 6.3 && x > 24 });
  assert.ok(eastWardOpen, 'east edge wraps even with the Hand-Tow Span open');
  assert.ok(Math.abs(eastWardOpen.x - (-18.98)) < 1e-9);
  assert.ok(Math.abs(eastWardOpen.dx - (-43)) < 1e-9);
  const westWardOpen = stationLoopWrap(-18.98, 2.0, -19.02, 2.0, { walkable: open, canExit: (x, z) => x < -19 && z > -0.1 && z < 4.1 });
  assert.ok(westWardOpen, 'west arch edge wraps even with the Ward Viaduct open');
  assert.ok(Math.abs(westWardOpen.x - 23.98) < 1e-9);
  assert.ok(Math.abs(westWardOpen.dx - 43) < 1e-9);
  // ...and the same edges still loop when those connectors are closed.
  assert.ok(stationLoopWrap(23.98, 4.2, 24.02, 4.2, { walkable: open, canExit: free }));
  assert.ok(stationLoopWrap(-18.98, 2.0, -19.02, 2.0, { walkable: open, canExit: free }));
  // The wrap mirrors the exact position: same z, same overshoot, same level.
  const mirrored = stationLoopWrap(-18.99, 5.8, -19.03, 5.8, { walkable: open });
  assert.ok(mirrored && Math.abs(mirrored.x - 23.97) < 1e-9 && Math.abs(mirrored.dx - 43) < 1e-9);

  // The 5 cm walk-rect lip past either edge still wraps instead of pinning
  // Purl against an invisible wall at the corner of the band.
  const lipEast = stationLoopWrap(24.04, 4.5, 24.08, 4.5, { walkable: open });
  assert.ok(lipEast && Math.abs(lipEast.x - (-18.92)) < 1e-9);
  const lipWest = stationLoopWrap(-19.04, 3.0, -19.08, 3.0, { walkable: open });
  assert.ok(lipWest && Math.abs(lipWest.x - 23.92) < 1e-9);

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
// obstacles. With beyondEdge the ground past either end is walkable too (an
// open connector swath); the seam must still loop instead of letting a click
// walk out along that road.
function makeLoopWorld({ walls = [], beyondEdge = false } = {}) {
  const band = STATION_LOOP;
  const world = {
    isWalkable(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      if (z < -0.5 || z > 5.5) return false;
      if (x < band.minX || x > band.maxX) return beyondEdge;
      for (const w of walls) if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) return false;
      return true;
    },
    wrapStationMove(prevX, prevZ, nextX, nextZ) {
      return stationLoopWrap(prevX, prevZ, nextX, nextZ, { walkable: (x, z) => world.isWalkable(x, z) });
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
  // The west end keeps the plain EDGE zone; the east end starts its zone at
  // the Hand-Tow arch (STATION_LOOP_EDGE_EAST), so a click at the arch loops.
  assert.equal(planStationLoop(world, start, { x: STATION_LOOP.minX + STATION_LOOP_EDGE - 0.05, z: 2.8 }, {}).ok, true);
  const insideWest = planStationLoop(world, start, { x: STATION_LOOP.minX + STATION_LOOP_EDGE + 0.2, z: 2.8 }, {});
  assert.equal(insideWest.ok, false);
  assert.equal(insideWest.reason, 'inside');
  assert.equal(planStationLoop(world, start, { x: STATION_LOOP.maxX - STATION_LOOP_EDGE_EAST + 0.05, z: 2.8 }, {}).ok, true);
  const insideEast = planStationLoop(world, start, { x: STATION_LOOP.maxX - STATION_LOOP_EDGE_EAST - 0.2, z: 2.8 }, {});
  assert.equal(insideEast.ok, false);
  assert.equal(insideEast.reason, 'inside');
  assert.equal(planStationLoop(world, start, { x: 10, z: 2.8 }, {}).reason, 'inside');
});

test('the east loop threshold starts at the arch and past-edge clicks translate onto the repeated tile', () => {
  const world = makeLoopWorld();
  // x 20.2 is the Hand-Tow arch on the 43 m tile; a click at or past it loops.
  const atArch = planStationLoop(world, { x: 16, z: 2.8 }, { x: 20.3, z: 2.8 }, {});
  assert.equal(atArch.ok, true);
  assert.equal(atArch.dir, 1);
  assert.deepEqual(atArch.goal, { x: -15.3, z: 2.8 });
  assert.equal(walkLoopPlan(world, { x: 16, z: 2.8 }, atArch).wrapped, true);
  // The west threshold is unchanged: a click 2.5 m in from the west edge is an ordinary walk.
  assert.equal(planStationLoop(world, { x: -10, z: 2.8 }, { x: -16.5, z: 2.8 }, {}).reason, 'inside');
  // The pointer helper agrees with the planner about where each zone begins.
  assert.equal(stationLoopThreshold(20.2, 2.8), 1);
  assert.equal(stationLoopThreshold(20.1, 2.8), 0);
  assert.equal(stationLoopThreshold(-16.8, 2.8), -1);
  assert.equal(stationLoopThreshold(-16.7, 2.8), 0);
  assert.equal(stationLoopThreshold(24.6, 2.8), 1, 'the echo past the east seam is loop surface');
  assert.equal(stationLoopThreshold(24.6, 7.5), 0, 'off the platform band is not loop surface');
  // Clicks past the seam itself land on the echo the player saw: the click is
  // translated by one period, not clamped onto the rim.
  const pastEast = planStationLoop(world, { x: 16, z: 2.8 }, { x: 24.3, z: 2.8 }, {});
  assert.equal(pastEast.ok, true);
  assert.deepEqual(pastEast.goal, { x: -18.7, z: 2.8 });
  assert.equal(walkLoopPlan(world, { x: 16, z: 2.8 }, pastEast).wrapped, true);
  const pastWest = planStationLoop(world, { x: -10, z: 2.8 }, { x: -19.3, z: 2.8 }, {});
  assert.equal(pastWest.ok, true);
  assert.deepEqual(pastWest.goal, { x: 23.7, z: 2.8 });
  assert.equal(walkLoopPlan(world, { x: -10, z: 2.8 }, pastWest).wrapped, true);
});

test('a prop on the clicked seam lane is stepped around: the loop crosses at the nearest clear lane', () => {
  // A crate sits on the east seam at z 2.3..3.3: a click at z 2.8 cannot cross
  // there, but the loop must not fall back to a plain walk that stops on the
  // threshold. It crosses at the nearest clear lane instead.
  const world = makeLoopWorld({ walls: [{ minX: 23.4, maxX: 24.01, minZ: 2.3, maxZ: 3.3 }] });
  const plan = planStationLoop(world, { x: 16, z: 2.8 }, { x: 23.6, z: 2.8 }, {});
  assert.equal(plan.ok, true);
  assert.equal(plan.loop, true);
  assert.equal(plan.dir, 1);
  assert.ok(Number.isFinite(plan.seamZ), 'reports the lane it crossed in');
  assert.notEqual(plan.seamZ, 2.8);
  assert.ok(Math.abs(plan.seamZ - 2.8) <= 1.5, 'crosses within reach of the clicked lane');
  const portal = plan.path[plan.portalIndex];
  assert.equal(portal.portal, true);
  assert.ok(Math.abs(portal.z - plan.seamZ) < 1e-9, 'the portal sits in the clear lane');
  const run = walkLoopPlan(world, { x: 16, z: 2.8 }, plan);
  assert.equal(run.wrapped, true);
  assert.ok(Math.hypot(run.end.x - plan.goal.x, run.end.z - plan.goal.z) < 0.12, 'ends at the mirrored goal');
  // Every seam lane blocked -> still refuses, and the caller falls back.
  const sealed = makeLoopWorld({ walls: [{ minX: 23.4, maxX: 24.01, minZ: -0.4, maxZ: 5.4 }] });
  const refused = planStationLoop(sealed, { x: 16, z: 2.8 }, { x: 23.6, z: 2.8 }, {});
  assert.equal(refused.ok, false);
  assert.equal(refused.loop, false);
});

test('loop clicks from far away work; clicks off the band do not, and open connectors still loop', () => {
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
  // An open connector swath past the edge is still the loop, not an exit:
  // the edge click walks over the seam and lands mirrored on the far side.
  const openEdge = makeLoopWorld({ beyondEdge: true });
  const exitPlan = planStationLoop(openEdge, { x: 16, z: 4.3 }, { x: 23.6, z: 4.3 }, {});
  assert.equal(exitPlan.ok, true);
  assert.equal(exitPlan.loop, true);
  assert.equal(exitPlan.dir, 1);
  assert.deepEqual(exitPlan.goal, { x: -18.6, z: 4.3 });
  const exitRun = walkLoopPlan(openEdge, { x: 16, z: 4.3 }, exitPlan);
  assert.equal(exitRun.wrapped, true);
  assert.ok(exitRun.seen.every((p) => p.x >= STATION_LOOP.minX - 0.01 && p.x <= STATION_LOOP.maxX + 0.26), 'the route never leaves the tile');
  // The west arch edge behaves the same with Ward open.
  const westPlan = planStationLoop(openEdge, { x: -10, z: 2.0 }, { x: -18.5, z: 2.0 }, {});
  assert.equal(westPlan.ok, true);
  assert.equal(westPlan.dir, -1);
  assert.deepEqual(westPlan.goal, { x: 23.5, z: 2.0 });
  assert.equal(walkLoopPlan(openEdge, { x: -10, z: 2.0 }, westPlan).wrapped, true);
  // A blocked landing spot refuses the loop when no clear lane exists within
  // reach of the clicked height (the click falls back to a plain walk).
  const blockedLanding = makeLoopWorld({ walls: [{ minX: -18.99, maxX: -18.7, minZ: -0.5, maxZ: 5.5 }] });
  const refused = planStationLoop(blockedLanding, { x: 16, z: 2.8 }, { x: 23.6, z: 2.8 }, {});
  assert.equal(refused.ok, false);
  assert.equal(refused.loop, false);
});

test('loop click: a landing blocked only at the clicked lane shifts to the nearest clear lane instead of stopping at the threshold', () => {
  // The landing at the west end is blocked between z 1 and 4: the clicked lane
  // (z 2.8) cannot be crossed, but z 4.05 is clear within 1.5 m.
  const world = makeLoopWorld({ walls: [{ minX: -18.99, maxX: -18.7, minZ: 1, maxZ: 4 }] });
  assert.equal(world.isWalkable(-18.75, 2.8), false, 'the clicked lane is blocked at the landing');
  const plan = planStationLoop(world, { x: 16, z: 2.8 }, { x: 23.6, z: 2.8 }, {});
  assert.equal(plan.ok, true, plan.reason || 'a clear lane exists within 1.5 m');
  assert.equal(plan.loop, true);
  assert.equal(plan.dir, 1);
  assert.notEqual(plan.seamZ, 2.8, 'the crossing moved off the blocked lane');
  assert.ok(Math.abs(plan.seamZ - 2.8) <= 1.5 + 1e-9, `seam z ${plan.seamZ} stays within 1.5 m of the click`);
  assert.equal(world.isWalkable(-18.75, plan.seamZ), true, 'the landing at the chosen lane is clear');
  assert.equal(plan.path[plan.portalIndex].portal, true);
  assert.equal(plan.path[plan.portalIndex].z, plan.seamZ, 'the portal waypoint uses the clear lane');
  assert.equal(plan.path[plan.portalIndex].x, STATION_LOOP.maxX + 0.25);
  assert.deepEqual(plan.goal, { x: -18.6, z: 2.8 }, 'the walk still ends at the mirrored goal');
  const run = walkLoopPlan(world, { x: 16, z: 2.8 }, plan);
  assert.equal(run.wrapped, true);
  assert.ok(Math.hypot(run.end.x - plan.goal.x, run.end.z - plan.goal.z) < 0.12, 'the follower arrives after the wrap');
});

test('loop click past the tile edge lands on the echo point, not clamped onto the seam', () => {
  // Clicks just past either end (the 5 cm lip or the visible echo of the loop)
  // are points on the repeated tile: translate by one period (43 m).
  const world = makeLoopWorld({ beyondEdge: true });
  const east = planStationLoop(world, { x: 16, z: 2.8 }, { x: 24.3, z: 2.8 }, {});
  assert.equal(east.ok, true, east.reason || '');
  assert.equal(east.dir, 1);
  assert.deepEqual(east.goal, { x: -18.7, z: 2.8 }, 'past the east edge maps straight to the echo spot');
  const west = planStationLoop(world, { x: -10, z: 2.8 }, { x: -19.3, z: 2.8 }, {});
  assert.equal(west.ok, true, west.reason || '');
  assert.equal(west.dir, -1);
  assert.deepEqual(west.goal, { x: 23.7, z: 2.8 }, 'past the west edge maps straight to the echo spot');
  // Inside the band nothing changes: 23.6 mirrors to 0.4 m in from the west
  // edge, and 23.99 still clamps to the 0.15 m inset.
  assert.deepEqual(planStationLoop(world, { x: 16, z: 2.8 }, { x: 23.6, z: 2.8 }, {}).goal, { x: -18.6, z: 2.8 });
  assert.deepEqual(planStationLoop(world, { x: 16, z: 2.8 }, { x: 23.99, z: 2.8 }, {}).goal, { x: -18.85, z: 2.8 });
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
// The real station walk rules (OpenWorld.prototype): with Ward, Canopy and the
// Lantern Pack open, walking cannot leave the Last Platform. The platform band
// loops at both ends; station connector swaths are travel-gate / map routes.

async function realStationWorld() {
  const { OpenWorld } = await import('../site/src/render/open-world.js');
  const world = Object.create(OpenWorld.prototype);
  world.lastState = null;
  world.safeSpawns = {};
  world.localLinks = [];
  world.obstacles = [];
  world.rectObstacles = [];
  world.solidRects = [];
  world.decorBlockers = [];
  // Mirrors the station connectors in OpenWorld's CONNECTION_DEFS (all open),
  // plus one inter-district road that must keep working.
  world.connections = [
    { id: 'station-ward', a: 'station', b: 'ward', width: 4.8, open: true, points: [[-15.2, 2.0], [-19.0, 2.0], [-45.0, 2.3], [-73.0, 2.5], [-77.0, 2.5]] },
    { id: 'station-canopy', a: 'station', b: 'canopy', width: 4.8, open: true, points: [[16.0, 4.5], [20.2, 4.5], [47.0, 2.6], [74.1, 2.5], [78.5, 2.5]] },
    { id: 'station-northIce', a: 'station', b: 'northIce', width: 4.2, open: true, points: [[-15.0, 8.0], [-15.0, 11.35], [-15.0, -32.0], [-15.0, -76.3], [-15.0, -80.0]] },
    { id: 'canopy-lungworks', a: 'canopy', b: 'lungworks', width: 4.4, open: true, points: [[88.0, 6.3], [88.0, 44.0], [88.0, 79.15]] },
  ];
  return world;
}
const ALL_STATION_OPEN = { world: { unlocked: ['station', 'ward', 'canopy', 'lungworks', 'northIce'] } };

test('real station walk rules: open district connectors cannot be walked off the platform', async () => {
  const world = await realStationWorld();
  const state = ALL_STATION_OPEN;
  // A free spot on the platform is walkable; the connector swaths past the
  // platform ends are not, even though those roads are open.
  assert.equal(world.isWalkable(0, 2.5, state), true);
  assert.equal(world.isWalkable(23.9, 4.5, state), true);
  assert.equal(world.isWalkable(-18.9, 2.0, state), true);
  assert.equal(world.isWalkable(24.3, 4.5, state), false, 'east of the seam (Hand-Tow Span) is not walkable');
  assert.equal(world.isWalkable(30, 2.6, state), false, 'the Hand-Tow Span is not a walking exit');
  assert.equal(world.isWalkable(-19.5, 2.0, state), false, 'the Ward arch side is not walkable');
  assert.equal(world.isWalkable(-30, 2.3, state), false, 'the Ward Viaduct is not a walking exit');
  assert.equal(world.isWalkable(-15, 20, state), false, 'the Lantern Ice Road past the yard is not walkable');
  assert.equal(world.isWalkable(-15, 10.5, state), true, 'the terrace itself stays walkable');
  // The terrace corner beside the greenhouse used to be swallowed by the
  // Hand-Tow swath; past the greenhouse is now blocked at the terrace edge.
  assert.equal(world.isWalkable(18.4, 6.5, state), true);
  assert.equal(world.isWalkable(18.7, 6.5, state), false, 'no slipping past the greenhouse onto the span');
  assert.equal(world.isWalkable(20.5, 6.4, state), false);
  // The HUD never labels the platform edge as a corridor between districts.
  assert.equal(world.nearestConnectionLabel(23.9, 4.5), null);
  assert.equal(world.nearestConnectionLabel(-18.9, 2.0), null);
  // Connectors between the other districts still behave as walkable roads.
  assert.equal(world.isWalkable(88, 40, { world: { unlocked: ['canopy', 'lungworks'] } }), true);

  // The seam wraps unconditionally at both ends, whatever is unlocked.
  for (const openState of [ALL_STATION_OPEN, { world: { unlocked: ['station'] } }]) {
    const east = world.wrapStationMove(23.98, 4.5, 24.02, 4.5, openState);
    assert.ok(east && Math.abs(east.x - (-18.98)) < 1e-9 && Math.abs(east.dx + 43) < 1e-9);
    const west = world.wrapStationMove(-18.98, 2.0, -19.02, 2.0, openState);
    assert.ok(west && Math.abs(west.x - 23.98) < 1e-9 && Math.abs(west.dx - 43) < 1e-9);
  }
  // resolveStep lands mirrored on the same level and the region never changes.
  const step = resolveStep(world, { x: 23.98, z: 4.5 }, { x: 24.02, z: 4.5 }, state);
  assert.equal(step.wrapped, true);
  assert.equal(step.wrapDx, -43);
  assert.ok(Math.abs(step.x - (-18.98)) < 1e-9 && step.z === 4.5);
  assert.equal(world.regionAt(step.x, step.z), 'station');
});

test('real station walk rules: held-key walks loop at both ends in several lanes and never enter Ward or Canopy', async () => {
  const world = await realStationWorld();
  const state = ALL_STATION_OPEN;
  const walk = (x, z, dir, steps = 120, dist = 0.07) => {
    const pos = { x, z };
    let wraps = 0;
    const regions = new Set([world.regionAt(x, z)]);
    for (let i = 0; i < steps; i += 1) {
      const step = resolveStep(world, pos, { x: pos.x + dir * dist, z: pos.z }, state);
      if (step.wrapped) wraps += 1;
      pos.x = step.x; pos.z = step.z;
      regions.add(world.regionAt(pos.x, pos.z));
      assert.ok(step.x >= STATION_LOOP.minX - 0.2 && step.x <= STATION_LOOP.maxX + 0.2, `stays on the tile at ${step.x}`);
    }
    return { pos, wraps, regions: [...regions] };
  };
  // East lanes: through the east arch and the lane past the greenhouse.
  for (const z of [-0.4, 1.2, 2.6, 4.5, 5.8]) {
    const run = walk(20, z, 1, 100);
    assert.ok(run.wraps >= 1, `east wrap in lane z=${z}`);
    assert.ok(Math.abs(run.pos.z - z) < 1e-9, 'same z lane after the loop');
    assert.ok(run.pos.x < 20, 'lands on the west side');
    assert.deepEqual(run.regions.filter(Boolean), ['station'], `east lane z=${z} never leaves station`);
  }
  // West lanes: into the west arch from the platform.
  for (const z of [-0.4, 0.6, 2.0, 3.4, 5.8]) {
    const run = walk(-15, z, -1, 100);
    assert.ok(run.wraps >= 1, `west wrap in lane z=${z}`);
    assert.ok(Math.abs(run.pos.z - z) < 1e-9, 'same z lane after the loop');
    assert.ok(run.pos.x > -15, 'lands on the east side');
    assert.deepEqual(run.regions.filter(Boolean), ['station'], `west lane z=${z} never leaves station`);
  }
  // A long west walk loops more than once and keeps the region on station.
  const cross = walk(-10, 5.8, -1, 820);
  assert.ok(cross.wraps >= 2, 'keeps looping on a long walk');
  assert.deepEqual(cross.regions.filter(Boolean), ['station']);
  // A diagonal push into the north-east corner wraps in-band and never pins
  // outside the walkable tile.
  const corner = { x: 23.8, z: 5.9 };
  for (let i = 0; i < 90; i += 1) {
    const step = resolveStep(world, corner, { x: corner.x + 0.05, z: corner.z + 0.04 }, state);
    corner.x = step.x; corner.z = step.z;
    assert.equal(world.isWalkable(corner.x, corner.z, state), true);
    assert.equal(world.regionAt(corner.x, corner.z), 'station');
  }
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

// ---------------------------------------------------------------------------
// The station's keeper cemetery, fence gate and the colliders around the
// Kettle house, bench, sign and lantern post. Mirrors the walk rects and
// obstacles in site/src/render/open-world.js (OBSTACLE_RADIUS 0.36).

function makeStationWorld() {
  const R = 0.36;
  const areas = [
    { minX: -19.0, maxX: 24.0, minZ: -0.8, maxZ: 6.05 },
    { minX: -19.4, maxX: 18.5, minZ: 5.75, maxZ: 11.5 },
    { minX: -12.45, maxX: -11.2, minZ: 11.3, maxZ: 12.25 },
    { minX: -16.4, maxX: -10.9, minZ: 12.15, maxZ: 14.45 },
  ];
  const circles = [
    ['flag', -2.05, 2.35, 0.14], ['cup', 0.25, 3.42, 0.38], ['plant', 1.84, 3.42, 0.64],
    ['greenhouse', 13.8, 8.45, 2.0], ['benchTest', -1.0, 8.8, 1.15],
    ['mapBoard', -11.6, 3.42, 0.72], ['calibration', -17.85, 7.7, 0.85], ['ferry', 18.2, 1.2, 1.0],
    ...[6.91, 8.79].flatMap((x) => [3.22, 4.88, 6.77, 8.43].map((z) => ['plot', x, z, 0.62])),
    ['lampPostW', -11.78, 4.68, 0.22], ['lampPostBench', -3.58, 4.98, 0.22],
    ['lampPostBeds', 9.02, 6.18, 0.22], ['lampPostE', 15.62, 3.38, 0.22], ['clock', -9.9, 4.55, 0.36],
    ['signPostW', -3.42, 2.72, 0.12], ['signPostE', 0.22, 2.72, 0.12],
    ['hatch', -7.2, 4.25, 0.62], ['drawer', -7.2, 4.8, 0.42], ['keeperStool', -8.4, 9.08, 0.2],
    ['gatePostW', -13.13, 11.86, 0.11], ['gatePostE', -10.99, 11.9, 0.11],
    ['stone1', -16.15, 13.35, 0.23], ['stone2', -15.5, 13.9, 0.21], ['stone3', -14.75, 13.25, 0.26],
    ['stone4', -14.0, 13.8, 0.2], ['stone5', -13.25, 13.3, 0.24], ['stone6', -12.55, 13.85, 0.2],
    ['stone7', -11.85, 13.41, 0.23], ['cross1', -15.27, 13.17, 0.16], ['cross2', -12.87, 13.57, 0.16],
    ['cairn', -13.75, 14.17, 0.33],
  ];
  const rects = [
    { id: 'canopyPillarW', minX: -16.48, maxX: -15.52, minZ: -0.08, maxZ: 0.88 },
    { id: 'canopyPillar', minX: -7.98, maxX: -7.02, minZ: 2.12, maxZ: 3.08 },
    { id: 'canopyPillarMid', minX: 3.02, maxX: 3.98, minZ: 1.92, maxZ: 2.88 },
    { id: 'canopyPillarE', minX: 14.52, maxX: 15.48, minZ: 0.52, maxZ: 1.48 },
    { id: 'bench', minX: -6.37, maxX: -3.62, minZ: 1.81, maxZ: 3.14 },
    { id: 'kettleBackWall', minX: -12.0, maxX: -4.4, minZ: 6.7, maxZ: 7.5 },
    { id: 'kettleSideWallW', minX: -12.0, maxX: -11.2, minZ: 6.7, maxZ: 9.5 },
    { id: 'kettleSideWallE', minX: -5.2, maxX: -4.4, minZ: 6.7, maxZ: 9.5 },
    { id: 'kettleWallW', minX: -12.0, maxX: -7.815, minZ: 9.3, maxZ: 9.5 },
    { id: 'kettleWallE', minX: -6.385, maxX: -4.4, minZ: 9.3, maxZ: 9.5 },
    { id: 'kitchenBay', minX: -10.15, maxX: -8.85, minZ: 9.5, maxZ: 10.27 },
    { id: 'keeperStove', minX: -10.96, maxX: -10.08, minZ: 7.59, maxZ: 8.21 },
    { id: 'keeperBunk', minX: -9.93, maxX: -8.03, minZ: 7.52, maxZ: 8.16 },
    { id: 'keeperTable', minX: -9.37, maxX: -8.75, minZ: 8.55, maxZ: 8.97 },
    { id: 'keeperChest', minX: -5.95, maxX: -5.33, minZ: 8.07, maxZ: 8.97 },
  ];
  const solid = [
    { minX: 5.68, maxX: 10.02, minZ: 2.12, maxZ: 5.98 },
    { minX: 5.68, maxX: 10.02, minZ: 5.68, maxZ: 9.52 },
  ];
  return {
    isWalkable(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      if (!areas.some((a) => x >= a.minX - 0.05 && x <= a.maxX + 0.05 && z >= a.minZ - 0.05 && z <= a.maxZ + 0.05)) return false;
      for (const [, ox, oz, r] of circles) if (Math.hypot(x - ox, z - oz) < r + R) return false;
      for (const r of rects) {
        if (x >= r.minX - R && x <= r.maxX + R && z >= r.minZ - R && z <= r.maxZ + R) return false;
      }
      for (const r of solid) if (x >= r.minX - 0.16 && x <= r.maxX + 0.16 && z >= r.minZ - 0.16 && z <= r.maxZ + 0.16) return false;
      return true;
    },
  };
}

// True when a leg crosses the fence line (z 11.88) through the gate span.
function passesGate(points, gateMinX = -12.5, gateMaxX = -11.15, fenceZ = 11.88) {
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1], b = points[i];
    if ((a.z - fenceZ) * (b.z - fenceZ) > 0 || a.z === b.z) continue;
    const t = (fenceZ - a.z) / (b.z - a.z);
    const x = a.x + (b.x - a.x) * t;
    if (x >= gateMinX && x <= gateMaxX) return true;
  }
  return false;
}

test('station cemetery: the broken fence gap is the only way into the keeper yard', () => {
  const w = makeStationWorld();
  // The fence line blocks everywhere except the gate; the gate itself is open.
  assert.equal(w.isWalkable(-14.0, 11.88), false, 'fence blocks west of the gate');
  assert.equal(w.isWalkable(-9.0, 11.88), false, 'fence blocks east of the gate');
  assert.equal(w.isWalkable(-10.4, 11.88), false, 'east gate post blocks');
  assert.equal(w.isWalkable(-11.8, 11.88), true, 'gate centre is open');
  assert.equal(w.isWalkable(-12.0, 11.2), true, 'terrace approach to the gate');
  assert.equal(w.isWalkable(-12.0, 12.2), true, 'gate mouth into the yard');
  assert.equal(w.isWalkable(-12.0, 12.5), true, 'yard lane behind the fence');
  // Tight yard bounds: no wandering into the void beyond the stones.
  assert.equal(w.isWalkable(-17.2, 12.5), false, 'west of the yard');
  assert.equal(w.isWalkable(-13.0, 15.2), false, 'south of the yard');
  assert.equal(w.isWalkable(-10.2, 12.5), false, 'east of the yard');
  // Headstones, crosses and cairn are body-sized obstacles.
  for (const [x, z] of [
    [-16.15, 13.35], [-15.5, 13.9], [-14.75, 13.25], [-14.0, 13.8], [-13.25, 13.3],
    [-12.55, 13.85], [-11.85, 13.41], [-15.27, 13.17], [-12.87, 13.57], [-13.75, 14.17],
  ]) {
    assert.equal(w.isWalkable(x, z), false, `stone, cross or cairn at ${x},${z} blocks`);
  }
  // The stepping stones from the gap up to the row and the yard lane stay open.
  for (const [x, z] of [[-11.72, 12.0], [-11.95, 12.35], [-12.35, 12.6], [-12.85, 12.78], [-14.2, 12.5], [-15.5, 12.5], [-16.0, 12.45]]) {
    assert.equal(w.isWalkable(x, z), true, `stepping path / yard lane at ${x},${z} stays walkable`);
  }
});

test('station cemetery: click-to-move walks around the house to the yard and back', () => {
  const w = makeStationWorld();
  const yard = { x: -14.2, z: 12.55 };
  const starts = [{ x: -8.0, z: 10.6 }, { x: -7.1, z: 10.3 }, { x: -13.0, z: 8.5 }, { x: -11.7, z: 11.45 }, { x: -16.75, z: 2.95 }];
  for (const start of starts) {
    const plan = planWalkPath(w, start, yard, {});
    assert.equal(plan.ok, true, `route from ${start.x},${start.z}`);
    assert.equal(plan.snapped, false);
    assertWalkablePath(w, start, plan.path, yard);
    assert.ok(passesGate([start, ...plan.path]), `route from ${start.x},${start.z} slips through the gate`);
  }
  // Back again: the yard to the bench and flag side of the platform.
  const back = planWalkPath(w, yard, { x: -2.6, z: 3.3 }, {});
  assert.equal(back.ok, true);
  assert.equal(back.snapped, false);
  assertWalkablePath(w, yard, back.path, { x: -2.6, z: 3.3 });
  assert.ok(passesGate([yard, ...back.path]), 'the return route slips back through the gate');
  // Around the west side of the house to the gate and back.
  const west = planWalkPath(w, { x: -13.0, z: 8.5 }, { x: -11.7, z: 12.0 }, {});
  assert.equal(west.ok, true);
  assertWalkablePath(w, { x: -13.0, z: 8.5 }, west.path, { x: -11.7, z: 12.0 });
  // Clicking a headstone walks up to its edge instead of pushing into it.
  const stone = { x: -13.25, z: 13.3 };
  const tap = planWalkPath(w, { x: -11.7, z: 11.2 }, stone, {});
  assert.equal(tap.ok, true);
  assert.equal(tap.snapped, true);
  assert.equal(w.isWalkable(tap.goal.x, tap.goal.z), true);
  const d = Math.hypot(tap.goal.x - stone.x, tap.goal.z - stone.z);
  assert.ok(d >= 0.55 && d <= 1.6, `stops beside the headstone (${d.toFixed(2)} m away)`);
  assertWalkablePath(w, { x: -11.7, z: 11.2 }, tap.path, tap.goal, { tol: 0.01 });
});

test('station colliders: bench lane, house walls, doorway and sign posts leave real lanes', () => {
  const w = makeStationWorld();
  // Bench and lantern post: a ~0.93 m lane, and no pillar-bench slit.
  assert.equal(w.isWalkable(-5.0, 2.55), false, 'bench seat is solid');
  assert.equal(w.isWalkable(-5.9, 3.0), false, 'bench armrest end is solid');
  assert.equal(w.isWalkable(-6.6, 2.6), false, 'no slit between pillar and bench');
  assert.equal(w.isWalkable(-4.35, 4.05), true, 'centre of the bench-pole lane');
  assert.equal(w.isWalkable(-4.4, 5.2), true, 'lane south of the pole to the house back');
  // Behind the house: the strip between the back wall and the platform is open.
  assert.equal(w.isWalkable(-7.1, 6.1), true, 'behind the house, behind the drawer');
  assert.equal(w.isWalkable(-10.2, 6.1), true, 'behind the house, west side');
  assert.equal(w.isWalkable(-7.1, 5.3), false, 'drawer front is solid');
  assert.equal(w.isWalkable(-7.1, 6.6), false, 'back wall is solid');
  // Front of the house: the kitchen bay no longer pinches the front strip shut.
  assert.equal(w.isWalkable(-9.85, 11.0), true, 'front strip past the kitchen bay');
  assert.equal(w.isWalkable(-9.85, 10.1), false, 'kitchen bay is solid');
  // Arched doorway: in and out, furniture solid, standing area open.
  assert.equal(w.isWalkable(-7.1, 9.5), true, 'through the door');
  assert.equal(w.isWalkable(-6.7, 9.5), false, 'front wall east of the door');
  assert.equal(w.isWalkable(-7.6, 9.5), false, 'front wall west of the door');
  assert.equal(w.isWalkable(-7.1, 8.6), true, 'inside the keeper room');
  assert.equal(w.isWalkable(-8.7, 8.7), false, 'side table is solid');
  assert.equal(w.isWalkable(-9.0, 7.9), false, 'bunk is solid');
  // Sign posts are solid; the lane between the left post and the flag stays open.
  assert.equal(w.isWalkable(-3.42, 2.72), false, 'left sign post');
  assert.equal(w.isWalkable(0.22, 2.72), false, 'right sign post');
  assert.equal(w.isWalkable(-2.8, 2.72), true, 'lane between the left post and the flag');
  assert.equal(w.isWalkable(-2.05, 2.35), false, 'flag socket');
  assert.equal(w.isWalkable(-2.6, 3.3), true, 'south of the flag');
});

test('resolveStep: slideHint keeps a held key rounding one side of the pole instead of flip-flopping', () => {
  // A pole (keep-out 0.58 m) with the bench on its north side and the house
  // back wall on its south side: both runs along the tangent are nearly equal,
  // so a stateless resolver flips side every frame and hammers in place.
  const pole = { x: 0, z: 0, r: 0.58 };
  const walls = [
    { minX: -2.6, maxX: 0.22, minZ: -6, maxZ: -1.4 },
    { minX: -6, maxX: -0.22, minZ: 1.36, maxZ: 6 },
  ];
  const world = {
    isWalkable(x, z) {
      if (x < -8 || x > 8 || z < -6 || z > 6) return false;
      for (const w of walls) if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) return false;
      return Math.hypot(x - pole.x, z - pole.z) >= pole.r;
    },
  };
  // Mirrors main.js: remember the slide side while the heading holds; drop it
  // on a free step or a turn, keep it through a hold.
  const hold = (useHint, frames = 120, step = 0.04) => {
    let p = { x: -1.2, z: -0.1 }, hint = null;
    const trace = [{ ...p }];
    for (let f = 0; f < frames; f += 1) {
      let slideHint = 0;
      if (useHint && hint) slideHint = hint.sign;
      const r = resolveStep(world, p, { x: p.x + step, z: p.z }, {}, { slideHint });
      if (useHint) {
        if (r.slid && r.slideSign) hint = { sign: r.slideSign };
        else if (!(r.blocked && r.moved === 0)) hint = null;
      }
      p = { x: r.x, z: r.z };
      trace.push({ ...p });
    }
    let flips = 0, prev = null;
    for (let i = 1; i < trace.length; i += 1) {
      const dx = trace[i].x - trace[i - 1].x, dz = trace[i].z - trace[i - 1].z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-5 && prev) {
        const dot = (dx * prev[0] + dz * prev[1]) / (d * Math.hypot(prev[0], prev[1]));
        if (dot < -0.2) flips += 1;
      }
      if (d > 1e-5) prev = [dx, dz];
    }
    return { end: p, flips };
  };
  const stateless = hold(false);
  assert.ok(stateless.flips > 20, `without a hint the held key flip-flops (${stateless.flips} reversals)`);
  assert.ok(Math.abs(stateless.end.x + 0.6) < 0.1, 'and never gets past the pole');
  const hinted = hold(true);
  assert.equal(hinted.flips, 0, 'with a kept hint the slide never reverses');
  assert.ok(hinted.end.x > 2.5, `the held key rounds the pole and continues east (x=${hinted.end.x.toFixed(2)})`);
  // Turning or freeing the step drops the hint, so the resolver is still free
  // to slide the other way next time.
  const free = resolveStep(world, { x: -2, z: 0 }, { x: -1.96, z: 0 }, {}, { slideHint: 1 });
  assert.equal(free.slid, false);
  assert.equal(free.slideSign, 0);
  const onPole = { x: -0.58 * Math.cos(0.35), z: 0.58 * Math.sin(0.35) };
  const turned = resolveStep(world, onPole, { x: onPole.x, z: onPole.z - 0.04 }, {}, { slideHint: -1 });
  assert.equal(turned.slid, true);
  assert.equal(turned.slideSign, -1, 'an explicit hint pins the slide side');
  const wrongHint = resolveStep(world, onPole, { x: onPole.x, z: onPole.z - 0.04 }, {}, { slideHint: 1 });
  assert.equal(wrongHint.slid, false, 'a hint that cannot slide holds instead of flipping to the other side');
  assert.equal(wrongHint.blocked, true);
});

test('resolveStep: a follower grazing a wall corner slides back out around it instead of crawling', () => {
  // The QA route from the kettle door to the map board turns north at the
  // west-front corner of the house (keep-out x -12.36..-7.455, z 8.94..9.86).
  // The click-path follower only heads for its next waypoint when it is within
  // 0.2 m, which used to leave it 0.1 m east of the corner: the old axis
  // slide then kept a 0.001 m west component per frame and crawled until the
  // stall timer cleared the move. It must slide west at full pace instead.
  const wall = { minX: -12.36, maxX: -7.455, minZ: 8.94, maxZ: 9.86 };
  const world = {
    isWalkable(x, z) {
      if (x < -19 || x > 24 || z < -0.8 || z > 11.5) return false;
      return !(x >= wall.minX && x <= wall.maxX && z >= wall.minZ && z <= wall.maxZ);
    },
  };
  const target = { x: -12.4, z: 4.4 };
  let p = { x: -12.254, z: 9.889 };
  let hint = null;
  const dt = 1 / 60, speed = 2.8;
  for (let f = 0; f < 60; f += 1) {
    const dxw = target.x - p.x, dzw = target.z - p.z;
    const dist = Math.hypot(dxw, dzw);
    const step = Math.min(dist, speed * dt);
    const dx = dxw / dist * step, dz = dzw / dist * step;
    const len = Math.hypot(dx, dz);
    let slideHint = 0;
    if (hint) {
      const along = (dx * hint.dx + dz * hint.dz) / len;
      if (along > 0.9) slideHint = hint.sign; else hint = null;
    }
    const r = resolveStep(world, p, { x: p.x + dx, z: p.z + dz }, {}, { slideHint });
    if (f === 0) {
      assert.equal(r.slid, true, 'the first blocked step slides');
      assert.equal(r.slideSign, -1, 'the slide leans west, toward the waypoint');
      assert.ok(Math.abs(r.x - p.x) > step * 0.8, 'and keeps full pace instead of a 0.001 m crawl');
    }
    if (r.slid && r.slideSign) hint = { sign: r.slideSign, dx: dx / len, dz: dz / len };
    else if (!(r.blocked && r.moved === 0)) hint = null;
    assert.equal(world.isWalkable(r.x, r.z), true, 'never ends inside the wall');
    p = { x: r.x, z: r.z };
  }
  assert.ok(p.z < 8.5, `clears the corner and walks north (z=${p.z.toFixed(2)})`);
});

// ---------------------------------------------------------------------------
// Regression: the click that wedged Purl against a round prop at the edge of
// a connector-swath pocket (Lungworks, first click to the left after arrival).
// The planner sampled the grid only at 0.4 m cell centres and string-pulled
// with a 0.2 m walk, so a blocked rim thinner than a cell could sit between
// two walkable nodes; the route sent Purl into a pocket only the swath made
// "walkable" and she orbited the rim forever (resolveStep reports a full
// slide, so the old stall timer never fired either).

test('a route never steps over a blocker rim thinner than a grid cell', () => {
  // A 0.12 m sliver of blocked ground sits between the grid nodes at x 0 and
  // x 0.4: both nodes are walkable, the ground between them is not.
  const world = makeWorld({ margin: 0, walls: [{ minX: 0.02, maxX: 0.14, minZ: -1.2, maxZ: 1.2 }] });
  const start = { x: -4, z: 0 };
  const goal = { x: 4, z: 0 };
  const plan = planWalkPath(world, start, goal, {});
  assert.equal(plan.ok, true);
  let prev = start;
  for (const p of plan.path) {
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - prev.x, p.z - prev.z) / 0.02));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = prev.x + (p.x - prev.x) * t, z = prev.z + (p.z - prev.z) * t;
      assert.equal(world.isWalkable(x, z), true, `leg crosses the sliver at ${x.toFixed(2)},${z.toFixed(2)}`);
    }
    prev = p;
  }
  const last = plan.path[plan.path.length - 1];
  assert.ok(Math.hypot(last.x - goal.x, last.z - goal.z) < 0.06, 'and still arrives at the click');
});

// A world with a connector-style corridor across a prop: a rectangular prop
// sits on the deck, a narrow swath strip inside it stays walkable, and the
// strip is reachable only from the west. From the east the prop's rim blocks
// the way; a straight leg would be planned through the rim by the old grid.
function makeSwathPocketWorld() {
  const deck = { minX: -7, maxX: 6, minZ: -4, maxZ: 4 };
  const prop = { minX: -1.0, maxX: 0.75, minZ: -0.9, maxZ: 0.9 };
  const swath = { minX: -1.0, maxX: 0.55 }; // corridor across the prop, open to the west deck
  return {
    isWalkable(x, z) {
      if (x < deck.minX || x > deck.maxX || z < deck.minZ || z > deck.maxZ) return false;
      if (x >= prop.minX && x <= prop.maxX && z >= prop.minZ && z <= prop.maxZ) {
        return x >= swath.minX && x <= swath.maxX;
      }
      return true;
    },
  };
}

function followWalkPlan(world, start, plan) {
  // The same waypoint follower as main.js: step 2.8 m/s, switch waypoints
  // within 0.2 m, slideHint latched while the heading holds, and a stall when
  // the ground actually covered (not the nominal step) is under a quarter step.
  const p = { x: start.x, z: start.z };
  const path = plan.path.map((v) => ({ x: v.x, z: v.z }));
  const target = { x: plan.goal.x, z: plan.goal.z };
  const dt = 1 / 60, speed = 2.8;
  let hint = null, stall = 0, replans = 0, anchorX = null, anchorZ = null;
  for (let f = 0; f < 20 * 60; f += 1) {
    while (path.length > 0 && Math.hypot(path[0].x - p.x, path[0].z - p.z) < 0.2) path.shift();
    const remaining = Math.hypot(target.x - p.x, target.z - p.z);
    if (path.length === 0 && remaining < 0.14) return { reached: true, t: (f * dt).toFixed(1), replans };
    const wp = path.length ? path[0] : target;
    const dx = wp.x - p.x, dz = wp.z - p.z, dist = Math.hypot(dx, dz);
    let vx = 0, vz = 0;
    if (dist >= 1e-4) { const step = Math.min(dist, speed * dt); vx = dx / dist * step / dt; vz = dz / dist * step / dt; }
    const ddx = vx * dt, ddz = vz * dt, len = Math.hypot(ddx, ddz);
    let slideHint = 0;
    if (hint) {
      const along = (ddx * hint.dx + ddz * hint.dz) / len;
      if (along > 0.9) slideHint = hint.sign; else hint = null;
    }
    const from = { x: p.x, z: p.z };
    const step = resolveStep(world, from, { x: p.x + ddx, z: p.z + ddz }, {}, { slideHint });
    if (step.slid && step.slideSign) hint = { sign: step.slideSign, dx: ddx / len, dz: ddz / len };
    else if (!(step.blocked && step.moved === 0)) hint = null;
    p.x = step.x; p.z = step.z;
    // Same window as main.js: cover 0.3 m or the 0.55 s window counts as stalled.
    if (anchorX == null) { anchorX = p.x; anchorZ = p.z; stall = 0; }
    else if (Math.hypot(p.x - anchorX, p.z - anchorZ) > 0.3) { anchorX = p.x; anchorZ = p.z; stall = 0; }
    else {
      stall += dt;
      if (stall > 0.55) {
        stall = 0; anchorX = null; anchorZ = null;
        const again = replans < 1 ? planWalkPath(world, { x: p.x, z: p.z }, target, {}) : null;
        if (!again || !again.ok || replans >= 1) return { reached: false, why: 'stalled', at: [p.x, p.z] };
        replans += 1; path.length = 0; path.push(...again.path.map((v) => ({ x: v.x, z: v.z }))); target.x = again.goal.x; target.z = again.goal.z; hint = null;
      }
    }
  }
  return { reached: false, why: 'timeout', at: [p.x, p.z] };
}

test('a swath pocket inside a prop is approached around the prop, and the follower arrives', () => {
  const world = makeSwathPocketWorld();
  const start = { x: 4.5, z: 0 };
  const goal = { x: 0.2, z: 0 };
  assert.equal(world.isWalkable(start.x, start.z), true);
  assert.equal(world.isWalkable(goal.x, goal.z), true, 'the pocket itself is walkable (swath strip)');
  const plan = planWalkPath(world, start, goal, {});
  assert.equal(plan.ok, true);
  // Every 2 cm of every leg must be walkable: no shortcut across the 0.2 m rim.
  let prev = start;
  for (const p of plan.path) {
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - prev.x, p.z - prev.z) / 0.02));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = prev.x + (p.x - prev.x) * t, z = prev.z + (p.z - prev.z) * t;
      assert.equal(world.isWalkable(x, z), true, `planned leg crosses the prop rim at ${x.toFixed(2)},${z.toFixed(2)}`);
    }
    prev = p;
  }
  // It went around the prop rather than straight at the rim.
  assert.ok(plan.path.some((p) => p.z < -0.9 || p.z > 0.9 || p.x < -1.0), 'route goes around the prop, not through its rim');
  // And the real follower walks it without wedging.
  const run = followWalkPlan(world, start, plan);
  assert.equal(run.reached, true, `follower arrives (${JSON.stringify(run)})`);
  assert.equal(run.replans, 0, 'no replan needed: the planned route is walkable end to end');
});

test('a follower caught on a rim with no progress trips the stall timer instead of orbiting', () => {
  // The pocket is sealed all the way round here: a walkable strip inside a
  // prop with no way in. Sent straight at it, the follower rides the rim,
  // makes no net progress, and must give up cleanly after the 0.3 s stall
  // (resolveStep reports a full-length slide each frame, so the old stall
  // timer that trusted step.moved never fired).
  const prop = { minX: -1.0, maxX: 0.75, minZ: -4, maxZ: 4 };
  const strip = { minX: -0.75, maxX: 0.55 };
  const sealed = {
    isWalkable(x, z) {
      if (x < -7 || x > 6 || z < -4 || z > 4) return false;
      if (x >= prop.minX && x <= prop.maxX && z >= prop.minZ && z <= prop.maxZ) {
        return x >= strip.minX && x <= strip.maxX;
      }
      return true;
    },
  };
  const start = { x: 4.5, z: 0 };
  const bad = { ok: true, path: [{ x: 0.4, z: 0 }], goal: { x: 0.4, z: 0 } };
  const run = followWalkPlan(sealed, start, bad);
  // The follower rides the rim, makes no net progress, trips the stall, and
  // re-plans once; the re-plan snaps the goal to the nearest reachable spot
  // by the rim and she stops there in a couple of seconds, no endless orbit.
  assert.notEqual(run.why, 'timeout', `must not orbit to the timeout (${JSON.stringify(run)})`);
  assert.equal(run.reached, true, `settles on the snapped spot (${JSON.stringify(run)})`);
  assert.ok(run.replans <= 1, 'one re-plan at most');
  assert.ok(Number(run.t) < 4, `settles quickly (t=${run.t}s)`);
});
