#!/usr/bin/env node
// Static & runtime-logic checker for the v2 Peacock Obsidian site.
// Validates strict allow-lists, v2 store derivations (real + empty/null/garbage/mutated data),
// client-side Labyrinth 10-rule verifier, strict CSP, zero forbidden DOM/eval APIs,
// zero external URLs, single sandboxed iframe contract, and JS+CSS bundle budget (<= 320 KB).
// Usage: node site/tools/check_site.mjs   (zero dependencies)

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, relative } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '..');
const v2Dir = join(site, 'data', 'v2');

const DOM = await import(pathToFileURL(join(site, 'assets', 'dom.js')).href);
const STORE = await import(pathToFileURL(join(site, 'assets', 'store.js')).href);
const LAB = await import(pathToFileURL(join(site, 'assets', 'labyrinth.js')).href);
const TUNDRA = await import(pathToFileURL(join(site, 'assets', 'views', 'tundra.js')).href);

let failures = 0;
const ok = (cond, msg) => {
  if (cond) console.log(`  ok   ${msg}`);
  else { failures++; console.log(`  FAIL ${msg}`); }
};

console.log('1. allow-lists & formatting');
ok(DOM.isFrameUrl('frames/orrery/t5-qwen3.6-27b/frame-100.webp') && DOM.isFrameUrl('frames/a/b-1.webp'), 'valid frame paths pass');
for (const bad of ['frames/../x.webp', 'frames/a/../b.webp', 'frames/a/..webp', 'frames//a.webp', 'frames/.hidden/a.webp', '/frames/a.webp', 'frames/a.svg', 'https://x/frames/a.webp', 'frames/a b.webp']) {
  ok(!DOM.isFrameUrl(bad), `frame path rejected: ${bad}`);
}
ok(/^\(\?!\.\*\\\.\\\.\)/.test(DOM.FRAME_RE.source.replace(/^\^/, '')), 'FRAME_RE rejects ".." anywhere');
ok(DOM.LIVE_SETS.join() === 'pagoda,agent-pagoda,orrery,agent-orrery', `LIVE_SETS exact: ${DOM.LIVE_SETS.join(', ')}`);

for (const good of [
  'live/pagoda/t6-gemma-4-26b-a4b/page.html',
  'live/orrery/t5-orrery-qwen4-35b-a3b-iq4xs-strata-3090-r1/orrery.svg',
  'live/agent-pagoda/t8-pagoda-abl15-r1/page.html',
  'live/agent-orrery/t8-orrery-uncvllm-r1/orrery.svg',
]) ok(DOM.isLiveUrl(good), `live path accepted: ${good}`);

for (const bad of [
  'live/pagoda/../page.html', 'live/pagoda/a/../b/page.html', '/live/pagoda/a/page.html',
  'https://example.com/live/pagoda/a/page.html', 'javascript:alert(1)', 'data:text/html,hi',
  'live/pagoda/a/page.htm', 'live/orrery/a/page.html', 'live/pagoda/a/orrery.svg',
  'live/agent-pagoda/a/orrery.svg', 'live/agent-orrery/a/page.html', 'live/labyrinth/a/labyrinth.json',
  'live/lantern/a/page.html', 'live/pagoda/a/page.html?x=1', '', null, 42,
]) ok(!DOM.isLiveUrl(bad), `live path rejected: ${String(bad)}`);

ok(DOM.isOrreryImgUrl('live/orrery/t5-a/orrery.svg') && DOM.isOrreryImgUrl('live/agent-orrery/t8-a/orrery.svg'), 'orrery static SVG img allow-list accepts orrery.svg only');
ok(!DOM.isOrreryImgUrl('live/pagoda/t6-a/page.html') && !DOM.isOrreryImgUrl('live/orrery/../x/orrery.svg'), 'orrery static SVG img rejects HTML and traversal');

