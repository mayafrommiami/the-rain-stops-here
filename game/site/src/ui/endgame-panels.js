// The Last Evening panel: the summit checklist plus the Company, the corner
// lanterns, the words the flag will carry and (afterwards) the morning rounds.
// Replaces renderSummitPanel for the `summit_open` special panel.
import { EVENING_WORDS, eveningSummaryLines } from '../content/endgame.js';
import { eveningStatus } from '../sim/evening.js';
import { summitChecklist } from '../sim/story.js';

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function clearanceText(state) {
  const s = state.engine;
  if (s.inspectionClear === true) return 'Route passes. Retest if you change it.';
  if (s.inspectionClear === false) return 'Route blocked. Repair the span, gate or ferry.';
  return 'Test this service and water choice against the high water.';
}

function companyBlock(state, st) {
  const rows = st.guests.map((g) => {
    const lantern = g.lit
      ? `<span class="lantern-dot is-lit" style="--lc:${g.color}" title="lantern lit" aria-hidden="true"></span>`
      : '<span class="lantern-dot is-dark" title="lantern dark" aria-hidden="true"></span>';
    const status = st.after
      ? (st.morning.find((m) => m.id === g.id)?.done ? 'Visited.' : 'Morning visit open.')
      : g.came ? (g.lit ? 'Here, lit' : 'Here, dark') : 'Away';
    return `<div class="route-item company-row">${lantern}<div><strong>${esc(g.name)} • ${esc(g.role)}</strong><span class="company-state">${esc(status)}</span></div></div>`;
  }).join('');

  if (st.after) {
    const rounds = st.morning.map((m) => `<div class="progress-item ${m.done ? 'done' : ''}"><span class="num">${m.done ? '✓' : '·'}</span><span>${esc(m.name)}</span><small>${m.done ? 'walked' : 'open'}</small></div>`).join('');
    const s = eveningSummaryLines(state);
    return `<section class="journal-section">
      <h3>The morning after <small>${st.morningCount}/${st.morningTotal} rounds</small></h3>
      <p class="field-note">${esc(s.eveningLine)}</p>
      <div class="progress-list">${rounds}</div>
    </section>`;
  }

  const words = EVENING_WORDS.map((w) => `<button class="seed-btn ${st.words === w.id ? 'selected' : ''}" data-summit="words:${w.id}" ${st.begun ? '' : 'disabled'}><strong>${esc(w.label)}</strong>${st.words === w.id ? 'Chosen' : ''}</button>`).join('');
  return `<section class="journal-section">
    <h3>The Company <small>${st.guestCount}/${st.guestTotal} guests • ${st.lanternCount}/4 lanterns</small></h3>
    <div class="route-list">${rows}</div>
    ${st.begun
      ? `<div class="seed-grid" style="margin-top:8px">
          <button class="seed-btn" data-summit="gaze"><strong>Look at who came</strong></button>
          <button class="seed-btn" data-summit="lanterns" ${st.canLight ? '' : 'disabled'}><strong>Light the lanterns</strong>${st.canLight ? '' : 'None left'}</button>
          <button class="seed-btn ${st.teaShared ? 'selected' : ''}" data-summit="tea" ${st.canTea ? '' : 'disabled'}><strong>Share tea</strong>${st.teaShared ? 'Done' : st.canTea ? '' : 'Needs Sallow and caddy'}</button>
        </div>
        <p class="field-note" style="margin-top:8px">What the flag will say</p>
        <div class="seed-grid">${words}</div>`
      : `<p class="field-note" style="margin-top:6px">Guests are optional. Find them with Inspect (C).</p>`}
  </section>`;
}

