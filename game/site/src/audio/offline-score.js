/**
 * Deterministic score and sound timeline for The Rain Stops Here.
 *
 * This module is deliberately free of DOM and Web Audio side effects. The live
 * game, the film room, Node tests and the Python WAV renderer all speak the same
 * timing vocabulary: seconds, a 72 BPM pulse, six original motifs and explicit
 * silent-score windows where only location sound may remain.
 */

export const FILM_FPS = 24;
export const FILM_DURATION_SECONDS = 350;
export const FILM_SAMPLE_RATE = 48000;
export const FILM_STEREO_SAMPLE_FRAMES = FILM_DURATION_SECONDS * FILM_SAMPLE_RATE;
export const FILM_VIDEO_FRAMES = FILM_DURATION_SECONDS * FILM_FPS;
export const FILM_BPM = 72;
export const EIGHTH_SECONDS = 60 / FILM_BPM / 2;
export const BEAT_SECONDS = 60 / FILM_BPM;
export const BAR_SECONDS = BEAT_SECONDS * 4;

/**
 * No scored instrument may begin or continue inside these half-open ranges.
 * Location sound, room sound and diegetic effects remain alive.
 */
export const FILM_AUDIO_SILENCE_RANGES = Object.freeze([
  Object.freeze({ id: 'cold-open', start: 0, end: 25, reason: 'The opening waits in location sound.' }),
  Object.freeze({ id: 'spare-drawers', start: 155, end: 166, reason: 'No score under the empty drawers.' }),
  Object.freeze({ id: 'invariant-i', start: 176, end: 188, reason: 'The Invariant plays its own fixed sound.' }),
  Object.freeze({ id: 'invariant-ii', start: 188, end: 199, reason: 'The Invariant laugh and room sound stay unadorned.' }),
]);

export const SCORE_SILENCE_RANGES = FILM_AUDIO_SILENCE_RANGES;

/**
 * Melodies from chapter 15. MIDI 62 is D4, 60 is middle C. `eighths` is the
 * duration/rest length in eighth-note units. A null MIDI value is a rest.
 */
export const MOTIFS = Object.freeze({
  watch: Object.freeze({
    id: 'watch',
    label: 'I · watch',
    instrument: 'muted-brass',
    totalEighths: 8,
    notes: Object.freeze([
      Object.freeze({ midi: 62, eighths: 3 }),
      Object.freeze({ midi: 69, eighths: 1 }),
      Object.freeze({ midi: 65, eighths: 2 }),
      Object.freeze({ midi: null, eighths: 2 }),
    ]),
  }),
  house: Object.freeze({
    id: 'house',
    label: 'II · house',
    instrument: 'felt-keys',
    totalEighths: 8,
    notes: Object.freeze([
      Object.freeze({ midi: 65, eighths: 1 }),
      Object.freeze({ midi: 64, eighths: 1 }),
      Object.freeze({ midi: 62, eighths: 4 }),
      Object.freeze({ midi: 57, eighths: 2 }),
    ]),
  }),
  herd: Object.freeze({
    id: 'herd',
    label: 'III · herd',
    instrument: 'reed-drum',
    totalEighths: 8,
    notes: Object.freeze([
      Object.freeze({ midi: 50, eighths: 2 }),
      Object.freeze({ midi: 52, eighths: 1 }),
      Object.freeze({ midi: 57, eighths: 2 }),
      Object.freeze({ midi: 55, eighths: 1 }),
      Object.freeze({ midi: 50, eighths: 2 }),
    ]),
  }),
  flower: Object.freeze({
    id: 'flower',
    label: 'IV · last flower',
    instrument: 'bowed-string',
    totalEighths: 16,
    notes: Object.freeze([
      Object.freeze({ midi: 69, eighths: 4 }),
      Object.freeze({ midi: 70, eighths: 1 }),
      Object.freeze({ midi: 64, eighths: 3 }),
      Object.freeze({ midi: null, eighths: 8 }),
    ]),
  }),
  answer: Object.freeze({
    id: 'answer',
    label: 'V · answer',
    instrument: 'water-harmonic',
    totalEighths: 8,
    notes: Object.freeze([
      Object.freeze({ midi: null, eighths: 3 }),
      Object.freeze({ midi: 74, eighths: 1 }),
      Object.freeze({ midi: 69, eighths: 2 }),
      Object.freeze({ midi: 72, eighths: 2 }),
    ]),
  }),
  converge: Object.freeze({
    id: 'converge',
    label: 'Convergence · 72 BPM',
    instrument: 'ensemble',
    bpm: 72,
    pedalMidi: 38,
    totalEighths: 56,
    notes: Object.freeze([]),
  }),
});

export const INSTRUMENT_RECIPES = Object.freeze({
  'muted-brass': Object.freeze({ voice: 'A', attack: 0.008, decay: 0.65, partials: [1, 2], detuneCents: [-4, 5] }),
  'felt-keys': Object.freeze({ voice: 'B', attack: 0.018, decay: 0.82, partials: [1, 1.5], detuneCents: [0, 3] }),
  'reed-drum': Object.freeze({ voice: 'B', attack: 0.025, decay: 0.58, partials: [1, 2], detuneCents: [0, -5] }),
  'bowed-string': Object.freeze({ voice: 'C', attack: 0.45, decay: 0.9, partials: [1, 1.003], detuneCents: [-6, 7] }),
  'water-harmonic': Object.freeze({ voice: 'A', attack: 0.06, decay: 0.74, partials: [1, 2.01], detuneCents: [2, -3] }),
  pedal: Object.freeze({ voice: 'B', attack: 0.7, decay: 1.4, partials: [1, 1.002], detuneCents: [-4, 4] }),
  impulse: Object.freeze({ voice: 'D', attack: 0.001, decay: 0.12, partials: [], detuneCents: [] }),
  ensemble: Object.freeze({ voice: 'A-D', attack: 0.02, decay: 0.9, partials: [1, 2], detuneCents: [-5, 5] }),
});

