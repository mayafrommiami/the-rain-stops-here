// One content registry for play, the journal, film, achievements and tests.
// Stable IDs are the contract; labels may change without moving saved state.

export const GAME_VERSION = '1.0.0';
export const GENERATION_VERSION = 1;
export const FRAME_RATE = 24;
export const FILM_DURATION = 350;
export const FILM_FRAMES = FILM_DURATION * FRAME_RATE;
export const SIGNAL_MINUTE = 18 * 60 + 12;
export const SEASONS = ['Mist', 'Surge', 'Ember', 'Glass'];
export const MODES = {
  hearth: {
    name: 'Hearth', aggression: 0.22, damage: 0.4, drops: 1.45, hunger: 0.45,
    warningLead: 1.7, loss: 0, fatal: false, blurb: 'A patient valley. Predators are curious; storms ask you to move.',
  },
  wanderer: {
    name: 'Wanderer', aggression: 1, damage: 1, drops: 1, hunger: 1,
    warningLead: 1, loss: 0.2, fatal: false, blurb: 'The intended journey. Honest danger, generous recovery and the nearest dry shelter.',
  },
  wild: {
    name: 'Wild', aggression: 1.38, damage: 1.4, drops: 0.8, hunger: 1.35,
    warningLead: 0.9, loss: 0.35, fatal: false, blurb: 'Scarcer shelter, bolder animals and smaller margins. Rescue remains.',
  },
  custom: {
    name: 'Custom', aggression: 1, damage: 1, drops: 1, hunger: 1,
    warningLead: 1, loss: 0.2, fatal: false, blurb: 'Tune risk, time, losses and assists prospectively.',
  },
  oneWay: {
    name: 'One-Way Ticket', aggression: 1.7, damage: 1.8, drops: 0.7, hunger: 1.6,
    warningLead: 1, loss: 0.4, fatal: true, blurb: 'One life. No respawn or rewind. Accessibility and presentation stay open.',
  },
};

export const REGION_ORDER = [
  'station', 'ward', 'canopy', 'lungworks', 'salt', 'orchard', 'engine',
  'sound', 'northIce', 'southCoast',
];

export const REGIONS = {
  station: {
    id: 'station', name: 'The Last Platform', chapter: 1, dayMinutes: 22,
    palette: ['#D99164', '#464262', '#568064', '#B1BEB0', '#FFD286', '#9C392E'],
    tagline: 'Something to come back to',
    blurb: 'A bench, a cup, a broken roof and a red flag facing an empty bank.',
    bounds: { minX: -20, maxX: 22, minZ: -8, maxZ: 11 },
    hub: true,
  },
  ward: {
    id: 'ward', name: 'The Drowned Ward', chapter: 2, dayMinutes: 17,
    palette: ['#61C9C4', '#243854', '#198880', '#91C9C8', '#FCB16C', '#EE5128'],
    tagline: 'An unanswered call',
    blurb: 'Orange curtain above blue water. A bell rings inside.',
    bounds: { minX: -22, maxX: 22, minZ: -10, maxZ: 11 },
  },
  canopy: {
    id: 'canopy', name: 'The Saffron Canopy', chapter: 3, dayMinutes: 14,
    palette: ['#E3CF46', '#532C75', '#A8B632', '#C2AA97', '#FFED91', '#853CA6'],
    tagline: 'The wrong way up',
    blurb: 'A living bridge, a violet underside, and small feet moving under the bark.',
    bounds: { minX: -22, maxX: 22, minZ: -11, maxZ: 11 },
  },
  lungworks: {
    id: 'lungworks', name: 'The Lungworks', chapter: 4, dayMinutes: 18,
    palette: ['#6A559D', '#241E47', '#82994A', '#817294', '#FFDD51', '#F2AE31'],
    tagline: 'The children yearn for the mines',
    blurb: 'Pressure moves through the rock. Three small vanes show when it will exhale.',
    bounds: { minX: -22, maxX: 22, minZ: -11, maxZ: 11 },
  },
  salt: {
    id: 'salt', name: 'The Salt Cathedral', chapter: 5, dayMinutes: 24,
    palette: ['#F7DBCE', '#304766', '#669F99', '#E0C8C6', '#FFF1BE', '#15567A'],
    tagline: 'Measurements for an absent body',
    blurb: 'A dry pool, an impossible ladder, and a swimmer made of fired tiles.',
    bounds: { minX: -22, maxX: 22, minZ: -11, maxZ: 11 },
  },
  orchard: {
    id: 'orchard', name: 'The Red Orchard', chapter: 6, dayMinutes: 12,
    palette: ['#DE5743', '#64263D', '#54B184', '#CA887A', '#FFDB82', '#8EF3C6'],
    tagline: 'A fruit with no future',
    blurb: 'Trees grow downward from trestles. One white bloom waits in the archive.',
    bounds: { minX: -22, maxX: 22, minZ: -11, maxZ: 11 },
  },
  engine: {
    id: 'engine', name: 'The Weather Engine', chapter: 7, dayMinutes: 18,
    palette: ['#394281', '#11152F', '#417E86', '#635F98', '#FFE5A2', '#FF9A27'],
    tagline: 'A storm seen from inside',
    blurb: 'The whole water budget hangs above the valley. Two levers stand too far apart.',
    bounds: { minX: -24, maxX: 24, minZ: -12, maxZ: 12 },
  },
  sound: {
    id: 'sound', name: 'The Outer Sound', chapter: 'frontier', dayMinutes: 18,
    palette: ['#194DA7', '#102950', '#417E86', '#624F56', '#FFDA91', '#F77435'],
    tagline: 'Three orange curtains under a cobalt sea',
    blurb: 'A glass skiff, a drifting mooring, and leaf fish turning as one surface.',
    bounds: { minX: -24, maxX: 24, minZ: -13, maxZ: 13 },
    frontier: true,
  },
  northIce: {
    id: 'northIce', name: 'Lantern Pack', chapter: 'frontier', dayMinutes: 18,
    palette: ['#403978', '#B9BDFA', '#5F7481', '#7C769D', '#FFA465', '#C4ECB8'],
    tagline: 'Where the air will be',
    blurb: 'Violet ice, a fixed survey mast and paired divers watching breathing leads.',
    bounds: { minX: -24, maxX: 24, minZ: -12, maxZ: 12 },
    frontier: true,
  },
  southCoast: {
    id: 'southCoast', name: 'Ember Coast', chapter: 'frontier', dayMinutes: 18,
    palette: ['#182D37', '#B8F4DD', '#417E86', '#735650', '#FFE1A3', '#EC523A'],
    tagline: 'How to bring food home',
    blurb: 'A red-crested colony crosses a slick channel. Two groups wait for a parent to return.',
    bounds: { minX: -24, maxX: 24, minZ: -13, maxZ: 13 },
    frontier: true,
  },
};