export function renderLastEveningPanel(app) {
  const s = app.state;
  const c = summitChecklist(s);
  const st = eveningStatus(s);
  const clearance = s.engine.service ? clearanceText(s) : 'Choose a service first.';
  const witnessOptions = [
    `<button class="seed-btn ${s.engine.witness === 'none' ? 'selected' : ''}" data-summit="witness:none"><strong>No far witness</strong></button>`,
    `<button class="seed-btn ${s.engine.witness === 'oru' ? 'selected' : ''}" data-summit="witness:oru"><strong>Oru</strong>Needs practice</button>`,
    `<button class="seed-btn ${s.engine.witness === 'graduate' ? 'selected' : ''}" data-summit="witness:graduate"><strong>Far inspector</strong>Needs two graduates</button>`,
  ].join('');
  const serviceOptions = [
    ['elevated', 'Elevated service', 'Permanent raised span.'],
    ['seasonal', 'Seasonal service', 'Gate in a clear interval.'],
    ['ferry', 'Ferry only', 'No train; ferry runs.'],
  ].map(([id, n, d]) => `<button class="seed-btn ${s.engine.service === id ? 'selected' : ''}" data-summit="service:${id}"><strong>${n}</strong>${d}</button>`).join('');
  const waterOptions = [
    ['sky', 'Lift the sky', 'Basin holds storms.'],
    ['stairs', 'Give back the stairs', 'Lower Ward floods.'],
    ['rain', 'Follow the rain', 'Reservoirs follow rain.'],
  ].map(([id, n, d]) => `<button class="seed-btn ${s.engine.waterPolicy === id ? 'selected' : ''}" data-summit="water:${id}"><strong>${n}</strong>${d}</button>`).join('');

  const checklistRows = [
    ['Invitation', c.invitation.ready],
    ['II5 right of entry', !c.pending.some((p) => p.startsWith('II5'))],
    ['III5 migration report', !c.pending.some((p) => p.startsWith('III5'))],
    ['Water policy', Boolean(c.water)],
    ['Service', Boolean(c.service)],
    ['Clearance tested', c.clear === true],
    ['Far witness chosen', Boolean(c.witness)],
    ['Guests (optional)', st.guestCount >= st.guestTotal],
  ].map(([label, done]) => `<div class="progress-item ${done ? 'done' : ''}"><span class="num">${done ? '✓' : '·'}</span><span>${label}</span><small>${done ? 'ready' : 'open'}</small></div>`).join('');

  const missing = c.invitation.missing || [];
  let notice;
  if (st.after) notice = `Evening written. Morning: ${st.morningCount}/${st.morningTotal} rounds.`;
  else if (!c.invitation.ready) {
    const head = missing.slice(0, 3).join(', ');
    notice = `Not ready yet: ${esc(head)}${missing.length > 3 ? `, and ${missing.length - 3} more` : ''}.`;
  } else {
    notice = `All five threads meet here.${c.pending.length ? ` First: ${esc(c.pending.join('; '))}.` : ''}${st.begun ? ' Flag waiting at the Last Platform.' : ''}`;
  }

  const beginButton = st.begun || st.after
    ? `<span class="fact-stamp">${st.after ? 'evening written' : 'evening begun'}</span>`
    : `<button class="btn btn-primary" data-summit="begin" ${c.readyToBegin ? '' : 'disabled'} style="margin-top:12px">Begin the last evening</button>`;

  return {
    kicker: 'WEATHER ENGINE • LAST EVENING',
    title: 'Last evening',
    tabs: '',
    content: `<div class="notice">${notice}</div>
      <div class="journal-grid two-equal">
        <section class="journal-section">
          <h3>1 • Track &amp; habitat</h3>
          <p class="field-note">${esc(clearance)}</p>
          <div class="seed-grid">${serviceOptions}</div>
          <button class="btn btn-small" data-summit="clearance" style="margin-top:10px">Test high-water clearance</button>
          <div class="stamp-row" style="margin-top:10px"><span class="fact-stamp">${s.engine.inspectionClear === true ? 'route passes' : s.engine.inspectionClear === false ? 'route blocked' : 'not tested yet'}</span></div>
        </section>
        <section class="journal-section">
          <h3>2 • Far witness</h3>
          <div class="seed-grid">${witnessOptions}</div>
        </section>
        <section class="journal-section">
          <h3>3 • Water</h3>
          <div class="seed-grid">${waterOptions}</div>
          <button class="btn btn-small" data-panel-action="open-model" style="margin-top:10px">Open water model</button>
        </section>
        <section class="journal-section">
          <h3>Checklist</h3>
          <div class="progress-list">${checklistRows}</div>
          ${beginButton}
        </section>
        ${companyBlock(s, st)}
      </div>`,
    footer: `<span class="fact-stamp">${st.after ? 'the morning after' : c.readyToBegin ? (st.begun ? 'the flag is waiting' : 'all answers set') : 'open items remain'}</span><button class="btn btn-small" data-panel-action="close">Close</button>`,
  };
}
