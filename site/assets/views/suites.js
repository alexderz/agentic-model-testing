// Dynamic Suite Explorer (#suites, #suites/<suite-id>).
// Driven 100% by manifest.suites[] with display_kind dispatch and generic-table fallback.
// Preserves harness identity (OpenCode, Oh My Pi, Pi, T3 Code, Direct HTTP, SoloDLC),
// explicit status labels, and tok/s + TTFT on every row.

import {
  el, clear, familyChip, verdictChip, rateChip, kindChip, runFlagChips, tierChip,
  fmt, fmtInt, fmtTokS, fmtTtft, fmtDuration, fmtTokens, firstSentence, shortLabel, revealList, decodeFigure,
} from '../dom.js';
import { HARDWARE_FILTERS, matchesHardwareFilter, modelMemoryTier } from '../store.js';
import { struggleBeeswarm, factPips, pairDumbbell, parallelBars } from '../charts.js';
import { openViewer } from '../viewer.js';
import { openLabyrinth } from '../labyrinth.js';

export async function renderSuitesView(mount, store, route, { onSelectModel }) {
  clear(mount);
  mount.appendChild(el('div', { class: 'boot-state container' }, el('p', { class: 'kicker' }, 'Loading suite runs…')));
  await Promise.all([store.loadRuns(), store.loadShowcases()]);
  clear(mount);

  const suites = store.suites();
  if (!suites.length) {
    mount.appendChild(el('div', { class: 'container view-band' }, el('p', { class: 'empty' }, 'No suites defined in manifest.')));
    return;
  }

  let activeSuiteId = (route.suiteId && store.suiteOf(route.suiteId)) ? route.suiteId : suites[0].id;
  const state = { hardware: 'all', harness: 'all', status: 'all', tier: 'canon', sort: 'score', q: '' };

  // Build showcase lookup by run_id so T5/T6/T7/T8 rows can directly launch viewers
  const showcaseByRun = new Map();
  for (const sc of store.allShowcases()) {
    if (sc.run_id) showcaseByRun.set(sc.run_id, sc);
    if (sc.case) showcaseByRun.set(sc.case, sc);
  }

  const container = el('div', { class: 'container view-band' });
  container.appendChild(el('div', { class: 'section-head' },
    el('div', {},
      el('p', { class: 'kicker' }, 'Dynamic Suite Explorer'),
      el('h1', {}, 'Test Suites'),
      el('p', { class: 'sub-copy' }, 'Driven directly by manifest.suites[]. Filter by harness, verdict, and canon vs sweep tier across all 12 benchmark suites.'))));

  const suiteTabs = el('div', { class: 'pill-bar', role: 'group', 'aria-label': 'Benchmark suites' });
  const bodyMount = el('div', {});
  container.append(suiteTabs, bodyMount);
  mount.appendChild(container);

  function renderTabs() {
    clear(suiteTabs);
    for (const s of suites) {
      const active = s.id === activeSuiteId;
      const b = el('button', {
        type: 'button',
        class: `pill${active ? ' active' : ''}`,
        'aria-current': active ? 'true' : null,
      }, `T${s.number} · ${s.short_name}`, el('span', { class: 'cnt' }, String((s.counts && s.counts.total) || 0)));
      b.addEventListener('click', () => {
        activeSuiteId = s.id;
        state.harness = 'all';
        state.status = 'all';
        // Update the current marker in place rather than rebuilding the bar, so focus stays put.
        for (const child of suiteTabs.children) {
          const on = child === b;
          child.classList.toggle('active', on);
          if (on) child.setAttribute('aria-current', 'true');
          else child.removeAttribute('aria-current');
        }
        renderSuiteBody();
      });
      suiteTabs.appendChild(b);
    }
  }

  function renderSuiteBody() {
    clear(bodyMount);
    const suite = store.suiteOf(activeSuiteId) || suites[0];
    const allRuns = store.runsForSuite(suite.id);
    const c = suite.counts || {};

    // Suite Header Card
    bodyMount.appendChild(el('section', { class: 'card', style: { marginBottom: '18px' } },
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '8px' } },
        el('span', { class: 'kicker' }, `Test ${suite.number}`),
        kindChip(suite.kind === 'one-shot' ? 'One-Shot' : 'Agentic', suite.kind === 'one-shot' ? 'cat-oneshot' : 'cat-agentic'),
        rateChip(suite.rate_kind_default || 'agent-run'),
        el('span', { class: 'chip mono' }, suite.display_kind || 'generic-table')),
      el('h2', {}, suite.name),
      el('p', { style: { marginTop: '6px' } }, suite.what || ''),
      suite.graded ? el('p', { class: 'muted', style: { fontSize: '0.84rem' } }, el('strong', {}, 'Grading: '), suite.graded) : null,
      el('dl', { class: 'kpi-grid', style: { marginTop: '14px' } },
        miniKpi('Total Runs', fmtInt(c.total ?? allRuns.length)),
        miniKpi('Canon', fmtInt(c.canon ?? allRuns.filter((r) => r.tier !== 'sweep').length)),
        miniKpi('✓ Pass', fmtInt(c.pass ?? allRuns.filter((r) => r.status === 'pass').length)),
        miniKpi('◐ Partial', fmtInt(c.partial ?? allRuns.filter((r) => r.status === 'partial').length)),
        miniKpi('✕ Fail', fmtInt(c.fail ?? allRuns.filter((r) => r.status === 'fail').length)))));

    // Filter Bar (with Hardware Tier & Harness identity!)
    const selHw = el('select', {},
      el('option', { value: 'all' }, 'All hardware'),
      ...HARDWARE_FILTERS.filter((h) => h.id !== 'all').map((h) => el('option', { value: h.id }, h.label)));
    selHw.value = state.hardware;
    const harnesses = [...new Set(allRuns.map((r) => r.harness && r.harness.family).filter(Boolean))].sort();
    const selHarness = el('select', {}, el('option', { value: 'all' }, 'All harnesses'), ...harnesses.map((h) => el('option', { value: h }, h)));
    selHarness.value = state.harness;
    const selStatus = el('select', {},
      el('option', { value: 'all' }, 'All statuses'),
      el('option', { value: 'pass' }, '✓ Pass'),
      el('option', { value: 'partial' }, '◐ Partial'),
      el('option', { value: 'fail' }, '✕ Fail'),
      el('option', { value: 'ungraded' }, '– Ungraded'));
    selStatus.value = state.status;
    const selTier = el('select', {},
      el('option', { value: 'canon' }, 'Canon only'),
      el('option', { value: 'all' }, 'Canon + Sweeps'));
    selTier.value = state.tier;
    const selSort = el('select', {},
      el('option', { value: 'score' }, 'Best verdict / score'),
      el('option', { value: 'tps' }, 'Fastest tok/s'),
      el('option', { value: 'ttft' }, 'Lowest TTFT'),
      el('option', { value: 'tokens' }, 'Fewest tokens out'),
      el('option', { value: 'wall' }, 'Shortest wall time'),
      el('option', { value: 'newest' }, 'Newest first'));
    selSort.value = state.sort;
    const inpQ = el('input', { type: 'search', placeholder: 'Model, case, harness, or note…', value: state.q });
    const countOut = el('output', { class: 'filter-count', 'aria-live': 'polite' });

    const fBar = el('form', { class: 'filter-bar', 'aria-label': `Filter Test ${suite.number} runs` },
      el('label', {}, 'Hardware', selHw),
      el('label', {}, 'Harness', selHarness),
      el('label', {}, 'Status', selStatus),
      el('label', {}, 'Tier', selTier),
      el('label', {}, 'Sort', selSort),
      el('label', { class: 'grow' }, 'Search', inpQ),
      countOut);
    fBar.addEventListener('submit', (e) => e.preventDefault());

    const vizMount = el('div', { style: { marginBottom: '18px' } });
    const listMount = el('div', {});
    bodyMount.append(fBar, vizMount, listMount);

    const refresh = () => {
      state.hardware = selHw.value;
      state.harness = selHarness.value;
      state.status = selStatus.value;
      state.tier = selTier.value;
      state.sort = selSort.value;
      state.q = inpQ.value.trim().toLowerCase();

      let rows = allRuns.slice();
      if (state.tier === 'canon') rows = rows.filter((r) => r.tier !== 'sweep');
      if (state.hardware !== 'all') rows = rows.filter((r) => matchesHardwareFilter(store.modelOf(r.model_id), state.hardware));
      if (state.harness !== 'all') rows = rows.filter((r) => r.harness && r.harness.family === state.harness);
      if (state.status !== 'all') rows = rows.filter((r) => r.status === state.status);
      if (state.q) {
        rows = rows.filter((r) => {
          const m = store.modelOf(r.model_id);
          const hay = `${m.label} ${m.short_label} ${m.family} ${r.id} ${r.sub_suite || ''} ${(r.harness && r.harness.raw) || ''} ${r.note || ''}`.toLowerCase();
          return hay.includes(state.q);
        });
      }

      const rankStatus = (s) => (s === 'pass' ? 3 : s === 'partial' ? 2 : s === 'fail' ? 1 : 0);
      rows.sort((a, b) => {
        if (state.sort === 'tps') return ((b.speed && b.speed.tok_s) || -1) - ((a.speed && a.speed.tok_s) || -1);
        if (state.sort === 'ttft') return ((a.speed && a.speed.ttft_s) ?? 9999) - ((b.speed && b.speed.ttft_s) ?? 9999);
        if (state.sort === 'tokens') return ((a.speed && a.speed.tokens_out) ?? 1e12) - ((b.speed && b.speed.tokens_out) ?? 1e12);
        if (state.sort === 'wall') return ((a.speed && a.speed.wall_s) ?? 1e12) - ((b.speed && b.speed.wall_s) ?? 1e12);
        if (state.sort === 'newest') return String(b.finished_at || '').localeCompare(String(a.finished_at || ''));
        const dr = rankStatus(b.status) - rankStatus(a.status);
        if (dr !== 0) return dr;
        const ds = ((b.score && b.score.value) ?? -1) - ((a.score && a.score.value) ?? -1);
        if (ds !== 0) return ds;
        return ((b.speed && b.speed.tok_s) || -1) - ((a.speed && a.speed.tok_s) || -1);
      });

      countOut.textContent = `${rows.length} of ${allRuns.length} runs`;
      renderSuiteVisualizer(vizMount, suite, rows, store, onSelectModel);
      renderSuiteRows(listMount, suite, rows, store, showcaseByRun, onSelectModel);
    };

    [selHw, selHarness, selStatus, selTier, selSort].forEach((s) => s.addEventListener('change', refresh));
    inpQ.addEventListener('input', refresh);
    refresh();
  }

  renderTabs();
  renderSuiteBody();
}

