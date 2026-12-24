#!/usr/bin/env node
import { chromium } from 'playwright-core';
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSrt, cleanExportFolderNames } from '../site/src/sim/film-model.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const reuse = args.includes('--reuse-webm');
const setupOnly = args.includes('--setup-only');
const chrome = process.env.LOCAL_BROWSER || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ffmpeg = process.env.FFMPEG_PATH || '/opt/homebrew/bin/ffmpeg';
const ffprobe = process.env.FFPROBE_PATH || '/opt/homebrew/bin/ffprobe';
const workDir = resolve(root, 'proof/film/work');
const publicDir = resolve(root, 'proof/film/The-Rain-Stops-Here');
await mkdir(workDir, { recursive: true });
await mkdir(publicDir, { recursive: true });
const webmPath = resolve(workDir, 'Film.webm');

function run(command, commandArgs, options = {}) {
  return execFileSync(command, commandArgs, { stdio: 'inherit', ...options });
}

let server = null;
let browser = null;
let edit = null;
let previewPaths = null;

if (!reuse || !existsSync(webmPath)) {
  server = spawn(process.execPath, [resolve(root, 'tools/serve.mjs'), '--port', '0'], {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const origin = await new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error('Server did not start.')), 10000);
    let text = '';
    server.stdout.on('data', (chunk) => {
      text += chunk;
      const match = text.match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (match) { clearTimeout(timer); resolveUrl(match[0].slice(0, -1)); }
    });
    server.on('exit', (code) => reject(new Error(`Server exited ${code}: ${text}`)));
  });
  browser = await chromium.launch({
    headless: true, executablePath: chrome,
    args: ['--use-angle=metal', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(0);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 20000 });
  await page.getByRole('button', { name: 'New journey' }).click();
  await page.getByRole('button', { name: 'Punch this ticket' }).click();
  await page.waitForFunction(() => Boolean(window.__rainApp?.state), null, { timeout: 15000 });

  edit = await page.evaluate(async () => {
    const { dispatch, submitPanel, tickWorld } = await import('./src/sim/commands.js');
    const { advanceInvariant } = await import('./src/sim/invariant.js');
    const { buildFilmEdit, validateEdit } = await import('./src/sim/film-model.js');
    // Film cards, the poster and the thumbnail draw lettering onto a canvas,
    // and canvas text does not wait for webfonts. Make sure the bundled faces
    // are loaded before the first frame is rendered, or the title card and the
    // stills fall back to a system face.
    await document.fonts.load('400 96px "Shantell Sans"', 'The Rain Stops Here');
    await document.fonts.load('700 96px "Shantell Sans"', 'The Rain Stops Here');
    await document.fonts.ready;
    const app = window.__rainApp;
    const s = app.state;
    const c = (x) => dispatch(s, x);
    const tr = (r) => {
      const q = c({ type: 'travel', region: r });
      if (!q.ok) throw new Error(`travel ${r}: ${q.reason}`);
    };
    tickWorld(s, 240);
    // Answer the first 18:12 at the pole. The remote resolve_signal prompt
    // refuses while the keeper is away from the flag, and skipping this leaves
    // story I on "The salute" so bench_delay, cast_examine and the summit
    // checks all fail later with "Still needed: The closed gate".
    const firstSignal = c({ type: 'interact', anchor: 'flag', choice: 'salute_observe' });
    if (!firstSignal.ok) throw new Error(`first signal: ${firstSignal.reason}`);
    for (const cmd of [
      { type: 'interact', anchor: 'gutter', choice: 'gutter_clear' },
      { type: 'interact', anchor: 'drawer', choice: 'drawer_open' },
      { type: 'plant_seed', plotId: 'plot.station.1', cropId: 'pocket_bean' },
      { type: 'plant_seed', plotId: 'plot.station.2', cropId: 'pocket_bean' },
      { type: 'interact', anchor: 'kettle', choice: 'kettle_pipe' },
      { type: 'interact', anchor: 'kettle', choice: 'kettle_heat' },
      { type: 'interact', anchor: 'greenhouse', choice: 'pane_greenhouse' },
    ]) c(cmd);
    submitPanel(s, 'kettle_meal', {});
    tr('ward');
    for (const [anchor, choice] of [['bell', 'bell_shutter'], ['ledge', 'ledge_outdoor'], ['stones', 'stones_exchange'], ['liftDial', 'lift_align']]) {
      c({ type: 'interact', anchor, choice });
    }
    tr('station');
    submitPanel(s, 'supper_choice', { choice: 'meal' });
    tr('canopy');
    for (const [anchor, choice] of [['prints', 'prints_match'], ['fence', 'fence_ramp'], ['winch', 'winch_seasonal'], ['shelter', 'migration_wait'], ['report', 'report_count']]) {
      c({ type: 'interact', anchor, choice });
    }
    tr('lungworks');
    c({ type: 'interact', anchor: 'mine', choice: 'mine_borrow' });
    for (let i = 0; i < 8 && !s.lungworks.oreFractured; i++) {
      const r = c({ type: 'interact', anchor: 'mine', choice: 'mine_strike' });
      if (!r.ok) tickWorld(s, 7);
    }
    c({ type: 'interact', anchor: 'rubbing', choice: 'take_rubbing' });
    for (const key of ['a', 'b', 'c']) c({ type: 'interact', anchor: 'vent', choice: `vent_cycle_${key}` });
    c({ type: 'interact', anchor: 'drum', choice: 'drum_recover' });
    c({ type: 'interact', anchor: 'table', choice: 'table_recover' });
    c({ type: 'interact', anchor: 'table', choice: 'entry_shared' });
    c({ type: 'interact', anchor: 'table', choice: 'service_pavilion' });
    tr('salt');
    for (const [anchor, choice] of [['mosaic', 'mosaic_solve'], ['echo', 'echo_right'], ['negative', 'negative_develop']]) {
      c({ type: 'interact', anchor, choice });
    }
    tr('station');
    submitPanel(s, 'bench_delay', { delay: 1, mode: 'cord', snag: true });
    submitPanel(s, 'cast_examine', { uniformChoice: 'hang' });
    c({ type: 'interact', anchor: 'kitchenLamp', choice: 'lamp_compare' });
    submitPanel(s, 'gauge_align', { straight: true, curling: true });
    for (let i = 0; i < 60; i++) advanceInvariant(s, 60);
    c({ type: 'interact', anchor: 'calibration', choice: 'vane_tune' });
    tr('orchard');
    for (let i = 0; i < 3; i++) c({ type: 'interact', anchor: 'casts', choice: 'casts_fit' });
    submitPanel(s, 'tuner_open', { damper: 'ceramic-mid', filtered: true, shutterClosed: true, pitch: 0.53 });
    c({ type: 'interact', anchor: 'bench', choice: 'field_brush' });
    c({ type: 'interact', anchor: 'bench', choice: 'field_slide' });
    c({ type: 'interact', anchor: 'drawers', choice: 'drawer_open_archive' });
    c({ type: 'interact', anchor: 'drawers', choice: 'drawer_open_archive' });
    c({ type: 'interact', anchor: 'stand', choice: 'bulb_press' });
    tr('engine');
    for (const intervals of [[0.55, 0.28, 0.82], [0.72, 0.32, 0.94], [0.55, 0.28, 0.82]]) {
      submitPanel(s, 'oru_pulse', { intervals, repeated: true });
    }
    c({ type: 'interact', anchor: 'lens', choice: 'mode_lens' });
    c({ type: 'interact', anchor: 'lens', choice: 'practice_lens' });
    c({ type: 'interact', anchor: 'chair', choice: 'gallery_lens' });
    submitPanel(s, 'model_open', { policy: 'sky' });
    if (s.calendar.signalPending) {
      const laterSignal = c({ type: 'resolve_signal', action: 'observe' });
      if (!laterSignal.ok) throw new Error(`later signal: ${laterSignal.reason}`);
    }
    for (const payload of [
      { action: 'service', service: 'seasonal' },
      { action: 'clearance', service: 'seasonal' },
      { action: 'witness', witness: 'oru' },
      { action: 'water', policy: 'sky' },
      { action: 'begin' },
    ]) {
      const r = submitPanel(s, 'summit_open', payload);
      if (!r.ok) throw new Error(`summit ${payload.action}: ${r.reason}`);
    }
    const fin = c({ type: 'interact', anchor: 'flag', choice: 'final_raise' });
    if (!fin.ok) throw new Error(`final: ${fin.reason}`);
    app.syncRendererState(true);
    app.state.player.region = 'station';
    app.renderer.loadRegion('station', s);
    app.audio.setScene('station');
    app.updateHudNow(true);
    const built = buildFilmEdit(s);
    const check = validateEdit(built);
    if (!check.ok) throw new Error(check.errors.join(' '));
    app.openFilm({ returnView: 'play' });
    app.filmPlaying = false;
    app.closeFilmAudio();
    app.filmStage.renderAt(0);
    return built;
  });
  await writeFile(resolve(workDir, 'Edit.private.json'), JSON.stringify(edit, null, 2));
  await page.waitForTimeout(500);

  previewPaths = await page.evaluate(async () => ({
    thumbnail: await window.__rainApp.filmStage.thumbnailDataUrl(14),
    poster: await window.__rainApp.filmStage.posterDataUrl(14, 'empty-third'),
  }));
  await writeFile(resolve(workDir, 'thumbnail.dataurl'), previewPaths.thumbnail);
  await writeFile(resolve(workDir, 'poster.dataurl'), previewPaths.poster);

  if (setupOnly) {
    if (errors.length) throw new Error(errors.join('\n'));
    await browser.close();
    browser = null;
    server.kill('SIGTERM');
    server = null;
    console.log(JSON.stringify({
      ok: true, setupOnly: true, editId: edit.id, workDir,
      editFile: resolve(workDir, 'Edit.private.json'),
      thumbnailBytes: previewPaths.thumbnail.length, posterBytes: previewPaths.poster.length,
    }, null, 2));
    process.exit(0);
  }

  if (!reuse) {
    const downloadPromise = page.waitForEvent('download', { timeout: 420000 });
    await page.evaluate(() => window.__rainApp.startBrowserFilmRecording());
    console.log('Clean real-time capture started for 350 seconds…');
    const download = await downloadPromise;
    await download.saveAs(webmPath);
    console.log(`Captured ${webmPath}`);
  }
  if (errors.length) throw new Error(errors.join('\n'));
  await browser.close();
  browser = null;
  server.kill('SIGTERM');
  server = null;
} else {
  const editFile = resolve(workDir, 'Edit.private.json');
  if (!existsSync(editFile)) throw new Error('--reuse-webm needs proof/film/work/Edit.private.json');
  edit = JSON.parse(await readFile(editFile, 'utf8'));
  server = spawn(process.execPath, [resolve(root, 'tools/serve.mjs'), '--port', '0'], {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const origin = await new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error('Server did not start.')), 10000);
    let text = '';
    server.stdout.on('data', (chunk) => {
      text += chunk;
      const match = text.match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (match) { clearTimeout(timer); resolveUrl(match[0].slice(0, -1)); }
    });
  });
  browser = await chromium.launch({
    headless: true, executablePath: chrome,
    args: ['--use-angle=metal', '--enable-webgl'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 20000 });
  previewPaths = await page.evaluate(async (filmEdit) => {
    // Film cards draw lettering on a canvas, which does not wait for webfonts.
    await document.fonts.load('400 96px "Shantell Sans"', 'The Rain Stops Here');
    await document.fonts.load('700 96px "Shantell Sans"', 'The Rain Stops Here');
    await document.fonts.ready;
    const { FilmStage } = await import('./src/film/film-stage.js');
    const { createInitialState } = await import('./src/sim/state.js');
    document.getElementById('film-layer').hidden = false;
    const stage = new FilmStage(document.getElementById('film-canvas'), filmEdit, createInitialState({ seed: 612 }));
    stage.resize(1280, 720);
    const thumbnail = await stage.thumbnailDataUrl(14);
    const poster = await stage.posterDataUrl(14, 'empty-third');
    stage.dispose();
    return { thumbnail, poster };
  }, edit);
  await browser.close();
  browser = null;
  server.kill('SIGTERM');
  server = null;
}