/**
 * The fixed 36-slot assembly from chapter 16. All intervals are half-open.
 */
export const FILM_SLOTS = Object.freeze([
  Object.freeze({ index: 0, id: 'old-seam', start: 0, end: 6, scene: 'station', score: false, level: 0.46 }),
  Object.freeze({ index: 1, id: 'seat-and-flag', start: 6, end: 12, scene: 'station', score: false, level: 0.5 }),
  Object.freeze({ index: 2, id: 'first-evening-wide', start: 12, end: 20, scene: 'station', score: false, level: 0.62 }),
  Object.freeze({ index: 3, id: 'eyes-and-rain', start: 20, end: 25, scene: 'station', score: false, level: 0.58 }),
  Object.freeze({ index: 4, id: 'title', start: 25, end: 28, scene: 'title', score: false, level: 0.22 }),
  Object.freeze({ index: 5, id: 'first-wetting', start: 28, end: 38, scene: 'station', score: true, level: 0.58 }),
  Object.freeze({ index: 6, id: 'pipe-relief', start: 38, end: 49, scene: 'station', score: true, level: 0.5 }),
  Object.freeze({ index: 7, id: 'kettle-and-bowl', start: 49, end: 60, scene: 'station', score: true, level: 0.56 }),
  Object.freeze({ index: 8, id: 'bell-under-water', start: 60, end: 69, scene: 'ward', score: true, level: 0.65 }),
  Object.freeze({ index: 9, id: 'fens-landing', start: 69, end: 79, scene: 'ward', score: true, level: 0.58 }),
  Object.freeze({ index: 10, id: 'home-and-absence', start: 79, end: 90, scene: 'station', score: true, level: 0.56 }),
  Object.freeze({ index: 11, id: 'living-bridge', start: 90, end: 100, scene: 'canopy', score: true, level: 0.64 }),
  Object.freeze({ index: 12, id: 'girder-and-lever', start: 100, end: 112, scene: 'canopy', score: true, level: 0.68 }),
  Object.freeze({ index: 13, id: 'path-changes', start: 112, end: 122, scene: 'canopy', score: true, level: 0.35 }),
  Object.freeze({ index: 14, id: 'procession', start: 122, end: 132, scene: 'canopy', score: true, level: 0.62 }),
  Object.freeze({ index: 15, id: 'flower-cutaway', start: 132, end: 143, scene: 'orchard', score: true, level: 0.42 }),
  Object.freeze({ index: 16, id: 'two-tests', start: 143, end: 155, scene: 'orchard', score: true, level: 0.4 }),
  Object.freeze({ index: 17, id: 'empty-drawers', start: 155, end: 166, scene: 'archiveRoom', score: false, level: 0.34 }),
  Object.freeze({ index: 18, id: 'ordinary-morning', start: 166, end: 176, scene: 'orchard', score: true, level: 0.36 }),
  Object.freeze({ index: 19, id: 'invariant-i', start: 176, end: 188, scene: 'invariant', score: false, level: 0.46 }),
  Object.freeze({ index: 20, id: 'invariant-ii', start: 188, end: 199, scene: 'invariant', score: false, level: 0.46 }),
  Object.freeze({ index: 21, id: 'mis-timed-echo', start: 199, end: 210, scene: 'station', score: true, level: 0.52 }),
  Object.freeze({ index: 22, id: 'far-bank', start: 210, end: 221, scene: 'engine', score: true, level: 0.48 }),
  Object.freeze({ index: 23, id: 'water-becomes-valley', start: 221, end: 233, scene: 'engine', score: true, level: 0.58 }),
  Object.freeze({ index: 24, id: 'levers-turn', start: 233, end: 245, scene: 'engine', score: true, level: 0.52 }),
  Object.freeze({ index: 25, id: 'traveling-wave', start: 245, end: 257, scene: 'engine', score: true, level: 0.62 }),
  Object.freeze({ index: 26, id: 'new-home-old-bench', start: 257, end: 268, scene: 'station', score: true, level: 0.56 }),
  Object.freeze({ index: 27, id: 'six-twelve', start: 268, end: 280, scene: 'station', score: true, level: 0.44 }),
  Object.freeze({ index: 28, id: 'primary-gesture', start: 280, end: 290, scene: 'station', score: true, level: 0.52 }),
  Object.freeze({ index: 29, id: 'the-empty-third', start: 290, end: 301, scene: 'station', score: true, level: 0.65 }),
  Object.freeze({ index: 30, id: 'eyes-soften', start: 301, end: 311, scene: 'station', score: true, level: 0.48 }),
  Object.freeze({ index: 31, id: 'room-remembers', start: 311, end: 320, scene: 'station', score: true, level: 0.42 }),
  Object.freeze({ index: 32, id: 'credit-expedition', start: 320, end: 326, scene: 'title', score: true, level: 0.18 }),
  Object.freeze({ index: 33, id: 'game-and-makers', start: 326, end: 331, scene: 'title', score: true, level: 0.16 }),
  Object.freeze({ index: 34, id: 'subtitle-ticket', start: 331, end: 335, scene: 'title', score: true, level: 0.15 }),
  Object.freeze({ index: 35, id: 'coda', start: 335, end: 350, scene: 'station', score: true, level: 0.42 }),
]);