export const TOOLS = [
  { id: 'can', name: 'Watering can', glyph: '◒', desc: 'Carry a charge. Water a square or draw an affordable row.' },
  { id: 'hook', name: 'Hook', glyph: '↶', desc: 'Turn a current, lift a lid, or steady a rope.' },
  { id: 'pick', name: 'Pick', glyph: '◆', desc: 'Read a seam and strike its thin side.' },
  { id: 'fork', name: 'Hand fork', glyph: '♧', desc: 'Loosen soil, gather roots and test a growing bed.' },
  { id: 'flag', name: 'Station flag', glyph: '⚑', desc: 'Signal, mark a route, or shelter a path.' },
  { id: 'rod', name: 'Rod', glyph: '╱', desc: 'Reach a far catch, sound a depth or guide a creature.' },
];

// Each plot target is expressed in target game hours. First gifted beans carry
// `gift: true` so either two game hours or four active minutes may ripen them.
export const CROPS = {
  pocket_bean: {
    name: 'Pocket bean', family: 'pulse', targetHours: 10, water: [0.35, 0.72], light: 'sun',
    salt: 0.35, yield: 3, price: 3, seedPrice: 1.5, regrow: 0,
    look: 'Violet hooks turn into yellow spoons.', fixNitrogen: 0.24,
  },
  small_carrot: {
    name: 'Small carrot', family: 'root', targetHours: 18, water: [0.30, 0.60], light: 'sun',
    salt: 0.30, yield: 2, price: 6, seedPrice: 2, regrow: 0,
    look: 'A red feather splits at harvest.',
  },
  glass_tomato: {
    name: 'Glass tomato', family: 'fruit', targetHours: 30, water: [0.50, 0.82], light: 'sun',
    salt: 0.28, yield: 3, price: 6, seedPrice: 2.5, regrow: 2, regrowHours: 14,
    look: 'Green facets turn translucent and catch lamplight.',
  },
  tin_potato: {
    name: 'Tin potato', family: 'root', targetHours: 24, water: [0.32, 0.65], light: 'partial',
    salt: 0.50, yield: 3, price: 5, seedPrice: 2, regrow: 0,
    look: 'Leaves clink softly in a breeze.',
  },
  lantern_pear: {
    name: 'Lantern pear', family: 'fruit', targetHours: 48, water: [0.45, 0.70], light: 'partial',
    salt: 0.35, yield: 2, price: 12, seedPrice: 4, regrow: 1, regrowHours: 22,
    look: 'A floating light rests inside a gauze sac.',
  },
  rain_radish: {
    name: 'Rain radish', family: 'root', targetHours: 12, water: [0.68, 0.95], light: 'sun',
    salt: 0.58, yield: 2, price: 5, seedPrice: 2, regrow: 0,
    look: 'A crisp red root after a shower.',
  },
  loom_reed: {
    name: 'Loom reed', family: 'fiber', targetHours: 20, water: [0.65, 1.00], light: 'partial',
    salt: 0.75, yield: 3, price: 4, seedPrice: 1.5, regrow: 2, regrowHours: 12,
    look: 'A comb of silk makes rope or roof cloth.',
  },
  ink_cap: {
    name: 'Ink cap', family: 'fungus', targetHours: 16, water: [0.60, 0.88], light: 'shade',
    salt: 0.42, yield: 3, price: 5, seedPrice: 2, regrow: 2, regrowHours: 10,
    look: 'Tiny letters are visible under the gills.',
  },
  mirror_cress: {
    name: 'Mirror cress', family: 'leaf', targetHours: 14, water: [0.58, 0.88], light: 'partial',
    salt: 0.80, yield: 3, price: 4, seedPrice: 1.5, regrow: 2, regrowHours: 8,
    look: 'A silver underside catches a moving shadow.',
  },
  bell_pepper: {
    name: 'Bell pepper', family: 'fruit', targetHours: 28, water: [0.35, 0.60], light: 'sun',
    salt: 0.32, yield: 2, price: 8, seedPrice: 3, regrow: 1, regrowHours: 16,
    look: 'Curls tighter beside a heat vent.',
  },
  cloud_cotton: {
    name: 'Cloud cotton', family: 'fiber', targetHours: 36, water: [0.25, 0.53], light: 'sun',
    salt: 0.25, yield: 3, price: 7, seedPrice: 3, regrow: 1, regrowHours: 20,
    look: 'Opens from bottom to top into a quiet white sole.',
  },
  brine_plum: {
    name: 'Brine plum', family: 'fruit', targetHours: 42, water: [0.52, 0.80], light: 'partial',
    salt: 0.95, yield: 2, price: 11, seedPrice: 4, regrow: 1, regrowHours: 22,
    look: 'Blue stones rattle inside the fruit.',
  },
  storm_pea: {
    name: 'Storm pea', family: 'pulse', targetHours: 26, water: [0.45, 0.82], light: 'sun',
    salt: 0.50, yield: 3, price: 7, seedPrice: 3, regrow: 1, regrowHours: 14,
    look: 'A copper spine collects static before the pod opens.',
  },
  lull_moss: {
    name: 'Lull moss', family: 'fungus-bed', targetHours: 22, water: [0.55, 0.90], light: 'shade',
    salt: 0.68, yield: 2, price: 9, seedPrice: 3, regrow: 2, regrowHours: 12,
    look: 'Grows toward a low sound.',
  },
  hinge_blossom: {
    name: 'Hinge blossom', family: 'flower', targetHours: 32, water: [0.33, 0.70], light: 'partial',
    salt: 0.35, yield: 2, price: 10, seedPrice: 4, regrow: 1, regrowHours: 18,
    look: 'Folds on contact and welcomes mirror moths.',
  },
  last_bell: {
    name: 'Last Bell', family: 'archive', targetHours: 24, water: [0.52, 0.74], light: 'shade',
    salt: 0.25, yield: 0, price: 0, seedPrice: 0, regrow: 0,
    look: 'One long white tongue and one jade stamen. Never for sale.',
    story: true,
  },
};

