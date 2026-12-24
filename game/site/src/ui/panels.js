import {
  REGIONS, REGION_ORDER, MODES, CROPS, RECIPES, BUILDINGS, MATERIALS, TOOLS,
  SPECIES, RESIDENTS, OPTIONAL_QUESTS, ACHIEVEMENTS, SHOP_MATERIALS, SMALL_STORIES, WATER_CAN_MAX,
} from '../content/world.js';
import { activeLeads, endingInvitationStatus, summitChecklist, allThreadsComplete } from '../sim/story.js';
import { plotPreview, canCook } from '../sim/agronomy.js';
import { achievementViews } from '../sim/achievements.js';
import { buildFilmEdit, validateEdit } from '../sim/film-model.js';
import { formatClock, weatherAt, nextSignalAbsolute, dayFromAbsolute, minuteFromAbsolute } from '../sim/clock.js';
import { generateValidatedCell } from '../sim/frontier.js';
import { onboardingHint } from '../sim/state.js';
import { openingDone, openingTabAllowed, openingGoal } from '../sim/opening.js';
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
  ['garden', 'Garden & bag', 'garden'],
  ['home', 'Home & plans', 'home'],
  ['recipes', 'Kitchen', 'kitchen'],
  ['field', 'Field guide', 'guide'],
  ['tickets', 'Brass tickets', 'tickets'],
  ['film', 'Film room', 'film'],
  ['settings', 'Settings', 'settings'],
];

const MAP_POS = {
  station: [48, 55], ward: [22, 68], canopy: [29, 26], lungworks: [58, 21],
  salt: [78, 39], orchard: [84, 21], engine: [72, 72],
  sound: [14, 44], northIce: [17, 8], southCoast: [85, 84],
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
    content,
    footer: `<span class="fact-stamp">${esc(displayHome(state))} • ${esc(weatherAt(state).name)}</span><button class="btn btn-small" data-qa="back" data-panel-action="close">Close</button>`,
    tab,
  };
}