const SCENE_AMBIENCE = Object.freeze({
  station: Object.freeze({ noiseHz: 1100, filter: 'lowpass', color: 0.52, rain: 0.56 }),
  ward: Object.freeze({ noiseHz: 430, filter: 'lowpass', color: 0.74, rain: 0.42 }),
  canopy: Object.freeze({ noiseHz: 760, filter: 'bandpass', color: 0.5, rain: 0.34 }),
  lungworks: Object.freeze({ noiseHz: 170, filter: 'lowpass', color: 0.78, rain: 0.18 }),
  salt: Object.freeze({ noiseHz: 2400, filter: 'highpass', color: 0.28, rain: 0.12 }),
  orchard: Object.freeze({ noiseHz: 680, filter: 'bandpass', color: 0.38, rain: 0.26 }),
  engine: Object.freeze({ noiseHz: 125, filter: 'lowpass', color: 0.82, rain: 0.32 }),
  sound: Object.freeze({ noiseHz: 520, filter: 'lowpass', color: 0.74, rain: 0.16 }),
  northIce: Object.freeze({ noiseHz: 1450, filter: 'bandpass', color: 0.32, rain: 0.18 }),
  southCoast: Object.freeze({ noiseHz: 590, filter: 'lowpass', color: 0.68, rain: 0.22 }),
  invariant: Object.freeze({ noiseHz: 320, filter: 'lowpass', color: 0.62, rain: 0.08 }),
  archiveRoom: Object.freeze({ noiseHz: 210, filter: 'lowpass', color: 0.64, rain: 0.06 }),
  title: Object.freeze({ noiseHz: 640, filter: 'lowpass', color: 0.34, rain: 0.22 }),
});

export const SCENE_AMBIENCE_MIX = SCENE_AMBIENCE;

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

export function midiToFrequency(midi) {
  return 440 * (2 ** ((Number(midi) - 69) / 12));
}

export function isScoreSilentAt(timeSeconds) {
  return FILM_AUDIO_SILENCE_RANGES.some(
    (range) => timeSeconds >= range.start && timeSeconds < range.end,
  );
}

export function scoreIntervalOverlapsSilence(start, end) {
  return FILM_AUDIO_SILENCE_RANGES.some(
    (range) => start < range.end && end > range.start,
  );
}

export function getFilmSlotAt(timeSeconds) {
  return FILM_SLOTS.find((slot) => timeSeconds >= slot.start && timeSeconds < slot.end) ?? null;
}

function clipFilmSlots(duration) {
  if (Math.abs(duration - FILM_DURATION_SECONDS) < 1e-9) return FILM_SLOTS;
  return FILM_SLOTS
    .filter((slot) => slot.start < duration)
    .map((slot) => ({ ...slot, end: Math.min(slot.end, duration) }));
}

/**
 * Turn a motif into plain timed note objects. The convergence arrangement uses
 * the exact chapter-15 instructions: 72 BPM, shared D pedal, staggered watch and
 * house entrances, the herd's uneven steps, the Last Flower's flattened sixth in
 * its own bar, and an answer that enters after the expected downbeat.
 */
export function buildMotifPhrase(motifId, startTime = 0, options = {}) {
  const motif = MOTIFS[motifId];
  if (!motif) throw new Error(`Unknown motif: ${motifId}`);
  const velocity = clamp(Number(options.velocity ?? 0.45), 0, 1.2);
  const pan = clamp(Number(options.pan ?? 0), -1, 1);
  const transpose = Number(options.transpose ?? 0);
  const seed = Number(options.seed ?? 612) | 0;
  const out = [];
  let ordinal = 0;

  const appendPhrase = (id, at, phraseOptions = {}) => {
    const source = MOTIFS[id];
    let cursor = at;
    for (const note of source.notes) {
      const duration = note.eighths * EIGHTH_SECONDS;
      if (note.midi !== null) {
        out.push({
          motif: id,
          instrument: phraseOptions.instrument ?? source.instrument,
          midi: note.midi + transpose + Number(phraseOptions.transpose ?? 0),
          frequency: midiToFrequency(note.midi + transpose + Number(phraseOptions.transpose ?? 0)),
          start: cursor,
          end: cursor + duration,
          duration,
          startTime: cursor,
          endTime: cursor + duration,
          eighths: note.eighths,
          velocity: velocity * Number(phraseOptions.velocityScale ?? 1),
          pan: clamp(pan + Number(phraseOptions.pan ?? 0), -1, 1),
          ordinal: ordinal++,
        });
      }
      cursor += duration;
    }
  };

  if (motifId === 'converge') {
    const base = Number(startTime) + (seed % 3) * 0.0001;
    const pedalStart = base;
    const pedalEnd = base + BAR_SECONDS * 6.15;
    out.push({
      motif: 'converge',
      instrument: 'pedal',
      midi: MOTIFS.converge.pedalMidi,
      frequency: midiToFrequency(MOTIFS.converge.pedalMidi),
      start: pedalStart,
      end: pedalEnd,
      duration: pedalEnd - pedalStart,
      startTime: pedalStart,
      endTime: pedalEnd,
      eighths: 48,
      velocity: velocity * 0.32,
      pan: 0,
      ordinal: ordinal++,
      role: 'shared-pedal',
    });
    appendPhrase('watch', base, { velocityScale: 0.86, pan: -0.28 });
    appendPhrase('house', base + BAR_SECONDS, { velocityScale: 0.76, pan: 0.26 });
    appendPhrase('herd', base + BAR_SECONDS * 2, { velocityScale: 0.72, pan: -0.08 });
    // The Last Flower takes its own bar; its flattened sixth is preserved.
    appendPhrase('flower', base + BAR_SECONDS * 4, { velocityScale: 0.7, pan: 0.12 });
    // The answer starts with three eighths of rest, so its first note arrives
    // just beyond the bar-seven downbeat instead of landing on top of it.
    appendPhrase('answer', base + BAR_SECONDS * 7, { velocityScale: 0.76, pan: 0.32 });
    out.sort((a, b) => a.start - b.start || a.ordinal - b.ordinal);
    return out;
  }

  appendPhrase(motifId, Number(startTime), {});
  return out;
}

