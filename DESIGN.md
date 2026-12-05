---
version: alpha
name: Peacock Obsidian
description: Dark obsidian-peacock visual identity with luminous jewel-tone accents, museum-brass showcase framing, and strict zero-external-font WCAG AA readability for the Agentic Model Testing site.
colors:
  neutral: "#09111E"
  surface-recessed: "#060B15"
  surface: "#0F1A2B"
  surface-elevated: "#16243B"
  surface-subtle: "#1D2F4A"
  border: "#2B4263"
  on-surface: "#EEF4FA"
  on-surface-muted: "#A9BCD4"
  on-accent: "#07101A"
  primary: "#2CE0CF"
  primary-hover: "#5BF0E2"
  secondary: "#729BFF"
  tertiary: "#F5C754"
  tertiary-hover: "#FFE082"
  amethyst: "#BA96FF"
  orchid: "#FF7EB8"
  status-pass: "#3FE39E"
  status-pass-surface: "#0D2E24"
  status-partial: "#F5BE4F"
  status-partial-surface: "#30230A"
  status-fail: "#FF7A99"
  status-fail-surface: "#361220"
  status-neutral: "#A5B7CE"
  status-neutral-surface: "#1B283C"
  brass-mat: "#0D1626"
  orrery-sun-core: "#FFF6D6"
  orrery-sun-rim: "#C98712"
typography:
  display-lg:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Noto Sans', sans-serif"
    fontSize: 3rem
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  headline-lg:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Noto Sans', sans-serif"
    fontSize: 2rem
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline-md:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Noto Sans', sans-serif"
    fontSize: 1.375rem
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  headline-sm:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Noto Sans', sans-serif"
    fontSize: 1.0625rem
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body-lg:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Noto Sans', sans-serif"
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  body-md:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Noto Sans', sans-serif"
    fontSize: 0.9375rem
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  body-sm:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Noto Sans', sans-serif"
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label-md:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Noto Sans', sans-serif"
    fontSize: 0.75rem
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.1em"
  metric-lg:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: 2rem
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
    fontFeature: "\"tnum\" 1"
  code-sm:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: 0.8125rem
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
    fontFeature: "\"tnum\" 1"
rounded:
  none: 0px
  xs: 4px
  sm: 6px
  md: 10px
  lg: 14px
  xl: 20px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  base: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
  gutter: 16px
  container-max: 1240px
