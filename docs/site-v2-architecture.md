# Agentic Model Testing Site v2 — UX & Information Architecture Blueprint

This document defines the public information architecture, view routing, interactive viewer contracts, speed-reporting rules, responsive layout behavior, and security invariants for the v2 static-JSON redesign of the **Agentic Model Testing** site. Visual tokens and component primitives are normatively defined in [DESIGN.md](../DESIGN.md) and exported to [site/assets/tokens.dtcg.json](../site/assets/tokens.dtcg.json) and [site/assets/tokens.theme.css](../site/assets/tokens.theme.css).

---

## 1. Architectural Principles

- **Static, data-driven renderer:** The entire site renders client-side from `site/data/v2/*.json` (`manifest`, `models`, `runs`, `showcases`, `benchmarks`, `editorial`) plus same-origin static assets (`site/frames/`, `site/live/`, and static Test 7 labyrinth JSON files). Adding models, runs, findings, or showcases requires regenerating the v2 JSON only — no HTML, CSS, or JS edits. The legacy `bakeoff-site/1` snapshot now lives in `data-src/` and is build input only; it is never deployed.
- **Peacock Obsidian identity:** Dark obsidian-peacock surfaces (`#09111E`, `#0F1A2B`, `#16243B`) paired with luminous jewel accents (peacock teal, sapphire, amber-gold, amethyst, emerald, orchid, ruby-rose). Preserves the existing **hero orrery** and **brass museum-mat showcase frames**.
- **Accessible by construction:** Every text/surface pair meets WCAG 2.1 AA (`>= 4.5:1`); status colors are **always** paired with explicit text labels and distinct glyphs (`✓ Pass`, `◐ Partial`, `✕ Fail`, `– Unknown`).
- **Zero external runtime dependencies:** Vanilla ES modules, system sans-serif + tabular monospace font stacks, and strict `default-src 'self'` CSP.

---

## 2. Hash-Routed Information Architecture

Navigation is driven entirely by URL hashes so every view and model card is bookmarkable, back-button friendly, and works cleanly on static hosts (GitHub Pages) without server rewrite rules.

### Primary Views (5 Top-Level Routes)

| Route | Nav Label | Primary Purpose | Data Sources in `data/v2/*.json` |
| --- | --- | --- | --- |
| `#overview` | **Overview** | Landing dashboard: hero masthead, interactive GPU **Hero Orrery**, headline KPIs, top Overall & Uncensored picks, suite summary cards, key findings, project timeline, hardware spec plate, and method/caveats footer. | `manifest`, `editorial`, `models` |
| `#showcases` | **Showcases** | Museum wall of visual & generative outputs with preserved **brass museum-mat frames**, offline WebP flipbooks, petal rubric scores, One-Shot → Agent paired uplift charts, and launchers for both the **Live Sandboxed Viewer** (Tests 5, 6, 8, 10) and **Test 7 Labyrinth Viewer**. | `showcases`, `editorial`, `models` |
| `#models` | **Models** | Unified searchable directory and sortable comparison matrix across every model, family pick, quant/engine setup, context/KV configuration, and per-test scorecard (`T1`–`T10`). Clicking any model opens `#model/<id>`. | `models`, `runs`, `editorial` |
| `#suites` | **Suites** | Suite-by-suite deep dive (`#suites` or `#suites/<test-id>`): task definition, grading rules, run ledger, Test 2 Rust compiler struggle strip (`errors_per_kloc`), Test 3 3G vs 3O MCP/API fact pips & 12-point rubric, and Test 7 10-rule labyrinth results. | `manifest`, `runs`, `showcases` |
| `#speed` | **Speed** | Dedicated throughput & latency center enforcing strict visual and structural separation of **Agent-Run**, **One-Shot**, and **Short-Benchmark / Engine A/B** measurements (always showing `tok/s` and `TTFT`), plus engine capability & tuning cards. | `runs`, `benchmarks` |

### Overlay Route: Model Detail Drawer (`#model/<id>`)