function panelTitle(tab) {
  return {
    leads: 'Route board', garden: 'Garden & bag', home: 'Home & plans',
    recipes: 'Kitchen', field: 'Field guide',
    tickets: 'Brass tickets', film: 'Film room',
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
        <div><strong>${esc(lead.threadName)}</strong><small>All logged.</small></div>
        <span class="lead-region"><span class="lead-done">${pen('confirm')}</span>complete</span>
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
  if (state.clues.echoArch) clue('region', 'salt', 'Salt echo: right arch');
  if (state.clues.invitation) clue('tab', 'tickets', 'Brass invitation');
  if (state.invariant.turnoverWitnessed) clue('misc', 'eye', 'Turnover witnessed');
  if (state.migration.outcome) clue('thread', 'III', `Migration: ${state.migration.outcome.replace(/([A-Z])/g, ' $1')}`);
  if (state.orchard.disposition) clue('crop', 'last_bell', `Last Bell: ${state.orchard.disposition}`);
  if (state.engine.waterPolicy) clue('misc', 'drop', `Water policy: ${state.engine.waterPolicy}`);
  const recent = state.film.ledger.slice(-5).reverse().map((e) => {
    const label = e.type.replaceAll('_', ' ');
    return `<div class="route-item"><strong>${esc(label)}</strong><small>Day ${e.day} • ${formatClock(e.minute)} • ${esc(REGIONS[e.region]?.name || e.region)}</small></div>`;
  }).join('');
  const readyLead = leads.find((l) => !l.complete && l.ready);

  return `<div class="journal-grid">
    <div>
      <section class="journal-section">
        <h3>Five threads <small>${leads.filter((l) => l.complete).length}/5 complete</small></h3>
        ${threadCards}
      </section>
      <section class="journal-section">
        <h3>Recently written</h3>
        <div class="route-list">${recent || '<div class="route-item">Nothing yet.</div>'}</div>
      </section>
    </div>
    <div>
      <section class="journal-section">
        <div class="sketch-card next-step-card">
          <span class="panel-kicker">${ci('misc', 'spark', 'ui-icon ci kicker-ic')} NEXT STEP</span>
          <h4>${invitation.ready ? 'The invitation is open' : 'The route home is not ready yet'}</h4>
          <p>${esc(readyLead?.scene?.hint || invitation.reason)}</p>
          <div class="stamp-row" style="margin-top:12px">
            ${leads.filter((l) => !l.complete && l.ready).slice(0, 3).map((l) => `<span class="ichip next-chip" style="border-color:${l.color}">${contentIcon('thread', l.thread.id, 'ui-icon ci', { mono: true })}<span>${l.scene.id} ready</span></span>`).join('')}
          </div>
        </div>
      </section>
      <section class="journal-section">
        <h3>Found</h3>
        <div class="chiprow">${clueItems.join('') || `<span class="ichip">${ci('misc', 'cloud')}<span>Only rain so far</span></span>`}</div>
      </section>
      <section class="journal-section">
        <h3>Skills</h3>
        <div class="progress-list">
          ${Object.entries(state.skills).map(([id, skill]) => `<div class="progress-item ${skill.level > 1 ? 'done' : ''}"><span class="num">${ci('skill', id)}</span><span>${esc(id[0].toUpperCase() + id.slice(1))}</span><small>Lv ${skill.level} • ${skill.points} actions</small></div>`).join('')}
        </div>
      </section>
    </div>
  </div>`;
}

function renderGarden(state) {
  const previews = state.plots.map((p) => plotPreview(state, p.id));
  const selected = state.inventory.selectedSeed || Object.keys(state.inventory.seeds).find((k) => state.inventory.seeds[k] > 0) || 'pocket_bean';
  const selCrop = CROPS[selected];
  const seedButtons = Object.entries(state.inventory.seeds).map(([id, count]) =>
    `<button class="seed-btn seed-tile ${selected === id ? 'selected' : ''}" data-select-seed="${id}">
      <span class="tile-art">${ci('crop', id)}</span>
      <span class="tile-copy"><strong>${esc(CROPS[id]?.name || id)}</strong><small>${CROPS[id]?.targetHours}h crop</small></span>
      <span class="count-badge" title="packets">${count}</span>
    </button>`,
  ).join('');
  const rows = state.plots.map((p, i) => {
    const v = previews[i];
    const moisture = Math.round(v.moisture * 100);
    const fit = v.fit == null ? '' : `<span class="tag ${v.fit > 0.9 ? '' : 'warn'}">${v.fit > 0.9 ? 'in band' : 'needs care'}</span>`;
    const wateredTag = v.wateredToday && v.state !== 'ripe' ? '<span class="tag">watered today</span>' : '';
    const care = v.state === 'ripe' ? 'harvest' : p.plant ? (v.wateredToday ? 'watered' : 'water') : 'plant';
    const careLabel = care === 'harvest' ? 'Harvest' : care === 'watered' ? 'Watered' : care === 'water' ? 'Water' : 'Plant';
    const careIcon = care === 'harvest' ? 'harvest' : care === 'watered' || care === 'water' ? 'water' : 'plant';
    const careAttrs = care === 'watered'
      ? `disabled title="Each square takes one drink a day. It will drink again tomorrow." aria-label="Watered today"`
      : `data-plot-action="${care}"`;
    return `<tr class="${selected && p.unlocked ? '' : 'selected'}">
      <td data-label="Square"><span class="plot-swatch" style="background:${p.plant ? '#36776b' : '#936444'}">${v.cropId ? ci('crop', v.cropId, 'ui-icon ci plot-ic') : contentIcon('mark', 'open', 'ui-icon ci plot-ic')}</span></td>
      <td data-label="Plant & stage"><strong>${esc(v.cropName)}</strong><br><span class="tag">${esc(v.stage)}</span>${p.heat ? '<span class="tag">warm</span>' : ''}${fit}${wateredTag}</td>
      <td data-label="Moisture → next hour">${p.unlocked ? `<span class="moisture-bar"><i style="width:${moisture}%"></i></span>${moisture}%` : `<span class="locked-tag">${lockMark()}locked</span>`}</td>
      <td data-label="Growth">${p.unlocked ? `${Math.round(v.growth * 100)}%` : '·'}</td>
      <td data-label="Nutrient">${p.unlocked ? `${Math.round(v.nutrients * 100)}%` : '·'}</td>
      <td data-label="Care">${p.unlocked ? `<button class="btn btn-small care-btn care-${care}" ${careAttrs} data-plot-id="${p.id}">${pen(careIcon)}<span>${careLabel}</span></button>` : '·'}</td>
    </tr>`;
  }).join('');
  const itemChip = (kind, id, n) => `<span class="ichip item-chip">${ci(kind, id)}<span>${esc(CROPS[id]?.name || RECIPES[id]?.name || id)}</span><b>×${n}</b></span>`;
  const inventory = Object.entries(state.inventory.ingredients).filter(([, n]) => n > 0).map(([id, n]) => itemChip('crop', id, n)).join('') || '<span class="empty-item">Nothing yet.</span>';
  const meals = Object.entries(state.inventory.meals).filter(([, n]) => n > 0).map(([id, n]) => itemChip('recipe', id, n)).join('') || '<span class="empty-item">Nothing yet.</span>';
  const weather = weatherAt(state);
  return `<div class="journal-grid">
    <div>
      <section class="journal-section">
        <h3>Garden squares <small>1.25 m each</small></h3>
        <table class="garden-table">
          <thead><tr><th>#</th><th>Plant &amp; stage</th><th>Moisture → next hour</th><th>Growth</th><th>Nutrient</th><th>Care</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </section>
      <section class="journal-section">
        <h3>Dry storage <small>${Object.values(state.inventory.dryStorage).filter((n) => n > 0).length}/10 kinds</small></h3>
        <div class="chiprow">${inventory}</div>
      </section>
      <section class="journal-section">
        <h3>Cooked dishes</h3>
        <div class="chiprow">${meals}</div>
      </section>
      <section class="journal-section">
        <h3>Graft bench <small>two parents</small></h3>
        ${(() => {
          const have = Object.entries(state.inventory.ingredients).filter(([, n]) => n > 0).map(([id]) => id);
          if (have.length < 2) return '<div class="route-item">Harvest two crops to open the graft bench.</div>';
          return `<div class="form-row">
            <div class="form-field"><label for="graft-a">First specimen</label><select id="graft-a">${have.map((id) => `<option value="${id}">${esc(CROPS[id]?.name || id)}</option>`).join('')}</select></div>
            <div class="form-field"><label for="graft-b">Second specimen</label><select id="graft-b">${have.slice(1).concat(have.slice(0, 1)).map((id) => `<option value="${id}">${esc(CROPS[id]?.name || id)}</option>`).join('')}</select></div>
          </div>
          <button class="btn btn-small" data-panel-action="graft">${pen('plant')}<span>Join a stable graft</span></button>
          <p class="field-note" style="margin-top:8px">Each parent passes one trait.</p>`;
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
            <p>${esc(selCrop?.look || '')}</p>
            ${selCrop ? `<div class="chiprow">${chip('misc', 'drop', `water ${selCrop.water.join(' to ')}`)}${selCrop.light === 'shade' ? chip('misc', 'shade', 'shade') : chip('misc', 'sun', esc(selCrop.light))}${chip('misc', 'basket', `yield ${selCrop.yield}`)}</div>` : ''}
          </div>
        </div>
        <div class="seed-grid">${seedButtons}</div>
        <div class="notice">Plant: nearest empty square. Water: E or drag. One drink per square a day.</div>
      </section>
      <section class="journal-section">
        <h3>Water &amp; weather</h3>
        <div class="progress-list">
          <div class="progress-item"><span class="num">${pen('can')}</span><span>Can charge</span><small>${state.player.water} of ${WATER_CAN_MAX} pours</small></div>
          <div class="progress-item"><span class="num">${ci('building', 'cistern')}</span><span>Rain tank</span><small>${Math.floor(state.inventory.tank.charge)}/${state.inventory.tank.capacity} fills</small></div>
          <div class="progress-item"><span class="num">${ci('misc', 'cloud')}</span><span>${esc(weather.name)}</span><small>${Math.round((weather.rain || 0) * 1000)} rain per hour</small></div>
        </div>
      </section>
    </div>
  </div>`;
}

function renderHome(state) {
  const phaseNames = ['Cold bench', 'Shelter', 'Home', 'Civilization'];
  const structureRows = state.home.structures.map((b) => {
    const plan = BUILDINGS[b.planId];
    return `<div class="item-tile built-tile"><span class="tile-art">${ci('building', b.planId)}</span><div class="tile-copy"><strong>${esc(plan?.name || b.planId)}${b.loaned ? ' <small>loaned</small>' : ''}</strong><small>${plan?.service ? 'public service • ' : ''}day ${b.builtDay} • ${b.x.toFixed(1)}, ${b.z.toFixed(1)}</small></div></div>`;
  }).join('') || '<div class="empty-item">No buildings placed yet.</div>';
  const checklist = [
    ['recipe', 'warm_broth', 'Shared or packed meal', state.home.sharedMeals + state.home.packedMeals > 0],
    ['crop', 'pocket_bean', 'Two fertile squares', state.home.twoFertilePlots],
    ['building', 'raised_bridge', 'One repaired route', state.home.repairedRoutes.includes('lift-glass') || state.home.repairedRoutes.includes('lift-cloth')],
    ['misc', 'drop', 'Gutter flowing', state.home.utilities.gutter],
    ['misc', 'flame', 'Warm pipe circuit', state.home.utilities.heat],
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
      <div class="plan-foot"><span class="tag">${b.w} × ${b.d}</span><span class="tag ${unlocked ? '' : 'warn'}">${unlocked ? '' : lockMark()}phase ${b.phase}${unlocked ? '' : ' • locked'}</span></div>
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
        <h3>Placed buildings</h3>
        <div class="item-grid">${structureRows}</div>
      </section>
      <section class="journal-section">
        <div class="sketch-card">
          <h4>Three looks per plan</h4>
          <p>Same cost. Roof, supports and windows change.</p>
        </div>
      </section>
    </div>
  </div>
  <section class="journal-section">
    <h3>Building plans <small>0.625 m snap</small></h3>
    <div class="plan-grid">${planCards}</div>
  </section>`;
}

function renderRecipes(state) {
  return `<div class="notice">${contentIcon('tab', 'kitchen', 'ui-icon ci notice-ic')}<span>Meals restore hunger and add one bonus. Newest wins.</span></div>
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
        <p>${esc(r.desc)}</p>
        <div class="plan-meta">${Object.entries(r.inputs).map(([k, n]) => `<span class="ichip cost-chip ${check.ok ? '' : 'missing'}">${ci('crop', k)}<span>${n} ${esc(CROPS[k]?.name || k.replaceAll('_', ' '))}</span></span>`).join('')}</div>
        <div class="card-actions">
          <button class="btn btn-small" data-cook="${id}" ${check.ok ? '' : 'disabled'}>${contentIcon('tab', 'kitchen', 'ui-icon ci btn-ic')}<span>${check.ok ? 'Cook one' : esc(check.reason)}</span></button>
          ${owned > 0 ? `<button class="btn btn-small" data-serve="${id}">${contentIcon('misc', 'spark', 'ui-icon ci btn-ic')}<span>Serve two (${owned})</span></button>` : ''}
        </div>
      </article>`;
    }).join('')}</div>`;
}

function renderField(state) {
  const speciesCards = Object.entries(SPECIES).map(([id, s]) => {
    const seen = Boolean(state.world.speciesSeen?.[id]);
    if (!seen) {
      return `<article class="field-card">
        <div class="card-head">
          <span class="plan-art species-art">${contentIcon('mark', 'hidden', 'ui-icon ci art')}</span>
          <div class="card-head-copy"><span class="panel-kicker">NOT YET MET</span><h4>${esc(s.name)}</h4></div>
        </div>
        <details class="entry-more"><summary>Field notes</summary><p>${esc(s.tell)}</p><p><strong>Lives:</strong> ${esc(s.link)}</p></details>
      </article>`;
    }
    return `<article class="field-card seen">
      <div class="card-head">
        <span class="plan-art species-art">${ci('species', id)}</span>
        <div class="card-head-copy"><span class="panel-kicker">SEEN</span><h4>${esc(s.name)}</h4></div>
      </div>
      <p>${esc(s.tell)}</p>
      <div class="plan-meta"><span class="ichip">${ci('misc', 'eye')}<span>${esc(s.habitat)}</span></span></div>
      <details class="entry-more"><summary>Where it lives</summary><p>${esc(s.link)}</p></details>
    </article>`;
  }).join('');
  const people = Object.values(RESIDENTS).map((r) => `<div class="person-card">
    <span class="tile-art">${ci('person', r.id)}</span>
    <div class="tile-copy">
      <strong>${esc(r.name)} <small>${esc(r.role)}</small></strong>
      <div class="chiprow"><span class="ichip"><b class="ichip-k">wants</b><span>${esc(r.wants)}</span></span><span class="ichip"><b class="ichip-k">fears</b><span>${esc(r.fear)}</span></span></div>
    </div>
  </div>`).join('');
  const optional = Object.entries(OPTIONAL_QUESTS).map(([id, q]) => `<div class="person-card">
    <span class="tile-art">${ci('region', q.region)}</span>
    <div class="tile-copy">
      <strong>${esc(q.name)} <small>${esc(REGIONS[q.region].name)}</small></strong>
      <details class="entry-more"><summary>Three steps</summary><p>${esc(q.steps.join(' → '))}</p></details>
      <span class="ichip">${ci('misc', 'spark')}<span>${esc(q.reward)}</span></span>
    </div>
  </div>`).join('');
  return `<div class="journal-section"><h3>Twelve neighbours</h3><div class="field-grid">${speciesCards}</div></div>
    <div class="journal-grid two-equal">
      <section class="journal-section"><h3>People</h3><div class="person-list">${people}</div></section>
      <section class="journal-section"><h3>Frontier expeditions</h3><div class="person-list">${optional}</div></section>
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
          ? '<small class="ticket-mystery">Hidden until earned.</small>'
          : `<details class="ticket-how"><summary>How to earn</summary><p>${esc(a.criteria)}</p></details>`}
    </article>`;
  const moreRow = ordered.length > TICKETS_PREVIEW
    ? `<div class="ticket-more-row">
        <button class="btn btn-small" data-ticket-toggle aria-expanded="${showAll}">${showAll ? 'Show fewer' : `Show all ${ordered.length} tickets`}</button>
        <span class="muted-note">${showAll ? `Showing all ${ordered.length}.` : `${hiddenCount} more wait in the drawer.`}</span>
      </div>`
    : '';
  return `<div class="ticket-progress">
      <div class="ticket-progress-copy"><span class="tile-art round">${ci('tab', 'tickets')}</span><div><span class="panel-kicker">${earned}/${views.length} STAMPED</span><p class="field-note">${secretLeft ? `${secretLeft} secret tickets still hidden.` : 'Every secret ticket found.'}</p></div></div>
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
      <p>Built from this journey alone.</p>
      <div class="stamp-row" style="justify-content:center">
        <span class="fact-stamp">350 seconds</span><span class="fact-stamp">36 fixed slots</span><span class="fact-stamp">24 fps</span><span class="fact-stamp">48 kHz stereo</span>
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
          <p>${esc(edit.summary.actionLine)} ${esc(edit.summary.replyLine)} ${esc(edit.summary.policyLine)}</p>
          <div class="btn-row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
            <button class="btn btn-primary" data-film-action="play">Play the film</button>
            <button class="btn btn-small" data-film-action="credit">Choose credit</button>
            <button class="btn btn-small" data-film-action="export">Export package</button>
          </div>
        </div>
      </section>
      <section class="journal-section">
        <h3>36 shots</h3>
        <div class="route-list">${edit.slots.map((s) => `<div class="route-item"><strong>${String(Math.floor(s.start / 60)).padStart(2, '0')}:${String(s.start % 60).padStart(2, '0')} to ${String(Math.floor(s.end / 60)).padStart(2, '0')}:${String(s.end % 60).padStart(2, '0')} • ${esc(s.title)}</strong>${esc(s.caption)}</div>`).join('')}</div>
      </section>
    </div>
    <div>
      <section class="journal-section">
        <div class="sketch-card">
          <span class="panel-kicker">PUBLIC DESCRIPTION</span>
          <h4>${esc(edit.metadata.title)}</h4>
          <p style="white-space:pre-line">${esc(edit.metadata.description)}</p>
        </div>
      </section>
      <section class="journal-section">
        <h3>Credit and privacy</h3>
        <p class="field-note">${esc(edit.credit)}. Local until you export.</p>
        <div class="stamp-row">
          <span class="fact-stamp">${edit.voiceCues.length} voice windows</span>
          <span class="fact-stamp">${edit.frames} frames</span>
          <span class="fact-stamp">${edit.audioFrames.toLocaleString()} audio samples</span>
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
      <h3 class="panel-section-heading"><span class="h-ic">${ci('tab', 'guide')}</span>Reading &amp; senses</h3>
      <div class="setting-row">${rowIcon('misc', 'spark')}<div><label for="set-text">Text size</label></div><input id="set-text" data-setting="textScale" type="range" min="0.8" max="2" step="0.1" value="${s.textScale}" aria-label="Text size"></div>
      ${toggleRow('showButtonLabels', 'Button labels', '', 'misc', 'hand')}
      ${toggleRow('highContrast', 'High contrast', '', 'misc', 'eye')}
      ${toggleRow('reducedMotion', 'Reduced motion', '', 'tab', 'film')}
      ${toggleRow('reducedFlashes', 'Reduced flashes', '', 'misc', 'sun')}
      ${toggleRow('captions', 'Captions', '', 'misc', 'voice')}
      ${toggleRow('soundDescriptions', 'Sound descriptions', '', 'misc', 'note')}
    </section>
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('misc', 'hand')}</span>Controls &amp; assistance</h3>
      <div class="setting-row">${rowIcon('misc', 'hand')}<div><label for="set-hand">Stick side</label></div><select id="set-hand" data-setting="handedness"><option value="right" ${s.handedness === 'right' ? 'selected' : ''}>Left stick</option><option value="left" ${s.handedness === 'left' ? 'selected' : ''}>Right stick</option></select></div>
      ${toggleRow('touchControls', 'Touch controls', '', 'misc', 'hand')}
      ${toggleRow('holdToCharge', 'Hold to charge', 'Off: tap to toggle.', 'misc', 'flame')}
      ${toggleRow('timingAssist', 'Timing assist', '', 'misc', 'spark')}
      ${toggleRow('aimAssist', 'Aim assist', '', 'thread', 'I')}
      ${toggleRow('warningAssist', 'Warning assist', '', 'misc', 'eye')}
      <div class="setting-row">${rowIcon('tab', 'settings')}<div><label for="set-quality">Art quality</label></div><select id="set-quality" data-setting="quality"><option value="low" ${s.quality === 'low' ? 'selected' : ''}>Low</option><option value="medium" ${s.quality === 'medium' ? 'selected' : ''}>Medium</option><option value="high" ${s.quality === 'high' ? 'selected' : ''}>High</option><option value="ultra" ${s.quality === 'ultra' ? 'selected' : ''}>Ultra</option></select></div>
    </section>
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('misc', 'volume')}</span>Mix</h3>
      ${[['master', 'misc', 'volume'], ['music', 'misc', 'note'], ['effects', 'misc', 'spark'], ['ambience', 'misc', 'cloud'], ['voice', 'misc', 'voice']].map(([k, kind, ic]) => `<div class="setting-row">${rowIcon(kind, ic)}<div><label for="vol-${k}">${k[0].toUpperCase() + k.slice(1)}</label>${k === 'voice' ? '<small>Local takes only.</small>' : ''}</div><input id="vol-${k}" data-setting="volume.${k}" type="range" min="0" max="1" step="0.05" value="${s.volume[k]}" aria-label="${k} volume"></div>`).join('')}
    </section>`;
}

export function renderTitleSettings(settings) {
  return {
    kicker: 'SETTINGS',
    title: 'Settings',
    tabs: '',
    content: `<div class="settings-grid">${settingsSections(settings || {})}</div>
      <p class="field-note" style="margin-top:14px">Saved on this device.</p>`,
    footer: `<button class="btn btn-primary" data-panel-action="close">Back to title</button>`,
  };
}

export function renderSettings(state) {
  const s = state.settings;
  return `<div class="settings-grid">${settingsSections(s)}
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('tab', 'tickets')}</span>Save &amp; session</h3>
      <p class="field-note">${esc(displayHome(state))} • ${esc(MODES[state.mode].name)}</p>
      <div class="kbd-row"><span><kbd>WASD</kbd>move</span><span><kbd>Shift</kbd>sprint</span><span><kbd>E</kbd>use</span><span><kbd>Q</kbd>tools</span><span><kbd>C</kbd>inspect</span><span><kbd>Space</kbd>evade</span><span><kbd>J</kbd>journal</span><span><kbd>M</kbd>map</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="btn btn-small" data-panel-action="save-now">${pen('confirm')} Save now</button>
        <button class="btn btn-small" data-panel-action="export-save">Export journey JSON</button>
        <button class="btn btn-small" data-panel-action="import-save">Import journey</button>
        <button class="btn btn-small" data-panel-action="to-title">${contentIcon('tab', 'tickets', 'ui-icon ci btn-ic')}<span>Ticket desk</span></button>
      </div>
      <div class="notice">Saves stay in this browser.</div>
    </section>
  </div>`;
}

// ---------- Railway atlas: hand-inked valley map ----------

const ATLAS_CSS = `<style>
.atl-board.map-board {
  position: relative; overflow: hidden; border: 1.5px solid #8a5a38;
  background:
    radial-gradient(120% 90% at 24% 22%, rgba(255, 251, 236, 0.9), transparent 52%),
    radial-gradient(90% 70% at 82% 78%, rgba(255, 244, 220, 0.6), transparent 56%),
    linear-gradient(160deg, #f8eed6 0%, #f2e3c3 58%, #e9d5ad 100%);
  box-shadow: inset 0 0 0 5px rgba(255, 248, 230, 0.32), inset 0 0 40px rgba(110, 74, 38, 0.2), 0 8px 22px rgba(79, 54, 32, 0.16);
}
.atl-art { position: absolute; inset: 0; pointer-events: none; border-radius: inherit; overflow: hidden; }
.atl-art svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.atl-board .atl-routes { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.atl-board .atl-banner { position: absolute; inset: auto; left: 50%; top: 1.4%; width: 40%; height: 13%; transform: translateX(-50%); overflow: visible; pointer-events: none; }
.atl-board .atl-compass { position: absolute; inset: auto; left: 1.6%; top: 69.5%; width: 15%; height: 26.5%; overflow: visible; pointer-events: none; }
/* Ink labels pinned onto the atlas paper */
.atl-board .map-node {
  display: flex; align-items: center; gap: 8px; text-align: left; width: max-content; max-width: 46%; min-width: 0;
  padding: 5px 13px 6px 6px; transform: translate(-50%, -50%) rotate(var(--tilt, 0deg));
  border-radius: 16px 20px 14px 22px / 20px 14px 22px 16px;
  color: #2a3448; background: #fbf1d8; border: 1.5px solid #8a5f3e;
  box-shadow: 2px 3px 0 rgba(122, 74, 46, 0.28), 0 7px 14px rgba(79, 54, 32, 0.16);
  transition: transform 150ms ease, box-shadow 150ms ease, border-color 150ms ease, background 150ms ease;
}
.atl-board .map-node::before {
  content: ""; position: absolute; left: 10px; top: -5px; width: 9px; height: 9px;
  border-radius: 46% 54% 48% 52% / 52% 48% 54% 46%;
  background: radial-gradient(circle at 40% 35%, #fff4d8 0 28%, #c08a58 34% 60%, #6f4a2e 68% 100%);
  box-shadow: 0 1px 2px rgba(60, 40, 20, 0.4);
}
.atl-board .map-node:hover {
  transform: translate(-50%, -52%) rotate(0deg); border-color: #a2513a;
  box-shadow: 2px 5px 0 rgba(122, 74, 46, 0.3), 0 11px 18px rgba(79, 54, 32, 0.2); z-index: 4;
}
.atl-board .map-node .map-node-icon {
  width: 32px; height: 32px; border-radius: 46% 54% 48% 52% / 52% 48% 54% 46%;
  background: radial-gradient(circle at 34% 26%, #fffaf0 0%, #f6e6c4 58%, #e6c98f 100%);
  border: 1.5px solid rgba(140, 96, 54, 0.4);
}
.atl-board .map-node .map-node-icon .ci { width: 22px; height: 22px; }
.atl-board .map-node strong { font-family: var(--serif); font-weight: 700; font-size: 1.12rem; line-height: 1.02; color: inherit; }
.atl-board .map-node small { display: block; font-family: var(--sans); font-size: 0.58rem; font-weight: 700; letter-spacing: 0.02em; line-height: 1.2; margin-top: 1px; }
.atl-board .map-node .node-status { color: #8a7b66; }
.atl-board .map-node.state-current .node-status { color: #a2513a; }
.atl-board .map-node.state-visited .node-status { color: #36776b; }
.atl-board .map-node.state-open .node-status { color: #8a6a2c; }
.atl-board .map-node.state-current {
  z-index: 3; border: 2px solid #ad563e; background: #fff0d0;
  box-shadow: 0 0 0 5px rgba(173, 86, 62, 0.14), 2px 4px 0 rgba(122, 74, 46, 0.26), 0 8px 16px rgba(79, 54, 32, 0.18);
}
.atl-board .map-node.locked {
  border-style: dashed; border-color: rgba(110, 96, 80, 0.62); background: rgba(244, 233, 211, 0.88);
  color: #6c665a; box-shadow: 2px 3px 0 rgba(122, 104, 86, 0.16);
}
.atl-board .map-node.locked .map-node-icon { filter: grayscale(0.5); opacity: 0.72; }
.atl-board .map-node.locked .node-status { color: #8d8474; }
.atl-board .map-node.locked:hover { border-color: #8a6a4c; }
.atl-board .map-node.is-picked { z-index: 2; border-color: #ad563e; box-shadow: 0 0 0 4px rgba(173, 86, 62, 0.16), 2px 4px 0 rgba(122, 74, 46, 0.24); }
.atl-board .map-node.is-picked.locked { background: #f4e8d1; }
.atl-board .map-node:focus-visible { outline: 2.5px dashed #a8442c; outline-offset: 4px; }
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
.map-detail .map-title-row { min-width: 0; }
.map-detail .map-title-row .map-tag {
  display: inline-block; background: rgba(173, 86, 62, 0.12); border: 1px solid rgba(173, 86, 62, 0.3);
  border-radius: 10px 13px 9px 12px / 12px 9px 13px 10px; padding: 2px 10px; font-size: 0.6rem;
}
.map-detail .map-title-row h3 { margin: 5px 0 0; }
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
@media (max-width: 760px), (max-height: 520px) and (orientation: landscape) {
  .map-board.atl-board { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 8px; padding: 0 10px 12px; min-height: 0; overflow: hidden; }
  .map-board.atl-board .atl-art { display: block; position: relative; inset: auto; flex: 0 0 calc(100% + 20px); height: 190px; margin: 0 -10px; border-radius: 0; overflow: hidden; }
  .map-board.atl-board .atl-art > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .map-board.atl-board .atl-banner { display: block; top: 4px; left: 50%; width: min(60%, 200px); height: 58px; }
  .map-board.atl-board .atl-compass { display: block; left: 6px; top: 112px; width: 62px; height: 84px; }
  .map-board.atl-board .map-node {
    position: static !important; inset: auto !important; transform: none !important;
    width: calc(50% - 4px); max-width: none; min-width: 0; min-height: 54px; padding: 5px 9px 6px 6px; gap: 7px;
  }
  .map-board.atl-board .map-node::before { display: none; }
  .map-board.atl-board .map-node:hover { transform: none; }
  .map-board.atl-board .map-node .map-node-icon { width: 28px; height: 28px; }
  .map-board.atl-board .map-node .map-node-icon .ci { width: 19px; height: 19px; }
  .map-board.atl-board .map-node strong { font-size: 1.04rem; }
  .map-detail .map-emblem { width: 54px; height: 54px; }
  .map-detail .map-emblem .ci { width: 34px; height: 34px; }
}
@media (max-width: 420px) {
  .map-board.atl-board .atl-art { height: 176px; }
  .map-board.atl-board .atl-compass { top: 98px; width: 54px; height: 74px; }
}
</style>`;

// Soft land washes, ink stains and cup rings under the illustration.
function atlasWash() {
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <filter id="atl-soft-w" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.8"/></filter>
  </defs>
  <g filter="url(#atl-soft-w)">
    <ellipse cx="17" cy="10" rx="15" ry="9" fill="#b7a3d8" opacity=".34"/>
    <ellipse cx="29" cy="27" rx="13" ry="9" fill="#c9b04c" opacity=".26"/>
    <ellipse cx="58" cy="21" rx="16" ry="9" fill="#b7a3d8" opacity=".26"/>
    <ellipse cx="84" cy="21" rx="15" ry="9" fill="#e0a55a" opacity=".3"/>
    <ellipse cx="79" cy="40" rx="13" ry="10" fill="#e3a992" opacity=".26"/>
    <ellipse cx="72" cy="74" rx="16" ry="10" fill="#a98bd2" opacity=".28"/>
    <ellipse cx="13" cy="50" rx="13" ry="11" fill="#7fb3a6" opacity=".26"/>
    <ellipse cx="22" cy="66" rx="14" ry="10" fill="#7fa9c9" opacity=".26"/>
    <ellipse cx="86" cy="88" rx="14" ry="9" fill="#7fb9c4" opacity=".26"/>
  </g>
  <g filter="url(#atl-soft-w)">
    <ellipse cx="88" cy="63" rx="9" ry="6" fill="#b98a52" opacity=".22"/>
    <ellipse cx="37" cy="90" rx="12" ry="5" fill="#b98a52" opacity=".2"/>
    <ellipse cx="7" cy="13" rx="7" ry="5" fill="#a8733f" opacity=".2"/>
    <ellipse cx="62" cy="47" rx="5" ry="4" fill="#c79a5e" opacity=".22"/>
    <ellipse cx="93" cy="33" rx="5" ry="8" fill="#a8733f" opacity=".18"/>
    <ellipse cx="50" cy="97" rx="16" ry="4" fill="#9d6e3e" opacity=".24"/>
  </g>
  <circle cx="88" cy="63" r="4.6" fill="none" stroke="#a8763f" stroke-width="1.1" opacity=".3" vector-effect="non-scaling-stroke"/>
  <circle cx="88.4" cy="63.2" r="4" fill="none" stroke="#a8763f" stroke-width=".7" opacity=".2" vector-effect="non-scaling-stroke"/>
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
      <circle cx="-3" cy="-13" r="1.5" fill="#c04a34"/><circle cx="3" cy="-16" r="1.4" fill="#c04a34"/><circle cx="4" cy="-11" r="1.3" fill="#c04a34"/>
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
      <circle cx="1" cy="-4" r="1.1" fill="#e9733a"/>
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
    <rect x="-10" y="-8" width="5" height="5" fill="#8fb3b8" stroke="#6d4a30" stroke-width=".8"/>
    <rect x="-1" y="-7" width="6" height="7" fill="#7c5336" stroke="#6d4a30" stroke-width=".8"/>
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

// Creases, edge burn and the inked border sit over the terrain.
function atlasWeather() {
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <radialGradient id="atl-vig" cx="50%" cy="48%" r="72%">
      <stop offset="0.55" stop-color="#6b4423" stop-opacity="0"/>
      <stop offset="0.86" stop-color="#6b4423" stop-opacity=".15"/>
      <stop offset="1" stop-color="#4f3016" stop-opacity=".4"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="100" height="100" fill="url(#atl-vig)"/>
  <g fill="none" vector-effect="non-scaling-stroke">
    <path d="M33.3 0 V100" stroke="#7a5533" stroke-width="1" opacity=".2"/><path d="M33.9 0 V100" stroke="#fff7e2" stroke-width="1.2" opacity=".34"/>
    <path d="M66.7 0 V100" stroke="#7a5533" stroke-width="1" opacity=".2"/><path d="M67.3 0 V100" stroke="#fff7e2" stroke-width="1.2" opacity=".34"/>
    <path d="M0 50.4 H100" stroke="#7a5533" stroke-width="1" opacity=".18"/><path d="M0 51 H100" stroke="#fff7e2" stroke-width="1.2" opacity=".32"/>
  </g>
  <rect x="1.3" y="1.3" width="97.4" height="97.4" rx="1.6" fill="none" stroke="#6f4227" stroke-width="2.2" opacity=".62" vector-effect="non-scaling-stroke"/>
  <rect x="2.7" y="2.7" width="94.6" height="94.6" rx="1.1" fill="none" stroke="#9a6a4a" stroke-width="1.1" stroke-dasharray="10 2.6 2 2.6" opacity=".58" vector-effect="non-scaling-stroke"/>
  <g fill="#8a5a36" opacity=".62">
    <path d="M4 4 l1.3 1.3 l-1.3 1.3 l-1.3 -1.3 Z"/><path d="M96 4 l1.3 1.3 l-1.3 1.3 l-1.3 -1.3 Z"/>
    <path d="M4 96 l1.3 -1.3 l1.3 1.3 l-1.3 1.3 Z"/><path d="M96 96 l-1.3 -1.3 l1.3 -1.3 l1.3 1.3 Z"/>
  </g>
</svg>`;
}

export function renderMap(app, selectedRegion = null) {
  const s = app.state;
  const selId = selectedRegion || s.player.region;
  const sel = REGIONS[selId];
  const unlocked = new Set(s.world.unlocked);
  const visited = new Set(s.world.visited || []);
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
    return `<button class="map-node state-${state}${isSelected ? ' is-picked' : ''}${isUnlocked ? '' : ' locked'}" style="left:${p[0]}%;top:${p[1]}%;--tilt:${tilts[i % tilts.length]}deg" data-map-region="${id}" aria-pressed="${isSelected}">
      <span class="map-node-icon">${isUnlocked ? ci('region', id) : contentIcon('mark', 'locked', 'ui-icon ci')}</span>
      <span class="map-node-copy"><strong>${esc(r.name)}</strong><small class="node-status">${statusText}</small></span>
    </button>`;
  }).join('');
  const leads = activeLeads(s).filter((l) => l.scene?.region === selId && !l.complete);
  const leadHtml = leads.map((l) => `<div class="lead-mini">
      <span class="lead-thread-mark small" style="background:${l.color}">${contentIcon('thread', l.thread.id, 'ui-icon ci', { mono: true })}</span>
      <div><strong>${l.scene.id} • ${esc(l.scene.title)}</strong><span>${esc(l.scene.hint)}</span>${!l.ready ? `<small>${esc(l.reason)}</small>` : ''}</div>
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
        <ellipse cx="240" cy="94" rx="196" ry="7" fill="#5a3a1e" opacity=".16"/>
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
        <text x="240" y="61" text-anchor="middle" font-family="'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif" font-size="25" font-weight="600" letter-spacing="4.2" fill="#5e3524">THE VALLEY LINE</text>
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
          <circle r="40" fill="#f8ecd0" fill-opacity=".88" stroke="#77492f" stroke-width="2.2"/>
          <circle r="35.5" fill="none" stroke="#9a6a4a" stroke-width="1" stroke-dasharray="1.4 3.4"/>
          <circle r="27" fill="none" stroke="#a8754c" stroke-width=".9"/>
          <g stroke="#77492f" stroke-width="1.2" stroke-linecap="round">${cmpTicks}</g>
          ${ordinal(45)}${ordinal(135)}${ordinal(225)}${ordinal(315)}
          ${cardinal(90, '#e9c987', '#c1904f')}${cardinal(180, '#c06a48', '#7f4a33')}${cardinal(270, '#e9c987', '#c1904f')}${cardinal(0, '#c06a48', '#7f4a33')}
          <circle r="6.5" fill="#f5e0ae" stroke="#6e3d29" stroke-width="1.4"/>
          <circle r="2.2" fill="#7f4a33"/>
        </g>
        <path d="M60 2 l3.4 6 l-3.4 4.6 l-3.4 -4.6 Z" fill="#c06a48" stroke="#6e3d29" stroke-width=".9" stroke-linejoin="round"/>
        <g font-family="'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif" font-size="17" font-weight="600" fill="#6b3f2b" text-anchor="middle">
          <text x="60" y="36">N</text><text x="112" y="86">E</text><text x="60" y="146">S</text><text x="9" y="86">W</text>
        </g>
      </svg>`;
  return {
    kicker: 'RAILWAY ATLAS',
    title: 'Travel',
    tabs: '',
    content: `${ATLAS_CSS}<div class="map-layout">
      <div class="map-board atl-board" aria-label="Map of the regions">
        ${artSvg}${bannerSvg}${compassSvg}
        ${nodes}
      </div>
      <aside class="map-detail atl-detail">
        <div class="map-detail-head">
          <span class="map-emblem">${ci('region', selId)}</span>
          <div class="map-title-row">
            <span class="map-tag">${sel.chapter === 'frontier' ? 'Frontier' : `Chapter ${sel.chapter}`}</span>
            <h3>${esc(sel.name)}</h3>
          </div>
        </div>
        <p class="detail-tagline"><strong>${esc(sel.tagline)}.</strong></p>
        <div class="palette-row">
          ${sel.palette.map((c) => `<i class="palette-dot" style="--c:${c}"></i>`).join('')}
          <span class="detail-meta">${sel.chapter === 'frontier' ? '' : `${sel.dayMinutes} min day`}</span>
        </div>
        ${leads.length ? `<div class="sketch-card leads-card-sheet">
          <span class="leads-card-tape" aria-hidden="true"></span>
          <span class="panel-kicker">Leads here</span>
          <div class="lead-mini-list">${leadHtml}</div>
        </div>` : ''}
        ${unlocked.has(selId) ? '' : `<div class="notice map-notice">${lockMark()}<span>Route not open yet.</span></div>`}
        <button class="btn btn-primary travel-btn${isHere ? ' is-here' : ''}" data-travel-go="${selId}" ${canGo ? '' : 'disabled'}>${travelLabel}</button>
      </aside>
    </div>`,
    footer: `<span class="fact-stamp">${s.world.unlocked.length} ${s.world.unlocked.length === 1 ? 'route' : 'routes'} open • ${s.world.visited.length} visited</span>${app.mapParent === 'journal'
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
  const tools = TOOLS.map((tool, i) => {
    const m = WHEEL_META[tool.id] || WHEEL_FALLBACK;
    const isOwned = owned.has(tool.id);
    const isEquipped = tool.id === s.tools.selected;
    const isPreview = preview === tool.id;
    const state = isEquipped ? 'in hand' : isOwned ? 'ready' : 'on the peg';
    const stateAria = isEquipped ? 'in hand' : isOwned ? 'ready in the kit' : 'on the peg, not in the kit yet';
    return `<button class="wheel-tool ${isPreview ? 'previewed' : ''} ${isEquipped ? 'equipped' : ''} ${isOwned ? '' : 'locked'}" type="button" ${['pick', 'can'].includes(tool.id) ? `data-qa="${tool.id}" ` : ''}data-wheel-tool="${tool.id}" aria-pressed="${isPreview}" aria-label="${esc(tool.name)}: ${stateAria}. Preview tool." style="--tilt:${m.tilt};--soft:${m.soft};--dy:${m.dy};--wash:${m.wash};--tape:${m.tape};--tape-tilt:${m.tapeTilt};--i:${i}">
      <span class="wheel-tape" aria-hidden="true"></span>
      <span class="wheel-patch" aria-hidden="true"><span class="wheel-icon">${icon(TOOL_ICON[tool.id] || 'spark')}</span></span>
      <span class="wheel-copy">
        <span class="wheel-name">${esc(m.label)}</span>
        <span class="wheel-state ${isEquipped ? 'is-hand' : isOwned ? 'is-ready' : 'is-peg'}">${isOwned ? '' : icon('lock', 'ui-icon wheel-lock')}<span>${state}</span></span>
      </span>
      ${isPreview ? '<span class="wheel-pick" aria-hidden="true">this one!</span>' : ''}
    </button>`;
  }).join('');
  const tagTone = previewEquipped ? 'is-hand' : previewOwned ? 'is-ready' : 'is-peg';
  const tagState = previewEquipped ? 'in hand' : previewOwned ? 'ready when you are' : 'still on the peg';
  const quip = previewOwned ? selectedMeta.quip : 'Not in the kit yet. Soon, perhaps.';
  const takeLabel = previewEquipped ? 'In your hand' : previewOwned ? 'Take it' : 'Not in the kit yet';
  const center = `<button class="wheel-center ${previewEquipped ? 'is-equipped' : ''} ${previewOwned ? '' : 'is-locked'} ${tagTone}" type="button" data-wheel-equip="${preview}" style="--wash:${selectedMeta.wash};--accent:${selectedMeta.accent}" aria-label="${previewOwned ? (previewEquipped ? `${esc(selected.name)} is equipped` : `Equip ${esc(selected.name)}`) : `${esc(selected.name)} is not in the kit yet`}">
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
        <p class="wheel-help"><strong>${esc(selected.name)}.</strong> ${esc(selected.desc)} <span class="wheel-help-state${previewEquipped ? ' is-on' : ''}">${previewEquipped ? 'Equipped.' : 'Preview only.'}</span></p>
        <p class="wheel-hint">Tap a card to peek, then tap the tag to take it. Tab and Enter work too.</p>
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
    content: `<div class="notice">${ci('tab', 'home', 'ui-icon ci notice-ic')}<span>Time pauses. Doors need a clear square and a dry path.</span></div>
      <div class="plan-grid">${cards}</div>
      ${chosen ? `<div class="sketch-card chosen-plan-card" style="margin-top:18px">
        <span class="plan-art chosen-art">${ci('building', selectedPlan)}</span>
        <div>
          <span class="panel-kicker">${buildMode ? 'GHOST READY' : 'PLAN SELECTED'}</span>
          <h4>${esc(chosen.name)}</h4><p>${esc(chosen.desc)} ${buildMode ? 'Arrows move • R rotates • E places.' : 'Select to preview.'}</p>
          <div class="plan-meta">${Object.entries(chosen.cost).map(([k, n]) => `<span class="ichip cost-chip">${ci('material', k)}<span>${n} ${esc(k)}</span></span>`).join('')}</div>
        </div>
      </div>` : ''}`,
    footer: buildMode
      ? `<span class="fact-stamp">Position ${buildMode.x.toFixed(3)}, ${buildMode.z.toFixed(3)} • rotation ${Math.round(buildMode.rotation * 180 / Math.PI)}°</span>
         <div style="display:flex;gap:8px"><button class="btn btn-small" data-build-action="rotate">Rotate R</button><button class="btn btn-small" data-build-action="cancel">Cancel</button><button class="btn btn-primary" data-build-action="place">${pen('confirm')} Place</button></div>`
      : chosen
        ? `<button class="btn btn-small" data-panel-action="close">Cancel</button><button class="btn btn-primary" data-build-action="begin" data-plan="${selectedPlan}">Show footprint</button>`
        : `<span class="fact-stamp">${available.length} plans open • ${s.home.phase < 3 ? 'more at phase 3' : 'three terraces'}</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
  };
}

// ---------- Ticket desk: paper tickets + conductor's punch ----------

// Per-mode ink: tilt, rubber stamp and stub wording.
const TICKET_INK = {
  hearth: { tilt: '-1.3deg', stamp: 'PATIENT', stub: 'ADMIT' },
  wanderer: { tilt: '0.9deg', stamp: 'INTENDED', stub: 'ADMIT' },
  wild: { tilt: '-0.7deg', stamp: 'BOLDER', stub: 'ADMIT' },
  custom: { tilt: '1.2deg', stamp: 'TUNABLE', stub: 'ADMIT' },
  oneWay: { tilt: '-0.5deg', stamp: 'ONE WAY', stub: 'ONE WAY' },
};
const TK_NOISE = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.36 0 0 0 0 0.23 0 0 0 0 0.1 0 0 0 0.26 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E\")";
const TK_PAPER = `${TK_NOISE} 0 0 / 150px 150px, linear-gradient(168deg, #f9eccd 0%, #f2dfb6 48%, #e7cd97 100%)`;
const TICKET_CSS = `<style>
.tk-desk { position: relative; }
.tk-grid.mode-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 26px; padding: 6px 5px 10px; perspective: 900px; }
.tk-grid .tk-ticket {
  --tk-tilt: 0deg; position: relative; display: block; width: 100%; margin: 0; padding: 0;
  border: 0; border-radius: 8px 6px 9px 7px; background: none; box-shadow: none; color: #3d2b1c;
  text-align: left; cursor: pointer; font: inherit; -webkit-tap-highlight-color: transparent;
  transform: rotate(var(--tk-tilt)); transform-origin: 50% 60%;
  filter: drop-shadow(0 1px 0 rgba(255, 250, 236, 0.6)) drop-shadow(0 4px 4px rgba(66, 40, 18, 0.3));
  transition: transform 170ms ease, filter 170ms ease, opacity 220ms ease;
}
.tk-grid .tk-ticket.oneway { grid-column: 1 / -1; }
.tk-grid .tk-paper {
  position: relative; display: flex; align-items: stretch; width: 100%; min-height: 108px; border-radius: inherit;
  background:
    radial-gradient(90% 130% at 8% 0%, rgba(255, 253, 242, 0.92) 0%, rgba(255, 250, 233, 0) 54%),
    radial-gradient(75% 95% at 96% 100%, rgba(140, 90, 42, 0.28) 0%, rgba(140, 90, 42, 0) 62%),
    radial-gradient(48% 62% at 70% 14%, rgba(166, 114, 54, 0.16) 0%, rgba(166, 114, 54, 0) 70%),
    radial-gradient(34% 44% at 26% 90%, rgba(146, 96, 46, 0.16) 0%, transparent 72%),
    ${TK_PAPER};
  -webkit-mask:
    radial-gradient(circle at 8px 0, transparent 4px, #000 4.7px) 0 0 / 16px 100% repeat-x,
    radial-gradient(circle at 8px 100%, transparent 4px, #000 4.7px) 0 0 / 16px 100% repeat-x;
  -webkit-mask-composite: source-in;
  mask:
    radial-gradient(circle at 8px 0, transparent 4px, #000 4.7px) 0 0 / 16px 100% repeat-x,
    radial-gradient(circle at 8px 100%, transparent 4px, #000 4.7px) 0 0 / 16px 100% repeat-x;
  mask-composite: intersect;
}
.tk-grid .tk-paper::before {
  content: ""; position: absolute; inset: 5px 6px; pointer-events: none;
  border: 1.4px solid rgba(120, 74, 40, 0.42);
  border-radius: 9px 14px 10px 13px / 12px 9px 14px 10px; transform: rotate(-0.15deg);
}
.tk-main { position: relative; flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; justify-content: center; padding: 11px 12px 10px 17px; }
.tk-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding-right: 2px; }
.tk-line { font-family: var(--sans); font-size: 0.52rem; font-weight: 800; letter-spacing: 0.2em; text-transform: uppercase; color: #8a5a36; white-space: nowrap; }
.tk-serial { font-family: var(--hand); font-size: 1rem; font-weight: 700; line-height: 1; color: #8f4a2c; transform: rotate(-3deg); }
.tk-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 1px; }
.tk-name { font-family: var(--display); font-size: 1.72rem; font-weight: 600; line-height: 1; color: #30231a; letter-spacing: 0.005em; white-space: nowrap; }
.tk-squiggle { display: block; width: 86px; height: 6px; margin: 0 0 3px 14px; overflow: visible; }
.tk-squiggle path { fill: none; stroke: #a0502f; stroke-width: 1.7; stroke-linecap: round; opacity: 0.75; }
.tk-blurb { display: block; font-family: var(--sans); font-size: 0.735rem; line-height: 1.32; color: #5b4531; }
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
  box-shadow: 0 0 0 2.5px #f3e2ba, 0 0 0 3.8px rgba(112, 70, 38, 0.55), inset 0 2px 2px rgba(0, 0, 0, 0.55);
}
.tk-ring { position: absolute; left: 50%; top: 50%; width: 16px; height: 16px; margin: -8px; border-radius: 46% 54% 48% 52% / 52% 48% 54% 46%; border: 2px solid #bf3f28; opacity: 0; pointer-events: none; }
.tk-stub-text { writing-mode: vertical-rl; transform: rotate(180deg); font-family: var(--sans); font-size: 0.49rem; font-weight: 800; letter-spacing: 0.18em; text-transform: uppercase; color: #7c4a2c; white-space: nowrap; }
.oneway .tk-stub-text { font-size: 0.45rem; letter-spacing: 0.1em; }
.tk-stamp {
  flex: 0 0 auto; font-family: var(--hand); font-size: 1.02rem; font-weight: 700; letter-spacing: 0.13em;
  text-transform: uppercase; line-height: 1; color: #a53f28; border: 2px solid currentColor;
  border-radius: 7px 11px 8px 10px; padding: 3px 7px 2px 9px; box-shadow: inset 0 0 0 1px rgba(165, 63, 40, 0.55);
  transform: rotate(-6deg) translateY(1px); opacity: 0.3; mix-blend-mode: multiply; white-space: nowrap; pointer-events: none;
  transition: opacity 160ms ease;
}
.tk-ticket.selected .tk-stamp { opacity: 0.92; }
.tk-grid .tk-ticket.selected {
  transform: rotate(var(--tk-tilt)) translateY(3px) scale(0.985);
  filter: drop-shadow(0 1px 0 rgba(255, 250, 236, 0.55)) drop-shadow(0 2px 2px rgba(66, 40, 18, 0.24)); z-index: 2;
}
.tk-ticket.selected .tk-paper { box-shadow: inset 0 0 0 100px rgba(173, 86, 62, 0.05), inset 0 0 26px rgba(120, 62, 30, 0.28); }
.tk-ticket.selected .tk-paper::before { border-color: rgba(150, 60, 36, 0.74); border-width: 1.8px; }
.tk-ticket.selected .tk-name { color: #56281a; }
.tk-ticket.selected .tk-line { color: #a2513a; }
.tk-grid .tk-ticket:not(.selected):hover {
  transform: rotate(calc(var(--tk-tilt) * 1.6)) translateY(-4px); box-shadow: none; z-index: 3;
  filter: drop-shadow(0 2px 0 rgba(255, 250, 236, 0.6)) drop-shadow(0 10px 9px rgba(66, 40, 18, 0.3));
}
.tk-grid .tk-ticket:not(.selected):hover .tk-paper::before { border-color: rgba(150, 60, 36, 0.64); }
.tk-grid .tk-ticket:not(.selected):active {
  transform: rotate(var(--tk-tilt)) translateY(2px) scale(0.985); box-shadow: none;
  filter: drop-shadow(0 1px 0 rgba(255, 250, 236, 0.55)) drop-shadow(0 2px 2px rgba(66, 40, 18, 0.24));
}
.tk-grid .tk-ticket:focus-visible { outline: 2.5px dashed #a8442c; outline-offset: 4px; }
.tk-chip {
  position: absolute; right: 24.5px; top: 15.5px; width: 10px; height: 10px; border-radius: 44% 56% 48% 52% / 54% 46% 54% 46%; z-index: 6;
  background: #f2ddb2; box-shadow: inset 0 0 0 1px rgba(110, 72, 36, 0.45), 0 1px 1px rgba(50, 30, 12, 0.4);
  opacity: 0; pointer-events: none;
}
.tk-chk {
  position: absolute; z-index: 5; right: 112px; top: 50%; margin-top: -17px; font-family: var(--display);
  font-size: 2.3rem; font-weight: 700; line-height: 1; letter-spacing: 0.07em; color: #b0321f;
  border: 3px double #b0321f; border-radius: 7px 11px 8px 10px; padding: 2px 9px 3px 12px;
  transform: rotate(-11deg) scale(2.4); opacity: 0; pointer-events: none; mix-blend-mode: multiply;
}
.tk-oneway {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 14px; padding: 9px 14px;
  border: 1.5px dashed rgba(160, 60, 40, 0.6); border-radius: 8px 14px 9px 13px;
  background: rgba(255, 241, 222, 0.6); color: #6e2c1e; font-family: var(--sans); font-size: 0.78rem;
}
.tk-oneway-copy strong { font-family: var(--hand); font-size: 1.08rem; font-weight: 700; letter-spacing: 0.01em; margin-right: 3px; }
.tk-oneway .inline-check { margin: 0 0 0 auto; display: inline-flex; align-items: center; gap: 7px; font-size: 0.74rem; color: #6e2c1e; cursor: pointer; }
.tk-oneway input { accent-color: #a8442c; width: 17px; height: 17px; }
.tk-oneway.tk-need { animation: tk-need 520ms ease; }
.tk-footrow { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 13px; }
.tk-footnote { font-family: var(--hand); font-size: 1rem; color: #7c6a54; }
.tk-desk-live .tk-ticket:not(.tk-punching) { opacity: 0.36; filter: drop-shadow(0 2px 2px rgba(66, 40, 18, 0.16)) saturate(0.65); }
.tk-ticket.tk-punching { z-index: 30; pointer-events: none; animation: tk-pop 900ms cubic-bezier(0.22, 0.9, 0.25, 1) both; }
.tk-ticket.tk-punching .tk-blurb { opacity: 0.5; }
.tk-ticket.tk-punching .tk-paper::before { border-color: rgba(150, 60, 36, 0.74); border-width: 1.8px; }
.tk-ticket.tk-punching .tk-stamp { opacity: 0.14; }
.tk-ticket.tk-punching .tk-hole { animation: tk-hole-snap 760ms cubic-bezier(0.3, 1.4, 0.4, 1) 150ms both; }
.tk-ticket.tk-punching .tk-ring { animation: tk-ring-flash 560ms ease-out 170ms both; }
.tk-ticket.tk-punching .tk-chip { animation: tk-chip-fall 660ms cubic-bezier(0.35, 0.05, 0.7, 0.6) 180ms both; }
.tk-ticket.tk-punching .tk-chk { animation: tk-chk-slam 900ms cubic-bezier(0.2, 1.1, 0.3, 1) 260ms both; }
.panel-footer [data-new-start].tk-pressing { transform: translateY(2px) scale(0.97); filter: brightness(0.94); }
@keyframes tk-pop {
  0% { transform: rotate(var(--tk-tilt)) translateY(3px) scale(0.985); filter: drop-shadow(0 1px 0 rgba(255, 250, 236, 0.55)) drop-shadow(0 2px 2px rgba(66, 40, 18, 0.24)); }
  18% { transform: rotate(0deg) translateY(-17px) scale(1.075); filter: drop-shadow(0 2px 0 rgba(255, 250, 236, 0.6)) drop-shadow(0 20px 18px rgba(40, 22, 8, 0.42)); }
  36% { transform: rotate(0.9deg) translateY(-14px) scale(1.07); filter: drop-shadow(0 2px 0 rgba(255, 250, 236, 0.6)) drop-shadow(0 18px 16px rgba(40, 22, 8, 0.4)); }
  42% { transform: rotate(-0.4deg) translateY(-12px) scale(1.06); }
  50% { transform: rotate(0.3deg) translateY(-13px) scale(1.062); }
  100% { transform: rotate(0deg) translateY(-15px) scale(1.07); filter: drop-shadow(0 2px 0 rgba(255, 250, 236, 0.6)) drop-shadow(0 20px 18px rgba(40, 22, 8, 0.42)); }
}
@keyframes tk-hole-snap {
  0%, 14% { transform: scale(0.15); opacity: 0.2; }
  24% { transform: scale(1.45); opacity: 1; }
  34% { transform: scale(0.9); }
  46%, 100% { transform: scale(1); opacity: 1; }
}
@keyframes tk-ring-flash { 0% { opacity: 0.95; transform: scale(0.6); } 100% { opacity: 0; transform: scale(2.8); } }
@keyframes tk-chip-fall {
  0% { opacity: 0; transform: translate(0, 0) rotate(0deg); }
  12% { opacity: 1; transform: translate(3px, -4px) rotate(60deg); }
  100% { opacity: 0; transform: translate(24px, 98px) rotate(520deg); }
}
@keyframes tk-chk-slam {
  0% { opacity: 0; transform: rotate(-11deg) scale(2.8); }
  12% { opacity: 1; transform: rotate(-11deg) scale(0.9); }
  20% { transform: rotate(-11deg) scale(1.06); }
  28%, 100% { opacity: 1; transform: rotate(-11deg) scale(1); }
}
@keyframes tk-need {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-5px); background: rgba(255, 220, 200, 0.85); }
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
@media (prefers-reduced-motion: reduce) {
  .tk-grid .tk-ticket { transform: none; }
  .tk-grid .tk-ticket.selected { transform: translateY(2px) scale(0.99); }
  .tk-grid .tk-ticket:not(.selected):hover { transform: translateY(-2px); }
  .tk-ticket.tk-punching { animation: none; }
  .tk-ticket.tk-punching .tk-hole, .tk-ticket.tk-punching .tk-ring, .tk-ticket.tk-punching .tk-chip { animation: none; }
  .tk-ticket.tk-punching .tk-chk { animation: tk-chk-fade 420ms ease 80ms both; }
  @keyframes tk-chk-fade { 0% { opacity: 0; transform: rotate(-11deg) scale(1); } 100% { opacity: 1; transform: rotate(-11deg) scale(1); } }
}
</style>`;

// The ticket desk wires its own punch: a capture-phase click on the start
// button plays the ~0.9 s punch on the chosen ticket and then calls
// app.startNewJourney(). main.js's own handler never sees the intercepted
// click; Enter in the seed/slot fields is taken over the same way. Errors
// (e.g. an unconfirmed One-Way ticket) fall through to main.js, which shows
// the toast. If main.js prefers to own the timing, it can add `tk-punching`
// to #ticket-picked and await ~820 ms; the animation is pure CSS on that class.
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
    }, 880);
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
    const ink = TICKET_INK[id] || { tilt: '0deg', stamp: 'ADMIT', stub: 'ADMIT' };
    const serial = String(order.indexOf(id) + 1).padStart(2, '0');
    const selected = choice.mode === id;
    return `<button class="mode-card tk-ticket ${selected ? 'selected' : ''} ${id === 'oneWay' ? 'oneway' : ''}" ${selected ? 'id="ticket-picked"' : ''} data-new-mode="${id}" aria-pressed="${selected}" aria-label="${esc(m.name)} ticket" style="--tk-tilt:${ink.tilt}">
      <span class="tk-paper">
        <span class="tk-main">
          <span class="tk-top"><span class="tk-line">The Valley Line</span><span class="tk-serial">No. ${serial}</span></span>
          <span class="tk-row"><span class="tk-name">${esc(m.name)}</span><span class="tk-stamp" aria-hidden="true">${ink.stamp}</span></span>
          <svg class="tk-squiggle" viewBox="0 0 120 8" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5 C 14 1, 24 8, 38 4 S 62 1, 78 5 S 104 7, 118 3"/></svg>
          <span class="tk-blurb">${esc(m.blurb)}</span>
        </span>
        <span class="tk-stub" aria-hidden="true">
          <span class="tk-hole-slot"><span class="tk-hole"></span><span class="tk-ring"></span></span>
          <span class="tk-stub-text">${ink.stub}</span>
        </span>
      </span>
      <span class="tk-chip" aria-hidden="true"></span>
      <span class="tk-chk" aria-hidden="true">CHK</span>
    </button>`;
  }).join('');
  const oneWayNotice = choice.mode === 'oneWay'
    ? `<div class="tk-oneway" id="oneway-box"><span class="tk-oneway-copy"><strong>One life.</strong> A fatal defeat ends the journey.</span>
       <label class="inline-check"><input id="oneway-confirm" type="checkbox"> I understand. One death ends it.</label></div>`
    : '';
  const custom = choice.mode === 'custom' ? `<div class="form-row">
      <div class="form-field"><label>Aggression (0 to 1.7)</label><input type="range" min="0" max="1.7" step="0.05" value="${choice.custom.aggression ?? 1}" data-new-custom="aggression"></div>
      <div class="form-field"><label>Damage (0 to 1.8)</label><input type="range" min="0" max="1.8" step="0.05" value="${choice.custom.damage ?? 1}" data-new-custom="damage"></div>
      <div class="form-field"><label>Drops (0.7 to 2)</label><input type="range" min="0.7" max="2" step="0.05" value="${choice.custom.drops ?? 1}" data-new-custom="drops"></div>
      <div class="form-field"><label>Hunger (0 to 1.6)</label><input type="range" min="0" max="1.6" step="0.05" value="${choice.custom.hunger ?? 1}" data-new-custom="hunger"></div>
      <div class="form-field"><label>Day speed (0.5 to 1.6)</label><input type="range" min="0.5" max="1.6" step="0.05" value="${choice.custom.daySpeed ?? 1}" data-new-custom="daySpeed"></div>
      <div class="form-field"><label>Common loss (0 to 40%)</label><input type="range" min="0" max="0.4" step="0.02" value="${choice.custom.loss ?? 0.2}" data-new-custom="loss"></div>
    </div>` : '';
  const advancedBlock = advanced ? `<div class="advanced-options" id="new-advanced">
      <div class="form-row">
        <div class="form-field"><label for="new-seed">Seed <small style="font-weight:400;text-transform:none">optional</small></label><input id="new-seed" type="text" value="${esc(choice.seed)}" autocomplete="off" maxlength="64"></div>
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
        <span class="tk-footnote">Saved on this device.</span>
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
    content: memorials.length ? `<div class="person-list">${memorials.map((m) => `<div class="person-card"><span class="tile-art">${ci('ticket', 'oneWay')}</span><div class="tile-copy"><strong>${esc(m.name)} <small>${esc(MODES[m.mode]?.name || m.mode)}</small></strong><p>Day ${m.day} • seed ${m.seed} • revision ${m.revision}</p><small class="muted-note">Frozen. Rewatch its film.</small></div></div>`).join('')}</div>` : `<div class="empty-state"><span class="empty-art">${ci('ticket', 'oneWay')}</span><strong>No memorial tickets</strong><p>A fatal One-Way journey leaves one here.</p></div>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button>`,
  };
}

export function renderSummitPanel(app) {
  const s = app.state;
  const c = summitChecklist(s);
  const clearance = s.engine.service ? requireClearanceText(s) : 'Choose a service first.';
  const witnessOptions = [
    `<button class="seed-btn ${s.engine.witness === 'none' ? 'selected' : ''}" data-summit="witness:none"><strong>No far witness</strong>Signal stays unanswered.</button>`,
    `<button class="seed-btn ${s.engine.witness === 'oru' ? 'selected' : ''}" data-summit="witness:oru"><strong>Oru</strong>Learned pattern + lens or manual shutter.</button>`,
    `<button class="seed-btn ${s.engine.witness === 'graduate' ? 'selected' : ''}" data-summit="witness:graduate"><strong>Trained far inspector</strong>Two graduates + a clear inspection.</button>`,
  ].join('');
  const serviceOptions = [
    ['elevated', 'Elevated service', 'Raised span above the herd route.'],
    ['seasonal', 'Seasonal service', 'Tested gate, clear interval.'],
    ['ferry', 'Closed railway + ferry', 'No train; the ferry carries households.'],
  ].map(([id, n, d]) => `<button class="seed-btn ${s.engine.service === id ? 'selected' : ''}" data-summit="service:${id}"><strong>${n}</strong>${d}</button>`).join('');
  const waterOptions = [
    ['sky', 'Lift the sky', 'High basin holds storms.'],
    ['stairs', 'Give back the stairs', 'Lower Ward floods; homes move up.'],
    ['rain', 'Follow the rain', 'Reservoirs follow the fronts.'],
  ].map(([id, n, d]) => `<button class="seed-btn ${s.engine.waterPolicy === id ? 'selected' : ''}" data-summit="water:${id}"><strong>${n}</strong>${d}</button>`).join('');
  return {
    kicker: 'WEATHER ENGINE • FINAL CHECKS',
    title: 'Last evening',
    tabs: '',
    content: `<div class="notice">${c.invitation.ready ? `The five threads meet here.${c.pending.length ? ` First: ${esc(c.pending.join('; '))}.` : ''}` : `Not ready yet: ${esc((c.invitation.missing || []).slice(0, 3).join(', '))}${(c.invitation.missing || []).length > 3 ? `, and ${c.invitation.missing.length - 3} more` : ''}.`}</div>
      <div class="journal-grid two-equal">
        <section class="journal-section">
          <h3><span class="h-ic">${ci('building', 'raised_bridge')}</span>1 • Track &amp; habitat</h3>
          <p class="field-note">${esc(clearance)}</p>
          <div class="seed-grid">${serviceOptions}</div>
          <button class="btn btn-small" data-summit="clearance" style="margin-top:10px">Test high-water clearance</button>
          <div class="stamp-row" style="margin-top:10px"><span class="fact-stamp">${s.engine.inspectionClear === true ? 'route passes' : s.engine.inspectionClear === false ? 'route blocked' : 'not tested yet'}</span></div>
        </section>
        <section class="journal-section">
          <h3><span class="h-ic">${ci('misc', 'eye')}</span>2 • Far witness</h3>
          <div class="seed-grid">${witnessOptions}</div>
          <p class="field-note">A wave is not clearance. A rig is not an inspector.</p>
        </section>
        <section class="journal-section">
          <h3><span class="h-ic">${ci('misc', 'drop')}</span>3 • Water</h3>
          <div class="seed-grid">${waterOptions}</div>
          <button class="btn btn-small" data-panel-action="open-model" style="margin-top:10px">Open water model</button>
        </section>
        <section class="journal-section">
          <h3><span class="h-ic">${ci('mark', 'done')}</span>Checklist</h3>
          <p class="field-note">Nothing is committed until you begin.</p>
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
  if (s.inspectionClear === true) return 'Route passes. Retest after changing water or service.';
  if (s.inspectionClear === false) return 'Route blocked. Repair the span, gate or ferry.';
  return 'Test the service and water.';
}