components:
  page-canvas:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    padding: "{spacing.base}"
  nav-bar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-md}"
    padding: "{spacing.md}"
    height: 56px
  nav-tab:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface-muted}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.sm}"
    height: 36px
  nav-tab-hover:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.sm}"
    height: 36px
  nav-tab-active:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.sm}"
    height: 36px
  hero-masthead:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
    typography: "{typography.display-lg}"
    padding: "{spacing.2xl}"
  orrery-stage:
    backgroundColor: "{colors.surface-recessed}"
    textColor: "{colors.orrery-sun-core}"
    typography: "{typography.label-md}"
    rounded: "{rounded.xl}"
    padding: "{spacing.lg}"
  orrery-sun-badge:
    backgroundColor: "{colors.orrery-sun-core}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  orrery-rim-pill:
    backgroundColor: "{colors.orrery-sun-rim}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  card-surface:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: "{spacing.lg}"
  card-surface-hover:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: "{spacing.lg}"
  drawer-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.none}"
    padding: "{spacing.lg}"
    width: 560px
  kpi-tile:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.on-surface}"
    typography: "{typography.metric-lg}"
    rounded: "{rounded.md}"
    padding: "{spacing.base}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
    height: 40px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
    height: 40px
  button-secondary:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
    height: 40px
  button-secondary-hover:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
    height: 40px
  button-brass:
    backgroundColor: "{colors.tertiary}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.sm}"
    height: 36px
  button-brass-hover:
    backgroundColor: "{colors.tertiary-hover}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.sm}"
    height: 36px
  button-play-live:
    backgroundColor: "{colors.brass-mat}"
    textColor: "{colors.tertiary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.sm}"
    height: 34px
  button-play-live-hover:
    backgroundColor: "{colors.tertiary-hover}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.sm}"
    height: 34px
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.sm}"
    height: 40px
  filter-chip:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.on-surface-muted}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  filter-chip-active:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.primary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  chip-category-agentic:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  chip-category-oneshot:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.amethyst}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  chip-speed-agent:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.secondary}"
    typography: "{typography.code-sm}"
    rounded: "{rounded.sm}"
    padding: "{spacing.xs}"
  chip-speed-benchmark:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.on-accent}"
    typography: "{typography.code-sm}"
    rounded: "{rounded.sm}"
    padding: "{spacing.xs}"
  chip-uncensored:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.orchid}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  badge-verdict-pass:
    backgroundColor: "{colors.status-pass-surface}"
    textColor: "{colors.status-pass}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  badge-verdict-partial:
    backgroundColor: "{colors.status-partial-surface}"
    textColor: "{colors.status-partial}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  badge-verdict-fail:
    backgroundColor: "{colors.status-fail-surface}"
    textColor: "{colors.status-fail}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  badge-verdict-neutral:
    backgroundColor: "{colors.status-neutral-surface}"
    textColor: "{colors.status-neutral}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  badge-speed-gain:
    backgroundColor: "{colors.status-pass}"
    textColor: "{colors.on-accent}"
    typography: "{typography.code-sm}"
    rounded: "{rounded.full}"
    padding: "{spacing.xs}"
  showcase-frame:
    backgroundColor: "{colors.brass-mat}"
    textColor: "{colors.on-surface}"
    typography: "{typography.headline-sm}"
    rounded: "{rounded.sm}"
    padding: "{spacing.md}"
  showcase-wall:
    backgroundColor: "{colors.surface-recessed}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.xl}"
    padding: "{spacing.lg}"
  table-header:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.on-surface-muted}"
    typography: "{typography.label-md}"
    padding: "{spacing.sm}"
  table-cell-numeric:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.code-sm}"
    padding: "{spacing.sm}"
  section-header:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
    typography: "{typography.headline-lg}"
    padding: "{spacing.xl}"
  drawer-heading:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.headline-md}"
    padding: "{spacing.base}"
  alert-error:
    backgroundColor: "{colors.status-fail-surface}"
    textColor: "{colors.status-fail}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "{spacing.base}"
  divider:
    backgroundColor: "{colors.border}"
    height: 1px
---

# Peacock Obsidian — Agentic Model Testing Design System

## Overview

Peacock Obsidian is the visual identity for the **Agentic Model Testing** static report site. It pairs an obsidian-peacock dark canvas with luminous jewel-tone accents — teal, sapphire, amethyst, amber-gold, emerald, orchid, and ruby-rose — so dense local-LLM benchmark data feels like a curated observatory and museum exhibit rather than a bare spreadsheet.

- **Audience & purpose:** Engineers, researchers, and local-LLM builders comparing open-weight models on real agent tasks, interactive creative showcases, and inference-engine speed trade-offs.
- **Emotional tone:** High-craft, luminous, scientific, and editorial. Every data visualization carries meaning cleanly at a glance while preserving the site's signature **hero orrery** and **brass museum-mat showcase frames**.
- **Security & performance posture:** Zero external fonts, zero external stylesheets, zero runtime CSS-in-JS. The entire interface runs from self-hosted static files under a strict `default-src 'self'` Content Security Policy.
- **Accessibility contract:** Every foreground/background pair meets or exceeds WCAG 2.1 AA (4.5:1 for normal text), and status colors are **always** paired with explicit text labels and distinct glyphs — never color alone.

## Colors

The palette layers deep peacock-infused obsidian surfaces beneath high-luminance jewel accents tuned for long reading sessions and crisp numeric legibility.

### Canvas & Surfaces

