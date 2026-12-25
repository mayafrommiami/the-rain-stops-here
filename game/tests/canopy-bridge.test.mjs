// The Saffron Canopy living bridge: Purl climbs the approach ramp from the
// golden path, walks across the Bridle's back onto the raised east deck and
// comes back down the descent stair to the path. These tests pin the walk
// corridors (open-world.js LOCAL_LINK_DEFS), the built crossing (region-kit.js
// canopyBlock) and the canopy's own lead hints (sim/story.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildRegion } from '../site/src/render/region-kit.js';
import { createInitialState } from '../site/src/sim/state.js';
import { doneOpeningState, defaultOpeningState } from '../site/src/sim/opening.js';
import { activeLeads } from '../site/src/sim/story.js';
import { planWalkPath } from '../site/src/sim/walk-path.js';

const OX = 92, OZ = -4; // WORLD_LAYOUT.canopy origin
const W = (lx, lz) => ({ x: OX + lx, z: OZ + lz });
const OPEN = { world: { unlocked: ['station', 'canopy'] }, player: { region: 'canopy' } };

async function canopyWalkWorld() {
  const { OpenWorld, LOCAL_LINK_DEFS, WORLD_LAYOUT } = await import('../site/src/render/open-world.js');
  const world = Object.create(OpenWorld.prototype);
  world.lastState = null;
  world.safeSpawns = {};
  world.obstacles = [];
  world.rectObstacles = [];
  world.solidRects = [];
  world.decorBlockers = [];
  world.connections = [];
  // Mirror OpenWorld.buildLocalLinks for the canopy entries: the same dense
  // curve points with their interpolated heights, without the ribbon meshes.
  world.localLinks = LOCAL_LINK_DEFS.filter((d) => d.region === 'canopy').map((def) => {
    const layout = WORLD_LAYOUT.canopy;
    const pts = world.curveConnectionPoints(
      def.points.map(([x, z]) => [layout.x + x, layout.z + z]),
      def.startHeight, def.endHeight, true,
    );
    return { ...def, points: pts.map((p) => [p.x, p.z, p.y]), open: true, internal: true };
  });
  return { world, LOCAL_LINK_DEFS };
}

test('living bridge: the walk links run from the path, over the Bridle, to the east deck and back down', async () => {
  const { LOCAL_LINK_DEFS } = await canopyWalkWorld();
  const byId = Object.fromEntries(LOCAL_LINK_DEFS.filter((d) => d.region === 'canopy').map((d) => [d.id, d]));
  for (const id of ['canopy-bridle-ramp', 'canopy-bridle-top', 'canopy-bridle-west',
    'canopy-bridle-east-1', 'canopy-bridle-east-2', 'canopy-bridle-east-3', 'canopy-bridle-east-4',
    'canopy-viaduct-east', 'canopy-bridle-east-stair']) {
    assert.ok(byId[id], `canopy link ${id} exists`);
  }
  // The approach ramp starts on the golden path and climbs to the Bridle's shoulder.
  assert.deepEqual(byId['canopy-bridle-ramp'].points[0], [0.2, 4.5]);
  assert.ok(byId['canopy-bridle-ramp'].points[0][1] >= 3.35, 'ramp foot sits inside the walk band');
  assert.equal(byId['canopy-bridle-ramp'].startHeight, 0.25);
  assert.equal(byId['canopy-bridle-ramp'].endHeight, 2.75);
  assert.ok(byId['canopy-bridle-ramp'].visual !== false, 'the approach ramp draws its stone ribbon');
  // The spine links are walked on the creature itself: heights follow its back and no ribbon is drawn.
  for (const id of ['canopy-bridle-top', 'canopy-bridle-west', 'canopy-bridle-east-1', 'canopy-bridle-east-2', 'canopy-bridle-east-3', 'canopy-bridle-east-4']) {
    assert.equal(byId[id].visual, false, `${id} draws no ribbon over the creature`);
    assert.ok(byId[id].startHeight >= 2.2 && byId[id].endHeight >= 2.2, `${id} rides the Bridle's back`);
  }
  assert.equal(byId['canopy-bridle-top'].endHeight, 2.94, 'the crown of the back is the highest walk point');
  assert.equal(byId['canopy-bridle-east-4'].endHeight, 2.2, 'the spine meets the east deck at deck height');
  // The east deck is flat at 2.2 and the descent stair drops from it to the path.
  assert.equal(byId['canopy-viaduct-east'].startHeight, 2.2);
  assert.equal(byId['canopy-viaduct-east'].endHeight, 2.2);
  assert.deepEqual(byId['canopy-bridle-east-stair'].points[0], [6.2, -0.5]);
  assert.deepEqual(byId['canopy-bridle-east-stair'].points[1], [6.1, 3.9]);
  assert.equal(byId['canopy-bridle-east-stair'].startHeight, 2.2);
  assert.equal(byId['canopy-bridle-east-stair'].endHeight, 0.25);
  assert.ok(byId['canopy-bridle-east-stair'].visual !== false, 'the descent stair draws its ribbon');
});