function stableFacts(facts = {}) {
  const safe = {};
  const allowed = [
    'wave',
    'farRespondent',
    'flagAction',
    'released',
    'plantCause',
    'waterPolicy',
    'archiveDecision',
    'service',
    'householdCount',
    'season',
  ];
  for (const key of allowed) {
    const value = facts[key];
    if (value === undefined) continue;
    if (typeof value === 'number' && Number.isFinite(value)) safe[key] = value;
    else if (typeof value === 'boolean') safe[key] = value;
    else if (typeof value === 'string') safe[key] = value.slice(0, 80);
  }
  return safe;
}

function hashString(input) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Compile a deterministic, plain-object film sound timeline.
 */
export function scoreTimeline(duration = FILM_DURATION_SECONDS, options = {}) {
  const totalDuration = Number(duration);
  if (!Number.isFinite(totalDuration) || totalDuration <= 0) {
    throw new RangeError('Timeline duration must be a positive finite number.');
  }
  const seed = Number(options.seed ?? 612) >>> 0;
  const sampleRate = Number(options.sampleRate ?? FILM_SAMPLE_RATE);
  if (!Number.isInteger(sampleRate) || sampleRate < 8000) {
    throw new RangeError('sampleRate must be an integer of at least 8000.');
  }
  const facts = stableFacts(options.facts ?? {});
  const events = [];
  let nextId = 0;

  const addEvent = (event) => {
    const start = Math.max(0, Number(event.start));
    const end = Math.min(totalDuration, Number(event.end ?? (start + Number(event.duration))));
    const eventDuration = end - start;
    if (!Number.isFinite(start) || !Number.isFinite(end) || eventDuration <= 0) return null;
    const record = {
      ...event,
      id: `aud-${String(nextId).padStart(5, '0')}`,
      start: Number(start.toFixed(6)),
      end: Number(end.toFixed(6)),
      duration: Number(eventDuration.toFixed(6)),
      startTime: Number(start.toFixed(6)),
      endTime: Number(end.toFixed(6)),
    };
    nextId += 1;
    events.push(record);
    return record;
  };

  const addScorePhrase = (motif, start, phraseOptions = {}) => {
    const phrase = buildMotifPhrase(motif, start, {
      seed,
      velocity: phraseOptions.velocity ?? 0.42,
      pan: phraseOptions.pan ?? 0,
      transpose: phraseOptions.transpose ?? 0,
    });
    for (const note of phrase) {
      if (note.start < 0 || note.end > totalDuration) continue;
      if (scoreIntervalOverlapsSilence(note.start, note.end)) continue;
      addEvent({
        type: 'note',
        category: 'score',
        role: note.role ?? 'melody',
        motif: note.motif,
        instrument: phraseOptions.instrument ?? note.instrument,
        midi: note.midi,
        frequency: Number(note.frequency.toFixed(4)),
        start: note.start,
        end: note.end,
        velocity: Number(note.velocity.toFixed(5)),
        pan: Number(note.pan.toFixed(4)),
        seed: (seed + note.ordinal * 7919) >>> 0,
      });
    }
  };

  const addSfx = (name, start, duration, intensity, extra = {}) => {
    if (scoreIntervalOverlapsSilence(start, start + duration) && extra.score === true) return null;
    return addEvent({
      type: 'sfx',
      category: extra.category ?? 'location',
      name,
      start,
      end: start + duration,
      intensity: clamp(Number(intensity ?? 0.6), 0, 1.5),
      pan: clamp(Number(extra.pan ?? 0), -1, 1),
      scene: extra.scene ?? getFilmSlotAt(start)?.scene ?? 'station',
      caption: extra.caption ?? null,
      direction: extra.direction ?? null,
      seed: (seed + Math.floor(start * 1000) + hashString(name)) >>> 0,
    });
  };

  // Location ambience is continuous, including inside the score-silence ranges.
  for (const slot of FILM_SLOTS) {
    if (slot.start >= totalDuration) continue;
    const start = slot.start;
    const end = Math.min(totalDuration, slot.end);
    addEvent({
      type: 'ambience',
      category: 'location',
      scene: slot.scene,
      slot: slot.id,
      start,
      end,
      level: slot.level,
      silentScore: !slot.score,
      seed: (seed + Math.floor(start * 10) * 131) >>> 0,
    });
  }

  // The score is introduced only after the cold open and title.
  addScorePhrase('watch', 28.8, { velocity: 0.36, pan: -0.18 });
  addScorePhrase('house', 36.0, { velocity: 0.3, pan: 0.2 });
  addScorePhrase('watch', 41.2, { velocity: 0.34, pan: 0.1 });
  addScorePhrase('house', 51.8, { velocity: 0.32, pan: -0.2 });
  addScorePhrase('watch', 62.2, { velocity: 0.33, pan: 0.16 });
  addScorePhrase('house', 72.2, { velocity: 0.29, pan: -0.16 });
  addScorePhrase('watch', 82.0, { velocity: 0.32, pan: 0.2 });
  addScorePhrase('herd', 91.4, { velocity: 0.44, pan: -0.12 });
  addScorePhrase('herd', 103.0, { velocity: 0.38, pan: 0.16, transpose: -2 });
  addScorePhrase('watch', 114.2, { velocity: 0.34, pan: -0.08 });
  addScorePhrase('herd', 121.3, { velocity: 0.33, pan: 0.12 });
  addScorePhrase('flower', 133.0, { velocity: 0.46, pan: 0.08 });
  addScorePhrase('watch', 144.6, { velocity: 0.25, pan: -0.22 });
  addScorePhrase('watch', 168.2, { velocity: 0.32, pan: 0.2 });
  addScorePhrase('watch', 201.2, { velocity: 0.38, pan: -0.18 });
  addScorePhrase('house', 211.4, { velocity: 0.34, pan: 0.2 });
  addScorePhrase('converge', 223.2, { velocity: 0.43, pan: 0 });
  addScorePhrase('herd', 248.2, { velocity: 0.35, pan: -0.1 });
  addScorePhrase('converge', 260.2, { velocity: 0.46, pan: 0 });
  if (facts.wave === true || (facts.farRespondent && facts.farRespondent !== 'none')) {
    addScorePhrase('answer', 289.0, { velocity: 0.48, pan: 0.32 });
  } else {
    addScorePhrase('watch', 291.0, { velocity: 0.31, pan: 0.16 });
  }
  addScorePhrase('house', 304.2, { velocity: 0.35, pan: -0.15 });
  addScorePhrase('watch', 313.2, { velocity: 0.27, pan: 0.14 });
  addScorePhrase('house', 323.4, { velocity: 0.34, pan: -0.08 });
  addScorePhrase('watch', 329.0, { velocity: 0.26, pan: 0.1 });
  if (facts.flagAction === 'rest') {
    addScorePhrase('house', 337.0, { velocity: 0.29, pan: 0.1 });
  } else if (facts.wave === true || (facts.farRespondent && facts.farRespondent !== 'none')) {
    addScorePhrase('answer', 337.0, { velocity: 0.31, pan: 0.28 });
  } else {
    addScorePhrase('house', 337.0, { velocity: 0.27, pan: 0.1 });
  }

  // Diegetic punctuation, drawn from real actions in the edit.
  addSfx('flag', 1.6, 0.9, 0.34, { caption: 'Cloth catches the wind.', pan: -0.2 });
  addSfx('chime', 4.7, 0.22, 0.25, { caption: 'A distant signal clacks.', pan: 0.42, direction: 'far right' });
  addSfx(facts.plantCause === 'gutter' ? 'water' : 'cup', 28.3, 1.2, 0.62, {
    caption: facts.plantCause === 'gutter' ? 'Water runs clear through the gutter.' : 'Water tips from the clay cup.',
    pan: -0.1,
  });
  addSfx('pipe', 39.5, 0.42, 0.52, { caption: 'A long pipe knocks against the platform.', pan: 0.15 });
  addSfx('pipe', 42.0, 0.3, 0.36, { pan: -0.15 });
  addSfx('kettle', 50.0, 1.6, 0.55, { caption: 'The kettle begins to sing.', pan: 0.18 });
  addSfx('splash', 54.2, 0.3, 0.28, { caption: 'A bowl drips.', pan: 0.05 });
  addSfx('bell', 61.1, 1.5, 0.62, { caption: 'A bell rings beyond the flooded wall.', direction: 'left', pan: -0.45 });
  addSfx('water', 66.2, 1.0, 0.42, { pan: 0.15 });
  addSfx('click', 74.0, 0.12, 0.34, { caption: 'A pebble is set on wet stone.', pan: -0.08 });
  addSfx('click', 76.4, 0.12, 0.33, { pan: 0.06 });
  addSfx('warning', 101.0, 0.8, 0.54, { caption: 'A service girder begins to move.', pan: -0.2 });
  addSfx('pipe', 114.1, 0.6, 0.48, { caption: 'A counterweight rises.', pan: 0.18 });
  addSfx('step', 123.0, 0.38, 0.28, { pan: -0.05 });
  addSfx('bird', 133.5, 0.8, 0.3, { pan: 0.32 });
  addSfx('click', 146.0, 0.22, 0.26, { caption: 'A brush touches the flower.', pan: 0.06 });
  addSfx('chime', 151.2, 0.45, 0.26, { pan: -0.12 });
  addSfx('click', 155.35, 0.7, 0.52, { caption: 'A small drawer slides open.', pan: 0.04 });
  addSfx('click', 158.2, 0.55, 0.48, { caption: 'A second drawer.', pan: -0.04 });
  addSfx('door', 161.4, 1.1, 0.42, { caption: 'Hundreds of quiet drawers.', pan: 0 });
  addSfx(facts.archiveDecision === 'plant' ? 'plant' : 'water', 166.9, 1.25, 0.46, {
    caption: facts.archiveDecision === 'plant' ? 'A new seed is planted beside the empty stand.' : 'Water touches the living flower.',
    pan: -0.05,
  });
  addSfx('bird', 170.3, 0.7, 0.25, { pan: 0.3 });
  // The Invariant's fixed sound: bird, drop, breath and the one baked laugh.
  addSfx('bird', 176.5, 0.55, 0.34, { caption: 'A small bird lands outside the glass.', pan: 0.26, scene: 'invariant' });
  addSfx('step', 177.9, 0.28, 0.22, { caption: 'Two hops on the sill.', pan: 0.26, scene: 'invariant' });
  addSfx('water', 181.8, 0.35, 0.3, { caption: 'A single drop falls from the sill.', pan: -0.12, scene: 'invariant' });
  addSfx('bird', 186.4, 0.42, 0.24, { pan: 0.24, scene: 'invariant' });
  addSfx('laugh', 189.8, 0.84, 0.56, {
    caption: 'A soft two-note laugh sounds beyond the door.',
    direction: 'right',
    pan: 0.34,
    scene: 'invariant',
  });
  addSfx('water', 194.2, 0.28, 0.24, { pan: -0.16, scene: 'invariant' });
  addSfx('click', 200.0, 0.28, 0.44, { caption: 'The two-contact bench catches.', pan: -0.06 });
  addSfx('click', 207.0, 0.3, 0.38, { caption: 'The corrected reply returns.', pan: 0.08 });
  addSfx('chime', 208.7, 0.4, 0.3, { pan: 0.12 });
  addSfx('water', 210.8, 0.9, 0.4, { pan: -0.15 });
  addSfx('bell', 218.2, 1.2, 0.32, { pan: 0.34 });
  addSfx('water', 222.4, 1.4, 0.58, { caption: 'The miniature valley fills with moving water.', pan: 0 });
  addSfx('pipe', 226.0, 0.45, 0.44, { pan: 0.2 });
  addSfx('pipe', 234.0, 0.75, 0.5, { caption: 'A pressure sleeve flexes.', pan: -0.22 });
  addSfx('wave', 240.2, 1.4, 0.48, { caption: 'Air leaves every pipe at once.', pan: 0.04 });
  addSfx('water', 246.2, 2.0, 0.52, { caption: 'Water moves through the household channel.', pan: 0 });
  addSfx('bird', 255.0, 0.55, 0.25, { pan: 0.28 });
  addSfx('door', 260.4, 0.85, 0.36, { caption: 'A foreground door opens.', pan: -0.24 });
  addSfx('cup', 268.8, 0.38, 0.32, { pan: 0.08 });
  addSfx('chime', 274.2, 0.48, 0.25, { pan: 0.12 });
  addSfx('flag', 280.6, 1.2, 0.48, { caption: 'A hand lifts the stitched cloth.', pan: -0.12 });
  addSfx('flag', 288.5, 0.8, 0.25, { pan: 0.16, caption: 'The wind worries the loose end.' });
  if (facts.wave === true || (facts.farRespondent && facts.farRespondent !== 'none')) {
    addSfx('chime', 294.7, 0.7, 0.36, { caption: 'A far shape waves back.', direction: 'far right', pan: 0.46 });
  } else {
    addSfx('cup', 294.6, 0.35, 0.22, { caption: 'A cup settles on a warm surface.', pan: 0.05 });
  }
  if (facts.released === true) {
    addSfx('click', 301.6, 0.18, 0.58, { caption: 'The railway latch releases.', pan: -0.34 });
  }
  addSfx('splash', 312.1, 0.32, 0.30, { caption: 'A bowl slides along the table.', pan: 0.1 });
  addSfx('water', 336.4, 1.1, 0.32, { pan: -0.18 });
  addSfx('water', 342.2, 0.9, 0.26, { pan: 0.14 });

  events.sort((a, b) => a.start - b.start || a.end - b.end || a.id.localeCompare(b.id));

  return {
    schema: 'rain-film-audio-timeline-v1',
    duration: totalDuration,
    sampleRate,
    fps: FILM_FPS,
    bpm: FILM_BPM,
    seed,
    facts,
    silenceRanges: FILM_AUDIO_SILENCE_RANGES,
    slots: clipFilmSlots(totalDuration),
    events,
    meta: {
      scoreSilence: FILM_AUDIO_SILENCE_RANGES.map((range) => ({ ...range })),
      noteCount: events.filter((event) => event.type === 'note').length,
      sfxCount: events.filter((event) => event.type === 'sfx').length,
      ambienceCount: events.filter((event) => event.type === 'ambience').length,
      deterministic: true,
    },
  };
}

