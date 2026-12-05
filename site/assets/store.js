// Static JSON v2 store, caching loader, pure derivation engine, and hash router.
// Zero external dependencies. Runs both in browser and in Node (for check_site.mjs).
import {
  buildFamilyColors, OTHER_COLOR, isFrameUrl, isLiveUrl, isLabyrinthUrl, isRepoUrl, shortLabel,
} from './dom.js';

export const PRIMARY_VIEWS = ['overview', 'showcases', 'models', 'suites', 'speed'];

export const LEGACY_REDIRECTS = {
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