export function renderCreditPanel(state, draftMode = state.film.credit.mode, draftText = state.film.credit.text) {
  const c = state.film.credit;
  const mode = draftMode === 'named' ? 'named' : 'anonymous';
  const text = draftText ?? c.text;
  return {
    kicker: 'FILM ROOM • CREDIT',
    title: 'Film credit',
    tabs: '',
    content: `<div class="notice">${ci('tab', 'film', 'ui-icon ci notice-ic')}<span>Changes rebuild the edit. Exports stay as they are.</span></div>
      <div class="mode-grid">
        <button class="mode-card ${mode === 'anonymous' ? 'selected' : ''}" data-credit-mode="anonymous"><div class="mode-head"><span class="mode-art">${contentIcon('mark', 'hidden', 'ui-icon ci art')}</span><h4>Anonymously</h4></div><p>Shown as “An anonymous expedition.”</p></button>
        <button class="mode-card ${mode === 'named' ? 'selected' : ''}" data-credit-mode="named"><div class="mode-head"><span class="mode-art">${ci('person', '_')}</span><h4>My name or handle</h4></div><p>Shown as “An expedition by …”.</p></button>
      </div>
      <div class="form-field" style="margin-top:15px"><label for="credit-text">Local display credit <small style="text-transform:none;font-weight:400">optional • 32 characters max</small></label><input id="credit-text" type="text" maxlength="64" value="${esc(text)}" ${mode !== 'named' ? 'disabled' : ''}></div>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Cancel</button><button class="btn btn-primary" data-panel-action="save-credit">${pen('confirm')} Save credit</button>`,
  };
}