export function validateTimeline(timeline) {
  const errors = [];
  if (!timeline || typeof timeline !== 'object') return { ok: false, errors: ['Timeline is not an object.'] };
  if (!Number.isFinite(timeline.duration) || timeline.duration <= 0) errors.push('Invalid duration.');
  if (!Array.isArray(timeline.events)) errors.push('Events must be an array.');
  if (!Array.isArray(timeline.slots) || !timeline.slots.length) {
    errors.push('At least one film slot is required.');
  } else if (
    Math.abs(timeline.duration - FILM_DURATION_SECONDS) < 1e-9
    && timeline.slots.length !== 36
  ) {
    errors.push('Exactly 36 film slots are required for the 350-second master.');
  }
  if (errors.length) return { ok: false, errors };
  let previousStart = -1;
  for (const event of timeline.events) {
    if (!Number.isFinite(event.start) || !Number.isFinite(event.end) || event.end <= event.start) {
      errors.push(`Invalid event interval ${event.id}.`);
    }
    if (event.start < 0 || event.end > timeline.duration + 1e-6) {
      errors.push(`Event ${event.id} lies outside the configured duration.`);
    }
    if (event.start + 1e-6 < previousStart) errors.push('Events are not sorted.');
    previousStart = event.start;
    if (event.type === 'note' && scoreIntervalOverlapsSilence(event.start, event.end)) {
      errors.push(`Score note ${event.id} overlaps a score-silence window.`);
    }
  }
  for (let i = 0; i < timeline.slots.length; i += 1) {
    const slot = timeline.slots[i];
    if (i === 0 && slot.start !== 0) errors.push('First slot must start at zero.');
    if (slot.index !== i) errors.push(`Slot ${i} has mismatched index.`);
    if (slot.end <= slot.start) errors.push(`Slot ${slot.id} has an invalid interval.`);
    if (i > 0 && Math.abs(timeline.slots[i - 1].end - slot.start) > 1e-6) {
      errors.push(`Gap before slot ${slot.id}.`);
    }
  }
  if (Math.abs(timeline.slots.at(-1).end - timeline.duration) > 1e-6) {
    errors.push('Slots do not end at the timeline duration.');
  }
  return { ok: errors.length === 0, errors };
}

