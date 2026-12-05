// Museum-wall Showcases View (#showcases, #showcase/<set>/<case>).
// Preserves brass museum-mat frames, WebP flipbooks, static SVG thumbnails for frameless Orreries,
// 3-floor blueprint previews for Test 7 Labyrinths, paired One-Shot -> Agent uplift charts,
// and direct launchers into the Sandboxed Live Viewer & Safe Labyrinth Explorer.

import {
  el, clear, isOrreryImgUrl, familyChip, verdictChip, rateChip, kindChip,
  fmt, fmtTokS, fmtTtft, firstSentence, shortLabel, revealList, decodeFigure,
} from '../dom.js';
import { petalScore, pairDumbbell } from '../charts.js';
import { openViewer } from '../viewer.js';
import { openLabyrinth, labyrinthMiniPreview } from '../labyrinth.js';

const SET_TABS = [
  { id: 'all', label: 'All Showcases' },
  { id: 'orrery', label: 'Solar Systems' },
  { id: 'pagoda', label: '3D Pagodas' },
  { id: 'agent-orrery', label: 'Agent Orrery' },
  { id: 'agent-pagoda', label: 'Agent Pagoda' },
  { id: 'labyrinth', label: '3D Labyrinths' },
];

export function renderShowcaseCard(item, pool, idx, store, { onSelectModel, imgObserver } = {}) {
  const m = store.modelOf(item.model_id);
  const color = store.familyColor(m.family);
  const sp = item.speed || {};
  const sc = item.score || {};
  const isPerfect = sc.value != null && sc.max > 0 && sc.value >= sc.max;

  const pic = el('div', { class: 'shot-pic' });

  // 1. Offline WebP flipbook
  if (item.frames && item.frames.length) {
    const imgs = item.frames.map((fr, fi) => {
      const img = el('img', {
        alt: `${shortLabel(m)} ${item.setLabel || item.set} at ${fr.ms ?? '?'} ms`,
        loading: 'lazy',
        decoding: 'async',
        class: fi === item.frames.length - 1 ? 'on' : '',
      });
      img.dataset.src = fr.url;
      img.addEventListener('load', () => { img.dataset.loaded = '1'; });
      img.addEventListener('error', () => { img.classList.add('broken'); });
      if (imgObserver) imgObserver.observe(img);
      else img.setAttribute('src', fr.url);
      pic.appendChild(img);
      return img;
    });
    if (item.frames.length > 1) {
      const strip = el('ul', { class: 'shot-frames', role: 'group', 'aria-label': 'Render timestamps' });
      item.frames.forEach((fr, fi) => {
        const lbl = fr.ms == null ? `#${fi + 1}` : fr.ms >= 1000 ? `${(fr.ms / 1000).toFixed(fr.ms % 1000 ? 1 : 0)}s` : `${fr.ms}ms`;
        const b = el('button', { type: 'button', 'aria-pressed': String(fi === item.frames.length - 1) }, lbl);
        b.addEventListener('click', () => {
          imgs.forEach((im, j) => {
            if (j === fi && !im.getAttribute('src') && im.dataset.src) im.setAttribute('src', im.dataset.src);
            im.classList.toggle('on', j === fi);
          });
          strip.querySelectorAll('button').forEach((btn, j) => btn.setAttribute('aria-pressed', String(j === fi)));
        });
        strip.appendChild(el('li', {}, b));
      });
      pic.appendChild(strip);
    }
  } else if (item.live_url && isOrreryImgUrl(item.live_url)) {
    // 2. Safe static <img> render for frameless Orrery SVGs (zero script execution in <img>)
    const img = el('img', {
      class: 'svg-thumb',
      alt: `${shortLabel(m)} ${item.setLabel || 'Orrery'} preview`,
      loading: 'lazy',
      decoding: 'async',
    });
    img.dataset.src = item.live_url;
    img.addEventListener('load', () => { img.dataset.loaded = '1'; });
    img.addEventListener('error', () => { img.classList.add('broken'); });
    if (imgObserver) imgObserver.observe(img);
    else img.setAttribute('src', item.live_url);
    pic.appendChild(img);
  } else if (item.labyrinth_url) {
    // 3. Test 7 Labyrinth mini blueprint preview
    pic.appendChild(labyrinthMiniPreview(item));
  } else if (item.live_url) {
    // 4. Inviting live preview tile for frameless 3D Pagoda
    pic.appendChild(el('div', { class: 'shot-preview-tile' },
      el('span', { class: 'kicker' }, item.set === 'agent-pagoda' ? 'Agent 3D Pagoda' : 'Interactive 3D Pagoda'),
      el('span', { class: 'tile-title' }, shortLabel(m, 26)),
      el('span', { class: 'tile-sub' }, 'Live WebGL scene · click Play Live to launch in sandbox')));
  } else {
    // 5. Unrendered / failed card
    pic.appendChild(el('div', { class: 'shot-preview-tile' },
      el('span', { class: 'kicker' }, item.setLabel || item.set),
      el('span', { class: 'tile-sub' }, item.finish_reason ? `Stopped: ${item.finish_reason}` : 'No rendered frames')));
  }

  // Launcher button
  if (item.live_url) {
    const play = el('button', { type: 'button', class: 'shot-play' }, '▶ Play Live');
    play.addEventListener('click', () => openViewer(pool, idx, store, { returnTo: play, onSelectModel }));
    pic.appendChild(play);
  } else if (item.labyrinth_url) {
    const explore = el('button', { type: 'button', class: 'shot-play' }, '▶ Explore 3D Maze');
    explore.addEventListener('click', () => openLabyrinth(pool, idx, store, { returnTo: explore, onSelectModel }));
    pic.appendChild(explore);
  }

  const modelBtn = el('button', { type: 'button', class: 'btn-link', style: { fontSize: '0.94rem' } }, shortLabel(m, 28));
  if (onSelectModel) modelBtn.addEventListener('click', () => onSelectModel(m.id, modelBtn));

  const shortNote = firstSentence(item.note, 130);
  const hasLongNote = item.note && item.note.length > shortNote.length + 12;

  return el('article', {
    class: `shot${isPerfect ? ' perfect' : ''}`,
    style: { '--c': color },
    'data-case': item.case,
    'data-set': item.set,
  },
    isPerfect ? el('span', { class: 'shot-ribbon', 'aria-label': 'Perfect score' }, '10 / 10') : null,
    pic,
    el('div', { class: 'shot-body' },
      el('div', { class: 'shot-head' },
        el('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '0' } },
          modelBtn,
          el('div', { class: 'shot-meta' },
            familyChip(m.family, color),
            verdictChip(item.status),
            m.uncensored ? kindChip('uncensored', 'cat-unc') : null)),
        petalScore(sc, item.rubric_axes, 54)),
      el('div', { class: 'shot-speed' },
        rateChip(sp.rate_kind || (item.set.startsWith('agent-') || item.set === 'labyrinth' ? 'agent-run' : 'one-shot')),
        el('span', {}, fmtTokS(sp.tok_s)),
        el('span', {}, `TTFT ${fmtTtft(sp.ttft_s)}`),
        decodeFigure(sp)),
      shortNote
        ? (hasLongNote
            ? el('details', { class: 'fold' },
                el('summary', {}, 'Grader note'),
                el('p', { class: 'shot-note' }, item.note))
            : el('p', { class: 'shot-note' }, shortNote))
        : null));
}

