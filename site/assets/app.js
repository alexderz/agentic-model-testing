// Application bootstrap, hash router, global quick-search, and footer hydration.
import { el, clear, $, repoLink, shortLabel, familyChip } from './dom.js';
import { SiteStore, parseHash } from './store.js';
import { openDrawer, closeDrawer, isDrawerOpen } from './drawer.js';
import { renderOverviewView } from './views/overview.js';
import { renderFrontierView } from './views/frontier.js';
import { renderShowcasesView } from './views/showcases.js';
import { renderModelsView } from './views/models.js';
import { renderSuitesView } from './views/suites.js';
import { renderSpeedView } from './views/speed.js';
import { renderTundraView } from './views/tundra.js';

const store = new SiteStore('data/v2');
let activeView = null;
let lastPrimaryHash = '#overview';
let cleanupView = null;
let pendingModelReturn = null;

const VIEW_RENDERERS = {
  overview: renderOverviewView,
  frontier: renderFrontierView,
  showcases: renderShowcasesView,
  canvases: renderTundraView,
  models: renderModelsView,
  suites: renderSuitesView,
  speed: renderSpeedView,
};

function navigateModel(modelId, returnTo = null) {
  const current = parseHash(location.hash);
  if (current.view) lastPrimaryHash = location.hash || `#${current.view}`;
  const targetHash = `#model/${encodeURIComponent(modelId)}`;
  if (location.hash !== targetHash) {
    // Keep the explicit trigger across the hashchange so the drawer can restore focus.
    if (returnTo) pendingModelReturn = returnTo;
    location.hash = targetHash;
  } else {
    openModelOverlay(modelId, returnTo);
  }
}

function openModelOverlay(modelId, returnTo = null) {
  openDrawer(modelId, store, {
    returnTo,
    onSelectModel: (id, trigger) => navigateModel(id, trigger),
    onClose: () => {
      if (parseHash(location.hash).modelId) {
        history.replaceState(null, '', lastPrimaryHash || '#overview');
      }
    },
  });
}

function updateNav(view) {
  const tabs = document.querySelectorAll('#main-nav .nav-tab');
  tabs.forEach((tab) => {
    const isCurrent = tab.dataset.view === view;
    if (isCurrent) {
      tab.setAttribute('aria-current', 'page');
      if (typeof tab.scrollIntoView === 'function' && window.innerWidth < 640) {
        tab.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      }
    } else {
      tab.removeAttribute('aria-current');
    }
  });
}

async function handleRoute() {
  let route;
  try {
    route = parseHash(location.hash);
    if (route.invalid) {
      throw new Error(`Malformed URL hash: ${location.hash}`);
    }
  } catch (err) {
    recordRenderError('route', err);
    if (location.hash && location.hash !== '#overview') history.replaceState(null, '', '#overview');
    route = { view: 'overview' };
  }

  try {
    // Model detail drawer overlay: keep underlying primary view intact (or render overview on direct deep link)
    if (route.modelId) {
      if (!activeView) {
        await mountPrimaryView({ view: 'overview' });
      }
      const trigger = pendingModelReturn;
      pendingModelReturn = null;
      openModelOverlay(route.modelId, trigger);
      return;
    }

    pendingModelReturn = null;
    if (isDrawerOpen()) closeDrawer(false);
    const targetView = route.view || 'overview';
    lastPrimaryHash = location.hash && !route.legacy ? location.hash : `#${targetView}`;
    await mountPrimaryView({ ...route, view: targetView });
  } catch (err) {
    recordRenderError('route', err);
    try { await mountPrimaryView({ view: 'overview' }); } catch { /* keep the banner */ }
  }
}

let viewGeneration = 0;

async function mountPrimaryView(route) {
  const gen = ++viewGeneration;
  // A prior malformed hash or render failure leaves #load-error visible; every successful
  // mount starts clean and re-raises the banner only if this mount actually fails.
  clearRenderErrorBanner();
  const app = $('app');
  if (cleanupView) {
    try { cleanupView(); } catch { /* ignore cleanup error */ }
    cleanupView = null;
  }
  activeView = route.view;
  updateNav(route.view);

  const renderer = VIEW_RENDERERS[route.view] || renderOverviewView;
  const staging = document.createElement('div');
  try {
    const cleanup = await renderer(staging, store, route, {
      onSelectModel: (id, trigger) => navigateModel(id, trigger),
    });
    // A newer route may have started while this view was loading; discard the stale result.
    if (gen !== viewGeneration) {
      if (typeof cleanup === 'function') cleanup();
      return;
    }
    clear(app);
    while (staging.firstChild) app.appendChild(staging.firstChild);
    if (typeof cleanup === 'function') cleanupView = cleanup;
    document.body.dataset.rendered = '1';
    if (!route.anchor) window.scrollTo({ top: 0, behavior: 'auto' });
  } catch (err) {
    if (gen === viewGeneration) recordRenderError(route.view, err);
  }
}