function createNoiseBuffer(context, seconds = 2, seed = 612) {
  const frames = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(2, frames, context.sampleRate);
  let state = (seed >>> 0) || 0x6d2b79f5;
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < frames; i += 1) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      data[i] = ((state >>> 0) / 0xffffffff) * 2 - 1;
    }
  }
  return buffer;
}

function connectWithPan(context, node, destination, pan = 0) {
  if (typeof context.createStereoPanner === 'function') {
    const panner = context.createStereoPanner();
    panner.pan.value = clamp(pan, -1, 1);
    node.connect(panner);
    panner.connect(destination);
    return panner;
  }
  node.connect(destination);
  return null;
}

function envelopeGain(context, start, duration, peak, attack = 0.02, release = 0.2) {
  const gain = context.createGain();
  const safePeak = Math.max(0.0001, peak);
  const safeAttack = Math.min(Math.max(0.001, attack), Math.max(0.001, duration * 0.5));
  const safeRelease = Math.min(Math.max(0.01, release), Math.max(0.01, duration - safeAttack));
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(safePeak, start + safeAttack);
  gain.gain.setValueAtTime(safePeak, Math.max(start + safeAttack, start + duration - safeRelease));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  return gain;
}

function scheduleScoreNote(context, event, destination) {
  const recipe = INSTRUMENT_RECIPES[event.instrument] ?? INSTRUMENT_RECIPES['muted-brass'];
  const start = Math.max(0, event.start);
  const duration = Math.max(0.06, event.duration);
  const peak = clamp(event.velocity * 0.16, 0.0005, 0.24);
  const filter = context.createBiquadFilter();
  filter.type = event.instrument === 'bowed-string' ? 'lowpass' : 'lowpass';
  filter.frequency.value = event.instrument === 'felt-keys' ? 1250
    : event.instrument === 'bowed-string' ? 1800
      : event.instrument === 'reed-drum' ? 900
        : event.instrument === 'pedal' ? 320 : 2600;
  filter.Q.value = 0.7;
  const gain = envelopeGain(context, start, duration, peak, recipe.attack, Math.min(0.45, duration * 0.32));
  filter.connect(gain);
  connectWithPan(context, gain, destination, event.pan);

  const partials = recipe.partials.length ? recipe.partials : [1];
  partials.forEach((ratio, index) => {
    const osc = context.createOscillator();
    osc.type = event.instrument === 'bowed-string' ? 'sawtooth'
      : event.instrument === 'felt-keys' ? 'triangle'
        : event.instrument === 'reed-drum' ? 'triangle'
          : 'sine';
    const detune = recipe.detuneCents[index] ?? 0;
    osc.frequency.value = event.frequency * ratio;
    osc.detune.value = detune;
    const partialGain = context.createGain();
    partialGain.gain.value = index === 0 ? 1 : 0.24;
    osc.connect(partialGain);
    partialGain.connect(filter);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  });

  if (event.instrument === 'reed-drum' && typeof context.createBufferSource === 'function') {
    const click = context.createBufferSource();
    click.buffer = createNoiseBuffer(context, 0.08, (event.seed ?? 1) + 17);
    const clickFilter = context.createBiquadFilter();
    clickFilter.type = 'bandpass';
    clickFilter.frequency.value = 420;
    clickFilter.Q.value = 3;
    const clickGain = envelopeGain(context, start, Math.min(0.11, duration), peak * 0.35, 0.001, 0.06);
    click.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(destination);
    click.start(start);
    click.stop(start + Math.min(0.12, duration));
  }
}