test('living bridge: every step of the crossing is walkable and the heights have no gap or cliff', async () => {
  const { world } = await canopyWalkWorld();
  // The route a keeper walks: ramp foot -> shoulder -> crown -> east back -> east deck -> descent -> path.
  const route = [[0.2, 4.6], [0.2, 4.5], [-0.15, -0.2], [-0.15, -0.8], [1.0, -0.8], [2.0, -0.8], [2.8, -0.8],
    [3.45, -0.8], [3.45, -0.9], [6.2, -0.9], [6.2, -0.5], [6.1, 3.9], [6.1, 4.5]];
  let prevY = null, maxY = -Infinity, maxJump = 0;
  for (let i = 0; i < route.length - 1; i += 1) {
    const [ax, az] = route[i], [bx, bz] = route[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.15));
    for (let k = 0; k <= n; k += 1) {
      if (i > 0 && k === 0) continue;
      const px = ax + (bx - ax) * (k / n), pz = az + (bz - az) * (k / n);
      const p = W(px, pz);
      assert.equal(world.isWalkable(p.x, p.z, OPEN), true, `walkable at (${px.toFixed(2)}, ${pz.toFixed(2)})`);
      const y = world.groundHeightAt(p.x, p.z);
      maxY = Math.max(maxY, y);
      if (prevY !== null) maxJump = Math.max(maxJump, Math.abs(y - prevY));
      prevY = y;
    }
  }
  assert.ok(maxY >= 2.9 && maxY <= 3.0, `the walk crosses the Bridle's back at its crown (max ${maxY.toFixed(2)} m)`);
  assert.ok(maxJump <= 0.13, `no cliff or gap along the crossing (largest 0.15 m step in height: ${maxJump.toFixed(2)} m)`);
  assert.ok(Math.abs(world.groundHeightAt(W(0.2, 4.6).x, W(0.2, 4.6).z) - 0.25) < 0.02, 'starts on the golden path');
  assert.ok(Math.abs(world.groundHeightAt(W(6.1, 4.5).x, W(6.1, 4.5).z) - 0.25) < 0.02, 'ends back on the golden path');
});

