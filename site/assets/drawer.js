// Model Detail Drawer (#model/<id>): right-docked 580px sheet (100dvh on <640px).
// Shows full specs, 4 strictly separated speed lanes (Agent-Run, One-Shot, Two-Turn, Short-Benchmark),
// dynamic per-suite scorecard, clickable visual showcases, full run history, and engine probes.

import {
  el, clear, runFlagChips, repoLink, familyChip, verdictChip, rateChip, kindChip, tierChip, harnessChip,
  fmt, fmtTokS, fmtTtft, fmtCtx, fmtDuration, fmtTokens, fmtMemGb, firstSentence, shortLabel, decodeFigure,
} from './dom.js';
import { modelMemoryTier, modelMemoryGb, summarizeRunUsage } from './store.js';
import { openViewer } from './viewer.js';
import { openLabyrinth } from './labyrinth.js';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

let dlg = null;
let onCloseCb = null;
let returnEl = null;

function buildDrawer() {
  if (dlg) return;
  dlg = el('dialog', { class: 'drawer-dlg', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'drawer-title' });
  const closeBtn = el('button', { type: 'button', class: 'vclose', 'aria-label': 'Close model detail drawer' }, '×');
  closeBtn.addEventListener('click', () => closeDrawer(true));

  dlg.append(
    el('header', { class: 'drawer-head' },
      el('div', { id: 'drawer-head-meta', style: { minWidth: '0', flex: '1' } },
        el('h2', { id: 'drawer-title', style: { fontSize: '1.22rem', lineHeight: '1.25' } })),
      closeBtn),
    el('div', { class: 'drawer-body', id: 'drawer-body' }),
  );

  dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeDrawer(true); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDrawer(true); });
  dlg.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const nodes = [...dlg.querySelectorAll(FOCUSABLE)].filter((n) => n.getClientRects().length > 0);
    if (!nodes.length) return;
    const first = nodes[0], last = nodes[nodes.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dlg)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  document.body.appendChild(dlg);
}

export async function openDrawer(modelId, store, { returnTo = null, onClose = null, onSelectModel = null } = {}) {
  buildDrawer();
  // Remember the element that opened the drawer so closing always restores focus,
  // even on a deep link where no explicit trigger was passed.
  if (!returnTo && document.activeElement && document.activeElement !== document.body) {
    returnTo = document.activeElement;
  }
  returnEl = returnTo;
  onCloseCb = onClose;

  const m = store.modelOf(modelId);
  const headMeta = dlg.querySelector('#drawer-head-meta');
  const body = dlg.querySelector('#drawer-body');
  clear(headMeta);
  clear(body);

  headMeta.append(
    el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' } },
      familyChip(m.family, store.familyColor(m.family)),
      tierChip(modelMemoryTier(m), true),
      m.uncensored ? kindChip('uncensored', 'cat-unc') : null,
      m.vision && m.vision.supported ? kindChip(`Vision · ${m.vision.status || 'yes'}`, 'cat-vision') : null),
    el('h2', { id: 'drawer-title', style: { fontSize: '1.2rem', lineHeight: '1.25' } }, m.short_label || m.label || m.id),
    el('p', { class: 'muted', style: { fontSize: '0.8rem', marginTop: '3px' } }, m.label !== m.short_label ? m.label : m.id),
    ...(m.doc_url ? [el('div', { style: { marginTop: '6px', fontSize: '0.8rem' } }, repoLink(m.doc_url, 'View GitHub model card ↗'))] : []),
  );

  body.appendChild(el('p', { class: 'kicker' }, 'Loading runs, showcases, and engine probes…'));
  document.body.classList.add('modal-open');
  if (!dlg.open) dlg.showModal();
  dlg.querySelector('.vclose').focus();

  await Promise.allSettled([store.loadRuns(), store.loadShowcases(), store.loadBenchmarks()]);
  if (!dlg.open) return;

  renderDrawerBody(body, m, store, onSelectModel);
}