export const RECIPES = {
  warm_broth: {
    name: 'Warm broth', inputs: { pocket_bean: 2 }, hunger: 28,
    effect: 'Close company', desc: 'Double seated recovery while the bowl stays warm.',
  },
  boiler_parcels: {
    name: 'Boiler parcels', inputs: { tin_potato: 1, loom_reed: 1 }, hunger: 42,
    effect: 'Cold insulation', desc: 'Steam wrapped in a soft reed leaf.',
  },
  signal_jam: {
    name: 'Signal jam', inputs: { glass_tomato: 1, bell_pepper: 1 }, hunger: 30,
    effect: 'Luminous trail', desc: 'A bright spoonful leaves a path home.',
  },
  rain_salad: {
    name: 'Rain salad', inputs: { rain_radish: 1, mirror_cress: 1 }, hunger: 25,
    effect: 'Tide sense', desc: 'Shows the next safe water interval before you cross.',
  },
  black_buns: {
    name: 'Black buns', inputs: { ink_cap: 2, small_carrot: 1 }, hunger: 38,
    effect: 'Soft steps', desc: 'A dark crumb that quiets the way you cross gravel.',
  },
  lamp_soup: {
    name: 'Lamp soup', inputs: { lantern_pear: 1, mirror_cress: 1 }, hunger: 27,
    effect: 'Wide halo', desc: 'Makes every lantern near you a little braver.',
  },
  ferry_cakes: {
    name: 'Ferry cakes', inputs: { kelp_or_minnow: 1, tin_potato: 1 }, hunger: 45,
    effect: 'Steady current', desc: 'A flat cake that makes a long crossing easier.',
  },
  sleep_cordial: {
    name: 'Sleep cordial', inputs: { lull_moss: 1, brine_plum: 1 }, hunger: 20,
    effect: 'Exact waking', desc: 'Wake at a chosen hour without losing a minute.',
  },
  popping_cakes: {
    name: 'Popping cakes', inputs: { storm_pea: 1, bell_pepper: 1 }, hunger: 40,
    effect: 'Fracture sight', desc: 'Reveals the thin side of nearby ore.',
  },
  shared_roast: {
    name: 'Shared roast', inputs: { produce: 3, hot_stone: 1 }, hunger: 55,
    effect: 'One table', desc: 'Feeds up to four seats and opens a conversation.',
  },
};

export const BUILDINGS = {
  cistern: { name: 'Cistern', w: 2, d: 2, phase: 2, cost: { brace: 1, filter: 1 }, service: false, desc: 'Stores 48 pours and previews overflow.' },
  kitchen: { name: 'Kitchen', w: 3, d: 3, phase: 2, cost: { brace: 2, glass: 1 }, service: true, desc: 'Batch cooking, shared meals, weather recipes.' },
  nursery: { name: 'Nursery', w: 3, d: 4, phase: 2, cost: { pump: 1, glass: 2 }, service: false, desc: 'Adjusts light and heat separately.' },
  animal_pool: { name: 'Animal pool', w: 3, d: 3, phase: 2, cost: { filter: 2, rope: 1 }, service: false, desc: 'Gives aquatic visitors a safe landing.' },
  guest_loft: { name: 'Guest loft', w: 3, d: 2, phase: 2, cost: { brace: 2, wick: 1 }, service: false, desc: 'Two independent sleeping surfaces.' },
  workshop: { name: 'Workshop', w: 4, d: 3, phase: 2, cost: { brace: 3, lens: 1 }, service: false, desc: 'Builds timed rigs and polishes tools.' },
  ferry_pier: { name: 'Ferry pier', w: 2, d: 4, phase: 3, cost: { rope: 2, brace: 2 }, service: true, desc: 'Extends the low-risk crossing.' },
  raised_bridge: { name: 'Raised bridge', w: 2, d: 5, phase: 3, cost: { brace: 3, rope: 2 }, service: true, desc: 'Keeps a tested route clear for the herd.' },
  school: { name: 'School of repairs', w: 4, d: 4, phase: 3, cost: { glass: 2, brace: 3 }, service: true, desc: 'Trains alternate inspectors.' },
  pavilion: { name: 'Meeting pavilion', w: 4, d: 3, phase: 3, cost: { rope: 4, brace: 1 }, service: true, loan: true, desc: 'Seats a traveling household and qualifies as a public service.' },
  signal_house: { name: 'Signal house', w: 2, d: 3, phase: 3, cost: { pump: 1, lens: 2 }, service: true, desc: 'Inspects the opposite bank and records a pattern.' },
  public_garden: { name: 'Public garden', w: 4, d: 4, phase: 3, cost: { filter: 1, seed: 6 }, service: true, desc: 'Free starter produce and a sheltered pollinator margin.' },
};

export const MATERIALS = {
  rope: { name: 'Rope', recipe: '2 reeds', from: { loom_reed: 2 } },
  brace: { name: 'Milled brace', recipe: '2 scrap + 1 rope', from: { scrap: 2, rope: 1 } },
  glass: { name: 'Glass', recipe: '2 sand + heat', from: { sand: 2 } },
  lens: { name: 'Pressure lens', recipe: 'glass + salt chip', from: { glass: 1, salt_chip: 1 } },
  wick: { name: 'Wick', recipe: '2 fibers', from: { loom_reed: 2 } },
  filter: { name: 'Filter', recipe: 'cress + gravel', from: { mirror_cress: 1, gravel: 1 } },
  pump: { name: 'Spare pump', recipe: '2 braces + lens + filter', from: { brace: 2, lens: 1, filter: 1 } },
};

export const SHOP_MATERIALS = {
  rope: { name: 'Rope', price: 6 },
  brace: { name: 'Milled brace', price: 10 },
  glass: { name: 'Glass pane', price: 14 },
  lens: { name: 'Pressure lens', price: 28 },
  filter: { name: 'Cress filter', price: 12 },
  pump: { name: 'Spare hand pump', price: 34 },
  wick: { name: 'Lantern wick', price: 6 },
  cloth: { name: 'Decorative cloth', price: 18 },
  roof_ornament: { name: 'Roof ornament', price: 55 },
  sand: { name: 'Clean sand', price: 2 },
  salt_chip: { name: 'Salt chip', price: 4 },
  gravel: { name: 'Gravelette', price: 2 },
  scrap: { name: 'Milled scrap', price: 3 },
  clay: { name: 'Fired clay flap', price: 2 },
  hot_stone: { name: 'Warm stone', price: 5 },
  air_bladder: { name: 'Soft air bladder', price: 8 },
};

