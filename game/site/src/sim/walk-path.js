// Pure walk-path planner for click-to-move. No DOM, Three.js or wall-clock
// dependencies: it only needs a world-like object with isWalkable(x, z, state).
//
//   planWalkPath(world, start, goal, state, options?) -> {
//     ok, path: [{ x, z }, ...], goal: { x, z }, snapped, reason
//   }
//
// The planner searches an 8-connected grid (0.4 m cells by default) inside a
// bounded box around the start and the goal, then string-pulls the grid route
// into a few straight walkable legs. When the clicked point itself is not
// walkable (an obstacle, a plot or an anchor centre) the destination snaps to
// the nearest reachable walkable point, so clicking a thing walks Purl up to
// it instead of pushing into it forever. ok is false only when nothing near
// the requested goal can be reached from the start.

export const WALK_PATH_CELL = 0.4;
export const WALK_PATH_MAX_RANGE = 26;
export const WALK_PATH_SNAP_RADIUS = 7;
export const WALK_PATH_MAX_NODES = 24000;

const SQRT2 = Math.SQRT2;

function finitePoint(p) {
  return Boolean(p) && Number.isFinite(p.x) && Number.isFinite(p.z);
}

function clampGoal(start, goal, maxRange) {
  const dx = goal.x - start.x;
  const dz = goal.z - start.z;
  const dist = Math.hypot(dx, dz);
  if (!Number.isFinite(dist) || dist <= maxRange) return { x: goal.x, z: goal.z, clamped: false };
  const k = maxRange / dist;
  return { x: start.x + dx * k, z: start.z + dz * k, clamped: true };
}

