import {
  REGIONS, REGION_ORDER, MODES, CROPS, RECIPES, BUILDINGS, MATERIALS, TOOLS,
  SPECIES, RESIDENTS, OPTIONAL_QUESTS, ACHIEVEMENTS, SHOP_MATERIALS, SMALL_STORIES, WATER_CAN_MAX,
} from '../content/world.js';
import { activeLeads, endingInvitationStatus, summitChecklist, allThreadsComplete } from '../sim/story.js';
import { plotPreview, canCook, waterCanState } from '../sim/agronomy.js';
import { achievementViews } from '../sim/achievements.js';
import { buildFilmEdit, validateEdit } from '../sim/film-model.js';
import { formatClock, weatherAt, nextSignalAbsolute, dayFromAbsolute, minuteFromAbsolute } from '../sim/clock.js';
import { generateValidatedCell } from '../sim/frontier.js';
import { onboardingHint } from '../sim/state.js';
import { openingDone, openingTabAllowed, openingGoal, inspectSpotFound } from '../sim/opening.js';
import { ALL_INSPECT_SPOTS } from '../content/anchors.js';
import { icon, contentIcon, TOOL_ICON, TOOL_SHORT } from './icons.js';

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// Little painted menus: `ci` is a multi-colour brush icon, `pen` a line glyph
// sized for chips and buttons.
const ci = (kind, id, cls = 'ui-icon ci', opts = {}) => contentIcon(kind, id, cls, opts);
const pen = (name, cls = 'ui-icon ci-pen') => icon(name, cls);
const chip = (kind, id, label, extra = '') => `<span class="ichip ${extra}">${ci(kind, id)}<span>${label}</span></span>`;
const lockMark = () => contentIcon('mark', 'locked', 'ui-icon ci tiny');
// The initial home name is a placeholder until the player stamps a real one.
const displayHome = (state) => {
  const raw = state?.home?.name;
  return !raw || raw === 'The Unnamed Stop' ? 'The Last Platform' : raw;
};

const PANEL_TABS = [
  ['leads', 'Leads', 'leads'],
  ['garden', 'Garden', 'garden'],
  ['home', 'Home', 'home'],
  ['recipes', 'Kitchen', 'kitchen'],
  ['field', 'Field guide', 'guide'],
  ['tickets', 'Tickets', 'tickets'],
  ['film', 'Film', 'film'],
  ['settings', 'Settings', 'settings'],
];

// Stops are spread so each paper slip (emblem + name) keeps clear of its
// neighbours, of the torn page edges and of the painted ridges, woods and
// reeds: every name sits on open paper at every two-column window width.
const MAP_POS = {
  station: [48, 54], ward: [20, 61], canopy: [26, 20.5], lungworks: [55, 39],
  salt: [82, 36], orchard: [85, 19], engine: [73, 70],
  sound: [17, 43], northIce: [16, 9], southCoast: [86, 89],
};

const MAP_LINKS = [
  ['station', 'ward'], ['station', 'canopy'], ['station', 'lungworks'],
  ['ward', 'canopy'], ['ward', 'lungworks'], ['ward', 'salt'],
  ['canopy', 'lungworks'], ['canopy', 'orchard'], ['lungworks', 'salt'],
  ['salt', 'orchard'], ['salt', 'engine'], ['orchard', 'engine'],
  ['ward', 'sound'], ['ward', 'northIce'], ['ward', 'southCoast'],
];

export function journalTabs(state, active) {
  // During the guided opening the journal only carries the tabs that make
  // sense on the first morning (see sim/opening.js); the rest arrive with the
  // kettle. A finished opening shows every tab as before.
  const tabs = openingDone(state) ? PANEL_TABS : PANEL_TABS.filter(([id]) => openingTabAllowed(state, id));
  return `<button class="panel-tab tab-with-icon" data-qa="map" data-panel-action="open-map">${icon('map')}<span>Map</span></button>` + tabs.map(([id, label, ic]) =>
    `<button class="panel-tab tab-with-icon" role="tab" aria-selected="${active === id}" data-journal-tab="${id}">${contentIcon('tab', ic)}<span>${label}</span></button>`,
  ).join('');
}

// Panel-local view toggles (not saved; the journal simply re-renders through
// app.openJournal so main.js stays in charge of the open panel).
let panelApp = null;
let panelToggleWired = false;
let ticketsShowAll = false;
function wirePanelToggles(app) {
  panelApp = app;
  if (panelToggleWired || typeof document === 'undefined') return;
  panelToggleWired = true;
  document.addEventListener('click', (event) => {
    const toggle = event.target?.closest?.('[data-ticket-toggle]');
    if (!toggle || !toggle.closest('#panel-layer')) return;
    event.preventDefault();
    event.stopPropagation();
    ticketsShowAll = !ticketsShowAll;
    if (panelApp?.panelKind === 'journal' && panelApp?.journalTab === 'tickets') panelApp.openJournal('tickets');
  }, true);
}

// ---- The illustrated folio head -------------------------------------------
// Every leaf of the field book opens the way an illustrated herbal or book of
// hours does: a hand-inked plate, a rubricated title in red ink, a leaf
// number and a small tailpiece to close the page. Each plate is drawn in
// wobbly paths only (no compass circles, no ruled boxes), washed with faded
// pigment so it sits on the vellum like an old manuscript miniature.
const FOLIO_PAGES = {
  leads: { leaf: 'i', rubric: 'Of the five threads and where they lead' },
  garden: { leaf: 'ii', rubric: 'Of the garden and its eight small squares' },
  home: { leaf: 'iii', rubric: 'Of the house and what stands round it' },
  recipes: { leaf: 'iv', rubric: 'Of the kettle, the pot and the table' },
  field: { leaf: 'v', rubric: 'Of the valley and its small neighbours' },
  tickets: { leaf: 'vi', rubric: 'Of the railway and its punched tickets' },
  film: { leaf: 'vii', rubric: 'Of the living film in thirty-six breaths' },
  settings: { leaf: 'viii', rubric: 'Of the small comforts and how to set them' },
};

const FOLIO_ART = {
  leads: `<svg class="folio-svg" viewBox="0 0 150 104" fill="none" stroke="#4a3322" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 88 C 21 76, 33 96, 47 86 S 70 66, 84 72 S 108 60, 117 46 S 133 38, 143 24" stroke-width="1.7"/><g stroke-width="1.1"><path d="M29 87 c-4 -7 2 -12 9 -10 c5 1 6 8 1 11 c-3 2 -7 2 -10 -1z" fill="#c25c4b" fill-opacity=".62"/><path d="M63 77 c-5 -6 -1 -13 6 -12 c6 1 8 7 3 11 c-3 2 -6 3 -9 1z" fill="#4f8280" fill-opacity=".6"/><path d="M88 68 c-3 -7 3 -12 10 -10 c5 2 5 8 0 11 c-3 2 -7 2 -10 -1z" fill="#c39a4c" fill-opacity=".66"/><path d="M113 50 c-4 -7 2 -12 9 -10 c5 1 6 8 1 11 c-3 2 -7 2 -10 -1z" fill="#7a5680" fill-opacity=".58"/><path d="M134 36 c-4 -7 2 -12 9 -10 c5 1 6 8 1 11 c-3 2 -7 2 -10 -1z" fill="#5a7a9c" fill-opacity=".6"/></g><path d="M30 83 l-2 7 M64 72 l-1 7 M90 62 l-1 7 M114 44 l-1 6 M136 30 l0 6" stroke-width="1.2"/><path d="M143 24 L148 12" stroke-width="1.8"/><path d="M143.4 24.6 C 145 27, 148.5 25.5, 147.4 22.6 C 146.8 21.4, 145 21.6, 143.8 23" stroke-width="1.2"/><path d="M22 40 l1.8 5 5 1.8 -5 1.8 -1.8 5 -1.8 -5 -5 -1.8 5 -1.8z" fill="#c39a4c" fill-opacity=".7" stroke="none"/><path d="M104 20 l1.4 3.8 3.8 1.4 -3.8 1.4 -1.4 3.8 -1.4 -3.8 -3.8 -1.4 3.8 -1.4z" fill="#c39a4c" fill-opacity=".6" stroke="none"/></svg>`,
  garden: `<svg class="folio-svg" viewBox="0 0 150 104" fill="none" stroke="#4a3322" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M16 97 c20 -5 38 3 58 -1 s38 -2 58 2" stroke="#6a4f38" stroke-width="1.3" opacity=".7"/><path d="M66 78 c-8 2 -14 8 -11 15 c3 6 13 8 21 5 c8 -3 14 -9 9 -15 c-3 -4 -10 -6 -19 -5z" fill="#b98a5a" fill-opacity=".5"/><path d="M62 95 c-3 4 -7 6 -11 6 M74 98 c0 4 1 6 3 8 M84 93 c3 3 6 5 10 5" stroke="#6a4f38" stroke-width="1.4"/><path d="M70 79 C 66 62, 72 48, 70 26" stroke="#5b7a45" stroke-width="2.4"/><path d="M68 68 C 52 62, 42 66, 36 76 C 48 80, 60 78, 68 72z" fill="#7d9a56" fill-opacity=".55"/><path d="M68 69 C 58 70, 48 72, 39 75" stroke="#4a5f33" stroke-width="1.1" opacity=".8"/><path d="M70 52 C 86 44, 100 46, 110 56 C 98 62, 82 60, 70 56z" fill="#7d9a56" fill-opacity=".5"/><path d="M70 53 C 82 53, 95 54, 106 55" stroke="#4a5f33" stroke-width="1.1" opacity=".8"/><path d="M69 40 C 55 34, 46 36, 40 44 C 50 48, 60 46, 69 43z" fill="#8aa85e" fill-opacity=".5"/><path d="M71 30 C 82 24, 92 24, 100 30 C 92 36, 80 35, 71 33z" fill="#8aa85e" fill-opacity=".5"/><g stroke-width="1.2"><path d="M70 26 C 62 22, 60 12, 68 8 C 74 6, 78 12, 74 20z" fill="#c39a4c" fill-opacity=".55"/><path d="M72 26 C 78 18, 88 14, 94 20 C 98 26, 92 32, 82 30z" fill="#c39a4c" fill-opacity=".55"/><path d="M72 28 C 82 32, 88 40, 82 46 C 76 50, 70 44, 70 36z" fill="#c39a4c" fill-opacity=".55"/><path d="M69 28 C 62 36, 54 40, 50 34 C 46 28, 52 22, 60 24z" fill="#c39a4c" fill-opacity=".55"/><path d="M70 25 C 64 18, 66 8, 74 6 C 82 4, 86 12, 78 20z" fill="#a64b36" fill-opacity=".5"/></g><path d="M68 27 c1 -4 6 -5 8 -1 c2 4 -2 7 -5 6 c-2 0 -4 -2 -3 -5z" fill="#a64b36" fill-opacity=".7"/><path d="M86 64 c0 -8 6 -12 11 -12" stroke="#5b7a45" stroke-width="1.6"/><path d="M97 52 c-4 4 -4 9 0 12 c4 -2 7 -6 5 -11 c-1 -2 -3 -2 -5 -1z" fill="#a64b36" fill-opacity=".5"/></svg>`,
  home: `<svg class="folio-svg" viewBox="0 0 150 104" fill="none" stroke="#4a3322" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 96 C 26 84, 44 92, 66 90 C 94 88, 118 86, 146 94" stroke-width="1.4"/><path d="M20 95 C 36 90, 50 93, 66 91 L 66 100 L 20 100z" fill="#7d9a56" fill-opacity=".28" stroke="none"/><path d="M90 32 C 84 26, 96 22, 91 14 C 87 8, 98 6, 95 0" stroke="#8a7a66" stroke-width="1.4"/><path d="M84 46 L84.6 33 L92 32.6 L92.6 46" fill="#a8805a" fill-opacity=".6"/><path d="M42 88 C 42 78, 42.6 68, 43 58 L 96 56 C 96.6 66, 97 78, 97 88 Z" fill="#e8cf9c" fill-opacity=".7"/><path d="M34 62 C 46 42, 62 34, 72 34 C 84 34, 98 44, 104 58" stroke="#8a5a34" stroke-width="6"/><path d="M35 62 l-4 6 M104 58 l5 5" stroke="#5a3a20" stroke-width="2"/><path d="M62 88 L62.4 72 C 66 68, 72 68, 74.6 72 L 75 88 Z" fill="#9a5a3a" fill-opacity=".75"/><path d="M80 66 L 90 65.4 L 90.4 76 L 80.4 76.4 Z" fill="#c8d8d8" fill-opacity=".7"/><path d="M85 65.6 v10.6 M80.2 71 h10.4" stroke="#5a3a20" stroke-width="1.5"/><path d="M68 96 c4 -2 8 -2 11 0 M60 101 c4 -2 9 -2 12 0" stroke="#6a4f38" stroke-width="1.4"/><path d="M12 88 v-12 M20 90 v-12 M28 88 v-11" stroke="#7a5a3a" stroke-width="1.8"/><path d="M9 80 c8 -3 16 -2 23 -3 M10 86 c8 -2 16 -2 22 -2" stroke="#7a5a3a" stroke-width="1.4"/><path d="M124 90 v-22" stroke="#6a4a2a" stroke-width="2.4"/><path d="M124 70 c-10 -2 -14 -10 -8 -16 c-2 -8 6 -14 12 -10 c8 -4 16 2 14 10 c6 6 0 16 -8 16z" fill="#6f8f4f" fill-opacity=".5"/><path d="M110 94 l1 3 l3 1 -3 1 -1 3 -1 -3 -3 -1 3 -1z" fill="#a64b36" fill-opacity=".6" stroke="none"/><path d="M40 94 l.9 2.6 2.6 .9 -2.6 .9 -.9 2.6 -.9 -2.6 -2.6 -.9 2.6 -.9z" fill="#c39a4c" fill-opacity=".7" stroke="none"/></svg>`,
  recipes: `<svg class="folio-svg" viewBox="0 0 150 104" fill="none" stroke="#4a3322" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M60 96 c-4 -6 2 -9 0 -13 c4 2 5 6 4 13z" fill="#e8853c" fill-opacity=".7" stroke="none"/><path d="M73 98 c-3 -7 3 -10 1 -15 c4 3 5 8 3 15z" fill="#e8853c" fill-opacity=".8" stroke="none"/><path d="M86 95 c-3 -5 2 -8 1 -11 c3 2 4 6 2 11z" fill="#e8853c" fill-opacity=".65" stroke="none"/><path d="M48 58 c-10 6 -12 22 -2 32 c8 8 28 9 38 3 c10 -6 12 -22 4 -34 c-10 -4 -30 -5 -40 -1z" fill="#5a5f6a" fill-opacity=".55"/><path d="M44 58 C 58 53, 84 52, 100 56" stroke-width="2.4"/><path d="M54 54 C 60 40, 86 39, 93 53" stroke-width="1.8"/><path d="M58 91 l-3 9 M74 94 v9 M90 90 l4 10" stroke-width="2.2"/><path d="M64 44 C 60 38, 68 36, 64 28 M76 42 C 72 36, 80 34, 77 26 M88 44 C 84 38, 92 36, 88 29" stroke="#8a7a66" stroke-width="1.5"/><path d="M104 56 L128 34" stroke="#8a5a34" stroke-width="2.2"/><path d="M128 34 c4 -4 9 -3 10 1 c1 4 -4 7 -8 5 c-2 -1 -3 -4 -2 -6z" fill="#b98a5a" fill-opacity=".6"/><path d="M114 80 C 112 88, 120 95, 131 94 C 141 93, 146 85, 144 78 Z" fill="#c9a06a" fill-opacity=".55"/><path d="M112 79 C 122 76, 134 76, 146 78" stroke-width="1.8"/><path d="M22 86 c-4 -6 0 -12 6 -12 c6 0 10 6 6 12 c-3 5 -9 5 -12 0z" fill="#c9b4d8" fill-opacity=".55"/><path d="M28 74 c0 -4 2 -6 4 -8 M28 74 c-2 -3 -4 -4 -7 -4" stroke="#5b7a45" stroke-width="1.6"/><path d="M28 86 c0 3 -1 5 -2 7" stroke-width="1.3"/></svg>`,
  field: `<svg class="folio-svg" viewBox="0 0 150 104" fill="none" stroke="#4a3322" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M56 46 c10 -8 24 -8 32 0 c4 4 8 4 12 3 l-5 6 c-4 4 -12 5 -18 4 c-8 -1 -18 -6 -21 -13z" fill="#4f5a70" fill-opacity=".55"/><path d="M62 44 C 50 30, 38 26, 24 26 C 30 32, 32 38, 40 42 C 46 46, 54 48, 62 46z" fill="#5a6a86" fill-opacity=".55"/><path d="M40 42 l-8 -10 M48 44 l-6 -11 M56 45 l-4 -10" stroke-width="1.2" opacity=".8"/><path d="M66 52 C 58 62, 46 68, 30 68 C 40 70, 52 68, 62 60z" fill="#3f4a60" fill-opacity=".5"/><path d="M84 50 l14 5 l-2 6 l-14 -5z" fill="#3f4a60" fill-opacity=".6"/><path d="M60 44 l-8 -2 l7 5z" fill="#c39a4c"/><path d="M58 45 c1 -1.4 3 -1.2 3.4 .2 c.3 1.4 -1.6 2 -2.8 1.2 c-.8 -.5 -.8 -1.2 -.6 -1.4z" fill="#2a2018" stroke="none"/><g fill="#c39a4c" fill-opacity=".7" stroke="none"><path d="M72 48 l1 1 -1 1 -1 -1z"/><path d="M78 46 l1 1 -1 1 -1 -1z"/><path d="M76 52 l1 1 -1 1 -1 -1z"/></g><path d="M118 46 c6 -8 16 -9 20 -4 c2 4 -2 8 -8 9 c4 3 6 8 3 11 c-5 2 -12 -3 -15 -8z" fill="#b996b4" fill-opacity=".5"/><path d="M118 46 c-6 -6 -14 -7 -18 -3 c-3 4 1 8 7 9 c-4 3 -5 7 -2 10 c4 1 10 -3 13 -8z" fill="#c9a4a4" fill-opacity=".5"/><path d="M118 44 v18" stroke-width="1.8"/><path d="M118 44 c-3 -5 -6 -6 -9 -6 M118 44 c3 -5 6 -6 9 -6" stroke-width="1.2"/><path d="M112 48 c1.4 -1.4 3.4 -1 3.8 .6 c.4 1.6 -1.6 2.4 -3 1.4 c-.8 -.6 -.9 -1.5 -.8 -2z" fill="#a64b36" fill-opacity=".7" stroke="none"/><path d="M122 48 c1.2 -1.4 3.2 -1 3.6 .6 c.4 1.6 -1.4 2.4 -2.8 1.4 c-.8 -.6 -.9 -1.5 -.8 -2z" fill="#a64b36" fill-opacity=".7" stroke="none"/><path d="M14 78 c8 -8 22 -8 30 0 c-8 8 -22 8 -30 0z" fill="#7ea6b8" fill-opacity=".55"/><path d="M44 78 l12 -7 l-3 7 l3 8z" fill="#7ea6b8" fill-opacity=".5"/><path d="M20 78 c1.4 -1.4 3.4 -1 3.8 .6 c.4 1.6 -1.6 2.4 -3 1.4 c-.8 -.6 -.9 -1.5 -.8 -2z" fill="#2a2018" stroke="none"/><path d="M10 92 c8 -3 14 2 22 -1 s14 -2 20 1" stroke="#4f8280" stroke-width="1.4" opacity=".7"/><path d="M104 96 C 110 86, 118 80, 128 76" stroke="#5b7a45" stroke-width="1.8"/><path d="M112 86 c-4 -5 -2 -10 3 -12 c3 5 1 9 -3 12z" fill="#7d9a56" fill-opacity=".6"/><path d="M120 80 c2 -6 7 -8 12 -6 c-2 5 -7 7 -12 6z" fill="#7d9a56" fill-opacity=".55"/><path d="M104 96 c-2 3 -2 5 -1 7" stroke="#5b7a45" stroke-width="1.4"/></svg>`,
  tickets: `<svg class="folio-svg" viewBox="0 0 150 104" fill="none" stroke="#4a3322" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M86 32 c-2 -6 4 -8 2 -14 c-2 -5 4 -7 6 -12" stroke="#8a7a66" stroke-width="1.5"/><path d="M78 30 c6 -4 10 2 16 -2 c5 -3 10 0 13 -4" stroke="#8a7a66" stroke-width="1.3" opacity=".65"/><path d="M82 52 L86 38 L96 38 L97 54" fill="#4a4f5a" fill-opacity=".6"/><path d="M85 38 h12" stroke-width="2.4"/><path d="M52 56 C 58 50, 90 50, 96 56 L 96 70 L 52 70 Z" fill="#5a6f8a" fill-opacity=".55"/><path d="M52 60 h44" stroke="#2f3a4c" stroke-width="1" opacity=".6"/><path d="M68 52 c-2 -4 0 -8 4 -8 c4 0 6 4 4 8" fill="#c39a4c" fill-opacity=".6"/><path d="M30 49 L 52 47 L 52 72 L 30 72 Z" fill="#7a5a4a" fill-opacity=".55"/><path d="M34 53 L 46 52 L 46 62 L 34 62 Z" fill="#c8d8d8" fill-opacity=".6"/><path d="M38 78 C 40 72, 48 72, 51 77 C 52 82, 46 88, 40 86 C 36 84, 36 81, 38 78z" fill="#3a3f48" fill-opacity=".7"/><path d="M62 80 C 64 73, 74 73, 77 79 C 79 85, 72 92, 65 90 C 60 88, 60 84, 62 80z" fill="#3a3f48" fill-opacity=".7"/><path d="M87 78 C 89 72, 98 72, 100 77 C 102 82, 97 88, 90 86 C 86 84, 85 82, 87 78z" fill="#3a3f48" fill-opacity=".7"/><path d="M39 79 l10 4 M63 80 l12 3 M88 79 l11 3" stroke="#c39a4c" stroke-width="1.6"/><path d="M48 78 L 92 81" stroke-width="1.8"/><path d="M8 92 C 40 90, 100 90, 144 94" stroke-width="1.8"/><path d="M10 98 C 44 96, 104 96, 146 100" stroke-width="1.8"/><path d="M22 91 l-2 7 M42 90 l-1 7 M64 90 v7 M88 90 l1 7 M112 91 l2 7 M132 93 l2 7" stroke-width="1.5"/><path d="M108 42 L 140 40 L 141 46 c-3 1 -3 5 0 6 L 141 66 L 109 68 L 108 62 c3 -1 3 -5 0 -6z" fill="#e4cfa0" fill-opacity=".7"/><path d="M120 42 v26" stroke-width="1" stroke-dasharray="2 3"/><path d="M112 50 h5 M112 56 h4 M126 48 h9 M126 55 h7 M126 61 h5" stroke="#6a4f38" stroke-width="1.2"/></svg>`,
  film: `<svg class="folio-svg" viewBox="0 0 150 104" fill="none" stroke="#4a3322" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 92 C 36 86, 48 68, 62 62 C 78 55, 96 58, 104 44 C 110 34, 122 28, 136 30" stroke-width="1.8"/><path d="M12 98 C 40 94, 56 76, 70 70 C 86 64, 106 66, 114 52 C 120 42, 130 36, 142 36" stroke-width="1.8"/><g fill="#6a4f38" fill-opacity=".8" stroke="none"><path d="M18 91 l3 -1 1 3 -3 1z"/><path d="M30 88 l3 -2 1.4 3 -3 1.6z"/><path d="M42 81 l3 -2.4 2 2.6 -3 2.4z"/><path d="M54 72 l3 -1.6 1.6 3 -3 1.8z"/><path d="M70 64 l3 -.6 1 3 -3 .8z"/><path d="M86 62 l3 .2 .6 3 -3 .4z"/><path d="M100 54 l2.6 1 -.2 3 -3 -.8z"/><path d="M110 42 l2.4 1.6 -.8 3 -3 -1.4z"/><path d="M122 32 l2.6 .8 .2 3 -3 -.4z"/></g><path d="M26 86 l10 -8 4 5 -10 8z" fill="#8fb2c0" fill-opacity=".5"/><path d="M46 74 l10 -6 3 5 -10 6z" fill="#c39a4c" fill-opacity=".5"/><path d="M68 64 l12 -2 1 6 -12 2z" fill="#7d9a56" fill-opacity=".5"/><path d="M92 58 l10 -8 5 4 -10 9z" fill="#b996b4" fill-opacity=".5"/><path d="M128 14 l3.4 9.6 9.6 3.4 -9.6 3.4 -3.4 9.6 -3.4 -9.6 -9.6 -3.4 9.6 -3.4z" fill="#e2b353" fill-opacity=".85" stroke-width="1.3"/><path d="M138 42 l2 4 4 2 -4 2 -2 4 -2 -4 -4 -2 4 -2z" fill="#e2b353" fill-opacity=".6" stroke="none"/><path d="M124 6 l-2 -4 M140 12 l4 -3 M144 24 l5 0" stroke="#c39a4c" stroke-width="1.4" opacity=".7"/></svg>`,
  settings: `<svg class="folio-svg" viewBox="0 0 150 104" fill="none" stroke="#4a3322" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M52 10 c-10 0 -14 10 -6 15" stroke-width="1.8"/><path d="M42 28 L 68 26 L 71 36 L 39 38 Z" fill="#5a5f6a" fill-opacity=".6"/><path d="M40 40 L 70 38 L 68 72 L 42 74 Z" fill="#f0c04a" fill-opacity=".28"/><path d="M55 39 L 55.6 72 M41 56 L 69 54" stroke-width="1.4"/><path d="M40 76 L 70 74 L 73 84 L 37 86 Z" fill="#5a5f6a" fill-opacity=".6"/><path d="M55 66 c-4 -6 0 -12 2 -15 c3 3 5 9 1 15 c-1 1 -2 1 -3 0z" fill="#e8853c" fill-opacity=".8" stroke="none"/><path d="M74 40 l8 -4 M76 54 l9 1 M72 68 l8 5 M34 44 l-8 -4 M32 56 l-9 1 M36 68 l-8 5" stroke="#c39a4c" stroke-width="1.5" opacity=".8"/><path d="M96 72 c-4 -8 0 -16 8 -18 c8 -2 14 4 12 12 c-2 8 -10 12 -16 8" stroke-width="2"/><path d="M102 66 l20 18" stroke-width="2.4"/><path d="M116 84 l-3 5 M121 88 l-3 5" stroke-width="2"/><path d="M120 30 l2.2 6 6 2.2 -6 2.2 -2.2 6 -2.2 -6 -6 -2.2 6 -2.2z" fill="#c39a4c" fill-opacity=".7" stroke="none"/><path d="M22 20 l1.6 4.4 4.4 1.6 -4.4 1.6 -1.6 4.4 -1.6 -4.4 -4.4 -1.6 4.4 -1.6z" fill="#c39a4c" fill-opacity=".55" stroke="none"/></svg>`,
};

// A small tailpiece closes each leaf: a low twig with leaves and a star.
const FOLIO_TAIL = `<svg class="folio-tail-svg" viewBox="0 0 120 20" fill="none" stroke="#6a4f38" stroke-width="1.3" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 14 C 30 8, 56 16, 80 10 S 104 10, 114 12" stroke-width="1.1" opacity=".65"/><path d="M30 12 c2 -5 7 -6 10 -3 c-2 4 -7 5 -10 3z" fill="#7d9a56" fill-opacity=".5"/><path d="M62 12 c1 -5 6 -7 10 -4 c-2 4 -6 6 -10 4z" fill="#7d9a56" fill-opacity=".45"/><path d="M88 10 l1.6 4.2 4.2 1.6 -4.2 1.6 -1.6 4.2 -1.6 -4.2 -4.2 -1.6 4.2 -1.6z" fill="#c39a4c" fill-opacity=".75" stroke="none"/></svg>`;

// Each plain section heading starts with a painted initial: the first letter
// is lifted into its own span so the stylesheet can give it a small washed
// tile (ochre and blue alternating down the leaf) like an illuminated cap.
// Headings that already open with an icon span are left untouched.
function illuminateHeadings(html) {
  return String(html).replace(/<h3>([A-Za-z])([^<]*)/g, (whole, first, rest) => `<h3><span class="head-word"><span class="illum">${first}</span>${rest}</span>`);
}

function folioPage(tab, state, content) {
  const page = FOLIO_PAGES[tab] || FOLIO_PAGES.leads;
  const art = FOLIO_ART[tab] || FOLIO_ART.leads;
  const day = state.calendar.day || 1;
  const weather = weatherAt(state)?.name || '';
  return `<div class="folio-page" data-folio="${esc(tab)}">
    <div class="folio-head">
      <span class="folio-plate" aria-hidden="true">${art}</span>
      <span class="folio-inscription">
        <span class="folio-rubric">${esc(page.rubric)}</span>
        <span class="folio-rule" aria-hidden="true"></span>
        <span class="folio-meta">leaf ${esc(page.leaf)} • day ${esc(day)} • ${esc(weather)}</span>
      </span>
    </div>
    <div class="folio-body">${illuminateHeadings(content)}</div>
    <div class="folio-tail" aria-hidden="true">${FOLIO_TAIL}</div>
  </div>`;
}

export function renderJournal(app, tab = 'leads') {
  wirePanelToggles(app);
  const state = app.state;
  if (!openingTabAllowed(state, tab)) tab = 'leads';
  const content = {
    leads: renderLeads(state),
    garden: renderGarden(state),
    home: renderHome(state),
    recipes: renderRecipes(state),
    field: renderField(state),
    tickets: renderTickets(state, ticketsShowAll),
    film: renderFilmTab(state),
    settings: renderSettings(state),
  }[tab] || renderLeads(state);
  return {
    kicker: `FIELD BOOK • ${formatClock(state.calendar.minute)}`,
    title: panelTitle(tab),
    tabs: journalTabs(state, tab),
    content: folioPage(tab, state, content),
    footer: `<span class="fact-stamp">${esc(displayHome(state))} • ${esc(weatherAt(state).name)}</span><button class="btn btn-small" data-qa="back" data-panel-action="close">Close</button>`,
    tab,
    // Lets the stylesheet dress the journal as the hand-illustrated field
    // book (data-panel="journal") without changing the other panels' cards.
    type: 'journal',
  };
}

function panelTitle(tab) {
  return {
    leads: 'Leads', garden: 'Garden', home: 'Home',
    recipes: 'Kitchen', field: 'Field guide',
    tickets: 'Tickets', film: 'Film room',
    settings: 'Settings',
  }[tab] || 'Journal';
}

