// Safe DOM/SVG builder, strict path allow-lists, jewel colors, and formatting helpers.
// Zero HTML string insertion; every untrusted string passes through textContent or validated attributes.

const SVG_NS = 'http://www.w3.org/2000/svg';
const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster']);
const COLOR_RE = /^(#[0-9a-f]{3,8}|hsl\(\d{1,3} \d{1,3}% \d{1,3}%\)|rgba?\([\d., %]+\))$/i;

export const REPO_PREFIX = 'https://github.com/alexderz/agentic-model-testing';
export const FRAME_RE = /^(?!.*\.\.)frames\/(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.webp$/;
export const LIVE_SETS = ['pagoda', 'agent-pagoda', 'orrery', 'agent-orrery'];
export const LIVE_RE = /^(?!.*\.\.)live\/(?:(?:pagoda|agent-pagoda)\/[A-Za-z0-9._-]+\/page\.html|(?:orrery|agent-orrery)\/[A-Za-z0-9._-]+\/orrery\.svg|tundra\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/index\.html)$/;
export const ORRERY_IMG_RE = /^(?!.*\.\.)live\/(?:orrery|agent-orrery)\/[A-Za-z0-9._-]+\/orrery\.svg$/;
export const LABYRINTH_RE = /^(?!.*\.\.)live\/labyrinth\/[A-Za-z0-9._-]+\/labyrinth\.json$/;

export function isFrameUrl(s) {
  return typeof s === 'string' && FRAME_RE.test(s);
}
export function isLiveUrl(s) {
  return typeof s === 'string' && LIVE_RE.test(s);
}
export function isOrreryImgUrl(s) {
  return typeof s === 'string' && ORRERY_IMG_RE.test(s);
}
export function isLabyrinthUrl(s) {
  return typeof s === 'string' && LABYRINTH_RE.test(s);
}
export function isRepoUrl(s) {
  if (typeof s !== 'string' || !s.startsWith(REPO_PREFIX)) return false;
  if (s.includes('..') || /[\s"'<>]/.test(s)) return false;
  const rest = s.slice(REPO_PREFIX.length);
  return rest === '' || rest.startsWith('/') || rest.startsWith('#') || rest.startsWith('?');
}

// Peacock Obsidian jewel palette for families & engines; neutral silver is reserved strictly for Other/Unknown.
export const JEWELS = [
  '#2ce0cf', // peacock teal
  '#729bff', // luminous sapphire
  '#f5c754', // orrery amber-gold
  '#ba96ff', // luminous amethyst
  '#3fe39e', // emerald
  '#ff7eb8', // peacock orchid
  '#ff9f68', // warm coral-topaz
  '#56c2ff', // cerulean
];
export const OTHER_COLOR = '#a5b7ce';
export const OTHER_FAMILIES = new Set(['other', 'unknown', 'unclassified', '']);

export function colorSeries(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    if (i < JEWELS.length) {
      out.push(JEWELS[i]);
    } else {
      const k = i - JEWELS.length;
      const hue = Math.round((190 + k * 137.508) % 360);
      const sat = k % 2 === 0 ? 78 : 66;
      const light = k % 3 === 0 ? 68 : 60;
      out.push(`hsl(${hue} ${sat}% ${light}%)`);
    }
  }
  return out;
}

export function buildFamilyColors(families) {
  const real = [...new Set((families || []).filter((f) => typeof f === 'string' && !OTHER_FAMILIES.has(f.trim().toLowerCase())))].sort();
  const palette = colorSeries(real.length);
  const map = new Map();
  real.forEach((f, i) => map.set(f, palette[i]));
  map.set('Other', OTHER_COLOR);
  map.set('Unknown', OTHER_COLOR);
  return map;
}

// Safe DOM & SVG creation
function setAttrs(node, attrs) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') { node.setAttribute('class', String(v)); continue; }
    if (k === 'text') { node.textContent = String(v); continue; }
    if (k === 'style' && typeof v === 'object') {
      for (const [p, val] of Object.entries(v)) {
        if (val == null) continue;
        if (p.startsWith('--')) {
          if (COLOR_RE.test(String(val))) node.style.setProperty(p, String(val));
        } else {
          node.style[p] = val;
        }
      }
      continue;
    }
    if (k.startsWith('on') || k === 'style') continue;
    if (URL_ATTRS.has(k)) {
      const s = String(v);
      if (k === 'src' && !(node.tagName === 'IFRAME' ? isLiveUrl(s) : (isFrameUrl(s) || isOrreryImgUrl(s)))) continue;
      if (k === 'href' && !(isRepoUrl(s) || isLiveUrl(s) || /^#[A-Za-z0-9/._-]+$/.test(s))) continue;
      if (k !== 'src' && k !== 'href') continue;
    }
    node.setAttribute(k, v === true ? '' : String(v));
  }
  return node;
}

function append(node, children) {
  for (const c of [].concat(children)) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) { append(node, c); continue; }
    node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return node;
}

export function el(tag, attrs, ...children) {
  return append(setAttrs(document.createElement(tag), attrs), children);
}
export function svg(tag, attrs, ...children) {
  return append(setAttrs(document.createElementNS(SVG_NS, tag), attrs), children);
}
export function clear(node) {
  while (node && node.firstChild) node.removeChild(node.firstChild);
  return node;
}
export const $ = (id) => document.getElementById(id);
export function frag(children) {
  return append(document.createDocumentFragment(), children);
}

export function repoLink(href, text, attrs = {}) {
  if (!isRepoUrl(href)) return el('span', attrs, text);
  return el('a', { href, rel: 'noopener noreferrer', target: '_blank', ...attrs }, text);
}

export function familyChip(name, color, extra = '') {
  return el('span', { class: `chip fam ${extra}`.trim(), style: { '--c': color || OTHER_COLOR } },
    el('i', { class: 'swatch', 'aria-hidden': 'true' }), name || 'Other');
}

export const VERDICT_META = {
  pass: { glyph: '✓', label: 'Pass', cls: 'v-pass' },
  partial: { glyph: '◐', label: 'Partial', cls: 'v-partial' },
  fail: { glyph: '✕', label: 'Fail', cls: 'v-fail' },
  timeout: { glyph: '◷', label: 'Timeout', cls: 'v-fail' },
  ungraded: { glyph: '–', label: 'Ungraded', cls: 'v-ungraded' },
  unknown: { glyph: '–', label: 'Unknown', cls: 'v-unknown' },
};

export function verdictChip(status, customLabel = null) {
  const key = String(status || 'unknown').toLowerCase();
  const m = VERDICT_META[key] || VERDICT_META.unknown;
  return el('span', { class: `chip verdict ${m.cls}` },
    el('span', { class: 'glyph', 'aria-hidden': 'true' }, m.glyph),
    ' ',
    customLabel || m.label);
}

export const RATE_META = {
  'agent-run': { label: 'Agent-Run', cls: 'rate-agent' },
  'one-shot': { label: 'One-Shot', cls: 'rate-oneshot' },
  'two-turn': { label: 'Two-Turn', cls: 'rate-twoturn' },
  'short-benchmark': { label: 'Short Bench', cls: 'rate-bench' },
};

export const MEMORY_TIER_META = {
  'le-16gb': { label: '≤ 16 GB', short: '≤16 GB', cls: 'tier-16' },
  '24gb': { label: '24 GB', short: '24 GB', cls: 'tier-24' },
  '32gb': { label: '32 GB', short: '32 GB', cls: 'tier-32' },
  'dual-48-56gb': { label: '48–56 GB / Dual', short: 'Dual 56 GB', cls: 'tier-dual' },
  'host-offload': { label: 'Host-offloaded / RAM', short: 'RAM Offload', cls: 'tier-ram' },
  hosted: { label: 'Hosted API', short: 'Hosted', cls: 'tier-hosted' },
};

export function tierChip(tier, compact = false) {
  const m = MEMORY_TIER_META[tier];
  if (!m) return el('span', { class: 'chip tier-unknown' }, 'Unknown tier');
  return el('span', { class: `chip ${m.cls}` }, compact ? m.short : m.label);
}

export function harnessChip(family) {
  if (!family) return el('span', { class: 'chip' }, 'Unknown');
  const cls = family === 'Oh My Pi' ? 'cat-agentic' : family === 'Direct HTTP' ? 'cat-oneshot' : '';
  return el('span', { class: `chip ${cls}`.trim() }, family);
}

export function rateChip(rateKind) {
  const m = RATE_META[rateKind] || { label: rateKind || 'Rate', cls: 'rate-agent' };
  return el('span', { class: `chip ${m.cls}` }, m.label);
}

export function kindChip(text, cls = '') {
  return el('span', { class: `chip ${cls}`.trim() }, text);
}

// Honest labels for runs that did not finish on their own terms: a capped run keeps
// its verdict but must say it was cut off, and a harness-aborted run must not read as
// a model result. Both carry the text label, not just a colour.
export function runFlagChips(run) {
  const m = (run && run.metrics) || {};
  const out = [];
  if (m.timed_out) out.push(el('span', { class: 'chip cat-cap', title: 'Run hit its wall-clock cap; the rate is withheld' }, '◷ Capped'));
  if (m.harness_failure) out.push(el('span', { class: 'chip cat-cap', title: 'Harness aborted the run; not a model verdict' }, '⚠ Harness aborted'));
  return out;
}

// Formatting helpers
export function fmt(n, digits = null) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  if (digits != null) {
    return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  if (Math.abs(v) >= 100) return Math.round(v).toLocaleString('en-US');
  if (Math.abs(v) >= 10) return Number.isInteger(v) ? String(v) : v.toFixed(1);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export function fmtInt(n) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return Math.round(Number(n)).toLocaleString('en-US');
}

export function fmtTokS(n) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return `${fmt(n, 1)} tok/s`;
}

// Optional secondary decode rate. Never a headline: callers keep whole-run tok/s as the rate
// and use this only as a small supporting figure.
export function decodeFigure(speed) {
  const v = speed && speed.decode_tok_s;
  if (v == null || !Number.isFinite(Number(v))) return null;
  return el('span', {
    class: 'muted decode-figure',
    style: { fontSize: '0.68rem' },
    title: 'Measured decode rate (secondary; headline is whole-run tok/s)',
  }, `decode ${fmt(v, 1)} tok/s`);
}

export function fmtTtft(sec) {
  if (sec == null || !Number.isFinite(Number(sec))) return '—';
  const v = Number(sec);
  if (v < 1) return `${Math.round(v * 1000)} ms`;
  return `${v.toFixed(v >= 10 ? 1 : 2)} s`;
}

export function fmtCtx(tokens) {
  if (tokens == null || !Number.isFinite(Number(tokens))) return '—';
  const n = Number(tokens);
  if (n >= 1000000) return `${(n / 1048576).toFixed(n % 1048576 === 0 ? 0 : 1)}M`;
  if (n >= 1024) return `${Math.round(n / 1024)}K`;
  return String(n);
}

export function fmtDuration(sec) {
  if (sec == null || !Number.isFinite(Number(sec)) || sec < 0) return '—';
  const s = Number(sec);
  if (s < 90) return `${Math.round(s)}s`;
  const mins = s / 60;
  if (mins < 90) return `${mins.toFixed(mins >= 10 ? 0 : 1)}m`;
  return `${(mins / 60).toFixed(1)}h`;
}

export function fmtTokens(n) {
  if (n == null || !Number.isFinite(Number(n)) || Number(n) < 0) return '—';
  const v = Number(n);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 100_000) return `${Math.round(v / 1000)}K`;
  if (v >= 1_000) return `${(v / 1000).toFixed(1)}K`;
  return String(Math.round(v));
}

