import * as THREE from 'three';
import { buildRegion } from './region-kit.js';
import { createLamp, createTree, createPainterlyMaterials } from './asset-kit.js';
import { inDragonPond } from './world-wilds.js';
import { REGIONS, REGION_ORDER } from '../content/world.js';
import { STATION_LOOP, stationLoopWrap } from '../sim/walk-path.js';

export { STATION_LOOP };

// The authored districts are laid out once in shared world metres. Every group
// remains live at the same time; there is no scene swap or loading screen
// between districts. Connectors are real walkable geometry with matching end
// elevations and physical gates tied to the canonical unlock set.
export const WORLD_LAYOUT = Object.freeze({
  station: { x: 0, z: 0, spawn: { x: -16.6, z: 2.8 } },
  ward: { x: -92, z: -4, spawn: { x: 0, z: 5.4 } },
  canopy: { x: 92, z: -4, spawn: { x: -3.5, z: 6.5 } },
  lungworks: { x: 92, z: 76, spawn: { x: 0, z: 5.5 } },
  salt: { x: 184, z: 30, spawn: { x: 0, z: 5.2 } },
  orchard: { x: 184, z: -54, spawn: { x: -6, z: 5.2 } },
  // The Weather Engine arrives north of the final levers (the old spawn at
  // z 5.4 snapped to z 4.6, where the lever frame and distribution wheel sat
  // between the camera and Purl). z 3.6 keeps the sight line clear.
  engine: { x: 276, z: -12, spawn: { x: 0.45, z: 3.6 } },
  sound: { x: -92, z: 76, spawn: { x: -3, z: 5.0 } },
  northIce: { x: 0, z: -84, spawn: { x: -4, z: 5.0 } },
  southCoast: { x: 276, z: 68, spawn: { x: 0.5, z: 5.2 } },
});

// Local rectangular play areas use the real built decks/terraces. A region may
// have more than one rectangle where its authored plan has a dog-leg.
// The station's platform band runs the full 43 m loop tile (x -19..24) so the
// walk can step off either end and wrap (see STATION_LOOP / stationLoopWrap).
export const REGION_WALK_AREAS = Object.freeze({
  station: [
    { minX: -19.0, maxX: 24.0, minZ: -0.8, maxZ: 6.05 },
    { minX: -19.4, maxX: 18.5, minZ: 5.75, maxZ: 11.5 },
    // The gate through the broken fence gap (real posts stand at x -13.13 and
    // x -10.99 on z 11.88; the gap parameter is x -12.3..-11.15). It joins
    // the terrace (z <= 11.5) to the yard behind (z >= 12.15); every other
    // point on the fence line sits outside all walk rects, so the fence itself
    // stops Purl without a collider.
    { minX: -12.45, maxX: -11.2, minZ: 11.3, maxZ: 12.25 },
    // Keeper's cemetery yard: the stepping-stone path, the headstone row and
    // the cairn. Kept tight so Purl can walk in among the stones but not
    // wander into the empty grass beyond the fence.
    { minX: -16.4, maxX: -10.9, minZ: 12.15, maxZ: 14.45 },
  ],
  ward: [{ minX: -17.4, maxX: 19.0, minZ: 3.05, maxZ: 7.35 }],
  canopy: [{ minX: -17.9, maxX: 19.1, minZ: 3.35, maxZ: 10.3 }],
  lungworks: [{ minX: -17.1, maxX: 17.3, minZ: 3.15, maxZ: 9.25 }],
  salt: [{ minX: -17.7, maxX: 17.2, minZ: 2.45, maxZ: 8.55 }],
  orchard: [{ minX: -17.9, maxX: 18.0, minZ: 1.15, maxZ: 10.65 }],
  engine: [{ minX: -18.3, maxX: 18.6, minZ: 2.85, maxZ: 8.75 }],
  sound: [{ minX: -13.5, maxX: 14.7, minZ: 1.85, maxZ: 6.65 }],
  northIce: [{ minX: -17.4, maxX: 18.55, minZ: 0.25, maxZ: 7.8 }],
  southCoast: [{ minX: -14.4, maxX: 16.0, minZ: -0.15, maxZ: 7.35 }],
});

const CONNECTION_DEFS = [
  {
    id: 'station-ward', a: 'station', b: 'ward', width: 4.8, kind: 'bridge',
    points: [[-15.2, 2.0], [-19.0, 2.0], [-45.0, 2.3], [-73.0, 2.5], [-77.0, 2.5]], label: 'The Ward Viaduct',
  },
  {
    id: 'station-canopy', a: 'station', b: 'canopy', width: 4.8, kind: 'bridge',
    points: [[16.0, 4.5], [20.2, 4.5], [47.0, 2.6], [74.1, 2.5], [78.5, 2.5]], label: 'The Hand-Tow Span',
  },
  {
    id: 'station-northIce', a: 'station', b: 'northIce', width: 4.2, kind: 'bridge',
    points: [[-15.0, 8.0], [-15.0, 11.35], [-15.0, -32.0], [-15.0, -76.3], [-15.0, -80.0]], label: 'The Lantern Ice Road',
  },
  {
    id: 'canopy-lungworks', a: 'canopy', b: 'lungworks', width: 4.4, kind: 'pipe',
    points: [[88.0, 5.2], [88.0, 6.3], [88.0, 44.0], [88.0, 79.15], [88.0, 83.4]], label: 'The Warm Pipe Walk',
  },
  {
    id: 'canopy-orchard', a: 'canopy', b: 'orchard', width: 4.5, kind: 'high',
    points: [[107.0, 2.5], [111.1, 1.5], [139.0, 0.0], [139.0, -48.7], [166.1, -48.7], [170.4, -48.7]], label: 'The High Orchard Path',
  },
  {
    id: 'lungworks-salt', a: 'lungworks', b: 'salt', width: 4.5, kind: 'pipe',
    points: [[105.0, 81.5], [109.3, 81.5], [139.0, 82.0], [139.0, 35.2], [166.3, 35.2], [170.2, 35.2]], label: 'The Salt Stair',
  },
  {
    id: 'salt-engine', a: 'salt', b: 'engine', width: 4.5, kind: 'stone',
    points: [[197.2, 35.2], [201.2, 35.2], [229.0, 35.2], [229.0, -6.5], [257.7, -6.5], [261.5, -6.5]], label: 'The Calibration Stair',
  },
  {
    // The Engine Aqueduct ends on the Weather Engine's north lane (local z 2.8)
    // instead of curling 4.2 m into the deck to local (0, 7.0). That old tail
    // drove the road, its ribbon and its walkable swath through the final-lever
    // plinth and inside the levers anchor circle.
    id: 'orchard-engine', a: 'orchard', b: 'engine', width: 4.5, kind: 'high',
    points: [[198.0, -48.7], [202.0, -48.7], [229.0, -48.7], [229.0, -9.2], [276.0, -9.2]], label: 'The Engine Aqueduct',
  },
  {
    id: 'ward-sound', a: 'ward', b: 'sound', width: 4.7, kind: 'water',
    points: [[-92.0, -0.2], [-92.0, 3.35], [-92.0, 40.0], [-92.0, 77.85], [-92.0, 81.2]], label: 'The Outer Sound Ferry Walk',
  },
  {
    id: 'engine-southCoast', a: 'engine', b: 'southCoast', width: 4.6, kind: 'coast',
    points: [[276.0, -3.25], [276.0, 0.0], [276.0, 32.0], [276.0, 67.85], [276.0, 72.2]], label: 'The Ember Coast Descent',
  },
  {
    id: 'salt-southCoast', a: 'salt', b: 'southCoast', width: 4.4, kind: 'coast',
    points: [[188.0, 36.0], [184.0, 38.55], [230.0, 39.0], [230.0, 70.0], [261.6, 70.0], [265.4, 70.0]], label: 'The Old Shore Path',
  },
];

// A few authored districts place a landmark or interaction just outside the
// main deck. These short internal walks make every anchor physically walkable.
//
// The Saffron Canopy's living bridge is the Bridle creature itself. It lies
// across the gap between the two broken viaduct spans; when the keeper nears
// either end of the gap it bends down flat, and the top of its back becomes
// the crossing (2.20 at the crown, easing to 2.09 at the gap rims). The links
// below follow that bent back from the west span (x -3.45) over the crown to
// the east span (x 3.45); they are visual:false because the creature is the
// floor. There is no stone ramp: the golden path runs clear left and right
// under the bridge, and the crossing is reached by the east descent stair
// (x 6.2) and walked both ways, east to west and west to east. The heights
// are the same from either side, so the bend works in both directions.
export const LOCAL_LINK_DEFS = [
  {
    id: 'canopy-viaduct-west', region: 'canopy', width: 2.0, visual: false,
    points: [[-15.2, -0.9], [-3.45, -0.9]], startHeight: 2.2, endHeight: 2.2, label: 'The living bridge',
  },
  {
    id: 'canopy-bridle-west-rim', region: 'canopy', width: 1.9, visual: false,
    points: [[-3.45, -0.8], [-2.8, -0.8]], startHeight: 2.2, endHeight: 2.152, label: 'The living bridge',
  },
  {
    id: 'canopy-bridle-west-seat', region: 'canopy', width: 1.9, visual: false,
    points: [[-2.8, -0.8], [-2.0, -0.8]], startHeight: 2.152, endHeight: 2.179, label: 'The living bridge',
  },
  {
    id: 'canopy-bridle-west-crown', region: 'canopy', width: 1.9, visual: false,
    points: [[-2.0, -0.8], [-1.2, -0.8]], startHeight: 2.179, endHeight: 2.2, label: 'The living bridge',
  },
  {
    id: 'canopy-bridle-crown', region: 'canopy', width: 1.9, visual: false,
    points: [[-1.2, -0.8], [1.2, -0.8]], startHeight: 2.2, endHeight: 2.2, label: 'The living bridge',
  },
  {
    id: 'canopy-bridle-east-crown', region: 'canopy', width: 1.9, visual: false,
    points: [[1.2, -0.8], [2.0, -0.8]], startHeight: 2.2, endHeight: 2.179, label: 'The living bridge',
  },
  {
    id: 'canopy-bridle-east-seat', region: 'canopy', width: 1.9, visual: false,
    points: [[2.0, -0.8], [2.8, -0.8]], startHeight: 2.179, endHeight: 2.152, label: 'The living bridge',
  },
  {
    id: 'canopy-bridle-east-rim', region: 'canopy', width: 1.9, visual: false,
    points: [[2.8, -0.8], [3.45, -0.8]], startHeight: 2.152, endHeight: 2.2, label: 'The living bridge',
  },
  {
    id: 'canopy-viaduct-east', region: 'canopy', width: 2.0, visual: false,
    points: [[3.45, -0.9], [15.2, -0.9]], startHeight: 2.2, endHeight: 2.2, label: 'East span deck',
  },
  // The way up and back down: a stone stair drops from the east deck at
  // (6.2, -0.5) to the golden path at (6.1, 3.9), so the crossing is a loop
  // and the high walk never dead-ends. The south parapet opens at its mouth
  // (region-kit.js canopyBlock) and brass rails flank the tread.
  {
    id: 'canopy-bridle-east-stair', region: 'canopy', width: 2.4, kind: 'stone',
    points: [[6.2, -0.5], [6.1, 3.9]], startHeight: 2.2, endHeight: 0.25, label: 'Bridle Descent',
  },
  {
    id: 'lungworks-mine-ramp', region: 'lungworks', width: 3.8, kind: 'stone',
    points: [[-8.0, 3.55], [-11.2, 1.6]], startHeight: 0.44, endHeight: 0.82, label: 'Mine Ramp',
  },
  {
    id: 'salt-gallery-stair', region: 'salt', width: 3.4, kind: 'stone',
    points: [[1.5, 2.85], [1.5, -5.65]], startHeight: 0.42, endHeight: 2.12, label: 'Salt Gallery Stair',
  },
];