- **Neutral (`#09111E`):** Obsidian-peacock page canvas with subtle top-corner sapphire, teal, and amethyst radial atmospheric washes.
- **Surface Recessed (`#060B15`):** Abyssal well behind the hero orrery, the museum showcase wall, the sandboxed live viewer stage, and the client-side Labyrinth floor canvas.
- **Surface (`#0F1A2B`):** Primary card, navigation bar, table body, and Model Detail Drawer background.
- **Surface Elevated (`#16243B`):** Hover states, sticky table headers, KPI tiles, and elevated control surfaces.
- **Surface Subtle (`#1D2F4A`):** Interactive secondary hover fills and resting filter chips.
- **Border (`#2B4263`):** Structural peacock-slate hairlines and dividers.
- **Brass Mat (`#0D1626`):** Recessed museum mat surrounding every showcase thumbnail and live stage, framed by a thin amber-gold brass hairline (`tertiary`).

### Foreground Ink

- **On Surface (`#EEF4FA`):** Crisp pearl ink for primary copy and tabular metrics (15.76:1 on `surface`, 14.05:1 on `surface-elevated`).
- **On Surface Muted (`#A9BCD4`):** Silver-mist ink for labels, axis ticks, and secondary metadata (9.00:1 on `surface`, 8.03:1 on `surface-elevated`).
- **On Accent (`#07101A`):** Deep obsidian ink placed on luminous jewel fills (buttons, ribbons, speedup pills) to guarantee 6.3:1–17.6:1 contrast.

### Peacock Jewel Accents

- **Primary (`#2CE0CF`) / Primary Hover (`#5BF0E2`):** Luminous peacock teal — the primary interaction color, active navigation indicator, primary CTA fill, and Agentic test category accent.
- **Secondary (`#729BFF`):** Luminous sapphire — speed & throughput badges, secondary chart series, and Agent-Run vs Benchmark speed indicators.
- **Tertiary (`#F5C754`) / Tertiary Hover (`#FFE082`):** Orrery amber-gold / museum brass — showcase mat bevels, Play Live actions, top picks, focus rings (`:focus-visible`), and editorial highlights.
- **Amethyst (`#BA96FF`):** Luminous amethyst — One-Shot creative task category badges and engine A/B primary series.
- **Orchid (`#FF7EB8`):** Peacock orchid — uncensored-model indicator (always paired with the word `uncensored` and, in the hero orrery, a dashed white ring).
- **Orrery Sun Core (`#FFF6D6`) & Orrery Sun Rim (`#C98712`):** Preserved radial gradient stops for the central GPU sun in the hero orrery and display-title sheen.

### Semantic Status Jewels (Never Color Alone)

- **Status Pass (`#3FE39E`) on Status Pass Surface (`#0D2E24`):** 8.86:1 contrast. Always paired with `✓ Pass` or explicit gain text (e.g., `×2.4`).
- **Status Partial (`#F5BE4F`) on Status Partial Surface (`#30230A`):** 9.02:1 contrast. Always paired with `◐ Partial` or `Unverified`.
- **Status Fail (`#FF7A99`) on Status Fail Surface (`#361220`):** 6.72:1 contrast. Always paired with `✕ Fail`, `Hit cap`, or `Timeout`.
- **Status Neutral (`#A5B7CE`) on Status Neutral Surface (`#1B283C`):** 7.25:1 contrast. Always paired with `– Unknown`, `Ungraded`, or the `Other` family bucket (never assigned to a named model family).

## Typography

Zero external webfonts are loaded so the site remains fast, offline-capable, and compliant with strict `default-src 'self'` CSP.

- **System Sans (`display-lg`, `headline-*`, `body-*`, `label-md`):** `system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Noto Sans', sans-serif`. Tight negative tracking (`-0.03em` to `-0.015em`) gives display and view titles crisp architectural presence; body copy sits at `0.9375rem`–`1rem` (`1.55`–`1.6` line height) for effortless scanning.
- **Tabular Monospace (`metric-lg`, `code-sm`):** `ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace` with `font-feature-settings: "tnum" 1`. Used for every tokens/second (`tok/s`), time-to-first-token (`TTFT`), context length, score ratio, engine flag, and case identifier so columns align vertically across tables and charts.
- **Uppercase Labels (`label-md`):** `0.75rem`, weight `600`, `+0.1em` tracking. Reserved for view tabs, table column headers, verdict pills, and section kickers.

## Layout

The application uses a **Centered Fluid Container** capped at `1240px` (`container-max`) with `16px` (`gutter`) horizontal gutters on compact screens and `24px`–`32px` margins on desktop.