function renderLeads(state) {
  const leads = activeLeads(state);
  const invitation = endingInvitationStatus(state);
  const threadCards = leads.map((lead) => {
    const emblem = contentIcon('thread', lead.thread.id, 'ui-icon ci', { mono: true });
    if (lead.complete) {
      return `<div class="lead-card complete">
        <span class="lead-thread-mark" style="background:${lead.color}">${emblem}</span>
        <div><strong>${esc(lead.threadName)}</strong></div>
        <span class="lead-region"><span class="lead-done">${pen('confirm')}</span>done</span>
      </div>`;
    }
    const region = REGIONS[lead.scene.region];
    const canGo = state.world.unlocked.includes(lead.scene.region);
    return `<button class="lead-card ${lead.ready ? 'current' : ''}" data-lead-scene="${lead.scene.id}" data-travel-region="${lead.scene.region}">
      <span class="lead-thread-mark" style="background:${lead.color}">${emblem}</span>
      <div>
        <strong>${lead.scene.id} • ${esc(lead.scene.title)}</strong>
        ${lead.ready ? `<small>${esc(lead.scene.hint)}</small>` : `<small class="blocked">${pen('evade')} ${esc(lead.reason)}</small>`}
      </div>
      <span class="lead-region">${ci('region', lead.scene.region, 'ui-icon ci reg-ic')}<span>${esc(region?.name || lead.scene.region)}${canGo ? '' : ' • locked'}</span></span>
    </button>`;
  }).join('');

  const clueItems = [];
  const clue = (kind, id, text) => clueItems.push(`<span class="ichip clue-chip">${ci(kind, id)}<span>${esc(text)}</span></span>`);
  if (state.plant.firstCause) clue('crop', 'pocket_bean', `First plant: ${state.plant.firstCause === 'cup' ? 'the cup' : 'cleared gutter'} • day ${state.plant.day}`);
  if (state.station.gutterCleared) clue('misc', 'drop', 'Gutter flowing');
  if (state.station.kettleHeated) clue('misc', 'flame', 'Kettle warm');
  if (state.clues.liftedPin) clue('misc', 'spark', 'Lifted pin');
  if (state.clues.drawings.length) state.clues.drawings.forEach((d) => clue('tab', 'guide', `Drawing: ${d}`));
  for (const spot of ALL_INSPECT_SPOTS) {
    if (inspectSpotFound(state, spot.id)) {
      // Found reads as the field book's own notes: each chip is the finding's
      // one-line journal entry, and the title with the fuller note sits on hover.
      clueItems.push(`<span class="ichip clue-chip" title="${esc(`${spot.title}. ${spot.note}`)}">${ci('misc', 'eye')}<span>${esc(spot.journal)}</span></span>`);
    }
  }
  if (state.clues.echoArch) clue('region', 'salt', 'Salt echo: right arch');
  if (state.clues.invitation) clue('tab', 'tickets', 'Brass invitation');
  if (state.invariant.turnoverWitnessed) clue('misc', 'eye', 'Turnover witnessed');
  if (state.migration.outcome) clue('thread', 'III', `Migration: ${state.migration.outcome.replace(/([A-Z])/g, ' $1')}`);
  if (state.orchard.disposition) clue('crop', 'last_bell', `Last Bell: ${state.orchard.disposition}`);
  if (state.engine.waterPolicy) clue('misc', 'drop', `Water policy: ${state.engine.waterPolicy}`);
  const recent = state.film.ledger.slice(-3).reverse().map((e) => {
    const label = e.type.replaceAll('_', ' ');
    return `<div class="route-item"><strong>${esc(label)}</strong><small>Day ${e.day} • ${formatClock(e.minute)}</small></div>`;
  }).join('');
  const ready = leads.filter((l) => !l.complete && l.ready);
  const readyLead = ready[0];

  return `<div class="journal-grid">
    <div>
      <section class="journal-section">
        <h3>Threads <small>${leads.filter((l) => l.complete).length}/5 done</small></h3>
        ${threadCards}
      </section>
      <section class="journal-section">
        <h3>Recent</h3>
        <div class="route-list">${recent || '<div class="route-item">Nothing yet.</div>'}</div>
      </section>
    </div>
    <div>
      <section class="journal-section">
        <div class="sketch-card next-step-card">
          <span class="panel-kicker">${ci('misc', 'spark', 'ui-icon ci kicker-ic')} NEXT</span>
          <h4>${invitation.ready ? 'The invitation is open' : 'The route home is not ready yet'}</h4>
          ${readyLead?.scene?.hint ? `<p>${esc(readyLead.scene.hint)}</p>` : ''}
          ${ready.length ? `<div class="stamp-row" style="margin-top:10px">
            ${ready.slice(0, 3).map((l) => `<span class="ichip next-chip" style="border-color:${l.color}">${contentIcon('thread', l.thread.id, 'ui-icon ci', { mono: true })}<span>${l.scene.id} ready</span></span>`).join('')}
          </div>` : ''}
        </div>
      </section>
      <section class="journal-section">
        <h3>Found</h3>
        <div class="chiprow">${clueItems.join('') || `<span class="ichip">${ci('misc', 'cloud')}<span>Nothing yet</span></span>`}</div>
      </section>
      <section class="journal-section">
        <h3>Skills</h3>
        <div class="progress-list">
          ${Object.entries(state.skills).map(([id, skill]) => `<div class="progress-item ${skill.level > 1 ? 'done' : ''}"><span class="num">${ci('skill', id)}</span><span>${esc(id[0].toUpperCase() + id.slice(1))}</span><small>Lv ${skill.level} • ${skill.points}</small></div>`).join('')}
        </div>
      </section>
    </div>
  </div>`;
}

function renderGarden(state) {
  const previews = state.plots.map((p) => plotPreview(state, p.id));
  const can = waterCanState(state);
  const selected = state.inventory.selectedSeed || Object.keys(state.inventory.seeds).find((k) => state.inventory.seeds[k] > 0) || 'pocket_bean';
  const selCrop = CROPS[selected];
  const seedButtons = Object.entries(state.inventory.seeds).map(([id, count]) =>
    `<button class="seed-btn seed-tile ${selected === id ? 'selected' : ''}" data-select-seed="${id}">
      <span class="tile-art">${ci('crop', id)}</span>
      <span class="tile-copy"><strong>${esc(CROPS[id]?.name || id)}</strong><small>${CROPS[id]?.targetHours}h</small></span>
      <span class="count-badge" title="packets">${count}</span>
    </button>`,
  ).join('');
  const rows = state.plots.map((p, i) => {
    const v = previews[i];
    const moisture = Math.round(v.moisture * 100);
    const fit = v.fit == null ? '' : `<span class="tag ${v.fit > 0.9 ? '' : 'warn'}">${v.fit > 0.9 ? 'in band' : 'needs care'}</span>`;
    const wateredTag = v.wateredToday && v.state !== 'ripe' ? '<span class="tag">watered today</span>' : '';
    const care = v.state === 'ripe' ? 'harvest' : p.plant ? (v.wateredToday ? 'watered' : 'water') : 'plant';
    // An empty can disables the journal's Water button too, matching the
    // in-world prompt instead of offering a pour that only answers with a toast.
    const emptyCan = care === 'water' && (state.player.water || 0) <= 0;
    const careLabel = care === 'harvest' ? 'Harvest' : care === 'watered' ? 'Watered' : care === 'water' ? (emptyCan ? 'Empty can' : 'Water') : 'Plant';
    const careIcon = care === 'harvest' ? 'harvest' : care === 'watered' || care === 'water' ? 'water' : 'plant';
    const careAttrs = care === 'watered'
      ? `disabled title="One drink a day." aria-label="Watered today"`
      : emptyCan
        ? `disabled title="The watering can is empty. Refill it at the gutter or rain tank." aria-label="Empty can, refill at the gutter or rain tank"`
        : `data-plot-action="${care}"`;
    return `<tr class="${selected && p.unlocked ? '' : 'selected'}">
      <td data-label="Square"><span class="plot-swatch" style="background:${p.plant ? '#36776b' : '#936444'}">${v.cropId ? ci('crop', v.cropId, 'ui-icon ci plot-ic') : contentIcon('mark', 'open', 'ui-icon ci plot-ic')}</span><b class="plot-num">${i + 1}</b></td>
      <td data-label="Plant"><strong>${esc(v.cropName)}</strong><br><span class="tag">${esc(v.stage)}</span>${p.heat ? '<span class="tag">warm</span>' : ''}${fit}${wateredTag}</td>
      <td data-label="Moisture">${p.unlocked ? `<span class="moisture-bar"><i style="width:${moisture}%"></i></span>${moisture}%` : `<span class="locked-tag">${lockMark()}locked</span>`}</td>
      <td data-label="Growth">${p.unlocked ? `${Math.round(v.growth * 100)}%` : '·'}</td>
      <td data-label="Food">${p.unlocked ? `${Math.round(v.nutrients * 100)}%` : '·'}</td>
      <td data-label="Care">${p.unlocked ? `<button class="btn btn-small care-btn care-${care}${emptyCan ? ' care-empty' : ''}" ${careAttrs} data-plot-id="${p.id}">${pen(careIcon)}<span>${careLabel}</span></button>` : '·'}</td>
    </tr>`;
  }).join('');
  const itemChip = (kind, id, n) => `<span class="ichip item-chip">${ci(kind, id)}<span>${esc(CROPS[id]?.name || RECIPES[id]?.name || id)}</span><b>×${n}</b></span>`;
  const inventory = Object.entries(state.inventory.ingredients).filter(([, n]) => n > 0).map(([id, n]) => itemChip('crop', id, n)).join('') || '<span class="empty-item">Nothing yet.</span>';
  const meals = Object.entries(state.inventory.meals).filter(([, n]) => n > 0).map(([id, n]) => itemChip('recipe', id, n)).join('') || '<span class="empty-item">Nothing yet.</span>';
  const weather = weatherAt(state);
  const open = state.plots.filter((p) => p.unlocked).length;
  return `<div class="journal-grid">
    <div>
      <section class="journal-section">
        <h3>Garden <small>${open}/8 squares</small></h3>
        <div class="garden-legend" aria-label="Garden guide">
          <span class="ichip legend-chip">${ci('mark', 'open')}<span>Squares 1-4 are starters</span></span>
          <span class="ichip legend-chip">${ci('misc', 'drop')}<span>1 drink a day</span></span>
          <span class="ichip legend-chip">${ci('tab', 'garden')}<span>can: ${WATER_CAN_MAX} pours, then refill</span></span>
        </div>
        <table class="garden-table">
          <thead><tr><th>#</th><th>Plant</th><th>Moisture</th><th>Growth</th><th>Food</th><th>Care</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </section>
      <section class="journal-section">
        <h3>Bag <small>${Object.values(state.inventory.dryStorage).filter((n) => n > 0).length}/10</small></h3>
        <div class="chiprow">${inventory}</div>
      </section>
      <section class="journal-section">
        <h3>Dishes</h3>
        <div class="chiprow">${meals}</div>
      </section>
      <section class="journal-section">
        <h3>Graft bench</h3>
        ${(() => {
          const have = Object.entries(state.inventory.ingredients).filter(([, n]) => n > 0).map(([id]) => id);
          if (have.length < 2) return '<div class="route-item">Harvest two crops to unlock.</div>';
          return `<div class="form-row">
            <div class="form-field"><label for="graft-a">Parent one</label><select id="graft-a">${have.map((id) => `<option value="${id}">${esc(CROPS[id]?.name || id)}</option>`).join('')}</select></div>
            <div class="form-field"><label for="graft-b">Parent two</label><select id="graft-b">${have.slice(1).concat(have.slice(0, 1)).map((id) => `<option value="${id}">${esc(CROPS[id]?.name || id)}</option>`).join('')}</select></div>
          </div>
          <button class="btn btn-small" data-panel-action="graft">${pen('plant')}<span>Join graft</span></button>`;
        })()}
      </section>
    </div>
    <div>
      <section class="journal-section">
        <div class="sketch-card seed-drawer-card">
          <span class="drawer-art">${ci('crop', selected)}</span>
          <div>
            <span class="panel-kicker">SEED DRAWER</span>
            <h4>${esc(selCrop?.name || 'Choose a seed')}</h4>
            ${selCrop ? `<div class="chiprow">${chip('misc', 'drop', `water ${selCrop.water.join(' to ')}`)}${selCrop.light === 'shade' ? chip('misc', 'shade', 'shade') : chip('misc', 'sun', esc(selCrop.light))}${chip('misc', 'basket', `yield ${selCrop.yield}`)}</div>` : ''}
          </div>
        </div>
        <div class="seed-grid">${seedButtons}</div>
      </section>
      <section class="journal-section">
        <h3>Water</h3>
        <div class="progress-list">
          <div class="progress-item can-row ${can.tone}" data-water-state="${can.tone}"><span class="num">${pen('can')}</span><span>Can</span><small><span class="can-pips" aria-hidden="true">${can.pours.map((full) => `<i class="${full ? 'is-full' : ''}"></i>`).join('')}</span> ${esc(can.label)}</small></div>
          <div class="progress-item"><span class="num">${ci('building', 'cistern')}</span><span>Tank</span><small>${Math.floor(state.inventory.tank.charge)}/${state.inventory.tank.capacity} fills</small></div>
          <div class="progress-item"><span class="num">${ci('misc', 'cloud')}</span><span>${esc(weather.name)}</span><small>${weather.rain > 0 ? `${Math.round((weather.rain || 0) * 1000)} rain/h` : 'dry'}</small></div>
        </div>
        <p class="can-cue ${can.tone}"${can.empty ? ' role="status"' : ''}>${pen('can')}<span>${esc(can.cue)}</span></p>
      </section>
    </div>
  </div>`;
}

function renderHome(state) {
  const phaseNames = ['Cold bench', 'Shelter', 'Home', 'Civilization'];
  const structureRows = state.home.structures.map((b) => {
    const plan = BUILDINGS[b.planId];
    return `<div class="item-tile built-tile"><span class="tile-art">${ci('building', b.planId)}</span><div class="tile-copy"><strong>${esc(plan?.name || b.planId)}${b.loaned ? ' <small>loaned</small>' : ''}</strong><small>day ${b.builtDay}</small></div></div>`;
  }).join('') || '<div class="empty-item">None yet.</div>';
  const checklist = [
    ['recipe', 'warm_broth', 'Shared a meal', state.home.sharedMeals + state.home.packedMeals > 0],
    ['crop', 'pocket_bean', '2 fertile squares', state.home.twoFertilePlots],
    ['building', 'raised_bridge', 'Repaired route', state.home.repairedRoutes.includes('lift-glass') || state.home.repairedRoutes.includes('lift-cloth')],
    ['misc', 'drop', 'Gutter flowing', state.home.utilities.gutter],
    ['misc', 'flame', 'Warm pipes', state.home.utilities.heat],
    ['misc', 'drum', 'Survey drum', state.lungworks.drumRecovered],
    ['material', 'brace', 'Assembly table', state.home.assemblyTable],
    ['building', 'pavilion', 'Public service', Boolean(state.home.publicService)],
  ];
  const planCards = Object.entries(BUILDINGS).map(([id, b]) => {
    const unlocked = state.home.phase >= b.phase;
    return `<button class="plan-card plan-art-card ${unlocked ? '' : 'locked'}" data-plan="${id}" ${unlocked ? '' : 'disabled'}>
      <span class="plan-art">${ci('building', id)}</span>
      <h4>${esc(b.name)}</h4>
      <div class="plan-meta">${Object.entries(b.cost).map(([k, n]) => `<span class="ichip cost-chip">${ci('material', k)}<span>${n} ${esc(k)}</span></span>`).join('')}${b.loan ? '<span class="ichip">loaner</span>' : ''}</div>
      <div class="plan-foot"><span class="tag">${b.w} × ${b.d}</span><span class="tag ${unlocked ? '' : 'warn'}">${unlocked ? '' : lockMark()}phase ${b.phase}</span></div>
    </button>`;
  }).join('');
  return `<div class="journal-grid">
    <div>
      <section class="journal-section">
        <h3>${esc(displayHome(state))} <small>phase ${state.home.phase} • ${phaseNames[state.home.phase]}</small></h3>
        <div class="progress-list">
          ${checklist.map(([kind, id, label, done]) => `<div class="progress-item check-row ${done ? 'done' : ''}"><span class="num">${done ? pen('confirm') : ci(kind, id)}</span><span>${esc(label)}</span><small class="state-pill ${done ? 'on' : ''}">${done ? 'done' : 'open'}</small></div>`).join('')}
        </div>
      </section>
    </div>
    <div>
      <section class="journal-section">
        <h3>Built</h3>
        <div class="item-grid">${structureRows}</div>
      </section>
    </div>
  </div>
  <section class="journal-section">
    <h3>Plans</h3>
    <div class="plan-grid">${planCards}</div>
  </section>`;
}

function renderRecipes(state) {
  return `<div class="notice">${contentIcon('tab', 'kitchen', 'ui-icon ci notice-ic')}<span>One bonus per meal. Newest wins.</span></div>
    <div class="recipe-grid">${Object.entries(RECIPES).map(([id, r]) => {
      const check = canCook(state, id);
      const owned = state.inventory.meals[id] || 0;
      return `<article class="recipe-card ${check.ok ? 'cookable' : ''}">
        <div class="card-head">
          <span class="plan-art dish-art">${ci('recipe', id)}</span>
          <div class="card-head-copy">
            <span class="panel-kicker">${r.hunger} HUNGER • ${esc(r.effect)}</span>
            <h4>${esc(r.name)}</h4>
          </div>
          ${owned ? `<span class="count-badge" title="in the bag">${owned}</span>` : ''}
        </div>
        <div class="plan-meta">${Object.entries(r.inputs).map(([k, n]) => `<span class="ichip cost-chip ${check.ok ? '' : 'missing'}">${ci('crop', k)}<span>${n} ${esc(CROPS[k]?.name || k.replaceAll('_', ' '))}</span></span>`).join('')}</div>
        <div class="card-actions">
          <button class="btn btn-small" data-cook="${id}" ${check.ok ? '' : 'disabled'}>${contentIcon('tab', 'kitchen', 'ui-icon ci btn-ic')}<span>${check.ok ? 'Cook one' : esc(check.reason)}</span></button>
          ${owned > 0 ? `<button class="btn btn-small" data-serve="${id}">${contentIcon('misc', 'spark', 'ui-icon ci btn-ic')}<span>Serve two (${owned})</span></button>` : ''}
        </div>
      </article>`;
    }).join('')}</div>`;
}

function renderField(state) {
  const entries = Object.entries(SPECIES);
  const seenEntries = entries.filter(([id]) => Boolean(state.world.speciesSeen?.[id]));
  const unseenEntries = entries.filter(([id]) => !state.world.speciesSeen?.[id]);
  const seenCards = seenEntries.map(([id, s]) => `<article class="field-card seen">
      <div class="card-head">
        <span class="plan-art species-art">${ci('species', id)}</span>
        <div class="card-head-copy"><span class="panel-kicker">SEEN</span><h4>${esc(s.name)}</h4></div>
      </div>
      <div class="plan-meta"><span class="ichip">${ci('misc', 'eye')}<span>${esc(s.habitat)}</span></span></div>
      <details class="entry-more"><summary>Field notes</summary><p>${esc(s.tell)}</p><p>${esc(s.link)}</p></details>
    </article>`).join('');
  // Unseen neighbours wait as one quiet reminder with hints tucked away,
  // instead of a wall of "not yet met" cards. The guide fills in as the
  // keeper actually meets things.
  const unseenSummary = unseenEntries.length ? `<article class="field-card unseen-summary">
      <div class="card-head">
        <span class="plan-art species-art">${contentIcon('mark', 'hidden', 'ui-icon ci art')}</span>
        <div class="card-head-copy"><span class="panel-kicker">STILL TO MEET</span><h4>${unseenEntries.length} unseen neighbour${unseenEntries.length === 1 ? '' : 's'}</h4></div>
      </div>
      <details class="entry-more"><summary>Hints</summary>${unseenEntries.map(([, s]) => `<p><strong>${esc(s.name)}:</strong> ${esc(s.tell)}</p>`).join('')}</details>
    </article>` : '';
  const speciesCards = seenCards + unseenSummary;
  const people = Object.values(RESIDENTS).map((r) => {
    const rs = state.residents?.[r.id];
    const met = Boolean(rs && ((rs.lastSeenDay || 0) > 0 || (rs.trust || 0) > 0));
    return `<div class="person-card">
      <span class="tile-art">${met ? ci('person', r.id) : contentIcon('mark', 'hidden', 'ui-icon ci art')}</span>
      <div class="tile-copy">
        <strong>${esc(r.name)} <small>${esc(r.role)}</small></strong>
        ${met
          ? `<div class="chiprow"><span class="ichip"><b class="ichip-k">wants</b><span>${esc(r.wants)}</span></span><span class="ichip"><b class="ichip-k">fears</b><span>${esc(r.fear)}</span></span></div>`
          : '<span class="ichip"><span>Not met yet</span></span>'}
      </div>
    </div>`;
  }).join('');
  const optional = Object.entries(OPTIONAL_QUESTS).map(([id, q]) => `<div class="person-card">
    <span class="tile-art">${ci('region', q.region)}</span>
    <div class="tile-copy">
      <strong>${esc(q.name)} <small>${esc(REGIONS[q.region].name)}</small></strong>
      <details class="entry-more"><summary>Steps</summary><p>${esc(q.steps.join(' → '))}</p></details>
      <span class="ichip">${ci('misc', 'spark')}<span>${esc(q.reward)}</span></span>
    </div>
  </div>`).join('');
  return `<div class="journal-section"><h3>Neighbours</h3><div class="field-grid">${speciesCards}</div></div>
    <div class="journal-grid two-equal">
      <section class="journal-section"><h3>Residents</h3><div class="person-list">${people}</div></section>
      <section class="journal-section"><h3>Expeditions</h3><div class="person-list">${optional}</div></section>
    </div>`;
}

const TICKETS_PREVIEW = 6;

function renderTickets(state, showAll = false) {
  const views = achievementViews(state, state.achievements.spoilers);
  const earned = views.filter((v) => v.earned).length;
  const secretLeft = views.filter((v) => v.hidden && !v.earned).length;
  const catColors = { rust: '#b95a3f', jade: '#428c72', saffron: '#c7a32e', cobalt: '#4c65a0', copper: '#a85e45', night: '#3c426a' };
  // Stamped tickets come first; the rest wait in a tidy pile of six until
  // the player asks for the whole drawer.
  const ordered = [...views.filter((v) => v.earned), ...views.filter((v) => !v.earned)];
  const shown = showAll ? ordered : ordered.slice(0, Math.max(TICKETS_PREVIEW, earned));
  const hiddenCount = ordered.length - shown.length;
  const ticket = (a) => `<article class="ticket ${a.earned ? 'earned' : ''} ${a.hidden && !a.earned ? 'mystery' : ''}">
      <span class="ticket-art">${a.earned ? ci('ticket', 'earned') : a.hidden ? contentIcon('mark', 'locked', 'ui-icon ci art') : ci('ticket', 'hidden')}</span>
      <span class="badge-cat" style="background:${catColors[a.category] || '#888'}"></span>
      <span class="ticket-num">${a.id}</span>
      <strong>${esc(a.earned ? a.name : a.displayName)}</strong>
      ${a.earned
        ? `<small>${esc(a.criteria)}</small><span class="earned-stamp">${pen('confirm')} STAMPED</span>`
        : a.hidden
          ? '<small class="ticket-mystery">Secret</small>'
          : `<details class="ticket-how"><summary>How</summary><p>${esc(a.criteria)}</p></details>`}
    </article>`;
  const moreRow = ordered.length > TICKETS_PREVIEW
    ? `<div class="ticket-more-row">
        <button class="btn btn-small" data-ticket-toggle aria-expanded="${showAll}">${showAll ? 'Show fewer' : `Show all ${ordered.length}`}</button>
      </div>`
    : '';
  return `<div class="ticket-progress">
      <div class="ticket-progress-copy"><span class="tile-art round">${ci('tab', 'tickets')}</span><div><span class="panel-kicker">${earned}/${views.length} STAMPED</span>${secretLeft ? `<p class="field-note">${secretLeft} secret${secretLeft === 1 ? '' : 's'} left</p>` : ''}</div></div>
      <label class="inline-check"><input type="checkbox" data-setting="spoilers" ${state.achievements.spoilers ? 'checked' : ''}> Reveal hidden names</label>
    </div>
    <div class="ticket-grid">${shown.map(ticket).join('')}</div>
    ${moreRow}`;
}

function renderFilmTab(state) {
  const hasFilm = Boolean(state.engine.finalCommitted);
  if (!hasFilm) {
    return `<div class="empty-state">
      <span class="empty-art">${ci('tab', 'film')}</span>
      <strong>The film room opens on the last evening</strong>
      <div class="stamp-row" style="justify-content:center">
        <span class="fact-stamp">350 seconds</span><span class="fact-stamp">36 slots</span><span class="fact-stamp">24 fps</span><span class="fact-stamp">48 kHz stereo</span>
      </div>
    </div>`;
  }
  const edit = buildFilmEdit(state);
  const check = validateEdit(edit);
  return `<div class="journal-grid">
    <div>
      <section class="journal-section">
        <div class="sketch-card">
          <span class="panel-kicker">${ci('tab', 'film', 'ui-icon ci kicker-ic')} ${check.ok ? 'READY TO SCREEN' : 'EDIT HAS A PROBLEM'} • ${edit.id}</span>
          <h4>${esc(edit.subtitle)}</h4>
          <div class="btn-row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
            <button class="btn btn-primary" data-film-action="play">Play the film</button>
            <button class="btn btn-small" data-film-action="credit">Credit</button>
            <button class="btn btn-small" data-film-action="export">Export</button>
          </div>
        </div>
      </section>
      <section class="journal-section">
        <details class="entry-more film-shots"><summary>36 shots</summary>
          <div class="route-list">${edit.slots.map((s) => `<div class="route-item"><strong>${String(Math.floor(s.start / 60)).padStart(2, '0')}:${String(s.start % 60).padStart(2, '0')} to ${String(Math.floor(s.end / 60)).padStart(2, '0')}:${String(s.end % 60).padStart(2, '0')} • ${esc(s.title)}</strong>${esc(s.caption)}</div>`).join('')}</div>
        </details>
      </section>
    </div>
    <div>
      <section class="journal-section">
        <details class="entry-more film-desc"><summary>Public description</summary>
          <h4>${esc(edit.metadata.title)}</h4>
          <p style="white-space:pre-line">${esc(edit.metadata.description)}</p>
        </details>
      </section>
      <section class="journal-section">
        <h3>Credit</h3>
        <div class="stamp-row">
          <span class="fact-stamp">${edit.voiceCues.length} voice windows</span>
          <span class="fact-stamp">${edit.frames} frames</span>
          <span class="fact-stamp">${edit.audioFrames.toLocaleString()} samples</span>
        </div>
      </section>
    </div>
  </div>`;
}

export function settingsSections(s) {
  const rowIcon = (kind, id) => `<span class="row-ic">${ci(kind, id)}</span>`;
  const toggleRow = (key, label, note, iconKind, iconId) => `<div class="setting-row">${rowIcon(iconKind, iconId)}<div><span class="setting-label">${label}</span>${note ? `<small>${note}</small>` : ''}</div><label class="toggle"><input data-setting="${key}" type="checkbox" ${s[key] ? 'checked' : ''}><span></span></label></div>`;
  return `
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('tab', 'guide')}</span>Reading</h3>
      <div class="setting-row">${rowIcon('misc', 'spark')}<div><label for="set-text">Text size</label></div><input id="set-text" data-setting="textScale" type="range" min="0.8" max="2" step="0.1" value="${s.textScale}" aria-label="Text size"></div>
      ${toggleRow('showButtonLabels', 'Button labels', '', 'misc', 'hand')}
      ${toggleRow('highContrast', 'High contrast', '', 'misc', 'eye')}
      ${toggleRow('reducedMotion', 'Reduced motion', '', 'tab', 'film')}
      ${toggleRow('reducedFlashes', 'Reduced flashes', '', 'misc', 'sun')}
      ${toggleRow('captions', 'Captions', '', 'misc', 'voice')}
      ${toggleRow('soundDescriptions', 'Sound descriptions', '', 'misc', 'note')}
    </section>
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('misc', 'hand')}</span>Controls</h3>
      <div class="setting-row">${rowIcon('misc', 'hand')}<div><label for="set-hand">Stick side</label></div><select id="set-hand" data-setting="handedness"><option value="right" ${s.handedness === 'right' ? 'selected' : ''}>Left stick</option><option value="left" ${s.handedness === 'left' ? 'selected' : ''}>Right stick</option></select></div>
      ${toggleRow('touchControls', 'Touch controls', '', 'misc', 'hand')}
      ${toggleRow('holdToCharge', 'Hold to charge', '', 'misc', 'flame')}
      ${toggleRow('timingAssist', 'Timing assist', '', 'misc', 'spark')}
      ${toggleRow('aimAssist', 'Aim assist', '', 'thread', 'I')}
      ${toggleRow('warningAssist', 'Warning assist', '', 'misc', 'eye')}
      <div class="setting-row">${rowIcon('tab', 'settings')}<div><label for="set-quality">Art quality</label></div><select id="set-quality" data-setting="quality"><option value="low" ${s.quality === 'low' ? 'selected' : ''}>Low</option><option value="medium" ${s.quality === 'medium' ? 'selected' : ''}>Medium</option><option value="high" ${s.quality === 'high' ? 'selected' : ''}>High</option><option value="ultra" ${s.quality === 'ultra' ? 'selected' : ''}>Ultra</option></select></div>
    </section>
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('misc', 'volume')}</span>Mix</h3>
      ${[['master', 'misc', 'volume'], ['music', 'misc', 'note'], ['effects', 'misc', 'spark'], ['ambience', 'misc', 'cloud'], ['voice', 'misc', 'voice']].map(([k, kind, ic]) => `<div class="setting-row">${rowIcon(kind, ic)}<div><label for="vol-${k}">${k[0].toUpperCase() + k.slice(1)}</label></div><input id="vol-${k}" data-setting="volume.${k}" type="range" min="0" max="1" step="0.05" value="${s.volume[k]}" aria-label="${k} volume"></div>`).join('')}
    </section>`;
}

export function renderTitleSettings(settings) {
  return {
    kicker: 'SETTINGS',
    title: 'Settings',
    tabs: '',
    content: `<div class="settings-grid">${settingsSections(settings || {})}</div>`,
    footer: `<span class="fact-stamp">Saved on this device</span><button class="btn btn-primary" data-panel-action="close">Back</button>`,
  };
}

export function renderSettings(state) {
  const s = state.settings;
  return `<div class="settings-grid">${settingsSections(s)}
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('tab', 'tickets')}</span>Save</h3>
      <div class="kbd-row"><span><kbd>WASD</kbd>move</span><span><kbd>Shift</kbd>sprint</span><span><kbd>E</kbd>use</span><span><kbd>Q</kbd>tools</span><span><kbd>C</kbd>inspect</span><span><kbd>Space</kbd>evade</span><span><kbd>J</kbd>journal</span><span><kbd>M</kbd>map</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="btn btn-small" data-panel-action="save-now">${pen('confirm')} Save now</button>
        <button class="btn btn-small" data-panel-action="export-save">Export save</button>
        <button class="btn btn-small" data-panel-action="import-save">Import save</button>
        <button class="btn btn-small" data-panel-action="to-title">${contentIcon('tab', 'tickets', 'ui-icon ci btn-ic')}<span>Ticket desk</span></button>
      </div>
    </section>
  </div>`;
}

// ---------- Railway atlas: hand-inked valley map ----------

