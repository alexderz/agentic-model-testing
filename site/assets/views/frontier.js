// Interactive Pareto Frontier View (#frontier / #pareto):
// Score vs Memory Footprint, Output Tokens / Task, Time / Task, or Throughput (tok/s).
// Hardware/memory tier quick filters + strict Oh My Pi vs OpenCode harness separation.

import {
  el, svg, clear, familyChip, tierChip, harnessChip, kindChip, rateChip,
  fmt, fmtTokS, fmtTtft, fmtDuration, fmtTokens, fmtMemGb, shortLabel, logScale, logTicks,
} from '../dom.js';
import {
  HARDWARE_FILTERS, buildParetoPoints, computeParetoFrontier,
} from '../store.js';

const X_AXES = [
  { id: 'memory', label: 'Memory Footprint (GB)', dir: 'lower', log: false, unit: 'GB', hint: 'Lower memory, higher score = upper-left Pareto frontier' },
  { id: 'tokens', label: 'Output Tokens / Task', dir: 'lower', log: true, unit: 'tok', hint: 'Fewer output tokens per task at higher score = upper-left Pareto frontier' },
  { id: 'wall', label: 'Time / Task (wall)', dir: 'lower', log: true, unit: 's', hint: 'Faster wall-clock completion at higher score = upper-left Pareto frontier' },
  { id: 'speed', label: 'Throughput (tok/s)', dir: 'higher', log: true, unit: 'tok/s', hint: 'Higher throughput and higher score = upper-right Pareto frontier' },
];

const HARNESS_OPTIONS = [
  { id: 'split', label: 'Split by Harness' },
  { id: 'omp', label: 'Oh My Pi (omp)' },
  { id: 'opencode', label: 'OpenCode (legacy)' },
];

const TIER_GUIDES_GB = [
  { gb: 16, label: '16 GB' },
  { gb: 24, label: '24 GB' },
  { gb: 32, label: '32 GB' },
  { gb: 56, label: '56 GB Dual' },
];

function getXVal(pt, xAxis) {
  if (xAxis === 'memory') return pt.memoryGb;
  if (xAxis === 'tokens') return pt.medianTokensOut;
  if (xAxis === 'wall') return pt.medianWallS;
  if (xAxis === 'speed') return pt.medianTokS;
  return null;
}

function fmtXVal(v, xAxis) {
  if (!Number.isFinite(v)) return '—';
  if (xAxis === 'memory') return `${v >= 100 ? Math.round(v) : v.toFixed(0)} GB`;
  if (xAxis === 'tokens') return fmtTokens(v);
  if (xAxis === 'wall') return fmtDuration(v);
  return `${fmt(v, 0)} tok/s`;
}