export const RESIDENTS = {
  ilex: {
    id: 'ilex', name: 'Ilex', role: 'keeper of the warm ledger',
    pronouns: 'they', home: 'station',
    silhouette: 'Squat three-legged ceramic shell, a long winding repair arm and one warm tile.',
    wants: 'A workshop where tools stay where put.',
    fear: 'Being the only one who can repair a crucial machine.',
    likes: 'Hot beans, chalk and apprentice-made things with imperfect joints.',
    lines: [
      'One end, please.',
      'I thought the noise was the roof. Were you here yesterday?',
      'Well. Here today.',
      'I have never had such an excellent useless morning.',
    ],
  },
  fen: {
    id: 'fen', name: 'Fen', role: 'who investigates small absences',
    pronouns: 'they', home: 'ward',
    silhouette: 'Three blue-green kites stitched around a floating round ear with a small lantern.',
    wants: 'Predictable deep water and a dry ledge near a warm household.',
    fear: 'Being enclosed for safety.',
    likes: 'Counting people by their pebbles; a way out on every side.',
    lines: ['Fen counts the gap where someone should be.', 'One black stone waits beside the water.'],
  },
  sedge: {
    id: 'sedge', name: 'Sedge', role: 'nursery mechanic',
    pronouns: 'they', home: 'orchard',
    silhouette: 'Tall wire-thin body, six short forearms, translucent shoulder hood, tray under the chin.',
    wants: 'To keep one drawer of possibility open.',
    fear: 'That care cannot be engineered into permanence.',
    likes: 'Pepper cakes, bad guesses and soil saved from every house.',
    lines: [
      "That'll have to be a very patient spoon.",
      'I kept thinking I had another drawer.',
      "I've done the left side.",
    ],
  },
  spindle: {
    id: 'spindle', name: 'Spindle', role: 'apprentice at a trade that ended',
    pronouns: 'they', home: 'moving',
    silhouette: 'Small courier leaning into every corner, riding a fan of stiff green feathers.',
    wants: 'To deliver an invitation issued before their birth.',
    fear: 'That nobody needs a courier on a railway.',
    likes: 'Cold dumplings, longer routes and a copied key for every door.',
    lines: [
      "That part's been painted over longer than my family's had keys.",
      'Do you want me to go quickly, or do you want the news on the way?',
      'All the photographs have something shiny there.',
    ],
  },
  rill: {
    id: 'rill', name: 'Rill', role: 'forecaster and cook',
    pronouns: 'they', home: 'station-canopy',
    silhouette: 'Three coordinated loaf bodies carrying one striped windsock.',
    wants: 'Weather good enough to hatch a child.',
    fear: 'A perfectly stable season.',
    likes: 'Lemons, river glass and being contradicted with evidence.',
    lines: [
      'If that dough rises before the spoons go in, bring your laundry down.',
      "See how high the shells are stained? That's where the water was when I was small.",
    ],
  },
  oru: {
    id: 'oru', name: 'Oru', role: 'the far listener',
    pronouns: 'it', home: 'far-bank',
    silhouette: 'A mobile colony of light-sensitive filaments that answers shadow with a delayed loop.',
    wants: 'To become a reliable part of another creature’s surroundings.',
    fear: 'Brine between itself and what it has learned.',
    likes: 'Keeping one patch of shade in the same relative place all afternoon.',
    lines: ['The grass moves one breath after the flag.', 'A loop travels out through the water and returns with a pause.'],
  },
  // The Last Evening Company: four guests who only turn up for the finale.
  // Their asks live in content/endgame.js and sim/evening.js.
  brazier: {
    id: 'brazier', name: 'Brazier', role: 'kettle automaton, anxious host',
    pronouns: 'he', home: 'station-kettle',
    silhouette: 'A squat copper kettle on three little legs, a long pipe arm that ends in a lantern, one lid that rattles when he is nervous.',
    wants: 'To pour something warm for everybody at once.',
    fear: 'Being left off the guest list.',
    likes: 'Coal, polished brass and being told the tea is ready.',
    lines: ['I brought the warm one.', 'Is it evening yet? It feels like evening.'],
  },
  sallow: {
    id: 'sallow', name: 'Sallow', role: 'leaf-mantled butler',
    pronouns: 'they', home: 'canopy-report',
    silhouette: 'Tall and thin as a reed, a cloak of layered pale leaves with wisteria hanging from the shoulders, a tray with a teapot held at chin height.',
    wants: 'One proper ceremony, with two cups and no interruptions.',
    fear: 'An evening that happens without being poured.',
    likes: 'Keemun, folded napkins and a fresh page in the visitors’ book.',
    lines: ['An evening without tea is still an evening.', 'Two cups. One is for later.'],
  },
  winds: {
    id: 'winds', name: 'The Loose Winds', role: 'three kites with sticky fingers',
    pronouns: 'they', home: 'sound-mooring',
    silhouette: 'Three small paper-wing kites stitched around a round ear, a luminous bell hanging between them, trailing beads of light.',
    wants: 'Whatever is shiny, for a while, and then to give it back.',
    fear: 'A shelf with nothing on it worth borrowing.',
    likes: 'Glazed washers, ribbons and being chased in good humour.',
    lines: ['We’ll bring the ribbons.', 'It followed us home.'],
  },
  trundle: {
    id: 'trundle', name: 'The Trundle', role: 'three beetle-ball porters, one job',
    pronouns: 'they', home: 'ward-tray',
    silhouette: 'Three round shell-backed porters roped in a row, moss on their shoulders, one striped windsock on a pole above them.',
    wants: 'One trip, signed and paid, and nobody standing in the road.',
    fear: 'A hill with no top and a manifest with no signature.',
    likes: 'Rope, round things and a job that ends before supper.',
    lines: ['Lantern rig, one trip.', 'Up the hill by evening.'],
  },
};