const ATLAS_CSS = `<style>
/* Ripped parchment sheet: a deckled torn edge (no frame, no straight sides) and
   a paper shadow that follows the tear. */
.atl-wrap {
  position: relative; min-width: 0; display: flex;
  filter: drop-shadow(0 3px 0 rgba(96, 64, 34, 0.3)) drop-shadow(0 12px 16px rgba(60, 40, 20, 0.3));
}
.atl-wrap > .atl-board { flex: 1 1 auto; min-width: 0; }
.atl-board.map-board {
  position: relative; overflow: hidden; border: 0; border-radius: 0; isolation: isolate;
  clip-path: polygon(
    0.9% 3.4%, 3.6% 1.5%, 6.8% 2.5%, 10.4% 0.7%, 14.6% 2.2%, 19% 0.8%, 23.6% 2.6%, 28.2% 0.6%, 33% 2.1%, 38.4% 0.7%, 43.6% 2.4%, 49% 0.8%, 54.4% 2.5%, 59.8% 0.6%, 65.4% 2.2%, 70.8% 0.9%, 76.2% 2.6%, 81.6% 0.7%, 86.8% 2.2%, 91.8% 0.8%, 96% 2.5%, 98.8% 1.5%, 99.7% 5.2%,
    98.4% 10.6%, 99.8% 16.4%, 98.5% 22.6%, 99.8% 29%, 98.3% 35.4%, 99.7% 42%, 98.4% 48.6%, 99.8% 55%, 98.3% 61.4%, 99.7% 68%, 98.4% 74.4%, 99.8% 81%, 98.3% 87.4%, 99.6% 93.6%,
    97.6% 97.6%, 93.2% 99.3%, 88% 97.8%, 82.4% 99.4%, 76.8% 97.9%, 71.2% 99.5%, 65.4% 98%, 59.8% 99.6%, 54% 98%, 48.4% 99.5%, 42.8% 97.9%, 37.2% 99.4%, 31.6% 98%, 26% 99.6%, 20.4% 98%, 14.8% 99.5%, 9.6% 97.8%, 5.4% 99.2%, 2.2% 96.4%,
    3.1% 90%, 1.3% 83.4%, 2.9% 76.8%, 1.4% 70.4%, 3% 63.8%, 1.3% 57.4%, 2.9% 50.8%, 1.4% 44.4%, 3% 37.8%, 1.3% 31.4%, 2.8% 24.8%, 1.4% 18.4%, 2.9% 11.8%, 1.4% 6.6%
  );
  background:
    radial-gradient(90% 120% at 12% 6%, rgba(255, 252, 238, 0.92), transparent 48%),
    radial-gradient(70% 80% at 88% 90%, rgba(146, 98, 50, 0.34), transparent 62%),
    radial-gradient(42% 52% at 76% 22%, rgba(160, 104, 48, 0.2), transparent 70%),
    radial-gradient(36% 46% at 20% 82%, rgba(120, 82, 44, 0.22), transparent 72%),
    radial-gradient(24% 28% at 58% 96%, rgba(110, 72, 36, 0.2), transparent 74%),
    linear-gradient(164deg, #f8eed6 0%, #f1e0bd 52%, #e5cda2 100%);
  box-shadow: none;
}
.atl-board.map-board::after { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: -1;
  background:
    linear-gradient(90deg, rgba(255, 250, 236, 0.36), transparent 5%, transparent 95%, rgba(120, 80, 40, 0.24)),
    linear-gradient(180deg, rgba(255, 250, 236, 0.34), transparent 6%, transparent 94%, rgba(110, 72, 36, 0.28));
}
.atl-art { position: absolute; inset: 0; pointer-events: none; border-radius: inherit; overflow: hidden; }
.atl-art svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.atl-board .atl-routes { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.atl-board .atl-banner { position: absolute; inset: auto; left: 50%; top: 1.4%; width: 40%; height: 13%; transform: translateX(-50%); overflow: visible; pointer-events: none; }
.atl-board .atl-compass { position: absolute; inset: auto; left: 29%; top: 78%; width: 11%; height: 18%; overflow: visible; pointer-events: none; }
/* Ink labels pinned onto the atlas paper. Each stop is a small painted
   emblem stamp pinned to the sheet with its name on a torn slip beneath it.
   A slip is only as wide as its name (no icon beside the text), so the ten
   names keep clear of one another across the map at every window size.
   Status is carried by the emblem and the slip: a padlock and dashed slip
   when the route is shut, a tick blot when visited, an amber slip when open,
   and a little ribbon over the current stop. The status words stay in the
   DOM for screen readers. */
.atl-board .map-node {
  display: flex; flex-direction: column; align-items: center; gap: 0;
  width: max-content; max-width: none; min-width: 0; padding: 0; border: 0;
  background: none; box-shadow: none; cursor: pointer; text-align: center; color: #2a3448;
  transform: translate(-50%, -50%) rotate(var(--tilt, 0deg));
  transform-origin: 50% 40%;
  transition: transform 150ms ease;
  z-index: 2;
}
.atl-board .map-node .map-node-icon {
  position: relative; z-index: 1; flex: 0 0 auto;
  width: 40px; height: 40px; display: grid; place-items: center;
  border-radius: 46% 54% 48% 52% / 52% 48% 54% 46%;
  background: radial-gradient(circle at 34% 26%, #fffaf0 0%, #f6e6c4 58%, #e6c98f 100%);
  border: 1.6px solid rgba(140, 96, 54, 0.5);
  box-shadow: 2px 3px 0 rgba(122, 74, 46, 0.26), 0 5px 9px rgba(79, 54, 32, 0.18);
  transition: box-shadow 150ms ease, border-color 150ms ease;
}
.atl-board .map-node .map-node-icon .ci { width: 27px; height: 27px; }
.atl-board .map-node .map-node-copy {
  display: block; position: relative; z-index: 2; margin-top: -4px;
  padding: 2px 9px 3px; border-radius: 9px 13px 8px 12px / 12px 8px 13px 9px;
  background: #fbf1d8; border: 1.5px solid #8a5f3e;
  box-shadow: 2px 3px 0 rgba(122, 74, 46, 0.26), 0 6px 11px rgba(79, 54, 32, 0.14);
  transition: background 150ms ease, border-color 150ms ease, box-shadow 150ms ease;
}
.atl-board .map-node strong {
  display: block; font-family: var(--serif); font-weight: 700; font-size: 0.82rem;
  line-height: 1.05; color: inherit; white-space: nowrap; overflow-wrap: normal;
}
.atl-board .map-node small.node-status {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0;
  overflow: hidden; clip-path: inset(50%); white-space: nowrap;
}
/* A locked stop is its padlock emblem alone: the caption that the narrow list
   layouts print under the lock stays out of the pinned sheet. */
.atl-board .map-node .map-node-copy.is-lock-only { display: none; }
.atl-board .map-node.state-current { z-index: 3; }
.atl-board .map-node.state-current .map-node-icon {
  border-color: #ad563e;
  background: radial-gradient(circle at 34% 26%, #fffdf2 0%, #ffe9bd 60%, #f0cd8f 100%);
  box-shadow: 0 0 0 4px rgba(173, 86, 62, 0.16), 2px 3px 0 rgba(122, 74, 46, 0.26), 0 6px 10px rgba(79, 54, 32, 0.18);
}
.atl-board .map-node.state-current .map-node-icon::before {
  content: "you are here"; position: absolute; left: 50%; top: -12px; transform: translateX(-50%) rotate(-3deg);
  padding: 1px 7px 2px; border-radius: 6px 9px 5px 8px / 8px 5px 9px 6px;
  font-family: var(--sans); font-size: 0.46rem; font-weight: 800; letter-spacing: 0.06em; line-height: 1.2;
  text-transform: uppercase; white-space: nowrap; color: #fff6e2; background: #ad563e;
  box-shadow: 1px 2px 0 rgba(74, 36, 20, 0.3); pointer-events: none;
}
.atl-board .map-node.state-current .map-node-copy { border: 2px solid #ad563e; background: #fff0d0; }
.atl-board .map-node.state-visited .map-node-copy { border-color: #4f8a7a; }
.atl-board .map-node.state-visited .map-node-icon::after {
  content: "✓"; position: absolute; right: -7px; top: -6px; min-width: 13px; padding: 0 3px 1px;
  border-radius: 46% 54% 48% 52% / 52% 48% 54% 46%; background: #f6ead0; border: 1.2px solid #4f8a7a;
  font-family: var(--sans); font-size: 0.56rem; font-weight: 800; line-height: 1.15; color: #2f6b5e; text-align: center;
}
.atl-board .map-node.state-open .map-node-copy { border-color: #b07e2f; }
/* Shut routes: the sheet fades .map-node.locked to 62% and greys it, which
   on the atlas let the drawn mountains and trees show through the name. Keep
   the node solid, hold the padlock in a cool grey emblem, and give its slip
   the same opaque paper as every other stop with a clear dashed edge. */
.atl-board .map-node.locked { opacity: 1; filter: none; cursor: pointer; }
.atl-board .map-node.locked .map-node-icon {
  filter: none; opacity: 1; color: #4f4739;
  background: radial-gradient(circle at 34% 26%, #fdfaf2 0%, #efe8d9 58%, #d9ceba 100%);
  border-color: #9b8a72;
  box-shadow: 2px 3px 0 rgba(98, 84, 66, 0.24), 0 5px 9px rgba(79, 54, 32, 0.16);
}
.atl-board .map-node.locked .map-node-copy {
  border-style: dashed; border-color: #93816a; background: #f0e4cb;
  color: #463e32; box-shadow: 2px 3px 0 rgba(106, 88, 66, 0.24), 0 5px 9px rgba(79, 54, 32, 0.1);
}
.atl-board .map-node.locked:hover .map-node-copy { border-color: #8a6a4c; }
.atl-board .map-node:hover { transform: translate(-50%, -54%) rotate(0deg); z-index: 6; }
.atl-board .map-node:hover .map-node-icon, .atl-board .map-node:hover .map-node-copy { border-color: #a2513a; }
.atl-board .map-node:hover .map-node-copy { background: #fff7e4; box-shadow: 2px 5px 0 rgba(122, 74, 46, 0.28), 0 10px 16px rgba(79, 54, 32, 0.18); }
.atl-board .map-node.locked:hover .map-node-icon { border-color: #a2513a; }
.atl-board .map-node.locked:hover .map-node-copy {
  border-color: #8a6a4c; background: #f8eedb;
  box-shadow: 2px 4px 0 rgba(106, 88, 66, 0.26), 0 8px 13px rgba(79, 54, 32, 0.16);
}
.atl-board .map-node.is-picked { z-index: 4; }
.atl-board .map-node.is-picked .map-node-copy { border-color: #ad563e; box-shadow: 0 0 0 3px rgba(173, 86, 62, 0.16), 2px 4px 0 rgba(122, 74, 46, 0.24); }
.atl-board .map-node.is-picked .map-node-icon { border-color: #ad563e; box-shadow: 0 0 0 3px rgba(173, 86, 62, 0.18), 2px 3px 0 rgba(122, 74, 46, 0.26); }
.atl-board .map-node.is-picked.locked .map-node-copy { background: #f3e7d0; border-color: #8a6a4c; }
.atl-board .map-node:focus-visible { outline: none; }
.atl-board .map-node:focus-visible .map-node-copy { outline: 2.5px dashed #a8442c; outline-offset: 3px; }
.atl-board .map-node:focus-visible .map-node-icon { outline: 2.5px dashed #a8442c; outline-offset: 3px; }
/* Detail column */
.map-detail.atl-detail { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.map-detail .map-detail-head { align-items: center; gap: 14px; margin-bottom: 0; }
.map-detail .map-emblem {
  width: 72px; height: 72px; flex: 0 0 auto; display: grid; place-items: center;
  border-radius: 44% 56% 48% 52% / 54% 46% 54% 46%;
  background: radial-gradient(circle at 34% 26%, #fffaf0 0%, #f4e2bd 56%, #e2c389 100%);
  border: 2px solid #c79a5e; box-shadow: 0 4px 10px rgba(79, 54, 32, 0.16), inset 0 0 0 4px rgba(255, 255, 255, 0.5);
}
.map-detail .map-emblem .ci { width: 44px; height: 44px; }
.map-detail .map-emblem.is-locked {
  background: radial-gradient(circle at 34% 26%, #fdfaf2 0%, #efe8d9 58%, #d9ceba 100%);
  border-color: #9b8a72; color: #4f4739;
}
.map-detail .map-title-row { min-width: 0; }
.map-detail .map-title-row .map-tag {
  display: inline-block; background: rgba(173, 86, 62, 0.12); border: 1px solid rgba(173, 86, 62, 0.3);
  border-radius: 10px 13px 9px 12px / 12px 9px 13px 10px; padding: 2px 10px; font-size: 0.6rem;
}
.map-detail .map-title-row h3 { margin: 5px 0 0; text-wrap: balance; }
.map-detail .detail-tagline { margin: 0; font-family: var(--hand); font-weight: 700; font-size: 1.18rem; line-height: 1.2; color: #5c4a38; }
.map-detail .detail-tagline strong { color: #3a2c1f; font-weight: 700; }
.map-detail .palette-row { display: flex; align-items: center; gap: 7px; }
.map-detail .palette-dot {
  display: block; width: 19px; height: 19px; background: var(--c);
  border-radius: 46% 54% 48% 52% / 52% 48% 54% 46%;
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.55), 0 1px 3px rgba(60, 40, 20, 0.25);
}
.map-detail .detail-meta { margin-left: 6px; font-family: var(--sans); font-size: 0.6rem; letter-spacing: 0.07em; text-transform: uppercase; color: #8a7a66; font-weight: 800; }
.map-detail .leads-card-sheet {
  position: relative; padding: 15px 14px 12px;
  border-radius: 14px 20px 12px 18px / 18px 12px 20px 14px;
  background: #fffaf0; border: 1.5px solid rgba(120, 86, 52, 0.28); box-shadow: 0 4px 12px rgba(79, 54, 32, 0.08);
}
.map-detail .leads-card-tape {
  position: absolute; top: -8px; left: 16px; width: 48px; height: 14px;
  background: rgba(226, 172, 82, 0.5); transform: rotate(-4deg);
  border-radius: 5px 7px 4px 8px / 7px 5px 8px 4px; box-shadow: 0 1px 2px rgba(60, 40, 20, 0.15);
}
.map-detail .leads-card-sheet .lead-mini-list { margin-top: 6px; }
.map-detail .map-notice { margin: 0; }
.map-detail .travel-btn { width: 100%; }
.map-detail .travel-btn.is-here, .map-detail .travel-btn.is-here:disabled {
  width: 100%; background: #f2e5cb; color: #6a4d35; border: 1.5px dashed #b08a5c;
  box-shadow: none; transform: rotate(-1.1deg); cursor: default; opacity: 1;
}
/* Narrow screens: a torn strip of the painted atlas sits on top of the ink
   labels so the map is still a map on a phone. */
/* Tablet and small desktop: the atlas gets the full width above its detail
   column so the ink slips never squeeze into each other. */
@media (min-width: 761px) and (max-width: 1024px) {
  .map-layout { grid-template-columns: 1fr; }
  .map-detail.atl-detail { padding-left: 0; }
}
/* Narrow screens: a torn strip of the painted atlas sits on top of the ink
   labels so the map is still a map on a phone. */
@media (max-width: 760px), (max-height: 520px) and (orientation: landscape) {
  .map-board.atl-board { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 8px; padding: 0 10px 12px; min-height: 0; overflow: hidden; }
  .map-board.atl-board .atl-art { display: block; position: relative; inset: auto; flex: 0 0 calc(100% + 20px); height: 190px; margin: 0 -10px; border-radius: 0; overflow: hidden; }
  .map-board.atl-board .atl-art > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .map-board.atl-board .atl-banner { display: block; top: 4px; left: 50%; width: min(60%, 200px); height: 58px; }
  .map-board.atl-board .atl-compass { display: block; left: 6px; top: 112px; width: 62px; height: 84px; }
  .map-board.atl-board .map-node {
    position: static !important; inset: auto !important; transform: none !important;
    flex-direction: row; align-items: center; gap: 7px; text-align: left;
    width: calc(50% - 4px); max-width: none; min-width: 0; min-height: 54px; padding: 5px 9px 6px 6px;
    border-radius: 16px 20px 14px 22px / 20px 14px 22px 16px;
    background: #fbf1d8; border: 1.5px solid #8a5f3e;
    box-shadow: 2px 3px 0 rgba(122, 74, 46, 0.28), 0 7px 14px rgba(79, 54, 32, 0.16);
  }
  .map-board.atl-board .map-node:hover { transform: none; }
  .map-board.atl-board .map-node .map-node-icon { width: 28px; height: 28px; }
  .map-board.atl-board .map-node .map-node-icon .ci { width: 19px; height: 19px; }
  .map-board.atl-board .map-node .map-node-icon::before, .map-board.atl-board .map-node .map-node-icon::after { content: none; }
  .map-board.atl-board .map-node .map-node-copy { margin-top: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; }
  .map-board.atl-board .map-node .map-node-copy.is-lock-only { display: block; flex: 1 1 auto; min-width: 0; white-space: nowrap; }
  .map-board.atl-board .map-node.locked .map-node-copy.is-lock-only .node-status {
    position: static; display: block; width: auto; height: auto; margin: 0; padding: 0;
    overflow: visible; clip-path: none; white-space: nowrap; color: #6c665a; font-size: 0.62rem; line-height: 1.2;
  }
  .map-board.atl-board .map-node strong { font-size: 0.92rem; white-space: normal; overflow-wrap: anywhere; }
  .map-board.atl-board .map-node small.node-status {
    position: static; display: block; width: auto; height: auto; margin: 1px 0 0; padding: 0;
    overflow: visible; clip-path: none; white-space: normal;
    font-family: var(--sans); font-size: 0.58rem; font-weight: 700; letter-spacing: 0.02em; line-height: 1.2;
  }
  .map-board.atl-board .map-node.locked {
    background: #f0e4cb; border-style: dashed; border-color: #93816a;
    color: #463e32; box-shadow: 2px 3px 0 rgba(106, 88, 66, 0.24), 0 5px 9px rgba(79, 54, 32, 0.1);
  }
  .map-board.atl-board .map-node.state-current { background: #fff0d0; border: 2px solid #ad563e; }
  .map-board.atl-board .map-node.is-picked .map-node-copy { box-shadow: none; }
  .map-detail .map-emblem { width: 54px; height: 54px; }
  .map-detail .map-emblem .ci { width: 34px; height: 34px; }
}
@media (max-width: 420px) {
  .map-board.atl-board .atl-art { height: 176px; }
  .map-board.atl-board .atl-compass { top: 98px; width: 54px; height: 74px; }
}
/* Large text: the same torn strip and slip list as the phone layout, so
   the art and names stay clear at every text size. */
.map-layout.atl-list-layout { grid-template-columns: 1fr; }
.map-layout.atl-list-layout .map-detail.atl-detail { padding-left: 0; }
  .map-board.atl-board.atl-list { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 8px; padding: 0 10px 12px; min-height: 0; overflow: hidden; }
  .map-board.atl-board.atl-list .atl-art { display: block; position: relative; inset: auto; flex: 0 0 calc(100% + 20px); height: 190px; margin: 0 -10px; border-radius: 0; overflow: hidden; }
  .map-board.atl-board.atl-list .atl-art > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .map-board.atl-board.atl-list .atl-banner { display: block; top: 4px; left: 50%; width: min(60%, 200px); height: 58px; }
  .map-board.atl-board.atl-list .atl-compass { display: block; left: 6px; top: 112px; width: 62px; height: 84px; }
  .map-board.atl-board.atl-list .map-node {
    position: static !important; inset: auto !important; transform: none !important;
    flex-direction: row; align-items: center; gap: 7px; text-align: left;
    width: calc(50% - 4px); max-width: none; min-width: 0; min-height: 54px; padding: 5px 9px 6px 6px;
    border-radius: 16px 20px 14px 22px / 20px 14px 22px 16px;
    background: #fbf1d8; border: 1.5px solid #8a5f3e;
    box-shadow: 2px 3px 0 rgba(122, 74, 46, 0.28), 0 7px 14px rgba(79, 54, 32, 0.16);
  }
  .map-board.atl-board.atl-list .map-node:hover { transform: none; }
  .map-board.atl-board.atl-list .map-node .map-node-icon { width: 28px; height: 28px; }
  .map-board.atl-board.atl-list .map-node .map-node-icon .ci { width: 19px; height: 19px; }
  .map-board.atl-board.atl-list .map-node .map-node-icon::before, .map-board.atl-board.atl-list .map-node .map-node-icon::after { content: none; }
  .map-board.atl-board.atl-list .map-node .map-node-copy { margin-top: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; }
  .map-board.atl-board.atl-list .map-node .map-node-copy.is-lock-only { display: block; flex: 1 1 auto; min-width: 0; white-space: nowrap; }
  .map-board.atl-board.atl-list .map-node.locked .map-node-copy.is-lock-only .node-status {
    position: static; display: block; width: auto; height: auto; margin: 0; padding: 0;
    overflow: visible; clip-path: none; white-space: nowrap; color: #6c665a; font-size: 0.62rem; line-height: 1.2;
  }
  .map-board.atl-board.atl-list .map-node strong { font-size: 0.92rem; white-space: normal; overflow-wrap: anywhere; }
  .map-board.atl-board.atl-list .map-node small.node-status {
    position: static; display: block; width: auto; height: auto; margin: 1px 0 0; padding: 0;
    overflow: visible; clip-path: none; white-space: normal;
    font-family: var(--sans); font-size: 0.58rem; font-weight: 700; letter-spacing: 0.02em; line-height: 1.2;
  }
  .map-board.atl-board.atl-list .map-node.locked {
    background: #f0e4cb; border-style: dashed; border-color: #93816a;
    color: #463e32; box-shadow: 2px 3px 0 rgba(106, 88, 66, 0.24), 0 5px 9px rgba(79, 54, 32, 0.1);
  }
  .map-board.atl-board.atl-list .map-node.state-current { background: #fff0d0; border: 2px solid #ad563e; }
  .map-board.atl-board.atl-list .map-node.is-picked .map-node-copy { box-shadow: none; }
  .atl-list-layout .map-detail .map-emblem { width: 54px; height: 54px; }
  .atl-list-layout .map-detail .map-emblem .ci { width: 34px; height: 34px; }
/* Atlas header: the eyebrow is a small quiet stamp above the title, with a
   little air between the two, instead of a second heading crowding "Travel". */
#panel-card[data-panel="map"] .panel-kicker {
  display: block; font-family: var(--sans); font-size: 0.62rem; font-weight: 600;
  letter-spacing: 0.2em; line-height: 1.1; color: #9a7a60;
}
#panel-card[data-panel="map"] .panel-header h2 { margin-top: 6px; }
</style>`;

