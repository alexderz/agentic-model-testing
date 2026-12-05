// Sandboxed Live Viewer (<dialog>) for Orreries (SVG) and Pagodas (HTML).
// Security invariants:
// - Single dynamic <iframe> with sandbox="allow-scripts" ONLY, referrerpolicy="no-referrer", loading="lazy".
// - Validated strictly against isLiveUrl() before mounting.
// - Torn down via src="about:blank" + removeChild on close or step.
// - Focus trap, ArrowLeft/ArrowRight stepping, Esc closes and restores focus.

import {
  el, clear, isLiveUrl, familyChip, verdictChip, rateChip, kindChip,
  fmt, fmtInt, fmtTokS, fmtTtft, fmtDuration, shortLabel, decodeFigure,
} from './dom.js';
import { petalScore } from './charts.js';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const SVG_ROOT_RE = /<svg\b[^>]*>/i;

let dlg = null;
let state = null; // { items, index, store, returnTo, onSelectModel }
let frame = null;
let stageObserver = null;

export function openViewer(items, index, store, { returnTo = null, onSelectModel = null } = {}) {
  const playable = (items || []).filter((it) => it && it.live_url && isLiveUrl(it.live_url));
  if (!playable.length) return;
  const target = items[index];
  const start = Math.max(0, playable.indexOf(target));
  state = { items: playable, index: start, store, returnTo, onSelectModel };
  build();
  document.body.classList.add('modal-open');
  if (!dlg.open) dlg.showModal();
  show();
}

function build() {
  if (dlg) return;
  dlg = el('dialog', {
    class: 'viewer-dlg',
    'aria-labelledby': 'viewer-title',
    'aria-describedby': 'viewer-unedited',
  });
  const closeBtn = el('button', { type: 'button', class: 'vclose', 'aria-label': 'Close live viewer' }, '×');
  closeBtn.addEventListener('click', closeViewer);
  const prev = el('button', { type: 'button', class: 'vnav prev', 'aria-label': 'Previous live piece' }, '‹');
  const next = el('button', { type: 'button', class: 'vnav next', 'aria-label': 'Next live piece' }, '›');
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));

  const stage = el('div', { class: 'stage', 'data-state': 'idle' }, el('div', { class: 'stage-box' }));
  const side = el('aside', { class: 'vside' });

  dlg.append(
    el('header', { class: 'vhead' },
      el('span', { class: 'kicker' }, 'Live Sandbox'),
      el('h2', { id: 'viewer-title' }),
      el('span', { class: 'vpos', 'aria-live': 'polite' }),
      closeBtn),
    el('div', { class: 'vmain' }, stage, side),
    el('footer', { class: 'vfoot' },
      prev,
      el('span', { class: 'vhint' }, '← / → step between pieces · Esc closes'),
      next),
  );

  dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeViewer(); });
  dlg.addEventListener('close', teardownFrame);
  dlg.addEventListener('keydown', onKey);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeViewer(); });
  if ('ResizeObserver' in window) {
    stageObserver = new ResizeObserver(() => fitFrame());
    stageObserver.observe(stage);
  }
  document.body.appendChild(dlg);
}

function onKey(e) {
  if (e.key === 'ArrowRight') { e.preventDefault(); step(1); return; }
  if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); return; }
  if (e.key !== 'Tab') return;
  const nodes = [...dlg.querySelectorAll(FOCUSABLE)].filter((n) => n.getClientRects().length > 0);
  if (!nodes.length) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || active === dlg)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
}

function step(delta) {
  if (!state || state.items.length < 2) return;
  const n = state.items.length;
  state.index = (state.index + delta + n) % n;
  show();
}

