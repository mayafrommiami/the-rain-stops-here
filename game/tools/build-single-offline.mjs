#!/usr/bin/env node
// Dependency-free single-file builder (Node built-ins only).
//
// tools/build-single.mjs bundles site/src/main.js with esbuild. Where esbuild is
// not installed (no node_modules), this script produces the same offline file
// dist/The-Rain-Stops-Here.html with a tiny module-registry bundler:
//   · starts at site/src/main.js and inlines every relative module plus the
//     vendored three build (three.module.js + three.core.js),
//   · rewrites static import/export statements into a CommonJS-style
//     __define/__req registry, wrapped per module in strict mode,
//   · inlines site/src/styles.css into the <style> slot, drops the web manifest
//     and import map, and replaces the module entry with the bundled script.
// The code is not minified; the output is larger than the esbuild build but
// runs with no network, server or dependencies.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const entry = resolve(root, 'site/src/main.js');
const THREE_SPECIFIER = 'three';
const THREE_ENTRY = resolve(root, 'site/vendor/three/build/three.module.js');
const outPath = resolve(root, 'dist/The-Rain-Stops-Here.html');

// ── Source scanner: a mask that marks strings, templates, regexes, comments ──
// mask[i]: 0 code, 1 string/template/regex, 2 comment.
function codeMask(src) {
  const n = src.length;
  const mask = new Uint8Array(n);
  const stack = []; // 'tpl' marks an open ${ ... } expression inside a template
  const regexPrev = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '^', '~', '<', '>', '']);
  const regexWords = new Set(['return', 'case', 'typeof', 'instanceof', 'in', 'of', 'delete', 'void', 'new', 'do', 'else', 'yield', 'await']);
  let i = 0;
  let last = '';
  let lastWord = '';
  const scanTemplate = (opening) => {
    // opening=true: i is at the opening backtick. opening=false: i is just past
    // the } that closed a ${ ... } expression and the template text resumes.
    if (opening) { mask[i] = 1; i += 1; }
    while (i < n) {
      const c = src[i];
      if (c === '\\') { mask[i] = 1; if (i + 1 < n) mask[i + 1] = 1; i += 2; continue; }
      if (c === '`') { mask[i] = 1; i += 1; last = ')'; lastWord = ''; return; }
      if (c === '$' && src[i + 1] === '{') { mask[i] = 1; mask[i + 1] = 1; i += 2; stack.push('tpl'); last = '{'; lastWord = ''; return; }
      mask[i] = 1; i += 1;
    }
  };
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') { mask[i] = 2; i += 1; } continue; }
    if (c === '/' && src[i + 1] === '*') { mask[i] = 2; mask[i + 1] = 2; i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { mask[i] = 2; i += 1; } if (i < n) { mask[i] = 2; mask[i + 1] = 2; i += 2; } continue; }
    if (c === '"' || c === "'") {
      mask[i] = 1; i += 1;
      while (i < n) {
        const d = src[i];
        if (d === '\\') { mask[i] = 1; if (i + 1 < n) mask[i + 1] = 1; i += 2; continue; }
        mask[i] = 1; i += 1;
        if (d === c || d === '\n') break;
      }
      last = '"'; lastWord = ''; continue;
    }
    if (c === '`') { scanTemplate(true); continue; }
    if (c === '/' && (regexPrev.has(last) || regexWords.has(lastWord))) {
      mask[i] = 1; i += 1;
      let inClass = false;
      while (i < n) {
        const d = src[i];
        if (d === '\\') { mask[i] = 1; if (i + 1 < n) mask[i + 1] = 1; i += 2; continue; }
        mask[i] = 1; i += 1;
        if (d === '[') inClass = true;
        else if (d === ']') inClass = false;
        else if (d === '/' && !inClass) { while (i < n && /[a-z]/i.test(src[i])) { mask[i] = 1; i += 1; } break; }
        else if (d === '\n') break;
      }
      last = ')'; lastWord = ''; continue;
    }
    if (c === '{') { stack.push('brace'); }
    else if (c === '}') {
      if (stack.length > 0 && stack[stack.length - 1] === 'tpl') { stack.pop(); mask[i] = 1; i += 1; scanTemplate(false); continue; }
      if (stack.length > 0) stack.pop();
    }
    if (!/\s/.test(c)) {
      if (/[A-Za-z_$]/.test(c)) {
        let j = i;
        while (j < n && /[\w$]/.test(src[j])) j += 1;
        lastWord = src.slice(i, j); last = 'w'; i = j; continue;
      }
      last = c; lastWord = '';
    }
    i += 1;
  }
  return mask;
}