ok(DOM.isLabyrinthUrl('live/labyrinth/t7-labyrinth-qwen4-35b-a3b-iq4xs-strata-3090-oc-r1/labyrinth.json'), 'valid labyrinth JSON path passes');
for (const bad of ['live/labyrinth/../x/labyrinth.json', 'live/labyrinth/a/page.html', '/live/labyrinth/a/labyrinth.json', 'https://x/live/labyrinth/a/labyrinth.json', '']) {
  ok(!DOM.isLabyrinthUrl(bad), `labyrinth path rejected: ${bad || '(empty)'}`);
}
ok(DOM.isLiveUrl('live/tundra/neon/baseline/canvas-plain/index.html'), 'tundra canvas path accepted by live allow-list');
for (const bad of ['live/tundra/../a/b/index.html', 'live/tundra/a/b/index.html', 'live/tundra/a/b/c/other.html', 'live/tundra/a/b/c/index.html?x=1']) {
  ok(!DOM.isLiveUrl(bad), `tundra live path rejected: ${bad}`);
}

for (const good of [DOM.REPO_PREFIX, `${DOM.REPO_PREFIX}/`, `${DOM.REPO_PREFIX}/blob/main/docs/x.md`, `${DOM.REPO_PREFIX}#readme`]) {
  ok(DOM.isRepoUrl(good), `repo URL accepted: ${good.slice(DOM.REPO_PREFIX.length) || '(root)'}`);
}
for (const bad of [`${DOM.REPO_PREFIX}-evil`, `${DOM.REPO_PREFIX}/a/../b`, 'https://github.com/alexderz/other', 'http://github.com/alexderz/agentic-model-testing', '']) {
  ok(!DOM.isRepoUrl(bad), `repo URL rejected: ${bad || '(empty)'}`);
}

const series = DOM.colorSeries(24);
ok(new Set(series).size === 24 && series.slice(0, 8).join() === DOM.JEWELS.join(), '24 generated family/engine colors are unique and start with Peacock Obsidian jewels');
ok(DOM.fmtTtft(0.41) === '410 ms' && DOM.fmtTtft(2.4) === '2.40 s' && DOM.fmtTtft(null) === '—', 'fmtTtft formats ms/s and renders — for null');
ok(DOM.fmtTokens(48276) === '48.3K' && DOM.fmtTokens(1250000) === '1.25M' && DOM.fmtTokens(null) === '—', 'fmtTokens formats K/M and renders — for null');
ok(DOM.fmtMemGb(18.7, 'measured-vram', true) === '18.7 GB (measured VRAM)' && DOM.fmtMemGb(null) === '—', 'fmtMemGb formats GB with provenance and — for null');

console.log('2. v2 store derivations, router & client-side labyrinth verifier');
const readJson = (f) => JSON.parse(readFileSync(join(v2Dir, f), 'utf8'));
const manifest = readJson('manifest.json');
const models = readJson('models.json');
const editorial = readJson('editorial.json');
const showcases = readJson('showcases.json');
const runs = readJson('runs.json');
const benchmarks = readJson('benchmarks.json');

const store = new STORE.SiteStore();
store.hydrateCore(manifest, models, editorial);
store.hydrateShowcases(showcases);
store.hydrateRuns(runs);
store.hydrateBenchmarks(benchmarks);

ok(Object.keys(store.models).length === manifest.counts.models, `store loaded ${Object.keys(store.models).length} models`);
ok(store.runs.length === manifest.counts.runs, `store loaded ${store.runs.length} runs`);
ok(store.allShowcases().length === manifest.counts.showcases, `store loaded ${store.allShowcases().length} showcases`);
const frameCount = store.allShowcases().reduce((n, s) => n + s.frames.length, 0);
const liveCount = store.allShowcases().filter((s) => s.live_url).length;
const labCount = store.allShowcases().filter((s) => s.labyrinth_url).length;
ok(frameCount === manifest.counts.frames, `all ${frameCount} frame URLs survived FRAME_RE allow-list`);
ok(liveCount === manifest.counts.playable_live, `all ${liveCount} live URLs survived LIVE_RE allow-list`);
ok(labCount === manifest.counts.labyrinths, `all ${labCount} labyrinth URLs survived LABYRINTH_RE allow-list`);
ok(store.benchmarks.probes.length === manifest.counts.probes && store.benchmarks.engines.length === manifest.counts.engines && store.benchmarks.tuning.length === manifest.counts.tuning, 'store loaded probes, engines, tuning, and quality checks');

