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

export function inspectSpotFor(id) {
  return STATION_INSPECT_SPOTS.find((spot) => spot.id === id) || null;
}
