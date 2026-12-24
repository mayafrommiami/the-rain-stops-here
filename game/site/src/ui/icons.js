// Fitted vector glyphs drawn as loose ink sketches. The shapes are the same
// on every platform; only the ink is loose: each icon is painted as two
// passes — a confident brush line and a lighter, slightly off-register dry
// pass with broken strokes — and both are pushed through a small turbulence
// filter so straight geometry picks up a hand-drawn wobble.
const PATHS = {
  journal: '<path d="M5 4.5c2.3-.8 4.7-.8 7 .4 2.3-1.2 4.7-1.2 7-.4v14c-2.3-.8-4.7-.8-7 .4-2.3-1.2-4.7-1.2-7-.4z"/><path d="M12 4.9v14"/><path d="M8 8.2c1.2-.2 2.2.1 3 .6M8 11.4c1.2-.2 2.2.1 3 .6M13 8.8c.8-.5 1.8-.8 3-.6M13 12c.8-.5 1.8-.8 3-.6"/>',
  map: '<circle cx="12" cy="12" r="8.2"/><path d="M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3z"/><circle cx="12" cy="12" r="1"/>',
  build: '<path d="M3.8 11.2L12 4l8.2 7.2"/><path d="M6.2 10v9h11.6v-9"/><path d="M9.5 19v-5.8h5V19"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3"/>',
  play: '<path d="M8.2 5.3l10 6.7-10 6.7z" fill="currentColor" stroke="none"/>',
  inspect: '<circle cx="10.6" cy="10.6" r="5.7"/><path d="M14.8 14.8L20 20"/><path d="M8.3 10.6h4.6M10.6 8.3v4.6"/>',
  spark: '<path d="M12 2.8l1.8 5.4 5.4 1.8-5.4 1.8L12 17.2l-1.8-5.4L4.8 10l5.4-1.8z"/><path d="M18.2 15.3l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z"/>',
  evade: '<path d="M4 16.5c4.8-.1 7.5-2.4 8.9-6.1"/><path d="M10.4 10.4l2.5-.3.7 2.5"/><path d="M12.6 18.3c3.2-1.1 5.7-3.5 7.2-7"/>',
  can: '<path d="M8 9.2h8.2v7.7H8z"/><path d="M8.2 9.2c0-1.5 1-2.6 2.6-2.6h3c1.6 0 2.5 1.1 2.5 2.6"/><path d="M10.8 6.6l1.1-3.1h1.1l1.2 3.1"/><path d="M16.2 12.2h3.3l1.4 2.9"/><path d="M20.7 15.2c-.8.4-1.3.8-1.8 1.5M18.6 17.7c-.4.8-.4 1.5-.2 2.3"/>',
  hook: '<path d="M14.8 3.5v4.1c0 5.2-2.2 8.2-5.8 8.2-2.7 0-4.6-1.5-4.6-3.7 0-1.8 1.2-3.1 3-3.1 1.5 0 2.6 1 2.9 2.5"/>',
  pick: '<path d="M4.2 19.8L17.8 6.2"/><path d="M6.5 3.8c4.6.1 8.6 1.6 12 4.6-3.2-.8-6.1-.7-8.8.3"/><path d="M5.4 3.5l1.1 3.7"/>',
  fork: '<path d="M7 2.8v5.8c0 1.4 1 2.2 2.2 2.2h1.2c1.2 0 2.2-.8 2.2-2.2V2.8"/><path d="M12.6 10.8l-2.2 10.6"/><path d="M4.6 17.2l3.2 3.6M19.1 4.1L13 18.8"/>',
  flag: '<path d="M5.2 21V3.8"/><path d="M5.4 4.4l13.2 2.8-4.1 3.2 4.3 3.3-13.4-1.1z" fill="currentColor" fill-opacity=".22"/><circle cx="5.2" cy="2.9" r="1.2"/>',
  rod: '<path d="M5.2 19.2L19 4.8"/><path d="M19 4.8c1.8 3.1 1.7 5.6-.3 7.2"/><path d="M18.6 12c-1.4 0-2.3.6-2.8 1.7"/>',
  lock: '<path d="M6.2 10.8h11.6v8.6H6.2z"/><path d="M8.6 10.8V8.3c0-2 1.5-3.5 3.4-3.5s3.4 1.5 3.4 3.5v2.5"/><path d="M12 13.7v2.6"/>',
  harvest: '<path d="M12 21V9"/><path d="M12 15c-3.8-.2-6.3-2.4-7-6.4 3.9.1 6.4 2.2 7 6.4zM12 12.3c.6-3.8 2.7-6 6.7-6.8-.2 3.8-2.3 6.2-6.7 6.8z"/>',
  plant: '<path d="M12 21v-8"/><path d="M12 13c-3.4-.1-5.8-2-6.6-5.8 3.5.1 5.8 1.8 6.6 5.8zM12 10.2c.6-3 2.3-4.8 5.6-5.5-.1 3.1-1.8 5.1-5.6 5.5z"/>',
  travel: '<path d="M4 12h14"/><path d="M13 7l5 5-5 5"/><path d="M4 7.5v9"/>',
  enter: '<path d="M14.5 4.2H19v15.6h-4.5"/><path d="M4.5 12h10"/><path d="M11 8.5l3.5 3.5-3.5 3.5"/>',
  target: '<circle cx="12" cy="12" r="7.4"/><circle cx="12" cy="12" r="2.4"/><path d="M12 2.2v3.1M12 18.7v3.1M2.2 12h3.1M18.7 12h3.1"/>',
  confirm: '<path d="M4.5 12.5l4.6 4.6L19.8 6.4"/>',
  cancel: '<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/>',
  water: '<path d="M12 2.8C9.1 6.5 6.5 9.8 6.5 13.6a5.5 5.5 0 0011 0C17.5 9.8 14.9 6.5 12 2.8z"/><path d="M9.2 14.3c.1 1.5 1 2.5 2.5 2.8"/>',
  arrowLeft: '<path d="M19 12H5M10 7l-5 5 5 5"/>',
  arrowRight: '<path d="M5 12h14M14 7l5 5-5 5"/>',
  // Brush dabs standing in for the "more" ellipsis and the close cross.
  more: '<circle cx="5.9" cy="12.1" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.55" fill="currentColor" stroke="none"/><circle cx="18.1" cy="12.2" r="1.45" fill="currentColor" stroke="none"/>',
  close: '<path d="M5.7 5.3c4.2 4.3 8.5 8.7 12.8 13.2"/><path d="M18.5 5.1c-4.3 4.5-8.7 8.9-13 13.4"/>',
};

// One shared filter definition lives in the document (appended on the first
// icon() call). It nudges strokes sideways with fine fractal noise so clean
// curves read as hand-inked lines.
const BRUSH_ID = 'rain-brush-rough';
const BRUSH_FILTER = `<filter id="${BRUSH_ID}" x="-16%" y="-16%" width="132%" height="132%" color-interpolation-filters="sRGB">`
  + '<feTurbulence type="fractalNoise" baseFrequency="0.05 0.068" numOctaves="2" seed="7" result="grain"/>'
  + '<feDisplacementMap in="SourceGraphic" in2="grain" scale="1.3" xChannelSelector="R" yChannelSelector="G"/>'
  + '</filter>';

// Stroke weights cycle so neighbouring strokes differ a little, like a brush
// that was pressed harder here and lighter there.
const INK_WEIGHTS = [2.05, 1.55, 1.9, 1.45, 2.15, 1.65, 1.95, 1.5];

let brushDefsReady = false;

function ensureBrushDefs() {
  if (typeof document === 'undefined' || typeof document.createElementNS !== 'function') return false;
  if (brushDefsReady) return true;
  brushDefsReady = true;
  if (document.getElementById?.(BRUSH_ID)) return true;
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  if (!host) { brushDefsReady = false; return false; }
  host.setAttribute('width', '0');
  host.setAttribute('height', '0');
  host.setAttribute('aria-hidden', 'true');
  host.setAttribute('focusable', 'false');
  host.style.position = 'absolute';
  host.style.width = '0';
  host.style.height = '0';
  host.style.overflow = 'hidden';
  host.innerHTML = `<defs>${BRUSH_FILTER}</defs>`;
  const parent = document.body || document.documentElement;
  if (!parent) { brushDefsReady = false; return false; }
  parent.appendChild(host);
  return true;
}

// Gives every stroke path its own brush weight and scales the authored ones
// (for the lighter second pass).
function inkedPaths(markup, factor = 1) {
  let i = 0;
  return markup.replace(/<(path|circle|ellipse|line|rect|polyline|polygon)\b([^>]*?)\/>/g, (whole, tag, attrs) => {
    const explicit = /stroke-width="([\d.]+)"/.exec(attrs);
    if (explicit) {
      const scaled = Math.max(0.6, Math.round(parseFloat(explicit[1]) * factor * 100) / 100);
      return `<${tag}${attrs.replace(explicit[0], `stroke-width="${scaled}"`)}/>`;
    }
    const weight = Math.round(INK_WEIGHTS[i % INK_WEIGHTS.length] * factor * 100) / 100;
    i += 1;
    return `<${tag}${attrs} stroke-width="${weight}"/>`;
  });
}

export function icon(name, className = 'ui-icon') {
  const raw = PATHS[name] || PATHS.spark;
  const hasFilter = ensureBrushDefs();
  const filter = hasFilter ? ` filter="url(#${BRUSH_ID})"` : '';
  const main = inkedPaths(raw, 1);
  const dry = inkedPaths(raw, 0.62);
  return `<svg class="${className}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"${filter}>`
    + `<g class="ink-main">${main}</g>`
    + `<g class="ink-dry" transform="translate(0.55 -0.45) rotate(1.8 12 12)" opacity="0.42" stroke-dasharray="6.5 2.6 3.2 1.8 8.5 2.2" fill-opacity="0.12">${dry}</g>`
    + '</svg>';
}

