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

  const { planets, bands } = computeHeroLayout(store.models, store.familyColors, store.runs, { rMin: 72, rMax: 306 });
  const S = 336;
  const root = svg('svg', {
    class: 'orrery',
    viewBox: `${-S} ${-S} ${2 * S} ${2 * S}`,
    role: 'group',
    'aria-label': `Interactive orrery of ${planets.length} models in ${bands.length} families orbiting the workstation GPUs`,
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

  // Family orbit bands
  bands.forEach((b, i) => {
    root.appendChild(svg('circle', { r: b.r1, class: 'band', style: { '--c': b.color } }));
    const id = `po-band-arc-${i}`;
    const r = Math.max(40, b.r1 - 4);
    defs.appendChild(svg('path', { id, d: `M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0`, fill: 'none' }));
    const text = svg('text', { class: 'band-label' });
    const offset = ['50%', '24%', '76%'][i % 3];
    text.appendChild(svg('textPath', { href: `#${id}`, startOffset: offset, 'text-anchor': 'middle' }, b.family));
    root.appendChild(text);
  });

  // Central GPU Sun
  root.appendChild(svg('circle', { r: 108, fill: 'url(#po-sun-glow)', class: 'sun-glow' }));
  root.appendChild(svg('circle', { r: 30, fill: 'url(#po-sun-grad)', class: 'sun' }));
  const hw = store.manifest && store.manifest.hardware;
  const sunCaption = hw && hw.gpu_secondary ? '3090 + V100' : 'RTX 3090';
  root.appendChild(svg('text', { y: 48, class: 'sun-label', 'text-anchor': 'middle' }, sunCaption));

  // Readout updater
  const showReadout = (p) => {
    clear(readout);
    if (!p) {
      readout.textContent = planets.length
        ? 'Hover, focus, or click any planet to inspect its speed and open the Model Detail Drawer.'
        : 'No models loaded.';
      return;
    }
    readout.append(
      el('strong', {}, p.short),
      familyChip(p.family, p.color),
      p.rateKind ? rateChip(p.rateKind) : null,
      el('span', { class: 'mono' }, `${fmtTokS(p.bestTps)} · TTFT ${fmtTtft(p.ttft)}`),
      el('span', { class: 'muted' }, `${p.appearances} ${p.appearances === 1 ? 'run' : 'runs'}`),
      p.passed2 ? kindChip('✓ T2 Pass', 'verdict v-pass') : null,
      p.uncensored ? kindChip('uncensored', 'cat-unc') : null,
    );
  };

  // Planets
  const groups = [];
  for (const p of planets) {
    root.appendChild(svg('circle', { r: p.r, class: 'orbit' }));
    const g = svg('g', {
      class: `planet${p.passed2 ? ' passed' : ''}${p.uncensored ? ' unc' : ''}`,
      tabindex: 0,
      role: 'button',
      style: { '--c': p.color },
      'data-family': p.family,
      transform: `rotate(${p.angle0.toFixed(1)})`,
      'aria-label': `${p.short} (${p.family}): ${fmtTokS(p.bestTps)}, TTFT ${fmtTtft(p.ttft)}. Activate to open model drawer.`,
    });
    g.appendChild(svg('title', {}, `${p.label} · ${fmtTokS(p.bestTps)} · TTFT ${fmtTtft(p.ttft)}`));
    if (p.passed2) g.appendChild(svg('circle', { cx: p.r, cy: 0, r: p.size + 3.2, class: 'halo' }));
    g.appendChild(svg('circle', { cx: p.r, cy: 0, r: p.size, class: 'body' }));
    if (p.uncensored) g.appendChild(svg('circle', { cx: p.r, cy: 0, r: p.size + 1.6, class: 'unc-ring' }));
    g.appendChild(svg('circle', { cx: p.r, cy: 0, r: Math.max(9.5, p.size + 5), class: 'hit' }));

    const hover = () => showReadout(p);
    const activate = () => { if (onSelectModel) onSelectModel(p.id, g); };
    g.addEventListener('mouseenter', hover);
    g.addEventListener('focus', hover);
    g.addEventListener('click', activate);
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
    });
    root.appendChild(g);
    groups.push({ g, p });
  }

  mount.appendChild(root);
  showReadout(null);

  // Interactive family legend spotlight
  let activeFam = null;
  const spot = (fam) => {
    activeFam = activeFam === fam ? null : fam;
    for (const { g, p } of groups) g.classList.toggle('dim', activeFam != null && p.family !== activeFam);
    legend.querySelectorAll('button').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.family === activeFam));
    });
  };
  for (const b of bands) {
    const btn = el('button', {
      type: 'button',
      class: 'legend-btn',
      'data-family': b.family,
      'aria-pressed': 'false',
    }, familyChip(b.family, b.color), el('span', { class: 'mono muted' }, String(b.count)));
    btn.addEventListener('click', () => spot(b.family));
    legend.appendChild(el('li', {}, btn));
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