// Soft land washes, ink stains and cup rings under the illustration.
function atlasWash() {
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <filter id="atl-soft-w" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.8"/></filter>
  </defs>
  <g filter="url(#atl-soft-w)">
    <path d="M5.83 16.54C3.39 15.22 3.45 14.28 2.81 12.45C2.18 10.62 1.82 7.73 3.52 6.14C5.22 4.54 6.23 3.93 8.73 2.87C11.23 1.82 14.63 1.24 17.6 1.49C20.57 1.74 25.46 2.46 27.84 3.72C30.22 4.99 31.49 5.83 31.99 7.76C32.48 9.69 31.97 12.41 30.77 14.23C29.58 16.06 28.31 16.96 25.38 17.84C22.45 18.72 17.82 19.51 14.54 19.26C11.27 19.01 8.28 17.87 5.83 16.54Z" fill="#b7a3d8" opacity=".34"/>
    <path d="M35.05 19.51C37.36 20.37 38.35 21.23 39.7 22.77C41.06 24.31 41.78 26.66 41.54 28.51C41.3 30.37 39.41 32.13 37.58 33.5C35.75 34.86 33.84 35.3 31.21 35.57C28.59 35.84 25.07 36.13 22.73 35.07C20.39 34.01 19.09 32.9 17.62 31.3C16.15 29.7 16.2 26.93 16.51 25.07C16.83 23.21 18.5 21.87 20.35 20.51C22.19 19.15 24.91 17.87 27.7 17.9C30.49 17.92 32.75 18.65 35.05 19.51Z" fill="#c9b04c" opacity=".26"/>
    <path d="M68.3 14.21C70.87 15.42 71.89 16.77 73.22 18.5C74.55 20.23 74.65 23.08 72.87 24.74C71.09 26.4 70.31 26.74 67.79 27.97C65.27 29.2 60.26 30.36 56.78 30.25C53.3 30.15 49.61 29.26 47.24 27.86C44.87 26.46 44.39 25.93 43.23 24.17C42.08 22.41 42.12 19.97 42.84 18.11C43.55 16.25 46.68 14.12 49.49 12.92C52.29 11.71 54.86 12.13 58.08 12.36C61.3 12.59 65.73 13 68.3 14.21Z" fill="#b7a3d8" opacity=".26"/>
    <path d="M93.73 13.67C96.36 14.87 97.26 16.71 98.31 18.5C99.35 20.28 98.97 22.42 97.91 24.2C96.86 25.98 94.85 27.58 92.17 28.62C89.49 29.66 85.83 29.88 82.81 29.63C79.79 29.38 75.64 29.21 73.52 27.73C71.4 26.26 70.1 24.66 69.09 22.83C68.08 21 68.37 19.27 69.38 17.35C70.38 15.44 72.34 14.1 75.22 13.08C78.11 12.06 82.56 11.66 85.81 11.81C89.05 11.96 91.11 12.47 93.73 13.67Z" fill="#e0a55a" opacity=".3"/>
    <path d="M70.64 47.48C68.77 45.97 67.52 44.84 66.6 42.86C65.69 40.88 65.12 39 65.88 36.85C66.64 34.69 69.16 33.15 71.43 32.01C73.71 30.88 76.86 29.93 79.63 29.89C82.41 29.85 83.59 30.45 85.69 31.72C87.79 33 91.26 34.45 91.93 36.61C92.59 38.77 91.97 40.67 91.18 42.63C90.39 44.6 88.5 47.28 86.16 48.38C83.81 49.49 80.74 49.84 78.07 49.7C75.41 49.56 72.51 48.98 70.64 47.48Z" fill="#e3a992" opacity=".26"/>
    <path d="M72.21 84.22C68.77 84.42 64.81 82.82 62.09 81.63C59.37 80.43 58.69 78.93 57.47 77.05C56.25 75.18 56.31 72.7 57.22 70.71C58.14 68.72 59.21 66.87 62.2 65.76C65.18 64.66 68.22 64.33 71.54 64.13C74.86 63.93 78.6 64.28 81.42 65.55C84.25 66.82 84.81 68.86 86.12 70.68C87.43 72.49 87.6 75.48 86.22 77.28C84.85 79.09 83.44 80.88 80.8 82.14C78.15 83.39 75.65 84.03 72.21 84.22Z" fill="#a98bd2" opacity=".28"/>
    <path d="M23.56 55.79C22.13 57.69 20.76 59.47 18.22 60.58C15.68 61.7 12.17 61.58 9.34 61.11C6.52 60.63 5.66 58.38 3.71 56.91C1.77 55.43 0.78 53.06 0.63 50.85C0.49 48.63 -0.1 45.1 1.82 43.26C3.74 41.42 4.86 41.72 7.11 40.47C9.35 39.23 11.91 38.4 14.65 38.88C17.39 39.37 20.32 41.19 22.12 42.81C23.93 44.43 25.35 46.61 25.64 48.87C25.92 51.12 24.98 53.89 23.56 55.79Z" fill="#7fb3a6" opacity=".26"/>
    <path d="M34.6 68.97C33.44 70.79 33.8 72.71 31.28 73.95C28.76 75.19 25.63 76.09 22.69 75.96C19.75 75.82 17.93 76.05 15.08 75.2C12.23 74.35 10.09 70.91 8.97 69.01C7.85 67.1 7.93 65.34 8.82 63.37C9.7 61.41 10.81 59.12 13.21 57.77C15.61 56.41 17.1 56.41 19.99 56.33C22.88 56.24 27.56 56.02 30.08 57.3C32.6 58.57 34.46 60.2 35.37 62.26C36.27 64.33 35.76 67.15 34.6 68.97Z" fill="#7fa9c9" opacity=".26"/>
    <path d="M73.51 90.77C72.68 89.05 72.51 87.41 73.1 85.63C73.7 83.85 73.97 82.7 76.24 81.46C78.51 80.22 80.3 79.15 83.32 78.91C86.33 78.66 89.21 79.51 91.74 80.29C94.28 81.07 98.51 82.56 99.73 84.41C100.95 86.26 100.62 88.02 99.78 89.85C98.94 91.69 97.59 94.39 94.99 95.48C92.38 96.57 89.61 96.4 86.8 96.56C83.99 96.72 80.42 96.15 78.35 94.94C76.29 93.73 74.34 92.48 73.51 90.77Z" fill="#7fb9c4" opacity=".26"/>
  </g>
  <g filter="url(#atl-soft-w)">
    <path d="M86.92 68.76C85.1 68.61 82.82 68.22 81.27 67.39C79.71 66.57 79.74 64.72 79.44 63.52C79.13 62.33 79.53 60.73 80.54 59.66C81.56 58.59 83.01 58.25 84.67 57.81C86.33 57.37 87.97 56.71 89.91 56.92C91.85 57.13 93.53 58.39 94.63 59.35C95.72 60.32 96.56 60.55 96.79 61.8C97.03 63.06 96.54 64.91 95.69 66.03C94.84 67.16 93.87 67.66 92.26 68.36C90.65 69.06 88.75 68.9 86.92 68.76Z" fill="#b98a52" opacity=".22"/>
    <path d="M40.77 85.56C43.02 85.89 45.74 86.32 47.21 87.21C48.68 88.09 49.04 89.13 49.11 90.19C49.19 91.26 48.53 92.39 46.77 93.2C45.02 94.02 43.19 94.73 40.63 94.99C38.06 95.25 36.65 95.14 34.07 94.99C31.49 94.84 30.12 94.01 28.64 93.22C27.17 92.43 24.57 91.41 24.67 90.32C24.78 89.23 25.8 87.88 27.39 87.07C28.98 86.26 29.86 85.81 32.23 85.48C34.61 85.16 38.52 85.23 40.77 85.56Z" fill="#b98a52" opacity=".2"/>
    <path d="M12.22 16.43C11.14 17.17 10.99 17.4 9.62 17.92C8.24 18.44 5.58 18.16 4.18 17.74C2.77 17.32 2.22 16.87 1.27 16.04C0.32 15.2 -0.19 13.91 -0.29 12.81C-0.39 11.71 0.94 10.61 1.82 9.79C2.71 8.97 4.02 8.35 5.47 8.06C6.91 7.76 7.71 7.81 9.1 8.19C10.49 8.57 12.21 9.2 13.09 10.1C13.97 11.01 13.86 12.45 13.58 13.43C13.3 14.41 13.3 15.69 12.22 16.43Z" fill="#a8733f" opacity=".2"/>
    <path d="M65.16 43.97C65.93 44.53 66.53 44.69 66.94 45.52C67.35 46.34 67.26 47.83 66.73 48.59C66.2 49.34 65.89 49.69 65 50.13C64.12 50.58 62.81 51.05 61.78 50.94C60.74 50.84 59.58 50.67 58.75 50.13C57.91 49.59 57.19 48.82 56.99 47.97C56.79 47.11 56.98 46.49 57.22 45.66C57.46 44.82 57.81 44.24 58.71 43.72C59.61 43.2 60.98 43.21 61.97 43.23C62.97 43.25 64.39 43.4 65.16 43.97Z" fill="#c79a5e" opacity=".22"/>
    <path d="M88.9 37.5C88.23 36.21 87.99 34.32 88.08 32.66C88.16 31 88.25 29.57 88.94 28.29C89.63 27 90.87 25.27 91.93 25.1C92.99 24.94 93.34 24.62 94.34 25.21C95.34 25.81 96.17 27.1 96.75 28.4C97.33 29.7 98.14 32.11 98.04 33.81C97.94 35.52 97.73 36.96 97.06 38.38C96.38 39.8 95.47 40.31 94.44 40.69C93.41 41.08 92.02 40.49 91.05 40.02C90.08 39.55 89.57 38.8 88.9 37.5Z" fill="#a8733f" opacity=".18"/>
    <path d="M48.41 100.86C45.17 100.74 42.2 100.35 39.85 99.81C37.49 99.27 34.79 99.03 33.78 98.18C32.76 97.32 33.52 96.14 34.65 95.31C35.78 94.47 40.39 94.06 43.07 93.62C45.75 93.18 49.09 92.85 52.61 92.89C56.12 92.93 58.7 93.59 61.38 94.12C64.06 94.65 65.19 95.15 66.03 95.99C66.87 96.84 65.48 97.98 64.33 98.78C63.18 99.57 60.17 100.01 57.33 100.41C54.48 100.82 51.66 100.98 48.41 100.86Z" fill="#9d6e3e" opacity=".24"/>
  </g>
  <path d="M91.72 66.14C90.99 66.87 90.15 67.31 89.19 67.47C88.23 67.63 87.12 67.43 86.21 67.15C85.3 66.87 84.35 66.34 83.88 65.45C83.41 64.55 83.8 64.16 83.64 63.26C83.48 62.35 83.73 61.34 84.21 60.52C84.7 59.7 86.17 59.04 87.04 58.76C87.91 58.47 88.77 58.44 89.69 58.75C90.6 59.06 91.45 59.87 91.83 60.73C92.21 61.59 92.63 61.78 92.6 62.75C92.57 63.73 92.45 65.42 91.72 66.14Z" fill="none" stroke="#a8763f" stroke-width="1.1" opacity=".3" vector-effect="non-scaling-stroke"/>
  <path d="M84.34 62.89C84.35 62.03 84.72 61.48 85.19 60.77C85.66 60.06 86.89 59.27 87.74 59.19C88.59 59.11 89.07 59.17 89.83 59.52C90.58 59.87 91.47 60.42 91.89 61.16C92.31 61.91 92.51 62.83 92.44 63.68C92.37 64.54 91.92 65.46 91.27 66.01C90.62 66.55 90.3 66.8 89.5 67.02C88.69 67.24 87.65 67.2 86.9 66.85C86.15 66.49 85.08 65.86 84.71 65.07C84.35 64.27 84.34 63.75 84.34 62.89Z" fill="none" stroke="#a8763f" stroke-width=".7" opacity=".2" vector-effect="non-scaling-stroke"/>
</svg>`;
}

// The illustrated terrain: drawn in a 640×520 page and sliced to cover the
// board so peaks, trees and the sea keep their line weight and proportions.
function atlasTerrain() {
  const peak = ([x, y, s, r]) => `<use href="#atl-pk" transform="translate(${x} ${y}) scale(${s}) rotate(${r || 0})"/>`;
  const peaks = [
    // far northern ridge between Lantern Pack and the canopy
    [104, 102, 0.95, -3], [124, 96, 1.08, 2], [146, 103, 0.92, 1], [168, 96, 1.0, -2], [190, 103, 0.86, 3],
    [212, 97, 1.02, -1], [234, 103, 0.9, 2], [256, 96, 1.0, -2], [274, 104, 0.82, 3],
    // the Lungworks range
    [256, 166, 1.0, -2], [282, 155, 1.12, 2], [308, 170, 0.98, 1], [340, 162, 1.22, -1], [372, 172, 1.08, 2],
    [404, 158, 1.26, 1], [436, 170, 1.08, -2], [462, 160, 0.98, 3],
    [296, 144, 0.92, 1], [356, 146, 1.0, -2], [422, 144, 0.98, 2], [450, 146, 0.86, -1],
  ].map(peak).join('');
  const ice = [[28, 106, 0.9, 3], [46, 102, 1.15, -4], [66, 108, 0.85, 2], [86, 104, 1.02, -2]]
    .map(([x, y, s, r]) => `<use href="#atl-ice" transform="translate(${x} ${y}) scale(${s}) rotate(${r})"/>`).join('');
  const glyph = (tag, x, y, s = 1) => `<use href="#atl-${tag}" transform="translate(${x} ${y}) scale(${s})"/>`;
  const trees = [
    // wet thicket west of the river
    ['t', 36, 168, 1.1], ['t', 56, 156, 1.2], ['t', 74, 170, 1.05], ['p', 26, 152, 1.05], ['t', 46, 184, 1.1], ['p', 88, 178, 1.0], ['t', 72, 188, 1.0],
    // Saffron Canopy wood (between the canopy and the station)
    ['t', 196, 178, 1.15], ['t', 216, 168, 1.25], ['t', 236, 180, 1.1], ['t', 256, 170, 1.15], ['t', 274, 184, 1.2], ['p', 286, 200, 1.05],
    ['t', 204, 196, 1.1], ['t', 226, 206, 1.25], ['t', 246, 196, 1.15], ['t', 266, 210, 1.2], ['t', 186, 214, 1.0],
    ['t', 214, 228, 1.15], ['t', 236, 238, 1.2], ['t', 258, 230, 1.1], ['t', 276, 242, 1.05], ['p', 196, 242, 1.0],
    // Red Orchard
    ['t', 470, 164, 1.0], ['f', 490, 154, 1.15], ['f', 510, 164, 1.25], ['f', 532, 152, 1.1], ['f', 554, 164, 1.2],
    ['f', 576, 152, 1.12], ['f', 598, 162, 1.05], ['f', 618, 174, 1.0], ['f', 618, 204, 0.95], ['f', 606, 228, 0.9],
    // damp trees by the Drowned Ward
    ['t', 252, 384, 0.95], ['t', 300, 372, 0.9],
  ].map(([t, x, y, s]) => glyph(t === 't' ? 'tree' : t === 'p' ? 'pine' : 'fruit', x, y, s)).join('');
  const reeds = [[110, 372, 1.05], [132, 384, 1.2], [158, 374, 1.1], [182, 386, 1.2], [206, 374, 1.05], [228, 386, 1.15], [248, 368, 0.95], [288, 392, 0.95]]
    .map(([x, y, s]) => glyph('reed', x, y, s)).join('');
  const tufts = [[246, 314], [280, 320], [318, 326], [300, 358], [334, 372], [350, 400], [322, 420], [290, 416], [258, 394], [588, 256], [576, 296], [606, 336], [620, 386], [582, 366], [404, 254], [372, 240]]
    .map(([x, y]) => glyph('tuft', x, y, 1.2)).join('');
  const swirls = [[392, 404, 1.3], [424, 414, 1.0], [540, 398, 1.25], [566, 412, 1.0]]
    .map(([x, y, s]) => glyph('swirl', x, y, s)).join('');
  const waves = [[50, 494, 1.1], [120, 480, 0.95], [186, 470, 1.1], [252, 482, 1.0], [314, 494, 1.1], [372, 480, 0.95], [430, 468, 1.0], [486, 490, 1.05], [560, 500, 1.1], [606, 508, 0.9], [30, 512, 1.0], [210, 508, 0.9], [390, 504, 0.9], [22, 262, 1.0], [48, 282, 1.1], [72, 272, 0.95], [32, 300, 0.9]]
    .map(([x, y, s]) => glyph('wave', x, y, s)).join('');
  const hills = `
  <g fill="none" stroke="#8a6a48" stroke-width="1.1" stroke-linecap="round" opacity=".48">
    <path d="M196 330 C 214 318 232 318 250 330 C 268 340 286 338 302 328"/>
    <path d="M206 344 C 224 333 240 333 256 343 C 272 352 290 350 306 341"/>
    <path d="M180 352 C 192 346 204 346 216 352"/>
    <path d="M556 318 C 574 306 594 306 614 318"/>
    <path d="M566 332 C 582 322 598 322 614 332"/>
    <path d="M96 128 C 112 116 130 116 148 128 C 160 136 172 136 182 130"/>
    <path d="M104 140 C 118 130 132 130 146 140 C 156 146 166 146 174 142"/>
  </g>
  <g fill="none" stroke="#7a5a3a" stroke-width="1" stroke-linecap="round" opacity=".4">
    <path d="M330 300 q 6 -5 12 0 M346 304 q 6 -5 12 0 M362 298 q 6 -5 12 0"/>
    <path d="M420 300 q 6 -5 12 0 M436 306 q 6 -5 12 0 M452 300 q 6 -5 12 0"/>
    <path d="M60 330 q 6 -5 12 0 M78 334 q 6 -5 12 0 M96 328 q 6 -5 12 0"/>
  </g>`;
  const coastSouth = 'M0 462 C 34 454 70 446 108 450 C 146 454 176 440 214 436 C 258 431 292 444 336 448 C 378 452 406 436 442 430 C 476 424 506 434 538 448 C 572 463 598 472 640 478';
  const coastLagoon = 'M0 190 C 40 196 82 214 100 240 C 108 258 102 280 82 294 C 58 306 28 308 0 312';
  const riverA = 'M320 144 C 308 156 304 166 296 176 C 290 184 282 194 276 204';
  const riverB = 'M276 204 C 268 216 252 224 236 232 C 224 238 214 242 206 250';
  const riverC = 'M206 250 C 190 260 170 268 148 276 C 130 282 110 288 92 292';
  const tributary = 'M392 150 C 382 164 362 176 340 186 C 314 196 290 200 276 204';
  return `<svg viewBox="0 0 640 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="atl-sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#acd2ce" stop-opacity=".62"/><stop offset="1" stop-color="#6ea5ad" stop-opacity=".8"/>
    </linearGradient>
    <linearGradient id="atl-lagoon" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#98c6c5" stop-opacity=".58"/><stop offset="1" stop-color="#6a9ea8" stop-opacity=".76"/>
    </linearGradient>
    <g id="atl-pk">
      <path d="M-15 0 L-4 -15 L-1 -12 L2 -17 L5 -12 L15 0 Z" fill="#eddcb8" stroke="#6d4a30" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M2 -17 L5 -12 L15 0 L2 0 Z" fill="#a9865a" opacity=".5"/>
      <path d="M-4 -15 L-2.4 -17.2 L-0.8 -14.6 L1 -17.4 L2 -17" fill="none" stroke="#6d4a30" stroke-width="1" stroke-linejoin="round" opacity=".85"/>
      <path d="M5 -11 L3 -5 M7.5 -8 L5.5 -3 M10 -5 L8 -1" fill="none" stroke="#6d4a30" stroke-width=".85" opacity=".55"/>
    </g>
    <g id="atl-ice">
      <path d="M0 0 L-5.5 -18 L-1 -28 L1.5 -27 L5 -17 Z" fill="#e2e4f4" stroke="#696691" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M-1 -28 L0 -14 L-3.6 -4 M0 -14 L5 -17" fill="none" stroke="#696691" stroke-width=".85" opacity=".65"/>
    </g>
    <g id="atl-tree">
      <path d="M0 0 V-8" stroke="#5d3f29" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M0 -8 C -6 -8 -8 -14 -4 -16 C -5 -21 2 -23 4 -18 C 9 -19 11 -12 6 -10 C 7 -6 2 -5 0 -8 Z" fill="#a9b071" stroke="#4f5a2f" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M-2 -12 C 0 -14 2 -14 4 -12" fill="none" stroke="#4f5a2f" stroke-width=".8" opacity=".6"/>
    </g>
    <g id="atl-pine">
      <path d="M0 0 V-5" stroke="#5d3f29" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M0 -22 L-6 -11 L-3 -11 L-8 -3 L8 -3 L3 -11 L6 -11 Z" fill="#8ea07a" stroke="#46573c" stroke-width="1.1" stroke-linejoin="round"/>
    </g>
    <g id="atl-fruit">
      <use href="#atl-tree"/>
      <path d="M-3.94 -14.18C-3.7 -14.39 -3.43 -14.47 -3.12 -14.48C-2.81 -14.48 -2.31 -14.35 -2.07 -14.15C-1.84 -13.95 -1.76 -13.87 -1.66 -13.57C-1.56 -13.28 -1.47 -12.77 -1.56 -12.46C-1.66 -12.15 -1.87 -11.96 -2.14 -11.81C-2.41 -11.66 -2.74 -11.51 -3.06 -11.49C-3.38 -11.47 -3.57 -11.59 -3.81 -11.78C-4.05 -11.98 -4.41 -12.3 -4.48 -12.61C-4.55 -12.93 -4.52 -13.09 -4.46 -13.41C-4.41 -13.72 -4.19 -13.97 -3.94 -14.18Z" fill="#c04a34"/><path d="M1.76 -16.71C1.88 -16.98 2.2 -17.17 2.47 -17.28C2.74 -17.39 3.04 -17.45 3.32 -17.35C3.6 -17.25 3.83 -17.2 4 -16.97C4.18 -16.73 4.4 -16.39 4.43 -16.09C4.46 -15.79 4.38 -15.52 4.23 -15.26C4.08 -14.99 3.79 -14.85 3.53 -14.73C3.26 -14.61 2.85 -14.52 2.58 -14.64C2.3 -14.77 2.2 -14.8 2.01 -15.02C1.83 -15.25 1.6 -15.55 1.59 -15.85C1.57 -16.15 1.64 -16.43 1.76 -16.71Z" fill="#c04a34"/><path d="M4.14 -9.73C3.88 -9.68 3.72 -9.7 3.45 -9.79C3.18 -9.87 2.95 -10.18 2.82 -10.42C2.69 -10.67 2.69 -10.96 2.74 -11.23C2.78 -11.5 2.89 -11.72 3.07 -11.92C3.26 -12.13 3.45 -12.23 3.72 -12.27C3.99 -12.31 4.41 -12.25 4.64 -12.1C4.86 -11.95 4.99 -11.89 5.13 -11.66C5.28 -11.42 5.28 -10.96 5.22 -10.7C5.16 -10.44 5.16 -10.34 4.98 -10.13C4.8 -9.91 4.4 -9.79 4.14 -9.73Z" fill="#c04a34"/>
    </g>
    <g id="atl-reed">
      <path d="M0 0 C -1 -6 -3 -9 -4 -12 M0 0 C 0 -7 0 -10 1 -15 M0 0 C 2 -5 4 -8 6 -10" fill="none" stroke="#5f7a52" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M1 -15 V-19" stroke="#7a5a36" stroke-width="1.4" stroke-linecap="round"/>
    </g>
    <g id="atl-tuft">
      <path d="M0 0 l-2 -4 M0 0 v-5 M0 0 l2 -4" fill="none" stroke="#7a6a45" stroke-width="1" stroke-linecap="round" opacity=".75"/>
    </g>
    <g id="atl-swirl">
      <path d="M0 0 C 6 -1 10 3 7 7 C 4 10 -2 8 -1 4 C 0 1 4 1 4 4" fill="none" stroke="#66567c" stroke-width="1.5" stroke-linecap="round"/>
    </g>
    <g id="atl-wave">
      <path d="M-9 0 q 3 -2.2 6 0 t 6 0 t 6 0" fill="none" stroke="#43757e" stroke-width="1.35" stroke-linecap="round"/>
    </g>
    <g id="atl-rock">
      <path d="M-8 0 Q-4 -9 0 -4 Q4 -10 9 0 Z" fill="#c98a66" stroke="#7a4a30" stroke-width="1" stroke-linejoin="round"/>
      <path d="M2.02 -4.39C2.12 -4.18 2.1 -3.98 2.05 -3.75C2.01 -3.53 1.87 -3.27 1.68 -3.14C1.49 -3.01 1.31 -2.89 1.08 -2.89C0.84 -2.89 0.61 -2.89 0.42 -3.03C0.23 -3.17 0.08 -3.38 -0.02 -3.59C-0.11 -3.8 -0.12 -4.15 -0.04 -4.36C0.05 -4.58 0.17 -4.79 0.36 -4.94C0.56 -5.08 0.68 -5.04 0.91 -5.08C1.13 -5.12 1.4 -5.09 1.6 -4.96C1.8 -4.83 1.91 -4.59 2.02 -4.39Z" fill="#e9733a"/>
    </g>
  </defs>
  <path d="${coastLagoon} L0 190 Z" fill="url(#atl-lagoon)"/>
  <path d="${coastSouth} L640 520 L0 520 Z" fill="url(#atl-sea)"/>
  <path d="M0 202 C 34 208 70 222 88 242 C 98 258 94 276 78 288 C 56 298 28 300 0 303" fill="none" stroke="#477a84" stroke-width="1" stroke-dasharray="8 6" opacity=".5" vector-effect="non-scaling-stroke"/>
  <path d="M0 472 C 34 464 70 456 108 460 C 146 464 176 450 214 446 C 258 441 292 454 336 458 C 378 462 406 446 442 440 C 476 434 506 444 538 458 C 572 473 598 482 640 488" fill="none" stroke="#477a84" stroke-width="1" stroke-dasharray="9 7" opacity=".5" vector-effect="non-scaling-stroke"/>
  <path d="${coastLagoon}" fill="none" stroke="#53848b" stroke-width="2" stroke-linecap="round"/>
  <path d="${coastSouth}" fill="none" stroke="#53848b" stroke-width="2" stroke-linecap="round"/>
  ${waves}
  <g transform="translate(300 486)">
    <path d="M-11 0 Q0 5.5 11 0 L8 5.5 L-8 5.5 Z" fill="#8a5a36" stroke="#5a3820" stroke-width="1" stroke-linejoin="round"/>
    <path d="M0 -1 V-14" stroke="#5a3820" stroke-width="1.2"/>
    <path d="M0 -14 L10 -4.5 L0 -4.5 Z" fill="#f8ecd2" stroke="#5a3820" stroke-width="1" stroke-linejoin="round"/>
  </g>
  <use href="#atl-rock" transform="translate(486 500) scale(1.2)"/>
  <use href="#atl-rock" transform="translate(514 508) scale(0.9)"/>
  <use href="#atl-rock" transform="translate(466 496) scale(0.7)"/>
  ${hills}${ice}${peaks}${trees}${reeds}${tufts}${swirls}
  <path d="M418 232 H468 M478 232 H560 M426 241 H588 M436 250 H540 M552 250 H582" fill="none" stroke="#8a7a5c" stroke-width="1.3" stroke-dasharray="4 7" opacity=".55" stroke-linecap="round"/>
  <g transform="translate(612 276)">
    <path d="M-14 0 V-10 L-10 -12 V-21 L-7 -25 L-4 -21 V-12 L-1 -14 V-27 L0 -30 L1 -27 V-14 L4 -12 V-21 L7 -25 L10 -21 V-12 L14 -10 V0 Z" fill="#f6ecd6" stroke="#6d5136" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M0 -30 V-36 M-2.6 -33.5 H2.6" fill="none" stroke="#6d5136" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M-2 0 V-6 A2 2 0 0 1 2 -6 V0 Z" fill="#7a5c3d"/>
  </g>
  <g transform="translate(438 308)">
    <path d="M-16 0 V-11 H10 V0 Z" fill="#f3e2bd" stroke="#6d4a30" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M-20 -11 L-3 -23 L14 -11 Z" fill="#c06a48" stroke="#6d4a30" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M-9.75 -7.89L-4.84 -7.76Q-4.89 -7.93 -5.1 -7.9L-4.81 -3.07Q-4.9 -2.88 -9.9 -3.1L-10.01 -2.82Q-10.01 -2.77 -9.9 -7.9L-9.75 -7.89Q-9.92 -8 -9.75 -7.89Z" fill="#8fb3b8" stroke="#6d4a30" stroke-width=".8"/>
    <path d="M-1 -6.76L4.78 -7.02Q4.78 -7.26 4.88 -6.86L5.15 -0.19Q4.83 -0.32 -0.88 -0.14L-1.11 0.01Q-0.9 0.09 -0.88 -6.86L-1 -6.76Q-1.3 -7.26 -1 -6.76Z" fill="#7c5336" stroke="#6d4a30" stroke-width=".8"/>
    <path d="M18 0 V-27" stroke="#5d3f29" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M18 -27 L32 -22 L18 -17 Z" fill="#c2492f" stroke="#7d2f20" stroke-width="1" stroke-linejoin="round"/>
    <path d="M-32 6 H34 M-32 11 H34" stroke="#6d4a30" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M-27 4 V13 M-19 4 V13 M-11 4 V13 M-3 4 V13 M5 4 V13 M13 4 V13 M21 4 V13 M29 4 V13" stroke="#6d4a30" stroke-width="1.5" stroke-linecap="round"/>
  </g>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="${riverA} ${riverB} ${riverC}" stroke="#a9d2d2" stroke-width="7" opacity=".45"/>
    <path d="${tributary}" stroke="#a9d2d2" stroke-width="4.5" opacity=".4"/>
    <path d="${riverA}" stroke="#4d7d85" stroke-width="1.8"/>
    <path d="${riverB}" stroke="#4d7d85" stroke-width="3.1"/>
    <path d="${riverC}" stroke="#4d7d85" stroke-width="5"/>
    <path d="${tributary}" stroke="#4d7d85" stroke-width="1.6"/>
  </g>
  <g fill="none" stroke="#6b5a80" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M470 396 l6 7 l-4.5 1.5 l5.5 8"/>
  </g>
</svg>`;
}

// Creases, edge burn, age stains and cup rings sit over the terrain. No frame
// or straight border: the sheet is torn, so its outline is the CSS clip-path.
function atlasWeather() {
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <radialGradient id="atl-vig" cx="50%" cy="48%" r="72%">
      <stop offset="0.5" stop-color="#6b4423" stop-opacity="0"/>
      <stop offset="0.84" stop-color="#6b4423" stop-opacity=".16"/>
      <stop offset="1" stop-color="#4f3016" stop-opacity=".48"/>
    </radialGradient>
    <radialGradient id="atl-stain" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#8a5a2c" stop-opacity=".26"/>
      <stop offset=".65" stop-color="#8a5a2c" stop-opacity=".11"/>
      <stop offset="1" stop-color="#8a5a2c" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <path d="M-0.37 0.91L100.39 0.88Q99.33 0.85 98 2L100.4 99.93Q98.95 99.41 2 98L-0.19 99.46Q-0.62 100.98 2 2L-0.37 0.91Q-0.89 -0.67 -0.37 0.91Z" fill="url(#atl-vig)"/>
  <g fill="none" vector-effect="non-scaling-stroke">
    <path d="M33.4 -1 C 35.2 28 32.2 62 34.2 101" stroke="#7a5533" stroke-width="1" opacity=".22"/><path d="M34.2 0 C 36 30 33.4 64 35.2 100" stroke="#fff7e2" stroke-width="1.3" opacity=".38"/>
    <path d="M67.2 -1 C 65.2 34 68.6 66 66.6 101" stroke="#7a5533" stroke-width="1" opacity=".22"/><path d="M68 0 C 66.2 36 69.4 68 67.6 100" stroke="#fff7e2" stroke-width="1.3" opacity=".38"/>
    <path d="M-1 50.8 C 26 49.2 58 52.4 101 50.2" stroke="#7a5533" stroke-width="1" opacity=".2"/><path d="M0 51.6 C 28 50.2 60 53.4 100 51.2" stroke="#fff7e2" stroke-width="1.3" opacity=".36"/>
  </g>
  <g fill="url(#atl-stain)">
    <path d="M78.37 22.16C76.01 21.32 74.15 20.36 72.83 18.9C71.51 17.44 71.36 15.02 71.75 13.41C72.14 11.8 73.01 10.14 74.93 8.83C76.85 7.53 79.94 7.79 82.49 7.42C85.04 7.05 88.14 6.78 90.62 7.68C93.11 8.57 94.57 10.15 95.63 11.69C96.69 13.22 97.02 14.53 96.72 16.19C96.41 17.85 95.05 19.39 93.07 20.5C91.08 21.61 88.17 23.2 85.3 23.37C82.43 23.53 80.74 22.99 78.37 22.16Z" transform="rotate(14 84 15)"/>
    <path d="M13.82 76.99C16.77 77.42 18.03 78.24 20.18 79.48C22.34 80.72 24.06 83 24.62 84.83C25.19 86.66 24.08 88.76 22.7 90.37C21.33 91.98 18.87 93.69 16.18 94.56C13.48 95.43 11.74 95.43 8.77 95.08C5.8 94.73 1.54 93.5 -0.21 91.89C-1.95 90.28 -2.51 88.35 -2.63 86.49C-2.75 84.64 -2.31 83.68 -1.24 81.94C-0.17 80.2 1.8 78.35 4.61 77.5C7.41 76.65 10.88 76.57 13.82 76.99Z" transform="rotate(-9 11 86)"/>
    <path d="M54.17 90.42C56.36 90.35 58.67 90 60.77 90.56C62.88 91.11 64.23 91.69 65.62 92.75C67.01 93.81 67.99 94.91 67.64 96.24C67.3 97.57 65.64 99.63 63.78 100.43C61.91 101.23 60.06 101.59 57.83 101.73C55.59 101.87 53.08 102.2 50.81 101.69C48.54 101.17 48.39 100.16 47.23 99.14C46.07 98.11 44.2 96.92 44.61 95.62C45.02 94.33 46.42 93.46 47.79 92.53C49.17 91.6 51.98 90.49 54.17 90.42Z"/>
    <path d="M45.18 4.21C46.79 4.05 49.1 4.13 50.51 4.75C51.93 5.37 52.69 5.88 53.31 6.87C53.93 7.86 54.63 9.07 54.22 10.15C53.81 11.24 52.15 12.26 50.85 12.92C49.54 13.57 48.36 13.69 46.73 13.91C45.1 14.13 42.89 13.67 41.63 13.01C40.38 12.35 39.19 12.29 38.37 11.29C37.54 10.3 38.41 9.37 38.49 8.37C38.57 7.37 39.73 5.65 40.99 4.9C42.25 4.15 43.58 4.37 45.18 4.21Z" transform="rotate(5 46 9)"/>
    <path d="M98.89 52.98C99.34 54.84 98.78 58.2 98.27 59.89C97.75 61.58 97.05 62.71 95.98 63.67C94.91 64.62 93.79 65.68 92.46 65.49C91.12 65.29 90.22 63.98 89.24 62.83C88.25 61.69 87.59 60.22 87.4 58.4C87.21 56.58 86.94 53.71 87.51 51.97C88.08 50.23 89.07 49.36 90.13 48.43C91.18 47.5 91.86 46.59 93.19 46.53C94.52 46.47 95.97 48.19 96.89 49.43C97.81 50.67 98.44 51.13 98.89 52.98Z"/>
  </g>
  <g fill="none" stroke="#8a5a36" stroke-width=".5" opacity=".4" vector-effect="non-scaling-stroke">
    <path d="M71 31 c 3 1.2 5.4 .8 7.4 -1.2M73 34.6 c 2.4 .6 4.4 .3 5.8 .7"/>
    <path d="M15 33 c 2.6 -.9 4.8 -.6 6.4 1M17.6 36 c 1.8 -.6 3.4 -.4 4.8 0"/>
  </g>
</svg>`;
}

export function renderMap(app, selectedRegion = null) {
  const s = app.state;
  const selId = selectedRegion || s.player.region;
  const sel = REGIONS[selId];
  const unlocked = new Set(s.world.unlocked);
  const visited = new Set(s.world.visited || []);
  // Large text sizes widen every name slip past its neighbours on the pinned
  // map, so at big text the atlas falls back to the phone layout: the painted
  // strip sits above a clear list of slips instead of pinned positions.
  const bigText = (s.settings?.textScale || 1) >= 1.15;
  // Hand-drawn railway arcs: each line bows gently to one side so the map
  // reads as a sketched route web instead of a wireframe of straight lines.
  const arc = ([a, b], i) => {
    const [x1, y1] = MAP_POS[a], [x2, y2] = MAP_POS[b];
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const bow = len * (0.085 + (i % 3) * 0.022) * (i % 2 ? -1 : 1);
    const mx = (x1 + x2) / 2 - (dy / len) * bow;
    const my = (y1 + y2) / 2 + (dx / len) * bow;
    return `M${x1} ${y1} Q${mx.toFixed(2)} ${my.toFixed(2)} ${x2} ${y2}`;
  };
  const routes = MAP_LINKS.map((pair, i) => {
    const [a, b] = pair;
    const open = unlocked.has(a) && unlocked.has(b);
    const hot = a === selId || b === selId;
    const d = arc(pair, i);
    // Closed lines are dotted survey trails; open lines are inked rails with
    // a pale halo, a soft shadow and little sleeper dashes along the arc.
    if (!open) return `<path d="${d}" fill="none" stroke="#7d7464" stroke-width="2" stroke-dasharray="0.1 5.2" stroke-linecap="round" opacity=".42" vector-effect="non-scaling-stroke"/>`;
    return `<path d="${d}" fill="none" stroke="#fbf0d6" stroke-width="${hot ? 10 : 8.5}" stroke-linecap="round" opacity=".56" vector-effect="non-scaling-stroke"/>`
      + `<path d="${d}" fill="none" stroke="${hot ? '#9c4f33' : '#a8704a'}" stroke-width="${hot ? 4.8 : 4.2}" stroke-linecap="round" opacity="${hot ? 0.32 : 0.24}" vector-effect="non-scaling-stroke"/>`
      + `<path d="${d}" fill="none" stroke="${hot ? '#8f3f26' : '#6f3a24'}" stroke-width="${hot ? 2.8 : 2.4}" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity="${hot ? 1 : 0.92}"/>`
      + `<path d="${d}" fill="none" stroke="#f8ecd2" stroke-width="${hot ? 1.5 : 1.3}" stroke-dasharray="1.1 5.2" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity="${hot ? 0.95 : 0.78}"/>`;
  }).join('');
  const tilts = [-1.3, 0.8, -0.6, 1.1, -0.9, 0.7, -0.8, 1.2, -1.0, 0.6];
  const nodes = REGION_ORDER.map((id, i) => {
    const r = REGIONS[id], p = MAP_POS[id];
    const isUnlocked = unlocked.has(id);
    const isSelected = selId === id;
    const isCurrent = s.player.region === id;
    const isVisited = visited.has(id) || isCurrent;
    const state = isCurrent ? 'current' : isUnlocked ? (isVisited ? 'visited' : 'open') : 'locked';
    const statusText = { current: 'You are here', visited: 'visited', open: 'open', locked: 'locked' }[state];
    // A route the valley has not opened yet wears a padlock and nothing else:
    // no name slips onto the sheet to be read before it is earned. The pinned
    // map shows the lone lock emblem; the narrow list layouts, where each stop
    // is a row card, add a tiny "Locked route" caption (never the name).
    if (!isUnlocked) {
      return `<button class="map-node state-locked locked${isSelected ? ' is-picked' : ''}" style="left:${p[0]}%;top:${p[1]}%;--tilt:${tilts[i % tilts.length]}deg" data-map-region="${id}" aria-pressed="${isSelected}" aria-label="Locked route" title="Locked route">
      <span class="map-node-icon">${contentIcon('mark', 'locked', 'ui-icon ci')}</span>
      <span class="map-node-copy is-lock-only"><small class="node-status">Locked route</small></span>
    </button>`;
    }
    return `<button class="map-node state-${state}${isSelected ? ' is-picked' : ''}" style="left:${p[0]}%;top:${p[1]}%;--tilt:${tilts[i % tilts.length]}deg" data-map-region="${id}" aria-pressed="${isSelected}">
      <span class="map-node-icon">${ci('region', id)}</span>
      <span class="map-node-copy"><strong>${esc(r.name)}</strong><small class="node-status">${statusText}</small></span>
    </button>`;
  }).join('');
  const selLocked = !unlocked.has(selId);
  const leads = selLocked ? [] : activeLeads(s).filter((l) => l.scene?.region === selId && !l.complete);
  const leadHtml = leads.map((l) => `<div class="lead-mini">
      <span class="lead-thread-mark small" style="background:${l.color}">${contentIcon('thread', l.thread.id, 'ui-icon ci', { mono: true })}</span>
      <div><strong>${l.scene.id} • ${esc(l.scene.title)}</strong>${l.ready ? '<small>ready</small>' : `<small>${esc(l.reason)}</small>`}</div>
    </div>`).join('');
  const canGo = unlocked.has(selId) && s.player.region !== selId;
  const isHere = s.player.region === selId;
  const travelLabel = isHere ? `${contentIcon('misc', 'flag', 'ui-icon ci btn-ic')} You are here` : canGo ? `${pen('travel')} Travel to ${esc(sel.name)}` : 'Route not open yet';
  // Layered map: washes → inked terrain → ageing/creases → rail arcs.
  const artSvg = `<div class="atl-art" aria-hidden="true">
        ${atlasWash()}
        ${atlasTerrain()}
        ${atlasWeather()}
        <svg class="atl-routes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${routes}</svg>
      </div>`;
  // Ornate ribbon cartouche.
  const bannerSvg = `<svg class="atl-banner" viewBox="0 0 480 104" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <path d="M357.92 88.31C389.61 89.28 402.07 90.61 417.28 91.91C432.48 93.21 449.4 93.97 440.42 95.48C431.45 96.99 396.62 98.37 365.34 99.33C334.05 100.28 303.01 100.86 261.74 100.95C220.48 101.03 179.25 101.05 144.39 100.22C109.53 99.38 64.08 98.45 50.97 96.96C37.85 95.48 46.09 93.75 59.57 92.43C73.05 91.12 95.88 89.5 126.39 88.58C156.91 87.65 174.48 86.99 216.72 86.89C258.96 86.78 326.22 87.33 357.92 88.31Z" fill="#5a3a1e" opacity=".16"/>
        <path d="M64 30 L10 38 L27 58 L6 80 L70 76 Z" fill="#d9a45b" stroke="#7c4a2c" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M416 30 L470 38 L453 58 L474 80 L410 76 Z" fill="#d9a45b" stroke="#7c4a2c" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M64 30 L64 76 L80 70 Z" fill="#8f5a34" opacity=".45"/>
        <path d="M416 30 L416 76 L400 70 Z" fill="#8f5a34" opacity=".45"/>
        <path d="M60 22 C 150 31 330 31 420 22 L 420 82 C 330 91 150 91 60 82 Z" fill="#fbf0d8" stroke="#7c4a2c" stroke-width="3" stroke-linejoin="round"/>
        <path d="M70 31 C 155 39 325 39 410 31 L 410 73 C 325 81 155 81 70 73 Z" fill="none" stroke="#c09056" stroke-width="1.6" stroke-dasharray="7 5"/>
        <g fill="#a25c3d">
          <path d="M88 52 l3.4 3.4 l-3.4 3.4 l-3.4 -3.4 Z"/><path d="M392 52 l3.4 3.4 l-3.4 3.4 l-3.4 -3.4 Z"/>
        </g>
        <path d="M98 55 c 5 -7 12 -7 14 -1 c -2 6 -9 6 -14 1 M382 55 c -5 -7 -12 -7 -14 -1 c 2 6 9 6 14 1" fill="none" stroke="#a25c3d" stroke-width="1.5" stroke-linecap="round"/>
        <text x="240" y="61" text-anchor="middle" font-family="'Kalam', cursive, sans-serif" font-size="25" font-weight="600" letter-spacing="4.2" fill="#5e3524">THE VALLEY LINE</text>
        <path d="M150 73 Q 200 70 240 73 T 330 72" fill="none" stroke="#b07e58" stroke-width="1.4" stroke-dasharray="1 5" stroke-linecap="round"/>
      </svg>`;
  // Ornate eight-point compass rose with N/E/S/W.
  const cmpTicks = Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8;
    const r1 = i % 4 === 0 ? 33 : 36.5;
    return `<line x1="${(Math.cos(a) * r1).toFixed(1)}" y1="${(Math.sin(a) * r1).toFixed(1)}" x2="${(Math.cos(a) * 40).toFixed(1)}" y2="${(Math.sin(a) * 40).toFixed(1)}"/>`;
  }).join('');
  const ordinal = (deg) => `<g transform="rotate(${deg})"><path d="M0 -26 L4.4 -4.4 L0 0 L-4.4 -4.4 Z" fill="#e8c98d" stroke="#77492f" stroke-width="1.1" stroke-linejoin="round"/><path d="M0 -26 L4.4 -4.4 L0 0 Z" fill="#a8754c" opacity=".72"/></g>`;
  const cardinal = (deg, fill, dark) => `<g transform="rotate(${deg})"><path d="M0 -41 L8 -7 L0 1 L-8 -7 Z" fill="${fill}" stroke="#6e3d29" stroke-width="1.3" stroke-linejoin="round"/><path d="M0 -41 L8 -7 L0 1 Z" fill="${dark}"/></g>`;
  const compassSvg = `<svg class="atl-compass" viewBox="0 0 120 150" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g transform="translate(60 80)">
          <path d="M-27.5 -28.94C-21.72 -35.08 -8.37 -39.4 -0.04 -39.45C8.29 -39.5 12.71 -39.33 20.57 -35.62C28.42 -31.91 35.44 -21.79 37.46 -13.62C39.48 -5.45 41.9 1.12 39.22 9.2C36.53 17.27 33.29 21.97 27.42 27.74C21.54 33.51 13.1 38.51 4.83 38.93C-3.45 39.35 -13.75 37.04 -20.15 32.2C-26.55 27.36 -34.27 20.53 -36.89 12.72C-39.52 4.91 -39.04 1.53 -38.07 -6.57C-37.09 -14.67 -33.28 -22.8 -27.5 -28.94Z" fill="#f8ecd0" fill-opacity=".88" stroke="#77492f" stroke-width="2.2"/>
          <path d="M23.36 28.94C16.76 33.19 8.55 32.73 1.51 33.51C-5.53 34.3 -11.29 33.5 -17.33 29.53C-23.37 25.56 -30.88 19.74 -33.76 12.69C-36.65 5.64 -35.79 -0.13 -34.94 -7.63C-34.09 -15.13 -27.53 -24.38 -21.31 -28.63C-15.09 -32.88 -10.2 -37.4 -2.32 -37.26C5.57 -37.12 15.51 -35.54 21.71 -30.61C27.91 -25.68 27.95 -19.84 31.11 -13.42C34.28 -7.01 36.73 4.46 34.05 11.57C31.38 18.68 29.97 24.68 23.36 28.94Z" fill="none" stroke="#9a6a4a" stroke-width="1" stroke-dasharray="1.4 3.4"/>
          <path d="M23.94 14.13C20.6 18.96 17 22.32 11.72 24.64C6.45 26.96 0.91 27.18 -4.6 26.15C-10.11 25.12 -16.96 23.6 -20.43 18.87C-23.9 14.13 -25.91 10.43 -27.04 4.74C-28.16 -0.94 -25.52 -8.27 -22.6 -12.93C-19.68 -17.59 -15.78 -21.92 -10.84 -24.78C-5.9 -27.64 -0.31 -25.94 5.07 -25.2C10.45 -24.47 15.71 -23.03 19.25 -18.62C22.8 -14.22 26.06 -10.85 27.8 -5.14C29.53 0.57 27.28 9.3 23.94 14.13Z" fill="none" stroke="#a8754c" stroke-width=".9"/>
          <g stroke="#77492f" stroke-width="1.2" stroke-linecap="round">${cmpTicks}</g>
          ${ordinal(45)}${ordinal(135)}${ordinal(225)}${ordinal(315)}
          ${cardinal(90, '#e9c987', '#c1904f')}${cardinal(180, '#c06a48', '#7f4a33')}${cardinal(270, '#e9c987', '#c1904f')}${cardinal(0, '#c06a48', '#7f4a33')}
          <path d="M5.4 3.84C4.67 5.04 2.67 6.25 1.3 6.67C-0.08 7.1 -0.78 6.69 -2.04 6.15C-3.29 5.6 -4.88 5 -5.71 3.82C-6.55 2.63 -6.08 1.19 -6.15 -0.11C-6.22 -1.4 -5.55 -3.59 -4.63 -4.63C-3.72 -5.67 -2.4 -5.99 -1.09 -6.25C0.23 -6.5 1.56 -6.22 2.71 -5.59C3.87 -4.97 5.13 -4.23 5.86 -3.04C6.58 -1.85 6.51 -1.37 6.55 0.01C6.6 1.4 6.12 2.65 5.4 3.84Z" fill="#f5e0ae" stroke="#6e3d29" stroke-width="1.4"/>
          <path d="M1.87 -1.28C2.19 -0.92 2.23 -0.07 2.11 0.36C1.98 0.79 2.02 1.06 1.74 1.45C1.45 1.83 0.72 2.13 0.27 2.15C-0.19 2.18 -0.33 2.32 -0.77 2.13C-1.2 1.94 -1.74 1.45 -1.99 1.04C-2.24 0.64 -2.23 0.09 -2.12 -0.35C-2.01 -0.79 -1.78 -1.25 -1.47 -1.59C-1.17 -1.94 -0.82 -2.18 -0.35 -2.22C0.12 -2.26 0.62 -2.08 1.02 -1.88C1.43 -1.68 1.56 -1.65 1.87 -1.28Z" fill="#7f4a33"/>
        </g>
        <path d="M60 2 l3.4 6 l-3.4 4.6 l-3.4 -4.6 Z" fill="#c06a48" stroke="#6e3d29" stroke-width=".9" stroke-linejoin="round"/>
        <g font-family="'Kalam', cursive, sans-serif" font-size="17" font-weight="600" fill="#6b3f2b" text-anchor="middle">
          <text x="60" y="36">N</text><text x="112" y="86">E</text><text x="60" y="146">S</text><text x="9" y="86">W</text>
        </g>
      </svg>`;
  return {
    type: 'map',
    kicker: 'RAILWAY ATLAS',
    title: 'Travel',
    tabs: '',
    content: `${ATLAS_CSS}<div class="map-layout${bigText ? ' atl-list-layout' : ''}">
      <div class="atl-wrap">
        <div class="map-board atl-board${bigText ? ' atl-list' : ''}" aria-label="Map of the regions">
          ${artSvg}${bannerSvg}${compassSvg}
          ${nodes}
        </div>
      </div>
      <aside class="map-detail atl-detail">
        ${selLocked ? `<div class="map-detail-head">
          <span class="map-emblem is-locked" aria-hidden="true">${contentIcon('mark', 'locked', 'ui-icon ci')}</span>
          <div class="map-title-row">
            <span class="map-tag">Locked</span>
            <h3>Not open yet</h3>
          </div>
        </div>
        <p class="detail-tagline"><strong>A route the valley keeps for later.</strong></p>
        <div class="notice map-notice">${lockMark()}<span>Follow an open line to find the way in.</span></div>` : `<div class="map-detail-head">
          <span class="map-emblem">${ci('region', selId)}</span>
          <div class="map-title-row">
            <span class="map-tag">${sel.chapter === 'frontier' ? 'Frontier' : `Chapter ${sel.chapter}`}</span>
            <h3>${esc(sel.name)}</h3>
          </div>
        </div>
        <p class="detail-tagline"><strong>${esc(sel.tagline)}.</strong></p>
        <div class="palette-row">
          ${sel.palette.map((c) => `<i class="palette-dot" style="--c:${c}"></i>`).join('')}
          <span class="detail-meta">${sel.chapter === 'frontier' ? '' : `${sel.dayMinutes} min`}</span>
        </div>
        ${leads.length ? `<div class="sketch-card leads-card-sheet">
          <span class="leads-card-tape" aria-hidden="true"></span>
          <span class="panel-kicker">Leads here</span>
          <div class="lead-mini-list">${leadHtml}</div>
        </div>` : ''}`}
        <button class="btn btn-primary travel-btn${isHere ? ' is-here' : ''}" data-travel-go="${selId}" ${canGo ? '' : 'disabled'}>${travelLabel}</button>
      </aside>
    </div>`,
    footer: `<span class="fact-stamp">${s.world.unlocked.length} open • ${s.world.visited.length} visited</span>${app.mapParent === 'journal'
      ? `<button class="btn btn-small" data-qa="back" data-panel-action="map-back">Back</button>`
      : `<button class="btn btn-small" data-qa="back" data-panel-action="close">Close</button>`}`,
  };
}

