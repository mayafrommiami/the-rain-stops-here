// Six-hour polish pass: film slot colour resets, export-still guard during a
// recording, the latch-release sound fact, and the left-handed HUD prompt.
//
// Each was a verified defect: the invariant side-room and insert cards kept the
// previous shot's light and fog colours when playing through, so the same
// timestamp rendered differently depending on the seek path; Thumbnail/Poster
// re-rendered the live canvas mid-recording; the offline score dropped the
// `released` fact so the latch click never played; and left-handed mode moved
// the centred prompt toward the left-hand cluster, clipping it on phones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreTimeline } from '../site/src/audio/offline-score.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const GAME = resolve(HERE, '..');
const read = (rel) => readFileSync(join(GAME, rel), 'utf8');

test('offline score keeps the released fact and plays the latch click at 301.6 s', () => {
  const released = scoreTimeline(350, { seed: 612, facts: { released: true } });
  assert.equal(released.facts.released, true, 'the whitelist keeps released');
  const latch = released.events.filter((e) => Math.abs(e.start - 301.6) < 0.01);
  assert.equal(latch.length, 1, 'one latch-release event');
  assert.equal(latch[0].type, 'sfx');
  assert.equal(latch[0].name, 'click');
  assert.equal(latch[0].caption, 'The railway latch releases.');
  const folded = scoreTimeline(350, { seed: 612, facts: { released: false } });
  assert.equal(folded.events.filter((e) => Math.abs(e.start - 301.6) < 0.01).length, 0, 'no click unless the latch was released');
});

test('film insert and invariant slots set all their own light and fog colours', () => {
  const src = read('site/src/film/film-stage.js');
  const section = (start, end) => {
    const i = src.indexOf(start);
    assert.ok(i >= 0, `missing ${start}`);
    const j = src.indexOf(end, i);
    assert.ok(j > i, `missing ${end}`);
    return src.slice(i, j);
  };
  const insert = section("else if (plan.kind === 'insert') {", "else if (plan.kind === 'invariant') {");
  for (const line of [
    "this.scene.fog.color.set('#758b90')",
    "this.rim.color.set('#79cadb')",
    "this.ambient.color.set('#8a7389')",
  ]) assert.ok(insert.includes(line), `insert branch sets ${line}`);
  const invariant = section("else if (plan.kind === 'invariant') {", "} else {\n      const set = this.regionSets.get(plan.region)");
  for (const line of [
    "this.scene.fog.color.set('#9b9f91')",
    "this.hemi.color.set('#d6ddc4')",
    "this.hemi.groundColor.set('#6c6863')",
    "this.key.color.set('#ffe0a3')",
    "this.rim.color.set('#79cadb')",
    "this.ambient.color.set('#8a7389')",
  ]) assert.ok(invariant.includes(line), `invariant branch sets ${line}`);
});

test('export stills wait while a WebM recording is running', () => {
  const src = read('site/src/main.js');
  const fn = (name) => {
    const i = src.indexOf(`async ${name}()`);
    assert.ok(i >= 0, `missing ${name}`);
    return src.slice(i, i + 400);
  };
  assert.match(fn('downloadThumbnail'), /if \(this\.recording\)/, 'thumbnail refuses during a recording');
  assert.match(fn('downloadPoster'), /if \(this\.recording\)/, 'poster refuses during a recording');
  const side = src.slice(src.indexOf('async refreshExportSide('), src.indexOf('exportCapabilities() {'));
  assert.match(side, /data-film-action="export-thumbnail"[^>]*\$\{this\.recording \? 'disabled' : ''\}/, 'thumbnail button disabled while recording');
  assert.match(side, /data-film-action="export-poster"[^>]*\$\{this\.recording \? 'disabled' : ''\}/, 'poster button disabled while recording');
});

test('left-handed prompt shifts away from the left cluster and stays centred on touch', () => {
  const css = read('site/src/styles.css');
  const rule = css.match(/body\.left-handed \.context-area \{\s*margin-left:\s*([^;]+);/);
  assert.ok(rule, 'left-handed context rule exists');
  assert.equal(rule[1].trim(), '42px', 'desktop shifts the prompt right, away from the left-hand cluster');
  const touch = css.slice(css.indexOf('body.left-handed .context-area { margin-left: 0; }') - 200);
  assert.ok(css.includes('body.left-handed .context-area { margin-left: 0; }'), 'touch keeps the prompt centred');
  assert.match(touch.slice(0, 260), /@media \(pointer: coarse\), \(max-width: 800px\)/, 'the zero margin sits in the touch/narrow media block');
  const shell = read('site/src/ui/shell.js');
  assert.match(shell, /classList\.toggle\('left-handed', state\.settings\.handedness === 'left'\)/, 'handedness is re-asserted on every HUD update');
});
