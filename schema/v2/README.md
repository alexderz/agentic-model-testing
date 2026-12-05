# Static JSON Schema v2 (`schema/v2/`)

Schema version **`2.0.0`** defines the versioned static JSON data contract powering the public `agentic-model-testing` site. Every schema file is **JSON Schema Draft 2020-12** (`https://json-schema.org/draft/2020-12/schema`) and is designed so adding new models, runs, visual showcases, or entire test suites requires **zero HTML edits**.

---

## 1. File Map

| File | Emitted artifact | Role |
| --- | --- | --- |
| `manifest.schema.json` | `site/data/v2/manifest.json` | Top-level metadata, build provenance, counts, extensible `suites[]` registry, current dual-GPU hardware plate, repo links, caveats, and file manifest. |
| `models.schema.json` | `site/data/v2/models.json` | Canonical model & serving-setup catalog. Every `model_id` referenced anywhere in `runs`, `showcases`, `benchmarks`, or `editorial` **must** exist here — **zero grey Unknowns**. |
| `runs.schema.json` | `site/data/v2/runs.json` | Unified run table across all allow-listed suites (`t1`–`t11`, `t2t`, and future extensible suites). Preserves harness identity, separates `rate_kind`, reports `tok_s` + `ttft_s`/`ttft_p90_s`, and separates `canon` from `sweep` rows. |
| `showcases.schema.json` | `site/data/v2/showcases.json` | Visual gallery index (`orrery`, `pagoda`, `agent-orrery`, `agent-pagoda`, `labyrinth`, and future sets) with strict path allow-lists for frames, sandboxed live iframes, and labyrinth JSON payloads, plus paired one-shot-vs-agent comparisons. |
| `labyrinth.schema.json` | `site/live/labyrinth/<case>/labyrinth.json` | Strict structural validator for `bakeoff-labyrinth/1` Test 7 showcase mazes (3×16×16 cell grid, opening letters, ordered checkpoint floors `[0, 2, 1, 2]`, and the 22-block wall palette). |
| `benchmarks.schema.json` | `site/data/v2/benchmarks.json` | Short-benchmark speed probes (`probes[]`, migrated from `ab[]`), engine profiles (`engines[]`), tuning rules (`tuning[]`), and quality checks (`quality_checks[]`, migrated from `deep.json`). |
| `editorial.schema.json` | `site/data/v2/editorial.json` | Curated synthesis: `picks` (`overall`, `daily_drivers`, `uncensored`, `best_per_test`, `families`), `findings[]`, and chronological `timeline[]`. |
| `curation.schema.json` | `data-src/curation.json` | Small, human/agent-editable curation overlay controlling suite allow-listing, suite metadata, case renames, pilot/invalid exclusions, canon-vs-sweep tiers, standing score overrides, harness normalization, model metadata patches, and editorial picks. |

---

## 2. Core Data Invariants

1. **Referential integrity (zero grey Unknowns):**
   - Every `model_id` in `runs.json`, `showcases.json`, `benchmarks.json`, and `editorial.json` must resolve to an entry in `models.json` whose `id` matches its map key.
   - Every `suite_id` in `runs.json`, `showcases.json`, and `editorial.json` must resolve to an entry in `manifest.json` `suites[]` AND appear in `curation.json` `suite_allowlist`.
2. **Strict rate-kind separation + mandatory speed axes:**
   - Every speed block declares `rate_kind`: `"agent-run"` (end-to-end agent throughput including tool turns), `"one-shot"` (single direct generation), `"two-turn"` (draft plus edit reply, Test 9), or `"short-benchmark"` (isolated prompt/decode serving probe such as the Test 11 multistream scaling rows).
   - `tok_s` is the canonical whole-run rate: the canon value when it reconciles with `tokens_out / wall_s`, else `tokens_out / wall_s`. A proxy or engine stream decode rate is kept separately as `decode_tok_s` (with `decode_source`) and never published as the whole-run rate.
   - Both `tok_s` and `ttft_s` (plus `ttft_p90_s` where measured across agent turns) are carried as first-class fields (`null` only when legacy historical rows did not log TTFT).
   - `models.json` aggregates `speeds` into four separate slots (`agent_run`, `one_shot`, `two_turn`, `short_benchmark`) so short-benchmark numbers can never silently bleed into agent-run rankings.
   - **Capped and infra-aborted runs never become speed samples.** Every run carries `metrics.timed_out` (the harness wall-clock cap ended it: Test 4 canon `timed_out`, or a note stating the cap) and `metrics.harness_failure` (SIGKILL / exit 137 / sandbox OOM on a row that was never graded). A flagged run keeps its ledger row, `wall_s` and `tokens_out` — so the table and showcase still show it, labelled — but publishes `tok_s: null`, keeps `decode_tok_s` when known, and is excluded from every `models.json` speed median. A truncated budget has no publishable whole-run rate.
3. **Preserved harness identity:**
   - Every run carries `harness: { family, version, entry_mode, raw }`, distinguishing `OpenCode`, `Oh My Pi`, `Pi`, `T3 Code`, `Direct HTTP`, `SoloDLC`, and `One-shot Runner`. New agent tests enter through T3 Code (OpenCode underneath) and retain both their entry mode and underlying harness version.
