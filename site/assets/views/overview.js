// Overview View (#overview):
// Hero Masthead + Interactive Peacock Obsidian Hero Orrery, Headline KPI Strip,
// Active Daily Drivers & Top Picks, Featured 10/10 Showcases Strip, Suite Snapshot Grid,
// Key Findings, Lab Evolution Timeline, and Dual-GPU Hardware Plate.

import {
  el, clear, familyChip, kindChip, fmtInt, fmtCtx, fmtTokS, fmtTtft, firstSentence, shortLabel, revealList,
} from '../dom.js';
import { renderHeroOrrery } from '../hero.js';
import { bigNumeral, beforeAfter } from '../charts.js';
import { renderShowcaseCard } from './showcases.js';

export async function renderOverviewView(mount, store, route, { onSelectModel }) {
  clear(mount);
  const manifest = store.manifest;
  const editorial = store.editorial;
  const counts = manifest.counts || {};
  const span = manifest.date_span || {};
  const picks = editorial.picks || {};
  const cleanups = [];

  // 1. Hero Masthead + Orrery
  const orreryMount = el('div', { class: 'orrery-mount' });
  const orreryReadout = el('figcaption', { class: 'orrery-readout', 'aria-live': 'polite' });
  const orreryLegend = el('ul', { class: 'hero-legend', 'aria-label': 'Filter orrery by model family' });
  const pauseBtn = el('button', { type: 'button', class: 'btn btn-sm', 'aria-pressed': 'false' }, 'Pause orbit');

  const heroSection = el('section', { class: 'hero-wrap' },
    el('div', { class: 'container' },
      el('div', { class: 'hero-grid' },
        el('div', {},
          el('p', { class: 'kicker' }, `Living Local-LLM Lab · ${span.from || ''} → ${span.to || ''}`),
          el('h1', { class: 'hero-title' }, manifest.title || 'The Bake-off'),
          el('p', { class: 'hero-tagline' }, manifest.tagline || ''),
          el('div', { class: 'hero-actions' },
            el('a', { class: 'btn btn-primary', href: '#frontier' }, 'Pareto Frontier'),
            el('a', { class: 'btn', href: '#showcases' }, `Explore ${fmtInt(counts.showcases)} Showcases`),
            el('a', { class: 'btn', href: '#models' }, `Compare ${fmtInt(counts.models)} Models`),
            el('a', { class: 'btn', href: '#speed' }, 'Speed & Engines')),
          el('div', { class: 'hero-fresh mono' },
            el('span', {}, `Latest run: ${span.newest_run || '—'}`),
            el('span', {}, `Canon runs: ${fmtInt(counts.canon_runs)}`),
            el('span', {}, `Rev: ${manifest.source_rev || '—'}`)),
          el('ul', { class: 'hero-key', 'aria-label': 'How to read the orrery' },
            el('li', {}, el('span', { class: 'key-dot orbit', 'aria-hidden': 'true' }), 'Inner ring = fastest: tighter orbit, quicker lap (Agent-Run tok/s)'),
            el('li', {}, el('span', { class: 'key-dot halo', 'aria-hidden': 'true' }), 'Emerald halo = Test 2 pass'),
            el('li', {}, el('span', { class: 'key-dot unc', 'aria-hidden': 'true' }), 'Dashed ring = uncensored'),
            el('li', {}, 'Outer dashed ring = no agent-run rate'),
            el('li', {}, 'Click any planet to open its Model Drawer'))),
        el('figure', { class: 'orrery-stage' },
          el('div', { class: 'orrery-head' },
            el('span', { class: 'kicker' }, 'Interactive Solar System · Click a Planet'),
            pauseBtn),
          orreryMount,
          orreryReadout,
          orreryLegend))));

  // 2. Headline KPI Strip
  const kpiSection = el('section', { class: 'container', style: { marginBottom: '12px' } },
    el('dl', { class: 'kpi-grid', 'aria-label': 'Lab headline metrics' },
      kpiTile('Models & Setups', fmtInt(counts.models), `${fmtInt(counts.models)} setups, every one with a page`),
      kpiTile('Graded Runs', fmtInt(counts.runs), `${fmtInt(counts.canon_runs)} canon · ${fmtInt(counts.sweep_runs)} sweeps`),
      kpiTile('Pass Verdicts', fmtInt(counts.passes), `Across ${fmtInt(counts.suites)} active suites`),
      kpiTile('Live Showcases', fmtInt((counts.playable_live || 0) + (counts.labyrinths || 0)), `${fmtInt(counts.playable_live)} HTML/SVG · ${fmtInt(counts.labyrinths)} 3D mazes`),
      kpiTile('Engine Probes', fmtInt(counts.probes), `${fmtInt(counts.engines)} engines · ${fmtInt(counts.tuning)} tuning rules`),
      kpiTile('Lab Findings', fmtInt(counts.findings), `${fmtInt(counts.timeline)} timeline milestones`)));

  // 3. Active Daily Drivers + Top Picks
  const picksSection = el('section', { class: 'section', id: 'picks' });
  const picksWrap = el('div', { class: 'container' });
  const dd = picks.daily_drivers || {};
  picksWrap.appendChild(el('div', { class: 'section-head' },
    el('div', {},
      el('p', { class: 'kicker' }, `Current Workstation Picks · As of ${dd.as_of || span.to || ''}`),
      el('h2', {}, 'Daily Drivers & Category Winners'),
      dd.note ? el('p', { class: 'sub-copy' }, dd.note) : null)));

  if (Array.isArray(dd.slots) && dd.slots.length) {
    const dGrid = el('div', { class: 'driver-grid' });
    for (const slot of dd.slots) {
      const m = store.modelOf(slot.model_id);
      const col = store.familyColor(m.family);
      const sp = m.speeds || {};
      const btn = el('button', { type: 'button', class: 'btn-link', style: { fontSize: '1rem' } }, shortLabel(m, 34));
      btn.addEventListener('click', () => onSelectModel(m.id, btn));
      dGrid.appendChild(el('article', { class: 'driver-card', style: { '--c': col } },
        el('div', { class: 'driver-slot' },
          el('span', { class: 'kicker' }, slot.slot),
          el('span', { class: 'chip mono' }, slot.gpu_profile || '')),
        btn,
        el('div', { class: 'driver-specs' },
          familyChip(m.family, col),
          kindChip(`${fmtCtx(slot.context_tokens)} · ${slot.kv || '—'}`),
          slot.vision ? kindChip('Vision', 'cat-vision') : null,
          m.uncensored ? kindChip('uncensored', 'cat-unc') : null),
        el('p', { class: 'muted', style: { fontSize: '0.83rem' } }, slot.role_summary || ''),
        sp.agent_run ? el('div', { class: 'mono', style: { fontSize: '0.78rem', color: 'var(--color-secondary)' } },
          `Agent-Run: ${fmtTokS(sp.agent_run.tok_s_median)} · TTFT ${fmtTtft(sp.agent_run.ttft_s_median)}`) : null));
    }
    picksWrap.appendChild(dGrid);
  }

  const pickCard = (p) => {
    const m = store.modelOf(p.model_id);
    const col = store.familyColor(m.family);
    const sp = m.speeds || {};
    const btn = el('button', { type: 'button', class: 'btn-link', style: { fontSize: '1rem' } }, shortLabel(m, 36));
    btn.addEventListener('click', () => onSelectModel(m.id, btn));
    return el('article', { class: 'pick-card', style: { '--c': col } },
      el('span', { class: 'pick-role' }, p.role),
      btn,
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' } },
        familyChip(m.family, col),
        m.uncensored ? kindChip('uncensored', 'cat-unc') : null,
        sp.agent_run ? el('span', { class: 'chip rate-agent' }, `Agent ${fmtTokS(sp.agent_run.tok_s_median)} · TTFT ${fmtTtft(sp.agent_run.ttft_s_median)}`) : null),
      el('p', { style: { fontSize: '0.86rem' } }, p.verdict || ''),
      p.tradeoff ? el('p', { class: 'pick-tradeoff' }, p.tradeoff) : null);
  };

  picksWrap.appendChild(el('div', { class: 'pick-columns' },
    el('div', {},
      el('h3', { style: { marginBottom: '12px', color: 'var(--color-tertiary)' } }, 'Overall Winners'),
      el('div', { class: 'pick-stack' }, ...(picks.overall || []).map(pickCard))),
    el('div', {},
      el('h3', { style: { marginBottom: '12px', color: 'var(--color-orchid)' } }, 'Uncensored Winners'),
      el('div', { class: 'pick-stack' }, ...(picks.uncensored || []).map(pickCard)))));
  picksSection.appendChild(picksWrap);

  // 4. Featured Showcases Strip (10/10 Orreries, Pagodas & Labyrinths directly launchable!)
  const featuredMount = el('div', { class: 'showcase-wall' }, el('p', { class: 'kicker' }, 'Loading top 10/10 showcases…'));
  const featuredSection = el('section', { class: 'section', id: 'featured-showcases' },
    el('div', { class: 'container' },
      el('div', { class: 'section-head' },
        el('div', {},
          el('p', { class: 'kicker' }, 'Curated Museum Highlights'),
          el('h2', {}, 'Featured 10/10 Showcases'),
          el('p', { class: 'sub-copy' }, 'Perfect-score Solar Systems, 3D Pagodas, and 3-floor Labyrinths — click any piece to launch immediately.')),
        el('a', { class: 'btn btn-brass', href: '#showcases' }, `Browse All ${fmtInt(counts.showcases)} Showcases →`)),
      featuredMount));

  // 5. Suite Snapshot Grid
  const suitesGrid = el('div', { class: 'suite-grid' });
  for (const s of store.suites()) {
    const c = s.counts || {};
    suitesGrid.appendChild(el('a', { class: `suite-card${s.kind === 'one-shot' ? ' oneshot' : ''}`, href: `#suites/${s.id}` },
      el('div', { class: 'suite-card-top' },
        el('strong', {}, s.name),
        el('span', { class: 'suite-num' }, `T${s.number}`)),
      el('p', { class: 'muted', style: { fontSize: '0.8rem' } }, firstSentence(s.what, 115)),
      el('div', { class: 'mono', style: { fontSize: '0.74rem', display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: 'auto' } },
        kindChip(s.kind === 'one-shot' ? 'One-Shot' : 'Agentic', s.kind === 'one-shot' ? 'cat-oneshot' : 'cat-agentic'),
        el('span', { style: { color: 'var(--color-status-pass)' } }, `✓ ${c.pass || 0}`),
        el('span', { class: 'muted' }, `/ ${c.total || 0} runs`))));
  }
  const suitesSection = el('section', { class: 'section' },
    el('div', { class: 'container' },
      el('div', { class: 'section-head' },
        el('div', {},
          el('p', { class: 'kicker' }, 'Extensible Benchmark Canon'),
          el('h2', {}, `${store.suites().length} Test Suites`)),
        el('a', { class: 'btn', href: '#suites' }, 'Open Suite Explorer →')),
      suitesGrid));

  // 6. Key Findings
  const findingsListMount = el('div', {});
  const findingKinds = ['all', ...new Set((editorial.findings || []).map((f) => f.kind).filter(Boolean))];
  let activeFindingKind = 'all';
  const findingPills = el('div', { class: 'pill-bar' });
  const renderFindings = () => {
    clear(findingPills);
    for (const k of findingKinds) {
      const b = el('button', { type: 'button', class: 'pill', 'aria-pressed': String(activeFindingKind === k) }, k === 'all' ? 'All findings' : k);
      b.addEventListener('click', () => { activeFindingKind = k; renderFindings(); });
      findingPills.appendChild(b);
    }
    const items = activeFindingKind === 'all'
      ? (editorial.findings || [])
      : (editorial.findings || []).filter((f) => f.kind === activeFindingKind);
    revealList(findingsListMount, items, (f) => {
      const ms = Array.isArray(f.metrics) ? f.metrics : [];
      return el('article', { class: 'finding-card' },
        el('div', { style: { gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } },
          el('span', { class: 'mono', style: { color: 'var(--color-tertiary)', fontSize: '0.78rem' } }, f.date || ''),
          f.kind ? kindChip(f.kind, f.kind === 'engine' ? 'cat-agentic' : 'cat-oneshot') : null),
        el('h3', {}, f.title || ''),
        el('div', {},
          el('p', { class: 'muted', style: { fontSize: '0.88rem' } }, f.summary || ''),
          f.settings ? el('details', { class: 'fold' }, el('summary', {}, 'Engine flags & settings'), el('p', {}, el('code', {}, f.settings))) : null,
          f.quality ? el('p', { class: 'muted', style: { fontSize: '0.82rem', marginTop: '8px' } }, el('strong', { style: { color: 'var(--color-status-pass)' } }, 'Quality: '), f.quality) : null,
          f.caveat ? el('p', { class: 'muted', style: { fontSize: '0.82rem', marginTop: '6px', borderLeft: '2px solid var(--color-status-fail)', paddingLeft: '10px' } }, el('strong', { style: { color: 'var(--color-status-fail)' } }, 'Caveat: '), f.caveat) : null),
        el('div', {},
          ms[0] ? bigNumeral(ms[0]) : null,
          ...ms.slice(1).map((m) => beforeAfter(m))));
    }, { step: 8, label: 'Show more findings', gridClass: 'finding-grid' });
  };
  renderFindings();

  const findingsSection = el('section', { class: 'section', id: 'findings' },
    el('div', { class: 'container' },
      el('div', { class: 'section-head' },
        el('div', {},
          el('p', { class: 'kicker' }, 'Measured Breakthroughs'),
          el('h2', {}, 'Key Lab Findings'))),
      findingPills,
      findingsListMount));

  // 7. Lab Timeline
  const timelineItems = (editorial.timeline || []).slice().reverse();
  const timelineMount = el('div', {});
  revealList(timelineMount, timelineItems, (t) => el('li', {},
    el('div', { class: 'date' }, el('time', { datetime: t.date || '' }, t.date || ''), el('span', { class: 'era' }, t.era || '')),
    el('h4', { style: { marginTop: '2px' } }, t.title || ''),
    el('p', { class: 'what' }, t.what || ''),
    t.why ? el('details', { class: 'fold' }, el('summary', {}, 'Why it mattered'), el('p', {}, t.why)) : null),
  { step: 10, label: 'Show earlier timeline milestones', gridClass: 'river' });

  const timelineSection = el('section', { class: 'section', id: 'timeline' },
    el('div', { class: 'container' },
      el('div', { class: 'section-head' },
        el('div', {},
          el('p', { class: 'kicker' }, 'Chronicle'),
          el('h2', {}, 'How the Lab Evolved'))),
      timelineMount));

  // 8. Dual-GPU Hardware Plate
  const hw = manifest.hardware || {};
  const hwLabels = {
    gpus: 'GPUs',
    gpu_primary: 'Primary Lab GPU',
    gpu_secondary: 'Daily-Driver GPU',
    ram: 'Host RAM',
    cpu: 'CPU',
    storage: 'Model Storage',
    router: 'Serving Router',
    harnesses: 'Agent Harnesses',
    fit_rule: 'VRAM Fit Invariant',
    power_policy: 'Power Policy',
  };
  const hwPlate = el('dl', { class: 'spec-plate' },
    ...Object.entries(hw).map(([k, v]) => el('div', {},
      el('dt', {}, hwLabels[k] || k.replace(/_/g, ' ')),
      el('dd', {}, String(v)))));
  const hwSection = el('section', { class: 'section', id: 'machine' },
    el('div', { class: 'container' },
      el('div', { class: 'section-head' },
        el('div', {},
          el('p', { class: 'kicker' }, 'Workstation Specification'),
          el('h2', {}, 'Dual-GPU Local Rig'))),
      hwPlate));

  mount.append(heroSection, kpiSection, picksSection, featuredSection, suitesSection, findingsSection, timelineSection, hwSection);

  // Render Hero Orrery immediately, then upgrade with T2 halos once runs load
  let orreryCtrl = renderHeroOrrery(store, orreryMount, orreryReadout, orreryLegend, { onSelectModel });
  const syncPauseBtn = () => {
    const p = orreryCtrl.isPaused();
    pauseBtn.textContent = p ? 'Resume orbit' : 'Pause orbit';
    pauseBtn.setAttribute('aria-pressed', String(p));
  };
  syncPauseBtn();
  pauseBtn.addEventListener('click', () => { orreryCtrl.togglePause(); syncPauseBtn(); });
  cleanups.push(() => { if (orreryCtrl) orreryCtrl.destroy(); });

  // Hydrate Featured 10/10 Showcases Strip + Orrery T2 halos asynchronously
  let alive = true;
  cleanups.push(() => { alive = false; });

  Promise.allSettled([store.loadShowcases(), store.loadRuns()]).then(() => {
    if (!alive) return;
    // Refresh orrery with full T2 pass halos & exact run counts
    const wasPaused = orreryCtrl.isPaused();
    orreryCtrl.destroy();
    orreryCtrl = renderHeroOrrery(store, orreryMount, orreryReadout, orreryLegend, { onSelectModel });
    if (wasPaused !== orreryCtrl.isPaused()) orreryCtrl.togglePause();
    syncPauseBtn();

    // Populate Featured 10/10 Showcases (best Orreries, Pagodas, and Labyrinths)
    clear(featuredMount);
    const sets = (store.showcases && store.showcases.sets) || {};
    const pickBest = (setId, pred, limit = 2) => ((sets[setId] && sets[setId].items) || [])
      .filter((it) => it.tier !== 'sweep' && (it.live_url || it.labyrinth_url) && pred(it))
      .sort((a, b) => ((b.score && b.score.value) || 0) - ((a.score && a.score.value) || 0) || ((b.speed && b.speed.tok_s) || 0) - ((a.speed && a.speed.tok_s) || 0))
      .slice(0, limit);

    const featured = [
      ...pickBest('orrery', (it) => (it.score && it.score.value) === 10, 2),
      ...pickBest('pagoda', (it) => (it.score && it.score.value) === 10 && it.frames && it.frames.length > 0, 2),
      ...pickBest('labyrinth', (it) => (it.score && it.score.value) === 10 && Boolean(it.labyrinth_url), 2),
    ];
    // Deduplicate by case
    const unique = [];
    const seen = new Set();
    for (const f of featured) {
      if (!seen.has(f.case)) { seen.add(f.case); unique.push(f); }
    }
    const strip = el('div', { class: 'featured-strip' });
    unique.forEach((item, idx) => {
      strip.appendChild(renderShowcaseCard(item, unique, idx, store, { onSelectModel }));
    });
    featuredMount.appendChild(strip);
  });

  if (route.anchor) {
    requestAnimationFrame(() => {
      const target = document.getElementById(route.anchor);
      if (target) target.scrollIntoView({ behavior: 'auto' });
    });
  }

  return () => cleanups.forEach((fn) => fn());
}

function kpiTile(label, value, sub) {
  return el('div', { class: 'kpi-tile' },
    el('dt', {}, label),
    el('dd', {}, value, sub ? el('small', {}, sub) : null));
}