function scheduleTimelineSfx(context, event, destination) {
  const start = Math.max(0, event.start);
  const baseGain = clamp(event.intensity * 0.16, 0.002, 0.24);
  const osc = context.createOscillator();
  const gain = envelopeGain(context, start, Math.max(0.08, event.duration), baseGain, 0.01, event.duration * 0.45);
  osc.connect(gain);
  connectWithPan(context, gain, destination, event.pan);

  const recipes = {
    step: [105, 'sine', 75],
    water: [520, 'sine', 360],
    cup: [880, 'triangle', 620],
    pick: [340, 'triangle', 280],
    strike: [1240, 'sine', 820],
    chime: [920, 'sine', 920],
    bell: [330, 'sine', 245],
    flag: [260, 'triangle', 210],
    save: [660, 'triangle', 660],
    click: [540, 'square', 260],
    confirm: [520, 'sine', 780],
    cancel: [420, 'triangle', 250],
    harvest: [270, 'triangle', 460],
    plant: [180, 'sine', 130],
    door: [110, 'triangle', 80],
    wave: [190, 'sine', 130],
    pipe: [150, 'triangle', 110],
    laugh: [410, 'sine', 325],
    kettle: [760, 'sine', 920],
    splash: [230, 'sine', 110],
    bird: [1180, 'sine', 1560],
    message: [600, 'triangle', 700],
    warning: [190, 'square', 155],
    fail: [220, 'sawtooth', 130],
  };
  const [from, type, to] = recipes[event.name] ?? [300, 'sine', 220];
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + Math.max(0.08, event.duration));
  osc.start(start);
  osc.stop(start + Math.max(0.08, event.duration) + 0.03);
}

