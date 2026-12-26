import {
  MODES, REGIONS, TOOLS, CROPS, RECIPES, BUILDINGS, ACHIEVEMENTS, VOICE_CUES, WATER_CAN_MAX,
} from './content/world.js';
import { createInitialState, normalizeSeed, assertValidStateNumbers, ensureWaterState } from './sim/state.js';
import {
  SaveStore, validateImport, exportState, canResume,
} from './sim/persistence.js';
import {
  dispatch, submitPanel, tickWorld, availableInteractions, primaryInteraction, autoProgress, emit,
} from './sim/commands.js';
import {
  advanceInvariant, resetEnteringInvariant, invariantAt, INVARIANT_EVENTS,
} from './sim/invariant.js';
import {
  formatClock, weatherAt, seasonOf, absoluteMinute, calendarRate,
} from './sim/clock.js';
import {
  activeLeads, activeScene, endingSummary, summitChecklist, endingInvitationStatus,
} from './sim/story.js';
import { achievementById } from './content/world.js';
import { evaluateAchievements } from './sim/achievements.js';
import {
  buildFilmEdit, buildPortableRecipe, validateEdit, buildSrt, cleanExportFolderNames,
  publicDescription, sanitizeCredit, hashString,
} from './sim/film-model.js';
import { scoreTimeline, scheduleTimeline } from './audio/offline-score.js';
import { AudioEngine } from './audio/audio-engine.js';
import { GameRenderer } from './render/game-render.js';
import { FilmStage } from './film/film-stage.js';
import { Shell } from './ui/shell.js';
import { renderLastEveningPanel } from './ui/endgame-panels.js';
import {
  eveningChoices, eveningPrimary, eveningInteract, eveningCeremony, eveningEndingCard, eveningStatus,
} from './sim/evening.js';
import { icon } from './ui/icons.js';
import * as THREE from 'three';
import {
  OPENING_INDEX, OPENING_UNLOCKS, openingGoal, openingFeature, openingJournalTab, openingDone,
  openingStage, ensureOpening, advanceOpening, doneOpeningState, nearFlag,
  inspectSpotNear, inspectFoundCount, markInspectSpotFound,
  EVADE_MOMENT, canOfferEvadeMoment, seedPodAtPlayer, seedPodXAt,
  seedPodTutorialSeen, markSeedPodTutorial, seedPodGiftGiven, markSeedPodGift,
} from './sim/opening.js';
import {
  renderJournal, renderMap, renderWheel, renderBuild, renderNewJourney, renderMemorials,
  renderSettings, renderTitleSettings, renderCreditPanel, renderBenchPanel, renderGaugePanel,
  renderCastPanel, renderSupperPanel, renderTunerPanel, renderModelPanel, renderOruPulsePanel, renderShelterNamePanel,
  renderPausePanel, renderShop, renderFrontier, renderSmallStories, esc, renderCatchTrayPanel,
} from './ui/panels.js';
import { generateValidatedCell } from './sim/frontier.js';
import { planWalkPath, planStationLoop, resolveStep, stationLoopThreshold } from './sim/walk-path.js';
import { ALL_INSPECT_SPOTS } from './content/anchors.js';

const params = new URLSearchParams(location.search);
const isTouchDevice = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The title card's little amble for Purl: four stops on the open paving in
// front of the bench, the red flag and the cup beside the arbor. Every point
// is walkable ground clear of the props (the first stop sits just outside the
// bench's keep-out, so she never clips the armrest); she pauses at each one
// to look at something, pick up the cup, wave or hop, then pads on.
const TITLE_AMBLE_ROUTE = [
  { x: -2.85, z: 3.7, pause: 1.0, lookAt: [-5.0, 2.55], action: 'hop' },     // in front of the bench
  { x: -2.6, z: 3.16, pause: 1.5, lookAt: [-2.05, 2.35], action: 'wave' },   // beside the red flag
  { x: -0.72, z: 3.18, pause: 2.4, lookAt: [0.25, 3.42], action: 'pickup' }, // by the cup
  { x: -1.9, z: 3.42, pause: 1.35, lookAt: null, action: 'hop' },            // back toward the arbor
];
const TITLE_AMBLE_SPEED = 1.28;

