import {
  REGIONS, REGION_ORDER, MODES, CROPS, RECIPES, BUILDINGS, MATERIALS, TOOLS,
  SPECIES, RESIDENTS, OPTIONAL_QUESTS, ACHIEVEMENTS, SHOP_MATERIALS, SMALL_STORIES,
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

export function renderJournal(app, tab = 'leads') {
  const state = app.state;
  if (!openingTabAllowed(state, tab)) tab = 'leads';
  const content = {
    leads: renderLeads(state),
    garden: renderGarden(state),
    home: renderHome(state),
    recipes: renderRecipes(state),
    field: renderField(state),
    tickets: renderTickets(state),
    film: renderFilmTab(state),
    settings: renderSettings(state),
  }[tab] || renderLeads(state);
  return {
    kicker: `FIELD BOOK • ${formatClock(state.calendar.minute)}`,
    title: panelTitle(tab),
    tabs: journalTabs(state, tab),
    content,
    footer: `<span class="fact-stamp">${esc(state.home.name)} • ${esc(weatherAt(state).name)}</span><button class="btn btn-small" data-qa="back" data-panel-action="close">Close</button>`,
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
        <small>${esc(lead.scene.hint)}</small>
        ${lead.ready ? '' : `<span class="blocked">${pen('evade')} ${esc(lead.reason)}</span>`}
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
    const care = v.state === 'ripe' ? 'harvest' : p.plant ? 'water' : 'plant';
    const careLabel = care === 'harvest' ? 'Harvest' : care === 'water' ? 'Water' : 'Plant';
    return `<tr class="${selected && p.unlocked ? '' : 'selected'}">
      <td data-label="Square"><span class="plot-swatch" style="background:${p.plant ? '#36776b' : '#936444'}">${v.cropId ? ci('crop', v.cropId, 'ui-icon ci plot-ic') : contentIcon('mark', 'open', 'ui-icon ci plot-ic')}</span></td>
      <td data-label="Plant & stage"><strong>${esc(v.cropName)}</strong><br><span class="tag">${esc(v.stage)}</span>${p.heat ? '<span class="tag">warm</span>' : ''}${fit}</td>
      <td data-label="Moisture → next hour">${p.unlocked ? `<span class="moisture-bar"><i style="width:${moisture}%"></i></span>${moisture}%` : `<span class="locked-tag">${lockMark()}locked</span>`}</td>
      <td data-label="Growth">${p.unlocked ? `${Math.round(v.growth * 100)}%` : '—'}</td>
      <td data-label="Nutrient">${p.unlocked ? `${Math.round(v.nutrients * 100)}%` : '—'}</td>
      <td data-label="Care">${p.unlocked ? `<button class="btn btn-small care-btn care-${care}" data-plot-action="${care}" data-plot-id="${p.id}">${pen(care === 'harvest' ? 'harvest' : care === 'water' ? 'water' : 'plant')}<span>${careLabel}</span></button>` : '—'}</td>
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
          if (have.length < 2) return '<div class="route-item">Harvest two different crops to open the graft bench.</div>';
          return `<div class="form-row">
            <div class="form-field"><label for="graft-a">First specimen</label><select id="graft-a">${have.map((id) => `<option value="${id}">${esc(CROPS[id]?.name || id)}</option>`).join('')}</select></div>
            <div class="form-field"><label for="graft-b">Second specimen</label><select id="graft-b">${have.slice(1).concat(have.slice(0, 1)).map((id) => `<option value="${id}">${esc(CROPS[id]?.name || id)}</option>`).join('')}</select></div>
          </div>
          <button class="btn btn-small" data-panel-action="graft">${pen('plant')}<span>Join a stable graft</span></button>
          <p class="field-note" style="margin-top:8px">Each parent passes one trait: salt, bloom or fibre.</p>`;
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
            ${selCrop ? `<div class="chiprow">${chip('misc', 'drop', `water ${selCrop.water.join('–')}`)}${selCrop.light === 'shade' ? chip('misc', 'shade', 'shade') : chip('misc', 'sun', esc(selCrop.light))}${chip('misc', 'basket', `yield ${selCrop.yield}`)}</div>` : ''}
          </div>
        </div>
        <div class="seed-grid">${seedButtons}</div>
        <div class="notice">Plant: nearest empty square. Water: E or drag across the bed.</div>
      </section>
      <section class="journal-section">
        <h3>Water &amp; weather</h3>
        <div class="progress-list">
          <div class="progress-item"><span class="num">${pen('can')}</span><span>Can charge</span><small>${state.player.water} of 2</small></div>
          <div class="progress-item"><span class="num">${ci('building', 'cistern')}</span><span>Rain tank</span><small>${Math.floor(state.inventory.tank.charge)}/${state.inventory.tank.capacity} pours</small></div>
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
      <p>${esc(b.desc)}</p>
      <div class="plan-meta">${Object.entries(b.cost).map(([k, n]) => `<span class="ichip cost-chip">${ci('material', k)}<span>${n} ${esc(k)}</span></span>`).join('')}${b.loan ? '<span class="ichip">loaner</span>' : ''}</div>
      <div class="plan-foot"><span class="tag">${b.w} × ${b.d}</span><span class="tag ${unlocked ? '' : 'warn'}">${unlocked ? '' : lockMark()}phase ${b.phase}${unlocked ? '' : ' • locked'}</span></div>
    </button>`;
  }).join('');
  return `<div class="journal-grid">
    <div>
      <section class="journal-section">
        <h3>${esc(state.home.name)} <small>phase ${state.home.phase} • ${phaseNames[state.home.phase]}</small></h3>
        <div class="progress-list">
          ${checklist.map(([kind, id, label, done]) => `<div class="progress-item check-row ${done ? 'done' : ''}"><span class="num">${done ? pen('confirm') : ci(kind, id)}</span><span>${esc(label)}</span><small class="state-pill ${done ? 'on' : ''}">${done ? 'done' : 'open'}</small></div>`).join('')}
        </div>
      </section>
      <section class="journal-section">
        <h3>Placed buildings</h3>
        <div class="item-grid">${structureRows}</div>
      </section>
    </div>
    <div>
      <section class="journal-section">
        <h3>Building plans <small>0.625 m snap</small></h3>
        <div class="plan-grid">${planCards}</div>
      </section>
      <section class="journal-section">
        <div class="sketch-card">
          <span class="panel-kicker">THREE LOOKS</span>
          <h4>Three looks per plan</h4>
          <p>Same cost. Roof, supports and windows change.</p>
        </div>
      </section>
    </div>
  </div>`;
}