function miniKpi(k, v) {
  return el('div', { class: 'kpi-tile', style: { padding: '10px 12px' } },
    el('dt', {}, k),
    el('dd', { style: { fontSize: '1.35rem' } }, v));
}

function renderSuiteVisualizer(mount, suite, rows, store, onSelectModel) {
  clear(mount);
  const dk = suite.display_kind || 'generic-table';

  // Test 2 Rust compiler struggle beeswarm
  if (suite.id === 't2' || suite.id === 't2t') {
    const withStruggle = rows.filter((r) => r.metrics && r.metrics.struggle && Number.isFinite(r.metrics.struggle.errors_per_kloc));
    if (withStruggle.length) {
      const cleanest = withStruggle
        .filter((r) => r.status === 'pass' && r.metrics.struggle.loc > 0 && r.metrics.struggle.compiles >= 1)
        .sort((a, b) => a.metrics.struggle.errors_per_kloc - b.metrics.struggle.errors_per_kloc)[0];
      mount.appendChild(el('div', { class: 'chart-box' },
        el('div', { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' } },
          el('strong', {}, 'Rust Compiler Struggle Strip (Errors per 1,000 LOC)'),
          cleanest ? el('span', { class: 'mono muted', style: { fontSize: '0.78rem' } },
            `Cleanest pass: ${shortLabel(store.modelOf(cleanest.model_id), 28)} (${fmt(cleanest.metrics.struggle.errors_per_kloc, 1)} err/kloc)`) : null),
        struggleBeeswarm(withStruggle, store, { width: 880, onSelectModel })));
    }
    return;
  }

  // Test 8 paired uplift charts + direct link to Showcases
  if (suite.id === 't8' && store.showcases && store.showcases.pairs && store.showcases.pairs.length) {
    const grid = el('div', { class: 'pairs-grid' });
    for (const pair of store.showcases.pairs) {
      grid.appendChild(el('figure', { class: 'pair-fig' },
        el('figcaption', {},
          el('strong', {}, `${pair.base_set} → ${pair.agent_set}`),
          el('span', { class: 'mono muted', style: { fontSize: '0.78rem' } }, `Mean ${fmt(pair.mean_oneshot, 2)} → ${fmt(pair.mean_agent, 2)}`)),
        pairDumbbell(pair, store, { width: 500, onSelectModel })));
    }
    mount.appendChild(grid);
    return;
  }

  // Visual gallery / Labyrinth quick shortcut
  if (dk === 'visual-gallery' || dk === 'labyrinth') {
    mount.appendChild(el('div', { class: 'discipline-banner', style: { borderLeftColor: 'var(--color-tertiary)', marginBottom: '0' } },
      el('span', {}, dk === 'labyrinth'
        ? 'Interactive 3-floor 16×16 maze payloads can be launched directly from any row below or browsed in Showcases.'
        : 'All visual frames and live sandboxed pieces for this suite are also browsable in the Showcases museum wall.'),
      el('a', { class: 'btn btn-brass btn-sm', href: '#showcases' }, 'Open Showcases Wall →')));
  }
}

function renderSuiteRows(mount, suite, rows, store, showcaseByRun, onSelectModel) {
  clear(mount);
  const dk = suite.display_kind || 'generic-table';

  // Specialized Test 3 (3G vs 3O MCP/API fact pips & 12-pt rubric cards)
  if (dk === 'mcp-audit') {
    const byModel = new Map();
    for (const r of rows) {
      if (!byModel.has(r.model_id)) byModel.set(r.model_id, []);
      byModel.get(r.model_id).push(r);
    }
    const groups = [...byModel.entries()];
    revealList(mount, groups, ([modelId, mRuns]) => {
      const m = store.modelOf(modelId);
      const col = store.familyColor(m.family);
      const btn = el('button', { type: 'button', class: 'btn-link', style: { fontSize: '0.94rem' } }, shortLabel(m, 30));
      btn.addEventListener('click', () => onSelectModel(m.id, btn));

      const rowsEl = el('div', { class: 't3-rows' },
        ...mRuns.map((r) => {
          const mt = r.metrics || {};
          const sp = r.speed || {};
          const sc = r.score || {};
          // Data stores Test 3 facts as "14/14" strings (or numbers). Normalise at the call site
          // so pips, text, and the accessible label all agree.
          const factCount = (value, fallbackMax) => {
            if (typeof value === 'number' && Number.isFinite(value)) return { got: value, max: fallbackMax };
            if (typeof value === 'string') {
              const m = value.trim().match(/^(\d+)\s*\/\s*(\d+)$/);
              if (m) return { got: Number(m[1]), max: Number(m[2]) };
              const n = Number(value);
              if (Number.isFinite(n)) return { got: n, max: fallbackMax };
            }
            return { got: null, max: fallbackMax };
          };
          const mcp = factCount(mt.mcp_facts, 14);
          const api = factCount(mt.api_facts, 14);
          const rubric = factCount(sc.value, sc.max || 12);
          return el('div', { class: 't3-row' },
            el('span', { class: 't3-sub' }, r.sub_suite || 'T3'),
            verdictChip(r.status),
            el('span', { class: 'mono', style: { fontSize: '0.75rem' } }, 'MCP ', factPips(mcp.got, mcp.max, '', 'MCP facts'), ` ${mcp.got ?? '—'}/${mcp.max}`),
            el('span', { class: 'mono', style: { fontSize: '0.75rem' } }, 'API ', factPips(api.got, api.max, 'api', 'API facts'), ` ${api.got ?? '—'}/${api.max}`),
            el('span', { class: 'mono', style: { fontSize: '0.75rem' } }, 'Rubric ', factPips(rubric.got, rubric.max, 'rubric', 'Rubric'), ` ${rubric.got ?? '—'}/${rubric.max}`),
            mt.judgement_right != null
              ? verdictChip(mt.judgement_right ? 'pass' : 'fail', mt.judgement_right ? 'Judge OK' : 'Judge Wrong')
              : null,
            el('span', { class: 'mono muted', style: { fontSize: '0.74rem', marginLeft: 'auto' } },
              `${fmtTokS(sp.tok_s)} · TTFT ${fmtTtft(sp.ttft_s)} · ${fmtTokens(sp.tokens_out)} tok · ${fmtDuration(sp.wall_s)}`,
              decodeFigure(sp) ? [' · ', decodeFigure(sp)] : null),
            r.note ? el('details', { class: 'fold', style: { flexBasis: '100%', marginTop: '2px' } },
              el('summary', {}, 'Grader note'),
              el('p', {}, r.note)) : null);
        }));

      return el('article', { class: 't3-card' },
        el('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
          btn,
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '5px' } },
            familyChip(m.family, col),
            m.uncensored ? kindChip('uncensored', 'cat-unc') : null)),
        rowsEl);
    }, { step: 20, label: 'Show more Test 3 models', gridClass: 'finding-grid' });
    return;
  }

  // Dynamic column builder for all other display_kinds (including generic-table fallback!)
  const extraColLabel =
    dk === 'ticket-matrix' ? 'Tickets & Hidden Checks' :
    dk === 'story-rubric' ? 'Story Metrics (Draft → Edit)' :
    dk === 'multistream-scaling' ? '1× / 4× / 8× Scaling' :
    dk === 'workflow-pagoda' ? 'Workflow & Pagoda' :
    dk === 'labyrinth' ? '3D Maze Explorer' :
    dk === 'visual-gallery' ? 'Interactive Piece' :
    'Key Metrics';

  const renderExtraCell = (r) => {
    const mt = r.metrics || {};
    if (dk === 'ticket-matrix') {
      return el('div', { class: 'mono', style: { fontSize: '0.76rem' } },
        `${mt.ticket ? `Ticket ${mt.ticket} · ` : ''}Hidden ${fmt(mt.hidden_pass, 0)}/${fmt((mt.hidden_pass || 0) + (mt.hidden_fail || 0), 0)} · Tests ${fmt(mt.tests_pass, 0)}/${fmt(mt.tests_fail, 0)}`,
        mt.regressions ? el('span', { style: { color: 'var(--color-status-fail)', marginLeft: '6px' } }, `${mt.regressions} reg`) : null);
    }
    if (dk === 'story-rubric') {
      return el('div', { style: { fontSize: '0.78rem' } },
        mt.story_title ? el('strong', { style: { display: 'block' } }, mt.story_title) : null,
        el('span', { class: 'mono muted' }, `${fmtInt(mt.draft_words)} → ${fmtInt(mt.edit_words)} w${mt.growth != null ? ` (×${fmt(mt.growth, 2)})` : ''}${mt.rep6 != null ? ` · rep6 ${fmt(mt.rep6 * 100, 2)}%` : ''}`));
    }
    if (dk === 'multistream-scaling') {
      return el('div', {},
        parallelBars(mt),
        el('div', { class: 'mono muted', style: { fontSize: '0.72rem', marginTop: '4px' } },
          `Mode: ${mt.parallel || '—'} · Wait 1×/4×: ${fmtTtft(mt.x1_wait_s)} / ${fmtTtft(mt.x4_wait_s)}`));
    }
    if (dk === 'workflow-pagoda') {
      return el('span', { class: 'mono', style: { fontSize: '0.76rem' } },
        `Pagoda ${fmt(mt.pagoda_score)} · Workflow ${fmt(mt.workflow_score)} · ${fmt(mt.items, 0)} items · ${fmt(mt.stages, 0)} stages`);
    }
    if (dk === 'labyrinth') {
      const sc = showcaseByRun.get(r.id);
      if (sc && sc.labyrinth_url) {
        const b = el('button', { type: 'button', class: 'btn btn-brass btn-sm' }, '▶ Explore 3D Maze');
        const pool = (store.showcases && store.showcases.sets && store.showcases.sets.labyrinth && store.showcases.sets.labyrinth.items) || [sc];
        b.addEventListener('click', () => openLabyrinth(pool, Math.max(0, pool.indexOf(sc)), store, { returnTo: b, onSelectModel }));
        return b;
      }
      return el('span', { class: 'muted' }, r.finish_reason || 'No maze file');
    }
    if (dk === 'visual-gallery') {
      const sc = showcaseByRun.get(r.id);
      if (sc && sc.live_url) {
        const b = el('button', { type: 'button', class: 'btn btn-brass btn-sm' }, '▶ Play Live');
        const pool = (store.showcases && store.showcases.sets && store.showcases.sets[sc.set] && store.showcases.sets[sc.set].items) || [sc];
        b.addEventListener('click', () => openViewer(pool, Math.max(0, pool.indexOf(sc)), store, { returnTo: b, onSelectModel }));
        return b;
      }
      return el('span', { class: 'muted' }, r.finish_reason || '—');
    }
    // agent-table & generic-table fallback: render clean summary of metrics
    const bits = [];
    if (mt.checks != null) bits.push(`${mt.checks} checks`);
    if (mt.tools != null) bits.push(`${mt.tools} tools`);
    if (mt.tests_pass != null) bits.push(`${mt.tests_pass}/${mt.tests_fail ?? 0} tests`);
    if (mt.trust) bits.push(`trust: ${mt.trust}`);
    if (mt.struggle && mt.struggle.errors_per_kloc != null) bits.push(`${fmt(mt.struggle.errors_per_kloc, 1)} err/kloc`);
    if (mt.turns != null) bits.push(`${mt.turns} turns`);
    if (!bits.length) {
      for (const [k, v] of Object.entries(mt)) {
        if (v != null && typeof v !== 'object') bits.push(`${k}: ${v}`);
        if (bits.length >= 3) break;
      }
    }
    return el('span', { class: 'mono muted', style: { fontSize: '0.76rem' } }, bits.join(' · ') || '—');
  };

  let limit = 50;
  const tableShell = el('div', { class: 'table-shell' });
  const moreBtn = el('button', { type: 'button', class: 'more-btn', hidden: true });
  mount.append(tableShell, moreBtn);

  const draw = () => {
    clear(tableShell);
    if (!rows.length) {
      tableShell.appendChild(el('p', { class: 'empty', style: { padding: '16px' } }, 'No runs match these filters.'));
      moreBtn.hidden = true;
      return;
    }
    const thead = el('thead', {}, el('tr', {},
      el('th', { class: 'sticky-col' }, 'Model'),
      el('th', {}, 'Status & Score'),
      el('th', {}, extraColLabel),
      el('th', {}, 'Harness'),
      el('th', { class: 'num' }, 'tok/s · TTFT'),
      el('th', { class: 'num' }, 'Tokens · Wall')));
    const tbody = el('tbody', {});
    for (const r of rows.slice(0, limit)) {
      const m = store.modelOf(r.model_id);
      const sp = r.speed || {};
      const h = r.harness || {};
      const btn = el('button', { type: 'button', class: 'btn-link', style: { fontSize: '0.86rem' } }, shortLabel(m, 30));
      btn.addEventListener('click', () => onSelectModel(m.id, btn));

      tbody.appendChild(el('tr', {},
        el('th', { class: 'sticky-col', scope: 'row' },
          el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
            btn,
            el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px' } },
              familyChip(m.family, store.familyColor(m.family)),
              tierChip(modelMemoryTier(m), true),
              r.tier === 'sweep' ? kindChip('sweep') : null),
            r.note ? el('details', { class: 'fold' }, el('summary', {}, 'Note'), el('p', {}, r.note)) : null)),
        el('td', { 'data-label': 'Status & Score' },
          el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' } },
            verdictChip(r.status),
            r.score && r.score.display ? el('span', { class: 'mono', style: { fontSize: '0.78rem' } }, r.score.display) : null,
            ...runFlagChips(r))),
        el('td', { 'data-label': extraColLabel }, renderExtraCell(r)),
        el('td', { 'data-label': 'Harness' },
          el('div', { style: { display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '0.78rem' } },
            el('span', {}, h.family || '—'),
            h.version ? el('span', { class: 'mono muted', style: { fontSize: '0.7rem' } }, h.version) : null)),
        el('td', { 'data-label': 'tok/s · TTFT', class: 'num' },
          el('div', { class: 'suite-cell', style: { alignItems: 'flex-end' } },
            el('span', {}, fmtTokS(sp.tok_s)),
            el('span', { class: 'muted', style: { fontSize: '0.7rem' } }, `TTFT ${fmtTtft(sp.ttft_s)}`),
            decodeFigure(sp),
            rateChip(sp.rate_kind || suite.rate_kind_default || 'agent-run'))),
        el('td', { 'data-label': 'Tokens · Wall', class: 'num' },
          el('div', { class: 'suite-cell', style: { alignItems: 'flex-end' } },
            el('span', {}, sp.tokens_out != null ? `${fmtTokens(sp.tokens_out)} tok` : '—'),
            el('span', { class: 'muted', style: { fontSize: '0.7rem' } }, fmtDuration(sp.wall_s))))));
    }
    tableShell.appendChild(el('table', { class: 'data-table' }, thead, tbody));
    const left = rows.length - limit;
    moreBtn.hidden = left <= 0;
    if (left > 0) moreBtn.textContent = `Show more runs (${Math.min(50, left)} of ${left} remaining)`;
  };
  moreBtn.addEventListener('click', () => { limit += 50; draw(); });
  draw();
}
