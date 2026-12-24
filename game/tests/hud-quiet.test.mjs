// Quiet HUD contract (site/index.html, site/src/styles.css, site/src/ui/shell.js).
//
// The play HUD was reduced to corners and icon-first controls: no standing
// captions under the menu icons, an objective tag that shows only icon and
// title until hovered, focused or freshly changed, an opening guide whose
// why/hint fold away after a peek, a save tick that fades instead of printing
// "ticket stamped" forever, a context pill that appears only when there is a
// verb, and Inspect / Evade that appear only when they can be used. These
// tests pin that contract in the three files that own it so a later pass
// cannot quietly bring the clutter back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const html = read('../site/index.html');
const css = read('../site/src/styles.css');
const shell = read('../site/src/ui/shell.js');

// Flatten the stylesheet (comments and whitespace gone) and collect every rule
// block, including those nested inside @media, keeping its prelude chain so a
// test can tell a top-level rule from a responsive or reduced-motion one.
const flatCss = css.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ').trim();
function collectRules(source) {
  const rules = [];
  const stack = [];
  let boundary = 0;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{') {
      stack.push(source.slice(boundary, i).trim());
      boundary = i + 1;
    } else if (ch === '}') {
      const preludes = stack.slice();
      stack.pop();
      rules.push({ preludes, prelude: preludes[preludes.length - 1] || '', chain: preludes.join(' >> '), decls: source.slice(boundary, i) });
      boundary = i + 1;
    }
  }
  return rules;
}
const rules = collectRules(flatCss);
const hasDecl = (decls, re) => re.test(decls || '');
function ruleMatching(preludeRe, opts = {}) {
  const inMedia = opts.inMedia ? new RegExp(opts.inMedia) : null;
  const out = rules.filter((r) => preludeRe.test(r.prelude) && (!inMedia || r.preludes.some((p) => inMedia.test(p))));
  return out.length ? out[out.length - 1] : null; // later rules win in the cascade
}

// ---------------------------------------------------------------------------
// 1. Menu icons: names on hover/focus, not printed under every icon forever.

