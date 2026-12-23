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
  const isWalkable = (x, z) => {
    try { return world.isWalkable(x, z, state) === true; } catch { return false; }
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
  const lineClear = (a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-6) return true;
    const steps = Math.max(1, Math.ceil(dist / (cell * 0.5)));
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
// station origin) that loops in x. Walking off either end of the platform band
// wraps to the other end; an open connector road at the crossing exits instead.
export const STATION_LOOP = Object.freeze({
  minX: -19.0, maxX: 24.0, minZ: -0.8, maxZ: 6.05, period: 43.0,
});

/**
 * Pure loop-crossing check for the station tile.
 *   prev/next: world positions before and after a step
 *   options.layoutX / layoutZ: the station region origin (default 0, 0)
 *   options.canExit(x, z): true when an open connector road covers the crossing
 *   options.walkable(x, z): true when the wrapped landing spot is free
 * Returns { x, dx } for a wrapping move, or null for an ordinary move.
 */
export function stationLoopWrap(prevX, prevZ, nextX, nextZ, options = {}) {
  const layoutX = Number.isFinite(options.layoutX) ? options.layoutX : 0;
  const layoutZ = Number.isFinite(options.layoutZ) ? options.layoutZ : 0;
  const band = options.band || STATION_LOOP;
  const px = prevX - layoutX, pz = prevZ - layoutZ;
  const nx = nextX - layoutX, nz = nextZ - layoutZ;
  if (!Number.isFinite(px) || !Number.isFinite(pz) || !Number.isFinite(nx) || !Number.isFinite(nz)) return null;
  if (pz < band.minZ - 0.02 || pz > band.maxZ + 0.02) return null;
  if (nz < band.minZ || nz > band.maxZ) return null;
  let wrapped = null;
  if (px <= band.maxX && nx > band.maxX) wrapped = nx - band.period;
  else if (px >= band.minX && nx < band.minX) wrapped = nx + band.period;
  if (wrapped === null || wrapped < band.minX || wrapped > band.maxX) return null;
  try {
    if (typeof options.canExit === 'function' && options.canExit(nextX, nextZ) === true) return null;
    const x = layoutX + wrapped;
    if (typeof options.walkable === 'function' && options.walkable(x, nextZ) !== true) return null;
    return { x, dx: x - nextX };
  } catch {
    return null;
  }
}