export function renderBenchPanel() {
  return {
    kicker: 'I3 • TEACHING BENCH',
    title: 'Time the reply',
    tabs: '',
    content: `<div class="notice">${ci('tab', 'tickets', 'ui-icon ci notice-ic')}<span>Pick what delays the reply. Practice only.</span></div>
      <div class="tuner-grid">
        <div class="tuner-field"><label for="bench-delay"><span class="lbl-ic">${ci('misc', 'spark')}</span>Return delay <b id="bench-delay-val">1.00 s</b></label><input id="bench-delay" type="range" min="0.1" max="2" step="0.05" value="1.00"><small>Aim for a reply between 0.6 and 1.8 seconds.</small></div>
        <div class="tuner-field"><label for="bench-mode"><span class="lbl-ic">${ci('material', 'rope')}</span>Second contact</label><select id="bench-mode"><option value="cord">A snagged trip cord</option><option value="pendulum">A longer pendulum weight arm</option><option value="ilex">Ilex, asked to wait</option></select></div>
      </div>
      <label class="inline-check"><input id="bench-snag" type="checkbox"> Let the cord snag once (a late reply shows the timing)</label>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="bench-submit">${pen('confirm')} Release the contact</button>`,
  };
}

export function renderGaugePanel() {
  return {
    kicker: 'V2 • RETURN POSTAGE',
    title: 'Align the two gauges',
    tabs: '',
    content: `<div class="notice">${ci('ticket', 'wanderer', 'ui-icon ci notice-ic')}<span>Line the aperture up with both cuts to open the route.</span></div>
      <div class="tuner-grid">
        <div class="tuner-field"><label>Straight line</label><label class="inline-check"><input id="gauge-straight" type="checkbox"> Line up the human cut and its gauges</label><small>Ends at the closed gate drawing.</small></div>
        <div class="tuner-field"><label>Curling approach</label><label class="inline-check"><input id="gauge-curling" type="checkbox"> Align the curling approach</label><small>Points at the calibration vane.</small></div>
      </div>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Not yet</button><button class="btn btn-primary" data-special="gauge-submit">${pen('confirm')} Seat the aperture</button>`,
  };
}