// The tool wheel is Purl's peg board: a hand-painted plank with six hand-cut
// seed-packet cards taped up in staggered rows, and a keeper's tag that shows
// whichever tool is being peeked at. Nothing here is a circle: no rings, no
// round blobs, just crooked paper, washi tape, twine and brass tacks.
const WHEEL_META = {
  can: { tilt: '-2.6deg', soft: '-0.8deg', dy: '4px', wash: '#9ccbd2', accent: '#2f6d63', tape: '#f0b27a', tapeTilt: '-6deg', label: 'Drip can', quip: 'Four squares to a can.' },
  hook: { tilt: '2.2deg', soft: '0.7deg', dy: '-3px', wash: '#ecd08d', accent: '#8a5a22', tape: '#9ec9b4', tapeTilt: '5deg', label: 'Lid hook', quip: 'Lids, knots and currents.' },
  pick: { tilt: '-1.6deg', soft: '-0.5deg', dy: '5px', wash: '#e3a78f', accent: '#a8492f', tape: '#f2d58a', tapeTilt: '-4deg', label: 'Seam pick', quip: 'Tap the seam, not the stone.' },
  fork: { tilt: '2.8deg', soft: '0.9deg', dy: '-2px', wash: '#b4d19f', accent: '#36776b', tape: '#e9a48d', tapeTilt: '6deg', label: 'Root fork', quip: 'Loosen, lift, sniff.' },
  flag: { tilt: '-2.1deg', soft: '-0.7deg', dy: '5px', wash: '#eda18e', accent: '#a8492f', tape: '#9fc3d6', tapeTilt: '-5deg', label: 'Way flag', quip: 'Red cloth, old promise.' },
  rod: { tilt: '1.9deg', soft: '0.6deg', dy: '0px', wash: '#c3b6e4', accent: '#4b3f78', tape: '#f0c983', tapeTilt: '4deg', label: 'Long rod', quip: 'For the far catch.' },
};
const WHEEL_FALLBACK = { tilt: '0deg', soft: '0deg', dy: '0px', wash: '#e2c894', accent: '#6a5741', tape: '#ecc98b', tapeTilt: '-3deg', label: 'Pocket tool', quip: 'A small useful thing.' };

export function renderWheel(app, previewTool) {
  const s = app.state;
  const preview = previewTool || s.tools.selected;
  const owned = new Set(s.tools.owned);
  const selected = TOOLS.find((t) => t.id === preview) || TOOLS[0];
  const selectedMeta = WHEEL_META[selected.id] || WHEEL_FALLBACK;
  const previewOwned = owned.has(preview);
  const previewEquipped = preview === s.tools.selected;
  const can = waterCanState(s);
  const canEmpty = can.empty;
  const tools = TOOLS.map((tool, i) => {
    const m = WHEEL_META[tool.id] || WHEEL_FALLBACK;
    const isOwned = owned.has(tool.id);
    const isEquipped = tool.id === s.tools.selected;
    const isPreview = preview === tool.id;
    const canDry = tool.id === 'can' && isOwned && canEmpty;
    const state = canDry ? (isEquipped ? 'in hand · empty' : 'empty · refill') : isEquipped ? 'in hand' : isOwned ? 'ready' : 'on the peg';
    const stateAria = canDry ? 'empty, refill at the gutter or rain tank' : isEquipped ? 'in hand' : isOwned ? 'ready in the kit' : 'on the peg, not in the kit yet';
    return `<button class="wheel-tool ${isPreview ? 'previewed' : ''} ${isEquipped ? 'equipped' : ''} ${isOwned ? '' : 'locked'} ${canDry ? 'is-empty' : ''}" type="button" ${['pick', 'can'].includes(tool.id) ? `data-qa="${tool.id}" ` : ''}data-wheel-tool="${tool.id}" aria-pressed="${isPreview}" aria-label="${esc(tool.name)}: ${stateAria}. Preview tool." style="--tilt:${m.tilt};--soft:${m.soft};--dy:${m.dy};--wash:${m.wash};--tape:${m.tape};--tape-tilt:${m.tapeTilt};--i:${i}">
      <span class="wheel-tape" aria-hidden="true"></span>
      <span class="wheel-patch" aria-hidden="true"><span class="wheel-icon">${icon(TOOL_ICON[tool.id] || 'spark')}</span></span>
      <span class="wheel-copy">
        <span class="wheel-name">${esc(m.label)}</span>
        <span class="wheel-state ${isEquipped ? 'is-hand' : isOwned ? 'is-ready' : 'is-peg'}">${isOwned ? '' : icon('lock', 'ui-icon wheel-lock')}<span>${state}</span></span>
        ${tool.id === 'can' && isOwned ? `<span class="wheel-pours" aria-hidden="true">${can.pours.map((full) => `<i class="${full ? 'is-full' : ''}"></i>`).join('')}</span>` : ''}
      </span>
      ${isPreview ? '<span class="wheel-pick" aria-hidden="true">this one!</span>' : ''}
    </button>`;
  }).join('');
  const tagTone = previewEquipped ? 'is-hand' : previewOwned ? 'is-ready' : 'is-peg';
  const previewCanDry = preview === 'can' && previewOwned && canEmpty;
  const tagState = previewEquipped
    ? (previewCanDry ? 'in hand, empty' : 'in hand')
    : previewOwned ? (previewCanDry ? 'empty, needs a refill' : 'ready when you are') : 'still on the peg';
  const quip = previewOwned
    ? (previewCanDry ? 'Empty. Refill at the gutter or rain tank.' : selectedMeta.quip)
    : 'Not in the kit yet. Soon, perhaps.';
  const takeLabel = previewEquipped ? 'In your hand' : previewOwned ? 'Take it' : 'Not in the kit yet';
  const center = `<button class="wheel-center ${previewEquipped ? 'is-equipped' : ''} ${previewOwned ? '' : 'is-locked'} ${previewCanDry ? 'is-empty' : ''} ${tagTone}" type="button" data-wheel-equip="${preview}" style="--wash:${selectedMeta.wash};--accent:${selectedMeta.accent}" aria-label="${previewOwned ? (previewEquipped ? `${esc(selected.name)} is equipped` : `Equip ${esc(selected.name)}`) : `${esc(selected.name)} is not in the kit yet`}">
    <svg class="wheel-tag-string" viewBox="0 0 96 34" aria-hidden="true" focusable="false">
      <path d="M 48 9 C 45 18 41 25 38 33" />
      <path d="M 48 9 C 52 18 55 25 58 33" />
      <path class="wheel-tack" d="M 41 3 l 8 -2 l 3 8 l -8 2 z" />
    </svg>
    <span class="wheel-eye" aria-hidden="true"></span>
    <span class="wheel-tag-state">${tagState}</span>
    <span class="wheel-center-patch" aria-hidden="true">${icon(TOOL_ICON[selected.id] || 'spark', 'ui-icon wheel-center-icon')}</span>
    <span class="wheel-center-copy">
      <strong>${esc(selected.name)}</strong>
      <small class="wheel-quip">${esc(quip)}</small>
    </span>
    <span class="wheel-take">${previewOwned ? '' : icon('lock', 'ui-icon wheel-take-lock')}<span>${takeLabel}</span>${previewOwned && !previewEquipped ? '<svg class="wheel-take-arrow" viewBox="0 0 34 16" aria-hidden="true" focusable="false"><path d="M 2 9 C 10 3 20 4 30 8 M 24 3 L 31 8 L 23 13" /></svg>' : ''}</span>
    ${previewEquipped ? '<span class="wheel-stamp" aria-hidden="true">equipped</span>' : ''}
  </button>`;
  // openPanel and previewWheelTool swap the panel HTML right after this
  // returns, which drops keyboard focus on the floor. Once the new markup is
  // in place, hand focus back to the card being peeked at so Tab and Enter
  // carry on from there (and pointer users see no focus ring).
  if (typeof document !== 'undefined' && typeof queueMicrotask === 'function') {
    queueMicrotask(() => {
      if (app?.panelKind !== 'wheel') return;
      document.querySelector('#panel-content .wheel-tool.previewed')?.focus({ preventScroll: true });
    });
  }
  return {
    kicker: "PURL'S POCKET KIT",
    title: 'Tool wheel',
    tabs: '',
    content: `<div class="wheel-stage">
      <div class="tool-wheel" role="group" aria-label="Purl's tools">
        <div class="wheel-head" aria-hidden="true">
          <span class="wheel-sign">Pick a peg!</span>
          <svg class="wheel-scribble" viewBox="0 0 72 30" focusable="false">
            <path d="M 4 9 C 20 2 43 4 53 12 C 61 19 52 27 43 23 C 36 20 42 11 54 12 C 63 13 67 18 68 25" />
            <path d="M 60 18 L 68 25 L 57 26" />
          </svg>
          <svg class="wheel-doodle wheel-doodle-leaf" viewBox="0 0 64 38" focusable="false">
            <path d="M 3 33 C 18 29 38 20 60 7" />
            <path d="M 17 28 C 17 19 23 13 31 13 C 31 21 25 27 17 28 Z" />
            <path d="M 31 20 C 33 11 40 6 48 7 C 47 15 40 20 31 20 Z" />
            <path d="M 22 25 C 28 25 34 28 37 34 C 30 35 24 32 22 25 Z" />
            <path d="M 43 15 C 49 15 55 18 57 24 C 51 25 45 22 43 15 Z" />
          </svg>
          <svg class="wheel-doodle wheel-doodle-spark" viewBox="0 0 30 30" focusable="false">
            <path d="M 15 2 C 16 9 18 12 26 14 C 18 16 16 19 15 27 C 14 19 12 16 4 14 C 12 12 14 9 15 2 Z" />
          </svg>
        </div>
        <svg class="wheel-twine" viewBox="0 0 560 18" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d="M 2 10 C 70 2 130 16 200 9 C 270 2 320 15 392 9 C 460 3 510 15 558 7" vector-effect="non-scaling-stroke" />
        </svg>
        <div class="wheel-cards">${tools}</div>
        <div class="wheel-board-foot" aria-hidden="true">
          <svg class="wheel-doodle wheel-doodle-sprout" viewBox="0 0 28 30" focusable="false">
            <path d="M 14 28 C 14 20 14 14 15 7" />
            <path d="M 14 17 C 8 17 4 13 4 7 C 10 7 14 11 14 17 Z" />
            <path d="M 15 12 C 16 6 20 2 26 2 C 26 8 22 12 15 12 Z" />
          </svg>
          <span class="wheel-board-note">one pocket, six pegs</span>
        </div>
      </div>
      ${center}
      <div class="wheel-foot">
        <p class="wheel-help"><strong>${esc(selected.name)}.</strong> ${esc(selected.desc)}</p>
        <p class="wheel-hint">Tap a card, then the tag.${previewEquipped ? ' Equipped.' : ''}</p>
      </div>
    </div>`,
    footer: `<button class="btn btn-small" data-qa="back" data-panel-action="close">Cancel <kbd>Esc</kbd></button>
      <button class="btn btn-primary" data-qa="equip" data-wheel-equip="${preview}">Equip ${esc(selected.name)} <kbd>E</kbd></button>`,
    preview,
  };
}