- **Trigger:** Clicking any model row in `#models`, any planet in the `#overview` Hero Orrery, any pick card, or any model name in `#suites` / `#speed` / `#showcases`.
- **Routing behavior:** Opening `#model/<id>` slides a right-docked drawer (`580px` desktop, full-viewport `100dvh` sheet below `640px`) over the active primary view without destroying scroll position or filters. Deep-linking directly to `#model/<id>` renders `#overview` behind the drawer. Closing restores the previous primary view hash.
- **Drawer anatomy:**
  1. **Header:** Model short name, family jewel chip, architecture, quant, engine, vision badge, uncensored chip (if applicable), and close button.
  2. **Three-Lane Speed Summary:** Side-by-side tabular cards strictly separating **Agent-Run**, **One-Shot**, and **Short-Benchmark** speeds (`tok/s` + `TTFT`, or `–` if unrecorded), plus recorded context length and KV cache type.
  3. **Per-Test Scorecard:** Compact status pills (color + glyph + label) across every suite the model attempted, clicking through to the matching run or showcase.
  4. **Run & Showcase Ledger:** All `runs`, `test3`, `oneshots`, and `labyrinth` entries for that model, including direct `Play Live` / `Inspect Maze` buttons and collapsible grader notes.
- **Accessibility:** `role="dialog"`, `aria-modal="true"`, focus trap (`Tab` / `Shift+Tab`), `Esc` to close, and focus restoration to the triggering element.

### Legacy Hash Compatibility

Existing v1 deep links redirect cleanly to their v2 equivalents:

- `#picks`, `#machine`, `#findings`, `#timeline`, `#caveats` → `#overview` (scrolling to the corresponding section)
- `#oneshots`, `#agent` → `#showcases`
- `#compare` → `#models`
- `#tests`, `#struggle`, `#test3` → `#suites`
- `#runs`, `#ab` → `#speed`

---

## 3. Dual Interactive Viewers

### A. Live Sandboxed Viewer (Tests 5, 6, 8, 10 — Pagoda HTML & Orrery SVG)

Used whenever a user clicks **Play Live** on a brass-matted showcase card or inside the Model Detail Drawer.

- **Layout:** Full-viewport `<dialog>` (`100dvh`) with top bar (title, position counter, close button), recessed stage (`surface-recessed`) framed in the brass museum mat, right-hand metadata/rubric/offline-strip sidebar (`300px`–`360px` desktop), and footer prev/next controls (`←` / `→` keyboard stepping, `Esc` closes).
- **Strict allow-list:** Only paths matching `^live/(?:(?:pagoda|agent-pagoda)/[A-Za-z0-9._-]+/page\.html|(?:orrery|agent-orrery)/[A-Za-z0-9._-]+/orrery\.svg)$` with zero `..` segments receive a `Play Live` trigger.
- **Opaque-origin iframe sandbox:** Created lazily on open as:
  ```html
  <iframe sandbox="allow-scripts" referrerpolicy="no-referrer" loading="lazy" tabindex="-1"></iframe>
  ```
  Never grants `allow-same-origin`, `allow-top-navigation`, `allow-popups`, `allow-forms`, or `allow-modals`.
- **Single-instance lifecycle:** Before stepping to another piece or closing the dialog, `iframe.src` is set to `about:blank` and the element is removed from the DOM so at most one WebGL or animated SVG context is ever active.
- **Safe SVG fitting:** Orrery SVG dimensions (`width`/`height` or `viewBox`) are read via same-origin text fetch and regex inspection of the root `<svg>` tag only — never parsed into the host DOM.
- **Provenance notice:** Always displays *"Unedited model output, byte for byte, running inside an opaque-origin sandbox."*

### B. Safe Client-Side Test 7 Labyrinth Viewer (`bakeoff-labyrinth/1`)

Test 7 produces a deterministic three-floor `16 × 16` maze specification (`format: "bakeoff-labyrinth/1"`) containing `title`, `cells[3][16][16]` (each cell encoding openings from `N`, `S`, `E`, `W`, `U`, `D`), `checkpoints[4]` (`name`, `floor`, `x`, `z`), and `palette` (wall material per floor). Because the artifact is pure structured data, the v2 site renders it natively without executing any model code.