export function renderCastPanel() {
  const choices = [
    ['mend', 'person', 'ilex', 'Mend the old uniform', 'Repaired coat; a brass key appears at supper.'],
    ['bag', 'material', 'cloth', 'Adapt it into an everyday bag', 'Keep the seam and pocket flaps.'],
    ['hang', 'tab', 'home', 'Hang it beside the station door', 'Empty sleeves by the station door.'],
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
    ['meal', 'recipe', 'shared_roast', 'Save the meal', 'Cloth goes; bowls stay hot.'],
    ['invitations', 'tab', 'tickets', 'Save the paper invitations', 'Paper stays dry; supper cools.'],
    ['cloth', 'material', 'cloth', 'Save the patched cloth', 'Bowls saved; cloth stays as a scar.'],
  ];
  return {
    kicker: 'II4 • THREE BOWLS TOO MANY',
    title: 'The storm takes the cloth',
    tabs: '',
    content: `<div class="notice">${ci('recipe', 'shared_roast', 'ui-icon ci notice-ic')}<span>A gust lifts the cloth. Choose what is saved.</span></div>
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
    content: `<div class="notice">${ci('building', 'guest_loft', 'ui-icon ci notice-ic')}<span>A dry bench is a place to return to.</span></div>
      <div class="tuner-grid"><div class="tuner-field"><label for="shelter-name-input"><span class="lbl-ic">${ci('misc', 'flag')}</span>Name for the shelter</label>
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
        <div class="tuner-field"><label><span class="lbl-ic">${ci('misc', 'drop')}</span>Water circuit</label><label class="inline-check"><input id="tuner-filtered" type="checkbox" checked> Add one filtered fill; keep the loan pump circling</label><small>Brackish overflow raises salt.</small></div>
        <div class="tuner-field"><label><span class="lbl-ic">${ci('misc', 'shade')}</span>Shutter</label><label class="inline-check"><input id="tuner-shutter" type="checkbox" checked> Close the shutter for the dark interval</label><small>Keeps out night insects.</small></div>
        <div class="tuner-field"><label for="tuner-pitch"><span class="lbl-ic">${ci('building', 'cistern')}</span>Pump pitch <b id="tuner-pitch-val">0.53</b></label><input id="tuner-pitch" type="range" min="0.1" max="1" step="0.01" value="0.53"><small>Aim near the middle.</small></div>
      </div>
      <div class="progress-item"><span class="num">${ci('misc', 'cloud')}</span><span>24 hours under the shutter</span><small class="state-pill">the next 18:12 passes during it</small></div>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="tuner-submit">${pen('confirm')} Run the 24-hour dark interval</button>`,
  };
}

export function renderModelPanel(state) {
  const policy = state.engine.waterPolicy;
  const cards = [
    ['sky', 'misc', 'cloud', 'Lift the sky', 'High basin holds storms; orchard keeps water.'],
    ['stairs', 'building', 'raised_bridge', 'Give back the stairs', 'Lower Ward floods; homes move up; herd passes dry.'],
    ['rain', 'misc', 'drop', 'Follow the rain', 'Reservoirs follow the fronts; routes shift.'],
  ];
  return {
    kicker: 'WEATHER ENGINE • WATER MODEL',
    title: 'Water model',
    tabs: '',
    content: `<div class="notice">${ci('misc', 'drop', 'ui-icon ci notice-ic')}<span>Real garden tank. The railway choice is separate.</span></div>
      <div class="seed-grid">${cards.map(([id, kind, ic, name, desc]) => `<button class="seed-btn seed-tile ${policy === id ? 'selected' : ''}" data-special-choice="${id}" data-special-kind="model"><span class="tile-art">${ci(kind, ic)}</span><span class="tile-copy"><strong>${name}</strong><small>${desc}</small></span></button>`).join('')}</div>
      <input id="special-choice-value" type="hidden" value="${esc(policy || 'sky')}">
      <div class="palette-strip" style="height:14px;margin-top:16px"><i style="background:#5cb6d3"></i><i style="background:#7dbb7e"></i><i style="background:#df8452"></i><i style="background:#6b6e9d"></i></div>
      <p class="field-note">${policy === 'stairs' ? 'Preview: lower water rises; places stay reachable.' : policy === 'rain' ? 'Preview: routes shift next season.' : policy === 'sky' ? 'Preview: low pools clear; orchard keeps water.' : 'Pick a policy to preview it.'}</p>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="model-submit">${pen('confirm')} Confirm this preview</button>`,
  };
}

export function renderOruPulsePanel(app, phase = 1) {
  const pattern = app.pulsePattern || [];
  const dots = pattern.map((v) => `<i class="gap" style="width:${Math.round(10 + v * 18)}px"></i>`).join('');
  return {
    kicker: phase === 1 ? 'V3 • A PLACE IN THE SHADE' : 'V3 • REPEAT YOUR OWN PATTERN',
    title: phase === 1 ? 'Three pads, any rhythm' : 'Oru makes room for a pause',
    tabs: '',
    content: `<div class="notice">${ci('person', 'oru', 'ui-icon ci notice-ic')}<span>Tap three pads in any rhythm. Then repeat it once.</span></div>
      <div class="pulse-pad">
        <button class="pulse-key" data-pulse-key="0"><span class="pulse-ic">${ci('misc', 'spark')}</span>First</button>
        <button class="pulse-key" data-pulse-key="1"><span class="pulse-ic">${ci('misc', 'note')}</span>Second</button>
        <button class="pulse-key" data-pulse-key="2"><span class="pulse-ic">${ci('misc', 'drop')}</span>Third</button>
      </div>
      <div class="pulse-readout" id="pulse-readout">${dots || '<span style="font-size:.76rem;color:#655d54">The pads are listening.</span>'}</div>
      ${phase === 1 ? '' : '<p class="field-note">Tap three pads to copy your gaps.</p>'}`,
    footer: phase === 1
      ? `<button class="btn btn-small" data-special="oru-even">Use three even pulses</button><button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="oru-ask" ${app.pulseTaps?.length >= 3 ? '' : 'disabled'}>Ask Oru to repeat</button>`
      : `<button class="btn btn-small" data-special="oru-reset">Try a new pattern</button><button class="btn btn-primary" data-special="oru-confirm" ${app.pulseTaps?.length >= 3 ? '' : 'disabled'}>Repeat this pattern</button>`,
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
        ${next ? `<div class="sketch-card next-step-card" style="margin-top:14px"><span class="panel-kicker">${ci('misc', 'spark', 'ui-icon ci kicker-ic')} NEXT</span><h4>${esc(next.title)}</h4><p>${esc(next.text)}</p></div>` : ''}
      </section>
      <section class="journal-section">
        <h3><span class="h-ic">${pen('inspect')}</span>Keys &amp; touch</h3>
        <div class="kbd-row"><span><kbd>WASD</kbd>move</span><span><kbd>Shift</kbd>sprint</span><span><kbd>E</kbd>use</span><span><kbd>Q</kbd>tools</span><span><kbd>C</kbd>inspect</span><span><kbd>Space</kbd>evade</span><span><kbd>J</kbd>journal</span><span><kbd>M</kbd>map</span><span><kbd>Esc</kbd>pause</span></div>
        <p class="field-note pause-help">Click ground to walk. Click glowing things to use. Touch: drag the ring.</p>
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
    content = `<div class="notice">${ci('crop', 'pocket_bean', 'ui-icon ci notice-ic')}<span>Packets are always in stock. The Last Bell is never sold.</span></div>
      <div class="plan-grid">${Object.entries(CROPS).filter(([id, c]) => id !== 'last_bell' && !c.story).map(([id, c]) => {
        const price = Math.max(1, Math.ceil(c.seedPrice || 2));
        const owned = s.inventory.seeds[id] || 0;
        return `<article class="plan-card plan-art-card shop-seed-card" title="${esc(c.look)}">
          <span class="plan-art">${ci('crop', id)}</span>
          <span class="panel-kicker">${c.family.toUpperCase()} • ${c.targetHours} HOURS</span>
          <h4>${esc(c.name)}</h4>
          <div class="plan-meta"><span class="ichip">${ci('misc', 'drop')}<span>water ${c.water.join(' to ')}</span></span><span class="ichip">${ci('misc', c.light === 'shade' ? 'shade' : 'sun')}<span>${esc(c.light)}</span></span><span class="ichip">${ci('misc', 'basket')}<span>yield ${c.yield}</span></span><span class="ichip">${ci('misc', 'coin')}<span>sell ${c.price}</span></span></div>
          <div class="shop-row"><strong>${ci('misc', 'coin')}<span>${price} washers</span></strong>${owned ? `<span class="count-badge" title="packets">${owned}</span>` : ''}</div>
          <button class="btn btn-small" data-shop-buy-seed="${id}">${ci('misc', 'coin', 'ui-icon ci btn-ic')}<span>Buy one</span></button>
        </article>`;
      }).join('')}</div>`;
  } else if (tab === 'materials') {
    content = `<div class="notice">${ci('misc', 'wrench', 'ui-icon ci notice-ic')}<span>Parts here save time, not cost.</span></div>
      <div class="plan-grid">${Object.entries(SHOP_MATERIALS).map(([id, m]) => `<article class="plan-card plan-art-card">
        <span class="plan-art">${ci('material', id)}</span>
        <h4>${esc(m.name)}</h4><p>${esc(materialNote(id))}</p>
        <div class="plan-meta"><span class="ichip">${ci('misc', 'coin')}<span>${m.price} washers</span></span><span class="ichip"><span>have ${s.inventory.items[id] || 0}</span></span></div>
        <button class="btn btn-small" data-shop-buy-material="${id}">${ci('misc', 'coin', 'ui-icon ci btn-ic')}<span>Buy one</span></button>
      </article>`).join('')}</div>`;
  } else if (tab === 'sell') {
    const items = Object.entries(s.inventory.ingredients).filter(([, n]) => n > 0);
    content = `<div class="notice">${ci('misc', 'coin', 'ui-icon ci notice-ic')}<span>Story crops are not sold.</span></div>
      <div class="person-list">${items.length ? items.map(([id, n]) => `<div class="person-card sell-row"><span class="tile-art">${ci('crop', id)}</span><div class="tile-copy"><strong>${esc(CROPS[id]?.name || id)} <span class="count-badge">×${n}</span></strong><small>base ${CROPS[id]?.price || 1} washers</small></div><button class="btn btn-small" data-shop-sell="${id}">${ci('misc', 'coin', 'ui-icon ci btn-ic')}<span>Sell one</span></button></div>`).join('') : '<div class="empty-item">Dry storage is empty.</div>'}</div>`;
  } else {
    content = `<div class="notice">${ci('misc', 'hand', 'ui-icon ci notice-ic')}<span>No fees. Broke? The library lends a bean.</span></div>
      <div class="seed-grid">
        <button class="seed-btn seed-tile" data-shop-action="labor_shift"><span class="tile-art">${ci('misc', 'hand')}</span><span class="tile-copy"><strong>Ten-second pulley shift</strong><small>Once per day • +4 washers</small></span></button>
        <button class="seed-btn seed-tile" data-shop-action="free_seed"><span class="tile-art">${ci('crop', 'pocket_bean')}</span><span class="tile-copy"><strong>Ask the seed library</strong><small>Under 3 washers, no bean packet</small></span></button>
        <button class="seed-btn seed-tile" data-shop-action="lost_pepper"><span class="tile-art">${ci('crop', 'bell_pepper')}</span><span class="tile-copy"><strong>Restore the lost pepper strip</strong><small>8 washers • two lit hours, one dark</small></span></button>
      </div>`;
  }
  return {
    kicker: `SHOP • ${s.inventory.washers} WASHERS`,
    title: 'Shop',
    tabs,
    content,
    footer: `<span class="fact-stamp">${ci('misc', 'coin')}${s.inventory.washers} washers • ${s.plots.filter((p) => p.unlocked).length}/8 squares open</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
    shopTab: tab,
  };
}