function show() {
  const item = state.items[state.index];
  const m = state.store.modelOf(item.model_id);
  teardownFrame();

  const stage = dlg.querySelector('.stage');
  const box = stage.querySelector('.stage-box');
  clear(box);

  dlg.querySelector('#viewer-title').textContent = `${shortLabel(m, 34)} · ${item.setLabel || item.set}`;
  dlg.querySelector('.vpos').textContent = `${state.index + 1} / ${state.items.length}`;
  fillSide(dlg.querySelector('.vside'), item, m);
  dlg.querySelectorAll('.vnav').forEach((b) => { b.disabled = state.items.length < 2; });

  stage.dataset.state = 'loading';
  stage.dataset.kind = /\.svg$/.test(item.live_url) ? 'svg' : 'page';

  const f = el('iframe', {
    sandbox: 'allow-scripts',
    referrerpolicy: 'no-referrer',
    loading: 'lazy',
    title: `${item.setLabel || item.set} by ${shortLabel(m, 32)}: unedited model output`,
    tabindex: '-1',
  });
  f.addEventListener('load', () => { if (frame === f) stage.dataset.state = 'running'; });
  frame = f;
  f.fit = { mode: 'fill' };
  box.appendChild(f);
  if (stage.dataset.kind === 'svg') measureSvg(item.live_url, f);
  fitFrame();
  f.setAttribute('src', item.live_url);

  if (!dlg.contains(document.activeElement) || document.activeElement === dlg) {
    dlg.querySelector('.vclose').focus();
  }
}

function fillSide(side, item, m) {
  clear(side);
  const sp = item.speed || {};
  const score = item.score || {};
  const rubric = score.rubric || {};
  const axes = item.rubric_axes || [];

  const modelBtn = el('button', { type: 'button', class: 'btn btn-sm' }, 'Open Model Drawer →');
  modelBtn.addEventListener('click', () => {
    const cb = state && state.onSelectModel;
    closeViewer();
    if (cb) cb(m.id);
  });

  const rubricRow = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px 10px', fontSize: '0.78rem' } });
  const entries = axes.length
    ? axes.map((a) => ({ label: a.label, val: rubric[a.key], max: a.max || 2 }))
    : Object.entries(rubric).map(([k, v]) => ({ label: k, val: v, max: 2 }));
  if (entries.length) {
    for (const e of entries) {
      const cls = e.val >= e.max ? 'v-pass' : e.val > 0 ? 'v-partial' : 'v-unknown';
      rubricRow.appendChild(el('span', { class: `chip verdict ${cls}` }, `${e.label}: ${fmt(e.val)}/${e.max}`));
    }
  } else {
    rubricRow.appendChild(el('span', { class: 'muted' }, 'No rubric breakdown.'));
  }

  side.append(
    el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' } },
      familyChip(m.family, state.store.familyColor(m.family)),
      verdictChip(item.status),
      rateChip(sp.rate_kind || 'one-shot'),
      m.uncensored ? kindChip('uncensored', 'cat-unc') : null),
    el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
      el('span', { class: 'mono muted', style: { fontSize: '0.74rem', wordBreak: 'break-all' } }, item.case),
      modelBtn),
    el('div', { style: { display: 'grid', gridTemplateColumns: '64px 1fr', gap: '12px', alignItems: 'center' } },
      petalScore(score, axes, 62),
      el('div', {},
        el('div', { class: 'mono', style: { fontSize: '1.05rem', fontWeight: '700', marginBottom: '6px' } },
          score.display || `${fmt(score.value)}/${fmt(score.max || 10)}`),
        rubricRow)),
    el('dl', { class: 'vnums' },
      el('div', {}, el('dt', {}, 'Throughput'), el('dd', {}, fmtTokS(sp.tok_s), decodeFigure(sp))),
      el('div', {}, el('dt', {}, 'TTFT'), el('dd', {}, fmtTtft(sp.ttft_s))),
      el('div', {}, el('dt', {}, 'Wall Time'), el('dd', {}, fmtDuration(sp.wall_s))),
      el('div', {}, el('dt', {}, 'Reply Tokens'), el('dd', {}, fmtInt(sp.tokens_out))),
      item.finish_reason ? el('div', {}, el('dt', {}, 'Finish'), el('dd', { style: { fontSize: '0.84rem' } }, item.finish_reason)) : null),
    item.note
      ? el('details', { class: 'vnote' },
          el('summary', {}, 'Grader note'),
          el('p', {}, item.note))
      : el('p', { class: 'muted', style: { fontSize: '0.84rem' } }, 'No grader note recorded.'),
    item.frames && item.frames.length
      ? el('div', {},
          el('div', { class: 'kicker', style: { marginBottom: '6px' } }, 'Offline render frames'),
          el('div', { class: 'vstrip', role: 'group', 'aria-label': 'Offline render frames' },
            ...item.frames.map((fr) => el('figure', {},
              el('img', { src: fr.url, alt: `${shortLabel(m)} frame at ${fr.ms ?? '?'} ms`, loading: 'lazy', decoding: 'async' }),
              el('figcaption', {}, fr.ms == null ? 'frame' : fr.ms >= 1000 ? `${(fr.ms / 1000).toFixed(fr.ms % 1000 ? 1 : 0)}s` : `${fr.ms}ms`)))))
      : null,
    el('p', { class: 'vunedited', id: 'viewer-unedited' },
      'Unedited model output, byte for byte, running inside an opaque-origin sandbox.'),
  );
}