const hero = STORE.computeHeroLayout(store.models, store.familyColors, store.runs);
// Orbital mechanics: the radial axis is speed (fastest innermost), plus one outer ring
// for models with no agent-run rate, and the period must shrink as the radius does.
const rankedPlanets = hero.planets.filter((p) => !p.noAgent).sort((a, b) => b.bestTps - a.bestTps);
const innermost = rankedPlanets[0];
const outermost = rankedPlanets[rankedPlanets.length - 1];
ok(hero.planets.length === Object.keys(store.models).length && hero.families.length > 0,
  `hero orrery layout computed ${hero.planets.length} planets across ${hero.families.length} families`);
ok(innermost.r < outermost.r && innermost.period < outermost.period,
  `hero orbits follow speed: fastest ${Math.round(innermost.bestTps)} tok/s at r=${Math.round(innermost.r)} (${innermost.period}s), slowest ${Math.round(outermost.bestTps)} tok/s at r=${Math.round(outermost.r)} (${outermost.period}s)`);
ok(hero.bands.some((b) => b.noAgent) && hero.bands.filter((b) => b.ring).length >= 4,
  'hero draws speed rings and a separate outer ring for models with no agent-run rate');

// Hash routing & v1 legacy redirects
ok(STORE.parseHash('').view === 'overview' && STORE.parseHash('#frontier').view === 'frontier' && STORE.parseHash('#showcases').view === 'showcases', 'primary hash routes parse');
ok(STORE.parseHash('#pareto').view === 'frontier', 'pareto alias redirects to frontier');
ok(STORE.parseHash('#model/qwen4-35b-a3b-iq4xs-strata-3090').modelId === 'qwen4-35b-a3b-iq4xs-strata-3090', 'model drawer hash parses');
ok(STORE.parseHash('#showcase/orrery/ergo-t5-orrery-r1').showcaseCase === 'ergo-t5-orrery-r1', 'showcase deep-link parses');
ok(STORE.parseHash('#compare').view === 'models' && STORE.parseHash('#ab').view === 'speed' && STORE.parseHash('#test3').suiteId === 't3' && STORE.parseHash('#picks').view === 'overview', 'v1 legacy anchors redirect cleanly');
ok(STORE.parseHash('#canvases').view === 'canvases', 'canvases hash route parses');