export const SPECIES = {
  sailback: {
    name: 'Sailback', habitat: 'platform and migration path',
    tell: 'Six knees settle in rolling order; a raft of herbs follows its spine.',
    link: 'Pulls invasive trees free and leaves pools where its knees rested.',
  },
  keelback: {
    name: 'Keelback', habitat: 'Drowned Ward',
    tell: 'Three buoyant clicks precede a wake like a submerged roof.',
    link: 'Clears algae from drowned tram roofs.',
  },
  awl: {
    name: 'Velvet awl', habitat: 'Lungworks margin',
    tell: 'Stops breathing, narrows its eyes, scrapes once, then commits.',
    link: 'Hunts tile crabs; a timed knock sends it to investigate elsewhere.',
  },
  crab: {
    name: 'Tile crab', habitat: 'Ward, Salt and rockfaces',
    tell: 'Sidesteps until two shells clang, then freezes beneath its mosaic.',
    link: 'Grooms pressure intakes and steals bright washers.',
  },
  moth: {
    name: 'Mirror moth', habitat: 'Saffron Canopy and Red Orchard',
    tell: 'Two silver heads copy one another; one always waits half a beat late.',
    link: 'Visits hinge blossoms but cannot reach the Last Bell.',
  },
  beetle: {
    name: 'Cuff beetle', habitat: 'platform and kitchen',
    tell: 'A pink ring rolls around an ankle; adults use cloth as sails.',
    link: 'Turns table scraps into fertile casts, unless the colony grows too bold.',
  },
  diver: {
    name: 'Stove diver', habitat: 'rain chains and Ward pools',
    tell: 'Three small flops, a pause, then one enormous jump.',
    link: 'Eats beetles and sleeps under warm kettles.',
  },
  limpet: {
    name: 'Piston limpet', habitat: 'Lungworks vents',
    tell: 'Its feelers fan only while the pipe exhales.',
    link: 'Glazes raw ore while trapped on the intake side of a pressure gate.',
  },
  turnleaf: {
    name: 'Turnleaf', habitat: 'Canopy ceiling',
    tell: 'Two leaves descend on one cord and close like an envelope.',
    link: 'Shakes spores and shelters eggs under reversed leaves.',
  },
  kite: {
    name: 'Milk kite', habitat: 'high canopy',
    tell: 'A translucent throat carries three small bladders like planets.',
    link: 'Skims condensation before rain and traces a thread of fog.',
  },
  snail: {
    name: 'Cartographer snail', habitat: 'frontier paths',
    tell: 'A flat ticket-spool shell carries a slow line of pollen.',
    link: 'Repeats a successful route and draws it across its back.',
  },
  bridle: {
    name: 'Bridle', habitat: 'Canopy crossing',
    tell: 'Every frond lifts before it moves; each false foot taps once.',
    link: 'May consent to become a bridge across a canopy gap.',
  },
};

export const STORY_THREADS = {
  I: {
    id: 'I', name: 'The Stationkeeper', color: '#b95a3f',
    scenes: [
      { id: 'I1', title: 'The salute', region: 'station', anchor: 'flag', hint: 'Be on the platform when the clock reaches 18:12. Raise, observe or decline.' },
      { id: 'I2', title: 'Something my hands know', region: 'ward', anchor: 'liftDial', hint: 'Heat the kettle, then align the three marks on the Ward lift; let the free hand find the pin.' },
      { id: 'I3', title: 'Two sets of feet', region: 'station', anchor: 'benchTest', hint: 'Bring a salt-negative or mine rubbing to the station teaching bench; then try a delayed return.' },
      { id: 'I4', title: 'The closed gate', region: 'station', anchor: 'drawer', hint: 'Open the diagram drawer revealed by I3 and line up the cast with the gate drawing.' },
      { id: 'I5', title: 'Inspection', region: 'engine', anchor: 'summit', hint: 'Bring a public service and four other threads to the Weather Engine summit.' },
    ],
  },
  II: {
    id: 'II', name: 'The Empty Houses', color: '#2a8c8b',
    scenes: [
      { id: 'II1', title: 'A telephone below water', region: 'ward', anchor: 'bell', hint: 'Find the ringing hydraulic box in the Drowned Ward and answer its three impacts.' },
      { id: 'II2', title: 'The room with four doors', region: 'ward', anchor: 'ledge', hint: 'Prepare a landing Fen can enter and leave freely.' },
      { id: 'II3', title: 'The count', region: 'ward', anchor: 'stones', hint: 'Watch Fen count the crossing pebbles and decide what to do with the stone left for you.' },
      { id: 'II4', title: 'Three bowls too many', region: 'station', anchor: 'shelter', hint: 'After Home, host a roof supper or ferry picnic and choose what survives the storm.' },
      { id: 'II5', title: 'Who gets a key', region: 'lungworks', anchor: 'table', hint: 'Recover the survey drum and set the right of entry at the assembly table.' },
    ],
  },
  III: {
    id: 'III', name: 'The Great Migration', color: '#caa53c',
    scenes: [
      { id: 'III1', title: 'A hill walks away', region: 'canopy', anchor: 'prints', hint: 'Match the footprints in compressed moss to a leaf tracing of the Bridle.' },
      { id: 'III2', title: 'The wrong fence', region: 'canopy', anchor: 'fence', hint: 'Test a way past the old boundary fence without hurting the parents.' },
      { id: 'III3', title: 'The east span', region: 'canopy', anchor: 'winch', hint: 'Use the model and winch to test one migration plan before the front.' },
      { id: 'III4', title: 'The procession', region: 'canopy', anchor: 'shelter', hint: 'Wait under the canopy refuge for the announced crossing.' },
      { id: 'III5', title: "The visitors' book", region: 'canopy', anchor: 'report', hint: 'Count the crossing and leave the drawn map with its real footprints and spaces.' },
    ],
  },
  IV: {
    id: 'IV', name: 'The Seed Archive', color: '#cb5e7d',
    scenes: [
      { id: 'IV1', title: 'A library arranged by mouths', region: 'orchard', anchor: 'casts', hint: 'Fit the three feeding casts and recover the intact Last Bell bulb.' },
      { id: 'IV2', title: 'A better spring', region: 'orchard', anchor: 'tuner', hint: 'Set the damper, filtered water and dark shutter; tune the pump, then rest through its 24-hour interval.' },
      { id: 'IV3', title: 'Three good ideas', region: 'orchard', anchor: 'bench', hint: 'Try any two of brush, living moth and preserved slide at the field bench.' },
      { id: 'IV4', title: 'The spare drawer', region: 'orchard', anchor: 'drawers', hint: 'Open the archive drawers that seem to have no end.' },
      { id: 'IV5', title: 'An ordinary morning', region: 'orchard', anchor: 'stand', hint: 'Decide how to care for the living Last Bell, its record, or the garden around it.' },
    ],
  },
  V: {
    id: 'V', name: 'The Last Departure', color: '#5f66a8',
    scenes: [
      { id: 'V1', title: 'The light is late', region: 'station', anchor: 'kitchenLamp', hint: 'Compare the kitchen lantern with the far bank, opening and closing the pieced shutter.' },
      { id: 'V2', title: 'Return postage', region: 'station', anchor: 'calibration', hint: 'Align the brass aperture with both rail gauges, then carry the vane into the Invariant.' },
      { id: 'V3', title: 'A place in the shade', region: 'engine', anchor: 'oru', hint: 'After calibration, teach Oru a pattern by repeating it three times, or choose to watch quietly.' },
      { id: 'V4', title: 'A chair across the river', region: 'engine', anchor: 'chair', hint: 'Reach the far gallery, set the envelope down and choose how the aperture will operate.' },
      { id: 'V5', title: 'The line is yours', region: 'engine', anchor: 'summit', hint: 'Complete the other four threads, then decide what happens on the last evening.' },
    ],
  },
};