export const TOOL_ICON = { can: 'can', hook: 'hook', pick: 'pick', fork: 'fork', flag: 'flag', rod: 'rod' };
export const TOOL_SHORT = { can: 'Can', hook: 'Hook', pick: 'Pick', fork: 'Fork', flag: 'Flag', rod: 'Rod' };

// ---------------------------------------------------------------------------
// Illustrated content icons: tiny multi-colour brush drawings for menu tiles
// (tabs, building plans, crops, dishes, tickets, materials, threads, regions,
// neighbours, species, skills and state marks). Same wobble filter as the
// line icons, drawn with their own ink and a few warm fills so menus read like
// a shelf of little painted objects rather than a wall of labels.
// ---------------------------------------------------------------------------
const CI = {
  // --- journal tabs ---------------------------------------------------------
  'tab:leads': `<path d="M9.6 21.4V3.4"/><path d="M10 4.8h8.6l2.6 2.6-2.6 2.6H10z" fill="#f0b85a"/><path d="M9.2 11.4H2.4L1 13.3l1.4 1.9h6.8z" fill="#e2574a"/><circle cx="9.6" cy="2.6" r="1.2" fill="#f0b85a"/>`,
  'tab:garden': `<path d="M6.4 10h7.6v7.8H6.4z" fill="#7fb0c8"/><path d="M13.6 12.6l5.8-2.8" stroke-width="2"/><path d="M6.8 10c0-2 1.4-3.2 3.2-3.2h1.8c1.8 0 2.8 1.2 2.8 3.2"/><path d="M20.4 13.6c.9 1.3 1.3 2 1.3 2.8a1.4 1.4 0 0 1-2.8 0c0-.8.5-1.5 1.5-2.8z" fill="#5aa9d6" stroke="none"/>`,
  'tab:home': `<path d="M3.6 11.4L12 4.2l8.4 7.2" stroke-width="1.9"/><path d="M5.8 10.4v9.2h12.4v-9.2z" fill="#f2d79a"/><path d="M9.8 19.4v-5.2h4.4v5.2z" fill="#b65a3f"/><path d="M15.6 7.8v-2.6h2v4.2" fill="#c96a4a"/>`,
  'tab:kitchen': `<path d="M5 11.6h14v6.2a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" fill="#c96a4a"/><path d="M3.6 11.6h16.8" stroke-width="2"/><path d="M9.4 8.8c0-1.4 1-2.2 1-3.4M13.8 8.8c0-1.4 1-2.2 1-3.4" stroke="#b9b3aa"/><path d="M7.8 9.8a4.2 4.2 0 0 1 8.4 0" fill="none"/>`,
  'tab:guide': `<path d="M5 4.5c2.3-.8 4.7-.8 7 .4 2.3-1.2 4.7-1.2 7-.4v14c-2.3-.8-4.7-.8-7 .4-2.3-1.2-4.7-1.2-7-.4z" fill="#f6e3b8"/><path d="M12 4.9v14"/><path d="M8 8.6c1.2-.2 2.2.1 3 .6M8 11.8c1.2-.2 2.2.1 3 .6M13 9.2c.8-.5 1.8-.8 3-.6M13 12.4c.8-.5 1.8-.8 3-.6"/>`,
  'tab:tickets': `<path d="M3.5 8.2h17v2.5a1.4 1.4 0 0 0 0 2.6v2.5h-17v-2.5a1.4 1.4 0 0 0 0-2.6z" fill="#f2c76a"/><path d="M15 8.4v7.2" stroke-dasharray="1.6 1.8"/><circle cx="8.2" cy="12" r="1.9" fill="#b65a3f" stroke="none"/>`,
  'tab:film': `<path d="M4 10.2h16v8.4H4z" fill="#3a4060"/><path d="M4 10.2l1-3.8 15 1.4-.8 3.2z" fill="#e8b04c"/><path d="M8.5 10.4l1.6-3.6M12.5 10.7l1.6-3.6M16.5 11l1.6-3.6"/>`,
  'tab:settings': `<circle cx="12" cy="12" r="3.2" fill="#e8b04c"/><circle cx="12" cy="12" r="6.4"/><path d="M12 3.2v2.6M12 18.2v2.6M3.2 12h2.6M18.2 12h2.6M5.8 5.8l1.9 1.9M16.3 16.3l1.9 1.9M18.2 5.8l-1.9 1.9M7.7 16.3l-1.9 1.9" stroke-width="2"/>`,

  // --- building plans -------------------------------------------------------
  'building:cistern': `<path d="M6 8.4h12v9.4a1.6 1.6 0 0 1-1.6 1.6H7.6A1.6 1.6 0 0 1 6 17.8z" fill="#7fb0c8"/><path d="M6 11c3 1.3 9 1.3 12 0" stroke="#2f6f90"/><path d="M4.4 8.4h15.2" stroke-width="2"/><path d="M8.8 6.4c0-1.6 1.4-2.6 3.2-2.6s3.2 1 3.2 2.6" fill="#f6e3b8"/><path d="M9.4 13.4c1 .5 2 .7 2.6.7s1.6-.2 2.6-.7" stroke="#e8f4fa"/>`,
  'building:kitchen': `<path d="M5 12.2h14v5.6a2.4 2.4 0 0 1-2.4 2.4H7.4A2.4 2.4 0 0 1 5 17.8z" fill="#d97a4a"/><path d="M3.8 12.2h16.4" stroke-width="2"/><path d="M8.4 9.6a3.6 3.6 0 0 1 7.2 0z" fill="#f2d79a"/><circle cx="12" cy="7.4" r="1.1" fill="#b65a3f" stroke="none"/><path d="M8 15.2c2.8 1 5.2 1 8 0" stroke="#f0a070"/>`,
  'building:nursery': `<path d="M4.4 17.8h15.2" stroke-width="1.8"/><path d="M6 17.8a6 6 0 0 1 12 0z" fill="#bfe0e6"/><path d="M12 17.4v-4.6" stroke="#3d7a63" stroke-width="1.6"/><path d="M12 14.4c-2.2 0-3.6-1.2-4-3.2 2.2 0 3.6 1.2 4 3.2zM12 13.2c.3-2 1.5-3.1 3.6-3.4-.2 2-1.4 3.2-3.6 3.4z" fill="#6aa85a"/><path d="M8.6 15.6c1.6-.8 3.2-1 4.4-.8" stroke="#fff"/>`,
  'building:animal_pool': `<ellipse cx="12" cy="14.6" rx="8.4" ry="4.4" fill="#8fc8d8"/><path d="M8.2 12.6c2.2-2.4 5.4-2.6 7.8-.6-2.4 2-5.6 1.8-7.8.6z" fill="#f0b85a"/><path d="M16 12l2.8-1.6v4.2z" fill="#f0b85a"/><circle cx="10" cy="12.2" r=".55" fill="#2b2438" stroke="none"/><path d="M5.6 16.6c2 .8 4 .8 6 0s4-.8 6 0" stroke="#e8f6fa"/>`,
  'building:guest_loft': `<path d="M3.6 17.8v-9.2" stroke-width="2"/><path d="M3.8 13.6h16.6v4.2"/><path d="M4.6 12h15v2.2H4.6z" fill="#c96a4a"/><rect x="6.2" y="9.6" width="5" height="2.6" rx="1.2" fill="#f6e3b8"/><path d="M16.6 17.8v-2.4h3.8v2.4" stroke-width="1.8"/><path d="M6.4 14.6c3.4-.6 7-.6 11 0" stroke="#e8906a"/>`,
  'building:workshop': `<path d="M4.4 16.8h15.2v2.4H4.4z" fill="#6a6a7a"/><path d="M6.6 13.8h6.4l1.4 3H5.4z" fill="#8a8a9a"/><path d="M15.4 4.4l4.2 4.2-1.8 1.8-4.2-4.2z" fill="#e8b04c"/><path d="M14.6 8.8L7.2 16.2" stroke-width="2.2"/><path d="M15.2 5.8l1.6 1.6" stroke="#fff6d8"/>`,
  'building:ferry_pier': `<path d="M3 18.8c2-.9 3.6.9 5.6 0s3.8.9 5.8 0 3.6.9 5.6 0" stroke="#3f8f8a"/><path d="M4 11.6h16v2.2H4z" fill="#b98652"/><path d="M6.4 13.8v4.6M11.6 13.8v4.6M16.8 13.8v4.6" stroke-width="1.8"/><path d="M12 11.4V4.6l5.2 1.4-5.2 1.8" fill="#e2574a"/>`,
  'building:raised_bridge': `<path d="M2.6 17.8h18.8" stroke-width="1.8"/><path d="M4 17.6c1-5.6 4.2-8 8-8s7 2.4 8 8" fill="none" stroke-width="2"/><path d="M4.8 13.4c2.2-.6 4.6-.9 7.2-.9s5 .3 7.2.9" stroke="#c9985a" stroke-width="3"/><path d="M6.8 17.4v-3.6M17.2 17.4v-3.6" stroke-width="1.6"/>`,
  'building:school': `<path d="M4 11.2L12 4.6l8 6.6" stroke-width="1.9"/><path d="M5.6 10.6v10h12.8v-10z" fill="#f2d79a"/><path d="M12 7.2v2.6" stroke-width="1.6"/><path d="M10.6 10.6a1.6 1.6 0 0 0 2.8 0z" fill="#e8b04c"/><path d="M9.4 20.6v-4.6h5.2v4.6z" fill="#b65a3f"/><path d="M7.2 13.4h1.6M15.2 13.4h1.6" stroke-width="1.6"/>`,
  'building:pavilion': `<path d="M12 4.6L3.6 18.6h16.8z" fill="#f2d79a"/><path d="M12 4.6L9.2 18.6h5.6z" fill="#e2574a"/><path d="M12 4.6V2.6" stroke-width="2"/><path d="M3 18.8h18"/><path d="M8.2 14.4h7.6" stroke="#fff6d8"/>`,
  'building:signal_house': `<path d="M8.4 21V9.8h7.2V21" fill="#f2d79a"/><path d="M6.6 9.8h10.8" stroke-width="1.9"/><path d="M9.8 5.4h4.4l1 4.4H8.8z" fill="#ffd27a"/><path d="M12 2.4v3" stroke-width="1.8"/><path d="M5 5.6l2.4 1.8M19 5.6l-2.4 1.8" stroke="#e8b04c"/><path d="M10.6 13.4h2.8v3h-2.8z" fill="#b65a3f"/>`,
  'building:public_garden': `<path d="M12 21v-7.4" stroke="#3d7a63" stroke-width="1.8"/><path d="M12 16.4c-2.6-.1-4.2-1.4-4.8-4 2.6.1 4.2 1.4 4.8 4zM12 15c.4-2.4 1.8-3.8 4.4-4.2-.2 2.4-1.7 3.8-4.4 4.2z" fill="#6aa85a"/><circle cx="12" cy="7.6" r="2" fill="#e2574a"/><circle cx="8.8" cy="9.6" r="1.7" fill="#f0b85a"/><circle cx="15.2" cy="9.6" r="1.7" fill="#f0b85a"/><circle cx="9.6" cy="5.4" r="1.6" fill="#e88aa8"/><circle cx="14.4" cy="5.4" r="1.6" fill="#e88aa8"/>`,
  'building:_': `<path d="M3.6 11.4L12 4.2l8.4 7.2" stroke-width="1.9"/><path d="M5.8 10.4v9.2h12.4v-9.2z" fill="#f2d79a"/><path d="M9.8 19.4v-5.2h4.4v5.2z" fill="#b65a3f"/>`,

  // --- crops ----------------------------------------------------------------
  'crop:pocket_bean': `<path d="M5 16.6c1.5-6.6 6-10.2 12.6-10.6.6 5.2-2.8 9.6-9.4 11.2-1.2.3-2.6.2-3.2-.6z" fill="#8fbf5a"/><circle cx="9.4" cy="13.8" r="1.5" fill="#f0d070" stroke="none"/><circle cx="12.8" cy="11.2" r="1.5" fill="#f0d070" stroke="none"/><circle cx="15.6" cy="8.6" r="1.3" fill="#f0d070" stroke="none"/>`,
  'crop:small_carrot': `<path d="M6.2 17.8c1-4.6 4.6-8.4 9.6-10.4l2 2c-1.6 4.8-5 8-9.8 9.8z" fill="#e8853c"/><path d="M15.4 8l1.6-3M16.4 9l2.6-1.4M14.2 7.2l-.8-2.8" stroke="#3d7a63" stroke-width="1.6"/><path d="M9 14.6l1.4 1.2M10.6 12.2l1.4 1.2" stroke="#b65a1f"/>`,
  'crop:glass_tomato': `<circle cx="12" cy="13.6" r="6.2" fill="#e2574a"/><circle cx="9.6" cy="11.6" r="1.4" fill="#ffb0a0" stroke="none"/><path d="M12 7.4l-2.4-2M12 7.4l2.4-2M12 7.4V4.8" stroke="#3d7a63" stroke-width="1.8"/><path d="M14.6 17c1.6-.8 2.6-2 3-3.6" stroke="#ffd0c8"/>`,
  'crop:tin_potato': `<ellipse cx="12" cy="13.6" rx="7.6" ry="5.4" fill="#c9985a"/><circle cx="9.4" cy="11.8" r=".8" fill="#8a5a2a" stroke="none"/><circle cx="13.6" cy="15" r=".8" fill="#8a5a2a" stroke="none"/><circle cx="15" cy="11.4" r=".7" fill="#8a5a2a" stroke="none"/><path d="M6.2 9.4c1.6-1 3-1.2 4.2-1" stroke="#f0d9b0"/>`,
  'crop:lantern_pear': `<path d="M12 3.6c1.8 2.8 5.8 5 5.8 9.6 0 4-2.6 6.4-5.8 6.4s-5.8-2.4-5.8-6.4c0-4.6 4-6.8 5.8-9.6z" fill="#f0c04a"/><path d="M12 3.8V2.2" stroke="#8a5a2a" stroke-width="1.8"/><ellipse cx="9.8" cy="13.8" rx="1.3" ry="2" fill="#fff0b0" stroke="none"/>`,
  'crop:rain_radish': `<circle cx="12" cy="8.6" r="3" fill="#e2574a"/><path d="M8.6 10.6h6.8L12 21.4z" fill="#f6e3e6"/><path d="M12 5.6c-.6-1.6-1.8-2.4-3.4-2.4M12 5.6c.6-1.6 1.8-2.4 3.4-2.4M12 5.6V2.8" stroke="#3d7a63" stroke-width="1.6"/>`,
  'crop:loom_reed': `<path d="M8.6 21c.4-4.6.4-9.6 0-15.2" stroke="#6a9a4a" stroke-width="2.2"/><path d="M14.6 21c-.4-5.4-.4-10.2.4-14.4" stroke="#8ab05a" stroke-width="2.2"/><path d="M12 21V8.4" stroke="#5a8a3a" stroke-width="1.6"/><ellipse cx="15.2" cy="6.6" rx="1.5" ry="2.6" fill="#9a6238"/><ellipse cx="8.6" cy="5.8" rx="1.4" ry="2.4" fill="#9a6238"/>`,
  'crop:ink_cap': `<path d="M5.4 12.4c1-3.6 3.6-5.6 6.6-5.6s5.6 2 6.6 5.6c-2 1.4-4.2 1.8-6.6 1.8s-4.6-.4-6.6-1.8z" fill="#4a3f66"/><path d="M9.6 14.4l.4 4.6h4l.4-4.6" fill="#f2e3c2"/><circle cx="9.6" cy="11" r=".9" fill="#d8c8f0" stroke="none"/><circle cx="13.8" cy="10.2" r=".8" fill="#d8c8f0" stroke="none"/>`,
  'crop:mirror_cress': `<path d="M12 21V9.6" stroke="#3d7a63" stroke-width="1.8"/><path d="M12 9.8C9.6 9.6 7.8 8 7 5.2c2.6.2 4.4 1.8 5 4.6zM12 11.6c.4-2.8 2-4.4 4.6-4.8-.2 2.8-1.6 4.4-4.6 4.8zM12 15.4c-2.2-.1-3.8-1.4-4.4-4 2.4.1 3.8 1.4 4.4 4z" fill="#7fbf6a"/>`,
  'crop:bell_pepper': `<path d="M8.6 8.6c0-1.6 1.4-2.6 3.4-2.6s3.4 1 3.4 2.6c1.4 2 1.8 5.4 1.2 8.2-.4 1.8-2 2.6-4.6 2.6s-4.2-.8-4.6-2.6c-.6-2.8-.2-6.2 1.2-8.2z" fill="#e2574a"/><path d="M12 6.2V4.2" stroke="#3d7a63" stroke-width="2"/><path d="M10.4 6.2c.4-1.2 1-1.8 1.6-1.8s1.2.6 1.6 1.8" stroke="#3d7a63" stroke-width="1.6"/><path d="M9.8 12c.2-1.4.8-2.4 1.6-3" stroke="#ffb0a0"/>`,
  'crop:cloud_cotton': `<circle cx="8.6" cy="10.8" r="3.4" fill="#fff8ea"/><circle cx="13" cy="8.6" r="3.6" fill="#fff8ea"/><circle cx="15.6" cy="12.6" r="3" fill="#f6ecd6"/><circle cx="11" cy="13.2" r="3.4" fill="#fff8ea"/><path d="M12 16.2v3.4c0 1.2-.8 2-2 2" stroke="#9a6238" stroke-width="1.8"/>`,
  'crop:brine_plum': `<circle cx="12" cy="13.8" r="6" fill="#7a4a9a"/><path d="M12 8c.2-1.6-.4-2.6-1.6-3.4" stroke="#6a9a4a" stroke-width="1.8"/><path d="M12 8.2c1.6-.6 2.8-1.6 3.6-3-1.8.2-3 1-3.6 3z" fill="#7fbf6a"/><ellipse cx="9.8" cy="11.8" rx="1.2" ry="1.8" fill="#c8a8e0" stroke="none"/>`,
  'crop:storm_pea': `<path d="M4.8 17c2-6.6 6.6-9.6 12.6-9.8.8 5.2-3 9.4-9.6 10.6-1.2.2-2.4.1-3-.8z" fill="#6aa85a"/><circle cx="9" cy="14" r="1.5" fill="#c8e88a" stroke="none"/><circle cx="12.4" cy="11.6" r="1.5" fill="#c8e88a" stroke="none"/><circle cx="15.4" cy="9.4" r="1.3" fill="#c8e88a" stroke="none"/><path d="M17 5.2l1.4 2 2-.6-1 1.8" stroke="#e8b04c" stroke-width="1.5"/>`,
  'crop:lull_moss': `<path d="M4.6 17.6c1.6-4.6 4-6.8 7.4-6.8s5.8 2.2 7.4 6.8c-2.4.8-4.8 1.2-7.4 1.2s-5-.4-7.4-1.2z" fill="#5f9a6a"/><circle cx="8.6" cy="15.4" r="1" fill="#a8d8a0" stroke="none"/><circle cx="12.4" cy="13.6" r="1.1" fill="#a8d8a0" stroke="none"/><circle cx="15.8" cy="15.8" r=".9" fill="#a8d8a0" stroke="none"/><path d="M12 10.8V8.8c0-.8.6-1.4 1.4-1.4" stroke="#3d7a63" stroke-width="1.6"/>`,
  'crop:hinge_blossom': `<circle cx="12" cy="9" r="2.2" fill="#f0c04a"/><circle cx="8.6" cy="11.6" r="2.4" fill="#e88aa8"/><circle cx="15.4" cy="11.6" r="2.4" fill="#e88aa8"/><circle cx="9.8" cy="15.2" r="2.2" fill="#f0a0b8"/><circle cx="14.2" cy="15.2" r="2.2" fill="#f0a0b8"/><path d="M12 17.4V21" stroke="#3d7a63" stroke-width="1.8"/><path d="M12 19.2c1.8-.2 3-1.2 3.6-3" stroke="#6aa85a" stroke-width="1.8"/>`,
  'crop:last_bell': `<path d="M8.6 5.6c0-1.8 1.6-3 3.4-3s3.4 1.2 3.4 3c0 4 1.8 6 3.2 8.4-2.4 1.4-4.6 2-6.6 2s-4.2-.6-6.6-2c1.4-2.4 3.2-4.4 3.2-8.4z" fill="#f2e08a"/><path d="M12 16v2.4" stroke="#3d7a63" stroke-width="1.8"/><circle cx="12" cy="19.6" r="1.4" fill="#e8b04c" stroke="none"/><path d="M10 10.4a2 2 0 0 1 2-2" stroke="#fff6c8"/>`,
  'crop:_': `<path d="M12 21v-8" stroke="#3d7a63" stroke-width="1.8"/><path d="M12 13c-3.4-.1-5.8-2-6.6-5.8 3.5.1 5.8 1.8 6.6 5.8zM12 10.2c.6-3 2.3-4.8 5.6-5.5-.1 3.1-1.8 5.1-5.6 5.5z" fill="#6aa85a"/>`,

  // --- cooked dishes --------------------------------------------------------
  'recipe:warm_broth': `<path d="M4.6 11.6h14.8a7.4 7.2 0 0 1-14.8 0z" fill="#e8a85a"/><path d="M3.4 11.6h17.2" stroke-width="1.9"/><path d="M8.6 8.4c0-1.4.8-2 .8-3M12 8.4c0-1.4.8-2 .8-3M15.4 8.4c0-1.4.8-2 .8-3" stroke="#cfc6b8"/><path d="M8.4 15.4c2.4.8 4.8.8 7.2 0" stroke="#f6d8a8"/>`,
  'recipe:boiler_parcels': `<path d="M12 4.8l7.2 3.6v7L12 19l-7.2-3.6v-7z" fill="#c9985a"/><path d="M4.8 8.4L12 12.2l7.2-3.8M12 12.2V19"/><path d="M9.4 6.6l7.2 3.8" stroke="#6a9a4a" stroke-width="1.5"/><circle cx="12" cy="12.2" r="1.4" fill="#e8b04c" stroke="none"/>`,
  'recipe:signal_jam': `<path d="M7.6 9.2h8.8v9.4a1.6 1.6 0 0 1-1.6 1.6H9.2a1.6 1.6 0 0 1-1.6-1.6z" fill="#e2574a"/><path d="M6.6 9.2h10.8" stroke-width="1.9"/><path d="M8.8 6.4h6.4v2.8H8.8z" fill="#f2d79a"/><path d="M8.8 6.4c0-1.2.8-2 2-2h2.4c1.2 0 2 .8 2 2"/><circle cx="10.4" cy="13.6" r="1" fill="#ffd0a0" stroke="none"/><circle cx="14" cy="15.2" r=".8" fill="#ffd0a0" stroke="none"/>`,
  'recipe:rain_salad': `<path d="M4.2 11.8h15.6c-.4 4.8-3.4 7.6-7.8 7.6s-7.4-2.8-7.8-7.6z" fill="#bfe0c8"/><path d="M7 11.6c.6-2.4 2.2-3.6 4-3.6 1.4 0 2.4.6 3.2 1.6.8-1.4 2-2.2 3.6-2.2" fill="#7fbf6a"/><circle cx="10.4" cy="10.4" r="1.6" fill="#e2574a"/><circle cx="14.6" cy="9.8" r="1.3" fill="#f0c04a"/>`,
  'recipe:black_buns': `<circle cx="8.6" cy="13.4" r="4.4" fill="#5a4a5a"/><circle cx="15.2" cy="13.8" r="4.2" fill="#6a5868"/><circle cx="12" cy="9.4" r="4.2" fill="#7a6676"/><path d="M10.6 8.8c.6-.4 1.4-.6 2.4-.6" stroke="#c8b8c8"/>`,
  'recipe:lamp_soup': `<path d="M4.6 13h14.8c-.6 4-3.4 6.2-7.4 6.2S5.2 17 4.6 13z" fill="#f0c04a"/><path d="M3.6 13h16.8" stroke-width="1.9"/><path d="M12 10.4V5.6" stroke-width="1.8"/><path d="M9.4 7.4h5.2l1 3H8.4z" fill="#ffd27a"/><path d="M8.8 11c.6-.5 1.4-.8 2.2-.8" stroke="#fff6c8"/>`,
  'recipe:ferry_cakes': `<ellipse cx="12" cy="16.6" rx="7.4" ry="2.8" fill="#e8b04c"/><ellipse cx="12" cy="13.8" rx="7" ry="2.6" fill="#f0c060"/><ellipse cx="12" cy="11" rx="6.4" ry="2.4" fill="#f6d070"/><path d="M8 10.8c1-1.4 2.4-2 4-2s3 .6 4 2" stroke="#b65a1f"/><path d="M12 8.6V5.4" stroke="#3d7a63" stroke-width="1.8"/><circle cx="12" cy="5" r="1.4" fill="#e2574a"/>`,
  'recipe:sleep_cordial': `<path d="M9.4 8.6h5.2v9.6a2 2 0 0 1-2 2h-1.2a2 2 0 0 1-2-2z" fill="#8a62c0"/><path d="M10 8.6V5.4h4v3.2" fill="#c8a8e0"/><path d="M10.4 4.2h3.2" stroke-width="1.8"/><path d="M14.6 3.2l1.6 1.2" stroke="#e8b04c"/><path d="M9.6 12.4c1.8.6 3 1.6 3.6 3" stroke="#e0d0f4"/>`,
  'recipe:popping_cakes': `<path d="M5 12.4h14c-.4 4.4-3 6.8-7 6.8s-6.6-2.4-7-6.8z" fill="#f2d79a"/><circle cx="8.6" cy="9.6" r="2" fill="#fff4dc"/><circle cx="12" cy="7.8" r="2.2" fill="#fff4dc"/><circle cx="15.4" cy="9.8" r="1.9" fill="#fff4dc"/><path d="M16.8 5.2l1 1.6 1.8-.4" stroke="#e8b04c" stroke-width="1.5"/>`,
  'recipe:shared_roast': `<ellipse cx="12" cy="17.4" rx="9" ry="2.8" fill="#f2e3c2"/><path d="M6.4 14.2c.8-3.6 3.2-5.6 6.4-5.6 2.8 0 4.8 1.6 5.6 4.2-1 2.4-3.2 3.6-6.2 3.6-2.6 0-4.8-.8-5.8-2.2z" fill="#c9703a"/><path d="M18 11.8l2.6-1.4" stroke="#f2e3c2" stroke-width="2.4"/><path d="M8.8 11.6c1.2-.8 2.6-1.2 4.2-1.2" stroke="#f0c090"/>`,
  'recipe:_': `<path d="M4.6 11.6h14.8a7.4 7.2 0 0 1-14.8 0z" fill="#e8a85a"/><path d="M3.4 11.6h17.2" stroke-width="1.9"/>`,

  // --- tickets --------------------------------------------------------------
  'ticket:hearth': `<path d="M3.6 7.8h16.8v2.6a1.6 1.6 0 0 0 0 3.2v2.6H3.6v-2.6a1.6 1.6 0 0 0 0-3.2z" fill="#f2c76a"/><path d="M12 14c-1.7-.7-2.5-1.9-2.3-3.4.2-1.2 1-1.8 1.7-2.9.8.9 1.2 1.7 1.2 2.5 1-.5 1.6-1.2 1.8-2.3.8 1.3 1 2.7.4 4.1-.4 1-1.4 1.7-2.8 2z" fill="#e2574a" stroke="none"/>`,
  'ticket:wanderer': `<path d="M3.6 7.8h16.8v2.6a1.6 1.6 0 0 0 0 3.2v2.6H3.6v-2.6a1.6 1.6 0 0 0 0-3.2z" fill="#bfe0d8"/><circle cx="12" cy="12" r="3.2" fill="#fff8e8"/><path d="M12 9.4l1 1.8 1.8.8-1.8 1-1 1.8-1-1.8-1.8-1 1.8-.8z" fill="#3f8f8a" stroke="none"/>`,
  'ticket:wild': `<path d="M3.6 7.8h16.8v2.6a1.6 1.6 0 0 0 0 3.2v2.6H3.6v-2.6a1.6 1.6 0 0 0 0-3.2z" fill="#cfe0a8"/><path d="M8.8 14.8c.4-3 2.2-4.9 5-5.4.4 2.8-1.4 4.8-5 5.4z" fill="#5f9a52" stroke="none"/><path d="M9.4 14.6l2.6-2.4" stroke="#2f5a34" stroke-width="1.1"/>`,
  'ticket:custom': `<path d="M3.6 7.8h16.8v2.6a1.6 1.6 0 0 0 0 3.2v2.6H3.6v-2.6a1.6 1.6 0 0 0 0-3.2z" fill="#d8c8f0"/><path d="M8 10.4h8M8 12.2h8M8 14h8" stroke-width="1.3"/><circle cx="10.4" cy="10.4" r="1.2" fill="#6a4aa0"/><circle cx="14" cy="12.2" r="1.2" fill="#6a4aa0"/><circle cx="11.4" cy="14" r="1.2" fill="#6a4aa0"/>`,
  'ticket:oneWay': `<path d="M3.6 7.8h16.8v2.6a1.6 1.6 0 0 0 0 3.2v2.6H3.6v-2.6a1.6 1.6 0 0 0 0-3.2z" fill="#f2b8c8"/><path d="M7.4 12h7.4M12.2 9.2l2.8 2.8-2.8 2.8" stroke="#8f2f4a" stroke-width="1.8"/>`,
  'ticket:_': `<path d="M3.6 7.8h16.8v2.6a1.6 1.6 0 0 0 0 3.2v2.6H3.6v-2.6a1.6 1.6 0 0 0 0-3.2z" fill="#f2c76a"/><circle cx="12" cy="12" r="2.4" fill="#b65a3f" stroke="none"/>`,

  // --- materials ------------------------------------------------------------
  'material:brace': `<path d="M5 7h6v4.8h4.8V19H5z" fill="#c9985a"/><circle cx="8" cy="10" r=".9" fill="#5a3a20" stroke="none"/><circle cx="8" cy="16.4" r=".9" fill="#5a3a20" stroke="none"/><circle cx="13" cy="16.4" r=".9" fill="#5a3a20" stroke="none"/>`,
  'material:filter': `<path d="M4.6 6.4h14.8l-5 6.6v6.4h-4.8V13z" fill="#bfe0d8"/><path d="M6.6 9.4h10.8" stroke="#3f8f8a" stroke-width="1.6"/>`,
  'material:glass': `<path d="M5.6 4.6h12.8v14.8H5.6z" fill="#cfe8f0" fill-opacity=".9"/><path d="M8 17l8-10" stroke="#8fc0d0"/><path d="M14 17l3-4" stroke="#8fc0d0"/>`,
  'material:pump': `<circle cx="12" cy="12" r="6" fill="#e8b04c"/><circle cx="12" cy="12" r="2.2" fill="#fff4dc"/><path d="M12 6V3.4M12 20.6V18M6 12H3.4M20.6 12H18" stroke-width="2.2"/>`,
  'material:rope': `<circle cx="12" cy="12.4" r="6" fill="none" stroke="#c9985a" stroke-width="3"/><circle cx="12" cy="12.4" r="2.6" fill="none" stroke="#c9985a" stroke-width="2.4"/><path d="M17.6 15.8c1.4.8 2.4 2 2.6 3.6" stroke="#9a6a3a" stroke-width="2.2"/>`,
  'material:wick': `<path d="M9.6 14h4.8v6.8H9.6z" fill="#f2e3c2"/><path d="M12 14v-2.6" stroke-width="1.8"/><path d="M12 11.2c-1.6-.8-2-2.4-1.2-4.4.8.8 1-1.4 1.2-3.6 1.6 1.8 2.6 3.6 2 5.6-.2.8-.8 1.8-2 2.4z" fill="#f0b85a"/>`,
  'material:lens': `<circle cx="10.6" cy="10.6" r="6" fill="#bfe0f0"/><path d="M15 15l5 5" stroke-width="2.6"/><path d="M8 9.6c.4-1.6 1.6-2.6 3.2-2.8" stroke="#ffffff"/>`,
  'material:cloth': `<path d="M4.6 8h14.8v9.6c-1.8 1-3.6 1-5.4 0-1.8-1-3.6-1-5.2 0-1.6 1-3 1-4.2 0z" fill="#d97a98"/><path d="M4.6 10.6h14.8" stroke="#a85572"/>`,
  'material:roof_ornament': `<path d="M12 4.2l2 4 4.4-1.6-1.8 4.2 3.2 3-4.4.4-1 4.4-2.4-3.6-2.4 3.6-1-4.4-4.4-.4 3.2-3-1.8-4.2 4.4 1.6z" fill="#e8b04c"/>`,
  'material:sand': `<path d="M3.6 18.6c2.8-4.8 5.8-6.8 8.4-6.8s5.6 2 8.4 6.8z" fill="#f2d79a"/><circle cx="9" cy="16.6" r=".8" fill="#c9985a" stroke="none"/><circle cx="13.6" cy="15.4" r=".8" fill="#c9985a" stroke="none"/>`,
  'material:salt_chip': `<path d="M9.4 4.6h5.2l3 4.2-2.6 10.6h-6L6.4 8.8z" fill="#fbf4e6"/><path d="M9.4 4.6L12 9l2.6-4.4M6.4 8.8h11.2" stroke="#b0a8c0"/>`,
  'material:gravel': `<ellipse cx="8.6" cy="14.6" rx="3.6" ry="2.8" fill="#8a8a96"/><ellipse cx="14.6" cy="15" rx="3.2" ry="2.4" fill="#a0a0aa"/><ellipse cx="11.6" cy="10.4" rx="3" ry="2.4" fill="#9a9aa6"/>`,
  'material:scrap': `<path d="M5.4 14.6l4.6-2 2.4 2.6-1 4z" fill="#9a9aa8"/><path d="M11.6 6.6l4.6 1.6-1.4 3.8-3.6-1.8z" fill="#b0b0bc"/><path d="M15.4 13.4l3.2-.8 1 3.2-3.2 1.4z" fill="#8a8a98"/>`,
  'material:clay': `<ellipse cx="12" cy="14.6" rx="6.6" ry="4.6" fill="#c9805a"/><path d="M7.6 11.6c1.6-2.8 7.2-2.8 8.8 0"/><ellipse cx="12" cy="12.4" rx="2.6" ry="1.4" fill="#9a5a3a" stroke="none"/>`,
  'material:hot_stone': `<ellipse cx="12" cy="14.6" rx="6.8" ry="4.4" fill="#6a6470"/><path d="M8.4 10.8c-.8-1.6-.4-2.8.8-3.8M12 9.6c-.6-1.6 0-2.8 1.2-3.6M15.2 10.6c-.4-1.4.2-2.4 1.2-3" stroke="#e8853c" stroke-width="1.8"/>`,
  'material:air_bladder': `<circle cx="12" cy="13.6" r="6.4" fill="#cfe0f0"/><path d="M12 7.2v12.8M6.4 12.2c3.4 1.4 7.8 1.4 11.2 0" stroke="#8fa8c8"/><path d="M10.6 7l1.4-3 1.4 3" fill="#8fa8c8"/>`,
  'material:seed': `<path d="M7 5.4h10v13.2c0 .8-.6 1.4-1.4 1.4H8.4c-.8 0-1.4-.6-1.4-1.4z" fill="#f2d79a"/><path d="M12 16.8v-4.2" stroke="#3d7a63" stroke-width="1.6"/><path d="M12 13.8c-1.8 0-3-1-3.4-2.8 1.8 0 3 1 3.4 2.8zM12 12.6c.2-1.6 1.2-2.6 3-2.8-.2 1.6-1.2 2.6-3 2.8z" fill="#6aa85a"/>`,
  'material:_': `<path d="M9.4 4.6h5.2l3 4.2-2.6 10.6h-6L6.4 8.8z" fill="#fbf4e6"/><path d="M6.4 8.8h11.2" stroke="#b0a8c0"/>`,

  // --- catch tray keepsakes (items granted by the dry drawer) ---------------
  'item:glazed_key': `<path d="M5.2 14.6c1.6-2.8 5-3.6 8-2.2" fill="none"/><path d="M4.4 11.6c.8-3 3.4-5 6.4-5s5 1.8 5.4 4.2c.2 1.8-1 3.2-2.8 3.4l-1.6.2" fill="#6fb7c8"/><path d="M4.6 11.8c1.2-2.6 3.2-4.2 5.8-4.4" stroke="#d8f4fa"/><path d="M15.4 10.6l4.8-1.2" stroke-width="2.2"/><path d="M17.6 10.8l.6 2.4M19.6 10.2l.6 2.4" stroke-width="1.8"/>`,
  'item:chalk': `<path d="M6.4 16.6L16.8 5.6l2.8 2.6L9.4 19.4z" fill="#fffaf0"/><path d="M6.4 16.6l3 2.8-2 .8-1.8-1.8z" fill="#e8ddc8"/><path d="M15.8 7.4l2.6 2.4" stroke="#c8b8a0"/><path d="M4.6 20.4c.8.6 1.8.6 2.6 0M8.8 21.4c.6.4 1.4.4 2 0M17.2 3.6l1.2-1.4" stroke-width="1.4"/>`,
  'item:loan_cloth': `<path d="M5 8.6c2.4-1.2 4.6-1.2 7 0s4.6 1.2 7 0v5.2c-2.4 1.2-4.6 1.2-7 0s-4.6-1.2-7 0z" fill="#e58aa4"/><path d="M5 13.8c2.4-1.2 4.6-1.2 7 0s4.6 1.2 7 0v4.6c-2.4 1.2-4.6 1.2-7 0s-4.6-1.2-7 0z" fill="#c96a86"/><path d="M9.6 10.6h4.6v2.6H9.6z" fill="#fff3d8"/><path d="M12 13.2v2.2" stroke="#6a3a4a"/>`,
  'item:spoon': `<path d="M6.2 19.8c1.8-3.4 4.6-7.2 8-10.4" stroke-width="2.6" stroke="#b98652"/><ellipse cx="15.8" cy="7.4" rx="4.2" ry="3.4" transform="rotate(-36 15.8 7.4)" fill="#d9a86a"/><path d="M14 8.8c1.2-.8 2.4-1.8 3.2-3" stroke="#f6e0b8"/>`,
  'item:drawer': `<path d="M4.2 11.4h15.6v7.2H4.2z" fill="#c9985a"/><path d="M4.2 11.4l2-4.2h11.6l2 4.2z" fill="#e8c88a"/><path d="M10.4 14.2h3.2" stroke="#6a4a2a" stroke-width="2"/><path d="M6.6 19.4h10.8" stroke="#8a6238"/>`,

  // --- story threads --------------------------------------------------------
  'thread:I': `<path d="M6 21.4V4" stroke-width="2.2"/><path d="M6.4 4.8l11.6 2.6-3.4 2.8 3.6 2.8-11.8-.8z" fill="#e2574a"/>`,
  'thread:II': `<path d="M3.8 11.4L12 4.2l8.2 7.2" stroke-width="2"/><path d="M5.8 10.4v9.2h12.4v-9.2z" fill="#7fc0bc"/><path d="M10 19.6v-4.8h4v4.8z" fill="#2a5a66"/>`,
  'thread:III': `<ellipse cx="12" cy="14.8" rx="4.6" ry="3.8" fill="#e8c050"/><circle cx="7.2" cy="9.2" r="1.6" fill="#e8c050"/><circle cx="12" cy="7.6" r="1.7" fill="#e8c050"/><circle cx="16.8" cy="9.2" r="1.6" fill="#e8c050"/>`,
  'thread:IV': `<path d="M5 5.4h9l4 4v9.2H5z" fill="#f2b8c8"/><path d="M12 15.8v-4" stroke="#3d7a63" stroke-width="1.6"/><path d="M12 12.8c-1.8 0-3-1-3.4-2.6 1.8 0 3 1 3.4 2.6zM12 11.6c.2-1.6 1.2-2.4 3-2.6-.2 1.6-1.2 2.4-3 2.6z" fill="#5f9a52"/>`,
  'thread:V': `<path d="M5.6 19.4h12.8" stroke-width="1.9"/><path d="M8.4 19.4V10h7.2v9.4" fill="#9a9ae0"/><path d="M6.6 10h10.8l-1.4-3.2H8z" fill="#5f66a8"/><circle cx="12" cy="13.8" r="2" fill="#ffe08a"/>`,
  'thread:_': `<path d="M12 2.8l1.8 5.4 5.4 1.8-5.4 1.8L12 17.2l-1.8-5.4L4.8 10l5.4-1.8z" fill="#e8b04c"/>`,

  // --- region emblems -------------------------------------------------------
  'region:station': `<path d="M6.4 21.4V4" stroke-width="2.2"/><path d="M6.8 4.8l11.6 2.6-3.4 2.8 3.6 2.8-11.8-.8z" fill="#e2574a"/><path d="M3.4 21.4h6" stroke-width="1.8"/>`,
  'region:ward': `<path d="M3 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 15.4c2-2 4-2 6 0s4 2 6 0 4-2 6 0" stroke="#3f9aa0" stroke-width="2.2"/><circle cx="12" cy="5.6" r="1.6" fill="#8fe6e0"/>`,
  'region:canopy': `<path d="M4.4 19.6C5 10.6 10.4 5 19.6 4.6c.2 8.8-5 14.4-15.2 15z" fill="#7fbf5a"/><path d="M5.8 18.6L15.4 8.8" stroke="#3d7a63"/>`,
  'region:lungworks': `<path d="M5 12.4c.8-3.6 3.4-5.6 7-5.6s6.2 2 7 5.6c-2.2 1.4-4.6 1.8-7 1.8s-4.8-.4-7-1.8z" fill="#8fe6d0"/><path d="M10 14.4l.4 4.6h3.2l.4-4.6" fill="#e8e0f2"/><circle cx="9.4" cy="10.6" r=".9" fill="#fff" stroke="none"/><circle cx="14" cy="9.8" r=".8" fill="#fff" stroke="none"/>`,
  'region:salt': `<path d="M12 3.6l4.4 5-1.6 11.8h-5.6L7.6 8.6z" fill="#fbf4e6"/><path d="M7.6 8.6h8.8M12 3.6v16.8" stroke="#b0a8c0"/>`,
  'region:orchard': `<circle cx="12" cy="13.8" r="6.2" fill="#e2574a"/><path d="M12 7.8c.2-1.6-.4-2.6-1.6-3.4" stroke="#6a9a4a" stroke-width="1.8"/><path d="M12 8c1.6-.6 2.8-1.6 3.6-3-1.8.2-3 1-3.6 3z" fill="#7fbf6a"/>`,
  'region:engine': `<circle cx="12" cy="12" r="5.6" fill="#c8a6ff"/><circle cx="12" cy="12" r="2.2" fill="#2a2440"/><path d="M12 3.6v2.6M12 17.8v2.6M3.6 12h2.6M17.8 12h2.6M6.2 6.2l1.9 1.9M15.9 15.9l1.9 1.9M17.8 6.2l-1.9 1.9M8.1 15.9l-1.9 1.9" stroke-width="2.2"/>`,
  'region:sound': `<circle cx="12" cy="8.8" r="2.8" fill="#ffd27a"/><path d="M3 15c2-1.8 4-1.8 6 0s4 1.8 6 0 4-1.8 6 0M3 19.4c2-1.8 4-1.8 6 0s4 1.8 6 0 4-1.8 6 0" stroke="#3f9aa0" stroke-width="2.2"/>`,
  'region:northIce': `<path d="M12 2.8v18.4M4 7.4l16 9.2M20 7.4L4 16.6" stroke="#9fc8ff" stroke-width="2"/><path d="M9.6 4.8L12 7l2.4-2.2M9.6 19.2L12 17l2.4 2.2" stroke="#9fc8ff"/>`,
  'region:southCoast': `<circle cx="12" cy="9.2" r="3.2" fill="#ffb27a"/><path d="M3 16c2-1.8 4-1.8 6 0s4 1.8 6 0 4-1.8 6 0" stroke="#e8853c" stroke-width="2.4"/>`,
  'region:_': `<path d="M12 2.8l1.8 5.4 5.4 1.8-5.4 1.8L12 17.2l-1.8-5.4L4.8 10l5.4-1.8z" fill="#e8b04c"/>`,

  // --- neighbours (residents) ----------------------------------------------
  'person:ilex': `<path d="M6.6 11h10.8c.8 4.2-1.4 7.6-5.4 7.6S6 15.2 6.6 11z" fill="#c9805a"/><path d="M9.6 11c0-2 1-3.4 2.4-3.4s2.4 1.4 2.4 3.4" fill="#e8b04c"/><path d="M18 12.6c1.6-.8 2.6-.4 3 1" stroke="#e8b04c" stroke-width="1.8"/><path d="M9 21h6" stroke-width="1.8"/>`,
  'person:fen': `<circle cx="12" cy="12.4" r="4.2" fill="#8fc8c0"/><path d="M12 8.2c-1-1.6-2.6-2.2-4.6-2M12 8.2c1-1.6 2.6-2.2 4.6-2" stroke="#3f8f8a" stroke-width="1.8"/><path d="M5.4 18c1.6-1.4 3-1.4 4.6 0s3 1.4 4.6 0 3-1.4 4 0" stroke="#3f8f8a" stroke-width="1.6"/><circle cx="10.4" cy="12.2" r=".8" fill="#2b2438" stroke="none"/><circle cx="13.6" cy="12.2" r=".8" fill="#2b2438" stroke="none"/>`,
  'person:sedge': `<path d="M12 5v15M9.6 20h4.8" stroke="#c9a04a" stroke-width="2"/><path d="M12 8.8c-2.4-1.2-4.4-.8-6 .8M12 8.8c2.4-1.2 4.4-.8 6 .8M12 12c-2-.8-3.6-.4-4.8.8M12 12c2-.8 3.6-.4 4.8.8" stroke="#b98a3a" stroke-width="1.6"/><circle cx="12" cy="6.6" r="1.9" fill="#e8c88a"/>`,
  'person:spindle': `<path d="M6 18.8c.4-4.6 2.6-8 6.6-10l3 1.4c.4 4.6-1.8 8.2-6.2 10.4z" fill="#5f9a6a"/><path d="M7.4 17.8L14.6 9.8" stroke="#2f5a44"/><circle cx="15.6" cy="7.4" r="2" fill="#e8b04c"/><path d="M15.6 5.4c-.2-1.4.4-2.4 1.6-3" stroke="#b98a3a" stroke-width="1.6"/>`,
  'person:rill': `<ellipse cx="7.6" cy="14.8" rx="3.6" ry="3" fill="#d9a05a"/><ellipse cx="12" cy="14.4" rx="3.6" ry="3" fill="#e8b06a"/><ellipse cx="16.4" cy="14.8" rx="3.6" ry="3" fill="#d9a05a"/><path d="M12 9V4.6l4.6 1.2-4.6 1.6" fill="#e2574a"/><path d="M12 8.2l2.8 1" stroke="#fff4dc"/>`,
  'person:oru': `<path d="M5 18.8c.6-4 2.2-7 4.6-9M9.6 18.8c.2-2.6 1-4.6 2.4-6.4M12.4 18.8c.2-3.4 1.4-6 3.6-8.2M15.6 18.8c.2-2 1-3.6 2.6-4.8" stroke="#f0d070" stroke-width="1.8"/><circle cx="9.6" cy="9.6" r="1.1" fill="#fff0a8"/><circle cx="12" cy="12.2" r="1.1" fill="#fff0a8"/><circle cx="16" cy="10.4" r="1.1" fill="#fff0a8"/><path d="M5 19.8h14" stroke="#b98a3a" stroke-width="1.6"/>`,
  'person:brazier': `<path d="M6.2 12h10c.8 3.8-1.4 6.8-5 6.8s-5.8-3-5-6.8z" fill="#c9805a"/><path d="M9.2 12c0-1.8 1.1-3 2.8-3s2.8 1.2 2.8 3" fill="#e8b04c"/><path d="M16.2 12.4c1.6-2.2 3.2-3.4 4.6-3.2" stroke="#b98a3a" stroke-width="1.8"/><path d="M20 11.4h2.6l-.6 2.2h-1.4z" fill="#ffd27a"/><path d="M8 21h5" stroke-width="1.8"/>`,
  'person:sallow': `<path d="M12 4v16.6M9.6 20.8h4.8" stroke="#c9a04a" stroke-width="2"/><path d="M12 7.6C8.6 8.6 6.2 11 5.4 15c2.6.6 4.8-.2 6.6-2.2z" fill="#a8c87a"/><path d="M12 7.6c3.4 1 5.8 3.4 6.6 7.4-2.6.6-4.8-.2-6.6-2.2z" fill="#8fb86a"/><path d="M7 5.8h10v1.8H7z" fill="#e8b04c"/><path d="M9.6 4.4h4.8l-.8 1.4h-3.2z" fill="#c96a4a"/><path d="M12 11.4V17" stroke="#5a8a4a" stroke-width="1.1"/>`,
  'person:winds': `<circle cx="12" cy="12" r="2.2" fill="#f0d0a0"/><path d="M5.4 6.6l4 1.4-1 4z" fill="#a8b8e8"/><path d="M18.6 6.6l-4 1.4 1 4z" fill="#e8b8c8"/><path d="M12 19l-3.4-2.6h6.8z" fill="#f0c04a"/><circle cx="12" cy="12" r="5.2" fill="none" stroke="#e8b04c" stroke-width="1.4" stroke-dasharray="2 2.2"/>`,
  'person:trundle': `<circle cx="6.6" cy="15.4" r="3.2" fill="#c9985a"/><circle cx="12" cy="15.8" r="3.4" fill="#d9a86a"/><circle cx="17.4" cy="15.4" r="3.2" fill="#c9985a"/><path d="M6.6 12.2v-1.6M12 12.4v-1.6M17.4 12.2v-1.6" stroke="#6a9a4a" stroke-width="1.6"/><path d="M12 9.4V4.2l4.6 1-4.6 1.6" fill="#e2574a"/>`,
  'person:_': `<circle cx="12" cy="8.6" r="3.6" fill="#f0c8a0"/><path d="M5 20.4c.6-4 3.2-6 7-6s6.4 2 7 6z" fill="#7fb0c8"/>`,

  // --- species (field guide) -----------------------------------------------
  'species:sailback': `<path d="M3.6 15.8c2.6-4.4 7.4-6 13-4.4l3.8 2-3.4 2.8c-4.6 1.8-9.6 1.6-13.4-.4z" fill="#4a6aa0"/><path d="M8 11.6c1.6-2.6 4-4 7.2-4.2-.8 2.2-2.4 3.8-4.8 4.8z" fill="#e8b04c"/><circle cx="17.4" cy="14.6" r=".8" fill="#2b2438" stroke="none"/>`,
  'species:keelback': `<path d="M3.6 13.6c2.4-3.8 7.4-4.6 11.4-2.4l3.6-2.2v4.6l-3 1.2c-3.8 1.8-8.6 1.4-12-1.2z" fill="#3f8f8a"/><circle cx="7.6" cy="12.6" r=".7" fill="#2b2438" stroke="none"/><path d="M5 15.4c3 1.2 6 1.2 9 .4" stroke="#8fe0d8"/>`,
  'species:awl': `<path d="M12 3.4l4.6 7.6-2.8 9.6h-3.6L7.4 11z" fill="#7a6a9a"/><circle cx="12" cy="11" r="1.6" fill="#fff4dc"/><path d="M12 16.4v3" stroke="#d8c8f0"/>`,
  'species:crab': `<ellipse cx="12" cy="14" rx="5.4" ry="3.6" fill="#d97a4a"/><path d="M6.6 12.4L3.6 9.6M17.4 12.4l3-2.8M7.6 16.8l-2.6 2.4M16.4 16.8l2.6 2.4" stroke-width="1.8"/><circle cx="9.6" cy="13.2" r="1.2" fill="#fff4dc"/><circle cx="14.4" cy="13.2" r="1.2" fill="#fff4dc"/>`,
  'species:moth': `<path d="M12 6v13" stroke-width="1.6"/><path d="M12 10.6C9 5.4 4.4 5.4 4 10.4c-.2 2.8 2.6 4.6 8 4.2z" fill="#d8c8f0"/><path d="M12 10.6c3-5.2 7.6-5.2 8-.2.2 2.8-2.6 4.6-8 4.2z" fill="#e8b8d8"/><circle cx="10.6" cy="6.8" r=".9" fill="#e8b04c"/><circle cx="13.4" cy="6.8" r=".9" fill="#e8b04c"/>`,
  'species:beetle': `<ellipse cx="12" cy="13.8" rx="5" ry="5.6" fill="#7a8a5a"/><path d="M12 8.2v11" stroke-width="1.5"/><path d="M9.4 7.4l-2-3M14.6 7.4l2-3" stroke-width="1.6"/><circle cx="9.8" cy="11.6" r=".8" fill="#fff4dc" stroke="none"/><circle cx="14.2" cy="11.6" r=".8" fill="#fff4dc" stroke="none"/>`,
  'species:diver': `<path d="M5.6 16.6c1.2-4.4 4-7 8-7.6l2.4-3.2.8 3.6c1.6.2 2.6 1.2 3 3-2.6 1.6-4.6 4-5.6 6.2-3 .6-5.8.2-8.6-2z" fill="#c98a5a"/><circle cx="14.6" cy="9.8" r=".8" fill="#2b2438" stroke="none"/><path d="M17 10.6l2.8-.6-2 1.6" fill="#e8b04c"/><path d="M8 17.2l-1.6 2.2M10.4 17.8l-.8 2.4" stroke-width="1.6"/>`,
  'species:limpet': `<path d="M4.6 17c0-5 3.4-8.6 7.4-8.6s7.4 3.6 7.4 8.6z" fill="#8a9aa8"/><circle cx="12" cy="11.8" r="1.6" fill="#d8e0e8"/><path d="M4 17h16" stroke-width="1.8"/>`,
  'species:turnleaf': `<path d="M4.6 18.6C5.6 9 11 4.6 19.6 4.6c.4 8-4.6 13.4-15 14z" fill="#7fbf5a"/><path d="M6 17.6L15 8.6" stroke="#3d7a63"/><path d="M10 12.6l-3.4-1M13 9.8l-3-1.4" stroke="#3d7a63"/>`,
  'species:kite': `<path d="M12 3.4l6 6.2-6 11-6-11z" fill="#f2d79a"/><path d="M12 3.4v17.2M6 9.6h12" stroke="#b65a3f"/><path d="M12 20.6c1 1 2.2 1.2 3.6.6" stroke="#e8b04c"/>`,
  'species:snail': `<path d="M8.4 16.6c-.4-1.6.6-2.8 2.2-2.8h8.8c.6 2 .4 3.4-.6 4.6H8.4z" fill="#c9985a"/><circle cx="10.6" cy="11.4" r="4" fill="#9a6a8a"/><path d="M10.6 7.6a3.8 3.8 0 0 1 3.4 5.6c-1.6 1.6-4.2.8-4.2-1.2 0-1.2 1-2 2-2"/><path d="M17.4 14.4c1-.8 1.8-1 2.6-.4" stroke-width="1.6"/>`,
  'species:bridle': `<path d="M5.6 18.8c1.8-2.2 2.4-4.8 4.6-6.6 2-1.6 4.8-1.6 6.6-4.6l2.8.6c.4 4.6-2.4 8.6-7.6 10.6z" fill="#b9a0c8"/><path d="M8.8 17.8c1.6-1.2 3.6-2 6-2.2" stroke="#6a4a7a"/><circle cx="16" cy="9.8" r=".8" fill="#fff4dc" stroke="none"/>`,
  'species:_': `<circle cx="12" cy="13.4" r="5.4" fill="#b0c8a0"/><circle cx="10" cy="12" r=".9" fill="#2b2438" stroke="none"/><circle cx="14" cy="12" r=".9" fill="#2b2438" stroke="none"/>`,

  // --- skills ---------------------------------------------------------------
  'skill:cultivation': `<path d="M12 21v-8" stroke="#3d7a63" stroke-width="1.8"/><path d="M12 13c-3.4-.1-5.8-2-6.6-5.8 3.5.1 5.8 1.8 6.6 5.8zM12 10.2c.6-3 2.3-4.8 5.6-5.5-.1 3.1-1.8 5.1-5.6 5.5z" fill="#6aa85a"/>`,
  'skill:fieldcraft': `<circle cx="10.4" cy="10.4" r="5.4" fill="#bfe0e8"/><path d="M14.4 14.4l5.4 5.4" stroke-width="2.6"/><path d="M10.4 7.4v6M7.4 10.4h6" stroke="#3f8f8a" stroke-width="1.5"/>`,
  'skill:craft': `<path d="M14.6 4.4a4.4 4.4 0 0 0-5.6 5.6L4 15.2v3.6l1.8 1.8 3.6-1.8 4.8-4.8a4.4 4.4 0 0 0 5.6-5.6l-2.6 2.6-2.4-.6-.6-2.4z" fill="#9aa0b0"/>`,
  'skill:cooking': `<path d="M5 11.6h14v6.2a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" fill="#c96a4a"/><path d="M3.6 11.6h16.8" stroke-width="2"/><path d="M9.4 8.8c0-1.4 1-2.2 1-3.4M13.8 8.8c0-1.4 1-2.2 1-3.4" stroke="#b9b3aa"/>`,
  'skill:listening': `<path d="M6 12a6 6 0 0 1 12 0c0 2.4-1.4 3.4-2.4 5-.8 1.4-1.4 2.6-2.8 2.6-1.2 0-1.8-.8-1.8-1.8" fill="#f0c0a0"/><path d="M9.6 12a2.6 2.6 0 0 1 5 1"/>`,
  'skill:_': `<path d="M12 2.8l1.8 5.4 5.4 1.8-5.4 1.8L12 17.2l-1.8-5.4L4.8 10l5.4-1.8z" fill="#e8b04c"/>`,

  // --- state marks and small helpers ---------------------------------------
  'mark:open': `<path d="M12 21.4v-7.4" stroke="#5f9a52" stroke-width="1.9"/><path d="M12 14.6c-2.6-.1-4.2-1.4-4.8-4 2.6.1 4.2 1.4 4.8 4zM12 13.2c.4-2.4 1.8-3.8 4.4-4.2-.2 2.4-1.7 3.8-4.4 4.2z" fill="#7fbf6a"/>`,
  'mark:done': `<circle cx="12" cy="12" r="8.6" fill="#3d8a72"/><path d="M7.4 12.4l3.2 3 6-6.6" stroke="#fff4dc" stroke-width="2.4"/>`,
  'mark:locked': `<rect x="6" y="11" width="12" height="9.2" rx="2" fill="#c9b48e"/><path d="M8.6 11V8.6a3.4 3.4 0 0 1 6.8 0V11" stroke-width="2"/><circle cx="12" cy="15.4" r="1.3" fill="#5a4a34" stroke="none"/>`,
  'mark:hidden': `<circle cx="12" cy="12" r="8.4" fill="#e8d8b8"/><path d="M9.2 9.6a2.9 2.9 0 0 1 5.6.8c0 2-2.8 2-2.8 3.8" stroke-width="1.8"/><circle cx="12" cy="17" r="1.1" fill="#5a4a34" stroke="none"/>`,
  'mark:_': `<path d="M12 2.8l1.8 5.4 5.4 1.8-5.4 1.8L12 17.2l-1.8-5.4L4.8 10l5.4-1.8z" fill="#e8b04c"/>`,

  'misc:drop': `<path d="M12 3.4c-3 4-5.6 7.4-5.6 10.8a5.6 5.6 0 0 0 11.2 0c0-3.4-2.6-6.8-5.6-10.8z" fill="#6cc3d0"/><path d="M9.4 14.6c.1 1.4.9 2.4 2.2 2.8" stroke="#d8f4fa"/>`,
  'misc:flame': `<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.2 2.4-4.6 3.6-7.4.8 2 1.6 2.6 2.4 3.6.4-2.6 1.4-4.6 2.6-6.8 2 3.6 3.4 6.6 3.4 10.2 0 3.4-2.4 6-6 6z" fill="#e8853c"/><path d="M12 18.4c-1.4 0-2.4-.9-2.4-2.2 0-1.2.9-1.8 1.4-2.8.6.8.8 1.2 1 1.8.6-.4 1-.8 1.2-1.4.6 1 .8 2 .6 2.8-.2.8-.8 1.8-1.8 1.8z" fill="#ffd27a" stroke="none"/>`,
  'misc:drum': `<ellipse cx="12" cy="8.6" rx="6.4" ry="2.8" fill="#f2d79a"/><path d="M5.6 8.6v6.8c0 1.6 2.8 2.8 6.4 2.8s6.4-1.2 6.4-2.8V8.6" fill="#c96a4a"/><path d="M5.6 11.6c1.6 1.2 3.8 1.8 6.4 1.8s4.8-.6 6.4-1.8" stroke="#f2d79a"/>`,
  'misc:eye': `<path d="M3 12c2.6-4 5.6-6 9-6s6.4 2 9 6c-2.6 4-5.6 6-9 6s-6.4-2-9-6z" fill="#fff4dc"/><circle cx="12" cy="12" r="3" fill="#4a6aa0"/><circle cx="12" cy="12" r="1.2" fill="#2b2438"/>`,
  'misc:sun': `<circle cx="12" cy="12" r="4.2" fill="#f0c04a"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7" stroke="#e8b04c" stroke-width="1.8"/>`,
  'misc:shade': `<path d="M4 14h16l-2-5H6z" fill="#8a8aa8"/><path d="M12 14v5M8 19h8"/>`,
  'misc:basket': `<path d="M4.6 10.6h14.8l-2 8.6H6.6z" fill="#c9985a"/><path d="M8.6 10.6a3.4 3.4 0 0 1 6.8 0" fill="none"/><path d="M7.6 13.6h8.8M8.2 16.4h7.6" stroke="#8a6238"/>`,
  'misc:shell': `<path d="M12 19.6c-5-.6-8-3.6-8-7.6 0-4.4 3.6-8 8-8s8 3.6 8 8c0 4-3 7-8 7.6z" fill="#f2c8a8"/><path d="M12 19.4V4.2M8.4 18.6l2-8.6M15.6 18.6l-2-8.6" stroke="#c9886a"/>`,
  'misc:coin': `<circle cx="12" cy="12" r="7.6" fill="#e8b04c"/><circle cx="12" cy="12" r="4.6" fill="#f6d070"/><path d="M12 8.6v6.8M9.8 10.4h4.4" stroke="#9a6a2a"/>`,
  'misc:wrench': `<path d="M14.6 4.4a4.4 4.4 0 0 0-5.6 5.6L4 15.2v3.6l1.8 1.8 3.6-1.8 4.8-4.8a4.4 4.4 0 0 0 5.6-5.6l-2.6 2.6-2.4-.6-.6-2.4z" fill="#9aa0b0"/>`,
  'misc:hand': `<path d="M7 20.8v-6.8l-2-2.6c-.6-.8.4-1.8 1.2-1.2L8.6 12V4.8c0-1 1.6-1 1.6 0v5.8M10.2 10.4V3.8c0-1 1.6-1 1.6 0v6.6M11.8 10.4V4.6c0-1 1.6-1 1.6 0v6.4M13.4 11V6.6c0-1 1.6-1 1.6 0v6.4l1.8-.6c1-.4 2 .6 1.4 1.6l-2.6 4.6v3z" fill="#f0c8a0"/>`,
  'misc:cloud': `<path d="M6.4 16.8h10.4a3.2 3.2 0 0 0 .4-6.4 5 5 0 0 0-9.6-1 3.8 3.8 0 0 0-1.2 7.4z" fill="#d8e4ec"/><path d="M8.6 19.4l-.8 1.8M12.4 19.4l-.8 1.8M16 19.4l-.8 1.8" stroke="#6cc3d0" stroke-width="1.6"/>`,
  'misc:flag': `<path d="M6 21.4V4" stroke-width="2.2"/><path d="M6.4 4.8l11.6 2.6-3.4 2.8 3.6 2.8-11.8-.8z" fill="#e2574a"/>`,
  'misc:spark': `<path d="M12 2.8l1.8 5.4 5.4 1.8-5.4 1.8L12 17.2l-1.8-5.4L4.8 10l5.4-1.8z" fill="#e8b04c"/><path d="M18.2 15.3l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z" fill="#f0c04a"/>`,
  'misc:note': `<path d="M9.4 17.6V5.8l8.2-1.8v11.4" stroke-width="1.8"/><circle cx="7" cy="17.8" r="2.4" fill="#e8b04c"/><circle cx="15.2" cy="15.6" r="2.4" fill="#e8b04c"/>`,
  'misc:voice': `<path d="M4.6 5.6h14.8v9.2H11l-3.8 3.2v-3.2H4.6z" fill="#bfe0f8"/><path d="M8.6 9.4h6.8M8.6 11.8h4.4"/>`,
  'misc:volume': `<path d="M4.6 9.6h3.2L12 6v12l-4.2-3.6H4.6z" fill="#c9985a"/><path d="M15 9.4c1.4 1.4 1.4 3.8 0 5.2M17.4 7.4c2.6 2.6 2.6 6.6 0 9.2"/>`,
  'misc:_': `<path d="M12 2.8l1.8 5.4 5.4 1.8-5.4 1.8L12 17.2l-1.8-5.4L4.8 10l5.4-1.8z" fill="#e8b04c"/>`,
};

function monoize(markup) {
  return markup
    .replace(/fill="(#[0-9a-fA-F]{3,8})"/g, 'fill="currentColor" fill-opacity="0.3"')
    .replace(/stroke="(#[0-9a-fA-F]{3,8})"/g, 'stroke="currentColor"');
}

// contentIcon(kind, id, className?, opts?) — a little painted object for menus.
// `opts.mono` turns it into a single-ink stamp that takes the text colour
// (used inside coloured thread discs and buttons).
export function contentIcon(kind, id, className = 'ui-icon ci', opts = {}) {
  const key = `${kind}:${id}`;
  const raw = CI[key] || CI[`${kind}:_`] || CI['misc:_'];
  const body = opts.mono ? monoize(raw) : raw;
  const ink = opts.mono ? 'currentColor' : '#2b2438';
  const hasFilter = ensureBrushDefs();
  const filter = hasFilter ? ` filter="url(#${BRUSH_ID})"` : '';
  return `<svg class="${className}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${ink}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"${filter}>${body}</svg>`;
}
