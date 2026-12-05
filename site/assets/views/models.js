// Models Directory & Dynamic Compare Matrix (#models).
// Suite columns are generated 100% dynamically from manifest.suites[].
// Strictly separates Agent-Run vs Short-Benchmark speeds (always with TTFT).
// Desktop: sticky model column; Mobile (<640px): stacks into key-value cards with zero overflow.

import {
  el, clear, familyChip, kindChip, verdictChip, rateChip,
  fmt, fmtCtx, fmtTtft, shortLabel, VERDICT_META,
} from '../dom.js';

const STATUS_RANK = { pass: 3, partial: 2, fail: 1, timeout: 1, ungraded: 0, unknown: 0 };

export async function renderModelsView(mount, store, route, { onSelectModel }) {
  clear(mount);
  mount.appendChild(el('div', { class: 'boot-state container' }, el('p', { class: 'kicker' }, 'Loading model matrix…')));
  await store.loadRuns();
  clear(mount);

  const suites = store.suites();
  const allModels = Object.values(store.models);

  // Precompute best run per (model_id, suite_id) for canon and all tiers
  function buildScoreIndex(includeSweeps) {
    const idx = new Map();
    for (const r of store.runs || []) {
      if (!includeSweeps && r.tier === 'sweep') continue;
      if (!idx.has(r.model_id)) idx.set(r.model_id, new Map());
      const sm = idx.get(r.model_id);
      const prev = sm.get(r.suite_id);
      const rRank = STATUS_RANK[r.status] ?? 0;
      const pRank = prev ? (STATUS_RANK[prev.status] ?? 0) : -1;
      const rVal = (r.score && r.score.value) ?? -1;
      const pVal = (prev && prev.score && prev.score.value) ?? -1;
      if (!prev || rRank > pRank || (rRank === pRank && rVal > pVal)) {
        sm.set(r.suite_id, r);
      }
    }
    return idx;
  }

  const state = {
    family: 'all',
    vision: 'all',
    uncensored: 'all',
    tier: 'canon',
    sort: 'agent_tps',
    dir: 'desc',
    q: '',
  };

  const container = el('div', { class: 'container view-band' });
  container.appendChild(el('div', { class: 'section-head' },
    el('div', {},
      el('p', { class: 'kicker' }, 'Canonical Catalog · Every Setup Has a Page'),
      el('h1', {}, 'Models & Compare Matrix'),
      el('p', { class: 'sub-copy' }, 'Every tested model and serving configuration with dynamically generated suite columns and strictly separated Agent-Run vs Short-Benchmark speeds. Click any model to open its Detail Drawer.'))));

  // Family Picks collapsible summary
  const famPicks = (store.editorial && store.editorial.picks && store.editorial.picks.families) || [];
  if (famPicks.length) {
    const fGrid = el('div', { class: 'driver-grid', style: { marginTop: '10px', marginBottom: '0' } });
    for (const fp of famPicks) {
      const col = store.familyColor(fp.family);
      const linkModel = (id, tag) => {
        if (!id) return null;
        const m = store.modelOf(id);
        const b = el('button', { type: 'button', class: 'btn-link', style: { fontSize: '0.82rem' } }, shortLabel(m, 28));
        b.addEventListener('click', () => onSelectModel(m.id, b));
        return el('div', { style: { fontSize: '0.78rem' } }, el('span', { class: 'muted' }, `${tag}: `), b);
      };
      fGrid.appendChild(el('div', { class: 'driver-card', style: { '--c': col, padding: '12px 14px' } },
        familyChip(fp.family, col),
        linkModel(fp.smartest, 'Smartest'),
        fp.fastest && fp.fastest !== fp.smartest ? linkModel(fp.fastest, 'Fastest') : null,
        linkModel(fp.unc_smartest, 'Uncensored'),
        fp.note ? el('p', { class: 'muted', style: { fontSize: '0.78rem' } }, fp.note) : null));
    }
    container.appendChild(el('details', { class: 'fold', style: { marginBottom: '16px' } },
      el('summary', {}, `Best Models by Family (${famPicks.length} families)`),
      fGrid));
  }

  // Filter bar
  const families = [...new Set(allModels.map((m) => m.family).filter(Boolean))].sort();
  const selFam = el('select', {}, el('option', { value: 'all' }, 'All families'), ...families.map((f) => el('option', { value: f }, f)));
  const selVis = el('select', {},
    el('option', { value: 'all' }, 'All vision'),
    el('option', { value: 'yes' }, 'Vision supported'),
    el('option', { value: 'no' }, 'Text-only'));
  const selUnc = el('select', {},
    el('option', { value: 'all' }, 'All safety'),
    el('option', { value: 'yes' }, 'Uncensored only'),
    el('option', { value: 'no' }, 'Stock / standard'));
  const selTier = el('select', {},
    el('option', { value: 'canon' }, 'Canon runs'),
    el('option', { value: 'all' }, 'Canon + Sweeps'));
  const selSort = el('select', {},
    el('option', { value: 'agent_tps' }, 'Fastest Agent-Run tok/s'),
    el('option', { value: 'bench_tps' }, 'Fastest Short-Bench tok/s'),
    el('option', { value: 'passes' }, 'Most suites passed'),
    el('option', { value: 'ctx' }, 'Largest context'),
    el('option', { value: 'name' }, 'Model name'),
    ...suites.map((s) => el('option', { value: `suite:${s.id}` }, `Suite T${s.number} (${s.short_name})`)));
  const inpQ = el('input', { type: 'search', placeholder: 'Model, quant, engine, arch…' });
  const countOut = el('output', { class: 'filter-count', 'aria-live': 'polite' });

  const filterBar = el('form', { class: 'filter-bar', 'aria-label': 'Filter models' },
    el('label', {}, 'Family', selFam),
    el('label', {}, 'Vision', selVis),
    el('label', {}, 'Uncensored', selUnc),
    el('label', {}, 'Tier', selTier),
    el('label', {}, 'Sort', selSort),
    el('label', { class: 'grow' }, 'Search', inpQ),
    countOut);
  filterBar.addEventListener('submit', (e) => e.preventDefault());

  const tableMount = el('div', { class: 'table-shell tall' });
  const moreBtn = el('button', { type: 'button', class: 'more-btn', hidden: true });
  container.append(filterBar, tableMount, moreBtn);
  mount.appendChild(container);

  let scoreIndex = buildScoreIndex(false);
  let shownLimit = 60;

  const setSort = (key) => {
    if (state.sort === key) state.dir = state.dir === 'desc' ? 'asc' : 'desc';
    else { state.sort = key; state.dir = key === 'name' ? 'asc' : 'desc'; }
    selSort.value = key;
    renderTable();
  };

  const applyFilters = () => {
    state.family = selFam.value;
    state.vision = selVis.value;
    state.uncensored = selUnc.value;
    const newTier = selTier.value;
    if (newTier !== state.tier) {
      state.tier = newTier;
      scoreIndex = buildScoreIndex(state.tier === 'all');
    }
    state.sort = selSort.value;
    state.q = inpQ.value.trim().toLowerCase();
    shownLimit = 60;
    renderTable();
  };
  [selFam, selVis, selUnc, selTier, selSort].forEach((s) => s.addEventListener('change', applyFilters));
  inpQ.addEventListener('input', applyFilters);

  function renderTable() {
    clear(tableMount);
    let rows = allModels.slice();
    if (state.family !== 'all') rows = rows.filter((m) => m.family === state.family);
    if (state.vision === 'yes') rows = rows.filter((m) => m.vision && m.vision.supported);
    if (state.vision === 'no') rows = rows.filter((m) => !(m.vision && m.vision.supported));
    if (state.uncensored === 'yes') rows = rows.filter((m) => m.uncensored);
    if (state.uncensored === 'no') rows = rows.filter((m) => !m.uncensored);
    if (state.q) {
      rows = rows.filter((m) => {
        const hay = `${m.id} ${m.label} ${m.short_label} ${m.family} ${m.quant || ''} ${m.engine || ''} ${m.arch || ''}`.toLowerCase();
        return hay.includes(state.q);
      });
    }

    const passCount = (m) => {
      const sm = scoreIndex.get(m.id);
      if (!sm) return 0;
      let n = 0;
      for (const r of sm.values()) if (r.status === 'pass') n++;
      return n;
    };
    const suiteMetric = (m, sid) => {
      const r = scoreIndex.get(m.id) && scoreIndex.get(m.id).get(sid);
      if (!r) return -1;
      const base = (STATUS_RANK[r.status] ?? 0) * 1000;
      const val = (r.score && r.score.value) != null ? r.score.value : 0;
      return base + val;
    };

    const mul = state.dir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      if (state.sort === 'name') return mul * shortLabel(a).localeCompare(shortLabel(b));
      if (state.sort === 'ctx') return mul * ((a.ctx || -1) - (b.ctx || -1));
      if (state.sort === 'passes') return mul * (passCount(a) - passCount(b));
      if (state.sort === 'bench_tps') {
        const av = (a.speeds && a.speeds.short_benchmark && a.speeds.short_benchmark.tok_s_median) ?? -1;
        const bv = (b.speeds && b.speeds.short_benchmark && b.speeds.short_benchmark.tok_s_median) ?? -1;
        return mul * (av - bv);
      }
      if (state.sort.startsWith('suite:')) {
        const sid = state.sort.slice(6);
        return mul * (suiteMetric(a, sid) - suiteMetric(b, sid));
      }
      // default: agent_tps
      const av = (a.speeds && a.speeds.agent_run && a.speeds.agent_run.tok_s_median) ?? -1;
      const bv = (b.speeds && b.speeds.agent_run && b.speeds.agent_run.tok_s_median) ?? -1;
      if (av !== bv) return mul * (av - bv);
      return passCount(b) - passCount(a);
    });

    countOut.textContent = `${rows.length} of ${allModels.length} models`;

    const sortTh = (label, key, cls = '') => {
      const active = state.sort === key;
      const btn = el('button', {
        type: 'button',
        class: 'sort-btn',
      }, label, active ? (state.dir === 'asc' ? ' ▲' : ' ▼') : '');
      btn.addEventListener('click', () => setSort(key));
      // aria-sort belongs on the header cell, not the button inside it.
      return el('th', { class: cls, 'aria-sort': active ? (state.dir === 'asc' ? 'ascending' : 'descending') : 'none' }, btn);
    };

    const thead = el('thead', {}, el('tr', {},
      sortTh('Model & Setup', 'name', 'sticky-col'),
      sortTh('Ctx / KV', 'ctx'),
      sortTh('Agent-Run (tok/s · TTFT)', 'agent_tps', 'num'),
      sortTh('Short Bench (tok/s · TTFT)', 'bench_tps', 'num'),
      ...suites.map((s) => sortTh(`T${s.number}`, `suite:${s.id}`))));

    const tbody = el('tbody', {});
    const slice = rows.slice(0, shownLimit);
    for (const m of slice) {
      const col = store.familyColor(m.family);
      const sp = m.speeds || {};
      const ag = sp.agent_run;
      const sb = sp.short_benchmark;
      const sm = scoreIndex.get(m.id) || new Map();
      const runCount = store.runsForModel(m.id).length;

      const btn = el('button', { type: 'button', class: 'btn-link', style: { fontSize: '0.88rem' } }, shortLabel(m, 30));
      btn.addEventListener('click', () => onSelectModel(m.id, btn));

      const modelCell = el('th', { class: 'sticky-col', scope: 'row' },
        el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
          btn,
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center' } },
            familyChip(m.family, col),
            m.uncensored ? kindChip('uncensored', 'cat-unc') : null,
            m.vision && m.vision.supported ? kindChip('Vision', 'cat-vision') : null),
          el('span', { class: 'muted', style: { fontSize: '0.73rem' } },
            [m.quant, m.engine].filter(Boolean).join(' · ') || m.arch || '—'),
          runCount === 0 ? el('span', { class: 'muted', style: { fontSize: '0.72rem', fontStyle: 'italic' } }, 'no graded runs yet') : null));

      const speedCell = (slot, kind) => {
        if (!slot || slot.tok_s_median == null) return el('span', { class: 'muted' }, '—');
        return el('div', { class: 'suite-cell', style: { alignItems: 'flex-end' } },
          el('span', {}, `${fmt(slot.tok_s_median, 1)} tok/s`),
          el('span', { class: 'muted', style: { fontSize: '0.7rem' } }, `TTFT ${fmtTtft(slot.ttft_s_median)}`),
          slot.decode_tok_s != null && Number.isFinite(Number(slot.decode_tok_s))
            ? el('span', { class: 'muted', style: { fontSize: '0.68rem' } }, `decode ${fmt(slot.decode_tok_s, 1)} tok/s`) : null,
          rateChip(kind));
      };

      const tr = el('tr', {},
        modelCell,
        el('td', { 'data-label': 'Ctx / KV', class: 'mono' }, `${fmtCtx(m.ctx)} · ${m.kv || '—'}`),
        el('td', { 'data-label': 'Agent-Run', class: 'num' }, speedCell(ag, 'agent-run')),
        el('td', { 'data-label': 'Short Bench', class: 'num' }, speedCell(sb, 'short-benchmark')),
        ...suites.map((s) => {
          const r = sm.get(s.id);
          if (!r) return el('td', { 'data-label': `T${s.number} ${s.short_name}`, class: 'muted' }, '—');
          const vm = VERDICT_META[r.status] || VERDICT_META.unknown;
          const lbl = (r.score && r.score.display) || vm.label;
          return el('td', { 'data-label': `T${s.number} ${s.short_name}` },
            verdictChip(r.status, lbl));
        }));
      tbody.appendChild(tr);
    }

    if (!slice.length) {
      tableMount.appendChild(el('p', { class: 'empty', style: { padding: '16px' } }, 'No models match these filters.'));
    } else {
      tableMount.appendChild(el('table', { class: 'data-table' }, thead, tbody));
    }

    const left = rows.length - shownLimit;
    moreBtn.hidden = left <= 0;
    if (left > 0) {
      moreBtn.textContent = `Show more models (${Math.min(60, left)} of ${left} remaining)`;
    }
  }

  moreBtn.addEventListener('click', () => { shownLimit += 60; renderTable(); });
  renderTable();
}