test('quiet HUD: menu icon captions are hover/focus only (touch keeps them)', () => {
  const base = ruleMatching(/^\.icon-btn::after$/);
  assert.ok(base, '.icon-btn::after rule exists');
  assert.match(base.decls, /display:\s*none/, 'captions hidden by default');
  const hover = ruleMatching(/^\.icon-btn:hover::after/);
  assert.ok(hover, 'hover rule exists');
  assert.match(hover.decls, /display:\s*block/, 'caption appears on hover/focus');
  assert.match(hover.prelude, /:focus-visible::after/, 'keyboard focus reveals it too');
  const touch = ruleMatching(/body\.touch:not\(\.hide-icon-labels\) \.icon-btn::after/);
  assert.ok(touch, 'touch keeps its small captions');
  assert.match(touch.decls, /display:\s*block/);
  const hideRules = rules.filter((x) => /body\.hide-icon-labels .*icon-btn.*::after/.test(x.prelude));
  assert.ok(hideRules.length > 0, 'hide-icon-labels covers the captions');
  assert.ok(hideRules.some((r) => /display:\s*none\s*!important/.test(r.decls)), 'Button labels setting off hides captions for good');
  // Every menu icon still has an accessible name; the caption is the tooltip
  // (no native title attribute, so it never doubles up with the custom one).
  const iconButtons = [...html.matchAll(/<button[^>]*class="icon-btn"[^>]*>/g)].map((m) => m[0]);
  assert.equal(iconButtons.length, 4, 'four menu icon buttons');
  for (const tag of iconButtons) {
    assert.match(tag, /aria-label="[^"]+"/, `aria-label on ${tag.slice(0, 60)}`);
    assert.ok(!/\stitle="/.test(tag), `no native title tooltip on ${tag.slice(0, 60)}`);
    assert.match(tag, /data-caption="[^"]+"/, 'caption text still available for hover/touch');
  }
});

// ---------------------------------------------------------------------------
// 2. Objective tag: icon + title only; thread and hint on hover/focus/peek.

test('quiet HUD: lead tag is a compact icon + title, detail unfolds on demand', () => {
  assert.match(html, /<button id="lead-chip"[^>]*class="lead-chip"/, 'lead chip button exists');
  assert.match(html, /id="lead-icon"/, 'lead chip has its own icon slot');
  const leadBlock = html.slice(html.indexOf('id="lead-chip"'), html.indexOf('id="save-stamp"'));
  assert.match(leadBlock, /class="lead-copy"[\s\S]*id="lead-title"[\s\S]*class="lead-detail"[\s\S]*id="lead-thread"[\s\S]*id="lead-hint"/,
    'title is always visible; thread and hint sit inside .lead-detail');
  const base = ruleMatching(/^\.lead-chip \.lead-detail$/);
  assert.ok(base, '.lead-chip .lead-detail rule exists');
  assert.match(base.decls, /display:\s*none/, 'detail hidden by default');
  const reveal = ruleMatching(/\.lead-chip:hover \.lead-detail/);
  assert.ok(reveal, 'hover/focus/peek reveal rule exists');
  assert.match(reveal.decls, /display:\s*block/);
  assert.match(reveal.prelude, /:focus-visible \.lead-detail/, 'keyboard focus reveals detail');
  assert.match(reveal.prelude, /\.lead-chip\.peek \.lead-detail/, 'peek reveals detail');
  const title = ruleMatching(/^\.lead-chip strong$/);
  assert.ok(title, '.lead-chip strong rule exists');
  assert.match(title.decls, /white-space:\s*nowrap/, 'title stays on one line');
  assert.match(title.decls, /text-overflow:\s*ellipsis/, 'long titles ellipsize');
  assert.match(title.decls, /overflow:\s*hidden/);
  // Logic: peek on a lead change, retire after 8 s, name the button for readers.
  assert.match(shell, /const leadKey = goal \? '' : lead \?/, 'lead change key');
  assert.match(shell, /chip\.classList\.add\('peek'\)/, 'a changed lead peeks');
  assert.match(shell, /chip\.classList\.remove\('peek'\), 8000\)/, 'peek folds away after 8 s');
  assert.match(shell, /chip\.setAttribute\('aria-label', `Open current story lead: \$\{leadTitle\}\. \$\{leadHint\}`\)/, 'accessible name carries the hint');
  assert.match(shell, /contentIcon\('tab', 'leads'/, 'lead icon uses the journal signpost drawing');
});

// ---------------------------------------------------------------------------
// 3. Opening guide: title + bar always; kicker, why and hint only in a peek.

test('quiet HUD: opening guide peeks its hint and then folds away', () => {
  const guide = html.slice(html.indexOf('id="opening-guide"'), html.indexOf('id="lead-chip"'));
  assert.match(guide, /id="opening-title"[\s\S]*class="opening-detail"[\s\S]*id="opening-kicker"[\s\S]*id="opening-why"[\s\S]*id="opening-hint"/,
    'kicker, why and hint live inside .opening-detail, below the title');
  assert.match(guide, /class="opening-bar"[\s\S]*id="opening-progress"/, 'slim progress bar stays visible');
  const base = ruleMatching(/^\.opening-detail$/);
  assert.ok(base, '.opening-detail rule exists');
  assert.match(base.decls, /display:\s*none/, 'opening detail hidden by default');
  const reveal = ruleMatching(/\.opening-guide\.peek \.opening-detail$/);
  assert.ok(reveal, 'peek reveal rule exists');
  assert.match(reveal.decls, /display:\s*block/);
  // Logic: keyed on kicker + title (so the 18:12 countdown cannot re-peek), 8 s.
  assert.match(shell, /const goalKey = `\$\{goal\.kicker\}\|\$\{goal\.title\}`;/, 'peek key is stage + title, not the countdown');
  assert.match(shell, /guide\.classList\.add\('peek'\)/);
  assert.match(shell, /guide\.classList\.remove\('peek'\), 8000\)/);
  assert.match(shell, /this\.el\['opening-guide'\]\.classList\.remove\('peek'\)/, 'peek cleared when the opening ends');
});

// ---------------------------------------------------------------------------
// 4. Save stamp: a small ink tick that fades; its words are for screen readers.