export const OBSTACLE_DEFS = {
  station: [
    // The bench is an authored rect (OBSTACLE_RECTS) hugging the real seat,
    // backrest and iron armrests: it meets the pillar keep-out to the west
    // with no slit and leaves a ~0.93 m lane to the lantern post at (-3.58,
    // 4.98). The flag is a thin pole on a 0.20 m socket, so its keep-out
    // stays snug enough to walk around on every side.
    ['flag', 0.14], ['cup', 0.38], ['plant', 0.64],
    // Neither the kettle-shelter anchor (in the open doorway) nor the kettle
    // stove anchor (against the open kitchen bay) takes a circle: the
    // authored wall and kitchenBay rects in OBSTACLE_RECTS keep the house
    // solid while the arch stays walkable. The old 1.15 m stove circle left
    // only a 0.25 m slit between the bay and the terrace edge and walled the
    // front of the house off from the west side and the cemetery gate.
    ['greenhouse', 2.0], ['benchTest', 1.15],
    ['mapBoard', 0.72], ['calibration', 0.85], ['ferry', 1.0],
  ],
  ward: [['bell', 0.8], ['tray', 0.85], ['ledge', 1.2], ['liftDial', 1.05], ['stones', 0.6], ['fen', 0.95]],
  // The canopy props along the golden path (prints, fence, winch, report,
  // rill) hug their own feet: the old wide rings (fence 1.35, winch 1.15,
  // rill 1.0) plus the body pad walled the path off, so walking left or
  // right past the living bridge stopped at the first prop. Snug rings keep
  // each prop solid while leaving the path lane open end to end.
  canopy: [['prints', 0.45], ['refuge', 1.1], ['shelter', 1.1], ['fence', 0.35], ['winch', 0.55], ['report', 0.45], ['rill', 0.5]],
  lungworks: [['mine', 1.1], ['vent', 1.15], ['rubbing', 0.65], ['heat', 1.1], ['drum', 0.95], ['table', 1.5], ['assembly', 1.25], ['bypass', 1.05]],
  salt: [['mosaic', 1.45], ['echo', 1.55], ['negative', 1.05], ['bench', 1.35], ['cast', 0.85], ['gallery', 1.05], ['chair', 1.05]],
  orchard: [['casts', 1.55], ['tuner', 1.3], ['bench', 1.55], ['bloom', 0.9], ['stand', 0.78], ['drawers', 1.2], ['sedgespot', 1.05]],
  engine: [['model', 1.55], ['levers', 1.3], ['summit', 1.2], ['gallery', 1.05], ['chair', 1.05], ['lens', 0.75], ['shutter', 0.75], ['oru', 0.9]],
  sound: [['mooring', 1.0], ['feeding', 1.4], ['lead', 0.9], ['panel', 0.8]],
  northIce: [['mast', 1.0], ['lead', 0.85], ['panel', 0.85], ['mooring', 0.95]],
  southCoast: [['rookery', 1.5], ['panel', 1.15], ['tunnel', 1.0], ['mooring', 0.9]],
};

// Body-sized prop footprints (region-local metres). Each is padded by
// OBSTACLE_RADIUS like the circular obstacles, so a seat or post blocks
// exactly its own rectangle instead of a circle around its centre.
const OBSTACLE_RECTS = {
  station: [
    // The four broken-canopy pillar bases (0.96 m square). Their auto-derived
    // shaft colliders were 1.24 m wide with a 0.26 m pad; these hug the base.
    { id: 'canopyPillarW', minX: -16.48, maxX: -15.52, minZ: -0.08, maxZ: 0.88 },
    // The pillar by the bench sits at the true 0.96 m base (x -7.98..-7.02):
    // with the bench rect below, its keep-out overlaps the bench keep-out for
    // the pillar's whole height, so no wedge-shaped slit is left between the
    // two for a held key to walk into.
    { id: 'canopyPillar', minX: -7.98, maxX: -7.02, minZ: 2.12, maxZ: 3.08 },
    { id: 'canopyPillarMid', minX: 3.02, maxX: 3.98, minZ: 1.92, maxZ: 2.88 },
    { id: 'canopyPillarE', minX: 14.52, maxX: 15.48, minZ: 0.52, maxZ: 1.48 },
    // Station bench: the real seat, backrest and iron armrests (world x
    // -6.39..-3.60, z 1.79..3.16). With the 0.36 m body pad this keeps Purl
    // out of the woodwork at the ends too, overlaps the pillar keep-out to
    // the west, and leaves a 0.93 m lane to the lantern post at (-3.58, 4.98).
    { id: 'bench', minX: -6.37, maxX: -3.62, minZ: 1.81, maxZ: 3.14 },
    // Kettle house shell. The front slab (7.6 m) is too wide for the
    // auto-collider pass, and the auto pads (0.26 + body) inflated the back
    // wall into the strip behind the house and pinched it shut against the
    // pressure hatch. These author the real wall footprints (back wall 0.8 m
    // thick at z 6.7..7.5, side walls to z 9.5, front wall 0.2 m thick at
    // z 9.3..9.5 either side of the arched doorway, opening x -7.815..-6.385),
    // so the wall padding is just the body radius and the arch stays walkable.
    { id: 'kettleBackWall', minX: -12.0, maxX: -4.4, minZ: 6.7, maxZ: 7.5 },
    { id: 'kettleSideWallW', minX: -12.0, maxX: -11.2, minZ: 6.7, maxZ: 9.5 },
    { id: 'kettleSideWallE', minX: -5.2, maxX: -4.4, minZ: 6.7, maxZ: 9.5 },
    { id: 'kettleWallW', minX: -12.0, maxX: -7.815, minZ: 9.3, maxZ: 9.5 },
    { id: 'kettleWallE', minX: -6.385, maxX: -4.4, minZ: 9.3, maxZ: 9.5 },
    // Open kitchen bay / stove sill: the one part of the front wall that
    // projects past z 9.5 (x -10.15..-8.85, to z 10.27).
    { id: 'kitchenBay', minX: -10.15, maxX: -8.85, minZ: 9.5, maxZ: 10.27 },
    // Keeper room furniture. The room group is noBlocker set dressing, so
    // only these chunky pieces are solid: the standing area inside the door
    // (x -7.8..-6.3, z 7.9..8.9) stays open, and Purl no longer walks through
    // the stove, bunk, side table or chest.
    { id: 'keeperStove', minX: -10.96, maxX: -10.08, minZ: 7.59, maxZ: 8.21 },
    { id: 'keeperBunk', minX: -9.93, maxX: -8.03, minZ: 7.52, maxZ: 8.16 },
    { id: 'keeperTable', minX: -9.37, maxX: -8.75, minZ: 8.55, maxZ: 8.97 },
    { id: 'keeperChest', minX: -5.95, maxX: -5.33, minZ: 8.07, maxZ: 8.97 },
  ],
  engine: [
    // The final-lever plinth: the iron base under the levers and the large
    // distribution wheel (local x -2.90..1.90, z 5.325..6.675, top 1.12). The
    // 'levers' circle (r 1.3) only covers its middle, so both ends stayed
    // walkable and the keeper could stand waist-deep in the ironwork. The
    // rect hugs the real base; the circle stays for the wheel and lever arms.
    { id: 'leversPlinth', minX: -2.9, maxX: 1.9, minZ: 5.325, maxZ: 6.675 },
  ],
  canopy: [
    // Real footprints (region-local metres) of the solids that stand on the
    // golden path: the boundary fence line (seven posts and the rail along
    // x 0.62..4.8 at z 5.95), the east-span winch and the visitors' book.
    // Each hugs its prop and is padded only by the 0.36 m body radius, so the
    // path can be walked left and right past the living bridge: south of the
    // fence (z <= 5.4) or north of it (z >= 6.5), north of the winch
    // (z >= 5.95) and the book (z >= 4.5), with the open lane at z 6.7..6.9
    // clear from end to end. One entry only: a second `canopy` key would
    // silently replace this list.
    { id: 'canopyFenceLine', minX: 0.55, maxX: 4.85, minZ: 5.82, maxZ: 6.08 },
    { id: 'canopyWinch', minX: 7.45, maxX: 9.95, minZ: 3.33, maxZ: 5.58 },
    { id: 'canopyReport', minX: 10.8, maxX: 13.4, minZ: 3.27, maxZ: 4.13 },
  ],
};