export function planWalkPath(world, start, goal, state, options = {}) {
  const cell = Number.isFinite(options.cell) && options.cell >= 0.15 ? options.cell : WALK_PATH_CELL;
  const maxRange = Number.isFinite(options.maxRange) && options.maxRange > 0 ? options.maxRange : WALK_PATH_MAX_RANGE;
  const snapRadius = Number.isFinite(options.snapRadius) && options.snapRadius > 0 ? options.snapRadius : WALK_PATH_SNAP_RADIUS;
  const maxNodes = Number.isFinite(options.maxNodes) && options.maxNodes > 0 ? options.maxNodes : WALK_PATH_MAX_NODES;
  if (!world || typeof world.isWalkable !== 'function' || !finitePoint(start) || !finitePoint(goal)) {
    return { ok: false, path: [], goal: null, snapped: false, reason: 'invalid' };
  }
  // Worlds that expose a planning view of walkability (OpenWorld.isWalkableStrict)
  // are sampled with it: it judges points inside a district deck by the deck's
  // own colliders and keeps the connector-swath rule for the roads outside the
  // decks, so a route never treats the sliver of swath inside a prop as open
  // floor. Plain world stubs (the tests) only implement isWalkable.
  // PLAN_CLEARANCE keeps a planned route a little further from every prop
  // rim than the follower's corner-cut slack (it switches to the next
  // waypoint within 0.2 m), so a route hugging a round prop never grazes it.
  const PLAN_CLEARANCE = 0.15;
  const probe = typeof world.isWalkableStrict === 'function'
    ? (x, z) => world.isWalkableStrict(x, z, state, PLAN_CLEARANCE)
    : (x, z) => world.isWalkable(x, z, state);
  const isWalkable = (x, z) => {
    try { return probe(x, z) === true; } catch { return false; }
  };

  const target = clampGoal(start, goal, maxRange);
  const goalWalkable = isWalkable(target.x, target.z);
  // Generous padding: the shortest route may swing around a wall or hedge that
  // sits between the start and the goal, not just beside them.
  const pad = Math.max(6, cell * 14);
  const minX = Math.min(start.x, target.x) - pad;
  const maxX = Math.max(start.x, target.x) + pad;
  const minZ = Math.min(start.z, target.z) - pad;
  const maxZ = Math.max(start.z, target.z) + pad;
  const x0 = Math.floor(minX / cell) * cell;
  const z0 = Math.floor(minZ / cell) * cell;
  const cols = Math.max(1, Math.min(260, Math.ceil((maxX - x0) / cell) + 1));
  const rows = Math.max(1, Math.min(260, Math.ceil((maxZ - z0) / cell) + 1));
  if (cols * rows > maxNodes) {
    return { ok: false, path: [], goal: null, snapped: false, reason: 'too-large' };
  }
  const total = cols * rows;
  const cx = (ix) => x0 + ix * cell;
  const cz = (iz) => z0 + iz * cell;
  const cellWalkable = new Int8Array(total).fill(-1);
  const walkableAt = (ix, iz) => {
    if (ix < 0 || iz < 0 || ix >= cols || iz >= rows) return false;
    const id = ix + iz * cols;
    if (cellWalkable[id] === -1) cellWalkable[id] = isWalkable(cx(ix), cz(iz)) ? 1 : 0;
    return cellWalkable[id] === 1;
  };
  const nearestCell = (px, pz) => {
    const ix = Math.max(0, Math.min(cols - 1, Math.round((px - x0) / cell)));
    const iz = Math.max(0, Math.min(rows - 1, Math.round((pz - z0) / cell)));
    return { ix, iz };
  };
  // Nearest walkable grid node to a point, searching only a small window.
  const snapWalkable = (px, pz, window = 4) => {
    const { ix, iz } = nearestCell(px, pz);
    let best = null;
    let bestD = Infinity;
    for (let r = 0; r <= window; r += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const nx = ix + dx, nz = iz + dz;
          if (!walkableAt(nx, nz)) continue;
          const d = Math.hypot(cx(nx) - px, cz(nz) - pz);
          if (d < bestD) { bestD = d; best = { ix: nx, iz: nz, id: nx + nz * cols, d }; }
        }
      }
      if (best && r >= 1) break;
    }
    return best;
  };

  const startNode = snapWalkable(start.x, start.z);
  if (!startNode) return { ok: false, path: [], goal: null, snapped: false, reason: 'blocked-start' };

  const gScore = new Float64Array(total).fill(Infinity);
  const fScore = new Float64Array(total).fill(Infinity);
  const came = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const heap = [];
  const push = (id, f) => {
    heap.push({ id, f });
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].f <= heap[i].f) break;
      const tmp = heap[p]; heap[p] = heap[i]; heap[i] = tmp;
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].f < heap[m].f) m = l;
        if (r < heap.length && heap[r].f < heap[m].f) m = r;
        if (m === i) break;
        const tmp = heap[m]; heap[m] = heap[i]; heap[i] = tmp;
        i = m;
      }
    }
    return top;
  };
  const heuristic = (ix, iz, tx, tz) => {
    const dx = Math.abs(ix - tx), dz = Math.abs(iz - tz);
    return cell * (Math.max(dx, dz) + (SQRT2 - 1) * Math.min(dx, dz));
  };
  // Two walkable grid centres are only neighbours when the ground between
  // them is walkable too. Cell-centre sampling alone can step over a blocker
  // rim thinner than a cell: at a district entrance the connector swath
  // makes a pocket inside a prop walkable while a narrow rim of the prop still
  // blocks it, and the route then walks into a pocket the follower cannot
  // enter and wedges on the rim. Sampling the inside of each edge closes that.
  const edgeClear = (ax, az, bx, bz) => {
    for (const t of [0.25, 0.5, 0.75]) {
      if (!isWalkable(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  };
  const neighbours = (id) => {
    const ix = id % cols, iz = (id - ix) / cols;
    const out = [];
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dz === 0) continue;
        const nx = ix + dx, nz = iz + dz;
        if (!walkableAt(nx, nz)) continue;
        // No corner cutting diagonally between two blocked orthogonal cells.
        if (dx !== 0 && dz !== 0 && (!walkableAt(ix + dx, iz) || !walkableAt(ix, iz + dz))) continue;
        if (!edgeClear(cx(ix), cz(iz), cx(nx), cz(nz))) continue;
        out.push({ id: nx + nz * cols, cost: (dx !== 0 && dz !== 0) ? SQRT2 * cell : cell });
      }
    }
    return out;
  };

  // A* toward a walkable goal node.
  let goalNode = null;
  if (goalWalkable) goalNode = snapWalkable(target.x, target.z);
  let reached = -1;
  if (goalNode) {
    const tix = goalNode.ix, tiz = goalNode.iz;
    gScore[startNode.id] = 0;
    fScore[startNode.id] = heuristic(startNode.ix, startNode.iz, tix, tiz);
    push(startNode.id, fScore[startNode.id]);
    while (heap.length > 0) {
      const cur = pop();
      if (closed[cur.id]) continue;
      closed[cur.id] = 1;
      if (cur.id === goalNode.id) { reached = cur.id; break; }
      const cix = cur.id % cols, ciz = (cur.id - cix) / cols;
      for (const nb of neighbours(cur.id)) {
        if (closed[nb.id]) continue;
        const tentative = gScore[cur.id] + nb.cost;
        if (tentative + 1e-9 < gScore[nb.id]) {
          gScore[nb.id] = tentative;
          came[nb.id] = cur.id;
          const nix = nb.id % cols, niz = (nb.id - nix) / cols;
          fScore[nb.id] = tentative + heuristic(nix, niz, tix, tiz);
          push(nb.id, fScore[nb.id]);
        }
      }
    }
  }

  // Fallback (or a clicked obstacle / plot / anchor centre): explore everything
  // reachable from the start and take the reachable node nearest the goal.
  let snapped = false;
  if (reached < 0) {
    gScore.fill(Infinity);
    came.fill(-1);
    closed.fill(0);
    heap.length = 0;
    gScore[startNode.id] = 0;
    push(startNode.id, 0);
    while (heap.length > 0) {
      const cur = pop();
      if (closed[cur.id]) continue;
      closed[cur.id] = 1;
      for (const nb of neighbours(cur.id)) {
        if (closed[nb.id]) continue;
        const tentative = gScore[cur.id] + nb.cost;
        if (tentative + 1e-9 < gScore[nb.id]) {
          gScore[nb.id] = tentative;
          came[nb.id] = cur.id;
          push(nb.id, tentative);
        }
      }
    }
    let bestId = startNode.id;
    let bestScore = Infinity;
    let bestDist = Infinity;
    for (let id = 0; id < total; id += 1) {
      if (gScore[id] === Infinity) continue;
      const ix = id % cols, iz = (id - ix) / cols;
      const d = Math.hypot(cx(ix) - target.x, cz(iz) - target.z);
      // Nearest to the click, with a small preference for shorter detours.
      const score = d + gScore[id] * 0.06;
      if (score < bestScore - 1e-9 || (Math.abs(score - bestScore) <= 1e-9 && d < bestDist)) {
        bestScore = score; bestDist = d; bestId = id;
      }
    }
    if (bestDist > snapRadius + cell) {
      return { ok: false, path: [], goal: null, snapped: false, reason: 'unreachable' };
    }
    reached = bestId;
    snapped = true;
  }

  // Rebuild the grid route.
  const chain = [];
  for (let id = reached; id !== -1; id = came[id]) {
    const ix = id % cols, iz = (id - ix) / cols;
    chain.push({ x: cx(ix), z: cz(iz) });
    if (id === startNode.id) break;
  }
  chain.reverse();

  // String-pull: keep the farthest directly walkable point along the chain.
  // 0.1 m (a quarter cell) is fine enough to catch a blocker rim thinner than
  // a grid cell; the old half-cell (0.2 m) walk could step clean over one.
  const lineClear = (a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-6) return true;
    const sample = Math.min(0.1, cell * 0.25);
    const steps = Math.max(1, Math.ceil(dist / sample));
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      if (!isWalkable(a.x + dx * t, a.z + dz * t)) return false;
    }
    return true;
  };
  const pulled = [];
  if (chain.length > 0) {
    pulled.push(chain[0]);
    let i = 0;
    while (i < chain.length - 1) {
      let j = chain.length - 1;
      while (j > i + 1 && !lineClear(chain[i], chain[j])) j -= 1;
      pulled.push(chain[j]);
      i = j;
    }
  }

  // Exact start and (when possible) exact goal points.
  const path = pulled.slice();
  if (path.length > 0 && Math.hypot(path[0].x - start.x, path[0].z - start.z) < 0.08) path.shift();
  let finalGoal = { x: path.length ? path[path.length - 1].x : start.x, z: path.length ? path[path.length - 1].z : start.z };
  if (goalWalkable && !snapped) {
    const last = path[path.length - 1] || { x: start.x, z: start.z };
    if (lineClear(last, target)) {
      if (Math.hypot(target.x - last.x, target.z - last.z) > 0.06) path.push({ x: target.x, z: target.z });
      finalGoal = { x: target.x, z: target.z };
    }
  }
  // Drop near-duplicate consecutive waypoints.
  const cleaned = [];
  for (const p of path) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) > 0.06) cleaned.push(p);
  }
  return { ok: true, path: cleaned, goal: finalGoal, snapped, reason: null };
}