// Tundra teaching-canvas matrix: one 9x3x3 grid, every cell resolves to a real file,
// blind mode relabels rows only, and the view uses a grid (no dropdown selectors).
console.log('2b. Tundra teaching-canvas matrix');
const tundraCatalog = JSON.parse(readFileSync(join(site, 'live', 'tundra', 'catalog.json'), 'utf8'));
const tundraSrc = readFileSync(join(site, 'assets', 'views', 'tundra.js'), 'utf8');
ok(tundraCatalog.models.length === 9 && tundraCatalog.skills.length === 3 && tundraCatalog.prompts.length === 3, 'tundra catalog defines 9 models x 3 skills x 3 prompts');
const tundraKeys = tundraCatalog.cells.map((c) => `${c.model}|${c.skill}|${c.prompt}`);
ok(tundraCatalog.cells.length === 81 && new Set(tundraKeys).size === 81, 'tundra grid has exactly 81 unique cells (one canvas per cell)');
const tundraMissingFiles = [];
for (const c of tundraCatalog.cells) {
  if (c.canvas) {
    if (!DOM.isLiveUrl(c.canvas) || !existsSync(join(site, c.canvas))) tundraMissingFiles.push(c.canvas);
  }
  if (c.phone) {
    if (!DOM.isFrameUrl(c.phone) || !existsSync(join(site, c.phone))) tundraMissingFiles.push(c.phone);
  }
  if (c.status === 'no-artifact' && (c.canvas || c.phone)) tundraMissingFiles.push(`no-artifact:${c.model}/${c.skill}/${c.prompt}`);
  if (c.status !== 'no-artifact' && !c.canvas) tundraMissingFiles.push(`missing-canvas:${c.model}/${c.skill}/${c.prompt}`);
}
ok(tundraMissingFiles.length === 0, `every tundra cell resolves to an on-disk canvas and phone shot (${tundraCatalog.cells.filter((c) => c.canvas).length} canvases, ${tundraCatalog.cells.filter((c) => c.phone).length} shots)${tundraMissingFiles.length ? ': ' + tundraMissingFiles.slice(0, 3).join(', ') : ''}`);
const publicNames = tundraCatalog.models.map((m) => m.label);
const forbiddenName = new RegExp(['strata', 'maya', 'gsq', 'iq[1-4]', 'her' + 'mes', 'ti' + 'tan', 'sa' + 'turn', 'plu' + 'to', '3090'].join('|'), 'i');
ok(publicNames.every((n) => !forbiddenName.test(n)), `tundra row labels are public model names only (${publicNames.join(', ')})`);
const blindLabels = tundraCatalog.models.map((m) => TUNDRA.blindLabel(tundraCatalog, m.id));
ok(new Set(blindLabels).size === 9 && blindLabels.every((l) => /^Model [A-I]$/.test(l)), `blind mode relabels the 9 rows Model A..I uniquely (${blindLabels.join(', ')})`);
ok(tundraCatalog.blind_perm.length === 9 && [...tundraCatalog.blind_perm].sort((a, b) => a - b).join() === '0,1,2,3,4,5,6,7,8', 'blind permutation is a bijection');
ok(!/<select\b|createElement\(['"]select|el\(['"]select/i.test(tundraSrc), 'tundra view uses the grid only (no model/skill/task dropdown)');
ok(/sandbox:\s*'allow-scripts'/.test(tundraSrc) && /referrerpolicy:\s*'no-referrer'/.test(tundraSrc), 'tundra canvas iframe is sandboxed allow-scripts with no-referrer');
ok(/setAttribute\('src',\s*'about:blank'\)/.test(tundraSrc), 'tundra canvas iframe is blanked on close');

// Pareto frontier, hardware filters & strict Oh My Pi vs OpenCode non-pooling
const pfAll = STORE.buildParetoPoints(store, { scope: 'agentic', hardware: 'all-local', harness: 'split', minSuites: 3 });
const pfMemFrontier = STORE.computeParetoFrontier(pfAll.points, (p) => p.memoryGb, (p) => p.scorePct, 'lower');
ok(pfAll.points.length > 0 && pfMemFrontier.length > 0, `Pareto agentic dataset built (${pfAll.points.length} local setups, ${pfMemFrontier.length} memory-frontier winners)`);
ok(pfMemFrontier.every((p, i) => i === 0 || (p.memoryGb >= pfMemFrontier[i - 1].memoryGb && p.scorePct > pfMemFrontier[i - 1].scorePct)), 'Pareto frontier is strictly monotonic in score along ascending memory');
const pfOmp = STORE.buildParetoPoints(store, { scope: 'agentic', hardware: 'all', harness: 'omp', minSuites: 1 });
const pfOc = STORE.buildParetoPoints(store, { scope: 'agentic', hardware: 'all', harness: 'opencode', minSuites: 1 });
ok(pfOmp.points.length > 0 && pfOmp.points.every((p) => p.harness === 'Oh My Pi'), `Oh My Pi filter returns only omp runs (${pfOmp.points.length} setups)`);
ok(pfOc.points.length > 0 && pfOc.points.every((p) => p.harness === 'OpenCode'), `OpenCode filter returns only OpenCode runs (${pfOc.points.length} setups)`);
const splitKeys = new Set(STORE.buildParetoPoints(store, { scope: 'agentic', hardware: 'all', harness: 'split', minSuites: 1 }).points.map((p) => p.key));
const ompModels = new Set(pfOmp.points.map((p) => p.model_id));
const ocModels = new Set(pfOc.points.map((p) => p.model_id));
const overlapMid = [...ompModels].find((id) => ocModels.has(id));
ok(!overlapMid || (splitKeys.has(`${overlapMid}::Oh My Pi`) && splitKeys.has(`${overlapMid}::OpenCode`)), `overlapping model (${overlapMid || 'none'}) stays split by harness (never pooled)`);
const pf24 = STORE.buildParetoPoints(store, { scope: 'agentic', hardware: '24gb', harness: 'split', minSuites: 1 });
ok(pf24.points.length > 0 && pf24.points.every((p) => p.memoryTier === 'le-16gb' || p.memoryTier === '24gb'), `24 GB hardware filter restricts to <=24 GB VRAM (${pf24.points.length} setups)`);
// Higher-is-better Pareto frontier (throughput) must step down in score as speed rises (monotone ascending X => descending Y)
const pfSpeedFrontier = STORE.computeParetoFrontier(pfAll.points, (p) => p.medianTokS, (p) => p.scorePct, 'higher');
ok(pfSpeedFrontier.length > 0 && pfSpeedFrontier.every((p, i) => i === 0 || (p.medianTokS >= pfSpeedFrontier[i - 1].medianTokS && p.scorePct < pfSpeedFrontier[i - 1].scorePct)),
  `higher-is-better throughput Pareto frontier is strictly non-dominated (${pfSpeedFrontier.length} winners)`);
// summarizeRunUsage must exclude timed_out / harness_failure runs
const uCheck = STORE.summarizeRunUsage([
  { status: 'pass', metrics: { timed_out: false, harness_failure: false }, speed: { tokens_out: 10000, wall_s: 100 } },
  { status: 'fail', metrics: { timed_out: true, harness_failure: false }, speed: { tokens_out: 900000, wall_s: 10800 } },
  { status: 'fail', metrics: { timed_out: false, harness_failure: true }, speed: { tokens_out: 500, wall_s: 20 } },
]);
ok(uCheck.medianTokensOut === 10000 && uCheck.medianWallS === 100 && uCheck.excludedRuns === 2, 'summarizeRunUsage excludes timed_out and harness_failure runs');
// Creative composite (T5/T6 one-shot + T9 two-turn) must never pool different rate_kinds into a single medianTokS
const pfCreative = STORE.buildParetoPoints(store, { scope: 'creative', hardware: 'all-local', harness: 'split', minSuites: 2 });
const mixedCreative = pfCreative.points.filter((p) => p.rateKind === 'mixed');
ok(mixedCreative.length > 0 && mixedCreative.every((p) => p.medianTokS === null && p.medianTtftS === null),
  `creative composite refuses to pool one-shot + two-turn speeds (${mixedCreative.length} mixed-lane setups kept null)`);
// Top-expanded error-log Y-scale: exact boundaries, strict monotonicity, generous 80..100% separation
ok(Math.abs(DOM.topExpandedY(0)) < 1e-9 && Math.abs(DOM.topExpandedY(100) - 1) < 1e-9, 'topExpandedY maps 0% -> 0 and 100% -> 1');
const ySamples = [0, 25, 50, 70, 80, 85, 90, 95, 98, 100].map((v) => DOM.topExpandedY(v));
ok(ySamples.every((v, i) => i === 0 || v > ySamples[i - 1]) && DOM.topExpandedY(80) < 0.45 && DOM.topExpandedY(90) > 0.5,
  `topExpandedY is strictly monotonic and allocates ${Math.round((1 - DOM.topExpandedY(80)) * 100)}% of height to 80–100%`);
// Hard Agentic scope (T3O + T4 + T7 + T8): excludes T3G/T1/T2/one-shots and preserves harness separation
const pfHard = STORE.buildParetoPoints(store, { scope: 'hard-agentic', hardware: 'all-local', harness: 'split', minSuites: 3 });
ok(pfHard.points.length > 0 && pfHard.isComposite && !pfHard.isNonAgenticScope && pfHard.expectedRateKind === 'agent-run',
  `Hard Agentic (T3O + T4 + T7 + T8) built (${pfHard.points.length} local setups, agent-run lane)`);
ok(pfHard.points.every((p) => p.suitesGraded >= 3 && p.suitesGraded <= 4), 'Hard Agentic suitesGraded stays within [3, 4]');
const t3gOnlyStore = new STORE.SiteStore();
t3gOnlyStore.hydrateCore({ suites: [] }, { models: { m1: { id: 'm1', label: 'M1', family: 'Test', memory_tier: '24gb', memory_gb: 20 } } }, {});
t3gOnlyStore.hydrateRuns({
  runs: [
    { id: 'r-t3g', suite_id: 't3', sub_suite: '3G', model_id: 'm1', status: 'pass', tier: 'canon', harness: { family: 'Oh My Pi' }, score: { value: 12, max: 12 } },
    { id: 'r-t3o', suite_id: 't3', sub_suite: '3O', model_id: 'm1', status: 'fail', tier: 'canon', harness: { family: 'Oh My Pi' }, score: { value: 2, max: 12 } },
  ],
});
const hardT3Check = STORE.buildParetoPoints(t3gOnlyStore, { scope: 'hard-agentic', hardware: 'all-local', harness: 'split', minSuites: 1 });
ok(hardT3Check.points.length === 1 && hardT3Check.points[0].scorePct < 20, 'Hard Agentic includes T3O only and excludes T3G');
// Frontier label bounding-box anti-overlap placement stays inside bounds with zero label collisions (even in tight top-left corner clusters)
const clustered = [
  { key: 'a', cx: 68, cy: 46, text: '★ Alpha-35B-A3B Q4_K' },
  { key: 'b', cx: 74, cy: 49, text: '★ Beta-27B IQ4_XS' },
  { key: 'c', cx: 80, cy: 52, text: '★ Gamma-30B QAT' },
  { key: 'd', cx: 85, cy: 55, text: '★ Delta-Mini FITQ 4.70' },
  { key: 'e', cx: 882, cy: 48, text: '★ Epsilon-Edge-Right' },
];
const bounds = { left: 62, right: 894, top: 42, bottom: 412 };
const softDots = [{ x0: 88, y0: 42, x1: 102, y1: 56 }];
const placed = STORE.placeFrontierLabels(clustered, bounds, [], softDots);
let labelOverlap = false;
for (let i = 0; i < placed.length; i++) {
  for (let j = i + 1; j < placed.length; j++) {
    const a = placed[i].box, b = placed[j].box;
    if (Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0)) labelOverlap = true;
  }
}
const allInBounds = placed.every((p) => p.box.x0 >= bounds.left && p.box.x1 <= bounds.right && p.box.y0 >= bounds.top && p.box.y1 <= bounds.bottom);
ok(placed.length === clustered.length && !labelOverlap && allInBounds, 'placeFrontierLabels separates tightly clustered corner frontier winners cleanly inside plot bounds');
// Status-disciplined score normalization: canonical fails/regressions and partials must never inflate to 100%
ok(STORE.normalizeRunScore({ status: 'fail', score: { value: 13, max: 13 }, metrics: { regressions: 1 } }) === 0,
  'normalizeRunScore gives 0% to a failed Test 4 run with a regression even at 13/13 hidden checks');
ok(STORE.normalizeRunScore({ status: 'fail', score: { value: 12, max: 12 }, metrics: {} }) === 40,
  'normalizeRunScore caps non-regression failed runs at 40%');
ok(STORE.normalizeRunScore({ status: 'partial', score: { value: 12, max: 12 } }) === 80,
  'normalizeRunScore caps partial runs at 80%');
const badFailNorm = store.runs.filter((r) => ['fail', 'timeout', 'error'].includes(r.status) && (
  STORE.normalizeRunScore(r) > 40 || (r.metrics && Number(r.metrics.regressions) > 0 && STORE.normalizeRunScore(r) !== 0)
));
const badPartialNorm = store.runs.filter((r) => r.status === 'partial' && STORE.normalizeRunScore(r) > 80);
ok(badFailNorm.length === 0 && badPartialNorm.length === 0,
  `across all ${store.runs.length} real runs, zero failed runs exceed 40% (0% on regressions) and zero partials exceed 80%`);
const t4RegRun = store.runs.find((r) => r.id === 't4-config-timeouts-museglimmer-unc-lora-3090-r1');
ok(!t4RegRun || STORE.normalizeRunScore(t4RegRun) === 0,
  't4-config-timeouts-museglimmer-unc-lora-3090-r1 (fail, 1 regression, 13/13 hidden) normalizes to 0%');

// Defensive mutation resilience (empty, null, garbage, unknown suite/model/evil paths)
try {
  const emptyStore = new STORE.SiteStore();
  emptyStore.hydrateCore(null, null, null);
  emptyStore.hydrateShowcases(null);
  emptyStore.hydrateRuns(null);
  emptyStore.hydrateBenchmarks(null);
  STORE.computeHeroLayout(emptyStore.models, emptyStore.familyColors, emptyStore.runs);
  ok(emptyStore.modelOf('ghost').missing === true, 'null/empty data hydrates cleanly without throwing');
} catch (err) {
  ok(false, `null/empty hydration threw: ${err.message}`);
}

try {
  const weirdStore = new STORE.SiteStore();
  weirdStore.hydrateCore({ suites: [{ id: 't99', number: '99', name: 'Future', display_kind: 'brand-new' }], links: { evil: `${DOM.REPO_PREFIX}-evil` } }, { models: {} }, {});
  weirdStore.hydrateShowcases({
    sets: {
      orrery: {
        items: [{ case: 'evil', model_id: 'ghost', live_url: 'javascript:alert(1)', frames: [{ url: '../etc/passwd.webp' }] }],
      },
    },
  });
  const sc = weirdStore.allShowcases()[0];
  ok(sc && sc.live_url === null && sc.frames.length === 0 && Object.keys(weirdStore.safeLinks()).length === 0, 'malicious showcase/link payloads stripped at hydration');
} catch (err) {
  ok(false, `weird mutation hydration threw: ${err.message}`);
}

// Client-side Test 7 Labyrinth verifier on Qwen4 10/10 maze
const q4LabPath = join(site, 'live', 'labyrinth', 't7-labyrinth-qwen4-35b-a3b-iq4xs-strata-3090-oc-r1', 'labyrinth.json');
const q4Lab = JSON.parse(readFileSync(q4LabPath, 'utf8'));
ok(LAB.validateLabyrinthSchema(q4Lab), 'Qwen4 Test 7 labyrinth passes client schema check');
const q4Analysis = LAB.analyzeLabyrinth(q4Lab);
ok(q4Analysis.rules.every((r) => r.pass), `Qwen4 Test 7 labyrinth passes all 10 client verifier rules (route ${q4Analysis.routeLen} steps, ${q4Analysis.floorChanges} floor changes)`);

console.log('3. source security, CSP & size budget');
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (!['frames', 'data', 'tools', 'live'].includes(name)) walk(p);
    } else if (/\.(html|js|mjs|css|svg)$/.test(name)) {
      files.push(p);
    }
  }
};
walk(site);