4. **Canon vs. Sweep separation:**
   - Every run is tagged `tier: "canon"` (primary leaderboard row) or `tier: "sweep"` (secondary repeat, quantization ablation, or multi-slot stress sweep). Pilot, dry-run, setup-retry, and infra-invalid rows are deterministically excluded before emission via `curation.json` `exclusions`.
5. **Strict public-repo safety & security allow-lists:**
   - Frame paths must match `^frames/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+\.webp$` with no `..`.
   - Live sandboxed iframe URLs must match `^live/(?:(?:pagoda|agent-pagoda)/[A-Za-z0-9._-]+/page\.html|(?:orrery|agent-orrery)/[A-Za-z0-9._-]+/orrery\.svg)$` with no `..`.
   - Labyrinth payloads must match `^live/labyrinth/[A-Za-z0-9._-]+/labyrinth\.json$` with no `..` and validate against `labyrinth.schema.json`.
   - Repository links must stay within `https://github.com/alexderz/agentic-model-testing`.
   - Only suites explicitly listed in `curation.json` `suite_allowlist` are ever ingested; private or unlisted local suites are skipped by default.

---

## 3. Adding a New Suite, Test, or Model Without Touching UI Code

### Adding a new model or serving setup
1. Add or update the model's metadata in `data-src/curation.json` under `model_overrides.<model_id>` (with `family`, `label`, `base`, `arch`, `engine`, `quant`, `ctx`, `kv`, `kind`, `uncensored`, `vision`, and optional `doc_url`).
2. Re-run the v2 builder. The model automatically joins `models.json`, receives a stable jewel-tone color from its `family` without shifting existing family colors, and resolves cleanly across every chart, filter, and showcase card.

### Adding a new test suite (e.g., `t13`)
1. Append the suite ID to `suite_allowlist` in `data-src/curation.json`.
2. Add a suite entry to `suites[]` in `data-src/curation.json` with:
   - `id`, `number`, `name`, `kind`, `rate_kind_default`, `what`, `graded`, `score_scale`, and `order`;
   - `display_kind`: pick an existing renderer archetype (`agent-table`, `mcp-audit`, `ticket-matrix`, `visual-gallery`, `labyrinth`, `story-rubric`, `workflow-pagoda`, `multistream-scaling`, `rubric-table`, or `generic-table`).
3. Emit its runs into `runs.json` with `suite_id: "<id>"` and suite-specific fields inside `metrics{}`.
4. **Zero HTML or JS edits are needed:** the UI reads `manifest.json` `suites[]` dynamically and dispatches rendering by `display_kind` (falling back to `generic-table` for any unfamiliar archetype).
5. If the new suite produces a new interactive HTML/SVG live file type, update the explicit live-path allow-list in `showcases.schema.json` and the site security checker only after reviewing the artifact format.

---

## 4. How Schema v2 Resolves the Historical `history.json` Boundary Issue

Under the v1 pipeline (`bakeoff-site/1`):
- `reports/dashboard/data.json` was frozen at `2026-10-15`.
- `site/data/history.json` was a hand-mined incremental overlay that stopped at `2026-12-01` and acted as a manual gate for agent runs (`t1`, `t2`, `t2t`, `t3`, `t4`, `t7`, `t8`, `t9`, `t10`, `t11`).
- Automated refreshes could append new one-shot rows (`t5`/`t6`) directly from canon TSVs, while newer graded agent rows were held back waiting for a manual `history.json` mining boundary.
- Meanwhile, 74+ model IDs referenced in `oneshots` had no catalog record in `models`, and `site/data/deep.json` was copied into `bakeoff.json` without being rendered.

Under the v2 canon-to-JSON pipeline:
1. **Immutable historical baseline (zero data loss):** The builder first loads the frozen historical layers (`reports/dashboard/data.json`, `data-src/history.json`, `data-src/deep.json`, and existing `oneshots/*/grades.tsv`) so every previously published run, struggle metric, probe, finding, timeline entry, and editorial note is preserved verbatim.
2. **Direct canon ingestion across all allow-listed suites:** The builder then reads every allow-listed canon grade table (`t1`–`t11` and `t2t`) directly from the read-only lab canon, normalizes case IDs (`case_renames`), drops excluded pilots/setup-retries/invalids (`exclusions`), classifies `canon` vs. `sweep` (`tier_rules`), and upserts into the unified `runs.json` keyed by canonical `(suite_id, id)`. Existing historical enrichments (such as legacy Rust struggle telemetry or hand-written notes) are preserved when merging rather than overwritten with blanks.
3. **Deterministic curation overlay:** `data-src/curation.json` applies standing editorial rules on every build — including locked score overrides (such as the 2026-11-10 standing decision keeping Test 7 Defiance and unpruned Flash-Next at `10/10`), harness normalization, complete model catalog synthesis (eliminating grey Unknowns), updated dual-GPU hardware metadata, and active daily-driver picks.
4. **Unified validation & privacy gate:** Every emitted file is validated against `schema/v2/*.schema.json`, checked for 100% referential integrity (`model_id`, `suite_id`, frame/live file existence), and passed through the public-repo privacy filter before landing on `main`.

Because agent runs now flow directly from canon TSVs into `runs.json` on every build — while historical `history.json` rows remain as the preserved pre-cutoff archive — the manual `history.json` boundary disappears permanently.