export default planWalkPath;

// The Last Platform is one 43 m tile (local x -19..24, world x + layout.x at the
// station origin) that loops in x. The platform band is a closed loop at BOTH
// ends: walking off either end always wraps to the exact mirrored spot at the
// other end, on the same level, whether or not the Ward/Canopy roads are open.
// Roads out of the station are travel-gate/map routes, never walked off the
// platform ends (an old canExit exception let Purl walk into the Ward arch or
// off past the greenhouse into the next district).
export const STATION_LOOP = Object.freeze({
  minX: -19.0, maxX: 24.0, minZ: -0.8, maxZ: 6.05, period: 43.0,
});
// Walk rects are checked with a 5 cm body pad, so a move can sit a hair
// outside the nominal band while still walkable. The seam tolerates that lip
// (and lands back inside it on the far side), so no corner of the band can be
// used to slip past the wrap and get pinned against an invisible wall.
const STATION_LOOP_PAD = 0.06;

/**
 * Pure loop-crossing check for the station tile.
 *   prev/next: world positions before and after a step
 *   options.layoutX / layoutZ: the station region origin (default 0, 0)
 *   options.walkable(x, z): true when the wrapped landing spot is free
 * options.canExit is accepted for old callers but ignored: the station band
 * wraps unconditionally, independent of open connectors.
 * Returns { x, dx } for a wrapping move, or null for an ordinary move.
 */
