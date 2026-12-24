# Audio layer

The game has two matching audio paths, both original and local:

- `audio-engine.js` synthesizes live ambience, effects, captions and the six
  scored motifs through native Web Audio. An `AudioContext` is never created
  until a player gesture calls `await engine.unlock()`.
- `offline-score.js` compiles an immutable, deterministic 350-second film
  timeline. `scheduleTimeline(context, timeline)` schedules it on a Web Audio
  context; `renderOfflineWav()` is useful for short previews.
- `../../../tools/synth_film_audio.py` writes the release stereo WAV using only
  the Python standard library. It also emits a JSON manifest of notes, effects,
  captions, peak normalization and exact sample frames.

## Live API

```js
const audio = new AudioEngine({ seed: 612 });
await audio.unlock();                  // call from click, tap or key gesture
audio.setScene('station');
audio.setWeather('rain');
audio.startScore('watch');
audio.sfx('water', { pan: -0.1 });
const caption = audio.getCaption();    // { text, speaker, direction, startedAt } | null
```

Scenes: `station`, `ward`, `canopy`, `lungworks`, `salt`, `orchard`, `engine`,
`sound`, `northIce`, `southCoast`, `invariant`, `title`, `archiveRoom`.
Weather accepts `clear`/`dry`, `drizzle`, `rain`, `downpour`, `storm` or a
number from `0` to `1.8`.

Motifs: `watch`, `house`, `herd`, `flower`, `answer`, `converge`. Converge runs
at 72 BPM with one shared D pedal, staggered entrances, the Last Flower's own
bar, and an answer beginning after bar seven's expected downbeat.

Effect voices are capped at 36 active synthesized voices, repeat effects are
throttled, score voices ride an AudioContext lookahead queue, and the engine
suspends or disposes without depending on display frames.

## Film timing

`FILM_SLOTS` contains the exact 36 authored intervals and sums to 350 seconds.
`FILM_AUDIO_SILENCE_RANGES` removes scored instruments (never location sound):

- 0–25 s, cold open
- 155–166 s, empty drawers
- 176–188 s and 188–199 s, the Invariant excerpts

The fixed room laugh lands at film time 189.8 s, which is minute phase 37.8 in
the 188–199 excerpt.

## Offline render

```sh
python3 tools/synth_film_audio.py \
  --out proof/film-score.wav --duration 350 --seed 612 \
  --facts proof/film-facts.json --manifest proof/film-audio.json
```

Pass `--timeline` with the JSON output of `scoreTimeline()` to render directly
from a customized editor timeline. The renderer clips all layers exactly at the
requested duration, applies conservative RMS target gain with a smooth algebraic
ceiling below −1 dBFS, and reports the exact frame count, gain, RMS, peak and
SHA-256 in the manifest.

No recorded or spoken performances are supplied. The four optional film voice
windows stay as witnessed actions and location sound rather than synthesized
speech; the fixed two-note laugh is nonverbal and is synthesized in both paths.