test('living bridge: click-to-walk plans the whole crossing as one route, up along the ramp and down the stair', async () => {
  const { world } = await canopyWalkWorld();
  const plan = (lx, lz, gx, gz) => planWalkPath(world, W(lx, lz), W(gx, gz), OPEN);
  const up = plan(0.2, 4.6, -0.15, -0.8);
  assert.equal(up.ok, true, `ramp foot to the crown plans (${up.reason || 'ok'})`);
  const upMax = Math.max(...up.path.map((q) => world.groundHeightAt(q.x, q.z)));
  assert.ok(upMax >= 2.8, 'the planned route climbs over the Bridle');
  const across = plan(-0.15, -0.8, 6.2, -0.9);
  assert.equal(across.ok, true, `crown to the descent head plans (${across.reason || 'ok'})`);
  // From the east deck the keeper can now walk straight down to the path (previously
  // the deck dead-ended: the plan snapped to a 0.4 m stub and the walker stopped).
  const down = plan(6.2, -0.9, 6.1, 4.6);
  assert.equal(down.ok, true, `east deck to the path plans (${down.reason || 'ok'})`);
  assert.ok(Math.hypot(down.goal.x - W(6.1, 4.6).x, down.goal.z - W(6.1, 4.6).z) < 0.6, 'the planned goal is on the path, not a snapped stub');
  const downMax = Math.max(...down.path.map((q) => world.groundHeightAt(q.x, q.z)));
  assert.ok(downMax >= 2.1, 'the route leaves from deck height');
  const endY = world.groundHeightAt(down.goal.x, down.goal.z);
  assert.ok(Math.abs(endY - 0.25) < 0.05, 'and finishes at path height');
});

test('living bridge: the HUD corridor label follows the ramp, the crossing and the descent', async () => {
  const { world } = await canopyWalkWorld();
  const label = (lx, lz) => { const p = W(lx, lz); return world.nearestConnectionLabel(p.x, p.z); };
  assert.equal(label(0.1, 2.2), 'Bridle Approach', 'the ramp names itself');
  assert.equal(label(-0.15, -0.8), 'The living bridge', 'so does the crossing');
  assert.equal(label(10, -0.9), 'East span deck', 'and the raised east deck');
  assert.equal(label(6.15, 1.6), 'Bridle Descent', 'and the descent stair');
  // An inter-district road still names itself.
  world.connections = [{ id: 'canopy-lungworks', a: 'canopy', b: 'lungworks', width: 4.4, open: true, points: [[88, 6.3], [88, 44], [88, 79.15]], label: 'The Warm Pipe Walk' }];
  assert.equal(world.nearestConnectionLabel(88, 40), 'The Warm Pipe Walk');
});