export function renderBuild(app, selectedPlan = null, buildMode = null) {
  const s = app.state;
  const available = Object.entries(BUILDINGS).filter(([, b]) => s.home.phase >= b.phase);
  const cards = Object.entries(BUILDINGS).map(([id, b]) => {
    const locked = s.home.phase < b.phase;
    return `<button class="plan-card plan-art-card ${selectedPlan === id ? 'selected' : ''} ${locked ? 'locked' : ''}" data-plan="${id}" ${locked ? 'disabled' : ''}>
      <span class="plan-art">${ci('building', id)}</span>
      <h4>${esc(b.name)}</h4>
      <div class="plan-meta">${Object.entries(b.cost).map(([k, n]) => `<span class="ichip cost-chip">${ci('material', k)}<span>${n} ${esc(k)}</span></span>`).join('')}${b.loan ? '<span class="ichip">loaner</span>' : ''}</div>
      <div class="plan-foot"><span class="tag">${b.w} × ${b.d}</span><span class="tag ${locked ? 'warn' : ''}">${locked ? lockMark() : ''}phase ${b.phase}</span></div>
    </button>`;
  }).join('');
  const chosen = selectedPlan ? BUILDINGS[selectedPlan] : null;
  return {
    kicker: `BUILD • PHASE ${s.home.phase}`,
    title: chosen ? `Place ${chosen.name}` : 'Choose a plan',
    tabs: '',
    content: `<div class="notice">${ci('tab', 'home', 'ui-icon ci notice-ic')}<span>Time pauses while you build.</span></div>
      <div class="plan-grid">${cards}</div>
      ${chosen ? `<div class="sketch-card chosen-plan-card" style="margin-top:14px">
        <span class="plan-art chosen-art">${ci('building', selectedPlan)}</span>
        <div>
          <span class="panel-kicker">${buildMode ? 'GHOST READY' : 'SELECTED'}</span>
          <h4>${esc(chosen.name)}</h4>${buildMode ? '<p>Arrows move • R turns • E places.</p>' : ''}
          <div class="plan-meta">${Object.entries(chosen.cost).map(([k, n]) => `<span class="ichip cost-chip">${ci('material', k)}<span>${n} ${esc(k)}</span></span>`).join('')}</div>
        </div>
      </div>` : ''}`,
    footer: buildMode
      ? `<span class="fact-stamp">${buildMode.x.toFixed(1)}, ${buildMode.z.toFixed(1)} • ${Math.round(buildMode.rotation * 180 / Math.PI)}°</span>
         <div style="display:flex;gap:8px"><button class="btn btn-small" data-build-action="rotate">Rotate R</button><button class="btn btn-small" data-build-action="cancel">Cancel</button><button class="btn btn-primary" data-build-action="place">${pen('confirm')} Place</button></div>`
      : chosen
        ? `<button class="btn btn-small" data-panel-action="close">Cancel</button><button class="btn btn-primary" data-build-action="begin" data-plan="${selectedPlan}">Show footprint</button>`
        : `<span class="fact-stamp">${available.length} plans open</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
  };
}

// ---------- Ticket desk: paper tickets + conductor's punch ----------

// Per-mode ink: tilt, rubber stamp, stub wording, the hand-cut silhouette seed
// and the paint on the ticket's own train. Every colour sits low on the
// saturation dial so the desk reads as printed vintage card, not signal red.
const TICKET_INK = {
  hearth: { tilt: '-1.3deg', stamp: 'PATIENT', stub: 'ADMIT', ink: '#82513f', wash: '#d8b57f', wash2: '#b98377', logo: -2.4, cut: 11 },
  wanderer: { tilt: '0.9deg', stamp: 'INTENDED', stub: 'ADMIT', ink: '#3b5265', wash: '#93b5b2', wash2: '#cdb07f', logo: 1.6, cut: 23 },
  wild: { tilt: '-0.7deg', stamp: 'BOLDER', stub: 'ADMIT', ink: '#45573e', wash: '#a9b98c', wash2: '#c69773', logo: -1.2, cut: 37 },
  custom: { tilt: '1.2deg', stamp: 'TUNABLE', stub: 'ADMIT', ink: '#4f4066', wash: '#b0a2c9', wash2: '#cfb27f', logo: 2, cut: 51 },
  oneWay: { tilt: '-0.5deg', stamp: 'ONE WAY', stub: 'ONE WAY', ink: '#6e3d48', wash: '#c7a1a8', wash2: '#8f574c', logo: 0.6, cut: 67 },
};

// A hand-cut ticket silhouette: a torn, gently wavy rectangle with the odd nick
// bitten out of the edge. Seeded per mode, so no two tickets share an outline.
function ticketCut(seed) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const w = () => (rnd() - 0.5) * 2;
  const pts = [];
  const push = (x, y) => pts.push(`${Math.max(0, Math.min(100, x)).toFixed(2)}% ${Math.max(0, Math.min(100, y)).toFixed(2)}%`);
  push(1.4 + w() * 0.5, 3.6 + w() * 0.8);
  for (let i = 1; i <= 10; i += 1) {
    const x = 1.4 + (i / 10) * 97.2;
    const nick = rnd() < 0.18 ? 1.1 + rnd() * 0.9 : 0;
    push(x + w() * 0.42, 1.4 + Math.abs(w()) * 1.1 + nick);
  }
  push(98.6 + w() * 0.4, 3.4 + w() * 0.8);
  for (let i = 1; i <= 6; i += 1) push(98.7 + w() * 0.6, 3.4 + (i / 7) * 93.2);
  push(98.5 + w() * 0.4, 96.6 + w() * 0.7);
  for (let i = 1; i <= 10; i += 1) {
    const x = 98.6 - (i / 10) * 97.2;
    const nick = rnd() < 0.18 ? 1.1 + rnd() * 0.9 : 0;
    push(x + w() * 0.42, 98.6 - Math.abs(w()) * 1.1 - nick);
  }
  push(1.4 + w() * 0.4, 96.6 + w() * 0.7);
  for (let i = 1; i <= 6; i += 1) push(1.3 + w() * 0.6, 96.6 - (i / 7) * 93.2);
  return `polygon(${pts.join(',')})`;
}

// Five hand-scribbled trains, one per ticket: a round kettle tank engine with a
// sprout cart (Hearth), a streamlined porthole railcar with a pennant
// (Wanderer), a tall-stacked logger hauling a tree (Wild), a riveted box engine
// with a gear and a gauge (Custom), and a long lantern-lit sleeper with a
// one-way arrow (One-Way). Same ink classes, different bones.
const TRAIN_ART = {
  hearth: `
    <path class="ink" d="M47 8.2c-1.8-2.6.2-5.2 3-4.8 1-2.6 4.4-3 6-.6 2-1 4.4.4 4.4 2.6 1.8.2 2.8 1.8 2.2 3.6"/>
    <path class="ink" d="M31.4 12.2c-2-.6-2.6-2.4-1.8-4"/>
    <path d="M27.41 15.07C30.7 14.48 33.55 13.72 36.99 14.22C40.44 14.71 45.6 16.29 48 17.77C50.4 19.25 50.89 20.93 50.92 22.86C50.96 24.79 49.93 26.79 48.19 28.53C46.46 30.26 44.82 31.39 41.32 32.28C37.82 33.17 32.47 32.39 29.04 31.88C25.62 31.38 23.21 30.31 21.16 28.79C19.11 27.27 16.03 25.58 16.19 23.55C16.35 21.52 17.88 19.32 20.09 17.77C22.3 16.21 24.12 15.67 27.41 15.07Z" class="fill ink"/>
    <path class="fill2 ink" d="M30.4 14.6c.2-3 2-4.8 4.8-4.8s4.6 1.8 4.8 4.8z"/>
    <path class="fill ink" d="M44.8 15.2l.8-6.8h5.4l.8 6.8z"/>
    <path class="fill2 ink" d="M51.6 26.2V14.4c0-1.6 1-2.6 2.4-2.8l8.6-.6c1.4.2 2.2 1.2 2.2 2.6v12.6z"/>
    <path d="M55.31 18.97C55.13 18.42 55.33 17.71 55.63 17.24C55.93 16.77 56.25 16.4 56.73 16.12C57.21 15.85 57.72 15.8 58.28 15.81C58.83 15.81 59.33 16.09 59.76 16.44C60.19 16.79 60.59 17.06 60.69 17.65C60.79 18.23 60.68 18.78 60.53 19.33C60.38 19.88 59.97 20.2 59.53 20.55C59.09 20.89 58.39 21 57.84 21.02C57.29 21.03 56.59 20.7 56.16 20.33C55.73 19.97 55.48 19.53 55.31 18.97Z" class="fill ink"/>
    <path class="fill2 ink" d="M15.6 26.2l-6.6 4.6 8.4 1z"/>
    <path d="M29.85 29.3C30.18 30.09 30.09 30.66 29.99 31.52C29.9 32.39 29.34 33.61 28.61 34.2C27.88 34.79 27.09 34.88 26.17 35.03C25.24 35.18 24.37 34.67 23.63 34.15C22.89 33.64 22.26 32.96 21.98 32.1C21.69 31.24 21.86 30.61 22.07 29.79C22.28 28.97 22.42 28.25 23.04 27.62C23.66 26.98 24.94 26.51 25.82 26.41C26.7 26.31 27.41 26.37 28.2 26.84C28.99 27.31 29.51 28.51 29.85 29.3Z" class="fill ink"/>
    <path d="M45.67 30.06C45.82 30.96 45.79 32.54 45.18 33.31C44.56 34.07 44.02 34.46 43.12 34.77C42.22 35.08 40.91 35.07 39.99 34.86C39.06 34.66 38.77 34.07 38.09 33.45C37.41 32.82 37.02 31.42 36.98 30.49C36.94 29.56 37.27 28.98 37.7 28.15C38.13 27.31 38.52 26.8 39.43 26.47C40.34 26.14 41.53 25.99 42.47 26.18C43.41 26.37 44.16 27.11 44.71 27.83C45.27 28.56 45.51 29.17 45.67 30.06Z" class="fill ink"/>
    <path d="M55.15 29.28C55.47 28.65 56.28 28.24 56.9 27.98C57.53 27.72 57.94 27.62 58.62 27.78C59.3 27.93 60.09 28.41 60.57 28.91C61.06 29.41 61.12 29.96 61.16 30.63C61.21 31.3 61.26 31.89 60.93 32.51C60.61 33.12 60.01 33.75 59.36 34C58.71 34.25 58.31 34.33 57.65 34.2C56.98 34.06 56.29 33.87 55.84 33.37C55.39 32.86 54.93 32.29 54.73 31.62C54.53 30.94 54.83 29.91 55.15 29.28Z" class="fill2 ink"/>
    <path class="ink" d="M26 30.6l.2-.2M41.4 30.6l-.2.1M58 31v.1"/>
    <path class="fill ink" d="M70 24.6h20l-1.4 7H71.4z"/>
    <path d="M75.17 28.6C75.76 28.51 76.64 28.58 77.1 29C77.56 29.41 77.89 29.74 78.12 30.31C78.36 30.88 78.22 31.47 78.15 32.07C78.08 32.66 77.51 33.37 77.02 33.69C76.52 34.02 76.05 34.34 75.42 34.36C74.8 34.39 74.35 34.11 73.86 33.78C73.36 33.44 72.92 33.12 72.7 32.55C72.47 31.97 72.41 31.16 72.61 30.58C72.81 30 73.04 29.43 73.57 29.09C74.09 28.76 74.58 28.68 75.17 28.6Z" class="fill2 ink"/>
    <path d="M83.63 28.96C84.16 28.71 84.54 28.39 85.16 28.45C85.78 28.51 86.49 28.92 86.95 29.31C87.41 29.7 87.94 30.4 87.97 31.03C88 31.66 88.02 32.06 87.74 32.62C87.46 33.19 86.98 33.51 86.46 33.81C85.94 34.1 85.44 34.24 84.84 34.22C84.24 34.2 83.37 33.98 82.93 33.53C82.5 33.08 82.2 32.44 82.18 31.84C82.15 31.23 82.14 30.47 82.47 29.96C82.81 29.44 83.09 29.21 83.63 28.96Z" class="fill2 ink"/>
    <path class="fill2 ink" d="M78.2 24.6l.8-4.8h5l.8 4.8z"/>
    <path class="fill ink" d="M81.6 19.8c-.4-2.6 1.4-4.6 4.4-5.2.4 2.8-1.2 4.8-4.4 5.2z"/>
    <path class="ink" d="M6 33.4c24-1.4 48-1.6 72-1.2s48 .4 68-.8"/>
    <path class="ink" d="M16 34l-1.4 1.8M32 33.4l-1 2M50 33.2v2M70 33.2l.6 2M90 33.2l1 2M108 33.3l1.2 1.9M124 33.4l1.2 1.7"/>
    <path class="ink" d="M12 20.6c-2.6.2-5 .8-7 2M14.6 24.6c-1.8.4-3.4 1-4.6 1.8"/>
  `,
  wanderer: `
    <path class="ink" d="M62 13.6l3.6-6.4 3.6 6.4M65.6 7.4V2.8l9.4-1-3 2.8 3 2.8-9.4.4"/>
    <path class="fill ink" d="M13.6 23.6c5.4-4.8 12.6-7.6 22.6-8.8 13.6-1.6 34-1.6 47.6.2 6.2.8 10.6 3.2 13.4 6.2 4.4.2 8.6 1.2 12.2 2.8-3.4 2.6-9 3.6-16 4-15 1-36.6 1-50 .4-12-.4-22.8-.8-29.8-4.8z"/>
    <path class="fill2 ink" d="M26.4 21.2l8.6-4.4 1.4 5-8.8 1.8z"/>
    <path d="M45.53 16.65C46.24 16.64 47.24 16.94 47.85 17.27C48.46 17.61 48.72 17.81 49.01 18.46C49.31 19.11 49.36 20.3 49.17 20.97C48.97 21.65 48.64 22.09 48.12 22.56C47.6 23.04 46.87 23.26 46.18 23.24C45.49 23.23 45.19 23.27 44.51 23.03C43.84 22.79 43.2 21.82 42.98 21.17C42.76 20.53 42.82 19.71 42.95 19.05C43.07 18.39 43.07 18.22 43.55 17.7C44.03 17.17 44.82 16.67 45.53 16.65Z" class="fill2 ink"/>
    <path d="M54.78 19.2C54.83 18.51 55.04 18.05 55.47 17.5C55.9 16.96 56.47 16.7 57.12 16.53C57.77 16.35 58.96 16.43 59.58 16.73C60.21 17.02 60.72 17.52 60.94 18.17C61.16 18.82 61.22 19.29 61.17 19.96C61.13 20.63 61.03 21.18 60.6 21.74C60.16 22.31 59.1 22.64 58.44 22.77C57.78 22.9 57.05 22.79 56.43 22.49C55.81 22.18 55.54 22.12 55.19 21.49C54.84 20.87 54.72 19.88 54.78 19.2Z" class="fill2 ink"/>
    <path d="M66.93 20.5C66.81 19.83 66.6 19.2 66.88 18.57C67.15 17.93 67.6 17.29 68.19 16.96C68.78 16.63 69.49 16.17 70.19 16.25C70.9 16.34 71.29 16.6 71.86 16.97C72.43 17.34 72.9 17.66 73.12 18.34C73.33 19.02 73.5 19.96 73.23 20.62C72.96 21.28 72.3 21.85 71.77 22.27C71.23 22.68 70.53 22.89 69.83 22.91C69.13 22.94 68.67 22.87 68.1 22.43C67.53 21.99 67.06 21.16 66.93 20.5Z" class="fill2 ink"/>
    <path d="M84.49 22C84.01 22.48 83.19 22.81 82.57 22.94C81.95 23.07 81.25 23.08 80.65 22.81C80.04 22.54 79.68 21.95 79.32 21.42C78.96 20.89 78.9 20.11 79.02 19.49C79.13 18.86 79.41 18.4 79.8 17.88C80.19 17.37 80.74 17.28 81.33 17.08C81.93 16.88 82.46 16.76 83.06 17.05C83.65 17.34 84.37 17.8 84.71 18.38C85.04 18.95 85.15 19.71 85.08 20.36C85.01 21.01 84.96 21.52 84.49 22Z" class="fill2 ink"/>
    <path d="M92.9 17.97C93.46 18.01 94.26 18.66 94.59 19.1C94.93 19.55 94.87 20.1 94.93 20.63C94.98 21.16 95.02 21.51 94.68 21.96C94.34 22.41 93.68 22.95 93.16 23.18C92.64 23.4 92.08 23.39 91.57 23.15C91.05 22.91 90.64 22.54 90.26 22.13C89.89 21.72 89.77 21.21 89.8 20.67C89.83 20.12 89.98 19.47 90.31 19.03C90.64 18.59 91.1 18.32 91.61 18.1C92.12 17.88 92.33 17.92 92.9 17.97Z" class="fill2 ink"/>
    <path class="ink" d="M40 14.2l2.6-4.4c1.8-2.6 5.6-3 7.6-.8 2-1.2 4.8-.2 5.2 2"/>
    <path class="fill ink" d="M56.4 13.2l1-3.8h8l.8 3.8z"/>
    <path d="M38.01 26.19C38.73 26.24 39.79 26.35 40.33 26.88C40.86 27.41 41.25 27.88 41.45 28.61C41.66 29.34 41.52 30.09 41.29 30.8C41.06 31.5 40.55 32.03 39.94 32.44C39.34 32.85 38.94 33 38.21 33.13C37.47 33.25 36.28 32.87 35.77 32.33C35.25 31.8 34.95 31.16 34.71 30.48C34.47 29.8 34.37 29.15 34.62 28.44C34.86 27.72 35.45 27.07 36.08 26.71C36.72 26.36 37.29 26.14 38.01 26.19Z" class="fill2 ink"/>
    <path d="M62.04 26.98C62.64 27.4 62.97 27.8 63.29 28.48C63.62 29.15 63.48 30.1 63.26 30.78C63.04 31.47 62.73 32.15 62.12 32.56C61.51 32.97 60.74 33.15 60.02 33.2C59.31 33.25 58.86 33.09 58.23 32.73C57.6 32.38 57.19 32.05 56.91 31.37C56.64 30.69 56.35 29.41 56.56 28.67C56.78 27.94 57.36 27.45 57.94 26.99C58.51 26.53 59.24 26.25 59.99 26.24C60.75 26.23 61.43 26.57 62.04 26.98Z" class="fill2 ink"/>
    <path d="M81.88 26.99C82.46 26.52 83.32 26.44 84.04 26.37C84.76 26.3 85.69 26.54 86.3 27C86.91 27.46 87.45 28.23 87.53 29C87.61 29.76 87.48 30.37 87.26 31.08C87.04 31.78 86.54 32.34 85.95 32.82C85.35 33.29 84.72 33.2 83.99 33.22C83.27 33.25 82.19 33.01 81.61 32.52C81.02 32.03 80.64 31.16 80.46 30.42C80.28 29.68 80.45 29.01 80.72 28.3C80.98 27.58 81.3 27.46 81.88 26.99Z" class="fill2 ink"/>
    <path class="ink" d="M38 29.6l.2-.2M60 29.8l-.2.1M84 29.8v.1"/>
    <path class="ink" d="M104 14.6c5-.8 10-1.4 16-1.6M108 19.4c4-.6 8-.8 12-1"/>
    <path class="ink" d="M6 33.4c24-1.2 50-1.4 74-1.2s46 .4 66-.6"/>
    <path class="ink" d="M20 34l-1.4 1.8M42 33.6l-1 2M66 33.4v2M92 33.4l.8 2M116 33.4l1 1.8"/>
  `,
  wild: `
    <path class="ink" d="M32.6 8.2c-1.8-2.6.2-5.2 3-4.8 1-2.6 4.4-3 6-.6 2.2-1 4.8.6 4.6 3 1.8.4 2.6 2.2 2 3.8"/>
    <path class="ink" d="M50.6 6.2c1.8-.6 3.8 0 4.8 1.6 1.6.2 2.6 1.6 2.4 3"/>
    <path class="fill2 ink" d="M10 32.4l6.4-9.4 6.6-.4-2 9.8z"/>
    <path class="ink" d="M17.4 23.4l-1.4 4.6M20.6 23l-1.6 5M16.6 28.4l4.4.2M14.6 31l6.4.2"/>
    <path d="M27.15 16.23L45.8 17.02Q48.6 16.6 49.68 19.74L47.72 25.83Q48.6 29 45.21 28.77L26.54 29.08Q22.6 29 22.24 25.98L22.28 19.53Q22.6 16.6 27.15 16.23Z" class="fill ink"/>
    <path class="fill2 ink" d="M28.6 16.6l1.6-8.2h5.4l1.4 8.2z"/>
    <path class="ink" d="M28.8 11.2h8"/>
    <path class="fill2 ink" d="M42 16.4c0-2.8 1.2-4.4 3-4.7 1.8.3 3 1.9 3 4.7z"/>
    <path class="fill ink" d="M48.6 29V14.6l12.2-1.6V29z"/>
    <path class="fill2 ink" d="M51 17h7.4v4.8H51z"/>
    <path class="fill2 ink" d="M55.4 12.4l.8-4.2h4l.8 4.2z"/>
    <path d="M22.76 30.17C22.88 29.28 23.08 28.49 23.62 27.72C24.16 26.96 25.42 26.7 26.27 26.5C27.13 26.29 27.7 26.25 28.6 26.48C29.51 26.7 30.45 28.13 30.88 28.91C31.3 29.7 31.34 30.64 31.06 31.46C30.77 32.29 30.31 32.93 29.69 33.49C29.08 34.05 28.63 34.46 27.78 34.61C26.93 34.77 26.12 34.66 25.36 34.27C24.6 33.89 23.27 33.35 22.99 32.46C22.7 31.57 22.64 31.07 22.76 30.17Z" class="fill ink"/>
    <path d="M35.94 32.26C35.54 31.52 35.17 30.93 35.19 29.99C35.21 29.05 36.14 28.09 36.81 27.53C37.48 26.96 37.88 26.68 38.74 26.39C39.6 26.11 40.38 26.45 41.14 26.84C41.91 27.24 43.06 27.88 43.38 28.71C43.69 29.54 43.77 30.6 43.51 31.41C43.26 32.21 43.25 32.69 42.66 33.32C42.07 33.95 41.42 34.48 40.56 34.75C39.7 35.02 38.34 34.78 37.52 34.37C36.71 33.97 36.35 33.01 35.94 32.26Z" class="fill ink"/>
    <path d="M52.99 30.43C52.99 29.71 53.76 28.84 54.22 28.32C54.69 27.81 55.43 27.29 56.17 27.3C56.91 27.3 57.1 27.56 57.77 27.77C58.44 27.98 59.13 28.59 59.52 29.21C59.9 29.84 59.83 30.46 59.71 31.15C59.58 31.84 59.4 32.63 58.9 33.15C58.4 33.68 57.77 34.1 57.04 34.22C56.32 34.33 55.22 34.21 54.64 33.77C54.06 33.33 53.59 32.9 53.36 32.22C53.14 31.55 53 31.16 52.99 30.43Z" class="fill2 ink"/>
    <path class="ink" d="M27 30.6h12.6M39.6 30.6l.2-.2M56.4 30.8v.1"/>
    <path class="fill ink" d="M67 25.4h31v5.8H67z"/>
    <path d="M75.43 29.56C75.83 30.02 75.98 30.39 76.1 30.96C76.21 31.53 76.15 32.25 75.88 32.76C75.61 33.27 75.41 33.71 74.9 34.02C74.39 34.33 73.4 34.45 72.84 34.31C72.27 34.16 71.68 33.79 71.3 33.36C70.92 32.92 70.7 32.61 70.66 32.03C70.63 31.44 70.62 30.9 70.92 30.41C71.23 29.92 71.84 29.36 72.35 29.11C72.86 28.86 73.08 28.73 73.69 28.75C74.29 28.78 75.04 29.1 75.43 29.56Z" class="fill2 ink"/>
    <path d="M91.64 33.76C91.15 34.06 90.33 34.33 89.75 34.33C89.17 34.33 88.56 34.12 88.17 33.68C87.78 33.25 87.51 32.82 87.35 32.26C87.2 31.71 87.22 31.17 87.45 30.65C87.69 30.12 88.06 29.61 88.53 29.26C89.01 28.92 89.41 28.76 90.01 28.76C90.61 28.76 91.17 28.95 91.7 29.25C92.24 29.56 92.52 30.15 92.68 30.72C92.84 31.3 92.7 32.24 92.51 32.8C92.32 33.35 92.13 33.45 91.64 33.76Z" class="fill2 ink"/>
    <path class="ink" d="M82 25.4v-7.4"/>
    <path class="fill2 ink" d="M82 18.4c-4.8.2-7.8-2.2-7.6-5.6 2.6.2 4.6 1 6 2.4.2-2.6 1.6-4.6 4-5.8 2 1.2 3.2 3 3.4 5.6 1.6-1.2 3.6-1.8 5.6-1.8.4 3.2-2.2 5.4-6.6 5.2z"/>
    <path class="ink" d="M6 33.4c24-1.4 48-1.4 72-1.2s46 .4 66-.8"/>
    <path class="ink" d="M18 34l-1.4 1.8M36 33.4l-1 2M54 33.2v2M74 33.2l.6 2M94 33.2l1 2M112 33.3l1.2 1.8M128 33.4l1.2 1.7"/>
  `,
  custom: `
    <path class="fill ink" d="M22.6 15.2h28.2v13.4H22.6z"/>
    <path class="fill2 ink" d="M27.4 15.2l.8-7.8h5.6l.8 7.8z"/>
    <path class="ink" d="M28 11.6h5.8"/>
    <path class="ink" d="M42.4 15.2v-5.4c0-2.2 1.8-3.2 3.8-2.4l3.6 1.4"/>
    <path d="M52.55 7.57C52.94 7.82 53.36 8.09 53.49 8.55C53.63 9.01 53.65 9.58 53.57 10.05C53.48 10.51 53.38 10.66 53.02 10.96C52.65 11.27 52.03 11.51 51.57 11.58C51.11 11.65 50.5 11.51 50.11 11.24C49.71 10.98 49.47 10.59 49.35 10.15C49.23 9.7 49.23 9.53 49.29 9.08C49.36 8.64 49.65 8.11 49.99 7.82C50.33 7.53 50.7 7.24 51.17 7.19C51.64 7.13 52.17 7.32 52.55 7.57Z" class="fill2 ink"/>
    <path d="M31.47 18.59C32.06 17.78 33.63 17.66 34.53 17.48C35.43 17.29 36.07 17.37 36.91 17.79C37.75 18.2 38.77 19.18 39.22 20.03C39.68 20.89 39.46 21.16 39.44 22.1C39.43 23.04 38.9 23.84 38.34 24.56C37.78 25.28 36.92 26.03 35.99 26.23C35.05 26.42 34.12 26.57 33.18 26.21C32.24 25.84 31.52 24.96 31.06 24.11C30.59 23.26 30.07 22.15 30.2 21.13C30.33 20.12 30.87 19.41 31.47 18.59Z" class="fill2 ink"/>
    <path class="ink" d="M35 16.4v10.8M29.6 21.8h10.8M31.2 18l7.6 7.6M38.8 18l-7.6 7.6"/>
    <path d="M35 20.3C35.32 20.29 35.63 20.39 35.91 20.56C36.19 20.73 36.27 20.99 36.38 21.28C36.5 21.57 36.48 21.94 36.4 22.24C36.32 22.54 36.15 22.85 35.88 23.01C35.6 23.17 35.32 23.32 35 23.32C34.68 23.33 34.49 23.19 34.23 23.03C33.97 22.86 33.7 22.54 33.57 22.25C33.45 21.95 33.51 21.74 33.59 21.45C33.67 21.15 33.82 20.77 34.09 20.61C34.36 20.44 34.69 20.31 35 20.3Z" class="fill ink"/>
    <path class="ink" d="M25.6 17.2l.2-.2M25.6 20.4l.2-.2M25.6 24.6l.2-.2M47.2 17.2l.2-.2M47.2 20.4l.2-.2M47.2 24.6l.2-.2"/>
    <path class="fill ink" d="M50.8 28.6V13.4h12.8v15.2z"/>
    <path d="M54.58 20.03C54.23 19.5 53.98 18.95 54.12 18.31C54.26 17.68 54.65 17.03 55.07 16.57C55.49 16.12 55.95 15.75 56.58 15.62C57.21 15.5 57.56 15.45 58.18 15.66C58.8 15.87 59.37 16.44 59.78 16.95C60.18 17.45 60.22 18.04 60.27 18.69C60.31 19.33 59.96 19.83 59.58 20.32C59.19 20.81 58.79 21.21 58.19 21.42C57.6 21.63 56.78 21.74 56.18 21.49C55.59 21.24 54.92 20.56 54.58 20.03Z" class="fill2 ink"/>
    <path class="ink" d="M57.2 18.6l1.8-2.2"/>
    <path d="M54.67 23.24L59.25 23.36Q60 23.2 59.99 24.13L59.92 25.97Q60 26.6 59.26 26.64L54.61 26.47Q54 26.6 53.76 25.76L54.2 23.85Q54 23.2 54.67 23.24Z" class="fill ink"/>
    <path class="fill2 ink" d="M13.8 28.2l5.8-4.6 3.4 4.6-2.2 3.6h-6z"/>
    <path d="M30.14 33.38C29.58 34.03 28.61 34.49 27.77 34.55C26.93 34.6 26.34 34.69 25.54 34.35C24.74 34.02 23.93 32.97 23.58 32.21C23.24 31.45 23.17 31.08 23.16 30.23C23.15 29.37 23.67 28.63 24.15 27.93C24.64 27.22 25.87 26.59 26.73 26.55C27.59 26.5 27.95 26.63 28.7 26.97C29.46 27.32 30.12 27.89 30.61 28.57C31.1 29.24 31.4 30.15 31.28 31.01C31.16 31.87 30.71 32.74 30.14 33.38Z" class="fill ink"/>
    <path d="M44.46 28.22C44.94 28.88 45.37 29.36 45.41 30.21C45.45 31.06 45.19 31.99 44.75 32.7C44.31 33.42 43.89 34.09 43.07 34.38C42.24 34.67 41.14 34.61 40.31 34.45C39.48 34.29 39.09 34.1 38.46 33.49C37.84 32.88 37.57 32.05 37.4 31.21C37.23 30.38 37.6 29.32 37.97 28.57C38.34 27.81 39.06 27.31 39.81 26.89C40.55 26.47 41.15 26.56 41.99 26.66C42.83 26.76 43.98 27.55 44.46 28.22Z" class="fill ink"/>
    <path class="ink" d="M27.2 30.6h14.2M22 30.6l-2.4 1.6"/>
    <path d="M60.5 32.48C60.17 33.09 59.57 33.44 59.01 33.81C58.46 34.18 57.71 34.38 57.03 34.24C56.35 34.11 55.95 33.84 55.41 33.42C54.86 33 54.87 32.52 54.61 31.91C54.34 31.31 54.45 30.32 54.77 29.75C55.08 29.17 55.22 28.5 55.85 28.2C56.49 27.91 57.13 27.67 57.81 27.76C58.49 27.85 59.27 28.16 59.72 28.65C60.17 29.14 60.54 29.45 60.74 30.11C60.95 30.77 60.82 31.88 60.5 32.48Z" class="fill2 ink"/>
    <path class="fill2 ink" d="M68.2 24.2l1.8-6h18l2 6v7.2h-21.8z"/>
    <path class="ink" d="M68.8 24.2h20.4"/>
    <path class="ink" d="M74 18.2c0-2 1.4-3.4 3.4-3.4s3.4 1.4 3.4 3.4"/>
    <path d="M77.08 32.51C76.79 33.05 76.69 33.27 76.2 33.63C75.71 33.99 75.23 34.25 74.61 34.37C74 34.49 73.14 34 72.63 33.66C72.13 33.33 71.78 32.88 71.55 32.3C71.31 31.71 71.54 30.83 71.81 30.3C72.08 29.77 72.36 29.38 72.84 29.02C73.32 28.66 73.95 28.54 74.56 28.54C75.16 28.54 75.79 28.76 76.24 29.17C76.68 29.59 77 30.02 77.17 30.61C77.34 31.19 77.37 31.97 77.08 32.51Z" class="fill2 ink"/>
    <path d="M84.63 28.83C85.2 28.61 85.89 28.57 86.48 28.62C87.07 28.68 87.82 29.14 88.19 29.61C88.55 30.08 88.71 30.65 88.8 31.24C88.9 31.82 88.86 32.34 88.52 32.86C88.18 33.37 87.88 33.68 87.33 33.95C86.79 34.22 86.19 34.41 85.57 34.35C84.94 34.3 84.34 33.7 83.9 33.29C83.47 32.88 83.07 32.22 83.03 31.59C83 30.96 83.13 30.53 83.43 29.99C83.74 29.46 84.06 29.05 84.63 28.83Z" class="fill2 ink"/>
    <path class="ink" d="M6 33.4c22-1.2 46-1.4 70-1.2s48 .4 68-.8"/>
    <path class="ink" d="M16 34l-1.4 1.8M34 33.4l-1 2M52 33.2v2M72 33.2l.6 2M92 33.2l1 2M110 33.3l1.2 1.8"/>
  `,
  oneWay: `
    <path class="ink" d="M30.4 7.8c-1.8-2.4-.2-4.6 2.4-4.4 1.2-2.4 4.6-2.2 5.2.2 2 .2 2.8 2 2 3.8"/>
    <path class="fill ink" d="M17.4 27.8c-1.8-2-1.8-5 .4-6.8l12.4-9.8c2.2-1.6 4.8-2.4 7.8-2.6l51.6-1.6c4.8-.2 8 1.8 9 5.2l1.4 5.2c.8 3.2.2 6.4-2 8.4-9.8 2.6-24.6 3.2-38.2 3-14.6-.2-29.4-.8-41.6-1.8z"/>
    <path class="fill2 ink" d="M24.6 17.8l1.8-5.2h4.8l1 5.2z"/>
    <path d="M23.6 17.93C23.91 18.43 23.99 18.96 24.04 19.52C24.1 20.07 24 20.73 23.64 21.19C23.29 21.65 22.76 22.15 22.19 22.26C21.61 22.38 21.23 22.36 20.66 22.25C20.09 22.14 19.62 21.75 19.29 21.29C18.96 20.82 18.68 20.14 18.74 19.59C18.81 19.03 18.79 18.51 19.14 18.05C19.48 17.58 20.08 17.21 20.61 16.99C21.14 16.77 21.91 16.75 22.42 17.03C22.94 17.3 23.29 17.44 23.6 17.93Z" class="fill2 ink"/>
    <path class="ink" d="M15.4 19.6l-3.2-.6M15.6 21.8l-2.6 1.2M16.6 17.4l-2.2-1.8"/>
    <path class="fill2 ink" d="M17 26.2l-5.6 4.8 8.8 1.2z"/>
    <path d="M38.54 17.06L43.9 16.97Q45.2 17.2 45.23 18.85L44.94 21.84Q45.2 23.6 43.31 23.81L38.65 23.6Q36.8 23.6 36.4 22.1L37.16 18.54Q36.8 17.2 38.54 17.06Z" class="ink"/>
    <path d="M50.62 16.87L56.43 17.29Q57.8 17 58.14 18.88L57.77 22.04Q57.8 23.4 56.41 23.36L50.71 23.37Q49.4 23.4 49.27 21.97L49.79 18.44Q49.4 17 50.62 16.87Z" class="fill2 ink"/>
    <path d="M63.99 16.52L69.14 16.83Q70.4 16.8 70.23 18.23L70.36 21.81Q70.4 23.2 68.57 22.92L63.78 23.04Q62 23.2 62.13 21.9L61.91 18.71Q62 16.8 63.99 16.52Z" class="ink"/>
    <path d="M75.9 16.69L81.44 16.53Q83 16.8 82.96 18.2L82.79 21.85Q83 23.2 81.77 23.23L76.23 22.93Q74.6 23.2 74.81 21.76L74.62 18.64Q74.6 16.8 75.9 16.69Z" class="ink"/>
    <path d="M89.19 16.5L94.29 16.91Q95.6 16.8 95.84 18.53L95.24 21.82Q95.6 23.2 93.62 22.98L88.41 22.95Q87.2 23.2 87.37 21.43L87.12 18.35Q87.2 16.8 89.19 16.5Z" class="ink"/>
    <path class="ink" d="M64 26.6h15.4M75.2 23.8l3.6 2.8-3.6 2.8"/>
    <path d="M30.35 34.53C29.47 34.44 29.17 34.27 28.5 33.71C27.82 33.14 26.99 32.24 26.8 31.35C26.61 30.46 26.45 29.98 26.72 29.07C26.98 28.16 27.56 27.15 28.36 26.59C29.16 26.03 30.49 25.71 31.46 25.79C32.44 25.86 33.14 26.23 33.95 26.79C34.76 27.35 35.16 28.28 35.36 29.22C35.56 30.15 35.62 30.91 35.29 31.8C34.96 32.69 33.99 33.47 33.25 33.98C32.52 34.48 31.23 34.63 30.35 34.53Z" class="fill ink"/>
    <path d="M55.02 28.13C55.63 28.16 56.16 28.43 56.62 28.85C57.09 29.26 57.39 29.94 57.46 30.55C57.52 31.15 57.39 32.2 57.02 32.7C56.64 33.2 56.57 33.34 56.02 33.65C55.46 33.96 54.4 33.95 53.81 33.79C53.22 33.62 53.07 33.48 52.58 33.1C52.1 32.72 51.69 31.83 51.69 31.21C51.69 30.59 51.68 30.01 52.05 29.51C52.43 29.01 52.95 28.6 53.5 28.31C54.04 28.03 54.41 28.11 55.02 28.13Z" class="fill2 ink"/>
    <path d="M82.37 26.79C83.16 27.31 83.64 28.06 83.94 28.91C84.23 29.77 84.7 30.31 84.49 31.25C84.29 32.18 83.44 33.54 82.66 34.01C81.88 34.48 81.05 34.89 80.13 34.99C79.21 35.1 78.74 34.94 77.97 34.44C77.2 33.93 76.52 33.5 76.02 32.7C75.52 31.89 75.37 30.66 75.49 29.7C75.6 28.73 76.38 27.82 77.09 27.18C77.79 26.54 78.49 26.62 79.36 26.47C80.23 26.33 81.58 26.26 82.37 26.79Z" class="fill ink"/>
    <path class="ink" d="M31 30.4l.2-.2M54.6 31v.1M80 30.6l-.2.1"/>
    <path class="ink" d="M6 33.4c24-1.2 50-1.4 74-1.2s46 .4 66-.6"/>
    <path class="ink" d="M22 34l-1.4 1.8M46 33.6l-1 2M70 33.4v2M96 33.4l.8 2M118 33.4l1.2 1.8"/>
  `,
};

function trainScribble(ink, mode = 'hearth') {
  const art = TRAIN_ART[mode] || TRAIN_ART.hearth;
  return `<svg class="tk-train tk-train-${mode}" viewBox="0 0 152 36" aria-hidden="true" focusable="false" style="--tk-ink:${ink.ink};--tk-wash:${ink.wash};--tk-wash2:${ink.wash2};transform:rotate(${ink.logo}deg)">${art}</svg>`;
}
const TK_NOISE = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.36 0 0 0 0 0.23 0 0 0 0 0.1 0 0 0 0.26 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E\")";
const TK_PAPER = `${TK_NOISE} 0 0 / 150px 150px, linear-gradient(168deg, #f4ead5 0%, #eee1c8 48%, #e3d3b6 100%)`;
const TICKET_CSS = `<style>
.tk-desk { position: relative; }
.tk-grid.mode-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 26px; padding: 6px 5px 10px; perspective: 900px; }
.tk-grid .tk-ticket {
  --tk-tilt: 0deg; position: relative; display: block; width: 100%; margin: 0; padding: 0;
  border: 0; border-radius: 18px 13px 19px 15px / 15px 19px 13px 17px; background: none; box-shadow: none; color: #3d2b1c;
  text-align: left; cursor: pointer; font: inherit; -webkit-tap-highlight-color: transparent;
  transform: rotate(var(--tk-tilt)); transform-origin: 50% 60%;
  filter: drop-shadow(0 1px 0 rgba(255, 250, 236, 0.6)) drop-shadow(0 4px 4px rgba(66, 40, 18, 0.3));
  transition: transform 170ms ease, filter 170ms ease, opacity 220ms ease;
}
.tk-grid .tk-ticket.oneway { grid-column: 1 / -1; }
.tk-grid .tk-paper {
  position: relative; display: flex; align-items: stretch; width: 100%; min-height: 108px; border-radius: 0;
  clip-path: var(--tk-cut, polygon(0 0, 100% 0, 100% 100%, 0 100%));
  background:
    radial-gradient(90% 130% at 8% 0%, rgba(255, 253, 242, 0.92) 0%, rgba(255, 250, 233, 0) 54%),
    radial-gradient(75% 95% at 96% 100%, rgba(140, 90, 42, 0.28) 0%, rgba(140, 90, 42, 0) 62%),
    radial-gradient(48% 62% at 70% 14%, rgba(166, 114, 54, 0.16) 0%, rgba(166, 114, 54, 0) 70%),
    radial-gradient(34% 44% at 26% 90%, rgba(146, 96, 46, 0.16) 0%, transparent 72%),
    ${TK_PAPER};
}
.tk-grid .tk-paper::before {
  content: ""; position: absolute; inset: 5px 6px; pointer-events: none;
  border: 0; border-radius: 0; transform: rotate(-0.15deg);
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 110' preserveAspectRatio='none'%3E%3Cpath d='M10 8C60 4 130 8 200 6S340 3 390 8C395 38 389 76 393 103C330 108 270 104 200 107S52 110 8 104C4 76 10 42 6 11Z' fill='none' stroke='%23875c40' stroke-opacity='.55' stroke-width='1.5' stroke-linecap='round' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E") center / 100% 100% no-repeat;
}
.tk-main { position: relative; flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; justify-content: center; padding: 11px 12px 10px 17px; }
.tk-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding-right: 2px; }
.tk-line { font-family: var(--sans); font-size: 0.52rem; font-weight: 800; letter-spacing: 0.2em; text-transform: uppercase; color: #82604a; white-space: nowrap; }
.tk-serial { font-family: var(--hand); font-size: 1rem; font-weight: 700; line-height: 1; color: #84594a; transform: rotate(-3deg); }
.tk-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 1px; }
.tk-name { font-family: "Kalam", cursive, sans-serif; font-size: 1.95rem; font-weight: 600; line-height: 1; color: #332a22; letter-spacing: 0.012em; white-space: nowrap; }
.tk-blurb { display: block; font-family: "Kalam", system-ui, sans-serif; font-size: 0.82rem; font-weight: 500; line-height: 1.28; color: #5a4d40; }
.tk-stub {
  position: relative; flex: 0 0 58px; display: flex; flex-direction: column; align-items: center;
  justify-content: space-between; padding: 9px 2px 8px;
  border-left: 2px dashed rgba(112, 68, 36, 0.5);
  background: linear-gradient(90deg, rgba(132, 84, 40, 0.17), rgba(132, 84, 40, 0.03) 55%, rgba(255, 250, 235, 0.2));
}
.tk-hole-slot { position: relative; width: 22px; height: 22px; display: grid; place-items: center; }
.tk-hole {
  position: relative; z-index: 1; width: 15px; height: 15px; border-radius: 46% 54% 48% 52% / 52% 48% 54% 46%;
  background: radial-gradient(circle at 40% 34%, #5b3d27 0%, #3a2618 42%, #1c110a 100%);
  box-shadow: 0 0 0 2.5px #e7d7b8, 0 0 0 3.8px rgba(112, 70, 38, 0.55), inset 0 2px 2px rgba(0, 0, 0, 0.55);
}
.tk-ring { position: absolute; left: 50%; top: 50%; width: 16px; height: 16px; margin: -8px; border-radius: 46% 54% 48% 52% / 52% 48% 54% 46%; border: 2px solid #a06a5a; opacity: 0; pointer-events: none; }
.tk-stub-text { writing-mode: vertical-rl; transform: rotate(180deg); font-family: var(--sans); font-size: 0.49rem; font-weight: 800; letter-spacing: 0.18em; text-transform: uppercase; color: #75594a; white-space: nowrap; }
.oneway .tk-stub-text { font-size: 0.45rem; letter-spacing: 0.1em; }
.tk-stamp {
  flex: 0 0 auto; font-family: "Kalam", cursive, sans-serif; font-size: 1.06rem; font-weight: 600; letter-spacing: 0.1em;
  text-transform: uppercase; line-height: 1; color: #8f5546; border: 2px solid currentColor;
  border-radius: 7px 11px 8px 10px; padding: 3px 7px 2px 9px; box-shadow: inset 0 0 0 1px rgba(165, 63, 40, 0.55);
  transform: rotate(-6deg) translateY(1px); opacity: 0.3; mix-blend-mode: multiply; white-space: nowrap; pointer-events: none;
  transition: opacity 160ms ease;
}
.tk-ticket.selected .tk-stamp { opacity: 0.92; }
.tk-grid .tk-ticket.selected {
  transform: rotate(var(--tk-tilt)) translateY(3px) scale(0.985);
  filter: drop-shadow(0 1px 0 rgba(255, 250, 236, 0.55)) drop-shadow(0 2px 2px rgba(66, 40, 18, 0.24)); z-index: 2;
}
.tk-ticket.selected .tk-paper { box-shadow: inset 0 0 0 100px rgba(150, 96, 82, 0.05), inset 0 0 26px rgba(120, 62, 30, 0.28); }
.tk-ticket.selected .tk-paper::before { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 110' preserveAspectRatio='none'%3E%3Cpath d='M10 8C60 4 130 8 200 6S340 3 390 8C395 38 389 76 393 103C330 108 270 104 200 107S52 110 8 104C4 76 10 42 6 11Z' fill='none' stroke='%236e4232' stroke-opacity='.82' stroke-width='2.3' stroke-linecap='round' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E") center / 100% 100% no-repeat; }
.tk-ticket.selected .tk-name { color: #4d3128; }
.tk-ticket.selected .tk-line { color: #8a5e50; }
.tk-grid .tk-ticket:not(.selected):hover {
  transform: rotate(calc(var(--tk-tilt) * 1.6)) translateY(-4px); box-shadow: none; z-index: 3;
  filter: drop-shadow(0 2px 0 rgba(255, 250, 236, 0.6)) drop-shadow(0 10px 9px rgba(66, 40, 18, 0.3));
}
.tk-grid .tk-ticket:not(.selected):hover .tk-paper::before { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 110' preserveAspectRatio='none'%3E%3Cpath d='M10 8C60 4 130 8 200 6S340 3 390 8C395 38 389 76 393 103C330 108 270 104 200 107S52 110 8 104C4 76 10 42 6 11Z' fill='none' stroke='%236e4232' stroke-opacity='.82' stroke-width='2.3' stroke-linecap='round' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E") center / 100% 100% no-repeat; }
.tk-grid .tk-ticket:not(.selected):active {
  transform: rotate(var(--tk-tilt)) translateY(2px) scale(0.985); box-shadow: none;
  filter: drop-shadow(0 1px 0 rgba(255, 250, 236, 0.55)) drop-shadow(0 2px 2px rgba(66, 40, 18, 0.24));
}
.tk-grid .tk-ticket:focus-visible { outline: 2.5px dashed #8f5a4b; outline-offset: 4px; }
.tk-chip {
  position: absolute; right: 24.5px; top: 15.5px; width: 10px; height: 10px; border-radius: 44% 56% 48% 52% / 54% 46% 54% 46%; z-index: 6;
  background: #e1cfae; box-shadow: inset 0 0 0 1px rgba(110, 72, 36, 0.45), 0 1px 1px rgba(50, 30, 12, 0.4);
  opacity: 0; pointer-events: none;
}
.tk-chk {
  position: absolute; z-index: 5; right: 112px; top: 50%; margin-top: -17px; font-family: var(--display);
  font-size: 2.3rem; font-weight: 700; line-height: 1; letter-spacing: 0.07em; color: #94564a;
  border: 3px double #94564a; border-radius: 7px 11px 8px 10px; padding: 2px 9px 3px 12px;
  transform: rotate(-11deg) scale(2.4); opacity: 0; pointer-events: none; mix-blend-mode: multiply;
}
.tk-oneway {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 14px; padding: 9px 14px;
  border: 1.5px dashed rgba(138, 88, 74, 0.6); border-radius: 8px 14px 9px 13px;
  background: rgba(255, 241, 222, 0.6); color: #654440; font-family: var(--sans); font-size: 0.78rem;
}
.tk-oneway-copy strong { font-family: var(--hand); font-size: 1.08rem; font-weight: 700; letter-spacing: 0.01em; margin-right: 3px; }
.tk-oneway .inline-check { margin: 0 0 0 auto; display: inline-flex; align-items: center; gap: 7px; font-size: 0.74rem; color: #654440; cursor: pointer; }
.tk-oneway input { accent-color: #8f5a4b; width: 17px; height: 17px; }
.tk-oneway.tk-need { animation: tk-need 520ms ease; }
.tk-footrow { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 13px; }
.tk-footnote { font-family: var(--hand); font-size: 1rem; color: #7c6a54; }
.tk-press {
  position: absolute; z-index: 8; right: 9px; top: -30px; width: 40px; height: 58px; pointer-events: none;
  opacity: 0; transform-origin: 50% 92%; filter: drop-shadow(0 5px 4px rgba(40, 26, 14, 0.35));
}
.tk-press svg { display: block; width: 100%; height: 100%; overflow: visible; }
.tk-burst { position: absolute; z-index: 9; right: 29px; top: 20px; width: 0; height: 0; pointer-events: none; }
.tk-burst i {
  position: absolute; left: -4px; top: -3px; width: 10px; height: 6px; opacity: 0; display: block;
  background: var(--c, #c7a87c); clip-path: polygon(8% 20%, 92% 0, 100% 78%, 12% 100%);
  box-shadow: 0 1px 0 rgba(60, 40, 20, 0.25);
}
.tk-burst i:nth-child(1) { --dx: -60px; --dy: -38px; --rot: -300deg; --c: #c7a273; }
.tk-burst i:nth-child(2) { --dx: 40px; --dy: -52px; --rot: 260deg; --c: #b07c6d; }
.tk-burst i:nth-child(3) { --dx: 66px; --dy: -14px; --rot: 320deg; --c: #86a294; }
.tk-burst i:nth-child(4) { --dx: 52px; --dy: 34px; --rot: 420deg; --c: #c7a273; }
.tk-burst i:nth-child(5) { --dx: -34px; --dy: 46px; --rot: -240deg; --c: #a691c0; }
.tk-burst i:nth-child(6) { --dx: -64px; --dy: 12px; --rot: -420deg; --c: #86a294; }
.tk-burst i:nth-child(7) { --dx: 10px; --dy: -60px; --rot: 180deg; --c: #b07c6d; }
.tk-burst i:nth-child(8) { --dx: 22px; --dy: 56px; --rot: 360deg; --c: #c7a273; }
.tk-desk-live .tk-ticket:not(.tk-punching) { opacity: 0.3; filter: drop-shadow(0 2px 2px rgba(66, 40, 18, 0.14)) saturate(0.55); }
.tk-desk-live { animation: tk-desk-shake 440ms cubic-bezier(0.3, 0.7, 0.3, 1) 190ms both; }
.tk-ticket.tk-punching { z-index: 30; pointer-events: none; animation: tk-pop 1150ms cubic-bezier(0.22, 0.9, 0.25, 1) both; }
.tk-ticket.tk-punching .tk-blurb { opacity: 0.55; }
.tk-ticket.tk-punching .tk-stamp { opacity: 0.14; }
.tk-ticket.tk-punching .tk-boarding { opacity: 0 !important; animation: none !important; }
.tk-ticket.tk-punching::after {
  content: ""; position: absolute; right: -1px; top: -8px; width: 60px; height: 60px; z-index: 4; pointer-events: none;
  background: radial-gradient(circle, rgba(255, 246, 220, 0.95) 0%, rgba(250, 226, 178, 0.55) 38%, transparent 70%);
  opacity: 0; animation: tk-flash 460ms ease-out 205ms both;
}
.tk-ticket.tk-punching .tk-hole { animation: tk-hole-snap 980ms cubic-bezier(0.3, 1.4, 0.4, 1) 210ms both; }
.tk-ticket.tk-punching .tk-ring { animation: tk-ring-flash 700ms ease-out 220ms both; }
.tk-ticket.tk-punching .tk-chip { animation: tk-chip-fall 760ms cubic-bezier(0.35, 0.05, 0.7, 0.6) 230ms both; }
.tk-ticket.tk-punching .tk-chk { animation: tk-chk-slam 980ms cubic-bezier(0.2, 1.1, 0.3, 1) 310ms both; }
.tk-ticket.tk-punching .tk-press { animation: tk-press-slam 1150ms cubic-bezier(0.35, 0.02, 0.3, 1) both; }
.tk-ticket.tk-punching .tk-burst i { animation: tk-burst 720ms cubic-bezier(0.2, 0.7, 0.3, 1) 215ms both; }
.panel-footer [data-new-start].tk-pressing { transform: translateY(3px) scale(0.95); filter: brightness(0.92); animation: tk-btn-jolt 520ms cubic-bezier(0.3, 1.4, 0.4, 1) 180ms both; }
@keyframes tk-pop {
  0% { transform: rotate(var(--tk-tilt)) translateY(2px) scale(0.97); }
  9% { transform: rotate(calc(var(--tk-tilt) * 1.4)) translateY(5px) scale(0.955); }
  22% { transform: rotate(-1.1deg) translateY(-30px) scale(1.1); filter: drop-shadow(0 2px 0 rgba(255, 250, 236, 0.6)) drop-shadow(0 24px 20px rgba(40, 22, 8, 0.42)); }
  26% { transform: rotate(1.5deg) translate(-6px, -24px) scale(1.075); }
  30% { transform: rotate(-1.3deg) translate(5px, -26px) scale(1.085); }
  34% { transform: rotate(0.9deg) translate(-3px, -22px) scale(1.07); }
  40% { transform: rotate(-0.4deg) translateY(-19px) scale(1.06); }
  48% { transform: rotate(0.3deg) translateY(-22px) scale(1.07); }
  56% { transform: rotate(-0.1deg) translateY(-19px) scale(1.062); }
  64% { transform: rotate(0.15deg) translateY(-21px) scale(1.068); }
  100% { transform: rotate(0deg) translateY(-22px) scale(1.075); filter: drop-shadow(0 2px 0 rgba(255, 250, 236, 0.6)) drop-shadow(0 24px 20px rgba(40, 22, 8, 0.42)); }
}
@keyframes tk-desk-shake {
  0%, 100% { transform: translate(0, 0) rotate(0deg); }
  18% { transform: translate(-4px, 3px) rotate(-0.28deg); }
  36% { transform: translate(4px, -3px) rotate(0.28deg); }
  54% { transform: translate(-3px, 2px) rotate(-0.18deg); }
  72% { transform: translate(2px, -1px) rotate(0.12deg); }
  86% { transform: translate(-1px, 1px) rotate(-0.05deg); }
}
@keyframes tk-flash {
  0% { opacity: 0; transform: scale(0.3); }
  22% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.7); }
}
@keyframes tk-press-slam {
  0% { opacity: 0; transform: translate(10px, -46px) rotate(-16deg) scale(1.15); }
  8% { opacity: 1; transform: translate(3px, -25px) rotate(-7deg) scale(1.08); }
  19% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1); }
  24% { opacity: 1; transform: translate(0, 6px) rotate(0deg) scale(1.05, 0.86); }
  34% { opacity: 1; transform: translate(-2px, -20px) rotate(8deg) scale(1.02); }
  62% { opacity: 0.9; transform: translate(6px, -56px) rotate(26deg) scale(0.92); }
  100% { opacity: 0; transform: translate(12px, -84px) rotate(36deg) scale(0.86); }
}
@keyframes tk-burst {
  0% { opacity: 0; transform: translate(0, 0) rotate(0deg) scale(0.3); }
  10% { opacity: 1; transform: translate(calc(var(--dx) * 0.35), calc(var(--dy) * 0.35)) rotate(calc(var(--rot) * 0.3)) scale(1.1); }
  100% { opacity: 0; transform: translate(var(--dx), calc(var(--dy) + 26px)) rotate(var(--rot)) scale(0.75); }
}
@keyframes tk-hole-snap {
  0%, 16% { transform: scale(0.1); opacity: 0.15; }
  23% { transform: scale(2.1); opacity: 1; }
  30% { transform: scale(0.82); }
  38% { transform: scale(1.28); }
  46% { transform: scale(0.94); }
  54%, 100% { transform: scale(1); opacity: 1; }
}
@keyframes tk-ring-flash {
  0% { opacity: 0.98; transform: scale(0.5); border-width: 3px; }
  100% { opacity: 0; transform: scale(4.4); border-width: 0.6px; }
}
@keyframes tk-chip-fall {
  0% { opacity: 0; transform: translate(0, 0) rotate(0deg) scale(0.4); }
  10% { opacity: 1; transform: translate(4px, -6px) rotate(80deg) scale(1.25); }
  100% { opacity: 0; transform: translate(34px, 112px) rotate(640deg) scale(0.9); }
}
@keyframes tk-chk-slam {
  0% { opacity: 0; transform: rotate(-16deg) scale(4.4); }
  11% { opacity: 1; transform: rotate(-13deg) scale(0.78); }
  18% { transform: rotate(-10deg) scale(1.12); }
  25% { transform: rotate(-11.6deg) scale(0.96); }
  32% { transform: rotate(-10.6deg) scale(1.02); }
  40%, 100% { opacity: 1; transform: rotate(-11deg) scale(1); }
}
@keyframes tk-btn-jolt {
  0%, 100% { transform: translateY(2px) scale(0.97); }
  30% { transform: translateY(-3px) scale(1.05); }
  55% { transform: translateY(1px) scale(1.02); }
}
@keyframes tk-need {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-5px); background: rgba(244, 226, 212, 0.85); }
  45% { transform: translateX(5px); }
  70% { transform: translateX(-3px); }
}
@media (max-width: 760px) {
  .tk-grid.mode-grid { grid-template-columns: 1fr; gap: 13px; padding: 3px 2px 7px; }
  .tk-grid .tk-ticket.oneway { grid-column: auto; }
  .tk-stub { flex-basis: 52px; }
  .tk-name { font-size: 1.62rem; }
  .tk-chk { right: 74px; font-size: 2rem; }
  .tk-chip { right: 21.5px; }
  .tk-oneway .inline-check { margin-left: 0; }
}
/* ---- Selected ticket: unmistakable. Unchosen tickets dim and lose colour;
   the chosen one lifts, gains a red inked edge, a ribbon and a BOARDING ink
   stamp. Each ticket carries a hand-scribbled cartoon train in place of the
   old repeated plain-text line. ---- */
.tk-train { display: block; width: 138px; height: 32px; overflow: visible; flex: 0 0 auto; margin: -3px 0 -1px -2px; }
.tk-train .ink { fill: none; stroke: var(--tk-ink, #4a2c18); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.tk-train .fill { fill: var(--tk-wash, #dcc292); }
.tk-train .fill2 { fill: var(--tk-wash2, #b98377); }
.tk-top { align-items: center; padding-right: 0; }
.tk-serial { margin-left: auto; }
.tk-row { margin-top: 2px; }
.tk-grid .tk-ticket {
  opacity: 0.88;
  filter: saturate(0.5) brightness(0.97) drop-shadow(0 1px 0 rgba(255, 250, 236, 0.5)) drop-shadow(0 3px 3px rgba(66, 40, 18, 0.24));
}
.tk-grid .tk-ticket .tk-paper::before { border-color: rgba(120, 74, 40, 0.34); }
.tk-grid .tk-ticket:not(.selected):hover {
  opacity: 1;
  filter: saturate(0.92) drop-shadow(0 2px 0 rgba(255, 250, 236, 0.6)) drop-shadow(0 10px 9px rgba(66, 40, 18, 0.3));
}
.tk-grid .tk-ticket.selected {
  opacity: 1; z-index: 5;
  transform: rotate(var(--tk-tilt)) translateY(-7px) scale(1.04);
  filter: saturate(1.12) drop-shadow(0 0 0.9px #8d5145) drop-shadow(0 0 0.9px #8d5145) drop-shadow(0 2px 0 rgba(255, 250, 236, 0.7)) drop-shadow(0 14px 13px rgba(66, 40, 18, 0.36));
}
.tk-grid .tk-ticket.selected:hover { transform: rotate(var(--tk-tilt)) translateY(-9px) scale(1.045); }
.tk-ticket.selected .tk-paper { box-shadow: inset 0 0 0 100px rgba(150, 92, 78, 0.07), inset 0 0 24px rgba(122, 80, 68, 0.26); }
.tk-ticket.selected .tk-paper::before { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 110' preserveAspectRatio='none'%3E%3Cpath d='M10 8C60 4 130 8 200 6S340 3 390 8C395 38 389 76 393 103C330 108 270 104 200 107S52 110 8 104C4 76 10 42 6 11Z' fill='none' stroke='%236e4232' stroke-opacity='.82' stroke-width='2.3' stroke-linecap='round' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E") center / 100% 100% no-repeat; opacity: 1; }
.tk-ticket.selected .tk-serial { color: #8d5145; }
.tk-ticket.selected .tk-name { color: #432c24; }
.tk-ticket.selected .tk-blurb { color: #4a3329; }
.tk-ticket.selected .tk-stamp { opacity: 0.14; }
.tk-ticket.selected .tk-hole { box-shadow: 0 0 0 2.5px #e7d7b8, 0 0 0 3.8px rgba(140, 86, 74, 0.7), inset 0 2px 2px rgba(0, 0, 0, 0.55); }
.tk-boarding {
  position: absolute; z-index: 6; right: 40px; top: 50%; margin-top: -15px; pointer-events: none;
  font-family: "Kalam", cursive, sans-serif; font-size: 1.34rem; font-weight: 600; line-height: 1;
  letter-spacing: 0.06em; text-transform: uppercase; color: #94564a; white-space: nowrap;
  padding: 3px 9px 4px; border: 3px double #94564a; border-radius: 7px 11px 8px 10px;
  background: rgba(255, 246, 226, 0.3); mix-blend-mode: multiply;
  transform: rotate(-8deg); opacity: 0; transition: opacity 180ms ease, transform 200ms ease;
}
.tk-ticket.selected .tk-boarding { opacity: 0.94; transform: rotate(-8deg); animation: tk-board-in 420ms cubic-bezier(0.2, 1.25, 0.35, 1) both; }
@keyframes tk-board-in {
  0% { opacity: 0; transform: rotate(-16deg) scale(1.9); }
  70% { opacity: 0.96; transform: rotate(-8deg) scale(0.94); }
  100% { opacity: 0.94; transform: rotate(-8deg) scale(1); }
}
.tk-picked {
  position: absolute; left: 12px; top: -12px; z-index: 7; display: inline-flex; align-items: center; gap: 4px;
  padding: 2px 12px 3px 10px; pointer-events: none;
  font-family: "Kalam", cursive, sans-serif; font-size: 1.04rem; font-weight: 600; line-height: 1.1; color: #f6f1e3;
  background: #94564a; border: 1.5px solid #4d3b35;
  clip-path: polygon(0 16%, 6% 0, 94% 5%, 100% 18%, 96% 100%, 4% 95%);
  transform: rotate(-2.5deg); opacity: 0; transition: opacity 160ms ease;
  filter: drop-shadow(0 2px 0 rgba(60, 20, 10, 0.35));
}
.tk-picked .ui-icon { width: 13px; height: 13px; }
.tk-ticket.selected .tk-picked { opacity: 1; }
.tk-ticket.selected:not(.tk-punching) .tk-boarding { opacity: 0.94; }
.tk-ticket.tk-punching .tk-boarding { opacity: 0; }
.tk-ticket.tk-punching .tk-picked { opacity: 0.45; }
@container (max-width: 38em) {
  .tk-ticket .tk-stamp { display: none; }
  .tk-name { font-size: 1.66rem; }
}
@media (max-width: 760px) {
  .tk-grid.mode-grid { padding-left: 10px; padding-right: 10px; }
  .tk-train { width: 116px; height: 28px; }
  .tk-name { font-size: 1.56rem; }
  .tk-boarding { right: 30px; font-size: 1.08rem; margin-top: -13px; }
  .tk-grid .tk-ticket.oneway .tk-boarding { top: auto; bottom: 7px; right: 62px; margin-top: 0; font-size: 0.86rem; }
  .tk-picked { left: 8px; font-size: 0.94rem; }
  .tk-grid .tk-ticket.selected { transform: rotate(var(--tk-tilt)) translateY(-4px) scale(1.015); }
}
@media (prefers-reduced-motion: reduce) {
  .tk-grid .tk-ticket { transform: none; }
  .tk-grid .tk-ticket.selected,
  .tk-grid .tk-ticket.selected:hover { transform: translateY(2px) scale(0.99); }
  .tk-grid .tk-ticket:not(.selected):hover { transform: translateY(-2px); }
  .tk-ticket.tk-punching { animation: none; }
  .tk-desk-live { animation: none; }
  .tk-ticket.tk-punching .tk-hole, .tk-ticket.tk-punching .tk-ring, .tk-ticket.tk-punching .tk-chip,
  .tk-ticket.tk-punching .tk-press, .tk-ticket.tk-punching .tk-burst i, .tk-ticket.tk-punching::after { animation: none; }
  .panel-footer [data-new-start].tk-pressing { animation: none; }
  .tk-ticket.selected .tk-boarding { animation: none; }
  .tk-ticket.tk-punching .tk-chk { animation: tk-chk-fade 420ms ease 80ms both; }
  @keyframes tk-chk-fade { 0% { opacity: 0; transform: rotate(-11deg) scale(1); } 100% { opacity: 1; transform: rotate(-11deg) scale(1); } }
}
</style>`;

// The ticket desk wires its own punch: a capture-phase click on the start
// button plays the ~1.2 s punch on the chosen ticket and then calls
// app.startNewJourney(). main.js's own handler never sees the intercepted
// click; Enter in the seed/slot fields is taken over the same way. Errors
// (e.g. an unconfirmed One-Way ticket) fall through to main.js, which shows
// the toast. If main.js prefers to own the timing, it can add `tk-punching`
// to #ticket-picked and await ~1180 ms; the animation is pure CSS on that class.
let ticketDeskApp = null;
let ticketDeskWired = false;
let ticketPunching = false;

function wireTicketDesk(app) {
  ticketDeskApp = app;
  if (ticketDeskWired || typeof document === 'undefined') return;
  ticketDeskWired = true;
  const pickedTicket = () => document.getElementById('ticket-picked');
  const punch = (appRef) => {
    if (ticketPunching) return true;
    const ticket = pickedTicket();
    if (!ticket || !appRef?.startNewJourney) return false;
    if (appRef.newJourneyDraft?.mode === 'oneWay' && !document.getElementById('oneway-confirm')?.checked) {
      const box = document.getElementById('oneway-box');
      if (box) { box.classList.remove('tk-need'); void box.offsetWidth; box.classList.add('tk-need'); setTimeout(() => box.classList.remove('tk-need'), 620); }
      return false;
    }
    ticketPunching = true;
    const startBtn = document.querySelector('[data-new-start]');
    const desk = ticket.closest('.tk-desk');
    if (startBtn) { startBtn.disabled = true; startBtn.classList.add('tk-pressing'); }
    desk?.classList.add('tk-desk-live');
    ticket.classList.add('tk-punching');
    ticket.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    setTimeout(async () => {
      try {
        if (!ticket.isConnected) return; // panel was closed or re-rendered mid-punch
        await appRef.startNewJourney();
      } finally {
        ticketPunching = false;
        if (startBtn?.isConnected) { startBtn.disabled = false; startBtn.classList.remove('tk-pressing'); }
        if (ticket.isConnected) ticket.classList.remove('tk-punching');
        desk?.classList.remove('tk-desk-live');
      }
    }, 1180);
    return true;
  };
  document.addEventListener('click', (event) => {
    const start = event.target?.closest?.('[data-new-start]');
    if (!start || !start.closest('#panel-layer') || !pickedTicket()) return;
    if (punch(ticketDeskApp)) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    const target = event.target;
    if (!target || (target.id !== 'new-seed' && target.id !== 'new-slot') || !pickedTicket()) return;
    if (punch(ticketDeskApp)) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
}

export function renderNewJourney(app) {
  wireTicketDesk(app);
  const choice = app.newJourneyDraft || { mode: 'wanderer', seed: String(612 + Math.floor(Date.now() % 1000)), slot: `slot-${Date.now().toString(36)}`, custom: {} };
  const advanced = Boolean(app.newJourneyAdvancedOpen);
  const order = Object.keys(MODES);
  const tickets = Object.entries(MODES).map(([id, m]) => {
    const ink = TICKET_INK[id] || { tilt: '0deg', stamp: 'ADMIT', stub: 'ADMIT', ink: '#4a2c18', wash: '#dcc292', wash2: '#b98377', logo: 0, cut: 5 };
    const serial = String(order.indexOf(id) + 1).padStart(2, '0');
    const selected = choice.mode === id;
    return `<button class="mode-card tk-ticket ${selected ? 'selected' : ''} ${id === 'oneWay' ? 'oneway' : ''}" ${selected ? 'id="ticket-picked"' : ''} data-new-mode="${id}" aria-pressed="${selected}" aria-label="${esc(m.name)} ticket" title="The Valley Line" style="--tk-tilt:${ink.tilt};--tk-cut:${ticketCut(ink.cut || 5)}">
      <span class="tk-paper">
        <span class="tk-main">
          <span class="tk-top">${trainScribble(ink, id)}<span class="tk-serial">No. ${serial}</span></span>
          <span class="tk-row"><span class="tk-name">${esc(m.name)}</span><span class="tk-stamp" aria-hidden="true">${ink.stamp}</span></span>
          <span class="tk-blurb">${esc(m.blurb)}</span>
        </span>
        <span class="tk-stub" aria-hidden="true">
          <span class="tk-hole-slot"><span class="tk-hole"></span><span class="tk-ring"></span></span>
          <span class="tk-stub-text">${ink.stub}</span>
        </span>
      </span>
      <span class="tk-picked" aria-hidden="true">${icon('confirm')} Boarding</span>
      <span class="tk-boarding" aria-hidden="true">Boarding</span>
      <span class="tk-chip" aria-hidden="true"></span>
      <span class="tk-chk" aria-hidden="true">CHK</span>
      <span class="tk-press" aria-hidden="true"><svg viewBox="0 0 40 58" focusable="false"><path d="M11.53 6.09C12.35 5.01 12.46 3.96 14.16 3.3C15.85 2.63 17.23 1.91 19.28 1.89C21.33 1.87 24.35 2.25 26.08 3.01C27.8 3.77 28.19 5.1 28.58 6.27C28.97 7.45 29.79 8.92 29.29 10.2C28.78 11.48 27.71 12.09 26.09 12.93C24.47 13.77 22.65 13.57 20.74 13.77C18.83 13.97 16.2 13.83 14.4 13.16C12.61 12.48 11.7 11.52 11.05 10.3C10.39 9.08 10.7 7.17 11.53 6.09Z" fill="#8b6f5a" stroke="#3a2c22" stroke-width="1.8"/><path d="M19.61 12.56L20.71 12.4Q23 11.5 22.81 14.59L22.94 35.81Q23 38.5 20.72 38.42L19.39 39.67Q17 38.5 17.25 36.62L17.27 15.04Q17 11.5 19.61 12.56Z" fill="#a08a72" stroke="#3a2c22" stroke-width="1.8"/><path d="M10 36.58L30.64 36.71Q34 36.5 33.28 40.75L34.82 45.5Q34 49.5 30.29 49.09L8.82 49.46Q6 49.5 5.25 46L6.03 41.12Q6 36.5 10 36.58Z" fill="#b59d80" stroke="#3a2c22" stroke-width="1.8"/><path d="M23.32 51.09C23.17 51.79 22.87 52.25 22.41 52.8C21.95 53.35 20.86 53.83 20.13 53.9C19.39 53.97 18.99 53.75 18.41 53.35C17.83 52.95 17 52.32 16.8 51.63C16.61 50.93 16.56 50.38 16.77 49.71C16.97 49.04 17.36 48.1 17.9 47.59C18.44 47.08 19.06 47.17 19.76 47.04C20.46 46.91 21.31 47.14 21.96 47.49C22.62 47.84 22.82 48.41 23.13 49.06C23.45 49.71 23.47 50.39 23.32 51.09Z" fill="#463327" stroke="#3a2c22" stroke-width="1.4"/><path d="M11 40.4h18" stroke="#6f5a45" stroke-width="1.4" stroke-linecap="round"/></svg></span>
      <span class="tk-burst" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
    </button>`;
  }).join('');
  const oneWayNotice = choice.mode === 'oneWay'
    ? `<div class="tk-oneway" id="oneway-box"><span class="tk-oneway-copy"><strong>One life.</strong> Death ends the journey.</span>
       <label class="inline-check"><input id="oneway-confirm" type="checkbox"> I understand.</label></div>`
    : '';
  const custom = choice.mode === 'custom' ? `<div class="form-row">
      <div class="form-field"><label>Aggression</label><input type="range" min="0" max="1.7" step="0.05" value="${choice.custom.aggression ?? 1}" data-new-custom="aggression" aria-label="Aggression"></div>
      <div class="form-field"><label>Damage</label><input type="range" min="0" max="1.8" step="0.05" value="${choice.custom.damage ?? 1}" data-new-custom="damage" aria-label="Damage"></div>
      <div class="form-field"><label>Drops</label><input type="range" min="0.7" max="2" step="0.05" value="${choice.custom.drops ?? 1}" data-new-custom="drops" aria-label="Drops"></div>
      <div class="form-field"><label>Hunger</label><input type="range" min="0" max="1.6" step="0.05" value="${choice.custom.hunger ?? 1}" data-new-custom="hunger" aria-label="Hunger"></div>
      <div class="form-field"><label>Day speed</label><input type="range" min="0.5" max="1.6" step="0.05" value="${choice.custom.daySpeed ?? 1}" data-new-custom="daySpeed" aria-label="Day speed"></div>
      <div class="form-field"><label>Common loss</label><input type="range" min="0" max="0.4" step="0.02" value="${choice.custom.loss ?? 0.2}" data-new-custom="loss" aria-label="Common loss"></div>
    </div>` : '';
  const advancedBlock = advanced ? `<div class="advanced-options" id="new-advanced">
      <div class="form-row">
        <div class="form-field"><label for="new-seed">Seed</label><input id="new-seed" type="text" value="${esc(choice.seed)}" autocomplete="off" maxlength="64"></div>
        <div class="form-field"><label for="new-slot">Save slot</label><input id="new-slot" type="text" value="${esc(choice.slot)}" maxlength="48"></div>
      </div>
      ${custom}
    </div>` : '';
  return {
    kicker: 'NEW JOURNEY',
    title: 'Choose a ticket',
    tabs: '',
    content: `${TICKET_CSS}<div class="tk-desk">
      <div class="tk-grid mode-grid">${tickets}</div>
      ${oneWayNotice}
      <div class="tk-footrow">
        <button class="btn btn-small advanced-toggle" data-panel-action="toggle-advanced" aria-expanded="${advanced}">${advanced ? 'Hide advanced' : 'Advanced options'}</button>
      </div>
      ${advancedBlock}
    </div>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Back</button><button class="btn btn-primary" data-new-start>Punch this ticket</button>`,
  };
}

export function renderMemorials(app) {
  const memorials = (app.slots || []).filter((s) => s.status === 'memorial');
  return {
    kicker: 'MEMORIALS',
    title: 'Memorial tickets',
    tabs: '',
    content: memorials.length ? `<div class="person-list">${memorials.map((m) => `<div class="person-card"><span class="tile-art">${ci('ticket', 'oneWay')}</span><div class="tile-copy"><strong>${esc(m.name)} <small>${esc(MODES[m.mode]?.name || m.mode)}</small></strong><p>Day ${m.day} • seed ${m.seed} • rev ${m.revision}</p></div></div>`).join('')}</div>` : `<div class="empty-state"><span class="empty-art">${ci('ticket', 'oneWay')}</span><strong>No memorial tickets</strong><p>A One-Way death leaves one here.</p></div>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button>`,
  };
}

export function renderSummitPanel(app) {
  const s = app.state;
  const c = summitChecklist(s);
  const clearance = s.engine.service ? requireClearanceText(s) : 'Choose a service first.';
  const witnessOptions = [
    `<button class="seed-btn ${s.engine.witness === 'none' ? 'selected' : ''}" data-summit="witness:none"><strong>No far witness</strong></button>`,
    `<button class="seed-btn ${s.engine.witness === 'oru' ? 'selected' : ''}" data-summit="witness:oru"><strong>Oru</strong>Pattern + lens or shutters</button>`,
    `<button class="seed-btn ${s.engine.witness === 'graduate' ? 'selected' : ''}" data-summit="witness:graduate"><strong>Far inspector</strong>2 graduates, clear test</button>`,
  ].join('');
  const serviceOptions = [
    ['elevated', 'Elevated service', 'Raised span.'],
    ['seasonal', 'Seasonal service', 'Tested gate, clear interval.'],
    ['ferry', 'Closed railway + ferry', 'Ferry carries households.'],
  ].map(([id, n, d]) => `<button class="seed-btn ${s.engine.service === id ? 'selected' : ''}" data-summit="service:${id}"><strong>${n}</strong>${d}</button>`).join('');
  const waterOptions = [
    ['sky', 'Lift the sky', 'Basin holds storms.'],
    ['stairs', 'Give back the stairs', 'Ward floods; homes move up.'],
    ['rain', 'Follow the rain', 'Reservoirs follow fronts.'],
  ].map(([id, n, d]) => `<button class="seed-btn ${s.engine.waterPolicy === id ? 'selected' : ''}" data-summit="water:${id}"><strong>${n}</strong>${d}</button>`).join('');
  return {
    kicker: 'WEATHER ENGINE • FINAL CHECKS',
    title: 'Last evening',
    tabs: '',
    content: `<div class="notice">${c.invitation.ready ? (c.pending.length ? `Next: ${esc(c.pending.join('; '))}` : 'Five threads meet here.') : `Not ready: ${esc((c.invitation.missing || []).slice(0, 3).join(', '))}${(c.invitation.missing || []).length > 3 ? `, +${c.invitation.missing.length - 3}` : ''}`}</div>
      <div class="journal-grid two-equal">
        <section class="journal-section">
          <h3><span class="h-ic">${ci('building', 'raised_bridge')}</span>Track</h3>
          <p class="field-note">${esc(clearance)}</p>
          <div class="seed-grid">${serviceOptions}</div>
          <button class="btn btn-small" data-summit="clearance" style="margin-top:10px">Test clearance</button>
          <div class="stamp-row" style="margin-top:10px"><span class="fact-stamp">${s.engine.inspectionClear === true ? 'route passes' : s.engine.inspectionClear === false ? 'route blocked' : 'untested'}</span></div>
        </section>
        <section class="journal-section">
          <h3><span class="h-ic">${ci('misc', 'eye')}</span>Witness</h3>
          <div class="seed-grid">${witnessOptions}</div>
        </section>
        <section class="journal-section">
          <h3><span class="h-ic">${ci('misc', 'drop')}</span>Water</h3>
          <div class="seed-grid">${waterOptions}</div>
          <button class="btn btn-small" data-panel-action="open-model" style="margin-top:10px">Water model</button>
        </section>
        <section class="journal-section">
          <h3><span class="h-ic">${ci('mark', 'done')}</span>Checklist</h3>
          <div class="progress-list">
            ${[['Invitation', c.invitation.ready], ['II5 right of entry', !c.pending.some((p) => p.startsWith('II5'))], ['III5 migration report', !c.pending.some((p) => p.startsWith('III5'))], ['Water policy', Boolean(c.water)], ['Service', Boolean(c.service)], ['Clearance tested', c.clear === true], ['Far witness chosen', Boolean(c.witness)]].map(([label, done]) => `<div class="progress-item ${done ? 'done' : ''}"><span class="num">${done ? pen('confirm') : ci('mark', 'open')}</span><span>${label}</span><small class="state-pill ${done ? 'on' : ''}">${done ? 'ready' : 'open'}</small></div>`).join('')}
          </div>
          <button class="btn btn-primary" data-summit="begin" ${c.readyToBegin ? '' : 'disabled'} style="margin-top:12px">Begin the last evening</button>
        </section>
      </div>`,
    footer: `<span class="fact-stamp">${c.readyToBegin ? 'all answers set' : 'open items remain'}</span><button class="btn btn-small" data-panel-action="close">Back</button>`,
  };
}

function requireClearanceText(state) {
  const s = state.engine;
  if (s.inspectionClear === true) return 'Passes. Retest if changed.';
  if (s.inspectionClear === false) return 'Blocked. Repair span, gate or ferry.';
  return 'Test service and water.';
}

export function renderCreditPanel(state, draftMode = state.film.credit.mode, draftText = state.film.credit.text) {
  const c = state.film.credit;
  const mode = draftMode === 'named' ? 'named' : 'anonymous';
  const text = draftText ?? c.text;
  return {
    kicker: 'FILM ROOM • CREDIT',
    title: 'Film credit',
    tabs: '',
    content: `<div class="mode-grid">
        <button class="mode-card ${mode === 'anonymous' ? 'selected' : ''}" data-credit-mode="anonymous"><div class="mode-head"><span class="mode-art">${contentIcon('mark', 'hidden', 'ui-icon ci art')}</span><h4>Anonymously</h4></div><p>“An anonymous expedition.”</p></button>
        <button class="mode-card ${mode === 'named' ? 'selected' : ''}" data-credit-mode="named"><div class="mode-head"><span class="mode-art">${ci('person', '_')}</span><h4>My name</h4></div><p>“An expedition by …”</p></button>
      </div>
      <div class="form-field" style="margin-top:15px"><label for="credit-text">Display credit</label><input id="credit-text" type="text" maxlength="64" value="${esc(text)}" ${mode !== 'named' ? 'disabled' : ''}></div>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Cancel</button><button class="btn btn-primary" data-panel-action="save-credit">${pen('confirm')} Save credit</button>`,
  };
}

export function renderBenchPanel() {
  return {
    kicker: 'I3 • TEACHING BENCH',
    title: 'Time the reply',
    tabs: '',
    content: `<div class="notice">${ci('tab', 'tickets', 'ui-icon ci notice-ic')}<span>Pick what delays the reply.</span></div>
      <div class="tuner-grid">
        <div class="tuner-field"><label for="bench-delay"><span class="lbl-ic">${ci('misc', 'spark')}</span>Return delay <b id="bench-delay-val">1.00 s</b></label><input id="bench-delay" type="range" min="0.1" max="2" step="0.05" value="1.00"><small>Aim for 0.6 to 1.8 s.</small></div>
        <div class="tuner-field"><label for="bench-mode"><span class="lbl-ic">${ci('material', 'rope')}</span>Second contact</label><select id="bench-mode"><option value="cord">A snagged trip cord</option><option value="pendulum">A longer pendulum weight arm</option><option value="ilex">Ilex, asked to wait</option></select></div>
      </div>
      <label class="inline-check"><input id="bench-snag" type="checkbox"> Let the cord snag once</label>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="bench-submit">${pen('confirm')} Release the contact</button>`,
  };
}

export function renderGaugePanel() {
  return {
    kicker: 'V2 • RETURN POSTAGE',
    title: 'Align the two gauges',
    tabs: '',
    content: `<div class="notice">${ci('ticket', 'wanderer', 'ui-icon ci notice-ic')}<span>The station vane carries two brass gauges. Set each gauge to the line it reads, then seat the aperture.</span></div>
      <div class="tuner-grid">
        <div class="tuner-field">
          <label>Gauge 1 • Straight cut</label>
          <label class="inline-check"><input id="gauge-straight" type="checkbox"> Gauge 1 reads true</label>
          <small>Follow the straight rail that ends at the closed gate drawing. When the cut and the drawing line up, tick this gauge.</small>
        </div>
        <div class="tuner-field">
          <label>Gauge 2 • Curling approach</label>
          <label class="inline-check"><input id="gauge-curling" type="checkbox"> Gauge 2 reads true</label>
          <small>Follow the rail that bends back toward the calibration vane. When it points at the two brass marks, tick this gauge.</small>
        </div>
      </div>
      <p class="field-note">Both gauges must read true before the aperture seats. The charcoal rubbing from the Lungworks shows both lines: two contacts, a closed gate, a curved approach.</p>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Not yet</button><button class="btn btn-primary" data-special="gauge-submit">${pen('confirm')} Seat the aperture</button>`,
  };
}

export function renderCastPanel() {
  const choices = [
    ['mend', 'person', 'ilex', 'Mend the old uniform', 'Repaired coat • brass key'],
    ['bag', 'material', 'cloth', 'Make it an everyday bag', 'Keeps seam and pockets'],
    ['hang', 'tab', 'home', 'Hang it by the door', 'Empty sleeves'],
  ];
  return {
    kicker: 'I4 • THE CLOSED GATE',
    title: 'A latch outside, none inside',
    tabs: '',
    content: `<div class="notice">${ci('building', 'signal_house', 'ui-icon ci notice-ic')}<span>What happens to the old uniform?</span></div>
      <div class="seed-grid">${choices.map(([id, kind, ic, name, desc]) => `<button class="seed-btn seed-tile" data-special-choice="${id}"><span class="tile-art">${ci(kind, ic)}</span><span class="tile-copy"><strong>${name}</strong><small>${desc}</small></span></button>`).join('')}</div>
      <input id="special-choice-value" type="hidden" value="hang">`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="cast-submit">${pen('confirm')} Choose this</button>`,
  };
}

export function renderSupperPanel() {
  const choices = [
    ['meal', 'recipe', 'shared_roast', 'Save the meal', 'Cloth goes; bowls stay hot'],
    ['invitations', 'tab', 'tickets', 'Save the invitations', 'Paper dry; supper cools'],
    ['cloth', 'material', 'cloth', 'Save the patched cloth', 'Bowls saved; cloth scarred'],
  ];
  return {
    kicker: 'II4 • THREE BOWLS TOO MANY',
    title: 'The storm takes the cloth',
    tabs: '',
    content: `<div class="notice">${ci('recipe', 'shared_roast', 'ui-icon ci notice-ic')}<span>Choose what is saved.</span></div>
      <div class="seed-grid">${choices.map(([id, kind, ic, name, desc]) => `<button class="seed-btn seed-tile" data-special-choice="${id}"><span class="tile-art">${ci(kind, ic)}</span><span class="tile-copy"><strong>${name}</strong><small>${desc}</small></span></button>`).join('')}</div>
      <input id="special-choice-value" type="hidden" value="meal">`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="supper-submit">${pen('confirm')} Reach into the gust</button>`,
  };
}

export function renderShelterNamePanel(state) {
  const raw = state?.home?.name;
  const current = raw && raw !== 'The Unnamed Stop' ? raw : 'The Last Platform';
  return {
    kicker: 'THE SHELTER',
    title: 'Name the shelter',
    tabs: '',
    content: `<div class="tuner-grid"><div class="tuner-field"><label for="shelter-name-input"><span class="lbl-ic">${ci('misc', 'flag')}</span>Shelter name</label>
      <input id="shelter-name-input" type="text" maxlength="40" value="${esc(current)}" placeholder="The Last Platform" autocomplete="off"></div></div>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="shelter-submit">${pen('confirm')} Stamp the name</button>`,
  };
}

export function renderTunerPanel() {
  return {
    kicker: 'IV2 • A BETTER SPRING',
    title: 'Tune the dark interval',
    tabs: '',
    content: `<div class="notice">${ci('crop', 'last_bell', 'ui-icon ci notice-ic')}<span>Running skips 24 game hours.</span></div>
      <div class="tuner-grid">
        <div class="tuner-field"><label for="tuner-damper"><span class="lbl-ic">${ci('misc', 'flame')}</span>Ceramic damper</label><select id="tuner-damper"><option value="cold">Cold edge</option><option value="ceramic-mid" selected>Middle warmth mark</option><option value="hot">Overheated lip</option></select><small>Avoid both extremes.</small></div>
        <div class="tuner-field"><label><span class="lbl-ic">${ci('misc', 'drop')}</span>Water circuit</label><label class="inline-check"><input id="tuner-filtered" type="checkbox" checked> One filtered fill; keep the loan pump circling</label><small>Brackish overflow raises salt.</small></div>
        <div class="tuner-field"><label><span class="lbl-ic">${ci('misc', 'shade')}</span>Shutter</label><label class="inline-check"><input id="tuner-shutter" type="checkbox" checked> Close the shutter for the dark interval</label><small>Keeps out night insects.</small></div>
        <div class="tuner-field"><label for="tuner-pitch"><span class="lbl-ic">${ci('building', 'cistern')}</span>Pump pitch <b id="tuner-pitch-val">0.53</b></label><input id="tuner-pitch" type="range" min="0.1" max="1" step="0.01" value="0.53"><small>Aim near the middle.</small></div>
      </div>
      <div class="progress-item"><span class="num">${ci('misc', 'cloud')}</span><span>24 hours under the shutter</span><small class="state-pill">skips next 18:12</small></div>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="tuner-submit">${pen('confirm')} Run the dark interval</button>`,
  };
}

export function renderModelPanel(state) {
  const policy = state.engine.waterPolicy;
  const cards = [
    ['sky', 'misc', 'cloud', 'Lift the sky', 'Basin holds storms'],
    ['stairs', 'building', 'raised_bridge', 'Give back the stairs', 'Ward floods; homes move up'],
    ['rain', 'misc', 'drop', 'Follow the rain', 'Reservoirs follow fronts'],
  ];
  return {
    kicker: 'WEATHER ENGINE • WATER MODEL',
    title: 'Water model',
    tabs: '',
    content: `<div class="notice">${ci('misc', 'drop', 'ui-icon ci notice-ic')}<span>Garden tank only.</span></div>
      <div class="seed-grid">${cards.map(([id, kind, ic, name, desc]) => `<button class="seed-btn seed-tile ${policy === id ? 'selected' : ''}" data-special-choice="${id}" data-special-kind="model"><span class="tile-art">${ci(kind, ic)}</span><span class="tile-copy"><strong>${name}</strong><small>${desc}</small></span></button>`).join('')}</div>
      <input id="special-choice-value" type="hidden" value="${esc(policy || 'sky')}">
      <div class="palette-strip" style="height:14px;margin-top:16px"><i style="background:#5cb6d3"></i><i style="background:#7dbb7e"></i><i style="background:#df8452"></i><i style="background:#6b6e9d"></i></div>
      <p class="field-note">${policy === 'stairs' ? 'Preview: lower water rises.' : policy === 'rain' ? 'Preview: routes shift next season.' : policy === 'sky' ? 'Preview: low pools clear; orchard keeps water.' : 'Pick a policy to preview.'}</p>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="model-submit">${pen('confirm')} Confirm preview</button>`,
  };
}

export function renderOruPulsePanel(app, phase = 1) {
  const pattern = app.pulsePattern || [];
  const dots = pattern.map((v) => `<i class="gap" style="width:${Math.round(10 + v * 18)}px"></i>`).join('');
  return {
    kicker: phase === 1 ? 'V3 • A PLACE IN THE SHADE' : 'V3 • REPEAT YOUR OWN PATTERN',
    title: phase === 1 ? 'Three pads, any rhythm' : 'Oru makes room for a pause',
    tabs: '',
    content: `<div class="notice">${ci('person', 'oru', 'ui-icon ci notice-ic')}<span>Tap three pads. Repeat once.</span></div>
      <div class="pulse-pad">
        <button class="pulse-key" data-pulse-key="0"><span class="pulse-ic">${ci('misc', 'spark')}</span>First</button>
        <button class="pulse-key" data-pulse-key="1"><span class="pulse-ic">${ci('misc', 'note')}</span>Second</button>
        <button class="pulse-key" data-pulse-key="2"><span class="pulse-ic">${ci('misc', 'drop')}</span>Third</button>
      </div>
      <div class="pulse-readout" id="pulse-readout">${dots || '<span style="font-size:.76rem;color:#655d54">The pads are listening.</span>'}</div>`,
    footer: phase === 1
      ? `<button class="btn btn-small" data-special="oru-even">Three even pulses</button><button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="oru-ask" ${app.pulseTaps?.length >= 3 ? '' : 'disabled'}>Ask Oru to repeat</button>`
      : `<button class="btn btn-small" data-special="oru-reset">New pattern</button><button class="btn btn-primary" data-special="oru-confirm" ${app.pulseTaps?.length >= 3 ? '' : 'disabled'}>Repeat this pattern</button>`,
  };
}

export function renderPausePanel(state) {
  const goal = openingGoal(state);
  const hint = goal ? { title: goal.title, text: goal.hint } : (openingDone(state) ? null : onboardingHint(state));
  const lead = activeLeads(state).find((l) => !l.complete) || null;
  const next = hint
    ? { title: hint.title, text: hint.text }
    : lead
      ? { title: lead.scene.title, text: lead.ready ? lead.scene.hint : (lead.reason || lead.scene.hint) }
      : null;
  return {
    kicker: 'PAUSED',
    title: 'Paused',
    tabs: '',
    content: `<div class="journal-grid two-equal">
      <section class="journal-section">
        <h3><span class="h-ic">${ci('misc', 'eye')}</span>Now</h3>
        <p class="field-note">${formatClock(state.calendar.minute)} • day ${state.calendar.day} • ${esc(displayHome(state))} • ${esc(weatherAt(state).name)}</p>
        <div class="stamp-row"><span class="ichip">${ci('ticket', state.mode)}<span>${esc(MODES[state.mode].name)}</span></span></div>
        ${next ? `<div class="sketch-card next-step-card" style="margin-top:14px"><span class="panel-kicker">${ci('misc', 'spark', 'ui-icon ci kicker-ic')} NEXT</span><h4>${esc(next.title)}</h4>${next.text ? `<p>${esc(next.text)}</p>` : ''}</div>` : ''}
      </section>
      <section class="journal-section">
        <h3><span class="h-ic">${pen('inspect')}</span>Keys</h3>
        <div class="kbd-row"><span><kbd>WASD</kbd>move</span><span><kbd>Shift</kbd>sprint</span><span><kbd>E</kbd>use</span><span><kbd>Q</kbd>tools</span><span><kbd>C</kbd>inspect</span><span><kbd>Space</kbd>evade</span><span><kbd>J</kbd>journal</span><span><kbd>M</kbd>map</span><span><kbd>Esc</kbd>pause</span></div>
      </section>
    </div>`,
    footer: `<div class="footer-actions"><button class="btn btn-small" data-panel-action="open-journal">${pen('journal')} Journal</button><button class="btn btn-small" data-panel-action="open-settings">${contentIcon('tab', 'settings', 'ui-icon ci btn-ic')}<span>Settings</span></button><button class="btn btn-small" data-panel-action="save-now">${pen('confirm')} Save</button><button class="btn btn-small" data-panel-action="to-title">${contentIcon('tab', 'tickets', 'ui-icon ci btn-ic')}<span>Ticket desk</span></button></div><button class="btn btn-primary" data-panel-action="close">Resume play</button>`,
  };
}

export function renderShop(app, tab = 'seeds') {
  const s = app.state;
  const tabIcon = { seeds: ['crop', 'pocket_bean'], materials: ['misc', 'wrench'], sell: ['misc', 'coin'], labor: ['misc', 'hand'] };
  const tabs = [['seeds', 'Seed library'], ['materials', 'Repair counter'], ['sell', 'Sell harvest'], ['labor', 'Labor board']]
    .map(([id, label]) => `<button class="panel-tab tab-with-icon" aria-selected="${tab === id}" data-shop-tab="${id}">${ci(tabIcon[id][0], tabIcon[id][1])}<span>${label}</span></button>`).join('');
  let content = '';
  if (tab === 'seeds') {
    content = `<div class="notice">${ci('crop', 'pocket_bean', 'ui-icon ci notice-ic')}<span>Packets always in stock.</span></div>
      <div class="plan-grid">${Object.entries(CROPS).filter(([id, c]) => id !== 'last_bell' && !c.story).map(([id, c]) => {
        const price = Math.max(1, Math.ceil(c.seedPrice || 2));
        const owned = s.inventory.seeds[id] || 0;
        return `<article class="plan-card plan-art-card shop-seed-card" title="${esc(c.look)}">
          <span class="plan-art">${ci('crop', id)}</span>
          <span class="panel-kicker">${c.family.toUpperCase()} • ${c.targetHours}h</span>
          <h4>${esc(c.name)}</h4>
          <div class="plan-meta"><span class="ichip">${ci('misc', 'drop')}<span>${c.water.join(' to ')}</span></span><span class="ichip">${ci('misc', c.light === 'shade' ? 'shade' : 'sun')}<span>${esc(c.light)}</span></span><span class="ichip">${ci('misc', 'basket')}<span>×${c.yield}</span></span><span class="ichip">${ci('misc', 'coin')}<span>${c.price}</span></span></div>
          <div class="shop-row"><strong>${ci('misc', 'coin')}<span>${price} washers</span></strong>${owned ? `<span class="count-badge" title="packets">${owned}</span>` : ''}</div>
          <button class="btn btn-small" data-shop-buy-seed="${id}">${ci('misc', 'coin', 'ui-icon ci btn-ic')}<span>Buy one</span></button>
        </article>`;
      }).join('')}</div>`;
  } else if (tab === 'materials') {
    content = `<div class="plan-grid">${Object.entries(SHOP_MATERIALS).map(([id, m]) => `<article class="plan-card plan-art-card">
        <span class="plan-art">${ci('material', id)}</span>
        <h4>${esc(m.name)}</h4>
        <div class="plan-meta"><span class="ichip">${ci('misc', 'coin')}<span>${m.price} washers</span></span><span class="ichip"><span>have ${s.inventory.items[id] || 0}</span></span></div>
        <button class="btn btn-small" data-shop-buy-material="${id}">${ci('misc', 'coin', 'ui-icon ci btn-ic')}<span>Buy one</span></button>
      </article>`).join('')}</div>`;
  } else if (tab === 'sell') {
    const items = Object.entries(s.inventory.ingredients).filter(([, n]) => n > 0);
    content = `<div class="person-list">${items.length ? items.map(([id, n]) => `<div class="person-card sell-row"><span class="tile-art">${ci('crop', id)}</span><div class="tile-copy"><strong>${esc(CROPS[id]?.name || id)} <span class="count-badge">×${n}</span></strong><small>${CROPS[id]?.price || 1} washers each</small></div><button class="btn btn-small" data-shop-sell="${id}">${ci('misc', 'coin', 'ui-icon ci btn-ic')}<span>Sell one</span></button></div>`).join('') : '<div class="empty-item">Bag is empty.</div>'}</div>`;
  } else {
    content = `<div class="notice">${ci('misc', 'hand', 'ui-icon ci notice-ic')}<span>No fees.</span></div>
      <div class="seed-grid">
        <button class="seed-btn seed-tile" data-shop-action="labor_shift"><span class="tile-art">${ci('misc', 'hand')}</span><span class="tile-copy"><strong>Pulley shift</strong><small>Daily • +4 washers</small></span></button>
        <button class="seed-btn seed-tile" data-shop-action="free_seed"><span class="tile-art">${ci('crop', 'pocket_bean')}</span><span class="tile-copy"><strong>Ask for a bean</strong><small>Under 3 washers • no packet</small></span></button>
        <button class="seed-btn seed-tile" data-shop-action="lost_pepper"><span class="tile-art">${ci('crop', 'bell_pepper')}</span><span class="tile-copy"><strong>Restore the pepper strip</strong><small>8 washers • 2 lit hours, 1 dark</small></span></button>
      </div>`;
  }
  return {
    kicker: `SHOP • ${s.inventory.washers} WASHERS`,
    title: 'Shop',
    tabs,
    content,
    footer: `<span class="fact-stamp">${ci('misc', 'coin')}${s.inventory.washers} washers • ${s.plots.filter((p) => p.unlocked).length}/8 squares</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
    shopTab: tab,
  };
}

export function renderFrontier(app) {
  const s = app.state;
  const cursor = s.frontier.cursor || { cx: 0, cz: 0 };
  const cell = generateValidatedCell(s.seed, cursor.cx, cursor.cz);
  const dirs = ['east', 'north', 'west', 'south'];
  const open = dirs.filter((d) => cell.openEdges?.[d] || (Array.isArray(cell.openEdges) && cell.openEdges.includes(d)));
  const pt = (p) => Array.isArray(p) ? p : [p.x ?? p[0] ?? 0, p.z ?? p[1] ?? 0];
  const corridors = (cell.corridors || []).map((c) => `<polyline points="${(c.points || []).map(pt).map(([x, z]) => `${x},${z}`).join(' ')}" fill="none" stroke="${c.role === 'port' ? '#36776b' : '#a65e3f'}" stroke-width="${Math.max(1.3, (c.width || 2) * 0.72)}" stroke-linecap="butt" stroke-linejoin="round" opacity=".76"/>`).join('');
  const grid = Array.from({ length: 11 }, (_, i) => `<path d="M ${i * 5} 0V50 M 0 ${i * 5}H50"/>`).join('');
  const nodes = (cell.nodes || []).map((n) => {
    const [x, z] = pt(n.local || [25, 25]);
    const labelX = Math.max(7.0, Math.min(43.0, x));
    const labelY = Math.max(5.2, Math.min(47.0, z - 4.1));
    // Hand-drawn marker blob (a slightly lopsided loop; never a perfect circle).
    const r0 = n.kind === 'apron' ? 3.2 : 1.5;
    const fx = (v) => v.toFixed(2);
    const dotD = `M${fx(x + r0)} ${fx(z + 0.04)}C${fx(x + r0)} ${fx(z + r0 * 0.56)} ${fx(x + r0 * 0.58)} ${fx(z + r0 * 1.04)} ${fx(x - r0 * 0.06)} ${fx(z + r0 * 0.98)}C${fx(x - r0 * 0.62)} ${fx(z + r0 * 0.92)} ${fx(x - r0 * 1.03)} ${fx(z + r0 * 0.5)} ${fx(x - r0 * 1.02)} ${fx(z - r0 * 0.05)}C${fx(x - r0)} ${fx(z - r0 * 0.58)} ${fx(x - r0 * 0.5)} ${fx(z - r0 * 1.02)} ${fx(x + r0 * 0.08)} ${fx(z - r0 * 0.97)}C${fx(x + r0 * 0.6)} ${fx(z - r0 * 0.92)} ${fx(x + r0 * 1.02)} ${fx(z - r0 * 0.48)} ${fx(x + r0)} ${fx(z + 0.04)}Z`;
    return `<path d="${dotD}" fill="${n.kind === 'apron' ? '#e2ac52' : '#f2dfbb'}" stroke="#25324c" stroke-width=".7"/><text x="${labelX}" y="${labelY}" text-anchor="middle" font-size="1.9" fill="#27334c" paint-order="stroke" stroke="#f1e5c8" stroke-width=".8" stroke-linejoin="round">${esc(n.kind)}</text>`;
  }).join('');
  const visited = Object.keys(s.frontier.cells || {}).length;
  const grammars = s.frontier.grammarsSeen || [];
  const moveButtons = dirs.map((d) => `<button class="btn btn-small" data-frontier-move="${d}" ${open.includes(d) ? '' : 'disabled'}>${d[0].toUpperCase() + d.slice(1)}${open.includes(d) ? '' : ' • shut'}</button>`).join('');
  return {
    kicker: `FRONTIER • CELL ${cursor.cx}, ${cursor.cz} • RING ${cell.ring ?? 0}`,
    title: 'Frontier survey',
    tabs: '',
    content: `<div class="map-layout">
      <div class="map-board frontier-board">
        <svg viewBox="-2 -2 54 54" preserveAspectRatio="none" role="img" aria-label="Generated frontier cell schematic">
          <g fill="none" stroke="#59695e" stroke-width=".25" opacity=".3">${grid}</g>
          ${corridors}${nodes}
          <text x="25" y="3.2" text-anchor="middle" font-size="1.9" fill="#27334c">N ↑  •  50 m</text>
        </svg>
      </div>
      <aside class="map-detail">
        <span class="map-tag">${esc(cell.grammar?.id || 'frontier')} • ${esc(cell.grammar?.arrangement || 'maintenance gallery')}</span>
        <h3>${esc(cell.biome?.name || cell.biome?.id || 'Unnamed frontier')}</h3>
        <p><strong>${esc(ROOM_BLURB[cell.grammar?.id] || 'Unmapped fragment.')}</strong></p>
        <div class="stamp-row">
          <span class="fact-stamp">${open.length} ports</span>
          <span class="fact-stamp">${cell.fallback ? 'fallback' : 'primary'}</span>
          <span class="fact-stamp">${cell.validation?.ok === false ? 'invalid' : 'valid'}</span>
          <span class="fact-stamp">${visited} surveyed</span>
          <span class="fact-stamp">${grammars.length}/9 grammars</span>
        </div>
        <div class="seed-grid" style="margin-top:14px">${moveButtons}</div>
        <button class="btn btn-primary" data-frontier-return style="margin-top:12px">Return to dry anchor</button>
        <p class="field-note" style="margin-top:10px">Seed ${s.seed} • v${cell.version}</p>
      </aside>
    </div>`,
    footer: `<span class="fact-stamp">v${cell.version} • best ring ${s.frontier.bestRing}/8</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
  };
}

const ROOM_BLURB = {
  crossing: 'A safe exit across a gap.',
  pursuit: 'A hunter takes the side; a small animal the drain.',
  husbandry: 'Water one dry trough; see who comes.',
  acoustic: 'Hanging lids and two shadows: answer with rhythm.',
  'garden-ruin': 'Four beds, one overgrown. Replant or invite a pollinator.',
  'fallen-conduit': 'One cable, three machines. Two can run.',
  'moving-shelter': 'Canopy shadows slide on an old rail. Follow them.',
  'service-station': 'Pump and tool rack. Match the worn outlines.',
  'high-access': 'An updraft opens the horizon. Fix the tube or fly.',
};

export function renderSmallStories(app) {
  const s = app.state;
  const start = s.seed % SMALL_STORIES.length;
  const selected = Array.from({ length: 8 }, (_, i) => SMALL_STORIES[(start + i) % SMALL_STORIES.length]);
  const cards = selected.map((story) => {
    const done = s.smallStories.done.includes(story.id);
    return `<article class="plan-card plan-art-card ${done ? 'selected' : ''}">
      <span class="plan-art">${ci('misc', 'spark')}</span>
      <span class="panel-kicker">${esc(story.place).toUpperCase()} • ${done ? 'DONE' : 'OPEN'}</span>
      <h4>${esc(story.name)}</h4>
      ${done ? `<span class="tag">${pen('confirm')} ${esc(story.result)}</span>` : `<button class="btn btn-small" data-small-story="${story.id}">${esc(story.action)}</button>`}
      ${story.id === 'unnamed_fruit' && !done ? '<input id="small-nickname" class="nickname-input" type="text" maxlength="30" placeholder="Nickname">' : ''}
    </article>`;
  }).join('');
  return {
    kicker: `SMALL DETOURS • ${s.smallStories.done.length}/8 DONE`,
    title: 'Small detours',
    tabs: '',
    content: `<div class="plan-grid">${cards}</div>`,
    footer: `<span class="fact-stamp">Nickname: ${esc(s.smallStories.nicknames.at(-1)?.name || 'none')}</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
  };
}

// ---------- Catch tray: the dry drawer's keepsakes as icon tiles ----------
// Shared contract: the movement agent returns { panel: 'catch_tray' } from
// drawer_open and routes openSpecialPanel('catch_tray') here. The panel shows
// what the drawer granted (glazed_key, chalk, loan_cloth, spoon) as icon
// tiles with tiny labels only - no paragraph listing. Unknown ids fall back to
// the generic 'item:_' parcel icon and a humanised label.
const TRAY_ITEMS = ['seeds', 'spoon', 'chalk', 'loan_cloth', 'glazed_key'];
const TRAY_LABELS = { glazed_key: 'Glazed key', chalk: 'Chalk', loan_cloth: 'Loan cloth', spoon: 'Spoon', seeds: 'Seeds' };

function trayLabel(id) {
  const key = String(id || '').trim();
  if (TRAY_LABELS[key]) return TRAY_LABELS[key];
  const words = key.replaceAll('_', ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : 'Keepsake';
}

export function renderCatchTrayPanel(state) {
  const items = state?.inventory?.items || {};
  const seeds = state?.inventory?.seeds || {};
  const countOf = (id) => (id === 'seeds' ? (Number(seeds.pocket_bean) || 0) : (Number(items[id]) || 0));
  const held = TRAY_ITEMS.filter((id) => countOf(id) > 0);
  const shown = held.length ? held : TRAY_ITEMS;
  const tiles = shown.map((id) => {
    const n = countOf(id);
    const art = id === 'seeds' ? ci('crop', 'pocket_bean') : ci('item', id);
    return `<div class="tray-tile${n ? '' : ' is-missing'}" role="listitem" title="${esc(trayLabel(id))}">
      <span class="tray-art">${art}${n > 1 ? `<b class="tray-count">×${n}</b>` : ''}</span>
      <span class="tray-label">${esc(trayLabel(id))}</span>
    </div>`;
  }).join('');
  return {
    kicker: 'THE DRY DRAWER',
    title: 'Catch tray',
    tabs: '',
    content: `<div class="tray-panel">
      <div class="tray-grid" role="list" aria-label="Catch tray contents">${tiles}</div>
    </div>`,
    // The keepsakes are already in the satchel when the tray opens, so the one
    // button gathers them into it and puts the panel away: "Collect All
    // Items", not a flat "Close" that reads like the tray is being dismissed.
    footer: `<span class="fact-stamp">${held.length} of ${TRAY_ITEMS.length} found</span><button class="btn btn-primary" data-panel-action="close">Collect All Items</button>`,
  };
}