export async function renderFrontierView(mount, store, route, { onSelectModel }) {
  clear(mount);
  mount.appendChild(el('div', { class: 'boot-state container' }, el('p', { class: 'kicker' }, 'Loading Pareto frontier dataset…')));
  await store.loadRuns();
  clear(mount);

  const suites = store.suites().filter((s) => ['t1', 't2', 't2t', 't3', 't4', 't5', 't6', 't7', 't8', 't9'].includes(s.id));
  const engines = [...new Set(Object.values(store.models).map((m) => m.engine_family).filter(Boolean))].sort();
  const families = [...new Set(Object.values(store.models).map((m) => m.family).filter(Boolean))].sort();

  const state = {
    hardware: 'all-local',
    harness: 'split',
    scope: 'agentic',
    xAxis: 'memory',
    minSuites: 3,
    engine: 'all',
    family: 'all',
    uncensored: 'all',
    vision: 'all',
    q: '',
    sort: 'score',
    dir: 'desc',
    selectedKey: null,
    tableLimit: 100,
  };

  const container = el('div', { class: 'container view-band' });
  container.appendChild(el('div', { class: 'section-head' },
    el('div', {},
      el('p', { class: 'kicker' }, 'Pareto Efficiency Frontier · Hardware & Token Trade-offs'),
      el('h1', {}, 'Pareto Frontier'),
      el('p', { class: 'sub-copy' }, 'Compare model score against memory footprint, output tokens per task, wall-clock time per task, or throughput. Oh My Pi (omp) and historical OpenCode runs stay strictly separate — never pooled.'))));

  // Quick Hardware / Memory Tier pills
  const hwBar = el('div', { class: 'pill-bar frontier-pills', role: 'group', 'aria-label': 'Filter by hardware memory tier' });
  const harnessBar = el('div', { class: 'pill-bar frontier-pills', role: 'group', 'aria-label': 'Filter by agent harness' });
  const controlsWrap = el('div', { class: 'frontier-strips' },
    el('div', { class: 'strip-block' },
      el('span', { class: 'strip-lbl' }, 'Hardware / Memory Tier'),
      hwBar),
    el('div', { class: 'strip-block' },
      el('span', { class: 'strip-lbl' }, 'Agent Harness (Never Pooled)'),
      harnessBar));

  // Secondary filter bar
  const selScope = el('select', {},
    el('option', { value: 'agentic' }, 'Agentic Composite (T1–T4, T7–T8)'),
    el('option', { value: 'creative' }, 'One-Shot & Story (T5, T6, T9)'),
    ...suites.map((s) => el('option', { value: s.id }, `T${s.number} · ${s.short_name}`)));
  const selX = el('select', {}, ...X_AXES.map((a) => el('option', { value: a.id }, a.label)));
  const selMinS = el('select', {},
    el('option', { value: '3' }, '≥ 3 suites graded'),
    el('option', { value: '1' }, '≥ 1 suite graded'),
    el('option', { value: '5' }, '≥ 5 suites graded'));
  const selEng = el('select', {},
    el('option', { value: 'all' }, 'All engines'),
    ...engines.map((e) => el('option', { value: e }, e)));
  const selFam = el('select', {},
    el('option', { value: 'all' }, 'All families'),
    ...families.map((f) => el('option', { value: f }, f)));
  const selUnc = el('select', {},
    el('option', { value: 'all' }, 'All safety'),
    el('option', { value: 'yes' }, 'Uncensored only'),
    el('option', { value: 'no' }, 'Stock / standard'));
  const selVis = el('select', {},
    el('option', { value: 'all' }, 'All vision'),
    el('option', { value: 'yes' }, 'Vision supported'),
    el('option', { value: 'no' }, 'Text-only'));
  const inpQ = el('input', { type: 'search', placeholder: 'Model, quant, engine…' });
  const countOut = el('output', { class: 'filter-count', 'aria-live': 'polite' });

  const minSLabel = el('label', {}, 'Coverage', selMinS);
  const filterBar = el('form', { class: 'filter-bar', 'aria-label': 'Configure Pareto chart' },
    el('label', {}, 'Score (Y-axis)', selScope),
    el('label', {}, 'Metric (X-axis)', selX),
    minSLabel,
    el('label', {}, 'Engine', selEng),
    el('label', {}, 'Family', selFam),
    el('label', {}, 'Safety', selUnc),
    el('label', {}, 'Vision', selVis),
    el('label', { class: 'grow' }, 'Search', inpQ),
    countOut);
  filterBar.addEventListener('submit', (e) => e.preventDefault());

  const chartCard = el('section', { class: 'card frontier-stage' });
  const winnersWrap = el('section', { class: 'section', style: { paddingTop: '24px' } });
  const tableWrap = el('section', { class: 'section', style: { paddingTop: '24px' } });

  container.append(controlsWrap, filterBar, chartCard, winnersWrap, tableWrap);
  mount.appendChild(container);

  // Build Hardware & Harness pill strips once and update active state in place (preserves keyboard focus!).
  const hwButtons = new Map();
  for (const h of HARDWARE_FILTERS) {
    const b = el('button', {
      type: 'button',
      class: 'pill',
      'aria-pressed': 'false',
      title: h.desc,
    }, h.label);
    b.addEventListener('click', () => {
      state.hardware = h.id;
      if (h.id === 'hosted' && state.xAxis === 'memory') {
        state.xAxis = 'tokens';
        selX.value = 'tokens';
      }
      renderAll();
    });
    hwButtons.set(h.id, b);
    hwBar.appendChild(b);
  }

  const harnessButtons = new Map();
  for (const h of HARNESS_OPTIONS) {
    const b = el('button', {
      type: 'button',
      class: 'pill',
      'aria-pressed': 'false',
    }, h.label);
    b.addEventListener('click', () => { state.harness = h.id; renderAll(); });
    harnessButtons.set(h.id, b);
    harnessBar.appendChild(b);
  }
  const nonAgenticBadge = el('span', { class: 'chip cat-oneshot', hidden: true }, 'Direct HTTP (non-agentic suite)');
  harnessBar.appendChild(nonAgenticBadge);

  function syncPills() {
    for (const [id, b] of hwButtons.entries()) {
      const on = state.hardware === id;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const nonAgentic = state.scope === 'creative' || ['t5', 't6', 't9'].includes(state.scope);
    nonAgenticBadge.hidden = !nonAgentic;
    for (const [id, b] of harnessButtons.entries()) {
      b.hidden = nonAgentic;
      const on = state.harness === id;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  function renderInspector(box, pt) {
    clear(box);
    if (!pt) {
      box.appendChild(el('p', { class: 'muted', style: { fontSize: '0.84rem' } },
        'Hover, focus, or tap any plotted point to inspect its score, memory footprint, output tokens per task, time per task, and speed.'));
      return;
    }
    const m = pt.model;
    const openBtn = el('button', { type: 'button', class: 'btn btn-sm btn-primary' }, 'Open Model Drawer →');
    openBtn.addEventListener('click', () => onSelectModel(m.id, openBtn));
    box.append(
      el('div', { class: 'inspector-top' },
        el('div', { class: 'inspector-id' },
          el('strong', {}, shortLabel(m, 44)),
          el('div', { class: 'inspector-chips' },
            pt.isFrontier
              ? el('span', { class: 'chip chip-frontier' }, '★ Pareto Frontier')
              : el('span', { class: 'chip v-unknown' }, '• Dominated'),
            familyChip(m.family, store.familyColor(m.family)),
            tierChip(pt.memoryTier, true),
            harnessChip(pt.harness),
            m.uncensored ? kindChip('uncensored', 'cat-unc') : null)),
        openBtn),
      el('dl', { class: 'inspector-stats' },
        statCell('Score', `${fmt(pt.scorePct, 1)}%`, `${pt.suitesGraded} ${pt.suitesGraded === 1 ? 'suite' : 'suites'} · ${pt.passes}/${pt.runsCount} pass`),
        statCell('Memory', fmtMemGb(pt.memoryGb), pt.memorySource === 'measured-vram' ? 'measured VRAM' : pt.memorySource === 'estimated' ? 'est. weights + KV' : pt.memoryTier === 'hosted' ? 'Hosted API' : 'unrecorded'),
        statCell('Output Tokens / Task', fmtTokens(pt.medianTokensOut), pt.tokensSamples ? `median (${pt.tokensSamples} completed)` : 'not recorded'),
        statCell('Time / Task', fmtDuration(pt.medianWallS), pt.wallSamples ? `median wall (${pt.wallSamples} completed)` : 'not recorded'),
        statCell('Speed · TTFT', pt.rateKind === 'mixed' ? 'Mixed lanes' : (pt.medianTokS != null ? `${fmtTokS(pt.medianTokS)} · ${fmtTtft(pt.medianTtftS)}` : `— · ${fmtTtft(pt.medianTtftS)}`), pt.rateKind === 'mixed' ? 'pick T5/T6 or T9' : (pt.rateKind || 'unrecorded'))));
  }

  function statCell(k, v, sub) {
    return el('div', { class: 'ins-cell' },
      el('dt', {}, k),
      el('dd', { class: 'mono' }, v),
      el('span', { class: 'muted', style: { fontSize: '0.7rem' } }, sub));
  }

  function renderScatter(points, frontier, hostedRefs, axisDef) {
    clear(chartCard);
    const plotted = points.filter((p) => Number.isFinite(getXVal(p, state.xAxis)));
    const omitted = points.length - plotted.length;

    chartCard.appendChild(el('div', { class: 'frontier-chart-head' },
      el('div', {},
        el('h2', { style: { fontSize: '1.1rem' } }, `Score (%) vs ${axisDef.label}`),
        el('p', { class: 'muted', style: { fontSize: '0.8rem', marginTop: '2px' } }, axisDef.hint)),
      el('div', { class: 'frontier-legend', 'aria-label': 'Chart key' },
        el('span', { class: 'chip chip-frontier' }, '★ Pareto Frontier'),
        el('span', { class: 'chip cat-agentic' }, '○ Oh My Pi ring'),
        el('span', { class: 'chip cat-unc' }, '◌ Uncensored dashed'))));

    const inspector = el('div', { class: 'frontier-inspector', 'aria-live': 'polite' });

    if (!plotted.length) {
      chartCard.append(
        el('p', { class: 'empty', style: { padding: '24px 12px' } },
          state.hardware === 'hosted' && state.xAxis === 'memory'
            ? 'Hosted API models have no local memory footprint. Switch the X-axis to Output Tokens / Task, Time / Task, or Throughput.'
            : 'No matching setups have data for this X-axis and filter combination. Try lowering Coverage to ≥ 1 suite or broadening the hardware filter.'),
        inspector);
      renderInspector(inspector, null);
      return;
    }

    const W = 920;
    const H = 444;
    const padL = 56;
    const padR = 26;
    const padT = 38;
    const padB = 48;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const xs = plotted.map((p) => getXVal(p, state.xAxis));
    const maxDataX = Math.max(...xs);
    // Use log scale for wide memory spans (>40 GB, e.g. All local 4..128 GB) so <=16/24/32 GB don't cram left;
    // keep linear scale when zoomed into a single card tier (<=32 GB).
    const useLogX = axisDef.log || (state.xAxis === 'memory' && maxDataX > 40);
    let xPos, xTickVals;
    if (useLogX) {
      const sc = logScale(xs, 1.18);
      xPos = (v) => padL + sc.pos(v) * plotW;
      xTickVals = state.xAxis === 'memory'
        ? [4, 8, 12, 16, 24, 32, 56, 96, 128].filter((v) => v >= sc.lo * 0.9 && v <= sc.hi * 1.05)
        : logTicks(sc);
      if (xTickVals.length < 2) xTickVals = [Math.min(...xs), Math.max(...xs)];
    } else {
      const minX = 0;
      const rawMax = Math.max(maxDataX, 16);
      const maxX = rawMax <= 18 ? 18 : rawMax <= 26 ? 26 : rawMax <= 36 ? 36 : Math.ceil(rawMax / 10) * 10 + 4;
      xPos = (v) => padL + (Math.max(minX, Math.min(maxX, v)) / (maxX - minX || 1)) * plotW;
      const step = maxX <= 26 ? 4 : 8;
      xTickVals = [];
      for (let t = 0; t <= maxX; t += step) xTickVals.push(t);
    }

    const yPos = (pct) => padT + (1 - Math.max(0, Math.min(100, pct)) / 100) * plotH;
    const root = svg('svg', {
      class: 'frontier-svg',
      viewBox: `0 0 ${W} ${H}`,
      role: 'group',
      'aria-label': `Pareto scatter plot of score percentage versus ${axisDef.label} across ${plotted.length} setups, with ${frontier.length} Pareto frontier winners`,
    });

    // Recessed plot frame
    root.appendChild(svg('rect', { x: padL, y: padT, width: plotW, height: plotH, rx: 6, class: 'pf-bg' }));

    // Horizontal Y gridlines (0, 25, 50, 75, 100%)
    for (const yv of [0, 25, 50, 75, 100]) {
      const yy = yPos(yv);
      root.appendChild(svg('line', { x1: padL, x2: padL + plotW, y1: yy, y2: yy, class: 'pf-grid' }));
      root.appendChild(svg('text', { x: padL - 8, y: yy + 4, class: 'pf-tick', 'text-anchor': 'end' }, `${yv}%`));
    }

    // Vertical X gridlines & labels
    for (const tv of xTickVals) {
      const xx = xPos(tv);
      if (xx < padL - 2 || xx > padL + plotW + 2) continue;
      root.appendChild(svg('line', { x1: xx, x2: xx, y1: padT, y2: padT + plotH, class: 'pf-grid' }));
      root.appendChild(svg('text', { x: xx, y: padT + plotH + 18, class: 'pf-tick', 'text-anchor': 'middle' }, fmtXVal(tv, state.xAxis)));
    }

    // Hardware memory tier vertical guides — labels sit in the top header strip ABOVE 100% so they never collide with dots!
    if (state.xAxis === 'memory') {
      let lastLblX = -999;
      for (const g of TIER_GUIDES_GB) {
        if (g.gb > maxDataX * 1.15) continue;
        const xx = xPos(g.gb);
        if (xx <= padL + 8 || xx >= padL + plotW - 8) continue;
        root.appendChild(svg('line', { x1: xx, x2: xx, y1: padT, y2: padT + plotH, class: 'pf-tier-guide' }));
        if (xx - lastLblX >= 48) {
          root.appendChild(svg('text', { x: xx, y: padT - 10, class: 'pf-tier-lbl', 'text-anchor': 'middle' }, g.label));
          lastLblX = xx;
        }
      }
    }

    // Hosted API horizontal reference lines on Memory X-axis (strictly off the GB scale!)
    if (state.xAxis === 'memory' && hostedRefs.length && state.hardware !== 'hosted') {
      const bestHosted = hostedRefs.slice().sort((a, b) => b.scorePct - a.scorePct).slice(0, 2);
      bestHosted.forEach((hr, idx) => {
        const yy = yPos(hr.scorePct);
        root.appendChild(svg('line', { x1: padL, x2: padL + plotW, y1: yy, y2: yy, class: 'pf-hosted-ref' }));
        root.appendChild(svg('text', {
          x: padL + plotW - 8,
          y: Math.min(padT + plotH - 8, Math.max(padT + 14, yy + 14 + idx * 14)),
          class: 'pf-hosted-lbl',
          'text-anchor': 'end',
        }, `Hosted ref: ${shortLabel(hr.model, 24)} (${hr.harness}) · ${fmt(hr.scorePct, 1)}%`));
      });
    }

    // Axis titles
    root.appendChild(svg('text', { x: padL + plotW / 2, y: H - 8, class: 'pf-axis-title', 'text-anchor': 'middle' }, `${axisDef.label}${useLogX ? ' (log scale)' : ''}`));
    root.appendChild(svg('text', {
      x: 15,
      y: padT + plotH / 2,
      class: 'pf-axis-title',
      'text-anchor': 'middle',
      transform: `rotate(-90 15 ${padT + plotH / 2})`,
    }, 'Score (%)'));

    // Highlighted Pareto frontier polyline
    if (frontier.length >= 2) {
      const d = frontier.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(getXVal(p, state.xAxis)).toFixed(1)} ${yPos(p.scorePct).toFixed(1)}`).join(' ');
      root.appendChild(svg('path', { d, class: 'pf-curve-glow' }));
      root.appendChild(svg('path', { d, class: 'pf-curve' }));
    }

    // Draw dominated dots first, then frontier stars on top (with simple vertical label de-collision)
    const drawOrder = plotted.slice().sort((a, b) => Number(a.isFrontier) - Number(b.isFrontier));
    const defaultFocus = frontier[frontier.length - 1] || plotted[0];
    let currentPt = plotted.find((p) => p.key === state.selectedKey) || defaultFocus;
    const placedLabels = [];

    for (const pt of drawOrder) {
      const cx = xPos(getXVal(pt, state.xAxis));
      const cy = yPos(pt.scorePct);
      const col = store.familyColor(pt.model.family);
      const r = pt.isFrontier ? 7.5 : 5;
      const g = svg('g', {
        class: `pf-pt${pt.isFrontier ? ' is-frontier' : ''}${pt.key === currentPt.key ? ' is-active' : ''}`,
        tabindex: 0,
        role: 'button',
        'aria-label': `${shortLabel(pt.model, 32)} (${pt.harness}): ${fmt(pt.scorePct, 1)}% score, ${fmtXVal(getXVal(pt, state.xAxis), state.xAxis)}${pt.isFrontier ? ', Pareto frontier winner' : ''}`,
      });
      g.appendChild(svg('title', {}, `${pt.model.label} · ${pt.harness} · ${fmt(pt.scorePct, 1)}% · Mem ${fmtMemGb(pt.memoryGb)} · Tok ${fmtTokens(pt.medianTokensOut)} · Wall ${fmtDuration(pt.medianWallS)}`));
      if (pt.isFrontier) {
        g.appendChild(svg('circle', { cx, cy, r: r + 4.5, class: 'pf-halo' }));
      }
      if (pt.model.uncensored) {
        g.appendChild(svg('circle', { cx, cy, r: r + 2.5, class: 'pf-unc-ring' }));
      }
      if (pt.harness === 'Oh My Pi' && !state.isNonAgenticScope) {
        g.appendChild(svg('circle', { cx, cy, r: r + 1.5, class: 'pf-omp-ring' }));
      }
      g.appendChild(svg('circle', { cx, cy, r, class: 'pf-dot', style: { '--c': col } }));
      if (pt.isFrontier) {
        const labelX = cx + 12 > padL + plotW - 155 ? cx - 12 : cx + 12;
        const anchor = labelX < cx ? 'end' : 'start';
        let labelY = Math.max(padT + 16, cy + 4);
        for (let tries = 0; tries < 6; tries++) {
          const hit = placedLabels.some((b) => Math.abs(b.x - labelX) < 165 && Math.abs(b.y - labelY) < 15);
          if (!hit) break;
          labelY = Math.min(padT + plotH - 10, labelY + 16);
        }
        placedLabels.push({ x: labelX, y: labelY });
        g.appendChild(svg('text', { x: labelX, y: labelY, class: 'pf-win-lbl', 'text-anchor': anchor },
          `★ ${shortLabel(pt.model, 22)}`));
      }

      const activate = () => {
        if (state.selectedKey === pt.key && currentPt.key === pt.key) return;
        state.selectedKey = pt.key;
        currentPt = pt;
        for (const n of root.querySelectorAll('.pf-pt.is-active')) n.classList.remove('is-active');
        g.classList.add('is-active');
        renderInspector(inspector, pt);
      };
      g.addEventListener('pointerenter', activate);
      g.addEventListener('focus', activate);
      g.addEventListener('click', () => {
        activate();
        if (window.innerWidth >= 640) onSelectModel(pt.model_id, g);
      });
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectModel(pt.model_id, g); }
      });
      root.appendChild(g);
    }

    const svgWrap = el('div', { class: 'frontier-svg-wrap' }, root);
    const notes = [];
    if (omitted > 0) {
      notes.push(`${omitted} matching ${omitted === 1 ? 'setup lacks' : 'setups lack'} a single-lane ${axisDef.label} value (omitted from scatter, shown as — in the table below).`);
    }
    if (state.xAxis === 'memory') {
      notes.push('Memory shows measured single-GPU VRAM where probed, otherwise estimated weights + KV in base-2 GB; host-offloaded MoE models reflect total weights + KV across VRAM and host RAM. Tier badges indicate hardware class.');
    } else if (state.xAxis === 'tokens' || state.xAxis === 'wall') {
      notes.push('Medians exclude wall-clock-capped and harness-aborted runs so timeouts never distort task budgets.');
    } else if (state.xAxis === 'speed' && state.scope === 'creative') {
      notes.push('One-Shot (T5/T6) and Two-Turn (T9) speeds are never pooled: setups spanning both lanes are omitted here — pick T5, T6, or T9 individually for single-lane throughput.');
    }

    chartCard.append(
      svgWrap,
      inspector,
      notes.length ? el('p', { class: 'muted', style: { fontSize: '0.76rem', marginTop: '10px' } }, notes.join(' ')) : null);
    renderInspector(inspector, currentPt);
  }

  function renderWinners(frontier, axisDef) {
    clear(winnersWrap);
    winnersWrap.appendChild(el('div', { class: 'section-head' },
      el('div', {},
        el('p', { class: 'kicker' }, `Non-Dominated Winners (${frontier.length})`),
        el('h2', {}, `Pareto Frontier for Current Filter · ${axisDef.label}`))));

    if (!frontier.length) {
      winnersWrap.appendChild(el('p', { class: 'empty' }, 'No frontier winners in this slice.'));
      return;
    }
    const grid = el('div', { class: 'driver-grid' });
    for (const pt of frontier) {
      const m = pt.model;
      const col = store.familyColor(m.family);
      const btn = el('button', { type: 'button', class: 'btn-link', style: { fontSize: '0.96rem' } }, shortLabel(m, 34));
      btn.addEventListener('click', () => onSelectModel(m.id, btn));
      grid.appendChild(el('article', { class: 'driver-card frontier-win-card', style: { '--c': col } },
        el('div', { class: 'driver-slot' },
          el('span', { class: 'chip chip-frontier' }, '★ Frontier'),
          el('span', { class: 'mono', style: { color: 'var(--color-primary)', fontWeight: '700' } }, `${fmt(pt.scorePct, 1)}%`)),
        btn,
        el('div', { class: 'driver-specs' },
          familyChip(m.family, col),
          tierChip(pt.memoryTier, true),
          harnessChip(pt.harness),
          m.uncensored ? kindChip('uncensored', 'cat-unc') : null),
        el('div', { class: 'mono muted', style: { fontSize: '0.76rem', display: 'flex', flexWrap: 'wrap', gap: '4px 10px' } },
          el('span', {}, `Mem ${fmtMemGb(pt.memoryGb)}`),
          el('span', {}, `Tok ${fmtTokens(pt.medianTokensOut)}`),
          el('span', {}, `Wall ${fmtDuration(pt.medianWallS)}`),
          el('span', {}, `${fmtTokS(pt.medianTokS)} · TTFT ${fmtTtft(pt.medianTtftS)}`)),
        el('span', { class: 'muted', style: { fontSize: '0.72rem' } },
          `${pt.suitesGraded} suites graded · ${[m.quant, m.engine].filter(Boolean).join(' · ') || m.id}`)));
    }
    winnersWrap.appendChild(grid);
  }

  function renderTable(points, restoreSortKey = null) {
    clear(tableWrap);
    const sorted = points.slice().sort((a, b) => {
      const mul = state.dir === 'asc' ? 1 : -1;
      const numCmp = (av, bv) => {
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        return mul * (av - bv);
      };
      if (state.sort === 'name') return mul * shortLabel(a.model).localeCompare(shortLabel(b.model));
      if (state.sort === 'memory') return numCmp(a.memoryGb, b.memoryGb);
      if (state.sort === 'tokens') return numCmp(a.medianTokensOut, b.medianTokensOut);
      if (state.sort === 'wall') return numCmp(a.medianWallS, b.medianWallS);
      if (state.sort === 'speed') return numCmp(a.medianTokS, b.medianTokS);
      if (state.sort === 'suites') return mul * (a.suitesGraded - b.suitesGraded);
      if (a.scorePct !== b.scorePct) return mul * (a.scorePct - b.scorePct);
      return (a.memoryGb ?? 9999) - (b.memoryGb ?? 9999);
    });

    const sortTh = (label, key, cls = '') => {
      const active = state.sort === key;
      const b = el('button', { type: 'button', class: 'sort-btn', 'data-sort-key': key }, label, active ? (state.dir === 'asc' ? ' ▲' : ' ▼') : '');
      b.addEventListener('click', () => {
        if (state.sort === key) state.dir = state.dir === 'desc' ? 'asc' : 'desc';
        else { state.sort = key; state.dir = ['memory', 'tokens', 'wall', 'name'].includes(key) ? 'asc' : 'desc'; }
        renderTable(points, key);
      });
      return el('th', { class: cls, 'aria-sort': active ? (state.dir === 'asc' ? 'ascending' : 'descending') : 'none' }, b);
    };

    const shell = el('div', { class: 'table-shell tall' });
    const shown = sorted.slice(0, state.tableLimit);
    if (!shown.length) {
      shell.appendChild(el('p', { class: 'empty', style: { padding: '16px' } }, 'No setups match these filters.'));
    } else {
      const tbody = el('tbody', {});
      for (const pt of shown) {
        const m = pt.model;
        const btn = el('button', { type: 'button', class: 'btn-link', style: { fontSize: '0.86rem' } }, shortLabel(m, 30));
        btn.addEventListener('click', () => onSelectModel(m.id, btn));
        tbody.appendChild(el('tr', { class: pt.isFrontier ? 'frontier-row' : '' },
          el('th', { class: 'sticky-col', scope: 'row' },
            el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
              btn,
              el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center' } },
                pt.isFrontier ? el('span', { class: 'chip chip-frontier' }, '★ Frontier') : null,
                familyChip(m.family, store.familyColor(m.family)),
                m.uncensored ? kindChip('uncensored', 'cat-unc') : null),
              el('span', { class: 'muted', style: { fontSize: '0.72rem' } }, [m.quant, m.engine].filter(Boolean).join(' · ') || '—'))),
          el('td', { 'data-label': 'Tier' }, tierChip(pt.memoryTier, true)),
          el('td', { 'data-label': 'Harness' }, harnessChip(pt.harness)),
          el('td', { 'data-label': 'Score', class: 'num' },
            el('div', { class: 'suite-cell', style: { alignItems: 'flex-end' } },
              el('strong', {}, `${fmt(pt.scorePct, 1)}%`),
              el('span', { class: 'muted', style: { fontSize: '0.7rem' } }, `${pt.suitesGraded}s · ${pt.passes}/${pt.runsCount}✓`))),
          el('td', { 'data-label': 'Memory (GB)', class: 'num' },
            el('div', { class: 'suite-cell', style: { alignItems: 'flex-end' } },
              el('span', {}, fmtMemGb(pt.memoryGb)),
              pt.memorySource ? el('span', { class: 'muted', style: { fontSize: '0.68rem' } }, pt.memorySource === 'measured-vram' ? 'VRAM' : 'est.') : null)),
          el('td', { 'data-label': 'Tokens / Task', class: 'num' }, fmtTokens(pt.medianTokensOut)),
          el('td', { 'data-label': 'Time / Task', class: 'num' }, fmtDuration(pt.medianWallS)),
          el('td', { 'data-label': 'Speed · TTFT', class: 'num' },
            pt.rateKind === 'mixed'
              ? el('span', { class: 'muted', style: { fontSize: '0.72rem' } }, 'Mixed lanes')
              : el('div', { class: 'suite-cell', style: { alignItems: 'flex-end' } },
                  el('span', {}, fmtTokS(pt.medianTokS)),
                  el('span', { class: 'muted', style: { fontSize: '0.7rem' } }, `TTFT ${fmtTtft(pt.medianTtftS)}`),
                  pt.rateKind ? rateChip(pt.rateKind) : null))));
      }
      shell.appendChild(el('table', { class: 'data-table' },
        el('thead', {}, el('tr', {},
          sortTh('Model & Setup', 'name', 'sticky-col'),
          el('th', {}, 'Tier'),
          el('th', {}, 'Harness'),
          sortTh('Score', 'score', 'num'),
          sortTh('Memory', 'memory', 'num'),
          sortTh('Tokens / Task', 'tokens', 'num'),
          sortTh('Time / Task', 'wall', 'num'),
          sortTh('Speed · TTFT', 'speed', 'num'))),
        tbody));
    }

    const left = sorted.length - shown.length;
    const moreBtn = left > 0
      ? el('button', { type: 'button', class: 'more-btn' }, `Show more setups (${Math.min(100, left)} of ${left} remaining)`)
      : null;
    if (moreBtn) {
      moreBtn.addEventListener('click', () => { state.tableLimit += 100; renderTable(points); });
    }

    tableWrap.append(
      el('div', { class: 'section-head' },
        el('div', {},
          el('p', { class: 'kicker' }, `Full Filtered Comparison (showing ${shown.length} of ${sorted.length} setups)`),
          el('h2', {}, 'Score, Memory, Output Tokens & Time per Task'))),
      shell,
      moreBtn);

    if (restoreSortKey) {
      const targetBtn = tableWrap.querySelector(`button.sort-btn[data-sort-key="${restoreSortKey}"]`);
      if (targetBtn) targetBtn.focus();
    }
  }

  function renderAll() {
    state.tableLimit = 100;
    syncPills();
    const isComposite = state.scope === 'agentic' || state.scope === 'creative';
    minSLabel.hidden = !isComposite;
    const axisDef = X_AXES.find((a) => a.id === state.xAxis) || X_AXES[0];

    const res = buildParetoPoints(store, {
      scope: state.scope,
      hardware: state.hardware,
      harness: state.harness,
      engine: state.engine,
      family: state.family,
      uncensored: state.uncensored,
      vision: state.vision,
      minSuites: state.minSuites,
      q: state.q,
    });
    state.isNonAgenticScope = res.isNonAgenticScope;

    const frontier = computeParetoFrontier(
      res.points,
      (p) => getXVal(p, state.xAxis),
      (p) => p.scorePct,
      axisDef.dir,
    );
    const frontierSet = new Set(frontier.map((p) => p.key));
    for (const p of res.points) p.isFrontier = frontierSet.has(p.key);

    countOut.textContent = `${res.points.length} setups · ${frontier.length} frontier`;
    renderScatter(res.points, frontier, res.hostedRefs, axisDef);
    renderWinners(frontier, axisDef);
    renderTable(res.points);
  }

  selScope.addEventListener('change', () => { state.scope = selScope.value; renderAll(); });
  selX.addEventListener('change', () => { state.xAxis = selX.value; renderAll(); });
  selMinS.addEventListener('change', () => { state.minSuites = Number(selMinS.value) || 1; renderAll(); });
  selEng.addEventListener('change', () => { state.engine = selEng.value; renderAll(); });
  selFam.addEventListener('change', () => { state.family = selFam.value; renderAll(); });
  selUnc.addEventListener('change', () => { state.uncensored = selUnc.value; renderAll(); });
  selVis.addEventListener('change', () => { state.vision = selVis.value; renderAll(); });
  inpQ.addEventListener('input', () => { state.q = inpQ.value; renderAll(); });

  renderAll();
}
