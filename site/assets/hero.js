// Interactive Peacock Obsidian Hero Solar System / Orrery.
// GPU = amber-gold sun, each family = orbital band, each model = planet.
// Speed = best tok/s, size = run appearances, emerald halo = Test 2 pass, dashed ring = uncensored.
// Clicking or pressing Enter on any planet opens its Model Detail Drawer (#model/<id>).

import {
  el, svg, clear, familyChip, rateChip, kindChip, fmtTokS, fmtTtft, onReducedMotion,
} from './dom.js';
import { computeHeroLayout } from './store.js';

export function renderHeroOrrery(store, mount, readout, legend, { onSelectModel } = {}) {
  clear(mount);
  clear(legend);

  const { planets, bands, families } = computeHeroLayout(store.models, store.familyColors, store.runs, { rMin: 124, rMax: 296, rOuter: 320 });
  const S = 336;
  const root = svg('svg', {
    class: 'orrery',
    viewBox: `${-S} ${-S} ${2 * S} ${2 * S}`,
    role: 'group',
    'aria-label': `Interactive orrery of ${planets.length} models around the workstation GPUs; the faster a model runs, the tighter its orbit`,
  });

  const defs = svg('defs', {});
  const sunGrad = svg('radialGradient', { id: 'po-sun-grad' });
  sunGrad.append(
    svg('stop', { offset: '0%', 'stop-color': '#fff6d6' }),
    svg('stop', { offset: '48%', 'stop-color': '#f5c754' }),
    svg('stop', { offset: '100%', 'stop-color': '#c98712' }),
  );
  const sunGlow = svg('radialGradient', { id: 'po-sun-glow' });
  sunGlow.append(
    svg('stop', { offset: '0%', 'stop-color': '#f5c754', 'stop-opacity': '0.52' }),
    svg('stop', { offset: '60%', 'stop-color': '#2ce0cf', 'stop-opacity': '0.10' }),
    svg('stop', { offset: '100%', 'stop-color': '#f5c754', 'stop-opacity': '0' }),
  );
  defs.append(sunGrad, sunGlow);
  root.appendChild(defs);

  // Speed rings: radius encodes agent-run tok/s (fastest innermost); the outer dashed
  // ring carries models with no agent-run rate and is never ranked.
  bands.forEach((b, i) => {
    root.appendChild(svg('circle', { r: b.r1, class: `band${b.noAgent ? ' no-agent' : ''}` }));
    const id = `po-band-arc-${i}`;
    const r = Math.max(40, b.r1 - 4);
    defs.appendChild(svg('path', { id, d: `M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0`, fill: 'none' }));
    const text = svg('text', { class: 'band-label' });
    const offset = b.noAgent ? '25%' : '58%';
    text.appendChild(svg('textPath', { href: `#${id}`, startOffset: offset, 'text-anchor': 'middle' },
      b.noAgent ? 'no agent-run rate' : (b.label || b.family)));
    root.appendChild(text);
  });

  // Central GPU Sun
  root.appendChild(svg('circle', { r: 108, fill: 'url(#po-sun-glow)', class: 'sun-glow' }));
  root.appendChild(svg('circle', { r: 30, fill: 'url(#po-sun-grad)', class: 'sun' }));
  const hw = store.manifest && store.manifest.hardware;
  const sunCaption = hw && hw.gpu_secondary ? '3090 + V100' : 'RTX 3090';
  root.appendChild(svg('text', { y: 48, class: 'sun-label', 'text-anchor': 'middle' }, sunCaption));

  // Readout updater — the lane is named on every reading.
  const showReadout = (p) => {
    clear(readout);
    if (!p) {
      readout.textContent = planets.length
        ? 'Hover, focus, or click any planet to inspect its speed and open the Model Detail Drawer.'
        : 'No models loaded.';
      return;
    }
    const bits = [el('strong', {}, p.short), familyChip(p.family, p.color)];
    if (p.hasAgentRun) {
      bits.push(
        rateChip('agent-run'),
        el('span', { class: 'mono' }, `Agent-Run ${fmtTokS(p.bestTps)} · TTFT ${fmtTtft(p.ttft)}`),
        el('span', { class: 'muted' }, `${p.appearances} ${p.appearances === 1 ? 'run' : 'runs'}`));
    } else {
      bits.push(
        el('span', { class: 'mono muted' }, 'no agent-run rate'),
        el('span', { class: 'muted' }, 'outer ring · not ranked'));
    }
    bits.push(
      p.passed2 ? kindChip('✓ T2 Pass', 'verdict v-pass') : null,
      p.uncensored ? kindChip('uncensored', 'cat-unc') : null);
    readout.append(...bits.filter(Boolean));
  };

  // Planets — roving tabindex: exactly one planet is in the tab order, arrow keys move it.
  const groups = [];
  let focusIdx = 0;
  const setRoving = (i) => {
    if (!groups.length) return;
    focusIdx = (i + groups.length) % groups.length;
    groups.forEach(({ g }, k) => g.setAttribute('tabindex', k === focusIdx ? '0' : '-1'));
  };

  for (const p of planets) {
    root.appendChild(svg('circle', { r: p.r, class: 'orbit' }));
    const rateText = p.hasAgentRun
      ? `${fmtTokS(p.bestTps)}, TTFT ${fmtTtft(p.ttft)}`
      : 'no agent-run rate; outer ring';
    const g = svg('g', {
      class: `planet${p.passed2 ? ' passed' : ''}${p.uncensored ? ' unc' : ''}${p.noAgent ? ' no-agent' : ''}`,
      tabindex: groups.length === 0 ? 0 : -1,
      role: 'button',
      style: { '--c': p.color },
      'data-family': p.family,
      'data-lane': p.hasAgentRun ? 'agent-run' : 'none',
      transform: `rotate(${p.angle0.toFixed(1)})`,
      'aria-label': `${p.short} (${p.family}): ${rateText}. Activate to open model drawer.`,
    });
    g.appendChild(svg('title', {}, `${p.label} · ${rateText}`));
    if (p.passed2) g.appendChild(svg('circle', { cx: p.r, cy: 0, r: p.size + 3.2, class: 'halo' }));
    g.appendChild(svg('circle', { cx: p.r, cy: 0, r: p.size, class: 'body' }));
    if (p.uncensored) g.appendChild(svg('circle', { cx: p.r, cy: 0, r: p.size + 1.6, class: 'unc-ring' }));
    g.appendChild(svg('circle', { cx: p.r, cy: 0, r: Math.max(9.5, p.size + 5), class: 'hit' }));

    const hover = () => showReadout(p);
    const activate = () => { if (onSelectModel) onSelectModel(p.id, g); };
    const idx = groups.length;
    g.addEventListener('mouseenter', hover);
    g.addEventListener('focus', () => { showReadout(p); setRoving(idx); });
    g.addEventListener('click', activate);
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); return; }
      let next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = groups[(idx + 1) % groups.length];
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = groups[(idx - 1 + groups.length) % groups.length];
      else if (e.key === 'Home') next = groups[0];
      else if (e.key === 'End') next = groups[groups.length - 1];
      if (next) {
        e.preventDefault();
        next.g.focus();
        // SVG focus events are unreliable across engines; update the readout explicitly.
        showReadout(next.p);
        setRoving(groups.indexOf(next));
      }
    });
    root.appendChild(g);
    groups.push({ g, p });
  }

  mount.appendChild(root);
  showReadout(null);

  // Family legend spotlight
  let activeFam = null;
  let laneAgentOnly = false;
  const applyDim = () => {
    for (const { g, p } of groups) {
      const famDim = activeFam != null && p.family !== activeFam;
      const laneDim = laneAgentOnly && !p.hasAgentRun;
      g.classList.toggle('dim', famDim || laneDim);
    }
    root.classList.toggle('lane-agent', laneAgentOnly);
  };
  const spot = (fam) => {
    activeFam = activeFam === fam ? null : fam;
    applyDim();
    legend.querySelectorAll('button').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.family === activeFam));
    });
  };
  for (const b of families) {
    const btn = el('button', {
      type: 'button',
      class: 'legend-btn',
      'data-family': b.family,
      'aria-pressed': 'false',
    }, familyChip(b.family, b.color), el('span', { class: 'mono muted' }, String(b.count)));
    btn.addEventListener('click', () => spot(b.family));
    legend.appendChild(el('li', {}, btn));
  }

  // Small lane filter: dims models that have no agent-run rate.
  const legendParent = legend.parentNode;
  if (legendParent) {
    legendParent.querySelectorAll(':scope > .lane-filter').forEach((n) => n.remove());
    const laneFilter = el('div', { class: 'lane-filter', role: 'group', 'aria-label': 'Orbit lane filter' });
    const allBtn = el('button', { type: 'button', class: 'lane-btn active', 'aria-pressed': 'true' }, 'All');
    const agentBtn = el('button', { type: 'button', class: 'lane-btn', 'aria-pressed': 'false' }, 'Agent-Run only');
    const setLane = (agentOnly) => {
      laneAgentOnly = agentOnly;
      applyDim();
      allBtn.classList.toggle('active', !agentOnly);
      agentBtn.classList.toggle('active', agentOnly);
      allBtn.setAttribute('aria-pressed', String(!agentOnly));
      agentBtn.setAttribute('aria-pressed', String(agentOnly));
    };
    allBtn.addEventListener('click', () => setLane(false));
    agentBtn.addEventListener('click', () => setLane(true));
    laneFilter.append(allBtn, agentBtn);
    legendParent.insertBefore(laneFilter, legend);
  }

  // Motion loop with reduced-motion, visibility, IntersectionObserver, and manual pause support
  let userPaused = onReducedMotion();
  let visible = true;
  let rafId = 0;
  let last = performance.now();
  let destroyed = false;

  const tick = (now) => {
    if (destroyed || userPaused || !visible || document.hidden) { rafId = 0; return; }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    for (const { g, p } of groups) {
      p.angle0 = (p.angle0 + (360 / p.period) * dt) % 360;
      g.setAttribute('transform', `rotate(${p.angle0.toFixed(2)})`);
    }
    rafId = requestAnimationFrame(tick);
  };

  const syncMotion = () => {
    if (destroyed) return;
    if (!userPaused && visible && !document.hidden && groups.length) {
      if (!rafId) { last = performance.now(); rafId = requestAnimationFrame(tick); }
    } else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  let observer = null;
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver((entries) => {
      for (const e of entries) visible = e.isIntersecting;
      syncMotion();
    });
    observer.observe(mount);
  }
  const onVis = () => syncMotion();
  document.addEventListener('visibilitychange', onVis);
  syncMotion();

  return {
    planets,
    bands,
    isPaused: () => userPaused,
    togglePause: () => { userPaused = !userPaused; syncMotion(); return userPaused; },
    destroy: () => {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}