// 48 kHz stereo procedural mix, exact 16,800,000 sample frames.
const factsPath = resolve(workDir, 'Facts.json');
await writeFile(factsPath, JSON.stringify({ summary: edit.summary, subtitle: edit.subtitle }, null, 2));
const wavPath = resolve(workDir, 'Film.wav');
run('python3', [resolve(root, 'tools/synth_film_audio.py'), '--out', wavPath, '--duration', '350', '--seed', '612', '--facts', factsPath]);

const mp4Path = resolve(publicDir, 'Film.mp4');
run(ffmpeg, [
  '-y', '-v', 'warning', '-i', webmPath, '-i', wavPath,
  '-map', '0:v:0', '-map', '1:a:0',
  '-vf', 'tpad=stop_mode=clone:stop_duration=2,fps=24,format=yuv420p',
  '-r', '24', '-t', '350', '-c:v', 'libx264', '-preset', 'fast', '-crf', '18',
  '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2',
  '-movflags', '+faststart', '-map_metadata', '-1', mp4Path,
]);

function dataUrlToBuffer(dataUrl) {
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}
let thumbData = previewPaths?.thumbnail;
let posterData = previewPaths?.poster;
if (!thumbData) thumbData = (await readFile(resolve(workDir, 'thumbnail.dataurl'), 'utf8')).trim();
if (!posterData) posterData = (await readFile(resolve(workDir, 'poster.dataurl'), 'utf8')).trim();
await writeFile(resolve(publicDir, 'Thumbnail.png'), dataUrlToBuffer(thumbData));
await writeFile(resolve(publicDir, 'Poster.png'), dataUrlToBuffer(posterData));
await writeFile(resolve(publicDir, 'Title.txt'), `${edit.metadata.title}\n`);
await writeFile(resolve(publicDir, 'Description.txt'), `${edit.metadata.description}\n`);
await writeFile(resolve(publicDir, 'Credits.txt'), `${edit.credit}

The Rain Stops Here
Original procedural world, animation, film imagery and score.
Made with Three.js 0.180.0 (MIT). Built with Star by FrontierRL.
${edit.voiceCues.length ? `Cleared voice takes: ${edit.voiceCues.map((c) => `${c.cueId}:${c.takeId}`).join(', ')}` : 'No actor takes are included; witnessed actions and location sound stand alone.'}
`);
await writeFile(resolve(publicDir, 'Captions.vtt'), edit.captions);
await writeFile(resolve(publicDir, 'Captions.srt'), buildSrt(edit.captions));

