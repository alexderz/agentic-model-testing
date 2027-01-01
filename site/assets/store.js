// Static JSON v2 store, caching loader, pure derivation engine, and hash router.
// Zero external dependencies. Runs both in browser and in Node (for check_site.mjs).
import {
  buildFamilyColors, OTHER_COLOR, isFrameUrl, isLiveUrl, isLabyrinthUrl, isRepoUrl, shortLabel,
} from './dom.js';

export const PRIMARY_VIEWS = ['overview', 'frontier', 'showcases', 'canvases', 'models', 'suites', 'speed'];

export const LEGACY_REDIRECTS = {
  pareto: { view: 'frontier', anchor: null },
  picks: { view: 'overview', anchor: 'picks' },
  machine: { view: 'overview', anchor: 'machine' },
  findings: { view: 'overview', anchor: 'findings' },
  timeline: { view: 'overview', anchor: 'timeline' },
  caveats: { view: 'overview', anchor: 'footer' },
  oneshots: { view: 'showcases', anchor: null },
  agent: { view: 'showcases', anchor: 'pairs' },
  compare: { view: 'models', anchor: null },
  tests: { view: 'suites', anchor: null },
  struggle: { view: 'suites', suiteId: 't2' },
  test3: { view: 'suites', suiteId: 't3' },
  runs: { view: 'speed', anchor: null },
  ab: { view: 'speed', anchor: 'ab-engines' },
};