function renderRecipes(state) {
  return `<div class="notice">${contentIcon('tab', 'kitchen', 'ui-icon ci notice-ic')}<span>Meals restore hunger and one bonus. A newer meal replaces it.</span></div>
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
    return `<article class="field-card ${seen ? 'seen' : ''}">
      <div class="card-head">
        <span class="plan-art species-art">${seen ? ci('species', id) : contentIcon('mark', 'hidden', 'ui-icon ci art')}</span>
        <div class="card-head-copy"><span class="panel-kicker">${seen ? 'SEEN' : 'NOT YET MET'}</span><h4>${esc(s.name)}</h4></div>
      </div>
      <p>${esc(s.tell)}</p>
      <p><strong>Lives:</strong> ${esc(s.link)}</p>
      <div class="plan-meta"><span class="ichip">${ci('misc', 'eye')}<span>${esc(s.habitat)}</span></span></div>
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
      <p>${esc(q.steps.join(' → '))}</p>
      <span class="ichip">${ci('misc', 'spark')}<span>${esc(q.reward)}</span></span>
    </div>
  </div>`).join('');
  return `<div class="journal-section"><h3>Twelve neighbours</h3><div class="field-grid">${speciesCards}</div></div>
    <div class="journal-grid two-equal">
      <section class="journal-section"><h3>People</h3><div class="person-list">${people}</div></section>
      <section class="journal-section"><h3>Frontier expeditions</h3><div class="person-list">${optional}</div></section>
    </div>`;
}

function renderTickets(state) {
  const views = achievementViews(state, state.achievements.spoilers);
  const earned = views.filter((v) => v.earned).length;
  const catColors = { rust: '#b95a3f', jade: '#428c72', saffron: '#c7a32e', cobalt: '#4c65a0', copper: '#a85e45', night: '#3c426a' };
  return `<div class="ticket-progress">
      <div class="ticket-progress-copy"><span class="tile-art round">${ci('tab', 'tickets')}</span><div><span class="panel-kicker">${earned}/72 STAMPED</span><p class="field-note">18 secret tickets stay hidden until earned.</p></div></div>
      <label class="inline-check"><input type="checkbox" data-setting="spoilers" ${state.achievements.spoilers ? 'checked' : ''}> Reveal hidden names</label>
    </div>
    <div class="ticket-grid">${views.map((a) => `<article class="ticket ${a.earned ? 'earned' : ''} ${a.hidden && !a.earned ? 'mystery' : ''}">
      <span class="ticket-art">${a.earned ? ci('ticket', 'earned') : a.hidden ? contentIcon('mark', 'locked', 'ui-icon ci art') : ci('ticket', 'hidden')}</span>
      <span class="badge-cat" style="background:${catColors[a.category] || '#888'}"></span>
      <span class="ticket-num">${a.id}</span>
      <strong>${esc(a.earned ? a.name : a.displayName)}</strong>
      <small>${esc(a.earned ? a.criteria : (a.hidden ? 'Hidden until earned.' : a.criteria))}</small>
      ${a.earned ? `<span class="earned-stamp">${pen('confirm')} STAMPED</span>` : ''}
    </article>`).join('')}</div>`;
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
        <div class="route-list">${edit.slots.map((s) => `<div class="route-item"><strong>${String(Math.floor(s.start / 60)).padStart(2, '0')}:${String(s.start % 60).padStart(2, '0')}–${String(Math.floor(s.end / 60)).padStart(2, '0')}:${String(s.end % 60).padStart(2, '0')} • ${esc(s.title)}</strong>${esc(s.caption)}</div>`).join('')}</div>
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
  const toggleRow = (key, label, note, iconKind, iconId) => `<div class="setting-row">${rowIcon(iconKind, iconId)}<div><span class="setting-label">${label}</span><small>${note}</small></div><label class="toggle"><input data-setting="${key}" type="checkbox" ${s[key] ? 'checked' : ''}><span></span></label></div>`;
  return `
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('tab', 'guide')}</span>Reading &amp; senses</h3>
      <div class="setting-row">${rowIcon('misc', 'spark')}<div><label for="set-text">Text size</label><small>80–200%; panels reflow.</small></div><input id="set-text" data-setting="textScale" type="range" min="0.8" max="2" step="0.1" value="${s.textScale}"></div>
      ${toggleRow('showButtonLabels', 'Button labels', 'Names under the round buttons.', 'misc', 'hand')}
      ${toggleRow('highContrast', 'High contrast', 'Stronger outlines and solid panels.', 'misc', 'eye')}
      ${toggleRow('reducedMotion', 'Reduced motion', 'Softer camera moves.', 'tab', 'film')}
      ${toggleRow('reducedFlashes', 'Reduced flashes', 'Dims bright pulses.', 'misc', 'sun')}
      ${toggleRow('captions', 'Captions', 'Who or what makes a key sound.', 'misc', 'voice')}
      ${toggleRow('soundDescriptions', 'Sound descriptions', 'Sound notes in brackets.', 'misc', 'note')}
    </section>
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('misc', 'hand')}</span>Controls &amp; assistance</h3>
      <div class="setting-row">${rowIcon('misc', 'hand')}<div><label for="set-hand">Touch handedness</label><small>Swaps stick and buttons.</small></div><select id="set-hand" data-setting="handedness"><option value="right" ${s.handedness === 'right' ? 'selected' : ''}>Left stick / right actions</option><option value="left" ${s.handedness === 'left' ? 'selected' : ''}>Right stick / left actions</option></select></div>
      ${toggleRow('touchControls', 'Touch controls', 'Show on touch screens.', 'misc', 'hand')}
      ${toggleRow('holdToCharge', 'Hold to charge', 'Off: tap or toggle heavy actions.', 'misc', 'flame')}
      ${toggleRow('timingAssist', 'Timing assist', 'Wider safe windows.', 'misc', 'spark')}
      ${toggleRow('aimAssist', 'Aim assist', 'Snaps to valid targets.', 'thread', 'I')}
      ${toggleRow('warningAssist', 'Warning assist', 'Offers a wait-until-safe option.', 'misc', 'eye')}
      <div class="setting-row">${rowIcon('tab', 'settings')}<div><label for="set-quality">Art quality</label><small>Resolution, rain and shadows.</small></div><select id="set-quality" data-setting="quality"><option value="low" ${s.quality === 'low' ? 'selected' : ''}>Low</option><option value="medium" ${s.quality === 'medium' ? 'selected' : ''}>Medium</option><option value="high" ${s.quality === 'high' ? 'selected' : ''}>High</option><option value="ultra" ${s.quality === 'ultra' ? 'selected' : ''}>Ultra</option></select></div>
    </section>
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('misc', 'volume')}</span>Mix</h3>
      ${[['master', 'misc', 'volume'], ['music', 'misc', 'note'], ['effects', 'misc', 'spark'], ['ambience', 'misc', 'cloud'], ['voice', 'misc', 'voice']].map(([k, kind, ic]) => `<div class="setting-row">${rowIcon(kind, ic)}<div><label for="vol-${k}">${k[0].toUpperCase() + k.slice(1)} volume</label><small>${k === 'voice' ? 'Your local takes only; none included.' : 'Generated sound.'}</small></div><input id="vol-${k}" data-setting="volume.${k}" type="range" min="0" max="1" step="0.05" value="${s.volume[k]}"></div>`).join('')}
    </section>`;
}

export function renderTitleSettings(settings) {
  return {
    kicker: 'SETTINGS',
    title: 'Settings',
    tabs: '',
    content: `<div class="settings-grid">${settingsSections(settings || {})}</div>
      <p class="field-note" style="margin-top:14px">Saved on this device; shared by every journey.</p>`,
    footer: `<button class="btn btn-primary" data-panel-action="close">Back to title</button>`,
  };
}

export function renderSettings(state) {
  const s = state.settings;
  return `<div class="settings-grid">${settingsSections(s)}
    <section>
      <h3 class="panel-section-heading"><span class="h-ic">${ci('tab', 'tickets')}</span>Save &amp; session</h3>
      <p class="field-note">${esc(state.home.name)} • seed ${state.seed} • ${esc(MODES[state.mode].name)} • rev ${state.revision}</p>
      <div class="kbd-row"><span><kbd>WASD</kbd>move</span><span><kbd>Shift</kbd>sprint</span><span><kbd>E</kbd>use</span><span><kbd>Q</kbd>tools</span><span><kbd>C</kbd>inspect</span><span><kbd>Space</kbd>evade</span><span><kbd>J</kbd>journal</span><span><kbd>M</kbd>map</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="btn btn-small" data-panel-action="save-now">${pen('confirm')} Save now</button>
        <button class="btn btn-small" data-panel-action="export-save">Export journey JSON</button>
        <button class="btn btn-small" data-panel-action="import-save">Import journey</button>
        <button class="btn btn-small" data-panel-action="to-title">${contentIcon('tab', 'tickets', 'ui-icon ci btn-ic')}<span>Ticket desk</span></button>
      </div>
      <div class="notice">Saves live in this browser only. No account, no upload.</div>
    </section>
  </div>`;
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
    if (!open) return `<path d="${d}" fill="none" stroke="#8b8271" stroke-width="2.4" stroke-dasharray="0.1 5.4" stroke-linecap="round" opacity=".4" vector-effect="non-scaling-stroke"/>`;
    return `<path d="${d}" fill="none" stroke="#fff4dc" stroke-width="${hot ? 9.5 : 8}" stroke-linecap="round" opacity=".6" vector-effect="non-scaling-stroke"/>`
      + `<path d="${d}" fill="none" stroke="${hot ? '#a55a3b' : '#b07e58'}" stroke-width="${hot ? 7.5 : 6.5}" stroke-dasharray="1.25 5.2" vector-effect="non-scaling-stroke" opacity="${hot ? 0.72 : 0.6}"/>`
      + `<path d="${d}" fill="none" stroke="${hot ? '#6e3523' : '#7a4029'}" stroke-width="${hot ? 3 : 2.5}" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity="${hot ? 1 : 0.9}"/>`;
  }).join('');
  const nodes = REGION_ORDER.map((id) => {
    const r = REGIONS[id], p = MAP_POS[id];
    const isUnlocked = unlocked.has(id);
    const isSelected = selId === id;
    const isCurrent = s.player.region === id;
    const isVisited = visited.has(id) || isCurrent;
    const state = isCurrent ? 'current' : isUnlocked ? (isVisited ? 'visited' : 'open') : 'locked';
    const skin = {
      current: 'border:2px solid #ad563e;background:#fff1d5;box-shadow:0 0 0 5px rgba(173,86,62,.15), 6px 8px 0 rgba(122,74,46,.16);z-index:3;',
      visited: 'border:1.5px solid #9a6a4a;background:#fff8e8;box-shadow:5px 6px 0 rgba(122,74,46,.14);',
      open: 'border:1.5px solid #c9a35c;background:#fffbf1;box-shadow:5px 6px 0 rgba(160,130,70,.14);',
      locked: 'border:1.5px dashed rgba(120,104,86,.5);background:#efe4cd;box-shadow:none;opacity:.8;',
    }[state];
    const status = {
      current: '<small style="color:#a2513a;font-weight:700">You are here</small>',
      visited: '<small style="color:#36776b;font-weight:700">visited</small>',
      open: '<small style="color:#8a6a2c;font-weight:700">open</small>',
      locked: '<small style="color:#8d8474">locked</small>',
    }[state];
    const ink = state === 'locked' ? '#6c665a' : '#2a3448';
    const picked = isSelected && state !== 'current' ? `border:2px solid #ad563e;box-shadow:0 0 0 4px rgba(173,86,62,.14), 5px 6px 0 rgba(122,74,46,.16);z-index:2;${state === 'locked' ? 'background:#f4e8d1;opacity:.92;' : ''}` : '';
    return `<button class="map-node ${isSelected ? 'current' : ''} ${isUnlocked ? '' : 'locked'}" style="left:${p[0]}%;top:${p[1]}%;padding:6px 13px 6px 7px;border-radius:12px 18px 12px 18px;gap:8px;width:max-content;max-width:100%;color:${ink};${skin}${picked}" data-map-region="${id}" aria-pressed="${isSelected}">
      <span class="map-node-icon" style="width:34px;height:34px;${state === 'locked' ? '' : 'background:radial-gradient(circle at 34% 26%, #fffaf0 0%, #f6e6c4 58%, #e6c98f 100%);border:1.5px solid rgba(140,96,54,.35);'}">${isUnlocked ? ci('region', id) : contentIcon('mark', 'locked', 'ui-icon ci')}</span>
      <span class="map-node-copy"><strong style="color:${ink}">${esc(r.name)}</strong>${status}</span>
    </button>`;
  }).join('');
  const leads = activeLeads(s).filter((l) => l.scene?.region === selId && !l.complete);
  const leadHtml = leads.map((l) => `<div class="lead-mini">
      <span class="lead-thread-mark small" style="background:${l.color}">${contentIcon('thread', l.thread.id, 'ui-icon ci', { mono: true })}</span>
      <div><strong>${l.scene.id} • ${esc(l.scene.title)}</strong><span>${esc(l.scene.hint)}</span>${!l.ready ? `<small>${esc(l.reason)}</small>` : ''}</div>
    </div>`).join('') || '<div class="route-item">No active lead here.</div>';
  const canGo = unlocked.has(selId) && s.player.region !== selId;
  const isHere = s.player.region === selId;
  const travelStyle = isHere
    ? 'width:100%;background:#f2e5cb;color:#6a4d35;border:1.5px dashed #b08a5c;box-shadow:none;transform:rotate(-1.1deg);cursor:default;opacity:1;'
    : 'width:100%;';
  const travelLabel = isHere ? `${contentIcon('misc', 'flag', 'ui-icon ci btn-ic')} You are here` : canGo ? `${pen('travel')} Travel to ${esc(sel.name)}` : 'Route not open yet';
  // Painted map layer: soft land washes, a hill line along the north edge,
  // the sea along the south edge, bowed rail arcs with tie marks and a frame.
  const mapSvg = `<svg style="pointer-events:none" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><filter id="atlas-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.8"/></filter></defs>
        <g filter="url(#atlas-soft)">
          <ellipse cx="22" cy="19" rx="21" ry="13" fill="#b7a3d8" opacity=".30"/>
          <ellipse cx="13" cy="46" rx="15" ry="12" fill="#8fb9a4" opacity=".28"/>
          <ellipse cx="70" cy="19" rx="18" ry="10" fill="#e2b35c" opacity=".28"/>
          <ellipse cx="86" cy="40" rx="13" ry="12" fill="#e3a992" opacity=".26"/>
          <ellipse cx="66" cy="74" rx="17" ry="11" fill="#a98bd2" opacity=".26"/>
          <ellipse cx="86" cy="86" rx="16" ry="10" fill="#7fb9c4" opacity=".32"/>
          <ellipse cx="21" cy="70" rx="15" ry="12" fill="#7fa9c9" opacity=".28"/>
        </g>
        <path d="M0 6.5 C6 1.4 12 6.2 18 3 C24 0.2 30 5.2 37 2.4 C44 -0.2 50 5.4 57 3 C64 0.8 70 5.2 77 2.6 C84 0.2 91 4.6 100 2.2 L100 0 L0 0 Z" fill="#8d8a68" opacity=".26"/>
        <path d="M0 93 C10 89 18 95 28 92 C38 89 46 95 56 92 C66 89 74 95 84 92 C92 90 96 93 100 91 L100 100 L0 100 Z" fill="#8fc3c9" opacity=".34"/>
        <path d="M6 95.3 q3 -1.7 6 0 t6 0 t6 0 M60 96.6 q3 -1.6 6 0 t6 0 t6 0 M30 97.6 q3 -1.4 6 0 t6 0" fill="none" stroke="#5f939b" stroke-width="1.3" stroke-linecap="round" opacity=".5" vector-effect="non-scaling-stroke"/>
        <rect x="1.5" y="1.5" width="97" height="97" rx="2" fill="none" stroke="#9a6a4a" stroke-width="1.6" opacity=".42" vector-effect="non-scaling-stroke"/>
        <rect x="3" y="3" width="94" height="94" rx="1.4" fill="none" stroke="#9a6a4a" stroke-width="1" stroke-dasharray="1.6 3.4" opacity=".28" vector-effect="non-scaling-stroke"/>
        <g fill="#9a6a4a" opacity=".6"><circle cx="5.2" cy="5.2" r=".55"/><circle cx="94.8" cy="5.2" r=".55"/><circle cx="5.2" cy="94.8" r=".55"/><circle cx="94.8" cy="94.8" r=".55"/></g>
        ${routes}
      </svg>`;
  const bannerSvg = `<svg style="position:absolute;inset:auto;left:50%;top:2.6%;width:32%;height:9.4%;transform:translateX(-50%);overflow:visible;pointer-events:none" viewBox="0 0 420 92" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <path d="M34 24 L6 10 v72 l28 -14 z" fill="#e6b565" stroke="#8f5a3a" stroke-width="3" stroke-linejoin="round"/>
        <path d="M386 24 L414 10 v72 l-28 -14 z" fill="#e6b565" stroke="#8f5a3a" stroke-width="3" stroke-linejoin="round"/>
        <path d="M24 20 H396 V72 H24 Z" fill="#fbf0d8" stroke="#8f5a3a" stroke-width="3.4" stroke-linejoin="round"/>
        <path d="M32 27 H388 V65 H32 Z" fill="none" stroke="#c09056" stroke-width="1.6" stroke-dasharray="6 5"/>
        <text x="210" y="54" text-anchor="middle" font-size="27" font-weight="700" letter-spacing="3.5" fill="#6b3f2b">THE VALLEY LINE</text>
      </svg>`;
  const compassSvg = `<svg style="position:absolute;inset:auto;left:3%;top:76%;width:11%;height:18%;overflow:visible;pointer-events:none;opacity:.8" viewBox="0 0 80 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle cx="40" cy="52" r="30" fill="#fbf1da" fill-opacity=".7" stroke="#9a6a4a" stroke-width="2.2"/>
        <circle cx="40" cy="52" r="24" fill="none" stroke="#c09056" stroke-width="1" stroke-dasharray="3 3"/>
        <path d="M40 16 L47 52 L40 88 L33 52 Z" fill="#b5654a" stroke="#7f4a33" stroke-width="1.4"/>
        <path d="M40 16 L44 50 L40 52 L36 50 Z" fill="#7f4a33"/>
        <path d="M8 52 L40 45 L72 52 L40 59 Z" fill="#e9c987" stroke="#7f4a33" stroke-width="1.4"/>
        <text x="40" y="12" text-anchor="middle" font-size="12" font-weight="700" fill="#6b3f2b">N</text>
      </svg>`;
  return {
    kicker: 'RAILWAY ATLAS',
    title: 'Travel',
    tabs: '',
    content: `<div class="map-layout">
      <div class="map-board" aria-label="Map of the regions" style="background:radial-gradient(circle at 24% 26%, rgba(255,250,236,.9), transparent 46%), radial-gradient(circle at 78% 72%, rgba(255,246,226,.7), transparent 50%), repeating-linear-gradient(0deg, rgba(120,90,60,.05) 0 1px, transparent 1px 4px), linear-gradient(160deg, #f7ecd3 0%, #f1e2c2 60%, #ecdab6 100%); box-shadow:inset 0 0 38px rgba(120,84,44,.14), 0 8px 22px rgba(79,54,32,.12)">
        ${mapSvg}${bannerSvg}${compassSvg}
        ${nodes}
      </div>
      <aside class="map-detail" style="display:flex;flex-direction:column;gap:12px;min-width:0">
        <div class="map-detail-head" style="align-items:center;gap:14px;margin-bottom:0">
          <span class="map-emblem" style="width:72px;height:72px;flex:0 0 auto;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle at 34% 26%, #fffaf0 0%, #f4e2bd 56%, #e2c389 100%);border:2px solid #c79a5e;box-shadow:0 4px 10px rgba(79,54,32,.16), inset 0 0 0 4px rgba(255,255,255,.5)">${ci('region', selId)}</span>
          <div style="min-width:0">
            <span class="map-tag" style="display:inline-block;background:rgba(173,86,62,.12);border:1px solid rgba(173,86,62,.3);border-radius:99px;padding:2px 10px;font-size:.6rem">${sel.chapter === 'frontier' ? 'Frontier' : `Chapter ${sel.chapter}`}</span>
            <h3 style="margin:5px 0 0">${esc(sel.name)}</h3>
          </div>
        </div>
        <p style="margin:0;font-size:.86rem;line-height:1.45;color:#5c564c"><strong style="color:#3a3227">${esc(sel.tagline)}.</strong></p>
        <div style="display:flex;align-items:center;gap:7px">
          ${sel.palette.map((c) => `<i style="display:block;width:19px;height:19px;border-radius:50%;background:${c};box-shadow:inset 0 0 0 2px rgba(255,255,255,.55), 0 1px 3px rgba(60,40,20,.25)"></i>`).join('')}
          <span style="margin-left:6px;font-size:.6rem;letter-spacing:.07em;text-transform:uppercase;color:#8a7a66;font-weight:800">${sel.chapter === 'frontier' ? '' : `${sel.dayMinutes} min day`}</span>
        </div>
        <div class="sketch-card" style="position:relative;padding:15px 14px 12px;border-radius:6px 16px 6px 16px;background:#fffaf0;border:1px solid rgba(120,86,52,.24);box-shadow:0 4px 12px rgba(79,54,32,.08)">
          <span style="position:absolute;top:-8px;left:16px;width:48px;height:14px;background:rgba(226,172,82,.5);transform:rotate(-4deg);border-radius:2px;box-shadow:0 1px 2px rgba(60,40,20,.15)"></span>
          <span class="panel-kicker">Leads here</span>
          <div class="lead-mini-list" style="margin-top:6px">${leadHtml}</div>
        </div>
        ${unlocked.has(selId) ? '' : `<div class="notice" style="margin:0">${lockMark()} Route not open yet.</div>`}
        <button class="btn btn-primary" data-travel-go="${selId}" ${canGo ? '' : 'disabled'} style="${travelStyle}">${travelLabel}</button>
      </aside>
    </div>`,
    footer: `<span class="fact-stamp">${s.world.unlocked.length} ${s.world.unlocked.length === 1 ? 'route' : 'routes'} open • ${s.world.visited.length} visited</span>${app.mapParent === 'journal'
      ? `<button class="btn btn-small" data-qa="back" data-panel-action="map-back">Back</button>`
      : `<button class="btn btn-small" data-qa="back" data-panel-action="close">Close</button>`}`,
  };
}