async function measureSvg(url, f) {
  let fit = { mode: 'fill' };
  try {
    const ctrl = 'AbortController' in window ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
    const res = await fetch(url, { signal: ctrl ? ctrl.signal : undefined, credentials: 'omit' });
    if (timer) clearTimeout(timer);
    const head = (await res.text()).slice(0, 4000);
    const m = head.match(SVG_ROOT_RE);
    if (m) {
      const attr = (n) => {
        const a = m[0].match(new RegExp(`\\s${n}\\s*=\\s*"([^"]*)"`, 'i'))
          || m[0].match(new RegExp(`\\s${n}\\s*=\\s*'([^']*)'`, 'i'));
        return a ? a[1].trim() : '';
      };
      const px = (v) => (/^\d+(\.\d+)?(px)?$/.test(v) ? parseFloat(v) : null);
      const w = px(attr('width'));
      const h = px(attr('height'));
      const vb = attr('viewBox').split(/[\s,]+/).map(Number);
      if (w > 0 && h > 0) fit = { mode: 'fixed', w, h };
      else if (vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0) fit = { mode: 'aspect', w: vb[2], h: vb[3] };
    }
  } catch { /* fallback to fill */ }
  if (frame === f) { f.fit = fit; fitFrame(); }
}

function fitFrame() {
  if (!frame || !dlg || !dlg.open) return;
  const stage = dlg.querySelector('.stage');
  const box = stage.querySelector('.stage-box');
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const fit = frame.fit || { mode: 'fill' };
  if (fit.mode === 'fill' || !(W > 0 && H > 0)) {
    box.style.width = '100%';
    box.style.height = '100%';
    frame.style.width = '100%';
    frame.style.height = '100%';
    frame.style.transform = '';
    return;
  }
  const k = Math.min(W / fit.w, H / fit.h);
  if (fit.mode === 'aspect') {
    box.style.width = `${Math.floor(fit.w * k)}px`;
    box.style.height = `${Math.floor(fit.h * k)}px`;
    frame.style.width = '100%';
    frame.style.height = '100%';
    frame.style.transform = '';
  } else {
    const s = Math.min(1, k);
    box.style.width = `${Math.floor(fit.w * s)}px`;
    box.style.height = `${Math.floor(fit.h * s)}px`;
    frame.style.width = `${fit.w}px`;
    frame.style.height = `${fit.h}px`;
    frame.style.transform = `scale(${s})`;
  }
}

function teardownFrame() {
  if (!frame) return;
  const f = frame;
  frame = null;
  f.setAttribute('src', 'about:blank');
  if (f.parentNode) f.parentNode.removeChild(f);
  const stage = dlg && dlg.querySelector('.stage');
  if (stage) stage.dataset.state = 'idle';
}

export function closeViewer() {
  if (!dlg || !state) return;
  const returnTo = state.returnTo;
  teardownFrame();
  state = null;
  if (dlg.open) dlg.close();
  document.body.classList.remove('modal-open');
  if (returnTo && returnTo.isConnected) returnTo.focus();
  else { const app = document.getElementById('app'); if (app) app.focus(); }
}