export function stationLoopWrap(prevX, prevZ, nextX, nextZ, options = {}) {
  const layoutX = Number.isFinite(options.layoutX) ? options.layoutX : 0;
  const layoutZ = Number.isFinite(options.layoutZ) ? options.layoutZ : 0;
  const band = options.band || STATION_LOOP;
  const px = prevX - layoutX, pz = prevZ - layoutZ;
  const nx = nextX - layoutX, nz = nextZ - layoutZ;
  if (!Number.isFinite(px) || !Number.isFinite(pz) || !Number.isFinite(nx) || !Number.isFinite(nz)) return null;
  if (pz < band.minZ - STATION_LOOP_PAD || pz > band.maxZ + STATION_LOOP_PAD) return null;
  if (nz < band.minZ - STATION_LOOP_PAD || nz > band.maxZ + STATION_LOOP_PAD) return null;
  let wrapped = null;
  if (px <= band.maxX + STATION_LOOP_PAD && nx > band.maxX) wrapped = nx - band.period;
  else if (px >= band.minX - STATION_LOOP_PAD && nx < band.minX) wrapped = nx + band.period;
  if (wrapped === null || wrapped < band.minX - STATION_LOOP_PAD || wrapped > band.maxX + STATION_LOOP_PAD) return null;
  try {
    const x = layoutX + wrapped;
    if (typeof options.walkable === 'function' && options.walkable(x, nextZ) !== true) return null;
    return { x, dx: x - nextX };
  } catch {
    return null;
  }
}

// Click-to-move across the seam. A click that lands in the last EDGE metres of
// the platform walks Purl to that end, over the edge and on to the mirrored
// spot at the other end: the same distance in from the far edge as the click
// was from the near one. The seam wraps unconditionally at both ends.
// The two ends do not start their loop zone at the same place: the east end
// begins at the Hand-Tow arch (x 20.2 on the 43 m tile), which is the visible
// threshold the player clicks, while the west end keeps the plain 2.2 m edge.
export const STATION_LOOP_EDGE = 2.2;
export const STATION_LOOP_EDGE_EAST = 3.8; // 24.0 - the east arch at 20.2
export const STATION_LOOP_INSET = 0.15;
export const STATION_LOOP_PORTAL = 0.25;
export const STATION_LOOP_MAX_RANGE = 60;

// Which loop threshold a tile-local point falls in: 1 at the east end, -1 at
// the west end, 0 between them (or off the platform band in z). Same numbers
// planStationLoop walks toward, so pointer clicks and the planner agree where
// "past the threshold" begins. Pass edgeWest / edgeEast (or edge) to override.
export function stationLoopThreshold(x, z, options = {}) {
  const band = options.band || STATION_LOOP;
  const layoutX = Number.isFinite(options.layoutX) ? options.layoutX : 0;
  const layoutZ = Number.isFinite(options.layoutZ) ? options.layoutZ : 0;
  const pick = (v) => (Number.isFinite(v) && v > 0 ? v : null);
  const optEdge = pick(options.edge);
  const edgeW = pick(options.edgeWest) ?? optEdge ?? STATION_LOOP_EDGE;
  const edgeE = pick(options.edgeEast) ?? optEdge ?? STATION_LOOP_EDGE_EAST;
  const lx = x - layoutX, lz = z - layoutZ;
  if (!Number.isFinite(lx) || !Number.isFinite(lz)) return 0;
  if (lz < band.minZ - 0.05 || lz > band.maxZ + 0.05) return 0;
  if (lx >= band.maxX - edgeE) return 1;
  if (lx <= band.minX + edgeW) return -1;
  return 0;
}

/**
 * Plan a looping click-to-move route on the Last Platform.
 *   options.layoutX / layoutZ: station region origin (default 0, 0)
 *   options.wrap(prevX, prevZ, nextX, nextZ): the world's stationLoopWrap
 *     wrapper (returns { x, dx } or null); when omitted, world.wrapStationMove
 *     is used if present, else stationLoopWrap is emulated from
 *     world.isWalkable. The seam wraps unconditionally at both ends; open
 *     connectors never turn an edge click into an exit.
 *   options.edge / edgeWest / edgeEast / inset / portal: threshold and seam
 *     geometry overrides (edgeWest and edgeEast default to edge, which
 *     defaults to STATION_LOOP_EDGE; the east end normally uses
 *     STATION_LOOP_EDGE_EAST so the loop starts at the arch).
 * Returns { ok, loop, path, goal, portalIndex, wrapDx, dir, reason }.
 *
 * The path is a normal list of {x, z} waypoints with two extra tags:
 *   path[portalIndex].portal = true  — the seam-crossing waypoint, which sits
 *     PORTAL metres outside the tile so the next step crosses the edge and
 *     the runtime wrap fires; it is in pre-wrap tile coordinates.
 *   every later waypoint has afterWrap = true — it is already in post-wrap
 *     tile coordinates and must NOT be shifted when the player wraps.
 * ok is false (reason 'inside', 'outside-band', 'no-wrap', 'seam-blocked',
 * 'landing-blocked' or 'unreachable') when the click is not a loop click or
 * the seam cannot be crossed; the caller then falls back to planWalkPath.
 */