// Find top-level import/export statements: [start, end) spans in source text.
function findStatements(src, mask) {
  const out = [];
  const n = src.length;
  for (let i = 0; i < n; i += 1) {
    if (mask[i] !== 0) continue;
    const atLineStart = i === 0 || src[i - 1] === '\n';
    if (!atLineStart) continue;
    const rest = src.slice(i, i + 7);
    const isImport = /^import\b/.test(rest);
    const isExport = /^export\b/.test(rest);
    if (!isImport && !isExport) continue;
    // Do not confuse `import(` (dynamic import) with a static import statement.
    if (isImport && /^import\s*\(/.test(src.slice(i, i + 12))) continue;
    let depth = 0;
    let j = i;
    let end = -1;
    while (j < n) {
      if (mask[j] === 0) {
        const c = src[j];
        if (c === '{' || c === '(' || c === '[') depth += 1;
        else if (c === '}' || c === ')' || c === ']') depth -= 1;
        else if (c === ';' && depth === 0) { end = j + 1; break; }
        else if (c === '\n' && depth === 0) {
          // A statement without a trailing semicolon ends at the line break when
          // the statement is complete (imports always have `from '...'`).
          const soFar = src.slice(i, j);
          if (!isImport || /\bfrom\s*['"][^'"]+['"]\s*$/.test(soFar.trimEnd() + ' ')) { end = j; break; }
        }
      }
      j += 1;
    }
    if (end === -1) continue;
    out.push({ start: i, end, kind: isImport ? 'import' : 'export', text: src.slice(i, end) });
    i = end - 1;
  }
  return out;
}

function parseImportClause(clause) {
  const c = clause.trim();
  const ns = c.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
  if (ns) return { namespace: ns[1] };
  const named = c.match(/^\{([\s\S]*)\}$/);
  if (named) return { named: parseNamedList(named[1]) };
  const defNamed = c.match(/^([A-Za-z_$][\w$]*)\s*,\s*\{([\s\S]*)\}$/);
  if (defNamed) return { defaultName: defNamed[1], named: parseNamedList(defNamed[2]) };
  if (/^[A-Za-z_$][\w$]*$/.test(c)) return { defaultName: c };
  throw new Error('Unsupported import clause: ' + c.slice(0, 120));
}

function parseNamedList(text) {
  return text.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = s.match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/);
    if (!m) throw new Error('Unsupported named specifier: ' + s);
    return { imported: m[1], local: m[2] || m[1] };
  });
}

