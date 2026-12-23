// ============================================================================
// THE LAST EVENING — endgame design note
// ============================================================================
// What it is
//   The summit checklist (water, service, clearance, witness) used to be the
//   whole finale: answer four questions, press "Begin the last evening", pick
//   raise / pass / rest at the flag. It is now wrapped in an evening that has
//   a host, a company, a few small things to do and a morning after.
//
// The beats (all optional; the old straight-to-the-flag route still works)
//   1. THE COMPANY (before or during the evening, four regions, four asks)
//        • Brazier — a kettle automaton in the station kettle room. Ask him
//          once the station kettle is warm; he unhooks a lantern and comes.
//        • Sallow — a leaf-mantled butler at the Canopy visitors' book with
//          a tea tray and no tea caddy: three kites in the Sound borrowed it.
//          Ask Sallow to come anyway, or go and get the caddy back.
//        • The Loose Winds — three sticky-fingered kites at the Outer Sound
//          mooring. They trade the tea caddy (and their promise to behave)
//          for one glazed washer.
//        • The Trundle — three beetle-ball porters at the Ward rope tray.
//          They will haul the lantern rig up to the platform if Purl signs
//          their manifest.
//      Each guest you win over is recorded in state.evening.guests and is
//      worth one corner lantern and a line in the ending.
//   2. THE CEREMONY (at the red flag once the last evening has begun)
//        • "Look at who came" — who is here and who is still missing.
//        • "Light the corner lanterns" — one lantern per guest (and Purl's own).
//        • "What the flag will say" — choose the evening's three words:
//          "Come back." / "Stay a while." / "I will wait with you."
//        • "Share Sallow's tea" — only if Sallow came and the caddy is home.
//      The finale verb is unchanged: Raise the flag / Pass the flag / Sit and
//      let the evening arrive. The ceremony only changes what the ending says.
//   3. THE MORNING AFTER (once the evening is committed, the world stays open)
//        Five short rounds, one per guest and one for the long road out past
//        the Weather Engine's far gallery. Each is a tiny vignette that
//        answers "what happened next?"; finishing all five draws the morning
//        card.
//
// How the player reaches it
//   From the moment the summit invitation is open (or once the last evening
//   has begun), the four guests answer to Inspect / E at their anchors; the
//   evening panel (engine → summit → Inspect) shows who has arrived, the
//   lanterns and the words; the flag offers the ceremony beside the final
//   gesture. After the ending the same anchors (plus the engine gallery)
//   carry the morning rounds.
// ============================================================================