- **Spacing rhythm:** Strict `4px` / `8px` geometric scale (`xs: 4px`, `sm: 8px`, `md: 12px`, `base: 16px`, `lg: 24px`, `xl: 32px`, `2xl: 48px`).
- **Sticky top navigation (`56px` height):** Hosts the site identity mark and the five hash-routed views (`#overview`, `#showcases`, `#models`, `#suites`, `#speed`) plus a quick model search trigger.
- **Responsive breakpoints:**
  - **Desktop (`>= 1024px`):** Multi-column bento overview, side-by-side hero copy + orrery, 3–4 column showcase gallery, dense sortable comparison tables, and a right-docked `560px` Model Detail Drawer.
  - **Tablet (`640px`–`1023px`):** Two-column grids, scrollable sticky-first-column tables, and a full-height `480px` slide-over drawer.
  - **Mobile & foldable cover screens (`< 640px`):** Single-column stacked layout with zero horizontal page overflow. Navigation collapses into a horizontally scrollable pill strip (`scroll-snap-type: x proximity`) with `>= 44px` touch targets; multi-column data tables transform into stacked key-value cards via `data-label` headers; the Model Detail Drawer and Live/Labyrinth Viewers expand to full-viewport sheets (`100dvh`).

## Elevation & Depth

Depth is expressed primarily through **tonal obsidian-peacock layering** and **jewel-faceted hairline borders** rather than heavy drop shadows:

1. **Level 0 — Recessed Stage (`surface-recessed`):** Sunken wells (orrery backdrop, gallery wall, sandboxed iframe stage, Labyrinth grid canvas) with an inset `1px` `border` hairline and subtle inner vignette.
2. **Level 1 — Canvas (`neutral`):** Page background with soft, non-distracting peacock radial ambient glows (sapphire, teal, amethyst at <= 14% opacity).
3. **Level 2 — Cards & Panels (`surface`):** Primary containers outlined with a `1px` gradient-masked jewel border (`border` resting, subtle category accent tint at top-left).
4. **Level 3 — Elevated Interactive (`surface-elevated`):** Sticky headers, hovered cards, active nav pills, and KPI tiles lifted by tonal contrast alone.
5. **Level 4 — Overlays & Museum Frames (`drawer-panel`, `showcase-frame`):**
   - **Brass Museum-Mat Frame (preserved signature):** Showcase thumbnails and the live stage sit inside a concentric triple ring — `1px` amber-gold hairline (`tertiary` at 45% opacity), `5px` recessed `brass-mat` surround, and `1px` outer burnished-brass bevel (`orrery-sun-rim` at 30% opacity) — paired with a horizontal gradient brass plaque rule above the card title.
   - **Modal Dialogs & Drawers:** Backed by a `rgba(5, 8, 16, 0.85)` scrim and crisp `1px` `border` edge.

## Shapes

Shapes balance technical precision with tactile clarity:

- **Sharp (`none: 0px`, `xs: 4px`):** Full-edge drawers, focus outlines (`3px solid tertiary`, `3px` offset), recessed museum-mat viewport edges, and 16×16 Labyrinth floor grid cells.
- **Framed (`sm: 6px`):** Museum showcase cards, speed-type chips (`Agent-Run`, `One-Shot`, `Short Bench`), and offline flipbook frame buttons.
- **Engineered (`md: 10px`, `lg: 14px`):** Form inputs, primary/secondary buttons, KPI tiles (`10px`), and main content cards (`14px`).
- **Gallery Well (`xl: 20px`):** Outer recessed showcase wall and hero orrery mount.
- **Pill (`full: 9999px`):** Navigation tabs, verdict chips, category pills, filter chips, `Play Live` buttons, and circular previous/next viewer controls.

## Components

Every component references tokens from the YAML front matter (`{colors.*}`, `{typography.*}`, `{rounded.*}`, `{spacing.*}`). Variant states are defined as flat sibling keys (`-hover`, `-active`).

