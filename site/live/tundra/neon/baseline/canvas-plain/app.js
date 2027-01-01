(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, text = null) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    if (text !== null) node.textContent = text;
    return node;
  };

  /* =========================================================================
     0. Scroll Progress & Active Section Highlight
     ========================================================================= */
  const progressFill = document.getElementById('scroll-progress-fill');
  const navLinks = Array.from(document.querySelectorAll('.chapter-nav a'));
  const sections = navLinks.map(a => document.getElementById(a.dataset.sec)).filter(Boolean);

  function updateScrollUI() {
    const scrollTop = window.scrollY;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (progressFill) progressFill.style.width = `${Math.min(100, (scrollTop / maxScroll) * 100)}%`;

    let activeId = sections[0]?.id;
    for (const sec of sections) {
      if (sec.getBoundingClientRect().top <= 140) activeId = sec.id;
    }
    for (const a of navLinks) {
      a.classList.toggle('is-current', a.dataset.sec === activeId);
    }
  }
  window.addEventListener('scroll', updateScrollUI, { passive: true });
  updateScrollUI();

  /* =========================================================================
     1. SECTION 1 — Ampere SM Pipeline & Register-File Simulator
     ========================================================================= */
  const svgPipe = document.getElementById('svg-pipeline');
  let pipeMode = 'frost';
  let pipeAnimPhase = 0;

  function renderPipeline() {
    svgPipe.innerHTML = '';
    const isFrost = pipeMode === 'frost';

    // Defs for arrow markers
    const defs = el('defs');
    const mkArrow = (id, color) => {
      const m = el('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
      m.appendChild(el('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: color }));
      return m;
    };
    defs.appendChild(mkArrow('arr-frost', '#38bdf8'));
    defs.appendChild(mkArrow('arr-good', '#10b981'));
    defs.appendChild(mkArrow('arr-warn', '#f59e0b'));
    defs.appendChild(mkArrow('arr-danger', '#ef4444'));
    svgPipe.appendChild(defs);

    // Header label inside silicon frame
    svgPipe.appendChild(el('text', {
      x: 24, y: 26, fill: '#94a3b8', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700
    }, isFrost
      ? 'SM_86 AMPERE PATH: TUNDRA FROST (SHARED-MEMORY CODEBOOK → K32 INT8 TENSOR CORE)'
      : 'LEGACY PATH: CONVENTIONAL 4-BIT GGUF (UNPACK-TO-FP16 REGISTER DETOUR)'));

    // Node helper
    const drawBox = (x, y, w, h, title, lines, stroke, fill = '#111c31', titleColor = '#f8fafc') => {
      const g = el('g');
      g.appendChild(el('rect', { x, y, width: w, height: h, rx: 10, fill, stroke, 'stroke-width': 2 }));
      g.appendChild(el('text', { x: x + 14, y: y + 24, fill: titleColor, 'font-family': 'var(--font-mono)', 'font-size': 12.5, 'font-weight': 700 }, title));
      lines.forEach((ln, i) => {
        g.appendChild(el('text', { x: x + 14, y: y + 44 + i * 18, fill: '#cbd5e1', 'font-family': 'var(--font-sans)', 'font-size': 12 }, ln));
      });
      svgPipe.appendChild(g);
    };

    // Stage 1: GDDR6X
    drawBox(24, 52, 185, 118, 'GDDR6X VRAM', [
      '~936 GB/s bus',
      isFrost ? 'Packed FROST blocks' : 'Packed 3/4-bit GGUF',
      isFrost ? '60 B or 74 B / 128 w' : 'Needs FP16 dequant',
      'All 10,240 experts'
    ], '#38bdf8');

    // Stage 2: Shared Memory OR FP16 Unpack ALU
    if (isFrost) {
      drawBox(255, 52, 215, 118, 'SM SHARED MEMORY', [
        'Decode codebook tables',
        'directly on-chip (no FP16)',
        '16-row prefill tile reuses',
        'decoded weight tile 2×'
      ], '#38bdf8', '#0e243d', '#38bdf8');
    } else {
      drawBox(255, 52, 215, 118, 'FP16 UNPACK DETOUR', [
        'Dequantize every weight',
        'into FP16 in registers',
        'Inflates tile footprint',
        'Extra ALU inner-loop cost'
      ], '#f59e0b', '#2b1e0e', '#fbbf24');
    }

    // Stage 3: Register File Gauge (65,536 regs / SM)
    const regColor = isFrost ? '#10b981' : '#ef4444';
    drawBox(516, 52, 184, 118, 'SM REGISTER FILE', [
      '65,536 regs / SM total',
      isFrost ? '≤ 64 regs / thread' : '> 64 regs / thread',
      isFrost ? '0 local-mem spills' : 'Occupancy drop / spills',
      isFrost ? 'Full warp residency' : 'Spills to slow local mem'
    ], regColor, isFrost ? '#0c2720' : '#2c1218', isFrost ? '#34d399' : '#f87171');

    // Stage 4: Tensor Cores (INT8 vs FP16)
    drawBox(740, 52, 156, 54, 'INT8 K32 TC', [
      isFrost ? 'ACTIVE · Peak throughput' : 'IDLE (unused!)'
    ], isFrost ? '#10b981' : '#334155', isFrost ? '#0c2720' : '#0f172a', isFrost ? '#34d399' : '#64748b');

    drawBox(740, 116, 156, 54, 'FP16 TC', [
      isFrost ? 'Reserved for Q8/attn' : 'BOTTLENECKED'
    ], isFrost ? '#334155' : '#f59e0b', isFrost ? '#0f172a' : '#2b1e0e', isFrost ? '#64748b' : '#fbbf24');

    // Arrows between boxes
    const line1Col = isFrost ? '#38bdf8' : '#f59e0b';
    const m1 = isFrost ? 'url(#arr-frost)' : 'url(#arr-warn)';
    svgPipe.appendChild(el('line', { x1: 209, y1: 111, x2: 251, y2: 111, stroke: line1Col, 'stroke-width': 3, 'marker-end': m1 }));
    svgPipe.appendChild(el('line', { x1: 470, y1: 111, x2: 512, y2: 111, stroke: isFrost ? '#10b981' : '#ef4444', 'stroke-width': 3, 'marker-end': isFrost ? 'url(#arr-good)' : 'url(#arr-danger)' }));

    // Arrow to INT8 or FP16 TC
    if (isFrost) {
      svgPipe.appendChild(el('path', { d: 'M 700 95 L 736 80', stroke: '#10b981', 'stroke-width': 3, fill: 'none', 'marker-end': 'url(#arr-good)' }));
    } else {
      svgPipe.appendChild(el('path', { d: 'M 700 128 L 736 143', stroke: '#f59e0b', 'stroke-width': 3, fill: 'none', 'marker-end': 'url(#arr-warn)' }));
      // Spill arrow downward to Local Memory
      svgPipe.appendChild(el('path', { d: 'M 608 170 L 608 206', stroke: '#ef4444', 'stroke-width': 2.5, 'stroke-dasharray': '5 4', fill: 'none', 'marker-end': 'url(#arr-danger)' }));
      svgPipe.appendChild(el('rect', { x: 526, y: 210, width: 164, height: 34, rx: 6, fill: '#3b1019', stroke: '#ef4444', 'stroke-width': 1.5 }));
      svgPipe.appendChild(el('text', { x: 608, y: 231, 'text-anchor': 'middle', fill: '#fca5a5', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, 'LOCAL MEM REGISTER SPILL'));
    }

    // Bottom Register-Per-Thread Meter + Warp Occupancy Strip
    svgPipe.appendChild(el('rect', { x: 24, y: 204, width: 472, height: 102, rx: 10, fill: '#0f1a2e', stroke: '#223454', 'stroke-width': 1.5 }));
    svgPipe.appendChild(el('text', { x: 40, y: 226, fill: '#94a3b8', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, 'REGISTER BUDGET PER THREAD (64-REG OCCUPANCY CLIFF)'));

    // Bar track
    svgPipe.appendChild(el('rect', { x: 40, y: 245, width: 440, height: 22, rx: 5, fill: '#1e293b' }));
    const barW = isFrost ? 278 : 376; // 64 threshold at x = 40 + 286 = 326
    svgPipe.appendChild(el('rect', { x: 40, y: 245, width: barW, height: 22, rx: 5, fill: isFrost ? '#10b981' : '#ef4444' }));
    svgPipe.appendChild(el('line', { x1: 326, y1: 235, x2: 326, y2: 271, stroke: '#f8fafc', 'stroke-width': 2, 'stroke-dasharray': '4 3' }));
    svgPipe.appendChild(el('text', { x: 332, y: 240, fill: '#f8fafc', 'font-family': 'var(--font-mono)', 'font-size': 10, 'font-weight': 700 }, '64 regs/thread ceiling'));
    svgPipe.appendChild(el('text', { x: 48, y: 260, fill: '#ffffff', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, isFrost ? '≤ 64 regs/th · 0 spills' : '> 64 regs/th · occupancy drop / spill'));

    // Active warps dots
    svgPipe.appendChild(el('text', { x: 40, y: 294, fill: '#cbd5e1', 'font-family': 'var(--font-mono)', 'font-size': 11 }, 'Active SM Warps:'));
    for (let i = 0; i < 16; i++) {
      const active = isFrost ? true : i < 10;
      svgPipe.appendChild(el('rect', {
        x: 162 + i * 19, y: 283, width: 13, height: 14, rx: 3,
        fill: active ? (isFrost ? '#38bdf8' : '#f59e0b') : '#1e293b',
        stroke: active ? 'none' : '#334155'
      }));
    }

    // Prefill reuse indicator box (bottom right)
    if (isFrost) {
      svgPipe.appendChild(el('rect', { x: 516, y: 204, width: 380, height: 102, rx: 10, fill: '#0c2438', stroke: '#0284c7', 'stroke-width': 1.5 }));
      svgPipe.appendChild(el('text', { x: 532, y: 226, fill: '#38bdf8', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, 'PREFILL TILE REUSE (16-ROW PROMPT TILE)'));
      svgPipe.appendChild(el('text', { x: 532, y: 249, fill: '#e2e8f0', 'font-family': 'var(--font-sans)', 'font-size': 12.5 }, '1 decoded shared-memory weight tile feeds 2 passes'));
      svgPipe.appendChild(el('text', { x: 532, y: 268, fill: '#94a3b8', 'font-family': 'var(--font-sans)', 'font-size': 12 }, 'Amortizing codebook lookup overhead across prompt rows'));
      svgPipe.appendChild(el('rect', { x: 532, y: 278, width: 140, height: 18, rx: 4, fill: '#0284c7' }));
      svgPipe.appendChild(el('text', { x: 602, y: 291, 'text-anchor': 'middle', fill: '#fff', 'font-family': 'var(--font-mono)', 'font-size': 10.5, 'font-weight': 700 }, 'Pass 1 · Rows 0–7'));
      svgPipe.appendChild(el('rect', { x: 682, y: 278, width: 140, height: 18, rx: 4, fill: '#059669' }));
      svgPipe.appendChild(el('text', { x: 752, y: 291, 'text-anchor': 'middle', fill: '#fff', 'font-family': 'var(--font-mono)', 'font-size': 10.5, 'font-weight': 700 }, 'Pass 2 · Rows 8–15'));
    } else {
      svgPipe.appendChild(el('rect', { x: 710, y: 204, width: 186, height: 102, rx: 10, fill: '#1e1620', stroke: '#475569', 'stroke-width': 1.5 }));
      svgPipe.appendChild(el('text', { x: 724, y: 226, fill: '#fbbf24', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, 'THREE PENALTIES'));
      ['1. Register pressure', '2. Inflated FP16 tile', '3. INT8 TC left idle'].forEach((t, i) => {
        svgPipe.appendChild(el('text', { x: 724, y: 248 + i * 19, fill: '#cbd5e1', 'font-family': 'var(--font-sans)', 'font-size': 12 }, t));
      });
    }

    // Animated packet pulse dots
    const pulseGroup = el('g', { id: 'pipe-pulses' });
    for (let i = 0; i < 3; i++) {
      pulseGroup.appendChild(el('circle', { r: 4, fill: isFrost ? '#38bdf8' : '#fbbf24', opacity: 0.9, 'data-idx': i }));
    }
    svgPipe.appendChild(pulseGroup);

    // Update metric cards
    const tiles = document.querySelectorAll('#pipe-metrics .metric-tile');
    const setTile = (idx, tone, val, sub) => {
      tiles[idx].dataset.tone = tone;
      tiles[idx].querySelector('.mt-val').textContent = val;
      tiles[idx].querySelector('.mt-sub').textContent = sub;
    };
    if (isFrost) {
      setTile(0, 'good', '≤ 64 regs / thread', '0 local-memory spills · full warp residency');
      setTile(1, 'frost', 'INT8 K32 MMA', 'Native high-throughput integer matrix path');
      setTile(2, 'frost', '2× per 16-row tile', 'Codebooks decoded once in fast shared memory');
      setTile(3, 'good', 'Full Active Warps', '65,536-register file stays unthrottled');
      document.getElementById('pipe-callout').innerHTML =
        '<strong>Why it works:</strong> Tundra\'s <code>sm_86</code> kernels decode compact codebook tables directly inside fast on-chip <strong>shared memory</strong>—bypassing <code>FP16</code> register inflation completely—and feed integer operands straight into Ampere\'s <code>K32</code> <code>INT8</code> Tensor Core instructions.';
    } else {
      setTile(0, 'danger', '> 64 regs / thread', 'Risks warp occupancy drop or local-memory spills');
      setTile(1, 'warn', 'FP16 Math Only', 'Higher-throughput native INT8 Tensor Cores sit unused');
      setTile(2, 'warn', 'Inflated FP16 Tile', 'Limits weight reuse across prompt prefill rows');
      setTile(3, 'danger', 'Reduced Occupancy', 'Extra unpack ALU + register pressure per inner loop');
      document.getElementById('pipe-callout').innerHTML =
        '<strong>The detour penalty:</strong> Traditional GGUF kernels unpack packed weights into <code>FP16</code> inside registers before matrix math—burning registers, inflating intermediate footprints, and leaving Ampere\'s native <code>INT8</code> Tensor Core pipeline idle.';
    }
  }

  document.querySelectorAll('[data-pipe]').forEach(btn => {
    btn.addEventListener('click', () => {
      pipeMode = btn.dataset.pipe;
      document.querySelectorAll('[data-pipe]').forEach(b => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderPipeline();
    });
  });
  renderPipeline();

  // Subtle animation loop for packet pulses strictly on inter-stage arrows (never over box text)
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    function tickPipeline() {
      pipeAnimPhase = (pipeAnimPhase + 0.018) % 1;
      const segs = [
        { x1: 211, y1: 111, x2: 249, y2: 111 },
        { x1: 472, y1: 111, x2: 510, y2: 111 },
        pipeMode === 'frost'
          ? { x1: 702, y1: 95, x2: 734, y2: 81 }
          : { x1: 702, y1: 128, x2: 734, y2: 142 }
      ];
      const pulses = svgPipe.querySelectorAll('#pipe-pulses circle');
      pulses.forEach((c, i) => {
        const s = segs[i];
        const t = (pipeAnimPhase + i * 0.25) % 1;
        c.setAttribute('cx', (s.x1 + (s.x2 - s.x1) * t).toFixed(1));
        c.setAttribute('cy', (s.y1 + (s.y2 - s.y1) * t).toFixed(1));
      });
      requestAnimationFrame(tickPipeline);
    }
    requestAnimationFrame(tickPipeline);
  }

  /* =========================================================================
     2. SECTION 2 — FROST Block Anatomy & Asymmetric FFN
     ========================================================================= */
  const frostSpecs = {
    frost3: {
      title: 'FROST3 Block (GGUF Type 160 · 60 Bytes / 128 Weights)',
      formula: '2 + 10 + 48 = 60 B → 3.75 bpw',
      totalBytes: 60,
      scaleBytes: 2,
      groupBytes: 10,
      groupBits: 5,
      weightBytes: 48,
      weightBits: 3,
      weightLabel: '3-bit codebook lookup index',
      groupLabel: '16 × 5-bit table index',
      ffnCost: 'Uniform 3.75 bpw across gate / up / down',
      gateFmt: 'FROST3 (3.75)',
      upFmt: 'FROST3 (3.75)',
      downFmt: 'FROST3 (3.75)',
      downProtected: false,
      note: 'Uniform FROST3 shrinks the main shard to 17.18 GB (194 strong main flips), leaving quantization noise on the residual-stream down projection unbuffered.'
    },
    frost4: {
      title: 'FROST4 Block (GGUF Type 161 · 74 Bytes / 128 Weights)',
      formula: '2 + 8 + 64 = 74 B → 4.625 bpw',
      totalBytes: 74,
      scaleBytes: 2,
      groupBytes: 8,
      groupBits: 4,
      weightBytes: 64,
      weightBits: 4,
      weightLabel: 'signed 4-bit values',
      groupLabel: '16 × 4-bit table index',
      ffnCost: 'Uniform 4.625 bpw across gate / up / down',
      gateFmt: 'FROST4 (4.625)',
      upFmt: 'FROST4 (4.625)',
      downFmt: 'FROST4 (4.625)',
      downProtected: true,
      note: 'Uniform FROST4 (20.46 GB shard) delivers the highest fidelity (94 strong main flips, 0 holdout flips at p ≥ 0.90) by giving every projection 4.625 bpw.'
    },
    frost35: {
      title: 'FROST3.5 Asymmetric Mix (Type 160 + Type 161 · ~4.04 bpw)',
      formula: 'gate/up: 60 B (3.75) · down: 74 B (4.625) → ~4.04 bpw',
      totalBytes: 64.67,
      scaleBytes: 2,
      groupBytes: 9.33,
      groupBits: '5 / 4',
      weightBytes: 53.33,
      weightBits: '3 / 4',
      weightLabel: '3-bit (gate/up) + 4-bit (down)',
      groupLabel: '5-bit (gate/up) + 4-bit (down)',
      ffnCost: '+0.875 bpw on down → ~0.29 bpw avg cost',
      gateFmt: 'FROST3 (3.75)',
      upFmt: 'FROST3 (3.75)',
      downFmt: 'FROST4 (4.625)',
      downProtected: true,
      note: 'Errors in gate and up stay internal to the expert\'s nonlinear activation, whereas down adds directly back into the residual stream. Spending +0.875 bpw on down costs only ~0.29 bpw average while recovering disproportionate accuracy.'
    }
  };

  let curFrost = 'frost3';
  let signBank = 0;
  const decGroupSlider = document.getElementById('dec-group-slider');
  const decWeightSlider = document.getElementById('dec-weight-slider');

  function renderFrost() {
    const spec = frostSpecs[curFrost];
    document.getElementById('frost-block-title').textContent = spec.title;
    document.getElementById('frost-formula').textContent = spec.formula;
    document.getElementById('ffn-avg-cost').textContent = spec.ffnCost;
    document.getElementById('ffn-note').textContent = spec.note;

    // Proportional byte bar
    const sPct = (spec.scaleBytes / spec.totalBytes) * 100;
    const gPct = (spec.groupBytes / spec.totalBytes) * 100;
    const wPct = (spec.weightBytes / spec.totalBytes) * 100;
    document.getElementById('frost-byte-bar').innerHTML = `
      <div class="byte-seg seg-scale" style="width:${sPct.toFixed(1)}%" title="FP16 Scale + Sign Bit">2 B</div>
      <div class="byte-seg seg-gidx" style="width:${gPct.toFixed(1)}%" title="Group Codebook Table Indices">${curFrost === 'frost35' ? '10/8 B' : spec.groupBytes + ' B'}</div>
      <div class="byte-seg seg-widx" style="width:${wPct.toFixed(1)}%" title="128 Weight Payloads">${curFrost === 'frost35' ? '48/64 B' : spec.weightBytes + ' B'}</div>
    `;

    document.getElementById('frost-byte-legend').innerHTML = `
      <div class="bl-item">
        <div class="bl-top"><span class="swatch" style="background:var(--warn)"></span>2 B Scale + Bank</div>
        <div class="bl-desc"><code>FP16</code> scale; sign bit selects codebook bank 0 or 1.</div>
      </div>
      <div class="bl-item">
        <div class="bl-top"><span class="swatch" style="background:var(--frost)"></span>${curFrost === 'frost35' ? '10 B / 8 B' : spec.groupBytes + ' B'} Group Index</div>
        <div class="bl-desc">${spec.groupLabel} (16 groups of 8 weights).</div>
      </div>
      <div class="bl-item">
        <div class="bl-top"><span class="swatch" style="background:#1e293b"></span>${curFrost === 'frost35' ? '48 B / 64 B' : spec.weightBytes + ' B'} Weights</div>
        <div class="bl-desc">128 × ${spec.weightLabel}.</div>
      </div>
    `;

    renderDecodeTrace();
    renderFFN(spec);
  }

  function renderDecodeTrace() {
    const g = Number(decGroupSlider.value);
    const w = Number(decWeightSlider.value);
    const globalIdx = g * 8 + w;
    document.getElementById('dec-group-val').textContent = g;
    document.getElementById('dec-weight-val').textContent = w;
    document.getElementById('sign-bit-val').textContent = `${signBank} → Bank ${signBank}`;

    const isF4 = curFrost === 'frost4';
    const tableId = isF4 ? ((g * 3 + signBank * 7) % 16) : ((g * 5 + signBank * 11) % 32);
    const codeVal = isF4 ? ((w * 3 + g) % 16) - 8 : ((w * 5 + g) % 8);
    const int8Out = isF4 ? (codeVal * 11 + (signBank ? -3 : 4)) : ([-98, -61, -29, -7, 11, 34, 67, 104][codeVal] * (signBank ? -1 : 1));

    document.getElementById('decode-trace').innerHTML = `
      <div class="dt-step">
        <span class="dt-k">1. Scale Sign Bit</span>
        <span class="dt-v">tundra.frost.bank[${signBank}]</span>
        <span class="dt-sub">1-bit dual-bank selector</span>
      </div>
      <div class="dt-step">
        <span class="dt-k">2. Group #${g} Table</span>
        <span class="dt-v">Table #${tableId} (${isF4 ? '4-bit' : curFrost === 'frost35' ? '5b/4b' : '5-bit'})</span>
        <span class="dt-sub">Loaded in SM shared mem</span>
      </div>
      <div class="dt-step">
        <span class="dt-k">3. Weight #${globalIdx} → K32</span>
        <span class="dt-v">${isF4 ? `s4=${codeVal}` : `idx=${codeVal}`} → INT8 ${int8Out}</span>
        <span class="dt-sub">Direct INT8 TC operand</span>
      </div>
    `;
  }

  function renderFFN(spec) {
    const svg = document.getElementById('svg-ffn');
    svg.innerHTML = '';

    const defs = el('defs');
    const mk = (id, col) => {
      const m = el('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
      m.appendChild(el('path', { d: 'M0 1 L10 5 L0 9 z', fill: col }));
      return m;
    };
    defs.appendChild(mk('ffn-cyan', '#38bdf8'));
    defs.appendChild(mk('ffn-good', '#10b981'));
    defs.appendChild(mk('ffn-warn', '#f59e0b'));
    svg.appendChild(defs);

    // Residual highway across top
    svg.appendChild(el('line', { x1: 24, y1: 38, x2: 414, y2: 38, stroke: spec.downProtected ? '#10b981' : '#f59e0b', 'stroke-width': 4, 'marker-end': spec.downProtected ? 'url(#ffn-good)' : 'url(#ffn-warn)' }));
    svg.appendChild(el('text', { x: 24, y: 24, fill: spec.downProtected ? '#34d399' : '#fbbf24', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, 'RESIDUAL STREAM (feeds all remaining 40 layers)'));

    // Branch down from residual stream into gate & up
    svg.appendChild(el('path', { d: 'M 72 38 L 72 114 L 94 114', stroke: '#38bdf8', 'stroke-width': 2, fill: 'none', 'marker-end': 'url(#ffn-cyan)' }));
    svg.appendChild(el('path', { d: 'M 72 114 L 72 194 L 94 194', stroke: '#38bdf8', 'stroke-width': 2, fill: 'none', 'marker-end': 'url(#ffn-cyan)' }));

    // Gate box
    const isG4 = curFrost === 'frost4';
    svg.appendChild(el('rect', { x: 98, y: 88, width: 112, height: 52, rx: 8, fill: isG4 ? '#0c2720' : '#0e243d', stroke: isG4 ? '#10b981' : '#38bdf8', 'stroke-width': 2 }));
    svg.appendChild(el('text', { x: 154, y: 110, 'text-anchor': 'middle', fill: '#fff', 'font-family': 'var(--font-mono)', 'font-size': 12, 'font-weight': 700 }, 'gate proj'));
    svg.appendChild(el('text', { x: 154, y: 128, 'text-anchor': 'middle', fill: isG4 ? '#34d399' : '#7dd3fc', 'font-family': 'var(--font-mono)', 'font-size': 10.5 }, spec.gateFmt));

    // Up box
    svg.appendChild(el('rect', { x: 98, y: 168, width: 112, height: 52, rx: 8, fill: isG4 ? '#0c2720' : '#0e243d', stroke: isG4 ? '#10b981' : '#38bdf8', 'stroke-width': 2 }));
    svg.appendChild(el('text', { x: 154, y: 190, 'text-anchor': 'middle', fill: '#fff', 'font-family': 'var(--font-mono)', 'font-size': 12, 'font-weight': 700 }, 'up proj'));
    svg.appendChild(el('text', { x: 154, y: 208, 'text-anchor': 'middle', fill: isG4 ? '#34d399' : '#7dd3fc', 'font-family': 'var(--font-mono)', 'font-size': 10.5 }, spec.upFmt));

    // Nonlinear activation circle
    svg.appendChild(el('path', { d: 'M 210 114 L 244 146', stroke: '#38bdf8', 'stroke-width': 2, fill: 'none' }));
    svg.appendChild(el('path', { d: 'M 210 194 L 244 162', stroke: '#38bdf8', 'stroke-width': 2, fill: 'none' }));
    svg.appendChild(el('circle', { cx: 254, cy: 154, r: 17, fill: '#17253d', stroke: '#94a3b8', 'stroke-width': 1.5 }));
    svg.appendChild(el('text', { x: 254, y: 158, 'text-anchor': 'middle', fill: '#fff', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, 'σ·×'));

    // Arrow to down
    svg.appendChild(el('line', { x1: 271, y1: 154, x2: 294, y2: 154, stroke: '#94a3b8', 'stroke-width': 2, 'marker-end': 'url(#ffn-cyan)' }));

    // Down box
    const dStroke = spec.downProtected ? '#10b981' : '#f59e0b';
    const dFill = spec.downProtected ? '#0c2720' : '#2b1e0e';
    svg.appendChild(el('rect', { x: 298, y: 122, width: 118, height: 64, rx: 8, fill: dFill, stroke: dStroke, 'stroke-width': 2.5 }));
    svg.appendChild(el('text', { x: 357, y: 147, 'text-anchor': 'middle', fill: '#fff', 'font-family': 'var(--font-mono)', 'font-size': 12.5, 'font-weight': 700 }, 'down proj'));
    svg.appendChild(el('text', { x: 357, y: 165, 'text-anchor': 'middle', fill: spec.downProtected ? '#34d399' : '#fbbf24', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, spec.downFmt));
    svg.appendChild(el('text', { x: 357, y: 180, 'text-anchor': 'middle', fill: '#cbd5e1', 'font-family': 'var(--font-sans)', 'font-size': 10 }, spec.downProtected ? 'Residual protected' : 'Noise leaks upstream'));

    // Add node back into residual stream
    svg.appendChild(el('line', { x1: 357, y1: 122, x2: 357, y2: 56, stroke: dStroke, 'stroke-width': 2.5, 'marker-end': spec.downProtected ? 'url(#ffn-good)' : 'url(#ffn-warn)' }));
    svg.appendChild(el('circle', { cx: 357, cy: 38, r: 12, fill: '#0b1323', stroke: dStroke, 'stroke-width': 2 }));
    svg.appendChild(el('text', { x: 357, y: 42, 'text-anchor': 'middle', fill: '#fff', 'font-family': 'var(--font-mono)', 'font-size': 14, 'font-weight': 700 }, '+'));

    // Legend footnote inside SVG
    svg.appendChild(el('rect', { x: 24, y: 236, width: 392, height: 32, rx: 6, fill: '#111c31', stroke: '#223454' }));
    svg.appendChild(el('text', { x: 220, y: 256, 'text-anchor': 'middle', fill: '#cbd5e1', 'font-family': 'var(--font-mono)', 'font-size': 10 },
      'Shared dense layers (attn, norms, embed, head) → Q8_0'));
  }

  document.querySelectorAll('[data-frost]').forEach(btn => {
    btn.addEventListener('click', () => {
      curFrost = btn.dataset.frost;
      document.querySelectorAll('[data-frost]').forEach(b => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderFrost();
    });
  });

  document.getElementById('btn-flip-sign').addEventListener('click', () => {
    signBank = signBank === 0 ? 1 : 0;
    renderDecodeTrace();
  });
  decGroupSlider.addEventListener('input', renderDecodeTrace);
  decWeightSlider.addEventListener('input', renderDecodeTrace);
  renderFrost();

  /* =========================================================================
     3. SECTION 3 — Fidelity vs. Bit Budget Explorer
     ========================================================================= */
  const fidelityData = [
    {
      id: 'frost4', name: 'FROST4 (GPTAQ)', family: 'frost', gb: 20.46,
      main: { tv: 0.03309, cvar: 0.4259, flips: 94, flips90: 9 },
      holdout: { tv: 0.03101, cvar: 0.3968, flips: 17, flips90: 0 },
      badge: 'HIGHEST FIDELITY · −25% FLIPS VS UD-IQ4_XS', badgeTone: 'is-good',
      note: 'Cuts confident 1-nat token flips by 25% vs UD-IQ4_XS (94 vs 125 main; 17 vs 22 holdout) with ZERO p ≥ 0.90 flips on holdout and lowest worst-1% tail drift (0.4259).'
    },
    {
      id: 'udiq4', name: 'UD-IQ4_XS (GGUF)', family: 'base', gb: 19.11,
      main: { tv: 0.03637, cvar: 0.4761, flips: 125, flips90: 12 },
      holdout: { tv: 0.03342, cvar: 0.4455, flips: 22, flips90: 2 },
      badge: 'CONVENTIONAL 4-BIT BASELINE', badgeTone: 'is-warn',
      note: 'Strong conventional mixed 4-bit GGUF baseline (19.11 GB). Loses to FROST4 on every fidelity metric and is 0.83 GB too large for full 262K all-VRAM context on a 24 GB RTX 3090.'
    },
    {
      id: 'frost35', name: 'FROST3.5 (Asym)', family: 'frost', gb: 18.28,
      main: { tv: null, cvar: 0.4973, flips: 162, flips90: 11 },
      holdout: { tv: null, cvar: 0.4878, flips: 31, flips90: 3 },
      badge: '24 GB SWEET SPOT · −35% VS IQ3_S', badgeTone: 'is-frost',
      note: 'Cuts confident flips 35% vs IQ3_S (162 vs 248) and 47% vs IQ3_XXS (162 vs 305), while shrinking the main shard 0.83 GB below UD-IQ4_XS—unlocking full 262K all-VRAM context.'
    },
    {
      id: 'frost3', name: 'FROST3 (3.75 bpw)', family: 'frost', gb: 17.18,
      main: { tv: null, cvar: 0.5535, flips: 194, flips90: 17 },
      holdout: { tv: null, cvar: 0.5127, flips: 39, flips90: 4 },
      badge: 'MAX HEADROOM · 17.18 GB SHARD', badgeTone: 'is-frost',
      note: 'Smallest FROST recipe (17.18 GB). Still beats conventional IQ3_S (248 flips) and IQ3_XXS (305 flips) by wide margins while leaving ~1,745 MB free VRAM at 262K INT8 KV.'
    },
    {
      id: 'iq3s', name: 'IQ3_S (GGUF)', family: 'base', gb: null,
      main: { tv: null, cvar: null, flips: 248, flips90: null },
      holdout: { tv: null, cvar: null, flips: null, flips90: null },
      badge: 'CONVENTIONAL 3-BIT BASELINE', badgeTone: 'is-danger',
      note: '248 strong main-set disagreements against BF16—FROST3.5 cuts these confident flips by 35%.'
    },
    {
      id: 'iq3xxs', name: 'IQ3_XXS (GGUF)', family: 'base', gb: null,
      main: { tv: null, cvar: null, flips: 305, flips90: null },
      holdout: { tv: null, cvar: null, flips: null, flips90: null },
      badge: 'CONVENTIONAL 3-BIT BASELINE', badgeTone: 'is-danger',
      note: '305 strong main-set disagreements against BF16—FROST3.5 cuts these confident flips by 47%.'
    }
  ];

  let curSplit = 'main';
  let curFMetric = 'flips';
  let selectedModelId = 'frost4';

  function renderFidelity() {
    const svg = document.getElementById('svg-fidelity');
    svg.innerHTML = '';

    if (curFMetric === 'pareto') {
      // Scatter: Main Shard Size (GB) vs Strong Flips
      const pts = fidelityData.filter(d => d.gb !== null && d[curSplit].flips !== null);
      const pad = { l: 64, r: 30, t: 36, b: 48 };
      const W = 640, H = 310;
      const plotW = W - pad.l - pad.r;
      const plotH = H - pad.t - pad.b;

      const minGB = 16.5, maxGB = 21.0;
      const maxFlips = curSplit === 'main' ? 220 : 45;
      const xOf = gb => pad.l + ((gb - minGB) / (maxGB - minGB)) * plotW;
      const yOf = fl => pad.t + plotH - (fl / maxFlips) * plotH;

      svg.appendChild(el('text', { x: pad.l, y: 20, fill: '#334155', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 },
        `SHARD SIZE (GB) VS. 1-NAT STRONG FLIPS (${curSplit.toUpperCase()} · LOWER-LEFT IS BETTER)`));

      // Grid lines
      for (let i = 0; i <= 4; i++) {
        const val = Math.round((maxFlips / 4) * i);
        const y = yOf(val);
        svg.appendChild(el('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: '#e2e8f0' }));
        svg.appendChild(el('text', { x: pad.l - 10, y: y + 4, 'text-anchor': 'end', fill: '#64748b', 'font-family': 'var(--font-mono)', 'font-size': 10.5 }, val));
      }
      [17, 18, 19, 20, 21].forEach(gb => {
        const x = xOf(gb);
        svg.appendChild(el('line', { x1: x, y1: pad.t, x2: x, y2: pad.t + plotH, stroke: '#f1f5f9' }));
        svg.appendChild(el('text', { x, y: H - 16, 'text-anchor': 'middle', fill: '#64748b', 'font-family': 'var(--font-mono)', 'font-size': 10.5 }, `${gb} GB`));
      });

      // 262K All-VRAM threshold line around 18.5 GB
      const threshX = xOf(18.65);
      svg.appendChild(el('line', { x1: threshX, y1: pad.t, x2: threshX, y2: pad.t + plotH, stroke: '#059669', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
      svg.appendChild(el('text', { x: threshX - 6, y: pad.t + 14, 'text-anchor': 'end', fill: '#059669', 'font-family': 'var(--font-mono)', 'font-size': 10, 'font-weight': 700 }, '← Fits 262K All-VRAM'));

      // Connect FROST frontier
      const frostPts = pts.filter(p => p.family === 'frost').sort((a, b) => a.gb - b.gb);
      const pathD = frostPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.gb).toFixed(1)} ${yOf(p[curSplit].flips).toFixed(1)}`).join(' ');
      svg.appendChild(el('path', { d: pathD, fill: 'none', stroke: '#0284c7', 'stroke-width': 2.5, 'stroke-dasharray': '6 4' }));

      pts.forEach(p => {
        const cx = xOf(p.gb);
        const cy = yOf(p[curSplit].flips);
        const isSel = p.id === selectedModelId;
        const fill = p.family === 'frost' ? '#0284c7' : '#d97706';
        const g = el('g', { class: 'svg-clickable' });
        if (isSel) g.appendChild(el('circle', { cx, cy, r: 14, fill, opacity: 0.18 }));
        g.appendChild(el('circle', { cx, cy, r: isSel ? 8.5 : 7, fill, stroke: '#fff', 'stroke-width': 2 }));
        const offsets = {
          frost3: { dx: 0, dy: -14, anchor: 'middle' },
          frost35: { dx: -10, dy: 20, anchor: 'end' },
          udiq4: { dx: 10, dy: 20, anchor: 'start' },
          frost4: { dx: 0, dy: 22, anchor: 'middle' }
        };
        const off = offsets[p.id] || { dx: 0, dy: 20, anchor: 'middle' };
        g.appendChild(el('text', {
          x: cx + off.dx, y: cy + off.dy, 'text-anchor': off.anchor,
          fill: '#0f172a', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700,
          style: 'paint-order: stroke; stroke: #ffffff; stroke-width: 4px; stroke-linejoin: round;'
        }, `${p.name.split(' ')[0]} (${p[curSplit].flips})`));
        g.addEventListener('click', () => { selectedModelId = p.id; renderFidelity(); });
        svg.appendChild(g);
      });
    } else {
      // Horizontal Bar Chart
      const rows = fidelityData.filter(d => d[curSplit][curFMetric] !== null);
      const maxVal = Math.max(...rows.map(r => r[curSplit][curFMetric]), 1);
      const pad = { l: 150, r: 78, t: 36, b: 22 };
      const W = 640, H = 310;
      const barAreaW = W - pad.l - pad.r;
      const rowH = Math.min(44, (H - pad.t - pad.b) / rows.length);

      const metricTitles = {
        flips: `1-NAT STRONG DISAGREEMENTS (${curSplit.toUpperCase()} · LOWER IS BETTER)`,
        flips90: `HIGH-CONFIDENCE FLIPS AT p ≥ 0.90 (${curSplit.toUpperCase()} · LOWER IS BETTER)`,
        cvar: `CVaR 1% WORST-TAIL TV DISTANCE (${curSplit.toUpperCase()} · LOWER IS BETTER)`
      };
      svg.appendChild(el('text', { x: 16, y: 20, fill: '#334155', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, metricTitles[curFMetric]));

      rows.forEach((r, idx) => {
        const val = r[curSplit][curFMetric];
        const y = pad.t + idx * rowH + 6;
        const barH = Math.max(22, rowH - 12);
        const w = Math.max(4, (val / maxVal) * barAreaW);
        const isSel = r.id === selectedModelId;
        const barCol = r.family === 'frost' ? (r.id === 'frost4' ? '#059669' : '#0284c7') : '#d97706';

        const g = el('g', { class: 'svg-clickable' });
        if (isSel) {
          g.appendChild(el('rect', { x: 6, y: y - 4, width: W - 12, height: barH + 8, rx: 8, fill: '#f0f9ff', stroke: '#7dd3fc' }));
        }
        g.appendChild(el('text', {
          x: pad.l - 10, y: y + barH / 2 + 4, 'text-anchor': 'end',
          fill: isSel ? '#0f172a' : '#334155', 'font-family': 'var(--font-mono)', 'font-size': 11.5, 'font-weight': isSel ? 700 : 600
        }, r.name));
        g.appendChild(el('rect', { x: pad.l, y, width: barAreaW, height: barH, rx: 5, fill: '#f1f5f9' }));
        g.appendChild(el('rect', { x: pad.l, y, width: w, height: barH, rx: 5, fill: barCol }));
        const fmtVal = curFMetric === 'cvar' ? val.toFixed(4) : String(val);
        g.appendChild(el('text', {
          x: pad.l + w + 8, y: y + barH / 2 + 4,
          fill: '#0f172a', 'font-family': 'var(--font-mono)', 'font-size': 12, 'font-weight': 700
        }, fmtVal));

        g.addEventListener('click', () => { selectedModelId = r.id; renderFidelity(); });
        svg.appendChild(g);
      });
    }

    // Inspector Panel
    const sel = fidelityData.find(d => d.id === selectedModelId) || fidelityData[0];
    const sp = sel[curSplit];
    document.getElementById('fidelity-inspector').innerHTML = `
      <span class="insp-badge ${sel.badgeTone}">${sel.badge}</span>
      <h4 class="insp-title">${sel.name}</h4>
      <div class="insp-kv-grid">
        <div class="insp-kv"><span>Main Shard Size</span><strong>${sel.gb ? sel.gb.toFixed(2) + ' GB' : '3-bit GGUF'}</strong></div>
        <div class="insp-kv"><span>1-Nat Strong Flips</span><strong>${sp.flips !== null ? sp.flips : '—'}</strong></div>
        <div class="insp-kv"><span>Flips at p ≥ 0.90</span><strong>${sp.flips90 !== null ? sp.flips90 : '—'}</strong></div>
        <div class="insp-kv"><span>CVaR 1% Tail TV</span><strong>${sp.cvar !== null ? sp.cvar.toFixed(4) : '—'}</strong></div>
        <div class="insp-kv" style="grid-column: 1 / -1"><span>Mean Full-Vocab TV (${curSplit})</span><strong>${sp.tv !== null ? sp.tv.toFixed(5) : 'Reported via CVaR 1% & flips'}</strong></div>
      </div>
      <p class="insp-note">${sel.note}</p>
      <p class="insp-note" style="font-size:12px;color:var(--ink-3)">Tip: Click any bar or scatter point to inspect exact metrics.</p>
    `;
  }

  document.querySelectorAll('[data-split]').forEach(btn => {
    btn.addEventListener('click', () => {
      curSplit = btn.dataset.split;
      document.querySelectorAll('[data-split]').forEach(b => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      if (curSplit === 'holdout' && (selectedModelId === 'iq3s' || selectedModelId === 'iq3xxs')) selectedModelId = 'frost4';
      renderFidelity();
    });
  });

  document.querySelectorAll('[data-fmetric]').forEach(btn => {
    btn.addEventListener('click', () => {
      curFMetric = btn.dataset.fmetric;
      document.querySelectorAll('[data-fmetric]').forEach(b => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      if (curFMetric !== 'flips' && (selectedModelId === 'iq3s' || selectedModelId === 'iq3xxs')) selectedModelId = 'frost4';
      renderFidelity();
    });
  });
  renderFidelity();

  /* =========================================================================
     4. SECTION 4 — 24 GB VRAM Packing Simulator & Archive Race
     ========================================================================= */
  const USABLE_VRAM = 24122;
  const vramProfiles = {
    frost3: {
      name: 'FROST3 (17.18 GB) — Full 262,144-Token All-VRAM + Maximum Headroom',
      sub: 'Peak 22,377 MB VRAM · Even fits 229,376 tokens in FP16 KV (24,169 MB)',
      pass: true,
      pill: 'PASS · ~1,745 MB free (≥ 512 MB floor)',
      shardMB: 17592,
      kvMB: 3820,
      bufMB: 965,
      freeMB: 1745,
      peakLabel: '22,377 MB peak',
      gpuItems: [
        '<strong>FROST3 Main Shard:</strong> 17.18 GB (all 10,240 experts + shared Q8_0 dense)',
        '<strong>Active INT8 KV Cache:</strong> full <strong>262,144-token</strong> window in GDDR6X',
        '<strong>DFlash-2 Drafter + Buffers:</strong> ~212 MB drafter + CUDA graph & verify buffers'
      ],
      ramItems: [
        '<strong>N-Gram Table (<code>--ple-io ram</code>):</strong> 10.73 GB <code>IQ4_NL</code> per-layer table in system RAM',
        '<strong>KV Overflow:</strong> 0 GB required — entire 262K INT8 KV fits on GPU',
        '<strong>Conversation Archive:</strong> optional <code>--kv-archive-gb</code> pinned RAM slab'
      ],
      perf: '<strong>Headroom Bonus:</strong> ~1,745 MB free VRAM at 262K INT8 KV (or 229,376 tokens in FP16 KV at 24,169 MB).'
    },
    frost35: {
      name: 'FROST3.5 (18.28 GB) — Full 262,144-Token All-VRAM Sweet Spot',
      sub: 'Peak 23,553 MB VRAM at 261,888 tokens (~1,052 MB free & 19.6 GB host RAM at 21K workload)',
      pass: true,
      pill: 'PASS · ~569 MB free (≥ 512 MB floor)',
      shardMB: 18719,
      kvMB: 3869,
      bufMB: 965,
      freeMB: 569,
      peakLabel: '23,553 MB peak',
      gpuItems: [
        '<strong>FROST3.5 Main Shard:</strong> 18.28 GB (all 10,240 experts pinned on GPU)',
        '<strong>Active INT8 KV Cache:</strong> full <strong>262,144-token</strong> context all on GPU',
        '<strong>DFlash-2 + CUDA Buffers:</strong> ~212 MB drafter + graph/verify workspace'
      ],
      ramItems: [
        '<strong>N-Gram Table (<code>--ple-io ram</code>):</strong> 10.73 GB <code>IQ4_NL</code> table (0 MB VRAM)',
        '<strong>Typical Host Footprint:</strong> ~19.6 GB host RAM during 21K-token workloads (~1,052 MB free VRAM)',
        '<strong>Zero SSD Spill:</strong> random N-gram reads hit RAM, never unbuffered NVMe'
      ],
      perf: '<strong>Measured Speed:</strong> <strong>189.6 tok/s</strong> even after reading 261,888 tokens (<strong>224–238 tok/s</strong> on shorter prompts).'
    },
    frost4_naive: {
      name: 'FROST4 (20.46 GB) — Naive 131,072-Token All-VRAM Placement',
      sub: 'Peak 24,285 MB exceeds safe ceiling on a 24,122 MB usable card — violates 512 MB floor',
      pass: false,
      pill: 'FAIL · ~304 MB free (< 512 MB floor)',
      shardMB: 20951,
      kvMB: 2010,
      bufMB: 857,
      freeMB: 304,
      peakLabel: '24,285 MB peak (OOM risk)',
      gpuItems: [
        '<strong>FROST4 Main Shard:</strong> 20.46 GB (all 10,240 experts + shared Q8_0)',
        '<strong>All-VRAM 131K INT8 KV:</strong> crowds out operational headroom (only ~304 MB free)',
        '<strong>Safety Violation:</strong> transient prefill/encode allocations risk OOM crash'
      ],
      ramItems: [
        '<strong>N-Gram Table (<code>--ple-io ram</code>):</strong> 10.73 GB <code>IQ4_NL</code> in host RAM',
        '<strong>KV Streaming Disabled:</strong> forcing 131K KV into VRAM blocks 262K context',
        '<strong>Fix:</strong> enable <code>--kv-resident 65536 --vram-reserve-mib 512</code> (next tab →)'
      ],
      perf: '<strong>Why Naive Fails:</strong> Only ~304 MB free VRAM fails the 512 MB safety floor—and caps context at 131K instead of 262K.'
    },
    frost4_stream: {
      name: 'FROST4 (20.46 GB) + Host-RAM-Streamed KV — Full 262K Context Unlocked',
      sub: '--kv-resident 65536 / 98304 + --vram-reserve-mib 512 · 23.3 GB host RAM · all 10,240 experts stay on GPU',
      pass: true,
      pill: 'PASS · ~756 MB free (≥ 512 MB floor)',
      shardMB: 20951,
      kvMB: 990,
      bufMB: 1425,
      freeMB: 756,
      peakLabel: '~23,366 MB resident',
      gpuItems: [
        '<strong>All 10,240 Experts Pinned in GDDR6X:</strong> zero PCIe expert stalls during decode',
        '<strong>Hot VRAM KV Window:</strong> ~990 MB resident hot KV pages on GPU',
        '<strong>Prefill Scratch Borrowing:</strong> temporarily borrows expert cache for giant prefills, restores all 10,240 experts before decode'
      ],
      ramItems: [
        '<strong>Pinned Host-RAM KV Stream:</strong> <strong>2.58 GB</strong> <code>cudaHostAlloc</code> pinned RAM backs older KV pages',
        '<strong>N-Gram Table (<code>--ple-io ram</code>):</strong> 10.73 GB <code>IQ4_NL</code> table in RAM',
        '<strong>Total Host RAM:</strong> ~23.3 GB system RAM, strictly zero SSD spill'
      ],
      perf: '<strong>Measured Speed:</strong> <strong>195.6–226.8 tok/s</strong> decode and <strong>5,012–5,676 tok/s</strong> prefill with full 262K context & ~756 MB free VRAM.'
    }
  };

  function renderVram(key) {
    const p = vramProfiles[key];
    document.getElementById('vram-prof-name').textContent = p.name;
    document.getElementById('vram-prof-sub').textContent = p.sub;

    const pill = document.getElementById('vram-status-pill');
    pill.textContent = p.pill;
    pill.className = `status-pill ${p.pass ? 'is-pass' : 'is-fail'}`;

    const total = p.shardMB + p.kvMB + p.bufMB + p.freeMB;
    const pct = v => ((v / total) * 100).toFixed(2);
    document.getElementById('vram-bar').innerHTML = `
      <div class="vb-seg vb-shard" style="width:${pct(p.shardMB)}%">${(p.shardMB / 1024).toFixed(2)} GB Shard</div>
      <div class="vb-seg vb-kv" style="width:${pct(p.kvMB)}%">${p.kvMB >= 1600 ? p.kvMB + ' MB KV' : 'KV'}</div>
      <div class="vb-seg vb-buf" style="width:${pct(p.bufMB)}%">${p.bufMB >= 1100 ? 'Buf' : ''}</div>
      <div class="vb-seg vb-free ${p.pass ? '' : 'is-low'}" style="width:${pct(p.freeMB)}%"></div>
    `;

    document.getElementById('vram-legend').innerHTML = `
      <span class="vl-item"><span class="swatch" style="background:#0f172a"></span>Weights: ${(p.shardMB / 1024).toFixed(2)} GB (${p.shardMB.toLocaleString()} MB)</span>
      <span class="vl-item"><span class="swatch" style="background:var(--frost)"></span>GPU Active KV: ~${p.kvMB.toLocaleString()} MB</span>
      <span class="vl-item"><span class="swatch" style="background:var(--violet)"></span>DFlash-2 + Buffers: ~${p.bufMB.toLocaleString()} MB</span>
      <span class="vl-item"><span class="swatch" style="background:${p.pass ? '#10b981' : 'var(--danger)'}"></span>Free Headroom: ~${p.freeMB.toLocaleString()} MB (${p.peakLabel})</span>
    `;

    document.getElementById('tier-gpu-list').innerHTML = p.gpuItems.map(i => `<li>${i}</li>`).join('');
    document.getElementById('tier-ram-list').innerHTML = p.ramItems.map(i => `<li>${i}</li>`).join('');
    document.getElementById('tier-perf-note').innerHTML = p.perf;
  }

  document.querySelectorAll('[data-vram]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-vram]').forEach(b => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      renderVram(btn.dataset.vram);
    });
  });
  renderVram('frost35');

  // Replay Conversation Archive Race
  document.getElementById('btn-run-archive').addEventListener('click', () => {
    const cold = document.getElementById('race-cold');
    const warm = document.getElementById('race-warm');
    cold.style.transition = 'none';
    warm.style.transition = 'none';
    cold.style.width = '0%';
    warm.style.width = '0%';
    void cold.offsetWidth;
    cold.style.transition = 'width 1.1s linear';
    warm.style.transition = 'width 0.26s linear';
    cold.style.width = '100%';
    warm.style.width = '23.65%';
  });

  /* =========================================================================
     5. SECTION 5 — Speculative Tree & Sampling Trap Lab
     ========================================================================= */
  let curSpec = 'pastree';

  function renderSpecSVG() {
    const svg = document.getElementById('svg-spec');
    svg.innerHTML = '';

    const titleMap = {
      plain: 'PLAIN DECODE (BATCH = 1 · 1 WEIGHT READ PER TOKEN)',
      dflash: 'DFLASH-2 LINEAR DRAFTING (τ = 3.10 · SINGLE REJECTION DROPS TAIL)',
      pastree: 'PASTREE-16 TREE SPECULATION (τ = 3.43 · 16 BRANCHES IN 1 PASS)'
    };
    svg.appendChild(el('text', { x: 18, y: 24, fill: '#94a3b8', 'font-family': 'var(--font-mono)', 'font-size': 10.5, 'font-weight': 700 }, titleMap[curSpec]));

    // Target weight-read bar at bottom
    svg.appendChild(el('rect', { x: 18, y: 246, width: 504, height: 48, rx: 8, fill: '#111c31', stroke: '#223454' }));
    svg.appendChild(el('text', { x: 32, y: 266, fill: '#38bdf8', 'font-family': 'var(--font-mono)', 'font-size': 10.5, 'font-weight': 700 },
      '1× TARGET PASS (3B ACTIVE WEIGHTS STREAMED FROM GDDR6X)'));
    const subText = curSpec === 'plain'
      ? 'Yields 1 token · Tensor Cores mostly idle (172–181 tok/s)'
      : curSpec === 'dflash'
        ? 'Verifies 4 drafted tokens in 1 pass · Bit-for-bit identical at T=0 (up to 238.2 tok/s)'
        : 'Verifies all 16 tree nodes simultaneously · +10.6% greedy, +39.6% post-23K-prefill';
    svg.appendChild(el('text', { x: 32, y: 284, fill: '#cbd5e1', 'font-family': 'var(--font-sans)', 'font-size': 11.5 }, subText));

    const drawToken = (cx, cy, label, state) => {
      const fills = { root: '#0284c7', accept: '#059669', reject: '#7f1d1d', prune: '#1e293b' };
      const strokes = { root: '#38bdf8', accept: '#34d399', reject: '#ef4444', prune: '#475569' };
      svg.appendChild(el('circle', { cx, cy, r: 16, fill: fills[state], stroke: strokes[state], 'stroke-width': 2 }));
      svg.appendChild(el('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', fill: state === 'prune' ? '#94a3b8' : '#fff', 'font-family': 'var(--font-mono)', 'font-size': 10.5, 'font-weight': 700 }, label));
    };

    if (curSpec === 'plain') {
      drawToken(110, 130, 't0', 'root');
      svg.appendChild(el('line', { x1: 126, y1: 130, x2: 244, y2: 130, stroke: '#38bdf8', 'stroke-width': 2.5 }));
      drawToken(260, 130, 't+1', 'accept');
      svg.appendChild(el('rect', { x: 315, y: 98, width: 196, height: 64, rx: 8, fill: '#1e293b', stroke: '#475569', 'stroke-dasharray': '4 3' }));
      svg.appendChild(el('text', { x: 413, y: 125, 'text-anchor': 'middle', fill: '#fbbf24', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, 'IDLE TENSOR CORES'));
      svg.appendChild(el('text', { x: 413, y: 145, 'text-anchor': 'middle', fill: '#94a3b8', 'font-family': 'var(--font-sans)', 'font-size': 11 }, 'Waiting on 3B weight stream'));
    } else if (curSpec === 'dflash') {
      const xs = [68, 168, 268, 368, 468];
      const labels = ['t0', 'd1 ✓', 'd2 ✓', 'd3 ✗', 'd4 —'];
      const states = ['root', 'accept', 'accept', 'reject', 'prune'];
      for (let i = 0; i < xs.length - 1; i++) {
        svg.appendChild(el('line', {
          x1: xs[i] + 16, y1: 126, x2: xs[i + 1] - 16, y2: 126,
          stroke: i < 2 ? '#34d399' : '#ef4444', 'stroke-width': 2.5,
          'stroke-dasharray': i >= 2 ? '4 3' : 'none'
        }));
      }
      xs.forEach((x, i) => drawToken(x, 126, labels[i], states[i]));
      svg.appendChild(el('text', { x: 418, y: 170, 'text-anchor': 'middle', fill: '#fca5a5', 'font-family': 'var(--font-mono)', 'font-size': 10.5 }, '1 miss discards entire suffix'));
      svg.appendChild(el('text', { x: 168, y: 170, 'text-anchor': 'middle', fill: '#34d399', 'font-family': 'var(--font-mono)', 'font-size': 10.5 }, 'Avg τ = 3.10 tokens/step'));
    } else {
      // 16-node probability tree (root + 3 depth levels)
      const nodes = [
        { id: 0, x: 46, y: 136, l: 't0', s: 'root', p: null },
        // Depth 1 (3 branches)
        { id: 1, x: 136, y: 74, l: 'a1', s: 'accept', p: 0 },
        { id: 2, x: 136, y: 136, l: 'b1', s: 'prune', p: 0 },
        { id: 3, x: 136, y: 198, l: 'c1', s: 'prune', p: 0 },
        // Depth 2 (5 nodes)
        { id: 4, x: 236, y: 52, l: 'a2✗', s: 'reject', p: 1 },
        { id: 5, x: 236, y: 96, l: 'a2′✓', s: 'accept', p: 1 },
        { id: 6, x: 236, y: 136, l: 'b2', s: 'prune', p: 2 },
        { id: 7, x: 236, y: 176, l: 'c2', s: 'prune', p: 3 },
        { id: 8, x: 236, y: 214, l: 'c2′', s: 'prune', p: 3 },
        // Depth 3 (6 nodes)
        { id: 9, x: 338, y: 44, l: 'n9', s: 'prune', p: 4 },
        { id: 10, x: 338, y: 78, l: 'a3✓', s: 'accept', p: 5 },
        { id: 11, x: 338, y: 112, l: 'n11', s: 'prune', p: 5 },
        { id: 12, x: 338, y: 146, l: 'n12', s: 'prune', p: 6 },
        { id: 13, x: 338, y: 178, l: 'n13', s: 'prune', p: 7 },
        { id: 14, x: 338, y: 212, l: 'n14', s: 'prune', p: 8 },
        // Depth 4 winning bonus node
        { id: 15, x: 442, y: 78, l: 'a4✓', s: 'accept', p: 10 }
      ];
      // Draw edges
      nodes.forEach(n => {
        if (n.p === null) return;
        const par = nodes[n.p];
        const isWin = n.s === 'accept' && (par.s === 'accept' || par.s === 'root');
        const col = isWin ? '#34d399' : n.s === 'reject' ? '#ef4444' : '#334155';
        svg.appendChild(el('line', { x1: par.x, y1: par.y, x2: n.x, y2: n.y, stroke: col, 'stroke-width': isWin ? 3 : 1.5 }));
      });
      nodes.forEach(n => drawToken(n.x, n.y, n.l, n.s));
      // Clean callout pill in open right space (x: 374..522, y: 148..204)
      svg.appendChild(el('rect', { x: 374, y: 148, width: 148, height: 52, rx: 8, fill: '#0c2720', stroke: '#10b981', 'stroke-width': 1.5 }));
      svg.appendChild(el('text', { x: 448, y: 170, 'text-anchor': 'middle', fill: '#34d399', 'font-family': 'var(--font-mono)', 'font-size': 10, 'font-weight': 700 }, 'Alternate branch'));
      svg.appendChild(el('text', { x: 448, y: 186, 'text-anchor': 'middle', fill: '#e2e8f0', 'font-family': 'var(--font-mono)', 'font-size': 10 }, 'survives! (τ = 3.43)'));
    }
  }

  document.querySelectorAll('[data-spec]').forEach(btn => {
    btn.addEventListener('click', () => {
      curSpec = btn.dataset.spec;
      document.querySelectorAll('[data-spec]').forEach(b => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      renderSpecSVG();
    });
  });
  renderSpecSVG();

  // Sampling Trap Sliders & Presets
  const sTemp = document.getElementById('s-temp');
  const sTopk = document.getElementById('s-topk');
  const sTopp = document.getElementById('s-topp');
  const sMinp = document.getElementById('s-minp');

  function updateTrap() {
    const T = parseFloat(sTemp.value);
    const topk = parseInt(sTopk.value, 10);
    const topp = parseFloat(sTopp.value);
    const minp = parseFloat(sMinp.value);

    document.getElementById('sv-temp').textContent = T.toFixed(1);
    document.getElementById('sv-topk').textContent = String(topk);
    document.getElementById('sv-topp').textContent = topp.toFixed(2);
    document.getElementById('sv-minp').textContent = minp.toFixed(2);

    const isFiltered = T > 0 && (topk > 0 || topp < 1.0 || minp > 0);
    const box = document.getElementById('trap-readout');
    const modeEl = document.getElementById('tr-mode');
    const speedEl = document.getElementById('tr-speed');
    const descEl = document.getElementById('tr-desc');

    if (isFiltered) {
      box.className = 'trap-readout is-serial';
      modeEl.textContent = 'SERIAL FALLBACK · 4× SPEED CLIFF';
      speedEl.textContent = '~41 tok/s';
      descEl.innerHTML = `Filtered sampling (<code>T=${T.toFixed(1)}</code> with <code>top_k=${topk}, top_p=${topp.toFixed(2)}, min_p=${minp.toFixed(2)}</code>) breaks the fused GPU Gumbel-max CUDA graph on the <code>sm_86</code> Glimmer runner, silently dropping to <strong>serial mode (<code>τ = 1</code>, no drafting)</strong>.`;
    } else {
      box.className = 'trap-readout is-graph';
      modeEl.textContent = T === 0 ? 'CUDA GRAPH · GREEDY (T = 0)' : 'CUDA GRAPH · GPU GUMBEL-MAX';
      speedEl.textContent = T === 0 ? '~167 tok/s' : '~157–167 tok/s';
      descEl.innerHTML = T === 0
        ? '<code>PASTree-16</code> runs 100% inside the captured CUDA graph (<code>τ = 3.43</code>), producing bit-for-bit identical greedy output.'
        : 'Pure-temperature sampling (<code>top_k=0, top_p=1.0, min_p=0.0</code>) runs via fused <strong>GPU Gumbel-max</strong> inside the CUDA graph with full tree speculation intact.';
    }
  }

  [sTemp, sTopk, sTopp, sMinp].forEach(inp => inp.addEventListener('input', () => {
    document.querySelectorAll('[data-spreset]').forEach(b => b.classList.remove('is-active'));
    updateTrap();
  }));

  document.querySelectorAll('[data-spreset]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-spreset]').forEach(b => b.classList.toggle('is-active', b === btn));
      const p = btn.dataset.spreset;
      if (p === 'greedy') { sTemp.value = 0; sTopk.value = 0; sTopp.value = 1.00; sMinp.value = 0; }
      if (p === 'pure') { sTemp.value = 0.2; sTopk.value = 0; sTopp.value = 1.00; sMinp.value = 0; }
      if (p === 'trap') { sTemp.value = 0.7; sTopk.value = 0; sTopp.value = 0.95; sMinp.value = 0; }
      updateTrap();
    });
  });
  updateTrap();

  /* =========================================================================
     6. SECTION 6 — Concurrency Crossover Chart
     ========================================================================= */
  const crossSeries = [
    {
      id: 'p1_off', label: 'p1 (PASTree-16, fast-pp OFF)', color: '#d97706', free: '5,260 MB', prefill: '1,381 tok/s', pass: true,
      pts: { 4: { wall: 4.62, ttft: 3.59, agg: 166.3 }, 8: { wall: 9.16, ttft: 7.88, agg: 167.7 }, 16: { wall: 18.38, ttft: 16.65, agg: 167.2 } }
    },
    {
      id: 'p8_on', label: 'p8 (fast-pp ON)', color: '#7c3aed', free: '1,328 MB', prefill: '2,601 tok/s', pass: true,
      pts: { 4: { wall: 5.61, ttft: 1.05, agg: 137.0 }, 8: { wall: 7.08, ttft: 2.09, agg: 216.8 }, 16: { wall: 13.89, ttft: 8.88, agg: 221.1 } }
    },
    {
      id: 'p16_off', label: 'p16 (fast-pp OFF)', color: '#64748b', free: '7,334 MB', prefill: '1,551 tok/s', pass: true,
      pts: { 4: { wall: 6.15, ttft: 1.59, agg: 124.9 }, 8: { wall: 8.17, ttft: 3.18, agg: 188.0 }, 16: { wall: 12.17, ttft: 6.40, agg: 252.5 } }
    },
    {
      id: 'p16_on', label: 'p16 (fast-pp ON)', color: '#0284c7', free: '1,322 MB', prefill: '2,581 tok/s', pass: true,
      pts: { 4: { wall: 5.62, ttft: 1.06, agg: 136.7 }, 8: { wall: 7.10, ttft: 2.11, agg: 216.4 }, 16: { wall: 10.04, ttft: 4.27, agg: 306.1 } }
    }
  ];

  let curN = 16;
  let curCMetric = 'agg';

  function renderCrossover() {
    const svg = document.getElementById('svg-crossover');
    svg.innerHTML = '';

    const pad = { l: 58, r: 28, t: 38, b: 64 };
    const W = 640, H = 310;
    const plotW = W - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;

    const ns = [4, 8, 16];
    const xPos = { 4: pad.l + 44, 8: pad.l + plotW * 0.5, 16: W - pad.r - 44 };
    const yMax = curCMetric === 'agg' ? 330 : curCMetric === 'wall' ? 20 : 18;
    const yOf = v => pad.t + plotH - (v / yMax) * plotH;

    const titleMap = {
      agg: 'AGGREGATE DECODE THROUGHPUT (tok/s · HIGHER IS BETTER)',
      wall: 'BATCH WALL-CLOCK TIME (SECONDS · LOWER IS BETTER)',
      ttft: '95TH-PERCENTILE TIME TO FIRST TOKEN (SECONDS · LOWER IS BETTER)'
    };
    svg.appendChild(el('text', { x: pad.l, y: 20, fill: '#334155', 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700 }, titleMap[curCMetric]));

    // Crossover shaded band between N=4 and N=8
    const bandL = xPos[4] + (xPos[8] - xPos[4]) * 0.25;
    const bandW = (xPos[8] - xPos[4]) * 0.5;
    svg.appendChild(el('rect', { x: bandL, y: pad.t, width: bandW, height: plotH, fill: '#fef3c7', opacity: 0.45 }));
    svg.appendChild(el('text', { x: bandL + bandW / 2, y: pad.t + 14, 'text-anchor': 'middle', fill: '#92400e', 'font-family': 'var(--font-mono)', 'font-size': 9.5, 'font-weight': 700 }, 'CROSSOVER ZONE'));

    // Highlight selected N vertical guide
    svg.appendChild(el('line', { x1: xPos[curN], y1: pad.t, x2: xPos[curN], y2: pad.t + plotH, stroke: '#0f172a', 'stroke-width': 1.5, 'stroke-dasharray': '4 3', opacity: 0.35 }));

    // Horizontal grid
    for (let i = 0; i <= 4; i++) {
      const v = (yMax / 4) * i;
      const y = yOf(v);
      svg.appendChild(el('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: '#e2e8f0' }));
      svg.appendChild(el('text', { x: pad.l - 10, y: y + 4, 'text-anchor': 'end', fill: '#64748b', 'font-family': 'var(--font-mono)', 'font-size': 10.5 },
        curCMetric === 'agg' ? Math.round(v) : v.toFixed(0) + 's'));
    }

    // X labels
    ns.forEach(n => {
      const isSel = n === curN;
      svg.appendChild(el('text', {
        x: xPos[n], y: pad.t + plotH + 22, 'text-anchor': 'middle',
        fill: isSel ? '#0f172a' : '#64748b', 'font-family': 'var(--font-mono)', 'font-size': 12, 'font-weight': isSel ? 800 : 600
      }, `N = ${n}`));
    });

    // Plot series
    crossSeries.forEach(s => {
      const d = ns.map((n, i) => `${i === 0 ? 'M' : 'L'} ${xPos[n]} ${yOf(s.pts[n][curCMetric]).toFixed(1)}`).join(' ');
      svg.appendChild(el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': s.id === 'p16_on' || s.id === 'p1_off' ? 3 : 2, 'stroke-dasharray': s.id === 'p16_off' ? '5 4' : 'none' }));

      ns.forEach(n => {
        const val = s.pts[n][curCMetric];
        const cx = xPos[n];
        const cy = yOf(val);
        const isFocus = n === curN;
        svg.appendChild(el('circle', { cx, cy, r: isFocus ? 6 : 4, fill: s.color, stroke: '#fff', 'stroke-width': 1.8 }));
        if (isFocus && (s.id === 'p16_on' || s.id === 'p1_off' || (n === 8 && s.id === 'p8_on'))) {
          let dy = -11;
          if (s.id === 'p8_on' && n === 8) dy = 18;
          if (s.id === 'p16_on' && n === 16 && curCMetric !== 'agg') dy = 18;
          if (s.id === 'p1_off' && n === 16 && curCMetric === 'agg') dy = 18;
          if (s.id === 'p16_on' && n === 4 && curCMetric === 'agg') dy = 18;
          svg.appendChild(el('text', {
            x: cx + (n === 16 ? -8 : 8), y: cy + dy, 'text-anchor': n === 16 ? 'end' : 'start',
            fill: s.color, 'font-family': 'var(--font-mono)', 'font-size': 11, 'font-weight': 700,
            style: 'paint-order: stroke; stroke: #ffffff; stroke-width: 4px; stroke-linejoin: round;'
          }, curCMetric === 'agg' ? `${val}` : `${val}s`));
        }
      });
    });

    // Legend row at bottom
    const legendItems = [
      { label: 'p16 + fast-pp ON', col: '#0284c7' },
      { label: 'p8 + fast-pp ON', col: '#7c3aed' },
      { label: 'p16 fast-pp OFF', col: '#64748b' },
      { label: 'p1 PASTree-16', col: '#d97706' }
    ];
    legendItems.forEach((it, idx) => {
      const lx = pad.l + idx * 142;
      const ly = H - 14;
      svg.appendChild(el('rect', { x: lx, y: ly - 8, width: 12, height: 4, rx: 2, fill: it.col }));
      svg.appendChild(el('text', { x: lx + 17, y: ly - 2, fill: '#334155', 'font-family': 'var(--font-mono)', 'font-size': 10.5, 'font-weight': 600 }, it.label));
    });

    // Inspector readout for curN
    const p1 = crossSeries[0].pts[curN];
    const p8 = crossSeries[1].pts[curN];
    const p16 = crossSeries[3].pts[curN];

    let html = '';
    if (curN === 4) {
      html = `
        <span class="insp-badge is-warn">WINNER AT N = 4 · p1 PASTree-16</span>
        <h4 class="insp-title">Speculative Tree Beats Small Batches</h4>
        <div class="insp-kv-grid">
          <div class="insp-kv"><span>p1 Wall / Agg</span><strong>${p1.wall} s · ${p1.agg}</strong></div>
          <div class="insp-kv"><span>p16 Wall / Agg</span><strong>${p16.wall} s · ${p16.agg}</strong></div>
          <div class="insp-kv"><span>p1 TTFT p95</span><strong>${p1.ttft} s</strong></div>
          <div class="insp-kv"><span>p16 TTFT p95</span><strong>${p16.ttft} s</strong></div>
        </div>
        <p class="insp-note">At N = 4, <code>PASTree-16</code> feeds 16 draft tokens per target step whereas 4 real users only form a batch of 4—finishing <strong>1.0 s faster</strong> (<code>4.62 s</code> vs <code>5.62 s</code>) with higher aggregate throughput (<code>166.3</code> vs <code>136.7 tok/s</code>).</p>
      `;
    } else if (curN === 8) {
      html = `
        <span class="insp-badge is-frost">CROSSOVER PASSED · p8 / p16 WIN</span>
        <h4 class="insp-title">Paged Continuous Batching Overtakes Tree Speculation</h4>
        <div class="insp-kv-grid">
          <div class="insp-kv"><span>p8 Wall / Agg</span><strong>${p8.wall} s · ${p8.agg}</strong></div>
          <div class="insp-kv"><span>p1 Wall / Agg</span><strong>${p1.wall} s · ${p1.agg}</strong></div>
          <div class="insp-kv"><span>p8 TTFT p95</span><strong>${p8.ttft} s (−73%)</strong></div>
          <div class="insp-kv"><span>p1 TTFT p95</span><strong>${p1.ttft} s</strong></div>
        </div>
        <p class="insp-note">By N = 8, queuing behind single-slot <code>p1</code> pushes TTFT p95 to <code>7.88 s</code>. Paged batching (<code>p8</code>/<code>p16</code> + <code>--fast-prefill</code>) drops TTFT p95 to <code>2.09 s</code> and lifts aggregate throughput to <strong><code>216.8 tok/s</code></strong>.</p>
      `;
    } else {
      html = `
        <span class="insp-badge is-good">DOMINANT AT N = 16 · p16 + fast-prefill ON</span>
        <h4 class="insp-title">1.83× Throughput &amp; 3.9× Lower Tail TTFT</h4>
        <div class="insp-kv-grid">
          <div class="insp-kv"><span>Wall Time</span><strong>10.04 s (1.83×)</strong></div>
          <div class="insp-kv"><span>TTFT p95</span><strong>4.27 s (3.9×)</strong></div>
          <div class="insp-kv"><span>Agg Decode</span><strong>306.1 tok/s</strong></div>
          <div class="insp-kv"><span>Free VRAM</span><strong>1,322 MB PASS</strong></div>
        </div>
        <p class="insp-note">At N = 16 (and <code>T = 0.2</code>: <code>10.25 s</code> / <code>299.7 tok/s</code>), <code>--parallel 16 --fast-prefill</code> crushes single-slot queuing (<code>18.38 s</code> wall, <code>16.65 s</code> TTFT p95) and boosts delta prefill <strong>1.66×</strong> (<code>1,551 → 2,581 tok/s</code>).</p>
      `;
    }
    document.getElementById('crossover-inspector').innerHTML = html;
  }

  document.querySelectorAll('[data-n]').forEach(btn => {
    btn.addEventListener('click', () => {
      curN = Number(btn.dataset.n);
      document.querySelectorAll('[data-n]').forEach(b => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      renderCrossover();
    });
  });

  document.querySelectorAll('[data-cmetric]').forEach(btn => {
    btn.addEventListener('click', () => {
      curCMetric = btn.dataset.cmetric;
      document.querySelectorAll('[data-cmetric]').forEach(b => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      renderCrossover();
    });
  });
  renderCrossover();

  /* =========================================================================
     7. SECTION 7 — Host CPU Core Partitioning & Zero-Disk-Spill Flags
     ========================================================================= */
  function renderCores(mode) {
    const grid = document.getElementById('cores-grid');
    const isPart = mode === 'partitioned';
    let html = '';
    for (let i = 0; i < 16; i++) {
      if (isPart) {
        const isA = i < 8;
        html += `<div class="core-cell ${isA ? 'is-a' : 'is-b'}"><span class="c-id">Core ${i}</span><span class="c-tag">${isA ? 'Svc A' : 'Svc B'}</span></div>`;
      } else {
        const clash = i % 3 !== 2;
        html += `<div class="core-cell ${clash ? 'is-clash' : 'is-a'}"><span class="c-id">Core ${i}</span><span class="c-tag">${clash ? 'A+B!' : 'Svc A'}</span></div>`;
      }
    }
    grid.innerHTML = html;

    document.getElementById('cpu-caption').textContent = isPart
      ? 'Non-overlapping core sets (honoring cpuset): Service A (Cores 0–7) & Service B (Cores 8–15) — zero cache thrashing'
      : 'Unpartitioned Linux host: Tokenization, N-gram RAM lookups, CPU vision, and HTTP threads collide across shared cores';

    const setM = (id, val, delta, good) => {
      document.getElementById(id).textContent = val;
      const d = document.getElementById(id + '-delta');
      d.textContent = delta;
      d.className = `cm-delta ${good ? 'good' : 'bad'}`;
    };
    if (isPart) {
      setM('cm-decode', '263 tok/s', '+81% vs 145 tok/s', true);
      setM('cm-prefill', '2,930 tok/s', '+92% vs 1,524 tok/s', true);
      setM('cm-wait', '1.4 ms', 'down from 2,743 ms / req', true);
    } else {
      setM('cm-decode', '145 tok/s', '−45% contended loss', false);
      setM('cm-prefill', '1,524 tok/s', '−48% contended loss', false);
      setM('cm-wait', '2,743 ms', 'severe host scheduling wait', false);
    }
  }

  document.querySelectorAll('[data-cpu]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-cpu]').forEach(b => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      renderCores(btn.dataset.cpu);
    });
  });
  renderCores('partitioned');

  const flagCopy = {
    spill: '<strong>Eliminates silent NVMe overflow:</strong> Default inference engines can claim up to 25% of free disk for overflow conversation states, trading millisecond RAM latencies for unpredictable storage stalls and unnecessary flash wear. Setting <code>--conversation-spill-mib 0</code> locks disk spill strictly off.',
    ple: '<strong>Eliminates random storage I/O cliffs:</strong> Keeps the entire <code>10.73 GB</code> <code>IQ4_NL</code> per-layer N-gram lookup table resident in host system RAM—saving 10.73 GB of VRAM while avoiding slow unbuffered random SSD reads.',
    kv: '<strong>Deterministic pinned-RAM overflow &amp; instant context switching:</strong> <code>--kv-resident</code> streams older KV pages to <code>2.58 GB</code> of <code>cudaHostAlloc</code> pinned RAM (unlocking 262K context on <code>FROST4</code>), while <code>--kv-archive-gb</code> parks/restores inactive conversations in <code>19.3 ms</code> (<code>2.50 ms</code> PCIe DMA) with zero disk writes.',
    vision: '<strong>Multimodal without sacrificing VRAM:</strong> Running <code>mmproj-F16</code> (<code>~858 MB</code>) via <code>tundra-vision</code> on host CPU threads consumes <strong>0 MB of GPU VRAM</strong> and finishes in a median <strong>1.15 s</strong> per image across 14 measured encodes.'
  };

  function setFlag(key) {
    document.getElementById('flag-detail').innerHTML = flagCopy[key];
  }
  document.querySelectorAll('[data-flag]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-flag]').forEach(b => b.classList.toggle('is-active', b === btn));
      setFlag(btn.dataset.flag);
    });
  });
  setFlag('spill');
})();