/**
 * Schedule an entire timeline on a live or offline AudioContext. `destination`
 * may be context.destination or another AudioNode in the same context.
 */
export function scheduleTimeline(context, timeline, destination = context.destination) {
  if (!context || typeof context.createGain !== 'function') {
    throw new TypeError('A Web Audio compatible context is required.');
  }
  const master = context.createGain();
  master.gain.value = 0.78;
  const limiter = typeof context.createDynamicsCompressor === 'function'
    ? context.createDynamicsCompressor()
    : null;
  if (limiter) {
    limiter.threshold.value = -8;
    limiter.knee.value = 12;
    limiter.ratio.value = 5;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.18;
    master.connect(limiter);
    limiter.connect(destination);
  } else {
    master.connect(destination);
  }

  const noiseCache = new Map();
  for (const event of timeline.events) {
    if (event.type === 'note') {
      scheduleScoreNote(context, event, master);
      continue;
    }
    if (event.type === 'sfx') {
      scheduleTimelineSfx(context, event, master);
      continue;
    }
    if (event.type === 'ambience') {
      const mix = SCENE_AMBIENCE_MIX[event.scene] ?? SCENE_AMBIENCE_MIX.station;
      const cacheKey = `${event.scene}:${event.seed % 17}`;
      let buffer = noiseCache.get(cacheKey);
      if (!buffer) {
        buffer = createNoiseBuffer(context, 2.3, (event.seed ?? 17) + 991);
        noiseCache.set(cacheKey, buffer);
      }
      // Shared audio buffers, fresh source/filter/gain nodes per interval so
      // overlapping scene envelopes stay independent.
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = mix.filter;
      filter.frequency.value = mix.noiseHz;
      filter.Q.value = 0.7;
      const gain = context.createGain();
      const peak = Math.max(0.0002, event.level * 0.095);
      gain.gain.setValueAtTime(0.0001, event.start);
      gain.gain.linearRampToValueAtTime(peak, event.start + Math.min(1.2, event.duration * 0.25));
      gain.gain.setValueAtTime(peak, Math.max(event.start + 1.2, event.end - Math.min(1.8, event.duration * 0.3)));
      gain.gain.linearRampToValueAtTime(0.0001, event.end);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(event.start);
      source.stop(event.end + 0.04);
    }
  }
  return master;
}

export function encodeAudioBufferToWav(audioBuffer) {
  const channels = Math.min(2, audioBuffer.numberOfChannels);
  const frames = audioBuffer.length;
  const sampleRate = audioBuffer.sampleRate;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const output = new ArrayBuffer(44 + dataSize);
  const view = new DataView(output);
  const writeString = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);
  const channelData = [];
  for (let c = 0; c < channels; c += 1) channelData.push(audioBuffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < frames; i += 1) {
    for (let c = 0; c < channels; c += 1) {
      const sample = clamp(channelData[c][i] ?? 0, -1, 1);
      view.setInt16(offset, sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767), true);
      offset += 2;
    }
  }
  return output;
}

/**
 * Browser-friendly offline renderer. For the 350-second release example, the
 * Python synthesizer is preferred because it can stream and normalize the mix
 * with a tiny memory footprint; this function is useful for previews and tests.
 */
export async function renderOfflineWav(options = {}) {
  const OfflineContext = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  if (!OfflineContext) throw new Error('OfflineAudioContext is unavailable in this environment.');
  const duration = Number(options.duration ?? FILM_DURATION_SECONDS);
  const sampleRate = Number(options.sampleRate ?? FILM_SAMPLE_RATE);
  const seed = Number(options.seed ?? 612);
  const facts = options.facts ?? {};
  const timeline = options.timeline ?? scoreTimeline(duration, { seed, facts, sampleRate });
  const frames = Math.max(1, Math.round(duration * sampleRate));
  const context = new OfflineContext(2, frames, sampleRate);
  scheduleTimeline(context, timeline, context.destination);
  const buffer = await context.startRendering();
  const wav = encodeAudioBufferToWav(buffer);
  const blob = typeof Blob !== 'undefined'
    ? new Blob([wav], { type: 'audio/wav' })
    : null;
  return { blob, wav, buffer, timeline };
}

