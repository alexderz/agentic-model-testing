/* ==========================================================================
   Tundra Ampere (RTX 3090 / sm_86) Interactive Teaching Canvas
   Pure Vanilla JS · Canvas2D + SVG · Zero External Dependencies
   ========================================================================== */

(() => {
  'use strict';

  const COLORS = {
    green: '#76b900',
    greenLight: '#bff230',
    greenDark: '#3f8500',
    black: '#000000',
    panel: '#121212',
    surface: '#1a1a1a',
    white: '#ffffff',
    gray300: '#a7a7a7',
    gray400: '#898989',
    gray500: '#757575',
    border: '#3a3a3a',
    orange: '#df6500',
    yellow: '#ef9100',
    red: '#e52020',
    redDark: '#650b0b',
    blue: '#0046a4',
    teal: '#1eaedb',
    brightBlue: '#007fff',
    purple: '#4d1368',
    purpleLight: '#c48be6',
  };

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    paused: prefersReducedMotion,
    t: 0,
    lastTs: 0,
    siliconMode: 'compare',
    frostType: 'frost3',
    frostBank: 0,
    frostSelectedGroup: 0,
    asymUniform3Bit: false,
    fidSplit: 'main',
    fidMetric: 'flips',
    vramProfile: 'frost35',
    dmaClock: 0,
    specMode: 'pastree',
    temp: 0.2,
    filterOn: false,
    raceN: 16,
    raceClock: 0,
    cpuMode: 'partitioned',
  };

  /* ------------------------------------------------------------------------
     Utility: HiDPI Canvas Setup & Rounded Rect
     ------------------------------------------------------------------------ */
  function setupHiDPI(canvas) {
    if (!canvas) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = parseInt(canvas.getAttribute('width'), 10);
    const h = parseInt(canvas.getAttribute('height'), 10);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function fillStrokeBox(ctx, x, y, w, h, fill, stroke, lineWidth = 1) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
  }

  function drawArrow(ctx, x1, y1, x2, y2, color, width = 2) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const head = 6 + width;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPulseDot(ctx, x, y, r, color) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r + 3, 0, Math.PI * 2);
    ctx.fillStyle = color + '33';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     Global Nav, Scrollspy & Motion Toggle
     ------------------------------------------------------------------------ */
  const motionBtn = document.getElementById('globalMotionToggle');
  function syncMotionUI() {
    document.body.classList.toggle('is-paused', state.paused);
    motionBtn.textContent = state.paused ? 'Resume Motion' : 'Pause Motion';
    motionBtn.setAttribute('aria-pressed', String(state.paused));
  }
  motionBtn.addEventListener('click', () => {
    state.paused = !state.paused;
    syncMotionUI();
  });
  syncMotionUI();

  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileNavDrawer = document.getElementById('mobileNavDrawer');
  mobileMenuBtn.addEventListener('click', () => {
    const open = mobileNavDrawer.classList.toggle('open');
    mobileMenuBtn.setAttribute('aria-expanded', String(open));
  });
  mobileNavDrawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      mobileNavDrawer.classList.remove('open');
      mobileMenuBtn.setAttribute('aria-expanded', 'false');
    });
  });

  // Scrollspy for sticky nav
  const navLinks = Array.from(document.querySelectorAll('#navLinks a'));
  const observedSections = navLinks
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);

  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = '#' + entry.target.id;
            navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === id));
          }
        });
      },
      { rootMargin: '-30% 0px -55% 0px' }
    );
    observedSections.forEach((sec) => obs.observe(sec));
  }

  /* ------------------------------------------------------------------------
     HERO CANVAS: Ampere RTX 3090 Vertical Stack Live Dataflow
     ------------------------------------------------------------------------ */
  const heroSurface = setupHiDPI(document.getElementById('heroCanvas'));

  function drawHeroCanvas(t) {
    if (!heroSurface) return;
    const { ctx, w, h } = heroSurface;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#080808';
    ctx.fillRect(0, 0, w, h);

    // Subtle engineering grid
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    for (let x = 20; x < w; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 20; y < h; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Left: GDDR6X 24 GB
    fillStrokeBox(ctx, 14, 18, 132, 182, '#131b0b', COLORS.green, 2);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText('GDDR6X · 24 GB', 22, 36);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillText('936 GB/s Bus', 22, 51);

    const blocks = [
      { y: 62, h: 48, label: '10,240 Experts', sub: 'FROST3.5 / FROST4', c: '#294c00', b: COLORS.green },
      { y: 116, h: 32, label: 'Q8_0 Shared Dense', sub: 'Attn / Norms', c: '#1f2b3a', b: COLORS.teal },
      { y: 154, h: 36, label: 'INT8 KV + DFlash-2', sub: '262K ctx · 212 MB', c: '#2a1639', b: COLORS.purpleLight },
    ];
    blocks.forEach((bk) => {
      fillStrokeBox(ctx, 22, bk.y, 116, bk.h, bk.c, bk.b, 1);
      ctx.fillStyle = '#fff';
      ctx.font = '700 10px Inter, sans-serif';
      ctx.fillText(bk.label, 28, bk.y + 15);
      ctx.fillStyle = '#ccc';
      ctx.font = '400 9.5px ui-monospace, monospace';
      ctx.fillText(bk.sub, 28, bk.y + 28);
    });

    // Center-Top: Shared Memory FROST Decode
    fillStrokeBox(ctx, 184, 18, 152, 78, '#141414', COLORS.teal, 1.5);
    ctx.fillStyle = COLORS.teal;
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText('ON-CHIP SHARED MEM', 194, 36);
    ctx.fillStyle = '#fff';
    ctx.font = '700 11.5px Inter, sans-serif';
    ctx.fillText('FROST Codebook LUT', 194, 54);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 10px ui-monospace, monospace';
    ctx.fillText('128w · Dual-Bank Scale', 194, 70);
    ctx.fillText('Zero FP16 Reg Detour', 194, 84);

    // Center-Bottom: K32 INT8 Tensor Cores
    const tcPulse = 0.5 + 0.5 * Math.sin(t * 4.2);
    fillStrokeBox(ctx, 184, 116, 152, 84, '#111a08', COLORS.green, 2);
    ctx.fillStyle = COLORS.green;
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText('K32 INT8 TENSOR CORE', 194, 134);
    // 4x4 animated systolic matrix
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 6; c++) {
        const active = ((Math.floor(t * 7) + r + c) % 4) === 0;
        ctx.fillStyle = active ? COLORS.greenLight : `rgba(118,185,0,${0.22 + 0.2 * tcPulse})`;
        ctx.fillRect(194 + c * 21, 143 + r * 14, 17, 10);
      }
    }
    ctx.fillStyle = '#e6e6e6';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillText('82 SMs · ≤64 regs/thr', 194, 188);

    // Right-Top: Single-User Output
    fillStrokeBox(ctx, 372, 18, 134, 84, '#141414', COLORS.green, 1.5);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText('SINGLE USER (N=1..4)', 380, 36);
    ctx.fillStyle = '#fff';
    ctx.font = '700 16px ui-monospace, monospace';
    ctx.fillText('238.2 tok/s', 380, 58);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 10px Inter, sans-serif';
    ctx.fillText('DFlash-2 / PASTree-16', 380, 74);
    ctx.fillText('GPU Gumbel-max Graph', 380, 88);

    // Right-Bottom: Concurrent Batch Output
    fillStrokeBox(ctx, 372, 116, 134, 84, '#141414', COLORS.teal, 1.5);
    ctx.fillStyle = COLORS.teal;
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText('BATCHING (N=8..16)', 380, 134);
    ctx.fillStyle = '#fff';
    ctx.font = '700 16px ui-monospace, monospace';
    ctx.fillText('306.1 tok/s', 380, 156);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 10px Inter, sans-serif';
    ctx.fillText('Paged Q8 KV · p16', 380, 172);
    ctx.fillText('W4A8 / INT8 Prefill', 380, 186);

    // Bottom Full Bar: Host Pinned RAM + CPU Vision + Zero SSD
    fillStrokeBox(ctx, 14, 224, 492, 72, '#10161e', COLORS.teal, 1.5);
    ctx.fillStyle = COLORS.teal;
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText('HOST PINNED RAM & PARTITIONED CPU (ZERO VRAM · ZERO SSD SPILL)', 22, 243);
    ctx.fillStyle = '#e5e5e5';
    ctx.font = '600 9.8px ui-monospace, monospace';
    ctx.fillText('• 10.73 GB IQ4_NL N-Gram (--ple-io ram)  • 2.58 GB KV & Archive (2.50ms DMA)', 22, 263);
    ctx.fillText('• mmproj-F16 CPU Vision (1.15s, 0 MB)    • --conversation-spill-mib 0 (OFF)', 22, 281);

    // Connecting arrows & animated packets
    drawArrow(ctx, 146, 58, 184, 58, COLORS.green, 2);
    drawArrow(ctx, 260, 96, 260, 116, COLORS.green, 2);
    drawArrow(ctx, 336, 138, 372, 62, COLORS.green, 2);
    drawArrow(ctx, 336, 158, 372, 158, COLORS.teal, 2);
    drawArrow(ctx, 80, 224, 80, 200, COLORS.teal, 1.5);

    const p1 = (t * 0.9) % 1;
    drawPulseDot(ctx, 146 + p1 * 38, 58, 3.5, COLORS.greenLight);

    const p2 = (t * 1.1 + 0.35) % 1;
    drawPulseDot(ctx, 260, 96 + p2 * 20, 3.5, COLORS.greenLight);

    const p3 = (t * 0.85 + 0.6) % 1;
    drawPulseDot(ctx, 336 + p3 * 36, 138 - p3 * 76, 3.5, COLORS.greenLight);

    const p4 = (t * 0.85 + 0.15) % 1;
    drawPulseDot(ctx, 336 + p4 * 36, 158, 3.5, COLORS.teal);

    const p5 = (t * 0.65) % 1;
    drawPulseDot(ctx, 80, 224 - p5 * 24, 3, COLORS.teal);
  }

  /* ------------------------------------------------------------------------
     MODULE 1: SILICON MISMATCH CANVAS (Traditional GGUF vs Tundra FROST)
     ------------------------------------------------------------------------ */
  const siliconSurface = setupHiDPI(document.getElementById('siliconCanvas'));
  const siliconBtns = document.querySelectorAll('[data-silicon-mode]');
  const siliconTitle = document.getElementById('siliconStageTitle');
  const m1RegVal = document.getElementById('m1RegVal');
  const m1RegBar = document.getElementById('m1RegBar');
  const m1SpillVal = document.getElementById('m1SpillVal');
  const m1SpillBar = document.getElementById('m1SpillBar');
  const m1TcVal = document.getElementById('m1TcVal');
  const m1TcBar = document.getElementById('m1TcBar');

  function updateSiliconMeters() {
    if (state.siliconMode === 'gguf') {
      siliconTitle.textContent = 'Traditional 4-Bit GGUF Detour · FP16 Register Bloat, Local-Memory Spills & Idle INT8 Silicon';
      m1RegVal.textContent = '88+ regs/thread (EXCEEDS 64)';
      m1RegVal.style.color = COLORS.red;
      m1RegBar.style.width = '96%';
      m1RegBar.style.background = COLORS.red;

      m1SpillVal.textContent = 'ACTIVE SPILLS -> Local Mem';
      m1SpillVal.style.color = COLORS.orange;
      m1SpillBar.style.width = '82%';
      m1SpillBar.style.background = COLORS.orange;

      m1TcVal.textContent = 'INT8 Tensor Cores: 0% (FP16 Only)';
      m1TcVal.style.color = COLORS.gray400;
      m1TcBar.style.width = '18%';
      m1TcBar.style.background = COLORS.gray500;
    } else if (state.siliconMode === 'frost') {
      siliconTitle.textContent = 'Tundra v0.3.0 FROST (sm_86) · On-Chip Shared-Mem Decode -> K32 INT8 Tensor Cores (2× Reuse)';
      m1RegVal.textContent = '≤64 regs/thread (100% Occupancy)';
      m1RegVal.style.color = COLORS.greenLight;
      m1RegBar.style.width = '64%';
      m1RegBar.style.background = COLORS.green;

      m1SpillVal.textContent = '0 B Local-Memory Spills';
      m1SpillVal.style.color = COLORS.greenLight;
      m1SpillBar.style.width = '4%';
      m1SpillBar.style.background = COLORS.green;

      m1TcVal.textContent = 'K32 INT8 Active · 2× Tile Reuse';
      m1TcVal.style.color = COLORS.greenLight;
      m1TcBar.style.width = '96%';
      m1TcBar.style.background = COLORS.green;
    } else {
      siliconTitle.textContent = 'Live SM Execution Comparison · Traditional FP16 Detour (Top) vs. FROST Native K32 INT8 (Bottom)';
      m1RegVal.textContent = 'FROST ≤64 vs GGUF 88+ regs';
      m1RegVal.style.color = COLORS.greenLight;
      m1RegBar.style.width = '64%';
      m1RegBar.style.background = COLORS.green;

      m1SpillVal.textContent = 'FROST: 0 B · GGUF: Spilling';
      m1SpillVal.style.color = COLORS.greenLight;
      m1SpillBar.style.width = '12%';
      m1SpillBar.style.background = COLORS.green;

      m1TcVal.textContent = 'FROST: K32 Active · GGUF: Idle';
      m1TcVal.style.color = COLORS.greenLight;
      m1TcBar.style.width = '94%';
      m1TcBar.style.background = COLORS.green;
    }
  }

  siliconBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.siliconMode = btn.dataset.siliconMode;
      siliconBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      updateSiliconMeters();
    });
  });
  updateSiliconMeters();

  function drawGgufLane(ctx, y, laneH, t) {
    // Lane container
    fillStrokeBox(ctx, 14, y, 1092, laneH, '#140d0d', '#5c2626', 1.5);
    ctx.fillStyle = '#ff7b7b';
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText('TRADITIONAL 4-BIT GGUF · UNPACK-TO-FP16 DETOUR', 26, y + 22);

    const midY = y + Math.round(laneH * 0.56);
    const boxH = Math.min(82, laneH - 52);
    const boxY = midY - boxH / 2;

    // Stage 1: GDDR6X
    fillStrokeBox(ctx, 28, boxY, 155, boxH, '#1b1b1b', '#666', 1);
    ctx.fillStyle = '#fff';
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('GDDR6X Packed', 40, boxY + 26);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 11px ui-monospace, monospace';
    ctx.fillText('4-bit disk layout', 40, boxY + 46);
    ctx.fillText('936 GB/s bus', 40, boxY + 64);

    // Stage 2: Heavy Unpack & Dequant -> FP16 Registers (BLOATED!)
    const flash = 0.5 + 0.5 * Math.sin(t * 6);
    fillStrokeBox(ctx, 232, boxY - 6, 250, boxH + 12, '#2d1212', COLORS.red, 2);
    ctx.fillStyle = '#ff8a8a';
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('Unpack + Dequant -> FP16 Regs', 246, boxY + 18);
    ctx.fillStyle = '#ffd2a6';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText('Register usage: >64 regs/thread!', 246, boxY + 38);
    // Register pressure bar inside box
    ctx.fillStyle = '#3a1a1a';
    ctx.fillRect(246, boxY + 48, 220, 12);
    ctx.fillStyle = COLORS.red;
    ctx.fillRect(246, boxY + 48, 200 + 14 * flash, 12);
    // 64 reg cutoff line
    ctx.fillStyle = '#fff';
    ctx.fillRect(246 + 142, boxY + 45, 2, 18);
    ctx.fillStyle = '#ff9a9a';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.fillText('SPILL -> Slow Local Mem (Warps Dropped)', 246, boxY + 76);

    // Stage 3: Inflated FP16 GEMM
    fillStrokeBox(ctx, 534, boxY, 224, boxH, '#251a0f', COLORS.orange, 1.5);
    ctx.fillStyle = '#ffb366';
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('FP16 Tensor Math', 548, boxY + 26);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 11px ui-monospace, monospace';
    ctx.fillText('Inflated 16-bit tiles', 548, boxY + 46);
    ctx.fillText('Limited prompt-row reuse', 548, boxY + 64);

    // Stage 4: Idle INT8 Tensor Core
    fillStrokeBox(ctx, 810, boxY, 276, boxH, '#161616', '#444', 1);
    ctx.fillStyle = '#777';
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText('AMPERE K32 INT8 TENSOR CORE', 824, boxY + 26);
    ctx.fillStyle = '#ff6b6b';
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText('STATUS: UNUSED / IDLE', 824, boxY + 48);
    ctx.fillStyle = '#777';
    ctx.font = '400 10.5px Inter, sans-serif';
    ctx.fillText('Highest-throughput pipeline wasted', 824, boxY + 66);

    // Arrows + animated packets (stuttering)
    drawArrow(ctx, 183, midY, 232, midY, COLORS.orange, 2);
    drawArrow(ctx, 482, midY, 534, midY, COLORS.orange, 2);
    drawArrow(ctx, 758, midY, 810, midY, '#555', 1.5);

    const pA = (t * 0.55) % 1;
    drawPulseDot(ctx, 183 + pA * 49, midY, 4, COLORS.orange);
    const pB = (t * 0.45 + 0.4) % 1;
    drawPulseDot(ctx, 482 + pB * 52, midY, 4.5, COLORS.red);

    // Animated spill particles falling downward out of Register File
    for (let i = 0; i < 3; i++) {
      const sp = (t * 0.9 + i * 0.33) % 1;
      const sx = 320 + i * 48;
      const sy = boxY + boxH + 4 + sp * 14;
      ctx.fillStyle = `rgba(229,32,32,${1 - sp})`;
      ctx.fillRect(sx, sy, 6, 4);
    }
  }

  function drawFrostLane(ctx, y, laneH, t) {
    fillStrokeBox(ctx, 14, y, 1092, laneH, '#0c1406', COLORS.green, 2);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText('TUNDRA v0.3.0 FROST (sm_86) · DIRECT SHARED-MEMORY DECODE -> NATIVE K32 INT8', 26, y + 22);

    const midY = y + Math.round(laneH * 0.56);
    const boxH = Math.min(86, laneH - 52);
    const boxY = midY - boxH / 2;

    // Stage 1: GDDR6X FROST Blocks
    fillStrokeBox(ctx, 28, boxY, 165, boxH, '#162409', COLORS.green, 1.5);
    ctx.fillStyle = '#fff';
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('FROST 128w Blocks', 40, boxY + 26);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText('60 B (3.75) / 74 B', 40, boxY + 46);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 10.5px ui-monospace, monospace';
    ctx.fillText('Co-designed tiling', 40, boxY + 64);

    // Stage 2: Shared Memory Direct Decode
    fillStrokeBox(ctx, 240, boxY, 232, boxH, '#0e2033', COLORS.teal, 2);
    ctx.fillStyle = COLORS.teal;
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('On-Chip Shared Memory', 254, boxY + 24);
    ctx.fillStyle = '#fff';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText('Dual-Bank Codebook LUT', 254, boxY + 44);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText('≤64 regs/thr · 0 SPILLS', 254, boxY + 64);

    // Stage 3: Native K32 INT8 Tensor Cores
    fillStrokeBox(ctx, 520, boxY - 4, 242, boxH + 8, '#162806', COLORS.green, 2);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText('AMPERE K32 INT8 TENSOR CORE', 534, boxY + 18);
    // Live active matrix cells
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        const wave = ((Math.floor(t * 10) - c + r) % 4 + 4) % 4;
        ctx.fillStyle = wave === 0 ? COLORS.greenLight : wave === 1 ? COLORS.green : '#26420b';
        ctx.fillRect(534 + c * 26, boxY + 28 + r * 16, 21, 12);
      }
    }
    ctx.fillStyle = '#e6e6e6';
    ctx.font = '600 10.5px ui-monospace, monospace';
    ctx.fillText('Full Warp Residency on 82 SMs', 534, boxY + 74);

    // Stage 4: 16-Row Prompt Tile 2x Weight Reuse
    const passIdx = Math.floor(t * 1.4) % 2;
    fillStrokeBox(ctx, 810, boxY, 276, boxH, '#141414', COLORS.greenLight, 1.5);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText('16-ROW PROMPT TILE (2× REUSE)', 824, boxY + 24);
    // Two prompt sub-tiles sweeping over same weight tile
    fillStrokeBox(
      ctx,
      824,
      boxY + 34,
      116,
      24,
      passIdx === 0 ? 'rgba(118,185,0,0.35)' : '#1f1f1f',
      passIdx === 0 ? COLORS.greenLight : '#444',
      1.5
    );
    ctx.fillStyle = '#fff';
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText('Rows 0..7 (Pass 1)', 830, boxY + 50);

    fillStrokeBox(
      ctx,
      952,
      boxY + 34,
      120,
      24,
      passIdx === 1 ? 'rgba(118,185,0,0.35)' : '#1f1f1f',
      passIdx === 1 ? COLORS.greenLight : '#444',
      1.5
    );
    ctx.fillStyle = '#fff';
    ctx.fillText('Rows 8..15 (Pass 2)', 958, boxY + 50);

    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 10px ui-monospace, monospace';
    ctx.fillText('Same decoded weight tile amortized 2×', 824, boxY + 74);

    // High-speed green streams
    drawArrow(ctx, 193, midY, 240, midY, COLORS.green, 2.5);
    drawArrow(ctx, 472, midY, 520, midY, COLORS.greenLight, 2.5);
    drawArrow(ctx, 762, midY, 810, midY, COLORS.green, 2.5);

    for (let i = 0; i < 2; i++) {
      const p1 = (t * 1.4 + i * 0.5) % 1;
      drawPulseDot(ctx, 193 + p1 * 47, midY, 4, COLORS.greenLight);
      const p2 = (t * 1.4 + i * 0.5 + 0.25) % 1;
      drawPulseDot(ctx, 472 + p2 * 48, midY, 4.5, COLORS.greenLight);
      const p3 = (t * 1.4 + i * 0.5 + 0.5) % 1;
      drawPulseDot(ctx, 762 + p3 * 48, midY, 4, COLORS.teal);
    }
  }

  function drawSiliconCanvas(t) {
    if (!siliconSurface) return;
    const { ctx, w, h } = siliconSurface;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090909';
    ctx.fillRect(0, 0, w, h);

    if (state.siliconMode === 'compare') {
      drawGgufLane(ctx, 12, 174, t);
      drawFrostLane(ctx, 200, 178, t);
    } else if (state.siliconMode === 'gguf') {
      drawGgufLane(ctx, 32, 326, t);
    } else {
      drawFrostLane(ctx, 32, 326, t);
    }
  }

  /* ------------------------------------------------------------------------
     MODULE 2: FROST 128-WEIGHT BLOCK DISSECTOR & ASYMMETRIC FFN CANVAS
     ------------------------------------------------------------------------ */
  const FROST_SPECS = {
    frost3: {
      heading: 'FROST3 (GGUF Type 160) · 60 Bytes / 128 Weights = 3.75 bpw',
      scaleW: 14,
      groupsW: 23,
      weightsW: 63,
      groupsTitle: '16×5b Tables',
      groupsBytes: '10 B',
      weightsTitle: '128×3b Codebook Indices',
      weightsBytes: '48 B',
      formula:
        '<code>2 B (FP16 scale + 1-bit bank) + 10 B (16×5/8) + 48 B (128×3/8) = 60 B</code> → <code>60 × 8 / 128 = 3.75 bpw</code>. Used for <code>gate</code> &amp; <code>up</code> in FROST3.5 or all routed experts in FROST3.',
      tableBits: 5,
      weightBits: 3,
      maxTable: 32,
    },
    frost4: {
      heading: 'FROST4 (GGUF Type 161) · 74 Bytes / 128 Weights = 4.625 bpw',
      scaleW: 12,
      groupsW: 19,
      weightsW: 69,
      groupsTitle: '16×4b Tables',
      groupsBytes: '8 B',
      weightsTitle: '128×4b Signed Values',
      weightsBytes: '64 B',
      formula:
        '<code>2 B (FP16 scale + 1-bit bank) + 8 B (16×4/8) + 64 B (128×4/8) = 74 B</code> → <code>74 × 8 / 128 = 4.625 bpw</code>. High-fidelity GPTAQ dual-bank packing used for <code>FROST4</code> &amp; <code>FROST3.5 down</code>.',
      tableBits: 4,
      weightBits: 4,
      maxTable: 16,
    },
    frost35: {
      heading: 'FROST3.5 (~4.04 bpw) · Asymmetric FFN Packing (Type 160 + Type 161)',
      scaleW: 13,
      groupsW: 21,
      weightsW: 66,
      groupsTitle: 'gate/up: 10 B · down: 8 B',
      groupsBytes: 'Mixed',
      weightsTitle: 'gate/up: FROST3 (48 B) · down: FROST4 (64 B)',
      weightsBytes: '48/64 B',
      formula:
        '<strong>Asymmetric projection packing:</strong> <code>gate</code> &amp; <code>up</code> use <code>FROST3</code> (3.75 bpw) while <code>down</code> uses <code>FROST4</code> (4.625 bpw). Spending +0.875 bpw only on <code>down</code> averages <code>~4.04 bpw</code> (+0.29 bpw average cost).',
      tableBits: 5,
      weightBits: 3,
      maxTable: 32,
    },
  };

  const frostTypeBtns = document.querySelectorAll('[data-frost-type]');
  const flipSignBitBtn = document.getElementById('flipSignBitBtn');
  const bankLabel = document.getElementById('bankLabel');
  const frostBlockHeading = document.getElementById('frostBlockHeading');
  const segScale = document.getElementById('segScale');
  const segGroups = document.getElementById('segGroups');
  const segWeights = document.getElementById('segWeights');
  const segGroupsTitle = document.getElementById('segGroupsTitle');
  const segGroupsBytes = document.getElementById('segGroupsBytes');
  const segWeightsTitle = document.getElementById('segWeightsTitle');
  const segWeightsBytes = document.getElementById('segWeightsBytes');
  const frostFormulaBox = document.getElementById('frostFormulaBox');
  const frostGroupsGrid = document.getElementById('frostGroupsGrid');
  const frostDecodedWeights = document.getElementById('frostDecodedWeights');
  const activeGroupMeta = document.getElementById('activeGroupMeta');
  const decodedGroupName = document.getElementById('decodedGroupName');

  function deterministicCodebookVal(bank, groupIdx, weightIdx, is4Bit) {
    const seed = (bank * 73 + groupIdx * 19 + weightIdx * 11 + 7) % 97;
    if (is4Bit) {
      const signed4 = ((seed % 15) - 7); // -7..+7
      const int8Val = Math.max(-127, Math.min(127, signed4 * 16 + (bank ? 5 : -4)));
      return { code: `${signed4 >= 0 ? '+' : ''}${signed4}`, int8: int8Val };
    }
    const idx3 = seed % 8;
    const lut0 = [-112, -74, -38, -12, 14, 41, 79, 118];
    const lut1 = [-124, -88, -46, -15, 16, 48, 86, 122];
    const base = (bank === 0 ? lut0 : lut1)[idx3];
    const jitter = ((groupIdx * 3) % 7) - 3;
    return { code: '0b' + idx3.toString(2).padStart(3, '0'), int8: Math.max(-127, Math.min(127, base + jitter)) };
  }

  function renderFrostDissector() {
    const spec = FROST_SPECS[state.frostType];
    frostBlockHeading.textContent = spec.heading;
    segScale.style.width = spec.scaleW + '%';
    segGroups.style.width = spec.groupsW + '%';
    segWeights.style.width = spec.weightsW + '%';
    segGroupsTitle.textContent = spec.groupsTitle;
    segGroupsBytes.textContent = spec.groupsBytes;
    segWeightsTitle.textContent = spec.weightsTitle;
    segWeightsBytes.textContent = spec.weightsBytes;
    frostFormulaBox.innerHTML = spec.formula;
    bankLabel.textContent = String(state.frostBank);

    // 16 group buttons
    frostGroupsGrid.innerHTML = '';
    for (let g = 0; g < 16; g++) {
      const tbl = (g * 7 + state.frostBank * 5 + 3) % spec.maxTable;
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'group-cell' + (g === state.frostSelectedGroup ? ' selected' : '');
      cell.innerHTML = `<span class="g-idx">G${g}</span>T#${String(tbl).padStart(2, '0')}`;
      cell.addEventListener('click', () => {
        state.frostSelectedGroup = g;
        renderFrostDissector();
      });
      frostGroupsGrid.appendChild(cell);
    }

    const activeTbl = (state.frostSelectedGroup * 7 + state.frostBank * 5 + 3) % spec.maxTable;
    activeGroupMeta.textContent = `Active: Group ${state.frostSelectedGroup} · Bank ${state.frostBank} (sign=${state.frostBank ? '-' : '+'}) · Table #${activeTbl}`;
    decodedGroupName.textContent = `Group ${state.frostSelectedGroup} (Weights ${state.frostSelectedGroup * 8}..${state.frostSelectedGroup * 8 + 7})`;

    // 8 decoded INT8 weights
    const is4Bit = state.frostType === 'frost4';
    frostDecodedWeights.innerHTML = '';
    for (let i = 0; i < 8; i++) {
      const d = deterministicCodebookVal(state.frostBank, state.frostSelectedGroup, i, is4Bit);
      const chip = document.createElement('div');
      chip.className = 'weight-chip';
      chip.style.borderTopColor = d.int8 >= 0 ? COLORS.green : COLORS.teal;
      chip.innerHTML = `<span class="w-code">${d.code}</span><span class="w-val">${d.int8 >= 0 ? '+' : ''}${d.int8}</span>`;
      frostDecodedWeights.appendChild(chip);
    }
  }

  frostTypeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.frostType = btn.dataset.frostType;
      frostTypeBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      renderFrostDissector();
    });
  });

  flipSignBitBtn.addEventListener('click', () => {
    state.frostBank = state.frostBank === 0 ? 1 : 0;
    renderFrostDissector();
  });
  renderFrostDissector();

  // Asymmetric FROST3.5 FFN Residual Flow Canvas
  const ffnSurface = setupHiDPI(document.getElementById('ffnCanvas'));
  const toggleAsymBtn = document.getElementById('toggleAsymBtn');
  const asymCaption = document.getElementById('asymCaption');

  toggleAsymBtn.addEventListener('click', () => {
    state.asymUniform3Bit = !state.asymUniform3Bit;
    toggleAsymBtn.textContent = state.asymUniform3Bit ? 'Restore FROST3.5 (4-Bit Down)' : 'Test Uniform 3-Bit Down';
    toggleAsymBtn.classList.toggle('is-danger-active', state.asymUniform3Bit);
    if (state.asymUniform3Bit) {
      asymCaption.className = 'callout-bar callout-warn';
      asymCaption.innerHTML =
        '<strong>Uniform 3-bit down projection:</strong> Quantization noise on <code>down</code> is added <em>directly</em> into the residual stream, propagating into every downstream layer (194 strong flips vs 162 with FROST3.5).';
    } else {
      asymCaption.className = 'callout-bar';
      asymCaption.innerHTML =
        '<strong>Why asymmetry works:</strong> <code>gate</code> and <code>up</code> errors stay inside the expert\'s nonlinear activation, while <code>down</code> adds straight into the residual stream. Giving <code>down</code> <code>FROST4</code> (+0.875 bpw) costs only <strong>~0.29 bpw</strong> average.';
    }
  });

  function drawFfnCanvas(t) {
    if (!ffnSurface) return;
    const { ctx, w, h } = ffnSurface;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090909';
    ctx.fillRect(0, 0, w, h);

    // Top highway: Residual Stream
    const resY = 44;
    const leaky = state.asymUniform3Bit;
    ctx.strokeStyle = leaky ? COLORS.orange : COLORS.green;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(20, resY);
    ctx.lineTo(w - 20, resY);
    ctx.stroke();

    ctx.fillStyle = leaky ? COLORS.orange : COLORS.greenLight;
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText(
      leaky ? 'RESIDUAL STREAM (NOISE PROPAGATING TO NEXT LAYERS!)' : 'RESIDUAL STREAM (PROTECTED · LOW NOISE)',
      24,
      24
    );

    // Animated signal wave along residual stream after add node (x >= 325)
    for (let i = 0; i < 4; i++) {
      const px = 28 + ((t * 95 + i * 105) % (w - 56));
      const postAdd = px > 325;
      const jitter = postAdd && leaky ? Math.sin(px * 0.25 + t * 14) * 5 : 0;
      drawPulseDot(ctx, px, resY + jitter, 4, postAdd && leaky ? COLORS.red : COLORS.greenLight);
    }

    // Branch down from residual stream into Expert FFN
    drawArrow(ctx, 76, resY, 76, 108, COLORS.teal, 2);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillText('Routed Token', 84, 82);

    // Gate & Up projections (FROST3)
    fillStrokeBox(ctx, 24, 110, 126, 54, '#1b1d14', COLORS.yellow, 1.5);
    ctx.fillStyle = '#fff';
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('gate_proj', 36, 132);
    ctx.fillStyle = COLORS.yellow;
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText('FROST3 · 3.75 bpw', 36, 150);

    fillStrokeBox(ctx, 24, 184, 126, 54, '#1b1d14', COLORS.yellow, 1.5);
    ctx.fillStyle = '#fff';
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('up_proj', 36, 206);
    ctx.fillStyle = COLORS.yellow;
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText('FROST3 · 3.75 bpw', 36, 224);

    // Nonlinear SwiGLU box (damps internal noise)
    fillStrokeBox(ctx, 186, 136, 86, 76, '#151c28', COLORS.teal, 1.5);
    ctx.fillStyle = COLORS.teal;
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText('SwiGLU', 206, 162);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 10px Inter, sans-serif';
    ctx.fillText('Errors stay', 198, 180);
    ctx.fillText('internal', 206, 195);

    // Down projection (FROST4 vs 3-bit test)
    const downBorder = leaky ? COLORS.red : COLORS.green;
    const downFill = leaky ? '#2a1212' : '#142407';
    fillStrokeBox(ctx, 304, 132, 118, 84, downFill, downBorder, 2);
    ctx.fillStyle = '#fff';
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('down_proj', 316, 154);
    ctx.fillStyle = leaky ? '#ff8585' : COLORS.greenLight;
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText(leaky ? 'FROST3 · 3.75 bpw' : 'FROST4 · 4.625 bpw', 314, 173);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 9.5px ui-monospace, monospace';
    ctx.fillText(leaky ? 'Noise leaks out!' : '+0.875 bpw here', 314, 192);
    ctx.fillText(leaky ? '194 strong flips' : '= ~0.29 bpw avg', 314, 206);

    // Arrows connecting FFN
    drawArrow(ctx, 150, 137, 186, 162, COLORS.yellow, 1.8);
    drawArrow(ctx, 150, 211, 186, 186, COLORS.yellow, 1.8);
    drawArrow(ctx, 272, 174, 304, 174, COLORS.teal, 2);
    drawArrow(ctx, 363, 132, 363, resY + 12, downBorder, 2.2);

    // Add (+) circle on residual stream
    ctx.beginPath();
    ctx.arc(363, resY, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0a0a';
    ctx.fill();
    ctx.strokeStyle = downBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '700 14px ui-monospace, monospace';
    ctx.fillText('+', 358.5, resY + 5);

    // Animated packet moving inside FFN
    const fp = (t * 0.7) % 1;
    if (fp < 0.35) {
      const k = fp / 0.35;
      drawPulseDot(ctx, 150 + k * 36, 137 + k * 25, 3.5, COLORS.yellow);
      drawPulseDot(ctx, 150 + k * 36, 211 - k * 25, 3.5, COLORS.yellow);
    } else if (fp < 0.65) {
      const k = (fp - 0.35) / 0.3;
      drawPulseDot(ctx, 272 + k * 32, 174, 3.5, COLORS.teal);
    } else {
      const k = (fp - 0.65) / 0.35;
      drawPulseDot(ctx, 363, 132 - k * (132 - resY - 12), 4, leaky ? COLORS.red : COLORS.greenLight);
    }

    // Bottom legend note
    fillStrokeBox(ctx, 24, 256, w - 48, 58, '#141414', '#2c2c2c', 1);
    ctx.fillStyle = '#e0e0e0';
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText('Qwen4-35B-A3B WEIGHT POPULATIONS:', 34, 274);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 10.5px Inter, sans-serif';
    ctx.fillText('Shared Dense (Attn / Norms / Head): Q8_0', 34, 291);
    ctx.fillText('Routed Experts (40 layers × 256 = 10,240): FROST', 34, 306);
  }

  /* ------------------------------------------------------------------------
     MODULE 3: FIDELITY VS. BIT BUDGET (Bars + Animated Pareto SVG)
     ------------------------------------------------------------------------ */
  const FIDELITY_DATA = [
    {
      id: 'frost4',
      name: 'FROST4 (GPTAQ)',
      gb: 20.46,
      tag: '20.46 GB · FROST',
      isFrost: true,
      main: { flips: 94, cvar: 0.4259, p90: 9, tv: 0.03309 },
      holdout: { flips: 17, cvar: 0.3968, p90: 0, tv: 0.03101 },
    },
    {
      id: 'udiq4',
      name: 'UD-IQ4_XS',
      gb: 19.11,
      tag: '19.11 GB · GGUF Baseline',
      isFrost: false,
      main: { flips: 125, cvar: 0.4761, p90: 12, tv: 0.03637 },
      holdout: { flips: 22, cvar: 0.4455, p90: 2, tv: 0.03342 },
    },
    {
      id: 'frost35',
      name: 'FROST3.5 (Asym)',
      gb: 18.28,
      tag: '18.28 GB · 262K Sweet Spot',
      isFrost: true,
      sweetSpot: true,
      main: { flips: 162, cvar: 0.4973, p90: 11, tv: null },
      holdout: { flips: 31, cvar: 0.4878, p90: 3, tv: null },
    },
    {
      id: 'frost3',
      name: 'FROST3 (Type 160)',
      gb: 17.18,
      tag: '17.18 GB · FROST',
      isFrost: true,
      main: { flips: 194, cvar: 0.5535, p90: 17, tv: null },
      holdout: { flips: 39, cvar: 0.5127, p90: 4, tv: null },
    },
    {
      id: 'iq3s',
      name: 'IQ3_S (3-bit)',
      gb: 17.5,
      tag: 'Conventional 3-bit',
      isFrost: false,
      main: { flips: 248, cvar: null, p90: null, tv: null },
      holdout: null,
    },
    {
      id: 'iq3xxs',
      name: 'IQ3_XXS (3-bit)',
      gb: 16.5,
      tag: 'Conventional 3-bit',
      isFrost: false,
      main: { flips: 305, cvar: null, p90: null, tv: null },
      holdout: null,
    },
  ];

  const fidBarsEl = document.getElementById('fidelityBarsContainer');
  const fidChartTitle = document.getElementById('fidChartTitle');
  const fidHighlightBadge = document.getElementById('fidHighlightBadge');
  const paretoSvg = document.getElementById('paretoSvg');

  function renderFidelityChart() {
    const split = state.fidSplit;
    const metric = state.fidMetric;

    const rows = FIDELITY_DATA.filter((d) => d[split] && d[split][metric] !== null);
    const maxVal = Math.max(...rows.map((r) => r[split][metric]), 0.001);

    if (metric === 'flips') {
      fidChartTitle.textContent =
        split === 'main'
          ? '1-Nat Strong Disagreements · Main 24,249 Positions (Lower is Better)'
          : '1-Nat Strong Disagreements · Holdout 7,738 Positions (Lower is Better)';
      fidHighlightBadge.textContent =
        split === 'main' ? 'FROST4: -25% vs UD-IQ4_XS (94 vs 125)' : 'FROST4: 17 vs 22 (-23%)';
    } else if (metric === 'cvar') {
      fidChartTitle.textContent =
        split === 'main'
          ? 'CVaR 1% Worst-Tail Drift · Main 24,249 Positions (Lower is Better)'
          : 'CVaR 1% Worst-Tail Drift · Holdout 7,738 Positions (Lower is Better)';
      fidHighlightBadge.textContent =
        split === 'main' ? 'FROST4: 0.4259 vs 0.4761' : 'FROST4: 0.3968 vs 0.4455';
    } else {
      fidChartTitle.textContent =
        split === 'main'
          ? 'High-Confidence Flips (p ≥ 0.90) · Main 24,249 Positions'
          : 'High-Confidence Flips (p ≥ 0.90) · Holdout 7,738 Positions';
      fidHighlightBadge.textContent =
        split === 'holdout' ? 'FROST4: 0 Flips at p ≥ 0.90!' : 'FROST4: 9 · FROST3.5: 11 < UD-IQ4_XS: 12';
    }

    fidBarsEl.innerHTML = '';
    rows.forEach((row) => {
      const val = row[split][metric];
      const pct = val === 0 ? 4 : Math.max(8, Math.round((val / maxVal) * 100));
      let barColor = row.isFrost ? COLORS.greenDark : '#6e6e6e';
      if (row.id === 'frost4') barColor = COLORS.green;
      if (row.id === 'frost35') barColor = '#538a00';
      if (row.id === 'iq3xxs' || row.id === 'iq3s') barColor = COLORS.orange;

      const labelStr = metric === 'cvar' ? val.toFixed(4) : String(val);
      const div = document.createElement('div');
      div.className = 'fbar-row';
      div.innerHTML = `
        <div class="fbar-name">
          ${row.name}
          <small>${row.tag}</small>
        </div>
        <div class="fbar-track">
          <div class="fbar-fill" style="width:${pct}%; background:${barColor};">${val === 0 ? '0' : labelStr}</div>
        </div>
        <div class="fbar-meta">${metric === 'flips' ? labelStr + ' flips' : metric === 'cvar' ? labelStr : labelStr + ' @≥90%'}</div>
      `;
      fidBarsEl.appendChild(div);
    });
  }

  function renderParetoSvg() {
    if (!paretoSvg) return;
    // Plot exact measured Main Shard GB vs 1-Nat Strong Flips for the 4 exact-GB models + reference line for IQ3_S/XXS
    const pts = [
      { name: 'FROST3', gb: 17.18, flips: 194, color: '#76b900', dx: 9, dy: -8 },
      { name: 'FROST3.5', gb: 18.28, flips: 162, color: '#3f8500', dx: -92, dy: 20, sweet: true },
      { name: 'FROST4', gb: 20.46, flips: 94, color: '#76b900', dx: -82, dy: -12 },
      { name: 'UD-IQ4_XS', gb: 19.11, flips: 125, color: '#0046a4', dx: 9, dy: -6 },
    ];
    const mapX = (gb) => 52 + ((gb - 16.6) / (21.0 - 16.6)) * 340;
    const mapY = (flips) => 208 - ((flips - 70) / (260 - 70)) * 176;

    const frostPts = pts.filter((p) => p.name.startsWith('FROST'));
    const polyStr = frostPts.map((p) => `${mapX(p.gb).toFixed(1)},${mapY(p.flips).toFixed(1)}`).join(' ');

    paretoSvg.innerHTML = `
      <rect x="0" y="0" width="420" height="250" fill="#f7f7f7" rx="2"/>
      <!-- Grid lines -->
      <line x1="52" y1="32" x2="52" y2="208" stroke="#bbb" stroke-width="1.2"/>
      <line x1="52" y1="208" x2="396" y2="208" stroke="#bbb" stroke-width="1.2"/>
      ${[100, 150, 200, 250]
        .map(
          (v) => `
        <line x1="52" y1="${mapY(v).toFixed(1)}" x2="396" y2="${mapY(v).toFixed(1)}" stroke="#e3e3e3" stroke-dasharray="3 3"/>
        <text x="44" y="${(mapY(v) + 4).toFixed(1)}" text-anchor="end" font-family="ui-monospace,monospace" font-size="10" fill="#555">${v}</text>
      `
        )
        .join('')}
      ${[17, 18, 19, 20, 21]
        .map(
          (gb) => `
        <text x="${mapX(gb).toFixed(1)}" y="224" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10" fill="#555">${gb} GB</text>
      `
        )
        .join('')}
      <text x="224" y="242" text-anchor="middle" font-family="Inter,sans-serif" font-size="11" font-weight="700" fill="#222">Main Shard Size (GB) · Smaller Unlocks More KV Context</text>
      <text x="15" y="122" text-anchor="middle" font-family="Inter,sans-serif" font-size="10.5" font-weight="700" fill="#222" transform="rotate(-90 15 122)">1-Nat Flips (Lower Better)</text>

      <!-- IQ3_S baseline reference line -->
      <line x1="52" y1="${mapY(248).toFixed(1)}" x2="396" y2="${mapY(248).toFixed(1)}" stroke="#df6500" stroke-width="1.2" stroke-dasharray="5 3"/>
      <text x="392" y="${(mapY(248) - 5).toFixed(1)}" text-anchor="end" font-family="ui-monospace,monospace" font-size="9.5" font-weight="700" fill="#df6500">IQ3_S = 248 flips (IQ3_XXS = 305)</text>

      <!-- FROST Pareto curve -->
      <polyline points="${polyStr}" fill="none" stroke="#76b900" stroke-width="2.5"/>

      <!-- -0.83 GB delta bracket between FROST3.5 and UD-IQ4_XS -->
      <line x1="${mapX(18.28).toFixed(1)}" y1="184" x2="${mapX(19.11).toFixed(1)}" y2="184" stroke="#3f8500" stroke-width="1.5"/>
      <text x="${mapX(18.7).toFixed(1)}" y="198" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.5" font-weight="700" fill="#3f8500">-0.83 GB → 262K VRAM</text>

      <!-- Data points -->
      ${pts
        .map((p) => {
          const cx = mapX(p.gb).toFixed(1);
          const cy = mapY(p.flips).toFixed(1);
          return `
            ${p.sweet ? `<circle cx="${cx}" cy="${cy}" r="12" fill="rgba(118,185,0,0.2)" stroke="#76b900" stroke-width="1.5"/>` : ''}
            <circle cx="${cx}" cy="${cy}" r="5.5" fill="${p.color}" stroke="#fff" stroke-width="1.5"/>
            <text x="${(parseFloat(cx) + p.dx).toFixed(1)}" y="${(parseFloat(cy) + p.dy).toFixed(1)}" font-family="ui-monospace,monospace" font-size="10.5" font-weight="700" fill="#111">${p.name} (${p.flips})</text>
          `;
        })
        .join('')}
    `;
  }

  document.querySelectorAll('[data-fid-split]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.fidSplit = btn.dataset.fidSplit;
      document.querySelectorAll('[data-fid-split]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderFidelityChart();
    });
  });

  document.querySelectorAll('[data-fid-metric]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.fidMetric = btn.dataset.fidMetric;
      document.querySelectorAll('[data-fid-metric]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderFidelityChart();
    });
  });

  renderFidelityChart();
  renderParetoSvg();

  /* ------------------------------------------------------------------------
     MODULE 4: 24 GB VRAM PACKING SIMULATOR & PINNED-RAM DMA CANVAS
     ------------------------------------------------------------------------ */
  const VRAM_PROFILES = {
    frost3: {
      title: 'FROST3 (17.18 GB Shard) · Full 262,144-Token INT8 KV All-VRAM',
      pass: true,
      badge: 'PASS · ~1,745 MB FREE (≥512 MB)',
      peak: '22,377',
      free: '~1,745',
      ctx: '262,144',
      speed: '224+ tok/s',
      modelPct: 72.9,
      kvPct: 15.8,
      draftPct: 4.1,
      freePct: 7.2,
      modelTxt: '17.18 GB Experts+Q8',
      kvTxt: '262K INT8 KV',
      narrative:
        '<strong>Maximum VRAM headroom:</strong> Fits full <strong>262,144-token INT8 KV</strong> at <code>22,377 MB</code> peak (~1,745 MB free), and even fits <code>229,376</code> tokens in <code>FP16</code> KV (<code>24,169 MB</code>). All 10,240 experts remain resident on GPU.',
    },
    frost35: {
      title: 'FROST3.5 (18.28 GB Shard) · Full 262,144-Token INT8 KV All-VRAM',
      pass: true,
      badge: 'PASS · ~569 MB FREE (≥512 MB)',
      peak: '23,553',
      free: '~569',
      ctx: '262,144',
      speed: '189.6–238',
      modelPct: 77.6,
      kvPct: 15.8,
      draftPct: 4.2,
      freePct: 2.4,
      modelTxt: '18.28 GB Experts+Q8',
      kvTxt: '262K INT8 KV',
      narrative:
        '<strong>Practical sweet spot:</strong> Fits full <strong>262,144-token INT8 KV</strong> entirely in GDDR6X at <code>23,553 MB</code> peak (~569 MB free at 261,888 tok; ~1,052 MB free &amp; 19.6 GB host RAM on 21K workloads). Still decodes at <strong>189.6 tok/s</strong> after reading 261,888 tokens (<code>224–238 tok/s</code> on shorter prompts).',
    },
    frost4_naive: {
      title: 'FROST4 Naive All-VRAM (20.46 GB Shard) · 131,072-Token INT8 KV',
      pass: false,
      badge: 'FAIL · ~304 MB FREE (<512 MB FLOOR)',
      peak: '24,285',
      free: '~304',
      ctx: '131,072',
      speed: 'OOM Risk',
      modelPct: 86.8,
      kvPct: 8.8,
      draftPct: 3.3,
      freePct: 1.1,
      modelTxt: '20.46 GB FROST4 Weights',
      kvTxt: '131K KV',
      narrative:
        '<strong>Why naive all-VRAM fails the operational floor:</strong> Packing <code>FROST4</code> + 131,072-token INT8 KV entirely on-card peaks at <code>24,285 MB</code> — leaving only <strong>~304 MB free</strong> on a 24,122 MB usable card and violating the 512 MB safety floor.',
    },
    frost4_stream: {
      title: 'FROST4 + Host-RAM Streamed KV (--kv-resident 65536 + --vram-reserve-mib 512)',
      pass: true,
      badge: 'PASS · ~756 MB FREE · FULL 262K CTX',
      peak: '23,366',
      free: '~756',
      ctx: '262,144',
      speed: '195.6–226.8',
      modelPct: 86.8,
      kvPct: 4.1,
      draftPct: 5.9,
      freePct: 3.2,
      modelTxt: '20.46 GB (All 10,240 Experts Pinned!)',
      kvTxt: '~990 MB Hot',
      narrative:
        '<strong>Tundra\'s solution:</strong> Never evict routed experts! Keep all 10,240 experts pinned on GPU and stream only older KV pages between a <code>~990 MB</code> hot VRAM window and <strong>2.58 GB of <code>cudaHostAlloc</code> pinned host RAM</strong> (23.3 GB host RAM total). Unlocks full <strong>262,144-token</strong> context at <strong>195.6–226.8 tok/s</strong> decode and <strong>5,012–5,676 tok/s</strong> prefill!',
    },
  };

  function renderVramProfile() {
    const p = VRAM_PROFILES[state.vramProfile];
    document.getElementById('vramProfileTitle').textContent = p.title;
    const badge = document.getElementById('vramStatusBadge');
    badge.textContent = p.badge;
    badge.className = 'status-pill ' + (p.pass ? 'pill-pass' : 'pill-fail');

    const sModel = document.getElementById('vSegModel');
    const sKv = document.getElementById('vSegKv');
    const sDraft = document.getElementById('vSegDraft');
    const sFree = document.getElementById('vSegFree');

    sModel.style.width = p.modelPct + '%';
    sModel.textContent = p.modelTxt;
    sKv.style.width = p.kvPct + '%';
    sKv.textContent = p.kvPct >= 8 ? p.kvTxt : '990M';
    sDraft.style.width = p.draftPct + '%';
    sDraft.textContent = p.draftPct >= 5.5 ? 'Draft' : '';
    sFree.style.width = p.freePct + '%';
    sFree.textContent = p.freePct >= 5 ? 'Free' : '';
    sFree.style.background = p.pass ? '#1c1c1c' : '#650b0b';
    sFree.style.color = p.pass ? COLORS.greenLight : '#ff8080';

    document.getElementById('vmPeak').innerHTML = `${p.peak} <span class="unit">MB</span>`;
    document.getElementById('vmFree').innerHTML = `${p.free} <span class="unit">MB</span>`;
    document.getElementById('vmFree').style.color = p.pass ? COLORS.greenLight : COLORS.red;
    document.getElementById('vmCtx').innerHTML = `${p.ctx} <span class="unit">tok</span>`;
    document.getElementById('vmSpeed').innerHTML = `${p.speed} <span class="unit">tok/s</span>`;

    const narr = document.getElementById('vramNarrative');
    narr.className = 'callout-bar' + (p.pass ? '' : ' callout-danger');
    narr.innerHTML = p.narrative;
  }

  document.querySelectorAll('[data-vram-profile]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.vramProfile = btn.dataset.vramProfile;
      document.querySelectorAll('[data-vram-profile]').forEach((b) => {
        b.classList.remove('is-active', 'is-danger-active');
        if (b === btn) {
          b.classList.add(state.vramProfile === 'frost4_naive' ? 'is-danger-active' : 'is-active');
        }
      });
      renderVramProfile();
    });
  });
  renderVramProfile();

  // Pinned-RAM Conversation Archive DMA Canvas
  const dmaSurface = setupHiDPI(document.getElementById('dmaCanvas'));
  document.getElementById('triggerDmaBtn').addEventListener('click', () => {
    state.dmaClock = 0;
  });

  function drawDmaCanvas(dt) {
    if (!dmaSurface) return;
    if (!state.paused) state.dmaClock = (state.dmaClock + dt * 0.45) % 4.0;
    const { ctx, w, h } = dmaSurface;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090909';
    ctx.fillRect(0, 0, w, h);

    // Three nodes on left/center: RTX 3090 VRAM <-> PCIe DMA <-> Pinned Host RAM (and blocked SSD below)
    fillStrokeBox(ctx, 22, 24, 210, 114, '#131d09', COLORS.green, 2);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText('RTX 3090 GDDR6X', 36, 46);
    ctx.fillStyle = '#fff';
    ctx.font = '700 13px Inter, sans-serif';
    ctx.fillText('Active 4,648-tok Chat', 36, 70);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 11px ui-monospace, monospace';
    ctx.fillText('55.0 MB INT8 KV State', 36, 90);
    ctx.fillText('Decode: 265.6 tok/s', 36, 108);

    fillStrokeBox(ctx, 376, 24, 228, 114, '#0d1b2a', COLORS.teal, 2);
    ctx.fillStyle = COLORS.teal;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText('cudaHostAlloc PINNED RAM', 390, 46);
    ctx.fillStyle = '#fff';
    ctx.font = '700 13px Inter, sans-serif';
    ctx.fillText('--kv-archive-gb Slab', 390, 70);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 11px ui-monospace, monospace';
    ctx.fillText('Park: 60.4 ms (55.0 MB)', 390, 90);
    ctx.fillText('Restore: 19.3 ms total', 390, 108);

    // Blocked NVMe SSD pill at bottom left-center
    fillStrokeBox(ctx, 22, 156, 582, 44, '#1c0f0f', COLORS.red, 1.5);
    ctx.fillStyle = '#ff7b7b';
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText('NVMe SSD SPILL PATH: LOCKED OFF (--conversation-spill-mib 0) · 0 BYTES WRITTEN', 38, 182);

    // Phase logic: 0..1.4 = Park (GPU -> RAM), 1.4..2.0 = Parked Idle, 2.0..3.4 = DMA Restore (RAM -> GPU), 3.4..4.0 = Ready
    const phase = state.dmaClock;
    drawArrow(ctx, 234, 62, 374, 62, COLORS.orange, 2);
    ctx.fillStyle = COLORS.orange;
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText('PARK · 60.4 ms', 260, 52);

    drawArrow(ctx, 374, 106, 234, 106, COLORS.greenLight, 2.5);
    ctx.fillStyle = COLORS.greenLight;
    ctx.fillText('H2D DMA 2.50 ms', 252, 126);

    if (phase < 1.4) {
      const k = phase / 1.4;
      drawPulseDot(ctx, 234 + k * 140, 62, 5.5, COLORS.orange);
    } else if (phase >= 2.0 && phase < 3.4) {
      const k = (phase - 2.0) / 1.4;
      drawPulseDot(ctx, 374 - k * 140, 106, 6, COLORS.greenLight);
    }

    // Right side: TTFT comparison bars (0.909 s Cold vs 0.215 s Restored — 4.2x faster)
    fillStrokeBox(ctx, 640, 24, 456, 176, '#141414', '#383838', 1);
    ctx.fillStyle = '#fff';
    ctx.font = '700 12.5px ui-monospace, monospace';
    ctx.fillText('FOLLOW-UP TURN TIME TO FIRST TOKEN (4,648 TOK)', 658, 48);

    // Cold bar
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '600 11.5px Inter, sans-serif';
    ctx.fillText('Cold Re-Prefill (Evicted)', 658, 76);
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(658, 84, 340, 22);
    ctx.fillStyle = COLORS.orange;
    ctx.fillRect(658, 84, 340, 22);
    ctx.fillStyle = '#fff';
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText('0.909 s', 1010, 100);

    // Restored bar
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 11.5px Inter, sans-serif';
    ctx.fillText('Pinned-RAM Archive Restore (2.50 ms DMA + 8.5 ms DFlash-2)', 658, 134);
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(658, 142, 340, 22);
    const restoredW = Math.round((0.215 / 0.909) * 340);
    ctx.fillStyle = COLORS.green;
    ctx.fillRect(658, 142, restoredW, 22);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText('0.215 s (4.2× FASTER!)', 658 + restoredW + 12, 158);
  }

  /* ------------------------------------------------------------------------
     MODULE 5: SPECULATIVE DECODING (DFlash-2 / PASTree-16) & SAMPLING TRAP
     ------------------------------------------------------------------------ */
  const specSurface = setupHiDPI(document.getElementById('specCanvas'));
  const specBtns = document.querySelectorAll('[data-spec-mode]');
  const tempSlider = document.getElementById('tempSlider');
  const tempVal = document.getElementById('tempVal');
  const filterOffBtn = document.getElementById('filterOffBtn');
  const filterOnBtn = document.getElementById('filterOnBtn');
  const samplingPanel = document.getElementById('samplingPanel');
  const samplerModePill = document.getElementById('samplerModePill');
  const samplerSpeedReadout = document.getElementById('samplerSpeedReadout');
  const samplerSpeedBar = document.getElementById('samplerSpeedBar');
  const samplerCallout = document.getElementById('samplerCallout');
  const specCanvasTitle = document.getElementById('specCanvasTitle');
  const specGraphStatus = document.getElementById('specGraphStatus');
  const specTauText = document.getElementById('specTauText');
  const specGainText = document.getElementById('specGainText');

  function isSamplingTrapActive() {
    return state.temp > 0 && state.filterOn;
  }

  function syncSpecUI() {
    const trapped = isSamplingTrapActive();
    tempVal.textContent = state.temp.toFixed(1);
    filterOffBtn.classList.toggle('is-active', !state.filterOn);
    filterOnBtn.classList.toggle('is-danger-active', state.filterOn && state.temp > 0);
    filterOnBtn.classList.toggle('is-active', state.filterOn && state.temp === 0);
    samplingPanel.classList.toggle('trap-tripped', trapped);

    if (trapped) {
      samplerModePill.textContent = 'SERIAL FALLBACK (4× CLIFF!)';
      samplerModePill.className = 'status-pill pill-fail';
      samplerSpeedReadout.textContent = '~41 tok/s (NO DRAFTING, tau = 1)';
      samplerSpeedBar.style.width = '24%';
      samplerSpeedBar.style.background = COLORS.red;
      samplerCallout.className = 'callout-bar callout-danger';
      samplerCallout.innerHTML =
        '<strong>4× Throughput Collapse Triggered!</strong> With <code>T &gt; 0</code> and <code>top_p = 0.95</code>, truncating &amp; renormalizing across a 16-branch tree breaks fused GPU Gumbel-max on <code>sm_86</code> Glimmer — silently dropping to <strong><code>serial</code> mode (<code>tau = 1</code>, ~41 tok/s)</strong>.';
      specGraphStatus.textContent = 'SERIAL MODE · GRAPH BROKEN';
      specGraphStatus.className = 'status-pill pill-fail';
    } else {
      samplerModePill.textContent = state.temp === 0 ? 'GRAPH MODE (GREEDY)' : 'GRAPH MODE (PURE TEMP)';
      samplerModePill.className = 'status-pill pill-pass';
      samplerSpeedReadout.textContent = '~157–167 tok/s (PASTree-16 ON)';
      samplerSpeedBar.style.width = '96%';
      samplerSpeedBar.style.background = COLORS.green;
      samplerCallout.className = 'callout-bar';
      samplerCallout.innerHTML =
        state.temp === 0
          ? '<strong>Greedy (T = 0) Exact Path:</strong> Fused GPU Gumbel-max runs inside the captured CUDA graph. Output is <strong>bit-for-bit identical</strong> with drafting on or off (verified across 36 prompt pairs / 1,920 tokens).'
          : '<strong>Fast path active:</strong> Pure-temperature (<code>top_k=0, top_p=1.0, min_p=0.0</code>) runs fused <strong>GPU Gumbel-max</strong> inside the CUDA graph — keeping <code>PASTree-16</code> 100% active at ~157–167 tok/s.';
      specGraphStatus.textContent = 'CUDA GRAPH · GPU GUMBEL-MAX';
      specGraphStatus.className = 'status-pill pill-pass';
    }

    if (state.specMode === 'plain') {
      specCanvasTitle.textContent = 'Plain Decode (batch = 1) · Memory-Bandwidth Wall (~3B Weights Read per Token)';
      specTauText.textContent = 'tau = 1.00 tok/step';
      specGainText.textContent = '172–181 tok/s ceiling (Tensor Cores idle)';
    } else if (state.specMode === 'dflash') {
      specCanvasTitle.textContent = 'DFlash-2 Linear Drafting (212 MB) · 1 Target Pass Verifies Draft Block';
      specTauText.textContent = trapped ? 'CLIFF (serial fallback)' : 'tau ≈ 3.10 linear chain';
      specGainText.textContent = trapped ? '~41 tok/s (Glimmer filtered)' : 'FROST3.5: 176.6 → 238.2 tok/s (+35%)';
    } else {
      specCanvasTitle.textContent = trapped
        ? 'PASTree-16 COLLAPSED -> Serial Mode (top_p = 0.95 broke GPU Gumbel-max Graph)'
        : 'PASTree-16 Tree Verification · 16 Probability Branches Verified in 1 Target Pass';
      specTauText.textContent = trapped ? 'tau = 1.00 (DISABLED!)' : 'tau = 3.43 tok/step (vs 3.10 linear)';
      specGainText.textContent = trapped ? '~41 tok/s (4× drop from ~167)' : '+10.6% greedy · +39.6% post-23K';
    }
  }

  specBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.specMode = btn.dataset.specMode;
      specBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      syncSpecUI();
    });
  });

  tempSlider.addEventListener('input', () => {
    state.temp = parseFloat(tempSlider.value);
    syncSpecUI();
  });
  filterOffBtn.addEventListener('click', () => {
    state.filterOn = false;
    syncSpecUI();
  });
  filterOnBtn.addEventListener('click', () => {
    state.filterOn = true;
    syncSpecUI();
  });
  syncSpecUI();

  function drawSpecCanvas(t) {
    if (!specSurface) return;
    const { ctx, w, h } = specSurface;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090909';
    ctx.fillRect(0, 0, w, h);

    const trapped = isSamplingTrapActive();

    // Left: 3B Active Weights Memory Bus indicator
    fillStrokeBox(ctx, 18, 22, 138, h - 44, '#131313', trapped ? COLORS.red : COLORS.green, 1.5);
    ctx.fillStyle = '#fff';
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText('1 WEIGHT READ', 30, 44);
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '400 10.5px ui-monospace, monospace';
    ctx.fillText('~3B active params', 30, 62);
    ctx.fillText('from GDDR6X', 30, 78);

    // Animated memory read wave
    const sweepY = 98 + ((t * 90) % 180);
    ctx.fillStyle = 'rgba(118,185,0,0.22)';
    ctx.fillRect(28, sweepY, 118, 16);
    ctx.fillStyle = COLORS.greenLight;
    ctx.fillRect(28, sweepY + 7, 118, 2);

    ctx.fillStyle = trapped ? '#ff7b7b' : COLORS.greenLight;
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText(
      state.specMode === 'plain' || trapped ? 'Verifies: 1 tok' : state.specMode === 'dflash' ? 'Verifies: Block' : 'Verifies: 16 nodes',
      30,
      h - 36
    );

    if (state.specMode === 'plain' || trapped) {
      // Single stalled token lane
      const cy = h / 2;
      drawArrow(ctx, 158, cy, 240, cy, trapped ? COLORS.red : COLORS.orange, 2.5);
      fillStrokeBox(ctx, 246, cy - 42, 180, 84, trapped ? '#261010' : '#1b1610', trapped ? COLORS.red : COLORS.orange, 2);
      ctx.fillStyle = trapped ? '#ff7b7b' : COLORS.orange;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.fillText(trapped ? 'SERIAL FALLBACK' : 'PLAIN BATCH=1', 262, cy - 16);
      ctx.fillStyle = '#fff';
      ctx.font = '700 18px ui-monospace, monospace';
      ctx.fillText(trapped ? '~41 tok/s' : '176.6 tok/s', 262, cy + 12);
      ctx.fillStyle = COLORS.gray300;
      ctx.font = '400 10.5px ui-monospace, monospace';
      ctx.fillText('1 token per 3B sweep', 262, cy + 30);

      // Slow single token dot
      const px = 434 + ((t * 65) % 210);
      drawArrow(ctx, 428, cy, 650, cy, '#444', 1.5);
      drawPulseDot(ctx, px, cy, 6, trapped ? COLORS.red : COLORS.orange);

      // Idle Tensor Core warning badge
      fillStrokeBox(ctx, 456, 36, 200, 62, '#161616', '#444', 1);
      ctx.fillStyle = '#999';
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText('TENSOR CORES: STARVED', 470, 60);
      ctx.fillStyle = '#777';
      ctx.font = '400 10.5px Inter, sans-serif';
      ctx.fillText(trapped ? 'CUDA Graph broken by top_p' : 'Waiting on GDDR6X reads', 470, 80);
      return;
    }

    if (state.specMode === 'dflash') {
      // Linear draft chain of 5 tokens: 3 accepted, 1 mismatch, 1 discarded
      const cy = 148;
      drawArrow(ctx, 158, cy, 200, cy, COLORS.green, 2.5);
      ctx.fillStyle = COLORS.greenLight;
      ctx.font = '700 11.5px ui-monospace, monospace';
      ctx.fillText('DFLASH-2 LINEAR DRAFT (212 MB) · 1 BATCHED 35B TARGET PASS', 200, 44);

      const step = Math.floor(t * 1.1) % 2;
      const chain = [
        { tok: 't+1', ok: true },
        { tok: 't+2', ok: true },
        { tok: 't+3', ok: true },
        { tok: 't+4', ok: step === 0 },
        { tok: 't+5', ok: false },
      ];
      chain.forEach((node, i) => {
        const nx = 210 + i * 88;
        if (i > 0) drawArrow(ctx, nx - 26, cy, nx, cy, node.ok ? COLORS.green : '#555', 2);
        fillStrokeBox(
          ctx,
          nx,
          cy - 28,
          62,
          56,
          node.ok ? '#172b06' : '#261414',
          node.ok ? COLORS.greenLight : COLORS.red,
          2
        );
        ctx.fillStyle = '#fff';
        ctx.font = '700 13px ui-monospace, monospace';
        ctx.fillText(node.tok, nx + 18, cy - 2);
        ctx.fillStyle = node.ok ? COLORS.greenLight : '#ff7b7b';
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.fillText(node.ok ? 'ACCEPT' : i === 3 ? 'REJECT' : 'DROP', nx + 10, cy + 16);
      });

      // Verification sweep bar
      const vx = 210 + ((t * 220) % 420);
      ctx.fillStyle = 'rgba(118,185,0,0.22)';
      ctx.fillRect(vx, cy - 42, 18, 84);

      // Summary box below
      fillStrokeBox(ctx, 200, 232, 456, 82, '#141414', COLORS.green, 1.5);
      ctx.fillStyle = COLORS.greenLight;
      ctx.font = '700 11.5px ui-monospace, monospace';
      ctx.fillText('LOSSLESS TARGET VERIFICATION (BIT-FOR-BIT IDENTICAL AT T=0)', 216, 256);
      ctx.fillStyle = '#e5e5e5';
      ctx.font = '600 11.5px ui-monospace, monospace';
      ctx.fillText('FROST3.5: 176.6 plain → 238.2 tok/s (T=0) · 230.4 (T=0.8)', 216, 278);
      ctx.fillText('FROST4:   172.3 plain → 186.6 tok/s (T=0) · 207.5 (T=0.8)', 216, 298);
      return;
    }

    // PASTree-16: 16-node probability tree (1 -> 3 -> 6 -> 6 = 16 nodes!)
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText('PASTree-16 (16-NODE TREE) · ALL 16 BRANCHES VERIFIED IN ONE TARGET PASS', 178, 36);

    const nodes = [
      // Depth 0 (1 node)
      { id: 0, x: 205, y: 174, parent: -1 },
      // Depth 1 (3 nodes)
      { id: 1, x: 315, y: 84, parent: 0 },
      { id: 2, x: 315, y: 174, parent: 0 },
      { id: 3, x: 315, y: 264, parent: 0 },
      // Depth 2 (6 nodes)
      { id: 4, x: 445, y: 62, parent: 1 },
      { id: 5, x: 445, y: 108, parent: 1 },
      { id: 6, x: 445, y: 152, parent: 2 },
      { id: 7, x: 445, y: 196, parent: 2 },
      { id: 8, x: 445, y: 242, parent: 3 },
      { id: 9, x: 445, y: 288, parent: 3 },
      // Depth 3 (6 nodes)
      { id: 10, x: 590, y: 56, parent: 4 },
      { id: 11, x: 590, y: 102, parent: 5 },
      { id: 12, x: 590, y: 148, parent: 6 },
      { id: 13, x: 590, y: 194, parent: 7 },
      { id: 14, x: 590, y: 240, parent: 8 },
      { id: 15, x: 590, y: 286, parent: 9 },
    ];

    // Rotate winning accepted path smoothly every ~2.5s
    const winningPaths = [
      [0, 1, 5, 11],
      [0, 2, 6, 12],
      [0, 2, 7, 13],
      [0, 3, 8, 14],
    ];
    const winSet = new Set(winningPaths[Math.floor(t * 0.45) % winningPaths.length]);

    // Edges
    nodes.forEach((n) => {
      if (n.parent < 0) return;
      const p = nodes[n.parent];
      const onWin = winSet.has(n.id) && winSet.has(p.id);
      ctx.strokeStyle = onWin ? COLORS.greenLight : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = onWin ? 3 : 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(n.x, n.y);
      ctx.stroke();
    });

    // Verification scanline moving across tree
    const scanX = 190 + ((t * 170) % 430);
    ctx.fillStyle = 'rgba(118,185,0,0.15)';
    ctx.fillRect(scanX, 46, 22, 260);

    // Draw 16 nodes
    nodes.forEach((n) => {
      const onWin = winSet.has(n.id);
      ctx.beginPath();
      ctx.arc(n.x, n.y, onWin ? 13 : 10, 0, Math.PI * 2);
      ctx.fillStyle = onWin ? '#1f3806' : '#181818';
      ctx.fill();
      ctx.strokeStyle = onWin ? COLORS.greenLight : '#4d4d4d';
      ctx.lineWidth = onWin ? 2.2 : 1.2;
      ctx.stroke();

      ctx.fillStyle = onWin ? '#fff' : '#888';
      ctx.font = '700 9.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(n.id + 1), n.x, n.y + 3.5);
    });
    ctx.textAlign = 'left';

    // Animated pulse traveling along winning path
    const winArr = winningPaths[Math.floor(t * 0.45) % winningPaths.length];
    const segPhase = (t * 1.8) % 3;
    const sIdx = Math.floor(segPhase);
    const sFrac = segPhase - sIdx;
    const a = nodes[winArr[sIdx]];
    const b = nodes[winArr[sIdx + 1]];
    drawPulseDot(ctx, a.x + (b.x - a.x) * sFrac, a.y + (b.y - a.y) * sFrac, 5, COLORS.greenLight);

    ctx.fillStyle = COLORS.gray300;
    ctx.font = '600 10.5px ui-monospace, monospace';
    ctx.fillText('Green = Accepted Path (tau=3.43) · Dim = Pruned in Same Pass', 178, 322);
  }

  /* ------------------------------------------------------------------------
     MODULE 6: CONCURRENCY CROSSOVER LIVE RACE & CROSSOVER SVG
     ------------------------------------------------------------------------ */
  const RACE_DATA = {
    4: {
      p1Wall: 4.62,
      p1Ttft: 3.59,
      p1Agg: 166.3,
      p16Wall: 5.62,
      p16Ttft: 1.06,
      p16Agg: 136.7,
      winner: 'p1 PASTree-16 WINS N=4 (4.62 s vs 5.62 s)',
      p1Wins: true,
    },
    8: {
      p1Wall: 9.16,
      p1Ttft: 7.88,
      p1Agg: 167.7,
      p16Wall: 7.10,
      p16Ttft: 2.11,
      p16Agg: 216.4,
      winner: 'p16 + fast-prefill OVERTAKES (7.10 s vs 9.16 s)',
      p1Wins: false,
    },
    16: {
      p1Wall: 18.38,
      p1Ttft: 16.65,
      p1Agg: 167.2,
      p16Wall: 10.04,
      p16Ttft: 4.27,
      p16Agg: 306.1,
      winner: 'p16 + fast-prefill DOMINATES (1.83× wall · 3.9× TTFT)',
      p1Wins: false,
    },
  };

  const raceSurface = setupHiDPI(document.getElementById('raceCanvas'));
  const raceCanvasTitle = document.getElementById('raceCanvasTitle');
  const raceWinnerBadge = document.getElementById('raceWinnerBadge');
  const raceWallStat = document.getElementById('raceWallStat');
  const raceTtftStat = document.getElementById('raceTtftStat');
  const raceAggStat = document.getElementById('raceAggStat');
  const crossoverSvg = document.getElementById('crossoverSvg');

  function syncRaceUI() {
    const d = RACE_DATA[state.raceN];
    raceCanvasTitle.textContent = `Live Batch Race (N = ${state.raceN}) · p1 PASTree-16 Queue vs. p16 Continuous Batching`;
    raceWinnerBadge.textContent = d.winner;
    raceWinnerBadge.className = 'status-pill ' + (d.p1Wins ? 'pill-info' : 'pill-pass');
    raceWallStat.textContent = `p16: ${d.p16Wall.toFixed(2)} s vs p1: ${d.p1Wall.toFixed(2)} s`;
    raceTtftStat.textContent = `p16: ${d.p16Ttft.toFixed(2)} s vs p1: ${d.p1Ttft.toFixed(2)} s`;
    raceAggStat.textContent = `p16: ${d.p16Agg.toFixed(1)} vs p1: ${d.p1Agg.toFixed(1)} tok/s`;
    renderCrossoverSvg();
  }

  document.querySelectorAll('[data-race-n]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.raceN = parseInt(btn.dataset.raceN, 10);
      state.raceClock = 0;
      document.querySelectorAll('[data-race-n]').forEach((b) => b.classList.toggle('is-active', b === btn));
      syncRaceUI();
    });
  });

  document.getElementById('replayRaceBtn').addEventListener('click', () => {
    state.raceClock = 0;
  });

  function renderCrossoverSvg() {
    if (!crossoverSvg) return;
    const xs = { 4: 66, 8: 210, 16: 358 };
    const mapY = (v) => 190 - ((v - 100) / (330 - 100)) * 155;

    const p1Line = `66,${mapY(166.3).toFixed(1)} 210,${mapY(167.7).toFixed(1)} 358,${mapY(167.2).toFixed(1)}`;
    const p8Line = `66,${mapY(137.0).toFixed(1)} 210,${mapY(216.8).toFixed(1)} 358,${mapY(221.1).toFixed(1)}`;
    const p16Line = `66,${mapY(136.7).toFixed(1)} 210,${mapY(216.4).toFixed(1)} 358,${mapY(306.1).toFixed(1)}`;
    const selX = xs[state.raceN];

    crossoverSvg.innerHTML = `
      <rect x="0" y="0" width="420" height="230" fill="#0d0d0d" rx="2"/>
      <!-- Highlight selected N column -->
      <rect x="${selX - 24}" y="22" width="48" height="172" fill="rgba(118,185,0,0.12)" stroke="#76b900" stroke-dasharray="3 2"/>

      <!-- Crossover Zone Band -->
      <rect x="96" y="26" width="84" height="164" fill="rgba(30,174,219,0.08)"/>
      <text x="138" y="42" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9" font-weight="700" fill="#1eaedb">CROSSOVER</text>

      <!-- Axes & horizontal grid -->
      <line x1="48" y1="26" x2="48" y2="190" stroke="#444" stroke-width="1.2"/>
      <line x1="48" y1="190" x2="394" y2="190" stroke="#444" stroke-width="1.2"/>
      ${[120, 180, 240, 300]
        .map(
          (v) => `
        <line x1="48" y1="${mapY(v).toFixed(1)}" x2="394" y2="${mapY(v).toFixed(1)}" stroke="#222"/>
        <text x="42" y="${(mapY(v) + 3.5).toFixed(1)}" text-anchor="end" font-family="ui-monospace,monospace" font-size="9.5" fill="#898989">${v}</text>
      `
        )
        .join('')}

      <text x="66" y="208" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="#fff">N = 4</text>
      <text x="210" y="208" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="#fff">N = 8</text>
      <text x="358" y="208" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="#fff">N = 16</text>

      <!-- Series lines -->
      <polyline points="${p1Line}" fill="none" stroke="#ef9100" stroke-width="2.5"/>
      <polyline points="${p8Line}" fill="none" stroke="#1eaedb" stroke-width="2" stroke-dasharray="5 3"/>
      <polyline points="${p16Line}" fill="none" stroke="#76b900" stroke-width="3"/>

      <!-- Dots + end labels -->
      <circle cx="66" cy="${mapY(166.3).toFixed(1)}" r="4.5" fill="#ef9100"/>
      <circle cx="210" cy="${mapY(167.7).toFixed(1)}" r="4.5" fill="#ef9100"/>
      <circle cx="358" cy="${mapY(167.2).toFixed(1)}" r="4.5" fill="#ef9100"/>
      <text x="350" y="${(mapY(167.2) + 16).toFixed(1)}" text-anchor="end" font-family="ui-monospace,monospace" font-size="10" font-weight="700" fill="#ef9100">p1 PASTree (167.2)</text>

      <circle cx="66" cy="${mapY(137.0).toFixed(1)}" r="3.5" fill="#1eaedb"/>
      <circle cx="210" cy="${mapY(216.8).toFixed(1)}" r="4" fill="#1eaedb"/>
      <circle cx="358" cy="${mapY(221.1).toFixed(1)}" r="4" fill="#1eaedb"/>
      <text x="350" y="${(mapY(221.1) - 8).toFixed(1)}" text-anchor="end" font-family="ui-monospace,monospace" font-size="10" fill="#1eaedb">p8 (221.1)</text>

      <circle cx="66" cy="${mapY(136.7).toFixed(1)}" r="4.5" fill="#76b900"/>
      <circle cx="210" cy="${mapY(216.4).toFixed(1)}" r="4.5" fill="#76b900"/>
      <circle cx="358" cy="${mapY(306.1).toFixed(1)}" r="5.5" fill="#bff230" stroke="#76b900" stroke-width="2"/>
      <text x="348" y="${(mapY(306.1) + 4).toFixed(1)}" text-anchor="end" font-family="ui-monospace,monospace" font-size="10.5" font-weight="700" fill="#bff230">p16 + fast-pp (306.1)</text>
    `;
  }

  function drawRaceCanvas(dt) {
    if (!raceSurface) return;
    const { ctx, w, h } = raceSurface;
    const d = RACE_DATA[state.raceN];
    const maxSec = Math.max(d.p1Wall, d.p16Wall);
    const loopDuration = maxSec + 3.2; // pause at finish to read results
    const timeScale = maxSec / 4.2; // ~4.2s visual race + short hold

    if (!state.paused) {
      state.raceClock = (state.raceClock + dt * timeScale) % loopDuration;
    }
    const simSec = Math.min(state.raceClock, maxSec);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090909';
    ctx.fillRect(0, 0, w, h);

    // Header clock
    ctx.fillStyle = COLORS.gray300;
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText(`SIMULATED WALL CLOCK: ${simSec.toFixed(2)} s / ${maxSec.toFixed(2)} s`, 18, 22);

    const N = state.raceN;
    const barLeft = 104;
    const barMaxW = w - 196;

    // TOP HALF: p1 PASTree-16 (Serial Queue)
    fillStrokeBox(ctx, 14, 32, w - 28, 134, '#13110c', COLORS.yellow, 1.5);
    ctx.fillStyle = COLORS.yellow;
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText(`p1 (PASTree-16, fast-prefill OFF) · Head-of-Line Queue · Wall: ${d.p1Wall.toFixed(2)} s`, 26, 50);

    const slotSec = d.p1Wall / N;
    const laneH = Math.max(4, Math.floor(94 / N) - 2);
    const laneStep = Math.min(20, 96 / N);
    for (let i = 0; i < N; i++) {
      const ly = 60 + i * laneStep;
      const start = i * slotSec;
      const prog = Math.max(0, Math.min(1, (simSec - start) / slotSec));
      // Track
      ctx.fillStyle = '#222';
      ctx.fillRect(barLeft, ly, barMaxW, laneH);
      if (prog > 0) {
        ctx.fillStyle = prog >= 1 ? COLORS.yellow : '#ffaa33';
        ctx.fillRect(barLeft, ly, barMaxW * prog, laneH);
      } else {
        // Queued indicator stripe
        ctx.fillStyle = 'rgba(229,32,32,0.28)';
        ctx.fillRect(barLeft, ly, 26, laneH);
      }
      if (N <= 8 || i % 2 === 0) {
        ctx.fillStyle = prog > 0 ? '#ccc' : '#ff8a8a';
        ctx.font = '600 9px ui-monospace, monospace';
        ctx.fillText(`Req ${String(i + 1).padStart(2, '0')}`, 28, ly + Math.min(laneH, 9));
      }
    }
    const p1Done = simSec >= d.p1Wall;
    ctx.fillStyle = p1Done ? COLORS.yellow : COLORS.gray300;
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText(p1Done ? `DONE ${d.p1Wall}s` : `${Math.min(N, Math.floor(simSec / slotSec))}/${N} done`, barLeft + barMaxW + 10, 112);

    // BOTTOM HALF: p16 Continuous Batching (All N in parallel!)
    fillStrokeBox(ctx, 14, 178, w - 28, 138, '#0c1507', COLORS.green, 2);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText(`p16 (--parallel 16 --fast-prefill) · Paged Q8 KV Batch · Wall: ${d.p16Wall.toFixed(2)} s`, 26, 196);

    const p16Prog = Math.min(1, simSec / d.p16Wall);
    const prefillFrac = 0.16; // fast W4A8/INT8 delta prefill burst
    for (let i = 0; i < N; i++) {
      const ly = 206 + i * laneStep;
      ctx.fillStyle = '#1f261a';
      ctx.fillRect(barLeft, ly, barMaxW, laneH);
      const laneOffset = (i / N) * 0.05; // tiny staggered TTFT
      const lp = Math.max(0, Math.min(1, (p16Prog - laneOffset) / (1 - laneOffset)));
      const pfW = Math.min(lp, prefillFrac) * barMaxW;
      const decW = Math.max(0, lp - prefillFrac) * barMaxW;
      ctx.fillStyle = COLORS.teal;
      ctx.fillRect(barLeft, ly, pfW, laneH);
      ctx.fillStyle = lp >= 1 ? COLORS.greenLight : COLORS.green;
      ctx.fillRect(barLeft + pfW, ly, decW, laneH);

      if (N <= 8 || i % 2 === 0) {
        ctx.fillStyle = '#d4f2a6';
        ctx.font = '600 9px ui-monospace, monospace';
        ctx.fillText(`Req ${String(i + 1).padStart(2, '0')}`, 28, ly + Math.min(laneH, 9));
      }
    }
    const p16Done = simSec >= d.p16Wall;
    ctx.fillStyle = p16Done ? COLORS.greenLight : COLORS.teal;
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText(p16Done ? `DONE ${d.p16Wall}s` : `${Math.round(p16Prog * 100)}% batch`, barLeft + barMaxW + 10, 260);
  }

  syncRaceUI();

  /* ------------------------------------------------------------------------
     MODULE 7: HOST CPU CORE PARTITIONING CANVAS
     ------------------------------------------------------------------------ */
  const cpuSurface = setupHiDPI(document.getElementById('cpuCanvas'));
  const cpuBtns = document.querySelectorAll('[data-cpu-mode]');
  const cpuTitle = document.getElementById('cpuCanvasTitle');
  const cpuBadge = document.getElementById('cpuStatusBadge');
  const cpuDecodeVal = document.getElementById('cpuDecodeVal');
  const cpuDecodeBar = document.getElementById('cpuDecodeBar');
  const cpuPrefillVal = document.getElementById('cpuPrefillVal');
  const cpuPrefillBar = document.getElementById('cpuPrefillBar');
  const cpuWaitVal = document.getElementById('cpuWaitVal');
  const cpuWaitBar = document.getElementById('cpuWaitBar');

  function syncCpuUI() {
    if (state.cpuMode === 'contended') {
      cpuTitle.textContent = 'Unpartitioned Linux Host · Two Workers Colliding on Shared CPU Cores & L3 Cache';
      cpuBadge.textContent = 'SCHED WAIT: 2,743 ms';
      cpuBadge.className = 'status-pill pill-fail';
      cpuDecodeVal.textContent = '145 tok/s (Baseline)';
      cpuDecodeVal.style.color = COLORS.orange;
      cpuDecodeBar.style.width = '52%';
      cpuDecodeBar.style.background = COLORS.orange;

      cpuPrefillVal.textContent = '1,524 tok/s (Baseline)';
      cpuPrefillVal.style.color = COLORS.orange;
      cpuPrefillBar.style.width = '50%';
      cpuPrefillBar.style.background = COLORS.orange;

      cpuWaitVal.textContent = '2,743 ms / req (STALL)';
      cpuWaitVal.style.color = COLORS.red;
      cpuWaitBar.style.width = '96%';
      cpuWaitBar.style.background = COLORS.red;
    } else {
      cpuTitle.textContent = 'Tundra v0.3.0 Non-Overlapping CPU Core Sets (cpuset-Aware)';
      cpuBadge.textContent = 'WAIT: 1.4 ms (-99.9%)';
      cpuBadge.className = 'status-pill pill-pass';
      cpuDecodeVal.textContent = '263 tok/s (+81%)';
      cpuDecodeVal.style.color = COLORS.greenLight;
      cpuDecodeBar.style.width = '95%';
      cpuDecodeBar.style.background = COLORS.green;

      cpuPrefillVal.textContent = '2,930 tok/s (+92%)';
      cpuPrefillVal.style.color = COLORS.greenLight;
      cpuPrefillBar.style.width = '96%';
      cpuPrefillBar.style.background = COLORS.green;

      cpuWaitVal.textContent = '1.4 ms / req';
      cpuWaitVal.style.color = COLORS.greenLight;
      cpuWaitBar.style.width = '3%';
      cpuWaitBar.style.background = COLORS.green;
    }
  }

  cpuBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.cpuMode = btn.dataset.cpuMode;
      cpuBtns.forEach((b) => {
        b.classList.remove('is-active', 'is-danger-active');
        if (b === btn) {
          b.classList.add(state.cpuMode === 'contended' ? 'is-danger-active' : 'is-active');
        }
      });
      syncCpuUI();
    });
  });
  syncCpuUI();

  function drawCpuCanvas(t) {
    if (!cpuSurface) return;
    const { ctx, w, h } = cpuSurface;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090909';
    ctx.fillRect(0, 0, w, h);

    const partitioned = state.cpuMode === 'partitioned';

    // Worker Labels at Top
    fillStrokeBox(ctx, 20, 16, 296, 40, '#132009', COLORS.green, 1.5);
    ctx.fillStyle = COLORS.greenLight;
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText('SERVICE A (Tokenize · N-Gram · Vision · HTTP)', 30, 40);

    fillStrokeBox(ctx, 364, 16, 296, 40, '#0d1e2e', COLORS.teal, 1.5);
    ctx.fillStyle = COLORS.teal;
    ctx.font = '700 11.5px ui-monospace, monospace';
    ctx.fillText('SERVICE B (Independent Inference Worker)', 376, 40);

    // 16 Physical CPU Cores in 2 rows of 8
    const coreW = 72;
    const coreH = 62;
    const gap = 10;
    const startX = 18;
    const startY = 86;

    // Partition divider if active
    if (partitioned) {
      ctx.strokeStyle = COLORS.greenLight;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(w / 2, 70);
      ctx.lineTo(w / 2, 234);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.greenLight;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText('CPUSET ISOLATION WALL', w / 2 - 66, 248);
    } else {
      ctx.fillStyle = '#ff7b7b';
      ctx.font = '700 10.5px ui-monospace, monospace';
      ctx.fillText('NO CORE SEPARATION · BOTH THREAD POOLS THRASH SAME CORES & CACHES', 102, 248);
    }

    for (let i = 0; i < 16; i++) {
      const col = i % 8;
      const row = Math.floor(i / 8);
      const x = startX + col * (coreW + gap);
      const y = startY + row * (coreH + 14);
      const isLeft = col < 4;

      if (partitioned) {
        const accent = isLeft ? COLORS.green : COLORS.teal;
        const load = 0.55 + 0.35 * Math.sin(t * 4.5 + i * 0.9);
        fillStrokeBox(ctx, x, y, coreW, coreH, isLeft ? '#111c08' : '#0b1824', accent, 1.5);
        ctx.fillStyle = '#ccc';
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.fillText(`C${String(i).padStart(2, '0')}`, x + 7, y + 16);
        ctx.fillStyle = accent;
        ctx.fillText(isLeft ? 'SVC A' : 'SVC B', x + 32, y + 16);
        // Clean load bar
        ctx.fillStyle = '#222';
        ctx.fillRect(x + 7, y + 28, coreW - 14, 10);
        ctx.fillStyle = accent;
        ctx.fillRect(x + 7, y + 28, (coreW - 14) * load, 10);
        ctx.fillStyle = COLORS.gray300;
        ctx.font = '400 9px ui-monospace, monospace';
        ctx.fillText('0% clash', x + 7, y + 52);
      } else {
        // Contended: both workers collide on the same cores!
        const clash = ((Math.floor(t * 4 + i * 1.7)) % 3) === 0;
        fillStrokeBox(
          ctx,
          x,
          y,
          coreW,
          coreH,
          clash ? '#2c1010' : '#1b1510',
          clash ? COLORS.red : COLORS.orange,
          clash ? 2 : 1.2
        );
        ctx.fillStyle = '#ccc';
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.fillText(`C${String(i).padStart(2, '0')}`, x + 7, y + 16);
        ctx.fillStyle = clash ? '#ff7b7b' : COLORS.orange;
        ctx.fillText('A+B!', x + 38, y + 16);
        // Dual overlapping jitter bars
        ctx.fillStyle = COLORS.green;
        ctx.fillRect(x + 7, y + 26, (coreW - 14) * (0.4 + 0.5 * Math.abs(Math.sin(t * 6 + i))), 6);
        ctx.fillStyle = COLORS.teal;
        ctx.fillRect(x + 7, y + 34, (coreW - 14) * (0.4 + 0.5 * Math.abs(Math.cos(t * 5 + i))), 6);
        ctx.fillStyle = clash ? '#ff8888' : '#b89a82';
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.fillText(clash ? 'STALL' : 'WAIT', x + 7, y + 54);
      }
    }
  }

  /* ------------------------------------------------------------------------
     MAIN ANIMATION LOOP (requestAnimationFrame)
     ------------------------------------------------------------------------ */
  function frame(ts) {
    if (!state.lastTs) state.lastTs = ts;
    const rawDt = Math.min(0.05, (ts - state.lastTs) / 1000);
    state.lastTs = ts;

    if (!state.paused) {
      state.t += rawDt;
    }

    drawHeroCanvas(state.t);
    drawSiliconCanvas(state.t);
    drawFfnCanvas(state.t);
    drawDmaCanvas(rawDt);
    drawSpecCanvas(state.t);
    drawRaceCanvas(rawDt);
    drawCpuCanvas(state.t);

    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);
})();