export function planStationLoop(world, start, click, state, options = {}) {
  const fail = (reason) => ({ ok: false, loop: false, path: [], goal: null, portalIndex: -1, wrapDx: 0, dir: 0, reason });
  if (!world || typeof world.isWalkable !== 'function' || !finitePoint(start) || !finitePoint(click)) return fail('invalid');
  const band = options.band || STATION_LOOP;
  const layoutX = Number.isFinite(options.layoutX) ? options.layoutX : 0;
  const layoutZ = Number.isFinite(options.layoutZ) ? options.layoutZ : 0;
  const pick = (v) => (Number.isFinite(v) && v > 0 ? v : null);
  const optEdge = pick(options.edge);
  const edgeW = pick(options.edgeWest) ?? optEdge ?? STATION_LOOP_EDGE;
  const edgeE = pick(options.edgeEast) ?? optEdge ?? STATION_LOOP_EDGE_EAST;
  const inset = Number.isFinite(options.inset) && options.inset >= 0 ? options.inset : STATION_LOOP_INSET;
  const portalOut = Number.isFinite(options.portal) && options.portal > 0 ? options.portal : STATION_LOOP_PORTAL;
  const sx = start.x - layoutX, sz = start.z - layoutZ;
  const cx = click.x - layoutX, cz = click.z - layoutZ;
  if (![sx, sz, cx, cz].every(Number.isFinite)) return fail('invalid');
  if (sz < band.minZ - 0.02 || sz > band.maxZ + 0.02) return fail('outside-band');
  if (cz < band.minZ - 0.05 || cz > band.maxZ + 0.05) return fail('outside-band');
  let dir = 0;
  if (cx >= band.maxX - edgeE) dir = 1;
  else if (cx <= band.minX + edgeW) dir = -1;
  if (!dir) return fail('inside');
  const z = Math.max(band.minZ + 0.05, Math.min(band.maxZ - 0.05, cz));
  const seamX = dir > 0 ? band.maxX : band.minX;
  const portalX = seamX + dir * portalOut;
  const landingX = portalX - dir * band.period;
  const wrapDx = -dir * band.period;
  // Mirror the click across the seam: the spot the same distance from the far
  // edge as the click was from the near one (the tile repeats every 43 m).
  // A click that lands past the tile edge itself (the 5 cm walk-rect lip or
  // the visible echo of the loop on the same screen) is already a point on the
  // repeated tile: translate it by one period instead of clamping it onto the
  // seam, so the walk ends at the echo the player actually clicked.
  const goalMirror = cx > band.maxX ? cx - band.period
    : cx < band.minX ? cx + band.period
      : dir > 0 ? band.minX + (band.maxX - cx) : band.maxX - (cx - band.minX);
  const goalX = Math.max(band.minX + inset, Math.min(band.maxX - inset, goalMirror));
  const walkableLocal = (x, zz) => {
    try { return world.isWalkable(layoutX + x, layoutZ + zz, state) === true; } catch { return false; }
  };
  const wrapAt = typeof options.wrap === 'function'
    ? (ax, az, bx, bz) => { try { return options.wrap(layoutX + ax, layoutZ + az, layoutX + bx, layoutZ + bz); } catch { return null; } }
    : typeof world.wrapStationMove === 'function'
      ? (ax, az, bx, bz) => { try { return world.wrapStationMove(layoutX + ax, layoutZ + az, layoutX + bx, layoutZ + bz, state); } catch { return null; } }
      : (ax, az, bx, bz) => stationLoopWrap(layoutX + ax, layoutZ + az, layoutX + bx, layoutZ + bz, {
        layoutX, layoutZ, band,
        walkable: (wx, wz) => { try { return world.isWalkable(wx, wz, state) === true; } catch { return false; } },
      });
  // The crossing itself must wrap and land on a free spot on the far side, and
  // every spot a crossing step could land on (the overshoot is at most PORTAL)
  // has to be walkable, as does the portal waypoint's shifted position. A prop
  // or a gate sitting on the seam at the clicked z used to fail the whole loop
  // plan here, and the caller then fell back to a plain walk that stopped at
  // the threshold. Instead, look for the nearest clear lane across the seam
  // (within 1.5 m of the clicked z) and cross there, then walk along the far
  // side to the mirrored goal.
  const seamClearAt = (zz) => {
    if (zz < band.minZ + 0.05 || zz > band.maxZ - 0.05) return false;
    if (!wrapAt(seamX - dir * 0.01, zz, seamX + dir * 0.02, zz)) return false;
    for (let k = 0; k < 4; k += 1) {
      if (!walkableLocal(seamX - dir * band.period + dir * (0.005 + k * (portalOut / 4)), zz)) return false;
    }
    return walkableLocal(landingX, zz) && walkableLocal(seamX - dir * 0.06, zz);
  };
  let seamZ = z;
  if (!seamClearAt(seamZ)) {
    let found = null;
    for (let d = 0.25; d <= 1.5 + 1e-9 && found === null; d += 0.25) {
      if (seamClearAt(z + d)) found = z + d;
      else if (seamClearAt(z - d)) found = z - d;
    }
    if (found === null) {
      // Nothing clear within reach: report the reason the single-point check
      // gave, so the caller still knows why the seam cannot be crossed.
      if (!wrapAt(seamX - dir * 0.01, z, seamX + dir * 0.02, z)) return fail('no-wrap');
      for (let k = 0; k < 4; k += 1) {
        if (!walkableLocal(seamX - dir * band.period + dir * (0.005 + k * (portalOut / 4)), z)) return fail('landing-blocked');
      }
      return fail('seam-blocked');
    }
    seamZ = found;
  }

  // Leg 1: from where Purl stands to just inside the seam at the clear lane.
  const seamTarget = { x: layoutX + seamX - dir * 0.06, z: layoutZ + seamZ };
  const leg1 = planWalkPath(world, { x: start.x, z: start.z }, seamTarget, state, {
    ...(options.plan || {}),
    maxRange: Math.max(Number.isFinite(options.maxRange) ? options.maxRange : STATION_LOOP_MAX_RANGE, 4),
  });
  if (!leg1.ok) return fail(leg1.reason || 'unreachable');
  if (Math.hypot(leg1.goal.x - seamTarget.x, leg1.goal.z - seamTarget.z) > 0.1) return fail('unreachable');

  // Leg 2: from where the crossing lands to the mirrored spot at the far end.
  const landing = { x: layoutX + landingX, z: layoutZ + seamZ };
  const wanted = { x: layoutX + goalX, z: layoutZ + z };
  const leg2 = planWalkPath(world, landing, wanted, state, { ...(options.plan || {}) });
  const goal = leg2.ok ? { x: leg2.goal.x, z: leg2.goal.z } : { x: landing.x, z: landing.z };

  const path = leg1.path.map((p) => ({ x: p.x, z: p.z }));
  const portalIndex = path.length;
  path.push({ x: layoutX + portalX, z: layoutZ + seamZ, portal: true });
  if (leg2.ok) for (const p of leg2.path) path.push({ x: p.x, z: p.z, afterWrap: true });
  const last = path[path.length - 1];
  if (Math.hypot(last.x - goal.x, last.z - goal.z) > 0.06) path.push({ x: goal.x, z: goal.z, afterWrap: true });
  return { ok: true, loop: true, path, goal, portalIndex, wrapDx, dir, reason: null, seamZ };
}