export const OPTIONAL_QUESTS = {
  sound: {
    name: 'Three orange curtains', region: 'sound', steps: ['Stand at the glass mooring', 'Observe the feeding fans', 'Choose to protect the kelp or shelter juveniles'],
    reward: 'Ribbon broth or a glass casting of a tiny fin; first-sighting record persists.',
  },
  northIce: {
    name: 'Where the air will be', region: 'northIce', steps: ['Read the moving ice from the fixed mast', 'Swing the old marker clear of the lead', 'Guide the paired divers to a safe opening'],
    reward: 'The pair returns past the fixed mast and breathes at a distance.',
  },
  southCoast: {
    name: 'How to bring food home', region: 'southCoast', steps: ['Stand outside the rookery', 'Turn the wind-torn panel or open the low tunnel', 'Watch a returning parent find its chick by call'],
    reward: 'The empty path between two groups slowly fills.',
  },
};

export const SMALL_STORIES = [
  { id: 'pin_repair', name: 'A repair the size of a pin', place: 'Home', line: 'Plug the hole in the table or set a cup under it and turn the drop into a game.', action: 'Fit a pin-sized wooden plug', result: 'A cup catches one bright drop, then a second. Ilex brings a smaller spoon.' },
  { id: 'beetle_breakfast', name: 'Three breakfasts', place: 'Home', line: 'Follow the first pancake to a line of beetles waiting in the gutter.', action: 'Set a little griddle outside', result: 'The cuff beetles carry their breakfast away in a patient procession.' },
  { id: 'sleepless', name: 'Sleepless', place: 'Home', line: 'A loose bolt on the roof clicks when the wind moves it.', action: 'Fit an adjustable clicking leaf', result: 'Fen pushes the leaf back and forth until the rhythm nearly matches sleep.' },
  { id: 'eel_theater', name: 'A theater for eels', place: 'Water', line: 'One white cinema screen still catches whatever light the shutters send.', action: 'Project a play on the old screen', result: 'Silver spectators gather at intermission and stay for the second showing.' },
  { id: 'coat_check', name: 'The coat check', place: 'Water', line: 'Numbered weights hang above the water, waiting for pots that drifted away.', action: 'Match the scratches to a floating pot', result: 'Old lentils have germinated inside. Spindle says the fee is paid for good behaviour.' },
  { id: 'songs_rent', name: 'Rent paid in songs', place: 'Water', line: 'A hollow mast sings when the tide finds its holes.', action: 'Drill one new side hole', result: 'A small diver plays the new note. The old note answers from the empty household.' },
  { id: 'second_moon', name: 'The second moon', place: 'Field', line: 'A shimmering globe follows the lantern. It is a moth’s empty moulting sac.', action: 'Carry the empty silk home', result: 'The sac becomes a pale shade over the kitchen dish.' },
  { id: 'yesterday', name: 'An animal called Yesterday', place: 'Field', line: 'A pollen-marked mapmaker retraces the longest walk of the day before.', action: 'Plant three route markers', result: 'It tests the markers, then draws the new spring across its back.' },
  { id: 'six_boots', name: 'Six good boots', place: 'Field', line: 'Six hollow boot shells wait at the seam for a tunnelling animal.', action: 'Fit the shells at the tunnel mouth', result: 'The next mine shift begins at a gentler rhythm.' },
  { id: 'lifeguard', name: 'Lifeguard', place: 'Late', line: 'An empty seat overlooks the dry Salt pool.', action: 'Lower the tall seat for visitors', result: 'Rill takes up the watch with one dish of water and one very small swimmer.' },
  { id: 'guest_book', name: 'The guest book', place: 'Late', line: 'Travellers press their prints into soft pages of clay.', action: 'Press your own print', result: 'A later visitor leaves a careful blank space beside your mark.' },
  { id: 'unnamed_fruit', name: 'A thing without a name', place: 'Late', line: 'Sedge offers a fruit grown from a seed caught in a tile joint.', action: 'Taste it and give it a private name', result: 'You write a local nickname in the journal only. You can give it another name next year.' },
];