function materialNote(id) {
  return {
    rope: 'Two twisted reeds.', brace: 'Joint for walls, bridges and piers.',
    glass: 'Roof pane, nursery wall or lift dial.', lens: 'Inspection-grade lens or pressure glass.',
    filter: 'Cress and gravel; extends a low-risk water route.', pump: 'Two braces, lens and filter in one spare unit.',
    wick: 'Two fibres for a night-light or guest loft.', cloth: 'Decorative or repair cloth with a warm edge.',
    roof_ornament: 'Roof ornament.', sand: 'Two clean sand make one glass with heat.',
    salt_chip: 'Glass plus a salt chip makes a pressure lens.', gravel: 'A filter begins with gravel and cress.',
    scrap: 'Two scrap plus a rope makes a milled brace.', clay: 'Fired flap for a heat station.',
    hot_stone: 'Keeps a shared roast at the table.', air_bladder: 'Reusable loaner companion for deep pressure work.',
  }[id] || '';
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
    return `<circle cx="${x}" cy="${z}" r="${n.kind === 'apron' ? 3.2 : 1.5}" fill="${n.kind === 'apron' ? '#e2ac52' : '#f2dfbb'}" stroke="#25324c" stroke-width=".7"/><text x="${labelX}" y="${labelY}" text-anchor="middle" font-size="1.9" fill="#27334c" paint-order="stroke" stroke="#f1e5c8" stroke-width=".8" stroke-linejoin="round">${esc(n.kind)}</text>`;
  }).join('');
  const visited = Object.keys(s.frontier.cells || {}).length;
  const grammars = s.frontier.grammarsSeen || [];
  const moveButtons = dirs.map((d) => `<button class="btn btn-small" data-frontier-move="${d}" ${open.includes(d) ? '' : 'disabled'}>Walk ${d[0].toUpperCase() + d.slice(1)}${open.includes(d) ? '' : ' • closed'}</button>`).join('');
  return {
    kicker: `FRONTIER • CELL ${cursor.cx}, ${cursor.cz} • RING ${cell.ring ?? 0}`,
    title: 'Frontier survey',
    tabs: '',
    content: `<div class="map-layout">
      <div class="map-board frontier-board">
        <svg viewBox="-2 -2 54 54" role="img" aria-label="Generated frontier cell schematic">
          <g fill="none" stroke="#59695e" stroke-width=".25" opacity=".3">${grid}</g>
          ${corridors}${nodes}
          <text x="25" y="3.2" text-anchor="middle" font-size="1.75" fill="#27334c">N ↑  •  0.625 m samples  •  50 m cell edge</text>
        </svg>
      </div>
      <aside class="map-detail">
        <span class="map-tag">${esc(cell.grammar?.id || 'frontier')} • ${esc(cell.grammar?.arrangement || 'maintenance gallery')}</span>
        <h3>${esc(cell.biome?.name || cell.biome?.id || 'Unnamed frontier')}</h3>
        <p><strong>${esc(ROOM_BLURB[cell.grammar?.id] || 'An unmapped fragment beyond the authored belt.')}</strong></p>
        <div class="stamp-row">
          <span class="fact-stamp">${open.length} matching ports</span>
          <span class="fact-stamp">${cell.fallback ? 'maintenance fallback' : 'primary layout'}</span>
          <span class="fact-stamp">${cell.validation?.ok === false ? 'validation failed' : 'validated'}</span>
          <span class="fact-stamp">${visited} cells surveyed</span>
          <span class="fact-stamp">${grammars.length}/9 grammars</span>
        </div>
        <div class="seed-grid" style="margin-top:14px">${moveButtons}</div>
        <button class="btn btn-primary" data-frontier-return style="margin-top:12px">Return to the last dry anchor</button>
        <p class="field-note" style="margin-top:10px">Seed ${s.seed} • v${cell.version}. Return is free.</p>
      </aside>
    </div>`,
    footer: `<span class="fact-stamp">frontier generation v${cell.version} • best ring ${s.frontier.bestRing}/8</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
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
      <span class="panel-kicker">${esc(story.place).toUpperCase()} • ${done ? 'DONE' : 'AVAILABLE'}</span>
      <h4>${esc(story.name)}</h4><p>${esc(story.line)}</p>
      ${done ? `<span class="tag">${pen('confirm')} ${esc(story.result)}</span>` : `<button class="btn btn-small" data-small-story="${story.id}">${esc(story.action)}</button>`}
      ${story.id === 'unnamed_fruit' && !done ? '<input id="small-nickname" class="nickname-input" type="text" maxlength="30" placeholder="Local nickname">' : ''}
    </article>`;
  }).join('');
  return {
    kicker: `SMALL DETOURS • ${s.smallStories.done.length}/8 DONE`,
    title: 'Small detours',
    tabs: '',
    content: `<div class="notice">${ci('misc', 'spark', 'ui-icon ci notice-ic')}<span>Optional side moments. Eight per seed.</span></div><div class="plan-grid">${cards}</div>`,
    footer: `<span class="fact-stamp">Nickname: ${esc(s.smallStories.nicknames.at(-1)?.name || 'none yet')}</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
  };
}
