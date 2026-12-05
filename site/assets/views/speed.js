// Four-Lane Speed & Engines Center (#speed).
// Strictly separates:
//   Lane 1: Agent-Run throughput (whole-run multi-turn, with TTFT)
//   Lane 2: One-Shot creative throughput (single reply, with TTFT)
//   Lane 3: Two-Turn draft + edit throughput (Test 9, with TTFT)
//   Lane 4: Short-Benchmark & Engine A/B probes (decode, prefill, TTFT, VRAM + failed-load probes)
// Plus full interactive rendering of benchmarks.json: engines[], tuning[] rules, and quality_checks[].

import {
  el, clear, repoLink, rateChip, kindChip, verdictChip,
  colorSeries, fmt, fmtTokS, fmtTtft, shortLabel,
} from '../dom.js';
import { speedLadder, abDumbbell, beforeAfter } from '../charts.js';

export async function renderSpeedView(mount, store, route, { onSelectModel }) {
  clear(mount);
  mount.appendChild(el('div', { class: 'boot-state container' }, el('p', { class: 'kicker' }, 'Loading speed & engine data…')));
  const [, benchmarks] = await Promise.all([store.loadRuns(), store.loadBenchmarks()]);
  clear(mount);

  const runs = store.runs || [];
  const container = el('div', { class: 'container view-band' });

  container.append(
    el('div', { class: 'section-head' },
      el('div', {},
        el('p', { class: 'kicker' }, 'Throughput, Latency & Inference Engines'),
        el('h1', {}, 'Speed & Engines'),
        el('p', { class: 'sub-copy' }, 'Every measurement reports both tok/s and TTFT (— when historically unrecorded). Agent-Run, One-Shot, Two-Turn, and Short-Benchmark rates stay in separate lanes.'))),
    el('div', { class: 'discipline-banner' },
      el('strong', {}, 'Four-Lane Rate Discipline:'),
      el('span', { class: 'lane-pair' }, rateChip('agent-run'), el('span', { class: 'muted' }, 'Multi-turn agent average')),
      el('span', { class: 'lane-pair' }, rateChip('one-shot'), el('span', { class: 'muted' }, 'Single-turn generation')),
      el('span', { class: 'lane-pair' }, rateChip('two-turn'), el('span', { class: 'muted' }, 'Draft + edit (Test 9)')),
      el('span', { class: 'lane-pair' }, rateChip('short-benchmark'), el('span', { class: 'muted' }, 'Controlled engine probe'))));

  // ---------------- Lane 1: Agent-Run Speed Ladder ----------------
  const agentRuns = runs
    .filter((r) => r.speed && r.speed.rate_kind === 'agent-run' && Number.isFinite(r.speed.tok_s) && r.tier !== 'sweep')
    .sort((a, b) => b.speed.tok_s - a.speed.tok_s);

  const agentSuiteOpts = [...new Set(agentRuns.map((r) => r.suite_id))];
  const selAgSuite = el('select', {},
    el('option', { value: 'all' }, 'All agent suites'),
    ...agentSuiteOpts.map((sid) => {
      const s = store.suiteOf(sid);
      return el('option', { value: sid }, s ? `T${s.number} · ${s.short_name}` : sid);
    }));
  const selAgStatus = el('select', {},
    el('option', { value: 'all' }, 'All statuses'),
    el('option', { value: 'pass' }, '✓ Pass only'),
    el('option', { value: 'partial' }, '◐ Partial'),
    el('option', { value: 'fail' }, '✕ Fail'));
  const inpAgQ = el('input', { type: 'search', placeholder: 'Filter model or family…' });
  const agCount = el('output', { class: 'filter-count', 'aria-live': 'polite' });
  const agLadderMount = el('div', { class: 'card' });
  let agLimit = 25;
  const agMore = el('button', { type: 'button', class: 'more-btn', hidden: true });

  const renderAgentLane = () => {
    clear(agLadderMount);
    const q = inpAgQ.value.trim().toLowerCase();
    const list = agentRuns.filter((r) => {
      if (selAgSuite.value !== 'all' && r.suite_id !== selAgSuite.value) return false;
      if (selAgStatus.value !== 'all' && r.status !== selAgStatus.value) return false;
      if (q) {
        const m = store.modelOf(r.model_id);
        if (!`${m.label} ${m.short_label} ${m.family}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
    agCount.textContent = `${list.length} canon agent runs`;
    agLadderMount.appendChild(speedLadder(list, store, { rateKind: 'agent-run', limit: agLimit, onSelectModel }));
    const left = list.length - agLimit;
    agMore.hidden = left <= 0;
    if (left > 0) agMore.textContent = `Show more agent runs (${Math.min(30, left)} of ${left} remaining)`;
  };
  [selAgSuite, selAgStatus].forEach((s) => s.addEventListener('change', () => { agLimit = 25; renderAgentLane(); }));
  inpAgQ.addEventListener('input', () => { agLimit = 25; renderAgentLane(); });
  agMore.addEventListener('click', () => { agLimit += 30; renderAgentLane(); });
  renderAgentLane();

  const agForm = el('form', { class: 'filter-bar' },
    el('label', {}, 'Suite', selAgSuite),
    el('label', {}, 'Status', selAgStatus),
    el('label', { class: 'grow' }, 'Search', inpAgQ),
    agCount);
  agForm.addEventListener('submit', (e) => e.preventDefault());

  container.appendChild(el('section', { class: 'section', style: { borderTop: '0', paddingTop: '8px' } },
    el('div', { class: 'section-head' },
      el('div', {},
        el('div', { style: { marginBottom: '6px' } }, rateChip('agent-run')),
        el('h2', {}, 'Lane 1 · Whole-Run Agent Speed Ladder'),
        el('p', { class: 'sub-copy' }, 'Sustained throughput across multi-turn coding, tool calls, and prompt-cache reuse (log scale).'))),
    agForm, agLadderMount, agMore));

  // ---------------- Lane 2: One-Shot Speed Ladder ----------------
  const oneShotRuns = runs
    .filter((r) => r.speed && r.speed.rate_kind === 'one-shot' && Number.isFinite(r.speed.tok_s) && r.tier !== 'sweep')
    .sort((a, b) => b.speed.tok_s - a.speed.tok_s);
  const osMount = el('div', { class: 'card' });
  let osLimit = 20;
  const osMore = el('button', { type: 'button', class: 'more-btn', hidden: true });
  const renderOneShot = () => {
    clear(osMount);
    osMount.appendChild(speedLadder(oneShotRuns, store, { rateKind: 'one-shot', limit: osLimit, onSelectModel }));
    const left = oneShotRuns.length - osLimit;
    osMore.hidden = left <= 0;
    if (left > 0) osMore.textContent = `Show more one-shot runs (${Math.min(25, left)} of ${left} remaining)`;
  };
  osMore.addEventListener('click', () => { osLimit += 25; renderOneShot(); });
  renderOneShot();

  container.appendChild(el('section', { class: 'section' },
    el('div', { class: 'section-head' },
      el('div', {},
        el('div', { style: { marginBottom: '6px' } }, rateChip('one-shot')),
        el('h2', {}, 'Lane 2 · One-Shot Creative Generation Speed'),
        el('p', { class: 'sub-copy' }, 'Single-turn generation throughput across Tests 5 and 6 (never mixed with agent-run or two-turn rates).'))),
    osMount, osMore));

  // ---------------- Lane 3: Two-Turn Draft + Edit Speed Ladder ----------------
  const twoTurnRuns = runs
    .filter((r) => r.speed && r.speed.rate_kind === 'two-turn' && Number.isFinite(r.speed.tok_s) && r.tier !== 'sweep')
    .sort((a, b) => b.speed.tok_s - a.speed.tok_s);
  const ttMount = el('div', { class: 'card' });
  let ttLimit = 20;
  const ttMore = el('button', { type: 'button', class: 'more-btn', hidden: true });
  const renderTwoTurn = () => {
    clear(ttMount);
    ttMount.appendChild(speedLadder(twoTurnRuns, store, { rateKind: 'two-turn', limit: ttLimit, onSelectModel }));
    const left = twoTurnRuns.length - ttLimit;
    ttMore.hidden = left <= 0;
    if (left > 0) ttMore.textContent = `Show more two-turn runs (${Math.min(25, left)} of ${left} remaining)`;
  };
  ttMore.addEventListener('click', () => { ttLimit += 25; renderTwoTurn(); });
  renderTwoTurn();

  container.appendChild(el('section', { class: 'section', id: 'two-turn' },
    el('div', { class: 'section-head' },
      el('div', {},
        el('div', { style: { marginBottom: '6px' } }, rateChip('two-turn')),
        el('h2', {}, 'Lane 3 · Two-Turn Draft + Edit Speed'),
        el('p', { class: 'sub-copy' }, 'Draft-then-edit throughput on Test 9: each measured run covers a draft reply plus a revision, reported separately from one-shot generation and whole agent runs.'))),
    ttMount, ttMore));

  // ---------------- Lane 4: Short-Benchmark Engine A/B Probes ----------------
  const probes = benchmarks.probes || [];
  const okProbes = probes.filter((p) => p.status === 'ok' && Number.isFinite(p.decode_tok_s));
  const errProbes = probes.filter((p) => p.status !== 'ok' || p.error);
  const engineNames = [...new Set(okProbes.map((p) => p.engine).filter(Boolean))].sort();
  const engPalette = colorSeries(engineNames.length);
  const engineColors = new Map(engineNames.map((e, i) => [e, engPalette[i]]));

  const byModel = new Map();
  for (const p of okProbes) {
    if (!byModel.has(p.model_id)) byModel.set(p.model_id, []);
    byModel.get(p.model_id).push(p);
  }
  const abGroups = [...byModel.entries()].map(([modelId, list]) => {
    const m = store.modelOf(modelId);
    const decs = list.map((x) => x.decode_tok_s);
    const best = Math.max(...decs);
    const worst = Math.min(...decs);
    const gain = list.length >= 2 && worst > 0 && best / worst >= 1.05 ? best / worst : null;
    return { model_id: modelId, label: m.label, short: shortLabel(m, 28), rows: list, best, gain };
  }).sort((a, b) => (b.gain || 0) - (a.gain || 0) || b.best - a.best);

  const maxDecode = Math.max(10, ...okProbes.map((p) => p.decode_tok_s));
  const abLegend = el('ul', { class: 'ab-legend', 'aria-label': 'Engine builds' },
    ...engineNames.map((en) => el('li', {}, el('i', { style: { '--c': engineColors.get(en) } }), en)));

  const abList = el('div', { class: 'card' },
    abLegend,
    ...abGroups.slice(0, 45).map((g) => abDumbbell(g, maxDecode, engineColors, { onSelectModel })));

  const failedDetails = errProbes.length
    ? el('details', { class: 'fold', style: { marginTop: '12px' } },
        el('summary', {}, `Failed-Load & VRAM Fit Probes (${errProbes.length} errors)`),
        el('div', { class: 'table-shell', style: { marginTop: '8px' } },
          el('table', { class: 'data-table' },
            el('thead', {}, el('tr', {},
              el('th', {}, 'Model'),
              el('th', {}, 'Engine / Variant'),
              el('th', {}, 'Status'),
              el('th', {}, 'Error'))),
            el('tbody', {},
              ...errProbes.slice(0, 60).map((p) => {
                const m = store.modelOf(p.model_id);
                const btn = el('button', { type: 'button', class: 'btn-link' }, shortLabel(m, 28));
                btn.addEventListener('click', () => onSelectModel(m.id, btn));
                return el('tr', {},
                  el('td', { 'data-label': 'Model' }, btn),
                  el('td', { 'data-label': 'Engine', class: 'mono' }, `${p.engine || '—'} · ${p.variant || '—'}`),
                  el('td', { 'data-label': 'Status' }, verdictChip('fail', 'Load Fail')),
                  el('td', { 'data-label': 'Error', class: 'muted', style: { fontSize: '0.76rem' } }, p.error || 'Failed to load'));
              })))))
    : null;

  container.appendChild(el('section', { class: 'section', id: 'ab-engines' },
    el('div', { class: 'section-head' },
      el('div', {},
        el('div', { style: { marginBottom: '6px' } }, rateChip('short-benchmark')),
        el('h2', {}, 'Lane 4 · Engine A/B Short-Benchmark Probes'),
        el('p', { class: 'sub-copy' }, 'Same weights across different inference engines and flags. Hover any dot for prefill, TTFT, and VRAM MiB.'))),
    abList, failedDetails));

  // ---------------- Inference Engines Catalog (benchmarks.engines[]) ----------------
  const engines = benchmarks.engines || [];
  const engineCards = el('div', { class: 'engine-grid' },
    ...engines.map((eng) => {
      const ms = eng.multi_session || {};
      const speeds = Array.isArray(eng.speeds) ? eng.speeds : [];
      const versions = Array.isArray(eng.versions) ? eng.versions : [];
      return el('article', { class: 'engine-card' },
        el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' } },
          el('h3', {}, eng.name || eng.id),
          ms.ok != null ? verdictChip(ms.ok ? 'pass' : 'fail', ms.ok ? 'Multi-Session OK' : 'Multi-Session Issue') : null),
        el('p', { class: 'muted', style: { fontSize: '0.84rem' } }, eng.kind || ''),
        eng.good_at ? el('p', { style: { fontSize: '0.83rem' } }, el('strong', { style: { color: 'var(--color-status-pass)' } }, 'Best at: '), eng.good_at) : null,
        eng.watch_out ? el('p', { style: { fontSize: '0.83rem' } }, el('strong', { style: { color: 'var(--color-status-partial)' } }, 'Watch out: '), eng.watch_out) : null,
        ms.note ? el('p', { class: 'muted', style: { fontSize: '0.78rem' } }, `Multi-session: ${ms.note}`) : null,
        speeds.length ? el('details', { class: 'fold', open: speeds.length <= 6 },
          el('summary', {}, `Short-Benchmark Speeds (${speeds.length})`),
          el('div', { class: 'table-shell', style: { marginTop: '6px' } },
            el('table', { class: 'data-table' },
              el('thead', {}, el('tr', {},
                el('th', {}, 'Model / Config'),
                el('th', { class: 'num' }, 'Decode'),
                el('th', { class: 'num' }, 'TTFT'))),
              el('tbody', {},
                ...speeds.slice(0, 10).map((sp) => el('tr', {},
                  el('td', { 'data-label': 'Model / Config' },
                    el('div', {}, el('strong', {}, sp.model || '—'), el('div', { class: 'muted', style: { fontSize: '0.72rem' } }, `${sp.config || ''}${sp.context ? ` · ${sp.context}` : ''}`))),
                  el('td', { 'data-label': 'Decode', class: 'num' }, sp.decode != null ? fmtTokS(sp.decode) : '—'),
                  el('td', { 'data-label': 'TTFT', class: 'num' }, fmtTtft(sp.ttft_s)))))))) : null,
        versions.length ? el('details', { class: 'fold' },
          el('summary', {}, `Tested Versions (${versions.length})`),
          el('ul', { style: { margin: '6px 0 0', paddingLeft: '16px', fontSize: '0.78rem', display: 'grid', gap: '4px' } },
            ...versions.map((v) => el('li', {}, el('strong', { class: 'mono' }, v.version || ''), v.date ? ` (${v.date})` : '', v.note ? ` — ${v.note}` : '')))) : null);
    }));

  container.appendChild(el('section', { class: 'section', id: 'engines-catalog' },
    el('div', { class: 'section-head' },
      el('div', {},
        el('p', { class: 'kicker' }, `Serving Runtimes (${engines.length})`),
        el('h2', {}, 'Inference Engines'))),
    engineCards));

  // ---------------- Tuning Playbook (benchmarks.tuning[]) ----------------
  const tuning = benchmarks.tuning || [];
  const tuningGrid = el('div', { class: 'tuning-grid' },
    ...tuning.map((t, idx) => el('article', { class: 'tuning-card' },
      el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' } },
        el('span', { class: 'kicker' }, `Rule ${String(idx + 1).padStart(2, '0')}`),
        t.doc_url ? repoLink(t.doc_url, 'Docs ↗', { style: { fontSize: '0.76rem' } }) : null),
      el('h3', {}, t.title || ''),
      el('p', { style: { fontSize: '0.86rem', color: 'var(--color-primary)' } }, t.rule || ''),
      ...(Array.isArray(t.metrics) ? t.metrics.map((m) => beforeAfter(m)) : []),
      t.evidence ? el('p', { class: 'muted', style: { fontSize: '0.8rem' } }, el('strong', {}, 'Evidence: '), t.evidence) : null,
      t.caveat ? el('p', { class: 'muted', style: { fontSize: '0.8rem', borderLeft: '2px solid var(--color-status-fail)', paddingLeft: '8px' } }, t.caveat) : null)));

  container.appendChild(el('section', { class: 'section', id: 'tuning-rules' },
    el('div', { class: 'section-head' },
      el('div', {},
        el('p', { class: 'kicker' }, `VRAM, KV & Speculative Decoding (${tuning.length} rules)`),
        el('h2', {}, 'Tuning Playbook'))),
    tuningGrid));

  // ---------------- Quality & Regression Checks (benchmarks.quality_checks[]) ----------------
  const qcs = benchmarks.quality_checks || [];
  const qcGrid = el('div', { class: 'qc-grid' },
    ...qcs.map((q) => el('article', { class: 'qc-card' },
      el('h4', {}, q.name || q.id),
      el('p', { class: 'muted', style: { fontSize: '0.84rem' } }, q.what || ''),
      q.threshold ? el('p', { style: { fontSize: '0.82rem' } }, el('strong', { style: { color: 'var(--color-tertiary)' } }, 'Threshold: '), q.threshold) : null,
      q.example ? el('p', { class: 'mono muted', style: { fontSize: '0.76rem' } }, `Lab check: ${q.example}`) : null)));

  container.appendChild(el('section', { class: 'section', id: 'quality-checks' },
    el('div', { class: 'section-head' },
      el('div', {},
        el('p', { class: 'kicker' }, `Verification Gates (${qcs.length})`),
        el('h2', {}, 'Quantization & Cache Quality Checks'))),
    qcGrid));

  mount.appendChild(container);

  if (route.anchor) {
    requestAnimationFrame(() => {
      const target = document.getElementById(route.anchor);
      if (target) target.scrollIntoView({ behavior: 'auto' });
    });
  }
}