export const FILM_SLOTS = [
  { id: 'F00', start: 0, end: 6, act: 'cold-seam', title: 'The red seam' },
  { id: 'F01', start: 6, end: 12, act: 'bench-hand', title: 'A hand beside the pole' },
  { id: 'F02', start: 12, end: 20, act: 'first-salute', title: 'The empty third' },
  { id: 'F03', start: 20, end: 25, act: 'eyes-rain', title: 'Where an answer might be' },
  { id: 'F04', start: 25, end: 28, act: 'title', title: 'THE RAIN STOPS HERE' },
  { id: 'F05', start: 28, end: 38, act: 'first-water', title: 'The first leaf opens' },
  { id: 'F06', start: 38, end: 49, act: 'pipe-weight', title: 'One end, please' },
  { id: 'F07', start: 49, end: 60, act: 'kettle-bowl', title: 'Here today' },
  { id: 'F08', start: 60, end: 69, act: 'bell-room', title: 'The room below the bell' },
  { id: 'F09', start: 69, end: 79, act: 'fen-stone', title: 'One stone stays' },
  { id: 'F10', start: 79, end: 90, act: 'home-accrues', title: 'What grew while waiting' },
  { id: 'F11', start: 90, end: 100, act: 'herd-prints', title: 'A hill walks away' },
  { id: 'F12', start: 100, end: 112, act: 'girder', title: 'The path and the lever' },
  { id: 'F13', start: 112, end: 122, act: 'migration-work', title: 'What the player built' },
  { id: 'F14', start: 122, end: 132, act: 'procession', title: 'The procession' },
  { id: 'F15', start: 132, end: 143, act: 'flower-cutaway', title: 'Two forms that fit' },
  { id: 'F16', start: 143, end: 155, act: 'flower-tests', title: 'An honest failure' },
  { id: 'F17', start: 155, end: 166, act: 'drawers', title: 'The spare drawer' },
  { id: 'F18', start: 166, end: 176, act: 'last-bell', title: 'An ordinary morning' },
  { id: 'F19', start: 176, end: 188, act: 'invariant-bird', title: 'The Invariant: the bird' },
  { id: 'F20', start: 188, end: 199, act: 'invariant-laugh', title: 'The Invariant: the laugh' },
  { id: 'F21', start: 199, end: 210, act: 'two-contact', title: 'A reply can come too soon' },
  { id: 'F22', start: 210, end: 221, act: 'far-shape', title: 'The far side' },
  { id: 'F23', start: 221, end: 233, act: 'water-model', title: 'The water budget' },
  { id: 'F24', start: 233, end: 245, act: 'levers', title: 'Two levers, one choice' },
  { id: 'F25', start: 245, end: 257, act: 'wave', title: 'A traveling wave' },
  { id: 'F26', start: 257, end: 268, act: 'wide-route', title: 'No answer yet' },
  { id: 'F27', start: 268, end: 280, act: 'last-light', title: 'The clock will reach 6:12' },
  { id: 'F28', start: 280, end: 290, act: 'last-gesture', title: 'Raise, pass or rest' },
  { id: 'F29', start: 290, end: 301, act: 'reply', title: 'A full breath' },
  { id: 'F30', start: 301, end: 311, act: 'latch', title: 'The pole lowers' },
  { id: 'F31', start: 311, end: 320, act: 'home', title: 'What remains' },
  { id: 'F32', start: 320, end: 326, act: 'credit', title: 'Credit' },
  { id: 'F33', start: 326, end: 331, act: 'maker', title: 'Game and maker credit' },
  { id: 'F34', start: 331, end: 335, act: 'subtitle', title: 'Unique subtitle and ticket impression' },
  { id: 'F35', start: 335, end: 350, act: 'coda', title: 'Coda' },
];

export const VOICE_CUES = {
  pipe_request: {
    id: 'pipe_request', speaker: 'Ilex', event: 'I3.pipe.request', line: 'One end, please.',
    start: 40, end: 42, frames: [960, 1008], action: 'carry_pipe', maxFrames: 48,
  },
  here_today: {
    id: 'here_today', speaker: 'Ilex', event: 'I7.kettle.today', line: 'Well. Here today.',
    start: 55, end: 57.5, frames: [1320, 1380], action: 'bowl_repair', maxFrames: 60,
  },
  shells: {
    id: 'shells', speaker: 'Rill', event: 'III1.shells', line: "See how high the shells are stained? That's where the water was when I was small.",
    start: 92, end: 99.5, frames: [2208, 2388], action: 'match_footprints', maxFrames: 180,
  },
  drawer: {
    id: 'drawer', speaker: 'Sedge', event: 'IV4.drawer', line: 'I kept thinking I had another drawer.',
    start: 159, end: 163.5, frames: [3816, 3924], action: 'open_drawers', maxFrames: 108,
  },
};

