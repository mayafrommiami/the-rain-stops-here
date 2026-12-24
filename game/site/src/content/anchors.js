// Fallback anchor contracts. The procedural region kit may move the visual
// markers, but every save, story step and test uses these stable anchor IDs.
const A = (x, z, label, radius = 2.4) => ({ x, z, label, radius });

export const ANCHOR_FALLBACKS = {
  station: {
    flag: A(0, 1.7, 'Red signal flag', 2.2),
    bench: A(-5, 2.1, 'Bench nook', 2.5),
    cup: A(-2.3, 2.25, 'Cracked signal cup', 2.1),
    plant: A(-1.25, 1.75, 'Six-handed plant', 2.2),
    gutter: A(1.15, 0.55, 'Roof gutter', 2.3),
    drawer: A(2.35, 2.85, 'Pressure hatch drawer', 2.2),
    beds: A(5.25, 5.15, 'Starter garden squares', 3.2),
    kettle: A(-11, 6, 'Kettle room', 2.5),
    greenhouse: A(9, 7.15, 'Greenhouse', 2.8),
    shelter: A(-4.5, 2.7, 'Waiting-room shelter', 2.5),
    wardGate: A(-14.2, -0.6, 'Ward lift approach', 2.8),
    canopyGate: A(14.3, -0.5, 'Canopy hand tow', 2.8),
    benchTest: A(-3.25, 3.45, 'Two-contact teaching bench', 2.3),
    kitchenLamp: A(-9.5, 5.1, 'Kitchen lantern', 2.2),
    calibration: A(10.8, 2.1, 'Calibration vane', 2.4),
    mapBoard: A(2.9, 1.85, 'Route board', 2.5),
    ferry: A(15.2, -2.2, 'Borrowed mail skiff', 2.5),
  },
  ward: {
    bell: A(2.5, 2.1, 'Hydraulic call bell', 2.8),
    tray: A(-3.2, 3.2, 'Rope tray and wet sill', 2.7),
    fen: A(5.4, 0.7, 'Fen’s wet landing', 2.4),
    ledge: A(4.2, 2.6, 'Dry ledge with four exits', 2.6),
    ferry: A(14.5, 2.5, 'Ward ferry', 2.6),
    stones: A(8.8, 3.1, 'Counting stones', 2.5),
    liftDial: A(-9.6, 1.4, 'Ward lift dial', 2.7),
  },
  canopy: {
    prints: A(-5.2, 2.7, 'Compressed moss prints', 2.8),
    bridle: A(0.2, -0.6, 'Living canopy bridge', 3.2),
    refuge: A(-8.2, 4.4, 'Canopy refuge', 2.8),
    shelter: A(-8.2, 4.4, 'Canopy refuge', 2.8),
    fence: A(5.8, 1.4, 'Old boundary fence', 2.8),
    winch: A(10.7, -1.8, 'East-span winch model', 2.9),
    report: A(-10.4, 5.5, 'Visitors’ book', 2.5),
    rill: A(7.1, 4.5, 'Rill’s warm pipe', 2.5),
    pipeWalk: A(16.1, -5.2, 'Warm pipe walk', 2.7),
  },
  lungworks: {
    mine: A(7.2, 1.8, 'Pressure-mine seam', 3.0),
    vent: A(1.0, 3.1, 'Three pressure vanes', 2.8),
    rubbing: A(10.2, 4.3, 'Marked inner wall', 2.5),
    heat: A(-5.2, 4.2, 'Warm-pipe bypass', 2.7),
    drum: A(-9.6, 1.8, 'Service-niche survey drum', 2.7),
    table: A(-1.5, -1.0, 'Assembly worktable', 3.0),
    assembly: A(-1.5, -1.0, 'Assembly worktable', 3.0),
    bypass: A(11.3, -4.8, 'Manual pressure bypass', 2.7),
  },
  salt: {
    mosaic: A(-7.3, 2.4, 'Deep-end swimmer mosaic', 3.1),
    echo: A(1.5, -1.2, 'Three echo arches', 3.0),
    negative: A(5.2, 2.8, 'Glass negative and brine shell', 2.7),
    bench: A(-2.1, 4.4, 'Basin edge', 2.5),
    cast: A(8.2, -2.1, 'Mismatched ladder', 2.7),
    gallery: A(12.6, 2.1, 'Salt gallery chair', 2.8),
    chair: A(12.6, 2.1, 'Salt gallery chair', 2.8),
  },
  orchard: {
    casts: A(-7.2, 2.4, 'Archive mouth-cast trays', 2.9),
    tuner: A(-1.8, -1.2, 'Archive spring bench', 2.8),
    bench: A(3.8, 2.7, 'Field pollen bench', 2.7),
    bloom: A(-1.8, 2.2, 'Last Bell stand', 2.8),
    stand: A(-1.8, 2.2, 'Last Bell stand', 2.8),
    drawers: A(8.3, -1.0, 'Spare drawer wall', 2.9),
    sedgespot: A(-7.8, 5.1, 'Sedge’s tray', 2.7),
  },
  engine: {
    model: A(-5.8, 3.0, 'Hydraulic valley model', 2.8),
    levers: A(4.3, -1.6, 'Two far water levers', 3.0),
    summit: A(0.0, 4.8, 'Summit inspection platform', 3.2),
    gallery: A(11.8, 2.0, 'Far gallery rocking chair', 2.8),
    chair: A(11.8, 2.0, 'Far gallery rocking chair', 2.8),
    oru: A(7.1, 4.8, 'Near practice mark', 2.8),
    lens: A(3.6, 4.0, 'Far lens socket', 2.6),
    shutter: A(-9.8, 0.4, 'Pieced side shutter', 2.6),
    invariantApproach: A(-12.6, 4.4, 'Painted rail interval', 2.9),
  },
  sound: {
    mooring: A(-4.5, 3.0, 'Glass skiff mooring', 2.8),
    feeding: A(3.8, -1.2, 'Waking reef feeding fans', 3.0),
    lead: A(8.4, 3.4, 'Jammed outer mooring', 2.8),
    panel: A(0, 0, 'Outer Sound', 3),
  },
  northIce: {
    mast: A(-6.4, 1.8, 'Fixed survey mast', 2.9),
    mooring: A(-6.4, 1.8, 'Fixed survey mast', 2.9),
    lead: A(1.2, -1.5, 'Breathing ice lead', 3.0),
    panel: A(7.4, 2.2, 'Old ice marker', 2.8),
    feeding: A(1.2, -1.5, 'Breathing ice lead', 3.0),
  },
  southCoast: {
    rookery: A(-3.8, 2.5, 'Ember Coast rookery', 3.0),
    panel: A(4.4, -0.8, 'Wind-torn panel', 2.9),
    mooring: A(-3.8, 2.5, 'Ember Coast rookery', 3.0),
    feeding: A(4.4, -0.8, 'Wind-torn panel', 2.9),
    lead: A(1.1, 2.7, 'Slick channel', 3.0),
  },
};