function tabOwnerId() {
  // sessionStorage survives a reload of the same tab, so that tab keeps the
  // same lease identity. Independently opened tabs start without the key and
  // receive a different owner. A slight post-reload race in pagehide cleanup
  // therefore cannot lock the player out of their own single-file session.
  const key = 'the-rain-stops-here.tab-owner';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = `tab-${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `tab-${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`;
  }
}

class RainApp {
  constructor() {
    this.ui = new Shell(this);
    this.store = new SaveStore({ owner: tabOwnerId() });
    this.audio = new AudioEngine();
    this.state = null;
    this.previewState = null;
    this.titleAmble = null;
    this.renderer = null;
    this.slots = [];
    this.profile = null;
    this.view = 'loading';
    this.panelKind = null;
    this.panelParent = null;
    this.journalTab = 'leads';
    this.mapSelection = null;
    this.wheelPreview = null;
    this.buildPlan = null;
    this.buildMode = null;
    this.specialPanel = null;
    this.signalPromptOpen = false;
    this.filmOpen = false;
    this.filmStage = null;
    this.filmEdit = null;
    this.filmTime = 0;
    this.filmPlaying = false;
    this.filmUninterrupted = true;
    this.filmReturnView = 'play';
    this.filmAudio = null;
    this.filmChunks = [];
    this.recorder = null;
    this.recording = false;
    this.filmSideKind = null;
    this.creditDraftMode = null;
    this.newJourneyDraft = null;
    this.pulseTaps = [];
    this.pulsePattern = null;
    this.pulsePhase = 1;
    this.moveTarget = null;
    this.movePath = null;
    this.moveStall = 0;
    this.moveClick = null;
    this.moveLoop = false;
    this.moveReplans = 0;
    // Side of the obstacle a held key is currently sliding around (see
    // resolveStep's slideHint): { sign, dx, dz } for the heading that chose it.
    this.slideHint = null;
    // One-time hints the first time Purl reaches the kitchen lantern, an
    // inspect spot, or an evade moment.
    this.lampLeadShown = false;
    this.inspectCueKey = null;
    this.inspectHintShown = new Set();
    this.seedPod = null;
    this.evadeCooldown = EVADE_MOMENT.firstDelay;
    this.resting = false;
    this.keys = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.stickBound = false;
    this.pointerDown = null;
    this.rowDrag = null;
    this.pendingPointers = new Set();
    this.visualTime = 0;
    this.dodge = null;
    this.exposureDamageTimer = 0;
    this.lastFrame = 0;
    this.saveTimer = 0;
    this.savePromise = null;
    this.saveQueued = false;
    this.hudTimer = 0;
    this.contextSignature = '';
    this.currentContext = null;
    this.syncSignature = '';
    this.lastWeatherId = null;
    this.lastRegion = null;
    this.gamepadState = {};
    this.windowBound = false;
    this.qaMode = params.get('qa') === 'station';
    this.qaPointerSerial = 0;
    this.qaReady = false;
    this.qaLastPanel = 'world';
    this.lastSavedLabel = null;
    this._goalVec = null;
    this._openingLastStage = -1;
  }

  async init() {
    try {
      this.ui.setLoading(12, 'Opening the local ticket desk…');
      await this.store.open();
      this.profile = await this.store.getProfile();
      this.slots = await this.store.listSlots();
      this.ui.setLoading(34, 'Setting the station stones…');
      this.previewState = createInitialState({ seed: 612, slotId: 'preview' });
      if (this.profile?.settings) Object.assign(this.previewState.settings, structuredClone(this.profile.settings));
      this.applySettingClasses(this.previewState.settings);
      this.resetTitleAmble();
      this.ui.setLoading(58, 'Waking Purl beneath the bench…');
      // Canvas-painted lettering (station name board, route board, plot
      // stakes, district signs) uses the handwritten webfonts, and canvas
      // text never waits for a font to load. Decode the faces before the
      // renderer builds the station (the constructor loads the first region)
      // so the signs never bake in a fallback during the loading screen.
      if (typeof document !== 'undefined' && document.fonts?.load) {
        await Promise.all([
          document.fonts.load('400 16px "Trattatello"'),
          document.fonts.load('400 16px "Kalam"'),
          document.fonts.load('500 16px "Kalam"'),
          document.fonts.load('600 16px "Kalam"'),
          document.fonts.load('700 16px "Kalam"'),
          document.fonts.load('800 16px "Kalam"'),
        ]).catch(() => {});
      }
      this.renderer = new GameRenderer(this.ui.el.world, this.previewState, {
        preserveDrawingBuffer: false,
      });
      // The renderer's constructor normalises the preview spawn to the west
      // edge; put Purl back on her title amble and frame the camera on her.
      this.resetTitleAmble();
      this.renderer.cameraReady = false;
      this.renderer.loadRegion('station', this.previewState);
      this.ui.setLoading(84, 'Hanging the red flag…');
      this.bindWindow();
      if (this.qaMode) {
        this.setupQaMode();
        this.ui.hideLoading();
        await this.enterPlay(this.state, { qa: true });
      } else {
        this.view = 'title';
        this.ui.hideLoading();
        this.ui.showTitle(this.slots);
        this.renderer.update(0, 0.016, this.previewState, {});
        this.renderer.canvas.dataset.drawn = 'yes';
      }
      this.ui.setLoading(100, 'Ready.');
      this.lastFrame = performance.now();
      requestAnimationFrame((now) => this.frame(now));
    } catch (error) {
      console.error(error);
      this.ui.showBootError(error);
    }
  }

  setupQaMode() {
    const seed = normalizeSeed(params.get('seed') || 612);
    const state = createInitialState({ seed, slotId: 'qa-station', mode: 'wanderer' });
    state.qa.stationFixture = true;
    state.qa.noAmbientRefill = true;
    state.calendar.opening = false;
    state.calendar.minute = 17 * 60 + 10;
    state.onboarding = { step: 4, moved: 0 };
    state.opening = doneOpeningState();
    state.station.firstEveningResolved = true;
    state.story.I.cursor = 1;
    state.tools.owned = [...new Set([...state.tools.owned, 'pick'])];
    state.tools.discovered = [...new Set([...state.tools.discovered, 'pick'])];
    // Open paving just north of the starter bed (the bed's solid rect pads to z 1.96).
    state.player.x = 6.91;
    state.player.z = 1.86;
    state.player.water = WATER_CAN_MAX;
    state.inventory.tank.charge = 2;
    this.state = state;
    this.qaReady = false;
  }

  bindWindow() {
    if (this.windowBound) return;
    this.windowBound = true;
    window.addEventListener('resize', () => {
      this.resize();
    });
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    window.addEventListener('blur', () => this.flushInput());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.flushInput();
        this.audio.suspend?.();
      } else {
        this.lastFrame = performance.now();
        this.audio.resume?.();
      }
    });
    window.addEventListener('pagehide', () => {
      if (this.state && !this.qaMode && this.view === 'play') {
        // A reload or tab close is not another live tab. Persist the current
        // state as a resumable token and release this page's lease so Continue
        // works immediately when the file or site opens again.
        this.store.markResumable(this.state).catch(() => {});
      }
    });
    const canvas = this.ui.el.world;
    canvas.addEventListener('pointerdown', (e) => this.onCanvasPointerDown(e));
    canvas.addEventListener('pointermove', (e) => this.onCanvasPointerMove(e));
    canvas.addEventListener('pointerup', (e) => this.onCanvasPointerUp(e));
    canvas.addEventListener('pointercancel', (e) => this.onCanvasPointerCancel(e));
    canvas.addEventListener('lostpointercapture', (e) => this.onCanvasPointerCancel(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.__rainRead = () => this.readQaSnapshot();
    window.__rain = {
      getState: () => this.state,
      command: (command) => this.runCommand(command),
      goto: (region) => this.debugGoto(region),
      simulate: (seconds) => this.debugSimulate(seconds),
      openPanel: (kind, data) => this.debugOpenPanel(kind, data),
    };
    this.bindStick();
  }

  resize() {
    this.renderer?.resize(window.innerWidth, window.innerHeight);
    if (this.filmOpen && this.filmStage) this.filmStage.resize(window.innerWidth, window.innerHeight);
  }

  flushInput() {
    this.keys.clear();
    this.touchMove.x = 0; this.touchMove.y = 0;
    this.clearMoveTarget();
    this.dodge = null;
    this.pointerDown = null;
    this.rowDrag = null;
    this.pendingPointers.clear();
    this.ui.el['stick-knob'].style.transform = 'translate(0px, 0px)';
  }

  async unlockAudio() {
    try {
      await this.audio.unlock();
      if (this.state) {
        this.audio.setVolumes(this.state.settings.volume);
        this.audio.setScene(this.state.player.region);
        this.audio.setWeather(weatherAt(this.state));
        this.audio.setTimeFraction(this.state.calendar.minute / 1440);
      }
    } catch (error) {
      console.warn('Audio could not unlock yet:', error);
    }
  }

  async refreshSlots() {
    this.slots = await this.store.listSlots();
  }

  // ---------- Title and journeys ----------

  openNewJourney() {
    this.newJourneyDraft = {
      mode: 'wanderer',
      seed: String(612 + Math.floor(Date.now() % 1000)),
      slot: `journey-${Date.now().toString(36)}`,
      custom: { aggression: 1, damage: 1, drops: 1, hunger: 1, daySpeed: 1, loss: 0.2 },
    };
    this.newJourneyAdvancedOpen = Boolean(this.profile?.ui?.newJourneyAdvanced);
    this.panelKind = 'new';
    this.ui.openPanel(renderNewJourney(this));
  }

  updateNewJourneyDraft(patch) {
    this.newJourneyDraft = { ...this.newJourneyDraft, ...patch };
    if (patch.mode === 'custom') this.newJourneyAdvancedOpen = true;
    if (this.panelKind === 'new' && !patch.seed && !patch.slot) this.ui.renderPanel(renderNewJourney(this));
  }

  async startNewJourney() {
    const d = this.newJourneyDraft || { mode: 'wanderer', seed: '612', slot: `journey-${Date.now().toString(36)}` };
    const seedEl = document.getElementById('new-seed');
    const slotEl = document.getElementById('new-slot');
    if (seedEl) d.seed = seedEl.value;
    if (slotEl) d.slot = slotEl.value;
    if (d.mode === 'oneWay' && !document.getElementById('oneway-confirm')?.checked) {
      this.ui.toast('One-Way Ticket needs the second confirmation before it can be punched.', 'warn');
      return;
    }
    let slotId = String(d.slot || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 48) || `journey-${Date.now().toString(36)}`;
    if (await this.store.getSlot(slotId)) {
      // Never replace an existing journey. Confirm is unnecessary because a
      // fresh, non-colliding slot is created instead.
      slotId = `${slotId.slice(0, 36)}-${Date.now().toString(36).slice(-4)}`;
    }
    const state = createInitialState({
      seed: d.seed || '612',
      mode: d.mode,
      slotId,
      runId: crypto.randomUUID?.() || `run-${Date.now().toString(36)}`,
    });
    if (this.profile) {
      state.achievements.profile = [...new Set(this.profile.achievements || [])];
      state.achievements.profileEvidence = structuredClone(this.profile.profileEvidence || []);
    }
    if (this.profile?.settings) Object.assign(state.settings, structuredClone(this.profile.settings));
    if (d.mode === 'custom') {
      state.settings.customAggression = d.custom?.aggression ?? 1;
      state.settings.customDamage = d.custom?.damage ?? 1;
      state.settings.customDrops = d.custom?.drops ?? 1;
      state.settings.customHunger = d.custom?.hunger ?? 1;
      state.settings.customDaySpeed = d.custom?.daySpeed ?? 1;
      state.settings.customLoss = d.custom?.loss ?? 0.2;
    }
    autoProgress(state);
    try {
      await this.store.create(state);
    } catch (error) {
      this.ui.toast(`Could not create the journey: ${error.message}`, 'warn');
      return;
    }
    this.newJourneyDraft = null;
    this.ui.closePanel();
    this.panelKind = null;
    this.qaMode = false;
    await this.enterPlay(state, { fromSave: false, first: true });
  }

  async continueLast() {
    await this.refreshSlots();
    const candidates = this.slots.filter((s) => ['active', 'resumable'].includes(s.status))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    if (!candidates.length) {
      this.ui.toast('No resumable journey is waiting on this device.', 'warn');
      return;
    }
    await this.openSlot(candidates[0].slotId);
  }

  async openSlot(slotId) {
    const head = await this.store.getSlot(slotId);
    if (!head) return this.ui.toast('That journey could not be found.', 'warn');
    if (head.status === 'memorial') return this.ui.toast('A memorial cannot resume.', 'warn');
    let resumed;
    try {
      if (head.status === 'resumable') {
        if (!canResume({
          status: head.status, revision: head.revision, tokenRevision: head.tokenRevision,
          run: head.runId, tokenRun: head.tokenRun, lease: head.leaseOwner || 'free',
          owner: this.store.owner,
        })) throw new Error('This continuation was already consumed.');
        resumed = await this.store.resume(slotId, this.store.owner);
      } else if (head.status === 'active') {
        if (head.leaseOwner && head.leaseOwner !== this.store.owner && head.leaseExpiresAt > Date.now()) {
          throw new Error('Another tab is still holding this journey’s lease. Close it or wait a few seconds.');
        }
        const state = structuredClone(head.state);
        Object.assign(state, {
          revision: head.revision, status: 'active', runId: head.runId,
          updatedAt: head.updatedAt, leaseOwner: head.leaseOwner, leaseExpiresAt: head.leaseExpiresAt,
        });
        resumed = await this.store.commit(state, { expectedRevision: head.revision, owner: this.store.owner });
      } else {
        throw new Error(`Journey status ${head.status} cannot resume.`);
      }
    } catch (error) {
      this.ui.toast(error.message, 'warn');
      return;
    }
    const state = await this.store.updateStateFromHead(resumed);
    this.ui.closePanel();
    this.panelKind = null;
    this.qaMode = false;
    await this.enterPlay(state, { fromSave: true });
  }

  async openTitleFilm() {
    await this.refreshSlots();
    let chosen = null;
    for (const slot of this.slots) {
      const head = await this.store.getSlot(slot.slotId);
      if (head?.state?.engine?.finalCommitted) chosen = head;
    }
    if (!chosen) {
      this.panelKind = 'message';
      this.ui.openPanel({
        kicker: 'FILM ROOM • CURTAINS CLOSED',
        title: 'No living film exists on this device yet',
        tabs: '',
        content: `<div class="empty-state"><strong>Your film comes from a real journey</strong><p>Finish any journey to screen, replay and export its cut here.</p></div>`,
        footer: `<button class="btn btn-primary" data-panel-action="close">Back to title</button>`,
      });
      return;
    }
    this.preFilmState = this.previewState;
    this.state = structuredClone(chosen.state);
    this.openFilm({ returnView: 'title' });
  }

  async openTitleSettings() {
    this.panelKind = 'title-settings';
    this.panelParent = null;
    const settings = this.previewState?.settings || this.profile?.settings || {};
    this.ui.openPanel(renderTitleSettings(settings));
  }

  async openMemorials() {
    await this.refreshSlots();
    this.panelKind = 'memorials';
    this.ui.openPanel(renderMemorials(this));
  }

  async enterPlay(state, options = {}) {
    this.state = state;
    ensureOpening(state);
    ensureWaterState(state);
    this._openingLastStage = -1;
    this.lampLeadShown = false;
    this.inspectCueKey = null;
    this.inspectHintShown = new Set();
    this.seedPod = null;
    this.evadeCooldown = EVADE_MOMENT.firstDelay;
    this.resting = false;
    this.view = 'play';
    this.ui.hideTitle();
    this.ui.showHUD(true);
    this.renderer.state = state;
    this.renderer.world.normalizePlayerPosition(state);
    this.renderer.loadRegion(state.player.region, state);
    this.resize();
    this.syncSignature = '';
    this.contextSignature = '';
    this.visualTime = 0;
    this.lastWeatherId = null;
    this.lastRegion = state.player.region;
    this.syncRendererState(true);
    this.ui.setSaveStamp('saved', options.fromSave ? 'journey resumed' : 'new ticket stamped');
    this.updateHudNow(true);
    this.updateGoalBubble();
    // One quiet line to open the evening; the guide card and the ring do the rest.
    if (options.first && openingStage(state)?.id === 'wake') {
      setTimeout(() => {
        if (this.state === state && this.view === 'play' && openingStage(state)?.id === 'wake') {
          this.ui.toast('Purl wakes at the Last Platform. A red flag waits on the pole.', 'info', 4800);
        }
      }, 500);
    }
    if (!this.qaMode) {
      this.unlockAudio().then(() => {
        this.audio.startScore(this.regionMotif(state.player.region));
      });
      this.scheduleSave(120);
    }
    this.qaReady = true;
    if (state.invariant.inRoom && !this.qaMode) {
      this.enterInvariant({ resume: true });
    }
  }

  regionMotif(region) {
    return {
      station: 'house', ward: 'watch', canopy: 'herd', lungworks: 'watch',
      salt: 'flower', orchard: 'flower', engine: 'converge',
      sound: 'answer', northIce: 'watch', southCoast: 'house',
    }[region] || 'watch';
  }

  scheduleSave(delay = 350) {
    if (this.qaMode || !this.state) return;
    clearTimeout(this.saveTimerHandle);
    this.saveTimerHandle = setTimeout(() => { this.saveNow().catch(() => {}); }, delay);
    this.ui.setSaveStamp('saving', 'ticket in press');
  }

  async saveNow(options = {}) {
    const quiet = Boolean(options && options.quiet);
    if (this.qaMode || !this.state || this.view === 'title' || this.view === 'loading') return;
    if (this.state.status === 'memorial') return;
    if (this.savePromise) {
      this.saveQueued = true;
      return this.savePromise;
    }
    if (!quiet) this.ui.setSaveStamp('saving', 'ticket in press');
    this.savePromise = (async () => {
      try {
        await this.store.commit(this.state, { expectedRevision: this.state.revision, owner: this.store.owner });
        await this.refreshSlots();
        if (!quiet) this.ui.setSaveStamp('saved', 'ticket stamped');
        this.lastSavedLabel = this.state.updatedAt;
        if (this.state.achievements.profile?.length || this.state.achievements.profileEvidence?.length) {
          this.profile = {
            ...(this.profile || { id: 'profile' }),
            achievements: [...new Set([...(this.profile?.achievements || []), ...(this.state.achievements.profile || [])])],
            filmHistory: this.profile?.filmHistory || [],
            profileEvidence: structuredClone(this.state.achievements.profileEvidence || this.profile?.profileEvidence || []),
            settings: this.state.settings,
          };
          await this.store.saveProfile(this.profile);
        }
      } catch (error) {
        console.warn('Save failed:', error);
        this.ui.setSaveStamp('error', 'ticket not stamped');
        this.ui.toast(`Save paused at a safe boundary: ${error.message}`, 'warn', 5200);
        if (String(error.message).includes('memorial')) this.ui.toast('That journey is a memorial and cannot resume.', 'warn');
      } finally {
        this.savePromise = null;
        if (this.saveQueued) {
          this.saveQueued = false;
          this.scheduleSave(40);
        }
      }
    })();
    return this.savePromise;
  }

  async returnToTitle() {
    if (this.recording) {
      this.ui.toast('Stop the film capture before leaving the screening room.', 'warn');
      return;
    }
    await this.saveNow();
    if (this.state && this.state.status === 'active' && !this.qaMode) {
      try {
        await this.store.markResumable(this.state);
        await this.refreshSlots();
      } catch (error) {
        console.warn('Could not mark continuation:', error);
      }
    }
    this.audio.stopScore?.();
    this.ui.closePanel();
    this.ui.showHUD(false);
    this.ui.hideTitle();
    this.panelKind = null;
    this.view = 'title';
    this.previewState = createInitialState({ seed: this.state?.seed ?? 612, slotId: 'preview' });
    if (this.profile?.settings) Object.assign(this.previewState.settings, structuredClone(this.profile.settings));
    this.applySettingClasses(this.previewState.settings);
    this.resetTitleAmble();
    this.renderer.state = this.previewState;
    // Snap the follow camera to the title amble instead of sweeping across the valley.
    this.renderer.cameraReady = false;
    this.renderer.loadRegion('station', this.previewState);
    this.ui.showTitle(this.slots);
  }

  // ---------- Title-screen amble ----------
  // Purl potters about while the title card is up: she walks between the four
  // spots above, turns to look at the bench, the flag or the cup, picks
  // something up, waves at the flag and hops. Time-based and deterministic;
  // it only runs while `this.view === 'title'` and stops the moment play starts.
  resetTitleAmble() {
    const stop = TITLE_AMBLE_ROUTE[0];
    const player = this.previewState.player;
    player.x = stop.x;
    player.z = stop.z;
    player.yaw = Math.atan2(stop.lookAt[0] - stop.x, stop.lookAt[1] - stop.z);
    player.carrying = null;
    // Empty hands until she picks something up on the title card: the play
    // rule would otherwise raise her arms for the full watering can.
    if (player.water) {
      player.water = 0;
      if (this.previewState.inventory?.tank) this.previewState.inventory.tank.charge = 0;
    }
    if (this.previewState.tools) this.previewState.tools.selected = 'pole';
    this.titleAmble = { leg: 0, phase: 'pause', t: 0, acted: false, carrying: false };
    return this.titleAmble;
  }

  stepTitleAmble(dt) {
    const route = TITLE_AMBLE_ROUTE;
    const player = this.previewState.player;
    const amble = this.titleAmble || this.resetTitleAmble();
    const purl = this.renderer?.purl?.userData;
    const turn = (target, rate) => {
      const delta = Math.atan2(Math.sin(target - (player.yaw || 0)), Math.cos(target - (player.yaw || 0)));
      const turned = (player.yaw || 0) + delta * (1 - Math.exp(-rate * dt));
      player.yaw = Math.atan2(Math.sin(turned), Math.cos(turned));
    };
    amble.t += dt;
    let vx = 0, vz = 0;
    if (amble.phase === 'walk') {
      const from = route[amble.leg];
      const to = route[(amble.leg + 1) % route.length];
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const dist = Math.hypot(dx, dz) || 1e-4;
      const dur = dist / TITLE_AMBLE_SPEED;
      const u = Math.min(1, amble.t / dur);
      // Ease in and out of each stroll so she leans into the walk and settles at a stop.
      const eased = u * u * (3 - 2 * u);
      player.x = from.x + dx * eased;
      player.z = from.z + dz * eased;
      const pace = (6 * u * (1 - u) * dist) / dur;
      vx = (dx / dist) * pace;
      vz = (dz / dist) * pace;
      turn(Math.atan2(dx, dz), 11);
      if (u >= 1) {
        amble.leg = (amble.leg + 1) % route.length;
        amble.phase = 'pause';
        amble.t = 0;
        amble.acted = false;
        amble.carrying = false;
        if (player.carrying) player.carrying = null;
      }
    } else {
      const stop = route[amble.leg];
      const next = route[(amble.leg + 1) % route.length];
      if (stop.lookAt && amble.t < stop.pause - 0.35) {
        turn(Math.atan2(stop.lookAt[0] - player.x, stop.lookAt[1] - player.z), 7);
      } else {
        // Turn toward the next stop just before setting off again.
        turn(Math.atan2(next.x - player.x, next.z - player.z), 9);
      }
      if (!amble.acted && amble.t >= 0.4) {
        amble.acted = true;
        if (stop.action === 'pickup') {
          amble.carrying = true;
          player.carrying = 'cup';
          purl?.hop?.();
        } else if (stop.action === 'wave') {
          purl?.wave?.();
        } else if (stop.action === 'hop') {
          purl?.hop?.();
        }
      }
      if (amble.carrying && amble.t >= 0.4 + 1.25) {
        amble.carrying = false;
        if (player.carrying) player.carrying = null;
        purl?.hop?.();
      }
      if (amble.t >= stop.pause) {
        amble.phase = 'walk';
        amble.t = 0;
        amble.acted = false;
      }
    }
    return { vx, vz };
  }

  // ---------- Main loop and play ----------

  frame(now) {
    const realDt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    try {
      if (this.filmOpen) {
        // The film room can open over the title or over play; its stage needs
        // the frame clock in both cases.
        this.updateFilm(realDt);
      } else if (this.view === 'title') {
        this.visualTime += realDt;
        const input = this.stepTitleAmble(realDt);
        this.renderer.update(this.visualTime, realDt, this.previewState, input);
      } else if (this.view === 'play') {
        const paused = Boolean(this.panelKind || this.ui.isDialogueOpen() || this.signalPromptOpen || this.resting);
        if (!paused) {
          this.stepPlay(realDt);
          this.saveHeartbeat(realDt);
        } else {
          this.renderer.update(this.visualTime, 0, this.state, { vx: 0, vz: 0 });
          this.updateHud(false);
        }
      } else if (this.view === 'invariant') {
        const paused = Boolean(this.panelKind || this.ui.isDialogueOpen());
        if (!paused) {
          this.stepInvariant(realDt);
          this.saveHeartbeat(realDt);
        } else {
          this.renderer.renderInvariant(this.state);
        }
        this.updateHud(false);
      } else if (this.view === 'memorial') {
        this.renderer.update(this.visualTime, 0, this.state || this.previewState, { vx: 0, vz: 0 });
      }
    } catch (error) {
      // One report per distinct message per few seconds: a repeatable fault
      // must not fill the screen with identical toasts.
      const message = String(error?.message || error);
      const nowMs = performance.now();
      this.frameErrorLog ||= {};
      if (nowMs - (this.frameErrorLog[message] || 0) > 8000) {
        this.frameErrorLog[message] = nowMs;
        console.error('Frame error:', error);
        this.ui.toast(`A small snag in the frame: ${message}`, 'warn', 4200);
      }
      this.lastFrame = performance.now();
    }
    requestAnimationFrame((next) => this.frame(next));
  }

  saveHeartbeat(realDt) {
    if (this.qaMode || !this.state || this.state.status !== 'active') return;
    this.saveTimer += realDt;
    if (this.saveTimer >= 5.5) {
      this.saveTimer = 0;
      // Routine heartbeat saves stay silent: the save tick is for actions, not
      // a dot blinking every five seconds while the keeper stands still.
      this.saveNow({ quiet: true }).catch(() => {});
    }
  }

  stepPlay(dt) {
    const state = this.state;
    const world = this.renderer.world;
    world.updateAccess(state);
    let ix = this.touchMove.x + (this.padMove?.x || 0);
    let iz = this.touchMove.y + (this.padMove?.y || 0);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
    const mag = Math.hypot(ix, iz);
    if (mag > 1) { ix /= mag; iz /= mag; }
    const manual = Math.hypot(ix, iz) > 0.08;
    if (manual && (this.moveTarget || this.movePath || this.moveStall || this.moveLoop || this.moveClick)) this.clearMoveTarget();
    let vx = 0, vz = 0;
    let actualVx = 0, actualVz = 0;
    if (!this.buildMode) {
      const padMag = Math.hypot(this.padMove?.x || 0, this.padMove?.y || 0);
      const sprintHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Math.hypot(this.touchMove.x, this.touchMove.y) > 0.82 || padMag > 0.82;
      const running = sprintHeld;
      const speed = running ? 4.55 : 2.4;
      if (manual) {
        vx = ix * speed; vz = iz * speed;
      } else if (this.moveTarget) {
        // Follow the planned walk path one waypoint at a time; the last
        // waypoint is the clicked destination (or the nearest reachable spot).
        if (!Array.isArray(this.movePath)) this.movePath = [];
        while (this.movePath.length > 0 && Math.hypot(this.movePath[0].x - state.player.x, this.movePath[0].z - state.player.z) < 0.2) this.movePath.shift();
        const remaining = Math.hypot(this.moveTarget.x - state.player.x, this.moveTarget.z - state.player.z);
        if (this.movePath.length === 0 && remaining < 0.14) {
          this.clearMoveTarget();
        } else {
          const wp = this.movePath.length ? this.movePath[0] : this.moveTarget;
          const dx = wp.x - state.player.x;
          const dz = wp.z - state.player.z;
          const distance = Math.hypot(dx, dz);
          if (distance >= 1e-4) {
            // Holding sprint (Shift, a hard push on the touch ring, or a gamepad stick) hurries along the planned path too.
            const step = Math.min(distance, (sprintHeld ? 4.4 : 2.8) * dt);
            vx = dx / distance * step / Math.max(dt, 1e-5);
            vz = dz / distance * step / Math.max(dt, 1e-5);
          }
        }
      }
      if (this.dodge) {
        this.dodge.time -= dt;
        const jump = Math.min(5.18 * dt, this.dodge.remaining);
        vx += this.dodge.x * 5.18;
        vz += this.dodge.z * 5.18;
        this.dodge.remaining -= jump;
        if (this.dodge.time <= 0 || this.dodge.remaining <= 0.01) this.dodge = null;
      }
      const oldX = state.player.x, oldZ = state.player.z;
      const dx = vx * dt, dz = vz * dt;
      // One resolved step: the Last Platform seam wrap, axis slides around
      // gates and beds, a head-on edge around the face of an object, and an
      // escape when Purl's current spot is itself blocked (see resolveStep).
      // While the heading holds, keep the side the last head-on slide chose so
      // a held key cannot flip-flop between two neighbouring blockers; a free
      // step or a turn drops the hint.
      const stepLen = Math.hypot(dx, dz);
      let slideHint = 0;
      if (stepLen > 1e-6 && this.slideHint) {
        const along = (dx * this.slideHint.dx + dz * this.slideHint.dz) / stepLen;
        if (along > 0.9) slideHint = this.slideHint.sign;
        else this.slideHint = null;
      }
      const step = resolveStep(world, { x: oldX, z: oldZ }, { x: oldX + dx, z: oldZ + dz }, state, { slideHint });
      if (step.slid && step.slideSign && stepLen > 1e-6) {
        this.slideHint = { sign: step.slideSign, dx: dx / stepLen, dz: dz / stepLen };
      } else if (!(step.blocked && step.moved === 0)) {
        this.slideHint = null;
      }
      const nx = step.x, nz = step.z;
      const wrapDx = step.wrapDx || 0;
      state.player.x = nx;
      state.player.z = nz;
      if (wrapDx) this.onStationWrap(wrapDx);
      const walked = step.moved;
      actualVx = wrapDx ? (nx - wrapDx - oldX) / Math.max(dt, 1e-5) : (nx - oldX) / Math.max(dt, 1e-5);
      actualVz = (nz - oldZ) / Math.max(dt, 1e-5);
      if (state.onboarding && Number.isFinite(state.onboarding.moved)) {
        state.onboarding.moved += walked;
      }
      if (Math.hypot(vx, vz) > 0.1) {
        state.player.yaw = Math.atan2(vx, vz);
        state.player.lastMovedMinute = absoluteMinute(state.calendar);
      }
      // A blocked click-path route is re-planned once, then abandoned cleanly.
      // Progress is measured over a short window by where Purl actually got
      // to: resolveStep reports a full-length slide every frame even while she
      // orbits a blocking corner without getting anywhere, so a test built on
      // the nominal step length could never see that stall. Covering less
      // than a third of a metre in roughly half a second is a stall.
      if (this.moveTarget && Math.hypot(vx, vz) * dt > 1e-4) {
        if (wrapDx || this.moveStallX == null) {
          this.moveStallX = nx;
          this.moveStallZ = nz;
          this.moveStall = 0;
        } else if (Math.hypot(nx - this.moveStallX, nz - this.moveStallZ) > 0.3) {
          this.moveStallX = nx;
          this.moveStallZ = nz;
          this.moveStall = 0;
        } else {
          this.moveStall += dt;
          if (this.moveStall > 0.55) {
            this.moveStall = 0;
            this.moveStallX = null;
            this.moveStallZ = null;
            const again = this.moveLoop && this.moveClick ? this.moveClick : this.moveTarget;
            const replanned = this.moveReplans < 1 && this.setMoveTarget(again.x, again.z, { silent: true, loop: this.moveLoop });
            if (!replanned) {
              this.clearMoveTarget();
            } else {
              this.moveReplans += 1;
            }
          }
        }
      } else {
        this.moveStall = 0;
        this.moveStallX = null;
        this.moveStallZ = null;
      }
      state.player.sheltered = this.isSheltered(state);
      const enteredRegion = world.regionAt(state.player.x, state.player.z);
      if (enteredRegion && enteredRegion !== state.player.region) {
        state.player.region = enteredRegion;
        state.player.corridorLabel = null;
        this.renderer.loadRegion(enteredRegion, state);
        this.audio.setScene?.(enteredRegion);
        this.audio.startScore?.(this.regionMotif(enteredRegion));
        this.lastWeatherId = null;
        this.contextSignature = '';
        // The region chip greets the new district on arrival; no double toast.
        this.scheduleSave(80);
      } else {
        state.player.corridorLabel = enteredRegion ? null : world.nearestConnectionLabel(state.player.x, state.player.z);
      }
      this.maybeLampLead();
      this.updateInspectCue();
      this.updateEvadeMoment(dt);
    }
    this.pollGamepad();
    // Tick the single canonical clock, agronomy, weather and story timers.
    const wasSignal = state.calendar.signalPending;
    const tick = tickWorld(state, dt);
    this.processWorldEvents(tick.events || []);
    if (!wasSignal && state.calendar.signalPending && !state.engine.lastEveningBegun) {
      this.openSignalPrompt();
    }
    // First evening: the 18:12 ceremony opens once Purl reaches the flag.
    if (state.calendar.signalPending && !state.station.firstEveningResolved
      && !this.signalPromptOpen && !this.ui.isDialogueOpen() && !this.panelKind && nearFlag(state)) {
      this.openSignalPrompt();
    }
    this.applyWeatherExposure(dt);
    this.visualTime += dt;
    // The feet and the step sound follow what actually moved this frame, so
    // walking into a wall or a closed gate does not march in place.
    this.renderer.update(this.visualTime, dt, state, { vx: actualVx, vz: actualVz });
    // A soft footstep on each half-stride keeps the feet and the walk in step.
    const loopPhase = this.renderer.purl?.userData?.walkPhase || 0;
    const loopStep = Math.floor(loopPhase / Math.PI);
    if (loopStep !== this.stepSoundIndex) {
      this.stepSoundIndex = loopStep;
      if (Math.hypot(actualVx, actualVz) > 0.3) this.audio.sfx?.('step');
    }
    this.syncRendererState(false);
    this.advanceOnboarding();
    this.updateHud(false);
    this.updateGoalBubble();
    const weather = weatherAt(state);
    const weatherId = `${weather.id}:${state.player.region}`;
    if (weatherId !== this.lastWeatherId) {
      this.lastWeatherId = weatherId;
      this.audio.setWeather?.(weather);
      this.audio.setScene?.(state.player.region);
      this.audio.setTimeFraction?.(state.calendar.minute / 1440);
    }
    if (this.buildMode) this.updateBuildGhost();
  }

  openingAllows(feature) {
    return !this.state || openingFeature(this.state, feature);
  }

  // Advance the guided opening (see sim/opening.js) and celebrate each beat
  // that just completed. Out-of-order play is caught up here, one beat at a
  // time, with a short chime for the moments that hand a feature over.
  advanceOnboarding() {
    const s = this.state;
    if (!s) return;
    const res = advanceOpening(s);
    if (!res.finished.length) return;
    for (const id of res.finished) {
      const line = OPENING_UNLOCKS[id];
      if (line) {
        this.ui.toast(line, 'achievement', 3000);
        this.audio.sfx?.('chime');
      }
    }
    this.updateHudNow(true);
  }

  // Project the current goal onto the HUD: ring on the ground, icon bubble
  // above the anchor, and nothing at all once the opening is finished.
  updateGoalBubble() {
    const state = this.state;
    const ui = this.ui;
    if (!state || !ui?.setGoalBubble) return;
    if (this.view !== 'play' || !this.renderer?.camera) {
      ui.setGoalBubble(null);
      return;
    }
    // The rolling seed-pod borrows the ground ring as its marker while it is
    // on the tiles (it wins over the distant goal hint, never over a click).
    const quietRing = Boolean(this.panelKind || ui.isDialogueOpen());
    if (this.seedPod && !quietRing && !this.moveTarget) {
      this.renderer.setSeedPodMarker?.(this.seedPod.x, EVADE_MOMENT.laneZ);
    }
    const goal = openingGoal(state);
    if (!goal) {
      this._openingLastStage = -1;
      ui.setGoalBubble(null);
      if (this.seedPod && !this.moveTarget && !this.panelKind && !ui.isDialogueOpen()) {
        this.renderer.setSeedPodMarker?.(this.seedPod.x, EVADE_MOMENT.laneZ);
      } else if (!this.moveTarget) {
        this.renderer.setTargetMarker?.(NaN, NaN);
      }
      return;
    }
    const a = this.renderer.anchors?.[`${goal.target.region}:${goal.target.anchorId}`];
    const x = a ? a.x : goal.target.x;
    const z = a ? a.z : goal.target.z;
    const y = (a && Number.isFinite(a.y) ? a.y : (this.renderer.world?.groundHeightAt?.(x, z) ?? 0));
    const px = state.player.x, pz = state.player.z;
    const dist = Math.hypot(px - x, pz - z);
    const quiet = Boolean(this.panelKind || ui.isDialogueOpen());
    // The ground ring marks the next verb unless a click target or the rolling
    // seed-pod already owns it.
    if (!quiet && !this.moveTarget && !this.seedPod && dist > 1.6) this.renderer.setTargetMarker?.(x, z);
    if (quiet || dist <= 1.6) {
      ui.setGoalBubble(null);
      return;
    }
    if (!this._goalVec) this._goalVec = new THREE.Vector3();
    const cam = this.renderer.camera;
    this._goalVec.set(x, y + 1.15, z).project(cam);
    const w = window.innerWidth, h = window.innerHeight;
    const sx = (this._goalVec.x * 0.5 + 0.5) * w;
    const sy = (-this._goalVec.y * 0.5 + 0.5) * h;
    if (this._goalVec.z >= 1) { ui.setGoalBubble(null); return; }
    const onScreen = sx > 16 && sx < w - 16 && sy > 40 && sy < h - 60;
    if (onScreen) ui.setGoalBubble({ icon: goal.icon, key: `${goal.id}`, x: sx, y: sy, edge: false });
    else {
      // Off screen: the same bubble waits at the edge of the view, pointing the way.
      const ex = Math.min(w - 56, Math.max(56, sx));
      const ey = Math.min(h - 96, Math.max(96, sy));
      ui.setGoalBubble({ icon: goal.icon, key: `${goal.id}`, x: ex, y: ey, edge: true });
    }
  }

  leadChipHidden() {
    try {
      return matchMedia('(pointer: coarse)').matches || window.innerWidth <= 800;
    } catch {
      return false;
    }
  }

  isSheltered(state) {
    const r = state.player.region;
    const x = state.player.x, z = state.player.z;
    const anchorDistance = (id) => {
      const a = this.renderer.anchor(r, id);
      return a ? Math.hypot(x - a.x, z - a.z) : 999;
    };
    if (r === 'station') return anchorDistance('shelter') < 4.4 || anchorDistance('greenhouse') < 4.2 || anchorDistance('kettle') < 4.2;
    if (r === 'ward') return anchorDistance('ledge') < 3.6 || anchorDistance('liftDial') < 3.2;
    if (r === 'canopy') return anchorDistance('shelter') < 4.0 || anchorDistance('rill') < 3.4;
    if (r === 'lungworks') return anchorDistance('heat') < 3.8 || anchorDistance('drum') < 3.2;
    if (r === 'salt') return anchorDistance('bench') < 4.0 || anchorDistance('gallery') < 3.6;
    if (r === 'orchard') return anchorDistance('tuner') < 3.5 || anchorDistance('casts') < 4.0;
    if (r === 'engine') return anchorDistance('summit') < 4.4 || anchorDistance('model') < 3.4;
    return false;
  }

  applyWeatherExposure(dt) {
    const state = this.state;
    const mode = MODES[state.mode] || MODES.wanderer;
    if (state.player.exposure >= 99.5 && !state.player.sheltered) {
      this.exposureDamageTimer += dt;
      if ((state.mode === 'wild' || state.mode === 'oneWay') && this.exposureDamageTimer >= 12) {
        this.exposureDamageTimer = 0;
        state.player.health = Math.max(0, state.player.health - Math.max(0.5, mode.damage));
        this.ui.toast('Exposure bites. Find dry shelter or a warm room.', 'warn');
        if (state.player.health <= 0.001) this.handleDefeat();
      }
    } else {
      this.exposureDamageTimer = 0;
    }
  }

  async handleDefeat() {
    const state = this.state;
    const mode = MODES[state.mode] || MODES.wanderer;
    if (state.mode === 'oneWay') {
      state.status = 'memorial';
      state.player.health = 0;
      state.film.ledger.push({
        id: `evt-${state.film.ledger.length + 1}`, type: 'oneway_defeat', day: state.calendar.day,
        minute: state.calendar.minute, region: state.player.region, seed: state.seed, mode: state.mode,
      });
      try {
        await this.store.markMemorial(state.slotId, state);
      } catch (error) {
        console.warn(error);
      }
      this.flushInput();
      this.view = 'memorial';
      this.ui.showHUD(false);
      this.panelKind = 'memorials';
      await this.refreshSlots();
      this.ui.openPanel(renderMemorials(this));
      return;
    }
    const loss = mode.loss ?? 0.2;
    const lost = {};
    for (const [id, amount] of Object.entries(state.inventory.ingredients)) {
      const take = Math.floor(amount * loss);
      if (take > 0) {
        lost[id] = take;
        state.inventory.ingredients[id] -= take;
        state.inventory.dryStorage[id] = Math.max(0, (state.inventory.dryStorage[id] || 0) - take);
      }
    }
    state.player.health = 6;
    state.player.energy = 45;
    state.player.hunger = Math.max(35, state.player.hunger);
    state.player.exposure = 0;
    state.player.wet = 0;
    state.player.region = 'station';
    const recovery = this.renderer.world.spawn('station');
    state.player.x = recovery.x;
    state.player.z = recovery.z;
    state.player.sheltered = true;
    state.player.satchelLost = lost;
    this.clearMoveTarget();
    this.renderer.focusRegion('station', state, { teleport: false });
    this.audio.setScene?.('station');
    this.syncSignature = '';
    this.syncRendererState(true);
    emit(state, 'ordinary_recovery', { lost });
    this.scheduleSave(50);
    this.ui.toast(`Purl wakes safe under the bench. Lost at the edge: ${Object.keys(lost).length ? Object.keys(lost).join(', ') : 'nothing important'}.`, 'warn', 5200);
  }

  stepInvariant(dt) {
    const state = this.state;
    const events = advanceInvariant(state, dt * 60);
    for (const event of events) {
      if (event.type === 'invariant-event') {
        this.ui.toast(event.caption || '', 'info', 2100);
        if (event.id === 'laugh') this.audio.sfx?.('laugh');
        else if (event.id === 'bird') this.audio.sfx?.('bird');
        else if (event.id === 'pressure') this.audio.sfx?.('kettle');
        else if (event.id === 'drop') this.audio.sfx?.('water');
        else if (event.id === 'handle') this.audio.sfx?.('door');
        if (event.id === 'turnover') state.invariant.turnoverWitnessed = true;
      } else if (event.type === 'invariant-complete') {
        if (!state.invariant.fullMinuteWitnessed) {
          state.invariant.fullMinuteWitnessed = true;
          state.invariant.completed = true;
          const res = dispatch(state, { type: 'invariant', action: 'complete', commandId: `inv-complete-${state.invariant.loops}` });
          if (res.ok) {
            this.showAchievementToasts(res.achievements || []);
            emit(state, 'invariant_complete', { loop: state.invariant.loops });
          }
          this.ui.toast('The hand passes 12 and ticks 18:12. One complete turnover.', 'achievement', 4400);
          this.scheduleSave(50);
        }
      }
    }
    this.renderer.renderInvariant(state);
  }

  enterInvariant({ resume = false } = {}) {
    const state = this.state;
    if (!state) return;
    if (!resume) resetEnteringInvariant(state);
    state.invariant.inRoom = true;
    this.view = 'invariant';
    this.ui.showHUD(true);
    this.renderer.enterInvariant(state);
    this.resize();
    this.audio.setScene?.('invariant');
    this.clearMoveTarget();
    this.contextSignature = '';
    this.updateHud(true);
    this.ui.toast('The Invariant. Outside time is frozen.', 'info', 3200);
    this.scheduleSave(100);
  }

  async leaveInvariant() {
    const state = this.state;
    const res = dispatch(state, { type: 'invariant', action: 'leave', commandId: `inv-leave-${state.invariant.exits || 0}-${state.commandCounters.total}` });
    state.invariant.inRoom = false;
    this.view = 'play';
    this.renderer.leaveInvariant();
    this.resize();
    this.contextSignature = '';
    this.visualTime = 0;
    this.audio.setScene?.(state.player.region);
    await this.handleResult(res);
    this.updateHud(true);
    this.scheduleSave(80);
  }

  invariantTrace() {
    const state = this.state;
    const action = state.invariant.tactileTrace ? 'compare_tick' : 'tactile_trace';
    this.runCommand({ type: 'invariant', action });
  }

  async invariantMenu() {
    if (this.ui.isDialogueOpen()) return;
    const state = this.state;
    const choices = [
      { id: 'trace', label: state.invariant.tactileTrace ? 'Take the trace again' : 'Take the tactile trace' },
      { id: 'compare', label: 'Compare to the station tick' },
      { id: 'wait', label: 'Wait a turnover' },
      { id: 'leave', label: 'Step back' },
    ];
    const pick = await this.ui.showDialogue({ speaker: 'The Invariant', text: 'The second hand is almost vertical. Compare, watch or leave.', choices });
    if (pick === 'trace' || pick === 'compare') this.runCommand({ type: 'invariant', action: pick === 'compare' ? 'compare_tick' : 'tactile_trace' });
    else if (pick === 'leave') this.leaveInvariant();
    else if (pick === 'wait') this.ui.toast('Sixty steps a second. Nothing changes.', 'info');
  }

  openSignalPrompt({ walk = false } = {}) {
    if (this.signalPromptOpen || this.qaMode) return;
    if (this.panelKind) this.closePanel();
    if (this.ui.isDialogueOpen()) return;
    const state = this.state;
    // The first 18:12 is a small ceremony at the pole. If Purl is elsewhere,
    // do not offer the choices from afar: point her to the flag (and walk
    // there when the banner button asks) so the guide, the banner and the
    // dialogue all agree. The prompt opens on arrival (see stepPlay).
    if (state?.calendar?.signalPending && !state?.station?.firstEveningResolved && !nearFlag(state)) {
      const flagAnchor = this.renderer.anchors?.['station:flag'];
      if (walk && flagAnchor) {
        this.setMoveTarget(flagAnchor.x, flagAnchor.z, { loop: false, silent: true });
        this.ui.toast('18:12. Walking to the red flag.', 'info', 3000);
      } else {
        this.ui.toast('18:12. Walk to the red flag.', 'info', 3600);
      }
      return;
    }
    this.signalPromptOpen = true;
    this.flushInput();
    this.ui.showDialogue({
      speaker: '18:12 • The Last Platform',
      text: '18:12. The flag waits at the socket.',
      choices: [
        { id: 'raise', label: 'Raise the flag' },
        { id: 'observe', label: 'Watch' },
        { id: 'decline', label: 'Leave it folded' },
      ],
    }).then(async (choice) => {
      this.signalPromptOpen = false;
      if (choice) await this.runCommand({ type: 'resolve_signal', action: choice });
    });
  }

  async offerFinalGesture() {
    if (this.ui.isDialogueOpen() || this.state.engine.finalCommitted) return;
    this.flushInput();
    const canPass = Boolean(this.state.engine.graduationNear);
    const ev = eveningStatus(this.state);
    const company = ev.guestCount
      ? `${ev.guestCount}/${ev.guestTotal} guests, ${ev.lanternCount}/4 lanterns lit.`
      : 'No guests yet.';
    const latch = this.state.engine.inspectionClear ? 'Latch ready.' : 'Latch closed.';
    const pick = await this.ui.showDialogue({
      speaker: '18:12 • The Last Evening',
      text: `${company} ${latch} What does Purl do?`,
      choices: [
        { id: 'raise', label: 'Raise the flag' },
        { id: 'pass', label: 'Pass the pole', detail: canPass ? '' : 'Needs a trained keeper', disabled: !canPass },
        { id: 'rest', label: 'Let the evening arrive' },
        { id: 'prepare', label: 'Prepare first' },
      ],
    });
    if (pick === 'prepare') {
      this.openSpecialPanel('summit_open');
      return;
    }
    if (pick) await this.runCommand({ type: 'interact', anchor: 'flag', choice: `final_${pick}` });
  }

  // ---------- Context and primary actions ----------

  computeContext() {
    const state = this.state;
    if (!state) return { kind: 'none', label: 'Look around' };
    // A panel, dialogue or the film room owns the screen. The world prompt
    // underneath it rests instead of lingering: the travel map must not keep
    // "Open the travel map" showing behind itself, and a paused menu shows no
    // stale verb from the platform.
    if (this.panelKind || this.filmOpen || this.ui.isDialogueOpen()) {
      return { kind: 'none', label: '', shortLabel: 'Use', glyph: '✦', enabled: false };
    }
    if (this.view === 'invariant') {
      return {
        kind: 'invariant', label: state.invariant.tactileTrace ? 'Compare the pressure sound (E) • C for options' : 'Rest a hand on the warm sill (E) • C for options',
        shortLabel: state.invariant.tactileTrace ? 'Compare' : 'Trace', glyph: '◉', enabled: true,
      };
    }
    if (this.buildMode) {
      const plan = BUILDINGS[this.buildMode.planId];
      return { kind: 'build', label: `${this.buildValid ? 'Place' : 'Blocked:'} ${plan?.name || 'plan'} • R rotate • Esc cancel`, shortLabel: 'Place', glyph: '⌂', enabled: this.buildValid };
    }
    const x = state.player.x, z = state.player.z;
    // Nearest garden square takes priority when physically close.
    if (state.player.region === 'station') {
      // The raised beds are solid, so the closest a body can stand to a square
      // centre is ~1.3-1.45 m. Give each square a reach of 1.95 m so every rim
      // (north, west, east and south) offers its own Plant / Water / Harvest
      // prompt, not just the north edge right in front of squares 1 and 2.
      let nearest = null, best = 1.95;
      for (const plot of state.plots) {
        if (!plot.unlocked) continue;
        const d = Math.hypot(x - plot.x, z - plot.z);
        if (d < best) { best = d; nearest = plot; }
      }
      if (nearest) {
        const prefix = this.selectedSeed();
        if (nearest.plant) {
          const crop = CROPS[nearest.plant.cropId];
          if (nearest.plant.growth >= 1) {
            return { kind: 'plot', plotId: nearest.id, action: 'harvest', label: `Harvest ${crop.name} • square ${nearest.index + 1}`, shortLabel: 'Harvest', glyph: '♧', enabled: true };
          }
          const wateredToday = nearest.lastWateredDay === state.calendar.day;
          if (wateredToday) {
            return {
              kind: 'plot', plotId: nearest.id, action: 'inspect', wateredToday: true,
              label: `${crop.name} watered today • square ${nearest.index + 1}`, shortLabel: 'Watered', glyph: '◒',
              enabled: false, reason: 'This square was watered today. It will drink again tomorrow.',
            };
          }
          if (state.player.water > 0) {
            return { kind: 'plot', plotId: nearest.id, action: 'water', label: `Water ${crop.name} • square ${nearest.index + 1}`, shortLabel: 'Water', glyph: '◒', enabled: true };
          }
          return { kind: 'plot', plotId: nearest.id, action: 'inspect', label: `Inspect ${crop.name}; watering can empty`, shortLabel: 'Inspect', glyph: '⌕', enabled: false, reason: 'Refill the can at the gutter or rain tank.' };
        }
        if (prefix) {
          return { kind: 'plot', plotId: nearest.id, action: 'plant', label: `Plant ${CROPS[prefix].name} • square ${nearest.index + 1}`, shortLabel: 'Plant', glyph: '✦', enabled: true };
        }
        return { kind: 'plot', plotId: nearest.id, action: 'inspect', label: `Inspect open square ${nearest.index + 1}`, shortLabel: 'Inspect', glyph: '⌕', enabled: false, reason: 'Choose a seed with stock in the journal garden tab.' };
      }
    }
    let anchorId = null, anchorRegion = null, anchor = null, bestNorm = 1.0;
    // Until the route board is the goal (the morning after the first night),
    // its prompt is silent: a context pill that does nothing when pressed reads
    // as a broken button.
    const mapBoardLocked = !openingDone(state) && ensureOpening(state).stage < OPENING_INDEX.board;
    // The same goes for the travel gates and skiff before the board is read: they
    // would answer with an empty context and a "Nothing more to do here" toast.
    const mapGateLocked = mapBoardLocked ? new Set(['mapBoard', 'ferry', 'wardGate', 'canopyGate', 'ward']) : null;
    for (const a of Object.values(this.renderer.anchors || {})) {
      if (mapGateLocked && mapGateLocked.has(a.anchorId)) continue;
      const radius = a.radius || 2.4;
      const norm = Math.hypot(x - a.x, z - a.z) / radius;
      if (norm <= bestNorm) {
        bestNorm = norm;
        anchorId = a.anchorId;
        anchorRegion = a.region;
        anchor = a;
      }
    }
    // While the cup is in hand, the six-handed plant becomes the target as soon
    // as it is within its own reach, so walking up to it offers the pour even
    // where the cup anchor is still nearer.
    if (state.player.carrying === 'cup' && anchorId !== 'plant') {
      const plantAnchor = this.renderer.anchors?.['station:plant'];
      if (plantAnchor && Math.hypot(x - plantAnchor.x, z - plantAnchor.z) <= (plantAnchor.radius || 1.55)) {
        anchorId = 'plant';
        anchorRegion = 'station';
        anchor = plantAnchor;
      }
    }
    if (anchorId) {
      // During the guided opening the ringed goal owns the prompt whenever Purl
      // is within its reach, so a neighbouring anchor cannot steal the verb
      // (the bench nook sits inside the flag's radius; the kettle beside the shelter).
      const guided = openingGoal(state);
      if (guided && guided.target && state.player.region === 'station' && guided.target.anchorId !== anchorId) {
        const ga = this.renderer.anchors?.[`${guided.target.region}:${guided.target.anchorId}`];
        if (ga && Math.hypot(x - ga.x, z - ga.z) <= (ga.radius || 2.4) + 0.3) {
          anchorId = guided.target.anchorId;
          anchorRegion = guided.target.region;
          anchor = ga;
        }
      }
      // Last Evening guests and morning rounds take the prompt while they wait.
      const evening = eveningPrimary(state, anchorRegion, anchorId);
      let primary = evening || primaryInteraction(state, anchorRegion, anchorId);
      // First night: the bench offers "Rest until morning" so the opening can
      // reach the first morning; the shelter-naming panel is a later treat.
      if (primary && primary.id === 'shelter_name' && !openingDone(state)) {
        const rest = availableInteractions(state, anchorRegion, anchorId).find((o) => o.id === 'shelter_rest' && o.enabled);
        if (rest) primary = rest;
      }
      if (primary) {
        return {
          kind: 'anchor', anchorId, anchorRegion, action: primary.id,
          label: primary.label || `Inspect ${anchor.label}`,
          shortLabel: evening ? evening.shortLabel : shortActionLabel(primary.id),
          glyph: evening ? evening.glyph : actionGlyph(primary.id),
          enabled: primary.enabled, reason: primary.reason,
          detail: primary.detail,
        };
      }
      // Every look and verb here has been read or done: the anchor rests
      // instead of inviting Purl closer.
      return { kind: 'none', spent: true, label: '', shortLabel: 'Use', glyph: '✦', enabled: false };
    }
    if (!openingDone(state) && !this.openingAllows('journal')) {
      // Before the route board unlocks the journal, point at the current
      // opening verb instead of inviting a journal the player cannot open yet.
      const goal = openingGoal(state);
      return {
        kind: 'none',
        label: goal ? `Follow the glow • ${goal.title}` : 'Follow the glowing mark',
        shortLabel: 'Use', glyph: '✦', enabled: false,
      };
    }
    return { kind: 'none', label: 'Walk to a glint or open the journal', shortLabel: 'Use', glyph: '✦', enabled: false };
  }

  selectedSeed() {
    const seeds = this.state.inventory.seeds;
    const chosen = this.state.inventory.selectedSeed;
    if (chosen && (seeds[chosen] || 0) > 0) return chosen;
    return Object.keys(seeds).find((id) => (seeds[id] || 0) > 0) || null;
  }

  updateHud(force = false) {
    if (!this.state) return;
    this.currentContext = this.computeContext();
    const goal = openingGoal(this.state);
    const sig = [
      this.currentContext.kind, this.currentContext.anchorId, this.currentContext.plotId,
      this.currentContext.action, this.currentContext.label, this.currentContext.enabled,
      this.state.tools.selected, this.state.player.water, Math.floor(this.state.player.health * 2),
      Math.floor(this.state.player.energy), Math.floor(this.state.player.hunger),
      goal ? `${goal.id}:${goal.countdown}:${goal.pulse ? 1 : 0}` : 'open',
    ].join('|');
    this.hudTimer += 1;
    if (!force && sig === this.contextSignature && this.hudTimer < 18) return;
    this.hudTimer = 0;
    if (force || sig !== this.contextSignature) {
      this.contextSignature = sig;
      this.ui.updateHud(this.state, this.currentContext);
    } else {
      // Keep the clock moving without rebuilding context every single frame.
      const oldLabel = this.contextSignature;
      this.ui.updateHud(this.state, this.currentContext);
    }
  }

  updateHudNow(force = true) {
    this.contextSignature = '';
    this.updateHud(force);
  }

  useActionButton() {
    if (this.qaMode && this.view === 'play' && !this.panelKind && !this.ui.isDialogueOpen()) {
      this.qaPour();
      return;
    }
    this.usePrimary();
  }

  qaPour() {
    if (this.state.tools.selected !== 'can') return;
    const plot = this.state.plots.find((p) => p.unlocked);
    if (!plot) return;
    this.runCommand({ type: 'water_plot', plotId: plot.id, commandId: `qa-pour-${this.state.commandCounters.total + 1}` });
  }

  usePrimary() {
    if (!this.state) return;
    if (this.ui.isDialogueOpen()) {
      this.ui.closeDialogue();
      return;
    }
    // A panel or the film room owns the screen; the world verb underneath it
    // is resting (see computeContext) and must not fire from a gamepad press.
    if (this.panelKind || this.filmOpen) return;
    this.flushInput();
    if (this.view === 'invariant') {
      this.invariantTrace();
      return;
    }
    if (this.buildMode) {
      if (!this.buildValid) {
        this.ui.toast(this.buildReason || 'That footprint is blocked.', 'warn');
        return;
      }
      this.buildAction('place');
      return;
    }
    if (!this.openingAllows('use')) return;
    const ctx = this.computeContext();
    this.currentContext = ctx;
    if (ctx.kind === 'plot') {
      if (!ctx.enabled) return this.ui.toast(ctx.reason || 'Nothing to do here yet.', 'warn');
      if (ctx.action === 'harvest') {
        this.runCommand({ type: 'harvest', plotId: ctx.plotId }).then((res) => {
          if (res?.ok) {
            this.ui.toast(`${CROPS[res.cropId]?.name || res.cropId} × ${res.yield}${res.comfortBonus ? ' • well tended' : ''}`, 'info');
            this.audio.sfx?.('harvest');
          }
        });
      } else if (ctx.action === 'water') {
        this.runCommand({ type: 'water_plot', plotId: ctx.plotId });
      } else if (ctx.action === 'plant') {
        const seed = this.selectedSeed();
        if (!seed) return this.ui.toast('No seeds remain in the dry drawer.', 'warn');
        this.runCommand({ type: 'plant_seed', plotId: ctx.plotId, cropId: seed }).then((res) => {
          if (res?.ok) this.audio.sfx?.('plant');
        });
      }
      return;
    }
    if (ctx.kind === 'anchor') {
      if (!ctx.enabled) return this.ui.toast(ctx.reason || 'That is not ready yet.', 'warn');
      if (ctx.anchorRegion && this.state.player.region !== ctx.anchorRegion) {
        this.state.player.region = ctx.anchorRegion;
        this.renderer.loadRegion(ctx.anchorRegion, this.state);
      }
      if (typeof ctx.action === 'string' && ctx.action.startsWith('eg_')) {
        this.runEvening(ctx.anchorRegion || this.state.player.region, ctx.anchorId, ctx.action);
        return;
      }
      this.runCommand({ type: 'interact', anchor: ctx.anchorId, choice: ctx.action });
      return;
    }
    // A spent anchor is right here; it simply has nothing left to show.
    if (ctx.spent) return this.ui.toast('Nothing more to do here.', 'info', 2400);
    this.ui.toast('Walk closer to something first.', 'info', 2600);
  }

  async inspectNearby() {
    if (!this.state) return;
    if (!this.openingAllows('inspect')) return;
    if (this.view === 'invariant') return this.invariantMenu();
    if (this.ui.isDialogueOpen()) return;
    if (this.buildMode) return this.buildAction('cancel');
    // Organic Inspect (C) moments: an unfound landmark in reach reveals its
    // short finding first. Found spots fall through to the usual action menu.
    const spot = inspectSpotNear(this.state, this.state.player.x, this.state.player.z);
    if (spot) return this.revealInspectSpot(spot);
    const ctx = this.computeContext();
    if (ctx.kind === 'plot') {
      const plot = this.state.plots.find((p) => p.id === ctx.plotId);
      if (!plot) return;
      const choices = [];
      if (plot.plant?.growth >= 1) choices.push({ id: 'harvest', label: 'Harvest' });
      if (plot.lastWateredDay === this.state.calendar.day) {
        choices.push({ id: 'watered_today', label: 'Watered today', detail: 'It will drink again tomorrow.', disabled: true });
      } else if (this.state.player.water > 0) {
        choices.push({ id: 'water', label: 'Water' });
      } else {
        choices.push({ id: 'can_empty', label: 'Watering can empty', detail: 'Refill at the gutter or rain tank.', disabled: true });
      }
      if (!plot.plant && this.selectedSeed()) choices.push({ id: 'plant', label: `Plant ${CROPS[this.selectedSeed()].name}` });
      choices.push({ id: 'journal_garden', label: 'Open garden' });
      choices.push({ id: 'cancel', label: 'Step back' });
      const pick = await this.ui.showDialogue({ speaker: 'Garden square', text: ctx.label, choices });
      if (pick === 'journal_garden') this.openJournal('garden');
      else if (pick && pick !== 'cancel') {
        if (pick === 'water') this.runCommand({ type: 'water_plot', plotId: plot.id });
        if (pick === 'harvest') this.runCommand({ type: 'harvest', plotId: plot.id });
        if (pick === 'plant') this.runCommand({ type: 'plant_seed', plotId: plot.id, cropId: this.selectedSeed() });
      }
      return;
    }
    if (ctx.kind === 'anchor') {
      if (ctx.anchorRegion && this.state.player.region !== ctx.anchorRegion) {
        this.state.player.region = ctx.anchorRegion;
        this.renderer.loadRegion(ctx.anchorRegion, this.state);
      }
      const options = availableInteractions(this.state, ctx.anchorRegion || this.state.player.region, ctx.anchorId);
      // Guests of the last evening, the tea errand and the morning rounds.
      const extra = eveningChoices(this.state, ctx.anchorRegion || this.state.player.region, ctx.anchorId);
      if (extra.length) options.push(...extra);
      const choices = options.map((o) => (o.enabled ? { id: o.id, label: o.label } : { id: o.id, label: o.label, detail: o.reason, disabled: true }));
      choices.push({ id: 'cancel', label: 'Step back' });
      const pick = await this.ui.showDialogue({ speaker: this.renderer.anchor(ctx.anchorRegion, ctx.anchorId)?.label || 'Look closer', text: 'What will Purl do?', choices });
      if (pick && pick !== 'cancel') {
        if (String(pick).startsWith('eg_')) this.runEvening(ctx.anchorRegion || this.state.player.region, ctx.anchorId, pick);
        else this.runCommand({ type: 'interact', anchor: ctx.anchorId, choice: pick });
      }
      return;
    }
    if (ctx.spent) this.ui.toast('Nothing more to look at here.', 'info', 2400);
    else this.ui.toast('Nothing in reach. Move closer.', 'info', 2300);
  }

  evade() {
    if (this.qaMode) return;
    if (!this.openingAllows('evade')) return;
    if (this.ui.isDialogueOpen()) return this.ui.closeDialogue();
    if (this.view === 'invariant') return this.invariantMenu();
    if (this.buildMode) return this.buildAction('cancel');
    if (!this.state || this.state.player.energy < 5) {
      this.ui.toast('Purl is too tired to sidestep quickly.', 'warn', 2000);
      return;
    }
    let dx = this.touchMove.x, dz = this.touchMove.y;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dz += 1;
    if (Math.hypot(dx, dz) < 0.1) { dx = Math.sin(this.state.player.yaw); dz = Math.cos(this.state.player.yaw); }
    const len = Math.hypot(dx, dz);
    this.dodge = { x: dx / len, z: dz / len, time: 0.28, remaining: 1.45 };
    this.state.player.energy = Math.max(0, this.state.player.energy - 5);
    this.audio.sfx?.('step');
    this.resolveEvadeMoment();
  }

  // ---------- Organic Inspect (C) and Evade (Space) moments ----------

  // One unfound landmark in reach: the Inspect button pulses and a single
  // short line names what C will look at. It never fires during panels,
  // dialogue or building, and it stays quiet once the spot has been found.
  updateInspectCue() {
    const state = this.state;
    const spot = state && this.openingAllows('inspect') && this.view === 'play'
      && !this.panelKind && !this.buildMode && !this.ui.isDialogueOpen()
      ? inspectSpotNear(state, state.player.x, state.player.z)
      : null;
    const key = spot ? spot.id : null;
    if (key === this.inspectCueKey) return;
    this.inspectCueKey = key;
    this.ui.pulseControl?.('inspect', Boolean(spot));
    if (spot && !this.inspectHintShown.has(spot.id)) {
      this.inspectHintShown.add(spot.id);
      this.ui.toast(`Press C to inspect: ${spot.label}`, 'info', 2400);
    }
  }

  async revealInspectSpot(spot) {
    const state = this.state;
    const fresh = markInspectSpotFound(state, spot.id);
    this.inspectCueKey = null;
    this.ui.pulseControl?.('inspect', false);
    this.flushInput();
    if (fresh) {
      this.audio.sfx?.('chime', { caption: { text: spot.title, speaker: spot.label } });
      this.ui.toast(`Finding ${inspectFoundCount(state)}/${ALL_INSPECT_SPOTS.length}: ${spot.label}`, 'achievement', 2600);
      this.scheduleSave(180);
    }
    await this.ui.showDialogue({ speaker: spot.title, text: spot.note });
    this.updateHudNow(true);
  }

  launchSeedPod() {
    const state = this.state;
    this.seedPod = { t: 0, x: EVADE_MOMENT.startX, cued: false, bumped: false, dodged: false };
    this.evadeCooldown = EVADE_MOMENT.interval;
    // Teach Space once, in one line, the first time a pod actually reaches
    // Purl's lane (see updateEvadeMoment); the tutorial flag lives in oneShots.
    if (!seedPodTutorialSeen(state)) this.seedPod.teach = true;
  }

  endSeedPod() {
    const pod = this.seedPod;
    this.seedPod = null;
    this.ui.pulseControl?.('evade', false);
    this.renderer?.clearSeedPodMarker?.();
    if (!this.moveTarget) this.renderer?.setTargetMarker?.(NaN, NaN);
    if (pod && !pod.dodged && !pod.bumped) this.evadeCooldown = Math.min(this.evadeCooldown, EVADE_MOMENT.retry);
  }

  // The windblown seed-pod: on the station, once Evade is part of play, a pod
  // tumbles along the clear track-side lane every so often. When it is live
  // in Purl's lane the Evade button pulses, a soft rumble sounds and (once)
  // one short line teaches Space. A Space sidestep in time wins a pocket-bean
  // seed the first time and a clean dodge after; standing still only bumps
  // her boots. Nothing ever blocks progress or costs health.
  updateEvadeMoment(dt) {
    const state = this.state;
    if (!state) return;
    const can = this.view === 'play' && !this.buildMode && !this.resting && canOfferEvadeMoment(state);
    if (!can || this.panelKind || this.ui.isDialogueOpen()) {
      if (this.seedPod) this.endSeedPod();
      if (can && !this.seedPod) this.evadeCooldown = Math.max(this.evadeCooldown, 4);
      return;
    }
    if (!this.seedPod) {
      this.evadeCooldown -= dt;
      if (this.evadeCooldown <= 0) this.launchSeedPod();
      return;
    }
    const pod = this.seedPod;
    pod.t += dt;
    pod.x = seedPodXAt(pod.t);
    const phase = seedPodAtPlayer(pod, state.player.x, state.player.z);
    if (phase === 'live' && !pod.dodged) {
      const teachNow = pod.teach && !seedPodTutorialSeen(state);
      if (!pod.cued) {
        pod.cued = true;
        this.ui.pulseControl?.('evade', true);
        this.audio.sfx?.('warning', {
          intensity: 0.55,
          caption: { text: 'A seed-pod tumbles across the tiles. Press Space to sidestep.', speaker: 'Environment', direction: null },
        });
        // The audio caption is kept in the sound-caption log, not drawn by
        // this build, so repeat pods also get a short on-screen cue. The
        // first pod shows the fuller tutorial line below instead.
        if (!teachNow) this.ui.toast('Seed-pod rolling in. Press Space to sidestep.', 'info', 2200);
      }
      if (teachNow) {
        pod.teach = false;
        markSeedPodTutorial(state);
        this.ui.toast('A seed-pod rolls in. Press Space to sidestep.', 'info', 2800);
      }
    } else if (phase === 'passed') {
      if (pod.cued) {
        pod.cued = false;
        this.ui.pulseControl?.('evade', false);
      }
      if (!pod.dodged && !pod.bumped) {
        pod.bumped = true;
        this.audio.sfx?.('splash', {
          intensity: 0.6,
          caption: { text: 'The seed-pod bumps Purl’s boots and rolls on.', speaker: 'Environment', direction: null },
        });
        this.ui.toast('The seed-pod bumps your boots and rolls on.', 'info', 2200);
      }
    } else if (pod.cued && !pod.dodged) {
      pod.cued = false;
      this.ui.pulseControl?.('evade', false);
    }
    if (pod.x >= EVADE_MOMENT.endX) this.endSeedPod();
  }

  // A Space sidestep while the pod is live resolves the moment: the first
  // clean dodge tucks a loose pocket-bean seed into the pouch.
  resolveEvadeMoment() {
    const pod = this.seedPod;
    const state = this.state;
    if (!pod || pod.dodged || !state) return false;
    if (seedPodAtPlayer(pod, state.player.x, state.player.z) !== 'live') return false;
    pod.dodged = true;
    pod.cued = false;
    this.ui.pulseControl?.('evade', false);
    this.renderer?.purl?.hop?.();
    if (!seedPodGiftGiven(state)) {
      markSeedPodGift(state);
      state.inventory.seeds.pocket_bean = (state.inventory.seeds.pocket_bean || 0) + 1;
      this.audio.sfx?.('chime', {
        caption: { text: 'Purl sidesteps the seed-pod. A pocket-bean seed pops loose.', speaker: 'Environment', direction: null },
      });
      this.ui.toast('Clean sidestep. A pocket-bean seed pops loose.', 'achievement', 3200);
      this.syncRendererState(false);
      this.scheduleSave(160);
      this.updateHudNow(true);
    } else {
      this.audio.sfx?.('chime', {
        caption: { text: 'Purl sidesteps the seed-pod.', speaker: 'Environment', direction: null },
      });
      this.ui.toast('Clean sidestep.', 'info', 1800);
    }
    return true;
  }

  // The kitchen-lantern comparison is introduced before its prompt can
  // surprise anyone: on the first walk up to the lamp, one short card says what
  // the pieced shutter is for and what is being compared (the kitchen lantern
  // against the far-bank light). Shown once per journey while it is still
  // uncompared; the lead and journal carry the same context afterwards.
  maybeLampLead() {
    const state = this.state;
    if (!state || this.lampLeadShown || state.player.region !== 'station') return;
    if (this.view !== 'play' || this.panelKind || this.buildMode || this.ui.isDialogueOpen()) return;
    // Never interrupt the guided opening or a QA teleport: the card belongs to
    // the actual kitchen-lamp comparison, once the opening is over and Purl
    // has walked up to the lamp itself (not merely past the garden terrace).
    if (openingGoal(state) || state.calendar.opening) return;
    if (state.story?.V?.cursor > 0 || state.station.blinkCompared) return;
    const lamp = this.renderer?.anchor?.('station', 'kitchenLamp');
    if (!lamp) return;
    if (Math.hypot(state.player.x - lamp.x, state.player.z - lamp.z) > 2.7) return;
    this.lampLeadShown = true;
    this.flushInput();
    this.ui.showDialogue({
      speaker: 'Kitchen lantern',
      text: 'The far-bank light keeps blinking out of step. Close this lantern’s pieced shutter to compare the two signals.',
    });
  }

  // ---------- Commands, dialogue and special panels ----------

  // Dispatch one command and settle the renderer/save synchronously. Kept
  // free of UI await points so the rest transition can run it while the screen
  // is dark (see runCommand).
  executeCommand(command) {
    if (!command.commandId) command.commandId = `cmd-${this.state.runId}-${this.state.commandCounters.total + 1}`;
    const result = dispatch(this.state, command, { allowDebug: this.state.settings.debug });
    if (result?.ok) {
      const sfxMap = {
        interact: 'chime', water_plot: 'water', plant_seed: 'plant', harvest: 'harvest',
        cook: 'confirm', select_tool: 'click', travel: 'confirm', resolve_signal: 'flag',
        build: 'confirm', undo_build: 'cancel', sleep: 'door',
      };
      if (sfxMap[command.type] && command.type !== 'interact') this.audio.sfx?.(sfxMap[command.type]);
      this.syncRendererState(false);
      this.scheduleSave(220);
    } else if (result?.reason) {
      this.audio.sfx?.('cancel');
    }
    return result;
  }

  async runCommand(command) {
    if (!this.state) return { ok: false, reason: 'No journey is open.' };
    // Sleeping at the shelter runs inside the full-screen rest transition:
    // the screen darkens, the sun sets, the sleep command (morning state,
    // renderer sync, save) runs while it is dark, then sunrise reveals the
    // morning and the guide, toasts and morning dialogue follow afterwards.
    // Quick non-sleep actions never animate.
    const isRest = command.type === 'sleep'
      || (command.type === 'interact' && command.choice === 'shelter_rest');
    let result = null;
    if (isRest) {
      this.flushInput();
      this.clearMoveTarget();
      this.resting = true;
      const mid = () => {
        if (!result) result = this.executeCommand(command);
        return result;
      };
      try {
        if (typeof this.ui?.restTransition === 'function') await this.ui.restTransition(mid);
        else await mid();
      } catch (error) {
        // A failed transition must never eat the rest command or strand the
        // player in a dark overlay: run the sleep work if it has not run yet.
        console.error('Rest transition error:', error);
        if (!result) result = this.executeCommand(command);
      } finally {
        this.resting = false;
      }
    } else {
      result = this.executeCommand(command);
    }
    await this.handleResult(result, { command });
    this.updateHudNow(true);
    if (this.qaMode) this.qaReady = true;
    return result;
  }

  async handleResult(result, context = {}) {
    if (!result) return;
    if (!result.ok && result.reason && (!result.dialogue || result.dialogue.text !== result.reason) && !context.fromPanel) {
      this.ui.toast(result.reason, 'warn', 3600);
    }
    this.showAchievementToasts(result.achievements || []);
    if (result.dialogue) {
      const choices = Array.isArray(result.choices) ? result.choices : null;
      const value = await this.ui.showDialogue({ speaker: result.dialogue.speaker || '', text: result.dialogue.text || '', choices });
      if (choices && value != null && typeof result.onChoice === 'function') {
        await this.handleResult(await result.onChoice(value), context);
        return;
      }
    }
    if (result.inventoryNotice) this.ui.toast(result.inventoryNotice, 'info');
    if (result.achievements?.length) this.audio.sfx?.('chime');
    if (result.enterInvariant) {
      this.enterInvariant({ resume: false });
      return;
    }
    if (result.travelTo) {
      this.loadRegionVisual(result.travelTo);
    }
    if (result.finalEvening) {
      this.loadRegionVisual('station');
      this.scheduleSave(50);
      await this.offerFinalGesture();
      return;
    }
    if (result.ending || result.filmReady) {
      await this.saveNow();
      await this.offerFilmAfterEnding();
      return;
    }
    if (result.openPanel === 'map') {
      this.openMap(null);
      return;
    }
    if (result.openPanel === 'seeds') {
      this.openJournal('garden');
      return;
    }
    if (result.openPanel === 'shop') {
      this.openShop('seeds');
      return;
    }
    if (result.openPanel === 'frontier') {
      this.openFrontier();
      return;
    }
    if (result.openPanel === 'small_stories') {
      this.openSmallStories();
      return;
    }
    if (result.panel && result.panel !== 'oru_complete') {
      if (this.panelKind === 'special') {
        this.openSpecialPanel(result.panel, result);
      } else {
        this.openSpecialPanel(result.panel, result);
      }
      return;
    }
  }

  showAchievementToasts(ids = []) {
    for (const id of ids || []) {
      const a = achievementById(String(id).padStart(2, '0'));
      this.ui.toast(`Brass ticket ${a.id} • ${a.name}`, 'achievement', 4800);
      this.audio.sfx?.('save');
    }
  }

  openSpecialPanel(name, data = {}) {
    let view;
    this.panelKind = 'special';
    this.specialPanel = name;
    if (name === 'bench_open' || name === 'bench_delay') view = renderBenchPanel();
    else if (name === 'gauge_align') view = renderGaugePanel();
    else if (name === 'cast_examine') view = renderCastPanel();
    else if (name === 'supper_begin' || name === 'supper_choice') view = renderSupperPanel();
    else if (name === 'tuner_open') view = renderTunerPanel();
    else if (name === 'shelter_name') view = renderShelterNamePanel(this.state);
    else if (name === 'kettle_meal') view = this.renderKettleMealPanel();
    else if (name === 'model_open') view = renderModelPanel(this.state);
    else if (name === 'catch_tray') view = renderCatchTrayPanel(this.state);
    else if (name === 'summit_open') view = renderLastEveningPanel(this);
    else if (name === 'oru_pulse' || name === 'oru_complete') {
      this.pulsePhase = data.repeatPanel ? 2 : 1;
      view = renderOruPulsePanel(this, this.pulsePhase);
    } else {
      // Instead of failing on an unknown internal panel, show the nearest
      // actionable dialogue; this keeps the command receipt honest.
      this.panelKind = null;
      this.specialPanel = null;
      this.ui.toast('That action opened no new panel.', 'info');
      return;
    }
    this.panelParent = null;
    this.ui.openPanel(view);
  }

  // The kettle's small sharing panel: the first bowl is a one-time welcome,
  // after that the same pot serves any cooked warm broth.
  renderKettleMealPanel() {
    const state = this.state;
    const firstBowl = !state.film.ledger.some((e) => e.type === 'first_kettle_bowl');
    const servings = state.inventory.meals?.warm_broth || 0;
    const title = firstBowl ? 'Share the first bowl' : 'Share warm broth';
    const body = firstBowl
      ? 'Ilex has kept the cracked bowl warm. One bowl at the table, and a whole bowl to keep.'
      : servings > 0
        ? `Warm broth waits in the pot. ${servings} serving${servings === 1 ? '' : 's'} ready for the table.`
        : 'The kettle is warm, but no warm broth is cooked yet. Cook a serving from the journal recipes first.';
    const canShare = firstBowl || servings > 0;
    return {
      kicker: 'THE KETTLE',
      title,
      tabs: '',
      content: `<div class="notice"><span>${body}</span></div>`,
      footer: `<button class="btn btn-small" data-panel-action="close">Step back</button>${canShare ? `<button class="btn btn-primary" data-special="kettle-submit">${icon('confirm')} ${firstBowl ? 'Share the first bowl' : 'Serve warm broth'}</button>` : ''}`,
    };
  }

  closeSpecialPanel() {
    if (this.panelKind === 'special') {
      this.panelKind = null;
      this.specialPanel = null;
      this.ui.closePanel();
    }
  }

  async specialChoice(choice, kind = null) {
    const buttons = this.ui.el['panel-content'].querySelectorAll('[data-special-choice]');
    for (const b of buttons) b.classList.toggle('selected', b.dataset.specialChoice === choice);
    const hidden = document.getElementById('special-choice-value');
    if (hidden) hidden.value = choice;
    this.audio.sfx?.('click');
  }

  async submitSpecial(name, payload) {
    const state = this.state;
    const result = submitPanel(state, name, payload, { allowDebug: state.settings.debug });
    if (!result.ok) {
      this.ui.toast(result.reason || 'The action did not go through.', 'warn', 4200);
      if (result.panel === 'oru_pulse') {
        this.panelKind = 'special';
        this.specialPanel = 'oru_pulse';
        this.ui.openPanel(renderOruPulsePanel(this, this.pulsePhase));
      }
      return result;
    }
    const keepOpen = result.panel === 'oru_pulse' || result.repeatPanel;
    if (!keepOpen) this.closeSpecialPanel();
    this.syncRendererState(false);
    this.scheduleSave(100);
    await this.handleResult(result);
    if (keepOpen) this.openSpecialPanel(result.panel || 'oru_pulse', result);
    this.updateHudNow(true);
    return result;
  }

  async specialSubmit(action) {
    const state = this.state;
    if (action === 'kettle-submit') {
      return this.submitSpecial('kettle_meal', {});
    }
    if (action === 'bench-submit') {
      const delay = Number(document.getElementById('bench-delay')?.value || 1);
      const mode = document.getElementById('bench-mode')?.value || 'cord';
      const snag = Boolean(document.getElementById('bench-snag')?.checked);
      return this.submitSpecial('bench_delay', { delay, mode, snag });
    }
    if (action === 'gauge-submit') {
      return this.submitSpecial('gauge_align', {
        straight: Boolean(document.getElementById('gauge-straight')?.checked),
        curling: Boolean(document.getElementById('gauge-curling')?.checked),
      });
    }
    if (action === 'cast-submit') {
      return this.submitSpecial('cast_examine', { uniformChoice: document.getElementById('special-choice-value')?.value || 'hang' });
    }
    if (action === 'supper-submit') {
      return this.submitSpecial('supper_choice', { choice: document.getElementById('special-choice-value')?.value || 'meal' });
    }
    if (action === 'model-submit') {
      return this.submitSpecial('model_open', { policy: document.getElementById('special-choice-value')?.value || 'sky' });
    }
    if (action === 'shelter-submit') {
      const name = document.getElementById('shelter-name-input')?.value || '';
      return this.submitSpecial('shelter_name', { name });
    }
    if (action === 'tuner-submit') {
      return this.submitSpecial('tuner_open', {
        damper: document.getElementById('tuner-damper')?.value || 'ceramic-mid',
        filtered: Boolean(document.getElementById('tuner-filtered')?.checked),
        shutterClosed: Boolean(document.getElementById('tuner-shutter')?.checked),
        pitch: Number(document.getElementById('tuner-pitch')?.value || 0.53),
      });
    }
    if (action === 'oru-even') {
      this.pulsePattern = [0.55, 0.28, 0.82];
      this.pulseTaps = [];
      this.pulsePhase = 2;
      this.ui.renderPanel(renderOruPulsePanel(this, 2));
      return;
    }
    if (action === 'oru-ask') {
      this.pulsePattern = this.intervalsFromTaps();
      this.pulsePhase = 2;
      this.pulseTaps = [];
      this.ui.renderPanel(renderOruPulsePanel(this, 2));
      return;
    }
    if (action === 'oru-reset') {
      this.pulseTaps = [];
      this.pulsePattern = null;
      this.pulsePhase = 1;
      this.ui.renderPanel(renderOruPulsePanel(this, 1));
      return;
    }
    if (action === 'oru-confirm') {
      if (!this.pulsePattern) return;
      return this.submitSpecial('oru_pulse', { intervals: this.pulsePattern, repeated: true });
    }
  }

  pulseTap(index) {
    if (!this.ui.el.dialogue) {}
    const now = performance.now();
    this.pulseTaps.push(now);
    if (this.pulseTaps.length > 3) this.pulseTaps.shift();
    this.audio.sfx?.('chime');
    const readout = document.getElementById('pulse-readout');
    if (readout) {
      const intervals = this.intervalsFromTaps();
      readout.innerHTML = intervals.length
        ? intervals.map((v) => `<i class="gap" style="width:${Math.round(10 + v * 18)}px"></i>`).join('')
        : '<span style="font-size:.76rem;color:#655d54">The pads are listening.</span>';
    }
    if (this.pulseTaps.length >= 3) {
      const buttons = this.ui.el['panel-footer'].querySelectorAll('button');
      for (const b of buttons) {
        if (b.dataset.special === 'oru-ask' || b.dataset.special === 'oru-confirm') b.disabled = false;
      }
    }
  }

  intervalsFromTaps() {
    if (this.pulseTaps.length < 2) return [];
    const out = [];
    for (let i = 1; i < this.pulseTaps.length; i++) {
      out.push(clamp((this.pulseTaps[i] - this.pulseTaps[i - 1]) / 1000, 0.14, 1.65));
    }
    return out.slice(0, 3);
  }

  /** Run one of the Last Evening beats from the panel or the world. */
  async runEvening(region, anchor, choice) {
    const result = eveningInteract(this.state, region, anchor, choice);
    if (result.ok) {
      this.audio.sfx?.('chime');
      this.syncRendererState(false);
      this.scheduleSave(220);
    } else if (result.reason) {
      this.audio.sfx?.('cancel');
    }
    // A dialogue sits under an open panel, so step out of the panel to speak
    // and come back to it afterwards.
    const keepPanel = this.panelKind === 'special' && this.specialPanel === 'summit_open';
    if (keepPanel) { this.ui.closePanel(); this.panelKind = null; this.specialPanel = null; }
    await this.handleResult(result);
    this.updateHudNow(true);
    if (this.qaMode) this.qaReady = true;
    if (keepPanel && this.view === 'play' && !this.panelKind && !this.ui.isDialogueOpen()) this.openSpecialPanel('summit_open');
    return result;
  }

  async summitAction(kind, value) {
    // The evening's own beats (lanterns, words, tea, the company list).
    if (['gaze', 'lanterns', 'tea', 'words'].includes(kind)) {
      const result = eveningCeremony(this.state, kind, value);
      if (!result.ok) {
        this.ui.toast(result.reason || 'The evening cannot take that yet.', 'warn', 4200);
        return;
      }
      this.audio.sfx?.('chime');
      this.syncRendererState(false);
      this.scheduleSave(120);
      // Step out of the panel so the beat's dialogue is visible, then return.
      const keepPanel = this.panelKind === 'special' && this.specialPanel === 'summit_open';
      if (keepPanel) { this.ui.closePanel(); this.panelKind = null; this.specialPanel = null; }
      await this.handleResult({ ...result, panel: null });
      this.updateHudNow(true);
      if (keepPanel && this.view === 'play' && !this.panelKind && !this.ui.isDialogueOpen()) this.openSpecialPanel('summit_open');
      return;
    }
    let payload = { action: kind };
    if (kind === 'service') payload.service = value;
    if (kind === 'witness') payload.witness = value;
    if (kind === 'water') payload.policy = value;
    if (kind === 'clearance') payload.service = this.state.engine.service;
    const result = submitPanel(this.state, 'summit_open', payload, { allowDebug: this.state.settings.debug });
    if (!result.ok) {
      this.ui.toast(result.reason || 'The summit cannot take that answer yet.', 'warn', 4200);
      return;
    }
    if (kind === 'begin' && result.ok) {
      this.panelKind = null;
      this.ui.closePanel();
      this.syncRendererState(false);
      this.scheduleSave(50);
      await this.handleResult(result);
      return;
    }
    this.syncRendererState(false);
    await this.handleResult({ ...result, panel: null });
    if (this.panelKind === 'special' && this.specialPanel === 'summit_open') {
      this.ui.renderPanel(renderLastEveningPanel(this));
    }
  }

  async offerFilmAfterEnding() {
    if (this.ui.isDialogueOpen()) return;
    const summary = { ...endingSummary(this.state), ...eveningEndingCard(this.state) };
    const ev = eveningStatus(this.state);
    const morningHint = ev.morningCount >= ev.morningTotal
      ? 'Morning rounds done.'
      : `Morning after: ${ev.morningCount}/${ev.morningTotal} rounds.`;
    const pick = await this.ui.showDialogue({
      speaker: 'The Last Platform • after',
      text: `${summary.actionLine} ${summary.card} ${morningHint}`,
      choices: [
        { id: 'watch', label: 'Watch the film', detail: '350 seconds.' },
        { id: 'credit', label: 'Film credit' },
        { id: 'later', label: 'Back to the platform' },
      ],
    });
    if (pick === 'watch') this.openFilm({ returnView: 'play' });
    else if (pick === 'credit') {
      this.panelKind = 'credit';
      this.creditDraftMode = this.state.film.credit.mode;
      this.ui.openPanel(renderCreditPanel(this.state));
    } else if (pick === 'later') {
      this.ui.toast('The film waits in the journal.', 'info', 3200);
    }
  }

  syncRendererState(force = false) {
    if (!this.state || !this.renderer) return;
    const st = this.state;
    const sig = [
      st.player.region, st.plant.open, st.plant.firstCause, st.station.cupTaken,
      st.station.cupAtPlant, st.station.flagRepaired,
      st.plots.map((p) => `${p.id}:${p.unlocked}:${p.plant?.cropId || ''}:${Math.round((p.plant?.growth || 0) * 20)}:${Math.round(p.moisture * 10)}`).join(','),
      Object.values(st.residents).map((r) => `${r.id}:${r.state}:${r.active}`).join(','),
      st.station.hatchKnocked, st.station.kettleHeated,
      (st.world.unlocked || []).slice().sort().join(','),
    ].join('|');
    if (!force && sig === this.syncSignature) return;
    this.syncSignature = sig;
    this.renderer.refreshFarm?.(st);
    this.renderer.refreshStationProps?.(st);
    if (force || !this.residentSignature || this.residentSignature !== sig.split('|').slice(7, 8).join('')) {
      // Resident placement is cheap; rebuild whenever active/location state changes.
      this.renderer.refreshResidents?.(st);
      this.residentSignature = sig.split('|').slice(7, 8).join('');
    }
    this.renderer.world?.updateAccess(st);
  }

  loadRegionVisual(region) {
    const state = this.state;
    state.player.region = region;
    state.player.corridorLabel = null;
    this.clearMoveTarget();
    this.renderer.focusRegion(region, state, { teleport: true });
    state.player.sheltered = region === 'station';
    this.renderer.resize(window.innerWidth, window.innerHeight);
    this.audio.setScene?.(region);
    this.audio.startScore?.(this.regionMotif(region));
    this.lastRegion = region;
    this.visualTime = 0;
    this.syncSignature = '';
    this.contextSignature = '';
    this.syncRendererState(true);
    // The region chip greets the new district on arrival; no double toast.
    this.scheduleSave(80);
  }

  // ---------- Panels, map, wheel and building ----------

  openJournal(tab = 'leads') {
    if (!this.state) return;
    if (!this.openingAllows('journal')) return;
    tab = openingJournalTab(this.state, tab);
    if (this.view === 'play' || this.view === 'invariant') this.flushInput();
    this.journalTab = tab;
    this.panelKind = 'journal';
    this.panelParent = null;
    this.mapParent = null;
    this.ui.openPanel(renderJournal(this, tab));
    this.audio.sfx?.('click');
  }

  openMap(parent = null) {
    if (!this.state) return;
    const opening = ensureOpening(this.state);
    if (!this.openingAllows('map') && opening.stage < OPENING_INDEX.board) return;
    if (opening.stage === OPENING_INDEX.board) opening.sawMap = true;
    this.flushInput();
    this.mapParent = parent;
    this.mapSelection = this.state.player.region;
    this.panelKind = 'map';
    this.panelParent = parent;
    this.ui.openPanel(renderMap(this, this.mapSelection), { parent });
  }

  selectMapRegion(id) {
    if (!REGIONS[id]) return;
    this.mapSelection = id;
    this.ui.renderPanel(renderMap(this, id));
    this.audio.sfx?.('click');
  }

  async travelFromPanel(region) {
    if (!this.state.world.unlocked.includes(region)) {
      this.ui.toast('No safe route to that district is open yet.', 'warn');
      return;
    }
    const from = this.state.player.region;
    if (from === region) return;
    this.panelKind = null;
    this.ui.closePanel();
    // The journey gets a short hand-drawn route card (see Shell.travelTransition):
    // the road's own name on the kicker, the destination in calligraphic type
    // and its tagline beneath, while the travel command and region load run
    // under the dip. The plain world fade stays as the fallback.
    const dest = REGIONS[region];
    const road = this.travelRouteLabel(from, region);
    const meta = {
      road: road ? road.toUpperCase() : 'THE VALLEY LINE',
      title: dest?.name || region,
      sub: dest?.tagline || '',
    };
    const go = async () => {
      await this.runCommand({ type: 'travel', region });
      this.loadRegionVisual(region);
    };
    if (typeof this.ui.travelTransition === 'function') {
      await this.ui.travelTransition(meta, go);
    } else {
      this.ui.setFade(true);
      await new Promise((resolve) => setTimeout(resolve, 250));
      await go();
      this.ui.setFade(false);
    }
  }

  // The named road between two districts (e.g. "The Hand-Tow Span" between the
  // Last Platform and the Saffron Canopy), for the travel card's kicker.
  travelRouteLabel(from, to) {
    const conns = this.renderer?.world?.connections || [];
    const hit = conns.find((c) => (c.a === from && c.b === to) || (c.a === to && c.b === from));
    return hit?.label || null;
  }

  async leadClick(region, sceneId) {
    if (!this.state.world.unlocked.includes(region)) {
      const lead = activeLeads(this.state).find((l) => l.scene?.id === sceneId);
      this.ui.toast(lead?.reason || 'That route has not opened yet. Check the journal for the physical cause.', 'warn', 3600);
      return;
    }
    if (this.state.player.region === region) {
      this.closePanel();
      this.ui.toast('You are already here.', 'info', 2000);
      return;
    }
    await this.travelFromPanel(region);
  }

  openToolWheel() {
    if (!this.state || this.view !== 'play' || this.panelKind || this.ui.isDialogueOpen()) return;
    if (!this.openingAllows('tools')) return;
    this.flushInput();
    this.panelKind = 'wheel';
    this.wheelPreview = this.state.tools.selected;
    this.ui.openPanel(renderWheel(this, this.wheelPreview));
    this.audio.sfx?.('click');
  }

  previewWheelTool(tool) {
    if (!TOOLS.some((t) => t.id === tool)) return;
    this.wheelPreview = tool;
    this.ui.renderPanel(renderWheel(this, tool));
    this.audio.sfx?.('click');
  }

  async equipWheelTool(tool) {
    if (!this.state.tools.owned.includes(tool)) {
      this.ui.toast('That tool is not in the kit yet.', 'warn', 2600);
      return;
    }
    this.wheelPreview = null;
    this.panelKind = null;
    this.ui.closePanel();
    await this.runCommand({ type: 'select_tool', tool });
    const def = TOOLS.find((t) => t.id === tool);
    this.ui.toast(`Equipped: ${def?.name || tool}`, 'info', 1900);
  }

  openBuild() {
    if (!this.state || this.view !== 'play') return;
    if (!this.openingAllows('build')) return;
    if (this.state.home.phase < 2) {
      this.ui.toast('Home opens after a meal, two fertile squares and a repaired route.', 'info', 4000);
      this.openJournal('home');
      return;
    }
    this.flushInput();
    this.panelKind = 'build';
    this.buildPlan = null;
    this.ui.openPanel(renderBuild(this, this.buildPlan, null));
  }

  selectBuildPlan(id) {
    const plan = BUILDINGS[id];
    if (!plan || this.state.home.phase < plan.phase) return;
    this.buildPlan = id;
    this.panelKind = 'build';
    this.ui.renderPanel(renderBuild(this, id, null));
    this.audio.sfx?.('click');
  }

  async buildAction(action) {
    if (action === 'begin') {
      const planId = this.buildPlan;
      const plan = BUILDINGS[planId];
      if (!plan) return;
      if (plan.loan && this.state.home.publicService) {
        this.ui.toast('Dismantle the existing loan pavilion before laying out another.', 'warn');
        return;
      }
      this.panelKind = null;
      this.ui.closePanel();
      this.flushInput();
      const ya = this.state.player.yaw;
      const x = snap(this.state.player.x + Math.sin(ya) * 2.6, 0.625);
      const z = snap(this.state.player.z + Math.cos(ya) * 2.6, 0.625);
      this.clearMoveTarget();
      this.buildMode = { planId, x, z, rotation: 0 };
      this.updateBuildGhost();
      this.ui.toast(`${plan.name} • R rotate • E place • Esc cancel`, 'info', 3600);
      return;
    }
    if (action === 'rotate') {
      if (this.buildMode) {
        this.buildMode.rotation = (this.buildMode.rotation + Math.PI / 2) % (Math.PI * 2);
        this.updateBuildGhost();
      } else this.audio.sfx?.('click');
      return;
    }
    if (action === 'cancel') {
      this.exitBuildMode();
      return;
    }
    if (action === 'place') {
      if (!this.buildMode) return;
      this.updateBuildGhost();
      if (!this.buildValid) {
        this.ui.toast(this.buildReason || 'That footprint is blocked.', 'warn', 3200);
        return;
      }
      const mode = { ...this.buildMode };
      this.exitBuildMode();
      const result = await this.runCommand({ type: 'build', planId: mode.planId, x: mode.x, z: mode.z, rotation: mode.rotation });
      if (result?.ok) this.ui.toast(`${BUILDINGS[mode.planId].name} placed.`, 'info');
    }
  }

  exitBuildMode() {
    this.buildMode = null;
    this.buildValid = true;
    this.buildReason = '';
    this.renderer.setPlanGhost(null);
    this.contextSignature = '';
    this.updateHudNow(true);
  }

  updateBuildGhost() {
    if (!this.buildMode) return;
    const b = this.buildMode;
    const plan = BUILDINGS[b.planId];
    const region = REGIONS[this.state.player.region];
    const bounds = region.bounds;
    const halfW = plan.w * 0.625, halfD = plan.d * 0.625;
    let valid = true;
    let reason = '';
    if (b.x - halfW < bounds.minX || b.x + halfW > bounds.maxX || b.z - halfD < bounds.minZ || b.z + halfD > bounds.maxZ) {
      valid = false; reason = 'The footprint crosses the safe edge. Move the ghost inward.';
    }
    for (const other of this.state.home.structures) {
      const op = BUILDINGS[other.planId];
      if (!op) continue;
      const dx = Math.abs(other.x - b.x), dz = Math.abs(other.z - b.z);
      if (dx < (op.w * 0.625 + halfW) * 0.72 && dz < (op.d * 0.625 + halfD) * 0.72) {
        valid = false; reason = 'Too close to an existing building. Leave a door square and a dry route.'; break;
      }
    }
    this.buildValid = valid;
    this.buildReason = reason;
    this.renderer.setPlanGhost(plan, b.x, b.z, b.rotation, valid);
    this.contextSignature = '';
  }

  openPause() {
    if (!this.state || this.view !== 'play' || this.panelKind) return;
    this.flushInput();
    this.panelKind = 'pause';
    this.ui.openPanel(renderPausePanel(this.state));
  }

  closePanel() {
    if (!this.panelKind) {
      this.ui.closePanel();
      return;
    }
    if (this.panelKind === 'map' && this.mapParent === 'journal') {
      this.openJournal(this.journalTab);
      return;
    }
    if (this.panelKind === 'build') this.exitBuildMode();
    if (this.panelKind === 'wheel') this.wheelPreview = null;
    if (this.panelKind === 'special') this.specialPanel = null;
    this.ui.closePanel();
    this.panelKind = null;
    this.panelParent = null;
    this.mapParent = null;
    this.ui.el.world?.focus?.({ preventScroll: true });
    this.audio.sfx?.('cancel');
    if (this.qaMode) this.qaReady = true;
  }

  async panelAction(action, target) {
    const state = this.state;
    if (action === 'close') return this.closePanel();
    if (action === 'toggle-advanced') {
      const seedEl = document.getElementById('new-seed');
      const slotEl = document.getElementById('new-slot');
      if (seedEl || slotEl) {
        this.newJourneyDraft = {
          ...(this.newJourneyDraft || {}),
          ...(seedEl ? { seed: seedEl.value } : {}),
          ...(slotEl ? { slot: slotEl.value } : {}),
        };
      }
      this.newJourneyAdvancedOpen = !this.newJourneyAdvancedOpen;
      this.queueProfileSave();
      if (this.panelKind === 'new') this.ui.renderPanel(renderNewJourney(this));
      return;
    }
    if (action === 'map-back') return this.openJournal(this.journalTab);
    if (action === 'open-map') {
      this.mapParent = 'journal';
      return this.openMap('journal');
    }
    if (action === 'open-journal') {
      this.ui.closePanel();
      this.panelKind = null;
      return this.openJournal('leads');
    }
    if (action === 'open-settings') {
      this.ui.closePanel();
      this.panelKind = null;
      return this.openJournal('settings');
    }
    if (action === 'save-now') {
      await this.saveNow();
      this.ui.toast('Ticket stamped locally.', 'info', 2000);
      return;
    }
    if (action === 'to-title') {
      this.ui.closePanel();
      this.panelKind = null;
      return this.returnToTitle();
    }
    if (action === 'export-save') {
      if (!state || state.mode === 'oneWay') {
        this.ui.toast('A One-Way Ticket cannot be exported or imported.', 'warn');
        return;
      }
      downloadText(`rain-journey-${state.slotId}.json`, exportState(state), 'application/json');
      this.ui.toast('Journey JSON downloaded. Import creates a fresh ordinary slot.', 'info');
      return;
    }
    if (action === 'import-save') {
      this.chooseImportFile();
      return;
    }
    if (action === 'save-credit') {
      const mode = this.creditDraftMode || state.film.credit.mode;
      const text = document.getElementById('credit-text')?.value || '';
      const res = await this.runCommand({ type: 'set_credit', mode, text });
      if (res.ok) {
        this.closePanel();
        this.ui.toast('Credit changed. The edit was rebuilt.', 'info', 3200);
      }
      return;
    }
    if (action === 'open-model') {
      this.ui.closePanel();
      this.panelKind = null;
      this.openSpecialPanel('model_open');
      return;
    }
    if (action === 'graft') {
      const parentA = document.getElementById('graft-a')?.value;
      const parentB = document.getElementById('graft-b')?.value;
      const result = await this.runCommand({ type: 'graft_crops', parentA, parentB });
      if (result.ok && this.panelKind === 'journal' && this.journalTab === 'garden') {
        this.ui.renderPanel(renderJournal(this, 'garden'));
      }
      return;
    }
  }

  chooseImportFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.style.display = 'none';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return;
      try {
        const text = await file.text();
        const checked = validateImport(text);
        if (!checked.ok) {
          this.ui.toast(`Import rejected: ${checked.reason}`, 'warn', 4600);
          return;
        }
        const imported = checked.state;
        imported.slotId = `import-${Date.now().toString(36)}`;
        imported.runId = `import-run-${Date.now().toString(36)}`;
        imported.revision = 0;
        imported.status = 'active';
        imported.achievements = { ...imported.achievements, run: [], profile: this.profile?.achievements || [], evaluatedThroughEvent: 0 };
        await this.store.create(imported);
        await this.refreshSlots();
        this.ui.closePanel();
        this.panelKind = null;
        this.qaMode = false;
        await this.enterPlay(imported, { fromSave: false });
        this.ui.toast('Imported as a new journey.', 'info', 3200);
      } catch (error) {
        this.ui.toast(`Import failed: ${error.message}`, 'warn', 4200);
      }
    });
    document.body.appendChild(input);
    input.click();
  }

  selectSeed(cropId) {
    if (!CROPS[cropId]) return;
    this.state.inventory.selectedSeed = cropId;
    this.scheduleSave(100);
    this.ui.renderPanel(renderJournal(this, 'garden'));
  }

  async plotPanelAction(plotId, action) {
    if (action === 'harvest') {
      const r = await this.runCommand({ type: 'harvest', plotId });
      if (r.ok) this.ui.toast(`Harvested ${CROPS[r.cropId].name} × ${r.yield}`, 'info');
    } else if (action === 'water') {
      await this.runCommand({ type: 'water_plot', plotId });
    } else if (action === 'plant') {
      const seed = this.selectedSeed();
      if (!seed) return this.ui.toast('No seed remains in the selected packets.', 'warn');
      await this.runCommand({ type: 'plant_seed', plotId, cropId: seed });
    }
    if (this.panelKind === 'journal' && this.journalTab === 'garden') this.ui.renderPanel(renderJournal(this, 'garden'));
  }

  async cookFromPanel(recipeId) {
    const r = await this.runCommand({ type: 'cook', recipeId });
    if (r.ok) {
      this.ui.toast(`${RECIPES[recipeId].name} is ready.`, 'info', 3200);
      if (this.panelKind === 'journal' && this.journalTab === 'recipes') this.ui.renderPanel(renderJournal(this, 'recipes'));
    }
  }

  openShop(tab = 'seeds') {
    if (!this.state) return;
    this.flushInput();
    this.panelKind = 'shop';
    this.shopTab = tab;
    this.ui.openPanel(renderShop(this, tab));
  }

  async shopAction(action, payload = {}) {
    const result = await this.runCommand({ type: 'shop_action', action, payload });
    if (result.ok && this.panelKind === 'shop') {
      this.ui.renderPanel(renderShop(this, this.shopTab || 'seeds'));
    }
    return result;
  }

  async serveFromPanel(recipeId) {
    const guestId = this.state.residents.ilex?.state === 'resident' ? 'ilex' : null;
    const result = await this.runCommand({ type: 'serve_meal', recipeId, seats: 2, guestId });
    if (result.ok && this.panelKind === 'journal' && this.journalTab === 'recipes') {
      this.ui.renderPanel(renderJournal(this, 'recipes'));
    }
  }

  openFrontier() {
    if (!this.state) return;
    this.flushInput();
    this.panelKind = 'frontier';
    this.state.frontier.cursor = this.state.frontier.cursor || { cx: 0, cz: 0 };
    this.ui.openPanel(renderFrontier(this));
  }

  async frontierMove(dir) {
    const state = this.state;
    const cursor = state.frontier.cursor || { cx: 0, cz: 0 };
    const delta = { east: [1, 0], west: [-1, 0], north: [0, -1], south: [0, 1] }[dir];
    if (!delta) return;
    const cell = generateValidatedCell(state.seed, cursor.cx, cursor.cz);
    const open = cell.openEdges?.[dir] || (Array.isArray(cell.openEdges) && cell.openEdges.includes(dir));
    if (!open) {
      this.ui.toast('That edge is closed.', 'warn', 2600);
      return;
    }
    const cx = cursor.cx + delta[0], cz = cursor.cz + delta[1];
    const next = generateValidatedCell(state.seed, cx, cz);
    state.frontier.cursor = { cx, cz };
    state.frontier.cells = state.frontier.cells || {};
    state.frontier.cells[`${cx},${cz}`] = {
      grammar: next.grammar?.id || null,
      arrangement: next.grammar?.arrangement || null,
      biome: next.biome?.id || null,
      ring: next.ring || Math.max(Math.abs(cx), Math.abs(cz)),
      fallback: Boolean(next.fallback),
    };
    state.frontier.visits = [...(state.frontier.visits || []), { cx, cz, day: state.calendar.day, grammar: next.grammar?.id || null }].slice(-64);
    if (next.grammar?.id && !state.frontier.grammarsSeen.includes(next.grammar.id)) state.frontier.grammarsSeen.push(next.grammar.id);
    state.frontier.bestRing = Math.max(state.frontier.bestRing || 0, next.ring || Math.max(Math.abs(cx), Math.abs(cz)));
    emit(state, 'frontier_cell', { cx, cz, grammar: next.grammar?.id || null, ring: state.frontier.bestRing });
    this.audio.sfx?.('step');
    this.ui.renderPanel(renderFrontier(this));
    this.scheduleSave(100);
  }

  async frontierReturn() {
    const state = this.state;
    state.frontier.returnedFrom = [...new Set([...(state.frontier.returnedFrom || []), 'frontier'])];
    const events = [emit(state, 'frontier_return', { bestRing: state.frontier.bestRing, grammars: state.frontier.grammarsSeen.length })];
    if (state.frontier.bestRing >= 8) events.push(emit(state, 'frontier_eight_return', { ring: state.frontier.bestRing }));
    state.frontier.cursor = { cx: 0, cz: 0 };
    autoProgress(state);
    const earned = evaluateAchievements(state);
    await this.handleResult({ ok: true, events: [...events, ...earned.events], achievements: earned.newly });
    this.closePanel();
    this.ui.toast(`Back at the anchor. Best ring ${state.frontier.bestRing}.`, 'info', 3200);
    this.scheduleSave(80);
  }

  openSmallStories() {
    if (!this.state) return;
    this.flushInput();
    this.panelKind = 'small_stories';
    this.ui.openPanel(renderSmallStories(this));
  }

  async smallStory(id) {
    const nickname = document.getElementById('small-nickname')?.value || '';
    const result = await this.runCommand({ type: 'small_story', id, payload: { nickname } });
    if (result.ok && this.panelKind === 'small_stories') this.ui.renderPanel(renderSmallStories(this));
  }

  updateSetting(key, raw, live = false) {
    const st = this.state || this.previewState;
    if (!st) return;
    const target = st.settings;
    const parts = key.split('.');
    let value = raw;
    if (key === 'volume.master' || key === 'volume.music' || key === 'volume.effects' || key === 'volume.ambience' || key === 'volume.voice') {
      value = clamp(Number(raw), 0, 1);
      target.volume[parts[1]] = value;
    } else if (key === 'textScale') {
      value = clamp(Number(raw), 0.8, 2);
      target.textScale = value;
    } else if (typeof target[key] === 'boolean') {
      target[key] = Boolean(raw);
    } else if (key === 'spoilers') {
      st.achievements.spoilers = Boolean(raw);
    } else {
      target[key] = raw;
    }
    if (this.state && this.state !== st) Object.assign(this.state.settings, target);
    document.documentElement.style.setProperty('--text-scale', String(st.settings.textScale || 1));
    document.body.classList.toggle('reduced-motion', Boolean(st.settings.reducedMotion));
    document.body.classList.toggle('high-contrast', Boolean(st.settings.highContrast));
    document.body.classList.toggle('left-handed', st.settings.handedness === 'left');
    document.body.classList.toggle('hide-icon-labels', st.settings.showButtonLabels === false);
    if (this.renderer) {
      this.renderer.reducedMotion = Boolean(st.settings.reducedMotion);
      if (key === 'quality') this.renderer.setQuality(st.settings.quality);
    }
    this.audio.setVolumes?.(st.settings.volume);
    if (!live) {
      this.scheduleSave(80);
      this.queueProfileSave();
    }
  }

  applySettingClasses(settings) {
    if (!settings) return;
    document.documentElement.style.setProperty('--text-scale', String(settings.textScale || 1));
    document.body.classList.toggle('reduced-motion', Boolean(settings.reducedMotion));
    document.body.classList.toggle('high-contrast', Boolean(settings.highContrast));
    document.body.classList.toggle('left-handed', settings.handedness === 'left');
    document.body.classList.toggle('hide-icon-labels', settings.showButtonLabels === false);
    if (this.renderer) this.renderer.reducedMotion = Boolean(settings.reducedMotion);
  }

  queueProfileSave() {
    clearTimeout(this.profileSaveTimer);
    this.profileSaveTimer = setTimeout(() => this.saveProfilePrefs(), 250);
  }

  saveProfilePrefs() {
    const st = this.state || this.previewState;
    if (!st || !this.store) return;
    const profile = {
      id: 'profile',
      ...(this.profile || {}),
      settings: structuredClone(st.settings),
      ui: { ...(this.profile?.ui || {}), newJourneyAdvanced: Boolean(this.newJourneyAdvancedOpen) },
    };
    this.profile = profile;
    this.store.saveProfile(profile).catch(() => {});
  }

  updateCreditDraftMode(mode) {
    const currentText = document.getElementById('credit-text')?.value ?? this.creditDraftText ?? this.state.film.credit.text;
    this.creditDraftText = currentText;
    this.creditDraftMode = mode === 'named' ? 'named' : 'anonymous';
    this.ui.renderPanel(renderCreditPanel(this.state, this.creditDraftMode, this.creditDraftText));
  }

  async saveCreditFromPanel() {
    return this.panelAction('save-credit');
  }

  async panelFilmAction(action) {
    if (!this.state) return;
    if (action === 'play') {
      this.closePanel();
      this.openFilm({ returnView: 'play' });
    } else if (action === 'credit') {
      this.panelKind = 'credit';
      this.creditDraftMode = this.state.film.credit.mode;
      this.creditDraftText = this.state.film.credit.text;
      this.ui.openPanel(renderCreditPanel(this.state, this.creditDraftMode, this.creditDraftText));
    } else if (action === 'export') {
      this.closePanel();
      this.openFilm({ returnView: 'play' });
      await this.openFilmSide('export');
    }
  }

  // ---------- Keyboard, gamepad, pointer and touch ----------

  onKeyDown(event) {
    const tag = event.target?.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
      if (event.code === 'Escape') {
        event.preventDefault();
        if (this.filmOpen) {
          if (!this.ui.el['film-side'].hidden) this.ui.el['film-side'].hidden = true;
          else this.closeFilm();
        } else if (this.panelKind) this.closePanel();
        else if (this.ui.isDialogueOpen()) this.ui.closeDialogue();
        else if (this.buildMode) this.exitBuildMode();
        else if (this.view === 'invariant') this.leaveInvariant();
        else if (this.view === 'play') this.openPause();
        event.target.blur?.();
      }
      return;
    }
    // A focused button should still activate with Enter/Space, but clicking a
    // HUD button must not stop WASD or Shift from working afterwards.
    if ((tag === 'BUTTON' || tag === 'A') && (event.key === 'Enter' || event.key === ' ' || event.code === 'Space')) {
      return;
    }
    if (tag === 'BUTTON' || tag === 'A') event.target.blur?.();
    if (event.repeat) {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
        this.keys.add(event.code);
      }
      return;
    }
    if (this.filmOpen) {
      this.handleFilmKey(event);
      return;
    }
    if (this.panelKind) {
      if (event.code === 'Escape') {
        event.preventDefault();
        this.closePanel();
      }
      return;
    }
    if (this.ui.isDialogueOpen()) {
      if (['KeyE', 'Enter', 'Space', 'Escape'].includes(event.code)) {
        event.preventDefault();
        this.ui.closeDialogue();
      }
      return;
    }
    if (this.view === 'invariant') {
      if (event.code === 'KeyE' || event.code === 'Enter') {
        event.preventDefault(); this.invariantTrace();
      } else if (event.code === 'KeyC') {
        event.preventDefault(); this.invariantMenu();
      } else if (event.code === 'Escape') {
        event.preventDefault(); this.leaveInvariant();
      }
      return;
    }
    if (this.view !== 'play' || !this.state) return;
    if (this.buildMode) {
      const step = 0.625;
      if (event.code === 'Escape') { event.preventDefault(); this.exitBuildMode(); return; }
      if (event.code === 'KeyR') { event.preventDefault(); this.buildAction('rotate'); return; }
      if (event.code === 'KeyE' || event.code === 'Enter') { event.preventDefault(); this.buildAction('place'); return; }
      if (event.code === 'KeyA' || event.code === 'ArrowLeft') { this.buildMode.x -= step; this.updateBuildGhost(); event.preventDefault(); return; }
      if (event.code === 'KeyD' || event.code === 'ArrowRight') { this.buildMode.x += step; this.updateBuildGhost(); event.preventDefault(); return; }
      if (event.code === 'KeyW' || event.code === 'ArrowUp') { this.buildMode.z -= step; this.updateBuildGhost(); event.preventDefault(); return; }
      if (event.code === 'KeyS' || event.code === 'ArrowDown') { this.buildMode.z += step; this.updateBuildGhost(); event.preventDefault(); return; }
      return;
    }
    const movement = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
    if (movement.includes(event.code)) {
      this.keys.add(event.code);
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyE' || event.code === 'Enter') { event.preventDefault(); this.usePrimary(); return; }
    if (event.code === 'Space') { event.preventDefault(); this.evade(); return; }
    if (event.code === 'KeyQ') { event.preventDefault(); this.openToolWheel(); return; }
    if (event.code === 'KeyC') { event.preventDefault(); this.inspectNearby(); return; }
    if (event.code === 'KeyJ') { event.preventDefault(); this.openJournal('leads'); return; }
    if (event.code === 'KeyI') { event.preventDefault(); this.openJournal('garden'); return; }
    if (event.code === 'KeyM') { event.preventDefault(); this.openMap(null); return; }
    if (event.code === 'KeyB') { event.preventDefault(); this.openBuild(); return; }
    if (event.code === 'KeyF') { event.preventDefault(); this.useFlagShortcut(); return; }
    if (event.code === 'Escape') { event.preventDefault(); this.openPause(); return; }
  }

  onKeyUp(event) {
    this.keys.delete(event.code);
  }

  useFlagShortcut() {
    const state = this.state;
    if (!state) return;
    if (!this.openingAllows('tools')) return;
    if (state.engine.lastEveningBegun && !state.engine.finalCommitted) {
      this.offerFinalGesture();
      return;
    }
    if (state.calendar.signalPending) {
      this.openSignalPrompt({ walk: true });
      return;
    }
    this.runCommand({ type: 'interact', anchor: 'flag', choice: 'flag_inspect' });
  }

  pollGamepad() {
    const pads = navigator.getGamepads?.() || [];
    const pad = Array.from(pads).find(Boolean);
    if (!pad) { this.padMove = { x: 0, y: 0 }; return; }
    const dead = (v) => Math.abs(v) < 0.16 ? 0 : v;
    this.padMove = { x: dead(pad.axes[0] || 0), y: dead(pad.axes[1] || 0) };
    const edges = {
      0: () => this.usePrimary(),
      1: () => this.evade(),
      2: () => this.openToolWheel(),
      3: () => this.inspectNearby(),
      4: () => this.openToolWheel(),
      5: () => this.inspectNearby(),
      8: () => this.openJournal('leads'),
      9: () => this.openPause(),
      12: () => this.cycleQuickItem?.(),
    };
    for (const [index, action] of Object.entries(edges)) {
      const pressed = Boolean(pad.buttons[index]?.pressed || pad.buttons[index]?.value > 0.5);
      const was = Boolean(this.gamepadState[index]);
      if (pressed && !was) action();
      this.gamepadState[index] = pressed;
    }
    if (this.panelKind && pad.buttons[1]?.pressed && !this.gamepadCancelHeld) this.closePanel();
    this.gamepadCancelHeld = Boolean(pad.buttons[1]?.pressed);
  }

  onCanvasPointerDown(event) {
    if (this.view !== 'play' || this.filmOpen || this.panelKind || this.ui.isDialogueOpen()) return;
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
    this.pendingPointers.add(event.pointerId);
    this.qaReady = false;
    try { this.ui.el.world.setPointerCapture(event.pointerId); } catch {}
    const hit = this.renderer.pickGround(event.clientX, event.clientY);
    if (this.buildMode) {
      this.pointerDown = { id: event.pointerId, mode: 'build', startX: event.clientX, startY: event.clientY, moved: false };
      this.moveBuildGhostTo(hit);
      return;
    }
    const plot = this.plotAtWorld(hit?.x, hit?.z, 1.28);
    // Only a square that can still take a drink today starts a pour row.
    const canStartRow = Boolean(
      plot && this.state.tools.selected === 'can' && this.state.player.water > 0 &&
      plot.lastWateredDay !== this.state.calendar.day,
    );
    this.pointerDown = {
      id: event.pointerId, mode: 'tap', startX: event.clientX, startY: event.clientY,
      moved: false, plotStart: canStartRow ? plot.id : null,
    };
  }

  onCanvasPointerMove(event) {
    if (this.view !== 'play' || this.filmOpen || this.panelKind) return;
    const hit = this.renderer.pickGround(event.clientX, event.clientY);
    if (this.buildMode && (event.pointerType === 'mouse' || this.pointerDown?.mode === 'build')) {
      this.moveBuildGhostTo(hit);
      return;
    }
    const pd = this.pointerDown;
    if (!pd || pd.id !== event.pointerId) return;
    const dx = event.clientX - pd.startX;
    const dy = event.clientY - pd.startY;
    if (Math.hypot(dx, dy) >= 9) pd.moved = true;
    if (pd.plotStart && pd.moved && this.state.tools.selected === 'can' && this.state.player.water > 0) {
      if (!this.rowDrag) this.rowDrag = { id: event.pointerId, cells: [pd.plotStart], started: performance.now() };
      const plot = this.plotAtWorld(hit?.x, hit?.z, 1.42);
      if (plot && plot.lastWateredDay !== this.state.calendar.day && !this.rowDrag.cells.includes(plot.id)) {
        this.rowDrag.cells.push(plot.id);
        this.updateRowPreview();
      }
    }
  }

  onCanvasPointerUp(event) {
    if (!this.pendingPointers.has(event.pointerId) && !this.pointerDown && !this.rowDrag) return;
    this.pendingPointers.delete(event.pointerId);
    try { this.ui.el.world.releasePointerCapture(event.pointerId); } catch {}
    const pd = this.pointerDown;
    const rd = this.rowDrag;
    if (rd && rd.id === event.pointerId) {
      const hit = this.renderer.pickGround(event.clientX, event.clientY);
      const stillOnBed = Boolean(this.plotAtWorld(hit?.x, hit?.z, 1.85));
      this.rowDrag = null;
      this.pointerDown = null;
      this.ui.el['row-preview'].hidden = true;
      this.qaReady = true;
      if (!stillOnBed) {
        this.audio.sfx?.('cancel');
        this.ui.toast('Row canceled. No water left the can.', 'info', 1800);
        return;
      }
      // Drop squares that were already watered today (or locked since the drag
      // began) before spending anything from the can.
      const cells = [...new Set(rd.cells)].filter((id) => {
        const plot = this.state.plots.find((p) => p.id === id);
        return plot && plot.unlocked && plot.lastWateredDay !== this.state.calendar.day;
      });
      if (!cells.length) {
        this.audio.sfx?.('cancel');
        this.ui.toast('Those squares were already watered today. They will drink again tomorrow.', 'info', 2400);
        return;
      }
      this.runCommand({
        type: 'water_row', cells, commandId: `row-${this.state.commandCounters.total + 1}-${event.timeStamp}`,
      }).then((res) => {
        if (res.ok) this.audio.sfx?.('water');
        else if (res.reason) this.ui.toast(res.reason, 'info', 2400);
      });
      return;
    }
    this.pointerDown = null;
    this.qaReady = true;
    if (!pd || pd.id !== event.pointerId) return;
    if (pd.moved) return;
    if (pd.mode === 'build') return;
    const hit = this.renderer.pickGround(event.clientX, event.clientY);
    if (!hit) return;
    // Tap on a nearby object walks to that exact spot. If Purl is already
    // within the context radius, tap performs the safe primary verb.
    const plot = this.plotAtWorld(hit.x, hit.z, 1.18);
    if (plot) {
      const dist = Math.hypot(this.state.player.x - plot.x, this.state.player.z - plot.z);
      if (dist <= 1.48) { this.usePrimary(); return; }
      this.setMoveTarget(plot.x, plot.z, { loop: false });
      return;
    }
    let nearest = null, best = 1.2;
    for (const a of Object.values(this.renderer.anchors || {})) {
      const d = Math.hypot(hit.x - a.x, hit.z - a.z);
      if (d < best) { best = d; nearest = a; }
    }
    if (nearest) {
      const dist = Math.hypot(this.state.player.x - nearest.x, this.state.player.z - nearest.z);
      if (dist <= (nearest.radius || 2.4)) { this.usePrimary(); return; }
      // An arch or gate standing on a Last Platform loop threshold is part of
      // the loop: clicking it from further away keeps walking round the seam
      // instead of stopping on the threshold. Everything else still means
      // "walk up to this thing".
      const onThreshold = this.state.player.region === 'station'
        && stationLoopThreshold(nearest.x, nearest.z) !== 0;
      this.setMoveTarget(nearest.x, nearest.z, { loop: onThreshold });
      return;
    }
    // A click on a loop threshold, or on the visible echo of the tile beyond
    // the seam, goes to the loop planner with the raw click: snapping it to
    // the walkable rim first would turn "keep going round" into "stop here".
    if (this.state.player.region === 'station' && stationLoopThreshold(hit.x, hit.z) !== 0) {
      const world = this.renderer.world;
      const loopPlan = planStationLoop(world, { x: this.state.player.x, z: this.state.player.z }, { x: hit.x, z: hit.z }, this.state, {
        wrap: (ax, az, bx, bz) => world.wrapStationMove(ax, az, bx, bz, this.state),
      });
      if (loopPlan.ok) { this.setMoveTarget(hit.x, hit.z); return; }
    }
    const target = this.findWalkableTarget(hit.x, hit.z);
    if (target) this.setMoveTarget(target.x, target.z);
  }

  findWalkableTarget(x, z) {
    const world = this.renderer.world;
    if (world.isWalkable(x, z, this.state)) return { x, z };
    for (let radius = 0.6; radius <= 9; radius += 0.6) {
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2;
        const tx = x + Math.cos(a) * radius, tz = z + Math.sin(a) * radius;
        if (world.isWalkable(tx, tz, this.state)) return { x: tx, z: tz };
      }
    }
    return null;
  }

  onCanvasPointerCancel(event) {
    if (!this.pendingPointers.has(event.pointerId) && this.pointerDown?.id !== event.pointerId && this.rowDrag?.id !== event.pointerId) return;
    this.pendingPointers.delete(event.pointerId);
    if (this.pointerDown?.id === event.pointerId) this.pointerDown = null;
    if (this.rowDrag?.id === event.pointerId) {
      this.rowDrag = null;
      this.ui.el['row-preview'].hidden = true;
    }
    this.qaReady = true;
  }

  plotAtWorld(x, z, radius = 1.35) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || this.state.player.region !== 'station') return null;
    let best = null, bestD = radius;
    for (const plot of this.state.plots) {
      if (!plot.unlocked) continue;
      const d = Math.hypot(x - plot.x, z - plot.z);
      if (d < bestD) { bestD = d; best = plot; }
    }
    return best;
  }

  updateRowPreview() {
    if (!this.rowDrag) return;
    const cells = [...new Set(this.rowDrag.cells)].filter((id) => {
      const plot = this.state.plots.find((p) => p.id === id);
      return plot && plot.unlocked && plot.lastWateredDay !== this.state.calendar.day;
    });
    const wet = cells.slice(0, this.state.player.water);
    const el = this.ui.el['row-preview'];
    el.hidden = false;
    if (!wet.length) {
      el.textContent = 'Row: those squares were watered today • release to cancel';
      return;
    }
    el.textContent = `Row: ${wet.length} pour${wet.length === 1 ? '' : 's'} → square ${wet.map((id) => Number(id.split('.').pop())).join(' → ')} • release to pour`;
  }

  clearMoveTarget() {
    this.moveTarget = null;
    this.movePath = null;
    this.moveStall = 0;
    this.moveStallX = null;
    this.moveStallZ = null;
    this.moveClick = null;
    this.moveLoop = false;
    this.moveReplans = 0;
    this.slideHint = null;
    this.renderer?.setTargetMarker?.(NaN, NaN);
  }

  // Plan a walkable route to (x, z) and follow it one waypoint at a time.
  // Clicking an obstacle, plot or anchor centre snaps the goal to the nearest
  // reachable walkable point, so Purl walks up to things instead of pushing
  // into them. Returns false (and clears the target) when nothing is reachable.
  // On the Last Platform a ground click in the last couple of metres before an
  // open end loops across the seam (planStationLoop); pass { loop: false } for
  // clicks that mean "walk to this thing" (plots, anchors).
  setMoveTarget(x, z, opts = {}) {
    const state = this.state;
    const world = this.renderer?.world;
    if (!state?.player || !world) return false;
    const start = { x: state.player.x, z: state.player.z };
    let path = null;
    let goal = null;
    let loop = false;
    if (opts.loop !== false && state.player.region === 'station' && typeof world.wrapStationMove === 'function') {
      const plan = planStationLoop(world, start, { x, z }, state, {
        wrap: (ax, az, bx, bz) => world.wrapStationMove(ax, az, bx, bz, state),
      });
      if (plan.ok) { path = plan.path; goal = plan.goal; loop = true; }
    }
    if (!path) {
      const plan = planWalkPath(world, start, { x, z }, state);
      if (!plan.ok) {
        this.clearMoveTarget();
        if (!opts.silent) this.audio.sfx?.('cancel');
        return false;
      }
      path = plan.path;
      goal = plan.goal;
    }
    this.movePath = path.map((point) => (point.afterWrap
      ? { x: point.x, z: point.z, afterWrap: true }
      : { x: point.x, z: point.z }));
    this.moveTarget = loop ? { x: goal.x, z: goal.z, afterWrap: true } : { x: goal.x, z: goal.z };
    this.moveClick = { x, z };
    this.moveLoop = loop;
    if (!opts.silent) this.moveReplans = 0;
    this.moveStall = 0;
    this.moveStallX = null;
    this.moveStallZ = null;
    this.renderer.setTargetMarker(goal.x, goal.z);
    if (!opts.silent) this.audio.sfx?.('click');
    return true;
  }

  // The Last Platform loops in x. Shift everything that lives in tile space by
  // the same delta so the camera and the click marker do not sweep the seam.
  // A planned loop path already carries its post-wrap waypoints (afterWrap),
  // and its goal, in landing-side coordinates, so those are left alone.
  onStationWrap(dx) {
    if (!dx) return;
    this.renderer?.snapFollow?.(dx, 0);
    if (this.moveTarget && !this.moveTarget.afterWrap) this.moveTarget = { x: this.moveTarget.x + dx, z: this.moveTarget.z };
    if (Array.isArray(this.movePath)) for (const point of this.movePath) if (!point.afterWrap) point.x += dx;
    if (this.moveLoop || this.moveTarget?.afterWrap) {
      // The seam crossing is done: from here on the route is an ordinary walk
      // to the landing-side goal, so a stall re-plan targets that goal.
      this.moveLoop = false;
      if (this.moveTarget) {
        this.moveClick = { x: this.moveTarget.x, z: this.moveTarget.z };
        this.renderer?.setTargetMarker?.(this.moveTarget.x, this.moveTarget.z);
      }
    }
    this.moveStall = 0;
  }

  moveBuildGhostTo(hit) {
    if (!this.buildMode || !hit) return;
    this.buildMode.x = snap(hit.x, 0.625);
    this.buildMode.z = snap(hit.z, 0.625);
    this.updateBuildGhost();
  }

  bindStick() {
    if (this.stickBound) return;
    this.stickBound = true;
    this.ui.bindStick({
      move: (x, y) => { this.touchMove.x = x; this.touchMove.y = y; if (Math.hypot(x, y) > 0.1 && (this.moveTarget || this.movePath || this.moveStall || this.moveLoop || this.moveClick)) this.clearMoveTarget(); },
      end: () => { this.touchMove.x = 0; this.touchMove.y = 0; },
    });
  }

  // ---------- Film room and export ----------

  openFilm({ returnView = 'play' } = {}) {
    if (!this.state) return;
    const edit = buildFilmEdit(this.state);
    const check = validateEdit(edit);
    if (!check.ok) {
      this.ui.toast(`The film edit needs repair: ${check.errors.join(' ')}`, 'warn', 5200);
      return;
    }
    this.filmEdit = edit;
    this.filmReturnView = returnView;
    this.filmOpen = true;
    this.filmTime = 0;
    this.filmPlaying = true;
    this.filmUninterrupted = true;
    this.flushInput();
    if (this.panelKind) { this.ui.closePanel(); this.panelKind = null; }
    this.ui.showHUD(false);
    if (returnView === 'title') this.ui.el['title-screen'].hidden = true;
    this.ui.el['film-layer'].hidden = false;
    const backBtn = document.getElementById('film-close');
    if (backBtn) backBtn.textContent = returnView === 'title' ? 'Back to title' : 'Back to the journal';
    this.ui.el['film-title'].textContent = edit.subtitle;
    this.ui.el['film-side'].hidden = true;
    this.filmSideKind = null;
    this.ui.el['film-caption'].textContent = '';
    this.filmStage = new FilmStage(this.ui.el['film-canvas'], edit, this.state);
    this.filmStage.resize(window.innerWidth, window.innerHeight);
    this.renderFilmChapters();
    this.ui.el['film-play'].innerHTML = icon('pause');
    this.ui.el['film-seek'].value = '0';
    this.filmStage.renderAt(0);
    this.updateFilmUi();
    this.unlockFilmAudioAtZero();
  }

  renderFilmChapters() {
    const host = this.ui.el['film-chapters'];
    host.innerHTML = '';
    for (const slot of this.filmEdit.slots) {
      const i = document.createElement('i');
      i.style.left = `${slot.start / 350 * 100}%`;
      i.style.width = `${(slot.end - slot.start) / 350 * 100}%`;
      host.appendChild(i);
    }
  }

  async unlockFilmAudioAtZero() {
    this.closeFilmAudio();
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      const ctx = new AudioCtor({ sampleRate: 48000 });
      await ctx.resume();
      const timeline = scoreTimeline(350, { seed: this.state.seed, facts: this.filmEdit.summary });
      const master = scheduleTimeline(ctx, timeline, ctx.destination);
      this.filmAudio = { ctx, master, startedAt: ctx.currentTime };
    } catch (error) {
      console.warn('Film preview audio unavailable:', error);
    }
  }

  closeFilmAudio() {
    if (!this.filmAudio) return;
    try { this.filmAudio.ctx.close(); } catch {}
    this.filmAudio = null;
  }

  updateFilm(dt) {
    if (!this.filmOpen) return;
    if (this.filmPlaying) {
      this.filmTime = Math.min(350, this.filmTime + dt);
      if (this.filmTime >= 350) {
        this.filmTime = 350;
        this.filmPlaying = false;
        this.ui.el['film-play'].innerHTML = icon('play');
        this.onFilmFinished();
      }
    }
    this.filmStage?.renderAt(Math.min(349.999, this.filmTime));
    this.updateFilmUi();
  }

  updateFilmUi() {
    if (!this.filmOpen || !this.filmEdit) return;
    const t = this.filmTime;
    const slot = this.filmEdit.slots.find((s) => t >= s.start && t < s.end) || this.filmEdit.slots[this.filmEdit.slots.length - 1];
    const fmt = (v) => `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(Math.floor(v % 60)).padStart(2, '0')}`;
    this.ui.el['film-time'].textContent = `${fmt(t)} / 05:50`;
    this.ui.el['film-seek'].value = String(t);
    // Rewrite the play/pause glyph only when the state changes. Running
    // innerHTML every frame replaces the <svg> under the pointer between
    // mousedown and mouseup, so real clicks on the icon were dropped.
    const playIcon = this.filmPlaying ? 'pause' : 'play';
    if (this.filmPlayIcon !== playIcon) {
      this.filmPlayIcon = playIcon;
      this.ui.el['film-play'].innerHTML = icon(playIcon);
    }
    // Captions/voice are separate HTML layers and never enter clean captures.
    let caption = '';
    if (this.state.settings.captions) {
      const voice = this.filmEdit.voiceCues.find((cue) => t * 24 >= cue.startFrame && t * 24 < cue.endFrame);
      if (voice) caption = `${voice.speaker}: ${voice.line}`;
      else if (!['title', 'credit', 'maker', 'subtitle'].includes(slot.act) && t > slot.start + 0.35 && t < slot.end - 0.35) {
        caption = slot.caption;
      }
      if (this.state.settings.soundDescriptions && !voice && slot.act === 'invariant-laugh' && t > 37.8 && t < 40) caption += ' [a soft, fixed two-note laugh behind the door]';
    }
    this.ui.el['film-caption'].textContent = caption;
    const card = this.ui.el['film-center-card'];
    if (slot.act === 'title') {
      card.hidden = false;
      this.ui.el['film-card-kicker'].textContent = 'A SMALL STORY FROM A REAL VALLEY';
      this.ui.el['film-card-title'].textContent = 'The Rain Stops Here';
      this.ui.el['film-card-sub'].textContent = 'A living film in thirty-six fixed breaths';
    } else if (slot.act === 'credit') {
      card.hidden = false;
      this.ui.el['film-card-kicker'].textContent = 'CREDIT';
      this.ui.el['film-card-title'].textContent = this.filmEdit.credit;
      this.ui.el['film-card-sub'].textContent = '';
    } else if (slot.act === 'maker') {
      card.hidden = false;
      this.ui.el['film-card-kicker'].textContent = 'GAME & MAKER CREDIT';
      this.ui.el['film-card-title'].textContent = 'The Rain Stops Here';
      this.ui.el['film-card-sub'].textContent = 'Original procedural world, score and imagery • Built with Three.js • A FrontierRL Star game';
    } else if (slot.act === 'subtitle') {
      card.hidden = false;
      this.ui.el['film-card-kicker'].textContent = 'EXPEDITION';
      this.ui.el['film-card-title'].textContent = this.filmEdit.subtitle;
      this.ui.el['film-card-sub'].textContent = 'One local impression on the brass ticket';
    } else {
      card.hidden = true;
    }
    // Title, credit and subtitle typography is rendered inside WebGL so it is
    // present in clean captures and exported video. The HTML card stays hidden
    // to prevent duplicate text on screen.
    card.hidden = true;
  }

  async onFilmFinished() {
    if (this.recording) {
      setTimeout(() => this.stopBrowserFilmRecording(), 180);
    }
    if (this.filmUninterrupted) {
      const command = {
        type: 'screening', completed: true, uninterrupted: true, elapsed: 350,
        commandId: `screening-${this.state.runId}-${this.filmEdit.id}-${this.state.film.screenings?.length || 0}`,
      };
      const res = dispatch(this.state, command);
      if (res.ok) {
        this.scheduleSave(80);
        this.showAchievementToasts(res.achievements || []);
        if (res.events?.length) this.ui.toast('Full screening recorded.', 'achievement', 3600);
      }
    } else {
      this.ui.toast('Preview ended. Press replay to watch it whole.', 'info', 3600);
    }
    if (this.filmSideKind === 'export') await this.refreshExportSide('Capture finished.');
  }

  toggleFilmPlay() {
    if (!this.filmOpen || this.recording) return;
    if (this.filmTime >= 349.99) {
      this.filmTime = 0;
      this.filmUninterrupted = true;
      this.filmPlaying = true;
      this.unlockFilmAudioAtZero();
    } else {
      this.filmPlaying = !this.filmPlaying;
      try {
        if (this.filmPlaying) this.filmAudio?.ctx?.resume?.();
        else this.filmAudio?.ctx?.suspend?.();
      } catch {}
    }
    this.audio.sfx?.('click');
  }

  seekFilm(t) {
    if (!this.filmOpen) return;
    if (this.recording) {
      this.ui.el['film-seek'].value = String(this.filmTime);
      this.ui.toast('Seeking is disabled while the clean capture is recording.', 'warn', 2600);
      return;
    }
    this.filmTime = clamp(Number(t) || 0, 0, 350);
    this.filmUninterrupted = this.filmTime < 0.001;
    // Audio only follows a play from the start. Seeking silences the preview
    // rather than pretending to resynchronize an already scheduled mix.
    if (this.filmTime >= 0.001) this.closeFilmAudio();
    else if (this.filmPlaying) this.unlockFilmAudioAtZero();
  }

  handleFilmKey(event) {
    if (event.code === 'Escape') {
      event.preventDefault();
      if (!this.ui.el['film-side'].hidden) this.ui.el['film-side'].hidden = true;
      else this.closeFilm();
    } else if (event.code === 'Space' && !this.ui.isDialogueOpen()) {
      event.preventDefault(); this.toggleFilmPlay();
    } else if (event.code === 'ArrowRight') {
      event.preventDefault(); this.seekFilm(this.filmTime + (event.shiftKey ? 1 : 1 / 24));
    } else if (event.code === 'ArrowLeft') {
      event.preventDefault(); this.seekFilm(this.filmTime - (event.shiftKey ? 1 : 1 / 24));
    }
  }

  closeFilm() {
    if (!this.filmOpen) return;
    if (this.recording) {
      this.ui.toast('Capturing: finishes at 05:50.', 'info', 2600);
      return;
    }
    this.closeFilmAudio();
    this.filmStage?.dispose?.();
    this.filmStage = null;
    this.filmOpen = false;
    this.filmPlaying = false;
    this.ui.el['film-layer'].hidden = true;
    this.ui.el['film-side'].hidden = true;
    this.filmSideKind = null;
    if (this.filmReturnView === 'title') {
      this.state = this.preFilmState || this.previewState;
      this.view = 'title';
      this.ui.showHUD(false);
      this.ui.showTitle(this.slots);
    } else {
      this.view = 'play';
      this.ui.showHUD(true);
      this.ui.hideTitle();
      this.ui.setFade(false);
      this.resize();
      this.syncSignature = '';
      this.contextSignature = '';
      this.syncRendererState(true);
      this.updateHudNow(true);
      this.scheduleSave(100);
    }
    this.audio.sfx?.('cancel');
  }

  async openFilmSide(kind) {
    this.filmSideKind = kind;
    this.filmSideKind = kind;
    const side = this.ui.el['film-side'];
    side.hidden = false;
    if (kind === 'credit') {
      const credit = this.state.film.credit;
      side.innerHTML = `<h3>Film credit</h3>
        <p>Anonymous by default. A name stays on this device; changing it rebuilds the edit.</p>
        <label for="film-credit-mode">Credit</label>
        <select id="film-credit-mode" data-film-credit-mode="1">
          <option value="anonymous" ${credit.mode === 'anonymous' ? 'selected' : ''}>Anonymously</option>
          <option value="named" ${credit.mode === 'named' ? 'selected' : ''}>My name or handle</option>
        </select>
        <label for="film-credit-text">Name or handle</label>
        <input id="film-credit-text" type="text" maxlength="64" value="${esc(credit.text)}" ${credit.mode === 'named' ? '' : 'disabled'}>
        <div class="btn-row"><button class="btn btn-primary btn-small" data-film-action="credit-save">Save credit</button><button class="btn btn-small" data-film-action="side-close">Back</button></div>
        <p class="status-line" id="film-credit-status">Edit ${this.filmEdit.id} • ${esc(this.filmEdit.credit)}</p>`;
      this.creditDraftMode = credit.mode;
    } else if (kind === 'export') {
      await this.refreshExportSide();
    }
  }

  updateFilmCreditDraft(mode) {
    this.creditDraftMode = mode === 'named' ? 'named' : 'anonymous';
    const input = document.getElementById('film-credit-text');
    if (input) input.disabled = this.creditDraftMode !== 'named';
  }

  async refreshExportSide(status = 'Ready.') {
    const side = this.ui.el['film-side'];
    side.hidden = false;
    const caps = this.exportCapabilities();
    side.innerHTML = `<h3>Export the film</h3>
      <p>Stills, captions and a recipe save straight away. The moving film records in real time.</p>
      <div class="export-options">
        <div class="export-option"><span>MediaRecorder WebM + audio</span><b style="color:${caps.mediaRecorder ? '#8fe0c0' : '#ffaa95'}">${caps.mediaRecorder ? 'supported' : 'unavailable'}</b></div>
        <div class="export-option"><span>Canvas capture stream</span><b style="color:${caps.captureStream ? '#8fe0c0' : '#ffaa95'}">${caps.captureStream ? 'supported' : 'unavailable'}</b></div>
        <div class="export-option"><span>Local folder writer</span><b style="color:${caps.directory ? '#8fe0c0' : '#ffaa95'}">${caps.directory ? 'supported' : 'unavailable'}</b></div>
      </div>
      <div class="btn-row">
        <button class="btn btn-primary btn-small" data-film-action="export-record" ${caps.mediaRecorder && caps.captureStream ? '' : 'disabled'}>Record clean WebM</button>
        <button class="btn btn-small" data-film-action="export-package">Package files</button>
        <button class="btn btn-small" data-film-action="export-thumbnail" ${this.recording ? 'disabled' : ''}>Thumbnail.png</button>
        <button class="btn btn-small" data-film-action="export-poster" ${this.recording ? 'disabled' : ''}>Poster.png</button>
        <button class="btn btn-small" data-film-action="export-recipe">Recipe.json</button>
        <button class="btn btn-small" data-film-action="export-instructions">MP4 instructions</button>
      </div>
      <p class="status-line" id="film-export-status">${esc(status)}</p>
      <p style="margin-top:12px"><small>Recording takes about six minutes: keep this tab open and don't seek. Files: Film.webm, Thumbnail.png, Poster.png, Captions.vtt/.srt and text notes. Nothing personal is included.</small></p>`;
  }

  exportCapabilities() {
    const mime = this.pickVideoMime();
    return {
      mediaRecorder: Boolean(window.MediaRecorder && mime),
      captureStream: Boolean(this.filmStage?.canvas?.captureStream),
      directory: Boolean(window.showDirectoryPicker),
      mime,
    };
  }

  pickVideoMime() {
    if (!window.MediaRecorder) return '';
    const candidates = [
      'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm',
    ];
    return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  }

  async filmSideAction(action, target) {
    if (action === 'side-close') {
      this.ui.el['film-side'].hidden = true;
      this.filmSideKind = null;
      return;
    }
    if (action === 'credit-save') {
      const mode = document.getElementById('film-credit-mode')?.value === 'named' ? 'named' : 'anonymous';
      const text = document.getElementById('film-credit-text')?.value || '';
      const res = await this.runCommand({ type: 'set_credit', mode, text });
      if (res.ok) {
        this.filmEdit = buildFilmEdit(this.state);
        this.filmStage.edit = this.filmEdit;
        this.filmStage.state = this.state;
        this.filmStage.currentSlot = null;
        this.filmStage.currentGroup = null;
        this.filmTime = 0;
        this.filmUninterrupted = true;
        this.filmPlaying = true;
        this.renderFilmChapters();
        this.ui.el['film-title'].textContent = this.filmEdit.subtitle;
        this.unlockFilmAudioAtZero();
        await this.openFilmSide('credit');
        document.getElementById('film-credit-status').textContent = `Rebuilt: ${this.filmEdit.id} • ${this.filmEdit.credit}.`;
        this.ui.toast('Edit rebuilt.', 'info', 3200);
      } else {
        this.ui.toast(res.reason || 'Credit could not be saved.', 'warn');
      }
      return;
    }
    if (!this.filmOpen || !this.filmEdit) return;
    if (action === 'export-record') return this.startBrowserFilmRecording();
    if (action === 'export-instructions') return this.downloadExportInstructions();
    if (action === 'export-recipe') return this.downloadPortableRecipe();
    if (action === 'export-thumbnail') return this.downloadThumbnail();
    if (action === 'export-poster') return this.downloadPoster();
    if (action === 'export-package') return this.downloadPackageFiles();
  }

  recordExport(kind, filename, bytes) {
    this.state.film.exports.push({
      kind, filename, bytes, editId: this.filmEdit.id, day: this.state.calendar.day,
      minute: this.state.calendar.minute, creditRevision: this.state.film.credit.revision,
    });
    this.scheduleSave(80);
  }

  downloadPortableRecipe() {
    const recipe = buildPortableRecipe(this.state);
    const name = 'The-Rain-Stops-Here-recipe.json';
    downloadText(name, JSON.stringify(recipe, null, 2), 'application/json');
    this.recordExport('recipe', name, JSON.stringify(recipe).length);
    this.ui.toast('Recipe downloaded.', 'info', 3200);
  }

  downloadPackageFiles() {
    const edit = this.filmEdit;
    const files = {
      'Title.txt': edit.metadata.title + '\n',
      'Description.txt': edit.metadata.description + '\n',
      'Credits.txt': `${edit.credit}\n\nThe Rain Stops Here\nOriginal procedural imagery, world and score.\nMade with Three.js (MIT). Built with Star by FrontierRL.\n${edit.voiceCues.length ? `Cleared voice takes: ${edit.voiceCues.map((c) => `${c.cueId}:${c.takeId}`).join(', ')}` : 'No actor takes were included; witnessed actions and location sound stand alone.'}\n`,
      'Captions.vtt': edit.captions,
      'Captions.srt': buildSrt(edit.captions),
      ...(edit.metadata.description.endsWith('#TheRainStopsHere') ? {} : { 'Description-End-Tag-Check.txt': 'Repair required' }),
    };
    for (const [name, text] of Object.entries(files)) {
      downloadText(name, text, name.endsWith('.vtt') ? 'text/vtt' : 'text/plain');
    }
    this.recordExport('text-package', Object.keys(files).join(','), Object.values(files).join('').length);
    this.ui.toast('Title, description and captions downloaded.', 'info', 3200);
  }

  async downloadThumbnail() {
    // Stills re-render the canvas at another size and time; during a live recording that would splice frames into the WebM.
    if (this.recording) { this.ui.toast('Capturing: stills wait until the recording ends.', 'info', 2600); return; }
    const data = await this.filmStage.thumbnailDataUrl(14);
    downloadDataUrl('Thumbnail.png', data);
    this.recordExport('thumbnail', 'Thumbnail.png', data.length);
    this.ui.toast('Thumbnail.png saved at 1280 × 720 sRGB.', 'info', 2600);
  }

  async downloadPoster() {
    if (this.recording) { this.ui.toast('Capturing: stills wait until the recording ends.', 'info', 2600); return; }
    const data = await this.filmStage.posterDataUrl(14, 'empty-third');
    downloadDataUrl('Poster.png', data);
    this.recordExport('poster', 'Poster.png', data.length);
    this.ui.toast('Poster.png saved at 2400 × 3600.', 'info', 2600);
  }

  downloadExportInstructions() {
    const folder = cleanExportFolderNames(this.state).root;
    const text = `THE RAIN STOPS HERE: LOCAL FILM ASSEMBLY

1. In the game film room choose "Portable recipe.json" and "Download package files", then record the clean canvas (or use the proof capture already in the project).
2. In a terminal inside the game folder run:

   python3 tools/synth_film_audio.py --out "../../${folder}/Film.wav" --duration 350 --seed ${this.state.seed} --facts ../../${folder}/Facts.json

   ffmpeg -framerate 24 -start_number 0 -i frames/%06d.png -i Film.wav -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 256k -ar 48000 -ac 2 -movflags +faststart Film.mp4

The reference edit is ${this.filmEdit.id}, ${this.filmEdit.duration}s, ${this.filmEdit.frames} frames at 24fps, 48 kHz stereo, 16,800,000 audio sample frames. A browser WebM is genuine real-time WebM; do not rename it to .mp4.
`;
    downloadText('Render-Instructions.txt', text, 'text/plain');
    this.ui.toast('Local FFmpeg assembly instructions downloaded.', 'info', 3000);
  }

  async startBrowserFilmRecording() {
    if (this.recording) return;
    const caps = this.exportCapabilities();
    if (!caps.mediaRecorder || !caps.captureStream) {
      this.ui.toast('No video capture here. Use stills, recipe and FFmpeg.', 'warn', 4400);
      return;
    }
    try {
      this.closeFilmAudio();
      this.filmTime = 0;
      this.filmUninterrupted = true;
      this.filmPlaying = true;
      this.filmStage.renderAt(0);
      const stream = this.ui.el['film-canvas'].captureStream(24);
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtor({ sampleRate: 48000 });
      await ctx.resume();
      const destination = ctx.createMediaStreamDestination();
      const timeline = scoreTimeline(350, { seed: this.state.seed, facts: this.filmEdit.summary });
      scheduleTimeline(ctx, timeline, destination);
      for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);
      this.filmChunks = [];
      this.recordingAudioCtx = ctx;
      this.recordingStream = stream;
      this.recorder = new MediaRecorder(stream, {
        mimeType: caps.mime, videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 192_000,
      });
      this.recorder.ondataavailable = (event) => { if (event.data.size) this.filmChunks.push(event.data); };
      this.recorder.onstop = async () => {
        const blob = new Blob(this.filmChunks, { type: caps.mime.split(';')[0] });
        this.lastRecordingBlob = blob;
        downloadBlob('Film.webm', blob);
        this.recordExport('video-webm', 'Film.webm', blob.size);
        try { this.recordingStream.getTracks().forEach((t) => t.stop()); } catch {}
        try { await this.recordingAudioCtx.close(); } catch {}
        this.recording = false;
        this.recorder = null;
        this.ui.el['film-close'].disabled = false;
        if (this.filmSideKind === 'export') await this.refreshExportSide(`Film.webm saved (${(blob.size / 1048576).toFixed(1)} MiB).`);
        this.ui.toast(`Film.webm downloaded (${(blob.size / 1048576).toFixed(1)} MiB).`, 'achievement', 5000);
      };
      this.recording = true;
      this.ui.el['film-close'].disabled = true;
      this.recorder.start(1000);
      if (this.filmSideKind === 'export') {
        const status = document.getElementById('film-export-status');
        if (status) status.textContent = 'Recording real-time clean capture… keep this tab open for 05:50.';
      }
      this.ui.toast('Capturing for 350 seconds. Do not hide or close.', 'warn', 4400);
    } catch (error) {
      this.recording = false;
      this.ui.toast(`Recorder could not start: ${error.message}. Use package files + local FFmpeg instead.`, 'warn', 5200);
    }
  }

  stopBrowserFilmRecording() {
    if (!this.recorder) return;
    try {
      if (this.recorder.state !== 'inactive') this.recorder.stop();
    } catch (error) {
      this.recording = false;
      this.ui.toast(`Recorder stop failed: ${error.message}`, 'warn');
    }
  }

  // ---------- QA, developer hooks and utilities ----------

  readQaSnapshot() {
    if (!this.state) {
      return {
        kind: 'game', ready: false, panel: 'world', tool: null, preview: null,
        water: 0, pours: 0, duplicateCommands: 0, pendingPointers: 0, invalidNumbers: 0,
      };
    }
    let panel = 'world';
    if (this.panelKind === 'wheel') panel = 'wheel';
    else if (this.panelKind === 'journal') panel = 'journal';
    else if (this.panelKind === 'map') panel = 'map';
    else if (this.panelKind) panel = 'other';
    const invalid = assertValidStateNumbers(this.state).length;
    this.state.commandCounters.invalidNumbers = invalid;
    return {
      kind: 'game',
      ready: Boolean(
        this.qaMode && this.view === 'play' && this.qaReady && this.renderer &&
        this.renderer.canvas.dataset.drawn !== 'no' && !this.ui.isDialogueOpen() && !this.signalPromptOpen,
      ),
      panel,
      tool: this.state.tools.selected,
      preview: this.panelKind === 'wheel' ? this.wheelPreview : null,
      water: this.state.player.water,
      pours: this.state.commandCounters.pours,
      duplicateCommands: this.state.commandCounters.duplicateCommands,
      pendingPointers: this.pendingPointers.size,
      invalidNumbers: invalid,
    };
  }

  async debugGoto(region) {
    if (!this.state) return;
    if (!this.state.world.unlocked.includes(region)) this.state.world.unlocked.push(region);
    this.loadRegionVisual(region);
    this.updateHudNow(true);
  }

  debugSimulate(seconds = 1) {
    if (!this.state) return { events: 0 };
    let remaining = Math.max(0, Number(seconds) || 0);
    let count = 0;
    while (remaining > 1e-6) {
      const step = Math.min(0.05, remaining);
      const res = tickWorld(this.state, step);
      count += res.events?.length || 0;
      this.processWorldEvents(res.events || []);
      remaining -= step;
    }
    this.syncRendererState(false);
    this.updateHudNow(true);
    return { events: count, state: this.state };
  }

  debugOpenPanel(kind, data = {}) {
    if (!this.state) return;
    if (kind === 'journal') this.openJournal(data.tab || 'leads');
    else if (kind === 'map') this.openMap(data.parent || null);
    else if (kind === 'wheel') this.openToolWheel();
    else if (kind === 'build') this.openBuild();
    else if (kind === 'film') this.openFilm({ returnView: 'play' });
    else this.openSpecialPanel(kind, data);
  }

  processWorldEvents(events = []) {
    let changed = false;
    for (const event of events) {
      if (event.type === 'achievement') {
        const a = achievementById(String(event.id).padStart(2, '0'));
        this.ui.toast(`Brass ticket ${a.id} • ${a.name}`, 'achievement', 4800);
        this.audio.sfx?.('save');
        changed = true;
      } else if (event.type === 'home_phase_2') {
        this.ui.toast('Home opens: paths, beds and irrigation.', 'achievement', 4400);
        this.audio.sfx?.('chime');
        changed = true;
      } else if (event.type === 'home_phase_3') {
        this.ui.toast('Three terraces can become a settlement.', 'achievement', 4400);
        this.audio.sfx?.('chime');
        changed = true;
      } else if (event.type === 'story_completed') {
        changed = true;
      } else if (event.type === 'migration_outcome') {
        const map = {
          survived: 'The migration crossed intact. Leave the shelter to read the visitors’ book.',
          lateRescue: 'The main herd went inland. One late juvenile followed the sound of boots.',
          lostNest: 'The crossing passed without the herd. Empty prints remain under the canopy.',
          missed: 'The wall clock and the shelter mark the same missed interval.',
        };
        this.ui.toast(map[event.outcome] || `Migration: ${event.outcome}`, 'info', 4400);
        changed = true;
      } else if (event.type === 'signal') {
        changed = true;
      }
    }
    if (changed) {
      this.syncRendererState(false);
      this.scheduleSave(120);
    }
  }
}