- **Navigation (`nav-bar`, `nav-tab`, `nav-tab-hover`, `nav-tab-active`):** Five top-level hash tabs with active peacock-teal highlight (`primary` on `surface-elevated`) and `aria-current="page"`.
- **Hero & Orrery (`hero-masthead`, `orrery-stage`, `orrery-sun-badge`, `orrery-rim-pill`):** Preserves the interactive SVG orrery where the GPU is the amber-gold sun (`orrery-sun-core` → `tertiary` → `orrery-sun-rim`), each model family forms an orbital band, orbit speed encodes best `tok/s`, planet radius encodes run count, a halo marks Test 2 passes, and a dashed ring + `uncensored` label marks uncensored models. Respects `prefers-reduced-motion: reduce`.
- **Buttons (`button-primary`, `button-secondary`, `button-brass`, `button-play-live` + `-hover` variants):** Primary actions use peacock teal (`primary` with `on-accent` text, 11.54:1). Secondary actions use `surface-elevated`. Showcase `Play Live` triggers preserve the signature brass-on-dark pill (`tertiary` on `brass-mat`, 11.36:1) flipping to `on-accent` on `tertiary-hover` (14.79:1).
- **Verdict & Category Chips (`badge-verdict-pass`, `badge-verdict-partial`, `badge-verdict-fail`, `badge-verdict-neutral`, `chip-category-agentic`, `chip-category-oneshot`, `chip-uncensored`):** Every verdict pill pairs its emerald/amber/ruby/pewter jewel ink on a matching deep jewel well with both a glyph and text (`✓ Pass`, `◐ Partial`, `✕ Fail`, `– Unknown`).
- **Speed Methodology Chips (`chip-speed-agent`, `chip-speed-benchmark`, `badge-speed-gain`):** Visually and textually distinguish whole-run **Agent-Run** rates (sapphire on elevated surface) from **Short-Benchmark / A/B** probes (solid sapphire with `on-accent` text) and **One-Shot** rates (amethyst), always displaying both `tok/s` and `TTFT` (or `–` when unrecorded).
- **Museum Showcase Cards (`showcase-wall`, `showcase-frame`):** Brass-matted 16:10 (16:9 featured) artwork frames with offline WebP flipbook buttons, petal rubric diagram, score plaque, and `Play Live` / `Inspect Maze` controls.
- **Data Surfaces (`card-surface`, `kpi-tile`, `table-header`, `table-cell-numeric`, `drawer-panel`, `input-field`, `filter-chip`, `alert-error`, `divider`):** Consistent `1px` peacock-slate structure, tabular monospace numbers, and keyboard-accessible focus states.

## Do's and Don'ts

- **Do** always pair every status color with an explicit text label and glyph (`✓ Pass`, `◐ Partial`, `✕ Fail`, `– Unknown`) — never rely on color alone.
- **Do** always separate **Agent-Run**, **One-Shot**, and **Short-Benchmark** speeds with explicit methodology badges, and show both `tok/s` and `TTFT` on every speed card and table row.
- **Do** preserve the brass museum-mat framing on visual showcases and the jewel-toned orbital language on the hero orrery.
- **Do** maintain WCAG 2.1 AA (`>= 4.5:1`) contrast on all text/surface pairs and provide a `3px` `tertiary` (`#F5C754`) `:focus-visible` ring on every interactive control.
- **Do** respect `prefers-reduced-motion: reduce` by pausing the hero orrery orbit and disabling transitions.
- **Don't** load external fonts, scripts, stylesheets, or third-party analytics on the main page — strict `default-src 'self'` CSP is non-negotiable.
- **Don't** inject untrusted model text via `innerHTML` or render model-authored HTML/SVG outside an isolated `<iframe sandbox="allow-scripts" referrerpolicy="no-referrer">` (and render Test 7 Labyrinths strictly from validated static JSON via safe client-side SVG/Canvas).
- **Don't** blend Agent-Run throughput and Short-Benchmark decode probes onto the same unlabeled axis or average them together.
- **Don't** let tables or filter bars force horizontal page scrolling on `< 640px` mobile or foldable cover screens.
- **Don't** assign the neutral pewter color (`status-neutral`) to a named model family; reserve it strictly for `Other` / `Unknown` / ungraded states.