// ---------------------------------------------------------------------------
// One movement step with collision. Pure: only needs world.isWalkable and
// (optionally) world.wrapStationMove.
//
//   resolveStep(world, from, to, state, options?) -> {
//     x, z, wrapDx, moved, blocked, wrapped, slid, depenetrated, slideSign
//   }
//
// The desired step is from -> to. The resolver returns the position actually
// reached: the full step when it is free; otherwise a slide along the obstacle
// (axis-separated, then a sideways edge around the face, then a shorter step so
// Purl closes the gap without grinding); and when the current spot is itself
// inside a blocker it walks out to the nearest walkable point instead of
// freezing. wrapDx is non-zero when the step crossed the Last Platform seam
// (the returned x already includes the wrap; subtract wrapDx for the walked
// distance, exactly as the renderer does).
//
// options.slideHint (+1 or -1) keeps a head-on slide on the side chosen on the
// previous frame: while a key is held into an obstacle, the same rotational
// side of the heading is kept, so the slide cannot flip-flop between two
// neighbouring blockers (the bench / lantern post / house wall pocket) when
// the two sides' clear runs differ by one probe. slideSign reports the side
// that was taken (+1 = heading rotated by +90 degrees, -1 = by -90 degrees, 0
// for full steps, axis slides, escapes and holds) so the caller can feed it
// back as the next hint; change the heading or free the step to drop it.
export const STEP_SLIP = 0.045;
export const STEP_DEPENETRATE_RADIUS = 1.6;
// Spacing of the along-the-face clearance probe used when a head-on step is
// blocked (see resolveStep step 5).
export const STEP_SLIDE_PROBE = 0.09;
// Minimum share of the step an axis slide must keep to count as a slide;
// thinner component slides hand over to the full-step head-on fan instead.
export const STEP_SLIDE_MIN = 0.4;
export const STEP_SLIDE_HINT = 'slideHint';