function snap(value, grid) {
  return Math.round(value / grid) * grid;
}

function shortActionLabel(id) {
  if (!id) return 'Use';
  const map = {
    salute_raise: 'Raise', final_raise: 'Raise', cup_pick: 'Take', plant_pour_cup: 'Pour', cup_plant: 'Carry',
    plant_gutter: 'Open', gutter_clear: 'Clear', drawer_open: 'Open', kettle_pipe: 'Fit', kettle_heat: 'Heat',
    kettle_meal: 'Share', shelter_rest: 'Rest', bench_open: 'Test', lamp_compare: 'Compare',
    gauge_align: 'Align', invariant_enter: 'Enter', vane_tune: 'Tune', bell_shutter: 'Answer',
    lift_align: 'Align', prints_match: 'Match', fence_ramp: 'Test', winch_raised: 'Model',
    migration_wait: 'Wait', casts_fit: 'Fit', tuner_open: 'Tune', drawer_open_archive: 'Open',
    oru_pulse: 'Teach', model_open: 'Move', summit_open: 'Inspect', gallery_lens: 'Set down',
  };
  if (map[id]) return map[id];
  return id.split('_').slice(-1)[0].replace(/^./, (c) => c.toUpperCase());
}

function actionGlyph(id) {
  if (!id) return '✦';
  if (id.includes('cup') || id.includes('pour') || id.includes('gutter') || id.includes('plant')) return '◒';
  if (id.includes('flag') || id.includes('salute') || id.includes('final')) return '⚑';
  if (id.includes('winch') || id.includes('fence') || id.includes('model') || id.includes('gallery')) return '⌘';
  if (id.includes('tuner') || id.includes('tune') || id.includes('calibrat')) return '◉';
  if (id.includes('mine') || id.includes('ore')) return '◆';
  if (id.includes('bench') || id.includes('lift')) return '⟲';
  if (id.includes('open') || id.includes('drawer')) return '▤';
  if (id.includes('enter') || id.includes('invariant')) return '⌂';
  return '✦';
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function downloadText(filename, text, mime = 'text/plain') {
  downloadBlob(filename, new Blob([text], { type: mime }));
}

function downloadDataUrl(filename, dataUrl) {
  const a = document.createElement('a');
  a.href = dataUrl; a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Ask the browser to warn before closing during an active real-time capture.
window.addEventListener('beforeunload', (event) => {
  if (window.__rainApp?.recording) {
    event.preventDefault();
    event.returnValue = '';
  }
});

const app = new RainApp();
window.__rainApp = app;
app.init();