function clearRenderErrorBanner() {
  const banner = $('load-error');
  if (!banner) return;
  banner.hidden = true;
  banner.textContent = '';
  delete banner.dataset.renderError;
}

function recordRenderError(scope, err) {
  const prev = document.body.dataset.renderError || '';
  document.body.dataset.renderError = prev ? `${prev},${scope}` : scope;
  const banner = $('load-error');
  if (banner) {
    banner.hidden = false;
    banner.dataset.renderError = scope;
    banner.textContent = `Render error in ${scope}: ${err && err.message ? err.message : String(err)}`;
  }
}

function hydrateFooter() {
  const manifest = store.manifest || {};
  const titleEl = $('brand-title');
  if (titleEl && manifest.title) titleEl.textContent = manifest.title;
  const subEl = $('brand-sub');
  if (subEl && manifest.date_span && manifest.date_span.to) {
    subEl.textContent = `Updated ${manifest.date_span.to}`;
  }

  const cavList = $('caveat-list');
  const cavSummary = $('caveats-summary');
  clear(cavList);
  const caveats = Array.isArray(manifest.caveats) ? manifest.caveats : [];
  if (cavSummary) cavSummary.textContent = `Caveats & methodology (${caveats.length})`;
  for (const c of caveats) {
    if (typeof c === 'string' && c.trim()) cavList.appendChild(el('li', {}, c));
  }

  const linksEl = $('links');
  clear(linksEl);
  const linkLabels = {
    repo: 'GitHub Repository',
    cards: 'Model Cards',
    method: 'Methodology',
    conclusions: 'Conclusions',
    log: 'Lab Log',
    engines: 'Engines',
    tuning: 'Tuning Notes',
  };
  for (const [k, url] of Object.entries(store.safeLinks())) {
    linksEl.appendChild(el('li', {}, repoLink(url, linkLabels[k] || k)));
  }
}

function setupQuickSearch() {
  const input = $('global-search');
  const results = $('qs-results');
  if (!input || !results) return;

  const closeMenu = () => {
    results.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  };

  const renderHits = () => {
    const q = input.value.trim().toLowerCase();
    clear(results);
    if (q.length < 2) { closeMenu(); return; }

    const modelHits = Object.values(store.models)
      .filter((m) => `${m.id} ${m.label} ${m.short_label} ${m.family} ${m.quant || ''} ${m.engine || ''}`.toLowerCase().includes(q))
      .slice(0, 7);

    const showcaseHits = store.allShowcases()
      .filter((sc) => {
        const m = store.modelOf(sc.model_id);
        return `${sc.case} ${sc.setLabel} ${(sc.labyrinth_meta && sc.labyrinth_meta.title) || ''} ${m.short_label}`.toLowerCase().includes(q);
      })
      .slice(0, 4);

    if (!modelHits.length && !showcaseHits.length) {
      results.appendChild(el('div', { class: 'muted', style: { padding: '8px 10px', fontSize: '0.82rem' } }, 'No matching models or showcases.'));
    } else {
      for (const m of modelHits) {
        const btn = el('button', { type: 'button', class: 'qs-item', role: 'option' },
          el('div', { class: 'qs-item-top' },
            el('span', { class: 'qs-item-name' }, shortLabel(m, 34)),
            familyChip(m.family, store.familyColor(m.family))),
          el('span', { class: 'qs-item-sub' }, [m.quant, m.engine].filter(Boolean).join(' · ') || m.id));
        btn.addEventListener('click', () => {
          closeMenu();
          input.value = '';
          navigateModel(m.id, input);
        });
        results.appendChild(btn);
      }
      for (const sc of showcaseHits) {
        const m = store.modelOf(sc.model_id);
        const btn = el('button', { type: 'button', class: 'qs-item', role: 'option' },
          el('div', { class: 'qs-item-top' },
            el('span', { class: 'qs-item-name' }, `${sc.setLabel}: ${(sc.labyrinth_meta && sc.labyrinth_meta.title) || shortLabel(m, 26)}`),
            el('span', { class: 'chip mono' }, (sc.score && sc.score.display) || '—')),
          el('span', { class: 'qs-item-sub' }, `${shortLabel(m, 28)} · ${sc.case}`));
        btn.addEventListener('click', () => {
          closeMenu();
          input.value = '';
          location.hash = `#showcase/${encodeURIComponent(sc.set)}/${encodeURIComponent(sc.case)}`;
        });
        results.appendChild(btn);
      }
    }
    results.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };

  input.addEventListener('input', () => {
    store.loadShowcases().catch(() => {});
    renderHits();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeMenu(); input.blur(); }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#quick-search')) closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement && document.activeElement.tagName) || '')) {
      e.preventDefault();
      input.focus();
    }
  });
}

async function boot() {
  try {
    await store.loadCore();
    hydrateFooter();
    setupQuickSearch();
    window.addEventListener('hashchange', handleRoute);
    await handleRoute();
  } catch (err) {
    recordRenderError('boot', err);
    document.body.dataset.rendered = '1';
  }
}

boot();