export const ACHIEVEMENTS = [
  ['01', 'A Good Cup', 'rust', false, 'cup_first'],
  ['02', 'Plumbing', 'rust', false, 'gutter_first'],
  ['03', 'Here Today', 'rust', false, 'kettle_heated'],
  ['04', 'A Table for Two', 'rust', false, 'shared_meal_two'],
  ['05', 'What the Roof Knows', 'rust', false, 'rain_full_tank'],
  ['06', 'Someone Might Come', 'rust', false, 'seven_flags'],
  ['07', 'A Question of Taste', 'rust', false, 'six_recipes'],
  ['08', 'Softly Does It', 'rust', false, 'quiet_return'],
  ['09', 'The Dry Drawer', 'rust', false, 'ten_dry_ingredients'],
  ['10', 'Going Back for Seconds', 'rust', false, 'same_favourite_twice'],
  ['11', 'First Light', 'rust', false, 'lamplit_return'],
  ['12', 'An Excellent Useless Morning', 'rust', false, 'ilex_relief'],
  ['13', 'Two Leaves', 'jade', false, 'archive_sprout'],
  ['14', 'Square Meal', 'jade', false, 'four_crops_bed'],
  ['15', 'Against All Evidence', 'jade', false, 'lost_pepper'],
  ['16', 'Better Together', 'jade', false, 'pollinator_harvest'],
  ['17', 'The Spice of Weather', 'jade', false, 'storm_pea_cooked'],
  ['18', 'Warm Feet', 'jade', false, 'warm_pepper'],
  ['19', 'Little Rivers', 'jade', false, 'gravity_twelve'],
  ['20', 'The Second Generation', 'jade', false, 'stable_graft_seed'],
  ['21', 'Salt of the Platform', 'jade', false, 'salt_pear'],
  ['22', 'Living Ink', 'jade', false, 'homegrown_ink'],
  ['23', 'A Library of Mouths', 'jade', true, 'three_casts'],
  ['24', 'The Patient Spoon', 'jade', true, 'return_to_stand'],
  ['25', 'A Hill Walks Away', 'saffron', false, 'bridle_lifts'],
  ['26', 'The Courtesy of Monsters', 'saffron', false, 'awl_trust'],
  ['27', 'A Moving Address', 'saffron', false, 'sailback_ride'],
  ['28', 'Toll Paid', 'saffron', false, 'crab_exchange'],
  ['29', 'Breakfast Club', 'saffron', false, 'beetle_breakfast'],
  ['30', 'Without Drawing Blood', 'saffron', false, 'migration_count_quiet'],
  ['31', 'A Lamp with Wings', 'saffron', false, 'moth_shelter'],
  ['32', 'The Way We Came', 'saffron', false, 'snail_path'],
  ['33', 'Under the Floor', 'saffron', false, 'nursery_hatch'],
  ['34', 'Make Room', 'saffron', false, 'family_through'],
  ['35', 'No One Left Behind', 'saffron', false, 'rear_guard_return'],
  ['36', 'Greater Than the Sum', 'saffron', false, 'five_species_day'],
  ['37', 'A Fine Crack', 'cobalt', false, 'best_strike'],
  ['38', 'Hold Your Breath', 'cobalt', false, 'three_gust_gates'],
  ['39', 'The Skies Below', 'cobalt', false, 'coin_sky'],
  ['40', 'One Good Turn', 'cobalt', false, 'redirect_charge'],
  ['41', 'The Wrong Foot', 'cobalt', false, 'weighted_knock'],
  ['42', 'In Stereo', 'cobalt', false, 'echo_arch'],
  ['43', 'There Were Others', 'cobalt', true, 'mosaic_swimmer'],
  ['44', 'Room for Eleven', 'cobalt', true, 'chair_eleven'],
  ['45', 'Borrowed Afternoon', 'cobalt', true, 'turnover_witnessed'],
  ['46', 'A Human Measure', 'cobalt', true, 'human_measure'],
  ['47', 'Further Inland', 'cobalt', false, 'frontier_eight_return'],
  ['48', 'We Made a Map', 'cobalt', false, 'nine_grammars'],
  ['49', 'Four Doors', 'copper', false, 'fen_landing'],
  ['50', 'I Was Counting', 'copper', true, 'two_stone_pledge'],
  ['51', 'One Spare Spoon', 'copper', false, 'supper_saved'],
  ['52', 'A Key with No Teeth', 'copper', false, 'traveling_custody'],
  ['53', 'A Very Small Civilization', 'copper', false, 'three_services'],
  ['54', 'The Long Way Home', 'copper', false, 'courier_high_path'],
  ['55', 'Guest Appearance', 'copper', false, 'guest_bed_night'],
  ['56', 'Not Quite in Time', 'copper', true, 'late_reply_bench'],
  ['57', 'Shade for Two', 'copper', true, 'oru_shade'],
  ['58', 'An Honest Mistake', 'copper', true, 'oru_altered_pattern'],
  ['59', 'A Chair Across the River', 'copper', true, 'gallery_envelope'],
  ['60', 'A Public Work', 'copper', false, 'resident_project'],
  ['61', 'A Light in Every Window', 'night', false, 'three_lit_homes'],
  ['62', 'We Can Wait', 'night', false, 'seasonal_crossing'],
  ['63', 'The High Road', 'night', false, 'elevated_service'],
  ['64', 'Give Back the Stairs', 'night', true, 'policy_stairs'],
  ['65', 'Moving Day', 'night', true, 'policy_rain'],
  ['66', 'Lift the Sky', 'night', true, 'policy_sky'],
  ['67', 'An Afternoon Off', 'night', true, 'ending_rest'],
  ['68', 'What We Leave Behind', 'night', true, 'living_ending'],
  ['69', 'For Someone Else', 'night', false, 'full_screening'],
  ['70', 'Rain on Both Sides', 'night', false, 'two_seed_responses'],
  ['71', 'No Return Service', 'night', true, 'oneway_ending'],
  ['72', 'The Next Person on Duty', 'night', true, 'postscript_care'],
].map(([id, name, category, hidden, key]) => ({ id, name, category, hidden, key }));

export const FILM_SUBTITLES = {
  cup_first: 'What We Watered',
  gutter_first: 'What We Watered',
  oru_reply: 'A Place Kept Dry',
  rest: 'An Afternoon Off',
  pass: 'The Distance Between Two Hands',
  seasonal: 'How to Count a Crossing',
  stairs: 'Where the Stairs Went',
  rain: 'Where the Stairs Went',
  sky: 'A Place Kept Dry',
};

export function sceneById(id) {
  for (const thread of Object.values(STORY_THREADS)) {
    const scene = thread.scenes.find((item) => item.id === id);
    if (scene) return { ...scene, thread: thread.id };
  }
  throw new Error(`Unknown story scene: ${id}`);
}

export function achievementById(id) {
  const found = ACHIEVEMENTS.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown achievement: ${id}`);
  return found;
}

export function validateContentRegistry() {
  const errors = [];
  const ids = new Set();
  for (const thread of Object.values(STORY_THREADS)) {
    for (const scene of thread.scenes) {
      if (ids.has(scene.id)) errors.push(`Duplicate scene ${scene.id}`);
      ids.add(scene.id);
      if (!REGIONS[scene.region]) errors.push(`${scene.id} refers to unknown region ${scene.region}`);
    }
  }
  if (FILM_SLOTS.length !== 36) errors.push(`Expected 36 film slots, got ${FILM_SLOTS.length}`);
  let cursor = 0;
  for (const slot of FILM_SLOTS) {
    if (slot.start !== cursor) errors.push(`Film gap/overlap before ${slot.id}`);
    if (!(slot.end > slot.start)) errors.push(`Negative film slot ${slot.id}`);
    cursor = slot.end;
  }
  if (cursor !== FILM_DURATION) errors.push(`Film ends at ${cursor}, not ${FILM_DURATION}`);
  if (ACHIEVEMENTS.length !== 72) errors.push(`Expected 72 achievements, got ${ACHIEVEMENTS.length}`);
  if (new Set(ACHIEVEMENTS.map((a) => a.id)).size !== 72) errors.push('Duplicate achievement ID');
  if (Object.keys(CROPS).length !== 16) errors.push(`Expected 16 crops, got ${Object.keys(CROPS).length}`);
  if (Object.keys(BUILDINGS).length !== 12) errors.push(`Expected 12 buildings, got ${Object.keys(BUILDINGS).length}`);
  return errors;
}