export function anchorsForRegion(region) {
  return ANCHOR_FALLBACKS[region] || {};
}

// Organic Inspect (C) moments around the Last Platform. Each is a landmark
// Purl can look at closely with C (or the Inspect button) for a small finding:
// the spot sits on the prop or ground feature itself, and `radius` is the reach
// from which the Inspect button pulses and C reveals the note. Every spot is
// placed where Purl can actually stand inside its reach (spots on props use a
// reach wider than the collider). Findings are stored once each in
// state.oneShots as 'inspect:<id>'.
export const STATION_INSPECT_SPOTS = Object.freeze([
  Object.freeze({
    id: 'track_seam', x: -14.3, z: -0.45, radius: 2.2,
    label: 'Worn track seam',
    title: 'A warm seam in the rail',
    note: 'Two rails meet a finger-width off true. Warmth rises from the gap, as if a train had only just passed.',
    journal: 'Track seam: the rails sit a finger-width off true and stay warm.',
  }),
  Object.freeze({
    id: 'clock', x: -9.9, z: 4.55, radius: 2.3,
    label: 'The old station clock',
    title: 'The minute hand hesitates',
    note: 'At every hour the minute hand pauses, as if listening for the 18:12 bell before it moves on.',
    journal: 'Station clock: the minute hand hesitates each hour, waiting for 18:12.',
  }),
  Object.freeze({
    id: 'cairn', x: -13.75, z: 14.17, radius: 2.2,
    label: 'Keeper’s cairn',
    title: 'A cairn of pocket stones',
    note: 'Seven small stones, one for each keeper before Purl. The top stone is worn smooth by a thumb.',
    journal: 'Keeper’s cairn: seven pocket stones, one for every keeper before Purl.',
  }),
  Object.freeze({
    id: 'name_sign', x: -1.6, z: 2.72, radius: 2.1,
    label: 'The station name sign',
    title: 'Painted twice, by two hands',
    note: 'THE LAST PLATFORM was repainted over an older name. One letter of the first name still shows through the cream.',
    journal: 'Name sign: THE LAST PLATFORM was painted over an older station name.',
  }),
  Object.freeze({
    id: 'greenhouse_vine', x: 13.8, z: 8.45, radius: 3.5,
    label: 'Greenhouse glass',
    title: 'A leaf that leans to the lamp',
    note: 'One vine inside the glass turns when the kitchen lantern’s shutter clicks, as if listening for an answer.',
    journal: 'Greenhouse: one vine turns toward the kitchen lantern when its shutter clicks.',
  }),
]);