const stillDir = resolve(publicDir, 'Stills');
await mkdir(stillDir, { recursive: true });
const stillTimes = [4, 14, 31, 66, 104, 137, 160, 179, 193, 240, 286, 342];
for (let i = 0; i < stillTimes.length; i++) {
  run(ffmpeg, [
    '-y', '-v', 'error', '-ss', String(stillTimes[i]), '-i', mp4Path,
    '-frames:v', '1', resolve(stillDir, `still-${String(i + 1).padStart(2, '0')}-${stillTimes[i]}s.png`),
  ]);
}

const probe = JSON.parse(execFileSync(ffprobe, [
  '-v', 'error', '-count_frames', '-show_entries',
  'format=duration,size:stream=index,codec_type,codec_name,width,height,r_frame_rate,nb_read_frames,sample_rate,channels,duration',
  '-of', 'json', mp4Path,
], { encoding: 'utf8' }));
const video = probe.streams.find((s) => s.codec_type === 'video');
const audio = probe.streams.find((s) => s.codec_type === 'audio');
if (video.codec_name !== 'h264' || video.width !== 1280 || video.height !== 720 || Number(video.nb_read_frames) !== 8400) {
  throw new Error(`Video verify failed: ${JSON.stringify(video)}`);
}
if (audio.codec_name !== 'aac' || Number(audio.sample_rate) !== 48000 || Number(audio.channels) !== 2) {
  throw new Error(`Audio verify failed: ${JSON.stringify(audio)}`);
}
if (Math.abs(Number(probe.format.duration) - 350) > 0.08) throw new Error(`Duration drift: ${probe.format.duration}`);
run(ffmpeg, ['-v', 'error', '-xerror', '-i', mp4Path, '-f', 'null', '-']);

