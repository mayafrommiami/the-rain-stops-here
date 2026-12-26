import { TOOLS, CROPS, MODES, REGIONS, WATER_CAN_MAX } from '../content/world.js';
import { activeLeads, districtObjective, homeLead, homeNudge, leadsPrompt } from '../sim/story.js';
import { formatClock, weatherAt } from '../sim/clock.js';
import { openingGoal, openingFeature } from '../sim/opening.js';
import { icon, contentIcon, TOOL_ICON, TOOL_SHORT } from './icons.js';

const $ = (id) => document.getElementById(id);

// Short crossings that stay inside one district: the Saffron Canopy's living
// bridge (approach ramp, the Bridle's back, east deck and descent stair), the
// Lungworks mine ramp and the Salt Cathedral's gallery stair. Their labels
// reach the HUD through the same corridor field as the inter-district roads,
// so the region card keeps the district's own name for them instead of
// claiming the keeper has left the district. (Labels mirror LOCAL_LINK_DEFS
// in render/open-world.js.)
const DISTRICT_CORRIDOR_LABELS = new Set([
  'Bridle Approach', 'The living bridge', 'East span deck', 'Bridle Descent',
  'Mine Ramp', 'Salt Gallery Stair',
]);

export class Shell {
  constructor(app) {
    this.app = app;
    this.el = {};
    for (const id of [
      'loading', 'loading-text', 'loading-progress', 'title-screen', 'hud', 'world', 'vignette', 'weather-veil',
      'clock-pill', 'clock-time', 'clock-day', 'health-petals', 'energy-fill', 'hunger-fill', 'water-charge',
      'water-chip', 'water-pips', 'water-refill',
      'region-chip', 'region-kicker', 'region-tagline', 'btn-journal', 'btn-map', 'btn-build', 'btn-pause',
      'lead-chip', 'lead-icon', 'lead-thread', 'lead-title', 'lead-hint', 'save-stamp', 'signal-banner', 'signal-banner-text',
      'signal-resolve', 'migration-banner', 'migration-fill', 'migration-text', 'row-preview', 'context-primary',
      'context-label', 'context-more', 'btn-tool', 'tool-glyph', 'tool-name', 'btn-inspect', 'btn-use',
      'use-glyph', 'use-label', 'btn-evade', 'touch-stick', 'stick-knob', 'dialogue-card', 'dialogue-speaker',
      'dialogue-text', 'dialogue-choices', 'dialogue-continue', 'toast-stack', 'panel-layer', 'panel-card',
      'panel-kicker', 'panel-title', 'panel-tabs', 'panel-content', 'panel-footer', 'panel-close', 'film-layer',
      'film-canvas', 'film-close', 'film-title', 'film-caption', 'film-center-card', 'film-card-kicker',
      'film-card-title', 'film-card-sub', 'film-play', 'film-time', 'film-seek', 'film-chapters',
      'film-credits-btn', 'film-export-btn', 'film-side', 'fade', 'boot-error', 'btn-continue', 'btn-new',
      'btn-title-film', 'btn-title-settings', 'btn-memorials',
      'opening-guide', 'opening-progress', 'opening-icon', 'opening-kicker', 'opening-title', 'opening-hint',
      'opening-why', 'opening-live',
      'goal-bubble', 'goal-bubble-icon',
      'rest-transition', 'rest-kicker', 'rest-title',
      'travel-transition', 'travel-kicker', 'travel-title', 'travel-sub',
    ]) this.el[id] = $(id);
    this._resting = null;
    this._travelling = null;
    this._cueTimers = {};
    // The guide card's little "why" line (a handwritten line between the
    // title and the control hint). The static HTML may not carry it yet, so
    // make it once here and let the guide-card update fill it.
    if (!this.el['opening-why'] && this.el['opening-hint']) {
      const why = document.createElement('small');
      why.id = 'opening-why';
      why.className = 'opening-why';
      this.el['opening-hint'].parentNode.insertBefore(why, this.el['opening-hint']);
      this.el['opening-why'] = why;
    }
    this.dialogue = null;
    this.bubbleKey = '';
    this.bubbleAt = { x: -1, y: -1 };
    this.panelParent = null;
    this.bound = false;
    for (const slot of document.querySelectorAll('[data-icon]')) {
      slot.innerHTML = icon(slot.dataset.icon);
    }
    this.binding();
  }