// Thin poles with no region anchor: a small circle keeps them solid without
// the 0.26 m auto-collider pad boxing in the lanes beside them.
const STATION_POST_OBSTACLES = [
  // Hanging-lantern posts (the second one stands by the bench as "the pole").
  { id: 'lampPostW', x: -11.78, z: 4.68, radius: 0.22 },
  { id: 'lampPostBench', x: -3.58, z: 4.98, radius: 0.22 },
  { id: 'lampPostBeds', x: 9.02, z: 6.18, radius: 0.22 },
  { id: 'lampPostE', x: 15.62, z: 3.38, radius: 0.22 },
  // Station clock post (addClock's group is noBlocker; the foot is 0.42 m).
  // It stands forward of the canopy eave at z 4.55 so the full-depth roof
  // no longer hides the dial from the platform camera.
  { id: 'clock', x: -9.9, z: 4.55, radius: 0.36 },
  // Station name sign posts (0.16 m timber on a 0.18 m brass foot). Small
  // circles close the posts without closing the lanes: the left one merges
  // with the bench keep-out, the right one sits in the cup's ring, and 0.55 m
  // of open centre lane stays between the left post and the flag.
  { id: 'signPostW', x: -3.42, z: 2.72, radius: 0.12 },
  { id: 'signPostE', x: 0.22, z: 2.72, radius: 0.12 },
  // Pressure hatch plate (0.56 m radius) and its shallow drawer front
  // (0.68 x 0.48 m). Two snug rings replace the old 1.0 m circle at the
  // drawer anchor, which reached z 6.31 and pinched the strip behind the
  // house shut against the back wall.
  { id: 'hatch', x: -7.2, z: 4.25, radius: 0.62 },
  { id: 'drawer', x: -7.2, z: 4.8, radius: 0.42 },
  // Keeper's stool (a thin-legged round seat; the rest of the keeper room
  // furniture is authored in OBSTACLE_RECTS).
  { id: 'keeperStool', x: -8.4, z: 9.08, radius: 0.2 },
  // Broken fence posts flanking the cemetery gate (x -13.13 and -10.99 on
  // z 11.88): keeps Purl's body clear of both posts as she steps through.
  { id: 'gatePostW', x: -13.13, z: 11.86, radius: 0.11 },
  { id: 'gatePostE', x: -10.99, z: 11.9, radius: 0.11 },
  // Keeper's cemetery: seven headstones, two crosses and the cairn, at the
  // authored sockets around (-13.55, 12.75). Rings match each stone's half
  // width, so Purl cannot walk through them while the stepping stones up to
  // the row and the yard lane along z 12.2..12.6 stay walkable. The fallen
  // lantern and moss cushions are decorative and stay walkable.
  { id: 'stone1', x: -16.15, z: 13.35, radius: 0.23 },
  { id: 'stone2', x: -15.5, z: 13.9, radius: 0.21 },
  { id: 'stone3', x: -14.75, z: 13.25, radius: 0.26 },
  { id: 'stone4', x: -14.0, z: 13.8, radius: 0.2 },
  { id: 'stone5', x: -13.25, z: 13.3, radius: 0.24 },
  { id: 'stone6', x: -12.55, z: 13.85, radius: 0.2 },
  { id: 'stone7', x: -11.85, z: 13.41, radius: 0.23 },
  { id: 'cross1', x: -15.27, z: 13.17, radius: 0.16 },
  { id: 'cross2', x: -12.87, z: 13.57, radius: 0.16 },
  { id: 'cairn', x: -13.75, z: 14.17, radius: 0.33 },
];

const OBSTACLE_RADIUS = 0.36;

// Region-kit groups whose meshes are set dressing or scenery for the auto
// collider: interior furniture, the cemetery stones (explicit rings above) and
// the broken fence. Their own noBlocker flags do the same job; listing the
// names here keeps the walk lanes safe even if a flag is dropped later.
const SKIP_BLOCKER_GROUPS = new Set([
  'Keeper room interior',
  'Keeper cemetery',
  'Broken terrace fence',
]);

// The Saffron Canopy's golden path is its one through-route (the playtest
// note "can't walk right off the ramp or left at all" traced to automatic
// decor colliders on the path itself). No automatic decor blocker is grown
// inside this corridor: anything that should really stop Purl keeps an
// authored keep-out (the anchor circles and the fence rect above).
const DECOR_CLEAR_LANES = Object.freeze([
  { region: 'canopy', minX: -17.8, maxX: 19.0, minZ: 4.6, maxZ: 6.95 },
]);

// Loose leaf meshes (plants, tree crowns, foreground foliage) share the three
// leaf materials from asset-kit; they are never body-height obstacles.
function isLeafMaterial(material) {
  if (!material) return false;
  if (Array.isArray(material)) return material.some(isLeafMaterial);
  return /leaf/i.test(material.name || '');
}
const KIND_COLORS = {
  bridge: ['#8f5544', '#e5b26a'], high: ['#5d4666', '#e6bb70'], pipe: ['#48566d', '#e8b659'],
  stone: ['#6f665c', '#dbc181'], ice: ['#9fb9d3', '#f7db9e'], water: ['#315d72', '#e7b05b'],
  coast: ['#4f655e', '#e7bb73'],
};

function rectContains(rect, x, z, pad = 0) {
  return x >= rect.minX - pad && x <= rect.maxX + pad && z >= rect.minZ - pad && z <= rect.maxZ + pad;
}

// The keeper's cemetery and the fence gap sit on the meadow shelf below the
// terrace, authored at y -0.05 (fence foot, stepping stones, headstones).
// Crossing the terrace's south lip through the gate blends the walk surface
// down across the bank, so Purl steps down onto the grass instead of
// hovering 0.6 m above it, and the camera and target marker follow.
const CEMETERY_GROUND_Y = -0.05;
// z0 is the last walkable terrace row (rect maxZ 11.5 + 0.05 pad); z1 is the
// first walkable yard row (rect minZ 12.15 - 0.05 pad), so the ramp spans
// only the gate itself and the yard sits fully at the lower shelf height.
const CEMETERY_RAMP = Object.freeze({ z0: 11.55, z1: 12.1, yardMinX: -16.6, yardMaxX: -10.7, gateMinX: -12.75, gateMaxX: -11.35 });

function stationGroundHeight(lx, lz, base) {
  if (lz <= CEMETERY_RAMP.z0) return base;
  const inGate = lx >= CEMETERY_RAMP.gateMinX && lx <= CEMETERY_RAMP.gateMaxX && lz <= 12.25;
  const inYard = lx >= CEMETERY_RAMP.yardMinX && lx <= CEMETERY_RAMP.yardMaxX && lz >= CEMETERY_RAMP.z1;
  if (!inGate && !inYard) return base;
  const t = Math.min(1, Math.max(0, (lz - CEMETERY_RAMP.z0) / (CEMETERY_RAMP.z1 - CEMETERY_RAMP.z0)));
  return base + (CEMETERY_GROUND_Y - base) * t;
}

// Weather Engine raised platforms (district-local x/z): the gallery top slab
// and its base, the gallery bridge across the gap, the summit inspection deck
// and the calibration approach stand above the lane. Purl's feet follow their
// tops (the film probes the same floors) so she walks on them instead of
// sinking into them. Numbers mirror engineBlock in render/region-kit.js
// (top = group y + local y + half height).
const ENGINE_PLATFORMS = Object.freeze([
  Object.freeze({ name: 'Far gallery slab', minX: 9.6, maxX: 18.8, minZ: 3.45, maxZ: 6.35, y: 0.895 }),
  Object.freeze({ name: 'Far gallery base', minX: 9.3, maxX: 19.1, minZ: 3.15, maxZ: 6.65, y: 0.79 }),
  Object.freeze({ name: 'Summit platform', minX: 2.4, maxX: 7.6, minZ: 6.1, maxZ: 8.7, y: 0.82 }),
  // The raised gallery bridge: its deck top (group y 0.80 + 0.02) sits level
  // with the summit deck and just above the gallery base, so the crossing
  // reads as one walk between the two raised floors.
  Object.freeze({ name: 'Gallery bridge', minX: 7.6, maxX: 9.3, minZ: 5.325, maxZ: 7.075, y: 0.82 }),
  Object.freeze({ name: 'Calibration approach', minX: -20.9, maxX: -13.7, minZ: 4.0, maxZ: 6.4, y: 0.63 }),
]);

// The timber lane (top 0.42, treads 0.475) runs the length of the deck inside
// the plate; elsewhere on the plate the floor is the plate top itself (0.36).
// Returning the old flat 0.44 everywhere left Purl hovering ~8 cm over the
// plate off the lane. The lane keeps its standing height of 0.44; the plate
// returns its real surface.
const ENGINE_LANE = Object.freeze({ minX: -18.5, maxX: 18.5, minZ: 3.4, maxZ: 7.1, y: 0.44 });
const ENGINE_PLATE_Y = 0.36;

function engineGroundHeight(lx, lz, base) {
  for (const p of ENGINE_PLATFORMS) {
    if (lx >= p.minX && lx <= p.maxX && lz >= p.minZ && lz <= p.maxZ) return p.y;
  }
  if (lx >= ENGINE_LANE.minX && lx <= ENGINE_LANE.maxX && lz >= ENGINE_LANE.minZ && lz <= ENGINE_LANE.maxZ) return ENGINE_LANE.y;
  return ENGINE_PLATE_Y;
}

// The Saffron Canopy's living bridge. The Bridle lies across the gap between
// the two broken viaduct spans (west span ends at local x -3.5, east span
// starts at 3.2; the creature is centred on local x -0.15, z -0.8). At rest
// its back humps up to 2.94; when the keeper comes within reach of either gap
// end it bends down flat until the crown of its back sits at deck height
// (2.20), matching the walk links in LOCAL_LINK_DEFS. The response is
// symmetric in x, so approaching from the west span and from the east span
// bend it the same way, and the crossing can be walked in both directions.
export const CANOPY_BRIDLE = Object.freeze({
  x: WORLD_LAYOUT.canopy.x - 0.15,
  z: WORLD_LAYOUT.canopy.z - 0.8,
  gapWest: WORLD_LAYOUT.canopy.x - 3.5,
  gapEast: WORLD_LAYOUT.canopy.x + 3.2,
  // Along the viaduct: how far from an end of the gap the bend starts and
  // where it is fully down.
  reach: 2.8,
  full: 0.8,
  // Half-depth of the viaduct walk (the deck is 2.5 m deep, the walk strip
  // 1.9 m wide on its centre line).
  halfWidth: 1.35,
});