export function fmtMemGb(gb, source = null, verbose = false) {
  if (gb == null || !Number.isFinite(Number(gb))) return '—';
  const base = `${Number(gb).toFixed(1)} GB`;
  if (!verbose || !source) return base;
  return source === 'measured-vram' ? `${base} (measured VRAM)` : `${base} (est. weights + KV)`;
}

export function firstSentence(text, maxLen = 190) {
  if (!text || typeof text !== 'string') return '';
  const clean = text.trim().replace(/\s+/g, ' ');
  const m = clean.match(/^.+?[.!?](?=\s|$)/);
  const s = m ? m[0] : clean;
  return s.length > maxLen ? `${s.slice(0, maxLen - 1).trimEnd()}…` : s;
}

export function shortLabel(model, max = 30) {
  const s = (model && (model.short_label || model.label || model.id)) || String(model || 'Unknown');
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export function logScale(values, pad = 1.15) {
  const pos = (values || []).filter((v) => Number.isFinite(v) && v > 0);
  const lo = pos.length ? Math.min(...pos) / pad : 1;
  const hi = pos.length ? Math.max(...pos) * pad : 100;
  const l0 = Math.log10(Math.max(0.05, lo));
  const l1 = Math.log10(Math.max(lo * 1.5, hi));
  return {
    lo,
    hi,
    pos: (v) => {
      if (!Number.isFinite(v) || v <= 0) return 0;
      return Math.max(0, Math.min(1, (Math.log10(v) - l0) / (l1 - l0 || 1)));
    },
  };
}

export function logTicks(scale) {
  const out = [];
  for (let exp = -1; exp <= 6; exp++) {
    for (const mult of [1, 2, 5]) {
      const v = mult * Math.pow(10, exp);
      if (v >= scale.lo * 0.95 && v <= scale.hi * 1.05) out.push(v);
    }
  }
  return out;
}

// Monotonic error-log transform mapping score [0, 100] -> [0, 1], giving 80–100% generous vertical separation.
export function topExpandedY(scorePct, c = 2) {
  const s = Math.max(0, Math.min(100, Number(scorePct) || 0));
  return 1 - Math.log((100 - s + c) / c) / Math.log((100 + c) / c);
}

export function revealList(container, items, renderItem, { step = 24, label = 'Show more', gridClass = '' } = {}) {
  clear(container);
  let shown = 0;
  const list = el('div', { class: gridClass || 'reveal-list' });
  const more = el('button', { type: 'button', class: 'more-btn' });
  container.append(list, more);
  const next = () => {
    const slice = items.slice(shown, shown + step);
    slice.forEach((item, idx) => {
      const node = renderItem(item, shown + idx);
      if (node) list.appendChild(node);
    });
    shown += slice.length;
    const left = items.length - shown;
    more.textContent = left > 0 ? `${label} (${Math.min(step, left)} of ${left} remaining)` : '';
    more.hidden = left <= 0;
  };
  more.addEventListener('click', next);
  next();
  if (!items.length) list.appendChild(el('p', { class: 'empty' }, 'No matching entries.'));
  return { next, list };
}

export function onReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