function renderDrawerBody(body, m, store, onSelectModel) {
  clear(body);

  // 1. Editorial note
  if (m.note) {
    body.appendChild(el('div', { class: 'card card-compact', style: { borderLeft: '3px solid var(--color-primary)' } },
      el('p', { style: { fontSize: '0.86rem' } }, m.note)));
  }

  // 2. Four strictly separated speed cards (tok/s + TTFT)
  const sp = m.speeds || {};
  const laneCard = (rateKind, slot) => el('div', { class: 'speed-lane-card' },
    rateChip(rateKind),
    el('div', { class: 'big' }, slot && slot.tok_s_median != null ? fmtTokS(slot.tok_s_median) : '—'),
    el('div', { class: 'sub' }, `TTFT ${fmtTtft(slot && slot.ttft_s_median)}`),
    slot && slot.ttft_p90_s != null ? el('div', { class: 'sub' }, `p90 ${fmtTtft(slot.ttft_p90_s)}`) : null,
    slot && slot.samples ? el('div', { class: 'sub' }, `${slot.samples} ${slot.samples === 1 ? 'sample' : 'samples'}`) : el('div', { class: 'sub' }, 'Not recorded'));

  body.appendChild(el('section', {},
    el('div', { class: 'drawer-section-title' }, 'Measured Speeds (Strictly Separated Lanes)'),
    el('div', { class: 'speed-lanes-mini' },
      laneCard('agent-run', sp.agent_run),
      laneCard('one-shot', sp.one_shot),
      laneCard('two-turn', sp.two_turn),
      laneCard('short-benchmark', sp.short_benchmark))));

  // 3. Hardware & Serving Specs
  const memGb = modelMemoryGb(m);
  const specs = [
    ['Base Weights', m.base],
    ['Architecture', m.arch],
    ['Quantization', m.quant],
    ['Engine', m.engine],
    ['Memory Footprint', memGb != null ? fmtMemGb(memGb, m.memory_source, true) : (m.hosted ? 'Hosted API' : '—')],
    ['Context / KV', `${fmtCtx(m.ctx)} · ${m.kv || '—'}`],
    ['GPU / Placement', `${m.gpu_profile || '—'} · ${m.placement || '—'}`],
    ['Vision', m.vision && m.vision.label ? m.vision.label : 'Text-only'],
    ['Catalog ID', m.id],
  ];
  body.appendChild(el('section', {},
    el('div', { class: 'drawer-section-title' }, 'Configuration & Serving Specs'),
    el('dl', { class: 'drawer-specs' },
      ...specs.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', { class: k === 'Catalog ID' ? 'mono' : '' }, v || '—'))))));

  // 4. Per-suite scorecard
  const runs = store.runsForModel(m.id);
  const bySuite = new Map();
  for (const r of runs) {
    const prev = bySuite.get(r.suite_id);
    const rank = (x) => (x.status === 'pass' ? 3 : x.status === 'partial' ? 2 : x.status === 'fail' ? 1 : 0);
    if (!prev || rank(r) > rank(prev) || (rank(r) === rank(prev) && ((r.score && r.score.value) || 0) > ((prev.score && prev.score.value) || 0))) {
      bySuite.set(r.suite_id, r);
    }
  }
  const scorecard = el('div', { class: 'drawer-scorecard' });
  for (const suite of store.suites()) {
    const best = bySuite.get(suite.id);
    if (!best) continue;
    const scoreTxt = best.score && best.score.display ? ` · ${best.score.display}` : '';
    scorecard.appendChild(verdictChip(best.status, `T${suite.number} ${suite.short_name}${scoreTxt}`));
  }
  if (scorecard.childNodes.length) {
    body.appendChild(el('section', {},
      el('div', { class: 'drawer-section-title' }, 'Per-Suite Best Results'),
      scorecard));
  } else if (!runs.length) {
    body.appendChild(el('p', { class: 'muted', style: { fontSize: '0.82rem' } }, 'No graded runs yet for this setup.'));
  }

  // 5. Visual Showcases Strip (direct launch into Live Viewer or Labyrinth Explorer)
  const showcases = store.showcasesForModel(m.id);
  if (showcases.length) {
    const strip = el('div', { class: 'drawer-showcases' });
    showcases.forEach((sc, idx) => {
      const canPlay = Boolean(sc.live_url);
      const canLab = Boolean(sc.labyrinth_url);
      const btn = el('button', { type: 'button', class: 'drawer-shot-btn' },
        el('span', { class: 'kicker', style: { fontSize: '0.64rem' } }, sc.setLabel || sc.set),
        el('strong', { class: 'mono', style: { fontSize: '0.92rem' } }, (sc.score && sc.score.display) || '—'),
        el('span', { class: 'mono muted', style: { fontSize: '0.72rem' } }, `${fmtTokS(sc.speed && sc.speed.tok_s)} · ${fmtTtft(sc.speed && sc.speed.ttft_s)}`),
        el('span', { style: { fontSize: '0.72rem', color: 'var(--color-tertiary)', fontWeight: '600' } },
          canPlay ? '▶ Play Live' : canLab ? '▶ Explore 3D Maze' : 'No interactive payload'));
      if (canPlay) {
        btn.addEventListener('click', () => {
          const back = returnEl;
          closeDrawer(false);
          openViewer(showcases, idx, store, { returnTo: back || document.getElementById('app'), onSelectModel });
        });
      } else if (canLab) {
        btn.addEventListener('click', () => {
          const back = returnEl;
          closeDrawer(false);
          openLabyrinth(showcases, idx, store, { returnTo: back || document.getElementById('app'), onSelectModel });
        });
      } else {
        btn.disabled = true;
      }
      strip.appendChild(btn);
    });
    body.appendChild(el('section', {},
      el('div', { class: 'drawer-section-title' }, `Visual Showcases & Labyrinths (${showcases.length})`),
      strip));
  }

  // 6. Full Run History (with per-harness median Output Tokens & Time per Task — never pooled)
  if (runs.length) {
    const canonByHarness = new Map();
    for (const r of runs) {
      if (r.tier === 'sweep') continue;
      const hf = (r.harness && r.harness.family) || 'Other';
      if (!canonByHarness.has(hf)) canonByHarness.set(hf, []);
      canonByHarness.get(hf).push(r);
    }
    const usageStrip = el('div', { class: 'drawer-usage-strip' });
    for (const [hf, list] of canonByHarness.entries()) {
      const us = summarizeRunUsage(list);
      usageStrip.appendChild(el('div', { class: 'drawer-usage-pill' },
        harnessChip(hf),
        el('span', { class: 'mono', style: { fontSize: '0.75rem' } },
          `Med ${fmtTokens(us.medianTokensOut)} tok · ${fmtDuration(us.medianWallS)} (${list.length} canon)`)));
    }
    const sorted = runs.slice().sort((a, b) => String(b.finished_at || '').localeCompare(String(a.finished_at || '')));
    const runList = el('div', { class: 'drawer-runs' });
    sorted.forEach((r) => {
      const suite = store.suiteOf(r.suite_id);
      const spR = r.speed || {};
      const h = r.harness || {};
      runList.appendChild(el('div', { class: 'drawer-run-item' },
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', justifyContent: 'space-between' } },
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' } },
            el('strong', { class: 'mono' }, suite ? `T${suite.number}` : r.suite_id),
            r.sub_suite ? kindChip(r.sub_suite) : null,
            verdictChip(r.status),
            r.score && r.score.display ? el('span', { class: 'mono' }, r.score.display) : null,
            r.tier === 'sweep' ? kindChip('sweep') : null,
            ...runFlagChips(r)),
          el('span', { class: 'mono muted', style: { fontSize: '0.72rem' } }, r.finished_at || '')),
        el('div', { class: 'mono muted', style: { fontSize: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '6px 12px', alignItems: 'center' } },
          rateChip(spR.rate_kind || 'agent-run'),
          el('span', {}, `${fmtTokS(spR.tok_s)} · TTFT ${fmtTtft(spR.ttft_s)} · ${spR.tokens_out != null ? fmtTokens(spR.tokens_out) + ' tok' : '— tok'} · ${fmtDuration(spR.wall_s)}`),
          decodeFigure(spR),
          h.family ? el('span', {}, `${h.family}${h.version ? ' ' + h.version : ''}`) : null),
        r.note ? el('details', { class: 'fold' },
          el('summary', {}, 'Grader note'),
          el('p', {}, r.note)) : null));
    });
    body.appendChild(el('section', {},
      el('div', { class: 'drawer-section-title' }, `Run History (${runs.length})`),
      usageStrip.childNodes.length ? usageStrip : null,
      runList));
  }

  // 7. Short-Benchmark Engine Probes
  const probes = store.probesForModel(m.id);
  if (probes.length) {
    const pList = el('div', { class: 'drawer-runs' });
    probes.forEach((p) => {
      pList.appendChild(el('div', { class: 'drawer-run-item' },
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' } },
          rateChip('short-benchmark'),
          el('strong', { class: 'mono' }, p.engine || 'engine'),
          el('span', { class: 'muted' }, p.variant || ''),
          verdictChip(p.status === 'ok' ? 'pass' : 'fail', p.status === 'ok' ? 'OK' : 'Load Error')),
        p.status === 'ok'
          ? el('div', { class: 'mono', style: { fontSize: '0.76rem' } },
              `Decode ${fmtTokS(p.decode_tok_s)} · Prefill ${fmtTokS(p.prefill_tok_s)} · TTFT ${fmtTtft(p.ttft_s)} · VRAM ${fmt(p.vram_mib, 0)} MiB`)
          : el('div', { class: 'muted', style: { fontSize: '0.76rem' } }, firstSentence(p.error || 'Failed to load', 180))));
    });
    body.appendChild(el('section', {},
      el('div', { class: 'drawer-section-title' }, `Short-Benchmark Engine Probes (${probes.length})`),
      pList));
  }
}

export function closeDrawer(notify = true) {
  if (!dlg || !dlg.open) return;
  dlg.close();
  document.body.classList.remove('modal-open');
  const cb = onCloseCb;
  const ret = returnEl;
  onCloseCb = null;
  returnEl = null;
  if (notify && cb) cb();
  if (ret && ret.isConnected) ret.focus();
}

export function isDrawerOpen() {
  return Boolean(dlg && dlg.open);
}