// How far down the Bridle should be for a keeper standing at world (x, z):
// 1 on the bridge itself or at a gap edge, easing to 0 (resting hump) two
// metres back along the span. 0 anywhere off the viaduct (the golden path
// below stays clear and the creature stays asleep).
export function canopyBridleBendAt(x, z) {
  const lx = x - WORLD_LAYOUT.canopy.x;
  const lz = z - WORLD_LAYOUT.canopy.z;
  if (!Number.isFinite(lx) || !Number.isFinite(lz)) return 0;
  if (Math.abs(z - CANOPY_BRIDLE.z) > CANOPY_BRIDLE.halfWidth) return 0;
  const westEdge = CANOPY_BRIDLE.gapWest - WORLD_LAYOUT.canopy.x;
  const eastEdge = CANOPY_BRIDLE.gapEast - WORLD_LAYOUT.canopy.x;
  // Over the gap (west edge .. east edge) the creature is already down.
  if (lx >= westEdge && lx <= eastEdge) return 1;
  // On a span: distance back from the gap edge, eased from reach to full.
  const d = lx < westEdge ? westEdge - lx : lx - eastEdge;
  if (d >= CANOPY_BRIDLE.reach) return 0;
  const t = Math.min(1, Math.max(0, (CANOPY_BRIDLE.reach - d) / (CANOPY_BRIDLE.reach - CANOPY_BRIDLE.full)));
  return t * t * (3 - 2 * t);
}

function polylineMetrics(points, x, z) {
  let best = Infinity;
  let bestT = 0;
  let bestY = points[0][2] ?? points[0][1] ?? 0;
  let travelled = 0;
  let total = 0;
  const lengths = [];
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    lengths.push(d);
    total += d;
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len2 = dx * dx + dz * dz;
    const u = len2 > 1e-9 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / len2)) : 0;
    const px = a[0] + dx * u, pz = a[1] + dz * u;
    const dist = Math.hypot(x - px, z - pz);
    if (dist < best) {
      best = dist;
      bestT = total > 0 ? (travelled + lengths[i - 1] * u) / total : 0;
      bestY = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * u;
    }
    travelled += lengths[i - 1];
  }
  return { dist: best, t: bestT, y: bestY, length: total };
}

function makeCanvasGroundTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#526154';
  ctx.fillRect(0, 0, size, size);
  let s = 8391;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 320; i++) {
    const x = rnd() * size, y = rnd() * size;
    const w = 28 + rnd() * 96, h = 5 + rnd() * 24;
    ctx.globalAlpha = 0.08 + rnd() * 0.13;
    ctx.fillStyle = ['#32475a', '#7c855f', '#75614c', '#3d645c', '#88745d'][i % 5];
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = i % 3 ? '#201f30' : '#d2c39c';
    ctx.fillRect(rnd() * size, rnd() * size, 1.4, 1.4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePathTexture(kind) {
  const [base, accent] = KIND_COLORS[kind] || KIND_COLORS.stone;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  let seed = 1307 + kind.length * 97;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Interlocking paving / board courses, broken by brush washes.
  ctx.strokeStyle = 'rgba(24, 25, 39, .34)';
  ctx.lineWidth = 3;
  const rowH = kind === 'water' ? 32 : 48;
  for (let y = 0; y <= size; y += rowH) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke();
    const row = Math.round(y / rowH);
    const offset = row % 2 ? 44 : 0;
    for (let x = offset; x <= size; x += 88) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, Math.min(size, y + rowH)); ctx.stroke();
    }
  }
  for (let i = 0; i < 110; i++) {
    ctx.globalAlpha = 0.08 + rnd() * 0.14;
    ctx.strokeStyle = rnd() > 0.55 ? accent : '#f2dfbb';
    ctx.lineWidth = 1 + rnd() * 4;
    const x = rnd() * size, y = rnd() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 18 + rnd() * 70, y + (rnd() - 0.5) * 8);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = i % 3 === 0 ? accent : '#273449';
    ctx.beginPath();
    ctx.ellipse(rnd() * size, rnd() * size, 1 + rnd() * 3, 0.8 + rnd() * 2, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class OpenWorld {
  constructor(scene, state, options = {}) {
    this.scene = scene;
    this.state = state;
    this.quality = options.quality || state?.settings?.quality || 'medium';
    this.root = new THREE.Group();
    this.root.name = 'OpenWorld:authored-valley';
    this.scene.add(this.root);
    this.regions = new Map();
    this.anchorsByRegion = new Map();
    this.anchors = {};
    this.connections = [];
    this.localLinks = [];
    this.obstacles = [];
    this.rectObstacles = [];
    this.decorBlockers = [];
    this.solidRects = [];
    this.activeRegion = state?.player?.region || 'station';
    this.activeConnection = null;
    this.accessSignature = '';
    this.surfaceHeights = {};
    this.safeSpawns = {};
    this.sharedMaterials = createPainterlyMaterials({ seed: 991 });
    this.buildTerrain();
    for (const id of REGION_ORDER) this.buildRegion(id, state);
    this.buildConnections();
    this.buildLocalLinks();
    this.carveConnectorSwaths();
    this.buildObstaclesBounds();
    this.buildStationLoopEcho();
    this.computeSafeSpawns();
    this.updateAccess(state, true);
  }

  // Seamless station loop scenery: the Last Platform tile is 43 m long and is
  // repeated 43 m either side of the seam, so walking off either end keeps the
  // same picture on screen (deck, tracks, canopy, kiosk, arbors, trees, hills).
  // Each echo only keeps the slice of the station that can be seen from the
  // opposite seam: the echo at -43 shows the east end (x >= 5) and the echo at
  // +43 shows the west end (x <= -1). Lights, actors, particles and the moving
  // air are left out; geometry and materials are shared with the real tile.
  buildStationLoopEcho() {
    const station = this.regions.get('station');
    if (!station?.group) return;
    const layout = WORLD_LAYOUT.station;
    const group = new THREE.Group();
    group.name = 'Station loop echoes';
    this.stationEcho = [];
    this.stationEchoEast = null;
    this.stationEchoWest = null;
    const actors = new Set(Object.values(station.actors || {}));
    const SKIP_NAME = /^(Butterfly|Birds?|Glow|Steam|Drifters|Cloud shadow|Station loop echoes)$/i;
    const zoneFor = (shift) => (shift < 0
      ? new THREE.Box3(new THREE.Vector3(5 - layout.x, -4, -26), new THREE.Vector3(48 - layout.x, 18, 20))
      : new THREE.Box3(new THREE.Vector3(-48 - layout.x, -4, -26), new THREE.Vector3(-1 - layout.x, 18, 20)));
    const copyNode = (node, zone, parentCopy) => {
      if (!node || actors.has(node) || node.isLight) return null;
      if (node.name && SKIP_NAME.test(node.name)) return null;
      if (node.userData && (node.userData.kind === 'particles' || node.userData.kind === 'rain' || node.userData.isPurl)) return null;
      const box = new THREE.Box3().setFromObject(node);
      if (box.isEmpty() || !box.intersectsBox(zone)) return null;
      let copy;
      if (node.isInstancedMesh) {
        copy = new THREE.InstancedMesh(node.geometry, node.material, node.count);
        copy.count = node.count;
        copy.instanceMatrix = node.instanceMatrix;
        copy.instanceColor = node.instanceColor;
        copy.frustumCulled = node.frustumCulled;
      } else if (node.isMesh || node.isPoints || node.isLine || node.isSprite) {
        copy = node.clone(false);
      } else {
        copy = new THREE.Group();
      }
      if (!copy) return null;
      copy.name = node.name || '';
      copy.position.copy(node.position);
      copy.quaternion.copy(node.quaternion);
      copy.scale.copy(node.scale);
      // A copied lantern keeps its lamp tag (with the shared glass material
      // and light reference) so the lighting accents give the echo lamps the
      // same halos and pools as the real ones.
      if (node.userData && node.userData.kind === 'lamp') {
        copy.userData.kind = 'lamp';
        copy.userData.glass = node.userData.glass || null;
        copy.userData.light = node.userData.light || null;
      }
      if (copy.isMesh) {
        copy.castShadow = false;      // the real tile already casts these shadows
        copy.receiveShadow = node.receiveShadow;
        copy.visible = node.visible;
        copy.renderOrder = node.renderOrder;
      }
      for (const child of node.children) copyNode(child, zone, copy);
      if (parentCopy) parentCopy.add(copy);
      return copy;
    };
    for (const shift of [-STATION_LOOP.period, STATION_LOOP.period]) {
      const zone = zoneFor(shift);
      const echo = new THREE.Group();
      echo.name = `Station echo ${shift > 0 ? '+' : '-'}${STATION_LOOP.period}`;
      echo.position.set(layout.x + shift, 0, layout.z);
      for (const child of station.group.children) copyNode(child, zone, echo);
      group.add(echo);
      this.stationEcho.push(echo);
      if (shift > 0) this.stationEchoEast = echo;
      else this.stationEchoWest = echo;
    }
    this.root.add(group);
  }

  // Wrap a station move that steps off either end of the 43 m platform tile.
  // The platform band is a closed loop: both ends wrap unconditionally, on the
  // same level, independent of open connector roads (see STATION_LOOP). Roads
  // out of the station are travel-gate / map routes, never walked off an end.
  wrapStationMove(prevX, prevZ, nextX, nextZ, state) {
    const layout = WORLD_LAYOUT.station;
    return stationLoopWrap(prevX, prevZ, nextX, nextZ, {
      layoutX: layout.x,
      layoutZ: layout.z,
      walkable: (x, z) => this.isWalkable(x, z, state),
    });
  }

  buildTerrain() {
    const material = new THREE.MeshStandardMaterial({
      map: makeCanvasGroundTexture(), color: '#a4ad98', roughness: 0.98, metalness: 0,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(560, 330, 1, 1), material);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(92, -0.78, -2);
    ground.receiveShadow = true;
    ground.name = 'Continuous world terrain';
    this.root.add(ground);
    this.ground = ground;
    // Distant hill silhouettes keep the horizon alive between districts.
    const hillMat = new THREE.MeshStandardMaterial({ color: '#263f55', roughness: 1 });
    for (let i = 0; i < 24; i++) {
      const angle = i / 24 * Math.PI * 2;
      const radiusX = 312, radiusZ = 194;
      const h = 13 + (i % 5) * 3.5;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), hillMat);
      hill.scale.set(26 + (i % 3) * 8, h, 18 + (i % 4) * 5);
      hill.position.set(92 + Math.cos(angle) * radiusX, h * 0.26 - 3.5, -2 + Math.sin(angle) * radiusZ);
      this.root.add(hill);
    }
  }

  buildRegion(id, state) {
    const layout = WORLD_LAYOUT[id];
    const region = buildRegion(id, { quality: this.quality, palette: REGIONS[id].palette, walkAreas: REGION_WALK_AREAS[id] });
    region.group.position.set(layout.x, 0, layout.z);
    region.group.updateMatrixWorld(true);
    this.root.add(region.group);
    this.regions.set(id, region);
    this.surfaceHeights[id] = region.surfaceY ?? 0.4;
    const anchors = {};
    const fall = {};
    for (const [anchorId, anchor] of Object.entries(region.anchors || {})) {
      const p = anchor.position || anchor;
      const entry = {
        region: id, anchorId,
        x: layout.x + p.x, y: p.y || 0, z: layout.z + p.z,
        localX: p.x, localZ: p.z,
        label: anchor.label || anchorId, radius: anchor.radius || 2.4,
      };
      anchors[anchorId] = entry;
      this.anchors[`${id}:${anchorId}`] = entry;
    }
    // Some story anchors have no art-kit physical marker; preserve the stable
    // content fallback contract in global coordinates.
    for (const [anchorId, def] of Object.entries(region.anchors || {})) {
      if (anchors[anchorId]) continue;
      const p = def.position || def;
      anchors[anchorId] = {
        region: id, anchorId, x: layout.x + p.x, y: p.y || 0, z: layout.z + p.z,
        localX: p.x, localZ: p.z, label: def.label || anchorId, radius: def.radius || 2.4,
      };
    }
    this.anchorsByRegion.set(id, anchors);
    if (id === 'station') {
      // The region kit supplies the authored static cup and six-handed plant;
      // they are hidden so the live stateful versions can occupy exactly the
      // same sockets without duplicate geometry. The starter beds group stays
      // visible: game-render.js draws the brick slab, rim and brass corner
      // posts, and the region-kit layer adds the planting dressing on top.
      for (const name of ['Signal cup', 'Six-handed rooted plant']) {
        const duplicate = region.group.getObjectByName(name);
        if (duplicate) duplicate.visible = false;
      }
    }
    // A locked district is still physically present at the edge of the same
    // world; it remains dim/quiet until its route opens.
    region.group.userData.id = id;
    region.group.userData.layout = layout;
  }

  buildConnections() {
    const materials = new Map();
    for (const def of CONNECTION_DEFS) {
      const startH = this.surfaceHeights[def.a] ?? 0.4;
      const endH = this.surfaceHeights[def.b] ?? 0.4;
      const points = this.curveConnectionPoints(def.points, startH, endH);
      const graph = {
        ...def,
        points: points.map((p) => [p.x, p.z, p.y]),
        startHeight: startH,
        endHeight: endH,
        open: false,
      };
      const group = new THREE.Group();
      group.name = `Connector:${def.id}`;
      this.root.add(group);
      graph.group = group;
      graph.mesh = this.makeRibbonMesh(graph, materials);
      group.add(graph.mesh);
      graph.centerLine = this.makeCenterLine(graph);
      group.add(graph.centerLine);
      graph.lights = this.makePathLights(graph);
      for (const light of graph.lights) group.add(light);
      graph.columns = this.makeBridgeColumns(graph);
      for (const col of graph.columns) group.add(col);
      graph.trees = this.makeRoadsideTrees(graph);
      for (const tree of graph.trees) group.add(tree);
      graph.snakes = this.makeShadowSnakes(graph);
      group.add(graph.snakes);
      graph.gate = this.makeGate(graph);
      group.add(graph.gate);
      this.connections.push(graph);
    }
  }

  curveConnectionPoints(rawPoints, startH, endH, evenSpacing = false) {
    const dense = [];
    const waypoints = rawPoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(waypoints, false, 'catmullrom', 0.22);
    const length = curve.getLength();
    const segments = Math.max(8, Math.ceil(length / 2.4));
    if (evenSpacing) {
      // Local walk links sample at even arc length: the spline's own parameter
      // bunches near both ends, which turned a ramped link's heights into a
      // near-vertical step at its foot (the Bridle ramp) instead of a climb.
      const spaced = curve.getSpacedPoints(segments);
      for (let i = 0; i <= segments; i++) {
        const p = spaced[i];
        dense.push({ x: p.x, z: p.z, y: startH + (endH - startH) * (i / segments) });
      }
      return dense;
    }
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = curve.getPoint(t);
      dense.push({ x: p.x, z: p.z, y: startH + (endH - startH) * t });
    }
    return dense;
  }

  makeRibbonMesh(conn, cache) {
    const points = conn.points;
    const width = conn.width;
    const topVerts = [];
    const topUvs = [];
    const topIndices = [];
    const sideVerts = [];
    const sideIndices = [];
    const thickness = 0.42;
    const leftTop = [], rightTop = [], leftBot = [], rightBot = [];
    let arc = 0;
    const arcs = [];
    for (let i = 0; i < points.length; i++) {
      if (i > 0) arc += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      arcs.push(arc);
      const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
      const dx = next[0] - prev[0], dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      const [x, z, y] = points[i];
      leftTop.push(new THREE.Vector3(x + nx * width / 2, y, z + nz * width / 2));
      rightTop.push(new THREE.Vector3(x - nx * width / 2, y, z - nz * width / 2));
      leftBot.push(new THREE.Vector3(x + nx * width / 2, y - thickness, z + nz * width / 2));
      rightBot.push(new THREE.Vector3(x - nx * width / 2, y - thickness, z - nz * width / 2));
    }
    for (let i = 0; i < points.length; i++) {
      const l = leftTop[i], r = rightTop[i];
      topVerts.push(l.x, l.y + 0.012, l.z, r.x, r.y + 0.012, r.z);
      topUvs.push(0, arcs[i] / 2.4, width / 2.4, arcs[i] / 2.4);
      if (i < points.length - 1) {
        const a = i * 2, b = (i + 1) * 2;
        topIndices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    };
    const pushSide = (a, b, c, d) => {
      const base = sideVerts.length / 3;
      sideVerts.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
      sideIndices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    for (let i = 0; i < points.length - 1; i++) {
      pushSide(leftTop[i], leftTop[i + 1], leftBot[i + 1], leftBot[i]);
      pushSide(rightTop[i + 1], rightTop[i], rightBot[i], rightBot[i + 1]);
      pushSide(leftBot[i], leftBot[i + 1], rightBot[i + 1], rightBot[i]);
    }
    const [baseColor, edgeColor] = KIND_COLORS[conn.kind] || KIND_COLORS.stone;
    let material = cache.get(`top:${conn.kind}`);
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        map: makePathTexture(conn.kind), color: '#f1e3cb',
        roughness: conn.kind === 'ice' ? 0.33 : 0.84, metalness: conn.kind === 'ice' ? 0.05 : 0.02,
        side: THREE.DoubleSide, emissive: conn.kind === 'pipe' ? '#172235' : '#000000', emissiveIntensity: 0.2,
      });
      cache.set(`top:${conn.kind}`, material);
    }
    let sideMaterial = cache.get(`side:${conn.kind}`);
    if (!sideMaterial) {
      sideMaterial = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide });
      cache.set(`side:${conn.kind}`, sideMaterial);
    }
    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topVerts, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2));
    topGeo.setIndex(topIndices);
    topGeo.computeVertexNormals();
    const sideGeo = new THREE.BufferGeometry();
    sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sideVerts, 3));
    sideGeo.setIndex(sideIndices);
    sideGeo.computeVertexNormals();
    const group = new THREE.Group();
    const top = new THREE.Mesh(topGeo, material);
    top.receiveShadow = true;
    top.castShadow = true;
    const sides = new THREE.Mesh(sideGeo, sideMaterial);
    sides.receiveShadow = true;
    sides.castShadow = true;
    group.add(top, sides);
    group.name = `Walkable ribbon:${conn.id}`;
    return group;
  }

  makeCenterLine(conn) {
    const verts = [];
    const points = conn.points;
    const half = 0.11;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len * half, nz = dx / len * half;
      const aL = [a[0] + nx, a[2] + 0.025, a[1] + nz], aR = [a[0] - nx, a[2] + 0.025, a[1] - nz];
      const bL = [b[0] + nx, b[2] + 0.025, b[1] + nz], bR = [b[0] - nx, b[2] + 0.025, b[1] - nz];
      verts.push(...aL, ...aR, ...bR, ...aL, ...bR, ...bL);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: '#f2dfbb', roughness: 0.55, metalness: 0.12, transparent: true, opacity: 0.72 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    return mesh;
  }

  makePathLights(conn) {
    const lights = [];
    const step = 11.5;
    const total = conn.points.length;
    for (let i = 1; i < total; i++) {
      const a = conn.points[i - 1], b = conn.points[i];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      for (let d = step * 0.55; d < len; d += step) {
        const u = d / len;
        const side = (Math.round((i + d) / step) % 2 === 0 ? 1 : -1);
        const x = a[0] + dx * u + nx * side * (conn.width / 2 + 0.9);
        const z = a[1] + dz * u + nz * side * (conn.width / 2 + 0.9);
        const y = a[2] + (b[2] - a[2]) * u;
        const lamp = createLamp({
          height: 1.55, light: true, intensity: 0.85, distance: 6,
          color: conn.kind === 'ice' ? '#ffd08a' : '#ffd28a', seed: i * 17 + d,
          materials: this.sharedMaterials,
        });
        lamp.scale.setScalar(0.9);
        lamp.position.set(x, y, z);
        lamp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        lights.push(lamp);
      }
    }
    return lights;
  }

  makeBridgeColumns(conn) {
    const columns = [];
    if (!['bridge', 'high', 'pipe'].includes(conn.kind)) return columns;
    const points = conn.points;
    let acc = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (acc + seg < 12) { acc += seg; continue; }
      acc = 0;
      const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, y = (a[2] + b[2]) / 2;
      const h = Math.max(1.0, y - 0.32 + 2.0);
      const mat = new THREE.MeshStandardMaterial({ color: '#514a51', roughness: 0.86 });
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, h, 10), mat);
      col.position.set(x, y - h / 2 - 0.3, z);
      col.castShadow = true; col.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(conn.width * 0.7, 0.22, 0.7), mat);
      cap.position.set(x, y - 0.55, z);
      cap.castShadow = true; cap.receiveShadow = true;
      columns.push(col, cap);
    }
    return columns;
  }

  makeRoadsideTrees(conn) {
    const trees = [];
    const points = conn.points;
    const step = 8.2;
    let serial = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      for (let d = step * 0.42; d < len; d += step * 1.45) {
        if ((serial + i) % 3 === 0) { serial++; continue; }
        const u = d / len;
        const side = serial % 2 === 0 ? 1 : -1;
        const off = conn.width / 2 + 4.8 + (serial % 3) * 0.8;
        const x = a[0] + dx * u + nx * side * off;
        const z = a[1] + dz * u + nz * side * off;
        const y = -0.62;
        const tree = createTree({
          scale: 0.42 + (serial % 4) * 0.055,
          style: serial % 5 === 0 ? 'violet' : serial % 4 === 0 ? 'gold' : 'round',
          seed: 1000 + serial * 11,
          materials: this.sharedMaterials,
        });
        tree.position.set(x, y, z);
        tree.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        trees.push(tree);
        serial++;
      }
    }
    return trees;
  }

  // Closed routes used to show two posts and a red barrier bar with a red lamp
  // across the mouth of the road. On the station those bars lay right beside
  // the spawn and read as stray red beams on the tiles (and their posts stood
  // inside the walkable lane), so a closed route now simply has no road yet:
  // the gate object stays (updateAccess still toggles it) but carries nothing.
  // Shadow snakes: dark soft serpents that slither in the gloom under the
  // raised district bridges (the high orchard path, the warm pipe walk and
  // their kin), weaving in and out of the deck's shadow so a traveller catches
  // them at the edge of sight. Pure mood: no collider, no interaction. Each is
  // a tapering chain of flat dark segments with two pale blinking eyes,
  // animated from the connector loop in update().
  makeShadowSnakes(conn) {
    const group = new THREE.Group();
    group.name = `Shadow snakes:${conn.id}`;
    if (!['high', 'pipe', 'bridge'].includes(conn.kind)) return group;
    const pts = conn.points;
    const cum = [0];
    for (let i = 1; i < pts.length; i += 1) {
      cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    const total = Math.max(0.001, cum[cum.length - 1]);
    const at = (s) => {
      const d = Math.max(0, Math.min(total, s));
      let i = 1;
      while (i < cum.length - 1 && cum[i] < d) i += 1;
      const a = pts[i - 1], b = pts[i];
      const seg = Math.max(0.0001, cum[i] - cum[i - 1]);
      const u = (d - cum[i - 1]) / seg;
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz) || 1;
      return { x: a[0] + dx * u, z: a[1] + dz * u, y: a[2] + (b[2] - a[2]) * u, tx: dx / len, tz: dz / len };
    };
    const hide = new THREE.MeshBasicMaterial({ color: 0x070b14, transparent: true, opacity: 0.78, depthWrite: false });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xd9f58a, transparent: true, opacity: 0.95, depthWrite: false });
    const geo = new THREE.SphereGeometry(0.5, 8, 6);
    const snakes = [];
    const SEGS = 11;
    const count = conn.kind === 'pipe' ? 2 : 3;
    for (let n = 0; n < count; n += 1) {
      const parts = [];
      for (let j = 0; j < SEGS; j += 1) {
        const m = new THREE.Mesh(geo, hide);
        m.renderOrder = 1;
        const taper = 1 - (j / SEGS) * 0.72;
        m.scale.set(0.34 * taper + 0.08, 0.07, 0.54 * taper + 0.1);
        m.userData.baseScale = m.scale.clone();
        group.add(m);
        parts.push(m);
      }
      const eyes = [new THREE.Mesh(geo, eyeMat), new THREE.Mesh(geo, eyeMat)];
      for (const e of eyes) { e.scale.setScalar(0.05); e.renderOrder = 2; group.add(e); }
      snakes.push({
        parts, eyes,
        side: n % 2 === 0 ? 1 : -1,
        start: (n * 0.27 + 0.12) * total,
        speed: (n % 2 === 0 ? 1 : -1) * (0.85 + n * 0.14),
        wig: 0.36 + n * 0.05,
        phase: n * 2.1,
      });
    }
    group.userData.noBlocker = true;
    group.userData.animateSnakes = (time) => {
      // The continuous world terrain lies well below the raised bridge decks
      // (ground.position.y, about -0.78). The snakes used to hang at p.y - 1.25
      // (about -0.85), i.e. just under that ground plane, so the terrain hid
      // them. They now glide just above the ground beneath the deck and weave
      // out past the deck rim (lat reaches beyond conn.width / 2) so a
      // traveller glimpses them from the path and the high camera angle.
      const groundY = (this.ground?.position?.y ?? -0.78) + 0.07;
      for (const sn of snakes) {
        const dir = Math.sign(sn.speed) || 1;
        const head = ((sn.start + time * sn.speed) % total + total) % total;
        for (let j = 0; j < sn.parts.length; j += 1) {
          const s = ((head - j * 0.36 * dir) % total + total) % total;
          const p = at(s);
          const weave = Math.sin(time * 2.4 + j * 0.85 - sn.phase) * sn.wig * Math.min(1, 0.25 + j * 0.22);
          const lat = sn.side * (conn.width * 0.5 + 0.04) + weave;
          const nx = -p.tz, nz = p.tx;
          const m = sn.parts[j];
          const bob = Math.sin(time * 1.9 + j * 0.6 + sn.phase) * 0.05;
          m.position.set(p.x + nx * lat, groundY + bob - 0.02 * j, p.z + nz * lat);
          m.rotation.y = Math.atan2(p.tx, p.tz);
          const pulse = 1 + Math.sin(time * 3.1 - j * 0.5 + sn.phase) * 0.08;
          m.scale.set(m.userData.baseScale.x * pulse, m.userData.baseScale.y, m.userData.baseScale.z);
        }
        const hp = sn.parts[0].position;
        const blink = Math.sin(time * 0.9 + sn.phase) > 0.975 ? 0 : 1;
        const yaw = sn.parts[0].rotation.y;
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        for (let e = 0; e < 2; e += 1) {
          const sideE = e === 0 ? -1 : 1;
          sn.eyes[e].position.set(hp.x + fx * 0.32 - fz * sideE * 0.11, hp.y + 0.03, hp.z + fz * 0.32 + fx * sideE * 0.11);
          sn.eyes[e].scale.setScalar(0.06 * blink);
        }
      }
    };
    return group;
  }

  makeGate(conn) {
    const group = new THREE.Group();
    group.name = `Route gate:${conn.id}`;
    return group;
  }

  buildLocalLinks() {
    for (const def of LOCAL_LINK_DEFS) {
      const layout = WORLD_LAYOUT[def.region];
      const points = this.curveConnectionPoints(
        def.points.map(([x, z]) => [layout.x + x, layout.z + z]),
        def.startHeight, def.endHeight, true,
      );
      const graph = {
        ...def, points: points.map((p) => [p.x, p.z, p.y]),
        startHeight: def.startHeight, endHeight: def.endHeight, open: true, internal: true,
      };
      const group = new THREE.Group();
      group.name = `LocalLink:${def.id}`;
      graph.group = group;
      // Invisible links are walked surfaces the region already draws (the
      // living bridge's back, the broken viaduct deck): no ribbon, no edge line.
      if (def.visual !== false) {
        graph.mesh = this.makeRibbonMesh(graph, new Map());
        group.add(graph.mesh);
        graph.centerLine = this.makeCenterLine(graph);
        group.add(graph.centerLine);
      }
      this.root.add(group);
      this.localLinks.push(graph);
    }
  }

  carveConnectorSwaths() {
    this.root.updateMatrixWorld(true);
    for (const [id, region] of this.regions) {
      const layout = WORLD_LAYOUT[id];
      const playRects = REGION_WALK_AREAS[id];
      const related = this.connections.filter((c) => c.a === id || c.b === id);
      if (!related.length) continue;
      region.group.traverse((o) => {
        if (!o.isMesh) return;
        const box = new THREE.Box3().setFromObject(o);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        // Region-spanning floors, seas and ice sheets are never corridor clutter
        // (the Outer Sound sea plane's centre sits on the ferry-walk swath, and
        // hiding it uncovered the olive world terrain underneath).
        if (size.x > 14 || size.z > 14) return;
        // Authored content on the region's own play surface is never carved:
        // the connector swaths overlap the decks where roads start, and hiding
        // deck furniture there (walls, arches, pillars, beds, the west arbor)
        // made whole buildings disappear or look like floating roofs. Carve
        // only the road corridor outside the decks.
        if (playRects.some((rect) => rectContains(rect, center.x - layout.x, center.z - layout.z, 1.6))) return;
        for (const conn of related) {
          const m = polylineMetrics(conn.points, center.x, center.z);
          if (m.dist <= conn.width / 2) {
            o.visible = false;
            o.userData.openWorldCarved = true;
            break;
          }
        }
      });
    }
  }

  buildObstaclesBounds() {
    for (const [regionId, list] of Object.entries(OBSTACLE_DEFS)) {
      const layout = WORLD_LAYOUT[regionId];
      for (const [anchorId, radius] of list) {
        const anchor = this.anchorsByRegion.get(regionId)?.[anchorId];
        if (!anchor) continue;
        this.obstacles.push({
          region: regionId, anchorId, x: layout.x + anchor.localX, z: layout.z + anchor.localZ, radius,
        });
      }
    }
    const station = WORLD_LAYOUT.station;
    for (const [lx, lz] of [
      [6.91, 3.22], [8.79, 3.22], [6.91, 4.88], [8.79, 4.88],
      [6.91, 6.77], [8.79, 6.77], [6.91, 8.43], [8.79, 8.43],
    ]) {
      this.obstacles.push({
        region: 'station', anchorId: 'plot', x: station.x + lx, z: station.z + lz, radius: 0.62,
      });
    }
    for (const post of STATION_POST_OBSTACLES) {
      this.obstacles.push({
        region: 'station', anchorId: post.id, x: station.x + post.x, z: station.z + post.z, radius: post.radius,
      });
    }
    for (const [regionId, list] of Object.entries(OBSTACLE_RECTS)) {
      const layout = WORLD_LAYOUT[regionId];
      if (!layout) continue;
      for (const r of list) {
        this.rectObstacles.push({
          region: regionId, anchorId: r.id,
          minX: layout.x + r.minX, maxX: layout.x + r.maxX,
          minZ: layout.z + r.minZ, maxZ: layout.z + r.maxZ,
        });
      }
    }
    // Both raised starter beds are solid brick, not only their four square
    // plots: without these rects the plot circles left the bed rim walkable and
    // Purl could stand inside the brickwork.
    this.solidRects.push(
      { region: 'station', minX: 5.68, maxX: 10.02, minZ: 2.12, maxZ: 5.98 },
      { region: 'station', minX: 5.68, maxX: 10.02, minZ: 5.68, maxZ: 9.52 },
    );
    this.buildDecorBlockers();
  }

  solidRectAt(regionId, localX, localZ, pad = 0) {
    const edge = 0.16 + (pad || 0);
    for (const r of this.solidRects) {
      if (r.region !== regionId) continue;
      if (localX >= r.minX - edge && localX <= r.maxX + edge && localZ >= r.minZ - edge && localZ <= r.maxZ + edge) return r;
    }
    return null;
  }

  buildDecorBlockers() {
    const visibleTree = (o, root) => {
      let p = o;
      while (p && p !== root) {
        if (!p.visible) return false;
        p = p.parent;
      }
      return true;
    };
    for (const [id, region] of this.regions) {
      const layout = WORLD_LAYOUT[id];
      const surface = this.surfaceHeights[id] ?? 0.4;
      const anchors = Object.values(this.anchorsByRegion.get(id) || {});
      const playRects = REGION_WALK_AREAS[id];
      region.group.updateMatrixWorld(true);
      region.group.traverse((o) => {
        if (!o.isMesh || !visibleTree(o, region.group)) return;
        // Meshes an author marked noBlocker (or that sit inside a noBlocker
        // group) never become implicit colliders: the clock post, the name
        // sign frame, interior set dressing and out-of-bounds scenery are
        // either walked under, backed by an explicit obstacle, or unreachable.
        // The named groups below are skipped by name as well, so a later edit
        // that drops a noBlocker flag cannot turn the keeper room's furniture,
        // the cemetery or the broken fence into hallway blockers, and loose
        // foliage (leaf meshes and the plant kit's own groups) is never solid:
        // only trunks, stems' pots and real props block.
        let marked = o;
        let foliage = false;
        while (marked && marked !== region.group) {
          if (marked.userData?.noBlocker) return;
          if (SKIP_BLOCKER_GROUPS.has(marked.name)) return;
          if (marked.userData?.kind === 'plant') foliage = true;
          marked = marked.parent;
        }
        if (foliage || isLeafMaterial(o.material)) return;
        // Walkable plates (the drifting ice floes of the Lantern Pack) are
        // floor, not furniture: their raised snow lips must never block the lane.
        let holder = o;
        while (holder.parent && holder.parent !== region.group) holder = holder.parent;
        if (holder !== o && holder.name === 'Moving ice floe') return;
        const box = new THREE.Box3().setFromObject(o);
        const size = box.getSize(new THREE.Vector3());
        // Floors, paving, ground planes and backdrop walls are not body-height blockers.
        if (size.y < 0.3 || box.max.y < surface + 0.28 || box.min.y > surface + 2.2) return;
        if (size.x > 6.5 || size.z > 6.5) return;
        // A mesh that sits wholly inside an authored rect obstacle (the kettle
        // house walls) is already solid; letting the padded auto-collider add
        // a second, fatter box around it would undo the tight rect padding.
        const authored = OBSTACLE_RECTS[id];
        if (authored && authored.some((r) =>
          box.min.x - layout.x >= r.minX - 0.06 && box.max.x - layout.x <= r.maxX + 0.06 &&
          box.min.z - layout.z >= r.minZ - 0.06 && box.max.z - layout.z <= r.maxZ + 0.06)) return;
        const center = box.getCenter(new THREE.Vector3());
        const lx = center.x - layout.x, lz = center.z - layout.z;
        if (!playRects.some((rect) => rectContains(rect, lx, lz, 0.15))) return;
        if (anchors.some((a) => Math.hypot(center.x - a.x, center.z - a.z) < (a.radius || 2) + 0.6)) return;
        // The Saffron Canopy's golden path stays clear of automatic blockers
        // (see DECOR_CLEAR_LANES).
        if (DECOR_CLEAR_LANES.some((l) => l.region === id && lx >= l.minX && lx <= l.maxX && lz >= l.minZ && lz <= l.maxZ)) return;
        const pad = 0.26;
        this.decorBlockers.push({
          region: id,
          minX: Math.max(layout.x + Math.min(...playRects.map((r) => r.minX)), box.min.x - pad),
          maxX: Math.min(layout.x + Math.max(...playRects.map((r) => r.maxX)), box.max.x + pad),
          minZ: Math.max(layout.z + Math.min(...playRects.map((r) => r.minZ)), box.min.z - pad),
          maxZ: Math.min(layout.z + Math.max(...playRects.map((r) => r.maxZ)), box.max.z + pad),
        });
      });
    }
  }

  computeSafeSpawns() {
    const openAll = { world: { unlocked: Object.keys(WORLD_LAYOUT) } };
    for (const [id, layout] of Object.entries(WORLD_LAYOUT)) {
      const desired = { x: layout.x + layout.spawn.x, z: layout.z + layout.spawn.z };
      const rects = REGION_WALK_AREAS[id];
      const candidates = [];
      for (const rect of rects) {
        for (let lx = rect.minX + 0.75; lx <= rect.maxX - 0.75; lx += 0.5) {
          for (let lz = rect.minZ + 0.75; lz <= rect.maxZ - 0.75; lz += 0.5) {
            const x = layout.x + lx, z = layout.z + lz;
            if (!this.isWalkable(x, z, openAll)) continue;
            candidates.push({ x, z, d: Math.hypot(x - desired.x, z - desired.z) });
          }
        }
      }
      candidates.sort((a, b) => a.d - b.d);
      let chosen = candidates[0] || desired;
      // Prefer a reachable spot from which every authored anchor can be
      // approached. The grid is local and small, so this stays deterministic.
      const anchorTargets = Object.values(this.anchorsByRegion.get(id) || {});
      for (const candidate of candidates.slice(0, 80)) {
        const step = 0.5;
        const key = (x, z) => `${Math.round(x / step)},${Math.round(z / step)}`;
        const queue = [[candidate.x, candidate.z]];
        const seen = new Map([[key(candidate.x, candidate.z), [candidate.x, candidate.z]]]);
        let head = 0;
        while (head < queue.length && seen.size < 5000) {
          const [x, z] = queue[head++];
          for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
            const nx = x + dx, nz = z + dz, k = key(nx, nz);
            if (seen.has(k) || !this.isWalkable(nx, nz, openAll)) continue;
            seen.set(k, [nx, nz]);
            queue.push([nx, nz]);
          }
        }
        const points = [...seen.values()];
        const allReachable = anchorTargets.every((a) =>
          points.some(([x, z]) => Math.hypot(x - a.x, z - a.z) <= Math.max(0.9, (a.radius || 2) - 0.05)));
        if (allReachable) { chosen = candidate; break; }
      }
      this.safeSpawns[id] = { x: chosen.x, z: chosen.z };
    }
  }

  updateAccess(state, force = false) {
    if (!state) return;
    const unlocked = state.world?.unlocked || ['station'];
    const sig = unlocked.slice().sort().join('|');
    if (!force && sig === this.accessSignature) return;
    this.accessSignature = sig;
    for (const conn of this.connections) {
      conn.open = unlocked.includes(conn.a) && unlocked.includes(conn.b);
      // Station roads (Ward Viaduct, Hand-Tow Span, Lantern Ice Road) are no
      // longer walked: the platform ends loop on the same level and districts
      // are reached by the travel map / gates. Keep their geometry hidden so
      // the old bridge decks and arches do not draw over the loop platform or
      // its echo at the seams.
      const stationRoad = conn.a === 'station' || conn.b === 'station';
      const showRoad = conn.open && !stationRoad;
      if (conn.gate) conn.gate.visible = !showRoad;
      if (conn.mesh) conn.mesh.visible = showRoad;
      if (conn.centerLine) conn.centerLine.visible = showRoad;
      for (const child of conn.lights || []) child.visible = showRoad;
      for (const child of conn.columns || []) child.visible = showRoad;
      for (const child of conn.trees || []) child.visible = showRoad;
      if (conn.snakes) conn.snakes.visible = showRoad;
      if (conn.group) conn.group.userData.open = conn.open;
    }
    // Both platform ends now wrap unconditionally on the same level, so the
    // loop scenery must stay on at both seams even after the Ward viaduct or
    // Hand-Tow Span is unlocked. Walking those roads is no longer possible;
    // they are travel-map routes, so the echo platform covers the old road
    // ribbon cleanly instead of opening a pop in the loop.
    if (this.stationEchoEast) this.stationEchoEast.visible = true;
    if (this.stationEchoWest) this.stationEchoWest.visible = true;
    for (const [id, region] of this.regions) {
      const open = unlocked.includes(id);
      region.group.visible = true;
      region.group.traverse?.((o) => {
        if (o.isLight) o.intensity = o.userData.baseIntensity ?? (o.userData.baseIntensity = o.intensity);
      });
      region.group.userData.unlocked = open;
    }
  }

  getRegion(id) {
    return this.regions.get(id) || null;
  }

  anchor(regionId, anchorId) {
    return this.anchorsByRegion.get(regionId)?.[anchorId] || null;
  }

  spawn(regionId) {
    const safe = this.safeSpawns[regionId];
    if (safe) return { x: safe.x, z: safe.z, region: regionId, y: this.surfaceHeights[regionId] ?? 0.4 };
    const layout = WORLD_LAYOUT[regionId];
    return {
      x: layout.x + layout.spawn.x,
      z: layout.z + layout.spawn.z,
      region: regionId,
      y: this.surfaceHeights[regionId] ?? 0.4,
    };
  }

  regionAt(x, z) {
    for (const [id, layout] of Object.entries(WORLD_LAYOUT)) {
      const lx = x - layout.x, lz = z - layout.z;
      if (REGION_WALK_AREAS[id].some((rect) => rectContains(rect, lx, lz, 0.12))) return id;
    }
    return null;
  }

  connectionAt(x, z, state) {
    for (const conn of [...this.localLinks, ...this.connections]) {
      if (!conn.internal && !conn.open) continue;
      const m = polylineMetrics(conn.points, x, z);
      if (m.dist <= conn.width / 2 - 0.32) return { conn, metrics: m };
    }
    return null;
  }

  groundHeightAt(x, z) {
    const local = this.localLinkAt(x, z);
    if (local) return local.metrics.y;
    for (const [id, layout] of Object.entries(WORLD_LAYOUT)) {
      const lx = x - layout.x, lz = z - layout.z;
      if (!REGION_WALK_AREAS[id].some((rect) => rectContains(rect, lx, lz, 0.2))) continue;
      const base = this.surfaceHeights[id] ?? 0.4;
      if (id === 'station') return stationGroundHeight(lx, lz, base);
      if (id === 'engine') return engineGroundHeight(lx, lz, base);
      return base;
    }
    const found = this.connectionAt(x, z, this.lastState);
    return found ? found.metrics.y : -0.62;
  }

  localLinkAt(x, z) {
    let best = null;
    let bestNorm = Infinity;
    for (const link of this.localLinks) {
      const m = polylineMetrics(link.points, x, z);
      const reach = link.width / 2 - 0.26;
      if (reach <= 0 || m.dist > reach) continue;
      // Where two walk links overlap (the ramp landing under the Bridle's
      // spine, or one spine segment's round end under the next), the link
      // whose centreline is nearest owns the height: chained heights join
      // smoothly instead of stepping at the first link's end cap.
      const norm = m.dist / reach;
      if (norm < bestNorm) { bestNorm = norm; best = { conn: link, metrics: m }; }
    }
    return best;
  }

  // `pad` (default 0) widens every keep-out by that many metres; the route
  // planner asks for a little extra so a path keeps clear of a prop rim by
  // more than the follower's corner-cutting slack.
  obstacleAt(regionId, localX, localZ, pad = 0) {
    const extra = OBSTACLE_RADIUS + (pad || 0);
    for (const o of this.obstacles) {
      if (o.region !== regionId) continue;
      const dx = localX - (o.x - WORLD_LAYOUT[regionId].x);
      const dz = localZ - (o.z - WORLD_LAYOUT[regionId].z);
      if (dx * dx + dz * dz < (o.radius + extra) ** 2) return o;
    }
    for (const r of this.rectObstacles) {
      if (r.region !== regionId) continue;
      const rx = localX - (r.minX - WORLD_LAYOUT[regionId].x);
      const rz = localZ - (r.minZ - WORLD_LAYOUT[regionId].z);
      const rw = r.maxX - r.minX, rd = r.maxZ - r.minZ;
      if (rx >= -extra && rx <= rw + extra &&
          rz >= -extra && rz <= rd + extra) return r;
    }
    return null;
  }

  decorObstacleAt(regionId, x, z, pad = 0) {
    const extra = OBSTACLE_RADIUS + (pad || 0);
    for (const b of this.decorBlockers) {
      if (b.region !== regionId) continue;
      if (x >= b.minX - extra && x <= b.maxX + extra &&
          z >= b.minZ - extra && z <= b.maxZ + extra) return b;
    }
    return null;
  }

  isWalkable(x, z, state) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    this.lastState = state;
    const unlocked = state?.world?.unlocked || ['station'];
    // The authored connector center swath always owns its approach apron,
    // even where it overlaps a decorative collider at a district entrance.
    // Station connectors are excluded: they are travel-gate / map routes, and
    // their swaths overlap the platform ends and the garden terrace, so letting
    // them through here would walk Purl off the loop tile into Ward or Canopy.
    for (const conn of this.connections) {
      if (!conn.open || conn.a === 'station' || conn.b === 'station') continue;
      const m = polylineMetrics(conn.points, x, z);
      if (m.dist <= conn.width / 2 - 0.38) return true;
    }
    for (const [id, layout] of Object.entries(WORLD_LAYOUT)) {
      const lx = x - layout.x, lz = z - layout.z;
      if (REGION_WALK_AREAS[id].some((rect) => rectContains(rect, lx, lz, 0.05))) {
        if (!unlocked.includes(id)) return false;
        if (this.obstacleAt(id, lx, lz)) return false;
        if (this.decorObstacleAt(id, x, z)) return false;
        if (this.solidRectAt(id, lx, lz)) return false;
        return true;
      }
    }
    const local = this.localLinkAt(x, z);
    if (local) {
      const reg = local.conn.region;
      return unlocked.includes(reg);
    }
    for (const conn of this.connections) {
      if (!conn.open || conn.a === 'station' || conn.b === 'station') continue;
      const m = polylineMetrics(conn.points, x, z);
      if (m.dist <= conn.width / 2 - 0.34) return true;
    }
    return false;
  }

  // Planning view of walkability. The connector-swath rule at the top of
  // isWalkable lets a corridor across a deck override a prop's collider (the
  // approach apron at a district entrance). That is fine for held keys, but a
  // route planner must not treat the sliver of swath inside a prop as open
  // floor: the follower cannot always squeeze into it (a circular prop rim can
  // leave a hairline gap) and wedges against the rim instead of arriving. So
  // for route planning, a point inside a region's walk rect is judged by the
  // deck's own colliders, and the swath rule only applies outside the decks
  // (on the roads themselves).
  isWalkableStrict(x, z, state, pad = 0) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    this.lastState = state;
    const unlocked = state?.world?.unlocked || ['station'];
    for (const [id, layout] of Object.entries(WORLD_LAYOUT)) {
      const lx = x - layout.x, lz = z - layout.z;
      if (REGION_WALK_AREAS[id].some((rect) => rectContains(rect, lx, lz, 0.05))) {
        if (!unlocked.includes(id)) return false;
        if (this.obstacleAt(id, lx, lz, pad)) return false;
        if (this.decorObstacleAt(id, x, z, pad)) return false;
        if (this.solidRectAt(id, lx, lz, pad)) return false;
        return true;
      }
    }
    const local = this.localLinkAt(x, z);
    if (local) {
      const reg = local.conn.region;
      return unlocked.includes(reg);
    }
    for (const conn of this.connections) {
      if (!conn.open || conn.a === 'station' || conn.b === 'station') continue;
      const m = polylineMetrics(conn.points, x, z);
      if (m.dist <= conn.width / 2 - 0.38) return true;
    }
    return false;
  }

  normalizePlayerPosition(state) {
    if (!state?.player) return;
    state.world.unlocked = state.world.unlocked?.length ? state.world.unlocked : ['station'];
    this.updateAccess(state, true);
    let x = state.player.x, z = state.player.z;
    const region = state.player.region;
    // Legacy local saves used coordinates centred at (0,0) for every district.
    const layout = WORLD_LAYOUT[region];
    if (layout && (region !== 'station') && Math.abs(x) < 27 && Math.abs(z) < 20 && !this.isWalkable(x, z, state)) {
      // Treat as a local-coordinate save and lift it onto the district origin.
      x += layout.x; z += layout.z;
    }
    if (!this.isWalkable(x, z, state)) {
      const spawn = this.spawn(region);
      x = spawn.x; z = spawn.z;
    }
    state.player.x = x;
    state.player.z = z;
  }

  nearestConnectionLabel(x, z) {
    for (const conn of [...this.localLinks, ...this.connections]) {
      if (!conn.internal && !conn.open) continue;
      // Station roads are travel gates, not walked corridors: the platform
      // loops at both ends, so the HUD never claims Purl is between districts
      // while she walks the platform band.
      if (conn.a === 'station' || conn.b === 'station') continue;
      const m = polylineMetrics(conn.points, x, z);
      if (m.dist <= conn.width / 2 + 0.1) return conn.label || conn.id;
    }
    return null;
  }

  // True when (x, z) stands in water rather than on a deck, stair or path:
  // the Outer Sound ferry walk (its ribbon is open sea) which Purl wades and
  // swims across, and the dragon pond beside the cemetery. The renderer asks
  // this each frame so Purl's swim stroke blends in on water and out on land.
  waterAt(x, z) {
    for (const conn of [...this.connections, ...this.localLinks]) {
      if (conn.kind !== 'water') continue;
      if (!conn.internal && !conn.open) continue;
      const m = polylineMetrics(conn.points, x, z);
      if (m.dist <= conn.width / 2 - 0.1) return true;
    }
    return inDragonPond(x, z, -0.12);
  }


  update(time, dt, state, activeRegion) {
    this.lastState = state;
    this.updateAccess(state);
    const layout = WORLD_LAYOUT[activeRegion] || WORLD_LAYOUT.station;
    const nearby = new Set([activeRegion]);
    for (const conn of this.connections) {
      if (conn.open && (conn.a === activeRegion || conn.b === activeRegion)) {
        nearby.add(conn.a); nearby.add(conn.b);
      }
    }
    for (const conn of this.connections) {
      const group = conn.group;
      const first = conn.points[0], last = conn.points[conn.points.length - 1];
      const near = Math.min(
        Math.hypot(state.player.x - first[0], state.player.z - first[1]),
        Math.hypot(state.player.x - last[0], state.player.z - last[1]),
      ) < 66;
      group.visible = conn.open ? near : near;
    }
    // The living bridge bends down for the keeper near either end of the gap.
    // region-kit's Bridle actor eases toward this target each frame (0 = the
    // sleeping hump at rest, 1 = flat at deck height: the crossing).
    {
      const canopy = this.regions.get('canopy');
      const bridle = canopy?.actors?.bridle || canopy?.group?.getObjectByName?.('Bridle');
      if (bridle?.userData) {
        bridle.userData.bendTarget = state?.player?.region === 'canopy'
          ? canopyBridleBendAt(state.player.x, state.player.z) : 0;
      }
    }
    for (const [id, region] of this.regions) {
      if (nearby.has(id) || id === activeRegion) region.update(time, dt, state);
    }
    for (const conn of this.connections) {
      if (!conn.group.visible) continue;
      for (const lamp of conn.lights) lamp.userData.animate?.(time + lamp.position.x * 0.02);
      if (conn.snakes?.visible) conn.snakes.userData.animateSnakes?.(time);
    }
  }

  dispose() {
    for (const region of this.regions.values()) region.dispose?.();
    this.regions.clear();
    this.root.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose?.();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
        else o.material?.dispose?.();
      }
    });
    this.scene.remove(this.root);
    this.sharedMaterials?.userData?.dispose?.();
  }
}

export function worldAnchorsForOpenWorld(world) {
  return world.anchors;
}
