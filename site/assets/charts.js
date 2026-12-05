// Peacock Obsidian SVG & HTML data visualizations (zero unsafe DOM sinks).
import {
  el, svg, verdictChip, rateChip, fmt, fmtTokS, fmtTtft, fmtDuration,
  logScale, logTicks, shortLabel, OTHER_COLOR, VERDICT_META, decodeFigure,
} from './dom.js';

function arcPath(cx, cy, r0, r1, a0, a1) {
  const pt = (r, a) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${pt(r0, a0)} L ${pt(r1, a0)} A ${r1} ${r1} 0 ${large} 1 ${pt(r1, a1)} L ${pt(r0, a1)} A ${r0} ${r0} 0 ${large} 0 ${pt(r0, a0)} Z`;
}

// 5-petal rubric diagram (A-E) with total in center.
export function petalScore(score, axes = null, size = 56) {
  const rubric = (score && score.rubric && typeof score.rubric === 'object') ? score.rubric : {};
  const list = Array.isArray(axes) && axes.length
    ? axes.map((a) => ({ key: a.key, label: a.label || a.key, max: a.max || 2, value: rubric[a.key] ?? null }))
    : Object.entries(rubric).map(([k, v]) => ({ key: k, label: k, max: 2, value: v }));
  const n = list.length || 5;
  const cx = 32, cy = 32, R = 26, r0 = 12, gap = 0.08;
  const total = score && score.value != null ? fmt(score.value) : '—';
  const max = score && score.max != null ? fmt(score.max) : '10';
  const root = svg('svg', {
    class: 'petals',
    viewBox: '0 0 64 64',
    width: size,
    height: size,
    role: 'img',
    'aria-label': `Score ${total} of ${max}${list.length ? ': ' + list.map((p) => `${p.label} ${fmt(p.value)}`).join(', ') : ''}`,
  });
  for (let i = 0; i < n; i++) {
    const p = list[i];
    const a0 = (i / n) * Math.PI * 2 - Math.PI / 2 + gap;
    const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2 - gap;
    root.appendChild(svg('path', { d: arcPath(cx, cy, r0, R, a0, a1), class: 'petal-bg' }));
    if (p && p.value != null && p.max > 0) {
      const frac = Math.max(0, Math.min(1, p.value / p.max));
      if (frac > 0) {
        const rr = r0 + (R - r0) * frac;
        root.appendChild(svg('path', { d: arcPath(cx, cy, r0, rr, a0, a1), class: `petal ${frac >= 1 ? 'lvl-2' : 'lvl-1'}` }));
      }
    }
  }
  root.appendChild(svg('text', { x: cx, y: cy + 4.5, class: 'petal-total', 'text-anchor': 'middle' }, total));
  return root;
}

// One-Shot -> Agent paired uplift dumbbell.
export function pairDumbbell(pair, store, { width = 560, onSelectModel } = {}) {
  const rows = (pair.rows || []).slice().sort((a, b) => ((b.agent_score ?? -1) - (a.agent_score ?? -1)));
  const maxScore = pair.max_score || 10;
  const W = Math.max(320, width);
  const left = Math.min(205, Math.max(115, Math.round(W * 0.36)));
  const right = 74;
  const rowH = 24;
  const top = 28;
  const bottom = 24;
  const H = top + (rows.length + 1) * rowH + bottom;
  const x = (v) => left + (Math.max(0, Math.min(maxScore, v)) / maxScore) * (W - left - right);

  const root = svg('svg', {
    class: 'pairs',
    viewBox: `0 0 ${W} ${H}`,
    width: W,
    height: H,
    role: 'img',
    'aria-label': `${pair.base_set} one-shot vs ${pair.agent_set} agent scores out of ${maxScore} across ${rows.length} models`,
  });

  for (const t of [0, maxScore / 2, maxScore]) {
    root.appendChild(svg('line', { x1: x(t), x2: x(t), y1: top - 4, y2: H - bottom + 4, class: 'grid' }));
    root.appendChild(svg('text', { x: x(t), y: H - 6, class: 'axis', 'text-anchor': 'middle' }, fmt(t, 0)));
  }
  root.appendChild(svg('text', { x: left - 8, y: 14, class: 'axis', 'text-anchor': 'end' }, 'Model'));
  const leg = svg('text', { x: W - 4, y: 14, class: 'axis', 'text-anchor': 'end' });
  leg.append(svg('tspan', {}, '○ One-Shot → ● Agent'));
  root.appendChild(leg);

  const drawRow = (r, idx, isMean = false) => {
    const cy = top + idx * rowH + rowH / 2;
    const m = isMean ? null : store.modelOf(r.model_id);
    const label = isMean ? 'Mean (paired)' : shortLabel(m, 24);
    const color = isMean ? '#f5c754' : store.familyColor(m.family);
    const g = svg('g', { class: `pair${isMean ? ' mean' : ''}`, tabindex: 0 });
    g.appendChild(svg('title', {}, `${isMean ? 'Mean' : m.label}: One-Shot ${fmt(r.oneshot_score)} → Agent ${fmt(r.agent_score)}`));
    const maxCh = Math.max(12, Math.floor((left - 12) / 6.8));
    const display = label.length > maxCh ? `${label.slice(0, maxCh - 1).trimEnd()}…` : label;
    g.appendChild(svg('text', { x: left - 8, y: cy + 4, class: 'axis lbl', 'text-anchor': 'end' }, display));
    if (r.oneshot_score != null && r.agent_score != null) {
      const dir = r.agent_score > r.oneshot_score ? 'up' : r.agent_score < r.oneshot_score ? 'down' : 'flat';
      g.appendChild(svg('line', { x1: x(r.oneshot_score), x2: x(r.agent_score), y1: cy, y2: cy, class: `link ${dir}` }));
    }
    if (r.oneshot_score != null) g.appendChild(svg('circle', { cx: x(r.oneshot_score), cy, r: 4.5, class: 'one' }));
    if (r.agent_score != null) g.appendChild(svg('circle', { cx: x(r.agent_score), cy, r: 5.5, class: 'agent', style: { '--c': color } }));
    g.appendChild(svg('text', { x: W - right + 8, y: cy + 4, class: 'axis num' }, `${fmt(r.oneshot_score)} → ${fmt(r.agent_score)}`));
    if (!isMean && onSelectModel) {
      g.addEventListener('click', () => onSelectModel(r.model_id, g));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectModel(r.model_id, g); } });
    }
    root.appendChild(g);
  };

  rows.forEach((r, i) => drawRow(r, i, false));
  if (rows.length) {
    const ly = top + rows.length * rowH + 1;
    root.appendChild(svg('line', { x1: 6, x2: W - 6, y1: ly, y2: ly, class: 'lane' }));
    drawRow({ oneshot_score: pair.mean_oneshot, agent_score: pair.mean_agent }, rows.length, true);
  }
  return root;
}

// Rate-kind-isolated log-scale Speed Ladder showing BOTH tok/s AND TTFT + explicit verdict.
export function speedLadder(rows, store, { rateKind = 'agent-run', limit = 30, onSelectModel } = {}) {
  const valid = rows.filter((r) => r && r.speed && Number.isFinite(r.speed.tok_s) && r.speed.tok_s > 0);
  const scale = logScale(valid.map((r) => r.speed.tok_s));
  const ticks = logTicks(scale);
  const wrap = el('div', { class: 'ladder' });

  const axis = el('div', { class: 'ladder-axis', 'aria-hidden': 'true' });
  for (const t of ticks) {
    const tick = el('span', { class: 'tick' }, fmt(t, 0));
    tick.style.left = `${scale.pos(t) * 100}%`;
    axis.appendChild(tick);
  }
  wrap.appendChild(el('div', { class: 'ladder-head' },
    el('span', {}, rateChip(rateKind)),
    axis,
    el('span', { style: { textAlign: 'right' } }, 'tok/s · TTFT')));

  const list = el('ol', { class: 'ladder-rows' });
  valid.slice(0, limit).forEach((r) => {
    const m = store.modelOf(r.model_id);
    const pct = Math.max(1.2, scale.pos(r.speed.tok_s) * 100);
    const bar = el('span', { class: `bar v-${r.status || 'unknown'}` });
    bar.style.width = `${pct}%`;
    const meta = VERDICT_META[r.status] || VERDICT_META.unknown;
    const btn = el('button', { type: 'button', class: 'btn-link' }, shortLabel(m, 26));
    if (onSelectModel) btn.addEventListener('click', () => onSelectModel(m.id, btn));
    const suite = store.suiteOf(r.suite_id);
    const suiteTag = suite ? `T${suite.number}` : (r.suite_id || '');
    list.appendChild(el('li', {
      class: 'ladder-row',
      title: `${m.label} · ${suiteTag} · ${meta.label} · ${fmtTokS(r.speed.tok_s)} · TTFT ${fmtTtft(r.speed.ttft_s)} · ${fmtDuration(r.speed.wall_s)}`,
    },
      el('span', { class: 'lbl' },
        el('i', { class: 'fam-dot', 'aria-hidden': 'true', style: { '--c': store.familyColor(m.family) } }),
        btn,
        el('small', {}, `${suiteTag}${r.sub_suite ? '·' + r.sub_suite : ''}`)),
      el('span', { class: 'track' }, bar),
      el('span', { class: 'metrics-col' },
        el('span', { class: 'line-1' },
          el('span', { class: `verdict-text ${meta.cls}` }, `${meta.glyph} ${meta.label}`),
          el('span', {}, ` · ${fmtTokS(r.speed.tok_s)}`)),
        el('span', { class: 'line-2' },
          el('span', { class: 'ttft' }, `TTFT ${fmtTtft(r.speed.ttft_s)}`),
          decodeFigure(r.speed)))))
  });
  wrap.appendChild(list);
  if (!valid.length) wrap.appendChild(el('p', { class: 'empty' }, 'No speed measurements match these filters.'));
  return wrap;
}

// Test 2 Rust compiler struggle beeswarm (errors per 1,000 lines by verdict lane).
export function struggleBeeswarm(rows, store, { width = 760, onSelectModel } = {}) {
  const valid = rows.filter((r) => r && r.metrics && r.metrics.struggle && Number.isFinite(r.metrics.struggle.errors_per_kloc));
  if (!valid.length) return el('p', { class: 'empty' }, 'No Rust compiler struggle telemetry in this filter.');

  const lanes = ['pass', 'partial', 'fail'].filter((v) => valid.some((r) => r.status === v));
  const W = Math.max(320, width);
  const left = 84;
  const right = 18;
  const laneH = 54;
  const top = 30;
  const H = top + lanes.length * laneH + 34;
  const scale = logScale(valid.map((r) => Math.max(0.3, r.metrics.struggle.errors_per_kloc)), 1.3);
  const x = (v) => left + scale.pos(Math.max(0.3, v)) * (W - left - right);

  const root = svg('svg', {
    class: 'strip',
    viewBox: `0 0 ${W} ${H}`,
    width: W,
    height: H,
    role: 'img',
    'aria-label': `Test 2 Rust compiler errors per 1,000 lines across ${valid.length} runs by verdict`,
  });

  for (const t of logTicks(scale)) {
    root.appendChild(svg('line', { x1: x(t), x2: x(t), y1: top - 6, y2: H - 28, class: 'grid' }));
    root.appendChild(svg('text', { x: x(t), y: H - 10, class: 'axis', 'text-anchor': 'middle' }, fmt(t, 0)));
  }
  root.appendChild(svg('text', { x: W - right, y: 14, class: 'axis', 'text-anchor': 'end' }, 'Compiler errors per 1,000 LOC (log) →'));

  lanes.forEach((lane, li) => {
    const cy = top + li * laneH + laneH / 2;
    const vm = VERDICT_META[lane] || VERDICT_META.unknown;
    root.appendChild(svg('line', { x1: left, x2: W - right, y1: cy, y2: cy, class: 'lane' }));
    root.appendChild(svg('text', { x: left - 10, y: cy + 4, class: `axis ${vm.cls}`, 'text-anchor': 'end' }, `${vm.glyph} ${vm.label}`));

    const pts = valid.filter((r) => r.status === lane)
      .map((r) => ({ r, x: x(r.metrics.struggle.errors_per_kloc), y: cy }))
      .sort((a, b) => a.x - b.x);
    const placed = [];
    for (const p of pts) {
      let k = 0;
      while (k <= 10) {
        const dy = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 8.5;
        if (!placed.some((q) => Math.abs(q.x - p.x) < 8.5 && Math.abs(q.y - (cy + dy)) < 8.5)) { p.y = cy + dy; break; }
        k++;
      }
      placed.push(p);
      const m = store.modelOf(p.r.model_id);
      const st = p.r.metrics.struggle;
      const g = svg('g', { class: 'dot-g', tabindex: 0 });
      g.appendChild(svg('title', {}, `${m.label} · ${fmt(st.errors_per_kloc, 1)} err/kloc · ${fmt(st.failed_compiles, 0)}/${fmt(st.compiles, 0)} failed builds · ${fmt(st.loc, 0)} LOC · ${vm.label}`));
      g.appendChild(svg('circle', { cx: p.x, cy: p.y, r: 4.5, class: `dot ${vm.cls}` }));
      if (onSelectModel) {
        g.addEventListener('click', () => onSelectModel(m.id, g));
        g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectModel(m.id, g); } });
      }
      root.appendChild(g);
    }
  });
  return root;
}

// Engine A/B decode dumbbell (Short-Benchmark lane only).
export function abDumbbell(group, maxDecode, engineColors, { onSelectModel } = {}) {
  const row = el('div', { class: 'ab-row' });
  const ok = group.rows.filter((r) => Number.isFinite(r.decode_tok_s));
  const track = el('div', { class: 'ab-track' });

  if (ok.length >= 2) {
    const xs = ok.map((r) => (r.decode_tok_s / (maxDecode || 1)) * 100);
    const line = el('span', { class: 'ab-line' });
    line.style.left = `${Math.min(...xs)}%`;
    line.style.width = `${Math.max(...xs) - Math.min(...xs)}%`;
    track.appendChild(line);
  }

  ok.forEach((r) => {
    const color = (engineColors && engineColors.get(r.engine)) || OTHER_COLOR;
    const tip = `${group.label} · ${r.engine} (${r.variant || 'default'}) · decode ${fmtTokS(r.decode_tok_s)} · TTFT ${fmtTtft(r.ttft_s)}${r.prefill_tok_s != null ? ` · prefill ${fmt(r.prefill_tok_s, 0)} tok/s` : ''}${r.vram_mib != null ? ` · ${fmt(r.vram_mib, 0)} MiB VRAM` : ''}`;
    const dot = el('span', { class: 'ab-dot', style: { '--c': color }, title: tip, tabindex: 0 });
    dot.style.left = `${(r.decode_tok_s / (maxDecode || 1)) * 100}%`;
    track.appendChild(dot);
  });

  const btn = el('button', { type: 'button', class: 'btn-link' }, group.short);
  if (onSelectModel) btn.addEventListener('click', () => onSelectModel(group.model_id, btn));
  const bestRow = ok.slice().sort((a, b) => b.decode_tok_s - a.decode_tok_s)[0];

  row.append(
    el('span', { class: 'lbl' }, btn, group.gain ? el('span', { class: 'chip cat-gain' }, `×${fmt(group.gain, 2)}`) : null),
    track,
    el('span', { class: 'ab-metrics' },
      bestRow ? `${fmt(bestRow.decode_tok_s, 1)} tok/s` : 'Load fail',
      el('span', { class: 'muted' }, ` · ${fmtTtft(bestRow && bestRow.ttft_s)}`)),
  );
  return row;
}

// Test 3 fact & rubric pips.
export function factPips(got, max = 14, cls = '', label = '') {
  const g = Number.isFinite(Number(got)) && got !== null && got !== '' ? Number(got) : null;
  const m = Math.min(40, Number(max) || Math.max(g || 0, 1));
  const aria = label ? `${label} ${g ?? '—'} of ${m}` : `${g ?? '—'} of ${m}`;
  const wrap = el('span', { class: `pips ${cls}`.trim(), role: 'img', 'aria-label': aria });
  for (let i = 0; i < m; i++) {
    wrap.appendChild(el('i', { class: g != null && i < g ? 'on' : '' }));
  }
  return wrap;
}

// Test 11 multi-stream scaling bars (1x / 4x / 8x).
export function parallelBars(metrics) {
  const m = metrics || {};
  const series = [
    { lbl: '1×', per: m.x1_tps, agg: m.x1_agg, par: 1 },
    { lbl: '4×', per: m.x4_tps, agg: m.x4_agg, par: m.x4_par },
    { lbl: '8×', per: m.x8_tps, agg: m.x8_agg, par: m.x8_par },
  ].filter((s) => s.per != null || s.agg != null);
  const maxV = Math.max(10, ...series.flatMap((s) => [s.per || 0, s.agg || 0]));
  const wrap = el('div', { class: 'par-bars' });
  for (const s of series) {
    const val = s.agg != null ? s.agg : s.per;
    const fill = el('span', { class: `par-fill${s.agg != null ? ' agg' : ''}` });
    fill.style.width = `${Math.max(4, (val / maxV) * 100)}%`;
    wrap.appendChild(el('div', { class: 'par-row' },
      el('span', {}, s.lbl),
      el('span', { class: 'par-track' }, fill),
      el('span', {}, `${fmt(val, 1)} tok/s${s.par && s.lbl !== '1×' ? ` (×${fmt(s.par, 2)})` : ''}`)));
  }
  return wrap;
}

// Before/after metric bar (handles both numeric values and string ranges like "45-175").
export function beforeAfter(m) {
  const bNum = typeof m.before === 'number' ? m.before : null;
  const aNum = typeof m.after === 'number' ? m.after : null;
  const maxV = Math.max(bNum || 0, aNum || 0, 1);
  const row = el('div', { class: 'ba' });
  const bars = el('div', { class: 'ba-bars' });
  if (aNum != null) {
    const bBar = el('span', { class: 'ba-bar before' });
    bBar.style.width = `${bNum != null ? Math.max(3, (bNum / maxV) * 100) : 0}%`;
    const aBar = el('span', { class: 'ba-bar after' });
    aBar.style.width = `${Math.max(3, (aNum / maxV) * 100)}%`;
    bars.append(el('span', { class: 'ba-track' }, bBar), el('span', { class: 'ba-track' }, aBar));
  } else {
    bars.appendChild(el('span', { class: 'muted mono' }, String(m.after || '—')));
  }
  const gain = (bNum && aNum && bNum > 0 && aNum > bNum) ? aNum / bNum : null;
  row.append(
    el('span', { class: 'muted' }, m.label || ''),
    bars,
    el('span', { class: 'ba-num' },
      bNum != null ? `${fmt(bNum, 1)} → ` : '',
      el('strong', {}, aNum != null ? fmt(aNum, 1) : String(m.after ?? '—')),
      m.unit ? ` ${m.unit}` : '',
      gain ? el('span', { class: 'chip cat-gain', style: { marginLeft: '6px' } }, `×${fmt(gain, 1)}`) : null),
  );
  return row;
}

export function bigNumeral(m) {
  if (!m) return null;
  const bNum = typeof m.before === 'number' ? m.before : null;
  const aNum = typeof m.after === 'number' ? m.after : null;
  const gain = (bNum && aNum && bNum > 0 && aNum > bNum) ? aNum / bNum : null;
  return el('div', { class: 'big-num' },
    el('span', { class: 'lbl' }, m.label || ''),
    el('div', { class: 'row' },
      bNum != null ? el('span', { class: 'from' }, fmt(bNum, 1)) : null,
      bNum != null ? el('span', { class: 'arrow' }, '→') : null,
      el('span', { class: 'to' }, aNum != null ? fmt(aNum, 1) : String(m.after ?? '—')),
      m.unit ? el('span', { class: 'muted' }, m.unit) : null,
      gain ? el('span', { class: 'chip cat-gain' }, `×${fmt(gain, 1)}`) : null));
}