- **Zero code execution:** Fetches validated static JSON matching a strict relative path allow-list (`^live/labyrinth/[A-Za-z0-9._-]+/labyrinth\.json$`, zero `..`). Validates schema shape (`format === "bakeoff-labyrinth/1"`, 3 floors × 16 rows × 16 strings of unique `[NSEWUD]` letters, 4 bounded checkpoints, strings sanitized via `textContent`) before drawing to native SVG / Canvas2D. No `<iframe>`, no `eval`, no `innerHTML`.
- **Interactive stage controls:**
  - **Floor View Selector:** `Floor 0` (bottom), `Floor 1` (middle), `Floor 2` (top), or `All 3 Floors` synced overview (stacked vertically on mobile, 3-up on desktop). Each floor header displays its wall material from `palette`.
  - **Toggleable Overlays:**
    - **Entrance & Exit:** Entrance at `(F0, x=0, z=0, W)` and Exit at `(F2, x=15, z=15, E)` with clear text markers.
    - **Stair Links (`U` / `D`):** Distinct brass/teal icons showing destination floor; hovering or focusing a stair highlights its partner cell on the adjacent floor.
    - **Checkpoints (`CP1`–`CP4`):** Numbered badges in route order with hover/click tooltips showing the model's checkpoint names.
    - **Solution Path (Client-Side BFS):** Computes the exact entrance-to-exit path in the browser, rendering a luminous teal/gold trail with an optional step-through cursor (disabled by default under `prefers-reduced-motion: reduce`).
    - **Topology Highlights:** Optional shading for route junctions (`>= 3` openings) and dead ends (`1` opening).
- **Read-Only 10-Rule Verifier Sidebar:** Runs deterministic client-side checks mirroring `verify.py` and displays explicit pass/fail pills (`✓` / `✕` + text) for all 10 rules: opening symmetry, perfect-maze reachability (`768 / 768` cells, zero loops), stair placement & count (`3–6` per floor pair, off outer ring, non-adjacent), route length (`>= 250`, extra credit `>= 320`), floor changes (`>= 4`, extra credit `>= 6`), checkpoint floor sequence (`0 → 2 → 1 → 2`) & spacing (`>= 30` moves), route junctions (`>= 45`), dead ends (`>= 120`), max straight corridor (`<= 5`), and 3 distinct valid materials.
- **Fallback for failed/unexported runs:** Runs without a `labyrinth.json` file still display their 5-part rubric (`A`–`E`), hidden-seed note, `tok/s`, `TTFT`, wall time, and timeout/finish status cleanly without a viewer button.

---

## 4. Speed & Latency Reporting Discipline

Throughput varies dramatically between sustained multi-turn agent loops, single-turn completions, and short decode probes. The UI enforces two unbreakable rules everywhere speed appears:

1. **Always report both `tok/s` and `TTFT`:** Every speed tile, chart tooltip, table row, and drawer summary displays both throughput (`tok/s`) and time to first token (`TTFT` in `s` or `ms`). When historical data lacks a recorded `TTFT` (`null`), the UI renders `–` with an explicit `"not recorded"` label rather than omitting the column or inventing a value.
2. **Strict three-lane separation (never blended or averaged across lanes):**

| Lane | Badge Token & Label | Scope & Meaning | Required Context Fields |
| --- | --- | --- | --- |
| **Agent-Run** | `chip-speed-agent` (`Agent-Run`) | Whole-run average across multi-turn tool calls, prompt-cache hits/misses, and compactions (`runs[]`, `test3[]`, `agent-orrery`, `agent-pagoda`, `labyrinth`). | Harness identity (`OpenCode`, `Pi`, etc.), context length, KV cache type, wall minutes, compactions. |
| **One-Shot** | `chip-category-oneshot` (`One-Shot`) | Single-reply creative generation speed (`orrery`, `pagoda`). | Reply tokens, wall seconds, finish reason (`stop` vs `length` cap). |
| **Short-Benchmark** | `chip-speed-benchmark` (`Short Bench`) | Controlled engine A/B decode & prefill micro-probes (`ab[]`, `engines[].speeds[]`). | Engine version, flag variant (`same flags`, MTP/n-gram drafting), decode `tok/s`, prefill `tok/s` / `TTFT`, VRAM MiB. |

In `#speed`, the three lanes live in separate sections/tabs with distinct axes and legends so a 150 tok/s short probe can never visually dwarf or masquerade as a 60 tok/s full-run agent score.

---

## 5. Responsive & Foldable-Phone Layout (`< 640px`)

The layout targets three breakpoints with **zero horizontal page overflow** at every viewport width down to `320px` (compact phones and narrow foldable cover displays):