function nearestWalkable(canWalk, x, z, maxRadius) {
  for (let r = 0.12; r <= maxRadius + 1e-9; r += 0.12) {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!canWalk(px, pz)) continue;
      // Prefer the direction closest to a grid axis so the exit is tidy.
      const d = Math.abs(Math.cos(a)) * Math.abs(Math.sin(a));
      if (d < bestD) { bestD = d; best = { x: px, z: pz }; }
    }
    if (best) return best;
  }
  return null;
}

export function resolveStep(world, from, to, state, options = {}) {
  const hold = (extra = {}) => ({
    x: from.x, z: from.z, wrapDx: 0, moved: 0, blocked: false, wrapped: false, slid: false, depenetrated: false, slideSign: 0, ...extra,
  });
  if (!finitePoint(from) || !finitePoint(to)) return hold({ blocked: true });
  if (!world || typeof world.isWalkable !== 'function') return hold({ blocked: true });
  const canWalk = (x, z) => {
    try { return world.isWalkable(x, z, state) === true; } catch { return false; }
  };
  const dx = to.x - from.x, dz = to.z - from.z;
  const stepLen = Math.hypot(dx, dz);
  if (stepLen < 1e-9) return hold();

  // 1) Standing inside a blocker (knockback, a prop that moved, a wrapped
  //    landing): walk out toward the nearest free spot rather than freezing.
  if (!canWalk(from.x, from.z)) {
    const radius = Number.isFinite(options.depenetrateRadius) ? options.depenetrateRadius : STEP_DEPENETRATE_RADIUS;
    const esc = nearestWalkable(canWalk, from.x, from.z, radius);
    if (!esc) return hold({ blocked: true });
    const ex = esc.x - from.x, ez = esc.z - from.z;
    const ed = Math.hypot(ex, ez) || 1;
    // Small escapes pop out in a frame or two; longer ones are walked.
    const reach = Math.min(0.32, Math.max(stepLen * 2, 0.12));
    const k = Math.min(1, reach / ed);
    const nx = from.x + ex * k, nz = from.z + ez * k;
    if (k >= 1 && !canWalk(nx, nz)) return hold({ blocked: true });
    return {
      x: nx, z: nz, wrapDx: 0, moved: Math.min(ed, reach), blocked: true,
      wrapped: false, slid: false, depenetrated: true, slideSign: 0,
    };
  }

  // 2) The Last Platform seam.
  if (typeof world.wrapStationMove === 'function') {
    let wrap = null;
    try { wrap = world.wrapStationMove(from.x, from.z, to.x, to.z, state); } catch { wrap = null; }
    if (wrap && Number.isFinite(wrap.x) && Number.isFinite(wrap.dx) && canWalk(wrap.x, to.z)) {
      return {
        x: wrap.x, z: to.z, wrapDx: wrap.dx, moved: Math.hypot(wrap.x - wrap.dx - from.x, to.z - from.z),
        blocked: false, wrapped: true, slid: false, depenetrated: false, slideSign: 0,
      };
    }
  }

  // 3) The full step.
  if (canWalk(to.x, to.z)) {
    return { x: to.x, z: to.z, wrapDx: 0, moved: stepLen, blocked: false, wrapped: false, slid: false, depenetrated: false, slideSign: 0 };
  }

  // 4) Axis-separated slide: keep whichever component still fits (try the
  //    larger component first so a shallow push glides along the wall). A
  //    component worth less than STEP_SLIDE_MIN of the step is not a slide:
  //    a press 89 degrees into a wall would otherwise crawl sideways at a
  //    hundredth of a metre a frame (and never trip the head-on fan below),
  //    which is how a click-to-move follower grazing a corner used to stall.
  const ax = Math.abs(dx), az = Math.abs(dz);
  const slides = [];
  if (ax > 1e-6) slides.push([dx, 0, ax]);
  if (az > 1e-6) slides.push([0, dz, az]);
  slides.sort((a, b) => b[2] - a[2]);
  for (const [mx, mz, len] of slides) {
    if (len < stepLen * STEP_SLIDE_MIN) continue;
    const nx = from.x + mx, nz = from.z + mz;
    if (canWalk(nx, nz)) {
      return { x: nx, z: nz, wrapDx: 0, moved: len, blocked: true, wrapped: false, slid: true, depenetrated: false, slideSign: 0 };
    }
  }

  // 5) Head-on: slide along the blocking face instead of stopping dead.
  //    A pure-axis press leaves nothing for the axis slide to keep, and the
  //    old fixed ±0.045 / ±0.09 nudges either stayed inside the blocker's
  //    padded shadow (a pillar) or bounced back and forth between two
  //    blockers in a narrow pocket. Instead, a small fan of heading-relative
  //    slides is offered. Without a hint the side with the longer clear run
  //    along the face wins; when the two runs tie, the side that leans the
  //    same way as the heading wins (a follower cutting a corner keeps
  //    sliding back out toward its waypoint instead of away from it), and a
  //    pure-axis press still takes the +90° side. With options.slideHint the
  //    hinted side is tried first and wins whenever it is walkable, so a held
  //    key keeps rounding the same side of the obstacle instead of flipping
  //    between sides when the two runs are almost equal (the bench, lantern
  //    post and house wall pocket). The hint never falls back to the opposite
  //    side: the caller drops it when the heading changes or the step is free.
  const ux = dx / stepLen, uz = dz / stepLen;
  const slideRun = (vx, vz) => {
    let run = 0;
    for (let k = 1; k <= 18; k += 1) {
      if (!canWalk(from.x + vx * stepLen + vx * STEP_SLIDE_PROBE * k, from.z + vz * stepLen + vz * STEP_SLIDE_PROBE * k)) break;
      run += 1;
    }
    return run;
  };
  const leanSide = (vx, vz) => {
    if (Math.abs(vx) >= Math.abs(vz)) return Math.abs(ux) < 1e-6 ? 0 : (Math.sign(vx) === Math.sign(ux) ? 1 : -1);
    return Math.abs(uz) < 1e-6 ? 0 : (Math.sign(vz) === Math.sign(uz) ? 1 : -1);
  };
  const trySlideFan = (angles, preferFirst = false) => {
    let best = null, bestRun = -1;
    for (const [ang, sign] of angles) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const vx = ux * ca - uz * sa, vz = ux * sa + uz * ca;
      const nx = from.x + vx * stepLen, nz = from.z + vz * stepLen;
      if (!canWalk(nx, nz)) continue;
      if (preferFirst) return { x: nx, z: nz, sign };
      const run = slideRun(vx, vz);
      if (run > bestRun || (run === bestRun && best && leanSide(vx, vz) > leanSide(best.vx, best.vz))) {
        best = { x: nx, z: nz, sign, vx, vz };
        bestRun = run;
      }
    }
    return best;
  };
  const hint = options[STEP_SLIDE_HINT] === 1 ? 1 : options[STEP_SLIDE_HINT] === -1 ? -1 : 0;
  // Pure sideways first (±90°), then sideways with a small step back off the
  // face (±120°) when the boundary itself is what blocks the sideways move.
  const slide = hint
    ? trySlideFan([[hint * Math.PI / 2, hint]], true) || trySlideFan([[hint * (Math.PI * 2) / 3, hint]], true)
    : trySlideFan([[Math.PI / 2, 1], [-Math.PI / 2, -1]]) || trySlideFan([[(Math.PI * 2) / 3, 1], [-(Math.PI * 2) / 3, -1]]);
  if (slide) {
    return {
      x: slide.x, z: slide.z, wrapDx: 0, moved: stepLen, blocked: true, wrapped: false, slid: true,
      depenetrated: false, slideSign: slide.sign,
    };
  }
  // Tiny fixed slips remain as a last resort for very small steps. While a
  // hint is active only its own side is tried, so the slip cannot undo it.
  for (const mag of [STEP_SLIP, STEP_SLIP * 2]) {
    for (const sign of hint ? [hint] : [1, -1]) {
      const px = -uz * sign * mag, pz = ux * sign * mag;
      if (canWalk(from.x + px, from.z + pz)) {
        return {
          x: from.x + px, z: from.z + pz, wrapDx: 0, moved: mag, blocked: true, wrapped: false, slid: true,
          depenetrated: false, slideSign: sign,
        };
      }
    }
  }

  // 6) Boxed in (narrow gap or corner): close part of the gap so Purl stops
  //    flush with the object rather than a full step away.
  for (const k of [0.5, 0.25]) {
    if (canWalk(from.x + dx * k, from.z + dz * k)) {
      return { x: from.x + dx * k, z: from.z + dz * k, wrapDx: 0, moved: stepLen * k, blocked: true, wrapped: false, slid: false, depenetrated: false, slideSign: 0 };
    }
  }
  return hold({ blocked: true });
}