export function parseHash(rawHash) {
  const clean = String(rawHash || '').replace(/^#\/?/, '').trim();
  if (!clean) return { view: 'overview' };
  const rawParts = clean.split('/');
  // A malformed escape must never throw mid-route: keep the raw segment and flag the route
  // so the caller can fall back to #overview with the ordinary render-error banner.
  let invalid = false;
  const parts = rawParts.map((s) => {
    try { return decodeURIComponent(s); } catch { invalid = true; return s; }
  });
  if (invalid) return { view: 'overview', invalid: true, raw: clean };
  const head = parts[0].toLowerCase();

  if (head === 'model' && parts[1]) {
    return { view: null, modelId: parts.slice(1).join('/') };
  }
  if (head === 'showcase' && parts[1] && parts[2]) {
    return { view: 'showcases', showcaseSet: parts[1], showcaseCase: parts.slice(2).join('/') };
  }
  if (head === 'suites' && parts[1]) {
    return { view: 'suites', suiteId: parts[1].toLowerCase() };
  }
  if (PRIMARY_VIEWS.includes(head)) {
    return { view: head, param: parts[1] || null };
  }
  if (LEGACY_REDIRECTS[head]) {
    return { ...LEGACY_REDIRECTS[head], legacy: head };
  }
  return { view: 'overview' };
}

export function sanitizeShowcaseItem(raw, setKey, setMeta) {
  if (!raw || typeof raw !== 'object') return null;
  const frames = Array.isArray(raw.frames)
    ? raw.frames.filter((f) => f && isFrameUrl(f.url)).map((f) => ({ url: f.url, ms: f.ms ?? null }))
    : [];
  const live_url = isLiveUrl(raw.live_url) ? raw.live_url : null;
  const labyrinth_url = isLabyrinthUrl(raw.labyrinth_url) ? raw.labyrinth_url : null;
  return {
    ...raw,
    set: setKey,
    setLabel: (setMeta && setMeta.label) || setKey,
    media_kind: (setMeta && setMeta.media_kind) || null,
    rubric_axes: (setMeta && setMeta.rubric_axes) || [],
    frames,
    live_url,
    labyrinth_url,
  };
}

export function deriveModelSpeed(model) {
  if (!model || !model.speeds) return { tps: null, ttft: null, rateKind: null };
  const sp = model.speeds;
  if (sp.agent_run && Number.isFinite(sp.agent_run.tok_s_median)) {
    return { tps: sp.agent_run.tok_s_median, ttft: sp.agent_run.ttft_s_median ?? null, rateKind: 'agent-run' };
  }
  if (sp.one_shot && Number.isFinite(sp.one_shot.tok_s_median)) {
    return { tps: sp.one_shot.tok_s_median, ttft: sp.one_shot.ttft_s_median ?? null, rateKind: 'one-shot' };
  }
  if (sp.two_turn && Number.isFinite(sp.two_turn.tok_s_median)) {
    return { tps: sp.two_turn.tok_s_median, ttft: sp.two_turn.ttft_s_median ?? null, rateKind: 'two-turn' };
  }
  if (sp.short_benchmark && Number.isFinite(sp.short_benchmark.tok_s_median)) {
    return { tps: sp.short_benchmark.tok_s_median, ttft: sp.short_benchmark.ttft_s_median ?? null, rateKind: 'short-benchmark' };
  }
  return { tps: null, ttft: null, rateKind: null };
}

export function computeHeroLayout(modelsMap, familyColors, runsList = null, { rMin = 124, rMax = 296, rOuter = null } = {}) {
  const t2Passed = new Set();
  const runCounts = new Map();
  if (Array.isArray(runsList)) {
    for (const r of runsList) {
      if (!r || !r.model_id) continue;
      runCounts.set(r.model_id, (runCounts.get(r.model_id) || 0) + 1);
      if (r.suite_id === 't2' && r.status === 'pass') t2Passed.add(r.model_id);
    }
  }

  const allModels = Object.values(modelsMap || {}).filter((m) => m && m.id);
  const planets = allModels.map((m) => {
    const sp = m.speeds || {};
    const ar = sp.agent_run;
    // Orbit and ranking read the agent-run lane only. A one-shot or short-benchmark rate
    // must never be promoted into the agent-run comparison.
    const agentTps = ar && Number.isFinite(ar.tok_s_median) ? ar.tok_s_median : null;
    const sampleSum =
      ((m.speeds && m.speeds.agent_run && m.speeds.agent_run.samples) || 0) +
      ((m.speeds && m.speeds.one_shot && m.speeds.one_shot.samples) || 0) +
      ((m.speeds && m.speeds.two_turn && m.speeds.two_turn.samples) || 0) +
      ((m.speeds && m.speeds.short_benchmark && m.speeds.short_benchmark.samples) || 0);
    const appearances = Math.max(1, runCounts.get(m.id) || sampleSum || 1);
    const family = m.family || 'Other';
    return {
      id: m.id,
      label: m.label || m.id,
      short: shortLabel(m, 34),
      family,
      color: familyColors.get(family) || OTHER_COLOR,
      hasAgentRun: agentTps != null,
      bestTps: agentTps,
      ttft: agentTps != null ? (ar.ttft_s_median ?? null) : null,
      rateKind: agentTps != null ? 'agent-run' : null,
      appearances,
      passed2: t2Passed.has(m.id),
      uncensored: Boolean(m.uncensored),
      vision: Boolean(m.vision && m.vision.supported),
    };
  });

  const ranked = planets.filter((p) => p.hasAgentRun);
  const unranked = planets.filter((p) => !p.hasAgentRun);

  // Group ranked planets by family sorted by count descending (Other last)
  const byFam = new Map();
  for (const p of ranked) {
    if (!byFam.has(p.family)) byFam.set(p.family, []);
    byFam.get(p.family).push(p);
  }
  const famNames = [...byFam.keys()].sort((a, b) => {
    if (a === 'Other') return 1;
    if (b === 'Other') return -1;
    return byFam.get(b).length - byFam.get(a).length || a.localeCompare(b);
  });

  const maxTps = Math.max(20, ...ranked.map((p) => p.bestTps || 0));
  const maxApp = Math.max(2, ...planets.map((p) => p.appearances));
  const totalCount = Math.max(1, ranked.length);

  // Orbital mechanics, as asked: the faster the model, the tighter its orbit, and the
  // shorter its year. Radius is a log-scale function of agent-run tok/s (fastest
  // innermost), and the period follows Kepler's third law (T proportional to r^1.5),
  // so the inner planets visibly lap the outer ones.
  const speedNorm = (tps) => Math.min(1, Math.max(0, Math.log10(1 + (tps || 0)) / Math.log10(1 + maxTps)));
  const radiusFor = (tps) => rMax - speedNorm(tps) * (rMax - rMin);
  const periodFor = (r) => Math.round(9 * Math.pow(r / rMin, 1.5));

  const laid = [];
  const sorted = ranked.slice().sort((a, b) => (b.bestTps || 0) - (a.bestTps || 0));
  sorted.forEach((p, idx) => {
    const baseR = radiusFor(p.bestTps);
    // A few pixels of deterministic spread stops equal-speed models from stacking.
    const jitter = ((idx % 5) - 2) * 2.4;
    const r = Math.min(rMax, Math.max(rMin, baseR + jitter));
    const size = 2.6 + Math.min(4.8, (Math.log1p(p.appearances) / Math.log1p(maxApp)) * 4.8);
    const angle0 = (idx * 137.508) % 360;
    laid.push({ ...p, r, period: periodFor(r), size, angle0, rank: idx + 1 });
  });

  // Speed rings replace family bands: each ring is labelled with the agent-run rate it
  // represents, so the radial axis reads as speed rather than as a family grouping.
  const bands = [];
  const slowest = Math.max(1, Math.min(...ranked.map((p) => p.bestTps || 1)));
  const ringCount = 5;
  for (let i = 0; i < ringCount; i += 1) {
    // Walk the actual speed range, not 0..max: the outer ring is the slowest real
    // model and the inner ring is the fastest, so every label is a rate that exists.
    const norm = i / (ringCount - 1); // 0 = outer/slow, 1 = inner/fast
    const r = rMax - norm * (rMax - rMin);
    const tps = Math.pow(10, norm * Math.log10(1 + maxTps) + (1 - norm) * Math.log10(1 + slowest)) - 1;
    const label = `${fmtRate(tps)} tok/s`;
    bands.push({ family: label, label, r0: r, r1: r, color: null, count: 0, ring: true });
  }

  // Families stay as colour + legend (clicking one dims the rest), not as radii.
  const famCounts = new Map();
  for (const p of planets) famCounts.set(p.family, (famCounts.get(p.family) || 0) + 1);
  const families = [...famCounts.entries()]
    .sort((a, b) => {
      if (a[0] === 'Other') return 1;
      if (b[0] === 'Other') return -1;
      return b[1] - a[1] || a[0].localeCompare(b[0]);
    })
    .map(([family, count]) => ({ family, count, color: familyColors.get(family) || OTHER_COLOR }));

  // Models with no agent-run rate sit on one calm outer ring at a fixed slow period.
  // They are never ranked against the agent-run orbit.
  if (unranked.length) {
    const outer = rOuter != null ? rOuter : Math.min(322, rMax + 24);
    bands.push({ family: 'No agent-run rate', color: OTHER_COLOR, r0: outer, r1: outer, count: unranked.length, noAgent: true });
    unranked.forEach((p, idx) => {
      const angle0 = (idx * 360) / unranked.length;
      const size = 2.2 + Math.min(1.8, (Math.log1p(p.appearances) / Math.log1p(maxApp)) * 1.8);
      laid.push({ ...p, r: outer, period: 150, size, angle0, outer: true, noAgent: true });
    });
  }

  return { planets: laid, bands, families };
}

function fmtRate(v) {
  if (!Number.isFinite(v)) return '\u2014';
  return v >= 10 ? String(Math.round(v)) : v.toFixed(1);
}

// ---------------------------------------------------------------------------
// Hardware / Memory Tiers, Output-Token Summaries & Pareto Frontier Engine
// ---------------------------------------------------------------------------

export const HARDWARE_FILTERS = [
  { id: 'all-local', label: 'All local', desc: 'All local GPU & RAM-offloaded setups' },
  { id: 'le-16gb', label: '≤ 16 GB', desc: 'Fits ≤ 16 GB VRAM' },
  { id: '24gb', label: '24 GB', desc: 'Fits single 24 GB GPU (incl. ≤ 16 GB)' },
  { id: '32gb', label: '32 GB', desc: 'Fits single 32 GB GPU (incl. ≤ 24 GB)' },
  { id: 'dual-48-56gb', label: '48–56 GB / Dual', desc: 'Dual-GPU VRAM setups (48–56 GB)' },
  { id: 'host-offload', label: 'Host-offloaded / RAM', desc: 'GPU + host RAM expert / Engram offload' },
  { id: 'hosted', label: 'Hosted API', desc: 'Cloud API models (no local memory)' },
  { id: 'all', label: 'All (incl. Hosted)', desc: 'Local + hosted API models' },
];

export const AGENTIC_CORE_SUITES = ['t1', 't2', 't3', 't4', 't7', 't8'];
export const HARD_AGENTIC_SUITES = ['t3', 't4', 't7', 't8'];
export const CREATIVE_CORE_SUITES = ['t5', 't6', 't9'];

export function modelMemoryTier(model) {
  if (!model) return '24gb';
  if (model.memory_tier) return model.memory_tier;
  if (model.hosted || model.placement === 'hosted') return 'hosted';
  if (model.placement === 'hybrid-ram' || model.placement === 'cpu-offload') return 'host-offload';
  if (model.gpu_profile === 'dual-3090-v100') return 'dual-48-56gb';
  if (model.gpu_profile === 'v100-32gb') return '32gb';
  if (Number.isFinite(model.memory_gb) && model.memory_gb <= 16) return 'le-16gb';
  return '24gb';
}

export function modelMemoryGb(model) {
  if (!model || model.hosted || modelMemoryTier(model) === 'hosted') return null;
  return Number.isFinite(model.memory_gb) ? model.memory_gb : null;
}

export function matchesHardwareFilter(model, hwFilter) {
  const tier = modelMemoryTier(model);
  if (!hwFilter || hwFilter === 'all') return true;
  if (hwFilter === 'all-local') return tier !== 'hosted';
  if (hwFilter === 'le-16gb') return tier === 'le-16gb';
  if (hwFilter === '24gb') return tier === 'le-16gb' || tier === '24gb';
  if (hwFilter === '32gb') return tier === 'le-16gb' || tier === '24gb' || tier === '32gb';
  if (hwFilter === 'dual-48-56gb') return tier === 'dual-48-56gb';
  if (hwFilter === 'host-offload') return tier === 'host-offload';
  if (hwFilter === 'hosted') return tier === 'hosted';
  return tier === hwFilter;
}

function medianOf(nums) {
  if (!nums.length) return null;
  const s = nums.slice().sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// Normalize a canon run to [0, 100]; ungraded returns null so it never drags down scores.
// Respects canonical status so failed runs (incl. Test 4 regressions with 13/13 hidden checks
// or Test 3 wrong-judgement fails) never normalize to 100%, and partials cap at 80%.
export function normalizeRunScore(run) {
  if (!run || run.status === 'ungraded') return null;
  const st = run.status;
  const sc = run.score;
  const raw = sc && Number.isFinite(sc.value) && Number.isFinite(sc.max) && sc.max > 0
    ? Math.max(0, Math.min(100, (sc.value / sc.max) * 100))
    : null;
  if (st === 'fail' || st === 'timeout' || st === 'error') {
    if (run.metrics && Number(run.metrics.regressions) > 0) return 0;
    return raw != null ? Math.min(40, raw) : 0;
  }
  if (st === 'partial') return raw != null ? Math.min(80, raw) : 50;
  if (raw != null) return raw;
  if (st === 'pass') return 100;
  return null;
}

// Per-model median output tokens & wall time (honestly null when missing).
// Excludes capped (timed_out), harness-aborted (harness_failure), and ungraded runs
// so a 3-hour timeout cap never distorts median token/time budgets.
export function summarizeRunUsage(runs) {
  const toks = [];
  const walls = [];
  let excluded = 0;
  for (const r of runs || []) {
    if (!r || r.status === 'ungraded' || (r.metrics && (r.metrics.timed_out || r.metrics.harness_failure))) {
      excluded++;
      continue;
    }
    const sp = r.speed;
    if (!sp) continue;
    if (Number.isFinite(sp.tokens_out) && sp.tokens_out > 0) toks.push(sp.tokens_out);
    if (Number.isFinite(sp.wall_s) && sp.wall_s > 0) walls.push(sp.wall_s);
  }
  return {
    medianTokensOut: medianOf(toks),
    tokensSamples: toks.length,
    medianWallS: medianOf(walls),
    wallSamples: walls.length,
    totalRuns: (runs || []).length,
    excludedRuns: excluded,
  };
}

// Compute strict non-dominated Pareto frontier points.
// xDir='lower': minimize X (Memory GB, Output Tokens/Task, Time/Task), maximize Y (Score).
// xDir='higher': maximize X (tok/s), maximize Y (Score).
export function computeParetoFrontier(points, xGetter, yGetter, xDir = 'lower') {
  const valid = (points || []).filter((p) => Number.isFinite(xGetter(p)) && Number.isFinite(yGetter(p)));
  const ordered = valid.slice().sort((a, b) => {
    const xa = xGetter(a), xb = xGetter(b);
    if (xa !== xb) return xDir === 'higher' ? (xb - xa) : (xa - xb);
    return yGetter(b) - yGetter(a);
  });
  const frontier = [];
  let bestY = -Infinity;
  for (const p of ordered) {
    const y = yGetter(p);
    if (y > bestY + 1e-9) {
      frontier.push(p);
      bestY = y;
    }
  }
  // Return sorted by ascending X for clean left-to-right SVG polyline drawing
  return frontier.sort((a, b) => xGetter(a) - xGetter(b));
}

function boxOverlapArea(a, b, pad = 2) {
  const ox = Math.min(a.x1 + pad, b.x1) - Math.max(a.x0 - pad, b.x0);
  if (ox <= 0) return 0;
  const oy = Math.min(a.y1 + pad, b.y1) - Math.max(a.y0 - pad, b.y0);
  return oy > 0 ? ox * oy : 0;
}

// Deterministic 2D bounding-box nudging for plotted Pareto frontier labels so nearby winners never collide.
export function placeFrontierLabels(items, bounds, obstacles = [], softObstacles = []) {
  const placed = [];
  const fixedObs = (obstacles || []).map((o) => ({ x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y1 }));
  const softObs = (softObstacles || []).map((o) => ({ x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y1 }));
  const dotObs = (items || []).map((it) => ({
    key: it.key,
    x0: it.cx - 10,
    y0: it.cy - 10,
    x1: it.cx + 10,
    y1: it.cy + 10,
  }));
  const ordered = (items || []).slice().sort((a, b) => (a.cx - b.cx) || (a.cy - b.cy) || String(a.key).localeCompare(String(b.key)));

  const pad = 4;
  const minX = bounds.left + pad;
  const maxX = bounds.right - pad;
  const minY = bounds.top + pad;
  const maxY = bounds.bottom - pad;
  const h = 17;

  const evalCandidate = (it, x0, y0, w, anchor, bias) => {
    const cx0 = Math.max(minX, Math.min(maxX - w, x0));
    const cy0 = Math.max(minY, Math.min(maxY - h, y0));
    const box = { x0: cx0, y0: cy0, x1: cx0 + w, y1: cy0 + h };

    let hardOv = 0;
    for (const prev of placed) hardOv += boxOverlapArea(box, prev.box, 3);
    for (const obs of fixedObs) hardOv += boxOverlapArea(box, obs, 3);

    let fDotOv = 0;
    for (const d of dotObs) fDotOv += boxOverlapArea(box, d, 2);

    let sDotOv = 0;
    for (const s of softObs) sDotOv += boxOverlapArea(box, s, 1);

    const nearX = Math.max(cx0, Math.min(it.cx, cx0 + w));
    const nearY = Math.max(cy0, Math.min(it.cy, cy0 + h));
    const dist = Math.hypot(nearX - it.cx, nearY - it.cy);
    const resolvedAnchor = anchor || (cx0 + w <= it.cx ? 'end' : 'start');
    const x = resolvedAnchor === 'start' ? cx0 : cx0 + w;
    const y = cy0 + h - 4;
    const cost = hardOv * 1e6 + fDotOv * 5000 + sDotOv * 250 + dist * 1.5 + bias;
    return { key: it.key, cx: it.cx, cy: it.cy, text: it.text, x, y, anchor: resolvedAnchor, box, dist, hardOv, fDotOv, sDotOv, cost, leader: dist > 16 };
  };

  const dxSteps = [0, 20, -20, 56, -56, 110, -110, 175, -175];
  const dySteps = [0, 21, -21, 42, -42, 63, -63, 84, -84, 108, -108, 136, -136, 168, -168];

  for (const it of ordered) {
    const text = String(it.text || '');
    const w = Math.max(52, Math.ceil(text.length * 7.0) + 14);
    const item = { ...it, text };
    let best = null;
    const consider = (cand) => { if (!best || cand.cost < best.cost) best = cand; };

    // Fast immediate ring around dot
    const immediate = [
      [it.cx + 12, it.cy - h / 2, 'start', 0],
      [it.cx - 12 - w, it.cy - h / 2, 'end', 1],
      [it.cx + 10, it.cy - 18 - h / 2, 'start', 2],
      [it.cx - 10 - w, it.cy - 18 - h / 2, 'end', 3],
      [it.cx + 10, it.cy + 18 - h / 2, 'start', 4],
      [it.cx - 10 - w, it.cy + 18 - h / 2, 'end', 5],
    ];
    for (const [x0, y0, anchor, bias] of immediate) {
      consider(evalCandidate(item, x0, y0, w, anchor, bias));
    }
    if (best.hardOv > 0 || best.fDotOv > 0 || best.sDotOv > 0) {
      for (const dy of dySteps) {
        for (const dx of dxSteps) {
          consider(evalCandidate(item, it.cx + 12 + dx, it.cy + dy - h / 2, w, 'start', 6));
          consider(evalCandidate(item, it.cx - 12 - w + dx, it.cy + dy - h / 2, w, 'end', 7));
        }
      }
    }
    placed.push(best);
  }
  return placed;
}

// Build Pareto scatter/table dataset with strict harness non-pooling (Oh My Pi vs OpenCode).
export function buildParetoPoints(store, {
  scope = 'agentic',
  hardware = 'all-local',
  harness = 'split',
  engine = 'all',
  family = 'all',
  uncensored = 'all',
  vision = 'all',
  minSuites = 3,
  includeSweeps = false,
  q = '',
} = {}) {
  const runs = store.runs || [];
  const isHardAgentic = scope === 'hard-agentic';
  const isComposite = scope === 'agentic' || isHardAgentic || scope === 'creative';
  const targetSuites = scope === 'agentic'
    ? new Set(AGENTIC_CORE_SUITES)
    : isHardAgentic
      ? new Set(HARD_AGENTIC_SUITES)
      : scope === 'creative'
        ? new Set(CREATIVE_CORE_SUITES)
        : new Set([scope]);
  const isNonAgenticScope = scope === 'creative' || CREATIVE_CORE_SUITES.includes(scope);
  const expectedRateKind = (scope === 'agentic' || isHardAgentic || AGENTIC_CORE_SUITES.includes(scope))
    ? 'agent-run'
    : scope === 't9' ? 'two-turn'
      : (scope === 't5' || scope === 't6') ? 'one-shot'
        : null;

  // Group runs by (model_id, harness_family) so Oh My Pi and OpenCode are NEVER pooled.
  const buckets = new Map();
  for (const r of runs) {
    if (!r || !targetSuites.has(r.suite_id)) continue;
    if (isHardAgentic && r.suite_id === 't3' && r.sub_suite !== '3O') continue;
    if (!includeSweeps && r.tier === 'sweep') continue;
    const hf = (r.harness && r.harness.family) || 'Other';
    if (!isNonAgenticScope) {
      if (harness === 'omp' && hf !== 'Oh My Pi') continue;
      if (harness === 'opencode' && hf !== 'OpenCode') continue;
    }
    const key = `${r.model_id}\u0000${hf}`;
    if (!buckets.has(key)) buckets.set(key, { model_id: r.model_id, harness: hf, runs: [] });
    buckets.get(key).runs.push(r);
  }

  const query = String(q || '').trim().toLowerCase();
  const points = [];
  const hostedRefs = [];

  for (const b of buckets.values()) {
    const m = store.modelOf(b.model_id);
    if (engine !== 'all' && (m.engine_family || 'other') !== engine) continue;
    if (family !== 'all' && m.family !== family) continue;
    if (uncensored === 'yes' && !m.uncensored) continue;
    if (uncensored === 'no' && m.uncensored) continue;
    if (vision === 'yes' && !(m.vision && m.vision.supported)) continue;
    if (vision === 'no' && (m.vision && m.vision.supported)) continue;
    if (query) {
      const hay = `${m.id} ${m.label} ${m.short_label} ${m.family} ${m.quant || ''} ${m.engine || ''} ${b.harness}`.toLowerCase();
      if (!hay.includes(query)) continue;
    }

    // Aggregate per suite (averaging sub-suites like T4 tickets or T8 pagoda+orrery first).
    const bySuiteSub = new Map();
    for (const r of b.runs) {
      const norm = normalizeRunScore(r);
      if (norm == null) continue;
      const subKey = `${r.suite_id}\u0000${r.sub_suite || ''}`;
      const prev = bySuiteSub.get(subKey);
      if (!prev || norm > prev.norm) bySuiteSub.set(subKey, { suite_id: r.suite_id, norm, run: r });
    }
    const bySuite = new Map();
    for (const entry of bySuiteSub.values()) {
      if (!bySuite.has(entry.suite_id)) bySuite.set(entry.suite_id, []);
      bySuite.get(entry.suite_id).push(entry.norm);
    }
    const suitesGraded = bySuite.size;
    if (suitesGraded === 0) continue;
    if (isComposite && suitesGraded < minSuites) continue;

    let scoreSum = 0;
    for (const vals of bySuite.values()) {
      scoreSum += vals.reduce((a, c) => a + c, 0) / vals.length;
    }
    const scorePct = scoreSum / suitesGraded;
    const usage = summarizeRunUsage(b.runs);

    // Rate-kind-disciplined speed summary (excludes timed_out / harness_failure runs,
    // and NEVER pools multiple rate_kinds such as one-shot + two-turn in the creative composite).
    const unflaggedRuns = b.runs.filter((r) => !(r.metrics && (r.metrics.timed_out || r.metrics.harness_failure)));
    const validSpeedRuns = unflaggedRuns.filter((r) => {
      if (!r.speed || !Number.isFinite(r.speed.tok_s)) return false;
      if (expectedRateKind && r.speed.rate_kind !== expectedRateKind) return false;
      return true;
    });
    const speedKinds = new Set(validSpeedRuns.map((r) => r.speed.rate_kind).filter(Boolean));
    const mixedRates = !expectedRateKind && speedKinds.size > 1;
    const resolvedRateKind = expectedRateKind || (speedKinds.size === 1 ? [...speedKinds][0] : (mixedRates ? 'mixed' : null));
    const medianTokS = mixedRates ? null : medianOf(validSpeedRuns.map((r) => r.speed.tok_s));
    const medianTtftS = mixedRates
      ? null
      : medianOf(
          unflaggedRuns
            .filter((r) => r.speed && Number.isFinite(r.speed.ttft_s) && (!resolvedRateKind || r.speed.rate_kind === resolvedRateKind))
            .map((r) => r.speed.ttft_s),
        );
    const passes = b.runs.filter((r) => r.status === 'pass').length;
    const tier = modelMemoryTier(m);
    const memGb = modelMemoryGb(m);

    const pt = {
      key: `${m.id}::${b.harness}`,
      model_id: m.id,
      model: m,
      harness: b.harness,
      scorePct: Math.round(scorePct * 10) / 10,
      suitesGraded,
      runsCount: b.runs.length,
      passes,
      memoryGb: memGb,
      memorySource: m.memory_source || null,
      memoryTier: tier,
      medianTokensOut: usage.medianTokensOut != null ? Math.round(usage.medianTokensOut) : null,
      tokensSamples: usage.tokensSamples,
      medianWallS: usage.medianWallS != null ? Math.round(usage.medianWallS * 10) / 10 : null,
      wallSamples: usage.wallSamples,
      excludedRuns: usage.excludedRuns,
      medianTokS: medianTokS != null ? Math.round(medianTokS * 10) / 10 : null,
      medianTtftS: medianTtftS != null ? Math.round(medianTtftS * 1000) / 1000 : null,
      rateKind: resolvedRateKind,
      isFrontier: false,
    };

    if (tier === 'hosted') hostedRefs.push(pt);
    if (matchesHardwareFilter(m, hardware)) points.push(pt);
  }

  return { points, hostedRefs, isComposite, isNonAgenticScope, expectedRateKind };
}

export class SiteStore {
  constructor(baseUrl = 'data/v2') {
    this.baseUrl = baseUrl;
    this.manifest = null;
    this.models = {};
    this.editorial = null;
    this.showcases = null;
    this.runs = null;
    this.benchmarks = null;
    this.familyColors = new Map();
    this.suiteMap = new Map();
    this._promises = new Map();
    this._runsByModel = null;
    this._runsBySuite = null;
    this._showcasesFlat = null;
    this._showcasesByModel = null;
    this._probesByModel = null;
  }

  async _fetchJson(name) {
    if (this._promises.has(name)) return this._promises.get(name);
    const p = fetch(`${this.baseUrl}/${name}.json`, { credentials: 'omit' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} loading ${name}.json`);
        return res.json();
      })
      .catch((err) => {
        this._promises.delete(name);
        throw err;
      });
    this._promises.set(name, p);
    return p;
  }

  async loadCore() {
    if (this.manifest && this.editorial && Object.keys(this.models).length) return this;
    const [manifest, modelsPayload, editorial] = await Promise.all([
      this._fetchJson('manifest'),
      this._fetchJson('models'),
      this._fetchJson('editorial'),
    ]);
    this.hydrateCore(manifest, modelsPayload, editorial);
    return this;
  }

  hydrateCore(manifest, modelsPayload, editorial) {
    this.manifest = manifest && typeof manifest === 'object' ? manifest : { suites: [], counts: {}, hardware: {}, links: {}, caveats: [] };
    this.models = (modelsPayload && modelsPayload.models && typeof modelsPayload.models === 'object') ? modelsPayload.models : {};
    this.editorial = editorial && typeof editorial === 'object' ? editorial : { picks: {}, findings: [], timeline: [] };
    this.suiteMap = new Map();
    for (const s of this.manifest.suites || []) {
      if (s && s.id) this.suiteMap.set(s.id, s);
    }
    this.familyColors = buildFamilyColors(Object.values(this.models).map((m) => m && m.family));
  }

  async loadShowcases() {
    if (this.showcases) return this.showcases;
    const data = await this._fetchJson('showcases');
    this.hydrateShowcases(data);
    return this.showcases;
  }

  hydrateShowcases(data) {
    const sets = {};
    const flat = [];
    const byModel = new Map();
    const rawSets = (data && data.sets && typeof data.sets === 'object') ? data.sets : {};
    for (const [k, s] of Object.entries(rawSets)) {
      if (!s || typeof s !== 'object') continue;
      const items = (Array.isArray(s.items) ? s.items : [])
        .map((it) => sanitizeShowcaseItem(it, k, s))
        .filter(Boolean);
      sets[k] = { ...s, id: k, items };
      for (const item of items) {
        flat.push(item);
        if (item.model_id) {
          if (!byModel.has(item.model_id)) byModel.set(item.model_id, []);
          byModel.get(item.model_id).push(item);
        }
      }
    }
    this.showcases = {
      ...(data || {}),
      sets,
      pairs: Array.isArray(data && data.pairs) ? data.pairs : [],
    };
    this._showcasesFlat = flat;
    this._showcasesByModel = byModel;
  }

  async loadRuns() {
    if (this.runs) return this.runs;
    const data = await this._fetchJson('runs');
    this.hydrateRuns(data);
    return this.runs;
  }

  hydrateRuns(data) {
    const list = Array.isArray(data && data.runs) ? data.runs.filter((r) => r && typeof r === 'object') : [];
    this.runs = list;
    const byModel = new Map();
    const bySuite = new Map();
    for (const r of list) {
      if (r.model_id) {
        if (!byModel.has(r.model_id)) byModel.set(r.model_id, []);
        byModel.get(r.model_id).push(r);
      }
      if (r.suite_id) {
        if (!bySuite.has(r.suite_id)) bySuite.set(r.suite_id, []);
        bySuite.get(r.suite_id).push(r);
      }
    }
    this._runsByModel = byModel;
    this._runsBySuite = bySuite;
  }

  async loadBenchmarks() {
    if (this.benchmarks) return this.benchmarks;
    const data = await this._fetchJson('benchmarks');
    this.hydrateBenchmarks(data);
    return this.benchmarks;
  }

  hydrateBenchmarks(data) {
    const probes = Array.isArray(data && data.probes) ? data.probes.filter((p) => p && typeof p === 'object') : [];
    const engines = Array.isArray(data && data.engines) ? data.engines.filter((e) => e && typeof e === 'object') : [];
    const tuning = Array.isArray(data && data.tuning) ? data.tuning.filter((t) => t && typeof t === 'object') : [];
    const quality_checks = Array.isArray(data && data.quality_checks) ? data.quality_checks.filter((q) => q && typeof q === 'object') : [];
    this.benchmarks = { ...(data || {}), probes, engines, tuning, quality_checks };
    const byModel = new Map();
    for (const p of probes) {
      if (p.model_id) {
        if (!byModel.has(p.model_id)) byModel.set(p.model_id, []);
        byModel.get(p.model_id).push(p);
      }
    }
    this._probesByModel = byModel;
  }

  modelOf(id) {
    if (id && this.models[id]) return this.models[id];
    return {
      id: id || 'unknown',
      family: 'Other',
      label: id || 'Unknown model',
      short_label: id || 'Unknown',
      missing: true,
      speeds: { agent_run: null, one_shot: null, short_benchmark: null },
    };
  }

  familyColor(family) {
    return this.familyColors.get(family) || OTHER_COLOR;
  }

  suiteOf(id) {
    return this.suiteMap.get(id) || null;
  }

  suites() {
    return (this.manifest && Array.isArray(this.manifest.suites))
      ? this.manifest.suites.slice().sort((a, b) => (a.order || 999) - (b.order || 999))
      : [];
  }

  runsForModel(id) {
    return (this._runsByModel && this._runsByModel.get(id)) || [];
  }

  runsForSuite(suiteId) {
    return (this._runsBySuite && this._runsBySuite.get(suiteId)) || [];
  }

  allShowcases() {
    return this._showcasesFlat || [];
  }

  showcasesForModel(id) {
    return (this._showcasesByModel && this._showcasesByModel.get(id)) || [];
  }

  probesForModel(id) {
    return (this._probesByModel && this._probesByModel.get(id)) || [];
  }

  safeLinks() {
    const out = {};
    for (const [k, v] of Object.entries((this.manifest && this.manifest.links) || {})) {
      if (isRepoUrl(v)) out[k] = v;
    }
    return out;
  }
}
