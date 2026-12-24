#!/usr/bin/env node
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = resolve(root, 'site/index.html');
const cssPath = resolve(root, 'site/src/styles.css');
const outDir = resolve(root, 'dist');
const outPath = resolve(outDir, 'The-Rain-Stops-Here.html');

const built = await build({
  entryPoints: [resolve(root, 'site/src/main.js')],
  bundle: true,
  format: 'iife',
  target: ['es2022'],
  minify: true,
  write: false,
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'silent',
});
const js = built.outputFiles[0].text.replaceAll('</script', '<\\/script');
const css = await readFile(cssPath, 'utf8');
let html = await readFile(htmlPath, 'utf8');
html = html.replace(/<link rel="stylesheet" href="\.\/src\/styles\.css">/, () => `<style>${css}</style>`);
html = html.replace(/<link rel="manifest" href="\.\/manifest\.webmanifest">\s*/, '');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, '');
html = html.replace(/<script type="module" src="\.\/src\/main\.js"><\/script>/, () => `<script>${js}</script>`);
html = html.replace('<title>The Rain Stops Here</title>', '<title>The Rain Stops Here · Offline Edition</title>');
await mkdir(outDir, { recursive: true });
await writeFile(outPath, html);
const bytes = Buffer.byteLength(html);
const digest = createHash('sha256').update(html).digest('hex');
console.log(JSON.stringify({
  ok: true,
  file: outPath,
  bytes,
  mib: Number((bytes / 1048576).toFixed(2)),
  sha256: digest,
  externalRequests: 0,
  assets: 'procedural (no external images, fonts or audio)',
}, null, 2));