export const EVENING_GUESTS = [
  {
    id: 'brazier', name: 'Brazier', role: 'kettle automaton, anxious host',
    region: 'station', anchor: 'kettle', where: 'the kettle room, Last Platform',
    lantern: 0, color: '#d98b3a', short: 'Brazier',
    askLabel: 'Warm Brazier’s pilot light',
    askDetail: 'The kettle is hot. His long pipe arm can carry a lantern again.',
    askChoice: 'eg_brazier',
    notYet: 'Heat the station kettle first.',
    come: 'Brazier’s lid rattles twice. The copper pipe lifts like a question and unhooks a lantern from the kettle-room wall. “For the last evening,” he steams. “I will bring the warm one.”',
    again: 'Brazier is polishing a lantern with the end of his pipe. He is already coming.',
    lanternLine: 'Brazier’s corner burns coal-orange.',
  },
  {
    id: 'sallow', name: 'Sallow', role: 'leaf-mantled butler',
    region: 'canopy', anchor: 'report', where: 'the visitors’ book, Saffron Canopy',
    lantern: 1, color: '#7fa86a', short: 'Sallow',
    askLabel: 'Ask Sallow what is missing',
    askDetail: 'A tray, a pot, two cups and a very clean space where the tea should be.',
    askChoice: 'eg_sallow_ask',
    come: 'Sallow sets the empty tray down and folds a napkin into a small flag. “An evening without tea is still an evening,” they say. “I shall bring the tray.”',
    again: 'Sallow is counting cups on the tray. There are always two more than seem necessary.',
    plainLabel: 'Tell Sallow to come as they are',
    plainDetail: 'Leave the tea caddy to the kites.',
    plainChoice: 'eg_sallow_plain',
    returnLabel: 'Return the tea caddy to Sallow',
    returnDetail: 'The caddy is back. Sallow can pour.',
    returnChoice: 'eg_sallow_return',
    returnText: 'Sallow receives the caddy with both hands, opens the lid, and breathes in. “Keemun,” they say. “Then I shall bring the tray.”',
    lanternLine: 'Sallow’s corner is leaf-green and smells of tea.',
  },
  {
    id: 'winds', name: 'The Loose Winds', role: 'three kites with sticky fingers',
    region: 'sound', anchor: 'mooring', where: 'the glass mooring, Outer Sound',
    lantern: 2, color: '#6fb8c9', short: 'the Loose Winds',
    askLabel: 'Trade a glazed washer for the tea caddy',
    askDetail: 'They are sorry. They are not sorry.',
    askChoice: 'eg_winds_trade',
    plainLabel: 'Offer the Winds a glazed washer',
    plainDetail: 'One washer buys their good behaviour for an evening.',
    notYet: 'The Winds only trade for one glazed washer.',
    again: 'The Loose Winds are arguing about who gets to hold the washer first. It is a three-way tie.',
    come: 'The smallest kite drops the tea caddy into Purl’s paws and the other two fight over the washer. “We’ll bring the ribbons,” says the biggest, which is either a promise or a warning.',
    comePlain: 'The kites close around the washer, tilt their heads at Purl, and then at the far lights of the platform. They are coming to see what else shines.',
    lanternLine: 'The Loose Winds’ corner flickers blue and will not stay still.',
  },
  {
    id: 'trundle', name: 'The Trundle', role: 'three beetle-ball porters, one job',
    region: 'ward', anchor: 'tray', where: 'the rope tray, Drowned Ward',
    lantern: 3, color: '#c9a24a', short: 'the Trundle',
    askLabel: 'Sign the Trundle’s manifest',
    askDetail: 'One trip: lantern rig, up the hill, by evening.',
    askChoice: 'eg_trundle_sign',
    notYet: 'They will not roll without a signature.',
    come: 'Three round porters roll to a stop and unroll a manifest the length of a rope. Purl signs with one fingertip. A striped windsock unfolds above them. “Lantern rig, one trip,” they hum. “Up the hill by evening.”',
    again: 'The Trundle is practising turning in a tight circle. It is going well. Mostly.',
    lanternLine: 'The Trundle’s corner glows brass-gold from a lamp they carried up themselves.',
  },
];

export const EVENING_WORDS = [
  { id: 'come', label: '“Come back.”', line: 'The flag says: Come back.' },
  { id: 'stay', label: '“Stay a while.”', line: 'The flag says: Stay a while.' },
  { id: 'wait', label: '“I will wait with you.”', line: 'The flag says: I will wait with you.' },
];