// District Inspect (C) moments: two small findings in each district beyond
// the Last Platform. `x` and `z` are region-local (the same frame as the
// anchors above); `inspectSpotNear` subtracts the region origin before it
// measures the keeper's reach. Each finding is stored once in state.oneShots
// under 'inspect:<id>', exactly like the station spots.
export const DISTRICT_INSPECT_SPOTS = Object.freeze([
  // Drowned Ward
  Object.freeze({
    id: 'ward_skiff', region: 'ward', x: -12.2, z: 3.8, radius: 2.6,
    label: 'The moored skiff',
    title: 'The rope is knotted twice',
    note: 'The painter is knotted twice over and soaked dark. Someone wanted the little boat to stay put overnight.',
    journal: 'Ward skiff: the mooring rope is double-knotted to keep it close.',
  }),
  Object.freeze({
    id: 'ward_table', region: 'ward', x: 11.8, z: 3.25, radius: 3.2,
    label: 'Drowned cafe table',
    title: 'Tea poured for the tide',
    note: 'A cloth is laid, a teapot steams and two chairs lean in. The water has not yet reached the cups.',
    journal: 'Ward cafe: a table is laid for two in the shallows; the tide waits.',
  }),
  // Saffron Canopy
  Object.freeze({
    id: 'canopy_parasol', region: 'canopy', x: -6.4, z: 3.7, radius: 3.4,
    label: 'Giant parasol lily',
    title: 'A flower the size of a table',
    note: 'Its ribs glow at the vein and its heart holds a small light. Close up it hums like a held breath.',
    journal: 'Canopy parasol: a giant violet lily with a lit heart, humming softly.',
  }),
  Object.freeze({
    id: 'canopy_rill', region: 'canopy', x: 7.0, z: 3.7, radius: 2.8,
    label: 'Glowwater rill',
    title: 'A stream that remembers rain',
    note: 'The rill runs bright between lily pads and reed clumps, still glowing from last night’s rain.',
    journal: 'Glowwater rill: a bright thread of stream that keeps last night’s rain.',
  }),
  // Lungworks
  Object.freeze({
    id: 'lungworks_tripod', region: 'lungworks', x: 16.4, z: 3.7, radius: 2.8,
    label: 'Survey tripod',
    title: 'A telescope aimed at the floor',
    note: 'The little brass scope points down through the deck grating instead of up at the cavern roof.',
    journal: 'Lungworks tripod: a brass scope aimed down through the grating.',
  }),
  Object.freeze({
    id: 'lungworks_board', region: 'lungworks', x: 7.9, z: 3.6, radius: 2.4,
    label: 'Chevron hazard board',
    title: 'Fresh paint on old iron',
    note: 'The yellow stripes are repainted every morning. One arrow points somewhere no tunnel goes.',
    journal: 'Hazard board: one fresh yellow chevron points at a blank wall.',
  }),
  // Salt Cathedral
  Object.freeze({
    id: 'salt_mosaic', region: 'salt', x: -11.6, z: 3.3, radius: 2.8,
    label: 'Swimmer mosaic',
    title: 'A swimmer made of small stones',
    note: 'The tesserae trace a swimmer mid-stroke; one azure tile sits where the heart would be.',
    journal: 'Swimmer mosaic: a tiled swimmer with one azure tile where the heart is.',
  }),
  Object.freeze({
    id: 'salt_spire', region: 'salt', x: 15.6, z: 3.4, radius: 2.8,
    label: 'Salt crystal spire',
    title: 'Crystals that grow like tide marks',
    note: 'The spire is banded in fine white layers, one for each flood the basin has quietly survived.',
    journal: 'Salt spire: layered rings record each flood the cathedral has survived.',
  }),
  // Red Orchard
  Object.freeze({
    id: 'orchard_hives', region: 'orchard', x: -14.5, z: 10.2, radius: 2.7,
    label: 'Orchard beehives',
    title: 'Bees who know the lanterns',
    note: 'Three wooden hives stand in a row; by dusk the bees drift home in a slow braid over the clover.',
    journal: 'Apiary: three beehives at the border, their bees running a slow braid home.',
  }),
  Object.freeze({
    id: 'orchard_scarecrow', region: 'orchard', x: -5.9, z: 10.2, radius: 2.8,
    label: 'Keeper scarecrow',
    title: 'A coat with room for the wind',
    note: 'The old keeper’s coat is buttoned onto the frame, and a crow sits patiently on its shoulder.',
    journal: 'Scarecrow: the keeper’s old coat, buttoned up, with a patient crow on watch.',
  }),
  // Weather Engine
  Object.freeze({
    id: 'engine_plaque', region: 'engine', x: -2.4, z: 3.4, radius: 2.4,
    label: 'Weather Engine plaque',
    title: 'The rules painted on a board',
    note: 'Someone lettered the engine’s motto onto weathered board; the last line is newer ink and quieter.',
    journal: 'Engine plaque: a painted motto whose newest line is the quiet one.',
  }),
  Object.freeze({
    id: 'engine_levers', region: 'engine', x: 0.4, z: 6.6, radius: 2.6,
    label: 'Final water levers',
    title: 'One lever has two shadows',
    note: 'The left lever throws a second shadow toward the cloud deck, though the lamps are steady.',
    journal: 'Water levers: the left one throws a second shadow at dusk.',
  }),
  // Outer Sound
  Object.freeze({
    id: 'sound_skiff', region: 'sound', x: -1.0, z: 5.0, radius: 2.8,
    label: 'Three-fan window skiff',
    title: 'A skiff with an upstairs window',
    note: 'The little skiff has a real glass window and three fans rigged on the stern to catch harbour wind.',
    journal: 'Window skiff: a tiny glass cabin and three fans for the harbour wind.',
  }),
  Object.freeze({
    id: 'sound_kelp', region: 'sound', x: -13.0, z: 3.0, radius: 3.2,
    label: 'Giant kelp fronds',
    title: 'Kelp as tall as the jetty posts',
    note: 'The orange fronds stand chest-high out of the cobalt water, swaying in time with the swell.',
    journal: 'Giant kelp: orange fronds at the west edge sway with the swell.',
  }),
  // Lantern Pack (northIce)
  Object.freeze({
    id: 'northIce_camp', region: 'northIce', x: -9.6, z: 7.0, radius: 3.2,
    label: 'Wrecked sled camp',
    title: 'A sledge that got home anyway',
    note: 'The runners are bent, the lantern still glows, and someone left a letter tucked beneath the seat.',
    journal: 'Ice camp: a bent sledge with a warm lantern and a letter under the seat.',
  }),
  Object.freeze({
    id: 'northIce_lead', region: 'northIce', x: 0.5, z: 2.3, radius: 3.0,
    label: 'Breathing ice lead',
    title: 'The lead breathes back',
    note: 'Dark water opens between the floes, and every few breaths a pair of ears surfaces and vanishes again.',
    journal: 'Ice lead: the open water breathes, and ears surface between breaths.',
  }),
  // Ember Coast (southCoast)
  Object.freeze({
    id: 'southCoast_rowboat', region: 'southCoast', x: 2.2, z: 7.0, radius: 2.8,
    label: 'Hauled-up rowboat',
    title: 'A boat kept for the next low tide',
    note: 'Oars stowed and hull patched, it waits above the tide line as if low tide were a train to catch.',
    journal: 'Rowboat: patched and stowed above the tide line, waiting for someone.',
  }),
  Object.freeze({
    id: 'southCoast_cairn', region: 'southCoast', x: 15.2, z: 6.75, radius: 2.8,
    label: 'Ribbon cairn',
    title: 'Ribbons tied for absent fishers',
    note: 'Seven ribbons are knotted round the stones, each a different faded colour, none of them new.',
    journal: 'Cairn: seven faded ribbons tied for fishers who have not come back yet.',
  }),
]);