export async function renderShowcasesView(mount, store, route, { onSelectModel }) {
  clear(mount);
  mount.appendChild(el('div', { class: 'boot-state container' }, el('p', { class: 'kicker' }, 'Loading visual showcases…')));
  const showcases = await store.loadShowcases();
  clear(mount);

  const allItems = store.allShowcases();
  const sets = showcases.sets || {};

  // Build observer for lazy frame/SVG image loading
  let imgObserver = null;
  if ('IntersectionObserver' in window) {
    imgObserver = new IntersectionObserver((entries, obs) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const img = e.target;
        if (img.dataset.src && !img.getAttribute('src')) img.setAttribute('src', img.dataset.src);
        obs.unobserve(img);
      }
    }, { rootMargin: '220px 0px' });
  }

  const state = {
    set: route.showcaseSet && sets[route.showcaseSet] ? route.showcaseSet : 'all',
    score: 'all',
    playable: 'all',
    family: 'all',
    tier: 'canon',
    sort: 'score',
    q: '',
  };

  const container = el('div', { class: 'container view-band' });
  container.append(
    el('div', { class: 'section-head' },
      el('div', {},
        el('p', { class: 'kicker' }, 'Visual & Interactive Gallery'),
        el('h1', {}, 'Showcases'),
        el('p', { class: 'sub-copy' }, 'Brass-matted Solar System orreries, 3D voxel pagodas, and 3-floor 16×16 labyrinths. Play Live runs unedited model output inside a strict script-only sandbox.')),
      el('div', { class: 'mono muted', style: { fontSize: '0.82rem' } },
        `${allItems.length} graded pieces · ${store.manifest.counts.playable_live || 0} live HTML/SVG · ${store.manifest.counts.labyrinths || 0} 3D mazes`)),
  );

  // Set filter pills
  const pillBar = el('div', { class: 'pill-bar', role: 'group', 'aria-label': 'Showcase sets' });
  const renderPills = () => {
    clear(pillBar);
    for (const tab of SET_TABS) {
      const count = tab.id === 'all' ? allItems.length : ((sets[tab.id] && sets[tab.id].items.length) || 0);
      const b = el('button', {
        type: 'button',
        class: 'pill',
        'aria-pressed': String(state.set === tab.id),
      }, tab.label, el('span', { class: 'cnt' }, String(count)));
      b.addEventListener('click', () => {
        state.set = tab.id;
        renderPills();
        renderGallery();
      });
      pillBar.appendChild(b);
    }
  };
  container.appendChild(pillBar);

  // Paired One-Shot -> Agent uplift charts
  if (showcases.pairs && showcases.pairs.length) {
    const pairsGrid = el('div', { class: 'pairs-grid', id: 'pairs' });
    for (const pair of showcases.pairs) {
      const baseLabel = (sets[pair.base_set] && sets[pair.base_set].label) || pair.base_set;
      const agentLabel = (sets[pair.agent_set] && sets[pair.agent_set].label) || pair.agent_set;
      pairsGrid.appendChild(el('figure', { class: 'pair-fig' },
        el('figcaption', {},
          el('strong', {}, `${baseLabel} → ${agentLabel}`),
          el('span', { class: 'mono muted', style: { fontSize: '0.78rem' } },
            `Mean ${fmt(pair.mean_oneshot, 2)} → ${fmt(pair.mean_agent, 2)} (${pair.paired_count} paired)`)),
        pairDumbbell(pair, store, { width: 520, onSelectModel })));
    }
    container.appendChild(el('details', { class: 'fold', open: route.anchor === 'pairs', style: { marginBottom: '16px' } },
      el('summary', {}, 'One-Shot → Agent Paired Score Uplift (Tests 5/6 vs Test 8)'),
      el('div', { style: { marginTop: '10px' } }, pairsGrid)));
  }

  // Filter controls
  const families = [...new Set(allItems.map((it) => store.modelOf(it.model_id).family))].sort();
  const selScore = el('select', {},
    el('option', { value: 'all' }, 'All scores'),
    el('option', { value: '10' }, '10/10 Perfect'),
    el('option', { value: '8' }, '8+ / 10'),
    el('option', { value: '6' }, '6+ / 10'));
  const selPlayable = el('select', {},
    el('option', { value: 'all' }, 'All pieces'),
    el('option', { value: 'yes' }, 'Interactive / Live only'));
  const selFamily = el('select', {},
    el('option', { value: 'all' }, 'All families'),
    ...families.map((f) => el('option', { value: f }, f)));
  const selTier = el('select', {},
    el('option', { value: 'canon' }, 'Canon only'),
    el('option', { value: 'all' }, 'Canon + Sweeps'));
  const selSort = el('select', {},
    el('option', { value: 'score' }, 'Best score'),
    el('option', { value: 'speed' }, 'Fastest tok/s'),
    el('option', { value: 'model' }, 'Model name'),
    el('option', { value: 'newest' }, 'Newest first'));
  const inpQ = el('input', { type: 'search', placeholder: 'Model, family, or note…' });
  const countOut = el('output', { class: 'filter-count', 'aria-live': 'polite' });

  const filterBar = el('form', { class: 'filter-bar', 'aria-label': 'Filter showcases' },
    el('label', {}, 'Score', selScore),
    el('label', {}, 'Interactive', selPlayable),
    el('label', {}, 'Family', selFamily),
    el('label', {}, 'Tier', selTier),
    el('label', {}, 'Sort', selSort),
    el('label', { class: 'grow' }, 'Search', inpQ),
    countOut);
  filterBar.addEventListener('submit', (e) => e.preventDefault());

  const onFilterChange = () => {
    state.score = selScore.value;
    state.playable = selPlayable.value;
    state.family = selFamily.value;
    state.tier = selTier.value;
    state.sort = selSort.value;
    state.q = inpQ.value.trim().toLowerCase();
    renderGallery();
  };
  [selScore, selPlayable, selFamily, selTier, selSort].forEach((s) => s.addEventListener('change', onFilterChange));
  inpQ.addEventListener('input', onFilterChange);

  const wall = el('div', { class: 'showcase-wall' });
  container.append(filterBar, wall);
  mount.appendChild(container);

  function filteredItems() {
    let list = state.set === 'all' ? allItems.slice() : ((sets[state.set] && sets[state.set].items.slice()) || []);
    if (state.tier === 'canon') list = list.filter((it) => it.tier !== 'sweep');
    if (state.score !== 'all') {
      const min = Number(state.score);
      list = list.filter((it) => it.score && it.score.value != null && it.score.value >= min);
    }
    if (state.playable === 'yes') {
      list = list.filter((it) => Boolean(it.live_url || it.labyrinth_url));
    }
    if (state.family !== 'all') {
      list = list.filter((it) => store.modelOf(it.model_id).family === state.family);
    }
    if (state.q) {
      list = list.filter((it) => {
        const m = store.modelOf(it.model_id);
        const hay = `${m.label} ${m.short_label} ${m.family} ${it.case} ${it.note || ''} ${(it.labyrinth_meta && it.labyrinth_meta.title) || ''}`.toLowerCase();
        return hay.includes(state.q);
      });
    }
    list.sort((a, b) => {
      if (state.sort === 'speed') return ((b.speed && b.speed.tok_s) || -1) - ((a.speed && a.speed.tok_s) || -1);
      if (state.sort === 'model') return store.modelOf(a.model_id).short_label.localeCompare(store.modelOf(b.model_id).short_label);
      if (state.sort === 'newest') return String(b.finished_at || '').localeCompare(String(a.finished_at || ''));
      // default: best score, then playable, then fastest
      const sa = (a.score && a.score.value) ?? -1;
      const sb = (b.score && b.score.value) ?? -1;
      if (sb !== sa) return sb - sa;
      const pa = (a.live_url || a.labyrinth_url) ? 1 : 0;
      const pb = (b.live_url || b.labyrinth_url) ? 1 : 0;
      if (pb !== pa) return pb - pa;
      return ((b.speed && b.speed.tok_s) || -1) - ((a.speed && a.speed.tok_s) || -1);
    });
    return list;
  }

  function renderGallery() {
    const items = filteredItems();
    const interactive = items.filter((it) => it.live_url || it.labyrinth_url).length;
    countOut.textContent = `${items.length} shown (${interactive} interactive)`;
    revealList(wall, items, (it, i) => renderShowcaseCard(it, items, i, store, { onSelectModel, imgObserver }), {
      step: 24,
      label: 'Load more showcases',
      gridClass: 'showcase-grid',
    });
  }

  renderPills();
  renderGallery();

  // Deep-link #showcase/<set>/<case> auto-opens Live Viewer or Labyrinth Explorer
  if (route.showcaseSet && route.showcaseCase && sets[route.showcaseSet]) {
    const pool = sets[route.showcaseSet].items || [];
    const idx = pool.findIndex((it) => it.case === route.showcaseCase);
    if (idx >= 0) {
      const target = pool[idx];
      if (target.live_url) openViewer(pool, idx, store, { onSelectModel });
      else if (target.labyrinth_url) openLabyrinth(pool, idx, store, { onSelectModel });
    }
  }

  return () => { if (imgObserver) imgObserver.disconnect(); };
}