export function renderWheel(app, previewTool) {
  const s = app.state;
  const preview = previewTool || s.tools.selected;
  const owned = new Set(s.tools.owned);
  const pos = [[50, 9], [86, 31], [86, 69], [50, 91], [14, 69], [14, 31]];
  const tools = TOOLS.map((tool, i) => `<button class="wheel-tool ${preview === tool.id ? 'previewed' : ''} ${owned.has(tool.id) ? '' : 'locked'}" ${['pick', 'can'].includes(tool.id) ? `data-qa="${tool.id}"` : ''} style="left:${pos[i][0]}%;top:${pos[i][1]}%" data-wheel-tool="${tool.id}">
    <span class="wheel-icon">${icon(TOOL_ICON[tool.id] || 'spark')}</span><small>${esc(TOOL_SHORT[tool.id] || tool.name)}</small>
  </button>`).join('');
  const selected = TOOLS.find((t) => t.id === preview) || TOOLS[0];
  return {
    kicker: 'TOOLS',
    title: 'Tool wheel',
    tabs: '',
    content: `<div class="wheel-stage">
      <div class="tool-wheel">
        ${tools}
        <button class="wheel-center" data-wheel-equip="${preview}">
          <span class="wheel-center-copy">${icon(TOOL_ICON[selected.id] || 'spark', 'ui-icon wheel-center-icon')}<strong>${esc(selected.name)}</strong><small>${owned.has(preview) ? 'Tap to equip' : 'Not in the kit yet'}</small></span>
        </button>
      </div>
      <p class="wheel-help">${esc(selected.desc)} ${preview === s.tools.selected ? 'Equipped.' : 'Preview only.'}</p>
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
      <h4>${esc(b.name)}</h4><p>${esc(b.desc)}</p>
      <div class="plan-meta">${Object.entries(b.cost).map(([k, n]) => `<span class="ichip cost-chip">${ci('material', k)}<span>${n} ${esc(k)}</span></span>`).join('')}${b.loan ? '<span class="ichip">loaner</span>' : ''}</div>
      <div class="plan-foot"><span class="tag">${b.w} × ${b.d}</span><span class="tag ${locked ? 'warn' : ''}">${locked ? lockMark() : ''}phase ${b.phase}</span></div>
    </button>`;
  }).join('');
  const chosen = selectedPlan ? BUILDINGS[selectedPlan] : null;
  return {
    kicker: `BUILD • PHASE ${s.home.phase}`,
    title: chosen ? `Place ${chosen.name}` : 'Choose a plan',
    tabs: '',
    content: `<div class="notice">${ci('tab', 'home', 'ui-icon ci notice-ic')}<span>Time pauses. Snap 0.625 m. Each door needs a clear square and a dry route. Cancel refunds once.</span></div>
      <div class="plan-grid">${cards}</div>
      ${chosen ? `<div class="sketch-card chosen-plan-card" style="margin-top:18px">
        <span class="plan-art chosen-art">${ci('building', selectedPlan)}</span>
        <div>
          <span class="panel-kicker">${buildMode ? 'GHOST READY' : 'PLAN SELECTED'}</span>
          <h4>${esc(chosen.name)}</h4><p>${esc(chosen.desc)} ${buildMode ? 'Pointer or arrows to move. R rotates. E places.' : 'Select to preview.'}</p>
          <div class="plan-meta">${Object.entries(chosen.cost).map(([k, n]) => `<span class="ichip cost-chip">${ci('material', k)}<span>${n} ${esc(k)}</span></span>`).join('')}</div>
        </div>
      </div>` : ''}`,
    footer: buildMode
      ? `<span class="fact-stamp">Position ${buildMode.x.toFixed(3)}, ${buildMode.z.toFixed(3)} • rotation ${Math.round(buildMode.rotation * 180 / Math.PI)}°</span>
         <div style="display:flex;gap:8px"><button class="btn btn-small" data-build-action="rotate">Rotate R</button><button class="btn btn-small" data-build-action="cancel">Cancel</button><button class="btn btn-primary" data-build-action="place">${pen('confirm')} Place</button></div>`
      : chosen
        ? `<button class="btn btn-small" data-panel-action="close">Cancel</button><button class="btn btn-primary" data-build-action="begin" data-plan="${selectedPlan}">Show footprint</button>`
        : `<span class="fact-stamp">${available.length} plans open • ${s.home.phase < 3 ? 'terraces at phase 3' : 'three terraces open'}</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
  };
}

export function renderNewJourney(app) {
  const choice = app.newJourneyDraft || { mode: 'wanderer', seed: String(612 + Math.floor(Date.now() % 1000)), slot: `slot-${Date.now().toString(36)}`, custom: {} };
  const advanced = Boolean(app.newJourneyAdvancedOpen);
  const modes = Object.entries(MODES).map(([id, m]) => `<button class="mode-card ${choice.mode === id ? 'selected' : ''} ${id === 'oneWay' ? 'oneway' : ''}" data-new-mode="${id}">
    <div class="mode-head"><span class="mode-art">${ci('ticket', id)}</span><h4>${esc(m.name)}</h4><span class="mode-factor">${id === 'oneWay' ? 'IRREVERSIBLE' : id === 'hearth' ? 'PATIENT' : id === 'wild' ? 'BOLDER' : id === 'custom' ? 'TUNABLE' : 'INTENDED'}</span></div>
    <p>${esc(m.blurb)}</p>
  </button>`).join('');
  const oneWayNotice = choice.mode === 'oneWay'
    ? `<div class="notice"><strong>One life.</strong> A fatal defeat ends this journey for good. Other journeys are untouched.</div>
       <label class="inline-check"><input id="oneway-confirm" type="checkbox"> I understand: one death ends this journey.</label>`
    : '';
  const custom = choice.mode === 'custom' ? `<div class="form-row">
      <div class="form-field"><label>Aggression 0–1.7</label><input type="range" min="0" max="1.7" step="0.05" value="${choice.custom.aggression ?? 1}" data-new-custom="aggression"></div>
      <div class="form-field"><label>Damage 0–1.8</label><input type="range" min="0" max="1.8" step="0.05" value="${choice.custom.damage ?? 1}" data-new-custom="damage"></div>
      <div class="form-field"><label>Drops 0.7–2</label><input type="range" min="0.7" max="2" step="0.05" value="${choice.custom.drops ?? 1}" data-new-custom="drops"></div>
      <div class="form-field"><label>Hunger 0–1.6</label><input type="range" min="0" max="1.6" step="0.05" value="${choice.custom.hunger ?? 1}" data-new-custom="hunger"></div>
      <div class="form-field"><label>Day speed 0.5–1.6</label><input type="range" min="0.5" max="1.6" step="0.05" value="${choice.custom.daySpeed ?? 1}" data-new-custom="daySpeed"></div>
      <div class="form-field"><label>Common loss 0–40%</label><input type="range" min="0" max="0.4" step="0.02" value="${choice.custom.loss ?? 0.2}" data-new-custom="loss"></div>
    </div>` : '';
  const advancedBlock = advanced ? `<div class="advanced-options" id="new-advanced">
      <div class="form-row">
        <div class="form-field"><label for="new-seed">World seed <small style="font-weight:400;text-transform:none">optional</small></label><input id="new-seed" type="text" value="${esc(choice.seed)}" autocomplete="off" maxlength="64"></div>
        <div class="form-field"><label for="new-slot">Local slot name</label><input id="new-slot" type="text" value="${esc(choice.slot)}" maxlength="48"></div>
      </div>
      ${custom}
    </div>` : '';
  return {
    kicker: 'NEW JOURNEY',
    title: 'Choose a ticket',
    tabs: '',
    content: `<div class="notice">${ci('tab', 'tickets', 'ui-icon ci notice-ic')}<span>A new local journey. Saves overwrite only after you confirm.</span></div>
      <div class="mode-grid">${modes}</div>
      ${oneWayNotice}
      <button class="btn btn-small advanced-toggle" data-panel-action="toggle-advanced" aria-expanded="${advanced}">${advanced ? 'Hide advanced options' : 'Advanced options'}</button>
      ${advancedBlock}
      <p class="field-note">Comfort options live in Settings.</p>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Back</button><button class="btn btn-primary" data-new-start>Punch this ticket</button>`,
  };
}

export function renderMemorials(app) {
  const memorials = (app.slots || []).filter((s) => s.status === 'memorial');
  return {
    kicker: 'MEMORIALS',
    title: 'Memorial tickets',
    tabs: '',
    content: memorials.length ? `<div class="person-list">${memorials.map((m) => `<div class="person-card"><span class="tile-art">${ci('ticket', 'oneWay')}</span><div class="tile-copy"><strong>${esc(m.name)} <small>${esc(MODES[m.mode]?.name || m.mode)}</small></strong><p>Day ${m.day} • seed ${m.seed} • revision ${m.revision}</p><small class="muted-note">Frozen world. Rewatch its film; it cannot resume.</small></div></div>`).join('')}</div>` : `<div class="empty-state"><span class="empty-art">${ci('ticket', 'oneWay')}</span><strong>No memorial tickets</strong><p>Only a One-Way journey that ends fatally leaves one here.</p></div>`,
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
    content: `<div class="notice">${c.invitation.ready ? 'The five threads meet here.' : esc(c.invitation.reason)} ${c.pending.length ? `First finish: ${esc(c.pending.join('; '))}.` : ''}</div>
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
  return 'Test the service and water policy.';
}