test('quiet HUD: save stamp has no standing text and fades after it lands', () => {
  const stamp = html.slice(html.indexOf('id="save-stamp"'), html.indexOf('id="world-banners"'));
  assert.match(stamp, /aria-live="polite"/, 'save state is still announced politely');
  assert.match(stamp, /<span>ticket drying<\/span>/, 'text stays in the DOM for assistive tech');
  const base = ruleMatching(/^\.save-stamp$/);
  assert.ok(base, '.save-stamp rule exists');
  assert.match(base.decls, /opacity:\s*0\b/, 'hidden at rest');
  assert.match(base.decls, /pointer-events:\s*none/);
  const shown = ruleMatching(/\.save-stamp\.saving, \.save-stamp\.saved$/);
  assert.ok(shown, 'saving/saved makes it visible');
  assert.doesNotMatch(shown.decls, /opacity:\s*0(?:;|\s|$)/, 'visible while saving or just saved');
  const settled = ruleMatching(/^\.save-stamp\.settled$/);
  assert.ok(settled, 'settled rule exists');
  assert.match(settled.decls, /opacity:\s*0\b/, 'fades out after settling');
  const words = ruleMatching(/^\.save-stamp span$/);
  assert.ok(words, '.save-stamp span rule exists');
  assert.match(words.decls, /position:\s*absolute/, 'text is visually hidden');
  assert.match(words.decls, /overflow:\s*hidden/);
  assert.match(words.decls, /(?:clip:\s*rect\(|clip-path:\s*inset\()/, 'clipped to a pixel for screen readers only');
  // Logic: settled timer, aria-label, cleared when the next save starts.
  assert.match(shell, /el\.classList\.remove\('settled'\)/, 'a new save clears the settled state');
  assert.match(shell, /setTimeout\(\(\) => el\.classList\.add\('settled'\), 2200\)/, 'settles 2.2 s after saved');
  assert.match(shell, /el\.setAttribute\('aria-label', label\)/, 'save label is exposed through aria-label');
});

// ---------------------------------------------------------------------------
// 5. Context pill and contextual verbs (Inspect in reach, Evade when rolling).

test('quiet HUD: idle context pill hides; Inspect and Evade appear only when usable', () => {
  const idle = ruleMatching(/^\.context-primary\.is-idle$/);
  assert.ok(idle, '.context-primary.is-idle rule exists');
  assert.match(idle.decls, /display:\s*none/, 'idle text pill is not drawn');
  const inspect = ruleMatching(/^#btn-inspect$/);
  assert.ok(inspect, '#btn-inspect base rule exists');
  assert.match(inspect.decls, /display:\s*none/, 'Inspect hidden by default');
  const inspectReady = ruleMatching(/^#btn-inspect\.is-ready$/);
  assert.ok(inspectReady, '#btn-inspect.is-ready rule exists');
  assert.match(inspectReady.decls, /display:\s*flex/, 'Inspect shows when something is in reach');
  const evade = ruleMatching(/^#btn-evade$/);
  assert.ok(evade, '#btn-evade base rule exists');
  assert.match(evade.decls, /display:\s*none/, 'Evade hidden by default');
  const evadeCued = ruleMatching(/^#btn-evade\.is-cued$/);
  assert.ok(evadeCued, '#btn-evade.is-cued rule exists');
  assert.match(evadeCued.decls, /display:\s*flex/, 'Evade shows while a seed-pod is rolling');
  // The shell still owns both switches.
  assert.match(shell, /this\.el\['btn-inspect'\]\?\.classList\?\.toggle\('is-ready', !idleAction\)/, 'is-ready follows the context');
  assert.match(shell, /inspect: 'btn-inspect', evade: 'btn-evade'/, 'pulseControl knows Inspect and Evade');
  assert.match(shell, /el\.classList\.add\('is-cued'\)/, 'pulseControl adds is-cued');
});

// ---------------------------------------------------------------------------
// 6. Action cluster: icon + keycap; labels only on touch; keycap names on hover.

test('quiet HUD: action buttons drop standing labels but keep keycaps, tips and touch labels', () => {
  const cluster = html.slice(html.indexOf('id="action-cluster"'), html.indexOf('id="touch-stick"'));
  assert.match(cluster, /class="action-side"[\s\S]*id="btn-tool"[\s\S]*id="btn-inspect"[\s\S]*id="btn-evade"[\s\S]*id="btn-use"/,
    'secondary verbs share a column beside the primary Use button');
  const ids = ['btn-tool', 'btn-inspect', 'btn-evade', 'btn-use'];
  for (const id of ids) {
    const tag = cluster.match(new RegExp(`<button[^>]*id="${id}"[^>]*>`))?.[0] || '';
    assert.match(tag, /data-tip="[^"]+"/, `${id} carries a hover tip`);
    assert.match(tag, /aria-label="[^"]+"/, `${id} keeps an accessible name`);
    assert.match(cluster, new RegExp(`id="${id}"[\\s\\S]*?<kbd>[^<]+</kbd>`), `${id} keeps its keycap hint`);
  }
  const labels = ruleMatching(/^\.action-btn small$/);
  assert.ok(labels, '.action-btn small rule exists');
  assert.match(labels.decls, /display:\s*none/, 'labels hidden on pointer-fine devices');
  const touch = ruleMatching(/body\.touch:not\(\.hide-icon-labels\) \.action-btn small$/);
  assert.ok(touch, 'touch label rule exists');
  assert.match(touch.decls, /display:\s*block/, 'touch shows short labels (no hover, no keycap)');
  const tip = ruleMatching(/^\.action-btn::after$/);
  assert.ok(tip, '.action-btn::after tip rule exists');
  assert.match(tip.decls, /content:\s*attr\(data-tip\)/, 'tip text comes from data-tip');
  assert.match(tip.decls, /opacity:\s*0\b/, 'tip hidden at rest');
  const tipShow = ruleMatching(/\.action-btn:hover::after, \.action-btn:focus-visible::after$/);
  assert.ok(tipShow, 'tip reveal rule exists');
  assert.match(tipShow.decls, /opacity:\s*1\b/);
  assert.match(shell, /this\.el\['btn-use'\]\.dataset\.tip = `\$\{useLabel\} · E`/, 'primary button tip follows the current verb');
  // The lock rules still hide the whole secondary column while tools are locked.
  const locked = ruleMatching(/body\.lock-tools \.action-side$/);
  assert.ok(locked && /display:\s*none/.test(locked.decls), 'tools locked hides the secondary column');
});

// ---------------------------------------------------------------------------
// 7. Clock subline: two facts, no season word; digits do not jitter.

test('quiet HUD: clock subline reads day + weather only and keeps tabular figures', () => {
  assert.match(shell, /this\.el\['clock-day'\]\.textContent = `Day \$\{state\.calendar\.day\} • \$\{weather\.name\}`;/, 'subline is Day + weather');
  assert.doesNotMatch(shell, /seasonOf/, 'the season word is gone from the HUD');
  assert.doesNotMatch(shell, /Day \$\{state\.calendar\.day\} • \$\{[^}]*\} • \$\{weather\.name\}/, 'no third fact');
  const digits = rules.find((r) => /\.clock-copy strong/.test(r.prelude) && /font-variant-numeric:\s*tabular-nums/.test(r.decls));
  assert.ok(digits, 'clock figures are tabular');
});

// ---------------------------------------------------------------------------
// 8. Region tagline greets on arrival, then recedes; reduced motion is quiet.

test('quiet HUD: region tagline greets then fades, and reduced motion removes the fades', () => {
  const gone = ruleMatching(/\.region-chip:not\(\.fresh\) strong#region-tagline$/);
  assert.ok(gone, 'tagline fade rule exists');
  assert.match(gone.decls, /opacity:\s*0\b/, 'tagline hidden once settled');
  assert.match(shell, /chip\.classList\.add\('fresh'\)/, 'arrival marks the region fresh');
  assert.match(shell, /chip\.classList\.remove\('fresh'\), 7000\)/, 'freshness retires after 7 s');
  assert.match(shell, /const regionKey = `\$\{state\.player\.region\}\|\$\{state\.player\.corridorLabel \|\| ''\}`;/, 'region change is the trigger');
  const rm = ruleMatching(/^\.region-chip strong#region-tagline$/, { inMedia: 'prefers-reduced-motion' });
  assert.ok(rm && /transition:\s*none/.test(rm.decls), 'reduced motion drops the tagline transition');
  const rm2 = ruleMatching(/^\.lead-chip, \.action-btn::after, \.save-stamp$/, { inMedia: 'prefers-reduced-motion' });
  assert.ok(rm2 && /transition:\s*none/.test(rm2.decls), 'reduced motion drops lead, tip and stamp transitions');
});