| Breakpoint | Target Devices | Layout Behavior |
| --- | --- | --- |
| `>= 1024px` | Desktop & wide monitors | `1240px` max container; side-by-side hero copy + `520px` orrery; 3–4 column showcase grid; dense multi-column tables with sticky headers; right-docked `580px` Model Detail Drawer; split stage + sidebar viewers. |
| `640px`–`1023px` | Tablets & unfolded foldables | 2-column grids; horizontally scrollable comparison tables with sticky model-name column; `580px` slide-over drawer; 2-up or stacked viewer layout depending on aspect ratio. |
| `< 640px` | Mobile & foldable cover screens | **Single-column vertical stacking** throughout; zero horizontal page scroll. |

### Mobile & Foldable Cover Rules (`< 640px`)

- **Navigation bar:** Sticky compact top bar (`56px`) with a single-row horizontally scrollable tab strip (`scroll-snap-type: x proximity`, `scrollbar-width: none`) and `>= 44px × 36px` touch targets; active tab auto-scrolls into view on route change.
- **Tables → Stacked Key-Value Cards:** Every multi-column data table (`#models`, `#suites`, `#speed`) hides `<thead>` below `640px` and renders each `<tr>` as a `card-surface` block where each `<td>` pairs its `data-label` uppercase caption on the left with tabular monospace values on the right.
- **Filter bars:** Reflow into a compact collapsible `"Filters"` toggle showing active filter count, expanding into full-width `40px`-tall selects/inputs (`gap: 10px`) so filters never crowd out the first result.
- **Hero Orrery & Charts:** The orrery scales to `min(100%, 340px)` centered above its wrapped family legend; speed ladders and A/B rows tighten label columns to `120px`–`140px` or stack the model label above the full-width bar track.
- **Full-Viewport Sheets (`100dvh`):** The Model Detail Drawer, Live Sandboxed Viewer, and Test 7 Labyrinth Viewer open as full-screen sheets. Viewers split vertically into a `50dvh` interactive stage on top and a scrollable facts/rubric/verifier panel below, keeping close, floor-switch, and prev/next buttons within thumb reach.
- **Fold / Unfold Resilience:** Viewport transitions trigger `ResizeObserver` to refit SVG/Canvas stages cleanly without resetting hash state, reloading running iframes, or dropping Labyrinth overlay toggles.

---

## 6. CSP & Security Invariants

1. **Strict Host CSP (`site/index.html`):**
   ```
   default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'self'; form-action 'none'
   ```
2. **Zero external resources on the host page:** No third-party fonts, stylesheets, scripts, icons, or analytics. All typography uses local system sans and tabular monospace stacks.
3. **No unsafe DOM sinks:** Never use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, or `eval`. Every string from `site/data/v2/*.json` or `labyrinth.json` is inserted via `textContent` or validated DOM helper attributes.
4. **Strict URL & path allow-lists:**
   - Offline frames: relative `frames/<safe-segments>.webp`, rejecting `..`, leading dots, and `//`.
   - Live pieces: explicit set + filename allow-list (`LIVE_RE`), only assignable to a sandboxed `<iframe>`.
   - Labyrinth JSON: explicit `live/labyrinth/<case>/labyrinth.json` allow-list, parsed with `JSON.parse` and schema-validated before SVG/Canvas drawing.
   - External links: restricted to the public repository prefix (`https://github.com/alexderz/agentic-model-testing`), opened with `rel="noopener noreferrer"`.
5. **Opaque-origin execution boundary:** Model-written HTML/SVG pieces execute strictly inside `<iframe sandbox="allow-scripts" referrerpolicy="no-referrer">` and are torn down (`about:blank` + removal) on navigation or close. Note that some legacy model-written pieces load third-party assets solely inside that opaque sandbox: pagoda pages may fetch `three.js` from `cdn.jsdelivr.net`, and some older pages also load Google Fonts from `fonts.googleapis.com` / `fonts.gstatic.com`. This was already true before the v2 rebuild; the host page itself makes zero external network requests.
6. **Public-repository hygiene:** Build and check scripts enforce that no personal surnames, internal hostnames, private RFC 1918 / mesh IP addresses, local server filesystem paths, internal issue IDs, or unpublished internal test suites ever enter published JSON or documentation.
