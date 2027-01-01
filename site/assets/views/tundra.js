// Tundra-on-Ampere Teaching Canvas Matrix (#canvases).
// One grid: rows are models (public names only), columns are the three prompts
// grouped under three UI skills, so every canvas is exactly one cell. Clicking a
// cell opens that canvas in a sandboxed iframe and shows its phone screenshot.
// Blind mode relabels the row names only (Model A, Model B, ...); the grid stays.

import { el, clear, isLiveUrl, isFrameUrl } from '../dom.js';

const CATALOG_URL = 'live/tundra/catalog.json';
const BLIND_LETTERS = 'ABCDEFGHI'.split('');

export function blindLabel(catalog, modelId) {
  const idx = catalog.models.findIndex((m) => m.id === modelId);
  if (idx < 0) return 'Model';
  const slot = catalog.blind_perm.indexOf(idx);
  return `Model ${BLIND_LETTERS[slot < 0 ? idx : slot]}`;
}

export function renderTundraView(mount) {
  const container = el('div', { class: 'container tundra-view' });
  mount.appendChild(container);

  const state = {
    blind: false,
    catalog: null,
    dialog: null,
    frame: null,
    trigger: null,
    titleEl: null,
    statusEl: null,
    sideEl: null,
    stageEl: null,
  };

  let disposed = false;

  async function load() {
    const res = await fetch(CATALOG_URL, { credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status} loading tundra catalog`);
    const catalog = await res.json();
    if (disposed) return cleanup;
    state.catalog = catalog;
    draw();
    return cleanup;
  }

  function modelText(id) {
    if (!state.blind) {
      const m = state.catalog.models.find((x) => x.id === id);
      return m ? m.label : id;
    }
    return blindLabel(state.catalog, id);
  }

  function draw() {
    clear(container);
    const cat = state.catalog;
    const cellKey = (m, s, p) => `${m}|${s}|${p}`;
    const cellMap = new Map(cat.cells.map((c) => [cellKey(c.model, c.skill, c.prompt), c]));
    const artistCount = cat.cells.filter((c) => c.canvas).length;
    const missingCount = cat.cells.filter((c) => !c.canvas).length;
    const passCount = cat.cells.filter((c) => c.status === 'pass').length;
    const failCount = cat.cells.filter((c) => c.status === 'fail').length;

    const rowNameEls = [];
    const cellButtons = [];

    // Header
    const kicker = el('p', { class: 'kicker' }, 'Public Teaching-Canvas Matrix · Tundra on Ampere (RTX 3090 / SM86)');
    const h1 = el('h1', {}, cat.title);
    const intro = el('p', { class: 'sub-copy tundra-intro' }, cat.description);
    const counts = el('p', { class: 'muted tundra-counts' },
      `${cat.models.length} builders × ${cat.skills.length} skills × ${cat.prompts.length} prompts = ${cat.cells.length} cells: `
      + `${artistCount} canvases (${passCount} pass, ${failCount} phone-overflow fail) and ${missingCount} without an artifact.`);
    const legend = el('div', { class: 'tundra-legend', role: 'group', 'aria-label': 'Cell status legend' },
      el('span', { class: 'tundra-key st-pass' }, el('i', { class: 'tundra-dot', 'aria-hidden': 'true' }), 'Pass'),
      el('span', { class: 'tundra-key st-fail' }, el('i', { class: 'tundra-dot', 'aria-hidden': 'true' }), 'Fail · phone overflow'),
      el('span', { class: 'tundra-key st-no-artifact' }, el('i', { class: 'tundra-dot', 'aria-hidden': 'true' }), 'No artifact'));

    const blindBtn = el('button', { type: 'button', class: 'btn btn-sm tundra-blind', 'aria-pressed': 'false' }, 'Blind labels: Off');
    blindBtn.addEventListener('click', () => {
      state.blind = !state.blind;
      blindBtn.setAttribute('aria-pressed', String(state.blind));
      blindBtn.textContent = `Blind labels: ${state.blind ? 'On' : 'Off'}`;
      for (const r of rowNameEls) r.span.textContent = modelText(r.id);
      for (const b of cellButtons) b.el.setAttribute('aria-label', `${modelText(b.model)} — ${b.skill} — ${b.prompt}: ${b.status}. Open canvas.`);
      if (state.dialog && state.dialog.open && state.active) updateDialogTitle(state.active);
    });

    container.append(
      el('header', { class: 'tundra-head' },
        kicker, h1, intro, counts,
        el('div', { class: 'tundra-toolbar' }, legend, blindBtn),
      ),
    );

    // Matrix
    const table = el('table', { class: 'tundra-matrix' });
    table.appendChild(el('caption', { class: 'sr' }, 'Teaching canvas matrix: one row per model, one column per skill and prompt'));
    const colgroup = el('colgroup', {}, el('col', { class: 'tundra-col-model' }));
    for (const s of cat.skills) {
      for (let i = 0; i < cat.prompts.length; i++) colgroup.appendChild(el('col', { class: 'tundra-col-cell' }));
    }
    table.appendChild(colgroup);

    const headRow1 = el('tr', {},
      el('th', { class: 'tundra-model-head tundra-corner', scope: 'col', rowSpan: '2' }, 'Model'));
    for (const s of cat.skills) {
      headRow1.appendChild(el('th', { class: 'tundra-skill-head', scope: 'colgroup', colSpan: String(cat.prompts.length) },
        el('span', { class: 'tundra-skill-name' }, s.label),
        s.summary ? el('span', { class: 'tundra-skill-sub' }, s.summary) : null));
    }
    const headRow2 = el('tr', {});
    for (const s of cat.skills) {
      for (const p of cat.prompts) {
        const th = el('th', { class: 'tundra-prompt-head', scope: 'col', title: p.desc || p.label }, p.label);
        headRow2.appendChild(th);
      }
    }
    table.appendChild(el('thead', {}, headRow1, headRow2));

    const tbody = el('tbody');
    cat.models.forEach((m) => {
      const tr = el('tr', { class: 'tundra-row' });
      const nameSpan = el('span', { class: 'tundra-model-name' }, m.label);
      tr.appendChild(el('th', { class: 'tundra-model-head', scope: 'row' }, nameSpan));
      rowNameEls.push({ id: m.id, span: nameSpan });

      for (const s of cat.skills) {
        for (const p of cat.prompts) {
          const c = cellMap.get(cellKey(m.id, s.id, p.id));
          const td = el('td', { class: 'tundra-td' });
          if (c && c.canvas && isLiveUrl(c.canvas)) {
            const btn = el('button', {
              type: 'button',
              class: 'tundra-cell',
              'data-status': c.status,
              'aria-label': `${m.label} — ${s.label} — ${p.label}: ${c.label}. Open canvas.`,
            });
            if (c.phone && isFrameUrl(c.phone)) {
              btn.appendChild(el('img', {
                class: 'tundra-thumb',
                src: c.phone,
                alt: '',
                loading: 'lazy',
                decoding: 'async',
              }));
            } else {
              btn.appendChild(el('span', { class: 'tundra-thumb tundra-thumb-noimg', 'aria-hidden': 'true' }, 'No phone shot'));
            }
            btn.appendChild(el('span', { class: `tundra-status st-${c.status}` }, c.label));
            btn.addEventListener('click', () => openDialog(c, m, s, p, btn));
            cellButtons.push({ el: btn, model: m.id, skill: s.label, prompt: p.label, status: c.label });
            td.appendChild(btn);
          } else {
            td.appendChild(el('div', { class: 'tundra-cell tundra-cell-missing', 'data-status': 'no-artifact' },
              el('span', { class: 'tundra-status st-no-artifact' }, c ? c.label : 'No artifact'),
              c && c.note ? el('span', { class: 'tundra-note' }, c.note) : null));
          }
          tr.appendChild(td);
        }
      }
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    const scroller = el('div', {
      class: 'tundra-matrix-scroll',
      role: 'region',
      'aria-label': 'Teaching canvas matrix (scrolls horizontally on narrow screens)',
      tabindex: '0',
    }, table);

    container.append(
      scroller,
      el('p', { class: 'muted tundra-foot' },
        'Each canvas is unedited model output opened in an opaque-origin sandbox (scripts only, no same-origin access, unloaded on close). '
        + 'Phone screenshots were captured at a 344×844 viewport. Blind mode changes only the row labels.'),
    );

    buildDialog();
  }

  function buildDialog() {
    if (state.dialog) return;
    const closeBtn = el('button', { type: 'button', class: 'tundra-dlg-close', 'aria-label': 'Close canvas' }, '×');
    closeBtn.addEventListener('click', closeDialog);
    state.titleEl = el('h3', { id: 'tundra-dlg-title' });
    state.statusEl = el('span', {});
    state.stageEl = el('div', { class: 'tundra-stage' });
    state.sideEl = el('aside', { class: 'tundra-side' });
    const dlg = el('dialog', { class: 'tundra-dlg', 'aria-labelledby': 'tundra-dlg-title' },
      el('header', { class: 'tundra-dlg-head' },
        el('div', { class: 'tundra-dlg-titles' },
          el('span', { class: 'kicker' }, 'Teaching canvas · unedited model output'),
          state.titleEl,
          state.statusEl),
        closeBtn),
      el('div', { class: 'tundra-dlg-body' }, state.stageEl, state.sideEl));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDialog(); });
    dlg.addEventListener('close', () => {
      teardownFrame();
      const trigger = state.trigger;
      state.trigger = null;
      if (trigger && trigger.isConnected) trigger.focus();
    });
    container.appendChild(dlg);
    state.dialog = dlg;
  }

  function updateDialogTitle(active) {
    if (!state.titleEl) return;
    state.titleEl.textContent = `${modelText(active.model.id)} · ${active.skill.label} · ${active.prompt.label}`;
  }

  function teardownFrame() {
    if (!state.frame) return;
    const f = state.frame;
    state.frame = null;
    f.setAttribute('src', 'about:blank');
    if (f.parentNode) f.parentNode.removeChild(f);
  }

  function openDialog(c, m, s, p, trigger) {
    buildDialog();
    state.active = { model: m, skill: s, prompt: p, cell: c };
    state.trigger = trigger;
    updateDialogTitle(state.active);
    state.statusEl.textContent = c.label;
    state.statusEl.className = `chip tundra-status-chip st-${c.status}`;

    teardownFrame();
    clear(state.stageEl);
    clear(state.sideEl);

    if (c.phone && isFrameUrl(c.phone)) {
      state.sideEl.appendChild(el('figure', { class: 'tundra-phone-fig' },
        el('img', { class: 'tundra-phone-img', src: c.phone, alt: `${modelText(m.id)} phone screenshot: ${s.label}, ${p.label}`, decoding: 'async' }),
        el('figcaption', {}, 'Phone screenshot · 344×844 viewport')));
    } else {
      state.sideEl.appendChild(el('p', { class: 'muted' }, 'No phone screenshot recorded for this cell.'));
    }
    if (c.note) state.sideEl.appendChild(el('p', { class: 'tundra-note-side' }, c.note));
    state.sideEl.appendChild(el('a', {
      class: 'btn btn-brass btn-sm',
      href: c.canvas,
      target: '_blank',
      rel: 'noopener noreferrer',
    }, 'Open canvas in new tab ↗'));
    state.sideEl.appendChild(el('p', { class: 'muted tundra-sandbox-note' },
      'Runs inside an opaque-origin sandbox with scripts only: no same-origin access, no top navigation, unloaded on close.'));

    const f = el('iframe', {
      class: 'tundra-frame',
      sandbox: 'allow-scripts',
      referrerpolicy: 'no-referrer',
      loading: 'lazy',
      title: `${modelText(m.id)} — ${s.label} — ${p.label}: unedited model output`,
      src: c.canvas,
    });
    state.frame = f;
    state.stageEl.appendChild(f);

    if (!state.dialog.open) {
      state.dialog.showModal();
      const closeBtn = state.dialog.querySelector('.tundra-dlg-close');
      if (closeBtn) closeBtn.focus();
    }
  }

  function closeDialog() {
    if (state.dialog && state.dialog.open) state.dialog.close();
  }

  function cleanup() {
    disposed = true;
    teardownFrame();
    if (state.dialog && state.dialog.open) state.dialog.close();
  }

  return load();
}