// Region origins in world metres: a copy of WORLD_LAYOUT in
// render/open-world.js so the pure sim layer can turn the keeper's world
// position into region-local coordinates without importing THREE. A test
// keeps the two tables equal.
export const INSPECT_REGION_ORIGINS = Object.freeze({
  station: Object.freeze({ x: 0, z: 0 }),
  ward: Object.freeze({ x: -92, z: -4 }),
  canopy: Object.freeze({ x: 92, z: -4 }),
  lungworks: Object.freeze({ x: 92, z: 76 }),
  salt: Object.freeze({ x: 184, z: 30 }),
  orchard: Object.freeze({ x: 184, z: -54 }),
  engine: Object.freeze({ x: 276, z: -12 }),
  sound: Object.freeze({ x: -92, z: 76 }),
  northIce: Object.freeze({ x: 0, z: -84 }),
  southCoast: Object.freeze({ x: 276, z: 68 }),
});

export const ALL_INSPECT_SPOTS = Object.freeze([...STATION_INSPECT_SPOTS, ...DISTRICT_INSPECT_SPOTS]);

export function inspectSpotsForRegion(region) {
  if (region === 'station') return STATION_INSPECT_SPOTS;
  return DISTRICT_INSPECT_SPOTS.filter((spot) => spot.region === region);
}

export function inspectSpotFor(id) {
  return ALL_INSPECT_SPOTS.find((spot) => spot.id === id) || null;
}