const files = [];
async function walk(dir) {
  for (const name of await readdir(dir)) {
    const path = join(dir, name);
    const info = await stat(path);
    if (info.isDirectory()) await walk(path);
    else files.push({ path: path.slice(publicDir.length + 1), bytes: info.size });
  }
}
await walk(publicDir);
const textExtensions = ['.txt', '.vtt', '.srt'];
const privacyHits = [];
for (const file of files) {
  if (!textExtensions.some((ext) => file.path.endsWith(ext))) continue;
  const text = await readFile(join(publicDir, file.path), 'utf8');
  if (text.includes('/Users/') || /\bseed\s*[:=]\s*612\b/i.test(text)) privacyHits.push(file.path);
}
if (privacyHits.length) throw new Error(`Private data found in public text: ${privacyHits.join(', ')}`);
if (!edit.metadata.description.trimEnd().endsWith('#TheRainStopsHere')) throw new Error('Final hashtag missing.');
const report = {
  ok: true,
  editId: edit.id,
  generatedAt: new Date().toISOString(),
  output: publicDir,
  video: { codec: video.codec_name, width: video.width, height: video.height, fps: video.r_frame_rate, frames: Number(video.nb_read_frames), duration: Number(video.duration) },
  audio: { codec: audio.codec_name, sampleRate: Number(audio.sample_rate), channels: audio.channels, duration: Number(audio.duration) },
  container: { duration: Number(probe.format.duration), bytes: Number(probe.format.size) },
  privacyHits,
  files,
};
await writeFile(resolve(root, 'proof/film/export-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