const forbidden = [
  /\binnerHTML\b/,
  /\bouterHTML\b/,
  /insertAdjacentHTML/,
  /document\.write/,
  /\beval\s*\(/,
  /new\s+Function\s*\(/,
  /\bon[a-z]+\s*=\s*["']/i,
  /javascript:/i,
];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const rel = relative(site, f);
  const stripped = src.replace(/\/\/.*$/gm, '');
  const hits = forbidden.filter((re) => re.test(stripped));
  ok(hits.length === 0, `${rel}: zero forbidden DOM/eval patterns${hits.length ? ` (${hits.join(' ')})` : ''}`);
  const urls = [...src.matchAll(/https?:\/\/[^\s"'<>)]+/g)]
    .map((m) => m[0])
    .filter((u) => !u.startsWith(DOM.REPO_PREFIX) && !u.startsWith('http://www.w3.org/'));
  ok(urls.length === 0, `${rel}: zero external URLs${urls.length ? ` (${urls.join(', ')})` : ''}`);
}

const domSrc = readFileSync(join(site, 'assets', 'dom.js'), 'utf8');
ok(/rel:\s*'noopener noreferrer'/.test(domSrc) && /target:\s*'_blank'/.test(domSrc), 'dom.js external links use rel="noopener noreferrer" target="_blank"');
ok(/node\.tagName === 'IFRAME' \? isLiveUrl\(s\) : \(isFrameUrl\(s\) \|\| isOrreryImgUrl\(s\)\)/.test(domSrc), 'dom.js enforces strict iframe live allow-list and img frame/orrery-svg allow-list');

const html = readFileSync(join(site, 'index.html'), 'utf8');
const csp = (html.match(/Content-Security-Policy"\s+content="([^"]*)"/) || [])[1] || '';
ok(csp === "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'self'; form-action 'none'", 'index.html carries exact strict CSP');
ok(!/<script(?![^>]*\bsrc=)/.test(html) && !/<style/.test(html) && !/\sstyle="/.test(html), 'index.html has zero inline scripts, styles, or style attributes');
ok(!/<iframe/.test(html), 'index.html has zero static iframes');

const viewerSrc = readFileSync(join(site, 'assets', 'viewer.js'), 'utf8');
ok(/sandbox:\s*'allow-scripts'/.test(viewerSrc) && /referrerpolicy:\s*'no-referrer'/.test(viewerSrc) && /loading:\s*'lazy'/.test(viewerSrc), 'viewer.js creates iframe with sandbox="allow-scripts", referrerpolicy="no-referrer", loading="lazy"');
ok(/setAttribute\('src',\s*'about:blank'\)/.test(viewerSrc) && /removeChild\(f\)/.test(viewerSrc), 'viewer.js blanks src to about:blank and removes iframe on teardown');

const labSrc = readFileSync(join(site, 'assets', 'labyrinth.js'), 'utf8');
ok(!/<iframe|createElement\(['"]iframe/i.test(labSrc), 'labyrinth.js renders natively with zero iframes');

const forbiddenSandboxTokens = ['allow-same-origin', 'allow-top-navigation', 'allow-popups', 'allow-forms', 'allow-modals', 'allow-downloads', 'allow-pointer-lock', 'allow-presentation', 'allow-orientation-lock'];
for (const tok of forbiddenSandboxTokens) {
  ok(files.every((f) => !readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '').includes(tok)), `no site source grants ${tok}`);
}

const assetFiles = files.filter((f) => /\.(js|css)$/.test(f) && !f.endsWith('tokens.theme.css'));
const totalBytes = assetFiles.reduce((sum, f) => sum + statSync(f).size, 0);
// Budget raised from 260 KB -> 320 KB for the interactive Pareto Frontier view + hardware/token filters.
// Budget raised from 320 KB -> 380 KB for the Tundra teaching-canvas matrix view.
const budgetKB = 380;
ok(totalBytes <= budgetKB * 1024, `JS + CSS shipped total ${(totalBytes / 1024).toFixed(1)} KB (<= ${budgetKB} KB across ${assetFiles.length} files)`);

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