function transformModule(id, src) {
  const mask = codeMask(src);
  const statements = findStatements(src, mask);
  const exports = []; // [exportedName, localName]
  const pieces = [];
  let cursor = 0;
  const pushCode = (text) => pieces.push(text);
  for (const st of statements) {
    pushCode(src.slice(cursor, st.start));
    cursor = st.end;
    const text = st.text.trim().replace(/\s+$/, '');
    if (st.kind === 'import') {
      const m = text.match(/^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?$/);
      if (!m) throw new Error(`Unsupported import in ${id}: ${text.slice(0, 120)}`);
      const target = resolveSpecifier(id, m[2]);
      const clause = parseImportClause(m[1]);
      const lines = [];
      if (clause.namespace) lines.push(`const ${clause.namespace} = __req(${JSON.stringify(target)});`);
      else {
        const tmp = clause.defaultName && clause.named ? `__m_${pieces.length}` : null;
        if (tmp) lines.push(`const ${tmp} = __req(${JSON.stringify(target)});`);
        if (clause.defaultName) lines.push(`const ${clause.defaultName} = ${tmp ? tmp + '.default' : `__req(${JSON.stringify(target)}).default`};`);
        if (clause.named) {
          const pattern = clause.named.map((n) => (n.imported === n.local ? n.local : `${n.imported}: ${n.local}`)).join(', ');
          lines.push(`const { ${pattern} } = ${tmp ? tmp : `__req(${JSON.stringify(target)})`};`);
        }
      }
      pushCode(lines.join(' '));
      continue;
    }
    // export statements
    let m;
    if ((m = text.match(/^export\s+(async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/))) {
      exports.push([m[2], m[2]]);
      pushCode(text.replace(/^export\s+/, ''));
    } else if ((m = text.match(/^export\s+class\s+([A-Za-z_$][\w$]*)/))) {
      exports.push([m[1], m[1]]);
      pushCode(text.replace(/^export\s+/, ''));
    } else if ((m = text.match(/^export\s+const\s+([A-Za-z_$][\w$]*)/))) {
      exports.push([m[1], m[1]]);
      pushCode(text.replace(/^export\s+/, ''));
    } else if ((m = text.match(/^export\s+default\s+(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/))) {
      exports.push(['default', m[1]]);
      pushCode(text.replace(/^export\s+default\s+/, ''));
    } else if ((m = text.match(/^export\s+default\s+class\s+([A-Za-z_$][\w$]*)/))) {
      exports.push(['default', m[1]]);
      pushCode(text.replace(/^export\s+default\s+/, ''));
    } else if ((m = text.match(/^export\s+default\s+([A-Za-z_$][\w$]*)\s*;?$/))) {
      exports.push(['default', m[1]]);
    } else if ((m = text.match(/^export\s*\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"]\s*;?$/))) {
      // Re-export: export { A, B as C } from './x.js';
      const target = resolveSpecifier(id, m[2]);
      const tmp = `__re_${pieces.length}`;
      pushCode(`var ${tmp} = __req(${JSON.stringify(target)});`);
      for (const n of parseNamedList(m[1])) exports.push([n.local, `${tmp}[${JSON.stringify(n.imported)}]`]);
    } else if ((m = text.match(/^export\s*\{([\s\S]*?)\}\s*;?$/))) {
      for (const n of parseNamedList(m[1])) exports.push([n.local, n.imported]);
    } else {
      throw new Error(`Unsupported export in ${id}: ${text.slice(0, 140)}`);
    }
  }
  pushCode(src.slice(cursor));
  const epilogue = exports.map(([exported, local]) => `__exports[${JSON.stringify(exported)}] = ${local};`).join('\n');
  return `__define(${JSON.stringify(id)}, function (__exports, __req) {\n"use strict";\n${pieces.join('')}\n${epilogue}\n});\n`;
}

// Module ids are repo-relative POSIX paths so the bundle is location-independent.
const ID_BY_FILE = new Map();
function relId(file) {
  return relative(root, file).split('\\').join('/');
}
function resolveSpecifier(fromId, spec) {
  if (spec === THREE_SPECIFIER) return relId(THREE_ENTRY);
  if (spec.startsWith('.')) {
    const fromFile = join(root, fromId);
    const target = resolve(dirname(fromFile), spec);
    return relId(target);
  }
  throw new Error(`Unsupported bare import "${spec}" in ${fromId}`);
}

async function collect(file, seen, order) {
  const id = relId(file);
  if (seen.has(id)) return;
  seen.add(id);
  const src = await readFile(file, 'utf8');
  const mask = codeMask(src);
  const statements = findStatements(src, mask);
  const deps = [];
  for (const st of statements) {
    const m = st.text.trim().match(/\bfrom\s+['"]([^'"]+)['"]/);
    if (!m) {
      if (st.kind === 'import') throw new Error(`Unsupported import in ${id}: ${st.text.slice(0, 100)}`);
      continue;
    }
    deps.push(resolveSpecifier(id, m[1]));
  }
  for (const dep of deps) await collect(join(root, dep), seen, order);
  order.push({ id, file, src });
}

const seen = new Set();
const order = [];
await collect(entry, seen, order);

const parts = [];
parts.push('(function () {');
parts.push('"use strict";');
parts.push('var __factories = {}; var __cache = {};');
parts.push('function __define(id, factory) { __factories[id] = factory; }');
parts.push('function __req(id) { if (__cache[id]) return __cache[id]; var f = __factories[id]; if (!f) throw new Error("missing module " + id); var e = __cache[id] = {}; f(e, __req); return e; }');
for (const mod of order) parts.push(transformModule(mod.id, mod.src));
parts.push(`__req(${JSON.stringify(relId(entry))});`);
parts.push('})();');
const js = parts.join('\n').replace(/<\/script/gi, '<\\/script');

const css = await readFile(resolve(root, 'site/src/styles.css'), 'utf8');
let html = await readFile(resolve(root, 'site/index.html'), 'utf8');
const before = html;
html = html.replace(/<link rel="stylesheet" href="\.\/src\/styles\.css">/, () => `<style>${css}</style>`);
html = html.replace(/<link rel="manifest" href="\.\/manifest\.webmanifest">\s*/, '');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, '');
html = html.replace(/<script type="module" src="\.\/src\/main\.js"><\/script>/, () => `<script>${js}</script>`);
html = html.replace('<title>The Rain Stops Here</title>', '<title>The Rain Stops Here — Offline Edition</title>');
if (html === before || /type="module"/.test(html) || /importmap/.test(html)) throw new Error('index.html template did not match the expected slots');
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, html);
const bytes = Buffer.byteLength(html);
const digest = createHash('sha256').update(html).digest('hex');
console.log(JSON.stringify({
  ok: true,
  file: outPath,
  modules: order.length,
  bytes,
  mib: Number((bytes / 1048576).toFixed(2)),
  sha256: digest,
  builder: 'dependency-free module registry (tools/build-single-offline.mjs)',
}, null, 2));