export const EVENING_MORNING = [
  {
    id: 'brazier', name: 'Brazier', region: 'station', anchor: 'kettle', anchors: ['kettle'],
    label: 'Visit Brazier’s morning kettle', short: 'Visit', choice: 'eg_morning_brazier',
    detail: 'The kettle is on again.',
    line: 'Brazier’s kettle is already on. He pours something dark and warm into the cracked cup and refuses to say whether it is tea. “Same time tonight?” he steams.',
  },
  {
    id: 'sallow', name: 'Sallow', region: 'canopy', anchor: 'report', anchors: ['report'],
    label: 'Read Sallow’s new page', short: 'Read', choice: 'eg_morning_sallow',
    detail: 'The visitors’ book is open on a fresh page.',
    line: 'Sallow has left the visitors’ book open. Across the top, in careful leaf-green ink: “The last evening. Everyone came.” A space is left underneath for one more line.',
  },
  {
    id: 'winds', name: 'The Loose Winds', region: 'sound', anchor: 'mooring', anchors: ['mooring'],
    label: 'Collect what the Winds borrowed', short: 'Collect', choice: 'eg_morning_winds',
    detail: 'They promised to bring the ribbons back.',
    line: 'The Loose Winds have returned everything. Everything except one red petal from the flag, which the smallest kite is wearing like a hat and has no intention of discussing.',
  },
  {
    id: 'trundle', name: 'The Trundle', region: 'ward', anchor: 'tray', anchors: ['tray'],
    label: 'Wave the Trundle off on the next haul', short: 'Wave', choice: 'eg_morning_trundle',
    detail: 'Three barrels, one bench and a very small chair.',
    line: 'The Trundle is loading the next haul: three barrels, one bench and a very small chair. They pause for Purl to pat each of them in turn, then roll away roped together, windsock high.',
  },
  {
    id: 'longroad', name: 'The long road', region: 'engine', anchor: 'gallery', anchors: ['gallery', 'chair'],
    label: 'Walk the long road past the far gallery', short: 'Walk', choice: 'eg_morning_longroad',
    detail: 'Brass studs run out past the deck, down toward the next ridge.',
    line: 'From the far gallery the cloud sea looks like a floor. A path of brass studs runs out past the deck and down toward the next ridge — the long road. Purl walks a little way along it and finds a bench nobody has sat on yet.',
  },
];

export const EVENING_GUEST_IDS = EVENING_GUESTS.map((g) => g.id);
export const EVENING_MORNING_IDS = EVENING_MORNING.map((m) => m.id);

export function guestById(id) {
  return EVENING_GUESTS.find((g) => g.id === id) || null;
}

export function wordById(id) {
  return EVENING_WORDS.find((w) => w.id === id) || null;
}

export function morningById(id) {
  return EVENING_MORNING.find((m) => m.id === id) || null;
}

/** Plain-text ending lines for the evening. Pure: reads state, writes nothing. */
export function eveningSummaryLines(state) {
  const ev = state?.evening || {};
  const guests = EVENING_GUEST_IDS.filter((id) => ev.guests?.[id]);
  const lanterns = Array.isArray(ev.lanterns) ? ev.lanterns.filter(Boolean).length : 0;
  const word = wordById(ev.words);
  const morning = EVENING_MORNING_IDS.filter((id) => ev.morning?.[id]);
  const lanternLine = lanterns <= 0
    ? 'No lantern was lit for the evening.'
    : lanterns >= EVENING_GUESTS.length
      ? 'Four lanterns burned over the platform, one for every corner of the canopy.'
      : lanterns === 1
        ? 'One lantern burned over the platform.'
        : `${['', 'One', 'Two', 'Three', 'Four'][lanterns]} lanterns burned over the platform.`;
  const companyLine = guests.length === 0
    ? 'The platform kept its own company that night.'
    : guests.length >= EVENING_GUESTS.length
      ? 'Brazier, Sallow, the Loose Winds and the Trundle all stayed for the last evening.'
      : `${guests.map((id) => guestById(id)?.name || id).join(', ')} stayed for the last evening.`;
  const wordsLine = word ? word.line : '';
  const morningLine = morning.length >= EVENING_MORNING_IDS.length
    ? 'The morning after: every guest was visited and the long road was walked.'
    : morning.length > 0
      ? `The morning after: ${morning.length} of ${EVENING_MORNING_IDS.length} rounds walked.`
      : 'The morning after was left for later.';
  return {
    guestCount: guests.length,
    guests,
    lanternCount: lanterns,
    words: ev.words || null,
    teaShared: Boolean(ev.teaShared),
    morningCount: morning.length,
    morningTotal: EVENING_MORNING_IDS.length,
    lanternLine,
    wordsLine,
    companyLine,
    morningLine,
    eveningLine: [wordsLine, lanternLine, companyLine].filter(Boolean).join(' '),
    afterEvening: Boolean(state?.engine?.finalCommitted),
  };
}