export function renderCreditPanel(state, draftMode = state.film.credit.mode, draftText = state.film.credit.text) {
  const c = state.film.credit;
  const mode = draftMode === 'named' ? 'named' : 'anonymous';
  const text = draftText ?? c.text;
  return {
    kicker: 'FILM ROOM • CREDIT',
    title: 'Film credit',
    tabs: '',
    content: `<div class="notice">${ci('tab', 'film', 'ui-icon ci notice-ic')}<span>Changing the credit rebuilds the edit. Exported files stay as they are.</span></div>
      <div class="mode-grid">
        <button class="mode-card ${mode === 'anonymous' ? 'selected' : ''}" data-credit-mode="anonymous"><div class="mode-head"><span class="mode-art">${contentIcon('mark', 'hidden', 'ui-icon ci art')}</span><h4>Anonymously</h4></div><p>Uses “An anonymous expedition.” No name leaves this device.</p></button>
        <button class="mode-card ${mode === 'named' ? 'selected' : ''}" data-credit-mode="named"><div class="mode-head"><span class="mode-art">${ci('person', '_')}</span><h4>My name or handle</h4></div><p>Uses “An expedition by …”. Stored locally only.</p></button>
      </div>
      <div class="form-field" style="margin-top:15px"><label for="credit-text">Local display credit <small style="text-transform:none;font-weight:400">optional • up to 32 characters in the film</small></label><input id="credit-text" type="text" maxlength="64" value="${esc(text)}" ${mode !== 'named' ? 'disabled' : ''}></div>`,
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
        <div class="tuner-field"><label for="bench-mode"><span class="lbl-ic">${ci('material', 'rope')}</span>Second contact</label><select id="bench-mode"><option value="cord">A snagged trip cord</option><option value="pendulum">A longer pendulum weight arm</option><option value="ilex">Ilex, asked to wait</option></select><small>All three time the same way.</small></div>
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
    content: `<div class="notice">${ci('building', 'signal_house', 'ui-icon ci notice-ic')}<span>A thumb latch outside, none inside. What happens to the old uniform?</span></div>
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
    content: `<div class="notice">${ci('building', 'guest_loft', 'ui-icon ci notice-ic')}<span>A dry bench is a place to return to. Name it.</span></div>
      <div class="tuner-grid"><div class="tuner-field"><label for="shelter-name-input"><span class="lbl-ic">${ci('misc', 'flag')}</span>Name for the shelter</label>
      <input id="shelter-name-input" type="text" maxlength="40" value="${esc(current)}" placeholder="The Last Platform" autocomplete="off"><small>Up to 40 characters.</small></div></div>`,
    footer: `<button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="shelter-submit">${pen('confirm')} Stamp the name</button>`,
  };
}

export function renderTunerPanel() {
  return {
    kicker: 'IV2 • A BETTER SPRING',
    title: 'Tune the dark interval',
    tabs: '',
    content: `<div class="notice">${ci('crop', 'last_bell', 'ui-icon ci notice-ic')}<span>Set warmth, water, darkness and pitch. Running skips 24 game hours.</span></div>
      <div class="tuner-grid">
        <div class="tuner-field"><label for="tuner-damper"><span class="lbl-ic">${ci('misc', 'flame')}</span>Ceramic damper</label><select id="tuner-damper"><option value="cold">Cold edge</option><option value="ceramic-mid" selected>Middle warmth mark</option><option value="hot">Overheated lip</option></select><small>Avoid both extremes.</small></div>
        <div class="tuner-field"><label><span class="lbl-ic">${ci('misc', 'drop')}</span>Water circuit</label><label class="inline-check"><input id="tuner-filtered" type="checkbox" checked> Add the single filtered fill and keep the loan pump circling</label><small>Brackish overflow would raise salt at the roots.</small></div>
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
    ['sky', 'misc', 'cloud', 'Lift the sky', 'High basin holds peak storms; orchard and archive keep water, low pools clear.'],
    ['stairs', 'building', 'raised_bridge', 'Give back the stairs', 'Lower Ward floods; homes move up; herd passes dry.'],
    ['rain', 'misc', 'drop', 'Follow the rain', 'Reservoirs follow the fronts; routes shift.'],
  ];
  return {
    kicker: 'WEATHER ENGINE • WATER MODEL',
    title: 'Water model',
    tabs: '',
    content: `<div class="notice">${ci('misc', 'drop', 'ui-icon ci notice-ic')}<span>Fed by the real garden tank. Everyone stays alive; the railway choice is separate.</span></div>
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
      <p class="field-note">${phase === 1 ? 'Stamp three pads, then ask Oru to repeat.' : 'Tap three pads to copy your gaps.'}</p>`,
    footer: phase === 1
      ? `<button class="btn btn-small" data-special="oru-even">Use three even pulses</button><button class="btn btn-small" data-panel-action="close">Close</button><button class="btn btn-primary" data-special="oru-ask" ${app.pulseTaps?.length >= 3 ? '' : 'disabled'}>Ask Oru to repeat</button>`
      : `<button class="btn btn-small" data-special="oru-reset">Try a new pattern</button><button class="btn btn-primary" data-special="oru-confirm" ${app.pulseTaps?.length >= 3 ? '' : 'disabled'}>Repeat this pattern</button>`,
  };
}

