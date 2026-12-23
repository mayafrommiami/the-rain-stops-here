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
  if (s.inspectionClear === true) return 'Last test passed: supports clear the high-water mark and a dry route remains. Retest after changing water or service.';
  if (s.inspectionClear === false) return 'Last test failed. Repair the span, open the tested gate, or choose the ferry.';
  return 'Test the current service and water policy against the high-water preview.';
}

function companyBlock(state, st) {
  const rows = st.guests.map((g) => {
    const lantern = g.lit
      ? '<span title="lantern lit" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + g.color + ';box-shadow:0 0 6px ' + g.color + ';margin-right:6px"></span>'
      : '<span title="lantern dark" style="display:inline-block;width:9px;height:9px;border-radius:50%;border:1px solid rgba(255,255,255,.35);margin-right:6px"></span>';
    const status = st.after
      ? (st.morning.find((m) => m.id === g.id)?.done ? 'Visited this morning.' : 'Waiting for a morning visit.')
      : g.came ? (g.lit ? 'Here. Lantern lit.' : 'Here. Lantern waiting.') : 'Not yet — ' + g.where + '.';
    return `<div class="route-item">${lantern}<strong>${esc(g.name)} • ${esc(g.role)}</strong>${esc(status)}</div>`;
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

  const words = EVENING_WORDS.map((w) => `<button class="seed-btn ${st.words === w.id ? 'selected' : ''}" data-summit="words:${w.id}" ${st.begun ? '' : 'disabled'}><strong>${esc(w.label)}</strong>${st.words === w.id ? 'Chosen for the flag.' : 'Will be tied into the flag’s hem.'}</button>`).join('');
  return `<section class="journal-section">
    <h3>The Company <small>${st.guestCount}/${st.guestTotal} guests • ${st.lanternCount}/4 lanterns</small></h3>
    <div class="route-list">${rows}</div>
    ${st.begun
      ? `<div class="seed-grid" style="margin-top:8px">
          <button class="seed-btn" data-summit="gaze"><strong>Look at who came</strong>Who is here, and who is still missing.</button>
          <button class="seed-btn" data-summit="lanterns" ${st.canLight ? '' : 'disabled'}><strong>Light the corner lanterns</strong>${st.canLight ? 'One corner for each guest, and one for Purl.' : 'Nothing left to light.'}</button>
          <button class="seed-btn ${st.teaShared ? 'selected' : ''}" data-summit="tea" ${st.canTea ? '' : 'disabled'}><strong>Share Sallow’s tea</strong>${st.teaShared ? 'The cups are empty.' : st.canTea ? 'Two cups before the flag.' : 'Needs Sallow and the tea caddy.'}</button>
        </div>
        <p class="field-note" style="margin-top:8px">What the flag will say</p>
        <div class="seed-grid">${words}</div>`
      : `<p class="field-note" style="margin-top:6px">Guests answer to Inspect (C) at their places around the valley. Nothing waits on them — the evening can still go ahead without a single lantern.</p>`}
  </section>`;
}

export function renderLastEveningPanel(app) {
  const s = app.state;
  const c = summitChecklist(s);
  const st = eveningStatus(s);
  const clearance = s.engine.service ? clearanceText(s) : 'Choose a service first.';
  const witnessOptions = [
    `<button class="seed-btn ${s.engine.witness === 'none' ? 'selected' : ''}" data-summit="witness:none"><strong>No far witness</strong>Keep the latch red and the signal unanswered.</button>`,
    `<button class="seed-btn ${s.engine.witness === 'oru' ? 'selected' : ''}" data-summit="witness:oru"><strong>Oru</strong>Needs a learned pattern, clear-lens practice and a lens or manual shutter.</button>`,
    `<button class="seed-btn ${s.engine.witness === 'graduate' ? 'selected' : ''}" data-summit="witness:graduate"><strong>Trained far inspector</strong>Needs two graduates and a clear inspection.</button>`,
  ].join('');
  const serviceOptions = [
    ['elevated', 'Elevated service', 'Permanent raised span above the herd route.'],
    ['seasonal', 'Seasonal service', 'A tested gate opens only in a clear interval.'],
    ['ferry', 'Closed railway + ferry', 'No train tonight; the ferry carries households.'],
  ].map(([id, n, d]) => `<button class="seed-btn ${s.engine.service === id ? 'selected' : ''}" data-summit="service:${id}"><strong>${n}</strong>${d}</button>`).join('');
  const waterOptions = [
    ['sky', 'Lift the sky', 'High basin holds storms; low pools clear.'],
    ['stairs', 'Give back the stairs', 'Lower Ward floods; homes move to terraces.'],
    ['rain', 'Follow the rain', 'Moving reservoirs and rotating routes.'],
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

  const notice = st.after
    ? `The last evening is written. The morning is open: ${st.morningCount}/${st.morningTotal} rounds walked. ${esc(st.summary.eveningLine)}`
    : `${c.invitation.ready ? 'The five threads meet here.' : esc(c.invitation.reason)}${c.pending.length ? ` First finish: ${esc(c.pending.join('; '))}.` : ''}${st.begun ? ' The last evening has begun — the flag is waiting at the Last Platform; Inspect (C) beside it brings these beats back any time.' : ''}`;

  const beginButton = st.begun || st.after
    ? `<span class="fact-stamp">${st.after ? 'evening written' : 'evening begun'}</span>`
    : `<button class="btn btn-primary" data-summit="begin" ${c.readyToBegin ? '' : 'disabled'} style="margin-top:12px">Begin the last evening</button>`;

  return {
    kicker: 'WEATHER ENGINE • THE LAST EVENING',
    title: 'The last evening',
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
          <p class="field-note">A wave is not clearance, and a rig cannot stand in for an inspector.</p>
        </section>
        <section class="journal-section">
          <h3>3 • Water</h3>
          <div class="seed-grid">${waterOptions}</div>
          <button class="btn btn-small" data-panel-action="open-model" style="margin-top:10px">Open water model</button>
        </section>
        <section class="journal-section">
          <h3>Checklist</h3>
          <p class="field-note">Nothing is committed until you begin. You can still travel, inspect and change any answer.</p>
          <div class="progress-list">${checklistRows}</div>
          ${beginButton}
        </section>
        ${companyBlock(s, st)}
      </div>`,
    footer: `<span class="fact-stamp">${st.after ? 'the morning after' : c.readyToBegin ? (st.begun ? 'the flag is waiting' : 'all answers set') : 'open items remain'}</span><button class="btn btn-small" data-panel-action="close">Return to the Engine</button>`,
  };
}