  binding() {
    if (this.bound) return;
    this.bound = true;
    const app = this.app;
    this.el['btn-new']?.addEventListener('click', () => app.openNewJourney());
    this.el['btn-continue']?.addEventListener('click', () => app.continueLast());
    this.el['btn-title-film']?.addEventListener('click', () => app.openTitleFilm());
    this.el['btn-title-settings']?.addEventListener('click', () => app.openTitleSettings());
    this.el['btn-memorials']?.addEventListener('click', () => app.openMemorials());
    this.el['btn-journal']?.addEventListener('click', () => app.openJournal('leads'));
    this.el['btn-map']?.addEventListener('click', () => app.openMap(null));
    this.el['btn-build']?.addEventListener('click', () => app.openBuild());
    this.el['btn-pause']?.addEventListener('click', () => app.openPause());
    this.el['clock-pill']?.addEventListener('click', () => app.openJournal('leads'));
    this.el['lead-chip']?.addEventListener('click', () => app.openJournal('leads'));
    this.el['btn-tool']?.addEventListener('click', () => app.openToolWheel());
    this.el['btn-inspect']?.addEventListener('click', () => app.inspectNearby());
    this.el['btn-use']?.addEventListener('click', () => app.useActionButton());
    this.el['context-primary']?.addEventListener('click', () => app.usePrimary());
    this.el['context-more']?.addEventListener('click', () => app.inspectNearby());
    this.el['btn-evade']?.addEventListener('click', () => app.evade());
    // The opening card can be clicked, tapped or focused to bring its hint back.
    const openingPeek = () => {
      const guide = this.el['opening-guide'];
      if (!guide || guide.hidden) return;
      guide.classList.add('peek');
      clearTimeout(this._guidePeekTimer);
      this._guidePeekTimer = setTimeout(() => guide.classList.remove('peek'), 8000);
    };
    this.el['opening-guide']?.addEventListener('click', openingPeek);
    this.el['opening-guide']?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openingPeek(); }
    });
    this.el['signal-resolve']?.addEventListener('click', () => app.openSignalPrompt({ walk: true }));
    // Pointer clicks on controls must not leave focus on them (otherwise WASD,
    // Space and Shift would be swallowed by the focused button). Keyboard
    // activation (detail 0) keeps focus where it is.
    document.addEventListener('click', (event) => {
      if (event.detail <= 0) return;
      const control = event.target?.closest?.('button, a');
      control?.blur?.();
    }, true);
    this.el['dialogue-continue']?.addEventListener('click', () => this.closeDialogue());
    this.el['panel-close']?.addEventListener('click', () => app.closePanel());
    this.el.querySelector?.('.panel-backdrop');
    document.querySelector('.panel-backdrop')?.addEventListener('click', () => app.closePanel());

    this.el['panel-layer']?.addEventListener('click', (event) => {
      const target = event.target.closest('button, [data-map-region]');
      if (!target || target.disabled) return;
      this.onPanelClick(target, event);
    });
    this.el['panel-layer']?.addEventListener('change', (event) => {
      const el = event.target;
      if (el.dataset?.setting) app.updateSetting(el.dataset.setting, el.type === 'checkbox' ? el.checked : el.value);
      if (el.dataset?.newCustom) app.updateNewJourneyDraft({ custom: { ...(app.newJourneyDraft?.custom || {}), [el.dataset.newCustom]: Number(el.value) } });
      if (el.id === 'new-seed') app.updateNewJourneyDraft({ seed: el.value });
      if (el.id === 'new-slot') app.updateNewJourneyDraft({ slot: el.value });
    });
    this.el['panel-layer']?.addEventListener('input', (event) => {
      const el = event.target;
      if (el.dataset?.setting) app.updateSetting(el.dataset.setting, el.type === 'checkbox' ? el.checked : el.value, true);
      if (el.dataset?.newCustom) app.updateNewJourneyDraft({ custom: { ...(app.newJourneyDraft?.custom || {}), [el.dataset.newCustom]: Number(el.value) } });
    });
    this.el['panel-layer']?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        const target = event.target;
        if (target.id === 'new-seed' || target.id === 'new-slot') {
          event.preventDefault();
          app.startNewJourney();
        }
        if (target.id === 'credit-text') {
          event.preventDefault();
          app.saveCreditFromPanel();
        }
      }
    });

    this.el['film-close']?.addEventListener('click', () => app.closeFilm());
    this.el['film-play']?.addEventListener('click', () => app.toggleFilmPlay());
    this.el['film-seek']?.addEventListener('input', (event) => app.seekFilm(Number(event.target.value)));
    this.el['film-credits-btn']?.addEventListener('click', () => app.openFilmSide('credit'));
    this.el['film-export-btn']?.addEventListener('click', () => app.openFilmSide('export'));
    this.el['film-side']?.addEventListener('click', (event) => {
      const target = event.target.closest('button');
      if (target) app.filmSideAction(target.dataset.filmAction, target);
    });
    this.el['film-side']?.addEventListener('change', (event) => {
      if (event.target.dataset?.filmCreditMode) app.updateFilmCreditDraft(event.target.value);
    });
  }

  onPanelClick(target, event) {
    const app = this.app;
    const ds = target.dataset;
    if (ds.journalTab) return app.openJournal(ds.journalTab);
    if (ds.panelAction) return app.panelAction(ds.panelAction, target);
    if (ds.mapRegion) return app.selectMapRegion(ds.mapRegion);
    if (ds.travelGo) return app.travelFromPanel(ds.travelGo);
    if (ds.travelRegion) return app.leadClick(ds.travelRegion, ds.leadScene);
    if (ds.selectSeed) return app.selectSeed(ds.selectSeed);
    if (ds.plotAction) return app.plotPanelAction(ds.plotId, ds.plotAction);
    if (ds.cook) return app.cookFromPanel(ds.cook);
    if (ds.wheelTool) return app.previewWheelTool(ds.wheelTool);
    if (ds.wheelEquip) return app.equipWheelTool(ds.wheelEquip);
    if (ds.plan) return app.selectBuildPlan(ds.plan);
    if (ds.buildAction) return app.buildAction(ds.buildAction);
    if (ds.newMode) return app.updateNewJourneyDraft({ mode: ds.newMode });
    if (ds.newStart !== undefined) return app.startNewJourney();
    if (ds.summit) {
      const [kind, value] = ds.summit.split(':');
      return app.summitAction(kind, value);
    }
    if (ds.creditMode) return app.updateCreditDraftMode(ds.creditMode);
    if (ds.special) return app.specialSubmit(ds.special);
    if (ds.specialChoice) return app.specialChoice(ds.specialChoice, ds.specialKind || null);
    if (ds.pulseKey !== undefined) return app.pulseTap(Number(ds.pulseKey));
    if (ds.filmAction) return app.panelFilmAction(ds.filmAction);
    if (ds.shopTab) return app.openShop(ds.shopTab);
    if (ds.shopBuySeed) return app.shopAction('buy_seed', { cropId: ds.shopBuySeed });
    if (ds.shopBuyMaterial) return app.shopAction('buy_material', { id: ds.shopBuyMaterial });
    if (ds.shopSell) return app.shopAction('sell_ingredient', { cropId: ds.shopSell });
    if (ds.shopAction) return app.shopAction(ds.shopAction, {});
    if (ds.frontierMove) return app.frontierMove(ds.frontierMove);
    if (ds.frontierReturn !== undefined) return app.frontierReturn();
    if (ds.smallStory) return app.smallStory(ds.smallStory);
    if (ds.serve) return app.serveFromPanel(ds.serve);
  }

  setLoading(progress, text) {
    if (this.el['loading-progress']) this.el['loading-progress'].style.width = `${Math.max(4, Math.min(100, progress))}%`;
    if (text && this.el['loading-text']) this.el['loading-text'].textContent = text;
  }

  hideLoading() { this.el.loading.hidden = true; }

  showTitle(slots = []) {
    this.el['title-screen'].hidden = false;
    this.el.hud.hidden = true;
    const playable = slots.find((s) => ['resumable', 'active'].includes(s.status));
    const btn = this.el['btn-continue'];
    btn.hidden = !playable;
    if (playable) {
      // An unnamed stop is just "Continue journey"; a named shelter is shown
      // on its own small line under "Continue" so the button never clips,
      // however long the name turns out to be.
      const raw = String(playable.name || '').trim();
      const named = raw && raw !== 'The Unnamed Stop' && raw !== 'Expedition';
      btn.textContent = '';
      btn.classList.toggle('has-name', Boolean(named));
      const word = document.createElement('span');
      word.className = 'continue-word';
      word.textContent = named ? 'Continue' : 'Continue journey';
      btn.appendChild(word);
      if (named) {
        const sub = document.createElement('span');
        sub.className = 'continue-name';
        sub.textContent = raw;
        btn.appendChild(sub);
      }
      btn.setAttribute('aria-label', named ? `Continue journey: ${raw}` : 'Continue journey');
    }
  }

  hideTitle() { this.el['title-screen'].hidden = true; }

  showHUD(show = true) {
    this.el.hud.hidden = !show;
  }

  setFade(on) { this.el.fade.classList.toggle('show', Boolean(on)); }

  // Cue a control so it reads as alive rather than a dead icon. `name` is
  // 'inspect' or 'evade' (also accepts 'use', 'tool', 'build', 'map',
  // 'journal', 'pause' or a raw element id). `on` may be true (stays cued),
  // false (clears), or a number of milliseconds to clear itself.
  pulseControl(name, on = true) {
    const map = {
      inspect: 'btn-inspect', evade: 'btn-evade', use: 'btn-use', tool: 'btn-tool',
      build: 'btn-build', map: 'btn-map', journal: 'btn-journal', pause: 'btn-pause',
    };
    const el = this.el[map[name] || name] || document.getElementById(map[name] || name);
    if (!el) return false;
    this._cueTimers = this._cueTimers || {};
    clearTimeout(this._cueTimers[name]);
    if (on === false) {
      el.classList.remove('is-cued');
      return false;
    }
    el.classList.add('is-cued');
    if (typeof on === 'number' && Number.isFinite(on)) {
      this._cueTimers[name] = setTimeout(() => el.classList.remove('is-cued'), Math.max(200, on));
    }
    return true;
  }

  // Full-screen rest transition. The whole screen fades up to a bright warm
  // white, holds there while runMid() (the sleep/save work) runs, then fades
  // back onto the new morning. No sun, stars or hills: just light and two
  // short lines. Reduced motion still runs runMid() behind a short plain
  // fade. The overlay is torn down in finally, so a throwing runMid never
  // leaves it stuck. Returns whatever runMid() returns (awaited).
  async restTransition(runMid) {
    if (this._resting) return this._resting;
    const el = this.el['rest-transition'];
    const mid = typeof runMid === 'function' ? runMid : () => undefined;
    const state = this.app?.state;
    const reduced = Boolean(
      state?.settings?.reducedMotion
      || document.body.classList.contains('reduced-motion')
      || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches),
    );
    if (!el) return mid();
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    this._resting = (async () => {
      const kicker = this.el['rest-kicker'];
      const title = this.el['rest-title'];
      el.hidden = false;
      el.classList.remove('is-out');
      el.classList.toggle('is-reduced', reduced);
      el.dataset.phase = reduced ? 'fade' : 'toWhite';
      el.setAttribute('aria-hidden', 'false');
      el.setAttribute('aria-busy', 'true');
      if (kicker) kicker.textContent = 'THE DAY SETTLES';
      if (title) title.textContent = 'Resting until morning';
      void el.offsetWidth;
      el.classList.add('is-on');
      try {
        if (reduced) {
          await wait(60);
          return await mid();
        }
        // Fade the whole screen up to bright white (see .rest-transition in
        // styles.css: 900 ms opacity climb with the glow opening past the
        // screen edges), hold one breath of white, then let the night pass.
        await wait(900);
        await wait(260);
        const result = await mid();
        // Still under the white: swap the two lines to the morning and let
        // the light fade back onto the new day.
        el.dataset.phase = 'fromWhite';
        if (kicker) kicker.textContent = 'A NEW MORNING';
        if (title) title.textContent = 'Waking at six';
        await wait(1050);
        return result;
      } finally {
        el.classList.add('is-out');
        await wait(reduced ? 90 : 620);
        el.hidden = true;
        el.classList.remove('is-on', 'is-out', 'is-reduced');
        el.setAttribute('aria-hidden', 'true');
        el.removeAttribute('aria-busy');
        delete el.dataset.phase;
        this._resting = null;
      }
    })();
    return this._resting;
  }

  // District travel transition. The screen dips to deep ink while a small
  // hand-drawn route card names the road and the destination, a carriage dot
  // rides the line to the new name, and the ink lifts onto the district. The
  // work of travelling (the travel command and the region load) runs under
  // the dip. With no overlay element the work still runs; reduced motion gets
  // a short plain dip. Returns whatever runMid() returns (awaited).
  async travelTransition(meta, runMid) {
    if (this._travelling) return this._travelling;
    const el = this.el['travel-transition'];
    const mid = typeof runMid === 'function' ? runMid : () => undefined;
    const state = this.app?.state;
    const reduced = Boolean(
      state?.settings?.reducedMotion
      || document.body.classList.contains('reduced-motion')
      || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches),
    );
    if (!el) return mid();
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    this._travelling = (async () => {
      const kicker = this.el['travel-kicker'];
      const title = this.el['travel-title'];
      const sub = this.el['travel-sub'];
      if (kicker) kicker.textContent = meta?.road || 'THE VALLEY LINE';
      if (title) title.textContent = meta?.title || 'Travelling';
      if (sub) sub.textContent = meta?.sub || '';
      el.setAttribute('aria-label', meta?.title ? `Travelling to ${meta.title}` : 'Travelling');
      el.hidden = false;
      el.classList.remove('is-out');
      el.classList.toggle('is-reduced', reduced);
      el.setAttribute('aria-hidden', 'false');
      el.setAttribute('aria-busy', 'true');
      void el.offsetWidth;
      el.classList.add('is-on');
      try {
        if (reduced) {
          await wait(60);
          const result = await mid();
          await wait(40);
          return result;
        }
        // The ink comes down over 360 ms, holds while the card is read and the
        // travel work runs, then lifts over 520 ms onto the new district.
        await wait(600);
        const result = await mid();
        await wait(540);
        return result;
      } finally {
        el.classList.add('is-out');
        await wait(reduced ? 80 : 520);
        el.hidden = true;
        el.classList.remove('is-on', 'is-out', 'is-reduced');
        el.setAttribute('aria-hidden', 'true');
        el.removeAttribute('aria-busy');
        this._travelling = null;
      }
    })();
    return this._travelling;
  }

  bindStick(handlers) {
    const el = this.el['touch-stick'];
    const knob = this.el['stick-knob'];
    let pointerId = null;
    let center = { x: 0, y: 0 };
    const setFrom = (clientX, clientY) => {
      const dx = clientX - center.x;
      const dy = clientY - center.y;
      const max = 42;
      const length = Math.hypot(dx, dy);
      const ratio = length > max ? max / length : 1;
      const x = dx * ratio;
      const y = dy * ratio;
      knob.style.transform = `translate(${x}px, ${y}px)`;
      const nx = x / max;
      const ny = y / max;
      const dead = 0.12;
      handlers.move(Math.abs(nx) < dead ? 0 : nx, Math.abs(ny) < dead ? 0 : ny);
    };
    const clear = () => {
      if (pointerId !== null) {
        try { el.releasePointerCapture?.(pointerId); } catch {}
      }
      pointerId = null;
      knob.style.transform = 'translate(0px, 0px)';
      handlers.move(0, 0);
      handlers.end?.();
    };
    el.addEventListener('pointerdown', (event) => {
      if (pointerId !== null) return;
      pointerId = event.pointerId;
      el.setPointerCapture?.(pointerId);
      const rect = el.getBoundingClientRect();
      center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      setFrom(event.clientX, event.clientY);
      event.preventDefault();
    });
    el.addEventListener('pointermove', (event) => {
      if (event.pointerId !== pointerId) return;
      setFrom(event.clientX, event.clientY);
      event.preventDefault();
    });
    el.addEventListener('pointerup', (event) => { if (event.pointerId === pointerId) clear(); });
    el.addEventListener('pointercancel', (event) => { if (event.pointerId === pointerId) clear(); });
    el.addEventListener('lostpointercapture', () => { if (pointerId !== null) clear(); });
    window.addEventListener('blur', () => { if (pointerId !== null) clear(); });
  }

  // Watering can charge chip: four drops, one per pour. Writes only when the
  // level changes so the per-frame HUD refresh stays cheap.
  updateWaterChip(level) {
    const max = WATER_CAN_MAX;
    const water = Math.max(0, Math.min(max, Math.trunc(Number(level) || 0)));
    const chip = this.el['water-chip'];
    const pipsEl = this.el['water-pips'];
    const charge = this.el['water-charge'];
    if (charge && charge.textContent !== String(water)) charge.textContent = String(water);
    if (pipsEl && this._waterPips !== water) {
      this._waterPips = water;
      let html = '';
      for (let i = 0; i < max; i += 1) html += `<i class="${i < water ? 'full' : 'empty'}"></i>`;
      pipsEl.innerHTML = html;
    }
    if (chip) {
      chip.classList.toggle('is-empty', water === 0);
      chip.classList.toggle('is-low', water === 1);
      chip.dataset.level = String(water);
      const tip = water === 0
        ? 'Watering can empty. Refill at the gutter or rain tank.'
        : `Watering can: ${water} of ${max} pours`;
      if (chip.getAttribute('title') !== tip) chip.setAttribute('title', tip);
      if (chip.getAttribute('aria-label') !== tip) chip.setAttribute('aria-label', tip);
    }
  }

  updateHud(state, context = null) {
    const weather = weatherAt(state);
    this.el['clock-time'].textContent = formatClock(state.calendar.minute);
    // Quiet HUD: one weather fact beside the day; the season and forecast live
    // in the journal. Two facts fit on one small line instead of three.
    this.el['clock-day'].textContent = `Day ${state.calendar.day} • ${weather.name}`;
    const region = REGIONS[state.player.region];
    if (region) {
      if (state.player.corridorLabel) {
        // A crossing inside the district keeps the district's own name as the
        // kicker; only a road between two districts reads BETWEEN DISTRICTS.
        const ownCrossing = DISTRICT_CORRIDOR_LABELS.has(state.player.corridorLabel);
        this.el['region-kicker'].textContent = ownCrossing ? region.name.toUpperCase() : 'BETWEEN DISTRICTS';
        this.el['region-tagline'].textContent = state.player.corridorLabel;
      } else {
        this.el['region-kicker'].textContent = region.name.toUpperCase();
        this.el['region-tagline'].textContent = region.tagline;
      }
      // The region's handwritten tagline greets the keeper on arrival and
      // then recedes, leaving only the small region name; it comes back the
      // next time the region changes.
      const regionKey = `${state.player.region}|${state.player.corridorLabel || ''}`;
      if (regionKey !== this._regionKey) {
        this._regionKey = regionKey;
        const chip = this.el['region-chip'];
        if (chip) {
          chip.classList.add('fresh');
          clearTimeout(this._regionFreshTimer);
          this._regionFreshTimer = setTimeout(() => chip.classList.remove('fresh'), 7000);
        }
      }
    }
    const petals = [];
    const hp = state.player.health;
    for (let i = 0; i < 6; i++) {
      const cls = hp >= i + 1 ? '' : hp > i ? 'half' : 'empty';
      petals.push(`<i class="${cls}"></i>`);
    }
    this.el['health-petals'].innerHTML = petals.join('');
    // Health petals only appear once enemies or hazards can bite: Wild and
    // One-Way journeys, or any journey where health is already below full.
    // Hidden petals keep their footprint (visibility, not display) so the
    // energy and hunger meters never jump sideways on Hearth or Wanderer.
    const showHealth = state.mode === 'wild' || state.mode === 'oneWay' || hp < 6;
    const petalsEl = this.el['health-petals'];
    petalsEl.classList.toggle('is-off', !showHealth);
    petalsEl.setAttribute('aria-hidden', showHealth ? 'false' : 'true');
    petalsEl.setAttribute('aria-label', `Health ${Math.max(0, Math.round(hp))} of 6`);
    this.el['energy-fill'].style.width = `${Math.max(0, Math.min(100, state.player.energy))}%`;
    this.el['hunger-fill'].style.width = `${Math.max(0, Math.min(100, state.player.hunger))}%`;
    // Watering can charge: four drops per fill. The chip shows each pour as its
    // own drop, turns amber on the last one and pulses REFILL when empty, so
    // running dry is readable at a glance without counting.
    this.updateWaterChip(state.player.water);
    const tool = TOOLS.find((t) => t.id === state.tools.selected) || TOOLS[0];
    const toolIcon = TOOL_ICON[tool.id] || 'can';
    const contextIconName = context?.icon || ({
      '◒': 'can', '♧': 'fork', '⚑': 'flag', '⌂': 'build', '◉': 'target',
      '⌕': 'inspect', '✦': 'spark', '◆': 'pick', '↝': 'evade', '▤': 'journal',
      '⌘': 'travel', '⟲': 'inspect', '◍': 'target',
    }[context?.glyph] || toolIcon);
    this.el['tool-glyph'].innerHTML = icon(toolIcon);
    this.el['tool-glyph'].dataset.icon = toolIcon;
    this.el['tool-name'].textContent = TOOL_SHORT[tool.id] || tool.name;
    this.el['use-glyph'].innerHTML = icon(contextIconName);
    this.el['use-glyph'].dataset.icon = contextIconName;
    const useLabel = context?.shortLabel || (state.tools.selected === 'can' ? 'Water' : 'Use');
    this.el['use-label'].textContent = useLabel;
    if (this.el['btn-use']) this.el['btn-use'].dataset.tip = `${useLabel} · E`;
    this.el['context-label'].textContent = context?.label || 'Look around';
    this.el['context-primary']?.setAttribute('aria-label', context?.label || 'Look around');
    const idleAction = Boolean(!context || context.kind === 'none' || context.enabled === false);
    for (const key of ['context-primary', 'btn-use']) {
      this.el[key]?.classList?.toggle('is-idle', idleAction);
      if (this.el[key]) this.el[key].dataset.idle = idleAction ? 'true' : 'false';
    }
    // Inspect (C) invites a gentle pulse whenever something nearby can be
    // inspected; Evade (Space) is cued by the movement agent through
    // pulseControl('evade') when a hazard is live.
    this.el['btn-inspect']?.classList?.toggle('is-ready', !idleAction);
    // When nothing is in reach there is no verb to offer: the lone "…" control
    // would sit in the middle of the screen with nothing to say, so it rests too.
    this.el['context-more']?.classList?.toggle('is-idle', idleAction);
    // Guided opening: one goal, one icon, one short line; features arrive one
    // at a time (see sim/opening.js). After it the usual lead chip returns.
    const coarse = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || innerWidth <= 800;
    const goal = openingGoal(state, { touch: coarse });
    document.body.classList.toggle('opening-active', Boolean(goal));
    this.el['opening-guide'].hidden = !goal;
    if (goal) {
      this.el['opening-kicker'].textContent = goal.kicker;
      this.el['opening-title'].textContent = goal.title;
      if (this.el['opening-why']) {
        this.el['opening-why'].textContent = goal.why || '';
        this.el['opening-why'].hidden = !goal.why;
      }
      this.el['opening-hint'].textContent = goal.hint;
      const iconKey = `${goal.icon[0]}:${goal.icon[1]}`;
      if (this.el['opening-icon'].dataset.key !== iconKey) {
        this.el['opening-icon'].innerHTML = contentIcon(goal.icon[0], goal.icon[1], 'ui-icon ci');
        this.el['opening-icon'].dataset.key = iconKey;
      }
      this.el['opening-progress'].style.width = `${Math.round((goal.index / goal.total) * 100)}%`;
      this.el['opening-guide'].dataset.filled = '1';
      // Quiet HUD: the hint and step count are shown the moment the step
      // changes, then fold away to leave the icon, the short title and the
      // slim progress bar. (The key ignores the 18:12 countdown so the peek
      // is not restarted every second.)
      const goalKey = `${goal.kicker}|${goal.title}`;
      if (goalKey !== this._goalKey) {
        this._goalKey = goalKey;
        const guide = this.el['opening-guide'];
        guide.classList.add('peek');
        // Announce each step once, through a quiet live region, and give the
        // card an accessible name; the visible text keeps changing with the
        // 18:12 countdown, which must not re-announce every second.
        guide.setAttribute('aria-label', `${goal.title}. ${goal.hint}`);
        if (this.el['opening-live']) this.el['opening-live'].textContent = `${goal.title}. ${goal.hint}`;
        clearTimeout(this._guidePeekTimer);
        this._guidePeekTimer = setTimeout(() => guide.classList.remove('peek'), 8000);
      }
    } else {
      if (this._goalKey) {
        this._goalKey = '';
        clearTimeout(this._guidePeekTimer);
        this.el['opening-guide'].classList.remove('peek');
        this.el['opening-guide'].removeAttribute('aria-label');
        if (this.el['opening-live']) this.el['opening-live'].textContent = '';
      }
      if (this.el['opening-guide'].dataset.filled) {
        // Clear the finished guide so no stale line lingers in the hidden card.
        delete this.el['opening-guide'].dataset.filled;
        this.el['opening-title'].textContent = '';
        this.el['opening-hint'].textContent = '';
        if (this.el['opening-why']) this.el['opening-why'].textContent = '';
        this.el['opening-kicker'].textContent = '';
        this.el['opening-progress'].style.width = '0%';
      }
    }
    for (const [feature, cls] of [
      ['use', 'lock-use'], ['tools', 'lock-tools'], ['evade', 'lock-evade'],
      ['journal', 'lock-journal'], ['map', 'lock-map'], ['build', 'lock-build'],
      ['vitals', 'lock-vitals'], ['inspect', 'lock-ctxmore'],
    ]) document.body.classList.toggle(cls, !openingFeature(state, feature));
    this.el['clock-pill'].classList.toggle('signal-soon', Boolean(goal?.pulse));
    const leads = activeLeads(state);
    // Where the keeper stands decides what leads: the district's own open
    // thread scene, or its next concrete step (Lungworks, Salt, the outer
    // rings). Away from any local step the first open thread leads, as before.
    const localLead = districtObjective(state);
    const lead = localLead || leads.find((l) => !l.complete) || leads.find((l) => !l.complete && l.ready);
    // The keeper's own thread (cooking, the greenhouse choice, building, a
    // kitchen meal) is not one of the five valley threads; it rides along as
    // one short "At home" line in the lead detail and as one toast per step.
    const home = homeLead(state);
    if (goal) {
      // The guide card carries the goal while the opening runs.
      this.el['lead-thread'].textContent = goal.kicker;
      this.el['lead-title'].textContent = goal.title;
      this.el['lead-hint'].textContent = goal.hint;
    } else if (lead) {
      this.el['lead-thread'].textContent = lead.thread.id ? `${lead.thread.id} • ${lead.threadName.toUpperCase()}` : lead.threadName.toUpperCase();
      this.el['lead-title'].textContent = lead.scene.title;
      const leadLine = lead.ready ? lead.scene.hint : (lead.reason || lead.scene.hint);
      this.el['lead-hint'].textContent = home && !lead.home ? `${leadLine} • At home: ${home.scene.title}` : leadLine;
    } else if (home) {
      // Every thread is closed; the table still has a next step.
      this.el['lead-thread'].textContent = `${home.thread.id} • ${home.threadName.toUpperCase()}`;
      this.el['lead-title'].textContent = home.scene.title;
      this.el['lead-hint'].textContent = home.scene.hint;
    } else {
      this.el['lead-thread'].textContent = 'ALL THREADS CLOSED';
      this.el['lead-title'].textContent = 'An afternoon off';
      this.el['lead-hint'].textContent = 'The clock still strikes. Purl can rest.';
    }
    // Quiet HUD: the lead tag shows the icon and the short objective title.
    // The thread name and hint unfold on hover, on keyboard focus, or for a
    // few seconds when the lead changes; the full card is one click away in
    // the journal. Screen readers get the same words through the aria-label.
    const chip = this.el['lead-chip'];
    if (chip) {
      const leadKey = goal ? '' : lead ? `${lead.thread.id}|${lead.scene.title}|${lead.ready ? 'ready' : 'open'}` : 'closed';
      if (leadKey !== this._leadKey) {
        this._leadKey = leadKey;
        clearTimeout(this._leadPeekTimer);
        if (!goal && lead) {
          chip.classList.add('peek');
          this._leadPeekTimer = setTimeout(() => chip.classList.remove('peek'), 8000);
        } else {
          chip.classList.remove('peek');
        }
      }
      const leadTitle = this.el['lead-title'].textContent;
      const leadHint = this.el['lead-hint'].textContent;
      const labelKey = `${leadTitle}|${leadHint}`;
      if (labelKey !== this._chipLabel) {
        this._chipLabel = labelKey;
        chip.setAttribute('aria-label', `Open current story lead: ${leadTitle}. ${leadHint}`);
      }
      const iconEl = this.el['lead-icon'];
      if (iconEl && !iconEl.dataset.filled) {
        iconEl.innerHTML = contentIcon('tab', 'leads', 'ui-icon ci');
        iconEl.dataset.filled = '1';
      }
    }
    // One quiet prompt for the Leads menu when the opening hands over, then
    // one short toast per home step the first time it becomes the next thing
    // (see sim/story.js). Each is shown once and remembered in oneShots.
    if (!goal) {
      const prompt = leadsPrompt(state);
      const cue = prompt || homeNudge(state, home);
      if (cue) {
        state.oneShots ||= {};
        for (const key of cue.keys) state.oneShots[key] = true;
        this.toast(cue.text, 'info', 6200);
        if (cue.pulse) this.pulseControl?.(cue.pulse, 5200);
      }
    }
    const signal = Boolean(state.calendar.signalPending);
    this.el['signal-banner'].hidden = !signal || state.engine.lastEveningBegun;
    if (signal) this.el['signal-banner-text'].textContent = `Day ${state.calendar.day} • time to raise the flag.`;
    const migration = state.migration.active && state.player.region === 'canopy';
    this.el['migration-banner'].hidden = !migration;
    if (migration) {
      const pct = Math.min(100, state.migration.progress / state.migration.duration * 100);
      this.el['migration-fill'].style.width = `${pct}%`;
      this.el['migration-text'].textContent = pct < 35 ? 'Small scouts test the near edge.' : pct < 72 ? 'Families cross between the leaves.' : 'The rear guard is almost through.';
    }
    this.el['weather-veil'].style.opacity = String(0.14 + Math.min(0.56, (weather.intensity || 0) * 0.45));
    document.body.classList.toggle('reduced-motion', Boolean(state.settings.reducedMotion));
    document.body.classList.toggle('high-contrast', Boolean(state.settings.highContrast));
    document.body.classList.toggle('hide-icon-labels', state.settings.showButtonLabels === false);
    document.body.classList.toggle('touch', Boolean(state.settings.touchControls && (matchMedia('(pointer: coarse)').matches || innerWidth < 800)));
    document.body.classList.toggle('left-handed', state.settings.handedness === 'left');
    document.documentElement.style.setProperty('--text-scale', String(state.settings.textScale || 1));
  }

  // The little icon that bobs over the next thing to do in the scene. Null
  // hides it. Positioned in viewport pixels by the app from the live camera.
  setGoalBubble(cue) {
    const el = this.el['goal-bubble'];
    if (!el) return;
    if (!cue) {
      if (!el.hidden) el.hidden = true;
      return;
    }
    const key = cue.key || '';
    if (key !== this.bubbleKey) {
      const [kind, id] = (cue.icon || ['misc', 'spark']);
      this.el['goal-bubble-icon'].innerHTML = contentIcon(kind, id, 'ui-icon ci');
      this.bubbleKey = key;
    }
    el.classList.toggle('is-edge', Boolean(cue.edge));
    const x = Math.round(cue.x), y = Math.round(cue.y);
    if (el.hidden || Math.abs(x - this.bubbleAt.x) > 0.5 || Math.abs(y - this.bubbleAt.y) > 0.5) {
      this.bubbleAt = { x, y };
      el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
    }
    if (el.hidden) el.hidden = false;
  }

  setSaveStamp(kind, text = null) {
    const el = this.el['save-stamp'];
    if (!el) return;
    el.classList.toggle('saving', kind === 'saving');
    el.classList.toggle('saved', kind === 'saved');
    el.classList.remove('settled');
    const label = text || (kind === 'saving' ? 'ticket in press' : kind === 'saved' ? 'ticket stamped' : 'ticket drying');
    el.querySelector('span').textContent = label;
    el.setAttribute('aria-label', label);
    clearTimeout(this._saveStampTimer);
    // The stamp is a small ink tick, not a line of text: it shows while the
    // ticket is in press, holds a moment after it lands, then fades away.
    if (kind === 'saved') this._saveStampTimer = setTimeout(() => el.classList.add('settled'), 2200);
  }

  toast(text, kind = 'info', duration = 3600) {
    const node = document.createElement('div');
    node.className = `toast ${kind}`;
    node.textContent = text;
    this.el['toast-stack'].appendChild(node);
    while (this.el['toast-stack'].children.length > 4) this.el['toast-stack'].firstElementChild.remove();
    setTimeout(() => {
      node.classList.add('out');
      setTimeout(() => node.remove(), 240);
    }, duration);
  }

  showDialogue(dialogue) {
    return new Promise((resolve) => {
      this.dialogue = { ...dialogue, resolve };
      this.el['dialogue-speaker'].textContent = dialogue.speaker || '';
      this.el['dialogue-text'].textContent = dialogue.text || '';
      const choicesEl = this.el['dialogue-choices'];
      choicesEl.innerHTML = '';
      if (Array.isArray(dialogue.choices) && dialogue.choices.length) {
        for (const choice of dialogue.choices) {
          const b = document.createElement('button');
          b.innerHTML = `<strong>${escapeText(choice.label)}</strong>${choice.detail ? `<small>${escapeText(choice.detail)}</small>` : ''}`;
          if (choice.disabled) b.disabled = true;
          b.addEventListener('click', () => {
            const value = choice.id ?? choice.value ?? choice.label;
            this.closeDialogue(value);
          });
          choicesEl.appendChild(b);
        }
        this.el['dialogue-continue'].hidden = true;
      } else {
        this.el['dialogue-continue'].hidden = false;
      }
      this.el['dialogue-card'].hidden = false;
      this.el['dialogue-card'].focus?.();
    });
  }

  closeDialogue(value = null) {
    if (!this.dialogue) return;
    const d = this.dialogue;
    this.dialogue = null;
    this.el['dialogue-card'].hidden = true;
    d.resolve(value);
  }

  isDialogueOpen() { return Boolean(this.dialogue); }

  openPanel(view, { parent = null } = {}) {
    this.panelParent = parent;
    this.renderPanel(view);
    this.el['panel-layer'].hidden = false;
    this.el['panel-content'].scrollTop = 0;
    this.app.audio?.duck?.();
  }

  renderPanel(view) {
    const el = this.el;
    el['panel-kicker'].textContent = view.kicker || 'JOURNAL';
    el['panel-title'].textContent = view.title || '';
    el['panel-tabs'].innerHTML = view.tabs || '';
    el['panel-tabs'].hidden = !view.tabs;
    el['panel-content'].innerHTML = view.content || '';
    el['panel-footer'].innerHTML = view.footer || '';
    el['panel-card'].dataset.panel = view.type || '';
  }

  closePanel() {
    this.el['panel-layer'].hidden = true;
    this.el['panel-content'].innerHTML = '';
    this.el['panel-footer'].innerHTML = '';
    this.el['panel-tabs'].innerHTML = '';
    this.app.audio?.unduck?.();
  }

  showBootError(error) {
    this.el['boot-error'].hidden = false;
    this.el['boot-error'].textContent = `Could not start: ${error?.message || error}`;
    this.el.loading.hidden = true;
  }
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