export function renderPausePanel(state) {
  const goal = openingGoal(state);
  const hint = goal ? { title: goal.title, text: goal.hint } : onboardingHint(state);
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
        <p class="field-note">${formatClock(state.calendar.minute)} • day ${state.calendar.day} • ${esc(state.home.name)} • ${esc(weatherAt(state).name)}</p>
        <div class="stamp-row"><span class="ichip">${ci('misc', 'spark')}<span>${state.calendar.activeSeconds.toFixed(1)} active s</span></span><span class="ichip">${ci('tab', 'tickets')}<span>rev ${state.revision}</span></span><span class="ichip">${ci('ticket', state.mode)}<span>${esc(MODES[state.mode].name)}</span></span></div>
        ${next ? `<div class="sketch-card next-step-card" style="margin-top:14px"><span class="panel-kicker">${ci('misc', 'spark', 'ui-icon ci kicker-ic')} NEXT</span><h4>${esc(next.title)}</h4><p>${esc(next.text)}</p></div>` : ''}
      </section>
      <section class="journal-section">
        <h3><span class="h-ic">${pen('inspect')}</span>Keys &amp; touch</h3>
        <div class="kbd-row"><span><kbd>WASD</kbd>move</span><span><kbd>Shift</kbd>sprint</span><span><kbd>E</kbd>use</span><span><kbd>Q</kbd>tools</span><span><kbd>C</kbd>inspect</span><span><kbd>Space</kbd>evade</span><span><kbd>J</kbd>journal</span><span><kbd>M</kbd>map</span><span><kbd>Esc</kbd>pause</span></div>
        <p class="field-note" style="margin-top:10px">Click the ground to walk; Shift to sprint; click a glowing thing to use it. Touch: drag the ring.</p>
        <p class="field-note">Menus pause time.</p>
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
    content = `<div class="notice">${ci('crop', 'pocket_bean', 'ui-icon ci notice-ic')}<span>Packets restock at dawn. The Last Bell is never sold.</span></div>
      <div class="plan-grid">${Object.entries(CROPS).filter(([id, c]) => id !== 'last_bell' && !c.story).map(([id, c]) => {
        const price = Math.max(1, Math.ceil(c.seedPrice || 2));
        const owned = s.inventory.seeds[id] || 0;
        return `<article class="plan-card plan-art-card">
          <span class="plan-art">${ci('crop', id)}</span>
          <span class="panel-kicker">${c.family.toUpperCase()} • ${c.targetHours} GAME HOURS</span>
          <h4>${esc(c.name)}</h4><p>${esc(c.look)}</p>
          <div class="plan-meta"><span class="ichip">${ci('misc', 'drop')}<span>water ${c.water.join('–')}</span></span><span class="ichip">${ci('misc', c.light === 'shade' ? 'shade' : 'sun')}<span>${esc(c.light)}</span></span><span class="ichip">${ci('misc', 'basket')}<span>yield ${c.yield}</span></span><span class="ichip">${ci('misc', 'coin')}<span>sell ${c.price}</span></span></div>
          <div class="shop-row"><strong>${ci('misc', 'coin')}<span>${price} washers</span></strong>${owned ? `<span class="count-badge" title="packets">${owned}</span>` : ''}</div>
          <button class="btn btn-small" data-shop-buy-seed="${id}">${ci('misc', 'coin', 'ui-icon ci btn-ic')}<span>Buy one packet</span></button>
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
    content = `<div class="notice">${ci('misc', 'coin', 'ui-icon ci notice-ic')}<span>Prices vary by local need. Story crops are not sold.</span></div>
      <div class="person-list">${items.length ? items.map(([id, n]) => `<div class="person-card sell-row"><span class="tile-art">${ci('crop', id)}</span><div class="tile-copy"><strong>${esc(CROPS[id]?.name || id)} <span class="count-badge">×${n}</span></strong><small>base price ${CROPS[id]?.price || 1} washers</small></div><button class="btn btn-small" data-shop-sell="${id}">${ci('misc', 'coin', 'ui-icon ci btn-ic')}<span>Sell one</span></button></div>`).join('') : '<div class="empty-item">Dry storage is empty.</div>'}</div>`;
  } else {
    content = `<div class="notice">${ci('misc', 'hand', 'ui-icon ci notice-ic')}<span>No fast tapping, no fees. Broke? The library lends a bean.</span></div>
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
        <p class="field-note" style="margin-top:10px">Seed ${s.seed} • v${cell.version}. Returning is always free.</p>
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
      ${story.id === 'unnamed_fruit' && !done ? `<input id="small-nickname" type="text" maxlength="30" placeholder="Local nickname" style="width:100%;min-height:40px;margin-top:8px;border:1px solid #927255;background:#fff9e9;padding:7px;border-radius:4px 10px 4px 10px">` : ''}
    </article>`;
  }).join('');
  return {
    kicker: `SMALL DETOURS • ${s.smallStories.done.length}/8 DONE`,
    title: 'Small detours',
    tabs: '',
    content: `<div class="notice">${ci('misc', 'spark', 'ui-icon ci notice-ic')}<span>Optional side moments. Eight per seed.</span></div><div class="plan-grid">${cards}</div>`,
    footer: `<span class="fact-stamp">Nickname (journal only): ${esc(s.smallStories.nicknames.at(-1)?.name || 'none yet')}</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
  };
}