test('living bridge: the built canopy raises the viaduct to the Bridle, opens the descent mouth and stands the sign', () => {
  const built = buildRegion('canopy', { quality: 'low' });
  try {
    assert.deepEqual(Object.keys(built.anchors).sort(), ['bridle', 'fence', 'prints', 'refuge', 'report', 'rill', 'shelter', 'winch']);
    const anchor = built.anchors.bridle;
    assert.ok(Math.abs(anchor.position.x - (-0.2)) < 0.01 && Math.abs(anchor.position.z - 0.8) < 0.01, 'the bridle anchor stands beside the ramp');
    assert.equal(anchor.radius, 2.4);
    assert.ok(built.actors.bridle, 'the Bridle actor is present');

    built.group.updateMatrixWorld(true);
    const boxOf = (obj) => new THREE.Box3().setFromObject(obj);
    const bridleBox = boxOf(built.actors.bridle);
    // The head's leafy antlers rise above the back (measured 3.59 m); the walk
    // heights in the crossing test prove the back itself crowns at 2.94 m.
    assert.ok(bridleBox.max.y > 3.3 && bridleBox.max.y < 3.85, `the Bridle stands raised to the deck (top ${bridleBox.max.y.toFixed(2)})`);
    assert.ok(bridleBox.min.x < -3.5 && bridleBox.max.x > 3.2, 'the creature spans the gap between the broken spans');

    const viaduct = built.group.getObjectByName('Broken elevated viaduct');
    assert.ok(viaduct, 'viaduct group exists');
    assert.ok(Math.abs(viaduct.position.y - 1.82) < 0.01, 'the viaduct is raised to meet the Bridle');
    // Direct child boxes: the two masonry slabs define the gap, the thin brass
    // boxes are the parapets. The east span's south parapet must leave the
    // descent stair mouth (x 4.9..7.5) open.
    const slabs = [], rails = [];
    for (const child of viaduct.children) {
      if (!child.isMesh || child.geometry?.type !== 'BoxGeometry') continue;
      const { width, height, depth } = child.geometry.parameters;
      const b = boxOf(child);
      if (width > 10 && Math.abs(height - 0.48) < 0.01) slabs.push(b);
      if (Math.abs(height - 0.88) < 0.01 && Math.abs(depth - 0.13) < 0.01) rails.push({ b, z: child.position.z });
    }
    assert.equal(slabs.length, 2, 'two broken spans');
    slabs.sort((a, b) => a.min.x - b.min.x);
    const gapMin = slabs[0].max.x, gapMax = slabs[1].min.x;
    assert.ok(gapMax - gapMin > 5 && gapMax - gapMin < 7.5, `one clear gap the Bridle fills (${(gapMax - gapMin).toFixed(2)} m)`);
    assert.ok(bridleBox.min.x <= gapMin && bridleBox.max.x >= gapMax, 'the Bridle overlaps both span ends');
    // South parapet pieces are the rails at local z +1.25 (parent y 1.82).
    const south = rails.filter((r) => r.z > 0.5).map((r) => r.b).sort((a, b) => a.min.x - b.min.x);
    assert.ok(south.length >= 3, 'the south parapets are split for the descent mouth');
    const mouthOpen = [5.05, 7.35].every((x) => south.every((b) => x < b.min.x || x > b.max.x));
    assert.equal(mouthOpen, true, 'the east deck parapet opens at the descent stair (x 5.05..7.35 clear)');
    assert.ok(south.some((b) => b.max.x <= 5.05 && b.max.x > 4.5), 'the east span keeps its parapet west of the mouth');

    const railsGroup = built.group.getObjectByName('Bridle descent rails');
    assert.ok(railsGroup, 'descent stair handrails exist');
    assert.equal(railsGroup.userData.noBlocker, true, 'the rails never block the path');
    const sign = built.group.getObjectByName('Living bridge sign');
    assert.ok(sign, 'the LIVING BRIDGE notice stands by the ramp');
    assert.equal(sign.userData.noBlocker, true);
    const nameBoards = [];
    built.group.traverse((o) => { if (o.isGroup && o.name.startsWith('Painted sign:')) nameBoards.push(o.name); });
    assert.deepEqual(nameBoards, ['Painted sign: SAFFRON CANOPY'], 'the district keeps exactly one name board');
  } finally {
    built.update(1.1, 0.016);
    built.dispose();
  }
});

test('living bridge: the canopy shows its own next step while the keeper stands in it', () => {
  const state = createInitialState({ seed: 612, slotId: 'test-canopy-bridge' });
  state.opening = doneOpeningState();
  state.world.unlocked = ['station', 'canopy'];
  state.player.region = 'canopy';
  state.story.III.cursor = 0;
  let leads = activeLeads(state);
  assert.equal(leads.length, 5, 'every thread is still listed');
  assert.equal(leads[0].thread.id, 'III', 'in the canopy the Great Migration leads');
  assert.equal(leads[0].scene.id, 'III1');
  assert.match(leads[0].scene.hint, /living bridge ramp/, 'the hint names the living bridge ramp');
  state.story.III.cursor = 1;
  leads = activeLeads(state);
  assert.equal(leads[0].scene.id, 'III2');
  assert.match(leads[0].scene.hint, /east of the living bridge ramp/);
  // Back in the station the first incomplete thread leads again.
  state.player.region = 'station';
  leads = activeLeads(state);
  assert.equal(leads[0].thread.id, 'I', 'away from the canopy the usual thread order returns');
  // A district with no open scene keeps the plain thread order.
  state.player.region = 'salt';
  assert.deepEqual(activeLeads(state).map((l) => l.thread.id), ['I', 'II', 'III', 'IV', 'V']);
  // The guided opening still overrides everything.
  state.opening = defaultOpeningState();
  state.player.region = 'canopy';
  const openingLead = activeLeads(state);
  assert.equal(openingLead.length, 1);
  assert.match(openingLead[0].scene.id, /\//, 'the opening lead is the First Step card');
});
